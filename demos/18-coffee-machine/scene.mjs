// @ts-check
import * as T from 'three';
import {GLTFLoader} from './loaders/GLTFLoader.js';
import {RoomEnvironment} from './environments/RoomEnvironment.js';
import {OrbitControls} from './controls/OrbitControls.js';
import {sizes,blocker,flow,milkCapacity,milkDose,milkTypes,doses,volume} from './machine.mjs';
import {dial as createDial} from './volume.mjs';
import {t,language} from './i18n.mjs';
const pi=Math.PI;
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
/** @param {HTMLCanvasElement} canvas @param {import('./machine.mjs').State} state
 * @param {(id:string)=>void} act @param {(message:string,warn?:boolean)=>void} flash */
export async function createScene(canvas,state,act,flash){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03;
  const world=new T.Scene(),camera=new T.PerspectiveCamera(30,1,.1,80);
  const env=new RoomEnvironment(),pm=new T.PMREMGenerator(renderer);
  world.environment=pm.fromScene(env,.04).texture;world.environmentIntensity=.76;
  pm.dispose();env.dispose();
  const lamp=new T.DirectionalLight(0xfff2db,2.25);lamp.position.set(-4,8,6);lamp.castShadow=true;
  lamp.shadow.mapSize.set(1024,1024);Object.assign(lamp.shadow.camera,{near:.2,far:25,left:-5,right:5,top:6,bottom:-5});
  lamp.shadow.normalBias=.012;lamp.shadow.bias=-.0004;world.add(lamp);
  const edge=new T.DirectionalLight(0xffedcf,1.6);edge.position.set(5,6,-3);world.add(edge);
  const fill=new T.HemisphereLight(0xfff8ef,0xffd1ab,.64);world.add(fill);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.enableDamping=true;controls.dampingFactor=.1;
  controls.maxPolarAngle=pi*.51;controls.minPolarAngle=.42;
  controls.target.set(1,2.25,0);
  let distance=12,dirty=true;
  controls.addEventListener('change',()=>{dirty=true});
  function home(){
    dirty=true;
    camera.position.copy(controls.target).add(new T.Vector3(.29,.41,1).normalize().multiplyScalar(distance));
    controls.update()
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);
    distance=Math.max(13.6,14.5/camera.aspect);controls.minDistance=6.6;controls.maxDistance=distance*1.6;
    home()
  }
  new ResizeObserver(resize).observe(canvas);resize();
  const mat=(color,met=.05,rough=.42)=>new T.MeshStandardMaterial({color,metalness:met,roughness:rough});
  const enamel=mat(0x165549,.22,.26),dark=mat(0x112a28,.35,.3),ink=mat(0x192221,.34,.33);
  const chrome=mat(0xd3d9d4,.93,.2),gold=mat(0xe9b96e,.8,.23),brass=mat(0xbe8845,.84,.34);
  const ivory=mat(0xfff4dd,.03,.22),cream=mat(0xffe9ba,.14,.35),steel=mat(0x677671,.76,.34);
  const group=(parent,x=0,y=0,z=0)=>{const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g};
  const mesh=(parent,geo,material,x=0,y=0,z=0)=>{
    const m=new T.Mesh(geo,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m
  };
  const cyl=(parent,m,r,h,x,y,z,top=r)=>mesh(parent,new T.CylinderGeometry(top,r,h,64),m,x,y,z);
  function disc(parent,m,r,h,x,y,z){const d=cyl(parent,m,r,h,x,y,z);d.rotation.x=pi/2;return d}
  function ring(parent,m,r,t,x,y,z){return mesh(parent,new T.TorusGeometry(r,t,12,64),m,x,y,z)}
  const box=(p,m,w,h,d,x,y,z)=>mesh(p,new T.BoxGeometry(w,h,d),m,x,y,z);
  function pipe(p,m,points,r){
    const curve=new T.CatmullRomCurve3(points.map(a=>new T.Vector3(...a)));
    return mesh(p,new T.TubeGeometry(curve,48,r,12,false),m)
  }
  function texture(width,height,paint){
    const el=document.createElement('canvas');el.width=width;el.height=height;
    const ctx=el.getContext('2d');if(ctx)paint(ctx);
    const tex=new T.CanvasTexture(el);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex
  }
  const labels=[];
  function label(p,key,x,y,z,w,h,color='#ffe6ac',serif=false){
    const tex=texture(768,160,()=>{});
    labels.push(()=>{
      const c=tex.image.getContext('2d');
      c.clearRect(0,0,768,160);
      c.direction=language==='he'&&!serif?'rtl':'ltr';
      c.fillStyle=color;c.font=serif?'italic bold 122px Georgia':'bold 111px "Segoe UI", Arial';
      c.textAlign='center';c.textBaseline='middle';
      c.fillText(serif?key:t(key).toUpperCase(),384,80,745);
      tex.needsUpdate=true;
    });
    const l=mesh(p,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false}),x,y,z);
    l.castShadow=false;return l
  }
  const ground=mesh(world,new T.PlaneGeometry(100,100),new T.ShadowMaterial({opacity:.16}));
  ground.rotation.x=-pi/2;ground.castShadow=false;
  const shade=texture(256,256,c=>{
    const g=c.createRadialGradient(128,128,5,128,128,128);
    g.addColorStop(0,'#301d0fb5');g.addColorStop(.45,'#4327157a');g.addColorStop(1,'#573a1d00');
    c.fillStyle=g;c.fillRect(0,0,256,256)
  });
  function shadow(w,h,x,y,z){
    const pad=mesh(world,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false}),x,y,z);
    pad.rotation.x=-pi/2;pad.castShadow=false;return pad
  }
  shadow(7.4,5.9,0,.009,.12);
  const body=(await new GLTFLoader().loadAsync('./crema.glb')).scene;world.add(body);
  body.traverse(o=>{
    if(!o.isMesh)return;
    o.material=({lid:ink,trim:gold,tray:chrome,panel:steel})[o.name]||enamel;
    o.castShadow=true;o.receiveShadow=true
  });
  for(const x of [-1.5,1.5])for(const z of [-1.1,1.1])cyl(world,ink,.19,.12,x,.06,z);
  // Recessed back panel, drip tray and side vents.
  for(let i=-17;i<=17;i++)box(world,dark,.037,2.2,.046,i*.086,1.73,.35);
  for(let i=-16;i<=16;i++)box(world,ink,.039,.008,1.32,i*.101,.59,.925);
  for(const sign of [-1,1]){
    for(let i=0;i<7;i++)box(world,dark,.012,.037,.76,sign*1.846,2.02+i*.085,-.48);
    box(world,brass,.014,.025,2.1,sign*1.94,3.215,0)
  }
  label(world,'Crema',0,.32,1.47,1.23,.27,'#ffe6ae',true);
  // Pressure dial, printed on an actual circular face.
  const dial=texture(512,512,c=>{
    c.translate(256,256);c.fillStyle='#fff2cd';c.fillRect(-256,-256,512,512);
    for(let i=0;i<=40;i++){
      c.save();c.rotate(-2.19+i*4.38/40);c.fillStyle=i>=33?'#b44c26':'#263a30';c.fillRect(-3,-222,6,i%5===0?36:18);
      if(i%5===0){c.translate(0,-151);c.rotate(2.19-i*4.38/40);c.textAlign='center';c.font='bold 38px Georgia';c.fillText(String(i/2.5),0,12)}
      c.restore()
    }
    c.fillStyle='#38413a';c.textAlign='center';c.font='32px Georgia';c.fillText('BAR',0,87);
    c.font='italic bold 46px Georgia';c.fillText('Crema',0,-54)
  });
  disc(world,ink,.47,.10,0,3.61,1.47);
  ring(world,gold,.417,.047,0,3.61,1.539);
  const dialFace=mesh(world,new T.CircleGeometry(.386,80),new T.MeshBasicMaterial({map:dial,toneMapped:false}),0,3.61,1.548);dialFace.castShadow=false;
  const needle=group(world,0,3.61,1.564);
  box(needle,mat(0xb73214),.018,.36,.012,0,.118,0);
  disc(needle,brass,.05,.028,0,0,.015);
  // Ridged knobs and the two brass push switches.
  const clickables=[],hotspots={};
  function target(g,id){
    g.userData.action=id;clickables.push(g);hotspots[id]=g;return g
  }
  const knobs=[];
  const dials={size:createDial(sizes),strength:createDial(doses.map((_,i)=>i+1))};
  const maxDrink=sizes[sizes.length-1]+milkDose;
  // A stationary numeric window in the face of the rotating volume knob.
  const readout=texture(384,160,()=>{});
  let displayedMl=0;
  function showMl(ml){
    if(ml===displayedMl)return;
    displayedMl=ml;
    const c=readout.image.getContext('2d');
    c.clearRect(0,0,384,160);
    c.fillStyle='#ffe6ac';c.font='bold 149px "Segoe UI", Arial';
    c.textAlign='center';c.textBaseline='middle';c.fillText(String(ml),192,80);
    readout.needsUpdate=true;
  }
  for(const side of [-1,1]){
    const x=side*1.29,base=target(group(world,x,3.60,1.435),side<0?'strength':'size');
    disc(base,dark,.362,.086,0,0,.025);ring(base,brass,.335,.021,0,0,.082);
    const k=group(base);knobs.push(k);
    disc(k,gold,.294,.209,0,0,.147);
    for(let i=0;i<36;i++){
      const a=i*pi/18;const facet=box(k,brass,.018,.016,.158,Math.sin(a)*.293,Math.cos(a)*.293,.145);facet.rotation.z=-a
    }
    disc(k,dark,.263,.031,0,0,.257);ring(k,gold,.271,.01,0,0,.274);
    const pointerLength=side>0 ? .092 : .147;
    box(k,cream,.033,pointerLength,.013,0,.254-pointerLength/2,.279);
    const {angles}=side<0?dials.strength:dials.size;
    function tickAt(a,major){
      const tick=box(base,cream,major ? .031 : .014,major ? .092 : .038,.006,Math.sin(a)*.427,Math.cos(a)*.427,0);
      tick.rotation.z=-a;
    }
    for(const [i,a] of angles.entries()){
      tickAt(a,true);
      if(i===0)continue;
      const span=a-angles[i-1],steps=Math.max(1,Math.round(span/.267));
      for(let j=1;j<steps;j++)tickAt(a-span*j/steps,false);
    }
    if(side>0){
      const face=mesh(base,new T.PlaneGeometry(.426,.178),new T.MeshBasicMaterial({
        map:readout,transparent:true,depthWrite:false,toneMapped:false
      }),0,-.02,.277);
      face.castShadow=false;
    }
    label(base,side<0?'strength':'size',0,-.456,0,.98,.186)
  }
  const push=[],leds=[];
  for(const side of [-1,1]){
    const button=target(group(world,.685*side,3.57,1.43),side<0?'power':'brew');
    disc(button,ink,.155,.066,0,0,.037);ring(button,gold,.14,.019,0,0,.079);
    const cap=disc(button,gold,.12,.104,0,0,.115);push.push(cap);
    const lampMat=mat(0x63482c);
    const l=disc(button,lampMat,.051,.022,0,.248,.012);leds.push(l);
    const glyph=texture(160,160,c=>{
      c.lineWidth=12;c.strokeStyle='#25352b';c.lineCap='round';c.beginPath();
      if(side<0){c.arc(80,85,42,-1.01,4.15);c.moveTo(80,26);c.lineTo(80,73)}
      else{c.moveTo(33,57);c.lineTo(110,57);c.bezierCurveTo(110,134,33,134,33,57);c.moveTo(112,63);c.bezierCurveTo(148,54,143,99,108,94);c.moveTo(39,124);c.lineTo(114,124)}
      c.stroke()
    });
    const marker=mesh(button,new T.PlaneGeometry(.214,.214),new T.MeshBasicMaterial({map:glyph,transparent:true,depthWrite:false}),0,0,.17);
    marker.castShadow=false;cap.userData.marker=marker
  }
  // Espresso group, two outlets, wand and top-mounted supplies.
  for(const [r,y,h,m] of [[.64,2.91,.12,ink],[.585,2.803,.15,chrome],[.55,2.703,.075,gold],[.48,2.61,.14,chrome],[.388,2.51,.086,ink]])cyl(world,m,r,h,0,y,.98);
  for(const side of [-1,1])cyl(world,chrome,.069,.19,side*.126,2.39,1.03);
  pipe(world,chrome,[[1.4,2.94,.78],[1.4,2.56,.78],[1.49,2.30,1.04],[1.52,1.62,1.12]],.048);
  cyl(world,dark,.091,.32,1.52,1.76,1.12);cyl(world,chrome,.062,.23,1.52,1.49,1.12);
  const glass=new T.MeshPhysicalMaterial({color:0xe2f4ee,metalness:.1,roughness:.15,transparent:true,opacity:.19,depthWrite:false,side:T.DoubleSide});
  // Side cooler. Each bottle and its selector share a hit target.
  const cooler=group(world,3.02,0,0);
  shadow(3.8,3.6,3.02,.01,.1);
  box(cooler,enamel,2.04,2.3,1.24,0,1.36,-.27);
  box(cooler,dark,2.09,.13,2.31,0,.12,0);
  box(cooler,gold,2.09,.035,2.31,0,.2,0);
  box(cooler,enamel,2.09,.35,2.31,0,.39,0);
  box(cooler,enamel,2.09,.38,2.31,0,2.48,0);
  box(cooler,gold,2.1,.034,2.31,0,2.69,0);
  box(cooler,dark,2.06,.09,2.25,0,2.75,0);
  label(cooler,'milk',0,2.49,1.162,1.52,.35);
  const tanks=milkTypes.slice(1).map((key,i)=>{
    const x=(i-1)*.66;
    const bottle=target(group(world,3.02+x,.565,.755),'milk_'+key);
    cyl(bottle,chrome,.31,.095,0,.05,0);
    cyl(bottle,glass,.3,1.54,0,.85,0);
    cyl(bottle,brass,.31,.11,0,1.64,0);
    const tint=[0xfff7e8,0xe5ba7c,0xf6dfae][i];
    const liquid=cyl(bottle,mat(tint,.03,.39),.276,1,0,.85,0);
    for(let n=1;n<=3;n++)box(bottle,brass,.116,.019,.018,0,.1+.47*n,.302);
    disc(bottle,gold,.19,.067,0,-.18,.427);
    const light=disc(bottle,mat(0x263e33),.157,.04,0,-.18,.47);
    label(bottle,key+'Mark',0,-.18,.494,.92,.275,'#fff5dc');
    return {key,liquid,light};
  });
  const hopper=target(group(world,.73,4.31,-.18),'beans');
  cyl(hopper,brass,.571,.097,0,.027,0);
  cyl(hopper,glass,.54,.625,0,.37,0,.655);
  cyl(hopper,dark,.685,.088,0,.714,0);cyl(hopper,gold,.686,.027,0,.67,0);
  cyl(hopper,brass,.125,.085,0,.796,0);
  const coffee=new T.InstancedMesh(new T.SphereGeometry(1,9,7),mat(0x63351f,.01,.55),208);
  const tmp=new T.Object3D();
  for(let i=0;i<208;i++){
    const a=i*2.4,y=.103+Math.floor(i/26)*.073,r=Math.sqrt((i%26+.5)/26)*(.465+.185*y);
    tmp.position.set(Math.cos(a)*r,y,Math.sin(a)*r);tmp.rotation.set(a,a*.74,a*.56);tmp.scale.set(.113,.064,.081);tmp.updateMatrix();
    coffee.setMatrixAt(i,tmp.matrix);coffee.setColorAt(i,new T.Color().setScalar(.55+(i%6)*.14))
  }
  hopper.add(coffee);
  const tank=target(group(world,-.785,4.31,-.2),'water');
  cyl(tank,brass,.56,.07,0,.023,0);cyl(tank,glass,.508,.579,0,.329,0);
  const aqua=mat(0x389aaf,.20,.12);aqua.transparent=true;aqua.opacity=.78;
  const water=cyl(tank,aqua,.49,1,0,.28,0);
  cyl(tank,enamel,.554,.081,0,.65,0);cyl(tank,gold,.556,.024,0,.607,0);
  for(let i=0;i<5;i++)box(tank,cream,.13,.018,.02,0,.14+.09*i,.506);
  // A lathed porcelain cup with a hollow interior, lip and handle.
  const cup=target(group(world,0,.599,1.075),'cup');
  const profile=[[0,.009],[.34,.009],[.37,.019],[.38,.072],[.398,.102],[.44,.144],[.504,.244],[.552,.373],[.599,.573],[.63,.8],[.638,.973],[.625,.995],[.595,.997],[.583,.979],[.569,.798],[.53,.57],[.48,.38],[.419,.276],[.31,.18],[0,.18]];
  // Put the UV seam at the back. Map the outer wall by actual height so
  // the ink follows the porcelain, including its taper, highlights and shadows.
  const porcelain=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),112,-pi);
  const uv=porcelain.getAttribute('uv');
  for(let i=0;i<uv.count;i++){
    const j=i%profile.length;
    uv.setY(i,j<=11?profile[j][1]:1);
  }
  const decal=texture(2048,512,c=>{
    c.fillStyle='white';c.fillRect(0,0,2048,512);
    c.fillStyle='#185448';c.font='italic bold 116px Georgia, serif';
    c.textAlign='center';c.textBaseline='middle';c.fillText('Crema',1024,215,421);
  });
  const glaze=ivory.clone();glaze.map=decal;
  mesh(cup,porcelain,glaze);
  ring(cup,gold,.632,.013,0,.956,0).rotation.x=pi/2;
  pipe(cup,ivory,[[.575,.8,0],[.84,.842,0],[.961,.72,0],[.927,.5,0],[.771,.344,0],[.511,.28,0]],.078);
  const pad=shadow(1.38,1.23,0,.599,1.075);
  const crema=texture(256,256,c=>{
    const gradient=c.createRadialGradient(122,120,25,128,128,128);
    gradient.addColorStop(0,'#49200e');gradient.addColorStop(.72,'#783711');gradient.addColorStop(1,'#cc7829');
    c.fillStyle=gradient;c.fillRect(0,0,256,256);
    for(let i=0;i<650;i++){
      const a=i*2.4,r=121-(i%32)*1.6;c.fillStyle=i%2?'#ffc36e':'#f9ab50';
      c.beginPath();c.arc(128+Math.cos(a)*r,128+Math.sin(a)*r,i%4*.63,0,2*pi);c.fill()
    }
  });
  const surface=mesh(cup,new T.CircleGeometry(1,72),new T.MeshStandardMaterial({map:crema,roughness:.29}));
  surface.rotation.x=-pi/2;
  const streams=[-1,1].map(side=>cyl(world,mat(0x944214,.16,.25),.027,1,side*.126,1.9,1.03));
  const milkStream=cyl(world,ivory,.049,1,0,1.9,1.15);
  cyl(world,chrome,.073,.16,0,2.39,1.15);
  const foamTex=texture(256,256,c=>{
    const foamColor=c.createRadialGradient(128,128,32,128,128,128);
    foamColor.addColorStop(0,'#fff0d2');foamColor.addColorStop(.6,'#e4bb84');foamColor.addColorStop(1,'#ab612f');
    c.fillStyle=foamColor;c.fillRect(0,0,256,256);
    for(let i=0;i<750;i++){
      const a=i*2.4,r=124-((i%48)/48)**2*120;
      c.fillStyle=i%3?'#fff9e7':'#e8cca1';
      c.beginPath();c.arc(128+r*Math.cos(a),128+r*Math.sin(a),.45+.39*(i%6),0,pi*2);c.fill();
    }
  });
  const foam=mesh(cup,new T.CircleGeometry(1,72),new T.MeshStandardMaterial({map:foamTex,roughness:.62}));
  foam.rotation.x=-pi/2;
  const steam=Array.from({length:4},(_,i)=>pipe(cup,new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.2,depthWrite:false}),
    Array.from({length:9},(_,j)=>[.04*Math.sin(i+j*.97),j*.069,0]),.014));
  const workLight=new T.PointLight(0xffd894,0,3);workLight.position.set(0,2.15,1.52);world.add(workLight);
  const ray=new T.Raycaster(),pt=new T.Vector2(),tooltip=document.getElementById('tooltip');
  function translate(){
    for(const draw of labels)draw();
    if(tooltip)tooltip.hidden=true;
    dirty=true;
  }
  let drag=null,press='',pressedAt=0,focus=null;
  const mark=mesh(world,new T.RingGeometry(.97,1,64),new T.MeshBasicMaterial({color:0xfec567,transparent:true,opacity:.85,side:T.DoubleSide,depthTest:false}));
  mark.renderOrder=9;mark.castShadow=false;mark.visible=false;
  function highlight(id){
    press=id.split('_')[0];pressedAt=performance.now();focus=hotspots[press]||hotspots[({fill:'water',add:'beans',place:'cup',remove:'cup',serve:'cup'})[press]];
    if(press==='milk'||press==='refill')focus=hotspots[id.replace('refill_','milk_')];
  }
  function hit(e){
    const r=canvas.getBoundingClientRect();pt.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);
    ray.setFromCamera(pt,camera);
    const hits=ray.intersectObjects([...clickables,body],true);
    for(const hit of hits){
      let node=hit.object;if(!node.visible)continue;
      while(node&&!node.userData.action){if(node===body)return;node=node.parent}
      if(node?.visible&&!(node===cup&&state.cup==='absent'))return node.userData.action
    }
  }
  function knob(id,value){
    if(value!==(id==='size'?state.ml:state.strength))act(id+'_'+value);
  }
  canvas.addEventListener('pointerdown',e=>{
    const id=hit(e);if(!id)return;
    e.stopImmediatePropagation();canvas.setPointerCapture(e.pointerId);
    drag={id,x:e.clientX,y:e.clientY,index:id==='size'?sizes.indexOf(state.ml):state.strength-1,moved:false};
    if(tooltip)tooltip.hidden=true
  },true);
  canvas.addEventListener('pointermove',e=>{
    if(drag){
      const delta=e.clientX-drag.x-(e.clientY-drag.y);
      if(Math.abs(delta)>6)drag.moved=true;
      if(drag.id==='strength'||drag.id==='size')knob(drag.id,dials[drag.id].at(drag.index+Math.round(delta/32)));
      return
    }
    if(e.buttons||!tooltip)return;
    const id=hit(e);canvas.style.cursor=id?['strength','size'].includes(id)?'ew-resize':'pointer':'grab';
    tooltip.hidden=!id;
    if(id){
      tooltip.textContent=t(({beans:'add_beans',water:'fill_water'})[id]||id)
        +(id.startsWith('milk_')?' · '+t('ml',state.tanks[id.slice(5)]):id==='size'?' · '+t('ml',state.ml)+' ↔':id==='strength'?' ↔':'');
      tooltip.style.left=clamp(e.offsetX+14,4,canvas.clientWidth-tooltip.offsetWidth-4)+'px';
      tooltip.style.top=Math.max(4,e.offsetY-44)+'px'
    }
  });
  canvas.onpointerleave=()=>{if(tooltip)tooltip.hidden=true};
  canvas.addEventListener('pointerup',e=>{
    if(!drag)return;
    const {id,moved,index}=drag;drag=null;e.stopImmediatePropagation();
    if(moved)return;
    if(id==='strength'||id==='size')knob(id,dials[id].next(index));
    else if(id.startsWith('milk_'))act(id==='milk_'+state.milk?'milk_none':id);
    else act(({power:state.on?'power_off':'power_on',brew:'brew',cup:state.cup==='full'?'serve':'remove_cup',beans:'add_beans',water:'fill_water'})[id])
  },true);
  canvas.onpointercancel=()=>{drag=null};
  let previous=0,cupIn=1,previousPhase='',previousCup='',animateUntil=0;
  const lerp=(a,b,k)=>a+(b-a)*k;
  function draw(s,t,now){
    if(now-previous<1000/40)return;
    controls.update();
    if(previousPhase!==s.phase||previousCup!==s.cup){
      previousPhase=s.phase;previousCup=s.cup;
      animateUntil=now+1600;
    }
    const age=(now-pressedAt)/1000;
    if(!dirty&&!s.duration&&s.cup!=='full'&&age>1.6&&now>animateUntil)return;
    dirty=false;
    const dt=Math.min(.1,(now-previous)/1000);previous=now;
    const k=1-Math.exp(-dt*9);
    knobs[0].rotation.z=lerp(knobs[0].rotation.z,dials.strength.rotation(s.strength),k);
    knobs[1].rotation.z=lerp(knobs[1].rotation.z,dials.size.rotation(s.ml),k);
    showMl(s.ml);
    const brewing=s.phase==='pouring',heating=s.phase==='heating',frothing=s.phase==='frothing';
    const bar=brewing?9+.32*Math.sin(now*.014):heating?t*1.4:s.on?1.4:0;
    needle.rotation.z=lerp(needle.rotation.z,2.19-4.38*bar/16,k);
    const powered=s.on?(heating?0xff8b12:0x3dd887):0x543e25;
    const go=brewing?0xff8b12:!blocker(s)?0x6aef92:0x543e25;
    for(let i=0;i<2;i++){
      const col=i?go:powered;leds[i].material.color.setHex(col);
      leds[i].material.emissive.setHex(col===0x543e25?0:col);
      const d=age<.35&&press===(i?'brew':'power')?Math.sin(age*pi/.35)*.055:0;
      push[i].position.z=.115-d;push[i].userData.marker.position.z=.17-d
    }
    workLight.intensity=lerp(workLight.intensity,s.on?1.7:0,k);
    water.scale.y=lerp(water.scale.y,Math.max(.001,.535*s.water/300),k);water.position.y=.063+water.scale.y*.5;
    coffee.count=Math.round(s.beans*208/50);
    cupIn=lerp(cupIn,s.cup==='absent'?0:1,k*.62);
    // Fit a smaller demitasse to a short order. Keep a little room above the drink.
    const capacity=volume(s)+20;
    const cupSize=Math.cbrt(capacity/(maxDrink+20));
    cup.visible=cupIn>.02;cup.position.z=1.075+(1-cupIn)*1.24;
    cup.scale.setScalar(cupSize*Math.min(1,cupIn*1.55));
    pad.scale.setScalar(cupSize);
    pad.material.opacity=cupIn;
    const progress=brewing?clamp((t-.16)/.78):frothing||s.cup==='full'?1:0;
    const milkProgress=frothing?clamp((t-.16)/.78):s.cup==='full'&&s.milk!=='none'?1:0;
    for(const {key,liquid,light} of tanks){
      const chosen=s.milk===key;
      const left=s.tanks[key]+(chosen&&frothing?milkDose*(1-milkProgress):0);
      liquid.scale.y=lerp(liquid.scale.y,Math.max(.001,1.41*left/milkCapacity),k);
      liquid.visible=liquid.scale.y>.005;
      liquid.position.y=.1+liquid.scale.y/2;
      light.material.emissive.setHex(chosen?0x0a8e47:0);
    }
    const fillFraction=(progress*s.ml+milkProgress*milkDose)/capacity;
    const level=.18+.79*Math.pow(fillFraction,.68);
    surface.visible=progress>0;surface.position.y=level;
    surface.scale.setScalar(.36+Math.sqrt(level-.18)*.27);
    foam.visible=milkProgress>0;foam.position.y=level+.006;
    foam.scale.setScalar(surface.scale.x*.79*Math.sqrt(milkProgress));
    for(const m of [...streams,milkStream]){
      m.visible=(m===milkStream?frothing:brewing)&&t>flow.start&&t<flow.end;
      const len=(2.32-cup.position.y-cup.scale.y*level)*clamp((t-flow.start)/.07);
      m.position.y=2.32-len/2;m.scale.y=Math.max(len,.001);
      m.scale.x=m.scale.z=.85+.14*Math.sin(now*.034)
    }
    steam.forEach((v,i)=>{
      const p=(now/2350+i*.25)%1;
      v.visible=progress>.22;
      v.position.set((i-1.5)*.123+Math.sin(p*5+i)*.036,level+p*.53,.04);
      v.material.opacity=.32*Math.sin(p*pi)
    });
    mark.visible=!!focus&&age<1.02;
    if(mark.visible){
      const r=focus===hopper||focus===tank ? .65 : focus===cup ? .72 : press==='power'||press==='brew' ? .22 : .41;
      mark.position.copy(focus.position);if(focus===cup||focus===tank||focus===hopper)mark.position.y+=.4;
      if(press==='milk'||press==='refill')mark.position.y+=.8;
      mark.scale.setScalar(r*(1+age*.25));mark.quaternion.copy(camera.quaternion);mark.material.opacity=1-age
    }
    renderer.render(world,camera)
  }
  return {draw,highlight,home,translate}
}
