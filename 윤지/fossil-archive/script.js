/* =============================================================
   THE FOSSIL ARCHIVE — script.js
   흐름: INTRO → EXCAVATION → RESULT
   입력: MediaPipe Hands(웹캠 손끝) / 실패 시 마우스·터치 드래그로 폴백
   발굴: rockCanvas(흙 레이어)를 지우면 아래 fossilCanvas(초크 화석)가 드러남
   ============================================================= */
'use strict';

/* =============================================================
   1. 화석 데이터 + 초크 스케치 드로잉
   -------------------------------------------------------------
   각 화석은 draw(ctx) 함수를 가지며, 1000×600 좌표계 안에 그립니다.
   (caller 가 캔버스 크기에 맞춰 scale/translate 를 먼저 적용합니다.)

   ▸ 나중에 실제 화석 이미지로 교체하려면:
       draw 함수 대신 image: "path/to/fossil.png" 필드를 추가하고,
       renderFossil() 이 image 가 있으면 그 이미지를 그리도록 이미 분기해 두었습니다.
   ============================================================= */

/* --- 초크 선 스타일 (흰 분필 느낌 + 은은한 halo) --- */
function chalkStyle(ctx) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(233,238,246,0.92)';
  ctx.fillStyle = 'rgba(233,238,246,0.92)';
  ctx.lineWidth = 2.4;
  ctx.shadowColor = 'rgba(150,180,220,0.35)';
  ctx.shadowBlur = 7;
}

/* --- 부드러운 곡선(점 배열을 지나는 스플라인) --- */
function curve(ctx, pts, close) {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const xc = (pts[i][0] + pts[i + 1][0]) / 2;
    const yc = (pts[i][1] + pts[i + 1][1]) / 2;
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], xc, yc);
  }
  const n = pts.length - 1;
  ctx.quadraticCurveTo(pts[n][0], pts[n][1], pts[n][0], pts[n][1]);
  if (close) ctx.closePath();
  ctx.stroke();
}
/* --- 직선 뼈대 (점들을 직선으로 연결) --- */
function seg(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
}
/* --- 타원(눈구멍/관절) --- */
function ell(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
}
/* --- 갈비뼈 한 대 --- */
function rib(ctx, x, y, len, sway) {
  curve(ctx, [[x, y], [x + sway * 0.5, y + len * 0.55], [x + sway, y + len]]);
}

/* ── 티라노사우루스 (측면, 머리 왼쪽) ── */
function drawTyrannosaurus(ctx) {
  // 척추(목→등→엉덩이→꼬리)
  const spine = [[300, 250], [360, 236], [450, 228], [560, 224], [650, 236], [720, 268], [800, 320], [880, 380], [960, 430]];
  curve(ctx, spine);
  // 꼬리 아랫선(두께감)
  curve(ctx, [[655, 262], [730, 300], [810, 352], [890, 408], [958, 448]]);

  // 두개골 (왼쪽으로 뻗은 큰 턱)
  curve(ctx, [[320, 250], [300, 210], [240, 196], [168, 222], [150, 262], [190, 288], [300, 300], [330, 300]], true);
  ell(ctx, 262, 250, 15, 11);            // 눈구멍
  seg(ctx, [[168, 268], [300, 276]]);    // 아래턱 라인
  ctx.beginPath(); ctx.arc(196, 236, 4, 0, 7); ctx.fill(); // 콧구멍
  // 이빨
  const teeth = [180, 205, 230, 255, 280];
  ctx.lineWidth = 1.4;
  teeth.forEach((tx) => seg(ctx, [[tx, 278], [tx + 6, 292]]));
  ctx.lineWidth = 2.4;

  // 갈비뼈
  for (let i = 0; i < 6; i++) {
    const x = 430 + i * 42;
    rib(ctx, x, 250 + i * 2, 150 - i * 8, -34 + i * 3);
  }
  // 골반 링
  ell(ctx, 690, 268, 30, 20);

  // 뒷다리 (근측)
  seg(ctx, [[690, 278], [636, 380], [672, 470], [628, 540]]);
  seg(ctx, [[628, 540], [590, 552]]);    // 발가락
  seg(ctx, [[628, 540], [660, 556]]);
  seg(ctx, [[672, 470], [706, 480]]);
  // 뒷다리 (원측, 흐리게)
  ctx.save(); ctx.globalAlpha = 0.5;
  seg(ctx, [[712, 282], [676, 384], [712, 468], [676, 534]]);
  ctx.restore();

  // 작은 앞다리
  seg(ctx, [[452, 322], [470, 372], [456, 398]]);
  seg(ctx, [[456, 398], [446, 410]]);
  seg(ctx, [[456, 398], [466, 412]]);
}

