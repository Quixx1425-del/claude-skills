/** localStorage kann fehlen oder werfen (privater Modus, volles Kontingent). Beides darf das Spiel nicht stoppen. */
export function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch { return null; }
}
export function writeJson(key: string, value: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}
export function removeKey(key: string) {
  try { localStorage.removeItem(key); } catch { /* nichts zu löschen */ }
}
