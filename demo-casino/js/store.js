// Persistence layer.
//  - cloud: the artifact runtime's `db` capability. Each Claude user gets a
//    private document at data/users/<id>/account; it survives reloads and is
//    the same on every device.
//  - local: localStorage, for running the site on its own (index.html from
//    a web server). Supports several accounts protected by a password.
// Both expose the same small async interface used by account.js.

const LS_ACCOUNTS = 'lumora.accounts.v1';
const LS_SESSION = 'lumora.session.v1';
const LS_ACTIVE = 'lumora.active.v1';

function lsGet(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}
function lsSet(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(null), ms))]);
}

export async function connectCloud(onSlow) {
  if (typeof window === 'undefined' || !window.claude || typeof window.claude.use !== 'function') return null;
  const slow = setTimeout(() => onSlow && onSlow(), 6000);
  try {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return null;
    const uid = await withTimeout(user.id(), 15000);
    if (!uid) return null;
    return new CloudStore(db, uid);
  } catch {
    return null;
  } finally {
    clearTimeout(slow);
  }
}

class CloudStore {
  constructor(db, uid) {
    this.mode = 'cloud';
    this.db = db;
    this.uid = uid;
    this.ref = db.doc(`data/users/${uid}/account`);
    this.sessRef = db.doc(`data/users/${uid}/session`);
  }
  async load() {
    const snap = await this.retry(() => this.ref.get());
    return snap.exists ? JSON.parse(JSON.stringify(snap.data())) : null;
  }
  async save(state) {
    await this.retry(() => this.ref.set(state));
  }
  async retry(fn) {
    try { return await fn(); } catch (e) {
      if (e && (e.code === 'unavailable' || e.code === 'resource_exhausted')) {
        await new Promise((r) => setTimeout(r, 400 + Math.random() * 800));
        return fn();
      }
      throw e;
    }
  }
  // Single active window: the newest window that opens the account claims it,
  // the others pause. Prevents two tabs overwriting each other's balance.
  async claimSession(tab) {
    await this.retry(() => this.sessRef.set({ tab, at: Date.now() }));
  }
  watchSession(cb) {
    return this.sessRef.onSnapshot((snap) => {
      if (snap.metadata.hasPendingWrites || !snap.exists) return;
      cb(snap.data().tab);
    }, () => {});
  }
}

export class LocalStore {
  constructor() {
    this.mode = 'local';
    this.key = null;
  }
  static available() {
    try { localStorage.setItem('lumora.t', '1'); localStorage.removeItem('lumora.t'); return true; } catch { return false; }
  }
  all() { return lsGet(LS_ACCOUNTS, {}); }
  exists(name) { return !!this.all()[name.toLowerCase()]; }
  getRaw(name) { return this.all()[name.toLowerCase()] || null; }
  use(name) { this.key = name.toLowerCase(); }
  session() { return lsGet(LS_SESSION, null); }
  setSession(name) { if (name) lsSet(LS_SESSION, name.toLowerCase()); else { try { localStorage.removeItem(LS_SESSION); } catch {} } }
  async load() { return this.key ? JSON.parse(JSON.stringify(this.all()[this.key] || null)) : null; }
  async save(state) {
    const all = this.all();
    all[this.key] = state;
    if (!lsSet(LS_ACCOUNTS, all)) throw new Error('Speicher voll oder blockiert');
  }
  async remove() {
    const all = this.all();
    delete all[this.key];
    lsSet(LS_ACCOUNTS, all);
  }
  async claimSession(tab) { lsSet(LS_ACTIVE, { tab, key: this.key, at: Date.now() }); }
  watchSession(cb) {
    const h = (e) => {
      if (e.key !== LS_ACTIVE || !e.newValue) return;
      try { const v = JSON.parse(e.newValue); if (v.key === this.key) cb(v.tab); } catch {}
    };
    window.addEventListener('storage', h);
    return () => window.removeEventListener('storage', h);
  }
}

// Password hashing for local accounts (PBKDF2-SHA256).
export async function hashPassword(password, saltB64) {
  const enc = new TextEncoder();
  const salt = saltB64 ? Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0)) : crypto.getRandomValues(new Uint8Array(16));
  if (!crypto.subtle) {
    // Insecure context fallback (e.g. file://): still never store plain text.
    let h = 0x811c9dc5;
    for (const ch of password + btoa(String.fromCharCode(...salt))) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    return { salt: btoa(String.fromCharCode(...salt)), hash: 'fnv:' + (h >>> 0).toString(16) };
  }
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 120000 }, key, 256);
  return { salt: btoa(String.fromCharCode(...salt)), hash: btoa(String.fromCharCode(...new Uint8Array(bits))) };
}
