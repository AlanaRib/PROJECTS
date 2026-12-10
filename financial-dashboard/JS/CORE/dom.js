// Elementos e estados comuns da interface. Texto de registros nunca é HTML.
export function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function button(text, action, className = 'button-secondary') {
  const node = el('button', text, className);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

export function setStatus(node, text, isError = false) {
  node.textContent = text;
  node.dataset.error = String(isError);
}
