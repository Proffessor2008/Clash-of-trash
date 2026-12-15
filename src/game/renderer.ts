import { QUALITY_PRESETS, type GraphicsQuality } from './quality';
import { getRigSprite, initRigSprites, SPRITE_SCALE } from './rigSprites';
import {
  ARENA_H,
  ARENA_W,
  BRIDGE_HALF_W,
  BRIDGE_LEFT_X,
  BRIDGE_RIGHT_X,
  CARDS,
  DEPLOY_MARGIN_RIVER,
  PLAY_BOTTOM,
  PLAY_LEFT,
  PLAY_RIGHT,
  PLAY_TOP,
  PENTAGON_OFFSETS,
  POCKET_BLUE_MIN_Y,
  POCKET_RED_MAX_Y,
  RIVER_BOTTOM,
  RIVER_HALF_H,
  RIVER_TOP,
  RIVER_Y,
  SWARM_OFFSETS,
  TEAM_PALETTE,
  TOWER_POSITIONS,
  TRIO_OFFSETS,
  getEnemyTeam,
  getUnitAltitude,
} from './constants';
import type { GameEngine } from './engine';
import type {
  ArenaId,
  ArenaTheme,
  BeamEffect,
  CardId,
  Decal,
  HasteZone,
  MuzzleFlash,
  Particle,
  PreviewInput,
  Projectile,
  TimedBomb,
  Team,
  Tower,
  Unit,
} from './types';

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  sides: number,
  rotation = 0
): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotation + (Math.PI * 2 * i) / sides;
    const px = x + Math.cos(a) * radius;
    const py = y + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawFacetedCrystal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  hTop: number,
  hBot: number,
  lightCol: string,
  midCol: string,
  darkCol: string,
  rimCol: string
): void {
  // Left lit facet
  ctx.beginPath();
  ctx.moveTo(cx, cy - hTop);
  ctx.lineTo(cx - w, cy);
  ctx.lineTo(cx - w * 0.34, cy + hBot * 0.16);
  ctx.closePath();
  ctx.fillStyle = lightCol;
  ctx.fill();

  // Right shaded facet
  ctx.beginPath();
  ctx.moveTo(cx, cy - hTop);
  ctx.lineTo(cx + w, cy);
  ctx.lineTo(cx + w * 0.34, cy + hBot * 0.16);
  ctx.closePath();
  ctx.fillStyle = darkCol;
  ctx.fill();

  // Lower left facet
  ctx.beginPath();
  ctx.moveTo(cx - w, cy);
  ctx.lineTo(cx, cy + hBot);
  ctx.lineTo(cx - w * 0.34, cy + hBot * 0.16);
  ctx.closePath();
  ctx.fillStyle = midCol;
  ctx.fill();

  // Lower right deep facet
  ctx.beginPath();
  ctx.moveTo(cx + w, cy);
  ctx.lineTo(cx, cy + hBot);
  ctx.lineTo(cx + w * 0.34, cy + hBot * 0.16);
  ctx.closePath();
  ctx.fillStyle = darkCol;
  ctx.fill();

  // Center luminous plane (upper & lower)
  const cg = ctx.createLinearGradient(cx, cy - hTop, cx, cy + hBot);
  cg.addColorStop(0, '#ffffff');
  cg.addColorStop(0.32, lightCol);
  cg.addColorStop(0.76, midCol);
  cg.addColorStop(1, darkCol);
  ctx.beginPath();
  ctx.moveTo(cx, cy - hTop);
  ctx.lineTo(cx + w * 0.34, cy + hBot * 0.16);
  ctx.lineTo(cx, cy + hBot);
  ctx.lineTo(cx - w * 0.34, cy + hBot * 0.16);
  ctx.closePath();
  ctx.fillStyle = cg;
  ctx.fill();

  // Sharp crystalline outer silhouette edge
  ctx.beginPath();
  ctx.moveTo(cx, cy - hTop);
  ctx.lineTo(cx + w, cy);
  ctx.lineTo(cx, cy + hBot);
  ctx.lineTo(cx - w, cy);
  ctx.closePath();
  ctx.strokeStyle = rimCol;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Crisp inner vertical specular seam
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(cx, cy - hTop + 2);
  ctx.lineTo(cx, cy + hBot * 0.6);
  ctx.stroke();
}

function drawTileGlyph(
  c: CanvasRenderingContext2D,
  shape: ArenaTheme['glyphShape'],
  cx: number,
  cy: number,
  size: number
): void {
  if (shape === 'hex') {
    drawPolygon(c, cx, cy, size, 6, Math.PI / 6);
    c.stroke();
  } else if (shape === 'snowflake') {
    for (let i = 0; i < 3; i++) {
      const a = (Math.PI * i) / 3;
      c.beginPath();
      c.moveTo(cx - Math.cos(a) * size, cy - Math.sin(a) * size);
      c.lineTo(cx + Math.cos(a) * size, cy + Math.sin(a) * size);
      c.stroke();
    }
    drawPolygon(c, cx, cy, size * 0.42, 6, 0);
    c.stroke();
  } else if (shape === 'chevron') {
    c.beginPath();
    c.moveTo(cx - size * 0.85, cy + size * 0.35);
    c.lineTo(cx, cy - size * 0.45);
    c.lineTo(cx + size * 0.85, cy + size * 0.35);
    c.moveTo(cx - size * 0.52, cy + size * 0.72);
    c.lineTo(cx, cy + size * 0.14);
    c.lineTo(cx + size * 0.52, cy + size * 0.72);
    c.stroke();
  } else if (shape === 'circle') {
    c.beginPath();
    c.arc(cx, cy, size * 0.85, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(cx, cy, size * 0.36, 0, Math.PI * 2);
    c.stroke();
  } else if (shape === 'sun') {
    drawPolygon(c, cx, cy, size * 0.9, 4, 0);
    c.stroke();
    c.beginPath();
    c.arc(cx, cy, size * 0.42, 0, Math.PI * 2);
    c.stroke();
  } else if (shape === 'wave') {
    for (let row = -1; row <= 1; row++) {
      const oy = cy + row * size * 0.46;
      c.beginPath();
      c.moveTo(cx - size, oy);
      c.bezierCurveTo(cx - size * 0.45, oy - size * 0.34, cx - size * 0.1, oy + size * 0.34, cx + size * 0.35, oy);
      c.bezierCurveTo(cx + size * 0.6, oy - size * 0.22, cx + size * 0.82, oy - size * 0.06, cx + size, oy);
      c.stroke();
    }
  } else if (shape === 'grid') {
    const g = size * 0.82;
    c.strokeRect(cx - g, cy - g, g * 2, g * 2);
    c.beginPath();
    c.moveTo(cx, cy - g);
    c.lineTo(cx, cy + g);
    c.moveTo(cx - g, cy);
    c.lineTo(cx + g, cy);
    c.stroke();
    c.fillStyle = c.strokeStyle;
    c.fillRect(cx - g * 0.46, cy - g * 0.46, g * 0.36, g * 0.36);
    c.fillRect(cx + g * 0.1, cy + g * 0.1, g * 0.36, g * 0.36);
  } else if (shape === 'gear') {
    c.beginPath();
    c.arc(cx, cy, size * 0.62, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(cx, cy, size * 0.26, 0, Math.PI * 2);
    c.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * i) / 4;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * size * 0.62, cy + Math.sin(a) * size * 0.62);
      c.lineTo(cx + Math.cos(a) * size * 0.88, cy + Math.sin(a) * size * 0.88);
      c.stroke();
    }
  } else if (shape === 'bolt') {
    c.beginPath();
    c.moveTo(cx + size * 0.22, cy - size);
    c.lineTo(cx - size * 0.42, cy - size * 0.08);
    c.lineTo(cx + size * 0.08, cy - size * 0.08);
    c.lineTo(cx - size * 0.24, cy + size);
    c.lineTo(cx + size * 0.44, cy + size * 0.04);
    c.lineTo(cx - size * 0.04, cy + size * 0.04);
    c.closePath();
    c.stroke();
  } else if (shape === 'shell') {
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.arc(cx, cy + size * 0.55, size * (0.3 + i * 0.22), Math.PI * 1.08, Math.PI * 1.92);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(cx, cy + size * 0.55);
    c.lineTo(cx, cy - size * 0.55);
    c.stroke();
  } else if (shape === 'aurora') {
    for (let band = 0; band < 3; band++) {
      const bx = cx + (band - 1) * size * 0.48;
      c.beginPath();
      c.moveTo(bx, cy + size);
      c.bezierCurveTo(bx - size * 0.42, cy + size * 0.2, bx + size * 0.42, cy - size * 0.2, bx, cy - size);
      c.stroke();
    }
  } else {
    c.beginPath();
    c.moveTo(cx, cy - size);
    c.lineTo(cx + size * 0.28, cy - size * 0.28);
    c.lineTo(cx + size, cy);
    c.lineTo(cx + size * 0.28, cy + size * 0.28);
    c.lineTo(cx, cy + size);
    c.lineTo(cx - size * 0.28, cy + size * 0.28);
    c.lineTo(cx - size, cy);
    c.lineTo(cx - size * 0.28, cy - size * 0.28);
    c.closePath();
    c.stroke();
  }
}


function alphaColor(color: string, alpha: number): string {
  const h = color.trim();
  if (h.startsWith('#') && (h.length === 7 || h.length === 4)) {
    const full =
      h.length === 4
        ? `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}`
        : h;
    const r = parseInt(full.slice(1, 3), 16);
    const g = parseInt(full.slice(3, 5), 16);
    const b = parseInt(full.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return h;
}

function drawArenaGlow(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string
): void {
  const g = c.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, radius, 0, Math.PI * 2);
  c.fill();
}

function drawGear(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  teeth: number,
  fill: string,
  stroke: string,
  alpha = 1,
  rotation = 0
): void {
  c.save();
  c.globalAlpha = alpha;
  c.translate(x, y);
  c.rotate(rotation);
  c.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const a = (Math.PI * i) / teeth;
    const rr = i % 2 === 0 ? radius : radius * 0.8;
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = stroke;
  c.lineWidth = 1.4;
  c.stroke();

  c.beginPath();
  c.arc(0, 0, radius * 0.34, 0, Math.PI * 2);
  c.fillStyle = 'rgba(4, 8, 16, 0.72)';
  c.fill();
  c.strokeStyle = stroke;
  c.lineWidth = 1.2;
  c.stroke();
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI * i) / 2;
    c.beginPath();
    c.moveTo(Math.cos(a) * radius * 0.34, Math.sin(a) * radius * 0.34);
    c.lineTo(Math.cos(a) * radius * 0.66, Math.sin(a) * radius * 0.66);
    c.stroke();
  }
  c.restore();
}

function drawCrystalCluster(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  light: string,
  mid: string,
  dark: string,
  rim: string
): void {
  drawArenaGlow(c, x, y, 42 * scale, alphaColor(rim, 0.16));
  drawFacetedCrystal(c, x - 7 * scale, y + 4 * scale, 7 * scale, 19 * scale, 15 * scale, light, mid, dark, rim);
  drawFacetedCrystal(c, x + 8 * scale, y + 6 * scale, 6 * scale, 14 * scale, 12 * scale, light, mid, dark, rim);
  drawFacetedCrystal(c, x, y - 4 * scale, 8 * scale, 24 * scale, 18 * scale, '#ffffff', mid, dark, rim);
}

/** Static arena set dressing drawn on the floor before lanes and tower pads. */
function drawArenaDecor(c: CanvasRenderingContext2D, arena: ArenaTheme): void {
  switch (arena.decor) {
    case 'bastion': {
      const top = arena.cornerTop;
      const bot = arena.cornerBot;
      for (const [cx, cy, col] of [
        [48, 66, top],
        [492, 66, top],
        [48, 754, bot],
        [492, 754, bot],
      ] as const) {
        drawArenaGlow(c, cx, cy, 42, alphaColor(col, 0.16));
        for (const [ox, oy, r] of [
          [0, 0, 13],
          [-17, 8, 8],
          [16, 10, 7],
        ] as const) {
          c.strokeStyle = alphaColor(col, 0.34);
          c.lineWidth = 1.3;
          drawPolygon(c, cx + ox, cy + oy, r, 6, Math.PI / 6);
          c.stroke();
          c.fillStyle = alphaColor(col, 0.08);
          c.fill();
        }
      }
      for (const [y, col] of [
        [252, top],
        [300, top],
        [520, bot],
        [568, bot],
      ] as const) {
        c.strokeStyle = alphaColor(col, 0.28);
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(PLAY_LEFT, y);
        c.lineTo(PLAY_LEFT + 34, y);
        c.lineTo(PLAY_LEFT + 46, y + 12);
        c.lineTo(PLAY_LEFT + 68, y + 12);
        c.stroke();
        c.fillStyle = alphaColor(col, 0.5);
        c.beginPath();
        c.arc(PLAY_LEFT + 70, y + 12, 2.4, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.moveTo(PLAY_RIGHT, y + 24);
        c.lineTo(PLAY_RIGHT - 34, y + 24);
        c.lineTo(PLAY_RIGHT - 46, y + 12);
        c.lineTo(PLAY_RIGHT - 68, y + 12);
        c.stroke();
        c.beginPath();
        c.arc(PLAY_RIGHT - 70, y + 12, 2.4, 0, Math.PI * 2);
        c.fill();
      }
      break;
    }
    case 'frost': {
      const clusters: Array<[number, number, number]> = [
        [42, 58, 1],
        [492, 62, 1],
        [40, 176, 0.72],
        [498, 188, 0.72],
        [36, 322, 0.9],
        [500, 336, 0.9],
        [36, 506, 0.84],
        [498, 492, 0.84],
        [42, 640, 0.72],
        [496, 652, 0.72],
        [46, 752, 1],
        [492, 758, 1],
      ];
      for (const [x, y, s] of clusters) {
        drawCrystalCluster(c, x, y, s, '#f0f9ff', '#a5f3fc', '#0e7490', '#e0f2fe');
      }
      c.fillStyle = 'rgba(224, 242, 254, 0.055)';
      for (const [x, y, rx, ry] of [
        [70, 86, 52, 20],
        [470, 86, 52, 20],
        [70, 732, 52, 22],
        [470, 732, 52, 22],
      ] as const) {
        c.beginPath();
        c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        c.fill();
      }
      break;
    }
    case 'forge': {
      const spire = (x: number, baseY: number, h: number, w: number, up: boolean) => {
        const dir = up ? -1 : 1;
        c.beginPath();
        c.moveTo(x - w, baseY);
        c.lineTo(x - w * 0.35, baseY + dir * h * 0.58);
        c.lineTo(x, baseY + dir * h);
        c.lineTo(x + w * 0.42, baseY + dir * h * 0.52);
        c.lineTo(x + w, baseY);
        c.closePath();
        c.fillStyle = '#140a08';
        c.fill();
        c.strokeStyle = 'rgba(251, 146, 60, 0.28)';
        c.lineWidth = 1.1;
        c.stroke();
        c.strokeStyle = 'rgba(254, 240, 138, 0.28)';
        c.lineWidth = 0.8;
        c.beginPath();
        c.moveTo(x - w * 0.1, baseY + dir * 4);
        c.lineTo(x, baseY + dir * h * 0.7);
        c.stroke();
      };
      for (const [x, y, h, w] of [
        [38, 84, 36, 13],
        [56, 92, 24, 9],
        [44, 250, 44, 15],
        [40, 332, 28, 11],
        [494, 262, 40, 14],
        [506, 348, 28, 10],
        [38, 520, 34, 12],
        [48, 592, 44, 15],
        [496, 566, 40, 14],
        [490, 650, 30, 11],
        [48, 748, 36, 13],
        [492, 742, 40, 14],
      ] as const) {
        spire(x, y, h, w, y < ARENA_H / 2);
      }
      for (const [x, y] of [
        [42, 208],
        [498, 214],
        [44, 462],
        [496, 468],
        [46, 678],
        [494, 676],
      ] as const) {
        drawArenaGlow(c, x, y, 34, 'rgba(249, 115, 22, 0.26)');
        c.strokeStyle = 'rgba(254, 240, 138, 0.46)';
        c.lineWidth = 1.4;
        c.beginPath();
        c.ellipse(x, y, 12, 5, 0, 0, Math.PI * 2);
        c.stroke();
        c.fillStyle = 'rgba(251, 146, 60, 0.34)';
        c.beginPath();
        c.ellipse(x, y, 8, 3, 0, 0, Math.PI * 2);
        c.fill();
      }
      break;
    }
    case 'biolab': {
      const vine = (x0: number, y0: number, x1: number, y1: number, bend: number, col: string) => {
        c.strokeStyle = col;
        c.lineWidth = 2.2;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(x0, y0);
        c.quadraticCurveTo((x0 + x1) / 2 + bend, (y0 + y1) / 2, x1, y1);
        c.stroke();
        c.fillStyle = alphaColor(col, 0.24);
        for (let t = 0.2; t < 0.9; t += 0.24) {
          const mx = x0 * (1 - t) * (1 - t) + 2 * (1 - t) * t * ((x0 + x1) / 2 + bend) + t * t * x1;
          const my = y0 * (1 - t) * (1 - t) + 2 * (1 - t) * t * ((y0 + y1) / 2) + t * t * y1;
          c.beginPath();
          c.ellipse(mx + 4, my - 2, 5, 2.2, t * 2, 0, Math.PI * 2);
          c.fill();
        }
      };
      vine(PLAY_LEFT, 92, 64, 172, 22, 'rgba(52, 211, 153, 0.3)');
      vine(PLAY_LEFT + 4, 300, 36, 362, -14, 'rgba(110, 231, 183, 0.26)');
      vine(PLAY_LEFT + 2, 512, 46, 566, 16, 'rgba(52, 211, 153, 0.28)');
      vine(PLAY_RIGHT, 96, 476, 176, -22, 'rgba(52, 211, 153, 0.3)');
      vine(PLAY_RIGHT - 2, 320, 506, 382, 14, 'rgba(110, 231, 183, 0.26)');
      vine(PLAY_RIGHT - 2, 500, 494, 560, -16, 'rgba(52, 211, 153, 0.28)');
      for (const [x, y, col] of [
        [56, 208, 'rgba(110, 231, 183, 0.5)'],
        [486, 220, 'rgba(163, 230, 53, 0.46)'],
        [48, 444, 'rgba(45, 212, 191, 0.44)'],
        [492, 436, 'rgba(110, 231, 183, 0.48)'],
        [58, 692, 'rgba(163, 230, 53, 0.42)'],
        [482, 686, 'rgba(45, 212, 191, 0.42)'],
      ] as const) {
        drawArenaGlow(c, x, y, 28, alphaColor(col, 0.32));
        c.fillStyle = col;
        c.beginPath();
        c.arc(x, y, 4.2, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = 'rgba(236, 253, 245, 0.45)';
        c.lineWidth = 1;
        c.beginPath();
        c.arc(x, y, 8, 0, Math.PI * 2);
        c.stroke();
      }
      break;
    }
    case 'ziggurat': {
      const obelisk = (x: number, baseY: number, h: number, w: number, up: boolean) => {
        const dir = up ? -1 : 1;
        drawArenaGlow(c, x, baseY + dir * h * 0.5, 40, 'rgba(251, 191, 36, 0.16)');
        c.beginPath();
        c.moveTo(x - w, baseY);
        c.lineTo(x - w * 0.72, baseY + dir * h * 0.82);
        c.lineTo(x, baseY + dir * h);
        c.lineTo(x + w * 0.72, baseY + dir * h * 0.82);
        c.lineTo(x + w, baseY);
        c.closePath();
        const g = c.createLinearGradient(x - w, baseY, x + w, baseY + dir * h);
        g.addColorStop(0, 'rgba(253, 230, 138, 0.86)');
        g.addColorStop(0.5, 'rgba(245, 158, 11, 0.8)');
        g.addColorStop(1, 'rgba(120, 53, 15, 0.9)');
        c.fillStyle = g;
        c.fill();
        c.strokeStyle = 'rgba(66, 32, 6, 0.9)';
        c.lineWidth = 1.4;
        c.stroke();
        c.fillStyle = 'rgba(255, 251, 235, 0.72)';
        c.beginPath();
        c.moveTo(x, baseY + dir * (h - 7));
        c.lineTo(x + 3.4, baseY + dir * (h - 12));
        c.lineTo(x, baseY + dir * (h - 17));
        c.lineTo(x - 3.4, baseY + dir * (h - 12));
        c.closePath();
        c.fill();
      };
      obelisk(46, 322, 52, 9, true);
      obelisk(494, 322, 52, 9, true);
      obelisk(46, 512, 48, 8, true);
      obelisk(494, 512, 48, 8, true);
      for (const [x, y] of [
        [48, 64],
        [492, 64],
        [48, 756],
        [492, 756],
      ] as const) {
        drawArenaGlow(c, x, y, 34, 'rgba(253, 224, 71, 0.22)');
        c.strokeStyle = 'rgba(254, 243, 199, 0.56)';
        c.lineWidth = 1.4;
        c.beginPath();
        c.arc(x, y, 11, 0, Math.PI * 2);
        c.stroke();
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * i) / 4;
          c.beginPath();
          c.moveTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14);
          c.lineTo(x + Math.cos(a) * 20, y + Math.sin(a) * 20);
          c.stroke();
        }
        c.fillStyle = 'rgba(254, 243, 199, 0.72)';
        c.beginPath();
        c.arc(x, y, 4.2, 0, Math.PI * 2);
        c.fill();
      }
      break;
    }
    case 'astral': {
      const portal = (x: number, y: number, col: string) => {
        drawArenaGlow(c, x, y, 40, alphaColor(col, 0.18));
        c.save();
        c.translate(x, y);
        c.rotate(-0.35);
        c.strokeStyle = alphaColor(col, 0.4);
        c.lineWidth = 1.6;
        c.setLineDash([9, 6]);
        c.beginPath();
        c.ellipse(0, 0, 26, 14, 0, 0, Math.PI * 2);
        c.stroke();
        c.setLineDash([]);
        c.strokeStyle = alphaColor(col, 0.28);
        c.beginPath();
        c.ellipse(0, 0, 17, 9, 0, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      };
      portal(52, 318, '#f0abfc');
      portal(488, 318, '#c4b5fd');
      portal(52, 520, '#c4b5fd');
      portal(488, 520, '#f0abfc');
      for (const [x, y, col] of [
        [48, 62, '#f0abfc'],
        [492, 62, '#c4b5fd'],
        [48, 756, '#c4b5fd'],
        [492, 756, '#f0abfc'],
      ] as const) {
        drawArenaGlow(c, x, y, 32, alphaColor(col, 0.2));
        c.strokeStyle = alphaColor(col, 0.44);
        c.lineWidth = 1.3;
        drawPolygon(c, x, y, 13, 4, Math.PI / 4);
        c.stroke();
        drawPolygon(c, x, y, 6, 4, 0);
        c.fillStyle = alphaColor(col, 0.5);
        c.fill();
      }
      c.strokeStyle = 'rgba(196, 181, 253, 0.1)';
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(60, 330);
      c.lineTo(120, 360);
      c.moveTo(480, 330);
      c.lineTo(420, 360);
      c.moveTo(60, 508);
      c.lineTo(120, 478);
      c.moveTo(480, 508);
      c.lineTo(420, 478);
      c.stroke();
      break;
    }
    case 'dunes': {
      const dune = (x: number, y: number, sx: number, sy: number, col: string) => {
        c.beginPath();
        c.moveTo(x, y);
        c.bezierCurveTo(x + 26 * sx, y - 22 * sy, x + 58 * sx, y + 12 * sy, x + 96 * sx, y - 8 * sy);
        c.bezierCurveTo(x + 62 * sx, y + 26 * sy, x + 22 * sx, y + 28 * sy, x, y + 22 * sy);
        c.closePath();
        c.fillStyle = col;
        c.fill();
      };
      dune(PLAY_LEFT, 108, 1, 1, 'rgba(251, 191, 36, 0.11)');
      dune(PLAY_RIGHT, 116, -1, 1, 'rgba(251, 191, 36, 0.1)');
      dune(PLAY_LEFT, 660, 1, 1, 'rgba(251, 113, 133, 0.1)');
      dune(PLAY_RIGHT, 668, -1, 1, 'rgba(251, 113, 133, 0.09)');
      dune(PLAY_LEFT, 300, 1.2, 1, 'rgba(253, 186, 116, 0.075)');
      dune(PLAY_RIGHT, 470, -1.2, 1, 'rgba(253, 186, 116, 0.075)');
      for (const [x, y] of [
        [56, 66],
        [484, 754],
      ] as const) {
        drawArenaGlow(c, x, y, 44, 'rgba(253, 224, 71, 0.22)');
        c.fillStyle = 'rgba(254, 240, 138, 0.5)';
        c.beginPath();
        c.arc(x, y, 13, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = 'rgba(254, 240, 138, 0.34)';
        c.lineWidth = 1.2;
        for (let i = 0; i < 10; i++) {
          const a = (Math.PI * i) / 5;
          c.beginPath();
          c.moveTo(x + Math.cos(a) * 18, y + Math.sin(a) * 18);
          c.lineTo(x + Math.cos(a) * 25, y + Math.sin(a) * 25);
          c.stroke();
        }
      }
      for (const [x, y, w, h] of [
        [40, 300, 15, 42],
        [486, 300, 15, 42],
        [40, 548, 15, 34],
        [486, 556, 15, 34],
      ] as const) {
        c.fillStyle = 'rgba(120, 53, 15, 0.86)';
        c.strokeStyle = 'rgba(253, 186, 116, 0.62)';
        c.lineWidth = 1.2;
        drawRoundedRect(c, x, y, w, h, 2);
        c.fill();
        c.stroke();
        c.fillStyle = 'rgba(254, 243, 199, 0.72)';
        drawPolygon(c, x + w / 2, y - 5, 7, 4, Math.PI / 4);
        c.fill();
      }
      break;
    }
    case 'neon': {
      for (const side of [0, 1]) {
        const baseX = side === 0 ? PLAY_LEFT : PLAY_RIGHT;
        for (let i = 0; i < 11; i++) {
          const y = 216 + i * 34;
          const h = 16 + ((i * 37) % 22);
          const w = 24 + ((i * 53) % 26);
          const x = side === 0 ? baseX + 4 : baseX - 4 - w;
          c.fillStyle = i % 3 === 0 ? 'rgba(15, 9, 34, 0.82)' : 'rgba(10, 8, 28, 0.74)';
          c.strokeStyle = i % 2 === 0 ? 'rgba(244, 114, 182, 0.34)' : 'rgba(34, 211, 238, 0.32)';
          c.lineWidth = 1;
          c.fillRect(x, y, w, h + 28);
          c.strokeRect(x, y, w, h + 28);
          for (let row = 0; row < 3; row++) {
            c.fillStyle = row % 2 === 0 ? 'rgba(244, 114, 182, 0.42)' : 'rgba(34, 211, 238, 0.4)';
            c.fillRect(x + 4, y + 5 + row * 7, Math.max(3, w - 12 - row * 4), 1.6);
          }
          c.fillStyle = i % 2 === 0 ? 'rgba(244, 114, 182, 0.62)' : 'rgba(34, 211, 238, 0.62)';
          c.fillRect(x + 2, y - 2, w - 4, 1.8);
        }
        const bx = side === 0 ? baseX + 10 : baseX - 48;
        for (const [y, col, h] of [
          [270, 'rgba(244, 114, 182, 0.34)', 46],
          [470, 'rgba(34, 211, 238, 0.32)', 40],
        ] as const) {
          drawArenaGlow(c, bx + 19, y + h / 2, 32, col);
          c.fillStyle = 'rgba(4, 3, 14, 0.8)';
          c.strokeStyle = col;
          c.lineWidth = 1.4;
          c.fillRect(bx, y, 38, h);
          c.strokeRect(bx, y, 38, h);
          for (let k = 0; k < 4; k++) {
            c.fillStyle = k % 2 === 0 ? 'rgba(244, 114, 182, 0.5)' : 'rgba(34, 211, 238, 0.46)';
            c.fillRect(bx + 5, y + 7 + k * 9, 28 - k * 4, 2);
          }
        }
      }
      c.strokeStyle = 'rgba(34, 211, 238, 0.12)';
      c.lineWidth = 0.9;
      for (let i = 0; i < 8; i++) {
        c.beginPath();
        c.moveTo(PLAY_LEFT + 8, 100 + i * 16);
        c.lineTo(PLAY_LEFT + 70 - i * 4, 100 + i * 16);
        c.moveTo(PLAY_RIGHT - 8, 700 - i * 16);
        c.lineTo(PLAY_RIGHT - 70 + i * 4, 700 - i * 16);
        c.stroke();
      }
      break;
    }
    case 'clockwork': {
      for (const [x, y, r, teeth] of [
        [48, 64, 29, 10],
        [492, 70, 24, 9],
        [46, 322, 38, 12],
        [494, 338, 30, 10],
        [44, 520, 28, 9],
        [496, 512, 36, 12],
        [48, 752, 26, 9],
        [492, 748, 32, 10],
      ] as const) {
        drawGear(c, x, y, r, teeth, 'rgba(52, 40, 24, 0.82)', 'rgba(214, 178, 106, 0.42)');
        drawGear(c, x, y, r * 0.46, teeth - 2, 'rgba(24, 20, 16, 0.8)', 'rgba(94, 234, 212, 0.32)');
      }
      for (const [x, y, w, h] of [
        [30, 206, 14, 104],
        [496, 188, 14, 108],
        [30, 430, 14, 96],
        [496, 420, 14, 102],
      ] as const) {
        c.fillStyle = 'rgba(34, 28, 20, 0.86)';
        c.strokeStyle = 'rgba(214, 178, 106, 0.36)';
        c.lineWidth = 1.2;
        drawRoundedRect(c, x, y, w, h, 5);
        c.fill();
        c.stroke();
        c.fillStyle = 'rgba(94, 234, 212, 0.38)';
        for (let k = 0; k < 5; k++) c.fillRect(x + 3, y + 10 + k * 18, w - 6, 1.6);
      }
      break;
    }
    case 'abyss': {
      const coral = (x: number, y: number, dir: number, col: string) => {
        drawArenaGlow(c, x, y, 34, alphaColor(col, 0.18));
        c.strokeStyle = col;
        c.lineCap = 'round';
        for (let i = -1; i <= 1; i++) {
          c.lineWidth = 2.4;
          c.beginPath();
          c.moveTo(x, y);
          c.bezierCurveTo(x + dir * 8, y - 16, x + dir * (16 + i * 7), y - 26, x + dir * (20 + i * 9), y - 42);
          c.stroke();
          c.lineWidth = 1.5;
          c.beginPath();
          c.moveTo(x + dir * (13 + i * 4), y - 24);
          c.lineTo(x + dir * (26 + i * 8), y - 34);
          c.stroke();
          c.fillStyle = alphaColor(col, 0.45);
          c.beginPath();
          c.arc(x + dir * (20 + i * 9), y - 43, 2.6, 0, Math.PI * 2);
          c.fill();
        }
      };
      for (const [x, y, dir, col] of [
        [44, 96, 1, 'rgba(251, 113, 133, 0.46)'],
        [496, 104, -1, 'rgba(253, 164, 175, 0.44)'],
        [40, 320, 1, 'rgba(45, 212, 191, 0.42)'],
        [500, 332, -1, 'rgba(94, 234, 212, 0.42)'],
        [42, 618, 1, 'rgba(253, 164, 175, 0.4)'],
        [498, 628, -1, 'rgba(251, 113, 133, 0.4)'],
        [46, 750, 1, 'rgba(45, 212, 191, 0.44)'],
        [494, 748, -1, 'rgba(94, 234, 212, 0.42)'],
      ] as const) {
        coral(x, y, dir, col);
      }
      c.strokeStyle = 'rgba(94, 234, 212, 0.22)';
      c.lineWidth = 2;
      for (const [x, y0, y1, amp] of [
        [56, 170, 250, 7],
        [484, 190, 270, 7],
        [54, 430, 500, 6],
        [486, 420, 490, 6],
      ] as const) {
        c.beginPath();
        c.moveTo(x, y0);
        for (let y = y0; y <= y1; y += 10) {
          c.lineTo(x + Math.sin(y * 0.12) * amp, y);
        }
        c.stroke();
      }
      for (const [x, y, r] of [
        [64, 240, 3],
        [478, 256, 2.4],
        [50, 470, 2.6],
        [492, 470, 3.2],
        [58, 690, 2.4],
        [482, 700, 2.8],
      ] as const) {
        drawArenaGlow(c, x, y, 16, 'rgba(94, 234, 212, 0.22)');
        c.fillStyle = 'rgba(167, 243, 208, 0.5)';
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = 'rgba(255, 255, 255, 0.32)';
        c.lineWidth = 0.7;
        c.stroke();
      }
      break;
    }
    case 'storm': {
      const bolt = (x: number, y: number, len: number, col: string) => {
        drawArenaGlow(c, x, y + len * 0.5, 40, alphaColor(col, 0.2));
        c.strokeStyle = col;
        c.lineWidth = 2.4;
        c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + 12, y + len * 0.28);
        c.lineTo(x - 4, y + len * 0.38);
        c.lineTo(x + 12, y + len * 0.68);
        c.lineTo(x + 2, y + len * 0.82);
        c.lineTo(x + 14, y + len);
        c.stroke();
        c.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        c.lineWidth = 0.9;
        c.stroke();
      };
      bolt(38, 54, 74, 'rgba(253, 224, 71, 0.44)');
      bolt(500, 62, 66, 'rgba(147, 197, 253, 0.44)');
      bolt(36, 290, 60, 'rgba(147, 197, 253, 0.36)');
      bolt(504, 310, 64, 'rgba(253, 224, 71, 0.36)');
      bolt(42, 522, 62, 'rgba(253, 224, 71, 0.34)');
      bolt(498, 512, 58, 'rgba(147, 197, 253, 0.34)');
      bolt(44, 700, 68, 'rgba(147, 197, 253, 0.4)');
      bolt(496, 696, 64, 'rgba(253, 224, 71, 0.4)');
      const spire = (x: number, baseY: number, h: number, w: number, up: boolean) => {
        const d = up ? -1 : 1;
        c.beginPath();
        c.moveTo(x - w, baseY);
        c.lineTo(x, baseY + d * h);
        c.lineTo(x + w, baseY);
        c.closePath();
        c.fillStyle = 'rgba(10, 16, 40, 0.82)';
        c.fill();
        c.strokeStyle = 'rgba(147, 197, 253, 0.42)';
        c.lineWidth = 1.2;
        c.stroke();
        c.fillStyle = 'rgba(253, 224, 71, 0.6)';
        c.beginPath();
        c.arc(x, baseY + d * (h - 6), 2.4, 0, Math.PI * 2);
        c.fill();
      };
      for (const [x, y, h, w] of [
        [48, 140, 26, 8],
        [490, 148, 24, 8],
        [48, 640, 24, 8],
        [492, 650, 26, 8],
      ] as const) {
        spire(x, y, h, w, y < ARENA_H / 2);
      }
      break;
    }
    case 'aurora': {
      const ribbon = (x: number, y: number, dir: number, colA: string, colB: string, phase: number) => {
        const g = c.createLinearGradient(x, y, x + dir * 150, y - 44);
        g.addColorStop(0, alphaColor(colA, 0.14));
        g.addColorStop(0.5, alphaColor(colB, 0.2));
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(x, y + 16);
        c.bezierCurveTo(x + dir * 42, y - 24 + phase, x + dir * 92, y + 22 - phase, x + dir * 152, y - 34);
        c.lineTo(x + dir * 146, y + 2);
        c.bezierCurveTo(x + dir * 90, y + 42 - phase, x + dir * 44, y - 4 + phase, x, y + 44);
        c.closePath();
        c.fill();
      };
      ribbon(PLAY_LEFT, 74, 1, '#6ee7b7', '#a78bfa', 6);
      ribbon(PLAY_RIGHT, 82, -1, '#a78bfa', '#6ee7b7', 8);
      ribbon(PLAY_LEFT, 650, 1, '#a78bfa', '#67e8f9', 8);
      ribbon(PLAY_RIGHT, 658, -1, '#6ee7b7', '#a78bfa', 6);
      for (const [x, y, s] of [
        [46, 196, 0.7],
        [496, 206, 0.7],
        [42, 360, 0.9],
        [500, 356, 0.9],
        [44, 486, 0.72],
        [498, 480, 0.72],
        [44, 590, 0.6],
        [496, 600, 0.64],
      ] as const) {
        drawCrystalCluster(c, x, y, s, '#ecfdf5', '#86efac', '#0f766e', '#c4b5fd');
      }
      for (const [x, y] of [
        [68, 120],
        [474, 128],
        [74, 610],
        [468, 620],
      ] as const) {
        c.fillStyle = 'rgba(236, 253, 245, 0.62)';
        drawPolygon(c, x, y, 2.8, 4, 0.4);
        c.fill();
      }
      break;
    }
  }
}

