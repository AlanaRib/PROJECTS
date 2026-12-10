import { today, listAccountBalances } from '../SERVICES/accounts.service.js?v=4';
import { listTransactions } from '../SERVICES/transactions.service.js?v=2';
import { listTransactionCategories } from '../SERVICES/categories.service.js?v=3';
import { el, setStatus } from '../CORE/dom.js?v=1';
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
  const refresh = document.querySelector('#dashboard-refresh');
  let request = 0;
  month.value = month.max = today().slice(0, 7); month.disabled = refresh.disabled = false;
  function line(label, value, kind) {
    const row = el('div', null, 'financial-row');
    if (kind) row.dataset.kind = kind;
    row.append(el('span', label), el('strong', formatCents(value)));
    return row;
  }
  async function load() {
    const id = ++request;
    refresh.disabled = true;
    for (const node of [balance, cashflow, breakdown]) node.setAttribute('aria-busy', 'true');
    balance.textContent = '—'; delete balance.dataset.state;
    cashflow.textContent = breakdown.textContent = 'Carregando…';
    setStatus(status, 'Consultando dados…');
    const [balances, transactions, categories] = await Promise.allSettled([listAccountBalances(), Promise.resolve().then(() => listTransactions(month.value)), listTransactionCategories()]);
    if (id !== request) return;
    let failed = false;
    try {
      if (balances.status !== 'fulfilled') throw balances.reason;
      balance.textContent = formatCents(sumCents(balances.value.filter(a => a.is_active), 'current_balance'));
    } catch { failed = true; balance.textContent = 'Indisponível'; balance.dataset.state = 'unavailable'; }
    try {
      if (transactions.status !== 'fulfilled') throw transactions.reason;
      const { income, expense, byCategory } = summarize(transactions.value);
      cashflow.replaceChildren(line('Receitas realizadas', income, 'income'), line('Despesas realizadas', expense, 'expense'));
      if (categories.status !== 'fulfilled') throw categories.reason;
      const detail = [...byCategory].map(([key, value]) => line(categories.value.find(c => c.id === key)?.name || 'Categoria indisponível', value, 'expense'));
      breakdown.replaceChildren(...(detail.length ? detail : [el('p', 'Nenhuma despesa no mês.')]));
    } catch { failed = true; if (transactions.status !== 'fulfilled' || cashflow.textContent === 'Carregando…') cashflow.textContent = 'Indisponível'; breakdown.textContent = 'Indisponível'; }
    setStatus(status, failed ? 'Alguns dados não puderam ser consultados. Confira a conexão e o banco.' : 'Dados atualizados. Saldo atual independente do mês selecionado.', failed);
    for (const node of [balance, cashflow, breakdown]) node.setAttribute('aria-busy', 'false');
    refresh.disabled = false;
  }
  month.addEventListener('change', load);
  refresh.addEventListener('click', load);
  document.addEventListener('dashboard:routechange', e => { if (e.detail.route === 'dashboard') load(); });
  document.addEventListener('dashboard:financialchange', () => { if (router.current === 'dashboard') load(); });
  if (router.current === 'dashboard') load();
}
