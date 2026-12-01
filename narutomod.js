/*
 * NARUTO MOD for Earth Craft  (file: narutomod.js)
 * ONE switch: the single line  <script src="narutomod.js"></script>  just before </body> in index.html.
 * REMOVE THE MOD: delete that one line from index.html and delete this file.
 * Base commit (game exactly as it was before the mod): 05fc8037b8f01dad63a609c996333ebbf904986d
 *
 * CHANGE LIST (everything this mod does):
 *  1. index.html: +1 line, the script tag above. Nothing else in index.html is edited.
 *  2. Main menu background: terrain clone and portal in the menu scene are hidden and the Hidden Leaf village is shown instead
 *     (menu camera is NOT touched). Applies behind every menu button.
 *  2b. CITY ERASED (play world only): gen() (the world chunk generator) is wrapped. While the mod is on, the old city band
 *     (z -80..80) is generated as a flat grass plain instead of city blocks; player edits are re-applied on top. Nothing is deleted:
 *     the original gen() is kept and the original city is generated again when the mod is off (online/race worlds) or removed.
 *  2c. SPACE VORTEX/PORTALS (10 portals that lead to space) are hidden and cannot be entered in the play world only
 *     (their position fields are parked far away and restored exactly when the mod is off or removed).
 *  3. Play world only ("العب"): on entering the game the player spawns in the village. Online and race worlds are never touched.
 *  4. Naruto character is free (not VIP) in the play world. For the Online world the original VIP rule stays.
 *  5. Village: ONE merged mesh (1 draw call), Hokage mountain, tower, gate, houses, ramen shop, training ground, 3 NPCs.
 *     Visual only: no world blocks are changed or saved.
 *  6. Only when the Naruto look is selected in the play world: chakra bar, HP, ranks, ryo, XP HUD, power costs and rank locks,
 *     profile (nature/clan), shop, missions, trainer, rogue-ninja camps and enemies, melee button, mod menu button.
 *  7. Particles: one small Points pool (max 120). No lights, no shadows.
 *  8. Saved data: one localStorage key "ncmod_v1" (call ncmodClear() to wipe it). Existing game data is never read for writing.
 *  9. Camera, base controls, old powers, accounts and the online world code are not changed.
 */
