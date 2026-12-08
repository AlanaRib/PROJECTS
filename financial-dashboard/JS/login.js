const form = document.querySelector('#login-form');
const submit = document.querySelector('#login-submit');
const status = document.querySelector('#login-status');
const password = document.querySelector('#password');
const toggle = document.querySelector('#toggle-password');

function message(text, error = false) {
  status.textContent = text;
  status.dataset.error = String(error);
}

toggle.addEventListener('click', () => {
  const visible = password.type === 'password';
  password.type = visible ? 'text' : 'password';
  toggle.textContent = visible ? 'Ocultar' : 'Mostrar';
  toggle.setAttribute('aria-pressed', String(visible));
});
let auth;
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!auth || submit.disabled) return;
  submit.disabled = true;
  message('Entrando…');
  try {
    await auth.signIn(document.querySelector('#email').value.trim(), password.value);
    password.value = '';
    auth.goToDashboard();
  } catch (error) {
    password.value = '';
    message(error.status === 400 || error.status === 401
      ? 'E-mail ou senha incorretos, ou conta não confirmada.'
      : 'Não foi possível entrar. Verifique a conexão e tente novamente.', true);
    submit.disabled = false;
  }
});
try {
  auth = await import('./CORE/auth.js');
  try {
    if (await auth.getUser()) auth.goToDashboard();
    else { message(''); submit.disabled = false; }
  } catch {
    message('Não foi possível verificar a sessão. Você pode tentar entrar novamente.', true);
    submit.disabled = false;
  }
} catch {
  message('Não foi possível carregar a autenticação. Atualize a página e confira sua conexão.', true);
}
