// Simulador de la API de ESPN para la prueba automática (no se usa en producción).
// Se carga con: node --import ./scripts/test/mock-fetch.mjs scripts/update.mjs
const NOW = new Date(process.env.AS_NOW || Date.now());
const PHASE = process.env.MOCK_PHASE || 'pre'; // 'pre' = antes del partido, 'post' = ya terminó
const KICK = new Date(process.env.MOCK_KICKOFF || NOW.getTime() + 20 * 36e5);

function rng(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
const pois = (r, l) => { let k = 0, p = Math.exp(-l), s = p; const u = r(); while (u > s && k < 20) { k++; p *= l / k; s += p; } return k; };

const SOCCER = {
  '382': { name: 'Manchester City', abbr: 'MCI', players: [['253989', 'Erling Haaland', 'F', 1.9, 3.8], ['239244', 'Phil Foden', 'M', 0.9, 2.4], ['200', 'Bernardo Silva', 'M', 0.4, 1.2], ['201', 'Rodri', 'M', 0.3, 1.1], ['202', 'Rúben Dias', 'D', 0.2, 0.6], ['203', 'Ederson', 'G', 0, 0], ['204', 'Jérémy Doku', 'F', 0.7, 2.2], ['205', 'Josko Gvardiol', 'D', 0.3, 0.9], ['206', 'Kyle Walker', 'D', 0.1, 0.4], ['207', 'Mateo Kovacic', 'M', 0.3, 1.0], ['208', 'Nathan Aké', 'D', 0.1, 0.5]] },
  '364': { name: 'Liverpool', abbr: 'LIV', players: [['300', 'Mohamed Salah', 'F', 1.5, 3.4], ['301', 'Luis Díaz', 'F', 1.0, 2.5], ['302', 'Darwin Núñez', 'F', 1.1, 2.8], ['303', 'Alexis Mac Allister', 'M', 0.4, 1.3], ['304', 'Virgil van Dijk', 'D', 0.3, 0.8], ['305', 'Alisson', 'G', 0, 0], ['306', 'Trent Alexander-Arnold', 'D', 0.5, 1.4], ['307', 'Dominik Szoboszlai', 'M', 0.6, 1.8], ['308', 'Ibrahima Konaté', 'D', 0.1, 0.5], ['309', 'Ryan Gravenberch', 'M', 0.2, 0.8], ['310', 'Andrew Robertson', 'D', 0.1, 0.5]] },
};
const BASKET = {
  '2': { name: 'Boston Celtics', abbr: 'BOS', pf: 118, pa: 108, players: [['4065648', 'Jayson Tatum', 27, 8.5, 5, 3], ['3917376', 'Jaylen Brown', 23, 5.5, 4, 2.2], ['3102531', 'Kristaps Porzingis', 19, 7, 2, 1.8], ['4066211', 'Derrick White', 15, 4, 4.5, 2.5], ['3213', 'Jrue Holiday', 12, 5, 4, 1.6]] },
  '1': { name: 'Atlanta Hawks', abbr: 'ATL', pf: 113, pa: 116, players: [['4277905', 'Trae Young', 25, 3, 10.5, 3], ['4701230', 'Jalen Johnson', 18, 9, 5, 1], ['4594327', 'Dyson Daniels', 13, 6, 4, 1.4], ['3907497', 'Clint Capela', 9, 10.5, 1, 0], ['4397014', "De'Andre Hunter", 15, 4, 1.5, 2]] },
};
const ESPN_LOGO = (id) => `https://a.espncdn.com/i/teamlogos/soccer/500/${id}.png`;
const NBA_LOGO = (abbr) => `https://a.espncdn.com/i/teamlogos/nba/500/${abbr.toLowerCase()}.png`;

function soccerTeam(id) { const t = SOCCER[id]; return { id, displayName: t.name, shortDisplayName: t.name.replace('Manchester ', 'Man '), abbreviation: t.abbr, logo: ESPN_LOGO(id), logos: [{ href: ESPN_LOGO(id) }] }; }

function soccerGame(id, homeId, awayId, date, completed) {
  const r = rng(id);
  const out = { header: { id, league: { slug: 'eng.1' }, competitions: [{ id, date, status: { type: { state: completed ? 'post' : 'pre', completed, shortDetail: completed ? 'FT' : '3:00 PM' } }, competitors: [] }] }, boxscore: { teams: [] }, rosters: [] };
  const sc = {};
  for (const [tid, side] of [[homeId, 'home'], [awayId, 'away']]) {
    const known = SOCCER[tid];
    const roster = [];
    let goals = 0, shots = 0, sot = 0;
    const plist = known ? known.players : Array.from({ length: 11 }, (_, i) => [`${tid}${i}`, `Jugador ${tid}-${i}`, i === 0 ? 'G' : 'M', 0.4, 1.2]);
    plist.forEach(([pid, name, pos, sotRate, shotRate], i) => {
      const starter = i < 11 && !(pid === '204' && r() < 0.4);
      const s = completed ? pois(r, shotRate * 1.15) : 0;
      const so = completed ? Math.min(s, pois(r, sotRate)) : 0;
      const g = completed ? Math.min(so, pois(r, sotRate * 0.33)) : 0;
      goals += g; shots += s; sot += so;
      roster.push({ starter, subbedIn: false, subbedOut: false, jersey: String(i + 1), athlete: { id: pid, displayName: name, shortName: name.split(' ').slice(-1)[0] }, position: { abbreviation: pos },
        stats: completed ? [{ name: 'totalShots', value: s }, { name: 'shotsOnTarget', value: so }, { name: 'totalGoals', value: g }, { name: 'goalAssists', value: 0 }, { name: 'yellowCards', value: r() < 0.1 ? 1 : 0 }, { name: 'appearances', value: 1 }] : [] });
    });
    sc[tid] = { goals, shots, sot, corners: Math.round(3 + r() * 5), yc: Math.round(r() * 3) };
    out.rosters.push({ homeAway: side, team: known ? soccerTeam(tid) : { id: tid, displayName: 'Rival ' + tid }, roster: completed || PHASE === 'lineups' ? roster : [] });
    out.header.competitions[0].competitors.push({ id: tid, homeAway: side, score: completed ? String(goals) : undefined, team: known ? soccerTeam(tid) : { id: tid, displayName: 'Rival ' + tid } });
  }
  if (completed) for (const tid of [homeId, awayId]) {
    out.boxscore.teams.push({ team: { id: tid }, statistics: [
      { name: 'wonCorners', displayValue: String(sc[tid].corners) }, { name: 'yellowCards', displayValue: String(sc[tid].yc) }, { name: 'redCards', displayValue: '0' },
      { name: 'totalShots', displayValue: String(sc[tid].shots) }, { name: 'shotsOnTarget', displayValue: String(sc[tid].sot) }, { name: 'possessionPct', displayValue: '50' }] });
  }
  return out;
}

function pastIds(tid) { return Array.from({ length: 5 }, (_, i) => `9${tid}${i}`); }
function pastGame(id) {
  const tid = id.slice(1, -1); const i = Number(id.slice(-1));
  const home = i % 2 === 0;
  const opp = `7${i}${tid}`;
  const date = new Date(NOW.getTime() - (i + 1) * 4 * 864e5).toISOString();
  return soccerGame(id, home ? tid : opp, home ? opp : tid, date, true);
}

function lastFive(tid) {
  return { team: { id: tid }, events: pastIds(tid).map((id) => {
    const g = pastGame(id); const c = g.header.competitions[0].competitors;
    const h = c.find((x) => x.homeAway === 'home'), a = c.find((x) => x.homeAway === 'away');
    const me = h.id === tid ? h : a, op = me === h ? a : h;
    return { id, gameDate: g.header.competitions[0].date, homeTeamId: h.id, awayTeamId: a.id, homeTeamScore: h.score, awayTeamScore: a.score, score: `${h.score}-${a.score}`,
      gameResult: Number(me.score) > Number(op.score) ? 'W' : me.score === op.score ? 'D' : 'L', opponent: { displayName: 'Rival ' + op.id }, opponentLogo: null, leagueAbbreviation: 'ENG.1' };
  }) };
}

function soccerScoreboard() {
  const st = PHASE === 'post' ? { state: 'post', completed: true, shortDetail: 'FT', name: 'STATUS_FULL_TIME' } : { state: 'pre', completed: false, shortDetail: 'Sáb 3:00 PM', name: 'STATUS_SCHEDULED' };
  const live = PHASE === 'post' ? soccerGame('E1', '382', '364', KICK.toISOString(), true) : null;
  const score = (tid) => live?.header.competitions[0].competitors.find((c) => c.id === tid)?.score;
  return {
    leagues: [{ name: 'English Premier League', abbreviation: 'EPL', logos: [{ href: 'https://a.espncdn.com/i/leaguelogos/soccer/500/23.png' }] }],
    events: [{ id: 'E1', date: KICK.toISOString(), name: 'Liverpool at Manchester City', status: { type: st, displayClock: "90'" },
      competitions: [{ competitors: [
        { homeAway: 'home', score: score('382') ?? '0', form: 'WWDWL', team: soccerTeam('382'), records: [{ summary: '9-3-2' }] },
        { homeAway: 'away', score: score('364') ?? '0', form: 'WLWWW', team: soccerTeam('364'), records: [{ summary: '8-4-2' }] }], odds: [null], venue: { fullName: 'Etihad Stadium' } }] }],
  };
}

function soccerSummary(id) {
  if (id === 'E1') {
    const g = PHASE === 'post' ? soccerGame('E1', '382', '364', KICK.toISOString(), true) : soccerGame('E1', '382', '364', KICK.toISOString(), false);
    g.lastFiveGames = [lastFive('382'), lastFive('364')];
    return g;
  }
  if (id.startsWith('9')) return pastGame(id);
  return null;
}

// ------- baloncesto
function bkTeam(id) { const t = BASKET[id]; return { id, displayName: t.name, shortDisplayName: t.name.split(' ').slice(-1)[0], abbreviation: t.abbr, logo: NBA_LOGO(t.abbr) }; }
function bkPastIds(tid) { return Array.from({ length: 10 }, (_, i) => `8${tid}${i}`); }
function bkScore(id, tid) { const r = rng(id + 'score'); const t = BASKET[tid]; return { pf: Math.round(t.pf + (r() - 0.5) * 24), pa: Math.round(t.pa + (r() - 0.5) * 24) }; }
function bkSchedule(tid) {
  return { events: bkPastIds(tid).map((id, i) => {
    const s = bkScore(id, tid);
    return { id, date: new Date(NOW.getTime() - (i + 1) * 2 * 864e5).toISOString(), competitions: [{ status: { type: { completed: true } }, competitors: [
      { id: tid, homeAway: i % 2 ? 'away' : 'home', score: { value: s.pf, displayValue: String(s.pf) }, team: { id: tid } },
      { id: '99', homeAway: i % 2 ? 'home' : 'away', score: { value: s.pa, displayValue: String(s.pa) }, team: { id: '99', displayName: 'Rival' } }] }] };
  }) };
}
function bkPastSummary(id) {
  const tid = id.slice(1, -1); const r = rng(id);
  const t = BASKET[tid]; const s = bkScore(id, tid);
  const labels = ['MIN', 'FG', '3PT', 'FT', 'OREB', 'DREB', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF', '+/-', 'PTS'];
  const athletes = t.players.map(([pid, name, pts, reb, ast, tpm]) => {
    const P = Math.max(0, Math.round(pts + (r() - 0.5) * pts * 0.6)), R = Math.max(0, Math.round(reb + (r() - 0.5) * 5)), A = Math.max(0, Math.round(ast + (r() - 0.5) * 5)), T = Math.max(0, Math.round(tpm + (r() - 0.5) * 3));
    return { starter: true, didNotPlay: false, athlete: { id: pid, displayName: name, shortName: name.split(' ').slice(-1)[0], headshot: { href: `https://a.espncdn.com/i/headshots/nba/players/full/${pid}.png` } },
      stats: [String(30 + Math.round(r() * 8)), '8-17', `${T}-${T + 4}`, '3-4', '1', String(R - 1), String(R), String(A), '1', '0', '2', '2', '+4', String(P)] };
  });
  return { header: { id, competitions: [{ status: { type: { state: 'post', completed: true } }, competitors: [{ id: tid, homeAway: 'home', score: String(s.pf), team: bkTeam(tid) }, { id: '99', homeAway: 'away', score: String(s.pa), team: { id: '99', displayName: 'Rival' } }] }] },
    boxscore: { players: [{ team: { id: tid }, statistics: [{ labels, athletes }] }] } };
}
function bkLiveSummary() {
  const done = PHASE === 'post';
  const sh = done ? 121 : null, sa = done ? 104 : null;
  const labels = ['MIN', 'FG', '3PT', 'FT', 'OREB', 'DREB', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF', '+/-', 'PTS'];
  const box = done ? { players: ['2', '1'].map((tid) => ({ team: { id: tid }, statistics: [{ labels, athletes: BASKET[tid].players.map(([pid, name, pts, reb, ast, tpm]) => ({ athlete: { id: pid, displayName: name }, stats: ['34', '9-18', `${Math.round(tpm)}-6`, '2-2', '1', '5', String(Math.round(reb)), String(Math.round(ast)), '1', '0', '2', '2', '+5', String(Math.round(pts + 3))] })) }] })) } : {};
  return { header: { id: 'B1', competitions: [{ status: { type: { state: done ? 'post' : 'pre', completed: done } }, competitors: [{ id: '1', homeAway: 'home', score: done ? String(sa) : undefined, team: bkTeam('1') }, { id: '2', homeAway: 'away', score: done ? String(sh) : undefined, team: bkTeam('2') }] }] },
    boxscore: box, injuries: [{ team: { id: '1' }, injuries: [{ athlete: { id: '3907497', displayName: 'Clint Capela' }, status: 'Out' }] }] };
}
function bkScoreboard() {
  const done = PHASE === 'post';
  const date = new Date(KICK.getTime() + 4 * 36e5).toISOString();
  return { leagues: [{ name: 'NBA', abbreviation: 'NBA', logos: [{ href: 'https://a.espncdn.com/i/teamlogos/leagues/500/nba.png' }] }],
    events: [{ id: 'B1', date, name: 'Boston Celtics at Atlanta Hawks', status: { type: done ? { state: 'post', completed: true, shortDetail: 'Final', name: 'STATUS_FINAL' } : { state: 'pre', completed: false, shortDetail: '7:00 PM', name: 'STATUS_SCHEDULED' } },
      competitions: [{ competitors: [{ homeAway: 'home', score: done ? '104' : '0', team: bkTeam('1'), records: [{ summary: '10-12' }] }, { homeAway: 'away', score: done ? '121' : '0', team: bkTeam('2'), records: [{ summary: '16-6' }] }],
        odds: [{ provider: { name: 'ESPN BET' }, details: 'BOS -5.5', overUnder: 229.5, homeTeamOdds: { moneyLine: 180 }, awayTeamOdds: { moneyLine: -220 } }] }] }] };
}

const empty = { leagues: [{}], events: [] };
globalThis.fetch = async (url) => {
  const u = new URL(url);
  const p = u.pathname;
  let body = null;
  if (p.endsWith('/soccer/eng.1/scoreboard')) body = soccerScoreboard();
  else if (p.endsWith('/basketball/nba/scoreboard')) body = bkScoreboard();
  else if (p.endsWith('/scoreboard')) body = empty;
  else if (p.includes('/soccer/') && p.endsWith('/summary')) body = soccerSummary(u.searchParams.get('event'));
  else if (p.includes('/basketball/nba/') && p.endsWith('/summary')) { const id = u.searchParams.get('event'); body = id === 'B1' ? bkLiveSummary() : bkPastSummary(id); }
  else if (p.includes('/basketball/nba/teams/') && p.endsWith('/schedule')) body = bkSchedule(p.split('/teams/')[1].split('/')[0]);
  if (!body) return new Response('not found', { status: 404 });
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
};