(function(){
'use strict';
if(window.__ncMod)return;
window.__ncMod={v:1,base:'05fc8037b8f01dad63a609c996333ebbf904986d'};
var SAVE='ncmod_v1';
var VX=100,VZ=0,HW=90,HD=60;           // village anchor (world x,z) and ground slab half sizes
var NAR=21;                            // vip id of the Naruto look
function now(){return performance.now()}
function rnd(s){return function(){s=(s*1664525+1013904223)>>>0;return s/4294967296}}

/* ---------------- state ---------------- */
var S={xp:0,ryo:100,nat:'',clan:'',inv:{pill:1,kit:1,ramen:0},ms:null,kills:0,hits:0,done:0};
try{var raw=JSON.parse(localStorage.getItem(SAVE)||'null');if(raw&&typeof raw==='object'){for(var k in S)if(raw[k]!==undefined)S[k]=raw[k]}}catch(e){}
var dirtyS=false;
function save(){dirtyS=true}
setInterval(function(){if(dirtyS){dirtyS=false;try{localStorage.setItem(SAVE,JSON.stringify(S))}catch(e){}}},2500);
window.addEventListener('pagehide',function(){try{localStorage.setItem(SAVE,JSON.stringify(S))}catch(e){}});
window.ncmodClear=function(){try{localStorage.removeItem(SAVE)}catch(e){}dirtyS=false};

var RANKS=[['طالب أكاديمية',0],['جينين',100],['تشونين',300],['جونين',700],['كاجي',1500]];
function rankIdx(){var r=0;for(var i=0;i<RANKS.length;i++)if(S.xp>=RANKS[i][1])r=i;return r}
var NAT={fire:['نار','+15% ضرر القوى'],water:['ماء','تجدد الشاكرا +25%'],wind:['رياح','تكلفة القوى -10%'],lightning:['برق','ضرر الضرب +30%'],earth:['أرض','+25 صحة قصوى']};
var CLAN={uzumaki:['أوزوماكي','+20 شاكرا قصوى'],hyuga:['هيوجا','+10% ضرر كل الهجمات'],uchiha:['أوتشيها','15% ضربة حرجة'],senju:['سينجو','+30 صحة قصوى']};
function maxCh(){return 100+10*rankIdx()+(S.clan==='uzumaki'?20:0)}
function maxHp(){return 100+8*rankIdx()+(S.clan==='senju'?30:0)+(S.nat==='earth'?25:0)}
// power table: id:[chakra cost, min rank, damage/sec, range]
var P={sub:[15,0,0,0],ras:[20,0,40,3.4],cln:[30,0,14,6],wnd:[35,1,32,7],chn:[40,1,10,8],rsh:[40,1,55,4.6],sag:[40,2,30,6],sum:[50,2,35,8],odm:[45,2,60,5.5],bmb:[60,3,70,7],kur:[70,3,50,9],brn:[80,4,90,11],sps:[80,4,60,9]};
var PNAME={'استنساخ الظل':'cln','راسينجان':'ras','راسنشوريكين':'rsh','عباءة الكيوبي':'kur','وضع الحكيم':'sag','استدعاء الضفدع':'sum','كرة الوحش':'bmb','تبديل الجسد':'sub','راسينجان العملاق':'odm','وضع الباريون':'brn','حكيم الدروب الستة':'sps','أسلوب الرياح':'wnd','سلاسل الشاكرا':'chn'};
function pcost(id){var c=P[id][0];return Math.round(c*(S.nat==='wind'?.9:1))}

/* ---------------- runtime ---------------- */
var chakra=100,hp=100,lastHurt=0,invuln=0,inPlay=false,raceFlag=false,onlineIntent=false,prevMenu=true,enterAt=0,tpDone=0;
var Lv=27,mod=false,game=false;   // mod: village/spawn active ; game: full gameplay active
function isNaruto(){try{var l=CHARACTER_LOOKS[selectedCharacter];return !!l&&l.vip===NAR}catch(e){return false}}
function inOnline(){try{return !!(onlineWorldCode||onlineWorldRef)}catch(e){return false}}
function evt(id,fn){var e=document.getElementById(id);if(e)e.addEventListener('click',fn,true)}
evt('playBtn',function(){inPlay=true;raceFlag=false;setCity(true)});
['onlineBtn','raceBtn','createOnlineBtn','joinOnlineBtn','onlineEnterBtn'].forEach(function(id){evt(id,function(){inPlay=false;if(id==='raceBtn')raceFlag=true;setCity(false)})});
function wrapVip(){try{var v=window.__ecVip;if(!v||v.__nc||typeof v.has!=='function')return;var h=v.has;v.__nc=h;v.has=function(n){if(n===NAR&&!onlineIntent)return true;return h.apply(this,arguments)}}catch(e){}}
function checkIntent(){var op=document.getElementById('onlinePanel');var open=!!(op&&op.style.display&&op.style.display!=='none');onlineIntent=open||inOnline()||raceFlag}

/* ---------------- geometry builder (merged, vertex colours, baked shade) ---------------- */
function GB(){
  var V=[],Cc=[],I=[],T=null,L=[.35,.85,.4];
  function tp(u,y,v){if(!T)return[u,y,v];var c=T.c,s=T.s;return[T.x+u*c-v*s,y,T.z+u*s+v*c]}
  function col(h,j){var r=(h>>16&255)/255,g=(h>>8&255)/255,b=(h&255)/255;return[r*j,g*j,b*j]}
  function quad(a,b,c,d,h,jit){
    a=tp(a[0],a[1],a[2]);b=tp(b[0],b[1],b[2]);c=tp(c[0],c[1],c[2]);d=tp(d[0],d[1],d[2]);
    var ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
    var nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,l=Math.sqrt(nx*nx+ny*ny+nz*nz)||1;
    var dt=Math.max(0,(nx*L[0]+ny*L[1]+nz*L[2])/l);var sh=(.74+.30*dt)*(jit||1);var cc=col(h,sh);
    var n=V.length/3;[a,b,c,d].forEach(function(p){V.push(p[0],p[1],p[2]);Cc.push(cc[0],cc[1],cc[2])});
    I.push(n,n+1,n+2,n,n+2,n+3);
  }
  function box(x0,y0,z0,x1,y1,z1,h,jit){
    if(T){var p=tp(x0,y0,z0),q=tp(x1,y1,z1);var ax=Math.min(p[0],q[0]),bx=Math.max(p[0],q[0]),az=Math.min(p[2],q[2]),bz=Math.max(p[2],q[2]);var sT=T;T=null;box(ax,y0,az,bx,y1,bz,h,jit);T=sT;return}
    quad([x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0],h,jit);
    quad([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],h,jit);
    quad([x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0],h,jit);
    quad([x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],h,jit);
    quad([x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],h,jit);
  }
  function gable(w,d,y,rh,o,h){
    var W=w/2+o,D=d/2+o;
    quad([-W,y,D],[W,y,D],[W,y+rh,0],[-W,y+rh,0],h);
    quad([W,y,-D],[-W,y,-D],[-W,y+rh,0],[W,y+rh,0],h);
    quad([-w/2,y,-d/2],[-w/2,y,d/2],[-w/2,y+rh,0],[-w/2,y+rh,0],h,.9);
    quad([w/2,y,d/2],[w/2,y,-d/2],[w/2,y+rh,0],[w/2,y+rh,0],h,.9);
    box(-W,y-.25,-D,W,y,D,h,.85);
  }
  function pyr(x0,z0,x1,z1,y0,hh,h){
    var cx=(x0+x1)/2,cz=(z0+z1)/2,ap=[cx,y0+hh,cz];
    quad([x0,y0,z1],[x1,y0,z1],ap,ap,h);quad([x1,y0,z0],[x0,y0,z0],ap,ap,h);
    quad([x1,y0,z1],[x1,y0,z0],ap,ap,h,.9);quad([x0,y0,z0],[x0,y0,z1],ap,ap,h,.9);
  }
  return{box:box,quad:quad,gable:gable,pyr:pyr,setT:function(x,z,r){var a=r*Math.PI/2;T={x:x,z:z,c:Math.round(Math.cos(a)),s:Math.round(Math.sin(a))}},clr:function(){T=null},
    geo:function(){var g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(V),3));g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(Cc),3));g.setIndex(V.length/3>65535?new THREE.BufferAttribute(new Uint32Array(I),1):new THREE.BufferAttribute(new Uint16Array(I),1));g.computeBoundingSphere();return g}};
}
var MAT=null;
function vmat(){if(!MAT)MAT=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog:false});return MAT}

