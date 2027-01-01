// Сборщик процедурной геометрии: коробки и двускатные крыши с вершинными цветами
// складываются в один буфер, из которого получается один меш на всю карту.

import * as THREE from 'three';
import type { Model } from './models';
import type { LightAnchor, LightKind } from './nightPlan';

/** Перевод цвета в линейный свет дорогой, а красок в игре немного: считаем каждую один раз. */
const COLORS = new Map<number, THREE.Color>();
function linear(hex: number): THREE.Color {
  let c = COLORS.get(hex);
  if (!c) COLORS.set(hex, c = new THREE.Color(hex));
  return c;
}

export class GeoBuilder {
  /** Огни участка: собираются вместе с геометрией и ночью становятся слоем света. */
  readonly lights: LightAnchor[] = [];
  // Буферы растут вдвое: плотный квартал - больше сотни тысяч вершин, обычные списки на нём тормозят
  private pos = new Float32Array(6144);
  private nrm = new Float32Array(6144);
  private col = new Float32Array(6144);
  /** Сколько чисел занято в каждом буфере. */
  private used = 0;
  private ab = new THREE.Vector3();
  private ad = new THREE.Vector3();

  /** Место ещё под count чисел; возвращает, откуда писать. */
  private take(count: number): number {
    const from = this.used;
    this.used += count;
    if (this.used > this.pos.length) {
      const size = Math.max(this.used, this.pos.length * 2);
      const grow = (old: Float32Array) => { const next = new Float32Array(size); next.set(old); return next; };
      this.pos = grow(this.pos);
      this.nrm = grow(this.nrm);
      this.col = grow(this.col);
    }
    return from;
  }

  /** Якорь огня в мировых координатах: центр, поворот фасада, цвет и размер. */
  light(kind: LightKind, x: number, y: number, z: number, rot: number, seed: number, color: number, w: number, h: number, level = 0) {
    this.lights.push({ kind, x, y, z, rot, seed, color, w, h, level });
  }

  // aoBelow/ao: вершины не выше aoBelow затемняются множителем ao - тень у земли
  private tri(a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, color: number, aoBelow = -Infinity, ao = 1) {
    const n = this.ab.subVectors(b, a).cross(this.ad.subVectors(d, a)).normalize();
    const c = linear(color);
    let at = this.take(9);
    const { pos, nrm, col } = this;
    for (let k = 0; k < 3; k++, at += 3) {
      const p = k === 0 ? a : k === 1 ? b : d;
      const f = p.y <= aoBelow ? ao : 1;
      pos[at] = p.x; pos[at + 1] = p.y; pos[at + 2] = p.z;
      nrm[at] = n.x; nrm[at + 1] = n.y; nrm[at + 2] = n.z;
      col[at] = c.r * f; col[at + 1] = c.g * f; col[at + 2] = c.b * f;
    }
  }

