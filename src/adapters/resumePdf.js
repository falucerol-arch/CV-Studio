import React from 'react';
import * as renderer from '@react-pdf/renderer';
import * as layouts from '../templates/PdfTemplateLayouts.jsx';

// Imported only when the user previews, compares or downloads a PDF.
export async function createResumePdf(cv, ResumeDocument) {
  return renderer.pdf(React.createElement(ResumeDocument, { cv, components: { ...renderer, ...layouts } })).toBlob();
}