/* ── 트리케라톱스 (측면, 큰 프릴 + 뿔, 머리 왼쪽) ── */
function drawTriceratops(ctx) {
  // 등 라인
  curve(ctx, [[430, 250], [520, 240], [620, 244], [720, 262], [810, 296], [864, 340]]);
  // 배 라인
  curve(ctx, [[430, 470], [560, 500], [700, 496], [800, 452]]);
  // 짧은 꼬리
  curve(ctx, [[810, 300], [872, 320], [910, 360]]);

  // 큰 프릴(목주름 방패)
  curve(ctx, [[430, 252], [372, 176], [312, 168], [286, 236], [300, 340], [360, 384], [430, 372]]);
  // 프릴 안쪽 곡선
  curve(ctx, [[360, 236], [346, 300], [372, 356]]);

  // 두개골 + 부리
  curve(ctx, [[430, 300], [300, 300], [210, 320], [150, 344], [150, 372], [214, 380], [320, 372], [430, 372]]);
  curve(ctx, [[150, 344], [130, 360], [150, 372]]);   // 부리 끝
  ell(ctx, 300, 330, 13, 10);                          // 눈구멍

  // 뿔: 이마 큰 뿔 2, 코 작은 뿔 1
  seg(ctx, [[318, 300], [250, 214], [214, 176]]);      // 위 이마뿔
  seg(ctx, [[360, 302], [300, 224], [268, 192]]);      // 아래 이마뿔(원측)
  seg(ctx, [[236, 330], [196, 296], [178, 278]]);      // 코뿔

  // 갈비뼈
  for (let i = 0; i < 6; i++) {
    const x = 470 + i * 52;
    rib(ctx, x, 258 + i * 3, 210 - i * 6, 8);
  }

  // 다리 4개 (기둥형)
  seg(ctx, [[470, 300], [456, 470], [446, 526]]);      // 앞다리(근)
  seg(ctx, [[446, 526], [420, 540]]); seg(ctx, [[446, 526], [474, 540]]);
  seg(ctx, [[760, 320], [762, 480], [758, 528]]);      // 뒷다리(근)
  seg(ctx, [[758, 528], [732, 542]]); seg(ctx, [[758, 528], [786, 542]]);
  ctx.save(); ctx.globalAlpha = 0.5;                    // 원측 다리
  seg(ctx, [[520, 306], [512, 472], [506, 522]]);
  seg(ctx, [[812, 330], [816, 478], [812, 524]]);
  ctx.restore();
}

