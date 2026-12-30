// Graphique en camembert (SVG, sans bibliothèque). Chaque part porte aussi son libellé, son nombre et son pourcentage.
const pt = (cx, cy, r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
export function camembert(parts, { taille = 160 } = {}) {
  const total = parts.reduce((s, p) => s + p.n, 0), c = taille / 2, r = c - 2;
  const vue = parts.filter(p => p.n > 0);
  let corps = '';
  if (!total) corps = `<circle cx="${c}" cy="${c}" r="${r}" fill="#e6e0d2"/>`;
  else if (vue.length === 1) corps = `<circle cx="${c}" cy="${c}" r="${r}" fill="${vue[0].couleur}"/>`;
  else { let a0 = 0; corps = vue.map(p => { const a1 = a0 + 2 * Math.PI * p.n / total, [x0, y0] = pt(c, c, r, a0), [x1, y1] = pt(c, c, r, a1);
    const d = `M${c},${c} L${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1.toFixed(2)},${y1.toFixed(2)} Z`; a0 = a1; return `<path d="${d}" fill="${p.couleur}" stroke="#fff" stroke-width="2"/>`; }).join(''); }
  const legende = parts.map(p => `<li><i style="background:${p.couleur}"></i>${p.lib} : <b>${p.n}</b>${total ? ` (${Math.round(100 * p.n / total)} %)` : ''}</li>`).join('');
  const e = document.createElement('div'); e.className = 'camembert';
  e.innerHTML = `<svg viewBox="0 0 ${taille} ${taille}" width="${taille}" height="${taille}" role="img" aria-label="${parts.map(p => `${p.lib} ${p.n}`).join(', ')}">${corps}</svg><ul>${legende}</ul>`;
  return e;
}
