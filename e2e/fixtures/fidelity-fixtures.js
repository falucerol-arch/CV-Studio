import { PDFDocument, StandardFonts, rgb, degrees, pushGraphicsState, popGraphicsState, clip, drawEllipsePath } from 'pdf-lib';
import { Document, ImageRun, Packer, Paragraph, TextRun } from 'docx';
import { deflateSync } from 'node:zlib';

// A deterministic, non-secret image. It is deliberately rectangular so the PDF
// fixture proves that the importer preserves the circular clipping operation.
function photoPng() {
  // 32x40 RGB PNG, generated here to keep binary fixtures out of the repository.
  const crc32 = data => {
    let c = 0xffffffff;
    for (const b of data) { c ^= b; for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length); out.writeUInt32BE(data.length, 0);
    Buffer.from(type).copy(out, 4); data.copy(out, 8); out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type), data])), 8 + data.length); return out;
  };
  const rows = [];
  for (let y = 0; y < 40; y++) {
    const row = Buffer.alloc(1 + 32 * 3); row[0] = 0;
    for (let x = 0; x < 32; x++) { const i = 1 + x * 3; row[i] = 35 + x * 3; row[i + 1] = 80 + y * 3; row[i + 2] = 125 + ((x + y) % 6) * 8; }
    rows.push(row);
  }
  const raw = deflateSync(Buffer.concat(rows));
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', Buffer.from([0,0,0,32,0,0,0,40,8,2,0,0,0])), chunk('IDAT', raw), chunk('IEND', Buffer.alloc(0))]);
}

export async function createFidelityPdf() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const photo = await pdf.embedPng(photoPng());
  page.drawRectangle({ x: 22, y: 22, width: 170, height: 798, color: rgb(.93, .95, .98) });
  page.pushOperators(...drawEllipsePath({ x: 107, y: 735, xScale: 46, yScale: 46 }), clip());
  // Keep the image rectangular in the content stream; the visible result is clipped.
  page.drawImage(photo, { x: 61, y: 689, width: 92, height: 115, rotate: degrees(-7) });
  page.pushOperators(popGraphicsState());
  page.drawText('NORA FIDELITY', { x: 38, y: 650, size: 20, font: bold, color: rgb(.08, .16, .25) });
  page.drawText('Diseñadora de producto', { x: 38, y: 622, size: 10, font: regular });
  page.drawText('HABILIDADES', { x: 38, y: 555, size: 12, font: bold });
  page.drawText('Investigación · Figma · Accesibilidad', { x: 38, y: 532, size: 8, font: regular });
  page.drawText('EXPERIENCIA', { x: 230, y: 750, size: 16, font: bold, rotate: degrees(1) });
  page.drawText('Estudio Norte — Lead Designer', { x: 230, y: 716, size: 11, font: bold });
  page.drawText('Sistemas de diseño y productos inclusivos.', { x: 230, y: 694, size: 9, font: regular });
  page.drawText('FORMACIÓN', { x: 230, y: 620, size: 14, font: bold });
  page.drawText('Universidad Metropolitana · 2018', { x: 230, y: 594, size: 10, font: regular });
  page.drawText('Texto fuera del borde', { x: 574, y: 410, size: 9, font: regular });
  return pdf.save();
}

export async function createFidelityDocx() {
  return Packer.toBuffer(new Document({
    sections: [{ children: [
      new Paragraph({ children: [new TextRun({ text: 'NORA WORD FIDELITY', bold: true, size: 36 })] }),
      new Paragraph('Diseñadora de producto · Perfil profesional'),
      new Paragraph('EXPERIENCIA — Estudio Norte — Lead Designer'),
      new Paragraph('Sistemas de diseño y productos inclusivos.'),
      new Paragraph('FORMACIÓN — Universidad Metropolitana · 2018'),
      new Paragraph({ children: [new ImageRun({ data: photoPng(), transformation: { width: 96, height: 120 }, type: 'png' })] }),
    ] }],
  }));
}
