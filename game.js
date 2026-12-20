'use strict';
/* AETHERFALL — Blade of the Ember Vale. Original 3D action-adventure, Three.js/WebGL.
   All models are built procedurally in code (multi-part rigged characters, world, props);
   textures are painted on canvas at runtime; music/SFX are synthesized with WebAudio. */
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t;
const rand=(a,b)=>a+Math.random()*(b-a), randi=(a,b)=>Math.floor(rand(a,b+1));
const TAU=Math.PI*2;
function angLerp(a,b,t){let d=(b-a)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return a+d*t}
const V3=(x,y,z)=>new THREE.Vector3(x,y,z);

/* ---------------- settings / state ---------------- */
const SET=Object.assign({quality:'high',music:.7,sfx:.85,sens:1,invert:false},JSON.parse(localStorage.getItem('aetherfall_set')||'{}'));
const DIFF={easy:{label:'Easy',eHp:.7,eDmg:.55,score:.8},normal:{label:'Normal',eHp:1,eDmg:1,score:1},hard:{label:'Hard',eHp:1.45,eDmg:1.6,score:1.6}};
const HEROES=[
 {id:'sera',name:'Seraphine',title:'Knight of the Ember Order',desc:'A balanced blade-master sworn to protect the Vale. Her ember sword burns brighter with every combo.',hp:120,spd:1,dmg:1,skill:1,skin:0xf2c49b,hair:0x8a3b16,cloth:0x14635f,trim:0xd8a441,armor:0xb9c4cc,cape:0x5e1f24,weapon:'sword',hairStyle:'long',female:true},
 {id:'rowan',name:'Rowan',title:'Ranger of the Thornwood',desc:'Fastest feet in the Vale. Twin daggers, light leather, and a dodge that leaves only leaves behind.',hp:95,spd:1.22,dmg:.85,skill:.9,skin:0xd99e6f,hair:0x2c2018,cloth:0x3d5a2a,trim:0x9a7b4f,armor:0x6e5136,cape:0x24351e,weapon:'daggers',hairStyle:'short',female:false},
 {id:'lyra',name:'Lyra',title:'Stormcaller of Aetherfall',desc:'Fragile, fearless, and crackling with aether. Her whirlwind skill can clear a whole war-band.',hp:85,spd:.95,dmg:.95,skill:1.7,skin:0xf6d3b3,hair:0xd9d4e8,cloth:0x3a2a6e,trim:0x9fd8ff,armor:0x8f9bb8,cape:0x1d1440,weapon:'staff',hairStyle:'bun',female:true}];
let heroDef=HEROES[0], difficulty='normal', mode='story';
const G={state:'loading',time:0,score:0,kills:0,gold:60,potions:3,combo:0,comboT:0,quest:0,questCount:0,wave:0,startT:0,paused:false,upg:{blade:0,armor:0,boots:0}};

/* ---------------- audio (synthesized) ---------------- */
const AU={ctx:null,mus:null,sfxG:null,step:0,nextNote:0,muteReasons:{},
 get portalMuted(){return !!(this.muteReasons.pause||this.muteReasons.sound)},
 init(){if(this.ctx){if(!this.portalMuted&&this.ctx.state==='suspended'){try{const pr=this.ctx.resume();pr&&pr.catch&&pr.catch(()=>{});}catch(e){}}return;}const C=new(window.AudioContext||window.webkitAudioContext)();this.ctx=C;
  this.mus=C.createGain();this.mus.gain.value=SET.music*.5;this.mus.connect(C.destination);
  this.sfxG=C.createGain();this.sfxG.gain.value=SET.sfx;this.sfxG.connect(C.destination);this.applyVolume();
  this.nextNote=C.currentTime+.1;this.timer=setInterval(()=>this.schedule(),240);},
 /* Portal mute (ads/overlay): zeroes both gains without touching the player's
    own SET.music/SET.sfx, so restoring never un-mutes a player-muted game. */
 applyVolume(){if(!this.ctx||!this.mus||!this.sfxG)return;const m=this.portalMuted?0:1;
  this.mus.gain.value=SET.music*.5*m;this.sfxG.gain.value=SET.sfx*m;},
 setPortalMuted(v,reason){this.muteReasons[reason||'pause']=!!v;this.applyVolume();
  if(this.ctx){try{const pr=this.portalMuted?this.ctx.suspend():this.ctx.resume();pr&&pr.catch&&pr.catch(()=>{});}catch(e){}}},
 note(f,t,d,type,g,dest){const C=this.ctx,o=C.createOscillator(),gn=C.createGain();o.type=type;o.frequency.value=f;
  gn.gain.setValueAtTime(0,t);gn.gain.linearRampToValueAtTime(g,t+.03);gn.gain.exponentialRampToValueAtTime(.0001,t+d);
  o.connect(gn);gn.connect(dest||this.mus);o.start(t);o.stop(t+d+.05);},
 schedule(){if(!this.ctx)return;const chords=[[220,261.6,329.6],[174.6,220,261.6],[196,246.9,293.7],[164.8,220,261.6]];
  const mel=[440,523.3,659.3,523.3,587.3,440,392,493.9];
  while(this.nextNote<this.ctx.currentTime+.6){const bar=Math.floor(this.step/8)%4;
   if(this.step%8===0)chords[bar].forEach(f=>this.note(f,this.nextNote,3.4,'triangle',.05));
   if(this.step%2===0)this.note(mel[this.step%8]*(bar===3?.89:1),this.nextNote,1.1,'sine',.045);
   this.step++;this.nextNote+=.42;}},
 sfx(name){if(!this.ctx)return;const C=this.ctx,t=C.currentTime;
  const noise=(d,f,g,type='bandpass')=>{const len=C.sampleRate*d,buf=C.createBuffer(1,len,C.sampleRate),ch=buf.getChannelData(0);
   for(let i=0;i<len;i++)ch[i]=(Math.random()*2-1)*(1-i/len);const s=C.createBufferSource();s.buffer=buf;
   const fl=C.createBiquadFilter();fl.type=type;fl.frequency.value=f;const gn=C.createGain();gn.gain.value=g;
   s.connect(fl);fl.connect(gn);gn.connect(this.sfxG);s.start(t);};
  const tone=(f0,f1,d,type,g)=>{const o=C.createOscillator(),gn=C.createGain();o.type=type;
   o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(Math.max(30,f1),t+d);
   gn.gain.setValueAtTime(g,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn);gn.connect(this.sfxG);o.start(t);o.stop(t+d);};
  ({swing:()=>noise(.16,1400,.25),hit:()=>{noise(.12,500,.5,'lowpass');tone(160,60,.14,'square',.18)},
    hurt:()=>tone(320,140,.2,'sawtooth',.16),jump:()=>tone(300,620,.16,'sine',.1),
    dodge:()=>noise(.22,900,.2),skill:()=>{noise(.6,700,.4);tone(220,880,.55,'triangle',.14)},
    coin:()=>{tone(1180,1180,.09,'square',.07);setTimeout(()=>tone(1560,1560,.14,'square',.07),70)},
    potion:()=>tone(500,900,.3,'sine',.12),quest:()=>{[523,659,784,1046].forEach((f,i)=>setTimeout(()=>tone(f,f,.35,'triangle',.14),i*110))},
    die:()=>tone(400,50,.7,'sawtooth',.2),roar:()=>{tone(90,55,1,'sawtooth',.4);noise(1,300,.35,'lowpass')},
    slam:()=>{noise(.5,140,.8,'lowpass');tone(70,35,.5,'sine',.5)},step:()=>noise(.07,420,.06,'lowpass'),
    crystal:()=>tone(1320,1980,.4,'sine',.12),ui:()=>tone(700,700,.06,'triangle',.06)}[name]||(()=>{}))();}
};

/* Portal pause/sound events (GamePix SDK v3 pause/resume/soundOff/soundOn):
   mute all audio and pause gameplay during ads/overlays, restore after.
   Gameplay is only auto-resumed if this handler paused it, so a player's own
   pause menu / dialog / death screen is never dismissed by the portal. */
let portalPausedGame=false;
function portalPause(){AU.setPortalMuted(true,'pause');
 if(G.state==='play'&&!G.paused){G.paused=true;portalPausedGame=true;}}
function portalResume(){AU.setPortalMuted(false,'pause');
 if(portalPausedGame){portalPausedGame=false;if(G.state==='play')G.paused=false;}}
window.__portalPause=portalPause;window.__portalResume=portalResume;
window.__portalSoundOff=()=>AU.setPortalMuted(true,'sound');
window.__portalSoundOn=()=>AU.setPortalMuted(false,'sound');

/* ---------------- renderer / scene ---------------- */
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.28;$('game').appendChild(renderer.domElement);
const scene=new THREE.Scene();scene.fog=new THREE.Fog(0xc8d8e4,70,330);
const camera=new THREE.PerspectiveCamera(58,1,.1,900);
function resize(){const w=innerWidth,h=innerHeight;camera.aspect=w/h;camera.updateProjectionMatrix();
 const pr=SET.quality==='high'?Math.min(devicePixelRatio,2):SET.quality==='medium'?Math.min(devicePixelRatio,1.4):1;
 renderer.setPixelRatio(pr);renderer.setSize(w,h);}
addEventListener('resize',resize);
const hemi=new THREE.HemisphereLight(0xcfe4ff,0x6b7d50,1.25);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffe3b0,2.6);sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-42;sun.shadow.camera.right=42;
sun.shadow.camera.top=42;sun.shadow.camera.bottom=-42;sun.shadow.camera.far=160;sun.shadow.bias=-.0006;
scene.add(sun);scene.add(sun.target);

/* sky dome + clouds */
const sky=new THREE.Mesh(new THREE.SphereGeometry(640,24,14),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,
 vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec3 vP;void main(){float h=normalize(vP).y;vec3 c=mix(vec3(.98,.82,.62),vec3(.36,.58,.85),smoothstep(-.05,.55,h));c=mix(c,vec3(.16,.3,.62),smoothstep(.5,1.,h));gl_FragColor=vec4(c,1.);}'}));
scene.add(sky);
function canvasTex(w,h,fn,rx=1,ry=1){const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);
 t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;}
const cloudTex=canvasTex(256,128,(g,w,h)=>{g.clearRect(0,0,w,h);for(let i=0;i<26;i++){const x=rand(30,w-30),y=rand(45,h-35),r=rand(16,42);
 const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'rgba(255,255,255,.85)');gr.addColorStop(1,'rgba(255,255,255,0)');
 g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,TAU);g.fill();}});
const clouds=[];
for(let i=0;i<22;i++){const m=new THREE.Sprite(new THREE.SpriteMaterial({map:cloudTex,transparent:true,opacity:rand(.5,.9),depthWrite:false}));
 m.position.set(rand(-420,420),rand(65,120),rand(-420,420));m.scale.set(rand(60,130),rand(18,34),1);scene.add(m);clouds.push(m);}

/* ---------------- painted textures ---------------- */
function noiseOver(g,w,h,n,cols,s0,s1){for(let i=0;i<n;i++){g.fillStyle=cols[randi(0,cols.length-1)];
 g.globalAlpha=rand(.12,.4);const s=rand(s0,s1);g.fillRect(rand(0,w),rand(0,h),s,s*rand(.4,1.4));}g.globalAlpha=1;}
const TEX={
 grass:canvasTex(256,256,(g,w,h)=>{g.fillStyle='#5d8a3c';g.fillRect(0,0,w,h);
  noiseOver(g,w,h,2600,['#4c7830','#6fa04a','#7fb356','#3f6628','#93bd63'],2,7);
  g.strokeStyle='rgba(140,190,90,.5)';for(let i=0;i<500;i++){const x=rand(0,w),y=rand(0,h);g.beginPath();g.moveTo(x,y);g.lineTo(x+rand(-2,2),y-rand(3,7));g.stroke();}},46,46),
 stone:canvasTex(256,256,(g,w,h)=>{g.fillStyle='#8d8a82';g.fillRect(0,0,w,h);
  for(let y=0;y<4;y++)for(let x=0;x<3;x++){const ox=(y%2)*42;g.fillStyle=['#97938a','#837f76','#a19c92'][randi(0,2)];
   g.fillRect(x*86+ox-42+3,y*64+3,80,58);}noiseOver(g,w,h,900,['#6e6a62','#b0aa9e','#7c786e'],2,6);
  g.strokeStyle='rgba(60,58,52,.8)';g.lineWidth=3;for(let y=0;y<=4;y++){g.beginPath();g.moveTo(0,y*64);g.lineTo(w,y*64);g.stroke();}},2,2),
 wood:canvasTex(256,256,(g,w,h)=>{g.fillStyle='#7a5636';g.fillRect(0,0,w,h);
  for(let x=0;x<6;x++){g.fillStyle=['#85603c','#6e4e30','#7d5836'][randi(0,2)];g.fillRect(x*43+2,0,39,h);
   g.strokeStyle='rgba(70,45,22,.55)';for(let i=0;i<9;i++){g.beginPath();const px=x*43+rand(5,38);g.moveTo(px,0);
    g.bezierCurveTo(px+rand(-4,4),h*.33,px+rand(-4,4),h*.66,px,h);g.stroke();}}},1,1),
 roof:canvasTex(256,256,(g,w,h)=>{g.fillStyle='#8a4632';g.fillRect(0,0,w,h);
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){g.fillStyle=['#97503a','#7c3e2c','#a55a40','#8f4a34'][randi(0,3)];
   g.beginPath();g.arc(x*32+16+(y%2)*16,y*32+30,17,Math.PI,0);g.fill();
   g.strokeStyle='rgba(70,30,18,.6)';g.stroke();}},3,2),
 plaster:canvasTex(256,256,(g,w,h)=>{g.fillStyle='#e6d7b8';g.fillRect(0,0,w,h);
  noiseOver(g,w,h,700,['#d9c69e','#f2e6ca','#cdbb92'],4,16);},1,1),
 dirt:canvasTex(256,256,(g,w,h)=>{g.fillStyle='#8a6f4d';g.fillRect(0,0,w,h);
  noiseOver(g,w,h,1600,['#755c3e','#9c8058','#a89068','#66502f'],2,8);},8,8)};
const MAT={
 grass:new THREE.MeshStandardMaterial({map:TEX.grass,roughness:1}),
 stone:new THREE.MeshStandardMaterial({map:TEX.stone,roughness:.95}),
 stoneDark:new THREE.MeshStandardMaterial({map:TEX.stone,color:0x9a958c,roughness:1}),
 wood:new THREE.MeshStandardMaterial({map:TEX.wood,roughness:.9}),
 woodDark:new THREE.MeshStandardMaterial({map:TEX.wood,color:0x8a6f52,roughness:.95}),
 roof:new THREE.MeshStandardMaterial({map:TEX.roof,roughness:.9}),
 plaster:new THREE.MeshStandardMaterial({map:TEX.plaster,roughness:.95}),
 dirt:new THREE.MeshStandardMaterial({map:TEX.dirt,roughness:1}),
 leaf:new THREE.MeshStandardMaterial({color:0x4a7d33,roughness:1,flatShading:true}),
 leaf2:new THREE.MeshStandardMaterial({color:0x639544,roughness:1,flatShading:true}),
 leaf3:new THREE.MeshStandardMaterial({color:0xb5762e,roughness:1,flatShading:true}),
 trunk:new THREE.MeshStandardMaterial({map:TEX.wood,color:0x9a7a58,roughness:1}),
 rock:new THREE.MeshStandardMaterial({color:0x8b8d90,roughness:1,flatShading:true}),
 gold:new THREE.MeshStandardMaterial({color:0xd8a441,metalness:.85,roughness:.3}),
 steel:new THREE.MeshStandardMaterial({color:0xc9d4dc,metalness:.9,roughness:.28}),
 iron:new THREE.MeshStandardMaterial({color:0x565d66,metalness:.8,roughness:.45}),
 glowAmber:new THREE.MeshStandardMaterial({color:0xffb03a,emissive:0xff7a12,emissiveIntensity:2.2}),
 glowTeal:new THREE.MeshStandardMaterial({color:0x9ff5e2,emissive:0x18b7a5,emissiveIntensity:1.8}),
 window:new THREE.MeshStandardMaterial({color:0xffd98a,emissive:0xffa63a,emissiveIntensity:1.5})};
function std(color,rough=.85,metal=0,flat=false){return new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal,flatShading:flat});}
function mesh(geo,mat,x=0,y=0,z=0,shadow=true){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);
 m.castShadow=shadow;m.receiveShadow=true;return m;}
const BOX=(w,h,d)=>new THREE.BoxGeometry(w,h,d), CYL=(rt,rb,h,s=12)=>new THREE.CylinderGeometry(rt,rb,h,s),
 SPH=(r,w=16,h=12)=>new THREE.SphereGeometry(r,w,h), CONE=(r,h,s=12)=>new THREE.ConeGeometry(r,h,s),
 CAP=(r,l,s=8)=>new THREE.CapsuleGeometry(r,l,s,12);

/* ---------------- terrain ---------------- */
const WORLD_R=148;
const ZONES=[
 {id:'village',name:'Ember Village',x:0,z:2,r:30,color:'#8a7a5e'},
 {id:'forest',name:'Thornwood Deep',x:-98,z:58,r:36,color:'#2e5a38',desc:'Ancient pines hide wolves and old treasure.'},
 {id:'hamlet',name:'Millbrook Hamlet',x:-72,z:104,r:30,color:'#a8895a',desc:'A quiet second village at the forest edge.'},
 {id:'camp',name:'Thornkin War-Camp',x:18,z:118,r:29,color:'#9c4a34',desc:'Raider tents. Expect a fight, and loot.'},
 {id:'swamp',name:'Mistfen Swamp',x:98,z:88,r:37,color:'#4a6b4f',desc:'Still black water and dead trees.'},
 {id:'ruins',name:'Sunken Ruins of Aurel',x:112,z:-18,r:31,color:'#b8a888',desc:'Broken columns of a fallen kingdom.'},
 {id:'snow',name:'Snowpeak Reach',x:88,z:-98,r:39,color:'#e8f0f8',desc:'Wind, snow and hungry wolves.'},
 {id:'castle',name:'Ember Castle',x:-40,z:-40,r:26,color:'#7a5fd0'},
 {id:'arena',name:'Stone Circle',x:0,z:-56,r:22,color:'#c9c9c9'}];
function groundH(x,z){const d=Math.hypot(x,z);
 let h=Math.sin(x*.055)*Math.cos(z*.047)*2.1+Math.sin(x*.021+2)*Math.cos(z*.03)*3.2
      +Math.sin(x*.013-1)*Math.cos(z*.017+3)*2.6;
 const flat=clamp((d-24)/34,0,1);h*=flat*flat;
 h+=Math.pow(clamp((d-138)/42,0,1),2)*22;
 const lake=Math.hypot(x-34,z-30);h-=Math.pow(clamp(1-lake/17,0,1),2)*3.4;
 const hill=Math.hypot(x+40,z+40);h+=Math.pow(clamp(1-hill/26,0,1),2)*7;
 const arena=Math.hypot(x,z+56);h=lerp(h,1.1,clamp(1-arena/17,0,1));
 const pads=[[-98,58,40,1.3],[-72,104,34,1.0],[18,118,33,.9],[98,88,42,-.7],[112,-18,35,1.7],[88,-98,52,6.8]];
 for(const[px,pz,pr,ph]of pads){const pd=Math.hypot(x-px,z-pz);
  const k=clamp(1-pd/pr,0,1);h=lerp(h,ph,k*k*(3-2*k));}
 const swampLake=Math.hypot(x-98,z-88);h-=Math.pow(clamp(1-swampLake/20,0,1),2)*1.6;
 return h;}
