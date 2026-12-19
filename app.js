import {wedding,photos,sampleWishes} from './data.js?v=20261219h';
import './scroll-motion.js?v=20261219b';
const $=selector=>document.querySelector(selector);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const cover=$('#cover'),main=$('#invitation'),scene=$('#keepsake-scene'),musicToggle=$('#music-toggle');
const RSVP_ENDPOINT=wedding.rsvpEndpoint||'';
const storageKey='inv-nia-fauzan:rsvp:v1';
const wishesCacheKey='inv-nia-fauzan:wishes:v1';

let isOpen=false,toastTimer,lightboxIndex=0,lastPhotoTrigger,visibleWishes=5;
const preloadedPhotos=new Map();
function preloadPhoto(src){
 if(!src)return Promise.resolve();
 if(preloadedPhotos.has(src))return preloadedPhotos.get(src);
 const img=new Image();
 img.src=src;
 const promise=(typeof img.decode==='function'?img.decode():Promise.resolve()).catch(()=>{});
 preloadedPhotos.set(src,promise);
 return promise;
}
// Legacy WebView fallback: swap .webp -> .png only for the 7 ornaments if WebP decode fails
const ORNAMENT_PNG_FALLBACK=/assets\/(envelope|flap|seal|frame|rose|heart|flowers)\.webp(?:\?|$)/i;
document.addEventListener('error',event=>{
 const el=event.target;
 if(!el||el.tagName!=='IMG'||el.dataset.pngFallbackTried)return;
 const src=el.getAttribute('src')||'';
 if(ORNAMENT_PNG_FALLBACK.test(src)){
  el.dataset.pngFallbackTried='1';
  el.src=src.replace(/\.webp(\?|$)/i,'.png$1');
 }
},true);

const bgAudio=new Audio('./assets/wedding-music.mp3?v=20261219d');
bgAudio.loop=true;bgAudio.volume=0.5;bgAudio.preload='auto';bgAudio.setAttribute('playsinline','');
let musicStarted=false,musicUserPaused=false,musicAutoPaused=false,unlockBound=false;
function syncMusicButton(){if(!musicToggle)return;const playing=!bgAudio.paused&&!bgAudio.muted;musicToggle.hidden=!musicStarted;musicToggle.setAttribute('aria-pressed',String(playing));musicToggle.setAttribute('aria-label',playing?'Matikan musik':'Aktifkan musik');musicToggle.textContent=playing?'♪':'✕'}
function isWindowUnfocused(){return document.hidden||(typeof document.hasFocus==='function'&&!document.hasFocus())}
function pauseMusicForUnfocus(){if(!bgAudio.paused){musicAutoPaused=!musicUserPaused&&!bgAudio.muted;bgAudio.pause()}}
function resumeMusicOnFocus(){if(!musicStarted||musicUserPaused||!musicAutoPaused||isWindowUnfocused())return;musicAutoPaused=false;if(bgAudio.paused&&!bgAudio.muted){const p=bgAudio.play();if(p&&p.catch)p.catch(()=>{})}}
function bindAudioUnlock(){
 if(unlockBound)return;
 unlockBound=true;
 const retry=()=>{unlockBound=false;if(isOpen&&!musicUserPaused&&bgAudio.paused)startMusic(true)};
 window.addEventListener('touchstart',retry,{once:true,passive:true});
 window.addEventListener('pointerdown',retry,{once:true,passive:true});
 window.addEventListener('click',retry,{once:true,passive:true});
}
function startMusic(fromUserGesture=false){
 if(musicUserPaused&&!fromUserGesture)return;
 musicUserPaused=false;
 musicAutoPaused=false;
 bgAudio.muted=false;
 if(!bgAudio.paused){musicStarted=true;syncMusicButton();return}
 musicStarted=true;
 syncMusicButton();
 const p=bgAudio.play();
 if(p&&p.then){
  p.then(()=>{
   musicStarted=true;
   syncMusicButton();
  }).catch(()=>{
   musicStarted=false;
   syncMusicButton();
   bindAudioUnlock();
  });
 }
}
bgAudio.addEventListener('play',syncMusicButton);
bgAudio.addEventListener('pause',syncMusicButton);
window.addEventListener('blur',()=>{if(document.activeElement&&document.activeElement.tagName==='IFRAME')return;pauseMusicForUnfocus()});
window.addEventListener('pagehide',pauseMusicForUnfocus);
window.addEventListener('focus',resumeMusicOnFocus);
window.addEventListener('pageshow',resumeMusicOnFocus);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseMusicForUnfocus();else resumeMusicOnFocus()});
if(musicToggle){musicToggle.addEventListener('click',()=>{if(bgAudio.paused||bgAudio.muted){musicStarted=true;musicUserPaused=false;musicAutoPaused=false;bgAudio.muted=false;const p=bgAudio.play();if(p&&p.catch)p.catch(()=>{})}else{musicUserPaused=true;musicAutoPaused=false;bgAudio.pause()}syncMusicButton()})}

