// Отряды на карте: броневик с бойцами стоит на участке или идёт через проходы, пришельцы
// выходят к цели заранее, гарнизоны видны на границе. Читает colony, правил здесь нет.
import * as THREE from 'three';
import {
  alienShare, daysToFlight, garrison, landAt, landInfo, marchLength, marchState, reachable, sectorCenter, sectorCode, squadName, TICKS_PER_DAY, type World,
} from '@avi/sim';
import { createCharacter, type CharacterHandle } from './characters';
import { Arrows, createLabel, drawLabel, scaleLabel, type Point } from './mapMarks';
import { roadTop } from './cityMap';
import { roverApc } from './moon/squad';

const SOLDIER = 0.95, APC = 2.3;
/** За сколько клеток до цели отряд встаёт и открывает огонь. */
const FIRE_RANGE = 2.4;
/** Насколько пришельцы заходят на чужой участок до удара, клетки. */
const ENTER = 3;
const MAX_SHOTS = 10;
/** Места бойцов за броневиком: вбок и назад. */
const FORMATION = [[-0.42, -0.1], [0.42, -0.1], [-0.25, -0.62], [0.25, -0.62], [0, -0.95], [-0.5, -0.95]];

/** Путь по клеткам через данные участки: дорогой охотнее, сквозь дома - только если иначе никак. */
function walkPath(w: World, route: number[], from: Point, to: Point): Point[] {
  const size = w.size, land = w.colony!.land, allowed = new Set(route);
  const cell = (p: Point) => Math.floor(p.z) * size + Math.floor(p.x);
  const start = cell(from), goal = cell(to);
  const price = (i: number) => {
    const t = w.tiles[i];
    return t.terrain === 'water' ? 60 : t.object === 'road' ? 2 : t.object === 'building' || t.object === 'zone' ? 16 : t.object === 'none' ? 4 : 7;
  };
  const cost = new Map([[start, 0]]), prev = new Map<number, number>();
  const buckets: number[][] = [[start]];
  for (let k = 0; k < buckets.length; k++) for (const at of buckets[k] ?? []) {
    if (cost.get(at) !== k) continue;
    if (at === goal) k = buckets.length;
    const x = at % size;
    for (const n of [x > 0 ? at - 1 : -1, x < size - 1 ? at + 1 : -1, at - size, at + size]) {
      if (n < 0 || n >= size * size || !allowed.has(landAt(land, n))) continue;
      const next = cost.get(at)! + price(n);
      if (cost.has(n) && cost.get(n)! <= next) continue;
      cost.set(n, next);
      prev.set(n, at);
      (buckets[next] ??= []).push(n);
    }
  }
  const raw: Point[] = [];
  for (let i: number | undefined = goal; i !== undefined; i = prev.get(i)) raw.unshift({ x: (i % size) + 0.5, z: Math.floor(i / size) + 0.5 });
  // Углы клеток срезаем: отряд идёт плавной дугой
  return raw.map((p, i) => {
    const a = raw[Math.max(0, i - 1)], b = raw[Math.min(raw.length - 1, i + 1)];
    return { x: (a.x + p.x * 2 + b.x) / 4, z: (a.z + p.z * 2 + b.z) / 4 };
  });
}

/** Свободное место для стоянки возле середины участка; slot - чтобы отряды не стояли друг в друге. */
function standAt(w: World, sector: number, slot: number): Point {
  const c = sectorCenter(w, sector), size = w.size;
  const free = landInfo(w.colony!.land, size).cells[sector]
    .filter((i) => w.tiles[i].object === 'none' && w.tiles[i].terrain !== 'water')
    .map((i) => ({ x: (i % size) + 0.5, z: Math.floor(i / size) + 0.5 }))
    .sort((a, b) => (a.x - c.x) ** 2 + (a.z - c.y) ** 2 - (b.x - c.x) ** 2 - (b.z - c.y) ** 2);
  const taken: Point[] = [];
  for (const p of free) {
    if (taken.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 2.2)) continue;
    taken.push(p);
    if (taken.length > slot) return p;
  }
  return taken[taken.length - 1] ?? { x: c.x + 0.5, z: c.y + 0.5 };
}