  private quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: number, aoBelow = -Infinity, ao = 1) {
    this.tri(a, b, c, color, aoBelow, ao);
    this.tri(a, c, d, color, aoBelow, ao);
  }

  /** Плоская выпуклая фигура; порядок вершин задаёт лицевую сторону. */
  face(points: THREE.Vector3[], color: number) {
    for (let i = 1; i + 1 < points.length; i++) this.tri(points[0], points[i], points[i + 1], color);
  }

  /** Коробка: центр основания (x, y0, z), размеры, поворот вокруг Y в радианах. */
  box(x: number, y0: number, z: number, sx: number, sy: number, sz: number, color: number, rot = 0, topColor = color) {
    const hx = sx / 2, hz = sz / 2;
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const v = (dx: number, dy: number, dz: number) =>
      new THREE.Vector3(x + dx * cos - dz * sin, y0 + dy, z + dx * sin + dz * cos);
    const p = [
      v(-hx, 0, -hz), v(hx, 0, -hz), v(hx, 0, hz), v(-hx, 0, hz),
      v(-hx, sy, -hz), v(hx, sy, -hz), v(hx, sy, hz), v(-hx, sy, hz),
    ];
    // Низкие плиты (земля, дорога, площадки) без затенения, иначе темнеют швы между клетками
    const ao = sy > 0.1 && y0 >= 0 ? 0.7 : 1;
    this.quad(p[4], p[7], p[6], p[5], topColor); // верх
    this.quad(p[3], p[2], p[6], p[7], color, y0, ao); // +z
    this.quad(p[1], p[0], p[4], p[5], color, y0, ao); // -z
    this.quad(p[2], p[1], p[5], p[6], color, y0, ao); // +x
    this.quad(p[0], p[3], p[7], p[4], color, y0, ao); // -x
  }

  /** Двускатная крыша; конёк вдоль X, либо вдоль Z при alongZ. sx, sz - размеры по осям мира. */
  gable(x: number, y0: number, z: number, sx: number, h: number, sz: number, color: number, gableColor: number, alongZ = false) {
    const hx = sx / 2, hz = sz / 2;
    const v = (dx: number, dy: number, dz: number) => new THREE.Vector3(x + dx, y0 + dy, z + dz);
    if (!alongZ) {
      const a = v(-hx, 0, hz), b = v(hx, 0, hz), c = v(hx, 0, -hz), d = v(-hx, 0, -hz);
      const r1 = v(-hx, h, 0), r2 = v(hx, h, 0);
      this.quad(a, b, r2, r1, color);
      this.quad(c, d, r1, r2, color);
      this.tri(b, c, r2, gableColor);
      this.tri(d, a, r1, gableColor);
    } else {
      const a = v(hx, 0, hz), b = v(hx, 0, -hz), c = v(-hx, 0, -hz), d = v(-hx, 0, hz);
      const r1 = v(0, h, hz), r2 = v(0, h, -hz);
      this.quad(a, b, r2, r1, color);
      this.quad(c, d, r1, r2, color);
      this.tri(b, c, r2, gableColor);
      this.tri(d, a, r1, gableColor);
    }
  }

  /**
   * Цилиндр (или усечённый конус при r1 != r0) вдоль локальной +y от основания, преобразованный матрицей m:
   * сдвиг, поворот, наклон. Грани плоские - в стиле остальной геометрии.
   */
  cylinder(m: THREE.Matrix4, r0: number, h: number, color: number, seg = 10, topColor = color, r1 = r0) {
    const ring = (r: number, y: number) => Array.from({ length: seg }, (_, i) => {
      const a = (i / seg) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).applyMatrix4(m);
    });
    const lo = ring(r0, 0), hi = ring(r1, h);
    const top = new THREE.Vector3(0, h, 0).applyMatrix4(m);
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      this.quad(lo[j], lo[i], hi[i], hi[j], color);
      if (r1 > 0) this.tri(hi[j], hi[i], top, topColor);
    }
  }

  /** Четырёхугольник со своей нормалью в каждой вершине: гладкий бок купола или свода. */
  smoothQuad(p: THREE.Vector3[], n: THREE.Vector3[], color: number, aoBelow = -Infinity, ao = 1) {
    const c = linear(color);
    let at = this.take(18);
    const { pos, nrm, col } = this;
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const f = p[k].y <= aoBelow ? ao : 1;
      pos[at] = p[k].x; pos[at + 1] = p[k].y; pos[at + 2] = p[k].z;
      nrm[at] = n[k].x; nrm[at + 1] = n[k].y; nrm[at + 2] = n[k].z;
      col[at] = c.r * f; col[at + 1] = c.g * f; col[at + 2] = c.b * f;
      at += 3;
    }
  }

  /**
   * Тело вращения вокруг локальной +y: профиль [радиус, высота] снизу вверх, цвет - общий или по поясам.
   * Бока гладкие: круглым выглядит уже при 12 гранях. soft сглаживает и переходы между поясами (купол).
   */
  lathe(m: THREE.Matrix4, profile: readonly (readonly [number, number])[], seg: number, colors: number | readonly number[], soft = false) {
    const bands = profile.length - 1;
    const slope = Array.from({ length: bands }, (_, i) => {
      const dr = profile[i + 1][0] - profile[i][0], dy = profile[i + 1][1] - profile[i][1];
      const l = Math.hypot(dr, dy) || 1;
      return [dy / l, -dr / l];
    });
    const normalAt = (i: number, band: number) => {
      if (!soft) return slope[band];
      const a = slope[Math.max(0, i - 1)], b = slope[Math.min(bands - 1, i)];
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    };
    const point = (i: number, k: number) => {
      const a = (k / seg) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * profile[i][0], profile[i][1], Math.sin(a) * profile[i][0]).applyMatrix4(m);
    };
    const normal = (i: number, band: number, k: number) => {
      const a = (k / seg) * Math.PI * 2, [r, y] = normalAt(i, band);
      return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).transformDirection(m);
    };
    const low = Math.min(point(0, 0).y, point(0, seg / 2).y);
    for (let b = 0; b < bands; b++) {
      const color = typeof colors === 'number' ? colors : colors[b % colors.length];
      for (let k = 0; k < seg; k++) {
        this.smoothQuad([point(b, k + 1), point(b, k), point(b + 1, k), point(b + 1, k + 1)],
          [normal(b, b, k + 1), normal(b, b, k), normal(b + 1, b, k), normal(b + 1, b, k + 1)], color, low + 0.001, 0.75);
      }
    }
  }

  /** Коробка вдоль локальной +y от центра основания, преобразованная матрицей m (наклонные стволы, пусковые). */
  boxM(m: THREE.Matrix4, sx: number, sy: number, sz: number, color: number, topColor = color) {
    const hx = sx / 2, hz = sz / 2;
    const v = (dx: number, dy: number, dz: number) => new THREE.Vector3(dx, dy, dz).applyMatrix4(m);
    const p = [
      v(-hx, 0, -hz), v(hx, 0, -hz), v(hx, 0, hz), v(-hx, 0, hz),
      v(-hx, sy, -hz), v(hx, sy, -hz), v(hx, sy, hz), v(-hx, sy, hz),
    ];
    this.quad(p[4], p[7], p[6], p[5], topColor);
    this.quad(p[3], p[2], p[6], p[7], color);
    this.quad(p[1], p[0], p[4], p[5], color);
    this.quad(p[2], p[1], p[5], p[6], color);
    this.quad(p[0], p[3], p[7], p[4], color);
    this.quad(p[0], p[1], p[2], p[3], color);
  }

  /**
   * Плита-призма по многоугольнику в плане: точки (x, z) в мировых координатах, обход любой,
   * многоугольник может быть вогнутым (тротуар со скруглённым углом). Без дна.
   * heightAt задаёт высоту каждой вершины над y0 для наклонных площадок.
   */
  prism(pts: [number, number][], y0: number, h: number, color: number, topColor = color, heightAt?: (x: number, z: number) => number) {
    let area = 0;
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      area += ax * bz - bx * az;
    }
    // Обход против часовой в (x, z): внешняя нормаль ребра (dx, dz) - (dz, -dx)
    const ring = area > 0 ? pts : [...pts].reverse();
    const top = ring.map(([x, z]) => new THREE.Vector3(x, y0 + (heightAt ? heightAt(x, z) : h), z));
    const faces = THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), []);
    for (const [a, b, c] of faces) {
      // Верх смотрит вверх: порядок вершин по знаку площади треугольника
      const up = (top[c].x - top[a].x) * (top[b].z - top[a].z) - (top[b].x - top[a].x) * (top[c].z - top[a].z) > 0;
      if (up) this.tri(top[a], top[b], top[c], topColor);
      else this.tri(top[a], top[c], top[b], topColor);
    }
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      const [ax, az] = ring[i], [bx, bz] = ring[j];
      this.quad(new THREE.Vector3(bx, y0, bz), new THREE.Vector3(ax, y0, az), top[i], top[j], color);
    }
  }

  /** Готовая модель: точка привязки (x, y0, z), масштаб, поворот вокруг Y - как у box. */
  model(m: Model, x: number, y0: number, z: number, scale: number, rot = 0) {
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const { pos, nrm, col } = m;
    let at = this.take(pos.length);
    const P = this.pos, N = this.nrm;
    this.col.set(col, at);
    for (let i = 0; i < pos.length; i += 3, at += 3) {
      const dx = pos[i] * scale, dz = pos[i + 2] * scale;
      P[at] = x + dx * cos - dz * sin; P[at + 1] = y0 + pos[i + 1] * scale; P[at + 2] = z + dx * sin + dz * cos;
      N[at] = nrm[i] * cos - nrm[i + 2] * sin; N[at + 1] = nrm[i + 1]; N[at + 2] = nrm[i] * sin + nrm[i + 2] * cos;
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, this.used), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm.slice(0, this.used), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, this.used), 3));
    return g;
  }
}
