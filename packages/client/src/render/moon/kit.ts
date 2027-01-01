// Набор деталей лунной колонии: купола, капсулы, своды, иллюминаторы, солнечные панели.
// Оси - как у houseKit: u - вдоль фасада, f - к улице, y - вверх. Детали крупные и цветные:
// город смотрят сверху, мелочь ближе 0.02 клетки не читается и только тратит треугольники.

import * as THREE from 'three';
import type { GeoBuilder } from '../builder';
import { houseKit, type Frame } from '../buildings/parts';
import type { LightKind } from '../nightPlan';

export const C = {
  shell: 0xeceff2, shellWarm: 0xe8e0d2, grey: 0xc2c8cf, steel: 0x8f99a4, dark: 0x56606c, black: 0x2c333c,
  seam: 0xb0b8c1, pad: 0x9aa1a9, padDark: 0x666f79, plate: 0xb9bec4,
  window: 0x35506b, glass: 0x7fb9d2, glassLight: 0xb9e0ec,
  orange: 0xe8833a, teal: 0x2fa79f, blue: 0x4a7bd6, yellow: 0xe9bb45, red: 0xd2513f, violet: 0x8a6fd0, pink: 0xe07aa6,
  solar: 0x24427c, solarLine: 0x86a6d8, foil: 0xd8a845,
  leaf: 0x5f9a4c, leafLight: 0x86b95a, soil: 0x6a4d3a, grow: 0xe58fd0,
  ore: 0x8a5f4c, oreDark: 0x6b4a3e, ice: 0xbfe3f2,
} as const;

export const WARM = 0xffd9a0, WORK = 0xffe2b0, COLD = 0xa8e8ff, BEACON = 0xff4a3a;
/** Цвета жилых кварталов: тёплые, чтобы жильё отличалось от торговли и промзоны сверху. */
export const HOME_ACCENT = [C.orange, 0xd96a4f, C.yellow, 0x5f9fc9] as const;
export const SHOP_ACCENT = [C.teal, C.violet, C.pink, C.blue] as const;

export type Along = 'u' | 'f';

