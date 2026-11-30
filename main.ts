// THE DAILY SHOCK! — Sunday 29 November 2026, summed up LOUD.
// A deliberately ugly, tacky, maximalist tabloid front page.
// Garish clashing colours, rainbow masthead, starbursts, zigzags —
// ugly ON PURPOSE (the user asked for jelek dan norak).
// The news itself is real and verified: Spain's election, the Gaza
// stabilisation force, the Hormuz sea drone, the LA quake, Taiwan's
// DPP surge, Black Friday's $13.1bn. Facts stay straight; the
// STYLE is the joke. Everything is drawn from scratch with a
// hand-made chunky bitmap font and a hand-written PNG encoder.
// Node 22 stdlib only, no network, no randomness, no timestamps:
// two runs write byte-identical files.
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";
import * as crypto from "node:crypto";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- palette
type RGB = [number, number, number];
const BLACK: RGB = [0, 0, 0];
const WHITE: RGB = [255, 255, 255];
const YELLOW: RGB = [255, 230, 0];
const MAGENTA: RGB = [255, 0, 170];
const PINK: RGB = [255, 105, 180];
const RED: RGB = [230, 0, 18];
const ORANGE: RGB = [255, 127, 0];
const LIME: RGB = [124, 252, 0];
const CYAN: RGB = [0, 229, 255];
const BLUE: RGB = [0, 51, 255];
const GREEN: RGB = [0, 200, 83];
const PURPLE: RGB = [138, 43, 226];

// ---------------------------------------------------------------- canvas
class Canvas {
  readonly w = W;
  readonly h = H;
  readonly px = Buffer.alloc(W * H * 4, 255);
  set(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const o = (y * W + x) * 4;
    this.px[o] = c[0];
    this.px[o + 1] = c[1];
    this.px[o + 2] = c[2];
    this.px[o + 3] = 255;
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    const x0 = Math.max(0, x);
    const y0 = Math.max(0, y);
    const x1 = Math.min(W, x + w);
    const y1 = Math.min(H, y + h);
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) this.set(xx, yy, c);
    }
  }
  border(x: number, y: number, w: number, h: number, t: number, c: RGB): void {
    this.rect(x, y, w, t, c);
    this.rect(x, y + h - t, w, t, c);
    this.rect(x, y, t, h, c);
    this.rect(x + w - t, y, t, h, c);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let x = x0;
    let y = y0;
    for (;;) {
      this.set(x, y, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x += sx;
      }
      if (e2 < dx) {
        err += dx;
        y += sy;
      }
    }
  }
  thickLine(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB): void {
    const half = Math.floor(t / 2);
    for (let a = -half; a <= half; a++) {
      this.line(x0 + a, y0, x1 + a, y1, c);
      this.line(x0, y0 + a, x1, y1 + a, c);
    }
  }
  circle(cx: number, cy: number, r: number, c: RGB): void {
    for (let dy = -r; dy <= r; dy++) {
      const dx = Math.floor(Math.sqrt(r * r - dy * dy));
      this.rect(cx - dx, cy + dy, dx * 2 + 1, 1, c);
    }
  }
  ring(cx: number, cy: number, r: number, t: number, c: RGB): void {
    for (let i = 0; i < t; i++) this.circle(cx, cy, r - i, c);
    // hollow it back out
    for (let dy = -(r - t); dy <= r - t; dy++) {
      const dx = Math.floor(Math.sqrt((r - t) * (r - t) - dy * dy));
      this.rect(cx - dx, cy + dy, dx * 2 + 1, 1, [0, 0, 0]);
    }
  }
  poly(points: Array<[number, number]>, c: RGB): void {
    // even-odd scanline fill
    let minY = H;
    let maxY = 0;
    for (const [, y] of points) {
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    for (let y = Math.max(0, minY); y <= Math.min(H - 1, maxY); y++) {
      const xs: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const [x0, y0] = points[i];
        const [x1, y1] = points[(i + 1) % points.length];
        if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
          xs.push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
        }
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const a = Math.max(0, Math.ceil(xs[i]));
        const b = Math.min(W - 1, Math.floor(xs[i + 1]));
        for (let x = a; x <= b; x++) this.set(x, y, c);
      }
    }
  }
  star(cx: number, cy: number, rO: number, rI: number, n: number, c: RGB): void {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 === 0 ? rO : rI;
      const a = (Math.PI * i) / n - Math.PI / 2;
      pts.push([Math.round(cx + r * Math.cos(a)), Math.round(cy + r * Math.sin(a))]);
    }
    this.poly(pts, c);
  }
  zigzag(x0: number, x1: number, y: number, h: number, step: number, c1: RGB, c2: RGB): void {
    let flip = false;
    for (let x = x0; x < x1; x += step) {
      const c = flip ? c2 : c1;
      flip = !flip;
      this.poly(
        [
          [x, y],
          [x + step, y],
          [x + step / 2, y + h],
        ],
        c,
      );
    }
  }
}

