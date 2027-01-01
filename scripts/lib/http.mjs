// Cliente HTTP para la API pública de ESPN: reintentos, límite de concurrencia y caché en disco.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const CACHE_DIR = process.env.AS_CACHE_DIR || '.cache/espn';
const MAX_CONCURRENCY = Number(process.env.AS_CONCURRENCY || 6);
const UA = 'Mozilla/5.0 (NBAScore; +https://github.com)';

export const stats = { requests: 0, cacheHits: 0, errors: 0 };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let active = 0;
const waiting = [];
async function acquire() {
  if (active < MAX_CONCURRENCY) { active++; return; }
  await new Promise((resolve) => waiting.push(resolve));
}
function release() {
  const next = waiting.shift();
  if (next) next(); else active--;
}

function cacheFile(url) {
  const h = crypto.createHash('sha1').update(url).digest('hex');
  return path.join(CACHE_DIR, h.slice(0, 2), h + '.json');
}

async function readCache(url, ttlMs) {
  if (!ttlMs) return undefined;
  try {
    const raw = JSON.parse(await fs.readFile(cacheFile(url), 'utf8'));
    if (ttlMs === Infinity || Date.now() - raw.t < ttlMs) { stats.cacheHits++; return raw.d; }
  } catch { /* sin caché */ }
  return undefined;
}

async function writeCache(url, data) {
  const f = cacheFile(url);
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, JSON.stringify({ t: Date.now(), d: data }));
}

/**
 * Descarga JSON. ttlMs: 0 = sin caché, Infinity = para siempre (partidos terminados).
 * Devuelve null si no existe (404) o si falla tras los reintentos.
 */
export async function getJson(url, { ttlMs = 0, retries = 3 } = {}) {
  const cached = await readCache(url, ttlMs);
  if (cached !== undefined) return cached;
  await acquire();
  try {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        stats.requests++;
        const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
        if (res.status === 404) return null;
        if (res.status === 400) { stats.errors++; console.warn('  ! HTTP 400', url); return null; }
        if (res.status === 429 || res.status >= 500) throw new Error('HTTP ' + res.status);
        if (!res.ok) { stats.errors++; console.warn('  ! HTTP', res.status, url); return null; }
        const data = await res.json();
        if (ttlMs) await writeCache(url, data);
        return data;
      } catch (err) {
        if (attempt === retries) { stats.errors++; console.warn('  ! fallo', url, err.message); return null; }
        await sleep(800 * 2 ** attempt);
      }
    }
    return null;
  } finally {
    release();
  }
}

/** Escribe en caché un dato ya descargado (p. ej. cuando sabemos que el partido terminó). */
export async function remember(url, data) {
  if (data) await writeCache(url, data);
}

/** Borra archivos de caché más viejos que maxAgeDays para que no crezca sin límite. */
export async function pruneCache(maxAgeDays = 45) {
  const limit = Date.now() - maxAgeDays * 864e5;
  let removed = 0;
  async function walk(dir) {
    let entries = [];
    try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) await walk(p);
      else {
        const st = await fs.stat(p);
        if (st.mtimeMs < limit) { await fs.unlink(p); removed++; }
      }
    }
  }
  await walk(CACHE_DIR);
  return removed;
}

/** Ejecuta tareas con un límite de paralelismo y devuelve los resultados en orden. */
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      try { out[idx] = await fn(items[idx], idx); } catch (err) { console.warn('  ! error', err.message); out[idx] = null; }
    }
  });
  await Promise.all(workers);
  return out;
}
