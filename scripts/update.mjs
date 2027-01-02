// Angel Score — actualizador de datos.
// Descarga partidos de ESPN, calcula pronósticos, califica los partidos terminados y escribe /data/*.json.
// Uso: node scripts/update.mjs   (no necesita dependencias, Node 20+)
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getJson, mapLimit, pruneCache, stats as httpStats } from './lib/http.mjs';
import { scoreboardUrl, summaryUrl, scheduleUrl, parseScoreboard, parseTeamSchedule, summaryStatus } from './lib/espn.mjs';
import { parseBasketballSummary, buildTeamProfileBK, buildPlayerPoolBK, predictBasketball, paramsFor } from './lib/basketball.mjs';
import { gradePick, summarizeHistory } from './lib/grading.mjs';
import { localPreview, localReview, geminiPreview, hashPred } from './lib/ai.mjs';
import { leagueInjuries, teamAvailability } from './lib/availability.mjs';
import { fetchOdds, applyOdds } from './lib/odds.mjs';
import { mean } from './lib/stats.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.AS_DATA_DIR || path.join(ROOT, 'data');
const cfg = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8'));
const NOW = process.env.AS_NOW ? new Date(process.env.AS_NOW) : new Date();
const MIN = 60e3, HOUR = 36e5;
const t0 = Date.now();

async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(path.join(DATA, file), 'utf8')); } catch { return fallback; }
}
async function writeJson(file, data) {
  await fs.mkdir(DATA, { recursive: true });
  await fs.writeFile(path.join(DATA, file), JSON.stringify(data));
}
function ymd(date) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: cfg.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const g = (t) => parts.find((p) => p.type === t).value;
  return `${g('year')}${g('month')}${g('day')}`;
}
const log = (...a) => console.log(...a);

// ---------------------------------------------------------------- 1. Partidos
const from = ymd(new Date(NOW.getTime() - cfg.daysBack * 864e5));
const to = ymd(new Date(NOW.getTime() + cfg.daysAhead * 864e5));
log(`Angel Score · ventana ${from} → ${to}`);

const leagueCfgs = cfg.basketball.map((l) => ({ ...l, sport: 'basketball' }));
const days = [];
for (let d = -cfg.daysBack; d <= cfg.daysAhead; d++) days.push(ymd(new Date(NOW.getTime() + d * 864e5)));
const boards = await mapLimit(leagueCfgs.flatMap((l) => days.map((day) => ({ l, day }))), 4, async ({ l, day }) => {
  const json = await getJson(scoreboardUrl(l.sport, l.slug, day), { ttlMs: 0 });
  return { ok: !!json, cfg: l, ...parseScoreboard(json, l.sport, l.slug) };
});
if (!boards.some((b) => b?.ok)) {
  console.error('ESPN no respondió en ningún día: se conservan los datos anteriores.');
  process.exit(1);
}

const leagues = [];
const matchMap = new Map();
for (const b of boards) {
  if (!b || !b.matches.length) continue;
  if (!leagues.some((l) => l.slug === b.league.slug)) leagues.push({ ...b.league, priority: b.cfg.priority });
  for (const m of b.matches) if (!matchMap.has(m.id)) matchMap.set(m.id, { ...m, priority: b.cfg.priority });
}
const matches = [...matchMap.values()].sort((a, b) => new Date(a.date) - new Date(b.date));
log(`  ${matches.length} partidos en ${leagues.length} ligas`);

// ---------------------------------------------------------------- 2. Estado previo
const ledger = await readJson('ledger.json', { entries: {} });
const history = await readJson('history.json', { picks: [] });
const reviews = await readJson('reviews.json', {});

// ---------------------------------------------------------------- 3. Pronósticos
const perLeagueCount = {};
const toPredict = matches
  .filter((m) => m.state === 'pre' && new Date(m.date) > NOW && !/postponed|canceled|cancelled/i.test(m.statusName))
  .sort((a, b) => a.priority - b.priority || new Date(a.date) - new Date(b.date))
  .filter((m) => {
    const lim = leagueCfgs.find((l) => l.slug === m.league)?.maxGames;
    perLeagueCount[m.league] = (perLeagueCount[m.league] || 0) + 1;
    return !lim || perLeagueCount[m.league] <= lim;
  })
  .slice(0, cfg.maxPredictionsPerRun);
log(`  calculando ${toPredict.length} pronósticos…`);

