// Les écrans de l'application.
import * as db from './db.js';
import * as M from './model.js';
import * as PI from './pilotage.js';
import * as PL from './plans.js';
import * as R from './reines.js';
import { carteIdentite } from './vues-identite.js';
import * as S from './sync.js';
import * as V from './voice.js';
import * as P from './miel.js';
import { h, toast, bouton, lien, choix, compteur, saisie, liste, reduirePhoto, table } from './ui.js';

export const brouillons = {};   // saisies en cours, remplies au doigt ou à la voix
export const aller = x => { if (location.hash === x) dispatchEvent(new Event('hashchange')); else location.hash = x; };
const optRuches = (inactives = false) => M.ruches().filter(r => inactives || M.estActive(r)).map(r => [r.id, `Ruche ${r.numero} · ${M.rucher(r.rucherId)}`]);
const optRuchers = () => db.liste('rucher').sort((a, b) => a.nom.localeCompare(b.nom)).map(r => [r.id, r.nom]);
const titre = t => h('h1', {}, t);
const carte = (...c) => h('section', { class: 'carte' }, ...c);

export function brouillon(nom, rucheId, defauts = {}) {
  let b = brouillons[nom];
  if (!b || (rucheId && b.rucheId && b.rucheId !== rucheId)) b = brouillons[nom] = { date: M.aujourdhui(), ajouts: {}, ...defauts };
  if (rucheId) b.rucheId = rucheId;
  return b;
}
const valider = async (nom, action, message, retour) => { await action(brouillons[nom]); delete brouillons[nom]; toast(message); V.dire(message); aller(retour); };

// Validation appelée par le bouton ou par la voix.
export const validations = {
  visite: () => { const id = brouillons.visite.rucheId; return valider('visite', M.enregistrerVisite, 'Visite enregistrée', location.hash.startsWith('#/tournee/') ? location.hash : '#/ruche/' + id); },
  recolte: () => { const id = brouillons.recolte.rucheId; if (brouillons.recolte.tare) localStorage.setItem('tareHausse', brouillons.recolte.tare); return valider('recolte', M.enregistrerRecolte, 'Récolte enregistrée', '#/ruche/' + id); },
  traitement: () => valider('traitement', async b => {
    const ids = b.ruches?.length ? b.ruches : b.tout ? M.ruches().filter(r => M.estActive(r) && r.rucherId === b.rucherId).map(r => r.id) : [b.rucheId].filter(Boolean);
    if (!ids.length) throw new Error('Choisissez une ruche, ou un rucher entier.');
    if (!b.produit) throw new Error('Choisissez le produit.');
    const { tout, ajouts, ruches: _r, ...d } = b;
    await db.sauver(...ids.map(id => ({ ...d, id: undefined, type: 'traitement', rucheId: id, rucherId: db.lire(id).rucherId, quantite: M.num(b.quantite) })));
  }, 'Intervention enregistrée', '#/'),
  reine: () => { const id = brouillons.reine.rucheId; return valider('reine', async b => {
    if (!b.rucheId) throw new Error('Choisissez une ruche.');
    const { rucheId, motif, date, dateMort, ajouts, ...reine } = b;
    await M.remplacerReine(rucheId, reine, motif, date, dateMort || null);
  }, 'Reine enregistrée', '#/ruche/' + id); },
  essaim: () => valider('essaim', b => M.creerEssaim({ ...b, sourceId: b.rucheId, preleve: b }), 'Essaim créé', '#/ruches'),
};
export const validerBtn = nom => h('div', { class: 'valider' }, bouton('✔ Enregistrer', validations[nom], 'principal'),
  bouton('Annuler', () => { delete brouillons[nom]; history.back(); }));

