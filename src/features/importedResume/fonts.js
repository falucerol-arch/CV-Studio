export function fontFamilyForBox(box={}) {
  return String(box.originalFont||box.fontFamily||'Arial').trim()||'Arial';
}
export function fontEmbeddingForBox(box={}, embeddedFonts={}) {
  return embeddedFonts[box.fontAssetId]||embeddedFonts[fontFamilyForBox(box)]||null;
}

const loaded=new Map();
export async function loadProjectFonts(project) {
  if(typeof FontFace==='undefined'||!globalThis.document?.fonts)return;
  for(const [id,asset] of Object.entries(project.fonts||{})) {
    if(!asset.data||asset.data.byteLength>10_000_000||!/^CVImported_[a-zA-Z0-9_]+$/.test(asset.family))continue;
    if(!loaded.has(id)) {
      const pending=(async()=>{
        const face=new FontFace(asset.family,asset.data);
        await face.load();document.fonts.add(face);
        // Cap resident imported font objects across opened projects.
        if(loaded.size>128){
          const oldest=loaded.keys().next().value,previous=loaded.get(oldest);loaded.delete(oldest);
          previous?.then(oldFace=>document.fonts.delete(oldFace)).catch(()=>{});
        }
        return face;
      })();
      loaded.set(id,pending);
    }
    try{await loaded.get(id);}catch{loaded.delete(id);}
  }
}