const colliders=[]; // {x,z,r}
{
 const geo=new THREE.PlaneGeometry(400,400,128,128);geo.rotateX(-Math.PI/2);
 const pos=geo.attributes.position,cols=[];
 const cGrass=new THREE.Color(0xffffff),cDry=new THREE.Color(0xcbb877),cRock=new THREE.Color(0x9a9a98),cSand=new THREE.Color(0xe2cf9e);
 for(let i=0;i<pos.count;i++){const x=pos.getX(i),z=pos.getZ(i),h=groundH(x,z);pos.setY(i,h);
  const lake=Math.hypot(x-34,z-30);let c=cGrass.clone();
  if(h>7)c.lerp(cRock,clamp((h-7)/7,0,1));else if(h>3.4)c.lerp(cDry,.45);
  if(lake<19)c.lerp(cSand,clamp(1-lake/19,0,1)*.9);
  const snowD=Math.hypot(x-88,z+98);if(snowD<52)c.lerp(new THREE.Color(2.3,2.45,2.65),clamp(1-snowD/52,0,1)*.97);
  const swampD=Math.hypot(x-98,z-88);if(swampD<42)c.lerp(new THREE.Color(.32,.42,.3),clamp(1-swampD/42,0,1)*.85);
  const forestD=Math.hypot(x+98,z-58);if(forestD<42)c.lerp(new THREE.Color(.42,.62,.36),clamp(1-forestD/42,0,1)*.7);
  const ruinD=Math.hypot(x-112,z+18);if(ruinD<34)c.lerp(new THREE.Color(0xcbb98e),clamp(1-ruinD/34,0,1)*.55);
  cols.push(c.r,c.g,c.b);}
 geo.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));geo.computeVertexNormals();
 const ground=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({map:TEX.grass,vertexColors:true,roughness:1}));
 ground.receiveShadow=true;scene.add(ground);
 /* dirt paths */
 const pathMat=new THREE.MeshStandardMaterial({map:TEX.dirt,roughness:1,polygonOffset:true,polygonOffsetFactor:-1});
 function path(x0,z0,x1,z1,w){const len=Math.hypot(x1-x0,z1-z0),seg=Math.ceil(len/2);
  const g=new THREE.PlaneGeometry(w,len,1,seg);g.rotateX(-Math.PI/2);
  const p=g.attributes.position,ang=Math.atan2(x1-x0,z1-z0);
  for(let i=0;i<p.count;i++){const lx=p.getX(i),lz=p.getZ(i)+len/2;
   const wx=x0+Math.sin(ang)*lz+Math.cos(ang)*lx,wz=z0+Math.cos(ang)*lz-Math.sin(ang)*lx;
   p.setX(i,wx);p.setZ(i,wz);p.setY(i,groundH(wx,wz)+.045);}
  g.computeVertexNormals();const m=new THREE.Mesh(g,pathMat);m.receiveShadow=true;scene.add(m);}
 path(0,14,0,-40,3.4);path(0,2,26,22,2.8);path(0,2,-26,-8,2.8);path(-6,-6,-34,-34,3);
 path(-4,16,-34,52,3);path(-34,52,-66,96,3);path(-66,96,-92,64,2.6);
 path(4,18,12,62,3);path(12,62,18,110,3);path(24,112,62,100,2.8);path(62,100,90,90,2.8);
 path(40,26,72,58,2.6);path(72,58,92,84,2.6);
 path(28,-6,66,-12,2.8);path(66,-12,104,-16,2.8);
 path(10,-44,44,-70,2.8);path(44,-70,78,-92,2.8);
 /* lake */
 const water=new THREE.Mesh(new THREE.CircleGeometry(15.5,40),
  new THREE.MeshStandardMaterial({color:0x2e7fa8,transparent:true,opacity:.82,roughness:.15,metalness:.35}));
 water.rotation.x=-Math.PI/2;water.position.set(34,groundH(34,30)+1.15,30);scene.add(water);
 window.__water=water;
 const swampWater=new THREE.Mesh(new THREE.CircleGeometry(17,36),
  new THREE.MeshStandardMaterial({color:0x2c4a3e,transparent:true,opacity:.86,roughness:.12,metalness:.3}));
 swampWater.rotation.x=-Math.PI/2;swampWater.position.set(98,groundH(98,88)+.85,88);scene.add(swampWater);
 const iceLake=new THREE.Mesh(new THREE.CircleGeometry(11,32),
  new THREE.MeshStandardMaterial({color:0xbfe0f2,transparent:true,opacity:.92,roughness:.08,metalness:.25}));
 iceLake.rotation.x=-Math.PI/2;iceLake.position.set(76,groundH(76,-84)+.32,-84);scene.add(iceLake);
}

/* ---------------- world building ---------------- */
/* merge static meshes by material to cut draw calls */
function mergeGeoms(geoms){let total=0;const parts=geoms.map(g=>{const n=g.index?g.toNonIndexed():g;total+=n.attributes.position.count;return n;});
 const pos=new Float32Array(total*3),nor=new Float32Array(total*3),uv=new Float32Array(total*2);let o=0;
 parts.forEach(g=>{const c=g.attributes.position.count;
  pos.set(g.attributes.position.array,o*3);
  if(g.attributes.normal)nor.set(g.attributes.normal.array,o*3);
  if(g.attributes.uv)uv.set(g.attributes.uv.array,o*2);o+=c;});
 const out=new THREE.BufferGeometry();
 out.setAttribute('position',new THREE.BufferAttribute(pos,3));
 out.setAttribute('normal',new THREE.BufferAttribute(nor,3));
 out.setAttribute('uv',new THREE.BufferAttribute(uv,2));return out;}
function batchStatic(group,exclude=new Set()){
 group.updateMatrixWorld(true);
 const inv=new THREE.Matrix4().copy(group.matrixWorld).invert();
 const byMat=new Map(),keep=[];
 group.traverse(o=>{if(o.isMesh&&!exclude.has(o)){
   const rel=new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld);
   const g=o.geometry.clone().applyMatrix4(rel);
   if(!byMat.has(o.material))byMat.set(o.material,[]);
   byMat.get(o.material).push(g);}else if(o!==group&&o.parent===group&&exclude.has(o))keep.push(o);});
 [...group.children].forEach(c=>{if(!exclude.has(c))group.remove(c);});
 byMat.forEach((geoms,mat)=>{const m=new THREE.Mesh(mergeGeoms(geoms),mat);
  m.castShadow=true;m.receiveShadow=true;group.add(m);});
 return group;}

const smokePuffs=[],lanternLights=[];
function house(x,z,rot,s=1,roofMat){const g=new THREE.Group();const y=groundH(x,z);
 g.position.set(x,y,z);g.rotation.y=rot;g.scale.setScalar(s);
 const base=mesh(BOX(5.4,3.1,4.4),MAT.plaster,0,1.55,0);g.add(base);
 const stoneBase=mesh(BOX(5.7,.8,4.7),MAT.stone,0,.4,0);g.add(stoneBase);
 /* timber frame */
 const beam=MAT.woodDark;
 [[-2.65,-2.15],[2.65,-2.15],[-2.65,2.15],[2.65,2.15]].forEach(([bx,bz])=>g.add(mesh(BOX(.26,3.1,.26),beam,bx,1.55,bz)));
 g.add(mesh(BOX(5.6,.26,.26),beam,0,3.05,2.18));g.add(mesh(BOX(5.6,.26,.26),beam,0,3.05,-2.18));
 g.add(mesh(BOX(.26,.26,4.5),beam,-2.68,3.05,0));g.add(mesh(BOX(.26,.26,4.5),beam,2.68,3.05,0));
 const diag=mesh(BOX(.2,2.4,.16),beam,-1.7,1.7,2.22);diag.rotation.z=.7;g.add(diag);
 const diag2=mesh(BOX(.2,2.4,.16),beam,1.7,1.7,2.22);diag2.rotation.z=-.7;g.add(diag2);
 /* roof prism */
 const roofGeo=new THREE.CylinderGeometry(0,3.6,2.5,4,1);roofGeo.rotateY(Math.PI/4);roofGeo.scale(1.18,1,.98);
 const roof=mesh(roofGeo,roofMat||MAT.roof,0,4.35,0);g.add(roof);
 g.add(mesh(BOX(5.9,.22,.3),MAT.woodDark,0,5.55,0));
 /* door + windows */
 const door=mesh(BOX(1.05,2.1,.12),MAT.wood,0,1.25,2.24);g.add(door);
 g.add(mesh(SPH(.07),MAT.gold,.36,1.25,2.34));
 [-1.75,1.75].forEach(wx=>{g.add(mesh(BOX(.92,1.05,.1),MAT.woodDark,wx,1.95,2.22));
  g.add(mesh(BOX(.74,.87,.12),MAT.window,wx,1.95,2.24,false));
  g.add(mesh(BOX(.07,.87,.14),MAT.woodDark,wx,1.95,2.25,false));
  g.add(mesh(BOX(.74,.07,.14),MAT.woodDark,wx,1.95,2.25,false));
  const box=mesh(BOX(1,.3,.4),MAT.wood,wx,1.28,2.4);g.add(box);
  for(let i=0;i<5;i++)g.add(mesh(SPH(.11,8,6),std([0xd94f6a,0xe8a13a,0xc95fd9][i%3]),wx-.36+i*.18,1.5,2.42,false));});
 /* chimney + smoke */
 g.add(mesh(BOX(.62,1.7,.62),MAT.stone,1.7,5.2,-.8));
 batchStatic(g);scene.add(g);colliders.push({x,z,r:3.4*s});
 smokePuffs.push({x:x+Math.cos(rot)*1.7*s-Math.sin(rot)*-.8*s,y:y+6.1*s,z:z-Math.sin(rot)*1.7*s-Math.cos(rot)*-.8*s,t:Math.random()});
 return g;}
function tower(x,z,h,r,roofColor){const g=new THREE.Group();const y=groundH(x,z);g.position.set(x,y,z);
 g.add(mesh(CYL(r*.92,r,h,14),MAT.stone,0,h/2,0));
 g.add(mesh(CYL(r*1.16,r*1.05,1,14),MAT.stoneDark,0,h+.4,0));
 for(let i=0;i<10;i++){const a=i/10*TAU;g.add(mesh(BOX(.55,.85,.4),MAT.stoneDark,Math.sin(a)*r*1.08,h+1.25,Math.cos(a)*r*1.08));}
 const cone=mesh(CONE(r*1.42,h*.42,14),std(roofColor,.8),0,h+1.6+h*.21,0);g.add(cone);
 g.add(mesh(CYL(.04,.04,2.2,6),MAT.iron,0,h+1.6+h*.42+1,0));
 const flag=mesh(new THREE.PlaneGeometry(1.5,.85,6,1),new THREE.MeshStandardMaterial({color:0x14635f,side:THREE.DoubleSide}),.78,h+1.6+h*.42+1.6,0);
 g.add(flag);g.userData.flag=flag;
 for(let i=0;i<3;i++){const a=rand(0,TAU);const win=mesh(BOX(.5,.85,.12),MAT.window,Math.sin(a)*(r+.02),h*(.35+i*.22),Math.cos(a)*(r+.02),false);
  win.lookAt(x+Math.sin(a)*10,y+h*(.35+i*.22),z+Math.cos(a)*10);g.add(win);}
 batchStatic(g,new Set([flag]));scene.add(g);colliders.push({x,z,r:r+.5});return g;}
const flags=[];
function castle(){const x=-40,z=-40,y=groundH(x,z);const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=.7;
 const keep=mesh(BOX(13,15,11),MAT.stone,0,7.5,0);g.add(keep);
 g.add(mesh(BOX(14,1.4,12),MAT.stoneDark,0,15.4,0));
 for(let i=0;i<7;i++){g.add(mesh(BOX(1.1,1.6,.8),MAT.stoneDark,-6+i*2,16.6,5.4));g.add(mesh(BOX(1.1,1.6,.8),MAT.stoneDark,-6+i*2,16.6,-5.4));}
 const gate=mesh(BOX(3.4,5,.4),MAT.woodDark,0,2.5,5.6);g.add(gate);
 const arch=mesh(new THREE.TorusGeometry(1.9,.42,8,14,Math.PI),MAT.stoneDark,0,5,5.6);g.add(arch);
 [-4.4,4.4].forEach(wx=>{for(let r=0;r<3;r++)g.add(mesh(BOX(.8,1.5,.2),MAT.window,wx,5+r*3.6,5.56,false));});
 const roof=mesh(CONE(8.6,5.5,4),std(0x2a4a6e,.8),0,19.4,0);roof.rotation.y=Math.PI/4;g.add(roof);
 batchStatic(g);scene.add(g);colliders.push({x,z,r:9});
 flags.push(tower(-52,-30,17,3,0x2a4a6e).userData.flag);flags.push(tower(-29,-51,14,2.6,0x5e1f24).userData.flag);}
const treeList=[];
function tree(x,z,s=1,pine=false){treeList.push({x,y:groundH(x,z),z,s:s*rand(.85,1.25),rot:rand(0,TAU),pine});
 colliders.push({x,z,r:.55*s});}
function buildTreesInstanced(){
 const dummy=new THREE.Object3D(),col=new THREE.Color();
 const trunks=new THREE.InstancedMesh(CYL(.17,.3,2.3,7),MAT.trunk,treeList.length);
 const blobs=[];const cones=[];
 treeList.forEach(t=>{dummy.position.set(t.x,t.y+1.15*t.s,t.z);dummy.rotation.set(0,t.rot,0);
  dummy.scale.setScalar(t.s);dummy.updateMatrix();
  trunks.setMatrixAt(treeList.indexOf(t),dummy.matrix);
  if(t.pine){[2.6,3.9,5].forEach((yy,i)=>cones.push({t,yy,r:1.7-i*.42}));}
  else{const cols=[0x4a7d33,0x639544,0x639544,0xb5762e];
   [[0,3.6,0,1.75],[1.1,2.9,.4,1.05],[-1.05,3.1,-.3,1.15],[.2,4.6,-.7,1],[-.4,2.8,.9,.9]]
   .forEach(([bx,by,bz,r])=>blobs.push({t,bx,by,bz,r,c:cols[randi(0,3)]}));}});
 trunks.castShadow=true;trunks.receiveShadow=true;scene.add(trunks);
 const blobMesh=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),
  new THREE.MeshStandardMaterial({roughness:1,flatShading:true}),blobs.length);
 blobs.forEach((b,i)=>{const cs=Math.cos(b.t.rot),sn=Math.sin(b.t.rot);
  dummy.position.set(b.t.x+(b.bx*cs+b.bz*sn)*b.t.s,b.t.y+b.by*b.t.s,b.t.z+(-b.bx*sn+b.bz*cs)*b.t.s);
  dummy.rotation.set(0,b.t.rot,0);dummy.scale.set(b.r*b.t.s,b.r*b.t.s*1.1,b.r*b.t.s);
  dummy.updateMatrix();blobMesh.setMatrixAt(i,dummy.matrix);
  blobMesh.setColorAt(i,col.setHex(b.c));});
 blobMesh.castShadow=true;blobMesh.receiveShadow=true;scene.add(blobMesh);
 const coneMesh=new THREE.InstancedMesh(CONE(1,2.1,8),std(0x2e5a38,1,0,true),cones.length);
 cones.forEach((c,i)=>{dummy.position.set(c.t.x,c.t.y+c.yy*c.t.s,c.t.z);
  dummy.rotation.set(0,c.t.rot,0);dummy.scale.set(c.r*c.t.s,c.t.s,c.r*c.t.s);
  dummy.updateMatrix();coneMesh.setMatrixAt(i,dummy.matrix);});
 coneMesh.castShadow=true;coneMesh.receiveShadow=true;scene.add(coneMesh);}
function rock(x,z,s){const m=mesh(new THREE.IcosahedronGeometry(s,0),MAT.rock,x,groundH(x,z)+s*.4,z);
 m.scale.y=rand(.6,.9);m.rotation.set(rand(0,3),rand(0,3),rand(0,3));scene.add(m);
 if(s>.8)colliders.push({x,z,r:s*.95});}
function lantern(x,z){const y=groundH(x,z);const g=new THREE.Group();g.position.set(x,y,z);
 g.add(mesh(CYL(.07,.1,2.7,8),MAT.woodDark,0,1.35,0));
 g.add(mesh(BOX(.55,.09,.09),MAT.woodDark,.24,2.66,0));
 const lamp=mesh(BOX(.34,.44,.34),MAT.glowAmber,.48,2.32,0,false);g.add(lamp);
 g.add(mesh(CONE(.34,.26,4),MAT.iron,.48,2.66,0));
 batchStatic(g);scene.add(g);colliders.push({x,z,r:.3});
 if(lanternLights.length<7){const L=new THREE.PointLight(0xffa63a,14,13,1.8);L.position.set(x+.48,y+2.3,z);scene.add(L);lanternLights.push(L);}}
function fence(x,z,rot,len){const g=new THREE.Group();g.position.set(x,groundH(x,z),z);g.rotation.y=rot;
 for(let i=0;i<=len;i++){const px=-len/2+i*1.4;g.add(mesh(BOX(.13,1.05,.13),MAT.wood,px,.52+ (groundH(x+Math.cos(rot)*px,z-Math.sin(rot)*px)-groundH(x,z)),0));}
 [.82,.42].forEach(yy=>{const r=mesh(BOX(len*1.4,.1,.07),MAT.wood,0,yy,0);g.add(r);});batchStatic(g);scene.add(g);}
function crystalShrine(x,z,color){const g=new THREE.Group();const y=groundH(x,z);g.position.set(x,y,z);
 g.add(mesh(CYL(2.3,2.7,.5,9),MAT.stoneDark,0,.25,0));
 for(let i=0;i<6;i++){const a=i/6*TAU;const p=mesh(BOX(.5,rand(1.6,2.6),.5),MAT.stone,Math.sin(a)*2.1,1,Math.cos(a)*2.1);
  p.rotation.y=a;p.rotation.z=rand(-.08,.08);g.add(p);}
 const cry=mesh(new THREE.OctahedronGeometry(.62,0),new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:1.6,roughness:.15,metalness:.2,flatShading:true}),0,1.7,0);
 g.add(cry);g.userData.cry=cry;
 const beam=mesh(CYL(.16,.42,26,10),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.32,blending:THREE.AdditiveBlending,depthWrite:false}),0,14,0,false);
 g.add(beam);batchStatic(g,new Set([cry,beam]));scene.add(g);colliders.push({x,z,r:1.1});
 return{x,z,g,cry,taken:false};}
