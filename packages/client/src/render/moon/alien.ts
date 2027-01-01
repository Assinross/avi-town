// Земля пришельцев: биомасса с наростами, улей в гнезде и шпили на захваченных участках.
// Зелёный - цвет пришельцев на карте участков, фиолетовый хитин отличает их постройки от наших белых.

import * as THREE from 'three';
import type { GeoBuilder } from '../builder';
import { hash } from '../buildings/parts';

const SKIN = 0x7c5aa4, SKIN_DARK = 0x5d437e, SKIN_LIGHT = 0xa585cc, ACID = 0xb6f23c, ACID_DARK = 0x7cae2a;
const GLOW = 0xbdff4a;
/** Биомасса под ногами; прожилки рисует шейдер грунта (soil.ts). */
export const BIOMASS = 0x5c7a3a;

/** Изогнутый рог от земли: n колен, на конце острие. turn - куда гнётся. */
function horn(g: GeoBuilder, x: number, z: number, turn: number, h: number, r: number, bend: number, colors: readonly number[], seg = 5, y0 = 0) {
  const n = colors.length, ux = Math.sin(turn), uz = Math.cos(turn);
  const ring = (i: number) => {
    const t = i / n, q = r * (1 - t) ** 0.8, d = bend * t * t, y = y0 + h * Math.sin(t * Math.PI * 0.5);
    return Array.from({ length: seg }, (_, k) => {
      const a = (k / seg) * Math.PI * 2;
      // Сечение наклоняется вместе с рогом, иначе у кончика он плющится
      return new THREE.Vector3(x + ux * d + Math.cos(a) * q, y + Math.cos(a - turn + Math.PI / 2) * -q * t * 0.6, z + uz * d + Math.sin(a) * q);
    });
  };
  for (let i = 0; i < n; i++) {
    const a = ring(i), b = ring(i + 1);
    for (let k = 0; k < seg; k++) { const j = (k + 1) % seg; g.face(i === n - 1 ? [a[j], a[k], b[0]] : [a[j], a[k], b[k], b[j]], colors[i]); }
  }
}

const at = (x: number, y: number, z: number, turn = 0) => new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z);

/** Пузырь со светящейся макушкой. */
function pod(g: GeoBuilder, x: number, z: number, r: number, h: number, turn: number, y = 0) {
  g.lathe(at(x, y, z, turn), [[r * 0.8, 0], [r, h * 0.3], [r * 0.85, h * 0.62], [r * 0.45, h * 0.9], [0, h]], 8, [SKIN_DARK, SKIN, ACID_DARK, ACID], true);
}

/** Поросль на клетке биомассы: две трети клеток пустые, чтобы земля дышала. */
export function alienGrowth(g: GeoBuilder, v: number, cx: number, cz: number) {
  const x = cx + (hash(v, 1) - 0.5) * 0.4, z = cz + (hash(v, 2) - 0.5) * 0.4, turn = hash(v, 3) * 6.3;
  switch (v % 9) {
    case 0: for (let i = 0; i < 3; i++) horn(g, x + Math.sin(turn + i * 2.1) * 0.1, z + Math.cos(turn + i * 2.1) * 0.1, turn + i * 2.1, 0.22 + hash(v, 5 + i) * 0.3, 0.06, 0.14, [SKIN_DARK, SKIN, ACID_DARK]); return;
    case 3: pod(g, x, z, 0.16, 0.2, turn); pod(g, x + Math.sin(turn) * 0.22, z + Math.cos(turn) * 0.22, 0.09, 0.11, turn); return;
    case 6: horn(g, x, z, turn, 0.55 + hash(v, 7) * 0.35, 0.075, 0.34, [SKIN_DARK, SKIN, SKIN_LIGHT, ACID]); return;
  }
}

