/* Onglet Météo : vigilance Météo-France du Rhône, mesure de Bron, prévisions à Eurexpo et alertes vent / neige.
   Données : ConsoMeteo/previsions, mis à jour toutes les heures par la fonction conso-quotidien (functions/conso-api/previsions.js).
   Les alertes « seuils Eurexpo » sont calculées ici ; elles ne remplacent pas la Vigilance officielle.
   MeteoPrev.resume() sert aussi à la Supervision de l'appli Équipe (../conso/meteo-prev.js) : garder ses champs.
   Tuiles : mêmes styles que le tableau de bord (.kh, .ks, .kic de tableau.js). */
(function(){
  var DEF={v1:60,v2:80,n1:1,n2:5}, H=36e5, ouvert=false;
  var JR=['dim.','lun.','mar.','mer.','jeu.','ven.','sam.'], JL=['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
  var PH={1:'Vent violent',2:'Pluie-inondation',3:'Orages',4:'Crues',5:'Neige-verglas',6:'Canicule',7:'Grand froid',8:'Avalanches',9:'Vagues-submersion'};
  var CO={1:['vert','var(--good-soft)','var(--good)','var(--good)'],2:['jaune','#fff4b8','#6b5200','#e0b400'],3:['orange','#ffdcb8','#8a3d00','#ef7d00'],4:['rouge','#c62828','#fff','#c62828']};
  function seuils(){var s={};try{s=JSON.parse(localStorage.getItem('consoSeuilsMeteo'))||{}}catch(e){}var r={};for(var k in DEF)r[k]=s[k]>0?+s[k]:DEF[k];return r}
  function n(x,d){if(x==null)return '—';var k=Math.pow(10,d||0);return (Math.round(x*k)/k+0).toLocaleString('fr-FR',{maximumFractionDigits:d||0})}
  function loc(t){var p={};new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(t)).forEach(function(x){p[x.type]=x.value});return {j:p.year+'-'+p.month+'-'+p.day,h:+p.hour,m:p.minute}}
  function sem(iso){var p=iso.split('-');return new Date(+p[0],p[1]-1,+p[2]).getDay()}
  function jour(iso){var p=iso.split('-');return JR[sem(iso)]+' '+p[2]+'/'+p[1]}
  function quand(t){var l=loc(t);return jour(l.j)+' '+l.h+' h'+(l.m==='00'?'':' '+l.m)}
  function jusqua(t){var l=loc(t);return l.h===0&&l.m==='00'?jour(loc(Date.parse(t)-1).j)+' minuit':quand(t)}
  function ban(fond,txt,c){return '<div class="banner" style="margin:0 0 12px;background:'+fond+';color:'+txt+'">'+c+'</div>'}
  function att(c){return ban('var(--warn-soft)','var(--warn)',c)}
  /* Regroupe par jour les heures à venir ; un cumul est compté sur le jour où il commence. */
  function jours(P,now,s){
    var J={},auj=loc(now).j;
    P.h.forEach(function(x){
      var t=Date.parse(x.h);if(t<now)return;
      var l=loc(t),a=loc(t-1),r=J[a.j]||(J[a.j]={d:a.j,nb:0,raf:null,tx:null,tn:null,pl:null,ne:null,trou:false,b:[],nj:[],nt:[]}),q=Math.floor(a.h/3);
      r.nb++;
      if(x.raf==null)r.trou=true;else{if(r.raf===null||x.raf>r.raf){r.raf=x.raf;r.hr=l.h}r.b[q]=Math.max(r.b[q]||0,x.raf)}
      if(x.t!=null){r.tx=r.tx===null?x.t:Math.max(r.tx,x.t);r.tn=r.tn===null?x.t:Math.min(r.tn,x.t)}
      if(x.pl!=null)r.pl=(r.pl||0)+x.pl;
      if(x.ne!=null){r.ne=(r.ne||0)+x.ne;if(x.ne>=0.1&&r.hn==null)r.hn=loc(t-(x.pas||1)*H).h}else if('ne' in x)r.trou=true;
      if(x.nu!=null){r.nt.push(x.nu);if(l.h>=8&&l.h<=19)r.nj.push(x.nu)}
    });
    return Object.keys(J).sort().map(function(k){return J[k]}).filter(function(r){return r.d===auj||r.nb>=23}).map(function(r){
      r.nv=r.raf===null?0:r.raf>=s.v2?2:r.raf>=s.v1?1:0;r.nn=r.ne===null?0:r.ne>=s.n2?2:r.ne>=s.n1?1:0;r.auj=r.d===auj;
      var a=r.nj.length?r.nj:r.nt;r.nu=a.length?a.reduce(function(p,c){return p+c},0)/a.length:null;r.nuit=!r.nj.length&&r.auj;return r});
  }
  /** Résumé commun à l'onglet Météo et à la Supervision : etat = ko | perime | vert | jaune | orange | rouge */
  function resume(D,now){
    now=now||Date.now();var s=seuils(),V=D&&D.vigilance,R={etat:'ko',vigilances:[],alertes:[],jours:[],obs:null,vieux:false,seuils:s};
    if(!D)return R;
    R.vieux=now-Date.parse(D.maj)>3*H;R.maj=quand(D.maj);
    if(V){
      R.fin=jusqua(V.fin);R.etat='perime';
      if(Date.parse(V.fin)>=now){
        R.vigilances=V.l.filter(function(x){return x.c>1&&(!x.f||Date.parse(x.f)>now)}).sort(function(x,y){return y.c-x.c||(x.d<y.d?-1:1)})
          .map(function(x){return {niv:x.c,couleur:(CO[x.c]||CO[4])[0],nom:PH[x.p]||'Phénomène '+x.p,encours:!x.d||Date.parse(x.d)<=now,quand:x.d&&x.f?(Date.parse(x.d)>now?'de '+quand(x.d)+' à '+jusqua(x.f):'en cours, jusqu\'à '+jusqua(x.f)):''}});
        R.etat=R.vigilances.length?R.vigilances[0].couleur:'vert';
      }
    }
    if(D.prev)R.jours=jours(D.prev,now,s);
    R.jours.forEach(function(j){var q=j.auj?'Aujourd\'hui':JL[sem(j.d)]+' '+j.d.slice(8)+'/'+j.d.slice(5,7);
      if(j.nv)R.alertes.push({niv:j.nv,type:'vent',quand:q,texte:'rafales jusqu\'à '+n(j.raf)+' km/h vers '+j.hr+' h'});
      if(j.nn)R.alertes.push({niv:j.nn,type:'neige',quand:q,texte:'environ '+n(j.ne,1)+' cm de neige, à partir de '+j.hn+' h'})});
    var o=D.obs;if(o&&now-Date.parse(o.h)<3*H){var l=loc(o.h);R.obs={t:o.t,ff:o.ff,raf:o.raf,heure:l.h+' h '+l.m}}
    return R;
  }
  /* ---- Dessins du ciel ---- */
  var ID=0;
  function nuage(x,y,k,f){return '<path transform="translate('+x+' '+y+') scale('+k+')" fill="'+f+'" d="M14 34a10 10 0 0 1-1-19.9A14 14 0 0 1 39.6 10 12 12 0 0 1 44 34z"/>'}
  function soleil(x,y,r){var g='';for(var i=0;i<8;i++)g+='<line x1="0" y1="'+(-r-4)+'" x2="0" y2="'+(-r-8.5)+'" transform="rotate('+i*45+')"/>';return '<g transform="translate('+x+' '+y+')"><g stroke="#f5b301" stroke-width="3.2" stroke-linecap="round">'+g+'</g><circle r="'+r+'" fill="#ffc93c"/></g>'}
  function lune(x,y){return '<path transform="translate('+x+' '+y+')" fill="#f2c84b" d="M4-14A15 15 0 1 0 15 7 12 12 0 0 1 4-14z"/>'}
  function goutte(x,y){return '<path d="M'+x+' '+y+'l-3 8" stroke="#2a78d6" stroke-width="3.2" stroke-linecap="round"/>'}
  function flocon(x,y){return '<g transform="translate('+x+' '+y+')" stroke="#6fb1ea" stroke-width="1.9" stroke-linecap="round"><path d="M0-4.6V4.6M-4-2.3 4 2.3M-4 2.3 4-2.3"/></g>'}
  function dessin(j){
    var A=j.nuit?lune:soleil,s,t,blanc='#d3dde8',gris='#a9b7c6',nu=j.nu;
    if(j.pl===null&&nu===null)return ['','Ciel non disponible'];
    if(j.ne>=0.5){s=nuage(6,2,1.05,gris)+flocon(20,47)+flocon(43,47)+(j.ne>=j.pl/2?flocon(31.5,54):goutte(33,47));t=j.ne>=j.pl/2?'Neige':'Pluie et neige'}
    else if(j.pl>=5){s=nuage(6,2,1.05,gris)+goutte(19,44)+goutte(31,48)+goutte(43,44);t='Pluie'}
    else if(j.pl>=0.5){s=(nu!==null&&nu<80?A(45,17,j.nuit?0:10):'')+nuage(4,6,.98,blanc)+goutte(22,47)+goutte(37,47);t='Pluie faible'}
    else if(nu===null)return ['','Temps sec'];
    else if(nu<20){s=A(32,32,14);t=j.nuit?'Nuit claire':'Ensoleillé'}
    else if(nu<50){s=A(27,26,12)+nuage(23,25,.78,blanc);t=j.nuit?'Peu nuageux':'Belles éclaircies'}
    else if(nu<80){s=A(43,21,10)+nuage(3,18,1.02,blanc);t='Nuageux'}
    else {s=nuage(20,3,.8,gris)+nuage(3,16,1.05,blanc);t='Couvert'}
    return ['<svg viewBox="0 0 64 62" role="img" aria-label="'+t+'" style="width:76px;height:72px;flex:none">'+s+'</svg>',t];
  }
  var IC={bouclier:'<path d="M12 3l8 3v6c0 4.6-3.3 7.9-8 9-4.7-1.1-8-4.4-8-9V6z"/><path d="M8.8 12l2.3 2.3 4.2-4.6"/>',vent:'<path d="M3 9h11a3 3 0 1 0-3-3"/><path d="M3 13h15a3 3 0 1 1-3 3"/><path d="M3 17h7"/>',
    neige:'<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>',temp:'<path d="M14 14.8V4a2 2 0 10-4 0v10.8a4 4 0 104 0z"/>'};
  function ic(k){return '<span class="kic"><svg viewBox="0 0 24 24">'+IC[k]+'</svg></span>'}
  function petit(k,c,v,l,jg){return '<div class="t" style="--c:'+c+'">'+ic(k)+'<div class="x"><div class="v">'+v+'</div><div class="l">'+l+'</div>'+(jg==null?'':'<div class="kjauge"><i style="width:'+Math.round(Math.min(1,jg)*100)+'%"></i></div>')+'</div></div>'}
  function coul(k){return k>1?'var(--bad)':k?'var(--s4)':'var(--good)'}
  function barres(j,s){ // rafale maxi par tranche de 3 h ; échelle commune à tous les jours : le seuil d'attention
    var W=160,g='',mx=Math.max(s.v1,j.raf||0);
    for(var i=0;i<8;i++){var v=j.b[i],h=v==null?0:Math.max(2,v/mx*30),x=i*20+3;
      g+=v==null?'<rect x="'+x+'" y="30" width="14" height="2" rx="1" fill="var(--line)"/>':'<rect x="'+x+'" y="'+(32-h)+'" width="14" height="'+h+'" rx="2.5" fill="'+(v>=s.v2?'var(--bad)':v>=s.v1?'var(--s4)':'var(--s1)')+'"><title>'+i*3+' h – '+(i*3+3)+' h : '+n(v)+' km/h</title></rect>'}
    [0,6,12,18].forEach(function(h){g+='<text x="'+(h/3*20+10)+'" y="43" text-anchor="middle">'+h+' h</text>'});
    return '<svg viewBox="0 0 '+W+' 46" role="img" aria-label="Rafales par tranche de 3 heures" style="height:auto;max-width:260px">'+g+'</svg>';
  }
  function carte(j,s){
    var w=dessin(j),m=Math.max(j.nv,j.nn),fort=function(k){return k?'color:'+(k>1?'var(--bad)':'var(--warn)'):''};
    return '<div class="t" style="--c:'+(m?coul(m):'var(--s1)')+'"><div class="h" style="justify-content:space-between"><span style="color:var(--text);font-size:14px">'+(j.auj?'Aujourd\'hui':JL[sem(j.d)])+'</span><span class="muted" style="font-weight:500">'+(j.auj?'d\'ici minuit':j.d.slice(8)+'/'+j.d.slice(5,7))+'</span></div>'+
      '<div style="display:flex;align-items:center;gap:12px;margin-top:8px;min-height:72px">'+w[0]+'<div style="min-width:0"><div class="v" style="margin-top:0">'+n(j.tx)+'° <small>/ '+n(j.tn)+'°</small></div><div class="s">'+w[1]+'</div></div></div>'+
      '<div class="s" style="margin-top:10px;display:grid;gap:2px"><span style="'+fort(j.nv)+'">Rafales <b style="'+fort(j.nv)+'">'+n(j.raf)+' km/h</b></span><span>'+(j.ne>=0.1||j.pl===null?'<span style="'+fort(j.nn)+'">Neige <b style="'+fort(j.nn)+'">'+n(j.ne,1)+' cm</b></span> · ':'')+'Pluie <b>'+n(Math.max(0,(j.pl||0)-(j.ne||0)),1)+' mm</b>'+(j.ne>=0.1?'':' · pas de neige')+'</span></div>'+
      '<div class="m">'+barres(j,s)+'</div></div>';
  }
  function html(now){
    var D=window.METEO_PREV,R=resume(D,now),s=R.seuils,P=D&&D.prev,J=R.jours;
    var h='<div class="row" style="margin:2px 2px 8px"><h2 style="margin:0">Alertes et prévisions · Eurexpo</h2><span class="spacer"></span><button class="btn sm" data-a="s">Seuils</button></div>';
    if(ouvert)h+='<div class="card"><b>Seuils d\'alerte Eurexpo</b> <span class="small muted">sur cet appareil</span><div class="form" style="margin-top:8px">'+[['v1','Vent : attention (km/h)'],['v2','Vent : alerte (km/h)'],['n1','Neige : attention (cm/jour)'],['n2','Neige : alerte (cm/jour)']].map(function(x){return '<div><label class="f">'+x[1]+'</label><input type="number" min="0.1" step="any" data-k="'+x[0]+'" value="'+s[x[0]]+'"></div>'}).join('')+'<div style="align-self:end"><button class="btn" data-a="e">Enregistrer</button></div></div></div>';
    if(!D)return h+att('Prévisions pas encore reçues : aucune alerte ne peut être calculée.');
    if(R.vieux)h+=att('Données non actualisées depuis '+R.maj+' : à vérifier sur le site de Météo-France.');
    if(P&&now-Date.parse(P.arome)>14*H)h+=att('Prévisions anciennes (calcul de '+quand(P.arome)+').');
    if(!J.length)h+=att('Prévisions indisponibles : aucune alerte ne peut être calculée.');
    R.vigilances.forEach(function(x){var c=CO[x.niv]||CO[4];h+=ban(c[1],c[2],'<b>Vigilance '+x.couleur+' Rhône · '+x.nom+'</b>'+(x.quand?' · '+x.quand:''))});
    R.alertes.forEach(function(a){var g=a.niv>1;h+=ban(g?'var(--bad-soft)':'var(--warn-soft)',g?'var(--bad)':'var(--warn)','<b>'+(g?'Alerte':'Attention')+' Eurexpo · '+a.quand+'</b> : '+a.texte)});
    var mv=J.reduce(function(a,j){return j.raf!=null&&(!a||j.raf>a.raf)?j:a},null),mn=J.reduce(function(a,j){return j.ne!=null&&(!a||j.ne>a.ne)?j:a},null),nm=function(j){return j.auj?'aujourd\'hui':JL[sem(j.d)].toLowerCase()};
    var vc=R.etat==='ko'||R.etat==='perime'?null:CO[R.vigilances.length?R.vigilances[0].niv:1];
    h+='<div class="ks">'+petit('bouclier',vc?vc[3]:'var(--muted)',vc?vc[0].charAt(0).toUpperCase()+vc[0].slice(1):'—',vc?'Vigilance Rhône, jusqu\'à '+R.fin:R.etat==='perime'?'Vigilance périmée : voir le site officiel':'Vigilance indisponible')+
      petit('vent',mv?coul(mv.nv):'var(--muted)',mv?n(mv.raf)+' <small>km/h</small>':'—',mv?'Plus forte rafale, '+nm(mv)+' vers '+mv.hr+' h · seuil '+n(s.v1):'Vent indisponible',mv?mv.raf/s.v2:null)+
      petit('neige',mn?coul(mn.nn):'var(--muted)',mn?n(mn.ne,1)+' <small>cm</small>':'—',mn?(mn.ne>=0.1?'Neige maxi, '+nm(mn):'Pas de neige prévue')+' · seuil '+n(s.n1,1):'Neige indisponible',mn?mn.ne/s.n2:null)+
      petit('temp','var(--s1)',R.obs?n(R.obs.t,1)+' <small>°C</small>':'—',R.obs?'Mesuré à Bron à '+R.obs.heure+' · vent '+n(R.obs.ff)+' km/h'+(R.obs.raf!=null?', rafales '+n(R.obs.raf):''):'Mesure de Bron indisponible')+'</div>';
    if(J.length)h+='<div class="kh">'+J.map(function(j){return carte(j,s)}).join('')+'</div>';
    return h+'<div class="small muted" style="margin:0 2px 16px">Source : Météo-France'+(D.vigilance?' · <a href="https://vigilance.meteofrance.fr/fr/rhone" target="_blank" rel="noopener">Vigilance</a> du '+quand(D.vigilance.maj):'')+(P?' · prévisions AROME de '+quand(P.arome)+' puis ARPEGE de '+quand(P.arpege):'')+(Object.keys(D.erreurs||{}).length?' · dernière mise à jour partielle':'')+(J.some(function(j){return j.trou})?' · certaines heures manquent':'')+'. Barres : rafales par tranche de 3 h. Neige : hauteur estimée. Les alertes Eurexpo ne remplacent pas la Vigilance officielle.</div>';
  }
  function peint(){
    var b=document.getElementById('mPrev');if(!b)return;b.innerHTML=html(Date.now());
    b.onclick=function(ev){var x=ev.target.closest('[data-a]');if(!x)return;var a=x.dataset.a;
      if(a==='s')ouvert=!ouvert;
      if(a==='e'){var s={};b.querySelectorAll('[data-k]').forEach(function(i){s[i.dataset.k]=parseFloat(i.value)});
        if(!(s.v1>0&&s.v2>=s.v1&&s.n1>0&&s.n2>=s.n1)){if(!b.querySelector('.form .neg'))b.querySelector('.form').insertAdjacentHTML('beforeend','<div class="wide neg small">Le seuil d\'alerte doit être supérieur ou égal au seuil d\'attention.</div>');return}
        try{localStorage.setItem('consoSeuilsMeteo',JSON.stringify(s))}catch(_){}ouvert=false}
      peint()};
  }
  window.MeteoPrev={render:function(){if(!ouvert)peint()},resume:resume,dessin:dessin};
  setInterval(function(){if(!document.hidden&&!ouvert)peint()},3e5);
})();
