/* ============================================================
   Dino Dig Lab — script.js
   흐름: 인트로 → 발굴 → 복원 퍼즐 → 완성

   ▶ 핵심 아이디어
   각 공룡의 "뼈대(골격)"를 하나의 SVG 좌표계(320x200) 위에 미리 그려두고,
   그 골격을 여러 조각(뼈)으로 나눕니다.
   - 발굴 화면 : 모래를 쓸어내면 그 공룡의 뼈 조각들이 나옵니다.
   - 복원 화면 : 흐린 뼈대 가이드(정답 위치) 위로 조각을 드래그해 맞춥니다.
   공룡마다 뼈 모양·개수·위치가 다르므로 매번 다른 골격을 맞추게 됩니다.

   외부 라이브러리 없이 순수 자바스크립트로 작성했습니다.
   ============================================================ */

/* ------------------------------------------------------------
   0) 작은 도우미
   ------------------------------------------------------------ */
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const SVGNS = "http://www.w3.org/2000/svg";

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* 에디토리얼 모노크롬 팔레트 */
const INK = "#17160f";
const PAPER = "#e7e3d2";
const PAPER2 = "#d7d1bb";
const BONEC = "rgba(23,22,15,0.42)";

/* 뼈 그림 공통 스타일 — 크림 채움 + 검정 외곽선(선형 도형) */
const BONE_ATTR = 'fill="#e7e3d2" stroke="#17160f" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"';

/* ============================================================
   1) 재사용 뼈 부품 (원점 0,0 중심으로 그림 → 골격 위 원하는 곳에 배치)
   "무슨 뼈인지" 바로 보이도록 사실적인 형태로 그렸습니다.
   ============================================================ */

// 타원형 '구멍' 서브패스 (fill-rule="evenodd" 와 함께 쓰면 배경이 비치는 진짜 구멍)
function hole(cx, cy, rx, ry) {
  return `M${cx - rx},${cy} a${rx},${ry} 0 1,0 ${rx * 2},0 a${rx},${ry} 0 1,0 ${-rx * 2},0 Z`;
}

// 대퇴골/사지뼈: 위아래 관절이 볼록한 S자 곡선 뼈. s=크기, rot=회전(도)
function longBone(s = 1, rot = 0) {
  return `<g transform="rotate(${rot}) scale(${s})">
    <path d="M-13,-34 Q-25,-36 -25,-24 Q-25,-15 -14,-15
             Q-10,-3 -7,9 Q-4,21 3,28 Q7,33 4,39
             Q14,43 22,38 Q31,32 25,24 Q21,19 13,21
             Q10,9 8,-4 Q6,-19 2,-30 Q-1,-37 -13,-34 Z"/>
  </g>`;
}

// 발가락뼈 3개 (발끝 발톱)
function toeBones(s = 1, rot = 0) {
  return `<g transform="rotate(${rot}) scale(${s})">
    <path d="M-13,-4 Q-22,0 -19,9 Q-14,7 -11,9 Q-9,1 -13,-4 Z"/>
    <path d="M-1,-5 Q-9,0 -6,10 Q-1,8 2,10 Q3,1 -1,-5 Z"/>
    <path d="M11,-4 Q3,0 6,9 Q11,7 14,9 Q15,1 11,-4 Z"/>
  </g>`;
}

// 갈비뼈: 굽은 등뼈 연결부 + 아래로 늘어진 곡선 갈비뼈들 (레퍼런스처럼)
function ribCage() {
  const xs = [-32, -17, -2, 13, 27];
  const ribs = xs.map((x, i) => {
    const len = 40 - Math.abs(i - 2) * 4;       // 가운데 갈비가 가장 김
    return `<path fill="none" stroke-width="6.5" d="M${x},-15 Q${x - 12},6 ${x - 6},${len}"/>`;
  }).join("");
  return `<g><path fill="none" stroke-width="7" d="M-38,-19 Q-2,-30 40,-15"/>${ribs}</g>`;
}

// 등뼈(척추): 굽은 등뼈 + 위로 솟은 신경돌기. spine=돌기 높이(0이면 없음)
function backBone(spine = 14) {
  const xs = [-34, -21, -8, 5, 18, 31];
  const sp = spine > 0
    ? xs.map((x) => `<path d="M${x - 4},2 Q${x - 1},${-spine} ${x + 1},${-spine} Q${x + 4},${-spine} ${x + 4},2 Z"/>`).join("")
    : xs.map((x) => `<circle cx="${x}" cy="0" r="6"/>`).join("");
  return `<g><path fill="none" stroke-width="8" d="M-42,6 Q0,-7 42,4"/>${sp}</g>`;
}

