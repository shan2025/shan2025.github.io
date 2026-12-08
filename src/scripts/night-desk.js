// night-desk.js
// A desk late at night, drawn on a grid of 160 × 96 dots. Everything is worked out from the
// time alone, so a moment looks the same on every screen. The page shows this file while it
// runs, with the part that is happening right now picked out.

export const W = 160;
export const H = 96;

// where things are, in dots from the top left
const DESK = 60;                                       // the back edge of the desk
const WIN = { x0: 6, y0: 5, x1: 66, y1: 47 };          // the window's glass
const MOON = { x: 55, y: 13 };
const BULB = { x: 44, y: 29 };                         // the lamp's bulb
const POOL = { x: 42, y: 75 };                         // where its light lands on the desk
const SCREEN = { x0: 96, y0: 20, x1: 136, y1: 46 };
const BOARD = { cx: 42, y0: 65, y1: 89, far: 20, near: 29 };
const MUG = { x: 80, y: 58 };

// what things are made of: how much light each one gives back (red, green, blue)
const WALL = [0.075, 0.068, 0.066];
const WOOD = [0.3, 0.19, 0.12];
const FRAME = [0.32, 0.29, 0.26];
const METAL = [0.32, 0.32, 0.34];
const CUP = [0.78, 0.74, 0.7];
const COFFEE = [0.06, 0.03, 0.02];
const LIGHT_SQ = [0.3, 0.23, 0.16];
const DARK_SQ = [0.06, 0.04, 0.03];
const IVORY = [0.95, 0.9, 0.8];
const EBONY = [0.03, 0.025, 0.025];
const NIGHT = [0.008, 0.01, 0.028];
const MOONLIGHT = [1, 0.95, 0.82];
const STARLIGHT = [0.9, 0.93, 1];

// the lamp, the screen, the city and the dusk take the colour of this visit
export function palette(read) {
  const rgb = (s) => {
    s = s.trim();
    const v = s.startsWith('#')
      ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
      : s.split(',').map(Number);
    return v.map((c) => (c / 255) ** 2.2);
  };
  const lamp = rgb(read('--g3'));
  return {
    lamp,                                     // the bulb itself
    lit: lamp.map((c) => c * 0.6 + 0.4),      // the light it throws: a little whiter, so wood still looks like wood
    city: rgb(read('--g2')),
    dusk: rgb(read('--g1')),
    screen: rgb(read('--accent')),
  };
}


// ---- the canvas: one number per colour per dot, 0 is dark and 1 is full ----

const img = new Float32Array(W * H * 3);
let P;            // this frame's colours
let lampLevel;    // how bright the bulb is right now

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const scale = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

function hash(n) {   // the same "random" number for the same n, every time
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function set(x, y, c) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  img[i] = c[0]; img[i + 1] = c[1]; img[i + 2] = c[2];
}

function add(x, y, c, k = 1) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  img[i] += c[0] * k; img[i + 1] += c[1] * k; img[i + 2] += c[2] * k;
}

const inWindow = (x, y) => x >= WIN.x0 && x < WIN.x1 && y >= WIN.y0 && y < WIN.y1;


// ---- light: a little from the window, most from the lamp, some from the screen ----

function paint(x, y, c, onDesk = false, shade = 1) {
  let lamp, dx, dy;
  if (onDesk) {
    // the lamp's light lies on the desk as a wide, flat oval
    dx = (x - POOL.x) / 34; dy = (y - POOL.y) / 15;
    lamp = 1.5 / (1 + (dx * dx + dy * dy) * 2);
  } else {
    // on the wall it is a soft halo, dimmer above the shade
    dx = x - BULB.x; dy = y - BULB.y;
    lamp = (y < BULB.y - 1 ? 0.45 : 1) / (1 + (dx * dx + dy * dy) / 260);
  }
  lamp *= lampLevel;

  // the screen lights whatever is near it
  const sx = Math.max(SCREEN.x0 - x, 0, x - SCREEN.x1);
  const sy = onDesk ? Math.max(0, y - 62) * 1.2 : Math.max(SCREEN.y0 - y, 0, y - SCREEN.y1);
  const glow = 0.85 / (1 + (sx * sx + sy * sy) / 160);

  set(x, y, [
    c[0] * shade * (0.03 + P.lit[0] * lamp + P.screen[0] * glow),
    c[1] * shade * (0.034 + P.lit[1] * lamp + P.screen[1] * glow),
    c[2] * shade * (0.055 + P.lit[2] * lamp + P.screen[2] * glow),
  ]);
}


// ---- the room: wall above, desk below ----

