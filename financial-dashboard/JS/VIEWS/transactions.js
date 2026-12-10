import { today, listAccounts } from '../SERVICES/accounts.service.js?v=4';
import { listTransactionCategories } from '../SERVICES/categories.service.js?v=3';
import { transactionTypes, paymentMethods, listTransactions, saveTransaction, deleteTransaction, validateTransaction } from '../SERVICES/transactions.service.js?v=2';
import { el, button, setStatus } from '../CORE/dom.js?v=1';
import { cents, formatCents } from '../CORE/money.js?v=1';

export function initTransactions(router) {
  const root = document.querySelector('#transactions');
  const $ = id => root.querySelector('#' + id);
  const form = $('transaction-form'), dialog = $('transaction-dialog');
  const month = $('transaction-month'), filter = $('transaction-filter');
  const status = $('transaction-status'), list = $('transaction-list'), error = $('transaction-error');
  const add = $('transaction-add'), refresh = $('transaction-refresh'), save = $('transaction-save'), cancel = $('transaction-cancel');
  const field = name => form.elements.namedItem(name);
  let rows = [], accounts = [], categories = [], previous = null, loading = null, busy = false, ready = false, uncertain = false;
  month.value = month.max = today().slice(0, 7);
  for (const [value, label] of Object.entries(paymentMethods)) field('payment_method').add(new Option(label, value));
  function notify(message, failed = false) { setStatus(status, message, failed); }
  function controls() {
    add.disabled = busy || !ready || uncertain; refresh.disabled = busy;
    month.disabled = filter.disabled = busy || uncertain;
    save.disabled = busy || uncertain; cancel.disabled = busy;
    form.querySelectorAll('input,select,textarea').forEach(input => {
      input.disabled = busy || uncertain || Boolean(input.closest('.form-field[hidden]'));
    });
    list.querySelectorAll('button').forEach(b => b.disabled = busy || uncertain || !ready);
    root.setAttribute('aria-busy', String(busy));
  }
  const nameOf = (items, id) => items.find(x => x.id === id)?.name || 'Registro indisponível';
  function render() {
    list.replaceChildren();
    if (!ready) return;
    const visible = rows.filter(row => filter.value === 'all' || row.type === filter.value);
    if (!visible.length) list.append(el('p', 'Nenhuma movimentação neste filtro.', 'empty-state'));
    for (const row of visible) {
      const card = el('article', null, 'account-card transaction-card');
      card.dataset.type = row.type;
      const route = nameOf(accounts, row.account_id) + (row.type === 'transfer' ? ' → ' + nameOf(accounts, row.destination_account_id) : ' · ' + nameOf(categories, row.category_id));
      const actions = el('div', null, 'component-actions');
      const removeButton = button('Excluir', () => remove(row), 'button-danger');
      removeButton.setAttribute('aria-label', 'Excluir permanentemente ' + row.description);
      actions.append(button('Editar', () => openForm(row)), removeButton);
      const amount = cents(row.amount);
      const displayAmount = row.type === 'income' ? '+ ' + formatCents(amount) : formatCents(row.type === 'expense' ? -amount : amount);
      card.append(el('h3', row.description), el('p', transactionTypes[row.type] + ' · ' + row.transaction_date.split('-').reverse().join('/'), 'muted'), el('p', displayAmount, 'account-amount'), el('p', route, 'muted'), actions);
      list.append(card);
    }
  }
  function load(message = '') {
    if (loading) return loading;
    if (busy) return Promise.resolve(false);
    const needsReview = uncertain;
    busy = true; ready = false; controls(); render(); notify('Carregando movimentações…');
    loading = (async () => {
      try {
        [rows, accounts, categories] = await Promise.all([Promise.resolve().then(() => listTransactions(month.value)), listAccounts(), listTransactionCategories()]);
        ready = true; render(); uncertain = false;
        notify(message || (needsReview ? 'Lista recarregada. Confira os registros antes de tentar novamente.' : 'Movimentações atualizadas.'));
        return true;
      } catch {
        ready = false; rows = []; accounts = []; categories = []; render();
        notify('Não foi possível consultar as movimentações. Confira a conexão e as migrações do banco.', true); return false;
      } finally { busy = false; loading = null; controls(); }
    })();
    return loading;
  }
  function fill(name, items, selected, oldId) {
    const select = field(name); select.replaceChildren(new Option('Selecione…', ''));
    for (const item of items.filter(x => x.is_active || x.id === oldId)) {
      select.add(new Option(item.name + (item.is_active ? '' : ' (inativa)'), item.id));
    }
    select.value = selected || ''; if (select.selectedIndex < 0) select.value = '';
  }
  function syncFields() {
    const transfer = field('type').value === 'transfer';
    for (const name of ['destination_account_id', 'category_id', 'payment_method']) {
      const show = name === 'destination_account_id' ? transfer : !transfer;
      field(name).closest('.form-field').hidden = !show;
      field(name).required = show;
    }
    fill('category_id', categories.filter(c => c.type === field('type').value), field('category_id').value, previous?.category_id);
    controls();
  }
  function openForm(row = null, type = 'expense') {
    if (busy || !ready || uncertain || dialog.open) return;
    previous = row; form.reset(); error.textContent = '';
    $('transaction-dialog-title').textContent = row ? 'Editar movimentação' : 'Nova movimentação';
    field('type').value = row?.type || type;
    for (const name of ['description', 'amount', 'notes']) field(name).value = row?.[name] ?? '';
    field('transaction_date').max = today(); field('transaction_date').value = row?.transaction_date || today();
    fill('account_id', accounts, row?.account_id, row?.account_id);
    fill('destination_account_id', accounts, row?.destination_account_id, row?.destination_account_id);
    fill('category_id', categories.filter(c => c.type === field('type').value), row?.category_id, row?.category_id);
    field('payment_method').value = row?.payment_method || 'pix';
    syncFields(); controls(); dialog.showModal(); field('description').focus();
  }
  async function remove(row) {
    if (busy || !ready || uncertain || !window.confirm('Excluir permanentemente esta movimentação? Os saldos serão recalculados.')) return;
    busy = true; controls();
    try { await deleteTransaction(row.id); }
    catch {
      uncertain = true; busy = false; controls();
      if (await load()) notify('Não foi possível confirmar a exclusão. Confira a lista atualizada antes de tentar novamente.', true);
      document.dispatchEvent(new Event('dashboard:financialchange')); return;
    }
    busy = false; await load('Movimentação excluída.');
    document.dispatchEvent(new Event('dashboard:financialchange'));
  }
  form.addEventListener('submit', async event => {
    event.preventDefault(); if (busy || uncertain || !ready) return;
    const values = Object.fromEntries(new FormData(form));
    try { validateTransaction(values, accounts, categories, previous); }
    catch (e) { error.textContent = e.message; return; }
    busy = true; controls(); error.textContent = '';
    try { await saveTransaction(values, accounts, categories, previous); dialog.close(); }
    catch {
      uncertain = true;
      month.value = values.transaction_date.slice(0, 7); filter.value = 'all';
      error.textContent = 'Não foi possível confirmar o salvamento. Feche o formulário e confira a lista atualizada antes de tentar novamente.';
      document.dispatchEvent(new Event('dashboard:financialchange')); return;
    }
    finally { busy = false; controls(); }
    month.value = values.transaction_date.slice(0, 7); filter.value = 'all';
    uncertain = true; controls();
    await load('Movimentação salva.'); document.dispatchEvent(new Event('dashboard:financialchange'));
  });
  field('type').addEventListener('change', syncFields);
  dialog.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
  dialog.addEventListener('close', () => { if (uncertain) load(); });
  cancel.addEventListener('click', () => dialog.close());
  add.addEventListener('click', () => openForm()); refresh.addEventListener('click', () => load());
  month.addEventListener('change', () => load()); filter.addEventListener('change', render);
  document.addEventListener('dashboard:routechange', e => { if (e.detail.route === 'transactions') load(); });
  controls();
  if (router.current === 'transactions') load();
  return { async openNewExpense() {
    const needsReview = uncertain;
    router.navigate('transactions');
    if (await load() && !needsReview && (router.current === 'transactions' || location.hash === '#transactions')) openForm(null, 'expense');
  } };
}
