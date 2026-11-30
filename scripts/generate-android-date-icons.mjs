#!/usr/bin/env node

// Generates the launcher artwork from one geometry so the 31 dated Android icons,
// the undated default icon and the web icon can never drift apart.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { glyphs } from './date-icon-glyphs.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const drawableDir = join(root, 'android/app/src/main/res/drawable');
const legacyDir = join(root, 'android/app/src/main/res/mipmap-anydpi');
const adaptiveDir = join(root, 'android/app/src/main/res/mipmap-anydpi-v26');
const webIconPath = join(root, 'public/icons/icon.svg');
const webDayDir = join(root, 'public/icons/day');

for (const directory of [drawableDir, legacyDir, adaptiveDir, webDayDir])
  mkdirSync(directory, { recursive: true });

const COLORS = {
  background: '#385B59',
  body: '#F0F5F3',
  date: '#233F3D',
  bindings: '#A8C6BF',
};

// 108×108 viewport. The calendar (bindings to body bottom) stays inside the
// adaptive-icon safe zone so circular and squircle launcher masks never clip it.
// Bindings rise 6 units above the body; together they are centred on the canvas.
const BODY = { x: 30, y: 34.5, width: 48, height: 45, radius: 11 };
const BINDING = { width: 5.8, top: 28.5, bottom: 40.3, centers: [41.5, 66.5] };
const GLYPH_HEIGHT = 24;
const NUMBER_SCALE = 0.85;
// Measured in glyph units, so it shrinks along with the digits.
const DIGIT_GAP = 2.5;
// Sits a touch below the body's centre because the bindings visually weigh down the top.
const NUMBER_TOP = BODY.y + BODY.height / 2 - (GLYPH_HEIGHT * NUMBER_SCALE) / 2 + 0.7;

function num(value) {
  return String(Number(value.toFixed(3)));
}

function roundedRect(x, y, width, height, radius) {
  const right = x + width;
  const bottom = y + height;
  const r = num(radius);
  return [
    `M${num(x + radius)},${num(y)}`,
    `H${num(right - radius)}`,
    `A${r},${r} 0 0 1 ${num(right)},${num(y + radius)}`,
    `V${num(bottom - radius)}`,
    `A${r},${r} 0 0 1 ${num(right - radius)},${num(bottom)}`,
    `H${num(x + radius)}`,
    `A${r},${r} 0 0 1 ${num(x)},${num(bottom - radius)}`,
    `V${num(y + radius)}`,
    `A${r},${r} 0 0 1 ${num(x + radius)},${num(y)}`,
    'Z',
  ].join(' ');
}

function bindingsPath() {
  const parts = [];
  for (const center of BINDING.centers) {
    const x = center - BINDING.width / 2;
    const height = BINDING.bottom - BINDING.top;
    parts.push(roundedRect(x, BINDING.top, BINDING.width, height, BINDING.width / 2));
  }
  return parts.join(' ');
}

/** @typedef {{ color: string, path: string, translateX?: number, translateY?: number, scale?: number }} Shape */

// Launchers mask adaptive icons down to the middle 72 units; the web icon is cropped
// to that same window so the calendar reads at the same size everywhere.
const VISIBLE = { offset: 18, size: 72, radius: 16 };

/** @returns {Shape[]} */
function frameShapes(background = roundedRect(0, 0, 108, 108, 22)) {
  return [
    { color: COLORS.background, path: background },
    { color: COLORS.body, path: roundedRect(BODY.x, BODY.y, BODY.width, BODY.height, BODY.radius) },
    { color: COLORS.bindings, path: bindingsPath() },
  ];
}

/** @returns {Shape[]} */
function numberShapes(day) {
  const digits = [];
  for (const character of String(day)) digits.push(glyphs[character]);

  let totalWidth = DIGIT_GAP * (digits.length - 1);
  for (const glyph of digits) totalWidth += glyph.width;

  const shapes = [];
  let x = 54 - (totalWidth * NUMBER_SCALE) / 2;
  for (const glyph of digits) {
    shapes.push({
      color: COLORS.date,
      path: glyph.path,
      translateX: x,
      translateY: NUMBER_TOP,
      scale: NUMBER_SCALE,
    });
    x += (glyph.width + DIGIT_GAP) * NUMBER_SCALE;
  }
  return shapes;
}

