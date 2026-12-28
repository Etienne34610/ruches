// Applique les phrases dictées aux formulaires.
import * as db from './db.js';
import * as M from './model.js';
import * as V from './voice.js';
import { interpreter, interpreterMiel } from './parser.js';
import * as P from './miel.js';
import { brouillon, brouillons, validations, aller } from './views.js';
import { toast } from './ui.js';
import { preparerDeplacement, marquerPassee } from './vues-rucher.js';
import * as PL from './plans.js';

const LIB = { couvain: 'couvain', miel: 'miel', pollen: 'pollen', batis: 'bâtis', gaufres: 'gaufrés', hausses: 'hausses', partitions: 'partitions',
  couvain: 'couvain', reserves: 'réserves', humeur: 'humeur', oeufs: 'ponte', reineVue: 'reine vue', force: 'force', meteo: 'météo', temperature: 'température', statut: 'statut', cellules: 'cellules royales', cadresAbeilles: 'cadres d’abeilles', qualiteReine: 'qualité de la reine', sanitaire: 'sanitaire', douceur: 'douceur', epargne: 'épargne', essaimage: 'a essaimé' };
const page = () => { const p = location.hash.split('/')[1] || ''; return p === 'tournee' ? 'visite' : p; };
const idPage = () => ['ruche', 'visite', 'recolte', 'pesee', 'traitement', 'reine', 'essaim'].includes(location.hash.split('/')[1]) ? location.hash.split('/')[2] : null;

