# Fidelidad de importación PDF y Word

## Alcance

La apariencia del documento es independiente del tema de CV-Studio. Importar
no debe cambiar la plantilla, el contenido ni el orden visual de los elementos.
El original se conserva para comparación y recuperación. El texto digital debe
seguir siendo editable: no se acepta sustituir la página completa por una imagen.

## Problemas identificados en el extractor anterior

- Las operaciones `clip` y `eoClip` se ignoraban: se dibujaba la imagen completa
  aunque el PDF mostrara únicamente una fotografía circular o una región recortada.
- Los gráficos se añadían antes de todos los textos, perdiendo el orden de pintura.
- Las transformaciones de Form XObjects y sus cajas de recorte no se interpretaban.
- La elección de fuente se limitaba a Arial, Times New Roman y Courier New.
- La agrupación solo consideraba fragmentos consecutivos de una misma línea.

## Criterios de verificación

1. Comparar original, página editable y PDF exportado con la misma escala.
2. Verificar fotografías circulares y rectangulares recortadas, transformaciones,
   columnas, fuentes y posiciones, no solo el texto extraído.
3. Confirmar que el texto permanece seleccionable y editable tras la exportación.
4. Repetir la comparación después de reemplazar/recortar una fotografía y editar
   texto; revisar que no reaparezca la imagen original fuera del recorte.
5. No corregir automáticamente elementos fuera de página. Una corrección debe
   ser explícita, reversible y reflejarse en la exportación.
6. Verificar DOC/DOCX convertidos por LibreOffice mediante el mismo motor PDF.

Una prueba sintética aprobada no garantiza fidelidad para todos los PDF. Fuentes
incompletas, texto convertido en curvas, transparencias, máscaras complejas y
maquetaciones no convencionales requieren avisos y comprobación individual.
Las limitaciones no deben ocultarse ni confundirse con una reconstrucción exacta.
