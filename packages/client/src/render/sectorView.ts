// Границы участков на земле: чья земля и куда нацелен следующий ход пришельцев.
import * as THREE from 'three';
import { landAt, landInfo, sectorCenter, sectorCode, type SectorOwner, type World } from '@avi/sim';
import { COLONY } from '@avi/data';

const COLOR: Record<SectorOwner, number> = { none: 0xe8eef5, human: 0x4fc3ff, alien: 0x9be23c };
/** Ширина рамки; она идёт по внутреннему краю участка, поэтому рамки соседей не сливаются. */
const WIDTH = 0.2;

function label(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 448;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '600 40px Rubik, system-ui, sans-serif';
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
  private signs: { sign: THREE.Mesh; at: { x: number; y: number }; own: (x: number, z: number) => boolean }[] = [];
  private revision = -1;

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
    this.signs = [];
    this.revision = -1;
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
    const key = c ? c.sectors.map((s) => s.kind + s.owner).join() + `|${c.plan?.kind}:${c.plan?.target}` : 'none';
    if (key !== this.key) {
      this.key = key;
      this.clear();
      if (c) this.build(w);
    }
    if (c && this.revision !== w.revision) {
      this.revision = w.revision;
      this.placeSigns(w);
    }
    if (this.aim) (this.aim.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.4 * Math.sin(time * 3);
  }

  /** Плоская фигура из прямоугольников [x, z, ширина, глубина]. */
  private shape(rects: [number, number, number, number][], y: number, material: THREE.MeshBasicMaterial) {
    const points: number[] = [];
    for (const [x, z, w, d] of rects) points.push(x, y, z, x, y, z + d, x + w, y, z + d, x, y, z, x + w, y, z + d, x + w, y, z);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 1;
    mesh.userData.noOutline = true;
    this.group.add(mesh);
    return mesh;
  }

  /** Подпись лежит на свободной земле участка: сперва ближе к камере (дальний край закрыт горами), в застроенном участке прячется. */
  private placeSigns(w: World) {
    const free = (x: number, z: number) => w.tiles[z * w.size + x].object === 'none';
    for (const { sign, at, own } of this.signs) {
      const row = [5, 4, -4, 6, 3, -5, 7, 2, -3, 0, -6].find((d) => {
        for (let x = at.x - 3; x <= at.x + 5; x++) for (const z of [at.y + d, at.y + d + 1]) {
          if (own(x, z) ? !free(x, z) : x < at.x + 4 && x > at.x - 3) return false;
        }
        return true;
      });
      sign.visible = row !== undefined;
      if (row !== undefined) sign.position.z = at.y + row + 1;
    }
  }

  private build(w: World) {
    const c = w.colony!, size = w.size;
    const { cells } = landInfo(c.land, size);
    c.sectors.forEach((s, i) => {
      const own = (x: number, z: number) => x >= 0 && z >= 0 && x < size && z < size && landAt(c.land, z * size + x) === i;
      const rim: [number, number, number, number][] = [];
      for (const idx of cells[i]) {
        const x = idx % size, z = Math.floor(idx / size);
        const west = !own(x - 1, z), east = !own(x + 1, z), north = !own(x, z - 1), south = !own(x, z + 1);
        if (north) rim.push([x, z, 1, WIDTH]);
        if (south) rim.push([x, z + 1 - WIDTH, 1, WIDTH]);
        if (west) rim.push([x, z, WIDTH, 1]);
        if (east) rim.push([x + 1 - WIDTH, z, WIDTH, 1]);
        // Внутренний угол: без уголка рамка рвётся на ступеньке
        for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          if (own(x + dx, z) && own(x, z + dz) && !own(x + dx, z + dz)) rim.push([dx < 0 ? x : x + 1 - WIDTH, dz < 0 ? z : z + 1 - WIDTH, WIDTH, WIDTH]);
        }
      }
      this.shape(rim, 0.06, new THREE.MeshBasicMaterial({ color: COLOR[s.owner], transparent: true, opacity: s.owner === 'none' ? 0.3 : 0.85, depthWrite: false }));
      const at = sectorCenter(w, i), prize = COLONY.sectors[s.kind].worth ? ' ★★' : '';
      const sign = this.plane(8.75, 1.25, at.x + 1.6, at.y, 0.07, new THREE.MeshBasicMaterial({ map: label(`${sectorCode(w, i)} ${COLONY.sectors[s.kind].name}${prize}`), transparent: true, depthWrite: false }));
      this.signs.push({ sign, at, own });
      if (c.plan?.target === i) {
// Цель хода пришельцев - мигающая граница: заливка красила дома и дороги
        this.aim = this.shape(rim, 0.065, new THREE.MeshBasicMaterial({ color: c.plan.kind === 'strike' ? 0xff3b3b : 0x9be23c, transparent: true, depthWrite: false }));
        this.aim.renderOrder = 2;
      }
    });
  }
}
