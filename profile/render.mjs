import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data', 'github.json');
const CARDS_DIR = path.join(__dirname, 'cards');
const README_PATH = path.join(ROOT, 'README.md');

const FONT_REGULAR_PATH = path.join(
  ROOT,
  'node_modules',
  '@fontsource',
  'jetbrains-mono',
  'files',
  'jetbrains-mono-latin-400-normal.woff2',
);
const FONT_BOLD_PATH = path.join(
  ROOT,
  'node_modules',
  '@fontsource',
  'jetbrains-mono',
  'files',
  'jetbrains-mono-latin-700-normal.woff2',
);

let fontRegularBuf = null;
let fontBoldBuf = null;

async function loadFonts() {
  fontRegularBuf = await fs.readFile(FONT_REGULAR_PATH);
  fontBoldBuf = await fs.readFile(FONT_BOLD_PATH);
}

async function fontFaceCss(textUsed, includeBold = true) {
  const uniqueChars = Array.from(new Set(textUsed + ' ')).join('');
  const regSub = await subsetFont(fontRegularBuf, uniqueChars, { targetFormat: 'woff2' });
  let css = `@font-face{font-family:'JBMono';font-weight:400;font-style:normal;font-display:block;src:url('data:font/woff2;base64,${regSub.toString('base64')}') format('woff2');}`;
  if (includeBold) {
    const boldSub = await subsetFont(fontBoldBuf, uniqueChars, { targetFormat: 'woff2' });
    css += `@font-face{font-family:'JBMono';font-weight:700;font-style:normal;font-display:block;src:url('data:font/woff2;base64,${boldSub.toString('base64')}') format('woff2');}`;
  }
  return css;
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shortHash(text) {
  return crypto.createHash('sha1').update(String(text)).digest('hex').slice(0, 7);
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function formatShortDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function formatRange(start, end) {
  if (!start || !end) return 'No active streak';
  if (start === end) return formatShortDate(start);
  return `${formatShortDate(start)} – ${formatShortDate(end)}`;
}

function wrapText(text, maxChars, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (next.length <= maxChars) {
      line = next;
    } else {
      if (line) lines.push(line);
      line = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines) {
    const consumed = lines.join(' ').length;
    if (consumed < String(text || '').trim().length && lines[maxLines - 1].length > 3) {
      lines[maxLines - 1] = lines[maxLines - 1].slice(0, maxChars - 1).trimEnd() + '…';
    }
  }
  return lines;
}

// 5x7 pixel font bitmaps (each row is 5 bits, MSB left)
const PIXEL_FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '01010', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  6: ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

// Simple-icons lookup with fallback line icons
const FALLBACK_ICONS = {
  css3: `<path d="M4 3h16l-1.5 14L12 21l-6.5-4L4 3zm3.8 4.5l.2 2h7.6l-.3 2.5-3.3 1-3.3-1-.2-1.5H6.6l.4 3 5 1.7 5-1.7.7-7H7.8z" fill="none" stroke="CURRENT" stroke-width="1.6" stroke-linejoin="round"/>`,
  linkedin: `<path d="M4 6a2 2 0 1 1 4 0 2 2 0 0 1-4 0zM4.5 10h3v10h-3zM10.5 10h2.8v1.5h.1a3.2 3.2 0 0 1 2.9-1.6c3 0 3.7 2 3.7 4.5V20h-3v-4.9c0-1.2 0-2.6-1.6-2.6s-1.9 1.2-1.9 2.5V20h-3V10z" fill="CURRENT"/>`,
  email: `<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="CURRENT" stroke-width="1.8"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5" fill="none" stroke="CURRENT" stroke-width="1.8" stroke-linejoin="round"/>`,
  code: `<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14" fill="none" stroke="CURRENT" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
};

function getIconSvgInner(slug, color) {
  const key = 'si' + slug.charAt(0).toUpperCase() + slug.slice(1).toLowerCase();
  const si = simpleIcons[key];
  if (si && si.path) {
    return `<path d="${si.path}" fill="${color}"/>`;
  }
  const normalized = slug.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (normalized === 'linkedin') return FALLBACK_ICONS.linkedin.replaceAll('CURRENT', color);
  if (normalized === 'css3' || normalized === 'css') return FALLBACK_ICONS.css3.replaceAll('CURRENT', color);
  if (normalized === 'email' || normalized === 'mail') return FALLBACK_ICONS.email.replaceAll('CURRENT', color);
  // Also try linear search on simpleIcons by slug
  for (const k of Object.keys(simpleIcons)) {
    if (k.startsWith('si') && simpleIcons[k]?.slug === slug.toLowerCase()) {
      return `<path d="${simpleIcons[k].path}" fill="${color}"/>`;
    }
  }
  return FALLBACK_ICONS.code.replaceAll('CURRENT', color);
}

// Generate deterministic sample data clearly flagged as sample
function createSampleData() {
  const rand = seededRand(20261225);
  const weeks = [];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  // Align start to Sunday 52 weeks ago
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - 364 - start.getUTCDay());

  let total = 0;
  let longest = { count: 0, start: null, end: null };
  let run = { count: 0, start: null, end: null };
  const allDays = [];

  for (let w = 0; w < 53; w++) {
    const contributionDays = [];
    for (let d = 0; d < 7; d++) {
      const cur = new Date(start);
      cur.setUTCDate(start.getUTCDate() + w * 7 + d);
      if (cur > today) break;
      const iso = cur.toISOString().slice(0, 10);
      // Create a realistic sample streak window around weeks 20-23
      const inHighlightStreak = w >= 19 && w <= 22 && !(w === 22 && d > 5);
      const r = rand();
      let count = 0;
      if (inHighlightStreak) {
        count = 2 + Math.floor(r * 9);
      } else if (r > 0.38) {
        count = 1 + Math.floor(rand() * rand() * 12);
      }
      const level =
        count === 0
          ? 'NONE'
          : count <= 2
            ? 'FIRST_QUARTILE'
            : count <= 5
              ? 'SECOND_QUARTILE'
              : count <= 8
                ? 'THIRD_QUARTILE'
                : 'FOURTH_QUARTILE';
      contributionDays.push({ date: iso, contributionCount: count, contributionLevel: level });
      allDays.push({ date: iso, contributionCount: count });
      total += count;
      if (count > 0) {
        if (run.count === 0) run.start = iso;
        run.count += 1;
        run.end = iso;
        if (run.count > longest.count) longest = { ...run };
      } else {
        run = { count: 0, start: null, end: null };
      }
    }
    if (contributionDays.length > 0) weeks.push({ contributionDays });
  }

  let current = { count: 0, start: null, end: null };
  let idx = allDays.length - 1;
  while (idx >= 0 && allDays[idx].contributionCount > 0) {
    if (current.count === 0) current.end = allDays[idx].date;
    current.start = allDays[idx].date;
    current.count += 1;
    idx -= 1;
  }

  return {
    sample: true,
    followers: 42,
    stats: {
      commits: 412,
      prs: 28,
      issues: 14,
      stars: 19,
      repos: 16,
    },
    languages: [
      { name: 'TypeScript', size: 42000, color: '#3178C6' },
      { name: 'JavaScript', size: 28000, color: '#F7DF1E' },
      { name: 'CSS', size: 15000, color: '#663399' },
      { name: 'Python', size: 10000, color: '#3776AB' },
      { name: 'HTML', size: 5000, color: '#E34F26' },
    ],
    calendar: { totalContributions: total, weeks },
    streaks: { current, longest },
  };
}

async function loadGithubData() {
  try {
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && parsed.calendar && parsed.stats) {
      return { ...parsed, sample: false };
    }
  } catch {
    // Missing or invalid data file -> use sample data
  }
  return createSampleData();
}

// Compute 40x40 face mosaic brightness values (0..6) or -1 for plain background
async function buildFaceGrid(config) {
  const avatarPath = path.resolve(ROOT, config.avatar || 'profile/avatar.jpg');
  const meta = await sharp(avatarPath).metadata();
  const cropCfg = config.avatarCrop || { left: 0.19, top: 0.08, size: 0.68 };
  const side = Math.min(meta.width, meta.height);
  const cropSize = Math.round(side * cropCfg.size);
  const left = Math.max(0, Math.min(meta.width - cropSize, Math.round(meta.width * cropCfg.left)));
  const top = Math.max(0, Math.min(meta.height - cropSize, Math.round(meta.height * cropCfg.top)));

  const N = 40;
  const { data } = await sharp(avatarPath)
    .extract({ left, top, width: cropSize, height: cropSize })
    .resize(N, N, { fit: 'cover' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const channels = data.length / (N * N);
  const pixels = [];
  for (let i = 0; i < N * N; i++) {
    const r = data[i * channels];
    const g = data[i * channels + 1];
    const b = data[i * channels + 2];
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    pixels.push({ r, g, b, luma, sat, bg: false });
  }

  // Flood-fill plain background starting from edges (white outer + soft beige/neutral backdrop)
  const visited = new Uint8Array(N * N);
  const stack = [];
  const isBackdrop = (p) => {
    const isNearWhite = p.luma > 240 && p.sat < 0.12;
    const isNeutralLight = p.luma > 188 && p.sat < 0.19;
    return isNearWhite || isNeutralLight;
  };
  for (let x = 0; x < N; x++) {
    stack.push(x, (N - 1) * N + x);
  }
  for (let y = 0; y < N; y++) {
    stack.push(y * N, y * N + (N - 1));
  }
  while (stack.length > 0) {
    const idx = stack.pop();
    if (visited[idx]) continue;
    visited[idx] = 1;
    const p = pixels[idx];
    if (!isBackdrop(p)) continue;
    p.bg = true;
    const x = idx % N;
    const y = Math.floor(idx / N);
    if (x > 0) stack.push(idx - 1);
    if (x < N - 1) stack.push(idx + 1);
    if (y > 0) stack.push(idx - N);
    if (y < N - 1) stack.push(idx + N);
  }

  // Map non-background pixels to 0..6 using percentile-aware normalization
  const lumas = pixels.filter((p) => !p.bg).map((p) => p.luma).sort((a, b) => a - b);
  const minL = lumas[Math.floor(lumas.length * 0.04)] ?? 10;
  const maxL = lumas[Math.floor(lumas.length * 0.96)] ?? 240;
  const span = Math.max(1, maxL - minL);

  const grid = [];
  for (let y = 0; y < N; y++) {
    const row = [];
    for (let x = 0; x < N; x++) {
      const p = pixels[y * N + x];
      if (p.bg) {
        row.push(-1);
      } else {
        const norm = Math.max(0, Math.min(1, (p.luma - minL) / span));
        const shade = Math.min(6, Math.floor(norm * 7));
        row.push(shade);
      }
    }
    grid.push(row);
  }
  return grid;
}

function sampleBadge(width, y, palette, textUsedOut) {
  const label = 'Sample data';
  textUsedOut.push(label);
  const bw = 96;
  const bh = 22;
  const bx = width - bw - 24;
  return `<g transform="translate(${bx}, ${y})">
    <rect width="${bw}" height="${bh}" rx="6" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
    <text x="${bw / 2}" y="14.5" text-anchor="middle" font-family="JBMono, monospace" font-size="10.5" fill="${palette.secondary}">${label}</text>
  </g>`;
}

function svgShell({ width, height, palette, fontCss, styles, body, title }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <style>
    ${fontCss}
    * { box-sizing: border-box; }
    text { font-family: 'JBMono', monospace; }
    .card-bg { fill: ${palette.card}; stroke: ${palette.border}; stroke-width: 1.5; }
    ${styles}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
      }
    }
  </style>
  <rect class="card-bg" x="1" y="1" width="${width - 2}" height="${height - 2}" rx="18"/>
  ${body}
</svg>
`;
}

// 1. HEADER CARD (1280 x 420)
async function renderHeaderCard(config, palette, faceGrid) {
  const W = 1280;
  const H = 420;
  const textBag = [];
  const name = (config.headerName || config.username || 'DEV').toUpperCase().slice(0, 8);
  const role = config.role || '';
  const location = config.location || '';
  const userTag = `@${config.username}`;
  textBag.push(name, role, location, userTag, '// ');

  // Left: 40x40 face mosaic
  const N = 40;
  const cell = 8;
  const gap = 1;
  const pitch = cell + gap;
  const fx0 = 40;
  const fy0 = Math.round((H - (N * pitch - gap)) / 2);

  // Flip shades between light and dark mode so face always reads strongly
  const shades = palette.faceShades; // 7 shades (light mode: light->dark reversed for dark hair)
  const isLight = palette.card.toLowerCase() > '#777777';

  let faceRects = '';
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const v = faceGrid[y][x];
      const rx = fx0 + x * pitch;
      const ry = fy0 + y * pitch;
      if (v === -1) {
        faceRects += `<rect x="${rx}" y="${ry}" width="${cell}" height="${cell}" rx="2" fill="${palette.squares[0]}" opacity="0.28"/>`;
        continue;
      }
      // In light mode, darker luma (v=0) -> darkest shade index (6).
      // In dark mode, brighter luma (v=6) -> brightest shade index (6).
      const shadeIdx = isLight ? 6 - v : v;
      const color = shades[shadeIdx];
      const delay = ((x + y) / (N * 2)) * 1.4;
      faceRects += `<rect class="fp" x="${rx}" y="${ry}" width="${cell}" height="${cell}" rx="2" fill="${color}" style="animation-delay:${delay.toFixed(2)}s"/>`;
    }
  }

  // Right: 5x7 pixel font name on a grid of squares
  const cols = name.length * 6 - 1;
  const totalCols = Math.max(cols + 4, 41);
  const totalRows = 9;
  const pSize = 16;
  const pGap = 3;
  const pPitch = pSize + pGap;
  const gridW = totalCols * pPitch - pGap;
  const nx0 = 450;
  const ny0 = 78;
  const startCol = Math.floor((totalCols - cols) / 2);

  const litSet = new Set();
  for (let ci = 0; ci < name.length; ci++) {
    const glyph = PIXEL_FONT[name[ci]] || PIXEL_FONT[' '];
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (glyph[r][c] === '1') {
          litSet.add(`${startCol + ci * 6 + c},${r + 1}`);
        }
      }
    }
  }

  const rand = seededRand(9001);
  let nameGrid = '';
  for (let r = 0; r < totalRows; r++) {
    for (let c = 0; c < totalCols; c++) {
      const gx = nx0 + c * pPitch;
      const gy = ny0 + r * pPitch;
      const isLit = litSet.has(`${c},${r}`);
      const bgLevel = Math.floor(rand() * 3);
      const bgFill = palette.squares[bgLevel];
      if (isLit) {
        const delay = (c / totalCols) * 1.1;
        nameGrid += `<rect class="np-bg" x="${gx}" y="${gy}" width="${pSize}" height="${pSize}" rx="3.5" fill="${bgFill}"/>`;
        nameGrid += `<rect class="np" x="${gx}" y="${gy}" width="${pSize}" height="${pSize}" rx="3.5" fill="${palette.squares[isLight ? 3 : 4]}" style="animation-delay:${delay.toFixed(2)}s"/>`;
      } else {
        nameGrid += `<rect x="${gx}" y="${gy}" width="${pSize}" height="${pSize}" rx="3.5" fill="${bgFill}" opacity="${isLight ? 0.55 : 0.45}"/>`;
      }
    }
  }

  const clipId = isLight ? 'nameSweepL' : 'nameSweepD';
  const sweepBand = `<defs>
    <clipPath id="${clipId}">
      <rect x="${nx0}" y="${ny0}" width="${gridW}" height="${totalRows * pPitch - pGap}" rx="8"/>
    </clipPath>
    <linearGradient id="${clipId}Grad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${palette.card}" stop-opacity="0"/>
      <stop offset="50%" stop-color="#FFFFFF" stop-opacity="${isLight ? 0.55 : 0.25}"/>
      <stop offset="100%" stop-color="${palette.card}" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <g clip-path="url(#${clipId})">
    <rect class="sweep" x="${nx0 - 180}" y="${ny0}" width="160" height="${totalRows * pPitch}" fill="url(#${clipId}Grad)"/>
  </g>`;

  const infoY = ny0 + totalRows * pPitch + 46;
  const maxRoleW = W - nx0 - 40;
  const roleFontSize = role.length > 52 ? Math.max(15, Math.floor((maxRoleW / (role.length * 0.62)))) : 22;
  const body = `
    <g>${faceRects}</g>
    <g>${nameGrid}${sweepBand}</g>
    <g transform="translate(${nx0}, ${infoY})">
      <text x="0" y="0" font-size="${roleFontSize}" font-weight="700" fill="${palette.text}">${esc(role)}</text>
      <g transform="translate(0, 38)">
        <rect x="0" y="-12" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
        <text x="22" y="-1" font-size="16" fill="${palette.secondary}">${esc(location)}</text>
        <text x="${Math.max(240, location.length * 11 + 52)}" y="-1" font-size="16" fill="${palette.secondary}">// ${esc(userTag)}</text>
      </g>
    </g>
  `;

  const styles = `
    .fp {
      transform-box: fill-box;
      transform-origin: center;
      animation: facePop 12s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes facePop {
      0%, 2% { opacity: 0.12; transform: scale(0.5); }
      10%, 84% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0.12; transform: scale(0.6); }
    }
    .np {
      transform-box: fill-box;
      transform-origin: center;
      animation: nameLight 12s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes nameLight {
      0%, 6% { opacity: 0; transform: scale(0.4); }
      14%, 84% { opacity: 1; transform: scale(1); }
      93%, 100% { opacity: 0; transform: scale(0.5); }
    }
    .sweep {
      animation: sweepMove 12s ease-in-out infinite;
    }
    @keyframes sweepMove {
      0%, 18% { transform: translateX(0); opacity: 0; }
      20% { opacity: 1; }
      34% { transform: translateX(${gridW + 220}px); opacity: 1; }
      36%, 100% { transform: translateX(${gridW + 220}px); opacity: 0; }
    }
  `;

  const fontCss = await fontFaceCss(textBag.join(''), true);
  return svgShell({ width: W, height: H, palette, fontCss, styles, body, title: `${name} — ${role}` });
}

