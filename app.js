import {wedding,photos,sampleWishes} from './data.js?v=20261223';
import './scroll-motion.js?v=20261219b';
const $=selector=>document.querySelector(selector);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const cover=$('#cover'),main=$('#invitation'),scene=$('#keepsake-scene'),musicToggle=$('#music-toggle'),accessFallback=$('#access-fallback');

const API_BASE=(wedding.apiBase||'https://api.riungin.id').replace(/\/+$/,'');
const EVENT_SLUG=wedding.eventSlug||'fauzan-nia';

function getOrCreateDeviceId(){
 try{
  let deviceId=localStorage.getItem('bw_device_id');
  if(!deviceId){
   deviceId='dev_'+Math.random().toString(36).substring(2,12)+Date.now().toString(36);
   localStorage.setItem('bw_device_id',deviceId);
  }
  return deviceId;
 }catch{
  return 'dev_'+Math.random().toString(36).substring(2,12)+Date.now().toString(36);
 }
}

function getGuestUid(){
 const query=new URLSearchParams(location.search).get('uid');
 if(query&&query.trim())return query.trim();
 const parts=(location.pathname||'').split('/').filter(Boolean);
 if(parts.length===1&&!/\./.test(parts[0])){
  try{return decodeURIComponent(parts[0]).trim()}catch{return ''}
 }
 return '';
}

const params=new URLSearchParams(location.search);
const demoMode=(params.get('demo')||'').trim().toLowerCase();
const isPreviewMode=params.get('preview')==='1';
const guestUid=getGuestUid();
const deviceId=getOrCreateDeviceId();

let isOpen=false,toastTimer,lightboxIndex=0,lastPhotoTrigger,visibleWishes=5;
let verifiedGuest=null,remoteWishes=null,accessDenied=false;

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

const bgAudio=new Audio('/assets/wedding-music.mp3?v=20261219d');
bgAudio.loop=true;bgAudio.volume=0.5;bgAudio.preload='auto';bgAudio.setAttribute('playsinline','');
let musicStarted=false,musicUserPaused=false,musicAutoPaused=false,unlockBound=false;
function syncMusicButton(){if(!musicToggle||accessDenied)return;const playing=!bgAudio.paused&&!bgAudio.muted;musicToggle.hidden=!musicStarted;musicToggle.setAttribute('aria-pressed',String(playing));musicToggle.setAttribute('aria-label',playing?'Matikan musik':'Aktifkan musik');musicToggle.textContent=playing?'♪':'✕'}
function isWindowUnfocused(){return document.hidden||(typeof document.hasFocus==='function'&&!document.hasFocus())}
function pauseMusicForUnfocus(){if(!bgAudio.paused){musicAutoPaused=!musicUserPaused&&!bgAudio.muted;bgAudio.pause()}}
function resumeMusicOnFocus(){if(accessDenied||!musicStarted||musicUserPaused||!musicAutoPaused||isWindowUnfocused())return;musicAutoPaused=false;if(bgAudio.paused&&!bgAudio.muted){const p=bgAudio.play();if(p&&p.catch)p.catch(()=>{})}}
function bindAudioUnlock(){
 if(unlockBound||accessDenied)return;
 unlockBound=true;
 const retry=()=>{unlockBound=false;if(!accessDenied&&isOpen&&!musicUserPaused&&bgAudio.paused)startMusic(true)};
 window.addEventListener('touchstart',retry,{once:true,passive:true});
 window.addEventListener('pointerdown',retry,{once:true,passive:true});
 window.addEventListener('click',retry,{once:true,passive:true});
}
function startMusic(fromUserGesture=false){
 if(accessDenied)return;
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
   if(accessDenied){bgAudio.pause();return}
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
if(musicToggle){musicToggle.addEventListener('click',()=>{if(accessDenied)return;if(bgAudio.paused||bgAudio.muted){musicStarted=true;musicUserPaused=false;musicAutoPaused=false;bgAudio.muted=false;const p=bgAudio.play();if(p&&p.catch)p.catch(()=>{})}else{musicUserPaused=true;musicAutoPaused=false;bgAudio.pause()}syncMusicButton()})}

const revealObserver=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){entry.target.classList.add('is-visible');revealObserver.unobserve(entry.target)}}},{threshold:.08,rootMargin:'0px 0px -30px 0px'});
function showToast(message){clearTimeout(toastTimer);$('#toast').textContent=message;$('#toast').classList.add('is-visible');toastTimer=setTimeout(()=>$('#toast').classList.remove('is-visible'),3500)}

