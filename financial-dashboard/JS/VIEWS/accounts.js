import { accountTypes, today, listAccountBalances, createAccount, updateAccount, setAccountActive, deleteAccount } from '../SERVICES/accounts.service.js?v=3';

import { cents, formatCents, sumCents } from '../CORE/money.js?v=1';
const dateLabel = value => value.split('-').reverse().join('/');
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(text, action, secondary = false) {
  const b = el('button', text, secondary ? 'button-secondary' : '');
  b.type = 'button';
  b.addEventListener('click', action);
  return b;
}

export function initAccounts(router) {
  const root = document.querySelector('#accounts');
  const dialog = root.querySelector('#account-dialog');
  const form = root.querySelector('#account-form');
  const status = root.querySelector('#accounts-status');
  const list = root.querySelector('#account-list');
  const filter = root.querySelector('#account-filter');
  const add = root.querySelector('#account-add');
  const refresh = root.querySelector('#account-refresh');
  const save = root.querySelector('#account-save');
  const cancel = root.querySelector('#account-cancel');
  const error = root.querySelector('#account-error');
  const total = root.querySelector('#account-total');
  const count = root.querySelector('#account-count');
  let records = [], editing = null, busy = false, loaded = false;
  const types = form.elements.namedItem('type');
  for (const [value, label] of Object.entries(accountTypes)) {
    const option = el('option', label); option.value = value; types.append(option);
  }

  function notify(text, isError = false) {
    status.textContent = text;
    status.dataset.error = String(isError);
  }
  function setBusy(value) {
    busy = value;
    add.disabled = refresh.disabled = filter.disabled = value;
    save.disabled = cancel.disabled = value;
    list.querySelectorAll('button').forEach(b => b.disabled = value);
    form.querySelectorAll('input,select').forEach(input => input.disabled = value);
    root.setAttribute('aria-busy', String(value));
  }
  function render() {
    list.replaceChildren();
    const active = records.filter(a => a.is_active);
    // Total das contas ativas, calculado pela view no banco.
    total.textContent = loaded ? formatCents(sumCents(active, 'current_balance')) : '—';
    count.textContent = loaded ? String(active.length) : '—';
    if (!loaded) return;
    const visible = records.filter(a => filter.value === 'all' || a.is_active === (filter.value === 'active'));
    if (!visible.length) {
      list.append(el('p', records.length ? 'Nenhuma conta neste filtro.' : 'Seu lago ainda não tem contas cadastradas. Adicione uma para começar.', 'empty-state'));
      return;
    }
    for (const account of visible) {
      const card = el('article', null, 'account-card');
      const heading = el('div', null, 'account-card-heading');
      const name = el('h3', account.name);
      const badge = el('span', account.is_active ? 'Ativa' : 'Inativa', 'account-state');
      badge.dataset.active = String(account.is_active);
      heading.append(name, badge);
      const actions = el('div', null, 'component-actions');
      actions.append(button('Editar', () => openForm(account), true),
        button(account.is_active ? 'Desativar' : 'Reativar', () => toggle(account), true));
        const remove = button('Excluir', () => removePermanently(account), true);
        remove.className = 'button-danger';
        remove.setAttribute('aria-label', 'Excluir permanentemente ' + account.name);
        actions.append(remove);
      card.append(heading, el('p', accountTypes[account.type] || 'Outra', 'muted'),
        el('p', 'Saldo atual', 'field-caption'),
        el('p', formatCents(cents(account.current_balance)), 'account-amount'),
        el('p', 'Saldo inicial: ' + formatCents(cents(account.initial_balance)), 'muted'),
        el('p', 'Referência: ' + dateLabel(account.balance_start_date), 'muted'), actions);
      list.append(card);
    }
  }
  async function load(message = '') {
    if (busy) return;
    setBusy(true); notify('Carregando contas…');
    try {
      records = await listAccountBalances(); loaded = true;
      render(); notify(message || 'Contas atualizadas.');
    } catch {
      loaded = false; records = []; render();
      notify('Não foi possível consultar as contas. Verifique a conexão e as permissões e tente atualizar.', true);
    } finally { setBusy(false); }
  }
  function openForm(account = null) {
    if (busy) return;
    editing = account?.id ?? null;
    form.reset(); error.textContent = '';
    root.querySelector('#account-dialog-title').textContent = editing ? 'Editar conta' : 'Nova conta';
    form.elements.namedItem('name').value = account?.name ?? '';
    types.value = account?.type ?? 'checking';
    form.elements.namedItem('initial_balance').value = account?.initial_balance ?? '0.00';
    const date = form.elements.namedItem('balance_start_date');
    date.max = today(); date.value = account?.balance_start_date ?? today();
    dialog.showModal(); form.elements.namedItem('name').focus();
  }
  async function removePermanently(account) {
    if (busy || !window.confirm('Excluir permanentemente a conta "' + account.name + '"? Esta ação não pode ser desfeita.')) return;
    setBusy(true);
    try {
      await deleteAccount(account.id);
    } catch (e) {
      notify(e?.code === '23503'
        ? 'Esta conta possui registros vinculados e não pode ser excluída. Desative-a para preservar o histórico.'
        : e?.code === '42501'
          ? 'A exclusão não está autorizada. Confira se a migração de exclusão foi executada no Supabase.'
          : 'Não foi possível confirmar a exclusão. Atualize a lista antes de tentar novamente.', true);
      return;
    } finally { setBusy(false); }
    await load('Conta excluída permanentemente.');
  }
  async function toggle(account) {
    if (busy || !window.confirm(account.is_active ? 'Desativar esta conta? O registro será preservado.' : 'Reativar esta conta?')) return;
    setBusy(true);
    let message = '';
    try { await setAccountActive(account.id, !account.is_active); message = 'Situação da conta atualizada.'; }
    catch { notify('Não foi possível confirmar a alteração. Atualize a lista antes de tentar novamente.', true); return; }
    finally { setBusy(false); }
    await load(message);
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(form));
    const id = editing;
    setBusy(true); error.textContent = '';
    try {
      if (id) await updateAccount(id, values); else await createAccount(values);
      dialog.close();
    } catch (e) {
      error.textContent = e instanceof Error && /^(Informe|Selecione)/.test(e.message) ? e.message : 'Não foi possível confirmar o salvamento. Feche o formulário e atualize a lista antes de tentar novamente.';
      return;
    } finally { setBusy(false); }
    await load(id ? 'Conta atualizada.' : 'Conta cadastrada.');
  });
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  cancel.addEventListener('click', () => dialog.close());
  add.addEventListener('click', () => openForm());
  refresh.addEventListener('click', () => load());
  filter.addEventListener('change', render);
  document.addEventListener('dashboard:routechange', event => {
    if (event.detail.route === 'accounts') load();
    else if (dialog.open && !busy) dialog.close();
  });
  if (router.current === 'accounts') load();
}
