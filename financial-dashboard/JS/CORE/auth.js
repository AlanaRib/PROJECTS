import { supabase } from './supabase.js?v=2';

export async function assertAuthorized() {
  const { data, error } = await supabase.rpc('is_financial_owner');
  if (error) throw error;

  if (data !== true) {
    const denied = new Error('Esta conta não possui acesso ao dashboard.');
    denied.code = 'ACCESS_DENIED';
    try {
      await signOut();
    } catch (logoutError) {
      // Uma falha na limpeza da sessão não altera a decisão de acesso.
      denied.cause = logoutError;
    }
    throw denied;
  }
}

export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  await assertAuthorized();
  return data.user;
}

export async function getUser() {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData.session) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    if (error.status === 401 || error.status === 403) return null;
    throw error;
  }
  await assertAuthorized();
  return data.user;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw error;
}

export function watchSignOut(callback) {
  return supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') callback();
  }).data.subscription;
}

export function goToLogin() {
  location.replace(new URL('login.html', document.baseURI).href);
}
export function goToDashboard() {
  location.replace(new URL('index.html', document.baseURI).href);
}
