/* Prévisions et vigilance de l'onglet Météo (lancé toutes les heures par conso-quotidien, message « previsions »).
 *  - Vigilance Météo-France du Rhône (DPVigilance) et dernière mesure de la station de Bron (DPObs) : à chaque passage
 *  - Prévisions au point d'Eurexpo : AROME heure par heure jusqu'à 48 h, puis ARPEGE jusqu'à 96 h ; seulement quand un
 *    nouveau calcul est disponible (environ 320 requêtes, quota de 100 par minute et par API)
 * Résultat : Firestore ConsoMeteo/previsions (lu par l'appli, écrit par la fonction seulement).
 * Neige : cumul en mm d'eau, à peu près égal à la hauteur en cm (1 mm d'eau ≈ 1 cm de neige fraîche). */
const BASE = 'https://public-api.meteofrance.fr/public/';
const LAT = 45.73, LON = 4.95, DEP = '69', STATION = '69029001';
const H = 36e5;
const MODELES = {
  arome: { url: 'arome/1.0/wcs/MF-NWP-HIGHRES-AROME-001-FRANCE-WCS/', delai: 4 },
  arpege: { url: 'arpege/1.0/wcs/MF-NWP-GLOBAL-ARPEGE-01-EUROPE-WCS/', delai: 5 }
};
const CHAMPS = {
  raf: ['WIND_SPEED_GUST__SPECIFIC_HEIGHT_LEVEL_ABOVE_GROUND', 10],
  t: ['TEMPERATURE__SPECIFIC_HEIGHT_LEVEL_ABOVE_GROUND', 2],
  pl: ['TOTAL_PRECIPITATION__GROUND_OR_WATER_SURFACE', null],
  ne: ['TOTAL_SNOW_PRECIPITATION__GROUND_OR_WATER_SURFACE', null]
};
const attendre = ms => new Promise(r => setTimeout(r, ms));
const iso = t => new Date(t).toISOString().slice(0, 19) + 'Z';
const arr = (x, d) => Math.round(x * 10 ** d) / 10 ** d;

async function appel(cle, chemin) {
  for (let k = 0; ; k++) {
    let r;
    try { r = await fetch(BASE + chemin, { headers: { apikey: cle }, signal: AbortSignal.timeout(20000) }); } catch (e) { if (k >= 2) throw e; await attendre(1500); continue; }
    if (r.ok) return r.text();
    if (k < 2 && (r.status === 429 || r.status >= 500)) { await attendre(r.status === 429 ? 15000 : 2000); continue; }
    const e = new Error('Météo-France ' + r.status + ' (' + chemin.split('/')[0] + ')'); e.status = r.status; throw e;
  }
}

async function vigilance(cle) {
  const p = JSON.parse(await appel(cle, 'DPVigilance/v1/cartevigilance/encours')).product, l = [];
  let fin = 0;
  p.periods.forEach(x => {
    const d = x.timelaps.domain_ids.find(y => y.domain_id === DEP);
    if (!d) throw new Error('Vigilance : département ' + DEP + ' absent.');
    const bornes = d.phenomenon_items.flatMap(i => i.timelaps_items || []);
    const deb = x.begin_validity_time || bornes.map(b => b.begin_time).sort()[0], f = x.end_validity_time || bornes.map(b => b.end_time).sort().pop();
    if (f) fin = Math.max(fin, Date.parse(f));
    d.phenomenon_items.forEach(i => {
      const t = i.timelaps_items || [];
      if (t.length) t.forEach(b => l.push({ p: +i.phenomenon_id, c: +b.color_id, d: b.begin_time, f: b.end_time }));
      else l.push({ p: +i.phenomenon_id, c: +i.phenomenon_max_color_id, d: deb || null, f: f || null });
    });
  });
  if (!l.length || !fin) throw new Error('Vigilance : réponse vide.');
  return { maj: p.update_time, fin: iso(fin), l };
}

async function observation(cle) {
  const a = JSON.parse(await appel(cle, 'DPObs/v1/station/infrahoraire-6m?id_station=' + STATION + '&format=json')), o = a[a.length - 1];
  if (!o) throw new Error('Observation : réponse vide.');
  return { h: o.validity_time, t: o.t == null ? null : arr(o.t - 273.15, 1), ff: o.ff == null ? null : arr(o.ff * 3.6, 0), raf: o.fxi10 == null ? null : arr(o.fxi10 * 3.6, 0) };
}