// 2. ABOUT CARD (git log --graph)
async function renderAboutCard(config, palette) {
  const W = 1280;
  const commits = config.about || [];
  const rowH = 44;
  const H = 96 + commits.length * rowH + 20;
  const textBag = ['git log --graph --oneline', '(HEAD -> main)'];

  const lineLen = Math.max(40, (commits.length - 1) * rowH);
  const startX = 56;
  const startY = 104;

  let rows = '';
  commits.forEach((c, i) => {
    const y = startY + i * rowH;
    const h = shortHash(c.message + c.date);
    const ref = c.ref ? ` (${c.ref})` : i === 0 ? ' (HEAD -> main)' : '';
    textBag.push(h, c.message, c.date, ref);
    const delay = (i * 0.35).toFixed(2);
    const dotFill = i === 0 ? palette.squares[3] : palette.squares[2];
    const refSpan = ref
      ? `<tspan fill="${palette.squares[3]}" font-weight="700">${esc(ref)}</tspan>`
      : '';
    rows += `
      <g class="commit" style="animation-delay:${delay}s">
        <rect x="${startX - 7}" y="${y - 11}" width="14" height="14" rx="3.5" fill="${dotFill}" stroke="${palette.card}" stroke-width="2"/>
        <text x="${startX + 26}" y="${y}" font-size="16" font-weight="700" fill="${palette.squares[3]}">${h}</text>
        <text x="${startX + 114}" y="${y}" font-size="16" fill="${palette.text}">${esc(c.message)}${refSpan}</text>
        <text x="${W - 40}" y="${y}" text-anchor="end" font-size="14" fill="${palette.secondary}">${esc(c.date)}</text>
      </g>
    `;
  });

  const body = `
    <g transform="translate(40, 44)">
      <rect x="0" y="-12" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
      <text x="22" y="-1" font-size="15" font-weight="700" fill="${palette.secondary}">git log --graph --oneline</text>
    </g>
    <line class="branch-line" x1="${startX}" y1="${startY - 4}" x2="${startX}" y2="${startY - 4 + lineLen}"
      stroke="${palette.squares[2]}" stroke-width="3" stroke-linecap="round"
      stroke-dasharray="${lineLen}" stroke-dashoffset="0"/>
    ${rows}
  `;

  const styles = `
    .branch-line {
      animation: drawLine 11s ease-in-out infinite;
    }
    @keyframes drawLine {
      0% { stroke-dashoffset: ${lineLen}; }
      14%, 86% { stroke-dashoffset: 0; }
      95%, 100% { stroke-dashoffset: ${lineLen}; }
    }
    .commit {
      animation: slideIn 11s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes slideIn {
      0%, 2% { opacity: 0; transform: translateX(-10px); }
      10%, 86% { opacity: 1; transform: translateX(0); }
      94%, 100% { opacity: 0; transform: translateX(6px); }
    }
  `;

  const fontCss = await fontFaceCss(textBag.join(''), true);
  return svgShell({ width: W, height: H, palette, fontCss, styles, body, title: 'About — git log' });
}

