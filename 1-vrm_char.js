/* Anime VRM character: extra free selectable look. Blocky avatars untouched. */
(function(){
  if(window.__ecVrmChar)return;window.__ecVrmChar=1;
  var VURL='2-HairSample_Male_small.vrm';
  var GL='1-GLTFLoader.js';
  var VJ='2-three-vrm.min.js';
  var S={buf:null,libs:0,inst:0,off:false,ready:false,err:''};
  try{localStorage.removeItem('ecVrmOff')}catch(e){}
  function weakDevice(){try{var c=navigator.hardwareConcurrency||4,m=navigator.deviceMemory||4;return (c<=2)||(m<=2)}catch(e){return false}}
  function log(m){S.err=String(m);try{window.__ecVrmErr=String(m)}catch(e){}try{if(S.tries=(S.tries||0)+1,S.tries===1)setTimeout(function(){try{if(!S.ready&&window.toast)window.toast('موديل الأنمي مش راضي يحمل — رجعت للشكل العادي')}catch(e){}},9000)}catch(e){}}
  function script(src,cb){var s=document.createElement('script');s.src=src;s.async=false;s.onload=function(){cb(null)};s.onerror=function(){cb(new Error('cdn '+src))};document.head.appendChild(s)}
  function ensureLibs(cb){
    if(S.libs>=2)return cb(null);
    if(typeof THREE==='undefined')return cb(new Error('no three'));
    if(typeof THREE.GLTFLoader!=='function'){script(GL,function(e){if(e)return cb(e);ensureLibs(cb)});return}
    if(typeof THREE_VRM==='undefined'||!THREE_VRM.VRM){script(VJ,function(e){if(e)return cb(e);S.libs=2;cb(null)});return}
    S.libs=2;cb(null);
  }
  function fetchBuf(cb){
    if(S.buf)return cb(null);
    var x=new XMLHttpRequest();x.open('GET',VURL,true);x.responseType='arraybuffer';
    x.onload=function(){if(x.status>=200&&x.status<300&&x.response&&x.response.byteLength>1000){S.buf=x.response;cb(null)}else cb(new Error('http '+x.status))};
    x.onerror=function(){cb(new Error('net'))};
    try{x.send()}catch(e){cb(e)}
  }
  function prep(gltf){
    gltf.scene.traverse(function(o){
      if(!o.isMesh&&!o.isSkinnedMesh)return;
      var ms=Array.isArray(o.material)?o.material:[o.material],out=[];
      for(var i=0;i<ms.length;i++){
        var m=ms[i];if(!m)continue;
        if(m.isOutline||(m.name||'').toUpperCase().indexOf('OUTLINE')>=0)continue;
        if(m.map&&'encoding' in m.map)m.map.encoding=THREE.sRGBEncoding;
        var b=new THREE.MeshBasicMaterial({map:m.map||null,color:0xffffff,transparent:!!m.transparent,opacity:(m.opacity===undefined?1:m.opacity),alphaTest:m.alphaTest||0,side:m.side,depthWrite:m.depthWrite!==false,skinning:true});
        b.name=m.name;out.push(b);
      }
      if(!out.length){o.visible=false;return}
      o.material=Array.isArray(o.material)?out:out[0];
      o.frustumCulled=false;
    });
  }
  function bind(p){
    if(!p||!p.group||p.vrmRig||p.vrmTried)return;
    p.vrmTried=true;
    if(S.off)return;
    p.group.userData.ecVrmPending=1;
    ensureLibs(function(e){
      if(e){log(e);return}
      fetchBuf(function(e2){
        if(e2){log(e2);return}
        if(S.inst>=3)return;
        S.inst++;
        try{
          new THREE.GLTFLoader().parse(S.buf.slice(0),'',function(gltf){
            try{
              prep(gltf);
              Promise.resolve(THREE_VRM.VRM.from(gltf)).then(function(vrm){
                try{attach(p,gltf,vrm)}catch(err){log(err)}
              }).catch(function(err){log(err)});
            }catch(err){log(err)}
          },function(err){log(err)});
        }catch(err){log(err)}
      });
    });
  }
  function isChildOf(o,root){var n=o;while(n){if(n===root)return true;n=n.parent}return false}
  function attach(p,gltf,vrm){
    var g=p.group,sc=gltf.scene;
    if(!g)return;
    if(!g.parent){p.__ecPend={gltf:gltf,vrm:vrm};retryAttach(p);return}
    var box=new THREE.Box3(),tmp=new THREE.Box3(),haveB=false;
    g.traverse(function(o){
      if(!o.isMesh||!o.visible)return;
      if(o===p.label||o===p.talkRing)return;
      if(isChildOf(o,sc))return;
      tmp.setFromObject(o);if(tmp.isEmpty())return;
      if(!haveB){box.copy(tmp);haveB=true}else box.union(tmp);
    });
    var blockH=haveB?Math.max(.1,box.max.y-box.min.y):1.74;
    var vbox=new THREE.Box3().setFromObject(sc);
    var vh=Math.max(.05,vbox.max.y-vbox.min.y);
    var k=blockH/vh;
    var wrap=new THREE.Group();
    sc.position.set(0,-vbox.min.y,0);
    sc.scale.setScalar(k);
    sc.position.multiplyScalar(k);
    wrap.add(sc);
    wrap.position.y=haveB?box.min.y:0;
    g.add(wrap);
    var hide=[];
    g.traverse(function(o){if(o.isMesh&&o!==p.label&&o!==p.talkRing&&!isChildOf(o,sc))hide.push(o)});
    for(var i=0;i<hide.length;i++)hide[i].visible=false;
    var H=THREE_VRM.VRMSchema.HumanoidBoneName;
    function bn(n){try{return vrm.humanoid.getBoneNode(H[n])}catch(e){return null}}
    var rig={wrap:wrap,scene:sc,hide:hide,vrm:vrm,t:0,hipsY:null,
      lua:bn('LeftUpperArm'),rua:bn('RightUpperArm'),lla:bn('LeftLowerArm'),rla:bn('RightLowerArm'),
      lul:bn('LeftUpperLeg'),rul:bn('RightUpperLeg'),lll:bn('LeftLowerLeg'),rll:bn('RightLowerLeg'),
      hips:bn('Hips'),spine:bn('Spine'),chest:bn('Chest'),head:bn('Head')};
    if(rig.hips)rig.hipsY=rig.hips.position.y;
    p.vrmRig=rig;
    pose(rig,0,0,false,false,false);
    S.ready=true;g.userData.ecVrmOn=1;
    try{window.__ecVrmInfo={vh:Math.round(vh*100)/100,k:Math.round(k*1000)/1000,blockH:Math.round(blockH*100)/100,hidden:hide.length}}catch(e){}
    watchFps(p);
  }
  function retryAttach(p){
    var n=0;
    (function tick(){
      if(!p.__ecPend)return;
      if(p.group&&p.group.parent){var q=p.__ecPend;p.__ecPend=null;try{attach(p,q.gltf,q.vrm)}catch(e){log(e)}return}
      if(++n>60){p.__ecPend=null;fail(p);return}
      setTimeout(tick,350);
    })();
  }
  function fail(p){
    try{if(window.toast)window.toast('موديل الأنمي مش راضي يحمل — رجعت للشكل العادي')}catch(e){}
  }
  function pose(r,sw,blend,flying,falling,idle){
    if(!r)return;
    var it=performance.now()/1000;
    var down=1.14;
    if(r.lua)r.lua.rotation.z=down-(flying?.5:0)-(falling?.25:0);
    if(r.rua)r.rua.rotation.z=-down+(flying?.5:0)+(falling?.25:0);
    var armSw=sw*.55+(idle?Math.sin(it*1.4)*.03:0);
    if(r.lua)r.lua.rotation.x=-armSw+(falling?-1.35:0)+(flying?-.2:0);
    if(r.rua)r.rua.rotation.x=armSw+(falling?-1.35:0)+(flying?-.2:0);
    if(r.lla)r.lla.rotation.x=-(.14+Math.max(0,-sw)*.45);
    if(r.rla)r.rla.rotation.x=-(.14+Math.max(0,sw)*.45);
    if(r.lul)r.lul.rotation.x=sw*.85;
    if(r.rul)r.rul.rotation.x=-sw*.85;
    if(r.lll)r.lll.rotation.x=-Math.max(0,sw)*.8-(falling?.45:0);
    if(r.rll)r.rll.rotation.x=-Math.max(0,-sw)*.8-(falling?.45:0);
    if(r.hips&&r.hipsY!=null)r.hips.position.y=r.hipsY+Math.abs(Math.sin(r.t))* .012*blend;
    if(r.spine)r.spine.rotation.x=(flying?-.12:falling?.08:0);
  }
  function drive(p,dt,vx,vz,moving,flying,falling){
    var r=p.vrmRig;if(!r)return;
    var speed=Math.hypot(vx||0,vz||0);
    if(moving)r.t+=dt*Math.min(10,5.4+speed*1.3);
    var phase=Math.sin(r.t),stride=Math.min(1.2,speed/4.2);
    var bl=(p.walkBlend==null?1:p.walkBlend);
    pose(r,phase*(.4+.12*stride)*bl,bl,flying,falling,!moving&&!falling);
  }
  function watchFps(p){
    var r=p.vrmRig;if(!r)return;
    var n=0,t0=performance.now();
    function tick(){
      if(!p.vrmRig||p.vrmRig!==r)return;
      n++;
      var el=performance.now()-t0;
      if(el<2600){requestAnimationFrame(tick);return}
      var fps=n/(el/1000);
      try{window.__ecVrmFps=Math.round(fps)}catch(e){}
      
    }
    requestAnimationFrame(tick);
  }
  function detach(p,save){
    var r=p.vrmRig;if(!r)return;
    try{if(r.wrap&&r.wrap.parent)r.wrap.parent.remove(r.wrap)}catch(e){}
    for(var i=0;i<r.hide.length;i++){try{r.hide[i].visible=true}catch(e){}}
    p.vrmRig=null;if(p.group)p.group.userData.ecVrmOn=0;
    if(save){S.off=true;try{localStorage.setItem('ecVrmOff','1')}catch(e){}}
  }
  try{
    var _oma=onlineMakeAvatar;
    onlineMakeAvatar=function(id,data){
      var p=_oma.apply(this,arguments);
      try{
        var lk=CHARACTER_LOOKS[Number(data&&data.avatar)];
        if(p&&lk&&lk.vrm)bind(p);
      }catch(e){log(e)}
      return p;
    };
  }catch(e){log(e)}
  try{
    var _aw=animateAvatarWalk;
    animateAvatarWalk=function(p,dt,vx,vz,yaw,moving,flying,falling){
      var r=_aw.apply(this,arguments);
      try{if(p&&p.vrmRig)drive(p,dt,vx,vz,moving,flying,falling)}catch(e){}
      return r;
    };
  }catch(e){log(e)}
  window.__ecVrmDbg=function(){return {err:S.err,off:S.off,ready:S.ready,inst:S.inst,fps:window.__ecVrmFps||0,info:window.__ecVrmInfo||null}};
})();
