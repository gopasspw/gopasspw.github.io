#!/usr/bin/env node
/**
 * Generates docs/demo.svg — a self-contained, CSS-only animated light terminal
 * SVG for the gopass README (works inside <img> on GitHub, no JS or external fonts).
 *
 * Usage:
 *   node scripts/make-demo-svg.mjs [output-path]
 * Default output: ../gopass/docs/demo.svg
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const defaultOut = resolve(__dirname, '../../gopass/docs/demo.svg');
const outPath = process.argv[2] ? resolve(process.argv[2]) : defaultOut;

const WIDTH = 760;
const HEIGHT = 385;
const FONT_SIZE = 13;
const CHAR_W = 7.82; // monospace advance at 13px
const PAD_X = 22;
const TITLE_H = 38;
const START_Y = TITLE_H + 28;
const LINE_H = 27;

const COLORS = {
  bg: '#ffffff',
  border: '#e2e8f0',
  titleBg: '#f8fafc',
  dot: '#cbd5e1',
  titleText: '#64748b',
  prompt: '#0891b2',
  gopass: '#0e7490',
  text: '#1e293b',
  flag: '#7c3aed',
  output: '#64748b',
  check: '#059669',
};

// Session lines: 11 lines covering find, copy, generate, inject, and team sharing.
const LINES = [
  { type: 'cmd', text: 'gopass find aws', pauseBefore: 0.0, pauseAfter: 0.25 },
  { type: 'out', text: 'work/aws/console', pauseBefore: 0.0, pauseAfter: 0.16 },
  { type: 'out', text: 'work/aws/deploy-key', pauseBefore: 0.0, pauseAfter: 0.45 },
  { type: 'cmd', text: 'gopass show -c work/aws/console', pauseBefore: 0.15, pauseAfter: 0.25 },
  { type: 'ok', text: 'Copied work/aws/console. Clipboard clears in 45s.', pauseBefore: 0.0, pauseAfter: 0.55 },
  { type: 'cmd', text: 'gopass generate -c web/example.com 24', pauseBefore: 0.15, pauseAfter: 0.25 },
  { type: 'ok', text: 'Generated a 24 character password for web/example.com', pauseBefore: 0.0, pauseAfter: 0.55 },
  { type: 'cmd', text: 'gopass env ci/aws ./deploy.sh', pauseBefore: 0.15, pauseAfter: 0.25 },
  { type: 'out', text: '→ deploying to eu-west-1 … done', pauseBefore: 0.0, pauseAfter: 0.55 },
  { type: 'cmd', text: 'gopass recipients add --store=work dana@example.org', pauseBefore: 0.15, pauseAfter: 0.25 },
  { type: 'ok', text: 'Re-encrypted 42 secrets for 4 recipients', pauseBefore: 0.0, pauseAfter: 0.0 },
];

const CHAR_SEC = 0.04;
const END_HOLD = 3.2;

function escapeXml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderCommandTspans(cmd) {
  const parts = cmd.split(/(\s+)/);
  return parts
    .map((tok) => {
      if (/^\s+$/.test(tok)) return escapeXml(tok);
      if (tok === 'gopass') {
        return `<tspan fill="${COLORS.gopass}" font-weight="600">${escapeXml(tok)}</tspan>`;
      }
      if (/^-[-\w=/.]*$/.test(tok)) {
        return `<tspan fill="${COLORS.flag}">${escapeXml(tok)}</tspan>`;
      }
      return `<tspan fill="${COLORS.text}">${escapeXml(tok)}</tspan>`;
    })
    .join('');
}

// Compute timeline programmatically
let t = 0;
const scheduled = LINES.map((line, i) => {
  t += line.pauseBefore;
  const showAt = t;
  let typeDur = 0;
  if (line.type === 'cmd') {
    typeDur = +(line.text.length * CHAR_SEC).toFixed(3);
    t += typeDur;
  }
  t += line.pauseAfter;
  return { ...line, index: i, showAt: +showAt.toFixed(3), typeDur };
});

const totalDur = +(t + END_HOLD).toFixed(2);
const pct = (sec) => ((sec / totalDur) * 100).toFixed(3) + '%';

// Build CSS animations
const cssLines = [];
cssLines.push(`
    .term-text {
      font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace;
      font-size: ${FONT_SIZE}px;
    }
    .title-text {
      font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 12px;
      font-weight: 500;
    }
`);

scheduled.forEach((item) => {
  const n = item.index;
  const startP = pct(item.showAt);
  const justBeforeP = pct(Math.max(0, item.showAt - 0.01));
  const fadeOutStart = pct(totalDur - 0.35);
  const fadeOutEnd = pct(totalDur - 0.05);

  if (item.showAt === 0) {
    cssLines.push(`
    @keyframes show-${n} {
      0%, ${fadeOutStart} { opacity: 1; }
      ${fadeOutEnd}, 100% { opacity: 0; }
    }
    .g${n} {
      animation: show-${n} ${totalDur}s linear infinite both;
    }
  `);
  } else {
    cssLines.push(`
    @keyframes show-${n} {
      0%, ${justBeforeP} { opacity: 0; }
      ${startP}, ${fadeOutStart} { opacity: 1; }
      ${fadeOutEnd}, 100% { opacity: 0; }
    }
    .g${n} {
      animation: show-${n} ${totalDur}s linear infinite both;
    }
  `);
  }

  if (item.type === 'cmd') {
    const typeStart = pct(item.showAt);
    const typeEnd = pct(item.showAt + item.typeDur);
    const steps = item.text.length;
    cssLines.push(`
      @keyframes type-${n} {
        0%, ${typeStart} { transform: scaleX(1); }
        ${typeEnd}, 100% { transform: scaleX(0); }
      }
      .c${n} {
        transform-box: fill-box;
        transform-origin: 100% 50%;
        transform: scaleX(0);
        animation: type-${n} ${totalDur}s steps(${steps}, end) infinite both;
      }
    `);
  }
});

cssLines.push(`
    @media (prefers-reduced-motion: reduce) {
      * { animation: none !important; }
      .cover { display: none !important; }
    }
`);

// Build SVG body lines
const groupMarkup = scheduled
  .map((item) => {
    const y = START_Y + item.index * LINE_H;
    const n = item.index;

    if (item.type === 'cmd') {
      const cmdX = PAD_X + 16;
      const coverW = Math.ceil(item.text.length * CHAR_W + 18);
      return `  <g class="g${n}">
    <text x="${PAD_X}" y="${y}" class="term-text" fill="${COLORS.prompt}" font-weight="600">$</text>
    <text x="${cmdX}" y="${y}" class="term-text" xml:space="preserve">${renderCommandTspans(item.text)}</text>
    <rect class="cover c${n}" x="${cmdX - 1}" y="${y - 14}" width="${coverW}" height="19" fill="${COLORS.bg}" />
  </g>`;
    }

    if (item.type === 'ok') {
      return `  <g class="g${n}">
    <text x="${PAD_X}" y="${y}" class="term-text"><tspan fill="${COLORS.check}" font-weight="600">✔</tspan><tspan fill="${COLORS.output}"> ${escapeXml(item.text)}</tspan></text>
  </g>`;
    }

    return `  <g class="g${n}">
    <text x="${PAD_X}" y="${y}" class="term-text" fill="${COLORS.output}">${escapeXml(item.text)}</text>
  </g>`;
  })
  .join('\n');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" role="img" aria-label="gopass terminal demo: find a secret, copy a password, generate a new one, run a command with injected credentials, and add a team member">
  <title>gopass terminal session</title>
  <style>${cssLines.join('')}
  </style>
  <defs>
    <clipPath id="window-clip">
      <rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${HEIGHT - 1}" rx="12" ry="12" />
    </clipPath>
  </defs>

  <g clip-path="url(#window-clip)">
    <!-- Terminal background -->
    <rect x="0" y="0" width="${WIDTH}" height="${HEIGHT}" fill="${COLORS.bg}" />

    <!-- Title bar -->
    <rect x="0" y="0" width="${WIDTH}" height="${TITLE_H}" fill="${COLORS.titleBg}" />
    <line x1="0" y1="${TITLE_H}" x2="${WIDTH}" y2="${TITLE_H}" stroke="${COLORS.border}" stroke-width="1" />

    <!-- Window dots -->
    <circle cx="20" cy="${TITLE_H / 2}" r="4.5" fill="${COLORS.dot}" />
    <circle cx="35" cy="${TITLE_H / 2}" r="4.5" fill="${COLORS.dot}" />
    <circle cx="50" cy="${TITLE_H / 2}" r="4.5" fill="${COLORS.dot}" />

    <!-- Title label -->
    <text x="${WIDTH / 2}" y="${TITLE_H / 2 + 4}" text-anchor="middle" class="title-text" fill="${COLORS.titleText}">gopass — zsh</text>

    <!-- Animated session lines -->
${groupMarkup}
  </g>

  <!-- Outer window border -->
  <rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${HEIGHT - 1}" rx="12" ry="12" fill="none" stroke="${COLORS.border}" stroke-width="1" />
</svg>
`;

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, svg, 'utf8');
console.log(`Generated ${outPath} (${WIDTH}x${HEIGHT}, ${scheduled.length} lines, loop ${totalDur}s)`);