export async function executer(phrase) {
  const retours = [];
  let courant = validations[page()] && brouillons[page()] ? page() : null;
  const trouver = n => {
    if (n == null) return idPage() || (courant && brouillons[courant]?.rucheId) || null;
    const r = M.rucheParNumero(n);
    if (!r) throw new Error(`Ruche ${n} introuvable.`);
    return r.id;
  };
  const ouvrir = (nom, rucheId, champs = {}) => {
    const b = brouillon(nom, rucheId, { traitement: { categorie: 'Sanitaire' }, essaim: { numero: M.prochainNumero(), modele: 'Ruchette' },
      reine: { annee: +M.aujourdhui().slice(0, 4), couleur: M.couleurAnnee(+M.aujourdhui().slice(0, 4)), race: 'Inconnue' } }[nom]);
    for (const [k, v] of Object.entries(champs)) if (v != null) b[k] = v;
    courant = nom;
    return b;
  };
  const num = () => db.lire(brouillons[courant]?.rucheId)?.numero;
  try {
    for (const i of interpreter(phrase)) {
      if (i.type === 'valider') {
        if (!courant) throw new Error('Rien à enregistrer.');
        await validations[courant](); return;
      }
      if (i.type === 'annuler') { if (courant) delete brouillons[courant]; aller('#/'); retours.push('Saisie annulée'); courant = null; break; }
      if (i.type === 'tache') {
        const rid = i.ruche ? trouver(i.ruche) : trouver(null);
        await PL.creerTache({ texte: i.texte, date: i.jours != null ? PL.ajouterJours(M.aujourdhui(), i.jours) : null, rucheId: rid });
        aller(location.hash || '#/'); return fin([`Tâche ajoutée : ${i.texte}${i.jours != null ? ', dans ' + i.jours + ' jour' + (i.jours > 1 ? 's' : '') : ''}`]);
      }
      if (i.type === 'controle') {
        const ids = i.ruches.length ? i.ruches.map(trouver) : [trouver(null)];
        if (!ids[0]) throw new Error('Quelle ruche ? Dites « contrôle extérieur ruche 12 ».');
        await M.enregistrerControle({ rucheIds: ids });
        if (location.hash.startsWith('#/tournee/')) { ids.forEach(marquerPassee); delete brouillons.visite; }
        aller(location.hash || '#/'); return fin([`Contrôle extérieur : ${ids.length} ruche${ids.length > 1 ? 's' : ''}`]);
      }
      if (i.type === 'deplacement') return fin([preparerDeplacement(i.ruches, i.rucher)]);
      if (i.type === 'courbe') { aller('#/courbes/' + trouver(i.ruche)); return fin(['Courbe de la ruche ' + i.ruche]); }
      if (i.type === 'journal') { aller(i.onglet === 'courbes' ? '#/courbes' : '#/journaux/' + i.onglet); return fin(['Journal']); }
      if (i.type === 'miel') { aller('#/miel'); return fin(['Stock de miel : ' + P.totalKg() + ' kilos']); }
      if (i.type === 'vente' || i.type === 'pot' || ((courant === 'vente' || courant === 'pot') && !['visite', 'recolte', 'pesee', 'reine', 'essaim', 'traitement', 'fiche'].includes(i.type))) {
        const nom = i.type === 'vente' || i.type === 'pot' ? i.type : courant;
        // Une phrase de suite (« 20 euros », « non payé ») complète la saisie ouverte.
        const { type, ...champs } = nom === i.type ? i : interpreterMiel(phrase);
        if (nom !== i.type && !Object.keys(champs).length) return fin(['Pas compris, complétez à l’écran']);
        const b = brouillon(nom, null, nom === 'vente' ? { format: 500, nb: 1, paye: 'Oui', statut: 'Livrée' } : { format: 500 });
        if (('miel' in champs && champs.miel !== b.miel) || ('format' in champs && champs.format !== b.format)) b.prix = null;
        Object.assign(b, champs);
        courant = nom;
        const q = b.format ? `${b.nb || '?'} pots de ${b.format} grammes` : `${b.poids || '?'} kilos`;
        aller('#/' + nom);
        return fin([`${nom === 'pot' ? 'Mise en pot' : b.statut === 'Réservée' ? 'Réservation' : 'Vente'} : ${q}, ${b.miel || 'quel miel ?'}${b.client ? ', ' + b.client : ''}. Vérifiez puis dites valider.`]);
      }
      if (i.type === 'fiche') { aller('#/ruche/' + trouver(i.ruche)); retours.push('Ruche ' + i.ruche); return fin(retours); }
      if (['visite', 'recolte', 'pesee', 'reine', 'essaim', 'traitement'].includes(i.type)) {
        const { type, ruche, ...champs } = i;
        ouvrir(type, trouver(ruche), champs);
        retours.push({ visite: 'Visite', recolte: 'Récolte', pesee: 'Pesée', reine: 'Remplacement de reine', essaim: 'Essaim depuis', traitement: champs.categorie }[type] + (num() ? ' ruche ' + num() : ', quelle ruche ?'));
        if (type === 'recolte' || type === 'pesee') retours.push(champs.poids ? `${champs.poids} kilos. Dites valider.` : 'Quel poids ?');
        continue;
      }
      // Phrases de suite : elles complètent la saisie ouverte.
      if ((courant === 'recolte' || courant === 'pesee') && i.type === 'note') {
        const m = interpreter((courant === 'pesee' ? 'pesée ' : 'récolte ') + i.texte)[0], b = brouillons[courant];
        if (m.poids) { b.poids = m.poids; retours.push(`${m.poids} kilos`); }
        else if (m.ruche) { b.rucheId = trouver(m.ruche); retours.push('Ruche ' + m.ruche); }
        else { b.notes = [b.notes, i.texte].filter(Boolean).join('. '); retours.push('Remarque notée'); }
        continue;
      }
      const seule = i.type === 'note' && i.texte.trim().match(/^(?:la )?ruche(?:tte)? (\d+)$/i);
      if (courant && seule) { brouillons[courant].rucheId = trouver(seule[1]); retours.push('Ruche ' + seule[1]); continue; }
      if (courant && courant !== 'visite') {
        const b = brouillons[courant];
        if (courant === 'essaim' && (i.type === 'champ' || i.type === 'ajout') && ['couvain', 'miel', 'pollen', 'batis', 'gaufres'].includes(i.champ)) {
          b[i.champ] = Math.abs(i.valeur ?? i.quantite); retours.push(`${b[i.champ]} ${LIB[i.champ]}`);
        } else if (i.type === 'note') { b.notes = [b.notes, i.texte].filter(Boolean).join('. '); }
        continue;
      }
      const id = trouver(null);
      if (!id && !courant) throw new Error('Commencez par « visite ruche » suivi du numéro.');
      const b = ouvrir('visite', id);
      if (i.type === 'champ') { b[i.champ] = i.valeur; retours.push(`${LIB[i.champ]} : ${i.valeur}`); }
      if (i.type === 'ajout') { b.ajouts[i.champ] = (b.ajouts[i.champ] || 0) + i.quantite; retours.push(`${i.quantite > 0 ? 'plus' : 'moins'} ${Math.abs(i.quantite)} ${LIB[i.champ]}`); }
      if (i.type === 'note') { b.notes = [b.notes, i.texte].filter(Boolean).join('. '); if (!retours.length) retours.push('Noté'); }
    }
    if (courant) {
      const cible = courant === 'visite' && location.hash.startsWith('#/tournee/') ? location.hash : '#/' + courant + (brouillons[courant].rucheId ? '/' + brouillons[courant].rucheId : '');
      aller(cible);
    }
    fin(retours);
  } catch (e) { toast(e.message, true); V.dire(e.message); }
}
function fin(r) { if (r.length) { toast(r.join(' · ')); V.dire(r.join('. ')); } }
