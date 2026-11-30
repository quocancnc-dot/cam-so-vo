/* Cam Sợ Vợ — camera thật: đo nghiêng, ánh sáng, kính bẩn, khuôn mặt; nhắc bằng giọng; tự chụp; tự sửa; chọn tấm đẹp nhất */
(() => {
'use strict';
const $ = s => document.querySelector(s);
const A = window.Android || null;                    /* cầu nối sang Android (giọng nói, lưu ảnh, chia sẻ...) */
const MODES = {full:'Toàn thân', half:'Nửa người', face:'Cận mặt'};

/* ---------- cài đặt (nhớ trong máy) ---------- */
const CFG = Object.assign({mode:'auto', vmode:0, style:1, beauty:1, auto:true}, load());
function load(){ try { return JSON.parse(localStorage.getItem('csv_cfg') || '{}'); } catch(e){ return {}; } }
function save(){ try { localStorage.setItem('csv_cfg', JSON.stringify(CFG)); } catch(e){} }

/* ---------- trạng thái đo được ---------- */
const M = {roll:0, pitch:0, motion:false, mean:128, sd:50, lap:100, top:128, center:128, face:null, faceMean:128, dirtySince:0, dirty:false};
let mode = 'full', track = null, caps = {}, faceLm = null, faceReady = false, busy = false;

/* ---------- giọng nói ---------- */
let silent = false;
const voiceOn = () => CFG.vmode===1 || (CFG.vmode===0 && !silent);
let webVoice = null;
function pickVoice(){ try { webVoice = speechSynthesis.getVoices().find(v=>/^vi/i.test(v.lang)) || null; } catch(e){ webVoice = null; } }
if ('speechSynthesis' in window){ pickVoice(); try { speechSynthesis.onvoiceschanged = pickVoice; } catch(e){} }
function say(text, cute){
  if (!voiceOn() || !text) return;
  if (A && A.hasVoice && A.hasVoice()){ try { A.speak(text, !!cute); } catch(e){} return; }
  if (webVoice){ try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.voice = webVoice; u.lang = webVoice.lang; u.pitch = cute?1.4:1.05; speechSynthesis.speak(u); } catch(e){} }
}
function hush(){ try { A && A.stop(); } catch(e){} try { speechSynthesis.cancel(); } catch(e){} }
function buzz(ms){ try { if (A) A.vibrate(ms||60); else if (navigator.vibrate) navigator.vibrate(ms||60); } catch(e){} }
setInterval(()=>{ try { const s = A ? A.isSilent() : false; if (s !== silent){ silent = s; if (!voiceOn()) hush(); } } catch(e){} }, 2000);

/* ---------- mắng / khen ---------- */
const SCOLD = () => CFG.style ? SCOLD_TREND : SCOLD_SOFT, GOOD = () => CFG.style ? GOOD_TREND : GOOD_SOFT;
const bag = {};
const draw = (k, arr) => { if (!bag[k] || !bag[k].length) bag[k] = arr.slice().sort(()=>Math.random()-.5); return bag[k].pop(); };
let lastScold = -1e9;
function bubble(t){ const b = $('#bubble'); b.textContent = t; b.classList.add('on'); clearTimeout(bubble.t); bubble.t = setTimeout(()=>b.classList.remove('on'), 3000); }
function boom(code, line, fix, soft){
  const b = $('#boom'); b.classList.toggle('soft', !!soft);
  $('#bTag').textContent = soft ? 'NHẮC NHẸ' : 'CẢNH BÁO ẢNH XẤU';
  const i = $('#bIcon'); i.innerHTML = sticker(code, false); i.style.animation = 'none'; void i.offsetWidth; i.style.animation = '';
  $('#bLine').textContent = line; $('#bFix').textContent = 'Sửa: ' + fix;
  $('#bubble').classList.remove('on');
  b.hidden = false; clearTimeout(boom.t); boom.t = setTimeout(()=>{ b.hidden = true; }, 3200);
}

/* ---------- camera ---------- */
async function startCamera(){
  try {
    const stream = await navigator.mediaDevices.getUserMedia({audio:false, video:{facingMode:{ideal:'environment'}, width:{ideal:1920}, height:{ideal:1080}}});
    const v = $('#v'); v.srcObject = stream; await v.play();
    track = stream.getVideoTracks()[0];
    try { caps = track.getCapabilities ? track.getCapabilities() : {}; } catch(e){ caps = {}; }
    await tune();
    $('#start').hidden = true;
    specTable();
    loop();
    loadFace();
    setTimeout(()=>{ bubble('Nhớ lau ống kính phía sau trước khi chụp nha anh!'); say('Chào anh. Em cài máy xong rồi. Nhớ lau ống kính phía sau nha. Anh cứ giơ máy lên, em nhắc gì làm nấy, chị cười là em tự chụp.', true); }, 600);
  } catch(e){
    $('#start').hidden = false;
    $('#startMsg').textContent = 'Chưa mở được camera. Anh bấm "Mở camera" và chọn Cho phép. Nếu đã từ chối, vào Cài đặt điện thoại > Ứng dụng > Cam Sợ Vợ > Quyền > Camera.';
  }
}
/* tự cài thông số: giảm sáng nhẹ, lấy nét liên tục, zoom theo kiểu ảnh */
async function tune(){
  if (!track || !track.applyConstraints) return;
  const adv = {};
  if (caps.exposureCompensation){ const ec = caps.exposureCompensation; adv.exposureCompensation = Math.max(ec.min, Math.min(ec.max, M.mean < 55 ? 0.7 : -0.3)); }
  if (caps.focusMode && caps.focusMode.includes('continuous')) adv.focusMode = 'continuous';
  if (caps.whiteBalanceMode && caps.whiteBalanceMode.includes('continuous')) adv.whiteBalanceMode = 'continuous';
  try { await track.applyConstraints({advanced:[adv]}); } catch(e){}
}
let zoomAt = 0;
async function zoomBy(f){
  if (!caps.zoom || !track || Date.now() - zoomAt < 1300) return false;
  const cur = (track.getSettings().zoom) || caps.zoom.min || 1;
  const z = Math.max(caps.zoom.min, Math.min(Math.min(caps.zoom.max, 4), cur * f));
  if (Math.abs(z - cur) < .05) return false;
  zoomAt = Date.now();
  try { await track.applyConstraints({advanced:[{zoom:z}]}); return true; } catch(e){ return false; }
}
function specTable(){
  const st = track ? track.getSettings() : {};
  const rows = [
    ['Độ phân giải', st.width ? `${st.width} × ${st.height}` : 'tự động'],
    ['Zoom', caps.zoom ? `${caps.zoom.min}x – ${caps.zoom.max}x` : 'không hỗ trợ chỉnh'],
    ['Bù sáng', caps.exposureCompensation ? `${(+caps.exposureCompensation.min).toFixed(1)} đến +${(+caps.exposureCompensation.max).toFixed(1)} EV` : 'tự động'],
    ['Lấy nét', caps.focusMode ? caps.focusMode.join(', ') : 'tự động'],
    ['Đèn flash', caps.torch ? 'có' : 'không dùng'],
    ['Đã tự cài', 'giảm sáng −0,3 · lấy nét liên tục · tự zoom khi cần · chụp 5 tấm chọn 1']
  ];
  $('#spec').innerHTML = rows.map(r=>`<tr><td>${r[0]}</td><td>${String(r[1]).replace(/[<>&]/g,'')}</td></tr>`).join('');
}

/* ---------- cảm biến nghiêng ---------- */
window.addEventListener('devicemotion', e => {
  const g = e.accelerationIncludingGravity; if (!g || g.x == null) return;
  const roll = Math.atan2(g.x, g.y) * 180/Math.PI, pitch = Math.atan2(g.z, Math.hypot(g.x, g.y)) * 180/Math.PI;
  M.roll = M.motion ? M.roll*.8 + roll*.2 : roll; M.pitch = M.motion ? M.pitch*.8 + pitch*.2 : pitch; M.motion = true;
});

/* ---------- nhận diện khuôn mặt (MediaPipe, tải khi có mạng) ---------- */
async function loadFace(){
  try {
    const V = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
    const mp = await import(V + '/vision_bundle.mjs');
    const files = await mp.FilesetResolver.forVisionTasks(V + '/wasm');
    const opts = d => ({baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task', delegate:d}, runningMode:'VIDEO', numFaces:1, outputFaceBlendshapes:true});
    try { faceLm = await mp.FaceLandmarker.createFromOptions(files, opts('GPU')); } catch(e){ faceLm = await mp.FaceLandmarker.createFromOptions(files, opts('CPU')); }
    faceReady = true;
  } catch(e){ faceReady = false; }
}
/* vùng cắt 9:16 ở giữa khung video */
function cropRect(v){
  const W = v.videoWidth, H = v.videoHeight, r = 9/16;
  if (W/H > r){ const w = H*r; return {x:(W-w)/2, y:0, w, h:H}; }
  const h = W/r; return {x:0, y:(H-h)/2, w:W, h};
}
function detectFace(v, ts){
  if (!faceReady || !faceLm) return null;
  let res; try { res = faceLm.detectForVideo(v, ts); } catch(e){ return null; }
  if (!res || !res.faceLandmarks || !res.faceLandmarks.length) return null;
  const c = cropRect(v), L = res.faceLandmarks[0];
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for (const p of L){ const X = (p.x*v.videoWidth - c.x)/c.w, Y = (p.y*v.videoHeight - c.y)/c.h; if (X<x0)x0=X; if (X>x1)x1=X; if (Y<y0)y0=Y; if (Y>y1)y1=Y; }
  const eyeY = ((L[33].y + L[263].y)/2*v.videoHeight - c.y)/c.h;
  const bs = {}; (res.faceBlendshapes && res.faceBlendshapes[0] ? res.faceBlendshapes[0].categories : []).forEach(k=>bs[k.categoryName]=k.score);
  const smile = ((bs.mouthSmileLeft||0) + (bs.mouthSmileRight||0))/2, blink = Math.max(bs.eyeBlinkLeft||0, bs.eyeBlinkRight||0);
  const top = y0 - (y1-y0)*0.25;            /* thêm phần tóc phía trên */
  return {top, bottom:y1, h:y1-top, cx:(x0+x1)/2, eyeY, smile, blink, box:[x0,y0,x1,y1]};
}

/* ---------- đo ảnh: sáng, tương phản, độ nét, ngược sáng, kính bẩn ---------- */
const small = document.createElement('canvas'); small.width = 72; small.height = 128;
const sctx = small.getContext('2d', {willReadFrequently:true});
function measure(v){
  const c = cropRect(v);
  sctx.drawImage(v, c.x, c.y, c.w, c.h, 0, 0, 72, 128);
  const d = sctx.getImageData(0,0,72,128).data, n = 72*128, g = new Float32Array(n);
  let s=0, q=0, top=0, tn=0, cen=0, cn=0;
  for (let i=0,p=0;p<n;i+=4,p++){ const l = .299*d[i]+.587*d[i+1]+.114*d[i+2]; g[p]=l; s+=l; q+=l*l;
    const y = (p/72)|0, x = p%72; if (y<32){top+=l;tn++;} if (y>40&&y<90&&x>18&&x<54){cen+=l;cn++;} }
  let ls=0, lq=0, k=0;
  for (let y=1;y<127;y++) for (let x=1;x<71;x++){ const p=y*72+x, L=4*g[p]-g[p-1]-g[p+1]-g[p-72]-g[p+72]; ls+=L; lq+=L*L; k++; }
  M.mean = s/n; M.sd = Math.sqrt(Math.max(0,q/n-M.mean*M.mean)); M.lap = lq/k-(ls/k)**2; M.top = top/tn; M.center = cen/cn;
  if (M.face){ const b = M.face.box; let fs=0, fn=0;
    for (let y=Math.max(0,b[1]*128|0); y<Math.min(128,b[3]*128|0); y++) for (let x=Math.max(0,b[0]*72|0); x<Math.min(72,b[2]*72|0); x++){ fs+=g[y*72+x]; fn++; }
    M.faceMean = fn ? fs/fn : M.center; }
  /* kính bẩn: mờ đều cả khung (tương phản thấp + không có chi tiết) kéo dài >2,5 giây khi đủ sáng */
  const hazy = M.sd < 30 && M.lap < 18 && M.mean > 60 && M.mean < 215;
  if (hazy){ if (!M.dirtySince) M.dirtySince = Date.now(); } else M.dirtySince = 0;
  M.dirty = !!M.dirtySince && Date.now() - M.dirtySince > 2500;
}

/* ---------- chấm: đỏ = phải nhắc, vàng = máy tự sửa ---------- */
function evaluate(){
  const I = [], red = (cat,ar,sh,lg,env)=>I.push({sev:'red',cat,ar,sh,lg,env:!!env}), fix = (cat,sh)=>I.push({sev:'fix',cat,sh});
  const f = M.face;
  mode = CFG.mode !== 'auto' ? CFG.mode : !f ? 'full' : f.h >= .2 ? 'face' : f.h >= .085 ? 'half' : 'full';
  if (M.dirty) red('Kính camera bẩn','◎','Lau kính camera','Kính camera phía sau bị mờ, anh lau bằng vạt áo nha');
  const back = f ? (M.faceMean < 85 && M.top > 185) : (M.top - M.center > 70 && M.top > 200);
  if (back) red('Ngược sáng','☼','Xoay về phía sáng','Ngược sáng rồi, anh bảo chị xoay mặt về phía có ánh sáng nha', true);
  else if (M.mean < 55) fix('Thiếu sáng','Chế độ đêm');
  const at = Math.abs(M.roll);
  if (M.motion){
    if (at > 8) red('Máy nghiêng','↻','Xoay máy thẳng lại','Máy nghiêng nhiều quá, anh xoay cho thẳng lại');
    else if (at > 2) fix('Nghiêng nhẹ',`Tự xoay thẳng ${at.toFixed(0)}°`);
    if (mode==='full' && M.pitch > 6) red('Cầm máy cao','↓','Hạ máy xuống','Anh hạ máy xuống ngang hông, ngửa nhẹ lên cho chân chị dài ra');
    if (mode==='half' && Math.abs(M.pitch) > 16) red('Cầm máy lệch', M.pitch>0?'↓':'↑', M.pitch>0?'Hạ máy xuống':'Nâng máy lên', M.pitch>0?'Anh hạ máy xuống ngang ngực chị':'Anh nâng máy lên ngang ngực chị');
    if (mode==='face' && M.pitch < -10) red('Chụp từ dưới lên','↑','Nâng máy lên','Anh nâng máy lên ngang mắt chị, đừng chụp từ dưới lên');
  }
  if (f){
    if (f.top < 0.015) red('Đầu chạm mép','↑','Chĩa máy lên','Đầu chị sát mép trên, anh chĩa máy lên chút');
    else if (mode==='full'){
      const feet = f.top + f.h*7.2;
      if (feet > 1.03){ if (caps.zoom && (track.getSettings().zoom||1) > caps.zoom.min + .05) fix('Tự thu nhỏ','Tự zoom ra'); else red('Cắt mất chân','↡','Lùi ra 1 bước','Đang cắt mất chân chị, anh lùi ra một bước'); }
      else if (f.h < .04){ if (caps.zoom && (track.getSettings().zoom||1) < Math.min(caps.zoom.max,4) - .05) fix('Tự phóng to','Tự zoom vào'); else red('Đứng xa','↟','Tiến lại 1 bước','Chị nhỏ quá, anh tiến lại gần một bước'); }
      else if (feet < .82) fix('Khung lệch','Tự cắt khung');
    } else if (f.eyeY < .25 || f.eyeY > .45) fix('Khung lệch','Tự căn mắt 1/3');
  }
  return I;
}
const reds = I => I.filter(x=>x.sev==='red');

/* ---------- vòng lặp ---------- */
let lastHint = '', hintT = 0, wasOk = false, autoT = 0, autoHold = 0, lastI = [];
function loop(){
  const v = $('#v'); let tick = 0;
  const step = ts => {
    requestAnimationFrame(step);
    if (!v.videoWidth || busy || ts - tick < 220) return;
    tick = ts;
    M.face = detectFace(v, performance.now());
    measure(v);
    const I = evaluate(); lastI = I; render(I);
    const F = I.filter(x=>x.sev==='fix');
    if (F.some(x=>x.cat==='Tự thu nhỏ')) zoomBy(1/1.25); else if (F.some(x=>x.cat==='Tự phóng to')) zoomBy(1.25);
  };
  requestAnimationFrame(step);
}
function render(I){
  const R = reds(I), F = I.filter(x=>x.sev==='fix'), ok = !R.length, f = M.face;
  $('#vfw').classList.toggle('ok', ok); $('#shutter').classList.toggle('ok', ok);
  const lv = $('#level'); lv.style.transform = `rotate(${(-M.roll).toFixed(1)}deg)`; lv.classList.toggle('ok', Math.abs(M.roll) <= 2);
  const closed = f && f.blink > .5, smiling = f && f.smile > .3;
  let ar, tx, sub = '';
  if (!ok){ ar = R[0].ar; tx = R[0].sh; if (R.length>1) sub = `còn ${R.length-1} việc nữa`; }
  else if (closed){ ar = '◔'; tx = 'Đợi chị mở mắt…'; }
  else if (f && !smiling){ ar = '☺'; tx = 'Chọc chị cười đi anh'; }
  else if (!f){ ar = '✓'; tx = 'Khung ổn, bấm chụp'; sub = faceReady ? 'chưa thấy mặt chị nên chưa tự chụp' : ''; }
  else { ar = '✓'; tx = CFG.auto ? 'Đẹp rồi, giữ yên' : 'Đẹp rồi, bấm chụp'; }
  if (!autoT) $('#hint').innerHTML = `<span class="ar">${ar}</span><span class="tx">${tx}${sub?`<small>${sub}</small>`:''}</span>`;
  $('#fixes').innerHTML = F.map(x=>`<span>Máy tự sửa: ${x.sh}</span>`).join('');
  $('#modeLbl').textContent = (CFG.mode==='auto' ? 'Tự nhận\n' : '') + MODES[mode];
  if (ok && !wasOk){ buzz(60); const vf = $('#vfw'); vf.classList.remove('pulse'); void vf.offsetWidth; vf.classList.add('pulse'); }
  wasOk = ok;
  const spoken = !ok ? R[0].lg : closed ? 'Đợi chị mở mắt nha' : (f && !smiling) ? 'Đẹp rồi, anh chọc cho chị cười đi' : '';
  if (spoken !== lastHint){ lastHint = spoken; clearTimeout(hintT); if (spoken) hintT = setTimeout(()=>say(spoken,false), 900); }
  /* tự chụp: khung xanh + (không thấy mặt hoặc mặt đang cười, mở mắt) giữ ~1,3 giây */
  const go = ok && CFG.auto && $('#resSheet').hidden && $('#setSheet').hidden && f && smiling && !closed;
  if (go){ if (!autoHold) autoHold = performance.now(); if (!autoT && performance.now() - autoHold > 700 && Date.now() > coolUntil) countdown(); }
  else { autoHold = 0; if (autoT){ clearTimeout(autoT); autoT = 0; } }
}
let coolUntil = 0;
function countdown(){
  let n = 3;
  const tick = () => {
    if (!autoT) return;
    if (n === 0){ autoT = 0; capture(true); return; }
    $('#hint').innerHTML = `<span class="ar">${n}</span><span class="tx">Giữ yên nha anh…</span>`;
    if (n===3) say('Cười lên nào!', true);
    n--; autoT = setTimeout(tick, 650);
  };
  autoT = setTimeout(tick, 10);
}

/* ---------- chụp 5 tấm, chọn tấm đẹp nhất, tự sửa, lưu ---------- */
function sharpness(cv){
  const t = document.createElement('canvas'); t.width = 90; t.height = 160; const x = t.getContext('2d', {willReadFrequently:true});
  x.drawImage(cv, 0, 0, 90, 160); const d = x.getImageData(0,0,90,160).data, g = new Float32Array(90*160);
  for (let i=0,p=0;p<g.length;i+=4,p++) g[p] = .299*d[i]+.587*d[i+1]+.114*d[i+2];
  let s=0,q=0,k=0; for (let y=1;y<159;y++) for (let X=1;X<89;X++){ const p=y*90+X, L=4*g[p]-g[p-1]-g[p+1]-g[p-90]-g[p+90]; s+=L; q+=L*L; k++; }
  return q/k-(s/k)**2;
}
function grabFrame(v){
  const c = cropRect(v), cv = document.createElement('canvas');
  cv.width = Math.round(c.w); cv.height = Math.round(c.h);
  cv.getContext('2d').drawImage(v, c.x, c.y, c.w, c.h, 0, 0, cv.width, cv.height);
  return cv;
}
const wait = ms => new Promise(r=>setTimeout(r, ms));
async function capture(auto){
  if (busy) return; busy = true;
  const v = $('#v'), I = evaluate(), R = reds(I);
  const fl = $('#flash'); fl.classList.add('on'); requestAnimationFrame(()=>requestAnimationFrame(()=>fl.classList.remove('on')));
  coolUntil = Date.now() + 4000;
  const shots = [];
  for (let i=0;i<5;i++){ const cv = grabFrame(v); const fc = detectFace(v, performance.now()); shots.push({cv, blink: fc ? fc.blink : 0, sharp: sharpness(cv)}); if (i<4) await wait(110); }
  const open = shots.filter(s=>s.blink < .5), pool = open.length ? open : shots;
  const best = pool.reduce((a,b)=> b.sharp > a.sharp ? b : a);
  const dropped = shots.length - open.length;
  if (R.length){
    busy = false;
    const raw = best.cv.toDataURL('image/jpeg', .92); saveImg(raw, 'goc');
    const env = R.every(r=>r.env), now = Date.now();
    if (env){ boom('pout|sun', 'Nhắc nhẹ thôi nè', R[0].lg, true); say('Đã chụp, nhưng ' + R[0].lg.toLowerCase(), false); }
    else if (now - lastScold > 30000){
      lastScold = now; const [ic, ln] = draw('s'+CFG.style, SCOLD());
      const lg = CFG.style ? R[0].lg.replace(/(^|\s)[Aa]nh(?=\s)/g,'$1ní') : R[0].lg;
      boom(ic, ln, lg); say(`${ln} ${lg}. Chụp lại cho em!`, true);
    } else { boom('side|#CHƯA ĐẸP', 'Chưa đẹp nha', R[0].lg, true); say(R[0].lg, false); }
    setThumb(raw);
    return;
  }
  /* tự sửa */
  const F = I.filter(x=>x.sev==='fix'), done = F.map(x=>x.sh);
  const out = fixImage(best.cv, F);
  if (CFG.beauty) done.push(['','Làm đẹp tự nhiên','Làm đẹp'][CFG.beauty]);
  const raw = best.cv.toDataURL('image/jpeg', .92), edited = out.toDataURL('image/jpeg', .92);
  saveImg(raw, 'goc'); lastUri = saveImg(edited, 'dep'); lastEdited = edited;
  setThumb(edited);
  $('#best').innerHTML = `<img alt="Tấm đẹp nhất" src="${edited}">`;
  $('#done').innerHTML = done.map(t=>`<span>${t}</span>`).join('') || '<span>Không cần sửa gì</span>';
  $('#pickNote').textContent = `Chọn từ 5 tấm vừa chụp${dropped?`, đã loại ${dropped} tấm nhắm mắt`:''}. Ảnh đẹp và bản gốc đã lưu vào thư viện ảnh, album "CamSoVo".`;
  const [gi, line] = draw('g'+CFG.style, GOOD()); $('#resIcon').innerHTML = sticker(gi, true); $('#resLine').textContent = line;
  $('#share').hidden = true; $('#resSheet').hidden = false; say(line, true);
  busy = false;
}
function fixImage(src, F){
  const W = src.width, H = src.height, out = document.createElement('canvas'); out.width = W; out.height = H;
  const x = out.getContext('2d');
  let rot = 0, crop = 1, cy = .5, cx = .5;
  if (F.some(f=>f.cat==='Nghiêng nhẹ')) rot = M.roll * Math.PI/180;
  if (F.some(f=>f.cat==='Khung lệch') && M.face){
    crop = .86; cx = Math.min(1-crop/2, Math.max(crop/2, M.face.cx));
    if (mode==='full'){ const feet = Math.min(1, M.face.top + M.face.h*7.2); cy = Math.min(1-crop/2, Math.max(crop/2, feet + .03 - crop/2)); }
    else cy = Math.min(1-crop/2, Math.max(crop/2, M.face.eyeY - crop/3 + crop/2));
  }
  if (rot) crop = Math.min(crop, 1/(Math.abs(Math.cos(rot)) + Math.abs(Math.sin(rot)) * W/H) * .98) || crop;
  const filt = []; if (F.some(f=>f.cat==='Thiếu sáng')) filt.push('brightness(1.35) contrast(1.05)');
  if (CFG.beauty===1) filt.push('brightness(1.05) saturate(1.1) contrast(1.02)');
  if (CFG.beauty===2) filt.push('brightness(1.1) saturate(1.18) contrast(1.04)');
  x.save(); x.filter = filt.join(' ') || 'none';
  x.translate(W/2, H/2); x.rotate(-rot); x.scale(1/crop, 1/crop);
  x.drawImage(src, -cx*W, -cy*H);
  x.restore();
  if (CFG.beauty){ /* mịn da nhẹ: chồng một lớp mờ rất mỏng */
    const t = document.createElement('canvas'); t.width = W; t.height = H; const tx = t.getContext('2d');
    tx.filter = `blur(${Math.round(W/300)}px)`; tx.drawImage(out, 0, 0);
    x.globalAlpha = CFG.beauty===2 ? .32 : .2; x.drawImage(t, 0, 0); x.globalAlpha = 1;
  }
  return out;
}
let lastUri = '', lastEdited = '';
function saveImg(dataUrl, tag){
  const name = 'CamSoVo_' + new Date().toISOString().replace(/[-:T]/g,'').slice(0,14) + '_' + tag + '.jpg';
  try { if (A) return A.savePhoto(dataUrl, name) || ''; } catch(e){}
  return '';
}
function setThumb(d){ $('#thumb').innerHTML = `<img alt="" src="${d}">`; }

/* ---------- cài đặt ---------- */
function opts(){
  const mk = (id, arr, cur, key) => { $(id).innerHTML = arr.map((t,i)=>`<button type="button" data-i="${i}" aria-pressed="${cur===i}">${t}</button>`).join(''); $(id).dataset.key = key; };
  mk('#oMode', ['Tự nhận','Toàn thân','Nửa người','Cận mặt'], ['auto','full','half','face'].indexOf(CFG.mode), 'mode');
  mk('#oVoice', ['Tự động','Giọng','Chữ'], CFG.vmode, 'vmode');
  mk('#oStyle', ['Dịu dàng','Hợp trend'], CFG.style, 'style');
  mk('#oBeauty', ['Tắt','Tự nhiên','Đẹp hơn'], CFG.beauty, 'beauty');
  mk('#oAuto', ['Bật','Tắt'], CFG.auto?0:1, 'auto');
}
$('#setBtn').addEventListener('click', ()=>{ opts(); $('#setSheet').hidden = false; });
$('#setClose').addEventListener('click', ()=>{ $('#setSheet').hidden = true; });
$('#setSheet').addEventListener('click', e=>{
  const b = e.target.closest('.opt button'); if (!b) return;
  const key = b.parentElement.dataset.key, i = +b.dataset.i;
  if (key==='mode') CFG.mode = ['auto','full','half','face'][i];
  else if (key==='auto') CFG.auto = i===0;
  else CFG[key] = i;
  if (key==='vmode' && !voiceOn()) hush();
  save(); opts();
});

/* ---------- nút ---------- */
$('#shutter').addEventListener('click', ()=>capture(false));
window.onVolumeShutter = () => { if ($('#resSheet').hidden && $('#setSheet').hidden) capture(false); };
$('#boom').addEventListener('click', ()=>{ $('#boom').hidden = true; });
$('#againBtn').addEventListener('click', ()=>{ $('#resSheet').hidden = true; coolUntil = Date.now() + 2500; });
$('#sendBtn').addEventListener('click', ()=>{ $('#share').hidden = false; });
$('#share').addEventListener('click', e=>{
  const b = e.target.closest('button'); if (!b) return;
  if (A && lastUri){ try { A.share(lastUri, b.dataset.s); } catch(err){} }
  else bubble('Ảnh đã lưu trong thư viện, anh mở Zalo/Facebook để gửi nha.');
});
$('#thumb').addEventListener('click', ()=>{ if ($('#best').innerHTML) $('#resSheet').hidden = false; });
$('#startBtn').addEventListener('click', startCamera);
window.onCameraPermission = ok => { if (ok) startCamera(); };

$('#startIcon').innerHTML = sticker('love|camera', true);
startCamera();
})();