function room() {
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (y < DESK) paint(x, y, WALL, false, (0.6 + 0.4 * y / DESK) * (x % 6 < 3 ? 1 : 0.82));   // faint wallpaper stripes
      else if (y < 92) paint(x, y, WOOD, true, 0.86 + 0.14 * Math.sin(y * 2.1 + Math.sin(x * 0.07) * 3));
      else paint(x, y, WOOD, true, 0.4);   // the front edge, in shadow
    }
  }
  for (let x = 0; x < W; x++) paint(x, DESK, WOOD, true, 1.3);
}


// ---- out of the window: the sky, the moon and the stars ----

const STARS = Array.from({ length: 46 }, (_, i) => ({
  x: WIN.x0 + Math.floor(hash(i * 5 + 1) * (WIN.x1 - WIN.x0)),
  y: WIN.y0 + Math.floor(hash(i * 5 + 2) * 26),
  b: 0.25 + hash(i * 5 + 3) * 0.75,
  speed: 0.6 + hash(i * 5 + 4) * 2.4,
  phase: hash(i * 5 + 5) * 6.28,
}));

function sky(t) {
  for (let y = WIN.y0; y < WIN.y1; y++) {
    const h = (y - WIN.y0) / (WIN.y1 - WIN.y0);
    const c = mix(NIGHT, scale(P.dusk, 0.5), h ** 2.6);
    for (let x = WIN.x0; x < WIN.x1; x++) set(x, y, c);
  }

  // a crescent moon, and the haze around it
  for (let dy = -10; dy <= 10; dy++) {
    for (let dx = -10; dx <= 10; dx++) {
      const x = MOON.x + dx, y = MOON.y + dy;
      if (!inWindow(x, y)) continue;
      const d = Math.hypot(dx, dy);
      if (d < 3.6 && Math.hypot(dx + 1.7, dy - 0.9) > 3.1) set(x, y, scale(MOONLIGHT, 1.25));
      else add(x, y, MOONLIGHT, 0.07 * Math.exp(-d / 3.5));
    }
  }

  // the stars, each breathing at its own pace
  let shown = 0;
  for (const s of STARS) {
    if (Math.hypot(s.x - MOON.x, s.y - MOON.y) < 6) continue;
    const b = s.b * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
    if (b > 0.15) shown++;
    add(s.x, s.y, STARLIGHT, b * 0.9);
  }
  return shown;
}

// now and then a shooting star crosses the glass
const WISH = 13;

function shootingStar(t) {
  const n = Math.floor(t / WISH), age = t - n * WISH;
  if (age > 0.9) return false;
  const x0 = WIN.x0 + 24 + hash(n + 11) * 30, y0 = WIN.y0 + 2 + hash(n + 29) * 8;
  const p = age / 0.9, fade = Math.sin(Math.PI * p);
  for (let i = 0; i < 9; i++) {
    const q = p - i * 0.035;
    if (q < 0) break;
    const x = x0 - q * 28, y = y0 + q * 12;
    if (inWindow(Math.round(x), Math.round(y))) add(x, y, STARLIGHT, (1 - i / 9) * 1.6 * fade);
  }
  return true;
}


// ---- the city across the water: dark blocks, and windows going on and off ----

const BLOCKS = [];
for (let x = WIN.x0, i = 0; x < WIN.x1; i++) {
  const w = 3 + Math.floor(hash(i + 101) * 5);
  BLOCKS.push({ x0: x, x1: Math.min(x + w, WIN.x1), top: WIN.y1 - 3 - Math.floor(hash(i + 202) * 11) });
  x += w;
}

function city(t) {
  let lit = 0;
  BLOCKS.forEach((b, i) => {
    for (let y = b.top; y < WIN.y1; y++) {
      for (let x = b.x0; x < b.x1; x++) set(x, y, mix([0.008, 0.008, 0.012], P.dusk, 0.03));
    }
    for (let y = b.top + 1; y < WIN.y1 - 1; y += 2) {
      for (let x = b.x0 + 1; x < b.x1 - 1; x += 2) {
        const id = i * 997 + y * 31 + x;
        const every = 5 + hash(id) * 20;   // each window keeps its own hours
        if (hash(id * 7 + Math.floor((t + hash(id + 1) * 40) / every)) > 0.32) continue;
        set(x, y, scale(P.city, 0.25 + 0.45 * hash(id + 3)));
        lit++;
      }
    }
  });
  return lit;
}

