import { getDocument, OPS, Util } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { addElement, classifySections, uid } from './model.js';
import { groupTextParagraphs } from './textGrouping.js';
import { PAGE_LIMIT } from './files.js';
import { loadProjectFonts } from './fonts.js';

const identity=[1,0,0,1,0,0];
const color = values => `#${Array.from(values).slice(0,3).map(value=>Math.round(value).toString(16).padStart(2,'0')).join('')}`;
const point = (matrix,x,y) => Util.applyTransform([x,y],matrix);
const cleanFontName = name => String(name||'').replace(/^[A-Z]{3,6}\+/i,'').trim();
const fontFamily = name => /courier|mono/i.test(cleanFontName(name))?'Courier New':/times|georgia|serif/i.test(cleanFontName(name))&&!/sans/i.test(cleanFontName(name))?'Times New Roman':'Arial';
const aborted = signal => { if(signal?.aborted)throw new DOMException('Importación cancelada.','AbortError'); };

function pathData(ops, coordinates, matrix) {
  let offset=0, commands=[], points=[], last=[0,0];
  const next=()=>point(matrix,coordinates[offset++],coordinates[offset++]);
  const put=(command,...values)=>{commands.push(`${command} ${values.flat().join(' ')}`);points.push(...values);};
  for(const op of ops){
    if(op===OPS.moveTo||op===OPS.lineTo){last=next();put(op===OPS.moveTo?'M':'L',last);}
    else if(op===OPS.curveTo){const a=next(),b=next(),c=next();put('C',a,b,c);last=c;}
    else if(op===OPS.curveTo2){const b=next(),c=next();put('C',last,b,c);last=c;}
    else if(op===OPS.curveTo3){const a=next(),c=next();put('C',a,c,c);last=c;}
    else if(op===OPS.closePath)commands.push('Z');
    else if(op===OPS.rectangle){
      const x=coordinates[offset++],y=coordinates[offset++],w=coordinates[offset++],h=coordinates[offset++];
      const corners=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([a,b])=>point(matrix,a,b));
      corners.forEach((p,i)=>put(i?'L':'M',p));commands.push('Z');last=corners[0];
    }
  }
  if(!points.length)return null;
  const x=Math.min(...points.map(p=>p[0])),y=Math.min(...points.map(p=>p[1]));
  return {d:commands.join(' '),x,y,width:Math.max(.5,Math.max(...points.map(p=>p[0]))-x),height:Math.max(.5,Math.max(...points.map(p=>p[1]))-y)};
}

function imageCanvas(image) {
  const canvas=document.createElement('canvas');
  canvas.width=image.width;canvas.height=image.height;
  const ctx=canvas.getContext('2d');
  if(image.bitmap)ctx.drawImage(image.bitmap,0,0);
  else if(image.data){
    const rgba=ctx.createImageData(image.width,image.height),data=image.data;
    if(data.length===rgba.data.length)rgba.data.set(data);
    else if(data.length===image.width*image.height*3)for(let pixel=0;pixel<image.width*image.height;pixel++){
      rgba.data[pixel*4]=data[pixel*3];rgba.data[pixel*4+1]=data[pixel*3+1];rgba.data[pixel*4+2]=data[pixel*3+2];rgba.data[pixel*4+3]=255;
    } else {
      const stride=Math.ceil(image.width/8);
      for(let y=0;y<image.height;y++)for(let x=0;x<image.width;x++){
        const value=(data[y*stride+(x>>3)]>>(7-(x%8)))&1?255:0,index=(y*image.width+x)*4;
        rgba.data.set([value,value,value,255],index);
      }
    }
    ctx.putImageData(rgba,0,0);
  } else return null;
  return canvas;
}

