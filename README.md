# CV Studio

Aplicación local de React + Vite para editar CVs en un único modelo, cambiar entre plantillas y exportar a PDF, JSON Resume o HTML autocontenido. Incluye proyectos independientes para editar archivos PDF y DOCX.

## Inicio rápido

Requiere Node.js 22.9 o superior.

```sh
npm ci
npm run dev
```

Abre la URL local que muestra Vite. Los CV se guardan en LocalStorage; los proyectos PDF/DOCX y los originales de referencia se guardan en IndexedDB.

## Importar y editar currículum existente

En **Inicio**, **Mis CV** o **Documentos**, pulsa **Importar currículum existente**. Selecciona o arrastra un PDF, DOCX o DOC (máximo 30 MB y 30 páginas). Se crea un proyecto independiente; no necesitas elegir una plantilla.

- **PDF con texto:** PDF.js extrae texto, posiciones, tamaños, colores, imágenes y formas compatibles. Cada elemento se puede seleccionar, mover, redimensionar, editar o eliminar. El PDF exportado se genera de nuevo con texto seleccionable: el texto digital sustituido no permanece oculto debajo.
- **PDF escaneado:** Tesseract reconoce español e inglés localmente. Los modelos y WASM se sirven desde `ocr/` en el mismo sitio, bajo demanda; no se utiliza un servicio de OCR externo. Se activa en páginas sin texto; para documentos mixtos puedes forzarlo en todas las páginas.
- **DOCX y DOC:** LibreOffice convierte temporalmente Word a PDF en el backend; después se aplica la misma extracción editable. No se importa HTML proporcionado por el documento.
- **Secciones:** detección por encabezados de datos personales, perfil, experiencia, formación, habilidades, certificaciones, idiomas y referencias. Las imágenes se marcan como candidatas a fotografía, sin reconocimiento facial. Puedes corregir la asignación, agregar secciones, eliminarlas y cambiar su orden.
- **Edición:** doble clic o Enter sobre un texto; panel de contenido y diseño, controles de movimiento/tamaño, deshacer y vista del original. La superficie editable refleja los cambios inmediatamente. «Ajustar altura» ayuda cuando un texto nuevo ocupa más líneas.
- **Descarga:** PDF con texto seleccionable o Word `.docx` con cuadros de texto, imágenes y formas posicionadas. El Word exportado se ha comprobado reabriéndolo en LibreOffice; otros procesadores pueden interpretar de forma diferente los cuadros de texto VML.
- **Continuar después:** autoguardado en IndexedDB y reapertura desde Documentos, incluyendo los bytes originales y el modelo editable. Borrar los datos del sitio elimina estos proyectos; no hay sincronización entre dispositivos.

### Backend Word

Instala **LibreOffice Writer** y ejecuta en terminales separadas:

```sh
# Debian/Ubuntu
sudo apt-get install libreoffice-writer
npm run dev:api
npm run dev
```

La importación PDF/OCR funciona sin backend. Para Word, Vite reenvía `/api/documents/convert` al puerto 4174. En GitHub Pages se necesita alojar la API aparte y configurar al compilar `VITE_DOCUMENT_API_URL=https://api.example.com`; `FRONTEND_URL` en el backend debe coincidir con el origen del frontend.

| Variable opcional | Uso |
|---|---|
| `LIBREOFFICE_PATH` | Ejecutable de LibreOffice; por defecto `libreoffice`. |
| `DOCUMENT_TMP_DIR` | Directorio temporal privado del servicio; por defecto el temporal del sistema. Debe existir y ser escribible por el usuario del backend. |
| `VITE_DOCUMENT_API_URL` | URL pública del backend de conversión, sin secretos. |

Los documentos Word se transmiten al backend elegido; la interfaz lo indica antes de subirlos. Se usan perfiles y directorios temporales únicos, permisos privados, macros deshabilitadas, un límite de dos conversiones simultáneas, 12 solicitudes/minuto por IP y 45 segundos por conversión. Se eliminan los archivos temporales al terminar, incluso cuando la conversión falla. Un cierre forzoso del proceso puede dejar temporales; configura su limpieza en el servicio. No se registran textos ni nombres originales en el backend.

Se validan firmas, tamaño, estructura ZIP/XML, expansión de DOCX y relaciones externas activas. Para un backend público, ejecuta el conversor con un usuario sin privilegios, sin acceso a archivos privados y con aislamiento de red/proceso y límites de memoria del contenedor: LibreOffice procesa documentos binarios no confiables y el perfil de configuración no constituye un sandbox. Usa HTTPS para la transmisión.

### Fidelidad y límites

El proyecto separa `content`, `layout`, `assets` y `sections` (`schemaVersion: 1`). No se completa ni inventa información. La clasificación es heurística; no es un analizador semántico de historial laboral.