// Undated stand-in: a small grid of days, shown before the first dated alias is
// applied and wherever a single static icon is needed (web, notifications).
/** @returns {Shape[]} */
function gridShapes() {
  const size = 6.5;
  const columns = [42.5, 54, 65.5];
  const rows = [55, 67];
  const parts = [];
  for (const row of rows) {
    for (const column of columns) {
      parts.push(roundedRect(column - size / 2, row - size / 2, size, size, 2));
    }
  }
  return [{ color: COLORS.date, path: parts.join(' ') }];
}

/** @param {Shape[]} shapes */
function vectorDrawable(shapes) {
  const body = [];
  for (const shape of shapes) {
    const path = `    <path\n        android:fillColor="${shape.color}"\n        android:pathData="${shape.path}" />`;
    if (shape.translateX === undefined) {
      body.push(path);
    } else {
      body.push(
        `    <group android:translateX="${num(shape.translateX)}" android:translateY="${num(shape.translateY ?? 0)}" android:scaleX="${num(shape.scale ?? 1)}" android:scaleY="${num(shape.scale ?? 1)}">\n${path}\n    </group>`,
      );
    }
  }
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Generated by scripts/generate-android-date-icons.mjs. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
${body.join('\n')}
</vector>
`;
}

/** @param {Shape[]} shapes */
function svgDocument(shapes) {
  const body = [];
  for (const shape of shapes) {
    const path = `<path fill="${shape.color}" d="${shape.path}"/>`;
    if (shape.translateX === undefined) {
      body.push(`  ${path}`);
    } else {
      body.push(
        `  <g transform="translate(${num(shape.translateX)} ${num(shape.translateY ?? 0)}) scale(${num(shape.scale ?? 1)})">${path}</g>`,
      );
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VISIBLE.offset} ${VISIBLE.offset} ${VISIBLE.size} ${VISIBLE.size}">
  <!-- Generated by scripts/generate-android-date-icons.mjs. -->
${body.join('\n')}
</svg>
`;
}

function legacy(name) {
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Generated by scripts/generate-android-date-icons.mjs. -->
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@drawable/${name}_artwork" />
</layer-list>
`;
}

function adaptive(name) {
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Generated by scripts/generate-android-date-icons.mjs. -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@drawable/${name}_artwork" />
</adaptive-icon>
`;
}

function writeLauncherIcon(name, shapes) {
  writeFileSync(join(drawableDir, `${name}_artwork.xml`), vectorDrawable(shapes));
  writeLauncherAlias(name, name);
}

function writeLauncherAlias(name, artworkName) {
  writeFileSync(join(legacyDir, `${name}.xml`), legacy(artworkName));
  writeFileSync(join(adaptiveDir, `${name}.xml`), adaptive(artworkName));
}

const defaultShapes = [...frameShapes(), ...gridShapes()];
writeLauncherIcon('ic_launcher', defaultShapes);
writeLauncherAlias('ic_launcher_round', 'ic_launcher');
const webBackground = roundedRect(
  VISIBLE.offset,
  VISIBLE.offset,
  VISIBLE.size,
  VISIBLE.size,
  VISIBLE.radius,
);
writeFileSync(webIconPath, svgDocument([...frameShapes(webBackground), ...gridShapes()]));

// The browser tab picks one of these by today's date (client/app/dateFavicon.js).
for (let day = 1; day <= 31; day += 1) {
  const value = String(day).padStart(2, '0');
  writeLauncherIcon(`ic_launcher_day_${value}`, [...frameShapes(), ...numberShapes(day)]);
  writeFileSync(
    join(webDayDir, `${value}.svg`),
    svgDocument([...frameShapes(webBackground), ...numberShapes(day)]),
  );
}
