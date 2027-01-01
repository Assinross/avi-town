// Сцена: свет, тени, участки карты 16x16 (перестраиваются только изменённые),
// подсветка инструмента и слои (ток, вода, грязь, услуги).

import * as THREE from 'three';
import { builtLevel, CELLS, cityEnv, SPEED_FACTOR, type World } from '@avi/sim';
import { BUILDING_BY_ID } from '@avi/data';
import { buildChunkGeometry, bunkerFace } from './cityMesh';
import type { LightAnchor } from './nightPlan';
import { CityMap } from './cityMap';
import { DayCycle, skyAt } from './dayCycle';
import { FogView } from './fogView';
import { ToxicHaze } from './toxicHaze';
import { NightLights } from './nightLights';
import { BattleView } from './battleView';
import { Pedestrians, type Blast } from './pedestrians';
import { YardLife } from './yardLife';
import { Construction } from './construction';
import { CIVILIAN_NAMES, setSpacesuits } from './civilians';
import { OutlineRenderer } from './outline';
import { patchyGrass } from './grass';
import { moonSoil } from './moon';
import { PALETTE } from './palette';
import { RaidView } from './raidView';
import { DamageView } from './damageView';
import { RecoveryView } from './recoveryView';
import { RoadSigns } from './roadSigns';
import { Searchlight } from './searchlight';
import { TacticalView } from './tacticalView';
import { Traffic } from './traffic';
import { WastelandView } from './wastelandView';
import { BandView } from './bandView';
import { SectorView } from './sectorView';
import { SquadView } from './squadView';
import { CargoShip } from './moon/cargo';
import { SPRITES, SpriteLayer, type Figure } from './sprites/spriteLayer';
import type { PersonKind } from './sprites/art';
import { fxFlags, HIGH_QUALITY, type QualityProfile } from '../platform/device';
import { checkStreets as checkStreetGraph } from './streets/graph';
import { laneReport } from '../dev/laneCheck';

const CHUNK = 8;
/** Сколько миллисекунд кадра можно отдать перестройке города: остальные куски ждут следующего кадра. */
const REBUILD_MS = 6;
// Свет: прохладное небо подсвечивает тени, тёплое солнце - освещённые стены. Небо слабее солнца,
// чтобы тень читалась, и голубее - чтобы теневые стороны были холодными, но с цветом материала
const HEMI = 1.6, SUN = 3.9, SUN_COLOR = 0xffd9a8;
const HEMI_SKY = 0xc9dcff, HEMI_GROUND = 0xb8a184;
/** Откуда светит солнце: с севера чуть с востока, высота 32 градуса - длинные тени, как у CityRT. */
const SUN_ELEVATION = THREE.MathUtils.degToRad(32);
const SUN_DIR = new THREE.Vector3(0.3, 0, -1).normalize().multiplyScalar(Math.cos(SUN_ELEVATION)).setY(Math.sin(SUN_ELEVATION));
/** Углы кадра и центр в NDC: по ним область теней подгоняется под видимую землю. */
const VIEW_PROBES: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]];
// Бой: ночь, луна вместо солнца, свет пожара у места падения
const NIGHT_SKY = 0x131d2e, NIGHT_HEMI = 0x3a5378, NIGHT_GROUND = 0x14161d, MOON = 0x9dbde8;
// Сутки в городе: к ночи темнеет сильно - город виден островками света фонарей и окон,
// но силуэты домов и дороги остаются читаемыми
const CITY_NIGHT = 0.85;
// Каким становится свет к полной темноте: луна вместо солнца, тени - от неба
const NIGHT_HEMI_LEVEL = 1.15, NIGHT_SUN_LEVEL = 0.45;
// Тёплый свет неба: вечером золотой, на рассвете розовый; солнце у горизонта - оранжевое
const EVENING_SKY = 0xffc27a, DAWN_SKY = 0xffb8b0, LOW_SUN = 0xff8a4a;
export type Overlay = 'none' | 'power' | 'water' | 'pollution' | 'services';
// Слои грязи и услуг: источник - жёлтый, жильё без услуг - красный
const SOURCE = 0xffd66b, NO = 0xff4d4d;
// Рисованные спрайты (?sprites): тон дня (тёплый, как на макете), заката и ночи - множитель рисунка, как свет у 3D
const SPRITE_DAY = new THREE.Color(1.06, 0.97, 0.84), SPRITE_DUSK = new THREE.Color(1.0, 0.82, 0.66), SPRITE_NIGHT = new THREE.Color(0.15, 0.19, 0.33);
const SMOG = 0xff8a3d, TOXIC = 0xa64dff, SCHOOL = 0x4fc3ff, CLINIC = 0xff7ac8, BOTH = 0x5be38a;

