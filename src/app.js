import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import {segments,gastric22,gastricRegion} from './anatomy.js';
import {lang,t,setLanguage} from './i18n.js';
import {descendants,entryWarning,recordProgress,startAttempt,targets} from './learning.mjs';
import {initialPosition,moveAlongRoute,selectBranch,wrapRoll} from './navigation.mjs';
import {buildLumenMesh} from './lumen-mesh.mjs';
import {canApplyPhonePose,deviceRotation,relativePhonePose} from './phone-orientation.mjs';
import {bindPhoneDrag} from './phone-drag.mjs';
import {LARYNX_OFFSET,blendRegion,breathingOffsetX,extractSurface,landmarks,mergeRegion,regionBounds,regionField,regionWeights,sampleField,worldPoint} from './laryngopharynx.mjs';
import {breathingOpening} from './breathing.mjs';
import {addMucosalTexture,buildMucosaCoordinates} from './mucosa.mjs';
import {ScopeOverview} from './scope-overview.mjs';

const $=id=>document.getElementById(id), isPhone=new URLSearchParams(location.search).has('phone');
setLanguage(lang);
const airway=descendants(segments,'larynx'),digestive=descendants(segments,'hypopharynx');
const digestiveWallLabels={esophagus:'esophagealWall',stomach:'gastricWall',duodenum:'duodenalWall'};
const digestiveWallProbes=[[.42,-.30],[-.42,-.30],[.25,.48]];
const gastricRetroflexCodes=new Set(['A5','L5','P5']);
const state={...initialPosition(),bendX:0,bendY:0,roll:0,observedA:new Set(),guide:true,mode:'explore',attempt:startAttempt(targets[0])};
const keyStep=0.8, dragScale=0.045, scrollScale=0.024, holdSpeed=16;
const phoneDragLifetime=450, maxPhoneDragAmount=64, maxPhoneDragBatch=8;
const steeringInputs={steerX:'bendX',steerY:'bendY',axisRoll:'roll'};
const steeringKeys={arrowleft:['bendX',-3],arrowright:['bendX',3],
  arrowup:['bendY',3],arrowdown:['bendY',-3],q:['roll',-4],e:['roll',4]};
let pcView;
let relay=null,lastFrame=performance.now(),fpsSmooth=60,advanceHeld=0,dragY=null;
let phoneDragEpoch=1;
const breathingStart=performance.now();

