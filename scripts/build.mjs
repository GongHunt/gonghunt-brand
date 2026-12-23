import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import pngjs from 'pngjs';

const { PNG } = pngjs;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const checking = process.argv.includes('--check');

const brand = 'gonghunt';
const yellow = '#FFD43B';
const ink = '#17171A';
const paper = '#FFFFFF';
const paints = {
  color: { fill: yellow, under: ink },
  black: { fill: ink },
  white: { fill: paper },
  yellow: { fill: yellow },
  currentcolor: { fill: 'currentColor' },
};
const variants = {
  badge: ['color', 'black', 'white'],
  mark: ['black', 'yellow', 'white'],
};
const logoSizes = [16, 32, 48, 64, 128, 256, 512, 1024];
const mascots = ['basic', 'raincoat', 'fur-hood'];
const mascotSizes = [256, 512, 1024];
const cream = '#FFF9E4';
const botThemes = { light: ink, dark: cream };
const botSizes = [256, 512, 1024];
const botColumns = 6;
const generatedDirs = ['logos', 'mascot', 'web', 'social', 'docs', 'motion', 'bot'];
const introLoopHoldMs = 1300;
const introSamples = 40;
const pixelTolerance = 8;

async function loadArt(name) {
  const text = await readFile(join(root, 'src', `${name}.svg`), 'utf8');
  const viewBox = text.match(/viewBox="([^"]+)"/)?.[1];
  const d = text.match(/\sd="([^"]+)"/)?.[1];
  if (!viewBox || !d) {
    throw new Error(`src/${name}.svg에는 viewBox와 path 하나가 있어야 해요.`);
  }
  const [minX, minY, width, height] = viewBox.trim().split(/\s+/).map(Number);
  if (width !== height) {
    throw new Error(`src/${name}.svg의 viewBox는 정사각형이어야 해요(지금 ${width}×${height}).`);
  }
  return { name, viewBox, d, minX, minY, width, height };
}

async function loadMascot(name) {
  const text = await readFile(join(root, 'src', 'mascot', `${name}.svg`), 'utf8');
  const open = text.match(/<svg\b[^>]*>/)?.[0];
  const viewBox = open?.match(/viewBox="([^"]+)"/)?.[1];
  if (!open || !viewBox) {
    throw new Error(`src/mascot/${name}.svg에는 viewBox가 있는 svg 태그가 있어야 해요.`);
  }
  const [, , width, height] = viewBox.trim().split(/\s+/).map(Number);
  const inner = text.slice(text.indexOf(open) + open.length, text.lastIndexOf('</svg>'));
  return { name, text: `${text.trimEnd()}\n`, viewBox, width, height, inner };
}

async function loadSprout() {
  return JSON.parse(await readFile(join(root, 'src', 'motion', 'sprout.json'), 'utf8'));
}

async function loadBot() {
  const read = async (name) => JSON.parse(await readFile(join(root, 'src', 'bot', `${name}.json`), 'utf8'));
  const shape = await read('shape');
  const { gazes, poses } = await read('poses');
  const names = new Set();
  for (const pose of poses) {
    if (!/^[a-z]+(-[a-z]+)*$/.test(pose.name ?? '') || !pose.label) {
      throw new Error(`src/bot/poses.json의 자세마다 영문 소문자 name과 label이 있어야 해요(${JSON.stringify(pose.name)}).`);
    }
    if (names.has(pose.name)) {
      throw new Error(`src/bot/poses.json에 ${pose.name} 자세가 두 번 있어요.`);
    }
    names.add(pose.name);
    if (!((pose.gaze ?? 'up-right') in gazes)) {
      throw new Error(`src/bot/poses.json의 ${pose.name} 자세가 없는 시선 ${pose.gaze}를 써요.`);
    }
  }
  return { shape, gazes, poses };
}