// 3. STACK CARD (8 square tiles per row)
async function renderStackCard(config, palette) {
  const W = 1280;
  const items = (config.stack || []).slice(0, 16);
  const cols = 8;
  const rowsCount = Math.max(1, Math.ceil(items.length / cols));
  const tileW = 136;
  const tileH = 108;
  const gapX = 16;
  const gapY = 16;
  const padX = 40;
  const startY = 74;
  const H = startY + rowsCount * tileH + (rowsCount - 1) * gapY + 34;

  const textBag = ['stack // tools & technologies'];
  const isLight = palette.card.toLowerCase() > '#777777';
  const iconColor = isLight ? palette.text : palette.text;

  let tiles = '';
  items.forEach((item, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = padX + c * (tileW + gapX);
    const y = startY + r * (tileH + gapY);
    const delay = (idx * 0.08).toFixed(2);
    textBag.push(item.name);
    const iconSvg = getIconSvgInner(item.icon || item.name, iconColor);
    tiles += `
      <g class="tile" transform="translate(${x}, ${y})" style="animation-delay:${delay}s">
        <rect width="${tileW}" height="${tileH}" rx="12" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
        <svg x="${(tileW - 34) / 2}" y="22" width="34" height="34" viewBox="0 0 24 24">${iconSvg}</svg>
        <text x="${tileW / 2}" y="82" text-anchor="middle" font-size="12.5" font-weight="700" fill="${palette.text}">${esc(item.name)}</text>
      </g>
    `;
  });

  const body = `
    <g transform="translate(40, 42)">
      <rect x="0" y="-12" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
      <text x="22" y="-1" font-size="15" font-weight="700" fill="${palette.secondary}">stack // tools &amp; technologies</text>
    </g>
    ${tiles}
  `;

  const styles = `
    .tile {
      transform-box: fill-box;
      transform-origin: center;
      animation: tileFlip 12s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes tileFlip {
      0%, 2% { opacity: 0; transform: scaleX(0.08) scaleY(0.85); }
      10%, 86% { opacity: 1; transform: scaleX(1) scaleY(1); }
      94%, 100% { opacity: 0; transform: scaleX(0.08) scaleY(0.85); }
    }
  `;

  const fontCss = await fontFaceCss(textBag.join(''), true);
  return svgShell({ width: W, height: H, palette, fontCss, styles, body, title: 'Tech Stack' });
}

