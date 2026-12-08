import React from 'react';
import { X } from 'lucide-react';
import { useDialogFocus } from '../hooks/useDialogFocus.js';

export default function PreviewDialog({ children, onClose }) {
  const dialog = useDialogFocus(true, onClose);
  return <div className="mobile-preview-overlay">
    <section ref={dialog} className="mobile-preview-dialog" role="dialog" aria-modal="true" aria-labelledby="mobile-preview-title">
      <header><div><h2 id="mobile-preview-title">Vista previa del currículum</h2><p>Desliza para recorrer el documento. Usa «Ver PDF» para comprobar los saltos de página.</p></div><button className="icon-btn" aria-label="Cerrar vista previa" onClick={onClose}><X size={20}/></button></header>
      <div className="mobile-preview-sheet">{children}</div>
    </section>
  </div>;
}
