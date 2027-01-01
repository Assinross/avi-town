// Границы участков на земле: чья земля и куда нацелен следующий ход пришельцев.
import * as THREE from 'three';
import { sectorCode, type SectorOwner, type World } from '@avi/sim';
import { COLONY } from '@avi/data';

const COLOR: Record<SectorOwner, number> = { none: 0xe8eef5, human: 0x4fc3ff, alien: 0x9be23c };
const SIZE = COLONY.sectorSize;
/** Отступ рамки от края участка: рамки соседей не сливаются. */
const INSET = 0.12, WIDTH = 0.16;

function label(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 448;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '700 40px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(10,22,38,0.75)';
  ctx.strokeText(text, 8, 34);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, 8, 34);
  return new THREE.CanvasTexture(canvas);
}

export class SectorView {
  readonly group = new THREE.Group();
  private key = '';
  private aim: THREE.Mesh | null = null;

  reset() { this.key = ''; }

  private clear() {
    for (const child of [...this.group.children]) {
      const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
      mesh.material.map?.dispose();
      mesh.material.dispose();
      mesh.geometry.dispose();
      this.group.remove(mesh);
    }
    this.aim = null;
  }

  private plane(w: number, d: number, x: number, z: number, y: number, material: THREE.MeshBasicMaterial) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), material);
    mesh.position.set(x, y, z);
    mesh.renderOrder = 1;
    mesh.userData.noOutline = true;
    this.group.add(mesh);
    return mesh;
  }

  update(w: World, time: number) {
    const c = w.colony;
    const key = c ? c.sectors.map((s) => s.owner).join() + `|${c.plan?.kind}:${c.plan?.target}` : 'none';
    if (key !== this.key) {
      this.key = key;
      this.clear();
      if (c) this.build(w);
    }
    if (this.aim) (this.aim.material as THREE.MeshBasicMaterial).opacity = 0.14 + 0.1 * Math.sin(time * 3);
  }

  private build(w: World) {
    const c = w.colony!;
    const n = Math.floor(w.size / SIZE);
    c.sectors.forEach((s, i) => {
      const x0 = (i % n) * SIZE, z0 = Math.floor(i / n) * SIZE, mid = SIZE / 2, len = SIZE - INSET * 2;
      const line = () => new THREE.MeshBasicMaterial({ color: COLOR[s.owner], transparent: true, opacity: s.owner === 'none' ? 0.3 : 0.85, depthWrite: false });
      this.plane(len, WIDTH, x0 + mid, z0 + INSET, 0.06, line());
      this.plane(len, WIDTH, x0 + mid, z0 + SIZE - INSET, 0.06, line());
      this.plane(WIDTH, len, x0 + INSET, z0 + mid, 0.06, line());
      this.plane(WIDTH, len, x0 + SIZE - INSET, z0 + mid, 0.06, line());
      this.plane(8.75, 1.25, x0 + 4.9, z0 + 1.1, 0.07, new THREE.MeshBasicMaterial({ map: label(`${sectorCode(w, i)} ${COLONY.sectors[s.kind].name}`), transparent: true, depthWrite: false }));
      if (c.plan?.target === i) {
        this.aim = this.plane(len, len, x0 + mid, z0 + mid, 0.05, new THREE.MeshBasicMaterial({ color: c.plan.kind === 'strike' ? 0xff4d4d : 0x9be23c, transparent: true, opacity: 0.2, depthWrite: false }));
      }
    });
  }
}
