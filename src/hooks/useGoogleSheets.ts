import { conCancelacionRapida, mensajeErrorGoogle } from '../popupCancelacion';
import { conCantidad } from '../textos';
import { useState } from 'react';
import { Transaccion, Categoria } from '../types';
import { apiFetch } from '../apiClient';
import { inferirFormaPago } from '../importacion';
import { ErrorCupoDiario, esErrorCupoDiario, grupoCupoDiario, grupoDeErrorCupo, mensajeCupoDiario } from '../cupoDiarioIA';

interface UseGoogleSheetsOptions {
  categorias: Categoria[];
  getMergedPaymentMethods: () => string[];
  selectedLanguage: string;
  triggerDynamicIsland: (text: string, subtext: string, isPositive: boolean, durationMs?: number, opciones?: { neutro?: boolean }) => void;
  requestConfirmation: (title: string, message: string, onConfirm: () => void) => void;
  setIsAddingOpen: (open: boolean) => void;
  isMuted: boolean;
  playTone: (soundType: any, muted: boolean) => void;
  onImportSuccess: (newTxList: Transaccion[]) => void;
}

export function useGoogleSheets({
  categorias,
  getMergedPaymentMethods,
  selectedLanguage,
  triggerDynamicIsland,
  requestConfirmation,
  setIsAddingOpen,
  isMuted,
  playTone,
  onImportSuccess,
}: UseGoogleSheetsOptions) {
  const [isImportingSheets, setIsImportingSheets] = useState(false);

  const formatLocalYYYYMMDD = (d: Date) => {
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  const importFromSheets = async () => {
    const inicioMs = Date.now();
    try {
      const { auth } = await import('../firebase');
      const { pedirConsentimientoIA } = await import('../legal/iaConsentimiento');
      const uid = auth.currentUser && !auth.currentUser.isAnonymous ? auth.currentUser.uid : null;
      if (!(await pedirConsentimientoIA(uid, selectedLanguage === 'EN' ? 'EN' : 'ES'))) return;
      setIsImportingSheets(true);
      triggerDynamicIsland("Conectando", selectedLanguage === 'ES' ? "Abriendo Google Sheets..." : "Opening Google Sheets...", true);
      const { getGoogleAccessToken } = await import('../firebase');
      const token = await conCancelacionRapida(getGoogleAccessToken(['https://www.googleapis.com/auth/spreadsheets.readonly']));
      
      const spreadsheetId = window.prompt(selectedLanguage === 'ES' ? "Pega el enlace o ID de tu Google Sheet:" : "Paste the link or ID of your Google Sheet:");
      if (!spreadsheetId) {
         setIsImportingSheets(false);
         triggerDynamicIsland("Cancelado", selectedLanguage === 'ES' ? "Operación cancelada" : "Operation canceled", false);
         return;
      }
      
      let realId = spreadsheetId;
      if (spreadsheetId.includes('/d/')) {
         realId = spreadsheetId.split('/d/')[1].split('/')[0];
      }
      
      triggerDynamicIsland("Leyendo", selectedLanguage === 'ES' ? "Analizando hoja con IA..." : "Analyzing sheet with AI...", true);
      const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${realId}/values/A1:Z500`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      if (!response.ok) {
         throw Object.assign(new Error('Error reading from Google Sheets'), { httpStatus: response.status });
      }
      const result = await response.json();
      const rows = result.values || [];
      
      let textContent = rows.map((r: any[]) => r.join(',')).join('\n');
      
      const responseBackend = await apiFetch('/api/gemini/extract-document', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ textContent })
      });

      const grupoLimite = await grupoCupoDiario(responseBackend, 'extraccion');
      if (grupoLimite) throw new ErrorCupoDiario(selectedLanguage, grupoLimite);
      if (!responseBackend.ok) {
        throw new Error('Error extracting document via backend');
      }

      const parsedDataArray = await responseBackend.json();
      
      const parsedArray = Array.isArray(parsedDataArray) ? parsedDataArray : [parsedDataArray];
      
      const newTxList = parsedArray.map(parsedData => {
        let cat = 'Otros';
        if (parsedData.categoria) {
          let matchedCat = categorias.find(c => c.nombre.toLowerCase() === parsedData.categoria.toLowerCase());
          if (!matchedCat) {
            matchedCat = categorias.find(c => parsedData.categoria.toLowerCase().includes(c.nombre.toLowerCase()) || 
                                             c.nombre.toLowerCase().includes(parsedData.categoria.toLowerCase()));
          }
          if (matchedCat) cat = matchedCat.nombre;
        }
        
        const forma = inferirFormaPago(
          { medioPago: parsedData.medioPago, banco: parsedData.banco, origen: 'extracto' },
          getMergedPaymentMethods()
        );
        
        const tx: Transaccion = {
          id: Math.random().toString(36).substring(2, 9),
          tipo: 'Gasto',
          monto: Number(parsedData.monto) || 0,
          categoria: cat,
          fecha: parsedData.fecha || formatLocalYYYYMMDD(new Date()),
          descripcion: parsedData.nombre || `Gasto en ${cat}`,
          formaPago: forma
        };
        return tx;
      });
      
      setIsAddingOpen(false);
      
      requestConfirmation(
        selectedLanguage === 'ES' ? "Confirmar importación" : "Confirm import",
        selectedLanguage === 'ES' 
          ? `Se encontraron ${newTxList.length} movimientos por un total de $${newTxList.reduce((acc, t) => acc + t.monto, 0).toLocaleString('es-CO')}. ¿Deseas agregarlos?` 
          : `Found ${newTxList.length} transactions totaling $${newTxList.reduce((acc, t) => acc + t.monto, 0).toLocaleString('es-CO')}. Do you want to add them?`,
        () => {
          onImportSuccess(newTxList);
          triggerDynamicIsland("Completado", selectedLanguage === 'ES' ? `Se ${newTxList.length === 1 ? 'agregó' : 'agregaron'} ${conCantidad(newTxList.length, 'movimiento', 'movimientos')}.` : `${conCantidad(newTxList.length, 'transaction', 'transactions')} added.`, true);
          playTone('success', isMuted);
        }
      );
    } catch(e) {
      if (esErrorCupoDiario(e)) {
        triggerDynamicIsland('Finn', mensajeCupoDiario(selectedLanguage, grupoDeErrorCupo(e)), true, 8000, { neutro: true });
        return;
      }
      const especifico = mensajeErrorGoogle(e, selectedLanguage === 'ES' ? 'ES' : 'EN', Date.now() - inicioMs);
      if (especifico) {
        triggerDynamicIsland(especifico.titulo, especifico.texto, false);
        return;
      }
      const httpStatus = (e as { httpStatus?: number } | null)?.httpStatus;
      if (httpStatus === 403 || httpStatus === 404) {
        triggerDynamicIsland(
          "Google Sheets",
          httpStatus === 403
            ? (selectedLanguage === 'ES' ? 'No tienes permiso para leer esa hoja. Compártela con tu cuenta de Google.' : 'You do not have permission to read that sheet. Share it with your Google account.')
            : (selectedLanguage === 'ES' ? 'No encontré esa hoja. Revisa el enlace o el ID.' : 'That sheet was not found. Check the link or ID.'),
          false
        );
        return;
      }
      console.error(e);
      triggerDynamicIsland("Error", selectedLanguage === 'ES' ? "No se pudo leer de Google Sheets" : "Could not read from Google Sheets", false);
    } finally {
      setIsImportingSheets(false);
    }
  };

  return {
    importFromSheets,
    isImportingSheets
  };
}
