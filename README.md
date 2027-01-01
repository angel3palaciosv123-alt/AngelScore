# NBA Score

Pronósticos estadísticos de la **NBA**: puntos por equipo y jugador, líneas bajas, combinada del día (cuota 2 a 3) e historial de aciertos.

- Datos: API pública de ESPN (sin clave), un día por consulta.
- Actualización: GitHub Actions cada 2 horas (`Actions → Actualizar datos de NBA Score → Run workflow` para forzarla).
- IA opcional: secreto `GEMINI_API_KEY`.
- Ajustes: `config.json`. Prueba sin internet: `npm test`.

Las probabilidades son estimaciones, no garantías. +18.
