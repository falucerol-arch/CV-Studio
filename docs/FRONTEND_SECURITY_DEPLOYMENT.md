# Frontend y despliegue seguro

## Estado

Las funciones locales (crear, editar, importar, previsualizar, exportar y guardar)
no requieren cuenta. La IA **no está habilitada con el backend actual**: su bearer
privado no es una sesión de usuario. La interfaz consulta el contrato descrito en
[`AI_FRONTEND_CONTRACT.md`](AI_FRONTEND_CONTRACT.md) y bloquea las operaciones ante
404, sesión inválida o procesamiento no autorizado. No incorporar tokens privados
en JavaScript, variables `VITE_*`, almacenamiento del navegador ni parámetros URL.

La pantalla de acceso muestra la necesidad de una sesión y permite verificarla;
no crea usuarios ni presenta un login ficticio. Backend debe implementar el flujo
real de login/logout, sesiones y autorización antes de habilitarla.

## CSP y mismo origen

La cabecera CSP que actualmente devuelve la API **no protege el HTML servido por
Vite/GitHub Pages**. El proxy/CDN que entrega `index.html` debe aplicar la política.
No se han relajado las cabeceras del backend para el rediseño.

Comprobar en staging HTTPS, con la política de producción:

- React y Astryx usan módulos locales; StyleX consume el CSS precompilado.
- Los controles de zoom y los documentos utilizan atributos `style`; distinguir
  estilos en línea de scripts en línea al definir la política.
- PDF.js usa un worker local, y los documentos/imágenes utilizan URLs `blob:` y
  `data:` según el caso.
- OCR requiere WebAssembly y workers. La política actual `script-src 'self'`
  puede impedir compilar WASM: el responsable de seguridad debe evaluar el permiso
  específico `wasm-unsafe-eval`, no habilitar `unsafe-eval` indiscriminadamente.
- Las fuentes externas existentes pueden ser bloqueadas por `font-src 'self'`.
  Autoalojarlas o aceptar el fallback; no abrir dominios arbitrarios.
- `connect-src` debe permitir solo el origen de la API autorizado. Esta integración
  exige mismo origen para cookies/CSRF; un frontend en Pages necesita un gateway
  o alojamiento conjunto. No basta con publicar archivos estáticos para usar IA.

Pruebas de build o de navegador sin cabeceras de producción **no certifican CSP**.
LibreOffice, cuotas distribuidas, TLS, secretos y proxy siguen siendo
responsabilidad del backend/operación.

## Privacidad

El panel permite revisar el texto antes de enviarlo y retirar el consentimiento.
Nombre, contacto, imágenes, empresas e instituciones se excluyen de la
serialización; el texto libre aún puede contener datos personales.
Las propuestas e historial quedan en memoria. Retirar consentimiento cancela la
espera del navegador y borra esas propuestas, pero no garantiza que el servidor
o Google hayan detenido o borrado una solicitud ya recibida.

Backend debe verificar condiciones del proveedor, autorización y consentimiento
en cada operación; los indicadores de la sesión no sustituyen esa comprobación.
La política final debe identificar al responsable, finalidad, retención, derechos
y contacto reales del despliegue. Esta documentación no sustituye esa política.