function showAccessFallback(reason,apiErrorMessage=''){
 accessDenied=true;
 if(!bgAudio.paused)bgAudio.pause();
 cover.hidden=true;
 cover.setAttribute('aria-hidden','true');
 main.hidden=true;
 main.inert=true;
 main.setAttribute('inert','');
 main.setAttribute('aria-hidden','true');
 if(musicToggle)musicToggle.hidden=true;
 document.body.classList.remove('is-closed');

 const isLocked=reason==='locked';
 const ensureSentence=txt=>{const s=String(txt||'').trim();return s?(/[!.?]$/.test(s)?s:s+'.'):''};
 const baseMsg=ensureSentence(apiErrorMessage||(isLocked?'Undangan ini bersifat privat dan sudah dibuka di perangkat lain.':'Data tamu tidak ditemukan.'));
 $('#fallback-eyebrow').textContent=isLocked?'Akses Privat · Perangkat Terkunci':'Undangan Privat';
 $('#fallback-title').textContent=isLocked?'Undangan Terbuka di Perangkat Lain':'Data Tamu Tidak Ditemukan';
 $('#fallback-message').textContent=isLocked
  ?`${baseMsg} Silakan buka kembali melalui perangkat pertama Anda atau hubungi kedua mempelai.`
  :`${baseMsg} Pastikan Anda membuka tautan undangan personal yang sesuai.`;
 accessFallback.hidden=false;
 document.documentElement.dataset.invitationReady='denied';
}

let openingRun=0,hasRevealed=false;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function revealInvitation(immediate=false){
 if(accessDenied||hasRevealed)return;
 hasRevealed=true;
 main.inert=false;main.removeAttribute('inert');main.removeAttribute('aria-hidden');main.tabIndex=-1;main.focus({preventScroll:true});
 document.body.classList.remove('is-closed');cover.classList.add('is-open');cover.dataset.phase='hero';
 $('#skip-opening').hidden=true;
 document.querySelectorAll('.reveal').forEach(el=>revealObserver.observe(el));
 setTimeout(()=>{cover.hidden=true},immediate||reduced?20:800);
 requestAnimationFrame(()=>{scene.classList.add('is-revealed');checkGalleryInView()});
 setTimeout(()=>{
  ['/assets/frame.webp','/assets/rose.webp','/assets/heart.webp','/assets/flowers.webp'].forEach(preloadPhoto);
  photos.forEach(p=>preloadPhoto(p.src));
 },450);
}
let openStartTime=0;
async function openInvitation(){
 if(accessDenied||isOpen)return;
 startMusic(true);isOpen=true;openStartTime=Date.now();const run=++openingRun;
 $('#open-invitation').disabled=true;cover.classList.add('is-opening');cover.dataset.phase='opening';
 if(reduced){revealInvitation(true);return}
 $('#skip-opening').hidden=false;
 await pause(850);if(run!==openingRun||accessDenied)return;
 cover.classList.add('is-letter-visible');$('#cover-letter').removeAttribute('aria-hidden');
 await pause(750);if(run!==openingRun||accessDenied)return;cover.dataset.phase='letter';
 await pause(600);if(run!==openingRun||accessDenied)return;
 cover.classList.add('is-fading-black');cover.dataset.phase='black';
 await pause(500);if(run!==openingRun||accessDenied)return;
 revealInvitation();
}
function handleCoverTap(e){
 if(accessDenied||e.target.closest('#skip-opening'))return;
 if($('#open-invitation').disabled&&!isOpen)return;
 if(!isOpen){
  openInvitation();
 }else if(!hasRevealed&&Date.now()-openStartTime>400){
  openingRun++;cover.classList.add('is-fading-black');revealInvitation(true);
 }
}
cover.addEventListener('click',handleCoverTap);
$('#skip-opening').addEventListener('click',e=>{e.stopPropagation();if(accessDenied)return;startMusic(true);openingRun++;cover.classList.add('is-fading-black');revealInvitation(true)});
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

