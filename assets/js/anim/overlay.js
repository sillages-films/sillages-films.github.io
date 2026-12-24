/*
 * Film ou menu ouvert par-dessus la page : le bouton retour du téléphone le referme d'abord, sans quitter la page.
 * À l'ouverture, une étape est ajoutée à l'historique ; à la fermeture, elle en est retirée.
 * Ce module doit être chargé avant barba.init : il passe en premier sur « popstate ».
 */
let onBack = null, waiting = null;

window.addEventListener("popstate", (e) => {
  if (waiting) { e.stopImmediatePropagation(); waiting(); return; }
  if (onBack) { const close = onBack; onBack = null; e.stopImmediatePropagation(); close(); return; }
  if (e.state && e.state.overlay) e.stopImmediatePropagation(); // « suivant » vers une étape déjà refermée
});

/** Le calque s'ouvre ; `close` est appelé si l'on revient en arrière. */
export function pushOverlay(close) {
  onBack = close;
  history.pushState({ ...history.state, overlay: true }, "");
}

/** Le calque s'est fermé autrement que par le bouton retour : on retire son étape. Résolu quand c'est fait. */
export function popOverlay() {
  if (!onBack) return Promise.resolve();
  onBack = null;
  return new Promise((r) => {
    const end = () => { waiting = null; clearTimeout(t); r(); };
    const t = setTimeout(end, 400);
    waiting = end;
    history.back();
  });
}