function extractGraphics(page, operators, viewport, project, pageId) {
  const stack=[],textRuns=[];
  let state={matrix:identity,fill:'#000000',stroke:'#000000',lineWidth:1,opacity:1,clips:[]},path=null,pendingClip=null,complex=false,paintOrder=-1;
  const finishPath=()=>{if(pendingClip)state.clips=[...state.clips,pendingClip];pendingClip=null;path=null;};
  const addImage=(image,matrix)=>{
    if(!image||image.width*image.height>24_000_000){complex=true;return;}
    const source=imageCanvas(image);if(!source)return;
    const corners=[[0,0],[0,1],[1,0],[1,1]].map(([x,y])=>point(matrix,x,y));
    let x=Math.max(0,Math.min(...corners.map(p=>p[0]))),y=Math.max(0,Math.min(...corners.map(p=>p[1])));
    let right=Math.min(viewport.width,Math.max(...corners.map(p=>p[0]))),bottom=Math.min(viewport.height,Math.max(...corners.map(p=>p[1])));
    for(const clip of state.clips){x=Math.max(x,clip.x);y=Math.max(y,clip.y);right=Math.min(right,clip.x+clip.width);bottom=Math.min(bottom,clip.y+clip.height);}
    const width=right-x,height=bottom-y;if(width<.1||height<.1)return;
    // Rasterize only this image's affine transform and masks, never page text.
    // Native pixels and displayed dimensions remain separate metadata.
    const scale=Math.min(2,Math.sqrt(12_000_000/(width*height))),canvas=document.createElement('canvas');
    canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);
    const ctx=canvas.getContext('2d');ctx.setTransform(scale,0,0,scale,-x*scale,-y*scale);
    for(const clip of state.clips)ctx.clip(new Path2D(clip.d),clip.evenOdd?'evenodd':'nonzero');
    ctx.transform(...matrix);ctx.transform(1,0,0,-1,0,1);ctx.drawImage(source,0,0,1,1);
    const assetId=uid();project.assets[assetId]={dataUrl:canvas.toDataURL('image/png'),width:canvas.width,height:canvas.height,nativeWidth:image.width,nativeHeight:image.height};
    const imageMask=state.clips.length?{paths:state.clips.map(({d,evenOdd})=>({d,evenOdd})),viewBox:[x,y,width,height]}:undefined;
    addElement(project,pageId,{type:'image',assetId,imageMask,decoration:width<30||height<30,sourceTransform:[...matrix]},
      {x,y,width,height,rotation:0,opacity:state.opacity,paintOrder});
    source.width=source.height=canvas.width=canvas.height=1;
  };
  for(let index=0;index<operators.fnArray.length;index++){
    const op=operators.fnArray[index],args=operators.argsArray[index]||[];
    if([OPS.showText,OPS.showSpacedText,OPS.nextLineShowText,OPS.nextLineSetSpacingShowText,OPS.stroke,OPS.closeStroke,OPS.fill,OPS.eoFill,OPS.fillStroke,OPS.eoFillStroke,OPS.closeFillStroke,OPS.closeEOFillStroke,OPS.paintImageXObject,OPS.paintInlineImageXObject,OPS.shadingFill,OPS.paintImageMaskXObject,OPS.paintImageXObjectRepeat,OPS.paintImageMaskXObjectRepeat,OPS.paintImageMaskXObjectGroup,OPS.paintInlineImageXObjectGroup].includes(op))paintOrder++;
    if(op===OPS.save||op===OPS.paintFormXObjectBegin) {
      stack.push({...state,matrix:[...state.matrix],clips:[...state.clips]});
      if(op===OPS.paintFormXObjectBegin) {
        const formMatrix=args[0],bbox=args[1];
        if(formMatrix)state.matrix=Util.transform(state.matrix,formMatrix);
        // Form XObjects have their own bbox clip. Keep it as metadata so
        // images extracted from a form do not escape its visible area.
        if(Array.isArray(bbox)&&bbox.length===4) {
          const clip=pathData([OPS.rectangle],[bbox[0],bbox[1],bbox[2]-bbox[0],bbox[3]-bbox[1]],Util.transform(viewport.transform,state.matrix));
          if(clip)state.clips=[...state.clips,clip];
        }
      }
    }
    else if(op===OPS.restore)state=stack.pop()||state;
    else if(op===OPS.transform)state.matrix=Util.transform(state.matrix,args);
    else if(op===OPS.setFillRGBColor)state.fill=color(args);
    else if(op===OPS.setStrokeRGBColor)state.stroke=color(args);
    else if(op===OPS.setLineWidth)state.lineWidth=args[0];
    else if(op===OPS.setGState)for(const [key,value] of args[0]){if(key==='ca')state.opacity=value;if(['SMask','BM'].includes(key))complex=true;}
    else if([OPS.showText,OPS.showSpacedText,OPS.nextLineShowText,OPS.nextLineSetSpacingShowText].includes(op)){
      const glyphs=args.find(Array.isArray)||[],text=glyphs.filter(glyph=>glyph&&typeof glyph==='object').map(glyph=>glyph.unicode||'').join('');
      if(text)textRuns.push({text:text.replace(/\s/g,''),color:state.fill,paintOrder});
    }
    else if(op===OPS.paintFormXObjectEnd)state=stack.pop()||state;
    else if(op===OPS.constructPath)path=pathData(args[0],args[1],Util.transform(viewport.transform,state.matrix));
    else if(op===OPS.clip||op===OPS.eoClip)pendingClip=path&&{...path,evenOdd:op===OPS.eoClip};
    else if([OPS.stroke,OPS.closeStroke,OPS.fill,OPS.eoFill,OPS.fillStroke,OPS.eoFillStroke,OPS.closeFillStroke,OPS.closeEOFillStroke].includes(op)){
      if(path){
        const fill=[OPS.fill,OPS.eoFill,OPS.fillStroke,OPS.eoFillStroke,OPS.closeFillStroke,OPS.closeEOFillStroke].includes(op)?state.fill:null;
        const stroke=[OPS.stroke,OPS.closeStroke,OPS.fillStroke,OPS.eoFillStroke,OPS.closeFillStroke,OPS.closeEOFillStroke].includes(op)?state.stroke:null;
         addElement(project,pageId,{type:'shape',path:path.d,viewBox:[path.x,path.y,path.width,path.height],fill,stroke,decoration:path.width<30||path.height<30},{x:path.x,y:path.y,width:path.width,height:path.height,strokeWidth:Math.max(.2,state.lineWidth*Math.hypot(state.matrix[0],state.matrix[1])),opacity:state.opacity,paintOrder});
        if(state.clips.length)complex=true;
      }
      finishPath();
    }
    else if(op===OPS.endPath)finishPath();
    else if(op===OPS.paintImageXObject){
      try {const store=args[0].startsWith('g_')?page.commonObjs:page.objs;addImage(store.get(args[0]),Util.transform(viewport.transform,state.matrix));}catch{complex=true;}
    } else if(op===OPS.paintInlineImageXObject)addImage(args[0],Util.transform(viewport.transform,state.matrix));
    else if([OPS.shadingFill,OPS.paintImageMaskXObject,OPS.paintImageXObjectRepeat,OPS.paintImageMaskXObjectRepeat,OPS.paintImageMaskXObjectGroup,OPS.paintInlineImageXObjectGroup].includes(op))complex=true;
  }
  if(complex)project.warnings.push('Algunos degradados, máscaras o gráficos complejos no se han podido separar exactamente. Compara con el original.');
  return textRuns;
}

