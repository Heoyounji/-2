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

/* 뼈 그림 공통 스타일 — 첨부 레퍼런스처럼 탄(tan)색 + 진한 외곽선 */
const BONE_ATTR = 'fill="#d8c3a0" stroke="#6b5236" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round"';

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
   2-c) 완성 공룡 일러스트 생성기 — 박물관 굿즈풍 플랫 벡터
   베이지/브라운 팔레트, 실루엣 특징 + 몸 안에 비치는 뼈(museum specimen)
   c = { line, body, belly, eye, spot, bone, plate }
   ============================================================ */
function theropodArt(c, o = {}) {
  const E = c.eye || "#caa24a", BN = c.bone || "rgba(74,52,32,0.45)";
  const head = o.dome
    ? `<path d="M152,84 Q110,82 98,54 Q90,26 132,22 Q174,20 178,54 Q180,80 152,84 Z"/><path d="M98,58 Q90,72 106,84 L152,80 Q168,72 166,56 Z"/>`
    : `<path d="M152,82 Q110,78 98,52 Q90,34 116,31 L174,31 Q190,33 190,58 Q190,82 152,82 Z"/><path d="M98,56 Q90,72 108,84 L154,80 Q172,68 170,54 Z"/><path fill="#f3ead2" stroke-width="2.2" d="M108,52 l4,10 l4,-10 M122,52 l4,10 l4,-10 M136,52 l4,10 l4,-10 M150,52 l3,8 l4,-8"/>`;
  return dinoSVG(`
    ${o.sail ? `<path d="M148,80 Q126,6 158,0 Q192,6 178,88 Z" fill="${c.body}" stroke="${c.line}" stroke-width="5" stroke-linejoin="round"/>
      <g fill="none" stroke="${BN}" stroke-width="2.2"><path d="M140,82 L152,12 M158,78 L165,6 M172,80 L175,16"/></g>` : ""}
    <g stroke="${c.line}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="${c.body}">
      <path d="M224,120 Q282,124 304,150 Q286,152 252,150 Q234,150 224,140 Z"/>
      <path d="M118,152 Q92,86 156,72 Q228,58 246,122 Q254,168 206,180 L138,180 Q118,174 118,152 Z"/>
      <path d="M150,152 Q137,152 137,168 L136,192 Q136,200 148,200 Q160,200 160,192 L159,168 Q159,152 150,152 Z"/><ellipse cx="150" cy="201" rx="15" ry="6"/>
      <path d="M200,152 Q187,152 187,168 L186,194 Q186,202 198,202 Q210,202 210,194 L209,168 Q209,152 200,152 Z"/><ellipse cx="200" cy="203" rx="15" ry="6"/>
      ${head}
      <path d="M152,120 Q136,122 133,135 Q143,131 153,134 Z"/>
      ${o.horns ? `<path stroke-width="4" d="M122,36 l-7,-18 l17,10 Z"/><path stroke-width="4" d="M152,34 l7,-18 l-17,10 Z"/>` : ""}
    </g>
    <path d="M124,152 Q126,116 156,108 L156,180 L140,180 Q126,174 124,152 Z" fill="${c.belly}"/>
    <path d="M156,72 Q228,58 246,122 Q246,94 208,84 Q180,78 156,86 Z" fill="rgba(0,0,0,0.06)"/>
    <g fill="none" stroke="${BN}" stroke-width="2.3" stroke-linecap="round">
      <path d="M126,150 Q126,98 158,84 Q216,74 242,120"/>
      <path d="M150,98 Q146,122 156,144 M170,92 Q166,118 178,146 M192,94 Q188,120 200,146"/>
      <path d="M150,152 L149,190 M200,152 L199,192"/>
    </g>
    <g fill="${c.spot || BN}" opacity="0.22"><ellipse cx="198" cy="100" rx="9" ry="6"/><ellipse cx="224" cy="128" rx="7" ry="5"/></g>
    <circle cx="${o.dome ? 134 : 122}" cy="52" r="8" fill="${E}" stroke="${c.line}" stroke-width="3"/>
    <circle cx="${o.dome ? 135 : 123}" cy="52" r="3.4" fill="${c.line}"/>`);
}
function ceratopsArt(c, o = {}) {
  const BN = c.bone || "rgba(74,52,32,0.42)";
  // 머리: 각룡(프릴+뿔) 또는 조각류(볏+오리주둥이)
  const head = o.hadrosaur
    ? `<path d="M96,120 Q60,116 48,138 Q42,150 54,152 Q40,150 34,138 Q40,158 60,158 Q86,158 100,140 Z"/>
       <path d="M92,104 Q104,74 128,60 Q138,68 128,88 Q118,108 100,116 Z"/>`
    : `<path d="M96,118 Q56,108 50,142 Q46,98 92,92 Q112,98 96,118 Z"/>
       <path stroke-width="4" d="M58,132 Q40,120 32,108 Q52,116 66,122 Z"/>
       <path stroke-width="4" d="M60,146 Q42,144 30,134 Q50,150 68,150 Z"/>
       ${o.spiky ? `<path stroke-width="4" d="M70,96 l-8,-22 l18,10 Z"/><path stroke-width="4" d="M96,92 l-2,-24 l14,18 Z"/>` : ""}`;
  return dinoSVG(`
    <g stroke="${c.line}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="${c.body}">
      <path d="M248,138 Q288,146 286,182 L258,178 Q248,158 248,138 Z"/>
      <path d="M86,150 Q94,104 156,100 Q226,98 252,142 Q262,168 224,182 L100,182 Q76,168 86,150 Z"/>
      ${head}
      <path d="M118,164 Q106,164 106,178 L105,198 Q105,206 117,206 Q129,206 129,198 L128,178 Q128,164 118,164 Z"/><ellipse cx="117" cy="207" rx="14" ry="5"/>
      <path d="M196,164 Q184,164 184,178 L183,200 Q183,208 195,208 Q207,208 207,200 L206,178 Q206,164 196,164 Z"/><ellipse cx="195" cy="209" rx="14" ry="5"/>
    </g>
    <path d="M118,150 Q112,120 156,116 Q220,116 236,150 Q244,172 214,182 L108,182 Q100,168 118,150 Z" fill="${c.belly}" stroke="none"/>
    <path d="M156,100 Q226,98 252,142 Q250,116 210,106 Q182,102 156,110 Z" fill="rgba(0,0,0,0.06)"/>
    <g fill="none" stroke="${BN}" stroke-width="2.3" stroke-linecap="round">
      <path d="M104,150 Q120,108 168,106 Q220,106 246,144"/>
      <path d="M150,112 Q146,138 156,160 M172,108 Q168,136 180,160 M194,112 Q190,138 200,160"/>
      <path d="M118,164 L117,198 M196,164 L195,200"/>
    </g>
    <g fill="${c.spot || BN}" opacity="0.2"><ellipse cx="172" cy="124" rx="9" ry="6"/><ellipse cx="202" cy="146" rx="7" ry="5"/></g>
    <circle cx="${o.hadrosaur ? 70 : 82}" cy="${o.hadrosaur ? 132 : 126}" r="6.5" fill="${c.eye || "#caa24a"}" stroke="${c.line}" stroke-width="3"/>
    <circle cx="${o.hadrosaur ? 71 : 83}" cy="${o.hadrosaur ? 132 : 126}" r="2.8" fill="${c.line}"/>`);
}
function stegoArt(c, o = {}) {
  const BN = c.bone || "rgba(74,52,32,0.42)";
  const back = o.spikes
    ? `<g fill="${c.plate || c.body}" stroke="${c.line}" stroke-width="4">${[100, 128, 156, 184, 210].map((x, i) => `<path d="M${x},110 l${i % 2 ? -3 : -6},-${28 + (i % 2 ? 6 : 0)} l14,${26 + (i % 2 ? 6 : 0)} Z"/>`).join("")}</g>`
    : o.armor
      ? `<g fill="${c.plate || c.body}" stroke="${c.line}" stroke-width="3">${[90, 116, 142, 168, 194, 218].map((x) => `<ellipse cx="${x}" cy="112" rx="13" ry="8"/>`).join("")}</g>`
      : `<g fill="${c.plate || c.body}" stroke="${c.line}" stroke-width="4"><path d="M94,110 Q90,82 108,74 Q122,90 116,110 Z"/><path d="M128,104 Q122,70 144,60 Q160,78 150,104 Z"/><path d="M168,104 Q162,70 184,60 Q200,78 188,104 Z"/><path d="M206,110 Q200,84 218,76 Q230,92 224,110 Z"/></g>`;
  const tail = o.armor
    ? `<g stroke="${c.line}" stroke-width="5" fill="${c.body}"><path d="M248,152 Q286,150 296,140 Q286,152 296,164 Q286,166 248,158 Z"/><circle cx="300" cy="152" r="15"/></g>`
    : `<g stroke="${c.line}" stroke-width="5" fill="${c.body}"><path d="M248,152 Q288,150 294,166 L266,164 Q252,160 248,152 Z"/></g>
       <g stroke="${c.line}" stroke-width="4" fill="${c.plate || c.body}" stroke-linecap="round"><path d="M280,150 l18,-14 M286,158 l18,-4 M282,166 l16,8"/></g>`;
  return dinoSVG(`
    <g stroke="${c.line}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="${c.body}">
      <path d="M60,152 Q72,108 152,106 Q238,106 250,152 Q258,172 222,182 L82,182 Q54,172 60,152 Z"/>
      <path d="M44,152 Q28,150 22,132 Q18,156 40,174 L64,168 Z"/>
      <path d="M92,166 Q80,166 80,180 L79,198 Q79,206 91,206 Q103,206 103,198 L102,180 Q102,166 92,166 Z"/><ellipse cx="91" cy="207" rx="13" ry="5"/>
      <path d="M196,166 Q184,166 184,180 L183,200 Q183,208 195,208 Q207,208 207,200 L206,180 Q206,166 196,166 Z"/><ellipse cx="195" cy="209" rx="13" ry="5"/>
    </g>
    <path d="M92,156 Q104,126 152,124 Q224,124 236,152 Q242,172 214,182 L100,182 Q80,174 92,156 Z" fill="${c.belly}" stroke="none"/>
    ${back}${tail}
    <g fill="none" stroke="${BN}" stroke-width="2.3" stroke-linecap="round">
      <path d="M70,150 Q120,116 168,118 Q220,120 244,150"/>
      <path d="M120,124 Q116,148 126,166 M150,122 Q146,148 158,166 M180,124 Q176,148 188,166"/>
      <path d="M92,166 L91,196 M196,166 L195,198"/>
    </g>
    <circle cx="68" cy="140" r="6" fill="${c.eye || "#caa24a"}" stroke="${c.line}" stroke-width="3"/>
    <circle cx="69" cy="140" r="2.6" fill="${c.line}"/>`);
}
function sauropodArt(c) {
  const BN = c.bone || "rgba(74,52,32,0.4)";
  return dinoSVG(`
    <g stroke="${c.line}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="${c.body}">
      <path d="M214,150 Q266,148 300,124 Q272,164 226,174 Z"/>
      <path d="M96,158 Q92,114 158,108 Q226,104 246,150 Q254,174 214,182 L110,182 Q84,174 96,158 Z"/>
      <path d="M98,150 Q70,120 60,72 Q54,42 76,40 Q90,40 92,68 Q96,114 122,142 Z"/>
      <path d="M76,42 Q56,36 50,20 Q66,22 80,30 Q88,36 86,50 Z"/>
      <path d="M116,164 Q104,164 104,178 L103,202 Q103,210 115,210 Q127,210 127,202 L126,178 Q126,164 116,164 Z"/><ellipse cx="115" cy="211" rx="14" ry="5"/>
      <path d="M156,164 Q144,164 144,178 L143,202 Q143,210 155,210 Q167,210 167,202 L166,178 Q166,164 156,164 Z"/><ellipse cx="155" cy="211" rx="14" ry="5"/>
      <path d="M200,164 Q188,164 188,178 L187,202 Q187,210 199,210 Q211,210 211,202 L210,178 Q210,164 200,164 Z"/><ellipse cx="199" cy="211" rx="14" ry="5"/>
    </g>
    <path d="M110,160 Q112,132 160,128 Q220,128 238,152 Q244,172 214,180 L118,180 Q100,172 110,160 Z" fill="${c.belly}" stroke="none"/>
    <g fill="none" stroke="${BN}" stroke-width="2.3" stroke-linecap="round">
      <path d="M70,52 Q80,96 108,132 Q150,150 210,140 Q260,134 288,132"/>
      <path d="M150,132 Q146,152 156,168 M176,130 Q172,152 184,168 M202,132 Q198,152 210,166"/>
      <path d="M116,164 L115,200 M156,164 L155,200 M200,164 L199,200"/>
    </g>
    <g fill="${c.spot || BN}" opacity="0.18"><ellipse cx="182" cy="132" rx="9" ry="6"/><ellipse cx="212" cy="152" rx="7" ry="5"/></g>
    <circle cx="66" cy="38" r="5.5" fill="${c.eye || "#caa24a"}" stroke="${c.line}" stroke-width="3"/>
    <circle cx="67" cy="38" r="2.4" fill="${c.line}"/>`);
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

// 공룡의 전체 뼈대를 하나의 흰 골격 SVG로 (1번 이미지 스타일)
function renderSkeleton(dino) {
  const parts = dino.bones.map((b) =>
    `<g transform="translate(${b.home.x} ${b.home.y})">${b.draw}</g>`).join("");
  return `<svg class="skeleton-svg" viewBox="20 20 290 175" xmlns="${SVGNS}">
    <g fill="#fbf7ec" stroke="#e9dcbf" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">${parts}</g>
  </svg>`;
}

// 도감 화면 채우기
function renderDex() {
  const grid = $("#dex-grid");
  grid.innerHTML = "";
  DINOS.forEach((dino) => {
    const got = collected.has(dino.key);
    const card = document.createElement("div");
    card.className = "dex-card" + (got ? " got" : " locked");
    if (got) {
      card.innerHTML =
        `<div class="dex-art">${dino.art()}</div>` +
        `<div class="dex-name">${dino.short}</div>` +
        `<div class="dex-tag">“${dino.tag}”</div>` +
        `<div class="dex-info">${dino.era} · ${dino.diet}</div>`;
    } else {
      card.innerHTML =
        `<div class="dex-art dim">${renderSkeleton(dino)}</div>` +
        `<div class="dex-name">? ? ?</div>` +
        `<div class="dex-tag">미발굴</div>`;
    }
    grid.appendChild(card);
  });
  const n = DINOS.filter((d) => collected.has(d.key)).length;
  $("#dex-count").textContent = String(n);
  $("#dex-total").textContent = String(DINOS.length);
  $("#dex-badge").textContent = `${n}/${DINOS.length}`;
}

let dinoIndex = 0;                       // 현재 공룡
const currentDino = () => DINOS[dinoIndex];

/* ============================================================
   3) 인트로 배경 일러스트
   ============================================================ */
$("#intro-art").innerHTML = `
  <svg viewBox="0 0 220 150" xmlns="${SVGNS}">
    <path d="M0,120 Q60,95 120,115 Q180,132 220,110 L220,150 L0,150 Z" fill="#e3c894"/>
    <path d="M0,132 Q70,118 140,130 Q190,138 220,128 L220,150 L0,150 Z" fill="#c9a568"/>
    <g transform="translate(84 70) scale(1.05)" ${BONE_ATTR}>
      <path d="M-46,-2 Q-47,-15 -30,-15 L20,-17 Q42,-16 45,-1 Q46,9 33,11 L-34,11 Q-47,9 -46,-2 Z"/>
      <path d="M-40,13 L33,13 Q41,13 40,20 Q37,25 24,25 L-30,25 Q-42,23 -40,13 Z"/>
      <circle cx="26" cy="-3" r="6"/>
    </g>
    <g stroke="#7a5a3a" stroke-width="4" stroke-linecap="round">
      <line x1="158" y1="52" x2="182" y2="92" />
      <path d="M182,92 l10,16 l-14,4 Z" fill="#b5763b" stroke="none"/>
      <line x1="36" y1="48" x2="36" y2="86" stroke="#b5763b"/>
      <path d="M28,48 q8,-16 16,0 Z" fill="#7a5a3a" stroke="none"/>
    </g>
    <circle cx="192" cy="30" r="15" fill="#e9c07a" stroke="#c9a568" stroke-width="3"/>
  </svg>`;

/* ============================================================
   4) 화면 전환 & 토스트
   ============================================================ */
function showScreen(id) {
  $$(".screen").forEach((s) => s.classList.remove("is-active"));
  $("#" + id).classList.add("is-active");
  window.scrollTo({ top: 0, behavior: "smooth" });
  // 인트로/도감 외 게임 화면에서는 상단 HUD 표시
  const hud = $("#hud");
  if (hud) { hud.style.display = (id === "screen-intro") ? "none" : "flex"; updateHUD(); }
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
  return `<svg class="bone-icon" viewBox="-60 -55 120 110" xmlns="${SVGNS}">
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
  rock: `<g ${BONE_ATTR}><path d="M-30,14 Q-34,-6 -14,-14 Q4,-24 22,-10 Q38,0 32,16 Q28,28 4,30 Q-22,30 -30,14 Z" fill="#c9b48f"/><path fill="none" stroke-width="3" d="M-10,0 L2,8 M10,-6 L16,6"/></g>`,
  leaf: `<g ${BONE_ATTR}><path d="M0,-36 Q34,-16 0,36 Q-34,-16 0,-36 Z" fill="#9fb36a" stroke="#6f7f47"/><path fill="none" stroke="#6f7f47" stroke-width="3" d="M0,-30 L0,30 M0,-10 L-16,-16 M0,-10 L16,-16 M0,6 L-16,0 M0,6 L16,0"/></g>`,
  shell: `<g ${BONE_ATTR}><path d="M-26,10 Q-26,-22 0,-22 Q26,-22 26,10 Q26,18 0,18 Q-26,18 -26,10 Z" fill="#e6d3ae"/><path fill="none" stroke-width="3" d="M0,-20 L0,16 M-14,-16 L-18,14 M14,-16 L18,14"/></g>`,
};
function decoyIconSVG(kind) {
  return `<svg class="bone-icon" viewBox="-46 -46 92 92" xmlns="${SVGNS}">${DECOY_ART[kind]}</svg>`;
}

/* ============================================================
   5-b) 보물 (보석 · 공룡알) — 발굴 중 특별 발견물 + 영구 저장
   ============================================================ */
const TREASURES = {
  amber:   { name: "Amber",     rare: false, art: `<path d="M0,-32 Q26,-20 24,8 Q22,30 0,32 Q-22,30 -24,8 Q-26,-20 0,-32 Z" fill="#e0a63a" stroke="#9c6b1c" stroke-width="3"/><path d="M-8,-14 Q-14,4 -6,20" fill="none" stroke="#fff2cf" stroke-width="3" opacity="0.7"/><circle cx="6" cy="-2" r="3" fill="#7a4e12"/>` },
  crystal: { name: "Crystal",   rare: false, art: `<path d="M0,-34 L20,-6 L12,30 L-12,30 L-20,-6 Z" fill="#8fbfc9" stroke="#3f6f78" stroke-width="3"/><path d="M0,-34 L0,30 M-20,-6 L20,-6" stroke="#e6f6fa" stroke-width="2.5" opacity="0.7" fill="none"/>` },
  egg:     { name: "Dino Egg",  rare: true,  art: `<ellipse cx="0" cy="2" rx="24" ry="30" fill="#efe4c8" stroke="#b89f76" stroke-width="3.5"/><g fill="#b89f76"><circle cx="-8" cy="-6" r="2.4"/><circle cx="6" cy="2" r="2.4"/><circle cx="-3" cy="14" r="2.4"/><circle cx="10" cy="-10" r="1.8"/></g>` },
  gold:    { name: "Gold Nugget", rare: true, art: `<path d="M-22,6 Q-26,-12 -8,-16 Q8,-24 22,-10 Q30,2 22,16 Q10,28 -8,24 Q-20,20 -22,6 Z" fill="#e6c34a" stroke="#a8842a" stroke-width="3"/><path d="M-8,-6 L2,2 M8,-10 L14,0" stroke="#fff4c4" stroke-width="2.6" opacity="0.8"/>` },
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
  { id: "gem", w: 2, label: "💎 보석 광맥 발견", extra: 1, force: "crystal" },
  { id: "amberfall", w: 2, label: "🟠 호박 지층", extra: 1, force: "amber" },
  { id: "nest", w: 1, label: "🥚 공룡 둥지 발견", extra: 1, force: "egg" },
  { id: "rich", w: 1, label: "🌟 희귀 화석 지대", extra: 2 },
];
function pickEvent() {
  const total = DIG_EVENTS.reduce((a, e) => a + e.w, 0);
  let r = Math.random() * total;
  for (const e of DIG_EVENTS) { if ((r -= e.w) < 0) return e; }
  return DIG_EVENTS[0];
}

/* 상단 HUD 갱신 (수집/보물 현황) */
function updateHUD() {
  $("#hud-dino").textContent = `${collected.size}/${DINOS.length}`;
  $("#hud-treasure").textContent = String(treasureTotal());
}

function applyTheme() {
  const t = currentDino().theme;
  const dig = $("#screen-dig");
  dig.style.setProperty("--dig-sand", t.sand);
  dig.style.setProperty("--dig-sand-dark", t.sandDark);
  dig.style.setProperty("--dig-edge", t.edge);
  dig.style.setProperty("--dig-bg", t.bg);
  $("#dig-site").textContent = t.site;
  $("#dig-dino-name").textContent = currentDino().short;
  $("#dig-dino-meta").textContent = `${currentDino().era} · ${currentDino().diet}`;
}

// 모래를 캔버스에 칠하기 (알갱이 질감 포함)
function fillSand() {
  const t = currentDino().theme;
  sandCtx.globalCompositeOperation = "source-over";
  sandCtx.fillStyle = t.sandDark;
  sandCtx.fillRect(0, 0, digW, digH);
  // 밝은 모래 얼룩
  for (let i = 0; i < (digW * digH) / 5000; i++) {
    const x = Math.random() * digW, y = Math.random() * digH, r = Math.random() * 26 + 10;
    sandCtx.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)";
    sandCtx.beginPath(); sandCtx.arc(x, y, r, 0, 7); sandCtx.fill();
  }
  sandCtx.fillStyle = t.sand;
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

  // 랜덤 이벤트: 분위기/보상 변화 ("이번엔 뭐가 나올까?")
  const ev = pickEvent();
  const digEventEl = $("#dig-event");
  if (digEventEl) digEventEl.remove();
  if (ev.label) {
    const chip = document.createElement("span");
    chip.className = "dig-event"; chip.id = "dig-event"; chip.textContent = ev.label;
    $("#dig-banner").appendChild(chip);
  }

  // 보물: 기본 1개 + 이벤트 추가. force 타입 우선, 나머지는 무작위.
  const treasureIds = [];
  if (ev.force) treasureIds.push(ev.force);
  const pool = ["amber", "crystal", "egg", "gold"];
  const nT = 1 + ev.extra;
  while (treasureIds.length < nT) treasureIds.push(pool[Math.floor(Math.random() * pool.length)]);

  // 묻을 아이템: 뼈 전부 + 가짜 3개 + 보물 → 격자 셀에 겹치지 않게 배치(지터)
  const decoys = shuffle(["rock", "leaf", "shell"]).slice(0, 2).map((id) => ({ kind: "decoy", id }));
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
    treasures[it.id] = (treasures[it.id] || 0) + 1;
    saveTreasures();
    updateHUD();
    toast(`${t.rare ? "✨ 희귀 발견! " : "보물 발견! "}${t.name}`, { treasure: true, icon: treasureIconSVG(it.id) });
  } else {
    const msg = { rock: "Just a rock...", leaf: "Only a fossil leaf...", shell: "An old sea shell..." }[it.id];
    toast(msg, { muted: true });
  }
}

// 시연용: 모래를 전부 걷어냄
function revealAll() {
  if (!sandCtx) return;
  sandCtx.globalCompositeOperation = "destination-out";
  sandCtx.fillRect(0, 0, digW, digH);
  digItems.forEach((it) => { if (!it.revealed) revealItem(it); });
}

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
  return { x: left + gap * index, y: 224 };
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

  // 박물관에 전시 (처음 발굴한 공룡이면 배지 표시)
  const isNew = !collected.has(dino.key);
  collected.add(dino.key);
  saveCollected(collected);
  renderDex();
  updateHUD();
  $("#dex-registered").style.display = isNew ? "block" : "none";

  const reveal = $("#dino-reveal");
  reveal.classList.remove("play");
  // 축하 연출: 뒤쪽 빛줄기 + 떠오르는 별 + 살아나는 공룡
  const stars = Array.from({ length: 7 }, (_, i) =>
    `<span class="cstar" style="left:${18 + i * 11}%; animation-delay:${i * 0.16}s">${i % 2 ? "✦" : "★"}</span>`).join("");
  reveal.innerHTML = `<div class="celebrate"><div class="rays"></div>${stars}</div>` + dino.art();
  showScreen("screen-complete");
  requestAnimationFrame(() => requestAnimationFrame(() => reveal.classList.add("play")));
}

/* ============================================================
   8) 버튼 연결
   ============================================================ */
// 캔버스 크기를 위해 반드시 화면을 먼저 보여준 뒤 buildDig() 호출
function startDig() { showScreen("screen-dig"); buildDig(); }
$("#btn-start").addEventListener("click", startDig);
$("#btn-reveal-all").addEventListener("click", revealAll);
$("#btn-to-restore").addEventListener("click", () => { showScreen("screen-restore"); buildRestore(); });
$("#btn-restart").addEventListener("click", () => { dinoIndex = 0; startDig(); });
$("#btn-next").addEventListener("click", () => {
  dinoIndex = (dinoIndex + 1) % DINOS.length;
  startDig();
  toast(`${currentDino().theme.site} 로 이동합니다!`, {});
});

// 공룡 도감 열기/닫기
$("#btn-open-dex").addEventListener("click", () => { renderDex(); showScreen("screen-dex"); });
$("#btn-view-dex").addEventListener("click", () => { renderDex(); showScreen("screen-dex"); });
$("#btn-dex-back").addEventListener("click", () => showScreen("screen-intro"));

// 첫 로딩 시 인트로 도감 배지 갱신
renderDex();