// ---------------------------------------------------------------- font
// Chunky 6x8 bold block font, hand-drawn for this entry. "#" = ink.
const FONT: Record<string, string[]> = {
  A: [".####.", "#....#", "#....#", "#....#", "######", "#....#", "#....#", "#....#"],
  B: ["#####.", "#....#", "#....#", "#####.", "#....#", "#....#", "#....#", "#####."],
  C: [".####.", "#....#", "#.....", "#.....", "#.....", "#.....", "#....#", ".####."],
  D: ["####..", "#...#.", "#....#", "#....#", "#....#", "#....#", "#...#.", "####.."],
  E: ["######", "#.....", "#.....", "#####.", "#.....", "#.....", "#.....", "######"],
  F: ["######", "#.....", "#.....", "#####.", "#.....", "#.....", "#.....", "#....."],
  G: [".####.", "#....#", "#.....", "#..###", "#....#", "#....#", "#....#", ".####."],
  H: ["#....#", "#....#", "#....#", "######", "#....#", "#....#", "#....#", "#....#"],
  I: [".####.", "...#..", "...#..", "...#..", "...#..", "...#..", "...#..", ".####."],
  J: ["..####", "....#.", "....#.", "....#.", "....#.", "#...#.", "#...#.", ".###.."],
  K: ["#....#", "#...#.", "#..#..", "#.#...", "##....", "#.#...", "#..#..", "#...#."],
  L: ["#.....", "#.....", "#.....", "#.....", "#.....", "#.....", "#.....", "######"],
  M: ["#....#", "##..##", "#.#.#.", "#.#.#.", "#...#.", "#...#.", "#...#.", "#...#."],
  N: ["#....#", "##...#", "#.#..#", "#..#.#", "#...##", "#....#", "#....#", "#....#"],
  O: [".####.", "#....#", "#....#", "#....#", "#....#", "#....#", "#....#", ".####."],
  P: ["#####.", "#....#", "#....#", "#####.", "#.....", "#.....", "#.....", "#....."],
  Q: [".####.", "#....#", "#....#", "#....#", "#....#", "#..#.#", "#...#.", ".###.#"],
  R: ["#####.", "#....#", "#....#", "#####.", "#.#...", "#..#..", "#...#.", "#....#"],
  S: [".####.", "#....#", "#.....", ".###..", "....#.", "....#.", "#....#", ".####."],
  T: ["######", "...#..", "...#..", "...#..", "...#..", "...#..", "...#..", "...#.."],
  U: ["#....#", "#....#", "#....#", "#....#", "#....#", "#....#", "#....#", ".####."],
  V: ["#....#", "#....#", "#....#", "#....#", "#....#", ".#..#.", ".#..#.", "..##.."],
  W: ["#....#", "#....#", "#....#", "#....#", "#.#.#.", "#.#.#.", "##..##", "#....#"],
  X: ["#....#", "#....#", ".#..#.", "..##..", "..##..", ".#..#.", "#....#", "#....#"],
  Y: ["#....#", "#....#", ".#..#.", "..##..", "...#..", "...#..", "...#..", "...#.."],
  Z: ["######", "....#.", "...#..", "..#...", ".#....", "#.....", "#.....", "######"],
  "0": [".####.", "#....#", "#...##", "#..#.#", "#.#..#", "##...#", "#....#", ".####."],
  "1": ["...#..", "..##..", "...#..", "...#..", "...#..", "...#..", "...#..", ".####."],
  "2": [".####.", "#....#", "....#.", "...#..", "..#...", ".#....", "#.....", "######"],
  "3": ["#####.", "....#.", "....#.", ".####.", "....#.", "....#.", "#....#", ".####."],
  "4": ["...#..", "..##..", ".#.#..", "#..#..", "######", "...#..", "...#..", "...#.."],
  "5": ["######", "#.....", "#####.", "....#.", "....#.", "....#.", "#....#", ".####."],
  "6": [".####.", "#....#", "#.....", "#####.", "#....#", "#....#", "#....#", ".####."],
  "7": ["######", "....#.", "...#..", "...#..", "..#...", "..#...", "..#...", "..#..."],
  "8": [".####.", "#....#", "#....#", ".####.", "#....#", "#....#", "#....#", ".####."],
  "9": [".####.", "#....#", "#....#", "#....#", ".#####", "....#.", "#....#", ".####."],
  " ": ["......", "......", "......", "......", "......", "......", "......", "......"],
  "!": ["..#...", "..#...", "..#...", "..#...", "..#...", "..#...", "......", "..#..."],
  ".": ["......", "......", "......", "......", "......", "......", ".##...", ".##..."],
  ",": ["......", "......", "......", "......", "......", ".##...", ".##...", ".#...."],
  ":": ["......", ".##...", ".##...", "......", "......", ".##...", ".##...", "......"],
  ";": ["......", ".##...", ".##...", "......", "......", ".##...", ".##...", ".#...."],
  "'": ["..#...", "..#...", ".#....", "......", "......", "......", "......", "......"],
  "-": ["......", "......", "......", ".####.", "......", "......", "......", "......"],
  "/": ["....#.", "....#.", "...#..", "...#..", "..#...", "..#...", ".#....", ".#...."],
  "(": ["...##.", "..#...", ".#....", ".#....", ".#....", ".#....", "..#...", "...##."],
  ")": [".##...", "...#..", "....#.", "....#.", "....#.", "....#.", "...#..", ".##..."],
  $: ["..#...", ".####.", "#.....", ".###..", "....#.", "#....#", ".####.", "..#..."],
  "%": ["##...#", "##..#.", "....#.", "...#..", "..#...", ".#....", "#..##.", "#..##."],
  "+": ["......", "...#..", "...#..", ".#####", ".#####", "...#..", "...#..", "......"],
  "=": ["......", "......", ".####.", "......", ".####.", "......", "......", "......"],
  "&": [".###..", "#...#.", "#...#.", ".###..", "#.#.#.", "#..#..", "#...#.", ".###.."],
  '"': [".#.#..", ".#.#..", ".#.#..", "......", "......", "......", "......", "......"],
  "*": ["......", ".#.#..", ".###..", "#####.", ".###..", ".#.#..", "......", "......"],
  "#": [".#.#..", ".#.#..", "#####.", ".#.#..", ".#.#..", "#####.", ".#.#..", ".#.#.."],
  "@": [".####.", "#....#", "#.###.", "#.#.#.", "#.###.", "#.....", ".####.", "......"],
  "?": [".####.", "#....#", "....#.", "...#..", "..#...", "......", "..#...", "......"],
};
for (const [ch, rows] of Object.entries(FONT)) {
  if (rows.length !== 8 || rows.some((r) => r.length !== 6)) {
    throw new Error(`bad glyph ${ch}`);
  }
}