function textColors(runs) {
  const all=runs.map(run=>run.text).join(''), metadata=runs.flatMap(run=>Array(run.text.length).fill(run));
  let cursor=0;
  return text=>{
    const compact=text.replace(/\s/g,''),index=all.indexOf(compact,cursor);
    if(index<0)return {color:'#202326',paintOrder:Number.MAX_SAFE_INTEGER};
    cursor=index+compact.length;return metadata[index]||{color:'#202326',paintOrder:Number.MAX_SAFE_INTEGER};
  };
}

export function mergeRuns(items) {
  const result=[];
  for(const item of items){
    const previous=result.at(-1),gap=previous?item.box.x-(previous.box.x+previous.box.width):Infinity;
    const superscript=previous&&item.box.fontSize<previous.box.fontSize*.8&&Math.abs(item.box.y-previous.box.y)<=previous.box.fontSize*.7&&gap>=-1&&gap<previous.box.fontSize;
    if(previous&&previous.paintOrder===item.paintOrder&&(Math.abs(previous.box.y-item.box.y)<1.5||superscript)&&(superscript||Math.abs(previous.box.fontSize-item.box.fontSize)<.2)&&previous.box.fontFamily===item.box.fontFamily&&previous.box.bold===item.box.bold&&previous.box.italic===item.box.italic&&previous.box.color===item.box.color&&Math.abs(item.box.rotation)<1&&gap>=-1&&gap<item.box.fontSize*.8){
      previous.text+=(superscript?'':(gap>item.box.fontSize*.2&&!/\s$/.test(previous.text)?' ':''))+item.text;
      previous.box.width=item.box.x+item.box.width-previous.box.x;
    } else result.push(item);
  }
  return result;
}