let savedResponse=null,remoteWishes=null;
try{const parsed=JSON.parse(localStorage.getItem(storageKey)||'null');if(parsed&&typeof parsed.name==='string')savedResponse=parsed}catch{}
try{const cached=JSON.parse(localStorage.getItem(wishesCacheKey)||'null');if(Array.isArray(cached))remoteWishes=cached}catch{}

const params=new URLSearchParams(location.search);
const guestParam=params.get('to')?.trim()||'';
const uidParam=params.get('uid')?.trim()||'';
let originalGuestName=guestParam;

if(guestParam){
 $('#cover-guest').textContent=guestParam;
 $('#guest-name').value=guestParam;
}

const revealObserver=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){entry.target.classList.add('is-visible');revealObserver.unobserve(entry.target)}}},{threshold:.08,rootMargin:'0px 0px -30px 0px'});
function showToast(message){clearTimeout(toastTimer);$('#toast').textContent=message;$('#toast').classList.add('is-visible');toastTimer=setTimeout(()=>$('#toast').classList.remove('is-visible'),3500)}

let openingRun=0,hasRevealed=false;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function revealInvitation(immediate=false){
 if(hasRevealed)return;hasRevealed=true;
 main.inert=false;main.removeAttribute('inert');main.removeAttribute('aria-hidden');main.tabIndex=-1;main.focus({preventScroll:true});
 document.body.classList.remove('is-closed');cover.classList.add('is-open');cover.dataset.phase='hero';
 $('#skip-opening').hidden=true;
 document.querySelectorAll('.reveal').forEach(el=>revealObserver.observe(el));
 setTimeout(()=>{cover.hidden=true},immediate||reduced?20:800);
 requestAnimationFrame(()=>{scene.classList.add('is-revealed');checkGalleryInView()});
 setTimeout(()=>{
  ['assets/frame.webp','assets/rose.webp','assets/heart.webp','assets/flowers.webp'].forEach(preloadPhoto);
  photos.forEach(p=>preloadPhoto(p.src));
 },450);
}
let openStartTime=0;
async function openInvitation(){
 if(isOpen)return;startMusic(true);isOpen=true;openStartTime=Date.now();const run=++openingRun;
 $('#open-invitation').disabled=true;cover.classList.add('is-opening');cover.dataset.phase='opening';
 if(reduced){revealInvitation(true);return}
 $('#skip-opening').hidden=false;
 await pause(850);if(run!==openingRun)return;
 cover.classList.add('is-letter-visible');$('#cover-letter').removeAttribute('aria-hidden');
 await pause(750);if(run!==openingRun)return;cover.dataset.phase='letter';
 await pause(600);if(run!==openingRun)return;
 cover.classList.add('is-fading-black');cover.dataset.phase='black';
 await pause(500);if(run!==openingRun)return;
 revealInvitation();
}
function handleCoverTap(e){
 if(e.target.closest('#skip-opening'))return;
 if(!isOpen){
  openInvitation();
 }else if(!hasRevealed&&Date.now()-openStartTime>400){
  openingRun++;cover.classList.add('is-fading-black');revealInvitation(true);
 }
}
cover.addEventListener('click',handleCoverTap);
$('#skip-opening').addEventListener('click',e=>{e.stopPropagation();startMusic(true);openingRun++;cover.classList.add('is-fading-black');revealInvitation(true)});
$('#replay-keepsake').addEventListener('click',()=>{if(reduced)return;scene.classList.add('is-resetting');scene.classList.remove('is-revealed');requestAnimationFrame(()=>requestAnimationFrame(()=>{scene.classList.remove('is-resetting');scene.classList.add('is-revealed')}))});

