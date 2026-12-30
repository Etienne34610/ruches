// Carte d'identité d'une ruche : reine, colonie et performances en un coup d'œil, matériel dans un bloc dépliable.
import * as db from './db.js';
import * as M from './model.js';
import * as P from './pilotage.js';
import * as R from './reines.js';
import * as L from './lignees.js';
import { h, lien } from './ui.js';

const virg = x => x == null ? '—' : String(Math.round(x * 10) / 10).replace('.', ',');
const kv = (l, v) => h('div', { class: 'kv' }, h('small', {}, l), h('b', {}, v ?? '—'));
const bloc = (titre, ...c) => h('div', { class: 'id-bloc' }, h('h3', {}, titre), ...c);

export function carteIdentite(r) {
  const an = M.aujourdhui().slice(0, 4), q = M.reineDe(r.id), mere = q?.mereId && db.lire(q.mereId), idx = L.indexClassement(an), x = idx.get(r.id);
  const st = P.statut(r, P.index()), moyenne = k => x?.v[k] ? virg(x.v[k].moy) + (x.v[k].n > 1 ? ` (${x.v[k].n}×)` : '') : null;
  const kgAn = M.somme(db.liste('recolte').filter(e => e.rucheId === r.id && e.date?.startsWith(an)), e => e.poids), kgTot = M.somme(db.liste('recolte').filter(e => e.rucheId === r.id), e => e.poids);
  const l = M.peseesDe(r.id), p = l.at(-1), v = p && M.variation(p), j = r.derniereVisite ? Math.floor((Date.now() - Date.parse(r.derniereVisite)) / 864e5) : null;
  const alertes = [M.alertesPoids().some(a => a.ruche.id === r.id) && '⚠️ baisse de poids', (q && R.age(q) >= P.reglageColonie().ageReine || r.qualiteReine === 'À remplacer') && '👑 reine à suivre', ['À surveiller', 'Problème'].includes(r.sanitaire) && '🩺 sanitaire : ' + r.sanitaire.toLowerCase()].filter(Boolean);
  const cadres = r.cadresAbeilles != null ? `${r.force || P.forceDepuisCadres(r.cadresAbeilles)} (${r.cadresAbeilles} cadres)` : r.force;
  const reine = q ? [h('p', { class: 'id-gros' }, h('a', { href: '#/fiche-reine/' + q.id }, '👑 ' + R.libelle(q))),
      kv('Née en', `${q.annee || '?'}${R.age(q) != null ? ` · ${R.age(q)} an(s)` : ''}`), kv('Marquage · race', [q.couleur, q.race].filter(Boolean).join(' · ')), kv('Statut', q.generation), kv('Lignée', q.lignee),
      kv('Mère', mere ? h('a', { href: '#/fiche-reine/' + mere.id }, R.libelle(mere)) : null), kv('Qualité', r.qualiteReine), kv('En ruche depuis', M.dateFr(q.dateIntro))]
    : [h('p', { class: 'id-gros' }, 'Aucune reine'), lien('Introduire une reine', '#/reine/' + r.id, 'petit')];
  return [h('div', { class: 'carte identite' }, h('div', { class: 'id-tete' }, h('i', { class: 'pt ' + st.couleur, 'aria-hidden': 'true' }), h('span', {}, `${q ? '👑 ' + R.libelle(q) : 'Sans reine'} · ${r.modele || 'Type à préciser'} · ${M.rucher(r.rucherId)} · ${r.statut || 'statut à préciser'}`)),
      h('p', { class: 'discret' }, j == null ? 'Jamais visitée' : j === 0 ? 'Visitée aujourd’hui' : `Dernière visite il y a ${j} j`, st.couleur === 'o' ? ' · à visiter' : st.couleur === 'r' ? ' · en retard' : ''),
      alertes.length > 0 && h('p', { class: 'alerte' }, alertes.join(' · ')),
      h('div', { class: 'chips-cle' }, [q && `👑 ${R.libelle(q)}${q.annee ? ' · ' + q.annee : ''}`, cadres && `Force : ${cadres}`, `Récolte ${virg(kgAn)} kg`, x?.total != null && `Testage ${x.total}/100`, mere && `Mère ${R.libelle(mere)}`].filter(Boolean).map(t => h('span', {}, t))),
      h('details', { class: 'plie', open: matchMedia('(min-width:900px)').matches }, h('summary', {}, 'Reine, colonie et performances'), h('div', { class: 'id3' }, bloc('Reine', ...reine),
        bloc('Colonie', kv('Force', cadres), kv('Réserves', r.reserves), kv('Couvain', r.couvain), kv('Humeur', r.humeur), kv('Sanitaire', r.sanitaire)),
        bloc(`Performances ${an}`, kv('Récolte', `${virg(kgAn)} kg · total ${virg(kgTot)} kg`), kv('Dernier poids', p ? `${virg(p.poids)} kg${v ? ` (${v.kg > 0 ? '+' : ''}${virg(v.kg)})` : ''}` : null),
          kv('Douceur', moyenne('douceur')), kv('Hygiénisme', x?.v.hygiene ? moyenne('hygiene') + ' %' : null), kv('Varroa', moyenne('varroa')),
          kv('Testage', x?.total != null ? `${x.total} / 100${x.rang ? ` · rang ${x.rang}` : ''}${x.role ? ' · ' + x.role : ''}` : null)))),
      h('details', { class: 'plie' }, h('summary', {}, 'Matériel et répartition des cadres'),
        h('div', { class: 'infos' }, Object.entries(M.CADRES).map(([k, n]) => kv(n, r[k])), kv('Cadres d’abeilles', r.cadresAbeilles), kv('Hausses', r.hausses), kv('Partitions', r.partitions), kv('Contenant', r.modele)),
        h('p', { class: 'discret' }, `Origine : ${r.origine || '—'} · Créée : ${M.dateFr(r.dateCreation)} · Dernière visite : ${M.dateFr(r.derniereVisite)}`))),
    r.aVerifier && h('p', { class: 'alerte' }, 'À vérifier : ' + r.aVerifier)];
}
