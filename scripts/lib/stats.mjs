// Funciones estadísticas: Poisson, binomial negativa, normal y utilidades.

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const round = (x, d = 2) => (x == null || !isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);

export function num(v) {
  if (v == null) return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  if (typeof v === 'object') return num(v.value ?? v.displayValue);
  const m = String(v).replace(',', '.').match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

// log-gamma (Lanczos)
const G = 7;
const C = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
  -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
export function lgamma(z) {
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z);
  z -= 1;
  let x = C[0];
  for (let i = 1; i < G + 2; i++) x += C[i] / (z + i);
  const t = z + G + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

export function poissonPmf(k, lambda) {
  if (lambda <= 0) return k === 0 ? 1 : 0;
  return Math.exp(-lambda + k * Math.log(lambda) - lgamma(k + 1));
}

/** Binomial negativa con media mu y dispersión r (var = mu + mu²/r). r grande ≈ Poisson. */
export function nbPmf(k, mu, r) {
  if (mu <= 0) return k === 0 ? 1 : 0;
  if (!r || r > 1e6) return poissonPmf(k, mu);
  const p = r / (r + mu);
  return Math.exp(lgamma(k + r) - lgamma(k + 1) - lgamma(r) + r * Math.log(p) + k * Math.log(1 - p));
}

/** P(X >= k) */
export function probAtLeast(k, mu, r) {
  if (k <= 0) return 1;
  let s = 0;
  for (let i = 0; i < k; i++) s += nbPmf(i, mu, r);
  return clamp(1 - s, 0, 1);
}
/** P(X > line) para líneas .5 */
export const probOver = (line, mu, r) => probAtLeast(Math.floor(line) + 1, mu, r);

export function erf(x) {
  const s = Math.sign(x); x = Math.abs(x);
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741, a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
  const t = 1 / (1 + p * x);
  const y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return s * y;
}
export const normCdf = (x, mu = 0, sd = 1) => 0.5 * (1 + erf((x - mu) / (sd * Math.SQRT2)));

export function mean(arr) {
  const a = arr.filter((v) => v != null && isFinite(v));
  return a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
}
export function sd(arr) {
  const a = arr.filter((v) => v != null && isFinite(v));
  if (a.length < 2) return null;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1));
}
/** Media ponderada: los partidos más recientes (primeros del arreglo) pesan más. */
export function recencyMean(arr, decay = 0.88) {
  let s = 0, w = 0;
  arr.forEach((v, i) => { if (v != null && isFinite(v)) { const wi = decay ** i; s += v * wi; w += wi; } });
  return w ? s / w : null;
}
/** Encoge un promedio de n observaciones hacia el valor previo (prior) con peso k. */
export const shrink = (value, n, prior, k = 3) => (value == null ? prior : (value * n + prior * k) / (n + k));

export const fairOdds = (p) => (p > 0 ? round(1 / p, 2) : null);

export function confidenceLabel(p) {
  if (p >= 0.75) return 'Alta';
  if (p >= 0.62) return 'Media';
  return 'Moderada';
}