class ScopeView{
  constructor(canvas){
    this.canvas=canvas;this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0x150506);this.scene.fog=new THREE.FogExp2(0x26080a,.018);
    this.openingLabels=canvas.parentElement.querySelector('.scope-labels');
    this.raycaster=new THREE.Raycaster();
    this.rayHits=[];
    this.projectedAnchor=new THREE.Vector3();
    this.anchorDirection=new THREE.Vector3();
    this.lookTarget=new THREE.Vector3();
    this.wallProbe=new THREE.Vector2();
    this.openingAnchors=new Map();
    this.lastLabelCheck=0;
    this.reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
    this.camera=new THREE.PerspectiveCamera(96,1,.12,75);this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.aimCamera=this.camera.clone();
    const wet=new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.43,metalness:0,clearcoat:.40,clearcoatRoughness:.29,side:THREE.BackSide});
    addMucosalTexture(wet,{synthetic:true});
    this.curves={};this.lengths={};
    const paths=[];
    for(const [id,s] of Object.entries(segments)){
      const curve=new THREE.CatmullRomCurve3(s.points.map(v=>new THREE.Vector3(...v)),false,'catmullrom',.45);this.curves[id]=curve;
      this.lengths[id]=curve.getLength();
      const group=airway.has(id)?'airway':digestive.has(id)?'digestive':'shared';
      paths.push({id,points:curve.getSpacedPoints(Math.ceil(this.lengths[id])).map(point=>point.toArray()),radius:s.r,yScale:s.yScale,group});
    }
    // The hypopharynx and larynx come from a finer, continuous model.
    const bounds=regionBounds();
    const coarse=buildLumenMesh(paths,undefined,{bounds,blend:blendRegion});
    const fine=extractSurface(sampleField(regionField(coarse.sampleCoarse),bounds,.13));
    const {vertices,normals,indices}=mergeRegion(coarse,fine);
    this.foldOrigin=new THREE.Vector3(...worldPoint([0,0,0]));
    this.landmarkAnchors=Object.fromEntries(Object.entries(landmarks).map(([id,{points,surface}])=>[id,
      {anchors:points.map(point=>new THREE.Vector3(...worldPoint(point))),surfaceTolerance:surface?.85:0}]));
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(vertices,3));
    geometry.setAttribute('normal',new THREE.BufferAttribute(normals,3));
    const colors=new Float32Array(vertices.length);
    const breathingOffsets=new Float32Array(vertices.length);
    const textureWeights=new Float32Array(vertices.length/3);
    const mucosa=new THREE.Color(0xb44149), laryngealMucosa=new THREE.Color(0xc4615f);
    const vestibularMucosa=new THREE.Color(0xc0504f), fold=new THREE.Color(0xf3e4d8);
    const epiglotticMucosa=new THREE.Color(0xcf776c), epiglotticMargin=new THREE.Color(0xdf9e8f);
    const arytenoidMucosa=new THREE.Color(0xd07a73);
    const color=new THREE.Color();
    const [regionMin,regionMax]=[bounds.min,bounds.max];
    for(let i=0;i<textureWeights.length;i++){
      const offset=i*3;
      color.copy(mucosa);
      if([0,1,2].every(axis=>vertices[offset+axis]>regionMin[axis]&&vertices[offset+axis]<regionMax[axis])){
        const [x,y,z]=[0,1,2].map(axis=>vertices[offset+axis]-LARYNX_OFFSET[axis]);
        const w=regionWeights(x,y,z);
        textureWeights[i]=Math.exp(-((z/6)**4)-((y/4.4)**4)-((x/4.2)**4));
        color.lerp(laryngealMucosa,.8*w.larynx).lerp(arytenoidMucosa,.55*w.arytenoid)
          .lerp(vestibularMucosa,.5*w.falseFold).lerp(epiglotticMucosa,.75*w.epiglottis)
          .lerp(epiglotticMargin,.6*w.freeMargin).lerp(fold,.92*w.vocalFold)
          .multiplyScalar(1-.8*w.cavity);
        breathingOffsets[offset]=breathingOffsetX(x,y,z);
      }
      color.toArray(colors,offset);
    }
    geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    geometry.setAttribute('larynxTextureWeight',new THREE.BufferAttribute(textureWeights,1));
    const {weights,radials}=buildMucosaCoordinates(vertices,paths);
    geometry.setAttribute('wallProfiles',new THREE.BufferAttribute(weights,4));
    geometry.setAttribute('wallRadials',new THREE.BufferAttribute(radials,4));
    geometry.morphAttributes.position=[new THREE.BufferAttribute(breathingOffsets,3)];
    geometry.morphTargetsRelative=true;
    geometry.setIndex(new THREE.BufferAttribute(indices,1));
    this.lumen=new THREE.Mesh(geometry,wet);
    this.scene.add(this.lumen);
    this.light=new THREE.PointLight(0xffe2c2,95,38,1.7);this.camera.add(this.light);this.scene.add(this.camera);
    this.scene.add(new THREE.HemisphereLight(0x502b34,0x080204,.25));this.resize();
    new ResizeObserver(()=>this.resize()).observe(canvas);
  }
  resize(){
    const r=this.canvas.getBoundingClientRect(),width=Math.max(1,r.width),height=Math.max(1,r.height);
    this.renderer.setSize(width,height,false);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
    for(const camera of [this.camera,this.aimCamera]){
      camera.aspect=width/height;
      camera.updateProjectionMatrix();
    }
    this.onResize?.();
  }

  positionCamera(camera,segment,u,{bendX,bendY,roll}){
    const curve=this.curves[segment],progress=THREE.MathUtils.clamp(u,0,1);
    camera.position.copy(curve.getPointAt(progress));
    this.lookTarget.copy(curve.getTangentAt(progress)).add(camera.position);
    camera.lookAt(this.lookTarget);
    // Apply shaft rotation to the local frame before bending in screen coordinates.
    camera.rotateZ(THREE.MathUtils.degToRad(roll));
    camera.rotateY(THREE.MathUtils.degToRad(-bendX*.45));
    camera.rotateX(THREE.MathUtils.degToRad(bendY*.45));
    camera.updateMatrixWorld();
  }

  render(s,elapsedMs){
    this.positionCamera(this.camera,s.segment,s.u,s);
    // Lower the light as the tip approaches the folds so nearby pink tissue
    // retains its color and the pale medial edges remain distinct.
    const foldDistance=this.camera.position.distanceTo(this.foldOrigin);
    const larynxExposure=.30+.70*THREE.MathUtils.smoothstep(foldDistance,4,10);
    this.light.intensity=95*Math.min(1,(segments[s.segment].r/4.8)**1.8)*larynxExposure;
    this.lumen.morphTargetInfluences[0]=this.reduceMotion.matches?.5:breathingOpening(elapsedMs);
    this.renderer.render(this.scene,this.camera);
    this.renderAnatomyMarkers(s);
    this.overview?.render(this.camera);
  }

  anchorsFor(parent,id){
    if(!this.openingAnchors.has(id)){
      const radius=segments[id].r;
      // The stomach chamber overlaps the early pyloric path.
      const distances=id==='pylorus'
        ? [segments[parent].r,segments[parent].r+radius]
        : [1.8,1.25,2.5,.95].map(scale=>scale*radius);
      const maxProgress=digestive.has(parent)?.88:.8;
      this.openingAnchors.set(id,distances.map(distance=>
        this.curves[id].getPointAt(Math.min(maxProgress,distance/this.lengths[id]))));
    }
    return this.openingAnchors.get(id);
  }

  projectOpenings(segment,u,steering){
    const {bendX,bendY,roll}=steering;
    const camera=this.aimCamera;
    const key=[segment,u,bendX,bendY,roll,camera.aspect].join('/');
    if(this.openingProjection?.key===key)return this.openingProjection.openings;
    this.positionCamera(camera,segment,u,steering);
    const openings=new Map();
    for(const id of segments[segment].next){
      const point=this.projectVisibleAnchor(this.anchorsFor(segment,id),camera);
      if(point)openings.set(id,point.clone());
    }
    this.openingProjection={key,openings};
    return openings;
  }

  chooseBranch(segment,u,steering){
    const openings=this.projectOpenings(segment,u,steering);
    return selectBranch(openings,this.aimCamera.aspect,this.aimCamera.fov,steering.mode==='training');
  }

  renderAnatomyMarkers(s){
    const {next,r}=segments[s.segment];
    const inDigestiveRoute=digestive.has(s.segment);
    const distanceToExit=(1-s.u)*this.lengths[s.segment];
    const showExits=(inDigestiveRoute||next.length>1)&&next.length>0&&distanceToExit<=15;
    this.openingLabels.hidden=!s.guide||(!inDigestiveRoute&&!showExits);
    if(this.openingLabels.hidden){
      this.labelPose=null;
      return;
    }
    const pose=[s.segment,s.u,s.bendX,s.bendY,s.roll,lang,this.camera.aspect].join('/');
    if(pose===this.labelPose)return;
    const now=performance.now();
    if(s.segment===this.labelSegment&&this.labelPose&&now-this.lastLabelCheck<50)return;
    this.labelPose=pose;
    this.lastLabelCheck=now;
    if(s.segment!==this.labelSegment){
      this.labelSegment=s.segment;
      this.openingLabels.replaceChildren();
      this.markers=next.filter(id=>id!=='hypopharynx').map(id=>({...this.createMarker(id),id}));
      this.landmarks=s.segment==='pharynx'?[
        ...Object.entries(this.landmarkAnchors).map(([id,anchors])=>({
          ...this.createMarker(id,'landmark'),id,...anchors})),
      ]:[];
      this.wallMarker=inDigestiveRoute&&s.segment!=='hypopharynx'?this.createMarker(s.segment,'current'):null;
    }
    const openings=showExits?this.projectOpenings(s.segment,s.u,s):null;
    let exitVisible=false;
    for(const entry of this.markers){
      const {id}=entry;
      const position=openings?.get(id);
      const title=id==='larynx'?t('laryngealOpening'):id==='esophagus'?t('esophagealOpening'):
        id==='duodenum'?t('duodenalEntrance'):label(id);
      this.placeMarker(entry,position,title);
      exitVisible ||= Boolean(position);
    }
    // Name the laryngopharyngeal landmarks once they are large enough to tell apart.
    const nearLarynx=this.camera.position.distanceTo(this.foldOrigin)<14;
    for(const entry of this.landmarks){
      const point=nearLarynx?this.projectVisibleAnchor(entry.anchors,this.camera,entry.surfaceTolerance):null;
      this.placeMarker(entry,point,t(entry.id));
    }
    if(this.wallMarker){
      const key=digestiveWallLabels[s.segment];
      this.placeMarker(this.wallMarker,exitVisible?null:this.visibleDigestiveWall(r),
        key?t(key):label(s.segment));
    }
    this.hideOverlappingLabels();
  }

  // On narrow views, keep the higher-priority label where two would overlap
  // each other, the status panels or the branch prompt.
  hideOverlappingLabels(){
    const taken=[...this.canvas.parentElement.querySelectorAll('.hud,.branch,.warning')]
      .filter(element=>!element.hidden).map(element=>element.getBoundingClientRect());
    const entries=[...this.markers,...(this.wallMarker?[this.wallMarker]:[]),...this.landmarks];
    for(const {marker,name} of entries){
      if(marker.hidden)continue;
      const box=name.getBoundingClientRect();
      if(taken.some(other=>box.left<other.right+3&&box.right>other.left-3&&
        box.top<other.bottom+3&&box.bottom>other.top-3)){
        marker.hidden=true;
        continue;
      }
      taken.push(box);
    }
  }

  createMarker(id,kind='opening'){
    const marker=document.createElement('div');
    marker.className='opening-label';
    marker.dataset.segment=id;
    marker.dataset.kind=kind;
    marker.hidden=true;
    const name=document.createElement('span');
    marker.append(name);
    this.openingLabels.append(marker);
    return {marker,name};
  }

  placeMarker({marker,name},position,title){
    marker.hidden=!position;
    if(!position)return;
    name.textContent=title;
    marker.style.left=`${(position.x+1)*50}%`;
    marker.style.top=`${(1-position.y)*50}%`;
    marker.classList.toggle('label-left',position.x>.24);
  }

  visibleDigestiveWall(radius){
    for(const [x,y] of digestiveWallProbes){
      this.raycaster.setFromCamera(this.wallProbe.set(x,y),this.camera);
      this.raycaster.near=this.camera.near;
      this.raycaster.far=radius*3;
      this.rayHits.length=0;
      this.raycaster.intersectObject(this.lumen,false,this.rayHits);
      if(this.rayHits.length)return this.wallProbe;
    }
    return null;
  }

  projectVisibleAnchor(anchors,camera,surfaceTolerance=0){
    for(const anchor of anchors){
      const point=this.projectedAnchor.copy(anchor).project(camera);
      if(Math.abs(point.x)>.82||Math.abs(point.y)>(surfaceTolerance?.94:.84)||Math.abs(point.z)>1)continue;
      const direction=this.anchorDirection.subVectors(anchor,camera.position);
      const distance=direction.length();
      this.raycaster.set(camera.position,direction.normalize());
      this.raycaster.near=camera.near;
      this.raycaster.far=distance-.08;
      this.rayHits.length=0;
      // From inside the lumen, the same wall rendered by the camera occludes the anchor.
      this.raycaster.intersectObject(this.lumen,false,this.rayHits);
      const hit=this.rayHits[0];
      if(surfaceTolerance?(hit&&distance-hit.distance<surfaceTolerance):!hit)return point;
    }
    return null;
  }
}

