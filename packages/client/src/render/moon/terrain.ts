// Рельеф Луны: скалы ничьей земли, валуны, кратеры, деревца под колпаками вдоль улиц.
// Дёшево по треугольникам: скала - 42, валун - 15, кратер - 56.

import * as THREE from 'three';
import type { GeoBuilder } from '../builder';
import { hash } from '../buildings/parts';
import { C } from './kit';

/** Гранёный камень: кольца сдвинуты и помяты по-своему, поэтому двух одинаковых рядом нет. */
function crag(g: GeoBuilder, x: number, z: number, seed: number, rings: readonly (readonly [number, number])[], seg: number, colors: readonly number[], lean: number) {
  const a0 = hash(seed, 1) * 6.3, la = hash(seed, 2) * 6.3;
  const top = rings[rings.length - 1][1];
  const ring = rings.map(([r, h], i) => Array.from({ length: seg }, (_, k) => {
    const a = a0 + ((k + (hash(seed + k, 10 + i) - 0.5) * 0.55) / seg) * Math.PI * 2;
    const q = r * (0.78 + hash(seed + k * 3, 20 + i) * 0.44), s = (h / top) * lean;
    const dy = i === 0 ? 0 : (hash(seed + k * 5, 30 + i) - 0.5) * top * 0.16;
    return new THREE.Vector3(x + Math.cos(a) * q + Math.cos(la) * s, h + dy, z + Math.sin(a) * q + Math.sin(la) * s);
  }));
  for (let i = 0; i + 1 < ring.length; i++) for (let k = 0; k < seg; k++) {
    const j = (k + 1) % seg;
    g.face([ring[i][j], ring[i][k], ring[i + 1][k], ring[i + 1][j]], colors[i]);
  }
  g.face([...ring[ring.length - 1]].reverse(), colors[colors.length - 1]);
}

const ROCKS = [
  [0x8d8a8c, 0xa5a2a2, 0xc4c1bd, 0xdad7d1],
  [0x858388, 0x9c9a9e, 0xb9b7b6, 0xd2d0cb],
  [0x938e8b, 0xaba6a1, 0xc9c4bc, 0xded9cf],
] as const;

/** Клетка гор: крупная скала и осыпь. У края участка скала уже и ниже - на землю под стройку не заходит. */
export function moonPeak(g: GeoBuilder, v: number, cx: number, cz: number, edge: boolean) {
  const c = ROCKS[v % 3], spread = edge ? 0.1 : 0.5;
  const h = (edge ? 0.35 : 0.6) + hash(v, 60) * (edge ? 0.5 : 0.95);
  const R = edge ? 0.48 : 0.74;
  crag(g, cx + (hash(v, 61) - 0.5) * spread, cz + (hash(v, 62) - 0.5) * spread, v, [[R, 0], [R * 0.72, h * 0.42], [R * 0.42, h * 0.8], [R * 0.16, h]], 7, c, h * 0.22);
  if (v % 2) {
    const a = hash(v, 64) * 6.3, d = edge ? 0.3 : 0.52;
    crag(g, cx + Math.cos(a) * d, cz + Math.sin(a) * d, v + 91, [[0.2, 0], [0.13, h * 0.2], [0.05, h * 0.3]], 5, [c[0], c[2], c[3]], 0.03);
  }
}

/** Россыпь валунов; ore - красноватая руда с блестящими сколами. */
export function moonRocks(g: GeoBuilder, v: number, cx: number, cz: number, ore: boolean) {
  const n = 2 + (v % 3);
  const tone = ore ? [0x7d5c4e, 0x9c7562, 0xb98f78] : [0x7f7d80, 0x9b999a, 0xbab7b3];
  for (let i = 0; i < n; i++) {
    const s = (i ? 0.07 : 0.15) + hash(v, i + 10) * 0.11;
    crag(g, cx + (hash(v, i + 20) - 0.5) * 0.66, cz + (hash(v, i + 30) - 0.5) * 0.66, v + i * 17, [[s, 0], [s * 0.95, s * 0.6], [s * 0.45, s * 1.15]], 5, [tone[0], tone[1], ore && i === 0 ? 0xd9a06a : tone[2]], s * 0.2);
  }
}

/** Кратер: пологий вал снаружи, крутой внутри, тёмное дно. */
export function moonCrater(g: GeoBuilder, v: number, cx: number, cz: number) {
  const r = 0.2 + hash(v, 50) * 0.24, h = r * 0.2;
  const m = new THREE.Matrix4().makeRotationY(hash(v, 51) * 6).setPosition(cx, 0, cz);
  g.lathe(m, [[r, 0], [r * 0.86, h * 0.7], [r * 0.76, h], [r * 0.62, h * 0.7], [r * 0.34, 0.006], [0, 0.004]], 14, [0xa9a6a2, 0xbdbab5, 0xa6a3a0, 0x8b898a, 0x77757a], true);
}

/** Деревце под стеклянным колпаком: зелень на улицах Луны. */
export function terrarium(g: GeoBuilder, x: number, z: number, y: number, seed: number) {
  const m = new THREE.Matrix4().makeTranslation(x, y, z);
  const r = 0.085 + hash(seed, 1) * 0.02, leaf = hash(seed, 2) > 0.5 ? C.leaf : 0x4f9a68;
  g.lathe(m, [[r + 0.012, 0], [r + 0.006, 0.045]], 8, C.shell);
  g.lathe(m, [[r, 0.045], [r * 1.02, 0.1], [r * 0.82, 0.16], [0, 0.2]], 8, [leaf, C.leafLight, C.glassLight], true);
}
