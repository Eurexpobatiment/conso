/* Consommations Halls – onglet Simulation
 * Estime la consommation d'un salon à venir (ou d'un scénario) d'après :
 *  - les halls utilisés (surface), les dates d'exploitation, le mode de chauffage ;
 *  - la météo : normales calculées sur toutes les années de météo de l'appli, année la plus froide / la plus chaude,
 *    météo réelle d'une année, ou température / DJU / DJF saisis ;
 *  - le modèle de prévision de l'appli (socle + chauffage × DJU + rafraîchissement × DJF), le même que pour les salons mesurés.
 * Autres usages élec (force motrice, éclairage, autres), part de gaz du chauffage et salons comparables : tirés des salons mesurés.
 * Rien n'est enregistré dans Firebase : la dernière simulation est gardée sur l'appareil.
 * Utilise les fonctions globales de index.html (B, $, esc, fmt, pct, dfr, isNum, cssv, niceMax, ticks, barPath, catBadge, planSvg, today). */
(function () {
  'use strict';
  var LS = 'conso_simulation';
  var SIM = { pret: false, base: null, X: null, halls: {}, surfManuelle: false };

  /* ---------- données de base : tous les salons calculés (toutes années) et météo jour par jour ---------- */
  function base() {
    if (SIM.base && SIM.baseB === B) return SIM.base;
    var X = M.tousCalcules(CONSO_FB.D), P = B.params, auj = today();
    var meteo = X.meteo || {}, parAn = {};
    Object.keys(meteo).forEach(function (d) {
      var m = meteo[d]; if (!isNum(m.tx) || !isNum(m.tn)) return;
      (parAn[d.slice(0, 4)] = parAn[d.slice(0, 4)] || {})[d.slice(5)] = (m.tx + m.tn) / 2;
    });
    var annees = Object.keys(parAn).sort().filter(function (a) { return Object.keys(parAn[a]).length >= 300; });
    // salons mesurés (terminés, CVC relevé)
    var mes = X.tous.filter(function (s) {
      var o = s.ind; return o && s.fin && s.fin < auj && o.jours > 0 && o.surfaceLouee > 0 && o.cvcGaz > 0 && !o.lignesIncompletes && (s.fige === 'OUI' || o.lignesSaisies);
    });
    // autres usages élec (FM + éclairage + autres) par m² et par jour : médiane des salons relevés aux TGBT
    var autres = mes.filter(function (s) { return s.fige !== 'OUI' && s.ind.elec > s.ind.cvc; })
      .map(function (s) { return (s.ind.elec - s.ind.cvc) * 1000 / s.ind.surfaceLouee / s.ind.jours; }).sort(function (a, b) { return a - b; });
    // part du chauffage du modèle couverte par le gaz (salons d'hiver avec gaz, hors halls 4.2 / 4.3 seuls)
    var gz = 0, ch = 0, nG = 0;
    mes.forEach(function (s) {
      var o = s.ind; if (o.categorie !== 'HIVER' || s.sansGaz || !o.prevDetail || !(o.prevDetail.chauffage > 0)) return;
      gz += o.gazChauffage || 0; ch += o.prevDetail.chauffage; nG++;
    });
    var ratioCat = {};
    ['ETE', 'MI'].forEach(function (c) {
      var v = mes.filter(function (s) { return s.ind.categorie === c; }).map(function (s) { return s.ind.cvcGaz * 1000 / s.ind.surfaceLouee / s.ind.jours; }).sort(function (a, b) { return a - b; });
      ratioCat[c] = { r: v.length ? med(v) : '', n: v.length };
    });
    // élec CVC des salons chauffés, par m² et par jour (ventilation, pompes, rooftops élec…) : médiane des salons relevés aux TGBT
    // (les salons repris d'Excel n'ont pas de CVC) ; elle varie peu avec les DJU : le chauffage, lui, est surtout au gaz
    var ecv = mes.filter(function (s) { return s.ind.categorie === 'HIVER' && s.fige !== 'OUI' && s.ind.lignesSaisies && !s.sansGaz; })
      .map(function (s) { return s.ind.cvc * 1000 / s.ind.surfaceLouee / s.ind.jours; }).sort(function (a, b) { return a - b; });
    SIM.base = {
      elecCvcHiver: ecv.length >= 5 ? med(ecv) : '', nElecCvc: ecv.length,
      ratioCat: ratioCat,
      X: X, P: P, parAn: parAn, annees: annees, mesures: mes,
      autresJ: autres.length ? med(autres) : '', nAutres: autres.length,
      partGaz: ch > 0 ? Math.max(0, Math.min(1, gz / ch)) : 0.8, nGaz: nG
    };
    SIM.baseB = B;
    return SIM.base;
  }
  function med(a) { var n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; }
  function jours(d0, d1) { var o = []; for (var n = M.dayNum(d0); n <= M.dayNum(d1); n++) o.push(M.isoFromDayNum(n)); return o; }
  function md(d) { var x = d.slice(5); return x === '02-29' ? '02-28' : x; }

  /* ---------- formulaire ---------- */
  function lire() {
    var g = function (id) { return $(id).value; }, n = function (id) { var v = M.num($(id).value); return v === '' ? '' : v; };
    return {
      nom: g('simNom').trim(), debut: g('simDebut'), fin: g('simFin'), mode: g('simMode'), meteo: g('simMeteo'),
      surface: n('simSurf'), consigne: n('simCons'), t: n('simT'), dju: n('simDJU'), djf: n('simDJF'),
      montage: n('simMont'), prixE: n('simPrixE'), prixG: n('simPrixG'), halls: Object.keys(SIM.halls)
    };
  }
  function sauver(f) { try { f.surfManuelle = SIM.surfManuelle; localStorage.setItem(LS, JSON.stringify(f)); } catch (e) {} }
  function remplir(f) {
    var s = function (id, v) { $(id).value = v === '' || v == null ? '' : String(v).replace('.', ','); };
    $('simNom').value = f.nom || ''; $('simDebut').value = f.debut || ''; $('simFin').value = f.fin || '';
    $('simMode').value = f.mode || ''; s('simCons', f.consigne); s('simT', f.t); s('simDJU', f.dju); s('simDJF', f.djf); s('simMont', f.montage);
    s('simPrixE', f.prixE); s('simPrixG', f.prixG);
    SIM.halls = {}; (f.halls || []).forEach(function (h) { SIM.halls[h] = 1; });
    SIM.surfManuelle = !!f.surfManuelle; s('simSurf', SIM.surfManuelle ? f.surface : '');
    remplirMeteo(f.meteo || 'normale');
  }
  function surfHalls() {
    var t = 0; B.halls.forEach(function (h) { if (SIM.halls[h.hall]) t += h.surface || 0; }); return t;
  }
  function rendreHalls() {
    var t = surfHalls();
    $('simHalls').innerHTML = B.halls.map(function (h) {
      var on = SIM.halls[h.hall];
      return '<span class="chip' + (on ? ' on' : '') + '" data-h="' + esc(h.hall) + '">' + esc(h.hall) + ' <small>' + fmt(h.surface, 0) + '</small></span>';
    }).join('');
    $('simHallsTot').textContent = Object.keys(SIM.halls).length ? fmt(t, 0) + ' m² cochés' : 'aucun hall coché';
    $('simPlan').innerHTML = planSvg(SIM.halls);
    if (!SIM.surfManuelle) $('simSurf').value = t ? String(t) : '';
  }
  function remplirMeteo(v) {
    var Bs = base(), opts = [['normale', 'Normales (moyenne de ' + Bs.annees.length + ' année' + (Bs.annees.length > 1 ? 's' : '') + ' de météo)'],
      ['froide', 'Année la plus froide sur ces dates'], ['chaude', 'Année la plus chaude sur ces dates']];
    Bs.annees.slice().reverse().forEach(function (a) { opts.push(['an:' + a, 'Météo réelle de ' + a + ' (mêmes jours)']); });
    opts.push(['temp', 'Température extérieure moyenne saisie'], ['dju', 'DJU et DJF par jour saisis']);
    $('simMeteo').innerHTML = opts.map(function (o) { return '<option value="' + o[0] + '">' + esc(o[1]) + '</option>'; }).join('');
    $('simMeteo').value = opts.some(function (o) { return o[0] === v; }) ? v : 'normale';
    afficherChampsMeteo();
  }
  function afficherChampsMeteo() {
    var v = $('simMeteo').value;
    $('simTBox').style.display = v === 'temp' ? '' : 'none';
    $('simDJUBox').style.display = v === 'dju' ? '' : 'none';
    $('simDJFBox').style.display = v === 'dju' ? '' : 'none';
  }
  function listeSalons() {
    var Bs = base(), l = Bs.X.tous.filter(function (s) { return s.debut && s.halls; }).slice().sort(function (a, b) { return a.debut < b.debut ? 1 : -1; });
    $('simDepuis').innerHTML = '<option value="">— Reprendre un salon existant —</option>' + l.map(function (s) {
      return '<option value="' + esc(s.id) + '">' + esc(s.salon) + ' · ' + dfr(s.debut) + '</option>';
    }).join('');
  }
  function reprendre(id) {
    var s = base().X.tous.filter(function (x) { return x.id === id; })[0]; if (!s) return;
    var auj = today(), d0 = s.debut, d1 = s.fin || s.debut, k = 0;
    // salon passé : mêmes dates l'année suivante (ou celle d'après), pour simuler la prochaine édition
    while (d0 < auj && k < 5) { d0 = plusUnAn(d0); d1 = plusUnAn(d1); k++; }
    var cons = B.params.consignesFroid && B.params.consignesFroid[s.id];
    remplir({ nom: s.salon + (k ? ' ' + d0.slice(0, 4) : ''), debut: d0, fin: d1, mode: s.mode || '', meteo: $('simMeteo').value, consigne: cons === undefined ? '' : cons,
      halls: s.halls.split(/\s*,\s*/).filter(String), montage: $('simMont').value, prixE: M.num($('simPrixE').value), prixG: M.num($('simPrixG').value) });
    rendreHalls(); calculer();
    toast(k ? 'Dates décalées de ' + k + ' an' + (k > 1 ? 's' : '') + ' : à ajuster' : 'Salon repris');
  }
  function plusUnAn(d) { var a = +d.slice(0, 4) + 1, r = d.slice(5); if (r === '02-29') r = '02-28'; return a + '-' + r; }

  /* ---------- météo du scénario : T moyenne, DJU, DJF par jour ---------- */
  function meteoScenario(f, J, P, seuil) {
    var Bs = base(), djuT = function (t) { return Math.max(0, P.baseDJU - t); }, djfT = function (t) { return Math.max(0, t - seuil); };
    var src = '', annee = '';
    if (f.meteo === 'temp') {
      if (!isNum(f.t)) return { err: 'Saisir la température extérieure moyenne.' };
      return { src: 'T moyenne saisie : ' + fmt(f.t, 1) + ' °C', jours: J.map(function (d) { return { d: d, t: f.t, dju: djuT(f.t), djf: djfT(f.t) }; }) };
    }
    if (f.meteo === 'dju') {
      if (!isNum(f.dju) && !isNum(f.djf)) return { err: 'Saisir les DJU et / ou les DJF par jour.' };
      return { src: 'DJU et DJF saisis', jours: J.map(function (d) { return { d: d, t: '', dju: Math.max(0, f.dju || 0), djf: Math.max(0, f.djf || 0) }; }) };
    }
    if (!Bs.annees.length) return { err: 'Pas encore assez de météo dans l\'appli (onglet Météo).' };
    var tAn = function (a, d) { var v = Bs.parAn[a] && Bs.parAn[a][md(d)]; return isNum(v) ? v : null; };
    if (f.meteo === 'normale') {
      // normales lissées : tous les jours des années de météo, à ± 3 jours de la même date
      return { src: 'Normales ' + Bs.annees[0] + '–' + Bs.annees[Bs.annees.length - 1] + ' (moyenne des jours à ± 3 jours de la date, ' + Bs.annees.length + ' an' + (Bs.annees.length > 1 ? 's' : '') + ')',
        jours: J.map(function (d) {
          var n = 0, st = 0, sdju = 0, sdjf = 0, dn = M.dayNum(d);
          for (var k = -3; k <= 3; k++) {
            var x = M.isoFromDayNum(dn + k);
            Bs.annees.forEach(function (a) { var t = tAn(a, x); if (t === null) return; n++; st += t; sdju += djuT(t); sdjf += djfT(t); });
          }
          return n ? { d: d, t: st / n, dju: sdju / n, djf: sdjf / n } : { d: d, t: '', dju: 0, djf: 0, manque: 1 };
        }) };
    }
    // années complètes sur ces dates
    var cand = Bs.annees.map(function (a) {
      var ts = J.map(function (d) { return tAn(a, d); });
      return ts.every(function (t) { return t !== null; }) ? { a: a, ts: ts, moy: ts.reduce(function (x, y) { return x + y; }, 0) / ts.length } : null;
    }).filter(Boolean);
    if (f.meteo === 'froide' || f.meteo === 'chaude') {
      if (!cand.length) return { err: 'Aucune année de météo complète sur ces dates.' };
      cand.sort(function (x, y) { return x.moy - y.moy; });
      var c = f.meteo === 'froide' ? cand[0] : cand[cand.length - 1];
      annee = c.a; src = 'Année la plus ' + (f.meteo === 'froide' ? 'froide' : 'chaude') + ' sur ces dates : ' + c.a + ' (T moy. ' + fmt(c.moy, 1) + ' °C ; ' + cand.length + ' années comparées)';
      return { src: src, annee: annee, jours: J.map(function (d, i) { return { d: d, t: c.ts[i], dju: djuT(c.ts[i]), djf: djfT(c.ts[i]) }; }) };
    }
    if (f.meteo.indexOf('an:') === 0) {
      annee = f.meteo.slice(3); var manque = 0;
      var jj = J.map(function (d) { var t = tAn(annee, d); if (t === null) { manque++; return { d: d, t: '', dju: 0, djf: 0, manque: 1 }; } return { d: d, t: t, dju: djuT(t), djf: djfT(t) }; });
      if (manque === J.length) return { err: 'Pas de météo de ' + annee + ' sur ces dates.' };
      return { src: 'Météo réelle de ' + annee + ' sur les mêmes jours' + (manque ? ' (' + manque + ' j sans météo, comptés sans DJU ni DJF)' : ''), annee: annee, jours: jj };
    }
    return { err: 'Scénario météo inconnu.' };
  }

  /* ---------- calcul ---------- */
  function calculer() {
    var f = lire(); sauver(f);
    var out = $('simRes'), P = B.params, Bs = base();
    if (!f.debut || !f.fin) { out.innerHTML = '<div class="empty">Choisir les dates d\'exploitation du salon.</div>'; return; }
    if (f.fin < f.debut) { out.innerHTML = '<div class="banner warn">La date de fin est avant la date de début.</div>'; return; }
    var S = isNum(f.surface) && f.surface > 0 ? f.surface : surfHalls();
    if (!(S > 0)) { out.innerHTML = '<div class="empty">Cocher les halls utilisés (ou saisir une surface).</div>'; return; }
    var J = jours(f.debut, f.fin);
    if (J.length > 120) { out.innerHTML = '<div class="banner warn">Période trop longue (' + J.length + ' jours) : 120 jours au plus.</div>'; return; }
    var seuil = isNum(f.consigne) ? f.consigne : P.seuilDJF;
    var W = meteoScenario(f, J, P, seuil);
    if (W.err) { out.innerHTML = '<div class="banner warn">' + esc(W.err) + '</div>'; return; }
    var Mo = P.modele || { a: P.prevSocle, b: P.coeffPrev, c: P.prevClim, source: 'MANUEL' };
    if (!(Mo.a || Mo.b || Mo.c)) { out.innerHTML = '<div class="banner warn">Le modèle de prévision n\'est pas encore calé (Réglages › Prévision).</div>'; return; }
    var n = J.length, sDju = 0, sDjf = 0, sT = 0, nT = 0;
    W.jours.forEach(function (j) { sDju += j.dju; sDjf += j.djf; if (isNum(j.t)) { sT += j.t; nT++; } });
    var djuJ = sDju / n, djfJ = sDjf / n;
    // catégorie d'après la météo (mêmes seuils que les salons) ; le mode choisi la remplace
    var saison = djuJ >= P.seuilHiver && djuJ >= djfJ ? 'HIVER' : djfJ >= P.seuilEte ? 'ETE' : 'MI';
    var cat = f.mode || saison;
    // postes du modèle selon le mode (comme les salons : pas de chauffage en été ni en mi-saison, ni de rafraîchissement en mi-saison)
    var avecCh = cat === 'HIVER', avecClim = cat === 'ETE' || (cat === 'HIVER' && !f.mode);
    var k = S / 1000;   // kWh/m² → MWh
    var tot = { socle: 0, ch: 0, clim: 0 };
    W.jours.forEach(function (j) {
      j.socle = (Mo.a || 0) * k; j.ch = avecCh ? (Mo.b || 0) * j.dju * k : 0; j.clim = avecClim ? (Mo.c || 0) * j.djf * k : 0;
      j.tot = j.socle + j.ch + j.clim; tot.socle += j.socle; tot.ch += j.ch; tot.clim += j.clim;
    });
    var prevModele = tot.socle + tot.ch + tot.clim, prev = prevModele, meth = { type: 'modele' };
    // été et mi-saison : la clim dépend surtout du salon (apports internes, consigne), pas des DJF ; le modèle se trompe.
    // On part de la conso mesurée par m² et par jour : édition précédente (si elle n'était pas chauffée), sinon médiane des salons mesurés du même mode.
    var C0 = listeComp({ f: f, S: S, cat: cat });
    if (cat === 'ETE') {   // mi-saison : modèle, socle seul (pas de chauffage ni de rafraîchissement)
      var ed = C0.ed && C0.ed.ind.categorie && C0.ed.ind.categorie !== 'HIVER' ? C0.ed : null, rat = '', med0 = Bs.ratioCat[cat];
      if (ed) { rat = ed.ind.cvcGaz * 1000 / ed.ind.surfaceLouee / ed.ind.jours; meth = { type: 'edition', ed: ed, r: rat }; }
      else if (med0 && isNum(med0.r)) { rat = med0.r; meth = { type: 'mediane', r: rat, n: med0.n }; }
      if (isNum(rat)) {
        prev = rat * S * n / 1000;
        // répartition par jour : comme le modèle (jours plus chauds = un peu plus), total = estimation mesurée
        var poids = W.jours.map(function (j) { return j.tot > 0 ? j.tot : 0; }), sp = poids.reduce(function (a, b) { return a + b; }, 0);
        tot = { socle: 0, ch: 0, clim: 0 };
        W.jours.forEach(function (j, i) {
          var t = sp > 0 ? prev * poids[i] / sp : prev / n, so = cat === 'ETE' ? Math.min(j.socle, t) : t;
          j.socle = so; j.ch = 0; j.clim = t - so; j.tot = t; tot.socle += so; tot.clim += t - so;
        });
      }
    }
    // part de gaz : chauffage des halls hors 4.2 / 4.3 (chauffés à l'électricité)
    var hs = f.halls, surfH = surfHalls(), surfGaz = 0;
    B.halls.forEach(function (h) { if (SIM.halls[h.hall] && !/(^|\D)4\.[23](\D|$)/.test(h.hall)) surfGaz += h.surface || 0; });
    var fracGaz = hs.length ? (surfH > 0 ? surfGaz / surfH : 0) : 1;
    // hiver : élec CVC mesurée par m² et par jour, le reste du total CVC + gaz est du gaz (halls 4.2 / 4.3 : tout à l'électricité)
    var gaz, elecCvcSrc = '';
    if (cat === 'HIVER' && isNum(Bs.elecCvcHiver)) { gaz = Math.max(0, prev - Bs.elecCvcHiver * S * n / 1000) * fracGaz; elecCvcSrc = 'mesure'; }
    else gaz = tot.ch * Bs.partGaz * fracGaz;
    var elecCvc = prev - gaz;
    // clim : élec CVC = auxiliaires (comme en hiver, ventilation, pompes…) + groupes froid ; estimation, les TGBT ne les séparent pas
    var froidAux = cat === 'ETE' && isNum(Bs.elecCvcHiver) ? { aux: Math.min(elecCvc, Bs.elecCvcHiver * S * n / 1000) } : null;
    if (froidAux) froidAux.froid = elecCvc - froidAux.aux;
    var autres = isNum(Bs.autresJ) ? Bs.autresJ * S * n / 1000 : '';
    var elecHalls = elecCvc + (isNum(autres) ? autres : 0);
    var montJ = isNum(f.montage) && f.montage > 0 ? f.montage : 0;
    var montElec = montJ && isNum(Bs.autresJ) ? Bs.autresJ * S * montJ / 1000 : 0;   // montage / démontage : halls non chauffés, élec hors CVC
    var total = elecHalls + gaz + montElec;
    var co2 = (elecHalls + montElec) * P.carboneElec + gaz * P.carboneGaz;   // MWh × kg/kWh = t
    var ecm = meth.type === 'modele' ? Mo.ecartMedian : '';
    var cout = (isNum(f.prixE) ? (elecHalls + montElec) * f.prixE : 0) + (isNum(f.prixG) ? gaz * f.prixG : 0);
    var R = { froidAux: froidAux, elecCvcSrc: elecCvcSrc, prevModele: prevModele, meth: meth, avecCh: avecCh, avecClim: avecClim, f: f, S: S, n: n, W: W, djuJ: djuJ, djfJ: djfJ, tMoy: nT ? sT / nT : '', saison: saison, cat: cat, tot: tot, prev: prev, gaz: gaz, elecCvc: elecCvc,
      autres: autres, total: total, co2: co2, ecm: ecm, montJ: montJ, montElec: montElec, cout: cout, Mo: Mo, seuil: seuil, fracGaz: fracGaz };
    R.comp = C0;
    R.edCorr = R.comp.ed ? corrige(R.comp.ed, R) : '';
    SIM.R = R;
    afficher(R);
  }

  /* ---------- affichage ---------- */
  function afficher(R) {
    var P = B.params, Bs = base(), f = R.f, h = '';
    var mw = function (v, d) { return isNum(v) ? fmt(v, d == null ? (Math.abs(v) >= 100 ? 0 : 1) : d) + ' MWh' : '—'; };
    var fourch = isNum(R.ecm) && R.ecm > 0 ? '<div class="small muted">fourchette habituelle ± ' + Math.round(R.ecm * 100) + ' % : ' + fmt(R.prev * (1 - R.ecm), 0) + ' à ' + fmt(R.prev * (1 + R.ecm), 0) + ' MWh</div>' : '';
    h += '<div class="kpis">' +
      kpi(mw(R.prev), 'Total CVC + gaz prévu' + (R.meth.type === 'edition' ? ' <div class="small muted">d\'après ' + esc(R.meth.ed.salon) + ' (' + dfr(R.meth.ed.debut) + ') : ' + fmt(R.meth.r, 3) + ' kWh/m²/j mesurés</div>' : R.meth.type === 'mediane' ? ' <div class="small muted">médiane de ' + R.meth.n + ' salons mesurés : ' + fmt(R.meth.r, 3) + ' kWh/m²/j</div>' : fourch)) +
      (isNum(R.edCorr) && R.meth.type === 'modele' ? kpi(mw(R.edCorr), 'D\'après l\'édition précédente (' + esc(R.comp.ed.salon) + ', ' + dfr(R.comp.ed.debut) + '), corrigé de la météo') : '') +
      kpi(mw(R.total), 'Énergie totale estimée (élec halls + gaz' + (R.montJ ? ' + montage' : '') + ')') +
      kpi(isNum(R.co2) ? fmt(R.co2, R.co2 >= 10 ? 1 : 2) + ' t' : '—', 'CO₂e de l\'énergie') +
      kpi(fmt(R.prev * 1000 / R.S / R.n, 3), 'kWh / m² / jour (CVC + gaz)') +
      (R.cout ? kpi(fmt(R.cout, 0) + ' €', 'Coût énergie estimé') : '') + '</div>';
    var tag = R.f.mode ? catBadge(R.cat, true) + ' <span class="muted small">(choisi ; d\'après la météo : ' + esc((M.CATEGORIES[R.saison].mode || '').toLowerCase()) + ')</span>' : catBadge(R.cat, true) + ' <span class="muted small">(d\'après la météo)</span>';
    var L = [
      ['Salon', esc(f.nom || 'Simulation') + ' · ' + dfr(f.debut) + ' → ' + dfr(f.fin)],
      ['Jours d\'exploitation', fmt(R.n, 0)], ['Surface', fmt(R.S, 0) + ' m²' + (f.halls.length ? ' <span class="muted" style="font-weight:400">(' + f.halls.length + ' hall' + (f.halls.length > 1 ? 's' : '') + ')</span>' : '')],
      ['Mode', tag],
      ['T extérieure moyenne', isNum(R.tMoy) ? fmt(R.tMoy, 1) + ' °C' : '—'],
      ['DJU (base ' + fmt(P.baseDJU, 0) + ' °C)', fmt(R.djuJ * R.n, 1) + ' <span class="muted" style="font-weight:400">· ' + fmt(R.djuJ, 2) + ' / jour</span>'],
      ['DJF (consigne ' + fmt(R.seuil, 1) + ' °C)', fmt(R.djfJ * R.n, 1) + ' <span class="muted" style="font-weight:400">· ' + fmt(R.djfJ, 2) + ' / jour</span>'],
      ['Estimation', R.meth.type === 'modele' ? 'Modèle de prévision <span class="muted" style="font-weight:400">(hiver : socle + chauffage × DJU)</span>'
        : (R.meth.type === 'edition' ? 'Édition précédente mesurée' : 'Médiane des salons mesurés du même mode') + ' <span class="muted" style="font-weight:400">(' + fmt(R.meth.r, 3) + ' kWh/m²/j × surface × jours ; en clim la conso dépend surtout du salon, pas de la météo)</span>'],
      ['Modèle de prévision' + (R.meth.type === 'modele' ? '' : ' <span class="muted" style="font-weight:400">(pour comparer)</span>'), mw(R.prevModele)]
    ];
    var mu = function (t) { return ' <span class="muted" style="font-weight:400">' + t + '</span>'; };
    var totCvc = ['= Total CVC + gaz', '<b>' + mw(R.prev) + '</b>'];
    // même total, découpé de deux façons : par poste (à quoi sert l'énergie) et par énergie (gaz ou électricité)
    var Poste = [['Socle' + mu('ventilation, pompes, auxiliaires'), mw(R.tot.socle)], ['Chauffage', mw(R.tot.ch)], ['Rafraîchissement', mw(R.tot.clim)], totCvc];
    var Energie = [['Gaz' + mu('chaudières et rooftops du hall 7'), mw(R.gaz) + (R.fracGaz === 0 ? '<div class="muted" style="font-weight:400;font-size:12px">halls 4.2 / 4.3 : chauffage électrique</div>' : R.fracGaz < 1 ? '<div class="muted" style="font-weight:400;font-size:12px">hors halls 4.2 / 4.3 (électriques)</div>' : '')],
      ['Électricité CVC' + mu(R.elecCvcSrc === 'mesure' ? 'ventilation, pompes, rooftops… (mesurée sur les salons chauffés)' : R.froidAux ? 'auxiliaires + groupes froid' : 'socle + chauffage et rafraîchissement électriques'), mw(R.elecCvc) +
        (R.froidAux ? '<div class="muted" style="font-weight:400;font-size:12px">dont auxiliaires ≈ ' + mw(R.froidAux.aux) + ' (comme en chauffage : ' + fmt(Bs.elecCvcHiver, 3) + ' kWh/m²/j)<br>dont groupes froid ≈ ' + mw(R.froidAux.froid) + ' (estimation)</div>' : '')], totCvc];
    var Elec = [['Électricité CVC', mw(R.elecCvc)], ['Autres usages élec' + mu('force motrice, éclairage, autres'), mw(R.autres)],
      ['= Électricité des halls', '<b>' + mw(R.elecCvc + (isNum(R.autres) ? R.autres : 0)) + '</b>']];
    if (R.montJ) Elec.push(['Montage / démontage' + mu(fmt(R.montJ, 0) + ' j, élec hors CVC'), mw(R.montElec)]);
    var bloc = function (titre, l) { return '<h3 style="margin:14px 0 6px;font-size:14px">' + titre + '</h3><div class="res">' + l.map(function (r) { return '<div><div class="l">' + r[0] + '</div><div class="v">' + r[1] + '</div></div>'; }).join('') + '</div>'; };
    h += '<div class="card"><h2>Résultat</h2><div class="res">' + L.map(function (r) { return '<div><div class="l">' + r[0] + '</div><div class="v">' + r[1] + '</div></div>'; }).join('') + '</div>' +
      bloc('CVC + gaz par poste', Poste) + bloc('CVC + gaz par énergie', Energie) + bloc('Électricité des halls', Elec) +
      '<div class="small muted" style="margin-top:10px">Météo : ' + esc(R.W.src) + '. Modèle ' + (R.Mo.source === 'AUTO' ? 'calé sur ' + (R.Mo.n || '?') + ' salons mesurés' : 'saisi dans les Réglages') +
      ' : ' + fmt(R.Mo.a || 0, 3) + ' kWh/m²/j + ' + fmt(R.Mo.b || 0, 4) + ' × DJU + ' + fmt(R.Mo.c || 0, 4) + ' × DJF. ' +
      (R.elecCvcSrc === 'mesure' ? 'Élec CVC des salons chauffés : ' + fmt(Bs.elecCvcHiver, 3) + ' kWh/m²/j (médiane de ' + Bs.nElecCvc + ' salons relevés aux TGBT), le reste du CVC + gaz est du gaz. '
        : R.gaz > 0 ? 'Le gaz couvre ' + Math.round(Bs.partGaz * 100) + ' % du chauffage' + (Bs.nGaz ? ' (' + Bs.nGaz + ' salons d\'hiver)' : ' (valeur par défaut)') + '. ' : '') +
      (isNum(Bs.autresJ) ? 'Autres usages élec : ' + fmt(Bs.autresJ, 3) + ' kWh/m²/j (médiane de ' + Bs.nAutres + ' salons). ' : '') +
      'Le gaz des cuisines et des bureaux n\'est pas compté.</div></div>';
    // graphique jour par jour
    h += '<div class="card"><h2>Jour par jour (MWh)</h2><div class="legend"><span><i style="background:' + cssv('--line-2') + '"></i>Socle</span><span><i style="background:' + cssv('--s1') + '"></i>Chauffage</span><span><i style="background:' + cssv('--s2') + '"></i>Rafraîchissement</span><span><i style="background:' + cssv('--text-2') + ';height:2px;vertical-align:3px"></i>T ext. moyenne</span></div><div class="chartbox" id="simChart" style="height:auto"></div>' +
      '<details style="margin-top:8px"><summary class="small" style="cursor:pointer">Détail par jour</summary><div class="tablewrap"><table><thead><tr><th style="text-align:left">Jour</th><th>T moy.</th><th>DJU</th><th>DJF</th><th>Socle</th><th>Chauffage</th><th>Rafraîch.</th><th>Total</th></tr></thead><tbody>' +
      R.W.jours.map(function (j) { return '<tr><td style="text-align:left">' + jourTxt(j.d) + '</td><td>' + (isNum(j.t) ? fmt(j.t, 1) : '—') + '</td><td>' + fmt(j.dju, 1) + '</td><td>' + fmt(j.djf, 1) + '</td><td>' + fmt(j.socle, 1) + '</td><td>' + fmt(j.ch, 1) + '</td><td>' + fmt(j.clim, 1) + '</td><td><b>' + fmt(j.tot, 1) + '</b></td></tr>'; }).join('') +
      '</tbody></table></div></details></div>';
    // comparaison des scénarios météo
    h += '<div class="card"><h2>Selon la météo</h2><div class="small muted" style="margin-bottom:6px">Mêmes halls, mêmes dates, même mode : seule la météo change. En clim, l\'estimation part de la conso mesurée et ne dépend pas de la météo ; la colonne Modèle montre l\'effet des DJF.</div><div class="tablewrap" id="simScen"></div></div>';
    // salons comparables
    h += '<div class="card"><h2>Salons mesurés comparables</h2><div class="small muted" style="margin-bottom:6px">Même mode, dates et surface proches. « Ramené m² × jours » : leur conso par m² et par jour × la surface et les jours simulés, sans tenir compte de la météo. « Corrigé de la météo » : leur conso réelle × prévision de la simulation ÷ prévision du modèle pour ce salon (sa météo, sa consigne, sa surface, ses jours) : bouge avec le scénario météo.</div><div class="tablewrap" id="simComp"></div></div>';
    $('simRes').innerHTML = h;
    graphique(R);
    scenarios(R);
    comparables(R);
  }
  function kpi(v, l) { return '<div class="kpi"><div class="v">' + v + '</div><div class="l">' + l + '</div></div>'; }
  function jourTxt(d) { var j = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'][new Date(d + 'T12:00:00').getDay()]; return j + ' ' + dfr(d); }

  function graphique(R) {
    var box = $('simChart'); if (!box) return;
    var Wd = box.clientWidth || 600, H = 220, l = 40, r = 36, t = 10, b = 26, pw = Wd - l - r, ph = H - t - b, n = R.W.jours.length;
    var vmax = niceMax(Math.max.apply(null, R.W.jours.map(function (j) { return j.tot; })) || 1), tk = ticks(0, vmax, 4); vmax = tk[tk.length - 1];
    var ts = R.W.jours.map(function (j) { return j.t; }).filter(isNum), tmin = ts.length ? Math.floor(Math.min.apply(null, ts) / 5) * 5 : 0, tmax = ts.length ? Math.ceil(Math.max.apply(null, ts) / 5) * 5 : 10;
    if (tmax === tmin) tmax = tmin + 5;
    var Y = function (v) { return t + ph - v / vmax * ph; }, YT = function (v) { return t + ph - (v - tmin) / (tmax - tmin) * ph; };
    var bw = Math.max(2, Math.min(36, pw / n * 0.7)), X = function (i) { return l + (i + 0.5) * pw / n; }, g = '';
    tk.forEach(function (v) { g += '<line class="grid" x1="' + l + '" x2="' + (l + pw) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/><text x="' + (l - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + v.toLocaleString('fr-FR') + '</text>'; });
    if (ts.length) [tmin, tmax].forEach(function (v) { g += '<text x="' + (l + pw + 6) + '" y="' + (YT(v) + 4) + '">' + v + ' °C</text>'; });
    var pas = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(pw / 46))));
    R.W.jours.forEach(function (j, i) {
      var x = X(i) - bw / 2, y0 = Y(0), parts = [[j.socle, cssv('--line-2')], [j.ch, cssv('--s1')], [j.clim, cssv('--s2')]];
      parts.forEach(function (p) { if (!(p[0] > 0)) return; var hh = p[0] / vmax * ph; g += '<rect x="' + x + '" y="' + (y0 - hh) + '" width="' + bw + '" height="' + hh + '" fill="' + p[1] + '"><title>' + jourTxt(j.d) + ' : ' + fmt(j.tot, 1) + ' MWh' + (isNum(j.t) ? ' · ' + fmt(j.t, 1) + ' °C' : '') + '</title></rect>'; y0 -= hh; });
      if (i % pas === 0) g += '<text x="' + X(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + j.d.slice(8) + '/' + j.d.slice(5, 7) + '</text>';
    });
    var pts = R.W.jours.map(function (j, i) { return isNum(j.t) ? X(i) + ',' + YT(j.t) : null; }).filter(Boolean);
    if (pts.length > 1) g += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + cssv('--text-2') + '" stroke-width="2"/>';
    else if (pts.length === 1) g += '<circle cx="' + pts[0].split(',')[0] + '" cy="' + pts[0].split(',')[1] + '" r="3" fill="' + cssv('--text-2') + '"/>';
    box.innerHTML = '<svg viewBox="0 0 ' + Wd + ' ' + H + '" width="100%" height="' + H + '">' + g + '</svg>';
  }

  /** Même simulation pour chaque scénario météo disponible (normales, extrêmes, années réelles) */
  function scenarios(R) {
    var Bs = base(), P = B.params, f = R.f, J = R.W.jours.map(function (j) { return j.d; });
    var lst = [['normale', 'Normales'], ['froide', 'Année la plus froide'], ['chaude', 'Année la plus chaude']].concat(Bs.annees.slice().reverse().map(function (a) { return ['an:' + a, 'Météo ' + a]; }));
    var k = R.S / 1000, avecCh = R.avecCh, avecClim = R.avecClim;
    var rows = lst.map(function (s) {
      var W = meteoScenario(Object.assign({}, f, { meteo: s[0] }), J, P, R.seuil); if (W.err) return '';
      if (W.jours.some(function (j) { return j.manque; })) return '';
      var dju = 0, djf = 0, st = 0; W.jours.forEach(function (j) { dju += j.dju; djf += j.djf; st += j.t; });
      var vm = R.Mo.a * k * J.length + (avecCh ? R.Mo.b * dju * k : 0) + (avecClim ? R.Mo.c * djf * k : 0);
      var v = R.meth.type === 'modele' ? vm : R.prev;   // été / mi-saison : estimation mesurée, indépendante de la météo
      var lib = s[1] + (W.annee && s[0].indexOf('an:') !== 0 ? ' (' + W.annee + ')' : '');
      return '<tr' + (s[0] === f.meteo ? ' style="font-weight:650"' : '') + '><td style="text-align:left">' + esc(lib) + '</td><td>' + fmt(st / J.length, 1) + '</td><td>' + fmt(dju, 0) + '</td><td>' + fmt(djf, 0) + '</td><td>' + fmt(v, v >= 100 ? 0 : 1) + '</td><td>' + (R.prev > 0 ? pct(v / R.prev - 1) : '—') + '</td>' + (R.meth.type === 'modele' ? '' : '<td>' + fmt(vm, vm >= 100 ? 0 : 1) + '</td>') + '</tr>';
    }).join('');
    $('simScen').innerHTML = rows ? '<table><thead><tr><th style="text-align:left">Météo</th><th>T moy. °C</th><th>DJU</th><th>DJF</th><th>CVC + gaz (MWh)</th><th>vs simulation</th>' + (R.meth.type === 'modele' ? '' : '<th>Modèle (MWh)</th>') + '</tr></thead><tbody>' + rows + '</tbody></table>' : '<div class="empty">Pas de météo complète sur ces dates.</div>';
  }

  /** Salons mesurés comparables (même mode, dates et surface proches) et édition précédente (d'après le nom) */
  function listeComp(R) {
    var Bs = base(), f = R.f, doy = function (d) { var x = new Date(d + 'T12:00:00'); return (x - new Date(x.getFullYear(), 0, 0)) / 864e5; };
    var d0 = doy(f.debut), ed = null;
    if (f.nom) { try { ed = M.editionPrecedente({ id: '__sim', salon: f.nom, debut: f.debut }, Bs.mesures); } catch (e) { ed = null; } }
    var l = Bs.mesures.filter(function (s) { return s.ind.categorie === R.cat; }).map(function (s) {
      var dd = Math.abs(((doy(s.debut) - d0) % 365 + 365 + 182) % 365 - 182);
      return { s: s, sc: Math.abs(Math.log(s.ind.surfaceLouee / R.S)) * 1.5 + dd / 45 };
    }).sort(function (a, b) { return a.sc - b.sc; }).slice(0, 6).map(function (x) { return x.s; });
    if (ed && l.indexOf(ed) < 0) l.unshift(ed);
    return { l: l, ed: ed };
  }
  /** Conso réelle d'un salon mesuré corrigée de la météo, de la surface et des jours :
   *  réel × prévision de la simulation / prévision du modèle pour ce salon (sa météo, sa consigne, sa surface, ses jours),
   *  avec les mêmes postes (chauffage / rafraîchissement) que la simulation. */
  function corrige(s, R) {
    var o = s.ind, d = o.prevModeleDetail || o.prevDetail;
    if (!d || !(o.cvcGaz > 0)) return '';
    var pc = d.socle + (R.avecCh ? d.chauffage : 0) + (R.avecClim ? d.clim : 0);
    return pc > 0 && R.prevModele > 0 ? o.cvcGaz * R.prevModele / pc : '';
  }
  function comparables(R) {
    var C = R.comp || listeComp(R), l = C.l, ed = C.ed;
    if (!l.length) { $('simComp').innerHTML = '<div class="empty">Aucun salon mesuré dans ce mode.</div>'; return; }
    $('simComp').innerHTML = '<table><thead><tr><th style="text-align:left">Salon</th><th>Dates</th><th>Jours</th><th>m²</th><th>T ext.</th><th>CVC + gaz réel (MWh)</th><th>kWh/m²/j</th><th>Ramené m² × jours</th><th>Corrigé de la météo</th></tr></thead><tbody>' +
      l.map(function (s) {
        var o = s.ind, r = o.cvcGaz * 1000 / o.surfaceLouee / o.jours, v = r * R.S * R.n / 1000, c = corrige(s, R);
        return '<tr' + (s === ed ? ' style="background:var(--accent-soft)"' : '') + '><td style="text-align:left">' + esc(s.salon) + (s === ed ? ' <span class="badge info">édition précédente</span>' : '') + '</td><td>' + dfr(s.debut) + '</td><td>' + fmt(o.jours, 0) + '</td><td>' + fmt(o.surfaceLouee, 0) + '</td><td>' + (isNum(o.tmoyExt) ? fmt(o.tmoyExt, 1) + ' °C' : '—') + '</td><td>' + fmt(o.cvcGaz, o.cvcGaz >= 100 ? 0 : 1) + '</td><td>' + fmt(r, 3) + '</td><td>' + fmt(v, v >= 100 ? 0 : 1) + ' MWh</td><td><b>' + (isNum(c) ? fmt(c, c >= 100 ? 0 : 1) + ' MWh' : '—') + '</b></td></tr>';
      }).join('') + '</tbody></table>';
  }

  /* ---------- ouverture de l'onglet ---------- */
  function ouvrir() {
    if (!B) return;
    try { base(); } catch (e) { console.warn(e); $('simRes').innerHTML = '<div class="banner warn">Simulation indisponible : ' + esc(e.message || e) + '</div>'; return; }
    if (!SIM.pret) {
      SIM.pret = true;
      var f = null; try { f = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) {}
      remplirMeteo('normale');
      if (f) remplir(f);
      listeSalons(); rendreHalls();
      var maj = function () { calculer(); };
      ['simNom', 'simDebut', 'simFin', 'simMode', 'simCons', 'simT', 'simDJU', 'simDJF', 'simMont', 'simPrixE', 'simPrixG'].forEach(function (id) { $(id).addEventListener('change', maj); });
      $('simMeteo').addEventListener('change', function () { afficherChampsMeteo(); calculer(); });
      $('simDebut').addEventListener('change', function () { if (!$('simFin').value || $('simFin').value < $('simDebut').value) $('simFin').value = $('simDebut').value; calculer(); });
      $('simSurf').addEventListener('change', function () { SIM.surfManuelle = $('simSurf').value.trim() !== ''; rendreHalls(); calculer(); });
      var bascule = function (h) { if (SIM.halls[h]) delete SIM.halls[h]; else SIM.halls[h] = 1; rendreHalls(); calculer(); };
      $('simHalls').addEventListener('click', function (e) { var c = e.target.closest('.chip'); if (c) bascule(c.dataset.h); });
      $('simPlan').addEventListener('click', function (e) { var p = e.target.closest('[data-h]'); if (p) bascule(p.getAttribute('data-h')); });
      $('simDepuis').addEventListener('change', function () { var v = this.value; this.value = ''; if (v) reprendre(v); });
      $('simRaz').addEventListener('click', function () { SIM.surfManuelle = false; remplir({ meteo: 'normale' }); rendreHalls(); calculer(); });
      $('simSurfAuto').addEventListener('click', function () { SIM.surfManuelle = false; rendreHalls(); calculer(); });
    } else { listeSalons(); rendreHalls(); }
    calculer();
  }
  window.SIMU = { ouvrir: ouvrir, reset: function () { SIM.base = null; } };
})();
