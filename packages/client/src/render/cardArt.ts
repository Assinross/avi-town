// Снимки для карт и кнопок стройки: те же рецепты, что стоят на карте города, а приказам и законам -
// маленькие сценки из того же набора деталей. Рисуются один раз за запуск, по одной за кадр,
// своим небольшим WebGL, который потом закрывается. Пока снимка нет, на карте прежний значок.

import * as THREE from 'three';
import { CARDS, EVENTS } from '@avi/data';
import { GeoBuilder } from './builder';
import { brickHouse, cottageHouse, shopHouse, twoStoreyHouse } from './buildings';
import type { Frame } from './buildings/parts';
import { roundTree } from './streets';
import { moonBuilding } from './cityMesh';
import { alienGrowth, alienHive, alienSpire, moonCrater, moonFarm, moonHome, moonIndustry, moonPeak, moonShop, moonTower } from './moon';
import { C, moonKit, type MoonKit } from './moon/kit';
import { roverApc } from './moon/squad';
import { cardArt } from '../ui/store';

/** Размер снимка: кадр шире, чем выше, - модель занимает карту целиком. */
const W = 276, H = 204;
const O: Frame = { at: (u, f) => [u, f], rot: 0 };
type Recipe = (g: GeoBuilder, k: MoonKit) => void;

const flag = (k: MoonKit, u: number, f: number, h: number, color: number) => {
  k.box(u, 0.02, f, 0.03, h, 0.03, C.steel);
  k.box(u + 0.15, 0.02 + h - 0.2, f, 0.28, 0.19, 0.02, color);
  k.box(u + 0.15, 0.02 + h - 0.125, f, 0.285, 0.04, 0.024, C.shell);
};
const coins = (k: MoonKit, u: number, f: number, n: number, y = 0.022) => {
  for (let i = 0; i < n; i++) k.round(u + Math.sin(i * 2.3 + u) * 0.012, y + i * 0.045, f, [[0.115, 0], [0.115, 0.036], [0.085, 0.037], [0.085, 0.03], [0, 0.03]], [C.foil, C.yellow, C.foil, C.yellow], 16);
};
const crystal = (k: MoonKit, u: number, f: number, r: number, h: number, color: number, top: number) => k.round(u, 0.02, f, [[r * 0.7, 0], [r, h * 0.55], [0, h]], [color, top], 6);
const crater = (k: MoonKit) => k.round(0, 0, 0, [[0.52, 0], [0.5, 0.03], [0, 0.031]], [C.padDark, C.pad], 20);

