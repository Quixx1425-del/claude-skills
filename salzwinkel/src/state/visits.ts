/** Einkäufe je Ladenzelle, seit diese Stadt geöffnet ist */
const n = new Map<number, number>()
export const visits = {
  add: (key: number) => void n.set(key, (n.get(key) ?? 0) + 1),
  of: (keys: number[]) => keys.reduce((s, k) => s + (n.get(k) ?? 0), 0),
  clear: () => n.clear(),
}