let shrines=[];let chests=[];const discoveredZones=new Set();

function tent(x,z,rot,color){const g=new THREE.Group();g.position.set(x,groundH(x,z),z);g.rotation.y=rot;
 const prism=new THREE.CylinderGeometry(0,2.5,2.6,4,1);prism.rotateY(Math.PI/4);prism.scale(1.25,1,.9);
 g.add(mesh(prism,std(color,.95),0,1.3,0));
 g.add(mesh(BOX(1.1,1.7,.1),std(0x241a12,.95),0,.85,1.62));
 g.add(mesh(CYL(.05,.05,3.4,6),MAT.woodDark,0,1.7,0));
 const flag=mesh(new THREE.PlaneGeometry(1.1,.6),new THREE.MeshStandardMaterial({color:0x9c3a34,side:THREE.DoubleSide}),.58,3.15,0);
 g.add(flag);flags.push(flag);
 g.add(mesh(CYL(.42,.36,.75,10),MAT.wood,2.1,.38,.8));
 g.add(mesh(BOX(.75,.75,.75),MAT.wood,-2,.38,.6));
 batchStatic(g,new Set([flag]));scene.add(g);colliders.push({x,z,r:2.6});}
function deadTree(x,z,s=1){const g=new THREE.Group();g.position.set(x,groundH(x,z),z);g.scale.setScalar(s);
 const bark=std(0x4a4038,1,0,true);
 const trunk=mesh(CYL(.14,.34,3.6,7),bark,0,1.8,0);trunk.rotation.z=rand(-.12,.12);g.add(trunk);
 for(let i=0;i<5;i++){const a=i/5*TAU+rand(-.4,.4);
  const br=mesh(CYL(.03,.09,rand(1.2,2),6),bark,Math.sin(a)*.7,3.1+rand(0,.7),Math.cos(a)*.7);
  br.rotation.z=Math.sin(a)*1.05;br.rotation.x=-Math.cos(a)*1.05;g.add(br);}
 batchStatic(g);scene.add(g);colliders.push({x,z,r:.45*s});}
function ruinColumn(x,z,h,broken){const g=new THREE.Group();g.position.set(x,groundH(x,z),z);
 g.add(mesh(BOX(1.5,.5,1.5),MAT.stoneDark,0,.25,0));
 g.add(mesh(CYL(.52,.6,h,12),MAT.stone,0,.5+h/2,0));
 if(!broken)g.add(mesh(BOX(1.45,.45,1.45),MAT.stoneDark,0,.72+h,0));
 else{const rub=mesh(new THREE.IcosahedronGeometry(.55,0),MAT.rock,1.1,.35,.6);g.add(rub);}
 batchStatic(g);scene.add(g);colliders.push({x,z,r:.95});}
function treasureChest(x,z,gold,rot=0){const g=new THREE.Group();g.position.set(x,groundH(x,z),z);g.rotation.y=rot;
 g.add(mesh(BOX(1.25,.68,.85),MAT.wood,0,.36,0));
 g.add(mesh(BOX(1.32,.12,.92),MAT.iron,0,.16,0));
 const lidPivot=new THREE.Group();lidPivot.position.set(0,.7,-.42);g.add(lidPivot);
 const lid=mesh(BOX(1.25,.34,.85),MAT.woodDark,0,.17,.42);lidPivot.add(lid);
 const band=mesh(BOX(.2,.4,.9),MAT.gold,0,.17,.42);lidPivot.add(band);
 g.add(mesh(BOX(.24,.3,.1),MAT.gold,0,.55,.46));
 const glow=mesh(SPH(.34,12,9),MAT.glowAmber,0,.78,0,false);glow.visible=false;g.add(glow);
 scene.add(g);colliders.push({x,z,r:.85});
 const chest={x,z,g,lidPivot,glow,gold,opened:false};chests.push(chest);return chest;}
function campfire(x,z){const g=new THREE.Group();g.position.set(x,groundH(x,z),z);
 for(let i=0;i<8;i++){const a=i/8*TAU;g.add(mesh(new THREE.IcosahedronGeometry(.24,0),MAT.rock,Math.sin(a)*.85,.14,Math.cos(a)*.85));}
 for(let i=0;i<4;i++){const log=mesh(CYL(.09,.11,1.15,7),MAT.woodDark,0,.16,0);
  log.rotation.z=Math.PI/2;log.rotation.y=i*Math.PI/4;g.add(log);}
 const flame=mesh(CONE(.42,1.25,9),MAT.glowAmber,0,.78,0,false);g.add(flame);
 const flame2=mesh(CONE(.24,.85,8),std(0xffe28a,.4),0,.72,0,false);g.add(flame2);
 scene.add(g);g.userData.flames=[flame,flame2];campfires.push(g);
 if(lanternLights.length<11){const L=new THREE.PointLight(0xff8a3a,16,15,1.8);
  L.position.set(x,groundH(x,z)+1.4,z);scene.add(L);lanternLights.push(L);}
 colliders.push({x,z,r:1.05});}
const campfires=[];
function buildWorld(){
 house(-9,-4,.5);house(9,-6,-.6);house(-11,8,1.2,.92);house(11,7,-1.1,1.05);house(-6,-15,.15,1.1);
 house(7,-16,-.2,.95);house(-16,-6,1.5,.88);house(17,-2,-1.5,.9);house(3,17,3.05,.85);
 castle();flags.push(tower(20,-24,12,2.4,0x5e1f24).userData.flag);
 /* well + market stalls */
 const well=new THREE.Group();well.position.set(0,groundH(0,4),4);
 well.add(mesh(CYL(1.15,1.3,1,12),MAT.stone,0,.5,0));
 well.add(mesh(CYL(.98,.98,.15,12),std(0x1d4a66,.2,.3),0,.92,0,false));
 [-1.05,1.05].forEach(px=>well.add(mesh(BOX(.15,2.2,.15),MAT.woodDark,px,1.1,0)));
 const wr=mesh(CONE(1.7,1,4),MAT.roof,0,2.7,0);wr.rotation.y=Math.PI/4;well.add(wr);
 well.add(mesh(CYL(.09,.09,2.1,8),MAT.wood,0,1.95,0)).children;
 well.children[well.children.length-1].rotation.z=Math.PI/2;
 batchStatic(well);scene.add(well);colliders.push({x:0,z:4,r:1.6});
 [[-5,11,.4],[5.5,11.5,-.4]].forEach(([x,z,r])=>{const g=new THREE.Group();g.position.set(x,groundH(x,z),z);g.rotation.y=r;
  g.add(mesh(BOX(2.6,.16,1.5),MAT.wood,0,1,0));
  [[-1.2,-.65],[1.2,-.65],[-1.2,.65],[1.2,.65]].forEach(([px,pz])=>g.add(mesh(BOX(.12,2.3,.12),MAT.woodDark,px,1.15,pz)));
  const awn=mesh(BOX(3,.08,2),std(r>0?0x9c3a34:0x14635f,.9),0,2.42,0);awn.rotation.x=.22;g.add(awn);
  for(let i=0;i<7;i++)g.add(mesh(SPH(.17,9,7),std([0xd94f3a,0xe8a13a,0x7fb356,0xc95fd9][i%4]),rand(-1,1),1.24,rand(-.5,.5),false));
  g.add(mesh(CYL(.42,.36,.75,10),MAT.wood,1.7,.38,.4));g.add(mesh(BOX(.7,.7,.7),MAT.wood,-1.75,.35,.3));
  batchStatic(g);scene.add(g);colliders.push({x,z,r:1.7});});
 /* bridge to lake isle */
 const bridge=new THREE.Group();bridge.position.set(24,groundH(24,24)+.4,24);bridge.rotation.y=-.78;
 for(let i=0;i<11;i++){const t=i/10;const plank=mesh(BOX(2.4,.16,.95),MAT.wood,0,Math.sin(t*Math.PI)*1.1,-5+t*10);bridge.add(plank);}
 [-1.15,1.15].forEach(px=>{for(let i=0;i<6;i++){const t=i/5;
   bridge.add(mesh(BOX(.12,1,.12),MAT.woodDark,px,Math.sin(t*Math.PI)*1.1+.5,-5+t*10));}});
 batchStatic(bridge);scene.add(bridge);
 /* arena stone circle */
 for(let i=0;i<12;i++){const a=i/12*TAU,x=Math.sin(a)*13.5,z=-56+Math.cos(a)*13.5;
  const p=mesh(BOX(1.3,rand(2.6,4.2),.9),MAT.stoneDark,x,groundH(x,z)+1.6,z);p.rotation.y=a;p.rotation.z=rand(-.06,.06);
  scene.add(p);colliders.push({x,z,r:1});}
 const ring=mesh(new THREE.TorusGeometry(13.5,.14,8,60),MAT.glowAmber,0,groundH(0,-56)+.16,-56,false);
 ring.rotation.x=Math.PI/2;scene.add(ring);
 /* ruins west */
 for(let i=0;i<7;i++){const x=-30+rand(-5,5),z=14+rand(-6,6);
  const p=mesh(CYL(.55,.65,rand(1.4,4.4),10),MAT.stone,x,groundH(x,z)+1.2,z);p.rotation.z=rand(-.14,.14);scene.add(p);
  colliders.push({x,z,r:.8});}
 shrines=[crystalShrine(30,16,0xff8a2a),crystalShrine(-30,14,0xff8a2a),crystalShrine(16,-38,0xff8a2a)];
 lantern(2.6,10);lantern(-2.6,-2);lantern(2.6,-14);lantern(-8,3);lantern(8,2);lantern(0,-26);lantern(-14,-12);
 fence(-13,13,.4,5);fence(13,13,-.4,5);fence(-18,2,1.5,4);fence(18,4,1.6,4);

 /* ---- expanded world: six exploration regions ---- */
 /* Millbrook Hamlet (second village, south-west) */
 house(-78,98,.7,.95);house(-64,108,-.8,1);house(-74,114,2.6,.88);house(-60,96,-1.7,.9);
 lantern(-70,104);lantern(-66,100);fence(-82,108,.5,5);fence(-58,104,-.5,4);campfire(-69,101);
 /* Thornwood Deep (dense forest, west) */
 for(let i=0;i<64;i++){const a=rand(0,TAU),d=Math.sqrt(Math.random())*33;
  const x=-98+Math.sin(a)*d,z=58+Math.cos(a)*d;
  if(Math.hypot(x+92,z-64)<6)continue;tree(x,z,rand(1.15,1.9),Math.random()<.55);}
 rock(-104,48,2.2);rock(-90,72,1.6);lantern(-92,64);
 /* Thornkin War-Camp (south) */
 tent(10,112,.5,0x7a5a3a);tent(25,114,-.7,0x6b4a34);tent(14,126,2.4,0x7a5a3a);
 tent(27,124,2.9,0x5d4630);tent(6,121,1.4,0x6b4a34);
 campfire(17,118);fence(4,108,.2,6);fence(30,110,-.3,5);
 for(let i=0;i<7;i++)rock(rand(2,34),rand(106,132),rand(.4,1.1));
 /* Mistfen Swamp (south-east) */
 for(let i=0;i<16;i++){const a=rand(0,TAU),d=rand(12,34);
  deadTree(98+Math.sin(a)*d,88+Math.cos(a)*d,rand(.9,1.5));}
 for(let i=0;i<10;i++){const a=rand(0,TAU),d=rand(18,36);rock(98+Math.sin(a)*d,88+Math.cos(a)*d,rand(.5,1.4));}
 lantern(84,76);lantern(110,98);
 /* Sunken Ruins of Aurel (east) */
 [[102,-28,4.6,0],[112,-30,2.2,1],[122,-26,4.6,0],[100,-8,2.6,1],[124,-10,4.2,0],
  [106,-18,5.2,0],[118,-18,3,1],[112,-4,4.6,0]].forEach(([x,z,h,b])=>ruinColumn(x,z,h,b));
 const archTop=mesh(BOX(11,.7,1.4),MAT.stoneDark,112,groundH(112,-28)+5.6,-28);scene.add(archTop);
 rock(96,-20,1.8);rock(128,-18,2.1);lantern(104,-14);
 /* Snowpeak Reach (north-east plateau) */
 for(let i=0;i<52;i++){const a=rand(0,TAU),d=10+Math.sqrt(Math.random())*30;
  const x=88+Math.sin(a)*d,z=-98+Math.cos(a)*d;
  if(Math.hypot(x-76,z+84)<13)continue;tree(x,z,rand(1,1.7),true);}
 for(let i=0;i<14;i++){const a=rand(0,TAU),d=rand(12,38);rock(88+Math.sin(a)*d,-98+Math.cos(a)*d,rand(.6,2));}
 lantern(80,-92);campfire(84,-94);
 /* treasure chests: one per region, worth the walk */
 treasureChest(-103,52,120,.6);treasureChest(-68,110,70,-.4);treasureChest(19,121,150,3.1);
 treasureChest(112,96,140,-.8);treasureChest(112,-22,160,.2);treasureChest(96,-106,170,2.2);
 treasureChest(34,20,60,1.2);
 /* forest + rocks + grass + flowers */
 let placed=0,guard=0;
 while(placed<300&&guard++<9000){const a=rand(0,TAU),d=rand(20,142),x=Math.sin(a)*d,z=Math.cos(a)*d;
  if(Math.hypot(x-34,z-30)<18||Math.hypot(x,z+56)<17||Math.hypot(x+40,z+40)<15)continue;
  if(Math.hypot(x-98,z-88)<20||Math.hypot(x-112,z+18)<17||Math.hypot(x-18,z-118)<16||Math.hypot(x+72,z-104)<17)continue;
  if(Math.abs(x)<5&&z<16&&z>-48)continue;
  tree(x,z,rand(.9,1.6),d>52||Math.random()<.3);placed++;}
 for(let i=0;i<140;i++){const a=rand(0,TAU),d=rand(14,144);rock(Math.sin(a)*d,Math.cos(a)*d,rand(.35,2.1));}
 const grassGeo=CONE(.16,.62,5),grassMat=std(0x6fa04a,1,0,true);
 const grass=new THREE.InstancedMesh(grassGeo,grassMat,1900);const dummy=new THREE.Object3D();
 for(let i=0;i<1900;i++){const a=rand(0,TAU),d=Math.sqrt(Math.random())*142,x=Math.sin(a)*d,z=Math.cos(a)*d;
  dummy.position.set(x,groundH(x,z)+.26,z);dummy.rotation.set(rand(-.2,.2),rand(0,TAU),rand(-.2,.2));
  dummy.scale.setScalar(rand(.7,1.7));dummy.updateMatrix();grass.setMatrixAt(i,dummy.matrix);}
 grass.receiveShadow=true;scene.add(grass);
 const flower=new THREE.InstancedMesh(SPH(.11,7,6),new THREE.MeshStandardMaterial({roughness:.7}),420);
 const fcols=[new THREE.Color(0xe86a8a),new THREE.Color(0xffd166),new THREE.Color(0xb388ff),new THREE.Color(0xffffff)];
 for(let i=0;i<420;i++){const a=rand(0,TAU),d=Math.sqrt(Math.random())*120,x=Math.sin(a)*d,z=Math.cos(a)*d;
  dummy.position.set(x,groundH(x,z)+.34,z);dummy.rotation.set(0,0,0);dummy.scale.setScalar(rand(.8,1.5));
  dummy.updateMatrix();flower.setMatrixAt(i,dummy.matrix);flower.setColorAt(i,fcols[randi(0,3)]);}
 scene.add(flower);
 buildTreesInstanced();
 /* distant peaks */
 for(let i=0;i<16;i++){const a=i/16*TAU+rand(-.1,.1),d=rand(255,330);
  const pm=std(0x54687e,1,0,true);pm.fog=false;const m=mesh(CONE(rand(48,78),rand(62,112),6),pm,Math.sin(a)*d,10,Math.cos(a)*d,false);
  m.receiveShadow=false;scene.add(m);
  const cm=std(0xe8f0f8,1,0,true);cm.fog=false;const cap=mesh(CONE(rand(18,28),rand(22,36),6),cm,Math.sin(a)*d,10+rand(42,72),Math.cos(a)*d,false);
  cap.receiveShadow=false;scene.add(cap);}
}

/* ---------------- character builder (multi-part rig) ---------------- */
function makeWeapon(kind,trim){
 const g=new THREE.Group();
 if(kind==='sword'||kind==='club'||kind==='dagger'){
  const bladeLen=kind==='dagger'?.62:1.05;
  if(kind==='club'){const c=mesh(CYL(.05,.11,.85,8),MAT.woodDark,0,.5,0);g.add(c);
   g.add(mesh(SPH(.17,9,7),MAT.woodDark,0,.95,0));
   for(let i=0;i<6;i++)g.add(mesh(CONE(.045,.2,6),MAT.iron,Math.sin(i)*.13,.95+Math.cos(i*2)*.1,Math.cos(i)*.13));}
  else{const shape=new THREE.Shape();shape.moveTo(-.055,0);shape.lineTo(.055,0);shape.lineTo(.04,bladeLen*.82);
   shape.lineTo(0,bladeLen);shape.lineTo(-.04,bladeLen*.82);shape.closePath();
   const blade=mesh(new THREE.ExtrudeGeometry(shape,{depth:.022,bevelEnabled:false}),
    new THREE.MeshStandardMaterial({color:0xd7e6f2,metalness:.92,roughness:.18,emissive:0xff7a12,emissiveIntensity:kind==='sword'?.16:0}),0,.14,-.011);
   g.add(blade);
   g.add(mesh(BOX(.3,.055,.07),std(trim,.35,.8),0,.12,0));
   g.add(mesh(CYL(.032,.038,.2,8),std(0x3a2617,.9),0,0,0));
   g.add(mesh(SPH(.06,10,8),MAT.gold,0,-.13,0));}
 }else if(kind==='staff'){
  g.add(mesh(CYL(.035,.045,1.85,8),std(0x4a3260,.8),0,.55,0));
  const orb=mesh(SPH(.16,14,10),new THREE.MeshStandardMaterial({color:0x9fd8ff,emissive:0x3a8aff,emissiveIntensity:1.7,roughness:.2}),0,1.62,0,false);
  g.add(orb);g.userData.orb=orb;
  for(let i=0;i<3;i++){const a=i/3*TAU;const claw=mesh(CONE(.045,.34,6),MAT.gold,Math.sin(a)*.15,1.48,Math.cos(a)*.15);
   claw.rotation.z=-Math.sin(a)*.5;claw.rotation.x=Math.cos(a)*.5;g.add(claw);}
 }else if(kind==='axe'){
  g.add(mesh(CYL(.04,.05,1.15,8),MAT.woodDark,0,.4,0));
  const head=mesh(BOX(.1,.5,.62),MAT.iron,0,.92,.18);g.add(head);
  g.add(mesh(BOX(.12,.56,.16),MAT.steel,0,.92,.46));}
 return g;}