function windowFrame() {
  const { x0, y0, x1, y1 } = WIN;
  for (let y = y0 - 2; y < y1 + 2; y++) {
    for (let x = x0 - 2; x < x1 + 2; x++) {
      const edge = x < x0 || x >= x1 || y < y0 || y >= y1;
      const bar = x === 36 || y === 26;   // the crossbars
      if (edge || bar) paint(x, y, FRAME, false, edge ? 1 : 0.8);
    }
  }
  for (let x = x0 - 4; x < x1 + 4; x++) {   // the sill
    paint(x, y1 + 2, FRAME, false, 1.4);
    paint(x, y1 + 3, FRAME, false, 0.5);
  }
}


// ---- the lamp ----

// once in a while the bulb stutters
const STUTTER = 17;

function flicker(t) {
  const n = Math.floor(t / STUTTER), age = t - n * STUTTER;
  if (age > 0.7) { lampLevel = 1; return false; }
  lampLevel = hash(n * 31 + Math.floor(age * 22)) > 0.45 ? 1 : 0.35;
  return true;
}

function line(xa, ya, xb, yb, c) {   // two dots thick, lit on one side
  const steps = Math.max(Math.abs(xb - xa), Math.abs(yb - ya));
  for (let i = 0; i <= steps; i++) {
    const x = lerp(xa, xb, i / steps), y = lerp(ya, yb, i / steps);
    paint(x, y, c, false, 0.9);
    paint(x + 1, y, c, false, 2.2);
  }
}

function lamp() {
  // the base, and two arms reaching over the board
  for (let x = 10; x < 23; x++) { paint(x, 63, METAL, true, 1.6); paint(x, 64, METAL, true, 0.7); }
  line(16, 62, 24, 39, METAL);
  line(24, 39, 43, 20, METAL);
  paint(24, 39, METAL, false, 3);

  // the shade: a cone, lit on its right, glowing where it opens
  for (let r = 0; r < 8; r++) {
    const xa = Math.round(42 - r * 1.05), xb = Math.round(45 + r * 1.05);
    for (let x = xa; x <= xb; x++) paint(x, 20 + r, METAL, false, 0.8 + 1.6 * (x - xa) / (xb - xa + 1));
  }
  for (let x = 35; x < 54; x++) set(x, 28, scale(P.lamp, 0.9 * lampLevel));
  for (let x = 41; x < 48; x++) set(x, 28, scale(mix(P.lamp, [1, 1, 1], 0.55), 2.6 * lampLevel));

  // the light falling through the air, faint, like dust
  for (let y = 29; y < DESK + 8; y++) {
    const spread = 9 + (y - 29) * 0.55, xc = BULB.x - (y - 29) * 0.06;
    for (let x = Math.floor(xc - spread); x <= xc + spread; x++) {
      add(x, y, P.lamp, 0.05 * lampLevel * (1 - Math.abs(x - xc) / spread) * (1 - (y - 29) / 46));
    }
  }
}


// ---- the chess game: a quiet Italian, one move every few seconds ----

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
const MOVES = [
  'e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6', 'd2d4', 'e5d4', 'c3d4',
  'c5b4', 'c1d2', 'b4d2', 'b1d2', 'd7d5', 'e4d5', 'f6d5', 'd1b3', 'c6e7', 'e1g1 h1f1', 'e8g8 h8f8',
];
const TALL = { p: 3, n: 4, b: 4, r: 4, q: 5, k: 6 };
const MOVE_EVERY = 4.5, SLIDE = 0.9;

const square = (s) => (s.charCodeAt(1) - 49) * 8 + (s.charCodeAt(0) - 97);

function setUp() {
  const board = {};
  START.split('/').forEach((row, i) => {
    let file = 0;
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') file += Number(ch);
      else board[(7 - i) * 8 + file++] = ch;
    }
  });
  return board;
}

function play(board, move) {
  for (const step of move.split(' ')) {
    const from = square(step.slice(0, 2)), to = square(step.slice(2));
    board[to] = board[from];   // whatever stood on "to" is taken
    delete board[from];
  }
}

// the middle of a square, on a board seen at a slant
function spot(sq) {
  const file = sq % 8, rank = Math.floor(sq / 8);
  const t = (7 - rank + 0.5) / 8;
  const half = lerp(BOARD.far, BOARD.near, t);
  return { x: BOARD.cx - half + (file + 0.5) / 4 * half, y: BOARD.y0 + t * (BOARD.y1 - BOARD.y0) + 0.5 };
}