function bezier([x1, y1, x2, y2]) {
  const at = (a, b, t) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  return (x) => {
    let low = 0;
    let high = 1;
    for (let step = 0; step < 40; step += 1) {
      const mid = (low + high) / 2;
      if (at(x1, x2, mid) < x) {
        low = mid;
      } else {
        high = mid;
      }
    }
    return at(y1, y2, (low + high) / 2);
  };
}

const fixed = (value, digits) => Number(value.toFixed(digits));

function introSvg(badge, sprout, { loop, background }) {
  const { popMs, growDelayMs, growMs } = sprout.timing;
  const total = growDelayMs + growMs + (loop ? introLoopHoldMs : 0);
  const percent = (ms) => fixed((ms / total) * 100, 3);
  const grow = bezier(sprout.easing.grow);
  const reach = (x) => sprout.front.start + (sprout.front.end - sprout.front.start) * grow(x);
  const repeat = loop ? 'infinite' : '1 both';
  const center = badge.minX + badge.width / 2;
  let style = `.moon{animation:pop ${total}ms cubic-bezier(${sprout.easing.pop.join(',')}) ${repeat}}`;
  style += `@keyframes pop{0%{transform:scale(0)}${percent(popMs)}%,100%{transform:none}}`;
  let strokes = '';
  sprout.branches.forEach((branch, index) => {
    const hidden = fixed(branch.length + branch.width, 1);
    let frames = '';
    for (let sample = 0; sample <= introSamples; sample += 1) {
      const grown = Math.min(1, Math.max(0, (reach(sample / introSamples) - branch.start) / branch.span));
      const offset = grown <= 0 ? hidden : fixed(branch.length * (1 - grown), 2);
      frames += `${percent(growDelayMs + (growMs * sample) / introSamples)}%{stroke-dashoffset:${offset}}`;
    }
    style += `.b${index}{animation:b${index} ${total}ms linear ${repeat}}@keyframes b${index}{0%{stroke-dashoffset:${hidden}}${frames}100%{stroke-dashoffset:0}}`;
    strokes += `<path class="b${index}" d="${branch.d}" fill="none" stroke="${ink}" stroke-width="${branch.width}" stroke-linecap="round" stroke-dasharray="${branch.length} ${fixed(branch.length * 2 + branch.width, 1)}"/>`;
  });
  style = `@media (prefers-reduced-motion:no-preference){${style}}`;
  const margin = background ? badge.width / 4 : badge.width / 16;
  const size = badge.width + margin * 2;
  const frame = `${badge.minX - margin} ${badge.minY - margin} ${size} ${size}`;
  const back = background ? `<rect x="${badge.minX - margin}" y="${badge.minY - margin}" width="${size}" height="${size}" rx="${badge.width / 16}" fill="${background}"/>` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${frame}" width="${size}" height="${size}"><style>.moon{transform-origin:${center}px ${center}px}${style}</style>` +
    `<defs><clipPath id="disc"><circle cx="${center}" cy="${center}" r="${badge.width / 2}"/></clipPath></defs>${back}` +
    `<g class="moon"><circle cx="${center}" cy="${center}" r="${badge.width / 2}" fill="${yellow}"/>` +
    `<g clip-path="url(#disc)">${strokes}</g><path fill="${yellow}" d="${badge.d}"/></g></svg>\n`
  );
}

function introSpec(sprout) {
  return `${JSON.stringify({ colors: { disc: yellow, antler: ink }, viewBox: '0 0 512 512', ...sprout }, null, 2)}\n`;
}

