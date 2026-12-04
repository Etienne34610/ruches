// Synchronisation avec Supabase (offre gratuite) via son API REST : aucune bibliothèque externe.
import * as db from './db.js';
let enCours = false;

export const config = () => db.metaLire('sync');

async function appel(c, chemin, options = {}, jeton) {
  const r = await fetch(c.url.replace(/\/+$/, '') + chemin, { ...options, headers: {
    apikey: c.cle, 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}), ...options.headers } });
  const txt = await r.text();
  if (!r.ok) throw new Error(`Serveur ${r.status} : ${txt.slice(0, 200)}`);
  return txt ? JSON.parse(txt) : null;
}

export async function connecter(url, cle, email, motDePasse) {
  const c = { url: url.trim(), cle: cle.trim(), email: email.trim() };
  if (!/^https?:\/\//.test(c.url)) throw new Error('L’adresse doit commencer par https://');
  const s = await appel(c, '/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: c.email, password: motDePasse }) });
  await db.metaEcrire('sync', { ...c, jeton: s.access_token, rafraichir: s.refresh_token, expire: Date.now() + s.expires_in * 1000 });
  await db.metaEcrire('curseur', 0);
  // Premier lien : tout ce qui est local doit être envoyé.
  await db.ecrire(db.tout().map(x => ({ ...x, dirty: 1 })));
}

async function jeton() {
  let c = await config();
  if (Date.now() > c.expire - 60000) {
    const s = await appel(c, '/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: c.rafraichir }) });
    c = { ...c, jeton: s.access_token, rafraichir: s.refresh_token, expire: Date.now() + s.expires_in * 1000 };
    await db.metaEcrire('sync', c);
  }
  return c;
}

export async function synchroniser() {
  if (enCours || !(await config()) || !navigator.onLine) return null;
  enCours = true;
  try {
    const c = await jeton();
    // 1. Envoi des modifications locales, par paquets.
    const aEnvoyer = db.tout().filter(x => x.dirty);
    for (let i = 0; i < aEnvoyer.length; i += 100) {
      const lot = aEnvoyer.slice(i, i + 100);
      await appel(c, '/rest/v1/records?on_conflict=user_id,id', { method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(lot.map(({ dirty, ...x }) => ({ id: x.id, updated_at: x.updatedAt, data: x }))) }, c.jeton);
      // On ne marque "envoyé" que si l'enregistrement n'a pas été modifié entre-temps.
      await db.ecrire(lot.filter(x => db.lire(x.id).updatedAt === x.updatedAt).map(x => ({ ...x, dirty: 0 })));
    }
    // 2. Réception des nouveautés depuis le dernier numéro de séquence connu.
    let curseur = (await db.metaLire('curseur')) || 0, recus = 0;
    for (;;) {
      const l = await appel(c, `/rest/v1/records?select=seq,data&seq=gt.${curseur}&order=seq.asc&limit=200`, {}, c.jeton);
      if (!l.length) break;
      recus += await db.fusionner(l.map(x => x.data));
      curseur = l[l.length - 1].seq;
      await db.metaEcrire('curseur', curseur);
    }
    await db.metaEcrire('derniereSync', new Date().toISOString());
    return { envoyes: aEnvoyer.length, recus };
  } finally { enCours = false; }
}
