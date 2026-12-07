(function(){
// The numbers you can change in the Studio come from game.json (window.GAME, with the phone's changes applied by engine/boot.js).
// Each has its old value here too, so the game plays the same if a number is missing.
const CFG=window.GAME||{};
const cfg=(path,def)=>{let o=CFG;for(const k of path.split('.')){if(o==null||typeof o!=='object'||!(k in o))return def;o=o[k];}return typeof o==='number'&&isFinite(o)?o:def;};
// features: add-ons in features/ that hook into the game (engine/features.js). With none on, nothing here changes how it plays.
const FX=window.FEATURES||{emit(){},on(){}};
// multipliers a feature can change (1 = normal)
const MOD={speed:1,jump:1,gravity:1,time:1,demon:1,knock:1,hp:1,windup:1,resHold:1,resStep:1,resAim:0,turn:0,passCone:2,passSpeed:1,autoCatch:0}; // passCone: a standing throw goes to a teammate within this (cosine of the angle; 2 is off); passSpeed: those passes fly this much faster; autoCatch: you catch without pressing // hp: the demon's health times this; turn: your controls turned this far (radians), to follow a turned camera // demon: the demon's full size; knock 0: nobody gets knocked down
let bossHook=null; // a feature's own boss in place of the centipede: {update(dt), spawn(), parts() (spheres {x, y, z, r, weak}, the weak spot first), mouth(out)}; null is the centipede
const WZ=(k,d)=>cfg('wizard.'+k,d), MV=(k,d)=>cfg('moves.'+k,d), TH=(k,d)=>cfg('throw.'+k,d), DM=(k,d)=>cfg('demon.'+k,d);
const canvas=document.getElementById('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:false});
renderer.setClearColor(0x000000,1);
const scene=new THREE.Scene();
// near/far hug the actual scene (the camera always sits ~50+ units away), which keeps depth precise on phone GPUs
const camera=new THREE.PerspectiveCamera(cfg('camera.fov',28),1,12,260);

const pxSteps=[0,1,2,3,4,6]; let pxIdx=(w=>pxSteps.reduce((b,x,i)=>Math.abs(x-w)<Math.abs(pxSteps[b]-w)?i:b,0))(cfg('world.pixel',2)); let PX=pxSteps[pxIdx]; // world.pixel: the starting pixel size, 0 for off (the PIXEL button cycles it)
const pxBtn=document.getElementById('pxBtn');const pxLabel=()=>PX?'PIXEL '+PX+'×':'PIXEL OFF';pxBtn.textContent=pxLabel();
// two-pass look: the world is drawn small and blown up with chunky pixels,
// then the solid is drawn on top at full screen resolution
renderer.autoClear=false;
let lowRT=new THREE.WebGLRenderTarget(1,1,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
const blitScene=new THREE.Scene(), blitCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
const blitMat=new THREE.MeshBasicMaterial({map:lowRT.texture,depthTest:false,depthWrite:false});blitScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),blitMat));
const depthMat=new THREE.MeshBasicMaterial({colorWrite:false,side:THREE.DoubleSide});
// the solid gets its own finer pixel grid, layered over the world
let orbRT=new THREE.WebGLRenderTarget(1,1,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
const orbBlit=new THREE.Scene();
const orbBlitMat=new THREE.MeshBasicMaterial({map:orbRT.texture,depthTest:false,depthWrite:false,transparent:true,
  blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor});orbBlit.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),orbBlitMat));
// pixel off: the world and the solid are drawn with smoothed (anti-aliased) edges instead, made the first time it's needed
const pixRT={low:lowRT,orb:orbRT};let smoothRT=null;
function smoothTargets(){
  if(smoothRT)return smoothRT;
  const MS=renderer.capabilities.isWebGL2&&THREE.WebGLMultisampleRenderTarget;
  const make=()=>{const o={minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter};if(!MS)return new THREE.WebGLRenderTarget(1,1,o);const t=new THREE.WebGLMultisampleRenderTarget(1,1,o);t.samples=4;return t;};
  return smoothRT={low:make(),orb:make()};
}
let resScale=1, hudOff=false;   // hudOff: the badge is hidden, so it isn't drawn
function resize(){
  const w=innerWidth,h=innerHeight;
  // pixel off: everything at the screen's own sharpness, smoothed instead of blocky
  const pr=(PX?Math.min(devicePixelRatio||1,1.5):cfg('world.sharp',0)?(devicePixelRatio||1):Math.min(devicePixelRatio||1,2))*resScale;   // world.sharp: every screen pixel when off; resScale: a feature can draw fewer pixels
  renderer.setPixelRatio(pr);
  renderer.setSize(w,h,false);
  canvas.style.imageRendering=PX?'':'auto';
  const T2=PX?pixRT:smoothTargets();
  if(lowRT!==T2.low){lowRT=T2.low;orbRT=T2.orb;blitMat.map=lowRT.texture;orbBlitMat.map=orbRT.texture;blitMat.needsUpdate=orbBlitMat.needsUpdate=true;}
  const WPX=PX||1/pr;
  lowRT.setSize(Math.max(1,Math.round(w/WPX)),Math.max(1,Math.round(h/WPX)));
  const OPX=PX?Math.min(PX,Math.max(1.8,PX*0.6)):1/pr;
  orbRT.setSize(Math.max(1,Math.round(w/OPX)),Math.max(1,Math.round(h/OPX)));
  if(renderer.hudRT)renderer.hudRT.setSize(Math.max(1,Math.round(HUD_PX/OPX)),Math.max(1,Math.round(HUD_PX/OPX)));
  camera.aspect=w/h;camera.updateProjectionMatrix();
}
pxBtn.addEventListener('click',()=>{pxIdx=(pxIdx+1)%pxSteps.length;PX=pxSteps[pxIdx];pxBtn.textContent=pxLabel();resize();});
addEventListener('resize',resize);resize();

// ---- toon shading with 3 hard bands
const grad=new THREE.DataTexture(new Uint8Array([30,105,255]),3,1,THREE.LuminanceFormat);
grad.minFilter=grad.magFilter=THREE.NearestFilter;grad.needsUpdate=true;
const toon=(c,extra)=>new THREE.MeshToonMaterial(Object.assign({color:c,gradientMap:grad},extra||{}));

scene.add(new THREE.AmbientLight(0x3a3f78,0.45));
const key=new THREE.DirectionalLight(0xffffff,0.95);key.position.set(3,7,5);scene.add(key);
const rim=new THREE.DirectionalLight(0x8a7bff,0.9);rim.position.set(-4,2,-6);scene.add(rim);

// ---- shared helpers
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const tmp=new THREE.Vector3(), rv=new THREE.Vector3(), rv2=new THREE.Vector3();
const UP=new THREE.Vector3(0,1,0);
function randDir(v){do{v.set(Math.random()*2-1,Math.random()*2-1,Math.random()*2-1);}while(v.lengthSq()>1||v.lengthSq()<0.01);return v.normalize();}
function spring(s,t,k,d,dt){s.v.x+=((t.x-s.p.x)*k-s.v.x*d)*dt;s.v.y+=((t.y-s.p.y)*k-s.v.y*d)*dt;s.v.z+=((t.z-s.p.z)*k-s.v.z*d)*dt;s.p.addScaledVector(s.v,dt);}
const hdist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
let time=0, shake=0;

const gc=document.createElement('canvas');gc.width=gc.height=64;
{const gx=gc.getContext('2d');const rg=gx.createRadialGradient(32,32,0,32,32,32);
 rg.addColorStop(0,'rgba(255,255,255,1)');rg.addColorStop(1,'rgba(255,255,255,0)');gx.fillStyle=rg;gx.fillRect(0,0,64,64);}
const glowTex=new THREE.CanvasTexture(gc);
const glowDisc=(color,size,op)=>{const d=new THREE.Mesh(new THREE.PlaneGeometry(size,size),new THREE.MeshBasicMaterial({map:glowTex,color,transparent:true,opacity:op,depthWrite:false,blending:THREE.AdditiveBlending}));d.rotation.x=-Math.PI/2;scene.add(d);return d;};

// dust puffs
const puffGeo=new THREE.IcosahedronGeometry(0.11,0), puffs=[];
for(let i=0;i<60;i++){const p=new THREE.Mesh(puffGeo,toon(0xc3c7f0));p.visible=false;scene.add(p);puffs.push({m:p,age:0,life:0,s:1,v:new THREE.Vector3()});}
let puffNext=0;
function spawnPuffs(n,spd,at,size){
  for(let i=0;i<n;i++){
    const p=puffs[puffNext];puffNext=(puffNext+1)%puffs.length;
    const a=(i/n)*Math.PI*2+Math.random()*0.5, r=0.25+Math.random()*0.1;
    p.m.position.set(at.x+Math.cos(a)*r,at.y+0.06,at.z+Math.sin(a)*r);
    p.v.set(Math.cos(a)*spd*(0.7+Math.random()*0.6),0.4+Math.random()*0.6,Math.sin(a)*spd*(0.7+Math.random()*0.6));
    p.age=0;p.life=0.35+Math.random()*0.2;p.s=(0.7+Math.random()*0.7)*(size||1);p.m.visible=true;
    p.m.rotation.set(Math.random()*3,Math.random()*3,0);
  }
}
// sparks
const sparkGeo=new THREE.OctahedronGeometry(0.05,0), sparks=[];
for(let i=0;i<520;i++){const s=new THREE.Mesh(sparkGeo,new THREE.MeshBasicMaterial({color:0x6ff2e0,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));s.visible=false;scene.add(s);sparks.push({m:s,age:0,life:0,s:1,v:new THREE.Vector3(),drag:0});}
let sparkNext=0;
function spark(at,v,life,size,color,drag,grav){const p=sparks[sparkNext];sparkNext=(sparkNext+1)%sparks.length;
  p.m.position.copy(at);p.v.copy(v);p.age=0;p.life=life;p.s=size;p.drag=drag||0;p.g=grav||0;p.m.material.color.set(color);p.m.visible=true;p.m.rotation.set(Math.random()*3,Math.random()*3,0);}
function sparkBurst(at,n,speed,size,drag,col){for(let i=0;i<n;i++){randDir(rv).multiplyScalar(speed*(0.5+Math.random()));spark(at,rv,0.2+Math.random()*0.2,size*(0.6+Math.random()*0.6),i%2?0xf4fffd:(col||cur.col),drag||4);}}

// ---- wizard factory
const prof=[[0.0,0.72],[0.2,0.7],[0.27,0.62],[0.35,0.48],[0.42,0.3],[0.46,0.14],[0.48,0.04],[0.46,0.0]];
const HR=0.36, CROUCH=WZ('jumpSquat',0.09);
function makeWizard(robeHex,hemHex,glowHex){
  const W={};
  W.root=new THREE.Group();scene.add(W.root);
  W.body=new THREE.Group();W.root.add(W.body);
  const robeCol=new THREE.Color(robeHex), hemCol=new THREE.Color(hemHex);
  W.robeGeo=new THREE.LatheGeometry(prof.map(p=>new THREE.Vector2(p[0],p[1])),28);
  W.robeBase=Float32Array.from(W.robeGeo.attributes.position.array);
  const nV=W.robeBase.length/3, cols=new Float32Array(nV*3);
  const black=new THREE.Color(0x000000);
  for(let i=0;i<nV;i++){const yy=W.robeBase[i*3+1];const c=yy<0.005?black:yy<0.05?hemCol:robeCol;cols[i*3]=c.r;cols[i*3+1]=c.g;cols[i*3+2]=c.b;}
  W.robeGeo.setAttribute('color',new THREE.BufferAttribute(cols,3));
  // (the lathe's faces point inward, so the outside of the robe is its back side)
  W.body.add(new THREE.Mesh(W.robeGeo,toon(0xffffff,{vertexColors:true,side:THREE.BackSide})));
  W.body.add(new THREE.Mesh(W.robeGeo,new THREE.MeshBasicMaterial({color:0x000000,side:THREE.FrontSide})));
  { const cap=new THREE.Mesh(new THREE.CircleGeometry(0.47,28),new THREE.MeshBasicMaterial({color:0x000000,side:THREE.DoubleSide}));
    cap.rotation.x=Math.PI/2;cap.position.y=0.006;W.body.add(cap); }

  const neck=new THREE.Group();neck.position.y=0.62;W.body.add(neck);W.neck=neck;
  const hoodG=new THREE.Group();hoodG.position.y=0.28;hoodG.scale.set(1.0,1.1,1.02);neck.add(hoodG);
  const hoodGeo=new THREE.SphereGeometry(HR,40,28,0,Math.PI*2,0,Math.PI);
  { const pa=hoodGeo.attributes.position, idx=hoodGeo.index.array, keep=[];
    const fd=new THREE.Vector3(0,0.1,1).normalize(), c=new THREE.Vector3(), t=new THREE.Vector3();
    for(let i=0;i<idx.length;i+=3){
      c.set(0,0,0);for(let j=0;j<3;j++)c.add(t.fromBufferAttribute(pa,idx[i+j]));
      if(c.normalize().dot(fd)<Math.cos(0.78))keep.push(idx[i],idx[i+1],idx[i+2]);
    }
    hoodGeo.setIndex(keep);}
  W.hoodGeo=hoodGeo;W.hoodBase=Float32Array.from(hoodGeo.attributes.position.array);
  { const lip=new THREE.Mesh(new THREE.TorusGeometry(HR*Math.sin(0.78),0.042,10,48),toon(robeHex));
    const fdir=new THREE.Vector3(0,0.1,1).normalize();
    lip.position.copy(fdir).multiplyScalar(HR*Math.cos(0.78)-0.005);
    lip.rotation.x=-Math.atan2(fdir.y,fdir.z);hoodG.add(lip);}
  hoodG.add(new THREE.Mesh(hoodGeo,toon(robeHex)));
  hoodG.add(new THREE.Mesh(hoodGeo,new THREE.MeshBasicMaterial({color:0x04050a,side:THREE.BackSide})));
  const face=new THREE.Mesh(new THREE.SphereGeometry(0.3,24,16),new THREE.MeshBasicMaterial({color:0x000000}));
  face.position.set(0,-0.03,0.03);hoodG.add(face);
  W.disc=glowDisc(glowHex,1.5,0.32);

  W.pos=new THREE.Vector3();W.vel=new THREE.Vector3();
  W.y=0;W.vy=0;W.grounded=true;W.yaw=0;W.phase=0;W.landSquash=0;W.crouchT=0;W.crouchAmt=0;
  W.airJumps=1;W.faceLock=0;W.jumpQ=false;W.jumpHeld=false;W.faceTarget=null;
  W.charging=false;W.charge=0;W.catchFlash=0;W.catchHold=0;W.diveT=0;W.diveCD=0;W.diveSpd=0;W.diveDir=new THREE.Vector3();W.reachAcc=0;W.downT=0;W.tilt=0;W.tiltV=0;W.spinV=0;W.head=0;W.headV=0;W.roll=0;W.rollV=0;W.rollSide=1;W.crouchK=0;W.lean=0;W.leanV=0;W.lungeT=0;W.lungeSpd=0;W.lungeDir=new THREE.Vector3();W.lungeCD=0;
  W.robeS={p:new THREE.Vector3(),v:new THREE.Vector3()};W.hatS={p:new THREE.Vector3(),v:new THREE.Vector3()};
  return W;
}

function updateWizard(W,dt,inp){
  const down=W.downT>0;
  if(down){W.downT-=dt;inp={ix:0,iz:0,run:false};W.jumpQ=false;
    if(W.downT<=0){W.downT=0;W.grounded=true;W.y=0;W.jumpQ=true;W.landSquash=0.4;}}
  // movement
  let ix=inp.ix,iz=inp.iz;const il=Math.hypot(ix,iz);if(il>1){ix/=il;iz/=il;}
  const maxSpd=(inp.run?WZ('run',8.5):WZ('walk',5.2))*MOD.speed*(W.stSpeed||1)*(W.charging?WZ('chargeSlow',0.45)*(W.aimMove!=null?W.aimMove:1):1)*(W.crouchK>0.5?WZ('crouchSlow',0.45):1)*(W.slowT>0?0.5:1), a=1-Math.exp(-(down?(W.grounded?(DOWN_TIME-W.downT<1?1.6:14):0.3):(W.grounded?WZ('groundGrip',12):WZ('airGrip',7)))*dt);
  W.lungeCD=Math.max(0,W.lungeCD-dt);W.diveCD=Math.max(0,W.diveCD-dt);
  const diving=W.diveT>0;
  if(diving){
    W.diveT-=dt;W.vel.x=W.diveDir.x*W.diveSpd;W.vel.z=W.diveDir.z*W.diveSpd;W.jumpQ=false;
    if(W.diveT<=0){W.diveT=0;rv.set(W.pos.x,0,W.pos.z);spawnPuffs(5,1.4,rv,0.7);}
  }
  else if(W.lungeT>0){W.lungeT-=dt;W.vel.x=W.lungeDir.x*W.lungeSpd;W.vel.z=W.lungeDir.z*W.lungeSpd;W.lungeSpd*=Math.exp(-5*dt);}
  else{W.vel.x+=(ix*maxSpd-W.vel.x)*a;W.vel.z+=(iz*maxSpd-W.vel.z)*a;}
  W.pos.addScaledVector(W.vel,dt);
  const speed=Math.hypot(W.vel.x,W.vel.z), m=Math.min(speed/5.2,1);
  W.faceLock=Math.max(0,W.faceLock-dt);
  let ty=null,turn=16;
  if(speed>0.15&&W.faceLock<=0&&il>0.1)ty=Math.atan2(W.vel.x,W.vel.z);
  else if(W.faceTarget&&W.faceLock<=0){ty=Math.atan2(W.faceTarget.x-W.pos.x,W.faceTarget.z-W.pos.z);turn=8;}
  if(W.charging&&aimHook&&!down){const y=aimHook(W,ix,iz,il,dt);if(y!=null){ty=null;W.yaw=y;}} // a feature's own aiming while winding up
  if(down){ty=null;W.yaw+=W.spinV*dt;W.spinV*=Math.exp(-(W.grounded?4:0.5)*dt);}
  if(ty!==null){let d=ty-W.yaw;d=Math.atan2(Math.sin(d),Math.cos(d));W.yaw+=d*(1-Math.exp(-turn*dt));}
  if(!down)W.phase+=dt*Math.min(speed,6)*2.9;

  // jumping
  if(W.jumpQ){W.jumpQ=false;
    if(W.grounded){if(W.crouchT<=0)W.crouchT=CROUCH;}
    else if(W.airJumps>0){W.airJumps--;W.vy=(DUEL?WZ('duelDoubleJump',12.6):WZ('doubleJump',10.4))*MOD.jump*(W.stJump||1);W.hatS.v.y-=1.2;W.robeS.v.y-=2.2;rv.set(W.pos.x,Math.max(0,W.y-0.1),W.pos.z);spawnPuffs(9,2.6,rv);FX.emit('jump',W,true);}
  }
  W.crouchAmt=0;
  if(W.crouchT>0){
    W.crouchT-=dt;W.crouchAmt=Math.sin(Math.min(1,1-W.crouchT/CROUCH)*Math.PI*0.5);
    if(W.crouchT<=0){W.crouchT=0;W.crouchAmt=0;W.vy=(DUEL?WZ('duelJump',14.4):WZ('jump',11.8))*MOD.jump*(W.stJump||1);W.grounded=false;W.airJumps=1;W.hatS.v.y-=0.9;W.robeS.v.y-=1.5;spawnPuffs(7,1.6,W.pos);FX.emit('jump',W,false);}
  }
  if(!W.grounded){W.vy-=(down?30:diving?30:(WZ('gravity',38)+(W.vy>0&&!W.jumpHeld?WZ('shortHop',50):0)+(W.vy<0?WZ('fallExtra',16):0))*MOD.gravity)*dt;W.y+=W.vy*dt;
    if(W.y<=0){W.y=0;W.airJumps=1;W.landT=time;FX.emit('land',W);W.hatS.v.y-=1.4;W.robeS.v.y-=1.6;spawnPuffs(10,2.4,W.pos);
      if(down&&W.vy<-3){W.vy=-W.vy*0.35;W.tiltV+=3;}else{W.landSquash=diving?0:Math.min(1,-W.vy/14);W.vy=0;W.grounded=true;}}}
  // tipping over: a springy fall onto his back, a bounce, then popping back upright
  const tiltGoal=down&&W.downT>0.35?1.5:0;
  W.tiltV+=((tiltGoal-W.tilt)*(down?45:90)-W.tiltV*(down?3:11))*dt;W.tilt+=W.tiltV*dt;
  if(W.tilt>1.62){
    if(W.tiltV>1.5){ // back hits the floor: squash, flop, dust
      W.headV+=5+W.tiltV*0.5;W.rollV+=(Math.random()-.5)*7;W.robeS.v.z-=0.8;
      rv.set(W.pos.x-Math.sin(W.yaw)*0.6,0,W.pos.z-Math.cos(W.yaw)*0.6);spawnPuffs(8,1.8,rv,1.1);
    }
    W.tilt=1.62;W.tiltV=-Math.abs(W.tiltV)*0.5;W.hatS.v.y-=0.6;W.robeS.v.y-=0.4;
  }
  if(W.tilt<-0.15){W.tilt=-0.15;W.tiltV=0;}
  // the head lags behind the body and flops; the body rolls a little onto one side
  const headGoal=(down?0.4:0)-W.tiltV*0.05+W.lean*0.3-(W.diveT>0?0.7:0);
  W.headV+=((headGoal-W.head)*(down?32:50)-W.headV*(down?2.6:6))*dt;W.head+=W.headV*dt;
  if(W.head>0.85){W.head=0.85;W.headV*=-0.4;}if(W.head<-0.7){W.head=-0.7;W.headV*=-0.4;}
  const rollGoal=down&&W.downT>0.35?W.rollSide*0.55:0;
  W.rollV+=((rollGoal-W.roll)*(down?22:30)-W.rollV*(down?2.6:4.5))*dt;W.roll+=W.rollV*dt;
  // lunging forward
  W.leanV+=(((W.lungeT>0?0.6:0)-W.lean)*70-W.leanV*9)*dt;W.lean+=W.leanV*dt;
  W.neck.rotation.x=-W.head;W.neck.rotation.z=W.roll*0.5;
  // crouching
  W.crouchK+=((inp.crouch&&W.grounded&&!down?1:0)-W.crouchK)*(1-Math.exp(-14*dt));
  W.landSquash*=Math.exp(-8*dt);
  W.catchHold=Math.max(0,W.catchHold-dt);

  W.root.position.set(W.pos.x,W.y,W.pos.z);W.root.rotation.y=W.yaw;
  const cy=Math.cos(W.yaw),sy=Math.sin(W.yaw);
  const lx=W.vel.x*cy-W.vel.z*sy, lz=W.vel.x*sy+W.vel.z*cy;

  // body wobble
  const step=Math.sin(W.phase), full=W.charging&&W.charge>=1;
  W.body.position.set(full?(Math.random()-.5)*0.03:0,down?0:Math.abs(step)*0.055*m,0);
  W.body.rotation.z=step*0.03*m+Math.sin(time*1.6)*0.01;
  W.body.rotation.x=-W.tilt+W.lean;W.body.rotation.z+=W.roll;
  if(diving){
    const u=1-W.diveT/DIVE_T, e=u<0.5?2*u*u:1-Math.pow(-2*u+2,2)/2, th=e*Math.PI*2;
    W.body.rotation.x+=th;W.body.position.y+=0.42-0.42*Math.cos(th);W.body.position.z+=-0.42*Math.sin(th);
  }
  const rigid=down||W.tilt>0.05||diving;
  const sq=diving?0.74:rigid?1:1-W.landSquash*0.16-W.crouchK*0.24-W.crouchAmt*0.14-(W.charging?W.charge*0.07:0)-Math.cos(W.phase*2)*0.025*m*(W.grounded?1:0)+(W.grounded?Math.sin(time*2.2)*0.015:0);
  const sxz=1/Math.sqrt(sq);W.body.scale.set(sxz,sq,sxz);

  // robe cloth
  tmp.set(clamp(-lx*0.035,-0.13,0.13),clamp(-W.vy*0.025,-0.14,0.2),clamp(-lz*0.035,-0.08,0.08));
  // gravity, seen from inside his tipped-over body, pulls the hem toward the floor
  const st=Math.sin(W.tilt), ct=Math.cos(W.tilt);
  tmp.z-=st*0.07;tmp.y+=(1-ct)*0.03;tmp.x+=Math.sin(W.roll)*0.05;
  spring(W.robeS,tmp,down?60:55,down?7:4.2,dt);
  const P=W.robeGeo.attributes.position.array, L=W.robeS.p, base=W.robeBase;
  const flareK=0.03*m+W.crouchAmt*0.1+W.landSquash*0.12;
  for(let i=0;i<P.length;i+=3){
    const ox=base[i],oy=base[i+1],oz=base[i+2];
    const t=1-oy/0.72,w=t*t,ang=Math.atan2(oz,ox),ca=Math.cos(ang),sa=Math.sin(ang);
    const flare=1+flareK*w, trail=Math.max(0,ca*L.x+sa*L.z)*0.45*w;
    P[i]=ox*flare+L.x*w;P[i+1]=oy+L.y*w+trail;P[i+2]=oz*flare+L.z*w;
  }
  W.robeGeo.attributes.position.needsUpdate=true;W.robeGeo.computeVertexNormals();

  // hood
  tmp.set(0,-0.035*Math.sin(W.phase*2)*m+Math.sin(time*2.2)*0.008,0);
  spring(W.hatS,tmp,60,6,dt);
  const C=W.hoodGeo.attributes.position.array, H=W.hatS.p.y, hb=W.hoodBase;
  for(let i=0;i<C.length;i+=3){
    const hx=hb[i],hy=hb[i+1],hz=hb[i+2];
    const k=Math.max(0,((0.35*hy-hz)/(HR*1.06)-0.45)/0.55), w=k*k;
    C[i]=hx;C[i+1]=hy-0.24*w*k+H*w;C[i+2]=hz-0.2*w;
  }
  W.hoodGeo.attributes.position.needsUpdate=true;W.hoodGeo.computeVertexNormals();

  W.disc.position.set(W.pos.x,0.002,W.pos.z);const ds=1/(1+W.y*0.6);W.disc.scale.set(ds,ds,1);W.disc.material.opacity=0.32*ds*clamp(1-W.tilt*1.5,0,1);
}

// ?duel = 5v5: blue (you) against red, one Quintessence. Each side: a summoner and four wizards in zones.
const PARTY=false; // the old ?party mode was removed: its ideas live on the Lab's Party shelf (its code below is left for now and never runs)
const DUEL=PARTY||/[?&]duel\b/.test(location.search), WATCH=DUEL&&/[?&]ai\b/.test(location.search); // ?duel&ai: AI plays both sides
const CAP_RES=3, ARENA_R=PARTY?200:24, TEAM_COL=[0x6a8cff,0xff6050];
// roles: home spot (x, distance from the centre toward your own end) and element (index into SOLIDS: 0 fire, 1 earth, 2 air, 3 aether, 4 water)
const ROLES=[{role:'sum',x:0,d:PARTY?7:ARENA_R-3,elem:3},{role:'back',x:0,d:13,elem:1},{role:'midL',x:-8,d:5,elem:4},{role:'midR',x:8,d:5,elem:2},{role:'fwd',x:0,d:-3,elem:0}];
const ELEM_COL=[0xff8a4a,0xa6e36a,0x6ff2e0,0xff7ac8,0xe4f4ff], ELEM_NAME=['FIRE','EARTH','AIR','AETHER','WATER'];
const ROBE=[[0x3d4fc4,0x2f6fb8,0x3a5ad0,0x2f8fb0,0x4a46b8],[0xc4473d,0xb8642a,0xc43d5a,0xb84a2a,0xa83a3a]];
let player=DUEL?makeWizard(ROBE[0][0],ELEM_COL[3],TEAM_COL[0]):makeWizard(0x3d4fc4,0xe8b64a,0x5560ff);
let buddy=DUEL?makeWizard(ROBE[0][1],ELEM_COL[PARTY?0:1],TEAM_COL[0]):makeWizard(0xc4473d,0x7fd0c0,0xff6050);
buddy.pos.set(4,0,-10);buddy.yaw=Math.PI;
const ALL=[player,buddy];
const ROLE_SET=PARTY?[ROLES[0],ROLES[4],ROLES[2],ROLES[3],ROLES[1]]:ROLES; // party: you start as the summoner, then fire, water, air, earth
if(DUEL)for(let t=0;t<(PARTY?1:2);t++)ROLE_SET.forEach((R,i)=>{
  let W;if(t===0&&i<2)W=ALL[i];else{W=makeWizard(ROBE[t][i],ELEM_COL[R.elem],TEAM_COL[t]);ALL.push(W);}
  W.team=t;W.role=R.role;W.elem=R.elem;W.captain=R.role==='sum';W.summoner=W.captain&&!PARTY;W.discBase=TEAM_COL[t];W.magic=0;W.mad=0;W.slowT=0;
});
// summoners wear a pentagon halo in their team's colour: it is their ward, one side breaks per hit
const WARD=5;
if(DUEL)for(const W of ALL){W.ai={holdT:0,tkCD:0};W.capT=0;W.graceT=0;W.wpnCD=0;W.wpnT=0;if(!W.summoner&&!W.captain)continue;
  if(PARTY){const hm=new THREE.MeshBasicMaterial({color:ROBE[W.team][0]});for(const sx of [-1,1]){const h=new THREE.Mesh(new THREE.ConeGeometry(0.15,0.66,6),hm);h.position.set(sx*0.24,1.42,0.02);h.rotation.z=-sx*0.55;W.root.add(h);}continue;} // the party's summoner wears two devil horns
  const h=new THREE.Group();h.position.y=1.5;const mat=new THREE.MeshBasicMaterial({color:TEAM_COL[W.team]});
  const rr=0.4, side=2*rr*Math.sin(Math.PI/5), ap=rr*Math.cos(Math.PI/5);
  for(let i=0;i<WARD;i++){const f=i*Math.PI*2/WARD+Math.PI/WARD+Math.PI/2, e=new THREE.Mesh(new THREE.BoxGeometry(side,0.1,0.1),mat);
    e.position.set(Math.cos(f)*ap,0,Math.sin(f)*ap);e.rotation.y=-(f+Math.PI/2);h.add(e);}
  W.root.add(h);W.halo=h;W.ward=WARD;}
const showWard=W=>{if(W.halo)W.halo.children.forEach((e,i)=>e.visible=i<W.ward);};
// ---- the octahedron: a physical thing you toss back and forth
const ORB_R=0.24, HOT=new THREE.Color(0xf4fffd), DOWN=new THREE.Vector3(0,-1,0);
const orbG=new THREE.Group();scene.add(orbG);
const orbMorph=new THREE.Group();orbG.add(orbMorph);
const orbSpin=new THREE.Group();orbMorph.add(orbSpin);
// the five platonic solids, sized to roughly match, each with its own color.
// inr = how far a face sits from the center, as a share of the corner distance.
const cubeS=2*ORB_R/Math.sqrt(3)*1.12;
const SOLIDS=[
  {name:'tetrahedron', tag:'FIRE · hits hard, wild bounces', geo:new THREE.TetrahedronGeometry(ORB_R*1.2), circ:ORB_R*1.2, inr:1/3, col:0xff8a4a,
    grav:1.05,hang:0.95,range:0.95,speed:1.05,dmg:1.6,catchMul:0.88,rest:0.5,fric:0.6,roll:1.0},
  {name:'cube', tag:'EARTH · heavy, stuns, can\'t be swatted', geo:new THREE.BoxGeometry(cubeS,cubeS,cubeS), circ:ORB_R*1.12, inr:1/Math.sqrt(3), col:0xa6e36a,
    grav:1.3,hang:0.85,range:0.65,speed:0.85,dmg:1.25,catchMul:1.0,rest:0.15,fric:0.95,roll:3.0},
  {name:'octahedron', tag:'AIR · floaty, easy to catch', geo:new THREE.OctahedronGeometry(ORB_R*1.05), circ:ORB_R*1.05, inr:1/Math.sqrt(3), col:0x6ff2e0,
    grav:0.7,hang:1.25,range:1.25,speed:1.12,dmg:0.7,catchMul:1.18,rest:0.38,fric:0.55,roll:1.0},
  {name:'dodecahedron', tag:'AETHER · every catch counts twice', geo:new THREE.DodecahedronGeometry(ORB_R*1.14), circ:ORB_R*1.14, inr:0.795, col:0xff7ac8,
    grav:0.9,hang:1.05,range:1.0,speed:1.0,dmg:1.0,catchMul:1.0,rest:0.38,fric:0.45,roll:0.8},
  {name:'icosahedron', tag:'WATER · rolls far, slows it down', geo:new THREE.IcosahedronGeometry(ORB_R*1.14), circ:ORB_R*1.14, inr:0.795, col:0xe4f4ff,
    grav:1.0,hang:1.0,range:1.0,speed:1.0,dmg:0.9,catchMul:1.0,rest:0.34,fric:0.22,roll:0.2},
];
for(const S of SOLIDS){
  S.color=new THREE.Color(S.col);
  S.g=new THREE.Group();S.g.visible=false;orbSpin.add(S.g);
  S.lineMat=new THREE.LineBasicMaterial({color:S.col});
  S.g.add(new THREE.LineSegments(new THREE.EdgesGeometry(S.geo),S.lineMat));
  S.coreMat=new THREE.MeshBasicMaterial({color:S.col});
  const core=new THREE.Mesh(S.geo,S.coreMat);core.scale.setScalar(0.42);S.g.add(core);
  S.fillMat=new THREE.MeshBasicMaterial({color:S.col,transparent:true,opacity:0.14,blending:THREE.AdditiveBlending,depthWrite:false});
  S.g.add(new THREE.Mesh(S.geo,S.fillMat));
  // unique outward face directions, used to settle it flat on the ground
  const g=S.geo.index?S.geo.toNonIndexed():S.geo, pa=g.attributes.position, n=[];
  const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  for(let i=0;i<pa.count;i+=3){
    a.fromBufferAttribute(pa,i);b.fromBufferAttribute(pa,i+1);c.fromBufferAttribute(pa,i+2);
    const f=new THREE.Vector3().subVectors(c,b).cross(new THREE.Vector3().subVectors(a,b)).normalize();
    if(f.dot(a)<0)f.negate();
    if(!n.some(x=>x.dot(f)>0.999))n.push(f);
  }
  S.normals=n;
  const vs=[];
  for(let i=0;i<pa.count;i++){a.fromBufferAttribute(pa,i);if(!vs.some(x=>x.distanceToSquared(a)<1e-8))vs.push(a.clone());}
  S.verts=vs;
}
// each solid's feel can be changed in the Studio (solids.0 is the tetrahedron ... solids.4 the icosahedron)
SOLIDS.forEach((S,i)=>{for(const k of ['grav','hang','range','speed','dmg','catchMul','rest','fric','roll'])S[k]=cfg('solids.'+i+'.'+k,S[k]);});
let cur=SOLIDS[2];cur.g.visible=true;

// ---- resonance: little lights circling the solid, one per clean pass
const pips=new THREE.Group();orbG.add(pips);
const pipGeo=new THREE.OctahedronGeometry(0.055), pipList=[];
for(let i=0;i<5;i++){const m=new THREE.Mesh(pipGeo,new THREE.MeshBasicMaterial({color:0xffffff}));m.visible=false;pips.add(m);pipList.push(m);}
function fizzle(){for(let i=0;i<8;i++){randDir(rv).multiplyScalar(1.2);spark(orb.p,rv,0.3,0.4,0x8a8fb8,2);}}

// ---- corner badge: a larger copy of the current solid, slowly turning
const HUD_PX=112;
const hudScene=new THREE.Scene(), hudCam=new THREE.PerspectiveCamera(30,1,0.1,10);
hudCam.position.set(0,0.45,2.1);hudCam.lookAt(0,0,0);
const hudSpin=new THREE.Group();hudScene.add(hudSpin);
for(const S of SOLIDS){
  S.hg=new THREE.Group();S.hg.visible=false;hudSpin.add(S.hg);
  S.hg.add(new THREE.LineSegments(new THREE.EdgesGeometry(S.geo),new THREE.LineBasicMaterial({color:S.col})));
  const core=new THREE.Mesh(S.geo,new THREE.MeshBasicMaterial({color:S.col}));core.scale.setScalar(0.42);S.hg.add(core);
  S.hg.add(new THREE.Mesh(S.geo,new THREE.MeshBasicMaterial({color:S.col,transparent:true,opacity:0.22,blending:THREE.AdditiveBlending,depthWrite:false})));
  S.hg.scale.setScalar(0.42/S.circ);
}
cur.hg.visible=true;
const hudRT=new THREE.WebGLRenderTarget(1,1,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
renderer.hudRT=hudRT;
const hudBlit=new THREE.Scene();
hudBlit.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.MeshBasicMaterial({map:hudRT.texture,depthTest:false,depthWrite:false,transparent:true,
  blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor})));