export function moonKit(g: GeoBuilder, o: Frame, u0: number, f0: number, y0: number) {
  const base = houseKit(g, o, u0, f0, y0);
  const [ox, oz] = o.at(u0, f0), [ux, uz] = o.at(u0 + 1, f0), [fx, fz] = o.at(u0, f0 + 1);
  const frame = new THREE.Matrix4().makeBasis(new THREE.Vector3(ux - ox, 0, uz - oz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(fx - ox, 0, fz - oz)).setPosition(ox, y0, oz);
  /** Куда смотрит огонь на стене, повёрнутой на turn от фасада к +u: угол вокруг вертикали в мире. */
  const facing = (turn: number) => Math.atan2((fx - ox) * Math.cos(turn) + (ux - ox) * Math.sin(turn), (fz - oz) * Math.cos(turn) + (uz - oz) * Math.sin(turn));
  /** Матрица точки (u, y, f): поворот вокруг вертикали на turn (от фасада к +u), затем наклон tilt к фасаду. */
  const mat = (u: number, y: number, f: number, turn = 0, tilt = 0) => frame.clone()
    .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, turn, 0, 'YXZ')).setPosition(u, y, f));
  /** Тело вращения с вертикальной осью. */
  const round = (u: number, y: number, f: number, profile: readonly (readonly [number, number])[], color: number | readonly number[], seg = 14, soft = false) =>
    g.lathe(mat(u, y, f), profile, seg, color, soft);
  /** Купол радиуса r и высоты h; цвета поясов - снизу вверх. */
  const dome = (u: number, y: number, f: number, r: number, h: number, color: number | readonly number[], seg = 14, rings = 4) =>
    round(u, y, f, Array.from({ length: rings + 1 }, (_, i) => {
      const a = (i / rings) * (Math.PI / 2);
      return [i === rings ? 0 : Math.cos(a) * r, Math.sin(a) * h] as const;
    }), color, seg, true);
  /** Горизонтальная капсула: ось вдоль u или f, центр (u, y, f), донца - купола цвета cap. */
  const tube = (u: number, y: number, f: number, len: number, r: number, along: Along, color: number, cap = color, seg = 12, bulge = 0.45) => {
    const m = mat(u, y, f).multiply(along === 'u' ? new THREE.Matrix4().makeRotationZ(-Math.PI / 2) : new THREE.Matrix4().makeRotationX(Math.PI / 2));
    const h = len / 2, b = r * bulge;
    g.lathe(m, [[0, -h - b], [r * 0.72, -h - b * 0.7], [r, -h], [r, h], [r * 0.72, h + b * 0.7], [0, h + b]], seg, [cap, cap, color, cap, cap]);
  };
  /** Ангар-свод: цвета поясов от земли до конька, торцы цвета end. squash - высота свода в долях радиуса. */
  const vault = (u: number, y: number, f: number, len: number, r: number, along: Along, colors: readonly number[], end: number, squash = 1) => {
    const n = colors.length * 2;
    const at = (a: number, s: number) => along === 'u'
      ? new THREE.Vector3(u + s * len / 2, y + Math.sin(a) * r * squash, f + Math.cos(a) * r).applyMatrix4(frame)
      : new THREE.Vector3(u - Math.cos(a) * r, y + Math.sin(a) * r * squash, f + s * len / 2).applyMatrix4(frame);
    const nrm = (a: number) => (along === 'u' ? new THREE.Vector3(0, Math.sin(a), Math.cos(a) * squash) : new THREE.Vector3(-Math.cos(a) * squash, Math.sin(a), 0)).transformDirection(frame);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI;
      const color = colors[i < n / 2 ? i : n - 1 - i];
      g.smoothQuad([at(a, -1), at(a, 1), at(b, 1), at(b, -1)], [nrm(a), nrm(a), nrm(b), nrm(b)], color, y0 + y + 0.001, 0.75);
    }
    const arc = (s: number) => Array.from({ length: n + 1 }, (_, i) => at((i / n) * Math.PI, s));
    g.face(arc(1), end);
    g.face(arc(-1).reverse(), end);
  };
  /** Иллюминатор на круглой стене: угол от фасада к +u, r - радиус стены на высоте y. */
  const port = (u: number, y: number, f: number, r: number, turn: number, w: number, h: number, seed: number, rim: number = C.dark, kind: LightKind = 'window', color = WARM, lean = 0) => {
    const du = Math.sin(turn), df = Math.cos(turn);
    const m = mat(u + du * r, y, f + df * r, turn, -lean);
    g.boxM(m, w + 0.024, h + 0.024, 0.03, rim);
    g.boxM(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.012, 0.012)), w, h, 0.02, C.window);
    const [x, z] = o.at(u0 + u + du * (r + 0.035), f0 + f + df * (r + 0.035));
    g.light(kind, x, y0 + y + h / 2 + 0.01, z, facing(turn), seed, color, w, h, 1);
  };
  /** Солнечная панель su x sf на стойке, наклонена к фасаду. */
  const solar = (u: number, y: number, f: number, su: number, sf: number, turn = 0, tilt = 0.45) => {
    const m = mat(u, y, f, turn, tilt);
    g.boxM(m, su, 0.012, sf, C.seam, C.solar);
    const line = (x: number, z: number, sx: number, sz: number) => g.boxM(m.clone().multiply(new THREE.Matrix4().makeTranslation(x, 0.012, z)), sx, 0.003, sz, C.solarLine);
    line(0, 0, su, 0.008);
    const n = Math.max(1, Math.round(su / 0.14));
    for (let i = 1; i < n; i++) line(-su / 2 + (su * i) / n, 0, 0.008, sf);
  };
  /** Тарелка связи на мачте. */
  const dish = (u: number, y: number, f: number, r: number, mast: number, turn = 0.5) => {
    base.box(u, y, f, 0.02, mast, 0.02, C.steel);
    const m = mat(u, y + mast, f, turn, 0.9);
    g.lathe(m, [[0.01, 0], [r, r * 0.35]], 10, C.shell);
    g.lathe(m, [[r, r * 0.35 - 0.001], [0, 0.012]], 10, C.grey);
    g.boxM(m, 0.01, r * 0.7, 0.01, C.orange);
  };
  const lamp = (kind: LightKind, u: number, y: number, f: number, seed: number, color: number, w = 0.05, h = 0.05, level = 1, turn = 0) => {
    const [x, z] = o.at(u0 + u, f0 + f);
    g.light(kind, x, y0 + y, z, facing(turn), seed, color, w, h, level);
  };
  /** Контейнер с рёбрами и торцевыми замками. */
  const container = (u: number, y: number, f: number, color: number, along: Along = 'u', len = 0.3) => {
    const s = (a: number, b: number) => (along === 'u' ? [a, b] : [b, a]) as [number, number];
    const [su, sf] = s(len, 0.13);
    base.box(u, y, f, su, 0.13, sf, color);
    for (const k of [-1, 0, 1]) {
      const [ku, kf] = s(k * len * 0.32, 0), [wu, wf] = s(0.018, 0.144);
      base.box(u + ku, y + 0.004, f + kf, wu, 0.128, wf, C.grey);
    }
  };
  /** Балка толщиной t между двумя точками: опора, раскос, рукав. */
  const strut = (u1: number, y1: number, f1: number, u2: number, y2: number, f2: number, t: number, color: number) => {
    const d = new THREE.Vector3(u2 - u1, y2 - y1, f2 - f1), len = d.length();
    const turn = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).setPosition(u1, y1, f1);
    g.boxM(frame.clone().multiply(turn), t, len, t, color);
  };
  /** Шар с центром на высоте y. */
  const ball = (u: number, y: number, f: number, r: number, color: number | readonly number[], seg = 14) =>
    round(u, y, f, Array.from({ length: 7 }, (_, i) => { const a = (i / 6 - 0.5) * Math.PI; return [i % 6 ? Math.cos(a) * r : 0, Math.sin(a) * r] as const; }), color, seg, true);
  /** Луноход: рама, кабина со стеклом, шесть колёс. */
  const rover = (u: number, y: number, f: number, turn: number, color: number) => {
    const put = (x: number, h: number, z: number, sx: number, sy: number, sz: number, c: number, top = c) => g.boxM(mat(u, y, f, turn).multiply(new THREE.Matrix4().makeTranslation(x, h, z)), sx, sy, sz, c, top);
    for (const x of [-0.065, 0.065]) for (const z of [-0.08, 0, 0.08]) put(x, 0, z, 0.03, 0.05, 0.055, C.black);
    put(0, 0.035, 0, 0.11, 0.035, 0.24, C.steel);
    put(0, 0.07, 0.06, 0.11, 0.07, 0.1, color, C.shell);
    put(0, 0.085, 0.108, 0.09, 0.04, 0.008, C.window);
    put(0, 0.07, -0.06, 0.1, 0.03, 0.11, C.grey);
  };
  /** Плита участка: светлая площадка с тёмной кромкой. */
  const plate = (su = 0.94, sf = 0.94, u = 0, f = 0, color: number = C.plate) => {
    base.box(u, 0, f, su, 0.022, sf, C.steel, color);
    return 0.022;
  };
  /** Наклон вокруг оси вглубь участка: скат, открытый вбок. */
  const tiltF = (a: number) => new THREE.Matrix4().makeRotationZ(a);
  const inverse = frame.clone().invert();
  /** Точка детали с матрицей m в осях участка - чтобы вести к ней балку. */
  const tip = (m: THREE.Matrix4, x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(m).applyMatrix4(inverse).toArray();
  return { ...base, g, mat, tiltF, tip, round, dome, tube, vault, port, solar, dish, lamp, container, strut, ball, rover, plate };
}

export type MoonKit = ReturnType<typeof moonKit>;