function makeHumanoid(o){
 /* o: skin,hair,cloth,trim,armor,cape,weapon,hairStyle,female,scale,ears,beard,hood,shield */
 const root=new THREE.Group();const S=o.scale||1;root.scale.setScalar(S);
 const skin=std(o.skin,.65),cloth=std(o.cloth,.92),trim=std(o.trim,.5,.45),
  armorM=std(o.armor,.38,.75),hairM=std(o.hair,.85),dark=std(0x2e2419,.9);
 /* rollPivot sits at the body's centre of mass: the dodge roll rotates
    around THIS point, never around the feet, so the head cannot spear
    into the ground mid-roll. */
 const rollPivot=new THREE.Group();rollPivot.position.y=.88;root.add(rollPivot);
 const hips=new THREE.Group();hips.position.y=.10;rollPivot.add(hips);
 const pelvis=mesh(CYL(.21,.26,.34,12),cloth,0,-.05,0);pelvis.scale.z=.78;hips.add(pelvis);
 hips.add(mesh(new THREE.TorusGeometry(.235,.05,8,16),dark,0,.1,0)).children;
 hips.children[hips.children.length-1].rotation.x=Math.PI/2;
 hips.add(mesh(BOX(.13,.11,.05),MAT.gold,0,.1,.21));
 /* tassets / skirt of cloth strips */
 for(let i=0;i<7;i++){const a=(i/7-.5)*2.1;const t=mesh(BOX(.15,.42,.035),i%2?cloth:armorM,Math.sin(a)*.25,-.34,Math.cos(a)*.2);
  t.rotation.x=.16;t.rotation.y=a;hips.add(t);}
 const spine=new THREE.Group();spine.position.y=.12;hips.add(spine);
 const torso=mesh(CYL(.235,.19,.52,14),cloth,0,.28,0);torso.scale.z=.76;spine.add(torso);
 const chest=mesh(SPH(.27,16,12),armorM,0,.47,.015);chest.scale.set(1.08,1.05,.72);spine.add(chest);
 const chestTrim=mesh(new THREE.TorusGeometry(.2,.028,8,20),trim,0,.5,.13);chestTrim.rotation.x=.5;spine.add(chestTrim);
 const gem=mesh(new THREE.OctahedronGeometry(.055,0),MAT.glowAmber,0,.52,.2,false);spine.add(gem);
 const strap=mesh(BOX(.09,.62,.03),dark,0,.32,.185);strap.rotation.z=.65;spine.add(strap);
 spine.add(mesh(CYL(.13,.17,.2,12),cloth,0,.68,0)); /* collar */
 /* cape: segmented cloth */
 let capeSegs=[];
 if(o.cape){const capeM=new THREE.MeshStandardMaterial({color:o.cape,roughness:.95,side:THREE.DoubleSide});
  let parent=spine,py=.66;
  for(let i=0;i<4;i++){const seg=new THREE.Group();seg.position.set(0,i===0?py:-.34,i===0?-.17:-.015);
   const clothMesh=mesh(new THREE.PlaneGeometry(.52+i*.07,.38,4,1),capeM,0,-.18,0);seg.add(clothMesh);
   parent.add(seg);capeSegs.push(seg);parent=seg;}}
 /* head */
 const headG=new THREE.Group();headG.position.y=.78;spine.add(headG);
 headG.add(mesh(CYL(.075,.09,.16,10),skin,0,-.02,0));
 const head=mesh(SPH(.205,22,17),skin,0,.17,0);head.scale.set(.92,1.08,.98);headG.add(head);
 const jaw=mesh(SPH(.15,16,12),skin,0,.055,.035);jaw.scale.set(.88,.8,.92);headG.add(jaw);
 /* face */
 const eyeM=std(0xffffff,.25),irisM=std(o.eye||0x4a2c14,.25);
 [-1,1].forEach(s=>{const eye=mesh(SPH(.032,10,8),eyeM,s*.072,.2,.178,false);eye.scale.z=.55;headG.add(eye);
  headG.add(mesh(SPH(.017,8,6),irisM,s*.072,.2,.203,false));
  const brow=mesh(BOX(.075,.016,.02),hairM,s*.075,.262,.185,false);brow.rotation.z=s*-.14;headG.add(brow);
  const ear=mesh(SPH(.045,8,6),skin,s*.19,.17,0,false);ear.scale.set(.45,1,.7);headG.add(ear);
  if(o.ears){const pe=mesh(CONE(.05,.34,7),skin,s*.26,.3,-.01);pe.rotation.z=s*-1.15;headG.add(pe);}});
 const nose=mesh(CONE(.032,.1,8),skin,0,.145,.2,false);nose.rotation.x=1.85;headG.add(nose);
 const lips=mesh(new THREE.TorusGeometry(.042,.014,7,12,Math.PI),std(o.female?0xb85a5e:0x9a6258,.6),0,.062,.178,false);
 lips.rotation.x=.25;lips.rotation.z=Math.PI;headG.add(lips);
 [-1,1].forEach(s=>{const cheek=mesh(SPH(.045,9,7),new THREE.MeshStandardMaterial({color:0xe89a7a,roughness:.8,transparent:true,opacity:.55}),s*.115,.105,.15,false);
  cheek.scale.set(1,.7,.5);headG.add(cheek);});
 if(o.beard){const b=mesh(CONE(.17,.52,10),hairM,0,-.16,.09);b.rotation.x=.18;b.scale.z=.72;headG.add(b);
  headG.add(mesh(new THREE.TorusGeometry(.085,.032,7,12,Math.PI),hairM,0,.075,.17,false)).children;
  headG.children[headG.children.length-1].rotation.z=Math.PI;}
 /* hair */
 if(o.hood){const hood=mesh(SPH(.26,16,12),cloth,0,.21,-.045);hood.scale.set(1,1.12,1.05);headG.add(hood);
  const faceHole=mesh(SPH(.21,16,12),skin,0,.17,.045,false);faceHole.scale.set(.9,1.05,.95);headG.add(faceHole);}
 else{const cap=mesh(SPH(.225,20,14),hairM,0,.225,-.03);cap.scale.set(.96,1.02,1);headG.add(cap);
  const fringe=mesh(SPH(.21,18,10),hairM,0,.3,.075);fringe.scale.set(.95,.62,.8);headG.add(fringe);
  if(o.hairStyle==='long'){for(let i=0;i<7;i++){const a=(i/6-.5)*1.9;
    const strand=mesh(CAP(.045,.5,6),hairM,Math.sin(a)*.19,-.12,-Math.cos(a)*.14-.03);
    strand.rotation.x=.1;strand.rotation.z=Math.sin(a)*.18;headG.add(strand);}
   [-1,1].forEach(s=>{const lock=mesh(CAP(.04,.34,6),hairM,s*.185,-.05,.1);lock.rotation.z=s*.1;headG.add(lock);});}
  if(o.hairStyle==='bun'){headG.add(mesh(SPH(.11,12,9),hairM,0,.47,-.1));
   const tail=mesh(CAP(.05,.42,6),hairM,0,.18,-.24);tail.rotation.x=.25;headG.add(tail);}
  if(o.hairStyle==='mohawk'){for(let i=0;i<6;i++)headG.add(mesh(CONE(.05,.24,6),hairM,0,.46,-.14+i*.055));}
  const circlet=mesh(new THREE.TorusGeometry(.2,.018,7,22),trim,0,.32,.01,false);
  circlet.rotation.x=Math.PI/2-.18;headG.add(circlet);}
 /* arms */
 function arm(side){const sh=new THREE.Group();sh.position.set(side*.3,.6,0);spine.add(sh);
  const pauldron=mesh(SPH(.155,14,10),armorM,side*.045,.045,0);pauldron.scale.set(1.05,.85,1.05);sh.add(pauldron);
  sh.add(mesh(new THREE.TorusGeometry(.14,.024,7,16),trim,side*.045,-.03,0,false)).children;
  sh.children[sh.children.length-1].rotation.x=Math.PI/2;
  const upper=mesh(CAP(.085,.24,8),cloth,side*.02,-.2,0);sh.add(upper);
  const el=new THREE.Group();el.position.set(side*.03,-.4,0);sh.add(el);
  el.add(mesh(SPH(.085,10,8),armorM,0,0,0));
  const fore=mesh(CAP(.072,.22,8),o.bareArms?skin:armorM,0,-.18,0);el.add(fore);
  el.add(mesh(CYL(.085,.095,.14,10),trim,0,-.3,0));
  const hand=new THREE.Group();hand.position.set(0,-.42,0);el.add(hand);
  const palm=mesh(SPH(.075,10,8),o.gloves?dark:skin,0,-.03,0);palm.scale.set(.85,1.15,.9);hand.add(palm);
  for(let i=0;i<4;i++){const f=mesh(CAP(.016,.05,5),o.gloves?dark:skin,-.045+i*.03,-.13,.01,false);hand.add(f);}
  sh.rotation.z=side*.14;el.rotation.x=-.22;
  return{sh,el,hand};}
 const armL=arm(-1),armR=arm(1);
 /* weapon in right hand (daggers: both) */
 const weap=makeWeapon(o.weapon||'sword',o.trim);weap.position.set(0,-.06,.02);weap.rotation.x=Math.PI/2.25;
 armR.hand.add(weap);
 let weapL=null;
 if(o.weapon==='daggers'){weapL=makeWeapon('dagger',o.trim);weapL.position.set(0,-.06,.02);
  weapL.rotation.x=Math.PI/2.25;armL.hand.add(weapL);}
 if(o.shield){const sh2=new THREE.Group();sh2.position.set(-.1,-.2,.05);sh2.rotation.y=-.4;armL.el.add(sh2);
  const board=mesh(CYL(.34,.3,.06,18),std(o.cloth,.7),0,0,0);board.rotation.x=Math.PI/2;board.scale.y=1;sh2.add(board);
  sh2.add(mesh(SPH(.1,10,8),MAT.gold,0,0,.06));
  const rim=mesh(new THREE.TorusGeometry(.33,.03,8,24),trim,0,0,.02);sh2.add(rim);}
 /* legs */
 function leg(side){const hip=new THREE.Group();hip.position.set(side*.15,-.12,0);hips.add(hip);
  hip.add(mesh(CAP(.105,.3,8),std(o.pants||0x3a3348,.92),0,-.24,0));
  const knee=new THREE.Group();knee.position.y=-.5;hip.add(knee);
  knee.add(mesh(SPH(.095,10,8),armorM,0,0,.02));
  knee.add(mesh(CAP(.082,.28,8),o.bareLegs?skin:armorM,0,-.24,0));
  const boot=mesh(BOX(.15,.13,.3),dark,0,-.47,.06);knee.add(boot);
  knee.add(mesh(CYL(.1,.115,.17,10),dark,0,-.38,0));
  return{hip,knee};}
 const legL=leg(-1),legR=leg(1);
 return{root,rollPivot,hips,spine,headG,armL,armR,legL,legR,capeSegs,weap,gem,phase:rand(0,9),
  anim:{state:'idle',t:0,speed:0,attackT:-1,attackIdx:0,hurtT:-1,dodgeT:-1,dead:false,interactT:-1}};}
const ROLL_DUR=.54;
function animateHumanoid(c,dt,moveSpeed,grounded){
 const a=c.anim;a.t+=dt;const t=a.t+c.phase;
 const moving=moveSpeed>.4,run=moveSpeed>5.2;
 const freq=run?11.5:8.2,amp=clamp(moveSpeed/6,.25,1);
 let hipY=.98,spineX=moving?.14*amp:.02,spineY=0,headX=0;
 let shLx,shRx,elLx=-.35,elRx=-.35,hipLx,hipRx,kneeL,kneeR,shLz=.14,shRz=-.14;
 if(moving){const s=Math.sin(t*freq);
  hipLx=s*.85*amp;hipRx=-s*.85*amp;
  kneeL=Math.max(0,-Math.cos(t*freq))*1.25*amp+.08;kneeR=Math.max(0,Math.cos(t*freq))*1.25*amp+.08;
  shLx=-s*.75*amp;shRx=s*.75*amp;elLx=-.5-Math.max(0,s)*.5*amp;elRx=-.5-Math.max(0,-s)*.5*amp;
  hipY+=Math.abs(Math.cos(t*freq))*.07*amp;spineY=s*.09*amp;
 }else{const br=Math.sin(t*1.7);
  hipLx=.03;hipRx=-.03;kneeL=kneeR=.06;
  shLx=br*.06;shRx=-br*.06;elLx=-.3+br*.04;elRx=-.3-br*.04;
  hipY+=br*.012;spineX+=br*.015;headX=Math.sin(t*.6)*.05;}
 if(!grounded){hipLx=-.55;hipRx=.35;kneeL=1.15;kneeR=.45;shLx=-2.4;shRx=-1.7;shLz=.7;shRz=-.9;spineX=.08;}
 if(a.hurtT>=0){a.hurtT+=dt;const k=Math.sin(clamp(a.hurtT/.32,0,1)*Math.PI);
  spineX-=k*.4;headX-=k*.35;shLx-=k*.8;shRx-=k*.8;if(a.hurtT>.34)a.hurtT=-1;}
 if(a.interactT>=0){a.interactT+=dt;const k=Math.sin(clamp(a.interactT/.8,0,1)*Math.PI);
  spineX+=k*.55;shRx=lerp(shRx,-1.15,k);elRx=lerp(elRx,-.25,k);hipY-=k*.16;
  kneeL+=k*.7;kneeR+=k*.7;if(a.interactT>.82)a.interactT=-1;}
 /* attack combo: 3 swings */
 if(a.attackT>=0){a.attackT+=dt;const dur=.42,p=clamp(a.attackT/dur,0,1);
  const swing=Math.sin(p*Math.PI),wind=p<.28?-p/.28:1-(p-.28)/.72;
  if(a.attackIdx===0){shRx=lerp(-2.5,.7,p<.28?p/.28:1-Math.pow(1-(p-.28)/.72,2));shRz=-.2-swing*.5;
   elRx=-.25;spineY=lerp(-.55,.6,p);spineX+=swing*.16;}
  else if(a.attackIdx===1){shRx=lerp(.8,-2.3,p<.28?p/.28:1-Math.pow(1-(p-.28)/.72,2));shRz=-1.5+swing*.6;
   elRx=-.4;spineY=lerp(.6,-.6,p);spineX+=swing*.12;}
  else{shRx=lerp(-3.1,-.4,1-Math.pow(1-p,2));shRz=-.15;elRx=-.1;spineX+=Math.sin(p*Math.PI)*.5;
   hipY-=Math.sin(p*Math.PI)*.14;kneeL+=swing*.6;kneeR+=swing*.6;spineY=0;}
  shLx=lerp(shLx,-.9,swing);elLx=-.9;
  if(a.attackT>=dur)a.attackT=-1;}
 /* --- dodge roll, rebuilt ---
    Rotation happens on rollPivot (body centre, 0.88m up), the body curls
    into a tight ball (chin tucked, spine rounded, knees to chest, arms
    hugging shins), the centre dips to ball radius mid-roll, and the spin
    eases in/out so entry and exit blend with running. Head stays on the
    ball's surface the whole way round: nothing digs into the ground. */
 let rollLift=0;
 if(a.dodgeT>=0){a.dodgeT+=dt;const p=clamp(a.dodgeT/ROLL_DUR,0,1);
  const ease=p*p*(3-2*p),spin=lerp(p,ease,.45);
  const tuckIn=clamp(p/.22,0,1),tuckOut=clamp((1-p)/.2,0,1);
  const tuck=Math.min(tuckIn*tuckIn*(3-2*tuckIn),tuckOut*tuckOut*(3-2*tuckOut));
  c.rollPivot.rotation.x=-spin*TAU;
  rollLift=-Math.sin(p*Math.PI)*.10;           // centre 0.88 -> 0.74 -> 0.88
  hipY=lerp(hipY,.70,tuck);   // compress toward pivot: tight ball
  spineX=lerp(spineX,1.3,tuck);               // rounded back
  headX=lerp(headX,.85,tuck);                  // chin tucked to chest
  hipLx=lerp(hipLx,-2.05,tuck);hipRx=lerp(hipRx,-1.8,tuck);
  kneeL=lerp(kneeL,2.3,tuck);kneeR=lerp(kneeR,2.15,tuck);
  shLx=lerp(shLx,-1.25,tuck);shRx=lerp(shRx,-1.25,tuck);
  elLx=lerp(elLx,-2.05,tuck);elRx=lerp(elRx,-2.05,tuck);
  shLz=lerp(shLz,.32,tuck);shRz=lerp(shRz,-.32,tuck);
  if(p>=1){a.dodgeT=-1;c.rollPivot.rotation.x=0;}}
 else c.rollPivot.rotation.x=0;
 if(a.dead){c.rollPivot.rotation.x=lerp(c.rollPivot.rotation.x,-Math.PI/2,dt*4);
  rollLift=lerp(rollLift,-.52,dt*4);}
 c.rollPivot.position.y=.88+rollLift;
 c.hips.position.y=hipY-.88;c.spine.rotation.set(spineX,spineY,0);c.headG.rotation.x=headX;
 c.armL.sh.rotation.set(shLx,0,shLz);c.armR.sh.rotation.set(shRx,0,shRz);
 c.armL.el.rotation.x=elLx;c.armR.el.rotation.x=elRx;
 c.legL.hip.rotation.x=hipLx;c.legR.hip.rotation.x=hipRx;
 c.legL.knee.rotation.x=kneeL;c.legR.knee.rotation.x=kneeR;
 c.capeSegs.forEach((s,i)=>{s.rotation.x=.22+moveSpeed*.055+Math.sin(t*3.1-i*.9)*.09+(a.dodgeT>=0?.55:0);});
 if(c.gem)c.gem.rotation.y+=dt*2.4;
 if(c.weap.userData.orb)c.weap.userData.orb.scale.setScalar(1+Math.sin(t*4)*.1);
}
/* wolf */
function makeWolf(){const root=new THREE.Group();const fur=std(0x5d6068,1,0,true),dark=std(0x3c3f46,1,0,true);
 const body=mesh(CAP(.34,.85,8),fur,0,.78,0);body.rotation.x=Math.PI/2;root.add(body);
 const chest=mesh(SPH(.4,12,9),fur,0,.82,.48);root.add(chest);
 const headG=new THREE.Group();headG.position.set(0,1.02,.92);root.add(headG);
 headG.add(mesh(SPH(.27,13,10),fur,0,0,0));
 const snout=mesh(CONE(.15,.42,9),dark,0,-.06,.34);snout.rotation.x=Math.PI/2;headG.add(snout);
 headG.add(mesh(SPH(.06,8,6),std(0x181818,.4),0,-.02,.56,false));
 [-1,1].forEach(s=>{headG.add(mesh(SPH(.04,8,6),std(0xffb03a,.3),s*.12,.09,.21,false));
  const ear=mesh(CONE(.09,.26,7),dark,s*.15,.3,-.03);ear.rotation.z=s*-.25;headG.add(ear);
  for(let i=0;i<3;i++)headG.add(mesh(CONE(.02,.09,5),std(0xf2ead8,.5),s*(.05+i*.045),-.17,.42-i*.02,false)).children;});
 const legs=[];
 [[-.22,.5],[.22,.5],[-.22,-.52],[.22,-.52]].forEach(([x,z])=>{const hip=new THREE.Group();
  hip.position.set(x,.72,z);root.add(hip);
  hip.add(mesh(CAP(.09,.34,7),fur,0,-.26,0));
  const knee=new THREE.Group();knee.position.y=-.52;hip.add(knee);
  knee.add(mesh(CAP(.065,.26,7),dark,0,-.2,0));
  knee.add(mesh(BOX(.13,.09,.24),dark,0,-.4,.05));legs.push({hip,knee});});
 const tail=new THREE.Group();tail.position.set(0,.92,-.78);root.add(tail);
 const tm=mesh(CAP(.09,.5,7),dark,0,.12,-.3);tm.rotation.x=1.15;tail.add(tm);
 return{root,headG,legs,tail,phase:rand(0,9),anim:{t:0,attackT:-1,hurtT:-1,dead:false}};}