/** Группа фигур, которая ходит вместе. */
class Unit {
  readonly group = new THREE.Group();
  readonly label = createLabel();
  private bodies: { char: CharacterHandle | null; obj: THREE.Object3D }[] = [];
  private placed = false;
  private anim = '';
  private yaw = 0;
  private nextShot = 0;
  path: { key: string; points: Point[] } | null = null;
  /** Доля пути, которая уже пройдена: линию рисуем только впереди. */
  passed = 0;
  spot: Point = { x: 0, z: 0 };
  spotKey = '';

  constructor(readonly alien: boolean, apc: THREE.Mesh | null) {
    if (apc) this.group.add(apc);
    this.group.add(this.label);
  }

  size(n: number) {
    while (this.bodies.length > n) {
      const b = this.bodies.pop()!;
      this.group.remove(b.obj);
      b.char?.dispose();
    }
    while (this.bodies.length < n) {
      const char = createCharacter(this.alien ? 'enemy' : 'soldier');
      const obj = new THREE.Group();
      if (char) obj.add(char.object);
      const [x, z] = FORMATION[this.bodies.length % FORMATION.length];
      obj.position.set(x, 0, this.alien ? z + 0.5 : z);
      obj.scale.setScalar(SOLDIER);
      this.group.add(obj);
      char?.loop('Idle');
      this.bodies.push({ char, obj });
      this.anim = 'Idle';
    }
  }

  say(text: string, color: string) { drawLabel(this.label, text, color); }

  /** Плавно догнать точку; face - куда смотреть стоя. */
  move(to: Point, dt: number, running: boolean, face: Point | null) {
    const p = this.group.position, dx = to.x - p.x, dz = to.z - p.z, far = Math.hypot(dx, dz);
    if (!this.placed || far > 14) { p.set(to.x, 0, to.z); this.placed = true; }
    else if (running) { const k = 1 - Math.exp(-dt * 9); p.x += dx * k; p.z += dz * k; }
    const moving = running && far > 0.05;
    const look = moving ? Math.atan2(dx, dz) : face ? Math.atan2(face.x - p.x, face.z - p.z) : this.yaw;
    this.yaw += Math.atan2(Math.sin(look - this.yaw), Math.cos(look - this.yaw)) * Math.min(1, dt * 8);
    this.group.rotation.y = this.yaw;
    const anim = moving ? 'Run' : 'Idle';
    if (anim !== this.anim) { this.anim = anim; for (const b of this.bodies) b.char?.loop(anim); }
    if (running) for (const b of this.bodies) b.char?.update(dt);
  }

  /** Пора ли стрелять; возвращает стрелка. */
  fire(time: number): THREE.Vector3 | null {
    if (time < this.nextShot || !this.bodies.length) return null;
    this.nextShot = time + 0.18 + Math.random() * 0.3;
    const b = this.bodies[Math.floor(Math.random() * this.bodies.length)];
    b.char?.once('Idle_Shoot');
    return b.obj.getWorldPosition(new THREE.Vector3()).setY(0.25);
  }

  dispose() {
    for (const b of this.bodies) b.char?.dispose();
    this.label.material.map?.dispose();
    this.label.material.dispose();
  }
}

export class SquadView {
  readonly group = new THREE.Group();
  private units = new Map<string, Unit>();
  private apcGeo: THREE.BufferGeometry | null = null;
  private apcMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private arrows = new Arrows(0.1);
  private ring: THREE.Mesh;
  private shots: { mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>; life: number }[] = [];
  private time = 0;