function label(id){return segments[id]?.label[lang]||id}
function move(amount){
  let previous=state.segment;
  const {spans,...position}=moveAlongRoute(state,amount,pcView.lengths,id=>segments[id].next,
    (segment,_,u)=>pcView.chooseBranch(segment,u,state));
  Object.assign(state,position);
  const airwayCount=state.observedA.size;
  for(const {segment,from,to} of spans){
    if(airway.has(segment))state.observedA.add(segment);
    if(state.mode==='training')state.attempt=recordProgress(state.attempt,previous,segment,Math.max(from,to));
    previous=segment;
  }
  if(state.observedA.size!==airwayCount)renderAirwayList();
  updateUI();
}
function updateUI(){
  const {segment,u}=state;
  state.branchTarget=segments[segment].next.length>1&&u>.72
    ? pcView.chooseBranch(segment,u,state) : null;
  updateAnatomyLabels('anatomyNames','location','branch');
  for(const [id,key] of Object.entries(steeringInputs)){
    const slider=$(id),value=String(Math.round(state[key]));
    if(slider.value!==value)slider.value=value;
  }
  $('depthValue').textContent=state.depth.toFixed(1);$('bendX').textContent=`${Math.round(state.bendX)}°`;$('bendY').textContent=`${Math.round(state.bendY)}°`;$('roll').textContent=`${Math.round(state.roll)}°`;
  $('modeLabel').textContent=t(state.mode);
  const warning=entryWarning(state.segment,state.mode,state.attempt.target,airway,digestive);
  $('warning').hidden=!warning;
  $('warning').textContent=warning?t(warning):'';
  $('trainingTask').hidden=state.mode!=='training';
  const result=`${t(state.attempt.reached?'targetReached':'targetPending')} · ${t('wrongEntries')} ${state.attempt.wrongEntries}`;
  if($('trainingResult').textContent!==result)$('trainingResult').textContent=result;
}
function updateAnatomyLabels(buttonId,locationId,branchId){
  $(buttonId).setAttribute('aria-pressed',String(state.guide));
  $(locationId).hidden=!state.guide;
  const locationText=state.guide?label(state.segment):'';
  if($(locationId).textContent!==locationText)$(locationId).textContent=locationText;

  const choices=segments[state.segment].next;
  const fork=choices.length>1&&state.u>.72;
  $(branchId).hidden=!fork;
  const branchText=fork&&state.guide&&state.branchTarget
    ? `${t('branchSelected')} ${label(state.branchTarget)}`
    : fork ? t('branch') : '';
  if($(branchId).textContent!==branchText)$(branchId).textContent=branchText;
}

