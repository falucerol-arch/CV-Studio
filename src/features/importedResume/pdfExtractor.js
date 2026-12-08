import { getDocument, OPS, Util } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { addElement, classifySections, uid } from './model.js';
import { PAGE_LIMIT } from './files.js';

const identity=[1,0,0,1,0,0];
const color = values => `#${Array.from(values).slice(0,3).map(value=>Math.round(value).toString(16).padStart(2,'0')).join('')}`;
const point = (matrix,x,y) => Util.applyTransform([x,y],matrix);
const fontFamily = name => /courier|mono/i.test(name)?'Courier New':/times|georgia|serif/i.test(name)&&!/sans/i.test(name)?'Times New Roman':'Arial';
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

function imageDataUrl(image) {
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
  return canvas.toDataURL('image/png');
}

function extractGraphics(page, operators, viewport, project, pageId) {
  const stack=[],textRuns=[];
  let state={matrix:identity,fill:'#000000',stroke:'#000000',lineWidth:1,opacity:1},path=null,complex=false;
  const addImage=(image,matrix)=>{
    if(!image||image.width*image.height>24_000_000){complex=true;return;}
    const dataUrl=imageDataUrl(image);if(!dataUrl)return;
    const corners=[[0,1],[1,1],[0,0]].map(([x,y])=>point(matrix,x,y));
    const [a,b,c]=corners,width=Math.hypot(b[0]-a[0],b[1]-a[1]),height=Math.hypot(c[0]-a[0],c[1]-a[1]);
    if(width<1||height<1)return;
    const assetId=uid();project.assets[assetId]={dataUrl,width:image.width,height:image.height};
    addElement(project,pageId,{type:'image',assetId,decoration:width<30||height<30},{x:a[0],y:a[1],width,height,rotation:Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI,opacity:state.opacity});
  };
  for(let index=0;index<operators.fnArray.length;index++){
    const op=operators.fnArray[index],args=operators.argsArray[index]||[];
    if(op===OPS.save)stack.push({...state,matrix:[...state.matrix]});
    else if(op===OPS.restore)state=stack.pop()||state;
    else if(op===OPS.transform)state.matrix=Util.transform(state.matrix,args);
    else if(op===OPS.setFillRGBColor)state.fill=color(args);
    else if(op===OPS.setStrokeRGBColor)state.stroke=color(args);
    else if(op===OPS.setLineWidth)state.lineWidth=args[0];
    else if(op===OPS.setGState)for(const [key,value] of args[0]){if(key==='ca')state.opacity=value;if(['SMask','BM'].includes(key))complex=true;}
    else if([OPS.showText,OPS.showSpacedText,OPS.nextLineShowText,OPS.nextLineSetSpacingShowText].includes(op)){
      const glyphs=args.find(Array.isArray)||[],text=glyphs.filter(glyph=>glyph&&typeof glyph==='object').map(glyph=>glyph.unicode||'').join('');
      if(text)textRuns.push({text:text.replace(/\s/g,''),color:state.fill});
    }
    else if(op===OPS.constructPath)path=pathData(args[0],args[1],Util.transform(viewport.transform,state.matrix));
    else if([OPS.stroke,OPS.closeStroke,OPS.fill,OPS.eoFill,OPS.fillStroke,OPS.eoFillStroke,OPS.closeFillStroke,OPS.closeEOFillStroke].includes(op)){
      if(path){
        const fill=[OPS.fill,OPS.eoFill,OPS.fillStroke,OPS.eoFillStroke,OPS.closeFillStroke,OPS.closeEOFillStroke].includes(op)?state.fill:null;
        const stroke=[OPS.stroke,OPS.closeStroke,OPS.fillStroke,OPS.eoFillStroke,OPS.closeFillStroke,OPS.closeEOFillStroke].includes(op)?state.stroke:null;
        addElement(project,pageId,{type:'shape',path:path.d,viewBox:[path.x,path.y,path.width,path.height],fill,stroke},{x:path.x,y:path.y,width:path.width,height:path.height,strokeWidth:Math.max(.2,state.lineWidth*Math.hypot(state.matrix[0],state.matrix[1])),opacity:state.opacity});
      }
      path=null;
    }
    else if(op===OPS.endPath)path=null;
    else if(op===OPS.paintImageXObject){
      try {const store=args[0].startsWith('g_')?page.commonObjs:page.objs;addImage(store.get(args[0]),Util.transform(viewport.transform,state.matrix));}catch{complex=true;}
    } else if(op===OPS.paintInlineImageXObject)addImage(args[0],Util.transform(viewport.transform,state.matrix));
    else if([OPS.shadingFill,OPS.paintImageMaskXObject,OPS.paintImageXObjectRepeat,OPS.paintImageMaskXObjectRepeat,OPS.paintImageMaskXObjectGroup,OPS.paintInlineImageXObjectGroup].includes(op))complex=true;
  }
  if(complex)project.warnings.push('Algunos degradados, máscaras o gráficos complejos no se han podido separar exactamente. Compara con el original.');
  return textRuns;
}