/* ---------------- humanoid (NPCs and enemies) ---------------- */
function humanGeo(o){
  var b=GB();
  b.box(-.28,0,-.14,-.02,.8,.14,o.pants);b.box(.02,0,-.14,.28,.8,.14,o.pants);
  b.box(-.28,0,-.14,-.02,.16,.2,o.shoe||0x222a44);b.box(.02,0,-.14,.28,.16,.2,o.shoe||0x222a44);
  b.box(-.34,.8,-.17,.34,1.45,.17,o.top);
  if(o.belt)b.box(-.35,.78,-.18,.35,.9,.18,o.belt);
  if(o.apron)b.box(-.3,.45,.17,.3,1.3,.2,o.apron);
  b.box(-.62,.8,-.14,-.36,1.45,.14,o.sleeve||o.top);b.box(.36,.8,-.14,.62,1.45,.14,o.sleeve||o.top);
  b.box(-.62,.7,-.13,-.36,.82,.13,o.skin);b.box(.36,.7,-.13,.62,.82,.13,o.skin);
  b.box(-.24,1.45,-.24,.24,1.93,.24,o.skin);
  b.box(-.26,1.84,-.26,.26,2.0,.26,o.hair);b.box(-.26,1.6,-.27,.26,1.86,-.2,o.hair);
  if(o.band){b.box(-.26,1.7,-.26,.26,1.8,.26,o.band);b.box(-.12,1.69,.255,.12,1.81,.275,0xdfe4ea)}
  if(o.mask)b.box(-.245,1.45,.2,.245,1.66,.26,o.mask);
  b.box(-.15,1.72,.24,-.07,1.78,.26,0x181818);b.box(.07,1.72,.24,.15,1.78,.26,0x181818);
  if(o.hat){b.box(-.3,1.98,-.3,.3,2.12,.3,o.hat);b.box(-.2,2.12,-.2,.2,2.3,.2,o.hat)}
  if(o.cape)b.box(-.36,.7,-.26,.36,1.5,-.17,o.cape);
  return b.geo();
}
var GEO={};
function geoNPC(k){
  if(GEO[k])return GEO[k];
  var o={shop:{skin:0xf2c496,hair:0x3a2a1c,top:0xf2f2f2,apron:0xd33a2c,pants:0x3a3a48,hat:0xffffff},
    hok:{skin:0xf2c496,hair:0x3a2a1c,top:0xb8352a,sleeve:0xf4f4f4,pants:0xe8e8e8,hat:0xe8e0d0,cape:0xe8e8e8},
    trn:{skin:0xf2c496,hair:0x1a1a1a,top:0x3f6a3a,belt:0x1a2a1a,pants:0x2f4f2c,band:0x1e2d5a},
    rog:{skin:0xe6bb92,hair:0x20202a,top:0x2b2b38,belt:0x14141a,pants:0x20202a,band:0x6f7684,mask:0x1a1a22},
    ldr:{skin:0xe6bb92,hair:0x7a1a1a,top:0x5a1c1c,belt:0x14141a,pants:0x2b2b38,band:0xb8bcc6,mask:0x2a1010,cape:0x3a0f0f}}[k];
  return GEO[k]=humanGeo(o);
}
function label(txt,color){
  var c=document.createElement('canvas');c.width=256;c.height=64;var g=c.getContext('2d');
  g.font='bold 30px system-ui,Arial';g.textAlign='center';g.textBaseline='middle';
  var w=Math.min(250,g.measureText(txt).width+30);g.fillStyle='rgba(12,14,22,.78)';
  g.beginPath();var x=128-w/2;g.moveTo(x+14,10);g.lineTo(x+w-14,10);g.quadraticCurveTo(x+w,10,x+w,24);g.lineTo(x+w,40);g.quadraticCurveTo(x+w,54,x+w-14,54);g.lineTo(x+14,54);g.quadraticCurveTo(x,54,x,40);g.lineTo(x,24);g.quadraticCurveTo(x,10,x+14,10);g.fill();
  g.strokeStyle=color||'#ff9f2e';g.lineWidth=2;g.stroke();g.fillStyle='#fff';g.fillText(txt,128,34);
  var s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false}));s.scale.set(2.6,.65,1);return s;
}

