// Même serveur que le Worker (src/index.js), servi aussi sur nns-scores.pages.dev :
// certains réseaux (universités, entreprises) bloquent toutes les adresses *.workers.dev (déc. 2026).
// Même base D1, mêmes règles : le jeu passe par ici.
import worker from '../../src/index.js';

export const onRequest = ctx => worker.fetch(ctx.request, ctx.env);