export class SceneView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private outline: OutlineRenderer;
  private material = new THREE.MeshLambertMaterial({ vertexColors: true });
  private chunks: THREE.Mesh[] = [];
  // Огни каждого участка: собираются при сборке геометрии, ночью становятся слоем света
  private chunkLights: LightAnchor[][] = [];
  private dirty = new Set<number>();
  /** Мир только что открыт: строим весь город одним кадром. */
  private fresh = true;
  private perRow: number;
  private preview: THREE.InstancedMesh;
  private overlayMesh: THREE.InstancedMesh;
  private overlayRevision = -1;
  private overlayMode: Overlay = 'none';
  private tmp = new THREE.Object3D();
  private tmpDir = new THREE.Vector3();
  private color = new THREE.Color();
  private raidView = new RaidView();
  private damage = new DamageView();
  private recovery = new RecoveryView();
  private map = new CityMap();
  private traffic: Traffic;
  private signs: RoadSigns;
  private pedestrians: Pedestrians;
  private yardLife: YardLife;
  private construction = new Construction();
  /** Точка земли под центром экрана: вокруг неё оживают дворы. */
  private focus = { x: 0, z: 0 };
  private nightLights: NightLights;
  private searchlight: Searchlight;
  private fogView: FogView;
  private toxicHaze: ToxicHaze;
  private wasteland: WastelandView;
  private band: BandView;
  private sectors = new SectorView();
  readonly squads = new SquadView();
  private cargo = new CargoShip();
  /** Выбранный игроком отряд: подсвечен кольцом. */
  selectedSquad: number | null = null;
  private battle = new BattleView();
  private battleNight = 0;
  /** Прототип рисованной графики 009: null - обычная 3D-графика. */
  private sprites: SpriteLayer | null = SPRITES ? new SpriteLayer() : null;
  private spriteTint = new THREE.Color();
  readonly tactical: TacticalView;
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private daySky = new THREE.Color(PALETTE.sky);
  private duskSky = new THREE.Color(0x5b4a63);
  private nightSky = new THREE.Color(NIGHT_SKY);
  private moonColor = new THREE.Color(MOON);
  private fog: THREE.Fog;
  private fire: THREE.PointLight;
  /** Оси пространства солнца: тени считаются в нём, область привязана к сетке текселей. */
  private sunX = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN_DIR).normalize();
  private sunY = new THREE.Vector3().crossVectors(SUN_DIR, this.sunX);
  private shadowHalf = 0;
  private probe = new THREE.Raycaster();
  private probeHit = new THREE.Vector3();
  private probeNdc = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private night = 0;
  private time = 0;
  private blasts: Blast[] = [];
  /** Куда смотрят ворота бункера: дорогу провели с другой стороны - бункер перерисовывается. */
  private bunkerFace = -1;
  /** Видимые сутки: смена дня и ночи отвязана от игровых дней, это только картинка. */
  readonly cycle = new DayCycle();

  constructor(canvas: HTMLCanvasElement, private world: World, labelLayer: HTMLElement, quality: QualityProfile = HIGH_QUALITY) {
    this.tactical = new TacticalView(labelLayer);
    patchyGrass(this.material);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality.maxPixelRatio));
    // ?fx=-shadows - сравнение вида и стоимости эффектов
    this.renderer.shadowMap.enabled = fxFlags.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.outline = new OutlineRenderer(this.renderer);
    this.outline.setBloom(quality.nightBloom && fxFlags.bloom);
    // У рисованных спрайтов контура нет по Style Bible: светлая кромка и тень вместо линии
    this.outline.setOutline(fxFlags.outline && !this.sprites);
    this.nightLights = new NightLights(this.scene, quality);
    this.searchlight = new Searchlight(quality);
    this.scene.add(this.searchlight.group);

    this.scene.background = new THREE.Color(PALETTE.sky);
    this.fog = new THREE.Fog(PALETTE.fog, 400, 900);
    this.scene.fog = this.fog;
    this.hemi = new THREE.HemisphereLight(HEMI_SKY, HEMI_GROUND, HEMI);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(SUN_COLOR, SUN);
    this.sun = sun;
    const s = world.size;
    // Положение солнца и область теней ставит fitShadows под кадр камеры
    sun.target.position.set(s / 2, 0, s / 2);
    sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 60);
    sun.castShadow = true;
    sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    sun.shadow.intensity = 0.9;
    this.scene.add(sun, sun.target);

    // Пожар у места падения: разгорается только ночью, в бою
    this.fire = new THREE.PointLight(0xff8a3a, 0, 6, 2);
    this.scene.add(this.fire);

    this.perRow = Math.ceil(s / CHUNK);
    for (let i = 0; i < this.perRow * this.perRow; i++) {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.chunks.push(mesh);
      this.dirty.add(i);
    }

    const quad = new THREE.PlaneGeometry(0.94, 0.94).rotateX(-Math.PI / 2);
    this.preview = new THREE.InstancedMesh(quad, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }), s * s);
    this.preview.count = 0;
    this.preview.renderOrder = 2;
    // Границы набора считаются один раз, пока он пуст, - без этого он навсегда отсекается
    this.preview.frustumCulled = false;
    this.preview.userData.noOutline = true;
    this.scene.add(this.preview);
    this.overlayMesh = new THREE.InstancedMesh(quad, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }), s * s);
    this.overlayMesh.count = 0;
    this.overlayMesh.renderOrder = 1;
    this.overlayMesh.frustumCulled = false;
    this.overlayMesh.userData.noOutline = true;
    this.scene.add(this.overlayMesh);
    this.scene.add(this.raidView.group);
    this.scene.add(this.damage.group);
    this.scene.add(this.recovery.group);
    this.scene.add(this.tactical.group);
    this.traffic = new Traffic(this.map, quality.maxCars, Math.max(2, Math.floor(quality.maxPeople / 2)));
    // С рисованными спрайтами машины - картинки, 3D-модели только едут
    if (!this.sprites) this.scene.add(this.traffic.group);
    this.signs = new RoadSigns();
    this.scene.add(this.signs.group);
    // Картинки людей дешевле 3D-моделей: с рисованной графикой улицы живее, как на макете
    this.pedestrians = new Pedestrians(this.map, this.sprites ? Math.max(quality.maxPeople, 60) : quality.maxPeople);
    this.pedestrians.setTraffic(this.traffic);
    this.traffic.onCrossing = (cell) => this.pedestrians.onCrossing(cell);
    // С рисованными спрайтами люди - картинки, 3D-модели только считают путь
    if (this.sprites) this.scene.add(this.sprites.group);
    else this.scene.add(this.pedestrians.group);
    // Дворы многоэтажек у камеры: дети на площадке, соседи у скамеек - половина бюджета людей
    this.yardLife = new YardLife(this.sprites ? 0 : Math.max(4, Math.floor(quality.maxPeople / 2)));
    this.scene.add(this.yardLife.group);
    // Башенные краны строек (с рисованными спрайтами краны рисует слой спрайтов)
    if (!this.sprites) this.scene.add(this.construction.group);
    this.fogView = new FogView(s);
    this.scene.add(this.fogView.group);
    this.toxicHaze = new ToxicHaze(s);
    this.scene.add(this.toxicHaze.group);
    this.wasteland = new WastelandView(labelLayer);
    this.wasteland.spriteApc = !!this.sprites;
    this.scene.add(this.wasteland.group);
    this.band = new BandView(labelLayer);
    this.scene.add(this.band.group);
    this.scene.add(this.sectors.group);
    this.scene.add(this.squads.group);
    this.scene.add(this.cargo.group);
    this.scene.add(this.battle.group);
    this.nightLights.blackout = this.battle.darkCells;
    this.setSky();
    // Броневик едет с мигалкой: машины на его клетках останавливаются
    this.traffic.onConvoy = (cell) => this.wasteland.convoyCells(this.world).includes(cell) || this.recovery.occupiesRoad(cell);
  }

  setSize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.outline.setSize(w, h);
  }

  /** Качество из настроек: разрешение рендера, карта теней и ночное свечение применяются сразу. */
  setQuality(q: QualityProfile) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.maxPixelRatio));
    // Карта теней пересоздаётся под новым размером: иначе осталась старая
    if (this.sun.shadow.mapSize.x !== q.shadowMapSize) {
      this.sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
    }
    this.outline.setBloom(q.nightBloom && fxFlags.bloom);
  }

  /** Подсветка клеток под инструментом: голубая - можно, красная - нельзя, жёлтая - радиус действия. */
  setPreview(cells: { x: number; y: number; ok: boolean; area?: boolean }[]) {
    this.preview.count = cells.length;
    cells.forEach((c, i) => {
      this.tmp.position.set(c.x + 0.5, 0.08, c.y + 0.5);
      this.tmp.updateMatrix();
      this.preview.setMatrixAt(i, this.tmp.matrix);
      this.preview.setColorAt(i, this.color.setHex(c.area ? 0xffd66b : c.ok ? 0x4fc3ff : 0xff4d4d));
    });
    this.preview.instanceMatrix.needsUpdate = true;
    if (this.preview.instanceColor) this.preview.instanceColor.needsUpdate = true;
  }

  /** Над планетой - чёрное небо, над городом - обычное. */
  private setSky() {
    const moon = !!this.world.colony;
    this.daySky.setHex(moon ? 0x232a38 : PALETTE.sky);
    setSpacesuits(moon);
    this.traffic.setMoon(moon);
  }

  setOverlay(mode: Overlay) {
    this.overlayMode = mode;
    this.overlayRevision = -1;
  }

  /** Подменить мир (загрузка/новая игра) - всё перестраивается. */
  setWorld(w: World) {
    this.world = w;
    this.setSky();
    this.sectors.reset();
    this.squads.reset();
    this.cargo.reset();
    this.map.reset();
    this.traffic.reset();
    this.signs.reset();
    this.pedestrians.reset();
    this.yardLife.reset();
    this.construction.reset();
    this.fogView.reset();
    this.wasteland.reset();
    this.band.reset();
    this.damage.reset();
    this.recovery.reset();
    this.chunks.forEach((_, i) => this.dirty.add(i));
    this.fresh = true;
    this.overlayRevision = -1;
  }

  /** Отладочная проверка графа улиц (только dev): пустой массив - всё верно. */
  checkStreets(): string[] {
    this.map.update(this.world);
    return checkStreetGraph(this.world, this.map.graph);
  }

  /** Отладочный прогон графа полос (только dev): ошибки, счёт полос и манёвров. */
  checkLanes(): string[] {
    this.map.update(this.world);
    return laneReport(this.world, this.map);
  }

  /** Отладочный отчёт о машинах (только dev). */
  trafficReport(): string[] {
    return this.traffic.report();
  }

  /** Чанки всех клеток не дальше r от данной: рисунок клетки зависит от соседей. */
  private markAround(idx: number, r: number) {
    const size = this.world.size, x = idx % size, y = Math.floor(idx / size);
    const c = (v: number) => Math.floor(THREE.MathUtils.clamp(v, 0, size - 1) / CHUNK);
    for (let cy = c(y - r); cy <= c(y + r); cy++) for (let cx = c(x - r); cx <= c(x + r); cx++) this.dirty.add(cy * this.perRow + cx);
  }

  private drainChanges() {
    const w = this.world;
    if (w.bunker && w.changes.length) {
      const face = bunkerFace(w, w.bunker.root);
      if (face !== this.bunkerFace) {
        this.bunkerFace = face;
        w.changes.push(w.bunker.root);
      }
    }
    for (const idx of w.changes) {
      const x = idx % w.size, y = Math.floor(idx / w.size);
      // Соседние клетки тоже: разметка дорог и фасады зависят от соседей
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w.size || ny >= w.size) continue;
        this.dirty.add(Math.floor(ny / CHUNK) * this.perRow + Math.floor(nx / CHUNK));
        // Дорога у дальней клетки службы 2x2 может повернуть весь двор в соседнем чанке.
        const root = w.tiles[ny * w.size + nx].root;
        const def = root >= 0 ? w.tiles[root].def : null;
        if (def === 'school' || def === 'clinic' || def === 'bus_depot') {
          this.dirty.add(Math.floor(Math.floor(root / w.size) / CHUNK) * this.perRow + Math.floor((root % w.size) / CHUNK));
        }
      }
    }
    w.changes.length = 0;
  }

  private updateOverlay() {
    const w = this.world;
    if (this.overlayMode === 'none') {
      this.overlayMesh.count = 0;
      return;
    }
    if (this.overlayRevision === w.revision) return;
    this.overlayRevision = w.revision;
    let n = 0;
    const env = this.overlayMode === 'pollution' || this.overlayMode === 'services' ? cityEnv(w) : null;
    w.tiles.forEach((t, i) => {
      let color = -1;
      if (env) color = this.envColor(t, i, env);
      else if (t.object === 'zone') color = (this.overlayMode === 'power' ? t.powered : t.watered) ? 0x4fc3ff : 0xff4d4d;
      else if (t.object === 'building') {
        const def = BUILDING_BY_ID[t.def!];
        if ((this.overlayMode === 'power' && def?.power) || (this.overlayMode === 'water' && def?.water)) color = 0xffd66b;
        else if (this.overlayMode === 'power' && def?.needsPower) color = t.powered ? 0x4fc3ff : 0xff4d4d;
      }
      if (color < 0) return;
      this.tmp.position.set((i % w.size) + 0.5, 0.07, Math.floor(i / w.size) + 0.5);
      this.tmp.updateMatrix();
      this.overlayMesh.setMatrixAt(n, this.tmp.matrix);
      this.overlayMesh.setColorAt(n, this.color.setHex(color));
      n++;
    });
    this.overlayMesh.count = n;
    this.overlayMesh.instanceMatrix.needsUpdate = true;
    if (this.overlayMesh.instanceColor) this.overlayMesh.instanceColor.needsUpdate = true;
  }

  /** Цвет клетки в слоях грязи и услуг, -1 - не подсвечивать. */
  private envColor(t: World['tiles'][number], i: number, env: ReturnType<typeof cityEnv>): number {
    if (t.terrain === 'water') return -1;
    const def = t.object === 'building' ? BUILDING_BY_ID[t.def!] : undefined;
    if (this.overlayMode === 'pollution') {
      // Источники грязи: промзона, генератор, шахта
      if ((t.object === 'zone' && t.zone === 'I' && builtLevel(t) > 0) || (def && (t.def === 'plant' || t.def === 'mine'))) return SOURCE;
      if (t.terrain === 'contaminated') return TOXIC;
      return env.polluted[i] ? SMOG : -1;
    }
    if (def?.service) return SOURCE;
    const c = env.cover[i];
    if (c === 3) return BOTH;
    if (c === 1) return SCHOOL;
    if (c === 2) return CLINIC;
    // Жильё без школы и лазарета - красным: тут дом не вырастет до 3 уровня
    return t.object === 'zone' && t.zone === 'R' ? NO : -1;
  }

  render(camera: THREE.Camera, dt: number) {
    this.time += dt;
    // Куда попали снаряды НЛО: жителям рядом с попаданием падать. Снимок - до того, как
    // налёт заберёт эффекты из w.fx
    this.blasts.length = 0;
    for (const f of this.world.fx) if (f.type === 'explosion') this.blasts.push({ x: f.x / 100, z: f.y / 100 });
    this.pedestrians.setBlasts(this.blasts);
    this.pedestrians.setThreats(this.band.threats(this.world));
    // Банда и автобой забирают свои выстрелы до того, как налёт очистит эффекты
    this.band.update(this.world, camera, dt, this.wasteland.apcPosition);
    // Эффекты достаются бою раньше, чем налёт их заберёт и очистит
    this.tactical.update(this.world.mission, this.world.revision, camera, dt, null, this.world.fx);
    this.raidView.update(this.world, dt);
    // Налёт: сумерки, как на эскизе ночной атаки. Бой: ночь с пожаром у тарелки.
    const m = this.raidView.mood;
    const mission = this.world.mission;
    this.night += ((mission ? 1 : 0) - this.night) * Math.min(1, dt * 1.5);
    // Светофоры и видимые сутки идут вместе с игровым временем: на паузе и в бою стоят
    const siege = this.world.colony?.battle;
    this.battleNight += ((siege ? 1 : 0) - this.battleNight) * Math.min(1, dt * 2);
    const speed = this.world.over || mission || siege ? 0 : SPEED_FACTOR[this.world.speed];
    this.cycle.advance(dt, speed);
    const hour = siege ? BattleView.HOUR : this.cycle.hour;
    const [skyNight, sunset] = skyAt(this.cycle.hour);
    const cityNight = Math.max(skyNight, this.battleNight);
    // Ночь боя перекрывает ночь города; закат - тёплым светом, как сумерки налёта
    const dark = 1 - (1 - this.night) * (1 - cityNight * CITY_NIGHT);
    const dusk = Math.max(m, sunset * 0.35);
    // На Луне нет воздуха: свет белый весь день, заря почти не красит землю
    const moon = !!this.world.colony;
    const warm = (1 - m) * sunset * (moon ? 0.15 : 1);
    (this.scene.background as THREE.Color).copy(this.daySky).lerp(this.duskSky, dusk).lerp(this.nightSky, dark);
    this.hemi.intensity = HEMI * (1 - dusk * 0.68) - dark * (HEMI - NIGHT_HEMI_LEVEL);
    this.hemi.color.setHex(HEMI_SKY).lerp(this.color.setHex(hour < 12 ? DAWN_SKY : EVENING_SKY), warm * 0.4).lerp(this.color.setHex(NIGHT_HEMI), dark);
    this.hemi.groundColor.setHex(moon ? 0xa9abb2 : HEMI_GROUND).lerp(this.color.setHex(NIGHT_GROUND), dark);
    this.sun.intensity = SUN - dusk * 1.9 - dark * (SUN - NIGHT_SUN_LEVEL);
    this.sun.color.setHex(moon ? 0xfff3e2 : SUN_COLOR).lerp(this.color.setHex(0xff9a6a), m).lerp(this.color.setHex(LOW_SUN), warm * 0.7).lerp(this.moonColor, dark);
    moonSoil.update(moon, this.tmpDir.subVectors(this.sun.target.position, this.sun.position));
    this.fog.color.copy(this.scene.background as THREE.Color);
    // Туман сгущается только в бою: ночной город остаётся виден целиком
    const night = this.night;
    this.fog.near = 400 - night * 280;
    this.fog.far = 900 - night * 690;
    // План улиц: входы, зебры и маршруты общие для машин, пешеходов и отрисовки дорог
    const mapUpdate = this.map.update(this.world);
    for (const idx of mapUpdate.redraw) this.markAround(idx, 2);
    this.map.advanceSignals(dt * speed);
    this.signs.update(this.map);
    this.signs.group.visible = !mission;
    this.traffic.update(this.world, hour, this.cycle.index, dark, dt);
    this.pedestrians.update(this.world, hour, this.cycle.index, dt);
    // Куда смотрит камера: луч из центра экрана до земли
    const ray = camera.getWorldDirection(this.tmpDir);
    if (ray.y < -0.05) {
      const k = -camera.position.y / ray.y;
      this.focus.x = camera.position.x + ray.x * k;
      this.focus.z = camera.position.z + ray.z * k;
    }
    this.yardLife.update(this.world, hour, dt, this.focus, this.band.threats(this.world));
    this.construction.update(this.world, dt, this.focus);
    // В бою огни улицы собираются вокруг места боя; клетки боя мельче клеток города в CELLS раз
    const focus = mission ? { x: (mission.ox + mission.w / 2) / CELLS, z: (mission.oy + mission.h / 2) / CELLS } : undefined;
    this.nightLights.mapSize = this.world.size;
    this.battle.update(this.world, this.time, dt);
    this.sectors.group.visible = !siege;
    this.nightLights.update(hour, dark, camera, dt, focus);
    // Прожектор ПВО: ночью ходит по небу, при налёте доворачивается к тарелке
    this.searchlight.update(this.time, this.world.raid ? this.raidView.target : null, dark);
    if (mapUpdate.places) {
      this.traffic.repopulate();
      this.pedestrians.repopulate();
    }
    if (mission) {
      // Огонь горит неровно: два несоизмеримых колебания дают живую дрожь
      const flicker = 0.8 + 0.2 * Math.sin(this.time * 11.3) * Math.sin(this.time * 5.7);
      this.fire.position.set((mission.ox + mission.w / 2) / CELLS, 0.5, (mission.oy + mission.h / 2) / CELLS);
      this.fire.intensity = night * 11 * flicker;
    } else {
      this.fire.intensity = 0;
    }
    this.drainChanges();
    // Новый мир строится целиком сразу, дальше - понемногу: сначала то, на что смотрит камера
    const queue = [...this.dirty];
    if (!this.fresh && queue.length > 1) {
      const far = (i: number) => ((i % this.perRow) * CHUNK + CHUNK / 2 - this.focus.x) ** 2 + (Math.floor(i / this.perRow) * CHUNK + CHUNK / 2 - this.focus.z) ** 2;
      queue.sort((a, b) => far(a) - far(b));
    }
    const started = performance.now();
    for (const i of queue) {
      const mesh = this.chunks[i];
      const built = buildChunkGeometry(this.world, (i % this.perRow) * CHUNK, Math.floor(i / this.perRow) * CHUNK, CHUNK, this.map, this.sprites?.paints);
      mesh.geometry.dispose();
      mesh.geometry = built.geometry;
      this.chunkLights[i] = built.lights;
      this.dirty.delete(i);
      if (!this.fresh && performance.now() - started > REBUILD_MS) break;
    }
    this.fresh = false;
    // Список огней пересобирается, когда перестроена вся очередь
    const rebuilt = queue.length > 0 && !this.dirty.size;
    if (rebuilt) {
      this.sprites?.markDirty();
      this.nightLights.setAnchors(this.chunkLights);
      this.syncAa();
    }
    this.updateOverlay();
    this.sectors.update(this.world, this.time);
    this.squads.update(this.world, dt, this.selectedSquad, camera);
    this.cargo.update(this.world, dt, this.time);
    this.fogView.update(this.world);
    this.fogView.group.visible = !mission;
    this.toxicHaze.update(this.world, this.time, dark);
    this.damage.update(this.world, dt, this.focus, !mission);
    this.recovery.update(this.world, dt);
    if (mission) this.toxicHaze.group.visible = false;
    this.wasteland.update(this.world, camera, dt, this.world.research.done.includes('MetalDetector'));
    if (this.sprites) {
      this.spriteTint.copy(SPRITE_DAY).lerp(SPRITE_DUSK, Math.min(1, dusk * 0.8 + warm * 0.4)).lerp(SPRITE_NIGHT, dark);
      const apc = this.wasteland.apcPosition;
      this.sprites.update(this.world, camera, dt, this.spriteTint, dark, this.figures(), this.map.crossings, {
        cars: this.traffic.vehicles(),
        apc: apc ? { x: apc.x, z: apc.z, yaw: this.wasteland.apcYaw, siren: this.wasteland.sirenState } : null,
      });
    }
    this.fitShadows(camera);
    // Свечение огней - с вечера и при налёте; днём оно давало светлый ореол у белых предметов
    this.outline.setGlow(THREE.MathUtils.clamp(Math.max(dark * 1.6, m, sunset * 0.6), 0, 1));
    this.outline.render(this.scene, camera);
  }

  /**
   * Область теней - только видимая земля (FR-002): чем ближе камера, тем мельче тексель и чётче
   * тени. Края кадра пускаются лучами на землю и переводятся в пространство солнца; карта теней
   * накрывает их квадратом. Размер меняется ступенями, центр стоит на сетке текселей -
   * при сдвиге и вращении камеры тени не дрожат.
   */
  private fitShadows(camera: THREE.Camera) {
    const size = this.world.size;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, y] of VIEW_PROBES) {
      this.probe.setFromCamera(this.probeNdc.set(x, y), camera);
      const ray = this.probe.ray;
      let p = ray.intersectPlane(this.groundPlane, this.probeHit);
      // Луч в небо или за горизонт - берём точку на разумной дальности
      if (!p || p.distanceTo(ray.origin) > 400) p = ray.at(400, this.probeHit).setY(0);
      p.x = THREE.MathUtils.clamp(p.x, -2, size + 2);
      p.z = THREE.MathUtils.clamp(p.z, -2, size + 2);
      const u = p.dot(this.sunX), v = p.dot(this.sunY);
      u0 = Math.min(u0, u); u1 = Math.max(u1, u);
      v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const need = Math.max(u1 - u0, v1 - v0) / 2 + 1;
    // Ступени по 19%: при плавном приближении карта теней не пересчитывается каждый кадр
    const half = Math.max(4, 2 ** (Math.ceil(Math.log2(need) * 4) / 4));
    const cam = this.sun.shadow.camera;
    if (half !== this.shadowHalf) {
      this.shadowHalf = half;
      Object.assign(cam, { left: -half, right: half, top: half, bottom: -half, near: 1, far: half * 4 + 80 });
      cam.updateProjectionMatrix();
    }
    const texel = (2 * half) / this.sun.shadow.mapSize.x;
    const cu = Math.round((u0 + u1) / 2 / texel) * texel;
    const cv = Math.round((v0 + v1) / 2 / texel) * texel;
    // Центр на земле: точка с координатами (cu, cv) в плоскости солнца, опущенная по лучу на y = 0
    const w = -(this.sunY.y * cv) / SUN_DIR.y;
    const target = this.sun.target.position;
    target.set(0, 0, 0).addScaledVector(this.sunX, cu).addScaledVector(this.sunY, cv).addScaledVector(SUN_DIR, w);
    this.sun.position.copy(target).addScaledVector(SUN_DIR, half * 2 + 40);
  }

  /** Жители на улицах для слоя спрайтов: модель - в одежду, ребёнок - меньше. */
  private *figures(): Generator<Figure> {
    for (const f of this.pedestrians.figures()) {
      const kind = `civ${CIVILIAN_NAMES.indexOf(f.model) % 3}` as PersonKind;
      yield { id: f.id, x: f.x, z: f.z, yaw: f.yaw, walking: f.walking, kind, scale: f.child ? 0.72 : 1 };
    }
  }

  /** Прожектор стоит у установки ПВО ближе к центру города: там его луч виднее всего. */
  private syncAa() {
    const size = this.world.size;
    const cx = size / 2, cy = size / 2;
    let best = Infinity, bx = 0, by = 0;
    for (let i = 0; i < this.world.tiles.length; i++) {
      const t = this.world.tiles[i];
      if (t.object !== 'building' || !t.def) continue;
      if (BUILDING_BY_ID[t.def]?.category !== 'defense') continue;
      const x = (i % size) + 0.5, y = Math.floor(i / size) + 0.5;
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      if (d < best) {
        best = d;
        bx = x;
        by = y;
      }
    }
    if (best < Infinity) this.searchlight.setPosition(bx, by);
  }
}
