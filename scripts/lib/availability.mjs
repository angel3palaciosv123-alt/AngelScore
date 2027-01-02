// Quién juega: reporte de bajas, plantilla actual y quinteto titular de ESPN.
import { getJson } from './http.mjs';

const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball';
const CORE = 'https://sports.core.api.espn.com/v2/sports/basketball/leagues';
const MIN = 6e4;
export const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

const athleteId = (a) => String(a?.id || a?.links?.map((l) => /\/id\/(\d+)/.exec(l.href || '')?.[1]).find(Boolean) || /\/(\d+)\.png/.exec(a?.headshot?.href || '')?.[1] || '');
/** 'out' (no juega), 'doubt' (en duda) o null (disponible). */
export function classify(status) {
  const s = String(status || '').toLowerCase();
  if (/out|doubtful|suspen|inactive|injured reserve/.test(s)) return 'out';
  if (/day|questionable|gtd|game.time/.test(s)) return 'doubt';
  return null;
}

/** Lista de bajas de toda la liga: { teamId: [{id,name,status}] }. */
export function parseLeagueInjuries(json) {
  const out = {};
  for (const t of json?.injuries || []) {
    const tid = String(t.id ?? t.team?.id ?? '');
    out[tid] = (t.injuries || []).map((i) => ({ id: athleteId(i.athlete), name: i.athlete?.displayName || '', status: i.status || i.type?.description || '' }));
  }
  return out;
}

export function parseRoster(json) {
  const list = (json?.athletes || []).flatMap((a) => a.items || [a]);
  return list.length >= 8 ? list.map((a) => ({ id: String(a.id), name: a.displayName || a.fullName || '', status: a.injuries?.[0]?.status || '' })) : null;
}

/** Titulares publicados (solo si son exactamente 5). */
export function parseStarters(summary, coreRoster, tid) {
  const box = (summary?.boxscore?.players || []).find((t) => String(t.team?.id) === tid);
  let ids = (box?.statistics?.[0]?.athletes || []).filter((a) => a.starter).map((a) => String(a.athlete?.id));
  if (ids.length !== 5) ids = (coreRoster?.entries || []).filter((e) => e.starter).map((e) => String(e.playerId));
  return ids.length === 5 ? ids : null;
}

export const leagueInjuries = async (league) => parseLeagueInjuries(await getJson(`${SITE}/${league}/injuries`, { ttlMs: 10 * MIN }));

/** Disponibilidad de un equipo para un partido. */
export async function teamAvailability(match, tid, summary, leagueList, now) {
  const soon = new Date(match.date) - now < 4 * 36e5;
  const [rosterJson, core] = await Promise.all([
    getJson(`${SITE}/${match.league}/teams/${tid}/roster`, { ttlMs: 60 * MIN }),
    soon ? getJson(`${CORE}/${match.league}/events/${match.id}/competitions/${match.id}/competitors/${tid}/roster`, { ttlMs: 5 * MIN }) : null,
  ]);
  const roster = parseRoster(rosterJson);
  const perGame = (summary?.injuries || []).find((t) => String(t.team?.id) === tid)?.injuries || [];
  const reports = [
    ...(roster || []).filter((p) => p.status),
    ...(leagueList[tid] || []),
    ...perGame.map((i) => ({ id: athleteId(i.athlete), name: i.athlete?.displayName || '', status: i.status || i.type?.description || '' })),
  ];
  const list = new Map();
  for (const r of reports) { // manda el reporte más reciente: liga y luego partido
    const level = classify(r.status);
    const key = norm(r.name) || r.id;
    if (level) list.set(key, { ...r, level }); else list.delete(key);
  }
  return { roster: roster ? new Set(roster.map((p) => p.id)) : null, reports: [...list.values()], starters: parseStarters(summary, core, tid) };
}

/** ¿Se puede recomendar a este jugador? lastPlayed = jugó el último partido del equipo. */
export function playerStatus(av, player, lastPlayed) {
  if (!av) return { eligible: true };
  if (av.roster && !av.roster.has(player.id)) return { eligible: false, gone: true };
  const r = av.reports.find((x) => x.id === player.id || norm(x.name) === norm(player.name));
  if (av.starters?.includes(player.id)) return { eligible: true, starter: true };
  if (r) return { eligible: false, level: r.level };
  return { eligible: lastPlayed, starter: av.starters ? false : undefined };
}
