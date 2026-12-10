const formatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export function cents(value) {
  if (value == null || !/^-?\d+(\.\d{1,2})?$/.test(String(value))) throw new Error('Valor monetário inválido.');
  if (typeof value === 'number' && !Number.isSafeInteger(Math.round(value * 100))) throw new Error('Valor fora da precisão segura.');
  const [whole, decimal = ''] = String(value).replace(/^-/, '').split('.');
  const result = BigInt(whole) * 100n + BigInt(decimal.padEnd(2, '0'));
  return String(value).startsWith('-') ? -result : result;
}
export function formatCents(value) {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const parts = formatter.formatToParts(negative ? -(abs / 100n) : abs / 100n);
  let text = parts.map(p => p.type === 'fraction' ? String(abs % 100n).padStart(2, '0') : p.value).join('');
  if (negative && abs < 100n) text = '-' + text;
  return text;
}
export function sumCents(rows, field) {
  return rows.reduce((sum, row) => sum + cents(row[field]), 0n);
}
