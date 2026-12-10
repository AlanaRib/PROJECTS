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
export { supabase };
