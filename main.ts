// WORLD NEWS OF THE DAY — Sunday 29 November 2026, as a 1950-style
// editorial news map. Anatomy like the 1950 "WORLD NEWS OF THE WEEK"
// reference: a world map with numbered callouts on top, neat editorial
// columns below, one infographic panel in the middle. Neat, not loud:
// cream newsprint, muted land colours, one red accent. Stronger visual
// storytelling: the map IS the story index (numbers on the map match the
// numbered stories below), a 3D bar chart for the Spain result, shaded
// relief continents, beveled callout badges, an isometric ballot box.
// The news itself is real and verified (same six stories as v2, sources
// named under every story). Everything is drawn from scratch with a
// hand-made bitmap font and a hand-written PNG encoder.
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
const INK: RGB = [26, 26, 26];
const PAPER: RGB = [245, 239, 221];
const PAPER_DARK: RGB = [232, 224, 200];
const SEA: RGB = [211, 228, 218];
const SEA_TOP: RGB = [224, 236, 228];
const GRID: RGB = [168, 191, 178];
const RULE_GREY: RGB = [160, 150, 130];
const YELLOW: RGB = [255, 230, 0];
// Muted 1950 news-map land colours.
const LAND_NA: RGB = [127, 166, 99];
const LAND_SA: RGB = [217, 180, 74];
const LAND_AF: RGB = [217, 140, 74];
const LAND_EU: RGB = [198, 93, 78];
const LAND_AS: RGB = [142, 124, 195];
const LAND_AU: RGB = [198, 93, 78];
const LAND_GL: RGB = [185, 196, 168];
const ACCENT: RGB = [176, 58, 46];
// Party colours for the Spain seats chart.
const PP_BLUE: RGB = [46, 90, 136];
const PSOE_RED: RGB = [192, 57, 43];
const VOX_GREEN: RGB = [39, 174, 96];
const OTH_GREY: RGB = [128, 128, 128];