// 4. STATS CARD (half width 630 x 340)
async function renderStatsCard(data, palette) {
  const W = 630;
  const H = 340;
  const textBag = ['stats // overview'];
  const items = [
    { label: 'Commits', value: data.stats.commits },
    { label: 'PRs', value: data.stats.prs },
    { label: 'Issues', value: data.stats.issues },
    { label: 'Stars', value: data.stats.stars },
    { label: 'Repos', value: data.stats.repos },
  ];

  const maxLog = Math.max(1, ...items.map((i) => Math.log10(i.value + 1)));
  const maxBlocks = 9;
  const blockW = 68;
  const blockH = 18;
  const blockGap = 4;
  const baseLineY = 278;
  const startX = 64;
  const colStep = 108;

  let towers = '';
  items.forEach((item, colIdx) => {
    const x = startX + colIdx * colStep;
    const count = item.value === 0 ? 1 : Math.max(1, Math.round((Math.log10(item.value + 1) / maxLog) * maxBlocks));
    textBag.push(item.label, String(item.value));

    for (let b = 0; b < count; b++) {
      const y = baseLineY - (b + 1) * (blockH + blockGap);
      const shadeIdx = Math.min(4, 1 + Math.floor((b / Math.max(1, maxBlocks - 1)) * 3.9));
      const delay = (colIdx * 0.14 + b * 0.05).toFixed(2);
      towers += `<rect class="blk" x="${x}" y="${y}" width="${blockW}" height="${blockH}" rx="4" fill="${palette.squares[shadeIdx]}" style="animation-delay:${delay}s"/>`;
    }

    const numY = baseLineY - count * (blockH + blockGap) - 10;
    const numDelay = (colIdx * 0.14 + count * 0.05).toFixed(2);
    towers += `<text class="num" x="${x + blockW / 2}" y="${numY}" text-anchor="middle" font-size="18" font-weight="700" fill="${palette.text}" style="animation-delay:${numDelay}s">${item.value}</text>`;
    towers += `<text x="${x + blockW / 2}" y="${baseLineY + 26}" text-anchor="middle" font-size="13" fill="${palette.secondary}">${item.label}</text>`;
  });

  const badge = data.sample ? sampleBadge(W, 24, palette, textBag) : '';
  const body = `
    <g transform="translate(28, 40)">
      <rect x="0" y="-12" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
      <text x="22" y="-1" font-size="14.5" font-weight="700" fill="${palette.secondary}">stats // overview</text>
    </g>
    ${badge}
    <line x1="40" y1="${baseLineY}" x2="${W - 40}" y2="${baseLineY}" stroke="${palette.border}" stroke-width="1.5"/>
    ${towers}
  `;

  const styles = `
    .blk {
      transform-box: fill-box;
      transform-origin: center;
      animation: dropBlock 11s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes dropBlock {
      0%, 2% { opacity: 0; transform: translateY(-28px); }
      10%, 86% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(10px); }
    }
    .num {
      animation: fadeNum 11s ease-out infinite;
    }
    @keyframes fadeNum {
      0%, 6% { opacity: 0; }
      14%, 86% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
  `;

  const fontCss = await fontFaceCss(textBag.join(''), true);
  return svgShell({ width: W, height: H, palette, fontCss, styles, body, title: 'GitHub Stats' });
}