const solidName=document.getElementById('solidName');
let hudPop=0;
function showSolidName(){solidName.innerHTML=cur.name.toUpperCase()+'<span>'+cur.tag+'</span>';solidName.style.color='#'+cur.color.getHexString();}
const orbLight=new THREE.PointLight(cur.col,1.4,7,2);scene.add(orbLight);
const orbMark=glowDisc(cur.col,1.1,0);
let morphT=-1, morphScale=1;
const MORPH=0.38;
const qA=new THREE.Quaternion();
function settleTarget(){
  let by=2;const best=new THREE.Vector3();
  for(const n of cur.normals){tmp.copy(n).applyQuaternion(orbSpin.quaternion);if(tmp.y<by){by=tmp.y;best.copy(tmp);}}
  qA.setFromUnitVectors(best,DOWN);orb.qT.copy(qA).multiply(orbSpin.quaternion);
}
// controller rumble: strong = the heavy low motor, weak = the light buzzy one (0..1), ms = how long
function rumbleKind(gp){
  if(!gp)return 'none';
  if(gp.vibrationActuator&&gp.vibrationActuator.playEffect)return 'dual-rumble';
  if(gp.hapticActuators&&gp.hapticActuators[0]&&gp.hapticActuators[0].pulse)return 'pulse';
  return 'none';
}
function rumble(W,strong,weak,ms){
  // ask the browser for a fresh controller object; some only accept rumble on the live one
  let gp=W&&W.gp;if(!gp)return;
  const live=navigator.getGamepads&&navigator.getGamepads()[gp.index];if(live)gp=live;
  const st=clamp(strong,0,1),wk=clamp(weak,0,1),dur=Math.max(40,ms);
  try{
    if(gp.vibrationActuator&&gp.vibrationActuator.playEffect){
      const pr=gp.vibrationActuator.playEffect(gp.vibrationActuator.type||'dual-rumble',{startDelay:0,duration:dur,strongMagnitude:st,weakMagnitude:wk});
      if(pr&&pr.catch)pr.catch(e=>{rumbleErr=String(e&&e.message||e);});
    }else if(gp.hapticActuators&&gp.hapticActuators[0]&&gp.hapticActuators[0].pulse){
      gp.hapticActuators[0].pulse(Math.max(st,wk),dur);
    }
  }catch(e){rumbleErr=String(e&&e.message||e);}
}
let rumbleErr='';
// press the Create / Share button (left of the touchpad) to test rumble and see what this browser supports
function rumbleTest(W){
  rumble(W,1,1,500);
  const k=rumbleKind(W.gp);
  setTimeout(()=>popup(k==='none'?'NO RUMBLE IN THIS BROWSER':rumbleErr?'RUMBLE BLOCKED: '+rumbleErr.slice(0,40):'RUMBLE SENT ('+k+')',W.pos,'#ffd36a',true),60);
}
const rumbleAll=(strong,weak,ms,from,range)=>{for(const W of ALL){if(!W.human)continue;let k=1;if(from){k=clamp(1-hdist(W.pos,from)/range,0,1);if(k<=0)continue;}rumble(W,strong*k,weak*k,ms);}};
function swapSolid(){
  if(orb.state==='held')rumble(orb.holder,0.1,0.45,90);
  let next=orb.nextSolid;orb.nextSolid=null;
  if(!next){do{next=SOLIDS[Math.floor(Math.random()*SOLIDS.length)];}while(next===cur);}
  cur.g.visible=false;cur.hg.visible=false;cur=next;cur.g.visible=true;cur.hg.visible=true;hudPop=1;showSolidName();
  orbLight.color.set(cur.col);orbMark.material.color.set(cur.col);
  orb.glow=0;orb.flash=4;
  sparkBurst(orb.p,30,4.2,0.9,3.5);
  for(let i=0;i<10;i++){randDir(rv);rv.y=Math.abs(rv.y)*2+1;rv.multiplyScalar(2+Math.random()*2);spark(orb.p,rv,0.4+Math.random()*0.2,0.6,0xf4fffd,2.5);}
  rv.set(orb.p.x,0,orb.p.z);spawnPuffs(12,2.2,rv,0.85);
  if(orb.state==='ground')settleTarget();
  shake=Math.max(shake,0.07);
}

const orb={touched:false,res:0,heldFor:0,decayT:0,oop:false,hitCD:0,flash:0,glow:0,p:new THREE.Vector3(0.75,1.25,0),v:new THREE.Vector3(),w:new THREE.Vector3(),
  state:'held',holder:player,last:null,lastT:-9,groundT:0,qT:new THREE.Quaternion(),morphPending:false,hop:0};
const qTmp=new THREE.Quaternion(), axTmp=new THREE.Vector3();

