import { supabase, execute } from '../CORE/database.js?v=1';
const fields = 'id,name,type,initial_balance,balance_start_date,is_active';
export const accountTypes = Object.freeze({
  checking: 'Conta corrente', savings: 'Poupança', cash: 'Dinheiro em espécie',
  digital: 'Conta digital', other: 'Outra'
});
export function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
export function validateAccount(values) {
  const name = String(values.name ?? '').trim();
  const type = values.type;
  const amount = String(values.initial_balance ?? '').trim().replace(',', '.');
  const date = String(values.balance_start_date ?? '');
  if (!name || name.length > 120) throw new Error('Informe um nome de até 120 caracteres.');
  if (!Object.hasOwn(accountTypes, type)) throw new Error('Selecione um tipo de conta.');
  if (!/^-?\d{1,12}(\.\d{1,2})?$/.test(amount)) throw new Error('Informe um saldo válido, com até duas casas decimais.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date || date > today()) throw new Error('Informe uma data de referência válida, não futura.');
  return { name, type, initial_balance: amount, balance_start_date: date };
}
async function listAccountRows(table, columns) {
  const rows = [];
  for (let offset = 0; ;) {
    const page = await execute(supabase.from(table).select(columns).order('is_active', { ascending: false }).order('name').order('id').range(offset, offset + 199));
    if (!Array.isArray(page)) throw new Error('Resposta de consulta inválida.');
    if (!page.length) return rows;
    rows.push(...page);
    offset += page.length;
  }
}
export function listAccounts() {
  return listAccountRows('accounts', fields);
}
export function listAccountBalances() {
  return listAccountRows('account_balances', fields + ',current_balance');
}
export function createAccount(values) {
  return execute(supabase.from('accounts').insert(validateAccount(values)).select(fields).single());
}
export function updateAccount(id, values) {
  return execute(supabase.from('accounts').update(validateAccount(values)).eq('id', id).select(fields).single());
}
export function setAccountActive(id, active) {
  return execute(supabase.from('accounts').update({ is_active: Boolean(active) }).eq('id', id).select(fields).single());
}

export function deleteAccount(id) {
  return execute(supabase.from('accounts').delete().eq('id', id).select('id').single());
}