/** Dernier calcul du modèle entièrement publié : on vérifie que sa dernière heure utile (fin) répond, sinon calcul précédent */
async function dernierCalcul(cle, m, maintenant, fin, pas) {
  const x = await appel(cle, m.url + 'GetCapabilities?service=WCS&version=2.0.1&language=eng');
  // nuages : facultatifs, servent seulement au dessin du ciel
  const nua = (x.match(/CoverageId>(TOTAL_CLOUD_COVER[A-Z_]*?)___\d{4}/) || [])[1] || null;
  const l = [...x.matchAll(/CoverageId>WIND_SPEED_GUST__SPECIFIC_HEIGHT_LEVEL_ABOVE_GROUND___(\d{4}-\d\d-\d\dT\d\d)\.00\.00Z</g)]
    .map(y => Date.parse(y[1] + ':00:00Z')).filter(t => t <= maintenant - m.delai * H).sort((a, b) => b - a).slice(0, 5);
  for (const r of l) {
    try { for (const c of ['raf', 't']) await valeur(cle, m, r, c, r + fin * H); for (const c of ['pl', 'ne']) await valeur(cle, m, r, c, r + fin * H, pas); return { r, nua }; } catch (e) { if (e.status !== 404) throw e; }
  }
  throw new Error('Aucun calcul de prévision complet.');
}
async function valeur(cle, m, calcul, champ, t, pas, nua) {
  const [nom, haut] = champ === 'nu' ? [nua, null] : CHAMPS[champ];
  const id = nom + '___' + iso(calcul).replace(/:/g, '.') + (pas ? '_PT' + pas + 'H' : '');
  const x = await appel(cle, m.url + 'GetCoverage?service=WCS&version=2.0.1&coverageid=' + id + '&subset=time(' + iso(t) + ')' +
    (haut ? '&subset=height(' + haut + ')' : '') + '&subset=lat(' + LAT + ')&subset=long(' + LON + ')&format=application/wmo-grib');
  const v = x.match(/tupleList>\s*(-?[\d.]+(?:[eE][-+]?\d+)?)\s*</);
  if (!v) throw new Error('Valeur illisible : ' + id);
  const n = Number(v[1]);
  if (champ === 'raf' ? !(n >= 0 && n < 100) : champ === 't' ? !(n > 200 && n < 340) : !(n > -1 && n < 1000)) throw new Error('Valeur hors limites : ' + id + ' = ' + n);
  if (champ === 'nu') return arr(Math.max(0, n), 2);
  return champ === 'raf' ? arr(n * 3.6, 0) : champ === 't' ? arr(n - 273.15, 1) : arr(Math.max(0, n), 1);
}
/** Lance les demandes sans dépasser le quota (90 par minute) ; une valeur manquante reste nulle */
async function lot(taches, ecart) {
  let rates = 0;
  await Promise.all(taches.map(async (f, i) => { await attendre(i * ecart); try { await f(); } catch (e) { rates++; if (rates <= 3) console.warn(e.message); } }));
  return rates;
}
async function previsions(cle, avant, maintenant, ecart) {
  const [ca, cp] = await Promise.all([dernierCalcul(cle, MODELES.arome, maintenant, 48, 1), dernierCalcul(cle, MODELES.arpege, maintenant, 96, 3)]);
  const ra = ca.r, rp = cp.r;
  if (avant && avant.nuages && avant.arome === iso(ra) && avant.arpege === iso(rp)) return avant;
  const h = [], ta = [], tp = [], tn = [[], []], finA = ra + 48 * H, finP = rp + 96 * H;
  const demande = (liste, m, calcul, o, champ, pas) => { o[champ] = null; liste.push(async () => { o[champ] = await valeur(cle, m, calcul, champ, Date.parse(o.h), pas); }); };
  const debut = Math.max(ra + H, Math.floor(maintenant / H) * H);
  for (let t = debut; t <= finP; t += H) {
    const o = { h: iso(t) }; h.push(o);
    const c = t <= finA ? ca : cp;
    if ((t - finA) % (3 * H) === 0 && c.nua) { o.nu = null; tn[c === ca ? 0 : 1].push(async () => { o.nu = await valeur(cle, c === ca ? MODELES.arome : MODELES.arpege, c.r, 'nu', Date.parse(o.h), null, c.nua); }); }
    if (t <= finA) { demande(ta, MODELES.arome, ra, o, 'raf'); demande(ta, MODELES.arome, ra, o, 't'); demande(ta, MODELES.arome, ra, o, 'pl', 1); demande(ta, MODELES.arome, ra, o, 'ne', 1); } else {
      demande(tp, MODELES.arpege, rp, o, 'raf');
      if ((t - finA) % (3 * H) === 0) { o.pas = 3; demande(tp, MODELES.arpege, rp, o, 't'); demande(tp, MODELES.arpege, rp, o, 'pl', 3); demande(tp, MODELES.arpege, rp, o, 'ne', 3); }
    }
  }
  const rates = (await Promise.all([lot(ta, ecart), lot(tp, ecart)])).reduce((a, b) => a + b, 0);
  if (rates > (ta.length + tp.length) * 0.05) throw new Error('Prévisions incomplètes (' + rates + ' valeurs manquantes) : anciennes prévisions gardées.');
  // nuages ensuite (même quota) ; selon le service, valeurs de 0 à 1 ou en % : ramenées en %
  await Promise.all(tn.map(l => lot(l, ecart)));
  const nu = h.filter(o => o.nu != null);
  if (nu.length && nu.every(o => o.nu <= 1.001)) nu.forEach(o => { o.nu = o.nu * 100; });
  nu.forEach(o => { o.nu = Math.min(100, Math.round(o.nu)); });
  return { nuages: true, arome: iso(ra), arpege: iso(rp), recu: iso(maintenant), h };
}

/** Chaque partie est indépendante : en cas de panne, l'ancienne est gardée avec sa date et l'erreur est notée */
async function majPrevisions(cle, avant, options) {
  const o = Object.assign({ maintenant: Date.now(), ecart: 670 }, options);
  avant = avant || {};
  const r = { maj: iso(o.maintenant), vigilance: avant.vigilance || null, obs: avant.obs || null, prev: avant.prev || null, erreurs: {} };
  const partie = async (nom, f) => { try { r[nom] = await f(); } catch (e) { console.error(nom + ' : ' + e.message); r.erreurs[nom] = String(e.message).slice(0, 200); } };
  await Promise.all([partie('vigilance', () => vigilance(cle)), partie('obs', () => observation(cle)), partie('prev', () => previsions(cle, avant.prev, o.maintenant, o.ecart))]);
  return r;
}
module.exports = { majPrevisions };
// Essai sans rien enregistrer : METEO_CLE=... node previsions.js > previsions.json
if (require.main === module) majPrevisions((process.env.METEO_CLE || '').trim()).then(r => console.log(JSON.stringify(r)));