export const DOUCEURS = [1, 1.5, 2, 2.5, 3, 3.5, 4].map(x => [x, String(x).replace('.', ',')]);
const joursDepuis = d => d ? Math.floor((Date.now() - Date.parse(d)) / 864e5) : null;
const euros = x => x.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
function signaux() {
  const l = [];
  M.alertesPoids().slice(0, 3).forEach(a => l.push({ n: 'r', href: '#/journaux/pesees', t: `⚠️ Baisse de poids : ruche ${a.ruche.numero}`, d: `${a.e.kg} kg en ${a.e.jours} j · ${M.rucher(a.ruche.rucherId)}` }));
  const av = PI.situation().filter(x => x.st.couleur !== 'v' && x.st.couleur !== 'g');
  if (av.length) l.push({ n: av.some(x => x.st.couleur === 'r') ? 'r' : 'o', href: '#/journaux', t: `🐝 ${av.length} colonie(s) à visiter`, d: `${av.filter(x => x.st.couleur === 'r').length} en retard · selon le calendrier de ${PI.MOIS[PI.moisDe()].toLowerCase()}` });
  const dus = db.liste('vente').filter(v => P.resteDu(v) > 0);
  if (dus.length) l.push({ n: 'o', href: '#/miel', t: `💶 ${dus.length} vente(s) à encaisser`, d: `${euros(M.somme(dus, P.resteDu))} · la plus ancienne : ${Math.max(...dus.map(v => joursDepuis(v.date) ?? 0))} jours` });
  const e = PL.parEcheance(), sg = PL.suggestions().length;
  if (e.retard.length || e.semaine.length) l.push({ n: e.retard.length ? 'r' : 'o', href: '#/planifier', t: `✅ ${e.retard.length} tâche(s) en retard · ${e.semaine.length} cette semaine`, d: [...e.retard, ...e.semaine].slice(0, 2).map(t => t.texte).join(' · ') });
  if (sg) l.push({ n: 'o', href: '#/planifier', t: `💡 ${sg} suggestion(s) à confirmer`, d: 'Hausses, reines, retraits de traitement…' });
  if (!l.length) l.push({ n: 'v', href: '#/journaux', t: '✔ Rien à signaler', d: 'Aucune alerte de poids, aucun impayé, aucune tâche.' });
  return l.map(x => h('a', { class: 'signal ' + x.n, href: x.href }, h('b', {}, x.t), h('span', {}, x.d)));
}
function accueil() {
  const s = M.statistiques(), an = M.aujourdhui().slice(0, 4);
  const vide = !db.liste('ruche').length;
  const gros = (i, t, href) => h('a', { class: 'bouton', href }, h('span', { class: 'ico' }, i), t);
  return [vide && carte(h('p', {}, 'Aucune donnée. Importez votre fichier « mes_donnees.json » ou créez votre premier rucher.'), lien('Importer mes données', '#/reglages', 'principal')),
    h('h2', { class: 'rubrique' }, 'À surveiller'), ...signaux(),
    h('h2', { class: 'rubrique' }, 'Au rucher'), lien('🐝 Visiter un rucher, ruche par ruche', '#/tournee', 'principal'), lien('📷 Scanner une ruche', '#/scanner'),
    h('div', { class: 'gros' }, gros('📋', 'Visite', '#/visite'), gros('⚖️', 'Pesée', '#/pesee'), gros('🍯', 'Récolte', '#/recolte'), gros('💊', 'Soin / nourrir', '#/traitement')),
    h('p', { class: 'discret' }, `${s.colonies} colonies · ${s.reines} reines · ${s.parAnnee.find(x => x[0] === an)?.[1] || 0} kg récoltés en ${an}`)];
}

export const filtre = { texte: '', rucher: null, tout: false, etat: new Map(), mere: null };
function listeRuches() {
  const zone = h('div', {}), alertes = new Set(M.alertesPoids().map(a => a.ruche.id));
  const meres = [...new Set(R.toutes().map(q => q.mereId).filter(Boolean))].map(id => db.lire(id)).filter(Boolean).map(q => [q.id, `${R.libelle(q)} (${R.filles(q.id).length} filles)`]);
  const pastille = r => !M.estActive(r) ? 'g' : alertes.has(r.id) ? 'r' : (j => j == null || j > 21 ? 'o' : 'v')(joursDepuis(r.derniereVisite));
  const dessiner = () => {
    const filles = filtre.mere ? new Set(R.filles(filtre.mere).filter(R.enRuche).map(q => q.rucheId)) : null;
    const l = M.ruches().filter(r => (filtre.tout || M.estActive(r)) && (!filtre.rucher || r.rucherId === filtre.rucher) && (!filtre.texte || String(r.numero).includes(filtre.texte)) && (!filles || filles.has(r.id)));
    const groupes = new Map();
    l.forEach(r => { const k = r.rucherId || ''; if (!groupes.has(k)) groupes.set(k, []); groupes.get(k).push(r); });
    const dflt = l.length <= 60 || !!filtre.texte || !!filtre.rucher || !!filtre.mere;
    zone.replaceChildren(h('p', { class: 'discret' }, `${l.length} ruche(s) · `, h('i', { class: 'pt v' }), ' à jour ', h('i', { class: 'pt o' }), ' à visiter ', h('i', { class: 'pt r' }), ' alerte ', h('i', { class: 'pt g' }), ' inactive'),
      ...[...groupes.keys()].sort((a, b) => M.rucher(a).localeCompare(M.rucher(b), 'fr')).flatMap(k => {
        const g = groupes.get(k), reinesActives = new Map(db.liste('reine').filter(q => q.rucheId && !q.dateFin).map(q => [q.rucheId, q])), ouvert = filtre.etat.has(k) ? filtre.etat.get(k) : dflt, na = g.filter(r => alertes.has(r.id)).length;
        return [h('button', { type: 'button', class: 'groupe', 'aria-expanded': String(ouvert), onclick: () => { filtre.etat.set(k, !ouvert); dessiner(); } },
          h('b', {}, `${ouvert ? '▾' : '▸'} ${M.rucher(k)}`), h('small', {}, `${g.length} ruche(s)${na ? ` · ${na} alerte(s)` : ''}`)),
          ...(ouvert ? g.slice(0, 150).map(r => { const j = joursDepuis(r.derniereVisite);
            return h('a', { class: 'ligne', href: '#/ruche/' + r.id }, h('b', { class: 'numero' }, r.numero),
              h('span', {}, h('strong', {}, r.statut || 'Statut à préciser'), h('small', {}, `${reinesActives.has(r.id) ? '👑 ' + R.libelle(reinesActives.get(r.id)) : 'sans reine'} · ${r.modele || '?'} · ${j == null ? 'jamais visitée' : j === 0 ? 'visitée aujourd’hui' : `visitée il y a ${j} j`}${alertes.has(r.id) ? ' · ⚠️ poids' : ''}`)),
              h('i', { class: 'pt ' + pastille(r), 'aria-hidden': 'true' })); }) : []),
          ...(ouvert && g.length > 150 ? [h('p', {}, 'Affinez avec la recherche.')] : [])]; }));
  };
  const i = h('input', { type: 'search', placeholder: '🔍 Numéro de ruche', value: filtre.texte, 'aria-label': 'Numéro de ruche', oninput: () => { filtre.texte = i.value.trim(); dessiner(); } });
  dessiner();
  return [h('div', { class: 'entete-liste' }, titre('Ruches'), h('a', { class: 'bouton pc-seul', href: '#/editer' }, '+ Nouvelle ruche / ruchette / RBC')), i,
    choix(filtre, 'rucher', 'Rucher', optRuchers(), dessiner),
    meres.length > 0 && liste(filtre, 'mere', 'Filles de la mère', meres, () => { dessiner(); aller('#/ruches'); }),
    filtre.mere && carte(h('p', {}, '👑 Filles de ', h('b', {}, R.libelle(db.lire(filtre.mere) || {})), ' uniquement.'), lien('📊 Performances de la descendance', '#/lignees/' + filtre.mere, 'principal'), bouton('Voir toutes les ruches', () => { filtre.mere = null; aller('#/ruches'); }, 'petit')),
    choix(filtre, 'tout', 'Afficher', [[false, 'Actives'], [true, 'Toutes']], () => { filtre.tout = !!filtre.tout; dessiner(); }), zone,
    h('a', { class: 'fab', href: '#/editer', 'aria-label': 'Nouvelle ruche' }, '+')];
}

