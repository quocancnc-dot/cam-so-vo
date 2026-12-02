/* Cam Sợ Vợ — 50 công thức chụp.
   Thang số giống app chỉnh ảnh trên điện thoại (−100…+100), riêng:
   ev = bù sáng camera (−2…+2), wb = nhiệt độ màu camera (K), iso/s = chỉ áp khi máy cho chỉnh tay.
   exp phơi sáng · bri độ sáng · con tương phản · vib độ rực · sat bão hòa · sharp độ nét
   hi vùng sáng · sh vùng tối · temp nhiệt độ (+ấm/−lạnh) · tint (+hồng/−xanh lá)
   fade bạc màu · grain hạt phim · vig tối góc · teal tông điện ảnh xanh-cam · mono đen trắng · stack ghép khung */
const RECIPE_GROUPS = ['Chân dung', 'Màu phim', 'Ngoài trời', 'Đêm & trong nhà', 'Đặc biệt'];
const RECIPES = [
  /* ---- Chân dung ---- */
  {id:'nhat',     g:0, name:'Trong trẻo kiểu Nhật', ev:.7,  wb:5000, exp:7,  bri:12, con:-8,  vib:10, sat:-5,  sharp:5,  hi:8,   sh:-10, temp:-12},
  {id:'han',      g:0, name:'Da sáng Hàn Quốc',     ev:.3,  exp:5,   bri:15, con:-10, vib:5,  sat:-8,  hi:-10, sh:15,  temp:3,  tint:4,  sharp:-5},
  {id:'am',       g:0, name:'Chân dung ấm áp',      ev:.3,  bri:8,   con:5,  vib:8,   hi:-10, sh:10,  temp:15},
  {id:'hong',     g:0, name:'Hồng phấn ngọt ngào',  bri:10, con:-5,  sat:-5, tint:10, temp:5,  fade:8},
  {id:'cdem',     g:0, name:'Chân dung đêm',        ev:.3,  exp:10,  con:5,  hi:-15, sh:25,  temp:-5, stack:1},
  {id:'mo',       g:0, name:'Ngược sáng mơ màng',   exp:10, bri:10,  con:-15, hi:-20, sh:25,  fade:12, temp:12},
  {id:'moc',      g:0, name:'Mộc tự nhiên',         con:5,  vib:5,   hi:-10, sh:10},
  {id:'sang',     g:0, name:'Sang trọng tương phản', ev:-.3, con:20,  sat:-10, hi:-15, sh:-10, sharp:10, vig:25},
  {id:'nau',      g:0, name:'Vintage nâu',          con:8,  sat:-20, temp:20, fade:15, grain:15, vig:20},
  {id:'bw',       g:0, name:'Đen trắng cổ điển',    mono:1, con:20,  hi:-10, sh:-5,  grain:10, sharp:10},
  {id:'bwm',      g:0, name:'Đen trắng mềm',        mono:1, con:-10, fade:10, bri:5},
  {id:'aodai',    g:0, name:'Áo dài ngày Tết',      vib:15, sat:5,   temp:8, tint:3, con:8,  hi:-10, sh:10},
  /* ---- Màu phim ---- */
  {id:'fuji',     g:1, name:'Màu phim Fuji',        ev:-.7, wb:4800, exp:-6, bri:-5, con:10, vib:8,  sat:10, sharp:5, hi:-5, sh:-15, temp:-10},
  {id:'portra',   g:1, name:'Phim Portra da đẹp',   ev:.3,  con:-5,  sat:-10, vib:5, hi:-10, sh:10, temp:12, tint:2, fade:6, grain:8},
  {id:'gold',     g:1, name:'Phim Gold nắng vàng',  con:10, sat:10,  temp:20, fade:5, grain:10},
  {id:'chrome',   g:1, name:'Classic Chrome',       con:15, sat:-15, vib:-5, hi:-5, sh:-10, temp:-5, grain:6},
  {id:'cine',     g:1, name:'Phim điện ảnh đêm',    con:10, hi:10,   temp:-15, tint:-5, grain:12, teal:30},
  {id:'superia',  g:1, name:'Superia xanh lá',      con:5,  sat:5,   temp:-5, tint:-8, grain:8},
  {id:'polaroid', g:1, name:'Polaroid',             con:-12, sat:-10, temp:10, fade:18, vig:20},
  {id:'ekta',     g:1, name:'Ektachrome trong xanh', con:10, vib:10, sat:15, temp:-10},
  {id:'bac',      g:1, name:'Phim bạc màu',         con:-15, sat:-20, temp:5, fade:25},
  {id:'retro',    g:1, name:'Retro thập niên 90',   con:12, sat:15,  temp:15, tint:5, grain:20, vig:15},
  /* ---- Ngoài trời ---- */
  {id:'troixanh', g:2, name:'Trời xanh mây trắng',  ev:-1,  wb:4000, exp:-15, bri:5, con:8, vib:5, sat:5, sharp:10, hi:-7, sh:3, temp:-7},
  {id:'hoanghon', g:2, name:'Hoàng hôn',            ev:-1,  wb:6200, exp:3, bri:12, con:7, vib:10, sat:14, sharp:7, hi:-18, sh:4, temp:22},
  {id:'rung',     g:2, name:'Tia nắng xuyên rừng',  exp:-10, bri:-20, con:20, vib:18, sat:20, sharp:4, hi:18, sh:8, temp:22},
  {id:'bien',     g:2, name:'Biển xanh',            con:8,  vib:15,  sat:10, hi:-15, sh:5, temp:-12},
  {id:'binhminh', g:2, name:'Bình minh hồng',       bri:8,  con:-5,  hi:-15, temp:10, tint:10},
  {id:'dong',     g:2, name:'Cánh đồng xanh',       con:8,  vib:20,  sat:8, tint:-5},
  {id:'thu',      g:2, name:'Mùa thu lá vàng',      con:10, vib:10,  sat:10, temp:18, tint:3},
  {id:'hoa',      g:2, name:'Hoa lá rực rỡ',        con:10, vib:25,  sat:15, sharp:10},
  {id:'hoian',    g:2, name:'Phố cổ Hội An',        con:10, sat:5,   temp:18, fade:5, vig:15},
  {id:'dalat',    g:2, name:'Sương sớm Đà Lạt',     bri:10, con:-18, sat:-10, temp:-8, fade:15},
  {id:'mua',      g:2, name:'Ngày mưa dịu',         con:-8, sat:-15, temp:-10, fade:8},
  {id:'nang',     g:2, name:'Trưa nắng gắt',        ev:-.7, con:-5,  vib:8, hi:-35, sh:20},
  {id:'nui',      g:2, name:'Núi rừng hùng vĩ',     con:18, vib:10,  sharp:15, hi:-20, sh:15},
  {id:'que',      g:2, name:'Đồng quê yên bình',    con:5,  vib:10,  temp:8, fade:5},
  /* ---- Đêm & trong nhà ---- */
  {id:'phodem',   g:3, name:'Phố đêm',              ev:-.7, wb:4500, s:100, exp:-5, bri:5, con:7, vib:8, sat:15, sharp:5, hi:-10, sh:-8, temp:-18},
  {id:'neon',     g:3, name:'Neon đêm',             con:15, sat:20,  temp:-20, tint:15},
  {id:'longden',  g:3, name:'Đèn lồng ấm',          sat:8,  hi:-15,  sh:15, temp:15},
  {id:'concert',  g:3, name:'Concert',              ev:-.3, s:60, exp:-10, bri:15, con:-10, vib:12, sat:10, sharp:6, hi:-15, sh:10, temp:10},
  {id:'sao',      g:3, name:'Bầu trời sao',         ev:-1,  wb:4800, exp:10, bri:10, con:6, vib:30, sat:8, sharp:15, sh:5, temp:-12, stack:1},
  {id:'cafe',     g:3, name:'Quán cà phê',          con:5,  sat:-5,  sh:10, temp:10, fade:8},
  {id:'denvang',  g:3, name:'Sửa ám đèn vàng',      sh:10,  temp:-25},
  {id:'tiec',     g:3, name:'Tiệc sinh nhật',       bri:10, vib:15,  sh:15, temp:8},
  /* ---- Đặc biệt ---- */
  {id:'doan',     g:4, name:'Món ăn ngon mắt',      con:8,  vib:15,  sat:10, sharp:15, sh:10, temp:10},
  {id:'thucung',  g:4, name:'Mèo cún dễ thương',    bri:8,  vib:10,  sharp:12, sh:10},
  {id:'toigian',  g:4, name:'Tối giản sạch sẽ',     bri:15, con:-10, sat:-20, hi:-5, fade:5},
  {id:'xanhcam',  g:4, name:'Điện ảnh xanh-cam',    con:15, sat:5,   teal:45},
  {id:'moody',    g:4, name:'Moody trầm tối',       ev:-.3, exp:-10, con:15, sat:-15, sh:-15, temp:-5, vig:30},
  {id:'he',       g:4, name:'Trong veo mùa hè',     bri:12, con:5,   vib:15, sharp:5, hi:-10, temp:-5}
];
const RECIPE_BY_ID = Object.fromEntries(RECIPES.map(r => [r.id, r]));

