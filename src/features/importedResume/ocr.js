import { createWorker } from 'tesseract.js';
import { addElement, uid } from './model.js';

function crop(canvas, box) {
  const copy=document.createElement('canvas');copy.width=box.width;copy.height=box.height;
  copy.getContext('2d').drawImage(canvas,box.x,box.y,box.width,box.height,0,0,box.width,box.height);
  return copy.toDataURL('image/png');
}
function backgroundColor(context, x, y, width, height) {
  const samples=[];
  for(const [a,b] of [[x-3,y-3],[x+width+3,y-3],[x-3,y+height+3],[x+width+3,y+height+3]]){
    const p=context.getImageData(Math.max(0,Math.min(context.canvas.width-1,a)),Math.max(0,Math.min(context.canvas.height-1,b)),1,1).data;
    samples.push([p[0],p[1],p[2]]);
  }
  const channels=[0,1,2].map(channel=>samples.map(p=>p[channel]).sort((a,b)=>a-b)[2]);
  return `rgb(${channels.join(',')})`;
}
// Detect bounded, dense non-text regions as image candidates, not invented photos.
function imageRegions(canvas, textBoxes) {
  const ratio=4,small=document.createElement('canvas');
  small.width=Math.ceil(canvas.width/ratio);small.height=Math.ceil(canvas.height/ratio);
  const ctx=small.getContext('2d',{willReadFrequently:true});ctx.drawImage(canvas,0,0,small.width,small.height);
  const pixels=ctx.getImageData(0,0,small.width,small.height).data,mask=new Uint8Array(small.width*small.height);
  for(let i=0;i<mask.length;i++)mask[i]=(pixels[i*4]+pixels[i*4+1]+pixels[i*4+2]<690)?1:0;
  for(const b of textBoxes)for(let y=Math.max(0,Math.floor(b.y/ratio)-2);y<Math.min(small.height,Math.ceil((b.y+b.height)/ratio)+2);y++)for(let x=Math.max(0,Math.floor(b.x/ratio)-2);x<Math.min(small.width,Math.ceil((b.x+b.width)/ratio)+2);x++)mask[y*small.width+x]=0;
  const regions=[];
  for(let start=0;start<mask.length;start++){
    if(!mask[start])continue;
    const queue=[start];mask[start]=0;let minX=small.width,minY=small.height,maxX=0,maxY=0;
    for(let i=0;i<queue.length;i++){
      const value=queue[i],x=value%small.width,y=Math.floor(value/small.width);
      minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      for(const [nx,ny] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]])if(nx>=0&&ny>=0&&nx<small.width&&ny<small.height&&mask[ny*small.width+nx]){mask[ny*small.width+nx]=0;queue.push(ny*small.width+nx);}
    }
    const width=(maxX-minX+1)*ratio,height=(maxY-minY+1)*ratio;
    if(width>50&&height>50&&width*height<canvas.width*canvas.height*.35&&width/height>.35&&width/height<3&&queue.length/((width/ratio)*(height/ratio))>.35)regions.push({x:minX*ratio,y:minY*ratio,width:Math.min(width,canvas.width-minX*ratio),height:Math.min(height,canvas.height-minY*ratio)});
  }
  return regions.slice(0,20);
}

export async function createOcrRecognizer({ signal, onProgress=()=>{}, language='spa+eng' }={}) {
  const base=new URL(`${import.meta.env.BASE_URL}ocr/`,location.origin).href;
  let worker;
  const abort=()=>{worker?.terminate().catch(()=>{})};
  signal?.addEventListener('abort',abort,{once:true});
  try{
    worker=await createWorker(language,1,{
      workerPath:`${base}worker.min.js`,corePath:`${base}core`,langPath:`${base}lang`,workerBlobURL:false,
      errorHandler:()=>{}, // Errors reject the awaited job and are shown by the import dialog.
      logger:status=>onProgress({message:`OCR: ${status.status}`,progress:status.progress||0}),
    });
    if(signal?.aborted){await worker.terminate();throw new DOMException('Cancelado','AbortError');}
    await worker.setParameters({tessedit_pageseg_mode:'3',preserve_interword_spaces:'1'});
  }catch(error){signal?.removeEventListener('abort',abort);if(worker)await worker.terminate();throw error;}
  return {
    async recognize(canvas,project,page,{scale}) {
      const {data}=await worker.recognize(canvas,{}, {blocks:true,text:true});
      const lines=(data.blocks||[]).flatMap(block=>(block.paragraphs||[]).flatMap(paragraph=>paragraph.lines||[]));
      const boxes=lines.filter(line=>line.text?.trim()).map(line=>({line,x:line.bbox.x0,y:line.bbox.y0,width:line.bbox.x1-line.bbox.x0,height:line.bbox.y1-line.bbox.y0}));
      const regions=imageRegions(canvas,boxes),background=document.createElement('canvas');
      background.width=canvas.width;background.height=canvas.height;
      const context=background.getContext('2d',{willReadFrequently:true});context.drawImage(canvas,0,0);
      // Remove recognized raster text; exports contain the new text, never an unchanged page scan beneath it.
      for(const box of [...boxes,...regions]){
        context.fillStyle=backgroundColor(context,box.x,box.y,box.width,box.height);
        context.fillRect(Math.max(0,box.x-2),Math.max(0,box.y-2),box.width+4,box.height+4);
      }
      const backgroundId=uid();project.assets[backgroundId]={dataUrl:background.toDataURL('image/png'),width:canvas.width,height:canvas.height};
      addElement(project,page.id,{type:'image',assetId:backgroundId,decoration:true,ocrResidual:true},{x:0,y:0,width:page.width,height:page.height});
      for(const box of regions){
        const assetId=uid();project.assets[assetId]={dataUrl:crop(canvas,box),width:box.width,height:box.height};
        addElement(project,page.id,{type:'image',assetId,provenance:'ocr-region'},{x:box.x/scale,y:box.y/scale,width:box.width/scale,height:box.height/scale});
      }
      for(const {line,x,y,width,height} of boxes){
        // Tesseract appends paragraph separators even to individual line records.
        const text=line.text.trimEnd();
        const fontSize=Math.max(6,height/(scale*.8));
        addElement(project,page.id,{type:'text',text,originalText:text,provenance:'ocr',confidence:line.confidence},{x:x/scale,y:y/scale,width:Math.max(width/scale,20),height:Math.max(height/scale,fontSize*1.3),fontFamily:'Arial',fontSize,bold:Boolean(line.words?.[0]?.is_bold),color:'#202326',lineHeight:1.25});
      }
      project.warnings.push(`Página ${page.sourcePage}: texto reconstruido con OCR (${Math.round(data.confidence||0)} % de confianza). Revisa nombres, fechas y caracteres. El fondo conserva trazos no reconocidos; no es una redacción segura.`);
      if(regions.length)project.warnings.push('Se separaron regiones gráficas del escaneo como posibles fotografías/imágenes. Confirma su clasificación.');
    },
    async terminate(){signal?.removeEventListener('abort',abort);await worker.terminate();},
  };
}
