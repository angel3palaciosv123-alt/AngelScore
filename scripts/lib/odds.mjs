// Cuotas reales desde The Odds API (opcional, secreto ODDS_API_KEY). Betano primero; si no tiene el mercado, otra casa.
import { normCdf, round, confidenceLabel, fairOdds } from './stats.mjs';

const API = 'https://api.the-odds-api.com/v4/sports/basketball_nba';
const BOOKS = ['betano_uk', 'betano_de', 'betano_ca_on', 'draftkings', 'fanduel', 'betmgm', 'betrivers', 'williamhill_us'];
const MARKETS = 'player_points_alternate,alternate_team_totals';

const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/[^a-z0-9]/g, '');
const teamKey = (s) => norm(s).replace(/^losangeles/, 'la');

async function call(url) {
  try {
    const r = await fetch(url);
    if (!r.ok) { console.warn('  ! The Odds API respondió', r.status); return null; }
    return { data: await r.json(), left: Number(r.headers.get('x-requests-remaining') ?? NaN) };
  } catch (err) { console.warn('  ! The Odds API:', err.message); return null; }
}

/** Descarga las cuotas una sola vez por partido (cuida los 500 créditos gratis del mes). */
export async function fetchOdds(matches, cache, apiKey, now) {
  const want = matches.filter((m) => m.state === 'pre' && new Date(m.date) > now && new Date(m.date) - now < 24 * 36e5
    // si la casa aún no había publicado líneas, se reintenta 6 horas después
    && (!cache[m.id] || (!cache[m.id].rows.length && now - new Date(cache[m.id].fetchedAt) > 6 * 36e5)));
  if (!apiKey || !want.length) return cache;
  const list = await call(`${API}/events?apiKey=${apiKey}`);
  if (!list) return cache;
  for (const m of want) {
    const ev = list.data.find((e) => teamKey(e.home_team) === teamKey(m.home.name) && Math.abs(new Date(e.commence_time) - new Date(m.date)) < 12 * 36e5);
    if (!ev) continue;
    const res = await call(`${API}/events/${ev.id}/odds?apiKey=${apiKey}&bookmakers=${BOOKS.join(',')}&markets=${MARKETS}&oddsFormat=decimal`);
    if (!res) break;
    const rows = [];
    for (const key of BOOKS) { // en orden de preferencia
      const book = res.data.bookmakers?.find((b) => b.key === key);
      for (const mk of book?.markets || []) {
        if (rows.some((r) => r.market === mk.key && r.bookKey !== key)) continue;
        for (const o of mk.outcomes || []) {
          if (o.name !== 'Over' || !(o.price >= 1.15 && o.price <= 1.45)) continue;
          rows.push({ market: mk.key, bookKey: key, book: book.title, who: o.description, line: o.point, price: o.price });
        }
      }
    }
    cache[m.id] = { fetchedAt: now.toISOString(), date: m.date, rows };
    if (res.left < 4) { console.warn('  ! Quedan pocos créditos de cuotas este mes'); break; }
  }
  return cache;
}

/** Agrega al pronóstico las líneas que la casa sí ofrece y que el modelo ve con 72% o más. */
export function applyOdds(match, pred, entry) {
  if (!entry?.rows?.length) return;
  const best = new Map();
  for (const r of entry.rows) {
    let pick = null;
    if (r.market === 'player_points_alternate') {
      const pl = pred.players.find((p) => norm(p.name) === norm(r.who));
      if (!pl || pl.proj.pts == null || !pl.sd.pts) continue;
      const vals = pl.recent.pts, pv = vals.filter((v) => v != null);
      const pm = 1 - normCdf((r.line - pl.proj.pts) / pl.sd.pts);
      const hits = pv.filter((v) => v > r.line).length;
      const prob = 0.6 * pm + 0.4 * ((hits + 2 * pm) / (pv.length + 2));
      const line = String(r.line).replace('.', ',');
      pick = {
        kind: 'player', market: 'Puntos', short: `Más de ${line} puntos`, label: `${pl.name}: más de ${line} puntos`, prob,
        player: { id: pl.id, name: pl.name, short: pl.short, photo: pl.photo, pos: pl.pos, teamId: pl.teamId, teamName: pl.teamName, teamLogo: pl.teamLogo },
        recent: { values: vals, line: r.line, hits, games: pv.length },
        why: `Proyección ${pl.proj.pts} puntos; superó ${line} en ${hits} de ${pv.length}.`,
        grade: { type: 'playerStat', athleteId: pl.id, stat: 'pts', line: r.line },
      };
    } else {
      const side = ['home', 'away'].find((s) => teamKey(match[s].name) === teamKey(r.who));
      if (!side) continue;
      const t = match[side], mu = pred.markets.projected[side];
      const prob = 1 - normCdf((r.line - mu) / (pred.markets.projected.sigmaT * 0.65));
      const line = String(r.line).replace('.', ',');
      pick = {
        kind: 'team', market: 'Puntos del equipo', short: `${t.short} más de ${line}`, label: `${t.name}: más de ${line} puntos`, prob,
        team: { id: t.id, name: t.name, logo: t.logo }, why: `Proyección de ${mu} puntos frente a la línea ${line}.`,
        grade: { type: 'teamPoints', pick: side, line: r.line },
      };
    }
    if (pick.prob < 0.72) continue;
    const who = pick.player?.id || pick.team.id;
    const value = pick.prob * r.price;
    if (best.has(who) && best.get(who).value >= value) continue;
    best.set(who, { value, pick: { ...pick, safe: true, odds: r.price, book: r.book } });
  }
  for (const { pick } of best.values()) {
    pick.fair = fairOdds(pick.prob); pick.conf = confidenceLabel(pick.prob); pick.prob = round(pick.prob, 4);
    pick.id = `${match.id}:odds:${pick.grade.athleteId || pick.grade.pick}:${pick.grade.line}`;
    pred.picks.push(pick);
  }
  pred.picks.sort((a, b) => b.prob - a.prob);
}
