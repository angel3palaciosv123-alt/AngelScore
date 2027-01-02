// Asistente de Angel Score (función de Vercel). La clave GEMINI_API_KEY vive en Vercel y nunca llega al navegador.
import fs from 'node:fs/promises';
import path from 'node:path';

const MODELS = [process.env.GEMINI_MODEL, 'gemini-3.8-flash', 'gemini-3.5-flash-lite'].filter(Boolean);

async function context() {
  const d = JSON.parse(await fs.readFile(path.join(process.cwd(), 'data', 'matches.json'), 'utf8'));
  const games = d.matches.filter((m) => m.state !== 'post' && m.prediction && new Date(m.date) - Date.now() < 48 * 36e5).slice(0, 14)
    .map((m) => ({
      partido: `${m.home.name} vs ${m.away.name}`, fecha: m.date, proyeccion: m.prediction.markets.projected,
      selecciones: m.prediction.picks.slice(0, 10).map((p) => ({ texto: p.label, probabilidad: p.prob, cuota_casa: p.odds || null, casa: p.book || null })),
    }));
  return { actualizado: d.updatedAt, partidos: games };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Usa POST.' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: 'Falta la variable GEMINI_API_KEY en Vercel (Settings → Environment Variables) y volver a desplegar.' });
  const msgs = (Array.isArray(req.body?.messages) ? req.body.messages : []).slice(-6)
    .map((m) => ({ role: m.role === 'model' ? 'model' : 'user', parts: [{ text: String(m.text || '').slice(0, m.role === 'model' ? 1500 : 400) }] }));
  if (!msgs.length) return res.status(400).json({ error: 'Escribe una pregunta.' });
  try {
    const system = `Eres "Angel IA", asistente de Angel Score. Responde en español, corto y directo, sin formato markdown.
Usa SOLO los datos del JSON; si algo no está (lesiones, noticias, cuotas), dilo. Las probabilidades son estimaciones del modelo.
Nunca llames segura a una apuesta ni prometas ganancias. En combinadas, multiplica las probabilidades y di cuánto puede fallar; recomienda apostar solo una parte pequeña del bank.
Hora actual: ${new Date().toISOString()} (el usuario está en Colombia). DATOS: ${JSON.stringify(await context())}`;
    for (const model of MODELS) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: msgs, generationConfig: { maxOutputTokens: 2000 } }),
      });
      if (!r.ok) { console.warn('Gemini', model, r.status); continue; }
      const j = await r.json();
      const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
      if (text) return res.status(200).json({ text });
    }
    return res.status(502).json({ error: 'La IA no respondió (límite gratuito o clave inválida). Intenta en un momento.' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'No se pudo consultar la IA.' });
  }
}