async function gatherBasketball(m) {
  const N = cfg.lookback.basketball;
  const [sh, sa, sum] = await Promise.all([
    getJson(scheduleUrl('basketball', m.league, m.home.id), { ttlMs: 3 * HOUR }),
    getJson(scheduleUrl('basketball', m.league, m.away.id), { ttlMs: 3 * HOUR }),
    getJson(summaryUrl('basketball', m.league, m.id), { ttlMs: 5 * MIN }),
  ]);
  const rh = parseTeamSchedule(sh, m.home.id).slice(0, 10), ra = parseTeamSchedule(sa, m.away.id).slice(0, 10);
  if (rh.length < 2 || ra.length < 2) return null;
  const ids = [...new Set([...rh.slice(0, N), ...ra.slice(0, N)].map((g) => g.id))];
  const games = {};
  await mapLimit(ids, 4, async (id) => {
    const g = parseBasketballSummary(await getJson(summaryUrl('basketball', m.league, id), { ttlMs: Infinity }), m.league);
    if (g) games[id] = g;
  });
  const gl = (r) => r.slice(0, N).map((x) => games[x.id]).filter(Boolean);
  return {
    home: buildTeamProfileBK(rh), away: buildTeamProfileBK(ra),
    pools: { [m.home.id]: buildPlayerPoolBK(m.home.id, gl(rh)), [m.away.id]: buildPlayerPoolBK(m.away.id, gl(ra)) },
    avail: {
      [m.home.id]: await teamAvailability(m, m.home.id, sum, injuryList, NOW),
      [m.away.id]: await teamAvailability(m, m.away.id, sum, injuryList, NOW),
    },
  };
}

const injuryList = await leagueInjuries('nba');
const gathered = await mapLimit(toPredict, 3, async (m) => ({ m, ctx: await gatherBasketball(m) }));

// promedio de puntos de la liga (calibra el modelo con la propia muestra)
const leagueBase = {};
for (const { m, ctx } of gathered.filter((x) => x?.ctx)) {
  for (const p of [ctx.home, ctx.away]) (leagueBase[m.league] ||= []).push(p.pf);
}
function baseFor(league) {
  const v = (leagueBase[league] || []).filter((x) => x != null);
  const prior = paramsFor(league).avg;
  return v.length >= 6 ? mean(v) * 0.7 + prior * 0.3 : prior;
}

const predictions = {};
for (const item of gathered) {
  if (!item?.ctx) continue;
  const { m, ctx } = item;
  try {
    predictions[m.id] = predictBasketball(m, { ...ctx, leagueAvg: baseFor(m.league) });
  } catch (err) {
    console.warn('  ! no se pudo predecir', m.name, err.message);
  }
}
log(`  ${Object.keys(predictions).length} pronósticos listos`);
const sides = Object.values(predictions).flatMap((p) => [p.lineup.home, p.lineup.away]);
log(`  alineaciones: ${Object.keys(injuryList).length} equipos en el reporte de bajas, ${sides.reduce((n, s) => n + s.out.length, 0)} bajas, ${sides.reduce((n, s) => n + s.doubt.length, 0)} en duda, ${sides.filter((s) => s.confirmed).length} quintetos confirmados`);

// cuotas reales (solo si existe el secreto ODDS_API_KEY)
const odds = await readJson('odds.json', {});
await fetchOdds(toPredict.filter((m) => predictions[m.id]), odds, process.env.ODDS_API_KEY || '', NOW);
for (const m of toPredict) if (predictions[m.id]) applyOdds(m, predictions[m.id], odds[m.id]);
for (const [id, o] of Object.entries(odds)) if (NOW - new Date(o.date) > 3 * 864e5) delete odds[id];
await writeJson('odds.json', odds);

// ---------------------------------------------------------------- 4. Angel IA
const apiKey = process.env.GEMINI_API_KEY || '';
const aiModel = process.env.GEMINI_MODEL || cfg.ai?.model || 'gemini-3.8-flash';
let aiCalls = 0;
for (const m of toPredict) {
  const pred = predictions[m.id];
  if (!pred) continue;
  const prev = ledger.entries[m.id];
  const h = hashPred(pred);
  let ai = prev?.ai && prev.aiHash === h ? prev.ai : null;
  if (!ai || (ai.source !== 'gemini' && apiKey && cfg.ai?.enabled)) {
    if (apiKey && cfg.ai?.enabled && aiCalls < (cfg.ai.maxPerRun || 30) && m.priority <= 2) {
      aiCalls++;
      ai = (await geminiPreview(m, pred, { model: aiModel, apiKey })) || ai;
    }
  }
  pred.ai = ai || localPreview(m, pred);
  ledger.entries[m.id] = {
    id: m.id, sport: m.sport, league: m.league, leagueName: m.leagueName, leagueLogo: m.leagueLogo, date: m.date,
    home: m.home, away: m.away, prediction: pred, aiHash: h, ai: pred.ai, savedAt: NOW.toISOString(),
  };
}
if (apiKey) log(`  Angel IA (Gemini ${aiModel}): ${aiCalls} análisis nuevos`);

