# Investigación técnica — motor musical Nexora

Fecha de revisión: 19-12-2026. Alcance: fuentes públicas, repositorios y licencias visibles; no se han usado archivos privados ni bases de datos confidenciales de empresas.

## Decisión de arquitectura
Mantener Nexora como orquestador y el worker de audio como proceso asíncrono con almacenamiento persistente. No ejecutar separación ni render pesado dentro de funciones serverless. Separar cuatro capas: análisis, separación, arreglo MIDI/síntesis y mezcla/entrega. Cada fase debe informar de su estado real.

## Componentes seleccionados

| Componente | Uso | Licencia/decisión |
|---|---|---|
| FFmpeg | Ingesta, conversión, mezcla y exportación | Verificar configuración de build y obligaciones LGPL/GPL de los codecs incluidos. |
| Demucs | Separación de stems | Código MIT; upstream de Meta archivado y el fork indica mantenimiento limitado. Mantener adaptador intercambiable y validar pesos/modelos por separado. |
| pretty_midi | Crear MIDI con pistas editables | MIT; primera versión del motor de arreglos. |
| FluidSynth | Sintetizar MIDI con SoundFont | LGPL; usar biblioteca/binario conforme a licencia y no empaquetar SoundFonts sin derechos. |
| Spotify Basic Pitch | Transcribir melodías a MIDI | Apache-2.0; candidato para fase siguiente, ejecutar como proceso opcional porque añade dependencias de ML y funciona mejor con una fuente/instrumento aislado. |
| Essentia | Análisis musical avanzado | AGPL-3.0; no incorporar al SaaS propietario sin revisión legal y de arquitectura. |
| Matchering | Masterización por referencia | GPL-3.0; no incorporarlo directamente al runtime comercial sin revisión legal. |
| MusicGen / AudioCraft | Generación musical desde texto o melodía | Código MIT, pero pesos de MusicGen publicados bajo CC-BY-NC 4.0; no usar esos pesos en producto comercial. |
| StemDeck | Referencia UX de separación y mixer | AGPL-3.0 actual; estudiar interacción, no copiar código al SaaS sin revisión. |
| Grok-1 | Investigación general de modelos | 314B parámetros; coste de infraestructura desproporcionado para esta función, no es un motor de audio. |

## Qué aprendemos de implementaciones públicas
- Demucs se integra habitualmente como worker local/servidor y entrega stems a una DAW o mixer; separar el proceso largo de la interfaz evita bloquear la aplicación.
- StemDeck demuestra el valor de presentar waveform, mute/solo, bucles y exportación por pista; es una referencia de experiencia, no una dependencia recomendada por su licencia AGPL.
- FluidSynth ofrece una vía reproducible para renderizar MIDI a audio con SoundFonts, sin depender de un servicio generativo de pago.
- Basic Pitch permite obtener notas y pitch bends desde una pista aislada y exportar MIDI; debe ejecutarse después de separar voz/instrumento, no sobre una mezcla compleja si se busca precisión.

## Implementación por fases
1. **Ahora:** arreglo MIDI algorítmico editable (piano, cuerdas, bajo y batería suave), con render opcional FluidSynth + SoundFont con licencia confirmada.
2. **Siguiente:** análisis BPM/tonalidad y Basic Pitch opcional para convertir melodía de voz o guitarra a MIDI.
3. **Después:** editor multipista en Nexora (waveform, volumen, paneo, mute/solo, ganancia y versiones).
4. **Mezcla:** cadena reproducible de EQ, compresión, reverb, automatización y sidechain; conservar mezcla seca y procesada.
5. **Mastering:** medición LUFS, true peak, rango dinámico, EQ y limitación; presets por destino y reporte técnico. No etiquetar normalización como mastering profesional.
6. **Generación avanzada:** evaluar modelos con licencia comercial expresa; no usar pesos no comerciales de MusicGen.
7. **Entrega:** WAV 24-bit/48 kHz, MP3, MIDI, stems, versión instrumental y reporte de procesamiento.

## Reglas de cumplimiento
- La licencia del código no garantiza la licencia de los pesos, datasets, SoundFonts, samples ni codecs.
- Mantener inventario SBOM y avisos de terceros; fijar versiones y escanear vulnerabilidades.
- Nunca enviar audio privado a terceros sin consentimiento y contrato.
- Conservar siempre la grabación original y describir artefactos de separación.
- No declarar producción, mezcla o masterización completadas si no existen archivos verificables.

## Fuentes públicas
- Spotify Basic Pitch: https://github.com/spotify/basic-pitch
- Demucs upstream (archivado): https://github.com/facebookresearch/demucs
- FluidSynth: https://github.com/FluidSynth/fluidsynth y https://www.fluidsynth.org/
- AudioCraft/MusicGen: https://github.com/facebookresearch/audiocraft
- Essentia: https://github.com/MTG/essentia
- Matchering: https://github.com/sergree/matchering
- StemDeck: https://github.com/stemdeckapp/stemdeck
- Grok-1: https://github.com/xai-org/grok-1
