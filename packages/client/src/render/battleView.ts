// Ночной бой: купол над участком, корабль пришельцев с прицелом и линии тока,
// которые тянутся по улицам от погашенных кварталов к куполу. Читает colony.battle, правил здесь нет.
import * as THREE from 'three';
import { COLONY } from '@avi/data';
import { BATTLE_TICKS, battleCharge, sectorCenter, sectorDefense, type Battle, type World } from '@avi/sim';
import { Arrows, createLabel, drawLabel } from './mapMarks';
import { makeSaucer, showSaucerType } from './raidView';

const HZ = 20;
const MAX_CELLS = 1200;
const DOME_R = COLONY.sectorSize / 2;
const ALTITUDE = 6.5;

export class BattleView {
  readonly group = new THREE.Group();
  /** Час ночи боя. */
  static readonly HOUR = 21.8;
  /** Клетки погашенных кварталов: в них гаснут окна. */
  readonly darkCells = new Set<number>();
  private cells: THREE.InstancedMesh;
  /** Ток от погашенных кварталов: линия растёт к куполу. */
  private wires = new Arrows(0.13);
  private label = createLabel();
  private dome: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private beam: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  private ufo = makeSaucer();
  private ufoPos = new THREE.Vector3();
  private tmp = new THREE.Object3D();
  private color = new THREE.Color();
  private shown: Battle | null = null;
  /** Плавное время между тиками, чтобы ток не дёргался. */
  private clock = 0;

  constructor() {
    const flat = (opacity: number) => new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false });
    this.cells = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.96, 0.96).rotateX(-Math.PI / 2), flat(0.5), MAX_CELLS);
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(DOME_R, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x59d8ff, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }));
    this.dome.scale.y = 0.45;
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 1.5, 1, 18, 1, true).translate(0, -0.5, 0),
      new THREE.MeshBasicMaterial({ color: 0xff5040, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
    for (const m of [this.cells, this.wires.mesh, this.dome, this.beam]) {
      m.frustumCulled = false;
      m.userData.noOutline = true;
      this.group.add(m);
    }
    this.group.add(this.label);
    showSaucerType(this.ufo, 'terrorShip');
    this.ufo.scale.setScalar(2.2);
    this.group.add(this.ufo);
    this.group.visible = false;
  }

  update(w: World, time: number, dt: number) {
    const b = w.colony?.battle ?? null;
    this.group.visible = !!b;
    this.darkCells.clear();
    if (!b) { this.shown = null; return; }
    const at = sectorCenter(w, b.target);
    if (this.shown !== b) {
      this.shown = b;
      this.clock = b.t;
      this.ufoPos.set(at.x, 30, at.y);
    }
    // Тики идут ступенями: догоняем их плавно, но не дальше одного тика
    this.clock = b.phase === 'fight' && w.speed > 0 ? Math.min(b.t + 1, Math.max(b.t - 1, this.clock + dt * HZ)) : b.t;
    for (const x of b.blocks) if (x.dark) for (const c of x.cells) this.darkCells.add(c);

    // Кварталы: горящие - тёплые, погашенные - синие, под прицелом - мигают красным
    let n = 0;
    b.blocks.forEach((x, i) => {
      const aimed = b.aim?.block === i;
      const pulse = 0.5 + 0.5 * Math.sin(time * 9);
      if (!x.use) this.color.setHex(0x2a2a2a);
      else if (aimed) this.color.setHex(x.dark ? 0x6a3a8a : 0xff3b2f).multiplyScalar(0.6 + 0.6 * pulse);
      else this.color.setHex(x.dark ? 0x10305a : 0xe0a63a);
      for (const c of x.cells) {
        if (n >= MAX_CELLS) break;
        this.tmp.position.set((c % w.size) + 0.5, 0.08, Math.floor(c / w.size) + 0.5);
        this.tmp.scale.setScalar(1);
        this.tmp.updateMatrix();
        this.cells.setMatrixAt(n, this.tmp.matrix);
        this.cells.setColorAt(n++, this.color);
      }
    });
    this.cells.count = n;
    this.cells.instanceMatrix.needsUpdate = true;
    if (this.cells.instanceColor) this.cells.instanceColor.needsUpdate = true;

    // Ток: линия видна там, куда он успел дойти с момента переключения
    const speed = COLONY.battle.roadSpeed;
    this.wires.begin();
    for (const x of b.blocks) {
      if (!x.flips.length) continue;
      const points = x.path.map((c) => ({ x: (c % w.size) + 0.5, z: Math.floor(c / w.size) + 0.5 }));
      // Переключение f ушло от квартала на столько клеток
      const gone = x.flips.map((f) => Math.max(0, ((this.clock - f) / HZ) * speed));
      for (let i = 0; i < gone.length; i += 2) {
        if (gone[i + 1] === undefined || gone[i + 1] < points.length - 1) this.wires.add(points, gone[i + 1] ?? 0, gone[i], 0x2f9bff);
      }
    }
    this.wires.end();
    const { total } = sectorDefense(w, b.target), power = w.colony!.plan?.power ?? 0;
    drawLabel(this.label, `Защита ${total} из ${power}`, total >= power ? 'rgba(37,122,69,0.95)' : 'rgba(190,45,40,0.95)');
    this.label.position.set((b.node % w.size) + 0.5, 2.6, Math.floor(b.node / w.size) + 0.5);

    this.dome.position.set(at.x, 0, at.y);
    this.dome.material.opacity = 0.05 + 0.06 * battleCharge(b) + 0.015 * Math.sin(time * 4);

    // Корабль снижается к концу боя и подлетает к цели прицела
    const mark = !b.aim ? at : b.aim.block < 0 ? { x: (b.node % w.size) + 0.5, y: Math.floor(b.node / w.size) + 0.5 } : this.middle(w, b.blocks[b.aim.block].cells);
    const pull = b.aim ? 0.55 : 0;
    const high = ALTITUDE + 3 * (1 - b.t / BATTLE_TICKS) + Math.sin(time * 1.3) * 0.25;
    this.tmp.position.set(at.x + (mark.x - at.x) * pull, high, at.y + (mark.y - at.y) * pull);
    this.ufoPos.lerp(this.tmp.position, Math.min(1, dt * 2));
    this.ufo.position.copy(this.ufoPos);
    this.ufo.rotation.y = time * 0.6;
    this.beam.visible = !!b.aim;
    if (b.aim) {
      // Луч сужается к выстрелу: видно, сколько осталось
      const left = Math.max(0, (b.aim.at - this.clock) / (COLONY.battle.lead * HZ));
      this.beam.position.copy(this.ufoPos);
      this.tmp.position.set(mark.x, 0, mark.y).sub(this.ufoPos);
      const len = this.tmp.position.length();
      this.beam.scale.set(0.3 + left, len, 0.3 + left);
      this.beam.quaternion.setFromUnitVectors(DOWN, this.tmp.position.normalize());
      this.beam.material.opacity = 0.2 + 0.4 * (1 - left);
    }
  }

  private middle(w: World, cells: number[]) {
    const n = cells.length;
    return { x: cells.reduce((a, c) => a + (c % w.size), 0) / n + 0.5, y: cells.reduce((a, c) => a + Math.floor(c / w.size), 0) / n + 0.5 };
  }
}
const DOWN = new THREE.Vector3(0, -1, 0);
