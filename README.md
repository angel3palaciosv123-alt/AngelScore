# Angel Score

Pronósticos estadísticos de la **NBA**: puntos por equipo y jugador, líneas bajas, combinada del día (cuota 2 a 3) e historial de aciertos.

- Datos: API pública de ESPN (sin clave), un día por consulta.
- Actualización: GitHub Actions cada 2 horas (`Actions → Actualizar datos de Angel Score → Run workflow` para forzarla).
- Cuotas reales (opcional): crea una clave gratis en the-odds-api.com y guárdala como secreto `ODDS_API_KEY` en GitHub. Busca primero Betano (Reino Unido, Alemania, Ontario; no Colombia) y si no hay, otra casa.
- IA opcional: secreto `GEMINI_API_KEY`.
- Asistente de chat (Vercel): variable de entorno `GEMINI_API_KEY` en el proyecto de Vercel.
- Ajustes: `config.json`. Prueba sin internet: `npm test`.

Las probabilidades son estimaciones, no garantías. +18.