function botEye({ shape, gazes }, pose, index) {
  const side = index === 0 ? 'left' : 'right';
  const [cx, cy] = shape.eye.centers[index];
  const { width, height, radius } = shape.eye;
  const look = gazes[pose.gaze ?? 'up-right'][side] ?? {};
  const [moveX, moveY] = look.move ?? [0, 0];
  const [lookX, lookY] = look.scale ?? [1, 1];
  const size = pose.size ?? 1;
  const open = pose.open?.[side] ?? 1;
  const grow = Math.max(0, lookY * size - 1) * (height / 2);
  const top = pose.lids?.top ?? {};
  const tilt = (top.tilt ?? 0) * (index === 0 ? 1 : -1);
  const eyeTop = cy - height / 2;
  const lidX = cx - shape.lid.width / 2;
  return (
    `<g transform="translate(${moveX} ${moveY}) rotate(${look.tilt ?? 0} ${cx} ${cy})">` +
    `<g transform="translate(${cx} ${cy}) scale(${fixed(lookX * size, 3)} ${fixed(lookY * size * open, 3)}) translate(${-cx} ${-cy})">` +
    `<rect x="${cx - width / 2}" y="${eyeTop}" width="${width}" height="${height}" rx="${radius}" fill="${ink}"/></g>` +
    `<rect x="${lidX}" y="${eyeTop - shape.lid.height}" width="${shape.lid.width}" height="${shape.lid.height}" fill="${yellow}" transform="translate(0 ${fixed((top.y ?? 0) - grow, 3)}) rotate(${tilt} ${cx} ${eyeTop})"/>` +
    `<rect x="${lidX}" y="${eyeTop + height}" width="${shape.lid.width}" height="${shape.lid.height}" fill="${yellow}" transform="translate(0 ${fixed((pose.lids?.bottom?.y ?? 0) + grow, 3)})"/>` +
    `</g>`
  );
}

function botBody(bot, pose, antler, clip) {
  const { disc, antler: horn, body } = bot.shape;
  const [bx, by] = body.pivot;
  const [scaleX, scaleY] = pose.body?.scale ?? [1, 1];
  const lift = fixed(by + (pose.body?.y ?? 0), 3);
  const branches = horn.branches.map((branch) => `<path d="${branch.d}" stroke-width="${branch.width}"/>`).join('');
  const [pivotX, pivotY] = horn.pivot;
  const antlers = horn.roots
    .map(([x, y], index) => {
      const side = index === 0 ? 'left' : 'right';
      const mirror = index === 0 ? '' : ' scale(-1 1)';
      return `<g transform="translate(${x} ${y})${mirror}"><g transform="rotate(${pose.antlers?.[side] ?? 0} ${pivotX} ${pivotY})">${branches}</g></g>`;
    })
    .join('');
  const eyes = bot.shape.eye.centers.map((_, index) => botEye(bot, pose, index)).join('');
  return (
    `<defs><clipPath id="${clip}"><circle cx="${disc.cx}" cy="${disc.cy}" r="${disc.clip}"/></clipPath></defs>` +
    `<g transform="translate(${bx} ${lift}) rotate(${pose.body?.tilt ?? 0}) scale(${scaleX} ${scaleY}) translate(${-bx} ${-by})">` +
    `<g fill="none" stroke="${antler}" stroke-linecap="round" stroke-linejoin="round">${antlers}</g>` +
    `<circle cx="${disc.cx}" cy="${disc.cy}" r="${disc.r}" fill="${yellow}"/>` +
    `<g clip-path="url(#${clip})"><g transform="translate(${pose.eyes?.x ?? 0} ${pose.eyes?.y ?? 0})">${eyes}</g></g>` +
    `</g>`
  );
}

function botSvg(bot, pose, antler) {
  const [, , width, height] = bot.shape.viewBox.split(/\s+/).map(Number);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bot.shape.viewBox}" width="${width}" height="${height}">${botBody(bot, pose, antler, 'disc')}</svg>\n`;
}

function touchesEdge(buffer) {
  const { width, height, data } = PNG.sync.read(buffer);
  const filled = (x, y) => data[(y * width + x) * 4 + 3] > 0;
  for (let x = 0; x < width; x += 1) {
    if (filled(x, 0) || filled(x, height - 1)) {
      return true;
    }
  }
  for (let y = 0; y < height; y += 1) {
    if (filled(0, y) || filled(width - 1, y)) {
      return true;
    }
  }
  return false;
}