function animateWolf(c,dt,speed){const a=c.anim;a.t+=dt;const t=a.t+c.phase;
 const f=clamp(speed,0,8),amp=clamp(f/6,.15,1);
 c.legs.forEach((l,i)=>{const ph=t*10+(i===0||i===3?0:Math.PI);
  l.hip.rotation.x=speed>.3?Math.sin(ph)*.8*amp:0;
  l.knee.rotation.x=speed>.3?Math.max(0,Math.cos(ph))*.9*amp+.05:.05;});
 c.root.position.y+=0;c.headG.rotation.x=speed>.3?Math.sin(t*10)*.07:Math.sin(t*1.6)*.05;
 c.tail.rotation.y=Math.sin(t*3.4)*.4;
 if(a.attackT>=0){a.attackT+=dt;const p=clamp(a.attackT/.45,0,1);
  c.headG.rotation.x=Math.sin(p*Math.PI)*.75;c.root.rotation.x=-Math.sin(p*Math.PI)*.22;
  if(p>=1){a.attackT=-1;c.root.rotation.x=0;}}
 if(a.hurtT>=0){a.hurtT+=dt;c.headG.rotation.z=Math.sin(clamp(a.hurtT/.3,0,1)*Math.PI)*.4;
  if(a.hurtT>.32){a.hurtT=-1;c.headG.rotation.z=0;}}
 if(a.dead)c.root.rotation.z=lerp(c.root.rotation.z,Math.PI/2,dt*4);}
/* boss golem */
function makeGolem(){const root=new THREE.Group();const rockM=std(0x6e6258,1,0,true),rockD=std(0x4e453c,1,0,true);
 const hips=new THREE.Group();hips.position.y=2.5;root.add(hips);
 const torso=mesh(new THREE.IcosahedronGeometry(1.55,1),rockM,0,1.15,0);torso.scale.set(1.18,1.05,.85);hips.add(torso);
 const core=mesh(new THREE.OctahedronGeometry(.52,0),MAT.glowAmber,0,1.25,.95,false);hips.add(core);
 const headG=new THREE.Group();headG.position.y=2.85;hips.add(headG);
 headG.add(mesh(new THREE.IcosahedronGeometry(.62,1),rockD,0,0,0));
 [-1,1].forEach(s=>{headG.add(mesh(SPH(.1,9,7),MAT.glowAmber,s*.24,.1,.5,false));
  const horn=mesh(CONE(.16,1.05,7),rockM,s*.55,.42,-.05);horn.rotation.z=s*-.85;headG.add(horn);});
 headG.add(mesh(BOX(.55,.14,.1),MAT.glowAmber,0,-.3,.52,false));
 function arm(side){const sh=new THREE.Group();sh.position.set(side*1.85,2.15,0);hips.add(sh);
  sh.add(mesh(new THREE.IcosahedronGeometry(.78,1),rockM,side*.25,0,0));
  sh.add(mesh(CAP(.5,1.15,8),rockD,side*.4,-1.15,0));
  const el=new THREE.Group();el.position.set(side*.45,-2.25,0);sh.add(el);
  el.add(mesh(new THREE.IcosahedronGeometry(.72,1),rockM,0,-.35,0));
  for(let i=0;i<4;i++)el.add(mesh(CAP(.16,.4,6),rockD,-.42+i*.28,-1.05,.12));
  sh.rotation.z=side*.22;return{sh,el};}
 const armL=arm(-1),armR=arm(1);
 function leg(side){const hip=new THREE.Group();hip.position.set(side*.85,-.25,0);hips.add(hip);
  hip.add(mesh(CAP(.55,1.05,8),rockD,0,-.95,0));
  hip.add(mesh(new THREE.IcosahedronGeometry(.62,1),rockM,0,-2.05,.12));return{hip};}
 const legL=leg(-1),legR=leg(1);
 /* crystals on back */
 for(let i=0;i<6;i++){const c=mesh(new THREE.OctahedronGeometry(rand(.28,.55),0),MAT.glowAmber,rand(-1,1),rand(1.7,2.7),-.95,false);
  c.rotation.set(rand(0,3),rand(0,3),0);hips.add(c);}
 return{root,hips,headG,armL,armR,legL,legR,core,phase:0,anim:{t:0,attackT:-1,hurtT:-1,dead:false,slamT:-1}};}
function animateGolem(c,dt,speed){const a=c.anim;a.t+=dt;const t=a.t;
 const moving=speed>.3,s=Math.sin(t*3.4);
 c.legL.hip.rotation.x=moving?s*.42:0;c.legR.hip.rotation.x=moving?-s*.42:0;
 c.armL.sh.rotation.x=moving?-s*.3:Math.sin(t*1.2)*.06;
 c.armR.sh.rotation.x=moving?s*.3:-Math.sin(t*1.2)*.06;
 c.hips.position.y=2.5+(moving?Math.abs(Math.cos(t*3.4))*.14:Math.sin(t*1.2)*.05);
 c.hips.rotation.z=moving?s*.045:0;c.core.rotation.y+=dt*1.6;
 c.core.scale.setScalar(1+Math.sin(t*3.6)*.12);
 if(a.slamT>=0){a.slamT+=dt;const p=clamp(a.slamT/1.15,0,1);
  const raise=p<.55?p/.55:1-Math.pow(1-(p-.55)/.45,3);
  c.armL.sh.rotation.x=lerp(0,-2.9,p<.55?raise:1-raise);
  c.armR.sh.rotation.x=c.armL.sh.rotation.x;
  c.hips.rotation.x=Math.sin(p*Math.PI)*.3;
  if(p>=1){a.slamT=-1;c.hips.rotation.x=0;}}
 if(a.hurtT>=0){a.hurtT+=dt;c.headG.rotation.z=Math.sin(clamp(a.hurtT/.3,0,1)*Math.PI)*.16;
  if(a.hurtT>.32){a.hurtT=-1;c.headG.rotation.z=0;}}
 if(a.dead){c.root.rotation.x=lerp(c.root.rotation.x,-Math.PI/2.15,dt*1.6);
  c.hips.position.y=lerp(c.hips.position.y,1.1,dt*1.6);}}
/* particles */
const particlePool=[];
function burst(pos,color,n=16,speed=3.4,life=.7,size=.14,grav=-4){
 const geo=new THREE.BufferGeometry();const p=new Float32Array(n*3),v=[];
 for(let i=0;i<n;i++){p.set([pos.x,pos.y,pos.z],i*3);
  const a=rand(0,TAU),e=rand(-.6,1);v.push([Math.sin(a)*speed*rand(.3,1),e*speed,Math.cos(a)*speed*rand(.3,1)]);}
 geo.setAttribute('position',new THREE.BufferAttribute(p,3));
 const m=new THREE.Points(geo,new THREE.PointsMaterial({color,size,transparent:true,opacity:1,
  blending:THREE.AdditiveBlending,depthWrite:false}));
 scene.add(m);particlePool.push({m,v,life,t:0,grav});}
function updateParticles(dt){for(let i=particlePool.length-1;i>=0;i--){const P=particlePool[i];P.t+=dt;
 const pos=P.m.geometry.attributes.position;
 for(let j=0;j<P.v.length;j++){P.v[j][1]+=P.grav*dt;
  pos.setXYZ(j,pos.getX(j)+P.v[j][0]*dt,pos.getY(j)+P.v[j][1]*dt,pos.getZ(j)+P.v[j][2]*dt);}
 pos.needsUpdate=true;P.m.material.opacity=1-P.t/P.life;
 if(P.t>=P.life){scene.remove(P.m);P.m.geometry.dispose();P.m.material.dispose();particlePool.splice(i,1);}}}
/* ambient fireflies + falling leaves + chimney smoke */
let fireflies,leaves;const smokeSprites=[];
function buildAmbient(){
 const n=130,p=new Float32Array(n*3);
 for(let i=0;i<n;i++){const a=rand(0,TAU),d=rand(4,135),x=Math.sin(a)*d,z=Math.cos(a)*d;
  p.set([x,groundH(x,z)+rand(.6,3.4),z],i*3);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));
 fireflies=new THREE.Points(g,new THREE.PointsMaterial({color:0xffe28a,size:.17,transparent:true,opacity:.85,
  blending:THREE.AdditiveBlending,depthWrite:false}));scene.add(fireflies);
 const n2=180,p2=new Float32Array(n2*3);
 for(let i=0;i<n2;i++){const a=rand(0,TAU),d=rand(3,125),x=Math.sin(a)*d,z=Math.cos(a)*d;
  p2.set([x,groundH(x,z)+rand(1,9),z],i*3);}
 const g2=new THREE.BufferGeometry();g2.setAttribute('position',new THREE.BufferAttribute(p2,3));
 leaves=new THREE.Points(g2,new THREE.PointsMaterial({color:0xa8c86a,size:.15,transparent:true,opacity:.8}));
 scene.add(leaves);
 smokePuffs.forEach(s=>{for(let i=0;i<4;i++){const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:cloudTex,
   transparent:true,opacity:.3,depthWrite:false,color:0xd8dde2}));
  sp.position.set(s.x,s.y+i*1.1,s.z);sp.scale.setScalar(1.1+i*.8);scene.add(sp);
  smokeSprites.push({sp,base:s,off:i/4});}});}

/* ---------------- entities ---------------- */
let player=null,enemies=[],npcs=[],pickups=[];
const cam={yaw:Math.PI,pitch:.34,dist:8.5};
const keys={};let joyVec={x:0,y:0};
function makeBar(color){const g=new THREE.Group();
 const bg=new THREE.Sprite(new THREE.SpriteMaterial({color:0x14101c,transparent:true,opacity:.78,depthTest:false}));
 bg.scale.set(1.25,.17,1);g.add(bg);
 const fg=new THREE.Sprite(new THREE.SpriteMaterial({color,depthTest:false}));
 fg.scale.set(1.17,.1,1);fg.position.z=.01;g.add(fg);g.userData.fg=fg;g.renderOrder=5;return g;}
function spawnPlayer(){
 if(player)scene.remove(player.c.root);
 const c=makeHumanoid(Object.assign({},heroDef,{shield:heroDef.id==='sera',gloves:true}));
 scene.add(c.root);
 player={c,pos:V3(0,0,12),velY:0,yaw:Math.PI,hp:heroDef.hp+G.upg.armor*18,maxHp:heroDef.hp+G.upg.armor*18,
  en:100,speed:0,grounded:true,atkCd:0,comboStep:0,skillCd:0,dodgeCd:0,invuln:0,dead:false,stepT:0};
 c.root.position.copy(player.pos).setY(groundH(0,12));
 $('heroName').textContent=heroDef.name+' · '+heroDef.title;}
const ENEMY_TYPES={
 thornkin:{hp:46,dmg:9,spd:3.1,range:1.9,score:60,gold:[6,14],make:()=>makeHumanoid({skin:0x6f9a4a,hair:0x24351e,cloth:0x5a4630,trim:0x8a6a3a,armor:0x6e5136,weapon:'club',hairStyle:'mohawk',ears:true,bareArms:true,scale:.92,eye:0xffb03a})},
 brute:{hp:120,dmg:17,spd:2.4,range:2.4,score:160,gold:[16,30],make:()=>makeHumanoid({skin:0x5d8a3e,hair:0x181818,cloth:0x4a3428,trim:0x9a7b4f,armor:0x565d66,weapon:'axe',hairStyle:'mohawk',ears:true,bareArms:true,scale:1.28,eye:0xff5a3a})},
 wolf:{hp:34,dmg:8,spd:5.4,range:1.7,score:50,gold:[3,8],make:()=>makeWolf()},
 golem:{hp:620,dmg:26,spd:1.9,range:4.6,score:1200,gold:[150,220],make:()=>makeGolem()}};
function spawnEnemy(type,x,z,opts={}){
 const def=ENEMY_TYPES[type],d=DIFF[difficulty];
 const c=def.make();scene.add(c.root);
 const hp=Math.round(def.hp*d.eHp*(opts.hpMul||1));
 const e={type,c,pos:V3(x,0,z),home:V3(x,0,z),yaw:rand(0,TAU),hp,maxHp:hp,dmg:def.dmg*d.eDmg*(opts.dmgMul||1),
  spd:def.spd*rand(.9,1.1),range:def.range,state:'patrol',t:rand(0,9),atkCd:rand(.4,1.2),windup:-1,dead:false,
  bar:makeBar(type==='golem'?0xff7a2a:0xe04a3a),boss:!!opts.boss,name:opts.name||type,slamCd:4,stun:0,flash:0};
 e.bar.position.y=type==='golem'?7.6:type==='wolf'?1.75:2.35;
 if(type==='golem')e.bar.visible=false;
 c.root.add(e.bar);c.root.position.set(x,groundH(x,z),z);
 enemies.push(e);return e;}
function clearEnemies(){enemies.forEach(e=>scene.remove(e.c.root));enemies=[];}
function spawnNPCs(){
 npcs.forEach(n=>scene.remove(n.c.root));npcs=[];
 const elder=makeHumanoid({skin:0xe8b98d,hair:0xd8d4c8,cloth:0x4a3a5e,trim:0xd8a441,armor:0x6e5a8a,cape:0x2e2440,
  weapon:'staff',hairStyle:'short',beard:true,scale:1.02});
 elder.root.position.set(2.2,groundH(2.2,7),7);elder.root.rotation.y=-2.6;scene.add(elder.root);
 npcs.push({c:elder,pos:V3(2.2,0,7),name:'Elder Bram',role:'elder'});
 const smith=makeHumanoid({skin:0xc98a5a,hair:0x3a2617,cloth:0x5a4630,trim:0x9a7b4f,armor:0x4e453c,
  weapon:'axe',hairStyle:'short',beard:true,scale:1.08,bareArms:true});
 smith.root.position.set(-4.6,groundH(-4.6,10.4),10.4);smith.root.rotation.y=2.4;scene.add(smith.root);
 npcs.push({c:smith,pos:V3(-4.6,0,10.4),name:'Smitha the Smith',role:'smith'});
 const guard=makeHumanoid({skin:0xf2c49b,hair:0x6e4a22,cloth:0x2a4a6e,trim:0xc9d4dc,armor:0xb9c4cc,
  cape:0x1d3350,weapon:'sword',hairStyle:'bun',shield:true,female:true});
 guard.root.position.set(4.8,groundH(4.8,-1),-1);guard.root.rotation.y=3.1;scene.add(guard.root);
 npcs.push({c:guard,pos:V3(4.8,0,-1),name:'Captain Wren',role:'guard'});}
function dropPickup(x,z,kind){let m;
 if(kind==='gold'){m=mesh(CYL(.22,.22,.07,14),MAT.gold,0,0,0,false);m.rotation.x=Math.PI/2.4;}
 else{m=new THREE.Group();m.add(mesh(SPH(.2,12,9),std(0xc22e3e,.25),0,0,0,false));
  m.add(mesh(CYL(.07,.09,.22,8),std(0x8a6a3a,.8),0,.28,0,false));}
 m.position.set(x,groundH(x,z)+.55,z);scene.add(m);
 pickups.push({m,pos:V3(x,0,z),kind,t:rand(0,9)});}

/* ---------------- combat helpers ---------------- */
const dmgPool=[];
function dmgNum(worldPos,text,color='#ffe9b0',big=false){
 let el=dmgPool.find(d=>!d.on);
 if(!el){if(dmgPool.length>26)return;el={div:document.createElement('div'),on:false};
  el.div.className='dmgNum';document.body.appendChild(el.div);dmgPool.push(el);}
 el.on=true;el.t=0;el.pos=worldPos.clone();el.div.textContent=text;
 el.div.style.color=color;el.div.style.fontSize=big?'30px':'19px';el.div.style.display='block';}
function updateDmg(dt){dmgPool.forEach(d=>{if(!d.on)return;d.t+=dt;d.pos.y+=dt*1.5;
 const v=d.pos.clone().project(camera);
 d.div.style.left=((v.x*.5+.5)*innerWidth)+'px';d.div.style.top=((-v.y*.5+.5)*innerHeight)+'px';
 d.div.style.opacity=1-d.t/.95;if(d.t>.95){d.on=false;d.div.style.display='none';}});}
/* sword trail ribbon */
const trail={pts:[],mesh:null};
function buildTrail(){const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(2*22*3),3));
 const idx=[];for(let i=0;i<21;i++){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}
 g.setIndex(idx);
 trail.mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0xffc46a,transparent:true,opacity:.55,
  blending:THREE.AdditiveBlending,side:THREE.DoubleSide,depthWrite:false}));
 trail.mesh.frustumCulled=false;scene.add(trail.mesh);}
const _v1=new THREE.Vector3(),_v2=new THREE.Vector3();
function updateTrail(){
 if(!player)return;const attacking=player.c.anim.attackT>=0;
 player.c.weap.updateWorldMatrix(true,false);
 _v1.set(0,1.15,0).applyMatrix4(player.c.weap.matrixWorld);
 _v2.set(0,.2,0).applyMatrix4(player.c.weap.matrixWorld);
 if(attacking)trail.pts.unshift({tip:_v1.clone(),base:_v2.clone()});
 else if(trail.pts.length)trail.pts.pop();
 trail.pts=trail.pts.slice(0,22);
 const pos=trail.mesh.geometry.attributes.position;
 for(let i=0;i<22;i++){const p=trail.pts[Math.min(i,trail.pts.length-1)]||{tip:_v1,base:_v2};
  pos.setXYZ(i*2,p.tip.x,p.tip.y,p.tip.z);pos.setXYZ(i*2+1,p.base.x,p.base.y,p.base.z);}
 pos.needsUpdate=true;trail.mesh.visible=trail.pts.length>2;}
