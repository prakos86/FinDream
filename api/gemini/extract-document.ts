import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GoogleGenAI } from '@google/genai';
import { guardRequest } from '../_lib/security.js';
import { reservarCupoIA, type ReservaIA } from '../_lib/cupoDiario.js';
import { depsCupoReales } from '../_lib/cupoDiarioFirestore.js';
import { esCupoIAAgotado, MENSAJE_CUPO_IA } from '../_lib/cupoIA.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // CORS con lista blanca + ID token de Firebase obligatorio + limite por uid
  const authUser = await guardRequest(req, res, { route: 'extract-document', limit: 20 });
  if (!authUser) return;

  let reserva: ReservaIA | null = null;
  try {
    const { fileBase64, mimeType, textContent, country = 'CO' } = req.body;
    const moneda = country === 'CL' ? 'Chile (CLP — pesos chilenos)' : 'Colombia (COP — pesos colombianos)';
    const parts: any[] = [];
    
    if (fileBase64 && mimeType) {
      parts.push({
        inlineData: {
          data: fileBase64,
          mimeType: mimeType
        }
      });
    }
    
    const systemPrompt = `You are a specialized financial data extractor for ${moneda}. You will be provided with a document (PDF, Image, or plain text / CSV) containing transaction receipts, invoices or bank statements. 
Your goal is to extract the details for ALL transactions found in the document.
Extract the following information for each transaction:
- fecha: The date of the transaction in "YYYY-MM-DD" format.
- monto: The transaction amount as a STRING representing the raw value exactly as it appears in the document (e.g. "2.378.260", "146.637" or "$2.378.260"). Do NOT try to parse or convert it to a number. Just output the exact raw sequence of characters/digits.

  CRITICAL RULES FOR EXTRACTING AMOUNTS:
  * In Latin American statements (Colombia COP, Chile CLP), a period "." is a thousands separator, and cents/decimals are NEVER used.
  * FOR INSTALLMENT TRANSACTIONS / DEFERRED PURCHASES ("Compras en Cuotas"): In credit card statements where a purchase is split into multiple monthly installments (indicated by fractional indices such as "06/12", "01/01", "02/03", etc.), there is usually a total operation/purchase amount listed (e.g., "762.392") AND a monthly installment amount currently billed inside the statement (e.g., "63.532" as the "Valor Cuota Mensual" or "Cargo del mes"). You MUST ALWAYS extract the individual MONTHLY installment amount currently billed (e.g., "63.532") as the "monto", NOT the total original purchase amount (e.g., "762.392"). Extracting the total original purchase amount for an active installment will inflate the user's monthly billing sums incorrectly.
  * For international or foreign currency transactions (e.g. Cupertino, Seattle, Amazon, Apple, Netflix) which display BOTH a foreign amount (like "USD 319,9" or "USD 64,9" in the description) and a local currency equivalent amount (like "291.313" or "59.177" listed as the charged value), you MUST ALWAYS extract the final local currency charged amount (e.g., "291.313" or "59.177"). NEVER extract the foreign amount (USD, EUR, etc.) listed inside descriptions or auxiliary columns!
  * You MUST extract the raw characters of the local currency amount (like "291.313" or "5.070") EXACTLY as a string. Do NOT convert them to float or standard integers yourself, and do NOT truncate trailing zeros (e.g. keep "5.070" exactly, do NOT output "5.07").
  * Output exactly what you see in the text/document for the local currency billed amount.
- nombre: A short description/name of the transaction.
- categoria: You MUST use EXACTLY one of these category names (copy the exact string, preserving accents and casing): Vivienda, Alimentación, Transporte, Compras, Viajes, Cuidado Personal y Entretenimiento, Salud, Servicios, Educación, Mascotas, Moda y Estilo, Otros. If none fits precisely, use Otros.
- banco: If the document shows a bank logo, entity name, or payment platform, extract its name.
- tipo: "Ingreso" for money coming IN (salary / nómina, transfers or deposits received, abonos to a savings or checking account, interest paid to the user) or "Gasto" for money going OUT (purchases, charges, withdrawals, bills). In a savings/checking account statement or CSV with signed amounts, positive amounts are usually "Ingreso" and negative ones "Gasto". Receipts and invoices are always "Gasto".
- medioPago: The payment instrument of the document, ONLY one of: "credito" (credit card statement or purchase), "debito" (debit card / PSE / checking or savings account), "transferencia" (bank transfer), "efectivo" (cash receipt). Use null if you cannot tell.

When the document is a CREDIT CARD STATEMENT:
* Extract individual purchase/charge line items as transactions (with their date, description and amount) with tipo "Gasto".
* DO NOT extract: payments to the card ("Pago tarjeta", "Pago recibido", negative amounts), credits/refunds, available balance, total limit, minimum payment, accumulated points, or summary totals.

When the document is a SAVINGS / CHECKING ACCOUNT STATEMENT or a CSV / spreadsheet of account movements:
* Extract EVERY movement, both incomes (tipo "Ingreso", e.g. "NOMINA", "PAGO NOMINA", "ABONO", "TRANSFERENCIA RECIBIDA") and expenses (tipo "Gasto"). Never drop the income rows.
* DO NOT extract running balances (saldo), opening/closing balance lines, or summary totals.
* Ignore lines marked "Sin Movimientos".
* Use each individual operation date ("Fecha Operación") for the transaction's fecha, not the statement issue date.

Return ONLY a JSON array of objects with this structure (example):
[
  {
    "fecha": "YYYY-MM-DD",
    "monto": "2.378.260",
    "nombre": "name/description",
    "categoria": "category name",
    "banco": "bank or platform name",
    "medioPago": "credito | debito | transferencia | efectivo | null",
    "tipo": "Gasto | Ingreso"
  }
]
If a value cannot be found, return null for that field.

Document text/content:
${textContent ? textContent.substring(0, 50000) : ""}`;

    parts.push({ text: systemPrompt });

    // Cupo diario por usuario (costo cero): se reserva antes de llamar a Gemini; si se agotó responde 429 cupo_diario.
    reserva = await reservarCupoIA(authUser.uid, 'extract-document', res, depsCupoReales());
    if (!reserva) return;

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });

    let response;
    let lastError;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        response = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: [
            { role: "user", parts }
          ],
          config: {
            responseMimeType: "application/json",
          }
        });
        break;
      } catch (err: any) {
        lastError = err;
        if (attempt < 2) {
          await new Promise(r => setTimeout(r, 1500));
        }
      }
    }
    if (!response) throw lastError;
    
    await reserva.registrar(response.usageMetadata);
    const data = JSON.parse(response.text || "{}");
    return res.json(data);
  } catch (error: any) {
    console.error("Gemini AI Document Extraction Error:", error);
    await reserva?.liberar();
    if (esCupoIAAgotado(error)) return res.status(429).json({ error: MENSAJE_CUPO_IA, code: 'cupo_agotado' });
    return res.status(500).json({ error: error.message || "Failed to extract document data" });
  }
}
