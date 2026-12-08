// Somente credenciais públicas. Nunca utilizar service_role ou secret no navegador.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4?bundle';
export const supabase = createClient(
  'https://gbpzpmbituqmvabiynyg.supabase.co',
  'sb_publishable_dt-ZmhVCZbXGtqyD0PbVsw_Ny2PLVzq',
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'financial-dashboard-auth-v1' } }
);