function holdSpot(W,out){
  if(W.catchHold>0&&!W.charging)return out.set(0,0.72,0.62).applyAxisAngle(UP,W.yaw).add(W.root.position);
  if(W.charging&&W.crouchK>0.5)out.set(0,0.28,0.62+W.charge*0.2);
  else if(W.charging)out.set(0,0.62,0.6+W.charge*0.2);
  else out.set(0.75,1.2+Math.sin(time*1.8)*0.1,-0.2);
  return out.applyAxisAngle(UP,W.yaw).add(W.root.position);
}
// whoever holds the solid can turn it into the next one: tetrahedron, cube, octahedron, dodecahedron, icosahedron
function shiftSolid(W){
  if(DUEL){if(!(orb.state==='held'&&orb.holder===W))return false;special(W);return true;}
  if(!(orb.state==='held'&&orb.holder===W)||morphT>=0)return false;
  orb.nextSolid=SOLIDS[(SOLIDS.indexOf(cur)+1)%SOLIDS.length];morphT=0;return true;
}
function grab(W,caught){
  rumble(W,caught?0.18:0.08,caught?0.55:0.35,caught?70:50);
  orb.fast=false;orb.bowl=false;
  W.catchFlash=1;
  if(orb.state==='ground'&&morphT<0){orb.glow=0;}
  if(caught&&orb.state==='air'&&orb.last&&orb.last!==W&&DUEL&&orb.last.team!==W.team){
    // an interception: the other team's resonance is gone
    if(orb.res>0){orb.res=0;fizzle();}
    popup('INTERCEPTED',orb.p,W.team===0?'#9fb4ff':'#ff8a6a',true);
  }else if(caught&&orb.state==='air'&&orb.last&&orb.last!==W){
    orb.res=Math.min(5,orb.res+(cur.name==='dodecahedron'?2:1));
    for(let i=0;i<6+orb.res*3;i++){randDir(rv).multiplyScalar(2+orb.res*0.4);spark(orb.p,rv,0.3,0.55,i%2?0xffffff:cur.col,3);}
    if(orb.res>=3)popup('RESONANCE '+orb.res,orb.p,'#'+cur.color.getHexString());
    if(DUEL){W.magic=Math.min(1,W.magic+0.3);orb.last.magic=Math.min(1,orb.last.magic+0.15);}
    if(PARTY){ // each new element the Solid passes through adds to the relay
      if(orb.res<=1||!orb.chain)orb.chain=new Set([orb.last.elem]);orb.chain.add(W.elem);
      if(orb.chain.size>=2)popup('RELAY ×'+orb.chain.size,W.pos,'#'+new THREE.Color(ELEM_COL[W.elem]).getHexString(),true);}
  }
  if(caught&&!W.grounded){W.airCatchT=time;W.vy=Math.max(W.vy,4.5);}
  orb.heldFor=0;orb.decayT=0;orb.oop=false;
  if(DUEL){W.graceT=1.5;orb.special=null;
    const want=SOLIDS[W.elem];if(want!==cur){orb.nextSolid=want;if(morphT<0)morphT=0;}
    if(W.team===0&&!W.human&&!PARTY)switchTo(W);}
  orb.state='held';orb.holder=W;orb.v.set(0,0,0);
  W.landSquash=Math.max(W.landSquash,caught?0.5:0.25);W.hatS.v.y-=0.6;
  W.catchHold=0.5;
  // catch burst: two rings of sparkles, a fountain of glints, a flash of light, and a puff at your feet
  const big=caught?1:0.6;
  const nR=Math.round(26*big);
  for(let i=0;i<nR;i++){const a=i/nR*Math.PI*2;rv.set(Math.cos(a),0.12,Math.sin(a)).multiplyScalar(4.2*big);spark(orb.p,rv,0.42,0.7,i%2?0xffffff:cur.col,4);}
  for(let i=0;i<nR;i++){const a=(i+0.5)/nR*Math.PI*2;rv.set(Math.cos(a),0.5,Math.sin(a)).multiplyScalar(2.2*big);spark(orb.p,rv,0.5,0.5,cur.col,3);}
  for(let i=0;i<Math.round(16*big);i++){rv.set((Math.random()-.5)*1.4,2+Math.random()*2.6,(Math.random()-.5)*1.4);spark(orb.p,rv,0.75+Math.random()*0.3,0.45+Math.random()*0.3,i%3?cur.col:0xffffff,1.2,3);}
  rv.set(W.pos.x,0,W.pos.z);spawnPuffs(Math.round(8*big),1.8*big,rv,0.8);
  orb.flash=Math.max(orb.flash,3*big);
  if(W===buddy&&caught&&W.grounded)W.jumpQ=true; // a happy little hop
  FX.emit('catch',W,caught);
}
function throwOrb(W,c,dirX,dirZ,vh,vy,exact){
  if(DUEL){orb.special=null;if(W.mad>0.35){const a=(Math.random()-.5)*(W.mad-0.35)*0.9,ca=Math.cos(a),sa=Math.sin(a),nx=dirX*ca-dirZ*sa;dirZ=dirX*sa+dirZ*ca;dirX=nx;}}
  rumble(W,0.15+c*0.55,0.35+c*0.2,70+c*90);
  W.charging=false;
  orb.state='air';orb.holder=null;orb.last=W;orb.lastT=time;orb.morphPending=true;orb.fast=false;orb.bowl=false;orb.touched=false;
  orb.v.set(dirX*vh,vy,dirZ*vh);if(!exact)orb.v.addScaledVector(W.vel,0.4);
  orb.oop=time-(W.airCatchT||-9)<1.4&&(!W.grounded||time-(W.landT||-9)<0.22);
  // tumble forward, end over end
  orb.w.set(dirZ,0,-dirX).multiplyScalar(7+c*10).add(randDir(rv).multiplyScalar(2));
  W.vel.x-=dirX*(1+c*2.5);W.vel.z-=dirZ*(1+c*2.5);
  W.robeS.v.z+=0.6+c*1.5;W.hatS.v.y-=0.4+c*0.6;W.landSquash=Math.max(W.landSquash,0.15+c*0.35);
  W.faceLock=0.45;
  for(let i=0;i<6+Math.round(c*10);i++){randDir(rv);rv.x+=dirX*1.5;rv.z+=dirZ*1.5;rv.multiplyScalar(1.5+Math.random()*2+c*2);spark(orb.p,rv,0.2+Math.random()*0.15,0.6+Math.random()*0.5,i%2?0xf4fffd:cur.col,4);}
  if(c>0.5){rv.set(W.pos.x,0,W.pos.z);spawnPuffs(4+Math.round(c*5),1+c*1.5,rv);}
  shake=Math.max(shake,0.04+c*0.12);
  FX.emit('throw',W,c);
}
const DOWN_TIME=WZ('downTime',2.4);
const DIVE_T=MV('diveTime',0.55);
// how close the solid has to be to grab it (horizontal reach, and height around your middle)
const CATCH_R={stand:WZ('catchStand',0.85),standY:0.8,air:WZ('catchAir',1.0),airY:0.95,dive:WZ('catchDive',1.05),diveY:0.95,pick:WZ('catchPick',1.0)};
// dive roll: a low hop forward into a somersault. Dodges attacks, and doubles as a diving catch.
function dive(W){
  if(W.diveT>0||W.diveCD>0||W.downT>0||!W.grounded||W.lungeT>0)return false;
  const sp=Math.hypot(W.vel.x,W.vel.z);if(sp<MV('diveMinSpeed',2.2))return false;
  W.diveDir.set(W.vel.x/sp,0,W.vel.z/sp);W.yaw=Math.atan2(W.diveDir.x,W.diveDir.z);W.faceLock=DIVE_T;
  rumble(W,0.05,0.35,80);
  W.diveT=DIVE_T;W.diveCD=MV('diveCooldown',0.75);W.diveSpd=Math.max(sp,8.5)+MV('diveBoost',1.5);W.vy=3.2;W.grounded=false;W.crouchT=0;W.charging=false;
  W.hatS.v.y-=1;W.robeS.v.z-=2;
  rv.set(W.pos.x,0,W.pos.z);spawnPuffs(7,1.8,rv,0.8);
  if(W.ctl)W.ctl.catchT=Math.max(W.ctl.catchT,DIVE_T+0.05);
  FX.emit('dive',W);
  return true;
}
function knockDown(W,dx,dz,power){
  if(W.downT>0||W.diveT>0||!MOD.knock)return;
  power/=(W.stStrength||1); // strong wizards don't fly as far
  rumble(W,1,0.8,300);
  W.downT=DOWN_TIME;W.charging=false;W.crouchT=0;
  W.yaw=Math.atan2(-dx,-dz); // face the hit so he falls over backwards
  W.vel.set(dx*power*0.55,0,dz*power*0.55);
  W.vy=3+power*0.35;W.grounded=false;W.y=Math.max(W.y,0.01);
  W.tiltV=7+power*0.6;W.spinV=(Math.random()-.5)*(4+power*0.8);W.rollSide=Math.random()<0.5?-1:1;W.headV-=7;W.rollV+=W.rollSide*3.5;W.robeS.v.z+=0.8;
  W.hatS.v.y-=1;W.robeS.v.y-=0.6;
  rv2.set(W.pos.x-dx*0.3,0.65,W.pos.z-dz*0.3);
  for(let i=0;i<26;i++){randDir(rv);rv.x+=dx*1.3;rv.z+=dz*1.3;rv.y=Math.abs(rv.y)+0.3;rv.multiplyScalar(2.5+Math.random()*4);spark(rv2,rv,0.3+Math.random()*0.25,0.8+Math.random()*0.6,i%3===0?0xf4fffd:0xffd36a,3.5);}
  // a puff of dust right where he got hit, plus a ring on the ground
  for(let i=0;i<8;i++){const p=puffs[puffNext];puffNext=(puffNext+1)%puffs.length;
    randDir(rv).multiplyScalar(0.25);p.m.position.copy(rv2).add(rv);p.v.copy(rv).multiplyScalar(6).addScaledVector(rv.set(dx,0.2,dz),2.5);
    p.age=0;p.life=0.4+Math.random()*0.2;p.s=1.3+Math.random()*0.7;p.m.visible=true;}
  rv.set(W.pos.x,0,W.pos.z);spawnPuffs(10,2.6,rv,1.1);
  shake=Math.max(shake,0.16);
  knockLoose(W,dx,dz,power);
  FX.emit('knockdown',W);
}
function knockLoose(W,dx,dz,power){
  if(orb.state==='held'&&orb.holder===W){ // the solid goes flying
    W.charging=false;if(DUEL&&orb.res>0){orb.res=0;fizzle();}
    orb.state='air';orb.holder=null;orb.last=W;orb.lastT=time+0.6;orb.morphPending=true;orb.fast=false;orb.bowl=false;
    orb.v.set(dx*(2+power*0.3)+(Math.random()-.5)*2,5+Math.random()*2,dz*(2+power*0.3)+(Math.random()-.5)*2);
    randDir(orb.w).multiplyScalar(10);
  }
}
// a shove that doesn't floor him: he staggers back, rocks, and fumbles the solid
function pushBack(W,dx,dz,power){
  rumble(W,0.45,0.6,150);
  W.vel.x+=dx*(4+power*0.6);W.vel.z+=dz*(4+power*0.6);
  W.yaw=Math.atan2(-dx,-dz);W.faceLock=0.5;
  W.tiltV+=3+power*0.35;W.headV-=5;W.rollV+=(Math.random()-.5)*3;
  W.robeS.v.z+=0.8;W.hatS.v.y-=0.6;
  rv2.set(W.pos.x-dx*0.3,0.6,W.pos.z-dz*0.3);
  for(let i=0;i<10;i++){randDir(rv);rv.x+=dx;rv.z+=dz;rv.multiplyScalar(2+Math.random()*2);spark(rv2,rv,0.25,0.6,i%2?0xf4fffd:0xffd36a,4);}
  rv.set(W.pos.x,0,W.pos.z);spawnPuffs(6,1.6,rv,0.9);
  shake=Math.max(shake,0.07);
  knockLoose(W,dx,dz,power*0.5);
}
// the tackle: a short lunge in the direction you're facing
function tackle(W){
  W=W||player;
  if(PARTY&&orb.state==='held'&&orb.holder===W){blast(W);return;} // holding the Solid, the tackle button fires your blast
  if(W.lungeCD>0||W.downT>0)return;
  W.tacklePower=Math.hypot(W.vel.x,W.vel.z);W.tackleHit=false;
  W.charging=false;
  W.lungeDir.set(Math.sin(W.yaw),0,Math.cos(W.yaw));
  W.lungeSpd=Math.max(W.tacklePower,3)+MV('tackleBoost',6);W.lungeT=MV('tackleTime',0.24);W.lungeCD=MV('tackleCooldown',0.6);W.faceLock=0.3;
  W.robeS.v.z-=3;W.headV+=5;W.hatS.v.y-=0.8;
  rv.set(W.pos.x,0,W.pos.z);spawnPuffs(5,1.2,rv,0.7);
  FX.emit('tackle',W);
}
function playerThrow(W,shot){ // shot: a hard flat throw at the demon, as if jumping (a feature's shoot button)
  W=W||player;if(!shot&&throwHook&&throwHook(W))return; // throwHook: a feature's own throw (returns true when it threw)
  const c=W.charge;
  let dx=Math.sin(W.yaw),dz=Math.cos(W.yaw);
  const h0=orb.p.y;
  const airborne=shot||!W.grounded||(time-(W.airCatchT||-9)<1.4&&time-(W.landT||-9)<0.22);
  if(airborne){
    // jump throw: a hard, flat fastball. If any part of the demon is within about 30 degrees of where
    // you're facing, it bends onto that part (leading it as it moves); otherwise it flies straight.
    const fv=(TH('jumpSpeed',16)+c*TH('jumpCharge',8))*cur.speed*(W.stThrow||1);let fy;const gg=G*cur.grav;
    const tgt=PARTY?(demon.alive&&!demon.dying?demonPartAlong(W,dx,dz,0.52):null):DUEL?duelAimAlong(W,dx,dz,0.52):demon.alive&&!demon.dying?demonPartAlong(W,dx,dz,0.52):null;
    if(tgt){
      let px=tgt.pos.x,pz=tgt.pos.z;
      for(let it=0;it<2;it++){const T=Math.hypot(px-orb.p.x,pz-orb.p.z)/fv;px=tgt.pos.x+tgt.vel.x*T;pz=tgt.pos.z+tgt.vel.z*T;}
      const bx=px-orb.p.x,bz=pz-orb.p.z,bd=Math.hypot(bx,bz)||1,T=bd/fv;
      dx=bx/bd;dz=bz/bd;fy=(tgt.pos.y-h0+0.5*gg*T*T)/T;
    }else{const T=12/fv;fy=(0.3-h0+0.5*gg*T*T)/T;} // flat, coming down about 12 steps out
    throwOrb(W,c,dx,dz,fv,fy,true);orb.fast=true;
    if(!shot||!W.grounded)W.vy=Math.max(W.vy,3);W.hatS.v.y-=1;shake=Math.max(shake,0.1);
    return;
  }
  if(W.crouchK>0.5){ // crouched: bowl it low so it skips and tumbles along the ground
    throwOrb(W,c,dx,dz,(TH('bowlSpeed',6)+c*TH('bowlCharge',11))*(cur.name==='icosahedron'?1.3:cur.name==='cube'?0.8:1),-1,true);
    orb.w.set(dz,0,-dx).multiplyScalar(14+c*10);orb.bowl=true;
    return;
  }
  // duel: a standing lob goes to a teammate you're roughly facing
  if(DUEL&&!PARTY){let m=null,ms=-9;for(const o of ALL){if(o===W||o.team!==W.team||o.capT>0)continue;const mx=o.pos.x-W.pos.x,mz=o.pos.z-W.pos.z,md=Math.hypot(mx,mz)||1,dot=(mx*dx+mz*dz)/md;
    if(dot>0.8&&md<28&&dot-md*0.01>ms){ms=dot-md*0.01;m=o;}}
    if(m){lobTo(W,c,m.pos.x+m.vel.x*0.4,m.pos.z+m.vel.z*0.4);FX.emit('pass',W,m);return;}}
  // the Lab's pass help: a standing throw goes to the teammate you're facing, leading them
  if(!DUEL&&MOD.passCone<1){const m=passTarget(W,dx,dz);if(m){
    const d0=hdist(m.pos,orb.p),T=(0.6+d0*0.036)*cur.hang/MOD.passSpeed;
    lobTo(W,c,m.pos.x+m.vel.x*T,m.pos.z+m.vel.z*T,MOD.passSpeed);FX.emit('pass',W,m);return;}}
  // standing: a lob straight where you're facing, farther the longer you wound up. No aim help.
  const dist=3+c*(LOB_MAX*cur.range*(W.stThrow||1)-3);lobTo(W,c,W.pos.x+dx*dist,W.pos.z+dz*dist);
}
const LOB_MAX=TH('lobMax',22); // the farthest anyone can lob it
function lobTo(W,c,tx,tz,quick){
  const dx=tx-orb.p.x,dz=tz-orb.p.z,d=Math.max(0.5,Math.hypot(dx,dz));
  const T=(0.6+d*0.036)*cur.hang/(quick||1), g=G*cur.grav, h=0.6-orb.p.y;
  throwOrb(W,c,dx/d,dz/d,d/T,(h+0.5*g*T*T)/T,true);
}
// more wizards (the Lab's Party shelf): join the team, or leave it. brain(W, dt) drives every wizard you don't
// control when the Lab sets one (null: the buddy keeps his own brain and nobody else moves)
let brain=null;
function joinCrew(W){if(DUEL||ALL.includes(W))return;W.ctl=W.ctl||mkCtl();W.human=false;ALL.push(W);W.root.visible=true;W.disc.visible=true;}
function leaveCrew(W){
  if(DUEL||ALL.length<=2||!ALL.includes(W))return;
  if(W===player)swapTo(buddy);
  if(W===buddy)buddy=ALL.find(o=>o!==W&&o!==player);
  if(orb.state==='held'&&orb.holder===W){orb.state='ground';orb.holder=null;orb.p.set(W.pos.x,0.4,W.pos.z);orb.v.set(0,0,0);orb.last=null;}
  ALL.splice(ALL.indexOf(W),1);W.root.visible=false;W.disc.visible=false;W.charging=false;
}
// the teammate a pass goes to: roughly where you face, nearer ones first
function passTarget(W,dx,dz){let m=null,ms=-9;
  for(const o of ALL){if(o===W||o.downT>0||o.capT>0)continue;const mx=o.pos.x-W.pos.x,mz=o.pos.z-W.pos.z,md=Math.hypot(mx,mz)||1,dot=(mx*dx+mz*dz)/md;
    if(dot>MOD.passCone&&md<LOB_MAX*cur.range+4&&dot-md*0.01>ms){ms=dot-md*0.01;m=o;}}
  return m;}
// the Lab's Party shelf: you take over another wizard (the old one gets the buddy's brain)
function swapTo(W){
  if(DUEL||W===player||buddy.human||!W||!ALL.includes(W))return false;
  const old=player;player=W;if(buddy===W)buddy=old; // with more wizards, the one you leave joins the others
  const c=old.ctl;old.ctl=W.ctl;W.ctl=c;old.human=false;W.human=true;
  old.charging=false;W.charging=false;W.faceTarget=null;old.jumpHeld=false;
  bud.holdT=0;bud.shoot=false;bud.closing=false;bud.spot.copy(old.pos);bud.wTarget=null;
  FX.emit('swap',W,old);return true;
}
function buddyShoot(W){
  W=W||buddy;const c=W.charge;
  const t=demonAim(W).pos;
  const dx=t.x-orb.p.x,dz=t.z-orb.p.z,d=Math.max(0.5,Math.hypot(dx,dz));
  const fv=(13+c*6)*cur.speed*(W.stThrow||1),T=d/fv;throwOrb(W,c,dx/d,dz/d,fv,(t.y-orb.p.y+0.5*G*cur.grav*T*T)/T,true);orb.fast=true;
}
function buddyThrow(){
  const W=buddy, c=W.charge;
  // aim at the player's chest, leading a little, with some sloppiness
  const ang=Math.random()*Math.PI*2, off=Math.random()*1.3;
  const tx=player.pos.x+player.vel.x*0.35+Math.cos(ang)*off, tz=player.pos.z+player.vel.z*0.35+Math.sin(ang)*off;
  lobTo(W,c,tx,tz);
}

// ---- rigid-body tumbling: every corner of the solid can strike the ground
const G=cfg('solid.gravity',24), REST=0.38, FRIC=0.55, INV_I=1/(0.36*ORB_R*ORB_R);
const cW=new THREE.Vector3(), cR=new THREE.Vector3(), cVp=new THREE.Vector3(), cRxN=new THREE.Vector3(), cT=new THREE.Vector3(), cImp=new THREE.Vector3();
let impactMax=0, restT=0;
function rigidStep(h){
  const q=orbSpin.quaternion;
  orb.v.y-=G*cur.grav*h;orb.p.addScaledVector(orb.v,h);
  const wl=orb.w.length();
  if(wl>1e-5){axTmp.copy(orb.w).divideScalar(wl);qTmp.setFromAxisAngle(axTmp,wl*h);q.premultiply(qTmp);q.normalize();}
  let pen=0, touching=false;
  for(let pass=0;pass<2;pass++){
    for(const vl of cur.verts){
      cR.copy(vl).applyQuaternion(q);
      const y=orb.p.y+cR.y;
      if(y>0.002)continue;
      touching=true;pen=Math.max(pen,-y);
      // velocity of this corner
      cVp.copy(orb.w).cross(cR).add(orb.v);
      const vn=cVp.y;
      if(vn>=0)continue;
      if(pass===0)impactMax=Math.max(impactMax,-vn);
      // normal impulse (ground normal is straight up)
      cRxN.set(-cR.z,0,cR.x); // r × (0,1,0)
      const e=-vn>1.2?cur.rest:0;
      const jn=-(1+e)*vn/(1+cRxN.lengthSq()*INV_I);
      orb.v.y+=jn;
      orb.w.addScaledVector(cRxN,jn*INV_I);
      // friction impulse
      cVp.copy(orb.w).cross(cR).add(orb.v);cT.set(cVp.x,0,cVp.z);
      const vt=cT.length();
      if(vt>1e-5){
        cT.divideScalar(vt);
        cImp.copy(cR).cross(cT);
        let jt=vt/(1+cImp.lengthSq()*INV_I);jt=Math.min(jt,cur.fric*jn);
        orb.v.addScaledVector(cT,-jt);
        orb.w.addScaledVector(cImp,-jt*INV_I);
      }
    }
  }
  if(pen>0)orb.p.y+=pen;
  if(touching){orb.w.multiplyScalar(Math.exp(-1.2*cur.roll*h));orb.v.x*=Math.exp(-0.6*cur.roll*h);orb.v.z*=Math.exp(-0.6*cur.roll*h);}
  return touching;
}

// ---- motes
const MOTES=Math.round(cfg('world.motes',1100)), SPAN=200, mp=new Float32Array(MOTES*3);
for(let i=0;i<MOTES;i++){mp[i*3]=(Math.random()-.5)*SPAN;mp[i*3+1]=-24+Math.random()*30;mp[i*3+2]=(Math.random()-.5)*SPAN;}
const moteGeo=new THREE.BufferGeometry();moteGeo.setAttribute('position',new THREE.BufferAttribute(mp,3));
const motes=new THREE.Points(moteGeo,new THREE.PointsMaterial({color:0x353a6e,size:1,sizeAttenuation:false}));scene.add(motes);
motes.frustumCulled=false;   // they wrap around the view, so the bounds three.js measured at the start go stale (far away they all vanished)

// ---- input
const keys=new Set();
const mkCtl=()=>({castHeld:false,castPressed:false,catchPressed:false,catchT:0});
player.ctl=mkCtl();buddy.ctl=mkCtl();player.human=true;buddy.human=false;
if(!DUEL){player.discBase=0x5560ff;buddy.discBase=0xff6050;}
const P1=player.ctl;
const isCastKey=c=>c==='KeyE'||c==='KeyJ';
addEventListener('keydown',e=>{keys.add(e.code);if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
  if(e.code==='Space'&&!e.repeat){player.jumpHeld=true;player.jumpQ=true;}
  if(isCastKey(e.code)&&!e.repeat){P1.castHeld=true;P1.castPressed=true;}});
addEventListener('keydown',e=>{if(e.code==='KeyQ'&&!e.repeat)tackle();if((e.code==='KeyC'||e.code==='ControlLeft')&&!e.repeat)dive(player);});
addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='Space')player.jumpHeld=false;if(isCastKey(e.code))P1.castHeld=false;});
addEventListener('blur',()=>{keys.clear();P1.castHeld=false;player.jumpHeld=false;});
const stick=document.getElementById('stick'), knob=document.getElementById('knob');
const joy={id:null,ox:0,oy:0,x:0,y:0};const R=56;
canvas.addEventListener('pointerdown',e=>{if(joy.id!==null)return;joy.id=e.pointerId;joy.ox=e.clientX;joy.oy=e.clientY;joy.x=joy.y=0;
  try{canvas.setPointerCapture(e.pointerId);}catch(_){}
  stick.style.left=e.clientX+'px';stick.style.top=e.clientY+'px';knob.style.transform='';stick.hidden=false;});
canvas.addEventListener('pointermove',e=>{if(e.pointerId!==joy.id)return;let dx=e.clientX-joy.ox,dy=e.clientY-joy.oy;const l=Math.hypot(dx,dy);
  if(l>R){dx*=R/l;dy*=R/l;}joy.x=dx/R;joy.y=dy/R;knob.style.transform='translate('+dx+'px,'+dy+'px)';});
const endJoy=e=>{if(e.pointerId!==joy.id)return;joy.id=null;joy.x=joy.y=0;stick.hidden=true;};
canvas.addEventListener('pointerup',endJoy);canvas.addEventListener('pointercancel',endJoy);
const hopBtn=document.getElementById('hopBtn');
hopBtn.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();player.jumpHeld=true;player.jumpQ=true;try{hopBtn.setPointerCapture(e.pointerId);}catch(_){}});
hopBtn.addEventListener('pointerup',()=>{player.jumpHeld=false;});hopBtn.addEventListener('pointercancel',()=>{player.jumpHeld=false;});
const castBtn=document.getElementById('castBtn');
castBtn.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();P1.castHeld=true;P1.castPressed=true;try{castBtn.setPointerCapture(e.pointerId);}catch(_){}});
castBtn.addEventListener('pointerup',()=>{P1.castHeld=false;});castBtn.addEventListener('pointercancel',()=>{P1.castHeld=false;});
castBtn.addEventListener('contextmenu',e=>e.preventDefault());
if(matchMedia('(pointer:coarse)').matches)document.getElementById('hint').textContent='Drag to move · HOP jump · CATCH / hold THROW · TACKLE · buddy mode button';

// ---- controllers: the first is player 1, a second one takes over the red wizard as player 2
const PAD_HINT='Stick move · R1 run · Cross jump · Circle crouch (tap while running to dive-roll) · Square catch / hold to throw · L1 tackle · Triangle change shape / duel special (or buddy mode / switch wizard when empty-handed) · Right stick team shape (duel) · D-pad up switch demon / 2v2 duel';
const padPrev={};let padOn=false, padToP2=false, padBlock=false, post=null, padSkip=null;
addEventListener('gamepadconnected',()=>{padOn=true;document.getElementById('hint').textContent=PAD_HINT;});
addEventListener('keydown',e=>{if(e.code==='Digit2'&&!e.repeat){padToP2=!padToP2;popup(padToP2?'CONTROLLER → PLAYER 2':'CONTROLLER → PLAYER 1',player.pos,'#ffd36a');}});
function padRead(gp,W){
  const raw=i=>gp.buttons[i]?(gp.buttons[i].pressed||gp.buttons[i].value>0.3):false;
  const b0=i=>!(padSkip&&padSkip.has(i))&&raw(padAlias&&padAlias[i]!=null?padAlias[i]:i); // padSkip: buttons a feature has taken over; padAlias: a job read from another button
  const b=i=>padHook?padHook(i,b0,padAlias,W,raw):b0(i); // padHook: a feature's own button layout (the Lab's Controls shelf) decides what each job reads
  const now=[b(0),b(5)||b(10),b(2)||b(7),b(3),b(9),b(1)||b(6),b(4),b(8),b(12)];
  // the Lab (or another feature) can take the controller for a while: the game sees nothing pressed
  if(padBlock){padPrev[gp.index]=now;W.ctl.castHeld=false;W.jumpHeld=false;return {x:0,y:0,run:false,crouch:false,rx:0,ry:0};}
  const prev=padPrev[gp.index]||[];
  const down=i=>now[i]&&!prev[i], up=i=>!now[i]&&prev[i];
  if(down(0)){W.jumpHeld=true;W.jumpQ=true;}
  if(up(0))W.jumpHeld=false;
  if(down(2)){W.ctl.castHeld=true;W.ctl.castPressed=true;}
  if(up(2))W.ctl.castHeld=false;
  if(down(3)&&!shiftSolid(W)&&W===player&&!buddy.human)cycleMode();
  if(down(6))tackle(W);
  if(down(5))dive(W);
  if(down(4))pxBtn.click();
  if(down(7))rumbleTest(W);
  if(down(8))document.getElementById('modeLink').click(); // D-pad up: switch between the demon and the 2v2 duel
  padPrev[gp.index]=now;
  let x=gp.axes[0]||0,y=gp.axes[1]||0;const m=Math.hypot(x,y);
  if(m<0.18){x=0;y=0;}else{const k=Math.min(1,(m-0.18)/0.78)/m;x*=k;y*=k;}
  return {x,y,run:now[1],crouch:now[5],rx:gp.axes[2]||0,ry:gp.axes[3]||0};
}
function setP2(on){if(DUEL)return;
  if(on===buddy.human)return;
  buddy.human=on;buddy.charging=false;buddy.faceTarget=null;buddy.ctl=mkCtl();buddy.jumpHeld=false;
  if(on){modeEl.textContent='PLAYER 2: RED';budBtn.hidden=true;popup('PLAYER 2 JOINED',buddy.pos,'#ff8f7a');}
  else{budBtn.hidden=false;setMode(bud.mode);popup('BUDDY TAKES OVER',buddy.pos,'#ff8f7a');}
}
// fullscreen: only offered where the browser supports it; it keeps the screen's own shape (the game just fills it)
const fsBtn=document.getElementById('fsBtn');
const fsEl=document.documentElement;
const canFs=!!(fsEl.requestFullscreen||fsEl.webkitRequestFullscreen);
const isFs=()=>!!(document.fullscreenElement||document.webkitFullscreenElement);
function goFullscreen(){
  try{const r=(fsEl.requestFullscreen||fsEl.webkitRequestFullscreen).call(fsEl,{navigationUI:'hide'});if(r&&r.catch)r.catch(()=>{});}catch(_){}
}
function exitFullscreen(){try{const r=(document.exitFullscreen||document.webkitExitFullscreen).call(document);if(r&&r.catch)r.catch(()=>{});}catch(_){}}
fsBtn.addEventListener('click',()=>{isFs()?exitFullscreen():goFullscreen();});
const syncFs=()=>{fsBtn.textContent=isFs()?'EXIT FULL':'FULLSCREEN';setTimeout(resize,60);};
document.addEventListener('fullscreenchange',syncFs);document.addEventListener('webkitfullscreenchange',syncFs);
// a tap anywhere also goes fullscreen while a controller is connected (browsers only allow it from a tap or click)
addEventListener('pointerdown',()=>{if(document.body.classList.contains('pad')&&canFs&&!isFs())goFullscreen();},{capture:true});
let padMode=false;
function setPadMode(on){
  if(on===padMode)return;padMode=on;
  document.body.classList.toggle('pad',on);
  fsBtn.hidden=!(on&&canFs);
  if(on){stick.hidden=true;joy.id=null;joy.x=joy.y=0;if(canFs&&!isFs())goFullscreen();} // most browsers want a tap first; then a tap anywhere does it
  else if(isFs())exitFullscreen();
}
function readPads(){
  const list=[...(navigator.getGamepads?navigator.getGamepads():[])].filter(g=>g&&g.connected).sort((a,b)=>a.index-b.index);
  if(list.length&&!padOn){padOn=true;document.getElementById('hint').textContent=PAD_HINT;}
  setPadMode(list.length>0);
  let p1=null,p2=null;
  if(list.length>=2){p1=list[0];p2=list[1];}else if(list.length===1){if(padToP2)p2=list[0];else p1=list[0];}
  setP2(!!p2);
  player.gp=p1;buddy.gp=p2;
  return [p1?padRead(p1,player):null,p2?padRead(p2,buddy):null];
}