  constructor() {
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.25, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd66b, transparent: true, opacity: 0.95, depthWrite: false }));
    this.ring.visible = false;
    this.ring.frustumCulled = false;
    this.ring.userData.noOutline = true;
    this.group.add(this.ring, this.arrows.mesh);
    for (let i = 0; i < MAX_SHOTS; i++) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 1), new THREE.MeshBasicMaterial());
      mesh.userData.noOutline = true;
      mesh.visible = false;
      this.group.add(mesh);
      this.shots.push({ mesh, life: 0 });
    }
  }

  reset() {
    for (const u of this.units.values()) { this.group.remove(u.group); u.dispose(); }
    this.units.clear();
  }

  /** Отряд под точкой земли: щелчок по нему выбирает его. */
  pick(x: number, z: number): number | null {
    let best: number | null = null, dist = 1.3;
    for (const [key, u] of this.units) {
      const d = Math.hypot(u.group.position.x - x, u.group.position.z - z);
      if (key[0] === 's' && d < dist) { dist = d; best = Number(key.slice(1)); }
    }
    return best;
  }

  private unit(key: string, alien: boolean): Unit {
    let u = this.units.get(key);
    if (!u) {
      let apc: THREE.Mesh | null = null;
      if (key[0] === 's') {
        apc = new THREE.Mesh(this.apcGeo ??= roverApc(roadTop()), this.apcMat);
        apc.scale.setScalar(APC);
        apc.castShadow = true;
      }
      u = new Unit(alien, apc);
      this.group.add(u.group);
      this.units.set(key, u);
    }
    return u;
  }

  /** Точка пути на доле share; stop - сколько клеток не доходить до конца. */
  private along(u: Unit, w: World, key: string, route: number[], from: Point, share: number, stop: (points: Point[]) => number): Point {
    if (u.path?.key !== key) {
      const c = sectorCenter(w, route[route.length - 1]);
      u.path = { key, points: walkPath(w, route, from, { x: c.x + 0.5, z: c.y + 0.5 }) };
    }
    const pts = u.path.points, end = Math.max(0, stop(pts));
    const at = end * share, i = Math.min(pts.length - 1, Math.floor(at)), n = pts[Math.min(pts.length - 1, i + 1)];
    u.passed = at;
    return { x: pts[i].x + (n.x - pts[i].x) * (at - i), z: pts[i].z + (n.z - pts[i].z) * (at - i) };
  }

  private shoot(from: THREE.Vector3, to: Point, color: number) {
    const s = this.shots.find((x) => x.life <= 0);
    if (!s) return;
    const end = new THREE.Vector3(to.x + (Math.random() - 0.5) * 0.7, 0.25, to.z + (Math.random() - 0.5) * 0.7);
    s.life = 0.09;
    s.mesh.visible = true;
    s.mesh.material.color.setHex(color).multiplyScalar(1.6);
    s.mesh.position.copy(from).lerp(end, 0.5);
    s.mesh.scale.z = from.distanceTo(end);
    s.mesh.lookAt(end);
  }

  update(w: World, dt: number, selected: number | null, camera: THREE.Camera) {
    const c = w.colony;
    this.group.visible = !!c;
    if (!c) { if (this.units.size) this.reset(); return; }
    const running = w.speed > 0 && !w.over && !c.offer && !c.event;
    if (running) this.time += dt;
    const live = new Set<string>();
    this.arrows.begin();
    // В ночном бою на дорогах видны только линии тока: путь удара там уже не важен
    const trail = (u: Unit, color: number) => !c.battle && this.arrows.add(u.path?.points ?? [], u.passed + 1.2, Infinity, color);

    // Гарнизоны на границе: видно, кого придётся выбивать
    const posts = new Map<number, Unit>();
    c.sectors.forEach((s, i) => {
      if (s.owner !== 'alien' || !reachable(w, i)) return;
      const key = `g${i}`, u = this.unit(key, true);
      live.add(key);
      posts.set(i, u);
      const power = garrison(w, i);
      u.size(Math.min(5, Math.ceil(power / 2)));
      u.say(`Гарнизон ${power}`, 'rgba(70,104,20,0.9)');
      if (u.spotKey !== `${i}`) { u.spotKey = `${i}`; u.spot = standAt(w, i, 0); }
      u.move(u.spot, dt, running, null);
    });

    // Отряд пришельцев идёт к цели своего хода
    let raid: Unit | null = null;
    if (c.plan) {
      const p = c.plan, key = 'plan', u = this.unit(key, true);
      live.add(key);
      const strike = p.kind === 'strike';
      u.size(strike ? Math.min(6, Math.max(2, Math.ceil(p.power / 1.5))) : 2);
      const code = sectorCode(w, p.target), when = `${daysToFlight(w)} дн.`;
      u.say(strike ? `Удар по ${code} · сила ${p.power} · ${when}` : `Займут ${code} · ${when}`, strike ? 'rgba(190,45,40,0.92)' : 'rgba(70,104,20,0.9)');
      const left = c.battle ? 0 : daysToFlight(w) * TICKS_PER_DAY - (w.tick % TICKS_PER_DAY);
      const from = sectorCenter(w, p.route[0]);
      const at = this.along(u, w, `${c.flight}:${p.route}`, p.route, { x: from.x + 0.5, z: from.y + 0.5 }, alienShare(p, left), (pts) => {
        if (!strike) return pts.length - 1;
        const first = pts.findIndex((q) => landAt(c.land, Math.floor(q.z) * w.size + Math.floor(q.x)) === p.target);
        return Math.min(pts.length - 1, first + ENTER);
      });
      const t = sectorCenter(w, p.target);
      u.move(at, dt, running, { x: t.x, z: t.y });
      trail(u, strike ? 0xe03c2a : 0x5f9a14);
      if (c.battle?.phase === 'fight') raid = u;
    }

    const slots = new Map<number, number>();
    this.ring.visible = false;
    for (const s of c.squads) {
      const key = `s${s.id}`, u = this.unit(key, false);
      live.add(key);
      u.size(Math.min(4, s.power));
      const to = s.march ? sectorCode(w, s.march.route[s.march.route.length - 1]) : '';
      const days = s.march ? Math.max(0.1, (marchLength(s.march) - s.march.t) / TICKS_PER_DAY).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) : '';
      u.say(`${squadName(s.id)} · сила ${s.power}${s.march ? ` · ${s.march.assault ? 'штурм' : 'идёт в'} ${to} · ${days} дн.` : ''}`, selected === s.id ? 'rgba(190,130,20,0.95)' : 'rgba(22,92,145,0.92)');
      if (s.march) {
        const { share, fight } = marchState(s.march), route = s.march.route, target = route[route.length - 1];
        const slot = c.squads.filter((x) => x.march && x.id < s.id).length;
        const at = this.along(u, w, `${route}:${s.march.wait}:${s.march.assault}`, route, u.spotKey ? { x: u.group.position.x, z: u.group.position.z } : { x: sectorCenter(w, route[0]).x + 0.5, z: sectorCenter(w, route[0]).y + 0.5 }, share,
          (pts) => pts.length - 1 - (s.march!.assault ? FIRE_RANGE + slot : 0));
        const post = posts.get(target)?.group.position;
        u.move(at, dt, running, fight && post ? post : null);
        trail(u, s.march.assault ? 0xf08a1c : 0x2f6bff);
        u.spotKey = 'march';
        if (fight && post && running) {
          const a = u.fire(this.time), b = posts.get(target)!.fire(this.time);
          if (a) this.shoot(a, post, 0xfff0b0);
          if (b) this.shoot(b, u.group.position, 0x9dff6a);
        }
      } else {
        u.path = null;
        const slot = slots.get(s.sector) ?? 0;
        slots.set(s.sector, slot + 1);
        const spotKey = `${s.sector}:${slot}:${w.revision}`;
        if (u.spotKey !== spotKey) { u.spotKey = spotKey; u.spot = standAt(w, s.sector, slot); }
        const defend = raid && c.plan?.target === s.sector ? raid.group.position : null;
        u.move(u.spot, dt, running, defend);
        if (defend && running) {
          const a = u.fire(this.time), b = raid!.fire(this.time);
          if (a) this.shoot(a, defend, 0xfff0b0);
          if (b) this.shoot(b, u.group.position, 0x9dff6a);
        }
      }
      if (selected === s.id) {
        this.ring.visible = true;
        this.ring.position.set(u.group.position.x, 0.1, u.group.position.z);
      }
    }

    for (const u of this.units.values()) {
      // Вблизи подпись не растёт вместе с домами
      const near = Math.min(1, camera.position.distanceTo(u.group.position) / 34);
      scaleLabel(u.label, near);
      u.label.visible = !c.battle;
      u.label.position.y = 1 + 0.5 * near;
    }
    for (const s of this.shots) if (s.life > 0 && (s.life -= dt) <= 0) s.mesh.visible = false;
    this.arrows.end();
    for (const [key, u] of this.units) if (!live.has(key)) { this.group.remove(u.group); u.dispose(); this.units.delete(key); }
  }
}
