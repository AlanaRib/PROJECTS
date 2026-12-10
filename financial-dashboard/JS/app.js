// Inicialização protegida por sessão e autorização. Indicadores realizados consultados no banco.
import { initRouter } from './router.js?v=2';
import { setStatus } from './CORE/dom.js?v=1';
function withTimeout(promise, ms = 12000) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Tempo limite da autenticação')), ms);
  })]).finally(() => clearTimeout(timer));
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
    try {
      const { initAccounts } = await withTimeout(import("./VIEWS/accounts.js?v=4"));
      initAccounts(router);
    } catch {
      setStatus(document.querySelector("#accounts-status"), "Não foi possível carregar o módulo de contas. Recarregue a página.", true);
      document.querySelector("#account-filter").disabled = true;
      document.querySelector("#account-add").disabled = true;
      document.querySelector("#account-refresh").disabled = true;
    }
    try {
      const { initCategories } = await withTimeout(import("./VIEWS/categories.js?v=3"));
      initCategories(router);
    } catch {
      setStatus(document.querySelector("#categories-status"), "Não foi possível carregar as categorias. Recarregue a página.", true);
      document.querySelector("#category-filter").disabled = true;
      document.querySelector("#category-add").disabled = true;
      document.querySelector("#category-refresh").disabled = true;
    }
    try {
      const { initTransactions } = await withTimeout(import('./VIEWS/transactions.js?v=2'));
      const transactions = initTransactions(router);
      const quick = document.querySelector('#quick-expense');
      quick.disabled = false;
      quick.addEventListener('click', () => transactions.openNewExpense());
    } catch {
      setStatus(document.querySelector('#transaction-status'), 'Não foi possível carregar as movimentações. Recarregue a página.', true);
      for (const id of ['transaction-add', 'transaction-month', 'transaction-filter']) document.getElementById(id).disabled = true;
      document.querySelector('#transaction-refresh').disabled = true;
    }
    try {
      const { initIncome } = await withTimeout(import('./VIEWS/income.js?v=1'));
      initIncome(router);
    } catch {
      setStatus(document.querySelector('#income-status'), 'Não foi possível carregar o módulo de rendimentos. Recarregue a página.', true);
      for (const id of ['income-add','income-generate','income-refresh','income-month']) document.getElementById(id).disabled = true;
    }
    try {
      const { initDashboard } = await withTimeout(import('./VIEWS/dashboard.js?v=2'));
      initDashboard(router);
    } catch {
      setStatus(document.querySelector('#dashboard-status'), 'Não foi possível carregar os indicadores. Recarregue a página.', true);
      document.querySelector('#period').disabled = document.querySelector('#dashboard-refresh').disabled = true;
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