// 5. LANGUAGES CARD (half width 630 x 340, 10x10 grid = 1% per square)
async function renderLanguagesCard(data, palette) {
  const W = 630;
  const H = 340;
  const textBag = ['languages // breakdown'];

  const top = (data.languages || []).slice(0, 5);
  const totalSize = Math.max(1, top.reduce((s, l) => s + l.size, 0));

  // Allocate exactly 100 squares using largest-remainder method
  const rawShares = top.map((l) => (l.size / totalSize) * 100);
  const floors = rawShares.map((s) => Math.floor(s));
  let remainder = 100 - floors.reduce((a, b) => a + b, 0);
  const order = rawShares.map((s, i) => ({ i, frac: s - floors[i] })).sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < remainder && k < order.length; k++) {
    floors[order[k].i] += 1;
  }

  const cells = [];
  top.forEach((l, i) => {
    const shade = l.color || palette.squares[Math.max(1, 4 - i)];
    for (let k = 0; k < floors[i]; k++) {
      cells.push({ color: shade, name: l.name });
    }
  });

  const gx0 = 38;
  const gy0 = 78;
  const size = 19;
  const gap = 4;
  const pitch = size + gap;

  let gridSvg = '';
  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const cell = cells[i] || { color: palette.squares[0] };
    const delay = (i * 0.015).toFixed(3);
    gridSvg += `<rect class="lc" x="${gx0 + c * pitch}" y="${gy0 + r * pitch}" width="${size}" height="${size}" rx="4" fill="${cell.color}" style="animation-delay:${delay}s"/>`;
  }

  let legend = '';
  top.forEach((l, i) => {
    const pct = `${floors[i]}%`;
    textBag.push(l.name, pct);
    const ly = 100 + i * 40;
    legend += `
      <g transform="translate(306, ${ly})">
        <rect x="0" y="-12" width="14" height="14" rx="4" fill="${l.color || palette.squares[Math.max(1, 4 - i)]}"/>
        <text x="24" y="0" font-size="14.5" font-weight="700" fill="${palette.text}">${esc(l.name)}</text>
        <text x="284" y="0" text-anchor="end" font-size="14.5" fill="${palette.secondary}">${pct}</text>
      </g>
    `;
  });

  const badge = data.sample ? sampleBadge(W, 24, palette, textBag) : '';
  const body = `
    <g transform="translate(28, 40)">
      <rect x="0" y="-12" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
      <text x="22" y="-1" font-size="14.5" font-weight="700" fill="${palette.secondary}">languages // breakdown</text>
    </g>
    ${badge}
    <g>${gridSvg}</g>
    <g>${legend}</g>
  `;

  const styles = `
    .lc {
      transform-box: fill-box;
      transform-origin: center;
      animation: langPop 12s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes langPop {
      0%, 2% { opacity: 0.1; transform: scale(0.35); }
      10%, 86% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0.1; transform: scale(0.35); }
    }
  `;

  const fontCss = await fontFaceCss(textBag.join(''), true);
  return svgShell({ width: W, height: H, palette, fontCss, styles, body, title: 'Languages Breakdown' });
}