/* ── 디플로도쿠스 (긴 목 + 긴 꼬리, 머리 왼쪽 위) ── */
function drawDiplodocus(ctx) {
  // 긴 목 → 작은 머리
  curve(ctx, [[380, 300], [300, 250], [220, 202], [150, 168], [96, 150]]);
  curve(ctx, [[386, 336], [312, 292], [232, 244], [162, 206], [104, 178]]); // 목 아랫선
  // 작은 두개골
  curve(ctx, [[104, 178], [66, 168], [56, 150], [82, 138], [116, 146], [96, 150]], true);
  ctx.beginPath(); ctx.arc(88, 156, 3.4, 0, 7); ctx.fill();  // 눈

  // 등(어깨→등마루→엉덩이)
  curve(ctx, [[380, 300], [470, 286], [560, 284], [660, 296], [700, 312]]);
  // 긴 채찍꼬리
  curve(ctx, [[700, 312], [790, 320], [870, 348], [936, 388], [986, 430], [1000, 452]]);

  // 배 큰 곡선
  curve(ctx, [[386, 336], [470, 452], [600, 478], [700, 430], [700, 312]]);

  // 갈비뼈
  for (let i = 0; i < 7; i++) {
    const x = 424 + i * 40;
    rib(ctx, x, 300 + i * 2, 165 - i * 6, 6);
  }
  // 골반/어깨 관절
  ell(ctx, 408, 306, 20, 15);
  ell(ctx, 676, 316, 22, 16);

  // 기둥 다리 4개
  seg(ctx, [[410, 320], [402, 500], [398, 548]]);       // 앞(근)
  seg(ctx, [[398, 548], [372, 560]]); seg(ctx, [[398, 548], [426, 560]]);
  seg(ctx, [[672, 330], [668, 500], [664, 548]]);       // 뒤(근)
  seg(ctx, [[664, 548], [638, 560]]); seg(ctx, [[664, 548], [692, 560]]);
  ctx.save(); ctx.globalAlpha = 0.5;                     // 원측 다리
  seg(ctx, [[456, 328], [450, 498], [446, 544]]);
  seg(ctx, [[718, 336], [714, 500], [710, 544]]);
  ctx.restore();
}

/* --- 화석 카탈로그 (여기에 항목을 추가하면 그대로 섹션이 늘어납니다) --- */
const FOSSILS = [
  {
    cat: 'FA-001',
    name: 'Tyrannosaurus',
    latin: 'Tyrannosaurus rex',
    era: 'Late Cretaceous',
    period: '68–66 mya',
    diet: 'Carnivore',
    length: '≈ 12 m',
    site: 'Hell Creek Fm.',
    fragments: 24,
    desc: 'One of the last and largest land predators. A massive skull, banana-sized teeth, and reduced forelimbs mark a specimen built almost entirely around the bite.',
    draw: drawTyrannosaurus,
  },
  {
    cat: 'FA-002',
    name: 'Triceratops',
    latin: 'Triceratops horridus',
    era: 'Late Cretaceous',
    period: '68–66 mya',
    diet: 'Herbivore',
    length: '≈ 9 m',
    site: 'Lance Fm.',
    fragments: 21,
    desc: 'A heavy quadrupedal browser crowned by a bony frill and three horns — defensive architecture carried on a skull nearly a third of its body length.',
    draw: drawTriceratops,
  },
  {
    cat: 'FA-003',
    name: 'Diplodocus',
    latin: 'Diplodocus longus',
    era: 'Late Jurassic',
    period: '154–152 mya',
    diet: 'Herbivore',
    length: '≈ 26 m',
    site: 'Morrison Fm.',
    fragments: 30,
    desc: 'An immense sauropod stretched between a whip-like tail and an extraordinarily long neck, sweeping low vegetation across a vast Jurassic floodplain.',
    draw: drawDiplodocus,
  },
];

const COMPLETE_AT = 0.70;   // 70% 발굴 시 완료
const VBW = 1000, VBH = 600;

/* 화석을 캔버스에 렌더 (draw 함수 또는 image 필드 지원) */
function renderFossil(fossil, canvas, pad) {
  const ctx = canvas.getContext('2d');
  const cw = canvas.width, ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);
  pad = pad == null ? 0.14 : pad;

  const draw = () => {
    ctx.save();
    const s = Math.min((cw * (1 - pad)) / VBW, (ch * (1 - pad)) / VBH);
    ctx.translate((cw - VBW * s) / 2, (ch - VBH * s) / 2);
    ctx.scale(s, s);
    chalkStyle(ctx);
    fossil.draw(ctx);
    ctx.restore();
  };

  if (fossil.image) {
    const img = new Image();
    img.onload = () => {
      const s = Math.min((cw * (1 - pad)) / img.width, (ch * (1 - pad)) / img.height);
      ctx.drawImage(img, (cw - img.width * s) / 2, (ch - img.height * s) / 2, img.width * s, img.height * s);
    };
    img.onerror = draw;     // 이미지 실패 시 스케치로 폴백
    img.src = fossil.image;
  } else {
    draw();
  }
}

