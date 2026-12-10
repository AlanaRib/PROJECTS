import { today, listAccountBalances } from '../SERVICES/accounts.service.js?v=3';
import { listTransactions } from '../SERVICES/transactions.service.js?v=1';
import { listTransactionCategories } from './transactions.js?v=1';
import { cents, formatCents, sumCents } from '../CORE/money.js?v=1';

export function summarize(rows) {
  const income = sumCents(rows.filter(r => r.type === 'income'), 'amount');
  const expenses = rows.filter(r => r.type === 'expense');
  const expense = sumCents(expenses, 'amount');
  const byCategory = new Map();
  for (const row of expenses) byCategory.set(row.category_id, (byCategory.get(row.category_id) || 0n) + cents(row.amount));
  return { income, expense, byCategory };
}
export function initDashboard(router) {
  const month = document.querySelector('#period');
  const status = document.querySelector('#dashboard-status');
  const balance = document.querySelector('[data-metric="balance"] .metric-value');
  const cashflow = document.querySelector('#cashflow-chart');
  const breakdown = document.querySelector('#categories-chart');
  let request = 0;
  month.value = month.max = today().slice(0, 7); month.disabled = false;
  function line(root, text) { const p = document.createElement('p'); p.textContent = text; root.append(p); }
  async function load() {
    const id = ++request;
    balance.textContent = '—'; cashflow.textContent = breakdown.textContent = 'Carregando…';
    status.textContent = 'Consultando dados…';
    const [balances, transactions, categories] = await Promise.allSettled([listAccountBalances(), Promise.resolve().then(() => listTransactions(month.value)), listTransactionCategories()]);
    if (id !== request) return;
    let failed = false;
    try {
      if (balances.status !== 'fulfilled') throw balances.reason;
      balance.textContent = formatCents(sumCents(balances.value.filter(a => a.is_active), 'current_balance'));
    } catch { failed = true; balance.textContent = 'Indisponível'; }
    try {
      if (transactions.status !== 'fulfilled') throw transactions.reason;
      const { income, expense, byCategory } = summarize(transactions.value);
      cashflow.replaceChildren(); line(cashflow, 'Receitas realizadas: ' + formatCents(income)); line(cashflow, 'Despesas realizadas: ' + formatCents(expense));
      if (categories.status !== 'fulfilled') throw categories.reason;
      breakdown.replaceChildren();
      if (!byCategory.size) line(breakdown, 'Nenhuma despesa no mês.');
      for (const [key, value] of byCategory) line(breakdown, (categories.value.find(c => c.id === key)?.name || 'Categoria indisponível') + ': ' + formatCents(value));
    } catch { failed = true; if (transactions.status !== 'fulfilled' || cashflow.textContent === 'Carregando…') cashflow.textContent = 'Indisponível'; breakdown.textContent = 'Indisponível'; }
    status.textContent = failed ? 'Alguns dados não puderam ser consultados. Confira a conexão e o banco.' : 'Dados atualizados. Saldo atual independente do mês selecionado.';
  }
  month.addEventListener('change', load);
  document.querySelector('#dashboard-refresh').addEventListener('click', load);
  document.addEventListener('dashboard:routechange', e => { if (e.detail.route === 'dashboard') load(); });
  document.addEventListener('dashboard:financialchange', () => { if (router.current === 'dashboard') load(); });
  if (router.current === 'dashboard') load();
}