function updateCountdown(){const diff=Math.max(0,new Date(wedding.start).getTime()-Date.now()),seconds=Math.floor(diff/1000);const values={days:Math.floor(seconds/86400),hours:Math.floor(seconds/3600)%24,minutes:Math.floor(seconds/60)%60,seconds:seconds%60};Object.entries(values).forEach(([key,value])=>$('#count-'+key).textContent=String(value).padStart(2,'0'))}
updateCountdown();const countdownTimer=setInterval(updateCountdown,1000);window.addEventListener('pagehide',()=>clearInterval(countdownTimer),{once:true});

document.querySelectorAll('.calendar-action').forEach(button=>button.addEventListener('click',()=>{
 const url=new URL('https://calendar.google.com/calendar/render');
 const baseDetails='Pernikahan Nia Agusti Rini & Fauzan Anwar. Akad Nikah: 09:00 WIB – Selesai | Resepsi: 11:00 WIB – Selesai.';
 const fullDetails=wedding.url?`${baseDetails} | ${wedding.url}`:baseDetails;
 Object.entries({
  action:'TEMPLATE',
  text:'Wedding of Nia & Fauzan',
  dates:'20270116T020000Z/20270116T100000Z',
  ctz:'Asia/Jakarta',
  location:wedding.venue+', '+wedding.address,
  details:fullDetails
 }).forEach(([key,value])=>url.searchParams.set(key,value));
 window.open(url.href,'_blank','noopener,noreferrer');
}));

const copyFallback=text=>{
 const ta=document.createElement('textarea');
 ta.value=text;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.top='-9999px';ta.style.opacity='0';
 document.body.appendChild(ta);ta.focus();ta.select();ta.setSelectionRange(0,text.length);
 let ok=false;try{ok=document.execCommand('copy')}catch{}
 document.body.removeChild(ta);
 return ok;
};
document.querySelectorAll('.copy-account,#copy-account').forEach(btn=>{
 let copyLabelTimer;
 btn.addEventListener('click',async()=>{
  const acc=btn.dataset.account||wedding.account||'';
  if(!acc)return;
  let copied=false;
  if(navigator.clipboard&&navigator.clipboard.writeText){
   try{
    copied=await Promise.race([
     navigator.clipboard.writeText(acc).then(()=>true).catch(()=>false),
     new Promise(r=>setTimeout(()=>r(false),300))
    ]);
   }catch{copied=false}
  }
  if(!copied)copied=copyFallback(acc);
  const label=btn.querySelector('span');
  if(label){
   if(!label.dataset.defaultText)label.dataset.defaultText=label.textContent;
   clearTimeout(copyLabelTimer);
   label.textContent='Copied';
   copyLabelTimer=setTimeout(()=>{label.textContent=label.dataset.defaultText||'Copy'},2400);
  }
  showToast(copied?'Nomor rekening berhasil disalin.':'Nomor rekening: '+acc);
 });
});

