// Petites briques d'interface : création d'éléments, champs à gros boutons.
export function h(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...enfants.flat(9).filter(x => x != null && x !== false));
  return e;
}
export function toast(msg, erreur = false) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = 'visible' + (erreur ? ' erreur' : '');
  clearTimeout(t._t); t._t = setTimeout(() => t.className = '', erreur ? 6000 : 3000);
}
export const bouton = (texte, action, classe = '') => h('button', { type: 'button', class: classe, onclick: async ev => {
  const b = ev.currentTarget;
  if (b.disabled) return;
  b.disabled = true;
  try { await action(); } catch (e) { toast(e.message, true); } finally { b.disabled = false; }
} }, texte);
export const lien = (texte, href, classe = '') => h('a', { href, class: 'bouton ' + classe }, texte);

const bloc = (titre, ...c) => h('div', { class: 'champ' }, h('span', { class: 'titre' }, titre), ...c);

export function choix(o, cle, titre, options, maj) {
  const zone = h('div', { class: 'puces' });
  const dessiner = () => zone.replaceChildren(...options.map(x => {
    const [v, lib] = Array.isArray(x) ? x : [x, x];
    return h('button', { type: 'button', class: o[cle] === v ? 'puce active' : 'puce', 'aria-pressed': String(o[cle] === v),
      onclick: () => { o[cle] = o[cle] === v ? null : v; dessiner(); maj?.(); } }, lib);
  }));
  dessiner();
  return bloc(titre, zone);
}
export function compteur(o, cle, titre, { pas = 1, min = 0 } = {}) {
  const i = h('input', { inputmode: 'decimal', value: o[cle] ?? '', placeholder: '—', 'aria-label': titre,
    oninput: () => o[cle] = i.value === '' ? null : i.value.replace(',', '.') });
  const aj = d => { o[cle] = Math.max(min, Math.round(((+o[cle] || 0) + d) * 100) / 100); i.value = o[cle]; };
  return bloc(titre, h('div', { class: 'compteur' }, h('button', { type: 'button', onclick: () => aj(-pas), 'aria-label': 'moins' }, '−'), i,
    h('button', { type: 'button', onclick: () => aj(pas), 'aria-label': 'plus' }, '+')));
}
export function saisie(o, cle, titre, type = 'text') {
  const i = h(type === 'zone' ? 'textarea' : 'input', { ...(type === 'zone' ? { rows: 4 } : { type }), 'aria-label': titre,
    oninput: () => o[cle] = i.value });
  i.value = o[cle] ?? '';
  return bloc(titre, i);
}
export function liste(o, cle, titre, options, maj) {
  const s = h('select', { 'aria-label': titre, onchange: () => { o[cle] = s.value || null; maj?.(); } },
    h('option', { value: '' }, '— choisir —'), options.map(([v, l]) => h('option', { value: v }, l)));
  s.value = o[cle] ?? '';
  return bloc(titre, s);
}
// Photo réduite avant stockage pour rester dans les limites gratuites.
export async function reduirePhoto(fichier, max = 1000) {
  const img = await createImageBitmap(fichier);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement('canvas'), { width: img.width * k, height: img.height * k });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}
export const table = (entetes, lignes) => h('div', { class: 'tableau' }, h('table', {}, h('tr', {}, entetes.map(x => h('th', {}, x))),
  lignes.map(l => h('tr', {}, l.map(x => h('td', {}, x))))));