function bindAnatomyToggle(buttonId,refresh){
  $(buttonId).onclick=()=>{
    state.guide=!state.guide;
    refresh();
  };
}
function populateLists(){
  $('gastricList').replaceChildren(...gastric22.map(code=>{
    const item=document.createElement('li');
    const name=`${code} — ${gastricRegion[code][lang]}`;
    item.textContent=gastricRetroflexCodes.has(code)?`${name} · ${t('retroflexUnavailable')}`:name;
    return item;
  }));
  $('trainingTarget').replaceChildren(...targets.map(id=>new Option(label(id),id)));
  $('trainingTarget').value=state.attempt.target;
  renderAirwayList();
}
function renderAirwayList(){if(!$('airwayList'))return;$('airwayList').innerHTML='';for(const id of state.observedA){const li=document.createElement('li');li.className='done';li.textContent=label(id);$('airwayList').append(li)}}
function takePcSteering(){
  if(!relay?.paired)return;
  relay.pcSteeringEpoch=++relay.steeringGeneration;
  status('connection','pcSteering');
}
function reset(){
  takePcSteering();
  Object.assign(state,initialPosition(),{bendX:0,bendY:0,roll:0,attempt:startAttempt(state.attempt.target)});
  state.observedA.clear();
  advanceHeld=0;
  dragY=null;
  phoneDragEpoch++;
  if(relay?.paired)notifyCalibrate();
  renderAirwayList();
  updateUI();
  notifyState(true);
}
function bindControls(){
  $('language').onclick=()=>setLanguage(lang==='en'?'ja':'en');window.addEventListener('languagechange',()=>{populateLists();updateUI()});$('reset').onclick=reset;
  for(const [id,key] of Object.entries(steeringInputs))$(id).oninput=e=>{
    takePcSteering();
    state[key]=+e.target.value;
    updateUI();
  };
  bindAnatomyToggle('anatomyNames',updateUI);
  $('learningMode').onchange=e=>{state.mode=e.target.value;if(state.mode==='training')reset();else updateUI()};
  $('trainingTarget').onchange=e=>{state.attempt=startAttempt(e.target.value);reset()};
  const hold=(el,dir)=>{el.onpointerdown=()=>advanceHeld=dir;for(const ev of ['pointerup','pointercancel','pointerleave'])el.addEventListener(ev,()=>advanceHeld=0)};hold($('advance'),1);hold($('withdraw'),-1);
  $('calibrate').onclick=()=>{
    takePcSteering();
    state.bendX=state.bendY=state.roll=0;
    notifyCalibrate();
    updateUI();
  };
  const canvas=$('scope');canvas.addEventListener('pointerdown',e=>{dragY=e.clientY;canvas.setPointerCapture(e.pointerId)});canvas.addEventListener('pointermove',e=>{if(dragY===null)return;move((dragY-e.clientY)*dragScale);dragY=e.clientY});canvas.addEventListener('lostpointercapture',()=>dragY=null);
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    const scale=e.deltaMode===1 ? 16 : e.deltaMode===2 ? canvas.clientHeight : 1;
    move(-e.deltaY*scale*scrollScale);
  },{passive:false});
  addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||
        $('help-dialog').open||$('pairDialog').open||
        event.target.matches?.('input,select,textarea')||event.target.isContentEditable)return;
    const key=event.key.toLowerCase();
    if(key==='w'||key==='s'){
      event.preventDefault();
      move(key==='w'?keyStep:-keyStep);
    }else if(Object.hasOwn(steeringKeys,key)){
      event.preventDefault();
      takePcSteering();
      const [axis,step]=steeringKeys[key],angle=state[axis]+step;
      state[axis]=axis==='roll'?wrapRoll(angle):THREE.MathUtils.clamp(angle,-60,60);
      updateUI();
    }
  });
}