const gallerySection=$('#galeri');
let photoSwapToken=0;
async function showPhoto(index){
 lightboxIndex=(index+photos.length)%photos.length;
 const item=photos[lightboxIndex];
 const lb=$('#lightbox-photo');
 const token=++photoSwapToken;
 $('#photo-count').textContent=`${lightboxIndex+1} / ${photos.length}`;
 if(!reduced&&lb.getAttribute('src'))lb.classList.add('is-swapping');
 await preloadPhoto(item.src);
 if(token!==photoSwapToken)return;
 lb.src=item.src;
 lb.alt=item.alt;
 requestAnimationFrame(()=>{if(token===photoSwapToken)lb.classList.remove('is-swapping')});
}
const photoDialog=$('#photo-dialog');
function openPhotoDialog(){
 if(typeof photoDialog.showModal==='function'){
  try{if(!photoDialog.open)photoDialog.showModal();return}catch{}
 }
 photoDialog.setAttribute('open','');
 photoDialog.classList.add('dialog-fallback');
}
function closePhoto(){
 if(typeof photoDialog.close==='function'&&photoDialog.open){
  try{photoDialog.close()}catch{}
 }
 photoDialog.removeAttribute('open');
 photoDialog.classList.remove('dialog-fallback');
 gallerySection?.classList.remove('is-paused');
 lastPhotoTrigger?.focus({preventScroll:true});
}
document.querySelectorAll('[data-photo]').forEach(button=>button.addEventListener('click',()=>{lastPhotoTrigger=button;showPhoto(Number(button.dataset.photo));gallerySection?.classList.add('is-paused');openPhotoDialog()}));
$('#close-photo').addEventListener('click',closePhoto);$('#prev-photo').addEventListener('click',()=>showPhoto(lightboxIndex-1));$('#next-photo').addEventListener('click',()=>showPhoto(lightboxIndex+1));
photoDialog.addEventListener('keydown',event=>{if(event.key==='Escape'){closePhoto()}if(event.key==='ArrowLeft'){event.preventDefault();showPhoto(lightboxIndex-1)}if(event.key==='ArrowRight'){event.preventDefault();showPhoto(lightboxIndex+1)}});
photoDialog.addEventListener('close',()=>{photoDialog.classList.remove('dialog-fallback');gallerySection?.classList.remove('is-paused');lastPhotoTrigger?.focus({preventScroll:true})});

let checkGalleryInView=()=>{};
if(gallerySection){
 const leftShell=gallerySection.querySelector('.gallery-row--left .gallery-row-shell');
 const rightShell=gallerySection.querySelector('.gallery-row--right .gallery-row-shell');
 let galleryVisible=false,driftRaf=0;
 const applyGalleryDrift=()=>{
  driftRaf=0;
  if(!galleryVisible||reduced||!leftShell||!rightShell)return;
  const r=gallerySection.getBoundingClientRect();
  const vh=innerHeight||800;
  const progress=Math.min(1,Math.max(0,(vh-r.top)/(vh+r.height)));
  const shift=(progress-0.5)*32;
  leftShell.style.transform=`translate3d(${shift.toFixed(1)}px,0,0)`;
  rightShell.style.transform=`translate3d(${(-shift).toFixed(1)}px,0,0)`;
 };
 const scheduleDrift=()=>{if(!driftRaf&&galleryVisible&&!reduced)driftRaf=requestAnimationFrame(applyGalleryDrift)};
 checkGalleryInView=()=>{
  const r=gallerySection.getBoundingClientRect();
  const vh=window.innerHeight||document.documentElement.clientHeight||800;
  const inView=r.top<vh+40&&r.bottom>-40;
  galleryVisible=inView;
  if(inView)gallerySection.dataset.galleryEntered='true';
  gallerySection.dataset.galleryActive=String(inView);
  if(inView)scheduleDrift();
 };
 if('IntersectionObserver' in window){
  new IntersectionObserver(entries=>{
   for(const entry of entries){
    galleryVisible=entry.isIntersecting;
    if(entry.isIntersecting)gallerySection.dataset.galleryEntered='true';
    gallerySection.dataset.galleryActive=String(entry.isIntersecting);
    scheduleDrift();
   }
  },{threshold:.04}).observe(gallerySection);
  addEventListener('scroll',()=>{checkGalleryInView();scheduleDrift()},{passive:true});
  addEventListener('resize',checkGalleryInView,{passive:true});
 }else{
  gallerySection.dataset.galleryEntered='true';
  gallerySection.dataset.galleryActive='true';
 }
 checkGalleryInView();
}

function syncAttendance(){const attending=$('input[name="attendance"]:checked').value==='yes';$('#guest-count-field').hidden=!attending;$('#guest-count').disabled=!attending}
document.querySelectorAll('input[name="attendance"]').forEach(input=>input.addEventListener('change',syncAttendance));