/* ---------------- village ---------------- */
var COL=[],NPCS=[{k:'shop',n:'صاحب المتجر',x:-15.4,z:10,ry:Math.PI/2},{k:'hok',n:'الهوكاجي',x:0,z:-23,ry:0},{k:'trn',n:'المدرّب',x:52,z:-12,ry:Math.PI/2}];
var POSTS=[[58,-6],[64,-6],[70,-6],[58,4],[64,4],[70,4]];
var VG=null;
function addCol(b,x0,z0,x1,z1){COL.push([Math.min(x0,x1),Math.min(z0,z1),Math.max(x0,x1),Math.max(z0,z1)])}
function house(b,cx,cz,w,d,h,r,wall,roof,rh){
  b.setT(cx,cz,r);
  b.box(-w/2,0,-d/2,w/2,h,d/2,wall);
  b.box(-w/2-.05,0,-d/2-.05,w/2+.05,.5,d/2+.05,0x8a8478);
  b.box(-w/2-.05,h-.35,-d/2-.05,w/2+.05,h,d/2+.05,0xb08a5c);
  b.gable(w,d,h,rh||2.6,.7,roof);
  b.box(-.7,0,d/2,.7,2.2,d/2+.1,0x4a2f1b);b.box(-.85,0,d/2+.02,-.7,2.3,d/2+.12,0x2a1a0e);b.box(.7,0,d/2+.02,.85,2.3,d/2+.12,0x2a1a0e);b.box(-.85,2.2,d/2+.02,.85,2.35,d/2+.12,0x2a1a0e);
  var wx=w/2-1.6;[-wx,wx].forEach(function(u){b.box(u-.6,1.4,d/2,u+.6,2.6,d/2+.08,0x7fc2e6);b.box(u-.7,1.3,d/2+.02,u+.7,1.4,d/2+.12,0x3a2a1c);b.box(u-.7,2.6,d/2+.02,u+.7,2.7,d/2+.12,0x3a2a1c);b.box(u-.04,1.4,d/2+.1,u+.04,2.6,d/2+.13,0x3a2a1c)});
  b.box(-w/2-.05,h+.2,d/2-.05,w/2+.05,h+.45,d/2+.1,0xf1ede0);
  b.clr();
  var a=(r%2===0)?[cx-w/2,cz-d/2,cx+w/2,cz+d/2]:[cx-d/2,cz-w/2,cx+d/2,cz+w/2];addCol(b,a[0],a[1],a[2],a[3]);
}
function tree(b,x,z,s){
  var j=s||1;b.box(x-.6,0,z-.6,x+.6,4.2*j,z+.6,0x6a4528);
  b.box(x-3*j,4*j,z-3*j,x+3*j,6*j,z+3*j,0x3f8f3a);b.box(x-2.2*j,6*j,z-2.2*j,x+2.2*j,7.6*j,z+2.2*j,0x4aa044);b.box(x-1.2*j,7.6*j,z-1.2*j,x+1.2*j,8.6*j,z+1.2*j,0x57b04e);
}
function lantern(b,x,z){b.box(x-.12,0,z-.12,x+.12,2.4,z+.12,0x3a2a1c);b.box(x-.35,2.4,z-.35,x+.35,3.2,z+.35,0xd8452c);b.box(x-.38,3.2,z-.38,x+.38,3.4,z+.38,0x2a1a0e);b.box(x-.38,2.35,z-.38,x+.38,2.4,z+.38,0x2a1a0e)}
function buildVillage(){
  var b=GB(),R=rnd(7);COL.length=0;
  // ground slab, paths, plaza
  b.box(-HW,-14,-HD,HW,.03,HD,0x6aa84a);
  for(var i=0;i<46;i++){var px=(R()*2-1)*(HW-6),pz=(R()*2-1)*(HD-6),s=3+R()*7;b.box(px-s,.03,pz-s*.7,px+s,.035+R()*.01,pz+s*.7,R()<.5?0x74b552:0x5f9a41)}
  b.box(-4,.03,-HD,4,.06,HD,0xcdb88a);b.box(-HW,.03,-4,HW,.06,4,0xcdb88a);
  b.box(-4.4,.03,-HD,-4,.07,HD,0xa6906a);b.box(4,.03,-HD,4.4,.07,HD,0xa6906a);
  b.box(-7,.06,-7,7,.09,7,0xbdb5a6);b.box(-6,.09,-6,6,.1,6,0xcfc8b9);b.box(-1.2,.1,-1.2,1.2,.13,1.2,0x9a9486);
  b.box(36,.03,-18,92-4,.05,20,0xb58f5b);
  // flowers
  var fc=[0xff8fb3,0xffe066,0xffffff,0xff6b6b];for(i=0;i<70;i++){var fx=(R()*2-1)*(HW-8),fz=(R()*2-1)*(HD-8);if(Math.abs(fx)<8||Math.abs(fz)<8)continue;if(fx>34&&fz>-20&&fz<22)continue;b.box(fx,.03,fz,fx+.35,.45,fz+.35,fc[i%4])}
  // houses along the avenue (front faces the avenue)
  var HC=[[0xe8d9b0,0xc4532a],[0xf2ecd8,0x2f6f73],[0xd9b98a,0x6b3b24],[0xefe3c2,0xd9672a],[0xe3cfa6,0x3f5f8a]];
  var rows=[-22,-9,24],c=0;
  rows.forEach(function(z){var p=HC[c++%5];house(b,-17,z,8,7+R()*1.5,4.6+R()*1.2,3,p[0],p[1]);p=HC[c++%5];house(b,17,z+(R()*2-1),8,7+R()*1.5,4.6+R()*1.2,1,p[0],p[1])});
  [-26,-8,10,26].forEach(function(z){var p=HC[c++%5];house(b,-34,z,9,8,5.4,3,p[0],p[1],3);p=HC[c++%5];house(b,34,z,9,8,5.4,1,p[0],p[1],3)});
  house(b,17,10,8,7,4.8,1,0xe8d9b0,0xc4532a);
  // ramen shop (Ichiraku) on the left side of the plaza street
  b.setT(-17,10,3);b.box(-4,0,-3,4,3.6,.5,0xd9b98a);b.box(-4.2,3.4,-3.2,4.2,3.8,.7,0x6b3b24);b.gable(8,6,3.8,1.8,.6,0xb23a2a);
  b.box(-3.2,0,2.6,3.2,1.1,3.8,0x7a5230);b.box(-3.3,1.1,2.5,3.3,1.25,3.9,0xe8d6b0);
  for(i=0;i<8;i++)b.box(-3.6+i*.9,2.5,3.0,-2.7+i*.9,3.1,4.6,i%2?0xffffff:0xd8302a);
  b.box(-1.8,3.2,3.5,1.8,4.3,3.9,0xf1e7c8);b.box(-1.5,3.45,3.88,1.5,4.05,3.96,0xd8302a);
  b.clr();addCol(b,-20,6,-16.5,14);addCol(b,-14.4,6.8,-13.2,13.2);
  // Hokage tower
  b.box(-8,0,-41,8,7,-27,0xb8392c);b.box(-8.4,6.2,-41.4,8.4,7.2,-26.6,0x2f6b4a);
  b.box(-6,7.2,-39,6,12,-29,0xc4443a);b.box(-6.4,11.2,-39.4,6.4,12.2,-28.6,0x2f6b4a);
  b.box(-3.5,12.2,-37,3.5,16,-31,0xd05045);b.pyr(-5.2,-39.2,5.2,-28.8,15.8,4.2,0x2f6b4a);
  b.box(-1.6,0,-27,1.6,3.4,-26.9,0x4a2f1b);b.box(-2.4,3.4,-27.4,2.4,3.9,-26.5,0x2a1a0e);
  for(i=-1;i<=1;i+=2){b.box(i*5-.8,2.4,-27,i*5+.8,4.8,-26.9,0x7fc2e6);b.box(i*3.5-.8,8.6,-29,i*3.5+.8,10.6,-28.9,0x7fc2e6)}
  b.box(-1.4,13,-31,1.4,15,-30.9,0xf1e7c8);
  addCol(b,-8,-41,8,-27);
  // gate
  [-1,1].forEach(function(s){b.box(s*7-1.5,0,41-1.5,s*7+1.5,10,41+1.5,0xb8392c);b.box(s*7-1.8,9.6,41-1.8,s*7+1.8,10,41+1.8,0x2a1a0e);addCol(b,s*7-1.5,39.5,s*7+1.5,42.5);
    b.box(s>0?8.5:-30,0,40.4,s>0?30:-8.5,4.2,41.6,0xe8dcc0);b.box(s>0?8.5:-30,4.2,40.2,s>0?30:-8.5,4.6,41.8,0x6b3b24);addCol(b,s>0?8.5:-30,40.2,s>0?30:-8.5,41.8)});
  b.box(-9.5,8.2,40.6,9.5,9.6,41.4,0xc4443a);b.box(-11,9.6,39.5,11,10.2,42.5,0x2f6b4a);b.gable(20,3,10.2,1.8,1,0x2f6b4a);
  b.box(-3,8.5,41.4,3,9.4,41.5,0xf1e7c8);b.box(-.8,8.7,41.45,.8,9.2,41.55,0xd8302a);
  // side fences of the village
  for(i=-HW+4;i<HW;i+=6){b.box(i-.2,0,-HD+1.8,i+.2,1.6,-HD+2.2,0x6b4a2c);b.box(i-.2,0,HD-2.2,i+.2,1.6,HD-1.8,0x6b4a2c)}
  b.box(-HW,1,-HD+1.9,HW,1.3,-HD+2.1,0x7a5636);b.box(-HW,1,HD-2.1,HW,1.3,HD-1.9,0x7a5636);
  // lanterns and trees
  for(i=-30;i<=34;i+=8){lantern(b,-4.8,i);lantern(b,4.8,i)}
  [[-52,-16],[-52,10],[-60,30],[-48,-40],[48,-42],[54,34],[64,-46],[-62,-34],[-70,2],[78,-40],[80,40],[-40,48],[40,50],[30,-45],[-30,-47]].forEach(function(t,j){tree(b,t[0],t[1],.9+(j%3)*.15);addCol(b,t[0]-.7,t[1]-.7,t[0]+.7,t[1]+.7)});
  // training ground
  for(i=36;i<=88;i+=4){b.box(i-.2,0,-18.2,i+.2,1.5,-17.8,0x6b4a2c);b.box(i-.2,0,19.8,i+.2,1.5,20.2,0x6b4a2c)}
  for(i=-18;i<=20;i+=4){b.box(35.8,0,i-.2,36.2,1.5,i+.2,0x6b4a2c)}
  b.box(36,1,-18.1,88,1.3,-17.9,0x7a5636);b.box(36,1,19.9,88,1.3,20.1,0x7a5636);b.box(35.9,1,-18,36.1,1.3,20,0x7a5636);
  b.box(46,0,-14,50,1.4,-12.6,0x8a6a44);b.box(46,.2,-17,47,2.2,-15.6,0x7a5636);
  b.box(78,0,12,84,.9,14,0x8a6a44);b.box(78,.9,12.8,79,2.6,13.2,0x7a5636);b.box(83,.9,12.8,84,2.6,13.2,0x7a5636);b.box(78,2.6,12.6,84,3.1,13.4,0xd8302a);
  b.box(46.4,.2,-17.4,48,.3,-15.6,0xd8302a);
  addCol(b,46,-14,50,-12.6);addCol(b,78,12,84,14);
  // hokage mountain
  b.box(-92,0,-HD+3,92,12,-52,0x7c7268,.95);b.box(-70,12,-HD+3,70,22,-54,0x857b70);
  b.box(-62,0,-72,62,40,-HD+3,0x8b8176);
  b.box(-56,22,-62,56,34,-55,0x948a7e);
  var hh=[[-26,0x2b241e],[-13,0xdad8d2],[0,0x3a2c20],[13,0xe6c24a],[26,0x6a3a24]];
  hh.forEach(function(h,j){var x=h[0];
    b.box(x-5.5,12,-57,x+5.5,21.2,-52.2,0x8f8579);
    b.box(x-5,21,-57,x+5,32.5,-51.5,0xd6b48f);
    b.box(x-5.4,30,-57.4,x+5.4,33.6,-51.1,h[1]);
    if(j===1||j===2||j===4)b.box(x-5.4,25,-57.4,x-4.6,32,-51.1,h[1]);
    b.box(x-4.2,28.6,-51.7,x-.8,29.4,-51.4,0x3a2c20);b.box(x+.8,28.6,-51.7,x+4.2,29.4,-51.4,0x3a2c20);
    b.box(x-3.6,26.6,-51.6,x-1.4,27.8,-51.3,0xffffff);b.box(x+1.4,26.6,-51.6,x+3.6,27.8,-51.3,0xffffff);
    b.box(x-2.8,26.8,-51.55,x-2,27.6,-51.25,0x2a1a0e);b.box(x+2,26.8,-51.55,x+2.8,27.6,-51.25,0x2a1a0e);
    b.box(x-.8,24,-51.9,x+.8,27,-51.2,0xc59e78);b.box(x-2.4,22.2,-51.5,x+2.4,22.9,-51.2,0x8a4a3a);
    b.box(x-1.2,21,-51.5,x+1.2,21.8,-51.2,0xe8c9a4);
  });
  for(i=0;i<9;i++){var tx=-80+i*20+R()*6;b.box(tx-1.2,22,-62,tx+1.2,24,-59,0x3f8f3a);b.box(tx-2.4,12,-52.5,tx+2.4,13.5,-51,0x4f9a45)}
  addCol(b,-92,-60,92,-50);
  VG=b.geo();return VG;
}
function groundAtV(lx,lz){return 0}
function collideVillage(px,pz,pl_){
  var r=.38;
  for(var i=0;i<COL.length;i++){var c=COL[i];
    var x0=VX+c[0]-r,z0=VZ+c[1]-r,x1=VX+c[2]+r,z1=VZ+c[3]+r;
    if(px>x0&&px<x1&&pz>z0&&pz<z1){var dl=px-x0,dr=x1-px,dt=pz-z0,db=z1-pz,m=Math.min(dl,dr,dt,db);
      if(m===dl)px=x0;else if(m===dr)px=x1;else if(m===dt)pz=z0;else pz=z1}
  }
  pl_.x=px;pl_.z=pz;
}