// ---- buddy brain
const MODES=['follow','stay','wander'];
const bud={holdT:0,goal:0.5,mode:'follow',spot:new THREE.Vector3(),wTarget:null,wPause:0};
const modeEl=document.getElementById('mode'), budBtn=document.getElementById('budBtn');
function setMode(m){
  bud.mode=m;bud.spot.copy(buddy.pos);bud.wTarget=null;bud.wPause=0.4;
  if(buddy.grounded)buddy.jumpQ=true;
  const label=m==='follow'?'FOLLOW':m==='stay'?'STAY':'WANDER';
  modeEl.textContent='BUDDY: '+label;budBtn.textContent=label;bud.label=label;
}
let changeHook=null; // the Lab's Party shelf: Triangle (F, the buddy button) picks another wizard instead, when this returns true
function cycleMode(){if(DUEL){if(!(orb.state==='held'&&orb.holder===player))switchNearest();return;}if(changeHook&&changeHook())return;setMode(MODES[(MODES.indexOf(bud.mode)+1)%MODES.length]);}
addEventListener('keydown',e=>{if(e.code==='KeyF'&&!e.repeat)cycleMode();});
document.getElementById('dvBtn').addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();dive(player);});
document.getElementById('tklBtn').addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();tackle();});
budBtn.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(!shiftSolid(player))cycleMode();});
addEventListener('keydown',e=>{if(e.code==='KeyR'&&!e.repeat)shiftSolid(player);});
function buddyInput(dt){
  const inp={ix:0,iz:0,run:false};
  if(buddy.downT>0){bud.holdT=0;return inp;}
  buddy.faceTarget=player.pos;
  let target=null, arrive=0.3, stroll=false;
  if(orb.state==='held'&&orb.holder===buddy){
    bud.holdT+=dt;
    const dd=demon.alive?demonNearest(buddy.pos).d:99, threatened=dd<4;
    if(!buddy.charging&&bud.holdT>(threatened?0.25:0.6)){
      buddy.charging=true;buddy.charge=0;
      // with some resonance built up (or the demon in his face), he takes the shot himself
      bud.shoot=demon.alive&&dd<16&&orb.res>=3;
      bud.goal=bud.shoot?0.7+Math.random()*0.3:0.3+Math.random()*0.6;
    }
    if(bud.shoot&&demon.alive)buddy.faceTarget=demon.pos;
    const tooFar=!bud.shoot&&hdist(buddy.pos,player.pos)>LOB_MAX-1;
    if(tooFar){target=tmp.copy(player.pos);arrive=LOB_MAX-3;}
    if(buddy.charging){buddy.charge=Math.min(1,buddy.charge+dt/1.1);if(buddy.charge>=bud.goal){if(bud.shoot&&demon.alive)buddyShoot();else if(!tooFar)buddyThrow();}}
  }else{
    bud.holdT=0;
    // how far he'll go for the ball depends on what you've told him to do
    const reach=bud.mode==='follow'?1e9:bud.mode==='stay'?9:15;
    const from=bud.mode==='stay'?bud.spot:buddy.pos;
    const nearer=hdist(orb.p,buddy.pos)<hdist(orb.p,player.pos)-1;
    const fetch=orb.state!=='held'&&(orb.last===player||nearer||(orb.state==='ground'&&orb.groundT>4))&&hdist(orb.p,from)<reach;
    if(fetch){
      target=tmp.copy(orb.p);
      if(orb.state==='air')target.addScaledVector(orb.v,0.25);
      arrive=0.15;
    }else if(bud.mode==='follow'){
      const d=hdist(buddy.pos,player.pos);
      if(d>13||(bud.closing&&d>9.5)){bud.closing=true;target=tmp.copy(player.pos);arrive=9;}else bud.closing=false;
    }else if(bud.mode==='stay'){
      if(hdist(buddy.pos,bud.spot)>0.35){target=tmp.copy(bud.spot);arrive=0.2;}
    }else{
      if(bud.wPause>0)bud.wPause-=dt;
      else{
        if(!bud.wTarget){const a=Math.random()*Math.PI*2,r=2+Math.random()*8;bud.wTarget=new THREE.Vector3(bud.spot.x+Math.cos(a)*r,0,bud.spot.z+Math.sin(a)*r);}
        target=tmp.copy(bud.wTarget);arrive=0.3;stroll=true;
        if(hdist(buddy.pos,bud.wTarget)<0.45){bud.wTarget=null;bud.wPause=1+Math.random()*2.5;target=null;}
      }
    }
  }
  // keep out of the demon's reach unless he's going for the ball
  const dn=demon.alive?demonNearest(buddy.pos):null;
  if(!target&&dn&&dn.d<3.6){
    const ax=buddy.pos.x-dn.x,az=buddy.pos.z-dn.z,ad=Math.hypot(ax,az)||1;
    target=tmp.set(buddy.pos.x+ax/ad*3,0,buddy.pos.z+az/ad*3);arrive=0.2;
  }
  if(target){
    const dx=target.x-buddy.pos.x,dz=target.z-buddy.pos.z,d=Math.hypot(dx,dz);
    if(d>arrive){const s=Math.min(1,(d-arrive)/0.6)*(stroll?0.55:1);inp.ix=dx/d*s;inp.iz=dz/d*s;inp.run=!stroll&&d>4;}
  }
  return inp;
}

// ---- duel: 5v5, one Quintessence. Capture the other team's summoner.
const duel={score:[0,0],over:0,cap:null,matchOver:false};
const bannerEl=document.getElementById('duelBanner');
const up=W=>W.downT<=0&&W.capT<=0;
const foeSummoner=W=>ALL.find(o=>o.team!==W.team&&o.summoner);
const ownSummoner=W=>ALL.find(o=>o.team===W.team&&o.summoner);
const duelVec=new THREE.Vector3();
// the team's shape: v = defend (-1) / balanced / press (+1), h = shift left / centre / right
const tactic={v:0,h:0}, aiTac={v:0,h:0}, stickLatch={v:false,h:false};
const TAC_V=['DEFEND','BALANCED','PRESS'], TAC_H=['LEFT','CENTRE','RIGHT'], ROLE_NAME={sum:'SUMMONER',back:'BACK',midL:'LEFT MID',midR:'RIGHT MID',fwd:'FORWARD'};
function nearestFoe(W){let best=null,bd=99;for(const o of ALL)if(o.team!==W.team&&up(o)){const d=hdist(o.pos,W.pos);if(d<bd){bd=d;best=o;}}return best;}
// the opponent you're facing (summoners first)
function aimFoe(W,cone){let best=null,bs=-1;const dx=Math.sin(W.yaw),dz=Math.cos(W.yaw);
  for(const o of ALL){if(o.team===W.team||o.capT>0)continue;const ox=o.pos.x-W.pos.x,oz=o.pos.z-W.pos.z,od=Math.hypot(ox,oz)||1;
    if(od>26||(ox*dx+oz*dz)/od<Math.cos(cone))continue;const s=(o.summoner?2:1)/od;if(s>bs){bs=s;best=o;}}return best;}
// jump-throw help: bend onto the opponent you're facing
function duelAimAlong(W,dx,dz,cone){
  let best=null,bs=-1;
  for(const o of ALL){if(o.team===W.team||o.capT>0)continue;
    const ox=o.pos.x-W.pos.x,oz=o.pos.z-W.pos.z,od=Math.hypot(ox,oz)||1;
    if(od>24||Math.acos(clamp((ox*dx+oz*dz)/od,-1,1))>cone)continue;
    const s=(o.summoner?2:1)/od;if(s>bs){bs=s;best=o;}}
  return best?{pos:duelVec.set(best.pos.x,best.y+0.6,best.pos.z),vel:best.vel}:null;
}
function aiPass(W,T){
  const ang=Math.random()*Math.PI*2, off=Math.random()*1.1;
  lobTo(W,W.charge,T.pos.x+T.vel.x*0.4+Math.cos(ang)*off,T.pos.z+T.vel.z*0.4+Math.sin(ang)*off);
}
function aiShoot(W,T){
  const c=W.charge, fv=(14+c*6)*cur.speed;
  let px=T.pos.x,pz=T.pos.z;
  for(let i=0;i<2;i++){const t=Math.hypot(px-orb.p.x,pz-orb.p.z)/fv;px=T.pos.x+T.vel.x*t;pz=T.pos.z+T.vel.z*t;}
  const dx=px-orb.p.x,dz=pz-orb.p.z,d=Math.max(0.5,Math.hypot(dx,dz)),t=d/fv;
  throwOrb(W,c,dx/d,dz/d,fv,(T.y+0.6-orb.p.y+0.5*G*cur.grav*t*t)/t,true);orb.fast=true;
}
// control follows the Quintessence: you play whichever blue wizard has it
function switchTo(W){
  if(!DUEL||WATCH||W===player||W.team!==0||W.capT>0)return;
  const old=player;player=W;buddy=old;
  const c=old.ctl;old.ctl=W.ctl||mkCtl();W.ctl=c;old.human=false;W.human=true;
  W.charging=false;old.charging=false;W.ai.holdT=0;old.ai.holdT=0;W.faceTarget=null;W.catchFlash=1;
}
// Triangle / F when empty-handed: take over the blue wizard nearest the Quintessence
// where the Solid is, or, while it is flying, where it will come down
function solidSpot(out){out.set(orb.p.x,0,orb.p.z);
  if(orb.state==='air'){const gg=G*cur.grav,h=orb.p.y-0.9,vy=orb.v.y,t=(vy+Math.sqrt(Math.max(0,vy*vy+2*gg*h)))/gg;out.x+=orb.v.x*t;out.z+=orb.v.z*t;}return out;}
const spotV=new THREE.Vector3();
function switchCandidate(){const sp=solidSpot(spotV);let best=null,bd=1e9;for(const o of ALL)if(o.team===0&&o!==player&&up(o)){const d=hdist(o.pos,sp);if(d<bd){bd=d;best=o;}}return best;}
function switchNearest(){const best=switchCandidate();if(best)switchTo(best);}
function moveTo(W,target,arrive,inp){
  const tr=Math.hypot(target.x,target.z);if(tr>ARENA_R-0.4){target.x*=(ARENA_R-0.4)/tr;target.z*=(ARENA_R-0.4)/tr;}
  const dx=target.x-W.pos.x,dz=target.z-W.pos.z,d=Math.hypot(dx,dz);
  if(d>arrive){const s=Math.min(1,(d-arrive)/0.6);inp.ix=dx/d*s;inp.iz=dz/d*s;inp.run=d>2.5;}
}
// where a wizard stands: their role's spot, moved by the team's shape, drifting toward the ball within their zone
function zoneSpot(W,out){
  const R=ROLES.find(r=>r.role===W.role), tac=W.team===0?tactic:aiTac, s=W.team===0?1:-1;
  if(W.summoner)return out.set(clamp(orb.p.x*0.4,-8,8),0,s*R.d);
  out.set(R.x+tac.h*6,0,s*(R.d-tac.v*7));
  const bx=orb.p.x-out.x,bz=orb.p.z-out.z,bl=Math.hypot(bx,bz)||1,k=Math.min(bl,6)*0.55;
  out.x+=bx/bl*k;out.z+=bz/bl*k;return out;
}
// the best teammate to pass to: open, further up the field, not too far
function bestPass(W){
  let best=null,bs=-1e9;const fwd=W.team===0?-1:1;
  for(const o of ALL){if(o.team!==W.team||o===W||!up(o))continue;const d=hdist(o.pos,W.pos);if(d<3||d>24)continue;
    let fd=99;for(const f of ALL)if(f.team!==W.team&&up(f))fd=Math.min(fd,hdist(f.pos,o.pos));
    const sc=Math.min(fd,6)*1.2+(o.pos.z-W.pos.z)*fwd*0.5-d*0.1-(o.summoner?4:0);
    if(sc>bs){bs=sc;best=o;}}
  return best;
}
function ringBurst(p,col,r){for(let i=0;i<44;i++){const a=i/44*Math.PI*2;rv.set(Math.cos(a)*r*2.2,0.4,Math.sin(a)*r*2.2);rv2.set(p.x,0.3,p.z);spark(rv2,rv,0.45,0.7,i%2?0xffffff:col,1);}}
// fire's explosion: floors every opponent close by
function boom(p,team){
  rumbleAll(0.7,0.6,250,p,14);boomFx(p);
  for(let i=0;i<50;i++){randDir(rv).multiplyScalar(3+Math.random()*5);rv.y=Math.abs(rv.y)+1;spark(p,rv,0.5,0.8,i%3?0xff8a4a:0xffd36a,2.5);}
  rv.set(p.x,0,p.z);spawnPuffs(14,3,rv,1.1);
  for(const o of ALL)if(o.team!==team&&up(o)){const dx=o.pos.x-p.x,dz=o.pos.z-p.z,d=Math.hypot(dx,dz)||1;if(d<3.8)knockDown(o,dx/d,dz/d,8);}
}
// the special move: needs full magic, costs some sanity. One per element.
function special(W){
  if(W.magic<1){if(W.human)popup('MAGIC NOT FULL',W.pos,'#8a8fb8',true);return;}
  W.magic=0;W.mad=Math.min(1,W.mad+0.1);const e=W.elem,col=ELEM_COL[e];
  rumble(W,0.6,0.8,250);
  rv2.set(W.pos.x,W.y+0.8,W.pos.z);fxSphere(rv2,col,2.4,0.4);fxBurst(rv2,col,90,6);fxRing(W.pos.x,W.pos.z,col,4,0.5);fxRing(W.pos.x,W.pos.z,0xffffff,2.5,0.4,0.06);fxPillar(W.pos.x,W.pos.z,col,9,0.9,0.7);orb.flash=Math.max(orb.flash,4);
  if(e===0||e===3){ // fire: an exploding shot at whoever you face. aether: a seeking shot at their summoner that can't be caught
    const T=PARTY?(demon.alive?demonT:null):e===3?foeSummoner(W):aimFoe(W,0.6);W.charge=1;
    if(T)aiShoot(W,T);else{throwOrb(W,1,Math.sin(W.yaw),Math.cos(W.yaw),20*cur.speed,3,true);orb.fast=true;}
    orb.special=e===3?'aether':'fire';
  }else if(e===1){ // earth: a shockwave that floors everyone close
    for(const o of ALL)if(o.team!==W.team&&up(o)){const dx=o.pos.x-W.pos.x,dz=o.pos.z-W.pos.z,d=Math.hypot(dx,dz)||1;if(d<5.5)knockDown(o,dx/d,dz/d,9);}
    ringBurst(W.pos,col,5.5);fxRing(W.pos.x,W.pos.z,col,7,0.5);fxRing(W.pos.x,W.pos.z,0xffffff,4.5,0.45,0.1);fxRing(W.pos.x,W.pos.z,col,2.5,0.5,0.2);fxBurst(rv2.set(W.pos.x,0.3,W.pos.z),col,60,5);
    if(PARTY&&demon.alive&&hdist(demon.pos,W.pos)<9)demon.stunT=1.8;
  }else if(e===2){ // air: a long dash nobody can tackle you out of
    W.lungeDir.set(Math.sin(W.yaw),0,Math.cos(W.yaw));W.lungeSpd=24;W.lungeT=0.4;W.tackleHit=true;W.graceT=2;W.faceLock=0.4;W.dashFx=0.55;
  }else{ // water: everyone nearby wades for a few seconds
    for(const o of ALL)if(o.team!==W.team&&hdist(o.pos,W.pos)<10)o.slowT=4;
    ringBurst(W.pos,col,10);for(let k=0;k<3;k++)fxRing(W.pos.x,W.pos.z,k?0xffffff:col,10-k*2,0.7,k*0.15);fxBurst(rv2.set(W.pos.x,0.3,W.pos.z),col,60,3);
    if(PARTY&&demon.alive&&hdist(demon.pos,W.pos)<16)demon.slowT=4;
  }
}
// ---- energy effects: rings, pillars, beams, flashes (no text, no shake)
const fxList=[], fxRingGeo=new THREE.RingGeometry(0.86,1,48), fxBoxGeo=new THREE.BoxGeometry(1,1,1), fxCylGeo=new THREE.CylinderGeometry(1,1,1,14,1,true), fxSphGeo=new THREE.SphereGeometry(1,12,9);
const fxMat=(c,o)=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:o,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide});
function fxAdd(m,dur,upd,delay){scene.add(m);fxList.push({m,t:-(delay||0),dur,upd});if(delay)m.visible=false;}
function fxRing(x,z,col,maxR,dur,delay,y){const m=new THREE.Mesh(fxRingGeo,fxMat(col,0.9));m.rotation.x=-Math.PI/2;m.position.set(x,y||0.06,z);fxAdd(m,dur,u=>{const k=Math.max(0.01,maxR*(1-(1-u)*(1-u)));m.scale.set(k,k,1);m.material.opacity=0.9*(1-u);},delay);}
function fxPillar(x,z,col,h,r,dur,delay){const m=new THREE.Mesh(fxCylGeo,fxMat(col,0.7));m.position.set(x,h/2,z);fxAdd(m,dur,u=>{m.scale.set(Math.max(0.01,r*(1-u*0.7)),h,Math.max(0.01,r*(1-u*0.7)));m.material.opacity=0.7*(1-u);},delay);}
function fxSphere(p,col,r,dur){const m=new THREE.Mesh(fxSphGeo,fxMat(col,0.8));m.position.copy(p);fxAdd(m,dur,u=>{const k=Math.max(0.01,r*(0.35+0.65*u));m.scale.setScalar(k);m.material.opacity=0.8*(1-u)*(1-u);});}
function fxBeam(a,b,col,w,dur){const len=Math.max(0.1,a.distanceTo(b)),m=new THREE.Mesh(fxBoxGeo,fxMat(col,0.95));m.position.copy(a).lerp(b,0.5);m.lookAt(b);m.scale.set(w,w,len);
  fxAdd(m,dur,u=>{m.scale.set(Math.max(0.01,w*(1-u)),Math.max(0.01,w*(1-u)),len);m.material.opacity=0.95*(1-u);});}
function fxBurst(p,col,n,sp){for(let i=0;i<n;i++){randDir(rv).multiplyScalar(sp*(0.4+Math.random()));spark(p,rv,0.5+Math.random()*0.5,0.7,i%3?col:0xffffff,2.5);}}
function boomFx(p){fxSphere(p,0xffd36a,4.2,0.5);fxRing(p.x,p.z,0xff8a4a,5.5,0.55);fxRing(p.x,p.z,0xffd36a,3.5,0.4,0.08);fxPillar(p.x,p.z,0xff8a4a,8,1.1,0.6);fxBurst(rv2.set(p.x,Math.max(0.4,p.y),p.z),0xff8a4a,70,6);}
// the nearest-first list of the demon's body parts
function demonParts(){if(bossHook)return bossHook.parts();const o=[];headCenter(lO);o.push({x:lO.x,y:lO.y,z:lO.z,r:0.62*demon.scale});for(const S of demon.segs){segCenter(S,lO);o.push({x:lO.x,y:lO.y,z:lO.z,r:0.5*S.w*demon.scale});}return o;}
function hurtDemon(q,dmg,col){
  if(!demon.alive||demon.dying)return;
  demon.hp-=dmg;FX.emit('demonHit',dmg);demon.flash=1;
  rv2.set(q.x,q.y,q.z);fxSphere(rv2,col,1.6,0.3);fxRing(q.x,q.z,col,2.6,0.4);fxBurst(rv2,col,22,4);
  if(demon.hp<=0)killDemon();
}
// ---- party blasts: hold the Solid and press tackle (L1 / Q). Fire fireball, earth boulder, air laser, water beam, aether homing bolts.
const BL=[], BLCD={0:0.7,1:1.4,2:0.8,3:1.1,4:1.4};
function blast(W){
  if(!PARTY||W.wpnCD>0||W.downT>0||W.capT>0)return;
  const e=W.elem,col=ELEM_COL[e],fx=Math.sin(W.yaw),fz=Math.cos(W.yaw);
  W.wpnCD=BLCD[e];W.faceLock=0.3;W.mad=Math.min(1,W.mad+0.03);const pw=0.6+0.8*W.magic;W.magic=0; // a blast empties your magic; the fuller it was, the harder it hits
  const o=new THREE.Vector3(W.pos.x+fx*0.6,W.y+1.0,W.pos.z+fz*0.6);
  rumble(W,0.3,0.5,90);W.vel.x-=fx*1.5;W.vel.z-=fz*1.5;W.robeS.v.z+=0.8;
  fxSphere(o,col,0.9,0.18);fxBurst(o,col,14,3);
  const mk=(r)=>{const g=new THREE.Group();g.add(new THREE.Mesh(fxSphGeo,fxMat(col,0.55)));const c=new THREE.Mesh(fxSphGeo,fxMat(0xffffff,0.95));c.scale.setScalar(0.55);g.add(c);g.scale.setScalar(r);g.position.copy(o);scene.add(g);return g;};
  if(e===0||e===1){const sp=e===0?20:11;BL.push({m:mk(e===0?0.5:0.85),p:o.clone(),v:new THREE.Vector3(fx*sp,0,fz*sp),e,r:e===0?0.5:0.85,dmg:(e===0?18:28)*pw,life:1.8,col});}
  else if(e===3){for(let k=-1;k<=1;k++){const a=W.yaw+k*0.45;BL.push({m:mk(0.28),p:o.clone(),v:new THREE.Vector3(Math.sin(a)*14,0.6,Math.cos(a)*14),e,r:0.28,dmg:7*pw,life:2.2,col,home:true});}}
  else{ // air laser / water beam: instant, along where you face
    const wide=e===4,len=wide?18:30,w=wide?1.2:0.28,dmg=(wide?22:11)*pw,maxHits=wide?1:2;
    const end=new THREE.Vector3(o.x+fx*len,o.y,o.z+fz*len);let hits=0;
    if(demon.alive&&!demon.dying){
      const qs=demonParts().map(q=>{const dx=q.x-o.x,dz=q.z-o.z;return {q,d:Math.hypot(dx,dz),perp:Math.abs(dx*fz-dz*fx),fw:dx*fx+dz*fz};}).filter(h=>h.fw>0&&h.fw<len&&h.perp<h.q.r+w*0.5+0.2).sort((a,b)=>a.fw-b.fw);
      for(const h of qs){if(hits>=maxHits)break;hurtDemon(h.q,dmg,col);if(wide)demon.slowT=Math.max(demon.slowT||0,2.5);hits++;if(wide||hits===1)end.set(o.x+fx*h.fw,o.y,o.z+fz*h.fw);}
    }
    fxBeam(o,end,col,w*2.2,0.35);fxBeam(o,end,0xffffff,w,0.28);
    if(wide){fxRing(o.x,o.z,col,3,0.4);fxPillar(o.x,o.z,col,3,0.5,0.35);}
    const n=Math.floor(o.distanceTo(end)/1.2);for(let i=0;i<n;i++){rv2.set(o.x+(end.x-o.x)*i/n,o.y,o.z+(end.z-o.z)*i/n);randDir(rv).multiplyScalar(1.2);spark(rv2,rv,0.4,0.5,i%2?col:0xffffff,2);}
  }
}
function blastTick(dt){
  if(!BL.length)return;const parts=demon.alive&&!demon.dying?demonParts():[];
  for(let i=BL.length-1;i>=0;i--){
    const b=BL[i];b.life-=dt;
    if(b.home&&parts.length){let bq=null,bd=1e9;for(const q of parts){const d=Math.hypot(q.x-b.p.x,q.z-b.p.z);if(d<bd){bd=d;bq=q;}}
      if(bq){const sp=b.v.length(),tx=bq.x-b.p.x,ty=bq.y-b.p.y,tz=bq.z-b.p.z,tl=Math.hypot(tx,ty,tz)||1;b.v.x+=(tx/tl*sp-b.v.x)*Math.min(1,dt*5);b.v.y+=(ty/tl*sp-b.v.y)*Math.min(1,dt*5);b.v.z+=(tz/tl*sp-b.v.z)*Math.min(1,dt*5);}}
    b.p.addScaledVector(b.v,dt);b.m.position.copy(b.p);b.m.scale.setScalar(b.r*(1+Math.sin(time*40+i)*0.12));
    for(let k=0;k<2;k++){randDir(rv).multiplyScalar(0.8);spark(b.p,rv,0.35,0.5+b.r*0.4,k?b.col:0xffffff,2);}
    let hit=null;for(const q of parts){const dx=q.x-b.p.x,dy=q.y-b.p.y,dz=q.z-b.p.z;if(Math.hypot(dx,dy,dz)<q.r+b.r){hit=q;break;}}
    if(hit){
      hurtDemon(hit,b.dmg,b.col);
      if(b.e===0)boomFx(rv.set(hit.x,hit.y,hit.z));
      if(b.e===1){demon.stunT=Math.max(demon.stunT||0,1);fxPillar(hit.x,hit.z,b.col,7,1.4,0.6);fxRing(hit.x,hit.z,b.col,5,0.5);}
      if(b.e===3)for(const o of ALL)o.magic=Math.min(1,o.magic+0.05);
    }
    if(hit||b.life<=0){scene.remove(b.m);b.m.traverse(c=>{if(c.material)c.material.dispose();});BL.splice(i,1);}
  }
}
function fxTick(dt){
  for(let i=fxList.length-1;i>=0;i--){const f=fxList[i];f.t+=dt;if(f.t<0)continue;f.m.visible=true;const u=f.t/f.dur;
    if(u>=1){scene.remove(f.m);f.m.material.dispose();fxList.splice(i,1);}else f.upd(u);}
  blastTick(dt);
  // the specials glow and leave a trail
  if(orb.state==='air'&&orb.special){const c=orb.special==='fire'?(Math.random()<.5?0xff8a4a:0xffd36a):0xff7ac8;for(let i=0;i<4;i++){randDir(rv).multiplyScalar(1.4);spark(orb.p,rv,0.45,0.8,c,2);}orb.flash=Math.max(orb.flash,1.6);}
  for(const W of ALL)if(W.dashFx>0){W.dashFx-=dt;for(let i=0;i<3;i++){rv2.set(W.pos.x+(Math.random()-.5)*0.5,W.y+0.2+Math.random()*1.2,W.pos.z+(Math.random()-.5)*0.5);rv.set(0,0.3,0);spark(rv2,rv,0.5,0.9,i%2?ELEM_COL[2]:0xffffff,1.5);}}
}
function duelAI(W,dt){
  const inp={ix:0,iz:0,run:false},A=W.ai;
  if(!up(W)||duel.over>0){A.holdT=0;W.charging=false;return inp;}
  const tS=PARTY?demonT:foeSummoner(W),holder=orb.state==='held'?orb.holder:null;
  const near=nearestFoe(W),nd=near?hdist(near.pos,W.pos):99;
  let target=null,arrive=0.4;
  if(holder===W){
    A.holdT+=dt;const dS=hdist(W.pos,tS.pos);
    if(PARTY&&W.wpnCD<=0&&demon.alive&&!demon.dying&&dS<13&&Math.random()<dt*0.6){W.yaw=Math.atan2(tS.pos.x+tS.vel.x*0.4-W.pos.x,tS.pos.z+tS.vel.z*0.4-W.pos.z);blast(W);}
    if(W.magic>=1&&!W.charging){const e=W.elem;
      if((e===3&&dS<26)||(e===0&&dS<16)||(e===1&&(PARTY?dS<7:nd<4))||(e===2&&nd<3.5&&!W.summoner)||(e===4&&(PARTY?dS<10:nd<6))){
        if(e!==2)W.yaw=Math.atan2(tS.pos.x-W.pos.x,tS.pos.z-W.pos.z);special(W);return inp;}}
    let blocked=false;if(near&&nd<2.6){const tx=tS.pos.x-W.pos.x,tz=tS.pos.z-W.pos.z,tl=Math.hypot(tx,tz)||1;blocked=((near.pos.x-W.pos.x)*tx+(near.pos.z-W.pos.z)*tz)/(tl*nd)>0.3;}
    if(!W.charging){
      const inRange=!W.summoner&&(PARTY?(dS<14&&(orb.res>=2||A.holdT>2.8)):(dS<13||((orb.res>=CAP_RES||A.holdT>1.5)&&dS<17)));
      if(inRange&&A.holdT>0.2){W.charging=true;W.charge=0;A.shoot=true;A.T=tS;A.goal=0.45+Math.random()*0.4;}
      else if(W.summoner?A.holdT>0.5+Math.random()*0.3:((blocked&&A.holdT>0.5&&W.graceT<=0)||A.holdT>(PARTY?1.0:3.5))){
        const P=bestPass(W);if(P){W.charging=true;W.charge=0;A.shoot=false;A.T=P;A.goal=0.2+Math.random()*0.25;}}
    }
    if(W.charging){W.faceTarget=A.T.pos;W.charge=Math.min(1,W.charge+dt/1.1);
      if(W.charge>=A.goal){if(A.shoot)aiShoot(W,A.T);else aiPass(W,A.T);A.holdT=0;}}
    else if(!W.summoner){
      // carry it toward their summoner, swinging wide of a defender
      W.faceTarget=tS.pos;target=tmp.copy(tS.pos);arrive=9;
      if(near&&nd<5){const tx=tS.pos.x-W.pos.x,tz=tS.pos.z-W.pos.z,tl=Math.hypot(tx,tz)||1,px=-tz/tl,pz=tx/tl,sd=((W.pos.x-near.pos.x)*px+(W.pos.z-near.pos.z)*pz)>=0?1:-1;
        target.set(W.pos.x+tx/tl*4+px*sd*4,0,W.pos.z+tz/tl*4+pz*sd*4);arrive=0.2;}
    }
  }else{
    A.holdT=0;W.faceTarget=orb.p;A.tkCD=Math.max(0,A.tkCD-dt);
    const field=ALL.filter(o=>o.team===W.team&&!o.summoner&&!o.human&&up(o));
    if(PARTY&&!WATCH){ // hold a slot in a loose formation around whoever has the Solid (or you), facing the demon; only move when you drift out of it
      const alive=demon.alive&&!demon.dying,an=(holder||player).pos;W.faceTarget=alive?demon.pos:orb.p;
      let fx=0,fz=-1;if(alive){const dx=demon.pos.x-an.x,dz=demon.pos.z-an.z,dl=Math.hypot(dx,dz)||1;fx=dx/dl;fz=dz/dl;}
      const SL={fwd:[3,-4],midL:[0,-6.5],midR:[0,6.5],back:[-5,0],sum:[-4,3]}[W.role]||[-4,0];
      const f=SL[0]+tactic.v*3,sd=SL[1]+tactic.h*3;
      const sx=an.x+fx*f-fz*sd,sz=an.z+fz*f+fx*sd,ex=sx-W.pos.x,ez=sz-W.pos.z,ed=Math.hypot(ex,ez);
      const dx=W.pos.x-demon.pos.x,dz=W.pos.z-demon.pos.z,dd=Math.hypot(dx,dz)||1;
      if(alive&&dd<3.5)target=tmp.set(W.pos.x+dx/dd*4,0,W.pos.z+dz/dd*4); // too close to the demon: back off
      else if(ed>(A.moving?0.8:2.6)){target=tmp.set(sx,0,sz);arrive=0.8;A.moving=true;}
      else A.moving=false;
      if(alive&&(demon.state==='windup'||demon.state==='strike')&&dd<6.5&&W.grounded&&Math.random()<dt*2.5)W.jumpQ=true;
    }else if(W.summoner){
      target=zoneSpot(W,tmp);
      if(!holder&&hdist(orb.p,W.pos)<6&&!(orb.last===W&&time-orb.lastT<0.45)){target.copy(orb.p);arrive=0.08;}
      if(holder&&holder.team!==W.team){W.faceTarget=holder.pos;target.x=clamp(-holder.pos.x*0.4,-8,8);}
    }else if(!holder){
      // loose: the nearest field wizard goes for it (to where a teammate's pass comes down)
      let spot=orb.p;
      if(orb.state==='air'&&orb.last&&orb.last.team===W.team){const gg=G*cur.grav,h=orb.p.y-0.9,vy=orb.v.y,t=(vy+Math.sqrt(Math.max(0,vy*vy+2*gg*h)))/gg;spot=duelVec.set(orb.p.x+orb.v.x*t,0,orb.p.z+orb.v.z*t);}
      let chaser=null,cd=1e9;for(const o of field){if(o===orb.last&&time-orb.lastT<0.45)continue;const d=hdist(o.pos,spot);if(d<cd){cd=d;chaser=o;}}
      if(W===chaser){target=tmp.copy(spot);if(spot===orb.p&&orb.state==='air')target.addScaledVector(orb.v,0.25);arrive=0.08;}
      else target=zoneSpot(W,tmp);
    }else if(holder.team!==W.team){
      // defend: the nearest presses and tackles, the next cuts off the way to our summoner, the rest hold their zones
      const byD=field.slice().sort((a,b)=>hdist(a.pos,holder.pos)-hdist(b.pos,holder.pos));
      if(W===byD[0]){target=tmp.copy(holder.pos);arrive=0.5;
        if(hdist(W.pos,holder.pos)<2.3&&A.tkCD<=0&&W.lungeCD<=0&&W.grounded&&holder.graceT<=0&&Math.random()<dt*1.5){
          W.yaw=Math.atan2(holder.pos.x-W.pos.x,holder.pos.z-W.pos.z);W.faceLock=0.2;tackle(W);A.tkCD=1.4;}}
      else if(W===byD[1]){const S=ownSummoner(W);target=tmp.set(holder.pos.x+(S.pos.x-holder.pos.x)*0.3,0,holder.pos.z+(S.pos.z-holder.pos.z)*0.3);arrive=0.5;W.faceTarget=holder.pos;}
      else target=zoneSpot(W,tmp);
    }else{
      // a teammate has it: hold your zone, slipping away from your marker
      target=zoneSpot(W,tmp);arrive=0.6;
      if(near&&nd<4){const ax=W.pos.x-near.pos.x,az=W.pos.z-near.pos.z,ad=Math.hypot(ax,az)||1;target.x+=ax/ad*4;target.z+=az/ad*2;}
    }
  }
  if(target)moveTo(W,target,arrive,inp);
  return inp;
}
function showBanner(text,sub,color){bannerEl.innerHTML=text+(sub?'<span>'+sub+'</span>':'');bannerEl.style.color=color;bannerEl.style.opacity=text?'1':'0';}
function duelScore(){if(PARTY){scoreEl.textContent='DEMONS DOWN: '+demon.kills;document.getElementById('mode').textContent='PARTY RELAY';return;}
  scoreEl.textContent='BLUE '+duel.score[0]+' · RED '+duel.score[1]+' · FIRST TO 3';
  document.getElementById('mode').textContent='RED WARD '+foeSummoner(ALL[0]).ward+' · YOUR WARD '+ALL[0].ward;}
