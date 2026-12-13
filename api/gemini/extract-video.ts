import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GoogleGenAI } from '@google/genai';
import { guardRequest } from '../_lib/security.js';
import { reservarCupoIA, type ReservaIA } from '../_lib/cupoDiario.js';
import { depsCupoReales } from '../_lib/cupoDiarioFirestore.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // CORS con lista blanca + ID token de Firebase obligatorio + limite por uid
  const authUser = await guardRequest(req, res, { route: 'extract-video', limit: 20 });
  if (!authUser) return;

  let reserva: ReservaIA | null = null;
  try {
    const { frames, country } = req.body;
    if (!frames || !Array.isArray(frames) || frames.length === 0) {
      res.status(400).json({ error: 'Se requiere array de frames' });
      return;
    }
    // Cupo diario por usuario (costo cero): se reserva antes de llamar a Gemini; si se agotó responde 429 cupo_diario.
    reserva = await reservarCupoIA(authUser.uid, 'extract-video', res, depsCupoReales());
    if (!reserva) return;

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || '',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
    const moneda = country === 'CL'
      ? 'Chile (CLP)' : 'Colombia (COP)';
    const prompt =
      'Estas son capturas de un video de movimientos bancarios en '
      + moneda + '. '
      + 'Analiza CADA imagen con maxima atencion. '
      + 'Extrae ABSOLUTAMENTE TODAS las transacciones que aparezcan, '
      + 'incluso las que se ven parcialmente o por poco tiempo. '
      + 'Si el mismo comercio aparece en varias imagenes con el mismo monto '
      + 'y fecha, registralo UNA SOLA VEZ. '
      + 'Si aparece con montos o fechas diferentes, registra cada uno por separado. '
      + 'Para cada una: fecha (YYYY-MM-DD, si no aparece usa hoy), '
      + 'monto (STRING exacto como aparece en pantalla, ej: "146.637", "$2.378.260"), '
      + 'descripcion (nombre del comercio o descripcion), '
      + 'tipo (Gasto o Ingreso), '
      + 'categoria (DEBES usar EXACTAMENTE uno de estos nombres, respetando tildes y mayúsculas/minúsculas: Vivienda, Alimentación, Transporte, Compras, Viajes, Cuidado Personal y Entretenimiento, Salud, Servicios, Educación, Mascotas, Moda y Estilo, Otros. Si ninguno aplica exactamente, usa Otros), '
      + 'banco (El nombre del banco o emisor, ej: CMR, Falabella, Bancolombia, etc.). '
      + 'El año actual es 2026. Usa siempre 2026 en las fechas. '
      + 'La fecha de cada transaccion es la que aparece '
      + 'junto al movimiento, NO la del encabezado de seccion. '
      + 'Si un movimiento dice Pendiente sin fecha clara, '
      + 'usa la fecha de hoy en formato YYYY-MM-DD. '
      + 'El punto es separador de miles, NUNCA decimal. '
      + 'Ignora pagos a tarjeta, cupos y totales. '
      + 'Si el mismo movimiento aparece varias veces, registralo una sola vez. '
      + 'Responde SOLO con JSON valido sin markdown: '
      + '{"transacciones":[{"fecha":"...","monto":"...","descripcion":"...","tipo":"Gasto","categoria":"...","banco":"..."}]}';
    
    const parts: any[] = frames.map((f: string) => ({
      inlineData: { data: f, mimeType: 'image/jpeg' }
    }));
    parts.push({ text: prompt });
    
    let response;
    let lastError;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: [{ role: 'user', parts }],
          config: { responseMimeType: 'application/json' }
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
    const raw = (response.text || '')
      .replace(/```json|```/g, '').trim();
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      console.error('[extract-video] parse error:', raw.slice(0, 200));
      res.status(500).json({ error: 'Error parseando respuesta' });
      return;
    }
    res.status(200).json(parsed);
  } catch (err: any) {
    console.error('[extract-video] Error:', err.message);
    await reserva?.liberar();
    res.status(500).json({
      error: 'Error procesando frames', detail: err.message
    });
  }
}
