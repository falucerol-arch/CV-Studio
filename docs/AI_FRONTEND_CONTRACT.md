# Contrato frontend IA v1

## Estado real

Revisado `server/geminiServer.js` y el montaje en `server/apiServer.js`. Existen seis POST `/api/ai/{analyze,improve,experience,correct,ats,adapt}`. Actualmente autentican con un bearer `AI_API_TOKEN` del servidor; **no hay sesiones de usuario ni GET `/api/auth/session`**. El frontend no lee ni envía ese secreto. Por tanto la IA permanece bloqueada con el backend actual. Un 404, HTML de fallback, contrato inválido, sesión anónima/caducada o error de red nunca habilita operaciones.

No existen endpoints para sugerir habilidades, cartas ni traducciones: sus controles están explícitamente deshabilitados.

## Backend pendiente (requisito antes de habilitar)

Implementar autenticación real de usuarios y:

1. `GET /api/auth/session`, mismo origen, `Cache-Control: no-store`, JSON:
   ```json
   {
     "contractVersion": 1,
     "authenticated": true,
     "aiAuthorized": true,
     "processingAllowed": true,
     "privacyPolicyVersion": "2026-12",
     "csrfToken": "base64url-de-32-a-256-caracteres",
     "expiresAt": "2027-01-01T00:00:00.000Z"
   }
   ```
   La respuesta debe derivarse de una sesión real comprobada en servidor, nunca de una constante de despliegue. Sin sesión devolver 401 (o JSON `authenticated:false`, que bloquea). `aiAuthorized` debe reflejar el scope/permiso IA del usuario, y `processingAllowed` la aprobación efectiva del procesamiento con el proveedor para ese usuario/entorno. Ambos deben ser booleanos `true`; autenticación sola no basta. `privacyPolicyVersion` debe ser un string no vacío de la política vigente aprobada. Ausencia, denegación o valores de tipo incorrecto bloquean IA. Revalidar permisos, aprobación y política en cada POST; si cambian, rechazar la operación. `expiresAt` debe ser una fecha futura ISO. Cookie de sesión opaca HttpOnly, Secure en producción y SameSite; invalidación y expiración comprobadas en servidor.
2. Los seis POST deben autenticar esa cookie y validar `X-CSRF-Token` vinculado a esa sesión, además de Origin del mismo origen. Nunca aceptar el CSRF como sustituto de autenticación. Sustituir para el navegador el requisito de bearer de servidor; no publicar ni trasladar `AI_API_TOKEN` al cliente. No permitir CORS con credenciales a orígenes arbitrarios.
3. Responder 401 sesión inexistente/caducada, 403 CSRF/origen inválido, 429 límites, 503 proveedor no configurado; JSON y `no-store`. El frontend no muestra mensajes arbitrarios del servidor. Aplicar autorización, límites por usuario y globales del lado servidor, sin registrar prompts, cookies, CSRF ni secretos.
4. Mantener validación estricta de entradas/salidas y consentimiento por petición. Documentar política real de retención/borrado y condiciones del proveedor antes de producción; el frontend no promete procesamiento efímero ni borrado remoto.

Todas las peticiones del cliente usan `credentials: 'same-origin'`, `redirect: 'error'` y `cache: 'no-store'`. Solo una sesión obtenida y validada por `getAiSession` habilita CSRF/POST; objetos inventados no sirven. No hay almacenamiento persistente de sesión, prompts o historial.

El inicio de sesión sigue pendiente de implementación/integración del servidor. No se inventa endpoint de login ni botón que simule autenticación: la UI explica que la sesión la gestiona el servidor y solo ofrece «Verificar sesión». Cada verificación reinicia el consentimiento local y presenta la versión de política recibida.

## Contrato de operaciones existente

Entrada: `{consent:true,resume:string,text?:string,jobDescription?:string}`. Límites reales: resume 24000 caracteres, text/oferta 12000, cuerpo 64000 bytes. Se rechaza exceso sin truncar silenciosamente.

| Operación | Datos enviados | `data` de respuesta |
| --- | --- | --- |
| analyze | CV minimizado | summary, strengths[], gaps[], suggestions[] |
| improve | solo campo en resume y text | improved, changes[] |
| experience | solo descripción o logros de una experiencia en resume y text | improved, changes[] |
| correct | solo campo en resume y text | improved, changes[] |
| ats | CV minimizado, oferta opcional | score entero 0–100, matches[], missing[], recommendations[] |
| adapt | CV minimizado y oferta obligatoria en UI | summary, keywords[], changes[], warnings[] |

