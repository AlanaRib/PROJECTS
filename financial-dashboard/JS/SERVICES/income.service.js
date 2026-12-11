import { supabase, execute, readAll } from '../CORE/database.js?v=2';
import { today } from './accounts.service.js?v=4';
import { paymentMethods } from './transactions.service.js?v=2';
import { cents } from '../CORE/money.js?v=1';
export const frequencies = Object.freeze({ once:'Único', weekly:'Semanal', fortnightly:'A cada 14 dias', monthly:'Mensal', yearly:'Anual' });
const fields = 'id,name,category_id,amount,first_date,frequency,is_active';
const dateValid = date => /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= '1900-01-01' && date <= '9999-12-31' && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date;
function amount(value) {
  const normalized = String(value ?? '').trim().replace(',', '.');
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(normalized) || cents(normalized) <= 0n) throw new Error('Informe um valor positivo com até duas casas decimais.');
  return normalized;
}
export function incomeMonthBounds(month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month < '1900-01' || month > '9999-12') throw new Error('Selecione um mês válido.');
  const [year,m] = month.split('-').map(Number);
  const next = m === 12 ? String(year+1).padStart(4,'0')+'-01' : String(year).padStart(4,'0')+'-'+String(m+1).padStart(2,'0');
  return [month+'-01',next+'-01'];
}
export function validateIncomeSource(values,categories,previous=null) {
  const name=String(values.name ?? '').trim(), first_date=String(values.first_date ?? ''), frequency=values.frequency;
  if (!name || name.length>120) throw new Error('Informe um nome de até 120 caracteres.');
  if (!dateValid(first_date)) throw new Error('Informe uma data de primeiro recebimento válida.');
  if (!Object.hasOwn(frequencies,frequency)) throw new Error('Selecione uma frequência válida.');
  const category=categories.find(c=>c.id===values.category_id && c.type==='income');
  if (!category || (!category.is_active && previous?.category_id!==category.id)) throw new Error('Selecione uma categoria de receita ativa.');
  return {name,category_id:category.id,amount:amount(values.amount),first_date,frequency};
}
export function validateIncomeReceipt(values,accounts,categories) {
  const account=accounts.find(a=>a.id===values.account_id && a.is_active), date=String(values.date ?? '');
  if (!account) throw new Error('Selecione uma conta ativa.');
  const category=categories.find(c=>c.id===values.category_id && c.type==='income' && c.is_active);
  if (!category) throw new Error('Selecione uma categoria de receita ativa.');
  if (!dateValid(date) || date>today() || date<account.balance_start_date) throw new Error('Informe uma data efetiva válida, a partir da abertura da conta.');
  if (!Object.hasOwn(paymentMethods,values.payment_method)) throw new Error('Selecione uma forma de pagamento.');
  return {p_account:account.id,p_date:date,p_amount:amount(values.amount),p_payment:values.payment_method,p_category:category.id};
}
export function listIncomeSources() { return readAll(()=>supabase.from('income_sources').select(fields).order('name').order('id')); }
export function listIncomeOccurrences(month) {
  const [start,end]=incomeMonthBounds(month);
  return readAll(()=>supabase.from('income_occurrences').select('id,source_id,name,category_id,planned_date,planned_amount,transaction_id,transaction:transactions!income_occurrences_transaction_fk(id,amount,transaction_date,account_id,category_id)').gte('planned_date',start).lt('planned_date',end).order('planned_date').order('id'));
}
export function saveIncomeSource(values,categories,previous=null) {
  const payload=validateIncomeSource(values,categories,previous), table=supabase.from('income_sources');
  return execute((previous?table.update(payload).eq('id',previous.id):table.insert(payload)).select(fields).single());
}
export function toggleIncomeSource(source) { return execute(supabase.from('income_sources').update({is_active:!source.is_active}).eq('id',source.id).select(fields).single()); }
export function deleteIncomeSource(id) { return execute(supabase.from('income_sources').delete().eq('id',id).select('id').single()); }
export function generateIncomeMonth(month) { return execute(supabase.rpc('generate_income_month',{p_month:incomeMonthBounds(month)[0]})); }
export function receiveIncome(occurrence,values,accounts,categories) { return execute(supabase.rpc('receive_income',{p_occurrence:occurrence.id,...validateIncomeReceipt(values,accounts,categories)})); }
export function undoIncomeReceipt(occurrence) { return execute(supabase.rpc('undo_income_receipt',{p_occurrence:occurrence.id,p_transaction:occurrence.transaction_id})); }
// Totais agrupados pela competência prevista; data efetiva continua em Movimentações.
export function incomeTotals(rows) {
  return rows.reduce((totals,row)=>{
    const planned=cents(row.planned_amount); totals.planned+=planned;
    if (row.transaction_id) {
      if (!row.transaction || row.transaction.id!==row.transaction_id) throw new Error('Recebimento vinculado indisponível.');
      totals.received+=cents(row.transaction.amount);
    } else totals.pending+=planned;
    return totals;
  },{planned:0n,received:0n,pending:0n});
}
