/* Consommations Halls – Présentation PowerPoint du tableau de bord (bouton du Récapitulatif).
 * Même trame que les autres présentations du service (benchmark de l'appli Équipe, rapports salon) :
 * page de garde verte, bande verte à gauche, titres vert foncé, tuiles de chiffres clés, tableaux à en-tête foncé, pied avec logo.
 * Le bilan est écrit pour la direction : phrases simples, sans jargon (les termes techniques sont expliqués et repris au lexique).
 * Tout est calculé à partir des données de l'écran (B, comme le tableau de bord) : collecte → analyse → construction des pages.
 */
(function () {
  'use strict';
  var K = { vert: '00AB89', fonce: '004C46', texte: '334155', gris: '64748B', clair: 'F4F4F2', ligne: 'E2E8F0', pale: 'E6F6F2', vclair: '7FD5C4',
    orange: 'FBAE40', corail: 'F26B43', noir: '05211E', plus: 'C2410C', moins: '0B7A5E', bleu: '2A78D6', ete: 'EB6834', mi: '1BAF7A', ardoise: '94A3B8', note: 'FFF6E5', rouge: 'C62828', prev: 'D5D3CD', eau: '0284C7' };
  var W = 13.333, X0 = 0.6, CW = 12.2, FF = 'Arial';
  var MOIS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  var MOISL = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  var MOISC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  var CAT = { HIVER: { nom: 'chauffé', noms: 'chauffés', coul: K.bleu }, ETE: { nom: 'climatisé', noms: 'climatisés', coul: K.ete }, MI: { nom: 'sans chauffage ni clim', noms: 'sans chauffage ni climatisation', coul: K.mi } };

  /* pictogrammes (mêmes tracés que le tableau de bord), transformés en images par pictos() */
  var IC = {
    elec: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    gaz: '<path d="M12 3c.5 3.5 5.5 6 5.5 11a5.5 5.5 0 0 1-11 0c0-2 1-3.5 2-4.5.3 1.5 1 2 1.5 2C10.5 9 10 6 12 3z"/>',
    pv: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    inj: '<path d="M12 20V6M6 12l6-6 6 6M4 3h16"/>',
    co2: '<path d="M20 4C10 4 5 9 5 15c0 3 2 5 5 5 6 0 10-6 10-16zM4 21c2-5 5-8 10-11"/>',
    salon: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
    cvc: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8a2.5 2.5 0 1 1-2.5 2.5"/>',
    temp: '<path d="M14 14.8V4a2 2 0 1 0-4 0v10.8a4 4 0 1 0 4 0z"/>',
    bas: '<path d="M12 4v15M6 13l6 6 6-6"/>', haut: '<path d="M12 20V5M6 11l6-6 6 6"/>', egal: '<path d="M5 9h14M5 15h14"/>',
    perf: '<path d="M4 18a9 9 0 1 1 16 0"/><path d="M12 14l4-5"/>',
    dechets: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>'
  };
  /** liste : ['elec|00AB89', …] → { 'elec|00AB89': image PNG } */
  function pictos(liste) {
    var out = {};
    return Promise.all(liste.map(function (k) {
      var a = k.split('|');
      return new Promise(function (ok) {
        var i = new Image(); i.onerror = function () { ok(); };
        i.onload = function () { try { var c = document.createElement('canvas'); c.width = c.height = 160; c.getContext('2d').drawImage(i, 0, 0, 160, 160); out[k] = c.toDataURL('image/png'); } catch (e) { } ok(); };
        i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="-6 -6 36 36"><rect x="-6" y="-6" width="36" height="36" rx="10" fill="#' + a[1] + '" fill-opacity=".14"/><g fill="none" stroke="#' + a[1] + '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + IC[a[0]] + '</g></svg>');
      });
    })).then(function () { return out; });
  }

  /* ---------- outils ---------- */
  var isN = function (v) { return typeof v === 'number' && isFinite(v); };
  var T = function (s) { return String(s == null ? '' : s).replace(/[  ]/g, ' ').replace(/[\u{1F000}-\u{1FFFF}☀-➿️]/gu, '').replace(/\s+/g, ' ').trim(); };
  var cut = function (s, n) { s = T(s); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
  var nf = function (v, d) { return isN(v) ? T(v.toLocaleString('fr-FR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 })) : '—'; };
  var pc = function (e, sg) { if (!isN(e)) return '—'; var r = Math.round(Math.abs(e) * 100); return (sg === false || !r ? '' : e > 0 ? '+' : '−') + r + ' %'; };
  var pcs = function (e) { return isN(e) ? Math.round(Math.abs(e) * 100) + ' %' : '—'; };
  var dfr = function (iso) { if (!iso) return '—'; var p = iso.split('-'); return p[2] + '/' + p[1]; };
  var dlong = function (iso) { var p = iso.split('-'); return (+p[2] === 1 ? '1er' : +p[2]) + ' ' + MOISL[+p[1] - 1]; };
  var sum = function (a, f) { return a.reduce(function (t, x) { var v = f(x); return t + (isN(v) ? v : 0); }, 0); };
  var auj = function () { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
  // intensité d'un écart en mots simples
  var qual = function (e, mots) { var a = Math.abs(e); return a < 0.05 ? mots[0] : a < 0.15 ? mots[1] : mots[2]; };

  /* =====================================================================
   * 1. Collecte : les mêmes chiffres que le tableau de bord
   * ===================================================================== */
  function collecter(B, ext) {
    var P = B.params, an = String(P.annee), now = ext.auj || auj(), ss = B.salons || [];
    var D = { an: an, auj: now, P: P, nbSalons: ss.length, alertes: ext.alertes || 0 };
    D.salons = ss.map(function (s) {
      var o = s.ind || {}, t = o.temp || {}, co2 = null;
      try { var C = ext.carbone ? ext.carbone(s) : null; if (C && C.ok) co2 = { t: C.total, elec: sum(C.postes.filter(function (x) { return x.k === 'elec'; }), function (x) { return x.t; }), gaz: sum(C.postes.filter(function (x) { return x.k === 'gaz'; }), function (x) { return x.t; }), dech: C.totalDechets || 0 }; } catch (e) { }
      var parcGaz = isN(o.parcGaz) ? o.parcGaz : '';
      return { id: s.id, nom: T(s.salon), debut: s.debut || '', fin: s.fin || '', fini: !!(s.fin && s.fin < now), jours: o.jours, surf: o.surfaceLouee,
        cvcGaz: o.cvcGaz, cvc: o.cvc, elecHalls: o.elec, gaz: s.gaz, parc: s.elecParc, parcGaz: parcGaz, gazParc: isN(parcGaz) && isN(s.elecParc) ? Math.max(0, parcGaz - s.elecParc) : (isN(s.gaz) ? s.gaz : ''),
        elecGaz: o.elecGaz, kwhJ: o.kwhM2Jour, cat: o.categorie || '', perf: o.perf && isN(o.perf.v) ? o.perf.v : '', unite: o.perf ? o.perf.unite : '',
        prev: isN(o.prevision) ? o.prevision : '', ecart: isN(o.ecart) ? o.ecart : '', djuJ: o.djuJour, text: o.tmoyExt, co2: co2,
        temp: isN(t.pctConfort) ? { moy: t.moy, pc: t.pctConfort, pf: t.pctFroid, pch: t.pctChaud, lo: t.seuilBas, hi: t.seuilHaut } : null };
    });
    // tuiles (comme le tableau de bord)
    var S = D.salons, den = sum(S, function (s) { return s.surf && s.jours ? s.surf * s.jours : 0; }), eg = sum(S, function (s) { return s.surf && s.jours ? s.elecGaz : 0; });
    var conf = S.filter(function (s) { return s.temp; });
    D.tot = { cvcGaz: sum(S, function (s) { return s.cvcGaz; }), enedis: sum(S, function (s) { return s.parc; }), gaz: sum(S, function (s) { return s.gaz; }),
      co2: sum(S, function (s) { return s.co2 && s.co2.t; }), kwhJ: den ? eg * 1000 / den : '', conf: conf.length ? sum(conf, function (s) { return s.temp.pc; }) / conf.length : '', nConf: conf.length };

    // DJU / DJF : année de suivi et moyenne des 3 années précédentes (mêmes règles que le graphique)
    var DM = ext.djMois ? ext.djMois() : null;
    if (DM && DM.a[an]) {
      var cur = +an, ref = DM.ys.filter(function (y) { return y < cur; }).slice(-3), C = DM.a[an];
      var st = function (k) { return C.map(function (_, i) { var v = ref.map(function (y) { return DM.a[y][i][k]; }).filter(isN); return v.length === ref.length && v.length ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : null; }); };
      var mu = st('dju'), md = st('djf'), mc = []; C.forEach(function (m, i) { if (m.dju != null && !m.part) mc.push(i); });
      var tot = function (A, k) { var ok = true, t = 0; mc.forEach(function (i) { var v = k ? A[i][k] : A[i]; if (!isN(v)) ok = false; else t += v; }); return ok ? t : null; };
      D.dju = { ref: ref, refTxt: ref.length ? (ref.length > 1 ? ref[0] + '-' + String(ref[ref.length - 1]).slice(2) : String(ref[0])) : '',
        mois: C.map(function (m, i) { return { u: m.dju, d: m.djf, part: m.part, mu: mu[i], md: md[i] }; }),
        n: mc.length, de: mc.length ? MOISL[mc[0]] : '', a: mc.length ? MOISL[mc[mc.length - 1]] : '',
        u: tot(C, 'dju'), d: tot(C, 'djf'), ru: tot(mu), rd: tot(md) };
    }

    // électricité et gaz du site (Conso_Site), année de suivi et année de comparaison à la même date
    var all = (B.site || []).filter(function (r) { return r && r.d; }), cur_ = all.filter(function (r) { return r.d.slice(0, 4) === an; });
    var off = ext.cmp === '' || ext.cmp == null ? 1 : +ext.cmp || 0;
    if (cur_.length) {
      var dn = cur_[cur_.length - 1].d.slice(0, 10), ca = String(+an - off), dnC = ca + dn.slice(4), M = [];
      for (var i = 0; i < 12; i++) M.push({ e: 0, g: 0, ec: 0, gc: 0, ne: 0, nc: 0 });
      cur_.forEach(function (r) { var m = M[+r.d.slice(5, 7) - 1]; if (r.e != null) { m.e += r.e; m.ne++; } if (r.g != null) m.g += r.g; });
      var cmpRows = off ? all.filter(function (r) { var k = r.d.slice(0, 10); return k.slice(0, 4) === ca && k <= dnC && k.slice(5) !== '02-29'; }) : [];
      cmpRows.forEach(function (r) { var m = M[+r.d.slice(5, 7) - 1]; if (r.e != null) { m.ec += r.e; m.nc++; } if (r.g != null) m.gc += r.g; });
      D.site = { dn: dn, cmpAn: off && cmpRows.length ? ca : '', mois: M, te: sum(M, function (m) { return m.e; }), tg: sum(M, function (m) { return m.g; }),
        pe: sum(M, function (m) { return m.ec; }), pg: sum(M, function (m) { return m.gc; }) };
    }
    // production solaire (onglet PV) : autoconsommée (parkings, hall 4.3) et injectée sur le réseau, en MWh
    var pv = (ext.pv || []);
    if (pv.length) {
      var PM = []; for (var j = 0; j < 12; j++) PM.push({ park: 0, h43: 0, inj: 0 });
      var ni = 0, na = 0;
      pv.forEach(function (a) { var m = PM[+String(a.mois).slice(5, 7) - 1]; if (!m) return; if (isN(a.park)) { m.park = a.park / 1000; na++; } if (isN(a.h43)) { m.h43 = a.h43 / 1000; na++; } if (isN(a.inj)) { m.inj = a.inj / 1000; ni++; } });
      D.pv = { mois: PM, auto: na ? sum(PM, function (m) { return m.park + m.h43; }) : '', inj: ni ? sum(PM, function (m) { return m.inj; }) : '' };
    }
    // éditions précédentes des salons terminés
    D.comp = [];
    Object.keys(B.comparaisons || {}).forEach(function (id) {
      var c = B.comparaisons[id], s = S.filter(function (x) { return x.id === id; })[0]; if (!s || !s.fini || !c || !c.avant) return;
      var a = c.avant, m = c.maintenant, meteo = isN(a.kwhM2DJU) && isN(m.kwhM2DJU) && a.kwhM2DJU > 0;
      var va = meteo ? a.kwhM2DJU : a.kwhM2Jour, vm = meteo ? m.kwhM2DJU : m.kwhM2Jour;
      if (!(isN(va) && va > 0 && isN(vm) && vm > 0 && isN(a.elecGaz) && isN(m.elecGaz))) return;
      D.comp.push({ nom: s.nom, anA: String(a.debut || '').slice(0, 4), eA: a.elecGaz, eM: m.elecGaz, sA: a.surface, sM: m.surface, jA: a.jours, jM: m.jours, meteo: meteo, evol: vm / va - 1, evolBrut: a.elecGaz > 0 ? m.elecGaz / a.elecGaz - 1 : '' });
    });
    D.comp.sort(function (x, y) { return y.eM - x.eM; });
    // courbe attendue (modèle de prévision, courbe en V) : kWh/m²/jour selon la température extérieure
    D.modele = ext.modeleT || (P.modele ? function (t) { var m = P.modele; return (m.a || 0) + (m.b || 0) * Math.max(0, P.baseDJU - t) + (m.c || 0) * Math.max(0, t - P.seuilDJF); } : null);
    D.sig = (B.signature || []).filter(function (p) { return isN(p.t) && isN(p.y) && p.y > 0 && p.cat; }).map(function (p) { return { an: p.an, t: p.t, y: p.y, cat: p.cat, nom: p.salon }; });
    return D;
  }

  /* =====================================================================
   * 2. Analyse : le bilan en phrases simples
   * ===================================================================== */
  function analyser(D) {
    var P = D.P, A = { points: [], pistes: [] };
    var F = D.salons.filter(function (s) { return s.fini && s.cvcGaz > 0; });
    A.F = F;
    // météo
    if (D.dju && isN(D.dju.ru) && D.dju.ru > 0) {
      var eu = D.dju.u / D.dju.ru - 1, ed = isN(D.dju.rd) && D.dju.rd > 0 ? D.dju.d / D.dju.rd - 1 : null;
      A.meteo = { eu: eu, ed: ed };
      A.meteoTxt = 'Hiver ' + qual(eu, ['comparable aux années précédentes', eu < 0 ? 'un peu plus doux que d\'habitude' : 'un peu plus froid que d\'habitude', eu < 0 ? 'nettement plus doux que d\'habitude' : 'nettement plus froid que d\'habitude']) +
        ' (besoin de chauffage ' + pc(eu) + ')' + (ed != null ? ', été ' + qual(ed, ['comparable', ed > 0 ? 'un peu plus chaud' : 'un peu plus frais', ed > 0 ? 'nettement plus chaud' : 'nettement plus frais']) + ' (besoin de rafraîchissement ' + pc(ed) + ')' : '') + '.';
    }
    // site
    if (D.site && D.site.cmpAn && D.site.pe > 0) {
      var se = D.site.te / D.site.pe - 1, sg = D.site.pg > 0 ? D.site.tg / D.site.pg - 1 : null;
      A.site = { se: se, sg: sg };
      A.siteTxt = 'Depuis le 1er janvier, le parc a consommé ' + nf(D.site.te) + ' MWh d\'électricité et ' + nf(D.site.tg) + ' MWh de gaz : ' +
        (Math.abs(se) < 0.02 ? 'autant d\'électricité' : pcs(se) + (se < 0 ? ' d\'électricité en moins' : ' d\'électricité en plus')) +
        (sg != null ? ' et ' + (Math.abs(sg) < 0.02 ? 'autant de gaz' : pcs(sg) + (sg < 0 ? ' de gaz en moins' : ' de gaz en plus')) : '') + ' qu\'en ' + D.site.cmpAn + ' à la même date.';
    }
    // solaire
    if (D.pv && (isN(D.pv.auto) || isN(D.pv.inj))) {
      var part = D.site && isN(D.pv.auto) && D.site.te + D.pv.auto > 0 ? D.pv.auto / (D.site.te + D.pv.auto) : null;
      A.pvPart = part;
      A.pvTxt = 'Nos panneaux solaires ' + (isN(D.pv.auto) ? 'ont fourni ' + nf(D.pv.auto) + ' MWh consommés sur place' + (part != null ? ' (' + nf(part * 100, 1) + ' % de l\'électricité du site)' : '') : '') +
        (isN(D.pv.inj) ? (isN(D.pv.auto) ? ' et ' : 'ont ') + 'injecté ' + nf(D.pv.inj) + ' MWh sur le réseau' : '') + '.';
    }
    // concentration : quels salons pèsent le plus
    var tri = F.slice().sort(function (a, b) { return b.cvcGaz - a.cvcGaz; }), tt = sum(F, function (s) { return s.cvcGaz; });
    var n5 = Math.min(5, tri.length), p5 = tt > 0 ? sum(tri.slice(0, n5), function (s) { return s.cvcGaz; }) / tt : 0;
    A.top = tri; A.p5 = p5; A.n5 = n5;
    A.topTxt = n5 ? 'Les ' + n5 + ' plus gros salons (' + tri.slice(0, Math.min(3, n5)).map(function (s) { return s.nom; }).join(', ') + '…) représentent ' + pcs(p5) + ' de l\'énergie de chauffage et de climatisation de l\'année.' : '';
    // réel / prévu
    var EC = F.filter(function (s) { return isN(s.ecart) && isN(s.prev) && s.prev > 0; });
    var moins = EC.filter(function (s) { return s.ecart < -0.15; }), plus = EC.filter(function (s) { return s.ecart > 0.15; }), ok = EC.length - moins.length - plus.length;
    var reel = sum(EC, function (s) { return s.cvcGaz; }), prev = sum(EC, function (s) { return s.prev; });
    A.prev = { n: EC.length, moins: moins, plus: plus, ok: ok, reel: reel, prev: prev, e: prev > 0 ? reel / prev - 1 : null };
    if (EC.length) A.prevTxt = 'Sur ' + EC.length + ' salons, ' + [moins.length + ' ont consommé nettement moins que prévu', ok ? ok + ' à peu près comme prévu' : '', plus.length ? plus.length + ' nettement plus' : ''].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' et $1') + '. Au total : ' + nf(reel) + ' MWh pour ' + nf(prev) + ' MWh prévus (' + pc(A.prev.e) + ').';
    // performance du chauffage
    var H = F.filter(function (s) { return s.cat === 'HIVER' && isN(s.perf); }), cible = isN(P.cibleHiver) && P.cibleHiver > 0 ? P.cibleHiver : null;
    A.hiver = { L: H.slice().sort(function (a, b) { return a.perf - b.perf; }), cible: cible, sous: cible ? H.filter(function (s) { return s.perf <= cible; }).length : null };
    if (H.length && cible) A.hiverTxt = A.hiver.sous + ' salons chauffés sur ' + H.length + ' ont atteint notre objectif d\'efficacité du chauffage.';
    // petits salons chauffés : chauffer un grand hall pour une petite surface coûte cher au m²
    var petits = H.filter(function (s) { return cible && s.perf > cible * 1.4 && s.surf < 15000; });
    // salons climatisés au-dessus de la prévision
    var clim = F.filter(function (s) { return s.cat === 'ETE' && isN(s.ecart) && s.ecart > 0.3; });
    // éditions précédentes
    var CP = D.comp, mieux = CP.filter(function (c) { return c.evol < -0.05; }), pire = CP.filter(function (c) { return c.evol > 0.05; });
    A.comp = { n: CP.length, mieux: mieux.length, pire: pire.length, stable: CP.length - mieux.length - pire.length };
    var liste = function (L) { L = L.filter(Boolean); return L.length > 1 ? L.slice(0, -1).join(', ') + ' et ' + L[L.length - 1] : L[0] || ''; };
    if (CP.length) A.compTxt = 'Comparés à leur édition précédente (à surface, durée et météo comparables), ' + liste([mieux.length + ' salons sur ' + CP.length + ' consomment moins', A.comp.stable ? A.comp.stable + ' autant' : '', pire.length ? pire.length + ' davantage' : '']) + '.';
    // carbone
    var cE = sum(D.salons, function (s) { return s.co2 && s.co2.elec; }), cG = sum(D.salons, function (s) { return s.co2 && s.co2.gaz; }), cD = sum(D.salons, function (s) { return s.co2 && s.co2.dech; });
    A.co2 = { elec: cE, gaz: cG, dech: cD, tot: cE + cG + cD, fac: P.carboneElec > 0 ? P.carboneGaz / P.carboneElec : null };
    // part du gaz : mêmes quantités que le bilan carbone (l'élec du parc additionnée par salon compterait plusieurs fois les salons simultanés)
    var qE = P.carboneElec > 0 ? cE / P.carboneElec : 0, qG = P.carboneGaz > 0 ? cG / P.carboneGaz : 0, eTot = qE > 0 && qG > 0 ? qE + qG : 0;
    if (A.co2.tot > 0) A.co2Txt = 'Bilan carbone des salons : ' + nf(A.co2.tot) + ' tonnes de CO₂. Le gaz en produit ' + pcs(cG / A.co2.tot) + (eTot > 0 ? ' alors qu\'il ne représente que ' + pcs(qG / eTot) + ' de l\'énergie des salons' : '') + (A.co2.fac ? ' : un MWh de gaz émet environ ' + nf(A.co2.fac) + ' fois plus qu\'un MWh d\'électricité.' : '.');
    // températures
    var TC = F.filter(function (s) { return s.temp; });
    if (TC.length) {
      var lo = TC[0].temp.lo, hi = TC[0].temp.hi, pf = sum(TC, function (s) { return s.temp.pf; }) / TC.length, pch = sum(TC, function (s) { return s.temp.pch; }) / TC.length, tm = sum(TC, function (s) { return s.temp.moy; }) / TC.length;
      A.temp = { n: TC.length, lo: lo, hi: hi, pc: D.tot.conf, pf: pf, pch: pch, moy: tm, L: TC };
      A.tempTxt = 'Températures relevées dans les halls pendant ' + TC.length + ' salons : ' + nf(tm, 1) + ' °C en moyenne ; ' + pcs(D.tot.conf) + ' des relevés sont dans la plage visée (' + nf(lo, 0) + ' à ' + nf(hi, 0) + ' °C)' +
        (pf > pch * 1.5 ? ', les autres le plus souvent juste en dessous.' : pch > pf * 1.5 ? ', les autres le plus souvent au-dessus.' : '.');
    }

    // à retenir (ordre : ce qui parle le plus à la direction)
    if (A.siteTxt) A.points.push(A.siteTxt);
    if (A.meteoTxt) A.points.push('Météo : ' + A.meteoTxt.charAt(0).toLowerCase() + A.meteoTxt.slice(1));
    if (A.prevTxt) A.points.push(A.prevTxt);
    if (A.compTxt) A.points.push(A.compTxt);
    if (A.hiverTxt) A.points.push(A.hiverTxt);
    if (A.pvTxt) A.points.push(A.pvTxt);
    if (A.co2Txt) A.points.push(A.co2Txt);

    // titre de la conclusion
    var bon = A.prev.n && (A.prev.moins.length + A.prev.ok) / A.prev.n >= 0.6, baisse = A.site && A.site.se < -0.02;
    A.titre = bon && baisse ? 'Des consommations en baisse et globalement maîtrisées' : bon ? 'Des consommations globalement maîtrisées' : baisse ? 'Des consommations du parc en baisse, des écarts à suivre sur certains salons' : 'Des écarts à analyser sur plusieurs salons';

    // pistes et points d'attention
    if (clim.length) A.pistes.push('Climatisation des salons d\'été : ' + clim.slice(0, 3).map(function (s) { return s.nom + ' (' + pc(s.ecart) + ' par rapport à la prévision)'; }).join(', ') + '. Les groupes froid pèsent lourd : caler avec les organisateurs les consignes de température et les horaires de marche.');
    if (petits.length) A.pistes.push('Petits salons chauffés : ' + petits.slice(0, 4).map(function (s) { return s.nom; }).join(', ') + ' consomment beaucoup par m², car on chauffe tout un hall pour une petite surface occupée. Piste : regrouper ces évènements dans les halls les mieux adaptés.');
    if (A.co2.fac && A.co2.tot > 0 && A.co2.gaz / A.co2.tot > 0.5) A.pistes.push('Gaz : c\'est lui qui fait l\'essentiel de notre bilan carbone. Chaque MWh de gaz évité (préchauffage raccourci, relance mieux réglée) compte ' + nf(A.co2.fac) + ' fois plus qu\'un MWh d\'électricité.');
    if (A.temp && A.temp.pc < 0.6) A.pistes.push('Températures : ' + pcs(A.temp.pc) + ' des relevés dans la plage visée. Ajuster les consignes hall par hall pour mieux tenir la plage, sans surconsommer.');
    if (A.pvPart != null) A.pistes.push('Solaire : poursuivre le suivi mensuel de la production (rapport PV) pour augmenter la part consommée sur place.');
    if (D.alertes) A.pistes.push('Fiabilité des chiffres : ' + D.alertes + ' point' + (D.alertes > 1 ? 's' : '') + ' de relevé restent à vérifier (index manquants ou à contrôler) ; les chiffres peuvent encore bouger légèrement.');
    return A;
  }

  /* =====================================================================
   * 3. Construction de la présentation
   * ===================================================================== */
  function construire(Pptx, D, A, AS) {
    var an = D.an, jour = new Date(D.auj + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    var p = new Pptx(); p.layout = 'LAYOUT_WIDE'; p.title = 'Bilan énergétique des salons ' + an; p.author = 'Service Bâtiment'; p.company = 'Eurexpo Lyon – GL events';
    p.theme = { headFontFace: FF, bodyFontFace: FF };
    p.defineSlideMaster({ title: 'PAGE', background: { color: 'FFFFFF' }, objects: [
      { rect: { x: 0, y: 0.28, w: 0.2, h: 6.94, fill: { color: K.vert }, line: { color: K.vert, width: 0 } } },
      { line: { x: X0, y: 6.86, w: CW, h: 0, line: { color: K.ligne, width: 0.75 } } },
      { text: { text: 'Bilan énergétique des salons ' + an + ' · Eurexpo Lyon, service Bâtiment · édité le ' + jour, options: { x: X0, y: 6.92, w: 9.6, h: 0.3, fontSize: 8, color: K.gris, fontFace: FF, margin: 0, valign: 'middle' } } }
    ].concat(AS.logo ? [(function () { var h = Math.min(0.42, 1.5 * AS.logo.r), w = h / AS.logo.r; return { image: { data: AS.logo.data, x: 12.25 - w, y: 6.93, w: w, h: h } }; })()] : []),
      slideNumber: { x: 12.4, y: 6.92, w: 0.4, h: 0.3, fontSize: 8, color: K.gris, fontFace: FF, align: 'right' } });
    var page = function (t, sub) {
      var s = p.addSlide({ masterName: 'PAGE' });
      s.addText(t, { x: X0, y: 0.3, w: CW, h: 0.55, fontSize: 24, bold: true, color: K.fonce, fontFace: FF, margin: 0, valign: 'middle' });
      if (sub) s.addText(sub, { x: X0, y: 0.86, w: CW, h: 0.3, fontSize: 12, bold: true, color: K.vert, fontFace: FF, margin: 0, valign: 'middle' });
      return s;
    };
    var bord = [{ type: 'none' }, { type: 'none' }, { type: 'solid', pt: 0.75, color: K.ligne }, { type: 'none' }];
    var th = function (t, al) { return { text: t, options: { bold: true, color: 'FFFFFF', fill: { color: K.fonce }, align: al || 'right', valign: 'middle', fontSize: 9 } }; };
    var table = function (s, rows, colW, y, fs, rowH, x, w) {
      x = x == null ? X0 : x; w = w || CW; var k = w / colW.reduce(function (a, b) { return a + b; }, 0);
      s.addTable(rows, { x: x, y: y, w: w, colW: colW.map(function (c) { return c * k; }), fontSize: fs, fontFace: FF, color: K.texte, border: bord, align: 'right', valign: 'middle', margin: [3, 6, 3, 6], rowH: rowH || 0.4 });
    };
    var note = function (s, t, y, x, w) { s.addText(t, { x: x == null ? X0 : x, y: y, w: w || CW, h: 0.5, fontSize: 9, color: K.gris, fontFace: FF, margin: 0, valign: 'top' }); };
    // encadré « à retenir » / « pour comprendre »
    var encadre = function (s, titre, lignes, x, y, w, h, fs, couleur) {
      couleur = couleur || 'vert';
      var fond = couleur === 'note' ? K.note : K.pale, bande = couleur === 'note' ? K.orange : K.vert;
      s.addShape('rect', { x: x, y: y, w: w, h: h, fill: { color: fond }, line: { color: fond, width: 0 } });
      s.addShape('rect', { x: x, y: y, w: 0.06, h: h, fill: { color: bande }, line: { color: bande, width: 0 } });
      var r = titre ? [{ text: titre, options: { bold: true, color: K.fonce, fontSize: (fs || 12) + 2, breakLine: true } }] : [];
      lignes.forEach(function (t) { r.push(typeof t === 'string' ? { text: t, options: { bullet: { indent: 12 }, breakLine: true, paraSpaceBefore: 5 } } : t); });
      s.addText(r, { x: x + 0.22, y: y + 0.1, w: w - 0.4, h: h - 0.2, fontSize: fs || 12, color: K.texte, fontFace: FF, margin: 0, valign: 'top', fit: 'shrink' });
    };
    // tuiles de chiffres clés : [valeur, libellé, précision, couleur, pictogramme]
    var tuiles = function (s, tu, y, h, par) {
      var g = 0.18, n = par || tu.length, tw = (CW - g * (n - 1)) / n;
      tu.forEach(function (t, i) {
        var x = X0 + (i % n) * (tw + g), yy = y + Math.floor(i / n) * (h + g), c = t[3] || K.vert, im = AS.ic && AS.ic[t[4] + '|' + c], dx = im ? 0.62 : 0;
        s.addShape('rect', { x: x, y: yy, w: tw, h: h, fill: { color: K.clair }, line: { color: K.clair, width: 0 } });
        s.addShape('rect', { x: x, y: yy, w: tw, h: 0.05, fill: { color: c }, line: { color: c, width: 0 } });
        if (im) s.addImage({ data: im, x: x + 0.12, y: yy + 0.17, w: 0.46, h: 0.46 });
        s.addText(t[0], { x: x + 0.14 + dx, y: yy + 0.13, w: tw - 0.26 - dx, h: 0.54, fontSize: 22, bold: true, color: K.fonce, fontFace: FF, margin: 0, valign: 'middle', fit: 'shrink' });
        s.addText([{ text: t[1], options: { bold: true, color: K.texte, breakLine: !!t[2] } }].concat(t[2] ? [{ text: t[2], options: { color: K.gris } }] : []),
          { x: x + 0.14, y: yy + 0.7, w: tw - 0.26, h: h - 0.76, fontSize: 9, fontFace: FF, margin: 0, valign: 'top', fit: 'shrink' });
      });
    };
    var axes = { catAxisLabelFontSize: 10, catAxisLabelColor: K.texte, catAxisLabelFontFace: FF, valAxisLabelFontSize: 9, valAxisLabelColor: K.gris, valAxisLabelFontFace: FF,
      valGridLine: { color: K.ligne, size: 0.5 }, legendFontSize: 9, legendFontFace: FF, legendColor: K.texte };
    var o = function (x) { var r = {}; Object.keys(axes).forEach(function (k) { r[k] = axes[k]; }); Object.keys(x).forEach(function (k) { r[k] = x[k]; }); return r; };
    var F = A.F;

    /* --- page de garde --- */
    (function () {
      var s = p.addSlide(), LW = 5.47, RX = LW + 0.6, RW = W - RX - 0.55;
      s.addShape('rect', { x: 0, y: 0, w: LW, h: 7.5, fill: { color: K.clair }, line: { color: K.clair, width: 0 } });
      s.addShape('rect', { x: LW, y: 0, w: W - LW, h: 7.5, fill: { color: K.vert }, line: { color: K.vert, width: 0 } });
      if (AS.logo) { var lh = Math.min(2.2, 2.45 * AS.logo.r); s.addImage({ data: AS.logo.data, x: 0.55, y: 0.6, w: lh / AS.logo.r, h: lh }); }
      s.addText('HOME OF\nEXCELLENCE', { x: 0.55, y: 3, w: 4.7, h: 1.25, fontSize: 32, color: '111827', charSpacing: 0.5, fontFace: FF, margin: 0, valign: 'top' });
      s.addText('Édité le ' + jour, { x: 0.55, y: 6.75, w: 4.7, h: 0.3, fontSize: 9, italic: true, color: '1F2937', fontFace: FF, margin: 0 });
      s.addText('CENTRE DE CONGRÈS DE LYON\nEUREXPO LYON\nLA SUCRIÈRE\nMATMUT STADIUM', { x: RX, y: 0.4, w: RW, h: 0.75, fontSize: 8, color: K.noir, align: 'right', fontFace: FF, margin: 0, valign: 'top' });
      var py = 1.45, ph = 2.9;
      if (AS.photo) {
        var hn = RW * AS.photo.r; if (hn < ph) ph = hn;
        s.addShape('rect', { x: LW, y: py, w: W - LW - 0.55, h: ph, fill: { color: K.fonce }, line: { color: K.fonce, width: 0 } });
        s.addImage(hn > ph ? { data: AS.photo.data, x: RX, y: py, w: RW, h: hn, sizing: { type: 'crop', x: 0, y: (hn - ph) / 2, w: RW, h: ph } } : { data: AS.photo.data, x: RX, y: py, w: RW, h: ph });
      } else {
        ph = 1.6; s.addShape('rect', { x: LW, y: py, w: W - LW - 0.55, h: ph, fill: { color: K.fonce }, line: { color: K.fonce, width: 0 } });
        s.addText('EUREXPO LYON · SERVICE BÂTIMENT', { x: RX, y: py, w: RW - 0.3, h: ph, fontSize: 14, bold: true, color: 'FFFFFF', align: 'right', valign: 'middle', charSpacing: 2, fontFace: FF, margin: 0 });
      }
      var ty = py + ph + 0.45;
      s.addText('Bilan énergétique des salons', { x: RX, y: ty, w: RW, h: 0.6, fontSize: 28, bold: true, color: K.noir, align: 'right', fontFace: FF, margin: 0, valign: 'middle' });
      s.addText('Année ' + an, { x: RX, y: ty + 0.65, w: RW, h: 0.5, fontSize: 18, bold: true, color: K.noir, align: 'right', fontFace: FF, margin: 0, valign: 'top' });
      s.addText(F.length + ' salons terminés au ' + dlong(D.auj) + '\nConsommations, météo, solaire, carbone et températures', { x: RX, y: ty + 1.2, w: RW, h: 0.7, fontSize: 11, color: K.noir, align: 'right', fontFace: FF, margin: 0, valign: 'top' });
    })();

    /* --- l'essentiel --- */
    (function () {
      var s = page('L\'essentiel de l\'année ' + an, 'les chiffres clés du tableau de bord, au ' + dlong(D.auj));
      var t = D.tot, tu = [
        D.site ? [nf(D.site.te), 'MWh d\'électricité depuis le 1er janvier', isN(D.P.prixElec) ? 'tout le parc, soit environ ' + nf(D.site.te * D.P.prixElec) + ' k€ HT' : 'tout le parc, avec ou sans salon', K.bleu, 'elec'] : ['—', 'MWh d\'électricité depuis le 1er janvier', 'relevés du site indisponibles', K.bleu, 'elec'],
        D.site ? [nf(D.site.tg), 'MWh de gaz depuis le 1er janvier', isN(D.P.prixGaz) ? 'tout le parc, soit environ ' + nf(D.site.tg * D.P.prixGaz) + ' k€ HT' : 'chaudières, rooftops et cuisines, avec ou sans salon', K.corail, 'gaz'] : ['—', 'MWh de gaz depuis le 1er janvier', 'relevés du site indisponibles', K.corail, 'gaz'],
        [D.pv && isN(D.pv.inj) ? nf(D.pv.inj) : '—', 'MWh solaires injectés sur le réseau', D.pv && isN(D.pv.inj) && isN(D.P.prixInjection) ? 'vendus en ' + an + ', soit environ ' + nf(D.pv.inj * D.P.prixInjection / 1000) + ' k€' : 'production vendue en ' + an, K.orange, 'inj'],
        [D.pv && isN(D.pv.auto) ? nf(D.pv.auto) : '—', 'MWh solaires consommés sur place', 'parkings et hall 4.3', K.orange, 'pv'],
        [String(D.nbSalons), 'Salons suivis', F.length + ' terminés à ce jour', K.vert, 'salon'],
        [nf(t.cvcGaz), 'MWh pour chauffer et climatiser les halls', 'électricité de la climatisation et de la ventilation + gaz', K.vert, 'cvc'],
        [nf(t.co2), 'tonnes de CO₂', 'bilan carbone des salons (énergie + déchets)', K.gris, 'co2'],
        [isN(t.conf) ? pcs(t.conf) : '—', 'des relevés de température dans la plage visée', t.nConf + ' salons avec relevés', K.vert, 'temp']];
      tuiles(s, tu, 1.35, 1.2, 4);
      encadre(s, 'À retenir', A.points.slice(0, 6), X0, 4.15, CW, 2.55, 11);
    })();

    /* --- météo --- */
    if (D.dju) (function () {
      var s = page('Le contexte : la météo de l\'année', 'la météo explique une grande partie des écarts d\'une année sur l\'autre');
      var M = D.dju.mois, lab = MOIS.map(function (m, i) { return MOISC[i]; });
      var val = function (k) { return M.map(function (m) { return isN(m[k]) ? Math.round(m[k]) : null; }); };
      s.addText('Besoin de chauffage (degrés-jours de chauffage)', { x: X0, y: 1.35, w: 7.4, h: 0.3, fontSize: 12, bold: true, color: K.fonce, fontFace: FF, margin: 0 });
      s.addChart(p.ChartType.bar, [{ name: an, labels: lab, values: val('u') }, { name: 'Moyenne ' + D.dju.refTxt, labels: lab, values: val('mu') }],
        o({ x: X0 - 0.1, y: 1.65, w: 7.5, h: 2.45, barDir: 'col', chartColors: [K.bleu, 'CBD5E1'], showLegend: true, legendPos: 'r', barGapWidthPct: 40 }));
      s.addText('Besoin de rafraîchissement (degrés-jours de climatisation)', { x: X0, y: 4.2, w: 7.4, h: 0.3, fontSize: 12, bold: true, color: K.fonce, fontFace: FF, margin: 0 });
      s.addChart(p.ChartType.bar, [{ name: an, labels: lab, values: val('d') }, { name: 'Moyenne ' + D.dju.refTxt, labels: lab, values: val('md') }],
        o({ x: X0 - 0.1, y: 4.5, w: 7.5, h: 2.25, barDir: 'col', chartColors: [K.ete, 'CBD5E1'], showLegend: true, legendPos: 'r', barGapWidthPct: 40 }));
      var L = [];
      if (A.meteo) {
        L.push({ text: 'De ' + D.dju.de + ' à ' + D.dju.a + ' ' + an + ' :', options: { bold: true, breakLine: true, paraSpaceBefore: 6 } });
        L.push('besoin de chauffage : ' + nf(D.dju.u) + ' degrés-jours, ' + pc(A.meteo.eu) + ' par rapport à la moyenne ' + D.dju.refTxt + ' ;');
        if (A.meteo.ed != null) L.push('besoin de rafraîchissement : ' + nf(D.dju.d) + ' degrés-jours, ' + pc(A.meteo.ed) + ' par rapport à la moyenne.');
        L.push({ text: A.meteoTxt, options: { bold: true, color: K.fonce, breakLine: true, paraSpaceBefore: 8 } });
      }
      encadre(s, 'Pour comprendre', [
        { text: 'Un « degré-jour » mesure le froid (ou la chaleur) d\'une journée : une journée à 8 °C dehors compte 10 degrés-jours de chauffage (18 − 8). Plus il y en a, plus il faut chauffer.', options: { breakLine: true, paraSpaceBefore: 5 } },
        { text: 'De même pour la chaleur au-dessus de ' + nf(D.P.seuilDJF) + ' °C : ce sont les degrés-jours de climatisation.', options: { breakLine: true, paraSpaceBefore: 5 } }].concat(L), 8.35, 1.35, 4.45, 5.35, 11);
    })();

    /* --- électricité du site et solaire --- */
    if (D.site) (function () {
      var s = page('L\'électricité du parc et la part du solaire', 'électricité achetée au réseau et électricité produite par nos panneaux et consommée sur place (MWh par mois)');
      var M = D.site.mois, PM = D.pv ? D.pv.mois : null, lab = MOISC;
      var ser = [{ name: 'Électricité achetée (Enedis)', labels: lab, values: M.map(function (m) { return m.ne ? Math.round(m.e) : null; }) }];
      if (PM) {
        ser.push({ name: 'Solaire des parkings', labels: lab, values: PM.map(function (m) { return Math.round(m.park); }) });
        ser.push({ name: 'Solaire du hall 4.3', labels: lab, values: PM.map(function (m) { return Math.round(m.h43); }) });
      }
      s.addChart(p.ChartType.bar, ser, o({ x: X0 - 0.1, y: 1.35, w: 7.6, h: 5.35, barDir: 'col', barGrouping: 'stacked', chartColors: [K.bleu, K.vert, K.vclair], showLegend: true, legendPos: 'b', barGapWidthPct: 45 }));
      var L = ['Électricité achetée depuis le 1er janvier : ' + nf(D.site.te) + ' MWh (jusqu\'au ' + dlong(D.site.dn) + ').'];
      if (D.pv && isN(D.pv.auto)) L.push('Solaire consommé sur place : ' + nf(D.pv.auto) + ' MWh, soit ' + nf((A.pvPart || 0) * 100, 1) + ' % de l\'électricité utilisée par le site.');
      if (D.pv && isN(D.pv.inj)) L.push('Solaire injecté sur le réseau : ' + nf(D.pv.inj) + ' MWh (production de la grande centrale, vendue).');
      var mx = M.map(function (m, i) { return { i: i, v: m.e }; }).filter(function (x) { return x.v > 0; }).sort(function (a, b) { return b.v - a.v; });
      if (mx.length > 2) L.push('Mois les plus consommateurs : ' + mx.slice(0, 2).map(function (x) { return MOISL[x.i] + ' (' + nf(x.v) + ' MWh)'; }).join(' et ') + ', qui suivent le calendrier des grands salons.');
      encadre(s, 'À retenir', L, 8.35, 1.35, 4.45, 5.35, 12);
    })();

    /* --- comparaison avec l'année de référence --- */
    if (D.site && D.site.cmpAn) (function () {
      var s = page('Électricité et gaz du parc : ' + an + ' comparé à ' + D.site.cmpAn, 'consommations du site par mois, à la même date (MWh)');
      var M = D.site.mois, lab = MOISC, nM = +D.site.dn.slice(5, 7);
      var cut_ = function (arr) { return arr.map(function (v, i) { return i < nM ? Math.round(v) : null; }); };
      s.addText('Électricité', { x: X0, y: 1.35, w: 3.7, h: 0.3, fontSize: 12, bold: true, color: K.fonce, fontFace: FF, margin: 0 });
      s.addChart(p.ChartType.bar, [{ name: an, labels: lab, values: cut_(M.map(function (m) { return m.e; })) }, { name: D.site.cmpAn, labels: lab, values: cut_(M.map(function (m) { return m.ec; })) }],
        o({ x: X0 - 0.1, y: 1.6, w: 3.95, h: 5.1, barDir: 'col', chartColors: [K.bleu, 'CBD5E1'], showLegend: true, legendPos: 'b', barGapWidthPct: 35, catAxisLabelFontSize: 8 }));
      s.addText('Gaz', { x: 4.5, y: 1.35, w: 3.7, h: 0.3, fontSize: 12, bold: true, color: K.fonce, fontFace: FF, margin: 0 });
      s.addChart(p.ChartType.bar, [{ name: an, labels: lab, values: cut_(M.map(function (m) { return m.g; })) }, { name: D.site.cmpAn, labels: lab, values: cut_(M.map(function (m) { return m.gc; })) }],
        o({ x: 4.4, y: 1.6, w: 3.95, h: 5.1, barDir: 'col', chartColors: [K.corail, 'CBD5E1'], showLegend: true, legendPos: 'b', barGapWidthPct: 35, catAxisLabelFontSize: 8 }));
      var L = [];
      if (A.site) {
        L.push({ text: 'Électricité : ' + nf(D.site.te) + ' MWh contre ' + nf(D.site.pe) + ' MWh, ' + pc(A.site.se) + '.', options: { bullet: { indent: 12 }, bold: true, color: A.site.se <= 0 ? K.moins : K.plus, breakLine: true, paraSpaceBefore: 5 } });
        if (A.site.sg != null) L.push({ text: 'Gaz : ' + nf(D.site.tg) + ' MWh contre ' + nf(D.site.pg) + ' MWh, ' + pc(A.site.sg) + '.', options: { bullet: { indent: 12 }, bold: true, color: A.site.sg <= 0 ? K.moins : K.plus, breakLine: true, paraSpaceBefore: 5 } });
      }
      if (A.meteo) L.push('La météo joue : ' + A.meteoTxt.charAt(0).toLowerCase() + A.meteoTxt.slice(1));
      L.push('Le calendrier aussi : beaucoup de salons d\'Eurexpo ont lieu tous les deux ans, c\'est pourquoi la comparaison se fait avec ' + D.site.cmpAn + '.');
      encadre(s, 'À retenir', L, 8.75, 1.35, 4.05, 5.35, 11.5);
    })();

    /* --- les salons qui consomment le plus --- */
    if (F.length) (function () {
      var s = page('Les salons qui consomment le plus', 'électricité de tout le parc et gaz pendant chaque salon (MWh), les 15 plus importants');
      var G = F.filter(function (x) { return isN(x.parcGaz) && x.parcGaz > 0; }).sort(function (a, b) { return b.parcGaz - a.parcGaz; }).slice(0, 15);
      if (G.length) s.addChart(p.ChartType.bar, [{ name: 'Électricité', labels: G.map(function (x) { return cut(x.nom, 24); }), values: G.map(function (x) { return Math.round(x.parc || 0); }) },
        { name: 'Gaz', labels: G.map(function (x) { return cut(x.nom, 24); }), values: G.map(function (x) { return Math.round(x.gazParc || 0); }) }],
        o({ x: X0 - 0.1, y: 1.3, w: 7.6, h: 5.45, barDir: 'bar', barGrouping: 'stacked', chartColors: [K.bleu, K.corail], catAxisOrientation: 'maxMin', showLegend: true, legendPos: 'b', barGapWidthPct: 45, catAxisLabelFontSize: 9 }));
      var L = [];
      if (A.topTxt) L.push(A.topTxt);
      var big = A.top[0];
      if (big) L.push(big.nom + ' arrive en tête : ' + nf(big.cvcGaz) + ' MWh pour le chauffage et la climatisation, sur ' + nf(big.surf) + ' m² et ' + big.jours + ' jours.');
      L.push('La consommation d\'un salon dépend surtout de trois choses : la surface occupée, la durée et la météo. C\'est pourquoi on compare les salons « par m² et par jour » dans les pages suivantes.');
      encadre(s, 'À retenir', L, 8.35, 1.35, 4.45, 5.35, 12);
    })();

    /* --- les salons au fil de l'année : colonnes dessinées (formes modifiables), comme sur le tableau de bord --- */
    if (F.length > 2) (function () {
      var L = F.slice().sort(function (a, b) { return a.debut < b.debut ? -1 : a.debut > b.debut ? 1 : 0; }).slice(-44), n = L.length;
      var s = page('Les salons au fil de l\'année', 'chauffage et climatisation des halls, de gauche à droite dans l\'ordre du calendrier (MWh)');
      var gx = 1.15, gw = X0 + CW - gx, y0 = 5.4, h = 3.2, pas = gw / n, r = function (v) { return Math.round(v * 1000) / 1000; };
      var mx = Math.max.apply(null, L.map(function (x) { return Math.max(x.cvcGaz, x.prev || 0); })), H = function (v) { return Math.sqrt(Math.max(0, v) / mx) * h; };
      var bl = function (x, y, w, hh, c, arr) { if (hh > 0.004) s.addShape(arr && hh > 0.1 ? 'round2SameRect' : 'rect', { x: r(x), y: r(y), w: r(w), h: r(hh), fill: { color: c }, line: { color: c, width: 0 } }); };
      var tx = function (t, x, y, w, o2) { var q = { x: r(x), y: r(y), w: r(w), h: 0.2, fontSize: 8, color: K.texte, fontFace: FF, margin: 0, align: 'center', valign: 'middle' }; Object.keys(o2 || {}).forEach(function (k) { q[k] = o2[k]; }); s.addText(t, q); };
      for (var i = 0, k = 0; i < n; k++) { // un mois sur deux grisé
        var m = L[i].debut.slice(0, 7), j = i; while (j < n && L[j].debut.slice(0, 7) === m) j++;
        if (k % 2 === 0) bl(gx + i * pas, y0 - h - 0.55, (j - i) * pas, h + 0.55, K.clair);
        tx(MOISC[+m.slice(5, 7) - 1], gx + (i + j) / 2 * pas - 0.4, y0 - h - 0.52, 0.8, { bold: true, fontSize: 9, color: K.gris }); i = j;
      }
      var der = -1; [0, 10, 50, 100, 250, 500, 1000, 2000, 4000].forEach(function (v) { // échelle resserrée : les petits salons restent lisibles
        if (v > mx || (der >= 0 && H(v) - H(der) < 0.28)) return; der = v;
        s.addShape('line', { x: gx, y: r(y0 - H(v)), w: gw, h: 0, line: { color: v ? K.ligne : K.ardoise, width: 0.75 } }); tx(nf(v), X0, y0 - H(v) - 0.1, gx - X0 - 0.08, { align: 'right', fontSize: 9, color: K.gris });
      });
      L.forEach(function (x, i) {
        var c = gx + (i + 0.5) * pas, wp = Math.min(0.42, pas * 0.8), wr = Math.min(0.25, pas * 0.48), hp = isN(x.prev) ? H(x.prev) : 0, hr = H(x.cvcGaz);
        bl(c - wp / 2, y0 - hp, wp, hp, K.prev, 1); bl(c - wr / 2, y0 - hr, wr, hr, x.ecart > 0.2 ? K.ete : K.bleu, 1);
        tx(nf(x.cvcGaz, x.cvcGaz < 10 ? 1 : 0), c - 0.3, y0 - Math.max(hp, hr) - 0.2, 0.6, { bold: true, fontSize: n > 36 ? 7 : 8 });
        // nom incliné : boîte tournée autour de son centre, dont la fin tombe sous la colonne
        var bw = 1.35, a = Math.PI / 4; tx(cut(x.nom, 19), c - bw / 2 * Math.cos(a) - bw / 2 + 0.03, y0 + 0.1 + bw / 2 * Math.sin(a) - 0.1, bw, { rotate: 315, align: 'right', fontSize: 8 });
      });
      var lx = gx; [[K.bleu, 'Réel', 0.75], [K.prev, 'Prévision', 1.05], [K.ete, 'Réel, plus de 20 % au-dessus de la prévision', 3.2]].forEach(function (l) { bl(lx, 1.29, 0.14, 0.14, l[0]); tx(l[1], lx + 0.2, 1.26, l[2], { align: 'left', fontSize: 9 }); lx += l[2] + 0.25; });
      var EC = L.filter(function (x) { return isN(x.ecart); }), sous = EC.filter(function (x) { return x.ecart <= 0; }).length;
      if (EC.length) tx(sous + ' salons sur ' + EC.length + ' sous la prévision', X0 + CW - 4, 1.24, 4, { align: 'right', bold: true, fontSize: 11, color: K.fonce, h: 0.24 });
      tx('Échelle resserrée pour que les petits salons restent lisibles : comparer les valeurs écrites au-dessus des colonnes.', X0, 6.6, CW, { align: 'left', color: K.gris, fontSize: 8 });
    })();

    /* --- réel / prévu --- */
    if (A.prev.n) (function () {
      var R = A.prev, s = page('Les salons ont-ils consommé ce qui était prévu ?', 'chauffage et climatisation des halls, comparés à notre prévision (surface, durée, météo du salon)');
      tuiles(s, [[String(R.moins.length), 'salons nettement en dessous', 'plus de 15 % sous la prévision', K.moins, 'bas'],
        [String(R.ok), 'salons proches de la prévision', 'à ± 15 %', K.vert, 'egal'],
        [String(R.plus.length), 'salons nettement au-dessus', 'plus de 15 % au-dessus', K.plus, 'haut'],
        [pc(R.e), 'sur l\'ensemble des salons', nf(R.reel) + ' MWh pour ' + nf(R.prev) + ' MWh prévus', K.fonce, 'perf']], 1.35, 1.1, 4);
      var ligne = function (x) {
        return [{ text: cut(x.nom, 26), options: { align: 'left', bold: true, color: K.fonce } }, { text: x.cat && CAT[x.cat] ? CAT[x.cat].nom : '—', options: { align: 'left', color: K.gris } },
          { text: nf(x.cvcGaz, x.cvcGaz < 100 ? 1 : 0) }, { text: nf(x.prev, x.prev < 100 ? 1 : 0) }, { text: pc(x.ecart), options: { bold: true, color: x.ecart > 0 ? K.plus : K.moins } }];
      };
      var hd = [th('Salon', 'left'), th('Type', 'left'), th('Réel MWh'), th('Prévu MWh'), th('Écart')], cw = [2.6, 1.6, 1.05, 1.05, 0.85];
      var up = R.plus.slice().sort(function (a, b) { return (b.cvcGaz - b.prev) - (a.cvcGaz - a.prev); }).slice(0, 6);
      var dn = R.moins.slice().sort(function (a, b) { return (a.cvcGaz - a.prev) - (b.cvcGaz - b.prev); }).slice(0, 6);
      s.addText('Plus que prévu', { x: X0, y: 2.75, w: 5.9, h: 0.3, fontSize: 12, bold: true, color: K.plus, fontFace: FF, margin: 0 });
      if (up.length) table(s, [hd].concat(up.map(ligne)), cw, 3.08, 9.5, 0.36, X0, 5.9); else note(s, 'Aucun salon nettement au-dessus de la prévision.', 3.1, X0, 5.9);
      s.addText('Moins que prévu', { x: 6.9, y: 2.75, w: 5.9, h: 0.3, fontSize: 12, bold: true, color: K.moins, fontFace: FF, margin: 0 });
      if (dn.length) table(s, [hd].concat(dn.map(ligne)), cw, 3.08, 9.5, 0.36, 6.9, 5.9); else note(s, 'Aucun salon nettement en dessous de la prévision.', 3.1, 6.9, 5.9);
      note(s, 'Classés par écart en MWh. La prévision est calculée à partir des salons passés : elle tient compte de la surface, du nombre de jours et de la température extérieure. Un écart en pourcentage important sur un petit salon ne représente souvent que quelques MWh.', 5.75);
    })();

    /* --- efficacité du chauffage --- */
    if (A.hiver.L.length) (function () {
      var H = A.hiver, c = H.cible, s = page('Efficacité du chauffage des salons', 'énergie de chauffage par m² et par degré de froid (kWh/m²/DJU), du plus efficace au moins efficace');
      var lab = H.L.map(function (x) { return cut(x.nom, 18); }), r = function (v) { return Math.round(v * 1000) / 1000; };
      var ser = [{ name: c ? 'Jusqu\'à l\'objectif' : 'Énergie de chauffage', labels: lab, values: H.L.map(function (x) { return r(c ? Math.min(x.perf, c) : x.perf); }) }];
      if (c) ser.push({ name: 'Au-dessus de l\'objectif', labels: lab, values: H.L.map(function (x) { return x.perf > c ? r(x.perf - c) : 0; }) });
      var opt = o({ x: X0 - 0.1, y: 1.3, w: 8.1, h: 5.45, barDir: 'col', barGrouping: 'stacked', chartColors: [K.vert, K.rouge], showLegend: true, legendPos: 'b', barGapWidthPct: 30, catAxisLabelFontSize: 8, catAxisLabelRotate: -45, valAxisLabelFormatCode: '0.00', valAxisMinVal: 0 });
      if (c) {
        s.addChart([{ type: p.ChartType.bar, data: ser, options: { barGrouping: 'stacked', chartColors: [K.vert, K.rouge], barGapWidthPct: 30 } },
          { type: p.ChartType.line, data: [{ name: 'Objectif (' + nf(c, 3) + ')', labels: lab, values: H.L.map(function () { return c; }) }], options: { chartColors: [K.fonce], lineSize: 2, lineDataSymbol: 'none', lineDash: 'dash' } }], opt);
      } else s.addChart(p.ChartType.bar, ser, opt);
      var L = ['Cet indicateur dit combien d\'énergie il a fallu pour chauffer 1 m² de hall pendant une journée, pour chaque degré de froid dehors. Il permet de comparer des salons de taille et de météo différentes : plus il est bas, mieux c\'est.'];
      if (c) L.push({ text: H.sous + ' salons chauffés sur ' + H.L.length + ' atteignent l\'objectif de ' + nf(c, 3) + '.', options: { bullet: { indent: 12 }, bold: true, color: K.fonce, breakLine: true, paraSpaceBefore: 8 } });
      if (H.L.length > 2) L.push('Les plus efficaces : ' + H.L.slice(0, 3).map(function (x) { return x.nom; }).join(', ') + '.');
      var fin = H.L.slice(-3).reverse(); if (c && fin.length && fin[0].perf > c) L.push('Les moins efficaces : ' + fin.filter(function (x) { return x.perf > c; }).map(function (x) { return x.nom + ' (' + nf(x.surf) + ' m²)'; }).join(', ') + ' : souvent des petites surfaces dans un grand hall.');
      encadre(s, 'Pour comprendre', L, 8.8, 1.35, 4.0, 5.35, 11);
    })();

    /* --- éditions précédentes --- */
    if (D.comp.length) (function () {
      var N = 9, CP = D.comp;
      for (var i = 0; i < Math.min(CP.length, N * 3); i += N) {
        var part = CP.slice(i, i + N), s = page('Comparaison avec l\'édition précédente', CP.length > N ? 'salons ' + (i + 1) + ' à ' + (i + part.length) + ' sur ' + CP.length + ', du plus gros au plus petit' : 'les mêmes salons, l\'édition d\'avant et celle de ' + an);
        var rows = [[th('Salon', 'left'), th('Édition comparée'), th('Énergie avant (MWh)'), th('Énergie ' + an + ' (MWh)'), th('Évolution brute'), th('Évolution comparable*'), th('Lecture', 'left')]].concat(part.map(function (c) {
          var lec = c.evol < -0.05 ? 'consomme moins' : c.evol > 0.05 ? 'consomme plus' : 'stable';
          return [{ text: cut(c.nom, 30), options: { align: 'left', bold: true, color: K.fonce } }, { text: c.anA }, { text: nf(c.eA, c.eA < 100 ? 1 : 0) }, { text: nf(c.eM, c.eM < 100 ? 1 : 0), options: { bold: true } },
            { text: pc(c.evolBrut), options: { color: K.gris } }, { text: pc(c.evol), options: { bold: true, color: c.evol < -0.05 ? K.moins : c.evol > 0.05 ? K.plus : K.texte } },
            { text: lec, options: { align: 'left', color: c.evol < -0.05 ? K.moins : c.evol > 0.05 ? K.plus : K.gris } }];
        }));
        table(s, rows, [2.9, 1.3, 1.5, 1.5, 1.3, 1.6, 1.6], 1.35, 10, 0.4);
        var y = 1.35 + 0.4 * rows.length + 0.15;
        if (i === 0 && A.compTxt) s.addText(A.compTxt, { x: X0, y: y, w: CW, h: 0.4, fontSize: 12, bold: true, color: K.fonce, fontFace: FF, margin: 0, valign: 'top' });
        note(s, '* Évolution comparable : consommation ramenée au m² et au jour, et en plus au degré de froid pour les salons chauffés. Elle neutralise les changements de surface, de durée et de météo d\'une édition à l\'autre. Énergie = électricité des halls + gaz.', Math.min(6.2, y + 0.5));
      }
    })();

    /* --- carbone --- */
    if (A.co2.tot > 0) (function () {
      var C = A.co2, s = page('Bilan carbone des salons', 'émissions de gaz à effet de serre liées à l\'énergie et aux déchets (tonnes de CO₂)');
      tuiles(s, [[nf(C.tot), 'tonnes de CO₂ au total', F.length + ' salons', K.gris, 'co2'], [nf(C.gaz), 'dues au gaz', pcs(C.gaz / C.tot) + ' du total', K.corail, 'gaz'],
        [nf(C.elec), 'dues à l\'électricité', pcs(C.elec / C.tot) + ' du total', K.bleu, 'elec'], [nf(C.dech), 'dues aux déchets', pcs(C.dech / C.tot) + ' du total', K.gris, 'dechets']], 1.35, 1.1, 4);
      var G = D.salons.filter(function (x) { return x.co2 && x.co2.t > 0; }).sort(function (a, b) { return b.co2.t - a.co2.t; }).slice(0, 10), lab = G.map(function (x) { return cut(x.nom, 24); });
      var q = [['Gaz', C.gaz, K.corail], ['Électricité', C.elec, K.bleu], ['Déchets', C.dech, K.ardoise]].filter(function (x) { return x[1] > 0; });
      s.addText('Répartition', { x: X0, y: 2.65, w: 2.9, h: 0.3, fontSize: 12, bold: true, color: K.fonce, fontFace: FF, margin: 0 });
      s.addChart(p.ChartType.doughnut, [{ name: 'Répartition', labels: q.map(function (x) { return x[0]; }), values: q.map(function (x) { return Math.round(x[1] * 10) / 10; }) }],
        { x: X0 - 0.05, y: 3.05, w: 2.9, h: 3.6, holeSize: 60, chartColors: q.map(function (x) { return x[2]; }), dataBorder: { pt: 2, color: 'FFFFFF' }, showLegend: true, legendPos: 'b', legendFontSize: 9, legendFontFace: FF, legendColor: K.texte, showPercent: true, showValue: false, showLabel: false, showTitle: false, dataLabelColor: 'FFFFFF', dataLabelFontSize: 10, dataLabelFontBold: true });
      s.addText('Les 10 salons qui émettent le plus', { x: 3.75, y: 2.65, w: 4.4, h: 0.3, fontSize: 12, bold: true, color: K.fonce, fontFace: FF, margin: 0 });
      s.addChart(p.ChartType.bar, [{ name: 'Gaz', labels: lab, values: G.map(function (x) { return Math.round(x.co2.gaz * 10) / 10; }) }, { name: 'Électricité', labels: lab, values: G.map(function (x) { return Math.round(x.co2.elec * 10) / 10; }) },
        { name: 'Déchets', labels: lab, values: G.map(function (x) { return Math.round(x.co2.dech * 10) / 10; }) }],
        o({ x: 3.6, y: 2.95, w: 4.65, h: 3.8, barDir: 'bar', barGrouping: 'stacked', chartColors: [K.corail, K.bleu, K.ardoise], catAxisOrientation: 'maxMin', showLegend: true, legendPos: 'b', barGapWidthPct: 40, catAxisLabelFontSize: 9 }));
      var L = [A.co2Txt];
      L.push('L\'électricité française est peu carbonée ; le gaz brûlé dans les chaudières l\'est beaucoup plus. Réduire le gaz est donc le premier levier pour notre bilan carbone.');
      if (C.dech > 0) L.push('Déchets : comptés pour les salons dont le prestataire nous a transmis le bilan.');
      encadre(s, 'À retenir', L, 8.35, 2.65, 4.45, 4.05, 11);
    })();

    /* --- températures --- */
    if (A.temp) (function () {
      var Tm = A.temp, s = page('Les températures dans les halls', 'relevés faits pendant les salons par notre prestataire (Dalkia)');
      var L = Tm.L.slice().sort(function (a, b) { return a.debut < b.debut ? -1 : 1; }).slice(0, 14);
      var lab = L.map(function (x) { return cut(x.nom, 22) + ' (' + nf(x.temp.moy, 1) + ' °C)'; }), v = function (k) { return L.map(function (x) { return Math.round((x.temp[k] || 0) * 100); }); };
      s.addText('Part des relevés en dessous, dans et au-dessus de la plage visée (%), et température moyenne du salon', { x: X0, y: 1.3, w: 7.7, h: 0.3, fontSize: 11, bold: true, color: K.fonce, fontFace: FF, margin: 0 });
      s.addChart(p.ChartType.bar, [{ name: 'En dessous', labels: lab, values: v('pf') }, { name: 'Dans la plage visée', labels: lab, values: v('pc') }, { name: 'Au-dessus', labels: lab, values: v('pch') }],
        o({ x: X0 - 0.1, y: 1.6, w: 7.9, h: 5.15, barDir: 'bar', barGrouping: 'percentStacked', chartColors: ['93C5FD', K.vert, 'F9B384'], catAxisOrientation: 'maxMin', valAxisHidden: true, valGridLine: { style: 'none' }, showLegend: true, legendPos: 'b', barGapWidthPct: 35, catAxisLabelFontSize: 9,
          showValue: true, dataLabelFormatCode: '0;;', dataLabelColor: K.noir, dataLabelFontSize: 9, dataLabelFontBold: true }));
      encadre(s, 'À retenir', [A.tempTxt, 'Plage visée : ' + nf(Tm.lo, 0) + ' à ' + nf(Tm.hi, 0) + ' °C, la température recherchée pour le public et les exposants.',
        'Chauffer un peu moins fort fait économiser de l\'énergie : l\'enjeu est de rester dans la plage, sans la dépasser.'], 8.6, 1.35, 4.2, 5.35, 11);
    })();

    /* --- conclusion --- */
    (function () {
      var s = page('Conclusion et prochaines étapes', 'ce que nous retenons de l\'année ' + an);
      s.addShape('rect', { x: X0, y: 1.35, w: CW, h: 1.35, fill: { color: K.fonce }, line: { color: K.fonce, width: 0 } });
      var sous = [A.site ? 'électricité du parc ' + pc(A.site.se) + (A.site.sg != null ? ', gaz ' + pc(A.site.sg) : '') + ' par rapport à ' + D.site.cmpAn : '',
        A.prev.n ? (A.prev.moins.length + A.prev.ok) + ' salons sur ' + A.prev.n + ' sous ou proches de la prévision' : '', A.co2.tot > 0 ? nf(A.co2.tot) + ' t de CO₂' : ''].filter(Boolean).join('  ·  ');
      s.addText([{ text: 'EN BREF', options: { fontSize: 10, color: K.vclair, bold: true, charSpacing: 1.5, breakLine: true } }, { text: A.titre, options: { fontSize: 22, bold: true, color: 'FFFFFF', breakLine: true } },
        { text: sous, options: { fontSize: 12, color: 'FFFFFF' } }], { x: X0 + 0.3, y: 1.4, w: CW - 0.6, h: 1.25, fontFace: FF, margin: 0, valign: 'middle', fit: 'shrink' });
      var bons = [];
      if (A.site && A.site.se < 0) bons.push('Consommation d\'électricité du parc en baisse par rapport à ' + D.site.cmpAn + '.');
      if (A.site && A.site.sg != null && A.site.sg < 0) bons.push('Consommation de gaz en baisse par rapport à ' + D.site.cmpAn + '.');
      if (A.prev.n) bons.push((A.prev.moins.length + A.prev.ok) + ' salons sur ' + A.prev.n + ' consomment moins que prévu ou comme prévu.');
      if (A.hiver.cible && A.hiver.L.length) bons.push(A.hiver.sous + ' salons chauffés sur ' + A.hiver.L.length + ' atteignent l\'objectif d\'efficacité.');
      if (A.comp.n) bons.push(A.comp.mieux + ' salons sur ' + A.comp.n + ' font mieux que leur édition précédente.');
      if (A.pvPart != null) bons.push('Le solaire couvre ' + nf(A.pvPart * 100, 1) + ' % de l\'électricité du site.');
      encadre(s, 'Ce qui va bien', bons.slice(0, 5), X0, 2.95, 5.6, 3.75, 11.5);
      encadre(s, 'Points d\'attention et pistes', A.pistes.slice(0, 5), 6.4, 2.95, 6.4, 3.75, 10.5, 'note');
    })();

    /* --- annexe : signature énergétique --- */
    var sig = D.sig.filter(function (x) { return x.an === an; });
    if (sig.length > 3) (function () {
      var s = page('Annexe · Signature énergétique des salons ' + an, 'chaque point est un salon : température extérieure moyenne (°C) et énergie de chauffage et de climatisation par m² et par jour (kWh)');
      // un salon = une série (un seul point, donc pas de trait) ; la courbe attendue = une série de 4 points reliés (cassures de la courbe en V)
      var r3 = function (v) { return Math.round(v * 1000) / 1000; }, xs = sig.map(function (x) { return Math.round(x.t * 10) / 10; }), cols = [], data;
      var tmin = Math.floor(Math.min.apply(null, xs.concat([0]))), tmax = Math.ceil(Math.max.apply(null, xs.concat([D.P.seuilDJF + 5])));
      var mx = D.modele ? [tmin, D.P.baseDJU, D.P.seuilDJF, tmax].filter(function (t, i, A) { return A.indexOf(t) === i; }).sort(function (a, b) { return a - b; }) : [];
      var nS = xs.length, X = xs.concat(mx);
      data = [{ name: 'T', values: X }];
      if (mx.length) { data.push({ name: 'Consommation attendue (modèle)', values: X.map(function (_, i) { return i < nS ? null : r3(D.modele(X[i])); }) }); cols.push(K.fonce); }
      sig.forEach(function (x, i) { data.push({ name: x.nom, values: X.map(function (_, j) { return j === i ? r3(x.y) : null; }) }); cols.push(x.cat === 'HIVER' ? K.bleu : x.cat === 'ETE' ? K.ete : K.mi); });
      s.addChart(p.ChartType.scatter, data, o({ x: X0 - 0.1, y: 1.35, w: 8.3, h: 5.0, lineSize: 2, lineDash: 'dash', lineDataSymbol: 'circle', lineDataSymbolSize: 9, chartColors: cols,
        showLegend: false, showValAxisTitle: true, valAxisTitle: 'kWh par m² et par jour', valAxisTitleFontSize: 9, showCatAxisTitle: true, catAxisTitle: 'Température extérieure moyenne (°C)', catAxisTitleFontSize: 9,
        valAxisLabelFormatCode: '0.0', valAxisMinVal: 0, catAxisMinVal: tmin, catAxisMaxVal: tmax }));
      var lg = [[K.bleu, 'Salons chauffés', 1.55], [K.ete, 'Salons climatisés', 1.65], [K.mi, 'Sans chauffage ni clim', 2.0]].filter(function (l, i) { return sig.some(function (x) { return x.cat === ['HIVER', 'ETE', 'MI'][i]; }); });
      var lx = X0 + 0.3;
      lg.forEach(function (l) { s.addShape('ellipse', { x: lx, y: 6.47, w: 0.13, h: 0.13, fill: { color: l[0] }, line: { color: l[0], width: 0 } }); s.addText(l[1], { x: lx + 0.18, y: 6.39, w: l[2] - 0.2, h: 0.3, fontSize: 9, color: K.texte, fontFace: FF, margin: 0, valign: 'middle' }); lx += l[2]; });
      if (mx.length) { s.addShape('line', { x: lx, y: 6.535, w: 0.4, h: 0, line: { color: K.fonce, width: 2, dashType: 'dash' } }); s.addText('Consommation attendue', { x: lx + 0.48, y: 6.39, w: 1.8, h: 0.3, fontSize: 9, color: K.texte, fontFace: FF, margin: 0, valign: 'middle' }); }
      encadre(s, 'Pour comprendre', ['Plus il fait froid dehors (à gauche), plus il faut chauffer : les salons d\'hiver montent vers la gauche.',
        'Par temps chaud (à droite), la climatisation fait remonter la consommation.',
        'Entre les deux, en mi-saison, la consommation est la plus faible : on ventile sans chauffer ni climatiser.',
        'La courbe en pointillés est la consommation attendue : un salon au-dessus a consommé plus que prévu, en dessous mieux que prévu.'], 9.1, 1.35, 3.7, 5.35, 11);
    })();

    /* --- annexe : récapitulatif --- */
    (function () {
      var L = D.salons.filter(function (x) { return x.fini; }), N = 16;
      for (var i = 0; i < L.length; i += N) {
        var part = L.slice(i, i + N), s = page('Annexe · Récapitulatif par salon', 'salons ' + (i + 1) + ' à ' + (i + part.length) + ' sur ' + L.length + ', dans l\'ordre du calendrier');
        var rows = [[th('Salon', 'left'), th('Dates', 'left'), th('Jours'), th('Surface m²'), th('Électricité parc MWh'), th('Gaz MWh'), th('Chauffage + clim MWh'), th('Prévu MWh'), th('Écart'), th('Type', 'left'), th('CO₂ t')]].concat(part.map(function (x) {
          return [{ text: cut(x.nom, 26), options: { align: 'left', bold: true, color: K.fonce } }, { text: dfr(x.debut) + ' → ' + dfr(x.fin), options: { align: 'left', color: K.gris } }, { text: nf(x.jours) }, { text: nf(x.surf) },
            { text: nf(x.parc, 1) }, { text: nf(x.gaz, 1) }, { text: nf(x.cvcGaz, 1), options: { bold: true } }, { text: isN(x.prev) ? nf(x.prev, 1) : '—', options: { color: K.gris } },
            { text: pc(x.ecart), options: { color: !isN(x.ecart) ? K.gris : x.ecart > 0.15 ? K.plus : x.ecart < -0.15 ? K.moins : K.texte } },
            { text: x.cat && CAT[x.cat] ? CAT[x.cat].nom : '—', options: { align: 'left', color: K.gris } }, { text: x.co2 ? nf(x.co2.t, 1) : '—' }];
        }));
        table(s, rows, [2.3, 1.3, 0.6, 0.95, 1.1, 0.85, 1.15, 0.95, 0.75, 1.9, 0.75], 1.3, 9, 0.31);
      }
    })();

    /* --- annexe : lexique --- */
    (function () {
      var s = page('Annexe · Lexique', 'les mots du tableau de bord');
      var Lx = [['Chauffage + clim (élec CVC + gaz)', 'Énergie utilisée pour chauffer, ventiler et climatiser les halls : électricité des centrales de traitement d\'air et des groupes froid, plus le gaz des chaudières et des rooftops.'],
        ['Électricité parc (Enedis)', 'Électricité achetée au réseau par tout le site pendant le salon (éclairage, stands, cuisines, climatisation…).'],
        ['Degré-jour de chauffage (DJU)', 'Mesure du froid d\'une journée : écart entre ' + nf(D.P.baseDJU) + ' °C et la température extérieure moyenne. Une journée à 8 °C = 10 DJU.'],
        ['Degré-jour de climatisation (DJF)', 'Mesure de la chaleur d\'une journée au-dessus de ' + nf(D.P.seuilDJF) + ' °C.'],
        ['kWh/m²/DJU', 'Énergie de chauffage pour 1 m² et pour 1 degré-jour : sert à comparer l\'efficacité du chauffage entre salons. Objectif : ' + (isN(D.P.cibleHiver) ? nf(D.P.cibleHiver, 3) : '—') + '.'],
        ['Prévision', 'Consommation attendue d\'un salon, calculée à partir des salons passés selon sa surface, sa durée et la météo.'],
        ['Mi-saison / freecooling', 'Périodes où l\'on ne chauffe ni ne climatise : on ventile avec l\'air extérieur, la consommation est la plus faible.'],
        ['Autoconsommation solaire', 'Électricité produite par nos panneaux (parkings, hall 4.3) et consommée directement sur le site.'],
        ['Injection', 'Électricité solaire envoyée sur le réseau public et vendue.'],
        ['MWh', 'Mégawattheure = 1 000 kWh. Un foyer français consomme en moyenne quelques MWh d\'électricité par an.']];
      var rows = Lx.map(function (l) { return [{ text: l[0], options: { align: 'left', bold: true, color: K.fonce } }, { text: l[1], options: { align: 'left' } }]; });
      table(s, rows, [3.2, 9], 1.35, 10.5, 0.5);
    })();
    return p;
  }

  var PICTOS = [['elec', K.bleu], ['gaz', K.corail], ['inj', K.orange], ['pv', K.orange], ['salon', K.vert], ['cvc', K.vert], ['co2', K.gris], ['temp', K.vert], ['bas', K.moins], ['egal', K.vert], ['haut', K.plus], ['perf', K.fonce], ['dechets', K.gris]].map(function (x) { return x.join('|'); });

  /* =====================================================================
   * 4. Bouton
   * ===================================================================== */
  var LIB = 'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js';
  function charger() {
    if (window.PptxGenJS) return Promise.resolve();
    return new Promise(function (ok, ko) { var s = document.createElement('script'); s.src = LIB; s.onload = ok; s.onerror = function () { ko(new Error('Export indisponible (pas de connexion internet ?)')); }; document.head.appendChild(s); });
  }
  function image(src) {
    if (!src) return Promise.resolve(null);
    var p = /^data:/.test(src) ? Promise.resolve(src) : fetch(src).then(function (r) { return r.blob(); }).then(function (b) { return new Promise(function (ok, ko) { var f = new FileReader(); f.onload = function () { ok(f.result); }; f.onerror = ko; f.readAsDataURL(b); }); });
    return p.then(function (d) { return new Promise(function (ok) { var i = new Image(); i.onload = function () { ok({ data: d, r: i.naturalHeight / i.naturalWidth }); }; i.onerror = function () { ok(null); }; i.src = d; }); }).catch(function () { return null; });
  }
  // données PV de l'année (comme la tuile du tableau de bord)
  function pvAnnee(an) {
    var E = window.EPV;
    if (E && E.an === an && !E.enc && E.data) return Promise.resolve(E.data);
    var now = new Date(), mm = String(now.getFullYear()) === an ? ('0' + (now.getMonth() + 1)).slice(-2) : '12';
    return (typeof run === 'function' ? run('pvMois', an + '-' + mm) : Promise.reject()).then(function (d) { return (d && d.annee) || []; }, function () { return []; });
  }
  function nbAlertes(B) {
    var now = auj(), n = 0;
    (B.salons || []).forEach(function (s) { var o = s.ind || {};
      if (o.lignesIncompletes && s.fige !== 'OUI') n++;
      if (o.negatifs && s.fige !== 'OUI') n++;
      if (s.fin && s.fin < now && !o.surfaceLouee) n++; });
    return n;
  }
  function exporter(btn) {
    var B = window.B; if (!B) return;
    var msg = typeof toast === 'function' ? toast : function () { };
    if (btn) btn.disabled = true;
    msg('Préparation de la présentation…');
    var FB = window.CONSO_FB, an = String(B.params.annee);
    var charte = FB && FB.lireDoc ? FB.lireDoc('ConsoServeur', 'charte').catch(function () { return {}; }) : Promise.resolve({});
    return Promise.all([charte, charger(), pvAnnee(an)]).then(function (r) {
      var ch = r[0] || {};
      return Promise.all([image(ch.logo || B.logo || (FB && FB.D && FB.D.logo) || 'icon-512.png'), image(ch.photo), pictos(PICTOS)]).then(function (im) {
        var sel = document.getElementById('siteCmp');
        var D = collecter(B, { pv: r[2], cmp: sel ? sel.value : '', djMois: typeof djMois === 'function' ? djMois : null, alertes: nbAlertes(B),
          carbone: window.M && M.bilanCarbone ? function (s) { return M.bilanCarbone(s, B.params); } : null,
          modeleT: window.M && M.modeleT ? function (t) { return M.modeleT(B.params, t); } : null });
        var A = analyser(D);
        return construire(window.PptxGenJS, D, A, { logo: im[0], photo: im[1], ic: im[2] }).writeFile({ fileName: 'Bilan energetique des salons ' + an + ' - ' + D.auj + '.pptx' });
      });
    }).then(function () { msg('Présentation téléchargée'); }).catch(function (e) { console.error(e); msg((e && e.message) || String(e), 1); })
      .then(function () { if (btn) btn.disabled = false; });
  }
  window.CONSO_PPTX = exporter;
  window.CONSO_PPTX_ = { collecter: collecter, analyser: analyser, construire: construire, pictos: function () { return pictos(PICTOS); } };
})();