Envoltorio: `{operation,model,data}`; todos los textos y listas se validan antes de renderizar. `adapt.summary` es un análisis de adaptación del CV completo: no se aplica automáticamente al resumen personal. Solo respuestas `improved` se pueden aplicar. Texto renderizado por React, sin HTML generado.

La serialización excluye nombre, contacto, ubicación, foto, empresas, instituciones e imports. Incluye puesto, resumen, descripción/logros, habilidades y titulaciones. Los textos libres pueden contener datos personales; se ofrece vista previa y advertencia. Consentimiento revocable: aborta y limpia propuestas/historial/oferta, sin afirmar que retira datos ya enviados.

## Integración del padre: aplicación segura

Estado de coordinación: contrato comunicado al responsable del frontend por el coordinador. Esta sección continúa **pendiente de confirmación** hasta que ese responsable integre y verifique el callback real. No se ha cambiado `App` desde este trabajo; el lazy loading del panel corresponde al frontend. Actualizar este estado cuando se confirme la integración, sin asumirla por la existencia del marcador.

Se mantienen props `cv`, `section`, `onApply`, `onToast`. App implementa `applyAi`,
declara `aiContractVersion = 1` y utiliza `applyAiChange` para comparar y actualizar
un campo identificado. El callback antiguo que escribía la primera experiencia
fue sustituido; no habilitar integraciones alternativas por número de parámetros.

El padre debe implementar una función síncrona y declarar explícitamente:

```js
onApply.aiContractVersion = 1;
// onApply(text, context) -> true solo si aceptó el cambio; false si lo rechazó.
```

`context`:
```js
{
  contractVersion: 1,
  cvId,
  section,
  target: { section: 'experience', itemId: 'stable-id', field: 'description' },
  // Alternativas: experience.achievements o {section:'personal',field:'summary'}
  expectedText,
  action: 'apply' // o 'undo'
}
```

El padre debe comprobar **contra su estado actual** cvId, sección activa, allowlist de campos, identidad única y estable del elemento y coincidencia exacta `expectedText` antes de escribir. Actualizar únicamente ese campo, inmutablemente. Nunca usar índice, primera experiencia, concatenación, spread indiscriminado de contexto ni resultado de IA como ruta. Devolver `true` únicamente tras aceptar esa comparación y actualización atómicas; no devolver una Promise ni confirmar anticipadamente un updater de React que luego pueda rechazar la operación. Usar el store/reductor del padre con su mecanismo de lectura actual y aceptación síncrona.

Sin marcador v1 el panel no invoca `onApply`: muestra la integración pendiente. El panel añade comprobaciones propias, pero el padre es la última barrera frente a carreras. Cambios de cv/section abortan solicitudes e invalidan propuestas; IDs ausentes/duplicados impiden seleccionar experiencias. Los seis análisis requieren sesión y consentimiento. `onToast` solo se invoca tras aceptación del padre.

Historial exclusivamente en memoria, máximo diez pares original/propuesta y target. Deshacer usa el mismo callback con `expectedText` igual a la propuesta; si el usuario modificó ese campo no se sobrescribe. Cambiar CV/sección, retirar consentimiento, borrar o desmontar elimina el historial. Los cambios de otros campos invalidan propuestas pero no borran el historial compatible; no se restaura una instantánea completa del CV.

## Astryx y comprobación

API instalada contrastada con `node_modules/@astryxdesign/core/src/Button/Button.doc.mjs`: `label`, `variant`, `isDisabled`, `isLoading`, `onClick`. No usar los antiguos props `disabled`/`onPress` en Astryx Button.

Panel visual con estilos locales `src/features/ai/ai.css`, importados desde el componente y acotados a `.cv-ai`. APIs verificadas en las `.doc.mjs` instaladas: Card (`padding`, `variant`), Badge (`label`, `variant`, `icon`), Text (`as`, `type`), Heading (`level`) y Banner (`status`, `title`, `description`, `role`). Esta versión no exporta Callout: Banner es su componente oficial para avisos/callouts; no se inventa un import. Card se usa para resultados y comparación, no como contenedor indiscriminado.

«Regenerar resultado» es una acción explícita que vuelve a ejecutar la operación con consentimiento y sesión autorizada vigentes; nunca dispara peticiones automáticas ni aplica resultados. Puede consumir cuota. La UI informa que el saldo no está disponible (no hay endpoint real), diferencia 429 y no implementa reintentos automáticos.

Pruebas focalizadas: `node --test src/features/ai/*.test.js`.
Verifican bloqueo sin sesión, payload/CSRF/cookies, ausencia de bearer, seis esquemas, límites, abort, minimización, targets estables y aplicación/deshacer sin sobrescribir otros campos. El flujo real de login/CSRF requiere todavía el backend descrito.
