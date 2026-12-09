// Prueba automática sin internet: simula ESPN, corre el actualizador dos veces
// (antes y después del partido) y verifica pronósticos y calificación.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'angel-'));
const dataDir = process.env.SELFTEST_OUT || path.join(tmp, 'data');
const T = new Date();
const kickoff = new Date(T.getTime() + 20 * 36e5).toISOString();

function run(phase, now) {
  execFileSync(process.execPath, ['--import', './scripts/test/mock-fetch.mjs', 'scripts/update.mjs'], {
    cwd: ROOT, stdio: 'inherit',
    env: { ...process.env, AS_NOW: now.toISOString(), MOCK_PHASE: phase, MOCK_KICKOFF: kickoff, AS_DATA_DIR: dataDir, AS_CACHE_DIR: path.join(tmp, 'cache'), GEMINI_API_KEY: '' },
  });
}
const read = (f) => JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8'));
const assert = (c, msg) => { if (!c) { console.error('✘', msg); process.exit(1); } console.log('✔', msg); };

run('pre', T);
let m = read('matches.json');
const e1 = m.matches.find((x) => x.id === 'E1');
const b1 = m.matches.find((x) => x.id === 'B1');
assert(e1?.prediction?.picks?.length > 0, `fútbol: ${e1?.prediction?.picks?.length} recomendaciones`);
assert(e1.prediction.picks.some((p) => p.kind === 'player'), 'fútbol: hay props de jugador (remates)');
assert(Math.abs(e1.prediction.markets.result.home + e1.prediction.markets.result.draw + e1.prediction.markets.result.away - 1) < 0.01, 'fútbol: 1X2 suma 100%');
assert(b1?.prediction?.picks?.length > 0, `baloncesto: ${b1?.prediction?.picks?.length} recomendaciones`);
assert(!b1.prediction.players.some((p) => p.name === 'Clint Capela'), 'baloncesto: excluye lesionados (Out)');
assert(e1.prediction.ai?.text, 'Angel IA generó análisis');
console.log('   ejemplo:', e1.prediction.picks.map((p) => `${p.label} ${(p.prob * 100).toFixed(0)}%`).join(' | '));
console.log('   ejemplo:', b1.prediction.picks.map((p) => `${p.label} ${(p.prob * 100).toFixed(0)}%`).join(' | '));

run('post', new Date(T.getTime() + 30 * 36e5));
m = read('matches.json');
const h = read('history.json');
assert(h.picks.length > 0, `historial: ${h.picks.length} recomendaciones calificadas`);
assert(h.picks.every((p) => ['hit', 'miss', 'void'].includes(p.result)), 'cada pick tiene resultado');
assert(Object.keys(read('ledger.json').entries).length === 0, 'no quedan pendientes');
assert(m.matches.find((x) => x.id === 'E1').graded?.length > 0, 'el partido terminado muestra sus aciertos');
console.log('   resumen:', JSON.stringify(h.summary));
console.log('\nTodo OK · datos de prueba en', dataDir);