const SCENES: Record<string, Recipe> = {
  zoneR: (g) => moonHome(g, O, 0),
  zoneC: (g) => moonShop(g, O, 0),
  zoneI: (g) => moonIndustry(g, O, 2, 3),
  zoneA: (g) => moonFarm(g, O, 1, 2),
  grant: (_, k) => { crater(k); k.container(-0.12, 0.022, -0.16, C.blue, 'u', 0.44); k.container(-0.08, 0.155, -0.16, C.orange, 'u', 0.36); coins(k, 0.24, 0.1, 6); coins(k, 0, 0.22, 4); coins(k, 0.3, -0.16, 3); },
  loan: (_, k) => {
    k.plate();
    k.box(0, 0.022, -0.02, 0.76, 0.06, 0.56, C.grey);
    k.box(0, 0.08, -0.06, 0.6, 0.34, 0.38, C.shell);
    for (const u of [-0.27, -0.09, 0.09, 0.27]) k.round(u, 0.08, 0.2, [[0.04, 0], [0.034, 0.34], [0, 0.34]], C.shell, 10);
    k.box(0, 0.42, 0, 0.74, 0.06, 0.52, C.foil);
    k.dome(0, 0.48, -0.03, 0.2, 0.17, [C.blue, C.blue, C.glassLight]);
    k.box(0, 0.08, 0.135, 0.13, 0.22, 0.02, C.window);
    coins(k, 0.34, 0.36, 3);
  },
  shield: (g, k) => {
    moonHome(g, O, 0);
    const r = 0.56;
    for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) {
      const p = (jj: number): [number, number, number] => { const a = (jj / 4) * Math.PI / 2, t = (i / 10) * Math.PI * 2; return [Math.sin(t) * Math.cos(a) * r, 0.02 + Math.sin(a) * r, Math.cos(t) * Math.cos(a) * r]; };
      k.strut(...p(j), ...p(j + 1), 0.016, 0x59c8f0);
      const a = (j / 4) * Math.PI / 2, t = ((i + 1) / 10) * Math.PI * 2;
      k.strut(...p(j), Math.sin(t) * Math.cos(a) * r, 0.02 + Math.sin(a) * r, Math.cos(t) * Math.cos(a) * r, 0.016, 0x9be4ff);
    }
  },
  decoy: (_, k) => {
    crater(k);
    for (const t of [0, 2.1, 4.2]) k.strut(Math.sin(t) * 0.26, 0.02, Math.cos(t) * 0.26, 0, 0.44, 0, 0.035, C.steel);
    k.box(0, 0.2, 0, 0.16, 0.14, 0.16, C.dark);
    k.ball(0, 0.56, 0, 0.13, [C.red, C.red, C.orange, C.yellow, C.yellow, C.yellow]);
    for (const [r, y] of [[0.24, 0.52], [0.34, 0.6]]) k.round(0, y, 0, [[r, 0], [r + 0.022, 0.012], [r, 0.024], [r - 0.012, 0.012], [r, 0]], 0xff8a5c, 24);
  },
  scouts: (_, k) => { crater(k); k.rover(-0.12, 0.03, 0.1, 0.6, C.orange); k.rover(0.2, 0.03, -0.08, 0.6, C.blue); flag(k, -0.2, -0.2, 0.58, C.orange); },
  homestead: (_, k) => {
    crater(k);
    const tent = (u: number, f: number, r: number, a: number, b: number) => {
      for (let i = 0; i < 4; i++) k.round(u, 0.02 + i * 0.045, f, [[r, 0], [r, 0.045]], i % 2 ? b : a, 12);
      k.round(u, 0.2, f, [[r * 1.15, 0], [r * 0.75, r * 0.4], [r * 0.35, r * 0.85], [0, r * 1.3]], [a, b, a], 12);
      k.box(u, 0.2 + r * 1.25, f, 0.014, 0.12, 0.014, C.steel); k.box(u + 0.045, 0.27 + r * 1.25, f, 0.08, 0.05, 0.012, C.yellow);
    };
    tent(-0.17, -0.1, 0.2, C.red, C.shell); tent(0.22, 0.02, 0.15, C.teal, C.shell);
    k.box(-0.02, 0.02, 0.28, 0.26, 0.1, 0.1, C.soil, ); for (const u of [-0.1, -0.02, 0.06]) k.ball(u, 0.15, 0.28, 0.036, C.orange, 8);
  },
  frontier: (_, k) => { crater(k); k.round(-0.22, 0.01, 0.16, [[0.17, 0], [0.13, 0.06], [0.1, 0.02], [0, 0.02]], [C.grey, C.dark, C.padDark], 14); flag(k, 0, -0.06, 0.74, C.blue); k.rover(0.27, 0.03, 0.14, 0.5, C.shell); },
  compact: (g) => moonTower(g, O, 2),
  trade: (_, k) => {
    crater(k);
    k.round(0, 0.02, 0, [[0.2, 0], [0.17, 0.05], [0.04, 0.07], [0.03, 0.56], [0, 0.6]], [C.dark, C.steel, C.steel, C.foil], 14);
    k.strut(-0.34, 0.46, 0, 0.34, 0.58, 0, 0.035, C.foil);
    for (const [u, y] of [[-0.34, 0.22], [0.34, 0.34]] as const) {
      for (const e of [-0.1, 0.1]) k.strut(u + e, y, 0, u, y + 0.24, 0, 0.01, C.steel);
      k.round(u, y - 0.05, 0, [[0, 0], [0.1, 0.02], [0.14, 0.06], [0, 0.055]], [C.foil, C.yellow, C.foil], 14);
    }
    k.round(-0.34, 0.225, 0, [[0.07, 0], [0.07, 0.07], [0, 0.07]], C.yellow, 12); k.box(0.34, 0.345, 0, 0.1, 0.08, 0.1, C.teal);
  },
  war_economy: (g, k) => { moonIndustry(g, O, 2, 1); k.container(0.16, 0.022, 0.36, 0x6d7f5a, 'u', 0.34); },
  fortress: (_, k) => {
    k.round(0, 0, 0, [[0.5, 0], [0.48, 0.04], [0, 0.041]], [C.dark, C.pad], 8);
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2, b = (i / 8) * Math.PI * 2;
      k.g.boxM(k.mat(Math.sin(a) * 0.4, 0.04, Math.cos(a) * 0.4, a), 0.3, 0.2, 0.06, C.grey, C.shell);
      k.g.boxM(k.mat(Math.sin(a) * 0.432, 0.11, Math.cos(a) * 0.432, a), 0.3, 0.035, 0.012, C.blue);
      k.round(Math.sin(b) * 0.43, 0.03, Math.cos(b) * 0.43, [[0.06, 0], [0.055, 0.27], [0, 0.31]], [C.shell, C.orange], 8);
    }
    k.round(0, 0.04, 0, [[0.16, 0], [0.13, 0.28], [0.18, 0.3], [0.18, 0.37], [0, 0.45]], [C.shell, C.dark, C.window, C.blue], 12);
  },
  ice_export: (_, k) => { crater(k); k.container(-0.1, 0.022, -0.18, C.teal, 'u', 0.5); crystal(k, 0.2, 0.08, 0.12, 0.5, C.ice, 0xe9f8ff); crystal(k, 0.02, 0.2, 0.09, 0.32, 0x9fd3ea, C.ice); crystal(k, 0.33, -0.1, 0.08, 0.3, 0x9fd3ea, C.ice); },
  ore_cartel: (_, k) => {
    crater(k);
    for (const f of [-0.12, 0.12]) k.box(0, 0.03, f, 0.9, 0.02, 0.025, C.steel);
    for (const u of [-0.36, -0.12, 0.12, 0.36]) k.box(u, 0.022, 0, 0.06, 0.015, 0.36, C.soil);
    for (const u of [-0.17, 0.17]) for (const f of [-0.14, 0.14]) k.box(u, 0.05, f, 0.1, 0.09, 0.03, C.black);
    k.box(0, 0.1, 0, 0.5, 0.2, 0.3, C.orange, C.dark);
    k.box(0, 0.19, 0, 0.53, 0.04, 0.33, C.steel);
    for (const [u, f, r] of [[-0.14, 0.02, 0.12], [0.05, -0.05, 0.13], [0.16, 0.06, 0.1], [-0.02, 0.09, 0.09]] as const) k.ball(u, 0.31, f, r, [C.oreDark, C.oreDark, C.oreDark, C.ore, C.ore, 0xb98a6a], 6);
  },
  solar_grid: (_, k) => { crater(k); for (const [u, f] of [[-0.24, -0.16], [0.22, -0.16], [0, 0.18]]) { k.box(u, 0.02, f, 0.04, 0.2, 0.04, C.steel); k.solar(u, 0.22, f, 0.42, 0.28); } },
  hydroponics: (g) => moonFarm(g, O, 2, 1),
  ev_meteor: (_, k) => {
    k.round(0, 0, 0, [[0.56, 0], [0.48, 0.09], [0.4, 0.13], [0.3, 0.07], [0, 0.03]], [C.pad, C.grey, C.pad, C.padDark], 18);
    k.ball(0.02, 0.17, 0, 0.19, [C.oreDark, 0xe2622c, C.oreDark, C.oreDark, C.ore, C.ore], 7);
    for (const [u, f, r] of [[-0.3, 0.3, 0.06], [0.36, 0.2, 0.045], [0.3, -0.3, 0.05]] as const) k.ball(u, 0.12, f, r, C.ore, 5);
    k.rover(-0.42, 0.02, -0.28, 2.2, C.orange);
  },
  ev_probe: (_, k) => {
    crater(k);
    k.round(0, 0.3, 0, [[0, -0.1], [0.22, -0.02], [0.34, 0.05], [0.2, 0.12], [0.13, 0.13]], [0x5d437e, 0x7c5aa4, 0xb6f23c, 0x7c5aa4], 14);
    k.dome(0, 0.43, 0, 0.14, 0.13, [0xb6f23c, 0xd6ff7a]);
    for (const t of [0.4, 2.5, 4.6]) k.strut(Math.sin(t) * 0.36, 0.02, Math.cos(t) * 0.36, Math.sin(t) * 0.16, 0.3, Math.cos(t) * 0.16, 0.03, 0x5d437e);
  },
  ev_trader: (g, k) => {
    crater(k);
    k.container(-0.24, 0.022, -0.2, C.violet, 'u', 0.36); k.container(-0.24, 0.155, -0.2, C.yellow, 'u', 0.32);
    k.rover(0.14, 0.03, 0.08, 0.7, C.pink);
    for (const [u, c] of [[-0.3, C.red], [-0.18, C.teal], [-0.06, C.yellow]] as const) k.box(u, 0.022, 0.2, 0.09, 0.09, 0.09, c);
    k.box(0.3, 0.02, -0.24, 0.02, 0.5, 0.02, C.steel); k.box(0.3, 0.4, -0.24, 0.24, 0.13, 0.02, C.pink, C.shell);
    moonCrater(g, 7, -0.36, 0.1);
  },
  ev_alien: (g) => alienSpire(g, 0, 0, 3),
  decoder: (_, k) => { crater(k); crystal(k, -0.18, 0.06, 0.13, 0.56, C.violet, 0xc4b0ff); crystal(k, -0.34, 0.16, 0.07, 0.26, 0x7459c0, C.violet); k.dish(0.2, 0.02, 0, 0.24, 0.3, -0.5); k.box(0.2, 0.02, 0, 0.14, 0.12, 0.14, C.shell); },
};