// ---------------------------------------------------------------- 5. Calificación
const boardById = new Map(matches.map((m) => [m.id, m]));
const pending = Object.values(ledger.entries).filter((e) => {
  const b = boardById.get(e.id);
  if (b) return b.state === 'post';
  return NOW - new Date(e.date) > 3 * HOUR; // ya no está en la ventana: revisar directamente
});
log(`  calificando ${pending.length} partidos terminados…`);
let gradedCount = 0;
await mapLimit(pending, 4, async (e) => {
  const b = boardById.get(e.id);
  const postponed = b && b.state === 'post' && !b.completed;
  const sum = postponed ? null : await getJson(summaryUrl(e.sport, e.league, e.id), { ttlMs: 0 });
  const st = summaryStatus(sum);
  const game = parseBasketballSummary(sum, e.league);
  const finished = game && (st.completed || game.completed);
  const tooOld = NOW - new Date(e.date) > 10 * 864e5;
  if (!finished && !postponed && !tooOld) return; // aún no hay resultado definitivo
  // quien no salió en el quinteto titular se retira (no cuenta como acierto ni fallo)
  const starters = {};
  for (const pl of Object.values(game?.players || {})) if (pl.starter) (starters[pl.teamId] ||= new Set()).add(pl.id);
  const picks = (e.prediction?.picks || []).filter((p) => !p.player || starters[p.player.teamId]?.size !== 5 || starters[p.player.teamId].has(p.player.id));
  const graded = picks.map((p) => {
    const g = finished ? gradePick(p, game) : { result: 'void', actual: null, text: postponed ? 'Partido aplazado' : 'Sin resultado' };
    return {
      id: p.id, eventId: e.id, sport: e.sport, league: e.league, leagueName: e.leagueName, date: e.date,
      home: { name: e.home.short, logo: e.home.logo }, away: { name: e.away.short, logo: e.away.logo },
      score: finished ? `${Object.values(game.teams).find((t) => t.home)?.score ?? ''}-${Object.values(game.teams).find((t) => !t.home)?.score ?? ''}` : null,
      kind: p.kind, market: p.market, label: p.label, short: p.short, prob: p.prob, fair: p.fair,
      player: p.player ? { name: p.player.name, photo: p.player.photo, teamLogo: p.player.teamLogo } : null,
      team: p.team || null, line: p.grade?.line ?? null,
      result: g.result, actual: g.actual, text: g.text, gradedAt: NOW.toISOString(),
    };
  });
  const known = new Set(history.picks.map((h) => h.id));
  for (const g of graded) if (!known.has(g.id)) history.picks.push(g);
  reviews[e.id] = { ...localReview(e, graded), date: e.date };
  delete ledger.entries[e.id];
  gradedCount++;
});
log(`  ${gradedCount} partidos calificados`);

// ---------------------------------------------------------------- 6. Salida
history.picks.sort((a, b) => new Date(b.date) - new Date(a.date));
history.picks = history.picks.slice(0, 4000);
for (const [id, r] of Object.entries(reviews)) if (NOW - new Date(r.date) > 30 * 864e5) delete reviews[id];

const gradedByEvent = {};
for (const h of history.picks) (gradedByEvent[h.eventId] ||= []).push(h);

const outMatches = matches.map((m) => {
  const entry = ledger.entries[m.id];
  const pred = predictions[m.id] || entry?.prediction || null;
  const graded = gradedByEvent[m.id] || null;
  const { priority, ...rest } = m;
  return { ...rest, priority, prediction: pred, graded, review: reviews[m.id] || null };
});

const summary = summarizeHistory(history.picks);
await writeJson('matches.json', { updatedAt: NOW.toISOString(), window: { from, to }, leagues: leagues.sort((a, b) => a.priority - b.priority), matches: outMatches });
await writeJson('history.json', { updatedAt: NOW.toISOString(), summary, picks: history.picks });
await writeJson('ledger.json', ledger);
await writeJson('reviews.json', reviews);
await writeJson('meta.json', {
  updatedAt: NOW.toISOString(),
  durationSec: Math.round((Date.now() - t0) / 1000),
  matches: outMatches.length,
  predictions: Object.keys(predictions).length,
  pending: Object.keys(ledger.entries).length,
  graded: history.picks.length,
  ai: apiKey ? { provider: 'gemini', model: aiModel } : { provider: 'angel' },
  http: httpStats,
});
const removed = await pruneCache(45);
log(`Listo en ${Math.round((Date.now() - t0) / 1000)} s · ${httpStats.requests} peticiones, ${httpStats.cacheHits} desde caché, ${httpStats.errors} errores, ${removed} archivos de caché viejos borrados`);