export async function extractPdfLayout(bytes, project, { onProgress=()=>{}, signal, recognize, forceOcr=false }={}) {
  const task=getDocument({data:bytes.slice(),isEvalSupported:false,useSystemFonts:true,fontExtraProperties:true});
  const abort=()=>{task.destroy().catch(()=>{})};
  signal?.addEventListener('abort',abort,{once:true});
  let document;
  try {
    document=await task.promise;
    if(document.numPages>PAGE_LIMIT)throw new Error(`El documento tiene ${document.numPages} páginas. El límite es ${PAGE_LIMIT}.`);
    project.referencePdf=bytes.slice().buffer;
    for(let number=1;number<=document.numPages;number++){
      aborted(signal);onProgress({message:`Analizando página ${number} de ${document.numPages}`,progress:(number-1)/document.numPages});
      const page=await document.getPage(number),viewport=page.getViewport({scale:1}),content=await page.getTextContent();
      if(viewport.width<50||viewport.height<50||viewport.width>2000||viewport.height>3000)throw new Error('El tamaño de página no es adecuado para un currículum.');
      const descriptor={id:uid(),width:viewport.width,height:viewport.height,elementIds:[],sourcePage:number};
      project.layout.pages.push(descriptor);
      const canvas=globalThis.document.createElement('canvas'),scale=Math.min(2,Math.sqrt(12_000_000/(viewport.width*viewport.height)));
      const renderViewport=page.getViewport({scale});
      canvas.width=Math.ceil(renderViewport.width);canvas.height=Math.ceil(renderViewport.height);
      const render=page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport:renderViewport});
      const cancel=()=>render.cancel();signal?.addEventListener('abort',cancel,{once:true});
      try{await render.promise;}finally{signal?.removeEventListener('abort',cancel);}
      const texts=content.items.filter(item=>item.str?.trim());
      if(forceOcr||!texts.length){
        if(!recognize)throw new Error('Este documento necesita OCR para extraer contenido editable.');
        descriptor.ocr=true;
        await recognize(canvas,project,descriptor,{scale,signal,onProgress});
      } else {
        const operators=await page.getOperatorList(),runs=extractGraphics(page,operators,viewport,project,descriptor.id),getColor=textColors(runs);
        const localFonts=new Map();
        project.fonts||={};
        for(const item of texts) {
          if(localFonts.has(item.fontName))continue;
          let font;try{font=page.commonObjs.get(item.fontName)}catch{}
          const data=font?.data;
          if(!data?.byteLength||data.byteLength>10_000_000||Object.values(project.fonts).reduce((sum,f)=>sum+f.data.byteLength,0)+data.byteLength>30_000_000)continue;
          const id=uid(),family=`CVImported_${id.replaceAll('-','_')}`;
          project.fonts[id]={data:new Uint8Array(data).slice().buffer,family,originalFont:font.name};
          localFonts.set(item.fontName,{fontAssetId:id,fontFamily:family});
        }
        await loadProjectFonts(project);
        const extracted=texts.map(item=>{
          const matrix=Util.transform(viewport.transform,item.transform),fontSize=Math.hypot(matrix[2],matrix[3]),angle=Math.atan2(matrix[1],matrix[0]);
          let font;try{font=page.commonObjs.get(item.fontName)}catch{}
           const originalFont=cleanFontName(font?.name||content.styles[item.fontName]?.fontFamily||'Arial');
          const ascent=content.styles[item.fontName]?.ascent||.8;
          const metadata=getColor(item.str);
          return {text:item.str,paintOrder:metadata.paintOrder,box:{x:matrix[4]+Math.sin(angle)*fontSize*ascent,y:matrix[5]-Math.cos(angle)*fontSize*ascent,
            width:Math.max(1,item.width),height:fontSize*1.25,fontSize,fontFamily:fontFamily(originalFont),
            originalFont,...localFonts.get(item.fontName),bold:/bold|black|heavy|semibold/i.test(originalFont),italic:/italic|oblique/i.test(originalFont),
            rotation:angle*180/Math.PI,color:metadata.color,paintOrder:metadata.paintOrder,lineHeight:1.25}};
        });
        for(const item of groupTextParagraphs(mergeRuns(extracted))) {
          addElement(project,descriptor.id,{type:'text',text:item.text,originalText:item.text,
            originalLines:item.originalLines,provenance:'pdf'},item.box);
        }
        descriptor.elementIds.sort((a,b)=>(project.layout.elements[a].paintOrder??0)-(project.layout.elements[b].paintOrder??0));
        // A mixed page may contain a scan plus a small digital header.
        if(descriptor.elementIds.some(id=>project.content[id].type==='image'&&project.layout.elements[id].width*project.layout.elements[id].height>viewport.width*viewport.height*.6))project.warnings.push(`Página ${number}: hay una imagen grande que puede contener texto. Puedes reimportar activando OCR en todas las páginas.`);
      }
      canvas.width=canvas.height=1;
    }
    project.warnings.push('Se conservan las fuentes incrustadas recuperables para la vista editable. Si faltan glifos o una fuente no es compatible, se usa una familia sustitutiva; revisa los saltos de línea. Word puede sustituir fuentes no instaladas.');
    project.warnings=[...new Set(project.warnings)];
    classifySections(project);
    if(!Object.values(project.content).some(item=>item.type==='text'))project.warnings.push('No se reconoció texto. El proyecto permite añadirlo manualmente y conserva los elementos gráficos recuperados.');
    return project;
  } finally {
    signal?.removeEventListener('abort',abort);
    if(document)await document.destroy();else await task.destroy();
  }
}
