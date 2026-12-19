# Music & Video Producer — Pipeline de producción de audio

## Objetivo
Convertir al agente Music & Video Producer en el responsable de coordinar un flujo de producción musical de principio a fin desde Nexora. El usuario entrega un archivo de audio y describe el resultado; Nexora debe gestionar las etapas, conservar los originales y devolver entregables verificables.

## Flujo funcional previsto

1. **Entrada de audio**
   - Aceptar cargas de WAV, MP3, M4A y formatos de vídeo habituales con audio.
   - Validar formato, duración, tamaño, canales y frecuencia de muestreo.
   - Guardar el original sin modificaciones y crear un identificador de proyecto.
   - Mostrar estado, errores y requisitos de archivo con claridad.

2. **Preparación y separación de pistas**
   - Extraer audio de vídeo cuando corresponda.
   - Convertir una copia de trabajo a un formato interno consistente (preferentemente WAV PCM).
   - Ofrecer separación de voz, instrumental y, cuando el motor lo permita, guitarra, bajo, batería y otros stems.
   - Mantener intacta la voz original por defecto. No sustituirla por voz sintética ni clonar la voz.
   - Si la separación no está disponible o falla, conservar la mezcla original y comunicarlo; no simular stems.

3. **Producción y arreglos**
   - Recibir instrucciones de estilo, tempo, tonalidad, estructura, instrumentos, intensidad y referencias creativas.
   - Crear o incorporar pistas instrumentales independientes: piano, guitarras, bajo, batería, cuerdas, sintetizadores y otros arreglos.
   - Permitir coros adicionales armonizados como pistas separadas, sin tapar ni reemplazar la voz principal.
   - Dar control de aprobación antes de cambios destructivos o de sustituir material original.

4. **Mezcla**
   - Alinear y balancear pistas; aplicar ecualización, compresión, reverberación, paneo y automatizaciones según el estilo.
   - Mantener margen de pico y evitar clipping.
   - Generar una premezcla para revisión y permitir iteraciones.

5. **Masterización**
   - Ajustar loudness, dinámica, tonalidad global y picos para el destino elegido (streaming, vídeo o descarga).
   - Exportar formatos de entrega adecuados, como WAV de alta calidad y MP3.
   - No afirmar que cumple estándares concretos sin medir y registrar los valores.

6. **Entrega y trazabilidad**
   - Entregar mezcla final, instrumental y stems disponibles, además de la versión original.
   - Mostrar formatos, duración, tamaño, parámetros medidos y enlaces de descarga.
   - Registrar cada etapa, herramienta utilizada, resultado, errores y costes.
   - Permitir reanudar trabajos y descargar versiones anteriores.

## Arquitectura e integraciones
- Implementar el flujo en backend; el agente conversacional planifica y orquesta, pero no debe fingir que el texto generado equivale a procesamiento de audio.
- Priorizar software libre/autohospedable y APIs con nivel gratuito real. Evaluar licencias, límites de uso, disponibilidad de API, privacidad y coste antes de integrar.
- Diseñar adaptadores desacoplados para separación de fuentes, generación/arreglos, mezcla y masterización. Una herramienta no debe ser requisito rígido para todo el pipeline.
- Guardar archivos grandes en almacenamiento de objetos; usar base de datos solo para metadatos, estados y trazabilidad.
- Procesar trabajos largos de forma asíncrona con estados: recibido, validando, separando, produciendo, mezclando, masterizando, entregado o error.
- Añadir límites de tamaño/duración, autenticación, validación de tipo real de archivo, protección de secretos y limpieza configurable de temporales.

## Criterios de aceptación
- Una canción puede cargarse desde Nexora sin que el usuario tenga que abrir servicios externos.
- El original permanece descargable e intacto.
- La voz principal original se conserva salvo autorización expresa distinta.
- Cada etapa informa si se ejecutó realmente, con qué motor y con qué resultado.
- Si no hay herramienta conectada, el agente lo identifica como bloqueo y no declara el trabajo terminado.
- La entrega incluye al menos una mezcla final reproducible y metadatos verificables.

## Estado actual
Este documento define el alcance que debe implementarse. La presencia de esta especificación o del agente en el panel no significa que las integraciones de audio estén ya conectadas ni que el pipeline esté operativo. Antes de anunciar disponibilidad, deben implementarse los adaptadores, el almacenamiento, la cola de trabajos, la interfaz de carga/estado/descarga y pruebas de extremo a extremo.
