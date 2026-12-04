// Stockage local IndexedDB. Une seule table "records" : {id, type, data..., updatedAt, deleted, dirty}
const NOM = 'rucher', VERSION = 1;
let base, cache = new Map();

const req = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });

export const uid = () => crypto.randomUUID ? crypto.randomUUID()
  : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

export async function ouvrir() {
  const r = indexedDB.open(NOM, VERSION);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('records', { keyPath: 'id' });
    r.result.createObjectStore('meta');
  };
  base = await req(r);
  const tous = await req(base.transaction('records').objectStore('records').getAll());
  cache = new Map(tous.map(x => [x.id, x]));
  navigator.storage?.persist?.();
}

// Écriture atomique de plusieurs enregistrements (tout ou rien).
export function ecrire(liste) {
  return new Promise((ok, ko) => {
    const t = base.transaction('records', 'readwrite');
    liste.forEach(x => t.objectStore('records').put(x));
    t.oncomplete = () => { liste.forEach(x => cache.set(x.id, x)); ok(liste); };
    t.onerror = t.onabort = () => ko(t.error);
  });
}
const prep = o => ({ ...o, id: o.id || uid(), updatedAt: new Date().toISOString(), dirty: 1, deleted: o.deleted || 0 });
export async function sauver(...objets) {
  const r = await ecrire(objets.map(prep));
  dispatchEvent(new Event('donnees-modifiees'));
  return r.length === 1 ? r[0] : r;
}
export const supprimer = id => sauver({ ...cache.get(id), deleted: 1 });
export const lire = id => cache.get(id);
export const liste = type => [...cache.values()].filter(x => x.type === type && !x.deleted);
export const tout = () => [...cache.values()];

export const metaLire = k => req(base.transaction('meta').objectStore('meta').get(k));
export const metaEcrire = (k, v) => req(base.transaction('meta', 'readwrite').objectStore('meta').put(v, k));

// Fusion d'enregistrements venant d'ailleurs : la modification la plus récente gagne.
export async function fusionner(entrants, { dirty = 0 } = {}) {
  const gagnants = entrants.filter(e => {
    const local = cache.get(e.id);
    return !local || Date.parse(e.updatedAt) > Date.parse(local.updatedAt);
  }).map(e => ({ ...e, dirty }));
  if (gagnants.length) await ecrire(gagnants);
  return gagnants.length;
}