/* ---------------- scene integration ---------------- */
var worldMesh=null,menuMesh=null,postsMesh=null,postTint=[],postCd=[];
function ensureVillage(){if(!VG)buildVillage()}
function calcLv(){try{Lv=height(VX,VZ)+1}catch(e){Lv=27}}
function setWorldVis(v){if(!worldMesh)return;worldMesh.visible=v;if(postsMesh)postsMesh.visible=v;NPCS.forEach(function(n){if(n.m){n.m.visible=v;n.s.visible=v}})}
function ensureWorld(){
  if(worldMesh)return;ensureVillage();calcLv();
  worldMesh=new THREE.Mesh(VG,vmat());worldMesh.position.set(VX,Lv,VZ);scene.add(worldMesh);
  NPCS.forEach(function(n){
    var m=new THREE.Mesh(geoNPC(n.k),vmat());m.position.set(VX+n.x,Lv,VZ+n.z);m.rotation.y=n.ry;scene.add(m);
    var s=label(n.n);s.position.set(VX+n.x,Lv+2.75,VZ+n.z);scene.add(s);n.m=m;n.s=s;
  });
  var pg=new THREE.BoxGeometry(.9,3,.9);pg.translate(0,1.5,0);
  postsMesh=new THREE.InstancedMesh(pg,new THREE.MeshBasicMaterial({color:0xffffff}),POSTS.length);
  var mt=new THREE.Matrix4(),col=new THREE.Color(0xc79a5a);
  POSTS.forEach(function(p,i){mt.makeTranslation(VX+p[0],Lv,VZ+p[1]);postsMesh.setMatrixAt(i,mt);postsMesh.setColorAt(i,col);postTint[i]=0;postCd[i]=0});
  postsMesh.instanceMatrix.needsUpdate=true;postsMesh.instanceColor.needsUpdate=true;postsMesh.frustumCulled=false;scene.add(postsMesh);
}
function menuStep(){
  var G;try{G=menuBeachGroup}catch(e){return}
  if(!G)return;
  ensureVillage();
  if(!menuMesh){menuMesh=new THREE.Mesh(VG,vmat());G.add(menuMesh)}
  if(menuMesh.parent!==G)G.add(menuMesh);
  menuMesh.position.set(MENU_SCENE.x,MENU_SCENE.y-.1,MENU_SCENE.z-24);
  var tg=G.userData&&G.userData.terrain;if(tg)tg.visible=false;
  try{if(portalInstances[0])portalInstances[0].group.position.y=-500}catch(e){}
}
function spawnVillage(){
  try{pl.x=VX+.5;pl.z=VZ+24;pl.y=Lv+.02;pl.vx=0;pl.vy=0;pl.vz=0;pl.yaw=0;pl.pitch=0;pl.g=true}catch(e){}
}
function collide(){try{collideVillage(pl.x,pl.z,pl)}catch(e){}}

