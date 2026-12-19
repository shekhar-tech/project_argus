import {Tracker} from './tracker.js';
const $=id=>document.getElementById(id);
const video=$('camera'),overlay=$('overlay'),stage=$('stage');
const tracker=new Tracker(), people=new Map(), trackButtons=new Map();
const SESSION_MS=60_000;
let mode='idle', stream=null, detector=null, detectorPromise=null, token=0, raf=0, lastDetect=0, lastTick=0, rate=0, selectedTrack=null, lastProfileSignature='';
let activeFrameWidth=0,activeFrameHeight=0;
const platformInfo={instagram:{label:'Instagram',hosts:['instagram.com','www.instagram.com']},linkedin:{label:'LinkedIn',hosts:['linkedin.com','www.linkedin.com']},facebook:{label:'Facebook',hosts:['facebook.com','www.facebook.com','m.facebook.com']}};
const pad=n=>String(n).padStart(2,'0');
const trackName=id=>'TRACK '+pad(id);
function node(tag,cls,txt){const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el;}
function initials(name){return [...name.trim().split(/\s+/).slice(0,2).map(w=>Array.from(w)[0]||'')].join('').toUpperCase();}
function emptySide(parent,symbol,heading,desc){
  const el=node('div','empty-side');el.append(node('span','symbol',symbol),node('strong','',heading),node('span','',desc));parent.replaceChildren(el);
}
function refreshDirectory(){
  const parent=$('directory');parent.replaceChildren();$('registered').textContent=pad(people.size);
  if(!people.size){emptySide(parent,'▤','No participants registered','Register yourself to create a private check-in code.');return;}
  for(const [id,p] of people){
    const item=node('div','directory-item'), info=node('div','profile-name');
    info.append(node('strong','',p.name),node('small','',Object.keys(p.links).length+' shared link(s)'));
    const remove=node('button','icon-button remove','×');remove.type='button';remove.title='Remove '+p.name;remove.setAttribute('aria-label',remove.title);
    remove.onclick=()=>{people.delete(id);for(const t of tracker.tracks)if(t.share?.personId===id)t.share=null;refreshDirectory();render();};
    item.append(node('span','initials',initials(p.name)),info,remove);parent.append(item);
  }
}
function getShare(t){
  if(!t.share||t.share.expires<=Date.now()||!people.has(t.share.personId)){t.share=null;return null;}
  return people.get(t.share.personId);
}
function profiles(){
  const visible=tracker.tracks.map(t=>({t,p:getShare(t)})).filter(x=>x.p);
  $('checked').textContent=pad(visible.length);$('profile-count').textContent=visible.length;
  $('clear-checkins').disabled=visible.length===0;
  const signature=visible.map(({t,p})=>t.id+':'+p.id).join('|');
  if(signature===lastProfileSignature&&$('profiles').childElementCount){
    for(const {t} of visible){
      const countdown=document.querySelector('[data-countdown="'+t.id+'"]');
      if(countdown)countdown.textContent=trackName(t.id)+' · '+Math.max(0,Math.ceil((t.share.expires-Date.now())/1000))+'s left · Self check-in';
    }
    return;
  }
  lastProfileSignature=signature;
  const parent=$('profiles');parent.replaceChildren();
  if(!visible.length){emptySide(parent,'◎','No active profiles','Select a visible face track. The participant can enter their code to share their links.');return;}
  for(const {t,p} of visible){
    const card=node('article','profile-card'),head=node('div','profile-head'),name=node('div','profile-name');
    const countdown=node('small','',trackName(t.id)+' · '+Math.max(0,Math.ceil((t.share.expires-Date.now())/1000))+'s left · Self check-in');
    countdown.dataset.countdown=t.id;
    name.append(node('strong','',p.name),countdown);
    const remove=node('button','icon-button remove','×');remove.type='button';remove.title='End check-in';remove.setAttribute('aria-label','End check-in for '+p.name);remove.onclick=()=>{t.share=null;const current=tracker.tracks.find(x=>x.id===t.id);if(current)current.share=null;render();};
    head.append(node('span','initials',initials(p.name)),name,remove);card.append(head);
    const links=node('div','links');
    for(const [key,url] of Object.entries(p.links)){const a=node('a','',platformInfo[key].label+' ↗');a.href=url;a.target='_blank';a.rel='noopener noreferrer';links.append(a);}
    if(!links.childElementCount)links.append(node('span','dialog-note','No social links shared.'));
    card.append(links);parent.append(card);
  }
}
function setMode(next,msg){
  mode=next;const live=mode==='live',demo=mode==='demo',loading=mode==='loading';
  $('empty').hidden=live||demo||loading;$('loading').hidden=!loading;
  $('demo-art').hidden=!demo;video.hidden=!live;
  $('signal').classList.toggle('live',live||demo);
  $('system-status').textContent=live?'LIVE':demo?'DEMO':loading?'INITIALIZING':'STANDBY';
  $('source-label').textContent=live?'LOCAL WEBCAM':demo?'SIMULATED TRACKS':loading?'CONNECTING':'NO ACTIVE SOURCE';
  $('mode-label').textContent=live?'LIVE':demo?'DEMO':loading?'LOADING':'OFFLINE';
  $('mode-label').classList.toggle('live',live||demo);
  $('cam-indicator').textContent=live?'CAMERA ACTIVE':demo?'DEMO / NOT REAL PEOPLE':loading?'INITIALIZING':'IDLE';
  $('stop').disabled=mode==='idle';
  $('camera-status').textContent=msg;
  $('fps').textContent=live&&rate?rate.toFixed(1):'—';
}
function stageBox(b){
  if(mode==='demo')return b;
  const w=stage.clientWidth,h=stage.clientHeight;
  if(!activeFrameWidth||!activeFrameHeight)return b;
  const s=Math.min(w/activeFrameWidth,h/activeFrameHeight);
  const vw=activeFrameWidth*s,vh=activeFrameHeight*s;
  return {x:((w-vw)/2+b.x*vw)/w,y:((h-vh)/2+b.y*vh)/h,w:b.w*vw/w,h:b.h*vh/h};
}
function render(){
  $('count').textContent=pad(tracker.tracks.length);
  const ids=new Set(tracker.tracks.map(t=>t.id));
  for(const [id,el] of trackButtons)if(!ids.has(id)){el.remove();trackButtons.delete(id);}
  for(const t of tracker.tracks){
    let btn=trackButtons.get(t.id);
    if(!btn){btn=node('button','track');btn.type='button';btn.append(node('span',''));btn.addEventListener('click',()=>openCheckin(t.id));overlay.append(btn);trackButtons.set(t.id,btn);}
    const p=getShare(t),b=stageBox(t.box),label=p?p.name+' · checked in':trackName(t.id)+' · Anonymous';
    btn.style.left=(b.x*100)+'%';btn.style.top=(b.y*100)+'%';btn.style.width=(b.w*100)+'%';btn.style.height=(b.h*100)+'%';
    btn.firstChild.textContent=label;btn.classList.toggle('shared',!!p);btn.setAttribute('aria-label',label+'. Select to share profile.');
  }
  profiles();
}
function clearCheckins(){for(const t of tracker.tracks)t.share=null;render();}
function stopFeed(message='Camera access is off.'){
  token++;cancelAnimationFrame(raf);
  if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}
  video.srcObject=null;tracker.reset();rate=0;lastTick=0;lastDetect=0;
  if($('checkin-dialog').open)$('checkin-dialog').close();
  selectedTrack=null;setMode('idle',message);render();
}
async function loadDetector(){
  if(detector)return detector;
  if(detectorPromise)return detectorPromise;
  detectorPromise=(async()=>{
    // Versioned external library and licensed pretrained detector weights.
    const {FaceDetector,FilesetResolver}=await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm');
    const files=await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
    detector=await FaceDetector.createFromOptions(files,{
      baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',delegate:'CPU'},
      runningMode:'VIDEO',minDetectionConfidence:.55,minSuppressionThreshold:.3
    });
    return detector;
  })().catch(e=>{detectorPromise=null;throw e;});
  return detectorPromise;
}
async function startCamera(){
  if(mode!=='idle')return;
  if(!navigator.mediaDevices?.getUserMedia){$('camera-status').textContent='Camera unavailable. Open via HTTPS or localhost in a supported browser.';return;}
  const current=++token;
  setMode('loading','Requesting camera permission and loading model…');
  try{
    const incoming=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:960},height:{ideal:600}}});
    if(current!==token){incoming.getTracks().forEach(t=>t.stop());return;}
    stream=incoming;video.srcObject=stream;
    for(const tr of stream.getVideoTracks())tr.addEventListener('ended',()=>{if(current===token)stopFeed('Camera disconnected.');});
    await video.play();
    await loadDetector();if(current!==token)return;
    activeFrameWidth=video.videoWidth;activeFrameHeight=video.videoHeight;
    setMode('live','Click a face box to check in. All tracks start anonymous.');
    runScan(current);
  }catch(e){
    if(current!==token)return;
    console.warn('Vision initialization failed',e);
    const msg=e.name==='NotAllowedError'?'Camera permission denied. Allow camera access and try again.':e.name==='NotFoundError'?'No camera found. Connect a camera and try again.':'Camera or detector could not initialize. Check browser camera access and model download, then retry.';
    stopFeed(msg);
  }
}
function normalized(box,w,h){
  const x=Math.max(0,Math.min(1,box.originX/w)),y=Math.max(0,Math.min(1,box.originY/h));
  return {x,y,w:Math.min(1-x,box.width/w),h:Math.min(1-y,box.height/h)};
}
function runScan(current){
  if(current!==token||mode!=='live')return;
  function frame(now){
    if(current!==token||mode!=='live')return;
    if(video.readyState>=2&&now-lastDetect>=125&&video.videoWidth){
      try{
        activeFrameWidth=video.videoWidth;activeFrameHeight=video.videoHeight;
        const r=detector.detectForVideo(video,now);
        const boxes=r.detections.filter(d=>d.boundingBox).map(d=>normalized(d.boundingBox,activeFrameWidth,activeFrameHeight)).filter(b=>b.w>0&&b.h>0);
        tracker.update(boxes);
        if(lastTick){const instant=1000/(now-lastTick);rate=rate?rate*.8+instant*.2:instant;}
        lastTick=now;lastDetect=now;$('fps').textContent=rate?rate.toFixed(1):'—';
        render();
      }catch(e){console.warn('Vision scan failed',e);stopFeed('Detection stopped after an error. Restart to try again.');return;}
    }
    raf=requestAnimationFrame(frame);
  }
  raf=requestAnimationFrame(frame);
}
function startDemo(){
  if(mode!=='idle')return;
  tracker.update([{x:.103,y:.242,w:.143,h:.25},{x:.428,y:.242,w:.143,h:.25},{x:.753,y:.242,w:.143,h:.25}]);
  setMode('demo','Simulated scene. No camera or AI model is in use.');render();
}
function safeLink(raw,platform){
  const v=raw.trim();if(!v)return null;
  let u;try{u=new URL(v);}catch{throw new Error('Enter a valid '+platformInfo[platform].label+' URL.');}
  if(u.protocol!=='https:'||!platformInfo[platform].hosts.includes(u.hostname.toLowerCase())||u.username||u.password||u.port||u.pathname==='/'||u.pathname===''||u.search||u.hash)throw new Error('Use a direct HTTPS '+platformInfo[platform].label+' profile URL without credentials or query parameters.');
  return u.href;
}
function makeCode(){
  let code;do{const data=new Uint8Array(6);crypto.getRandomValues(data);code=Array.from(data,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();}while([...people.values()].some(p=>p.code===code));
  return code;
}
function openEnroll(){
  $('enroll-form').reset();$('enroll-error').textContent='';$('enroll-dialog').showModal();
}
function openCheckin(id){
  if(!tracker.tracks.some(t=>t.id===id))return;
  if(!people.size){openEnroll();return;}
  selectedTrack=id;$('checkin-form').reset();$('checkin-error').textContent='';$('checkin-track').textContent=trackName(id);$('checkin-dialog').showModal();
}
$('enroll-form').addEventListener('submit',e=>{
  e.preventDefault();
  try{
    const name=$('name').value.trim();if(!name)throw new Error('Enter your display name.');
    if(!$('consent').checked)throw new Error('Consent is required.');
    const links={};for(const platform of Object.keys(platformInfo)){const link=safeLink($(platform).value,platform);if(link)links[platform]=link;}
    const code=makeCode(), id=crypto.randomUUID ? crypto.randomUUID():code;
    people.set(id,{id,name,links,code});refreshDirectory();$('enroll-dialog').close();$('enroll-form').reset();
    $('new-code').textContent=code;$('copy-status').textContent='';$('code-dialog').showModal();
  }catch(err){$('enroll-error').textContent=err.message;}
});
$('copy-code').onclick=async()=>{try{await navigator.clipboard.writeText($('new-code').textContent);$('copy-status').textContent='Copied.';}catch{$('copy-status').textContent='Copy the displayed code manually.';}};
$('code-dialog').addEventListener('close',()=>{$('new-code').textContent='';$('copy-status').textContent='';});
$('checkin-form').addEventListener('submit',e=>{
  e.preventDefault();const t=tracker.tracks.find(t=>t.id===selectedTrack);
  if(!t||mode==='idle'||mode==='loading'){$('checkin-error').textContent='Track is no longer available. Close and select your current track.';return;}
  if(!$('confirm-share').checked)return;
  const p=[...people.values()].find(p=>p.code===$('checkin-code').value.trim().toUpperCase());
  if(!p){$('checkin-error').textContent='Code not recognized. Check your own participant code.';return;}
  // A participant may only share once at a time.
  for(const other of tracker.tracks)if(other.share?.personId===p.id)other.share=null;
  t.share={personId:p.id,expires:Date.now()+SESSION_MS};$('checkin-dialog').close();$('checkin-form').reset();selectedTrack=null;render();
});
for(const btn of document.querySelectorAll('[data-close]'))btn.onclick=()=>$(btn.dataset.close).close();
$('open-enroll').onclick=openEnroll;$('enroll-secondary').onclick=openEnroll;
$('start').onclick=startCamera;$('stop').onclick=()=>stopFeed();$('demo').onclick=startDemo;$('clear-checkins').onclick=clearCheckins;
$('checkin-dialog').addEventListener('close',()=>{$('checkin-form').reset();selectedTrack=null;});
window.addEventListener('resize',render);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopFeed('Feed stopped when tab became hidden.');});
window.addEventListener('pagehide',()=>stopFeed());
setInterval(()=>{$('clock').textContent=new Date().toLocaleTimeString('en-GB',{hour12:false});if(mode==='demo'||mode==='live')render();},1000);
refreshDirectory();setMode('idle','Camera access is off.');render();
