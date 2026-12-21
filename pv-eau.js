/* Consommations Halls – photovoltaïque et synthèse eau, sans script Google (depuis déc. 2026).
 *
 * PV : Firestore ConsoPV
 *   ConsoPV/{AAAA}   { j: { 'AAAA-MM-JJ': { inj, park, h43, ptr:[4], si, sp, sh } },   (kWh ; s* = source)
 *                      m: { 'AAAA-MM': { h43, idxDeb, idxFin, comm } } }               (saisie mensuelle hall 4.3)
 *   ConsoPV/indispo  { l: { clé: { debut, fin, type, source, maj } } }                 (debut / fin : 'AAAA-MM-JJ HH:MM')
 * Eau : relevés de l'appli Relevés compteurs (Firestore CptCompteurs), même calcul que l'ancien script Eau.gs.
 *
 * Branché par donnees.js : window.CONSO_PV.init(ctx) avec ctx = { F, db, D, ecrireSession(fn), onSnap }.
 */
(function () {
  'use strict';
  var MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  var C = null;                                   // contexte donné par donnees.js
  var PV = { j: {}, m: {}, ind: {}, pret: false }; // copie locale de ConsoPV

  function isN(v) { return typeof v === 'number' && isFinite(v); }
  function num(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var s = String(v).replace(/[\s  ]/g, '').replace(',', '.');
    if (s === '') return null;
    var n = Number(s); return isFinite(n) ? n : null;
  }
  function r2(v) { return Math.round(v * 100) / 100; }
  function p2(n) { return ('0' + n).slice(-2); }
  /** Date → 'AAAA-MM-JJ' ; accepte AAAA-MM-JJ, JJ/MM/AAAA, objets Date */
  function jour(x) {
    if (x instanceof Date) return x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate());
    var t = String(x || '').trim(), m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    return m ? m[3] + '-' + p2(+m[2]) + '-' + p2(+m[1]) : '';
  }
  /** Date-heure → 'AAAA-MM-JJ HH:MM' (heure de Paris telle que saisie) */
  function dh(x) {
    if (x instanceof Date) return jour(x) + ' ' + p2(x.getHours()) + ':' + p2(x.getMinutes());
    var t = String(x || '').trim(), d = jour(t);
    if (!d) return '';
    var h = t.match(/[T\s](\d{1,2})[:h](\d{2})/);
    return d + ' ' + (h ? p2(+h[1]) + ':' + h[2] : '00:00');
  }
  function enDate(s) { var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null; }
  function fr(s) { var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] + ' ' + m[4] + ':' + m[5] : String(s || ''); }
  function cleInd(debut, fin, type) { return (debut + '_' + fin + '_' + String(type || '')).replace(/[^0-9A-Za-z_-]/g, '').slice(0, 80); }
  function nbJours(ym) { return new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate(); }

  /* ---------- lecture en direct ---------- */
  function ecouter() {
    C.onSnap(C.F.collection(C.db, 'ConsoPV'), function (s) {
      var j = {}, m = {}, ind = {};
      s.docs.forEach(function (d) {
        var x = d.data() || {};
        if (d.id === 'indispo') ind = x.l || {};
        else { Object.assign(j, x.j || {}); Object.assign(m, x.m || {}); }
      });
      PV.j = j; PV.m = m; PV.ind = ind;
      if (s.size || !s.metadata.fromCache) PV.pret = true;   // copie locale vide (1re ouverture) : attendre le serveur
      versSrv();
    }, function (e) { console.warn('ConsoPV : ' + (e && e.message)); PV.pret = true; });
  }
  /** Production parking / hall 4.3 jour par jour pour les calculs des salons (metier.js lit D.srv.parking et D.srv.h43) */
  function versSrv() {
    var D = C.D; if (!D.srv) D.srv = {};
    var park = Object.assign({}, D.srvParkingBrut || {}), h43 = Object.assign({}, D.srvH43Brut || {});
    Object.keys(PV.j).forEach(function (d) {
      var x = PV.j[d] || {};
      if (isN(x.park)) park[d] = x.park;
      if (isN(x.h43)) h43[d] = x.h43;
    });
    D.srv.parking = park; D.srv.h43 = h43;
  }
  function pret() {
    if (PV.pret) return Promise.resolve();
    return C.F.getDocsFromServer(C.F.collection(C.db, 'ConsoPV')).then(function () {
      return new Promise(function (ok) { var n = 0, t = setInterval(function () { if (PV.pret || ++n > 50) { clearInterval(t); ok(); } }, 100); });
    }, function () { PV.pret = true; });
  }

  /* ---------- pvMois : même forme que l'ancien script ---------- */
  function heuresParJour(ind) {
    var H = {};
    Object.keys(ind).forEach(function (k) {
      var x = ind[k], a = enDate(x.debut), b = enDate(x.fin);
      if (!a || !b || b <= a) return;
      var c = new Date(a);
      while (c < b) {
        var minuit = new Date(c.getFullYear(), c.getMonth(), c.getDate() + 1), f = b < minuit ? b : minuit, d = jour(c);
        H[d] = (H[d] || 0) + (f - c) / 3600000;
        c = f;
      }
    });
    return H;
  }
  function moisCalc(ym, H) {
    var nb = nbJours(ym), jours = [], R = { mois: ym, label: MOIS_FR[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4),
      inj: 0, park: 0, h43: 0, jInj: 0, jPark: 0, jH43: 0, hInd: 0, jInd: 0 };
    for (var i = 1; i <= nb; i++) {
      var d = ym + '-' + p2(i), x = PV.j[d] || {}, h = H[d] ? Math.round(H[d] * 100) / 100 : 0;
      var o = { d: d, inj: isN(x.inj) ? x.inj : null, park: isN(x.park) ? x.park : null, h43: isN(x.h43) ? x.h43 : null, h: h };
      if (o.inj !== null) { R.inj += o.inj; R.jInj++; }
      if (o.park !== null) { R.park += o.park; R.jPark++; }
      if (o.h43 !== null) { R.h43 += o.h43; R.jH43++; }
      if (h > 0) { R.hInd += h; R.jInd++; }
      jours.push(o);
    }
    var mm = PV.m[ym] || {};
    if (!R.jH43) R.h43 = isN(mm.h43) ? mm.h43 : null;   // saisie mensuelle (index TGBT) si pas de jours FusionSolar
    R.inj = r2(R.inj); R.park = r2(R.park); if (R.h43 !== null) R.h43 = r2(R.h43);
    R.auto = (R.jPark || R.h43 !== null) ? r2((R.jPark ? R.park : 0) + (R.h43 || 0)) : null;
    R.prod = (R.jInj || R.auto !== null) ? r2((R.jInj ? R.inj : 0) + (R.auto || 0)) : null;
    R.jours = jours; R.nbJ = nb;
    R.idxDeb = isN(mm.idxDeb) ? mm.idxDeb : null; R.idxFin = isN(mm.idxFin) ? mm.idxFin : null; R.comm = mm.comm || '';
    return R;
  }
  function pvMois(ym) {
    ym = String(ym || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(ym)) return Promise.reject(new Error('Mois attendu (AAAA-MM).'));
    return pret().then(function () {
      var H = heuresParJour(PV.ind), R = moisCalc(ym, H);
      R.ind = Object.keys(PV.ind).map(function (k) {
        var x = PV.ind[k], a = enDate(x.debut), b = enDate(x.fin);
        return { key: k, debut: fr(x.debut), fin: fr(x.fin), _d: x.debut, _f: x.fin, h: a && b ? Math.round((b - a) / 36000) / 100 : 0, type: x.type || '', source: x.source || '' };
      }).filter(function (x) { var d0 = ym + '-01 00:00', d1 = ym + '-' + p2(R.nbJ) + ' 24:00'; return x._d < d1 && x._f > d0; })
        .sort(function (a, b) { return a._d < b._d ? -1 : 1; })
        .map(function (x) { delete x._d; delete x._f; return x; });
      R.nInd = R.ind.length;
      var an = ym.slice(0, 4);
      R.annee = [];
      for (var k = 1; k <= 12; k++) {
        var mk = an + '-' + p2(k), A = moisCalc(mk, H);
        R.annee.push({ mois: mk, label: MOIS_FR[k - 1], inj: A.jInj ? A.inj : null, park: A.jPark ? A.park : null, h43: A.h43, auto: A.auto, hInd: A.hInd ? r2(A.hInd) : 0 });
      }
      return R;
    });
  }

  /* ---------- pvEnregistrer : saisie, import JSON, FusionSolar ---------- */
  function paires(v) {
    // [[date, valeur]] | { date: valeur } | [{ date|d, valeur|v|kwh }]
    if (!v) return [];
    if (Array.isArray(v)) return v.map(function (x) {
      if (Array.isArray(x)) return [jour(x[0]), x[1]];
      if (x && typeof x === 'object') return [jour(x.date || x.d || x.jour), x.valeur !== undefined ? x.valeur : x.v !== undefined ? x.v : x.kwh !== undefined ? x.kwh : x.production_kWh];
      return ['', null];
    }).filter(function (x) { return x[0]; });
    if (typeof v === 'object') return Object.keys(v).map(function (k) { return [jour(k), v[k]]; }).filter(function (x) { return x[0]; });
    return [];
  }
  function pvEnregistrer(p) {
    p = p || {};
    var parAn = {}, n = { inj: 0, parking: 0, h43: 0, mois: 0, indispo: 0 }, quand = new Date().toLocaleString('fr-FR');
    function an(y) { return parAn[y] || (parAn[y] = { j: {}, m: {} }); }
    function champ(liste, cle, src, compte) {
      paires(liste).forEach(function (x) {
        var d = x[0], v = num(x[1]), J = an(d.slice(0, 4)).j[d] || (an(d.slice(0, 4)).j[d] = {});
        J[cle] = v === null ? C.F.deleteField() : r2(v);
        J['s' + cle.charAt(0)] = v === null ? C.F.deleteField() : String(src || 'Import') + ' ' + quand;
        n[compte]++;
      });
    }
    champ(p.inj || p.injection, 'inj', p.source_inj, 'inj');
    champ(p.parking || p.park || p.pv_parking, 'park', p.source_parking, 'parking');
    champ(p.h43j || p.h43_jours, 'h43', p.source_h43, 'h43');
    // postes PTR1 à PTR4 : [[date, p1, p2, p3, p4]] → injection = somme
    (Array.isArray(p.ptr) ? p.ptr : []).forEach(function (x) {
      var d = jour(Array.isArray(x) ? x[0] : x.date), v = (Array.isArray(x) ? x.slice(1, 5) : [x.ptr1, x.ptr2, x.ptr3, x.ptr4]).map(num);
      if (!d) return;
      var J = an(d.slice(0, 4)).j[d] || (an(d.slice(0, 4)).j[d] = {});
      J.ptr = v; if (v.every(isN)) { J.inj = r2(v.reduce(function (s, y) { return s + y; }, 0)); J.si = String(p.source_inj || 'Enspire') + ' ' + quand; n.inj++; }
    });
    var ML = Array.isArray(p.mois) ? p.mois : p.mois ? [p.mois] : [];
    ML.forEach(function (x) {
      var ym = String(x.mois || '').slice(0, 7); if (!/^\d{4}-\d{2}$/.test(ym)) return;
      var o = {};
      ['h43', 'idxDeb', 'idxFin'].forEach(function (k) { if (k in x) { var v = num(x[k]); o[k] = v === null ? C.F.deleteField() : v; } });
      if ('commentaire' in x || 'comm' in x) o.comm = String(x.commentaire !== undefined ? x.commentaire : x.comm || '');
      an(ym.slice(0, 4)).m[ym] = o; n.mois++;
    });
    var ind = {};
    (Array.isArray(p.indispo) ? p.indispo : []).forEach(function (x) {
      var a = dh(x.debut), b = dh(x.fin); if (!a || !b || b <= a) return;
      var t = String(x.type || 'Prix spot négatif (PSN)');
      ind[cleInd(a, b, t)] = { debut: a, fin: b, type: t, source: String(x.source || 'Import'), maj: quand }; n.indispo++;
    });
    var ecritures = Object.keys(parAn).map(function (y) {
      var o = {}; if (Object.keys(parAn[y].j).length) o.j = parAn[y].j; if (Object.keys(parAn[y].m).length) o.m = parAn[y].m;
      return { ref: C.F.doc(C.db, 'ConsoPV', y), data: o };
    });
    if (Object.keys(ind).length) ecritures.push({ ref: C.F.doc(C.db, 'ConsoPV', 'indispo'), data: { l: ind } });
    if (!ecritures.length) return Promise.resolve(n);
    return C.ecrireSession(function () {
      var b = C.F.writeBatch(C.db);
      ecritures.forEach(function (w) { b.set(w.ref, w.data, { merge: true }); });
      return b.commit();
    }).then(function () { return n; });
  }
  function pvSupprimerIndispo(k) {
    var l = {}; l[String(k)] = C.F.deleteField();
    return C.ecrireSession(function () { return C.F.setDoc(C.F.doc(C.db, 'ConsoPV', 'indispo'), { l: l }, { merge: true }); })
      .then(function () { delete PV.ind[k]; return true; });
  }

  /* ---------- synthèse eau (ex-Eau.gs) ---------- */
  var eauCache = null;
  function getEauSynthese() {
    if (eauCache && Date.now() - eauCache.t < 300000) return Promise.resolve(eauCache.r);
    return C.F.getDocs(C.F.collection(C.db, 'CptCompteurs')).then(function (s) {
      var docs = s.docs.map(function (d) { return d.data(); });
      if (!docs.length) throw new Error('Aucun compteur dans l\'appli Relevés compteurs.');
      docs.sort(function (a, b) { return (a.rang || 0) - (b.rang || 0); });
      var cpt = docs.filter(function (d) { return d.type === 'EAU' && d.actif !== false; })
        .map(function (d) { return { num: String(d.num).trim(), secteur: d.secteur || '', designation: d.designation || '', localisation: d.localisation || '', role: d.role || 'Divisionnaire' }; });
      var rows = [];
      docs.forEach(function (d) {
        Object.keys(d.r || {}).forEach(function (k) {
          var e = d.r[k], m = k.match(/^(\d{4})-(\d{2})$/); if (!e || !m) return;
          rows.push({ num: String(d.num).trim(), per: new Date(+m[1], +m[2] - 1, 1), avecIndex: e.index !== null && e.index !== undefined,
            conso: e.conso === null || e.conso === undefined ? null : Number(e.conso), ctrl: e.ctrl || '' });
        });
      });
      var r = eauCalcul(cpt, rows); eauCache = { t: Date.now(), r: r }; return r;
    });
  }
  function eauCalcul(cpt, rows) {
    var NB_MOIS = 13;
    var iso = function (d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
    var key = function (d) { return d.getFullYear() * 12 + d.getMonth(); };
    var med = function (a) { if (!a.length) return null; var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
    var r1 = function (x) { return x === null ? null : Math.round(x * 10) / 10; };
    var frn = function (x) { return Number(x).toLocaleString('fr-FR', { maximumFractionDigits: 1 }); };
    var cm = {}; cpt.forEach(function (c) { cm[c.num] = c; });
    var conso = {}, lus = {}, maxKey = 0;
    rows.forEach(function (r) {
      if (!cm[r.num]) return;
      var k = key(r.per);
      if (r.avecIndex) { (lus[r.num] = lus[r.num] || {})[k] = true; maxKey = Math.max(maxKey, k); }
      if (r.conso !== null && !/suspect|baisse/i.test(String(r.ctrl || ''))) (conso[r.num] = conso[r.num] || {})[k] = Number(r.conso);
    });
    if (!maxKey) return { mois: [], gen: [], div: [], nappe: [], ecart: [], compteurs: [], alertes: [] };
    var keys = []; for (var k = maxKey - NB_MOIS + 1; k <= maxKey; k++) keys.push(k);
    var toDate = function (k) { return new Date(Math.floor(k / 12), k % 12, 1); };
    var somme = function (role, k) { return cpt.filter(function (c) { return c.role === role; }).reduce(function (s, c) { return s + ((conso[c.num] || {})[k] || 0); }, 0); };
    var ecartDe = function (k) { var g = somme('Arrivée générale', k); return g ? g - somme('Divisionnaire', k) : null; };
    var res = {
      mois: keys.map(function (k) { return iso(toDate(k)); }),
      gen: keys.map(function (k) { return r1(somme('Arrivée générale', k)); }),
      div: keys.map(function (k) { return r1(somme('Divisionnaire', k)); }),
      nappe: keys.map(function (k) { return r1(somme('Nappe', k)); }),
      ecart: keys.map(function (k) { return r1(ecartDe(k)); }),
      compteurs: [], alertes: []
    };
    var dernier = maxKey, ordreRole = { 'Arrivée générale': 0, 'Nappe': 1, 'Divisionnaire': 2, 'Aval adoucisseur': 3 };
    cpt.forEach(function (c) {
      var h = conso[c.num] || {}, prec = [];
      for (var k = dernier - 12; k < dernier; k++) if (h[k] !== undefined) prec.push(h[k]);
      var ref = prec.length >= 3 ? med(prec) : null, v = h[dernier] !== undefined ? h[dernier] : null;
      var item = { num: c.num, designation: c.designation, localisation: c.localisation, role: c.role, secteur: c.secteur,
        conso: keys.map(function (k) { return h[k] !== undefined ? r1(h[k]) : null; }), ref: r1(ref), dernier: r1(v),
        ratio: ref && v !== null ? Math.round(v / ref * 10) / 10 : null, alerte: '' };
      if (!(lus[c.num] || {})[dernier] && c.role === 'Arrivée générale')
        res.alertes.push({ niveau: 'info', num: c.num, titre: 'Arrivée générale non relevée', detail: c.designation + ' : pas d\'index pour le dernier mois, le bilan est incomplet.' });
      if (v !== null && ref !== null) {
        if (ref <= 0.5 && v >= 2) {
          item.alerte = 'Débit inhabituel';
          res.alertes.push({ niveau: 'haute', num: c.num, titre: 'Débit sur un compteur habituellement à l\'arrêt',
            detail: c.designation + ' – ' + c.localisation + ' : ' + frn(v) + ' m³ le mois dernier (habituellement ~0). Fuite possible (robinet, chasse, ballon ECS).' });
        } else if (v > 2 * ref && v - ref > 5) {
          item.alerte = 'Hausse';
          res.alertes.push({ niveau: v > 4 * ref ? 'haute' : 'moyenne', num: c.num, titre: 'Consommation en forte hausse',
            detail: c.designation + ' – ' + c.localisation + ' : ' + frn(v) + ' m³ contre ~' + frn(ref) + ' m³/mois habituellement (×' + item.ratio + ').' });
        }
      }
      var trois = [dernier - 2, dernier - 1, dernier].map(function (k) { return h[k]; });
      if (!item.alerte && ref !== null && ref <= 0.5 && trois.every(function (x) { return x !== undefined && x > 0; })) {
        item.alerte = 'Continu';
        res.alertes.push({ niveau: 'moyenne', num: c.num, titre: 'Petit débit continu', detail: c.designation + ' consomme un peu chaque mois depuis 3 mois.' });
      }
      res.compteurs.push(item);
    });
    res.compteurs.sort(function (a, b) {
      var ra = ordreRole[a.role] === undefined ? 9 : ordreRole[a.role], rb = ordreRole[b.role] === undefined ? 9 : ordreRole[b.role];
      return ra - rb || (b.ratio || 0) - (a.ratio || 0);
    });
    var ec = []; for (var k2 = dernier - 12; k2 < dernier; k2++) { var e = ecartDe(k2); if (e !== null) ec.push(e); }
    var refEc = ec.length >= 3 ? med(ec) : null, eNow = ecartDe(dernier);
    if (refEc !== null && eNow !== null && eNow > 1.5 * refEc && eNow - refEc > 200)
      res.alertes.push({ niveau: 'haute', num: '', titre: 'Eau non comptabilisée en hausse',
        detail: 'Écart arrivées générales – sous-compteurs : ' + frn(eNow) + ' m³ contre ~' + frn(refEc) + ' m³/mois habituellement. À rapprocher du planning des salons ; hors salon, chercher une fuite sur le réseau.' });
    res.refEcart = r1(refEc);
    var rang = { haute: 0, moyenne: 1, info: 2 };
    res.alertes.sort(function (a, b) { return rang[a.niveau] - rang[b.niveau]; });
    return res;
  }

  window.CONSO_PV = {
    init: function (ctx) { C = ctx; ecouter(); },
    versSrv: function () { if (C) versSrv(); },
    oublierEau: function () { eauCache = null; },
    /** Attend la production PV avant de calculer les salons (6 s au plus, pour ne pas bloquer l'ouverture hors connexion) */
    attendre: function () {
      return new Promise(function (ok) { var n = 0; (function v() { if (PV.pret || ++n > 60) ok(); else setTimeout(v, 100); })(); });
    },
    pvMois: pvMois, pvEnregistrer: pvEnregistrer, pvSupprimerIndispo: pvSupprimerIndispo, getEauSynthese: getEauSynthese,
    _interne: { jour: jour, dh: dh, PV: PV, moisCalc: moisCalc, heuresParJour: heuresParJour }
  };
})();