function playerAttack(){
 if(!player||player.dead||G.paused||player.atkCd>0)return;
 const a=player.c.anim;if(a.dodgeT>=0)return;
 player.atkCd=.34;a.attackT=0;a.attackIdx=player.comboStep;
 player.comboStep=(player.comboStep+1)%3;AU.sfx('swing');
 /* face nearest enemy in front arc */
 let best=null,bd=4.6;
 enemies.forEach(e=>{if(e.dead)return;const d=e.pos.distanceTo(player.pos);
  if(d<bd){bd=d;best=e;}});
 if(best)player.yaw=Math.atan2(best.pos.x-player.pos.x,best.pos.z-player.pos.z);
 setTimeout(()=>{if(!player||player.dead)return;
  const dmgBase=(15+G.upg.blade*6)*heroDef.dmg*(a.attackIdx===2?1.55:1);
  let hitAny=false;
  enemies.forEach(e=>{if(e.dead)return;const d=e.pos.distanceTo(player.pos);
   const reach=e.type==='golem'?5.4:2.9;
   if(d>reach)return;
   const ang=Math.atan2(e.pos.x-player.pos.x,e.pos.z-player.pos.z);
   let da=Math.abs(((ang-player.yaw)%TAU+TAU)%TAU);if(da>Math.PI)da=TAU-da;
   if(da>1.35&&d>1.4)return;
   hitAny=true;damageEnemy(e,dmgBase*rand(.85,1.2),a.attackIdx===2);});
  if(hitAny){G.combo++;G.comboT=2.6;updateCombo();}
 },150);}
function damageEnemy(e,dmg,crit=false){
 if(e.dead)return;e.hp-=dmg;e.flash=.14;e.state='chase';
 e.c.anim.hurtT=0;AU.sfx('hit');
 const y=e.type==='golem'?4.6:e.type==='wolf'?1.1:1.6;
 dmgNum(V3(e.pos.x,groundH(e.pos.x,e.pos.z)+y,e.pos.z),Math.round(dmg)+(crit?'!':''),crit?'#ffb03a':'#ffe9b0',crit);
 burst(V3(e.pos.x,groundH(e.pos.x,e.pos.z)+y,e.pos.z),0xffc46a,crit?22:12,3.2,.55,.13);
 /* knockback */
 if(e.type!=='golem'){const dx=e.pos.x-player.pos.x,dz=e.pos.z-player.pos.z,d=Math.hypot(dx,dz)||1;
  e.pos.x+=dx/d*(crit?.85:.45);e.pos.z+=dz/d*(crit?.85:.45);}
 player.en=clamp(player.en+7,0,100);
 if(e.hp<=0)killEnemy(e);}
function killEnemy(e){e.dead=true;e.c.anim.dead=true;e.bar.visible=false;G.kills++;
 const def=ENEMY_TYPES[e.type];G.score+=Math.round(def.score*DIFF[difficulty].score);
 const gold=randi(def.gold[0],def.gold[1]);G.gold+=gold;
 dmgNum(V3(e.pos.x,groundH(e.pos.x,e.pos.z)+2.2,e.pos.z),'+'+gold+' gold','#ffd97a');
 AU.sfx('coin');burst(V3(e.pos.x,groundH(e.pos.x,e.pos.z)+1.2,e.pos.z),0xffd97a,26,4,.9,.15);
 if(Math.random()<.22)dropPickup(e.pos.x,e.pos.z,'potion');
 if(e.boss)onBossDefeated(e);
 else onEnemyKilled(e);
 setTimeout(()=>{scene.remove(e.c.root);enemies=enemies.filter(x=>x!==e);},2600);
 updateHUD();}
function hurtPlayer(dmg,fromPos){
 if(!player||player.dead||player.invuln>0||player.c.anim.dodgeT>=0)return;
 player.hp-=dmg;player.invuln=.55;player.c.anim.hurtT=0;AU.sfx('hurt');
 $('hurtFlash').style.opacity=1;setTimeout(()=>$('hurtFlash').style.opacity=0,160);
 burst(V3(player.pos.x,groundH(player.pos.x,player.pos.z)+1.4,player.pos.z),0xe04a3a,12,2.6,.5,.12);
 dmgNum(V3(player.pos.x,groundH(player.pos.x,player.pos.z)+2.3,player.pos.z),'-'+Math.round(dmg),'#ff8a7a');
 G.combo=0;updateCombo();updateHUD();
 if(player.hp<=0){player.hp=0;player.dead=true;player.c.anim.dead=true;AU.sfx('die');
  PortalSDK.gameplayStop();setTimeout(showDeath,1300);}}
function playerSkill(){
 if(!player||player.dead||player.skillCd>0||player.en<40)return;
 player.en-=40;player.skillCd=5;AU.sfx('skill');
 player.c.anim.attackT=0;player.c.anim.attackIdx=2;
 const c=V3(player.pos.x,groundH(player.pos.x,player.pos.z)+1,player.pos.z);
 burst(c,heroDef.id==='lyra'?0x7ab8ff:0xffb03a,60,7,.85,.17,-1);
 const ring=mesh(new THREE.TorusGeometry(.4,.09,8,40),MAT.glowAmber,c.x,c.y-.6,c.z,false);
 ring.rotation.x=Math.PI/2;scene.add(ring);
 let rt=0;const iv=setInterval(()=>{rt+=.03;const s=1+rt*16;ring.scale.set(s,s,1);
  ring.material=MAT.glowAmber;if(rt>.42){clearInterval(iv);scene.remove(ring);}},30);
 enemies.forEach(e=>{if(e.dead)return;const d=e.pos.distanceTo(player.pos);
  if(d<6.2){damageEnemy(e,34*heroDef.skill*rand(.9,1.15),true);e.stun=Math.max(e.stun,1.1);}});
 updateHUD();}
function playerDodge(){
 if(!player||player.dead||player.dodgeCd>0)return;
 player.dodgeCd=.9;player.invuln=Math.max(player.invuln,.6);
 player.c.anim.dodgeT=0;AU.sfx('dodge');
 const dir=moveDir();const a=dir.len>.1?Math.atan2(dir.x,dir.z):player.yaw;
 player.yaw=a;player.c.root.rotation.y=a;
 player.dodgeVec={x:Math.sin(a),z:Math.cos(a)};}
function moveDir(){
 let x=0,z=0;
 if(keys.KeyW||keys.ArrowUp)z+=1;if(keys.KeyS||keys.ArrowDown)z-=1;
 if(keys.KeyA||keys.ArrowLeft)x-=1;if(keys.KeyD||keys.ArrowRight)x+=1;
 x+=joyVec.x;z+=-joyVec.y;
 const len=Math.hypot(x,z);if(len<.08)return{x:0,z:0,len:0};
 const s=Math.sin(cam.yaw),c=Math.cos(cam.yaw);
 /* camera forward on ground = direction camera looks */
 const fx=-Math.sin(cam.yaw),fz=-Math.cos(cam.yaw);
 const rx=Math.cos(cam.yaw),rz=-Math.sin(cam.yaw);
 let wx=fx*z+rx*x,wz=fz*z+rz*x;const wl=Math.hypot(wx,wz)||1;
 return{x:wx/wl,z:wz/wl,len:clamp(len,0,1)};}
function collide(pos,radius){
 colliders.forEach(c=>{const dx=pos.x-c.x,dz=pos.z-c.z,d=Math.hypot(dx,dz),min=c.r+radius;
  if(d<min&&d>.001){pos.x=c.x+dx/d*min;pos.z=c.z+dz/d*min;}});
 const d=Math.hypot(pos.x,pos.z);if(d>WORLD_R){pos.x*=WORLD_R/d;pos.z*=WORLD_R/d;}}

/* ---------------- quests / modes ---------------- */
const QUESTS=[
 {title:'The Elder\'s Plea',text:'Speak with Elder Bram by the village well.'},
 {title:'Thornkin Trouble',text:'Drive off the Thornkin war-band south of the village.',need:5},
 {title:'Ember Crystals',text:'Gather 3 Ember Crystals from the ancient shrines.',need:3},
 {title:'The Ashen Golem',text:'Face the Ashen Golem in the stone circle to the north.'},
 {title:'Vale Restored',text:'The Ember Vale is safe once more.'}];
let bossRef=null;
function setQuest(i){G.quest=i;G.questCount=0;
 $('questTitle').textContent='Quest · '+QUESTS[i].title;
 $('questText').textContent=QUESTS[i].text;updateQuestProg();}
function updateQuestProg(){const q=QUESTS[G.quest];
 $('questProg').textContent=q.need?G.questCount+' / '+q.need:'';}
function toast(msg,ms=3400){const t=$('toast');t.textContent=msg;t.style.opacity=1;
 clearTimeout(t._h);t._h=setTimeout(()=>t.style.opacity=0,ms);}
function showDialog(name,lines,onDone){G.paused=true;$('dialogBox').classList.remove('hidden');
 $('dialogName').textContent=name;let i=0;$('dialogText').textContent=lines[0];
 $('dialogNext').textContent=lines.length>1?'Continue':'Close';
 $('dialogNext').onclick=()=>{AU.sfx('ui');i++;
  if(i<lines.length){$('dialogText').textContent=lines[i];
   $('dialogNext').textContent=i===lines.length-1?'Close':'Continue';}
  else{$('dialogBox').classList.add('hidden');G.paused=false;onDone&&onDone();}};}
function onEnemyKilled(e){
 if(mode==='story'&&G.quest===1){G.questCount++;updateQuestProg();
  if(G.questCount>=QUESTS[1].need){AU.sfx('quest');toast('War-band broken! Elder Bram will want to hear of this.');
   setQuest(2);}}
 if(mode==='arena'&&enemies.filter(x=>!x.dead).length===0)nextWave();}
function onBossDefeated(e){bossRef=null;$('bossBar').classList.add('hidden');AU.sfx('quest');
 burst(V3(e.pos.x,groundH(e.pos.x,e.pos.z)+4,e.pos.z),0xffb03a,140,9,1.6,.2,-2);
 if(mode==='story'){setQuest(4);setTimeout(showVictory,1800);}
 else setTimeout(showVictory,1800);}
function nextWave(){G.wave++;
 if(G.wave>6){showVictory();return;}
 $('questTitle').textContent='Arena of Thorns';$('questText').textContent='Survive wave '+G.wave+' of 6.';
 $('questProg').textContent='';toast('Wave '+G.wave+' approaches!');AU.sfx('roar');
 const n=2+G.wave;
 for(let i=0;i<n;i++){const a=i/n*TAU;const type=G.wave>=4&&i===0?'brute':(i%3===2?'wolf':'thornkin');
  spawnEnemy(type,Math.sin(a)*11,-56+Math.cos(a)*11);}
 if(G.wave===6)spawnEnemy('brute',0,-66);}
function startGame(){
 AU.init();clearEnemies();pickups.forEach(p=>scene.remove(p.m));pickups=[];
 shrines.forEach(s=>{s.taken=false;s.cry.visible=true;});
 chests.forEach(c=>{c.opened=false;c.lidPivot.rotation.x=0;c.glow.visible=false;});
 discoveredZones.clear();discoveredZones.add('village');
 G.score=0;G.kills=0;G.combo=0;G.wave=0;G.startT=performance.now();G.paused=false;bossRef=null;
 $('bossBar').classList.add('hidden');
 spawnPlayer();spawnNPCs();
 $('menuScreen').classList.add('hidden');$('heroScreen').classList.add('hidden');
 $('modalScreen').classList.add('hidden');$('hud').classList.remove('hidden');
 $('touchUI').classList.remove('hidden');G.state='play';PortalSDK.gameplayStart();
 cam.yaw=0;cam.pitch=.34;
 if(mode==='story'){setQuest(0);
  toast('WASD to move · Drag mouse for camera · Click to attack',5200);
  /* war-band south, wolves east, guards near shrines */
  [[-4,34],[3,37],[-9,40],[8,33],[0,44]].forEach(([x,z])=>spawnEnemy('thornkin',x,z));
  spawnEnemy('brute',-2,48);
  [[24,8],[28,2]].forEach(([x,z])=>spawnEnemy('wolf',x,z));
  spawnEnemy('thornkin',27,13);spawnEnemy('thornkin',-27,11);spawnEnemy('wolf',13,-34);
  /* exploration regions: guards, packs and camp raiders (aggro only up close) */
  [[-96,52],[-104,66]].forEach(([x,z])=>spawnEnemy('wolf',x,z));
  spawnEnemy('thornkin',-98,60);
  [[12,114],[22,120],[16,124]].forEach(([x,z])=>spawnEnemy('thornkin',x,z));
  spawnEnemy('brute',18,117);
  [[92,80],[106,94]].forEach(([x,z])=>spawnEnemy('wolf',x,z));
  spawnEnemy('thornkin',104,84);spawnEnemy('brute',98,98);
  spawnEnemy('thornkin',106,-14);spawnEnemy('thornkin',118,-24);spawnEnemy('brute',112,-18);
  [[84,-90],[96,-104],[90,-110]].forEach(([x,z])=>spawnEnemy('wolf',x,z));
  spawnEnemy('brute',92,-98);
  spawnEnemy('wolf',-66,96);
 }else if(mode==='arena'){player.pos.set(0,0,-50);cam.yaw=0;
  $('questTitle').textContent='Arena of Thorns';G.wave=0;nextWave();
 }else{player.pos.set(0,0,-42);cam.yaw=0;
  $('questTitle').textContent='Boss Rush';$('questText').textContent='Slay the Ashen Golem.';$('questProg').textContent='';
  spawnBoss(1.35);}
 updateHUD();updateCombo();}
function spawnBoss(mul=1){bossRef=spawnEnemy('golem',0,-60,{boss:true,name:'The Ashen Golem',hpMul:mul});
 $('bossName').textContent='THE ASHEN GOLEM';$('bossBar').classList.remove('hidden');
 $('bossFill').style.width='100%';AU.sfx('roar');
 toast('The Ashen Golem awakens!',3600);return bossRef;}
function interact(){
 if(!player||G.paused)return;
 for(const c of chests){if(!c.opened&&Math.hypot(player.pos.x-c.x,player.pos.z-c.z)<3){
   c.opened=true;c.lidPivot.rotation.x=-1.85;c.glow.visible=true;
   player.c.anim.interactT=0;AU.sfx('quest');G.gold+=c.gold;G.score+=120;G.potions++;
   burst(V3(c.x,groundH(c.x,c.z)+1.1,c.z),0xffd97a,44,4.4,1.1,.16);
   toast('Treasure! +'+c.gold+' gold and a potion');updateHUD();return;}}
 /* shrine crystal */
 for(const s of shrines){if(!s.taken&&Math.hypot(player.pos.x-s.x,player.pos.z-s.z)<3.2){
   if(mode==='story'&&G.quest<2){toast('The crystal hums, but Elder Bram needs you first.');return;}
   s.taken=true;s.cry.visible=false;player.c.anim.interactT=0;AU.sfx('crystal');
   burst(V3(s.x,groundH(s.x,s.z)+1.8,s.z),0xffb03a,36,4,1,.16);
   if(mode==='story'&&G.quest===2){G.questCount++;updateQuestProg();
    toast('Ember Crystal gathered ('+G.questCount+'/3)');
    if(G.questCount>=3){AU.sfx('quest');setQuest(3);
     toast('The stone circle trembles to the north…');spawnBoss(1);}}
   else{G.gold+=40;toast('+40 gold from the shrine');}
   updateHUD();return;}}
 for(const n of npcs){if(Math.hypot(player.pos.x-n.pos.x,player.pos.z-n.pos.z)<3.4){
   player.c.anim.interactT=0;
   if(n.role==='elder'){
    if(mode==='story'&&G.quest===0)showDialog('Elder Bram',[
     'Thank the embers you came, '+heroDef.name+'. Thornkin raiders burn our fields to the south!',
     'Drive off their war-band — five of the brutes should break their courage. Then we shall speak of the crystals.'],
     ()=>{setQuest(1);AU.sfx('quest');toast('New quest: Thornkin Trouble');});
    else if(mode==='story'&&G.quest===2)showDialog('Elder Bram',[
     'The war-band is broken! But something older stirs in the stone circle.',
     'Gather the three Ember Crystals from the shrines — east by the lake, west in the ruins, and north-east past the tower. Their light will weaken the Golem.']);
    else showDialog('Elder Bram',['The Vale owes you more than words, '+heroDef.name+'. Stay sharp out there.']);
   }else if(n.role==='smith'){showInventory(true);}
   else showDialog('Captain Wren',[
    'Keep your guard up. Dodge through a swing — you cannot be hit mid-roll.',
    'Your whirlwind skill (Q) needs aether. Land hits to build it. And Smitha can sharpen that blade of yours.']);
   return;}}}
function nearestInteractLabel(){
 if(!player)return null;
 for(const c of chests)if(!c.opened&&Math.hypot(player.pos.x-c.x,player.pos.z-c.z)<3)
  return'F · Open treasure chest';
 for(const s of shrines)if(!s.taken&&Math.hypot(player.pos.x-s.x,player.pos.z-s.z)<3.2)
  return'F · Take Ember Crystal';
 for(const n of npcs)if(Math.hypot(player.pos.x-n.pos.x,player.pos.z-n.pos.z)<3.4)
  return'F · Talk to '+n.name;
 return null;}

/* ---------------- HUD / menus ---------------- */
const ICONS={
 sword:'<svg viewBox="0 0 48 48"><path d="M36 4 L44 12 L20 36 L12 28 Z" fill="#d7e6f2"/><path d="M10 30 L18 38 L14 42 L6 34 Z" fill="#d8a441"/><rect x="4" y="38" width="8" height="5" rx="2" transform="rotate(-45 8 40)" fill="#6e4a22"/></svg>',
 whirl:'<svg viewBox="0 0 48 48"><path d="M24 6 A18 18 0 1 1 6 24" fill="none" stroke="#9ff5e2" stroke-width="5" stroke-linecap="round"/><path d="M6 14 L6 26 L18 24 Z" fill="#9ff5e2"/><circle cx="24" cy="24" r="5" fill="#ffd97a"/></svg>',
 dodge:'<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="13" fill="none" stroke="#ffd97a" stroke-width="5" stroke-dasharray="60 22"/><path d="M38 10 L40 22 L28 18 Z" fill="#ffd97a"/></svg>',
 potion:'<svg viewBox="0 0 48 48"><path d="M20 6 h8 v8 c7 3 11 9 11 16 a15 13 0 1 1 -30 0 c0-7 4-13 11-16 Z" fill="#c22e3e"/><rect x="19" y="3" width="10" height="6" rx="2" fill="#8a6a3a"/><circle cx="19" cy="30" r="3" fill="#ff9aa8"/><circle cx="28" cy="36" r="2.4" fill="#ff9aa8"/></svg>',
 gold:'<svg viewBox="0 0 48 48" style="width:20px;height:20px;vertical-align:-4px"><circle cx="24" cy="24" r="17" fill="#d8a441"/><circle cx="24" cy="24" r="12.5" fill="#f2c45e"/><path d="M24 15 L27 21 L33 21.6 L28.5 25.6 L30 32 L24 28.4 L18 32 L19.5 25.6 L15 21.6 L21 21 Z" fill="#a8741a"/></svg>'};
$('skills').innerHTML=
 '<div class="skill">'+ICONS.sword+'<span>CLICK</span></div>'+
 '<div class="skill" id="skSkill">'+ICONS.whirl+'<span>Q · 40</span></div>'+
 '<div class="skill" id="skDodge">'+ICONS.dodge+'<span>SHIFT</span></div>'+
 '<div class="skill" id="skPotion">'+ICONS.potion+'<span id="potionCt">R · 3</span></div>';
