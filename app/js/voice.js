// Reconnaissance vocale du navigateur, avec reconnaissance sur l'appareil (hors ligne) quand elle existe.
const SR = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
export const disponible = !!SR;
let rec = null, actif = false;

// Interrogé uniquement à la demande (Réglages) : certaines versions de navigateur supportent mal cet appel.
export async function etatHorsLigne() {
  if (!SR?.available) return 'indisponible';
  try { return await SR.available({ langs: ['fr-FR'], processLocally: true }); } catch { return 'indisponible'; }
}
export async function installerHorsLigne() {
  try { return await SR.install({ langs: ['fr-FR'], processLocally: true }); } catch { return false; }
}

export function dire(texte) {
  if (!globalThis.speechSynthesis || localStorage.getItem('muet') === '1') return;
  const u = new SpeechSynthesisUtterance(texte);
  u.lang = 'fr-FR';
  // Le micro est coupé pendant la lecture pour ne pas s'entendre lui-même.
  u.onstart = () => rec?.abort();
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}

export function demarrer({ phrase, etat }) {
  if (!SR) return etat(false, 'Micro vocal non disponible ici : touchez la zone de texte puis le micro du clavier.');
  actif = true;
  const local = localStorage.getItem('voixLocale') === '1';
  const lancer = () => {
    if (!actif) return;
    if (globalThis.speechSynthesis?.speaking) return setTimeout(lancer, 300);
    rec = new SR();
    rec.lang = 'fr-FR'; rec.continuous = true; rec.interimResults = false;
    if (local) rec.processLocally = true;
    rec.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) phrase(e.results[i][0].transcript); };
    rec.onerror = e => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      actif = false;
      if (local) localStorage.removeItem('voixLocale');
      etat(false, e.error === 'network' ? 'Pas de réseau : utilisez le micro du clavier, ou installez la voix hors ligne (Réglages).'
        : e.error === 'not-allowed' ? 'Autorisez le micro dans les réglages du téléphone.' : 'Micro arrêté (' + e.error + ').');
    };
    rec.onend = () => actif ? setTimeout(lancer, 250) : etat(false);
    try { rec.start(); etat(true, local ? 'J’écoute (hors ligne)…' : 'J’écoute…'); } catch (err) { actif = false; etat(false, String(err.message)); }
  };
  lancer();
}
export function arreter() { actif = false; rec?.stop(); }
export const ecoute = () => actif;
