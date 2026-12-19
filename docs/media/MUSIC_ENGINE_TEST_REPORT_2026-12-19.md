# Prueba inicial del motor musical — 19-12-2026

## Archivo de entrada
- Fuente: `maqueta_audio_original.wav` (extraída de la grabación original compartida).
- Duración: 269.421 s (4:29.4).
- Formato: PCM 24-bit, 48 kHz, estéreo.
- El original se conserva intacto.

## Análisis exploratorio local
- Estimación de tempo por onset: 143.55 BPM. Para una balada se probó provisionalmente el pulso half-time de 72 BPM; no es una detección musical validada.
- Perfil cromático: B minor y B major obtuvieron puntuaciones muy próximas. Se utilizó B minor solo como hipótesis de arreglo, no como tonalidad confirmada.
- Progresión experimental: Bm – G – D – A.

## Resultado de la prueba del generador MIDI
- Estado: generado y reabierto correctamente con pretty_midi.
- Duración MIDI: 269.867 s, aproximadamente la duración de la grabación.
- Pistas: Piano (324 notas), Strings (123), Warm Bass (81), Soft Drums (972).
- MIDI: `arreglo_prueba_Bm_G_D_A.mid`.
- El nombre General MIDI del bajo se corrigió a `Electric Bass (finger)` tras detectar que `Fingered Bass` no es un nombre válido para pretty_midi.
- No se renderizó audio: FluidSynth/SoundFont autorizado no está configurado.

## Prueba de separación Demucs
- El paquete Demucs 4.0.1 está instalado en el entorno de prueba.
- La ejecución no pudo descargar el peso preentrenado `htdemucs` por falta de conectividad de red; por tanto, no hay stems generados ni se afirma que la separación haya funcionado.
- El worker se ha corregido para conservar el original y continuar con el arreglo MIDI aunque la separación no esté disponible. La calidad de separación sigue pendiente de prueba con pesos descargados.

## Artefactos generados en la prueba
- `partitura_guia_arreglo_prueba.pdf`: guía armónica por compases, pistas y advertencias; no es una transcripción nota-por-nota de la voz.
- `arreglo_prueba_Bm_G_D_A.mid`: cuatro pistas MIDI editables.

## Conclusión
La prueba confirma que el generador MIDI produce y vuelve a leer un archivo multipista de duración completa. No confirma todavía producción de audio instrumental, separación vocal, mezcla final ni masterización profesional. Próximas fases: integrar Basic Pitch, análisis robusto de tonalidad/tempo, mezclador multipista y cadena de mastering medible. No se ha contratado ningún servicio de pago.