let _hudCache='';
function updateHUD(){if(!player)return;
 const key=[Math.ceil(player.hp),player.maxHp,Math.floor(player.en),G.gold,G.score,G.potions].join('|');
 if(key===_hudCache)return;_hudCache=key;
 $('hpFill').style.width=clamp(player.hp/player.maxHp*100,0,100)+'%';
 $('hpTxt').textContent=Math.ceil(player.hp)+' / '+player.maxHp;
 $('enFill').style.width=player.en+'%';$('enTxt').textContent='AETHER '+Math.floor(player.en);
 $('goldBox').innerHTML=ICONS.gold+' '+G.gold+' &nbsp;·&nbsp; Score '+G.score;
 $('potionCt').textContent='R · '+G.potions;}
function updateCombo(){$('combo').style.opacity=G.combo>=3?1:0;$('comboNum').textContent=G.combo;}
function board(){try{return JSON.parse(localStorage.getItem('aetherfall_board')||'[]')}catch(e){return[]}}
function saveScore(){const secs=Math.round((performance.now()-G.startT)/1000);
 const b=board();b.push({hero:heroDef.name,mode,diff:DIFF[difficulty].label,score:G.score,kills:G.kills,time:secs,date:new Date().toLocaleDateString()});
 b.sort((a,c)=>c.score-a.score);localStorage.setItem('aetherfall_board',JSON.stringify(b.slice(0,10)));return secs;}
function showModal(html){$('modalBody').innerHTML=html;$('modalScreen').classList.remove('hidden');}
function hideModal(){$('modalScreen').classList.add('hidden');if(G.state==='play')G.paused=false;}
function showHow(){showModal('<h2>How to Play</h2><ul>'+
 '<li><span class="kbd">W A S D</span> move · <span class="kbd">Mouse drag</span> camera · <span class="kbd">Wheel</span> zoom</li>'+
 '<li><span class="kbd">Click</span> attack — chain three swings for a heavy finisher</li>'+
 '<li><span class="kbd">Shift</span> dodge roll (invincible) · <span class="kbd">Space</span> jump</li>'+
 '<li><span class="kbd">Q</span> Whirlwind skill (40 aether, built by landing hits)</li>'+
 '<li><span class="kbd">R</span> drink potion · <span class="kbd">F</span> talk / interact</li>'+
 '<li><span class="kbd">Tab</span> inventory &amp; upgrades · <span class="kbd">M</span> map · <span class="kbd">Esc</span> pause</li></ul>'+
 '<p>Story Quest: help Elder Bram, break the Thornkin war-band, gather the Ember Crystals, then face the Ashen Golem. Watch for its raised-arm slam — roll clear of the glowing ring!</p>'+'<p>The Vale is wide: Thornwood Deep, Millbrook Hamlet, the Thornkin War-Camp, Mistfen Swamp, the Sunken Ruins and Snowpeak Reach each hide treasure (gold squares on the map, M).</p>'+
 '<button class="btn" onclick="hideModal()">Close</button>');}
function showBoard(){const b=board();
 showModal('<h2>Hall of Heroes</h2>'+(b.length?
 '<table><tr><th>Hero</th><th>Mode</th><th>Difficulty</th><th>Score</th><th>Kills</th><th>Time</th></tr>'+
 b.map(r=>'<tr><td>'+r.hero+'</td><td>'+r.mode+'</td><td>'+r.diff+'</td><td>'+r.score+'</td><td>'+r.kills+'</td><td>'+r.time+'s</td></tr>').join('')+'</table>'
 :'<p style="text-align:center">No legends yet. Be the first.</p>')+
 '<button class="btn" onclick="hideModal()">Close</button>');}
function showSettings(fromPause){showModal('<h2>Settings</h2>'+
 '<div class="setRow"><label>Graphics quality <select id="setQ"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label></div>'+
 '<div class="setRow"><label>Music volume</label><input type="range" id="setMus" min="0" max="1" step=".05"></div>'+
 '<div class="setRow"><label>Sound volume</label><input type="range" id="setSfx" min="0" max="1" step=".05"></div>'+
 '<div class="setRow"><label>Camera sensitivity</label><input type="range" id="setSens" min=".4" max="2" step=".1"></div>'+
 '<div class="setRow"><label>Invert camera Y <input type="checkbox" id="setInv"></label></div>'+
 '<button class="btn" id="setClose">Close</button>');
 $('setQ').value=SET.quality;$('setMus').value=SET.music;$('setSfx').value=SET.sfx;
 $('setSens').value=SET.sens;$('setInv').checked=SET.invert;
 const save=()=>{SET.quality=$('setQ').value;SET.music=+$('setMus').value;SET.sfx=+$('setSfx').value;
  SET.sens=+$('setSens').value;SET.invert=$('setInv').checked;
  localStorage.setItem('aetherfall_set',JSON.stringify(SET));resize();
  sun.castShadow=SET.quality!=='low';
  AU.applyVolume();};
 ['setQ','setMus','setSfx','setSens','setInv'].forEach(id=>$(id).onchange=save);
 $('setClose').onclick=()=>{save();if(fromPause)showPause();else hideModal();};}
function showPause(){G.paused=true;showModal('<h2>Paused</h2>'+
 '<button class="btn" onclick="hideModal()">Resume</button>'+
 '<button class="btn" onclick="showInventory(false)">Inventory &amp; Upgrades</button>'+
 '<button class="btn" onclick="showMap()">Map</button>'+
 '<button class="btn" onclick="showSettings(true)">Settings</button>'+
 '<button class="btn" onclick="toMenu()">Abandon Quest (Menu)</button>');}
function showInventory(atSmith){G.paused=true;
 const item=(key,name,desc,base)=>{const lv=G.upg[key],cost=base*(lv+1);
  return '<div class="invItem"><h4>'+name+' · Lv '+lv+'</h4><p>'+desc+'</p>'+
  '<button class="btn small" '+(G.gold<cost||lv>=5?'disabled':'')+' onclick="buyUpg(\''+key+'\','+cost+','+atSmith+')">'+
  (lv>=5?'MAX':'Upgrade · '+cost+' gold')+'</button></div>';};
 showModal('<h2>'+(atSmith?'Smitha\'s Forge':'Inventory')+'</h2>'+
 '<p style="text-align:center">'+ICONS.gold+' '+G.gold+' gold · Potions: '+G.potions+
 ' <button class="btn small" '+(G.gold<25?'disabled':'')+' onclick="buyPotion('+atSmith+')">Buy potion · 25</button></p>'+
 '<div class="invGrid" style="margin-top:12px">'+
 item('blade','Ember Blade','+6 damage per level. The edge glows hotter.',60)+
 item('armor','Vale Armor','+18 max health per level, restored on upgrade.',55)+
 item('boots','Windrunner Boots','+7% movement speed per level.',45)+
 '<div class="invItem"><h4>'+heroDef.name+'</h4><p>'+heroDef.title+'<br>Health '+Math.ceil(player?player.hp:0)+'/'+(player?player.maxHp:0)+
 '<br>Kills '+G.kills+' · Score '+G.score+'</p></div></div>'+
 '<button class="btn" onclick="hideModal()">Close</button>');}
window.buyUpg=(key,cost,atSmith)=>{if(G.gold<cost)return;G.gold-=cost;G.upg[key]++;AU.sfx('coin');
 if(key==='armor'&&player){player.maxHp+=18;player.hp=Math.min(player.maxHp,player.hp+18);}
 updateHUD();showInventory(atSmith);};
window.buyPotion=(atSmith)=>{if(G.gold<25)return;G.gold-=25;G.potions++;AU.sfx('coin');updateHUD();showInventory(atSmith);};
function showMap(){G.paused=true;showModal('<h2>Map of the Ember Vale</h2>'+
 '<canvas id="bigMap" width="520" height="520" style="width:100%;border-radius:12px;border:1px solid rgba(216,164,65,.5)"></canvas>'+
 '<p style="margin-top:8px">Gold dot: you · Orange: Ember Crystal · Gold square: treasure · Red: enemies · Named regions are worth exploring</p>'+
 '<button class="btn" onclick="hideModal()">Close</button>');
 drawMap($('bigMap').getContext('2d'),520,true);}
function drawMap(g,S,big){g.clearRect(0,0,S,S);
 const grad=g.createRadialGradient(S/2,S/2,10,S/2,S/2,S/2);
 grad.addColorStop(0,'#4a7d3a');grad.addColorStop(.75,'#3a6530');grad.addColorStop(1,'#5d6b74');
 g.fillStyle=grad;g.beginPath();g.arc(S/2,S/2,S/2,0,TAU);g.fill();
 const P=(x,z)=>[S/2+x/162*S/2,S/2+z/162*S/2];
 ZONES.forEach(zn=>{const[zx,zy]=P(zn.x,zn.z);g.fillStyle=zn.color;g.globalAlpha=.5;
  g.beginPath();g.arc(zx,zy,zn.r/162*S/2,0,TAU);g.fill();g.globalAlpha=1;
  if(big){g.fillStyle='rgba(255,240,210,.92)';g.font='bold 13px Georgia';g.textAlign='center';
   g.fillText(zn.name,zx,zy-zn.r/162*S/2+14);}});
 g.fillStyle='#2e7fa8';let[x,y]=P(34,30);g.beginPath();g.arc(x,y,S*.052,0,TAU);g.fill();
 [x,y]=P(98,88);g.fillStyle='#2c4a3e';g.beginPath();g.arc(x,y,S*.055,0,TAU);g.fill();
 [x,y]=P(76,-84);g.fillStyle='#bfe0f2';g.beginPath();g.arc(x,y,S*.038,0,TAU);g.fill();
 g.strokeStyle='rgba(255,230,180,.65)';g.lineWidth=big?5:3;
 g.beginPath();[x,y]=P(0,14);g.moveTo(x,y);[x,y]=P(0,-44);g.lineTo(x,y);g.stroke();
 g.fillStyle='#8a7a5e';[[0,0],[-9,-4],[9,-6],[-11,8],[11,7]].forEach(([hx,hz])=>{[x,y]=P(hx,hz);g.fillRect(x-4,y-4,8,8);});
 g.fillStyle='#7a5fd0';[x,y]=P(-40,-40);g.fillRect(x-8,y-8,16,16);
 g.strokeStyle='#c9c9c9';g.lineWidth=3;[x,y]=P(0,-56);g.beginPath();g.arc(x,y,S*.075,0,TAU);g.stroke();
 shrines.forEach(s=>{if(s.taken)return;g.fillStyle='#ffb03a';[x,y]=P(s.x,s.z);
  g.beginPath();g.arc(x,y,big?7:4.5,0,TAU);g.fill();});
 g.fillStyle='#e04a3a';enemies.forEach(e=>{if(e.dead)return;[x,y]=P(e.pos.x,e.pos.z);
  g.beginPath();g.arc(x,y,e.boss?9:4,0,TAU);g.fill();});
 g.fillStyle='#9ff5e2';npcs.forEach(n=>{[x,y]=P(n.pos.x,n.pos.z);g.beginPath();g.arc(x,y,4,0,TAU);g.fill();});
 chests.forEach(c=>{if(c.opened)return;[x,y]=P(c.x,c.z);g.fillStyle='#ffd97a';
  g.fillRect(x-(big?5:3.5),y-(big?5:3.5),big?10:7,big?10:7);
  g.strokeStyle='#7a5410';g.lineWidth=1.5;g.strokeRect(x-(big?5:3.5),y-(big?5:3.5),big?10:7,big?10:7);});
 if(player){[x,y]=P(player.pos.x,player.pos.z);g.fillStyle='#ffd97a';
  g.beginPath();g.arc(x,y,big?8:5.5,0,TAU);g.fill();
  g.strokeStyle='#fff';g.lineWidth=2;g.stroke();
  g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.sin(player.yaw)*16,y+Math.cos(player.yaw)*16);g.stroke();}}
function showDeath(){G.paused=true;showModal('<h2 style="color:#ff9a8a">You Have Fallen</h2>'+
 '<p style="text-align:center">The Vale still needs you, '+heroDef.name+'.<br>Score '+G.score+' · Kills '+G.kills+'</p>'+
 '<button class="btn" onclick="revive()">Revive (Rewarded)</button>'+
 '<button class="btn" onclick="hideModal();startGame()">Restart Quest</button>'+
 '<button class="btn" onclick="toMenu()">Return to Menu</button>');}
window.revive=()=>{PortalSDK.rewarded(ok=>{if(!ok)return;hideModal();
 player.dead=false;player.c.anim.dead=false;player.c.rollPivot.rotation.x=0;player.c.rollPivot.position.y=.88;
 player.hp=Math.round(player.maxHp*.6);player.invuln=2;G.paused=false;updateHUD();
 toast('The embers rekindle you!');});};
function showVictory(){if(G.state!=='play')return;G.state='victory';G.paused=true;
 const secs=saveScore();AU.sfx('quest');PortalSDK.gameplayStop();
 showModal('<h2>Victory!</h2><p style="text-align:center">The Ember Vale is safe, and bards will sing of '+heroDef.name+'.<br><br>'+
 'Score <b style="color:#ffd97a">'+G.score+'</b> · Kills '+G.kills+' · Time '+secs+'s · '+DIFF[difficulty].label+'</p>'+
 '<button class="btn" onclick="hideModal();startGame()">Play Again</button>'+
 '<button class="btn" onclick="showBoard()">Hall of Heroes</button>'+
 '<button class="btn" onclick="toMenu()">Return to Menu</button>');}
window.toMenu=()=>{hideModal();G.state='menu';G.paused=false;
 $('hud').classList.add('hidden');$('touchUI').classList.add('hidden');
 $('menuScreen').classList.remove('hidden');clearEnemies();spawnNPCs();
 if(!player)spawnPlayer();player.pos.set(0,0,12);player.dead=false;player.c.anim.dead=false;};
window.hideModal=hideModal;window.showSettings=showSettings;window.showInventory=showInventory;
window.showMap=showMap;window.showBoard=showBoard;window.startGame=startGame;

/* ---------------- input ---------------- */
addEventListener('keydown',e=>{keys[e.code]=true;
 if(G.state!=='play')return;
 if(e.code==='Space'){e.preventDefault();jump();}
 if(e.code==='ShiftLeft'||e.code==='ShiftRight')playerDodge();
 if(e.code==='KeyQ')playerSkill();
 if(e.code==='KeyF')interact();
 if(e.code==='KeyR')drinkPotion();
 if(e.code==='Tab'){e.preventDefault();G.paused?hideModal():showInventory(false);}
 if(e.code==='KeyM'){G.paused?hideModal():showMap();}
 if(e.code==='Escape'){G.paused?hideModal():showPause();}});
addEventListener('keyup',e=>keys[e.code]=false);
function jump(){if(player&&!player.dead&&player.grounded&&!G.paused){
 player.velY=7.6;player.grounded=false;AU.sfx('jump');
 burst(V3(player.pos.x,groundH(player.pos.x,player.pos.z)+.15,player.pos.z),0xd8cba6,8,1.6,.45,.1);}}
function drinkPotion(){if(!player||player.dead||G.potions<=0||player.hp>=player.maxHp)return;
 G.potions--;player.hp=Math.min(player.maxHp,player.hp+55);AU.sfx('potion');
 burst(V3(player.pos.x,groundH(player.pos.x,player.pos.z)+1.3,player.pos.z),0x7fe8a8,24,2.2,.8,.13,1);
 updateHUD();}
let dragging=false,lastMX=0,lastMY=0,dragMoved=0;
renderer.domElement.addEventListener('pointerdown',e=>{dragging=true;lastMX=e.clientX;lastMY=e.clientY;dragMoved=0;});
addEventListener('pointermove',e=>{if(!dragging)return;
 const dx=e.clientX-lastMX,dy=e.clientY-lastMY;lastMX=e.clientX;lastMY=e.clientY;
 dragMoved+=Math.abs(dx)+Math.abs(dy);
 cam.yaw-=dx*.0052*SET.sens;
 cam.pitch=clamp(cam.pitch+(SET.invert?-dy:dy)*.004*SET.sens,-.12,1.15);});
addEventListener('pointerup',e=>{if(dragging&&dragMoved<7&&G.state==='play'&&!G.paused&&e.target===renderer.domElement)playerAttack();
 dragging=false;});
addEventListener('wheel',e=>{cam.dist=clamp(cam.dist+e.deltaY*.01,4.5,14);},{passive:true});
/* touch joystick + buttons */
(function(){const joy=$('joy'),knob=$('joyKnob');let jid=null;
 joy.addEventListener('touchstart',e=>{jid=e.changedTouches[0].identifier;e.preventDefault();},{passive:false});
 addEventListener('touchmove',e=>{for(const t of e.changedTouches){if(t.identifier!==jid)continue;
  const r=joy.getBoundingClientRect();let dx=t.clientX-(r.left+59),dy=t.clientY-(r.top+59);
  const d=Math.hypot(dx,dy);if(d>44){dx*=44/d;dy*=44/d;}
  knob.style.left=(37+dx)+'px';knob.style.top=(37+dy)+'px';
  joyVec={x:dx/44,y:dy/44};}},{passive:true});
 addEventListener('touchend',e=>{for(const t of e.changedTouches)if(t.identifier===jid){
  jid=null;joyVec={x:0,y:0};knob.style.left='37px';knob.style.top='37px';}});
 const bind=(id,fn)=>$(id).addEventListener('touchstart',e=>{e.preventDefault();fn();},{passive:false});
 bind('btnAtk',playerAttack);bind('btnJump',jump);bind('btnDodge',playerDodge);bind('btnSkill',playerSkill);})();

/* ---------------- update ---------------- */
function updatePlayer(dt){
 if(!player)return;const p=player;
 p.atkCd-=dt;p.skillCd-=dt;p.dodgeCd-=dt;p.invuln-=dt;
 p.en=clamp(p.en+dt*2.2,0,100);
 const dir=moveDir();const sprint=keys.KeyW&&keys.ShiftLeft&&p.c.anim.dodgeT<0;
 let speed=0;
 if(!p.dead&&!G.paused){
  if(p.c.anim.dodgeT>=0&&p.dodgeVec){
   const rp=clamp(p.c.anim.dodgeT/ROLL_DUR,0,1);
   speed=8.2+Math.sin(rp*Math.PI)*4.6;
   p.pos.x+=p.dodgeVec.x*speed*dt;p.pos.z+=p.dodgeVec.z*speed*dt;
   p.yaw=Math.atan2(p.dodgeVec.x,p.dodgeVec.z);}
  else if(dir.len>.05){speed=(keys.KeyW&&dir.len>.9?7.4:5.4)*heroDef.spd*(1+G.upg.boots*.07)*dir.len;
   p.pos.x+=dir.x*speed*dt;p.pos.z+=dir.z*speed*dt;
   p.yaw=angLerp(p.yaw,Math.atan2(dir.x,dir.z),dt*11);
   p.stepT-=dt*speed;if(p.stepT<=0&&p.grounded){p.stepT=2.6;AU.sfx('step');}}
 }
 p.speed=lerp(p.speed,speed,dt*9);
 collide(p.pos,.55);
 const gy=groundH(p.pos.x,p.pos.z);
 if(!p.grounded||p.velY>0){p.c.root.position.y+=p.velY*dt;p.velY-=21*dt;
  if(p.c.root.position.y<=gy){p.c.root.position.y=gy;p.velY=0;p.grounded=true;
   burst(V3(p.pos.x,gy+.12,p.pos.z),0xd8cba6,10,1.8,.4,.1);}}
 else p.c.root.position.y=lerp(p.c.root.position.y,gy,dt*14);
 p.c.root.position.x=p.pos.x;p.c.root.position.z=p.pos.z;
 p.c.root.rotation.y=p.yaw;
 animateHumanoid(p.c,dt,p.speed,p.grounded);
 if(G.comboT>0){G.comboT-=dt;if(G.comboT<=0){G.combo=0;updateCombo();}}
 if(G.state==='play'&&!p.dead)for(const zn of ZONES){
   if(zn.desc&&!discoveredZones.has(zn.id)&&Math.hypot(p.pos.x-zn.x,p.pos.z-zn.z)<zn.r){
    discoveredZones.add(zn.id);G.score+=150;AU.sfx('quest');
    toast('Discovered: '+zn.name+' — '+zn.desc,4600);updateHUD();break;}}
 const label=G.state==='play'&&!G.paused?nearestInteractLabel():null;
 $('prompt').classList.toggle('hidden',!label);
 if(label)$('prompt').textContent=label;
 updateHUD();}