function setTactic(v,h){tactic.v=clamp(v,-1,1);tactic.h=clamp(h,-1,1);popup('SHAPE: '+TAC_V[tactic.v+1]+' · '+TAC_H[tactic.h+1],player.pos,'#e8b64a',true);}
// caught! the summoner is pulled in, the Quintessence lands, shakes three times... and clicks shut
function capture(W){
  duel.score[1-W.team]++;duel.over=1;duel.cap={W,t:0,wob:0,clicked:false};
  W.capT=0.001;W.charging=false;W.downT=0;
  if(orb.state==='held')orb.holder=null;
  orb.state='air';orb.last=null;orb.res=0;orb.fast=false;orb.special=null;orb.v.set(0,7,0);orb.w.set(0,0,0);
  for(let i=0;i<40;i++){randDir(rv).multiplyScalar(3+Math.random()*4);spark(orb.p,rv,0.6,0.8,i%2?0xffffff:cur.col,2.5);}
  shake=Math.max(shake,0.3);rumbleAll(0.9,0.9,600);showBanner('');
}
function captureTick(dt){
  const C=duel.cap;C.t+=dt;
  const WOB=[2.0,2.9,3.8];let wz=0;
  WOB.forEach((t0,k)=>{const u=(C.t-t0)/0.45;if(u>0&&u<1){wz=Math.sin(u*Math.PI*3)*0.6*(1-u);
    if(C.wob<=k){C.wob=k+1;rumbleAll(0.3,0.55,140);shake=Math.max(shake,0.07);sparkBurst(orb.p,12,2.4,0.6);orb.flash=Math.max(orb.flash,1.5);}}});
  orbMorph.rotation.z=wz;orb.hop=Math.abs(wz)*0.18;
  if(!C.clicked&&C.t>4.6){C.clicked=true;orbMorph.rotation.z=0;orb.hop=0;
    const col=TEAM_COL[1-C.W.team];
    for(let k=0;k<3;k++)for(let i=0;i<32;i++){const a=i/32*Math.PI*2+k*0.1;rv.set(Math.cos(a)*(3+k*1.6),0.2+k*0.5,Math.sin(a)*(3+k*1.6));spark(orb.p,rv,0.7,0.85,(i+k)%2?0xffffff:col,1.8);}
    for(let i=0;i<24;i++){rv.set((Math.random()-.5)*2,3+Math.random()*4,(Math.random()-.5)*2);spark(orb.p,rv,1.1,0.7,i%3?0xffd36a:0xffffff,0.8,5);}
    orb.flash=6;shake=Math.max(shake,0.35);rumbleAll(1,1,450);
    const s='BLUE '+duel.score[0]+' · RED '+duel.score[1];
    if(duel.score[0]>=3||duel.score[1]>=3){duel.matchOver=true;showBanner(duel.score[0]>=3?'BLUE WINS THE MATCH':'RED WINS THE MATCH',s,duel.score[0]>=3?'#9fb4ff':'#ff8a6a');}
    else if(C.W.team===1)showBanner('GOTCHA! SUMMONER CAPTURED',s,'#ff7ac8');
    else showBanner('YOUR SUMMONER WAS CAPTURED',s,'#ff8a6a');
    duelScore();
  }
  if(C.t>(duel.matchOver?8.5:6.8)){
    duel.cap=null;
    if(duel.matchOver){duel.matchOver=false;duel.score=[0,0];for(const W of ALL){W.mad=0;W.magic=0;}}
    duelReset();
  }
}
let meterT=0;
function duelTick(dt,gp){
  // right stick (or I / K / J / L): flick to change the team's shape
  const rx=gp?gp.rx:0, ry=gp?gp.ry:0;
  if(Math.abs(ry)>0.6){if(!stickLatch.v){stickLatch.v=true;setTactic(tactic.v+(ry<0?1:-1),tactic.h);}}else if(Math.abs(ry)<0.3)stickLatch.v=false;
  if(Math.abs(rx)>0.6){if(!stickLatch.h){stickLatch.h=true;setTactic(tactic.v,tactic.h+(rx>0?1:-1));}}else if(Math.abs(rx)<0.3)stickLatch.h=false;
  aiTac.v=orb.state==='held'?(orb.holder.team===1?1:-1):0;
  // magic builds while you hold it and drains when you don't; madness creeps up all match, faster while holding
  for(const W of ALL){
    W.slowT=Math.max(0,W.slowT-dt);if(W.capT>0)continue;
    const has=orb.state==='held'&&orb.holder===W;
    W.magic=has?Math.min(1,W.magic+dt/3.5):Math.max(0,W.magic-dt/12);
    W.mad=Math.min(1,W.mad+dt*(has?1/40:1/600));
    if(has&&W.mad>0.6&&Math.random()<dt*(W.mad-0.6)*1.2){popup('MADNESS',W.pos,'#b07aff',true);const a=Math.random()*Math.PI*2;knockLoose(W,Math.cos(a),Math.sin(a),3);W.landSquash=0.5;}
    if(W.mad>0.5&&Math.random()<dt*W.mad*6){rv2.set(W.pos.x+(Math.random()-.5)*0.6,W.y+1.3,W.pos.z+(Math.random()-.5)*0.6);rv.set(0,0.8,0);spark(rv2,rv,0.6,0.35,0x7a3aff,1);}
    if(has&&W.magic>=1&&Math.random()<dt*14){randDir(rv).multiplyScalar(1.2);spark(orb.p,rv,0.4,0.45,ELEM_COL[W.elem],2);}
    if(W.slowT>0&&Math.random()<dt*8){rv2.set(W.pos.x,0.1,W.pos.z);rv.set((Math.random()-.5)*1.5,0.6,(Math.random()-.5)*1.5);spark(rv2,rv,0.4,0.35,0xe4f4ff,2);}
  }
  if(duel.cap)captureTick(dt);
  youMark.visible=!WATCH&&player.capT<=0;youMark.position.set(player.pos.x,player.y+(player.summoner?2.1:1.75)+Math.sin(time*5)*0.06,player.pos.z);youMark.rotation.y+=dt*3;
  if(PARTY){for(const W of ALL)W.wpnCD=Math.max(0,W.wpnCD-dt);
  }
  fxTick(dt);
  if(topMad){topMad.style.width=(player.mad*100).toFixed(0)+'%';topMag.style.width=(player.magic*100).toFixed(0)+'%';topMag.style.background='#'+new THREE.Color(ELEM_COL[player.elem]).getHexString();}
  if(youRing){youRing.visible=!WATCH&&player.capT<=0;youRing.position.set(player.pos.x,0.03,player.pos.z);const k=1+Math.sin(time*6)*0.06;youRing.scale.set(k,k,1);
    const nc=orb.state==='held'&&orb.holder===player?null:switchCandidate();nextRing.visible=!!nc&&!WATCH;if(nc){nextRing.position.set(nc.pos.x,0.03,nc.pos.z);const k2=1+Math.sin(time*9)*0.1;nextRing.scale.set(k2,k2,1);}}
  meterT-=dt;if(meterT<=0&&!WATCH){meterT=0.1;const P=player,c='#'+new THREE.Color(ELEM_COL[P.elem]).getHexString();
    meterEl.innerHTML=ELEM_NAME[P.elem]+' · '+ROLE_NAME[P.role]+'<div class="bar"><i style="width:'+(P.magic*100).toFixed(0)+'%;background:'+c+'"></i></div>'+(P.magic>=1?'SPECIAL READY · TRIANGLE':'MAGIC')+
      '<div class="bar"><i style="width:'+(P.mad*100).toFixed(0)+'%;background:#7a3aff"></i></div>MADNESS<span>SHAPE: '+TAC_V[tactic.v+1]+' · '+TAC_H[tactic.h+1]+'</span>';}
}
function duelReset(){
  ALL.forEach(W=>{const R=ROLES.find(r=>r.role===W.role),s=W.team===0?1:-1;
    W.pos.set(R.x,0,s*Math.max(R.d,4));W.graceT=0;W.slowT=0;W.magic=0;if(W.summoner){W.ward=WARD;showWard(W);}W.vel.set(0,0,0);W.y=0;W.vy=0;W.grounded=true;W.downT=0;W.tilt=0;W.tiltV=0;
    W.charging=false;W.capT=0;W.root.scale.setScalar(1);W.root.visible=true;W.disc.visible=true;W.yaw=W.team?0:Math.PI;W.ai.holdT=0;});
  orb.state='ground';orb.holder=null;orb.last=null;orb.res=0;orb.fast=false;orb.special=null;orb.p.set(0,0.4,0);orb.v.set(0,0,0);orb.w.set(0,0,0);orb.groundT=0;settleTarget();
  orbMorph.rotation.z=0;rv.set(0,0,0);spawnPuffs(12,2.2,rv,0.9);
  duel.over=0;showBanner('');switchTo(ALL.find(W=>W.team===0&&W.role===(PARTY?'sum':'fwd')));duelScore();
}
let arenaRing=null, youMark=null, meterEl=null, youRing=null, nextRing=null, topMad=null, topMag=null;
if(DUEL){
  arenaRing=new THREE.Mesh(new THREE.RingGeometry(ARENA_R-0.1,ARENA_R+0.1,120),new THREE.MeshBasicMaterial({color:0x4a4f8e,transparent:true,opacity:0.8,side:THREE.DoubleSide,depthWrite:false}));
  arenaRing.visible=!PARTY;arenaRing.rotation.x=-Math.PI/2;arenaRing.position.y=0.004;scene.add(arenaRing);
  youMark=new THREE.Mesh(new THREE.ConeGeometry(0.13,0.26,3),new THREE.MeshBasicMaterial({color:0xffffff}));youMark.rotation.x=Math.PI;scene.add(youMark);
  document.body.classList.add('duel');
  const mkRing=(c,o)=>{const m=new THREE.Mesh(new THREE.RingGeometry(0.62,0.78,40),new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:o,side:THREE.DoubleSide,depthWrite:false}));m.rotation.x=-Math.PI/2;m.visible=false;scene.add(m);return m;};
  youRing=mkRing(0xffffff,0.95);nextRing=mkRing(0xffd23f,0.6);
  const tm=document.createElement('div');tm.id='topMeters';tm.innerHTML='<div class="tb"><i id="tMad" style="background:#7a3aff"></i></div><div class="tb"><i id="tMag"></i></div>';document.body.appendChild(tm);topMad=document.getElementById('tMad');topMag=document.getElementById('tMag');
  meterEl=document.createElement('div');meterEl.id='duelMeters';document.body.appendChild(meterEl);
  addEventListener('keydown',e=>{if(e.repeat)return;if(e.code==='KeyI')setTactic(tactic.v+1,tactic.h);else if(e.code==='KeyK')setTactic(tactic.v-1,tactic.h);else if(e.code==='KeyJ')setTactic(tactic.v,tactic.h-1);else if(e.code==='KeyL')setTactic(tactic.v,tactic.h+1);});
  document.querySelector('.hud h1').textContent=PARTY?'VOID WIZARD · PARTY':'VOID WIZARD · DUEL';
  document.getElementById('tip').textContent='5 a side. You play whoever on blue has the Quintessence; Triangle / F takes over the wizard nearest it. Press catch to receive or pick it up. It turns into the element of whoever holds it. Holding it fills magic (Triangle for a special) but feeds madness. Right stick / I J K L: press, defend, shift left or right. Hit the red summoner to break its 5-sided ward, then capture it.';
  if(PARTY)document.getElementById('tip').textContent='You and four wizards (the summoner plus fire, water, air and earth) against the demon. Catch the Solid (it takes your element), pass it on, and the more different elements it passes through, the harder it hits. Passing fills magic: Triangle for a special. Throw it anywhere and catches are automatic. Press Triangle / F with empty hands to become the wizard nearest where the Solid is or will land (gold ring). Holding the Solid, L1 / Q fires your blast (fireball, boulder, laser, beam or homing bolts); it empties your magic, and the fuller it was the harder it hits. Beating the demon clears madness for the whole party. Top right: madness (purple) and magic. White ring is you; gold ring is who you become when you press Triangle.';
  const ml=document.getElementById('modeLink');if(PARTY){ml.textContent='TRY THE 2V2 DUEL';ml.href='?duel';}else{ml.textContent='BACK TO THE DEMON';ml.href='?';}
}

resize();
// ---- the demon: a giant void centipede. Its body follows the exact path of its head.
const SEG_N=Math.round(DM('segments',14)), SEG_GAP=0.52, DEMON_HP=DM('hp',200);
const demon={g:new THREE.Group(),body:new THREE.Group(),pos:new THREE.Vector3(),vel:new THREE.Vector3(),yaw:0,alive:false,
  spawnT:2.5,state:'walk',atkT:0,cd:0,flash:0,rear:0,rearV:0,scale:0,kills:0,hp:DEMON_HP,segs:[],pinch:0.3,
  aimObj:{pos:new THREE.Vector3(),vel:new THREE.Vector3()}};
scene.add(demon.g);demon.g.add(demon.body);demon.g.visible=false;
const demonT={pos:demon.pos,vel:demon.vel,y:0.6,summoner:true,ward:0}; // what the party's AI aims at in ?party

const plateCol=0x261b3d, rimCol=0x4a3870, legCol=0xd9d0e6;
const headMat=toon(plateCol), boneMat=toon(0xe6dcc8), rimMat=toon(rimCol), legMat=toon(legCol);
const headMats=[headMat,boneMat];
const blackMat=new THREE.MeshBasicMaterial({color:0x000000});
const spotMat=new THREE.MeshBasicMaterial({color:0xff8a3a});
demon.antennae=[];
{ const B=demon.body;
  const shell=new THREE.Mesh(new THREE.SphereGeometry(0.5,16,12),headMat);shell.position.set(0,0.55,0);shell.scale.set(1.0,0.55,0.95);B.add(shell);
  const rim=new THREE.Mesh(new THREE.SphereGeometry(0.5,16,12),rimMat);rim.position.set(0,0.48,-0.02);rim.scale.set(1.08,0.42,1.0);B.add(rim);
  const face=new THREE.Mesh(new THREE.SphereGeometry(0.26,16,12),boneMat);face.position.set(0,0.6,0.4);face.scale.set(0.95,1.05,0.5);B.add(face);
  const brow=new THREE.Mesh(new THREE.SphereGeometry(0.28,12,8),headMat);brow.position.set(0,0.82,0.33);brow.scale.set(1.2,0.32,0.6);B.add(brow);
  demon.eyeMat=new THREE.MeshBasicMaterial({color:0xffb040});demon.eyes=[];
  for(const sx of [-1,1]){
    const sock=new THREE.Mesh(new THREE.SphereGeometry(0.066,10,8),blackMat);sock.position.set(sx*0.1,0.66,0.52);sock.scale.set(1,0.75,0.45);B.add(sock);
    const pup=new THREE.Mesh(new THREE.SphereGeometry(0.024,8,6),demon.eyeMat);pup.position.set(sx*0.1,0.655,0.551);B.add(pup);demon.eyes.push(pup);
  }
  const mouth=new THREE.Mesh(new THREE.SphereGeometry(0.052,10,6),blackMat);mouth.position.set(0,0.5,0.52);mouth.scale.set(1.7,0.28,0.35);B.add(mouth);
  for(const sx of [-1,1]){ // antlers
    const g=new THREE.Group();g.position.set(sx*0.2,0.86,0.2);g.rotation.set(-0.6,0,-sx*0.55);B.add(g);
    const beam=new THREE.CylinderGeometry(0.02,0.05,0.75,6);beam.translate(0,0.375,0);g.add(new THREE.Mesh(beam,boneMat));
    const tip=new THREE.Group();tip.position.y=0.73;tip.rotation.set(-0.5,0,-sx*0.2);g.add(tip);
    const beam2=new THREE.CylinderGeometry(0.011,0.022,0.42,6);beam2.translate(0,0.21,0);tip.add(new THREE.Mesh(beam2,boneMat));
    for(const [y,ang,len] of [[0.28,0.9,0.3],[0.52,0.75,0.26]]){
      const tg=new THREE.CylinderGeometry(0.008,0.02,len,5);tg.translate(0,len/2,0);
      const t=new THREE.Mesh(tg,boneMat);t.position.y=y;t.rotation.set(0.4,0,sx*ang);g.add(t);
    }
  }
  // long whip antennae, swept forward and swaying
  for(const sx of [-1,1]){
    const root=new THREE.Group();root.position.set(sx*0.16,0.62,0.48);B.add(root);
    let parent=root;const parts=[];
    for(let k=0;k<5;k++){
      const seg=new THREE.Group();seg.position.z=k?0.3:0;parent.add(seg);
      const cg=new THREE.CylinderGeometry(0.006,0.014,0.3,4);cg.rotateX(Math.PI/2);cg.translate(0,0,0.15);
      seg.add(new THREE.Mesh(cg,legMat));parts.push(seg);parent=seg;
    }
    root.rotation.set(-0.35,sx*0.45,0);demon.antennae.push({root,parts,sx});
  }
  // forcipules: hooked jaws under the face
  demon.pincers=[];
  for(const sx of [-1,1]){
    const g=new THREE.Group();g.position.set(sx*0.2,0.4,0.36);B.add(g);
    const a=new THREE.CylinderGeometry(0.03,0.055,0.45,6);a.translate(0,0.225,0);
    const m1=new THREE.Mesh(a,rimMat);m1.rotation.x=Math.PI/2;g.add(m1);
    const hook=new THREE.Group();hook.position.z=0.43;hook.rotation.y=-sx*1.15;g.add(hook);
    const b=new THREE.CylinderGeometry(0.007,0.03,0.36,6);b.translate(0,0.18,0);
    const m2=new THREE.Mesh(b,boneMat);m2.rotation.x=Math.PI/2;hook.add(m2);
    g.userData.side=sx;demon.pincers.push(g);
  }
}
// legs live in world space so feet stay planted while the body slides over them
const legGroup=new THREE.Group();scene.add(legGroup);legGroup.visible=false;
const femurGeo=new THREE.CylinderGeometry(0.018,0.03,1,5);femurGeo.translate(0,0.5,0);
const tibiaGeo=new THREE.CylinderGeometry(0.005,0.02,1,5);tibiaGeo.translate(0,0.5,0);
const kneeGeo=new THREE.SphereGeometry(0.03,6,5);
for(let i=0;i<SEG_N;i++){
  const w=1-0.4*i/(SEG_N-1); // tapers toward the tail
  const S={i,w,g:new THREE.Group(),pos:new THREE.Vector3(),yaw:0,flash:0,legs:[]};
  S.mat=toon(plateCol);
  const plate=new THREE.Mesh(new THREE.SphereGeometry(0.5,14,10),S.mat);plate.position.y=0.44;plate.scale.set(1.0*w,0.32,0.62);S.g.add(plate);
  const rim=new THREE.Mesh(new THREE.SphereGeometry(0.5,14,10),rimMat);rim.position.y=0.38;rim.scale.set(1.1*w,0.26,0.7);S.g.add(rim);
  for(const sx of [-1,1]){const sp=new THREE.Mesh(new THREE.SphereGeometry(0.032,6,5),spotMat);sp.position.set(sx*0.4*w,0.45,0);S.g.add(sp);}
  const legScale=0.8+0.35*(i/(SEG_N-1)); // rear legs are longer and spindlier, like a house centipede
  for(const side of [-1,1]){
    const L={side,hip:new THREE.Vector3(side*0.42*w,0.38,0),rest:new THREE.Vector3(side*(1.12+0.3*(i/(SEG_N-1))),0,0.12),
      A:0.82*legScale,B:1.08*legScale,
      foot:new THREE.Vector3(),from:new THREE.Vector3(),to:new THREE.Vector3(),t:0,stepping:false,
      femur:new THREE.Mesh(femurGeo,legMat),tibia:new THREE.Mesh(tibiaGeo,legMat),knee:new THREE.Mesh(kneeGeo,legMat)};
    legGroup.add(L.femur,L.tibia,L.knee);S.legs.push(L);
  }
  if(i===SEG_N-1)for(const sx of [-1,1]){ // long trailing tail legs
    const tg=new THREE.CylinderGeometry(0.005,0.022,1.3,5);tg.rotateX(-Math.PI/2);tg.translate(0,0,-0.65);
    const t=new THREE.Mesh(tg,legMat);t.position.set(sx*0.15,0.4,-0.1);t.rotation.set(-0.25,sx*0.35,0);S.g.add(t);
  }
  scene.add(S.g);S.g.visible=false;demon.segs.push(S);
}
demon.disc=glowDisc(0x8a5aff,3.2,0);
demon.light=new THREE.PointLight(0xffa040,0,5,2);demon.light.position.set(0,0.8,0.8);demon.g.add(demon.light);
const warnG=new THREE.Group(); // (kept for the render-layer list)
const hpBar=new THREE.Group();scene.add(hpBar);hpBar.visible=false;
const hpBg=new THREE.Mesh(new THREE.PlaneGeometry(1.14,0.13),new THREE.MeshBasicMaterial({color:0x1a0a12,depthTest:false,transparent:true}));
const hpFgGeo=new THREE.PlaneGeometry(1.06,0.07);hpFgGeo.translate(0.53,0,0);
const hpFg=new THREE.Mesh(hpFgGeo,new THREE.MeshBasicMaterial({color:0xff5a3a,depthTest:false,transparent:true}));hpFg.position.set(-0.53,0,0.001);
hpBg.renderOrder=5;hpFg.renderOrder=6;hpBar.add(hpBg,hpFg);
const scoreEl=document.getElementById('score');

