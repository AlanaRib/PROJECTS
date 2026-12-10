import { supabase, execute } from '../CORE/database.js?v=1';
import { today } from './accounts.service.js?v=3';

export const transactionTypes = Object.freeze({ income: 'Receita', expense: 'Despesa', transfer: 'Transferência' });
export const paymentMethods = Object.freeze({ pix: 'Pix', debit: 'Débito', cash: 'Dinheiro', bank_transfer: 'Transferência bancária', boleto: 'Boleto', other: 'Outro' });
const fields = 'id,type,description,amount,transaction_date,account_id,destination_account_id,category_id,payment_method,notes';

// Não truncar silenciosamente na paginação padrão do PostgREST.
export async function readAll(queryFactory) {
  const rows = [];
  for (let offset = 0; ;) {
    const page = await execute(queryFactory().range(offset, offset + 199));
    if (!Array.isArray(page)) throw new Error('Resposta de consulta inválida.');
    if (!page.length) return rows;
    rows.push(...page);
    offset += page.length;
  }
}

export function monthBounds(month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month < '0001-01' || month > today().slice(0, 7)) throw new Error('Selecione um mês válido, não futuro.');
  const [year, m] = month.split('-').map(Number);
  const next = `${String(year + (m === 12 ? 1 : 0)).padStart(4, '0')}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`;
  return [month + '-01', next];
}
export function listTransactions(month) {
  const [start, end] = monthBounds(month);
  return readAll(() => supabase.from('transactions').select(fields).gte('transaction_date', start).lt('transaction_date', end).order('transaction_date', { ascending: false }).order('id'));
}

export function validateTransaction(values, accounts, categories, previous = null) {
  const type = values.type;
  const description = String(values.description ?? '').trim();
  const amount = String(values.amount ?? '').trim().replace(',', '.');
  const date = String(values.transaction_date ?? '');
  const notes = String(values.notes ?? '').trim();
  if (!Object.hasOwn(transactionTypes, type)) throw new Error('Selecione um tipo válido.');
  if (!description || description.length > 200) throw new Error('Informe uma descrição de até 200 caracteres.');
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) throw new Error('Informe um valor positivo com até duas casas decimais.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date || date > today() || date < '0001-01-01') throw new Error('Informe uma data válida, não futura.');
  if (notes.length > 2000) throw new Error('Informe observações de até 2000 caracteres.');
  function account(id, oldId) {
    const a = accounts.find(x => x.id === id);
    if (!a || (!a.is_active && id !== oldId)) throw new Error('Selecione uma conta ativa ou preserve o vínculo existente.');
    if (date < a.balance_start_date) throw new Error('Informe uma data a partir da abertura das contas envolvidas.');
    return a.id;
  }
  const account_id = account(values.account_id, previous?.account_id);
  let destination_account_id = null, category_id = null, payment_method = null;
  if (type === 'transfer') {
    destination_account_id = account(values.destination_account_id, previous?.destination_account_id);
    if (account_id === destination_account_id) throw new Error('Selecione contas diferentes para a transferência.');
  } else {
    const c = categories.find(x => x.id === values.category_id);
    if (!c || c.type !== type || (!c.is_active && c.id !== previous?.category_id)) throw new Error('Selecione uma categoria compatível e ativa ou preserve o vínculo existente.');
    if (!Object.hasOwn(paymentMethods, values.payment_method)) throw new Error('Selecione uma forma de pagamento.');
    category_id = c.id;
    payment_method = values.payment_method;
  }
  return { type, description, amount, transaction_date: date, account_id, destination_account_id, category_id, payment_method, notes: notes || null };
}
export function saveTransaction(values, accounts, categories, previous = null) {
  const payload = validateTransaction(values, accounts, categories, previous);
  const table = supabase.from('transactions');
  return execute((previous ? table.update(payload).eq('id', previous.id) : table.insert(payload)).select(fields).single());
}
export function deleteTransaction(id) {
  return execute(supabase.from('transactions').delete().eq('id', id).select('id').single());
}
