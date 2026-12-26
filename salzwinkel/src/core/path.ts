/** A* über ganzzahlige Knoten; `next` meldet Nachbarn mit Kosten. */
export function astar(n: number, start: number, goal: number, h: (a: number) => number, next: (a: number, visit: (b: number, cost: number) => void) => void, limit = 60000): number[] | null {
  if (start === goal) return [start]
  const g = new Float32Array(n).fill(Infinity)
  const from = new Int32Array(n).fill(-1)
  const heap: number[] = [start]
  const key: number[] = [h(start)]
  g[start] = 0
  const push = (v: number, k: number) => {
    let i = heap.length
    heap.push(v)
    key.push(k)
    while (i) {
      const p = (i - 1) >> 1
      if (key[p] <= k) break
      heap[i] = heap[p]
      key[i] = key[p]
      i = p
    }
    heap[i] = v
    key[i] = k
  }
  const pop = () => {
    const top = heap[0]
    const v = heap.pop()!
    const k = key.pop()!
    if (heap.length) {
      let i = 0
      for (;;) {
        let c = i * 2 + 1
        if (c >= heap.length) break
        if (c + 1 < heap.length && key[c + 1] < key[c]) c++
        if (key[c] >= k) break
        heap[i] = heap[c]
        key[i] = key[c]
        i = c
      }
      heap[i] = v
      key[i] = k
    }
    return top
  }
  const closed = new Uint8Array(n)
  while (heap.length && limit-- > 0) {
    const a = pop()
    if (a === goal) {
      const out = [a]
      for (let p = from[a]; p >= 0; p = from[p]) out.push(p)
      return out.reverse()
    }
    if (closed[a]) continue
    closed[a] = 1
    next(a, (b, c) => {
      if (g[a] + c < g[b] - 1e-6) {
        g[b] = g[a] + c
        from[b] = a
        push(b, g[b] + h(b))
      }
    })
  }
  return null
}
