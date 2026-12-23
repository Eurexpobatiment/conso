/* Consommations Halls – rapports PDF, export CSV et charte, faits dans l'appli (plus par le script Google).
 * - Rapport salon : mêmes données, mêmes phrases d'interprétation et même mise en page (charte GL events Lyon) que le script.
 * - Rapport PV mensuel : données PV de Firestore (ConsoPV, pv-eau.js), PDF fait ici.
 * - Export CSV : calculé ici à partir de Firebase.
 * - Charte (photo et logo de la page de garde) : Firebase, document ConsoServeur/charte.
 * Le PDF est fabriqué dans le navigateur (html2canvas + jsPDF) : texte en image, pas sélectionnable.
 */
(function () {
  'use strict';
  var FB = window.CONSO_FB;
  if (!FB) { console.warn('rapports.js : donnees.js absent'); return; }
  var LIBS = {
    h2c: 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js',
    pdf: 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js',
    zip: 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js'
  };
  var charge = {};
  function lib(k) {
    if (charge[k]) return charge[k];
    return (charge[k] = new Promise(function (ok, ko) {
      var s = document.createElement('script'); s.src = LIBS[k]; s.async = true;
      s.onload = function () { ok(); };
      s.onerror = function () { delete charge[k]; ko(new Error('Bibliothèque PDF non chargée (connexion internet nécessaire la première fois).')); };
      document.head.appendChild(s);
    }));
  }

  /* ================= utilitaires (repris du script) ================= */
  var M = window.M;
  function isN_(v) { return typeof v === 'number' && isFinite(v); }
  function n0_(v) { var n = M.num(v); return n === '' ? 0 : n; }
  function fr_(v, d) {
    if (!isN_(v)) return '—';
    d = d === undefined ? 1 : d;
    var p = Math.abs(v).toFixed(d).split('.');
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return (v < 0 && +Math.abs(v).toFixed(d) !== 0 ? '-' : '') + p.join(',');
  }
  function u_(v, d, unit) { return isN_(v) ? fr_(v, d) + (unit ? ' ' + unit : '') : '—'; }
  function pc_(v, signe) { return isN_(v) ? (signe && v > 0 ? '+' : '') + Math.round(v * 100) + ' %' : '—'; }
  function h_(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function dfr_(iso) { if (!iso) return '—'; var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function dcourt_(iso) { var p = iso.split('-'); return p[2] + '/' + p[1]; }
  function r1_(v, d) { var k = Math.pow(10, d === undefined ? 1 : d); return Math.round(v * k) / k; }
  function moy_(a) { return a.reduce(function (t, x) { return t + x; }, 0) / a.length; }
  function mediane_(a) { var b = a.slice().sort(function (x, y) { return x - y; }), m = Math.floor(b.length / 2); return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }
  function pearson_(x, y) {
    var mx = moy_(x), my = moy_(y), sxy = 0, sxx = 0, syy = 0;
    for (var i = 0; i < x.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += Math.pow(x[i] - mx, 2); syy += Math.pow(y[i] - my, 2); }
    return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
  }
  var dayNum_ = function (d) { return M.dayNum(d); }, isoFromDayNum_ = function (n) { return M.isoFromDayNum(n); };
  function paris(f) {
    var p = {}; new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    if (f === 'iso') return p.year + '-' + p.month + '-' + p.day;
    if (f === 'jour') return p.day + '/' + p.month + '/' + p.year;
    return p.day + '/' + p.month + '/' + p.year + ' à ' + p.hour + ':' + p.minute;
  }

  /* ================= charte ================= */
  var CH = { vert: '#00AB89', fonce: '#004C46', texte: '#334155', gris: '#64748B', clair: '#F4F4F2', ligne: '#E2E8F0',
    vertPale: '#E6F6F2', vertClair: '#7FD5C4', orange: '#FBAE40', corail: '#F26B43', ardoise: '#94A3B8' };
  var CHARTE = null; // { photo, logo, source }
  function lireCharte() {
    return FB.lireDoc('ConsoServeur', 'charte').then(function (c) { CHARTE = c || {}; return CHARTE; }, function () { CHARTE = CHARTE || {}; return CHARTE; });
  }
  function chImg_(role) {
    var v = CHARTE && CHARTE[role] || '';
    if (!v && role === 'logo') v = FB.D.logo || '';
    return v;
  }
  function chEsc_(s) { return h_(s); }
  /* Styles du rapport. Les marges de page et la bande verte sont posées à la mise en page PDF. */
  function chCss_() {
    return '.rp *{box-sizing:content-box}.rp{font-family:Arial,Helvetica,sans-serif;font-size:9.5pt;color:' + CH.texte + ';background:#fff;line-height:1.25}' +
      '.rp h1{font-size:22pt;color:' + CH.fonce + ';margin:4mm 0 1mm;font-weight:bold;letter-spacing:-.2pt}' +
      '.rp .sub{color:' + CH.vert + ';font-size:11pt;font-weight:bold;margin:0 0 5mm}' +
      '.rp h2{font-size:16pt;color:' + CH.fonce + ';font-weight:bold;margin:7mm 0 2.5mm;letter-spacing:-.2pt}' +
      '.rp h3{font-size:10pt;color:' + CH.texte + ';text-decoration:underline;margin:4mm 0 1.5mm}' +
      '.rp h3.t3{font-size:12pt;color:' + CH.fonce + ';text-decoration:none;margin:5mm 0 2mm}' +
      '.rp p{margin:1.5mm 0;line-height:1.38}.rp b{color:#1E293B}' +
      '.rp ul{margin:1mm 0 1mm 5mm;padding:0 0 0 4mm}.rp li{margin:1.4mm 0;line-height:1.38}' +
      '.rp table{border-collapse:collapse;width:100%;margin:2mm 0}' +
      // l'appli met « white-space:nowrap » sur toutes ses cellules : sans ceci, les tableaux larges et le pied de page débordent à droite et sont coupés dans le PDF
      '.rp th,.rp td{white-space:normal}' +
      '.rp th{background:' + CH.fonce + ';color:#fff;font-weight:bold;font-size:8.5pt;padding:4px 6px;text-align:right}' +
      '.rp th.l,.rp td.l{text-align:left}' +
      '.rp td{border-bottom:1px solid ' + CH.ligne + ';padding:3.5px 6px;font-size:8.5pt;text-align:right}' +
      '.rp tr.tot td{font-weight:bold;background:' + CH.vertPale + ';color:' + CH.fonce + ';border-bottom:0}' +
      '.rp tr.hl td{font-weight:bold;color:' + CH.fonce + '}' +
      '.rp table.kt{border-collapse:separate;border-spacing:2.5mm;margin:0 -2.5mm 0 -2.5mm;width:calc(100% + 2.5mm);table-layout:fixed}' +
      '.rp table.kt td{background:' + CH.clair + ';border:0;border-top:3px solid ' + CH.vert + ';padding:3mm 3mm 2.5mm;vertical-align:top;text-align:left;width:25%}' +
      '.rp .kv{font-size:14pt;font-weight:bold;color:' + CH.fonce + ';line-height:1.1}.rp .kl{font-size:7.8pt;color:' + CH.gris + ';margin-top:1mm;line-height:1.25;white-space:normal}' +
      '.rp .syn{background:' + CH.vertPale + ';border-left:4px solid ' + CH.vert + ';padding:2mm 4mm;margin:2mm 0}' +
      '.rp .note{background:#FFF6E5;border-left:4px solid ' + CH.orange + ';padding:2mm 4mm;margin:2mm 0}' +
      '.rp .muted{color:' + CH.gris + ';font-size:8pt}.rp .img{text-align:center;margin:2mm 0}.rp .img img{max-width:100%}' +
      '.rp .h2n{color:' + CH.vert + ';margin-right:3mm}' +
      '.rp .toc{margin:8mm 0 0}.rp .toct{font-size:16pt;color:' + CH.fonce + ';font-weight:bold;letter-spacing:-.2pt;padding-bottom:2mm;border-bottom:3px solid ' + CH.vert + ';margin:0 0 2mm}' +
      '.rp .toce{display:flex;align-items:baseline;padding:2.4mm 0;font-size:10.5pt;border-bottom:1px solid ' + CH.ligne + '}' +
      '.rp .tocn{width:9mm;flex:none;color:' + CH.vert + ';font-weight:bold}.rp .tocl{flex:none;color:' + CH.texte + '}' +
      '.rp .tocd{flex:1;border-bottom:1px dotted ' + CH.ardoise + ';margin:0 2.5mm;height:0;position:relative;top:-1mm}' +
      '.rp .tocp{flex:none;min-width:8mm;text-align:right;font-weight:bold;color:' + CH.fonce + '}';
  }
  /** Page de garde (210 × 297 mm) */
  function chCouverture_(titre, sousTitre, lignes) {
    var logo = chImg_('logo'), photo = chImg_('photo');
    return '<div class="rp" style="width:210mm;height:297mm;overflow:hidden;display:flex">' +
      '<div style="width:41%;background:' + CH.clair + ';padding:16mm 6mm 10mm 14mm;box-sizing:border-box;position:relative">' +
      (logo ? '<img src="' + logo + '" style="width:62mm">' : '') +
      '<div style="position:absolute;top:120mm;left:14mm;font-size:29pt;line-height:1.08;color:#111827;letter-spacing:.3pt">HOME OF<br>EXCELLENCE</div>' +
      '<div style="position:absolute;bottom:14mm;left:14mm;font-size:8.5pt;font-style:italic;color:#1F2937">Édité le ' + paris('jour') + '</div>' +
      '</div>' +
      '<div style="width:59%;background:' + CH.vert + ';padding:16mm 14mm 10mm 0;box-sizing:border-box">' +
      '<div style="text-align:right;font-size:7.5pt;color:#05211E;line-height:1.4">CENTRE DE CONGRÈS DE LYON<br>EUREXPO LYON<br>LA SUCRIÈRE<br>MATMUT STADIUM</div>' +
      '<div style="display:flex;margin-top:22mm;background:' + CH.fonce + '"><div style="width:16mm;flex:none"></div>' +
      (photo ? '<img src="' + photo + '" style="width:calc(100% - 16mm);display:block">' : '<div style="height:85mm"></div>') + '</div>' +
      '<div style="margin-top:40mm;text-align:right;color:#05211E;font-size:21pt;font-weight:bold;line-height:1.15">' + chEsc_(titre) + '</div>' +
      (sousTitre ? '<div style="margin-top:3mm;text-align:right;color:#05211E;font-size:14pt;font-weight:bold">' + chEsc_(sousTitre) + '</div>' : '') +
      (lignes && lignes.length ? '<div style="margin-top:3mm;text-align:right;color:#05211E;font-size:9.5pt;line-height:1.45">' + lignes.map(chEsc_).join('<br>') + '</div>' : '') +
      '</div></div>';
  }
  function chFin_(texte) {
    var logo = chImg_('logo');
    return '<table style="margin-top:8mm"><tr><td class="l" style="border:0;border-top:1px solid ' + CH.ligne + ';color:' + CH.gris + ';font-size:7.5pt;padding-top:2mm;line-height:1.35">' +
      (texte || '') + '</td><td style="border:0;border-top:1px solid ' + CH.ligne + ';width:42mm;padding-top:2mm">' +
      (logo ? '<img src="' + logo + '" style="width:36mm">' : '') + '</td></tr></table>';
  }
  /* Pictogrammes des tuiles : [tracé 24 × 24, couleur] */
  var PICTO = {
    ext: ['<path d="M7 18a4.5 4.5 0 0 1-.5-9A6 6 0 0 1 18 8.5 4.8 4.8 0 0 1 17.5 18z"/>', '#0284C7'],
    temp: ['<path d="M14 14.8V4a2 2 0 1 0-4 0v10.8a4 4 0 1 0 4 0z"/>', '#D97706'],
    ok: ['<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>', '#00AB89'],
    dju: ['<path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17"/>', '#0284C7'],
    elec: ['<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>', '#00AB89'],
    gaz: ['<path d="M12 3c.5 3.5 5.5 6 5.5 11a5.5 5.5 0 0 1-11 0c0-2 1-3.5 2-4.5.3 1.5 1 2 1.5 2C10.5 9 10 6 12 3z"/>', '#F26B43'],
    cvc: ['<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8a2.5 2.5 0 1 1-2.5 2.5"/>', '#004C46'],
    perf: ['<path d="M4 18a9 9 0 1 1 16 0"/><path d="M12 14l4-5"/>', '#004C46'],
    ecart: ['<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>', '#004C46'],
    pv: ['<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', '#E09400'],
    co2: ['<path d="M20 4C10 4 5 9 5 15c0 3 2 5 5 5 6 0 10-6 10-16zM4 21c2-5 5-8 10-11"/>', '#4D7C0F'],
    dechets: ['<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>', '#64748B'],
    inj: ['<path d="M12 20V6M6 12l6-6 6 6M4 3h16"/>', '#004C46'],
    park: ['<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M10 17V7.5h3a2.8 2.8 0 0 1 0 5.6h-3"/>', '#00AB89'],
    hall: ['<path d="M3 21V9l9-5 9 5v12M3 21h18M9 21v-7h6v7"/>', '#3DB8A0'],
    horloge: ['<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>', '#64748B'],
    m2: ['<path d="M4 9V4h5M20 15v5h-5M4 4l16 16"/>', '#64748B'],
    jour: ['<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>', '#64748B'],
    euro: ['<path d="M18 6a7 7 0 1 0 0 12M4 10h9M4 14h9"/>', '#004C46']
  };
  function picto_(k) {
    var p = PICTO[k]; if (!p) return '';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="' + p[1] + '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex:none">' + p[0] + '</svg>';
  }
  /** Valeur d'une tuile : le nombre en grand, l'unité en petit */
  function kv_(v) {
    if (/^\d+ h \d/.test(v)) return v; // durée « 1 h 45 »
    var m = String(v).match(/^([+\-−]?[\d][\d ,]*?)\s*([^\d, ].*)$/);
    return m ? m[1].trim() + ' <span style="font-size:9pt;color:' + CH.gris + '">' + m[2] + '</span>' : v;
  }
  /** Tuiles de chiffres clés : [valeur, libellé, pictogramme facultatif] */
  function chTuiles_(list, n) {
    n = n || 4;
    var h = '<table class="kt">';
    for (var i = 0; i < list.length; i += n) {
      h += '<tr>';
      for (var j = 0; j < n; j++) {
        var p = list[i + j], k = p && PICTO[p[2]];
        h += !p ? '<td style="background:none;border-top:0"></td>'
          : k ? '<td style="border-top-color:' + k[1] + '"><div style="display:flex;align-items:center">' + picto_(p[2]) + '<div class="kv" style="margin-left:2mm">' + kv_(p[0]) + '</div></div><div class="kl">' + p[1] + '</div></td>'
          : '<td><div class="kv">' + p[0] + '</div><div class="kl">' + p[1] + '</div></td>';
      }
      h += '</tr>';
    }
    return h + '</table>';
  }

  /* ================= graphiques (SVG → PNG) ================= */
  var IMGS = []; // { id, svg, w }
  function img_(svg, w) {
    if (!svg) return '';
    var id = 'rpimg' + IMGS.length; IMGS.push({ id: id, svg: svg, w: w || 640 });
    return '<div class="img"><img id="' + id + '" style="width:' + (w ? Math.min(w, 690) : 640) + 'px;max-width:100%"></div>';
  }
  function svgPng(svg) {
    return new Promise(function (ok) {
      var m = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/), W = m ? +m[1] : 800, H = m ? +m[2] : 400;
      var im = new Image();
      im.onload = function () {
        var c = document.createElement('canvas'), k = 2; c.width = W * k; c.height = H * k;
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        try { ok(c.toDataURL('image/png')); } catch (e) { ok(''); }
      };
      im.onerror = function () { ok(''); };
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }
  var FONT = 'font-family="Arial, Helvetica, sans-serif"';
  function e_(t) { return h_(t); }
  function pasAxe(max) {
    if (!(max > 0)) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(max / 5))), r = max / 5 / p;
    return (r > 5 ? 10 : r > 2 ? 5 : r > 1 ? 2 : 1) * p;
  }
  function nb(v) { var s = Math.abs(v) >= 100 ? fr_(v, 0) : Math.abs(v) >= 10 ? fr_(v, 1).replace(/,0$/, '') : fr_(v, 2).replace(/0$/, '').replace(/,0$/, ''); return s; }
  /** Légende sur une ou plusieurs lignes (retour à la ligne quand elle dépasse la largeur du graphique) */
  function legLignes_(series, x0, W) {
    var lignes = [[]], larg = [0], max = W - 2 * Math.max(16, Math.min(x0, 40));
    series.forEach(function (sr) {
      if (sr.noLeg) return;
      var it = { t: sr.name, c: sr.color, dash: sr.dash }, w = 22 + it.t.length * 6.6 + 14, k = lignes.length - 1;
      if (lignes[k].length && larg[k] + w > max) { lignes.push([]); larg.push(0); k++; }
      lignes[k].push(it); larg[k] += w;
    });
    return { lignes: lignes, larg: larg };
  }
  function legNb_(series, x0, W) { return legLignes_(series, x0, W).lignes.length; }
  function legende(series, x0, y, W) {
    var s = '', L = legLignes_(series, x0, W);
    L.lignes.forEach(function (items, k) {
      var x = Math.max(16, (W - L.larg[k]) / 2), yy = y + k * 18;
      items.forEach(function (it) {
        s += it.dash ? '<line x1="' + x + '" y1="' + (yy - 4) + '" x2="' + (x + 16) + '" y2="' + (yy - 4) + '" stroke="' + it.c + '" stroke-width="2" stroke-dasharray="4 3"/>'
          : '<rect x="' + x + '" y="' + (yy - 10) + '" width="14" height="10" rx="2" fill="' + it.c + '"/>';
        s += '<text x="' + (x + 20) + '" y="' + yy + '" font-size="12" fill="#334155">' + e_(it.t) + '</text>';
        x += 22 + it.t.length * 6.6 + 14;
      });
    });
    return s;
  }
  /** Colonne à sommet arrondi, posée en bas */
  function colArr_(x, y, w, h) {
    var r = Math.min(4, w / 3, h), f = function (v) { return v.toFixed(1); };
    return 'M' + f(x) + ' ' + f(y + h) + 'V' + f(y + r) + 'Q' + f(x) + ' ' + f(y) + ' ' + f(x + r) + ' ' + f(y) + 'H' + f(x + w - r) + 'Q' + f(x + w) + ' ' + f(y) + ' ' + f(x + w) + ' ' + f(y + r) + 'V' + f(y + h) + 'Z';
  }
  /** Colonnes (groupées ou empilées). bandes : [bool] fond clair sous certaines colonnes. o = { labels, series:[{name,color,values}], stacked, title, ytitle, w, h, legend } */
  function colonnes(o) {
    var W = o.w || 760, H = o.h || 320, L = 58, R = 16, T = o.title ? 34 : 14, B = o.legend ? 58 : 36;
    var lgPlus = o.legend ? (legNb_(o.series, L, W) - 1) * 18 : 0; H += lgPlus;
    var ph0 = H - T - B - lgPlus;
    var n = o.labels.length, pw = W - L - R, ph = ph0;
    var max = 0;
    for (var i = 0; i < n; i++) {
      if (o.stacked) { var t = 0; o.series.forEach(function (s) { t += Math.max(0, s.values[i] || 0); }); max = Math.max(max, t); }
      else o.series.forEach(function (s) { max = Math.max(max, s.values[i] || 0); });
    }
    var st = pasAxe(max || 1), top = Math.ceil((max || 1) / st) * st;
    var Y = function (v) { return T + ph - v / top * ph; };
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" ' + FONT + '><rect width="' + W + '" height="' + H + '" fill="#fff"/>';
    if (o.title) s += '<text x="' + (W / 2) + '" y="20" text-anchor="middle" font-size="14" font-weight="bold" fill="#004C46">' + e_(o.title) + '</text>';
    (o.bandes || []).forEach(function (b, k) { if (b) s += '<rect x="' + (L + k * pw / n).toFixed(1) + '" y="' + T + '" width="' + (pw / n + 0.5).toFixed(1) + '" height="' + ph + '" fill="#E6F6F2"/>'; });
    for (var v = 0; v <= top + 1e-9; v += st) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#E2E8F0"/><text x="' + (L - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end" font-size="11" fill="#64748B">' + nb(v) + '</text>';
    if (o.ytitle) s += '<text transform="translate(14,' + (T + ph / 2) + ') rotate(-90)" text-anchor="middle" font-size="11" fill="#64748B">' + e_(o.ytitle) + '</text>';
    var bw = pw / n, k = o.stacked ? 1 : o.series.length, gap = Math.min(bw * 0.25, 10), cw = (bw - gap) / k;
    if (!o.stacked) cw = Math.min(cw, 46);
    var pasLab = Math.max(1, Math.ceil(n / Math.floor(pw / 30)));
    for (i = 0; i < n; i++) {
      var x = o.stacked ? L + i * bw + gap / 2 : L + i * bw + (bw - cw * k) / 2, acc = 0, der = -1;
      if (o.stacked) o.series.forEach(function (sr, j) { if ((sr.values[i] || 0) > 0) der = j; });
      o.series.forEach(function (sr, j) {
        var val = Math.max(0, sr.values[i] || 0); if (!val) return;
        var y0 = o.stacked ? Y(acc + val) : Y(val), hh = o.stacked ? Y(acc) - Y(acc + val) : Y(0) - Y(val);
        var xx = o.stacked ? x : x + j * cw, ww = Math.max(1, cw - (o.stacked ? 0 : 2)); hh = Math.max(0, hh);
        s += !o.stacked || j === der ? '<path d="' + colArr_(xx, y0, ww, hh) + '" fill="' + sr.color + '"/>'
          : '<rect x="' + xx.toFixed(1) + '" y="' + y0.toFixed(1) + '" width="' + ww.toFixed(1) + '" height="' + hh.toFixed(1) + '" fill="' + sr.color + '"/>';
        if (!o.stacked && cw >= 26) s += '<text x="' + (xx + ww / 2).toFixed(1) + '" y="' + (y0 - 4).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="bold" fill="#334155">' + nb(val) + '</text>';
        acc += val;
      });
      if (i % pasLab === 0) s += '<text x="' + (L + i * bw + bw / 2).toFixed(1) + '" y="' + (T + ph + 16) + '" text-anchor="middle" font-size="' + (n > 20 ? 10 : 11) + '" fill="#334155">' + e_(o.labels[i]) + '</text>';
    }
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(0) + '" y2="' + Y(0) + '" stroke="#94A3B8"/>';
    if (o.moyenne && !o.stacked) { // moyenne des jours relevés, en pointillés
      var mm = o.moyV;
      if (mm) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(mm).toFixed(1) + '" y2="' + Y(mm).toFixed(1) + '" stroke="#334155" stroke-opacity=".6" stroke-width="1.5" stroke-dasharray="6 4"/>' +
        '<text x="' + (W - R) + '" y="20" text-anchor="end" font-size="12" fill="#64748B">- - moyenne ' + nb(mm) + ' ' + o.moyenne + ' / jour</text>';
    }
    if (o.legend) s += legende(o.series, L, H - 14 - lgPlus, W);
    return s + '</svg>';
  }
  /** Courbes. series:[{name,color,values (null = trou), dash}] */
  function courbes(o) {
    var W = o.w || 760, H = o.h || 340, L = 46, R = 16, T = o.title ? 34 : 14, B = 58;
    var lgPlus = (legNb_(o.series, L, W) - 1) * 18; H += lgPlus;
    var n = o.labels.length, pw = W - L - R, ph = H - T - B - lgPlus, vals = [];
    o.series.forEach(function (sr) { sr.values.forEach(function (v) { if (isN_(v)) vals.push(v); }); });
    if (!vals.length) return '';
    if (o.bande) vals.push(o.bande[0], o.bande[1]);
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), st = pasAxe(Math.max(1, mx - mn));
    var lo = Math.floor(mn / st) * st, hi = Math.ceil(mx / st) * st; if (hi === lo) hi = lo + st;
    var X = function (i) { return L + (n === 1 ? pw / 2 : i * pw / (n - 1)); }, Y = function (v) { return T + ph - (v - lo) / (hi - lo) * ph; };
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" ' + FONT + '><rect width="' + W + '" height="' + H + '" fill="#fff"/>';
    if (o.title) s += '<text x="' + (W / 2) + '" y="20" text-anchor="middle" font-size="14" font-weight="bold" fill="#004C46">' + e_(o.title) + '</text>';
    if (o.bande) s += '<rect x="' + L + '" y="' + Y(o.bande[1]) + '" width="' + pw + '" height="' + (Y(o.bande[0]) - Y(o.bande[1])) + '" fill="#CDEEE5"/>';
    for (var v = lo; v <= hi + 1e-9; v += st) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#E2E8F0"/><text x="' + (L - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end" font-size="11" fill="#64748B">' + nb(v) + '</text>';
    var pasLab = Math.max(1, Math.ceil(n / Math.floor(pw / 46)));
    for (var i = 0; i < n; i += pasLab) s += '<text x="' + X(i).toFixed(1) + '" y="' + (T + ph + 16) + '" text-anchor="middle" font-size="11" fill="#334155">' + e_(o.labels[i]) + '</text>';
    if (o.entre) { // surface entre deux courbes (mini – maxi)
      var hau = [], bas = []; o.series[o.entre[0]].values.forEach(function (v, i) { var w = o.series[o.entre[1]].values[i]; if (isN_(v) && isN_(w)) { bas.unshift(X(i).toFixed(1) + ',' + Y(v).toFixed(1)); hau.push(X(i).toFixed(1) + ',' + Y(w).toFixed(1)); } });
      if (hau.length > 1) s += '<polygon points="' + hau.concat(bas).join(' ') + '" fill="#004C46" fill-opacity=".07"/>';
    }
    o.series.forEach(function (sr) {
      var pts = []; sr.values.forEach(function (v, i) { if (isN_(v)) pts.push(X(i).toFixed(1) + ',' + Y(v).toFixed(1)); }); // trous interpolés, comme le script
      if (!pts.length) return;
      s += '<polyline fill="none" stroke="' + sr.color + '" stroke-width="' + (sr.gras ? 3 : 2) + '" stroke-linejoin="round" points="' + pts.join(' ') + '"' + (sr.dash ? ' stroke-dasharray="4 4"' : '') + '/>';
      if (!sr.dash) pts.forEach(function (p) { var q = p.split(','); s += '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="' + (sr.gras ? 4.5 : 3) + '" fill="' + sr.color + '" stroke="#fff" stroke-width="1.5"/>' + (sr.gras ? '<text x="' + q[0] + '" y="' + (+q[1] - 9) + '" text-anchor="middle" font-size="11" font-weight="bold" fill="' + sr.color + '">' + (isN_(+q[1]) ? fr_(lo + (T + ph - q[1]) / ph * (hi - lo), 1) : '') + '</text>' : ''); });
    });
    s += legende(o.series, L, H - 14 - lgPlus, W);
    return s + '</svg>';
  }
  /** Camembert : parts = [[libellé, valeur, couleur]] */
  function camembert(o) {
    var W = o.w || 760, H = o.h || 380, cx = 200, cy = 40 + (H - 50) / 2, r = (H - 70) / 2;
    var tot = o.parts.reduce(function (a, p) { return a + p[1]; }, 0); if (!(tot > 0)) return '';
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" ' + FONT + '><rect width="' + W + '" height="' + H + '" fill="#fff"/>';
    if (o.title) s += '<text x="' + (W / 2) + '" y="22" text-anchor="middle" font-size="14" font-weight="bold" fill="#004C46">' + e_(o.title) + '</text>';
    var a = -Math.PI / 2;
    o.parts.forEach(function (p, i) {
      var f = p[1] / tot, b = a + f * 2 * Math.PI;
      if (f >= 0.9999) s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + p[2] + '"/>';
      else s += '<path d="M' + cx + ' ' + cy + 'L' + (cx + r * Math.cos(a)).toFixed(1) + ' ' + (cy + r * Math.sin(a)).toFixed(1) + 'A' + r + ' ' + r + ' 0 ' + (f > 0.5 ? 1 : 0) + ' 1 ' +
        (cx + r * Math.cos(b)).toFixed(1) + ' ' + (cy + r * Math.sin(b)).toFixed(1) + 'Z" fill="' + p[2] + '" stroke="#fff" stroke-width="2.5"/>';
      var m = (a + b) / 2;
      if (f >= 0.04) s += '<text x="' + (cx + r * 0.8 * Math.cos(m)).toFixed(1) + '" y="' + (cy + r * 0.8 * Math.sin(m) + 5).toFixed(1) + '" text-anchor="middle" font-size="13" font-weight="bold" fill="#fff">' + Math.round(f * 100) + ' %</text>';
      var ly = cy - o.parts.length * 13 + i * 26 + 8;
      s += '<rect x="400" y="' + (ly - 11) + '" width="14" height="14" rx="3" fill="' + p[2] + '"/><text x="422" y="' + ly + '" font-size="13" fill="#334155">' + e_(p[0]) + ' · ' + fr_(p[1], o.dec === undefined ? 1 : o.dec) + ' ' + (o.unite || 'MWh') + '</text>';
      a = b;
    });
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 0.6).toFixed(1) + '" fill="#fff"/><text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" font-size="26" font-weight="bold" fill="#004C46">' + fr_(tot, tot >= 1000 ? 0 : 1) + '</text>' +
      '<text x="' + cx + '" y="' + (cy + 23) + '" text-anchor="middle" font-size="12" fill="#64748B">' + (o.unite || 'MWh') + '</text>';
    return s + '</svg>';
  }
  /** Barres horizontales (une valeur par ligne, couleur par ligne) */
  function barresH(o) {
    var n = o.rows.length, W = o.w || 760, LW = 300, T = o.title ? 36 : 12, rh = 26, B = o.legend ? 44 : 24, H = T + n * rh + B;
    if (o.legend) H += (legNb_(o.legend, 20, W) - 1) * 18;
    var Hleg = o.legend ? T + n * rh + B - 10 : 0;
    var max = Math.max.apply(null, o.rows.map(function (r) { return r.v; }).concat([0])) || 1, st = pasAxe(max), top = Math.ceil(max / st) * st;
    var pw = W - LW - 50, X = function (v) { return LW + v / top * pw; };
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" ' + FONT + '><rect width="' + W + '" height="' + H + '" fill="#fff"/>';
    if (o.title) s += '<text x="' + (W / 2) + '" y="22" text-anchor="middle" font-size="14" font-weight="bold" fill="#004C46">' + e_(o.title) + '</text>';
    for (var v = 0; v <= top + 1e-9; v += st) s += '<line x1="' + X(v) + '" x2="' + X(v) + '" y1="' + T + '" y2="' + (T + n * rh) + '" stroke="#E2E8F0"/><text x="' + X(v) + '" y="' + (T + n * rh + 15) + '" text-anchor="middle" font-size="10" fill="#64748B">' + nb(v) + '</text>';
    o.rows.forEach(function (r, i) {
      var y = T + i * rh;
      s += '<text x="' + (LW - 8) + '" y="' + (y + rh / 2 + 4) + '" text-anchor="end" font-size="10.5" fill="#334155"' + (r.gras ? ' font-weight="bold"' : '') + '>' + e_(r.t) + '</text>';
      s += '<rect x="' + LW + '" y="' + (y + 4) + '" width="' + Math.max(1, X(r.v) - LW).toFixed(1) + '" height="' + (rh - 8) + '" fill="' + r.c + '"/>';
      s += '<text x="' + (X(r.v) + 4).toFixed(1) + '" y="' + (y + rh / 2 + 4) + '" font-size="10" fill="#334155">' + fr_(r.v, 3) + '</text>';
    });
    if (o.legend) s += legende(o.legend, 20, Hleg, W);
    return s + '</svg>';
  }

  /** Comparaison en colonnes, du plus petit au plus grand, avec la médiane. rows : [{t, v, c, gras}] */
  function comparV_(o) {
    var n = o.rows.length, W = o.w || 760, H = 370, L = 48, R = 12, T = 40, B = 118, pw = W - L - R, ph = H - T - B, bw = pw / n, w = Math.min(40, bw * 0.68);
    var max = Math.max.apply(null, o.rows.map(function (r) { return r.v; })) || 1, st = pasAxe(max), top = Math.ceil(max / st) * st, Y = function (v) { return T + ph - v / top * ph; };
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" ' + FONT + '><rect width="' + W + '" height="' + H + '" fill="#fff"/>' +
      '<text x="' + (W / 2) + '" y="20" text-anchor="middle" font-size="14" font-weight="bold" fill="#004C46">' + e_(o.title) + '</text>';
    for (var v = 0; v <= top + 1e-9; v += st) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#E2E8F0"/><text x="' + (L - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end" font-size="11" fill="#64748B">' + nb(v) + '</text>';
    if (isN_(o.mediane)) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(o.mediane) + '" y2="' + Y(o.mediane) + '" stroke="#334155" stroke-width="1.5" stroke-dasharray="6 4"/>';
    o.rows.forEach(function (r, i) {
      var c = L + (i + 0.5) * bw, y = Y(r.v);
      s += '<path d="' + colArr_(c - w / 2, y, w, Math.max(1, T + ph - y)) + '" fill="' + r.c + '"/>';
      if (bw >= 27 || r.gras) s += '<text x="' + c.toFixed(1) + '" y="' + (y - 5).toFixed(1) + '" text-anchor="middle" font-size="' + (r.gras ? 12 : 10) + '" font-weight="bold" fill="' + (r.gras ? '#004C46' : '#64748B') + '" stroke="#fff" stroke-width="3" paint-order="stroke">' + fr_(r.v, 3) + '</text>';
      s += '<text transform="translate(' + (c + 4).toFixed(1) + ',' + (T + ph + 13) + ') rotate(-45)" text-anchor="end" font-size="10"' + (r.gras ? ' font-weight="bold" fill="#004C46"' : ' fill="#334155"') + '>' + e_(r.t) + '</text>';
    });
    return s + legende(o.legend, 20, H - 10, W) + '</svg>';
  }

  /* ================= plan des halls : même plan que la fiche salon (plan-r0.js, fond AutoCAD) ================= */
  function planSvg_(sel, halls) {
    var surf = {}; (halls || []).forEach(function (h) { surf[h.hall] = h.surface; });
    return window.planR0Svg ? window.planR0Svg(sel || {}, surf) : '';
  }

  /* ================= rapport salon ================= */
  function siteParJour(D) { var m = {}; ((D.srv && D.srv.site) || []).forEach(function (r) { m[r.d] = { d: r.d, e: r.e == null ? null : r.e, g: r.g == null ? null : r.g }; }); return m; }

  function rapportDonnees_(s, tous, P, meteo, D) {
    var o = s.ind, t = o.temp || {};
    var d0 = dayNum_(s.debut), d1 = dayNum_(s.fin), d;
    var ext = [];
    for (d = d0; d <= d1; d++) {
      var iso = isoFromDayNum_(d), m = meteo[iso];
      if (m) { var j = M.djuJour(m, P); ext.push({ date: iso, tx: m.tx, tn: m.tn, tmoy: j.tmoy, dju: j.dju, djf: j.djf }); }
    }
    var R = { s: s, o: o, t: t, P: P, ext: ext, extMoy: '', extMin: '', extMax: '', amplitude: '' };
    if (ext.length) {
      R.extMoy = moy_(ext.map(function (x) { return x.tmoy; }));
      R.extMin = Math.min.apply(null, ext.map(function (x) { return x.tn; }));
      R.extMax = Math.max.apply(null, ext.map(function (x) { return x.tx; }));
      R.amplitude = moy_(ext.map(function (x) { return x.tx - x.tn; }));
    }
    var site = siteParJour(D);
    R.siteJ = [];
    for (d = d0 - 3; d <= d1 + 1; d++) {
      var iso2 = isoFromDayNum_(d), r = site[iso2];
      R.siteJ.push({ date: iso2, e: r ? r.e : null, g: r ? r.g : null, salon: d >= d0 && d <= d1 });
    }
    R.siteOk = R.siteJ.some(function (x) { return x.e !== null || x.g !== null; });
    var extBy = {}, intBy = {};
    ext.forEach(function (x) { extBy[x.date] = x; });
    (t.jours || []).forEach(function (x) { intBy[x.date] = x; });
    R.jours = [];
    for (d = d0; d <= d1; d++) {
      var k = isoFromDayNum_(d);
      R.jours.push({ date: k, ext: extBy[k] || null, int: intBy[k] || null, site: site[k] || null });
    }
    var xs = [], ys = [];
    R.jours.forEach(function (j) { if (j.ext && j.int) { xs.push(j.ext.tmoy); ys.push(j.int.moy); } });
    R.corr = xs.length >= 4 ? pearson_(xs, ys) : null;
    var an = s.debut.slice(0, 4), cat = s.ind.categorie;
    // comparaison avec les salons de la même catégorie (hiver / été / mi-saison) : même année, ou toutes années s'ils sont trop peu
    R.cat = cat;
    var dansCat = function (x) { return cat && x.debut && x.ind && x.ind.perf && x.ind.perf.cat === cat && isN_(x.ind.perf.v) && x.ind.perf.v > 0; };
    var cmp = tous.filter(function (x) { return dansCat(x) && x.debut.slice(0, 4) === an; });
    R.compAns = an;
    if (cmp.filter(function (x) { return x.id !== s.id; }).length < 3) {
      cmp = tous.filter(function (x) { return dansCat(x) && x.debut.slice(0, 4) <= an; });
      var ans = cmp.map(function (x) { return x.debut.slice(0, 4); }).sort();
      if (ans.length) R.compAns = ans[0] === ans[ans.length - 1] ? ans[0] : ans[0] + '-' + ans[ans.length - 1];
    }
    R.comp = cmp.map(function (x) { return { salon: x.salon, debut: x.debut, v: x.ind.perf.v, ici: x.id === s.id, confort: String(x.confort || '').trim().toUpperCase() }; })
      .sort(function (a, b) { return a.v - b.v; });
    // signature énergétique : salons terminés jusqu'à l'année de ce salon, plus ce salon
    R.sign = M.pointsSignature(tous).filter(function (p) { return p.an <= an && p.id !== s.id; });
    R.signIci = s.ind.signature ? { t: s.ind.signature.t, y: s.ind.signature.y, cat: cat } : null;
    var autres = R.comp.filter(function (x) { return !x.ici; }).map(function (x) { return x.v; });
    R.nAutres = autres.length;
    R.mediane = autres.length >= 2 ? mediane_(autres) : null;
    R.rang = 0;
    R.comp.forEach(function (x, i) { if (x.ici) R.rang = i + 1; });
    return R;
  }

  function rapportInterpretation_(R) {
    var s = R.s, o = R.o, t = R.t, P = R.P, auj = paris('iso');
    var C = { synthese: [], meteo: [], temp: [], conso: [], perf: [], qualite: [] };
    var lo = t.seuilBas, hi = t.seuilHaut;
    var j_ = function (n) { return n + ' jour' + (n > 1 ? 's' : ''); };
    // ---- Météo : une seule ligne
    if (R.ext.length) {
      var m = 'Extérieur : <b>' + fr_(R.extMoy) + ' °C</b> en moyenne (' + fr_(R.extMin) + ' à ' + fr_(R.extMax) + ' °C)';
      if (isN_(o.djuJour)) {
        var dj = o.djuJour;
        m += dj >= 10 ? ', temps froid (' + fr_(dj) + ' DJU/jour)' : dj >= 5 ? ', temps frais (' + fr_(dj) + ' DJU/jour)'
          : dj > 0 ? ', temps doux (' + fr_(dj) + ' DJU/jour)' : ', sans besoin de chauffage';
      }
      if (isN_(o.djfJour) && o.djfJour > 0) m += ', ' + fr_(o.djfJour) + ' DJF/jour au-dessus de ' + fr_(o.seuilDJF !== undefined ? o.seuilDJF : P.seuilDJF, 1) + ' °C';
      if (isN_(R.amplitude) && R.amplitude >= 12) m += ', forte amplitude jour / nuit (' + fr_(R.amplitude) + ' °C)';
      C.meteo.push(m + '.');
    } else C.meteo.push('Pas de données météo sur la période.');
    // ---- Températures des halls
    if (t.nVal) {
      var tp = 'Halls : <b>' + fr_(t.moy) + ' °C</b> en moyenne (' + fr_(t.min) + ' à ' + fr_(t.max) + ' °C)';
      if (isN_(t.pctConfort)) {
        tp += ', <b>' + pc_(t.pctConfort) + '</b> des valeurs dans la plage ' + fr_(lo) + ' – ' + fr_(hi) + ' °C';
        if (t.pctFroid >= 0.1 && t.pctFroid >= t.pctChaud) tp += ', le reste surtout en dessous';
        else if (t.pctChaud >= 0.1) tp += ', le reste surtout au-dessus';
      }
      C.temp.push(tp + '.');
      if (t.halls && t.halls.length > 1) {
        var hs = t.halls.slice().sort(function (a, b) { return a.moy - b.moy; }), fro = hs[0], ch = hs[hs.length - 1];
        C.temp.push(ch.moy - fro.moy >= 1.5 ? 'Moyennes par hall de ' + fr_(fro.moy) + ' °C (' + h_(fro.hall) + ') à ' + fr_(ch.moy) + ' °C (' + h_(ch.hall) + ').'
          : 'Températures homogènes entre les halls (écart ' + fr_(ch.moy - fro.moy) + ' °C).');
      }
      var aSurv = (t.halls || []).filter(function (x) { return isN_(x.pctConfort) && x.pctConfort < 0.6; });
      aSurv.sort(function (a, b) { return a.pctConfort - b.pctConfort; });
      var nSurv = aSurv.length; aSurv = aSurv.slice(0, 6);
      if (nSurv) C.temp.push('Moins de 60 % dans la plage' + (nSurv > 6 ? ' (' + nSurv + ' halls, dont)' : '') + ' : ' + aSurv.map(function (x) { return h_(x.hall) + ' (' + pc_(x.pctConfort) + ')'; }).join(', ') + '.');
      if (isN_(lo) && t.jours && t.jours.length >= 2 && t.jours[0].moy < lo && t.jours.slice(1).some(function (x) { return x.moy >= lo; }))
        C.temp.push('Premier jour à ' + fr_(t.jours[0].moy) + ' °C, le temps de la mise en température.');
      if (R.corr !== null) {
        if (R.corr >= 0.7) C.temp.push('Les halls suivent la température extérieure (corrélation ' + fr_(R.corr, 2) + ').');
        else if (R.corr <= 0.3) C.temp.push('Halls stables malgré la météo (corrélation ' + fr_(R.corr, 2) + ').');
      }
    } else if (t.sansHalls) C.temp.push('Aucun hall coché pour ce salon.');
    else C.temp.push('Pas de relevé de température sur la période.');
    // ---- Consommations
    var gaz = n0_(s.gaz), parc = n0_(s.elecParc), gazSite = s.gazSite === undefined ? gaz : n0_(s.gazSite);
    var sim = s.simultanes || [], partage = isN_(s.gazPart);
    if (parc + gazSite > 0) C.conso.push('Parc : <b>' + fr_(parc + gazSite) + ' MWh</b> (électricité ' + fr_(parc) + ' + gaz ' + fr_(gazSite) + '), soit ' + fr_((parc + gazSite) / o.jours) + ' MWh/jour' +
      (sim.length ? ', tous évènements confondus' : '') + '.');
    if (sim.length) {
      var noms = 'En même temps : ' + sim.map(function (x) { return '<b>' + h_(x.salon) + '</b> (' + j_(x.jours) + ', ' + fr_(x.surface, 0) + ' m²' + (x.sansGaz ? ', sans chauffage gaz' : '') + ')'; }).join(', ') + '.';
      if (s.gazNonChauffe) C.conso.push(noms);
      else if (partage) C.conso.push(noms + ' Gaz réparti (chaufferie / hall 7 au prorata des surfaces chauffées au gaz (hors halls 4.2 / 4.3), cuisines / ateliers / bureaux au prorata des surfaces louées) : <b>' + fr_(gaz) + ' MWh</b> pour ce salon (' + pc_(s.gazPart) + ' du site).');
      else C.conso.push(noms + ' Gaz non réparti (saisie manuelle ou surface manquante) : compté en entier.');
    }
    if (s.gazNonChauffe) C.conso.push('Hall 7 sans chauffage : aucun gaz ne lui est affecté.');
    else if (s.sansGaz && s.chauffeGaz === false) C.conso.push('Évènement sans chauffage : pas de gaz de chauffage ; seule la part cuisines / ateliers / bureaux est affectée à ce salon (' + fr_(gaz) + ' MWh).');
    else if (s.sansGaz) C.conso.push('Halls 4.2 / 4.3 chauffés à l\'électricité : pas de gaz de chauffage ; seule la part cuisines / ateliers / bureaux est affectée à ce salon (' + fr_(gaz) + ' MWh).');
    var usages = o.cvc + o.fm + o.ecl;
    if (o.elec > 0 || usages > 0) {
      if (o.elec > 0) C.conso.push('Halls loués (TGBT) : <b>' + fr_(o.elec) + ' MWh</b>' + (parc > 0 ? ' (' + pc_(o.elec / parc) + ' du parc)' : '') +
        (usages <= o.elec * 1.02 ? ' : CVC ' + pc_(o.cvc / o.elec) + ', stands ' + pc_(o.fm / o.elec) + ', éclairage ' + pc_(o.ecl / o.elec) + ', autres ' + pc_(o.autres / o.elec) : '') + '.');
      (s.espaces || []).forEach(function (E) {
        var tg = (o.parTgbt || []).filter(function (x) { return x.tgbt === E.tgbt; })[0];
        if (!tg || !tg.partage) return;
        C.conso.push('Espace partagé avec ' + E.avec.map(function (z) { return '<b>' + h_(z.salon) + '</b>'; }).join(', ') + ' (' + h_(E.halls.join(', ')) + ') : <b>' + pc_(E.ratio) + '</b> pour ce salon (' + fr_(tg.elec) + ' sur ' + fr_(tg.partage.mesure) + ' MWh, ' + h_(E.tgbt) +
          '), au prorata des jours de présence.');
      });
      Object.keys(o.froid || {}).forEach(function (k) {
        var f = o.froid[k], autres = f.avec.filter(function (n) { return n !== s.salon; });
        if (!autres.length && Math.abs(f.ecart) < 0.005) return;
        C.conso.push('Froid partagé (' + h_(f.nom) + ') : <b>' + fr_(f.part) + ' MWh</b> pour ce salon (' + pc_(f.ratio) + ' de ' + fr_(f.mesure) + ' MWh)' +
          (autres.length ? ', avec ' + autres.map(function (n) { return '<b>' + h_(n) + '</b>'; }).join(', ') : '') + ', au prorata des surfaces.');
      });
    } else C.conso.push('Pas d\'index TGBT saisi : électricité des halls inconnue.');
    if (o.pvSite > 0) C.conso.push('Photovoltaïque autoconsommé : <b>' + fr_(o.pvSite) + ' MWh</b>' + (parc > 0 ? ' (' + pc_(o.pvSite / (parc + o.pvSite)) + ' de l\'électricité du parc)' : '') + '.');
    var gazCh = n0_(o.gazChauffage), gazCu = n0_(o.gazCuisine);
    if (o.cvcGaz > 0) C.conso.push('Chauffage / climatisation (électricité CVC + gaz) : <b>' + fr_(o.cvcGaz) + ' MWh</b>' + (gazCh > 0 ? ' dont ' + pc_(gazCh / o.cvcGaz) + ' de gaz' : '') +
      (isN_(o.kwhM2JourCvc) ? ', soit ' + fr_(o.kwhM2JourCvc, 2) + ' kWh/m²/jour' : '') + '.');
    if (isN_(o.gazChaudSite) && gazSite > 0) C.conso.push('Gaz du parc sur la période : <b>' + fr_(gazSite) + ' MWh</b>, dont ' + fr_(o.gazChaudSite) + ' MWh pour la chaufferie / hall 7 et ' + fr_(Math.max(0, gazSite - o.gazChaudSite)) + ' MWh pour les cuisines, ateliers et bureaux.');
    if (gazCu > 0) C.conso.push('Part du salon hors chauffage (cuisines, ateliers, bureaux) : ' + fr_(gazCu) + ' MWh, exclue du CVC.');
    // ---- Performance
    var etat = 0, connu = false, CAT = R.cat ? M.CATEGORIES[R.cat] : null, pf = o.perf || {};
    if (CAT) {
      var pourquoi = o.categorieSrc === 'manuel' ? 'mode indiqué par l\'exploitant'
        : R.cat === 'HIVER' ? fr_(o.prevX ? o.prevX.dju : o.djuJour) + ' DJU/jour'
        : R.cat === 'ETE' ? fr_(o.prevX ? o.prevX.djf : o.djfJour) + ' DJF/jour' : 'ni chauffage ni rafraîchissement';
      var expl = { HIVER: 'indicateur CVC + gaz par m² et par DJU', ETE: 'halls climatisés, indicateur électricité CVC par m² et par jour', MI: 'ventilation / freecooling, indicateur CVC + gaz par m² et par jour' }[R.cat];
      C.perf.push('Catégorie <b>' + h_(CAT.long.charAt(0).toLowerCase() + CAT.long.slice(1)) + '</b>, ' + pourquoi + ' : ' + expl + '.');
    }
    if (CAT && isN_(pf.v)) {
      var plur = { HIVER: 'salons d\'hiver', ETE: 'salons d\'été', MI: 'salons de mi-saison' }[R.cat];
      var ph = 'Indicateur : <b>' + fr_(pf.v, 3) + ' ' + CAT.unite + '</b>';
      if (R.mediane !== null) {
        connu = true;
        var e = pf.v / R.mediane - 1;
        ph += (e > 0.2 ? ', <b>' + pc_(e, true) + '</b> par rapport à' : e < -0.2 ? ', <b>' + pc_(e, true) + '</b> par rapport à' : ', proche de') +
          ' la médiane des ' + plur + ' ' + R.compAns + ' (' + fr_(R.mediane, 3) + ') ; rang ' + R.rang + ' / ' + R.comp.length + ' du plus sobre au plus consommateur';
        if (e > 0.2) etat = 1; else if (e < -0.2) etat = -1;
      } else ph += ' (pas encore assez de ' + plur + ' pour comparer)';
      C.perf.push(ph + '.');
    } else C.perf.push((CAT ? 'Indicateur non calculable' : 'Catégorie indéterminée') + ' (données insuffisantes) : ' + fr_(o.kwhM2JourCvc, 2) + ' kWh/m²/jour en CVC + gaz.');
    if (isN_(o.ecart)) {
      connu = true;
      var ps = o.prevSource, srcTxt = ps ? (ps.type === 'edition' ? 'base édition ' + String(ps.debut || '').slice(0, 4) : 'base ' + ps.n + ' salons comparables') : 'modèle météo';
      C.perf.push('Prévision ' + fr_(o.prevision) + ' MWh (' + srcTxt + ') : ' +
        (o.ecart > 0.2 ? '<b>' + pc_(o.ecart, true) + '</b>.' : o.ecart < -0.2 ? '<b>' + pc_(o.ecart, true) + '</b>.' : 'conforme (' + pc_(o.ecart, true) + ').'));
      if (!etat) { if (o.ecart > 0.2) etat = 1; else if (o.ecart < -0.2) etat = -1; }
    }
    // ---- Synthèse
    if (s.fin >= auj) C.synthese.push('<i>Provisoire : salon en cours.</i>');
    C.synthese.push(j_(o.jours) + ', ' + fr_(o.surfaceLouee, 0) + ' m²' +
      (R.ext.length ? ', extérieur ' + fr_(R.extMoy) + ' °C' : '') + (t.nVal ? ', halls ' + fr_(t.moy) + ' °C' : '') + (o.cvcGaz > 0 ? ', CVC + gaz ' + fr_(o.cvcGaz) + ' MWh' : '') + '.');
    var cons = etat === 1 ? 'Consommation <b>supérieure à l\'habitude</b>' : etat === -1 ? 'Consommation <b>inférieure à l\'habitude</b>' : connu ? 'Consommation dans la norme' : '';
    if (isN_(t.pctConfort)) C.synthese.push((cons ? cons + ', ' : '') + pc_(t.pctConfort) + ' des températures dans la plage de référence.');
    else if (cons) C.synthese.push(cons + '.');
    // ---- Fiabilité
    if (!o.lignesSaisies) C.qualite.push('Aucun index TGBT saisi.');
    var usg = o.cvc + o.fm + o.ecl;
    if (usg > o.elec * 1.02) C.qualite.push('Usages CVC + stands + éclairage (' + fr_(usg) + ' MWh) supérieurs au total des halls (' + fr_(o.elec) + ' MWh).');
    if (n0_(s.elecParc) > 0 && Math.max(o.elec, usg) > n0_(s.elecParc) * 1.05) {
      var top = (o.parTgbt || []).map(function (x) { return { t: x.tgbt, v: Math.max(x.elec, x.cvc + x.fm + x.ecl) }; })
        .sort(function (a, b) { return b.v - a.v; }).slice(0, 3).filter(function (x) { return x.v > 0; });
      C.qualite.push('<b>Incohérence</b> : TGBT ' + fr_(Math.max(o.elec, usg)) + ' MWh > parc ' + fr_(n0_(s.elecParc)) + ' MWh. À vérifier : ' +
        top.map(function (x) { return h_(x.t) + ' (' + fr_(x.v) + ' MWh)'; }).join(', ') + '.');
    }
    if (o.negatifs) C.qualite.push(o.negatifs + ' ligne(s) négative(s) : index à vérifier.');
    if (o.jours && o.joursMeteo < o.jours) C.qualite.push('Météo sur ' + o.joursMeteo + ' / ' + o.jours + ' jours.');
    if (t.nonRelies && t.nonRelies.length) C.qualite.push('Halls sans relevé de température : ' + t.nonRelies.map(function (x) { return h_(x); }).join(', ') + '.');
    if (s.fige === 'OUI') C.qualite.push('Valeurs reprises de l\'ancien classeur Excel.');
    if (isN_(o.consigneFroid)) C.qualite.push('Consigne de rafraîchissement ' + fr_(o.consigneFroid, 1) + ' °C (seuil des DJF, au lieu de ' + fr_(P.seuilDJF, 0) + ' °C).');
    if (s.djuForces !== '') C.qualite.push('DJU forcés à ' + fr_(s.djuForces, 1) + ' (calculés ' + fr_(o.djuCalcules, 1) + ').');
    var manq = R.jours.filter(function (j) { return !j.site; }).length;
    if (manq) C.qualite.push('Conso du site manquante sur ' + j_(manq) + '.');
    return C;
  }

  function chartTemp_(R) {
    var t = R.t, lo = t.seuilBas, hi = t.seuilHaut, bornes = isN_(lo) && isN_(hi);
    var rows = R.jours.filter(function (j) { return j.ext || j.int; });
    if (rows.length < 2) return '';
    var lab = rows.map(function (j) { return dcourt_(j.date); });
    var sr = [
      { name: 'Halls moyenne', gras: true, color: CH.fonce, values: rows.map(function (j) { return j.int ? r1_(j.int.moy) : null; }) },
      { name: 'Halls mini', color: CH.vertClair, values: rows.map(function (j) { return j.int ? r1_(j.int.min) : null; }) },
      { name: 'Halls maxi', color: CH.corail, values: rows.map(function (j) { return j.int ? r1_(j.int.max) : null; }) },
      { name: 'Extérieur moyenne', color: CH.orange, values: rows.map(function (j) { return j.ext ? r1_(j.ext.tmoy) : null; }) }];
    if (bornes) sr.push({ name: 'Plage de référence (' + fr_(lo) + ' – ' + fr_(hi) + ' °C)', color: '#CDEEE5', values: [] });
    return courbes({ labels: lab, series: sr, bande: bornes ? [lo, hi] : null, entre: [1, 2], title: 'Températures journalières (°C)', w: 760, h: 340 });
  }
  function chartSite_(R) {
    if (!R.siteOk) return '';
    return colonnes({ labels: R.siteJ.map(function (j) { return dcourt_(j.date); }), bandes: R.siteJ.map(function (j) { return j.salon; }),
      series: [{ name: 'Électricité parc', color: CH.vert, values: R.siteJ.map(function (j) { return j.e === null ? 0 : r1_(j.e, 2); }) },
        { name: 'Gaz', color: CH.corail, values: R.siteJ.map(function (j) { return j.g === null ? 0 : r1_(j.g, 2); }) }],
      title: 'Consommation journalière du site (MWh) — fond vert : jours de salon', legend: true, w: 760, h: 320 });
  }
  /** Libellé d'indicateur pour les rapports : « Élec CVC » écrit « Électricité pour le CVC » */
  function libR_(l) { return String(l || '').replace(/[ÉE]lec CVC/g, 'Électricité pour le CVC'); }
  function chartRep_(R) {
    var o = R.o;
    var parts = [['Électricité pour le CVC', o.cvc, CH.fonce], ['Force motrice (alimentation des stands)', o.fm, CH.vert], ['Éclairage', o.ecl, CH.orange], ['Autres', o.autres, CH.ardoise], ['Gaz', n0_(R.s.gaz), CH.corail]]
      .filter(function (p) { return isN_(p[1]) && p[1] > 0; }).map(function (p) { return [p[0], r1_(p[1], 2), p[2]]; });
    if (!parts.length) return '';
    return camembert({ parts: parts, title: 'Répartition de l\'énergie des halls (élec TGBT + gaz, MWh)', w: 760, h: 380 });
  }
  function chartComp_(R) {
    if (R.comp.length < 2) return '';
    var col = function (x) { return x.ici ? CH.fonce : CH.vertClair; };
    var leg = [{ name: 'Autres salons', color: CH.vertClair }, { name: 'Ce salon', color: CH.fonce }];
    var CAT = M.CATEGORIES[R.cat] || {}, plur = { HIVER: 'salons d\'hiver', ETE: 'salons d\'été', MI: 'salons de mi-saison' }[R.cat] || 'salons';
    var titre = libR_(CAT.lib) + ' (' + CAT.unite + ') — ' + plur + ' ' + R.compAns, nomC = function (x, n) { return x.length > n ? x.slice(0, n - 1) + '…' : x; };
    if (R.comp.length <= 32) return comparV_({ title: titre, w: 760, mediane: R.mediane, legend: isN_(R.mediane) ? leg.concat([{ name: 'Médiane des autres salons (' + fr_(R.mediane, 3) + ')', color: '#334155', dash: true }]) : leg,
      rows: R.comp.map(function (x) { return { t: nomC(x.salon, 19) + (R.compAns.length > 4 ? ' ' + x.debut.slice(2, 4) : ''), v: r1_(x.v, 3), c: col(x), gras: x.ici }; }) });
    return barresH({ title: titre, legend: leg, w: 760,
      rows: R.comp.map(function (x) { return { t: nomC(x.salon, 26) + ' (' + dcourt_(x.debut) + ')', v: r1_(x.v, 3), c: col(x), gras: x.ici }; }) });
  }

  /** Signature énergétique : un point par salon (T extérieure moyenne / élec CVC + gaz en kWh/m²/jour), ce salon en avant, courbe en V du modèle */
  function chartSign_(R) {
    if (!R.signIci || R.sign.length < 3) return '';
    var P = R.P, CAT = M.CATEGORIES, W = 760, H = 400, L = 58, Rr = 18, T = 36, Bm = 74, pw = W - L - Rr, ph = H - T - Bm;
    var pts = R.sign.concat([{ t: R.signIci.t, y: R.signIci.y, cat: R.signIci.cat, ici: true }]);
    var ts = pts.map(function (p) { return p.t; }), t0 = Math.floor(Math.min.apply(null, ts.concat([P.baseDJU - 4])) - 1), t1 = Math.max(30, Math.ceil(Math.max.apply(null, ts.concat([P.seuilDJF + 2])) + 1));
    var ysT = pts.map(function (p) { return p.y; }).sort(function (a, b) { return a - b; }), q9 = ysT[Math.floor((ysT.length - 1) * 0.9)];
    var ym = Math.min(ysT[ysT.length - 1], Math.max(q9 * 1.4, Math.max(M.modeleT(P, t0), M.modeleT(P, t1)) * 1.3, R.signIci.y * 1.1));
    var st = pasAxe(ym), top = Math.ceil(ym * 1.05 / st) * st;
    var X = function (t) { return L + (t - t0) / (t1 - t0) * pw; }, Y = function (v) { return T + ph - Math.min(v, top) / top * ph; };
    var g = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" ' + FONT + '><rect width="' + W + '" height="' + H + '" fill="#fff"/>';
    g += '<text x="' + (W / 2) + '" y="20" text-anchor="middle" font-size="14" font-weight="bold" fill="#004C46">Signature énergétique : électricité pour le CVC + gaz selon la température extérieure</text>';
    for (var v = 0; v <= top + 1e-9; v += st) g += '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#E2E8F0"/><text x="' + (L - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end" font-size="11" fill="#64748B">' + nb(v) + '</text>';
    var stT = (t1 - t0) > 24 ? 5 : 2;
    for (var t = Math.ceil(t0 / stT) * stT; t <= t1; t += stT) g += '<text x="' + X(t) + '" y="' + (T + ph + 16) + '" text-anchor="middle" font-size="11" fill="#334155">' + t + '</text>';
    g += '<text x="' + (L + pw / 2) + '" y="' + (T + ph + 34) + '" text-anchor="middle" font-size="11" fill="#64748B">Température extérieure moyenne pendant le salon (°C)</text>';
    g += '<text transform="translate(16,' + (T + ph / 2) + ') rotate(-90)" text-anchor="middle" font-size="11" fill="#64748B">kWh/m²/jour</text>';
    var d = ''; for (var tt = t0; tt <= t1 + 1e-9; tt += 0.25) d += (d ? 'L' : 'M') + X(tt).toFixed(1) + ' ' + Y(M.modeleT(P, tt)).toFixed(1);
    g += '<rect x="' + X(t0) + '" y="' + T + '" width="' + (X(P.baseDJU) - X(t0)).toFixed(1) + '" height="' + ph + '" fill="' + CAT.HIVER.coul + '" fill-opacity=".05"/><rect x="' + X(P.seuilDJF).toFixed(1) + '" y="' + T + '" width="' + (X(t1) - X(P.seuilDJF)).toFixed(1) + '" height="' + ph + '" fill="' + CAT.ETE.coul + '" fill-opacity=".06"/>' +
      '<path d="' + d + 'L' + X(t1).toFixed(1) + ' ' + Y(0) + 'L' + X(t0).toFixed(1) + ' ' + Y(0) + 'Z" fill="#00AB89" fill-opacity=".14"/>' +
      '<text x="' + (X(P.baseDJU) - 5) + '" y="' + (T + 13) + '" text-anchor="end" font-size="10" fill="#64748B">chauffage</text><text x="' + (X(P.seuilDJF) + 5) + '" y="' + (T + 13) + '" font-size="10" fill="#64748B">rafraîchissement</text>';
    g += '<path d="' + d + '" fill="none" stroke="#334155" stroke-opacity=".6" stroke-width="1.6" stroke-dasharray="6 4"/>';
    R.sign.forEach(function (p) { var c = (CAT[p.cat] || CAT.MI).coul; if (p.y > top) return; g += '<circle cx="' + X(p.t).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="4.5" fill="' + c + '" fill-opacity=".45" stroke="' + c + '" stroke-opacity=".8"/>'; });
    var ic = R.signIci, cx = X(ic.t), cy = Y(ic.y);
    g += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="14" fill="#004C46" fill-opacity=".18"/><circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="8" fill="#004C46" stroke="#fff" stroke-width="2"/>';
    var nom = R.s.salon.length > 28 ? R.s.salon.slice(0, 27) + '…' : R.s.salon, droite = cx < L + pw * 0.7;
    g += '<text x="' + (cx + (droite ? 12 : -12)).toFixed(1) + '" y="' + (cy - 10).toFixed(1) + '" text-anchor="' + (droite ? 'start' : 'end') + '" font-size="13" font-weight="bold" fill="#004C46" stroke="#fff" stroke-width="4" stroke-linejoin="round" paint-order="stroke">' + e_(nom) + '</text>';
    var leg = M.ORDRE_CAT.map(function (k) { return { name: CAT[k].nom, color: CAT[k].coul }; }).concat([{ name: 'Ce salon', color: '#004C46' }, { name: 'Modèle (attendu)', color: '#334155', dash: true }, { name: 'Mieux que prévu', color: '#CDEEE5' }]);
    g += legende(leg, L, H - 12, W);
    return g + '</svg>';
  }

  /* Éditions précédentes (RapportSalonComparaison.gs) */
  var RS_MOTS_VIDES = ['salon', 'de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'et', 'lyon', 'eurexpo', 'en', 'au', 'a'];
  function rsMots_(nom) {
    return String(nom || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
      .filter(function (m) { return m && RS_MOTS_VIDES.indexOf(m) < 0; });
  }
  function rsEditions_(s, tous) {
    if (!s || !s.debut) return [];
    var a = rsMots_(s.salon); if (!a.length) return [];
    var parAn = {};
    tous.forEach(function (x) {
      if (!x.debut || x.id === s.id || x.debut.slice(0, 4) >= s.debut.slice(0, 4)) return;
      var b = rsMots_(x.salon), inter = a.filter(function (m) { return b.indexOf(m) >= 0; }).length;
      if (!inter) return;
      var jac = inter / (a.length + b.length - inter);
      var ecart = Math.abs(((dayNum_(s.debut) - dayNum_(x.debut)) % 365.25 + 365.25 + 182) % 365.25 - 182);
      if (jac < 0.5 && ecart > 30) return;
      var sc = jac + (ecart <= 30 ? 0.5 : 0), an = x.debut.slice(0, 4);
      if (!parAn[an] || sc > parAn[an].sc) parAn[an] = { sc: sc, x: x };
    });
    return Object.keys(parAn).sort().reverse().map(function (an) { return parAn[an].x; });
  }
  function rsVal_(x) {
    var o = x.ind, f = x.fige === 'OUI', manque = function (k) { return f && (x[k] === '' || x[k] === null || x[k] === undefined); };
    return {
      an: x.debut.slice(0, 4), salon: x.salon, debut: x.debut, fin: x.fin, jours: o.jours, surface: o.surfaceLouee, elec: o.elec,
      cvc: manque('fCVC') ? '' : o.cvc, elecParc: x.elecParc, gaz: x.gaz, elecGaz: o.elecGaz, djuJour: o.djuJour, kwhM2Jour: o.kwhM2Jour,
      kwhM2DJU: manque('fCVC') ? '' : o.kwhM2DJU, tMoy: o.temp && isN_(o.temp.moy) ? o.temp.moy : '', fige: f
    };
  }
  function rsEcart_(a, b) { return isN_(a) && isN_(b) && b !== 0 ? a / b - 1 : null; }
  function rsPhrase_(s, p) {
    var A = rsVal_(s), B = rsVal_(p), t = [];
    var add = function (lib, k) { var e = rsEcart_(A[k], B[k]); if (e !== null) t.push(lib + ' ' + pc_(e, true)); };
    add('électricité des halls', 'elec'); add('gaz', 'gaz'); add('surface louée', 'surface'); add('kWh/m²/jour', 'kwhM2Jour');
    if (!t.length) return '';
    return 'Par rapport à ' + B.an + ' : ' + t.join(', ') + '.';
  }
  function rsHtml_(s, E) {
    var L = [rsVal_(s)].concat(E.map(rsVal_));
    var cols = [['Jours', 'jours', 0], ['Surface (m²)', 'surface', 0], ['Élec halls (MWh)', 'elec', 1], ['dont électricité pour le CVC', 'cvc', 1], ['Élec parc (MWh)', 'elecParc', 1],
      ['Gaz (MWh)', 'gaz', 1], ['Élec + gaz (MWh)', 'elecGaz', 1], ['DJU / jour', 'djuJour', 2], ['kWh/m²/jour', 'kwhM2Jour', 2], ['kWh/m²/DJU', 'kwhM2DJU', 3], ['T halls (°C)', 'tMoy', 1]];
    var h = '<h2 class="brk">Comparaison avec les éditions précédentes</h2>';
    h += '<table><tr><th class="l">Édition</th><th class="l">Dates</th>' + cols.map(function (c) { return '<th>' + c[0] + '</th>'; }).join('') + '</tr>';
    L.forEach(function (x, i) {
      h += '<tr' + (i === 0 ? ' class="hl"' : '') + '><td class="l">' + x.an + (x.fige && i > 0 ? '*' : '') + '</td><td class="l">' + dcourt_(x.debut) + ' → ' + dcourt_(x.fin) + '</td>' +
        cols.map(function (c) { var v = x[c[1]]; return '<td>' + (isN_(v) ? fr_(v, c[2]) : '—') + '</td>'; }).join('') + '</tr>';
    });
    var A = L[0], B = L[1];
    h += '<tr class="tot"><td class="l" colspan="2">Écart ' + A.an + ' / ' + B.an + '</td>' +
      cols.map(function (c) {
        var e = c[1] === 'tMoy' ? (isN_(A.tMoy) && isN_(B.tMoy) ? A.tMoy - B.tMoy : null) : rsEcart_(A[c[1]], B[c[1]]);
        return '<td>' + (e === null ? '' : (c[1] === 'tMoy' ? (e > 0 ? '+' : '') + fr_(e, 1) + ' °C' : pc_(e, true))) + '</td>';
      }).join('') + '</tr></table>';
    h += '<p class="muted">Éditions retrouvées par le nom du salon, ratios recalculés à l\'identique. ' +
      (L.some(function (x, i) { return i > 0 && x.fige; }) ? '* Valeurs des anciens classeurs (« — » : non relevé). ' : '') +
      'Gaz : part du salon si évènements simultanés.</p>';
    if (L.length >= 2) {
      var R2 = L.slice().reverse();
      h += img_(colonnes({ labels: R2.map(function (x) { return x.an; }), series: [{ name: 'kWh/m²/jour', color: CH.vert, values: R2.map(function (x) { return isN_(x.kwhM2Jour) ? r1_(x.kwhM2Jour, 2) : 0; }) }],
        title: 'Intensité énergétique par édition (kWh/m²/jour, élec halls + gaz)', ytitle: 'kWh/m²/jour', w: 700, h: 260 }), 600);
    }
    return h;
  }

  /* ---- Bilan carbone (énergie + déchets) ---- */
  function tco_(v) { return isN_(v) ? fr_(v, Math.abs(v) >= 10 ? 1 : 2) + ' t CO₂e' : '—'; }
  function carbonePhrase_(B) {
    if (!B || !B.ok) return '';
    return 'Bilan carbone : <b>' + tco_(B.total) + '</b>' + (isN_(B.kgM2) ? ' (' + fr_(B.kgM2, 2) + ' kg/m²)' : '') +
      (B.dechets.length ? ', dont ' + pc_(B.totalDechets / B.total) + ' de déchets (' + fr_(B.tonnes, 1) + ' t).' : ', énergie seule.');
  }
  function carboneHtml_(R) {
    var B = R.carbone, P = R.P, h = '<h2>Bilan carbone</h2>';
    if (!B || !B.ok) return h + '<p class="muted">Ni consommation ni quantité de déchets renseignée pour ce salon.</p>';
    h += chTuiles_([
      [tco_(B.total), 'Émissions totales estimées', 'co2'],
      [tco_(B.energie), 'Énergie (électricité + gaz)', 'elec'],
      [B.dechets.length ? tco_(B.totalDechets) : '—', 'Déchets' + (B.dechets.length ? '' : ' (non renseignés)'), 'dechets'],
      [isN_(B.kgM2) ? fr_(B.kgM2, 2) + ' kg' : '—', 'CO₂e par m² loué', 'm2'],
      [B.tonnes > 0 ? fr_(B.tonnes, 2) + ' t' : '—', 'Déchets collectés', 'dechets'],
      [isN_(B.kgDechetsM2) ? fr_(B.kgDechetsM2, 2) + ' kg' : '—', 'Déchets par m² loué', 'm2'],
      [isN_(B.tJour) ? tco_(B.tJour) : '—', 'Émissions par jour', 'jour'],
      [B.dechets.length ? pc_(B.totalDechets / B.total) : '—', 'Part des déchets', 'dechets']
    ], 4);
    // Émissions par poste : électricité, gaz, déchets regroupés (le détail des flux est dans le tableau suivant)
    var L = B.postes.slice();
    if (B.dechets.length) L.push({ lib: 'Déchets (' + fr_(B.tonnes, 1) + ' t, détail ci-dessous)', qte: '', t: B.totalDechets });
    h += '<table><tr><th class="l">Poste</th><th>Quantité</th><th>Facteur d\'émission</th><th>t CO₂e</th><th>Part</th></tr>' +
      L.map(function (x) {
        return '<tr><td class="l">' + h_(x.lib) + '</td><td>' + (x.qte === '' ? '' : fr_(x.qte, 2) + ' ' + x.unite) + '</td><td>' + (x.qte === '' ? '' : fr_(x.fe, x.fe < 1 ? 4 : 0) + ' ' + x.ufe) +
          '</td><td><b>' + fr_(x.t, 2) + '</b></td><td>' + pc_(x.t / B.total) + '</td></tr>';
      }).join('') +
      '<tr class="tot"><td class="l">Total</td><td></td><td></td><td>' + fr_(B.total, 2) + '</td><td>100 %</td></tr></table>';
    // camembert lisible : énergie + principaux flux de déchets, les petits flux regroupés (couleurs toutes différentes)
    var cols = [CH.fonce, CH.corail, CH.vert, CH.orange, CH.vertClair, CH.ardoise, '#0EA5E9', '#A855F7', '#B45309'];
    var dd = B.dechets.filter(function (x) { return x.t > 0; }).sort(function (x, y) { return y.t - x.t; });
    var gros = dd.filter(function (x, i) { return i < 5 && x.t / B.total >= 0.02; }), petits = dd.filter(function (x) { return gros.indexOf(x) < 0; });
    var parts = B.postes.filter(function (x) { return x.t > 0; }).map(function (x) { return [x.lib, r1_(x.t, 2)]; })
      .concat(gros.map(function (x) { return ['Déchets · ' + x.lib, r1_(x.t, 2)]; }));
    if (petits.length) parts.push(['Autres déchets (' + petits.length + ' flux)', r1_(petits.reduce(function (a, x) { return a + x.t; }, 0), 2)]);
    parts = parts.map(function (p, i) { return [p[0], p[1], cols[i % cols.length]]; });
    if (parts.length > 1) h += img_(camembert({ parts: parts, title: 'Répartition des émissions (t CO₂e)', unite: 't CO₂e', dec: 2, w: 760, h: Math.max(300, 80 + parts.length * 28) }));
    if (B.dechets.length) {
      var dt = B.dechets.slice().sort(function (x, y) { return y.qte - x.qte; }), surf = R.o.surfaceLouee;
      h += '<h3 class="t3">Déchets de l\'évènement</h3><table><tr><th class="l">Flux</th><th>Tonnes</th><th>Part du tonnage</th><th>kg par m² loué</th><th>Facteur (kg CO₂e/t)</th><th>t CO₂e</th></tr>' +
        dt.map(function (x) {
          return '<tr><td class="l">' + h_(x.lib) + '</td><td>' + fr_(x.qte, 2) + '</td><td>' + pc_(x.qte / B.tonnes) + '</td><td>' + (surf > 0 ? fr_(x.qte * 1000 / surf, 2) : '—') +
            '</td><td>' + fr_(x.fe, 0) + '</td><td><b>' + fr_(x.t, 2) + '</b></td></tr>';
        }).join('') +
        '<tr class="tot"><td class="l">Total</td><td>' + fr_(B.tonnes, 2) + '</td><td>100 %</td><td>' + (surf > 0 ? fr_(B.tonnes * 1000 / surf, 2) : '—') + '</td><td></td><td>' + fr_(B.totalDechets, 2) + '</td></tr></table>';
    }
    // sources regroupées : une source citée une seule fois, avec les flux qui l'utilisent
    var parSrc = {}, ordre = [];
    B.dechets.forEach(function (x) { if (!x.src) return; if (!parSrc[x.src]) { parSrc[x.src] = []; ordre.push(x.src); } parSrc[x.src].push(x.lib); });
    var srcs = ordre.map(function (k) { return h_(parSrc[k].join(', ')) + ' : ' + h_(k); });
    h += '<div class="muted">Facteurs ADEME : électricité ' + fr_(P.carboneElec, 4) + ' kg CO₂e/kWh' + (B.elecSrc ? ' (' + h_(B.elecSrc) + ')' : '') + ', gaz ' + fr_(P.carboneGaz, 4) + ' kg CO₂e/kWh PCS' +
      (B.dechets.length ? ', déchets d\'après le bilan du prestataire (' + srcs.join(' ; ') + ')' : '') + '. Hors transports, montage et restauration.</div>';
    return h;
  }

  /* ---- Coûts énergétiques (€ HT, tarifs des Réglages) : chapitre facultatif, à cocher ---- */
  function eur_(v) { return isN_(v) ? fr_(v, 0) + ' € HT' : '—'; }
  function prix_(v) { return isN_(v) ? fr_(v, 3).replace(/0+$/, '').replace(/,$/, '') + ' € HT/kWh' : '—'; }
  function coutsHtml_(R) {
    var s = R.s, o = R.o, P = R.P, C = M.coutsEnergie(s, P), h = '<h2>Coûts énergétiques</h2>';
    if (C.total === null) return h + '<p class="muted">Consommations d\'électricité et de gaz non disponibles pour ce salon.</p>';
    var surf = o.surfaceLouee, j = o.jours;
    h += chTuiles_([
      [eur_(C.elec), 'Électricité parc (Enedis)', 'elec'],
      [eur_(C.gaz), 'Gaz' + (isN_(s.gazPart) ? ' (part de l\'évènement)' : ''), 'gaz'],
      [eur_(C.total), 'Total électricité + gaz', 'euro'],
      [surf > 0 ? fr_(C.total / surf, 2) + ' € HT' : '—', 'Par m² loué' + (j > 0 ? ' · ' + eur_(C.total / j) + ' par jour' : ''), 'm2']
    ], 4);
    var gp = n0_(s.gaz);
    h += '<table><tr><th class="l">Énergie</th><th>Consommation (MWh)</th><th>Prix unitaire</th><th>Coût</th><th>Part</th></tr>' +
      '<tr><td class="l">Électricité parc (Enedis)</td><td>' + u_(s.elecParc, 1) + '</td><td>' + prix_(C.prixElec) + '</td><td><b>' + eur_(C.elec) + '</b></td><td>' + (C.total > 0 ? pc_(n0_(C.elec) / C.total) : '—') + '</td></tr>' +
      '<tr><td class="l">Gaz' + (isN_(s.gazPart) ? ' (part de l\'évènement, ' + pc_(s.gazPart) + ' du gaz du site)' : '') + '</td><td>' + fr_(gp, 1) + '</td><td>' + prix_(C.prixGaz) + '</td><td><b>' + eur_(C.gaz) + '</b></td><td>' + (C.total > 0 ? pc_(n0_(C.gaz) / C.total) : '—') + '</td></tr>' +
      '<tr class="tot"><td class="l">Total</td><td>' + fr_(n0_(s.elecParc) + gp, 1) + '</td><td></td><td>' + eur_(C.total) + '</td><td>100 %</td></tr></table>';
    h += '<div class="muted">Montants hors taxes, estimés à partir des consommations mesurées et de prix moyens du kWh (électricité ' + prix_(C.prixElec) + ', gaz ' + prix_(C.prixGaz) + ' PCS)' +
      (isN_(C.gazParc) && Math.abs(C.gazParc - n0_(C.gaz)) > 0.5 ? '. Gaz total du parc sur la période : ' + eur_(C.gazParc) : '') + '.</div>';
    return h;
  }

  function rapportHtml_(R, halls, chap) {
    var s = R.s, o = R.o, t = R.t, C = R.comm, P = R.P;
    var on = function (k) { return !chap || chap[k] !== false; };
    var ul = function (a) { return a.length ? '<ul>' + a.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' : ''; };
    var hallsTxt = s.halls ? s.halls.split(/\s*,\s*/).join(', ') : '—';
    var periode = 'Du ' + dfr_(s.debut) + ' au ' + dfr_(s.fin) + ' (' + o.jours + ' jour' + (o.jours > 1 ? 's' : '') + ')';
    var nH = s.halls ? s.halls.split(/\s*,\s*/).filter(String).length : 0;
    var cover = chCouverture_('Rapport énergétique', s.salon, [periode, (nH > 6 ? nH + ' halls' : 'Halls : ' + hallsTxt) + ' · ' + u_(o.surfaceLouee, 0, 'm²') + ' loués']);
    var h = '<h1>' + h_(s.salon) + '</h1>';
    h += '<div class="sub">' + periode + ' · ' + u_(o.surfaceLouee, 0, 'm²') + '</div>';
    h += '<div class="muted" style="margin-top:-3mm;margin-bottom:3mm">Halls : ' + h_(hallsTxt) + '</div>';
    var sel = {}; (s.halls || '').split(/\s*,\s*/).filter(String).forEach(function (x) { sel[x] = 1; });
    if (on('plan') && Object.keys(sel).length) h += '<h2>Plan des halls utilisés</h2>' + img_(planSvg_(sel, halls), 660);
    if (on('synthese')) h += '<h2>Synthèse</h2><div class="syn">' + ul(C.synthese) + '</div>';
    if (on('chiffres')) h += '<h2>Chiffres clés</h2>' + chTuiles_([
      [u_(R.extMoy, 1, '°C'), 'T extérieure moyenne', 'ext'],
      [t.nVal ? u_(t.moy, 1, '°C') : '—', 'T moyenne des halls', 'temp'],
      [pc_(t.pctConfort), 'Valeurs dans la plage de référence', 'ok'],
      [u_(o.djuRetenus, 1), 'DJU retenus' + (s.djuForces !== '' ? ' (forcés)' : '') + ' · ' + u_(o.djuJour, 2) + ' / jour', 'dju'],
      [u_(s.elecParc, 1, 'MWh'), 'Électricité parc (Enedis)', 'elec'],
      [u_(s.gazSite === undefined ? s.gaz : s.gazSite, 1, 'MWh'), 'Gaz TOTAL PARC (somme des deux compteurs GRDF, tout le site, ' + (s.gazDebut && s.gazDebut < s.debut ? 'de la veille de l\'ouverture, relance du chauffage, à la fermeture' : 'sur les jours du salon') + ') · part de l\'évènement : ' + fr_(n0_(s.gaz)) + ' MWh' + (isN_(s.gazPart) ? ' (' + pc_(s.gazPart) + ')' : '') + (s.gazNonChauffe ? ', hall 7 sans chauffage' : s.sansGaz && s.chauffeGaz === false ? ', cuisines / ateliers / bureaux seulement (évènement sans chauffage)' : s.sansGaz ? ', cuisines / ateliers / bureaux seulement (halls chauffés à l\'électricité)' : ''), 'gaz'],
      [isN_(o.gazChaudSite) ? u_(o.gazChaudSite, 1, 'MWh') : '—', 'Gaz Chaufferie / Hall 7 (compteur GRDF, chaudières + rooftops, tout le site)', 'gaz'],
      [isN_(o.gazChaudSite) && isN_(s.gazSite === undefined ? s.gaz : s.gazSite) ? u_(Math.max(0, (s.gazSite === undefined ? s.gaz : s.gazSite) - o.gazChaudSite), 1, 'MWh') : '—', 'Gaz Cuisine / Atelier / Bureaux (compteur GRDF, tout le site)', 'gaz'],
      [u_(o.elec, 1, 'MWh'), 'Électricité des halls (TGBT) · dont électricité pour le CVC ' + u_(o.cvc, 1, 'MWh'), 'elec'],
      [u_(o.cvcGaz, 1, 'MWh'), n0_(o.gazChauffage) > 0 ? 'Électricité pour le CVC + gaz de chauffage du salon' : 'Électricité pour le CVC + gaz', 'cvc'],
      (function () { var c = R.cat && M.CATEGORIES[R.cat], v = o.perf && o.perf.v; return c ? [isN_(v) ? fr_(v, 3) + ' ' + c.unite : 'n.s.', libR_(c.lib) + ' · ' + c.long.charAt(0).toLowerCase() + c.long.slice(1), 'perf'] : ['n.s.', 'Indicateur de performance', 'perf']; })(),
      [pc_(o.ecart, true), 'Écart / prévision', 'ecart'],
      [u_(o.pvSite, 1, 'MWh'), 'Production PV autoconsommée' + (o.pvSite > 0 ? ' (parking ' + fr_(o.pvParking) + ' + hall 4.3 ' + fr_(o.pvHall) + ')' : ''), 'pv'],
      R.carbone && R.carbone.ok
        ? [tco_(R.carbone.total), 'Bilan carbone estimé' + (isN_(R.carbone.kgM2) ? ' · ' + fr_(R.carbone.kgM2, 2) + ' kg CO₂e / m² loué' : '') + (R.carbone.dechets.length ? '' : ' (énergie seule)'), 'co2']
        : ['—', 'Bilan carbone (données manquantes)', 'co2']
    ], 4);
    // Confort thermique : conditions extérieures puis températures dans les halls
    if (on('temp')) {
      h += '<h2>Confort thermique</h2>';
      if (C.meteo.length) h += '<h3 class="t3">Conditions extérieures</h3>' + ul(C.meteo);
      h += '<h3 class="t3">Températures dans les halls</h3>' + ul(C.temp) + img_(chartTemp_(R));
    }
    if (on('temp') && t.halls && t.halls.length) {
      h += '<table><tr><th class="l">Hall</th><th>Moyenne</th><th>Mini</th><th>Maxi</th><th>Dans la plage</th><th>Valeurs</th></tr>' +
        t.halls.map(function (x) {
          return '<tr><td class="l">' + h_(x.hall) + '</td><td><b>' + fr_(x.moy) + '</b></td><td>' + fr_(x.min) + '</td><td>' + fr_(x.max) +
            '</td><td>' + pc_(x.pctConfort) + '</td><td>' + x.n + '</td></tr>';
        }).join('') + '</table><div class="muted">Températures en °C' + (isN_(t.seuilBas) && isN_(t.seuilHaut) ? ', plage de référence ' + fr_(t.seuilBas) + ' – ' + fr_(t.seuilHaut) + ' °C' : '') + '.</div>';
    }
    if (on('conso')) h += consoHtml_(R);
    if (on('jours')) h += joursHtml_(R, on('conso'));
    if (on('perf')) h += '<h2>Performance énergétique</h2>' + ul(C.perf) + img_(chartComp_(R));
    if (on('signature')) {
      var sg = chartSign_(R);
      h += '<h2>Signature énergétique</h2><p>Chaque point est un salon : CVC + gaz (kWh/m²/jour) selon la température extérieure. La courbe en V donne la consommation attendue ; au-dessus, le salon a consommé plus que prévu.</p>' +
        (sg ? img_(sg) : '<p class="muted">Pas assez de salons mesurés pour tracer la signature énergétique.</p>');
    }
    if (on('editions') && R.editions && R.editions.length) h += rsHtml_(s, R.editions);
    if (on('carbone')) h += carboneHtml_(R);
    if (chap && chap.couts === true) h += coutsHtml_(R);   // chapitre facultatif : seulement s'il est coché
    if (on('qualite') && C.qualite.length) h += '<h2>Fiabilité des données</h2>' + ul(C.qualite);
    h += chFin_('Rapport du ' + paris() + '. DJU base ' + fr_(P.baseDJU, 0) + ' °C, DJF au-dessus de ' + fr_(P.seuilDJF, 0) + ' °C (station ' + h_(P.meteoStation) + '). ' +
      'Électricité : Enedis ; gaz : GRDF' + (isN_(s.gazPart) ? ', réparti entre évènements simultanés : chaufferie / hall 7 au prorata des surfaces chauffées au gaz (hors halls 4.2 / 4.3), cuisines / ateliers / bureaux au prorata des surfaces louées ; aucun gaz affecté aux évènements du hall 7 sans chauffage' : '') + '. ' +
      'Catégorie : hiver dès ' + fr_(P.seuilHiver, 1) + ' DJU/jour, été dès ' + fr_(P.seuilEte, 1) + ' DJF/jour, sinon mi-saison. ' +
      'Températures : relevés Dalkia. Interprétation automatique, à confirmer par l\'exploitant.');
    return { cover: cover, body: h };
  }
  function consoHtml_(R) {
    var s = R.s, o = R.o, C = R.comm;
    var ul = function (a) { return a.length ? '<ul>' + a.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' : ''; };
    var h = '<h2>Consommations</h2>' + ul(C.conso);
    if (isN_(s.gazPart) && (s.simultanes || []).length) {
      var lg = [{ salon: s.salon, debut: s.debut, fin: s.fin, surface: o.surfaceLouee, jours: o.jours, ici: true }].concat(s.simultanes);
      h += '<table><tr><th class="l">Évènements en même temps</th><th class="l">Dates</th><th>Jours en commun</th><th>Surface louée (m²)</th></tr>' +
        lg.map(function (x) {
          return '<tr' + (x.ici ? ' class="tot"' : '') + '><td class="l">' + h_(x.salon) + (x.ici ? ' (ce rapport)' : '') + '</td><td class="l">' + dcourt_(x.debut) + ' → ' + dcourt_(x.fin) +
            '</td><td>' + (x.ici ? '—' : x.jours) + '</td><td>' + fr_(x.surface, 0) + (x.sansGaz ? ' (sans chauffage gaz)' : '') + '</td></tr>';
        }).join('') + '</table>';
    }
    h += img_(chartRep_(R)) + img_(chartSite_(R));
    var pt = o.parTgbt || [];
    if (pt.length) {
      var sum = function (k) { return pt.reduce(function (a, x) { return a + (x[k] || 0); }, 0); };
      h += '<table><tr><th class="l">TGBT</th><th>Élec</th><th>Électricité pour le CVC</th><th>Force motrice (stands)</th><th>Éclairage</th><th>Autres</th></tr>' +
        pt.map(function (x) {
          return '<tr><td class="l">' + h_(x.tgbt) + (x.partage ? ' <span class="muted">(part du salon : ' + pc_(x.partage.ratio) + ')</span>' : '') + (x.froid && Math.abs(x.froid.ecart) > 0.005 ? ' <span class="muted">(froid partagé : ' + (x.froid.ecart < 0 ? '−' + fr_(-x.froid.ecart, 1) + ' MWh cédés' : '+' + fr_(x.froid.ecart, 1) + ' MWh reçus') + ')</span>' : '') + '</td><td><b>' + fr_(x.elec, 2) + '</b></td><td>' + fr_(x.cvc, 2) + '</td><td>' + fr_(x.fm, 2) +
            '</td><td>' + fr_(x.ecl, 2) + '</td><td>' + fr_(x.autres, 2) + '</td></tr>';
        }).join('') +
        '<tr class="tot"><td class="l">Total</td><td>' + fr_(sum('elec'), 2) + '</td><td>' + fr_(sum('cvc'), 2) + '</td><td>' + fr_(sum('fm'), 2) +
        '</td><td>' + fr_(sum('ecl'), 2) + '</td><td>' + fr_(sum('autres'), 2) + '</td></tr></table>' +
        '<div class="muted">MWh, index TGBT. CVC : chauffage, ventilation, climatisation ; force motrice : stands.</div>';
    }
    return h;
  }
  function joursHtml_(R, sousConso) {
    var s = R.s, h = '';
    h += (sousConso ? '<h3>Détail jour par jour</h3>' : '<h2>Détail jour par jour</h2>') + '<table><tr><th class="l">Jour</th><th>T ext. mini</th><th>T ext. maxi</th><th>T ext. moy.</th><th>DJU</th>' +
      '<th>T halls moy.</th><th>T halls mini</th><th>T halls maxi</th><th>Élec site (MWh)</th><th>Gaz site (MWh)</th>' + (isN_(s.gazPart) ? '<th>Gaz part du salon (MWh)</th>' : '') + '</tr>' +
      R.jours.map(function (j) {
        var e = j.ext || {}, i = j.int || {}, st = j.site || {};
        return '<tr><td class="l">' + dfr_(j.date) + '</td><td>' + u_(e.tn) + '</td><td>' + u_(e.tx) + '</td><td>' + u_(e.tmoy) + '</td><td>' + u_(e.dju) +
          '</td><td><b>' + u_(i.moy) + '</b></td><td>' + u_(i.min) + '</td><td>' + u_(i.max) +
          '</td><td>' + u_(st.e, 2) + '</td><td>' + u_(st.g, 2) + '</td>' + (isN_(s.gazPart) ? '<td><b>' + u_((s.gazJours || {})[j.date], 2) + '</b></td>' : '') + '</tr>';
      }).join('') + '</table>';
    return h;
  }

  function rapportSalon(salonId, chap) {
    return FB.prets().then(lireCharte).then(function () {
      var D = FB.D, X = M.tousCalcules(D), tous = X.tous;
      var s = tous.filter(function (x) { return x.id === String(salonId); })[0];
      if (!s) throw new Error('Salon introuvable.');
      if (!s.debut || !s.fin) throw new Error('Renseigne les dates du salon avant d\'éditer le rapport.');
      IMGS = [];
      var R = rapportDonnees_(s, tous, X.P, X.meteo, D);
      R.comm = rapportInterpretation_(R);
      try { R.editions = rsEditions_(s, tous); } catch (e) { R.editions = []; console.warn(e); }
      if (R.editions.length && (!chap || chap.editions !== false)) { var p = rsPhrase_(s, R.editions[0]); if (p) R.comm.synthese.push(p); }
      try { R.carbone = M.bilanCarbone(s, X.P); } catch (e) { R.carbone = null; console.warn(e); }
      if (!chap || chap.carbone !== false) { var pc = carbonePhrase_(R.carbone); if (pc) R.comm.synthese.push(pc); }
      var doc = rapportHtml_(R, X.halls, chap);
      var nom = ('Rapport ' + s.salon + ' ' + s.debut).replace(/[\\\/:*?"<>|]+/g, '-') + '.pdf';
      return fairePdf(doc, nom);
    });
  }

  /* ================= rapport PV mensuel ================= */
  var PV_MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  function pvPad_(n) { return ('0' + n).slice(-2); }
  function pvFr_(v, d) {
    if (v === null || v === undefined || v === '' || !isFinite(v)) return '—';
    var s = Number(v).toFixed(d === undefined ? 1 : d), p = s.split('.');
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return p.join(',');
  }
  function pvMWh_(kwh, d) { return kwh === null || kwh === undefined ? '—' : pvFr_(kwh / 1000, d === undefined ? 1 : d); }
  function pvHM_(h) { if (!h || h <= 0) return '—'; var m = Math.round(h * 60); return Math.floor(m / 60) + ' h ' + pvPad_(m % 60); }
  var pvEsc_ = h_;
  /* période du rapport : mois entier ou période libre (R.d0 → R.d1) */
  function pvBornes_(R) { return R.d0 ? [R.d0, R.d1] : [R.mois + '-01', R.mois + '-' + pvPad_(R.nbJ)]; }
  function pvSur_(R) { return R.d0 ? 'la période' : 'le mois'; }
  function pvDu_(R) { return R.d0 ? 'de la période' : 'du mois'; }

  function pvJl_(R, j, i) { var d = +j.d.slice(8); return R.d0 && (d === 1 || i === 0) ? d + '/' + j.d.slice(5, 7) : String(d); }
  function pvSiteMois_(R, D) {
    if (!(D.srv && D.srv.siteOk)) return null;
    var site = {}, B = pvBornes_(R);
    ((D.srv && D.srv.site) || []).forEach(function (r) { if (r.d && r.d >= B[0] && r.d <= B[1]) site[r.d] = { e: r.e == null ? null : r.e, g: r.g == null ? null : r.g }; });
    var S = { elec: 0, gaz: 0, jE: 0, jG: 0, jours: [] };
    R.jours.forEach(function (j) {
      var s = site[j.d] || {}, pv = (j.park || 0) + (j.h43 || 0);
      if (s.e !== null && s.e !== undefined) { S.elec += s.e; S.jE++; }
      if (s.g !== null && s.g !== undefined) { S.gaz += s.g; S.jG++; }
      S.jours.push({ d: j.d, e: s.e === undefined ? null : s.e, g: s.g === undefined ? null : s.g, pv: (j.park !== null || j.h43 !== null) ? pv / 1000 : null });
    });
    if (!S.jE && !S.jG) return null;
    S.auto = R.auto !== null ? R.auto / 1000 : null;
    S.total = S.jE ? S.elec + (S.auto || 0) : null;
    S.couverture = (S.total && S.auto !== null) ? S.auto / S.total : null;
    return S;
  }
  function pvEvenementsMois_(R, X) {
    var B = pvBornes_(R), d0 = B[0], d1 = B[1];
    var calc = X.tous.filter(function (s) { return s.debut && s.fin && s.debut <= d1 && s.fin >= d0; });
    var jours = {};
    calc.forEach(function (s) {
      var a = Math.max(dayNum_(s.debut), dayNum_(d0)), b = Math.min(dayNum_(s.fin), dayNum_(d1));
      s.joursMois = b - a + 1;
      for (var d = a; d <= b; d++) (jours[isoFromDayNum_(d)] = jours[isoFromDayNum_(d)] || []).push(s.salon);
    });
    return { liste: calc, jours: jours };
  }
  function pvSitePhrase_(R, S, E) {
    var p = [];
    if (S && S.total !== null) {
      p.push('Le site a consommé <b>' + pvFr_(S.total, 1) + ' MWh</b> d\'électricité (dont ' + pvFr_(S.elec, 1) + ' MWh soutirés au réseau)' +
        (S.jG ? ' et <b>' + pvFr_(S.gaz, 1) + ' MWh</b> de gaz' : '') + '.');
      if (S.couverture !== null) p.push('Le PV autoconsommé en a couvert <b>' + pvFr_(S.couverture * 100, 1) + ' %</b>.');
    }
    if (E && E.liste.length) {
      var n = Object.keys(E.jours).length;
      p.push(E.liste.length + ' évènement' + (E.liste.length > 1 ? 's' : '') + ' sur ' + n + ' jour' + (n > 1 ? 's' : '') + ' ' + pvDu_(R) + '.');
    } else if (E) p.push('Aucun évènement sur ' + pvSur_(R) + '.');
    return p.join(' ');
  }
  function pvSiteHtml_(R, S, E) {
    var h = '<h2 class="brk">Consommation du site</h2>';
    if (!S) h += '<p class="muted">Pas de relevé de consommation du site (onglet Conso_Site) pour ' + (R.d0 ? 'cette période' : 'ce mois') + '.</p>';
    else {
      h += chTuiles_([
        [pvFr_(S.jE ? S.elec : null, 1) + ' MWh', 'Élec soutirée au réseau (Enedis)', 'elec'],
        [pvFr_(S.auto, 1) + ' MWh', 'PV autoconsommé (parkings + hall 4.3)', 'pv'],
        [pvFr_(S.total, 1) + ' MWh', 'Consommation élec du site', 'elec'],
        [pvFr_(S.couverture === null ? null : S.couverture * 100, 1) + ' %', 'Part couverte par le PV', 'ok'],
        [pvFr_(S.jG ? S.gaz : null, 1) + ' MWh', 'Gaz (GRDF)', 'gaz'],
        [pvFr_(S.jE ? S.elec / S.jE : null, 2) + ' MWh', 'Élec réseau moyenne par jour', 'jour'],
        [pvFr_(R.jInj ? R.inj / 1000 : null, 1) + ' MWh', 'PV injecté sur le réseau', 'inj'],
        [(S.jE < R.nbJ ? S.jE + ' / ' + R.nbJ : R.nbJ) + ' j', 'Jours avec relevé de consommation', 'jour']
      ], 4);
      if (E && S.jE) {
        var a = { e: 0, n: 0 }, b = { e: 0, n: 0 };
        S.jours.forEach(function (j) { if (j.e === null) return; var x = E.jours[j.d] ? a : b; x.e += j.e; x.n++; });
        if (a.n && b.n) h += '<div class="syn"><p>Élec soutirée en moyenne <b>' + pvFr_(a.e / a.n, 2) + ' MWh/jour</b> les jours d\'évènement (' + a.n + ' j) contre <b>' +
          pvFr_(b.e / b.n, 2) + ' MWh/jour</b> les autres jours (' + b.n + ' j).</p></div>';
      }
      if (S.jE) h += img_(colonnes({ labels: S.jours.map(function (j, i) { return pvJl_(R, j, i); }), bandes: E ? S.jours.map(function (j) { return !!E.jours[j.d]; }) : null, stacked: true, legend: true,
        series: [{ name: 'Élec soutirée réseau', color: CH.ardoise, values: S.jours.map(function (j) { return j.e || 0; }) },
          { name: 'PV autoconsommé', color: CH.vert, values: S.jours.map(function (j) { return j.pv || 0; }) }],
        title: 'Consommation élec du site par jour (MWh)' + (E ? ' — fond vert : jours d\'évènement' : ''), ytitle: 'MWh / jour', w: 1000, h: 320 }), 680);
      if (S.jE < R.nbJ) h += '<div class="note">Consommation du site : ' + (R.nbJ - S.jE) + ' jour(s) sans relevé dans Conso_Site.</div>';
      if (S.jG) {
        if (E) {
          var ga = { g: 0, n: 0 }, gb = { g: 0, n: 0 };
          S.jours.forEach(function (j) { if (j.g === null) return; var x = E.jours[j.d] ? ga : gb; x.g += j.g; x.n++; });
          if (ga.n && gb.n) h += '<div class="syn"><p>Gaz consommé en moyenne <b>' + pvFr_(ga.g / ga.n, 2) + ' MWh/jour</b> les jours d\'évènement (' + ga.n + ' j) contre <b>' +
            pvFr_(gb.g / gb.n, 2) + ' MWh/jour</b> les autres jours (' + gb.n + ' j).</p></div>';
        }
        h += img_(colonnes({ labels: S.jours.map(function (j, i) { return pvJl_(R, j, i); }), bandes: E ? S.jours.map(function (j) { return !!E.jours[j.d]; }) : null,
          series: [{ name: 'Gaz (GRDF)', color: CH.orange, values: S.jours.map(function (j) { return j.g || 0; }) }],
          title: 'Consommation de gaz du site par jour (MWh)' + (E ? ' — fond vert : jours d\'évènement' : ''), ytitle: 'MWh / jour', w: 1000, h: 300 }), 680);
        if (S.jG < R.nbJ) h += '<div class="note">Gaz du site : ' + (R.nbJ - S.jG) + ' jour(s) sans relevé dans Conso_Site.</div>';
      }
    }
    h += '<h2>Évènements ' + pvDu_(R) + '</h2>';
    if (!E || !E.liste.length) h += '<p class="muted">Aucun évènement sur ' + pvSur_(R) + '.</p>';
    else {
      h += '<table><tr><th class="l">Évènement</th><th class="l">Dates</th><th>Jours</th><th>Surface (m²)</th><th>Élec halls (MWh)</th><th>dont électricité pour le CVC</th><th>Élec parc (MWh)</th><th>Gaz (MWh)</th><th>Indicateur</th></tr>';
      E.liste.forEach(function (s) {
        var o = s.ind;
        h += '<tr><td class="l">' + pvEsc_(s.salon) + '</td><td class="l">' + dcourt_(s.debut) + ' → ' + dcourt_(s.fin) + '</td><td>' + s.joursMois + (s.joursMois !== o.jours ? ' / ' + o.jours : '') +
          '</td><td>' + pvFr_(o.surfaceLouee || null, 0) + '</td><td>' + pvFr_(o.lignesSaisies ? o.elec : null, 1) + '</td><td>' + pvFr_(o.lignesSaisies ? o.cvc : null, 1) +
          '</td><td>' + pvFr_(s.elecParc === '' ? null : s.elecParc, 1) + '</td><td>' + pvFr_(s.gaz === '' ? null : s.gaz, 1) + '</td><td>' + (o.perf && o.perf.cat && typeof o.perf.v === 'number' ? pvFr_(o.perf.v, 3) + ' ' + M.CATEGORIES[o.perf.cat].unite : 'n.s.') + '</td></tr>';
      });
      h += '</table><p class="muted">Jours : jours de l\'évènement ' + (R.d0 ? 'dans la période' : 'dans le mois') + ' (/ durée totale s\'il en déborde). Élec halls et électricité pour le CVC : index des TGBT relevés avant / après l\'évènement. ' +
        'Élec parc et gaz : compteurs Enedis et GRDF du site sur les jours de l\'évènement (élec parc comptée pour chaque évènement s\'ils se chevauchent ; gaz réparti entre eux : chaufferie / hall 7 au prorata des surfaces chauffées au gaz (hors halls 4.2 / 4.3), cuisines / ateliers / bureaux au prorata des surfaces louées ; aucun gaz affecté aux évènements du hall 7 sans chauffage).</p>';
    }
    return h;
  }
  /* ---- graphiques PV communs au rapport PDF et à l'onglet PV ---- */
  var PV_TH_PDF = { bg: '#fff', txt: '#334155', muted: '#64748B', bande: '#F4F4F2', line: '#E2E8F0', axe: '#94A3B8', titre: '#004C46' };
  var PV_TH_APP = { bg: null, txt: 'var(--text)', muted: 'var(--muted)', bande: 'var(--bg)', line: 'var(--line)', axe: 'var(--line-2)', titre: 'var(--text)' };
  var PV_ABR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  function pvMoisPrec_(m) { return (+m.slice(0, 4) - 1) + m.slice(4); }
  function pvA_(a) { return (a || []).some(function (x) { return (x.inj || 0) > 0 || (x.auto || 0) > 0; }); }
  /** Année : deux graphiques superposés, chacun à son échelle (injection ; autoconsommation parkings + hall 4.3), année précédente en regard si elle est relevée */
  function pvAnneeSvg(annee, prec, y, th) {
    th = th || PV_TH_PDF;
    var avecP = pvA_(prec), W = 1000, L = 58, Rm = 16, pw = W - L - Rm, ph = 118, PH = 176, H = PH * 2 + 30, n = annee.length, bw = pw / n;
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" ' + FONT + '>' + (th.bg ? '<rect width="' + W + '" height="' + H + '" fill="' + th.bg + '"/>' : '');
    var P = [
      { t: 'Injection réseau', c: CH.fonce, v: function (a) { return [(a.inj || 0) / 1000]; }, cs: [CH.fonce] },
      { t: 'Autoconsommation site', c: CH.vert, v: function (a) { return [(a.park || 0) / 1000, (a.h43 || 0) / 1000]; }, cs: [CH.vert, CH.vertClair], p: function (a) { return (a.auto || 0) / 1000; } }
    ];
    P.forEach(function (p, k) {
      var y0 = k * PH, T = y0 + 30, tot = 0, totP = 0, max = 0;
      var cur = annee.map(function (a) { var v = p.v(a), t = v.reduce(function (x, z) { return x + z; }, 0); tot += t; max = Math.max(max, t); return { v: v, t: t }; });
      var pre = avecP ? annee.map(function (a, i) { var b = prec[i] || {}, t = p.p ? p.p(b) : (b.inj || 0) / 1000; totP += t; max = Math.max(max, t); return t; }) : null;
      var st = pasAxe(max || 1), top = Math.ceil((max || 1) / st) * st; if (top < max * 1.12) top += st; // place pour les étiquettes
      var Y = function (v) { return T + ph - v / top * ph; };
      s += '<text x="' + L + '" y="' + (y0 + 16) + '" font-size="13" font-weight="bold" fill="' + th.titre + '">' + e_(p.t) + ' (MWh)</text>';
      s += '<text x="' + (W - Rm) + '" y="' + (y0 + 16) + '" text-anchor="end" font-size="12" fill="' + th.muted + '">' + e_('total ' + y + ' : ' + pvFr_(tot, 0) + ' MWh' + (avecP ? ' · ' + (y - 1) + ' : ' + pvFr_(totP, 0) + ' MWh' : '')) + '</text>';
      for (var b2 = 0; b2 < n; b2 += 2) s += '<rect x="' + (L + b2 * bw).toFixed(1) + '" y="' + T + '" width="' + bw.toFixed(1) + '" height="' + ph + '" fill="' + th.bande + '"/>';
      for (var v = 0; v <= top + 1e-9; v += st) s += '<line x1="' + L + '" x2="' + (W - Rm) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="' + th.line + '"/><text x="' + (L - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end" font-size="11" fill="' + th.muted + '">' + nb(v) + '</text>';
      var cw = avecP ? bw * 0.36 : bw * 0.58;
      cur.forEach(function (c, i) {
        var xc = L + i * bw + bw / 2, x = avecP ? xc + 1 : xc - cw / 2, acc = 0;
        if (avecP && pre[i] > 0) {
          s += '<path d="' + colArr_(xc - cw - 1, Y(pre[i]), cw, Y(0) - Y(pre[i])) + '" fill="' + CH.ardoise + '"/>';
          s += '<text x="' + (xc - cw / 2 - 1).toFixed(1) + '" y="' + (Y(pre[i]) - 4).toFixed(1) + '" text-anchor="middle" font-size="9.5" fill="' + th.muted + '">' + nb(pre[i]) + '</text>';
        }
        c.v.forEach(function (val, j) {
          if (!(val > 0)) return;
          var dernier = c.v.slice(j + 1).every(function (z) { return !(z > 0); }), hv = Y(acc) - Y(acc + val);
          s += dernier ? '<path d="' + colArr_(x, Y(acc + val), cw, hv) + '" fill="' + p.cs[j] + '"/>'
            : '<rect x="' + x.toFixed(1) + '" y="' + Y(acc + val).toFixed(1) + '" width="' + cw.toFixed(1) + '" height="' + hv.toFixed(1) + '" fill="' + p.cs[j] + '"/>';
          acc += val;
        });
        if (c.t > 0) s += '<text x="' + (x + cw / 2).toFixed(1) + '" y="' + (Y(c.t) - 4).toFixed(1) + '" text-anchor="middle" font-size="' + (avecP ? 9.5 : 11) + '" font-weight="bold" fill="' + th.txt + '">' + nb(c.t) + '</text>';
        s += '<text x="' + xc.toFixed(1) + '" y="' + (T + ph + 15) + '" text-anchor="middle" font-size="11" fill="' + th.txt + '">' + e_(PV_ABR[+annee[i].mois.slice(5, 7) - 1] || annee[i].label.slice(0, 4)) + '</text>';
      });
      s += '<line x1="' + L + '" x2="' + (W - Rm) + '" y1="' + Y(0) + '" y2="' + Y(0) + '" stroke="' + th.axe + '"/>';
    });
    var lg = [{ name: 'Injection réseau', color: CH.fonce }, { name: 'PV parkings', color: CH.vert }, { name: 'PV hall 4.3', color: CH.vertClair }];
    if (avecP) lg.push({ name: 'Année ' + (y - 1), color: CH.ardoise });
    s += legende(lg, L, H - 8, W).replace(/fill="#334155"/g, 'fill="' + th.txt + '"');
    return s + '</svg>';
  }
  /** Mois comparé au même mois de l'année précédente, sur les mêmes jours (jusqu'au dernier jour relevé du mois) */
  function pvComparer_(R, P) {
    if (!R || !P || R.d0) return null;
    var an = +R.mois.slice(0, 4), m = PV_MOIS_FR[+R.mois.slice(5, 7) - 1], dernier = 0;
    function un(k, t, c) {
      var cur = null, prev = null, last = 0;
      (R.jours || []).forEach(function (j) { if (isN_(j[k])) { cur = (cur || 0) + j[k]; last = Math.max(last, +j.d.slice(8)); } });
      if (cur === null && k === 'h43' && isN_(R.h43)) { cur = R.h43; prev = isN_(P.h43) ? P.h43 : null; } // saisie mensuelle (index TGBT)
      else if (cur !== null) (P.jours || []).forEach(function (j) { if (isN_(j[k]) && +j.d.slice(8) <= last) prev = (prev || 0) + j[k]; });
      dernier = Math.max(dernier, last);
      return { t: t, c: c, cur: cur, prev: prev };
    }
    var L = [un('inj', 'Injection réseau', CH.fonce), un('park', 'PV parkings', CH.vert), un('h43', 'PV hall 4.3', CH.vertClair)];
    var tot = { t: 'Production PV totale', c: CH.orange, cur: null, prev: 0 };
    L.forEach(function (x) { if (x.cur === null) return; tot.cur = (tot.cur || 0) + x.cur; if (x.prev === null) tot.prev = null; else if (tot.prev !== null) tot.prev += x.prev; });
    if (tot.cur === null) tot.prev = null;
    tot.partiel = tot.prev === null && L.some(function (x) { return x.prev !== null; });
    L.push(tot);
    return { an: an, mois: m, items: L, dernier: dernier, complet: dernier >= R.nbJ, vide: !L.some(function (x) { return x.prev !== null; }) };
  }
  function pvCompNote_(C) {
    if (!C) return '';
    if (C.vide) return 'Aucun relevé de production en ' + C.mois + ' ' + (C.an - 1) + ' dans l\'appli : la comparaison s\'affichera dès que ces relevés seront importés (onglet PV, Import des relevés).';
    return (C.complet ? '' : 'Mois en cours : comparaison sur les mêmes jours, du 1er au ' + C.dernier + ' ' + C.mois + '. ') + 'Écart en % par rapport à ' + C.mois + ' ' + (C.an - 1) + ' ; chaque graphique a sa propre échelle.';
  }
  function pvCompSvg(C, th) {
    th = th || PV_TH_PDF;
    var W = 1000, H = 290, n = C.items.length, pw = W / n, base = H - 44, hmax = 150;
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" ' + FONT + '>' + (th.bg ? '<rect width="' + W + '" height="' + H + '" fill="' + th.bg + '"/>' : '');
    var ab = PV_ABR[PV_MOIS_FR.indexOf(C.mois)] || C.mois;
    C.items.forEach(function (it, i) {
      var x0 = i * pw, xc = x0 + pw / 2, max = Math.max(it.cur || 0, it.prev || 0) || 1, bwd = 62, gap = 14;
      if (i) s += '<line x1="' + x0 + '" x2="' + x0 + '" y1="10" y2="' + (H - 10) + '" stroke="' + th.line + '"/>';
      s += '<text x="' + xc + '" y="22" text-anchor="middle" font-size="14" font-weight="bold" fill="' + th.titre + '">' + e_(it.t) + '</text>';
      var d = (it.cur !== null && it.prev > 0) ? (it.cur - it.prev) / it.prev * 100 : null;
      s += d === null ? '<text x="' + xc + '" y="42" text-anchor="middle" font-size="12" fill="' + th.muted + '">' + e_(it.cur === null ? 'non relevé' : it.prev === 0 ? 'aucune production en ' + (C.an - 1) : it.partiel ? 'non comparable (relevés ' + (C.an - 1) + ' incomplets)' : 'pas de relevé en ' + (C.an - 1)) + '</text>'
        : '<text x="' + xc + '" y="42" text-anchor="middle" font-size="13" font-weight="bold" fill="' + (d >= 0 ? CH.vert : CH.corail) + '">' + (d >= 0 ? '+' : '−') + pvFr_(Math.abs(d), Math.abs(d) < 10 ? 1 : 0) + ' %</text>';
      [[it.prev, CH.ardoise, C.an - 1, xc - gap / 2 - bwd], [it.cur, it.c, C.an, xc + gap / 2]].forEach(function (b) {
        var v = b[0], hh = v > 0 ? Math.max(2, v / max * hmax) : 0, bx = b[3];
        if (v === null) s += '<rect x="' + bx + '" y="' + (base - 24) + '" width="' + bwd + '" height="24" fill="none" stroke="' + th.axe + '" stroke-dasharray="4 3"/>';
        else if (hh) s += '<path d="' + colArr_(bx, base - hh, bwd, hh) + '" fill="' + b[1] + '"/>';
        s += '<text x="' + (bx + bwd / 2) + '" y="' + (base - (v === null ? 24 : hh) - 6).toFixed(1) + '" text-anchor="middle" font-size="12" font-weight="bold" fill="' + th.txt + '">' + (v === null ? '—' : pvFr_(v / 1000, 1)) + '</text>';
        s += '<text x="' + (bx + bwd / 2) + '" y="' + (base + 16) + '" text-anchor="middle" font-size="11" fill="' + th.txt + '">' + e_(ab + ' ' + b[2]) + '</text>';
      });
      s += '<line x1="' + (xc - gap / 2 - bwd - 10) + '" x2="' + (xc + gap / 2 + bwd + 10) + '" y1="' + base + '" y2="' + base + '" stroke="' + th.axe + '"/>';
      s += '<text x="' + xc + '" y="' + (base + 32) + '" text-anchor="middle" font-size="10" fill="' + th.muted + '">MWh</text>';
    });
    return s + '</svg>';
  }
  function pvRapportHtml_(R, X, D) {
    var prix = X.P && isN_(X.P.prixInjection) ? X.P.prixInjection : null, rev = function (kwh) { return isN_(kwh) && prix !== null ? kwh / 1000 * prix : null; };
    var eur = function (v) { return isN_(v) ? pvFr_(v, 0) + ' €' : '—'; };
    var y = R.mois.slice(0, 4), titre = R.label.charAt(0).toUpperCase() + R.label.slice(1);
    var part = (R.prod > 0 && R.auto !== null) ? R.auto / R.prod * 100 : null;
    var S = null, E = null;
    try { S = pvSiteMois_(R, D); } catch (e) { console.warn(e); }
    try { E = pvEvenementsMois_(R, X); } catch (e) { console.warn(e); }
    var cover = chCouverture_('Rapport de production photovoltaïque', titre, ['Centrale d\'injection · PV des parkings · PV du hall 4.3']);
    var h = '<h1>Production photovoltaïque</h1><div class="sub">' + pvEsc_(titre) + '</div>';
    var phr = (R.d0 ? 'Du ' + R.label.replace(/^du /, '') : 'En ' + R.label) + ', la centrale a injecté <b>' + pvMWh_(R.jInj ? R.inj : null) + ' MWh</b> sur le réseau' + (R.jInj && prix !== null ? ', soit environ <b>' + eur(rev(R.inj)) + '</b> de revenus' : '');
    phr += R.auto !== null ? ' et le site a autoconsommé <b>' + pvMWh_(R.auto) + ' MWh</b> de production PV (parkings ' + pvMWh_(R.jPark ? R.park : null) + ' MWh, hall 4.3 ' + pvMWh_(R.h43) + ' MWh).' : '.';
    phr += R.nInd ? ' ' + R.nInd + ' indisponibilité' + (R.nInd > 1 ? 's ont' : ' a') + ' été relevée' + (R.nInd > 1 ? 's' : '') + ' pour <b>' + pvHM_(R.hInd) + '</b> cumulées sur ' + R.jInd + ' jour' + (R.jInd > 1 ? 's' : '') + '.' : ' Aucune indisponibilité n\'a été relevée.';
    var ps = pvSitePhrase_(R, S, E);
    h += '<h2>Synthèse</h2><div class="syn"><p>' + phr + (ps ? ' ' + ps : '') + '</p></div>';
    var manq = [];
    if (R.jInj < R.nbJ) manq.push('injection : ' + (R.nbJ - R.jInj) + ' jour(s) sans relevé');
    if (R.jPark < R.nbJ) manq.push('PV parkings : ' + (R.nbJ - R.jPark) + ' jour(s) sans relevé');
    if (R.h43 === null) manq.push('PV hall 4.3 non renseigné');
    else if (R.jH43 && R.jH43 < R.nbJ) manq.push('PV hall 4.3 : ' + (R.nbJ - R.jH43) + ' jour(s) sans relevé');
    if (manq.length) h += '<div class="note">Données incomplètes — ' + pvEsc_(manq.join(' ; ')) + '.</div>';
    h += '<h2>Chiffres clés</h2>' + chTuiles_([
      [pvMWh_(R.jInj ? R.inj : null) + ' MWh', 'Injection réseau (postes PTR1 à PTR4)', 'inj'],
      [eur(R.jInj ? rev(R.inj) : null), 'Revenus de l\'injection (' + pvFr_(prix, 2) + ' €/MWh)', 'euro'],
      [pvMWh_(R.jPark ? R.park : null) + ' MWh', 'PV parkings, autoconsommé (Enspire)', 'park'],
      [pvMWh_(R.h43) + ' MWh', 'PV hall 4.3, autoconsommé (' + (R.jH43 ? 'FusionSolar' : 'index TGBT') + ')', 'hall'],
      [pvMWh_(R.auto) + ' MWh', 'Autoconsommation site', 'elec'],
      [pvMWh_(R.prod) + ' MWh', 'Production PV totale', 'pv'],
      [pvFr_(part, 0) + ' %', 'Part autoconsommée', 'ok'],
      [pvHM_(R.hInd), 'Indisponibilités · ' + R.nInd + ' évènement' + (R.nInd > 1 ? 's' : '') + (R.nInd ? ' sur ' + R.jInd + ' jour' + (R.jInd > 1 ? 's' : '') : ''), 'horloge']
    ], 4);
    var jl = R.jours.map(function (j, i) { return pvJl_(R, j, i); });
    h += '<h2>Production journalière</h2>';
    if (R.jInj) h += img_(colonnes({ labels: jl, series: [{ name: 'Injection réseau (MWh)', color: CH.fonce, values: R.jours.map(function (j) { return Math.round(j.inj || 0) / 1000; }) }],
      moyenne: 'MWh', moyV: R.inj / 1000 / R.jInj, title: 'Injection réseau — postes PTR1 à PTR4 (MWh / jour)', ytitle: 'MWh / jour', w: 1000, h: 300 }), 680);
    if (R.jPark) h += img_(colonnes({ labels: jl, series: [{ name: 'PV parkings (kWh)', color: CH.vert, values: R.jours.map(function (j) { return Math.round(j.park || 0); }) }],
      moyenne: 'kWh', moyV: R.park / R.jPark, title: 'PV parkings autoconsommé (kWh / jour)', ytitle: 'kWh / jour', w: 1000, h: 260 }), 680);
    if (R.jH43) h += img_(colonnes({ labels: jl, series: [{ name: 'PV hall 4.3 (kWh)', color: CH.vertClair, values: R.jours.map(function (j) { return Math.round(j.h43 || 0); }) }],
      moyenne: 'kWh', moyV: R.h43 / R.jH43, title: 'PV hall 4.3 autoconsommé (kWh / jour)', ytitle: 'kWh / jour', w: 1000, h: 260 }), 680);
    var C = pvComparer_(R, R.prec);
    if (C) {
      h += '<h2>Comparaison avec ' + C.mois + ' ' + (C.an - 1) + '</h2>';
      if (!C.vide) h += img_(pvCompSvg(C), 680);
      h += '<p class="muted">' + pvEsc_(pvCompNote_(C)) + '</p>';
    }
    h += '<h2>Cumul ' + y + '</h2>' + img_(pvAnneeSvg(R.annee, R.prec && R.prec.annee, +y), 680);
    h += '<p class="muted">Injection et autoconsommation sont tracées séparément, chacune à son échelle (l\'injection est environ 20 fois plus élevée).</p>';
    h += '<table><tr><th class="l">Mois</th><th>Injection (MWh)</th><th>Revenus (€)</th><th>PV parkings (MWh)</th><th>PV hall 4.3 (MWh)</th><th>Autoconso. (MWh)</th><th>Indispo.</th></tr>';
    var T = { inj: 0, park: 0, h43: 0, auto: 0, h: 0 };
    R.annee.forEach(function (a) {
      T.inj += a.inj || 0; T.park += a.park || 0; T.h43 += a.h43 || 0; T.auto += a.auto || 0; T.h += a.hInd || 0;
      h += '<tr' + ((R.d0 ? a.mois >= R.d0.slice(0, 7) && a.mois <= R.d1.slice(0, 7) : a.mois === R.mois) ? ' class="hl"' : '') + '><td class="l">' + a.label + '</td><td>' + pvMWh_(a.inj) + '</td><td>' + pvFr_(rev(a.inj), 0) + '</td><td>' + pvMWh_(a.park) + '</td><td>' +
        pvMWh_(a.h43) + '</td><td>' + pvMWh_(a.auto) + '</td><td>' + pvHM_(a.hInd) + '</td></tr>';
    });
    h += '<tr class="tot"><td class="l">Total</td><td>' + pvMWh_(T.inj) + '</td><td>' + pvFr_(rev(T.inj), 0) + '</td><td>' + pvMWh_(T.park) + '</td><td>' + pvMWh_(T.h43) +
      '</td><td>' + pvMWh_(T.auto) + '</td><td>' + pvHM_(T.h) + '</td></tr></table>';
    if (prix !== null) h += '<p class="muted">Revenus estimés : MWh injectés × ' + pvFr_(prix, 2) + ' €/MWh.</p>';
    h += '<h2 class="brk">Indisponibilités (Agregio)</h2>';
    if (!R.ind.length) h += '<p class="muted">Aucune indisponibilité relevée sur ' + pvSur_(R) + '.</p>';
    else {
      h += '<table><tr><th class="l">Début</th><th class="l">Fin</th><th>Durée</th><th class="l">Type</th><th class="l">Source</th></tr>';
      R.ind.forEach(function (x) {
        h += '<tr><td class="l">' + pvEsc_(x.debut) + '</td><td class="l">' + pvEsc_(x.fin) + '</td><td>' + pvHM_(x.h) +
          '</td><td class="l">' + pvEsc_(x.type) + '</td><td class="l">' + pvEsc_(x.source) + '</td></tr>';
      });
      h += '<tr class="tot"><td class="l" colspan="2">Total sur ' + pvSur_(R) + '</td><td>' + pvHM_(R.hInd) + '</td><td colspan="2"></td></tr></table>';
      h += '<p class="muted">Les rampes de montée/descente des groupes A et B ne sont pas comptées par Agregio.</p>';
    }
    if (R.comm) h += '<h2>Commentaire</h2><p>' + pvEsc_(R.comm).replace(/\n/g, '<br>') + '</p>';
    h += '<h2 class="brk">Détail par jour</h2><table><tr><th class="l">Jour</th><th>Injection (kWh)</th><th>Revenus (€)</th><th>PV parkings (kWh)</th><th>PV hall 4.3 (kWh)</th><th>Indisponibilité</th></tr>';
    var js = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
    R.jours.forEach(function (j) {
      var dj = new Date(+j.d.slice(0, 4), +j.d.slice(5, 7) - 1, +j.d.slice(8, 10)).getDay();
      h += '<tr><td class="l">' + js[dj] + ' ' + j.d.slice(8, 10) + '/' + j.d.slice(5, 7) + '</td><td>' + pvFr_(j.inj, 0) + '</td><td>' + pvFr_(rev(j.inj), 0) +
        '</td><td>' + pvFr_(j.park, 0) + '</td><td>' + pvFr_(j.h43, 0) + '</td><td>' + (j.h > 0 ? pvHM_(j.h) : '') + '</td></tr>';
    });
    h += '<tr class="tot"><td class="l">Total</td><td>' + pvFr_(R.jInj ? R.inj : null, 0) + '</td><td>' + pvFr_(R.jInj ? rev(R.inj) : null, 0) + '</td><td>' + pvFr_(R.jPark ? R.park : null, 0) + '</td><td>' + pvFr_(R.jH43 ? R.h43 * 1 : null, 0) + '</td><td>' + pvHM_(R.hInd) + '</td></tr></table>';
    h += pvSiteHtml_(R, S, E);
    h += chFin_('Rapport généré le ' + paris() + '. Sources : injection = somme des postes PTR1 à PTR4, PV parkings Enspire (Huawei), PV hall 4.3 FusionSolar (Huawei) ou index TGBT, indisponibilités Agregio (activations à prix spot négatif).');
    return { cover: cover, body: h };
  }
  function rapportPV(mois) {
    // données PV (injection, parkings, hall 4.3, indisponibilités) : Firestore ConsoPV (pv-eau.js)
    return Promise.all([FB.prets(), lireCharte(), FB.appel('pvMois', [mois]), FB.appel('pvMois', [pvMoisPrec_(mois)]).catch(function (e) { console.warn(e); return null; })]).then(function (r) {
      var R = r[2], D = FB.D, X = M.tousCalcules(D);
      R.prec = r[3]; // même mois de l'année précédente (comparaison)
      IMGS = [];
      return fairePdf(pvRapportHtml_(R, X, D), 'Rapport PV ' + R.mois + '.pdf');
    });
  }

  /** Rapport PV sur une période libre : R = données déjà regroupées par l'appli (jours du … au …) */
  function rapportPVPer(R) {
    return Promise.all([FB.prets(), lireCharte()]).then(function () {
      var D = FB.D, X = M.tousCalcules(D);
      IMGS = [];
      var nom = 'Rapport PV du ' + R.d0 + ' au ' + R.d1 + '.pdf';
      return fairePdf(pvRapportHtml_(R, X, D), nom);
    });
  }

  /* ================= fabrication du PDF ================= */
  var MM = 96 / 25.4; // px CSS par mm
  function attendreImages(root) {
    return Promise.all([].slice.call(root.querySelectorAll('img')).map(function (im) {
      if (im.complete && im.naturalWidth) return null;
      return new Promise(function (ok) { im.onload = im.onerror = function () { ok(); }; });
    }));
  }
  function fairePdf(doc, nom) {
    var zone;
    return Promise.all([lib('h2c'), lib('pdf'), Promise.all(IMGS.map(function (x) { return svgPng(x.svg).then(function (u) { x.url = u; }); }))]).then(function () {
      zone = document.createElement('div');
      zone.style.cssText = 'position:fixed;left:-20000px;top:0;z-index:-1;background:#fff';
      zone.innerHTML = '<style>' + chCss_() + '</style><div id="rpCover">' + doc.cover + '</div>' +
        '<div id="rpBody" class="rp" style="width:182mm;padding:0 0 2mm">' + doc.body + '</div>';
      document.body.appendChild(zone);
      IMGS.forEach(function (x) { var im = zone.querySelector('#' + x.id); if (!im) return; if (x.url) im.src = x.url; else im.parentNode.innerHTML = '<p class="muted">Graphique indisponible.</p>'; });
      return attendreImages(zone);
    }).then(function () {
      var cover = zone.querySelector('#rpCover'), body = zone.querySelector('#rpBody');
      var toc = preparerSommaire(body);
      var pages = paginer(body, zone, (297 - 10 - 12) * MM);
      if (toc) toc.h2.forEach(function (x, i) { // n° de page de chaque chapitre (page 1 = couverture)
        var n = 0; pages.some(function (p, k) { if (p.contains(x)) { n = k + 2; return true; } });
        toc.entrees[i].p = n; toc.entrees[i].el.querySelector('.tocp').textContent = n || '';
      });
      // fenêtre de rendu assez haute pour une page entière (sinon html2canvas coupe au bas de l'écran)
      var opt = { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, windowWidth: 1400, windowHeight: 1600, scrollX: 0, scrollY: 0 };
      var pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
      return window.html2canvas(cover.firstChild, opt).then(function (cc) {
        pdf.addImage(cc.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 210, 297);
        cover.style.display = 'none';
        return pages.reduce(function (p, pg, i) {
          return p.then(function () {
            pages.forEach(function (x) { x.style.display = x === pg ? 'block' : 'none'; });
            // position des lignes du sommaire sur la page, pour les rendre cliquables dans le PDF
            var liens = [];
            if (toc && pg.contains(toc.box)) {
              var r0 = pg.getBoundingClientRect();
              toc.entrees.forEach(function (e) {
                var r = e.el.getBoundingClientRect();
                if (e.p) liens.push({ y: (r.top - r0.top) / MM, h: r.height / MM, p: e.p });
              });
            }
            return window.html2canvas(pg, opt).then(function (c) {
              pdf.addPage();
              liens.forEach(function (l) { pdf.link(16, 10 + l.y, 182, l.h, { pageNumber: l.p }); });
              pdf.setFillColor(0, 171, 137); pdf.rect(0, 10, 7, 297 - 22, 'F');
              pdf.addImage(c.toDataURL('image/jpeg', 0.88), 'JPEG', 16, 10, 182, c.height / c.width * 182);
              pdf.setFontSize(7); pdf.setTextColor(100, 116, 139);
              pdf.text((i + 2) + ' / ' + (pages.length + 1), 198, 291, { align: 'right' });
            });
          });
        }, Promise.resolve());
      }).then(function () { return { nom: nom, b64: pdf.output('datauristring').split(',')[1] }; });
    }).finally(function () { if (zone) zone.remove(); });
  }
  /** Sommaire : chaque chapitre (h2) est numéroté et commence en haut d'une nouvelle page,
   *  sauf un petit chapitre qui tient en entier dans la place restante (il suit alors le précédent) ;
   *  le sommaire se place sous le titre du rapport, avant le premier chapitre. Les n° de page sont remplis après la mise en page. */
  function preparerSommaire(body) {
    var h2 = [].slice.call(body.children).filter(function (x) { return x.tagName === 'H2'; });
    if (h2.length < 2) return null;
    var box = document.createElement('div'); box.className = 'toc';
    box.innerHTML = '<div class="toct">Sommaire</div>';
    var entrees = h2.map(function (x, i) {
      var titre = x.textContent;
      x.classList.add('brk');
      x.insertAdjacentHTML('afterbegin', '<span class="h2n">' + (i + 1) + '</span>');
      var e = document.createElement('div'); e.className = 'toce';
      e.innerHTML = '<span class="tocn">' + (i + 1) + '</span><span class="tocl">' + h_(titre) + '</span><span class="tocd"></span><span class="tocp"></span>';
      box.appendChild(e);
      return { el: e, p: 0 };
    });
    body.insertBefore(box, h2[0]);
    // hauteur de chaque chapitre (du titre à la fin du dernier bloc) : un petit chapitre peut partager la page du précédent
    var kids = [].slice.call(body.children);
    h2.forEach(function (x, i) {
      var fin = i + 1 < h2.length ? kids.indexOf(h2[i + 1]) - 1 : kids.length - 1, der = kids[fin];
      x.dataset.hc = Math.ceil(der.getBoundingClientRect().bottom - x.getBoundingClientRect().top);
      if (i === 0) x.dataset.force = '1'; // le 1er chapitre ne partage pas la page du sommaire
    });
    return { box: box, h2: h2, entrees: entrees };
  }
  /** Répartit le contenu du rapport en pages A4.
   *  - un titre (h1, h2, h3) ne reste jamais seul en bas de page : il part avec ce qui le suit ;
   *  - un court texte d'introduction (liste ou paragraphe sous un titre) suit son graphique ou son tableau sur la page suivante ;
   *  - une note grise (.muted) reste avec le tableau ou le graphique qu'elle explique ;
   *  - tableaux et listes : coupés seulement s'ils sont longs, jamais moins de 3 lignes de chaque côté, en-tête de tableau répété ;
   *    un tableau court ou une liste courte passe en entier sur la page suivante ;
   *  - « brk » = nouvelle page (posé sur chaque chapitre par preparerSommaire). */
  function paginer(body, zone, H) {
    var pages = [], cur;
    function nouvelle() {
      cur = document.createElement('div'); cur.className = 'rp';
      cur.style.cssText = 'width:182mm;background:#fff;display:flow-root';
      zone.appendChild(cur); pages.push(cur);
    }
    function trop() { return cur.offsetHeight > H; }
    function estTitre(el) { return !!el && /^H[123]$/.test(el.tagName); }
    function estNote(el) { return !!el && el.tagName === 'DIV' && el.classList.contains('muted'); }
    function estIntro(el) { // court texte qui annonce le bloc suivant
      return !!el && ((el.tagName === 'UL' && el.children.length <= 4) || el.tagName === 'P' || (el.classList && el.classList.contains('syn') && el.offsetHeight < H * 0.2));
    }
    function decoupable(el) {
      if (el.tagName === 'TABLE' && !el.classList.contains('kt')) return [].slice.call(el.rows);
      if (el.tagName === 'UL') return [].slice.call(el.children);
      return null;
    }
    function haut(els) { var t = 0; els.forEach(function (x) { t += x.offsetHeight + 12; }); return t; }
    /** Éléments en fin de page qui doivent partir avec el : titres, intro sous un titre, et pour une note le bloc qu'elle commente. */
    function compagnons(el, hEl) {
      var avec = [], kids = [].slice.call(cur.children), i = kids.length - 1;
      if (estNote(el) && i >= 0 && !estTitre(kids[i])) {
        var prev = kids[i];
        if (prev.tagName === 'TABLE' && !prev.classList.contains('kt') && prev.rows.length > 7) {
          // long tableau : on n'emporte que ses 2 dernières lignes (en-tête répété)
          var rows = [].slice.call(prev.rows), tete = rows[0].querySelector('th') ? rows[0] : null;
          var suite = prev.cloneNode(false), tb = document.createElement('tbody'); suite.appendChild(tb);
          if (tete) tb.appendChild(tete.cloneNode(true));
          rows.slice(-2).forEach(function (r) { tb.appendChild(r); });
          avec.unshift(suite);
          return avec;
        }
        avec.unshift(prev); i--;
      }
      if (i >= 0 && estIntro(kids[i]) && i >= 1 && estTitre(kids[i - 1])) { avec.unshift(kids[i]); i--; }
      while (i >= 0 && estTitre(kids[i])) { avec.unshift(kids[i]); i--; }
      // ne jamais vider la page, ni emporter plus qu'une page
      if (i < 0 || haut(avec) + (hEl || 0) > H) return [];
      avec.forEach(function (x) { if (x.parentNode === cur) cur.removeChild(x); });
      return avec;
    }
    function versSuivante(el, avec) {
      if (el.parentNode) el.parentNode.removeChild(el);
      nouvelle();
      avec.forEach(function (x) { x.style.marginTop = cur.children.length ? '' : '0'; cur.appendChild(x); });
      file.unshift(el);
    }
    nouvelle();
    var file = [].slice.call(body.children);
    while (file.length) {
      var el = file.shift();
      if (el.classList && el.classList.contains('brk') && cur.children.length) {
        // petit chapitre : reste sur la page en cours s'il y tient en entier (jamais coupé), sinon nouvelle page
        var hc = +(el.dataset && el.dataset.hc) || 0;
        if (!hc || el.dataset.force || H - cur.offsetHeight < hc + 10 * MM) nouvelle();
      }
      if (!cur.children.length && /^H[123]$/.test(el.tagName)) el.style.marginTop = '0';
      cur.appendChild(el);
      if (!trop()) continue;
      var seul = cur.children.length === 1;
      if (seul && !decoupable(el)) continue; // bloc plus haut qu'une page : laissé tel quel (rare)
      var lignes = decoupable(el);
      if (lignes && lignes.length > 1) {
        var tete = el.tagName === 'TABLE' && lignes[0].querySelector('th') ? lignes[0] : null;
        var corps = lignes.filter(function (r) { return r !== tete; });
        var mini = el.tagName === 'TABLE' ? 3 : 2;
        // court (tient sur une page) : passe en entier sur la page suivante plutôt que d'être coupé
        var court = el.offsetHeight <= H * 0.9 && corps.length <= (el.tagName === 'TABLE' ? 10 : 4);
        if (!seul && court) { var h0 = el.offsetHeight; el.remove(); versSuivante(el, compagnons(el, h0)); continue; }
        var conteneur = el.tagName === 'TABLE' ? (el.tBodies[0] || el) : el;
        corps.forEach(function (r) { r.remove(); });
        var mis = 0;
        while (mis < corps.length) { conteneur.appendChild(corps[mis]); if (trop()) { corps[mis].remove(); break; } mis++; }
        if (mis >= corps.length) continue;
        if (corps.length - mis < mini) { // pas de fin de tableau ou de liste orpheline
          var garder = Math.max(0, corps.length - mini);
          corps.slice(garder, mis).forEach(function (r) { r.remove(); }); mis = Math.min(mis, garder);
        }
        if (mis < mini) { // trop peu de place : tout sur la page suivante
          corps.slice(0, mis).forEach(function (r) { r.remove(); });
          corps.forEach(function (r) { conteneur.appendChild(r); });
          if (seul) continue;
          var h1 = el.offsetHeight; el.remove(); versSuivante(el, compagnons(el, h1)); continue;
        }
        var suite = el.cloneNode(false);
        if (el.tagName === 'TABLE') { var tb = document.createElement('tbody'); suite.appendChild(tb); if (tete) tb.appendChild(tete.cloneNode(true)); corps.slice(mis).forEach(function (r) { tb.appendChild(r); }); }
        else corps.slice(mis).forEach(function (r) { suite.appendChild(r); });
        nouvelle();
        file.unshift(suite);
        continue;
      }
      // bloc entier (graphique, tuiles, note…) sur la page suivante, avec son titre / son introduction
      var h2 = el.offsetHeight; el.remove();
      versSuivante(el, compagnons(el, h2));
    }
    pages = pages.filter(function (p) { return p.children.length; });
    pages.forEach(function (p) { var f = p.firstElementChild; if (f) f.style.marginTop = '0'; });
    return pages;
  }

  /* ================= export CSV ================= */
  function exportCsv() {
    return FB.prets().then(function () {
      var b = M.getBootstrap(FB.D);
      var head = ['Début', 'Fin', 'Jours', 'Salon', 'Surface louée (m2)', 'Elec halls (MWh)', 'CVC (MWh)', 'FM (MWh)', 'ECL (MWh)',
        'autres (MWh)', 'Elec parc (MWh)', 'Prod PV parking (MWh)', 'Prod PV hall 4.3 (MWh)', 'Prod PV site (MWh)', 'Gaz (MWh)', 'dont gaz chauffage (MWh)', 'dont gaz hors CVC - compteur bureaux, ateliers, cuisines (MWh)', 'CVC + gaz chauffage (MWh)', 'Elec+Gaz (MWh)', 'DJU retenus', 'DJU / jour', 'DJF / jour',
        'kWh/m2/jour (global)', 'kWh/m2/DJU (CVC+gaz)', 'Catégorie', 'Indicateur', 'Unité indicateur', 'T ext moyenne (°C)', 'Prévision (MWh)', 'Écart / prévision',
        'T moy halls (°C)', 'T min (°C)', 'T max (°C)', '% relevés dans la plage confort', 'Nb relevés température'];
      var f = function (v) { return typeof v === 'number' ? String(Math.round(v * 1000) / 1000).replace('.', ',') : (v === undefined || v === null ? '' : String(v)); };
      var rows = b.salons.map(function (s) {
        var o = s.ind, t = o.temp || {};
        return [s.debut, s.fin, o.jours, s.salon, o.surfaceLouee, o.elec, o.cvc, o.fm, o.ecl, o.autres, s.elecParc, s.pv, o.pvHall, o.pvSite, s.gaz, o.gazChauffage, o.gazCuisine, o.cvcGaz,
          o.elecGaz, o.djuRetenus, o.djuJour, o.djfJour, o.kwhM2Jour, o.kwhM2DJU, o.categorie ? M.CATEGORIES[o.categorie].long : '', o.perf ? o.perf.v : '', o.perf ? o.perf.unite : '', o.tmoyExt, o.prevision, o.ecart,
          t.moy, t.min, t.max, t.pctConfort, t.nRel].map(f);
      });
      return [head].concat(rows).map(function (r) { return r.map(function (x) { return /[;"\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(';'); }).join('\n');
    });
  }

  /* ================= charte : import et état ================= */
  function reduire(dataUrl, maxW, mime, q) {
    return new Promise(function (ok, ko) {
      var im = new Image();
      im.onload = function () {
        var k = Math.min(1, maxW / im.naturalWidth), c = document.createElement('canvas');
        c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
        var g = c.getContext('2d'); if (mime === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
        g.drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL(mime, q));
      };
      im.onerror = function () { ko(new Error('Image illisible.')); };
      im.src = dataUrl;
    });
  }
  function b64Url(b64, mime) { return 'data:' + mime + ';base64,' + b64; }
  function importerCharte(nom, b64, role) {
    var ext = String(nom).toLowerCase().split('.').pop(), res = {};
    var suite;
    if (ext === 'pptx') {
      suite = lib('zip').then(function () { return window.JSZip.loadAsync(b64, { base64: true }); }).then(function (z) {
        var media = Object.keys(z.files).filter(function (n) { return /^ppt\/media\/.+\.(png|jpe?g)$/i.test(n); });
        if (!media.length) throw new Error('Aucune image trouvée dans la présentation.');
        var jpg = media.filter(function (n) { return /\.jpe?g$/i.test(n); }).sort(function (a, b) { return (z.files[b]._data.uncompressedSize || 0) - (z.files[a]._data.uncompressedSize || 0); })[0];
        var pngs = media.filter(function (n) { return /\.png$/i.test(n); });
        var logo = pngs.filter(function (n) { return /\/image1\.png$/i.test(n); })[0] || pngs[0];
        return Promise.all([jpg ? z.file(jpg).async('base64') : null, logo ? z.file(logo).async('base64') : null]);
      }).then(function (r) {
        return Promise.all([r[0] ? reduire(b64Url(r[0], 'image/jpeg'), 1400, 'image/jpeg', 0.85) : null, r[1] ? reduire(b64Url(r[1], 'image/png'), 700, 'image/png') : null]);
      }).then(function (r) { if (r[0]) res.photo = r[0]; if (r[1]) res.logo = r[1]; });
    } else if (/^(png|jpe?g)$/.test(ext)) {
      var r = role === 'logo' ? 'logo' : 'photo', mime = ext === 'png' ? 'image/png' : 'image/jpeg';
      suite = reduire(b64Url(b64, mime), r === 'logo' ? 700 : 1400, r === 'logo' ? 'image/png' : 'image/jpeg', 0.85).then(function (u) { res[r] = u; });
    } else return Promise.reject(new Error('Format non pris en charge : .pptx, .png ou .jpg.'));
    return suite.then(lireCharte).then(function (cur) {
      var d = { photo: res.photo || cur.photo || '', logo: res.logo || cur.logo || '', source: nom + ' · ' + paris() };
      if ((d.photo.length + d.logo.length) > 950000) throw new Error('Images trop lourdes pour Firebase (1 Mo maximum).');
      return FB.ecrireDoc('ConsoServeur', 'charte', d).then(function () { CHARTE = d; return etatCharte(); }, function (e) {
        if (e && /refus|permission/i.test(e.message || '')) throw new Error('Firebase refuse l\'enregistrement de la charte : ajoute « charte » aux règles ConsoServeur (voir firestore-conso.rules).');
        throw e;
      });
    });
  }
  function etatCharte() {
    return lireCharte().then(function (c) { return { photo: !!c.photo, logo: !!c.logo, source: c.source || (c.photo || c.logo ? '' : 'pas encore importée dans Firebase : logo de l\'appli utilisé') }; });
  }

  /* ================= branchement sur l'interface ================= */
  window.CONSO_EXT = {
    exportResumeCsv: exportCsv,
    rapportSalonPdf: function (id, mode, chap) { return rapportSalon(id, chap); },
    pvRapportPdf: function (mois) { return rapportPV(mois); },
    pvRapportPdfPer: function (R) { return rapportPVPer(R); },
    chEtatCharte: etatCharte,
    // mise à jour météo du matin : faite par Firebase (Cloud Scheduler 8 h 17 → conso-quotidien), plus par un déclencheur du script
    installerMajMeteoQuotidienne: function () { return 'Mise à jour météo quotidienne déjà assurée par Firebase (chaque matin vers 8 h 17).'; },
    etatMajQuotidienne: function () { return true; },
    chImporterCharte: importerCharte
  };
  window.CONSO_RAPPORTS = { rapportSalon: rapportSalon, rapportPV: rapportPV, exportCsv: exportCsv, planSvg: planSvg_,
    pv: { moisPrec: pvMoisPrec_, comparer: pvComparer_, note: pvCompNote_, compSvg: function (C) { return pvCompSvg(C, PV_TH_APP); }, anneeSvg: function (a, p, y) { return pvAnneeSvg(a, p, y, PV_TH_APP); } } };
})();
