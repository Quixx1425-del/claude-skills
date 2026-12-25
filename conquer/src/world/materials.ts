import * as THREE from 'three';
import * as T from './textures';

const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
const phys = (p: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(p);
const cloth = (a: string, b: string, meters?: number, threads?: number) =>
  phys({ ...T.weave(a, b, meters, threads), bumpScale: 0.9, roughness: 0.95, sheen: 0.45, sheenRoughness: 0.6, sheenColor: new THREE.Color(a) });

/** Alle Materialien der Welt. Sie entstehen erst bei der ersten Verwendung und werden dann geteilt. */
const FACTORIES = {
  floor: () => phys({ ...T.planks('#c39a6b', '#8a6039'), bumpScale: 1.6, roughness: 0.52, clearcoat: 0.22, clearcoatRoughness: 0.38 }),
  wall: () => std({ ...T.plaster('#e6dfd2'), bumpScale: 0.5, roughness: 0.94 }),
  accentWall: () => std({ ...T.plaster('#4e6d68'), bumpScale: 0.5, roughness: 0.92 }),
  wallCut: () => std({ color: '#f1ece2', roughness: 0.9 }),
  trim: () => std({ color: '#f2eee6', roughness: 0.5 }),
  plinth: () => std({ color: '#2a2622', roughness: 0.8 }),
  oak: () => phys({ ...T.wood('#c79a66', '#94663a', 31), bumpScale: 0.6, roughness: 0.55, clearcoat: 0.15, clearcoatRoughness: 0.5 }),
  pine: () => std({ ...T.wood('#dab98a', '#b98e5b', 44), bumpScale: 0.6, roughness: 0.7 }),
  walnut: () => phys({ ...T.wood('#6f4c36', '#503424', 52), bumpScale: 0.6, roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.45 }),
  lacquer: () => phys({ color: '#e9e3d8', roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.35 }),
  linen: () => cloth('#e8e0d0', '#cfc4b0'),
  duvetOld: () => cloth('#8d9aa3', '#74818b'),
  duvetNew: () => cloth('#c2694a', '#9c4b32'),
  blanket: () => cloth('#d9b36a', '#b08a45', 0.4, 36),
  curtain: () => { const m = cloth('#efe6d4', '#d8ccb6', 0.3); m.side = THREE.DoubleSide; return m; },
  meshFabric: () => cloth('#2b2f31', '#17191b', 0.12, 40),
  seat: () => cloth('#3c4a4a', '#28332f', 0.16, 44),
  rug: () => std({ ...T.rug('#ddd1bb', '#8d4a35'), bumpScale: 2.2, roughness: 1 }),
  black: () => std({ color: '#191b1d', roughness: 0.42, metalness: 0.1 }),
  graphite: () => std({ color: '#2d3033', roughness: 0.55, metalness: 0.25 }),
  keycap: () => std({ color: '#d9d6cf', roughness: 0.6 }),
  greyPlastic: () => std({ color: '#8b8d8c', roughness: 0.5 }),
  steel: () => std({ color: '#b9bcbd', roughness: 0.28, metalness: 0.95 }),
  blackMetal: () => std({ color: '#1c1e1f', roughness: 0.45, metalness: 0.7 }),
  brass: () => std({ color: '#c79a4b', roughness: 0.3, metalness: 0.95 }),
  radiator: () => phys({ color: '#efece5', roughness: 0.35, clearcoat: 0.4 }),
  ceramic: () => phys({ color: '#d9cdb9', roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.25 }),
  ceramicRed: () => phys({ color: '#c4502f', roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.15 }),
  soil: () => std({ color: '#33251b', roughness: 1 }),
  leaf: () => phys({ color: '#39603c', roughness: 0.62, specularIntensity: 0.35, side: THREE.DoubleSide }),
  leafLight: () => phys({ color: '#6b9445', roughness: 0.6, specularIntensity: 0.4, side: THREE.DoubleSide }),
  stem: () => std({ color: '#56713f', roughness: 0.7 }),
  paper: () => std({ color: '#f3eee2', roughness: 0.9 }),
  sticky: () => std({ color: '#ecc655', roughness: 0.9 }),
  books: () => std({ vertexColors: true, roughness: 0.72 }),
  cardboard: () => std({ ...T.cardboard(), bumpScale: 0.4, roughness: 0.95 }),
  tape: () => phys({ color: '#d8bd8c', roughness: 0.25, clearcoat: 0.6 }),
  coffee: () => std({ color: '#2b160c', roughness: 0.15 }),
  glass: () => phys({ color: '#aebfc2', roughness: 0.12, specularIntensity: 0.35, transparent: true, opacity: 0.1, envMapIntensity: 1.6, depthWrite: false }),
  smokedGlass: () => phys({ color: '#20282b', roughness: 0.08, transparent: true, opacity: 0.32, envMapIntensity: 1.8, depthWrite: false }),
  board: () => std({ color: '#16231f', roughness: 0.6, metalness: 0.3 }),
  shadowOnly: () => { const m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); m.side = THREE.DoubleSide; return m; },
} satisfies Record<string, () => THREE.Material>;

export type MatName = keyof typeof FACTORIES;
const cache = new Map<MatName, THREE.Material>();
export function mat(name: MatName): THREE.Material {
  let m = cache.get(name);
  if (!m) { m = FACTORIES[name](); m.name = name; cache.set(name, m); }
  return m;
}