const ADV = 7; // advance per char, in font units
function textWidth(s: string, scale: number): number {
  if (s.length === 0) return 0;
  return s.length * ADV * scale - scale;
}
function drawGlyph(cv: Canvas, ch: string, x: number, y: number, scale: number, c: RGB): void {
  const rows = FONT[ch] ?? FONT[" "];
  for (let r = 0; r < 8; r++) {
    for (let col = 0; col < 6; col++) {
      if (rows[r][col] === "#") cv.rect(x + col * scale, y + r * scale, scale, scale, c);
    }
  }
}
function drawText(cv: Canvas, s: string, x: number, y: number, scale: number, c: RGB): void {
  // The bitmap font is capitals-only: shout everything.
  const up = s.toUpperCase();
  for (let i = 0; i < up.length; i++) {
    drawGlyph(cv, up[i], x + i * ADV * scale, y, scale, c);
  }
}
function drawTextOutline(
  cv: Canvas,
  s: string,
  x: number,
  y: number,
  scale: number,
  c: RGB,
  outline: RGB,
): void {
  const o = Math.max(1, Math.floor(scale / 2));
  const offs: Array<[number, number]> = [
    [-o, 0],
    [o, 0],
    [0, -o],
    [0, o],
    [-o, -o],
    [o, -o],
    [-o, o],
    [o, o],
  ];
  for (const [dx, dy] of offs) drawText(cv, s, x + dx, y + dy, scale, outline);
  drawText(cv, s, x, y, scale, c);
}
function drawTextCentered(cv: Canvas, s: string, cx: number, y: number, scale: number, c: RGB): void {
  drawText(cv, s, cx - Math.floor(textWidth(s, scale) / 2), y, scale, c);
}
function drawTextCenteredOutline(
  cv: Canvas,
  s: string,
  cx: number,
  y: number,
  scale: number,
  c: RGB,
  outline: RGB,
): void {
  drawTextOutline(cv, s, cx - Math.floor(textWidth(s, scale) / 2), y, scale, c, outline);
}
function wrapText(s: string, scale: number, maxW: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const trial = cur === "" ? w : cur + " " + w;
    if (textWidth(trial, scale) <= maxW) {
      cur = trial;
    } else {
      if (cur !== "") lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------- PNG
const CRC_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t.push(c >>> 0);
  }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}