function prefill(response){
 $('#guest-name').value=response.wishName||response.name||'';
 $('input[name="attendance"][value="'+(response.attendance==='no'?'no':'yes')+'"]').checked=true;
 $('#guest-count').value=String(Math.min(4,Math.max(1,Number(response.pax||1))));
 $('#guest-message').value=response.message||'';
 syncAttendance();
}
if(savedResponse&&(!uidParam||savedResponse.uid===uidParam)){
 prefill(savedResponse);
 if(guestParam&&!savedResponse.wishName)$('#guest-name').value=guestParam;
}

async function lookupGuestByUid(uid){
 if(!RSVP_ENDPOINT||!uid)return;
 try{
  const sep=RSVP_ENDPOINT.includes('?')?'&':'?';
  const res=await fetch(`${RSVP_ENDPOINT}${sep}uid=${encodeURIComponent(uid)}&_t=${Date.now()}`,{method:'GET',cache:'no-store',headers:{Accept:'application/json'}});
  if(!res.ok)return;
  const data=await res.json();
  if(!data||!data.found)return;
  const officialName=(data.officialName||data.guestName||data.name||'').trim();
  if(officialName){
   originalGuestName=officialName;
   $('#cover-guest').textContent=officialName;
  }
  const formName=(data.wishName||'').trim()||officialName;
  if(formName)$('#guest-name').value=formName;
  if(data.attendance==='attending'||data.attendance==='not_attending'){
   $('input[name="attendance"][value="'+(data.attendance==='not_attending'?'no':'yes')+'"]').checked=true;
   syncAttendance();
  }
  if(data.pax||data.guestCount){
   const p=Number(data.pax||data.guestCount);
   if(p>=1&&p<=4)$('#guest-count').value=String(p);
  }
  if(typeof data.message==='string'&&data.message.trim()){
   $('#guest-message').value=data.message.trim();
  }
 }catch(err){console.warn('Guest UID lookup failed:',err)}
}

function renderWishes(){
 const source=Array.isArray(remoteWishes)?remoteWishes:[...(savedResponse?.message?[savedResponse]:[]),...sampleWishes];
 const rows=source.filter(row=>row&&typeof row.message==='string'&&row.message.trim().length>0);
 const list=$('#wishes-list');
 list.innerHTML='';
 if(!rows.length){
  const empty=document.createElement('p');
  empty.className='wishes-empty';
  empty.textContent='Belum ada ucapan. Jadilah yang pertama mengirimkan doa hangat untuk Nia & Fauzan.';
  list.append(empty);
  $('#more-wishes').hidden=true;
  return;
 }
 for(const row of rows.slice(0,visibleWishes)){
  const article=document.createElement('article');
  article.className='wish';
  const head=document.createElement('div');
  head.className='wish-heading';
  const name=document.createElement('h4');
  name.textContent=((row.wishName&&String(row.wishName).trim())||row.displayName||row.name||'Tamu').trim();
  head.append(name);
  if(row.date){
   const d=new Date(row.date);
   if(!Number.isNaN(d.getTime())){
    const time=document.createElement('time');
    time.dateTime=row.date;
    time.textContent=d.toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'});
    head.append(time);
   }
  }
  const text=document.createElement('p');
  text.textContent=row.message;
  article.append(head,text);
  list.append(article);
 }
 $('#more-wishes').hidden=rows.length<=visibleWishes;
}

async function fetchRemoteWishes(){
 if(!RSVP_ENDPOINT){renderWishes();return}
 try{
  const sep=RSVP_ENDPOINT.includes('?')?'&':'?';
  const res=await fetch(`${RSVP_ENDPOINT}${sep}_t=${Date.now()}`,{method:'GET',cache:'no-store',headers:{Accept:'application/json'}});
  if(!res.ok)return;
  const rawList=await res.json();
  if(!Array.isArray(rawList))return;
  const mapped=rawList.map(item=>({
   uid:item.uid||item.id||'',
   name:((item.wishName&&String(item.wishName).trim())||item.name||item.guestName||'Tamu').trim(),
   message:String(item.message||item.rsvp_message||'').trim(),
   date:item.createdAt||item.created_at||'',
   attendance:(item.rsvpStatus==='attending'||item.attendance==='yes')?'yes':'no'
  })).filter(item=>item.message.length>0);
  remoteWishes=mapped;
  try{localStorage.setItem(wishesCacheKey,JSON.stringify(mapped))}catch{}
  renderWishes();
 }catch(err){
  console.warn('Could not fetch wishes from Google Sheet:',err);
  renderWishes();
 }
}