/* ---------- bộ máy chỉnh ảnh theo công thức ---------- */
const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/* Đổi WB (K) của công thức sang dịch nhiệt độ phần mềm khi camera không cho đặt K */
function wbToTemp(wb){ return wb ? Math.max(-40, Math.min(40, (wb - 5500) / 50)) : 0; }
function buildLUT(R, extraTemp){
  const ex = Math.pow(2, (R.exp || 0) / 100), br = (R.bri || 0) / 100 * .22, ct = 1 + (R.con || 0) / 100 * .8;
  const hi = (R.hi || 0) / 100, sh = (R.sh || 0) / 100, fade = (R.fade || 0) / 100;
  const t = ((R.temp || 0) + (extraTemp || 0)) / 100, ti = (R.tint || 0) / 100, teal = (R.teal || 0) / 100;
  const gain = [1 + .26*t + .07*ti, 1 + .03*t - .12*ti, 1 - .26*t + .07*ti];
  const L = [new Uint8ClampedArray(256), new Uint8ClampedArray(256), new Uint8ClampedArray(256)];
  for (let v = 0; v < 256; v++){
    let x = v / 255 * ex + br;
    x += hi * .22 * smooth(.45, 1, x) * (hi < 0 ? x : 1 - x);
    x += sh * .22 * (1 - smooth(0, .55, x)) * (sh < 0 ? x : 1 - x) * 2;
    x = (x - .5) * ct + .5;
    x = fade * .2 + x * (1 - fade * .2);
    for (let c = 0; c < 3; c++){
      let y = x * gain[c];
      if (teal){ const d = (x - .5) * 2; y += teal * .07 * (c === 0 ? d : c === 2 ? -d : -d * .3); }
      L[c][v] = Math.round(clamp01(y) * 255);
    }
  }
  return L;
}
/* Áp công thức lên ảnh (canvas). Xử lý theo điểm ảnh, có làm nét, hạt phim, tối góc. */
function applyRecipe(cv, R, opts){
  if (!R) return cv;
  opts = opts || {};
  const W = cv.width, H = cv.height, x = cv.getContext('2d', {willReadFrequently:true});
  const img = x.getImageData(0, 0, W, H), d = img.data;
  const L = buildLUT(R, opts.extraTemp), lr = L[0], lg = L[1], lb = L[2];
  const s = 1 + (R.sat || 0) / 100, vb = (R.vib || 0) / 100, mono = !!R.mono, grain = (R.grain || 0) * .5;
  let bd = null; const k = (R.sharp || 0) / 100 * 1.3;
  if (k){ const t = document.createElement('canvas'); t.width = W; t.height = H; const tx = t.getContext('2d', {willReadFrequently:true});
    const sw = Math.max(1, W >> 2), shh = Math.max(1, H >> 2), q = document.createElement('canvas'); q.width = sw; q.height = shh;
    q.getContext('2d').drawImage(cv, 0, 0, sw, shh); tx.imageSmoothingQuality = 'high'; tx.drawImage(q, 0, 0, W, H); bd = tx.getImageData(0, 0, W, H).data; }
  for (let i = 0; i < d.length; i += 4){
    let r = d[i], g = d[i+1], b = d[i+2];
    if (bd){ r += k * (r - bd[i]); g += k * (g - bd[i+1]); b += k * (b - bd[i+2]);
      r = r < 0 ? 0 : r > 255 ? 255 : r; g = g < 0 ? 0 : g > 255 ? 255 : g; b = b < 0 ? 0 : b > 255 ? 255 : b; }
    r = lr[r|0]; g = lg[g|0]; b = lb[b|0];
    const l = .299*r + .587*g + .114*b;
    if (mono){ r = g = b = l; }
    else if (s !== 1 || vb){
      const mx = r > g ? (r > b ? r : b) : (g > b ? g : b), mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
      const f = s * (1 + vb * (1 - (mx - mn) / 255));
      r = l + (r - l) * f; g = l + (g - l) * f; b = l + (b - l) * f;
    }
    if (grain){ const n = (Math.random() - .5) * grain; r += n; g += n; b += n; }
    d[i] = r; d[i+1] = g; d[i+2] = b;
  }
  x.putImageData(img, 0, 0);
  if (R.vig){
    const gr = x.createRadialGradient(W/2, H/2, Math.min(W, H) * .35, W/2, H/2, Math.hypot(W, H) / 2);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${(R.vig/100*.75).toFixed(2)})`);
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
  }
  return cv;
}
/* Xem trước gần đúng trên khung ngắm bằng bộ lọc của trình duyệt (nhẹ, chạy liên tục) */
function previewCSS(R, camEV){
  if (!R) return {filter:'none', warm:0, tint:0, vig:0};
  const evSoft = camEV ? 0 : (R.ev || 0) * 18;
  const bright = 1 + ((R.exp || 0) * .7 + (R.bri || 0) * .45 + evSoft + (R.sh || 0) * .15) / 100;
  const contrast = 1 + ((R.con || 0) * .6 - (R.fade || 0) * .4 + (R.hi || 0) * -.1) / 100;
  const sat = R.mono ? 0 : 1 + ((R.sat || 0) + (R.vib || 0) * .6) / 100;
  return {filter:`brightness(${bright.toFixed(2)}) contrast(${contrast.toFixed(2)}) saturate(${sat.toFixed(2)})`,
    warm: ((R.temp || 0) + wbToTemp(R.wb)) / 100, tint: (R.tint || 0) / 100, vig: (R.vig || 0) / 100, teal: (R.teal || 0) / 100};
}
/* Tự chọn công thức theo cảnh (dùng số đo khung ngắm) */
function autoRecipe(m){
  const t = m.rgbTop, a = m.rgb, face = !!m.face;
  const sky = t && t[2] > t[0] + 12 && t[2] >= t[1] - 4 && m.top > 120;
  const sunset = t && t[0] > t[2] + 35 && t[0] > t[1] + 10 && m.mean > 50;
  const green = a && a[1] > a[0] + 6 && a[1] > a[2] + 6;
  const warmIndoor = a && a[0] > a[2] + 30 && m.mean > 50 && m.mean < 150 && !sunset;
  const night = m.mean < 55, cityLights = night && m.hot > .015;
  const back = face && m.faceMean < 85 && m.top > 185;
  if (face){
    if (night) return 'cdem';
    if (back) return 'mo';
    if (sunset) return 'hoanghon';
    if (warmIndoor) return 'denvang';
    return 'nhat';
  }
  if (cityLights) return 'phodem';
  if (night) return 'cdem';
  if (sunset) return 'hoanghon';
  if (sky) return 'troixanh';
  if (warmIndoor) return 'denvang';
  if (green) return 'dong';
  return 'moc';
}
