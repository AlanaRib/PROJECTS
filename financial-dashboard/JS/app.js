// Inicialização protegida por sessão e autorização. Dados financeiros ainda são ilustrativos.
import { initRouter } from './router.js';
function withTimeout(promise, ms = 12000) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Tempo limite da autenticação')), ms);
  })]).finally(() => clearTimeout(timer));
}


function localMonth(date = new Date()) {
  return String(date.getFullYear()) + '-' + String(date.getMonth() + 1).padStart(2, '0');
}

function initPeriod() {
  const input = document.querySelector('#period');
  if (!input) return;
  input.value = localMonth();
  // Os indicadores atuais são fixos: não simular uma filtragem inexistente.
  input.disabled = true;
  input.title = 'Filtro disponível quando os dados financeiros forem conectados.';
}

function initQuickExpense(router) {
  const button = document.querySelector('#quick-expense');
  const region = document.querySelector('#notification-region');
  const expenses = document.querySelector('#expenses');
  if (!button || !region || !expenses) return;

  // A ação rápida encaminha ao módulo, sem aceitar dados pessoais no protótipo público.
  const notice = document.createElement('p');
  notice.hidden = true;
  notice.className = 'demo-notice';
  notice.textContent = 'O cadastro de despesas será disponibilizado após a configuração do banco e da autenticação. Nenhum lançamento foi registrado.';
  expenses.append(notice);

  button.disabled = false;
  button.addEventListener('click', () => {
    notice.hidden = false;
    region.textContent = '';
    router.navigate('expenses');
    // A mensagem está na própria tela; não duplicar a notificação visual.
  });
}

async function initApp() {
  const shell = document.querySelector('.app-shell');
  const status = document.querySelector('#auth-status');
  try {
    const auth = await withTimeout(import('./CORE/auth.js?v=3'));
    if (!await withTimeout(auth.getUser())) {
      auth.goToLogin();
      return;
    }
    auth.watchSignOut(auth.goToLogin);
    const router = initRouter();
    initPeriod();
    initQuickExpense(router);
    try {
      const { initAccounts } = await withTimeout(import("./VIEWS/accounts.js?v=2"));
      initAccounts(router);
    } catch {
      document.querySelector("#accounts-status").textContent = "Não foi possível carregar o módulo de contas. Recarregue a página.";
      document.querySelector("#account-add").disabled = true;
      document.querySelector("#account-refresh").disabled = true;
    }
    try {
      const { initCategories } = await withTimeout(import("./VIEWS/categories.js?v=2"));
      initCategories(router);
    } catch {
      document.querySelector("#categories-status").textContent = "Não foi possível carregar as categorias. Recarregue a página.";
      document.querySelector("#category-add").disabled = true;
      document.querySelector("#category-refresh").disabled = true;
    }
    const logout = document.querySelector('#logout');
    const doLogout = async () => {
      logout.disabled = true;
      try { await withTimeout(auth.signOut()); auth.goToLogin(); }
      catch {
        logout.disabled = false;
        document.querySelector('#notification-region').textContent = 'Não foi possível sair. Tente novamente.';
      }
    };
    logout.addEventListener('click', doLogout);
    status.hidden = true;
    document.querySelector("#auth-fallback").hidden = true;
    shell.hidden = false;
  } catch (error) {
    shell.hidden = true;
    status.textContent = error.code === 'ACCESS_DENIED'
      ? 'Esta conta não possui acesso ao dashboard.'
      : 'Não foi possível verificar sua sessão. Confira sua conexão ou abra a tela de login.';
    document.querySelector('#auth-fallback').hidden = false;
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp, { once: true });
} else {
  initApp();
}
