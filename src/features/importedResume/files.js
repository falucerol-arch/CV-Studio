import { unzipSync, strFromU8 } from 'fflate';

export const IMPORT_LIMIT = 30 * 1024 * 1024;
export const PAGE_LIMIT = 30;
const ole = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const xmlAttribute = (tag, name) => {
  const value=tag.match(new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`,'i'))?.[2]||'';
  return value.replace(/&#(x[\da-f]+|\d+);/gi,(_,code)=>String.fromCodePoint(parseInt(code[0].toLowerCase()==='x'?code.slice(1):code,code[0].toLowerCase()==='x'?16:10))).trim();
};

export function validateDocumentBytes(bytes, name) {
  const extension = String(name).split('.').pop().toLowerCase();
  if (!['pdf', 'docx', 'doc'].includes(extension)) throw new Error('Selecciona un archivo PDF, DOCX o DOC.');
  if (!bytes.length || bytes.length > IMPORT_LIMIT) throw new Error('El archivo debe contener datos y pesar como máximo 30 MB.');
  if (extension === 'pdf') {
    if (!strFromU8(bytes.slice(0, 1024)).includes('%PDF-')) throw new Error('El contenido no corresponde a un PDF válido.');
  } else if (extension === 'doc') {
    if (!ole.every((value, index) => bytes[index] === value)) throw new Error('El archivo DOC no es un documento Word binario válido. No basta con cambiar la extensión.');
  } else {
    let total = 0, count = 0;
    let entries;
    try {
      entries = unzipSync(bytes, { filter(entry) {
        total += entry.originalSize; count += 1;
        if (total > 100 * 1024 * 1024 || count > 2000 || entry.name.split('/').includes('..') || /vbaProject|activeX/i.test(entry.name)) throw new Error('unsafe');
        return /^(?:\[Content_Types\]\.xml|word\/document\.xml)$/.test(entry.name) || entry.name.endsWith('.rels');
      } });
    } catch { throw new Error('El DOCX está dañado, contiene macros/controles activos o supera los límites de descompresión.'); }
    if (!entries['[Content_Types].xml'] || !entries['word/document.xml']) throw new Error('El archivo no contiene un documento DOCX válido.');
    for (const [path, data] of Object.entries(entries)) {
      const xml = strFromU8(data);
      if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('No se admiten documentos con entidades XML externas.');
      if (path.endsWith('.rels')) {
        for (const relation of xml.matchAll(/<(?:[\w.-]+:)?Relationship\b[^>]*\/?>/gi)) {
          const mode=xmlAttribute(relation[0],'TargetMode'),type=xmlAttribute(relation[0],'Type');
          if (mode && mode.toLowerCase()!=='internal' && !/^https?:\/\/schemas\.(?:openxmlformats\.org\/officeDocument\/2006|microsoft\.com\/office\/2006)\/relationships\/hyperlink$/i.test(type)) throw new Error('El Word contiene recursos externos. Insértalos en el documento antes de importarlo.');
        }
      }
    }
  }
  return extension;
}

export async function readImportFile(file) {
  if (!file || file.size > IMPORT_LIMIT) throw new Error('Selecciona un documento de hasta 30 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  return { bytes, format: validateDocumentBytes(bytes, file.name) };
}
