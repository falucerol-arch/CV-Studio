import { headingType } from './model.js';

const sameStyle = (a,b) => ['fontFamily','fontAssetId','originalFont','fontSize','bold','italic','color','opacity'].every(key=>a[key]===b[key]);
const startsListItem = text => /^(?:[•●▪◦‣–—-]\s|\d+[.)]\s)/u.test(text.trim());
const needsSpace = (previous, current, gap) => {
  if (/\s$/.test(previous) || /^\s/.test(current)) return '';
  // PDF text runs commonly omit the space glyph. A generous threshold also
  // handles titles with wider letter spacing.
  return gap > Math.max(previous.length ? previous.length * 0.01 : 0, current.box.fontSize * .2) ? ' ' : '';
};

/**
 * Conservative paragraph grouping in paint order. Keep original line geometry
 * so grouping does not reflow the document until the user edits the text.
 * Never sort across columns or across intervening painted graphics.
 */
export function groupTextParagraphs(items) {
  const result=[];
  for(const item of items) {
    const previous=result.at(-1);
    const last=previous?.originalLines?.at(-1);
    const baselineBox=last?{...last.box,x:last.box.x+previous.box.x,y:last.box.y+previous.box.y}:previous?.box;
    const size=item.box.fontSize;
    const gap=baselineBox?item.box.y-baselineBox.y:Infinity;
    const sequentialPaint=previous?.paintEnd===undefined||item.paintOrder===undefined||item.paintOrder===previous.paintEnd+1;
    const horizontalGap=item.box.x-(baselineBox?.x+(baselineBox?.width||0));
    const superscript=previous && size < previous.box.fontSize*.8 &&
      Math.abs(item.box.x-(previous.box.x+previous.box.width)) <= previous.box.fontSize &&
      Math.abs(item.box.y-previous.box.y) <= previous.box.fontSize*.7;
    const eligible=previous && Number.isFinite(size) && size>0 &&
      sameStyle(previous.box,item.box) &&
      !previous.box.rotation && !item.box.rotation &&
      !previous.box.clipPaths?.length && !item.box.clipPaths?.length &&
      !headingType(item.text) && !headingType(previous.text) &&
      !startsListItem(item.text) &&
      (Math.abs(item.box.x-previous.box.x)<=size*.3 || superscript) &&
      gap>=size*.85 && gap<=size*1.65 &&
      sequentialPaint && (previous.originalLines?.length||1)<30;
    if(!eligible) {
      result.push({...item,box:{...item.box},paintEnd:item.paintOrder});
      continue;
    }
    if(!previous.originalLines)previous.originalLines=[{text:previous.text,box:{...previous.box,x:0,y:0}}];
    previous.originalLines.push({text:item.text,box:{...item.box,x:item.box.x-previous.box.x,y:item.box.y-previous.box.y}});
    previous.text+=`${superscript ? '' : `\n`}${item.text}`;
    previous.box.width=Math.max(previous.box.width,item.box.x+item.box.width-previous.box.x);
    previous.box.height=Math.max(previous.box.height,item.box.y+item.box.height-previous.box.y);
    previous.box.lineHeight=gap/size;
    previous.paintEnd=item.paintOrder;
  }
  return result;
}
