// Interprétation des phrases dictées en français. Module pur (sans écran), testable seul.
export const normaliser = t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/œ/g, 'oe').replace(/[’'\-]/g, ' ').replace(/(\d),(\d)/g, '$1.$2').replace(/[!?;:]|\.(?!\d)|,/g, ' ')
  .replace(/\s+/g, ' ').trim();

const U = { zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
  onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, vingts: 20, trente: 30, quarante: 40,
  cinquante: 50, soixante: 60 };

// Remplace les nombres écrits en lettres par des chiffres ("quatre vingt douze" → "92").
export function chiffres(t) {
  const m = t.split(' '), sortie = [];
  for (let i = 0; i < m.length; i++) {
    let total = 0, courant = 0, n = 0, j = i, dernier = null;
    for (; j < m.length; j++) {
      const x = m[j];
      if (x === 'et' && n && (m[j + 1] === 'un' || m[j + 1] === 'une' || m[j + 1] === 'onze') && courant % 100 >= 20) continue;
      if (x === 'cent' || x === 'cents') { if (dernier === 'cent') break; courant = (courant || 1) * 100; dernier = 'cent'; }
      else if ((x === 'vingt' || x === 'vingts') && courant % 100 === 4) { courant += 76; dernier = 80; }
      else if (x in U) {
        const v = U[x], reste = courant % 100;
        const ok = !n || dernier === 'cent' || (dernier >= 20 && v < 10) || ((dernier === 60 || dernier === 80) && v < 20)
          || (dernier === 10 && v >= 7 && v <= 9) || (reste >= 70 && reste % 10 === 0 && v >= 7 && v <= 9);
        if (!ok) break;
        courant += v; dernier = v;
      } else break;
      n++;
    }
    total += courant;
    if (n) {
      // "un"/"une" isolé reste un article sauf devant une unité de comptage.
      sortie.push(String(total)); i = j - 1;
    } else sortie.push(m[i]);
  }
  return sortie.join(' ');
}

const N = '(\\d+(?:\\.\\d+)?)';
const MIELS = [['printemps', 'Printemps'], ['acacia', 'Acacia'], ['tilleul', 'Tilleul'], ['chataigni?er', 'Châtaignier'], ['ete', 'Été'], ['lavande', 'Lavande'], ['bruyere', 'Bruyère'], ['toutes? fleurs?', 'Toutes fleurs']];

// Vente, réservation ou mise en pot : « vente 3 pots de 500 grammes printemps à Christine ».
export function interpreterMiel(brut) {
  const t = chiffres(normaliser(brut)), r = {};
  const miel = MIELS.find(([re]) => new RegExp(`\\b(${re})\\b`).test(t));
  if (miel) r.miel = miel[1];
  const taille = t.match(/(\d+(?:\.\d+)?) ?(g|gr|grammes?|kg|kilos?)\b/), pots = t.match(/(\d+) pots?\b/);
  if (pots) {
    r.nb = +pots[1];
    if (/\bdemi kilo\b|\b500\b/.test(t)) r.format = 500;
    else if (taille) r.format = Math.round(+taille[1] * (taille[2][0] === 'k' ? 1000 : 1));
    else if (/\bpots? (?:d )?1 kilo/.test(t)) r.format = 1000;
  } else if (taille && taille[2][0] === 'k') { r.format = 0; r.poids = +taille[1]; }
  const euros = t.match(/(\d+(?:\.\d+)?) ?(?:euros?\b|€)/);
  if (euros) r.montant = +euros[1];
  if (/\b(pas|non) paye\b|\bimpaye\b/.test(t)) r.paye = 'Non';
  else if (/\b(don|gratuit|offert)\b/.test(t)) r.paye = 'Don';
  else if (/\bpaye\b/.test(t)) r.paye = 'Oui';
  if (/\breserv/.test(t)) { r.statut = 'Réservée'; r.paye ||= 'Non'; }
  const client = brut.match(/(?:^|\s)(?:à|pour|client)\s+(?!\d)(.+?)(?=\s*(?:,|\bpay|\bnon pay|\bpas pay|\d+\s*(?:euros?|€)|$))/i);
  if (client) r.client = client[1].trim().replace(/^./, c => c.toUpperCase());
  return r;
}

const CADRE = [['couvain', 'couvain'], ['miel|reserves?|provisions?|nourriture', 'miel'], ['pollen', 'pollen'], ['batis?|baties?', 'batis'], ['gaufres?|gaufrees?|cire', 'gaufres']];
const quelCadre = s => CADRE.find(([re]) => new RegExp(`\\b(${re})\\b`).test(s))?.[1];

// Retourne une liste d'intentions : [{type, ...}]
export function interpreter(phrase) {
  const brut = phrase.trim(), t = chiffres(normaliser(brut)), r = [];
  if (!t) return r;
  if (/^(valider|valide|enregistrer|enregistre|terminer|terminee?)( la visite| la recolte)?$/.test(t)) return [{ type: 'valider' }];
  if (/^(annuler|annule)( tout| la visite| la saisie)?$/.test(t)) return [{ type: 'annuler' }];
  const note = brut.match(/^\s*(?:note[rz]?|observations?|commentaires?)\b[\s:,]*(.+)$/i);
  if (note) return [{ type: 'note', texte: note[1] }];

  const tc = brut.match(/^\s*(?:à prévoir|a prevoir|prévoir|prevoir|à faire|a faire|rappelle(?:-moi)?|rappel|tâche|tache)\b[\s:,-]*(.+)$/i);
  if (tc) {
    let x = tc[1];
    const ru = x.match(/\bruche(?:tte)?\s*(?:n[°o]?\s*)?(\d+)/i), nb = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, dix: 10, quinze: 15 };
    const dl = x.match(/\b(?:sous|dans|d['’ ]ici)\s+(\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|dix|quinze)\s+(jours?|semaines?|mois)\b/i);
    let jours = null;
    if (dl) jours = (+dl[1] || nb[dl[1].toLowerCase()]) * (/^s/i.test(dl[2]) ? 7 : /^m/i.test(dl[2]) ? 30 : 1);
    else if (/\bapres[- ]?demain\b|\baprès[- ]?demain\b/i.test(x)) jours = 2;
    else if (/\bdemain\b/i.test(x)) jours = 1;
    x = x.replace(ru?.[0] || '', '').replace(dl?.[0] || '', '').replace(/\b(?:apr[eè]s[- ]?)?demain\b/i, '').replace(/\s+/g, ' ').replace(/^[\s:,.-]+|[\s:,.-]+$/g, '');
    return [{ type: 'tache', texte: x.replace(/^./, c => c.toUpperCase()), ruche: ru?.[1], jours }];
  }
  const ce = t.match(/^(?:controle )?exterieur(?: des| de la| de)?(?: ruches?)?(?: numero| n)? ?([\d ,et]*)$/);
  if (ce) return [{ type: 'controle', ruches: ce[1].match(/\d+/g) || [] }];
  const cb = t.match(/^(?:ouvrir |voir |afficher )?(?:la |les )?courbes?(?: de poids| des poids)?(?: de la ruche| de ruche| ruche)?(?: (\d+))?$/);
  if (cb) return cb[1] ? [{ type: 'courbe', ruche: cb[1] }] : [{ type: 'journal', onglet: 'courbes' }];
  const jr = t.match(/^(?:ouvrir |voir |afficher )?(?:le |la )?(?:(?:journal|journaux|historique) (?:des |de |du )?(visites?|nourrissements?|traitements?|operations?|recoltes?)|(synthese(?: des actions)?|bilan des actions))$/);
  if (jr) return [{ type: 'journal', onglet: jr[2] ? 'synthese' : { v: 'visites', n: 'nourrissements', t: 'traitements', o: 'operations', r: 'recoltes' }[jr[1][0]] }];
  const dp = t.match(/^(?:deplacer|deplace|transferer|transfere|transhumer|transhume)\s+(?:les |la |le )?ruches?\s+([\d ,et]+?)\s+(?:vers|a|au|dans|sur)\s+(?:le |la |l'|l )?(?:rucher\s+)?(.+)$/);
  if (dp) return [{ type: 'deplacement', ruches: dp[1].match(/\d+/g) || [], rucher: dp[2].trim() }];
  if (/^(?:nouvelle |une )?(vente|vendre|vendu|reservation|reserver)\b/.test(t)) return [{ type: 'vente', ...interpreterMiel(brut) }];
  if (/\b(mise|mettre|mis) en pots?\b/.test(t)) return [{ type: 'pot', ...interpreterMiel(brut) }];
  if (/^(ouvrir |voir |afficher )?(le )?(stocks? (de |du )?miel|miel et ventes?|ventes)$/.test(t)) return [{ type: 'miel' }];

  const ru = t.match(/\bruche(?:tte)?(?: numero| n)? (\d+)\b/)?.[1];
  const kg = t.match(new RegExp(`${N} ?(?:kg|kilos?|kilogrammes?)\\b(?: (?:et )?(demi|\\d+))?`));
  const poids = kg ? +kg[1] + (kg[2] === 'demi' ? 0.5 : 0) : null;

  if (/^(?:nouvelle )?(?:pesee|peser|pese|poids)\b/.test(t)) {
    const nu = t.match(/^(?:nouvelle )?(?:pesee|peser|pese|poids) (?:de la |de |la )?(?:ruche(?:tte)? )?(?:numero |n )?(\d+)(?: (\d+(?:\.\d+)?))?$/);
    const seul = t.match(/^(?:pesee|poids) (\d+(?:\.\d+)?)$/);
    return [{ type: 'pesee', ruche: ru ?? nu?.[1], poids: poids ?? (nu?.[2] ? +nu[2] : seul ? +seul[1] : null) }];
  }
  if (/\b(creer|creation|nouvel?|faire)\b.*\bessaim\b|\bdivision\b|\bdiviser\b/.test(t)) return [{ type: 'essaim', ruche: ru }];
  if (/\b(remplacer|remplacement|changer|changement)\b.*\breine\b|\bremerage\b|\bremerer\b|\bintrodui\w+ (?:une |1 |la )?(?:nouvelle )?reine\b/.test(t)) return [{ type: 'reine', ruche: ru }];
  if (/\brecolte[rz]?\b/.test(t)) return [{ type: 'recolte', ruche: ru, poids }];
  if (/\b(traitement|traiter|apivar|varro ?med|varomed|oxalique|thymol)\b/.test(t) && !/\b(retirer|fin)\b/.test(t)) {
    const produit = /apivar/.test(t) ? 'Apivar' : /varr?o ?med/.test(t) ? 'VarroMed' : /oxalique/.test(t) ? 'Acide oxalique' : /thymol/.test(t) ? 'Thymol' : null;
    const q = t.match(new RegExp(`${N} ?(ml|millilitres?|lanieres?|grammes?|g)\\b`));
    return [{ type: 'traitement', ruche: ru, categorie: 'Sanitaire', produit, quantite: q && +q[1], unite: q && (q[2][0] === 'm' ? 'ml' : q[2][0] === 'l' ? 'lanière' : 'g') }];
  }
  if (/\b(nourrir|nourrissement|nourrissage|sirop|candi)\b/.test(t)) {
    const q = t.match(new RegExp(`${N} ?(litres?|l|ml|millilitres?|kg|kilos?|grammes?|g)\\b(?: (?:et )?(demi))?`));
    const unite = q && (/^l/.test(q[2]) ? 'L' : /^m/.test(q[2]) ? 'ml' : /^k/.test(q[2]) ? 'kg' : 'g');
    const produit = /candi.*protein/.test(t) ? 'Candi protéiné' : /candi/.test(t) ? 'Candi' : /miel et eau/.test(t) ? 'Miel et eau' : 'Sirop';
    const demi = /\bdemi (litre|kilo)/.test(t);
    return [{ type: 'traitement', ruche: ru, categorie: 'Nourrissement', produit,
      quantite: demi && !q ? 0.5 : q ? +q[1] + (q[3] ? 0.5 : 0) : null, unite: unite || (demi ? (/litre/.test(t) ? 'L' : 'kg') : null) }];
  }
  if (/^(?:nouvelle )?visite\b/.test(t)) {
    r.push({ type: 'visite', ruche: ru });
    const suite = t.replace(/^(?:nouvelle )?visite(?: de la| la)?(?: ruche(?:tte)?(?: numero| n)? \d+)?/, '').trim();
    return suite ? r.concat(interpreter(suite)) : r;
  }
  if (ru && /^(ouvrir |voir |afficher |fiche )?(la )?ruche(?:tte)?(?: numero| n)? \d+$/.test(t)) return [{ type: 'fiche', ruche: ru }];

  const champ = (champ, valeur) => r.push({ type: 'champ', champ, valeur });
  // Ajouts et retraits : "ajouter 2 cadres de couvain", "retirer une partition"
  const act = t.match(/\b(ajout\w*|rajout\w*|mettre|mis|pose\w*|retir\w*|enlev\w*|preleve\w*) (\d+) (.+)/);
  if (act) {
    const signe = /^(retir|enlev|prelev)/.test(act[1]) ? -1 : 1, q = signe * +act[2], quoi = act[3];
    const cle = /^hausses?\b/.test(quoi) ? 'hausses' : /^partitions?\b/.test(quoi) ? 'partitions' : /^cadres?\b/.test(quoi) ? quelCadre(quoi) : null;
    if (cle) return [{ type: 'ajout', champ: cle, quantite: q }];
  }
  let m;
  if ((m = t.match(/(\d+) (?:cadres? )?(?:de |d )?(couvain|miel|pollen|reserves?|batis|baties|gaufres|gaufrees)\b/))) champ(quelCadre(m[2]), +m[1]);
  if ((m = t.match(/(\d+) cadres? (batis?|gaufres?)\b/)) && !r.length) champ(quelCadre(m[2]), +m[1]);
  if ((m = t.match(/(\d+) (hausses?|partitions?)\b/))) champ(m[2].startsWith('h') ? 'hausses' : 'partitions', +m[1]);
  if (/\b(pas de|aucune?|sans|absence de) (ponte|oeufs?)\b/.test(t)) champ('oeufs', 'Non');
  else if (/\b(ponte|oeufs?)\b/.test(t)) champ('oeufs', 'Oui');
  if (/\breine (non vue|pas vue|absente)\b|\bpas vu (la )?reine\b/.test(t)) champ('reineVue', 'Non');
  else if (/\breine (vue|presente|observee)\b|\bvu la reine\b/.test(t)) champ('reineVue', 'Oui');
  if (/\borpheline\b/.test(t)) champ('statut', 'Orpheline');
  if (/\bcellules? royales?\b/.test(t)) champ('cellules', 'Oui');
  if ((m = t.match(/\b(?:force |colonie )(tres forte|forte|moyenne|faible)\b/))) champ('force', { 'tres forte': 'Très forte', forte: 'Forte', moyenne: 'Moyenne', faible: 'Faible' }[m[1]]);
  if ((m = t.match(/\bcouvain (faible|normal|fort)\b/))) champ('couvain', { faible: 'Faible', normal: 'Normal', fort: 'Fort' }[m[1]]);
  if ((m = t.match(/\breserves? (basses?|moyennes?|bonnes?)\b/))) champ('reserves', { ba: 'Basses', mo: 'Moyennes', bo: 'Bonnes' }[m[1].slice(0, 2)]);
  if ((m = t.match(/(\d+) cadres? (?:d |de )?(?:abeilles?|occupes?)\b/)) || (m = t.match(/\bcadres? (?:d |de )?abeilles? (\d+)/))) champ('cadresAbeilles', +m[1]);
  if ((m = t.match(/\breine (bonne|moyenne|a remplacer)\b/))) champ('qualiteReine', { bonne: 'Bonne', moyenne: 'Moyenne', 'a remplacer': 'À remplacer' }[m[1]]);
  if ((m = t.match(/\b(?:etat )?sanitaire (ras|a surveiller|probleme)\b/))) champ('sanitaire', { ras: 'RAS', 'a surveiller': 'À surveiller', probleme: 'Problème' }[m[1]]);
  if ((m = t.match(/\bdouceur ([1-4])(?: (et demi|et demie)| ?[.,] ?5)?(?![0-9])/))) champ('douceur', +m[1] + (m[2] || /[.,] ?5/.test(m[0]) ? 0.5 : 0));
  if ((m = t.match(/\bepargne ([1-5])\b/))) champ('epargne', +m[1]);
  if (/\b(?:n a pas|pas|jamais) essaime\b/.test(t)) champ('essaimage', 'Non');
  else if (/\b(?:a|ont) essaime\b/.test(t)) champ('essaimage', 'Oui');
  if ((m = t.match(/\bhumeur (calme|nerveuse|agressive)\b/))) champ('humeur', { calme: 'Calme', nerveuse: 'Nerveuse', agressive: 'Agressive' }[m[1]]);
  const meteo = [['soleil|ensoleille|beau temps', 'Soleil'], ['nuageux|couvert|gris', 'Nuageux'], ['pluie|pluvieux', 'Pluie'], ['vent|venteux', 'Vent'], ['froid', 'Froid'], ['chaud', 'Chaud']]
    .find(([re]) => new RegExp(`\\b(${re})\\b`).test(t) && (/\b(meteo|temps)\b/.test(t) || t.split(' ').length <= 2));
  if (meteo) champ('meteo', meteo[1]);
  if ((m = t.match(/(\d+) ?(?:degres?|°)/))) champ('temperature', +m[1]);
  if (/^(ras|r a s|rien a signaler)$/.test(t)) return [{ type: 'note', texte: 'RAS' }];
  // La phrase entière est toujours conservée dans les observations : rien n'est perdu.
  r.push({ type: 'note', texte: brut });
  return r;
}
