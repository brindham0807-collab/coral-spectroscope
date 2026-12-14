/**
 * Tiny DOM helpers. The UI is plain elements with CSS classes — no
 * framework, no virtual DOM, no per-frame rebuilds. Panels that change
 * every frame update individual text nodes instead of re-rendering.
 */

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of [].concat(children)) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
  return node;
}

/** A button wired to the shared audio feedback. */
export function button(label, onClick, opts = {}) {
  const cls = ['cs-btn', opts.variant ? `cs-btn--${opts.variant}` : '', opts.class ?? '']
    .filter(Boolean)
    .join(' ');
  return el('button', {
    class: cls,
    type: 'button',
    text: label,
    disabled: opts.disabled === true,
    'aria-label': opts.ariaLabel ?? label,
    title: opts.title ?? '',
    onClick,
    onPointerenter: opts.onHover,
  });
}

/** Format seconds as m:ss. */
export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Announce a message to screen readers via the live region. */
export function announce(text) {
  const region = document.getElementById('live-region');
  if (region) region.textContent = text;
}
