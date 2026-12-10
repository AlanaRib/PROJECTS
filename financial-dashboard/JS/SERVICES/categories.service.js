import { supabase, execute, readAll } from '../CORE/database.js?v=2';
const fields = 'id,name,type,color,icon,is_active';
export const categoryTypes = Object.freeze({ income: 'Receita', expense: 'Despesa' });
export const categoryColors = Object.freeze(['#B8C568','#74854B','#43563D','#92B8B3','#628E9D','#E9A49F','#AF6952','#EDBD65','#A39AB8','#493329','#E8D8BF','#FAF1E6']);

export function validateCategory(values) {
  const name = String(values.name ?? '').trim();
  const type = values.type;
  const color = String(values.color ?? '');
  if (!name || name.length > 120) throw new Error('Informe um nome de até 120 caracteres.');
  if (!Object.hasOwn(categoryTypes, type)) throw new Error('Selecione o tipo da categoria.');
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error('Selecione uma cor válida.');
  return { name, type, color: color.toUpperCase() };
}
export function listCategories() {
  return readAll(() => supabase.from('categories').select(fields).order('type').order('is_active', { ascending: false }).order('name').order('id'));
}
export function listTransactionCategories() {
  return readAll(() => supabase.from('categories').select('id,name,type,is_active').order('name').order('id'));
}
export function createCategory(values) {
  return execute(supabase.from('categories').insert(validateCategory(values)).select(fields).single());
}
export function updateCategory(id, values) {
  return execute(supabase.from('categories').update(validateCategory(values)).eq('id', id).select(fields).single());
}
export function setCategoryActive(id, active) {
  return execute(supabase.from('categories').update({ is_active: Boolean(active) }).eq('id', id).select(fields).single());
}

export function deleteCategory(id) {
  return execute(supabase.from('categories').delete().eq('id', id).select('id').single());
}