function textColors(runs) {
  const all=runs.map(run=>run.text).join(''), colors=runs.flatMap(run=>Array(run.text.length).fill(run.color));
  let cursor=0;
  return text=>{
    const compact=text.replace(/\s/g,''),index=all.indexOf(compact,cursor);
    if(index<0)return '#202326';
    cursor=index+compact.length;return colors[index]||'#202326';
  };
}

function mergeRuns(items) {
  const result=[];
  for(const item of items){
    const previous=result.at(-1),gap=previous?item.box.x-(previous.box.x+previous.box.width):Infinity;
    if(previous&&Math.abs(previous.box.y-item.box.y)<1.5&&Math.abs(previous.box.fontSize-item.box.fontSize)<.2&&previous.box.fontFamily===item.box.fontFamily&&previous.box.bold===item.box.bold&&previous.box.italic===item.box.italic&&previous.box.color===item.box.color&&Math.abs(item.box.rotation)<1&&gap>=-1&&gap<item.box.fontSize*.65){
      previous.text+=(gap>item.box.fontSize*.15&&!/\s$/.test(previous.text)?' ':'')+item.text;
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
        const extracted=texts.map(item=>{
          const matrix=Util.transform(viewport.transform,item.transform),fontSize=Math.hypot(matrix[2],matrix[3]),angle=Math.atan2(matrix[1],matrix[0]);
          let font;try{font=page.commonObjs.get(item.fontName)}catch{}
          const originalFont=font?.name||content.styles[item.fontName]?.fontFamily||'Arial';
          const ascent=content.styles[item.fontName]?.ascent||.8;
          return {text:item.str,box:{x:matrix[4]+Math.sin(angle)*fontSize*ascent,y:matrix[5]-Math.cos(angle)*fontSize*ascent,
            width:Math.max(1,item.width),height:fontSize*1.25,fontSize,fontFamily:fontFamily(originalFont),
            originalFont,bold:/bold|black|heavy|semibold/i.test(originalFont),italic:/italic|oblique/i.test(originalFont),
            rotation:angle*180/Math.PI,color:getColor(item.str),lineHeight:1.25}};
        });
        for(const item of mergeRuns(extracted))addElement(project,descriptor.id,{type:'text',text:item.text,originalText:item.text,provenance:'pdf'},item.box);
        // A mixed page may contain a scan plus a small digital header.
        if(descriptor.elementIds.some(id=>project.content[id].type==='image'&&project.layout.elements[id].width*project.layout.elements[id].height>viewport.width*viewport.height*.6))project.warnings.push(`Página ${number}: hay una imagen grande que puede contener texto. Puedes reimportar activando OCR en todas las páginas.`);
      }
      canvas.width=canvas.height=1;
    }
    project.warnings.push('Las fuentes se aproximan con familias compatibles. Los tamaños, colores y posiciones se conservan cuando están disponibles; revisa cambios de línea y símbolos.');
    project.warnings=[...new Set(project.warnings)];
    classifySections(project);
    if(!Object.values(project.content).some(item=>item.type==='text'))project.warnings.push('No se reconoció texto. El proyecto permite añadirlo manualmente y conserva los elementos gráficos recuperados.');
    return project;
  } finally {
    signal?.removeEventListener('abort',abort);
    if(document)await document.destroy();else await task.destroy();
  }
}