/** Шпиль на захваченном участке: витой ствол, кольцо рогов и светящееся жерло. */
export function alienSpire(g: GeoBuilder, x: number, z: number, seed: number) {
  const turn = hash(seed, 1) * 6.3;
  g.lathe(at(x, 0, z, turn), [[0.85, 0], [0.62, 0.1], [0.4, 0.3], [0.28, 0.75], [0.34, 1.15], [0.2, 1.5], [0.12, 1.52], [0, 1.4]], 9, [SKIN_DARK, SKIN_DARK, SKIN, ACID_DARK, SKIN, SKIN_LIGHT, ACID]);
  for (let i = 0; i < 5; i++) {
    const a = turn + (i / 5) * Math.PI * 2;
    horn(g, x + Math.sin(a) * 0.5, z + Math.cos(a) * 0.5, a, 0.75, 0.11, 0.42, [SKIN_DARK, SKIN, SKIN_LIGHT, ACID_DARK]);
    horn(g, x + Math.sin(a + 0.6) * 0.2, z + Math.cos(a + 0.6) * 0.2, a + 0.6, 0.55, 0.07, 0.3, [SKIN, SKIN_LIGHT, ACID], 5, 1.05);
  }
  for (const a of [0.6, 2.7, 4.8]) pod(g, x + Math.sin(turn + a) * 0.95, z + Math.cos(turn + a) * 0.95, 0.2, 0.28, a);
  g.light('lab', x, 1.56, z, 0, seed, GLOW, 0.3, 0.22, 2);
  g.light('lab', x, 0.9, z + 0.33, 0, seed + 1, GLOW, 0.3, 0.3, 1);
}

/** Улей: главная база пришельцев, выше всех наших домов. */
export function alienHive(g: GeoBuilder, x: number, z: number) {
  const body = (bx: number, bz: number, k: number, turn: number) => g.lathe(at(bx, 0, bz, turn),
    [[1.5, 0], [1.25, 0.25], [1.05, 0.6], [1.12, 0.95], [0.85, 1.35], [0.9, 1.7], [0.55, 2.1], [0.6, 2.35], [0.34, 2.62], [0.24, 2.62], [0, 2.4]].map(([r, h]) => [r * k, h * k] as const),
    11, [SKIN_DARK, SKIN_DARK, SKIN, ACID_DARK, SKIN, ACID_DARK, SKIN, SKIN_LIGHT, SKIN_DARK, ACID]);
  body(x, z, 1, 0.2);
  body(x - 1.5, z + 0.7, 0.52, 1.1);
  body(x + 1.45, z + 0.5, 0.42, 2.3);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3, big = i % 2 === 0;
    horn(g, x + Math.sin(a) * 1.3, z + Math.cos(a) * 1.3, big ? a + Math.PI : a, big ? 2.1 : 1, big ? 0.22 : 0.16, big ? 0.75 : 0.9, [SKIN_DARK, SKIN_DARK, SKIN, SKIN_LIGHT, ACID], 6);
  }
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.5, r = 2.1 + hash(i, 4) * 0.7; pod(g, x + Math.sin(a) * r, z + Math.cos(a) * r, 0.2 + hash(i, 5) * 0.16, 0.3 + hash(i, 6) * 0.2, a); }
  // Летки у подножия и жерло светятся ночью
  for (const t of [0, 0.9, -0.9]) {
    const u = Math.sin(t), f = Math.cos(t);
    g.lathe(new THREE.Matrix4().makeRotationX(Math.PI / 2).premultiply(at(x + u * 1.12, 0.36, z + f * 1.12, t)), [[0.27, -0.1], [0.24, 0.06], [0.16, 0.07], [0, 0.02]], 9, [SKIN_LIGHT, SKIN_DARK, ACID]);
    g.light('lab', x + u * 1.24, 0.38, z + f * 1.24, t, 40 + t, GLOW, 0.36, 0.36, 2);
  }
  g.light('lab', x, 2.72, z, 0, 47, GLOW, 0.6, 0.4, 2);
}