function lighten(c: RGB, f: number): RGB {
  return [0, 1, 2].map((i) => Math.round(c[i] + (255 - c[i]) * f)) as RGB;
}
function shade(c: RGB, f: number): RGB {
  return [0, 1, 2].map((i) => Math.round(c[i] * (1 - f))) as RGB;
}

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
  vGrad(x: number, y: number, w: number, h: number, cTop: RGB, cBottom: RGB): void {
    for (let yy = 0; yy < h; yy++) {
      const t = h <= 1 ? 0 : yy / (h - 1);
      const c: RGB = [0, 1, 2].map((i) => Math.round(cTop[i] + (cBottom[i] - cTop[i]) * t)) as RGB;
      this.rect(x, y + yy, w, 1, c);
    }
  }
  shadedPoly(points: Array<[number, number]>, cTop: RGB, cBottom: RGB): void {
    // scanline fill, colour lerped top-to-bottom: cheap relief shading.
    let minY = H;
    let maxY = 0;
    for (const [, y] of points) {
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const span = Math.max(1, maxY - minY);
    for (let y = Math.max(0, minY); y <= Math.min(H - 1, maxY); y++) {
      const t = (y - minY) / span;
      const c: RGB = [0, 1, 2].map((i) => Math.round(cTop[i] + (cBottom[i] - cTop[i]) * t)) as RGB;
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
  strokePoly(points: Array<[number, number]>, c: RGB): void {
    for (let i = 0; i < points.length; i++) {
      const [x0, y0] = points[i];
      const [x1, y1] = points[(i + 1) % points.length];
      this.line(x0, y0, x1, y1, c);
    }
  }
  bar3D(x: number, yBase: number, w: number, h: number, d: number, cF: RGB, cT: RGB, cS: RGB): void {
    // extruded 3D bar: front face + lighter top + darker side.
    this.poly(
      [
        [x + w, yBase - h],
        [x + w + d, yBase - h - d],
        [x + w + d, yBase - d],
        [x + w, yBase],
      ],
      cS,
    );
    this.poly(
      [
        [x, yBase - h],
        [x + d, yBase - h - d],
        [x + w + d, yBase - h - d],
        [x + w, yBase - h],
      ],
      cT,
    );
    this.rect(x, yBase - h, w, h, cF);
    this.border(x, yBase - h, w, h, 1, INK);
    this.line(x, yBase - h, x + d, yBase - h - d, INK);
    this.line(x + w, yBase - h, x + w + d, yBase - h - d, INK);
    this.line(x + d, yBase - h - d, x + w + d, yBase - h - d, INK);
    this.line(x + w + d, yBase - h - d, x + w + d, yBase - d, INK);
  }
  isoBox(x: number, yBase: number, s: number, cF: RGB, cT: RGB, cS: RGB): void {
    // small isometric cube (ballot box): front + top + side.
    const d = Math.round(s * 0.45);
    this.poly(
      [
        [x + s, yBase - s],
        [x + s + d, yBase - s - d],
        [x + s + d, yBase - d],
        [x + s, yBase],
      ],
      cS,
    );
    this.poly(
      [
        [x, yBase - s],
        [x + d, yBase - s - d],
        [x + s + d, yBase - s - d],
        [x + s, yBase - s],
      ],
      cT,
    );
    this.rect(x, yBase - s, s, s, cF);
    this.border(x, yBase - s, s, s, 1, INK);
    // ballot slot across the top face
    const cx = x + Math.round((s + d) / 2);
    const cy = yBase - s - Math.round(d / 2);
    this.thickLine(cx - 9, cy, cx + 9, cy, 2, INK);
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
  "2": [".####.", "....#.", "....#.", ".####.", "#.....", "#.....", "#.....", "######"],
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

// ---------------------------------------------------------------- map data
// Simplified continent outlines in [lon, lat] (equirectangular).
const NA: Array<[number, number]> = [[-168,66],[-162,60],[-155,58],[-150,61],[-140,60],[-135,57],[-130,54],[-127,50],[-124,44],[-122,38],[-118,33],[-112,29],[-108,25],[-104,21],[-98,17],[-94,17],[-90,14],[-86,12],[-83,9],[-80,8],[-78,8],[-81,12],[-84,16],[-87,21],[-90,21],[-92,19],[-95,19],[-97,17],[-97,22],[-95,28],[-90,29],[-85,30],[-81,26],[-80,31],[-76,35],[-75,38],[-73,41],[-70,43],[-67,45],[-64,44],[-60,46],[-55,51],[-58,55],[-63,58],[-68,58],[-72,61],[-77,62],[-82,64],[-88,65],[-93,66],[-97,68],[-105,68],[-115,69],[-125,70],[-135,69],[-145,70],[-155,71],[-163,69],[-168,66]];
const GL: Array<[number, number]> = [[-56,64],[-50,60],[-43,60],[-40,64],[-33,68],[-25,70],[-21,73],[-24,76],[-32,78],[-45,77],[-55,75],[-58,70],[-56,64]];
const SA: Array<[number, number]> = [[-79,9],[-77,4],[-80,-3],[-81,-6],[-78,-11],[-73,-17],[-70,-22],[-70,-29],[-72,-36],[-73,-43],[-74,-50],[-70,-54],[-66,-55],[-68,-50],[-65,-45],[-62,-40],[-58,-34],[-52,-32],[-48,-27],[-41,-22],[-39,-16],[-35,-9],[-35,-6],[-40,-3],[-44,-2],[-50,0],[-54,2],[-58,6],[-62,9],[-67,11],[-72,12],[-76,10],[-79,9]];
const AF: Array<[number, number]> = [[-17,15],[-17,21],[-15,27],[-10,30],[-6,33],[-2,35],[10,37],[11,34],[20,32],[30,31],[32,31],[35,28],[37,22],[39,18],[43,12],[48,11],[51,12],[44,10],[41,3],[40,-4],[40,-10],[37,-17],[35,-22],[32,-26],[28,-33],[20,-35],[17,-32],[15,-27],[13,-18],[12,-10],[13,-5],[9,4],[4,6],[-8,5],[-13,8],[-17,12],[-17,15]];
const EU: Array<[number, number]> = [[-10,37],[-9,43],[-2,44],[-2,48],[-5,48],[-2,50],[2,51],[5,53],[8,57],[10,59],[6,60],[5,62],[12,64],[18,66],[25,68],[30,70],[40,68],[44,66],[40,62],[30,60],[24,59],[21,55],[19,54],[14,54],[8,54],[8,57],[5,58],[3,54],[0,53],[-3,51],[-5,50],[-10,44],[-10,37]];
const UK: Array<[number, number]> = [[-5,50],[-3,53],[-5,56],[-3,58],[-1,57],[0,53],[-5,50]];
const AS: Array<[number, number]> = [[30,36],[35,36],[42,38],[44,42],[48,44],[40,47],[35,50],[40,52],[45,55],[50,58],[55,60],[60,62],[65,66],[70,68],[75,70],[80,72],[90,74],[100,76],[110,74],[120,73],[130,72],[140,72],[150,70],[158,68],[162,64],[170,66],[178,65],[178,62],[170,60],[162,60],[158,56],[156,52],[150,50],[142,50],[140,44],[135,43],[130,42],[127,40],[126,38],[122,38],[120,34],[122,30],[120,27],[118,25],[114,22],[110,20],[108,18],[106,10],[105,8],[103,6],[101,8],[99,10],[97,15],[95,16],[92,21],[90,22],[88,22],[86,20],[84,18],[82,17],[80,15],[80,13],[77,10],[76,8],[74,12],[72,18],[70,20],[66,25],[62,25],[58,25],[56,26],[54,26],[52,24],[50,26],[48,24],[46,22],[44,20],[42,18],[40,20],[38,24],[36,28],[35,31],[34,33],[33,36],[30,36]];
const JP: Array<[number, number]> = [[130,31],[132,33],[135,34],[137,35],[139,36],[140,38],[141,40],[142,42],[144,44],[141,43],[139,40],[137,37],[134,35],[131,33],[130,31]];
const ID: Array<[number, number]> = [[95,5],[98,3],[100,0],[104,-2],[106,-6],[110,-7],[114,-8],[119,-9],[120,-10],[115,-8],[110,-7],[105,-5],[100,-1],[97,3],[95,5]];
const NG: Array<[number, number]> = [[131,-1],[136,-2],[141,-3],[146,-6],[150,-9],[146,-8],[141,-7],[136,-4],[131,-1]];
const AU: Array<[number, number]> = [[114,-22],[113,-26],[115,-32],[118,-35],[124,-33],[129,-32],[132,-32],[135,-35],[138,-35],[140,-38],[145,-38],[150,-37],[153,-32],[153,-27],[150,-23],[146,-19],[142,-15],[142,-11],[137,-12],[135,-15],[132,-12],[130,-13],[126,-14],[122,-17],[118,-20],[114,-22]];
const NZ: Array<[number, number]> = [[167,-45],[170,-42],[174,-39],[176,-38],[173,-41],[169,-44],[167,-45]];

function drawBadge(cv: Canvas, x: number, y: number, n: number): void {
  // numbered callout badge with a drop shadow: beveled, 3D.
  cv.circle(x + 2, y + 2, 12, RULE_GREY);
  cv.circle(x, y, 12, INK);
  cv.circle(x, y, 10, WHITE);
  drawTextCentered(cv, String(n), x, y - 4, 1, INK);
}

function drawStory(cv: Canvas, x: number, y: number, w: number, num: number, headline: string, body: string, source: string): number {
  // one numbered editorial item: red number chip, headline, body, source.
  cv.rect(x, y, 22, 22, ACCENT);
  drawTextCentered(cv, String(num), x + 11, y + 3, 2, WHITE);
  const hl = wrapText(headline, 2, w - 30);
  hl.forEach((ln, i) => drawText(cv, ln, x + 30, y + i * 18, 2, INK));
  let cy = y + hl.length * 18 + 6;
  const bl = wrapText(body, 1, w);
  bl.forEach((ln, i) => drawText(cv, ln, x, cy + i * 11, 1, INK));
  cy += bl.length * 11 + 4;
  drawText(cv, "SOURCE: " + source, x, cy, 1, ACCENT);
  return cy + 14;
}

// ---------------------------------------------------------------- layout
function draw(): Canvas {
  const cv = new Canvas();

  // --- paper + double frame
  cv.rect(0, 0, W, H, PAPER);
  cv.border(8, 8, W - 16, H - 16, 3, INK);
  cv.border(14, 14, W - 28, H - 28, 1, INK);

  // --- masthead
  drawTextCentered(cv, "WORLD NEWS OF THE DAY", W / 2, 26, 4, INK);
  cv.rect(24, 74, W - 48, 2, INK);
  cv.rect(24, 79, W - 48, 1, INK);
  drawText(cv, "SUNDAY, NOVEMBER 29, 2026", 24, 90, 2, INK);
  drawText(cv, "VOL. 1 - NO. 29", W - 24 - textWidth("VOL. 1 - NO. 29", 2), 90, 2, INK);

  // --- world map (equirectangular, lon -180..180, lat 80..-60)
  const MX = 24;
  const MY = 112;
  const MW = 976;
  const MH = 424;
  cv.rect(MX + 5, MY + 5, MW, MH, [200, 192, 170]);
  cv.vGrad(MX, MY, MW, MH, SEA_TOP, SEA);
  for (let lon = -150; lon <= 150; lon += 30) {
    const gx = MX + Math.round(((lon + 180) / 360) * MW);
    cv.line(gx, MY, gx, MY + MH, GRID);
  }
  for (let lat = 60; lat >= -60; lat -= 30) {
    const gy = MY + Math.round(((80 - lat) / 140) * MH);
    cv.line(MX, gy, MX + MW, gy, GRID);
  }
  const proj = (lon: number, lat: number): [number, number] => [
    MX + Math.round(((lon + 180) / 360) * MW),
    MY + Math.round(((80 - lat) / 140) * MH),
  ];
  const land = (pts: Array<[number, number]>, base: RGB): void => {
    const px = pts.map(([lo, la]) => proj(lo, la));
    cv.shadedPoly(px, lighten(base, 0.35), base);
    cv.strokePoly(px, INK);
  };
  land(NA, LAND_NA);
  land(GL, LAND_GL);
  land(SA, LAND_SA);
  land(AF, LAND_AF);
  land(EU, LAND_EU);
  land(UK, LAND_EU);
  land(AS, LAND_AS);
  land(JP, LAND_AS);
  land(ID, LAND_NA);
  land(NG, LAND_NA);
  land(AU, LAND_AU);
  land(NZ, LAND_AU);
  cv.border(MX, MY, MW, MH, 3, INK);

  // --- numbered callouts: dot on the spot, badge + label, leader line
  const callout = (lon: number, lat: number, bx: number, by: number, n: number, label: string, lx: number, ly: number): void => {
    const [dx, dy] = proj(lon, lat);
    cv.thickLine(bx, by, dx, dy, 2, INK);
    cv.circle(dx, dy, 5, INK);
    cv.circle(dx, dy, 3, ACCENT);
    drawBadge(cv, bx, by, n);
    drawText(cv, label, lx, ly, 1, INK);
  };
  callout(-3.7, 40.4, 502, 196, 1, "MADRID", 518, 192);
  callout(34.5, 31.5, 646, 232, 2, "GAZA", 662, 228);
  callout(56.5, 26.6, 700, 302, 3, "HORMUZ", 716, 298);
  callout(-118.2, 34.1, 148, 218, 4, "LOS ANGELES", 58, 214);
  callout(121.6, 25.0, 884, 246, 5, "TAIPEI", 900, 242);
  callout(-170, 52, 86, 172, 6, "ALEUTIANS", 102, 168);

  // --- compass rose in the open South Pacific
  cv.circle(132, 445, 16, INK);
  cv.circle(132, 445, 14, PAPER);
  cv.poly([[132, 433], [127, 451], [132, 447], [137, 451]], INK);
  drawTextCentered(cv, "N", 132, 419, 1, INK);
  // map credit
  drawText(cv, "NEWS MAP OF THE DAY", 30, 516, 1, INK);

  // --- rule under the map + column dividers
  cv.rect(24, 548, W - 48, 2, INK);
  cv.line(352, 556, 352, 872, RULE_GREY);
  cv.line(672, 556, 672, 872, RULE_GREY);

  // --- COLUMN A: Spain + Gaza
  let endA = drawStory(cv, 24, 576, 320, 1, "SPAIN SWINGS RIGHT",
    "PP wins 132 seats, Vox 52 makes it kingmaker. Sanchez concedes defeat and quits as party chief. Turnout near 80%, the highest since democracy.",
    "LE MONDE - CNN - BBC");
  endA = drawStory(cv, 24, endA + 18, 320, 2, "GAZA FORCE GETS GO-AHEAD",
    "Israel OKs a pilot intl force to disarm Hamas. Netanyahu-Eisenkot unity talks collapse. The force would police a truce and guard aid.",
    "ISRAEL MFA - SCMP - WAPO");
  // about-this-map box, fills the column foot
  cv.rect(24, 806, 320, 66, PAPER_DARK);
  cv.border(24, 806, 320, 66, 1, INK);
  drawText(cv, "ABOUT THIS MAP", 32, 814, 1, ACCENT);
  drawText(cv, "NUMBERS ON THE MAP MATCH THE", 32, 830, 1, INK);
  drawText(cv, "STORIES BELOW. SOURCES ARE", 32, 842, 1, INK);
  drawText(cv, "NAMED UNDER EACH STORY.", 32, 854, 1, INK);

  // --- COLUMN B: Spain seats chart (3D) + Hormuz
  cv.rect(360, 576, 304, 200, PAPER_DARK);
  cv.border(360, 576, 304, 200, 2, INK);
  drawText(cv, "SPAIN DECIDES", 372, 586, 2, INK);
  drawText(cv, "SEATS IN CONGRESS - 350 TOTAL", 372, 610, 1, INK);
  cv.isoBox(622, 612, 22, PP_BLUE, lighten(PP_BLUE, 0.4), shade(PP_BLUE, 0.3));
  const chartBase = 758;
  const chartBars: Array<[string, number, RGB]> = [
    ["PP", 132, PP_BLUE],
    ["PSOE", 116, PSOE_RED],
    ["VOX", 52, VOX_GREEN],
    ["OTHERS", 50, OTH_GREY],
  ];
  chartBars.forEach(([label, val, col], i) => {
    const bx = 388 + i * 68;
    const hgt = Math.round((val / 132) * 118);
    cv.bar3D(bx, chartBase, 44, hgt, 10, col, lighten(col, 0.4), shade(col, 0.3));
    drawTextCentered(cv, String(val), bx + 22, chartBase - hgt + 6, 2, WHITE);
    drawTextCentered(cv, label, bx + 22, chartBase + 6, 1, INK);
  });
  cv.line(372, chartBase, 652, chartBase, INK);
  drawStory(cv, 360, 792, 304, 3, "US SINKS IRAN SEA DRONE",
    "CENTCOM destroys an IRGC drone laying mines in Hormuz. Rial hits 3m per dollar.",
    "CENTCOM - AL ARABIYA");

  // --- COLUMN C: LA quake + Taiwan
  let endC = drawStory(cv, 680, 576, 320, 4, "LA SHAKEN BY 5.0 QUAKE",
    "Strongest LA-area quake since 2014 rattles the coast off Manhattan Beach. 90+ aftershocks.",
    "ABC7");
  endC = drawStory(cv, 680, endC + 18, 320, 5, "TAIWAN: DPP SURGE!",
    "Ruling party doubles to 10 of 22 local seats. China repeats its reunification line.",
    "AP");
  // by-the-numbers mini panel, fills the column foot
  cv.rect(680, 772, 320, 100, PAPER_DARK);
  cv.border(680, 772, 320, 100, 1, INK);
  drawText(cv, "BY THE NUMBERS", 692, 782, 1, ACCENT);
  const stats: Array<[string, string]> = [
    ["90+", "AFTERSHOCKS OFF LA"],
    ["80%", "TURNOUT IN SPAIN"],
    ["10/22", "SEATS FOR THE DPP"],
  ];
  stats.forEach(([num, label], i) => {
    const sy = 800 + i * 22;
    drawText(cv, num, 692, sy, 2, ACCENT);
    drawText(cv, label, 692 + 70, sy + 3, 1, INK);
  });

  // --- ALASKA strip, full width: the day's biggest shake
  cv.rect(24, 884, 976, 56, PAPER_DARK);
  cv.border(24, 884, 976, 56, 2, INK);
  cv.rect(36, 896, 22, 22, ACCENT);
  drawTextCentered(cv, "6", 47, 899, 2, WHITE);
  drawText(cv, "MASSIVE QUAKE OFF ALASKA!", 66, 899, 2, INK);
  drawText(cv, "7.4 quake off the Aleutians triggers a tsunami warning. SOURCE: NEWSWEEK", 66, 922, 1, INK);
  // wave pictogram, right: island + three wave lines
  cv.poly([[916, 932], [934, 902], [952, 932]], LAND_NA);
  cv.thickLine(906, 910, 922, 904, 3, PP_BLUE);
  cv.thickLine(922, 904, 938, 910, 3, PP_BLUE);
  cv.thickLine(938, 910, 954, 904, 3, PP_BLUE);
  cv.thickLine(954, 904, 968, 910, 3, PP_BLUE);
  cv.thickLine(906, 924, 922, 918, 3, PP_BLUE);
  cv.thickLine(922, 918, 938, 924, 3, PP_BLUE);
  cv.thickLine(938, 924, 954, 918, 3, PP_BLUE);
  cv.thickLine(954, 918, 968, 924, 3, PP_BLUE);

  // --- sources line
  drawTextCentered(cv, "SOURCES: LE MONDE, CNN, BBC, AP, CENTCOM, AL ARABIYA, ABC7, NEWSWEEK", W / 2, 946, 1, ACCENT);

  // --- ticker strip (inside the frame)
  cv.rect(16, 956, 992, 60, BLACK);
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