function piece(ch, x, y) {
  const white = ch === ch.toUpperCase(), kind = ch.toLowerCase();
  const tall = TALL[kind], wide = kind === 'p' ? 1 : 2;
  x = Math.round(x) - (wide - 1); y = Math.round(y);
  for (let j = 0; j < tall; j++) {
    for (let i = 0; i < wide; i++) paint(x + i, y - j, white ? IVORY : EBONY, true, i === 0 ? 1.1 : 0.7);
    if (!white) add(x, y - j, P.lit, 0.07);   // a thin edge of light down the dark ones
  }
  if (kind === 'k') paint(x, y - tall, white ? IVORY : EBONY, true);
  // the lamp catches the top of every piece, so the dark ones show on dark squares too
  const crown = y - tall + (kind === 'k' ? 0 : 1);
  add(x, crown, P.lit, white ? 0.4 : 0.45);
}

function chess(t) {
  // the board itself
  for (let y = BOARD.y0 - 1; y <= BOARD.y1; y++) {
    const depth = (y - BOARD.y0 + 0.5) / (BOARD.y1 - BOARD.y0);
    const half = lerp(BOARD.far, BOARD.near, clamp(depth));
    for (let x = Math.floor(BOARD.cx - half) - 1; x <= BOARD.cx + half + 1; x++) {
      const u = (x + 0.5 - (BOARD.cx - half)) / (2 * half);
      if (y < BOARD.y0 || y >= BOARD.y1 || u < 0 || u >= 1) { paint(x, y, WOOD, true, 0.35); continue; }
      const file = Math.floor(u * 8), rank = 7 - Math.floor(depth * 8);
      paint(x, y, (file + rank) % 2 ? LIGHT_SQ : DARK_SQ, true);
    }
  }

  // which move we are on: replay the game up to now
  const u = t % ((MOVES.length + 2) * MOVE_EVERY);
  const slot = Math.floor(u / MOVE_EVERY);
  const p = (u - slot * MOVE_EVERY - 1.5) / SLIDE;
  const board = setUp();
  for (let i = 0; i < Math.min(slot, MOVES.length); i++) play(board, MOVES[i]);
  const moving = slot < MOVES.length && p >= 0 && p < 1;
  if (slot < MOVES.length && p >= 1) play(board, MOVES[slot]);

  // the pieces, far side first; the one being moved is lifted and carried
  const carried = moving ? MOVES[slot].split(' ').map((s) => [square(s.slice(0, 2)), square(s.slice(2))]) : [];
  const lifted = new Set(carried.map(([from]) => from));
  Object.keys(board).map(Number).sort((a, b) => b - a).forEach((sq) => {
    if (!lifted.has(sq)) { const s = spot(sq); piece(board[sq], s.x, s.y); }
  });
  for (const [from, to] of carried) {
    const a = spot(from), b = spot(to), k = smooth(p);
    piece(board[from], lerp(a.x, b.x, k), lerp(a.y, b.y, k) - 2.5 * Math.sin(Math.PI * p));
  }
  return { played: Math.min(MOVES.length, slot + (p >= 1 ? 1 : 0)), moving };
}


// ---- the mug, and its steam ----

function mug() {
  const { x, y } = MUG;
  for (let j = 0; j < 8; j++) {
    for (let i = 0; i < 7; i++) {
      const round = 0.45 + 0.75 * Math.sin((i + 0.5) / 7 * Math.PI) * (1 - i / 10);   // lit from the left
      paint(x + i, y + j, CUP, true, round * (j === 7 ? 0.6 : 1));
    }
  }
  for (let i = 1; i < 6; i++) paint(x + i, y, COFFEE, true);
  for (const [i, j] of [[7, 2], [8, 3], [8, 4], [7, 5]]) paint(x + i, y + j, CUP, true, 0.55);   // the handle
}

const PUFF = 0.2, RISE = 3.4;

function steam(t) {
  let puffs = 0;
  for (let k = Math.floor((t - RISE) / PUFF) + 1; k <= Math.floor(t / PUFF); k++) {
    const age = t - k * PUFF;
    if (age < 0) continue;
    const s = hash(k * 3 + 1);
    const x = MUG.x + 3 + (s - 0.5) * 3 + Math.sin(age * 1.8 + s * 6) * (0.5 + age * 0.8) + age * 0.9;
    const y = MUG.y - 1 - age * 6;
    const a = 0.3 * smooth(age / 0.5) * (1 - age / RISE), c = mix([0.85, 0.85, 0.9], P.lamp, 0.35);
    add(x, y, c, a);
    add(x + 1, y, c, a * 0.4);
    puffs++;
  }
  return puffs;
}


// ---- the computer: it knows this page isn't here ----

const FONT = {   // 3 × 5 letters, row by row
  '0': '111101101101111', '4': '101101111001001', 'N': '101111111101101', 'O': '111101101101111',
  'T': '111010010010010', 'F': '111100110100100', 'U': '101101101101111', 'D': '110101101101110',
  'C': '111100100100111', 'H': '101101111101101', 'M': '101111101101101', 'E': '111100110100111',
  '>': '100010001010100', '/': '001001010100100', ' ': '000000000000000',
};

