/**
 * Traducción al inglés de etiquetas de formas de pago guardadas en español.
 * El valor almacenado sigue en español; solo cambia lo que se muestra.
 */
const FORMAS_PAGO_EN: Record<string, string> = {
  'Efectivo': 'Cash',
  'Tarjeta de Crédito': 'Credit Card',
  'Tarjeta de Credito': 'Credit Card',
  'Tarjeta de Débito': 'Debit Card',
  'Tarjeta de Debito': 'Debit Card',
  'Transferencia Bancaria': 'Bank Transfer',
  'Transferencia': 'Transfer',
  'PSE / Débito': 'PSE / Debit',
  'Cuenta de Ahorros': 'Savings Account',
  'Cuenta Corriente': 'Checking Account',
  'Billetera Digital': 'Digital Wallet',
  'Otro': 'Other',
  'Otros': 'Other',
};

export function traducirFormaPago(valor: string, idioma: string): string {
  if (!valor || idioma === 'ES') return valor;
  if (FORMAS_PAGO_EN[valor]) return FORMAS_PAGO_EN[valor];
  // Productos del usuario: "Banco - Tarjeta de Crédito" → "Banco - Credit Card"
  const sep = valor.lastIndexOf(' - ');
  if (sep > 0) {
    const sufijo = valor.slice(sep + 3);
    if (FORMAS_PAGO_EN[sufijo]) return `${valor.slice(0, sep)} - ${FORMAS_PAGO_EN[sufijo]}`;
  }
  return valor;
}

const CATEGORIAS_EN: Record<string, string> = {
  'Vivienda': 'Housing',
  'Alimentación': 'Food / Groceries',
  'Transporte': 'Transportation',
  'Compras': 'Shopping',
  'Viajes': 'Travel',
  'Cuidado Personal y Entretenimiento': 'Personal Care & Entertainment',
  'Salud': 'Health',
  'Servicios': 'Utilities',
  'Educación': 'Education',
  'Mascotas': 'Pets',
  'Moda y Estilo': 'Fashion & Style',
  'Otros': 'Others',
  'Entretenimiento': 'Entertainment',
  'Suscripciones': 'Subscriptions',
  'Ingresos': 'Income',
};

/** Traduce las categorías predeterminadas; las personalizadas se muestran tal cual. */
export function traducirCategoria(cat: string, idioma: string): string {
  if (!cat || idioma === 'ES') return cat;
  return CATEGORIAS_EN[cat] || cat;
}

const FRECUENCIAS_EN: Record<string, string> = {
  'Semanal': 'Weekly', 'Quincenal': 'Biweekly', 'Mensual': 'Monthly', 'Bimestral': 'Bimonthly', 'Anual': 'Yearly',
};

/** Frecuencia de un gasto fijo o suscripción en el idioma activo (se guarda en español). */
export function traducirFrecuencia(f: string, idioma: string): string {
  if (!f || idioma === 'ES') return f;
  return FRECUENCIAS_EN[f] || f;
}