function botSheetSvg(bot, theme) {
  const cell = 160;
  const row = 200;
  const rows = Math.ceil(bot.poses.length / botColumns);
  const width = botColumns * cell + 32;
  const height = rows * row + 16;
  const dark = theme === 'dark';
  let body = dark ? `<rect width="${width}" height="${height}" rx="16" fill="${night}"/>` : '';
  bot.poses.forEach((pose, index) => {
    const x = 16 + (index % botColumns) * cell;
    const y = 16 + Math.floor(index / botColumns) * row;
    body += `<svg x="${x + 10}" y="${y}" width="140" height="140" viewBox="${bot.shape.viewBox}">${botBody(bot, pose, botThemes[theme], `disc-${pose.name}`)}</svg>`;
    body += `<text x="${x + cell / 2}" y="${y + 158}" text-anchor="middle" font-family="${sans}" font-size="15" font-weight="600" fill="${dark ? paper : ink}">${pose.label}</text>`;
    body += `<text x="${x + cell / 2}" y="${y + 178}" text-anchor="middle" font-family="${mono}" font-size="12" fill="${dark ? '#A3A6AB' : muted}">${pose.name}</text>`;
  });
  return sheet(width, height, body);
}

function nestedMascot(mascot, { cx, cy, height }) {
  const width = (height * mascot.width) / mascot.height;
  return `<svg x="${cx - width / 2}" y="${cy - height / 2}" width="${width}" height="${height}" viewBox="${mascot.viewBox}">${mascot.inner}</svg>`;
}

function artBody(art, paint) {
  const path = `<path fill="${paint.fill}" d="${art.d}"/>`;
  if (!paint.under) {
    return path;
  }
  const radius = art.width / 2 - art.width / 512;
  return `<circle cx="${art.minX + art.width / 2}" cy="${art.minY + art.height / 2}" r="${radius}" fill="${paint.under}"/>${path}`;
}

function logoSvg(art, paint) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${art.viewBox}" width="${art.width}" height="${art.height}">${artBody(art, paint)}</svg>\n`;
}

function placed(art, { x, y, height, paint }) {
  const scale = height / art.height;
  return `<g transform="translate(${x} ${y}) scale(${scale}) translate(${-art.minX} ${-art.minY})">${artBody(art, paint)}</g>`;
}

function framedSvg(art, { size, ratio, paint, background }) {
  const height = (size * ratio * art.height) / Math.max(art.width, art.height);
  const width = (height * art.width) / art.height;
  const back = background ? `<rect width="${size}" height="${size}" fill="${background}"/>` : '';
  const logo = placed(art, { x: (size - width) / 2, y: (size - height) / 2, height, paint });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">${back}${logo}</svg>`;
}

function png(svg, mode, value) {
  return Buffer.from(new Resvg(svg, { fitTo: { mode, value } }).render().asPng());
}

function icoFile(images) {
  const head = Buffer.alloc(6);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, data }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    return entry;
  });
  return Buffer.concat([head, ...entries, ...images.map((image) => image.data)]);
}

function icoImages(buffer) {
  const count = buffer.readUInt16LE(4);
  return Array.from({ length: count }, (_, index) => {
    const at = 6 + 16 * index;
    const length = buffer.readUInt32LE(at + 8);
    const offset = buffer.readUInt32LE(at + 12);
    return buffer.subarray(offset, offset + length);
  });
}

const mist = '#F5F5F5';
const line = '#E5E5E5';
const muted = '#4F5256';
const night = '#141517';
const guide = '#6B4EFF';
const guideSoft = '#EBE8FF';
const warn = '#E5484D';
const mono = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const sans = "Pretendard, 'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', sans-serif";

function previewSvg(badge, mark) {
  const panel = (x, background, markPaint) =>
    `<rect x="${x}" width="600" height="400" fill="${background}"/>` +
    placed(badge, { x: x + 60, y: 80, height: 240, paint: paints.color }) +
    placed(mark, { x: x + 300, y: 80, height: 240, paint: markPaint });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 400" width="1200" height="400">${panel(0, mist, paints.black)}${panel(600, ink, paints.yellow)}</svg>\n`;
}

