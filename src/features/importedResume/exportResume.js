import { zipSync, strToU8 } from 'fflate';
import { layoutWarnings, imageGeometry } from './model.js';
import { fontFamilyForBox } from './fonts.js';

const xml=value=>String(value??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
const decode=dataUrl=>Uint8Array.from(atob(dataUrl.split(',')[1]),char=>char.charCodeAt(0));
function maskOperators(mask, box, ops) {
  if(!mask?.paths?.length||!mask.viewBox)return [];
  const [px,py,pw,ph]=mask.viewBox, tokens=/[MLCZ]|-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi;
  const out=[];
  for(const path of mask.paths) {
    const values=String(path.d||'').match(tokens)||[]; let i=0;
    const point=()=>{const x=(Number(values[i++])-px)/pw*box.width;const y=-(Number(values[i++])-py)/ph*box.height;return [x,y];};
    while(i<values.length) {
      const command=values[i++].toUpperCase();
      if(command==='Z')out.push(ops.closePath());
      else if(command==='M')out.push(ops.moveTo(...point()));
      else if(command==='L')out.push(ops.lineTo(...point()));
      else if(command==='C')out.push(ops.curveTo(...point(),...point(),...point()));
      else throw new Error('El recorte contiene una operación no compatible.');
    }
    out.push(path.evenOdd?ops.clipEvenOdd():ops.clip(),ops.endPath());
  }
  return out;
}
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
  const {PDFDocument,StandardFonts,rgb,pushGraphicsState,popGraphicsState,concatTransformationMatrix,moveTo,lineTo,curveTo,clip,clipEvenOdd,closePath,endPath}=await import('pdf-lib');
  const pdf=await PDFDocument.create(),fonts=new Map();
  const fontkit=(await import('@pdf-lib/fontkit')).default;pdf.registerFontkit(fontkit);
  const embeddedFonts=new Map(), exportWarnings=[];
  const importedFont=async box=>{
    const source=box.fontAssetId&&project.fonts?.[box.fontAssetId];
    if(!source?.data)return null;
    if(!embeddedFonts.has(box.fontAssetId)){
      try {
        const bytes=source.data instanceof Uint8Array?source.data:new Uint8Array(source.data);
        embeddedFonts.set(box.fontAssetId,await pdf.embedFont(bytes,{subset:true}));
      } catch(error) {
        exportWarnings.push(`No se pudo incrustar la fuente "${source.originalFont||source.family||box.fontFamily}". Se usó una fuente compatible.`);
        embeddedFonts.set(box.fontAssetId,null);
      }
    }
    return embeddedFonts.get(box.fontAssetId)||null;
  };
  const baseFont=async box=>{
    const imported=await importedFont(box);if(imported)return imported;
     const declared=fontFamilyForBox(box);
     const family=/times|georgia/i.test(declared)?'Times':/courier|mono/i.test(declared)?'Courier':'Helvetica';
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
        const unchanged=item.text===item.originalText&&(!item.text.includes('\n')||item.originalLines?.length)&&['pdf','ocr'].includes(item.provenance);
        const lines=unchanged?[item.text]:wrapText(item.text,box.width,text=>font.widthOfTextAtSize(text,size));
        if(!unchanged&&lines.length*lineHeight>box.height+3)throw new Error(`El texto “${item.text.slice(0,35)}…” necesita más altura. Selecciónalo y usa «Ajustar altura».`);
         const angle=-(box.rotation||0)*Math.PI/180;
         page.pushOperators(pushGraphicsState(),concatTransformationMatrix(Math.cos(angle),Math.sin(angle),-Math.sin(angle),Math.cos(angle),box.x,descriptor.height-box.y));
         if(unchanged&&!item.originalLines?.length){
          const natural=font.widthOfTextAtSize(item.text,size),stretch=natural?box.width/natural:1;
          page.pushOperators(concatTransformationMatrix(stretch,0,0,1,0,0));
        }
        if(unchanged&&item.originalLines?.length) {
          for(const line of item.originalLines) {
            const lineFont=await textFont({...box,...line.box},line.text);
            const lineSize=line.box.fontSize||size,natural=lineFont.widthOfTextAtSize(line.text,lineSize),stretch=natural?line.box.width/natural:1;
            page.pushOperators(pushGraphicsState(),concatTransformationMatrix(stretch,0,0,1,line.box.x,-line.box.y));
            page.drawText(line.text,{x:0,y:-lineSize*.8,size:lineSize,font:lineFont,color:ink(line.box.color||box.color)});
            page.pushOperators(popGraphicsState());
          }
        } else for(let index=0;index<lines.length;index++)page.drawText(lines[index],{x:0,y:-size*.8-index*lineHeight,size,font,color:ink(box.color)});
        page.pushOperators(popGraphicsState());
      }else if(item.type==='image'){
        const asset=project.assets[item.assetId];if(!asset)continue;
        if(!images.has(item.assetId))images.set(item.assetId,await(asset.dataUrl.startsWith('data:image/jpeg')?pdf.embedJpg(decode(asset.dataUrl)):pdf.embedPng(decode(asset.dataUrl))));
        const angle=-(box.rotation||0)*Math.PI/180;
        page.pushOperators(pushGraphicsState(),concatTransformationMatrix(Math.cos(angle),Math.sin(angle),-Math.sin(angle),Math.cos(angle),box.x,descriptor.height-box.y));
        if(item.clipShape==='circle'){
          const rx=box.width/2,ry=box.height/2,cx=rx,cy=-ry,k=.5522847498;
          page.pushOperators(moveTo(cx+rx,cy),curveTo(cx+rx,cy+k*ry,cx+k*rx,cy+ry,cx,cy+ry),curveTo(cx-k*rx,cy+ry,cx-rx,cy+k*ry,cx-rx,cy),curveTo(cx-rx,cy-k*ry,cx-k*rx,cy-ry,cx,cy-ry),curveTo(cx+k*rx,cy-ry,cx+rx,cy-k*ry,cx+rx,cy),clip(),endPath());
        }
        if(item.imageMask?.paths?.length)page.pushOperators(...maskOperators(item.imageMask,box,{moveTo,lineTo,curveTo,closePath,clip,clipEvenOdd,endPath}));
         const geometry=imageGeometry(box,asset);
         // The editor uses object-fit: cover/object-position. Clip the frame
         // first, then draw the oversized image at the same offset.
         page.pushOperators(moveTo(0,0),lineTo(box.width,0),lineTo(box.width,-box.height),lineTo(0,-box.height),lineTo(0,0),clip(),endPath());
         page.drawImage(images.get(item.assetId),{x:geometry.x,y:-geometry.y-geometry.height,width:geometry.width,height:geometry.height,opacity:box.opacity??1});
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
  if(exportWarnings.length)project.exportWarnings=[...new Set([...(project.exportWarnings||[]),...exportWarnings])];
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
  const runs=text.split('\n').map(line=>`<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${Math.round((box.fontSize||11)*(box.lineHeight||1.25)*20)}" w:lineRule="exact"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="${xml(fontFamilyForBox(box))}" w:hAnsi="${xml(fontFamilyForBox(box))}"/><w:sz w:val="${Math.round((box.fontSize||11)*2)}"/>${box.bold?'<w:b/>':''}${box.italic?'<w:i/>':''}<w:color w:val="${xml((box.color||'#202326').slice(1))}"/></w:rPr><w:t xml:space="preserve">${xml(line)}</w:t></w:r></w:p>`);
  return runs.join('');
}
export function exportImportedDocx(project) {
  const content={...project.content},elements={...project.layout.elements};
  const pages=project.layout.pages.map(page=>({...page,elementIds:page.elementIds.flatMap(id=>{
    const item=content[id],box=elements[id];
    if(item.type!=='text'||item.text!==item.originalText||!item.originalLines?.length)return [id];
    return item.originalLines.map((line,index)=>{
      const key=`${id}-line-${index}`;
      content[key]={...item,text:line.text,originalLines:undefined};
      elements[key]={...box,...line.box,x:box.x+line.box.x,y:box.y+line.box.y};
      return key;
    });
  })}));
  project={...project,content,layout:{...project.layout,elements,pages}};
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
        if(item.imageMask||item.clipShape)throw new Error('Esta imagen requiere preparar sus recortes. Usa la descarga Word del editor.');
        const asset=project.assets[item.assetId];if(!asset)continue;
        const extension=asset.dataUrl.startsWith('data:image/jpeg')?'jpg':'png',name=`image${sequence}.${extension}`,rid=`rId${sequence}`;
        files[`word/media/${name}`]=decode(asset.dataUrl);
        relations.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${name}"/>`);
         const geometry=imageGeometry(box,asset);
         const cropLeft=Math.max(0,Math.round(-geometry.x/geometry.width*100000));
         const cropTop=Math.max(0,Math.round(-geometry.y/geometry.height*100000));
         const cropRight=Math.max(0,Math.round((geometry.x+geometry.width-box.width)/geometry.width*100000));
         const cropBottom=Math.max(0,Math.round((geometry.y+geometry.height-box.height)/geometry.height*100000));
         shapes+=`<w:r><w:pict><v:rect id="${shapeId}" style="${style}" stroked="f"><v:imagedata r:id="${rid}" cropleft="${cropLeft}" croptop="${cropTop}" cropright="${cropRight}" cropbottom="${cropBottom}"/><w10:wrap type="none"/></v:rect></w:pict></w:r>`;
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
  const bytes=format==='pdf'?await exportImportedPdf(project):exportImportedDocx(await prepareWordImages(project));
  const blob=new Blob([bytes],{type:format==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
  const url=URL.createObjectURL(blob),anchor=document.createElement('a');
  anchor.href=url;anchor.download=`${cleanName(project.name)}-editado.${format}`;anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

/** Bake only image frames for Word; text and vectors remain editable. */
export async function prepareWordImages(project) {
  const next={...project,content:{...project.content},assets:{...project.assets},layout:{...project.layout,elements:{...project.layout.elements}}};
  for(const [id,item] of Object.entries(project.content)){
    if(item.type!=='image'||(!item.imageMask&&!item.clipShape))continue;
    const box=project.layout.elements[id],asset=project.assets[item.assetId];
    if(!asset)continue;
    const image=new Image();image.src=asset.dataUrl;await image.decode();
    const scale=Math.min(2,Math.sqrt(12_000_000/(box.width*box.height))),canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.ceil(box.width*scale));canvas.height=Math.max(1,Math.ceil(box.height*scale));
    const context=canvas.getContext('2d');context.scale(scale,scale);
    if(item.clipShape==='circle'){context.beginPath();context.ellipse(box.width/2,box.height/2,box.width/2,box.height/2,0,0,Math.PI*2);context.clip();}
    if(item.imageMask){
      const [x,y,w,h]=item.imageMask.viewBox;
      const transform=new DOMMatrix([box.width/w,0,0,box.height/h,-x*box.width/w,-y*box.height/h]);
      for(const path of item.imageMask.paths){const local=new Path2D();local.addPath(new Path2D(path.d),transform);context.clip(local,path.evenOdd?'evenodd':'nonzero');}
    }
    const g=imageGeometry(box,asset);context.drawImage(image,g.x,g.y,g.width,g.height);
    const assetId=`word-${id}`;
    next.assets[assetId]={dataUrl:canvas.toDataURL('image/png'),width:canvas.width,height:canvas.height};
    next.content[id]={...item,assetId,imageMask:undefined,clipShape:undefined};
    next.layout.elements[id]={...box,crop:undefined};
    canvas.width=canvas.height=1;
  }
  return next;
}
