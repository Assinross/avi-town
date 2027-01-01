// Машина отряда: шестиколёсный броневик колонии. Размеры - как у прежнего (0.36 длиной), масштаб даёт squadView.
import * as THREE from 'three';
import { GeoBuilder } from '../builder';
import { roadTop } from '../cityMap';
import { C } from './kit';

export function roverApc(): THREE.BufferGeometry {
  const g = new GeoBuilder();
  const t = roadTop();
  for (const z of [-0.125, 0, 0.125]) for (const x of [-0.088, 0.088]) {
    g.cylinder(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(x + 0.018, t + 0.036, z), 0.038, 0.036, C.black, 10, C.steel);
  }
  g.box(0, t + 0.035, 0, 0.14, 0.03, 0.35, C.dark);
  g.box(0, t + 0.062, -0.02, 0.165, 0.07, 0.29, C.shell, 0, C.grey);
  g.box(0, t + 0.075, -0.02, 0.169, 0.018, 0.292, C.blue);
  // Нос скосом и лобовое стекло
  g.boxM(new THREE.Matrix4().makeRotationX(0.6).setPosition(0, t + 0.062, 0.13), 0.15, 0.065, 0.045, C.shell);
  g.boxM(new THREE.Matrix4().makeRotationX(-0.5).setPosition(0, t + 0.098, 0.13), 0.12, 0.03, 0.012, C.window);
  for (const s of [-1, 1]) g.box(s * 0.083, t + 0.1, 0.06, 0.004, 0.022, 0.06, C.window);
  // Башенка с пушкой, антенна, ящики на корме
  g.lathe(new THREE.Matrix4().makeTranslation(0, t + 0.132, -0.01), [[0.055, 0], [0.045, 0.035], [0, 0.042]], 10, [C.grey, C.blue]);
  g.box(0, t + 0.147, 0.085, 0.018, 0.018, 0.14, C.dark);
  g.box(-0.05, t + 0.132, -0.13, 0.05, 0.03, 0.05, C.foil);
  g.box(0.04, t + 0.132, -0.13, 0.06, 0.022, 0.05, C.orange);
  g.box(0.065, t + 0.13, -0.06, 0.005, 0.12, 0.005, C.steel);
  g.box(0, t + 0.085, -0.168, 0.1, 0.04, 0.006, C.dark);
  for (const s of [-1, 1]) g.box(s * 0.055, t + 0.075, 0.158, 0.022, 0.014, 0.01, 0xf4ecc8);
  return g.build();
}
