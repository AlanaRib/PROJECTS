// Navegação por hash, sem dependências e compatível com GitHub Pages.
export function initRouter() {
  const main = document.querySelector('#main-content');
  const title = document.querySelector('#page-title');
  const links = [...document.querySelectorAll('.main-nav [data-route]')];
  const views = new Map(links.map(link => [
    link.dataset.route, document.getElementById(link.dataset.route)
  ]).filter(([, view]) => view));
  let current = null;

  function render({ focus = false } = {}) {
    const hash = location.hash.slice(1);
    // O link de acessibilidade não deve trocar de módulo.
    if (hash === 'main-content' && current) return;
    const route = views.has(hash) ? hash : 'dashboard';
    if (hash && hash !== route && hash !== 'main-content') {
      history.replaceState(null, '', '#' + route);
    }
    for (const [key, view] of views) {
      const active = key === route;
      view.hidden = !active;
      // Sobrescreve somente a regra provisória de exibição por :target.
      view.style.display = active ? (key === 'dashboard' ? 'grid' : 'block') : 'none';
    }
    for (const link of links) {
      if (link.dataset.route === route) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    const label = links.find(link => link.dataset.route === route)?.textContent.trim() || 'Visão geral';
    title.textContent = label;
    document.title = label + ' | Dashboard financeiro';
    if (focus && current !== route) {
      main.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    current = route;
    document.dispatchEvent(new CustomEvent('dashboard:routechange', { detail: { route } }));
  }

  window.addEventListener('hashchange', () => render({ focus: true }));
  render();
  return {
    navigate(route) {
      if (!views.has(route)) return false;
      if (location.hash === '#' + route) render();
      else location.hash = route;
      return true;
    },
    get current() { return current; }
  };
}