function initScopeOverview(view){
  const toggle=$('toggleScopeOverview'),panel=$('scopeOverviewPanel');
  const canvas=$('scopeOverview'),resetView=$('resetScopeOverview');
  const layers=$('scopeContextLayers');
  try{
    const route=['oral','pharynx',...digestive].flatMap(id=>
      view.curves[id].getSpacedPoints(Math.ceil(view.lengths[id])));
    const overview=new ScopeOverview(THREE,canvas,resetView,view.lumen.geometry,route);
    view.overview=overview;
    for(const input of layers.querySelectorAll('input')){
      if(input.checked)overview.setContextLayer(input.value,true);
      input.addEventListener('change',()=>overview.setContextLayer(input.value,input.checked));
    }
    toggle.addEventListener('click',()=>{
      const visible=panel.hidden;
      panel.hidden=!visible;
      $('scopeViews').toggleAttribute('data-overview',visible);
      toggle.setAttribute('aria-pressed',String(visible));
      view.overview=visible?overview:null;
    });
  }catch{
    canvas.hidden=true;
    layers.hidden=true;
    resetView.disabled=toggle.disabled=true;
    $('scopeOverviewStatus').hidden=false;
  }
}

async function api(path,{token,timeout=2500,...options}={}){
  const headers={...options.headers};
  if(token)headers['X-Simulator-Token']=token;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeout);
  try{
    const response=await fetch(`/api/web/${path}`,{...options,headers,cache:'no-store',signal:controller.signal});
    if(!response.ok)throw Object.assign(new Error('Relay request failed'),{status:response.status});
    return await response.json();
  }finally{clearTimeout(timer)}
}