function encodePng(cv: Canvas): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0; // filter: none
    cv.px.copy(raw, y * (1 + W * 4) + 1, y * W * 4, (y + 1) * W * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- layout
function drawPanel(cv: Canvas, x: number, y: number, w: number, h: number, bg: RGB): void {
  cv.rect(x, y, w, h, bg);
  cv.border(x, y, w, h, 5, BLACK);
}

function draw(): Canvas {
  const cv = new Canvas();

  // --- background: loud yellow + magenta polka dots
  cv.rect(0, 0, W, H, YELLOW);
  for (let gy = 0; gy < H; gy += 46) {
    for (let gx = (gy / 46) % 2 === 0 ? 0 : 23; gx < W; gx += 46) {
      cv.circle(gx, gy, 5, MAGENTA);
    }
  }

  // --- date strip
  cv.rect(0, 0, W, 30, BLACK);
  drawTextCentered(cv, "* SUNDAY 29 NOVEMBER 2026 *", W / 2, 7, 2, YELLOW);

  // --- masthead: rainbow letters, black outline, deliberately loud
  const mast = "THE DAILY SHOCK!";
  const rainbow: RGB[] = [RED, BLUE, GREEN, MAGENTA, ORANGE, PURPLE, CYAN];
  const mScale = 5;
  const mW = textWidth(mast, mScale);
  let mx = Math.floor((W - mW) / 2);
  const my = 48;
  for (let i = 0; i < mast.length; i++) {
    const ch = mast[i];
    if (ch !== " ") {
      const col = rainbow[i % rainbow.length];
      drawTextOutline(cv, ch, mx, my, mScale, col, BLACK);
    }
    mx += ADV * mScale;
  }
  drawTextCentered(cv, "WORLD NEWS - BUT LOUDER!!!", W / 2, 104, 2, BLACK);

  // --- BREAKING! starburst sticker, top right
  cv.star(930, 92, 78, 54, 12, RED);
  cv.star(930, 92, 70, 48, 12, YELLOW);
  cv.star(930, 92, 62, 44, 12, RED);
  drawTextCenteredOutline(cv, "BREAKING!", 930, 84, 2, YELLOW, BLACK);

  // --- LEAD: Spain (red panel, yellow border)
  drawPanel(cv, 16, 152, 992, 248, RED);
  drawText(cv, "TOP STORY!!!", 36, 166, 2, YELLOW);
  drawTextOutline(cv, "SPAIN SWINGS RIGHT!", 36, 188, 6, WHITE, BLACK);
  const sub1 = wrapText(
    "PP wins 132 seats, Vox 52 makes it kingmaker. Sanchez concedes defeat and quits as party chief. Turnout near 80% - the highest since democracy.",
    2,
    640,
  );
  sub1.forEach((ln, i) => drawText(cv, ln, 36, 252 + i * 20, 2, WHITE));
  // bar chart: PP 132 / PSOE 116 / VOX 52
  const bars: Array<[string, number, RGB, number]> = [
    ["PP", 132, YELLOW, 726],
    ["PSOE", 116, CYAN, 806],
    ["VOX", 52, LIME, 886],
  ];
  const baseY = 388;
  for (const [label, val, col, bx] of bars) {
    const hgt = Math.round((val / 132) * 100);
    cv.rect(bx, baseY - hgt, 60, hgt, col);
    cv.border(bx, baseY - hgt, 60, hgt, 2, BLACK);
    drawTextCentered(cv, String(val), bx + 30, baseY - hgt - 20, 2, WHITE);
    drawTextCentered(cv, label, bx + 30, baseY - 14, 1, BLACK);
  }

  // --- zigzag dividers
  cv.zigzag(0, W, 400, 8, 32, MAGENTA, CYAN);
  cv.zigzag(0, W, 638, 8, 32, CYAN, MAGENTA);
  cv.zigzag(0, W, 856, 8, 32, MAGENTA, CYAN);
  cv.zigzag(0, W, 948, 8, 32, CYAN, MAGENTA);

  // --- MIDDLE LEFT: Gaza (lime panel)
  drawPanel(cv, 16, 408, 486, 230, LIME);
  drawText(cv, "GAZA FORCE", 36, 424, 4, BLACK);
  drawText(cv, "GETS GO-AHEAD", 36, 460, 4, BLACK);
  const sub2 = wrapText(
    "Israel OKs a pilot intl force to disarm Hamas. Netanyahu-Eisenkot unity talks collapse.",
    2,
    400,
  );
  sub2.forEach((ln, i) => drawText(cv, ln, 36, 506 + i * 20, 2, BLACK));
  // flag pictogram: pole + green flag + white star
  cv.thickLine(452, 560, 452, 626, 4, BLACK);
  cv.rect(452, 560, 44, 30, GREEN);
  cv.border(452, 560, 44, 30, 2, BLACK);
  cv.star(474, 575, 9, 4, 5, WHITE);

  // --- MIDDLE RIGHT: Hormuz (orange panel)
  drawPanel(cv, 522, 408, 486, 230, ORANGE);
  drawText(cv, "US SINKS IRAN", 542, 424, 4, BLACK);
  drawText(cv, "SEA DRONE", 542, 460, 4, BLACK);
  const sub3 = wrapText(
    "CENTCOM blows up an IRGC drone laying mines in Hormuz. Rial hits 3m per dollar.",
    2,
    400,
  );
  sub3.forEach((ln, i) => drawText(cv, ln, 542, 506 + i * 20, 2, BLACK));
  // drone pictogram: body + 4 arms + 4 rotors
  const dx = 940;
  const dy = 596;
  cv.rect(dx - 16, dy - 7, 32, 14, BLACK);
  cv.thickLine(dx - 16, dy, dx - 38, dy - 18, 3, BLACK);
  cv.thickLine(dx + 16, dy, dx + 38, dy - 18, 3, BLACK);
  cv.thickLine(dx - 16, dy, dx - 38, dy + 18, 3, BLACK);
  cv.thickLine(dx + 16, dy, dx + 38, dy + 18, 3, BLACK);
  for (const [rx, ry] of [
    [dx - 38, dy - 18],
    [dx + 38, dy - 18],
    [dx - 38, dy + 18],
    [dx + 38, dy + 18],
  ] as Array<[number, number]>) {
    cv.circle(rx, ry, 9, WHITE);
    cv.circle(rx, ry, 4, BLACK);
  }
  cv.circle(dx, dy, 3, RED);

  // --- LOWER LEFT: LA quake (purple panel)
  drawPanel(cv, 16, 646, 486, 210, PURPLE);
  drawTextOutline(cv, "LA SHAKEN BY", 36, 662, 4, WHITE, BLACK);
  drawTextOutline(cv, "5.0 QUAKE", 36, 698, 4, WHITE, BLACK);
  const sub4 = wrapText(
    "Strongest LA-area quake since 2014 rattles the coast off Manhattan Beach. 90+ aftershocks.",
    2,
    400,
  );
  sub4.forEach((ln, i) => drawText(cv, ln, 36, 744 + i * 20, 2, WHITE));
  // crack zigzag across the bottom + tilted building
  cv.thickLine(30, 836, 120, 822, 3, BLACK);
  cv.thickLine(120, 822, 210, 838, 3, BLACK);
  cv.thickLine(210, 838, 300, 820, 3, BLACK);
  cv.thickLine(300, 820, 390, 836, 3, BLACK);
  cv.thickLine(390, 836, 488, 824, 3, BLACK);
  cv.poly(
    [
      [430, 800],
      [486, 792],
      [490, 838],
      [434, 842],
    ],
    WHITE,
  );
  cv.rect(446, 806, 8, 8, BLACK);
  cv.rect(464, 802, 8, 8, BLACK);

  // --- LOWER RIGHT: Taiwan (cyan panel)
  drawPanel(cv, 522, 646, 486, 210, CYAN);
  drawText(cv, "TAIWAN: DPP", 542, 662, 4, BLACK);
  drawText(cv, "SURGE!", 542, 698, 4, BLACK);
  const sub5 = wrapText(
    "Ruling party doubles to 10 of 22 local seats. China repeats its reunification line.",
    2,
    400,
  );
  sub5.forEach((ln, i) => drawText(cv, ln, 542, 744 + i * 20, 2, BLACK));
  // Taiwan flag pictogram
  cv.rect(906, 786, 84, 52, RED);
  cv.border(906, 786, 84, 52, 2, BLACK);
  cv.rect(906, 786, 42, 26, BLUE);
  cv.circle(927, 799, 9, WHITE);
  for (let a = 0; a < 12; a++) {
    const ang = (Math.PI * a) / 6;
    cv.line(
      927 + Math.round(10 * Math.cos(ang)),
      799 + Math.round(10 * Math.sin(ang)),
      927 + Math.round(13 * Math.cos(ang)),
      799 + Math.round(13 * Math.sin(ang)),
      WHITE,
    );
  }

  // --- ALASKA QUAKE panel (pink): the day's biggest shake, promoted
  // from the ticker after the mock duel flagged burying a 7.4 while
  // headlining a 5.0 a bad editorial call.
  drawPanel(cv, 16, 864, 992, 84, PINK);
  // tsunami wave pictogram, left: island + three wave lines
  cv.poly(
    [
      [58, 936],
      [80, 900],
      [102, 936],
    ],
    GREEN,
  );
  cv.thickLine(48, 912, 66, 906, 3, BLUE);
  cv.thickLine(66, 906, 84, 912, 3, BLUE);
  cv.thickLine(84, 912, 102, 906, 3, BLUE);
  cv.thickLine(102, 906, 116, 912, 3, BLUE);
  cv.thickLine(48, 926, 66, 920, 3, BLUE);
  cv.thickLine(66, 920, 84, 926, 3, BLUE);
  cv.thickLine(84, 926, 102, 920, 3, BLUE);
  cv.thickLine(102, 920, 116, 926, 3, BLUE);
  drawTextCentered(cv, "MASSIVE QUAKE OFF ALASKA!", W / 2 + 40, 876, 3, BLACK);
  drawTextCentered(cv, "7.4 quake off the Aleutians triggers a tsunami warning.", W / 2 + 40, 912, 2, BLACK);
  // WOW! starburst, right
  cv.star(948, 906, 40, 28, 10, YELLOW);
  cv.star(948, 906, 34, 24, 10, RED);
  drawTextCentered(cv, "WOW!", 948, 899, 1, YELLOW);

  // --- ticker strip
  cv.rect(0, 956, W, 68, BLACK);
  drawTextCentered(cv, "BLACK FRIDAY $13.1BN +++ SWISS EASE ARMS EXPORTS", W / 2, 966, 2, YELLOW);
  drawTextCentered(cv, "MIKE LOVE DIES AT 85 +++ KIM TO VISIT CHINA", W / 2, 992, 2, YELLOW);

  return cv;
}

// ---------------------------------------------------------------- main
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "out";
fs.mkdirSync(outDir, { recursive: true });
const png = encodePng(draw());
const outPath = path.join(outDir, "entry.png");
fs.writeFileSync(outPath, png);
const sha = crypto.createHash("sha256").update(png).digest("hex");
console.log(`wrote ${outPath} (${png.length} bytes, sha256 ${sha})`);