/* =============================================================
   2. DOM 참조 & 상태
   ============================================================= */
const $ = (id) => document.getElementById(id);

const screens = { intro: $('intro'), excavation: $('excavation'), result: $('result') };

const slab = $('slab');
const fossilCanvas = $('fossilCanvas');
const rockCanvas = $('rockCanvas');
const fxCanvas = $('fxCanvas');
const introCanvas = $('introCanvas');
const resultCanvas = $('resultCanvas');
const camEl = $('cam');

const state = {
  index: 0,
  mode: 'idle',          // idle | excavating | completing | done
  input: 'mouse',        // mouse | hand
  progress: 0,
  handPresent: false,
};

/* 브러시 & 파티클 */
const brush = { x: 0, y: 0, tx: 0, ty: 0, px: 0, py: 0, ease: 0.35, radius: 40, active: false, seen: false };
let particles = [];
let rafId = null;
let frame = 0;

/* =============================================================
   3. 화면 전환 & 토스트
   ============================================================= */
function showScreen(name) {
  Object.entries(screens).forEach(([k, el]) => {
    el.classList.toggle('is-active', k === name);
  });
}

let toastTimer = null;
function toast(msg, ms) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms || 3600);
}

/* =============================================================
   4. 캔버스 셋업 & 흙(rock) 레이어 생성
   ============================================================= */
function sizeCanvas(canvas, w, h) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
}

/* 흙/석분 크러스트를 rockCanvas 에 불투명하게 채운다 */
function buildRock() {
  const ctx = rockCanvas.getContext('2d');
  const w = rockCanvas.width, h = rockCanvas.height;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, w, h);

  // 베이스 돌색
  ctx.fillStyle = '#16181c';
  ctx.fillRect(0, 0, w, h);

  // 은은한 상단광 그라데이션
  const g = ctx.createRadialGradient(w * 0.5, h * 0.32, 0, w * 0.5, h * 0.4, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(40,43,49,0.55)');
  g.addColorStop(1, 'rgba(8,9,11,0.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // 석분 그레인 (밝고 어두운 반점)
  const count = Math.min(4600, Math.floor((w * h) / 620));
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w, y = Math.random() * h;
    const r = Math.random() * 1.7 + 0.3;
    const light = Math.random() > 0.5;
    ctx.fillStyle = light
      ? `rgba(120,126,136,${Math.random() * 0.10})`
      : `rgba(0,0,0,${Math.random() * 0.28})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
  // 굵은 얼룩(암석 결)
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.12 + 0.03})`;
    ctx.beginPath();
    ctx.ellipse(Math.random() * w, Math.random() * h, Math.random() * 90 + 30, Math.random() * 60 + 20, Math.random() * 3, 0, 7);
    ctx.fill();
  }
  // 가장자리 비네트
  const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.62);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}

/* 현재 화석에 맞춰 발굴 무대를 준비 */
function setupExcavation() {
  const rect = slab.getBoundingClientRect();
  [fossilCanvas, rockCanvas, fxCanvas].forEach((c) => sizeCanvas(c, rect.width, rect.height));

  brush.radius = Math.max(30, Math.min(rockCanvas.width, rockCanvas.height) * 0.10);
  brush.x = brush.tx = brush.px = rockCanvas.width / 2;
  brush.y = brush.ty = brush.py = rockCanvas.height / 2;
  brush.seen = false;
  particles = [];

  renderFossil(FOSSILS[state.index], fossilCanvas);
  buildRock();

  rockCanvas.classList.remove('cleared');
  fossilCanvas.classList.remove('glow');

  state.progress = 0;
  state.mode = 'excavating';
  updateReadouts(true);
  $('scanGuide').classList.remove('hide');
}

/* =============================================================
   5. 브러시 지우기 & 진행률 측정
   ============================================================= */
