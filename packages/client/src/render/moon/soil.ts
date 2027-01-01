// Реголит: мелкие кратеры, камешки и трещины льда на земле без единого лишнего треугольника.
// Карта рельефа считается один раз при запуске и повторяется каждые TILE клеток; свет по ней
// ложится с той стороны, где солнце, поэтому ямки видны и утром, и вечером.

import * as THREE from 'three';
import { hash } from '../buildings/parts';

const N = 512;
const TILE = 9;

/** R, G - наклон грунта, B - пятна пыли, A - трещины льда. */
function soilTexture(): THREE.DataTexture {
  const h = new Float32Array(N * N);
  const wrap = (v: number) => ((v % N) + N) % N;
  // Кратеры от крупных к мелким: вал по краю, чаша внутри
  for (let i = 0; i < 620; i++) {
    const r = i < 14 ? 16 + hash(i, 1) * 16 : i < 90 ? 6 + hash(i, 1) * 7 : 1.8 + hash(i, 1) * 3.4;
    const cx = hash(i, 2) * N, cy = hash(i, 3) * N, deep = r * (0.3 + hash(i, 4) * 0.25), R = Math.ceil(r * 1.6);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const d = Math.hypot(x, y) / r;
      if (d > 1.6) continue;
      const v = d < 1 ? -1 + d * d * 1.45 : 0.45 * (1 - (d - 1) / 0.6) ** 2;
      h[wrap(Math.round(cy + y)) * N + wrap(Math.round(cx + x))] += v * deep;
    }
  }
  // Плавные пятна пыли: две решётки случайных значений, сглаженные между узлами
  const noise = (x: number, y: number, cells: number, salt: number) => {
    const u = (x / N) * cells, v = (y / N) * cells, i = Math.floor(u), j = Math.floor(v);
    const s = (t: number) => t * t * (3 - 2 * t), a = s(u - i), b = s(v - j);
    const p = (ii: number, jj: number) => hash((ii % cells) * 57 + (jj % cells) * 131, salt);
    return (p(i, j) * (1 - a) + p(i + 1, j) * a) * (1 - b) + (p(i, j + 1) * (1 - a) + p(i + 1, j + 1) * a) * b;
  };
  const px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const at = y * N + x;
    const gx = h[y * N + wrap(x + 1)] - h[y * N + wrap(x - 1)], gy = h[wrap(y + 1) * N + x] - h[wrap(y - 1) * N + x];
    const grain = (hash(x * 3.1 + y * 7.7, 9) - 0.5) * 0.35;
    const dust = noise(x, y, 7, 5) * 0.55 + noise(x, y, 23, 6) * 0.3 + noise(x, y, 64, 7) * 0.15;
    // Трещины - там, где плавный шум переходит через середину
    const c1 = Math.abs(noise(x, y, 6, 8) - 0.5), c2 = Math.abs(noise(x, y, 13, 11) - 0.5);
    const crack = Math.max(0, 1 - c1 * 34) + Math.max(0, 1 - c2 * 26) * 0.5;
    px[at * 4] = Math.max(0, Math.min(255, 128 + (gx + grain) * 34));
    px[at * 4 + 1] = Math.max(0, Math.min(255, 128 + (gy + grain) * 34));
    px[at * 4 + 2] = dust * 255;
    px[at * 4 + 3] = Math.min(1, crack) * 255;
  }
  const t = new THREE.DataTexture(px, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export const moonSoil = {
  /** 1 - на Луне, 0 - в мирном городе: там земля без реголита. */
  on: { value: 0 },
  map: { value: null as THREE.Texture | null },
  /** Куда светит солнце по земле: от него зависит тень в ямках. */
  sun: { value: new THREE.Vector2(0.7, 0.7) },
  /** Включить реголит и запомнить солнце; карта строится при первом включении. */
  update(moon: boolean, sun: THREE.Vector3) {
    this.on.value = moon ? 1 : 0;
    if (moon) this.map.value ??= soilTexture();
    this.sun.value.set(sun.x, sun.z).normalize();
  },
};

/** Вставка в шейдер участков: vGrassPos и vGrassUp объявляет grass.ts. */
export const SOIL_HEAD = `
  uniform float uMoon;
  uniform sampler2D uSoil;
  uniform vec2 uSoilSun;`;
export const SOIL_BODY = `
  if (uMoon > 0.5 && vGrassUp > 0.9 && vGrassPos.y < 0.0025) {
    vec2 s = vGrassPos.xz / ${TILE.toFixed(1)};
    vec4 a = texture2D(uSoil, s), b = texture2D(uSoil, s.yx * 0.31 + 0.37);
    if (vGrassPos.y > -0.02) {
      float lit = dot(a.rg * 2.0 - 1.0, uSoilSun) * 0.62 + dot(b.gr * 2.0 - 1.0, uSoilSun) * 0.5;
      diffuseColor.rgb *= (0.9 + 0.2 * (a.b * 0.5 + b.b * 0.5)) * (1.0 + clamp(lit, -0.6, 0.45));
      // Биомасса пришельцев (единственная такая зелень на земле): кислотные прожилки
      if (diffuseColor.g > diffuseColor.r * 1.45 && diffuseColor.g > diffuseColor.b * 2.4) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.95, 0.09), min(1.0, a.a * 0.45 + b.a * 0.5));
    } else if (vGrassPos.y > -0.2) {
      // Лёд: белые трещины и чуть более тёмная глубина пятнами
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.8 + 0.3 * b.b), vec3(0.93, 0.98, 1.0), a.a * 0.6);
    }
  }`;