const lH=new THREE.Vector3(),lD=new THREE.Vector3(),lK=new THREE.Vector3(),lF=new THREE.Vector3(),lP=new THREE.Vector3(),lO=new THREE.Vector3(),lI=new THREE.Vector3();
function placeSeg(m,a,b,thick){m.position.copy(a);lD.subVectors(b,a);const len=lD.length()||0.001;m.quaternion.setFromUnitVectors(UP,lD.divideScalar(len));m.scale.set(thick,len,thick);}
function segCenter(S,out){return out.set(S.pos.x,0.42*demon.scale+S.g.position.y,S.pos.z);}
function headCenter(out){if(bossHook)return bossHook.mouth(out);out.set(0,0.55,0.05);return demon.body.localToWorld(out);}
// the nearest part of the body to a wizard, for aiming
function demonPartAlong(W,dx,dz,cone){
  const sp=Math.hypot(demon.vel.x,demon.vel.z);let best=null,bestAng=cone;
  const consider=(x,y,z,vx,vz)=>{const bx=x-W.pos.x,bz=z-W.pos.z,bd=Math.hypot(bx,bz);if(bd<0.6||bd>28)return;
    const ang=Math.acos(clamp((dx*bx+dz*bz)/bd,-1,1));if(ang<bestAng){bestAng=ang;best=[x,y,z,vx,vz];}};
  if(bossHook)for(const q of bossHook.parts())consider(q.x,q.y,q.z,0,0);
  else{headCenter(lI);consider(lI.x,lI.y,lI.z,demon.vel.x,demon.vel.z);
  for(const S of demon.segs){segCenter(S,lI);consider(lI.x,lI.y,lI.z,Math.sin(S.yaw)*sp,Math.cos(S.yaw)*sp);}}
  if(!best)return null;
  demon.aimObj.pos.set(best[0],best[1],best[2]);demon.aimObj.vel.set(best[3],0,best[4]);return demon.aimObj;
}
function demonAim(W){
  if(bossHook){let b=null,bd=1e9;for(const q of bossHook.parts()){const d=Math.hypot(q.x-W.pos.x,q.z-W.pos.z)-(q.weak?2:0);if(d<bd){bd=d;b=q;}}if(b)demon.aimObj.pos.set(b.x,b.y,b.z);demon.aimObj.vel.set(0,0,0);return demon.aimObj;}
  let best=null,bd=hdist(demon.pos,W.pos);
  for(const S of demon.segs){const d=hdist(S.pos,W.pos);if(d<bd){bd=d;best=S;}}
  if(best)segCenter(best,demon.aimObj.pos);else headCenter(demon.aimObj.pos);
  return demon.aimObj;
}
function demonNearest(p){
  if(bossHook){let bd=1e9,bx=demon.pos.x,bz=demon.pos.z;for(const q of bossHook.parts()){const d=Math.max(0.01,Math.hypot(q.x-p.x,q.z-p.z)-q.r+0.8);if(d<bd){bd=d;bx=q.x;bz=q.z;}}return {d:bd,x:bx,z:bz};}
  let bd=hdist(demon.pos,p),bx=demon.pos.x,bz=demon.pos.z;
  for(const S of demon.segs){const d=hdist(S.pos,p);if(d<bd){bd=d;bx=S.pos.x;bz=S.pos.z;}}
  return {d:bd,x:bx,z:bz};
}
// the head leaves a trail; each segment sits a fixed distance back along it
const trail=[];
function trailPoint(D,out){
  let px=demon.pos.x,pz=demon.pos.z,acc=0;
  for(let k=0;k<trail.length;k++){
    const q=trail[k],l=Math.hypot(q.x-px,q.z-pz);
    if(acc+l>=D&&l>0){const t=(D-acc)/l;return out.set(px+(q.x-px)*t,0,pz+(q.z-pz)*t);}
    acc+=l;px=q.x;pz=q.z;
  }
  // ran off the end of the trail: continue straight back
  const fx=-Math.sin(demon.yaw),fz=-Math.cos(demon.yaw);
  return out.set(px+fx*(D-acc),0,pz+fz*(D-acc));
}
function recordTrail(){
  const h=trail[0];
  if(!h||Math.hypot(h.x-demon.pos.x,h.z-demon.pos.z)>0.05)trail.unshift({x:demon.pos.x,z:demon.pos.z});
  const need=(SEG_N+2)*SEG_GAP*Math.max(0.3,demon.scale)+1;
  let acc=0,px=demon.pos.x,pz=demon.pos.z;
  for(let k=0;k<trail.length;k++){acc+=Math.hypot(trail[k].x-px,trail[k].z-pz);px=trail[k].x;pz=trail[k].z;if(acc>need){trail.length=k+1;break;}}
}