// 6. STREAK CARD (1280 x 288)
async function renderStreakCard(data, palette) {
  const W = 1280;
  const H = 288;
  const textBag = ['contributions // streak', 'Total', 'Current streak', 'Longest streak'];

  const weeks = data.calendar.weeks || [];
  const longest = data.streaks?.longest || { count: 0, start: null, end: null };
  const current = data.streaks?.current || { count: 0, start: null, end: null };
  const total = data.calendar.totalContributions || 0;

  const levelIdx = {
    NONE: 0,
    FIRST_QUARTILE: 1,
    SECOND_QUARTILE: 2,
    THIRD_QUARTILE: 3,
    FOURTH_QUARTILE: 4,
  };

  const cell = 12;
  const gap = 3;
  const pitch = cell + gap;
  const gx0 = 40;
  const gy0 = 90;

  let calSvg = '';
  let streakStep = 0;

  // Build lookup of longest streak dates in order
  const streakOrder = new Map();
  weeks.forEach((w) => {
    (w.contributionDays || []).forEach((d) => {
      if (longest.start && longest.end && d.date >= longest.start && d.date <= longest.end && d.contributionCount > 0) {
        streakOrder.set(d.date, streakStep++);
      }
    });
  });

  weeks.slice(-53).forEach((w, wi) => {
    (w.contributionDays || []).forEach((d, di) => {
      const x = gx0 + wi * pitch;
      const y = gy0 + di * pitch;
      const lvl = levelIdx[d.contributionLevel] ?? 0;
      const fill = palette.squares[lvl];
      const inLongest = streakOrder.has(d.date);
      if (inLongest) {
        const idx = streakOrder.get(d.date);
        const delay = (idx * 0.06).toFixed(2);
        calSvg += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${fill}"/>`;
        calSvg += `<rect class="streak-sq" x="${x - 0.5}" y="${y - 0.5}" width="${cell + 1}" height="${cell + 1}" rx="3" fill="${palette.squares[3]}" stroke="${palette.text}" stroke-width="1" style="animation-delay:${delay}s"/>`;
      } else {
        calSvg += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${fill}"/>`;
      }
    });
  });

  const panelX = gx0 + 53 * pitch + 36;
  const rangeCur = formatRange(current.start, current.end);
  const rangeLong = formatRange(longest.start, longest.end);
  textBag.push(String(total), String(current.count), String(longest.count), 'days', rangeCur, rangeLong, 'Last 12 months');

  const panel = `
    <g transform="translate(${panelX}, 78)">
      <text x="0" y="0" font-size="13" fill="${palette.secondary}">Total</text>
      <text x="0" y="30" font-size="28" font-weight="700" fill="${palette.text}">${total.toLocaleString('en-US')}</text>
      <text x="0" y="49" font-size="12" fill="${palette.secondary}">Last 12 months</text>

      <line x1="0" y1="68" x2="360" y2="68" stroke="${palette.border}" stroke-width="1"/>

      <g transform="translate(0, 96)">
        <text x="0" y="0" font-size="13" fill="${palette.secondary}">Current streak</text>
        <text x="0" y="28" font-size="24" font-weight="700" fill="${palette.squares[3]}">${current.count} days</text>
        <text x="0" y="48" font-size="12" fill="${palette.secondary}">${esc(rangeCur)}</text>
      </g>

      <g transform="translate(190, 96)">
        <text x="0" y="0" font-size="13" fill="${palette.secondary}">Longest streak</text>
        <text x="0" y="28" font-size="24" font-weight="700" fill="${palette.text}">${longest.count} days</text>
        <text x="0" y="48" font-size="12" fill="${palette.secondary}">${esc(rangeLong)}</text>
      </g>
    </g>
  `;

  const badge = data.sample ? sampleBadge(W, 24, palette, textBag) : '';
  const body = `
    <g transform="translate(40, 42)">
      <rect x="0" y="-12" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
      <text x="22" y="-1" font-size="15" font-weight="700" fill="${palette.secondary}">contributions // streak</text>
    </g>
    ${badge}
    <g>${calSvg}</g>
    ${panel}
  `;

  const styles = `
    .streak-sq {
      transform-box: fill-box;
      transform-origin: center;
      animation: streakLight 13s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes streakLight {
      0%, 4% { opacity: 0; transform: scale(0.6); }
      10%, 84% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.75); }
    }
  `;

  const fontCss = await fontFaceCss(textBag.join(''), true);
  return svgShell({ width: W, height: H, palette, fontCss, styles, body, title: 'Contribution Streak' });
}