/** Что снимать: все карты плюс кнопки зон, реактора и ледовой станции. */
function recipe(id: string): THREE.BufferGeometry {
  if (id === 'troops') return roverApc(0);
  const g = new GeoBuilder();
  const scene = SCENES[id];
  if (scene) scene(g, moonKit(g, O, 0, 0, 0)); else moonBuilding(g, id, O, 1, 0, 0);
  return g.build();
}

/** Маленькая фотостудия: свой WebGL, свет сверху и спереди, кадр точно по модели. */
function studio(w: number, h: number) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(w, h, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  const sun = new THREE.DirectionalLight(0xfff0da, 3.2);
  sun.position.set(0.3, 1.5, 1.6);
  scene.add(new THREE.HemisphereLight(0xdfe9ff, 0xb9b2ac, 1.9), sun);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true }), p = new THREE.Vector3();
  camera.position.set(16, 16, 22);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return {
    shoot(geometry: THREE.BufferGeometry): string {
      const mesh = new THREE.Mesh(geometry, material);
      scene.add(mesh);
      // Границы кадра - по вершинам в осях камеры
      const box = new THREE.Box3(), pos = geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) box.expandByPoint(p.fromBufferAttribute(pos, i).applyMatrix4(camera.matrixWorldInverse));
      const hy = Math.max((box.max.x - box.min.x) * h / w, box.max.y - box.min.y) / 2 * 1.04, hx = hy * w / h;
      const x = (box.max.x + box.min.x) / 2, y = (box.max.y + box.min.y) / 2;
      Object.assign(camera, { left: x - hx, right: x + hx, top: y + hy, bottom: y - hy });
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      scene.remove(mesh);
      geometry.dispose();
      return renderer.domElement.toDataURL('image/png');
    },
    close() {
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

let started = false;
export function shootCardArt() {
  if (started) return;
  started = true;
  const ids = ['zoneR', 'zoneC', 'zoneI', 'zoneA', 'plant', 'pump', ...new Set([...CARDS.map((c) => c.id), ...EVENTS.map((e) => e.art)])];
  const room = studio(W, H), out: Record<string, string> = {};
  const next = () => {
    const id = ids.shift();
    if (id) { out[id] = room.shoot(recipe(id)); requestAnimationFrame(next); return; }
    cardArt.value = { ...cardArt.value, ...out };
    room.close();
  };
  requestAnimationFrame(next);
}

const shift = (u0: number, f0: number): Frame => ({ at: (u, f) => [u0 + u, f0 + f], rot: 0 });

/** Картинки стартового экрана: база на Луне рядом с землёй пришельцев и мирный посёлок. */
export function shootModeArt() {
  if (cardArt.value.mode_colony) return;
  const moon = new GeoBuilder();
  moon.box(0, -0.25, 0, 7, 0.25, 3.6, 0x8d8a8c, 0, 0xb3b0ac);
  moon.box(2.6, -0.24, 0, 1.84, 0.26, 3.62, 0x4a6634, 0, 0x6c8f3f);
  moonBuilding(moon, 'bunker', shift(-0.7, -0.5), 1, -0.7, -0.5);
  moonHome(moon, shift(-2.3, -1), 0);
  moonHome(moon, shift(-2.4, 0.2), 5);
  moonFarm(moon, shift(-2.2, 1.25), 1, 2);
  moonShop(moon, shift(-1, 1.2), 0);
  moonBuilding(moon, 'aa_avalanche', shift(0.9, 1), 1, 0.9, 1);
  moonCrater(moon, 7, 0.95, -1.2);
  moonCrater(moon, 12, 0.1, 1.35);
  for (const [v, x, z] of [[3, 1.45, -1.35], [5, 1.55, -0.55], [9, 1.5, 1.5]]) moonPeak(moon, v, x, z, true);
  alienSpire(moon, 2.6, -0.5, 3);
  for (const [v, x, z] of [[0, 2.1, 0.9], [3, 2.9, 1.1], [6, 3.2, 0.5], [9, 3.1, -1.4], [12, 2.2, -1.4]]) alienGrowth(moon, v, x, z);
  const town = new GeoBuilder();
  town.box(0, -0.25, 0, 7, 0.25, 3.6, 0x7a5c40, 0, 0x8fae5c);
  town.box(0, 0, 1, 7, 0.02, 0.62, 0x4a4d55);
  for (let i = -6; i <= 6; i++) town.box(i * 0.52, 0.02, 1, 0.24, 0.004, 0.03, 0xf1e6c0);
  cottageHouse(town, shift(-2.8, 0), 4, 0, 0, 0, 0.62, 0.52);
  twoStoreyHouse(town, shift(-1.7, 0), 2, 0, 0, 0, 0.72, 0.58);
  brickHouse(town, shift(-0.3, -0.1), 1, 0, 0, 0, 1.25, 0.8);
  shopHouse(town, shift(1.2, 0.05), 3, 0, 0, 0, 0.95, 0.66, 2, 0xe6d3b4, 0x2f8f83);
  twoStoreyHouse(town, shift(2.5, 0), 5, 0, 0, 0, 0.72, 0.58);
  for (const [x, z, k] of [[-3.1, -1.2, 2.3], [-2.2, -1.3, 1.9], [-1.2, -1.2, 2.5], [0.7, -1.3, 2.2], [1.8, -1.2, 2.6], [3, -1.1, 2.1], [-2.2, 0.35, 1.5], [1.9, 0.35, 1.5], [3.2, 0.3, 1.6]]) roundTree(town, [x, z], 0, x * 7 + 30, k);
  const room = studio(720, 400);
  cardArt.value = { ...cardArt.value, mode_colony: room.shoot(moon.build()), mode_peaceful: room.shoot(town.build()) };
  room.close();
}

/** Картинка итога: праздник у космопорта или улей на месте базы. */
export function shootEndArt(win: boolean) {
  const id = win ? 'end_win' : 'end_loss';
  if (cardArt.value[id]) return;
  const g = new GeoBuilder(), k = moonKit(g, O, 0, 0, 0);
  if (win) {
    g.box(0, -0.25, 0, 6.4, 0.25, 3.4, 0x8d8a8c, 0, 0xb3b0ac);
    moonBuilding(g, 'bunker', shift(-1, -1), 1, -1, -1);
    for (const [x, z, v] of [[-2.6, -1, 0], [-2.6, 0.1, 5], [2.6, -1, 2], [2.6, 0.1, 7]]) moonHome(g, shift(x, z), v);
    moonShop(g, shift(-2.5, 1.15), 0);
    moonFarm(g, shift(2.5, 1.15), 1, 2);
    moonBuilding(g, 'aa_avalanche', shift(1.2, -1), 1, 1.2, -1);
    for (const [u, c] of [[-1.35, C.orange], [-0.45, C.teal], [0.45, C.yellow], [1.35, C.pink]] as const) flag(k, u, 1.15, 0.95, c);
    k.rover(0, 0.02, 0.9, 1.5, C.orange);
  } else {
    g.box(0, -0.25, 0, 6.4, 0.25, 3.8, 0x3d5430, 0, 0x6c8f3f);
    alienHive(g, 0, -0.2);
    alienSpire(g, -2.3, -0.7, 3);
    alienSpire(g, 2.3, -0.8, 5);
    for (const [v, x, z] of [[0, -1.6, 1.1], [3, 1.7, 1.2], [6, 2.7, 0.6], [9, -2.7, 0.7], [12, 0.9, 1.5]]) alienGrowth(g, v, x, z);
    k.container(-0.6, 0.01, 1.5, C.orange, 'u', 0.5);
    k.strut(0.2, 0, 1.55, 0.5, 0.5, 1.45, 0.035, C.steel);
    moonPeak(g, 3, -2.9, -1.5, true);
  }
  const room = studio(960, 420);
  cardArt.value = { ...cardArt.value, [id]: room.shoot(g.build()) };
  room.close();
}
