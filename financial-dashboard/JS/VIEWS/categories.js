import { categoryTypes, categoryColors, listCategories, createCategory, updateCategory, setCategoryActive, deleteCategory } from '../SERVICES/categories.service.js?v=2';

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(text, action) {
  const b = el('button', text, 'button-secondary');
  b.type = 'button';
  b.addEventListener('click', action);
  return b;
}
function safeColor(value) { return /^#[0-9a-f]{6}$/i.test(value ?? '') ? value : '#74854B'; }

export function initCategories(router) {
  const root = document.querySelector('#settings');
  const find = id => root.querySelector('#' + id);
  const dialog = find('category-dialog'), form = find('category-form'), status = find('categories-status');
  const add = find('category-add'), refresh = find('category-refresh'), filter = find('category-filter');
  const save = find('category-save'), cancel = find('category-cancel'), error = find('category-error');
  const color = form.elements.namedItem('color'), palette = find('category-palette');
  let records = [], editing = null, busy = false, loaded = false;
  function notify(text, isError = false) {
    status.textContent = text; status.dataset.error = String(isError);
  }
  function setBusy(value) {
    busy = value;
    add.disabled = refresh.disabled = filter.disabled = save.disabled = cancel.disabled = value;
    root.querySelectorAll('.category-grid button, #category-form input, #category-form select, #category-palette button').forEach(b => b.disabled = value);
    root.setAttribute('aria-busy', String(value));
  }
  function syncColor() {
    find('category-color-label').textContent = color.value.toUpperCase();
    palette.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.color.toLowerCase() === color.value.toLowerCase())));
  }
  for (const value of categoryColors) {
    const swatch = el('button', null, 'category-swatch');
    swatch.type = 'button'; swatch.dataset.color = value; swatch.style.backgroundColor = value;
    swatch.setAttribute('aria-label', 'Selecionar cor ' + value);
    swatch.title = value;
    swatch.addEventListener('click', () => { color.value = value; syncColor(); });
    palette.append(swatch);
  }
  color.addEventListener('input', syncColor);
  function render() {
    for (const type of ['income','expense']) {
      const grid = find('categories-' + type), count = find('categories-' + type + '-count');
      grid.replaceChildren();
      const group = records.filter(c => c.type === type);
      count.textContent = loaded ? String(group.filter(c => c.is_active).length) + ' ativas' : '—';
      if (!loaded) continue;
      const visible = group.filter(c => filter.value === 'all' || c.is_active === (filter.value === 'active'));
      if (!visible.length) {
        grid.append(el('p', group.length ? 'Nenhuma categoria neste filtro.' : 'Nenhuma categoria cadastrada por aqui ainda.', 'empty-state'));
        continue;
      }
      for (const category of visible) {
        const card = el('article', null, 'category-card');
        card.style.borderLeftColor = safeColor(category.color);
        const heading = el('div', null, 'category-heading');
        const dot = el('span', null, 'category-dot'); dot.style.backgroundColor = safeColor(category.color); dot.setAttribute('aria-hidden','true');
        const name = el('h3', category.name);
        const badge = el('span', category.is_active ? 'Ativa' : 'Inativa', 'account-state');
        badge.dataset.active = String(category.is_active);
        heading.append(dot, name, badge);
        const actions = el('div', null, 'component-actions');
        actions.append(button('Editar', () => openForm(category)), button(category.is_active ? 'Desativar' : 'Reativar', () => toggle(category)));
        const remove = button('Excluir', () => removePermanently(category), true);
        remove.className = 'button-danger';
        remove.setAttribute('aria-label', 'Excluir permanentemente ' + category.name);
        actions.append(remove);
        card.append(heading, actions); grid.append(card);
      }
    }
  }
  async function load(message = '') {
    if (busy) return;
    setBusy(true); notify('Carregando categorias…');
    try { records = await listCategories(); loaded = true; render(); notify(message || 'Categorias atualizadas.'); }
    catch { records = []; loaded = false; render(); notify('Não foi possível consultar as categorias. Confira a conexão e tente atualizar.', true); }
    finally { setBusy(false); }
  }
  function openForm(category = null) {
    if (busy) return;
    editing = category?.id ?? null;
    form.reset(); error.textContent = '';
    find('category-dialog-title').textContent = editing ? 'Editar categoria' : 'Nova categoria';
    form.elements.namedItem('name').value = category?.name ?? '';
    form.elements.namedItem('type').value = category?.type ?? 'expense';
    color.value = safeColor(category?.color);
    syncColor(); dialog.showModal(); form.elements.namedItem('name').focus();
  }
  async function removePermanently(category) {
    if (busy || !window.confirm('Excluir permanentemente a categoria "' + category.name + '"? Esta ação não pode ser desfeita.')) return;
    setBusy(true);
    try {
      await deleteCategory(category.id);
    } catch (e) {
      notify(e?.code === '23503'
        ? 'Esta categoria possui registros vinculados e não pode ser excluída. Desative-a para preservar o histórico.'
        : e?.code === '42501'
          ? 'A exclusão não está autorizada. Confira se a migração de exclusão foi executada no Supabase.'
          : 'Não foi possível confirmar a exclusão. Atualize a lista antes de tentar novamente.', true);
      return;
    } finally { setBusy(false); }
    await load('Categoria excluída permanentemente.');
  }
  async function toggle(category) {
    if (busy || !window.confirm(category.is_active ? 'Desativar esta categoria? O registro será preservado.' : 'Reativar esta categoria?')) return;
    setBusy(true);
    try { await setCategoryActive(category.id, !category.is_active); }
    catch { notify('Não foi possível confirmar a alteração. Atualize a lista antes de tentar novamente.', true); return; }
    finally { setBusy(false); }
    await load('Situação da categoria atualizada.');
  }
  form.addEventListener('submit', async event => {
    event.preventDefault(); if (busy) return;
    const values = Object.fromEntries(new FormData(form)), id = editing;
    setBusy(true); error.textContent = '';
    try {
      if (id) await updateCategory(id, values); else await createCategory(values);
      dialog.close();
    } catch (e) {
      error.textContent = e?.code === '23505' ? 'Já existe uma categoria com esse nome e tipo. Procure também entre as inativas.'
        : e instanceof Error && /^(Informe|Selecione)/.test(e.message) ? e.message
        : 'Não foi possível confirmar o salvamento. Feche o formulário e atualize a lista antes de tentar novamente.';
      return;
    } finally { setBusy(false); }
    await load(id ? 'Categoria atualizada.' : 'Categoria cadastrada.');
  });
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  cancel.addEventListener('click', () => dialog.close());
  add.addEventListener('click', () => openForm());
  refresh.addEventListener('click', () => load());
  filter.addEventListener('change', render);
  document.addEventListener('dashboard:routechange', event => {
    if (event.detail.route === 'settings') load();
    else if (dialog.open && !busy) dialog.close();
  });
  if (router.current === 'settings') load();
}
