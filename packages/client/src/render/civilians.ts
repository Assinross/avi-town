// Мирные жители на улицах: Quaternius Ultimate Modular Men Pack и Women Pack (CC0).
// Источник, лицензия и состав - public/models/civilians/README.md.
// У каждой модели один общий скелет и 24 анимации (Idle, Walk, Run, Interact, HitReceive,
// Death и другие); рост нормализуется по скелету до городского масштаба.

import * as THREE from 'three';
import { createSkinned, loadSkinnedTemplate, type SkinnedHandle, type SkinnedTemplate } from './skinnedModel';

export type CivilianName = 'casual' | 'hoodie' | 'worker' | 'farmer' | 'businessman' | 'woman' | 'suit';

export const CIVILIAN_NAMES: readonly CivilianName[] = ['casual', 'hoodie', 'worker', 'farmer', 'businessman', 'woman', 'suit'];

/** Рост взрослого жителя в клетках города. Длина легковой машины - около 0.25 клетки. */
export const CIVILIAN_HEIGHT = 0.11;

const DIR = `${import.meta.env.BASE_URL}models/civilians/`;

const TEMPLATES = new Map<CivilianName, SkinnedTemplate>();

export async function loadCivilians() {
  await Promise.all(CIVILIAN_NAMES.map(async (name) => {
    TEMPLATES.set(name, await loadSkinnedTemplate(DIR + name + '.glb', CIVILIAN_HEIGHT));
  }));
}

/** На Луне жители ходят в скафандрах: те же модели и анимации, другая раскраска и шлем. */
let suits = false;
export function setSpacesuits(on: boolean) {
  suits = on;
}

const ACCENT: Record<CivilianName, number> = {
  casual: 0xe8833a, hoodie: 0x4a7bd6, worker: 0xe9bb45, farmer: 0x5f9a4c, businessman: 0x2fa79f, woman: 0xe07aa6, suit: 0x8a6fd0,
};
const SUITS = new Map<CivilianName, THREE.BufferGeometry>();

/** Раскраска тела: светлый костюм, цветные вставки вместо самого частого цвета одежды; шлем с визором на кости головы. */
function suitGeometry(name: CivilianName, mesh: THREE.SkinnedMesh): THREE.BufferGeometry {
  const src = mesh.geometry;
  const col = src.attributes.color, pos = src.attributes.position, joint = src.attributes.skinIndex, weight = src.attributes.skinWeight;
  const key = (i: number) => `${col.getX(i).toFixed(2)},${col.getY(i).toFixed(2)},${col.getZ(i).toFixed(2)}`;
  const count = new Map<string, number>();
  for (let i = 0; i < col.count; i++) count.set(key(i), (count.get(key(i)) ?? 0) + 1);
  const common = [...count].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const white = new THREE.Color(0xeef1f4), grey = new THREE.Color(0x8f99a4), accent = new THREE.Color(ACCENT[name]), visor = new THREE.Color(0x2c4a66);
  const head = mesh.skeleton.bones.findIndex((b) => /head/i.test(b.name));
  const box = new THREE.Box3(), v = new THREE.Vector3();
  const colors: number[] = [];
  for (let i = 0; i < col.count; i++) {
    const k = key(i);
    const c = k === common[1] ? accent : k === common[3] ? grey : white;
    colors.push(c.r, c.g, c.b);
    for (let n = 0; n < 4; n++) if (joint.getComponent(i, n) === head && weight.getComponent(i, n) > 0.6) box.expandByPoint(v.fromBufferAttribute(pos, i));
  }
  const out = new THREE.BufferGeometry();
  const join = (attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, extra: ArrayLike<number>, size: number, Type: typeof Float32Array | typeof Uint16Array) => {
    const a = new Type(attr.count * size + extra.length);
    for (let i = 0; i < attr.count; i++) for (let n = 0; n < size; n++) a[i * size + n] = attr.getComponent(i, n);
    a.set(extra, attr.count * size);
    return new THREE.BufferAttribute(a, size);
  };
  const helmet = new THREE.SphereGeometry(1, 10, 7);
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  const r = head < 0 || box.isEmpty() ? 0 : Math.max(size.x, size.y, size.z) * 0.62;
  const hp: number[] = [], hc: number[] = [], hj: number[] = [], hw: number[] = [];
  const hn = helmet.attributes.normal;
  // Вперёд у моделей смотрит +z после поворота тела; визор - там, где лицо: ищем его по самой выступающей стороне головы
  for (let i = 0; i < hn.count; i++) {
    v.fromBufferAttribute(hn, i);
    hp.push(center.x + v.x * r, center.y + v.y * r, center.z + v.z * r);
    const c = v.z > 0.45 && Math.abs(v.y) < 0.62 ? visor : white;
    hc.push(c.r, c.g, c.b);
    hj.push(Math.max(0, head), 0, 0, 0);
    hw.push(1, 0, 0, 0);
  }
  out.setAttribute('position', join(pos, hp, 3, Float32Array));
  out.setAttribute('normal', join(src.attributes.normal, hn.array, 3, Float32Array));
  out.setAttribute('color', new THREE.Float32BufferAttribute([...colors, ...hc], 3));
  out.setAttribute('skinIndex', join(joint, hj, 4, Uint16Array));
  out.setAttribute('skinWeight', join(weight, hw, 4, Float32Array));
  out.setIndex([...Array.from(src.index!.array), ...Array.from(helmet.index!.array, (n) => n + pos.count)]);
  return out;
}

/** Клон модели жителя со своим микшером; null - модели нет (житель не рисуется). */
export function createCivilian(name: CivilianName): SkinnedHandle | null {
  const template = TEMPLATES.get(name);
  const body = template ? createSkinned(template) : null;
  if (body && suits) body.object.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    if (!SUITS.has(name)) SUITS.set(name, suitGeometry(name, mesh));
    mesh.geometry = SUITS.get(name)!;
  });
  return body;
}