export function descriptif(e) {
  if (e.type === 'visite') return ['Visite', [e.meteo, e.temperature != null && e.temperature !== '' && e.temperature + ' °C', e.oeufs && 'œufs : ' + e.oeufs,
    e.reineVue && 'reine vue : ' + e.reineVue, e.couvain && 'couvain ' + e.couvain, e.reserves && 'réserves ' + e.reserves, e.humeur && 'humeur ' + e.humeur, e.douceur != null && `douceur ${e.douceur}`, e.cadresAbeilles != null && e.cadresAbeilles !== '' && `${e.cadresAbeilles} cadres d’abeilles`, e.force, e.qualiteReine && 'reine ' + e.qualiteReine.toLowerCase(), e.sanitaire && 'sanitaire : ' + e.sanitaire, e.cellules && 'cellules royales',
    ...Object.entries(M.CADRES).map(([k, n]) => M.num(e[k]) != null && `${n} : ${e[k]}`),
    ...Object.entries(e.ajouts || {}).map(([k, v]) => v && `${v > 0 ? '+' : ''}${v} ${k}`), e.notes].filter(Boolean).join(' · ')];
  if (e.type === 'pesee') return ['Pesée', `${e.poids} kg ${M.texteVariation(M.variation(e)) ? '(' + M.texteVariation(M.variation(e)) + ')' : ''} ${e.notes || ''}`];
  if (e.type === 'recolte') return ['Récolte', `${e.poids ?? '?'} kg ${e.miel || ''} ${e.humidite ? '· ' + e.humidite + ' %' : ''} ${e.notes || ''}`];
  if (e.type === 'traitement') return [e.categorie, `${e.produit || ''} ${e.quantite ?? ''} ${e.unite || ''} ${e.lot ? '· lot ' + e.lot : ''} ${e.dateFin ? '· fin ' + M.dateFr(e.dateFin) : ''} ${e.notes || ''}`];
  if (e.type === 'mesure') return ['Mesure : ' + (({ douceur: 'douceur', essaimage: 'essaimage', hygiene: 'hygiénisme', varroa: 'varroa', epargne: 'épargne' })[e.critere] || e.critere), `${String(e.valeur).replace('.', ',')}${e.critere === 'hygiene' ? ' %' : e.critere === 'essaimage' ? (e.valeur <= 1 ? ' (a essaimé)' : ' (n’a pas essaimé)') : ''} ${e.meteo || ''} ${e.notes || ''}`];
  if (e.type === 'controle') return ['Contrôle extérieur', e.notes || 'Coup d’œil devant la ruche'];
  if (e.type === 'tache') return ['Tâche', `${e.texte} ${e.fait ? '✔' : '(à faire)'}`];
  return [e.nature, e.detail];
}
const evenement = (e, avecRuche) => { const [n, d] = descriptif(e); return h('div', { class: 'evt' },
  h('strong', {}, `${M.dateFr(e.date)} · ${avecRuche && e.rucheId ? 'Ruche ' + (db.lire(e.rucheId)?.numero ?? '?') + ' · ' : ''}${n}`), h('div', {}, d),
  e.photos?.map(p => db.lire(p)).filter(Boolean).map(p => h('img', { src: p.image, alt: 'photo de visite' })),
  ['visite', 'traitement', 'operation', 'recolte', 'pesee'].includes(e.type) && lien('✏️ Corriger', '#/corriger/' + e.id, 'petit'),
  bouton('Supprimer', async () => { if (confirm(M.messageSuppression(e))) { await M.supprimerEvenement(e); aller(location.hash); } }, 'petit')); };