function applyGuestToUi(guest){
 verifiedGuest=guest;
 const name=(guest?.name||'').trim();
 if(name){
  $('#cover-guest').textContent=name;
  $('#guest-name').value=name;
 }
 const countSelect=$('#guest-count');
 if(countSelect&&guest?.pax){
  const paxVal=String(Math.max(1,Number(guest.pax)));
  if(!countSelect.querySelector(`option[value="${paxVal}"]`)){
   const opt=document.createElement('option');
   opt.value=paxVal;
   opt.textContent=`${paxVal} Tamu`;
   countSelect.append(opt);
  }
  countSelect.value=paxVal;
 }
 if(guest?.rsvpStatus&&guest.rsvpStatus!=='pending'){
  const isNo=guest.rsvpStatus==='not_attending';
  $('input[name="attendance"][value="'+(isNo?'no':'yes')+'"]').checked=true;
  $('#guest-message').value=(guest.rsvpMessage||guest.rsvp_message||'').trim();
  syncAttendance();
 }
}

function renderWishes(){
 const source=Array.isArray(remoteWishes)?remoteWishes:sampleWishes;
 const rows=source.filter(row=>row&&typeof (row.rsvp_message||row.message)==='string'&&String(row.rsvp_message||row.message).trim().length>0);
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
  name.textContent=(row.name||'Tamu').trim();
  head.append(name);
  if(row.createdAt||row.date){
   const rawDate=row.createdAt||row.date;
   const d=new Date(rawDate);
   if(!Number.isNaN(d.getTime())){
    const time=document.createElement('time');
    time.dateTime=rawDate;
    time.textContent=d.toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'});
    head.append(time);
   }
  }
  const text=document.createElement('p');
  text.textContent=String(row.rsvp_message||row.message||'').trim();
  article.append(head,text);
  list.append(article);
 }
 $('#more-wishes').hidden=rows.length<=visibleWishes;
}

async function fetchRemoteWishes(){
 try{
  const res=await fetch(`${API_BASE}/api/events/${EVENT_SLUG}/wishes`,{
   method:'GET',
   cache:'no-store',
   headers:{Accept:'application/json'}
  });
  if(!res.ok)return;
  const rawList=await res.json();
  if(!Array.isArray(rawList))return;
  remoteWishes=rawList;
  renderWishes();
 }catch(err){
  console.warn('Could not fetch wishes:',err);
  renderWishes();
 }
}

async function loadGuestAndValidate(){
 $('#open-invitation').disabled=true;

 if(demoMode==='locked'){
  showAccessFallback('locked','Undangan ini bersifat privat dan sudah dibuka di perangkat lain');
  return;
 }
 if(demoMode==='notfound'){
  showAccessFallback('not_found','Data tamu tidak ditemukan');
  return;
 }
 if(isPreviewMode){
  const previewName=(params.get('to')||'').trim();
  const previewPax=Math.max(1,Number(params.get('pax')||1));
  applyGuestToUi({name:previewName,pax:previewPax,rsvpStatus:'pending'});
  $('#open-invitation').disabled=false;
  document.documentElement.dataset.invitationReady='true';
  window.dispatchEvent(new Event('wedding-ready'));
  fetchRemoteWishes();
  return;
 }
 if(!guestUid){
  showAccessFallback('not_found','Data tamu tidak ditemukan');
  return;
 }

 try{
  const url=`${API_BASE}/api/events/${EVENT_SLUG}/rsvp/${encodeURIComponent(guestUid)}?deviceId=${encodeURIComponent(deviceId)}`;
  const res=await fetch(url,{
   method:'GET',
   cache:'no-store',
   headers:{Accept:'application/json','x-device-id':deviceId}
  });
  const data=await res.json().catch(()=>null);

  if(res.status===403||data?.code==='DEVICE_LOCKED'||data?.locked===true){
   showAccessFallback('locked',data?.error);
   return;
  }
  if(!res.ok||res.status===404||!data||data.error){
   showAccessFallback('not_found',data?.error);
   return;
  }

  applyGuestToUi(data);
  $('#open-invitation').disabled=false;
  document.documentElement.dataset.invitationReady='true';
  window.dispatchEvent(new Event('wedding-ready'));
  fetchRemoteWishes();
 }catch(err){
  console.error('Guest validation failed:',err);
  showAccessFallback('not_found','Gagal memverifikasi akses undangan. Mohon periksa koneksi Anda dan coba lagi.');
 }
}

