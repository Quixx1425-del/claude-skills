// Wheel: 30 fields, the server picks one at random (crypto), payout = bet × multiplier.
// Every risk level pays back exactly 99 % on average (sum of fields = 29.7 × 100).
const rep = (a, n) => Array.from({ length: n }, () => a).flat();
export const WHEELS = {
  low: { id: 'low', label: 'Niedrig', m100: rep([150, 120, 120, 120, 0, 120, 120, 120, 120, 0], 3) },
  medium: { id: 'medium', label: 'Mittel', m100: rep([0, 190, 0, 150, 0, 200, 0, 150, 0, 300], 3) },
  high: { id: 'high', label: 'Hoch', m100: [...Array(29).fill(0), 2970] },
};
export const WHEEL_N = 30;
export const wheelColor = (m) => (m === 0 ? '#2b2754' : m < 140 ? '#3df5b2' : m < 180 ? '#8ff0ff' : m < 250 ? '#ffc857' : m < 1000 ? '#ff9a3d' : '#ff3d6e');