function text(s, x, y, size, c) {
  for (const ch of s) {
    const g = FONT[ch];
    for (let j = 0; j < 5; j++) {
      for (let i = 0; i < 3; i++) {
        if (g[j * 3 + i] !== '1') continue;
        for (let a = 0; a < size; a++) for (let b = 0; b < size; b++) set(x + i * size + b, y + j * size + a, c);
      }
    }
    x += 4 * size;
  }
}

// someone types "CD /HOME", waits, rubs it out, and tries again
const WORD = 'CD /HOME', KEY = 0.16, REST = 1.2;

function typing(t) {
  const u = t % 9, n = WORD.length;
  const typed = REST + n * KEY;
  if (u < REST) return { shown: '', pressed: -1 };
  if (u < typed) {
    const i = Math.floor((u - REST) / KEY);
    return { shown: WORD.slice(0, i + 1), pressed: (u - REST) % KEY < KEY / 2 ? i : -1 };
  }
  if (u < 5.5) return { shown: WORD, pressed: -1 };
  const left = n - Math.floor((u - 5.5) / 0.07);
  return { shown: WORD.slice(0, Math.max(0, left)), pressed: left > 0 ? 99 : -1 };
}

function monitor(t, typed) {
  const { x0, y0, x1, y1 } = SCREEN;
  for (let y = y0 - 2; y < y1 + 2; y++) {
    for (let x = x0 - 2; x < x1 + 2; x++) {
      if (x < x0 || x >= x1 || y < y0 || y >= y1) paint(x, y, METAL, false, y === y0 - 2 || x === x0 - 2 ? 1.6 : 0.8);
    }
  }
  for (let y = y1 + 2; y < 62; y++) for (let x = 114; x < 118; x++) paint(x, y, METAL, false, 0.5);
  for (let x = 107; x < 125; x++) { paint(x, 62, METAL, true, 0.9); paint(x, 63, METAL, true, 0.45); }

  // the glass, with a slow line of light rolling down it
  const roll = y0 + (t * 6) % (y1 - y0 + 10);
  for (let y = y0; y < y1; y++) {
    const k = 0.09 + 0.02 * (y % 2) + (Math.abs(y - roll) < 1.5 ? 0.06 : 0);
    for (let x = x0; x < x1; x++) set(x, y, scale(P.screen, k));
  }
  text('404', 105, 22, 2, scale(P.screen, 1.15));
  text('NOT FOUND', 98, 34, 1, scale(P.screen, 0.6));
  text('>' + typed.shown, 98, 40, 1, scale(P.screen, 0.85));
  if (Math.floor(t * 2.4) % 2 === 0) {
    const cx = 98 + 4 * (typed.shown.length + 1);
    for (let y = 40; y < 45; y++) { set(cx, y, scale(P.screen, 0.85)); set(cx + 1, y, scale(P.screen, 0.85)); }
  }
}

function keyboard(pressed) {
  for (let y = 67; y < 73; y++) {
    const inset = Math.round((72 - y) * 0.6);   // the far edge looks narrower
    for (let x = 98 + inset; x < 136 - inset; x++) {
      const cap = y > 67 && y < 72 && (x + y) % 2 === 0;
      paint(x, y, cap ? FRAME : METAL, true, cap ? 1.8 : 0.35);
    }
  }
  if (pressed < 0) return;
  const k = hash(pressed * 13 + 5);   // the key that went down glows for a moment
  set(101 + Math.floor(k * 16) * 2, 68 + Math.floor(hash(pressed + 2) * 2) * 2, scale(P.screen, 0.9));
}


// ---- one frame: everything above, back to front ----

const IDLE = ['steam', 'city', 'sky', 'room', 'lamp'];

export function frame(t, colours) {
  P = colours;
  const stutter = flicker(t);
  room();
  const stars = sky(t);
  const wish = shootingStar(t);
  const windows = city(t);
  windowFrame();
  const game = chess(t);
  lamp();
  mug();
  const puffs = steam(t);
  const typed = typing(t);
  monitor(t, typed);
  keyboard(typed.pressed);

  const focus = wish ? 'shootingStar'
    : stutter ? 'flicker'
    : game.moving ? 'chess'
    : typed.pressed >= 0 ? 'typing'
    : IDLE[Math.floor(t / 3) % IDLE.length];

  return {
    img,
    focus,
    stats: { move: `${game.played}/${MOVES.length}`, stars, windows, steam: puffs },
  };
}