function fiche(id) {
  const r = db.lire(id);
  if (!r) return [titre('Ruche introuvable')];
  const q = M.reineDe(id), hist = M.historique(id), reines = db.liste('reine').filter(x => x.rucheId === id && x.dateFin);
  const total = M.somme(db.liste('recolte').filter(x => x.rucheId === id), x => x.poids);
  const info = (l, v) => h('div', {}, h('small', {}, l), h('b', {}, v ?? '—'));
  return [titre(`Ruche ${r.numero}`),
    ...carteIdentite(r),
    h('div', { class: 'grille' }, lien('📋 Visite', '#/visite/' + id), lien('🍯 Récolte', '#/recolte/' + id), lien('🐝 Essaim', '#/essaim/' + id),
      lien('👑 Changer la reine', '#/reine/' + id), lien('⚖️ Pesée', '#/pesee/' + id), lien('💊 Soin', '#/traitement/' + id), lien('🚚 Déplacer', '#/deplacer/' + id), lien('🧪 Mesures', '#/mesure/' + id), lien('⚖️ Comparer', '#/comparer/ruches-' + id), lien('📜 Historique', '#/historique/' + id), lien('☠️ Colonie morte', '#/fin-colonie/' + id), lien('✏️ Modifier', '#/editer/' + id)),
    M.peseesDe(id).length > 0 && carte(h('h2', {}, 'Poids de la ruche'), (l => { const max = Math.max(...l.map(p => p.poids)); return l.slice(-10).map(p => { const v = M.variation(p);
      return h('div', { class: 'barre' }, h('span', {}, M.dateFr(p.date)), h('i', {}, h('em', { style: `width:${100 * p.poids / max}%` })), h('b', {}, `${p.poids} kg${v ? ' (' + (v.kg > 0 ? '+' : '') + v.kg + ')' : ''}`)); }); })(M.peseesDe(id)),
      lien('Toutes les pesées', '#/journaux/pesees', 'petit')),
    carte(h('h2', {}, 'Reine'), q ? [h('p', {}, `${q.numeroReine ? 'N° ' + q.numeroReine + ' · ' : ''}${q.race || 'Race inconnue'} · née en ${q.annee || '?'} · marquage ${q.couleur || '?'} · depuis ${M.dateFr(q.dateIntro)}`), (q.lignee || q.generation) && h('p', { class: 'discret' }, [q.lignee && 'lignée ' + q.lignee, q.generation].filter(Boolean).join(' · ')), lien('👑 Fiche de la reine', '#/fiche-reine/' + q.id, 'petit')] : h('p', {}, 'Aucune reine enregistrée.'),
      reines.map(x => h('p', { class: 'discret' }, `Ancienne : ${x.race || ''} ${x.annee || ''} ${x.couleur || ''}, jusqu’au ${M.dateFr(x.dateFin)} ${x.motifFin || ''}`))),
    carte(h('h2', {}, `Historique (${hist.length})`), hist.map(e => evenement(e)))];
}

function editer(id) {
  const r = id ? { ...db.lire(id) } : { numero: M.prochainNumero(), modele: 'Ruche Dadant', statut: 'Essaim', dateCreation: M.aujourdhui(), rucherId: filtre.rucher };
  return [titre(id ? 'Modifier la ruche' : 'Nouvelle ruche'), saisie(r, 'numero', 'Numéro'), choix(r, 'modele', 'Type', M.TYPES_RUCHE),
    liste(r, 'rucherId', 'Rucher (emplacement)', optRuchers()), lien('+ Nouveau rucher', '#/ruchers'), choix(r, 'statut', 'Statut', M.STATUTS),
    Object.entries(M.CADRES).map(([k, n]) => compteur(r, k, 'Cadres : ' + n)), compteur(r, 'hausses', 'Hausses'), compteur(r, 'partitions', 'Partitions'),
    saisie(r, 'origine', 'Origine'), saisie(r, 'dateCreation', 'Date de création', 'date'),
    bouton('✔ Enregistrer', async () => {
      if (id) await M.modifierRuche(id, { ...r, aVerifier: null }); else id = (await M.creerRuche(r)).id;
      toast('Ruche enregistrée'); aller('#/ruche/' + id);
    }, 'principal')];
}

function visite(id) {
  const b = brouillon('visite', id);
  const photos = h('div', {});
  const montrer = () => photos.replaceChildren(...(b.photos || []).map(p => h('img', { src: db.lire(p).image, alt: 'photo' })));
  const fichier = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: async () => {
    try { const p = await db.sauver({ type: 'photo', image: await reduirePhoto(fichier.files[0]) }); (b.photos ||= []).push(p.id); montrer(); }
    catch (e) { toast('Photo illisible : ' + e.message, true); } } });
  montrer();
  const aj = Object.entries(b.ajouts).filter(x => x[1]);
  return [titre('Visite'), liste(b, 'rucheId', 'Ruche', optRuches()),
    aj.length > 0 && carte(h('b', {}, 'Ajouts / retraits : '), aj.map(([k, v]) => `${v > 0 ? '+' : ''}${v} ${M.CADRES[k] || k}`).join(', '),
      bouton('Effacer', () => { b.ajouts = {}; aller(location.hash); }, 'petit')),
    saisie(b, 'date', 'Date', 'date'), choix(b, 'meteo', 'Météo', M.METEOS), compteur(b, 'temperature', 'Température °C', { min: -20 }),
    choix(b, 'oeufs', 'Ponte / œufs', ['Oui', 'Non']), choix(b, 'reineVue', 'Reine vue', ['Oui', 'Non']), choix(b, 'cellules', 'Cellules royales', ['Oui', 'Non']),
    choix(b, 'douceur', 'Douceur (1 à 4)', DOUCEURS), choix(b, 'epargne', 'Sens de l’épargne (1 à 5)', [1, 2, 3, 4, 5]), choix(b, 'essaimage', 'A essaimé', ['Oui', 'Non']),
    compteur(b, 'cadresAbeilles', 'Cadres d’abeilles (la force s’en déduit)'), choix(b, 'force', 'Force (si pas de cadres comptés)', M.FORCES), choix(b, 'qualiteReine', 'Qualité de la reine', PI.QUALITES_REINE),
    choix(b, 'reserves', 'Réserves', ['Basses', 'Moyennes', 'Bonnes']), choix(b, 'sanitaire', 'État sanitaire', PI.SANITAIRE), choix(b, 'statut', 'Nouveau statut', M.STATUTS),
    h('h2', {}, 'Cadres observés'), Object.entries(M.CADRES).map(([k, n]) => compteur(b, k, n)), compteur(b, 'hausses', 'Hausses'), compteur(b, 'partitions', 'Partitions'),
    h('h2', {}, 'Ajouter (+) ou retirer (−)'), [...Object.entries(M.CADRES), ['hausses', 'Hausses'], ['partitions', 'Partitions']].map(([k, n]) => compteur(b.ajouts, k, '± ' + n, { min: -50 })),
    saisie(b, 'notes', 'Observations (dictée possible)', 'zone'), fichier, bouton('📷 Prendre une photo', () => fichier.click()), photos, validerBtn('visite')];
}

