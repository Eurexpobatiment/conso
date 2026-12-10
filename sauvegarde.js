/* Consommations Halls – Sauvegarde Excel de toutes les données de l'appli (bouton du Récapitulatif).
 * Un classeur présentable (logo, en-têtes bleu nuit, lignes zébrées, filtres, volets figés) :
 *   Sommaire · Résultats des salons (calculés, toutes années) · Fiches salons · Index relevés · Lignes de comptage · Halls
 *   Conso du site (jour) · Météo (jour, DJU / DJF) · PV (jour, mois, indisponibilités) · Températures des halls · Réglages.
 * Lecture seule : rien n'est écrit dans Firebase. ExcelJS est chargé à la demande. */
(function () {
  'use strict';
  var NAVY = '#0F2A4A', GRIS = '#64748B', ROUGE = '#E2001A', POL = 'Calibri';
  var argb = function (h) { return 'FF' + String(h || GRIS).replace('#', '').toUpperCase(); };
  var fill = function (h) { return { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(h) } }; };
  var tint = function (h, k) { var n = parseInt(String(h).replace('#', ''), 16), m = function (x) { return Math.round(x + (255 - x) * k).toString(16).padStart(2, '0'); }; return '#' + m(n >> 16) + m((n >> 8) & 255) + m(n & 255); };
  var hair = { style: 'hair', color: { argb: 'FFD0D5DD' } };
  var FMT = { mwh: '#,##0.00', n0: '#,##0', n1: '#,##0.0', n2: '#,##0.00', n3: '#,##0.000', n4: '0.0000', pct: '0.0%', pctS: '+0.0%;-0.0%;0.0%', an: '0', date: 'dd/mm/yyyy', dt: 'dd/mm/yyyy hh:mm' };

  function charger() {
    if (window.ExcelJS) return Promise.resolve();
    return new Promise(function (ok, ko) {
      var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
      s.onload = ok; s.onerror = function () { ko(new Error('Sauvegarde indisponible (pas de connexion ?)')); }; document.head.appendChild(s);
    });
  }
  function jour(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null; }
  function dateHeure(s) {
    var t = String(s || ''), m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})/.exec(t);
    if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
    var d = new Date(t); if (!t || isNaN(d)) return t || null;
    var p = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
    return dateHeure(p.replace(' ', 'T'));
  }
  function nb(v) { if (typeof v === 'number') return isFinite(v) ? v : null; var s = String(v == null ? '' : v).replace(/[\s  ]/g, '').replace(',', '.'); if (s === '' || isNaN(+s)) return null; return +s; }
  function txt(v) {
    if (v == null || v === '') return null;
    if (Array.isArray(v)) return v.map(txt).filter(function (x) { return x != null; }).join(', ') || null;
    if (typeof v === 'object') return Object.keys(v).map(function (k) { var x = v[k]; return k + ' : ' + (x && typeof x === 'object' ? JSON.stringify(x) : x); }).join('\n') || null;
    var s = String(v); return s.length > 32000 ? s.slice(0, 32000) + '…' : s;
  }
  function couleur(v) {
    v = String(v || '').toLowerCase(); if (!v) return '';
    if (/hiver|chauff/.test(v)) return '#C0392B';
    if (/été|ete|clim|rafra/.test(v)) return '#3A6EA5';
    if (/mi-saison|free|sans/.test(v)) return '#2A9D5C';
    return '#D9822B';
  }

  function Classeur(logo) {
    var wb = new window.ExcelJS.Workbook(); wb.creator = 'Consommations halls · Eurexpo'; wb.created = new Date(); wb.title = 'Sauvegarde appli Consommations';
    var img = null;
    if (logo && /^data:image\/(png|jpe?g);base64,/.test(logo)) {
      try { img = { id: wb.addImage({ base64: logo, extension: /png/.test(logo.slice(0, 20)) ? 'png' : 'jpeg' }) }; } catch (e) { img = null; }
    }
    var res = [];
    /** Feuille : cols = [{h, f (format), w (largeur), wrap, st (colorer), tech}] · rows = tableaux de valeurs */
    function feuille(nom, titre, groupe, cols, rows, o) {
      o = o || {};
      var n = Math.max(cols.length, 3);
      var W = cols.map(function (c, i) {
        if (c.w) return c.w;
        var m = String(c.h).length + 2;
        rows.slice(0, 300).forEach(function (r) { var v = r[i], l = v instanceof Date ? 12 : typeof v === 'number' ? 10 : String(v == null ? '' : v).split('\n').reduce(function (a, x) { return Math.max(a, x.length); }, 0) + 2; if (l > m) m = l; });
        return Math.max(9, Math.min(c.wrap ? 50 : 32, m));
      });
      while (W.length < 3) W.push(12);
      var ws = wb.addWorksheet(nom, {
        views: [{ showGridLines: false, state: 'frozen', ySplit: 5, xSplit: o.xs || 0 }],
        pageSetup: { orientation: cols.length > 7 ? 'landscape' : 'portrait', paperSize: 9, fitToPage: true, fitToWidth: Math.max(1, Math.ceil(cols.length / 14)), fitToHeight: 0, printTitlesRow: '5:5',
          margins: { left: .35, right: .35, top: .5, bottom: .5, header: .25, footer: .25 } },
        headerFooter: { oddFooter: '&L&8&K64748B' + titre.replace(/&/g, '&&') + '&R&8&K64748BPage &P / &N' }
      });
      ws.columns = W.map(function (w) { return { width: w }; });
      ws.getRow(1).height = 34;
      if (img) ws.addImage(img.id, { tl: { col: 0.1, row: 0.2 }, ext: { width: 190, height: 36 } });
      var t = ws.getCell(2, 1); ws.mergeCells(2, 1, 2, n); t.value = titre; t.font = { name: POL, size: 18, bold: true, color: { argb: argb(NAVY) } }; t.alignment = { vertical: 'middle' }; ws.getRow(2).height = 30;
      var s = ws.getCell(3, 1); ws.mergeCells(3, 1, 3, n); s.value = o.sub; s.font = { name: POL, size: 9, italic: true, color: { argb: argb(GRIS) } };
      for (var c = 1; c <= n; c++) ws.getCell(3, c).border = { bottom: { style: 'medium', color: { argb: argb(ROUGE) } } };
      ws.getRow(4).height = 8;
      var r0 = 5;
      cols.forEach(function (c, i) {
        var x = ws.getCell(r0, i + 1); x.value = c.h; x.font = { name: POL, size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; x.fill = fill(c.tech ? GRIS : NAVY);
        x.alignment = { vertical: 'middle', wrapText: true, horizontal: c.f && c.f !== 'date' && c.f !== 'dt' ? 'right' : 'left', indent: 1 };
      });
      ws.getRow(r0).height = 30;
      if (!rows.length) { var e = ws.getCell(r0 + 1, 1); if (cols.length > 1) ws.mergeCells(r0 + 1, 1, r0 + 1, cols.length); e.value = 'Aucune donnée'; e.font = { name: POL, size: 10, italic: true, color: { argb: argb(GRIS) } }; e.alignment = { horizontal: 'center' }; }
      rows.forEach(function (rw, j) {
        var R = ws.getRow(r0 + 1 + j), z = j % 2 ? '#F4F6F9' : '#FFFFFF', lignes = 1;
        cols.forEach(function (c, i) {
          var x = R.getCell(i + 1), v = rw[i];
          if (v === '' || v === undefined || (typeof v === 'number' && !isFinite(v))) v = null;
          x.value = v;
          var pc = c.st && v ? couleur(v) : '';
          x.font = { name: POL, size: c.tech ? 8 : 10, bold: !!(pc || c.b), color: { argb: argb(pc || (c.tech ? '#94A3B8' : '#1F2937')) } };
          x.fill = fill(pc ? tint(pc, .85) : z); x.border = { bottom: hair };
          var num = typeof v === 'number', dte = v instanceof Date;
          x.alignment = { horizontal: num ? 'right' : dte || pc ? 'center' : 'left', vertical: 'top', wrapText: typeof v === 'string', indent: num || dte || pc ? 0 : 1 };
          if (dte) x.numFmt = c.f === 'dt' || v.getUTCHours() || v.getUTCMinutes() ? FMT.dt : FMT.date;
          else if (num && c.f && FMT[c.f]) x.numFmt = FMT[c.f];
          if (typeof v === 'string') { var k = v.split('\n').reduce(function (a, l) { return a + Math.max(1, Math.ceil(l.length / Math.max(8, W[i] - 2))); }, 0); if (k > lignes) lignes = k; }
        });
        R.height = Math.min(150, Math.max(18, lignes * 13 + 5));
      });
      if (rows.length) ws.autoFilter = { from: { row: r0, column: 1 }, to: { row: r0 + rows.length, column: cols.length } };
      res.push({ nom: nom, titre: titre, groupe: groupe, n: rows.length });
      return ws;
    }
    return { wb: wb, feuille: feuille, res: res, img: img };
  }

  function sauvegarder(btn) {
    var FB = window.CONSO_FB, M = window.M;
    var lib = btn ? btn.textContent : ''; if (btn) { btn.disabled = true; btn.textContent = 'Préparation…'; }
    var fin = function () { if (btn) { btn.disabled = false; btn.textContent = lib; } };
    if (typeof window.toast === 'function') window.toast('Préparation de la sauvegarde…');
    return Promise.all([FB.prets(), charger()]).then(function () {
      var D = FB.D, X = M.tousCalcules(D), P = X.P;
      var now = new Date(), quand = now.toLocaleDateString('fr-FR') + ' à ' + now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      var sub = function (n, plus) { return n + ' ligne' + (n > 1 ? 's' : '') + (plus ? ' · ' + plus : '') + ' · sauvegarde du ' + quand; };
      var K = Classeur(D.logo);
      var som = K.wb.addWorksheet('Sommaire', { views: [{ showGridLines: false }], pageSetup: { paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });

      /* ---- Résultats des salons (calculés) ---- */
      var CAT = M.CATEGORIES || {};
      var tous = X.tous.slice().sort(function (a, b) { return String(b.debut).localeCompare(String(a.debut)); });
      var colsR = [
        { h: 'Année', f: 'an', w: 8 }, { h: 'Début', f: 'date' }, { h: 'Fin', f: 'date' }, { h: 'Salon', b: 1, w: 30 }, { h: 'Halls', wrap: 1, w: 28 }, { h: 'Mode / catégorie', st: 1, w: 18 },
        { h: 'Jours', f: 'n0', w: 7 }, { h: 'Surface louée (m²)', f: 'n0' },
        { h: 'Élec halls (MWh)', f: 'mwh' }, { h: 'CVC (MWh)', f: 'mwh' }, { h: 'FM (MWh)', f: 'mwh' }, { h: 'ECL (MWh)', f: 'mwh' }, { h: 'Autres (MWh)', f: 'mwh' },
        { h: 'Élec parc (MWh)', f: 'mwh' }, { h: 'PV parking (MWh)', f: 'mwh' }, { h: 'PV hall 4.3 (MWh)', f: 'mwh' }, { h: 'PV site (MWh)', f: 'mwh' },
        { h: 'Gaz (MWh)', f: 'mwh' }, { h: 'dont gaz chauffage (MWh)', f: 'mwh' }, { h: 'dont gaz cuisines / ateliers / bureaux (MWh)', f: 'mwh' },
        { h: 'CVC + gaz chauffage (MWh)', f: 'mwh', b: 1 }, { h: 'Élec + gaz (MWh)', f: 'mwh' },
        { h: 'DJU retenus', f: 'n1' }, { h: 'DJU / jour', f: 'n2' }, { h: 'DJF / jour', f: 'n2' }, { h: 'kWh/m²/jour', f: 'n3' }, { h: 'kWh/m²/DJU (CVC + gaz)', f: 'n4' },
        { h: 'Indicateur', f: 'n4' }, { h: 'Unité indicateur', w: 16 }, { h: 'T ext. moyenne (°C)', f: 'n1' }, { h: 'Prévision (MWh)', f: 'mwh' }, { h: 'Écart / prévision', f: 'pctS' },
        { h: 'T moy. halls (°C)', f: 'n1' }, { h: 'T min (°C)', f: 'n1' }, { h: 'T max (°C)', f: 'n1' }, { h: '% relevés dans la plage confort', f: 'pct' }, { h: 'Nb relevés température', f: 'n0' },
        { h: 'Bilan carbone (tCO2e)', f: 'n2' }, { h: 'Déchets (t)', f: 'n2' }, { h: 'Figé', w: 7 }, { h: 'Identifiant', tech: 1, w: 14 }];
      var rowsR = tous.map(function (s) {
        var o = s.ind || {}, t = o.temp || {}, bc = null;
        try { bc = M.bilanCarbone(s, P); } catch (e) { bc = null; }
        var pct = nb(t.pctConfort); if (pct != null && pct > 1) pct = pct / 100;
        return [nb(String(s.debut).slice(0, 4)), jour(s.debut), jour(s.fin), s.salon, String(s.halls || '').split(/\s*[,;|]\s*/).filter(Boolean).join(', '),
          o.categorie && CAT[o.categorie] ? CAT[o.categorie].long : (s.mode || ''),
          nb(o.jours), nb(o.surfaceLouee), nb(o.elec), nb(o.cvc), nb(o.fm), nb(o.ecl), nb(o.autres), nb(s.elecParc), nb(s.pv), nb(o.pvHall), nb(o.pvSite),
          nb(s.gaz), nb(o.gazChauffage), nb(o.gazCuisine), nb(o.cvcGaz), nb(o.elecGaz), nb(o.djuRetenus), nb(o.djuJour), nb(o.djfJour), nb(o.kwhM2Jour), nb(o.kwhM2DJU),
          o.perf ? nb(o.perf.v) : null, o.perf ? o.perf.unite : '', nb(o.tmoyExt), nb(o.prevision), nb(o.ecart),
          nb(t.moy), nb(t.min), nb(t.max), pct, nb(t.nRel), bc && bc.ok ? nb(bc.total) : null, bc && bc.tonnes ? nb(bc.tonnes) : null, s.fige === 'OUI' ? 'Oui' : '', s.id];
      });
      K.feuille('Résultats salons', 'Résultats des salons (calculés)', 'Salons', colsR, rowsR, { sub: sub(rowsR.length, 'toutes années, mêmes calculs que l\'appli'), xs: 4 });

      /* ---- Fiches salons (saisie) ---- */
      var LAB = { salon: 'Salon', debut: 'Début', fin: 'Fin', confort: 'Confort', halls: 'Halls', surface: 'Surface (m²)', elecParc: 'Élec parc (MWh)', pv: 'PV parking (MWh)', gaz: 'Gaz (MWh)',
        djuForces: 'DJU forcés', elecMontage: 'Élec montage (MWh)', joursMontage: 'Jours de montage', dateAvant: 'Relevé avant le', dateApres: 'Relevé après le', fige: 'Figé',
        fElec: 'Facteur élec', fCVC: 'Facteur CVC', fFM: 'Facteur FM', fECL: 'Facteur ECL', notes: 'Notes', dechets: 'Déchets (t par flux)', mode: 'Mode de chauffage', id: 'Identifiant' };
      var noms = {}; (P.dechetsFlux || []).forEach(function (f) { noms[f.id] = f.nom; });
      var SK = (M.SALON_KEYS || Object.keys(LAB)).filter(function (k) { return k !== 'id'; });
      var autres = {}; (D.salons || []).forEach(function (s) { Object.keys(s).forEach(function (k) { if (SK.indexOf(k) < 0 && k !== 'id') autres[k] = 1; }); });
      var champs = SK.concat(Object.keys(autres)).concat(['id']);
      var colsF = champs.map(function (k) {
        var f = ['debut', 'fin', 'dateAvant', 'dateApres'].indexOf(k) >= 0 ? 'date' : /^(surface|joursMontage)$/.test(k) ? 'n0' : /^(elecParc|pv|gaz|elecMontage)$/.test(k) ? 'mwh' : /^(djuForces|fElec|fCVC|fFM|fECL)$/.test(k) ? 'n2' : '';
        return { h: LAB[k] || k, f: f, wrap: /notes|dechets|halls/.test(k), st: k === 'mode', b: k === 'salon', tech: k === 'id', w: k === 'id' ? 14 : undefined };
      });
      var rowsF = (D.salons || []).slice().sort(function (a, b) { return String(b.debut || '').localeCompare(String(a.debut || '')); }).map(function (s) {
        return champs.map(function (k) {
          var v = s[k];
          if (k === 'dechets') { if (!v || typeof v !== 'object') return txt(v); return Object.keys(v).filter(function (x) { return nb(v[x]); }).map(function (x) { return (noms[x] || x) + ' : ' + String(nb(v[x])).replace('.', ',') + ' t'; }).join('\n') || null; }
          if (colsF[champs.indexOf(k)].f === 'date') return jour(M.iso ? M.iso(v) : v) || txt(v);
          if (colsF[champs.indexOf(k)].f) { var n = nb(v); return n == null ? txt(v) : n; }
          return txt(v);
        });
      });
      K.feuille('Fiches salons', 'Fiches salons (saisie)', 'Salons', colsF, rowsF, { sub: sub(rowsF.length), xs: 1 });

      /* ---- Index relevés aux TGBT ---- */
      var sal = {}; (D.salons || []).forEach(function (s) { sal[s.id] = s; });
      var lg = {}; (D.lignes || []).forEach(function (L) { lg[L.id] = L; });
      var rowsI = [];
      (X.releves || []).forEach(function (r) {
        var s = sal[r.salon] || {}, L = lg[r.ligne] || {};
        rowsI.push([s.salon || '(salon supprimé)', jour(s.debut), jour(s.fin), L.tgbt || '', L.ligne || r.ligne, L.usage || '']
          .concat(r.av.map(nb)).concat(r.ap.map(nb)).concat([dateHeure(r.maj) || txt(r.maj), r.salon, r.ligne]));
      });
      rowsI.sort(function (a, b) { return (b[1] || 0) - (a[1] || 0) || String(a[3]).localeCompare(String(b[3]), 'fr', { numeric: true }) || String(a[4]).localeCompare(String(b[4]), 'fr', { numeric: true }); });
      var colsI = [{ h: 'Salon', b: 1, w: 28 }, { h: 'Début', f: 'date' }, { h: 'Fin', f: 'date' }, { h: 'TGBT' }, { h: 'Ligne', w: 24 }, { h: 'Usage' }];
      [1, 2, 3, 4, 5].forEach(function (i) { colsI.push({ h: 'Avant – cpt ' + i, f: 'n2', w: 12 }); });
      [1, 2, 3, 4, 5].forEach(function (i) { colsI.push({ h: 'Après – cpt ' + i, f: 'n2', w: 12 }); });
      colsI.push({ h: 'Mis à jour', f: 'dt' }, { h: 'Id salon', tech: 1, w: 14 }, { h: 'Id ligne', tech: 1, w: 12 });
      K.feuille('Index relevés', 'Index relevés aux TGBT (avant / après salon)', 'Salons', colsI, rowsI, { sub: sub(rowsI.length), xs: 1 });

      /* ---- Lignes de comptage ---- */
      var LL = (D.lignes || []).slice().sort(function (a, b) { return (nb(a.ordre) || 0) - (nb(b.ordre) || 0); });
      var colsL = [{ h: 'Ordre', f: 'n0', w: 7 }, { h: 'TGBT' }, { h: 'Ligne', b: 1, w: 28 }, { h: 'Nb compteurs', f: 'n0', w: 10 }, { h: 'Coefficients' }, { h: 'Total', w: 10 },
        { h: 'Usage', st: 0 }, { h: 'Active', w: 8 }, { h: 'Réglages datés (historique)', wrap: 1, w: 50 }, { h: 'Identifiant', tech: 1, w: 12 }];
      var rowsL = LL.map(function (L) {
        var h = L.hist || L.histo || null;
        return [nb(L.ordre), L.tgbt, L.ligne, nb(L.nb), txt(L.coefs), txt(L.total), txt(L.usage), txt(L.actif), Array.isArray(h) ? h.map(function (x) { return txt(x).replace(/\n/g, ' · '); }).join('\n') : txt(h), L.id];
      });
      K.feuille('Lignes de comptage', 'Lignes de comptage (TGBT, coefficients, usages CVC / FM / ECL)', 'Réglages', colsL, rowsL, { sub: sub(rowsL.length) });

      /* ---- Halls et correspondance ---- */
      var corr = D.corr || {};
      var rowsH = (X.halls || []).map(function (h) { return [h.hall, nb(h.surface), h.tgbt, txt(corr[h.hall])]; });
      K.feuille('Halls', 'Halls : surfaces, TGBT et correspondance', 'Réglages', [{ h: 'Hall', b: 1, w: 18 }, { h: 'Surface (m²)', f: 'n0' }, { h: 'TGBT', w: 14 }, { h: 'Lignes / colonnes associées', wrap: 1, w: 50 }], rowsH, { sub: sub(rowsH.length) });

      /* ---- Réglages (paramètres) ---- */
      var PL = { Annee: 'Année affichée', BaseDJU: 'Base DJU (°C)', SeuilDJF: 'Seuil DJF (°C)', CoeffPrev: 'Coefficient de prévision', SeuilHiver: 'Seuil hiver (DJU / jour)', SeuilEte: 'Seuil été (DJF / jour)',
        CibleHiver: 'Cible hiver (kWh/m²/DJU)', CibleEte: 'Cible été', CibleMi: 'Cible mi-saison (kWh/m²/jour)', PrevMode: 'Mode de prévision', PrevSocle: 'Prévision : socle', PrevClim: 'Prévision : clim',
        ConfortMin: 'Confort mini (°C)', ConfortMax: 'Confort maxi (°C)', MeteoStation: 'Station météo', CarboneElec: 'Facteur carbone élec (kgCO2e/kWh)', CarboneGaz: 'Facteur carbone gaz (kgCO2e/kWh PCS)',
        ConsignesFroid: 'Consignes de rafraîchissement par salon (°C)', FroidSalons: 'Froid fourni par (lignes de production)', DechetsFlux: 'Flux de déchets (facteurs kgCO2e/t)' };
      var nomSalon = function (id) { return (sal[id] && sal[id].salon) || id; }, nomLigne = function (id) { return lg[id] ? [lg[id].tgbt, lg[id].ligne].filter(Boolean).join(' – ') : id; };
      var rowsG = Object.keys(D.params || {}).filter(function (k) { return k !== 'GazCompteurs'; }).sort(function (a, b) { return (PL[a] ? 0 : 1) - (PL[b] ? 0 : 1) || a.localeCompare(b); }).map(function (k) {
        var v = D.params[k], s;
        if (k === 'ConsignesFroid' && v && typeof v === 'object') s = Object.keys(v).map(function (id) { return nomSalon(id) + ' : ' + v[id] + ' °C'; }).join('\n');
        else if (k === 'FroidSalons' && v && typeof v === 'object') s = Object.keys(v).map(function (id) { return nomSalon(id) + ' : ' + [].concat(v[id]).map(nomLigne).join(', '); }).join('\n');
        else if (k === 'DechetsFlux') s = (P.dechetsFlux || []).map(function (f) { return f.nom + ' : ' + f.fe; }).join('\n');
        else { var n = nb(v); s = n != null && typeof v !== 'object' ? n : txt(v); }
        return [PL[k] || k, s === '' ? null : s, k];
      });
      K.feuille('Réglages', 'Réglages de l\'appli', 'Réglages', [{ h: 'Réglage', b: 1, w: 40 }, { h: 'Valeur', wrap: 1, w: 60 }, { h: 'Clé', tech: 1, w: 16 }], rowsG, { sub: sub(rowsG.length, 'le gaz par compteur est dans la feuille Conso site') });

      /* ---- Conso du site par jour (VSA) + gaz par compteur ---- */
      var site = (D.srv && D.srv.site) || [], gc = (D.params && D.params.GazCompteurs) || {};
      var jours = {}; site.forEach(function (r) { if (r && r.d) jours[r.d] = { e: r.e, g: r.g }; });
      Object.keys(gc).forEach(function (d) { jours[d] = jours[d] || {}; });
      var rowsS = Object.keys(jours).sort().reverse().map(function (d) { var r = jours[d], c = gc[d] || []; return [jour(d), nb(r.e), nb(r.g), nb(c[0]), nb(c[1])]; });
      K.feuille('Conso site', 'Consommations journalières du site', 'Site', [{ h: 'Date', f: 'date' }, { h: 'Électricité (MWh)', f: 'mwh' }, { h: 'Gaz (MWh)', f: 'mwh' },
        { h: 'Gaz chaudières GI068691 (MWh)', f: 'mwh' }, { h: 'Gaz bureaux / ateliers / cuisines GI068690 (MWh)', f: 'mwh' }], rowsS, { sub: sub(rowsS.length, 'source VSA') });

      /* ---- Météo et DJU / DJF ---- */
      var me = X.meteo || {};
      var rowsM = Object.keys(me).sort().reverse().map(function (d) {
        var m = me[d], k = M.djuJour ? M.djuJour(m, P) : null;
        return [jour(d), nb(m.tx), nb(m.tn), k ? nb(k.tmoy) : null, k ? nb(k.dju) : null, k ? nb(k.djf) : null, m.src || ''];
      });
      K.feuille('Météo', 'Météo journalière, DJU et DJF', 'Site', [{ h: 'Date', f: 'date' }, { h: 'T max (°C)', f: 'n1' }, { h: 'T min (°C)', f: 'n1' }, { h: 'T moyenne (°C)', f: 'n1' },
        { h: 'DJU (base ' + P.baseDJU + ' °C)', f: 'n1' }, { h: 'DJF (seuil ' + P.seuilDJF + ' °C)', f: 'n1' }, { h: 'Source', w: 18 }], rowsM, { sub: sub(rowsM.length, 'station ' + P.meteoStation) });

      /* ---- Photovoltaïque ---- */
      var PV = window.CONSO_PV && window.CONSO_PV._interne ? window.CONSO_PV._interne.PV : { j: {}, m: {}, ind: {} };
      var src = function (v) { return v ? String(v) : ''; };
      var rowsP = Object.keys(PV.j || {}).sort().reverse().map(function (d) {
        var x = PV.j[d] || {}; return [jour(d), nb(x.inj), nb(x.park), nb(x.h43), src(x.si), src(x.sp), src(x.sh), Array.isArray(x.ptr) ? x.ptr.map(function (v) { return v == null ? '' : v; }).join(' / ') : txt(x.ptr)];
      });
      K.feuille('PV jour', 'Photovoltaïque : production journalière', 'Photovoltaïque', [{ h: 'Date', f: 'date' }, { h: 'Injection (kWh)', f: 'n1' }, { h: 'PV parking (kWh)', f: 'n1' }, { h: 'PV hall 4.3 (kWh)', f: 'n1' },
        { h: 'Source injection' }, { h: 'Source parking' }, { h: 'Source 4.3' }, { h: 'Détail injection', w: 22 }], rowsP, { sub: sub(rowsP.length) });
      var rowsPm = Object.keys(PV.m || {}).sort().reverse().map(function (k) { var x = PV.m[k] || {}; return [k, nb(x.h43), nb(x.idxDeb), nb(x.idxFin), txt(x.comm)]; });
      K.feuille('PV mois', 'Photovoltaïque : saisie mensuelle du hall 4.3', 'Photovoltaïque', [{ h: 'Mois', w: 10 }, { h: 'PV hall 4.3 (kWh)', f: 'n1' }, { h: 'Index début', f: 'n1' }, { h: 'Index fin', f: 'n1' }, { h: 'Commentaire', wrap: 1, w: 50 }], rowsPm, { sub: sub(rowsPm.length) });
      var rowsPi = Object.keys(PV.ind || {}).map(function (k) { var x = PV.ind[k] || {}; return [dateHeure(x.debut), dateHeure(x.fin), txt(x.type), txt(x.source), dateHeure(x.maj) || txt(x.maj), k]; })
        .sort(function (a, b) { return (b[0] || 0) - (a[0] || 0); });
      K.feuille('PV indisponibilités', 'Photovoltaïque : indisponibilités (prix spot négatif…)', 'Photovoltaïque', [{ h: 'Début', f: 'dt' }, { h: 'Fin', f: 'dt' }, { h: 'Type', w: 18 }, { h: 'Source', w: 14 }, { h: 'Mis à jour', f: 'dt' }, { h: 'Identifiant', tech: 1, w: 14 }], rowsPi, { sub: sub(rowsPi.length) });

      /* ---- Températures des halls (appli Dalkia) ---- */
      var T = D.temp || {};
      if (T.rows && T.cols) {
        var rowsT = T.rows.slice().sort(function (a, b) { return String(b.day).localeCompare(String(a.day)); }).map(function (r) {
          return [jour(r.day), r.salon || ''].concat(T.cols.map(function (c) { return nb(r.vals[c]); }));
        });
        K.feuille('Températures', 'Relevés de température des halls (Dalkia)', 'Températures', [{ h: 'Date', f: 'date' }, { h: 'Salon', w: 24 }].concat(T.cols.map(function (c) { return { h: c + ' (°C)', f: 'n1', w: 11 }; })),
          rowsT, { sub: sub(rowsT.length, 'plage confort ' + (T.seuilBas === '' ? '–' : T.seuilBas) + ' / ' + (T.seuilHaut === '' ? '–' : T.seuilHaut) + ' °C'), xs: 2 });
      }

      /* ---- Sommaire ---- */
      som.columns = [{ width: 18 }, { width: 24 }, { width: 11 }, { width: 62 }];
      som.getRow(1).height = 34; if (K.img) som.addImage(K.img.id, { tl: { col: 0.1, row: 0.2 }, ext: { width: 190, height: 36 } });
      var t = som.getCell(2, 1); som.mergeCells(2, 1, 2, 4); t.value = 'Sauvegarde de l\'appli Consommations halls'; t.font = { name: POL, size: 18, bold: true, color: { argb: argb(NAVY) } }; som.getRow(2).height = 30;
      var s = som.getCell(3, 1); som.mergeCells(3, 1, 3, 4); s.value = 'Extraction complète du ' + quand + ' · Eurexpo Lyon'; s.font = { name: POL, size: 9, italic: true, color: { argb: argb(GRIS) } };
      [1, 2, 3, 4].forEach(function (c) { som.getCell(3, c).border = { bottom: { style: 'medium', color: { argb: argb(ROUGE) } } }; });
      var r = 5;
      ['Rubrique', 'Feuille', 'Lignes', 'Contenu'].forEach(function (h, i) { var x = som.getCell(r, i + 1); x.value = h; x.font = { name: POL, size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; x.fill = fill(NAVY); x.alignment = { vertical: 'middle', indent: 1, horizontal: i === 2 ? 'right' : 'left' }; });
      som.getRow(r).height = 24; r++;
      var dernier = '';
      K.res.forEach(function (x, j) {
        var R = som.getRow(r), z = j % 2 ? '#F4F6F9' : '#FFFFFF';
        [x.groupe === dernier ? '' : x.groupe, { text: x.nom, hyperlink: "#'" + x.nom + "'!A1" }, x.n, x.titre].forEach(function (v, c) {
          var cl = R.getCell(c + 1); cl.value = v; cl.fill = fill(z); cl.border = { bottom: hair };
          cl.font = { name: POL, size: 10, bold: c === 0, underline: c === 1, color: { argb: argb(c === 1 ? '#1D4ED8' : c === 0 ? NAVY : '#1F2937') } };
          cl.alignment = { vertical: 'middle', indent: c === 2 ? 0 : 1, horizontal: c === 2 ? 'right' : 'left' }; if (c === 2) cl.numFmt = FMT.n0;
        });
        dernier = x.groupe; R.height = 19; r++;
      });
      r += 1;
      var nt = som.getCell(r, 1); som.mergeCells(r, 1, r + 2, 4);
      nt.value = 'Toutes les données de l\'appli : fiches et index des salons, réglages, conso du site, météo, PV et températures, ainsi que les résultats calculés par l\'appli. ' +
        'Les dates et valeurs sont de vraies valeurs Excel (tri, filtres, sommes). Les rapports PDF et la charte (photo, logo) ne sont pas inclus.';
      nt.font = { name: POL, size: 9, italic: true, color: { argb: argb(GRIS) } }; nt.alignment = { wrapText: true, vertical: 'top' };
      var tot = K.res.reduce(function (a, x) { return a + x.n; }, 0);
      return K.wb.xlsx.writeBuffer().then(function (buf) {
        var a = document.createElement('a'), d = new Date(), p = function (n) { return ('0' + n).slice(-2); };
        a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
        a.download = 'Sauvegarde appli Consommations - ' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '.xlsx';
        document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
        if (typeof window.toast === 'function') window.toast('💾 Sauvegarde téléchargée : ' + K.res.length + ' feuilles, ' + tot + ' lignes');
      });
    }).then(fin, function (e) { fin(); if (typeof window.toast === 'function') window.toast((e && e.message) || String(e), 1); else console.error(e); });
  }
  window.CONSO_SAUVEGARDE = sauvegarder;
})();
