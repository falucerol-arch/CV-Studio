# Rediseño CV Studio — verificación

## Implementación

- `src/components/StudioHome.jsx`, `src/studio-home.css`: portada editorial,
  acciones de inicio/importación, proyectos recientes y galería con búsqueda,
  categorías y seis vistas iniciales (carga incremental).
- `src/App.jsx`, `src/studio-workspace.css`, `src/main.jsx`: espacio de trabajo
  con edición izquierda plegable, ancho ajustable por teclado, lienzo central,
  zoom y asistente independiente a la derecha. Navegación horizontal de secciones.
  En pantallas pequeñas la vista previa usa el diálogo existente y la IA aparece
  en una sección accesible; no se oculta permanentemente.
- Vista limpia por defecto; «Editar distribución» conserva las herramientas
  anteriores. No se cambiaron los renderizadores ni los modelos de documentos.
- Astryx oficial: Theme/tema neutral, Button, Card, Heading, Text, Badge y Banner;
  se conservan los diálogos Radix y componentes existentes. No se añadieron
  dependencias durante este rediseño.
- `src/features/ai/`: cliente de sesión/CSRF que falla cerrado, minimización,
  consentimiento revocable, comparación, cancelación, regeneración explícita,
  historial en memoria y aplicación/deshacer por campo estable.
- `e2e/securityUi.spec.js`: con backend real sin sesiones, no se realizan POST
  de IA ni se almacenan credenciales en el navegador.

## Verificación efectuada

- `npm run build`: correcto; React/React DOM instalados 19.3.1.
- `npm test`: 53 pruebas correctas, incluidas 10 nuevas pruebas de IA.
- `npm run test:e2e`: 14 correctas tras corregir duplicidad de nombre accesible
  del CTA y restaurar la etiqueta de importación.
- Chromium 360, 768 y 1440 px: sin errores JavaScript ni desbordamiento horizontal
  en el recorrido portada/editor/asistente; capturas claro/oscuro.
- Regresión E2E: PDF original, DOC/DOCX con LibreOffice, OCR real local,
  persistencia, exportaciones y Canva con fixtures de prueba.
- `npm audit --audit-level=high` y auditoría de dependencias de producción:
  cero vulnerabilidades conocidas reportadas en esta ejecución.
- Comprobación por patrones de fuente y dist sin encontrar claves Google de
  formato completo, PEM privadas o variables VITE de secretos. No se leyeron
  valores de entornos privados; no equivale a una auditoría completa del historial.

Capturas locales (no publicadas): `/tmp/opencode/cv-visual/`, `before-home.png`,
`before-editor.png`, `after-home-{360,768,1440}.png`,
`after-editor-*`, `after-ai-*`, `after-dark-*`.

## Límites y pendientes

- No existe login/sesión del backend: la interfaz de verificación **no sustituye
  autenticación**. IA bloqueada hasta completar `AI_FRONTEND_CONTRACT.md`.
- No existen endpoints de cartas, traducciones o recomendación específica de
  habilidades. Se muestran como pendientes, sin respuestas simuladas.
- El flujo real contra Gemini no se probó con credenciales privadas.
- CSP/HTTPS se deben probar en el despliegue final; las pruebas locales no
  certifican esas cabeceras. Ver `FRONTEND_SECURITY_DEPLOYMENT.md`.
- El asistente se carga bajo demanda y la galería no monta todas las plantillas
  al inicio, pero Astryx aumenta el bundle principal (aprox. 781 kB sin gzip,
  245 kB gzip) y el CSS completo (aprox. 525 kB, 87 kB gzip).
  No se afirma una reducción total del bundle. Persisten advertencias PDF.
- Se preservaron editores de documentos y diálogos existentes; su sustitución
  completa por Astryx y una auditoría WCAG formal quedan para otra etapa.
- No está certificado para producción: faltan sesiones, validación del proveedor,
  sandbox de LibreOffice y controles operativos bajo responsabilidad de Backend.