function recolte(id) {
  const b = brouillon('recolte', id);
  if (b.tare == null) b.tare = localStorage.getItem('tareHausse') || null;
  return [titre('Récolte'), liste(b, 'rucheId', 'Ruche', optRuches(true)), compteur(b, 'poids', 'Poids récolté net (kg)', { pas: 0.5 }),
    h('p', { class: 'discret' }, 'Ou pesez la hausse : poids brut et tare (le net est calculé).'), compteur(b, 'brut', 'Poids brut de la hausse (kg)', { pas: 0.5 }), compteur(b, 'tare', 'Tare d’une hausse vide (kg)', { pas: 0.5 }),
    choix(b, 'miel', 'Type de miel', M.TYPES_MIEL), compteur(b, 'humidite', 'Humidité (%)'), compteur(b, 'nbHausses', 'Nombre de hausses'),
    saisie(b, 'date', 'Date', 'date'), saisie(b, 'notes', 'Remarque'), validerBtn('recolte')];
}
function traitement(id) {
  const b = brouillon('traitement', id, { categorie: 'Sanitaire' });
  const zone = h('div', {});
  const dessiner = () => zone.replaceChildren(
    choix(b, 'produit', 'Produit', b.categorie === 'Sanitaire' ? M.PRODUITS_SANITAIRES : M.NOURRITURES),
    compteur(b, 'quantite', 'Quantité par ruche', { pas: b.categorie === 'Sanitaire' ? 1 : 0.5 }), choix(b, 'unite', 'Unité', ['L', 'ml', 'kg', 'g', 'lanière']),
    ...(b.categorie === 'Sanitaire' ? [saisie(b, 'lot', 'N° de lot'), saisie(b, 'dateFin', 'Date de fin / retrait', 'date')] : []));
  dessiner();
  return [titre('Soin / Nourrissement'), choix(b, 'categorie', 'Nature', ['Sanitaire', 'Nourrissement'], dessiner),
    ...(b.ruches?.length ? [carte(h('b', {}, `Appliqué à ${b.ruches.length} ruche(s) : `), b.ruches.map(i => db.lire(i)?.numero).join(', '),
      bouton('Changer', () => { delete b.ruches; aller(location.hash); }, 'petit'))] : [
      choix(b, 'tout', 'Portée', [[false, 'Une ruche'], [true, 'Rucher entier']], () => aller(location.hash)),
      b.tout ? liste(b, 'rucherId', 'Rucher', optRuchers()) : liste(b, 'rucheId', 'Ruche', optRuches())]),
    saisie(b, 'date', 'Date', 'date'), zone, saisie(b, 'notes', 'Remarque'), validerBtn('traitement')];
}
function reine(id) {
  const an = +M.aujourdhui().slice(0, 4);
  const b = brouillon('reine', id, { annee: an, couleur: M.couleurAnnee(an), race: 'Inconnue' });
  const dispo = db.liste('reine').filter(x => !x.rucheId && !x.dateFin).map(x => [x.id, `${x.numeroReine || x.annee + ' ' + (x.couleur || '')} · ${x.etat || 'En réserve'}`]);
  return [titre('Changer ou introduire la reine d’une ruche'), liste(b, 'rucheId', 'Ruche', optRuches()),
    dispo.length > 0 && carte(h('b', {}, 'Reine déjà enregistrée (élevage, réserve)'), liste(b, 'reineId', 'La placer dans cette ruche', dispo), h('p', { class: 'discret' }, 'Si vous en choisissez une, les champs ci-dessous sont ignorés. Sinon une nouvelle reine est créée.')),
    liste(b, 'mereId', 'Mère (facultatif)', db.liste('reine').map(x => [x.id, `${x.numeroReine || x.annee + ' ' + (x.couleur || '')}`])),
    choix(b, 'annee', 'Année de naissance', [an, an - 1, an - 2, an - 3]), choix(b, 'race', 'Race', M.RACES), choix(b, 'couleur', 'Marquage', M.COULEURS),
    choix(b, 'origine', 'Origine', M.ORIGINES_REINE), saisie(b, 'numeroReine', 'N° de la reine (dossard)'), saisie(b, 'lignee', 'Lignée maternelle'), saisie(b, 'lignePere', 'Lignée paternelle'),
    choix(b, 'fecondation', 'Fécondation', ['Insémination', 'Station dirigée', 'Libre']), choix(b, 'generation', 'Statut', ['F0 potentielle', 'F0 testée', 'F1', 'Autre']), choix(b, 'depuisStock', 'Prise dans les reines en réserve', [[true, 'Oui']]),
    liste(b, 'motif', 'Cause de fin de l’ancienne reine (si elle est remplacée)', [...M.MOTIFS_FIN_REINE.map(x => [x, x]), ['Première introduction', 'Première introduction (pas d’ancienne reine)']]), saisie(b, 'date', 'Date d’introduction de la nouvelle reine', 'date'), saisie(b, 'dateMort', 'Date de mort de l’ancienne reine (si différente)', 'date'), validerBtn('reine')];
}
function essaim(id) {
  const b = brouillon('essaim', id, { numero: M.prochainNumero(), modele: 'Ruchette' });
  const s = db.lire(b.rucheId);
  if (s && !b.rucherId) b.rucherId = s.rucherId;
  return [titre('Créer un essaim'), liste(b, 'rucheId', '1. Ruche source', optRuches(), () => aller(location.hash)),
    s && h('p', { class: 'discret' }, 'Dans la source : ' + Object.entries(M.CADRES).map(([k, n]) => `${n} ${s[k] ?? '?'}`).join(' · ')),
    h('h2', {}, '2. Cadres prélevés'), ['couvain', 'miel', 'pollen', 'batis'].map(k => compteur(b, k, M.CADRES[k])),
    compteur(b, 'gaufres', 'Cadres gaufrés ajoutés (pris au stock)'), h('h2', {}, '3. Nouvel essaim'), saisie(b, 'numero', 'Numéro'),
    choix(b, 'modele', 'Type', M.TYPES_RUCHE), liste(b, 'rucherId', 'Rucher', optRuchers()), saisie(b, 'date', 'Date', 'date'), validerBtn('essaim')];
}
function operations() {
  const a = { date: M.aujourdhui() }, c = { date: M.aujourdhui(), cadre: 'couvain', quantite: 1 };
  return [titre('Opérations'), h('div', { class: 'grille' }, lien('🐝 Division / essaim', '#/essaim'), lien('👑 Introduction / remérage', '#/reine')),
    carte(h('h2', {}, 'Réunion de deux colonies'), liste(a, 's', 'Ruche à vider', optRuches()), liste(a, 'c', 'Ruche qui reçoit', optRuches()),
      bouton('Réunir', async () => { if (!a.s || !a.c) throw new Error('Choisissez les deux ruches.'); if (!confirm('Confirmer la réunion ?')) return; await M.reunir(a.s, a.c); toast('Réunion enregistrée'); aller('#/ruche/' + a.c); }, 'principal')),
    carte(h('h2', {}, 'Renforcement'), liste(c, 'd', 'Ruche qui donne', optRuches()), liste(c, 'r', 'Ruche qui reçoit', optRuches()),
      choix(c, 'cadre', 'Cadres', Object.entries(M.CADRES)), compteur(c, 'quantite', 'Nombre'),
      bouton('Renforcer', async () => { await M.renforcer(c.d, c.r, c.cadre, c.quantite); toast('Renforcement enregistré'); aller('#/ruche/' + c.r); }, 'principal'))];
}
function stocks() {
  const a = { quantite: 1 }, t = { sens: 'epurer' };
  const arts = [...new Set([...M.ARTICLES.map(x => x[0]), ...db.liste('stock').map(x => x.article)])];
  const unite = n => M.ARTICLES.find(x => x[0] === n)?.[1] || 'u';
  const mouv = signe => async () => { if (!a.article) throw new Error('Choisissez l’article.'); await M.mouvementStock(a.article, signe * Math.abs(M.num(a.quantite)), a.motif || 'Saisie manuelle'); toast('Stock mis à jour'); aller('#/stocks'); };
  return [titre('Stocks et cire'), table(['Article', 'En stock'], arts.map(n => [n, `${M.stock(n)} ${unite(n)}`])),
    h('p', { class: 'discret' }, 'Un stock négatif signale un inventaire de départ non saisi : ajoutez la quantité réellement possédée.'),
    carte(h('h2', {}, 'Entrée ou sortie'), liste(a, 'article', 'Article', arts.map(x => [x, x])), compteur(a, 'quantite', 'Quantité'), saisie(a, 'motif', 'Motif'),
      h('div', { class: 'grille' }, bouton('+ Entrée', mouv(1), 'principal'), bouton('− Sortie', mouv(-1)))),
    carte(h('h2', {}, 'Travail de la cire'), choix(t, 'sens', 'Transformation', [['epurer', 'Brute → épurée'], ['gaufrer', 'Épurée → feuilles']]),
      compteur(t, 'de', 'Cire utilisée (kg)', { pas: 0.5 }), compteur(t, 'vers', 'Obtenu (kg épurés ou nombre de feuilles)'),
      bouton('Transformer', async () => { const g = t.sens === 'gaufrer'; await M.transformerCire(g ? 'Cire épurée' : 'Cire brute', t.de, g ? 'Feuilles gaufrées' : 'Cire épurée', t.vers); toast('Cire transformée'); aller('#/stocks'); }, 'principal'))];
}
const barres = (donnees, unite) => { const max = Math.max(1, ...donnees.map(x => x[1])); return donnees.length ? donnees.map(([l, v]) =>
  h('div', { class: 'barre' }, h('span', {}, l), h('i', {}, h('em', { style: `width:${100 * v / max}%` })), h('b', {}, `${v} ${unite}`))) : h('p', {}, 'Pas encore de données.'); };
