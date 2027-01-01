// Грузовой челнок: к прилёту рейса опускает контейнер у космопорта, после выбора карты улетает.
// Только картинка: время берёт из мира, на правила не влияет.
import * as THREE from 'three';
import { COLONY } from '@avi/data';
import { TICKS_PER_DAY, type World } from '@avi/sim';
import { GeoBuilder } from '../builder';
import { C } from './kit';

/** За сколько тиков до рейса челнок появляется и сколько после него улетает. */
const ARRIVE = 200, LEAVE = 140;
/** Над чем зависает: склад контейнеров у выезда, от угла космопорта. */
const DROP = { x: 0.52, z: 2.6, y: 0.85 };
const FAR = { x: -11, y: 9, z: -7 };
/** Сопла по углам рамы. */
const ENGINES = [[-0.34, -0.3], [0.34, -0.3], [-0.34, 0.3], [0.34, 0.3]] as const;

function hull(): THREE.BufferGeometry {
  const g = new GeoBuilder();
  g.box(0, 0.1, 0, 0.34, 0.16, 0.74, C.shell, 0, C.grey);
  g.box(0, 0.14, 0, 0.346, 0.035, 0.746, C.orange);
  g.boxM(new THREE.Matrix4().makeRotationX(0.5).setPosition(0, 0.1, 0.4), 0.3, 0.13, 0.12, C.shell);
  g.boxM(new THREE.Matrix4().makeRotationX(-0.6).setPosition(0, 0.2, 0.36), 0.24, 0.08, 0.02, C.window);
  g.box(0, 0.26, -0.12, 0.2, 0.05, 0.34, C.blue);
  g.box(0, 0.08, -0.3, 0.9, 0.035, 0.07, C.steel);
  g.box(0, 0.08, 0.3, 0.9, 0.035, 0.07, C.steel);
  for (const [x, z] of ENGINES) g.lathe(new THREE.Matrix4().makeTranslation(x * 1.15, 0, z), [[0.06, 0], [0.09, 0.05], [0.09, 0.17], [0.05, 0.2]], 10, [C.black, C.orange, C.shell]);
  return g.build();
}

function crate(): THREE.BufferGeometry {
  const g = new GeoBuilder();
  g.box(0, 0, 0, 0.26, 0.2, 0.46, C.teal, 0, C.grey);
  for (const z of [-0.15, 0, 0.15]) g.box(0, 0.005, z, 0.27, 0.19, 0.02, C.shell);
  return g.build();
}

const smooth = (t: number) => t * t * (3 - 2 * t);

export class CargoShip {
  readonly group = new THREE.Group();
  private box: THREE.Mesh;
  private fire: THREE.Mesh[] = [];
  private port: THREE.Vector3 | null = null;
  private seen = false;
  private at = new THREE.Vector3();

  constructor() {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
    const body = new THREE.Mesh(hull(), mat);
    this.box = new THREE.Mesh(crate(), mat);
    this.box.position.y = -0.2;
    body.castShadow = this.box.castShadow = true;
    const flame = new THREE.ConeGeometry(0.06, 0.34, 8);
    flame.rotateX(Math.PI).translate(0, -0.17, 0);
    const glow = new THREE.MeshBasicMaterial({ color: 0x9fdcff, transparent: true, opacity: 0.75, depthWrite: false });
    for (const [x, z] of ENGINES) {
      const f = new THREE.Mesh(flame, glow);
      f.position.set(x * 1.15, 0, z);
      this.fire.push(f);
    }
    this.group.add(body, this.box, ...this.fire);
    this.group.visible = false;
    this.group.rotation.order = 'YXZ';
  }

  reset() {
    this.port = null;
    this.seen = false;
    this.group.visible = false;
  }

  update(w: World, dt: number, time: number) {
    const c = w.colony;
    if (!c || w.over || c.battle) { this.group.visible = false; this.seen = false; return; }
    const span = COLONY.daysPerFlight * TICKS_PER_DAY;
    const t = ((w.day - 1) % COLONY.daysPerFlight) * TICKS_PER_DAY + (w.tick % TICKS_PER_DAY);
    const last = c.flight >= COLONY.flights;
    const coming = t > span - ARRIVE && !last, leaving = t < LEAVE;
    if (!coming && !leaving) { this.group.visible = false; this.seen = false; return; }
    if (!this.port) {
      const i = w.tiles.findIndex((x, k) => x.def === 'bunker' && x.root === k);
      if (i < 0) return;
      this.port = new THREE.Vector3(i % w.size, 0, Math.floor(i / w.size));
    }
    // 0 - висит над складом, 1 - далеко в небе
    const away = coming ? smooth((span - t) / ARRIVE) : smooth(t / LEAVE);
    const side = coming ? 1 : -1;
    const goal = new THREE.Vector3(
      this.port.x + DROP.x + FAR.x * away * side, DROP.y + FAR.y * away, this.port.z + DROP.z + FAR.z * away,
    );
    // Тики идут рывками, а полёт должен быть плавным
    const fresh = !this.seen;
    if (!fresh) this.at.lerp(goal, 1 - Math.exp(-dt * 9)); else this.at.copy(goal);
    this.seen = true;
    this.group.visible = true;
    this.group.position.copy(this.at);
    this.group.position.y += Math.sin(time * 2.2) * 0.025;
    // Подлетает носом к порту, улетает дальше через город
    const yaw = Math.atan2(-FAR.x, coming ? -FAR.z : FAR.z);
    this.group.rotation.y = fresh ? yaw : this.group.rotation.y + (yaw - this.group.rotation.y) * (1 - Math.exp(-dt * 2.5));
    this.group.rotation.x = away * 0.16;
    this.box.visible = coming;
    for (const [k, f] of this.fire.entries()) f.scale.y = 0.8 + 0.25 * Math.sin(time * 31 + k * 2);
  }
}