function spawnDemon(){
  if(bossHook){bossHook.spawn();return;}
  const a=Math.random()*Math.PI*2, r=13+Math.random()*4;
  demon.pos.set(player.pos.x+Math.cos(a)*r,0,player.pos.z+Math.sin(a)*r);
  demon.yaw=Math.atan2(player.pos.x-demon.pos.x,player.pos.z-demon.pos.z);
  demon.hp=DEMON_HP*MOD.hp;demon.alive=true;demon.scale=0.05;demon.state='walk';demon.cd=1.4;demon.vel.set(0,0,0);
  trail.length=0;
  const fx=Math.sin(demon.yaw),fz=Math.cos(demon.yaw);
  for(let k=1;k<=80;k++)trail.push({x:demon.pos.x-fx*k*0.12,z:demon.pos.z-fz*k*0.12});
  demon.segs.forEach((S,i)=>{trailPoint((i+1)*SEG_GAP*0.05,S.pos);S.g.visible=true;
    for(const L of S.legs){L.stepping=false;L.foot.set(S.pos.x,0,S.pos.z);L.femur.visible=L.tibia.visible=L.knee.visible=true;}});
  demon.g.visible=true;legGroup.visible=true;
  rv2.set(demon.pos.x,0,demon.pos.z);spawnPuffs(16,2.8,rv2,1.4);
  for(let i=0;i<24;i++){rv.set((Math.random()-.5)*3,2+Math.random()*4,(Math.random()-.5)*3);rv2.set(demon.pos.x,0.3,demon.pos.z);spark(rv2,rv,0.5,0.7,i%2?0xffa040:0x8a5aff,2);}
}
function killDemon(){
  if(demon.dying)return;
  if(PARTY)for(const W of ALL){W.mad=0;rv2.set(W.pos.x,W.y+0.9,W.pos.z);fxBurst(rv2,0xb07aff,26,3);fxRing(W.pos.x,W.pos.z,0xb07aff,2.5,0.7);fxPillar(W.pos.x,W.pos.z,0xb07aff,6,0.6,0.8);}
  demon.dying=true;demon.dieT=0;rumbleAll(0.6,0.7,900);demon.dieNext=SEG_N-1;demon.kills++;FX.emit('demonDown');scoreEl.textContent='DEMONS DOWN: '+demon.kills;
  hpBar.visible=false;shake=Math.max(shake,0.25);
}
const DUST=[0x8a6ad0,0xd9d0e6,0x5a4690,0xffa040];
function dustFrom(at,n,spread){
  for(let i=0;i<n;i++){
    rv2.set(at.x+(Math.random()-.5)*spread,at.y+(Math.random()-.5)*0.4,at.z+(Math.random()-.5)*spread);
    rv.set((Math.random()-.5)*1.6,0.6+Math.random()*1.8,(Math.random()-.5)*1.6);
    spark(rv2,rv,1.1+Math.random()*0.9,0.4+Math.random()*0.45,DUST[i%DUST.length===3&&Math.random()<0.6?0:i%DUST.length],1.2,-0.4);
  }
}
// called each frame while it's coming apart, tail first, then the head
function updateDying(dt){
  demon.dieT+=dt;demon.vel.multiplyScalar(Math.exp(-6*dt));
  demon.flash=0.4+Math.sin(time*30)*0.3;for(const m of headMats)m.emissive.setRGB(demon.flash,demon.flash,demon.flash);
  demon.light.intensity=Math.max(0,demon.light.intensity-dt*2);
  while(demon.dieNext>=0&&demon.dieT>(SEG_N-1-demon.dieNext)*0.07){
    const S=demon.segs[demon.dieNext];segCenter(S,lO);dustFrom(lO,34,0.8*S.w);
    S.g.visible=false;for(const L of S.legs){L.femur.visible=L.tibia.visible=L.knee.visible=false;}
    demon.dieNext--;
  }
  for(const S of demon.segs)if(S.g.visible){S.flash=0.5+Math.sin(time*30+S.i)*0.4;S.mat.emissive.setRGB(S.flash,S.flash,S.flash);}
  if(demon.dieNext<0&&!demon.headGone&&demon.dieT>SEG_N*0.07+0.1){
    demon.headGone=true;headCenter(lO);dustFrom(lO,60,0.9);
    demon.g.visible=false;legGroup.visible=false;demon.light.intensity=0;
  }
  if(demon.headGone&&demon.dieT>SEG_N*0.07+0.4){demon.alive=false;demon.dying=false;demon.headGone=false;demon.spawnT=DM('respawn',3);}
}
function stepLegs(S,sc,dt,moveX,moveZ){
  for(const L of S.legs){
    const A=L.A*sc,Bl=L.B*sc, thr=0.55*sc;
    lI.copy(L.rest);S.g.localToWorld(lI);lI.y=0;
    if(L.stepping){
      L.t+=dt/0.13;const u=Math.min(1,L.t), e=u*u*(3-2*u);
      L.foot.lerpVectors(L.from,L.to,e);L.foot.y=Math.sin(u*Math.PI)*0.38*sc;
      if(u>=1){L.stepping=false;L.foot.copy(L.to);}
    }else{
      const prev=demon.segs[S.i-1], other=S.legs[0]===L?S.legs[1]:S.legs[0];
      const prevBusy=prev&&prev.legs[(L.side+1)/2].stepping;
      if(L.foot.distanceTo(lI)>thr&&!other.stepping&&(!prevBusy||L.foot.distanceTo(lI)>thr*1.8)){
        // land the foot well ahead so each stride is long
        L.from.copy(L.foot);L.to.copy(lI);L.to.x+=moveX*thr*0.95;L.to.z+=moveZ*thr*0.95;L.t=0;L.stepping=true;
      }
    }
    lH.copy(L.hip);S.g.localToWorld(lH);
    lD.subVectors(L.foot,lH);let d=lD.length();
    d=clamp(d,Math.abs(A-Bl)+0.01,A+Bl-0.01);lD.normalize();
    lO.set(lH.x-S.pos.x,0,lH.z-S.pos.z).normalize().multiplyScalar(0.2).add(UP);
    lP.copy(lO).addScaledVector(lD,-lO.dot(lD)).normalize();
    const a=(A*A-Bl*Bl+d*d)/(2*d), h=Math.sqrt(Math.max(0,A*A-a*a));
    lK.copy(lH).addScaledVector(lD,a).addScaledVector(lP,h);
    lF.copy(lH).addScaledVector(lD,d);
    placeSeg(L.femur,lH,lK,sc);placeSeg(L.tibia,lK,lF,sc);L.knee.position.copy(lK);L.knee.scale.setScalar(sc);
  }
}
// a sideways flick of the head that sends the solid flying off across the floor
function swatOrb(){
  // flings it away from the wizards, off to one side of its head
  const cxp=PARTY||ALL.length>2?crewX():buddy.human||hdist(player.pos,buddy.pos)<14?(player.pos.x+buddy.pos.x)/2:player.pos.x, czp=PARTY||ALL.length>2?crewZ():buddy.human||hdist(player.pos,buddy.pos)<14?(player.pos.z+buddy.pos.z)/2:player.pos.z;
  const side=Math.random()<0.5?-1:1, a=Math.atan2(orb.p.x-cxp,orb.p.z-czp)+side*(0.2+Math.random()*0.35);
  orb.state='air';orb.holder=null;orb.last=null;orb.touched=false;orb.fast=false;orb.bowl=false;orb.oop=false;
  orb.v.set(Math.sin(a)*19,10,Math.cos(a)*19);randDir(orb.w).multiplyScalar(16);
  orb.p.y=Math.max(orb.p.y,0.5);
  if(orb.res>0){orb.res=0;fizzle();}
  demon.sway=side*0.8;demon.pinch=-0.2;demon.flash=0.3;
  demon.mode='prowl';demon.modeT=2+Math.random()*2;demon.swatCD=7+Math.random()*4;
  demon.orbitA=Math.atan2(demon.pos.z-player.pos.z,demon.pos.x-player.pos.x);demon.orbitDir=-side;
  for(let i=0;i<22;i++){randDir(rv);rv.x+=Math.sin(a);rv.z+=Math.cos(a);rv.multiplyScalar(2.5+Math.random()*2.5);spark(orb.p,rv,0.35,0.6,i%2?0xffffff:cur.col,3);}
  rv.set(orb.p.x,0,orb.p.z);spawnPuffs(8,2,rv,0.9);
  shake=Math.max(shake,0.12);rumbleAll(0.4,0.5,140,orb.p,10);
}
function updateDemon(dt){
  if(bossHook){bossHook.update(dt);return;}
  if(demon.dying){updateDying(dt);return;}
  if(!demon.alive){
    demon.disc.material.opacity=Math.max(0,demon.disc.material.opacity-dt*2);
    demon.spawnT-=dt;if(demon.spawnT<=0)spawnDemon();
    return;
  }
  demon.scale=Math.min(MOD.demon,demon.scale+dt*1.2);
  // whoever has the solid is the target; if it's loose, the closest wizard still standing
  let T;
  if(orb.state==='held')T=orb.holder;
  else if(PARTY||ALL.length>2){T=ALL.reduce((b,w)=>hdist(demon.pos,w.pos)<hdist(demon.pos,b.pos)?w:b,ALL[0]);}
  else T=hdist(demon.pos,player.pos)<hdist(demon.pos,buddy.pos)?player:buddy;
  if(T.downT>0){const o=PARTY||ALL.length>2?ALL.find(w=>w.downT<=0):(T===player?buddy:player);if(o&&o.downT<=0)T=o;}
  const dx=T.pos.x-demon.pos.x,dz=T.pos.z-demon.pos.z,d=Math.hypot(dx,dz)||0.001;
  // steer with a limited turning speed, so it sweeps around in wide curves instead of coiling up
  const steerTo=(gx,gz,maxRate,wig)=>{const ty=Math.atan2(gx-demon.pos.x,gz-demon.pos.z)+wig;let dd=ty-demon.yaw;dd=Math.atan2(Math.sin(dd),Math.cos(dd));demon.yaw+=clamp(dd*3,-maxRate,maxRate)*dt;};
  const steer=(maxRate,wig)=>steerTo(T.pos.x,T.pos.z,maxRate,wig);
  // prowl: circle around the wizards, weaving; hunt: go for whoever has the solid
  if(demon.mode===undefined){demon.mode='prowl';demon.modeT=3;demon.orbitA=0;demon.orbitDir=1;}
  demon.modeT-=dt;
  const cX=PARTY||ALL.length>2?crewX():buddy.human||hdist(player.pos,buddy.pos)<14?(player.pos.x+buddy.pos.x)/2:player.pos.x;
  const cZ=PARTY||ALL.length>2?crewZ():buddy.human||hdist(player.pos,buddy.pos)<14?(player.pos.z+buddy.pos.z)/2:player.pos.z;
  if(demon.state==='walk'&&demon.modeT<=0){
    if(demon.mode==='prowl'){demon.mode='hunt';demon.modeT=4+Math.random()*2;}
    else{demon.mode='prowl';demon.modeT=2.5+Math.random()*2.5;demon.orbitA=Math.atan2(demon.pos.z-cZ,demon.pos.x-cX);demon.orbitDir=Math.random()<0.5?-1:1;}
  }
  demon.stunT=Math.max(0,(demon.stunT||0)-dt);demon.slowT=Math.max(0,(demon.slowT||0)-dt);
  if(demon.stunT>0){demon.sway=Math.sin(time*14)*0.25*demon.stunT;if(Math.random()<0.4){headCenter(lO);lO.y+=0.6;rv.set((Math.random()-.5)*1.2,0.6,(Math.random()-.5)*1.2);spark(lO,rv,0.4,0.35,0xffd36a,1);}}
  if(demon.slowT>0&&Math.random()<0.5){const S=demon.segs[Math.floor(Math.random()*demon.segs.length)];segCenter(S,lO);rv.set((Math.random()-.5)*0.6,0.4+Math.random()*0.6,(Math.random()-.5)*0.6);spark(lO,rv,0.6,0.35,Math.random()<0.5?0xe4f4ff:0x9fd8ff,1);}
  demon.cd=Math.max(0,demon.cd-dt);demon.swatCD=Math.max(0,(demon.swatCD===undefined?4:demon.swatCD)-dt);
  // a loose solid lying around? sometimes it goes for it and swats it away
  const loose=cur.name!=='cube'&&(orb.state==='ground'||(orb.state==='air'&&orb.touched&&orb.v.length()<3));
  if(demon.state==='walk'&&demon.mode!=='swat'&&loose&&demon.swatCD<=0&&hdist(demon.pos,orb.p)<12&&Math.random()<dt*0.7){demon.mode='swat';demon.modeT=4;}
  if(demon.mode==='swat'&&!loose){demon.mode='hunt';demon.modeT=3;}
  let want=0, rearGoal=0, pinchGoal=0.3+Math.sin(time*7)*0.1;
  const ahead=(dx*Math.sin(demon.yaw)+dz*Math.cos(demon.yaw))/d;
  if(demon.state==='walk'){
    if(demon.mode==='prowl'){
      demon.orbitA+=dt*0.55*demon.orbitDir;
      steerTo(cX+Math.cos(demon.orbitA)*7,cZ+Math.sin(demon.orbitA)*7,2.6,Math.sin(time*2.6)*0.6);want=1;
    }else if(demon.mode==='swat'){
      steerTo(orb.p.x,orb.p.z,2.8,Math.sin(time*2.4)*0.15);want=1;
      headCenter(lO);
      const ox=orb.p.x-lO.x,oz=orb.p.z-lO.z,od=Math.hypot(ox,oz)||1,fw=(ox*Math.sin(demon.yaw)+oz*Math.cos(demon.yaw))/od;
      if(od<1.35&&fw>0.3)swatOrb();
    }else{steer(2.4,Math.sin(time*2.4)*0.4);want=d>1.8?1:0.35;}
    if(demon.state==='walk')demon.sway=(demon.sway||0)*Math.exp(-7*dt);
    if(!(demon.stunT>0)&&demon.mode!=='swat'&&d<3.6&&ahead>0.8&&demon.cd<=0&&T.downT<=0&&demon.scale>=MOD.demon){demon.state='windup';demon.atkT=WINDUP;demon.kind='lunge';rumbleAll(0.25,0.15,WINDUP*1000,demon.pos,10);want=0;}
    else if(!(demon.stunT>0)&&demon.mode==='hunt'&&d>4.5&&d<11&&ahead>0.85&&demon.cd<=0&&T.downT<=0&&demon.scale>=MOD.demon&&Math.random()<dt*0.9){demon.state='windup';demon.atkT=WINDUP;demon.kind='spit';rumbleAll(0.2,0.1,WINDUP*1000,demon.pos,14);demon.spitAt=T;want=0;}
  }else if(demon.state==='windup'){ // rears up high, sways, jaws wide, embers swirl into its mouth; then hangs, dead still
    const hang=demon.atkT<0.22;
    if(!hang)steer(1.4,0);demon.atkT-=dt;rearGoal=1.5;pinchGoal=1.2;
    const k=Math.min(1,1-(demon.atkT-0.22)/(WINDUP-0.22));
    demon.sway=hang?demon.sway*Math.exp(-14*dt):Math.sin(time*7)*0.32*k;
    shake=Math.max(shake,0.015+k*0.03);
    headCenter(lO);lO.y+=0.1;
    for(let i=0;i<3;i++){
      if(Math.random()>0.35+k*0.65)continue;
      randDir(rv).multiplyScalar(1.1+Math.random()*0.8);rv2.copy(lO).add(rv);
      rv.multiplyScalar(-1/0.28);spark(rv2,rv,0.28,0.35+k*0.45,Math.random()<0.6?0xff3a1a:0xffa040,0);
    }
    if(Math.random()<0.25){for(const S of demon.segs.slice(0,4)){rv.set(S.pos.x,0,S.pos.z);spawnPuffs(1,0.8,rv,0.5);break;}}
    if(demon.atkT<=0&&demon.kind==='spit'){
      if(!(spitHook&&spitHook(demon.spitAt||T)))spitVenom(demon.spitAt||T);rumbleAll(0.3,0.5,120,demon.pos,14);demon.state='recover';demon.atkT=0.6;demon.rearV-=6;
    }else if(demon.atkT<=0){
      demon.state='strike';demon.atkT=0.28;demon.vel.x=Math.sin(demon.yaw)*15;demon.vel.z=Math.cos(demon.yaw)*15;demon.struck=new Set();demon.slammed=false;shake=Math.max(shake,0.16);
      headCenter(lO);for(let i=0;i<30;i++){randDir(rv).multiplyScalar(4);spark(lO,rv,0.3,0.6,i%2?0xff3a1a:0xffd36a,4);}
    }
  }else if(demon.state==='strike'){
    demon.atkT-=dt;rearGoal=-0.45;pinchGoal=-0.15;demon.sway*=Math.exp(-12*dt);
    headCenter(lO);
    // the head hits the floor: a shockwave of dust and sparks
    if(!demon.slammed&&demon.rear<0.15){demon.slammed=true;rumbleAll(0.85,0.6,240,demon.pos,12);shake=Math.max(shake,0.28);
      rv2.set(lO.x,0,lO.z);
      for(let i=0;i<18;i++){const p=puffs[puffNext];puffNext=(puffNext+1)%puffs.length;const a=i/18*Math.PI*2;
        p.m.position.set(rv2.x+Math.cos(a)*0.4,0.08,rv2.z+Math.sin(a)*0.4);p.v.set(Math.cos(a)*5.5,0.6,Math.sin(a)*5.5);p.age=0;p.life=0.45;p.s=1.1;p.m.visible=true;}
      for(let i=0;i<24;i++){const a=Math.random()*Math.PI*2;rv.set(Math.cos(a)*(3+Math.random()*3),1+Math.random()*3,Math.sin(a)*(3+Math.random()*3));spark(rv2,rv,0.4,0.6,i%2?0xff5a2a:0xffd36a,2.5);}
    }
    rv.set(-Math.sin(demon.yaw)*2,0.5,-Math.cos(demon.yaw)*2);spark(lO,rv,0.25,0.5,0xff5a2a,3);
    for(const W of ALL){
      if(demon.struck.has(W)||W.downT>0||W.diveT>0||W.y>1.8)continue;
      const hx=W.pos.x-lO.x,hz=W.pos.z-lO.z,hd=Math.hypot(hx,hz)||1;
      if(hd<1.3){knockDown(W,hx/hd*0.5+Math.sin(demon.yaw)*0.85,hz/hd*0.5+Math.cos(demon.yaw)*0.85,13);demon.struck.add(W);shake=Math.max(shake,0.32);
        for(let i=0;i<20;i++){randDir(rv).multiplyScalar(4);rv2.set(W.pos.x,0.6,W.pos.z);spark(rv2,rv,0.35,0.8,i%2?0xff2a1a:0xffffff,3);}}
    }
    if(demon.atkT<=0){demon.state='recover';demon.atkT=0.7;}
  }else{ // recover: head low, catching its breath
    steer(0.8,0);demon.atkT-=dt;rearGoal=-0.25;pinchGoal=0.5;
    if(demon.atkT<=0){demon.state='walk';demon.cd=1.4;}
  }
  const fx=Math.sin(demon.yaw),fz=Math.cos(demon.yaw);
  if(demon.state==='walk'||demon.state==='recover'){const a=1-Math.exp(-3.5*dt),sp=(demon.state==='walk'?(demon.mode==='prowl'?DM('prowlSpeed',3.8):DM('huntSpeed',4.3)):0.6)*(demon.slowT>0?0.45:1)*(demon.stunT>0?0:1);demon.vel.x+=(fx*sp*want-demon.vel.x)*a;demon.vel.z+=(fz*sp*want-demon.vel.z)*a;}
  else if(demon.state==='windup')demon.vel.multiplyScalar(Math.exp(-10*dt));
  else demon.vel.multiplyScalar(Math.exp(-2.5*dt));
  demon.pos.addScaledVector(demon.vel,dt);
  recordTrail();
  const sc=demon.scale;
  // head pose
  demon.rearV+=((rearGoal-demon.rear)*60-demon.rearV*9)*dt;demon.rear+=demon.rearV*dt;
  demon.pinch+=(pinchGoal-demon.pinch)*(1-Math.exp(-(demon.state==='strike'?40:10)*dt));
  demon.flash*=Math.exp(-10*dt);
  demon.g.position.copy(demon.pos);demon.g.rotation.y=demon.yaw;demon.g.scale.setScalar(sc);
  demon.body.position.y=Math.max(0,demon.rear)*1.25+Math.sin(time*5)*0.02;
  demon.body.rotation.set(-demon.rear*0.6,demon.sway||0,(demon.sway||0)*0.4);
  for(const p of demon.pincers)p.rotation.y=p.userData.side*demon.pinch;
  for(const A of demon.antennae){A.parts.forEach((p,k)=>{p.rotation.x=0.12+Math.sin(time*3+k*0.7+A.sx)*0.12-demon.rear*0.1;p.rotation.y=Math.sin(time*2.2+k*0.9+A.sx*2)*0.18;});}
  const f=demon.flash;for(const m of headMats)m.emissive.setRGB(f,f,f);
  const angry=demon.state==='windup'||demon.state==='strike'?1:0;
  for(const e of demon.eyes)e.scale.setScalar(1+angry*1.1);
  demon.eyeMat.color.setRGB(1,angry?0.15:0.7,angry?0.08:0.25);
  demon.light.color.setRGB(1,angry?0.25:0.63,angry?0.12:0.25);demon.light.intensity=0.8+angry*3;
  demon.disc.position.set(demon.pos.x,0.002,demon.pos.z);demon.disc.material.opacity=0.22*sc;
  // body segments sit along the head's path; they never separate and can't fold through each other
  const spd=Math.hypot(demon.vel.x,demon.vel.z), mvx=spd>0.05?demon.vel.x/spd:0, mvz=spd>0.05?demon.vel.z/spd:0;
  demon.segs.forEach((S,n)=>{
    const D=(n+1)*SEG_GAP*sc;
    trailPoint(D,S.pos);trailPoint(Math.max(0,D-0.3*sc),lO);
    S.yaw=Math.atan2(lO.x-S.pos.x,lO.z-S.pos.z);
    const lift=Math.max(0,demon.rear)*(n===0?0.65:n===1?0.35:n===2?0.12:0);
    S.g.position.set(S.pos.x,Math.sin(time*5-n*0.7)*0.02+lift,S.pos.z);
    S.g.rotation.set(n<2?-Math.max(0,demon.rear)*0.35*(n?0.5:1):0,S.yaw,0);S.g.scale.setScalar(sc);
    S.flash*=Math.exp(-9*dt);S.mat.emissive.setRGB(S.flash,S.flash,S.flash);
    S.g.updateMatrixWorld(true);stepLegs(S,sc,dt,mvx,mvz);
  });
  // wizards can't walk through it
  for(const W of ALL){
    if(W.y>1.2)continue;
    let hx=W.pos.x-demon.pos.x,hz=W.pos.z-demon.pos.z,hd=Math.hypot(hx,hz)||0.001;
    if(hd<0.85*sc){const o=0.85*sc-hd;W.pos.x+=hx/hd*o;W.pos.z+=hz/hd*o;}
    for(const S of demon.segs){
      hx=W.pos.x-S.pos.x;hz=W.pos.z-S.pos.z;hd=Math.hypot(hx,hz)||0.001;const r=0.7*S.w*sc;
      if(hd<r){const o=r-hd;W.pos.x+=hx/hd*o;W.pos.z+=hz/hd*o;}
    }
  }
  hpBar.visible=demon.hp<DEMON_HP*MOD.hp;
  hpBar.position.set(demon.pos.x,1.9*sc+Math.max(0,demon.rear)*1.2,demon.pos.z);hpBar.quaternion.copy(camera.quaternion);
  hpFg.scale.x=Math.max(0.001,Math.min(1,demon.hp/(DEMON_HP*MOD.hp)));
}
// the solid hits some part of the centipede: every hit hurts it, the head most of all
const RES_MULT=[0.25,0.6,1.2,2.0,3.0,4.2];
// venom: it spits a spray of droplets with stretched gobs that streak, drip and splatter
const venoms=[];
const gobGeo=new THREE.SphereGeometry(0.1,10,8), gobMat=new THREE.MeshBasicMaterial({color:0xff6a2a}), gobHot=new THREE.MeshBasicMaterial({color:0xffc890});
for(let i=0;i<9;i++){
  const g=new THREE.Group();g.visible=false;scene.add(g);
  const a=new THREE.Mesh(gobGeo,gobHot);a.scale.set(0.9,0.9,2.2);g.add(a);
  const b=new THREE.Mesh(gobGeo,gobMat);b.scale.set(0.6,0.6,1.3);b.position.z=-0.3;g.add(b);
  const c=new THREE.Mesh(gobGeo,gobMat);c.scale.set(0.35,0.35,0.8);c.position.z=-0.52;g.add(c);
  const puddle=glowDisc(0xff4a1a,1.1,0);
  venoms.push({g,v:new THREE.Vector3(),alive:false,acc:0,puddle});
}
let venomNext=0,spitHook=null,throwHook=null,padAlias=null,padHook=null,shakeHook=null,aimHook=null; // spitHook: a feature's own attack in place of the spit (returns true when it did one)
const vLook=new THREE.Vector3();
function spitVenom(T){
  headCenter(lO);lO.y+=0.05;
  const flight=0.75;
  const tx=T.pos.x+T.vel.x*flight*0.6, tz=T.pos.z+T.vel.z*flight*0.6;
  let ax=tx-lO.x,az=tz-lO.z;const ad=Math.hypot(ax,az)||1,base=Math.atan2(ax,az);
  for(let k=-1;k<=1;k++){
    const V=venoms[venomNext];venomNext=(venomNext+1)%venoms.length;
    const ang=base+k*0.26+(Math.random()-.5)*0.06,dist=ad*(k?0.9:1),t=flight*(0.92+Math.random()*0.16);
    V.v.set(Math.sin(ang)*dist/t,(0-lO.y+0.5*18*t*t)/t,Math.cos(ang)*dist/t);
    V.g.position.copy(lO);V.g.visible=true;V.alive=true;
  }
  // the spray out of its mouth: a cone of droplets that arc and fall
  for(let i=0;i<36;i++){
    const ang=base+(Math.random()-.5)*0.9, sp=3+Math.random()*6;
    rv.set(Math.sin(ang)*sp,1+Math.random()*3.5,Math.cos(ang)*sp);
    spark(lO,rv,0.35+Math.random()*0.35,0.25+Math.random()*0.35,Math.random()<0.7?0xff5a1a:0xffc890,0.6,14);
  }
  shake=Math.max(shake,0.12);
}
function splashVenom(V){
  V.alive=false;V.g.visible=false;
  const p=V.g.position;rv2.set(p.x,0.06,p.z);
  // splatter: droplets thrown out low across the floor
  const l=Math.hypot(V.v.x,V.v.z)||1;
  for(let i=0;i<22;i++){const a=Math.random()*Math.PI*2, sp=1.5+Math.random()*3.5;
    rv.set(Math.cos(a)*sp+V.v.x/l*1.5,0.8+Math.random()*2.2,Math.sin(a)*sp+V.v.z/l*1.5);
    spark(rv2,rv,0.3+Math.random()*0.3,0.22+Math.random()*0.3,Math.random()<0.7?0xff5a1a:0xffc890,0.8,16);}
  V.puddle.position.set(p.x,0.003,p.z);V.puddle.material.opacity=0.7;V.puddle.scale.setScalar(0.6);
  FX.emit('venomSplash',V);
}
function updateVenom(dt){
  for(const V of venoms){
    if(V.puddle.material.opacity>0){V.puddle.material.opacity=Math.max(0,V.puddle.material.opacity-dt*0.9);V.puddle.scale.multiplyScalar(1+dt*0.6);}
    if(!V.alive)continue;
    V.v.y-=18*dt;V.g.position.addScaledVector(V.v,dt);
    vLook.copy(V.g.position).add(V.v);V.g.lookAt(vLook);
    // drips falling off it as it flies
    V.acc+=dt*26;while(V.acc>1){V.acc-=1;rv.set(V.v.x*0.15+(Math.random()-.5)*0.4,-0.5,V.v.z*0.15+(Math.random()-.5)*0.4);spark(V.g.position,rv,0.35,0.22+Math.random()*0.15,Math.random()<0.75?0xff5a1a:0xffc890,0.5,14);}
    for(const W of ALL){
      if(W.downT>0||W.diveT>0)continue;
      const hx=W.pos.x-V.g.position.x,hz=W.pos.z-V.g.position.z,hd=Math.hypot(hx,hz);
      if(hd<0.7*(V.r||1)&&Math.abs(V.g.position.y-(W.y+0.5))<0.8*(V.r||1)){const l=Math.hypot(V.v.x,V.v.z)||1;knockDown(W,V.v.x/l,V.v.z/l,7);splashVenom(V);break;}
    }
    if(V.alive&&V.g.position.y<=0.06)splashVenom(V);
  }
}
const WINDUP=DM('windup',1.05);
const crewX=()=>ALL.reduce((a,w)=>a+w.pos.x,0)/ALL.length, crewZ=()=>ALL.reduce((a,w)=>a+w.pos.z,0)/ALL.length;
const hcV=new THREE.Vector3();
function orbVsDemon(){
  if(!demon.alive||demon.dying||demon.scale<0.6||orb.hitCD>0)return;
  const sp=orb.v.length();if(sp<3)return;
  let hit=null,R=0;
  if(bossHook){for(const q of bossHook.parts()){lI.set(q.x,q.y,q.z);if(lI.distanceTo(orb.p)<q.r+cur.circ*0.7){hit=q.weak?'head':q;hcV.copy(lI);R=q.r;break;}}}
  else{headCenter(lI);
  if(lI.distanceTo(orb.p)<0.62*demon.scale+cur.circ*0.7){hit='head';hcV.copy(lI);R=0.62*demon.scale;}}
  if(!hit&&!bossHook)for(const S of demon.segs){segCenter(S,lI);const r=0.5*S.w*demon.scale;if(lI.distanceTo(orb.p)<r+cur.circ*0.7){hit=S;hcV.copy(lI);R=r;break;}}
  if(!hit)return;
  const head=hit==='head';
  if(orb.special==='fire')boomFx(hcV);if(orb.special==='aether'){fxSphere(hcV,0xff7ac8,3,0.4);fxPillar(hcV.x,hcV.z,0xff7ac8,8,1,0.6);}
  const relay=PARTY&&orb.res>=1&&orb.chain?orb.chain.size:1;
  const mult=RES_MULT[orb.res]*(orb.fast?1.3:1)*(orb.oop?1.6:1)*(head?1.5:1)*(1+0.5*(relay-1))*(orb.special==='fire'?1.8:orb.special==='aether'?2:1)*(orb.labMul||1); // labMul: a feature's extra damage for this throw
  if(relay>=3){demon.stunT=Math.max(demon.stunT||0,1.2);for(let i=0;i<30;i++){randDir(rv).multiplyScalar(3+Math.random()*3);spark(orb.p,rv,0.5,0.7,ELEM_COL[i%5],2.5);}}
  const dmg=(DM('hitBase',6)+sp*DM('hitPerSpeed',0.8))*mult*cur.dmg*(orb.last&&orb.last.stStrength||1); // stStrength: the Lab's Strength stat
  const hs=Math.hypot(orb.v.x,orb.v.z)||1, pushX=orb.v.x/hs, pushZ=orb.v.z/hs;
  const n=Math.min(40,8+Math.round(dmg*0.5));
  for(let i=0;i<n;i++){randDir(rv);rv.x+=pushX;rv.z+=pushZ;rv.multiplyScalar(2+Math.random()*(2+dmg*0.05));spark(hcV,rv,0.3+Math.random()*0.25,0.5+Math.random()*0.6,i%3===0?0xffffff:i%3===1?cur.col:0x8a5aff,3);}
  shake=Math.max(shake,0.05+Math.min(0.22,dmg*0.004));
  if(head)demon.flash=1;else hit.flash=1;
  if(cur.name==='cube'){demon.stunT=1.1;if(demon.state==='windup'||demon.state==='strike'){demon.state='recover';demon.atkT=1.1;}
    for(let i=0;i<10;i++){const a=i/10*Math.PI*2;rv.set(Math.cos(a)*2.5,0.6,Math.sin(a)*2.5);spark(hcV,rv,0.5,0.55,0xffd36a,3);}}
  if(cur.name==='icosahedron')demon.slowT=2.5;
  if(cur.name==='tetrahedron')for(let i=0;i<18;i++){randDir(rv).multiplyScalar(1.5+Math.random()*2);rv.y=Math.abs(rv.y)+1;spark(hcV,rv,0.6+Math.random()*0.4,0.5,i%2?0xff5a1a:0xffd36a,1.5,-1);}
  if(orb.oop)popup('ALLEY-OOP!',hcV,'#ffd36a');
  else if(head&&orb.res>=1)popup('HEAD ×'+mult.toFixed(1),hcV,'#'+cur.color.getHexString());
  else if(orb.res>=1)popup('×'+mult.toFixed(1),hcV,'#'+cur.color.getHexString());
  demon.hp-=dmg;FX.emit('demonHit',dmg);
  // the solid pops up and out, away from the body and back toward the thrower, so they can run under it
  let ox=orb.p.x-hcV.x,oz=orb.p.z-hcV.z,ol=Math.hypot(ox,oz);if(ol<0.01){ox=-pushX;oz=-pushZ;ol=1;}
  rumble(orb.last,0.25+Math.min(0.65,dmg/70),0.5,90+Math.min(160,dmg*2));
  const th=orb.last||player;let tx=th.pos.x-hcV.x,tz=th.pos.z-hcV.z,tl=Math.hypot(tx,tz)||1;
  let dirX=ox/ol*0.55+tx/tl*0.45,dirZ=oz/ol*0.55+tz/tl*0.45;const dl=Math.hypot(dirX,dirZ)||1;dirX/=dl;dirZ/=dl;
  const out=4.6+Math.random()*0.8;
  orb.v.set(dirX*out,13,dirZ*out);randDir(orb.w).multiplyScalar(9);
  orb.p.set(hcV.x+dirX*(R+cur.circ+0.1),Math.max(hcV.y+0.4,orb.p.y),hcV.z+dirZ*(R+cur.circ+0.1));
  orb.res=0;orb.chain=null;orb.special=null;orb.fast=false;orb.oop=false;orb.bowl=false;orb.hitCD=0.6;orb.last=null;orb.touched=false;
  if(demon.hp<=0)killDemon();
}

// ---- floating words for big moments
const pops=[];
function popup(text,at,color,force){
  if(!force)return;
  const el=document.createElement('div');el.className='pop';el.textContent=text;el.style.color=color;document.body.appendChild(el);
  pops.push({el,p:at.clone(),t:0});
}
const popV=new THREE.Vector3();
function updatePops(dt){
  for(let i=pops.length-1;i>=0;i--){
    const q=pops[i];q.t+=dt;q.p.y+=dt*1.3;
    if(q.t>1.2){q.el.remove();pops.splice(i,1);continue;}
    popV.copy(q.p).project(camera);
    const x=(popV.x+1)/2*innerWidth,y=(1-popV.y)/2*innerHeight;
    q.el.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) translate(-50%,-50%) scale('+(1+Math.max(0,0.25-q.t)*2).toFixed(2)+')';
    q.el.style.opacity=String(Math.min(1,(1.2-q.t)*2.5));
  }
}

// where the solid is: faint glints drip down from it, and a soft pool of light grows where it's going to land
const dropLine=new THREE.Group(), landRing=new THREE.Group(), landDot=new THREE.Group(); // (kept for the render-layer list)
const landGlow=new THREE.Group(); // (kept for the render-layer list)
let dripAcc=0;
function updateMarkers(dt){
  const air=orb.state==='air'&&!orb.touched&&orb.p.y>cur.circ+0.15;
  if(!air)return;
  dripAcc+=dt*12;
  while(dripAcc>1){dripAcc-=1;rv.set((Math.random()-.5)*0.4,-(2+Math.random()*2),(Math.random()-.5)*0.4);rv2.copy(orb.p);spark(rv2,rv,0.4,0.26,Math.random()<0.7?cur.col:0xffffff,0.5);}
  const gg=G*cur.grav,y0=orb.p.y-cur.circ,vy=orb.v.y,t=(vy+Math.sqrt(Math.max(0,vy*vy+2*gg*y0)))/gg;
  const lx=orb.p.x+orb.v.x*t,lz=orb.p.z+orb.v.z*t, k=clamp(1-t/1.3,0,1);
  // motes appear on a ring and swirl inward to the spot, faster and denser as it comes down
  orb.vortexAcc=(orb.vortexAcc||0)+dt*(10+k*30);
  while(orb.vortexAcc>1){orb.vortexAcc-=1;
    const a=Math.random()*Math.PI*2, r=0.75-k*0.3, sp=1.4+k*1.8;
    rv2.set(lx+Math.cos(a)*r,0.05,lz+Math.sin(a)*r);
    rv.set(-Math.cos(a)*sp+Math.sin(a)*sp*0.8,0.35+k*0.6,-Math.sin(a)*sp-Math.cos(a)*sp*0.8);
    spark(rv2,rv,0.42,0.28+k*0.2,Math.random()<0.25?0xffffff:cur.col,2.5);
  }
}
// catch ring around the player's feet
const reachRing=new THREE.Mesh(new THREE.RingGeometry(0.66,0.8,48),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false}));
reachRing.rotation.x=-Math.PI/2;
// ---- render layers: 0 = solid world, 1 = the crisp solid, 2 = effects that never hide the solid
const setLayer=(o,n)=>o.traverse(c=>c.layers.set(n));
setLayer(orbG,1);
for(const x of sparks)setLayer(x.m,2);
for(const x of puffs)setLayer(x.m,2);
if(arenaRing){setLayer(arenaRing,2);setLayer(youMark,2);}
for(const x of [...ALL.map(W=>W.disc),orbMark,motes,reachRing,demon.disc,hpBar,warnG,landGlow])setLayer(x,2);
for(const V of venoms){setLayer(V.g,2);setLayer(V.puddle,2);}

// ---- loop
const camBase=new THREE.Vector3(0,35,42), camLook=new THREE.Vector3(0,0.8,0), camC=new THREE.Vector3();
const CAM_UP=cfg('camera.height',35), CAM_BACK=cfg('camera.back',42);
camera.position.copy(camBase);
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
let sparkAcc=0, wasFull=false;

