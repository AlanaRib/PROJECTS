// Cliente compartilhado com a autenticação. RLS é aplicada no servidor.
import { supabase } from './supabase.js?v=2';

export async function execute(query, timeout = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const { data, error } = await query.abortSignal(controller.signal);
    if (error) throw error;
    return data;
  } finally { clearTimeout(timer); }
}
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

export { supabase };