renderWishes();
fetchRemoteWishes();
if(uidParam)lookupGuestByUid(uidParam);

$('#more-wishes').addEventListener('click',()=>{visibleWishes+=5;renderWishes()});

$('#rsvp-form').addEventListener('submit',async event=>{
 event.preventDefault();
 const form=event.currentTarget;
 if(!form.reportValidity())return;
 const submit=form.querySelector('button[type="submit"]');
 if(submit.disabled)return;

 const values=new FormData(form);
 const currentName=String(values.get('name')||'').trim();
 const attendance=values.get('attendance')==='no'?'no':'yes';
 const attending=attendance==='yes';
 const pax=attending?Number(values.get('pax')||1):0;
 const message=String(values.get('message')||'').trim();

 if(!currentName){$('#guest-name').focus();return}

 submit.disabled=true;
 submit.textContent='Mengirim…';

 const officialName=(originalGuestName||guestParam||'').trim();
 const isNameChanged=Boolean(officialName&&officialName.toLowerCase()!==currentName.toLowerCase());
 const activeUid=uidParam||(savedResponse?.uid&&(!officialName||savedResponse.originalName===officialName)?savedResponse.uid:undefined);

 const payload={
  uid:activeUid,
  name:officialName||currentName,
  guestName:officialName||currentName,
  wishName:isNameChanged?currentName:'',
  senderName:currentName,
  attendance,
  rsvpStatus:attending?'attending':'not_attending',
  guestCount:pax,
  guest_count:pax,
  pax,
  message,
  rsvp_message:message
 };

 let returnedUid=activeUid||'';
 if(RSVP_ENDPOINT){
  try{
   const res=await fetch(RSVP_ENDPOINT,{
    method:'POST',
    headers:{'Content-Type':'text/plain;charset=utf-8'},
    body:JSON.stringify(payload)
   });
   if(!res.ok)throw new Error(`HTTP ${res.status}`);
   const result=await res.json().catch(()=>({status:'success'}));
   if(result&&result.status==='error')throw new Error(result.message||'Gagal menyimpan RSVP');
   if(result?.data?.uid)returnedUid=String(result.data.uid);
  }catch(err){
   console.error('RSVP POST failed:',err);
   showToast('Gagal mengirim konfirmasi. Mohon periksa koneksi dan coba lagi.');
   submit.disabled=false;
   submit.textContent='Kirim Konfirmasi';
   return;
  }
 }

 const response={
  uid:returnedUid,
  name:officialName||currentName,
  originalName:officialName||currentName,
  wishName:isNameChanged?currentName:'',
  displayName:currentName,
  attendance,
  pax:attending?pax:1,
  message,
  date:new Date().toISOString()
 };
 savedResponse=response;
 try{localStorage.setItem(storageKey,JSON.stringify(response))}catch{}

 await fetchRemoteWishes();

 $('#success-name').textContent=currentName;
 $('#success-message').textContent=attending
  ?'Kami sangat berbahagia dapat merayakan hari istimewa ini bersama Anda. Sampai jumpa di Karawang!'
  :'Terima kasih telah mengabarkan. Doa dan restu Anda sangat berarti bagi kami.';
 form.hidden=true;
 $('#rsvp-success').hidden=false;
 $('#rsvp-success').focus({preventScroll:true});
 showToast('Terima kasih! Konfirmasi kehadiran & ucapan Anda telah tersimpan.');
 submit.disabled=false;
 submit.textContent='Kirim Konfirmasi';
});

$('#edit-rsvp').addEventListener('click',()=>{$('#rsvp-success').hidden=true;$('#rsvp-form').hidden=false;$('#guest-name').focus({preventScroll:true})});

$('#open-invitation').disabled=false;
document.documentElement.dataset.invitationReady='true';
window.dispatchEvent(new Event('wedding-ready'));
