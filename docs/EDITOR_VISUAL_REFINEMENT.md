# Refinamiento natural del editor

- Tokens compartidos en `src/theme-green.css`: marfil `#FFFDF9`, arena
  `#E7E2D8`, fondo `#F5F3EE`, texto `#2F342F` y secundario `#5E655E`.
- Salvia `#6F8F72` para detalles; variante más oscura `#496B4E` para
  texto y botones que necesitan contraste. El oscuro usa gris cálido y
  salvia suave, no fondos verdes saturados.
- Formularios con tamaños, interlineado y separación más cómodos. Lienzo
  neutro y sombras discretas, sin cambiar las tipografías, colores, contenido
  o exportación de las plantillas del usuario.
- Puentes explícitos para Astryx/StyleX y tokens Tailwind separados de
  variables heredadas `--border` y `--muted` que usan otro formato.
- Preferencia de tema conservada en `cvstudio-dark`, aplicada antes de montar
  React y sincronizada entre pestañas. Sin preferencia se usa la del sistema.

## Verificación

- Build correcto; permanecen advertencias de tamaño de bundles/PDF.
- 55 pruebas Node y 16 Playwright aprobadas, incluidos tema persistente,
  contenido preservado, móvil, PDF, Word y OCR.
- `git diff --check` correcto.
- Capturas y auditoría local: `/tmp/opencode/cv-theme/`.
- Axe: sin infracciones automáticas de contraste en las superficies revisadas
  (inicio, editor y sus secciones, asistente, biblioteca, documentos e importación),
  en claro y oscuro. Excluido el contenido de documentos/plantillas; los
  resultados indeterminados en miniaturas de inicio/biblioteca requieren revisión
  manual. Esto no constituye certificación WCAG completa.

No se modificaron backend, credenciales ni configuraciones de seguridad en
este refinamiento. Los cambios preexistentes en esos archivos son independientes.