// 꼬리: 점점 작아지는 척추뼈 사슬. up=끝이 올라가는 정도
function tailBones(up = 18) {
  const segs = [[-40, 0, 13], [-22, -up * 0.25, 11], [-6, -up * 0.55, 9],
                [8, -up * 0.8, 7], [20, -up * 1.05, 5.5], [30, -up * 1.3, 4]];
  return `<g>${segs.map(([x, y, r]) =>
    `<path d="M${x - r},${y} Q${x - r * 1.1},${y - r} ${x},${y - r} Q${x + r * 1.1},${y - r} ${x + r},${y}` +
    ` Q${x + r * 1.1},${y + r} ${x},${y + r * 1.15} Q${x - r * 1.1},${y + r} ${x - r},${y} Z"/>`).join("")}</g>`;
}

// 긴 목뼈: 위(왼쪽 위)에서 아래(오른쪽)로 커지는 척추 사슬 (브라키오사우루스용)
function neckBones() {
  const segs = [[-40, -30, 6.5], [-28, -21, 7.5], [-16, -12, 8.5], [-4, -3, 9.5],
                [8, 6, 10], [20, 15, 10.5], [32, 24, 11]];
  return `<g>${segs.map(([x, y, r]) =>
    `<path d="M${x - r},${y} Q${x - r},${y - r} ${x},${y - r} Q${x + r},${y - r} ${x + r},${y}` +
    ` Q${x + r},${y + r} ${x},${y + r} Q${x - r},${y + r} ${x - r},${y} Z"/>`).join("")}</g>`;
}

// 큰 갈고리 발톱 (랩터 뒷발)
function sickleClaw() {
  return `<path d="M-2,-2 Q-20,2 -18,20 Q-16,32 -4,34 Q-8,26 -4,20 Q0,10 8,8 Q2,2 -2,-2 Z"/>`;
}

/* ============================================================
   2) 공룡 도감 (뼈 세트 + 발굴지 테마 + 완성 일러스트)
   각 뼈: { id, name, home:{x,y}, draw:'...원점중심 그림...' }
   home = 골격 좌표계(320x200)에서의 정답 위치(뼈의 중심)
   ============================================================ */

// --- 티라노사우루스: 큰 머리 + 작은 팔 + 긴 꼬리 ---
const TREX_BONES = [
  {
    id: "skull", name: "Skull", home: { x: 58, y: 54 },
    draw: `<g>
      <path d="M-44,20 Q-8,29 28,21 Q33,26 20,28 L-34,26 Q-46,24 -44,20 Z"/>
      <path fill-rule="evenodd" d="M-52,2 Q-54,-14 -37,-17 Q-12,-23 13,-21 Q38,-20 50,-8 Q58,-1 52,9 Q47,15 36,14 L-37,14 Q-53,14 -52,2 Z ${hole(30, -3, 9, 7)}"/>
      <circle cx="-40" cy="-2" r="2.6" fill="#6b5236" stroke="none"/>
      <path d="M-44,14 l3,8 l4,-8 Z M-33,14 l3,8 l4,-8 Z M-22,14 l3,8 l4,-8 Z M-11,14 l3,8 l4,-8 Z M0,14 l3,7 l4,-7 Z M11,14 l3,6 l4,-6 Z"/>
    </g>`,
  },
  { id: "spine", name: "Spine", home: { x: 168, y: 46 }, draw: `<g>${backBone(15)}</g>` },
  { id: "ribs", name: "Ribs", home: { x: 152, y: 128 }, draw: `<g>${ribCage()}</g>` },
  {
    id: "arm", name: "Arm", home: { x: 82, y: 126 },
    draw: `<g transform="scale(0.55) rotate(28)">${longBone(1, 0)}${toeBones(0.7, 0)}</g>`,
  },
  { id: "tail", name: "Tail", home: { x: 272, y: 52 }, draw: `<g>${tailBones(30)}</g>` },
  {
    id: "leg", name: "Leg", home: { x: 232, y: 136 },
    draw: `<g>${longBone(1.25, 4)}<g transform="translate(6 44)">${toeBones(0.9, 0)}</g></g>`,
  },
];

// --- 트리케라톱스: 프릴 + 세 뿔 머리, 튼튼한 네 다리 ---
const TRICE_BONES = [
  {
    id: "skull", name: "Skull + Frill", home: { x: 66, y: 80 },
    draw: `<g>
      <path fill-rule="evenodd" d="M2,-38 Q46,-32 50,-2 Q47,30 4,38 Q18,4 16,-16 Q14,-30 2,-38 Z ${hole(31, -10, 7, 9)} ${hole(32, 14, 6, 7)}"/>
      <path fill-rule="evenodd" d="M16,-16 Q12,-30 -4,-30 Q-22,-30 -34,-16 Q-48,-2 -49,12 Q-50,22 -40,24 Q-22,26 -6,21 Q12,15 18,0 Q20,-9 16,-16 Z ${hole(-4, -4, 5.5, 4.5)}"/>
      <path d="M-12,-24 L-4,-54 L6,-22 Z"/>
      <path d="M6,-22 L18,-50 L20,-16 Z"/>
      <path d="M-36,-12 L-48,-30 L-26,-14 Z"/>
      <path d="M-48,12 Q-60,14 -53,25 L-40,20 Z"/>
    </g>`,
  },
  { id: "spine", name: "Spine", home: { x: 176, y: 52 }, draw: `<g>${backBone(8)}</g>` },
  { id: "ribs", name: "Ribs", home: { x: 172, y: 126 }, draw: `<g>${ribCage()}</g>` },
  { id: "tail", name: "Tail", home: { x: 278, y: 72 }, draw: `<g transform="scale(0.85)">${tailBones(10)}</g>` },
  {
    id: "legF", name: "Front Leg", home: { x: 108, y: 150 },
    draw: `<g>${longBone(1.05, -3)}<g transform="translate(2 42)">${toeBones(0.85, 0)}</g></g>`,
  },
  {
    id: "legH", name: "Hind Leg", home: { x: 228, y: 150 },
    draw: `<g>${longBone(1.15, 3)}<g transform="translate(6 46)">${toeBones(0.9, 0)}</g></g>`,
  },
];

// --- 스테고사우루스: 등 골판 + 작은 머리 + 꼬리 가시 ---
const STEGO_BONES = [
  {
    id: "skull", name: "Skull", home: { x: 54, y: 118 },
    draw: `<g>
      <path fill-rule="evenodd" d="M-28,-6 Q-32,-16 -19,-17 L13,-16 Q24,-14 24,-2 Q24,9 12,11 L-16,10 Q-28,7 -28,-6 Z ${hole(9, -5, 4, 3.4)}"/>
      <path d="M-28,-1 Q-40,1 -33,10 L-20,7 Z"/>
    </g>`,
  },
  {
    id: "plates", name: "Back Plates", home: { x: 172, y: 58 },
    draw: `<g>
      <path fill="none" stroke-width="7" d="M-64,24 Q0,-12 64,22"/>
      <path d="M-48,8 Q-56,-16 -46,-28 Q-33,-24 -34,-4 Q-34,4 -38,10 Z"/>
      <path d="M-22,-6 Q-30,-34 -16,-46 Q-1,-38 -4,-14 Q-5,-6 -10,-2 Z"/>
      <path d="M8,-8 Q0,-40 16,-50 Q31,-40 26,-16 Q25,-8 20,-4 Z"/>
      <path d="M34,4 Q28,-22 44,-30 Q56,-18 48,4 Q46,10 40,10 Z"/>
    </g>`,
  },
  { id: "ribs", name: "Ribs", home: { x: 166, y: 128 }, draw: `<g>${ribCage()}</g>` },
  {
    id: "tail", name: "Tail + Spikes", home: { x: 280, y: 96 },
    draw: `<g>
      <path d="M-40,8 Q-40,-3 -30,-3 Q-20,-3 -20,8 Q-20,18 -30,18 Q-40,18 -40,8 Z"/>
      <path d="M-20,4 Q-20,-5 -11,-5 Q-2,-5 -2,4 Q-2,13 -11,13 Q-20,13 -20,4 Z"/>
      <path d="M-2,0 Q-2,-8 6,-8 Q14,-8 14,0 Q14,8 6,8 Q-2,8 -2,0 Z"/>
      <path d="M18,-8 L34,-24 L26,-4 Z"/>
      <path d="M25,-4 L44,-13 L30,0 Z"/>
      <path d="M24,2 L42,8 L24,7 Z"/>
      <path d="M18,6 L33,20 L14,10 Z"/>
    </g>`,
  },
  {
    id: "legF", name: "Front Leg", home: { x: 106, y: 152 },
    draw: `<g>${longBone(0.85, -4)}<g transform="translate(0 36)">${toeBones(0.75, 0)}</g></g>`,
  },
  {
    id: "legH", name: "Hind Leg", home: { x: 224, y: 152 },
    draw: `<g>${longBone(1.2, 3)}<g transform="translate(6 46)">${toeBones(0.9, 0)}</g></g>`,
  },
];

// --- 벨로키랍토르: 날렵한 두 발 육식 공룡 + 갈고리 발톱 ---
const RAPTOR_BONES = [
  {
    id: "skull", name: "Skull", home: { x: 58, y: 56 },
    draw: `<g>
      <path d="M-46,17 Q-8,25 26,18 Q31,23 18,25 L-36,23 Q-48,21 -46,17 Z"/>
      <path fill-rule="evenodd" d="M-52,4 Q-54,-9 -40,-12 Q-16,-18 10,-17 Q34,-16 48,-8 Q56,-2 50,6 Q45,11 35,11 L-40,11 Q-53,12 -52,4 Z ${hole(30, -2, 8, 6)}"/>
      <circle cx="-42" cy="-1" r="2.4" fill="#6b5236" stroke="none"/>
      <path d="M-42,11 l3,7 l4,-7 Z M-32,11 l3,7 l4,-7 Z M-22,11 l3,7 l4,-7 Z M-12,11 l3,7 l4,-7 Z M-2,11 l3,6 l4,-6 Z M8,11 l3,6 l4,-6 Z"/>
    </g>`,
  },
  { id: "spine", name: "Spine", home: { x: 166, y: 48 }, draw: `<g>${backBone(11)}</g>` },
  { id: "ribs", name: "Ribs", home: { x: 150, y: 122 }, draw: `<g>${ribCage()}</g>` },
  {
    id: "arm", name: "Arm + Claw", home: { x: 86, y: 122 },
    draw: `<g transform="scale(0.6) rotate(32)">${longBone(1, 0)}<g transform="translate(-8 34)">${sickleClaw()}</g></g>`,
  },
  { id: "tail", name: "Tail", home: { x: 275, y: 66 }, draw: `<g transform="scale(1.05)">${tailBones(20)}</g>` },
  {
    id: "leg", name: "Leg + Sickle", home: { x: 228, y: 138 },
    draw: `<g>${longBone(1.18, 5)}<g transform="translate(2 46)">${toeBones(0.8, 0)}</g><g transform="translate(-14 42)">${sickleClaw()}</g></g>`,
  },
];

// --- 브라키오사우루스: 긴 목 + 거대한 몸통, 기둥 같은 네 다리 ---
const BRACHIO_BONES = [
  {
    id: "skull", name: "Skull", home: { x: 46, y: 42 },
    draw: `<g transform="scale(0.9)">
      <path fill-rule="evenodd" d="M-26,-4 Q-30,-15 -18,-16 L12,-16 Q23,-14 23,-3 Q23,8 11,10 L-16,10 Q-28,7 -26,-4 Z ${hole(8, -5, 4, 3.4)}"/>
      <path d="M-26,-1 Q-38,1 -31,9 L-19,7 Z"/>
    </g>`,
  },
  { id: "neck", name: "Long Neck", home: { x: 98, y: 82 }, draw: `<g>${neckBones()}</g>` },
  { id: "ribs", name: "Ribs", home: { x: 186, y: 118 }, draw: `<g transform="scale(1.15)">${ribCage()}</g>` },
  { id: "tail", name: "Tail", home: { x: 286, y: 104 }, draw: `<g transform="scale(1.1)">${tailBones(6)}</g>` },
  {
    id: "legF", name: "Front Leg", home: { x: 150, y: 162 },
    draw: `<g>${longBone(1.35, -2)}<g transform="translate(0 52)">${toeBones(0.9, 0)}</g></g>`,
  },
  {
    id: "legH", name: "Hind Leg", home: { x: 238, y: 162 },
    draw: `<g>${longBone(1.45, 2)}<g transform="translate(4 56)">${toeBones(1, 0)}</g></g>`,
  },
];

/* ---- 완성 화면용 "살아난 공룡" 일러스트 (색칠된 카툰 · 2번 이미지 느낌) ---- */
function dinoSVG(inner) {
  return `<svg viewBox="0 0 300 220" xmlns="${SVGNS}">${inner}</svg>`;
}

// 티라노: 초록 몸 + 밝은 배 + 벌린 입/이빨 + 주황 눈 + 반점
function artTRex() {
  return dinoSVG(`
    <g stroke="#2f3a26" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
      <path d="M196,140 Q262,150 296,114 Q272,158 224,176 Z" fill="#6f9457"/>
      <path d="M118,152 Q94,86 154,70 Q224,56 242,122 Q254,168 205,182 L140,182 Q118,174 118,152 Z" fill="#6f9457"/>
      <path d="M150,152 Q126,150 126,166 L126,190 Q126,200 138,200 Q150,200 150,190 L150,166 Q150,152 150,152 Z" fill="#5c7a45"/>
      <path d="M198,150 Q184,150 184,166 L184,192 Q184,202 196,202 Q208,202 208,192 L208,166 Q208,150 198,150 Z" fill="#6f9457"/>
      <path d="M150,80 Q114,74 102,52 Q94,40 114,37 L170,37 Q184,39 184,58 Q184,82 150,80 Z" fill="#6f9457"/>
      <path d="M102,54 Q94,66 106,78 L150,75 Q166,67 164,55 Z" fill="#5c7a45"/>
      <path d="M133,120 Q120,122 118,133 Q127,130 136,133 Z" fill="#5c7a45"/>
      <path d="M130,150 Q127,116 152,110 L152,178 L140,178 Q128,172 130,150 Z" fill="#d4dca6" stroke="none"/>
      <path d="M110,50 l4,9 l4,-9 M123,50 l4,9 l4,-9 M136,50 l4,9 l4,-9" fill="#fbf6e6" stroke-width="2.5"/>
      <path d="M127,196 l5,7 l6,-4 M133,199 l6,4 M191,198 l5,7 l6,-4 M197,201 l6,4" fill="none"/>
    </g>
    <g fill="#5a7643" stroke="none"><ellipse cx="188" cy="96" rx="9" ry="6"/><ellipse cx="210" cy="120" rx="7" ry="5"/><ellipse cx="232" cy="140" rx="6" ry="4"/></g>
    <circle cx="126" cy="52" r="8" fill="#f2b134" stroke="#2f3a26" stroke-width="3"/>
    <circle cx="127" cy="52" r="3.4" fill="#2f3a26"/>`);
}

// 트리케라톱스: 황토색 몸 + 프릴 + 세 뿔 + 부리, 네 다리
function artTriceratops() {
  return dinoSVG(`
    <g stroke="#5b4327" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
      <path d="M248,138 Q286,148 282,182 L256,177 Q248,158 248,138 Z" fill="#c39a5e"/>
      <path d="M86,150 Q94,104 156,100 Q226,98 252,142 Q262,168 224,180 L100,180 Q76,168 86,150 Z" fill="#c39a5e"/>
      <path d="M120,150 Q112,118 156,114 Q220,114 236,150 Q244,172 214,180 L108,180 Q100,168 120,150 Z" fill="#e0c592" stroke="none"/>
      <path d="M96,118 Q56,108 50,142 Q46,98 92,92 Q112,98 96,118 Z" fill="#b0863f"/>
      <path d="M58,132 Q40,120 32,108 Q52,116 66,122 Z" fill="#efe0bf"/>
      <path d="M60,146 Q42,144 30,134 Q50,150 68,150 Z" fill="#efe0bf"/>
      <path d="M50,140 Q38,146 42,156 L54,152 Z" fill="#d8b878"/>
      <path d="M118,162 Q106,162 106,176 L106,196 Q106,204 118,204 Q130,204 130,196 L130,176 Q130,162 118,162 Z" fill="#b0863f"/>
      <path d="M196,162 Q184,162 184,176 L184,198 Q184,206 196,206 Q208,206 208,198 L208,176 Q208,162 196,162 Z" fill="#c39a5e"/>
    </g>
    <g fill="#a67b3a" stroke="none"><ellipse cx="170" cy="120" rx="9" ry="6"/><ellipse cx="200" cy="140" rx="7" ry="5"/></g>
    <circle cx="82" cy="126" r="7" fill="#f2b134" stroke="#5b4327" stroke-width="3"/>
    <circle cx="83" cy="126" r="3" fill="#3a2c18"/>`);
}

// 스테고사우루스: 초록 몸 + 등 골판(올리브) + 꼬리 가시 + 작은 머리
function artStegosaurus() {
  return dinoSVG(`
    <g stroke="#33402a" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
      <path d="M44,152 Q30,152 24,132 Q20,154 40,172 L62,168 Z" fill="#7c9b60"/>
      <path d="M248,152 Q288,150 290,182 L262,180 Q252,164 248,152 Z" fill="#7c9b60"/>
      <path d="M60,152 Q72,108 152,106 Q238,106 252,152 Q260,172 224,180 L82,180 Q56,172 60,152 Z" fill="#7c9b60"/>
      <path d="M92,155 Q104,124 152,122 Q224,122 236,152 Q242,170 214,178 L100,178 Q80,172 92,155 Z" fill="#cdd6a0" stroke="none"/>
      <path d="M86,164 Q74,164 74,178 L74,196 Q74,204 86,204 Q98,204 98,196 L98,178 Q98,164 86,164 Z" fill="#688551"/>
      <path d="M196,164 Q184,164 184,178 L184,198 Q184,206 196,206 Q208,206 208,198 L208,178 Q208,164 196,164 Z" fill="#7c9b60"/>
    </g>
    <g fill="#5c7a45" stroke="#33402a" stroke-width="4" stroke-linejoin="round">
      <path d="M96,110 Q92,84 108,78 Q120,92 114,110 Z"/>
      <path d="M128,104 Q122,74 142,66 Q156,82 148,104 Z"/>
      <path d="M166,104 Q160,74 180,66 Q194,82 186,104 Z"/>
      <path d="M204,110 Q198,86 214,80 Q226,94 220,110 Z"/>
    </g>
    <g stroke="#33402a" stroke-width="4" fill="#688551" stroke-linecap="round">
      <path d="M276,150 l16,-12 M282,158 l16,-4 M280,166 l14,6"/>
    </g>
    <circle cx="72" cy="140" r="6" fill="#f2b134" stroke="#33402a" stroke-width="3"/>
    <circle cx="73" cy="140" r="2.6" fill="#33402a"/>`);
}

// 벨로키랍토르: 파란빛 깃털 육식 공룡 + 갈고리 발톱
function artRaptor() {
  return dinoSVG(`
    <g stroke="#2b3947" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
      <path d="M198,120 Q256,110 296,70 Q278,120 236,150 Z" fill="#6f8aa6"/>
      <path d="M120,150 Q104,96 156,84 Q214,74 232,124 Q242,158 200,168 L146,168 Q122,164 120,150 Z" fill="#6f8aa6"/>
      <path d="M156,92 Q126,84 112,66 Q104,54 120,50 L166,50 Q182,52 182,68 Q182,90 156,92 Z" fill="#6f8aa6"/>
      <path d="M112,66 Q104,76 116,86 L158,84 Q170,76 168,64 Z" fill="#5d768f"/>
      <path d="M108,60 l4,8 l5,-8 M120,60 l4,8 l5,-8 M132,60 l4,8 l5,-8" fill="#fbf6e6" stroke-width="2.4"/>
      <path d="M150,150 Q138,150 138,164 L138,190 Q138,200 150,200 Q162,200 162,190 L162,164 Q162,150 150,150 Z" fill="#5d768f"/>
      <path d="M196,150 Q184,150 184,164 L184,192 Q184,202 196,202 Q208,202 208,192 L208,164 Q208,150 196,150 Z" fill="#6f8aa6"/>
      <path d="M150,196 Q138,206 142,214 Q150,208 156,210 M186,198 Q176,208 180,216 Q188,210 194,212" fill="none"/>
      <path d="M150,120 Q136,124 132,136 Q142,131 150,134 Z" fill="#5d768f"/>
    </g>
    <g fill="#54708a" stroke="none"><ellipse cx="186" cy="104" rx="8" ry="6"/><ellipse cx="206" cy="126" rx="6" ry="4"/></g>
    <circle cx="130" cy="60" r="7" fill="#f2c14e" stroke="#2b3947" stroke-width="3"/>
    <circle cx="131" cy="60" r="3" fill="#2b3947"/>`);
}

// 브라키오사우루스: 긴 목의 온순한 초식 거인
function artBrachio() {
  return dinoSVG(`
    <g stroke="#3c4a3a" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
      <path d="M214,150 Q262,150 296,128 Q268,164 226,172 Z" fill="#8fa07f"/>
      <path d="M96,158 Q92,116 158,110 Q224,106 244,150 Q252,172 214,178 L110,178 Q86,172 96,158 Z" fill="#8fa07f"/>
      <path d="M96,150 Q70,120 60,74 Q54,46 74,44 Q88,44 90,70 Q94,116 120,140 Z" fill="#8fa07f"/>
      <path d="M74,46 Q56,40 52,24 Q66,26 78,34 Q86,40 84,52 Z" fill="#7c8e6e"/>
      <path d="M118,160 Q106,160 106,176 L106,200 Q106,208 118,208 Q130,208 130,200 L130,176 Q130,160 118,160 Z" fill="#7c8e6e"/>
      <path d="M156,160 Q144,160 144,176 L144,200 Q144,208 156,208 Q168,208 168,200 L168,176 Q168,160 156,160 Z" fill="#8fa07f"/>
      <path d="M198,160 Q186,160 186,176 L186,200 Q186,208 198,208 Q210,208 210,200 L210,176 Q210,160 198,160 Z" fill="#8fa07f"/>
    </g>
    <g fill="#758869" stroke="none"><ellipse cx="180" cy="130" rx="9" ry="6"/><ellipse cx="210" cy="150" rx="7" ry="5"/></g>
    <circle cx="66" cy="40" r="5.5" fill="#f2c14e" stroke="#3c4a3a" stroke-width="3"/>
    <circle cx="67" cy="40" r="2.4" fill="#3c4a3a"/>`);
}

/* ============================================================
   2-b) 골격 유형(아키타입) 생성기 — 15종을 효율적으로 만들기 위함
   ============================================================ */

// --- 추가 뼈 부품 ---
function backSail() {                       // 스피노사우루스 등 돛
  return `<g><path fill="none" stroke-width="8" d="M-44,12 Q0,2 44,10"/>
    <path d="M-40,8 Q-42,-30 -30,-34 Q-24,-8 -22,8 Z"/>
    <path d="M-16,6 Q-20,-42 -4,-46 Q0,-12 -2,6 Z"/>
    <path d="M10,6 Q6,-42 22,-38 Q24,-8 22,8 Z"/>
    <path d="M32,8 Q30,-30 42,-26 Q44,-4 40,10 Z"/></g>`;
}
function platesBack() {                     // 스테고 골판
  return `<g><path fill="none" stroke-width="7" d="M-64,24 Q0,-12 64,22"/>
    <path d="M-48,8 Q-56,-16 -46,-28 Q-33,-24 -34,-4 Q-34,4 -38,10 Z"/>
    <path d="M-22,-6 Q-30,-34 -16,-46 Q-1,-38 -4,-14 Q-5,-6 -10,-2 Z"/>
    <path d="M8,-8 Q0,-40 16,-50 Q31,-40 26,-16 Q25,-8 20,-4 Z"/>
    <path d="M34,4 Q28,-22 44,-30 Q56,-18 48,4 Q46,10 40,10 Z"/></g>`;
}
function spikeBack() {                       // 켄트로사우루스 가시 등
  const xs = [-48, -32, -16, 0, 16, 32, 46];
  return `<g><path fill="none" stroke-width="7" d="M-58,18 Q0,-8 58,16"/>${
    xs.map((x, i) => { const h = 28 - Math.abs(i - 3) * 3; return `<path d="M${x - 5},6 L${x},${6 - h} L${x + 5},6 Z"/>`; }).join("")}</g>`;
}
function armorBack() {                        // 안킬로사우루스 갑옷 골편
  const xs = [-46, -30, -14, 2, 18, 34, 48];
  return `<g><path fill="none" stroke-width="8" d="M-56,4 Q0,-8 56,4"/>${
    xs.map((x) => `<path d="M${x - 8},-2 Q${x - 8},-12 ${x},-12 Q${x + 8},-12 ${x + 8},-2 Q${x + 8},6 ${x},6 Q${x - 8},6 ${x - 8},-2 Z"/>`).join("")}</g>`;
}
function clubTail() {                         // 안킬로 곤봉 꼬리
  return `<g>${tailBones(3)}<path transform="translate(42 -4)" d="M-4,-16 Q16,-16 16,2 Q16,20 -4,20 Q-18,18 -18,2 Q-18,-14 -4,-16 Z"/></g>`;
}
function spikeTail() {                        // 스테고/켄트로 꼬리 가시
  return `<g>${tailBones(6)}
    <path d="M18,-8 L34,-24 L26,-4 Z"/><path d="M25,-4 L44,-13 L30,0 Z"/>
    <path d="M24,2 L42,8 L24,7 Z"/><path d="M18,6 L33,20 L14,10 Z"/></g>`;
}

// --- 두개골 생성기 ---
function theropodSkull(o = {}) {
  const crest = o.crest ? `<path d="M-2,-17 Q4,-32 12,-16 Z"/>` : "";
  const horns = o.horns ? `<path d="M16,-15 L22,-32 L28,-13 Z"/><path d="M0,-16 L4,-32 L12,-15 Z"/>` : "";
  const brow = o.brow ? `<path d="M16,-14 Q24,-24 30,-11 Z"/>` : "";
  return `<g>
    <path d="M-44,20 Q-8,29 28,21 Q33,26 20,28 L-34,26 Q-46,24 -44,20 Z"/>
    <path fill-rule="evenodd" d="M-52,2 Q-54,-14 -37,-17 Q-12,-23 13,-21 Q38,-20 50,-8 Q58,-1 52,9 Q47,15 36,14 L-37,14 Q-53,14 -52,2 Z ${hole(30, -3, 9, 7)}"/>
    <circle cx="-40" cy="-2" r="2.6" fill="#6b5236" stroke="none"/>
    <path d="M-44,14 l3,8 l4,-8 Z M-33,14 l3,8 l4,-8 Z M-22,14 l3,8 l4,-8 Z M-11,14 l3,8 l4,-8 Z M0,14 l3,7 l4,-7 Z M11,14 l3,6 l4,-6 Z"/>
    ${crest}${horns}${brow}</g>`;
}
function ceratopsSkull(o = {}) {
  const brow = o.brow === false ? "" : `<path d="M-12,-24 L-4,-54 L6,-22 Z"/><path d="M6,-22 L18,-50 L20,-16 Z"/>`;
  const spiky = o.spiky ? `<path d="M22,-36 L30,-54 L32,-32 Z"/><path d="M38,-16 L56,-26 L46,-8 Z"/><path d="M40,6 L58,6 L44,16 Z"/>` : "";
  return `<g>
    <path fill-rule="evenodd" d="M2,-38 Q46,-32 50,-2 Q47,30 4,38 Q18,4 16,-16 Q14,-30 2,-38 Z ${hole(31, -10, 7, 9)} ${hole(32, 14, 6, 7)}"/>
    <path fill-rule="evenodd" d="M16,-16 Q12,-30 -4,-30 Q-22,-30 -34,-16 Q-48,-2 -49,12 Q-50,22 -40,24 Q-22,26 -6,21 Q12,15 18,0 Q20,-9 16,-16 Z ${hole(-4, -4, 5.5, 4.5)}"/>
    ${brow}<path d="M-36,-12 L-48,-30 L-26,-14 Z"/><path d="M-48,12 Q-60,14 -53,25 L-40,20 Z"/>${spiky}</g>`;
}
function smallSkull(o = {}) {                 // 스테고/용각류/조각류 공통 작은 머리
  const beak = `<path d="M-28,-1 Q-40,1 -33,10 L-20,7 Z"/>`;
  const crest = o.crest ? `<path d="M8,-12 Q26,-28 40,-42 Q46,-36 40,-22 Q32,-8 18,-2 Z"/>` : "";
  const dome = o.dome ? `<path d="M-26,8 Q-32,-4 -20,-14 Q-2,-26 18,-20 Q30,-16 28,2 L-16,10 Q-26,10 -26,8 Z"/>` : "";
  const base = dome
    ? `<path d="M-28,8 L14,6 Q14,12 2,13 L-18,12 Q-28,12 -28,8 Z"/>`
    : `<path fill-rule="evenodd" d="M-28,-6 Q-32,-16 -19,-17 L13,-16 Q24,-14 24,-2 Q24,9 12,11 L-16,10 Q-28,7 -28,-6 Z ${hole(9, -5, 4, 3.4)}"/>`;
  return `<g>${crest}${dome}${base}${beak}${dome ? `<circle cx="2" cy="0" r="3.4" fill="#6b5236" stroke="none"/>` : ""}</g>`;
}

// --- 뼈 세트 생성기 ---
function theropodSet(skull, o = {}) {
  const spine = o.sail ? backSail() : backBone(o.spine == null ? 15 : o.spine);
  const armClaw = o.sickle ? `<g transform="translate(-8 34)">${sickleClaw()}</g>` : toeBones(0.7, 0);
  const legClaw = o.sickle ? `<g transform="translate(-14 42)">${sickleClaw()}</g>` : "";
  return [
    { id: "skull", name: "Skull", home: { x: 58, y: 56 }, draw: `<g>${skull}</g>` },
    { id: "spine", name: o.sail ? "Sail" : "Spine", home: { x: 166, y: o.sail ? 66 : 48 }, draw: `<g>${spine}</g>` },
    { id: "ribs", name: "Ribs", home: { x: 150, y: 122 }, draw: `<g>${ribCage()}</g>` },
    { id: "arm", name: "Arm", home: { x: 84, y: 122 }, draw: `<g transform="scale(0.56) rotate(28)">${longBone(1, 0)}${armClaw}</g>` },
    { id: "tail", name: "Tail", home: { x: 272, y: 56 }, draw: `<g>${tailBones(o.tailUp == null ? 28 : o.tailUp)}</g>` },
    { id: "leg", name: "Leg", home: { x: 230, y: 132 }, draw: `<g>${longBone(1.2, 4)}<g transform="translate(6 44)">${toeBones(0.85, 0)}</g>${legClaw}</g>` },
  ];
}
function quadSet(skull, o = {}) {
  return [
    { id: "skull", name: o.skullName || "Skull", home: o.skullHome || { x: 64, y: 84 }, draw: `<g>${skull}</g>` },
    { id: "back", name: o.backName || "Spine", home: { x: 176, y: o.backY == null ? 56 : o.backY }, draw: `<g>${o.back || backBone(8)}</g>` },
    { id: "ribs", name: "Ribs", home: { x: 172, y: 122 }, draw: `<g>${ribCage()}</g>` },
    { id: "tail", name: o.tailName || "Tail", home: { x: 280, y: o.tailY == null ? 78 : o.tailY }, draw: `<g>${o.tail || tailBones(8)}</g>` },
    { id: "legF", name: "Front Leg", home: { x: 112, y: 150 }, draw: `<g>${longBone(1.05, -3)}<g transform="translate(2 42)">${toeBones(0.85, 0)}</g></g>` },
    { id: "legH", name: "Hind Leg", home: { x: 230, y: 150 }, draw: `<g>${longBone(1.12, 3)}<g transform="translate(6 46)">${toeBones(0.9, 0)}</g></g>` },
  ];
}
function sauropodSet(skull) {
  return [
    { id: "skull", name: "Skull", home: { x: 46, y: 44 }, draw: `<g>${skull}</g>` },
    { id: "neck", name: "Long Neck", home: { x: 98, y: 82 }, draw: `<g>${neckBones()}</g>` },
    { id: "ribs", name: "Ribs", home: { x: 188, y: 120 }, draw: `<g transform="scale(1.12)">${ribCage()}</g>` },
    { id: "tail", name: "Tail", home: { x: 288, y: 104 }, draw: `<g transform="scale(1.05)">${tailBones(6)}</g>` },
    { id: "legF", name: "Front Leg", home: { x: 150, y: 154 }, draw: `<g>${longBone(1.18, -2)}<g transform="translate(0 48)">${toeBones(0.9, 0)}</g></g>` },
    { id: "legH", name: "Hind Leg", home: { x: 238, y: 154 }, draw: `<g>${longBone(1.24, 2)}<g transform="translate(4 50)">${toeBones(1, 0)}</g></g>` },
  ];
}

/* ============================================================
   2-c) 완성 공룡 일러스트 생성기 — 에디토리얼 선형(라인아트) 스타일
   모노크롬: 크림 몸 + 검정 외곽선 + 은은한 내부 뼈. 색 인자는 무시하고 통일.
   ============================================================ */
function editorialPalette() {
  return { line: INK, body: PAPER, belly: PAPER2, bone: BONEC, eye: INK, plate: "#cfc7ac", spot: "rgba(23,22,15,0.10)" };
}
/* 공통: 다리 하나 (허벅지→정강이→3발톱) */
function legPart(x, top, h, w, c) {
  return `<path d="M${x},${top} Q${x - w},${top} ${x - w},${top + h * 0.5} L${x - w + 1},${top + h} Q${x - w},${top + h + 8} ${x},${top + h + 8} Q${x + w},${top + h + 8} ${x + w},${top + h} L${x + w - 1},${top + h * 0.5} Q${x + w},${top} ${x},${top} Z"/>` +
    `<path d="M${x - w + 2},${top + h + 6} l-3,7 M${x},${top + h + 6} l0,8 M${x + w - 2},${top + h + 6} l3,7" stroke="${c.line}" stroke-width="3.5" fill="none"/>`;
}
/* ── 수각류: 큰 머리(앞), 짧은 앞다리, 강한 뒷다리, 긴 꼬리 (수평 포식자 자세) ── */
function theropodArt(_c, o = {}) {
  const c = editorialPalette(), BN = c.bone;
  const head = o.dome
    ? `<path d="M96,98 Q60,96 48,72 Q42,48 78,44 Q116,42 122,70 Q126,94 100,100 Z"/><path d="M48,84 Q42,98 62,106 L112,100 Q122,94 120,80 Z"/>`
    : `<path d="M120,72 Q120,50 86,48 L38,54 Q18,60 18,82 Q18,96 40,98 L108,98 Q120,94 120,80 Z"/>
       <path d="M28,94 Q18,110 42,118 L106,110 Q120,104 116,90 L44,98 Q34,98 28,94 Z"/>
       <path fill="#efe6cf" stroke-width="1.8" d="M40,98 l3,9 l4,-9 M54,99 l3,9 l4,-9 M68,99 l3,9 l4,-9 M82,98 l3,8 l4,-8 M96,98 l3,7 l4,-7"/>`;
  return dinoSVG(`
    ${o.sail ? `<path d="M150,84 Q126,8 160,2 Q196,8 182,92 Z" fill="${c.body}" stroke="${c.line}" stroke-width="5" stroke-linejoin="round"/>
      <g fill="none" stroke="${BN}" stroke-width="2.2"><path d="M142,86 L154,16 M162,82 L169,8 M176,84 L179,20"/></g>` : ""}
    <g stroke="${c.line}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="${c.body}">
      <path d="M198,116 Q254,112 296,80 Q302,94 292,110 Q262,142 212,152 Q198,140 198,116 Z"/>
      <path d="M112,160 Q100,96 158,80 Q214,68 232,120 Q242,164 204,182 L142,182 Q114,176 112,160 Z"/>
      <path fill="${c.belly}" d="M188,150 Q178,150 177,168 L176,190 Q176,198 186,198 Q196,198 196,190 L195,168 Q194,150 188,150 Z"/>
      <path d="M122,98 Q98,92 90,72 L120,68 Q142,68 148,88 Q152,102 140,106 Z"/>
      ${head}
      <path d="M150,110 Q130,112 128,138 Q127,156 146,162 L146,190 Q146,200 158,200 Q170,200 170,190 L170,160 Q186,154 184,132 Q182,110 160,108 Q155,108 150,110 Z"/>
      <path d="M136,196 Q130,206 146,206 L174,206 Q182,206 178,196 L172,198 Q159,202 150,198 Z"/>
      <path d="M150,122 Q138,126 136,136 Q144,132 152,135 Z"/>
      ${o.horns ? `<path stroke-width="4" d="M66,50 l-6,-18 l16,10 Z"/><path stroke-width="4" d="M96,48 l6,-18 l-16,10 Z"/>` : ""}
    </g>
    <path d="M120,160 Q118,122 156,108 L202,120 Q212,152 198,180 L142,180 Q120,174 120,160 Z" fill="${c.belly}" stroke="none"/>
    <g fill="none" stroke="${BN}" stroke-width="2.3" stroke-linecap="round">
      <path d="M120,150 Q116,100 158,84 Q216,74 232,116"/>
      <path d="M150,98 Q146,126 156,150 M170,92 Q166,122 178,150 M192,94 Q188,122 200,150"/>
      <path d="M150,152 L149,192 M186,150 L185,190"/>
    </g>
    <g fill="${c.spot || BN}" opacity="0.2"><ellipse cx="202" cy="102" rx="9" ry="6"/><ellipse cx="230" cy="128" rx="7" ry="5"/></g>
    <circle cx="${o.dome ? 96 : 96}" cy="${o.dome ? 68 : 74}" r="7.5" fill="${c.eye}" stroke="${c.line}" stroke-width="3"/>
    <circle cx="${o.dome ? 97 : 97}" cy="${o.dome ? 68 : 74}" r="3.2" fill="${c.line}"/>`);
}
/* ── 각룡: 큰 프릴 + 3개의 뿔 + 낮고 묵직한 4족 몸 ── */
function ceratopsArt(_c, o = {}) {
  const c = editorialPalette(), BN = c.bone;
  const head = o.hadrosaur
    ? `<path d="M74,150 Q40,146 30,164 Q26,174 38,174 Q62,176 78,158 Z"/>
       <path d="M78,132 Q92,96 120,80 Q132,90 120,112 Q106,134 84,144 Z"/>`
    : `<path d="M92,150 Q34,138 26,80 Q24,58 46,58 Q84,60 100,104 Q108,132 92,150 Z"/>
       <path d="M92,150 Q60,150 44,168 Q40,178 52,178 Q78,180 96,160 Z"/>
       <path d="M44,168 Q34,172 30,182 L46,180 Z"/>
       <path stroke-width="4.5" d="M70,96 l-10,-30 l24,14 Z"/>
       <path stroke-width="4.5" d="M96,100 l-2,-34 l20,22 Z"/>
       <path stroke-width="4.5" d="M52,152 l-20,-16 l24,4 Z"/>
       ${o.spiky ? `<path stroke-width="4" d="M60,72 l-14,-16 l18,0 Z"/><path stroke-width="4" d="M84,64 l-4,-20 l16,10 Z"/><path stroke-width="4" d="M108,72 l10,-14 l4,18 Z"/>` : ""}`;
  return dinoSVG(`
    <g stroke="${c.line}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="${c.body}">
      <path d="M244,150 Q282,156 282,186 L258,182 Q246,166 244,150 Z"/>
      <path d="M96,158 Q104,118 168,112 Q236,110 254,152 Q262,178 224,186 L110,186 Q84,178 96,158 Z"/>
      ${head}
      ${legPart(126, 168, 30, 13, c)}
      ${legPart(212, 168, 30, 13, c)}
    </g>
    <path d="M120,158 Q116,128 168,124 Q230,124 244,154 Q250,176 218,184 L112,184 Q98,176 120,158 Z" fill="${c.belly}" stroke="none"/>
    <g fill="none" stroke="${BN}" stroke-width="2.3" stroke-linecap="round">
      <path d="M112,156 Q126,118 176,116 Q232,116 250,152"/>
      <path d="M156,120 Q152,146 162,166 M180,118 Q176,146 188,166 M204,120 Q200,146 210,164"/>
    </g>
    <g fill="${c.spot || BN}" opacity="0.2"><ellipse cx="180" cy="132" rx="9" ry="6"/><ellipse cx="210" cy="152" rx="7" ry="5"/></g>
    <circle cx="${o.hadrosaur ? 66 : 78}" cy="${o.hadrosaur ? 130 : 116}" r="6.2" fill="${c.eye}" stroke="${c.line}" stroke-width="3"/>
    <circle cx="${o.hadrosaur ? 67 : 79}" cy="${o.hadrosaur ? 130 : 116}" r="2.6" fill="${c.line}"/>`);
}
/* ── 검룡: 크게 아치진 등 + 큰 골판(또는 가시/갑옷) + 작은 머리 + 꼬리 가시 ── */
function stegoArt(_c, o = {}) {
  const c = editorialPalette(), BN = c.bone;
  // 등 라인이 크게 솟은 아치형
  const back = o.spikes
    ? `<g fill="${c.plate || c.body}" stroke="${c.line}" stroke-width="4">${[104, 130, 156, 182, 206].map((x, i) => { const up = 44 - Math.abs(i - 2) * 8; return `<path d="M${x},96 l-5,-${up} l14,${up - 2} Z"/>`; }).join("")}</g>`
    : o.armor
      ? `<g fill="${c.plate || c.body}" stroke="${c.line}" stroke-width="3">${[96, 122, 148, 174, 200].map((x) => `<ellipse cx="${x}" cy="98" rx="15" ry="9"/>`).join("")}</g>`
      : `<g fill="${c.plate || c.body}" stroke="${c.line}" stroke-width="4">
           <path d="M96,102 Q90,74 104,60 Q120,74 116,102 Z"/>
           <path d="M126,92 Q118,54 138,40 Q160,58 150,92 Z"/>
           <path d="M162,88 Q154,48 176,36 Q198,56 188,90 Z"/>
           <path d="M200,98 Q192,68 210,58 Q226,74 220,100 Z"/></g>`;
  const tail = o.armor
    ? `<g stroke="${c.line}" stroke-width="5" fill="${c.body}"><path d="M250,150 Q288,150 298,140 Q288,152 298,164 Q288,166 250,158 Z"/><circle cx="300" cy="152" r="14"/></g>`
    : `<g stroke="${c.line}" stroke-width="5" fill="${c.body}"><path d="M250,150 Q290,146 296,120 Q302,132 296,150 Q286,166 252,160 Z"/></g>
       <g stroke="${c.line}" stroke-width="4.5" fill="${c.plate || c.body}"><path d="M286,124 l14,-18 l2,16 Z"/><path d="M292,132 l18,-8 l-4,16 Z"/></g>`;
  return dinoSVG(`
    ${tail}
    <g stroke="${c.line}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="${c.body}">
      <!-- 아치진 등 몸통 -->
      <path d="M66,164 Q70,120 130,100 Q190,84 236,132 Q252,150 244,170 Q220,186 176,186 L92,186 Q62,182 66,164 Z"/>
      <!-- 작은 머리(앞·낮음) -->
      <path d="M66,158 Q40,156 30,168 Q26,178 40,178 Q58,180 72,166 Z"/>
      <path d="M30,168 Q22,172 20,180 L34,178 Z"/>
      ${legPart(104, 172, 26, 12, c)}
      ${legPart(198, 168, 32, 13, c)}
    </g>
    <path d="M84,166 Q92,134 140,120 Q194,108 232,150 Q244,168 214,182 L96,182 Q74,178 84,166 Z" fill="${c.belly}" stroke="none"/>
    ${back}
    <g fill="none" stroke="${BN}" stroke-width="2.3" stroke-linecap="round">
      <path d="M74,160 Q86,122 138,112 Q194,102 232,142"/>
      <path d="M120,122 Q116,146 126,166 M150,116 Q146,144 158,166 M180,118 Q176,146 188,164"/>
    </g>
    <circle cx="42" cy="164" r="5.5" fill="${c.eye}" stroke="${c.line}" stroke-width="3"/>
    <circle cx="43" cy="164" r="2.4" fill="${c.line}"/>`);
}
/* ── 용각류: 매우 긴 목 + 작은 머리(높이) + 큰 몸 + 긴 꼬리 + 기둥 다리 ── */
function sauropodArt(_c) {
  const c = editorialPalette(), BN = c.bone;
  return dinoSVG(`
    <g stroke="${c.line}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="${c.body}">
      <!-- 긴 꼬리 -->
      <path d="M214,150 Q262,150 300,132 Q276,164 228,172 Z"/>
      <!-- 큰 몸통 -->
      <path d="M96,160 Q92,116 158,110 Q226,106 246,152 Q254,176 214,184 L110,184 Q84,176 96,160 Z"/>
      <!-- 매우 긴 목 (아래→위로) + 작은 머리 -->
      <path d="M104,150 Q78,120 66,72 Q56,30 78,26 Q94,26 94,58 Q96,110 126,142 Z"/>
      <path d="M78,28 Q56,22 50,6 Q68,8 82,16 Q90,22 88,36 Z"/>
      <!-- 기둥 다리 4개 (앞다리가 조금 더 길게) -->
      ${legPart(118, 166, 34, 13, c)}
      ${legPart(154, 168, 32, 13, c)}
      ${legPart(206, 166, 34, 13, c)}
    </g>
    <path d="M112,162 Q112,134 160,130 Q222,130 240,154 Q246,174 216,182 L118,182 Q100,174 112,162 Z" fill="${c.belly}" stroke="none"/>
    <g fill="none" stroke="${BN}" stroke-width="2.3" stroke-linecap="round">
      <path d="M74,40 Q84,90 110,128 Q152,150 212,142 Q258,136 286,138"/>
      <path d="M150,132 Q146,154 156,170 M176,130 Q172,154 184,170 M202,132 Q198,154 210,168"/>
    </g>
    <g fill="${c.spot || BN}" opacity="0.18"><ellipse cx="182" cy="134" rx="9" ry="6"/><ellipse cx="212" cy="154" rx="7" ry="5"/></g>
    <circle cx="64" cy="22" r="5.5" fill="${c.eye}" stroke="${c.line}" stroke-width="3"/>
    <circle cx="65" cy="22" r="2.4" fill="${c.line}"/>`);
}

/* ---- 공룡 목록 (NEXT FOSSIL 로 순환) ---- */
const DINOS = [
  {
    key: "trex", name: "Tyrannosaurus Rex", short: "Tyrannosaurus", tag: "The most feared",
    era: "Late Cretaceous", diet: "Carnivore",
    desc: "강력한 턱과 날카로운 이빨을 가진 대표적인 육식 공룡. 짧은 앞발과 거대한 머리가 특징입니다.",
    bones: TREX_BONES,
    art: () => theropodArt({ line: "#4a3120", body: "#b5794a", belly: "#ecd6ab", spot: "#7a4e2c" }),
    theme: { site: "SITE A · HELL CREEK", sand: "#e3c894", sandDark: "#c9a568", edge: "#b89154", bg: "#f7efe0" },
  },
  {
    key: "trice", name: "Triceratops", short: "Triceratops", tag: "The most strategic",
    era: "Late Cretaceous", diet: "Herbivore",
    desc: "세 개의 뿔과 넓은 목 방패(프릴)를 가진 초식 공룡. 단단한 부리로 질긴 식물을 잘라 먹었습니다.",
    bones: TRICE_BONES,
    art: () => ceratopsArt({ line: "#4d3821", body: "#c0975c", belly: "#e9d3a3", spot: "#8a6338" }),
    theme: { site: "SITE B · RED BADLANDS", sand: "#dba873", sandDark: "#b3773f", edge: "#9c6636", bg: "#f5e7d6" },
  },
  {
    key: "stego", name: "Stegosaurus", short: "Stegosaurus", tag: "The best survivor",
    era: "Late Jurassic", diet: "Herbivore",
    desc: "등을 따라 늘어선 골판과 꼬리의 가시가 인상적인 초식 공룡. 작은 머리와 둥근 등이 특징입니다.",
    bones: STEGO_BONES,
    art: () => stegoArt({ line: "#453820", body: "#ac9058", belly: "#e0d0a2", plate: "#7d6a3f" }),
    theme: { site: "SITE C · MORRISON", sand: "#cdc084", sandDark: "#9c9350", edge: "#877e45", bg: "#f2efdb" },
  },
  {
    key: "raptor", name: "Velociraptor", short: "Velociraptor", tag: "The swift hunter",
    era: "Late Cretaceous", diet: "Carnivore",
    desc: "날렵한 몸과 큰 갈고리 발톱을 가진 작고 빠른 육식 공룡. 무리를 지어 사냥한 영리한 사냥꾼입니다.",
    bones: RAPTOR_BONES,
    art: () => theropodArt({ line: "#4a3626", body: "#a98a5f", belly: "#e6d4ad", spot: "#7a5f3a" }),
    theme: { site: "SITE D · GOBI DESERT", sand: "#d9c6a2", sandDark: "#b39d72", edge: "#9a8560", bg: "#f2ecdd" },
  },
  {
    key: "brachio", name: "Brachiosaurus", short: "Brachiosaurus", tag: "The gentle giant",
    era: "Late Jurassic", diet: "Herbivore",
    desc: "긴 목으로 높은 나무의 잎을 먹던 거대한 초식 공룡. 기둥 같은 네 다리로 몸을 지탱했습니다.",
    bones: BRACHIO_BONES,
    art: () => sauropodArt({ line: "#443722", body: "#b09a72", belly: "#e4d7b6", spot: "#7c6642" }),
    theme: { site: "SITE E · TENDAGURU", sand: "#c9c69a", sandDark: "#93926a", edge: "#7e7d58", bg: "#eff0e0" },
  },

  // ===== 추가 10종 (아키타입 기반) =====
  {
    key: "allo", name: "Allosaurus", short: "Allosaurus", tag: "The apex predator",
    era: "Late Jurassic", diet: "Carnivore",
    desc: "쥐라기 최상위 포식자. 눈 위의 볼록한 뼈 능선과 강한 앞발톱으로 사냥했습니다.",
    bones: theropodSet(theropodSkull({ brow: true })),
    art: () => theropodArt({ line: "#52341f", body: "#ba7f52", belly: "#e8d2a6", spot: "#83562f" }),
    theme: { site: "SITE F · CLEVELAND-LLOYD", sand: "#dcae7f", sandDark: "#b6814f", edge: "#9e6c3e", bg: "#f4e8d6" },
  },
  {
    key: "spino", name: "Spinosaurus", short: "Spinosaurus", tag: "The river giant",
    era: "Cretaceous", diet: "Carnivore",
    desc: "등에 커다란 돛을 가진 거대한 육식 공룡. 물가에서 물고기를 잡아먹었습니다.",
    bones: theropodSet(theropodSkull({ crest: true }), { sail: true, tailUp: 16 }),
    art: () => theropodArt({ line: "#46341f", body: "#9c8154", belly: "#ded0ab", spot: "#6f5b34" }, { sail: true }),
    theme: { site: "SITE G · KEM KEM", sand: "#cdb488", sandDark: "#9c8a5c", edge: "#867751", bg: "#efe7d4" },
  },
  {
    key: "carno", name: "Carnotaurus", short: "Carnotaurus", tag: "The horned bull",
    era: "Late Cretaceous", diet: "Carnivore",
    desc: "머리에 두 개의 뿔이 달린 빠른 육식 공룡. 짧은 앞발과 날렵한 몸이 특징입니다.",
    bones: theropodSet(theropodSkull({ horns: true })),
    art: () => theropodArt({ line: "#5a2f22", body: "#bb7040", belly: "#eccfa2", spot: "#8f4a2a" }, { horns: true }),
    theme: { site: "SITE H · LA COLONIA", sand: "#dcaa78", sandDark: "#b17a45", edge: "#996633", bg: "#f4e6d3" },
  },
  {
    key: "pachy", name: "Pachycephalosaurus", short: "Pachycephalosaurus", tag: "The headbutter",
    era: "Late Cretaceous", diet: "Herbivore",
    desc: "두껍고 둥근 돔 모양 머리뼈로 유명한 공룡. 머리를 부딪쳐 힘을 겨뤘다고 알려져 있습니다.",
    bones: theropodSet(smallSkull({ dome: true }), { spine: 8, tailUp: 12 }),
    art: () => theropodArt({ line: "#47372a", body: "#a98a68", belly: "#e2d3b6", spot: "#7c6248" }, { dome: true }),
    theme: { site: "SITE I · HELL CREEK", sand: "#d8c197", sandDark: "#a89466", edge: "#8f7d55", bg: "#f2ecdc" },
  },
  {
    key: "styraco", name: "Styracosaurus", short: "Styracosaurus", tag: "The spiked shield",
    era: "Late Cretaceous", diet: "Herbivore",
    desc: "목 방패 둘레에 길고 뾰족한 뿔이 왕관처럼 늘어선 초식 공룡입니다.",
    bones: quadSet(ceratopsSkull({ spiky: true, brow: false })),
    art: () => ceratopsArt({ line: "#543a20", body: "#b6864c", belly: "#e6cd99", spot: "#8a5f30" }, { spiky: true }),
    theme: { site: "SITE J · DINOSAUR PARK", sand: "#d8a76f", sandDark: "#ac7440", edge: "#946231", bg: "#f3e6d2" },
  },
  {
    key: "anky", name: "Ankylosaurus", short: "Ankylosaurus", tag: "The living tank",
    era: "Late Cretaceous", diet: "Herbivore",
    desc: "온몸을 뼈 갑옷으로 덮고 꼬리 끝에 단단한 곤봉을 가진 초식 공룡입니다.",
    bones: quadSet(smallSkull(), { back: armorBack(), backName: "Armor", backY: 58, tail: clubTail(), tailName: "Club Tail", tailY: 92, skullHome: { x: 58, y: 100 } }),
    art: () => stegoArt({ line: "#3d3227", body: "#8f7a55", belly: "#d8c8a0", plate: "#6f5d3c" }, { armor: true }),
    theme: { site: "SITE K · SCOLLARD", sand: "#c8b285", sandDark: "#988656", edge: "#82724a", bg: "#f0e8d3" },
  },
  {
    key: "kentro", name: "Kentrosaurus", short: "Kentrosaurus", tag: "The spiny guard",
    era: "Late Jurassic", diet: "Herbivore",
    desc: "등과 꼬리를 따라 날카로운 가시가 늘어선 검룡류 초식 공룡입니다.",
    bones: quadSet(smallSkull(), { back: spikeBack(), backName: "Spikes", backY: 60, tail: spikeTail(), tailName: "Spiked Tail", tailY: 96, skullHome: { x: 56, y: 112 } }),
    art: () => stegoArt({ line: "#3f3626", body: "#9e885c", belly: "#ddcc9e", plate: "#6d5c38" }, { spikes: true }),
    theme: { site: "SITE L · TENDAGURU", sand: "#c6c496", sandDark: "#909063", edge: "#7b7b53", bg: "#eeefdc" },
  },
  {
    key: "diplo", name: "Diplodocus", short: "Diplodocus", tag: "The long whip",
    era: "Late Jurassic", diet: "Herbivore",
    desc: "채찍처럼 아주 긴 꼬리와 긴 목을 가진 거대한 초식 공룡입니다.",
    bones: sauropodSet(smallSkull()),
    art: () => sauropodArt({ line: "#40372a", body: "#a2947a", belly: "#ddd2bc", spot: "#6c6250" }),
    theme: { site: "SITE M · MORRISON", sand: "#cbc7a2", sandDark: "#95916c", edge: "#7f7c58", bg: "#eff0e2" },
  },
  {
    key: "apato", name: "Apatosaurus", short: "Apatosaurus", tag: "The thunder lizard",
    era: "Late Jurassic", diet: "Herbivore",
    desc: "굵고 튼튼한 몸과 긴 목을 가진 거대한 초식 공룡. 이름은 '속이는 도마뱀'이라는 뜻입니다.",
    bones: sauropodSet(smallSkull()),
    art: () => sauropodArt({ line: "#463726", body: "#967951", belly: "#ddc9a2", spot: "#6f5738" }),
    theme: { site: "SITE N · MORRISON", sand: "#d3bd8f", sandDark: "#a08a5c", edge: "#89744b", bg: "#f2ead6" },
  },
  {
    key: "para", name: "Parasaurolophus", short: "Parasaurolophus", tag: "The crest caller",
    era: "Late Cretaceous", diet: "Herbivore",
    desc: "머리 뒤로 길게 뻗은 관(볏)으로 소리를 냈다고 알려진 오리주둥이 초식 공룡입니다.",
    bones: quadSet(smallSkull({ crest: true }), { skullHome: { x: 60, y: 78 } }),
    art: () => ceratopsArt({ line: "#4a3f22", body: "#c2b154", belly: "#e8e0b0", spot: "#8f8038" }, { hadrosaur: true }),
    theme: { site: "SITE O · KAIPAROWITS", sand: "#cfc48a", sandDark: "#9a8f5b", edge: "#847a4d", bg: "#f0ecd6" },
  },
];

/* ============================================================
   공룡 도감(컬렉션) — 발굴 완료한 공룡을 localStorage 에 저장
   ============================================================ */
function loadCollected() {
  try { return new Set(JSON.parse(localStorage.getItem("ddl_collected") || "[]")); }
  catch (e) { return new Set(); }
}
function saveCollected(set) {
  try { localStorage.setItem("ddl_collected", JSON.stringify([...set])); } catch (e) {}
}
let collected = loadCollected();
// 공룡별 획득 메타(닌텐도풍 카드용): 날짜 · 발굴지 · 깊이
function loadDexMeta() { try { return JSON.parse(localStorage.getItem("ddl_dexmeta") || "{}"); } catch (e) { return {}; } }
let dexMeta = loadDexMeta();
function saveDexMeta() { try { localStorage.setItem("ddl_dexmeta", JSON.stringify(dexMeta)); } catch (e) {} }
function recordDexMeta(dino) {
  if (dexMeta[dino.key]) return;
  const d = new Date();
  const date = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
  const site = ((dino.theme && dino.theme.site) || "UNKNOWN SITE").replace(/^SITE\s+/i, "");
  dexMeta[dino.key] = { date, site, depth: digDepth };
  saveDexMeta();
}

// 공룡의 전체 뼈대를 하나의 흰 골격 SVG로 (1번 이미지 스타일)
function renderSkeleton(dino) {
  const parts = dino.bones.map((b) =>
    `<g transform="translate(${b.home.x} ${b.home.y})">${b.draw}</g>`).join("");
  return `<svg class="skeleton-svg" viewBox="-16 -12 360 250" xmlns="${SVGNS}">
    <g fill="none" stroke="#17160f" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${parts}</g>
  </svg>`;
}

// 도감 화면 채우기
/* ============================================================
   17) GACHA (Egg Capsule) · 희귀도 · 확장 로스터(50종+)
   ============================================================ */
const RARITY = {
  common:    { name: "Common",    w: 56 },
  rare:      { name: "Rare",      w: 28 },
  epic:      { name: "Epic",      w: 12 },
  legendary: { name: "Legendary", w: 4 },
};
// 아키타입(kind) + 옵션(opt) → 아트 / 뼈대 생성 (기본 15종과 동일한 생성기 재사용)
function gachaArt(kind, opt) {
  opt = opt || {};
  if (kind === "thero") return theropodArt(null, opt);
  if (kind === "cera") return ceratopsArt(null, opt);
  if (kind === "stego") return stegoArt(null, opt);
  return sauropodArt(null);
}
function gachaBones(kind, opt) {
  opt = opt || {};
  if (kind === "thero") return theropodSet(theropodSkull(opt.dome ? { crest: true } : { brow: true }), { sail: !!opt.sail, tailUp: opt.sail ? 16 : undefined });
  if (kind === "cera") {
    if (opt.hadrosaur) return quadSet(smallSkull({ crest: true }), { skullHome: { x: 60, y: 78 } });
    return quadSet(ceratopsSkull({ spiky: !!opt.spiky, brow: false }));
  }
  if (kind === "stego") {
    if (opt.armor) return quadSet(smallSkull(), { back: armorBack(), backName: "Armor", backY: 58, tail: clubTail(), tailName: "Club Tail", tailY: 92, skullHome: { x: 58, y: 100 } });
    return quadSet(smallSkull(), { back: spikeBack(), backName: "Spikes", backY: 60, tail: spikeTail(), tailName: "Spiked Tail", tailY: 96, skullHome: { x: 56, y: 112 } });
  }
  return sauropodSet(smallSkull());
}

// 기본 15종 희귀도(발굴로 획득)
const BASE_RARITY = {
  trex: "epic", spino: "epic", brachio: "rare", trice: "rare", stego: "rare",
  raptor: "common", allo: "rare", carno: "rare", pachy: "common", styraco: "rare",
  anky: "rare", kentro: "common", diplo: "common", apato: "common", para: "common",
};

// GACHA 전용 확장 로스터 — kind/opt 로 아트+뼈대를 모두 생성 (뽑기→발굴로 획득)
const GACHA_DINOS = [
  // Common
  { key: "g_gallimimus", name: "Gallimimus", rarity: "common", kind: "thero", opt: {} },
  { key: "g_ornithomimus", name: "Ornithomimus", rarity: "common", kind: "thero", opt: {} },
  { key: "g_compsognathus", name: "Compsognathus", rarity: "common", kind: "thero", opt: {} },
  { key: "g_coelophysis", name: "Coelophysis", rarity: "common", kind: "thero", opt: {} },
  { key: "g_oviraptor", name: "Oviraptor", rarity: "common", kind: "thero", opt: {} },
  { key: "g_dracorex", name: "Dracorex", rarity: "common", kind: "thero", opt: { dome: true } },
  { key: "g_homalocephale", name: "Homalocephale", rarity: "common", kind: "thero", opt: { dome: true } },
  { key: "g_protoceratops", name: "Protoceratops", rarity: "common", kind: "cera", opt: {} },
  { key: "g_chasmosaurus", name: "Chasmosaurus", rarity: "common", kind: "cera", opt: {} },
  { key: "g_iguanodon", name: "Iguanodon", rarity: "common", kind: "cera", opt: { hadrosaur: true } },
  { key: "g_edmontosaurus", name: "Edmontosaurus", rarity: "common", kind: "cera", opt: { hadrosaur: true } },
  { key: "g_corythosaurus", name: "Corythosaurus", rarity: "common", kind: "cera", opt: { hadrosaur: true } },
  { key: "g_nodosaurus", name: "Nodosaurus", rarity: "common", kind: "stego", opt: { armor: true } },
  { key: "g_camarasaurus", name: "Camarasaurus", rarity: "common", kind: "sauro", opt: {} },
  { key: "g_amargasaurus", name: "Amargasaurus", rarity: "common", kind: "sauro", opt: {} },
  { key: "g_lambeosaurus", name: "Lambeosaurus", rarity: "common", kind: "cera", opt: { hadrosaur: true } },
  { key: "g_gasparinisaura", name: "Gasparinisaura", rarity: "common", kind: "cera", opt: { hadrosaur: true } },
  { key: "g_dryosaurus", name: "Dryosaurus", rarity: "common", kind: "cera", opt: { hadrosaur: true } },
  // Rare
  { key: "g_baryonyx", name: "Baryonyx", rarity: "rare", kind: "thero", opt: { sail: true } },
  { key: "g_suchomimus", name: "Suchomimus", rarity: "rare", kind: "thero", opt: { sail: true } },
  { key: "g_utahraptor", name: "Utahraptor", rarity: "rare", kind: "thero", opt: {} },
  { key: "g_deinonychus", name: "Deinonychus", rarity: "rare", kind: "thero", opt: {} },
  { key: "g_therizinosaurus", name: "Therizinosaurus", rarity: "rare", kind: "thero", opt: {} },
  { key: "g_pentaceratops", name: "Pentaceratops", rarity: "rare", kind: "cera", opt: { spiky: true } },
  { key: "g_euoplocephalus", name: "Euoplocephalus", rarity: "rare", kind: "stego", opt: { armor: true } },
  { key: "g_miragaia", name: "Miragaia", rarity: "rare", kind: "stego", opt: {} },
  { key: "g_mamenchisaurus", name: "Mamenchisaurus", rarity: "rare", kind: "sauro", opt: {} },
  { key: "g_saltasaurus", name: "Saltasaurus", rarity: "rare", kind: "sauro", opt: {} },
  { key: "g_carnotaurus2", name: "Aucasaurus", rarity: "rare", kind: "thero", opt: { horns: true } },
  { key: "g_pachyceph2", name: "Stygimoloch", rarity: "rare", kind: "thero", opt: { dome: true } },
  // Epic
  { key: "g_giganotosaurus", name: "Giganotosaurus", rarity: "epic", kind: "thero", opt: {} },
  { key: "g_acrocanthosaurus", name: "Acrocanthosaurus", rarity: "epic", kind: "thero", opt: { sail: true } },
  { key: "g_concavenator", name: "Concavenator", rarity: "epic", kind: "thero", opt: { sail: true } },
  { key: "g_torosaurus", name: "Torosaurus", rarity: "epic", kind: "cera", opt: {} },
  { key: "g_ankylosaurus2", name: "Euoplo Prime", rarity: "epic", kind: "stego", opt: { armor: true } },
  { key: "g_diplodocus2", name: "Supersaurus", rarity: "epic", kind: "sauro", opt: {} },
  { key: "g_brontosaurus", name: "Brontosaurus", rarity: "epic", kind: "sauro", opt: {} },
  { key: "g_kentro2", name: "Gigantspinosaurus", rarity: "epic", kind: "stego", opt: { spikes: true } },
  // Legendary
  { key: "g_golden_rex", name: "Golden Rex", rarity: "legendary", kind: "thero", opt: {} },
  { key: "g_crystal_trike", name: "Crystal Trike", rarity: "legendary", kind: "cera", opt: { spiky: true } },
  { key: "g_ancient_titan", name: "Ancient Titan", rarity: "legendary", kind: "sauro", opt: {} },
  { key: "g_spectral_stego", name: "Spectral Stego", rarity: "legendary", kind: "stego", opt: {} },
  { key: "g_prism_raptor", name: "Prism Raptor", rarity: "legendary", kind: "thero", opt: { horns: true } },
];
// 각 항목에 art() 부여 (컬렉션 그리드/리빌에서 사용)
GACHA_DINOS.forEach((d) => { d.art = () => gachaArt(d.kind, d.opt); });

// 발굴 대상용 풀 공룡 객체(발굴+복원+완료 흐름에 필요한 필드 구성)
const GACHA_ERA = { thero: "Cretaceous Period", cera: "Cretaceous Period", stego: "Jurassic Period", sauro: "Jurassic Period" };
const GACHA_DIET = { thero: "Carnivore", cera: "Herbivore", stego: "Herbivore", sauro: "Herbivore" };
const GACHA_THEME = {
  common:    { site: "CAPSULE SITE · COMMON",    sand: "#ddd3b6", sandDark: "#b7ac89", edge: "#9a8f6b", bg: "#f1ecda" },
  rare:      { site: "CAPSULE SITE · RARE",      sand: "#c7d0d8", sandDark: "#93a2ad", edge: "#7b8b96", bg: "#e9eef1" },
  epic:      { site: "CAPSULE SITE · EPIC",      sand: "#d3c6dc", sandDark: "#a98fbd", edge: "#8f74a6", bg: "#efe8f2" },
  legendary: { site: "CAPSULE SITE · LEGENDARY", sand: "#e6d3a0", sandDark: "#c9a94f", edge: "#b08f2e", bg: "#f6efd8" },
};
function gachaToDino(g) {
  return {
    key: g.key, name: g.name, short: g.name, tag: `${RARITY[g.rarity].name} capsule`,
    era: GACHA_ERA[g.kind], diet: GACHA_DIET[g.kind],
    desc: `${g.name} — 가챠 캡슐에서 발견한 ${RARITY[g.rarity].name} 등급 화석. 직접 발굴해 되살렸습니다.`,
    bones: gachaBones(g.kind, g.opt),
    art: () => gachaArt(g.kind, g.opt),
    theme: GACHA_THEME[g.rarity],
    isGacha: true, rarity: g.rarity,
  };
}
const GACHA_COST = 5;
function pickRarity() {
  const total = Object.values(RARITY).reduce((a, r) => a + r.w, 0);
  let x = Math.random() * total;
  for (const k of Object.keys(RARITY)) { if ((x -= RARITY[k].w) < 0) return k; }
  return "common";
}
function gachaByKey(k) { return GACHA_DINOS.find((d) => d.key === k); }

function renderDex() {
  const grid = $("#dex-grid");
  grid.innerHTML = "";
  DINOS.forEach((dino) => {
    const got = collected.has(dino.key);
    const rar = BASE_RARITY[dino.key] || "common";
    const card = document.createElement("div");
    card.className = "dex-card rar-" + rar + (got ? " got" : " locked");
    if (got) {
      const m = dexMeta[dino.key] || {};
      const playable = !!DINO_GAME[dino.key];
      card.dataset.key = dino.key;
      card.innerHTML =
        `<div class="dex-rar rarity-${rar}">${RARITY[rar].name}</div>` +
        `<div class="dex-art">${dino.art()}</div>` +
        `<div class="dex-name">${dino.short}</div>` +
        `<div class="dex-tag">“${dino.tag}”</div>` +
        `<div class="dex-info">${dino.era} · ${dino.diet}</div>` +
        `<div class="dex-meta">` +
          `<span>◷ ${m.date || "—"}</span>` +
          `<span>⚑ ${m.site || "—"}</span>` +
          `<span>▽ ${m.depth != null ? m.depth + "m" : "—"}</span>` +
        `</div>` +
        `<div class="dex-play">${playable ? "Play ▶" : "Exhibit"}</div>`;
      card.addEventListener("click", () => openDinoModal(dino));
    } else {
      card.innerHTML =
        `<div class="dex-rar rarity-${rar}">${RARITY[rar].name}</div>` +
        `<div class="dex-art dim">${renderSkeleton(dino)}</div>` +
        `<div class="dex-name">? ? ?</div>` +
        `<div class="dex-tag">Undiscovered</div>` +
        `<div class="dex-locked-meta">발굴 후 잠금 해제</div>`;
    }
    grid.appendChild(card);
  });
  const n = DINOS.filter((d) => collected.has(d.key)).length;
  $("#dex-count").textContent = String(n);
  $("#dex-total").textContent = String(DINOS.length);
  $("#dex-badge").textContent = `${n}/${DINOS.length}`;

  // 진행 바
  const fill = $("#dex-bar-fill");
  if (fill) fill.style.width = Math.round((n / DINOS.length) * 100) + "%";
  // 박물관 완성 메시지
  const cmsg = $("#dex-complete-msg");
  if (cmsg) cmsg.innerHTML = (n === DINOS.length)
    ? `<div class="dex-complete">Museum Complete — all species exhibited</div>` : "";
  // 발굴한 보물 진열대
  const tel = $("#dex-treasures");
  if (tel) tel.innerHTML = Object.keys(TREASURES).map((id) =>
    `<span class="dex-treasure">${treasureIconSVG(id)} <b>${treasures[id] || 0}</b></span>`).join("");
}

let dinoIndex = 0;                       // 현재 공룡
// 가챠 캡슐 발굴 대기열(뽑은 공룡 key 목록) + 현재 발굴 대상 오버라이드
function loadDigQueue() { try { return JSON.parse(localStorage.getItem("ddl_digqueue") || "[]"); } catch (e) { return []; } }
let digQueue = loadDigQueue();
function saveDigQueue() { try { localStorage.setItem("ddl_digqueue", JSON.stringify(digQueue)); } catch (e) {} }
let digTarget = null;                    // 가챠 캡슐이면 gachaToDino 결과, 아니면 null
const currentDino = () => digTarget || DINOS[dinoIndex];

/* ============================================================
   3) 인트로 배경 일러스트
   ============================================================ */
// 인트로 타이틀 아래 — 선형(outline) 뼈 도형 띠 (레퍼런스의 추상 형태 느낌)
(function buildIntroArt() {
  const items = [
    { s: 0.92, d: theropodSkull() },
    { s: 1.0, d: ribCage() },
    { s: 0.9, d: `<g transform="rotate(90)">${longBone(1.35, 0)}</g>` },
    { s: 0.95, d: tailBones(16) },
    { s: 0.9, d: backBone(14) },
    { s: 0.82, d: ceratopsSkull({}) },
    { s: 0.95, d: `<g transform="rotate(90)">${neckBones()}</g>` },
  ];
  const strip = items.map((it, i) =>
    `<g transform="translate(${80 + i * 150} 66) scale(${it.s})" ${BONE_ATTR}>${it.d}</g>`).join("");
  $("#intro-art").innerHTML =
    `<svg viewBox="0 0 ${80 + items.length * 150} 132" xmlns="${SVGNS}" preserveAspectRatio="xMinYMid meet">${strip}</svg>`;
})();

/* ============================================================
   4) 화면 전환 & 토스트
   ============================================================ */
function showScreen(id) {
  $$(".screen").forEach((s) => s.classList.remove("is-active"));
  $("#" + id).classList.add("is-active");
  window.scrollTo({ top: 0, behavior: "smooth" });
  // HUD 는 항상 표시(오디오·홈 버튼). 통계는 인트로 외에서만.
  const playing = id !== "screen-intro";
  document.body.classList.toggle("playing", playing);
  const stats = $("#hud-stats");
  if (stats) stats.style.display = playing ? "flex" : "none";
  updateHUD();
}

function toast(text, opts = {}) {
  const el = document.createElement("div");
  el.className = "toast" + (opts.muted ? " muted" : "") + (opts.treasure ? " treasure" : "");
  const icon = opts.icon ? `<span class="toast-icon">${opts.icon}</span>` : "";
  el.innerHTML = icon + `<span>${text}</span>`;
  $("#toast-layer").appendChild(el);
  setTimeout(() => {
    el.classList.add("out");
    setTimeout(() => el.remove(), 400);
  }, opts.muted ? 1000 : 1500);
}

/* ============================================================
   4-b) 파티클 이펙트 (먼지 · 반짝임 · 링)
   layer: 파티클을 담을 DOM (position:relative/absolute 컨테이너)
   ============================================================ */
function spawnFx(layer, x, y, cls, opts = {}) {
  const el = document.createElement("div");
  el.className = "fx " + cls;
  el.style.left = x + "px";
  el.style.top = y + "px";
  if (opts.dx != null) el.style.setProperty("--dx", opts.dx + "px");
  if (opts.dy != null) el.style.setProperty("--dy", opts.dy + "px");
  if (opts.spark) el.style.setProperty("--spark", opts.spark);
  layer.appendChild(el);
  setTimeout(() => el.remove(), opts.life || 700);
}
// 먼지 몇 알
function dustBurst(layer, x, y, n = 4) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, d = 8 + Math.random() * 16;
    spawnFx(layer, x, y, "fx-dust", { dx: Math.cos(a) * d, dy: Math.sin(a) * d - 8, life: 620 });
  }
}
// 발견 반짝임(별 + 링)
function sparkBurst(layer, x, y, spark = "#f2c14e") {
  spawnFx(layer, x, y, "fx-ring", { spark, life: 520 });
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2, d = 14 + Math.random() * 22;
    spawnFx(layer, x, y, "fx-spark", { dx: Math.cos(a) * d, dy: Math.sin(a) * d, spark, life: 720 });
  }
}

// 뼈 조각 하나를 작은 아이콘 SVG로 렌더 (dig 타일 / 토스트용)
function boneIconSVG(bone) {
  return `<svg class="bone-icon" viewBox="-74 -72 148 144" xmlns="${SVGNS}">
    <g ${BONE_ATTR}>${bone.draw}</g></svg>`;
}

/* ============================================================
   5) 발굴 화면
   - 작은 격자(5x4)에 뼈 + 가짜 오브젝트를 배치
   - 타일 위를 클릭하거나 드래그(문지르기)하면 한 번에 드러남
   ============================================================ */
let foundBones = new Set();
let digItems = [];                 // 모래 밑에 묻힌 뼈/장식들
let sandCanvas = null, sandCtx = null;
let digW = 0, digH = 0, brushR = 20;
let brushing = false, lastBrush = null;

// 가짜 오브젝트 그림
const DECOY_ART = {
  rock: `<g ${BONE_ATTR}><path d="M-30,14 Q-34,-6 -14,-14 Q4,-24 22,-10 Q38,0 32,16 Q28,28 4,30 Q-22,30 -30,14 Z"/><path fill="none" stroke-width="3" d="M-10,0 L2,8 M10,-6 L16,6"/></g>`,
  leaf: `<g ${BONE_ATTR}><path d="M0,-36 Q34,-16 0,36 Q-34,-16 0,-36 Z"/><path fill="none" stroke-width="3" d="M0,-30 L0,30 M0,-10 L-16,-16 M0,-10 L16,-16 M0,6 L-16,0 M0,6 L16,0"/></g>`,
  shell: `<g ${BONE_ATTR}><path d="M-26,10 Q-26,-22 0,-22 Q26,-22 26,10 Q26,18 0,18 Q-26,18 -26,10 Z"/><path fill="none" stroke-width="3" d="M0,-20 L0,16 M-14,-16 L-18,14 M14,-16 L18,14"/></g>`,
};
function decoyIconSVG(kind) {
  return `<svg class="bone-icon" viewBox="-46 -46 92 92" xmlns="${SVGNS}">${DECOY_ART[kind]}</svg>`;
}

/* ============================================================
   5-b) 보물 (보석 · 공룡알) — 발굴 중 특별 발견물 + 영구 저장
   ============================================================ */
const TREASURES = {
  amber:   { name: "Amber",     rare: false, art: `<path d="M0,-32 Q26,-20 24,8 Q22,30 0,32 Q-22,30 -24,8 Q-26,-20 0,-32 Z" fill="#e7e3d2" stroke="#17160f" stroke-width="3"/><path d="M-8,-14 Q-14,4 -6,20" fill="none" stroke="#17160f" stroke-width="2" opacity="0.5"/><circle cx="6" cy="-2" r="2.6" fill="#17160f"/>` },
  crystal: { name: "Crystal",   rare: false, art: `<path d="M0,-34 L20,-6 L12,30 L-12,30 L-20,-6 Z" fill="#e7e3d2" stroke="#17160f" stroke-width="3"/><path d="M0,-34 L0,30 M-20,-6 L20,-6" stroke="#17160f" stroke-width="1.8" opacity="0.45" fill="none"/>` },
  egg:     { name: "Dino Egg",  rare: true,  art: `<ellipse cx="0" cy="2" rx="24" ry="30" fill="#e7e3d2" stroke="#17160f" stroke-width="3.2"/><g fill="#17160f"><circle cx="-8" cy="-6" r="2.2"/><circle cx="6" cy="2" r="2.2"/><circle cx="-3" cy="14" r="2.2"/><circle cx="10" cy="-10" r="1.6"/></g>` },
  gold:    { name: "Gold Nugget", rare: true, art: `<path d="M-22,6 Q-26,-12 -8,-16 Q8,-24 22,-10 Q30,2 22,16 Q10,28 -8,24 Q-20,20 -22,6 Z" fill="#e7e3d2" stroke="#17160f" stroke-width="3"/><path d="M-8,-6 L2,2 M8,-10 L14,0" stroke="#17160f" stroke-width="2" opacity="0.5"/>` },
};
function treasureIconSVG(id) {
  return `<svg class="bone-icon" viewBox="-40 -40 80 80" xmlns="${SVGNS}">${TREASURES[id].art}</svg>`;
}
function loadTreasures() {
  try { return Object.assign({ amber: 0, crystal: 0, egg: 0, gold: 0 }, JSON.parse(localStorage.getItem("ddl_treasures") || "{}")); }
  catch (e) { return { amber: 0, crystal: 0, egg: 0, gold: 0 }; }
}
function saveTreasures() { try { localStorage.setItem("ddl_treasures", JSON.stringify(treasures)); } catch (e) {} }
let treasures = loadTreasures();
const treasureTotal = () => Object.values(treasures).reduce((a, b) => a + b, 0);

// 발굴 랜덤 이벤트 (매 발굴마다 분위기/보상 변화)
const DIG_EVENTS = [
  { id: "normal", w: 5, label: null, extra: 0 },
  { id: "gem", w: 2, label: "Gem Vein", extra: 1, force: "crystal" },
  { id: "amberfall", w: 2, label: "Amber Seam", extra: 1, force: "amber" },
  { id: "nest", w: 1, label: "Fossil Nest", extra: 1, force: "egg" },
  { id: "rich", w: 1, label: "Rich Bonebed", extra: 2 },
];
function pickEvent() {
  const total = DIG_EVENTS.reduce((a, e) => a + e.w, 0);
  let r = Math.random() * total;
  for (const e of DIG_EVENTS) { if ((r -= e.w) < 0) return e; }
  return DIG_EVENTS[0];
}

/* 상단 HUD 갱신 (수집 / 공룡알 재화) */
function updateHUD() {
  const d = $("#hud-dino"); if (d) d.textContent = `${collected.size}/${DINOS.length}`;
  const e = $("#hud-egg"); if (e) e.textContent = String(treasures.egg || 0);
}

function applyTheme() {
  const t = currentDino().theme;
  // 색상은 모노크롬으로 통일(테마 색 미적용). 발굴지/대상 텍스트만 갱신.
  $("#dig-site").textContent = t.site;
  $("#dig-dino-name").textContent = currentDino().short;
  $("#dig-dino-meta").textContent = `${currentDino().era} · ${currentDino().diet}`;
}

// 모래를 캔버스에 칠하기 (모노 톤 + 알갱이 질감, 깊을수록 어두운 흙)
function fillSand() {
  const dk = Math.min(46, (digDepth || 0) * 1.2);   // 깊이에 따른 어두움
  const base = `rgb(${195 - dk},${188 - dk},${164 - dk})`;
  const grain = `rgb(${211 - dk},${204 - dk},${180 - dk})`;
  sandCtx.globalCompositeOperation = "source-over";
  sandCtx.fillStyle = base;                        // 모래(위층)
  sandCtx.fillRect(0, 0, digW, digH);
  for (let i = 0; i < (digW * digH) / 5000; i++) {
    const x = Math.random() * digW, y = Math.random() * digH, r = Math.random() * 26 + 10;
    sandCtx.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.06)" : "rgba(23,22,15,0.06)";
    sandCtx.beginPath(); sandCtx.arc(x, y, r, 0, 7); sandCtx.fill();
  }
  sandCtx.fillStyle = grain;
  for (let i = 0; i < (digW * digH) / 1400; i++) {
    const x = Math.random() * digW, y = Math.random() * digH;
    sandCtx.globalAlpha = 0.5;
    sandCtx.beginPath(); sandCtx.arc(x, y, Math.random() * 2 + 1, 0, 7); sandCtx.fill();
  }
  sandCtx.globalAlpha = 1;
}

function buildDig() {
  const dino = currentDino();
  foundBones = new Set();
  digItems = [];
  brushing = false; lastBrush = null;
  applyTheme();

  $("#dig-count").textContent = "0";
  $("#dig-total").textContent = String(dino.bones.length);
  $("#btn-to-restore").disabled = true;

  const pit = $("#dig-pit");
  pit.innerHTML = `<div class="buried-layer" id="buried-layer"></div><canvas class="sand-canvas" id="sand-canvas"></canvas><div class="fx-layer" id="dig-fx"></div>`;
  const buried = $("#buried-layer");
  sandCanvas = $("#sand-canvas");
  sandCtx = sandCanvas.getContext("2d");

  // 캔버스 픽셀 크기 = 실제 표시 크기
  digW = pit.clientWidth || 600;
  digH = pit.clientHeight || 380;
  sandCanvas.width = digW;
  sandCanvas.height = digH;
  brushR = Math.max(16, digW * 0.032);

  // 날씨(랜덤) + 지층 깊이 적용 → 배경/분위기 변화 + 확률 보정
  const env = applyWeatherDepth();

  // 배너 칩: 이전 칩 정리 후 깊이 · 날씨 · 랜덤이벤트 표시
  const banner = $("#dig-banner");
  banner.querySelectorAll(".dig-event, .weather-chip, .depth-chip").forEach((n) => n.remove());
  banner.insertAdjacentHTML("beforeend", `<span class="depth-chip">Depth ${digDepth}m</span>`);
  banner.insertAdjacentHTML("beforeend", `<span class="weather-chip">${currentWeather.ico} ${currentWeather.name}</span>`);
  const ev = pickEvent();
  if (ev.label) banner.insertAdjacentHTML("beforeend", `<span class="dig-event" id="dig-event">${ev.label}</span>`);

  // 보물: 기본 1개 + 이벤트 추가 + 깊이에 따른 추가 공룡알 확률. force 타입 우선.
  const treasureIds = [];
  if (ev.force) treasureIds.push(ev.force);
  const pool = ["amber", "crystal", "egg", "gold"];
  const nT = 1 + ev.extra;
  while (treasureIds.length < nT) treasureIds.push(pool[Math.floor(Math.random() * pool.length)]);
  if (Math.random() < env.eggChance) treasureIds.push("egg");   // 깊을수록 알 확률↑

  // 묻을 아이템: 뼈 전부 + 가짜 + 보물 (깊을수록 돌이 많아짐)
  const extraRocks = Math.floor(digDepth / 15);
  const decoys = [...shuffle(["rock", "leaf", "shell"]).slice(0, 2), ...Array(extraRocks).fill("rock")].map((id) => ({ kind: "decoy", id }));
  const treasureItems = treasureIds.map((id) => ({ kind: "treasure", id }));
  const items = shuffle([...dino.bones.map((b) => ({ kind: "bone", bone: b })), ...decoys, ...treasureItems]);
  const cols = 4, rows = Math.ceil(items.length / cols);
  const cells = shuffle([...Array(cols * rows).keys()]).slice(0, items.length);
  const cellW = digW / cols, cellH = digH / rows;
  const size = Math.min(cellW, cellH) * 0.72;

  items.forEach((it, idx) => {
    const cell = cells[idx];
    const col = cell % cols, row = Math.floor(cell / cols);
    const cx = (col + 0.5) * cellW + (Math.random() - 0.5) * cellW * 0.3;
    const cy = (row + 0.5) * cellH + (Math.random() - 0.5) * cellH * 0.3;

    const el = document.createElement("div");
    el.className = "buried-item";
    el.style.left = cx + "px";
    el.style.top = cy + "px";
    el.style.width = size + "px";
    el.style.height = size + "px";
    el.innerHTML = it.kind === "bone" ? boneIconSVG(it.bone)
      : it.kind === "treasure" ? treasureIconSVG(it.id) : decoyIconSVG(it.id);
    buried.appendChild(el);

    digItems.push({ ...it, cx, cy, r: size * 0.42, el, revealed: false });
  });

  fillSand();

  // 붓질(포인터) 이벤트
  sandCanvas.addEventListener("pointerdown", onBrushDown);
  sandCanvas.addEventListener("pointermove", onBrushMove);
  sandCanvas.addEventListener("pointerup", onBrushUp);
  sandCanvas.addEventListener("pointercancel", onBrushUp);
}

function canvasPoint(e) {
  const rect = sandCanvas.getBoundingClientRect();
  return { x: (e.clientX - rect.left) * (digW / rect.width), y: (e.clientY - rect.top) * (digH / rect.height) };
}
function onBrushDown(e) {
  brushing = true;
  sandCanvas.setPointerCapture(e.pointerId);
  const p = canvasPoint(e);
  eraseAt(p.x, p.y); checkReveals(p.x, p.y);
  lastBrush = p;
  e.preventDefault();
}
function onBrushMove(e) {
  if (!brushing) return;
  const p = canvasPoint(e);
  // 이전 점 ~ 현재 점 사이를 이어서 지움(빠른 드래그도 끊김 없이)
  if (lastBrush) {
    const dx = p.x - lastBrush.x, dy = p.y - lastBrush.y;
    const steps = Math.max(1, Math.floor(Math.hypot(dx, dy) / (brushR * 0.5)));
    for (let i = 1; i <= steps; i++) eraseAt(lastBrush.x + dx * i / steps, lastBrush.y + dy * i / steps);
  } else eraseAt(p.x, p.y);
  checkReveals(p.x, p.y);
  // 먼지 파티클 (가끔)
  const fx = $("#dig-fx");
  if (fx && Math.random() < 0.5) dustBurst(fx, p.x, p.y, 2);
  if (Math.random() < 0.08) sfx("brush");
  lastBrush = p;
}
function onBrushUp() { brushing = false; lastBrush = null; }

// 모래를 원형으로 지움
function eraseAt(x, y) {
  sandCtx.globalCompositeOperation = "destination-out";
  sandCtx.beginPath();
  sandCtx.arc(x, y, brushR, 0, 7);
  sandCtx.fill();
}

// 브러시 근처의 뼈가 충분히 드러났는지 검사
function checkReveals(x, y) {
  digItems.forEach((it) => {
    if (it.revealed) return;
    if (Math.hypot(x - it.cx, y - it.cy) > it.r + brushR) return;
    if (clearedFraction(it) > 0.5) revealItem(it);
  });
}
// 아이템 영역에서 모래가 지워진 비율(0~1)
function clearedFraction(it) {
  const n = 4, half = it.r;
  let clear = 0, total = 0;
  for (let gx = 0; gx < n; gx++) for (let gy = 0; gy < n; gy++) {
    const sx = Math.round(it.cx - half + (gx + 0.5) / n * half * 2);
    const sy = Math.round(it.cy - half + (gy + 0.5) / n * half * 2);
    if (sx < 0 || sy < 0 || sx >= digW || sy >= digH) continue;
    total++;
    if (sandCtx.getImageData(sx, sy, 1, 1).data[3] < 40) clear++;
  }
  return total ? clear / total : 0;
}

function revealItem(it) {
  if (it.revealed) return;
  it.revealed = true;
  // 남은 모래를 말끔히 걷어내고 '톡' 튀어나오는 효과
  sandCtx.globalCompositeOperation = "destination-out";
  sandCtx.beginPath();
  sandCtx.arc(it.cx, it.cy, it.r * 1.5, 0, 7);
  sandCtx.fill();
  it.el.classList.add("revealed");
  const fx = $("#dig-fx");

  if (it.kind === "bone") {
    it.el.classList.add("is-bone");
    if (fx) sparkBurst(fx, it.cx, it.cy, "#f2c14e");
    sfx("find");
    foundBones.add(it.bone.id);
    $("#dig-count").textContent = String(foundBones.size);
    toast(`${it.bone.name} 발굴!`, { icon: boneIconSVG(it.bone) });
    if (foundBones.size === currentDino().bones.length) {
      $("#btn-to-restore").disabled = false;
      toast("모든 뼈 발굴 완료! 복원실로 이동하세요.", {});
    }
  } else if (it.kind === "treasure") {
    const t = TREASURES[it.id];
    if (fx) sparkBurst(fx, it.cx, it.cy, it.id === "crystal" ? "#8fbfc9" : "#f2c14e");
    if (it.id === "egg") { addEggs(1); sfx("egg"); }
    else { treasures[it.id] = (treasures[it.id] || 0) + 1; saveTreasures(); updateHUD(); sfx("find"); }
    if (t.rare) unlockAch("rare_hunter");
    toast(`${t.rare ? "Rare find · " : "Treasure · "}${t.name}`, { treasure: true, icon: treasureIconSVG(it.id) });
  } else {
    const msg = { rock: "Just a rock...", leaf: "Only a fossil leaf...", shell: "An old sea shell..." }[it.id];
    toast(msg, { muted: true });
  }
}

// 시연용: 모래를 전부 걷어냄
/* ============================================================
   6) 복원 퍼즐 (SVG 골격 위에서 드래그 앤 드롭 + 스냅)
   - 조각은 그림(원점 중심)을 home 위치에 놓으면 골격이 완성됨
   - 처음엔 트레이로 옮겨두고(offset), 드래그로 home(offset 0)에 맞춤
   ============================================================ */
const SNAP_RADIUS = 28;                  // 스냅 허용 반경(SVG 단위)
const BOARD_SCALE = 0.8;                 // 조립판 위 뼈대(가이드/조각) 크기 — 여백 확보용
const TRAY_SCALE = 0.42;                 // 아래 트레이에서 뼈를 작게 보여주는 비율
let placedCount = 0;
let totalPieces = 0;

// 화면 좌표(px) → SVG 좌표 변환
function clientToSvg(svg, clientX, clientY) {
  const pt = svg.createSVGPoint();
  pt.x = clientX; pt.y = clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}

// i번째 뼈가 트레이(화면 아래 가로줄)에서 놓일 위치(중심 좌표)
function traySlot(index, count) {
  const left = 34, right = 286;
  const gap = (right - left) / Math.max(1, count - 1);
  return { x: left + gap * index, y: 262 };
}

function buildRestore() {
  const dino = currentDino();
  const svg = $("#stage-svg");
  // 기존 조각/가이드 제거(구분선은 유지)
  svg.querySelectorAll(".ghost, .piece").forEach((n) => n.remove());
  placedCount = 0;
  totalPieces = dino.bones.length;
  $("#place-count").textContent = "0";
  $("#place-total").textContent = String(totalPieces);

  dino.bones.forEach((bone, i) => {
    // 흐린 뼈대 가이드(정답 위치) — 점선 외곽선 스타일
    // 바깥 g: 조립판 영역으로 클립(트레이로 넘어가지 않게) / 안쪽 g: 위치·크기
    const ghost = document.createElementNS(SVGNS, "g");
    ghost.setAttribute("class", "ghost");
    ghost.setAttribute("clip-path", "url(#board-clip)");
    ghost.innerHTML = `<g transform="translate(${bone.home.x} ${bone.home.y}) scale(${BOARD_SCALE})"><g class="ghost-art">${bone.draw}</g></g>`;
    svg.appendChild(ghost);

    // 드래그할 조각
    const piece = document.createElementNS(SVGNS, "g");
    piece.setAttribute("class", "piece");
    // 바깥 g = 위치/크기, 안쪽 g = 그림/애니메이션
    piece.innerHTML = `<g class="piece-art" ${BONE_ATTR}>${bone.draw}</g>`;
    svg.appendChild(piece);

    setupPiece(piece, ghost, bone, i);
  });
}

function setupPiece(piece, ghost, bone, index) {
  const svg = $("#stage-svg");
  const art = piece.querySelector(".piece-art");
  let placed = false;
  let dragging = false;
  let startSvg = null, startCx = 0, startCy = 0;

  // 조각의 현재 중심(cx,cy)과 크기(s). 그림이 원점 중심이라 scale이 중심을 유지.
  const slot = traySlot(index, totalPieces);
  let cx = slot.x, cy = slot.y, s = TRAY_SCALE;

  function apply() { piece.setAttribute("transform", `translate(${cx} ${cy}) scale(${s})`); }
  apply();

  function toTray() {
    const t = traySlot(index, totalPieces);
    cx = t.x; cy = t.y; s = TRAY_SCALE; apply();
  }

  function down(e) {
    if (placed) return;
    dragging = true;
    piece.classList.add("dragging");
    svg.appendChild(piece);               // 맨 위로 올리기
    piece.setPointerCapture(e.pointerId);
    s = BOARD_SCALE;                        // 집어 들면 조립판 크기로 (가이드와 동일)
    apply();
    startSvg = clientToSvg(svg, e.clientX, e.clientY);
    startCx = cx; startCy = cy;
    e.preventDefault();
  }
  function move(e) {
    if (!dragging) return;
    const p = clientToSvg(svg, e.clientX, e.clientY);
    cx = startCx + (p.x - startSvg.x);
    cy = startCy + (p.y - startSvg.y);
    apply();
  }
  function up() {
    if (!dragging) return;
    dragging = false;
    piece.classList.remove("dragging");

    // home(정답 위치)까지의 거리로 스냅 판정
    if (Math.hypot(cx - bone.home.x, cy - bone.home.y) < SNAP_RADIUS) {
      cx = bone.home.x; cy = bone.home.y; s = BOARD_SCALE; apply();
      placed = true;
      piece.classList.add("placed");
      art.classList.add("snap");
      sfx("snap");                          // "딱" 스냅 효과음
      ghost.classList.add("filled");        // 해당 뼈대 가이드 숨김
      // 스냅 플래시 (착!)
      const flash = document.createElementNS(SVGNS, "circle");
      flash.setAttribute("class", "snap-flash");
      flash.setAttribute("cx", bone.home.x); flash.setAttribute("cy", bone.home.y);
      flash.setAttribute("r", 22); flash.setAttribute("fill", "none");
      flash.setAttribute("stroke", "#c99a3a"); flash.setAttribute("stroke-width", "3");
      svg.appendChild(flash);
      setTimeout(() => flash.remove(), 500);
      placedCount++;
      $("#place-count").textContent = String(placedCount);
      toast(`${bone.name} 장착!`, {});
      if (placedCount === totalPieces) setTimeout(showComplete, 700);
    } else {
      // 틀린 위치 → 흔들고 트레이로 복귀
      art.classList.add("shake");
      setTimeout(() => art.classList.remove("shake"), 400);
      toTray();
    }
  }

  piece.addEventListener("pointerdown", down);
  piece.addEventListener("pointermove", move);
  piece.addEventListener("pointerup", up);
  piece.addEventListener("pointercancel", up);
}

/* ============================================================
   7) 완성 화면
   ============================================================ */
function showComplete() {
  const dino = currentDino();
  $("#dino-name").textContent = dino.name;
  $("#dino-era").textContent = dino.era;
  $("#dino-diet").textContent = dino.diet;
  $("#dino-desc").textContent = dino.desc;

  // 가챠 캡슐 발굴이면 가챠 컬렉션으로, 아니면 박물관 컬렉션으로
  let isNew;
  if (dino.isGacha) {
    isNew = !gachaOwned.has(dino.key);
    gachaOwned.add(dino.key); saveGacha();
    digQueue = digQueue.filter((k) => k !== dino.key); saveDigQueue();
    unlockAch("hatchling");
    if (dino.rarity === "legendary") unlockAch("legendary");
  } else {
    isNew = !collected.has(dino.key);
    collected.add(dino.key);
    saveCollected(collected);
    recordDexMeta(dino);
  }
  renderDex();
  updateHUD();
  // 미니게임 해금 안내 + PLAY 버튼 라벨
  const type = DINO_GAME[dino.key] || "runner";
  const reg = $("#dex-registered");
  reg.style.display = "block";
  reg.textContent = isNew ? `New mini-game unlocked — ${GAME_META[type].name}` : `Added to the museum · ${GAME_META[type].name}`;
  $("#btn-play-game").textContent = `▶ Play ${GAME_META[type].name}`;

  const reveal = $("#dino-reveal");
  reveal.classList.remove("play");
  // 축하 연출: 뒤쪽 빛줄기 + 떠오르는 별 + 살아나는 공룡
  const stars = Array.from({ length: 7 }, (_, i) =>
    `<span class="cstar" style="left:${18 + i * 11}%; animation-delay:${i * 0.16}s">${i % 2 ? "✦" : "★"}</span>`).join("");
  reveal.innerHTML = `<div class="celebrate"><div class="rays"></div>${stars}</div>` + dino.art();
  showScreen("screen-complete");
  sfx("clear");
  unlockAch("first_dino");
  if (collected.size === DINOS.length) unlockAch("museum_master");
  requestAnimationFrame(() => requestAnimationFrame(() => reveal.classList.add("play")));
}

/* ============================================================
   8) 버튼 연결
   ============================================================ */
// 캔버스 크기를 위해 반드시 화면을 먼저 보여준 뒤 buildDig() 호출
function startDig() {
  // 대기열에 가챠 캡슐이 있으면 그 공룡을 발굴 대상으로, 없으면 기본 로테이션
  digTarget = digQueue.length ? gachaToDino(gachaByKey(digQueue[0])) : null;
  showScreen("screen-dig"); buildDig(); unlockAch("first_dig");
}
$("#btn-start").addEventListener("click", startDig);
$("#btn-to-restore").addEventListener("click", () => { showScreen("screen-restore"); buildRestore(); });
$("#btn-restart").addEventListener("click", () => { dinoIndex = 0; startDig(); });
$("#btn-next").addEventListener("click", () => {
  // 가챠 캡슐 발굴이 아니었다면 다음 기본 공룡으로 이동
  if (!currentDino().isGacha) dinoIndex = (dinoIndex + 1) % DINOS.length;
  startDig();
  toast(`${currentDino().theme.site} 로 이동합니다!`, {});
});

// 공룡 도감 열기/닫기
$("#btn-open-dex").addEventListener("click", () => { renderDex(); showScreen("screen-dex"); });
$("#btn-view-dex").addEventListener("click", () => { renderDex(); showScreen("screen-dex"); });
$("#btn-dex-back").addEventListener("click", () => showScreen("screen-intro"));

/* ============================================================
   9) 미니게임 허브
   - 복원(전시)한 공룡을 클릭 → 상세 모달 → PLAY → 미니게임
   - 공룡 유형별 3종 아케이드 + 공통 Memory Fossil 카드게임
   - Best Score 는 localStorage 에 저장
   ============================================================ */

// 공룡 → 게임 유형 매핑
const DINO_GAME = {
  trex: "runner", raptor: "runner", allo: "runner", spino: "runner", carno: "runner", pachy: "runner",
  trice: "runner", styraco: "runner",
  stego: "defense", anky: "defense", kentro: "defense",
  brachio: "collect", diplo: "collect", apato: "collect", para: "collect",
};
const GAME_META = {
  runner:  { name: "Hunt Run", timed: false,
    goal: "떨어지는 먹이를 먹어 점수를 올리세요.",
    controls: "← → 또는 A / D · 마우스·터치 드래그로 좌우 이동",
    clear: "장애물(돌)에 부딪히면 종료 · 최고 점수에 도전!" },
  defense: { name: "Tail Defense", timed: 40,
    goal: "날아오는 운석을 꼬리로 쳐서 막으세요.",
    controls: "Space 또는 화면 클릭으로 꼬리치기",
    clear: "제한 시간 40초 동안 최대한 많이 막기" },
  collect: { name: "Leaf Collect", timed: 40,
    goal: "떠오르는 잎사귀를 클릭해 모으세요.",
    controls: "잎을 마우스·터치로 클릭",
    clear: "제한 시간 40초 동안 최대한 많이 모으기" },
  memory:  { name: "Memory Fossil", timed: false,
    goal: "뒤집어 같은 화석 카드를 짝맞추세요.",
    controls: "카드를 클릭해 뒤집기",
    clear: "8쌍 모두 맞추기 · 더 적은 횟수에 도전!" },
};

// ---- Best Score 저장 ----
function loadBest() { try { return JSON.parse(localStorage.getItem("ddl_best") || "{}"); } catch (e) { return {}; } }
let bestScores = loadBest();
function getBest(key) { return bestScores[key]; }
function setBest(key, val, low) {
  const cur = bestScores[key];
  if (cur == null || (low ? val < cur : val > cur)) { bestScores[key] = val; try { localStorage.setItem("ddl_best", JSON.stringify(bestScores)); } catch (e) {} return true; }
  return false;
}

// ---- 공용 캔버스 헬퍼 ----
const INKC = INK, PAPERC = PAPER;
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ============================================================
   9-a) 공룡 상세 모달
   ============================================================ */
let modalDino = null;
function openDinoModal(dino) {
  modalDino = dino;
  const type = DINO_GAME[dino.key] || "runner";
  const meta = GAME_META[type];
  $("#modal-art").innerHTML = dino.art();
  $("#modal-name").textContent = dino.name;
  $("#modal-meta").textContent = `${dino.era} · ${dino.diet}`;
  $("#modal-desc").textContent = dino.desc;
  $("#modal-game-name").textContent = "Mini-Game · " + meta.name;
  $("#modal-best").textContent = getBest("game_" + dino.key) != null ? getBest("game_" + dino.key) : "—";
  $("#modal-preview").textContent = meta.controls;
  $("#dino-modal").hidden = false;
}
function closeModal() { $("#dino-modal").hidden = true; modalDino = null; }

/* ============================================================
   9-b) 게임 오버레이 제어
   ============================================================ */
let G = null;   // 현재 게임 상태
function stopGame() {
  if (!G) return;
  if (G.raf) cancelAnimationFrame(G.raf);
  if (G.timer) clearInterval(G.timer);
  (G.cleanup || []).forEach((fn) => { try { fn(); } catch (e) {} });
  G = null;
}
let currentGame = null;   // { key, type, dino }

function openGame(type, key, dino, title) {
  currentGame = { type, key, dino };
  stopGame();
  const meta = GAME_META[type];
  $("#game-title").textContent = title;
  $("#game-score").textContent = "0";
  $("#game-best").textContent = getBest(key) != null ? getBest(key) : "—";
  $("#game-controls").textContent = meta.controls;
  $("#game-result").hidden = true;
  const timed = meta.timed;
  $("#game-time-wrap").style.display = timed ? "" : "none";
  $("#game-time").textContent = timed ? String(timed) : "–";
  $("#game-canvas").hidden = (type === "memory");
  $("#game-cards").hidden = (type !== "memory");
  // 먼저 시작 안내 화면 표시 (START 버튼으로 시작)
  $("#gi-title").textContent = title;
  $("#gi-goal").textContent = meta.goal;
  $("#gi-controls").textContent = meta.controls;
  $("#gi-clear").textContent = meta.clear;
  $("#game-intro").hidden = false;
  $("#game-overlay").hidden = false;
}
function beginCurrentGame() {
  if (!currentGame) return;
  $("#game-intro").hidden = true;
  $("#game-result").hidden = true;
  $("#game-score").textContent = "0";
  const timed = GAME_META[currentGame.type].timed;
  $("#game-time").textContent = timed ? String(timed) : (currentGame.type === "memory" ? "0" : "–");
  sfx("start");
  void $("#game-stage").offsetWidth;
  startGame(currentGame.type, currentGame.key, currentGame.dino);
}
function startGame(type, key, dino) {
  stopGame();
  if (type === "runner") runRunner(dino, key);
  else if (type === "defense") runDefense(dino, key);
  else if (type === "collect") runCollect(dino, key);
  else if (type === "memory") runMemory(key);
}
function closeGame() {
  stopGame();
  $("#game-overlay").hidden = true;
  currentGame = null;
  renderDex();   // best/badge 갱신 반영
}
function showResult(score, key, low, label) {
  const isNew = setBest(key, score, low);
  $("#game-score").textContent = String(score);
  $("#game-best").textContent = getBest(key);
  $("#result-title").textContent = "Complete";
  $("#result-score").innerHTML = `${label || "Score"} <b>${score}</b> · Best <b>${getBest(key)}</b>${isNew ? " · New Best!" : ""}`;
  $("#game-result").hidden = false;
  // 미니게임 클리어 보상: 공룡알 지급 (+ 신기록 보너스)
  awardGameEggs(isNew);
}

function gsetup() {
  const st = $("#game-stage");
  const c = $("#game-canvas");
  const w = st.clientWidth || 800, h = st.clientHeight || 450;
  c.width = w; c.height = h;
  return { c, ctx: c.getContext("2d"), w, h };
}
function clearBg(ctx, w, h) { ctx.fillStyle = PAPERC; ctx.fillRect(0, 0, w, h); }

/* ============================================================
   9-c) 러너 (먹이 사냥 · 장애물 피하기)  — 육식/각룡
   ============================================================ */
function runRunner(dino, key) {
  const { c, ctx, w, h } = gsetup();
  const pw = Math.max(42, w * 0.06);
  const player = { x: w / 2, y: h - pw * 0.7 };
  let items = [], t = 0, spawn = 30, score = 0, over = false, last = performance.now();
  const pointer = { x: null }, keys = {};
  const onMove = (e) => { const r = c.getBoundingClientRect(); const cx = e.touches ? e.touches[0].clientX : e.clientX; pointer.x = (cx - r.left) * (w / r.width); };
  const kd = (e) => { keys[e.key] = true; }, ku = (e) => { keys[e.key] = false; };
  c.addEventListener("pointermove", onMove); c.addEventListener("pointerdown", onMove);
  window.addEventListener("keydown", kd); window.addEventListener("keyup", ku);
  G = { cleanup: [() => { c.removeEventListener("pointermove", onMove); c.removeEventListener("pointerdown", onMove); window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); }] };

  function loop(now) {
    const dt = Math.min(2.4, (now - last) / 16.7); last = now; t += dt;
    // 이동
    if (pointer.x != null) player.x += (pointer.x - player.x) * Math.min(1, 0.25 * dt);
    if (keys["ArrowLeft"] || keys["a"]) player.x -= 6.5 * dt;
    if (keys["ArrowRight"] || keys["d"]) player.x += 6.5 * dt;
    player.x = Math.max(pw / 2, Math.min(w - pw / 2, player.x));
    // 스폰(점점 빨라짐)
    spawn -= dt;
    if (spawn <= 0) {
      spawn = Math.max(15, 40 - t * 0.05);
      const rock = Math.random() < 0.52;
      items.push({ x: 24 + Math.random() * (w - 48), y: -20, r: rock ? 17 : 13, rock, vy: 2.3 + t * 0.006 });
    }
    // 갱신 + 충돌
    const py = player.y - pw * 0.5;
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i]; it.y += it.vy * dt;
      if (it.y > py - 6 && it.y < player.y + pw * 0.5 && Math.abs(it.x - player.x) < pw * 0.5 + it.r * 0.6) {
        if (it.rock) { over = true; } else { score++; items.splice(i, 1); $("#game-score").textContent = score; sparkAt(it.x, it.y); continue; }
      }
      if (it.y > h + 30) items.splice(i, 1);
    }
    // 그리기
    clearBg(ctx, w, h);
    ctx.strokeStyle = INKC; ctx.lineWidth = 3;
    items.forEach((it) => {
      if (it.rock) { ctx.fillStyle = INKC; ctx.beginPath(); for (let a = 0; a < 7; a++) { const ang = a / 7 * Math.PI * 2; const rr = it.r * (a % 2 ? 0.8 : 1.05); ctx[a ? "lineTo" : "moveTo"](it.x + Math.cos(ang) * rr, it.y + Math.sin(ang) * rr); } ctx.closePath(); ctx.fill(); }
      else { ctx.fillStyle = PAPERC; ctx.beginPath(); ctx.arc(it.x, it.y, it.r, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = INKC; ctx.beginPath(); ctx.arc(it.x, it.y, it.r * 0.4, 0, 7); ctx.fill(); }
    });
    drawMiniDino(ctx, player.x, player.y, pw);
    if (over) { endArcade(score, key, "Score"); return; }
    G.raf = requestAnimationFrame(loop);
  }
  G.raf = requestAnimationFrame(loop);
}

// 작은 공룡(플레이어)
function drawMiniDino(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = PAPERC; ctx.strokeStyle = INKC; ctx.lineWidth = 3;
  roundRect(ctx, -s / 2, -s * 0.9, s, s * 0.9, s * 0.28); ctx.fill(); ctx.stroke();
  // 머리 돌기
  roundRect(ctx, s * 0.08, -s * 1.15, s * 0.4, s * 0.4, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = INKC; ctx.beginPath(); ctx.arc(s * 0.3, -s * 0.98, 2.6, 0, 7); ctx.fill();
  ctx.restore();
}
function sparkAt(x, y) { const fx = $("#game-stage"); /* 캔버스 좌표=표시 좌표라 DOM 파티클 위치 근사 */ }

function endArcade(score, key, label) { stopGame(); showResult(score, key, false, label); }

/* ============================================================
   9-d) 꼬리 방어 (날아오는 운석 막기) — 검룡/갑옷
   ============================================================ */
function runDefense(dino, key) {
  const { c, ctx, w, h } = gsetup();
  const dinoX = w * 0.2, dinoY = h * 0.5;
  const zone = { x: dinoX + 40, w: 70 };  // 꼬리치기 유효 구역
  let meteors = [], t = 0, spawn = 40, score = 0, timeLeft = GAME_META.defense.timed, swing = 0, last = performance.now();
  const doSwing = () => { swing = 12; for (let i = meteors.length - 1; i >= 0; i--) { const m = meteors[i]; if (m.x > zone.x - 10 && m.x < zone.x + zone.w) { meteors.splice(i, 1); score++; $("#game-score").textContent = score; } } };
  const onDown = (e) => { e.preventDefault(); doSwing(); };
  const kd = (e) => { if (e.code === "Space" || e.key === " ") { e.preventDefault(); doSwing(); } };
  c.addEventListener("pointerdown", onDown); window.addEventListener("keydown", kd);
  const timer = setInterval(() => { timeLeft--; $("#game-time").textContent = String(timeLeft); if (timeLeft <= 0) endArcade(score, key, "Blocked"); }, 1000);
  G = { timer, cleanup: [() => { c.removeEventListener("pointerdown", onDown); window.removeEventListener("keydown", kd); }] };

  function loop(now) {
    const dt = Math.min(2.4, (now - last) / 16.7); last = now; t += dt; if (swing > 0) swing -= dt;
    spawn -= dt; if (spawn <= 0) { spawn = Math.max(22, 46 - t * 0.05); meteors.push({ x: w + 20, y: dinoY + (Math.random() - 0.5) * h * 0.5, r: 12 + Math.random() * 6, v: 2.2 + t * 0.005 }); }
    for (let i = meteors.length - 1; i >= 0; i--) { const m = meteors[i]; m.x -= m.v * dt; if (m.x < -30) meteors.splice(i, 1); }
    clearBg(ctx, w, h);
    // 유효 구역 표시
    ctx.strokeStyle = "rgba(23,22,15,0.25)"; ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.strokeRect(zone.x, 20, zone.w, h - 40); ctx.setLineDash([]);
    // 운석
    ctx.fillStyle = INKC; meteors.forEach((m) => { ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 7); ctx.fill(); });
    // 공룡 + 꼬리
    drawDefender(ctx, dinoX, dinoY, Math.max(40, w * 0.07), swing > 0);
    if (timeLeft > 0) G.raf = requestAnimationFrame(loop);
  }
  G.raf = requestAnimationFrame(loop);
}
function drawDefender(ctx, x, y, s, swinging) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = PAPERC; ctx.strokeStyle = INKC; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.7, s * 0.55, 0, 0, 7); ctx.fill(); ctx.stroke();
  // 등 골판
  ctx.beginPath(); for (let i = -2; i <= 2; i++) { ctx.moveTo(i * s * 0.22, -s * 0.5); ctx.lineTo(i * s * 0.22 - 5, -s * 0.85); ctx.lineTo(i * s * 0.22 + 5, -s * 0.85); } ctx.stroke();
  // 꼬리
  ctx.save(); ctx.rotate(swinging ? -0.5 : 0.15); ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(s * 0.5, 0); ctx.lineTo(s * 1.5, swinging ? -s * 0.4 : s * 0.2); ctx.stroke(); ctx.restore();
  ctx.fillStyle = INKC; ctx.beginPath(); ctx.arc(-s * 0.5, -s * 0.1, 2.6, 0, 7); ctx.fill();
  ctx.restore();
}

/* ============================================================
   9-e) 잎사귀 수집 (제한 시간 클릭) — 용각류/조각류
   ============================================================ */
function runCollect(dino, key) {
  const { c, ctx, w, h } = gsetup();
  let leaves = [], t = 0, spawn = 0, score = 0, timeLeft = GAME_META.collect.timed, last = performance.now();
  const onDown = (e) => { const r = c.getBoundingClientRect(); const px = ((e.touches ? e.touches[0].clientX : e.clientX) - r.left) * (w / r.width); const py = ((e.touches ? e.touches[0].clientY : e.clientY) - r.top) * (h / r.height); for (let i = leaves.length - 1; i >= 0; i--) { const l = leaves[i]; if (Math.hypot(px - l.x, py - l.y) < l.r + 6) { leaves.splice(i, 1); score++; $("#game-score").textContent = score; break; } } };
  c.addEventListener("pointerdown", onDown);
  const timer = setInterval(() => { timeLeft--; $("#game-time").textContent = String(timeLeft); if (timeLeft <= 0) endArcade(score, key, "Leaves"); }, 1000);
  G = { timer, cleanup: [() => c.removeEventListener("pointerdown", onDown)] };

  function loop(now) {
    const dt = Math.min(2.4, (now - last) / 16.7); last = now; t += dt;
    spawn -= dt; if (spawn <= 0) { spawn = Math.max(14, 34 - t * 0.03); leaves.push({ x: 30 + Math.random() * (w - 60), y: h + 20, r: 15, vy: 1.1 + Math.random() * 1.1, sway: Math.random() * 6, ph: Math.random() * 7 }); }
    for (let i = leaves.length - 1; i >= 0; i--) { const l = leaves[i]; l.y -= l.vy * dt; l.x += Math.sin((t + l.ph) * 0.05) * l.sway * 0.1 * dt; if (l.y < -30) leaves.splice(i, 1); }
    clearBg(ctx, w, h);
    ctx.strokeStyle = INKC; ctx.fillStyle = PAPERC; ctx.lineWidth = 3;
    leaves.forEach((l) => { ctx.save(); ctx.translate(l.x, l.y); ctx.beginPath(); ctx.moveTo(0, -l.r); ctx.quadraticCurveTo(l.r, 0, 0, l.r); ctx.quadraticCurveTo(-l.r, 0, 0, -l.r); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -l.r * 0.8); ctx.lineTo(0, l.r * 0.8); ctx.stroke(); ctx.restore(); });
    if (timeLeft > 0) G.raf = requestAnimationFrame(loop);
  }
  G.raf = requestAnimationFrame(loop);
}

/* ============================================================
   9-f) Memory Fossil (카드 짝맞추기) — 공통
   ============================================================ */
function runMemory(key) {
  const wrap = $("#game-cards");
  // 8종 뼈 아이콘으로 8쌍
  const faces = [
    theropodSkull(), ceratopsSkull({}), smallSkull({}), ribCage(),
    tailBones(16), longBone(1.2, 90), backBone(14), neckBones(),
  ];
  const deck = shuffle(faces.concat(faces).map((d, i) => ({ d, id: i % 8 })));
  let first = null, lock = false, matched = 0, moves = 0, started = false, t0 = 0, tick = null;
  wrap.innerHTML = deck.map((card, i) =>
    `<div class="mcard" data-i="${i}" data-id="${card.id}">
       <div class="mcard-inner">
         <div class="mcard-face mcard-back">?</div>
         <div class="mcard-face mcard-front"><svg viewBox="-74 -72 148 144" xmlns="${SVGNS}"><g fill="none" stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${card.d}</g></svg></div>
       </div>
     </div>`).join("");
  const cards = [...wrap.querySelectorAll(".mcard")];
  function onClick(e) {
    const el = e.target.closest(".mcard"); if (!el || lock || el.classList.contains("flipped") || el.classList.contains("matched")) return;
    if (!started) { started = true; t0 = performance.now(); tick = setInterval(() => { $("#game-time").textContent = ((performance.now() - t0) / 1000).toFixed(0); }, 200); $("#game-time-wrap").style.display = ""; }
    el.classList.add("flipped");
    if (!first) { first = el; return; }
    moves++; $("#game-score").textContent = moves;
    if (first.dataset.id === el.dataset.id) {
      first.classList.add("matched"); el.classList.add("matched"); first = null; matched++;
      if (matched === 8) { clearInterval(tick); const secs = Math.round((performance.now() - t0) / 1000); setTimeout(() => showResult(moves, key, true, "Moves"), 500); }
    } else { lock = true; const a = first, b = el; setTimeout(() => { a.classList.remove("flipped"); b.classList.remove("flipped"); first = null; lock = false; }, 700); }
  }
  wrap.addEventListener("click", onClick);
  $("#game-score").textContent = "0"; $("#game-time").textContent = "0"; $("#game-time-wrap").style.display = "";
  G = { timer: null, cleanup: [() => { wrap.removeEventListener("click", onClick); if (tick) clearInterval(tick); wrap.innerHTML = ""; }] };
}

/* ============================================================
   9-g) 버튼 연결
   ============================================================ */
$("#btn-memory").addEventListener("click", () => openGame("memory", "memory", null, "Memory Fossil"));
// 완성 직후 바로 그 공룡의 미니게임 플레이 (발굴→복원→미니게임 루프)
$("#btn-play-game").addEventListener("click", () => {
  const d = currentDino();
  const type = DINO_GAME[d.key] || "runner";
  openGame(type, "game_" + d.key, d, `${d.short} · ${GAME_META[type].name}`);
});
$("#modal-close").addEventListener("click", closeModal);
$("#dino-modal").addEventListener("click", (e) => { if (e.target.id === "dino-modal") closeModal(); });
$("#modal-play").addEventListener("click", () => {
  if (!modalDino) return;
  const type = DINO_GAME[modalDino.key] || "runner";
  const d = modalDino; closeModal();
  openGame(type, "game_" + d.key, d, `${d.short} · ${GAME_META[type].name}`);
});
$("#game-close").addEventListener("click", closeGame);
$("#game-back").addEventListener("click", closeGame);
$("#game-again").addEventListener("click", () => { $("#result-reward").textContent = ""; beginCurrentGame(); });

/* ============================================================
   10) 오디오 (WebAudio 합성 · 외부 파일 없음)
   ============================================================ */
const AUDIO = {
  ctx: null, master: null, bgm: true, sfxOn: true, bgmTimer: null,
  boot() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
    } catch (e) {}
  },
  ensure() { this.boot(); if (this.ctx && this.ctx.state === "suspended") this.ctx.resume(); },
  load() { try { this.bgm = localStorage.getItem("ddl_bgm") !== "off"; this.sfxOn = localStorage.getItem("ddl_sfx") !== "off"; } catch (e) {} },
  tone(freq, dur, o = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + (o.when || 0);
    const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = o.type || "sine";
    osc.frequency.setValueAtTime(freq, t);
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, t + dur);
    const v = o.vol == null ? 0.18 : o.vol;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.03);
  },
  noise(dur, vol = 0.12, freq = 1400) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    n.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    n.connect(f); f.connect(g); g.connect(this.master);
    n.start(t); n.stop(t + dur);
  },
  play(name) {
    if (!this.sfxOn || !this.ctx) return;
    switch (name) {
      case "click": this.tone(520, 0.07, { type: "triangle", vol: 0.1 }); break;
      case "brush": this.noise(0.08, 0.06, 1600); break;
      case "find": this.tone(660, 0.1, { vol: 0.14 }); this.tone(990, 0.14, { vol: 0.12, when: 0.08 }); break;
      case "egg": this.tone(740, 0.12, { vol: 0.15 }); this.tone(1110, 0.22, { vol: 0.11, when: 0.09 }); break;
      case "snap": this.tone(320, 0.05, { type: "square", vol: 0.09 }); this.tone(640, 0.06, { type: "triangle", vol: 0.1, when: 0.02 }); break;
      case "start": this.tone(440, 0.14, { vol: 0.13, slideTo: 880 }); break;
      case "clear": [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.16, { vol: 0.13, when: i * 0.09 })); break;
      case "achieve": this.tone(880, 0.14, { vol: 0.15 }); this.tone(1320, 0.24, { vol: 0.12, when: 0.1 }); break;
      case "hatch": [392, 523, 659, 880, 1046].forEach((f, i) => this.tone(f, 0.18, { type: "triangle", vol: 0.13, when: i * 0.1 })); break;
    }
  },
  startBgm() {
    if (!this.bgm || !this.ctx || this.bgmTimer) return;
    const scale = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3];
    const step = () => {
      if (!this.bgm) { this.stopBgm(); return; }
      const f = scale[Math.floor(Math.random() * scale.length)];
      this.tone(f, 1.7, { type: "sine", vol: 0.045 });
      if (Math.random() < 0.5) this.tone(f / 2, 2.0, { type: "sine", vol: 0.03 });
    };
    step(); this.bgmTimer = setInterval(step, 950);
  },
  stopBgm() { if (this.bgmTimer) { clearInterval(this.bgmTimer); this.bgmTimer = null; } },
  toggleBgm() { this.bgm = !this.bgm; try { localStorage.setItem("ddl_bgm", this.bgm ? "on" : "off"); } catch (e) {} if (this.bgm) { this.ensure(); this.startBgm(); } else this.stopBgm(); updateAudioUI(); },
  toggleSfx() { this.sfxOn = !this.sfxOn; try { localStorage.setItem("ddl_sfx", this.sfxOn ? "on" : "off"); } catch (e) {} updateAudioUI(); if (this.sfxOn) { this.ensure(); this.play("click"); } },
};
function sfx(n) { AUDIO.play(n); }
function updateAudioUI() {
  const b = $("#btn-bgm"), s = $("#btn-sfx");
  if (b) b.classList.toggle("off", !AUDIO.bgm);
  if (s) s.classList.toggle("off", !AUDIO.sfxOn);
}

/* ============================================================
   11) 공룡알 재화 · Egg Lab 부화 · Nursery
   ============================================================ */
function eggCount() { return treasures.egg || 0; }
function addEggs(n) { treasures.egg = (treasures.egg || 0) + n; saveTreasures(); eggsLifetime += Math.max(0, n); try { localStorage.setItem("ddl_egglife", String(eggsLifetime)); } catch (e) {} updateHUD(); if (eggsLifetime >= 5) unlockAch("egg_collector"); }
let eggsLifetime = (() => { try { return parseInt(localStorage.getItem("ddl_egglife") || "0", 10) || 0; } catch (e) { return 0; } })();

const HATCH_COST = 3;
const SPECIALS = [
  { key: "sp_golden", name: "Golden Rex", art: DINOS[0].art, special: true },
  { key: "sp_crystal", name: "Crystal Trike", art: DINOS[1].art, special: true },
  { key: "sp_ancient", name: "Ancient Titan", art: DINOS[4].art, special: true },
];
function loadNursery() { try { return new Set(JSON.parse(localStorage.getItem("ddl_nursery") || "[]")); } catch (e) { return new Set(); } }
let nursery = loadNursery();
function saveNursery() { try { localStorage.setItem("ddl_nursery", JSON.stringify([...nursery])); } catch (e) {} }
function loadGacha() { try { return new Set(JSON.parse(localStorage.getItem("ddl_gacha") || "[]")); } catch (e) { return new Set(); } }
let gachaOwned = loadGacha();
function saveGacha() { try { localStorage.setItem("ddl_gacha", JSON.stringify([...gachaOwned])); } catch (e) {} }

function babyByKey(key) {
  const sp = SPECIALS.find((s) => s.key === key);
  if (sp) return sp;
  return DINOS.find((d) => d.key === key);
}
function hatchEgg() {
  const msg = $("#hatch-msg");
  if (eggCount() < HATCH_COST) { if (msg) msg.textContent = `공룡알이 부족해요 — ${HATCH_COST}개 필요 (${eggCount()}/${HATCH_COST})`; sfx("click"); return; }
  treasures.egg -= HATCH_COST; saveTreasures(); updateHUD();
  // 90% 일반 종, 10% 스페셜
  let picked;
  if (Math.random() < 0.1) picked = SPECIALS[Math.floor(Math.random() * SPECIALS.length)].key;
  else picked = DINOS[Math.floor(Math.random() * DINOS.length)].key;
  const dup = nursery.has(picked);
  const baby = babyByKey(picked);
  const ev = $("#egg-visual");
  if (ev) { ev.classList.remove("hatching"); void ev.offsetWidth; ev.classList.add("hatching"); }
  sfx("hatch");
  setTimeout(() => {
    if (dup) { treasures.egg += 1; saveTreasures(); if (msg) msg.textContent = `이미 있는 ${baby.name} — 공룡알 1개 돌려받았어요!`; }
    else { nursery.add(picked); saveNursery(); if (msg) msg.textContent = `🐣 ${baby.name}${baby.special ? " (SPECIAL!)" : ""} 부화 성공!`; unlockAch("hatchling"); if (baby.special) unlockAch("legendary"); }
    updateHUD(); renderLab();
  }, 900);
}

/* ============================================================
   12) 업적
   ============================================================ */
const ACHS = [
  { id: "first_dig", ico: "🏅", name: "First Excavation", desc: "첫 발굴 시작" },
  { id: "first_dino", ico: "🦴", name: "First Dinosaur", desc: "첫 공룡 복원" },
  { id: "rare_hunter", ico: "💎", name: "Rare Fossil Hunter", desc: "희귀 화석 발견" },
  { id: "egg_collector", ico: "🥚", name: "Egg Collector", desc: "공룡알 5개 수집" },
  { id: "hatchling", ico: "🐣", name: "Hatchling", desc: "첫 부화" },
  { id: "gamer", ico: "🎮", name: "Game On", desc: "미니게임 첫 클리어" },
  { id: "legendary", ico: "⭐", name: "Legendary", desc: "스페셜 공룡 부화" },
  { id: "museum_master", ico: "🏛️", name: "Museum Master", desc: "모든 공룡 전시" },
];
function loadAch() { try { return new Set(JSON.parse(localStorage.getItem("ddl_ach") || "[]")); } catch (e) { return new Set(); } }
let achieved = loadAch();
function unlockAch(id) {
  if (achieved.has(id)) return;
  const a = ACHS.find((x) => x.id === id); if (!a) return;
  achieved.add(id); try { localStorage.setItem("ddl_ach", JSON.stringify([...achieved])); } catch (e) {}
  sfx("achieve");
  const pop = $("#ach-popup");
  $("#ach-pop-medal").textContent = a.ico; $("#ach-pop-name").textContent = a.name;
  pop.hidden = false; pop.classList.remove("show"); void pop.offsetWidth; pop.classList.add("show");
  setTimeout(() => { pop.hidden = true; }, 3200);
  if ($("#screen-lab").classList.contains("is-active")) renderLab();
}

/* ============================================================
   13) 발굴 날씨 · 지층(깊이)
   ============================================================ */
const WEATHERS = [
  { id: "sunny", name: "Sunny", ico: "☀️", cls: "wx-sunny" },
  { id: "rain", name: "Rain", ico: "🌧", cls: "wx-rain" },
  { id: "sandstorm", name: "Sandstorm", ico: "🌪", cls: "wx-sandstorm" },
  { id: "night", name: "Night Dig", ico: "🌙", cls: "wx-night" },
];
let currentWeather = WEATHERS[0];
let digDepth = (() => { try { return parseInt(localStorage.getItem("ddl_depth") || "0", 10) || 0; } catch (e) { return 0; } })();
const DEPTH_STEPS = [0, 5, 10, 20, 30, 40];
function nextDepth() {
  const i = DEPTH_STEPS.indexOf(digDepth);
  digDepth = i < 0 ? 5 : DEPTH_STEPS[Math.min(DEPTH_STEPS.length - 1, i + 1)];
  try { localStorage.setItem("ddl_depth", String(digDepth)); } catch (e) {}
}
// buildDig 에서 호출: 날씨 랜덤 + 깊이 증가 + 화면 적용, 확률 보정치 반환
function applyWeatherDepth() {
  currentWeather = WEATHERS[Math.floor(Math.random() * WEATHERS.length)];
  nextDepth();
  const pit = $("#dig-pit");
  if (pit) {
    pit.classList.remove("wx-sunny", "wx-rain", "wx-sandstorm", "wx-night");
    pit.classList.add(currentWeather.cls);
    pit.insertAdjacentHTML("afterbegin", '<div class="weather-fx"></div>');
  }
  return { eggChance: 0.18 + digDepth * 0.012, rareChance: 0.1 + digDepth * 0.01, depthDark: Math.min(46, digDepth * 1.2) };
}

/* ============================================================
   14) 연구소(Research Lab) 렌더
   ============================================================ */
function renderLab() {
  // Egg Capsule (GACHA)
  const ec = eggCount();
  $("#lab-egg-count").textContent = String(ec);
  $("#lab-egg-cost").textContent = String(GACHA_COST);
  $("#egg-visual").innerHTML = treasureIconSVG("egg");
  $("#egg-bar-fill").style.width = Math.min(100, (ec / GACHA_COST) * 100) + "%";
  $("#btn-hatch").disabled = ec < GACHA_COST;
  // 발굴 대기 중인 캡슐 안내
  const hint = $("#hatch-msg");
  if (hint) hint.textContent = digQueue.length
    ? `화석 캡슐 ${digQueue.length}개 발굴 대기 중 — START EXCAVATION 으로 파내세요.`
    : "공룡알을 모아 캡슐을 뽑고, 발굴로 희귀 공룡을 되살리세요.";

  // GACHA Collection: 보유 / 발굴 대기 / 잠금 3단계 + 희귀도 프레임
  const grid = $("#nursery-grid");
  grid.innerHTML = GACHA_DINOS.map((b) => {
    if (gachaOwned.has(b.key)) return `<div class="nursery-item rar-${b.rarity}" title="${b.name} · ${RARITY[b.rarity].name}">${b.art()}<span class="ni-name">${b.name}</span></div>`;
    if (digQueue.includes(b.key)) return `<div class="nursery-item queued rar-${b.rarity}" title="${b.name} · 발굴 대기">${b.art()}<span class="ni-name">발굴 대기</span></div>`;
    return `<div class="nursery-item empty rar-${b.rarity}" title="${RARITY[b.rarity].name} · 미획득">?<span class="ni-name">???</span></div>`;
  }).join("");
  const pend = digQueue.length ? ` · 대기 ${digQueue.length}` : "";
  $("#nursery-count").textContent = `${gachaOwned.size} / ${GACHA_DINOS.length}${pend}`;

  // Achievements
  $("#ach-grid").innerHTML = ACHS.map((a) => {
    const got = achieved.has(a.id);
    return `<div class="ach-item${got ? "" : " locked"}"><span class="ach-ico">${a.ico}</span><span><span class="ach-name">${a.name}</span><br><span class="ach-desc">${a.desc}</span></span></div>`;
  }).join("");
  $("#ach-count").textContent = `${achieved.size} / ${ACHS.length}`;

  // 통계
  $("#lab-stats").innerHTML =
    `<span>Restored <b>${collected.size}/${DINOS.length}</b></span>` +
    `<span>Eggs <b>${ec}</b></span>` +
    `<span>Gacha <b>${gachaOwned.size}/${GACHA_DINOS.length}</b></span>` +
    `<span>Depth <b>${digDepth}m</b></span>` +
    `<span>Rare finds <b>${treasures.gold || 0}</b></span>`;
}

/* ============================================================
   15) 미니게임 보상(공룡알) · 결과 표시 보강
   ============================================================ */
function awardGameEggs(isNewBest) {
  const gain = 1 + (isNewBest ? 1 : 0);
  addEggs(gain);
  unlockAch("gamer");
  const rw = $("#result-reward");
  if (rw) rw.textContent = `획득: 공룡알 x${gain}${isNewBest ? " (New Best 보너스!)" : ""}`;
  sfx("clear");
}

/* ============================================================
   16) 버튼/입력 연결 (오디오·홈·연구소·안내화면)
   ============================================================ */
// 첫 사용자 제스처에 오디오 초기화 + BGM 시작
function bootAudioOnce() {
  AUDIO.ensure();
  if (AUDIO.bgm) AUDIO.startBgm();
  window.removeEventListener("pointerdown", bootAudioOnce);
  window.removeEventListener("keydown", bootAudioOnce);
}
window.addEventListener("pointerdown", bootAudioOnce);
window.addEventListener("keydown", bootAudioOnce);
// 모든 버튼 클릭에 가벼운 클릭음
document.addEventListener("click", (e) => { if (e.target.closest(".btn, .hud-btn, .dex-card.got, .mcard, .modal-close, .game-close")) sfx("click"); });

AUDIO.load(); updateAudioUI();
$("#btn-bgm").addEventListener("click", () => AUDIO.toggleBgm());
$("#btn-sfx").addEventListener("click", () => AUDIO.toggleSfx());
function goHome() { closeGame(); closeModal(); $("#dino-modal").hidden = true; showScreen("screen-intro"); }
$("#btn-home").addEventListener("click", goHome);
$("#game-home").addEventListener("click", goHome);
$("#btn-lab-open").addEventListener("click", () => { renderLab(); showScreen("screen-lab"); });
$("#btn-lab-back").addEventListener("click", () => showScreen("screen-intro"));
$("#btn-hatch").addEventListener("click", openGacha);
$("#gi-start").addEventListener("click", beginCurrentGame);


function openGacha() {
  AUDIO.ensure();
  $("#gacha-have").textContent = eggCount();
  $("#gacha-cost").textContent = GACHA_COST;
  $("#gacha-reveal").hidden = true;
  const m = $("#gacha-machine"); m.style.display = ""; m.classList.remove("rolling");
  $("#gacha-stage").className = "gacha-stage";
  $("#gacha-msg").textContent = eggCount() >= GACHA_COST ? "캡슐을 뽑아 새로운 공룡을 만나보세요!" : `공룡알이 부족해요 — ${GACHA_COST}개 필요`;
  $("#gacha-overlay").hidden = false;
}
function closeGacha() { $("#gacha-overlay").hidden = true; }
let gachaRolling = false;
function gachaDraw() {
  if (gachaRolling) return;
  if (eggCount() < GACHA_COST) { $("#gacha-msg").textContent = `공룡알이 부족해요 (${eggCount()}/${GACHA_COST})`; sfx("click"); return; }
  gachaRolling = true;
  treasures.egg -= GACHA_COST; saveTreasures(); updateHUD();
  $("#gacha-have").textContent = eggCount();
  const rar = pickRarity();
  const pool = GACHA_DINOS.filter((d) => d.rarity === rar);
  const pick = pool[Math.floor(Math.random() * pool.length)];
  // 이미 보유했거나 발굴 대기 중이면 중복 처리
  const dup = gachaOwned.has(pick.key) || digQueue.includes(pick.key);
  // 캡슐 롤링 연출
  $("#gacha-reveal").hidden = true;
  const m = $("#gacha-machine"); m.style.display = ""; m.classList.remove("rolling"); void m.offsetWidth; m.classList.add("rolling");
  $("#gacha-stage").className = "gacha-stage"; $("#gacha-msg").textContent = "두구두구...";
  sfx("start");
  setTimeout(() => {
    m.style.display = "none";
    const rv = $("#gacha-reveal"); rv.hidden = false;
    $("#gr-art").innerHTML = pick.art();
    $("#gr-rarity").textContent = RARITY[rar].name; $("#gr-rarity").className = "gr-rarity rarity-" + rar;
    $("#gr-name").textContent = pick.name;
    $("#gr-note").textContent = dup ? "중복 · 공룡알 2개 반환" : "화석 캡슐 획득 · 발굴로 되살리세요!";
    $("#gacha-stage").className = "gacha-stage st-" + rar;
    rv.className = "gacha-reveal rev-" + rar;
    sfx(rar === "legendary" || rar === "epic" ? "achieve" : "egg");
    if (!dup) {
      // 즉시 획득이 아니라 발굴 대기열에 추가 → 발굴 화면에서 파내면 컬렉션에 등록
      digQueue.push(pick.key); saveDigQueue();
    } else {
      treasures.egg += 2; saveTreasures(); updateHUD(); $("#gacha-have").textContent = eggCount();
    }
    $("#gacha-msg").textContent = dup
      ? "이미 보유했거나 발굴 대기 중인 공룡이에요."
      : `${RARITY[rar].name} 화석 캡슐! START EXCAVATION 으로 발굴하세요.`;
    updateHUD();
    renderLab();
    gachaRolling = false;
  }, 1300);
}

// 버튼 연결
$("#btn-gacha").addEventListener("click", () => { $("#btn-gacha").classList.add("shake"); setTimeout(() => $("#btn-gacha").classList.remove("shake"), 500); openGacha(); });
$("#gacha-close").addEventListener("click", closeGacha);
$("#gacha-overlay").addEventListener("click", (e) => { if (e.target.id === "gacha-overlay") closeGacha(); });
$("#btn-draw").addEventListener("click", gachaDraw);
$("#btn-gacha-collection").addEventListener("click", () => { closeGacha(); renderLab(); showScreen("screen-lab"); });
$("#home-brand").addEventListener("click", goHome);

// 첫 로딩 시 인트로 도감 배지 갱신 (모든 const 정의 이후 실행)
renderDex();
