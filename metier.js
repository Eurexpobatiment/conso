/* Consommations Halls – calculs (version Firebase)
 * Reprise à l'identique des calculs du script Google (Code.gs) : lignes de comptage, agrégats CVC / FM / ECL,
 * indicateurs des salons (DJU, kWh/m²/DJU, prévision, hors talon), températures, aide à la saisie des index.
 * Les données viennent de Firebase au lieu du classeur ; les formules sont les mêmes.
 */
(function (root) {
  'use strict';
  var TZ = 'Europe/Paris';
  var SALON_KEYS = ['id', 'salon', 'debut', 'fin', 'confort', 'halls', 'surface', 'elecParc', 'pv', 'gaz',
    'djuForces', 'elecMontage', 'joursMontage', 'dateAvant', 'dateApres', 'fige', 'fElec', 'fCVC', 'fFM', 'fECL', 'notes', 'dechets', 'mode'];
  var SALON_NUM = ['surface', 'elecParc', 'pv', 'gaz', 'djuForces', 'elecMontage', 'joursMontage', 'fElec', 'fCVC', 'fFM', 'fECL'];
  var LIGNE_KEYS = ['id', 'ordre', 'tgbt', 'ligne', 'nb', 'coefs', 'total', 'usage', 'actif'];

  /* ---------- utilitaires (mêmes règles que le script) ---------- */
  function aujourdhui() {
    try { return new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
    catch (e) { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  }
  function maintenant() {
    try {
      var p = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
      return p.replace('T', ' ').slice(0, 16);
    } catch (e) { return aujourdhui(); }
  }
  function iso_(v) {
    if (v === '' || v === null || v === undefined) return '';
    if (Object.prototype.toString.call(v) === '[object Date]') {
      if (isNaN(v.getTime())) return '';
      return new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(v);
    }
    var s = String(v).trim();
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    return s;
  }
  function num_(v) {
    if (v === '' || v === null || v === undefined) return '';
    if (typeof v === 'number') return v;
    var n = parseFloat(String(v).replace(/\s/g, '').replace(',', '.'));
    return isNaN(n) ? '' : n;
  }
  function n0_(v) { var n = num_(v); return n === '' ? 0 : n; }
  function dayNum_(isoDate) { var p = isoDate.split('-'); return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000); }
  function isoFromDayNum_(n) {
    var d = new Date(n * 86400000);
    return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
  }
  function estJour(d) { return /^\d{4}-\d{2}-\d{2}$/.test(d || ''); }

  /* ---------- lecture des données Firebase (équivalent des onglets du classeur) ---------- */

  /** D = { params:{Annee:..}, halls:[{hall,surface}], lignes:[{id,ordre,tgbt,ligne,nb,coefs,total,usage,actif}],
   *        corr:{hall:[colonnes]}, salons:[{id,...}], releves:{salonId:{ligneId:{av,ap,maj}}},
   *        srv:{meteo, hist, site, parking, h43, meteoMaj, meteoCleOk, sheetUrl}, logo, temp:{rows, cols, seuilBas, seuilHaut, url} } */
  function readParams(D) {
    var p = D.params || {}, s = D.srv || {};
    return {
      annee: n0_(p.Annee) || new Date().getFullYear(),
      baseDJU: num_(p.BaseDJU) === '' ? 18 : num_(p.BaseDJU),
      seuilDJF: num_(p.SeuilDJF) === '' ? 25 : num_(p.SeuilDJF),
      coeffPrev: n0_(p.CoeffPrev),
      // catégorie des salons (hiver / été / mi-saison) : seuils en DJU et DJF par jour ;
      // le seuil hiver sert aussi de minimum de DJU / jour pour le ratio kWh/m²/DJU
      seuilHiver: num_(p.SeuilHiver) === '' ? 3 : num_(p.SeuilHiver),
      seuilEte: num_(p.SeuilEte) === '' ? 1 : num_(p.SeuilEte),
      // cibles de performance par catégorie (pointillé du graphique « Performance énergétique »)
      cibleHiver: num_(p.CibleHiver) === '' ? 0.09 : num_(p.CibleHiver),
      cibleEte: num_(p.CibleEte) === '' ? 0.15 : num_(p.CibleEte),
      cibleMi: num_(p.CibleMi) === '' ? 0.113 : num_(p.CibleMi),
      // prévision : socle (kWh/m²/jour) + chauffage (kWh/m²/DJU) + rafraîchissement (kWh/m²/DJF), calés sur les salons mesurés (AUTO) ou saisis (MANUEL)
      prevMode: String(p.PrevMode || 'AUTO').toUpperCase() === 'MANUEL' ? 'MANUEL' : 'AUTO',
      prevSocle: n0_(p.PrevSocle), prevClim: n0_(p.PrevClim),
      // gaz par compteur GRDF (VSA), MWh/jour : { 'AAAA-MM-JJ': [chaudières GI068691, bureaux-ateliers-cuisines GI068690] }
      gazCompteurs: p.GazCompteurs && typeof p.GazCompteurs === 'object' ? p.GazCompteurs : {},
      confortMin: num_(p.ConfortMin), confortMax: num_(p.ConfortMax),
      meteoStation: String(p.MeteoStation || '69029001'),
      tempSheetId: String(p.TempSheetId || '').trim(),
      meteoMaj: (function () { var a = String(s.meteoMaj || ''), b = String((D.meteoEtat && D.meteoEtat.maj) || ''); return b > a ? b : a; })(),
      meteoCleOk: !!s.meteoCleOk,
      carboneElec: num_(p.CarboneElec) === '' ? CARBONE_ELEC : num_(p.CarboneElec),
      carboneGaz: num_(p.CarboneGaz) === '' ? CARBONE_GAZ : num_(p.CarboneGaz),
      // tarifs de l'énergie (€ HT par kWh), pour les coûts des salons et le graphique en € (Réglages)
      prixElec: num_(p.PrixElec) === '' ? 0.17 : num_(p.PrixElec),
      prixGaz: num_(p.PrixGaz) === '' ? 0.111 : num_(p.PrixGaz),
      prixInjection: num_(p.PrixInjection) === '' ? 109.85 : num_(p.PrixInjection), // vente de l'électricité injectée, €/MWh
      // consignes de rafraîchissement propres à certains salons : { id du salon: °C } (Réglages, champ ConsignesFroid)
      consignesFroid: p.ConsignesFroid && typeof p.ConsignesFroid === 'object' ? p.ConsignesFroid : {},
      // productions de froid partagées : { id du salon: [id des lignes de production de froid qui l'ont alimenté] }
      froidSalons: p.FroidSalons && typeof p.FroidSalons === 'object' ? p.FroidSalons : {},
      dechetsFlux: fluxDechets_(p.DechetsFlux)
    };
  }
  /* ===== Bilan carbone (énergie + déchets) =====
   * Facteurs par défaut : ADEME, Base Carbone / Base Empreinte (modifiables dans Réglages › Bilan carbone). */
  var CARBONE_ELEC = 0.0519; // kgCO2e/kWh — électricité, mix moyen France continentale 2024
  var CARBONE_GAZ = 0.2154;  // kgCO2e/kWh PCS — gaz naturel 2022, mix moyen France continentale
  var DECHETS_DEFAUT = [
    { id: 'dib', nom: 'Tout-venant (DIB en mélange)', fe: 87, src: 'Déchets non dangereux en mélange, fin de vie moyenne (Base Carbone v23.9)' },
    { id: 'bois', nom: 'Bois', fe: 69, src: 'Bois, incinération (Base Carbone v23.9)' },
    { id: 'carton', nom: 'Carton / papier', fe: 43, src: 'Papier, fin de vie moyenne (Base Carbone v21)' },
    { id: 'moquette', nom: 'Moquette', fe: 396, src: 'Déchets textiles, incinération (Base Impacts v3.0)' },
    { id: 'metaux', nom: 'Métaux', fe: 473, src: 'Métaux, fin de vie moyenne (Base Carbone v23)' },
    { id: 'bio', nom: 'Biodéchets', fe: 140, src: 'Déchets organiques, compostage industriel (Base Carbone v23.5)' },
    { id: 'dd', nom: 'Déchets dangereux', fe: 844, src: 'Déchets dangereux, incinération (Base Carbone v23.9)' }
  ];
  function fluxDechets_(l) {
    if (!Array.isArray(l) || !l.length) return DECHETS_DEFAUT.map(function (f) { return Object.assign({}, f); });
    return l.filter(function (f) { return f && f.id && String(f.nom || '').trim(); })
      .map(function (f) { return { id: String(f.id), nom: String(f.nom).trim(), fe: n0_(f.fe), src: String(f.src || '') }; });
  }
  /** Quantités de déchets d'un salon, nettoyées : { idFlux: tonnes } */
  function dechetsPropres_(v) {
    var o = {};
    if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { var n = num_(v[k]); if (n !== '' && n > 0) o[String(k).slice(0, 40)] = n; });
    return o;
  }
  /** Bilan carbone d'un salon calculé (s.ind présent) : électricité des halls (TGBT, sinon élec parc), gaz (part du salon), déchets */
  /* Coûts de l'énergie d'un salon (€ HT) : élec parc (Enedis) et gaz, aux tarifs des Réglages.
     Gaz : part de l'évènement (gaz réparti entre évènements simultanés) et gaz total parc sur la période. */
  function coutsEnergie(s, P) {
    var n = function (v) { return typeof v === 'number' && isFinite(v) ? v : null; };
    var pe = n(P && P.prixElec), pg = n(P && P.prixGaz), e = n(s.elecParc), g = n(s.gaz), gs = n(s.gazSite !== undefined ? s.gazSite : s.gaz);
    var c = { prixElec: pe, prixGaz: pg,
      elec: e !== null && pe !== null ? e * 1000 * pe : null,
      gaz: g !== null && pg !== null ? g * 1000 * pg : null,
      gazParc: gs !== null && pg !== null ? gs * 1000 * pg : null };
    c.total = c.elec === null && c.gaz === null ? null : (c.elec || 0) + (c.gaz || 0);
    return c;
  }
  function bilanCarbone(s, P) {
    var o = s.ind || {}, B = { postes: [], dechets: [], elecSrc: '', total: 0, totalDechets: 0, tonnes: 0 };
    var elec = '', src = '';
    if (o.lignesSaisies && typeof o.elec === 'number' && o.elec > 0) { elec = o.elec; src = 'halls (TGBT)'; }
    else if (typeof s.elecParc === 'number' && s.elecParc > 0) { elec = s.elecParc; src = 'parc (Enedis)'; }
    B.elecSrc = src;
    if (elec !== '') B.postes.push({ k: 'elec', lib: 'Électricité ' + src, qte: elec, unite: 'MWh', fe: P.carboneElec, ufe: 'kgCO2e/kWh', t: elec * P.carboneElec });
    if (typeof s.gaz === 'number' && s.gaz > 0) B.postes.push({ k: 'gaz', lib: 'Gaz', qte: s.gaz, unite: 'MWh', fe: P.carboneGaz, ufe: 'kgCO2e/kWh PCS', t: s.gaz * P.carboneGaz });
    var q = dechetsPropres_(s.dechets), noms = {};
    (P.dechetsFlux || []).forEach(function (f) {
      noms[f.id] = 1;
      if (!q[f.id]) return;
      var d = { k: 'd_' + f.id, lib: f.nom, qte: q[f.id], unite: 't', fe: f.fe, ufe: 'kgCO2e/t', src: f.src, t: q[f.id] * f.fe / 1000 };
      B.dechets.push(d); B.tonnes += d.qte; B.totalDechets += d.t;
    });
    B.inconnus = Object.keys(q).filter(function (k) { return !noms[k]; });
    B.energie = B.postes.reduce(function (a, x) { return a + x.t; }, 0);
    B.total = B.energie + B.totalDechets;
    B.ok = B.postes.length > 0 || B.dechets.length > 0;
    var surf = o.surfaceLouee, j = o.jours;
    B.kgM2 = surf > 0 ? B.total * 1000 / surf : '';
    B.tJour = j > 0 ? B.total / j : '';
    B.kgDechetsM2 = surf > 0 && B.tonnes > 0 ? B.tonnes * 1000 / surf : '';
    return B;
  }
  /** Halls : nom, surface et TGBT qui alimente le hall (sert à répartir la conso d'un espace partagé entre évènements simultanés).
   *  Tant qu'aucun TGBT n'a été choisi dans les réglages, l'accueil et la place des Lumières sont reliés au TGBT « Accueil … ». */
  function tgbtParDefaut_(hall, D) {
    var n = normHall_(hall);
    if (['acceuil', 'accueil', 'pdl'].indexOf(n) < 0) return '';
    var t = (D.lignes || []).map(function (L) { return String(L.tgbt || ''); }).filter(function (x) { return /^\s*accueil/i.test(x); })[0];
    return t || '';
  }
  function readHalls(D) {
    return (D.halls || []).filter(function (h) { return h && String(h.hall || '').trim(); })
      .map(function (h) {
        var nom = String(h.hall).trim();
        return { hall: nom, surface: n0_(h.surface), tgbt: h.tgbt === undefined || h.tgbt === null ? tgbtParDefaut_(nom, D) : String(h.tgbt).trim() };
      });
  }
  /** Ligne de comptage brute (comme une ligne de l'onglet Compteurs) → tableau r[0..8] */
  function ligneRow(L) { return LIGNE_KEYS.map(function (k) { var v = L[k]; return v === undefined || v === null ? '' : v; }); }
  function parseLigne(r) {
    var nb = Math.max(1, Math.min(5, n0_(r[4]) || 1));
    var coefs = String(r[5] === '' ? '1' : r[5]).split(';').map(function (c) { var n = num_(c); return n === '' ? 1 : n; });
    while (coefs.length < nb) coefs.push(1);
    var tot = String(r[6] || '').trim().toUpperCase();
    var totMask = [];
    for (var i = 0; i < nb; i++) totMask.push(tot === 'OUI' ? 1 : 0);
    if (tot && tot !== 'OUI' && tot !== 'NON') {
      tot.split(/[,;\s]+/).forEach(function (k) { var j = parseInt(k, 10) - 1; if (j >= 0 && j < nb) totMask[j] = 1; });
    }
    return {
      id: String(r[0]), ordre: n0_(r[1]), tgbt: String(r[2]), ligne: String(r[3]), nb: nb,
      coefs: coefs.slice(0, nb), totMask: totMask, total: tot, usage: String(r[7] || '').trim().toUpperCase()
    };
  }
  /* ---------- réglages datés des lignes de comptage (changement de compteur) ----------
   * Une ligne peut garder ses anciens réglages : hist = [{ jusqua:'AAAA-MM-JJ', nb, coefs, total, usage, actif }].
   * Un salon qui commence au plus tard le jour « jusqua » est calculé avec ces anciens réglages ; les autres avec les réglages actuels. */
  var LIGNE_CFG = ['nb', 'coefs', 'total', 'usage', 'actif'];
  function histLigne_(L) {
    return (Array.isArray(L && L.hist) ? L.hist : []).filter(function (h) { return h && estJour(h.jusqua); })
      .slice().sort(function (a, b) { return a.jusqua < b.jusqua ? -1 : (a.jusqua > b.jusqua ? 1 : 0); });
  }
  /** Réglages de la ligne valables à une date (date vide = réglages actuels) */
  function ligneAu(L, date) {
    if (!estJour(date)) return L;
    var h = histLigne_(L);
    for (var i = 0; i < h.length; i++) {
      if (date <= h[i].jusqua) { var o = Object.assign({}, L); LIGNE_CFG.forEach(function (k) { if (h[i][k] !== undefined) o[k] = h[i][k]; }); return o; }
    }
    return L;
  }
  function avecHist_(D) { return (D.lignes || []).some(function (L) { return histLigne_(L).length > 0; }); }
  /** Date qui situe un salon par rapport aux changements de compteurs : son premier jour */
  function dateSalon_(s) { return estJour(s.debut) ? s.debut : (estJour(s.dateAvant) ? s.dateAvant : (estJour(s.fin) ? s.fin : '')); }
  function readLignes(D, date) {
    return (D.lignes || []).map(function (L) { return ligneRow(ligneAu(L, date)); }).filter(function (r) { return String(r[8]).toUpperCase() !== 'NON' && String(r[0]) !== ''; })
      .map(parseLigne).sort(function (a, b) { return a.ordre - b.ordre; });
  }
  function readSalons(D) {
    return (D.salons || []).map(function (raw) {
      var s = {};
      SALON_KEYS.forEach(function (k) { s[k] = raw[k] === undefined || raw[k] === null ? '' : raw[k]; });
      s.id = String(s.id);
      ['debut', 'fin', 'dateAvant', 'dateApres'].forEach(function (k) { s[k] = iso_(s[k]); });
      SALON_NUM.forEach(function (k) { s[k] = num_(s[k]); });
      s.confort = String(s.confort || '').toUpperCase();
      s.mode = modeCat_(s.mode);
      s.fige = String(s.fige || '').toUpperCase() === 'OUI' ? 'OUI' : 'NON';
      s.halls = String(s.halls || '');
      s.salon = String(s.salon);
      s.notes = String(s.notes || '');
      return s;
    });
  }
  function readReleves(D) {
    var out = [], R = D.releves || {};
    Object.keys(R).forEach(function (sid) {
      var L = R[sid] || {};
      Object.keys(L).forEach(function (lid) {
        var x = L[lid] || {}, av = x.av || [], ap = x.ap || [];
        var a5 = [0, 1, 2, 3, 4].map(function (i) { return num_(av[i]); }), b5 = [0, 1, 2, 3, 4].map(function (i) { return num_(ap[i]); });
        if (a5.concat(b5).every(function (v) { return v === ''; })) return;
        out.push({ salon: String(sid), ligne: String(lid), maj: String(x.maj || ''), av: a5, ap: b5 });
      });
    });
    return out;
  }
  function readMeteo(D) {
    // météo du script (classeur), complétée / remplacée par celle de Firebase (fonction conso-api ou saisie dans l'appli)
    var m = {}, src = Object.assign({}, (D.srv && D.srv.meteo) || {}, D.meteoFb || {});
    Object.keys(src).forEach(function (d) {
      var r = src[d], tx = num_(r.tx), tn = num_(r.tn);
      if (d && tx !== '' && tn !== '') m[d] = { tx: tx, tn: tn, src: String(r.src || '') };
    });
    return m;
  }

  /* ---------- Journée gazière ----------
   * GRDF compte le gaz de 6 h le jour J à 6 h le lendemain (date J). La relance du chauffage la nuit avant l'ouverture
   * tombe donc sur la journée gazière de la veille : pour un salon chauffé, le gaz est compté de la veille de l'ouverture
   * au jour de fermeture (dont la journée gazière va jusqu'à 6 h le lendemain). Électricité : jours du salon (Enedis, minuit à minuit).
   * Salon chauffé : mode « Chauffage » de la fiche, sinon d'après la météo des jours du salon (mêmes seuils que la catégorie). */
  function marquerGazVeille_(salons, meteo, P) {
    salons.forEach(function (s) {
      s.gazDebut = s.debut; s.chauffeGaz = true;
      if (!estJour(s.debut) || !estJour(s.fin)) return;
      var md = modeCat_(s.mode), chauffe = false;
      if (md) chauffe = md === 'HIVER';
      else {
        var n = 0, dju = 0, djf = 0, jm = 0;
        for (var d = dayNum_(s.debut); d <= dayNum_(s.fin); d++) {
          n++; var m = meteo && meteo[isoFromDayNum_(d)];
          if (m) { var t = (m.tx + m.tn) / 2; dju += Math.max(0, P.baseDJU - t); djf += Math.max(0, t - P.seuilDJF); jm++; }
        }
        if (s.djuForces !== '' && s.djuForces !== undefined && isFinite(+s.djuForces)) { dju = Math.max(0, +s.djuForces); jm = n; }
        if (jm === n && n) chauffe = dju / n >= P.seuilHiver && dju >= djf;
      }
      s.chauffeGaz = chauffe;
      if (chauffe) s.gazDebut = isoFromDayNum_(dayNum_(s.debut) - 1);
    });
    return salons;
  }
  function gazA_(s) { return dayNum_(estJour(s.gazDebut) ? s.gazDebut : s.debut); }

  /* ---------- Élec parc / gaz (Conso_Site) et PV parking : comme majElecGazParc_ du script ---------- */
  function appliquerSite(salons, D) {
    var srv = D.srv || {};
    var site = srv.site || [], jours = {};
    site.forEach(function (r) {
      if (!estJour(r.d)) return;
      if ((r.e === null || r.e === undefined) && (r.g === null || r.g === undefined)) return;
      jours[r.d] = { e: r.e == null ? 0 : r.e, g: r.g == null ? 0 : r.g };
    });
    var park = srv.parking || {};
    salons.forEach(function (s) {
      if (!estJour(s.debut) || !estJour(s.fin)) return;
      if (srv.siteOk) {
        var e = 0, g = 0, nb = 0;
        for (var d = dayNum_(s.debut); d <= dayNum_(s.fin); d++) { var j = jours[isoFromDayNum_(d)]; if (j) { e += j.e; nb++; } }
        for (var dg = gazA_(s); dg <= dayNum_(s.fin); dg++) { var jg = jours[isoFromDayNum_(dg)]; if (jg) { g += jg.g; nb++; } }   // gaz : journées gazières (veille comprise si chauffé)
        // jours relevés dans Conso_Site : valeurs recalculées ; aucun jour (ex. salons d'avant 2026) : valeurs saisies gardées
        if (nb) { s.elecParc = Math.round(e * 1000) / 1000; s.gaz = Math.round(g * 1000) / 1000; s.gazDuSite = true; }
      }
      var t = 0, n = 0;
      for (var k = dayNum_(s.debut); k <= dayNum_(s.fin); k++) { var v = park[isoFromDayNum_(k)]; if (v !== undefined && v !== null) { t += v; n++; } }
      if (n) s.pv = Math.round(t) / 1000;
    });
    return salons;
  }

  /* ---------- Gaz partagé entre évènements simultanés ----------
   * Le gaz vient du compteur GRDF du site : quand plusieurs évènements ont lieu le même jour, le gaz de ce jour est
   * réparti entre eux : gros compteur (chaufferie + rooftops du hall 7) au prorata des surfaces chauffées au gaz (halls 4.2 / 4.3
   * exclus), petit compteur (cuisines, ateliers, bureaux) au prorata de toute la surface louée ; hall 7 seul sans chauffage : aucun gaz. s.gazSite garde le gaz du site entier sur les jours de l'évènement,
   * s.gaz devient la part de l'évènement, s.simultanes liste les autres évènements présents en même temps.
   * Les valeurs de gaz saisies à la main (jours absents de Conso_Site) ne sont pas touchées. */
  function surfaceLouee_(s, hallsSurf) {
    var hs = s.halls ? s.halls.split(/\s*,\s*/).filter(String) : [];
    var t = hs.reduce(function (a, h) { return a + (hallsSurf[h] || 0); }, 0);
    return t > 0 ? t : n0_(s.surface);
  }
  /** Halls 4.2 et 4.3 : chauffés à l'électricité uniquement. Un évènement qui n'occupe que ces halls n'a pas de gaz de chauffage
   *  (seulement sa part du petit compteur : cuisines, ateliers, bureaux). */
  function sansGaz_(s) {
    var hs = s.halls ? s.halls.split(/\s*,\s*/).filter(String) : [];
    return hs.length > 0 && hs.every(function (h) { return /(^|\D)4\.[23](\D|$)/.test(h); });
  }
  /* ---------- Gaz par compteur ----------
   * Deux compteurs GRDF : GI068691 = chaudières principales (16 MW) + rooftops du hall 7 : chauffage des halls ;
   * GI068690 = chaudière des ateliers, chaudière des bureaux et salles de réunion, cuisines + ECS : hors CVC des salons.
   * Les rooftops du hall 7 sont sur le réseau de la chaufferie (GI068691).
   * Seul le gaz des chaudières est partagé entre les salons pour élec CVC + gaz et les indicateurs ;
   * le gaz total du site (les deux compteurs) reste partagé pour le total gaz, élec + gaz et le bilan carbone.
   * Jour sans le détail par compteur : gaz total pris comme gaz des chaudières (signalé). */
  function gazChaudJour_(P, d, gTot) {
    var c = (P && P.gazCompteurs || {})[d];
    if (!c) return null;
    var ch = c[0], bu = c[1];
    if (typeof ch === 'number') return ch;
    if (typeof bu === 'number' && typeof gTot === 'number') return Math.max(0, gTot - bu);
    return null;
  }
  /** Jours où les chaudières tournent sans salon (plus de 2 MWh), regroupés en périodes, sur les 400 derniers jours */
  function chaudSansSalon_(salons, P) {
    var occ = {}, G = (P && P.gazCompteurs) || {}, lim = isoFromDayNum_(dayNum_(aujourdhui()) - 400), per = [], cur = null;
    salons.forEach(function (s) {
      if (!estJour(s.debut) || !estJour(s.fin) || sansGaz_(s)) return;
      for (var d = gazA_(s); d <= dayNum_(s.fin); d++) occ[isoFromDayNum_(d)] = 1;
    });
    Object.keys(G).filter(estJour).sort().forEach(function (d) {
      var ch = G[d] && G[d][0];
      if (d < lim || occ[d] || typeof ch !== 'number' || ch <= 2) { cur = null; return; }
      if (cur && dayNum_(d) === dayNum_(cur.fin) + 1) { cur.fin = d; cur.mwh += ch; cur.jours++; }
      else { cur = { debut: d, fin: d, mwh: ch, jours: 1 }; per.push(cur); }
    });
    return per;
  }
  function infoCompteurs_(P) {
    var G = P.gazCompteurs || {}, ds = Object.keys(G).filter(estJour).sort();
    var manq = ds.filter(function (d) { return !G[d] || typeof G[d][0] !== 'number' || typeof G[d][1] !== 'number'; });
    return { n: ds.length, debut: ds[0] || '', fin: ds[ds.length - 1] || '', incomplets: manq.slice(-30) };
  }

  function medianeT_(t) {
    if (!t.length) return 0;
    t = t.slice().sort(function (a, b) { return a - b; });
    var n = t.length; return n % 2 ? t[(n - 1) / 2] : (t[n / 2 - 1] + t[n / 2]) / 2;
  }
  function hall7_(s) { return /(^|[^\d.])7\s*[AB]?(\s|,|$)/i.test(String(s.halls || '')); }
  function hall7Seul_(s) {
    var hs = String(s.halls || '').split(/\s*,\s*/).filter(String);
    return hs.length > 0 && hs.every(function (h) { return /galerie\s*7/i.test(h) || /(^|[^\d.])7\s*[AB]?$/i.test(h.trim()); });
  }
  /** Surfaces chauffées au gaz d'un évènement : halls chauffés par la chaufferie (ch) et hall 7 chauffé par ses rooftops (h7).
   *  Halls 4.2 et 4.3 exclus (chauffage électrique). Halls inconnus : surface louée comptée côté chaufferie. */
  function surfGaz_(s, hallsSurf) {
    var hs = s.halls ? s.halls.split(/\s*,\s*/).filter(String) : [], ch = 0, h7 = 0, connus = 0;
    hs.forEach(function (h) {
      var a = hallsSurf[h] || 0; if (a > 0) connus++;
      if (/(^|\D)4\.[23](\D|$)/.test(h)) return;
      if (/galerie\s*7/i.test(h) || /(^|[^\d.])7\s*[AB]?$/i.test(h.trim())) h7 += a; else ch += a;
    });
    if (!connus) ch = surfaceLouee_(s, hallsSurf);
    return { ch: ch, h7: h7 };
  }
  /** Gaz mesuré par les compteurs gaz du salon (lignes d'usage GAZ, relevés avant / après complets), en MWh */
  function gazMesure_(D, salons, lignes, releves) {
    var g = groupReleves_(releves), date = avecHist_(D), cache = {};
    salons.forEach(function (s) {
      var lg = date ? (cache[dateSalon_(s)] = cache[dateSalon_(s)] || readLignes(D, dateSalon_(s))) : lignes, tot = 0, n = 0, ok = true;
      lg.forEach(function (L) {
        if (L.usage !== 'GAZ') return;
        var c = consoLigne_(L, (g[s.id] || {})[L.id]);
        if (c.vide) return;
        n++; if (!c.complet) ok = false; tot += c.total;
      });
      s.gazMesure = n && ok ? Math.max(0, tot) : '';
      // compteur gaz de la chaufferie (GTC) relevé avant / après : gaz des chaudières, hors rooftops du hall 7
      var tc = 0, nc = 0, okc = true;
      lg.forEach(function (L) {
        if (L.usage !== 'GAZCH') return;
        var c = consoLigne_(L, (g[s.id] || {})[L.id]);
        if (c.vide) return;
        nc++; if (!c.complet) okc = false; tc += c.total;
      });
      s.gazChaufMesure = nc && okc ? Math.max(0, tc) : '';
    });
  }
  function partagerGaz(salons, halls, D, P) {
    var srv = D.srv || {}, gJour = {}, hallsSurf = {};
    (halls || []).forEach(function (h) { hallsSurf[h.hall] = h.surface; });
    (srv.site || []).forEach(function (r) { if (estJour(r.d) && r.g !== null && r.g !== undefined) gJour[r.d] = r.g; });
    var L = salons.filter(function (s) { return estJour(s.debut) && estJour(s.fin); })
      .map(function (s) { return { s: s, a: gazA_(s), b: dayNum_(s.fin), surf: surfaceLouee_(s, hallsSurf), sansGaz: sansGaz_(s), h7: hall7_(s), nc: s.chauffeGaz === false }; });
    // salon non chauffé (mode freecooling / sans prestation ou rafraîchissement, sinon d'après la météo) : aucune part du gros
    // compteur (chaudières + rooftops du hall 7), seulement sa part du petit compteur (cuisines, ateliers, bureaux).
    // Hall 7 seul et non chauffé (nc7) : aucun gaz du tout, le gaz n'y sert qu'au chauffage ; la part des autres évènements ne change pas,
    // le reste n'est affecté à aucun évènement (il reste dans le gaz total du parc)
    L.forEach(function (x) { if (x.nc) x.sansGaz = true; x.nc7 = x.nc && hall7Seul_(x.s); x.sansGazHalls = sansGaz_(x.s); });
    // salons du hall 7 seul avec le compteur gaz du hall relevé : gaz de chauffage mesuré, réparti sur ses jours ;
    // ce gaz est retiré du gaz des chaudières partagé entre les autres salons
    var mesJour = {};
    L.forEach(function (x) {
      x.mes = !x.sansGaz && typeof x.s.gazMesure === 'number' && hall7Seul_(x.s);
      if (x.mes) for (var d = x.a; d <= x.b; d++) mesJour[d] = (mesJour[d] || 0) + x.s.gazMesure / (x.b - x.a + 1);
      x.sg = surfGaz_(x.s, hallsSurf);
    });
    // compteur de la chaufferie relevé à la GTC (avant / après) : part de la chaufferie dans le gros compteur GRDF
    // (chaudières + rooftops du hall 7) sur la période de relevé ; le reste = rooftops du hall 7
    var rCh = {};
    L.forEach(function (x) {
      var m = x.s.gazChaufMesure;
      if (typeof m !== 'number') return;
      var a0 = estJour(x.s.dateAvant) ? dayNum_(x.s.dateAvant) : x.a, b0 = estJour(x.s.dateApres) ? dayNum_(x.s.dateApres) : x.b;
      if (b0 < a0 || b0 - a0 > 60) { a0 = x.a; b0 = x.b; }
      var big = 0, n = 0;
      for (var d = a0; d <= b0; d++) { var j = isoFromDayNum_(d), c = gazChaudJour_(P, j, gJour[j]); if (typeof c === 'number') { big += c; n++; } }
      if (!n || !(big > 0)) return;
      var r = Math.max(0, Math.min(1, m / big));
      x.s.gazChaufRatio = r;
      for (var k = a0; k <= b0; k++) { var o = rCh[k] || (rCh[k] = { t: 0, n: 0 }); o.t += r; o.n++; }
    });
    L.forEach(function (x) {
      var s = x.s;
      s.gazSite = s.gaz; s.gazPart = ''; s.gazMesureUtilise = !!x.mes; s.simultanes = []; s.gazJours = {}; s.sansGaz = x.sansGaz; s.gazNonChauffe = x.nc7;
      s.gazExces = ''; s.gazChaudSite = ''; s.gazExcesJours = {}; s.gazSansDetail = 0; s.gazRooftopsSite = ''; s.gazChaufUtilise = false;
      var autres = L.filter(function (y) { return y !== x && y.a <= x.b && y.b >= x.a; });
      s.simultanes = autres.map(function (y) {
        return { id: y.s.id, salon: y.s.salon, debut: y.s.debut, fin: y.s.fin, surface: y.surf, sansGaz: y.sansGaz, jours: Math.min(x.b, y.b) - Math.max(x.a, y.a) + 1 };
      }).sort(function (p, q) { return p.debut < q.debut ? -1 : p.debut > q.debut ? 1 : 0; });
      // Gaz total de l'évènement = part du gros compteur (chaufferie + rooftops du hall 7), au prorata des surfaces chauffées
      // au gaz (m² des halls 4.2 / 4.3 exclus : chauffage électrique) + part du petit compteur (cuisines, ateliers, bureaux),
      // au prorata de toute la surface louée (halls 4.2 / 4.3 compris, y compris pour un évènement qui n'occupe que ces halls).
      if (x.sansGaz) { s.gaz = 0; s.gazExces = 0; }
      if (!s.gazDuSite || !(x.surf > 0)) return;
      var petit = 0, petitJ = {}, exJ = {}, exces = 0, chSite = 0, roofSite = 0, avecGtc = 0;
      for (var d = x.a; d <= x.b; d++) {
        var j = isoFromDayNum_(d), g = gJour[j];
        if (g === undefined) continue;
        // tot : toute la surface louée des évènements présents ; totCh : surfaces chauffées au gaz (halls 4.2 / 4.3 exclus)
        var sgx = x.sansGaz ? 0 : x.sg.ch + x.sg.h7, tot = x.surf, totCh = sgx;
        autres.forEach(function (y) { if (y.a <= d && y.b >= d) { tot += y.surf; if (!y.sansGaz && !y.mes) totCh += y.sg.ch + y.sg.h7; } });
        var ch = gazChaudJour_(P, j, g), detail = ch !== null;
        if (ch === null) { ch = g; s.gazSansDetail++; }
        var pj = Math.max(0, g - ch) * x.surf / tot, ex0 = exces;
        petit += pj; petitJ[j] = pj;
        chSite += ch;
        s.gazExcesJours[j] = ch * x.surf / tot;
        if (x.sansGaz) continue;
        if (!x.mes) {
          var rc = rCh[d];
          if (rc && detail) {
            // chaufferie relevée : gaz de la chaufferie partagé entre les halls chauffés par la chaufferie,
            // rooftops (gros compteur − chaufferie) partagés entre les évènements du hall 7 (hors hall 7 mesuré au 92bis)
            var r = rc.t / rc.n, chf = ch * r, roof = Math.max(0, ch * (1 - r) - (mesJour[d] || 0));
            var sCh = x.sg.ch, sH7 = x.sg.h7;
            autres.forEach(function (y) { if (!y.sansGaz && y.a <= d && y.b >= d) { sCh += y.sg.ch; if (!y.mes) sH7 += y.sg.h7; } });
            exces += (sCh > 0 ? chf * x.sg.ch / sCh : 0) + (sH7 > 0 ? roof * x.sg.h7 / sH7 : 0);
            roofSite += ch * (1 - r); avecGtc++;
          } else if (totCh > 0) exces += Math.max(0, ch - (mesJour[d] || 0)) * sgx / totCh;
        }
        exJ[j] = exces - ex0;
      }
      s.gazChaudSite = Math.round(chSite * 1000) / 1000;   // gaz des chaudières sur les jours du salon (site entier)
      s.gazRooftopsSite = avecGtc ? Math.round(roofSite * 1000) / 1000 : '';   // rooftops du hall 7 sur les jours du salon (site entier)
      s.gazChaufUtilise = avecGtc > 0;
      if (x.mes) {
        exces = s.gazMesure;
        Object.keys(petitJ).forEach(function (j) { exJ[j] = s.gazMesure / (x.b - x.a + 1); });
      }
      s.gazExces = x.sansGaz ? 0 : Math.round(exces * 1000) / 1000;   // part du salon dans le gaz des chaudières (ou gaz mesuré du hall 7)
      s.gazPetit = Math.round(petit * 1000) / 1000;                   // part du salon dans le petit compteur (cuisines, ateliers, bureaux)
      if (x.nc7) {   // hall 7 sans chauffage : aucun gaz affecté à l'évènement
        s.gaz = 0; s.gazPetit = 0; s.gazPart = 0;
        Object.keys(petitJ).forEach(function (j) { s.gazJours[j] = 0; });
        return;
      }
      // évènement seul sur ses jours (hors halls 4.2 / 4.3 seuls) : tout le gaz du site lui reste affecté, comme avant
      if (!autres.length && !x.sansGaz) return;
      var gazEv = (x.sansGaz ? 0 : exces) + petit;
      Object.keys(petitJ).forEach(function (j) { s.gazJours[j] = petitJ[j] + (x.sansGaz ? 0 : exJ[j] || 0); });
      s.gaz = Math.round(gazEv * 1000) / 1000;
      s.gazPart = s.gazSite > 0 ? gazEv / s.gazSite : '';
    });
    return salons;
  }

  /* ---------- Espaces partagés entre évènements simultanés ----------
   * Un hall coché par deux évènements qui ont lieu en même temps (ex. l'accueil) est un espace partagé. La conso du TGBT qui
   * l'alimente (réglage du hall) est répartie entre ces évènements au prorata de leurs jours : sur la période couverte par
   * le groupe, chaque jour commun est partagé à parts égales, chaque jour où l'évènement est seul lui revient ; sa surface aussi.
   * Les index de ce TGBT peuvent n'être saisis que sur un des évènements : la mesure retenue est la plus grande des mesures
   * saisies dans le groupe (période la plus longue), puis chaque évènement en prend sa part.
   * s.espaces = [{ tgbt, halls:[halls partagés alimentés], ratio, avec:[{id, salon, surface, date}] }] */
  function partagerEspaces(salons, halls) {
    var hallsSurf = {}, tgbtHall = {};
    (halls || []).forEach(function (h) { hallsSurf[h.hall] = h.surface; if (h.tgbt) tgbtHall[h.hall] = h.tgbt; });
    var L = salons.filter(function (s) { return estJour(s.debut) && estJour(s.fin); }).map(function (s) {
      return { s: s, a: dayNum_(s.debut), b: dayNum_(s.fin), surf: surfaceLouee_(s, hallsSurf), hs: s.halls ? s.halls.split(/\s*,\s*/).filter(String) : [] };
    });
    salons.forEach(function (s) { s.espaces = []; });
    L.forEach(function (x) {
      if (!(x.surf > 0) || !x.hs.length) return;
      var parT = {};
      L.forEach(function (y) {
        if (y === x || !(y.a <= x.b && y.b >= x.a) || !(y.surf > 0)) return;
        x.hs.forEach(function (h) {
          var t = tgbtHall[h];
          if (!t || y.hs.indexOf(h) < 0) return;
          var e = parT[t] = parT[t] || { tgbt: t, halls: [], avec: [] };
          if (e.halls.indexOf(h) < 0) e.halls.push(h);
          if (!e.avec.some(function (z) { return z.id === y.s.id; })) e.avec.push({ id: y.s.id, salon: y.s.salon, surface: y.surf, date: dateSalon_(y.s), debut: y.s.debut, fin: y.s.fin });
        });
      });
      x.s.espaces = Object.keys(parT).map(function (t) {
        var e = parT[t];
        // répartition jour par jour sur la période couverte par les évènements qui partagent l'espace : un jour où
        // plusieurs évènements sont présents est partagé à parts égales, un jour où l'évènement est seul lui revient en entier
        var G = [{ a: x.a, b: x.b }].concat(e.avec.map(function (z) { return { a: dayNum_(z.debut), b: dayNum_(z.fin) }; }));
        var d0 = Math.min.apply(null, G.map(function (g) { return g.a; })), d1 = Math.max.apply(null, G.map(function (g) { return g.b; }));
        var part = 0, nbJ = 0, communs = 0;
        for (var d = d0; d <= d1; d++) {
          var n = G.filter(function (g) { return g.a <= d && g.b >= d; }).length;
          if (!n) continue;
          nbJ++;
          if (x.a <= d && x.b >= d) { part += 1 / n; if (n > 1) communs++; }
        }
        e.ratio = nbJ ? part / nbJ : 1 / (1 + e.avec.length);
        e.jours = { evt: x.b - x.a + 1, communs: communs, periode: nbJ };
        return e;
      });
    });
    return salons;
  }

  /* ---------- Températures (relevés Dalkia dans Firebase) ---------- */
  function normHall_(h) { return String(h || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9.]/g, ''); }
  function defaultCorr_(hallNames, tempCols) {
    var special = {
      acceuil: ['Accueil / Salles Mezzanine'], accueil: ['Accueil / Salles Mezzanine'], pdl: ['Place des Lumières'],
      'hall4.2a': ['Hall 4.2 Nord'], 'hall4.2b': ['Hall 4.2 Sud'], 'hall4.2c': ['Hall 4.2 Sud'],
      'hall7a': ['Hall 7 Nord'], 'hall7b': ['Hall 7 Sud']
    };
    var res = {};
    hallNames.forEach(function (h) {
      var n = normHall_(h), out = [];
      if (special[n]) out = special[n].filter(function (c) { return tempCols.indexOf(c) >= 0; });
      if (!out.length) {
        tempCols.forEach(function (c) {
          var tok = String(c).split(/\s+/), acc = '';
          for (var k = 0; k < tok.length; k++) {
            acc += normHall_(tok[k]);
            if (acc === n) { out.push(c); break; }
            if (acc.length > n.length) break;
          }
        });
      }
      res[h] = out;
    });
    return res;
  }
  /** Correspondance enregistrée ; les halls sans colonne reçoivent la proposition par défaut ; un hall jamais enregistré aussi. */
  function readCorr(D, halls, tempCols) {
    var src = D.corr || {}, corr = {}, vides = [];
    halls.forEach(function (h) {
      var c = src[h.hall];
      corr[h.hall] = Array.isArray(c) ? c.filter(String) : [];
      if (!corr[h.hall].length) vides.push(h.hall);
    });
    if (vides.length) {
      var def = defaultCorr_(vides, tempCols);
      vides.forEach(function (h) { if (def[h] && def[h].length) corr[h] = def[h]; });
    }
    return corr;
  }
  function readTemp(D, halls) {
    var t = D.temp;
    if (!t) return { err: 'Relevés de température pas encore chargés.' };
    if (t.err) return { err: t.err };
    return { rows: t.rows, cols: t.cols, seuilBas: t.seuilBas, seuilHaut: t.seuilHaut, corr: readCorr(D, halls, t.cols), url: t.url };
  }
  function tempSalon_(s, T, P) {
    if (!T || T.err || !s.debut || !s.fin) return null;
    var hs = s.halls ? s.halls.split(/\s*,\s*/).filter(String) : [];
    if (!hs.length) return { nRel: 0, sansHalls: true };
    var lo = num_(P.confortMin !== undefined && P.confortMin !== '' ? P.confortMin : T.seuilBas);
    var hi = num_(P.confortMax !== undefined && P.confortMax !== '' ? P.confortMax : T.seuilHaut);
    var parHall = {}, parJour = {}, all = [], nRel = 0, nonRelies = [];
    hs.forEach(function (h) { if (!(T.corr[h] && T.corr[h].length)) nonRelies.push(h); });
    T.rows.forEach(function (r) {
      if (r.day < s.debut || r.day > s.fin) return;
      var used = false, vus = {};
      hs.forEach(function (h) {
        (T.corr[h] || []).forEach(function (c) {
          var x = r.vals[c]; if (x === undefined) return;
          used = true;
          var dejaVu = vus[c]; vus[c] = 1;
          var ph = parHall[h] = parHall[h] || { n: 0, sum: 0, min: Infinity, max: -Infinity, ok: 0 };
          ph.n++; ph.sum += x; ph.min = Math.min(ph.min, x); ph.max = Math.max(ph.max, x);
          if (lo !== '' && hi !== '' && x >= lo && x <= hi) ph.ok++;
          if (dejaVu) return;
          all.push(x);
          var pj = parJour[r.day] = parJour[r.day] || { n: 0, sum: 0, min: Infinity, max: -Infinity };
          pj.n++; pj.sum += x; pj.min = Math.min(pj.min, x); pj.max = Math.max(pj.max, x);
        });
      });
      if (used) nRel++;
    });
    var o = { nRel: nRel, nVal: all.length, seuilBas: lo, seuilHaut: hi, nonRelies: nonRelies };
    if (!all.length) return o;
    var sum = 0, froid = 0, chaud = 0, ok = 0;
    all.forEach(function (x) { sum += x; if (lo !== '' && x < lo) froid++; else if (hi !== '' && x > hi) chaud++; else ok++; });
    o.moy = sum / all.length; o.min = Math.min.apply(null, all); o.max = Math.max.apply(null, all);
    if (lo !== '' && hi !== '') { o.pctConfort = ok / all.length; o.pctFroid = froid / all.length; o.pctChaud = chaud / all.length; }
    o.halls = hs.filter(function (h) { return parHall[h]; }).map(function (h) {
      var x = parHall[h]; return { hall: h, n: x.n, moy: x.sum / x.n, min: x.min, max: x.max, pctConfort: (lo !== '' && hi !== '') ? x.ok / x.n : '' };
    });
    o.jours = Object.keys(parJour).sort().map(function (d) { var x = parJour[d]; return { date: d, moy: x.sum / x.n, min: x.min, max: x.max, n: x.n }; });
    return o;
  }

  /* ---------- calculs ---------- */
  function consoLigne_(L, rel) {
    var parCpt = [], total = 0, totalHall = 0, complet = true, vide = true;
    for (var i = 0; i < L.nb; i++) {
      var a = rel ? rel.ap[i] : '', b = rel ? rel.av[i] : '';
      if (a !== '' || b !== '') vide = false;
      if ((a === '') !== (b === '')) complet = false;
      var c = (a !== '' && b !== '') ? (a - b) * L.coefs[i] : 0;
      parCpt.push(c); total += c;
      if (L.totMask[i]) totalHall += c;
    }
    return { parCpt: parCpt, total: total, totalHall: totalHall, complet: complet, vide: vide };
  }
  /** Conso d'une ligne d'un TGBT partagé : plus grande mesure complète du groupe (cet évènement + ceux qui partagent), × part de l'évènement */
  function consoPartagee_(L, rel, E, relBySalon, lignesDe) {
    var best = null, src = null, cands = [{ id: '', c: consoLigne_(L, rel) }];
    E.avec.forEach(function (z) {
      var Lz = (lignesDe(z.date) || []).filter(function (x) { return x.id === L.id; })[0];
      if (Lz) cands.push({ id: z.id, salon: z.salon, c: consoLigne_(Lz, (relBySalon[z.id] || {})[L.id]) });
    });
    cands.forEach(function (k) {
      if (k.c.vide || !k.c.complet) return;
      if (!best || Math.abs(k.c.total) > Math.abs(best.total)) { best = k.c; src = k; }
    });
    if (!best) return { c: cands[0].c, src: null };
    var f = E.ratio;
    return {
      c: { parCpt: best.parCpt.map(function (v) { return v * f; }), total: best.total * f, totalHall: best.totalHall * f, complet: true, vide: false, mesure: best.totalHall },
      src: src
    };
  }
  /* ---------- Productions de froid partagées (groupes froid des TGBT 213, 516, 6.3 Sud) ----------
   * Une production de froid alimente plusieurs halls : sa conso, mesurée sur un évènement (index saisis), est répartie
   * jour par jour entre les évènements présents ce jour-là qui l'ont utilisée (case cochée dans leur fiche),
   * au prorata de leur surface louée (donc au m² et au jour). Un jour sans évènement coché reste à l'évènement mesuré. */
  var PROD_FROID = [{ id: 'L029', nom: 'TGBT 213' }, { id: 'L087', nom: 'TGBT 516' }, { id: 'L115', nom: 'TGBT 6.3 Sud' }];
  function partagerFroid_(salons, relBySalon, lignesDe, date, P, hallsSurf) {
    var res = {}, sel = P.froidSalons || {};
    var L = salons.filter(function (s) { return estJour(s.debut) && estJour(s.fin); }).map(function (s) {
      return { s: s, a: dayNum_(s.debut), b: dayNum_(s.fin), surf: surfaceLouee_(s, hallsSurf), lg: lignesDe(date ? dateSalon_(s) : '') };
    });
    PROD_FROID.forEach(function (PF) {
      var users = L.filter(function (x) { return (sel[x.s.id] || []).indexOf(PF.id) >= 0 && x.surf > 0; });
      if (!users.length) return;
      // mesures complètes de cette ligne, sur les évènements qui croisent un utilisateur
      var mes = [];
      L.forEach(function (x) {
        if (!users.some(function (u) { return u.a <= x.b && u.b >= x.a; })) return;
        var Lz = (x.lg || []).filter(function (l) { return l.id === PF.id; })[0]; if (!Lz) return;
        var c = consoLigne_(Lz, (relBySalon[x.s.id] || {})[PF.id]);
        if (c.vide || !c.complet) return;
        mes.push({ x: x, c: c, n: x.b - x.a + 1 });
      });
      if (!mes.length) return;
      var part = {}, base = {};
      var add = function (id, v, m) { part[id] = (part[id] || 0) + v; if (!base[id] || m.n > base[id].n) base[id] = m; };
      var d0 = Math.min.apply(null, mes.map(function (m) { return m.x.a; })), d1 = Math.max.apply(null, mes.map(function (m) { return m.x.b; }));
      for (var d = d0; d <= d1; d++) {
        // mesure de ce jour : celle qui couvre la plus longue période
        var m = mes.filter(function (k) { return k.x.a <= d && k.x.b >= d; }).sort(function (p, q) { return q.n - p.n; })[0];
        if (!m) continue;
        var jour = m.c.total / m.n;
        var pres = users.filter(function (u) { return u.a <= d && u.b >= d; });
        if (!pres.length) { add(m.x.s.id, jour, m); continue; }
        var tot = pres.reduce(function (t, u) { return t + u.surf; }, 0);
        pres.forEach(function (u) { add(u.s.id, jour * u.surf / tot, m); });
      }
      var mesure = mes.reduce(function (t, m) { return t + m.c.total; }, 0);
      var noms = users.map(function (u) { return u.s.salon; });
      // les évènements mesurés sans part gardent une ligne à 0 (leur conso est partie chez les autres)
      mes.forEach(function (m) { if (!(m.x.s.id in part)) { part[m.x.s.id] = 0; base[m.x.s.id] = m; } });
      Object.keys(part).forEach(function (id) {
        var m = base[id], k = m.c.total ? part[id] / m.c.total : 0;
        var propre = mes.filter(function (z) { return z.x.s.id === id; }).reduce(function (t, z) { return t + z.c.total; }, 0);
        (res[id] = res[id] || {})[PF.id] = {
          nom: PF.nom, part: part[id], mesure: mesure, ratio: mesure ? part[id] / mesure : 0, avec: noms,
          propre: propre, ecart: part[id] - propre,   // < 0 : froid cédé aux autres évènements ; > 0 : froid reçu
          sources: mes.map(function (z) { return z.x.s.salon; }),
          c: { parCpt: m.c.parCpt.map(function (v) { return v * k; }), total: part[id], totalHall: m.c.totalHall * k, complet: true, vide: false }
        };
      });
    });
    return res;
  }
  function agregats_(lignes, relBySalon, salonId, espaces, lignesDe, froid) {
    var rel = relBySalon[salonId] || {};
    var r = { elec: 0, cvc: 0, fm: 0, ecl: 0, pv: 0, lignesSaisies: 0, lignesIncompletes: 0, negatifs: 0, parTgbt: {}, ordreTgbt: [] };
    var parT = {}; (espaces || []).forEach(function (E) { parT[E.tgbt] = E; });
    lignes.forEach(function (L) {
      var c, E = parT[L.tgbt], P = null, F = froid && froid[L.id];
      if (F) c = F.c;
      else if (E && lignesDe) { P = consoPartagee_(L, rel[L.id], E, relBySalon, lignesDe); c = P.c; }
      else c = consoLigne_(L, rel[L.id]);
      if (c.vide) return;
      // compteur gaz (ex. 92bis du hall 7) : mesure du gaz du salon, hors électricité
      if (L.usage === 'GAZCH') { r.gazChLignes = (r.gazChLignes || 0) + 1; return; }
      if (L.usage === 'GAZ') { r.gazLignes = (r.gazLignes || 0) + 1; if (c.complet) r.gazMes = (r.gazMes || 0) + c.total; else r.gazIncomplet = true; return; }
      r.lignesSaisies++;
      if (!c.complet) r.lignesIncompletes++;
      if (c.complet && c.total < -1e-9) r.negatifs++;
      r.elec += c.totalHall;
      var k = L.tgbt || '—';
      if (!r.parTgbt[k]) { r.parTgbt[k] = { tgbt: k, elec: 0, cvc: 0, fm: 0, ecl: 0 }; r.ordreTgbt.push(k); }
      var t = r.parTgbt[k];
      if (P && P.src) {
        t.partage = t.partage || { ratio: E.ratio, mesure: 0, sources: [] };
        t.partage.mesure += c.mesure || 0;
        var nomSrc = P.src.id ? P.src.salon : '';
        if (t.partage.sources.indexOf(nomSrc) < 0) t.partage.sources.push(nomSrc);
      }
      if (F) t.froid = { nom: F.nom, part: F.part, mesure: F.mesure, ratio: F.ratio, avec: F.avec, sources: F.sources, propre: F.propre, ecart: F.ecart };
      t.elec += c.totalHall;
      if (L.usage === 'CVC') t.cvc += c.total;
      else if (L.usage === 'FM') t.fm += c.total;
      else if (L.usage === 'ECL') t.ecl += c.total;
      if (L.usage === 'CVC') r.cvc += c.total;
      else if (L.usage === 'FM') r.fm += c.total;
      else if (L.usage === 'ECL') r.ecl += c.total;
      else if (L.usage === 'PV') r.pv += c.total;
    });
    return r;
  }
  function pvH43Periode_(D, d0, d1) {
    if (!d0 || !d1) return null;
    var J = (D.srv && D.srv.h43) || {}, tot = 0, a = dayNum_(d0), b = dayNum_(d1);
    if (!(b >= a)) return null;
    for (var d = a; d <= b; d++) { var v = J[isoFromDayNum_(d)]; if (v === undefined || v === null) return null; tot += v; }
    return tot / 1000;
  }
  function djuJour_(m, P) {
    var tmoy = (m.tx + m.tn) / 2;
    var dju = P.baseDJU - tmoy, djf = tmoy - P.seuilDJF;
    dju = Math.max(0, dju); djf = Math.max(0, djf);   // DJU et DJF jamais négatifs
    return { tmoy: tmoy, dju: dju, djf: djf };
  }
  function indicateurs_(D, s, ag, P, hallsSurf, meteo, T) {
    var o = {};
    o.jours = (s.debut && s.fin) ? dayNum_(s.fin) - dayNum_(s.debut) + 1 : '';
    var hs = s.halls ? s.halls.split(/\s*,\s*/).filter(String) : [];
    // espaces partagés : seule la part de l'évènement compte dans sa surface (même part que la conso du TGBT)
    var partH = {}; (s.espaces || []).forEach(function (E) { E.halls.forEach(function (h) { partH[h] = E.ratio; }); });
    o.surfaceHalls = hs.reduce(function (t, h) { return t + (hallsSurf[h] || 0) * (partH[h] !== undefined ? partH[h] : 1); }, 0);
    o.surfacePartageeRetiree = hs.reduce(function (t, h) { return t + (partH[h] !== undefined ? (hallsSurf[h] || 0) * (1 - partH[h]) : 0); }, 0);
    o.surfaceLouee = o.surfaceHalls > 0 ? o.surfaceHalls : n0_(s.surface);
    o.calcule = { elec: ag.elec, cvc: ag.cvc, fm: ag.fm, ecl: ag.ecl };
    o.parTgbt = (ag.ordreTgbt || []).map(function (k) { var t = ag.parTgbt[k]; t.autres = t.elec - t.cvc - t.fm - t.ecl; return t; });
    if (s.fige === 'OUI') { o.elec = n0_(s.fElec); o.cvc = n0_(s.fCVC); o.fm = n0_(s.fFM); o.ecl = n0_(s.fECL); }
    else { o.elec = ag.elec; o.cvc = ag.cvc; o.fm = ag.fm; o.ecl = ag.ecl; }
    o.autres = o.elec - o.cvc - o.fm - o.ecl;
    o.pvParking = n0_(s.pv);
    var pvFs = pvH43Periode_(D, s.debut, s.fin);
    o.pvHallSrc = pvFs !== null ? 'FusionSolar' : 'TGBT';
    o.pvHall = pvFs !== null ? pvFs : (ag.pv || 0);
    o.pvSite = o.pvParking + o.pvHall;
    o.elecGaz = o.elec + n0_(s.gaz);
    o.parcGaz = n0_(s.elecParc) + n0_(s.gazSite === undefined ? s.gaz : s.gazSite);   // énergie du site : gaz entier, même s'il est partagé
    var djuC = 0, djf = 0, jm = 0, djuP = 0, djfP = 0, tSum = 0;
    // consigne de rafraîchissement propre au salon (ex. HYROX à 18 °C) : seuil de ses DJF ; vide = seuil des réglages
    var cf = num_((P.consignesFroid || {})[s.id]);
    o.seuilDJF = cf !== '' ? cf : P.seuilDJF; o.consigneFroid = cf;
    if (o.jours) {
      for (var d = dayNum_(s.debut); d <= dayNum_(s.fin); d++) {
        var m = meteo[isoFromDayNum_(d)];
        if (m) {
          var j = djuJour_(m, P), jf = Math.max(0, j.tmoy - o.seuilDJF);
          djuC += j.dju; djf += jf; jm++; tSum += j.tmoy;
          djuP += Math.max(0, P.baseDJU - j.tmoy); djfP += Math.max(0, j.tmoy - o.seuilDJF);   // pour la prévision : jamais négatifs
        }
      }
    }
    o.joursMeteo = jm;
    o.tmoyExt = jm ? tSum / jm : '';
    o.djuCalcules = djuC;
    o.djuRetenus = s.djuForces !== '' ? s.djuForces : djuC;
    o.djuJour = o.jours ? o.djuRetenus / o.jours : '';
    o.djfJour = o.jours ? djf / o.jours : '';
    o.kwhM2Jour = (o.surfaceLouee && o.jours) ? o.elecGaz * 1000 / o.surfaceLouee / o.jours : '';
    // variables de la prévision : DJU et DJF positifs par jour (DJU forcés : pris tels quels, plafonnés à 0)
    var meteoOk = o.jours && (s.djuForces !== '' || jm === o.jours);
    o.prevX = meteoOk && o.surfaceLouee ? { dju: (s.djuForces !== '' ? Math.max(0, s.djuForces) : djuP) / o.jours, djf: djfP / o.jours } : null;
    o.lignesSaisies = ag.lignesSaisies; o.lignesIncompletes = ag.lignesIncompletes; o.negatifs = ag.negatifs;
    o.temp = tempSalon_(s, T, P);
    categoriser_(s, o, P);
    finirCvcGaz_(s, o, P);
    appliquerPrev_(o, P.modele || modeleManuel_(P));
    return o;
  }
  /* ---------- gaz hors CVC : compteur bureaux / ateliers / cuisines ----------
   * - salons sans chauffage (mi-saison : freecooling ou aucune prestation ; été : rafraîchissement) : tout le gaz est hors CVC ;
   * - salons chauffés : seule la part du salon dans le gaz des chaudières (s.gazExces) compte en chauffage.
   * Le gaz reste entier dans l'énergie du site, élec + gaz et le bilan carbone ; seuls élec CVC + gaz et les ratios de performance l'excluent. */
  function sansChauffage_(o) { return o.categorie === 'MI' || o.categorie === 'ETE'; }
  function finirCvcGaz_(s, o, P) {
    var gaz = n0_(s.gaz), base = o.surfaceLouee && o.jours ? o.surfaceLouee * o.jours : 0;
    var ex = s.gazExces === '' || s.gazExces === undefined ? gaz : Math.max(0, s.gazExces);
    o.gazChaudSite = s.gazChaudSite; o.gazExces = s.gazExces; o.gazSansDetail = s.gazSansDetail; o.gazMesure = s.gazMesureUtilise ? s.gazMesure : '';
    // chaufferie relevée à la GTC : rooftops du hall 7 ≈ gros compteur GRDF (chaudières + rooftops) sur les jours du salon − chaufferie
    o.gazChaufMesure = typeof s.gazChaufMesure === 'number' ? s.gazChaufMesure : '';
    o.gazRooftops = typeof s.gazRooftopsSite === 'number' ? s.gazRooftopsSite : '';
    o.gazChaufUtilise = !!s.gazChaufUtilise;
    if (sansChauffage_(o)) { o.gazCuisine = gaz; o.gazCuisineMode = 'tout'; }
    else { o.gazCuisine = Math.max(0, gaz - ex); o.gazCuisineMode = 'talon'; }
    o.gazChauffage = o.gazCuisineMode === 'tout' ? 0 : ex;
    o.cvcGaz = o.cvc + o.gazChauffage;
    var ok = o.djuJour !== '' && o.djuJour >= P.seuilHiver;
    o.kwhM2JourCvc = base ? o.cvcGaz * 1000 / base : '';
    o.kwhM2DJU = (ok && base && o.djuJour !== 0) ? o.cvcGaz * 1000 / base / o.djuJour : 'n.s.';
    var cat = o.categorie, pf = { cat: cat, v: 'n.s.', unite: cat ? CATEGORIES[cat].unite : '', lib: cat ? CATEGORIES[cat].lib : '' };
    // salons repris d'Excel sans CVC : pas d'indicateur
    var sansCvc = s.fige === 'OUI' && s.fCVC === '';
    if (cat && base && !sansCvc) {
      if (cat === 'HIVER') { if (o.djuJour !== '' && o.djuJour >= 0.5 && o.cvcGaz > 0) pf.v = o.cvcGaz * 1000 / base / o.djuJour; }
      else if (cat === 'ETE') { if (o.cvc > 0) pf.v = o.cvc * 1000 / base; }
      else if (o.cvcGaz > 0) pf.v = o.cvcGaz * 1000 / base;
    }
    // point de la signature énergétique : T extérieure moyenne / (élec CVC + gaz de chauffage) par m² et par jour
    o.signature = base && o.tmoyExt !== '' && o.cvcGaz > 0 && !sansCvc ? { t: o.tmoyExt, y: o.cvcGaz * 1000 / base } : null;
    // gaz en mi-saison nettement au-dessus du talon cuisine : chauffage resté en marche ?
    o.gazMiSaison = cat === 'MI' && o.jours > 0 && isFinite(+s.gazExces) && s.gazExces !== '' && s.gazExces / o.jours > 2;
    o.perf = pf;
    if (o.prevision !== undefined && o.prevision !== 'n.s.') o.ecart = o.prevision > 0 ? o.cvcGaz / o.prevision - 1 : '';
  }
  /* ---------- catégorie du salon et indicateur de performance qui lui correspond ----------
   * HIVER : chauffage, (élec CVC + gaz) / m² / DJU ; ETE : rafraîchissement, élec CVC / m² / jour (la clim dépend surtout des apports internes du salon, pas des DJF) ;
   * MI : mi-saison, sans chauffage ni rafraîchissement (freecooling ou aucune prestation), (élec CVC + gaz) / m² / jour.
   * (l'ancienne catégorie SANS « sans prestation » est réunie à MI : un mode SANS enregistré est lu comme MI)
   * Automatique d'après la météo (DJU et DJF positifs par jour, seuils des réglages) ; « mode » de la fiche salon pour corriger. */
  var CATEGORIES = {
    HIVER: { k: 'HIVER', nom: 'Hiver', long: 'Hiver (chauffage)', mode: 'Chauffage', unite: 'kWh/m²/DJU', lib: '(Élec CVC + gaz) / m² / DJU', dec: 3, coul: '#2a78d6' },
    ETE: { k: 'ETE', nom: 'Été', long: 'Été (rafraîchissement)', mode: 'Rafraîchissement', unite: 'kWh/m²/jour', lib: 'Élec CVC / m² / jour', dec: 3, coul: '#eb6834' },
    MI: { k: 'MI', nom: 'Mi-saison', long: 'Mi-saison (freecooling ou sans prestation)', mode: 'Freecooling ou aucune prestation', unite: 'kWh/m²/jour', lib: '(Élec CVC + gaz) / m² / jour', dec: 3, coul: '#1baf7a' }
  };
  var ORDRE_CAT = ['HIVER', 'ETE', 'MI'];
  function modeCat_(m) { m = String(m || '').toUpperCase(); if (m === 'SANS') m = 'MI'; return CATEGORIES[m] ? m : ''; }
  function categoriser_(s, o, P) {
    var cat = '', src = '';
    var meteoOk = o.jours && (s.djuForces !== '' || o.joursMeteo === o.jours);
    var dju = o.prevX ? o.prevX.dju : '', djf = o.prevX ? o.prevX.djf : '';
    o.saison = meteoOk && dju !== '' ? (dju >= P.seuilHiver && dju >= djf ? 'HIVER' : djf >= P.seuilEte ? 'ETE' : 'MI') : '';
    if (s.mode && CATEGORIES[s.mode]) { cat = s.mode; src = 'manuel'; }
    else if (o.saison) { cat = o.saison; src = 'auto'; }
    o.categorie = cat; o.categorieSrc = src;
  }
  /** Prévision du modèle (kWh/m²/jour) pour une température extérieure moyenne donnée : courbe en V de la signature énergétique */
  function modeleT(P, t) {
    var Mo = P.modele || modeleManuel_(P);
    return (Mo.a || 0) + (Mo.b || 0) * Math.max(0, P.baseDJU - t) + (Mo.c || 0) * Math.max(0, t - P.seuilDJF);
  }
  /** Points de la signature énergétique, toutes années (salons terminés) */
  function pointsSignature_(tous) {
    var auj = aujourdhui();
    return tous.filter(function (s) { return s.ind && s.ind.signature && s.fin && s.fin < auj; }).map(function (s) {
      return { id: s.id, salon: s.salon, debut: s.debut, an: (s.debut || '').slice(0, 4), t: s.ind.signature.t, y: s.ind.signature.y, cat: s.ind.categorie, v: s.ind.perf.v,
        prev: typeof s.ind.prevision === 'number' && s.ind.surfaceLouee && s.ind.jours ? s.ind.prevision * 1000 / s.ind.surfaceLouee / s.ind.jours : '' };
    });
  }
  /* ---------- prévision : socle + chauffage + rafraîchissement ---------- */
  function modeleManuel_(P) { return { a: P.prevSocle, b: P.coeffPrev, c: P.prevClim, source: 'MANUEL' }; }
  function appliquerPrev_(o, Mo) {
    o.prevDetail = null;
    if (!o.prevX || !(Mo.a || Mo.b || Mo.c)) { o.prevision = 'n.s.'; o.ecart = ''; return; }
    var k = o.surfaceLouee * o.jours / 1000;
    o.prevDetail = { socle: Mo.a * k, chauffage: Mo.b * o.prevX.dju * k, clim: Mo.c * o.prevX.djf * k };
    o.prevision = o.prevDetail.socle + o.prevDetail.chauffage + o.prevDetail.clim;
    o.ecart = o.prevision > 0 ? o.cvcGaz / o.prevision - 1 : '';
  }
  /** Moindres carrés pondérés sur les colonnes retenues (a, b, c ≥ 0 : on garde la meilleure combinaison sans coefficient négatif). */
  function ajuster_(pts, avecClim) {
    var cols = [[0], [1], [0, 1]];
    if (avecClim) cols = cols.concat([[2], [0, 2], [1, 2], [0, 1, 2]]);
    var X = function (p) { return [1, p.x1, p.x2]; }, best = null;
    cols.forEach(function (cs) {
      var k = cs.length, A = [], y = [];
      for (var i = 0; i < k; i++) { A.push([]); for (var j = 0; j < k; j++) A[i].push(0); y.push(0); }
      pts.forEach(function (p) { var x = X(p), w = p.w || 1; for (var i = 0; i < k; i++) { y[i] += w * x[cs[i]] * p.y; for (var j = 0; j < k; j++) A[i][j] += w * x[cs[i]] * x[cs[j]]; } });
      // Gauss
      for (var c = 0; c < k; c++) {
        var piv = c; for (var r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
        if (Math.abs(A[piv][c]) < 1e-12) return;
        var t = A[c]; A[c] = A[piv]; A[piv] = t; t = y[c]; y[c] = y[piv]; y[piv] = t;
        for (var r2 = 0; r2 < k; r2++) if (r2 !== c) { var f = A[r2][c] / A[c][c]; for (var j2 = c; j2 < k; j2++) A[r2][j2] -= f * A[c][j2]; y[r2] -= f * y[c]; }
      }
      var co = [0, 0, 0];
      for (var i2 = 0; i2 < k; i2++) { co[cs[i2]] = y[i2] / A[i2][i2]; if (co[cs[i2]] < 0) return; }
      var sse = 0; pts.forEach(function (p) { var x = X(p), e = p.y - (co[0] + co[1] * x[1] + co[2] * x[2]); sse += (p.w || 1) * e * e; });
      if (!best || sse < best.sse - 1e-12) best = { a: co[0], b: co[1], c: co[2], sse: sse, k: k };
    });
    return best;
  }
  /** Cale le modèle sur les salons terminés et complets, CVC mesuré (toutes années).
   *  Critère : somme des écarts relatifs |réel / prévision − 1| la plus faible (moindres carrés repondérés),
   *  peu sensible aux salons atypiques et qui ne laisse pas les gros salons d'hiver écraser les petits salons d'été. */
  function calerModele_(calc, P) {
    var auj = aujourdhui();
    var pts = [];
    calc.forEach(function (s) {
      var o = s.ind;
      if (!o || !o.prevX || !(o.cvc > 0) || !(o.cvcGaz > 0) || o.lignesIncompletes || !s.fin || s.fin >= auj) return;
      if (s.fige !== 'OUI' && !o.lignesSaisies) return;
      pts.push({ salon: s.salon, y: o.cvcGaz * 1000 / o.surfaceLouee / o.jours, x1: o.prevX.dju, x2: o.prevX.djf });
    });
    var res = { source: 'AUTO', n: pts.length, ok: false };
    if (pts.length < 6) return res;
    var nClim = pts.filter(function (p) { return p.x2 > 0.05; }).length, avecClim = nClim >= 3;
    var f = ajuster_(pts, avecClim), pr = function (p) { return f.a + f.b * p.x1 + f.c * p.x2; };
    if (!f) return res;
    for (var it = 0; it < 60; it++) {
      pts.forEach(function (p) { var q = Math.max(pr(p), 0.03); p.w = 1 / (q * Math.max(Math.abs(p.y - q), 0.01)); });
      var g = ajuster_(pts, avecClim);
      if (!g) break;
      var fini = Math.abs(g.a - f.a) + Math.abs(g.b - f.b) + Math.abs(g.c - f.c) < 1e-6;
      f = g; if (fini) break;
    }
    var ec = pts.map(function (p) { var q = pr(p); return q > 0 ? Math.abs(p.y / q - 1) : 1; }).sort(function (x, y) { return x - y; });
    res.a = f.a; res.b = f.b; res.c = f.c; res.nClim = nClim; res.avecClim = avecClim;
    res.ecartMedian = ec.length % 2 ? ec[(ec.length - 1) / 2] : (ec[ec.length / 2 - 1] + ec[ec.length / 2]) / 2;
    res.ok = true;
    return res;
  }
  function groupReleves_(releves) {
    var g = {};
    releves.forEach(function (r) { (g[r.salon] = g[r.salon] || {})[r.ligne] = r; });
    return g;
  }
  function salonsCalcules_(D, P, halls, lignes, salons, releves, meteo, T) {
    var hallsSurf = {}; halls.forEach(function (h) { hallsSurf[h.hall] = h.surface; });
    var g = groupReleves_(releves);
    var date = avecHist_(D), cache = {};
    var lignesDe = function (d) { return date && d ? (cache[d] = cache[d] || readLignes(D, d)) : lignes; };
    var froid = partagerFroid_(salons, g, lignesDe, date, P, hallsSurf);
    return salons.map(function (s) {
      var o = {}; for (var k in s) o[k] = s[k];
      // lignes de comptage telles qu'elles étaient réglées à la date du salon (changements de compteurs)
      var lg = lignesDe(date ? dateSalon_(s) : '');
      o.ind = indicateurs_(D, s, agregats_(lg, g, s.id, s.espaces, lignesDe, froid[s.id]), P, hallsSurf, meteo, T);
      o.ind.froid = froid[s.id] || null;
      return o;
    }).sort(function (a, b) { return (a.debut || '9999') < (b.debut || '9999') ? -1 : 1; });
  }
  function meteoResume_(P, meteo) {
    var mois = []; for (var i = 0; i < 12; i++) mois.push({ dju: 0, djf: 0, n: 0 });
    var jours = [];
    Object.keys(meteo).sort().forEach(function (d) {
      var j = djuJour_(meteo[d], P);
      if (+d.slice(0, 4) === P.annee) { var mo = mois[+d.slice(5, 7) - 1]; mo.dju += j.dju; mo.djf += j.djf; mo.n++; }
      jours.push({ date: d, tx: meteo[d].tx, tn: meteo[d].tn, tmoy: j.tmoy, dju: j.dju, djf: j.djf, src: meteo[d].src });
    });
    // DJU / DJF mensuels de toutes les années dont on a la météo jour par jour (mêmes bases que les réglages)
    var annees = {};
    jours.forEach(function (j) {
      var a = j.date.slice(0, 4), m = +j.date.slice(5, 7) - 1;
      if (!annees[a]) { annees[a] = []; for (var k = 0; k < 12; k++) annees[a].push({ dju: 0, djf: 0, n: 0, nj: new Date(+a, k + 1, 0).getDate() }); }
      var x = annees[a][m]; x.dju += j.dju; x.djf += j.djf; x.n++;
    });
    return { mois: mois, annees: annees, derniers: jours.slice(-45).reverse(), dernierJour: jours.length ? jours[jours.length - 1].date : '' };
  }
  function salonDansAnnee_(s, annee) {
    var a = String(annee);
    if (!s.debut && !s.fin) return true;
    return (s.debut && s.debut.slice(0, 4) === a) || (s.fin && s.fin.slice(0, 4) === a);
  }

  /* ---------- ce que renvoyait le script à l'interface ---------- */
  function tout(D) {
    var P = readParams(D), halls = readHalls(D), lignes = readLignes(D);
    var meteo = readMeteo(D), sal0 = appliquerSite(marquerGazVeille_(readSalons(D), meteo, P), D);
    // gaz des salons : seul le compteur des chaudières compte en chauffage ; compteur gaz du hall 7 relevé : gaz mesuré
    gazMesure_(D, sal0, lignes, readReleves(D));
    var salons = partagerEspaces(partagerGaz(sal0, halls, D, P), halls);
    P.compteursInfo = infoCompteurs_(P);
    P.chaudSansSalon = chaudSansSalon_(salons, P);
    delete P.gazCompteurs;   // gros : pas renvoyé à l'interface
    var X = { P: P, halls: halls, lignes: lignes, salons: salons, releves: readReleves(D), meteo: meteo, T: readTemp(D, halls) };
    // tous les salons calculés, puis prévision calée sur eux
    var tous = salonsCalcules_(D, P, halls, lignes, salons, X.releves, X.meteo, X.T);
    P.modeleAuto = calerModele_(tous, P);
    P.modele = (P.prevMode === 'AUTO' && P.modeleAuto.ok) ? P.modeleAuto : modeleManuel_(P);
    tous.forEach(function (s) { appliquerPrev_(s.ind, P.modele); });
    prevEteMi_(tous, P.modele);
    X.tous = tous;
    return X;
  }
  /* ---------- prévision des salons non chauffés ----------
   * Été (rafraîchissement) : la clim dépend surtout du salon (apports internes, consigne), pas des DJF :
   *   conso mesurée par m² et par jour de l'édition précédente (si elle n'était pas chauffée), sinon médiane des autres salons en clim, × surface × jours.
   * Mi-saison (freecooling ou sans prestation) : modèle sans chauffage, socle seul.
   * Le modèle complet reste dans o.prevModele. */
  function prevEteMi_(tous, Mo) {
    var auj = aujourdhui();
    var mes = tous.filter(function (s) {
      var o = s.ind; return o && s.fin && s.fin < auj && o.jours > 0 && o.surfaceLouee > 0 && o.cvcGaz > 0 && !o.lignesIncompletes && (s.fige === 'OUI' || o.lignesSaisies);
    });
    var ratio = function (s) { return s.ind.cvcGaz * 1000 / s.ind.surfaceLouee / s.ind.jours; };
    tous.forEach(function (s) {
      var o = s.ind; if (!o) return;
      o.prevModele = o.prevision; o.prevModeleDetail = o.prevDetail; o.prevSource = null;
      if ((o.categorie !== 'ETE' && o.categorie !== 'MI') || !(o.surfaceLouee > 0) || !(o.jours > 0)) return;
      // mi-saison (freecooling ou sans prestation) : modèle sans chauffage ni rafraîchissement, socle seul
      if (o.categorie === 'MI') {
        if (!(Mo && Mo.a > 0)) return;
        var so = Mo.a * o.surfaceLouee * o.jours / 1000;
        o.prevDetail = { socle: so, chauffage: 0, clim: 0 }; o.prevision = so;
        o.ecart = o.cvcGaz > 0 ? o.cvcGaz / so - 1 : '';
        return;
      }
      var ed = editionPrecedente(s, mes), r = '', src = null;
      if (ed && ed.ind.categorie && ed.ind.categorie !== 'HIVER') { r = ratio(ed); src = { type: 'edition', salon: ed.salon, debut: ed.debut, r: r }; }
      else {
        var v = mes.filter(function (x) { return x !== s && x.id !== s.id && x.ind.categorie === o.categorie; }).map(ratio).sort(function (a, b) { return a - b; });
        if (v.length >= 3) { r = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2; src = { type: 'mediane', n: v.length, r: r }; }
      }
      if (r === '') return;
      o.prevision = r * o.surfaceLouee * o.jours / 1000; o.prevDetail = null; o.prevSource = src;
      o.ecart = o.prevision > 0 && o.cvcGaz > 0 ? o.cvcGaz / o.prevision - 1 : '';
    });
  }
  /* ---------- comparaison avec l'édition précédente d'un même salon ---------- */
  var MOTS_VIDES = ['salon', 'de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'et', 'lyon', 'eurexpo', 'en', 'au', 'a'];
  function mots(nom) {
    return String(nom || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
      .filter(function (m) { return m && MOTS_VIDES.indexOf(m) < 0; });
  }
  /** Édition précédente : salon d'une année antérieure au nom le plus proche (au moins la moitié des mots en commun,
   *  ou un mot commun et des dates à moins de 30 jours d'écart d'une année sur l'autre) ; la plus récente à score égal. */
  function editionPrecedente(s, tous) {
    if (!s.debut) return null;
    var a = mots(s.salon), best = null, bestSc = 0;
    if (!a.length) return null;
    tous.forEach(function (x) {
      if (!x.debut || x.id === s.id || x.debut.slice(0, 4) >= s.debut.slice(0, 4)) return;
      var b = mots(x.salon), inter = a.filter(function (m) { return b.indexOf(m) >= 0; }).length;
      if (!inter) return;
      var union = a.length + b.length - inter, jac = inter / union;
      var ecart = Math.abs(((dayNum_(s.debut) - dayNum_(x.debut)) % 365.25 + 365.25 + 182) % 365.25 - 182);
      if (jac < 0.5 && ecart > 30) return;
      var sc = jac + (ecart <= 30 ? 0.5 : 0) + x.debut.slice(0, 4) / 1e5;
      if (sc > bestSc) { bestSc = sc; best = x; }
    });
    return best;
  }
  function resumeComparaison(x) {
    var o = x.ind, f = x.fige === 'OUI';
    var manque = function (k) { return f && (x[k] === '' || x[k] === null || x[k] === undefined); };
    return {
      id: x.id, salon: x.salon, debut: x.debut, fin: x.fin, fige: x.fige,
      jours: o.jours, surface: o.surfaceLouee, elec: o.elec, cvc: manque('fCVC') ? '' : o.cvc, fm: manque('fFM') ? '' : o.fm, ecl: manque('fECL') ? '' : o.ecl,
      elecParc: x.elecParc, gaz: x.gaz, pv: o.pvSite, elecGaz: o.elecGaz, djuJour: o.djuJour, kwhM2Jour: o.kwhM2Jour,
      kwhM2DJU: manque('fCVC') ? '' : o.kwhM2DJU, prevision: o.prevision, ecart: o.ecart, tMoy: o.temp && o.temp.moy !== undefined ? o.temp.moy : ''
    };
  }

  function getBootstrap(D) {
    var X = tout(D), T = X.T;
    var tous = X.tous;
    var annee = tous.filter(function (s) { return salonDansAnnee_(s, X.P.annee); });
    var comparaisons = {};
    annee.forEach(function (s) {
      var p = editionPrecedente(s, tous);
      if (p) comparaisons[s.id] = { avant: resumeComparaison(p), maintenant: resumeComparaison(s) };
    });
    return {
      comparaisons: comparaisons,
      params: X.P, halls: X.halls,
      lignes: X.lignes.map(function (L) { return { id: L.id, tgbt: L.tgbt, ligne: L.ligne, nb: L.nb, coefs: L.coefs, usage: L.usage, total: L.total }; }),
      salons: annee,
      signature: pointsSignature_(tous),
      meteo: meteoResume_(X.P, X.meteo), hist: (D.srv && D.srv.hist) || [],
      temp: T.err ? { err: T.err } : { cols: T.cols, corr: T.corr, seuilBas: T.seuilBas, seuilHaut: T.seuilHaut, nRows: T.rows.length, url: T.url },
      sheetUrl: (D.srv && D.srv.sheetUrl) || '',
      logo: D.logo || '',
      site: ((D.srv && D.srv.site) || []).map(function (r) { return { d: r.d, e: r.e == null ? null : r.e, g: r.g == null ? null : r.g }; }),
      lignesBrutes: (D.lignes || []).map(function (L) {
        var o = {}; LIGNE_KEYS.forEach(function (k) { o[k] = L[k] === undefined || L[k] === null ? '' : L[k]; });
        var h = histLigne_(L); if (h.length) o.hist = h.map(function (x) { return Object.assign({}, x); });
        return o;
      })
        .sort(function (a, b) { return n0_(a.ordre) - n0_(b.ordre); })
    };
  }
  function getSalonCalcule(D, salonId) {
    var X = tout(D);
    return X.tous.filter(function (s) { return s.id === salonId; })[0];
  }

  function dateReleve_(s, apres) {
    var d = apres ? s.dateApres : s.dateAvant, ref = apres ? (s.fin || s.debut) : (s.debut || s.fin);
    if (estJour(d) && estJour(ref) && Math.abs(dayNum_(d) - dayNum_(ref)) <= 45) return d;
    return ref || d || '';
  }
  function releveFictif_(s, r, auj) {
    if (!s || !s.debut || s.debut <= auj) return false;
    if (String(r.maj || '').indexOf('import') === 0) return true;
    var n = 0;
    for (var i = 0; i < 5; i++) { if (r.ap[i] === '') continue; n++; if (r.ap[i] !== r.av[i]) return false; }
    return n > 0;
  }
  function getReleves(D, salonId) {
    var salons = readSalons(D), releves = readReleves(D);
    var me = salons.filter(function (s) { return s.id === salonId; })[0];
    if (!me) throw new Error('Salon introuvable');
    var byId = {};
    salons.forEach(function (s) { byId[s.id] = s; });
    var auj = aujourdhui();
    var myRef = dateReleve_(me, false) || '9999-12-31';
    var cur = {}, best = {}, fictifs = 0;
    releves.forEach(function (r) {
      var s = byId[r.salon];
      if (!s) return;
      var fictif = releveFictif_(s, r, auj);
      if (r.salon === salonId) { if (fictif) fictifs++; else cur[r.ligne] = { av: r.av.slice(), ap: r.ap.slice() }; return; }
      if (fictif) return;
      var dAv = dateReleve_(s, false), dAp = dateReleve_(s, true);
      [[r.ap, dAp, 1], [r.av, dAv, 0]].forEach(function (src) {
        var d = src[1];
        if (!d || d > myRef) return;
        var bl = best[r.ligne] = best[r.ligne] || [];
        for (var i = 0; i < 5; i++) {
          var v = src[0][i];
          if (v === '') continue;
          var b = bl[i];
          if (!b || d > b.d || (d === b.d && src[2] > b.rang)) bl[i] = { v: v, d: d, rang: src[2], salon: s.salon };
        }
      });
    });
    var prev = {}, sources = {}, proposes = {};
    var preRemplir = me.fige !== 'OUI';
    Object.keys(best).forEach(function (l) {
      prev[l] = []; sources[l] = [];
      for (var i = 0; i < 5; i++) {
        var b = best[l][i];
        prev[l].push(b ? b.v : '');
        sources[l].push(b ? { salon: b.salon, date: b.d, type: b.rang ? 'après' : 'avant' } : null);
      }
      if (!preRemplir) return;
      var c = cur[l], masque = [false, false, false, false, false], aucun = true;
      for (var j = 0; j < 5; j++) {
        if (prev[l][j] === '') continue;
        if (c && c.av[j] !== '') continue;
        if (!c) c = cur[l] = { av: ['', '', '', '', ''], ap: ['', '', '', '', ''] };
        c.av[j] = prev[l][j];
        masque[j] = true; aucun = false;
      }
      if (!aucun) proposes[l] = masque;
    });
    // lignes telles qu'elles étaient réglées à la date du salon (nombre de compteurs, coefficients)
    var lignes = readLignes(D, avecHist_(D) ? dateSalon_(me) : '').map(function (L) { return { id: L.id, tgbt: L.tgbt, ligne: L.ligne, nb: L.nb, coefs: L.coefs, usage: L.usage, total: L.total }; });
    return { salonId: salonId, releves: cur, precedents: prev, sources: sources, proposes: proposes, fictifs: fictifs, lignes: lignes };
  }

  /* ---------- préparation des enregistrements ---------- */
  function cinq(arr) { var o = []; for (var j = 0; j < 5; j++) { var n = num_(arr && arr[j]); o.push(n === '' ? null : n); } return o; }
  /** Salon à enregistrer (mêmes conversions que saveSalon du script). Renvoie l'objet à écrire dans Firebase. */
  function preparerSalon(D, s) {
    if (!s.salon || !String(s.salon).trim()) throw new Error('Le nom du salon est obligatoire.');
    var o = {};
    if (!s.id) {
      var max = 0;
      (D.salons || []).forEach(function (x) { var m = String(x.id).match(/^S(\d+)$/); if (m) max = Math.max(max, +m[1]); });
      s.id = 'S' + ('00' + (max + 1)).slice(-3);
      if (!s.fige) s.fige = 'NON';
    }
    SALON_KEYS.forEach(function (k) {
      if (k === 'dechets') { var dq = dechetsPropres_(s.dechets); if (Object.keys(dq).length) o.dechets = dq; return; }
      if (k === 'mode') { var md = modeCat_(s.mode); if (md) o.mode = md; return; }
      var v = s[k] === undefined || s[k] === null ? '' : s[k];
      if (SALON_NUM.indexOf(k) >= 0) v = num_(v);
      o[k] = typeof v === 'number' || typeof v === 'string' ? v : String(v);
    });
    o.id = String(s.id);
    return o;
  }
  /** Ligne de comptage nettoyée pour l'enregistrement */
  function cfgLigne(L) {
    var nb = Math.max(1, Math.min(5, parseInt(L.nb, 10) || 1));
    var coefs = String(L.coefs === '' || L.coefs == null ? '1' : L.coefs).split(';').map(function (c) { var n = num_(c); return n === '' ? 1 : n; });
    while (coefs.length < nb) coefs.push(1);
    var u = String(L.usage || '').trim().toUpperCase();
    if (['', 'CVC', 'FM', 'ECL', 'PV', 'GAZ', 'GAZCH'].indexOf(u) < 0) u = '';
    return {
      nb: nb, coefs: coefs.slice(0, nb).join(';'), total: String(L.total || '').trim().toUpperCase(), usage: u,
      actif: String(L.actif || '').toUpperCase() === 'NON' ? 'NON' : 'OUI'
    };
  }
  function nettoyerLigne(L) {
    var c = cfgLigne(L);
    var o = {
      id: String(L.id), ordre: n0_(L.ordre), tgbt: String(L.tgbt || '').trim(), ligne: String(L.ligne || '').trim(), nb: c.nb,
      coefs: c.coefs, total: c.total, usage: c.usage, actif: c.actif
    };
    // anciens réglages datés (un seul par date)
    var vus = {}, h = histLigne_(L).filter(function (x) { if (vus[x.jusqua]) return false; vus[x.jusqua] = 1; return true; })
      .map(function (x) { var k = cfgLigne(x); k.jusqua = x.jusqua; return k; });
    if (h.length) o.hist = h;
    return o;
  }

  root.M = {
    getBootstrap: getBootstrap, getSalonCalcule: getSalonCalcule, getReleves: getReleves,
    preparerSalon: preparerSalon, nettoyerLigne: nettoyerLigne, cfgLigne: cfgLigne, ligneAu: ligneAu, cinq: cinq, num: num_, iso: iso_, maintenant: maintenant,
    defaultCorr: defaultCorr_, SALON_KEYS: SALON_KEYS, CATEGORIES: CATEGORIES, ORDRE_CAT: ORDRE_CAT, PROD_FROID: PROD_FROID, modeleT: modeleT, pointsSignature: pointsSignature_, mots: mots, bilanCarbone: bilanCarbone, coutsEnergie: coutsEnergie, DECHETS_DEFAUT: DECHETS_DEFAUT,
    /* pour rapports.js : tous les salons calculés (toutes années) et les données de base */
    tousCalcules: function (D) {
      return tout(D);
    },
    calculerSalons: function (D, X, salons) { return salonsCalcules_(D, X.P, X.halls, X.lignes, salons, X.releves, X.meteo, X.T); },
    djuJour: djuJour_, dayNum: dayNum_, isoFromDayNum: isoFromDayNum_, editionPrecedente: editionPrecedente
  };
})(typeof window !== 'undefined' ? window : this);