/** Arena-specific architecture drawn over the outer frame/edges of the map. */
function drawArenaEdge(c: CanvasRenderingContext2D, arena: ArenaTheme): void {
  switch (arena.edgeStyle) {
    case 'armored': {
      for (const [x, y] of [
        [2, 0],
        [512, 0],
        [2, 792],
        [512, 792],
      ] as const) {
        c.fillStyle = arena.wallStops[1];
        c.strokeStyle = arena.wallStops[0];
        c.lineWidth = 1.2;
        drawRoundedRect(c, x, y, 26, 28, 4);
        c.fill();
        c.stroke();
        c.fillStyle = arena.cornerTop;
        c.globalAlpha = 0.72;
        c.fillRect(x + 5, y + 5, 16, 2.2);
        c.globalAlpha = 1;
        c.fillStyle = 'rgba(255, 255, 255, 0.35)';
        c.beginPath();
        c.arc(x + 8, y + 14, 1.7, 0, Math.PI * 2);
        c.arc(x + 18, y + 14, 1.7, 0, Math.PI * 2);
        c.fill();
      }
      for (let y = 62; y < 780; y += 46) {
        c.fillStyle = 'rgba(148, 163, 184, 0.5)';
        c.beginPath();
        c.arc(8, y, 1.8, 0, Math.PI * 2);
        c.arc(532, y, 1.8, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = 'rgba(2, 6, 16, 0.6)';
        c.fillRect(4, y - 1, 8, 2);
        c.fillRect(528, y - 1, 8, 2);
      }
      break;
    }
    case 'crystal': {
      for (const [x, y, s] of [
        [8, 8, 0.8],
        [532, 8, 0.8],
        [8, 812, 0.8],
        [532, 812, 0.8],
        [10, 180, 0.55],
        [530, 190, 0.55],
        [10, 640, 0.55],
        [530, 632, 0.55],
      ] as const) {
        drawCrystalCluster(c, x, y, s, '#f0f9ff', '#a5f3fc', '#0e7490', '#e0f2fe');
      }
      c.strokeStyle = 'rgba(224, 242, 254, 0.46)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(34, 12);
      c.lineTo(140, 12);
      c.moveTo(400, 12);
      c.lineTo(506, 12);
      c.moveTo(34, 808);
      c.lineTo(140, 808);
      c.moveTo(400, 808);
      c.lineTo(506, 808);
      c.stroke();
      break;
    }
    case 'magma': {
      const tooth = (x: number, y: number, w: number, h: number) => {
        c.beginPath();
        c.moveTo(x - w, y);
        c.lineTo(x, y - h);
        c.lineTo(x + w, y);
        c.closePath();
        c.fillStyle = 'rgba(28, 12, 7, 0.94)';
        c.fill();
        c.strokeStyle = 'rgba(251, 146, 60, 0.62)';
        c.lineWidth = 1.2;
        c.stroke();
      };
      for (let x = 60; x <= 480; x += 60) {
        tooth(x, 14, 16, 13);
        tooth(x + 28, 20, 11, 8);
        tooth(x, 806, 16, 13);
        tooth(x + 28, 800, 11, 8);
      }
      for (let y = 100; y <= 720; y += 72) {
        tooth(12, y, 14, 12);
        tooth(528, y + 24, 14, 12);
      }
      c.strokeStyle = 'rgba(254, 240, 138, 0.55)';
      c.lineWidth = 1.4;
      for (const [x1, y1, x2, y2] of [
        [26, 30, 126, 30],
        [414, 30, 514, 30],
        [26, 790, 126, 790],
        [414, 790, 514, 790],
      ] as Array<[number, number, number, number]>) {
        c.beginPath();
        c.moveTo(x1, y1 - 10);
        c.lineTo(x2, y2 - 10);
        c.stroke();
      }
      break;
    }
    case 'bio': {
      for (const [y, dir] of [
        [70, 1],
        [210, -1],
        [350, 1],
        [490, -1],
        [630, 1],
        [760, -1],
      ] as const) {
        c.strokeStyle = 'rgba(52, 211, 153, 0.46)';
        c.lineWidth = 2.4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(4, y);
        c.bezierCurveTo(22, y + dir * 16, 24, y + dir * 34, 10, y + dir * 48);
        c.stroke();
        c.fillStyle = 'rgba(110, 231, 183, 0.62)';
        c.beginPath();
        c.arc(10, y + dir * 48, 3.2, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.moveTo(530, y + 20);
        c.bezierCurveTo(514, y + 20 + dir * 14, 512, y + 36 + dir * 14, 528, y + 48 + dir * 14);
        c.stroke();
        c.beginPath();
        c.arc(528, y + 48 + dir * 14, 3.2, 0, Math.PI * 2);
        c.fill();
      }
      for (const [x, y] of [
        [10, 42],
        [530, 48],
        [10, 700],
        [530, 706],
      ] as const) {
        c.fillStyle = 'rgba(6, 78, 59, 0.88)';
        c.strokeStyle = 'rgba(52, 211, 153, 0.56)';
        c.lineWidth = 1.2;
        drawRoundedRect(c, x - 9, y - 14, 18, 28, 9);
        c.fill();
        c.stroke();
        c.fillStyle = 'rgba(163, 230, 53, 0.7)';
        c.beginPath();
        c.arc(x, y, 2.6, 0, Math.PI * 2);
        c.fill();
      }
      break;
    }
    case 'temple': {
      for (const [x, y, flip] of [
        [0, 0, 1],
        [510, 0, -1],
        [0, 792, 1],
        [510, 792, -1],
      ] as const) {
        for (let step = 0; step < 4; step++) {
          c.fillStyle = step % 2 === 0 ? 'rgba(245, 158, 11, 0.8)' : 'rgba(120, 53, 15, 0.9)';
          c.strokeStyle = 'rgba(66, 32, 6, 0.9)';
          c.lineWidth = 1.1;
          const w = 30 - step * 5;
          const x0 = flip === 1 ? x + step * 4 : x + 30 - step * 4 - w;
          drawRoundedRect(c, x0, y + step * 4, w, 8, 2);
          c.fill();
          c.stroke();
        }
      }
      for (const [x, y] of [
        [270, 8],
        [270, 812],
      ] as const) {
        drawArenaGlow(c, x, y, 30, 'rgba(251, 191, 36, 0.28)');
        c.fillStyle = 'rgba(254, 243, 199, 0.82)';
        drawPolygon(c, x, y, 7, 4, Math.PI / 4);
        c.fill();
        c.strokeStyle = 'rgba(251, 191, 36, 0.8)';
        c.lineWidth = 1.4;
        drawPolygon(c, x, y, 12, 8, Math.PI / 8);
        c.stroke();
      }
      for (const [x, y] of [
        [8, 250],
        [532, 270],
        [8, 550],
        [532, 570],
      ] as const) {
        c.fillStyle = 'rgba(120, 53, 15, 0.9)';
        c.strokeStyle = 'rgba(253, 224, 71, 0.66)';
        c.lineWidth = 1.2;
        drawRoundedRect(c, x - 6, y - 18, 12, 36, 2);
        c.fill();
        c.stroke();
        c.fillStyle = 'rgba(254, 243, 199, 0.8)';
        c.fillRect(x - 2, y - 12, 4, 24);
      }
      break;
    }
    case 'astral': {
      for (const [x, y, col] of [
        [14, 14, '#f0abfc'],
        [526, 14, '#c4b5fd'],
        [14, 806, '#c4b5fd'],
        [526, 806, '#f0abfc'],
      ] as const) {
        drawArenaGlow(c, x, y, 34, alphaColor(col, 0.28));
        c.strokeStyle = alphaColor(col, 0.68);
        c.lineWidth = 1.6;
        c.setLineDash([5, 4]);
        c.beginPath();
        c.arc(x, y, 13, 0, Math.PI * 2);
        c.stroke();
        c.setLineDash([]);
        c.fillStyle = alphaColor(col, 0.78);
        drawPolygon(c, x, y, 4.4, 4, Math.PI / 4);
        c.fill();
      }
      c.strokeStyle = 'rgba(216, 180, 254, 0.34)';
      c.lineWidth = 1.3;
      c.setLineDash([3, 9]);
      drawRoundedRect(c, 20, 18, 500, 784, 12);
      c.stroke();
      c.setLineDash([]);
      for (const [x, y] of [
        [270, 8],
        [270, 812],
        [8, 410],
        [532, 410],
      ] as const) {
        c.fillStyle = 'rgba(253, 224, 71, 0.62)';
        drawPolygon(c, x, y, 4, 4, 0);
        c.fill();
      }
      break;
    }
    case 'sandstone': {
      for (let x = 36; x <= 504; x += 42) {
        c.fillStyle = x % 84 === 36 ? 'rgba(180, 83, 9, 0.78)' : 'rgba(120, 53, 15, 0.84)';
        c.strokeStyle = 'rgba(253, 186, 116, 0.48)';
        c.lineWidth = 1;
        c.fillRect(x, 3, 24, 12);
        c.strokeRect(x, 3, 24, 12);
        c.fillStyle = 'rgba(120, 53, 15, 0.82)';
        c.fillRect(x + 6, 805, 24, 12);
        c.strokeRect(x + 6, 805, 24, 12);
      }
      for (const [x, y, w, h] of [
        [0, 0, 32, 20],
        [508, 0, 32, 20],
        [0, 800, 32, 20],
        [508, 800, 32, 20],
      ] as const) {
        c.fillStyle = 'rgba(120, 53, 15, 0.92)';
        c.strokeStyle = 'rgba(253, 186, 116, 0.66)';
        c.lineWidth = 1.2;
        drawRoundedRect(c, x, y, w, h, 3);
        c.fill();
        c.stroke();
        c.strokeStyle = 'rgba(66, 32, 6, 0.7)';
        c.beginPath();
        c.moveTo(x + 8, y + 6);
        c.lineTo(x + 14, y + 13);
        c.lineTo(x + 21, y + 9);
        c.stroke();
      }
      break;
    }
    case 'circuit': {
      c.strokeStyle = 'rgba(244, 114, 182, 0.68)';
      c.lineWidth = 2;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (const [sx, sy, dx, dy] of [
        [22, 20, 1, 1],
        [518, 20, -1, 1],
        [22, 800, 1, -1],
        [518, 800, -1, -1],
      ] as readonly [number, number, number, number][]) {
        c.beginPath();
        c.moveTo(sx, sy + dy * 10);
        c.lineTo(sx, sy);
        c.lineTo(sx + dx * 28, sy);
        c.lineTo(sx + dx * 28, sy + dy * 16);
        c.lineTo(sx + dx * 58, sy + dy * 16);
        c.stroke();
        c.fillStyle = 'rgba(34, 211, 238, 0.88)';
        c.beginPath();
        c.arc(sx + dx * 58, sy + dy * 16, 2.6, 0, Math.PI * 2);
        c.fill();
      }
      for (let y = 110; y < 730; y += 90) {
        c.strokeStyle = 'rgba(34, 211, 238, 0.48)';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(8, y);
        c.lineTo(16, y);
        c.lineTo(16, y + 18);
        c.stroke();
        c.fillStyle = 'rgba(244, 114, 182, 0.7)';
        c.beginPath();
        c.arc(16, y + 18, 2.4, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.moveTo(532, y + 40);
        c.lineTo(524, y + 40);
        c.lineTo(524, y + 22);
        c.stroke();
        c.beginPath();
        c.arc(524, y + 22, 2.4, 0, Math.PI * 2);
        c.fill();
      }
      c.strokeStyle = 'rgba(244, 114, 182, 0.4)';
      c.lineWidth = 1.4;
      c.strokeRect(3, 3, 534, 814);
      break;
    }
    case 'riveted': {
      for (const [x, y] of [
        [2, 2],
        [512, 2],
        [2, 794],
        [512, 794],
      ] as const) {
        c.fillStyle = 'rgba(68, 52, 30, 0.94)';
        c.strokeStyle = 'rgba(214, 178, 106, 0.62)';
        c.lineWidth = 1.2;
        drawRoundedRect(c, x, y, 26, 24, 3);
        c.fill();
        c.stroke();
        for (const [rx, ry] of [
          [6, 6],
          [20, 6],
          [6, 18],
          [20, 18],
        ] as const) {
          c.fillStyle = 'rgba(253, 224, 71, 0.62)';
          c.beginPath();
          c.arc(x + rx, y + ry, 1.8, 0, Math.PI * 2);
          c.fill();
        }
      }
      for (let y = 46; y < 790; y += 38) {
        c.fillStyle = 'rgba(214, 178, 106, 0.52)';
        c.beginPath();
        c.arc(8, y, 1.7, 0, Math.PI * 2);
        c.arc(532, y, 1.7, 0, Math.PI * 2);
        c.fill();
      }
      for (const x of [70, 200, 340, 470]) {
        drawGear(c, x, 10, 9, 7, 'rgba(68, 52, 30, 0.9)', 'rgba(214, 178, 106, 0.55)');
        drawGear(c, x + 16, 810, 9, 7, 'rgba(68, 52, 30, 0.9)', 'rgba(214, 178, 106, 0.55)');
      }
      break;
    }
    case 'coral': {
      const branch = (x: number, y: number, dir: number) => {
        c.lineCap = 'round';
        for (let i = -1; i <= 1; i++) {
          c.strokeStyle = i === 0 ? 'rgba(251, 113, 133, 0.62)' : 'rgba(45, 212, 191, 0.56)';
          c.lineWidth = 2.2;
          c.beginPath();
          c.moveTo(x, y);
          c.quadraticCurveTo(x + dir * 8, y + 10 + i * 6, x + dir * (12 + i * 4), y + 22 + i * 10);
          c.stroke();
          c.fillStyle = 'rgba(253, 164, 175, 0.7)';
          c.beginPath();
          c.arc(x + dir * (12 + i * 4), y + 22 + i * 10, 2.4, 0, Math.PI * 2);
          c.fill();
        }
      };
      for (const [x, y, dir] of [
        [8, 44, 1],
        [532, 52, -1],
        [8, 160, 1],
        [532, 168, -1],
        [8, 280, 1],
        [532, 288, -1],
        [8, 500, 1],
        [532, 508, -1],
        [8, 620, 1],
        [532, 628, -1],
        [8, 760, 1],
        [532, 768, -1],
      ] as const) {
        branch(x, y, dir);
      }
      for (let y = 56; y < 780; y += 28) {
        c.fillStyle = 'rgba(94, 234, 212, 0.44)';
        c.beginPath();
        c.arc(4, y, 1.8, 0, Math.PI * 2);
        c.arc(536, y + 12, 1.8, 0, Math.PI * 2);
        c.fill();
      }
      for (const [x, y] of [
        [16, 92],
        [526, 100],
        [14, 560],
        [532, 570],
      ] as const) {
        c.fillStyle = 'rgba(8, 47, 54, 0.92)';
        c.strokeStyle = 'rgba(94, 234, 212, 0.55)';
        c.lineWidth = 1.1;
        c.beginPath();
        c.ellipse(x, y, 7, 10, 0.3, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        c.beginPath();
        c.moveTo(x - 3, y - 5);
        c.lineTo(x + 1, y + 5);
        c.moveTo(x + 1, y - 5);
        c.lineTo(x - 1, y + 5);
        c.stroke();
      }
      break;
    }
    case 'storm': {
      const spike = (x: number, y: number, w: number, h: number, dirX: number, dirY: number) => {
        c.beginPath();
        c.moveTo(x - w * dirY, y + h * dirX);
        c.lineTo(x + w * dirY, y - h * dirX);
        c.lineTo(x + dirX * h, y + dirY * h);
        c.closePath();
        c.fillStyle = 'rgba(12, 20, 48, 0.94)';
        c.fill();
        c.strokeStyle = 'rgba(147, 197, 253, 0.64)';
        c.lineWidth = 1.2;
        c.stroke();
        c.fillStyle = 'rgba(253, 224, 71, 0.7)';
        c.beginPath();
        c.arc(x + dirX * (h - 4), y + dirY * (h - 4), 2.1, 0, Math.PI * 2);
        c.fill();
      };
      for (const [x, y, w, h, dx, dy] of [
        [26, 8, 10, 22, 0, 1],
        [66, 8, 8, 16, 0, 1],
        [474, 8, 8, 16, 0, 1],
        [514, 8, 10, 22, 0, 1],
        [26, 812, 10, 22, 0, -1],
        [66, 812, 8, 16, 0, -1],
        [474, 812, 8, 16, 0, -1],
        [514, 812, 10, 22, 0, -1],
      ] as readonly [number, number, number, number, number, number][]) {
        spike(x, y, w, h, dx, dy);
      }
      c.strokeStyle = 'rgba(253, 224, 71, 0.62)';
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(100, 10);
      c.lineTo(118, 16);
      c.lineTo(126, 8);
      c.lineTo(146, 14);
      c.moveTo(394, 810);
      c.lineTo(412, 804);
      c.lineTo(422, 812);
      c.lineTo(442, 806);
      c.stroke();
      c.strokeStyle = 'rgba(147, 197, 253, 0.36)';
      c.lineWidth = 1.4;
      c.setLineDash([8, 8]);
      drawRoundedRect(c, 18, 16, 504, 788, 10);
      c.stroke();
      c.setLineDash([]);
      break;
    }
    case 'aurora': {
      const ribbonEdge = (x0: number, x1: number, y: number, colA: string, colB: string) => {
        const g = c.createLinearGradient(x0, y, x1, y);
        g.addColorStop(0, alphaColor(colA, 0));
        g.addColorStop(0.25, alphaColor(colA, 0.46));
        g.addColorStop(0.55, alphaColor(colB, 0.42));
        g.addColorStop(0.8, alphaColor(colA, 0.3));
        g.addColorStop(1, alphaColor(colA, 0));
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(x0, y);
        c.bezierCurveTo(x0 + 120, y - 16, x1 - 160, y + 18, x1, y + 4);
        c.lineTo(x1, y + 10);
        c.bezierCurveTo(x1 - 160, y + 26, x0 + 120, y - 8, x0, y + 6);
        c.closePath();
        c.fill();
      };
      ribbonEdge(24, 516, 5, '#6ee7b7', '#a78bfa');
      ribbonEdge(24, 516, 812, '#a78bfa', '#67e8f9');
      for (const [x, y, s] of [
        [8, 8, 0.6],
        [532, 8, 0.6],
        [8, 812, 0.6],
        [532, 812, 0.6],
        [10, 180, 0.46],
        [530, 190, 0.46],
        [10, 630, 0.46],
        [530, 640, 0.46],
      ] as const) {
        drawCrystalCluster(c, x, y, s, '#ecfdf5', '#86efac', '#0f766e', '#c4b5fd');
      }
      c.strokeStyle = 'rgba(216, 180, 254, 0.5)';
      c.lineWidth = 1.3;
      c.setLineDash([2, 7]);
      drawRoundedRect(c, 20, 18, 500, 784, 12);
      c.stroke();
      c.setLineDash([]);
      break;
    }
  }
}

export class ArenaRenderer {
  public quality: GraphicsQuality = 'high';
  /** Troop bodies are rendered by the live SVG layer (same rigs as the previews). */
  public liveUnitRigs = false;

  public setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
  }
  private bgCache: HTMLCanvasElement | null = null;
  private cachedArenaId: ArenaId | null = null;
  private hatchPattern: CanvasPattern | null = null;
  /** Smoothed facing so a unit turns its head/body instead of snapping. */
  private faceAngles = new Map<number, number>();
  /** Reused every frame to avoid two sorted-array allocations per render. */
  private readonly groundItems: Array<{ y: number; tower?: Tower; unit?: Unit }> = [];
  private readonly airUnits: Unit[] = [];

  private ensureCache(ctx: CanvasRenderingContext2D, arena: ArenaTheme): void {
    if (!this.hatchPattern) {
      const pCanvas = document.createElement('canvas');
      pCanvas.width = 16;
      pCanvas.height = 16;
      const pctx = pCanvas.getContext('2d');
      if (pctx) {
        pctx.strokeStyle = 'rgba(244, 63, 94, 0.24)';
        pctx.lineWidth = 2;
        pctx.beginPath();
        pctx.moveTo(-4, 16);
        pctx.lineTo(16, -4);
        pctx.moveTo(4, 20);
        pctx.lineTo(20, 4);
        pctx.stroke();
        this.hatchPattern = ctx.createPattern(pCanvas, 'repeat');
      }
    }

    if (this.bgCache && this.cachedArenaId === arena.id) return;
    const scale = 2;
    const off = document.createElement('canvas');
    off.width = ARENA_W * scale;
    off.height = ARENA_H * scale;
    const c = off.getContext('2d');
    if (!c) return;
    c.scale(scale, scale);

    // Outer architectural casing tuned to arena palette
    const outerGrad = c.createLinearGradient(0, 0, 0, ARENA_H);
    outerGrad.addColorStop(0, arena.outerStops[0]);
    outerGrad.addColorStop(0.5, arena.outerStops[1]);
    outerGrad.addColorStop(1, arena.outerStops[2]);
    c.fillStyle = outerGrad;
    c.fillRect(0, 0, ARENA_W, ARENA_H);

    // Recessed floor gradient split by territorial atmosphere
    const floorGrad = c.createLinearGradient(0, PLAY_TOP, 0, PLAY_BOTTOM);
    floorGrad.addColorStop(0, arena.floorStops[0]);
    floorGrad.addColorStop(0.24, arena.floorStops[1]);
    floorGrad.addColorStop(0.45, arena.floorStops[2]);
    floorGrad.addColorStop(0.55, arena.floorStops[3]);
    floorGrad.addColorStop(0.76, arena.floorStops[4]);
    floorGrad.addColorStop(1, arena.floorStops[5]);
    c.fillStyle = floorGrad;
    c.fillRect(PLAY_LEFT, PLAY_TOP, PLAY_RIGHT - PLAY_LEFT, PLAY_BOTTOM - PLAY_TOP);

    const tile = 32.8;
    const cols = Math.ceil((PLAY_RIGHT - PLAY_LEFT) / tile);
    const rows = Math.ceil((PLAY_BOTTOM - PLAY_TOP) / tile);
    c.save();
    c.beginPath();
    c.rect(PLAY_LEFT, PLAY_TOP, PLAY_RIGHT - PLAY_LEFT, PLAY_BOTTOM - PLAY_TOP);
    c.clip();

    // Rich beveled architectural tile masonry + arena-specific inlaid glyphs
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const tx = PLAY_LEFT + col * tile;
        const ty = PLAY_TOP + r * tile;
        const checker = (r + col) % 2 === 0;
        const hash = Math.sin(r * 12.9898 + col * 78.233 + arena.index * 19.1) * 43758.5453;
        const n = hash - Math.floor(hash);
        const isNorth = ty + tile / 2 < RIVER_Y;

        if (checker) {
          c.fillStyle = isNorth
            ? `rgba(${arena.tileNorthTint}, ${0.028 + n * 0.022})`
            : `rgba(${arena.tileSouthTint}, ${0.028 + n * 0.022})`;
        } else {
          c.fillStyle = `rgba(3, 6, 16, ${arena.tileDarkAlpha + n * 0.09})`;
        }
        c.fillRect(tx + 1.2, ty + 1.2, tile - 2.4, tile - 2.4);

        c.strokeStyle =
          arena.id === 'ziggurat'
            ? 'rgba(253, 224, 71, 0.08)'
            : arena.id === 'frost'
              ? 'rgba(224, 242, 254, 0.095)'
              : arena.id === 'neon'
                ? 'rgba(244, 114, 182, 0.1)'
                : arena.id === 'storm'
                  ? 'rgba(147, 197, 253, 0.1)'
                  : arena.id === 'aurora'
                    ? 'rgba(110, 231, 183, 0.09)'
                    : arena.id === 'dunes'
                      ? 'rgba(253, 186, 116, 0.085)'
                      : arena.id === 'clockwork'
                        ? 'rgba(214, 178, 106, 0.075)'
                        : arena.id === 'abyss'
                          ? 'rgba(94, 234, 212, 0.085)'
                          : 'rgba(255, 255, 255, 0.038)';
        c.lineWidth = 0.85;
        c.beginPath();
        c.moveTo(tx + 1.6, ty + tile - 1.8);
        c.lineTo(tx + 1.6, ty + 1.6);
        c.lineTo(tx + tile - 1.8, ty + 1.6);
        c.stroke();

        c.strokeStyle = 'rgba(0, 0, 0, 0.27)';
        c.beginPath();
        c.moveTo(tx + tile - 1.6, ty + 1.8);
        c.lineTo(tx + tile - 1.6, ty + tile - 1.6);
        c.lineTo(tx + 1.8, ty + tile - 1.6);
        c.stroke();

        if (n > 0.82) {
          c.strokeStyle = isNorth ? arena.glyphNorth : arena.glyphSouth;
          c.lineWidth = 1;
          drawTileGlyph(c, arena.glyphShape, tx + tile / 2, ty + tile / 2, 7.6);
        }
      }
    }

    // Arena-signature environmental inlays
    if (arena.hasIceSheen) {
      // Shimmering crystalline glacier specular diagonal bands
      c.save();
      c.translate(ARENA_W / 2, ARENA_H / 2);
      c.rotate(-0.55);
      for (const [ox, bw, al] of [
        [-190, 56, 0.055],
        [-30, 88, 0.048],
        [150, 44, 0.055],
      ] as const) {
        const ig = c.createLinearGradient(ox - bw / 2, 0, ox + bw / 2, 0);
        ig.addColorStop(0, 'rgba(224, 242, 254, 0)');
        ig.addColorStop(0.5, `rgba(224, 242, 254, ${al})`);
        ig.addColorStop(1, 'rgba(224, 242, 254, 0)');
        c.fillStyle = ig;
        c.fillRect(ox - bw / 2, -560, bw, 1120);
      }
      c.restore();
    }

    if (arena.hasLavaCracks) {
      // Glowing jagged sub-floor volcanic magma fissures framing the flanks
      const cracks = [
        [
          [32, 128],
          [66, 152],
          [56, 188],
          [88, 214],
        ],
        [
          [508, 156],
          [472, 178],
          [486, 216],
          [452, 242],
        ],
        [
          [32, 622],
          [72, 600],
          [64, 564],
          [94, 542],
        ],
        [
          [508, 668],
          [468, 646],
          [480, 610],
          [448, 586],
        ],
        [
          [238, 304],
          [268, 286],
          [292, 310],
        ],
        [
          [242, 514],
          [272, 534],
          [300, 510],
        ],
      ];
      for (const pts of cracks) {
        c.beginPath();
        pts.forEach(([px, py], i) => (i === 0 ? c.moveTo(px, py) : c.lineTo(px, py)));
        c.strokeStyle = 'rgba(234, 88, 12, 0.34)';
        c.lineWidth = 6;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.stroke();

        c.strokeStyle = 'rgba(254, 240, 138, 0.55)';
        c.lineWidth = 1.7;
        c.stroke();
      }
    }

    if (arena.hasStars) {
      // Deterministic deep-space starfield & faint geometric constellations under Astral deck
      const stars: Array<{ x: number; y: number; r: number }> = [];
      for (let i = 0; i < 68; i++) {
        const sx = PLAY_LEFT + ((Math.sin(i * 91.7) * 0.5 + 0.5) * (PLAY_RIGHT - PLAY_LEFT));
        const sy = PLAY_TOP + ((Math.cos(i * 57.3 + 1.2) * 0.5 + 0.5) * (PLAY_BOTTOM - PLAY_TOP));
        const sr = 0.8 + (i % 4) * 0.55;
        stars.push({ x: sx, y: sy, r: sr });
        c.fillStyle = i % 3 === 0 ? 'rgba(254, 240, 138, 0.62)' : i % 2 === 0 ? 'rgba(245, 208, 254, 0.58)' : 'rgba(196, 181, 253, 0.5)';
        c.beginPath();
        c.arc(sx, sy, sr, 0, Math.PI * 2);
        c.fill();
      }
      c.strokeStyle = 'rgba(216, 180, 254, 0.08)';
      c.lineWidth = 0.9;
      for (let i = 0; i < stars.length; i++) {
        for (let j = i + 1; j < Math.min(i + 5, stars.length); j++) {
          if (Math.hypot(stars[i].x - stars[j].x, stars[i].y - stars[j].y) < 92) {
            c.beginPath();
            c.moveTo(stars[i].x, stars[i].y);
            c.lineTo(stars[j].x, stars[j].y);
            c.stroke();
          }
        }
      }
    }

    // Arena-specific set dressing: crystals, ruins, city blocks, gears, coral, etc.
    drawArenaDecor(c, arena);

    // Center court arena emblem inlaid in both halves
    for (const [cy, col] of [
      [282, arena.centerEmblemNorth],
      [ARENA_H - 282, arena.centerEmblemSouth],
    ] as const) {
      c.strokeStyle = col;
      c.lineWidth = 1.6;
      const sides =
        arena.glyphShape === 'sun' || arena.glyphShape === 'gear'
          ? 8
          : arena.glyphShape === 'star'
            ? 5
            : arena.glyphShape === 'grid'
              ? 4
              : 6;
      drawPolygon(c, ARENA_W / 2, cy, 48, sides, Math.PI / sides);
      c.stroke();
      drawTileGlyph(c, arena.glyphShape, ARENA_W / 2, cy, 29);
      c.beginPath();
      c.arc(ARENA_W / 2, cy, 12, 0, Math.PI * 2);
      c.stroke();
    }

    // Territorial radiant glow pools beneath Citadels
    const redAura = c.createRadialGradient(ARENA_W / 2, 102, 16, ARENA_W / 2, 148, 290);
    redAura.addColorStop(0, arena.redAura);
    redAura.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
    c.fillStyle = redAura;
    c.fillRect(PLAY_LEFT, PLAY_TOP, PLAY_RIGHT - PLAY_LEFT, 410);

    const blueAura = c.createRadialGradient(ARENA_W / 2, ARENA_H - 102, 16, ARENA_W / 2, ARENA_H - 148, 290);
    blueAura.addColorStop(0, arena.blueAura);
    blueAura.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
    c.fillStyle = blueAura;
    c.fillRect(PLAY_LEFT, ARENA_H - 410, PLAY_RIGHT - PLAY_LEFT, 410);

    // Armored stone lane causeways
    const drawLaneTrack = (bx: number) => {
      const roadGrad = c.createLinearGradient(bx - 30, 0, bx + 30, 0);
      roadGrad.addColorStop(0, 'rgba(2, 6, 16, 0.3)');
      roadGrad.addColorStop(0.18, `rgba(${arena.roadTintRgb}, ${arena.roadMidAlpha * 0.68})`);
      roadGrad.addColorStop(0.5, `rgba(${arena.roadTintRgb}, ${arena.roadMidAlpha})`);
      roadGrad.addColorStop(0.82, `rgba(${arena.roadTintRgb}, ${arena.roadMidAlpha * 0.68})`);
      roadGrad.addColorStop(1, 'rgba(2, 6, 16, 0.3)');
      c.fillStyle = roadGrad;
      c.fillRect(bx - 30, 84, 60, ARENA_H - 168);

      c.strokeStyle = 'rgba(2, 6, 16, 0.28)';
      c.lineWidth = 1;
      for (let py = 104; py < ARENA_H - 100; py += 26) {
        c.beginPath();
        c.moveTo(bx - 27, py);
        c.lineTo(bx + 27, py);
        c.stroke();
      }

      c.strokeStyle = 'rgba(2, 6, 16, 0.68)';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(bx - 21, 92);
      c.lineTo(bx - 21, ARENA_H - 92);
      c.moveTo(bx + 21, 92);
      c.lineTo(bx + 21, ARENA_H - 92);
      c.stroke();
    };
    drawLaneTrack(BRIDGE_LEFT_X);
    drawLaneTrack(BRIDGE_RIGHT_X);

    // Rear causeway bar joining Citadel to both lane towers
    for (const [y, railCol] of [
      [84, arena.rearLinkRed],
      [ARENA_H - 84, arena.rearLinkBlue],
    ] as const) {
      c.fillStyle = `rgba(${arena.roadTintRgb}, 0.07)`;
      c.fillRect(BRIDGE_LEFT_X, y - 18, BRIDGE_RIGHT_X - BRIDGE_LEFT_X, 36);
      c.strokeStyle = railCol;
      c.lineWidth = 1.9;
      c.beginPath();
      c.moveTo(BRIDGE_LEFT_X + 22, y - 13);
      c.lineTo(BRIDGE_RIGHT_X - 22, y - 13);
      c.moveTo(BRIDGE_LEFT_X + 22, y + 13);
      c.lineTo(BRIDGE_RIGHT_X - 22, y + 13);
      c.stroke();
    }

    // Center symmetry hairline
    c.strokeStyle = 'rgba(226, 232, 240, 0.09)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(ARENA_W / 2, 134);
    c.lineTo(ARENA_W / 2, RIVER_TOP - 8);
    c.moveTo(ARENA_W / 2, RIVER_BOTTOM + 8);
    c.lineTo(ARENA_W / 2, ARENA_H - 134);
    c.stroke();

    // Ornate multi-ringed octagonal sockets beneath every tower
    const drawTowerPad = (x: number, y: number, r: number, stroke: string, fill: string, glowCol: string) => {
      c.save();
      const pg = c.createRadialGradient(x, y, r * 0.4, x, y, r + 30);
      pg.addColorStop(0, glowCol);
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = pg;
      c.beginPath();
      c.arc(x, y, r + 30, 0, Math.PI * 2);
      c.fill();

      drawPolygon(c, x, y, r + 18, 8, Math.PI / 8);
      c.fillStyle = arena.wallStops[2];
      c.fill();
      c.strokeStyle = arena.wallStops[0];
      c.lineWidth = 1.9;
      c.stroke();

      drawPolygon(c, x, y, r + 13, 8, Math.PI / 8);
      c.strokeStyle = stroke;
      c.lineWidth = 1.6;
      c.stroke();

      drawPolygon(c, x, y, r + 8, 8, Math.PI / 8);
      c.fillStyle = fill;
      c.fill();

      c.strokeStyle = stroke;
      c.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        c.beginPath();
        c.moveTo(x + Math.cos(a) * (r + 8), y + Math.sin(a) * (r + 8));
        c.lineTo(x + Math.cos(a) * (r + 17), y + Math.sin(a) * (r + 17));
        c.stroke();
      }
      c.restore();
    };

    drawTowerPad(TOWER_POSITIONS.red.left.x, TOWER_POSITIONS.red.left.y, 27, arena.padRedStroke, arena.padRedFill, arena.padRedGlow);
    drawTowerPad(TOWER_POSITIONS.red.right.x, TOWER_POSITIONS.red.right.y, 27, arena.padRedStroke, arena.padRedFill, arena.padRedGlow);
    drawTowerPad(TOWER_POSITIONS.red.citadel.x, TOWER_POSITIONS.red.citadel.y, 36, arena.padRedStroke, arena.padRedFill, arena.padRedGlow);
    drawTowerPad(TOWER_POSITIONS.blue.left.x, TOWER_POSITIONS.blue.left.y, 27, arena.padBlueStroke, arena.padBlueFill, arena.padBlueGlow);
    drawTowerPad(TOWER_POSITIONS.blue.right.x, TOWER_POSITIONS.blue.right.y, 27, arena.padBlueStroke, arena.padBlueFill, arena.padBlueGlow);
    drawTowerPad(TOWER_POSITIONS.blue.citadel.x, TOWER_POSITIONS.blue.citadel.y, 36, arena.padBlueStroke, arena.padBlueFill, arena.padBlueGlow);

    // Perimeter dramatic ambient vignette
    const edgeShade = c.createRadialGradient(
      ARENA_W / 2,
      ARENA_H / 2,
      ARENA_W * 0.31,
      ARENA_W / 2,
      ARENA_H / 2,
      ARENA_H * 0.65
    );
    edgeShade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    edgeShade.addColorStop(1, 'rgba(2, 5, 14, 0.56)');
    c.fillStyle = edgeShade;
    c.fillRect(PLAY_LEFT, PLAY_TOP, PLAY_RIGHT - PLAY_LEFT, PLAY_BOTTOM - PLAY_TOP);
    c.restore();

    // Sculpted double-beveled bastion border frame styled per arena
    const wallGrad = c.createLinearGradient(0, 0, ARENA_W, ARENA_H);
    wallGrad.addColorStop(0, arena.wallStops[0]);
    wallGrad.addColorStop(0.3, arena.wallStops[1]);
    wallGrad.addColorStop(0.5, arena.wallStops[2]);
    wallGrad.addColorStop(0.7, arena.wallStops[1]);
    wallGrad.addColorStop(1, arena.wallStops[0]);
    c.strokeStyle = wallGrad;
    c.lineWidth = 10;
    drawRoundedRect(c, PLAY_LEFT - 5, PLAY_TOP - 5, PLAY_RIGHT - PLAY_LEFT + 10, PLAY_BOTTOM - PLAY_TOP + 10, 12);
    c.stroke();

    const rimGrad = c.createLinearGradient(0, PLAY_TOP, 0, PLAY_BOTTOM);
    rimGrad.addColorStop(0, arena.rimTop);
    rimGrad.addColorStop(0.44, arena.rimMid);
    rimGrad.addColorStop(0.56, arena.rimMid);
    rimGrad.addColorStop(1, arena.rimBot);
    c.strokeStyle = rimGrad;
    c.lineWidth = 1.9;
    drawRoundedRect(c, PLAY_LEFT - 1, PLAY_TOP - 1, PLAY_RIGHT - PLAY_LEFT + 2, PLAY_BOTTOM - PLAY_TOP + 2, 8);
    c.stroke();

    const drawCornerPylon = (cx: number, cy: number, color: string, core: string) => {
      drawPolygon(c, cx, cy, 13, 8, Math.PI / 8);
      c.fillStyle = arena.wallStops[2];
      c.fill();
      c.strokeStyle = arena.wallStops[0];
      c.lineWidth = 1.9;
      c.stroke();
      drawPolygon(c, cx, cy, 6.5, 4, 0);
      c.fillStyle = color;
      c.fill();
      drawPolygon(c, cx, cy, 3, 4, 0);
      c.fillStyle = core;
      c.fill();
    };
    drawCornerPylon(PLAY_LEFT - 3, PLAY_TOP - 3, arena.cornerTop, arena.cornerTopCore);
    drawCornerPylon(PLAY_RIGHT + 3, PLAY_TOP - 3, arena.cornerTop, arena.cornerTopCore);
    drawCornerPylon(PLAY_LEFT - 3, PLAY_BOTTOM + 3, arena.cornerBot, arena.cornerBotCore);
    drawCornerPylon(PLAY_RIGHT + 3, PLAY_BOTTOM + 3, arena.cornerBot, arena.cornerBotCore);

    // Armored wall buttress ribs
    for (const ny of [146, 286, 534, 674]) {
      const col = ny < RIVER_Y ? arena.cornerTop : arena.cornerBot;
      for (const nx of [PLAY_LEFT - 11, PLAY_RIGHT + 11]) {
        c.fillStyle = arena.wallStops[1];
        c.strokeStyle = arena.wallStops[0];
        c.lineWidth = 1.1;
        drawRoundedRect(c, nx - 6, ny - 18, 12, 36, 3);
        c.fill();
        c.stroke();
        c.fillStyle = col;
        c.globalAlpha = 0.78;
        c.fillRect(nx - 2, ny - 10, 4, 20);
        c.globalAlpha = 1;
      }
    }

    // Arena-specific architecture framing the map edges
    drawArenaEdge(c, arena);

    this.bgCache = off;
    this.cachedArenaId = arena.id;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    previews: PreviewInput[],
    flipBannerFor2P = false
  ): void {
    const arena = engine.currentArena;
    const preset = QUALITY_PRESETS[this.quality];
    initRigSprites();
    this.ensureCache(ctx, arena);
    const t = engine.worldTime;

    ctx.save();
    ctx.translate(engine.shakeX, engine.shakeY);

    // 1. Cached beveled arena themed by current trophy tier
    if (this.bgCache) {
      ctx.drawImage(this.bgCache, 0, 0, ARENA_W, ARENA_H);
    }

    // Subtle twinkling stars animation exclusively on Astral Rift arena
    if (arena.hasStars) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 12; i++) {
        const tw = 0.2 + 0.55 * (Math.sin(t * (2.2 + (i % 3)) + i * 2.1) * 0.5 + 0.5);
        const sx = PLAY_LEFT + 34 + ((i * 97) % (PLAY_RIGHT - PLAY_LEFT - 68));
        const sy = PLAY_TOP + 38 + ((i * 151) % (PLAY_BOTTOM - PLAY_TOP - 76));
        if (sy > RIVER_TOP - 10 && sy < RIVER_BOTTOM + 10) continue;
        ctx.fillStyle = `rgba(254, 240, 138, ${tw})`;
        drawPolygon(ctx, sx, sy, 2.8, 4, t * 0.6 + i);
        ctx.fill();
      }
      ctx.restore();
    }

    // 1.5 Live ambient flourishes that make each arena feel different in motion
    this.drawArenaLive(ctx, arena, t);

    // 2. Live illuminated conduit rails reacting to surviving towers
    this.drawLiveConduits(ctx, engine, t);

    // 3. Animated deep themed chasm barrier (plasma / glacier / lava / bio / gold / astral)
    this.drawPlasmaRift(ctx, arena, t, engine.doubleEnergy);

    // 4. Heavy themed mechanical-runic conduit bridges
    this.drawBridge(ctx, arena, BRIDGE_LEFT_X, t, engine.doubleEnergy);
    this.drawBridge(ctx, arena, BRIDGE_RIGHT_X, t, engine.doubleEnergy);

    // 5. Floor decals (scorch craters, frost patches, golem cracks, tower ruins)
    if (preset.decals) {
      for (const d of engine.decals) {
        this.drawDecal(ctx, d, t);
      }
    }

    // 6. Active Haste spell zones
    for (const z of engine.hasteZones) {
      this.drawHasteZone(ctx, z);
    }

    // 7. Drop-zone territory blueprint highlights
    for (const pv of previews) {
      this.drawDeployZone(ctx, engine, pv, t, previews.length === 1);
    }

    // 8. Incoming orb, flak cluster & dreadnought bomb telegraphs
    for (const p of engine.projectiles) {
      if (p.kind === 'orb' || p.kind === 'bomb' || p.kind === 'flak') {
        this.drawExplosiveTelegraph(ctx, p);
      }
    }

    // 9. Ground & altitude-offset aerial shadows
    this.drawShadows(ctx, engine, t);

    // 10. Depth-sorted ground layer (towers + ground units + buildings)
    const groundItems = this.groundItems;
    let groundCount = 0;
    for (const tw of engine.towers) {
      if (tw.destroyed) continue;
      let item = groundItems[groundCount];
      if (!item) {
        item = { y: 0 };
        groundItems[groundCount] = item;
      }
      item.y = tw.y;
      item.tower = tw;
      item.unit = undefined;
      groundCount += 1;
    }
    for (const u of engine.units) {
      if (u.moveLayer !== 'ground') continue;
      let item = groundItems[groundCount];
      if (!item) {
        item = { y: 0 };
        groundItems[groundCount] = item;
      }
      item.y = u.y;
      item.unit = u;
      item.tower = undefined;
      groundCount += 1;
    }
    groundItems.length = groundCount;
    groundItems.sort((a, b) => a.y - b.y);
    for (const item of groundItems) {
      if (item.tower) this.drawTower(ctx, item.tower, t);
      else if (item.unit) this.drawUnit(ctx, item.unit, t);
    }

    // 11. Melee & 360° whirlwind energy slash arcs
    this.drawSlashes(ctx, engine);

    // 12. Railgun targeting laser sights (drawn beneath air/beams for clean lock feedback)
    this.drawSniperLasers(ctx, engine, t);

    // 13. Aerial units layer (sorted by y & altitude so Dreadnought rides above Interceptor)
    const airUnits = this.airUnits;
    airUnits.length = 0;
    for (const u of engine.units) {
      if (u.moveLayer === 'air') airUnits.push(u);
    }
    airUnits.sort((a, b) => getUnitAltitude(a.cardId) - getUnitAltitude(b.cardId) || a.y - b.y);
    for (const u of airUnits) {
      this.drawUnit(ctx, u, t);
    }

    // 13.5 Glitch static: broken pixels over stunned units and offline tower panels
    this.drawGlitchStatic(ctx, engine, t);

    // 14. Electric beams, railgun hyper-beams & muzzle flashes
    if (preset.beams) {
      for (const b of engine.beams) {
        this.drawBeam(ctx, b);
      }
    }
    if (preset.muzzle) {
      for (const f of engine.muzzleFlashes) {
        this.drawMuzzleFlash(ctx, f);
      }
    }

    // 15. Projectiles
    for (const p of engine.projectiles) {
      this.drawProjectile(ctx, p, t);
    }

    // Timed bombs dropped by destroyed dreadnoughts
    for (const bomb of engine.bombs) {
      this.drawTimedBomb(ctx, bomb, t);
    }

    // 16. Particles (normal smoke + additive radiant plasma/ice/sparks)
    let drawnParticles = 0;
    for (const pt of engine.particles) {
      if (drawnParticles >= preset.particleCap) break;
      drawnParticles += 1;
      this.drawParticle(ctx, pt);
    }

    // 17. Placement ghost previews & radius indicators
    for (const pv of previews) {
      this.drawGhostPreview(ctx, engine, pv, t);
    }

    // 18. Crisp status-aware health bars
    for (const tw of engine.towers) {
      if (!tw.destroyed) this.drawTowerHp(ctx, tw);
    }
    for (const u of engine.units) {
      if (
        u.hp < u.maxHp ||
        u.isBuilding ||
        u.cardId === 'golem' ||
        u.cardId === 'dreadnought' ||
        u.cardId === 'leviathan' ||
        u.cardId === 'bulwark'
      ) {
        if (!this.liveUnit(u)) this.drawUnitHp(ctx, u);
      }
    }

    // 19. Floating crisp damage numbers
    for (const ft of engine.texts) {
      const k = ft.life / ft.maxLife;
      const alpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      const pop = k < 0.14 ? 0.75 + (k / 0.14) * 0.38 : 1.0;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `${ft.bold ? '900' : '700'} ${Math.round(13 * ft.scale * pop)}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.4;
      ctx.strokeStyle = 'rgba(2, 6, 18, 0.92)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // 20. Final-minute x2 energy surge luminescent frame pulse
    if (engine.doubleEnergy || engine.surgeFlash > 0) {
      const pulse = 0.28 + Math.sin(t * 5.2) * 0.12 + engine.surgeFlash * 0.52;
      ctx.save();
      const grad = ctx.createLinearGradient(0, PLAY_TOP, ARENA_W, PLAY_BOTTOM);
      grad.addColorStop(0, `rgba(240, 171, 252, ${pulse})`);
      grad.addColorStop(0.5, `rgba(250, 204, 21, ${pulse * 0.9})`);
      grad.addColorStop(1, `rgba(56, 189, 248, ${pulse})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 5 + engine.surgeFlash * 6;
      drawRoundedRect(ctx, PLAY_LEFT + 1, PLAY_TOP + 1, PLAY_RIGHT - PLAY_LEFT - 2, PLAY_BOTTOM - PLAY_TOP - 2, 8);
      ctx.stroke();
      ctx.restore();
    }

    // 21. In-arena event banner
    if (engine.banner && engine.phase !== 'menu') {
      this.drawBanner(
        ctx,
        engine.banner.text,
        engine.banner.subtext,
        engine.banner.color,
        engine.banner.life,
        engine.banner.maxLife,
        flipBannerFor2P
      );
    }

    ctx.restore();
  }


  /** Animated arena-specific atmosphere: aurora ribbons, neon scan, storm flashes, gears. */
  private drawArenaLive(ctx: CanvasRenderingContext2D, arena: ArenaTheme, t: number): void {
    ctx.save();
    switch (arena.decor) {
      case 'aurora': {
        ctx.globalCompositeOperation = 'lighter';
        const ribbon = (x0: number, x1: number, baseY: number, phase: number, colA: string, colB: string) => {
          const g = ctx.createLinearGradient(x0, 0, x1, 0);
          g.addColorStop(0, alphaColor(colA, 0));
          g.addColorStop(0.25, alphaColor(colA, 0.16));
          g.addColorStop(0.55, alphaColor(colB, 0.18));
          g.addColorStop(0.82, alphaColor(colA, 0.12));
          g.addColorStop(1, alphaColor(colA, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          for (let x = x0; x <= x1; x += 14) {
            const y = baseY + Math.sin(x * 0.018 + t * 0.7 + phase) * 12 + Math.sin(x * 0.045 - t * 0.4) * 5;
            if (x === x0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          for (let x = x1; x >= x0; x -= 14) {
            const y =
              baseY + 26 + Math.sin(x * 0.018 + t * 0.7 + phase + 0.5) * 14 + Math.cos(x * 0.045 - t * 0.4) * 6;
            ctx.lineTo(x, y);
          }
          ctx.closePath();
          ctx.fill();
        };
        ribbon(24, 516, 44, 0, '#6ee7b7', '#a78bfa');
        ribbon(24, 516, 690, 2.4, '#a78bfa', '#67e8f9');
        ctx.restore();
        return;
      }
      case 'neon': {
        ctx.globalCompositeOperation = 'lighter';
        const scanY = 190 + ((t * 54) % 460);
        const scan = ctx.createLinearGradient(0, scanY - 26, 0, scanY + 26);
        scan.addColorStop(0, 'rgba(244, 114, 182, 0)');
        scan.addColorStop(0.5, 'rgba(34, 211, 238, 0.16)');
        scan.addColorStop(1, 'rgba(244, 114, 182, 0)');
        ctx.fillStyle = scan;
        ctx.fillRect(24, scanY - 26, 70, 52);
        ctx.fillRect(446, scanY - 26, 70, 52);
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
        for (const [x, dir] of [
          [34, 1],
          [506, -1],
        ] as const) {
          const g = ctx.createLinearGradient(x, 0, x + dir * 28, 0);
          g.addColorStop(0, `rgba(34, 211, 238, ${0.12 + pulse * 0.12})`);
          g.addColorStop(1, 'rgba(244, 114, 182, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(Math.min(x, x + dir * 28), 200, 28, 440);
        }
        ctx.restore();
        return;
      }
      case 'storm': {
        ctx.globalCompositeOperation = 'lighter';
        const arcs: Array<[number, number, number, string]> = [
          [40, 44, 0, 'rgba(253, 224, 71, 0.85)'],
          [500, 48, 1.7, 'rgba(147, 197, 253, 0.85)'],
          [36, 704, 3.1, 'rgba(147, 197, 253, 0.8)'],
          [504, 712, 4.4, 'rgba(253, 224, 71, 0.8)'],
        ];
        for (const [x, y, phase, col] of arcs) {
          const flash = Math.pow(Math.max(0, Math.sin(t * 2.1 + phase)), 10);
          if (flash < 0.04) continue;
          ctx.strokeStyle = col;
          ctx.globalAlpha = flash;
          ctx.lineWidth = 2.6;
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 11, y + 22);
          ctx.lineTo(x - 3, y + 30);
          ctx.lineTo(x + 13, y + 52);
          ctx.lineTo(x + 4, y + 64);
          ctx.lineTo(x + 16, y + 78);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.restore();
        return;
      }
      case 'forge': {
        ctx.globalCompositeOperation = 'lighter';
        const pulse = 0.34 + 0.22 * Math.sin(t * 2.2);
        for (const [x, y] of [
          [42, 208],
          [498, 214],
          [44, 462],
          [496, 468],
          [46, 678],
          [494, 676],
        ] as const) {
          drawArenaGlow(ctx, x, y, 42 + Math.sin(t * 1.7 + x) * 6, `rgba(249, 115, 22, ${pulse})`);
        }
        ctx.restore();
        return;
      }
      case 'abyss': {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(94, 234, 212, 0.16)';
        ctx.lineWidth = 1.6;
        for (const [x, y0, y1, phase] of [
          [46, 196, 360, 0],
          [494, 210, 372, 1.2],
          [48, 452, 610, 2.3],
          [492, 440, 600, 3.5],
        ] as const) {
          ctx.beginPath();
          for (let y = y0; y <= y1; y += 9) {
            const wave = Math.sin(y * 0.09 + t * 1.1 + phase) * (5 + Math.sin(t * 0.6 + y * 0.02) * 2);
            const px = x + wave;
            if (y === y0) ctx.moveTo(px, y);
            else ctx.lineTo(px, y);
          }
          ctx.stroke();
        }
        ctx.restore();
        return;
      }
      case 'clockwork': {
        drawGear(ctx, 46, 322, 38, 12, 'rgba(0, 0, 0, 0)', 'rgba(253, 224, 71, 0.18)', 1, t * 0.34);
        drawGear(ctx, 496, 512, 36, 12, 'rgba(0, 0, 0, 0)', 'rgba(94, 234, 212, 0.16)', 1, -t * 0.28);
        drawGear(ctx, 48, 64, 29, 10, 'rgba(0, 0, 0, 0)', 'rgba(253, 224, 71, 0.14)', 1, -t * 0.24);
        drawGear(ctx, 492, 748, 32, 10, 'rgba(0, 0, 0, 0)', 'rgba(94, 234, 212, 0.14)', 1, t * 0.3);
        ctx.restore();
        return;
      }
      case 'bastion': {
        ctx.globalCompositeOperation = 'lighter';
        const pulse = 0.14 + 0.1 * Math.sin(t * 2.4);
        for (const [x, y, col] of [
          [48, 66, arena.cornerTop],
          [492, 66, arena.cornerTop],
          [48, 754, arena.cornerBot],
          [492, 754, arena.cornerBot],
        ] as const) {
          drawArenaGlow(ctx, x, y, 38 + Math.sin(t * 2 + x) * 5, alphaColor(col, pulse));
        }
        ctx.restore();
        return;
      }
      case 'frost': {
        ctx.globalCompositeOperation = 'lighter';
        const sweep = (t * 34) % 360;
        for (const offset of [0, 150]) {
          const x = 24 + ((sweep + offset) % 460);
          const g = ctx.createLinearGradient(x, 0, x + 44, 0);
          g.addColorStop(0, 'rgba(224, 242, 254, 0)');
          g.addColorStop(0.5, 'rgba(224, 242, 254, 0.12)');
          g.addColorStop(1, 'rgba(224, 242, 254, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(x, 30, 44, 260);
          ctx.fillRect(x + 60, 530, 44, 260);
        }
        ctx.restore();
        return;
      }
      case 'biolab': {
        ctx.globalCompositeOperation = 'lighter';
        const pulse = 0.16 + 0.1 * Math.sin(t * 2.1);
        for (const [x, y] of [
          [56, 208],
          [486, 220],
          [48, 444],
          [492, 436],
          [58, 692],
          [482, 686],
        ] as const) {
          drawArenaGlow(ctx, x, y, 24 + Math.sin(t * 1.6 + x) * 4, `rgba(110, 231, 183, ${pulse})`);
        }
        ctx.restore();
        return;
      }
      case 'ziggurat': {
        ctx.globalCompositeOperation = 'lighter';
        const pulse = 0.16 + 0.1 * Math.sin(t * 1.9);
        for (const [x, y] of [
          [48, 64],
          [492, 64],
          [48, 756],
          [492, 756],
          [46, 322],
          [494, 322],
          [46, 512],
          [494, 512],
        ] as const) {
          drawArenaGlow(ctx, x, y, 26 + Math.sin(t * 1.5 + y) * 5, `rgba(253, 224, 71, ${pulse})`);
        }
        ctx.restore();
        return;
      }
      case 'dunes': {
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineWidth = 1.1;
        for (let i = 0; i < 12; i++) {
          const sideLeft = i % 2 === 0;
          const baseX = sideLeft ? 34 : 506;
          const dir = sideLeft ? 1 : -1;
          const x = baseX + ((t * (16 + (i % 4) * 5) + i * 31) % 78) * dir;
          const y = 196 + ((i * 47) % 430);
          const len = 16 + (i % 3) * 7;
          const alpha = 0.12 + 0.1 * Math.sin(t * 1.8 + i);
          ctx.strokeStyle = `rgba(253, 224, 176, ${Math.max(0, alpha)})`;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + dir * len, y + 4);
          ctx.stroke();
        }
        ctx.restore();
        return;
      }
      default:
        ctx.restore();
        return;
    }
  }

  private drawLiveConduits(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number): void {
    const drawHalfLane = (team: Team, slot: 'left' | 'right') => {
      const bx = slot === 'left' ? BRIDGE_LEFT_X : BRIDGE_RIGHT_X;
      const alive = engine.towers.some((tw) => tw.team === team && tw.slot === slot && !tw.destroyed);
      const yStart = team === 'red' ? 92 : ARENA_H - 92;
      const yEnd = team === 'red' ? RIVER_TOP - 2 : RIVER_BOTTOM + 2;
      const baseCol = team === 'red' ? 'rgba(251, 113, 133, 0.3)' : 'rgba(56, 189, 248, 0.3)';
      const pulseCol = engine.doubleEnergy
        ? 'rgba(240, 171, 252, 0.72)'
        : team === 'red'
          ? 'rgba(253, 164, 175, 0.72)'
          : 'rgba(125, 211, 252, 0.72)';

      ctx.save();
      ctx.strokeStyle = alive ? baseCol : 'rgba(71, 85, 105, 0.16)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(bx - 21, yStart);
      ctx.lineTo(bx - 21, yEnd);
      ctx.moveTo(bx + 21, yStart);
      ctx.lineTo(bx + 21, yEnd);
      ctx.stroke();

      if (alive) {
        const speed = engine.doubleEnergy ? 54 : 28;
        ctx.strokeStyle = pulseCol;
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 34]);
        ctx.lineDashOffset = -t * speed;
        ctx.beginPath();
        ctx.moveTo(bx - 21, yStart);
        ctx.lineTo(bx - 21, yEnd);
        ctx.moveTo(bx + 21, yStart);
        ctx.lineTo(bx + 21, yEnd);
        ctx.stroke();

        // Subtle center lane guideline chevrons pointing toward bridge
        ctx.setLineDash([]);
        ctx.strokeStyle = team === 'red' ? 'rgba(251, 113, 133, 0.16)' : 'rgba(56, 189, 248, 0.16)';
        ctx.lineWidth = 1.5;
        const dir = team === 'red' ? 1 : -1;
        for (let i = 0; i < 4; i++) {
          const cy = team === 'red' ? 236 + i * 32 : ARENA_H - 236 - i * 32;
          ctx.beginPath();
          ctx.moveTo(bx - 7, cy - dir * 4);
          ctx.lineTo(bx, cy + dir * 3);
          ctx.lineTo(bx + 7, cy - dir * 4);
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    drawHalfLane('red', 'left');
    drawHalfLane('red', 'right');
    drawHalfLane('blue', 'left');
    drawHalfLane('blue', 'right');
  }

  private drawPlasmaRift(
    ctx: CanvasRenderingContext2D,
    arena: ArenaTheme,
    t: number,
    surge: boolean
  ): void {
    const x = PLAY_LEFT;
    const w = PLAY_RIGHT - PLAY_LEFT;
    const y = RIVER_TOP;
    const h = RIVER_HALF_H * 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    const g = ctx.createLinearGradient(0, y, 0, y + h);
    if (surge) {
      g.addColorStop(0, '#18072b');
      g.addColorStop(0.22, '#4c1d95');
      g.addColorStop(0.5, '#c026d3');
      g.addColorStop(0.78, '#4c1d95');
      g.addColorStop(1, '#18072b');
    } else {
      g.addColorStop(0, arena.riftStops[0]);
      g.addColorStop(0.22, arena.riftStops[1]);
      g.addColorStop(0.5, arena.riftStops[2]);
      g.addColorStop(0.78, arena.riftStops[3]);
      g.addColorStop(1, arena.riftStops[4]);
    }
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const wx of [60, ARENA_W / 2, ARENA_W - 60]) {
      const pulse = 0.78 + Math.sin(t * 2.8 + wx * 0.03) * 0.22;
      const wg = ctx.createRadialGradient(wx, RIVER_Y, 2, wx, RIVER_Y, 36 * pulse);
      wg.addColorStop(0, surge ? 'rgba(254, 240, 138, 0.45)' : arena.riftWellCore);
      wg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(wx, RIVER_Y, 36 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = surge ? 'rgba(240, 171, 252, 0.35)' : arena.riftWellRing;
      ctx.lineWidth = 1.4;
      drawPolygon(ctx, wx, RIVER_Y, 16 * pulse, arena.glyphShape === 'circle' ? 12 : 6, t * 0.7);
      ctx.stroke();
    }

    if (arena.hasBioBubbles && !surge) {
      ctx.strokeStyle = 'rgba(167, 243, 208, 0.48)';
      ctx.lineWidth = 1.3;
      for (let i = 0; i < 6; i++) {
        const phase = (t * 0.65 + i * 0.37) % 1;
        const bx = x + 38 + ((i * 89) % (w - 76));
        const by = RIVER_Y + Math.sin(i * 2.7) * 16;
        ctx.globalAlpha = 1 - phase;
        ctx.beginPath();
        ctx.arc(bx, by, 3 + phase * 14, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    const vein = ctx.createLinearGradient(0, RIVER_Y - 14, 0, RIVER_Y + 14);
    vein.addColorStop(0, 'rgba(0,0,0,0)');
    vein.addColorStop(0.5, surge ? 'rgba(253, 224, 71, 0.5)' : arena.riftVein);
    vein.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = vein;
    ctx.fillRect(x, RIVER_Y - 14, w, 28);

    // Flowing harmonic waves
    for (let layer = 0; layer < 4; layer++) {
      ctx.beginPath();
      const amp = 4 + layer * 2.0;
      const freq = 0.02 + layer * 0.011;
      const dir = layer % 2 === 0 ? 1 : -1;
      const yOff = (layer - 1.5) * 7.5;
      for (let px = x; px <= x + w; px += 10) {
        const py = RIVER_Y + yOff + Math.sin(px * freq + t * (2.1 + layer * 0.85) * dir) * amp;
        if (px === x) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle =
        layer === 1
          ? surge
            ? 'rgba(254, 240, 138, 0.62)'
            : arena.riftWaveBright
          : surge
            ? 'rgba(240, 171, 252, 0.35)'
            : arena.riftWaveSoft;
      ctx.lineWidth = layer === 1 ? 2.2 : 1.4;
      ctx.stroke();
    }

    const speed = surge ? 84 : arena.id === 'forge' ? 28 : 44;
    ctx.fillStyle = surge ? 'rgba(254, 240, 138, 0.38)' : arena.riftStreak;
    for (let i = 0; i < 11; i++) {
      const span = w + 120;
      const sx = x - 60 + ((i * 71 + t * speed * (1 + (i % 3) * 0.24)) % span);
      const sy = y + 10 + ((i * 17) % (h - 20));
      const len = 24 + (i % 4) * 14;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + len, sy);
      ctx.lineTo(sx + len - 7, sy + 2.4);
      ctx.lineTo(sx - 7, sy + 2.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Deep canyon inner rim shadows
    const topLip = ctx.createLinearGradient(0, y, 0, y + 13);
    topLip.addColorStop(0, 'rgba(2, 5, 14, 0.92)');
    topLip.addColorStop(1, 'rgba(2, 5, 14, 0)');
    ctx.fillStyle = topLip;
    ctx.fillRect(x, y, w, 13);

    const botLip = ctx.createLinearGradient(0, y + h - 13, 0, y + h);
    botLip.addColorStop(0, 'rgba(2, 5, 14, 0)');
    botLip.addColorStop(1, 'rgba(2, 5, 14, 0.92)');
    ctx.fillStyle = botLip;
    ctx.fillRect(x, y + h - 13, w, 13);
    ctx.restore();

    // Metallic retaining curb + radiant seam
    ctx.fillStyle = arena.wallStops[1];
    ctx.fillRect(x, y - 5, w, 6);
    ctx.fillRect(x, y + h - 1, w, 6);
    ctx.fillStyle = surge ? 'rgba(240, 171, 252, 0.85)' : arena.riftCurb;
    ctx.fillRect(x, y, w, 1.9);
    ctx.fillRect(x, y + h - 1.9, w, 1.9);

    // Side rift turbine conduits
    for (const gx of [x - 5, x + w + 5]) {
      ctx.fillStyle = arena.wallStops[2];
      ctx.strokeStyle = arena.wallStops[0];
      ctx.lineWidth = 1.3;
      drawRoundedRect(ctx, gx - 8, RIVER_Y - 22, 16, 44, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = surge ? '#f0abfc' : arena.riftVent;
      ctx.fillRect(gx - 3.5, RIVER_Y - 13, 7, 26);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx - 1.5, RIVER_Y - 8, 3, 16);
    }
  }

  private drawBridge(
    ctx: CanvasRenderingContext2D,
    arena: ArenaTheme,
    cx: number,
    t: number,
    surge: boolean
  ): void {
    const x = cx - BRIDGE_HALF_W;
    const y = RIVER_TOP - 9;
    const w = BRIDGE_HALF_W * 2;
    const h = RIVER_HALF_H * 2 + 18;

    ctx.save();
    ctx.fillStyle = surge ? 'rgba(240, 171, 252, 0.28)' : arena.bridgeAura;
    drawRoundedRect(ctx, x - 9, RIVER_TOP + 2, w + 18, RIVER_HALF_H * 2 - 4, 8);
    ctx.fill();

    ctx.fillStyle = 'rgba(2, 5, 14, 0.72)';
    drawRoundedRect(ctx, x - 5, RIVER_TOP + 5, w + 10, RIVER_HALF_H * 2 - 4, 5);
    ctx.fill();

    const deckGrad = ctx.createLinearGradient(x, y, x + w, y + h);
    deckGrad.addColorStop(0, arena.bridgeTop);
    deckGrad.addColorStop(0.5, arena.bridgeMid);
    deckGrad.addColorStop(1, arena.bridgeBot);
    ctx.fillStyle = deckGrad;
    drawRoundedRect(ctx, x, y, w, h, 5);
    ctx.fill();

    const planks = 7;
    const step = (h - 10) / planks;
    for (let i = 0; i < planks; i++) {
      const py = y + 5 + i * step;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.095)' : 'rgba(15, 23, 42, 0.28)';
      ctx.fillRect(x + 9, py + 1.2, w - 18, step - 2.6);
      ctx.strokeStyle = 'rgba(2, 6, 18, 0.58)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x + 8, py);
      ctx.lineTo(x + w - 8, py);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.fillRect(x + 12, py + step * 0.42, 2, 2);
      ctx.fillRect(x + w - 14, py + step * 0.42, 2, 2);
    }

    const pulse = 0.56 + Math.sin(t * (surge ? 6.8 : 3.2)) * 0.22;
    ctx.fillStyle = '#090f1d';
    ctx.fillRect(cx - 4.5, y + 5, 9, h - 10);
    const midGrad = ctx.createLinearGradient(0, y, 0, y + h);
    midGrad.addColorStop(0, `rgba(251, 113, 133, ${pulse})`);
    midGrad.addColorStop(
      0.5,
      surge ? `rgba(254, 240, 138, ${pulse + 0.3})` : `rgba(${arena.bridgeCenterMid}, ${pulse + 0.25})`
    );
    midGrad.addColorStop(1, `rgba(34, 211, 238, ${pulse})`);
    ctx.fillStyle = midGrad;
    ctx.fillRect(cx - 2.5, y + 6, 5, h - 12);

    drawPolygon(ctx, cx, RIVER_Y, 7, 4, 0);
    ctx.fillStyle = arena.bridgeRailMid;
    ctx.fill();
    ctx.strokeStyle = surge ? '#fde047' : arena.bridgeLampMid;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    drawPolygon(ctx, cx, RIVER_Y, 3.2, 4, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    for (const rx of [x, x + w - 9]) {
      const rg = ctx.createLinearGradient(rx, 0, rx + 9, 0);
      rg.addColorStop(0, arena.bridgeRailLight);
      rg.addColorStop(0.5, arena.bridgeRailMid);
      rg.addColorStop(1, arena.bridgeRailDark);
      ctx.fillStyle = rg;
      drawRoundedRect(ctx, rx, y - 1.5, 9, h + 3, 2);
      ctx.fill();

      ctx.fillStyle = '#fb7185';
      ctx.fillRect(rx + 2.5, y + 2, 4, 8);
      ctx.fillStyle = surge ? '#fde047' : arena.bridgeLampMid;
      ctx.fillRect(rx + 2.8, RIVER_Y - 5, 3.4, 10);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(rx + 2.5, y + h - 10, 4, 8);
    }

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, x, y, w, h, 5);
    ctx.stroke();
    ctx.restore();
  }

  private drawDecal(ctx: CanvasRenderingContext2D, d: Decal, t: number): void {
    const k = d.life / d.maxLife;
    const alpha = d.maxLife > 100 ? 0.96 : Math.max(0, 1 - k);
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.globalAlpha = alpha;

    if (d.kind === 'step') {
      ctx.strokeStyle = d.color;
      ctx.globalAlpha = alpha * 0.32;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, d.radius * (0.65 + k * 0.45), d.radius * 0.45 * (0.65 + k * 0.45), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (d.kind === 'frost') {
      const fade = Math.min(1, (1 - k) * 3.2);
      ctx.globalAlpha = fade;
      const g = ctx.createRadialGradient(0, 0, 6, 0, 0, d.radius);
      g.addColorStop(0, 'rgba(186, 230, 253, 0.34)');
      g.addColorStop(0.65, 'rgba(56, 189, 248, 0.16)');
      g.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Delicate radiating frost lattice
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 6; i++) {
        const a = d.seed + (Math.PI * 2 * i) / 6;
        const rOut = d.radius * 0.86;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
        ctx.stroke();
        const mid = rOut * 0.56;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * mid + Math.cos(a + 0.8) * 14, Math.sin(a) * mid + Math.sin(a + 0.8) * 14);
        ctx.lineTo(Math.cos(a) * mid, Math.sin(a) * mid);
        ctx.lineTo(Math.cos(a) * mid + Math.cos(a - 0.8) * 14, Math.sin(a) * mid + Math.sin(a - 0.8) * 14);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.65)';
      ctx.lineWidth = 2;
      drawPolygon(ctx, 0, 0, d.radius * 0.96, 12, d.seed);
      ctx.stroke();
    } else if (d.kind === 'scorch') {
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, d.radius);
      grad.addColorStop(0, 'rgba(8, 4, 12, 0.8)');
      grad.addColorStop(0.5, `rgba(234, 88, 12, ${0.34 * (1 - k)})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(253, 186, 116, ${0.52 * (1 - k)})`;
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 7; i++) {
        const a = d.seed + (Math.PI * 2 * i) / 7;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
        ctx.lineTo(Math.cos(a + 0.14) * (d.radius * 0.48), Math.sin(a + 0.14) * (d.radius * 0.48));
        ctx.lineTo(Math.cos(a - 0.09) * (d.radius * 0.78), Math.sin(a - 0.09) * (d.radius * 0.78));
        ctx.stroke();
      }
    } else if (d.kind === 'glitch') {
      const fade = Math.max(0, 1 - k);
      ctx.globalAlpha = fade * 0.92;
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, d.radius);
      g.addColorStop(0, 'rgba(168, 85, 247, 0.26)');
      g.addColorStop(0.6, 'rgba(88, 28, 135, 0.2)');
      g.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.3)';
      ctx.lineWidth = 1;
      for (let x = -d.radius; x <= d.radius; x += 12) {
        ctx.beginPath();
        ctx.moveTo(x, -d.radius);
        ctx.lineTo(x, d.radius);
        ctx.stroke();
      }
      for (let y = -d.radius; y <= d.radius; y += 12) {
        ctx.beginPath();
        ctx.moveTo(-d.radius, y);
        ctx.lineTo(d.radius, y);
        ctx.stroke();
      }
      for (let i = 0; i < 16; i++) {
        const a = d.seed + i * 2.39;
        const rad = ((Math.sin(a * 3.7) + 1) / 2) * d.radius * 0.85;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        const flicker = 0.35 + 0.65 * Math.abs(Math.sin(t * 6 + i));
        ctx.fillStyle = i % 3 === 0 ? 'rgba(34, 211, 238, ' + (flicker * 0.75) + ')' : 'rgba(192, 132, 252, ' + (flicker * 0.7) + ')';
        ctx.fillRect(px, py, 4 + (i % 3) * 3, 4 + (i % 2) * 4);
      }
      ctx.restore();

      ctx.strokeStyle = 'rgba(192, 132, 252, ' + (0.6 * fade) + ')';
      ctx.lineWidth = 2;
      drawPolygon(ctx, 0, 0, d.radius * 0.9, 6, d.seed);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(34, 211, 238, ' + (0.45 * fade) + ')';
      ctx.lineWidth = 1.2;
      drawPolygon(ctx, 0, 0, d.radius * 0.62, 6, d.seed + 0.35);
      ctx.stroke();
    } else if (d.kind === 'towerRuin') {
      // Shattered scorched octagonal reactor base with glowing ember core
      const ember = 0.42 + Math.sin(t * 3.4 + d.seed) * 0.18;
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, d.radius * 1.15);
      g.addColorStop(0, `rgba(249, 115, 22, ${ember * 0.45})`);
      g.addColorStop(0.55, 'rgba(5, 8, 16, 0.92)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius * 1.15, 0, Math.PI * 2);
      ctx.fill();

      drawPolygon(ctx, 0, 2, d.radius * 0.76, 8, Math.PI / 8);
      ctx.fillStyle = '#090d16';
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Broken structural rib stubs
      for (let i = 0; i < 8; i++) {
        const a = d.seed + (Math.PI * 2 * i) / 8;
        const dist = d.radius * (0.34 + ((i * 29) % 10) * 0.044);
        const rx = Math.cos(a) * dist;
        const ry = Math.sin(a) * dist;
        drawPolygon(ctx, rx, ry, 5 + (i % 3) * 2.8, i % 2 === 0 ? 5 : 4, a);
        ctx.fillStyle = i % 3 === 0 ? d.color : i % 2 === 0 ? '#1e293b' : '#334155';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
      drawPolygon(ctx, 0, 0, d.radius * 0.22, 5, d.seed);
      ctx.fillStyle = `rgba(251, 146, 60, ${ember})`;
      ctx.fill();
    } else if (d.kind === 'rubble') {
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, d.radius);
      g.addColorStop(0, 'rgba(2, 6, 14, 0.8)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 6; i++) {
        const a = d.seed + i * 1.25;
        const dist = d.radius * (0.28 + (i % 3) * 0.16);
        drawPolygon(ctx, Math.cos(a) * dist, Math.sin(a) * dist, 3.8 + (i % 2) * 2, 4, a);
        ctx.fillStyle = i % 2 === 0 ? d.color : '#1e293b';
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawHasteZone(ctx: CanvasRenderingContext2D, z: HasteZone): void {
    const fade = Math.min(1, z.timer / 0.7) * Math.min(1, (z.duration - z.timer) / 0.22);
    ctx.save();
    ctx.translate(z.x, z.y);
    ctx.globalAlpha = fade;

    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, z.radius);
    grad.addColorStop(0, 'rgba(232, 121, 249, 0.3)');
    grad.addColorStop(0.68, 'rgba(168, 85, 247, 0.15)');
    grad.addColorStop(1, 'rgba(250, 204, 21, 0.03)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(z.phase);
    ctx.strokeStyle = z.team === 'blue' ? 'rgba(232, 121, 249, 0.88)' : 'rgba(251, 146, 60, 0.9)';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([14, 9]);
    ctx.beginPath();
    ctx.arc(0, 0, z.radius - 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(-z.phase * 1.4);
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.5)';
    ctx.lineWidth = 1.5;
    drawPolygon(ctx, 0, 0, z.radius * 0.62, 6, 0);
    ctx.stroke();
    drawPolygon(ctx, 0, 0, z.radius * 0.36, 3, 0);
    ctx.stroke();
    ctx.restore();

    const ratio = z.timer / z.duration;
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, z.radius - 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();
    ctx.restore();
  }

  private drawDeployZone(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    pv: PreviewInput,
    t: number,
    showForbiddenHatch: boolean
  ): void {
    const def = CARDS[pv.cardId];
    const pal = TEAM_PALETTE[pv.team];

    ctx.save();
    if (def.role === 'spell') {
      const tint =
        pv.cardId === 'orb' || pv.cardId === 'flak'
          ? ['rgba(249, 115, 22, 0.058)', 'rgba(251, 146, 60, 0.62)']
          : pv.cardId === 'frost'
            ? ['rgba(56, 189, 248, 0.065)', 'rgba(125, 211, 252, 0.65)']
            : pv.cardId === 'glitch'
              ? ['rgba(168, 85, 247, 0.07)', 'rgba(34, 211, 238, 0.62)']
              : ['rgba(232, 121, 249, 0.055)', 'rgba(232, 121, 249, 0.58)'];
      ctx.fillStyle = tint[0];
      ctx.fillRect(PLAY_LEFT, PLAY_TOP, PLAY_RIGHT - PLAY_LEFT, PLAY_BOTTOM - PLAY_TOP);
      ctx.strokeStyle = tint[1];
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -t * 36;
      ctx.strokeRect(PLAY_LEFT + 3, PLAY_TOP + 3, PLAY_RIGHT - PLAY_LEFT - 6, PLAY_BOTTOM - PLAY_TOP - 6);
      ctx.restore();
      return;
    }

    const leftUnlocked = engine.isPocketUnlocked(pv.team, 'left');
    const rightUnlocked = engine.isPocketUnlocked(pv.team, 'right');
    // Both enemy side towers are down: draw one continuous pocket instead of
    // two halves separated by a dead centre strip.
    const mergedPocket = leftUnlocked && rightUnlocked;

    const baseRect =
      pv.team === 'blue'
        ? { x: PLAY_LEFT + 2, y: RIVER_BOTTOM + DEPLOY_MARGIN_RIVER - 6, w: PLAY_RIGHT - PLAY_LEFT - 4, h: PLAY_BOTTOM - (RIVER_BOTTOM + DEPLOY_MARGIN_RIVER - 4) }
        : { x: PLAY_LEFT + 2, y: PLAY_TOP + 2, w: PLAY_RIGHT - PLAY_LEFT - 4, h: RIVER_TOP - DEPLOY_MARGIN_RIVER + 4 - PLAY_TOP };

    const validRects = [baseRect];
    if (mergedPocket) {
      validRects.push(
        pv.team === 'blue'
          ? { x: PLAY_LEFT + 2, y: POCKET_BLUE_MIN_Y - 6, w: PLAY_RIGHT - PLAY_LEFT - 4, h: RIVER_TOP - DEPLOY_MARGIN_RIVER - POCKET_BLUE_MIN_Y + 12 }
          : { x: PLAY_LEFT + 2, y: RIVER_BOTTOM + DEPLOY_MARGIN_RIVER - 6, w: PLAY_RIGHT - PLAY_LEFT - 4, h: POCKET_RED_MAX_Y - (RIVER_BOTTOM + DEPLOY_MARGIN_RIVER) + 12 }
      );
    } else {
      if (leftUnlocked) {
        validRects.push(
          pv.team === 'blue'
            ? { x: PLAY_LEFT + 2, y: POCKET_BLUE_MIN_Y - 6, w: ARENA_W / 2 - PLAY_LEFT - 8, h: RIVER_TOP - DEPLOY_MARGIN_RIVER - POCKET_BLUE_MIN_Y + 12 }
            : { x: PLAY_LEFT + 2, y: RIVER_BOTTOM + DEPLOY_MARGIN_RIVER - 6, w: ARENA_W / 2 - PLAY_LEFT - 8, h: POCKET_RED_MAX_Y - (RIVER_BOTTOM + DEPLOY_MARGIN_RIVER) + 12 }
        );
      }
      if (rightUnlocked) {
        validRects.push(
          pv.team === 'blue'
            ? { x: ARENA_W / 2 + 6, y: POCKET_BLUE_MIN_Y - 6, w: PLAY_RIGHT - ARENA_W / 2 - 8, h: RIVER_TOP - DEPLOY_MARGIN_RIVER - POCKET_BLUE_MIN_Y + 12 }
            : { x: ARENA_W / 2 + 6, y: RIVER_BOTTOM + DEPLOY_MARGIN_RIVER - 6, w: PLAY_RIGHT - ARENA_W / 2 - 8, h: POCKET_RED_MAX_Y - (RIVER_BOTTOM + DEPLOY_MARGIN_RIVER) + 12 }
        );
      }
    }

    if (showForbiddenHatch) {
      const oppY = pv.team === 'blue' ? PLAY_TOP : RIVER_BOTTOM + DEPLOY_MARGIN_RIVER - 6;
      const oppH = pv.team === 'blue' ? RIVER_TOP - PLAY_TOP : PLAY_BOTTOM - (RIVER_BOTTOM + DEPLOY_MARGIN_RIVER - 6);
      ctx.save();
      ctx.fillStyle = this.hatchPattern ?? 'rgba(244, 63, 94, 0.12)';
      if (mergedPocket) {
        // Full-width locked strip above the merged pocket (no centre seam).
        const lockH = pv.team === 'blue' ? POCKET_BLUE_MIN_Y - 8 - PLAY_TOP : PLAY_BOTTOM - (POCKET_RED_MAX_Y + 8);
        const lockY = pv.team === 'blue' ? PLAY_TOP : POCKET_RED_MAX_Y + 8;
        ctx.fillRect(PLAY_LEFT + 2, lockY, PLAY_RIGHT - PLAY_LEFT - 4, lockH);
      } else {
        if (!leftUnlocked) ctx.fillRect(PLAY_LEFT + 2, oppY, ARENA_W / 2 - PLAY_LEFT - 4, oppH);
        else {
          const lockH = pv.team === 'blue' ? POCKET_BLUE_MIN_Y - 8 - PLAY_TOP : PLAY_BOTTOM - (POCKET_RED_MAX_Y + 8);
          const lockY = pv.team === 'blue' ? PLAY_TOP : POCKET_RED_MAX_Y + 8;
          ctx.fillRect(PLAY_LEFT + 2, lockY, ARENA_W / 2 - PLAY_LEFT - 4, lockH);
        }
        if (!rightUnlocked) ctx.fillRect(ARENA_W / 2 + 2, oppY, PLAY_RIGHT - ARENA_W / 2 - 4, oppH);
        else {
          const lockH = pv.team === 'blue' ? POCKET_BLUE_MIN_Y - 8 - PLAY_TOP : PLAY_BOTTOM - (POCKET_RED_MAX_Y + 8);
          const lockY = pv.team === 'blue' ? PLAY_TOP : POCKET_RED_MAX_Y + 8;
          ctx.fillRect(ARENA_W / 2 + 2, lockY, PLAY_RIGHT - ARENA_W / 2 - 4, lockH);
        }
      }
      ctx.restore();
    }

    for (const r of validRects) {
      ctx.fillStyle = pal.zoneFill;
      drawRoundedRect(ctx, r.x, r.y, r.w, r.h, 8);
      ctx.fill();

      ctx.strokeStyle = pal.zoneStroke;
      ctx.lineWidth = 2;
      ctx.setLineDash([9, 7]);
      ctx.lineDashOffset = -t * 34;
      drawRoundedRect(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawGhostPreview(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    pv: PreviewInput,
    t: number
  ): void {
    if (!pv.inArena && pv.source !== 'reticle') return;
    const def = CARDS[pv.cardId];
    const pal = TEAM_PALETTE[pv.team];
    const gx = pv.valid ? pv.x : pv.clampedX;
    const gy = pv.valid ? pv.y : pv.clampedY;
    const affordable = engine.players[pv.team].energy >= def.cost;

    ctx.save();
    if (!pv.valid && Math.hypot(pv.x - gx, pv.y - gy) > 10) {
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.6)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(pv.x, pv.y);
      ctx.lineTo(gx, gy);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const areaR =
      def.role === 'spell'
        ? (def.spellRadius ?? 80)
        : def.role === 'building' && def.range
          ? def.range
          : pv.cardId === 'sniper'
            ? (def.range ?? 216)
            : pv.cardId === 'valkyrie'
              ? (def.whirlwindRadius ?? 56)
              : pv.cardId === 'pyromancer'
                ? (def.splashRadius ?? 55)
                : 0;

    if (pv.cardId === 'desant') {
      const rr = 30;
      const color = affordable ? '#38bdf8' : '#f87171';
      ctx.save();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.beginPath();
      ctx.arc(gx, gy, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.7;
      ctx.setLineDash([8, 4]);
      ctx.beginPath();
      ctx.arc(gx, gy, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.7)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(gx, gy, rr * (0.62 + Math.sin(t * 4) * 0.08), 0, Math.PI * 2);
      ctx.stroke();
      for (const [dx, dy] of [[0, -20], [-18, 12], [18, 12]]) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(gx + dx, gy + dy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      // Ghost capsule above the zone.
      ctx.globalAlpha = affordable ? 0.75 : 0.35;
      ctx.save();
      ctx.translate(gx, gy - 6 + Math.sin(t * 3) * 2);
      ctx.rotate(-Math.PI / 2);
      ctx.scale(1.15, 1.15);
      ctx.fillStyle = '#222b3a';
      ctx.strokeStyle = '#080a0f';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-14, -8); ctx.lineTo(6, -11); ctx.lineTo(16, -4); ctx.lineTo(16, 4);
      ctx.lineTo(6, 11); ctx.lineTo(-14, 8); ctx.lineTo(-18, 0); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f97316';
      ctx.beginPath(); ctx.moveTo(-6, -9); ctx.lineTo(4, -9); ctx.lineTo(6, -6); ctx.lineTo(-4, -6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-6, 9); ctx.lineTo(4, 9); ctx.lineTo(6, 6); ctx.lineTo(-4, 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.moveTo(-3, -3); ctx.lineTo(5, 0); ctx.lineTo(-3, 3); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.restore();
      return;
    }

    if (pv.cardId === 'rocket') {
      const rr = def.spellRadius ?? 110;
      const color = affordable ? '#f97316' : '#f87171';
      ctx.save();
      ctx.fillStyle = 'rgba(249, 115, 22, 0.06)';
      ctx.beginPath();
      ctx.arc(gx, gy, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash([14, 6, 3, 6]);
      ctx.beginPath();
      ctx.arc(gx, gy, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(gx, gy, rr * (0.72 + Math.sin(t * 3) * 0.06), 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      const m = 16;
      ctx.beginPath();
      ctx.moveTo(gx - m, gy - m + 10); ctx.lineTo(gx - m, gy - m); ctx.lineTo(gx - m + 10, gy - m);
      ctx.moveTo(gx + m - 10, gy - m); ctx.lineTo(gx + m, gy - m); ctx.lineTo(gx + m, gy - m + 10);
      ctx.moveTo(gx + m, gy + m - 10); ctx.lineTo(gx + m, gy + m); ctx.lineTo(gx + m - 10, gy + m);
      ctx.moveTo(gx - m + 10, gy + m); ctx.lineTo(gx - m, gy + m); ctx.lineTo(gx - m, gy + m - 10);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(gx, gy, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (pv.cardId === 'log') {
      const dir = pv.team === 'blue' ? -1 : 1;
      const bridgeStart = pv.team === 'blue' ? RIVER_BOTTOM : RIVER_TOP;
      const enemyTowerY = TOWER_POSITIONS[getEnemyTeam(pv.team)].left.y;
      const endY = gy + dir * (Math.abs(enemyTowerY - bridgeStart) + 5);
      const halfW = (def.spellRadius ?? 30) * 1.05;
      const top = Math.min(gy, endY);
      const height = Math.abs(endY - gy);
      // Full travel corridor of the rolling log.
      ctx.globalAlpha = affordable ? 0.2 : 0.1;
      ctx.fillStyle = '#b45309';
      ctx.fillRect(gx - halfW, top, halfW * 2, height);
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(gx - halfW * 0.55, top, halfW * 1.1, height);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = affordable ? 'rgba(251, 191, 36, 0.9)' : 'rgba(248, 113, 113, 0.6)';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 8]);
      ctx.lineDashOffset = -t * 60;
      for (const ex of [gx - halfW, gx + halfW]) {
        ctx.beginPath();
        ctx.moveTo(ex, gy);
        ctx.lineTo(ex, endY);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      const logSprite = getRigSprite('log', pv.team);
      if (logSprite) {
        const size = Math.max(64, (def.spellRadius ?? 30) * 3.6);
        ctx.globalAlpha = affordable ? 0.6 : 0.28;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(dir < 0 ? -Math.PI / 2 : Math.PI / 2);
        ctx.drawImage(logSprite, -size / 2, -size * 0.55, size, size);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      return;
    }

    if (areaR > 0) {
      const ringColor =
        pv.cardId === 'orb'
          ? '#fb923c'
          : pv.cardId === 'flak'
            ? '#fdba74'
            : pv.cardId === 'frost'
              ? '#7dd3fc'
              : pv.cardId === 'glitch'
                ? '#c084fc'
                : pv.cardId === 'haste'
                  ? '#e879f9'
                  : def.accent;
      ctx.fillStyle =
        pv.cardId === 'orb' || pv.cardId === 'flak'
          ? 'rgba(249, 115, 22, 0.17)'
          : pv.cardId === 'frost'
            ? 'rgba(56, 189, 248, 0.19)'
            : pv.cardId === 'glitch'
              ? 'rgba(168, 85, 247, 0.16)'
              : pv.cardId === 'haste'
                ? 'rgba(232, 121, 249, 0.18)'
                : 'rgba(148, 163, 184, 0.08)';
      ctx.beginPath();
      ctx.arc(gx, gy, areaR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = ringColor;
      ctx.lineWidth = def.role === 'spell' ? 2.5 : 1.7;
      ctx.setLineDash([10, 6]);
      ctx.lineDashOffset = -t * 42;
      ctx.beginPath();
      ctx.arc(gx, gy, areaR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      if (pv.cardId === 'orb' || pv.cardId === 'frost' || pv.cardId === 'flak' || pv.cardId === 'glitch') {
        const enemy = getEnemyTeam(pv.team);
        ctx.strokeStyle =
          pv.cardId === 'frost'
            ? '#e0f2fe'
            : pv.cardId === 'flak'
              ? '#fdba74'
              : pv.cardId === 'glitch'
                ? '#c084fc'
                : '#fef08a';
        ctx.lineWidth = 2.6;
        for (const u of engine.units) {
          if (u.team === enemy && u.hp > 0 && Math.hypot(u.x - gx, u.y - gy) <= areaR + u.radius) {
            ctx.beginPath();
            ctx.arc(u.x, u.y - getUnitAltitude(u.cardId), u.radius + 5.5, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        for (const tw of engine.towers) {
          if (tw.team === enemy && !tw.destroyed && Math.hypot(tw.x - gx, tw.y - gy) <= areaR + tw.radius) {
            ctx.beginPath();
            ctx.arc(tw.x, tw.y, tw.radius + 6.5, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      } else if (pv.cardId === 'haste') {
        ctx.strokeStyle = '#f0abfc';
        ctx.lineWidth = 2.5;
        for (const u of engine.units) {
          if (u.team === pv.team && u.hp > 0 && Math.hypot(u.x - gx, u.y - gy) <= areaR + u.radius * 0.5) {
            ctx.beginPath();
            ctx.arc(u.x, u.y - getUnitAltitude(u.cardId), u.radius + 5.5, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }
    }

    // Attack range for ranged troops (buildings already draw it as areaR)
    const attackRange = def.role !== 'spell' && def.role !== 'building' ? (def.range ?? 0) : 0;
    if (attackRange >= 70) {
      ctx.save();
      ctx.strokeStyle = pv.valid ? 'rgba(56, 189, 248, 0.55)' : 'rgba(248, 113, 113, 0.45)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([3, 6]);
      ctx.lineDashOffset = -t * 18;
      ctx.beginPath();
      ctx.arc(gx, gy, attackRange, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const pulse = 1 + Math.sin(t * 7) * 0.08;
    const baseAngle = pv.team === 'blue' ? -Math.PI / 2 : Math.PI / 2;

    if (def.role === 'spell') {
      ctx.strokeStyle =
        pv.cardId === 'orb'
          ? '#fde047'
          : pv.cardId === 'flak'
            ? '#fdba74'
            : pv.cardId === 'frost'
              ? '#e0f2fe'
              : pv.cardId === 'glitch'
                ? '#c084fc'
                : '#f0abfc';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(gx, gy, 11 * pulse, 0, Math.PI * 2);
      ctx.moveTo(gx - 18, gy);
      ctx.lineTo(gx - 7, gy);
      ctx.moveTo(gx + 7, gy);
      ctx.lineTo(gx + 18, gy);
      ctx.moveTo(gx, gy - 18);
      ctx.lineTo(gx, gy - 7);
      ctx.moveTo(gx, gy + 7);
      ctx.lineTo(gx, gy + 18);
      ctx.stroke();

      // Spells also get a model ghost, matching the card and the field rig.
      const spellGhost = getRigSprite(pv.cardId, pv.team);
      if (spellGhost) {
        const ghostSize = Math.max(48, (def.radius ?? 16) * 3.1);
        ctx.globalAlpha = affordable ? 0.8 : 0.38;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.drawImage(spellGhost, -ghostSize / 2, -ghostSize * 0.5, ghostSize, ghostSize);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    } else {
      const offsets =
        def.count === 5 ? PENTAGON_OFFSETS : def.count === 4 ? SWARM_OFFSETS : def.count === 3 ? TRIO_OFFSETS : [{ dx: 0, dy: 0 }];
      const alt = getUnitAltitude(pv.cardId);
      ctx.globalAlpha = affordable ? 0.78 : 0.36;
      for (const off of offsets) {
        const ux = gx + off.dx;
        const uy = gy + off.dy;
        ctx.strokeStyle = affordable ? pal.core : '#f87171';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(ux, uy, (def.radius ?? 14) + 5 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        const ghostSprite = getRigSprite(pv.cardId, pv.team);
        if (ghostSprite) {
          // The placement ghost must be the very same model as the card and the battlefield.
          const size = this.rigSpriteSizeFor(pv.cardId, def.radius ?? 14, def.role === 'building');
          ctx.save();
          ctx.translate(ux, uy - alt);
          if (def.role !== 'building') ctx.rotate(baseAngle);
          ctx.drawImage(ghostSprite, -size / 2, -size * 0.55, size, size);
          ctx.restore();
        } else {
          this.drawArchetypeGeometry(ctx, pv.cardId, pv.team, ux, uy - alt, baseAngle, def.radius ?? 14, 0, 0, t, 1, 0, 0, 0);
        }
      }
    }

    if (!affordable) {
      ctx.globalAlpha = 0.96;
      ctx.font = '800 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(10, 16, 30, 0.9)';
      drawRoundedRect(ctx, gx - 38, gy - 40, 76, 20, 6);
      ctx.fill();
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#fecdd3';
      ctx.fillText(`Нужно ${def.cost}⚡`, gx, gy - 26);
    }
    ctx.restore();
  }

  private drawExplosiveTelegraph(ctx: CanvasRenderingContext2D, p: Projectile): void {
    const k = p.progress;
    const r = p.splashRadius;
    const isOrb = p.kind === 'orb';
    const hot = isOrb || p.kind === 'flak';
    ctx.save();
    ctx.translate(p.targetX, p.targetY);

    ctx.fillStyle = hot ? `rgba(249, 115, 22, ${0.09 + k * 0.17})` : `rgba(251, 191, 36, ${0.08 + k * 0.16})`;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(253, 224, 71, ${0.4 + k * 0.56})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = hot ? '#fb923c' : '#fbbf24';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, r * (1 - k)), 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = `rgba(2, 6, 18, ${0.22 + k * 0.45})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, (hot ? 12 : 9) + k * 14, (hot ? 7 : 5) + k * 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawShadows(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number): void {
    ctx.save();
    for (const tw of engine.towers) {
      if (tw.destroyed) continue;
      ctx.fillStyle = 'rgba(2, 5, 14, 0.62)';
      ctx.beginPath();
      ctx.ellipse(tw.x, tw.y + 14, tw.radius * 1.24, tw.radius * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const u of engine.units) {
      const alpha = u.deployTimer > 0 ? 1 - u.deployTimer / u.deployDuration : 1;
      if (u.moveLayer === 'air') {
        const isDread = u.cardId === 'dreadnought';
        const hoverScale = 0.88 + Math.sin(t * (isDread ? 3 : 5) + u.id) * 0.05;
        ctx.fillStyle = `rgba(2, 5, 14, ${(isDread ? 0.5 : 0.42) * alpha})`;
        ctx.beginPath();
        ctx.ellipse(
          u.x + (isDread ? 6 : 3),
          u.y + (isDread ? 10 : 6),
          u.radius * (isDread ? 1.32 : 1.08) * hoverScale,
          u.radius * (isDread ? 0.72 : 0.56) * hoverScale,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(2, 5, 14, ${0.56 * alpha})`;
        ctx.beginPath();
        ctx.ellipse(u.x, u.y + u.radius * 0.52, u.radius * 1.12, u.radius * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawIcePrison(ctx: CanvasRenderingContext2D, r: number, liftY: number, seed: number): void {
    ctx.save();
    ctx.translate(0, liftY);

    // Translucent jagged crystalline prison prism
    const shards = [
      { ox: -r * 0.42, oy: r * 0.28, w: r * 0.55, h: r * 1.18, rot: -0.28 },
      { ox: r * 0.42, oy: r * 0.25, w: r * 0.52, h: r * 1.12, rot: 0.3 },
      { ox: 0, oy: r * 0.16, w: r * 0.78, h: r * 1.42, rot: (seed % 3 - 1) * 0.08 },
    ];
    for (const s of shards) {
      ctx.save();
      ctx.translate(s.ox, s.oy);
      ctx.rotate(s.rot);
      const ig = ctx.createLinearGradient(-s.w, -s.h, s.w, 6);
      ig.addColorStop(0, 'rgba(240, 249, 255, 0.78)');
      ig.addColorStop(0.45, 'rgba(125, 211, 252, 0.48)');
      ig.addColorStop(1, 'rgba(14, 165, 233, 0.58)');
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.moveTo(0, -s.h);
      ctx.lineTo(s.w, -s.h * 0.28);
      ctx.lineTo(s.w * 0.72, 6);
      ctx.lineTo(-s.w * 0.72, 6);
      ctx.lineTo(-s.w, -s.h * 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.92)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Inner bright ice facet glint
      ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.beginPath();
      ctx.moveTo(0, -s.h);
      ctx.lineTo(s.w * 0.28, -s.h * 0.26);
      ctx.lineTo(-s.w * 0.15, 2);
      ctx.lineTo(-s.w * 0.42, -s.h * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawTower(ctx: CanvasRenderingContext2D, tw: Tower, t: number): void {
    const pal = TEAM_PALETTE[tw.team];
    const isCitadel = tw.slot === 'citadel';
    const r = tw.radius;
    const hpRatio = tw.hp / tw.maxHp;
    const unstable = hpRatio < 0.3 ? Math.sin(t * 28) * 1.1 : 0;
    const hover = tw.freezeTimer > 0 ? 0 : Math.sin(t * 2.9 + tw.spinPhase) * 2.8;
    const spireY = -14 - tw.awakenProgress * (isCitadel ? 14 : 8) + hover + tw.recoil * 3.8 + unstable;
    const baseDepth = isCitadel ? 11 : 8.5;

    ctx.save();
    ctx.translate(tw.x, tw.y);

    // Awakened Citadel orbital perimeter rune circle
    if (isCitadel && tw.active) {
      const pulseR = r + 15 + Math.sin(t * 4) * 2;
      ctx.strokeStyle = pal.glow;
      ctx.lineWidth = 1.9;
      ctx.setLineDash([12, 8]);
      ctx.lineDashOffset = -t * 28;
      ctx.beginPath();
      ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (tw.hasteTimer > 0) {
      ctx.strokeStyle = 'rgba(240, 171, 252, 0.9)';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, r + 10 + Math.sin(t * 12) * 2, 0, Math.PI * 2);
      ctx.stroke();
    } else if (tw.slowTimer > 0) {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
      ctx.lineWidth = 2.4;
      drawPolygon(ctx, 0, 0, r + 10, 6, t * 0.9);
      ctx.stroke();
    }

    // 2.5D extruded vertical bastion pedestal wall
    drawPolygon(ctx, 0, baseDepth, r + 3.5, 8, Math.PI / 8);
    ctx.fillStyle = '#060a14';
    ctx.fill();
    drawPolygon(ctx, 0, baseDepth - 2, r + 2.5, 8, Math.PI / 8);
    ctx.fillStyle = pal.metalDark;
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Vertical corner flange struts linking lower skirt to upper deck
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (Math.PI * 2 * i) / 8;
      if (Math.sin(a) < -0.1) continue;
      const vx = Math.cos(a) * r;
      const vy = Math.sin(a) * r;
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      ctx.lineTo(vx * 1.06, vy + baseDepth - 2);
      ctx.stroke();
    }

    // Upper octagonal metallic armored deck
    drawPolygon(ctx, 0, 0, r, 8, Math.PI / 8);
    const baseGrad = ctx.createLinearGradient(-r, -r, r, r);
    baseGrad.addColorStop(0, tw.hitFlash > 0.25 ? '#e2e8f0' : pal.metalLight);
    baseGrad.addColorStop(0.45, tw.hitFlash > 0.25 ? '#cbd5e1' : pal.metalMid);
    baseGrad.addColorStop(1, pal.metalDark);
    ctx.fillStyle = baseGrad;
    ctx.fill();
    ctx.strokeStyle = tw.hitFlash > 0.2 ? '#ffffff' : tw.slowTimer > 0 ? '#7dd3fc' : pal.bright;
    ctx.lineWidth = isCitadel ? 2.8 : 2.2;
    ctx.stroke();

    // Inner recessed energy turbine chamber
    drawPolygon(ctx, 0, 0, r * 0.72, 8, Math.PI / 8);
    const wellGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 0.72);
    wellGrad.addColorStop(0, pal.primary);
    wellGrad.addColorStop(0.55, pal.dark);
    wellGrad.addColorStop(1, '#040812');
    ctx.fillStyle = wellGrad;
    ctx.fill();

    // Spinning inner runic turbine gear
    ctx.save();
    ctx.rotate(-tw.spinPhase * 0.85);
    ctx.strokeStyle = tw.slowTimer > 0 ? 'rgba(186, 230, 253, 0.75)' : pal.bright;
    ctx.globalAlpha = 0.52;
    ctx.lineWidth = 1.6;
    const teeth = isCitadel ? 8 : 6;
    drawPolygon(ctx, 0, 0, r * 0.48, teeth, 0);
    ctx.stroke();
    for (let i = 0; i < teeth; i++) {
      const a = (Math.PI * 2 * i) / teeth;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r * 0.26), Math.sin(a) * (r * 0.26));
      ctx.lineTo(Math.cos(a) * (r * 0.65), Math.sin(a) * (r * 0.65));
      ctx.stroke();
    }
    ctx.restore();

    // Sculpted armored buttress claws holding the spire
    const prongs = isCitadel ? 6 : 4;
    const anchorPts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < prongs; i++) {
      const a = Math.PI / prongs + (Math.PI * 2 * i) / prongs;
      anchorPts.push({ x: Math.cos(a) * (r * 0.62), y: Math.sin(a) * (r * 0.62) });
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(r * 0.44, -5.2, r * 0.62, 10.4);
      const pg = ctx.createLinearGradient(r * 0.44, -4, r, 4);
      pg.addColorStop(0, '#64748b');
      pg.addColorStop(1, '#1e293b');
      ctx.fillStyle = pg;
      ctx.fillRect(r * 0.46, -4, r * 0.56, 8);
      ctx.fillStyle = isCitadel ? '#fde047' : pal.bright;
      ctx.fillRect(r * 0.55, -1.5, r * 0.34, 3);
      ctx.restore();
    }

    // Progressive fracture cracks when tower is battered
    if (hpRatio < 0.62) {
      ctx.strokeStyle = hpRatio < 0.3 ? '#fb923c' : '#020617';
      ctx.lineWidth = hpRatio < 0.3 ? 1.8 : 1.4;
      const crackCount = hpRatio < 0.3 ? 5 : 3;
      for (let i = 0; i < crackCount; i++) {
        const a = 0.45 + i * 1.28;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (r * 0.28), Math.sin(a) * (r * 0.28));
        ctx.lineTo(Math.cos(a + 0.16) * (r * 0.66), Math.sin(a + 0.16) * (r * 0.66));
        ctx.lineTo(Math.cos(a - 0.08) * (r * 0.96), Math.sin(a - 0.08) * (r * 0.96));
        ctx.stroke();
      }
    }

    // Dormant interlocking reactor hatch plates on unopened Citadel
    if (isCitadel && tw.awakenProgress < 0.99) {
      const open = tw.awakenProgress;
      ctx.save();
      ctx.translate(0, -5);
      ctx.globalAlpha = 1 - open * 0.78;
      for (let i = 0; i < 6; i++) {
        const a = tw.spinPhase * 0.45 + (Math.PI * 2 * i) / 6;
        ctx.save();
        ctx.rotate(a);
        ctx.translate(open * 13, 0);
        ctx.fillStyle = pal.deep;
        ctx.strokeStyle = pal.bright;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(17, -7);
        ctx.lineTo(22, 0);
        ctx.lineTo(17, 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // Delicate energy tether beams anchoring floating spire to each buttress
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = pal.bright;
    ctx.globalAlpha = 0.26 + tw.awakenProgress * 0.22;
    ctx.lineWidth = 1.3;
    for (const ap of anchorPts) {
      ctx.beginPath();
      ctx.moveTo(ap.x, ap.y);
      ctx.lineTo(0, spireY + 4);
      ctx.stroke();
    }

    // Soft radiant reactor bloom behind spire
    const glow = ctx.createRadialGradient(0, spireY, 2, 0, spireY, r * 1.45);
    glow.addColorStop(0, tw.slowTimer > 0 ? 'rgba(125, 211, 252, 0.72)' : pal.glow);
    glow.addColorStop(0.55, tw.slowTimer > 0 ? 'rgba(56, 189, 248, 0.16)' : 'rgba(255,255,255,0.06)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, spireY, r * 1.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Directional armored turret pointer ring when active
    if (tw.active) {
      ctx.save();
      ctx.translate(0, -5);
      ctx.rotate(tw.aimAngle);
      const kick = tw.recoil * 4;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(r * 0.84 - kick, 0);
      ctx.lineTo(r * 0.38 - kick, -7.2);
      ctx.lineTo(r * 0.44 - kick, 0);
      ctx.lineTo(r * 0.38 - kick, 7.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.core;
      ctx.beginPath();
      ctx.moveTo(r * 0.78 - kick, 0);
      ctx.lineTo(r * 0.44 - kick, -4.4);
      ctx.lineTo(r * 0.44 - kick, 4.4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Back half of tilted gyroscopic halo ring
    const gyroRx = r * (isCitadel ? 0.76 : 0.66);
    const gyroRy = gyroRx * 0.38;
    const gyroTilt = Math.sin(tw.spinPhase * 0.55) * 0.34;
    ctx.save();
    ctx.translate(0, spireY);
    ctx.rotate(gyroTilt);
    ctx.strokeStyle = isCitadel ? 'rgba(253, 224, 71, 0.55)' : pal.bright;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = isCitadel ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, gyroRx, gyroRy, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Central 6-faceted levitating diamond crystal reactor
    const cw = isCitadel ? 16.5 : 11.5;
    const chTop = isCitadel ? 27 : 20;
    const chBot = isCitadel ? 20 : 14.5;
    drawFacetedCrystal(
      ctx,
      0,
      spireY,
      cw,
      chTop,
      chBot,
      tw.hitFlash > 0.15 ? '#ffffff' : tw.slowTimer > 0 ? '#e0f2fe' : pal.core,
      tw.hitFlash > 0.15 ? '#ffffff' : tw.slowTimer > 0 ? '#7dd3fc' : pal.bright,
      tw.hitFlash > 0.15 ? '#cbd5e1' : pal.deep,
      '#ffffff'
    );

    // Front half of tilted gyroscopic ring (wraps visibly around crystal!)
    ctx.save();
    ctx.translate(0, spireY);
    ctx.rotate(gyroTilt);
    ctx.strokeStyle = isCitadel ? '#fde047' : pal.core;
    ctx.lineWidth = isCitadel ? 2.3 : 1.7;
    ctx.beginPath();
    ctx.ellipse(0, 0, gyroRx, gyroRy, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();

    // Orbiting mini prism satellites
    const satCount = isCitadel ? 3 : 2;
    for (let i = 0; i < satCount; i++) {
      const a = tw.spinPhase + (Math.PI * 2 * i) / satCount;
      const sx = Math.cos(a) * gyroRx * 0.96;
      const sy = spireY + Math.sin(a) * gyroRy * 1.05;
      drawFacetedCrystal(
        ctx,
        sx,
        sy,
        isCitadel ? 4.4 : 3.4,
        isCitadel ? 7 : 5.4,
        isCitadel ? 5.2 : 4,
        '#ffffff',
        isCitadel ? '#fde047' : pal.bright,
        pal.deep,
        '#ffffff'
      );
    }

    // Floating sovereign crown halo atop the Citadel
    if (isCitadel) {
      const crownY = spireY - chTop - 5;
      ctx.strokeStyle = tw.active ? '#fde047' : pal.bright;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, crownY, 12, 4.4, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (const ox of [-9, 0, 9]) {
        const oy = ox === 0 ? crownY - 6 : crownY - 3;
        drawPolygon(ctx, ox, oy, ox === 0 ? 3.8 : 2.6, 4, 0);
        ctx.fillStyle = '#fef08a';
        ctx.fill();
      }
    }

    // Thick crystalline ice cage if frozen
    if (tw.freezeTimer > 0) {
      this.drawIcePrison(ctx, r * 0.96, 2, tw.x);
    }

    ctx.restore();
  }

  /** In-arena size of a rasterised rig: same silhouette as the card preview. */
  private rigSpriteSize(u: Unit): number {
    return this.rigSpriteSizeFor(u.cardId, u.radius, u.isBuilding);
  }

  /** Same sizing rules for a live unit and for the placement ghost. */
  private rigSpriteSizeFor(cardId: CardId, radius: number, isBuilding: boolean): number {
    const wave = cardId === 'shards' || cardId === 'wasps' || cardId === 'raider' || cardId === 'duelist' || cardId === 'pyromancer' || cardId === 'colossus' ? 1.5 : 1;
    // Push units are heavy, but the colossus is a walker: it must not dwarf the bridge.
    const heavy =
      cardId === 'colossus'
        ? 0.58
        : cardId === 'golem' || cardId === 'dreadnought'
          ? 1.18
          : cardId === 'leviathan'
            ? 1.15
            : 1;
    const base = isBuilding ? radius * 4.8 : radius * 5.6;
    return base * wave * heavy * (SPRITE_SCALE[cardId] ?? 1);
  }

  /** Vehicles and aircraft turn their hull toward the target; infantry keeps the card pose. */
  /** Bright sweep in front of melee troops so a hit reads as a weapon swing, not a lean. */
  private drawMeleeSwing(ctx: CanvasRenderingContext2D, u: Unit, drawY: number): void {
    const def = CARDS[u.cardId];
    if (u.isBuilding || def.role !== 'troop' || (def.range ?? 0) > 40 || def.attackType === 'heal') return;
    const k = Math.min(1, u.attackAnim);
    const sweep = Math.sin(k * Math.PI);
    if (sweep <= 0.06) return;
    const pal = TEAM_PALETTE[u.team];
    const r = this.rigSpriteSize(u) * 0.22;
    ctx.save();
    ctx.translate(u.x, drawY + r * 0.15);
    ctx.rotate(u.angle);
    ctx.lineCap = 'round';
    ctx.globalAlpha = sweep * 0.7;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, -1.15 + sweep * 0.85, -0.05 + sweep * 0.85);
    ctx.stroke();
    ctx.strokeStyle = pal.bright;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.85, -1.1 + sweep * 0.85, -0.1 + sweep * 0.85);
    ctx.stroke();
    ctx.restore();
  }

  /** Troop bodies are drawn by the live SVG layer so preview and field share animations. */
  private liveUnit(u: Unit): boolean {
    return this.liveUnitRigs && u.deployTimer <= 0;
  }

  public spriteSizeFor(u: Unit): number {
    return this.rigSpriteSize(u);
  }

  /** Draws the exact SVG rig used by the deck preview. Returns false until it is cached. */
  private drawRigSprite(
    ctx: CanvasRenderingContext2D,
    u: Unit,
    x: number,
    y: number,
    angle: number,
    alpha: number,
    scale = 1,
    rotate = true
  ): boolean {
    const sprite = getRigSprite(u.cardId, u.team);
    if (!sprite) return false;
    const size = this.rigSpriteSize(u) * scale;
    // Smooth turn: interpolate toward the aim direction so the model never snaps.
    let target = angle;
    let cur = this.faceAngles.get(u.id) ?? target;
    let diff = target - cur;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    cur += diff * 0.22;
    this.faceAngles.set(u.id, cur);
    if (this.faceAngles.size > 500) this.faceAngles.clear();
    ctx.save();
    ctx.globalAlpha = alpha;
    if (u.stealthed) ctx.filter = 'saturate(0.45) brightness(1.06)';
    else if (u.hitFlash > 0.12) ctx.filter = `brightness(${1 + Math.min(0.55, u.hitFlash * 0.6)})`;
    ctx.translate(x, y);
    if (!u.isBuilding && rotate) {
      const punch = Math.sin(Math.min(1, u.attackAnim) * Math.PI);
      // Units turn with their movement/aim direction, exactly like the old canvas rigs.
      if (punch > 0) {
        ctx.rotate(punch * 0.05);
        ctx.translate(punch * 4, 0);
        ctx.scale(1 + punch * 0.05, 1 - punch * 0.03);
      }
      ctx.rotate(cur);
    }
    // The ballista turns toward its shot; the new rig already points its bolt along +x.
    if (u.isBuilding && u.cardId === 'crossbow') ctx.rotate(cur);
    ctx.drawImage(sprite, -size / 2, -size * 0.55, size, size);
    ctx.restore();
    return true;
  }

  private drawUnit(ctx: CanvasRenderingContext2D, u: Unit, t: number): void {
    // Drilling from the citadel to the chosen point before the rig surfaces
    if (u.cardId === 'drill' && u.deployTimer > 0) {
      const from = TOWER_POSITIONS[u.team].citadel;
      const progress = Math.max(0, Math.min(1, 1 - u.deployTimer / Math.max(0.01, u.deployDuration)));
      const hx = from.x + (u.x - from.x) * progress;
      const hy = from.y + (u.y - from.y) * progress;
      ctx.save();
      ctx.strokeStyle = 'rgba(120, 113, 108, 0.65)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.setLineDash([12, 8]);
      ctx.lineDashOffset = -t * 60;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.fillStyle = 'rgba(2, 6, 18, 0.5)';
      ctx.beginPath();
      ctx.arc(from.x, from.y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.translate(hx, hy);
      ctx.rotate(Math.atan2(u.y - from.y, u.x - from.x) + Math.PI / 2);
      ctx.fillStyle = '#78716c';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(9, 2);
      ctx.lineTo(4, 2);
      ctx.lineTo(4, 12);
      ctx.lineTo(-4, 12);
      ctx.lineTo(-4, 2);
      ctx.lineTo(-9, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = t * 4 + (Math.PI * 2 * i) / 4;
        ctx.fillStyle = 'rgba(214, 211, 209, 0.7)';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 12, Math.sin(a) * 12, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }
    const pal = TEAM_PALETTE[u.team];
    const alt = getUnitAltitude(u.cardId);
    const isAir = u.moveLayer === 'air';
    const isHoverMage =
      u.cardId === 'cryomage' || u.cardId === 'medic' || u.cardId === 'pyromancer';
    const frozen = u.freezeTimer > 0;
    const hover = frozen
      ? 0
      : isAir
        ? Math.sin(t * (u.cardId === 'dreadnought' ? 3.2 : 5.6) + u.id) * 3.8
        : u.cardId === 'shards'
          ? 3.4 + Math.sin(t * 6.4 + u.id * 2.3) * 1.9
          : isHoverMage
            ? 5 + Math.sin(t * (u.cardId === 'pyromancer' ? 3.6 : 4.8) + u.id) * 2.6
            : Math.abs(Math.sin(u.walkPhase)) *
              (u.cardId === 'golem' ? 2.1 : u.cardId === 'colossus' ? 1.8 : 2.8);
    // Soft ground shadow: the unit must sit on the arena, not float above it.
    const shadowR = this.rigSpriteSize(u) * (u.isBuilding ? 0.3 : 0.24);
    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.12)';
    ctx.beginPath();
    ctx.ellipse(u.x, u.y + u.radius * 0.45, shadowR, shadowR * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Team ring lives on the ground too, so it never turns with a hull.
    // Buildings stand still, so they only get the soft shadow (no ovals under them).
    if (!u.isBuilding) {
      ctx.strokeStyle = u.team === 'blue' ? 'rgba(56, 189, 248, 0.55)' : 'rgba(251, 113, 133, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(u.x, u.y + u.radius * 0.45, shadowR * 1.2, shadowR * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    const stunJx = u.stunTimer > 0 ? Math.sin(t * 72 + u.id * 3.1) * 1.8 : 0;
    const stunJy = u.stunTimer > 0 ? Math.cos(t * 63 + u.id * 1.7) * 1.2 : 0;
    const drawY = u.y - alt - hover + stunJy;
    const spawnK = u.deployTimer > 0 ? 1 - u.deployTimer / u.deployDuration : 1;

    ctx.save();
    if (u.hasteTimer > 0 && spawnK >= 1) {
      ctx.strokeStyle = 'rgba(240, 171, 252, 0.9)';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.ellipse(u.x, u.y + 3, u.radius + 6, (u.radius + 6) * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (u.slowTimer > 0 && spawnK >= 1 && !frozen) {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.ellipse(u.x, u.y + 3, u.radius + 5.5, (u.radius + 5.5) * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const lifeRatio = u.maxLife > 0 ? Math.max(0, u.lifeTimer / u.maxLife) : 1;
    const spawnProg = u.spawnInterval > 0 ? Math.max(0, Math.min(1, 1 - u.spawnTimer / u.spawnInterval)) : 0;

    if (spawnK < 1) {
      const beamW = u.radius * 1.55 * (1 - spawnK * 0.65);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const beamGrad = ctx.createLinearGradient(0, u.y - 108, 0, u.y);
      beamGrad.addColorStop(0, 'rgba(255,255,255,0)');
      beamGrad.addColorStop(0.7, pal.glow);
      beamGrad.addColorStop(1, '#ffffff');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(u.x - beamW, u.y - 108, beamW * 2, 108);
      ctx.restore();

      ctx.strokeStyle = pal.core;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(u.x, u.y, u.radius * (1.88 - spawnK * 0.8), 0, Math.PI * 2);
      ctx.stroke();

      ctx.translate(u.x, drawY);
      const s = 0.45 + spawnK * 0.55;
      ctx.scale(s, s);
      if (!this.liveUnit(u) && !this.drawRigSprite(ctx, u, 0, 0, 0, 0.28 + spawnK * 0.72, 1 / s, false)) {
        this.drawArchetypeGeometry(ctx, u.cardId, u.team, 0, 0, u.angle, u.radius, u.attackAnim, u.hitFlash, t, lifeRatio, u.walkPhase, u.chargeRatio, spawnProg, u.spawnPulse);
      }
    } else {
      const veil = u.stealthed;
      if (veil) {
        ctx.save();
        ctx.globalAlpha = 0.3 + Math.sin(t * 3.4 + u.id) * 0.05;
        if (!this.liveUnit(u) && !this.drawRigSprite(ctx, u, u.x + stunJx, drawY, u.angle, 1)) {
          this.drawArchetypeGeometry(ctx, u.cardId, u.team, u.x + stunJx, drawY, u.angle, u.radius, u.attackAnim, u.hitFlash, frozen ? u.id : t, lifeRatio, u.walkPhase, u.chargeRatio, spawnProg, u.spawnPulse);
        }
        ctx.restore();

        ctx.save();
        ctx.strokeStyle = 'rgba(167, 139, 250, 0.5)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.ellipse(u.x, drawY + 2, u.radius + 5, (u.radius + 5) * 0.6, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (!this.liveUnit(u) && !this.drawRigSprite(ctx, u, u.x + stunJx, drawY, u.angle, 1)) {
        this.drawArchetypeGeometry(ctx, u.cardId, u.team, u.x + stunJx, drawY, u.angle, u.radius, u.attackAnim, u.hitFlash, frozen ? u.id : t, lifeRatio, u.walkPhase, u.chargeRatio, spawnProg, u.spawnPulse);
      }
      this.drawMeleeSwing(ctx, u, drawY);

      if (u.slowTimer > 0 && !frozen) {
        // Soft frost rim tint + orbiting ice speck
        const fa = t * 3.1 + u.id;
        ctx.fillStyle = 'rgba(125, 211, 252, 0.24)';
        ctx.beginPath();
        ctx.arc(u.x, drawY, u.radius + 1, 0, Math.PI * 2);
        ctx.fill();
        drawPolygon(ctx, u.x + Math.cos(fa) * (u.radius + 4), drawY + Math.sin(fa) * (u.radius * 0.65), 3.4, 4, fa);
        ctx.fillStyle = '#e0f2fe';
        ctx.fill();
      }

      if (frozen) {
        ctx.save();
        ctx.translate(u.x, drawY);
        this.drawIcePrison(ctx, u.radius * 0.96, 4, u.id);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawArchetypeGeometry(
    ctx: CanvasRenderingContext2D,
    cardId: CardId,
    team: Team,
    x: number,
    y: number,
    angle: number,
    r: number,
    attackAnim: number,
    hitFlash: number,
    t: number,
    lifeRatio = 1,
    walkPhase = 0,
    chargeRatio = 0,
    spawnProg = 0,
    spawnPulse = 0
  ): void {
    const pal = TEAM_PALETTE[team];
    const flash = hitFlash > 0.22;

    ctx.save();
    ctx.translate(x, y);

    if (cardId === 'pylon') {
      // 2.5D extruded octagonal tesla foundation
      drawPolygon(ctx, 0, 6, r + 2, 8, Math.PI / 8);
      ctx.fillStyle = '#070b15';
      ctx.fill();
      drawPolygon(ctx, 0, 0, r, 8, Math.PI / 8);
      const pg = ctx.createLinearGradient(-r, -r, r, r);
      pg.addColorStop(0, flash ? '#ffffff' : pal.metalLight);
      pg.addColorStop(1, pal.metalDark);
      ctx.fillStyle = pg;
      ctx.fill();
      ctx.strokeStyle = flash ? '#ffffff' : pal.bright;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Remaining lifetime progress glow ring
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, r - 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = pal.bright;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r - 4.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lifeRatio);
      ctx.stroke();

      // Stacked induction copper/cyan coils
      for (const [cy, rad] of [
        [-4, 10.5],
        [-9.5, 8.2],
        [-14.5, 6.2],
      ] as const) {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(0, cy, rad, rad * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = pal.bright;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // 3 armored hydraulic tripod legs
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (Math.PI * 2 * i) / 3;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (r * 0.88), Math.sin(a) * (r * 0.88));
        ctx.lineTo(Math.cos(a) * 5.5, Math.sin(a) * 5.5 - 15);
        ctx.stroke();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }

      // Levitating faceted Tesla spire crystal
      const cy = -21 + Math.sin(t * 5) * 2.2 - attackAnim * 2.5;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(0, cy, 1, 0, cy, 24);
      glow.addColorStop(0, pal.glow);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, cy, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      drawFacetedCrystal(
        ctx,
        0,
        cy,
        8.2,
        13.5 + attackAnim * 2.5,
        10,
        '#ffffff',
        flash || attackAnim > 0.5 ? '#ffffff' : pal.bright,
        pal.deep,
        '#ffffff'
      );

      // Idle electric filament crackling around crystal crest
      ctx.strokeStyle = pal.core;
      ctx.lineWidth = 1.2;
      const sa = t * 7.5;
      ctx.beginPath();
      ctx.arc(0, cy, 12.5, sa, sa + 1.05);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, cy, 12.5, sa + Math.PI, sa + Math.PI + 0.9);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (cardId === 'drill') {
      // Tripod-mounted drilling rig with a spinning auger
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (Math.PI * 2 * i) / 3;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (r * 0.95), Math.sin(a) * (r * 0.95));
        ctx.lineTo(Math.cos(a) * (r * 1.45), Math.sin(a) * (r * 1.45) + 4);
        ctx.stroke();
        ctx.strokeStyle = '#a8a29e';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
      drawRoundedRect(ctx, -r * 0.85, -r * 0.9, r * 1.7, r * 1.5, 5);
      ctx.fillStyle = flash ? '#ffffff' : '#334155';
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.stroke();
      drawRoundedRect(ctx, -r * 0.45, -r * 1.35, r * 0.9, r * 0.6, 3);
      ctx.fillStyle = '#57534e';
      ctx.fill();
      ctx.strokeStyle = '#d6d3d1';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      const spin = t * 7 + attackAnim * 24;
      ctx.strokeStyle = '#e7e5e4';
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 5; i++) {
        const y0 = r * 0.15 + i * r * 0.22;
        ctx.beginPath();
        ctx.ellipse(0, y0, r * 0.5, r * 0.16, 0, spin + i, spin + i + 2.4);
        ctx.stroke();
      }
      drawPolygon(ctx, 0, r * 1.32, 4.5, 3, Math.PI);
      ctx.fillStyle = attackAnim > 0 ? '#fbbf24' : '#a8a29e';
      ctx.fill();
      ctx.strokeStyle = '#57534e';
      ctx.lineWidth = 1;
      ctx.stroke();
      return;
    }

    if (cardId === 'crossbow') {
      // Siege crossbow emplacement on a hex base
      drawPolygon(ctx, 0, 6, r + 2, 6, Math.PI / 6);
      ctx.fillStyle = '#0b1220';
      ctx.fill();
      drawRoundedRect(ctx, -r * 1.15, -r * 0.35, r * 2.3, r * 1.25, 5);
      ctx.fillStyle = flash ? '#ffffff' : '#334155';
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.stroke();
      drawRoundedRect(ctx, -r * 0.2, -r * 1.25, r * 0.4, r * 1.1, 2);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // The bow follows the current target (angle is set by combat code)
      ctx.save();
      ctx.translate(0, -r * 0.8);
      ctx.rotate(angle + Math.PI / 2);
      ctx.translate(0, r * 0.8);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 1.9, -r * 1.15);
      ctx.quadraticCurveTo(0, -r * 2.35, r * 1.9, -r * 1.15);
      ctx.stroke();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-r * 1.9, -r * 1.15);
      ctx.lineTo(0, -r * 0.62 - attackAnim * 4);
      ctx.lineTo(r * 1.9, -r * 1.15);
      ctx.stroke();
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.7);
      ctx.lineTo(0, -r * 2.2);
      ctx.stroke();
      ctx.restore();
      // Restore the function-level transform as well: without this every frame
      // left the canvas translated to the crossbow, hiding the rest of the arena.
      ctx.restore();
      return;
    }

    if (cardId === 'reactor') {
      // Industrial Drone Factory & glowing synthesis portal
      drawPolygon(ctx, 0, 7, r + 2.5, 6, Math.PI / 6);
      ctx.fillStyle = '#060c14';
      ctx.fill();

      drawPolygon(ctx, 0, 0, r + 1.5, 6, Math.PI / 6);
      const fg = ctx.createLinearGradient(-r, -r, r, r);
      fg.addColorStop(0, flash ? '#ffffff' : pal.metalLight);
      fg.addColorStop(0.5, pal.metalMid);
      fg.addColorStop(1, pal.metalDark);
      ctx.fillStyle = fg;
      ctx.fill();
      ctx.strokeStyle = flash ? '#ffffff' : '#34d399';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Corner armored clamps with team pips
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + (Math.PI * 2 * i) / 6;
        const px = Math.cos(a) * (r * 0.88);
        const py = Math.sin(a) * (r * 0.88);
        drawPolygon(ctx, px, py, 4.5, 4, a);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.strokeStyle = pal.bright;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Recessed swirling synthesis vortex portal
      const pRad = r * (0.64 + spawnPulse * 0.14);
      const vg = ctx.createRadialGradient(0, 0, 2, 0, 0, pRad);
      vg.addColorStop(0, '#ffffff');
      vg.addColorStop(0.34, '#34d399');
      vg.addColorStop(0.72, pal.deep);
      vg.addColorStop(1, '#020617');
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.arc(0, 0, pRad, 0, Math.PI * 2);
      ctx.fill();

      // Rotating iris aperture blades inside vortex
      ctx.save();
      ctx.rotate(t * (2.2 + spawnPulse * 4));
      ctx.strokeStyle = 'rgba(209, 250, 229, 0.78)';
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 3; i++) {
        const a = (Math.PI * 2 * i) / 3;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 4, Math.sin(a) * 4, pRad * 0.68, a, a + 1.15);
        ctx.stroke();
      }
      ctx.restore();

      // Outer spawn countdown arc gauge
      ctx.strokeStyle = '#6ee7b7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * spawnProg);
      ctx.stroke();

      // Overhead drone bay hologram silhouette preparing to emerge
      const holoScale = 0.45 + spawnProg * 0.55;
      ctx.save();
      ctx.translate(0, -10 - spawnProg * 5);
      ctx.scale(holoScale, holoScale);
      ctx.globalAlpha = 0.45 + spawnProg * 0.5;
      ctx.rotate(team === 'blue' ? -Math.PI / 2 : Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-7, 7);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-7, -7);
      ctx.closePath();
      ctx.fillStyle = '#a7f3d0';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();

      // Remaining life arc rim
      ctx.strokeStyle = pal.bright;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r + 3.2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lifeRatio);
      ctx.stroke();

      ctx.restore();
      return;
    }

    // Subtle crisp team base selection ring
    const baseAlpha = ctx.globalAlpha;
    ctx.strokeStyle = pal.primary;
    ctx.globalAlpha = baseAlpha * 0.5;
    ctx.lineWidth = cardId === 'golem' || cardId === 'dreadnought' ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r + 2.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = baseAlpha;

    ctx.rotate(angle);

    if (cardId === 'fighter') {
      const lunge = Math.sin(attackAnim * Math.PI) * 6;
      ctx.translate(lunge, 0);

      // Flowing radiant rear energy cape/plume
      const wave = Math.sin(walkPhase) * 4.5;
      const capeGrad = ctx.createLinearGradient(-4, 0, -r - 12, 0);
      capeGrad.addColorStop(0, pal.primary);
      capeGrad.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = capeGrad;
      ctx.beginPath();
      ctx.moveTo(-6, -7);
      ctx.quadraticCurveTo(-14, wave * 0.5, -r - 12, wave);
      ctx.lineTo(-r - 8, wave + 4);
      ctx.quadraticCurveTo(-12, 4, -6, 7);
      ctx.closePath();
      ctx.fill();

      // Broad glowing plasma greatsword with crossguard
      ctx.save();
      const swing = attackAnim > 0 ? -1.38 + (1 - attackAnim) * 2.76 : -0.48 + Math.sin(walkPhase) * 0.14;
      ctx.rotate(swing);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(1, 6, 4, 8);
      ctx.beginPath();
      ctx.moveTo(4, 12.2);
      ctx.lineTo(27, 13.4);
      ctx.lineTo(31, 9.8);
      ctx.lineTo(23, 6.2);
      ctx.lineTo(4, 7.2);
      ctx.closePath();
      const bg = ctx.createLinearGradient(4, 6, 30, 12);
      bg.addColorStop(0, pal.bright);
      bg.addColorStop(0.55, pal.core);
      bg.addColorStop(1, '#ffffff');
      ctx.fillStyle = flash ? '#ffffff' : bg;
      ctx.fill();
      ctx.strokeStyle = pal.primary;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      // Layered chamfered shoulder pauldrons
      for (const side of [-1, 1]) {
        drawPolygon(ctx, -1, side * (r * 0.72), 7.4, 5, side * 0.4);
        ctx.fillStyle = flash ? '#ffffff' : pal.metalMid;
        ctx.fill();
        ctx.strokeStyle = pal.bright;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = pal.primary;
        ctx.fillRect(-3.5, side * (r * 0.72) - 1.5, 5, 3);
      }

      // Main armored breastplate & crested knight helm
      const bodyGrad = ctx.createLinearGradient(-r, -r, r, r);
      bodyGrad.addColorStop(0, flash ? '#ffffff' : pal.metalLight);
      bodyGrad.addColorStop(1, pal.metalDark);
      drawPolygon(ctx, 1, 0, r * 0.78, 6, 0);
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Glowing visor slit + crown crest
      ctx.fillStyle = pal.core;
      ctx.beginPath();
      ctx.moveTo(9.5, 0);
      ctx.lineTo(4, -5.2);
      ctx.lineTo(5.8, 0);
      ctx.lineTo(4, 5.2);
      ctx.closePath();
      ctx.fill();

      // Curved holographic tower buckler shield
      ctx.strokeStyle = pal.bright;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(3, -1, r * 0.9, -1.25, -0.05);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(3.5, -1, r * 0.9, -1.12, -0.16);
      ctx.stroke();
    } else if (cardId === 'valkyrie') {
      // Swirling cyber-valkyrie with sweeping twin-headed plasma glaive
      const spinRot = attackAnim > 0 ? (1 - attackAnim) * Math.PI * 2.2 : Math.sin(walkPhase) * 0.16;

      // Radiant ribbon scarf trails behind movement
      const flutter = Math.sin(walkPhase * 1.1) * 5;
      ctx.fillStyle = 'rgba(251, 113, 133, 0.45)';
      ctx.beginPath();
      ctx.moveTo(-6, -4);
      ctx.quadraticCurveTo(-16, -8 + flutter, -26, flutter);
      ctx.lineTo(-22, 5 + flutter);
      ctx.quadraticCurveTo(-13, 2, -6, 4);
      ctx.closePath();
      ctx.fill();

      // Long rotating twin-blade crescent glaive
      ctx.save();
      ctx.rotate(spinRot);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -29);
      ctx.lineTo(0, 29);
      ctx.stroke();

      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(1, side);
        ctx.beginPath();
        ctx.moveTo(-2, 14);
        ctx.quadraticCurveTo(16, 20, 12, 31);
        ctx.lineTo(0, 28);
        ctx.quadraticCurveTo(5, 21, -2, 18);
        ctx.closePath();
        const gg = ctx.createLinearGradient(0, 14, 14, 30);
        gg.addColorStop(0, pal.bright);
        gg.addColorStop(0.55, '#fde047');
        gg.addColorStop(1, '#ffffff');
        ctx.fillStyle = flash ? '#ffffff' : gg;
        ctx.fill();
        ctx.strokeStyle = pal.primary;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // Winged armored shoulders
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-2, r + 2);
      ctx.lineTo(-12, r * 0.72);
      ctx.lineTo(-7, 0);
      ctx.lineTo(-12, -r * 0.72);
      ctx.lineTo(-2, -r - 2);
      ctx.closePath();
      ctx.fillStyle = flash ? '#ffffff' : pal.metalMid;
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Core crest diamond helm
      drawPolygon(ctx, 2, 0, 8.6, 8, Math.PI / 8);
      ctx.fillStyle = flash ? '#ffffff' : pal.deep;
      ctx.fill();
      ctx.strokeStyle = pal.core;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawPolygon(ctx, 4.5, 0, 4.2, 4, 0);
      ctx.fillStyle = '#fef08a';
      ctx.fill();
    } else if (cardId === 'archer') {
      const recoil = attackAnim * 3.8;
      ctx.translate(-recoil, 0);

      // Billowing angular scout cloak
      const wave = Math.sin(walkPhase) * 3.8;
      ctx.fillStyle = pal.deep;
      ctx.beginPath();
      ctx.moveTo(2, -10);
      ctx.lineTo(-17, -7 + wave * 0.5);
      ctx.lineTo(-14, wave);
      ctx.lineTo(-17, 7 + wave * 0.5);
      ctx.lineTo(2, 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.bright;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Dual-limb composite crystal rail-bow
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(3, 0, 14, -1.12, 1.12);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Floating tip prism emitters
      for (const s of [-1, 1]) {
        drawPolygon(ctx, 9.5, s * 13, 3.2, 4, 0);
        ctx.fillStyle = pal.core;
        ctx.fill();
      }

      // Bowstring + glowing arrow nocked when ready
      const pull = attackAnim > 0.25 ? 5 : -4.5;
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(9.5, -12.6);
      ctx.lineTo(pull, 0);
      ctx.lineTo(9.5, 12.6);
      ctx.stroke();

      if (attackAnim < 0.45) {
        ctx.strokeStyle = pal.bright;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(pull, 0);
        ctx.lineTo(19, 0);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(22, 0);
        ctx.lineTo(16, -2.8);
        ctx.lineTo(16, 2.8);
        ctx.closePath();
        ctx.fill();
      }

      // Hooded prism helmet
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-5, 9.5);
      ctx.lineTo(-9, 0);
      ctx.lineTo(-5, -9.5);
      ctx.closePath();
      ctx.fillStyle = flash ? '#ffffff' : pal.metalMid;
      ctx.fill();
      ctx.strokeStyle = pal.bright;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      drawPolygon(ctx, 3, 0, 4.3, 4, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    } else if (cardId === 'cryomage') {
      // Hovering ground arcane frost mandala
      ctx.save();
      ctx.rotate(t * 2.1 - angle);
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.58)';
      ctx.lineWidth = 1.4;
      drawPolygon(ctx, 0, 4, r + 4.5, 6, 0);
      ctx.stroke();
      ctx.restore();

      // Layered pointed frost-weave mantle
      const mg = ctx.createLinearGradient(-r, -r, r, r);
      mg.addColorStop(0, flash ? '#ffffff' : '#bae6fd');
      mg.addColorStop(0.5, pal.primary);
      mg.addColorStop(1, '#0c4a6e');
      ctx.beginPath();
      ctx.moveTo(r + 2, 0);
      ctx.lineTo(2, r + 1);
      ctx.lineTo(-r - 5, r * 0.72);
      ctx.lineTo(-r + 1, 0);
      ctx.lineTo(-r - 5, -r * 0.72);
      ctx.lineTo(2, -r - 1);
      ctx.closePath();
      ctx.fillStyle = mg;
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.7;
      ctx.stroke();

      // Extended crystalline frost scepter
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(2, 9);
      ctx.lineTo(19 + attackAnim * 4, 11);
      ctx.stroke();
      drawPolygon(ctx, 21 + attackAnim * 4, 11, 5.2, 4, t * 3);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Ice crown spikes around prism core
      for (const s of [-1, 0, 1]) {
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.moveTo(6 + (s === 0 ? 4 : 0), s * 6);
        ctx.lineTo(-2, s * 4 - 2);
        ctx.lineTo(-2, s * 4 + 2);
        ctx.closePath();
        ctx.fill();
      }
      drawPolygon(ctx, 0, 0, 5.5, 6, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      // 3 orbiting frost crystal shards
      for (let i = 0; i < 3; i++) {
        const oa = t * 3.4 + (Math.PI * 2 * i) / 3 - angle;
        const ox = Math.cos(oa) * (r + 5);
        const oy = Math.sin(oa) * (r + 5);
        drawPolygon(ctx, ox, oy, 3.6, 4, oa);
        ctx.fillStyle = '#e0f2fe';
        ctx.fill();
      }
    } else if (cardId === 'sniper') {
      const recoil = attackAnim * 7.5;
      ctx.translate(-recoil, 0);

      // Rear tripod recoil stabilizers & backpack capacitor
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-15, -8, 9, 16);
      ctx.strokeRect(-15, -8, 9, 16);
      for (const s of [-1, 1]) {
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-6, s * 7);
        ctx.lineTo(-14, s * 14);
        ctx.stroke();
      }

      // Armored octagonal operator chassis + front shoulder blast shield
      drawPolygon(ctx, -2, 0, r * 0.85, 8, Math.PI / 8);
      ctx.fillStyle = flash ? '#ffffff' : pal.metalMid;
      ctx.fill();
      ctx.strokeStyle = pal.bright;
      ctx.lineWidth = 1.9;
      ctx.stroke();

      ctx.fillStyle = pal.deep;
      ctx.fillRect(2, -13, 7, 10);
      ctx.strokeStyle = pal.core;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(2, -13, 7, 10);

      // Twin-bar heavy electromagnetic railgun barrel
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-2, -5.5, 30, 11);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(0, -5.2, 29, 3.1);
      ctx.fillRect(0, 2.1, 29, 3.1);

      // Glowing charge gap between rails intensifying right before discharge
      const glowW = 8 + chargeRatio * 20;
      ctx.fillStyle = chargeRatio > 0.72 ? '#ffffff' : '#e879f9';
      ctx.fillRect(1, -1.6, glowW, 3.2);

      // Charging energy sphere condensing at the muzzle
      if (chargeRatio > 0.18) {
        const cr = 2.2 + chargeRatio * 5.2;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const cg = ctx.createRadialGradient(28, 0, 0.5, 28, 0, cr * 2.2);
        cg.addColorStop(0, '#ffffff');
        cg.addColorStop(0.45, '#e879f9');
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(28, 0, cr * 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Glowing single sniper optic lens
      ctx.fillStyle = '#f0abfc';
      ctx.beginPath();
      ctx.arc(3, -1, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(4, -1, 1.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (cardId === 'golem' || cardId === 'golemite') {
      const smash = Math.sin(attackAnim * Math.PI) * 8;
      const sway = Math.sin(walkPhase) * 3.2;

      // Colossal piston-driven siege gauntlets
      for (const side of [-1, 1]) {
        const armX = 8 + smash + (attackAnim > 0 ? 0 : side * sway);
        const armY = side * (r - 1);
        // Connecting hydraulic strut
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(0, side * (r * 0.55));
        ctx.lineTo(armX - 4, armY);
        ctx.stroke();

        drawPolygon(ctx, armX, armY, 10.8, 6, Math.PI / 6);
        const ag = ctx.createLinearGradient(armX - 10, armY - 10, armX + 10, armY + 10);
        ag.addColorStop(0, flash ? '#ffffff' : '#64748b');
        ag.addColorStop(1, '#0f172a');
        ctx.fillStyle = ag;
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Heated knuckle edge
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(armX, armY, 7.6, -0.7, 0.7);
        ctx.stroke();
      }

      // 2.5D heavy hexagonal obsidian-basalt chassis
      drawPolygon(ctx, -3, 0, r + 1.8, 6, 0);
      ctx.fillStyle = '#070b14';
      ctx.fill();

      drawPolygon(ctx, -1, 0, r, 6, 0);
      const gg = ctx.createLinearGradient(-r, -r, r, r);
      gg.addColorStop(0, flash ? '#ffffff' : '#64748b');
      gg.addColorStop(0.5, flash ? '#ffffff' : pal.metalMid);
      gg.addColorStop(1, '#0b1220');
      ctx.fillStyle = gg;
      ctx.fill();
      ctx.strokeStyle = flash ? '#ffffff' : pal.bright;
      ctx.lineWidth = 2.8;
      ctx.stroke();

      // Jagged dorsal crystal shoulder spikes
      for (const sy of [-12, 0, 12]) {
        ctx.beginPath();
        ctx.moveTo(-r + 4, sy - 4);
        ctx.lineTo(-r - (sy === 0 ? 9 : 6), sy);
        ctx.lineTo(-r + 4, sy + 4);
        ctx.closePath();
        ctx.fillStyle = sy === 0 ? '#fbbf24' : pal.bright;
        ctx.fill();
      }

      // Molten reactor fissure cracks crisscrossing the stone back
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6 + Math.PI / 6;
        ctx.beginPath();
        ctx.moveTo(-1, 0);
        ctx.lineTo(-1 + Math.cos(a) * (r * 0.76), Math.sin(a) * (r * 0.76));
        ctx.stroke();
      }

      // Pulsing core furnace bloom
      const corePulse = 0.88 + Math.sin(t * 6.2) * 0.14;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const fg = ctx.createRadialGradient(-1, 0, 1, -1, 0, 17 * corePulse);
      fg.addColorStop(0, 'rgba(254, 243, 199, 0.92)');
      fg.addColorStop(0.5, 'rgba(245, 158, 11, 0.52)');
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(-1, 0, 17 * corePulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      drawPolygon(ctx, -1, 0, 8.8 * corePulse, 4, Math.PI / 4);
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
      drawPolygon(ctx, -1, 0, 5.2 * corePulse, 4, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      // Recessed armored helm & glowing furnace visor
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(r * 0.34, -9, 9, 18);
      ctx.fillStyle = pal.core;
      ctx.fillRect(r * 0.48, -7, 4.5, 14);
    } else if (cardId === 'swarm') {
      const dart = attackAnim * 4;
      const buzz = Math.sin(walkPhase * 1.4) * 0.16;
      ctx.rotate(buzz);
      ctx.translate(dart, 0);

      // Tiny ion exhaust trail flicker
      ctx.fillStyle = pal.bright;
      ctx.beginPath();
      ctx.moveTo(-r * 0.4, -2.5);
      ctx.lineTo(-r - 5 - Math.sin(t * 32) * 2.5, 0);
      ctx.lineTo(-r * 0.4, 2.5);
      ctx.closePath();
      ctx.fill();

      // Forward needle arc mandibles
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(r * 0.5, -4);
      ctx.lineTo(r + 5, -2);
      ctx.moveTo(r * 0.5, 4);
      ctx.lineTo(r + 5, 2);
      ctx.stroke();

      // Metallic swept wasp-drone hull
      ctx.beginPath();
      ctx.moveTo(r + 3.5, 0);
      ctx.lineTo(-2, r + 1.5);
      ctx.lineTo(-r, r * 0.72);
      ctx.lineTo(-r * 0.38, 0);
      ctx.lineTo(-r, -r * 0.72);
      ctx.lineTo(-2, -r - 1.5);
      ctx.closePath();
      ctx.fillStyle = flash ? '#ffffff' : pal.primary;
      ctx.fill();
      ctx.strokeStyle = pal.core;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(2.5, 0, 2.7, 0, Math.PI * 2);
      ctx.fill();
    } else if (cardId === 'interceptor') {
      const recoil = attackAnim * 3.5;
      ctx.translate(-recoil, 0);

      // Luminous dual plasma afterburner plumes
      const flame = 12 + Math.sin(t * 30) * 4;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const fy of [-6.8, 6.8]) {
        const fg = ctx.createLinearGradient(-7, fy, -7 - flame, fy);
        fg.addColorStop(0, '#ffffff');
        fg.addColorStop(0.4, pal.bright);
        fg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(-7, fy - 3.4);
        ctx.lineTo(-7 - flame, fy);
        ctx.lineTo(-7, fy + 3.4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Detached hovering neon wingtip blades
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(6, s * (r + 3));
        ctx.lineTo(-8, s * (r + 10.5));
        ctx.lineTo(-11, s * (r + 7.5));
        ctx.lineTo(-1, s * (r + 2));
        ctx.closePath();
        ctx.fillStyle = pal.bright;
        ctx.fill();
      }

      // Sculpted forward-swept stealth delta frame
      const hullGrad = ctx.createLinearGradient(-12, -r, r + 6, r);
      hullGrad.addColorStop(0, flash ? '#ffffff' : pal.metalDark);
      hullGrad.addColorStop(0.55, flash ? '#ffffff' : pal.metalMid);
      hullGrad.addColorStop(1, pal.metalLight);
      ctx.beginPath();
      ctx.moveTo(r + 8, 0);
      ctx.lineTo(3, 5.5);
      ctx.lineTo(-9, r + 5.5);
      ctx.lineTo(-13, r + 0.5);
      ctx.lineTo(-6, 4.2);
      ctx.lineTo(-11, 0);
      ctx.lineTo(-6, -4.2);
      ctx.lineTo(-13, -r - 0.5);
      ctx.lineTo(-9, -r - 5.5);
      ctx.lineTo(3, -5.5);
      ctx.closePath();
      ctx.fillStyle = hullGrad;
      ctx.fill();
      ctx.strokeStyle = pal.bright;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Forward twin laser barrels
      ctx.fillStyle = pal.core;
      ctx.fillRect(6, -6.5, 8, 1.8);
      ctx.fillRect(6, 4.7, 8, 1.8);

      // Wing stripe emissives
      ctx.strokeStyle = pal.core;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(1, 5.5);
      ctx.lineTo(-9, r + 2.5);
      ctx.moveTo(1, -5.5);
      ctx.lineTo(-9, -r - 2.5);
      ctx.stroke();

      // Glass prism cockpit canopy with highlight
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(2, 4.2);
      ctx.lineTo(-5, 0);
      ctx.lineTo(2, -4.2);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.fillStyle = pal.bright;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(1, 2.3);
      ctx.lineTo(-3, 0);
      ctx.closePath();
      ctx.fill();
    } else if (cardId === 'dreadnought') {
      // Colossal aerial siege battleship with twin spinning hover-turbine rings
      const recoil = attackAnim * 2.5;
      ctx.scale(1 - recoil * 0.02, 1 + recoil * 0.02);

      // Side glowing repulsor turbine nacelles
      for (const s of [-1, 1]) {
        const ty = s * (r + 5);
        // Connecting armored gantry spar
        ctx.fillStyle = '#334155';
        ctx.fillRect(-7, s * (r * 0.45), 14, s * 13);

        // Outer metallic turbine shroud
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, ty, 11.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Glowing lift plasma core
        const tg = ctx.createRadialGradient(0, ty, 1, 0, ty, 9.2);
        tg.addColorStop(0, '#ffffff');
        tg.addColorStop(0.5, pal.bright);
        tg.addColorStop(1, pal.deep);
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(0, ty, 8.8, 0, Math.PI * 2);
        ctx.fill();

        // Spinning rotor blades
        ctx.save();
        ctx.translate(0, ty);
        ctx.rotate(t * 9.5 * s);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.lineWidth = 2.2;
        for (let b = 0; b < 4; b++) {
          const ba = (Math.PI * b) / 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ba) * -8.4, Math.sin(ba) * -8.4);
          ctx.lineTo(Math.cos(ba) * 8.4, Math.sin(ba) * 8.4);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Main rear thruster plasma bloom
      const flame = 14 + Math.sin(t * 22) * 3.5;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const fy of [-7, 0, 7]) {
        ctx.fillStyle = fy === 0 ? '#fef08a' : '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(-r - 2, fy - 3.2);
        ctx.lineTo(-r - (fy === 0 ? flame + 5 : flame), fy);
        ctx.lineTo(-r - 2, fy + 3.2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Massive beveled multi-deck armored hull
      const dg = ctx.createLinearGradient(-r, -r * 0.7, r + 10, r * 0.7);
      dg.addColorStop(0, flash ? '#ffffff' : pal.metalDark);
      dg.addColorStop(0.5, flash ? '#ffffff' : pal.metalMid);
      dg.addColorStop(1, pal.metalLight);
      ctx.beginPath();
      ctx.moveTo(r + 12, 0);
      ctx.lineTo(r * 0.55, r * 0.66);
      ctx.lineTo(-r * 0.68, r * 0.72);
      ctx.lineTo(-r - 5, r * 0.38);
      ctx.lineTo(-r - 5, -r * 0.38);
      ctx.lineTo(-r * 0.68, -r * 0.72);
      ctx.lineTo(r * 0.55, -r * 0.66);
      ctx.closePath();
      ctx.fillStyle = dg;
      ctx.fill();
      ctx.strokeStyle = flash ? '#ffffff' : pal.bright;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Golden armored bow ram
      ctx.beginPath();
      ctx.moveTo(r + 13, 0);
      ctx.lineTo(r * 0.45, r * 0.42);
      ctx.lineTo(r * 0.65, 0);
      ctx.lineTo(r * 0.45, -r * 0.42);
      ctx.closePath();
      ctx.fillStyle = '#fbbf24';
      ctx.fill();

      // Dorsal armored spine + glowing energy stripes
      ctx.fillStyle = pal.deep;
      drawRoundedRect(ctx, -15, -8.5, 29, 17, 5);
      ctx.fill();
      ctx.strokeStyle = pal.core;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Central pulsing bomb reactor dome
      const coreP = 0.88 + Math.sin(t * 7) * 0.14;
      drawPolygon(ctx, -1, 0, 7.6 * coreP, 6, t * 1.4);
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
      drawPolygon(ctx, -1, 0, 4.2 * coreP, 6, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      // Bridge command visor
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(12, -5.5, 4, 11);
    } else if (cardId === 'bulwark') {
      // Armored shieldbearer: squat legs, power pack, and a tower shield planted forward
      const bash = Math.sin(attackAnim * Math.PI);

      for (const side of [-1, 1]) {
        const stride = Math.sin(walkPhase + (side > 0 ? Math.PI : 0)) * 3.2;
        drawRoundedRect(ctx, -r * 0.62 + stride, side * (r * 0.6) - 4.2, r * 0.95, 8.4, 3);
        ctx.fillStyle = flash ? '#ffffff' : '#0f172a';
        ctx.fill();
        ctx.strokeStyle = pal.bright;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Back-mounted reactor pack
      drawRoundedRect(ctx, -r * 0.98, -r * 0.46, r * 0.6, r * 0.92, 4);
      ctx.fillStyle = '#334155';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = pal.core;
      ctx.fillRect(-r * 0.84, -3, 4.4, 6);

      // Torso wedge
      const bg = ctx.createLinearGradient(-r, -r, r, r);
      bg.addColorStop(0, flash ? '#ffffff' : '#64748b');
      bg.addColorStop(1, '#111827');
      drawPolygon(ctx, -r * 0.18, 0, r * 0.72, 6, 0);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Helmet peeking over the shield
      drawPolygon(ctx, r * 0.02, 0, r * 0.36, 5, Math.PI / 2);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.strokeStyle = pal.bright;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = pal.core;
      ctx.fillRect(r * 0.08, -1.7, r * 0.3, 3.4);

      // Tower shield: the signature silhouette
      const sx = r * 0.52 + bash * 5;
      ctx.save();
      ctx.translate(sx, 0);
      drawRoundedRect(ctx, -r * 0.33, -r * 0.98, r * 0.66, r * 1.96, 5);
      const sg = ctx.createLinearGradient(-r * 0.33, -r, r * 0.33, r);
      sg.addColorStop(0, flash ? '#ffffff' : '#94a3b8');
      sg.addColorStop(0.55, '#475569');
      sg.addColorStop(1, '#1e293b');
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.strokeStyle = pal.bright;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      for (const oy of [-r * 0.47, 0, r * 0.47]) {
        drawPolygon(ctx, 0, oy, r * 0.17, 6, 0);
        ctx.fillStyle = pal.deep;
        ctx.fill();
        ctx.strokeStyle = pal.core;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.fillStyle = pal.core;
        ctx.beginPath();
        ctx.arc(0, oy, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const [ox, oy] of [
        [-r * 0.2, -r * 0.84],
        [r * 0.2, -r * 0.84],
        [-r * 0.2, r * 0.84],
        [r * 0.2, r * 0.84],
      ] as const) {
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(ox, oy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Short maul behind the shield
      const swing = attackAnim > 0 ? -1.0 + attackAnim * 1.9 : -0.35 + Math.sin(walkPhase) * 0.08;
      ctx.save();
      ctx.rotate(swing);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-r * 0.5, -1.6, r * 0.85, 3.2);
      drawRoundedRect(ctx, r * 0.24, -5.6, 8.5, 11.2, 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.strokeStyle = pal.core;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
    } else if (cardId === 'medic') {
      // Floating repair drone: rotating tool arms around a green medical pod
      const spin = t * 1.9;
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 2, r * 1.5, r * 0.62, 0, spin, spin + Math.PI * 1.35);
      ctx.stroke();

      for (let i = 0; i < 3; i++) {
        const a = spin + (i * Math.PI * 2) / 3;
        const ax = Math.cos(a) * r * 1.08;
        const ay = Math.sin(a) * r * 0.52;
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(ax, ay);
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(ax, ay, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      const pg = ctx.createRadialGradient(-2, -4, 1, 0, 0, r * 1.15);
      pg.addColorStop(0, flash ? '#ffffff' : '#f0fdf4');
      pg.addColorStop(0.45, '#22c55e');
      pg.addColorStop(1, '#065f46');
      drawPolygon(ctx, 0, 0, r * 0.92, 8, Math.PI / 8);
      ctx.fillStyle = pg;
      ctx.fill();
      ctx.strokeStyle = '#dcfce7';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Medical cross marks the role instantly
      ctx.fillStyle = '#f0fdf4';
      ctx.fillRect(-2.3, -r * 0.56, 4.6, r * 1.12);
      ctx.fillRect(-r * 0.5, -2.3, r, 4.6);

      // Sensor eye
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(r * 0.55, 0, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(r * 0.55, 0, 1.7 + Math.sin(t * 5) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (cardId === 'stalker') {
      // Crouched assassin: ragged cloak, twin daggers, glowing eye slits
      const sway = Math.sin(walkPhase * 0.8) * 5;
      ctx.fillStyle = 'rgba(76, 29, 149, 0.82)';
      ctx.beginPath();
      ctx.moveTo(-r * 0.4, -r * 0.8);
      ctx.quadraticCurveTo(-r * 2.0, sway * 0.6, -r * 2.5, sway * 0.2);
      ctx.quadraticCurveTo(-r * 1.9, -sway * 0.5, -r * 0.4, r * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();

      for (const side of [-1, 1]) {
        const swing = attackAnim > 0 ? (1 - attackAnim) * 1.15 : 0.22 + Math.sin(walkPhase) * 0.05;
        ctx.save();
        ctx.rotate(side * (0.5 + swing));
        ctx.strokeStyle = '#c4b5fd';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(r * 0.3, 0);
        ctx.quadraticCurveTo(r * 1.15, side * 3, r * 1.78, side * 11.5);
        ctx.stroke();
        ctx.strokeStyle = '#f5f3ff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(r * 0.34, 0);
        ctx.quadraticCurveTo(r * 1.1, side * 2.6, r * 1.62, side * 10);
        ctx.stroke();
        ctx.restore();
      }

      drawPolygon(ctx, 0, 0, r * 0.84, 4, 0);
      ctx.fillStyle = flash ? '#ffffff' : '#1e1b4b';
      ctx.fill();
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      drawPolygon(ctx, r * 0.26, 0, r * 0.44, 5, 0);
      ctx.fillStyle = '#0f0a24';
      ctx.fill();
      ctx.strokeStyle = '#7c3aed';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#c4b5fd';
      ctx.fillRect(r * 0.42, -4.4, 3.6, 2.2);
      ctx.fillRect(r * 0.42, 2.2, 3.6, 2.2);

      for (const side of [-1, 1]) {
        drawPolygon(ctx, -r * 0.15, side * r * 0.55, 4.2, 3, side * 0.6);
        ctx.fillStyle = '#7c3aed';
        ctx.fill();
      }
    } else if (cardId === 'mortar') {
      // Tracked artillery piece with a steeply angled howitzer barrel
      const recoil = attackAnim > 0 ? attackAnim * 6 : 0;

      for (const side of [-1, 1]) {
        drawRoundedRect(ctx, -r * 1.02, side * (r * 0.86) - 4, r * 1.86, 8, 4);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const wx = -r * 0.82 + i * (r * 0.52);
          ctx.fillStyle = '#64748b';
          ctx.beginPath();
          ctx.arc(wx, side * (r * 0.86), 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      drawRoundedRect(ctx, -r * 0.96, -r * 0.62, r * 1.7, r * 1.24, 5);
      ctx.fillStyle = flash ? '#ffffff' : '#334155';
      ctx.fill();
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.save();
      // Combat code writes the direction to the current target into u.angle
      ctx.rotate(angle);
      ctx.translate(-recoil, 0);
      drawRoundedRect(ctx, 0, -4.8, r * 2.1, 9.6, 4);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(r * 1.86, -6.2, 7, 12.4);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(r * 1.9, -2.6, 3, 5.2);
      ctx.restore();

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, -r * 0.4);
      ctx.lineTo(-r * 1.05, -r * 1.02);
      ctx.stroke();
      const blip = 0.45 + Math.sin(t * 6) * 0.4;
      ctx.fillStyle = `rgba(251, 146, 60, ${blip})`;
      ctx.beginPath();
      ctx.arc(-r * 1.05, -r * 1.02, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (cardId === 'leviathan') {
      // Amphibious river beast: wide spiked carapace, four paddling legs, finned head
      const swim = Math.sin(walkPhase * 0.55) * 2.4;

      ctx.fillStyle = '#0f766e';
      ctx.beginPath();
      ctx.moveTo(-r * 0.75, -r * 0.32);
      ctx.quadraticCurveTo(-r * 1.9, -r * 0.95 + swim, -r * 2.45, -r * 0.1);
      ctx.quadraticCurveTo(-r * 1.9, r * 0.55 + swim, -r * 0.75, r * 0.36);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        drawPolygon(ctx, -r * (1.15 + i * 0.36), -r * 0.5 - i * 2 + swim, 4.4 - i, 3, -0.5);
        ctx.fillStyle = '#99f6e4';
        ctx.fill();
      }

      for (const [lx, ly, phase] of [
        [-r * 0.52, -r * 0.95, 0],
        [-r * 0.52, r * 0.95, Math.PI],
        [r * 0.42, -r * 0.92, Math.PI / 2],
        [r * 0.42, r * 0.92, -Math.PI / 2],
      ] as const) {
        const step = Math.sin(walkPhase + phase) * 3.6;
        ctx.strokeStyle = '#134e4a';
        ctx.lineWidth = 4.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx + step, ly + Math.sign(ly) * 6);
        ctx.stroke();
      }

      const lg = ctx.createLinearGradient(0, -r, 0, r);
      lg.addColorStop(0, flash ? '#ffffff' : '#5eead4');
      lg.addColorStop(0.5, '#0d9488');
      lg.addColorStop(1, '#134e4a');
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.14, r * 0.86, 0, 0, Math.PI * 2);
      ctx.fillStyle = lg;
      ctx.fill();
      ctx.strokeStyle = '#99f6e4';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = 'rgba(19, 78, 74, 0.85)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(-r * (0.3 - i * 0.3), 0, r * 0.34, r * (0.8 - i * 0.06), 0, -1.15, 1.15);
        ctx.stroke();
      }

      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(r * 0.1, side * r * 0.7);
        ctx.lineTo(-r * 0.55, side * r * 1.35);
        ctx.lineTo(-r * 0.3, side * r * 0.6);
        ctx.closePath();
        ctx.fillStyle = 'rgba(94, 234, 212, 0.55)';
        ctx.fill();
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.moveTo(r * 0.9, -r * 0.42);
      ctx.quadraticCurveTo(r * 1.5, 0, r * 0.9, r * 0.42);
      ctx.quadraticCurveTo(r * 0.65, 0, r * 0.9, -r * 0.42);
      ctx.fillStyle = '#115e59';
      ctx.fill();
      ctx.strokeStyle = '#99f6e4';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(r * 0.98, side * r * 0.2, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(r * 1.02, side * r * 0.2, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (cardId === 'imp') {
      // Volatile bomb-bug: round spiked body, one big optic, sparking fuse
      ctx.rotate(Math.sin(t * 9 + r) * 0.1);

      for (const side of [-1, 1]) {
        const step = Math.sin(walkPhase * 1.4 + (side > 0 ? Math.PI : 0)) * 3.2;
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.2, side * r * 0.55);
        ctx.lineTo(-r * 0.5 + step, side * r * 0.98);
        ctx.stroke();
      }

      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.3;
        drawPolygon(ctx, Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93, 3.2, 3, a);
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
      }

      const ig = ctx.createRadialGradient(-r * 0.2, -r * 0.25, 1, 0, 0, r * 1.05);
      ig.addColorStop(0, flash ? '#ffffff' : '#fde68a');
      ig.addColorStop(0.5, '#f59e0b');
      ig.addColorStop(1, '#7c2d12');
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = ig;
      ctx.fill();
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#fff7ed';
      ctx.beginPath();
      ctx.arc(r * 0.42, 0, r * 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath();
      ctx.arc(r * 0.52, 0, r * 0.16, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.3, -r * 0.9);
      ctx.quadraticCurveTo(-r * 0.6, -r * 1.5, -r * 0.15, -r * 1.8);
      ctx.stroke();
      const spark = 0.6 + Math.sin(t * 22) * 0.4;
      ctx.fillStyle = `rgba(254, 240, 138, ${spark})`;
      ctx.beginPath();
      ctx.arc(-r * 0.12, -r * 1.84, 2.4 * spark + 1.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (cardId === 'shards') {
      // Three hovering crystal splinters: ragged facets, no legs, a constant swarm twitch
      const twitch = Math.sin(t * 7.4 + walkPhase * 2.1) * 1.1;
      const thrust = attackAnim * 5.5;
      ctx.translate(thrust, twitch);

      const halo = ctx.createRadialGradient(0, 0, 0.5, 0, 0, r * 1.95);
      halo.addColorStop(0, 'rgba(224, 242, 254, 0.92)');
      halo.addColorStop(0.42, 'rgba(56, 189, 248, 0.42)');
      halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.95, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(t * 1.15 + walkPhase * 0.6);
      const facets: Array<[number, number]> = [
        [1.45, 0.06],
        [0.5, 0.86],
        [-0.18, 0.66],
        [-1.2, 0.3],
        [-0.66, -0.3],
        [-0.98, -0.98],
        [0.12, -0.66],
        [0.8, -0.44],
      ];
      ctx.beginPath();
      facets.forEach(([fx, fy], index) => {
        if (index === 0) ctx.moveTo(fx * r, fy * r);
        else ctx.lineTo(fx * r, fy * r);
      });
      ctx.closePath();
      const shardGrad = ctx.createLinearGradient(-r, -r, r, r);
      shardGrad.addColorStop(0, flash ? '#ffffff' : '#e0f2fe');
      shardGrad.addColorStop(0.45, flash ? '#ffffff' : '#38bdf8');
      shardGrad.addColorStop(1, '#0369a1');
      ctx.fillStyle = shardGrad;
      ctx.fill();
      ctx.strokeStyle = '#f0f9ff';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Bright inner facet catching the light
      ctx.beginPath();
      ctx.moveTo(r * 0.5, 0);
      ctx.lineTo(-r * 0.1, r * 0.4);
      ctx.lineTo(-r * 0.6, -r * 0.1);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.fill();
      ctx.restore();

      // Two micro-splinters orbiting the main facet
      for (const [index, spin] of [[0, 1], [1, -1]] as const) {
        const a = t * (2.4 + index * 0.8) + index * 2.1 + walkPhase;
        drawPolygon(ctx, Math.cos(a) * r * 1.2, Math.sin(a) * r * 0.95, r * 0.3, 3, a * spin);
        ctx.fillStyle = index === 0 ? '#7dd3fc' : '#e0f2fe';
        ctx.fill();
      }
    } else if (cardId === 'wasps') {
      // Insectoid drone: lime thorax, violet abdomen, translucent wings and a needle stinger
      const thrust = attackAnim * 4;
      ctx.translate(thrust, 0);
      const flap = Math.sin(t * 42 + r) * 0.55;

      for (const side of [-1, 1]) {
        for (const index of [0, 1]) {
          ctx.save();
          ctx.translate(-r * 0.2 + index * r * 0.55, side * r * 0.3);
          ctx.rotate(side * (0.55 + flap + index * 0.14));
          const wingGrad = ctx.createLinearGradient(0, 0, -r * 1.7, 0);
          wingGrad.addColorStop(0, 'rgba(236, 252, 203, 0.62)');
          wingGrad.addColorStop(1, 'rgba(167, 139, 250, 0.1)');
          ctx.fillStyle = wingGrad;
          ctx.beginPath();
          ctx.ellipse(-r * 0.85, 0, r * 1.05, r * 0.32, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.lineWidth = 0.8;
          ctx.stroke();
          ctx.restore();
        }
      }

      const abdomen = ctx.createLinearGradient(-r, 0, r * 0.4, 0);
      abdomen.addColorStop(0, '#4c1d95');
      abdomen.addColorStop(0.62, '#7c3aed');
      abdomen.addColorStop(1, '#a3e635');
      ctx.beginPath();
      ctx.ellipse(-r * 0.38, 0, r * 0.85, r * 0.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = abdomen;
      ctx.fill();
      ctx.strokeStyle = '#ecfccb';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(236, 252, 203, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, -r * 0.4);
      ctx.lineTo(-r * 0.6, r * 0.4);
      ctx.moveTo(-r * 0.08, -r * 0.48);
      ctx.lineTo(-r * 0.08, r * 0.48);
      ctx.stroke();

      drawPolygon(ctx, r * 0.32, 0, r * 0.5, 6, 0);
      ctx.fillStyle = flash ? '#ffffff' : '#a3e635';
      ctx.fill();
      ctx.strokeStyle = '#f5f3ff';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(r * 0.92, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = '#ede9fe';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(r * 0.99, 0, r * 0.13, 0, Math.PI * 2);
      ctx.fillStyle = '#4c1d95';
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 1.12, 0);
      ctx.lineTo(r * 2.05, 0);
      ctx.stroke();
      ctx.fillStyle = '#f5f3ff';
      ctx.beginPath();
      ctx.moveTo(r * 2.35, 0);
      ctx.lineTo(r * 1.92, -r * 0.18);
      ctx.lineTo(r * 1.92, r * 0.18);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(76, 29, 149, 0.85)';
      ctx.lineWidth = 1;
      for (const side of [-1, 1]) {
        for (const k of [-0.3, 0.1, 0.46]) {
          ctx.beginPath();
          ctx.moveTo(k * r, side * r * 0.4);
          ctx.lineTo(k * r - r * 0.22, side * r * 0.94);
          ctx.stroke();
        }
      }
    } else if (cardId === 'raider') {
      // Cyber-boar with a rocket wheel, a shock-lance rider and orange jet wash
      const lunge = attackAnim * 4;
      ctx.translate(lunge, 0);

      const plume = 10 + Math.sin(t * 26) * 3;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const plumeGrad = ctx.createLinearGradient(-r * 0.9, 0, -r * 0.9 - plume * 2.2, 0);
      plumeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
      plumeGrad.addColorStop(0.35, 'rgba(251, 146, 60, 0.75)');
      plumeGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = plumeGrad;
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, -r * 0.4);
      ctx.lineTo(-r * 0.9 - plume * 2.2, 0);
      ctx.lineTo(-r * 0.9, r * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(-r * 0.72, 0);
      ctx.rotate(t * 12 + walkPhase * 3);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, 0);
      ctx.lineTo(r * 0.55, 0);
      ctx.moveTo(0, -r * 0.55);
      ctx.lineTo(0, r * 0.55);
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const hullGrad = ctx.createLinearGradient(-r, -r * 0.6, r, r * 0.6);
      hullGrad.addColorStop(0, flash ? '#ffffff' : '#334155');
      hullGrad.addColorStop(0.55, flash ? '#ffffff' : '#475569');
      hullGrad.addColorStop(1, '#0f172a');
      ctx.beginPath();
      ctx.moveTo(r * 1.12, 0);
      ctx.lineTo(r * 0.6, -r * 0.46);
      ctx.lineTo(-r * 0.2, -r * 0.6);
      ctx.lineTo(-r * 0.56, -r * 0.34);
      ctx.lineTo(-r * 0.62, r * 0.34);
      ctx.lineTo(-r * 0.2, r * 0.6);
      ctx.lineTo(r * 0.6, r * 0.46);
      ctx.closePath();
      ctx.fillStyle = hullGrad;
      ctx.fill();
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-r * 0.42, -r * 0.55, r * 0.26, r * 1.1);
      ctx.fillStyle = 'rgba(251, 146, 60, 0.85)';
      ctx.fillRect(r * 0.1, -r * 0.5, r * 0.15, r);

      ctx.beginPath();
      ctx.moveTo(r * 1.12, 0);
      ctx.lineTo(r * 0.76, -r * 0.2);
      ctx.lineTo(r * 0.76, r * 0.2);
      ctx.closePath();
      ctx.fillStyle = '#1e293b';
      ctx.fill();

      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(r * 0.82, side * r * 0.16);
        ctx.lineTo(r * 1.28, side * r * 0.42);
        ctx.lineTo(r * 0.9, side * r * 0.3);
        ctx.closePath();
        ctx.fillStyle = '#f8fafc';
        ctx.fill();
      }

      ctx.save();
      ctx.translate(-r * 0.08, 0);
      drawPolygon(ctx, 0, 0, r * 0.34, 6, Math.PI / 6);
      ctx.fillStyle = flash ? '#ffffff' : '#7f1d1d';
      ctx.fill();
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-r * 0.12, -r * 0.14, r * 0.24, r * 0.1);
      ctx.restore();

      const lanceThrust = attackAnim * 7;
      ctx.save();
      ctx.translate(lanceThrust, 0);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.12);
      ctx.lineTo(r * 1.6, -r * 0.12);
      ctx.stroke();
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.12);
      ctx.lineTo(r * 1.55, -r * 0.12);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(r * 1.95, -r * 0.12);
      ctx.lineTo(r * 1.52, -r * 0.34);
      ctx.lineTo(r * 1.52, r * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(r * 1.68, -r * 0.12, r * 0.2 + Math.sin(t * 20) * 1.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (cardId === 'duelist') {
      // Heavy samurai exoskeleton: white plate, blue inlays, plasma zweihander
      const lunge = Math.sin(attackAnim * Math.PI) * 5;
      ctx.translate(lunge, 0);

      const aura = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 1.85);
      aura.addColorStop(0, 'rgba(224, 242, 254, 0.3)');
      aura.addColorStop(0.7, 'rgba(56, 189, 248, 0.13)');
      aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.85, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      const swing = attackAnim > 0 ? -1.5 + (1 - attackAnim) * 3 : -0.55 + Math.sin(walkPhase) * 0.1;
      ctx.rotate(swing);
      // Broad plasma zweihander: wide blade, gold guard and a soft cyan halo
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 0.55, 0);
      ctx.lineTo(r * 2.1, 0);
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(r * 0.1, r * 0.12, r * 0.5, 4.6);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(r * 0.5, -r * 0.26, 4, r * 0.6);
      const bladeGrad = ctx.createLinearGradient(0, 0, r * 2.1, 0);
      bladeGrad.addColorStop(0, '#e2e8f0');
      bladeGrad.addColorStop(0.5, '#bae6fd');
      bladeGrad.addColorStop(1, '#ffffff');
      ctx.beginPath();
      ctx.moveTo(r * 0.48, 3.2);
      ctx.lineTo(r * 1.85, 1.3);
      ctx.lineTo(r * 2.2, 0);
      ctx.lineTo(r * 1.85, -1.3);
      ctx.lineTo(r * 0.48, -3.2);
      ctx.closePath();
      ctx.fillStyle = flash ? '#ffffff' : bladeGrad;
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(r * 0.62, 0);
      ctx.lineTo(r * 2.05, 0);
      ctx.stroke();
      ctx.restore();

      for (const side of [-1, 1]) {
        drawPolygon(ctx, -r * 0.05, side * r * 0.74, r * 0.52, 5, side * 0.4);
        ctx.fillStyle = flash ? '#ffffff' : '#e2e8f0';
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-r * 0.28, side * r * 0.74 - 1.6, r * 0.34, 2.6);
      }

      const armorGrad = ctx.createLinearGradient(-r, -r, r, r);
      armorGrad.addColorStop(0, flash ? '#ffffff' : '#f8fafc');
      armorGrad.addColorStop(0.55, flash ? '#ffffff' : '#cbd5e1');
      armorGrad.addColorStop(1, '#475569');
      drawPolygon(ctx, 0, 0, r * 0.86, 6, 0.26);
      ctx.fillStyle = armorGrad;
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      drawPolygon(ctx, r * 0.16, 0, r * 0.36, 4, 0);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();

      drawPolygon(ctx, r * 0.6, 0, r * 0.34, 5, Math.PI / 2);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(r * 0.48, -r * 0.16, r * 0.42, 2.6);

      for (const side of [-1, 1]) {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-r * 0.62, side * r * 0.36 - 2, r * 0.36, 4);
      }
    } else if (cardId === 'pyromancer') {
      // Cyber-mage in a robe: plasma wand, orbiting embers, fuchsia wake
      const swing = attackAnim * 3;
      ctx.translate(swing, 0);

      const halo = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 1.9);
      halo.addColorStop(0, 'rgba(253, 186, 116, 0.46)');
      halo.addColorStop(0.55, 'rgba(232, 121, 249, 0.2)');
      halo.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 3; i++) {
        const a = t * 2.2 + (Math.PI * 2 * i) / 3;
        drawPolygon(ctx, Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.05, r * 0.22, 4, a);
        ctx.fillStyle = i % 2 === 0 ? '#fdba74' : '#e879f9';
        ctx.fill();
      }

      // Cloak: rounded front, single rear notch (reads as a robed figure from above)
      const robe = ctx.createLinearGradient(-r, -r, r, r);
      robe.addColorStop(0, '#a855f7');
      robe.addColorStop(0.5, '#5b21b6');
      robe.addColorStop(1, '#1e1b4b');
      ctx.beginPath();
      ctx.moveTo(r * 0.45, 0);
      ctx.quadraticCurveTo(r * 0.3, -r * 0.55, -r * 0.2, -r * 0.52);
      ctx.quadraticCurveTo(-r * 0.62, -r * 0.48, -r * 0.95, -r * 0.22);
      ctx.lineTo(-r * 0.68, 0);
      ctx.lineTo(-r * 0.95, r * 0.22);
      ctx.quadraticCurveTo(-r * 0.62, r * 0.48, -r * 0.2, r * 0.52);
      ctx.quadraticCurveTo(r * 0.3, r * 0.55, r * 0.45, 0);
      ctx.closePath();
      ctx.fillStyle = robe;
      ctx.fill();
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Sleeves
      for (const side of [-1, 1]) {
        drawPolygon(ctx, r * 0.02, side * r * 0.48, r * 0.22, 5, side * 0.5);
        ctx.fillStyle = '#7c3aed';
        ctx.fill();
        ctx.strokeStyle = '#e9d5ff';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }

      // Chest core
      drawPolygon(ctx, -r * 0.02, 0, r * 0.2, 4, 0);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      drawPolygon(ctx, -r * 0.02, 0, r * 0.09, 4, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      // Hood with dark face and ember eyes
      drawPolygon(ctx, r * 0.44, 0, r * 0.4, 6, Math.PI / 6);
      ctx.fillStyle = flash ? '#ffffff' : '#8b5cf6';
      ctx.fill();
      ctx.strokeStyle = '#f5f3ff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      drawPolygon(ctx, r * 0.5, 0, r * 0.28, 6, Math.PI / 6);
      ctx.fillStyle = '#1e1b4b';
      ctx.fill();
      ctx.fillStyle = '#fdba74';
      ctx.beginPath();
      ctx.arc(r * 0.56, -r * 0.08, r * 0.075, 0, Math.PI * 2);
      ctx.arc(r * 0.56, r * 0.08, r * 0.075, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(-0.55 + attackAnim * 0.6);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.1, r * 0.32);
      ctx.lineTo(r * 1.22, r * 0.06);
      ctx.stroke();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-r * 0.06, r * 0.28);
      ctx.lineTo(r * 1.18, r * 0.07);
      ctx.stroke();
      const tip = ctx.createRadialGradient(r * 1.32, 0, 0.5, r * 1.32, 0, r * 0.42);
      tip.addColorStop(0, 'rgba(255, 255, 255, 1)');
      tip.addColorStop(0.42, 'rgba(253, 224, 71, 0.95)');
      tip.addColorStop(0.76, 'rgba(249, 115, 22, 0.65)');
      tip.addColorStop(1, 'rgba(232, 121, 249, 0)');
      ctx.fillStyle = tip;
      ctx.beginPath();
      ctx.arc(r * 1.32, 0, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r * 1.32, 0, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(232, 121, 249, 0.9)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(r * 1.32, 0, r * 0.26 + Math.sin(t * 9) * 0.9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (cardId === 'colossus') {
      // Six-legged siege walker: hazard plating, rail cannon, exhaust smoke
      const recoil = attackAnim * 4;
      ctx.translate(-recoil * 0.35, 0);

      for (let i = 0; i < 3; i++) {
        const k = (t * 0.85 + i * 0.33) % 1;
        ctx.fillStyle = 'rgba(148, 163, 184, ' + (0.26 * (1 - k)).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(-r * 0.92 - k * r * 0.85, r * 0.3 + k * 7, 3 + k * 5.5, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const px = (i - 1) * r * 0.55;
          const lift = Math.sin(walkPhase + i * 1.25 + (side > 0 ? Math.PI : 0)) * 2.4;
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 3.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px, side * r * 0.4);
          ctx.lineTo(px + r * 0.18, side * r * 0.92);
          ctx.lineTo(px - r * 0.08, side * (r * 1.12) + lift);
          ctx.stroke();
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(px - r * 0.08, side * (r * 1.12) + lift, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const hull = ctx.createLinearGradient(-r, -r, r, r);
      hull.addColorStop(0, flash ? '#ffffff' : '#94a3b8');
      hull.addColorStop(0.5, flash ? '#ffffff' : '#475569');
      hull.addColorStop(1, '#1e293b');
      ctx.beginPath();
      ctx.moveTo(r * 1.0, 0);
      ctx.lineTo(r * 0.55, -r * 0.62);
      ctx.lineTo(-r * 0.55, -r * 0.66);
      ctx.lineTo(-r * 0.98, -r * 0.26);
      ctx.lineTo(-r * 0.98, r * 0.26);
      ctx.lineTo(-r * 0.55, r * 0.66);
      ctx.lineTo(r * 0.55, r * 0.62);
      ctx.closePath();
      ctx.fillStyle = hull;
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Hazard bars on the rear plate
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#0f172a';
        ctx.fillRect(-r * 0.86 + i * r * 0.17, -r * 0.3, r * 0.11, r * 0.6);
      }

      // Rail cannon: housing, twin glowing rails, muzzle brake
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(r * 0.4, -r * 0.22, r * 1.28, r * 0.44);
      ctx.fillStyle = '#334155';
      ctx.fillRect(r * 0.4, -r * 0.3, r * 1.1, r * 0.11);
      ctx.fillRect(r * 0.4, r * 0.19, r * 1.1, r * 0.11);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(r * 0.45, -r * 0.1, r * 1.16, r * 0.1);
      ctx.fillRect(r * 0.45, r * 0.0, r * 1.16, r * 0.1);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(r * 1.62, -r * 0.18, r * 0.2, r * 0.36);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(r * 1.5, -r * 0.2, r * 0.08, r * 0.4);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(r * 1.58, -r * 0.26, r * 0.06, r * 0.1);
      ctx.fillRect(r * 1.58, r * 0.16, r * 0.06, r * 0.1);

      // Cockpit optic
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(r * 0.52, 0, r * 0.17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r * 0.55, 0, r * 0.07, 0, Math.PI * 2);
      ctx.fill();

      // Reactor eye + antenna
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(-r * 0.35, 0, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.45);
      ctx.lineTo(-r * 0.75, -r * 0.85);
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(-r * 0.78, -r * 0.9, 2.2 + Math.sin(t * 8) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawGlitchStatic(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number): void {
    let stunnedUnits = 0;
    for (const u of engine.units) {
      if (u.hp <= 0 || u.stunTimer <= 0) continue;
      stunnedUnits += 1;
      const alt = getUnitAltitude(u.cardId);
      const cy = u.y - alt - (u.isBuilding ? 14 : 10);
      const r = u.radius + 3;
      const gx = u.x + Math.sin(t * 70 + u.id) * 1.5;

      // Cracked, jittering contour instead of a clean ring
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.9)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 4]);
      ctx.lineDashOffset = -t * 60;
      ctx.beginPath();
      ctx.arc(gx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      for (let i = 0; i < 7; i++) {
        const a = u.id * 1.7 + i * 2.1;
        const rad = r * (0.45 + ((Math.sin(a * 2.3) + 1) / 2) * 1.05);
        const flick = Math.abs(Math.sin(t * 14 + i * 1.9));
        if (flick < 0.32) continue;
        ctx.fillStyle =
          i % 3 === 0 ? 'rgba(34, 211, 238, 0.92)' : i % 3 === 1 ? 'rgba(232, 121, 249, 0.85)' : 'rgba(255, 255, 255, 0.8)';
        const px = gx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad * 0.9;
        const s = 2 + ((i * 3) % 4);
        ctx.fillRect(px, py, s, s);
      }

      const sy = cy - r + ((t * 120 + u.id * 19) % (r * 2));
      ctx.fillStyle = 'rgba(34, 211, 238, 0.4)';
      ctx.fillRect(gx - r, sy, r * 2, 2);
    }

    for (const tw of engine.towers) {
      if (tw.destroyed || tw.stunTimer <= 0) continue;
      const cy = tw.y - 8;
      const r = tw.radius + 4;

      // Panels lose their glow under the static wash
      ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
      ctx.beginPath();
      ctx.arc(tw.x, cy, r, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 4; i++) {
        const yy = cy - r + ((t * 60 + i * 17 + tw.spinPhase * 8) % (r * 2));
        ctx.fillStyle = i % 2 === 0 ? 'rgba(34, 211, 238, 0.35)' : 'rgba(232, 121, 249, 0.3)';
        ctx.fillRect(tw.x - r, yy, r * 2, 2.5);
      }

      for (let i = 0; i < 9; i++) {
        const a = tw.spinPhase * 3 + i * 1.9;
        const rad = r * (0.35 + ((Math.sin(a * 2.1) + 1) / 2) * 0.9);
        if (Math.abs(Math.sin(t * 10 + i)) < 0.3) continue;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(192, 132, 252, 0.85)' : 'rgba(34, 211, 238, 0.75)';
        ctx.fillRect(tw.x + Math.cos(a) * rad, cy + Math.sin(a) * rad * 0.85, 3, 3);
      }

      // Blinking "offline" cross above the tower
      if (Math.sin(t * 18) > -0.2) {
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
        ctx.lineWidth = 2;
        const bx = tw.x;
        const by = cy - r - 12;
        ctx.beginPath();
        ctx.moveTo(bx - 4, by - 4);
        ctx.lineTo(bx + 4, by + 4);
        ctx.moveTo(bx + 4, by - 4);
        ctx.lineTo(bx - 4, by + 4);
        ctx.stroke();
      }
    }

    if (stunnedUnits > 0) {
      // Subtle chromatic split over the whole battlefield while something is glitched
      ctx.globalAlpha = 0.05 + Math.abs(Math.sin(t * 9)) * 0.04;
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);
      ctx.globalAlpha = 1;
    }
  }

  private drawSlashes(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of engine.slashes) {
      const k = s.life / s.maxLife;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle + (s.fullCircle ? k * Math.PI * 2.4 : 0));
      ctx.globalAlpha = (1 - k) * 0.94;
      ctx.lineCap = 'round';

      if (s.fullCircle) {
        // Sweeping double-ribbon 360° whirlwind spin crescent
        for (const offset of [0, Math.PI]) {
          ctx.strokeStyle = s.color;
          ctx.lineWidth = 11 * (1 - k * 0.62);
          ctx.beginPath();
          ctx.arc(0, 0, s.radius * (0.76 + k * 0.28), offset, offset + Math.PI * 0.86);
          ctx.stroke();

          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 4.2 * (1 - k * 0.68);
          ctx.beginPath();
          ctx.arc(0, 0, s.radius * (0.8 + k * 0.28), offset + 0.1, offset + Math.PI * 0.72);
          ctx.stroke();
        }
      } else {
        const spread = s.heavy ? 1.32 : 1.08;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = (s.heavy ? 11 : 6.5) * (1 - k * 0.65);
        ctx.beginPath();
        ctx.arc(-6, 0, s.radius * (0.72 + k * 0.35), -spread, spread);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = (s.heavy ? 4.4 : 2.6) * (1 - k * 0.7);
        ctx.beginPath();
        ctx.arc(-4, 0, s.radius * (0.74 + k * 0.35), -spread * 0.75, spread * 0.75);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  private drawSniperLasers(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const u of engine.units) {
      if (u.cardId !== 'sniper' || !u.hasAimLock || u.hp <= 0 || u.freezeTimer > 0) continue;
      if (u.chargeRatio < 0.16) continue;
      const mx = u.x + Math.cos(u.angle) * 26;
      const my = u.y - 5 + Math.sin(u.angle) * 20;
      const alpha = 0.18 + u.chargeRatio * 0.72;
      const isHot = u.chargeRatio > 0.78;
      ctx.strokeStyle = isHot ? '#ffffff' : u.team === 'blue' ? '#d8b4fe' : '#fda4af';
      ctx.globalAlpha = alpha;
      ctx.lineWidth = isHot ? 2.2 : 1.1;
      ctx.setLineDash(isHot ? [] : [8, 6]);
      ctx.lineDashOffset = -t * 70;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(u.aimX, u.aimY);
      ctx.stroke();

      // Converging target lock reticle on locked victim
      ctx.setLineDash([]);
      const lockR = 14 - u.chargeRatio * 8;
      ctx.beginPath();
      ctx.arc(u.aimX, u.aimY, lockR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBeam(ctx: CanvasRenderingContext2D, b: BeamEffect): void {
    const k = b.life / b.maxLife;
    const alpha = 1 - k;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (b.kind === 'rail') {
      const dx = b.x2 - b.x1;
      const dy = b.y2 - b.y1;
      const len = Math.hypot(dx, dy) || 1;
      const ang = Math.atan2(dy, dx);

      // Wide ambient hyper-beam bloom
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width * 2.9 * (1 - k * 0.55);
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      // Brilliant molten plasma core
      ctx.strokeStyle = b.coreColor;
      ctx.lineWidth = b.width * 1.05 * (1 - k * 0.75);
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      // Expanding perpendicular Mach shockwave rings along the shot axis
      const ringCount = Math.min(5, Math.max(2, Math.floor(len / 46)));
      ctx.strokeStyle = '#f5d0fe';
      ctx.lineWidth = 2 * (1 - k * 0.6);
      for (let i = 1; i <= ringCount; i++) {
        const f = i / (ringCount + 1);
        const rx = b.x1 + dx * f;
        const ry = b.y1 + dy * f;
        const rad = 6 + k * 18;
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.ellipse(0, 0, rad * 0.32, rad, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    const pts: Array<{ x: number; y: number }> = [{ x: b.x1, y: b.y1 }];
    if (b.jagged) {
      const segs = 4;
      const dx = b.x2 - b.x1;
      const dy = b.y2 - b.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      for (let i = 1; i < segs; i++) {
        const f = i / segs;
        const off = (Math.random() - 0.5) * 14;
        pts.push({ x: b.x1 + dx * f + nx * off, y: b.y1 + dy * f + ny * off });
      }
    }
    pts.push({ x: b.x2, y: b.y2 });

    const strokePath = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    };

    ctx.strokeStyle = b.color;
    ctx.lineWidth = b.width * 2.2;
    strokePath();

    ctx.strokeStyle = b.coreColor;
    ctx.lineWidth = b.width * 0.9;
    strokePath();
    ctx.restore();
  }

  private drawMuzzleFlash(ctx: CanvasRenderingContext2D, f: MuzzleFlash): void {
    const k = f.life / f.maxLife;
    const sz = f.size * (1 - k * 0.55);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1 - k;
    ctx.translate(f.x, f.y);
    ctx.rotate(f.angle);

    const g = ctx.createRadialGradient(0, 0, 0.5, 0, 0, sz * 1.4);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.45, f.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, sz * 1.4, 0, Math.PI * 2);
    ctx.fill();

    // 4-point starburst flash glint
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(sz * 1.5, 0);
    ctx.lineTo(sz * 0.2, sz * 0.22);
    ctx.lineTo(0, sz * 0.95);
    ctx.lineTo(-sz * 0.2, sz * 0.22);
    ctx.lineTo(-sz * 0.75, 0);
    ctx.lineTo(-sz * 0.2, -sz * 0.22);
    ctx.lineTo(0, -sz * 0.95);
    ctx.lineTo(sz * 0.2, -sz * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawTimedBomb(ctx: CanvasRenderingContext2D, bomb: TimedBomb, t: number): void {
    const progress = Math.max(0, Math.min(1, 1 - bomb.timer / Math.max(0.01, bomb.duration)));
    const pulse = 0.5 + Math.sin(t * (10 + progress * 26)) * 0.5;
    ctx.save();
    ctx.translate(bomb.x, bomb.y);
    // Danger radius
    ctx.strokeStyle = `rgba(248, 113, 113, ${0.18 + pulse * 0.22})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, bomb.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Shadow + body
    ctx.fillStyle = 'rgba(2, 6, 18, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(-4, -6, 2, 0, 0, 16);
    body.addColorStop(0, '#fca5a5');
    body.addColorStop(0.45, '#dc2626');
    body.addColorStop(1, '#450a0a');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Fuse and spark
    ctx.strokeStyle = '#d6d3d1';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(1, -12);
    ctx.quadraticCurveTo(7, -20, 4, -25);
    ctx.stroke();
    ctx.fillStyle = pulse > 0.5 ? '#fde047' : '#fb923c';
    ctx.beginPath();
    ctx.arc(4, -25, 3.4 + pulse * 2.2, 0, Math.PI * 2);
    ctx.fill();
    // Countdown arc
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - progress));
    ctx.stroke();
    // Blink ring right before the blast
    if (bomb.timer < 0.45) {
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.35 + pulse * 0.5})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 16 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, p: Projectile, t: number): void {
    // Orb and flak fly as live rigs on the SVG layer, with their real cast animations.
    if (this.liveUnitRigs && (p.kind === 'orb' || p.kind === 'flak' || p.kind === 'log')) return;
    if (p.kind === 'crater') {
      const rr = p.splashRadius || 60;
      const remain = Math.max(0, 1 - p.progress);
      // Ground-only target marker under the falling bomb.
      ctx.save();
      ctx.translate(p.targetX, p.targetY);
      ctx.fillStyle = 'rgba(249, 115, 22, 0.07)';
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, rr * remain), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Smoke trail puffs.
      for (let ti = 0; ti < p.trail.length; ti++) {
        const point = p.trail[ti];
        const k = ti / Math.max(1, p.trail.length);
        ctx.fillStyle = 'rgba(100, 116, 139, ' + (0.1 + 0.3 * k).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(point.x, point.y, 3 + 4 * k, 0, Math.PI * 2);
        ctx.fill();
      }

      // Falling shadow.
      const groundX = p.startX + (p.targetX - p.startX) * p.progress;
      const groundY = p.startY + (p.targetY - p.startY) * p.progress;
      ctx.save();
      ctx.translate(groundX, groundY);
      ctx.fillStyle = 'rgba(3, 5, 8, 0.4)';
      ctx.beginPath();
      ctx.arc(0, 0, 9 * (1 - Math.sin(p.progress * Math.PI) * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Cluster bomb body.
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.scale(1.7, 1.7);
      ctx.fillStyle = '#f97316';
      ctx.strokeStyle = '#080a0f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-10, -6); ctx.lineTo(-4, -3); ctx.lineTo(-4, 3); ctx.lineTo(-10, 6); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#283242';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-6, -5); ctx.lineTo(5, -6); ctx.lineTo(11, 0); ctx.lineTo(5, 6); ctx.lineTo(-6, 5); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -5); ctx.lineTo(0, 5);
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(6, 0, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    if (p.kind === 'desant') {
      const rr = 30;
      const remain = Math.max(0, 1 - p.progress);
      // holographic drop zone under the target
      ctx.save();
      ctx.translate(p.targetX, p.targetY);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.06)';
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([8, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1, rr * remain), 0, Math.PI * 2);
      ctx.stroke();
      for (const [dx, dy] of [[0, -20], [-18, 12], [18, 12]]) {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(dx, dy, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // soft contrail
      if (p.trail.length > 1) {
        for (let ti = 1; ti < p.trail.length; ti++) {
          const a = ti / p.trail.length;
          ctx.strokeStyle = 'rgba(56, 189, 248, ' + (0.16 * a).toFixed(2) + ')';
          ctx.lineWidth = 2.4 * a;
          ctx.beginPath();
          ctx.moveTo(p.trail[ti - 1].x, p.trail[ti - 1].y);
          ctx.lineTo(p.trail[ti].x, p.trail[ti].y);
          ctx.stroke();
        }
      }

      // ground shadow
      const groundX = p.startX + (p.targetX - p.startX) * p.progress;
      const groundY = p.startY + (p.targetY - p.startY) * p.progress;
      ctx.save();
      ctx.translate(groundX, groundY);
      ctx.rotate(p.angle);
      ctx.fillStyle = 'rgba(3, 5, 8, 0.4)';
      ctx.beginPath();
      ctx.moveTo(-12, -6); ctx.lineTo(12, -6); ctx.lineTo(16, 0); ctx.lineTo(12, 6); ctx.lineTo(-12, 6); ctx.lineTo(-16, 0); ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.scale(1.3, 1.3);
      const brake = Math.max(0, Math.min(1, (p.progress - 0.55) / 0.25));
      // main thruster
      if (brake < 1) {
        ctx.globalAlpha = 1 - brake;
        ctx.fillStyle = '#0284c7';
        ctx.beginPath(); ctx.moveTo(-14, -3.5); ctx.lineTo(-34, 0); ctx.lineTo(-14, 3.5); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath(); ctx.moveTo(-14, -1.8); ctx.lineTo(-23, 0); ctx.lineTo(-14, 1.8); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      }
      // retro braking jets
      if (brake > 0.05) {
        ctx.globalAlpha = brake;
        ctx.fillStyle = '#f97316';
        ctx.beginPath(); ctx.moveTo(10, -7); ctx.lineTo(21, -12); ctx.lineTo(13, -3.5); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(10, 7); ctx.lineTo(21, 12); ctx.lineTo(13, 3.5); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath(); ctx.moveTo(14, -1.8); ctx.lineTo(24, 0); ctx.lineTo(14, 1.8); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      }
      // hull
      ctx.fillStyle = '#222b3a';
      ctx.strokeStyle = '#080a0f';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-14, -8); ctx.lineTo(6, -11); ctx.lineTo(16, -4); ctx.lineTo(16, 4);
      ctx.lineTo(6, 11); ctx.lineTo(-14, 8); ctx.lineTo(-18, 0); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-14, -8); ctx.lineTo(2, 0); ctx.lineTo(-14, 8);
      ctx.moveTo(16, 0); ctx.lineTo(2, 0);
      ctx.stroke();
      ctx.fillStyle = '#f97316';
      ctx.beginPath(); ctx.moveTo(-6, -9); ctx.lineTo(4, -9); ctx.lineTo(6, -6); ctx.lineTo(-4, -6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-6, 9); ctx.lineTo(4, 9); ctx.lineTo(6, 6); ctx.lineTo(-4, 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.moveTo(-3, -3); ctx.lineTo(5, 0); ctx.lineTo(-3, 3); ctx.closePath(); ctx.fill();
      ctx.restore();
      return;
    }
    if (p.kind === 'rocket') {
      const rr = p.splashRadius || 110;
      const remain = Math.max(0, 1 - p.progress);
      ctx.save();
      ctx.translate(p.targetX, p.targetY);
      ctx.fillStyle = 'rgba(249, 115, 22, 0.06)';
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([14, 6, 3, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(3, rr * remain), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.scale(1.2, 1.2);
      const flick = 0.9 + Math.sin(t * 40 + p.id) * 0.15;
      // exhaust plume
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(-26, -4.5);
      ctx.lineTo(-78 * flick, 0);
      ctx.lineTo(-26, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-26, -2.5);
      ctx.lineTo(-54 * flick, 0);
      ctx.lineTo(-26, 2.5);
      ctx.closePath();
      ctx.fill();
      // rear fins
      ctx.lineWidth = 2.6 / 2;
      ctx.fillStyle = '#1e2634';
      ctx.strokeStyle = '#080a0f';
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(-16, 5 * dir);
        ctx.lineTo(-32, 17 * dir);
        ctx.lineTo(-22, 17 * dir);
        ctx.lineTo(-8, 5 * dir);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // front wings
      ctx.fillStyle = '#293345';
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(8, 4 * dir);
        ctx.lineTo(-6, 21 * dir);
        ctx.lineTo(2, 21 * dir);
        ctx.lineTo(15, 4 * dir);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#fb923c';
        ctx.beginPath();
        ctx.moveTo(-4, 20 * dir);
        ctx.lineTo(11, 5 * dir);
        ctx.stroke();
        ctx.strokeStyle = '#080a0f';
      }
      // hull
      ctx.fillStyle = '#222b3a';
      ctx.beginPath();
      ctx.moveTo(-26, -5);
      ctx.lineTo(-14, -7);
      ctx.lineTo(12, -5);
      ctx.lineTo(34, 0);
      ctx.lineTo(12, 5);
      ctx.lineTo(-14, 7);
      ctx.lineTo(-26, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2f3b4f';
      ctx.beginPath();
      ctx.moveTo(-18, -3.5);
      ctx.lineTo(8, -3.5);
      ctx.lineTo(22, 0);
      ctx.lineTo(8, 3.5);
      ctx.lineTo(-18, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(16, -3.2);
      ctx.lineTo(34, 0);
      ctx.lineTo(16, 3.2);
      ctx.lineTo(19, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(8, 0);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (p.kind === 'log') {
      ctx.save();
      ctx.translate(p.x, p.y + 6);
      ctx.fillStyle = 'rgba(2, 6, 18, 0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 30, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(p.angle + Math.PI / 2);
      const wood = ctx.createLinearGradient(0, -9, 0, 9);
      wood.addColorStop(0, '#92400e');
      wood.addColorStop(0.45, '#d97706');
      wood.addColorStop(1, '#78350f');
      drawRoundedRect(ctx, -27, -9, 54, 18, 8);
      ctx.fillStyle = wood;
      ctx.fill();
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(69, 26, 3, 0.55)';
      ctx.lineWidth = 1;
      for (const lx of [-18, -8, 2, 12, 22]) {
        ctx.beginPath();
        ctx.moveTo(lx, -7);
        ctx.lineTo(lx, 7);
        ctx.stroke();
      }
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(-27, 0, 7, Math.PI / 2, (Math.PI * 3) / 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(27, 0, 7, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.arc(-27, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(27, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    const pal = TEAM_PALETTE[p.team];

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (QUALITY_PRESETS[this.quality].trails && p.trail.length > 1) {
      for (let i = 1; i < p.trail.length; i++) {
        const f = i / p.trail.length;
        ctx.strokeStyle =
          p.kind === 'orb'
            ? '#fb923c'
            : p.kind === 'bomb'
              ? '#fbbf24'
              : p.kind === 'shell'
                ? '#fdba74'
                : p.kind === 'flak'
                  ? '#fb923c'
                  : p.kind === 'fire'
                    ? '#fb923c'
                    : p.kind === 'frost'
                      ? '#7dd3fc'
                      : pal.bright;
        ctx.globalAlpha = f * (p.kind === 'orb' ? 0.68 : 0.48);
        ctx.lineWidth =
          f *
          (p.kind === 'orb'
            ? 20
            : p.kind === 'bomb'
              ? 12
              : p.kind === 'shell'
                ? 7.5
                : p.kind === 'flak'
                  ? 9
                  : p.kind === 'fire'
                    ? 5.5
                    : p.kind === 'citadel'
                      ? 7
                      : 4.2);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
        ctx.lineTo(p.trail[i].x, p.trail[i].y);
        ctx.stroke();
      }
    }

    ctx.globalAlpha = 1;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    if (p.kind === 'orb' || p.kind === 'bomb') {
      const r = p.kind === 'orb' ? 30 : 20;
      const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
      aura.addColorStop(0, 'rgba(255, 255, 255, 1)');
      aura.addColorStop(0.36, 'rgba(253, 224, 71, 0.95)');
      aura.addColorStop(0.7, p.kind === 'orb' ? 'rgba(249, 115, 22, 0.66)' : pal.glow);
      aura.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, p.kind === 'orb' ? 10 : 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'flak') {
      // Cluster of three microbombs tumbling toward the airburst point
      const cluster: Array<[number, number, number]> = [
        [0, 0, 7],
        [-5, -4.4, 4.2],
        [4.4, 4.8, 3.6],
      ];
      for (const [ox, oy, rr] of cluster) {
        const bombAura = ctx.createRadialGradient(ox, oy, 0.5, ox, oy, rr * 2.2);
        bombAura.addColorStop(0, 'rgba(255, 255, 255, 1)');
        bombAura.addColorStop(0.4, 'rgba(253, 224, 71, 0.92)');
        bombAura.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = bombAura;
        ctx.beginPath();
        ctx.arc(ox, oy, rr * 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff7ed';
        ctx.beginPath();
        ctx.arc(ox, oy, rr * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(180, 83, 9, 0.7)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(ox, oy, rr * 0.95, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(253, 186, 116, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 11, t * 5, t * 5 + Math.PI * 1.45);
      ctx.stroke();
    } else if (p.kind === 'shell') {
      // Mortar shell: stubby body, fins, glowing charge
      drawRoundedRect(ctx, -8.5, -3.4, 14, 6.8, 3.2);
      ctx.fillStyle = '#fde68a';
      ctx.fill();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(4, -4.6);
      ctx.lineTo(4, 4.6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(-9.5, -5.2, 3.2, 10.4);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(-1, -1.4, 3.4, 2.8);
    } else if (p.kind === 'fire') {
      // Pyromancer fireball: white-hot core, amber shell, magenta ember ring
      const fg = ctx.createRadialGradient(0, 0, 1, 0, 0, 16);
      fg.addColorStop(0, '#ffffff');
      fg.addColorStop(0.38, '#fdba74');
      fg.addColorStop(0.72, 'rgba(249, 115, 22, 0.75)');
      fg.addColorStop(1, 'rgba(232, 121, 249, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      drawPolygon(ctx, 0, 0, 5.6, 4, t * 11);
      ctx.fillStyle = '#fde68a';
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        const a = t * 7 + (Math.PI * 2 * i) / 3;
        ctx.fillStyle = i % 2 === 0 ? '#fdba74' : '#e879f9';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 10, Math.sin(a) * 10, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (p.kind === 'frost') {
      const fg = ctx.createRadialGradient(0, 0, 1, 0, 0, 14);
      fg.addColorStop(0, '#ffffff');
      fg.addColorStop(0.45, '#7dd3fc');
      fg.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      drawPolygon(ctx, 0, 0, 6.8, 6, t * 8);
      ctx.fillStyle = '#e0f2fe';
      ctx.fill();
    } else if (p.kind === 'arrow') {
      // Fletched energy arrow: shaft, vanes, glowing head and a short speed streak.
      const wobble = Math.sin(t * 26 + p.id) * 0.9;
      ctx.rotate(wobble * 0.02);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-26, 0);
      ctx.lineTo(-14, 0);
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-13, -1.5, 22, 3);
      ctx.fillStyle = pal.bright;
      ctx.fillRect(-13, -0.7, 20, 1.4);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(9, -4.2);
      ctx.lineTo(3, -1.6);
      ctx.lineTo(3, 1.6);
      ctx.lineTo(9, 4.2);
      ctx.closePath();
      ctx.fill();
      const headGlow = ctx.createRadialGradient(13, 0, 0.5, 13, 0, 9);
      headGlow.addColorStop(0, '#ffffff');
      headGlow.addColorStop(0.5, pal.bright);
      headGlow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = headGlow;
      ctx.beginPath();
      ctx.arc(13, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.lineTo(9, -2.6);
      ctx.lineTo(9, 2.6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.bright;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-20, -3.4);
      ctx.lineTo(-17, 0);
      ctx.lineTo(-20, 3.4);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'necro') {
      // Necromancer crystal lance: green-cyan shard with a long spectral trail.
      const trail = ctx.createLinearGradient(-40, 0, 2, 0);
      trail.addColorStop(0, 'rgba(52, 211, 153, 0)');
      trail.addColorStop(0.45, 'rgba(52, 211, 153, 0.55)');
      trail.addColorStop(1, 'rgba(224, 242, 254, 0.95)');
      ctx.strokeStyle = trail;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-44, 0);
      ctx.lineTo(-4, 0);
      ctx.stroke();
      const halo = ctx.createRadialGradient(6, 0, 1, 6, 0, 13);
      halo.addColorStop(0, '#ffffff');
      halo.addColorStop(0.45, '#7dd3fc');
      halo.addColorStop(1, 'rgba(52, 211, 153, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(6, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(4, -6);
      ctx.lineTo(-4, 0);
      ctx.lineTo(4, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(6, -2.4);
      ctx.lineTo(6, 2.4);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'plasma') {
      // Drake plasma spit: violet trail fading into orange and a hot plasma orb.
      const trail = ctx.createLinearGradient(-46, 0, 2, 0);
      trail.addColorStop(0, 'rgba(147, 51, 234, 0)');
      trail.addColorStop(0.4, 'rgba(192, 132, 252, 0.75)');
      trail.addColorStop(0.78, 'rgba(249, 115, 22, 0.95)');
      trail.addColorStop(1, '#fde047');
      ctx.strokeStyle = trail;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-48, 0);
      ctx.lineTo(-2, 0);
      ctx.stroke();
      const halo = ctx.createRadialGradient(6, 0, 1, 6, 0, 15);
      halo.addColorStop(0, '#ffffff');
      halo.addColorStop(0.35, '#fde047');
      halo.addColorStop(0.7, '#f97316');
      halo.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(6, 0, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(6, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(8, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.55)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(6, 0, 12, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'air') {
      // Interceptor missile: twin exhaust plumes, fins and a hot seeker tip.
      const flame = ctx.createLinearGradient(-26, 0, -6, 0);
      flame.addColorStop(0, 'rgba(255,255,255,0)');
      flame.addColorStop(0.45, pal.glow);
      flame.addColorStop(1, '#ffffff');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-6, -3.4);
      ctx.lineTo(-26 - Math.sin(t * 30 + p.id) * 2, 0);
      ctx.lineTo(-6, 3.4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.bright;
      ctx.fillRect(-8, -2.4, 16, 4.8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-6, -0.9, 12, 1.8);
      ctx.fillStyle = pal.core;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(2, -3.2);
      ctx.lineTo(2, 3.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.bright;
      ctx.beginPath();
      ctx.moveTo(-8, -2);
      ctx.lineTo(-14, -6);
      ctx.lineTo(-9, -2);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-8, 2);
      ctx.lineTo(-14, 6);
      ctx.lineTo(-9, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(8, 0, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const sz = p.kind === 'citadel' ? 8.8 : 6.2;
      const tg = ctx.createRadialGradient(0, 0, 1, 0, 0, sz * 2.1);
      tg.addColorStop(0, '#ffffff');
      tg.addColorStop(0.5, pal.bright);
      tg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(0, 0, sz * 2.1, 0, Math.PI * 2);
      ctx.fill();
      drawPolygon(ctx, 0, 0, sz, 4, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    ctx.restore();
  }

  private drawParticle(ctx: CanvasRenderingContext2D, pt: Particle): void {
    const k = pt.life / pt.maxLife;
    const size = pt.size + (pt.endSize - pt.size) * k;
    const alpha = pt.alpha * (1 - k);
    if (alpha <= 0.01 || size <= 0.1) return;

    ctx.save();
    if (pt.additive) ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rotation);

    if (pt.shape === 'ring') {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(1.2, 4.6 * (1 - k));
      ctx.beginPath();
      ctx.arc(0, 0, size, 0, Math.PI * 2);
      ctx.stroke();
    } else if (pt.shape === 'circle' || pt.shape === 'smoke') {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(0, 0, size, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.shape === 'diamond') {
      drawPolygon(ctx, 0, 0, size, 4, 0);
      ctx.fillStyle = pt.color;
      ctx.fill();
    } else if (pt.shape === 'shard') {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(size * 1.45, 0);
      ctx.lineTo(-size * 0.45, size * 0.65);
      ctx.lineTo(-size, 0);
      ctx.lineTo(-size * 0.4, -size * 0.65);
      ctx.closePath();
      ctx.fill();
    } else if (pt.shape === 'spark') {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(1, size * 0.55);
      ctx.beginPath();
      ctx.moveTo(-size * 1.7, 0);
      ctx.lineTo(size * 1.7, 0);
      ctx.stroke();
    } else if (pt.shape === 'chevron') {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-size, size * 0.55);
      ctx.lineTo(0, -size * 0.55);
      ctx.lineTo(size, size * 0.55);
      ctx.stroke();
    } else if (pt.shape === 'snowflake') {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        const a = (Math.PI * i) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * -size, Math.sin(a) * -size);
        ctx.lineTo(Math.cos(a) * size, Math.sin(a) * size);
        ctx.stroke();
      }
    } else if (pt.shape === 'pixel') {
      // Broken screen pixel: a hard square, no soft edges.
      ctx.fillStyle = pt.color;
      ctx.fillRect(-size, -size, size * 2, size * 2);
      if (size > 4) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.fillRect(-size * 0.4, -size * 0.4, size * 0.8, size * 0.8);
      }
    }
    ctx.restore();
  }

  private drawTowerHp(ctx: CanvasRenderingContext2D, tw: Tower): void {
    const isCitadel = tw.slot === 'citadel';
    const w = isCitadel ? 80 : 60;
    const h = isCitadel ? 11 : 8.8;
    const x = tw.x - w / 2;
    const y = tw.y - tw.radius - (isCitadel ? 34 : 26);
    const ratio = Math.max(0, tw.hp / tw.maxHp);
    const lag = Math.max(ratio, tw.displayHp / tw.maxHp);
    const pal = TEAM_PALETTE[tw.team];
    const chilled = tw.freezeTimer > 0 || tw.slowTimer > 0;

    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 18, 0.9)';
    drawRoundedRect(ctx, x - 2, y - 2, w + 4, h + 4, 4.5);
    ctx.fill();

    if (lag > ratio) {
      ctx.fillStyle = '#fde68a';
      drawRoundedRect(ctx, x, y, w * lag, h, 3);
      ctx.fill();
    }

    const grad = ctx.createLinearGradient(x, y, x, y + h);
    if (chilled) {
      grad.addColorStop(0, '#e0f2fe');
      grad.addColorStop(1, '#38bdf8');
    } else {
      grad.addColorStop(0, pal.hpLight);
      grad.addColorStop(1, pal.hpFill);
    }
    ctx.fillStyle = grad;
    if (ratio > 0) {
      drawRoundedRect(ctx, x, y, Math.max(4, w * ratio), h, 3);
      ctx.fill();
    }

    ctx.strokeStyle = chilled ? '#bae6fd' : 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = 1.1;
    drawRoundedRect(ctx, x - 1.2, y - 1.2, w + 2.4, h + 2.4, 3.8);
    ctx.stroke();

    // Crisp level shield pip on the left edge when tower is above Lv. 1
    if (tw.level > 1) {
      const bw = 15;
      const bh = h + 4;
      const bx = x - bw - 1;
      const by = y - 2;
      ctx.fillStyle = tw.team === 'blue' ? '#082f49' : '#450a0a';
      drawRoundedRect(ctx, bx, by, bw, bh, 4);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.font = '900 8.5px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fef3c7';
      ctx.fillText(`${tw.level}`, bx + bw / 2, by + bh / 2 + 0.5);
    }

    ctx.font = `900 ${isCitadel ? 10 : 8.8}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = 'rgba(2, 6, 18, 0.94)';
    const label = `${Math.ceil(tw.hp)}`;
    ctx.strokeText(label, tw.x, y - 2);
    ctx.fillStyle = chilled ? '#e0f2fe' : '#f8fafc';
    ctx.fillText(label, tw.x, y - 2);
    ctx.restore();
  }

  private drawUnitHp(ctx: CanvasRenderingContext2D, u: Unit): void {
    // A hidden assassin must not give itself away with a floating health bar
    if (u.stealthed) return;
    const w =
      u.cardId === 'golem' || u.cardId === 'dreadnought' || u.cardId === 'leviathan' || u.cardId === 'bulwark'
        ? 48
        : u.isBuilding
          ? 42
          : u.cardId === 'valkyrie'
            ? 34
            : u.cardId === 'swarm'
              ? 20
              : 30;
    const h =
      u.cardId === 'golem' || u.cardId === 'dreadnought'
        ? 6.2
        : u.cardId === 'leviathan' || u.cardId === 'bulwark'
          ? 5.6
          : u.cardId === 'swarm'
            ? 3.5
            : 4.8;
    const lift = getUnitAltitude(u.cardId) + u.radius + (u.isBuilding ? 24 : 12);
    const x = u.x - w / 2;
    const y = u.y - lift;
    const ratio = Math.max(0, u.hp / u.maxHp);
    const lag = Math.max(ratio, u.displayHp / u.maxHp);
    const pal = TEAM_PALETTE[u.team];
    const chilled = u.freezeTimer > 0 || u.slowTimer > 0;

    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 18, 0.86)';
    drawRoundedRect(ctx, x - 1.2, y - 1.2, w + 2.4, h + 2.4, 2.8);
    ctx.fill();

    if (lag > ratio) {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(x, y, w * lag, h);
    }
    ctx.fillStyle = chilled ? '#7dd3fc' : pal.hpFill;
    ctx.fillRect(x, y, w * ratio, h);

    // Level badge above every unit: a tiny readable number over the HP bar
    if (u.cardId !== 'swarm') {
      const label = `${u.level}`;
      ctx.font = '900 8px "Segoe UI", system-ui, sans-serif';
      const tw = Math.max(12, ctx.measureText(label).width + 6);
      const th = 10;
      const lx = u.x - tw / 2;
      const ly = y - th - 2.5;
      ctx.fillStyle = 'rgba(8, 13, 26, 0.94)';
      drawRoundedRect(ctx, lx, ly, tw, th, 3);
      ctx.fill();
      ctx.strokeStyle = u.level >= 5 ? '#f0abfc' : u.level >= 3 ? '#fbbf24' : 'rgba(148, 163, 184, 0.9)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = u.level >= 3 ? '#fef9c3' : '#e2e8f0';
      ctx.fillText(label, u.x, ly + th / 2 + 0.3);
    }

    // Subtle secondary spawn progress line directly beneath Drone Factory HP bar
    if (u.cardId === 'reactor' && u.spawnInterval > 0) {
      const prog = Math.max(0, Math.min(1, 1 - u.spawnTimer / u.spawnInterval));
      ctx.fillStyle = 'rgba(2, 6, 18, 0.86)';
      ctx.fillRect(x, y + h + 1.8, w, 2.8);
      ctx.fillStyle = '#34d399';
      ctx.fillRect(x, y + h + 1.8, w * prog, 2.8);
    }
    ctx.restore();
  }

  private drawBanner(
    ctx: CanvasRenderingContext2D,
    text: string,
    subtext: string | undefined,
    color: string,
    life: number,
    maxLife: number,
    dualHint: boolean
  ): void {
    const age = maxLife - life;
    const inK = Math.min(1, age / 0.2);
    const outK = Math.min(1, life / 0.35);
    const alpha = Math.min(inK, outK);
    const scale = 0.86 + inK * 0.14;

    const renderPill = (cy: number, upsideDown: boolean) => {
      ctx.save();
      ctx.translate(ARENA_W / 2, cy);
      if (upsideDown) ctx.rotate(Math.PI);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;

      const bw = 334;
      const bh = subtext ? 54 : 38;
      ctx.fillStyle = 'rgba(6, 11, 24, 0.9)';
      drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, 13);
      ctx.fill();

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 18px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = color;
      ctx.fillText(text, 0, subtext ? -8 : 1);

      if (subtext) {
        ctx.font = '600 11.5px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(subtext, 0, 12);
      }
      ctx.restore();
    };

    if (dualHint) {
      renderPill(RIVER_Y + 72, false);
      renderPill(RIVER_Y - 72, true);
    } else {
      renderPill(RIVER_Y, false);
    }
  }
}

