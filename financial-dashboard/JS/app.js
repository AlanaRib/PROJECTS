// Inicialização e eventos globais. Nenhuma conexão ou persistência real nesta etapa.
import { initRouter } from './router.js';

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

function initApp() {
  const router = initRouter();
  initPeriod();
  initQuickExpense(router);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp, { once: true });
} else {
  initApp();
}
