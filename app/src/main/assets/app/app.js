/* Cam Sợ Vợ — camera thật: đo nghiêng, ánh sáng, kính bẩn, khuôn mặt; nhắc bằng giọng; tự chụp; tự sửa; chọn tấm đẹp nhất */
(() => {
'use strict';
const $ = s => document.querySelector(s);
const A = window.Android || null;                    /* cầu nối sang Android (giọng nói, lưu ảnh, chia sẻ...) */
const MODES = {full:'Toàn thân', half:'Nửa người', face:'Cận mặt'};

/* ---------- cài đặt (nhớ trong máy) ---------- */
const CFG = Object.assign({mode:'auto', vmode:0, style:1, beauty:1, auto:true, bokeh:1, recipe:'auto'}, load());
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
    setTimeout(()=>{ bubble('Nhớ lau ống kính phía sau trước khi chụp nha anh!'); say('Chào anh. Em cài máy xong rồi. Nhớ lau ống kính phía sau nha. Anh cứ giơ máy lên, em nhắc gì làm nấy, khung xanh là em tự chụp luôn.', true); }, 600);
  } catch(e){
    $('#start').hidden = false;
    $('#startMsg').textContent = 'Chưa mở được camera. Anh bấm "Mở camera" và chọn Cho phép. Nếu đã từ chối, vào Cài đặt điện thoại > Ứng dụng > Cam Sợ Vợ > Quyền > Camera.';
  }
}
/* tự cài thông số: giảm sáng nhẹ, lấy nét liên tục, zoom theo kiểu ảnh */
async function tune(){
  if (!track || !track.applyConstraints) return;
  const adv = {};
  if (caps.focusMode && caps.focusMode.includes('continuous')) adv.focusMode = 'continuous';
  if (caps.whiteBalanceMode && caps.whiteBalanceMode.includes('continuous')) adv.whiteBalanceMode = 'continuous';
  try { await track.applyConstraints({advanced:[adv]}); } catch(e){}
  recApplied = ''; camApply();
}
function specTable(){
  const st = track ? track.getSettings() : {};
  const rows = [
    ['Độ phân giải', st.width ? `${st.width} × ${st.height}` : 'tự động'],
    ['Zoom', caps.zoom ? `${caps.zoom.min}x – ${caps.zoom.max}x` : 'không hỗ trợ chỉnh'],
    ['Bù sáng', caps.exposureCompensation ? `${(+caps.exposureCompensation.min).toFixed(1)} đến +${(+caps.exposureCompensation.max).toFixed(1)} EV` : 'tự động'],
    ['Lấy nét', caps.focusMode ? caps.focusMode.join(', ') : 'tự động'],
    ['Đèn flash', caps.torch ? 'có' : 'không dùng'],
    ['Cân bằng trắng (K)', caps.colorTemperature ? `${caps.colorTemperature.min} – ${caps.colorTemperature.max}K` : 'tự động (công thức chỉnh màu sau khi chụp)'],
    ['ISO / tốc độ chỉnh tay', caps.exposureMode && caps.exposureMode.includes('manual') && caps.exposureTime ? 'có' : 'không (máy tự động)'],
    ['Đã tự cài', 'bù sáng theo công thức · lấy nét liên tục · chụp 3 tấm chọn 1 · xóa phông chân dung · ghép khung khi tối']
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
    /* dùng CPU để không tranh bộ xử lý đồ họa với camera (tránh treo hình) */
    try { faceLm = await mp.FaceLandmarker.createFromOptions(files, opts('CPU')); } catch(e){ faceLm = await mp.FaceLandmarker.createFromOptions(files, opts('GPU')); }
    faceReady = true;
    loadSeg(mp, files);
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
  let s=0, q=0, top=0, tn=0, cen=0, cn=0, hot=0; const ta=[0,0,0], aa=[0,0,0];
  for (let i=0,p=0;p<n;i+=4,p++){ const l = .299*d[i]+.587*d[i+1]+.114*d[i+2]; g[p]=l; s+=l; q+=l*l; if (l>235) hot++;
    aa[0]+=d[i]; aa[1]+=d[i+1]; aa[2]+=d[i+2];
    const y = (p/72)|0, x = p%72; if (y<32){top+=l;tn++; ta[0]+=d[i]; ta[1]+=d[i+1]; ta[2]+=d[i+2];} if (y>40&&y<90&&x>18&&x<54){cen+=l;cn++;} }
  M.rgbTop = ta.map(v=>v/tn); M.rgb = aa.map(v=>v/n); M.hot = hot/n;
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


/* ---------- công thức chụp: chọn, tự chọn theo cảnh, xem trước, cài vào camera ---------- */
let recId = 'moc', camEVok = false, camWBok = false, camManualOk = false, recApplied = '', recPend = '', recPendN = 0, recT = 0;
const curRecipe = () => RECIPE_BY_ID[recId];
function recLabel(){ return (CFG.recipe === 'auto' ? 'Tự động: ' : '') + curRecipe().name; }
function showPreview(){
  const p = previewCSS(curRecipe(), camEVok);
  $('#v').style.filter = p.filter;
  const w = $('#toneWarm'); w.style.background = p.warm >= 0 ? '#ff8a1e' : '#1e7bff'; w.style.opacity = Math.min(.45, Math.abs(p.warm) * .9).toFixed(2);
  const t = $('#toneTint'); t.style.background = p.tint >= 0 ? '#ff3b9a' : '#2ecc40'; t.style.opacity = Math.min(.35, Math.abs(p.tint) * .9).toFixed(2);
  $('#toneVig').style.opacity = Math.min(.9, p.vig * 1.6).toFixed(2);
  $('#recBtn').textContent = recLabel();
}
/* Cài thông số vào camera một lần mỗi khi đổi công thức (không chỉnh liên tục để tránh treo hình) */
async function camApply(){
  const R = curRecipe(); if (!track || !track.applyConstraints || recApplied === R.id) return;
  recApplied = R.id;
  const adv = {};
  if (caps.exposureCompensation){ const ec = caps.exposureCompensation; adv.exposureCompensation = Math.max(ec.min, Math.min(ec.max, R.ev != null ? R.ev : -0.3)); camEVok = true; }
  if (R.wb && caps.colorTemperature && caps.whiteBalanceMode && caps.whiteBalanceMode.includes('manual')){
    adv.whiteBalanceMode = 'manual'; adv.colorTemperature = Math.max(caps.colorTemperature.min, Math.min(caps.colorTemperature.max, R.wb)); camWBok = true;
  } else { camWBok = false; if (caps.whiteBalanceMode && caps.whiteBalanceMode.includes('continuous')) adv.whiteBalanceMode = 'continuous'; }
  /* ISO / tốc độ chỉ áp khi chọn tay công thức có ghi rõ và máy cho chỉnh tay */
  const manual = CFG.recipe !== 'auto' && (R.iso || R.s) && caps.exposureMode && caps.exposureMode.includes('manual') && caps.exposureTime;
  if (manual){ adv.exposureMode = 'manual'; if (R.s) adv.exposureTime = Math.max(caps.exposureTime.min, Math.min(caps.exposureTime.max, 10000 / R.s)); if (R.iso && caps.iso) adv.iso = Math.max(caps.iso.min, Math.min(caps.iso.max, R.iso)); camManualOk = true; }
  else { camManualOk = false; if (caps.exposureMode && caps.exposureMode.includes('continuous')) adv.exposureMode = 'continuous'; }
  try { await track.applyConstraints({advanced:[adv]}); } catch(e){ camEVok = false; camWBok = false; }
  showPreview();
}
function setRecipe(id, fromAuto){
  if (!RECIPE_BY_ID[id] || id === recId) return;
  recId = id; showPreview();
  clearTimeout(recT); recT = setTimeout(camApply, fromAuto ? 300 : 50);
}
/* Tự động: chỉ đổi khi cảnh mới giữ nguyên ~1,5 giây */
function autoPick(){
  if (CFG.recipe !== 'auto') return;
  const id = autoRecipe(M);
  if (id === recPend) recPendN++; else { recPend = id; recPendN = 1; }
  if (recPendN >= 7) setRecipe(id, true);
}
function recSheet(){
  const cur = CFG.recipe;
  $('#recList').innerHTML = `<button type="button" class="rc auto" data-id="auto" aria-pressed="${cur==='auto'}"><b>Tự động</b><span>Máy nhìn cảnh rồi tự chọn công thức hợp nhất</span></button>` +
    RECIPE_GROUPS.map((g, gi) => `<div class="lbl">${g}</div><div class="rgrid">` + RECIPES.filter(r => r.g === gi).map(r => {
      const p = previewCSS(r, false), sw = r.mono ? 'linear-gradient(135deg,#eee,#222)' : `linear-gradient(135deg, hsl(${200 - p.warm*160},${Math.round(40 + ((r.sat||0)+(r.vib||0))*.4)}%,${Math.round(55 + (r.bri||0)*.4 + (r.exp||0)*.3)}%), hsl(${30 + p.warm*20 + p.tint*-40},70%,${Math.round(45 - (r.con||0)*.3)}%))`;
      return `<button type="button" class="rc" data-id="${r.id}" aria-pressed="${cur===r.id}"><i style="background:${sw}"></i><b>${r.name}</b><span>${recSpec(r)}</span></button>`;
    }).join('') + '</div>').join('');
}
function recSpec(r){
  const a = [];
  if (r.ev != null) a.push(`EV ${r.ev > 0 ? '+' : ''}${r.ev}`);
  if (r.wb) a.push(`WB ${r.wb}K`);
  if (r.s) a.push(`S 1/${r.s}`);
  if (r.temp) a.push(`Nhiệt ${r.temp > 0 ? '+' : ''}${r.temp}`);
  if (r.con) a.push(`Tương phản ${r.con > 0 ? '+' : ''}${r.con}`);
  if (r.mono) a.push('Đen trắng');
  return a.slice(0, 3).join(' · ');
}

/* ---------- chấm: đỏ = phải nhắc, vàng = máy tự sửa ---------- */
/* có "độ trễ" (hysteresis) để lời nhắc không nhảy qua lại khi số đo dao động */
const HY = {tilt:false, high:false, halfOff:false, low:false};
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
    HY.tilt = HY.tilt ? at > 7 : at > 10;
    if (HY.tilt) red('Máy nghiêng','↻','Xoay máy thẳng lại','Máy nghiêng nhiều quá, anh xoay cho thẳng lại');
    else if (at > 2) fix('Nghiêng nhẹ',`Tự xoay thẳng ${at.toFixed(0)}°`);
    HY.high = mode==='full' && (HY.high ? M.pitch > 6 : M.pitch > 12);
    if (HY.high) red('Cầm máy cao','↓','Hạ máy xuống','Anh hạ máy xuống ngang hông, ngửa nhẹ lên cho chân chị dài ra');
    HY.halfOff = mode==='half' && (HY.halfOff ? Math.abs(M.pitch) > 14 : Math.abs(M.pitch) > 20);
    if (HY.halfOff) red('Cầm máy lệch', M.pitch>0?'↓':'↑', M.pitch>0?'Hạ máy xuống':'Nâng máy lên', M.pitch>0?'Anh hạ máy xuống ngang ngực chị':'Anh nâng máy lên ngang ngực chị');
    HY.low = mode==='face' && (HY.low ? M.pitch < -10 : M.pitch < -16);
    if (HY.low) red('Chụp từ dưới lên','↑','Nâng máy lên','Anh nâng máy lên ngang mắt chị, đừng chụp từ dưới lên');
  }
  if (f){
    if (f.top < 0.01) red('Đầu chạm mép','↑','Chĩa máy lên','Đầu chị sát mép trên, anh chĩa máy lên chút');
    else if (mode==='full'){
      const feet = f.top + f.h*7.2;
      if (feet > 1.05) red('Cắt mất chân','↡','Lùi ra 1 bước','Đang cắt mất chân chị, anh lùi ra một bước');
      else if (f.h < .028) red('Đứng xa','↟','Tiến lại 1 bước','Chị nhỏ quá, anh tiến lại gần một bước');
      else if (feet < .8 || f.h < .04) fix('Khung lệch','Tự cắt khung');
    } else if (f.eyeY < .25 || f.eyeY > .45) fix('Khung lệch','Tự căn mắt 1/3');
  }
  return I;
}
const reds = I => I.filter(x=>x.sev==='red');

