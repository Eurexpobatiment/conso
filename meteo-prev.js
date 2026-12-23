/* Onglet Météo : vigilance Météo-France du Rhône, mesure de Bron, prévisions à Eurexpo et alertes vent / neige.
   Données : ConsoMeteo/previsions, mis à jour toutes les heures par la fonction conso-quotidien (functions/conso-api/previsions.js).
   Les alertes « seuils Eurexpo » sont calculées ici ; elles ne remplacent pas la Vigilance officielle. */
(function(){
  var DEF={v1:60,v2:80,n1:1,n2:5}, H=36e5, ouvert=false;
  var JR=['dim.','lun.','mar.','mer.','jeu.','ven.','sam.'];
  var PH={1:'Vent violent',2:'Pluie-inondation',3:'Orages',4:'Crues',5:'Neige-verglas',6:'Canicule',7:'Grand froid',8:'Avalanches',9:'Vagues-submersion'};
  var CO={1:['vert','var(--good-soft)','var(--good)'],2:['jaune','#fff4b8','#6b5200'],3:['orange','#ffdcb8','#8a3d00'],4:['rouge','var(--bad)','#fff']};
  function seuils(){var s={};try{s=JSON.parse(localStorage.getItem('consoSeuilsMeteo'))||{}}catch(e){}var r={};for(var k in DEF)r[k]=s[k]>0?+s[k]:DEF[k];return r}
  function n(x,d){if(x==null)return '—';var k=Math.pow(10,d||0);return (Math.round(x*k)/k+0).toLocaleString('fr-FR',{maximumFractionDigits:d||0})}
  function loc(t){var p={};new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(t)).forEach(function(x){p[x.type]=x.value});return {j:p.year+'-'+p.month+'-'+p.day,h:+p.hour,m:p.minute,jm:p.day+'/'+p.month}}
  function jour(iso){var p=iso.split('-');return JR[new Date(+p[0],p[1]-1,+p[2]).getDay()]+' '+p[2]+'/'+p[1]}
  function quand(t){var l=loc(t);return jour(l.j)+' '+l.h+' h'+(l.m==='00'?'':' '+l.m)}
  function ban(fond,txt,c){return '<div class="banner" style="margin:10px 0 0;background:'+fond+';color:'+txt+'">'+c+'</div>'}
  /* Regroupe par jour les heures à venir ; un cumul est compté sur le jour où il commence. */
  function jours(P,now){
    var J={},s=seuils();
    P.h.forEach(function(x){
      var t=Date.parse(x.h);if(t<now)return;
      var l=loc(t),k=loc(t-1).j,r=J[k]||(J[k]={d:k,nb:0,raf:null,tx:null,tn:null,pl:null,ne:null,trou:false});
      r.nb++;
      if(x.raf==null)r.trou=true;else if(r.raf===null||x.raf>r.raf){r.raf=x.raf;r.hr=l.h}
      if(x.t!=null){r.tx=r.tx===null?x.t:Math.max(r.tx,x.t);r.tn=r.tn===null?x.t:Math.min(r.tn,x.t)}
      if(x.pl!=null)r.pl=(r.pl||0)+x.pl;
      if(x.ne!=null){r.ne=(r.ne||0)+x.ne;if(x.ne>=0.1&&r.hn==null)r.hn=loc(t-(x.pas||1)*H).h}else if('ne' in x)r.trou=true;
    });
    var auj=loc(now).j;
    return Object.keys(J).sort().map(function(k){return J[k]}).filter(function(r){return r.d===auj||r.nb>=23}).map(function(r){
      r.nv=r.raf===null?0:r.raf>=s.v2?2:r.raf>=s.v1?1:0;r.nn=r.ne===null?0:r.ne>=s.n2?2:r.ne>=s.n1?1:0;r.auj=r.d===auj;return r});
  }
  function ciel(j){return j.ne>=0.5&&j.ne>=j.pl/2?['❄️','Neige']:j.ne>=0.5?['🌨️','Pluie et neige']:j.pl>=5?['🌧️','Pluie']:j.pl>=0.5?['🌦️','Pluie faible']:j.pl===null?['','—']:['➖','Temps sec']}
  function vigi(V,now){
    if(!V)return ban('var(--warn-soft)','var(--warn)','Vigilance Météo-France indisponible.');
    if(Date.parse(V.fin)<now)return ban('var(--warn-soft)','var(--warn)','Vigilance Météo-France périmée : à vérifier sur le site officiel.');
    var a=V.l.filter(function(x){return x.c>1&&(!x.f||Date.parse(x.f)>now)}).sort(function(x,y){return y.c-x.c||(x.d<y.d?-1:1)});
    if(!a.length)return ban(CO[1][1],CO[1][2],'<b>Vigilance Météo-France Rhône : vert</b> · vent, neige-verglas et autres risques, jusqu\'à '+quand(V.fin));
    return a.map(function(x){var c=CO[x.c]||CO[4];return ban(c[1],c[2],'<b>Vigilance '+c[0]+' · '+(PH[x.p]||'Phénomène '+x.p)+'</b>'+(x.d&&x.f?' · '+(Date.parse(x.d)>now?'de '+quand(x.d)+' à ':'en cours, jusqu\'à ')+quand(x.f):'')+' · Rhône')}).join('');
  }
  function html(now){
    var D=window.METEO_PREV,s=seuils(),e=(D&&D.erreurs)||{};
    var h='<div class="row"><b>Alertes et prévisions · Eurexpo</b><span class="spacer"></span><button class="btn sm" data-a="s">Seuils</button></div>';
    if(ouvert)h+='<div class="form" style="margin:10px 0">'+[['v1','Vent : attention (km/h)'],['v2','Vent : alerte (km/h)'],['n1','Neige : attention (cm/jour)'],['n2','Neige : alerte (cm/jour)']].map(function(x){return '<div><label class="f">'+x[1]+'</label><input type="number" min="0.1" step="any" data-k="'+x[0]+'" value="'+s[x[0]]+'"></div>'}).join('')+'<div style="align-self:end"><button class="btn" data-a="e">Enregistrer</button></div></div>';
    if(!D)return h+ban('var(--warn-soft)','var(--warn)','Prévisions pas encore reçues : aucune alerte ne peut être calculée.');
    if(now-Date.parse(D.maj)>3*H)h+=ban('var(--warn-soft)','var(--warn)','Données non actualisées depuis '+quand(D.maj)+' : à vérifier sur le site de Météo-France.');
    h+=vigi(D.vigilance,now);
    var P=D.prev,J=P?jours(P,now):[],A=[];
    if(!J.length)h+=ban('var(--warn-soft)','var(--warn)','Prévisions indisponibles : aucune alerte ne peut être calculée.');
    else{
      if(now-Date.parse(P.arome)>14*H)h+=ban('var(--warn-soft)','var(--warn)','Prévisions anciennes (calcul de '+quand(P.arome)+').');
      J.forEach(function(j){
        if(j.nv)A.push([j.nv,'💨 <b>'+(j.auj?'Aujourd\'hui':jour(j.d))+'</b> : rafales jusqu\'à '+n(j.raf)+' km/h vers '+j.hr+' h']);
        if(j.nn)A.push([j.nn,'❄️ <b>'+(j.auj?'Aujourd\'hui':jour(j.d))+'</b> : environ '+n(j.ne,1)+' cm de neige, à partir de '+j.hn+' h']);
      });
      h+=A.length?A.map(function(a){var g=a[0]>1;return ban(g?'var(--bad-soft)':'var(--warn-soft)',g?'var(--bad)':'var(--warn)',a[1]+(g?' · <b>alerte Eurexpo</b>':' · attention Eurexpo'))}).join(''):
        '<div class="small muted" style="margin-top:10px">Seuils Eurexpo : aucun dépassement prévu jusqu\'au '+jour(J[J.length-1].d)+' (rafales '+n(s.v1)+' km/h, neige '+n(s.n1,1)+' cm).'+(J.some(function(j){return j.trou})?' Certaines heures manquent.':'')+'</div>';
    }
    var o=D.obs;
    if(o&&now-Date.parse(o.h)<3*H){var l=loc(o.h);h+='<div class="small" style="margin:10px 0">Mesuré à Bron à '+l.h+' h '+l.m+' : <b>'+n(o.t,1)+' °C</b> · vent '+n(o.ff)+' km/h'+(o.raf!=null?', rafales '+n(o.raf)+' km/h':'')+'</div>'}
    else h+='<div class="small muted" style="margin:10px 0">Mesure de la station de Bron indisponible.</div>';
    h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:8px">'+J.map(function(j){
      var w=ciel(j),col=function(k){return k>1?'color:var(--bad);font-weight:650':k?'color:var(--warn);font-weight:650':''},m=Math.max(j.nv,j.nn);
      return '<div style="background:var(--bg);border-radius:9px;padding:9px;border:1px solid '+(m>1?'var(--bad)':m?'var(--s4)':'transparent')+'"><div class="small"><b>'+(j.auj?'Aujourd\'hui':jour(j.d))+'</b>'+(j.auj?' <span class="muted">(reste)</span>':'')+'</div><div style="font-size:24px;line-height:1.4">'+w[0]+'</div><div class="small muted">'+w[1]+'</div><div style="font-weight:650;margin:3px 0">'+n(j.tn)+' / '+n(j.tx)+' °C</div><div class="small" style="'+col(j.nv)+'">Rafales '+n(j.raf)+' km/h</div><div class="small" style="'+col(j.nn)+'">Neige '+n(j.ne,1)+' cm</div><div class="small muted">Précip. '+n(j.pl,1)+' mm</div></div>'}).join('')+'</div>';
    return h+'<div class="small muted" style="margin-top:9px">Source : Météo-France'+(D.vigilance?' · <a href="https://vigilance.meteofrance.fr/fr/rhone" target="_blank" rel="noopener">Vigilance</a> du '+quand(D.vigilance.maj):'')+(P?' · prévisions AROME de '+quand(P.arome)+' puis ARPEGE de '+quand(P.arpege):'')+(Object.keys(e).length?' · dernière mise à jour partielle':'')+'. Neige : hauteur estimée. Les alertes Eurexpo suivent les seuils réglés sur cet appareil et ne remplacent pas la Vigilance officielle.</div>';
  }
  function peint(){
    var b=document.getElementById('mPrev');if(!b)return;b.className='card';b.innerHTML=html(Date.now());
    b.onclick=function(ev){var x=ev.target.closest('[data-a]');if(!x)return;var a=x.dataset.a;
      if(a==='s')ouvert=!ouvert;
      if(a==='e'){var s={};b.querySelectorAll('[data-k]').forEach(function(i){s[i.dataset.k]=parseFloat(i.value)});
        if(!(s.v1>0&&s.v2>=s.v1&&s.n1>0&&s.n2>=s.n1)){if(!b.querySelector('.form .neg'))b.querySelector('.form').insertAdjacentHTML('beforeend','<div class="wide neg small">Le seuil d\'alerte doit être supérieur ou égal au seuil d\'attention.</div>');return}
        try{localStorage.setItem('consoSeuilsMeteo',JSON.stringify(s))}catch(_){}ouvert=false}
      peint()};
  }
  window.MeteoPrev={render:function(){if(!ouvert)peint()}};
  setInterval(function(){if(!document.hidden&&!ouvert)peint()},3e5);
})();