function poll(task,delay){
  async function tick(){
    if(await task()!==false)setTimeout(tick,delay);
  }
  tick();
}

function status(id,key){
  const element=$(id);
  element.dataset.i18n=key;
  if(element.textContent!==t(key))element.textContent=t(key);
}

function initPairing(){
  $('pair').onclick=async()=>{
    $('pairDialog').showModal();
    if(relay)return updatePairQR();
    status('pairStatus','pairPreparing');
    $('pair').disabled=true;
    try{
      const session=await api('session',{method:'POST'});
      relay={...session,paired:false,pairRevision:0,steeringGeneration:0,pcSteeringEpoch:0};
      updatePairQR();
      const current=relay;
      poll(()=>relay===current ? pollSensor(current) : false,100);
    }catch{
      status('pairStatus','pairRetry');
    }finally{
      $('pair').disabled=false;
    }
  };
  $('approve').onclick=()=>pairDecision('approve');
  $('reject').onclick=()=>pairDecision('reject');
  $('renewPair').onclick=()=>pairDecision('reset');
  window.addEventListener('languagechange',updatePairQR);
}

function updatePairQR(){
  const token=relay?.pair_token;
  $('qr').hidden=$('pairLink').hidden=!token;
  $('renewPair').hidden=!relay||Boolean(token);
  $('qr').replaceChildren();
  $('pairLink').removeAttribute('href');
  $('pairLink').textContent='';
  if(!token)return;
  const url=`${location.origin}${location.pathname}?phone=1&sid=${encodeURIComponent(relay.sid)}&lang=${lang}#token=${encodeURIComponent(token)}`;
  $('pairLink').href=url;
  $('pairLink').textContent=url.replace(/#token=.*/,'#token=…');
  if(window.QRCode)new QRCode($('qr'),{text:url,width:200,height:200});
  else $('qr').textContent=t('qrUnavailable');
  status('pairStatus','pairReady');
}

async function pollSensor(current){
  notifyState();
  try{
    const requestedAt=performance.now();
    const pairRevision=current.pairRevision;
    const d=await api(`sensor?sid=${encodeURIComponent(current.sid)}`,{token:current.pc_token});
    if(relay!==current)return false;
    if(pairRevision!==current.pairRevision)return;
    current.paired=d.paired;
    $('approval').hidden=!d.pairing;
    current.claim=d.pairing?.claim_id;
    if(d.pairing)$('approvalCode').textContent=d.pairing.code;
    if(canApplyPhonePose(d,current)){
      current.appliedSeq=d.seq;
      current.pcSteeringEpoch=0;
      state.bendX=Math.max(-60,Math.min(60,d.roll));state.bendY=Math.max(-60,Math.min(60,d.pitch));state.roll=wrapRoll(d.yaw);
      updateUI();
    }
    status('connection',d.paired?(current.pcSteeringEpoch?'pcSteering':d.sensor_active?'phoneSteering':'motionWaiting'):'pcOnly');
    if(d.paired&&performance.now()-requestedAt<=phoneDragLifetime){
      for(const packet of d.phoneDrags||[]){
        if(packet.epoch!==phoneDragEpoch||packet.seq<=(current.appliedDragSeq||0))continue;
        current.appliedDragSeq=packet.seq;
        for(const amount of packet.amounts)move(amount);
      }
    }
  }catch(error){
    status('connection','pcOnly');
    $('approval').hidden=true;
    if(error.status===403){
      relay=null;
      updatePairQR();
      status('pairStatus','pairRetry');
      return false;
    }
  }
}

async function pairDecision(action){
  const current=relay;
  if(!current)return;
  if(action==='reset')phoneDragEpoch++;
  try{
    const d=await api(`pairing?sid=${encodeURIComponent(current.sid)}`,{method:'POST',token:current.pc_token,headers:{'Content-Type':'application/json'},body:JSON.stringify({action,claim_id:current.claim})});
    if(relay!==current)return;
    current.pairRevision++;
    current.paired=action==='approve';
    current.pcSteeringEpoch=0;
    $('approval').hidden=true;
    current.pair_token=d.pair_token;
    updatePairQR();
    if(action==='approve')status('pairStatus','connected');
  }catch{status('pairStatus','pairRetry')}
}

async function notifyState(force=false){
  const current=relay,now=performance.now();
  if(!current||current.sending||(!force&&now-(current.lastState||0)<90))return;
  current.sending=true;
  current.lastState=now;
  const {segment,u,bendX,bendY,roll,depth,branchTarget}=state;
  const {pcSteeringEpoch}=current;
  try{
    const breathingMs=now-breathingStart;
    await api(`state?sid=${encodeURIComponent(current.sid)}`,{method:'POST',token:current.pc_token,headers:{'Content-Type':'application/json'},body:JSON.stringify({segment,u,bendX,bendY,roll,depth,branchTarget,breathingMs,phoneDragEpoch,pcSteeringEpoch})});
  }catch{}finally{current.sending=false}
}

async function notifyCalibrate(){
  const current=relay;
  if(!current||current.zeroPending)return;
  current.zeroPending=true;
  try{
    const ack=await api(`zero?sid=${encodeURIComponent(current.sid)}`,{method:'POST',token:current.pc_token});
    current.zeroSeq=ack.zero_seq;
  }
  catch{status('connection','pcOnly')}
  finally{current.zeroPending=false}
}

async function phoneMode(){
  $('app').hidden=true;$('phonePanel').hidden=false;setLanguage(new URLSearchParams(location.search).get('lang')==='ja'?'ja':'en');
  const view=new ScopeView($('phoneScope')),params=new URLSearchParams(location.search);
  const sid=encodeURIComponent(params.get('sid')||''),pairToken=new URLSearchParams(location.hash.slice(1)).get('token');
  let probeToken=null,seq=0,zeroSeq=0,sample=null,neutral=null;
  let pcSteeringEpoch=0,resumeSteeringEpoch=0;
  let dragEpoch=0,dragSeq=0,queuedAt=0;
  const dragAmounts=[];
  const enableDrag=bindPhoneDrag($('phoneVideo'),pixels=>{
    const now=performance.now(),amount=pixels*dragScale;
    if(now-queuedAt>phoneDragLifetime)dragAmounts.length=0;
    const previous=dragAmounts.at(-1);
    if(!dragAmounts.length)queuedAt=now;
    if(Math.sign(previous)===Math.sign(amount)){
      dragAmounts[dragAmounts.length-1]=Math.max(-maxPhoneDragAmount,Math.min(maxPhoneDragAmount,previous+amount));
    }else if(dragAmounts.length<maxPhoneDragBatch){
      dragAmounts.push(Math.max(-maxPhoneDragAmount,Math.min(maxPhoneDragAmount,amount)));
    }
  });
  function setDragEpoch(epoch){
    if(epoch===dragEpoch)return;
    dragEpoch=epoch;
    dragAmounts.length=0;
    enableDrag(Boolean(epoch));
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)setDragEpoch(0);
  });
  let phoneBreathingStart=breathingStart;
  const updatePhoneLabels=()=>updateAnatomyLabels('phoneAnatomyNames','phoneLocation','phoneBranch');
  bindAnatomyToggle('phoneAnatomyNames',updatePhoneLabels);
  updatePhoneLabels();

  function resetZero(){
    if(!sample)return false;
    neutral=sample;
    $('phoneCalibrate').disabled=false;
    status('phoneTelemetry','calibrated');
    return true;
  }
  $('phoneCalibrate').onclick=()=>{
    if(resetZero())resumeSteeringEpoch=pcSteeringEpoch;
  };
  $('sensorStart').onclick=async()=>{
    if(!window.isSecureContext||!window.DeviceOrientationEvent){
      status('phoneTelemetry','sensorUnavailable');
      return;
    }
    try{
      if(typeof DeviceOrientationEvent.requestPermission==='function'&&(await DeviceOrientationEvent.requestPermission())!=='granted'){
        status('phoneTelemetry','sensorDenied');
        return;
      }
      status('phoneTelemetry','sensorWaiting');
      addEventListener('deviceorientation',e=>{
        if(![e.alpha,e.beta,e.gamma].every(Number.isFinite))return;
        sample={rotation:deviceRotation(e.alpha,e.beta,e.gamma),at:performance.now()};
        if(!neutral)resetZero();
      });
      $('sensorStart').disabled=true;
    }catch{status('phoneTelemetry','sensorDenied')}
  };

  function connectionError(error){
    setDragEpoch(0);
    if(error.status===403){
      probeToken=null;
      status('phoneStatus','rescan');
      return false;
    }
    status('phoneStatus','disconnected');
  }

  async function receiveView(){
    if(!probeToken)return false;
    try{
      const d=await api(`state?sid=${sid}`,{token:probeToken});
      setDragEpoch(!document.hidden&&d.state_active?d.phoneDragEpoch||0:0);
      if(d.state_active&&segments[d.segment]){
        pcSteeringEpoch=d.pcSteeringEpoch||0;
        if(resumeSteeringEpoch!==pcSteeringEpoch)resumeSteeringEpoch=0;
        status('phoneCalibrate',pcSteeringEpoch?'resumePhoneSteering':'calibrate');
        $('phoneTelemetry').hidden=Boolean(pcSteeringEpoch);
        Object.assign(state,d);
        if(Number.isFinite(d.breathingMs))phoneBreathingStart=performance.now()-d.breathingMs;
        updatePhoneLabels();
      }
      status('phoneStatus',d.state_active?(pcSteeringEpoch?'pcSteering':'mirrorLive'):'mirrorWaiting');
    }catch(error){return connectionError(error)}
  }

  async function sendDrag(){
    if(!probeToken)return false;
    if(!dragEpoch||!dragAmounts.length)return;
    const amounts=dragAmounts.splice(0);
    if(performance.now()-queuedAt>phoneDragLifetime)return;
    const payload={epoch:dragEpoch,seq:++dragSeq,amounts};
    try{
      await api(`drag?sid=${sid}`,{method:'POST',token:probeToken,timeout:phoneDragLifetime,headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    }catch(error){return connectionError(error)}
  }

  async function sendMotion(){
    if(!probeToken)return false;
    if(!sample||!neutral||performance.now()-sample.at>1000)return;
    const pose=relativePhonePose(neutral.rotation,sample.rotation);
    const payload={seq:seq++,zero_seq:zeroSeq,resumeSteeringEpoch,...pose};
    try{
      const ack=await api(`sensor?sid=${sid}`,{method:'POST',token:probeToken,headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      if(ack.zero_seq!==zeroSeq){
        zeroSeq=ack.zero_seq;
        resetZero();
      }else{
        delete $('phoneTelemetry').dataset.i18n;
        $('phoneTelemetry').textContent=`Y ${payload.yaw.toFixed(0)}° · P ${payload.pitch.toFixed(0)}° · R ${payload.roll.toFixed(0)}°`;
      }
    }catch(error){return connectionError(error)}
  }

  try{
    const claim=await api(`join?sid=${sid}`,{method:'POST',token:pairToken});
    $('phoneStatus').textContent=`${t('waitingApproval')} · ${claim.code}`;
    poll(async()=>{
      try{
        const approval=await api(`join?sid=${sid}`,{token:claim.claim_token});
        if(approval.status==='approved'){
          probeToken=approval.probe_token;
          poll(receiveView,100);
          poll(sendMotion,60);
          poll(sendDrag,50);
          return false;
        }
        $('phoneStatus').textContent=`${t('waitingApproval')} · ${claim.code}`;
      }catch(error){return connectionError(error)}
    },700);
  }catch{status('phoneStatus','rescan')}
  (function frame(){view.render(state,performance.now()-phoneBreathingStart);requestAnimationFrame(frame)})();
}

if(isPhone){phoneMode()}else{
  pcView=new ScopeView($('scope'));pcView.onResize=updateUI;
  populateLists();bindControls();initScopeOverview(pcView);initPairing();updateUI();
  (function frame(now){const dt=Math.min(.05,(now-lastFrame)/1000);lastFrame=now;if(advanceHeld)move(advanceHeld*dt*holdSpeed);pcView.render(state,now-breathingStart);fpsSmooth=fpsSmooth*.94+(1/Math.max(dt,.001))*.06;$('fps').textContent=`${Math.round(fpsSmooth)} fps`;requestAnimationFrame(frame)})(performance.now());
}