/* ---------- vòng lặp ---------- */
/* Lời nhắc chỉ đổi khi tình trạng giữ nguyên ~0,7 giây; giọng chỉ đọc đúng dòng đang hiện,
   cách nhau ít nhất 3,5 giây, và im khi đang có cảnh báo, đang đếm, đang xem ảnh. */
let shownKey = '', pendKey = '', pendN = 0, spokenKey = '', lastSpeak = 0, voiceHoldUntil = 0, hintT = 0;
let faceTick = 0, wasOk = false, autoT = 0, autoHold = 0, coolUntil = 0;
const paused = () => busy || !$('#resSheet').hidden || !$('#setSheet').hidden || !$('#recSheet').hidden || !$('#boom').hidden;
function loop(){
  const v = $('#v'); let tick = 0;
  const step = ts => {
    requestAnimationFrame(step);
    if (!v.videoWidth || ts - tick < 220) return;
    tick = ts;
    if (paused()){ stopAuto(); clearTimeout(hintT); return; }
    try {
      if ((faceTick = (faceTick+1)%2) === 0 || !faceReady) M.face = detectFace(v, performance.now());
      measure(v);
      render(evaluate());
      autoPick();
    } catch(e){ /* bỏ qua một nhịp lỗi, không để treo */ }
  };
  requestAnimationFrame(step);
}
function view(I){
  const R = reds(I), f = M.face, ok = !R.length;
  const closed = f && f.blink > .5, smiling = f && f.smile > .3;
  if (!ok) return {key:'r:'+R[0].cat, ok, ar:R[0].ar, tx:R[0].sh, sub: R.length>1 ? `còn ${R.length-1} việc nữa` : '', say:R[0].lg};
  if (closed) return {key:'closed', ok, ar:'◔', tx:'Đợi chị mở mắt…', sub:'', say:'Đợi chị mở mắt nha'};
  /* khung đạt là tự chụp luôn, không bắt buộc phải thấy mặt hay phải cười */
  return {key:'go', ok, ar:'✓', tx: CFG.auto ? 'Đẹp rồi, giữ yên' : 'Đẹp rồi, bấm chụp', sub: CFG.auto && f && !smiling ? 'cười lên một chút càng đẹp' : '', say:''};
}
let shown = null;
function render(I){
  const vw = view(I), F = I.filter(x=>x.sev==='fix');
  const lv = $('#level'); lv.style.transform = `rotate(${(-M.roll).toFixed(1)}deg)`; lv.classList.toggle('ok', Math.abs(M.roll) <= 2);
  /* chống nhảy: chỉ đổi lời nhắc khi giữ nguyên 3 nhịp liên tiếp */
  if (vw.key === pendKey) pendN++; else { pendKey = vw.key; pendN = 1; }
  if (!shown || (pendN >= 3 && vw.key !== shownKey)){ shown = vw; shownKey = vw.key; }
  else if (vw.key === shownKey) shown = vw;
  const ok = shown.ok;
  $('#vfw').classList.toggle('ok', ok); $('#shutter').classList.toggle('ok', ok);
  if (!autoT) $('#hint').innerHTML = `<span class="ar">${shown.ar}</span><span class="tx">${shown.tx}${shown.sub?`<small>${shown.sub}</small>`:''}</span>`;
  $('#fixes').innerHTML = F.map(x=>`<span>Máy tự sửa: ${x.sh}</span>`).join('');
  $('#modeLbl').textContent = (CFG.mode==='auto' ? 'Tự nhận\n' : '') + MODES[mode];
  if (ok && !wasOk){ buzz(60); const vf = $('#vfw'); vf.classList.remove('pulse'); void vf.offsetWidth; vf.classList.add('pulse'); }
  wasOk = ok;
  /* giọng: đọc đúng dòng đang hiện, sau khi dòng đó đứng yên 1 giây */
  if (shownKey !== spokenKey){
    clearTimeout(hintT);
    const k = shownKey, text = shown.say;
    hintT = setTimeout(()=>{
      if (k !== shownKey || paused() || autoT) return;
      const now = Date.now();
      if (now < voiceHoldUntil || now - lastSpeak < 3500){ spokenKey = ''; return; }
      spokenKey = k; if (text){ lastSpeak = now; say(text, false); }
    }, 1000);
  }
  /* tự chụp: khung xanh giữ yên ~0,7 giây là chụp (chỉ chờ khi đang nhắm mắt) */
  const go = ok && shownKey === 'go' && CFG.auto;
  if (go){ if (!autoHold) autoHold = performance.now(); if (!autoT && performance.now() - autoHold > 700 && Date.now() > coolUntil) countdown(); }
  else { autoHold = 0; stopAuto(); }
}
function stopAuto(){ if (autoT){ clearTimeout(autoT); autoT = 0; } }
function countdown(){
  let n = 3; clearTimeout(hintT); voiceHoldUntil = Date.now() + 2500;
  const tick = () => {
    if (!autoT) return;
    if (n === 0){ autoT = 0; capture(true); return; }
    $('#hint').innerHTML = `<span class="ar">${n}</span><span class="tx">Giữ yên nha anh…</span>`;
    if (n===3) say('Cười lên nào!', true);
    n--; autoT = setTimeout(tick, 650);
  };
  autoT = setTimeout(tick, 10);
}