function clearSpaceSvg(badge) {
  const size = 480;
  const diameter = 240;
  const space = diameter / 4;
  const start = (size - diameter) / 2 - space;
  const box = diameter + space * 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">` +
    `<rect width="${size}" height="${size}" fill="${paper}"/>` +
    `<rect x="${start}" y="${start}" width="${box}" height="${box}" fill="${guideSoft}"/>` +
    `<rect x="${start}" y="${start}" width="${box}" height="${box}" fill="none" stroke="${guide}" stroke-width="2" stroke-dasharray="8 6"/>` +
    `<rect x="${start}" y="${size / 2 - 1}" width="${space}" height="2" fill="${guide}"/>` +
    placed(badge, { x: (size - diameter) / 2, y: (size - diameter) / 2, height: diameter, paint: paints.color }) +
    `</svg>\n`
  );
}

function sheet(width, height, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="16" fill="${mist}"/>${body}</svg>\n`;
}

function centered(art, { cx, cy, height, paint }) {
  const width = (height * art.width) / art.height;
  return placed(art, { x: cx - width / 2, y: cy - height / 2, height, paint });
}

function label(x, y, text) {
  return `<text x="${x}" y="${y}" text-anchor="middle" font-family="${mono}" font-size="15" fill="${muted}">${text}</text>`;
}

function cardSvg(art, variant) {
  const onDark = variant === 'white' || variant === 'yellow';
  const background = onDark ? `<rect width="480" height="300" rx="16" fill="${ink}"/>` : '';
  return sheet(480, 300, background + centered(art, { cx: 240, cy: 150, height: 200, paint: paints[variant] }));
}

function mascotCardSvg(mascot) {
  return sheet(480, 360, nestedMascot(mascot, { cx: 240, cy: 180, height: 320 }));
}

function sizesSvg(badge) {
  const steps = [128, 64, 48, 32, 24, 16];
  const gap = 44;
  const baseline = 168;
  let x = 48;
  let body = '';
  for (const step of steps) {
    body += placed(badge, { x, y: baseline - step, height: step, paint: paints.color });
    body += label(x + step / 2, baseline + 40, step);
    x += step + gap;
  }
  return sheet(x + 4, 240, body);
}

function webIconsSvg(badge) {
  const appIcon =
    `<rect x="60" y="40" width="160" height="160" rx="36" fill="${ink}"/>` +
    centered(badge, { cx: 140, cy: 120, height: 131, paint: paints.color });
  const roundIcon =
    `<circle cx="360" cy="120" r="80" fill="${ink}"/>` +
    centered(badge, { cx: 360, cy: 120, height: 128, paint: paints.color });
  const tab =
    `<rect x="480" y="92" width="220" height="56" rx="12" fill="${paper}" stroke="${line}" stroke-width="2"/>` +
    centered(badge, { cx: 508, cy: 120, height: 16, paint: paints.color }) +
    `<rect x="530" y="114" width="96" height="12" rx="6" fill="${line}"/>` +
    `<rect x="672" y="113" width="14" height="14" rx="7" fill="${line}"/>`;
  return sheet(760, 240, appIcon + roundIcon + tab);
}

function socialSvg(badge) {
  const avatar = (cx) =>
    `<circle cx="${cx}" cy="140" r="100" fill="${ink}"/>` + centered(badge, { cx, cy: 140, height: 144, paint: paints.color });
  return sheet(520, 280, avatar(140) + `<rect x="270" y="20" width="230" height="240" rx="12" fill="${night}"/>` + avatar(385));
}

function colorsSvg() {
  const swatch = (x, fill, stroke) =>
    `<rect x="${x}" y="40" width="200" height="120" rx="12" fill="${fill}"${stroke ? ` stroke="${line}" stroke-width="2"` : ''}/>` +
    label(x + 100, 192, fill);
  return sheet(760, 220, swatch(40, yellow, false) + swatch(280, ink, false) + swatch(520, paper, true));
}

function dontsSvg(badge) {
  const cross = (x) =>
    `<circle cx="${x + 174}" cy="26" r="15" fill="${warn}"/>` +
    `<path d="M${x + 168} 20l12 12M${x + 180} 20l-12 12" stroke="${paper}" stroke-width="3" stroke-linecap="round"/>`;
  const panel = (index, inner, background = paper) => {
    const x = 20 + index * 220;
    return `<rect x="${x}" y="20" width="200" height="200" rx="12" fill="${background}"/>` + inner(x + 100, 120) + cross(x);
  };
  const around = (cx, cy, transform, paint) =>
    `<g transform="translate(${cx} ${cy}) ${transform} translate(${-cx} ${-cy})">${centered(badge, { cx, cy, height: 120, paint })}</g>`;
  return sheet(
    1120,
    240,
    panel(0, (cx, cy) => around(cx, cy, 'scale(1.35 0.8)', paints.color)) +
      panel(1, (cx, cy) => around(cx, cy, 'rotate(25)', paints.color)) +
      panel(2, (cx, cy) => around(cx, cy, '', { fill: '#3B82F6' })) +
      panel(3, (cx, cy) => around(cx, cy, '', { fill: ink, under: yellow })) +
      panel(4, (cx, cy) => around(cx, cy, '', paints.black), '#2B2B30'),
  );
}

function webManifest() {
  const icons = [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ];
  const manifest = { name: '공모전헌터', short_name: '공모전헌터', icons, theme_color: ink, background_color: ink };
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

async function outputs() {
  const badge = await loadArt('badge');
  const mark = await loadArt('mark');
  const files = new Map();

  for (const art of [badge, mark]) {
    for (const variant of variants[art.name]) {
      const base = `logos/${art.name}/${variant}/${brand}-${art.name}-${variant}`;
      const svg = logoSvg(art, paints[variant]);
      files.set(`${base}.svg`, svg);
      for (const size of logoSizes) {
        files.set(`${base}-${size}.png`, png(svg, 'width', size));
      }
    }
    files.set(`logos/${art.name}/currentcolor/${brand}-${art.name}-currentcolor.svg`, logoSvg(art, paints.currentcolor));
  }

  for (const name of mascots) {
    const mascot = await loadMascot(name);
    const base = `mascot/${name}/${brand}-mascot-${name}`;
    files.set(`${base}.svg`, mascot.text);
    for (const size of mascotSizes) {
      files.set(`${base}-${size}.png`, png(mascot.text, 'width', size));
    }
    files.set(`docs/cards/mascot-${name}.svg`, mascotCardSvg(mascot));
  }

  const badgeColor = logoSvg(badge, paints.color);
  files.set('web/favicon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${badge.viewBox}">${artBody(badge, paints.color)}</svg>\n`);
  files.set('web/favicon.ico', icoFile([16, 32, 48].map((size) => ({ size, data: png(badgeColor, 'width', size) }))));
  files.set('web/apple-touch-icon.png', png(framedSvg(badge, { size: 512, ratio: 0.82, paint: paints.color, background: ink }), 'width', 180));
  files.set('web/icon-192.png', png(badgeColor, 'width', 192));
  files.set('web/icon-512.png', png(badgeColor, 'width', 512));
  files.set('web/icon-maskable-512.png', png(framedSvg(badge, { size: 512, ratio: 0.8, paint: paints.color, background: ink }), 'width', 512));
  files.set('web/site.webmanifest', webManifest());

  files.set(`social/${brand}-avatar.png`, png(framedSvg(badge, { size: 1024, ratio: 0.72, paint: paints.color, background: ink }), 'width', 1024));

  files.set('docs/preview.svg', previewSvg(badge, mark));
  files.set('docs/clear-space.svg', clearSpaceSvg(badge));
  for (const art of [badge, mark]) {
    for (const variant of variants[art.name]) {
      files.set(`docs/cards/${art.name}-${variant}.svg`, cardSvg(art, variant));
    }
  }
  files.set('docs/sizes.svg', sizesSvg(badge));
  files.set('docs/web-icons.svg', webIconsSvg(badge));
  files.set('docs/social.svg', socialSvg(badge));
  files.set('docs/colors.svg', colorsSvg());
  files.set('docs/donts.svg', dontsSvg(badge));

  const sprout = await loadSprout();
  files.set(`motion/${brand}-intro.svg`, introSvg(badge, sprout, { loop: false }));
  files.set(`motion/${brand}-intro-spec.json`, introSpec(sprout));
  files.set('docs/cards/intro.svg', introSvg(badge, sprout, { loop: true, background: mist }));

  const bot = await loadBot();
  for (const pose of bot.poses) {
    for (const [theme, antler] of Object.entries(botThemes)) {
      const base = `bot/${pose.name}/${brand}-bot-${pose.name}-${theme}`;
      const svg = botSvg(bot, pose, antler);
      files.set(`${base}.svg`, svg);
      for (const size of botSizes) {
        const image = png(svg, 'width', size);
        if (touchesEdge(image)) {
          throw new Error(`src/bot/poses.json의 ${pose.name} 자세가 판 가장자리에 닿아요. 몸이나 뿔을 덜 움직여 주세요.`);
        }
        files.set(`${base}-${size}.png`, image);
      }
    }
  }
  for (const theme of Object.keys(botThemes)) {
    files.set(`docs/bot-${theme}.svg`, botSheetSvg(bot, theme));
  }
  return files;
}