function eraseCircle(ctx, x, y, r) {
  ctx.globalCompositeOperation = 'destination-out';
  const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.7, 'rgba(0,0,0,0.9)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}

/* 두 점 사이를 촘촘히 지워 빠른 손동작에도 끊김이 없게 */
function eraseAlong(x0, y0, x1, y1) {
  const ctx = rockCanvas.getContext('2d');
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const step = Math.max(brush.radius * 0.28, 4);
  const n = Math.max(1, Math.floor(dist / step));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    eraseCircle(ctx, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, brush.radius);
  }
}

/* 진행률: 다운스케일 샘플에서 지워진(투명) 비율을 측정 */
const sample = document.createElement('canvas');
function measureProgress() {
  const sw = 128;
  const sh = Math.max(1, Math.round(sw * (rockCanvas.height / rockCanvas.width)));
  sample.width = sw; sample.height = sh;
  const sctx = sample.getContext('2d');
  sctx.clearRect(0, 0, sw, sh);
  sctx.drawImage(rockCanvas, 0, 0, sw, sh);

  // 가장자리 8% 는 제외하고 중앙 영역만 측정
  const mx = Math.floor(sw * 0.08), my = Math.floor(sh * 0.08);
  const data = sctx.getImageData(mx, my, sw - mx * 2, sh - my * 2).data;
  let cleared = 0, total = 0;
  for (let i = 3; i < data.length; i += 4) {
    total++;
    if (data[i] < 45) cleared++;
  }
  return total ? cleared / total : 0;
}

/* =============================================================
   6. 파티클(먼지) & 렌더 루프
   ============================================================= */
function spawnDust(x, y, amount) {
  for (let i = 0; i < amount; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = Math.random() * 1.6 + 0.3;
    particles.push({
      x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.3,
      life: 1, size: Math.random() * 2 + 0.6,
    });
  }
  if (particles.length > 460) particles.splice(0, particles.length - 460);
}

function tick() {
  rafId = requestAnimationFrame(tick);
  frame++;

  // 브러시 스무딩
  brush.x += (brush.tx - brush.x) * brush.ease;
  brush.y += (brush.ty - brush.y) * brush.ease;

  const digging = state.mode === 'excavating' && brush.active;
  if (digging && brush.seen) {
    eraseAlong(brush.px, brush.py, brush.x, brush.y);
    if (Math.hypot(brush.x - brush.px, brush.y - brush.py) > 1.2) spawnDust(brush.x, brush.y, 2);
  }
  brush.px = brush.x; brush.py = brush.y;
  brush.seen = true;

  // 진행률 측정 (가볍게 주기적으로)
  if (state.mode === 'excavating' && frame % 14 === 0) {
    state.progress = measureProgress();
    updateReadouts(false);
    if (state.progress >= COMPLETE_AT) completeExcavation();
  }

  renderFx();
}