/* ---------- chân dung: xóa phông bằng tách người khỏi nền, chụp đêm ghép nhiều khung, đánh sáng mặt ---------- */
let seg = null;
async function loadSeg(mp, files){
  try {
    seg = await mp.ImageSegmenter.createFromOptions(files, {
      baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite', delegate:'CPU'},
      runningMode:'IMAGE', outputCategoryMask:true, outputConfidenceMasks:false});
  } catch(e){ seg = null; }
}
/* làm mờ rẻ: thu nhỏ rồi phóng lại vài lần (không dùng bộ lọc blur nặng) */
function cheapBlur(src, factor){
  const W = src.width, H = src.height;
  const a = document.createElement('canvas'); a.width = Math.max(1, Math.round(W/factor)); a.height = Math.max(1, Math.round(H/factor));
  const ax = a.getContext('2d'); ax.imageSmoothingEnabled = true; ax.imageSmoothingQuality = 'high'; ax.drawImage(src, 0, 0, a.width, a.height);
  const b = document.createElement('canvas'); b.width = Math.max(1, Math.round(a.width/2)); b.height = Math.max(1, Math.round(a.height/2));
  const bx = b.getContext('2d'); bx.imageSmoothingQuality = 'high'; bx.drawImage(a, 0, 0, b.width, b.height);
  ax.clearRect(0, 0, a.width, a.height); ax.drawImage(b, 0, 0, a.width, a.height);
  const o = document.createElement('canvas'); o.width = W; o.height = H;
  const ox = o.getContext('2d'); ox.imageSmoothingEnabled = true; ox.imageSmoothingQuality = 'high'; ox.drawImage(a, 0, 0, W, H);
  return o;
}
/* Xóa phông: giữ nét người (tóc, mặt, da, quần áo), làm mờ nền. Trả về null nếu không tách được người. */
function bokeh(img){
  if (!seg) return null;
  let res; try { res = seg.segment(img); } catch(e){ return null; }
  const m = res && res.categoryMask; if (!m) return null;
  const mw = m.width, mh = m.height, d = m.getAsUint8Array();
  const mc = document.createElement('canvas'); mc.width = mw; mc.height = mh;
  const mx = mc.getContext('2d'), id = mx.createImageData(mw, mh);
  let person = 0;
  for (let i=0;i<d.length;i++){ const on = d[i] !== 0; if (on) person++; id.data[i*4+3] = on ? 255 : 0; }
  try { m.close(); } catch(e){}
  const share = person / d.length;
  if (share < .03 || share > .85) return null;
  mx.putImageData(id, 0, 0);
  const W = img.width, H = img.height;
  /* mặt nạ phóng to có làm mềm mép để viền tóc tự nhiên */
  const mask = document.createElement('canvas'); mask.width = W; mask.height = H;
  const kx = mask.getContext('2d'); kx.imageSmoothingEnabled = true; kx.imageSmoothingQuality = 'high'; kx.drawImage(cheapBlur(mc, 1.6), 0, 0, W, H);
  const person2 = document.createElement('canvas'); person2.width = W; person2.height = H;
  const px = person2.getContext('2d'); px.drawImage(img, 0, 0); px.globalCompositeOperation = 'destination-in'; px.drawImage(mask, 0, 0);
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const ox = out.getContext('2d'); ox.drawImage(cheapBlur(img, 14), 0, 0); ox.drawImage(person2, 0, 0);
  return out;
}
/* Chụp đêm: căn thẳng các khung theo nhau rồi ghép trung bình để bớt nhiễu hạt */
function grayTiny(cv){ const t = document.createElement('canvas'); t.width = 90; t.height = 160; const x = t.getContext('2d', {willReadFrequently:true}); x.drawImage(cv, 0, 0, 90, 160); const d = x.getImageData(0,0,90,160).data, g = new Float32Array(90*160); for (let i=0,p=0;p<g.length;i+=4,p++) g[p] = d[i]+d[i+1]+d[i+2]; return g; }
function shiftOf(a, b){
  let best = [0,0], bs = Infinity;
  for (let dy=-4; dy<=4; dy++) for (let dx=-4; dx<=4; dx++){
    let s = 0; for (let y=20; y<140; y+=2) for (let x=12; x<78; x+=2) s += Math.abs(a[y*90+x] - b[(y+dy)*90+x+dx]);
    if (s < bs){ bs = s; best = [dx, dy]; }
  }
  return best;
}
function stack(frames){
  const base = frames[0], W = base.width, H = base.height, g0 = grayTiny(base);
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const x = out.getContext('2d'); x.drawImage(base, 0, 0);
  frames.slice(1).forEach((f, i) => {
    const [dx, dy] = shiftOf(g0, grayTiny(f));
    x.globalAlpha = 1/(i+2); x.drawImage(f, -dx*W/90, -dy*H/160);
  });
  x.globalAlpha = 1;
  return out;
}
/* Đánh sáng mặt nhẹ khi mặt tối hơn nền (như đèn hắt sáng của thợ chụp) */
function faceLight(cv, face){
  if (!face) return;
  const W = cv.width, H = cv.height, x = cv.getContext('2d');
  const cx = face.cx*W, cy = (face.top + face.h*.55)*H, r = Math.max(face.h*H*1.1, 40);
  const g = x.createRadialGradient(cx, cy, r*.1, cx, cy, r);
  g.addColorStop(0, 'rgba(255,240,225,.38)'); g.addColorStop(1, 'rgba(255,240,225,0)');
  x.save(); x.globalCompositeOperation = 'soft-light'; x.fillStyle = g; x.fillRect(0, 0, W, H); x.restore();
}

