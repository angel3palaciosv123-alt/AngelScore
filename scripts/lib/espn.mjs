// Lectura y normalización de la API pública de ESPN (sin clave).
import { num } from './stats.mjs';

export const SITE = 'https://site.api.espn.com/apis/site/v2/sports';

// ESPN rechaza rangos de fechas (YYYYMMDD-YYYYMMDD): se pide un día a la vez.
export const scoreboardUrl = (sport, league, day) =>
  `${SITE}/${sport}/${league}/scoreboard?dates=${day}&limit=100`;
export const summaryUrl = (sport, league, id) => `${SITE}/${sport}/${league}/summary?event=${id}`;
export const scheduleUrl = (sport, league, teamId) => `${SITE}/${sport}/${league}/teams/${teamId}/schedule`;

export function logoOf(team) {
  if (!team) return null;
  if (typeof team.logo === 'string' && team.logo) return team.logo;
  const l = team.logos?.find((x) => (x.rel || []).includes('default')) || team.logos?.[0];
  return l?.href || null;
}

export function headshot(sport, league, athlete) {
  if (!athlete) return null;
  const h = athlete.headshot;
  const href = typeof h === 'string' ? h : h?.href;
  if (href) return href;
  if (!athlete.id) return null;
  if (sport === 'soccer') return `https://a.espncdn.com/i/headshots/soccer/players/full/${athlete.id}.png`;
  return `https://a.espncdn.com/i/headshots/${league}/players/full/${athlete.id}.png`;
}

/** Cuota americana (-150, +120) → decimal */
export function americanToDecimal(v) {
  const n = num(v);
  if (n == null || n === 0) return null;
  return Math.round((n > 0 ? 1 + n / 100 : 1 + 100 / Math.abs(n)) * 100) / 100;
}

function parseOdds(o) {
  if (!o || typeof o !== 'object') return null;
  const home = o.homeTeamOdds?.moneyLine ?? o.moneyline?.home?.close?.odds ?? o.moneyline?.home?.open?.odds;
  const away = o.awayTeamOdds?.moneyLine ?? o.moneyline?.away?.close?.odds ?? o.moneyline?.away?.open?.odds;
  const draw = o.drawOdds?.moneyLine ?? o.moneyline?.draw?.close?.odds ?? o.moneyline?.draw?.open?.odds;
  const out = {
    provider: o.provider?.name || null,
    details: o.details || null,
    overUnder: num(o.overUnder),
    spread: num(o.spread),
    home: americanToDecimal(home),
    away: americanToDecimal(away),
    draw: americanToDecimal(draw),
  };
  return Object.values(out).some((v) => v != null) ? out : null;
}

function side(c) {
  const t = c.team || {};
  return {
    id: String(t.id ?? c.id),
    name: t.displayName || t.name || '—',
    short: t.shortDisplayName || t.name || t.displayName || '—',
    abbr: t.abbreviation || '',
    logo: logoOf(t),
    color: t.color ? '#' + t.color : null,
    score: c.score != null && c.score !== '' ? num(c.score) : null,
    form: typeof c.form === 'string' ? c.form : (typeof t.form === 'string' ? t.form : null),
    record: c.records?.[0]?.summary || c.record?.[0]?.displayValue || null,
    winner: c.winner === true,
  };
}

/** Normaliza el scoreboard de una liga. */
export function parseScoreboard(json, sport, slug) {
  if (!json) return { league: null, matches: [] };
  const lg = json.leagues?.[0] || {};
  const league = {
    slug,
    sport,
    name: lg.name || lg.abbreviation || slug,
    abbr: lg.abbreviation || '',
    logo: lg.logos?.[0]?.href || null,
  };
  const matches = [];
  for (const ev of json.events || []) {
    const comp = ev.competitions?.[0];
    if (!comp) continue;
    const st = ev.status?.type || comp.status?.type || {};
    const cs = comp.competitors || [];
    const h = cs.find((c) => c.homeAway === 'home') || cs[0];
    const a = cs.find((c) => c.homeAway === 'away') || cs[1];
    if (!h || !a) continue;
    const odds = Array.isArray(comp.odds) ? comp.odds.map(parseOdds).find(Boolean) || null : null;
    matches.push({
      id: String(ev.id),
      sport,
      league: slug,
      leagueName: league.name,
      leagueLogo: league.logo,
      date: ev.date || comp.date,
      name: ev.name,
      state: st.state || 'pre', // pre | in | post
      completed: !!st.completed,
      status: st.shortDetail || st.detail || st.description || '',
      statusName: st.name || '',
      clock: ev.status?.displayClock || null,
      period: ev.status?.period || null,
      neutral: !!comp.neutralSite,
      venue: comp.venue?.fullName || null,
      round: comp.altGameNote || comp.notes?.[0]?.headline || ev.season?.slug || null,
      home: side(h),
      away: side(a),
      odds,
    });
  }
  return { league, matches };
}

/** Partidos terminados de un calendario de equipo (más recientes primero). */
export function parseTeamSchedule(json, teamId) {
  const out = [];
  for (const ev of json?.events || []) {
    const comp = ev.competitions?.[0];
    const st = comp?.status?.type || ev.status?.type || {};
    if (!st.completed) continue;
    const cs = comp.competitors || [];
    const me = cs.find((c) => String(c.id ?? c.team?.id) === String(teamId));
    const op = cs.find((c) => c !== me);
    if (!me || !op) continue;
    const pf = num(me.score), pa = num(op.score);
    if (pf == null || pa == null) continue;
    out.push({
      id: String(ev.id),
      date: ev.date || comp.date,
      home: me.homeAway === 'home',
      pf, pa,
      result: pf > pa ? 'W' : pf < pa ? 'L' : 'D',
      opp: op.team?.displayName || op.team?.shortDisplayName || '',
      oppLogo: logoOf(op.team),
    });
  }
  out.sort((x, y) => new Date(y.date) - new Date(x.date));
  return out;
}

/** Estado básico (header) de cualquier summary. */
export function summaryStatus(sum) {
  const comp = sum?.header?.competitions?.[0];
  const st = comp?.status?.type || {};
  return { state: st.state || null, completed: !!st.completed, detail: st.shortDetail || st.detail || '' };
}

/** Lesionados por equipo (cuando ESPN los publica). */
export function parseInjuries(sum) {
  const out = {};
  for (const t of sum?.injuries || []) {
    const tid = String(t.team?.id ?? '');
    out[tid] = (t.injuries || []).map((i) => ({
      id: String(i.athlete?.id ?? ''),
      name: i.athlete?.displayName || '',
      status: i.status || i.type?.description || '',
    }));
  }
  return out;
}