function renderFx() {
  const ctx = fxCanvas.getContext('2d');
  ctx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
  if (state.mode !== 'excavating') return;

  // 먼지 파티클
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx; p.y += p.vy; p.vy += 0.03; p.life -= 0.028;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    ctx.fillStyle = `rgba(196,204,216,${p.life * 0.5})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
  }

  // 브러시 링 (얇은 원 + 십자 틱)
  const active = brush.active;
  ctx.strokeStyle = active ? 'rgba(236,239,244,0.75)' : 'rgba(236,239,244,0.32)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(brush.x, brush.y, brush.radius, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.arc(brush.x, brush.y, 2, 0, 7); ctx.stroke();
  const t = brush.radius + 7;
  ctx.beginPath();
  ctx.moveTo(brush.x - t, brush.y); ctx.lineTo(brush.x - t + 6, brush.y);
  ctx.moveTo(brush.x + t, brush.y); ctx.lineTo(brush.x + t - 6, brush.y);
  ctx.moveTo(brush.x, brush.y - t); ctx.lineTo(brush.x, brush.y - t + 6);
  ctx.moveTo(brush.x, brush.y + t); ctx.lineTo(brush.x, brush.y + t - 6);
  ctx.stroke();
}

/* =============================================================
   7. 리드아웃 갱신
   ============================================================= */
function updateReadouts(full) {
  const f = FOSSILS[state.index];
  const pct = Math.min(100, Math.round((state.progress / COMPLETE_AT) * 100));
  $('progPct').textContent = pct;
  $('progBar').style.width = pct + '%';
  const frags = Math.min(f.fragments, Math.round((state.progress / COMPLETE_AT) * f.fragments));
  $('fragCount').textContent = `${frags} / ${f.fragments}`;

  if (full) {
    $('specName').textContent = f.name;
    $('specIndex').textContent = `SPECIMEN ${String(state.index + 1).padStart(2, '0')} / ${String(FOSSILS.length).padStart(2, '0')}`;
    $('slabCatalog').textContent = f.cat;
    $('fossilAge').textContent = f.period;
    $('fossilClass').textContent = f.diet;
    $('fossilSite').textContent = f.site;
  }
  // 살짝 발굴이 시작되면 안내문 숨김
  if (state.progress > 0.03) $('scanGuide').classList.add('hide');
}

/* =============================================================
   8. 완료 연출 → 결과 화면
   ============================================================= */
function completeExcavation() {
  if (state.mode !== 'excavating') return;
  state.mode = 'completing';
  brush.active = false;

  rockCanvas.classList.add('cleared');     // 남은 흙 서서히 사라짐
  $('dimFlash').classList.add('flash');    // 화면 잠깐 어두워짐
  setTimeout(() => fossilCanvas.classList.add('glow'), 700);  // 화석 은은한 빛

  toast(`${FOSSILS[state.index].name} — specimen fully exposed.`);
  setTimeout(showResult, 2700);
}

function showResult() {
  const f = FOSSILS[state.index];
  state.mode = 'done';

  $('resCat').textContent = f.cat;
  $('resName').textContent = f.name;
  $('resLatin').textContent = f.latin;
  $('resEra').textContent = f.era;
  $('resPeriod').textContent = f.period;
  $('resDiet').textContent = f.diet;
  $('resLen').textContent = f.length;
  $('resDesc').textContent = f.desc;

  $('dimFlash').classList.remove('flash');
  showScreen('result');

  // 화면이 보이도록 레이아웃이 확정된 다음 프레임에 캔버스를 재고 그린다.
  // (display:none 상태에서 측정하면 0×0 이 되어 화석이 안 그려짐)
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const rect = $('result').querySelector('.result-visual').getBoundingClientRect();
    sizeCanvas(resultCanvas, rect.width, rect.height);
    renderFossil(f, resultCanvas, 0.16);
  }));
}

/* =============================================================
   9. 입력 — 마우스/터치 & MediaPipe Hands
   ============================================================= */
function localPoint(clientX, clientY) {
  const rect = slab.getBoundingClientRect();
  const sx = rockCanvas.width / rect.width;
  const sy = rockCanvas.height / rect.height;
  return { x: (clientX - rect.left) * sx, y: (clientY - rect.top) * sy };
}
function setBrushTarget(x, y, snap) {
  brush.tx = x; brush.ty = y;
  if (snap) { brush.x = x; brush.y = y; brush.px = x; brush.py = y; }
}

/* --- 마우스/터치 (드래그로 발굴) --- */
function bindPointer() {
  slab.addEventListener('pointermove', (e) => {
    const p = localPoint(e.clientX, e.clientY);
    setBrushTarget(p.x, p.y, false);
  });
  slab.addEventListener('pointerdown', (e) => {
    if (state.input === 'hand') return;      // 손 모드에선 마우스 클릭 무시
    const p = localPoint(e.clientX, e.clientY);
    setBrushTarget(p.x, p.y, true);
    brush.active = true;
    slab.setPointerCapture(e.pointerId);
  });
  const up = () => { if (state.input !== 'hand') brush.active = false; };
  slab.addEventListener('pointerup', up);
  slab.addEventListener('pointercancel', up);
  slab.addEventListener('pointerleave', up);
}

/* --- MediaPipe Hands --- */
let hands = null, camera = null, handTimeout = null;

function setInputMode(mode) {
  state.input = mode;
  const tag = $('inputMode');
  tag.textContent = mode === 'hand' ? 'INPUT · HAND' : 'INPUT · MOUSE';
  tag.classList.toggle('live', mode === 'hand');
  camEl.classList.toggle('show', mode === 'hand');
  slab.style.cursor = mode === 'hand' ? 'none' : 'none';
}

function onHandResults(res) {
  const lm = res.multiHandLandmarks && res.multiHandLandmarks[0];
  if (lm && lm[8]) {
    const tip = lm[8];                       // 검지 끝
    const x = (1 - tip.x) * rockCanvas.width;  // 거울 보정
    const y = tip.y * rockCanvas.height;
    setBrushTarget(x, y, !state.handPresent);
    state.handPresent = true;
    brush.active = true;
    clearTimeout(handTimeout);
    handTimeout = setTimeout(() => { state.handPresent = false; brush.active = false; }, 260);
  }
}

async function initHands() {
  if (typeof window.Hands === 'undefined' || typeof window.Camera === 'undefined') {
    return false;   // CDN 미로딩 → 폴백
  }
  try {
    hands = new window.Hands({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
    });
    hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 0,
      minDetectionConfidence: 0.6,
      minTrackingConfidence: 0.5,
    });
    hands.onResults(onHandResults);

    camera = new window.Camera(camEl, {
      onFrame: async () => { await hands.send({ image: camEl }); },
      width: 640, height: 480,
    });
    await camera.start();
    return true;
  } catch (err) {
    console.warn('[FossilArchive] hand tracking unavailable:', err);
    return false;
  }
}

/* =============================================================
   10. 인트로 배경 스케치 & 리사이즈
   ============================================================= */
function paintIntro() {
  const rect = introCanvas.getBoundingClientRect();
  sizeCanvas(introCanvas, rect.width, rect.height);
  renderFossil(FOSSILS[2], introCanvas, 0.1);   // 디플로도쿠스를 크게, 흐리게
}

let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (screens.intro.classList.contains('is-active')) paintIntro();
    else if (screens.excavation.classList.contains('is-active') && state.mode === 'excavating') setupExcavation();
    else if (screens.result.classList.contains('is-active')) {
      const rect = $('result').querySelector('.result-visual').getBoundingClientRect();
      sizeCanvas(resultCanvas, rect.width, rect.height);
      renderFossil(FOSSILS[state.index], resultCanvas, 0.16);
    }
  }, 200);
});

/* =============================================================
   11. 흐름 제어 (버튼)
   ============================================================= */
let started = false;
async function startExperience() {
  showScreen('excavation');
  // 레이아웃이 잡힌 뒤 캔버스 크기를 재므로 다음 프레임에 셋업
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      setupExcavation();
      if (!rafId) tick();
    });
  });

  if (!started) {
    started = true;
    setInputMode('mouse');
    toast('Requesting camera…', 2400);
    const ok = await initHands();
    if (ok) {
      setInputMode('hand');
      toast('Hand tracking active. Move your hand over the slab to excavate.');
    } else {
      setInputMode('mouse');
      toast('Camera unavailable — click and drag on the slab to excavate.');
    }
  }
}

function nextFossil() {
  state.index = (state.index + 1) % FOSSILS.length;
  showScreen('excavation');
  requestAnimationFrame(() => requestAnimationFrame(setupExcavation));
}
function restartFossil() {
  showScreen('excavation');
  requestAnimationFrame(() => requestAnimationFrame(setupExcavation));
}

/* =============================================================
   12. 바인딩 & 부팅
   ============================================================= */
$('startBtn').addEventListener('click', startExperience);
$('nextBtn').addEventListener('click', nextFossil);
$('restartBtn').addEventListener('click', restartFossil);
bindPointer();
paintIntro();

// 시연 편의: 'F' 키로 즉시 완료 (전시 리셋용, UI엔 노출하지 않음)
window.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'f' && state.mode === 'excavating') {
    state.progress = 1;
    const ctx = rockCanvas.getContext('2d');
    ctx.clearRect(0, 0, rockCanvas.width, rockCanvas.height);
    updateReadouts(false);
    completeExcavation();
  }
});