Se conservan posiciones, columnas y orden cuando son extraíbles. Las fuentes se sustituyen por familias compatibles; no se garantiza identidad tipográfica. Máscaras, degradados, recortes, ligaduras, tablas complejas, encabezados y objetos Word pueden necesitar ajustes. Los avisos del proyecto explican estas aproximaciones y permiten comparar con el original. Reorganizar secciones mueve sus elementos; en columnas de distinto tamaño conviene revisar solapamientos.

En escaneos se sustituye el texto reconocido por elementos editables y se conserva un fondo residual gráfico; se separan regiones de imagen detectables. Los trazos o textos que el OCR no reconoce pueden quedar en ese fondo y no se vuelven editables automáticamente. **No es una herramienta de redacción segura.** Revisa nombres, fechas, caracteres y fotografías antes de exportar. La precisión depende de la resolución, orientación e idioma. Los símbolos o escrituras sin fuente compatible generan un error explícito en la exportación PDF en lugar de perderse silenciosamente.

## Publicar en GitHub Pages

El workflow `.github/workflows/deploy.yml` instala dependencias con `npm ci`, compila la aplicación y publica `dist` cuando hay un push a `main` (también se puede iniciar manualmente desde Actions). En GitHub, abre **Settings → Pages** y selecciona **GitHub Actions** como fuente de publicación.

La aplicación pública estará en <https://falucerol-arch.github.io/CV-Studio/>. Vite utiliza `/CV-Studio/` como base en compilaciones de producción y mantiene `/` en desarrollo local, así que los recursos compilados cargan desde la ruta correcta del repositorio. Las pantallas usan rutas hash compatibles con GitHub Pages: `#/inicio`, `#/curriculums` y `#/editar/ID/seccion`. Esto permite recargar o compartir la URL sin pedir al servidor una ruta que no existe.

Los currículums se guardan en el LocalStorage de cada navegador y la descarga PDF se genera en el cliente. No se sincronizan entre usuarios ni navegadores. **Canva Connect** sí necesita el backend Node de `server/` y credenciales OAuth; GitHub Pages solo sirve archivos estáticos, por lo que ese backend debe alojarse aparte antes de habilitar Canva en producción.

## Formatos y plantillas

- El adaptador JSON Resume 1.x importa y exporta el formato estándar. Los datos específicos de CV Studio viajan en `custom.cvStudio` para conservarlos al hacer un ciclo de exportación e importación.
- Las plantillas locales se describen en `src/templates/registry.js`. El motor actual usa React/HTML/CSS y `@react-pdf/renderer`.
- La opción **JSON Resume · Class** también descarga un HTML independiente. Su función `render(resume)` acepta el objeto estándar y genera un documento con CSS integrado, sin dependencias de red.
- Azurill, Bronzor y Chikorita adaptan tres layouts de Reactive Resume al formulario y los datos existentes; cada una se dibuja en HTML y en `@react-pdf/renderer`. La licencia y matriz del catálogo de 18 layouts están en `TEMPLATE_SOURCES.md`; el texto MIT está en `THIRD_PARTY_NOTICES.md`.
- El listado de fuentes de Canva se limita a los diseños que el usuario autorizó en su cuenta; no se carga una galería pública de Canva.

## Pruebas y compilación

```sh
npm test
npm run build
```

Las pruebas de conversión necesitan LibreOffice Writer instalado. Pruebas de navegador (Chromium, vistas de 360, 768 y 1440 px):

```sh
npx playwright install chromium
npm run test:e2e
```

Las pruebas E2E compilan primero, arrancan el backend y verifican la aplicación bajo `/CV-Studio/`, la misma base de GitHub Pages. Cubren creación, persistencia, descarga, edición de documentos e importación de PDF con una/dos columnas, DOCX, DOC binario y un PDF escaneado con OCR real local. `npm test` incluye validación de archivos, guardado, exportación, reapertura Word mediante LibreOffice y API Canva con respuestas simuladas. El despliegue se realiza después de superar ambas suites.

## Canva Connect opcional

Canva necesita credenciales de una integración creada en Canva Developers. Copia `.env.example` a `.env`, completa `CANVA_CLIENT_ID` y `CANVA_CLIENT_SECRET`, y registra la URL de redirección indicada en el archivo de entorno. En dos terminales ejecuta:

```sh
npm run dev:api
npm run dev
```

El backend aísla los tokens por sesión de navegador mediante cookies HttpOnly. Las sesiones duran 8 horas, permanecen en memoria y se pierden al reiniciar el proceso. OAuth utiliza PKCE y estado de un solo uso con caducidad de 10 minutos. Las operaciones POST requieren protección CSRF. Incluye límites de peticiones/cuerpo, tiempos de espera y renovación de tokens serializada.

Configuración opcional, sin cambiar las credenciales existentes:

