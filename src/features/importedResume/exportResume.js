import { zipSync, strToU8 } from 'fflate';
import { layoutWarnings } from './model.js';

const xml=value=>String(value??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
const decode=dataUrl=>Uint8Array.from(atob(dataUrl.split(',')[1]),char=>char.charCodeAt(0));
const cleanName=name=>name.replace(/\.(pdf|docx?|)$/i,'').replace(/[\\/:*?"<>|]/g,'-')||'curriculum';

export function wrapText(text, width, measure) {
  const lines=[];
  for(const paragraph of text.split('\n')){
    let line='';
    for(const token of paragraph.split(/(\s+)/)){
      if(line&&measure(line+token)>width){lines.push(line.trimEnd());line='';}
      if(measure(token)>width&&!/^\s+$/.test(token)){
        for(const char of token){if(line&&measure(line+char)>width){lines.push(line);line='';}line+=char;}
      }else line+=line?token:token.trimStart();
    }
    lines.push(line);
  }
  return lines;
}

let fallbackPromise;
async function browserFonts() {
  if(!fallbackPromise)fallbackPromise=Promise.all([
    import('@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff?url'),
    import('@fontsource/noto-sans/files/noto-sans-cyrillic-400-normal.woff?url'),
    import('@fontsource/noto-sans/files/noto-sans-greek-400-normal.woff?url'),
  ].map(async promise=>new Uint8Array(await(await fetch((await promise).default)).arrayBuffer())));
  return fallbackPromise;
}

export async function exportImportedPdf(project, { fallbackFonts }={}) {
  const warnings=layoutWarnings(project);
  if(warnings.length)throw new Error(warnings[0]);
  const {PDFDocument,StandardFonts,rgb,degrees,pushGraphicsState,popGraphicsState,concatTransformationMatrix}=await import('pdf-lib');
  const pdf=await PDFDocument.create(),fonts=new Map();
  const fontkit=(await import('@pdf-lib/fontkit')).default;pdf.registerFontkit(fontkit);
  const baseFont=async box=>{
    const family=/times|georgia/i.test(box.fontFamily)?'Times':/courier|mono/i.test(box.fontFamily)?'Courier':'Helvetica';
    const key=family==='Times'?(box.bold?(box.italic?'TimesRomanBoldItalic':'TimesRomanBold'):(box.italic?'TimesRomanItalic':'TimesRoman')):`${family}${box.bold?'Bold':''}${box.italic?'Oblique':''}`;
    const names={TimesRomanBold:StandardFonts.TimesRomanBold,TimesRomanBoldItalic:StandardFonts.TimesRomanBoldItalic};
    const value=names[key]||StandardFonts[key]||StandardFonts.Helvetica;
    if(!fonts.has(value))fonts.set(value,await pdf.embedFont(value));
    return fonts.get(value);
  };
  let fallbacks;
  const textFont=async(box,text)=>{
    const font=await baseFont(box);
    try{font.encodeText(text);return font;}catch{}
    if(!fallbacks)fallbacks=await Promise.all((fallbackFonts||await browserFonts()).map(bytes=>pdf.embedFont(bytes,{subset:true})));
    const compatible=fallbacks.find(font=>[...text].every(char=>font.getCharacterSet().includes(char.codePointAt(0))));
    if(!compatible)throw new Error('Una fuente no contiene todos los caracteres del texto. Conserva la copia Word y revisa símbolos o idiomas antes de generar PDF.');
    return compatible;
  };
  const ink=hex=>{const value=(hex||'#202326').replace('#','');return rgb(parseInt(value.slice(0,2),16)/255,parseInt(value.slice(2,4),16)/255,parseInt(value.slice(4,6),16)/255)};
  const images=new Map();
  for(const descriptor of project.layout.pages){
    const page=pdf.addPage([descriptor.width,descriptor.height]);
    for(const id of descriptor.elementIds){
      const item=project.content[id],box=project.layout.elements[id];if(!item||!box)continue;
      if(item.type==='text'&&item.text){
        const font=await textFont(box,item.text.replace(/\n/g,'')),size=box.fontSize||11,lineHeight=size*(box.lineHeight||1.25);
        const unchanged=item.text===item.originalText&&!item.text.includes('\n')&&['pdf','ocr'].includes(item.provenance);
        const lines=unchanged?[item.text]:wrapText(item.text,box.width,text=>font.widthOfTextAtSize(text,size));
        if(!unchanged&&lines.length*lineHeight>box.height+3)throw new Error(`El texto “${item.text.slice(0,35)}…” necesita más altura. Selecciónalo y usa «Ajustar altura».`);
        const angle=-(box.rotation||0)*Math.PI/180;
        page.pushOperators(pushGraphicsState(),concatTransformationMatrix(Math.cos(angle),Math.sin(angle),-Math.sin(angle),Math.cos(angle),box.x,descriptor.height-box.y));
        if(unchanged){
          const natural=font.widthOfTextAtSize(item.text,size),stretch=natural?box.width/natural:1;
          page.pushOperators(concatTransformationMatrix(stretch,0,0,1,0,0));
        }
        for(let index=0;index<lines.length;index++)page.drawText(lines[index],{x:0,y:-size*.8-index*lineHeight,size,font,color:ink(box.color)});
        page.pushOperators(popGraphicsState());
      }else if(item.type==='image'){
        const asset=project.assets[item.assetId];if(!asset)continue;
        if(!images.has(item.assetId))images.set(item.assetId,await(asset.dataUrl.startsWith('data:image/jpeg')?pdf.embedJpg(decode(asset.dataUrl)):pdf.embedPng(decode(asset.dataUrl))));
        const angle=-(box.rotation||0)*Math.PI/180;
        page.pushOperators(pushGraphicsState(),concatTransformationMatrix(Math.cos(angle),Math.sin(angle),-Math.sin(angle),Math.cos(angle),box.x,descriptor.height-box.y));
        page.drawImage(images.get(item.assetId),{x:0,y:-box.height,width:box.width,height:box.height,opacity:box.opacity??1});
        page.pushOperators(popGraphicsState());
      }else if(item.type==='shape'){
        const [vx,vy,vw,vh]=item.viewBox,sx=box.width/vw,sy=box.height/vh;
        // drawSvgPath flips SVG's Y axis; translate the original viewBox to the edited box.
        page.pushOperators(pushGraphicsState(),concatTransformationMatrix(sx,0,0,sy,box.x-vx*sx,descriptor.height-box.y+vy*sy));
        page.drawSvgPath(item.path,{x:0,y:0,scale:1,color:(box.fill||item.fill)?ink(box.fill||item.fill):undefined,borderColor:item.stroke?ink(item.stroke):undefined,borderWidth:item.stroke?(box.strokeWidth||1):0,opacity:box.opacity??1});
        page.pushOperators(popGraphicsState());
      }
    }
  }
  pdf.setTitle(cleanName(project.name));pdf.setCreator('CV Studio');
  return pdf.save();
}

function vmlPath(path, viewBox) {
  const [x,y,width,height]=viewBox,scale=1000;
  const tokens=path.match(/[MLCZ]|-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi)||[];
  let axis=0;
  return tokens.map(token=>{
    if(/[MLCZ]/i.test(token)){axis=0;return {M:'m',L:'l',C:'c',Z:'x'}[token.toUpperCase()];}
    const value=Number(token),horizontal=axis++%2===0;
    return Math.round((value-(horizontal?x:y))/(horizontal?width:height)*scale);
  }).join(' ')+' e';
}
function paragraph(text,box) {
  const runs=text.split('\n').map(line=>`<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${Math.round((box.fontSize||11)*(box.lineHeight||1.25)*20)}" w:lineRule="exact"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="${xml(box.fontFamily||'Arial')}" w:hAnsi="${xml(box.fontFamily||'Arial')}"/><w:sz w:val="${Math.round((box.fontSize||11)*2)}"/>${box.bold?'<w:b/>':''}${box.italic?'<w:i/>':''}<w:color w:val="${xml((box.color||'#202326').slice(1))}"/></w:rPr><w:t xml:space="preserve">${xml(line)}</w:t></w:r></w:p>`);
  return runs.join('');
}
export function exportImportedDocx(project) {
  const files={},relations=[],sections=[];
  let sequence=1;
  const pageProperties=page=>`<w:pgSz w:w="${Math.round(page.width*20)}" w:h="${Math.round(page.height*20)}"/><w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/>`;
  for(const [index,page] of project.layout.pages.entries()){
    let shapes='';
    for(const [z,id] of page.elementIds.entries()){
      const item=project.content[id],box=project.layout.elements[id];
      const style=`position:absolute;left:${box.x}pt;top:${box.y}pt;width:${box.width}pt;height:${box.height}pt;rotation:${box.rotation||0};z-index:${z+1};mso-position-horizontal-relative:page;mso-position-vertical-relative:page`;
      const shapeId=`shape${sequence++}`;
      if(item.type==='text'){
        shapes+=`<w:r><w:pict><v:rect id="${shapeId}" style="${style}" filled="f" stroked="f"><v:textbox inset="0,0,0,0" style="mso-fit-shape-to-text:t"><w:txbxContent>${paragraph(item.text,box)}</w:txbxContent></v:textbox><w10:wrap type="none"/></v:rect></w:pict></w:r>`;
      }else if(item.type==='image'){
        const asset=project.assets[item.assetId];if(!asset)continue;
        const extension=asset.dataUrl.startsWith('data:image/jpeg')?'jpg':'png',name=`image${sequence}.${extension}`,rid=`rId${sequence}`;
        files[`word/media/${name}`]=decode(asset.dataUrl);
        relations.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${name}"/>`);
        shapes+=`<w:r><w:pict><v:rect id="${shapeId}" style="${style}" stroked="f"><v:imagedata r:id="${rid}"/><w10:wrap type="none"/></v:rect></w:pict></w:r>`;
      }else if(item.type==='shape'){
        shapes+=`<w:r><w:pict><v:shape id="${shapeId}" style="${style}" coordsize="1000,1000" path="${vmlPath(item.path,item.viewBox)}" filled="${(box.fill||item.fill)?'t':'f'}" fillcolor="${xml(box.fill||item.fill||'#ffffff')}" stroked="${item.stroke?'t':'f'}" strokecolor="${xml(item.stroke||'#000000')}" strokeweight="${box.strokeWidth||1}pt"><w10:wrap type="none"/></v:shape></w:pict></w:r>`;
      }
    }
    sections.push(`<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="1" w:lineRule="exact"/></w:pPr>${shapes}</w:p>`);
    if(index<project.layout.pages.length-1)sections.push(`<w:p><w:pPr><w:sectPr><w:type w:val="nextPage"/>${pageProperties(page)}</w:sectPr></w:pPr></w:p>`);
    else sections.push(`<w:sectPr>${pageProperties(page)}</w:sectPr>`);
  }
  files['[Content_Types].xml']=strToU8(`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  files['_rels/.rels']=strToU8(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  files['word/_rels/document.xml.rels']=strToU8(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relations.join('')}</Relationships>`);
  files['word/document.xml']=strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w10="urn:schemas-microsoft-com:office:word" xmlns:o="urn:schemas-microsoft-com:office:office"><w:body>${sections.join('')}</w:body></w:document>`);
  return zipSync(files,{level:6});
}

export async function downloadImportedResume(project, format) {
  const bytes=format==='pdf'?await exportImportedPdf(project):exportImportedDocx(project);
  const blob=new Blob([bytes],{type:format==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
  const url=URL.createObjectURL(blob),anchor=document.createElement('a');
  anchor.href=url;anchor.download=`${cleanName(project.name)}-editado.${format}`;anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