renderWishes();
loadGuestAndValidate();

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
 const pax=attending?Math.max(1,Number(values.get('pax')||1)):1;
 const message=String(values.get('message')||'').trim();

 if(!currentName){$('#guest-name').focus();return}

 const officialName=(verifiedGuest?.name||'').trim();
 const isNameChanged=Boolean(officialName&&currentName&&officialName.toLowerCase()!==currentName.toLowerCase());

 if(isPreviewMode&&!guestUid){
  const noteInfo=isNameChanged?` (notes: "${currentName}")`:'';
  $('#success-name').textContent=currentName;
  $('#success-message').textContent=attending
   ?`Mode pratinjau (${pax} Tamu)${noteInfo}: Kami sangat berbahagia dapat merayakan hari istimewa ini bersama Anda.`
   :`Mode pratinjau${noteInfo}: Terima kasih telah mengabarkan.`;
  form.hidden=true;$('#rsvp-success').hidden=false;
  showToast('Mode pratinjau: gunakan link ?uid=... untuk mengirim RSVP.');
  return;
 }

 submit.disabled=true;
 submit.textContent='Mengirim…';

 const payload={
  uid:guestUid,
  name:officialName||currentName,
  deviceId,
  rsvpStatus:attending?'attending':'not_attending',
  pax,
  rsvp_message:message,
  ...(isNameChanged?{notes:currentName}:{})
 };

 try{
  const res=await fetch(`${API_BASE}/api/events/${EVENT_SLUG}/rsvp`,{
   method:'POST',
   headers:{
    'Content-Type':'application/json',
    'x-device-id':deviceId
   },
   body:JSON.stringify(payload)
  });
  const result=await res.json().catch(()=>null);

  if(res.status===403||result?.code==='DEVICE_LOCKED'||result?.locked===true){
   showAccessFallback('locked',result?.error);
   return;
  }
  if(!res.ok){
   throw new Error(result?.error||`HTTP ${res.status}`);
  }

  if(window.ttq)window.ttq.track('CompleteRegistration',{content_name:'RSVP'});
  await fetchRemoteWishes();

  $('#success-name').textContent=currentName;
  $('#success-message').textContent=attending
   ?'Kami sangat berbahagia dapat merayakan hari istimewa ini bersama Anda.'
   :'Terima kasih telah mengabarkan. Doa dan restu Anda sangat berarti bagi kami.';
  form.hidden=true;
  $('#rsvp-success').hidden=false;
  $('#rsvp-success').focus({preventScroll:true});
  showToast('Terima kasih! Konfirmasi kehadiran & ucapan Anda telah tersimpan.');
 }catch(err){
  console.error('RSVP POST failed:',err);
  showToast(err?.message&&!String(err.message).startsWith('HTTP')?err.message:'Gagal mengirim konfirmasi. Mohon periksa koneksi dan coba lagi.');
 }finally{
  submit.disabled=false;
  submit.textContent='Kirim Konfirmasi';
 }
});

$('#edit-rsvp').addEventListener('click',()=>{$('#rsvp-success').hidden=true;$('#rsvp-form').hidden=false;$('#guest-name').focus({preventScroll:true})});