| Variable | Uso |
|---|---|
| `API_HOST` | Dirección de escucha; por defecto `127.0.0.1`. Para contenedores puede configurarse `0.0.0.0`. |
| `API_PORT` | Puerto del backend; por defecto `4174`. El proxy de Vite usa ese puerto predeterminado. |
| `FRONTEND_URL` | URL completa del frontend, incluida `/CV-Studio/` si corresponde. Determina el origen CORS permitido y el retorno de OAuth. |
| `CANVA_REDIRECT_URI` | Callback registrado en Canva; debe apuntar al backend. |
| `VITE_CANVA_API_URL` | Origen público del backend, por ejemplo `https://api.example.com`, cuando se aloja separado. Se configura al compilar el frontend; no contiene secretos. |

En producción usa HTTPS. Se recomienda servir la API con un proxy bajo el mismo sitio: los navegadores pueden bloquear cookies de terceros si el frontend y la API tienen dominios distintos, aun con `SameSite=None; Secure`. La sesión actual es de un navegador; no es una cuenta de usuario ni permite sincronizar dispositivos. Para varias instancias del backend hace falta un almacén de sesiones compartido y tokens cifrados en reposo.

El secreto de Canva nunca debe exponerse mediante variables `VITE_*`. La conexión real requiere la autorización del propietario de la cuenta. Las pruebas automatizadas usan una API simulada y no acceden a credenciales.

## CV-Studio AI (Gemini)

El backend expone `POST /api/ai/{analyze|improve|experience|correct|ats|adapt}`.
El cuerpo es `{ consent: true, resume: "...", text: "...", jobDescription: "..." }`;
`text` se usa para las operaciones de redacción y `jobDescription` para ATS/adaptación.
La respuesta tiene `{ operation, model, data }` con JSON estructurado. Se exige
consentimiento explícito, hay límites de entrada/salida, cuotas por IP o token,
deduplicación en memoria y protección CORS. La API no registra CV, PII ni secretos.

Configura `GEMINI_API_KEY` únicamente en el backend (nunca con prefijo `VITE_`).
Opcionalmente `AI_API_TOKEN` protege los endpoints mediante Bearer; `AI_RATE_LIMIT` y
`AI_DAILY_QUOTA` controlan el consumo. Sin API key, la IA responde 503 sin afectar las
restantes funciones. Antes de procesar CV reales, informa al usuario y verifica las
condiciones de privacidad y retención aplicables de Gemini.

En producción `AI_API_TOKEN` es obligatorio y debe inyectarse mediante un gateway o
una autenticación de usuario; nunca debe compilarse en el frontend. Las cuotas se
persisten en SQLite (`AI_QUOTA_DB`) y la cuota global se configura con
`AI_GLOBAL_DAILY_QUOTA`. Sirve el backend detrás de HTTPS/reverse proxy, mantén
`API_HOST=127.0.0.1` cuando el proxy esté en el mismo host y pasa únicamente las
variables necesarias al proceso. El backend aplica CSP, no guarda caché de respuestas
AI y LibreOffice recibe un entorno mínimo; aun así, LibreOffice debe ejecutarse en un
contenedor sin privilegios y sin red en producción.

## Almacenamiento y edición

- Los documentos se guardan en este navegador, sin sincronización en la nube. Borrar los datos del sitio también los elimina. Exporta JSON para respaldar los CV; las insignias y el estado de los estudios se conservan al reimportar.
- Los errores de cuota o almacenamiento bloqueado se muestran explícitamente. Los datos locales corruptos se conservan sin sobrescribirlos.
- En **Mis currículums** puedes exportar todos tus CV como una copia de seguridad JSON e importarla después. Los conflictos de ID se importan como copias nuevas, sin sobrescribir documentos existentes.
- La biblioteca muestra un aviso de almacenamiento local y cada editor indica si está guardando, cuándo se guardó por última vez o si el navegador rechazó el guardado. También puedes duplicar cualquier CV desde su tarjeta.
- En la sección **Plantilla** puedes elegir color de acento y tamaño de letra (pequeño, normal o grande); ambas opciones se guardan con el CV y se aplican a la vista previa y al PDF.
- El HTML de Word se sanea antes de mostrarse, pegarse y guardar cambios. Su conversión a DOCX sigue siendo una reconstrucción de contenido: no conserva necesariamente todos los elementos complejos del original.
- PDF original: las correcciones son capas visuales. Cubrir texto **no elimina el contenido interno** y no equivale a una redacción segura.
- Importación de proyectos: PDF hasta 30 MB y DOCX hasta 15 MB. Los límites no garantizan que cualquier documento complejo pueda procesarse en un dispositivo con poca memoria.

## PDF, plantillas y rendimiento