/* ---------------- city erase (play world only) ---------------- */
var cityOff=false,origGen=null;
function wrapGen(){
  if(origGen||typeof gen!=='function')return;
  origGen=gen;
  gen=function(cx,cz){
    var r=origGen(cx,cz);
    if(cityOff&&cz>=-5&&cz<=4){
      var d=r.d,top=Y0,CS_=16,x,z,y;
      for(x=0;x<CS_;x++)for(z=0;z<CS_;z++){
        d[x+z*CS_+Y0*256]=1;
        for(y=Y0+1;y<H;y++)d[x+z*CS_+y*256]=0;
      }
      try{var m=ed.get(ck(cx,cz));if(m)for(var e of m){d[e[0]]=e[1];var yy=e[0]>>8;if(e[1]&&yy>top)top=yy}}catch(er){}
      r.top=top;
    }
    return r;
  };
}
function purgeBand(){
  try{
    for(var k of Array.from(chunks.keys())){var b=ckB(k);if(b>=-5&&b<=4){try{freeMesh(k)}catch(e){}chunks.delete(k)}}
    cck=-1;pcx=1e9;pcz=1e9;dirty=true;
  }catch(e){window.__ncErr='purge '+e}
}
function setCity(want){
  wrapGen();
  if(cityOff===want)return;
  cityOff=want;purgeBand();
}

