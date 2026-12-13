import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GoogleGenAI, Type } from '@google/genai';
import { guardRequest } from '../_lib/security.js';
import { reservarCupoIA, type ReservaIA } from '../_lib/cupoDiario.js';
import { depsCupoReales } from '../_lib/cupoDiarioFirestore.js';

const sanitizeInputVal = (str: any): string => {
  if (typeof str !== "string") return "";
  return str
    .replace(/<script[^>]*>([\s\S]*?)<\/script>/gi, "")
    .replace(/<\/?[^>]+(>|$)/g, "")
    .trim();
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // CORS con lista blanca + ID token de Firebase obligatorio + limite por uid
  const authUser = await guardRequest(req, res, { route: 'categorize', limit: 60 });
  if (!authUser) return;

  let reserva: ReservaIA | null = null;
  try {
    const { description, categories } = req.body;
    if (!description) {
      return res.status(400).json({ error: "Description is required" });
    }

    const cleanDesc = sanitizeInputVal(description);
    const safeCategories = Array.isArray(categories) ? categories.map(c => sanitizeInputVal(c)) : [];

    const systemPrompt = `You are an intelligent financial categorization assistant.
Given a transaction description: "${cleanDesc}", classify it into exactly ONE of the following active category names:
${JSON.stringify(safeCategories)}

Respond ONLY with a JSON object containing a "category" key, holding the exact string name of the matched category.
If nothing fits, default to the one that represents general/miscellaneous expenses or "Otros".

Example Output:
{ "category": "Alimentación" }`;

    // Cupo diario por usuario (costo cero): se reserva antes de llamar a Gemini; si se agotó responde 429 cupo_diario.
    reserva = await reservarCupoIA(authUser.uid, 'categorize', res, depsCupoReales());
    if (!reserva) return;

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });

    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash-lite",
      contents: `Classify this transaction into a category. Transaction description: "${cleanDesc}"`,
      config: {
        systemInstruction: systemPrompt,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING, description: "The exact name of the category matching the list provided" }
          },
          required: ["category"]
        }
      }
    });

    await reserva.registrar(response.usageMetadata);
    const parsed = JSON.parse(response.text || "{}");
    return res.json(parsed);
  } catch (e: any) {
    console.error("Auto categorize error:", e);
    await reserva?.liberar();
    return res.json({ category: "Otros" });
  }
}