async function listFiles(dir) {
  let entries;
  try {
    entries = await readdir(join(root, dir), { withFileTypes: true });
  } catch {
    return [];
  }
  const nested = await Promise.all(
    entries.map((entry) => (entry.isDirectory() ? listFiles(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`])),
  );
  return nested.flat().filter((path) => !path.endsWith('.DS_Store'));
}

function samePng(a, b) {
  const left = PNG.sync.read(a);
  const right = PNG.sync.read(b);
  if (left.width !== right.width || left.height !== right.height) {
    return false;
  }
  return left.data.every((value, index) => Math.abs(value - right.data[index]) <= pixelTolerance);
}

function sameFile(path, expected, actual) {
  if (typeof expected === 'string') {
    return expected === actual.toString('utf8');
  }
  if (path.endsWith('.png')) {
    return samePng(expected, actual);
  }
  if (path.endsWith('.ico')) {
    const left = icoImages(expected);
    const right = icoImages(actual);
    return left.length === right.length && left.every((image, index) => samePng(image, right[index]));
  }
  return expected.equals(actual);
}

async function check(files) {
  const present = (await Promise.all(generatedDirs.map((dir) => listFiles(dir)))).flat();
  const problems = present.filter((path) => !files.has(path)).map((path) => `남는 파일: ${path}`);
  for (const [path, expected] of files) {
    let actual;
    try {
      actual = await readFile(join(root, path));
    } catch {
      problems.push(`빠진 파일: ${path}`);
      continue;
    }
    if (!sameFile(path, expected, actual)) {
      problems.push(`원본과 다른 파일: ${path}`);
    }
  }
  if (problems.length > 0) {
    console.error(problems.join('\n'));
    console.error('\nsrc/의 원본과 만든 파일이 맞지 않아요. npm run build로 다시 만들어 함께 커밋해 주세요.');
    process.exit(1);
  }
  console.log(`파일 ${files.size}개가 src/의 원본과 맞아요.`);
}

async function build(files) {
  await Promise.all(generatedDirs.map((dir) => rm(join(root, dir), { recursive: true, force: true })));
  for (const [path, content] of files) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
  console.log(`파일 ${files.size}개를 만들었어요.`);
}

const files = await outputs();
await (checking ? check(files) : build(files));
