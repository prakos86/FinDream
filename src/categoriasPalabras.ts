/**
 * Categorización local por palabras clave para las importaciones CSV/Excel leídas en el dispositivo
 * (no usan IA). Devuelve los nombres de categoría que ya usa la app; si nada coincide, 'Otros'.
 * Cubre comercios de Colombia y Chile. Se comparan palabras completas sobre el texto normalizado
 * (minúsculas, sin tildes).
 */
import { normalizarTexto } from './importacion.js';

type Regla = { categoria: string; palabras: string[] };

// El orden importa: las reglas más específicas van primero.
const REGLAS: Regla[] = [
  { categoria: 'Alimentación', palabras: [
    'uber eats', 'rappi', 'pedidos ya', 'pedidosya', 'didi food',
    'mercado', 'supermercado', 'exito', 'jumbo', 'lider', 'd1', 'ara', 'olimpica', 'carulla', 'pricesmart',
    'unimarc', 'santa isabel', 'tottus', 'acuenta', 'mayorista', 'surtimax', 'makro',
    'restaurante', 'restaurant', 'comida', 'almuerzo', 'desayuno', 'cena', 'cafeteria', 'cafe', 'starbucks',
    'juan valdez', 'panaderia', 'fruver', 'carniceria', 'pizza', 'hamburguesa', 'mcdonalds', 'burger king',
    'kfc', 'crepes', 'frisby', 'dominos', 'sushi', 'minimarket', 'tienda de barrio',
  ] },
  { categoria: 'Transporte', palabras: [
    'uber', 'didi', 'cabify', 'taxi', 'indriver', 'beat', 'gasolina', 'combustible', 'terpel', 'copec', 'primax',
    'petrobras', 'esso', 'mobil', 'biomax', 'texaco', 'shell', 'transmilenio', 'sitp', 'metro', 'bip',
    'peaje', 'parqueadero', 'estacionamiento', 'autopista', 'bus', 'transantiago',
  ] },
  { categoria: 'Cuidado Personal y Entretenimiento', palabras: [
    'netflix', 'spotify', 'disney', 'hbo', 'prime video', 'amazon prime', 'youtube premium', 'paramount',
    'cine', 'cinemark', 'cinepolis', 'procinal', 'teatro', 'concierto', 'gimnasio', 'gym', 'smart fit', 'bodytech',
    'steam', 'playstation', 'xbox', 'peluqueria', 'barberia', 'spa', 'manicure',
  ] },
  { categoria: 'Vivienda', palabras: [
    'arriendo', 'arrendamiento', 'alquiler', 'administracion', 'hipoteca', 'dividendo hipotecario', 'credito hipotecario',
  ] },
  { categoria: 'Servicios', palabras: [
    'servicios publicos', 'energia', 'enel', 'codensa', 'epm', 'celsia', 'afinia',
    'acueducto', 'agua', 'aguas andinas', 'esval', 'gas', 'vanti', 'gases del caribe', 'metrogas', 'abastible', 'lipigas',
    'internet', 'claro', 'movistar', 'tigo', 'wom', 'entel', 'vtr', 'etb', 'une', 'telefonia', 'celular',
  ] },
  { categoria: 'Salud', palabras: [
    'farmacia', 'drogueria', 'cruz verde', 'salcobrand', 'ahumada', 'farmatodo', 'la rebaja', 'copservir',
    'salud', 'eps', 'isapre', 'clinica', 'hospital', 'medico', 'odontologia', 'dentista', 'laboratorio', 'optica', 'colmedica',
  ] },
  { categoria: 'Educación', palabras: ['colegio', 'universidad', 'matricula', 'pension escolar', 'curso', 'udemy', 'coursera', 'platzi', 'libreria'] },
  { categoria: 'Mascotas', palabras: ['mascota', 'veterinaria', 'veterinario', 'pet', 'purina', 'agrocampo', 'laika'] },
  { categoria: 'Moda y Estilo', palabras: ['zara', 'h m', 'studio f', 'arturo calle', 'koaj', 'totto', 'bershka', 'ropa', 'calzado', 'zapatos', 'adidas', 'nike'] },
  { categoria: 'Viajes', palabras: ['avianca', 'latam', 'jetsmart', 'sky airline', 'wingo', 'hotel', 'airbnb', 'booking', 'despegar', 'vuelo', 'aeropuerto'] },
  { categoria: 'Compras', palabras: [
    'falabella', 'paris', 'ripley', 'amazon', 'mercado libre', 'mercadolibre', 'homecenter', 'sodimac', 'easy', 'alkosto',
    'ktronix', 'aliexpress', 'temu', 'shein', 'dollarcity', 'muebles',
  ] },
];

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const REGLAS_COMPILADAS = REGLAS.map(r => ({
  categoria: r.categoria,
  regex: new RegExp('(?:^| )(?:' + r.palabras.map(p => escapar(normalizarTexto(p))).join('|') + ')(?: |$)'),
}));

/** Categoría sugerida por palabras clave para una descripción; 'Otros' si no hay coincidencia. */
export const categoriaPorPalabras = (descripcion: string | null | undefined): string => {
  const t = normalizarTexto(descripcion);
  if (!t) return 'Otros';
  for (const r of REGLAS_COMPILADAS) if (r.regex.test(t)) return r.categoria;
  return 'Otros';
};
