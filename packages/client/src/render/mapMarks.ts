// Простые пометки на карте: линия со стрелкой (кто куда идёт) и подпись на плашке.
import * as THREE from 'three';

export type Point = { x: number; z: number };

const WIDTH = 0.3, HEAD = 0.95, EDGE = 0.09;
const MAX_VERTICES = 24000;

/** Все линии слоя одной сеткой: begin(), сколько нужно add(), end(). */
export class Arrows {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private pos = new Float32Array(MAX_VERTICES * 3);
  private col = new Float32Array(MAX_VERTICES * 3);
  private n = 0;
  private tint = new THREE.Color();
  private white = new THREE.Color(0xffffff);

  constructor(private y: number) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.userData.noOutline = true;
  }

  begin() { this.n = 0; }

  private vertex(x: number, z: number, c: THREE.Color) {
    this.pos.set([x, this.y, z], this.n * 3);
    this.col.set([c.r, c.g, c.b], this.n * 3);
    this.n++;
  }

  /** Линия по точкам от доли from до to (в точках пути); head - со стрелкой на конце. */
  add(points: Point[], from: number, to: number, color: number, head = true) {
    const end = Math.min(points.length - 1, to);
    if (end - from < 0.15) return;
    const at = (s: number): Point => {
      const i = Math.min(points.length - 1, Math.floor(s)), q = points[Math.min(points.length - 1, i + 1)], p = points[i];
      return { x: p.x + (q.x - p.x) * (s - i), z: p.z + (q.z - p.z) * (s - i) };
    };
    // Стрелка занимает конец линии, поэтому сама линия чуть короче
    const stop = head ? Math.max(from, end - HEAD) : end;
    const line: Point[] = [at(from)];
    for (let i = Math.floor(from) + 1; i < stop; i++) line.push(points[i]);
    line.push(at(stop));
    this.tint.setHex(color);
    const tip = at(end), neck = line[line.length - 1];
    const dx = tip.x - neck.x, dz = tip.z - neck.z, len = Math.hypot(dx, dz) || 1;
    // Сначала белая кайма, потом цвет: линия читается и днём, и ночью
    for (const [c, grow] of [[this.white, EDGE], [this.tint, 0]] as const) {
      const half = WIDTH / 2 + grow;
      const sides = line.map((p, i) => {
        const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
        const ux = b.x - a.x, uz = b.z - a.z, l = Math.hypot(ux, uz) || 1;
        return [p.x - (uz / l) * half, p.z + (ux / l) * half, p.x + (uz / l) * half, p.z - (ux / l) * half];
      });
      if (this.n + sides.length * 6 + 3 > MAX_VERTICES) return;
      for (let i = 1; i < sides.length; i++) {
        const a = sides[i - 1], b = sides[i];
        this.vertex(a[0], a[1], c); this.vertex(a[2], a[3], c); this.vertex(b[0], b[1], c);
        this.vertex(a[2], a[3], c); this.vertex(b[2], b[3], c); this.vertex(b[0], b[1], c);
      }
      if (head) {
        const ux = dx / len, uz = dz / len, w = 0.45 + grow * 1.7, back = grow, front = grow * 2;
        this.vertex(neck.x - ux * back - uz * w, neck.z - uz * back + ux * w, c);
        this.vertex(neck.x - ux * back + uz * w, neck.z - uz * back - ux * w, c);
        this.vertex(tip.x + ux * front, tip.z + uz * front, c);
      }
    }
  }

  end() {
    const g = this.mesh.geometry;
    g.setDrawRange(0, this.n);
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
    this.mesh.visible = this.n > 0;
  }
}

const LABEL_W = 640, LABEL_H = 72;
/** Плашка с текстом над картой; размер по высоте - LABEL_SIZE клеток. */
export const LABEL_SIZE = 0.72;

export function createLabel(): THREE.Sprite {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true }));
  sprite.renderOrder = 5;
  sprite.userData.noOutline = true;
  scaleLabel(sprite, 1);
  return sprite;
}

export function scaleLabel(sprite: THREE.Sprite, k: number) {
  sprite.scale.set((LABEL_SIZE * k * LABEL_W) / LABEL_H, LABEL_SIZE * k, 1);
}

/** Перерисовать плашку; одинаковый текст повторно не рисуется. */
export function drawLabel(sprite: THREE.Sprite, text: string, color: string) {
  if (sprite.userData.text === text + color) return;
  sprite.userData.text = text + color;
  const canvas = document.createElement('canvas');
  canvas.width = LABEL_W;
  canvas.height = LABEL_H;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '500 36px Rubik, system-ui, sans-serif';
  const width = Math.min(LABEL_W - 8, ctx.measureText(text).width + 40);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect((LABEL_W - width) / 2, 5, width, 62, 22);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, LABEL_W / 2, 38, LABEL_W - 40);
  sprite.material.map?.dispose();
  sprite.material.map = new THREE.CanvasTexture(canvas);
  sprite.material.map.colorSpace = THREE.SRGBColorSpace;
  sprite.material.needsUpdate = true;
}