// 7a. PROJECTS HEADING CARD (1280 x 72)
async function renderProjectsHeading(palette) {
  const W = 1280;
  const H = 72;
  const title = 'projects // selected repositories';
  const body = `
    <g transform="translate(40, 41)">
      <rect x="0" y="-12" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
      <text x="22" y="-1" font-size="16" font-weight="700" fill="${palette.text}">${title}</text>
      <g transform="translate(${W - 180}, -12)">
        <rect class="pd" x="0" y="0" width="12" height="12" rx="3" fill="${palette.squares[1]}" style="animation-delay:0.0s"/>
        <rect class="pd" x="18" y="0" width="12" height="12" rx="3" fill="${palette.squares[2]}" style="animation-delay:0.1s"/>
        <rect class="pd" x="36" y="0" width="12" height="12" rx="3" fill="${palette.squares[3]}" style="animation-delay:0.2s"/>
        <rect class="pd" x="54" y="0" width="12" height="12" rx="3" fill="${palette.squares[4]}" style="animation-delay:0.3s"/>
        <rect class="pd" x="72" y="0" width="12" height="12" rx="3" fill="${palette.squares[3]}" style="animation-delay:0.4s"/>
        <rect class="pd" x="90" y="0" width="12" height="12" rx="3" fill="${palette.squares[2]}" style="animation-delay:0.5s"/>
      </g>
    </g>
  `;
  const styles = `
    .pd { animation: pdPulse 10s ease-in-out infinite; }
    @keyframes pdPulse {
      0%, 5% { opacity: 0.25; }
      14%, 85% { opacity: 1; }
      94%, 100% { opacity: 0.25; }
    }
  `;
  const fontCss = await fontFaceCss(title, true);
  return svgShell({ width: W, height: H, palette, fontCss, styles, body, title: 'Projects' });
}

// 7b. PROJECT CARD (630 x 186)
async function renderProjectCard(project, idx, palette) {
  const W = 630;
  const H = 186;
  const lines = wrapText(project.description, 52, 2);
  const tags = (project.tags || []).slice(0, 3);
  const textBag = [project.name, ...lines, project.language || '', ...tags, '↗'];

  let tagSvg = '';
  let tx = 0;
  tags.forEach((tag, ti) => {
    const tw = Math.max(54, tag.length * 9 + 22);
    tagSvg += `
      <g class="ptag" transform="translate(${tx}, 0)" style="animation-delay:${(idx * 0.1 + ti * 0.08).toFixed(2)}s">
        <rect width="${tw}" height="24" rx="6" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
        <text x="${tw / 2}" y="16" text-anchor="middle" font-size="11.5" fill="${palette.secondary}">${esc(tag)}</text>
      </g>
    `;
    tx += tw + 8;
  });

  const body = `
    <g class="proj" style="animation-delay:${(idx * 0.12).toFixed(2)}s">
      <g transform="translate(30, 44)">
        <rect x="0" y="-13" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
        <text x="22" y="-1" font-size="20" font-weight="700" fill="${palette.text}">${esc(project.name)}</text>
        <text x="${W - 60}" y="-1" text-anchor="end" font-size="18" fill="${palette.secondary}">↗</text>
      </g>
      <text x="30" y="84" font-size="14" fill="${palette.secondary}">${esc(lines[0] || '')}</text>
      ${lines[1] ? `<text x="30" y="106" font-size="14" fill="${palette.secondary}">${esc(lines[1])}</text>` : ''}
      <g transform="translate(30, 140)">
        <rect x="0" y="5" width="12" height="12" rx="3.5" fill="${project.languageColor || palette.squares[3]}"/>
        <text x="20" y="16" font-size="13" font-weight="700" fill="${palette.text}">${esc(project.language || 'Code')}</text>
        <g transform="translate(${Math.max(150, (project.language || 'Code').length * 9 + 44)}, -1)">${tagSvg}</g>
      </g>
    </g>
  `;

  const styles = `
    .proj {
      animation: projReveal 11s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes projReveal {
      0%, 2% { opacity: 0; transform: translateY(8px); }
      10%, 86% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(-4px); }
    }
    .ptag {
      animation: projReveal 11s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
  `;

  const fontCss = await fontFaceCss(textBag.join(''), true);
  return svgShell({ width: W, height: H, palette, fontCss, styles, body, title: project.name });
}

// 8. LINK BUTTON CARD (305 x 88)
async function renderLinkCard(link, idx, palette) {
  const W = 305;
  const H = 88;
  const textBag = [link.label, link.handle || ''];
  const iconInner = getIconSvgInner(link.icon || link.label, palette.squares[3]);

  const body = `
    <g class="lbtn" style="animation-delay:${(idx * 0.1).toFixed(2)}s">
      <rect x="20" y="20" width="48" height="48" rx="12" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
      <svg x="32" y="32" width="24" height="24" viewBox="0 0 24 24">${iconInner}</svg>
      <text x="84" y="42" font-size="17" font-weight="700" fill="${palette.text}">${esc(link.label)}</text>
      <text x="84" y="63" font-size="12.5" fill="${palette.secondary}">${esc(link.handle || '')}</text>
    </g>
  `;

  const styles = `
    .lbtn {
      transform-box: fill-box;
      transform-origin: center;
      animation: linkPop 10s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes linkPop {
      0%, 2% { opacity: 0; transform: scale(0.92); }
      10%, 86% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.95); }
    }
  `;

  const fontCss = await fontFaceCss(textBag.join(''), true);
  return svgShell({ width: W, height: H, palette, fontCss, styles, body, title: link.label });
}