/* ---------- chụp 3 tấm, chọn tấm đẹp nhất, tự sửa, lưu ---------- */
function sharpness(cv){
  const t = document.createElement('canvas'); t.width = 90; t.height = 160; const x = t.getContext('2d', {willReadFrequently:true});
  x.drawImage(cv, 0, 0, 90, 160); const d = x.getImageData(0,0,90,160).data, g = new Float32Array(90*160);
  for (let i=0,p=0;p<g.length;i+=4,p++) g[p] = .299*d[i]+.587*d[i+1]+.114*d[i+2];
  let s=0,q=0,k=0; for (let y=1;y<159;y++) for (let X=1;X<89;X++){ const p=y*90+X, L=4*g[p]-g[p-1]-g[p+1]-g[p-90]-g[p+90]; s+=L; q+=L*L; k++; }
  return q/k-(s/k)**2;
}
/* ảnh chụp tối đa 1440 × 2560 để máy xử lý nhanh, không treo */
function grabFrame(v){
  const c = cropRect(v), k = Math.min(1, 2560 / c.h), cv = document.createElement('canvas');
  cv.width = Math.round(c.w*k); cv.height = Math.round(c.h*k);
  cv.getContext('2d').drawImage(v, c.x, c.y, c.w, c.h, 0, 0, cv.width, cv.height);
  return cv;
}
const wait = ms => new Promise(r=>setTimeout(r, ms));
const nextFrame = () => new Promise(r=>requestAnimationFrame(()=>setTimeout(r, 0)));
const toJpeg = cv => new Promise(res => {
  if (!cv.toBlob) return res(cv.toDataURL('image/jpeg', .9));
  cv.toBlob(b => { if (!b) return res(cv.toDataURL('image/jpeg', .9)); const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(cv.toDataURL('image/jpeg', .9)); r.readAsDataURL(b); }, 'image/jpeg', .9);
});
/* Ảnh tĩnh độ phân giải đầy đủ của camera (takePhoto) thay cho ảnh cắt từ video.
   Cắt đúng khung 9:16 như khung ngắm; xoay nếu ảnh trả về nằm ngang. */