var PO=[];
function portals(want){
  try{portalInstances.forEach(function(p,i){
    if(!PO[i])PO[i]={x:p.x,z:p.z};
    if(want){p.x=1e9;p.z=1e9;if(p.group)p.group.visible=false}
    else if(p.x===1e9){p.x=PO[i].x;p.z=PO[i].z;if(p.group)p.group.visible=true}
  })}catch(e){}
}

/* ---------------- main loop ---------------- */
var last=now();
function step(dt,t){
  wrapVip();checkIntent();wrapGen();
  var inMenu=false;try{inMenu=!!menuMode}catch(e){}
  if(inMenu){
    mod=false;game=false;menuStep();portals(false);
    if(typeof hudShow==='function')hudShow(false);
  }else{
    var pz=false;try{pz=!!paused}catch(e){}
    mod=inPlay&&!onlineIntent;setCity(mod);portals(mod);
    if(prevMenu){enterAt=t}
    if(mod){
      ensureWorld();var fdx=pl.x-VX,fdz=pl.z-VZ;setWorldVis(fdx*fdx+fdz*fdz<200*200);
      if(t-enterAt<4500){var dx=pl.x-VX,dz=pl.z-VZ;if(dx*dx+dz*dz>120*120)spawnVillage()}
      if(!pz)collide();
    }else if(worldMesh)setWorldVis(false);
    game=mod&&isNaruto()&&!pz;
  }
  prevMenu=inMenu;
  if(typeof gameTick==='function')gameTick(dt,t);
}
function tick(){
  requestAnimationFrame(tick);
  var t=now(),dt=Math.min(.06,(t-last)/1000);last=t;
  try{step(dt,t)}catch(e){window.__ncErr=String(e&&e.stack||e)}
}
window.__ncMod.dbg=function(){return{mod:mod,game:game,inPlay:inPlay,onlineIntent:onlineIntent,Lv:Lv,S:S,chakra:chakra,hp:hp}};
requestAnimationFrame(tick);
})();
