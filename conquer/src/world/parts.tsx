import type { ThreeElements } from '@react-three/fiber';
import type { BufferGeometry, Material } from 'three';
import { rounded } from './geometry';
import { mat, type MatName } from './materials';

type MeshProps = Omit<ThreeElements['mesh'], 'geometry' | 'material'>;
const asMaterial = (m: MatName | Material) => (typeof m === 'string' ? mat(m) : m);

/** Mesh mit geteiltem Material und Schatten. Standardbaustein der ganzen Welt. */
export function Part({ geo, m, noShadow, ...props }: MeshProps & { geo: BufferGeometry; m: MatName | Material; noShadow?: boolean }) {
  return <mesh geometry={geo} material={asMaterial(m)} castShadow={!noShadow} receiveShadow {...props} />;
}
export function Block({ size, r, m, grain, ...props }: MeshProps & { size: [number, number, number]; r?: number; m: MatName | Material; grain?: 'x' | 'y' | 'z'; noShadow?: boolean }) {
  return <Part geo={rounded(...size, r, grain)} m={m} {...props} />;
}
export function Rod({ radius, top, height, m, seg = 24, ...props }: MeshProps & { radius: number; top?: number; height: number; m: MatName; seg?: number }) {
  return (
    <mesh material={mat(m)} castShadow receiveShadow {...props}>
      <cylinderGeometry args={[top ?? radius, radius, height, seg]} />
    </mesh>
  );
}