let imgCap = null;
async function stillPhoto(v){
  try {
    if (!('ImageCapture' in window) || !track) return null;
    imgCap = imgCap || new ImageCapture(track);
    const shot = imgCap.takePhoto().catch(()=>null);
    const blob = await Promise.race([shot, wait(3500).then(()=>null)]);
    if (!blob) return null;
    const bmp = await createImageBitmap(blob);
    const W = bmp.width, H = bmp.height, rotate = (v.videoWidth < v.videoHeight) !== (W < H);
    const sw = rotate ? H : W, sh = rotate ? W : H, r = 9/16;
    let cw, ch; if (sw/sh > r){ ch = sh; cw = ch*r; } else { cw = sw; ch = cw/r; }
    const k = Math.min(1, 3200/ch), cv = document.createElement('canvas');
    cv.width = Math.round(cw*k); cv.height = Math.round(ch*k);
    const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high';
    x.save(); x.scale(k, k); x.translate(-(sw-cw)/2, -(sh-ch)/2);
    if (rotate){ x.translate(sw, 0); x.rotate(Math.PI/2); }
    x.drawImage(bmp, 0, 0); x.restore();
    if (bmp.close) bmp.close();
    return cv;
  } catch(e){ return null; }
}
function working(on){ $('#hint').innerHTML = on ? '<span class="ar">…</span><span class="tx">Đang lưu ảnh…</span>' : $('#hint').innerHTML; }
async function capture(auto){
  if (busy) return; busy = true; stopAuto(); clearTimeout(hintT);
  try {
    const v = $('#v'), I = evaluate(), R = reds(I), faceNow = M.face;
    const fl = $('#flash'); fl.classList.add('on'); requestAnimationFrame(()=>requestAnimationFrame(()=>fl.classList.remove('on')));
    coolUntil = Date.now() + 4000;
    const shots = [];
    for (let i=0;i<3;i++){
      const fc = faceReady ? detectFace(v, performance.now()) : null;
      const cv = grabFrame(v);
      shots.push({cv, blink: fc ? fc.blink : 0, sharp: sharpness(cv)});
      if (i<2) await wait(140);
    }
    working(true); await nextFrame();
    const open = shots.filter(s=>s.blink < .5), pool = open.length ? open : shots;
    const best = pool.reduce((a,b)=> b.sharp > a.sharp ? b : a);
    const dropped = shots.length - open.length;
    if (R.length){
      const raw = await toJpeg(best.cv); saveImg(raw, 'goc'); setThumb(raw);
      voiceHoldUntil = Date.now() + 5000;
      const env = R.every(r=>r.env), now = Date.now();
      if (env){ boom('pout|sun', 'Nhắc nhẹ thôi nè', R[0].lg, true); say('Đã chụp, nhưng ' + R[0].lg.charAt(0).toLowerCase() + R[0].lg.slice(1), false); }
      else if (now - lastScold > 30000){
        lastScold = now; const [ic, ln] = draw('s'+CFG.style, SCOLD());
        const lg = CFG.style ? R[0].lg.replace(/(^|\s)[Aa]nh(?=\s)/g,'$1ní') : R[0].lg;
        boom(ic, ln, lg); say(`${ln} ${lg}. Chụp lại cho em!`, true);
      } else { boom('side|#CHƯA ĐẸP', 'Chưa đẹp nha', R[0].lg, true); say(R[0].lg, false); }
      return;
    }
    const F = I.filter(x=>x.sev==='fix'), done = F.map(x=>x.sh);
    let base = best.cv;
    const dark = F.some(f=>f.cat==='Thiếu sáng');
    /* đủ sáng: lấy ảnh tĩnh nét nhất của camera (máy 200MP như Z Fold7 nét hơn hẳn ảnh cắt từ video) */
    if (!dark && !(best.blink >= .5)){ const hi = await stillPhoto(v); if (hi){ base = hi; done.push('Ảnh gốc độ phân giải cao'); } }
    if (dark || (curRecipe().stack && M.mean < 70)){ base = stack([best.cv].concat(shots.filter(s=>s!==best).map(s=>s.cv))); done.push('Ghép 3 khung bớt nhiễu'); await nextFrame(); }
    const orig = base;
    if (CFG.bokeh && (mode==='half' || mode==='face' || faceNow)){ const b = bokeh(base); if (b){ base = b; done.push('Xóa phông'); } await nextFrame(); }
    const out = fixImage(base, F, faceNow);
    const RC = curRecipe(); await nextFrame();
    applyRecipe(out, RC, {extraTemp: camWBok ? 0 : wbToTemp(RC.wb)}); done.push('Công thức: ' + RC.name);
    if (faceNow && M.faceMean < 110){ faceLight(out, faceNow); done.push('Đánh sáng mặt'); }
    if (CFG.beauty) done.push(['','Làm đẹp tự nhiên','Làm đẹp'][CFG.beauty]);
    await nextFrame();
    const edited = await toJpeg(out);
    lastUri = saveImg(edited, 'dep'); lastEdited = edited; setThumb(edited);
    await nextFrame();
    const raw = await toJpeg(orig); saveImg(raw, 'goc');
    $('#best').innerHTML = `<img alt="Tấm đẹp nhất" src="${edited}">`;
    $('#done').innerHTML = done.map(t=>`<span>${t}</span>`).join('') || '<span>Không cần sửa gì</span>';
    $('#pickNote').textContent = `Chọn từ 3 tấm vừa chụp${dropped?`, đã loại ${dropped} tấm nhắm mắt`:''}. Ảnh đẹp và bản gốc đã lưu vào thư viện ảnh, album "CamSoVo".`;
    const [gi, line] = draw('g'+CFG.style, GOOD()); $('#resIcon').innerHTML = sticker(gi, true); $('#resLine').textContent = line;
    $('#share').hidden = true; $('#resSheet').hidden = false;
    voiceHoldUntil = Date.now() + 5000; say(line, true);
  } catch(e){
    bubble('Chưa lưu được ảnh, anh chụp lại giúp em nha.');
  } finally {
    busy = false; shownKey = ''; spokenKey = ''; pendKey = '';
  }
}
function fixImage(src, F, face){
  const W = src.width, H = src.height, out = document.createElement('canvas'); out.width = W; out.height = H;
  const x = out.getContext('2d');
  let rot = 0, crop = 1, cy = .5, cx = .5;
  if (F.some(f=>f.cat==='Nghiêng nhẹ')) rot = M.roll * Math.PI/180;
  if (F.some(f=>f.cat==='Khung lệch') && face){
    crop = .86; cx = Math.min(1-crop/2, Math.max(crop/2, face.cx));
    if (mode==='full'){ const feet = Math.min(1, face.top + face.h*7.2); cy = Math.min(1-crop/2, Math.max(crop/2, feet + .03 - crop/2)); }
    else cy = Math.min(1-crop/2, Math.max(crop/2, face.eyeY - crop/3 + crop/2));
  }
  if (rot) crop = Math.min(crop, 1/(Math.abs(Math.cos(rot)) + Math.abs(Math.sin(rot)) * W/H) * .98) || crop;
  const filt = []; if (F.some(f=>f.cat==='Thiếu sáng')) filt.push('brightness(1.35) contrast(1.05)');
  if (CFG.beauty===1) filt.push('brightness(1.05) saturate(1.1) contrast(1.02)');
  if (CFG.beauty===2) filt.push('brightness(1.1) saturate(1.18) contrast(1.04)');
  x.save(); if (filt.length) x.filter = filt.join(' ');
  x.translate(W/2, H/2); x.rotate(-rot); x.scale(1/crop, 1/crop);
  x.drawImage(src, -cx*W, -cy*H);
  x.restore();
  if (CFG.beauty){
    /* mịn da nhẹ: thu nhỏ 1/6 rồi phóng lại (làm mờ rẻ, không dùng bộ lọc blur nặng), phủ mỏng */
    const sw = Math.max(1, Math.round(W/6)), sh = Math.max(1, Math.round(H/6));
    const t = document.createElement('canvas'); t.width = sw; t.height = sh;
    t.getContext('2d').drawImage(out, 0, 0, sw, sh);
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.globalAlpha = CFG.beauty===2 ? .28 : .16; x.drawImage(t, 0, 0, W, H); x.globalAlpha = 1;
  }
  return out;
}
let lastUri = '', lastEdited = '';
function saveImg(dataUrl, tag){
  const name = 'CamSoVo_' + new Date().toISOString().replace(/[-:T.Z]/g,'').slice(0,17) + '_' + tag + '.jpg';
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
  mk('#oBokeh', ['Tự động','Tắt'], CFG.bokeh?0:1, 'bokeh');
  mk('#oAuto', ['Bật','Tắt'], CFG.auto?0:1, 'auto');
}
$('#setBtn').addEventListener('click', ()=>{ opts(); $('#setSheet').hidden = false; });
$('#recBtn').addEventListener('click', ()=>{ recSheet(); $('#recSheet').hidden = false; });
$('#recClose').addEventListener('click', ()=>{ $('#recSheet').hidden = true; });
$('#recList').addEventListener('click', e=>{
  const b = e.target.closest('.rc'); if (!b) return;
  CFG.recipe = b.dataset.id; save();
  if (CFG.recipe === 'auto'){ recPend = ''; recPendN = 0; const id = autoRecipe(M); recId = ''; setRecipe(id, true); }
  else setRecipe(CFG.recipe, false);
  $('#recSheet').hidden = true; bubble('Công thức: ' + recLabel());
});
$('#setClose').addEventListener('click', ()=>{ $('#setSheet').hidden = true; });
$('#setSheet').addEventListener('click', e=>{
  const b = e.target.closest('.opt button'); if (!b) return;
  const key = b.parentElement.dataset.key, i = +b.dataset.i;
  if (key==='mode') CFG.mode = ['auto','full','half','face'][i];
  else if (key==='auto') CFG.auto = i===0;
  else if (key==='bokeh') CFG.bokeh = i===0 ? 1 : 0;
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
recId = CFG.recipe !== 'auto' && RECIPE_BY_ID[CFG.recipe] ? CFG.recipe : 'moc'; showPreview();
startCamera();
})();
