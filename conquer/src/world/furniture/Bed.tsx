import { cushion, duvet, lathe, latheHard, pillow } from '../geometry';
import { Block, Part, Rod } from '../parts';

/** Polsterbett mit Lattenrahmen, Matratze, Kissen und fallender Decke. Kopfende zeigt nach -z. */
export function Bed({ fresh }: { fresh: boolean }) {
  const w = 1.46; const l = 2.02;
  return (
    <group position={[1.66, 0, -1.03]}>
      {[-1, 1].map((s) => <Block key={s} size={[0.035, 0.2, l]} r={0.01} m="oak" grain="z" position={[s * (w / 2), 0.26, 0]} />)}
      <Block size={[w + 0.035, 0.2, 0.035]} r={0.01} m="oak" position={[0, 0.26, l / 2]} />
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => <Rod key={`${x}${z}`} radius={0.018} top={0.028} height={0.2} m="oak" position={[x * (w / 2 - 0.06), 0.09, z * (l / 2 - 0.08)]} />)}
      <group position={[0, 0.66, -l / 2 - 0.005]}>
        <Block size={[w + 0.08, 0.78, 0.035]} r={0.016} m="oak" position={[0, 0, -0.025]} />
        {[-1, 0, 1].map((s) => <Part key={s} geo={cushion('head', 0.48, 0.6, 0.075)} m={fresh ? 'linen' : 'duvetOld'} rotation-x={Math.PI / 2} position={[s * 0.485, 0.05, 0.035]} />)}
      </group>
      <Block size={[w - 0.05, 0.2, l - 0.04]} r={0.06} m="linen" position={[0, 0.42, 0]} />
      <Part geo={pillow('a', 0.68, 0.46, 0.2, 3)} m="linen" position={[-0.34, 0.6, -0.72]} rotation={[0.26, 0.06, 0]} />
      <Part geo={pillow('b', 0.68, 0.46, 0.2, 8)} m="linen" position={[0.35, 0.6, -0.71]} rotation={[0.3, -0.08, 0.03]} />
      <Part geo={duvet('main', w - 0.02, 1.36, 0.25, 0.055, 4)} m={fresh ? 'duvetNew' : 'duvetOld'} position={[0, 0.51, 0.34]} />
      <Block size={[w + 0.04, 0.05, 0.22]} r={0.024} m="linen" position={[0, 0.575, -0.36]} rotation-x={-0.05} />
      {fresh && <>
        <Part geo={duvet('throw', w + 0.05, 0.42, 0.2, 0.05, 11)} m="blanket" position={[0, 0.555, 0.62]} />
        <Part geo={pillow('c', 0.42, 0.42, 0.16, 12)} m="blanket" position={[-0.1, 0.7, -0.5]} rotation={[0.75, 0.25, 0]} />
      </>}
    </group>
  );
}

export function Nightstand() {
  return (
    <group position={[0.62, 0, -1.82]}>
      <Block size={[0.4, 0.3, 0.36]} r={0.012} m="oak" position={[0, 0.35, 0]} />
      <Block size={[0.36, 0.12, 0.012]} r={0.004} m="lacquer" position={[0, 0.42, 0.18]} />
      <Block size={[0.36, 0.12, 0.012]} r={0.004} m="lacquer" position={[0, 0.285, 0.18]} />
      {[0.42, 0.285].map((y) => <Rod key={y} radius={0.009} top={0.011} height={0.02} m="brass" rotation-x={Math.PI / 2} position={[0, y, 0.195]} />)}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => <Rod key={`${x}${z}`} radius={0.009} top={0.016} height={0.21} m="oak" position={[x * 0.16, 0.1, z * 0.14]} rotation={[z * 0.08, 0, -x * 0.08]} />)}
      <group position={[0.02, 0.5, -0.03]}>
        <Part geo={lathe('nightbase', [[0.001, 0], [0.06, 0.002], [0.075, 0.04], [0.05, 0.1], [0.018, 0.15], [0.014, 0.19]])} m="ceramicRed" />
        <Part geo={latheHard('nightshade', [[0.075, 0.33], [0.115, 0.17], [0.113, 0.17], [0.073, 0.33]])} m="curtain" noShadow />
      </group>
      <Block size={[0.12, 0.022, 0.17]} r={0.004} m="accentWall" position={[-0.11, 0.512, 0.08]} rotation-y={0.3} />
      <Block size={[0.115, 0.016, 0.16]} r={0.003} m="paper" position={[-0.105, 0.531, 0.08]} rotation-y={0.12} />
    </group>
  );
}