// 9. FOOTER CARD (1280 x 86)
async function renderFooterCard(palette) {
  const W = 1280;
  const H = 86;
  const leftText = '$ git push origin main';
  const rightText = 'Everything up-to-date';
  const textBag = [leftText, rightText];

  const blocks = 36;
  const bSize = 14;
  const bGap = 5;
  const bx0 = 310;
  const by0 = 36;

  let bar = '';
  for (let i = 0; i < blocks; i++) {
    const x = bx0 + i * (bSize + bGap);
    const delay = (i * 0.04).toFixed(2);
    const shade = palette.squares[i % 4 === 3 ? 4 : 3];
    bar += `<rect x="${x}" y="${by0}" width="${bSize}" height="${bSize}" rx="3" fill="${palette.squares[0]}"/>`;
    bar += `<rect class="fb" x="${x}" y="${by0}" width="${bSize}" height="${bSize}" rx="3" fill="${shade}" style="animation-delay:${delay}s"/>`;
  }

  const body = `
    <text x="40" y="49" font-size="16" font-weight="700" fill="${palette.text}">${leftText}</text>
    <g>${bar}</g>
    <text class="done-msg" x="${W - 40}" y="49" text-anchor="end" font-size="16" font-weight="700" fill="${palette.squares[3]}">${rightText}</text>
  `;

  const styles = `
    .fb {
      transform-box: fill-box;
      transform-origin: center;
      animation: footFill 11s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes footFill {
      0%, 4% { opacity: 0; transform: scale(0.4); }
      10%, 84% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.5); }
    }
    .done-msg {
      animation: doneReveal 11s ease-out infinite;
    }
    @keyframes doneReveal {
      0%, 16% { opacity: 0; }
      22%, 84% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
  `;

  const fontCss = await fontFaceCss(textBag.join(''), true);
  return svgShell({ width: W, height: H, palette, fontCss, styles, body, title: 'git push origin main' });
}

function pictureTag(name, alt, width) {
  return `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg" />
  <img src="profile/cards/${name}-light.svg" width="${width}" alt="${esc(alt)}" />
</picture>`;
}

function generateReadme(config) {
  const projects = (config.projects || []).slice(0, 4);
  const links = (config.links || []).slice(0, 4);

  const projectPair = (a, b, ia, ib) => {
    const cell = (p, i) =>
      p
        ? `<a href="${esc(p.url)}">${pictureTag(`project-${i + 1}`, `${p.name}: ${p.description}`, '49%')}</a>`
        : '';
    return `<p align="center">\n  ${cell(a, ia)}\n  ${cell(b, ib)}\n</p>`;
  };

  const linksRow = links
    .map((l, i) => `  <a href="${esc(l.url)}">${pictureTag(`link-${i + 1}`, `${l.label} (${l.handle})`, '23%')}</a>`)
    .join('\n');

  return `<p align="center">
  ${pictureTag('header', `${config.headerName} — ${config.role}`, '100%')}
</p>

<p align="center">
  ${pictureTag('about', 'About me as a git log graph', '100%')}
</p>

<p align="center">
  ${pictureTag('stack', 'Technologies and tools I use', '100%')}
</p>

<p align="center">
  ${pictureTag('stats', 'GitHub stats: commits, PRs, issues, stars and repos', '49%')}
  ${pictureTag('languages', 'Top languages breakdown on a 10x10 grid', '49%')}
</p>

<p align="center">
  ${pictureTag('streak', 'Yearly contribution graph and streaks', '100%')}
</p>

<p align="center">
  ${pictureTag('projects-heading', 'Selected projects heading', '100%')}
</p>

${projectPair(projects[0], projects[1], 0, 1)}

${projectPair(projects[2], projects[3], 2, 3)}

<p align="center">
${linksRow}
</p>

<p align="center">
  ${pictureTag('footer', 'git push origin main — Everything up-to-date', '100%')}
</p>
`;
}

async function writeCardPair(name, renderFn) {
  const [light, dark] = await Promise.all([renderFn('light'), renderFn('dark')]);
  await Promise.all([
    fs.writeFile(path.join(CARDS_DIR, `${name}-light.svg`), light, 'utf8'),
    fs.writeFile(path.join(CARDS_DIR, `${name}-dark.svg`), dark, 'utf8'),
  ]);
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const data = await loadGithubData();
  await loadFonts();
  await fs.mkdir(CARDS_DIR, { recursive: true });

  console.log(`Using ${data.sample ? 'SAMPLE' : 'LIVE GitHub'} data.`);
  const faceGrid = await buildFaceGrid(config);

  const tasks = [
    writeCardPair('header', (m) => renderHeaderCard(config, config.colors[m], faceGrid)),
    writeCardPair('about', (m) => renderAboutCard(config, config.colors[m])),
    writeCardPair('stack', (m) => renderStackCard(config, config.colors[m])),
    writeCardPair('stats', (m) => renderStatsCard(data, config.colors[m])),
    writeCardPair('languages', (m) => renderLanguagesCard(data, config.colors[m])),
    writeCardPair('streak', (m) => renderStreakCard(data, config.colors[m])),
    writeCardPair('projects-heading', (m) => renderProjectsHeading(config.colors[m])),
    writeCardPair('footer', (m) => renderFooterCard(config.colors[m])),
  ];

  (config.projects || []).slice(0, 4).forEach((p, i) => {
    tasks.push(writeCardPair(`project-${i + 1}`, (m) => renderProjectCard(p, i, config.colors[m])));
  });

  (config.links || []).slice(0, 4).forEach((l, i) => {
    tasks.push(writeCardPair(`link-${i + 1}`, (m) => renderLinkCard(l, i, config.colors[m])));
  });

  await Promise.all(tasks);
  await fs.writeFile(README_PATH, generateReadme(config), 'utf8');

  const files = await fs.readdir(CARDS_DIR);
  console.log(`Rendered ${files.length} SVG cards into profile/cards/ and updated README.md.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