function updateEnemies(dt){
 if(!player)return;
 enemies.forEach(e=>{if(e.dead){animateEnemy(e,dt,0);return;}
  e.t+=dt;e.atkCd-=dt;e.flash-=dt;
  const d=e.pos.distanceTo(player.pos);
  const aggroR=e.boss?60:19;
  if(e.stun>0)e.stun-=dt;
  else if(!player.dead&&d<aggroR)e.state='chase';
  else if(d>aggroR+9)e.state='patrol';
  let speed=0;
  if(e.windup>=0){e.windup+=dt;
   const windTime=e.type==='wolf'?.34:.5;
   if(e.windup>=windTime){e.windup=-1;e.atkCd=e.type==='golem'?1.6:rand(.9,1.5);
    if(e.c.anim)e.c.anim.attackT=0;
    if(d<e.range*1.35)hurtPlayer(e.dmg*rand(.85,1.2),e.pos);}}
  else if(e.state==='chase'&&e.stun<=0&&!player.dead){
   const wantYaw=Math.atan2(player.pos.x-e.pos.x,player.pos.z-e.pos.z);
   e.yaw=angLerp(e.yaw,wantYaw,dt*5);
   if(e.type==='golem'){
    e.slamCd-=dt;
    if(d<8.5&&e.slamCd<=0){e.slamCd=rand(4.5,6.5);e.c.anim.slamT=0;AU.sfx('roar');
     const ring=mesh(new THREE.TorusGeometry(6.8,.22,8,48),
      new THREE.MeshBasicMaterial({color:0xff4a2a,transparent:true,opacity:.85}),
      e.pos.x,groundH(e.pos.x,e.pos.z)+.2,e.pos.z,false);
     ring.rotation.x=Math.PI/2;scene.add(ring);
     setTimeout(()=>{scene.remove(ring);AU.sfx('slam');
      burst(V3(e.pos.x,groundH(e.pos.x,e.pos.z)+.6,e.pos.z),0xff8a4a,70,8,.9,.2,-6);
      burst(V3(e.pos.x,groundH(e.pos.x,e.pos.z)+.4,e.pos.z),0x9a8a76,50,6,1.1,.22,-7);
      if(player.pos.distanceTo(e.pos)<7.2&&player.grounded)hurtPlayer(e.dmg*1.5,e.pos);},640);}
    else if(d>e.range){speed=e.spd;e.pos.x+=Math.sin(e.yaw)*speed*dt;e.pos.z+=Math.cos(e.yaw)*speed*dt;}
    else if(e.atkCd<=0)e.windup=0;
   }else if(d>e.range*.92){speed=e.spd;
    /* strafe a little so packs surround */
    const strafe=Math.sin(e.t*1.3+e.c.phase)*.35;
    const mx=Math.sin(e.yaw)+Math.cos(e.yaw)*strafe,mz=Math.cos(e.yaw)-Math.sin(e.yaw)*strafe;
    const ml=Math.hypot(mx,mz)||1;
    e.pos.x+=mx/ml*speed*dt;e.pos.z+=mz/ml*speed*dt;
    if(e.type==='wolf'&&d<5&&e.atkCd<=0){e.windup=0;e.pos.x+=Math.sin(e.yaw)*2.2;e.pos.z+=Math.cos(e.yaw)*2.2;}
   }else if(e.atkCd<=0)e.windup=0;
  }else if(e.stun<=0){ /* patrol around home */
   const tx=e.home.x+Math.sin(e.t*.24+e.c.phase)*6,tz=e.home.z+Math.cos(e.t*.19+e.c.phase)*6;
   const dd=Math.hypot(tx-e.pos.x,tz-e.pos.z);
   if(dd>1){speed=e.spd*.32;const wy=Math.atan2(tx-e.pos.x,tz-e.pos.z);
    e.yaw=angLerp(e.yaw,wy,dt*3);e.pos.x+=Math.sin(e.yaw)*speed*dt;e.pos.z+=Math.cos(e.yaw)*speed*dt;}}
  /* separation */
  enemies.forEach(o=>{if(o!==e&&!o.dead){const dx=e.pos.x-o.pos.x,dz=e.pos.z-o.pos.z,dd=Math.hypot(dx,dz);
   if(dd<1.4&&dd>.01){e.pos.x+=dx/dd*dt*1.6;e.pos.z+=dz/dd*dt*1.6;}}});
  collide(e.pos,e.type==='golem'?2.2:.55);
  e.c.root.position.set(e.pos.x,groundH(e.pos.x,e.pos.z),e.pos.z);
  e.c.root.rotation.y=e.yaw;
  e.c.root.visible=d<85;
  if(d<85)animateEnemy(e,dt,speed);
  e.bar.userData.fg.scale.x=1.17*clamp(e.hp/e.maxHp,0,1);
  e.bar.visible=e.hp<e.maxHp&&d<26&&e.type!=='golem';
  if(e.boss)$('bossFill').style.width=clamp(e.hp/e.maxHp*100,0,100)+'%';
 });}
function animateEnemy(e,dt,speed){
 if(e.type==='wolf')animateWolf(e.c,dt,speed);
 else if(e.type==='golem')animateGolem(e.c,dt,speed);
 else animateHumanoid(e.c,dt,speed,true);}
function updatePickups(dt){pickups=pickups.filter(p=>{p.t+=dt;
 p.m.rotation.y+=dt*2.6;p.m.position.y=groundH(p.pos.x,p.pos.z)+.55+Math.sin(p.t*3)*.14;
 if(player&&player.pos.distanceTo(p.pos)<1.5){
  if(p.kind==='gold'){G.gold+=15;AU.sfx('coin');}else{G.potions++;AU.sfx('potion');toast('+1 potion');}
  scene.remove(p.m);updateHUD();return false;}
 return true;});}
function updateCamera(dt){
 if(G.state==='menu'||G.state==='loading'){
  const t=performance.now()*.00006;
  camera.position.set(Math.sin(t)*30,13+Math.sin(t*2.3)*2.4,Math.cos(t)*30);
  camera.lookAt(0,3.4,-4);return;}
 if(!player)return;
 const target=V3(player.pos.x,player.c.root.position.y+2.05,player.pos.z);
 const cx=target.x+Math.sin(cam.yaw)*Math.cos(cam.pitch)*cam.dist;
 const cz=target.z+Math.cos(cam.yaw)*Math.cos(cam.pitch)*cam.dist;
 let cy=target.y+Math.sin(cam.pitch)*cam.dist;
 cy=Math.max(cy,groundH(cx,cz)+.7);
 const desired=V3(cx,cy,cz);
 /* pull camera in when a house/tree blocks the view */
 for(let s2=1;s2>.22;s2-=.06){const px=target.x+(desired.x-target.x)*s2,
   py=target.y+(desired.y-target.y)*s2,pz=target.z+(desired.z-target.z)*s2;
  let blocked=false;
  for(const c of colliders){if(c.r<.5)continue;
   const dx=px-c.x,dz=pz-c.z;
   if(dx*dx+dz*dz<c.r*c.r*.72&&py<groundH(c.x,c.z)+(c.r>2?7.5:5.2)){blocked=true;break;}}
  if(!blocked){desired.set(px,py,pz);break;}
  if(s2<=.28)desired.set(px,py,pz);}
 if(cam.snap){camera.position.copy(desired);cam.snap=false;}
 else camera.position.lerp(desired,1-Math.pow(.0001,dt));
 camera.lookAt(target);
 sun.position.set(player.pos.x+38,52,player.pos.z+24);
 sun.target.position.copy(player.pos);}
function updateAmbient(dt,t){
 clouds.forEach((c,i)=>{c.position.x+=dt*(.7+i%3*.3);if(c.position.x>440)c.position.x=-440;});
 if(fireflies){fireflies.material.opacity=.55+Math.sin(t*2.2)*.3;fireflies.rotation.y=t*.008;}
 if(leaves){const p=leaves.geometry.attributes.position;
  for(let i=0;i<p.count;i+=3){let y=p.getY(i)-dt*.55;const x=p.getX(i)+Math.sin(t*1.7+i)*dt*.6;
   if(y<groundH(x,p.getZ(i))+.2)y=groundH(x,p.getZ(i))+rand(5,9);
   p.setY(i,y);p.setX(i,x);}p.needsUpdate=true;}
 smokeSprites.forEach(s=>{s.off+=dt*.09;if(s.off>1)s.off-=1;
  s.sp.position.set(s.base.x+s.off*2.2,s.base.y+s.off*5.5,s.base.z+s.off*.8);
  s.sp.scale.setScalar(1+s.off*3.4);s.sp.material.opacity=.32*(1-s.off);});
 flags.forEach((f,i)=>{if(!f)return;const p=f.geometry.attributes.position;
  for(let j=0;j<p.count;j++)p.setZ(j,Math.sin(t*5+j*1.2+i)*.09*(p.getX(j)+.75));p.needsUpdate=true;});
 campfires.forEach((f,i)=>{f.userData.flames.forEach((fl,j)=>{
   fl.scale.set(1+Math.sin(t*11+i*2+j*2.4)*.16,1+Math.sin(t*13+i+j*3)*.22,1+Math.cos(t*10+i)*.16);});});
 shrines.forEach(s=>{if(s.cry.visible){s.cry.rotation.y+=dt*1.8;
  s.cry.position.y=1.7+Math.sin(t*2.2+s.x)*.16;}});
 if(window.__water)window.__water.material.opacity=.78+Math.sin(t*1.4)*.06;
 /* skill cooldown overlays */
 const sk=$('skSkill'),dg=$('skDodge');
 if(player){sk.style.opacity=player.en>=40&&player.skillCd<=0?1:.45;
  dg.style.opacity=player.dodgeCd<=0?1:.45;}
 /* compass */
 const heading=((cam.yaw%TAU)+TAU)%TAU;
 if(!$('compassInner').textContent)$('compassInner').textContent='N · · · E · · · S · · · W · · · N · · · E · · · S · · · W · · ·';
 $('compassInner').style.left=(-heading/TAU*560+150)+'px';}
let lastT=performance.now(),fpsAcc=0,fpsN=0,fpsT=0,mapT=0;
function loop(){requestAnimationFrame(loop);
 const now=performance.now();const rawDt=(now-lastT)/1000;let dt=Math.min(rawDt,1/12);lastT=now;
 const t=now/1000;G.time+=dt;
 fpsAcc+=rawDt;fpsN++;fpsT+=rawDt;
 if(fpsT>=.5){$('fps').textContent=Math.round(fpsN/fpsAcc)+' FPS';fpsAcc=0;fpsN=0;fpsT=0;}
 if(!G.paused&&G.state==='play'){updatePlayer(dt);updateEnemies(dt);updatePickups(dt);}
 else if(player&&!G.freeze)animateHumanoid(player.c,dt,0,true);
 npcs.forEach(n=>{animateHumanoid(n.c,dt,0,true);
  if(player){const d=n.pos.distanceTo(player.pos);
   if(d<7)n.c.root.rotation.y=angLerp(n.c.root.rotation.y,
    Math.atan2(player.pos.x-n.pos.x,player.pos.z-n.pos.z),dt*3);}});
 updateParticles(dt);updateTrail();updateDmg(dt);updateAmbient(dt,t);updateCamera(dt);
 mapT+=dt;if(mapT>.18&&G.state==='play'){mapT=0;drawMap($('minimap').getContext('2d'),264,false);}
 renderer.render(scene,camera);}

/* ---------------- menu wiring ---------------- */
const SIGILS={
 sera:'<svg class="sigil" viewBox="0 0 80 80"><path d="M52 6 L64 18 L34 48 L22 36 Z" fill="#d7e6f2"/><path d="M18 40 L30 52 L24 58 L12 46 Z" fill="#d8a441"/><circle cx="58" cy="58" r="13" fill="none" stroke="#14635f" stroke-width="6"/><path d="M58 48 L62 58 L58 68 L54 58 Z" fill="#ffb03a"/></svg>',
 rowan:'<svg class="sigil" viewBox="0 0 80 80"><path d="M14 66 Q40 6 66 66" fill="none" stroke="#9a7b4f" stroke-width="6"/><path d="M14 66 L66 66" stroke="#e8dcc0" stroke-width="2.5"/><path d="M40 20 L40 62 M33 52 L40 64 L47 52" stroke="#d7e6f2" stroke-width="4" fill="none"/><path d="M40 20 L32 12 M40 20 L48 12" stroke="#7fb356" stroke-width="4"/></svg>',
 lyra:'<svg class="sigil" viewBox="0 0 80 80"><rect x="37" y="26" width="6" height="48" rx="3" fill="#4a3260"/><circle cx="40" cy="18" r="13" fill="#7ab8ff"/><circle cx="35" cy="13" r="4.5" fill="#dff1ff"/><path d="M14 30 L18 38 L26 38 L20 43 L22 51 L14 46 L7 51 L9 43 L3 38 L11 38 Z" fill="#ffd97a"/><path d="M64 44 L67 50 L73 50 L68.5 54 L70 60 L64 56.5 L58 60 L59.5 54 L55 50 L61 50 Z" fill="#9fd8ff"/></svg>'};
function buildHeroCards(){$('heroRow').innerHTML=HEROES.map((h,i)=>
 '<div class="heroCard panel'+(h===heroDef?' on':'')+'" data-i="'+i+'">'+SIGILS[h.id]+
 '<h3>'+h.name+'</h3><div style="color:#d8b36a;letter-spacing:.14em;font-size:12px">'+h.title.toUpperCase()+'</div>'+
 '<p>'+h.desc+'</p>'+
 '<div class="stat"><span>Health</span><b>'+h.hp+'</b></div>'+
 '<div class="stat"><span>Damage</span><b>'+Math.round(h.dmg*100)+'%</b></div>'+
 '<div class="stat"><span>Speed</span><b>'+Math.round(h.spd*100)+'%</b></div>'+
 '<div class="stat"><span>Skill power</span><b>'+Math.round(h.skill*100)+'%</b></div></div>').join('');
 document.querySelectorAll('.heroCard').forEach(c=>c.onclick=()=>{
  heroDef=HEROES[+c.dataset.i];AU.init();AU.sfx('ui');buildHeroCards();
  spawnPlayer();player.pos.set(0,0,12);});}
document.querySelectorAll('#diffRow button').forEach(b=>b.onclick=()=>{
 difficulty=b.dataset.d;document.querySelectorAll('#diffRow button').forEach(x=>x.classList.toggle('on',x===b));
 AU.init();AU.sfx('ui');});
function chooseMode(m){mode=m;AU.init();AU.sfx('ui');
 $('menuScreen').classList.add('hidden');$('heroScreen').classList.remove('hidden');buildHeroCards();}
$('btnStory').onclick=()=>chooseMode('story');
$('btnArena').onclick=()=>chooseMode('arena');
$('btnBoss').onclick=()=>chooseMode('boss');
$('btnHow').onclick=()=>{AU.init();showHow();};
$('btnBoard').onclick=()=>{AU.init();showBoard();};
$('btnSettings').onclick=()=>{AU.init();showSettings(false);};
$('btnBegin').onclick=()=>startGame();
$('btnHeroBack').onclick=()=>{$('heroScreen').classList.add('hidden');$('menuScreen').classList.remove('hidden');};

/* ---------------- boot (progressive) ---------------- */
async function boot(){
 const steps=[['RAISING THE MOUNTAINS…',()=>buildWorld()],
  ['LIGHTING THE LANTERNS…',()=>{buildAmbient();buildTrail();}],
  ['SUMMONING HEROES…',()=>{spawnPlayer();spawnNPCs();}],
  ['SHARPENING BLADES…',()=>{resize();sun.castShadow=SET.quality!=='low';}]];
 for(let i=0;i<steps.length;i++){$('loadTxt').textContent=steps[i][0];
  $('loadBar').style.width=((i)/steps.length*100)+'%';
  await new Promise(r=>setTimeout(r,30));steps[i][1]();}
 $('loadBar').style.width='100%';$('loadTxt').textContent='THE VALE AWAITS';
 await new Promise(r=>setTimeout(r,350));
 $('loading').classList.add('hidden');$('menuScreen').classList.remove('hidden');
 G.state='menu';PortalSDK.gameReady();loop();}
boot();
/* test hooks (used by automated QA) */
window.__game={G,DIFF,HEROES,audio:AU,portalPause,portalResume,get player(){return player},get enemies(){return enemies},
 get state(){return G.state},start(m,d,h){mode=m||'story';difficulty=d||'normal';
  heroDef=HEROES[h||0];startGame();},
 teleport(x,z){player.pos.set(x,0,z);player.c.root.position.set(x,groundH(x,z),z);cam.snap=true;},attack:playerAttack,skill:playerSkill,
 dodge:playerDodge,jump,interact,talk:interact,
 setQuest,spawnBoss,damageEnemy,hurtPlayer,
 camYaw(y){cam.yaw=y;},camSet(y,p,d){cam.yaw=y;cam.pitch=p;cam.dist=d;cam.snap=true;},keys,
 killAll(){enemies.slice().forEach(e=>{if(!e.dead)damageEnemy(e,99999,true);});},
 fps:()=>$('fps').textContent,renderer,scene,ZONES,get chests(){return chests},
 get discovered(){return[...discoveredZones]},
 rollFrame(p){G.freeze=true;G.paused=true;player.c.anim.dodgeT=p*ROLL_DUR;
  animateHumanoid(player.c,0,0,true);},
 unfreeze(){G.freeze=false;G.paused=false;player.c.anim.dodgeT=-1;
  player.c.rollPivot.rotation.x=0;animateHumanoid(player.c,0,0,true);},info:()=>({calls:renderer.info.render.calls,tris:renderer.info.render.triangles,geoms:renderer.info.memory.geometries,tex:renderer.info.memory.textures,objects:(()=>{let n=0;scene.traverse(()=>n++);return n})()})};