let last=performance.now(), lastPin=null;
function frame(now){
  const dt=Math.min((now-last)/1000,1/30)*MOD.time;last=now;time+=dt;

  const [gp,gp2]=readPads();
  // throw / catch input for every human-controlled wizard
  for(const W of ALL){
    if(!W.human)continue;
    const C=W.ctl, holding=orb.state==='held'&&orb.holder===W;
    if(C.castPressed&&holding&&!W.charging&&W.downT<=0){W.charging=true;W.charge=0;}
    else if(C.castPressed&&!holding)C.catchPressed=true;
    C.castPressed=false;
    if(C.catchPressed&&!holding&&W.downT<=0){
      C.catchT=0.2;W.landSquash=Math.max(W.landSquash,0.18);
      rv2.set(W.pos.x,W.y+0.7,W.pos.z);
      for(let i=0;i<6;i++){randDir(rv).multiplyScalar(1.6);spark(rv2,rv,0.18,0.45,cur.col,5);}
    }
    C.catchPressed=false;C.catchT=Math.max(0,C.catchT-dt);
    if(W===player){const btnLabel=holding?'THROW':'CATCH';if(castBtn.textContent!==btnLabel)castBtn.textContent=btnLabel;
      const bl=holding?(DUEL?'SPECIAL':'SHAPE'):DUEL?'SWITCH':(bud.label||'FOLLOW');if(budBtn.textContent!==bl)budBtn.textContent=bl;}
    if(W.charging){
      if(!holding)W.charging=false;
      else{W.charge=Math.min(1,W.charge+dt/(TH('chargeTime',1.0)*MOD.windup));if(!C.castHeld)playerThrow(W);}
    }
  }

  const pin={ix:(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+joy.x+(gp?gp.x:0),
             iz:(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-(keys.has('KeyW')||keys.has('ArrowUp')?1:0)+joy.y+(gp?gp.y:0),
             run:keys.has('ShiftLeft')||keys.has('ShiftRight')||(gp?gp.run:false),
             crouch:keys.has('KeyC')||keys.has('ControlLeft')||(gp?gp.crouch:false)};
  if(MOD.turn){const c=Math.cos(MOD.turn),s=Math.sin(MOD.turn),x=pin.ix;pin.ix=x*c+pin.iz*s;pin.iz=-x*s+pin.iz*c;}
  lastPin=pin;
  player.faceTarget=null;
  if(DUEL){
    duelTick(dt,gp);
    if(player.capT<=0)updateWizard(player,dt,WATCH?duelAI(player,dt):pin);
    for(const W of ALL)if(W!==player&&W.capT<=0)updateWizard(W,dt,duelAI(W,dt));
  }else{
    updateWizard(player,dt,pin);
    updateWizard(buddy,dt,buddy.human?(gp2?{ix:gp2.x,iz:gp2.y,run:gp2.run,crouch:gp2.crouch}:{ix:0,iz:0,run:false}):brain?brain(buddy,dt):buddyInput(dt));
    if(ALL.length>2)for(const W of ALL)if(W!==player&&W!==buddy)updateWizard(W,dt,brain?brain(W,dt):{ix:0,iz:0,run:false});
  }
  if(DUEL){
    for(const W of ALL){
      // stay inside the ring
      const r=Math.hypot(W.pos.x,W.pos.z);if(r>ARENA_R){W.pos.x*=ARENA_R/r;W.pos.z*=ARENA_R/r;}
      W.graceT=Math.max(0,W.graceT-dt);
      // being drawn into the solid
      if(W.capT>0){W.capT+=dt;const u=Math.min(1,W.capT/0.9);
        W.pos.lerp(rv.set(orb.p.x,0,orb.p.z),1-Math.exp(-5*dt));
        W.root.position.set(W.pos.x,Math.max(0,orb.p.y-0.7)*u,W.pos.z);W.root.scale.setScalar(Math.max(0.02,1-u));W.root.rotation.y+=dt*(4+u*14);
        W.disc.visible=u<0.6;if(Math.random()<0.6){randDir(rv).multiplyScalar(1.5);spark(W.root.position,rv,0.4,0.5,TEAM_COL[W.team],2);}
        if(u>=1)W.root.visible=false;}
    }
    if(orb.state==='ground'&&Math.hypot(orb.p.x,orb.p.z)>ARENA_R+0.3&&orb.groundT>0.6){orb.p.set(0,0.4,0);settleTarget();rv.set(0,0,0);spawnPuffs(10,2,rv,0.9);orb.groundT=0;}
  }
  if(DUEL){
    for(let i=0;i<ALL.length;i++)for(let j=i+1;j<ALL.length;j++){
      const P=ALL[i],B=ALL[j];if(P.capT>0||B.capT>0)continue;
      const dx=B.pos.x-P.pos.x,dz=B.pos.z-P.pos.z,d=Math.hypot(dx,dz)||0.001;
      if(d<0.85&&Math.abs(P.y-B.y)<0.9){const o=(0.85-d)*0.5,nx=dx/d,nz=dz/d;P.pos.x-=nx*o;P.pos.z-=nz*o;B.pos.x+=nx*o;B.pos.z+=nz*o;}
    }
    for(const A of ALL)for(const B of ALL){
      if(A===B||A.team===B.team||A.capT>0||B.capT>0)continue;
      const ex=B.pos.x-A.pos.x,ez=B.pos.z-A.pos.z,ed=Math.hypot(ex,ez)||0.001,nx=ex/ed,nz=ez/ed,above=A.y-B.y;
      if(B.downT<=0&&A.downT<=0&&ed<0.75&&A.vy<-2&&above>0.5&&above<1.5){knockDown(B,nx||1,nz,7);A.vy=10;A.grounded=false;A.airJumps=1;A.y=Math.max(A.y,B.y+1);}
      if(A.lungeT>0&&!A.tackleHit&&B.downT<=0&&B.graceT<=0&&ed<1.15&&Math.abs(above)<1&&(A.lungeDir.x*nx+A.lungeDir.z*nz)>0.3){
        A.tackleHit=true;rumble(A,0.55,0.5,120);A.lungeT=0;A.vel.multiplyScalar(0.25);A.landSquash=Math.max(A.landSquash,0.35);
        if(A.tacklePower>6.2)knockDown(B,nx,nz,A.tacklePower+4);else pushBack(B,nx,nz,A.tacklePower);
      }
    }
  }else{
    const dx=buddy.pos.x-player.pos.x,dz=buddy.pos.z-player.pos.z,d=Math.hypot(dx,dz)||0.001;
    if(d<0.85&&Math.abs(player.y-buddy.y)<0.9){const o=(0.85-d)*0.5,nx=dx/d,nz=dz/d;player.pos.x-=nx*o;player.pos.z-=nz*o;buddy.pos.x+=nx*o;buddy.pos.z+=nz*o;}
    if(ALL.length>2)for(let i=0;i<ALL.length;i++)for(let j=i+1;j<ALL.length;j++){ // the Lab's extra wizards: keep everyone from standing inside each other
      const P=ALL[i],B=ALL[j];if((P===player||P===buddy)&&(B===player||B===buddy))continue;
      const ex=B.pos.x-P.pos.x,ez=B.pos.z-P.pos.z,ed=Math.hypot(ex,ez)||0.001;
      if(ed<0.85&&Math.abs(P.y-B.y)<0.9){const o=(0.85-ed)*0.5,nx=ex/ed,nz=ez/ed;P.pos.x-=nx*o;P.pos.z-=nz*o;B.pos.x+=nx*o;B.pos.z+=nz*o;}
    }
    for(const [A,B] of [[player,buddy],[buddy,player]]){
      const ex=B.pos.x-A.pos.x,ez=B.pos.z-A.pos.z,ed=Math.hypot(ex,ez)||0.001,nx=ex/ed,nz=ez/ed,above=A.y-B.y;
      // landing on their head
      if(B.downT<=0&&A.downT<=0&&ed<0.75&&A.vy<-2&&above>0.5&&above<1.5){
        knockDown(B,nx||1,nz,7);A.vy=10;A.grounded=false;A.airJumps=1;A.y=Math.max(A.y,B.y+1);
      }
      // tackle contact: run first and they go down, otherwise it's just a shove
      if(A.lungeT>0&&!A.tackleHit&&B.downT<=0&&ed<1.15&&Math.abs(above)<1&&(A.lungeDir.x*nx+A.lungeDir.z*nz)>0.3){
        A.tackleHit=true;rumble(A,0.55,0.5,120);A.lungeT=0;A.vel.multiplyScalar(0.25);A.landSquash=Math.max(A.landSquash,0.35);
        if(A.tacklePower>6.2)knockDown(B,nx,nz,A.tacklePower+4);
        else pushBack(B,nx,nz,A.tacklePower);
      }
    }
  }

  if(!DUEL||PARTY){updateDemon(dt);updateVenom(dt);}

  // ---- orb
  const hw=orb.state==='held'?orb.holder:null;
  if(hw){
    holdSpot(hw,tmp);
    orb.p.lerp(tmp,1-Math.exp(-(hw.charging?16:7)*dt));
    orb.heldFor+=dt;
    if(orb.heldFor>3*MOD.resHold&&orb.res>0&&!(MOD.resAim&&orb.holder&&orb.holder.charging)){orb.decayT+=dt;if(orb.decayT>0.8*MOD.resStep){orb.decayT=0;orb.res--;fizzle();}}
    const c=hw.charging?hw.charge:0;
    orbSpin.rotation.y+=dt*(1.4+c*4);orbSpin.rotation.x=Math.sin(time*0.9)*0.5;
    orbG.scale.setScalar((1+c*0.45)*morphScale);
    if(c>0){
      sparkAcc+=dt*(8+c*22);
      while(sparkAcc>1){sparkAcc-=1;randDir(rv).multiplyScalar(ORB_R*(1+c*0.45)+0.1+Math.random()*0.3).add(orb.p);randDir(rv2).multiplyScalar(0.3+c*0.5);spark(rv,rv2,0.25+Math.random()*0.2,0.35+c*0.4,Math.random()<0.6?cur.col:0xf4fffd,2);}
      if(c>=1&&!wasFull){wasFull=true;rumble(hw,0.15,0.7,110);sparkBurst(orb.p,12,2.5,0.7);shake=Math.max(shake,0.08);}
    }else wasFull=false;
    cur.fillMat.opacity=0.14+c*0.45;
    cur.lineMat.color.copy(cur.color).lerp(HOT,c*0.7);cur.coreMat.color.copy(cur.color).lerp(HOT,Math.min(1,c*1.2));
    orbLight.intensity=1.4+c*2+orb.res*0.35+orb.flash;
  }else{
    const gl=orb.glow;orbG.scale.setScalar(morphScale*(1+gl*gl*0.6));cur.fillMat.opacity=0.14+gl*0.55;cur.lineMat.color.copy(cur.color).lerp(HOT,gl*0.8);cur.coreMat.color.copy(cur.color).lerp(HOT,gl);orbLight.intensity=1.5+gl*2.6+orb.flash+orb.res*0.35;wasFull=false;
    if(orb.state==='air'){
      impactMax=0;let touching=false;
      if(orb.fast){for(let i=0;i<(orb.oop?3:1);i++){rv.copy(orb.v).multiplyScalar(-0.08).add(randDir(rv2).multiplyScalar(orb.oop?0.6:0));rv2.copy(orb.p);spark(rv2,rv,orb.oop?0.45:0.25,orb.oop?0.8:0.6,orb.oop?(Math.random()<0.6?0xffd36a:0xffffff):(Math.random()<0.5?0xf4fffd:cur.col),1);}}
      const N=6;for(let i=0;i<N;i++)touching=rigidStep(dt/N)||touching;
      if(touching){if(DUEL&&orb.special==='fire'&&orb.last)boom(orb.p,orb.last.team);orb.special=null;orb.touched=true;orb.fast=false;orb.oop=false;if(!orb.bowl&&orb.res>0){orb.res=0;fizzle();}}
      orb.hitCD=Math.max(0,orb.hitCD-dt);
      orbVsDemon();
      if(impactMax>2.5&&cur.name==='tetrahedron'){randDir(rv);rv.y=0;orb.v.addScaledVector(rv,impactMax*0.35);orb.w.add(randDir(rv2).multiplyScalar(impactMax*1.5));}
      if(impactMax>2.5){
        const imp=impactMax;
        rv.set(orb.p.x,0,orb.p.z);spawnPuffs(Math.min(8,2+Math.round(imp*0.5)),0.6+imp*0.15,rv,0.6);
        for(let i=0;i<Math.min(10,Math.round(imp));i++){rv2.set((Math.random()-.5)*3,1+Math.random()*2.5,(Math.random()-.5)*3);spark(orb.p,rv2,0.2+Math.random()*0.15,0.5,cur.col,3);}
        if(imp>8)shake=Math.max(shake,0.04);
      }
      // fall asleep once it has come to rest on a face
      if(touching&&orb.v.length()<0.18&&orb.w.length()<0.6)restT+=dt;else restT=0;
      if(restT>0.25){restT=0;orb.state='ground';orb.groundT=0;orb.v.set(0,0,0);orb.w.set(0,0,0);settleTarget();}
    }else if(orb.state==='ground'){
      orb.groundT+=dt;
      orbSpin.quaternion.slerp(orb.qT,1-Math.exp(-12*dt));
      orb.p.y+=(cur.circ*cur.inr+orb.hop-orb.p.y)*(1-Math.exp(-16*dt));
    }
    // duel: a fast shot from the other team that hits a summoner captures them at full resonance, otherwise just flattens them
    if(DUEL&&orb.state==='air'&&orb.fast&&orb.last&&duel.over<=0){
      for(const W of ALL){
        if(W.team===orb.last.team||!W.summoner||W.downT>0||W.capT>0||W.diveT>0)continue;
        if(hdist(orb.p,W.pos)<1.1&&Math.abs(orb.p.y-(W.y+0.6))<1.05){
          if(W.ward<=0)capture(W);
          else{
            const brk=1+(orb.res>=CAP_RES?1:0)+(orb.res>=5?1:0)+(orb.special==='aether'?2:orb.special==='fire'?1:0);if(orb.special==='fire')boom(orb.p,orb.last.team);orb.special=null;W.ward=Math.max(0,W.ward-brk);showWard(W);duelScore();
            popup(W.ward?'WARD -'+brk:'WARD BROKEN',W.pos,W.team===1?'#ff7ac8':'#ff8a6a',true);
            for(let i=0;i<18+brk*8;i++){randDir(rv).multiplyScalar(3+brk);rv2.set(W.pos.x,W.y+1.45,W.pos.z);spark(rv2,rv,0.4,0.6,TEAM_COL[W.team],3);}
            const sp=Math.hypot(orb.v.x,orb.v.z)||1;knockDown(W,orb.v.x/sp,orb.v.z/sp,9);orb.v.set(-orb.v.x*0.25,4,-orb.v.z*0.25);randDir(orb.w).multiplyScalar(12);orb.fast=false;if(orb.res>0){orb.res=0;fizzle();}}
          break;
        }
      }
    }
    // catching and picking up (in a duel the thrower's team gets first go at it)
    const order=DUEL&&orb.last?[...ALL].sort((a,b)=>(a.team===orb.last.team?0:1)-(b.team===orb.last.team?0:1)):ALL;
    for(const W of order){
      if(orb.last===W&&time-orb.lastT<0.45)continue;
      const me=W.human, C=W.ctl;
      if(W.downT>0||W.capT>0||duel.over>0)continue;
      if(DUEL&&orb.last&&orb.last.team!==W.team&&orb.state==='air'&&((W.summoner&&orb.fast)||orb.special==='aether'))continue;
      if(!DUEL&&orb.state==='air'&&me&&orb.last&&orb.last!==W&&orb.last.human&&!(C.catchT>0)&&(orb.fast||(orb.bowl&&Math.hypot(orb.v.x,orb.v.z)>8))&&hdist(orb.p,W.pos)<0.85&&Math.abs(orb.p.y-(W.y+0.55))<0.9){
        const sp=Math.hypot(orb.v.x,orb.v.z)||1;knockDown(W,orb.v.x/sp,orb.v.z/sp,9);
        orb.v.set(-orb.v.x*0.25,4,-orb.v.z*0.25);randDir(orb.w).multiplyScalar(12);break;
      }
      if(me&&C.catchT<=0&&!MOD.autoCatch)continue; // the Lab can make catching automatic
      const d=hdist(orb.p,W.pos), dy=orb.p.y-(W.y+0.55);
      const dv=W.diveT>0;
      const up=me&&!W.grounded&&!dv;
      if(orb.state==='air'&&!(dv&&orb.touched)&&d<(W.stCatch||1)*(me?(dv?(CATCH_R.dive*cur.catchMul):up?(CATCH_R.air*cur.catchMul):(CATCH_R.stand*cur.catchMul)):(DUEL&&orb.last&&orb.last.team!==W.team?0.5:0.8))&&Math.abs(dy)<(W.stCatch||1)*(me?(dv?(CATCH_R.diveY*cur.catchMul):up?(CATCH_R.airY*cur.catchMul):(CATCH_R.standY*cur.catchMul)):0.85)){grab(W,true);if(me)C.catchT=0;if(dv)popup('DIVING CATCH',orb.p,'#9fe0ff');break;}
      if(orb.state==='ground'&&d<(W.stCatch||1)*(me?(CATCH_R.pick*cur.catchMul):0.85)&&W.y<0.8){grab(W,false);if(me)C.catchT=0;break;}
    }
  }
  if(morphT>=0){
    if(morphT===0)swapSolid();
    morphT+=dt;const u=Math.min(1,morphT/MORPH);
    // pops in big, dips a hair under, settles
    morphScale=1+0.85*Math.pow(1-u,2)*Math.cos(u*Math.PI*1.5);
    orb.hop=Math.sin(u*Math.PI)*0.22;
    orbMorph.rotation.y=-1.1*Math.pow(1-u,3);
    if(u>=1){morphT=-1;morphScale=1;orb.hop=0;orbMorph.rotation.y=0;}
  }
  orb.flash*=Math.exp(-7*dt);
  pips.rotation.y+=dt*(2.5+orb.res*0.4);
  for(let i=0;i<5;i++){const m=pipList[i];m.visible=i<orb.res;if(!m.visible)continue;
    const a=i/Math.max(1,orb.res)*Math.PI*2;m.position.set(Math.cos(a)*0.46,Math.sin(time*4+i)*0.06,Math.sin(a)*0.46);
    m.material.color.copy(cur.color).lerp(HOT,0.55);m.rotation.y+=dt*5;}
  orbMorph.scale.setScalar(1+orb.res*0.06);
  updatePops(dt);
  {
    for(const W of ALL){
      if(!W.human){W.catchFlash*=Math.exp(-5*dt);continue;}
      const free=orb.state!=='held'&&!(orb.last===W&&time-orb.lastT<0.45);
      const d=hdist(orb.p,W.pos), dy=Math.abs(orb.p.y-(W.y+0.55));
      const inReach=free&&((orb.state==='air'&&d<(CATCH_R.stand*cur.catchMul)&&dy<(CATCH_R.standY*cur.catchMul))||(orb.state==='ground'&&d<(CATCH_R.pick*cur.catchMul)&&W.y<0.8));
      const near=free?clamp(1-(d-(CATCH_R.stand*cur.catchMul))/5,0,1)*(orb.state==='air'?clamp(1-(dy-(CATCH_R.standY*cur.catchMul))/5,0,1):1):0;
      const target=inReach?1:near*0.6;
      W.reach=(W.reach||0)+(target-(W.reach||0))*(1-Math.exp(-12*dt));
      W.catchFlash*=Math.exp(-5*dt);
      const r=W.reach, f=W.catchFlash, pulse=inReach?0.5+0.5*Math.sin(time*9):0;
      const dm=W.disc.material;
      dm.color.set(W.discBase).lerp(cur.color,Math.min(1,r*0.5+f));
      W.reachAcc+=dt*(r*14+(inReach?22:0));
      while(W.reachAcc>1){W.reachAcc-=1;const a=Math.random()*Math.PI*2,rr=0.5+Math.random()*0.12;
        rv2.set(W.pos.x+Math.cos(a)*rr,W.y+0.05,W.pos.z+Math.sin(a)*rr);rv.set(Math.cos(a)*0.15,0.9+Math.random()*0.9+(inReach?0.6:0),Math.sin(a)*0.15);
        spark(rv2,rv,0.5,inReach?0.45:0.32,inReach&&Math.random()<0.4?0xffffff:cur.col,0.5);}
      const ds=1/(1+W.y*0.6)*clamp(1-W.tilt*1.5,0,1);
      dm.opacity=(0.32+r*0.18+f*0.7)*ds;
      const sc=(1+r*0.25+f*1.1)/(1+W.y*0.6);W.disc.scale.set(sc,sc,1);
    }
  }
  orbG.position.copy(orb.p);
  if(orb.state==='ground'&&orb.glow>0)orbG.position.x+=(Math.random()-.5)*0.045*orb.glow;
  orbLight.position.copy(orb.p);
  updateMarkers(dt);
  if(!DUEL&&fxList.length)fxTick(dt); // flashes made outside the duel (by features) fade too
  FX.emit('frame',dt);
  // landing marker under a flying orb
  { orbMark.position.set(orb.p.x,0.003,orb.p.z);
    const s=1/(1+orb.p.y*0.25), base=orb.state==='air'?0.45:0.3;
    orbMark.scale.set(s*1.15,s*1.15,1);orbMark.material.opacity=(base+orb.glow*0.3)*s; }

  // sparks
  for(const p of sparks){
    if(!p.m.visible)continue;
    p.age+=dt;if(p.age>=p.life){p.m.visible=false;continue;}
    if(p.g)p.v.y-=p.g*dt;p.m.position.addScaledVector(p.v,dt);if(p.drag)p.v.multiplyScalar(Math.exp(-p.drag*dt));
    const u=p.age/p.life;p.m.scale.setScalar(Math.max(0.001,p.s*(1-u)));p.m.material.opacity=1-u*0.4;p.m.rotation.y+=dt*8;
  }
  // puffs
  for(const p of puffs){
    if(!p.m.visible)continue;
    p.age+=dt;if(p.age>=p.life){p.m.visible=false;continue;}
    p.m.position.addScaledVector(p.v,dt);p.v.multiplyScalar(Math.exp(-5*dt));
    const u=p.age/p.life, sc=p.s*(u<0.15?u/0.15:1-(u-0.15)/0.85);
    p.m.scale.setScalar(Math.max(0.001,sc));
  }

  // camera centre: player 1, or halfway between both players
  const two=buddy.human, sep=two?hdist(player.pos,buddy.pos):0;
  const pos=two?camC.set((player.pos.x+buddy.pos.x)/2,0,(player.pos.z+buddy.pos.z)/2):DUEL?camC.set(player.pos.x*0.6+orb.p.x*0.4,0,player.pos.z*0.6+orb.p.z*0.4):camC.copy(player.pos);
  const zoom=(DUEL?(PARTY?0.95:1.15):1)+clamp((sep-9)*0.05,0,0.9), camY=two?Math.max(player.y,buddy.y):player.y;
  // motes wrap around the view
  if(!reduce)for(let i=0;i<MOTES;i++)mp[i*3+1]+=dt*0.08;
  for(let i=0;i<MOTES;i++){
    const k=i*3;
    if(mp[k]-pos.x>SPAN/2)mp[k]-=SPAN;else if(mp[k]-pos.x<-SPAN/2)mp[k]+=SPAN;
    if(mp[k+2]-pos.z>SPAN/2)mp[k+2]-=SPAN;else if(mp[k+2]-pos.z<-SPAN/2)mp[k+2]+=SPAN;
    if(mp[k+1]>6)mp[k+1]-=30;
  }
  moteGeo.attributes.position.needsUpdate=true;

  // camera
  const ca2=1-Math.exp(-4*dt);
  tmp.set(pos.x,CAM_UP*zoom+camY*0.2,pos.z+CAM_BACK*zoom);camBase.lerp(tmp,ca2);
  tmp.set(pos.x,0.8+camY*0.5,pos.z);camLook.lerp(tmp,ca2);
  camera.position.copy(camBase);
  if(shakeHook)shake=shakeHook(camera,shake,dt); // a feature's own shake: moves the camera, returns what's left
  else if(shake>0.002){camera.position.x+=(Math.random()-.5)*shake*2.5;camera.position.y+=(Math.random()-.5)*shake*2.5;shake*=Math.exp(-9*dt);}
  camera.lookAt(camLook);
  FX.emit('camera',camera,camLook);
  FX.emit('placed',camera); // after every camera move: things that sit over the picture (bars, icons) place themselves

  // 1) world at low res  2) the solid at a finer res, with the wizards' depth so they still hide it  3) both stretched to the screen
  renderer.setRenderTarget(lowRT);renderer.setClearColor(0x000000,1);renderer.clear();
  camera.layers.set(0);camera.layers.enable(2);renderer.render(scene,camera);
  renderer.setRenderTarget(orbRT);renderer.setClearColor(0x000000,0);renderer.clear();
  camera.layers.set(0);scene.overrideMaterial=depthMat;renderer.render(scene,camera);scene.overrideMaterial=null;
  camera.layers.set(1);renderer.render(scene,camera);
  // a feature can take the finished picture and draw it to the screen its own way (post: {target(renderer), draw(renderer)})
  const postRT=post?post.target(renderer):null;
  renderer.setRenderTarget(postRT);renderer.setClearColor(0x000000,1);renderer.clear();
  renderer.render(blitScene,blitCam);renderer.render(orbBlit,blitCam);
  if(postRT){post.draw(renderer);renderer.setRenderTarget(null);}
  // corner badge, sitting just above its name
  hudPop*=Math.exp(-6*dt);
  hudSpin.rotation.y+=dt*0.55;hudSpin.rotation.x=0.25+Math.sin(time*0.7)*0.12;
  const hs=1+hudPop*0.35*Math.sin(hudPop*Math.PI);hudSpin.scale.setScalar(hs);
  if(!hudOff){
  renderer.setRenderTarget(hudRT);renderer.setClearColor(0x000000,0);renderer.clear();renderer.render(hudScene,hudCam);
  renderer.setRenderTarget(null);
  const nr=solidName.getBoundingClientRect();
  renderer.setViewport(nr.left,innerHeight-nr.top+2,HUD_PX,HUD_PX);renderer.render(hudBlit,blitCam);
  }
  renderer.setViewport(0,0,innerWidth,innerHeight);renderer.setClearColor(0x000000,1);
  requestAnimationFrame(frame);
}
if(DUEL){if(WATCH)player.human=false;duelReset();duelScore();}
// what features can reach (see engine/features.md): the scene, the wizards, the solid, the demon, effects and multipliers
FX.game={THREE,scene,camera,player,buddy,get youRing(){return youRing;},get nextRing(){return nextRing;},get you(){return player;},get mate(){return buddy;},ALL, // player and buddy: the blue and red wizards; you and mate: whoever you control now, and the other one
 orb,demon,SOLIDS,MOD,keys,DUEL,PARTY,
  get solid(){return cur;},setSolid(S){if(S&&S!==cur){orb.nextSolid=S;swapSolid();}},get time(){return time;},get pad(){return player.gp;},
  spark,sparkBurst,spawnPuffs,popup,rumble,knockDown,pushBack,fxRing,fxPillar,fxSphere,fxBurst,
  shake(k){shake=Math.max(shake,k);},
  motes,swapTo,passTarget,get stick(){return lastPin?{x:lastPin.ix,z:lastPin.iz}:{x:0,z:0};},get changeHook(){return changeHook;},set changeHook(f){changeHook=f||null;},
  makeWizard,joinCrew,leaveCrew,get brain(){return brain;},set brain(f){brain=f||null;},
  lobTo,shootAt:buddyShoot,demonNearest,demonAim,solidSpot,LOB_MAX,CATCH_R,orbMesh:orbG,get resScale(){return resScale;},set resScale(v){resScale=v>0?v:1;resize();},get hudOff(){return hudOff;},set hudOff(v){hudOff=!!v;},venoms,headCenter,get spitHook(){return spitHook;},set spitHook(f){spitHook=f||null;},get bossHook(){return bossHook;},set bossHook(f){bossHook=f||null;},orbLight,orbMark,demonParts,hurtDemon,hpBar,get post(){return post;},set post(v){post=v||null;},get blockPad(){return padBlock;},set blockPad(v){padBlock=!!v;},get padSkip(){return padSkip;},set padSkip(v){padSkip=v||null;},
  G,playerThrow,throwOrb,get throwHook(){return throwHook;},set throwHook(f){throwHook=f||null;},get padAlias(){return padAlias;},set padAlias(v){padAlias=v||null;},get padHook(){return padHook;},set padHook(f){padHook=f||null;},
  spawnDemon,get demonMax(){return DEMON_HP*MOD.hp;},legGroup,orbMark,orbLight,orbSpin,
  get shakeHook(){return shakeHook;},set shakeHook(f){shakeHook=f||null;},get aimHook(){return aimHook;},set aimHook(f){aimHook=f||null;}};
requestAnimationFrame(frame);
})();

