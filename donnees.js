/* Consommations Halls – version Firebase : remplace google.script.run.
 * - Paramètres, surfaces, lignes de comptage, correspondance, salons, index : dans Firebase (projet equipe-batiment),
 *   lus et écrits directement par l'appli (copie gardée sur l'appareil : consultation et saisie sans réseau).
 * - Calculs : metier.js (mêmes formules que le script Google).
 * - Rapports PDF (salon, PV), export CSV et charte des rapports : faits dans l'appli (rapports.js), depuis le 10 nov. 2026.
 * - Météo Météo-France et FusionSolar : fonction Firebase conso-api (clés dans Secret Manager).
 * - PV (injection, parking, hall 4.3, indisponibilités) et synthèse eau : pv-eau.js (Firestore ConsoPV, CptCompteurs).
 * - ConsoServeur/donnees : dernière copie du classeur (météo et DJU historiques, Conso_Site jusqu'à déc. 2026), figée ;
 *   plus aucun script Google depuis le 9 déc. 2026.
 * - Réglages : protégés par le code des réglages (demandé une fois par appareil).
 */
(function () {
  'use strict';
  var FIREBASE = {
    apiKey: 'AIzaSyARtP0RMkulG6c53-bnazwpGTspl0LgAhk', // clé publique (faite pour être dans la page)
    authDomain: 'equipe-batiment.firebaseapp.com',
    projectId: 'equipe-batiment',
    storageBucket: 'equipe-batiment.firebasestorage.app',
    messagingSenderId: '408022301135',
    appId: '1:408022301135:web:69dee0a5fb479154657aba'
  };
  var FBV = '10.14.1';
  var TEMP_URL = 'https://eurexpobatiment.github.io/temp/';

  var LS = window.localStorage;
  function lsGet(k) { try { return JSON.parse(LS.getItem(k)); } catch (e) { return null; } }
  function lsSet(k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function msg(t) { if (typeof window.toast === 'function') window.toast(t, 1); else console.warn(t); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function withTimeout(p, ms, m) { return Promise.race([p, wait(ms).then(function () { throw new Error(m); })]); }

  /* ================= Firebase ================= */
  var D = { params: {}, halls: [], lignes: [], corr: {}, salons: [], releves: {}, srv: {}, logo: '', temp: null };
  var A, F, auth, db, AC = null, acInst = null;
  var API_FB = 'https://europe-west9-equipe-batiment.cloudfunctions.net/conso-api';
  var recu = {}, attendus = ['config', 'salons', 'releves', 'srv', 'temp', 'logo'];
  var pret, pretOk, pretKo;
  pret = new Promise(function (ok, ko) { pretOk = ok; pretKo = ko; });
  function arrive(k) { recu[k] = true; if (attendus.every(function (x) { return recu[x]; })) pretOk(); }

  function fbErr(e) {
    var c = e && e.code || '';
    if (c === 'permission-denied') return 'Accès refusé par Firebase (règles « Consommations halls » publiées ? code des réglages ?)';
    if (c === 'unavailable' || c === 'auth/network-request-failed') return 'Pas de connexion au serveur.';
    if (c === 'auth/admin-restricted-operation' || c === 'auth/operation-not-allowed') return 'Connexion anonyme non activée dans Firebase.';
    return (e && e.message ? e.message : String(e || 'Erreur inconnue.')).replace(/^Error:\s*/, '');
  }

  var demarrage = Promise.all([
    import('https://www.gstatic.com/firebasejs/' + FBV + '/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/' + FBV + '/firebase-auth.js'),
    import('https://www.gstatic.com/firebasejs/' + FBV + '/firebase-firestore.js'),
    /* App Check (Fraud Defense) : facultatif, l'appli continue sans s'il ne se charge pas */
    Promise.race([import('https://www.gstatic.com/firebasejs/' + FBV + '/firebase-app-check.js'), wait(4000).then(function () { return null; })]).catch(function () { return null; })
  ]).then(function (m) {
    A = m[1]; F = m[2];
    var app = m[0].initializeApp(FIREBASE);
    if (m[3]) try { AC = m[3]; acInst = m[3].initializeAppCheck(app, { provider: new m[3].ReCaptchaEnterpriseProvider('6Le3lBguAAAAAGb774RgCJp5Gd_jfG38Tks9out3'), isTokenAutoRefreshEnabled: true }); } catch (e) { console.warn('App Check :', e); }
    /* Connexion partagée entre toutes les applis eurexpobatiment.github.io : même rangement partout (sinon elles se « volent » la session) */
    try { auth = A.initializeAuth(app, { persistence: [A.browserLocalPersistence, A.indexedDBLocalPersistence] }); } catch (e) { auth = A.getAuth(app); }
    try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
    catch (e) { db = F.getFirestore(app); }
    ecouter();
    if (window.CONSO_PV) window.CONSO_PV.init({ F: F, db: db, D: D, onSnap: onSnap, ecrireSession: function (fn) { return prets().then(function () { return reglage(fn); }); } });
    A.onAuthStateChanged(auth, majLecture);
  }).catch(function (e) { pretKo(new Error('Chargement de Firebase impossible (' + fbErr(e) + ')')); });

  /* Écoute en direct qui ne lâche pas : après un refus passager (jeton de connexion expiré pendant que l'onglet
     était en arrière-plan, réseau…) on renouvelle le jeton et on réécoute, de plus en plus espacé, et tout de suite
     au retour sur l'onglet. L'erreur n'est signalée qu'au 3e échec d'affilée. */
  var dernierRecu = 0;
  function onSnap(ref, ...args) {
    const opts = (args[0] && typeof args[0] === 'object') ? args.shift() : {};
    const next = args[0], err = args[1] || (() => {});
    let un = null, fini = false, n = 0, t = 0;
    const go = () => {
      if (fini) return;
      un = F.onSnapshot(ref, opts, s => { n = 0; dernierRecu = Date.now(); next(s); }, e => {
        un = null; n++;
        if ((e.code === 'permission-denied' || e.code === 'unauthenticated') && auth && auth.currentUser) auth.currentUser.getIdToken(true).catch(() => {});
        if (n === 3) err(e);
        t = setTimeout(go, Math.min(30000, 1000 * 2 ** Math.min(n, 5)));
      });
    };
    const vis = () => { if (!document.hidden && !un && !fini) { clearTimeout(t); go(); } };
    document.addEventListener('visibilitychange', vis);
    go();
    return () => { fini = true; clearTimeout(t); document.removeEventListener('visibilitychange', vis); if (un) un(); };
  }
  function ecouter() {
    var ko = function (e) { pretKo(new Error('Lecture Firebase impossible : ' + fbErr(e))); };
    onSnap(F.collection(db, 'ConsoConfig'), function (s) {
      s.docs.forEach(function (d) {
        var x = d.data();
        if (d.id === 'params') { D.params = x.p || {}; fusionSite(); }
        else if (d.id === 'halls') D.halls = x.liste || [];
        else if (d.id === 'lignes') { D.lignes = x.liste || []; ligneChaufferie(); }
        else if (d.id === 'corr') D.corr = x.map || {};
      });
      if (s.size || !s.metadata.fromCache) arrive('config');
    }, ko);
    onSnap(F.collection(db, 'ConsoSalons'), function (s) {
      D.salons = s.docs.map(function (d) { var o = d.data(); o.id = d.id; return o; });
      if (s.size || !s.metadata.fromCache) arrive('salons');
    }, ko);
    onSnap(F.collection(db, 'ConsoReleves'), function (s) {
      var r = {}; s.docs.forEach(function (d) { r[d.id] = d.data().l || {}; }); D.releves = r;
      if (s.size || !s.metadata.fromCache) arrive('releves');
    }, ko);
    onSnap(F.doc(db, 'ConsoServeur', 'donnees'), function (s) {
      if (s.exists()) {
        try { D.srv = JSON.parse(s.data().json || '{}'); } catch (e) { D.srv = {}; }
        D.srvSiteBrut = D.srv.site || []; D.srvParkingBrut = D.srv.parking || {}; D.srvH43Brut = D.srv.h43 || {};
        D.srv.meteoCleOk = true; // clé Météo-France dans Secret Manager (fonction conso-api)
        fusionSite(); if (window.CONSO_PV) window.CONSO_PV.versSrv();
      }
      if (s.exists() || !s.metadata.fromCache) arrive('srv');
    }, ko);
    // Météo récupérée par la fonction Firebase (ou saisie dans l'appli) : complète / remplace celle du script
    onSnap(F.collection(db, 'ConsoMeteo'), function (s) {
      var j = {}, etat = {};
      s.docs.forEach(function (d) { if (d.id === 'etat') etat = d.data(); else if (d.id === 'previsions') { window.METEO_PREV = d.data(); if (window.MeteoPrev) window.MeteoPrev.render(); } else Object.assign(j, d.data().j || {}); });
      D.meteoFb = j; D.meteoEtat = etat;
    }, function (e) { console.warn('ConsoMeteo : ' + fbErr(e)); });
    onSnap(F.doc(db, 'ConsoServeur', 'logo'), function (s) { if (s.exists()) D.logo = s.data().data || ''; if (s.exists() || !s.metadata.fromCache) arrive('logo'); }, function () { arrive('logo'); });
    // Températures des halls : appli Dalkia (même projet Firebase)
    var pts = null, seuils = {}, rel = null;
    function majTemp() {
      if (!pts || !rel) return;
      var label = {}; pts.forEach(function (p) { label[p[0]] = p[1]; });
      var fmt = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' });
      var rows = [];
      rel.forEach(function (o) {
        var at = new Date(o.at); if (isNaN(at)) return;
        var vals = {}, v = o.values || {};
        Object.keys(v).forEach(function (id) { if (label[id] && typeof v[id] === 'number') vals[label[id]] = v[id]; });
        rows.push({ id: o.id, day: fmt.format(at), salon: String(o.salon || ''), vals: vals });
      });
      D.temp = { rows: rows, cols: pts.map(function (p) { return p[1]; }),
        seuilBas: typeof seuils.min === 'number' ? seuils.min : '', seuilHaut: typeof seuils.max === 'number' ? seuils.max : '', url: TEMP_URL };
      arrive('temp');
    }
    var tempKo = function (e) { D.temp = { err: 'Températures Firebase illisibles : ' + fbErr(e) }; arrive('temp'); };
    onSnap(F.doc(db, 'TempReglages', 'points'), function (s) {
      if (!s.exists()) { if (!s.metadata.fromCache) { D.temp = { err: 'Points de mesure des températures absents de Firebase.' }; arrive('temp'); } return; }
      try { pts = JSON.parse(s.data().json || '[]'); } catch (e) { pts = []; } majTemp();
    }, tempKo);
    onSnap(F.doc(db, 'TempReglages', 'seuils'), function (s) { seuils = s.exists() ? s.data() : {}; majTemp(); }, function () {});
    onSnap(F.collection(db, 'TempReleves'), function (s) {
      rel = s.docs.map(function (d) { var o = d.data(); o.id = d.id; return o; }); majTemp();
    }, tempKo);
  }

  /** Bouton ↻ : rouvre la liaison avec Firebase (elle peut s'endormir en arrière-plan), vérifie que le serveur répond,
   *  puis attend que les changements soient arrivés (0,8 s sans nouveauté, 6 s au plus). Les écoutes reprennent où elles
   *  en étaient : seules les données modifiées sont relues. Rejet si le serveur ne répond pas. */
  function resynchroniser() {
    return withTimeout(prets().then(function () { return F.disableNetwork(db); }).then(function () { return F.enableNetwork(db); }, function (e) { return F.enableNetwork(db).then(function () { throw e; }); })
      .then(function () { return F.getDocFromServer(F.doc(db, 'ConsoConfig', 'params')); }), 12000, 'Le serveur ne répond pas.')
      .then(function () {
        var t0 = Date.now();
        return new Promise(function (ok) { (function v() { var t = Date.now(); if (t - Math.max(t0, dernierRecu) > 800 || t - t0 > 6000) ok(); else setTimeout(v, 100); })(); });
      });
  }

  function prets() {
    return demarrage.then(function () { return withTimeout(pret, 25000, 'Firebase ne répond pas : la toute première ouverture sur cet appareil demande internet.'); })
      .then(function () { return window.CONSO_PV && window.CONSO_PV.attendre(); })   // PV parking / hall 4.3 des salons
      .then(function () {
        if (!D.salons.length && !D.lignes.length) throw new Error('Aucune donnée dans Firebase : la copie du classeur (copierVersFirebase) n\'est pas encore faite.');
      });
  }
  /* ---------- consultation seule ----------
     Compte de l'appli Équipe (ou des Demandes de travaux) : consultation et rapports seulement, sauf si le code des
     réglages a été donné sur cet appareil (le responsable). Appareil sans compte (connexion anonyme) : comme avant.
     Les règles Firestore appliquent la même chose côté serveur. */
  var lecture = false;
  function majLecture() {
    var u = auth && auth.currentUser;
    lecture = !!(u && !u.isAnonymous && LS.getItem('conso_reglages_uid') !== u.uid);
    if (document.body) document.body.classList.toggle('ro', lecture);
    else document.addEventListener('DOMContentLoaded', function () { document.body.classList.toggle('ro', lecture); });
  }
  var MODIFS = ['saveReleve', 'setDatesReleve', 'setDatesSalon', 'saveSalon', 'deleteSalon', 'saveParams', 'saveGazCompteurs', 'saveSiteVSA', 'saveHalls', 'saveCorr', 'saveLignes',
    'saveMeteoJour', 'majMeteo', 'majMeteoAnnee', 'installerMajMeteoQuotidienne', 'pvEnregistrer', 'pvSupprimerIndispo', 'chImporterCharte', 'fbCleMeteo'];
  function refusLecture() { return Promise.reject(new Error('Consultation seule : seul le responsable peut modifier cette appli.')); }

  function ensureAuth() {
    return demarrage.then(function () { return auth.authStateReady(); }).then(function () {
      if (!auth.currentUser) return withTimeout(A.signInAnonymously(auth), 15000, 'Pas de connexion : la première saisie sur cet appareil demande internet.');
    });
  }
  /** Écriture sans attendre le serveur (gardée sur l'appareil, envoyée dès que possible) */
  function ecrire(p, quoi) {
    p.catch(function (e) { msg('⚠ ' + quoi + ' non enregistré(e) : ' + fbErr(e)); });
  }

  /* ---------- code des réglages ---------- */
  function session(forcer) {
    return ensureAuth().then(function () {
      var uid = auth.currentUser.uid;
      if (!forcer && LS.getItem('conso_reglages_uid') === uid) return;
      var code = window.prompt('Code des réglages :');
      if (code === null) throw new Error('Modification annulée.');
      code = code.trim();
      return withTimeout(F.setDoc(F.doc(db, 'ConsoSessions', uid), { code: code, at: new Date().toISOString() }), 15000, 'Pas de connexion au serveur.')
        .then(function () { LS.setItem('conso_reglages_uid', uid); LS.setItem('conso_code', code); majLecture(); },
          function (e) { if (e && e.code === 'permission-denied') throw new Error('Code des réglages incorrect.'); throw new Error(fbErr(e)); });
    });
  }
  /** Écriture d'un réglage : demande d'abord le code ; réessaie une fois avec le code si Firebase refuse */
  function reglage(fn) {
    if (navigator.onLine === false) return Promise.reject(new Error('Pas de connexion : la modification des réglages demande internet.'));
    return session(false).then(function () {
      return withTimeout(fn(), 20000, 'Firebase ne répond pas.').catch(function (e) {
        if (!(e && e.code === 'permission-denied')) throw new Error(fbErr(e));
        LS.removeItem('conso_reglages_uid');
        return session(true).then(function () { return withTimeout(fn(), 20000, 'Firebase ne répond pas.'); });
      });
    });
  }

  /* ---------- fonction Firebase conso-api (Météo-France, FusionSolar) ---------- */
  /** Appel de la fonction ; erreur.absente = fonction pas (encore) déployée ou injoignable → repli sur le script */
  function fonction(corps) {
    if (lecture) return refusLecture();
    return session(false).then(function () {
      return Promise.all([auth.currentUser.getIdToken(),
        acInst && AC ? AC.getToken(acInst, false).then(function (t) { return t.token; }, function () { return ''; }) : '']);
    }).then(function (t) {
      var h = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t[0] };
      if (t[1]) h['X-Firebase-AppCheck'] = t[1];
      return fetch(API_FB, { method: 'POST', headers: h, body: JSON.stringify(corps) }).then(function (r) {
        if (r.status === 404) { var e = new Error('Fonction Firebase conso-api non déployée.'); e.absente = true; throw e; }
        return r.json().catch(function () { var e = new Error('Réponse illisible de la fonction Firebase (HTTP ' + r.status + ').'); e.absente = r.status >= 500; throw e; })
          .then(function (j) {
            if (r.status === 403 && /Code des réglages/.test(j.erreur || '')) LS.removeItem('conso_reglages_uid');
            if (!j.ok) throw new Error(j.erreur || ('Erreur ' + r.status));
            return j.data;
          });
      }, function () { var e = new Error('Fonction Firebase injoignable.'); e.absente = true; throw e; });
    });
  }
  function relireMeteo() {
    return Promise.all([F.getDocsFromServer(F.collection(db, 'ConsoMeteo')).then(function (s) {
      var j = {}, etat = {};
      s.docs.forEach(function (d) { if (d.id === 'etat') etat = d.data(); else Object.assign(j, d.data().j || {}); });
      D.meteoFb = j; D.meteoEtat = etat;
    }).catch(function () {})]);
  }

  /** Relit tout de suite les données publiées par le script (après une action du script) */
  function relireServeur() {
    return F.getDocFromServer(F.doc(db, 'ConsoServeur', 'donnees')).then(function (s) {
      if (s.exists()) { D.srv = JSON.parse(s.data().json || '{}'); D.srvSiteBrut = D.srv.site || []; D.srvParkingBrut = D.srv.parking || {}; D.srvH43Brut = D.srv.h43 || {}; fusionSite(); if (window.CONSO_PV) window.CONSO_PV.versSrv(); }
    }).catch(function () {});
  }

  /* Consommations du site importées de VSA (Réglages > Import VSA), dans Firebase (ConsoConfig/params) :
   *   SiteVSA { 'AAAA-MM-JJ': { e: [Enedis 30001910851712, Enedis 30001914149098], g: [chaudières GI068691, bureaux-ateliers-cuisines GI068690] } } MWh.
   *   Élec : jour de consommation. Gaz : jour J = relevé GRDF daté J+1 dans VSA (le relevé GRDF couvre la veille).
   * Ces jours remplacent ceux de l'onglet Conso_Site du classeur (Firebase l'emporte). Le détail du gaz est aussi
   * recopié dans GazCompteurs (part des chaudières pour les salons). */
  /* Compteur gaz de la chaufferie (GTC PcVue, variable CLIM_PROD_CHAUD_CPT_GAZ_TM), relevé avant / après salon dans
   * « Saisie des index ». Ajouté d'office tant qu'aucune ligne d'usage GAZCH n'existe ; enregistré dans les lignes de
   * comptage à la prochaine modification des Réglages. Index en dizaines de m³ : × 0,112 = MWh (10 m³ × 11,2 kWh/m³). */
  function ligneChaufferie() {
    var L = D.lignes || [];
    if (L.some(function (x) { return String(x && x.usage || '').toUpperCase() === 'GAZCH'; })) return;
    var ordre = L.reduce(function (m, x) { var o = Number(x && x.ordre); return isFinite(o) && o > m ? o : m; }, 0) + 1;
    D.lignes = L.concat([{ id: 'LGCH', ordre: ordre, tgbt: 'Chaufferie (GTC)', ligne: 'Compteur gaz chaufferie GTC (CLIM_PROD_CHAUD_CPT_GAZ_TM), index en dizaines de m³',
      nb: 1, coefs: [0.112], total: '', usage: 'GAZCH', actif: 'OUI' }]);
  }
  function fusionSite() {
    if (!D.srv) return;
    var brut = D.srvSiteBrut || D.srv.site || [], m = {}, n = 0;
    brut.forEach(function (r) { if (r && r.d) m[r.d] = { d: r.d, e: r.e == null ? null : r.e, g: r.g == null ? null : r.g }; });
    var S = (D.params && D.params.SiteVSA) || {};
    var ok2 = function (v) { return Array.isArray(v) && typeof v[0] === 'number' && typeof v[1] === 'number'; };
    Object.keys(S).forEach(function (d) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !S[d]) return;
      var j = m[d] || (m[d] = { d: d, e: null, g: null });
      if (ok2(S[d].e)) { j.e = Math.round((S[d].e[0] + S[d].e[1]) * 1000) / 1000; n++; }
      if (ok2(S[d].g)) { j.g = Math.round((S[d].g[0] + S[d].g[1]) * 1000) / 1000; n++; }
      else if (S[d].gAttente) j.g = null;
    });
    D.srv.site = Object.keys(m).sort().map(function (k) { return m[k]; });
    if (n) D.srv.siteOk = true;
  }

  function bootstrap() { fusionSite(); return M.getBootstrap(D); }
  var LOCAL = {
    getBootstrap: function () { return prets().then(bootstrap); },
    getReleves: function (sid) { return prets().then(function () { return M.getReleves(D, sid); }); },

    saveReleve: function (sid, lid, av, ap) {
      return prets().then(ensureAuth).then(function () {
        var x = { av: M.cinq(av), ap: M.cinq(ap), maj: M.maintenant() };
        var vide = x.av.concat(x.ap).every(function (v) { return v === null; });
        var l = {}; l[lid] = vide ? F.deleteField() : x;
        ecrire(F.setDoc(F.doc(db, 'ConsoReleves', sid), { l: l }, { merge: true }), 'Index');
        var cur = D.releves[sid] = Object.assign({}, D.releves[sid] || {});
        if (vide) delete cur[lid]; else cur[lid] = x;
        return M.getSalonCalcule(D, sid);
      });
    },
    setDatesReleve: function (sid, da, dp) {
      return prets().then(ensureAuth).then(function () {
        var s = D.salons.filter(function (x) { return x.id === sid; })[0];
        if (!s) throw new Error('Salon introuvable');
        var o = Object.assign({}, s, { dateAvant: da || '', dateApres: dp || '' });
        var w = M.preparerSalon(D, o);
        ecrire(F.setDoc(F.doc(db, 'ConsoSalons', sid), w), 'Date');
        D.salons = D.salons.map(function (x) { return x.id === sid ? w : x; });
        return M.getSalonCalcule(D, sid);
      });
    },
    /* Dates d'un salon seulement (changement de dates repris du Planning EBMS) : le reste de la fiche n'est pas touché */
    setDatesSalon: function (sid, debut, fin) {
      return prets().then(ensureAuth).then(function () {
        var s = D.salons.filter(function (x) { return x.id === sid; })[0];
        if (!s) throw new Error('Salon introuvable');
        if (!/^\d{4}-\d\d-\d\d$/.test(String(debut)) || !/^\d{4}-\d\d-\d\d$/.test(String(fin)) || fin < debut) throw new Error('Dates incorrectes');
        var w = M.preparerSalon(D, Object.assign({}, s, { debut: debut, fin: fin }));
        ecrire(F.setDoc(F.doc(db, 'ConsoSalons', sid), w), 'Dates du salon');
        D.salons = D.salons.map(function (x) { return x.id === sid ? w : x; });
        return M.getSalonCalcule(D, sid);
      });
    },
    saveSalon: function (s) {
      return prets().then(ensureAuth).then(function () {
        var w = M.preparerSalon(D, Object.assign({}, s));
        ecrire(F.setDoc(F.doc(db, 'ConsoSalons', w.id), w), 'Salon');
        var trouve = false;
        D.salons = D.salons.map(function (x) { if (x.id === w.id) { trouve = true; return w; } return x; });
        if (!trouve) D.salons = D.salons.concat([w]);
        return M.getSalonCalcule(D, w.id);
      });
    },
    deleteSalon: function (sid) {
      return prets().then(ensureAuth).then(function () {
        ecrire(F.deleteDoc(F.doc(db, 'ConsoSalons', sid)), 'Suppression du salon');
        ecrire(F.deleteDoc(F.doc(db, 'ConsoReleves', sid)), 'Suppression des index');
        D.salons = D.salons.filter(function (x) { return x.id !== sid; });
        delete D.releves[sid];
        return true;
      });
    },

    saveParams: function (p) {
      return prets().then(function () {
        p = Object.assign({}, p);
        var cle = String(p.MeteoCle || '').trim(); delete p.MeteoCle;
        var suite = Promise.resolve();
        if (Object.keys(p).length) {
          var np = Object.assign({}, D.params, p);
          suite = reglage(function () { return F.setDoc(F.doc(db, 'ConsoConfig', 'params'), { p: np }); }).then(function () { D.params = np; });
        }
        if (cle) suite = suite.then(function () {
          throw new Error('La clé Météo-France se change dans Google Cloud (Secret Manager « meteo-cle ») : voir functions/conso-api/LISEZMOI.md.');
        });
        return suite.then(bootstrap);
      });
    },
    /* Gaz par compteur GRDF (VSA) : { 'AAAA-MM-JJ': [chaudières, bureaux-ateliers-cuisines] } en MWh, fusionné avec l'existant */
    saveGazCompteurs: function (jours) {
      return prets().then(function () {
        var G = Object.assign({}, (D.params && D.params.GazCompteurs) || {}), S = Object.assign({}, (D.params && D.params.SiteVSA) || {});
        Object.keys(jours || {}).forEach(function (d) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
          var v = jours[d] || [], old = G[d] || [null, null];
          var f = function (x, o) { return typeof x === 'number' && isFinite(x) ? Math.round(x * 1000) / 1000 : (o === undefined ? null : o); };
          G[d] = [f(v[0], old[0]), f(v[1], old[1])];
          /* jour saisi à la main : il remplace aussi le gaz du site (et lève l'« en attente » d'un import VSA) */
          if (typeof G[d][0] === 'number' && typeof G[d][1] === 'number') { var o = Object.assign({}, S[d] || {}); o.g = G[d].slice(); delete o.gAttente; S[d] = o; }
        });
        var np = Object.assign({}, D.params, { GazCompteurs: G, SiteVSA: S });
        return reglage(function () { return F.setDoc(F.doc(db, 'ConsoConfig', 'params'), { p: np }); }).then(function () { D.params = np; });
      }).then(bootstrap);
    },
    /* Import VSA (Réglages) : jours = { 'AAAA-MM-JJ': { e: [e1, e2] | absent, g: [chaudières, bureaux] | null (= gaz en attente) | absent } } en MWh.
     * Les jours fournis remplacent ceux déjà enregistrés (élec et gaz séparément). */
    saveSiteVSA: function (jours) {
      return prets().then(function () {
        var S = Object.assign({}, (D.params && D.params.SiteVSA) || {}), G = Object.assign({}, (D.params && D.params.GazCompteurs) || {});
        var r3 = function (x) { return typeof x === 'number' && isFinite(x) ? Math.round(x * 1000) / 1000 : null; };
        var ne = 0, ng = 0;
        Object.keys(jours || {}).forEach(function (d) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
          var x = jours[d] || {}, o = Object.assign({}, S[d] || {});
          if (Array.isArray(x.e)) { o.e = [r3(x.e[0]), r3(x.e[1])]; ne++; }
          if (x.g === null) { delete o.g; o.gAttente = true; delete G[d]; ng++; }
          else if (Array.isArray(x.g)) { o.g = [r3(x.g[0]), r3(x.g[1])]; delete o.gAttente; G[d] = o.g.slice(); ng++; }
          S[d] = o;
        });
        var np = Object.assign({}, D.params, { SiteVSA: S, GazCompteurs: G });
        return reglage(function () { return F.setDoc(F.doc(db, 'ConsoConfig', 'params'), { p: np }); })
          .then(function () { D.params = np; fusionSite(); return { elec: ne, gaz: ng }; });
      });
    },
    saveHalls: function (list) {
      return prets().then(function () {
        var l = list.filter(function (h) { return h.hall; }).map(function (h) { var n = M.num(h.surface); return { hall: String(h.hall).trim(), surface: n === '' ? 0 : n, tgbt: String(h.tgbt || '').trim() }; });
        return reglage(function () { return F.setDoc(F.doc(db, 'ConsoConfig', 'halls'), { liste: l }); }).then(function () { D.halls = l; return bootstrap(); });
      });
    },
    saveCorr: function (list) {
      return prets().then(function () {
        var m = {}; list.forEach(function (x) { m[x.hall] = (x.cols || []).slice(); });
        return reglage(function () { return F.setDoc(F.doc(db, 'ConsoConfig', 'corr'), { map: m }); }).then(function () { D.corr = m; return bootstrap(); });
      });
    },
    /** Nouveau : lignes de comptage modifiées dans Réglages */
    saveLignes: function (list) {
      return prets().then(function () {
        var vus = {}, l = list.map(M.nettoyerLigne);
        l.forEach(function (L) {
          if (!L.id) throw new Error('Ligne sans identifiant.');
          if (vus[L.id]) throw new Error('Identifiant en double : ' + L.id); vus[L.id] = 1;
          if (!L.tgbt || !L.ligne) throw new Error('Chaque ligne doit avoir un TGBT et un nom (ligne ' + L.id + ').');
        });
        return reglage(function () { return F.setDoc(F.doc(db, 'ConsoConfig', 'lignes'), { liste: l }); }).then(function () { D.lignes = l; return bootstrap(); });
      });
    },

    // Actions du script Google qui changent la météo ou le PV : on relit ensuite ce qu'il a publié
    /* Saisie manuelle d'un jour de météo : dans Firebase (ConsoMeteo), plus dans le classeur */
    saveMeteoJour: function (d, tx, tn) {
      return prets().then(ensureAuth).then(function () {
        var date = M.iso(d), x = M.num(tx), n = M.num(tn);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || x === '' || n === '') throw new Error('Date, T max et T min attendues.');
        var j = {}; j[date] = { tx: x, tn: n, src: 'Saisie' };
        ecrire(F.setDoc(F.doc(db, 'ConsoMeteo', date.slice(0, 4)), { j: j }, { merge: true }), 'Météo');
        D.meteoFb = Object.assign({}, D.meteoFb || {}, j);
        return bootstrap();
      });
    },
    /* Mise à jour Météo-France : fonction Firebase conso-api */
    majMeteo: function () {
      return prets().then(function () { return fonction({ action: 'meteo' }); }).then(function (r) { return relireMeteo().then(function () { return r; }); });
    },
    /* Météo d'une année précédente (DJU / DJF mensuels) : fonction Firebase seulement */
    majMeteoAnnee: function (annee) {
      return prets().then(function () { return fonction({ action: 'meteo', annee: Number(annee) }); }).then(function (r) {
        if (!r || String(r.annee) !== String(annee)) throw new Error('La fonction Firebase conso-api est à redéployer (Cloud Shell, voir functions/conso-api/LISEZMOI.md) pour récupérer les années précédentes.');
        return relireMeteo().then(function () { return r; });
      }, function (e) {
        if (e.absente) throw new Error('Fonction Firebase conso-api injoignable.');
        throw e;
      });
    },
    /* Photovoltaïque et eau : pv-eau.js (Firestore) */
    pvMois: function (m) { return prets().then(function () { return window.CONSO_PV.pvMois(m); }); },
    pvEnregistrer: function (p) { if (lecture) return refusLecture(); return window.CONSO_PV.pvEnregistrer(p); },
    pvSupprimerIndispo: function (k) { if (lecture) return refusLecture(); return window.CONSO_PV.pvSupprimerIndispo(k); },
    getEauSynthese: function () { return demarrage.then(function () { return window.CONSO_PV.getEauSynthese(); }); },
    fbPublier: function () { return true; }
  };

  function appel(fn, args) {
    if (lecture && MODIFS.indexOf(fn) >= 0) return refusLecture();
    var EXT = window.CONSO_EXT || {};
    if (EXT[fn]) return Promise.resolve().then(function () { return EXT[fn].apply(null, args); });
    if (LOCAL[fn]) return Promise.resolve().then(function () { return LOCAL[fn].apply(null, args); });
    return Promise.reject(new Error('Fonction « ' + fn + ' » inconnue (l\'appli n\'utilise plus de script Google).'));
  }
  function runner(ok, ko) {
    return new Proxy({}, { get: function (_, p) {
      if (p === 'withSuccessHandler') return function (h) { return runner(h, ko); };
      if (p === 'withFailureHandler') return function (h) { return runner(ok, h); };
      if (p === 'withUserObject') return function () { return runner(ok, ko); };
      return function () {
        appel(p, [].slice.call(arguments)).then(function (d) { if (ok) ok(d); }, function (e) { if (ko) ko(e); else console.error(e); });
      };
    } });
  }
  window.google = { script: { run: runner(null, null), host: { close: function () {}, setHeight: function () {}, setWidth: function () {}, editor: {} } } };
  /* Outils pour rapports.js (rapports PDF, export CSV, charte faits dans l'appli) */
  window.CONSO_FB = {
    D: D, appel: appel, prets: prets, resynchroniser: resynchroniser, ensureAuth: ensureAuth, reglage: reglage, fbErr: fbErr,
    script: function (fn, args) { return appel(fn, args || []); }, // ancien nom, gardé pour rapports.js
    fonction: fonction,
    /** Production PV du hall 4.3 (FusionSolar) par la fonction Firebase : liste [{date, production_kWh}] du mois de la date */
    fusionsolar: function (date) { return prets().then(function () { return fonction({ action: 'fusionsolar', type: 'jour', date: date }); }); },
    lireDoc: function (coll, id) {
      return demarrage.then(function () { return F.getDoc(F.doc(db, coll, id)); }).then(function (s) { return s.exists() ? s.data() : null; });
    },
    lectureSeule: function () { return lecture; },
    /** Le responsable débloque la modification sur cet appareil avec le code des réglages */
    deverrouiller: function () { return session(true).then(function () { majLecture(); return !lecture; }); },
    ecrireDoc: function (coll, id, data) { if (lecture) return refusLecture(); return reglage(function () { return F.setDoc(F.doc(db, coll, id), data); }); }
  };
})();