El motor PDF se carga cuando se solicita una vista previa, comparación o descarga; no se regenera por cada tecla. La vista previa PDF muestra la paginación real y la descarga reutiliza el resultado mientras el CV no cambie.

La plantilla ATS conserva texto seleccionable y una sola columna incluso si se aplicó una personalización anterior con columnas. Esto facilita la lectura automatizada, sin garantizar un resultado particular en todos los sistemas ATS. Las tipografías PDF utilizan equivalencias estándar (por ejemplo, Arial → Helvetica).

## Organización

- `src/App.jsx`: composición principal, formularios y modelo del CV.
- `src/components/`: editores de documentos, acciones PDF, conexión Canva y diálogos reutilizables.
- `src/hooks/`: persistencia de colecciones, autoguardado de proyectos y foco de diálogos.
- `src/lib/`: saneamiento HTML y cola de guardado.
- `src/adapters/`: JSON Resume, PDF, IndexedDB y cliente Canva.
- `src/features/importedResume/`: modelo contenido/diseño, validación, extracción, OCR, editor y exportación del currículum importado.
- `src/templates/`: registro de proveedores y diseños HTML/PDF.
- `src/data/sampleResume.js`: CV de ejemplo en español e inglés y mezcla pura por campo para vistas previas.
- `server/canvaServer.js`: API testeable; `server/index.js`: arranque del proceso.
- `server/documentConversion.js`: conversión temporal Word; `server/apiServer.js`: composición de ambas APIs.
- `e2e/`: pruebas de navegador sobre la compilación de producción.

## Vista previa con datos de ejemplo

Las miniaturas, el selector de plantillas y la vista previa del editor usan un CV de ejemplo completo cuando el usuario todavía no ha completado un campo. La mezcla es por campo: un texto propio no vacío reemplaza solo ese texto; una lista propia con al menos un elemento válido reemplaza toda la lista de ejemplo. Los elementos vacíos no cuentan como contenido.

El ejemplo solo existe en vistas previas. Nunca se incorpora al CV guardado ni se envía a PDF, Word, JSON Resume, HTML o copias de seguridad. En el editor puede ocultarse con «Ocultar ejemplo».

Para agregar un campo nuevo, añádelo al objeto español e inglés de `src/data/sampleResume.js`, marca los elementos de ejemplo con `isSample: true` y, si es una lista o un campo fuera de `personal`, incorpora su regla en `mergeWithSample`. Añade también un caso a `sampleResume.test.js`.

## Dependencias directas revisadas

| Paquete | Licencia declarada |
|---|---|
| `react`, `react-dom` | MIT |
| `@react-pdf/renderer` | MIT |
| `pdf-lib`, `docx`, `dompurify` | MIT; DOMPurify también permite MPL-2.0 |
| `pdfjs-dist` | Apache-2.0 |
| `mammoth` | BSD-2-Clause |
| `tesseract.js`, `@tesseract.js-data/eng`, `@tesseract.js-data/spa` | Apache-2.0 |
| `fflate`, `@pdf-lib/fontkit`, `vite-plugin-static-copy` | MIT |
| `@fontsource/noto-sans` | SIL Open Font License 1.1 |
| `lucide-react` | ISC |
| `vite`, `@vitejs/plugin-react`, `tailwindcss`, `postcss`, `autoprefixer` | MIT |

No se agregaron dependencias externas de temas para esta integración.

## Sistema visual Astryx

### Rediseño y acceso seguro a IA

El asistente verifica una sesión real antes de enviar datos. El backend actual
todavía exige un bearer privado y no implementa sesiones: **la IA permanece
bloqueada**, sin afectar la creación/edición local de CV. No añadas ese bearer a
variables `VITE_*` ni al almacenamiento del navegador.

- [Contrato de sesión, autorización, CSRF y operaciones para Backend](docs/AI_FRONTEND_CONTRACT.md).
- [Privacidad y verificación de CSP/HTTPS en el despliegue](docs/FRONTEND_SECURITY_DEPLOYMENT.md).

El consentimiento se solicita por operación; se puede retirar y revisar el texto
minimizado antes del envío. El historial de propuestas es temporal y deshacer
solo modifica el campo identificado si su contenido sigue coincidiendo.
Cartas de presentación, traducción y sugerencias específicas de habilidades
permanecen deshabilitadas hasta disponer de endpoints reales.

CV Studio incorpora Astryx de forma incremental: se usan sus hojas de reset,
tokens/theme neutral y el componente oficial `Button` en el asistente AI, mientras
se conservan las primitivas shadcn y los estilos de los documentos existentes.
Astryx requiere React 19+, por lo que React y React DOM se actualizaron a la rama
19 sin cambiar el modelo local ni el renderizado de currículums importados. La
integración funciona junto a Tailwind mediante capas CSS y mantiene el modo claro/
oscuro propio de CV Studio. No se modifica el diseño interno de los CV importados.