const bilanF = { annee: null };
function bilan() {
  const s = M.statistiques(), zone = h('div', {});
  bilanF.annee ||= s.annees[0];
  const ventes = db.liste('vente'), dep = db.liste('depense');
  const dessiner = () => { const a = bilanF.annee, v = ventes.filter(x => !a || x.date?.startsWith(a) || !x.date), d = dep.filter(x => !a || x.date?.startsWith(a));
    zone.replaceChildren(carte(h('h2', {}, 'Production par rucher'), barres(s.parRucher(a), 'kg')), carte(h('h2', {}, 'Production par ruche'), barres(s.parRuche(a), 'kg')),
      carte(h('h2', {}, 'Ventes et dépenses'), h('p', {}, `Vendu ou donné : ${M.somme(v, x => x.poids)} kg · Montants : ${M.somme(v, x => x.montant)} € · Dépenses : ${M.somme(d, x => x.total)} €`))); };
  dessiner();
  return [titre('Bilan'), carte(h('h2', {}, 'Production par année'), barres(s.parAnnee, 'kg')),
    carte(h('h2', {}, 'Évolution du cheptel (ruches créées par année)'), barres(s.cheptel, '')),
    choix(bilanF, 'annee', 'Année détaillée', s.annees, dessiner), zone, lien('Miel et ventes', '#/miel'), lien('Dépenses', '#/comptes')];
}
function comptes() {
  const d = { date: M.aujourdhui() };
  const recents = db.liste('depense').sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 100);
  return [titre('Dépenses'),
    carte(h('h2', {}, 'Nouvelle dépense'), saisie(d, 'fournisseur', 'Fournisseur'), saisie(d, 'description', 'Description'), saisie(d, 'categorie', 'Catégorie'), compteur(d, 'total', 'Total €'), saisie(d, 'date', 'Date', 'date'),
      bouton('Enregistrer la dépense', async () => { if (!M.num(d.total)) throw new Error('Montant à saisir.'); await db.sauver({ ...d, type: 'depense', total: M.num(d.total) }); aller('#/comptes'); }, 'principal')),
    h('h2', {}, 'Dernières dépenses'), table(['Date', 'Description', '€'], recents.map(x => [M.dateFr(x.date), x.description, x.total ?? '']))];
}
function ruchers() {
  const n = {};
  return [titre('Ruchers'), optRuchers().map(([id, nom]) => { const l = M.ruches().filter(r => r.rucherId === id && M.estActive(r)), r = db.lire(id);
    return carte(h('h2', {}, nom + (r.stockage ? ' (stockage)' : '')), h('p', {}, `${l.length} colonie(s) active(s)${r.commune ? ' · ' + r.commune : ''}`),
      bouton('Voir les ruches', () => { filtre.rucher = id; filtre.texte = ''; aller('#/ruches'); }),
      r.latitude && h('a', { class: 'bouton', href: `https://www.openstreetmap.org/?mlat=${r.latitude}&mlon=${r.longitude}#map=16/${r.latitude}/${r.longitude}`, target: '_blank', rel: 'noopener' }, 'Carte'),
      bouton('📍 Enregistrer ma position ici', () => new Promise((ok, ko) => navigator.geolocation.getCurrentPosition(async p => { await db.sauver({ ...db.lire(id), latitude: p.coords.latitude, longitude: p.coords.longitude }); toast('Position enregistrée'); aller('#/ruchers'); ok(); }, () => ko(new Error('Position indisponible')))))); }),
    carte(h('h2', {}, 'Nouveau rucher'), saisie(n, 'nom', 'Nom'), saisie(n, 'commune', 'Commune'), choix(n, 'stockage', 'Rucher de stockage (ruches hors saison) ?', [[true, 'Oui'], [false, 'Non']]),
      bouton('Créer', async () => { if (!n.nom?.trim()) throw new Error('Nom obligatoire.'); await db.sauver({ ...n, type: 'rucher', nom: n.nom.trim() }); aller('#/ruchers'); }, 'principal'))];
}
function ligneTache(t) {
  return h('div', { class: 'evt' }, h('strong', {}, `${t.rucheId ? 'Ruche ' + (db.lire(t.rucheId)?.numero ?? '?') + ' · ' : ''}${t.texte}`), h('div', {}, t.date ? 'Pour le ' + M.dateFr(t.date) : ''),
    bouton('✔ Fait', async () => { await db.sauver({ ...t, fait: true }); aller(location.hash || '#/'); }, 'petit'));
}
function taches() {
  const n = {};
  return [titre('Tâches'), carte(saisie(n, 'texte', 'À faire (dictée possible)'), liste(n, 'rucheId', 'Ruche (facultatif)', optRuches()), saisie(n, 'date', 'Échéance', 'date'),
    bouton('Ajouter', async () => { if (!n.texte) throw new Error('Décrivez la tâche.'); await db.sauver({ ...n, type: 'tache' }); aller('#/taches'); }, 'principal')),
    db.liste('tache').filter(t => !t.fait).map(ligneTache)];
}
function journal() {
  const n = { date: M.aujourdhui() };
  const l = [...db.liste('observation'), ...db.liste('visite').filter(x => !x.rucheId)].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const sans = ['operation', 'traitement'].flatMap(db.liste).filter(x => !x.rucheId);
  return [titre('Journal du rucher'), carte(saisie(n, 'texte', 'Observation générale (floraison, frelons…)', 'zone'),
    bouton('Ajouter', async () => { if (!n.texte) throw new Error('Texte vide.'); await db.sauver({ ...n, type: 'observation' }); aller('#/journal'); }, 'principal')),
    l.slice(0, 200).map(x => h('div', { class: 'evt' }, h('strong', {}, M.dateFr(x.date)), h('div', {}, x.texte || x.notes))),
    sans.length > 0 && carte(h('h2', {}, 'Lignes Excel sans numéro de ruche'), sans.map(e => evenement(e)))];
}
async function reglages() {
  const c = await S.config(), f = { url: c?.url, cle: c?.cle, email: c?.email };
  const der = await db.metaLire('derniereSync'), attente = db.tout().filter(x => x.dirty).length;
  const fichier = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'Fichier à importer', onchange: async () => {
    try { const j = JSON.parse(await fichier.files[0].text()); if (j.format !== 'rucher-1' || !Array.isArray(j.records)) throw new Error('Ce fichier n’est pas un export de l’application.');
      const n = await db.fusionner(j.records, { dirty: 1 }); toast(`${n} enregistrement(s) importé(s)`); aller('#/'); }
    catch (e) { toast(e.message, true); } } });
  return [titre('Réglages'),
    carte(h('h2', {}, 'Application'), h('p', {}, 'Version : ' + M.VERSION_APP), bouton('🔄 Rechercher une mise à jour', async () => {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (!reg) throw new Error('Rechargez la page pour mettre à jour.');
      await reg.update(); toast('Recherche en cours…'); setTimeout(() => location.reload(), 3000); })),
    carte(h('h2', {}, 'Calendrier des visites'), h('p', {}, 'Cadence de visite par mois, seuils de force et de couleur.'), lien('📅 Régler le calendrier', '#/calendrier', 'principal')),
    carte(h('h2', {}, 'Données'), h('p', {}, 'Importer (Excel converti ou sauvegarde) :'), fichier,
      bouton('💾 Exporter une sauvegarde', () => { const a = h('a', { download: `rucher-${M.aujourdhui()}.json`, href: URL.createObjectURL(new Blob([JSON.stringify({ format: 'rucher-1', records: db.tout() })], { type: 'application/json' })) }); a.click(); }, 'principal')),
    carte(h('h2', {}, 'Synchronisation PC / téléphone'), h('p', {}, c ? `Connecté : ${c.email}. En attente d’envoi : ${attente}. Dernière : ${der ? new Date(der).toLocaleString('fr-FR') : 'jamais'}` : 'Non configurée (voir le guide).'),
      saisie(f, 'url', 'Adresse du projet Supabase', 'url'), saisie(f, 'cle', 'Clé publique (anon / publishable)'), saisie(f, 'email', 'E-mail', 'email'), saisie(f, 'mdp', 'Mot de passe', 'password'),
      bouton('Se connecter', async () => { await S.connecter(f.url || '', f.cle || '', f.email || '', f.mdp || ''); const r = await S.synchroniser(); toast(r ? `Synchronisé : ${r.envoyes} envoyés, ${r.recus} reçus` : 'Connecté'); aller('#/reglages'); }, 'principal'),
      c && bouton('🔄 Synchroniser maintenant', async () => { const r = await S.synchroniser(); toast(r ? `${r.envoyes} envoyés, ${r.recus} reçus` : 'Pas de réseau'); aller('#/reglages'); })),
    carte(h('h2', {}, 'Voix'), h('p', {}, !V.disponible ? 'Ce navigateur n’a pas de reconnaissance vocale : utilisez le micro du clavier.'
        : localStorage.getItem('voixLocale') === '1' ? 'Reconnaissance sur l’appareil (hors ligne) activée ✔' : 'Sans réseau, utilisez le micro du clavier, ou activez la reconnaissance sur l’appareil.'),
      V.disponible && bouton('Activer la voix hors ligne (avec le Wi-Fi)', async () => {
        let e = await V.etatHorsLigne();
        if (['downloadable', 'downloading'].includes(e) && await V.installerHorsLigne()) e = 'available';
        if (e !== 'available') throw new Error('Non proposé par ce navigateur : utilisez le micro du clavier.');
        localStorage.setItem('voixLocale', '1'); toast('Voix hors ligne activée'); aller('#/reglages');
      }),
      bouton(localStorage.getItem('muet') === '1' ? '🔇 Réponses parlées : non' : '🔊 Réponses parlées : oui', () => { localStorage.setItem('muet', localStorage.getItem('muet') === '1' ? '0' : '1'); aller('#/reglages'); }))];
}

export const routes = { '': accueil, ruches: listeRuches, ruche: fiche, editer, visite, recolte, traitement, reine, essaim, operations, stocks, bilan, comptes, ruchers, taches, journal, reglages };
