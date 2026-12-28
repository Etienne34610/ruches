// Cahier de miellerie et registre d'élevage : documents construits à partir des données de l'application.
import * as db from './db.js';
import { num, dateFr, rucher as nomRucher } from './model.js';
import * as F from './factures.js';

const dansAnnee = a => x => (x.date || '').startsWith(String(a));
const parDate = (a, b) => (a.date || '').localeCompare(b.date || '');
const numRuche = id => db.lire(id)?.numero ?? '?';
const refs = ids => [...new Set(ids)].map(numRuche).sort((a, b) => String(a).localeCompare(String(b), 'fr', { numeric: true })).join(', ');
const arrondi = n => Math.round(n * 100) / 100;
function grouper(l, cle) { const m = new Map(); l.forEach(x => { const k = cle(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }); return [...m.values()]; }
const numeroLot = id => db.lire(id)?.numero;

export const anneesDisponibles = () => {
  const s = new Set([new Date().getFullYear()]);
  ['traitement', 'recolte', 'vente', 'lot', 'miel', 'operation'].flatMap(db.liste).forEach(x => /^\d{4}/.test(x.date || '') && s.add(+x.date.slice(0, 4)));
  return [...s].sort((a, b) => b - a);
};

// ---------- Registre d'élevage ----------
const genre = t => t.produit === 'Comptage varroa' ? 'comptage' : t.categorie === 'Nourrissement' ? 'nourrissement' : 'soin';
function lignesSoins(a) {
  const l = db.liste('traitement').filter(dansAnnee(a)).sort(parDate);
  return grouper(l, t => [t.date, t.rucherId || '', t.produit, t.lot || '', t.quantite ?? '', t.unite || '', t.dateFin || ''].join('|')).map(g => {
    const t = g[0], q = g.map(x => num(x.quantite)).filter(x => x != null);
    const dose = t.quantite != null ? `${t.quantite} ${t.unite || ''}`.trim() + ' / ruche' : '';
    return { genre: genre(t), date: t.date, rucherId: t.rucherId || '', rucher: nomRucher(t.rucherId), produit: t.produit || '—', lot: t.lot || '', nb: g.length, refs: refs(g.map(x => x.rucheId)),
      moyenne: q.length ? arrondi(q.reduce((s, x) => s + x, 0) / q.length) : '',
      commentaires: [genre(t) === 'comptage' ? '' : dose, t.dateFin ? 'fin ' + dateFr(t.dateFin) : '', ...new Set(g.map(x => x.notes).filter(n => n && n !== t.categorie))].filter(Boolean).join(' · ') };
  });
}
export function registre(a) {
  const soc = F.societe(), soins = lignesSoins(a);
  const depl = db.liste('operation').filter(o => o.nature === 'Déplacement' && dansAnnee(a)(o)).sort(parDate);
  const deplacements = grouper(depl, o => o.date + '|' + o.detail + '|' + (o.motif || '')).map(g => { const [d, f] = (g[0].detail || '').split(' → ');
    return { date: g[0].date, depart: d || '—', arrivee: f || '—', motif: g[0].motif || '', nb: g.length, refs: refs(g.map(x => x.rucheId)) }; });
  const ids = new Set([...db.liste('rucher').filter(r => db.liste('ruche').some(x => x.rucherId === r.id)).map(r => r.id), ...soins.map(s => s.rucherId)]);
  const ruchers = [...ids].map(id => ({ id, nom: nomRucher(id), commune: db.lire(id)?.commune || '', soins: soins.filter(s => s.rucherId === id) })).sort((x, y) => x.nom.localeCompare(y.nom, 'fr'));
  return { annee: a, soc, ruchers, comptages: soins.filter(s => s.genre === 'comptage'), medic: soins.filter(s => s.genre === 'soin'), nourrissements: soins.filter(s => s.genre === 'nourrissement'), deplacements, nbInterventions: soins.length };
}

// ---------- Cahier de miellerie ----------
export function cahier(a) {
  const soc = F.societe(), an = dansAnnee(a);
  // Récoltes : une ligne par lot, ou par date et type de miel pour les récoltes sans lot.
  const rec = db.liste('recolte').filter(an).filter(r => num(r.poids) > 0);
  const lotsVus = new Set(), lignes = [];
  grouper(rec.filter(r => r.lotId), r => r.lotId).forEach(g => { const lot = db.lire(g[0].lotId); if (!lot) return; lotsVus.add(lot.id);
    const kg = num(lot.poids) > 0 ? num(lot.poids) : g.reduce((s, r) => s + num(r.poids), 0);
    lignes.push({ date: lot.date || g[0].date, origines: [...new Set(g.map(r => nomRucher(r.rucherId)))].join(', '), miel: lot.miel || '—', kg: arrondi(kg), lots: lot.numero, analyses: lot.humidite ? `Humidité ${lot.humidite} %` : '' }); });
  db.liste('lot').filter(an).filter(l => !lotsVus.has(l.id) && num(l.poids) > 0).forEach(l => lignes.push({ date: l.date, origines: l.origine || '—', miel: l.miel, kg: num(l.poids), lots: l.numero, analyses: l.humidite ? `Humidité ${l.humidite} %` : '' }));
  grouper(rec.filter(r => !r.lotId), r => r.date + '|' + (r.miel || '')).forEach(g => lignes.push({ date: g[0].date, origines: [...new Set(g.map(r => nomRucher(r.rucherId)))].join(', '), miel: g[0].miel || 'Non précisé',
    kg: arrondi(g.reduce((s, r) => s + num(r.poids), 0)), lots: 'sans numéro de lot', analyses: '' }));
  const recoltes = lignes.sort(parDate);
  const ventes = db.liste('vente').filter(an).filter(v => v.statut !== 'Réservée').sort(parDate);
  const doc = v => (v.factureId && db.lire(v.factureId)?.numero) || '—';
  const vrac = ventes.filter(v => !v.format).map(v => ({ date: v.date, client: v.client || '—', lot: numeroLot(v.lotId) || 'sans lot', kg: num(v.poids) || 0, doc: doc(v) }));
  const pros = ventes.filter(v => v.format).map(v => ({ date: v.date, client: v.client || '—', lot: numeroLot(v.lotId) || 'sans lot', article: `${v.miel} · pot ${v.format} g`, nb: num(v.nb) || 0, ddm: db.lire(v.lotId)?.ddm || '', doc: doc(v) }));
  const pots = db.liste('miel').filter(m => m.motif === 'Mise en pot' && m.format > 0 && an(m)).sort(parDate);
  const conditionnement = grouper(pots, m => m.lotId + '|' + m.date).map(g => { const lot = db.lire(g[0].lotId), n = f => g.filter(x => x.format === f).reduce((s, x) => s + x.quantite, 0);
    const autres = g.filter(x => ![1000, 500, 250].includes(x.format)).map(x => `${x.quantite} × ${x.format} g`).join(', ');
    return { lots: lot?.numero || 'sans lot', date: g[0].date, kg: arrondi(g.reduce((s, x) => s + x.quantite * x.format / 1000, 0)), n1000: n(1000) || '', n500: n(500) || '', n250: n(250) || '', autres, ddm: lot?.ddm || '', final: lot?.numero || '' }; });
  const clients = F.clients().map(c => ({ nom: c.nom, coord: [c.adresse, c.tel, c.email].filter(Boolean).join(' · '),
    lots: [...new Set(ventes.filter(v => v.client === c.nom && v.lotId).map(v => numeroLot(v.lotId)))].join(', ') }));
  const manques = { recoltesSansLot: rec.filter(r => !r.lotId).length, ventesSansLot: ventes.filter(v => !v.lotId).length, ventesSansFacture: ventes.filter(v => !v.factureId).length, napi: !!soc.napi, siret: !!soc.siret, nom: !!soc.nom };
  return { annee: a, soc, recoltes, vrac, pros, conditionnement, clients, manques };
}

export const DOCUMENTS_A_CONSERVER = [
  ['Administratif', [['Déclaration annuelle de détention et d’emplacement des ruchers (récépissé)', '5 ans'], ['Déclaration de la miellerie auprès de la DD(ETS)PP', '']]],
  ['Sanitaire', [['Registre d’élevage et ses pièces (ordonnances, analyses, comptes rendus de visite sanitaire)', '5 ans après la dernière inscription'], ['Factures d’achat des médicaments vétérinaires', '10 ans']]],
  ['Analyses', [['Bulletins d’analyse des cires ou facture du cirier (gaufrage à façon)', '5 ans'], ['Bulletins d’analyse du miel', '5 ans'], ['Échantillon des lots', '5 ans']]],
  ['Hygiène', [['Registre des opérations de nettoyage', '5 ans'], ['Certificats d’alimentarité du matériel au contact du miel (fûts, seaux, pots, couvercles)', '5 ans'], ['Fiches techniques (peintures de ruches et de fûts, produits de nourrissement)', '5 ans'], ['Factures d’achat (peintures, pots, seaux)', '10 ans']]],
  ['Traçabilité', [['Factures ou bons de livraison des ventes aux professionnels', '10 ans'], ['Cahier de miellerie', '5 ans']]]];
