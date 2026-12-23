/* ============ Tableau de bord : tuiles visuelles et graphiques « par salon » en pleine largeur ============
   Les calculs restent dans index.html / metier.js : ici, uniquement l'affichage. */
(function () {
  var MC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  var IC = {
    elec: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    gaz: '<path d="M12 3c.5 3.5 5.5 6 5.5 11a5.5 5.5 0 0 1-11 0c0-2 1-3.5 2-4.5.3 1.5 1 2 1.5 2C10.5 9 10 6 12 3z"/>',
    pv: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    co2: '<path d="M7 18a4.5 4.5 0 0 1-.5-9A6 6 0 0 1 18 8.5 4.8 4.8 0 0 1 17.5 18z"/>',
    salon: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
    cvc: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8a2.5 2.5 0 1 1-2.5 2.5"/>',
    m2: '<path d="M4 9V4h5M20 15v5h-5M4 4l16 16"/>',
    inj: '<path d="M12 20V6M6 12l6-6 6 6M4 3h16"/>',
    park: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M10 17V7.5h3a2.8 2.8 0 0 1 0 5.6h-3"/>',
    hall: '<path d="M3 21V9l9-5 9 5v12M3 21h18M9 21v-7h6v7"/>',
    perf: '<path d="M4 18a9 9 0 1 1 16 0"/><path d="M12 14l4-5"/>',
    bas: '<path d="M12 4v15M6 13l6 6 6-6"/>',
    haut: '<path d="M12 20V5M6 11l6-6 6 6"/>',
    dechets: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    euro: '<path d="M18 6a7 7 0 1 0 0 12M4 10h9M4 14h9"/>',
    horloge: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    temp: '<path d="M14 14.8V4a2 2 0 1 0-4 0v10.8a4 4 0 1 0 4 0z"/>'
  };
  var st = document.createElement('style');
  st.textContent =
    '.kh{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:12px}' +
    '.ks{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:12px}' +
    '@media(max-width:940px){.kh,.ks{grid-template-columns:repeat(2,1fr)}}@media(max-width:480px){.kh{grid-template-columns:1fr}.ks .t .v{white-space:normal}}' +
    '.kh .t{background:var(--surface-2);border:1px solid var(--line);border-top:3px solid var(--c);border-radius:var(--radius);box-shadow:var(--shadow);padding:12px 14px;display:flex;flex-direction:column;min-width:0}' +
    '.kic{width:30px;height:30px;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;flex:none;background:color-mix(in srgb,var(--c) 14%,transparent)}' +
    '.kic svg{width:18px;height:18px;stroke:var(--c);fill:none;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}' +
    '.kh .h{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:var(--text-2)}' +
    '.kh .v{font-size:28px;font-weight:700;letter-spacing:-.02em;line-height:1.15;margin-top:8px;white-space:nowrap}' +
    '.kh .v small,.ks .v small{font-size:13px;font-weight:500;color:var(--text-2);letter-spacing:0}' +
    '.kh .s{font-size:13px;color:var(--text-2);margin-top:2px}.kh .s b{color:var(--text)}' +
    '.kh .m{margin-top:auto;padding-top:10px}.kh .m svg{display:block;width:100%;height:46px}.kh .m text{font-size:9px;fill:var(--muted)}' +
    '.kbar{display:flex;gap:2px;height:12px;border-radius:6px;overflow:hidden}.kbar i{display:block;min-width:2px}' +
    '.kleg{display:flex;flex-wrap:wrap;gap:2px 10px;font-size:11px;color:var(--text-2);margin-top:7px}.kleg i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:4px}' +
    '.ks .t{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:10px 12px;display:flex;gap:10px;align-items:center;min-width:0}' +
    '.ks .x{min-width:0;flex:1}.ks .v{font-size:19px;font-weight:650;line-height:1.2;white-space:nowrap}.ks .l{font-size:12px;color:var(--text-2);line-height:1.3}' +
    '.kjauge{height:5px;border-radius:3px;background:var(--line);margin-top:5px;overflow:hidden}.kjauge i{display:block;height:100%;border-radius:3px;background:var(--c)}' +
    '.gch{display:flex;flex-wrap:wrap;gap:8px}.gch>div{flex:1 1 150px;border-left:3px solid var(--c);background:var(--bg);border-radius:0 8px 8px 0;padding:5px 10px;font-size:12px;color:var(--text-2)}.gch b{font-size:18px;color:var(--text);letter-spacing:-.01em}.gch span{display:block;color:var(--muted)}' +
    '.ks3{grid-template-columns:repeat(3,1fr)}@media(max-width:940px){.ks3{grid-template-columns:repeat(2,1fr)}}@media(max-width:480px){.ks3{grid-template-columns:1fr}}' +
    '.fent{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;margin:2px 2px 12px;font-size:14px;color:var(--text-2)}.fent b{color:var(--text);font-size:15px}' +
    '.fduo{display:grid;grid-template-columns:42px 1fr auto;gap:8px;align-items:center;font-size:12px;color:var(--text-2);margin-top:5px}.fduo div{height:11px}.fduo i{display:block;height:100%;border-radius:0 4px 4px 0;min-width:1px}.fduo b{color:var(--text);font-variant-numeric:tabular-nums}' +
    '.fcols{columns:3;column-gap:12px}@media(max-width:940px){.fcols{columns:2}}@media(max-width:640px){.fcols{columns:1}}' +
    '.fgr{break-inside:avoid;border:1px solid var(--line);border-top:3px solid var(--c);border-radius:10px;padding:9px 12px;margin-bottom:12px;background:var(--surface-2)}.fgt{display:flex;align-items:center;gap:8px;font-weight:650;font-size:13px;margin-bottom:4px}.fgt .kic{width:26px;height:26px;border-radius:8px}.fgt .kic svg{width:16px;height:16px}' +
    '.fl{display:grid;grid-template-columns:1fr auto;gap:1px 10px;align-items:baseline;padding:5px 0;border-top:1px solid var(--line);font-size:13px}.fgt+.fl{border-top:0}.fl>span{color:var(--text-2)}.fl>b{text-align:right;font-weight:650;font-variant-numeric:tabular-nums}.fn{grid-column:1/-1;font-size:12px;line-height:1.35}' +
    '.fed{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}.fbar{min-width:150px;width:28%}.fbar .kbar{border-radius:0 4px 4px 0}.fpart{display:inline-block;width:60px;height:7px;border-radius:4px;background:var(--line);margin-right:8px;overflow:hidden;vertical-align:1px}.fpart i{display:block;height:100%;background:var(--accent)}' +
    '.chartbox.large{height:auto;overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch}' +
    '.chartbox.large svg{width:auto;max-width:none}.chartbox .sh{fill:transparent;cursor:pointer}.chartbox .sh:hover{fill:var(--accent);fill-opacity:.08}' +
    '.chartbox text.mo{font-weight:600;fill:var(--muted)}.chartbox text.val{font-size:10.5px;font-weight:600;fill:var(--text);paint-order:stroke;stroke:var(--surface);stroke-width:3px;stroke-linejoin:round}';
  document.head.appendChild(st);

  function ic(k) { return '<span class="kic"><svg viewBox="0 0 24 24">' + IC[k] + '</svg></span>'; }
  function mini(vals, coul, u, actif) { // 12 petites barres, janvier → décembre ; actif(i) : mois affichés, les autres sont estompés
    var mx = Math.max.apply(null, vals.map(function (v) { return v || 0; })), g = '';
    if (!(mx > 0)) return '';
    vals.forEach(function (v, i) {
      var h = v > 0 ? Math.max(1.5, v / mx * 34) : 0, x = i * 20 + 3;
      g +=
        (h ? '<rect x="' + x + '" y="' + (36 - h) + '" width="14" height="' + h + '" rx="2" fill="' + coul + '"' + (actif && !actif(i) ? ' fill-opacity=".32"' : '') + '/>' : '<rect x="' + x + '" y="35" width="14" height="1" fill="var(--line-2)"/>') +
        '<text x="' + (x + 7) + '" y="46" text-anchor="middle">' + MC[i].charAt(0).toUpperCase() + '</text>';
      g += '<rect x="' + (i * 20) + '" y="0" width="20" height="47" fill="transparent"><title>' + MC[i] + ' : ' + (v > 0 ? fmt(v, v < 100 ? 1 : 0) + ' ' + u : '—') + '</title></rect>';
    });
    return '<svg viewBox="0 0 240 48" role="img" aria-label="Évolution mensuelle">' + g + '</svg>';
  }
  function parMois(cle) {
    var an = String(B.params.annee), t = []; for (var i = 0; i < 12; i++) t.push(0);
    (B.site || []).forEach(function (r) { if (r && r.d && r.d.slice(0, 4) === an && isNum(r[cle])) t[+r.d.slice(5, 7) - 1] += r[cle]; });
    return t;
  }
  function hero(k, c, titre, v, u, sous, viz) {
    return '<div class="t" style="--c:' + c + '"><div class="h">' + ic(k) + titre + '</div><div class="v">' + v + ' <small>' + u + '</small></div><div class="s">' + sous + '</div><div class="m">' + viz + '</div></div>';
  }
  function petit(k, c, v, l, jauge) {
    return '<div class="t" style="--c:' + c + '">' + ic(k) + '<div class="x"><div class="v">' + v + '</div><div class="l">' + l + '</div>' + (isNum(jauge) ? '<div class="kjauge"><i style="width:' + Math.round(jauge * 100) + '%"></i></div>' : '') + '</div></div>';
  }

  /** d : totaux calculés par renderDash */
  function tuiles(d) {
    var an = B.params.annee, C = { e: 0, g: 0, d: 0 };
    B.salons.forEach(function (s) {
      try { var b = M.bilanCarbone(s, B.params); if (!b || !b.ok) return; b.postes.forEach(function (p) { C[p.k === 'gaz' ? 'g' : 'e'] += p.t || 0; }); C.d += b.totalDechets || 0; } catch (e) {}
    });
    var co = [['Élec', C.e, 'var(--s1)'], ['Gaz', C.g, 'var(--s3)'], ['Déchets', C.d, 'var(--muted)']].filter(function (x) { return x[1] > 0; });
    var vizC = '<div class="kbar">' + co.map(function (x) { return '<i style="flex:' + x[1] + ' 0 0;background:' + x[2] + '" title="' + x[0] + ' : ' + fmt(x[1], 0) + ' t CO₂e"></i>'; }).join('') + '</div><div class="kleg">' +
      co.map(function (x) { return '<span><i style="background:' + x[2] + '"></i>' + x[0] + ' ' + fmt(x[1], 0) + '</span>'; }).join('') + '</div>';
    var box = $('kpis'); box.className = '';
    box.innerHTML = '<div class="kh">' +
      hero('elec', 'var(--s1)', 'Élec Enedis ' + an, fmt(d.enedis, 0), 'MWh', '<b>' + fmt(d.coutE, 0) + '</b> € HT', mini(parMois('e'), 'var(--s1)', 'MWh')) +
      hero('gaz', 'var(--s3)', 'Gaz ' + an, fmt(d.gaz, 0), 'MWh', '<b>' + fmt(d.coutG, 0) + '</b> € HT', mini(parMois('g'), 'var(--s3)', 'MWh')) +
      hero('pv', 'var(--s4)', '<span title="Autoconsommation : PV parking + hall 4.3">Solaire ' + an + '</span>', '<span id="kpi_inj">…</span>', 'MWh injectés', '<b id="kpi_rev">…</b> de revenus<br><b id="kpi_auto">…</b> MWh autoconsommés', '<div id="kpi_pvm"></div>') +
      hero('co2', 'var(--text-2)', 'Bilan carbone des salons', fmt(d.co2, 0), 't CO₂e', 'énergie et déchets', vizC) +
      '</div><div class="ks">' +
      petit('salon', 'var(--accent)', d.n, 'Salons suivis') +
      petit('cvc', 'var(--accent)', fmt(d.cvcGaz, 0) + ' <small>MWh</small>', 'Élec CVC + gaz des salons') +
      petit('m2', 'var(--accent)', fmt(d.ratio, 2) + ' <small>kWh/m²/jour</small>', 'Ratio global (pondéré)') +
      petit('temp', 'var(--good)', isNum(d.conf) ? Math.round(d.conf * 100) + ' %' : '—', 'Relevés T° dans la plage de confort (' + d.nConf + ' salon' + (d.nConf > 1 ? 's' : '') + ')', d.conf) +
      '</div>';
  }
  /** Mini-barres de l'injection PV, une fois les données de l'onglet PV arrivées (kWh → MWh) */
  function solaire(data) {
    var el = $('kpi_pvm'); if (!el) return; var t = []; for (var i = 0; i < 12; i++) t.push(0);
    (data || []).forEach(function (a) { if (isNum(a.inj)) t[+String(a.mois).slice(5, 7) - 1] = a.inj / 1000; });
    el.innerHTML = mini(t, 'var(--s4)', 'MWh injectés');
  }

  function col(x, y0, w, h, sens) { // colonne à bout arrondi, posée sur la ligne de base (sens -1 : vers le bas)
    if (!(h > 0)) return ''; var r = Math.min(4, w / 2, h), d = sens === -1 ? -1 : 1, y = y0 - d * h, q = y + d * r;
    return 'M' + x + ' ' + y0 + 'V' + q + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + q + 'V' + y0 + 'Z';
  }
  /** Fond des graphiques mensuels : un mois sur deux légèrement grisé */
  function moisFond(L, pw, y0, y1) {
    var g = ''; for (var i = 0; i < 12; i += 2) g += '<rect x="' + (L + i * pw / 12) + '" y="' + y0 + '" width="' + pw / 12 + '" height="' + (y1 - y0) + '" style="fill:var(--bg)"/>'; return g;
  }
  /** Hauteur pour que deux cartes côte à côte finissent au même niveau (sinon hauteur par défaut) */
  function memeHauteur(bx, ref, defaut) {
    var a = bx.closest('.card').getBoundingClientRect(), b = ref.closest('.card').getBoundingClientRect();
    if (Math.abs(a.top - b.top) > 4) return defaut;
    return Math.max(defaut, Math.min(480, Math.round(ref.getBoundingClientRect().bottom - bx.getBoundingClientRect().top)));
  }
  /** Cadre commun : salons de gauche à droite, bandes par mois, noms inclinés. o = {min, tk, Y(v, haut), txt, bar, tip} */
  function dessine(box, ss, o) {
    box.className = 'chartbox large';
    var L = 48, R = 12, T = 34, ph = 230, Bm = 92, n = ss.length, dispo = box.clientWidth || 600;
    var pas = Math.max(o.min, (dispo - L - R) / n), W = Math.floor(L + R + n * pas), y0 = T + ph, H = y0 + Bm, g = '';
    var Y = function (v) { return y0 - o.part(Math.max(0, v)) * ph; };
    // bandes par mois (mois d'ouverture)
    for (var i = 0, k = 0; i < n && !o.sansMois; k++) {
      var m = String(ss[i].debut || '').slice(0, 7), j = i; while (j < n && String(ss[j].debut || '').slice(0, 7) === m) j++;
      var x = L + i * pas, w = (j - i) * pas;
      if (k % 2 === 0) g += '<rect x="' + x + '" y="0" width="' + w + '" height="' + y0 + '" style="fill:var(--bg)"/>';
      if (m) g += '<text class="mo" x="' + (x + w / 2) + '" y="13" text-anchor="middle">' + MC[+m.slice(5, 7) - 1] + '</text>';
      i = j;
    }
    o.graduations(ph).forEach(function (t) { g += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(t) + '" y2="' + Y(t) + '"/><text x="' + (L - 6) + '" y="' + (Y(t) + 4) + '" text-anchor="end">' + o.txt(t) + '</text>'; });
    if (o.fond) g += o.fond(L, W - R, Y, y0);
    ss.forEach(function (s, i) {
      var c = L + (i + 0.5) * pas, nom = s.salon.length > 18 ? s.salon.slice(0, 17) + '…' : s.salon;
      g += o.bar(s, c, pas, Y, y0) + '<text transform="translate(' + (c + 4) + ',' + (y0 + 13) + ') rotate(-45)" text-anchor="end">' + esc(nom) + '</text>' +
        '<rect class="sh" x="' + (L + i * pas) + '" y="0" width="' + pas + '" height="' + H + '" data-i="' + i + '"/>';
    });
    var sc = box.scrollLeft;
    box.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '">' + g + '</svg>'; box.scrollLeft = sc;
    var qui = function (e) { var r = e.target.getAttribute && e.target.getAttribute('data-i'); return r == null ? null : ss[+r]; };
    box.onmousemove = function (e) { var s = qui(e); if (s) showTip(e, o.tip(s)); else hideTip(); };
    box.onmouseleave = hideTip; box.onclick = function (e) { var s = qui(e); if (s) { hideTip(); openSalon(s.id); } };
  }

  /* 1. Élec CVC + gaz : colonne pleine = réel, colonne claire derrière = prévision ; orange au-delà de +20 % */
  function salons() {
    var box = $('chSalons'), ss = B.salons.filter(function (s) { return s.ind.cvcGaz > 0; }), res = $('chSalonsRes');
    if (!ss.length) { box.innerHTML = '<div class="empty">Pas encore de consommation.</div>'; if (res) res.textContent = ''; return; }
    var ech = 'adaptee'; try { if (localStorage.getItem('conso_ech_salons') === 'lineaire') ech = 'lineaire'; } catch (e) {}
    var chips = $('chSalonsEch');
    if (chips) {
      [].forEach.call(chips.querySelectorAll('.chip'), function (c) { c.classList.toggle('on', c.getAttribute('data-ech') === ech); });
      chips.onclick = function (e) { var c = e.target.closest && e.target.closest('.chip'); if (!c) return; try { localStorage.setItem('conso_ech_salons', c.getAttribute('data-ech')); } catch (x) {} salons(); };
    }
    var av = ss.filter(function (s) { return isNum(s.ind.ecart); });
    if (res) res.innerHTML = av.length ? '<b>' + av.filter(function (s) { return s.ind.ecart <= 0; }).length + '</b> salons sur ' + av.length + ' sous la prévision' : '';
    var vm = Math.max.apply(null, ss.map(function (s) { return Math.max(s.ind.cvcGaz, isNum(s.ind.prevision) ? s.ind.prevision : 0); })), lin = ech === 'lineaire', tl = ticks(0, niceMax(vm), 5), mx = lin ? tl[tl.length - 1] : vm;
    var part = function (v) { return lin ? v / mx : Math.sqrt(v / mx); };
    dessine(box, ss, {
      min: 26, part: part, txt: function (t) { return t.toLocaleString('fr-FR'); },
      graduations: function (ph) {
        if (lin) return tl; var o = [0], der = 0;
        for (var e = -1; e < 7; e++) [1, 2.5, 5].forEach(function (m) { var t = Math.round(m * Math.pow(10, e) * 1e6) / 1e6; if (t <= mx && (part(t) - part(der)) * ph >= 28) { o.push(t); der = t; } });
        return o;
      },
      bar: function (s, c, pas, Y, y0) {
        var v = s.ind.cvcGaz, p = isNum(s.ind.prevision) ? Math.max(0, s.ind.prevision) : 0, wp = Math.min(34, pas * 0.78), wr = Math.min(20, pas * 0.46);
        return (p > 0 ? '<path d="' + col(c - wp / 2, y0, wp, y0 - Y(p)) + '" style="fill:var(--line-2);fill-opacity:.75"/>' : '') +
          '<path d="' + col(c - wr / 2, y0, wr, y0 - Y(v)) + '" style="fill:var(' + (s.ind.ecart > 0.2 ? '--s2' : '--s1') + ')"/>' +
          '<text class="val" x="' + c + '" y="' + (Y(Math.max(v, p)) - 5) + '" text-anchor="middle">' + fmt(v, v >= 100 ? 0 : 1) + '</text>';
      },
      tip: function (s) {
        return '<b>' + esc(s.salon) + '</b><span class="muted">' + dfr(s.debut) + ' → ' + dfr(s.fin) + '</span><br><i style="background:var(' + (s.ind.ecart > 0.2 ? '--s2' : '--s1') + ')"></i>Élec CVC + gaz : ' + fmt(s.ind.cvcGaz) + ' MWh<br><i style="background:var(--line-2)"></i>Prévision : ' + (isNum(s.ind.prevision) ? fmt(s.ind.prevision) + ' MWh' : 'n.s.') + (isNum(s.ind.ecart) ? '<br><span class="muted">' + pct(s.ind.ecart) + ' vs prévision</span>' : '');
      }
    });
  }

  /* 2. Élec parc (Enedis) et gaz, côte à côte. eP / gS : valeurs dans l'unité choisie ; tip : infobulle (index.html) */
  function parc(box, ss, eP, gS, eu, tip) {
    var v = function (x) { return isNum(x) ? x : 0; };
    var tk = ticks(0, niceMax(Math.max.apply(null, ss.map(function (s) { return Math.max(v(eP(s)), v(gS(s))); }))), 5), mx = tk[tk.length - 1];
    dessine(box, ss, {
      min: 24, part: function (x) { return x / mx; }, graduations: function () { return tk; },
      txt: function (t) { return eu ? (t >= 1000 ? (t / 1000).toLocaleString('fr-FR') + ' k€' : t.toLocaleString('fr-FR') + ' €') : t.toLocaleString('fr-FR'); },
      bar: function (s, c, pas, Y, y0) {
        var w = Math.min(16, pas * 0.36);
        return '<path d="' + col(c - w - 1, y0, w, y0 - Y(v(eP(s)))) + '" style="fill:var(--s1)"/><path d="' + col(c + 1, y0, w, y0 - Y(v(gS(s)))) + '" style="fill:var(--s3)"/>';
      }, tip: tip
    });
  }
  /* 3. Performance d'une catégorie de salons, du plus petit au plus grand : la part au-dessus de la cible est en rouge */
  function perf(box, ss, C, cible, tip) {
    var mx0 = Math.max.apply(null, ss.map(function (s) { return s.ind.perf.v; }).concat(cible ? [cible] : [])), tk = ticks(0, mx0, 5), mx = tk[tk.length - 1];
    dessine(box, ss, {
      min: 34, sansMois: 1, part: function (x) { return x / mx; }, graduations: function () { return tk; },
      txt: function (t) { return t.toLocaleString('fr-FR', { maximumFractionDigits: 3 }); },
      fond: function (x0, x1, Y, y0) { return cible ? '<rect x="' + x0 + '" y="' + Y(cible) + '" width="' + (x1 - x0) + '" height="' + (y0 - Y(cible)) + '" style="fill:var(--good);fill-opacity:.09"/><line x1="' + x0 + '" x2="' + x1 + '" y1="' + Y(cible) + '" y2="' + Y(cible) + '" style="stroke:var(--good);stroke-width:1.5;stroke-dasharray:6 4"/><text x="' + (x0 + 6) + '" y="' + (Y(cible) - 6) + '" style="font-weight:600;fill:var(--good)">Cible ' + fmt(cible, 3) + '</text>' : ''; },
      bar: function (s, c, pas, Y, y0) {
        var v = s.ind.perf.v, w = Math.min(34, pas * 0.62), x = c - w / 2, trop = cible && v > cible, g;
        if (!trop) g = '<path d="' + col(x, y0, w, Math.max(1, y0 - Y(v))) + '" fill="' + C.coul + '"/>';
        else g = '<rect x="' + x + '" y="' + Y(cible) + '" width="' + w + '" height="' + (y0 - Y(cible)) + '" fill="' + C.coul + '"/><path d="' + col(x, Y(cible) - 1, w, Math.max(1, Y(cible) - 1 - Y(v))) + '" style="fill:var(--bad)"/>';
        return g + '<text class="val" x="' + c + '" y="' + (Y(v) - 5) + '" text-anchor="middle">' + fmt(v, 3) + '</text>';
      },
      tip: tip
    });
  }
  /* 4. Onglet PV : tuiles (D : données affichées ; per : période libre {du, au} ou null) */
  function tuilesPV(D, per) {
    var V = '#004C46', P = '#00AB89', H = '#7FD5C4', an = D.annee || [], mw = function (k) { return isNum(k) ? fmt(k / 1000, 1) : '—'; };
    var actif = function (i) { var m = an[i] && an[i].mois; return !!m && (per ? m >= per.du.slice(0, 7) && m <= per.au.slice(0, 7) : m === D.mois); };
    var eur = function (v) { return isNum(v) ? fmt(v, 0) + ' €' : '—'; }, cumul = an.reduce(function (t, a) { return t + (a.inj || 0); }, 0);
    var mois = function (k, c) { return mini(an.map(function (a) { return (a[k] || 0) / 1000; }), c, 'MWh', actif); };
    var inj = D.jInj ? D.inj : null, park = D.jPark ? D.park : null, part = D.prod > 0 && D.auto != null ? D.auto / D.prod : null;
    var q = [['Injection', inj, V], ['Parking', park, P], ['Hall 4.3', D.h43, H]].filter(function (x) { return x[1] > 0; });
    var bar = q.length ? '<div class="kbar">' + q.map(function (x) { return '<i style="flex:' + x[1] + ' 0 0;background:' + x[2] + '" title="' + x[0] + ' : ' + mw(x[1]) + ' MWh"></i>'; }).join('') + '</div><div class="kleg">' +
      q.map(function (x) { return '<span><i style="background:' + x[2] + '"></i>' + x[0] + ' ' + mw(x[1]) + '</span>'; }).join('') + '</div>' : '';
    var box = $('pvKpis'); box.className = '';
    box.innerHTML = '<div class="kh">' +
      hero('inj', V, 'Injection réseau', mw(inj), 'MWh', '<b>' + eur(pvRev(inj)) + '</b> · ' + D.jInj + '/' + D.nbJ + ' j relevés', mois('inj', V)) +
      hero('park', P, 'PV parking', mw(park), 'MWh', D.jPark + '/' + D.nbJ + ' j relevés', mois('park', P)) +
      hero('hall', '#3DB8A0', 'PV hall 4.3', mw(D.h43), 'MWh', D.h43 == null ? (per ? 'non relevé' : 'à saisir') : (per ? D.jH43 + '/' + D.nbJ + ' j relevés' : 'FusionSolar'), mois('h43', H)) +
      hero('pv', 'var(--s4)', 'Production PV totale', mw(D.prod), 'MWh', 'injection + autoconsommation', bar) +
      '</div><div class="ks" style="grid-template-columns:repeat(auto-fit,minmax(210px,1fr))">' +
      petit('euro', V, eur(pvRev(cumul)), 'Revenus de l\'injection, cumul ' + String(D.mois).slice(0, 4) + ' (' + fmt(B.params.prixInjection, 2) + ' €/MWh)') +
      petit('elec', P, mw(D.auto) + ' <small>MWh</small>', 'Autoconsommation site (parking + hall 4.3)') +
      petit('m2', P, isNum(part) ? fmt(part * 100, 0) + ' %' : '—', 'Part autoconsommée', part) +
      petit('horloge', D.hInd > 0 ? 'var(--bad)' : 'var(--muted)', pvHM(D.hInd), 'Indisponibilités · ' + D.nInd + ' évènement(s) · ' + D.jInd + ' j') +
      '</div>';
  }
  /** Production journalière : colonnes arrondies, week-ends grisés, moyenne en pointillés, meilleur jour en valeur */
  function joursPV(D, key, coul, div, unit, titre, indispo, per) {
    var J = D.jours, n = J.length, max = 0, tot = 0, nb = 0, im = -1;
    J.forEach(function (j, i) { var v = j[key]; if (v != null) { nb++; tot += v; if (v / div > max) { max = v / div; im = i; } } });
    var jm = function (d) { return d.slice(8, 10) + '/' + d.slice(5, 7); }, dU = unit === 'MWh' ? 1 : 0;
    var h = '<div style="display:flex;flex-wrap:wrap;gap:2px 14px;align-items:baseline;margin:10px 0 4px"><b style="font-size:14px"><i style="display:inline-block;width:11px;height:11px;border-radius:3px;background:' + coul + ';margin-right:6px;vertical-align:-1px"></i>' + titre + '</b><span class="spacer"></span>' +
      '<span class="small muted">total <b style="color:var(--text)">' + (nb ? fmt(tot / 1000, 1) + ' MWh' : '—') + '</b>' + (max ? ' · moyenne <b style="color:var(--text)">' + fmt(tot / nb / div, dU) + ' ' + unit + '/j</b> · meilleur jour <b style="color:var(--text)">' + jm(J[im].d) + '</b>' + (indispo ? ' · revenus <b style="color:var(--text)">' + fmt(pvRev(tot), 0) + ' €</b>' : '') : '') + '</span></div>';
    if (!max) return h + '<div class="muted small" style="margin-bottom:10px">Aucune valeur relevée pour ' + (per ? 'cette période' : 'ce mois') + '.</div>';
    var tk = ticks(0, max * 1.08, 4), mx = tk[tk.length - 1], lg = n > 62, W = Math.max(700, n * (lg ? 9 : 33) + 56), L = 46, R = 8, T = 10, ph = 140, Bm = indispo ? 32 : 24, H = T + ph + Bm, pas = (W - L - R) / n;
    var Y = function (v) { return T + ph - v / mx * ph; }, X = function (i) { return L + i * pas; }, w = Math.min(40, pas * 0.68), g = '';
    J.forEach(function (j, i) { var js = new Date(+j.d.slice(0, 4), +j.d.slice(5, 7) - 1, +j.d.slice(8, 10)).getDay(); if (js === 0 || js === 6) g += '<rect x="' + X(i).toFixed(1) + '" y="' + T + '" width="' + (pas + 0.3).toFixed(1) + '" height="' + ph + '" style="fill:var(--bg)"/>'; });
    tk.forEach(function (t) { g += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(t) + '" y2="' + Y(t) + '"/><text x="' + (L - 6) + '" y="' + (Y(t) + 4) + '" text-anchor="end">' + t.toLocaleString('fr-FR') + '</text>'; });
    J.forEach(function (j, i) {
      var v = (j[key] || 0) / div, c = X(i) + pas / 2, jr = +j.d.slice(8), deb = per && (jr === 1 || i === 0);
      if (v > 0) g += '<path d="' + col(c - w / 2, T + ph, w, T + ph - Y(v)) + '" fill="' + coul + '"/>';
      if (indispo && j.h > 0) g += '<rect x="' + (c - w / 2) + '" y="' + (T + ph + 3) + '" width="' + w + '" height="5" rx="2" fill="var(--bad)" fill-opacity="' + Math.min(1, 0.35 + j.h / 12) + '"/>';
      if (lg ? deb : true) g += '<text x="' + (lg ? c - w / 2 : c) + '" y="' + (H - 5) + '" text-anchor="' + (lg ? 'start' : 'middle') + '">' + (deb ? jm(j.d) : jr) + '</text>';
    });
    var my = Y(tot / nb / div);
    g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + my + '" y2="' + my + '" style="stroke:var(--text);stroke-opacity:.5;stroke-dasharray:6 4"/>';
    if (im >= 0) g += '<text class="val" x="' + (X(im) + pas / 2) + '" y="' + (Y(max) - 4) + '" text-anchor="middle">' + fmt(max, dU) + '</text>';
    J.forEach(function (j, i) {
      var raw = j[key], tt = '<b>' + jm(j.d) + '</b><i style="background:' + coul + '"></i>' + (raw == null ? 'non relevé' : fmt(raw / div, unit === 'MWh' ? 2 : 0) + ' ' + unit + (indispo ? '<br>Revenus : ' + fmt(pvRev(raw), 0) + ' €' : '')) + (indispo && j.h > 0 ? '<br><span class="muted">indisponibilité ' + pvHM(j.h) + '</span>' : '');
      g += '<rect class="sh" style="cursor:default" x="' + X(i).toFixed(1) + '" y="0" width="' + pas.toFixed(1) + '" height="' + H + '" data-t="' + esc(tt) + '"/>';
    });
    return h + '<div class="chartbox" style="height:auto;overflow-x:auto;margin-bottom:6px"><svg viewBox="0 0 ' + W + ' ' + H + '" style="min-width:' + Math.min(W, 640) + 'px">' + g + '</svg></div>';
  }
  function survolPV(box) {
    box.onmousemove = function (e) { var t = e.target.getAttribute && e.target.getAttribute('data-t'); if (t) showTip(e, t); else hideTip(); };
    box.onmouseleave = hideTip;
  }
  /* 5. Fiche salon */
  var U = [['cvc', 'CVC', 'var(--s1)'], ['fm', 'Force motrice', '#00AB89'], ['ecl', 'Éclairage', 'var(--s4)'], ['autres', 'Autres', 'var(--line-2)']];
  /** Barre empilée + légende. q : [[libellé, valeur, couleur]] */
  function empile(q, d, u) {
    q = q.filter(function (x) { return x[1] > 0; }); if (!q.length) return '';
    return '<div class="kbar">' + q.map(function (x) { return '<i style="flex:' + x[1] + ' 0 0;background:' + x[2] + '" title="' + x[0] + ' : ' + fmt(x[1], d) + ' ' + u + '"></i>'; }).join('') + '</div><div class="kleg">' +
      q.map(function (x) { return '<span><i style="background:' + x[2] + '"></i>' + x[0] + ' ' + fmt(x[1], d) + '</span>'; }).join('') + '</div>';
  }
  /** Barres comparées, une par ligne, à la même échelle. q : [[libellé, valeur, couleur]] */
  function duo(q, d) {
    var mx = Math.max.apply(null, q.map(function (x) { return isNum(x[1]) ? x[1] : 0; })) || 1;
    return q.map(function (x) { return '<div class="fduo"><span>' + x[0] + '</span><div><i style="width:' + Math.max(0, isNum(x[1]) ? x[1] / mx * 100 : 0).toFixed(1) + '%;background:' + x[2] + '"></i></div><b>' + (isNum(x[1]) ? fmt(x[1], d) : '—') + '</b></div>'; }).join('');
  }
  var GR = [['Chauffage et performance', 'cvc', 'var(--accent)'], ['Électricité', 'elec', 'var(--s1)'], ['Gaz', 'gaz', 'var(--s3)'], ['Solaire', 'pv', 'var(--s4)'], ['Salon et météo', 'salon', 'var(--accent)'], ['Bilan carbone', 'co2', 'var(--text-2)']];
  function groupe(l) {
    if (/^(Élec CVC \+ gaz$|Mode |\(?Élec CVC|Indicateur|kWh|Prévision|Écart)/.test(l)) return 0;
    if (/^Gaz|gaz/.test(l)) return 2;
    if (/^Prod PV/.test(l)) return 3;
    if (/^(Élec|CVC|Force|Éclairage|Autres|Coût de l)/.test(l)) return 1;
    if (/carbone|^dont|CO₂/.test(l)) return 5;
    return 4;
  }
  /** R : tous les résultats [libellé, valeur HTML], rangés ici par thème sous les tuiles */
  function fiche(s, R) {
    var o = s.ind, P = B.params, mw = function (v) { return isNum(v) ? fmt(v, 1) : '—'; }, trop = isNum(o.ecart) && o.ecart > 0.2, K = null, C = null;
    try { K = M.coutsEnergie(s, P); } catch (e) {} try { C = M.bilanCarbone(s, P); } catch (e) {}
    var eur = function (v) { return isNum(v) ? fmt(v, 0) + ' € HT' : '—'; };
    var h = '<div class="fent"><b>' + dfr(s.debut) + ' → ' + dfr(s.fin) + '</b><span>' + fmt(o.jours, 0) + ' jour' + (o.jours > 1 ? 's' : '') + '</span><span>' + fmt(o.surfaceLouee, 0) + ' m² loués</span>' + catBadge(o.categorie, 1) + ecartBadge(o.ecart) + '</div>';
    h += '<div class="kh">' +
      hero('cvc', 'var(--accent)', 'Élec CVC + gaz', mw(o.cvcGaz), 'MWh', isNum(o.ecart) ? '<b>' + pct(o.ecart) + '</b> par rapport à la prévision' : 'pas de prévision comparable',
        duo([['Réel', o.cvcGaz, trop ? 'var(--s2)' : 'var(--s1)'], ['Prévu', o.prevision, 'var(--line-2)']], 0)) +
      hero('elec', 'var(--s1)', 'Électricité des halls', mw(o.elec), 'MWh', 'parc : <b>' + mw(s.elecParc) + '</b> MWh' + (K && isNum(K.elec) ? ' · ' + eur(K.elec) : ''), empile(U.map(function (u) { return [u[1], o[u[0]], u[2]]; }), 0, 'MWh')) +
      hero('gaz', 'var(--s3)', 'Gaz de l\'évènement', mw(s.gaz), 'MWh', K && isNum(K.gaz) ? eur(K.gaz) : '&nbsp;', empile([['Chauffage', o.gazChauffage, 'var(--s3)'], ['Cuisines, ateliers, bureaux', o.gazCuisine, 'var(--line-2)']], 0, 'MWh')) +
      (C && C.ok ? hero('co2', 'var(--text-2)', 'Bilan carbone', fmt(C.total, C.total >= 10 ? 1 : 2), 't CO₂e', isNum(C.kgM2) ? '<b>' + fmt(C.kgM2, 2) + '</b> kg par m² loué' : '&nbsp;', postes(C)) : hero('co2', 'var(--text-2)', 'Bilan carbone', '—', '', 'ni consommation ni déchets renseignés', '')) + '</div>';
    var p = o.perf || {}, cible = p.cat === 'HIVER' ? P.cibleHiver : p.cat === 'ETE' ? P.cibleEte : p.cat === 'MI' ? P.cibleMi : null, bon = isNum(p.v) && isNum(cible) ? p.v <= cible : null, t = o.temp || {};
    h += '<div class="ks ks3">' +
      petit('perf', bon === null ? 'var(--muted)' : bon ? 'var(--good)' : 'var(--bad)', isNum(p.v) ? fmt(p.v, 3) + ' <small>' + p.unite + '</small>' : 'n.s.', 'Performance' + (isNum(cible) ? ' · cible ' + fmt(cible, 3) + (bon === null ? '' : bon ? ', atteinte' : ', dépassée') : '')) +
      petit('m2', 'var(--accent)', fmt(o.kwhM2Jour, 2) + ' <small>kWh/m²/jour</small>', 'Intensité globale (élec + gaz)') +
      petit('euro', 'var(--accent)', K && isNum(K.total) ? eur(K.total).replace(' € HT', ' <small>€ HT</small>') : '—', 'Coût élec parc + gaz' + (K && isNum(K.total) && o.surfaceLouee > 0 ? ' · ' + fmt(K.total / o.surfaceLouee, 2) + ' € / m²' : '')) +
      petit('co2', '#0284C7', isNum(o.tmoyExt) ? fmt(o.tmoyExt, 1) + ' <small>°C</small>' : '—', 'Extérieur, en moyenne · ' + fmt(o.djuRetenus, 1) + ' DJU') +
      petit('temp', 'var(--good)', isNum(t.moy) ? fmt(t.moy, 1) + ' <small>°C</small>' : '—', isNum(t.pctConfort) ? 'Dans les halls · ' + Math.round(t.pctConfort * 100) + ' % dans la plage de confort' : 'Dans les halls : pas de relevé', isNum(t.pctConfort) ? t.pctConfort : undefined) +
      petit('pv', 'var(--s4)', mw(o.pvSite) + ' <small>MWh</small>', 'Solaire autoconsommé (parking + hall 4.3)') + '</div>';
    var G = GR.map(function () { return []; }); R.forEach(function (r) { G[groupe(r[0])].push(r); });
    h += '<div class="card"><h2>Détail des résultats</h2><div class="fcols">' + G.map(function (L, i) {
      if (!L.length) return ''; var g = GR[i];
      return '<div class="fgr" style="--c:' + g[2] + '"><div class="fgt">' + ic(g[1]) + g[0] + '</div>' + L.map(function (r) {
        var v = String(r[1]), m = v.match(/^([\s\S]+?)(<div[\s\S]*|<span class="muted"[\s\S]{65,})$/); // valeur, puis précisions sur toute la largeur
        return '<div class="fl"><span>' + r[0] + '</span><b>' + (m ? m[1] : v) + '</b>' + (m ? '<div class="fn">' + m[2] + '</div>' : '') + '</div>';
      }).join('') + '</div>';
    }).join('') + '</div></div>';
    return h;
  }
  function postes(C) {
    var v = function (k) { return C.postes.filter(function (x) { return x.k === k; }).reduce(function (a, x) { return a + x.t; }, 0); };
    return empile([['Élec', v('elec'), 'var(--s1)'], ['Gaz', v('gaz'), 'var(--s3)'], ['Déchets', C.totalDechets, 'var(--muted)']], C.total >= 10 ? 0 : 1, 't CO₂e');
  }
  function legTgbt() { return '<div class="legend">' + U.map(function (u) { return '<span><i style="background:' + u[2] + '"></i>' + u[1] + '</span>'; }).join('') + '</div>'; }
  function barTgbt(t, tous) {
    var somme = function (x) { return U.reduce(function (a, u) { return a + Math.max(0, x[u[0]] || 0); }, 0); }, mx = Math.max.apply(null, tous.map(somme)) || 1;
    return '<div class="kbar" style="width:' + (somme(t) / mx * 100).toFixed(1) + '%">' + U.map(function (u) { var v = t[u[0]]; return v > 0.005 ? '<i style="flex:' + v + ' 0 0;background:' + u[2] + '" title="' + u[1] + ' : ' + fmt(v) + ' MWh"></i>' : ''; }).join('') + '</div>';
  }
  function editions(A, P, ya, yp) {
    var L = [['Électricité des halls', 'elec', 'MWh', 0, 'elec', 'var(--s1)'], ['Gaz', 'gaz', 'MWh', 0, 'gaz', 'var(--s3)'], ['Intensité', 'kwhM2Jour', 'kWh/m²/jour', 2, 'm2', 'var(--accent)'], ['Performance chauffage', 'kwhM2DJU', 'kWh/m²/DJU', 3, 'perf', 'var(--accent)']]
      .filter(function (l) { return isNum(A[l[1]]) && isNum(P[l[1]]) && P[l[1]] > 0; });
    return L.length ? '<div class="fed">' + L.map(function (l) {
      var a = A[l[1]], b = P[l[1]], e = a / b - 1;
      return '<div class="fgr" style="--c:' + l[5] + '"><div class="fgt">' + ic(l[4]) + '<span>' + l[0] + ' <small class="muted">' + l[2] + '</small></span><span class="badge ' + (Math.abs(e) < 0.05 ? '' : e > 0 ? 'bad' : 'good') + '" style="margin-left:auto">' + pct(e) + '</span></div>' + duo([[ya, a, l[5]], [yp, b, 'var(--line-2)']], l[3]) + '</div>';
    }).join('') + '</div>' : '';
  }
  function temperatures(t) {
    return '<div class="ks">' + petit('temp', 'var(--good)', fmt(t.moy) + ' <small>°C</small>', 'Température moyenne') + petit('bas', 'var(--s1)', fmt(t.min) + ' <small>°C</small>', 'Minimum relevé') +
      petit('haut', 'var(--s2)', fmt(t.max) + ' <small>°C</small>', 'Maximum relevé') + petit('salon', 'var(--accent)', t.nRel, 'Relevés (' + t.nVal + ' valeurs)') + '</div>';
  }
  function carbone(C, R) {
    var k = [['co2', 'var(--text-2)'], ['elec', 'var(--s1)'], ['dechets', 'var(--muted)'], ['m2', 'var(--accent)'], ['salon', 'var(--accent)'], ['dechets', 'var(--muted)']], lib = ['Total', 'Énergie', 'Déchets (émissions)', 'Par m² loué', 'Par jour', 'Déchets collectés'];
    return '<div class="ks ks3">' + R.map(function (r, i) { var m = String(r[1]).match(/^([\d\s.,]+)(.*)$/); return petit(k[i][0], k[i][1], m ? m[1].trim() + ' <small>' + m[2].split(' · ')[0] + '</small>' : '<small>' + r[1] + '</small>', lib[i] + (m && m[2].indexOf(' · ') > 0 ? ' · ' + m[2].split(' · ')[1] : '')); }).join('') + '</div>' + postes(C);
  }
  function part(x) { return '<span class="fpart"><i style="width:' + Math.round(Math.max(0, x) * 100) + '%"></i></span>'; }
  window.TABLEAU = { fiche: fiche, legTgbt: legTgbt, barTgbt: barTgbt, editions: editions, temperatures: temperatures, carbone: carbone, part: part, tuilesPV: tuilesPV, joursPV: joursPV, survolPV: survolPV, tuiles: tuiles, solaire: solaire, salons: salons, parc: parc, perf: perf, col: col, moisFond: moisFond, memeHauteur: memeHauteur };
})();
