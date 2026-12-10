import test from 'node:test';
import assert from 'node:assert/strict';
import { groupTextParagraphs } from './textGrouping.js';

const line=(text,x,y,extra={})=>({text,box:{x,y,width:160,height:14,fontSize:11,fontFamily:'Arial',rotation:0,color:'#123456',...extra}});
test('paragraphs preserve original line geometry and exact text without reflow',()=>{
  const input=[line('Primera línea  con espacios',30,40),line('Segunda línea',30,54)];
  const snapshot=structuredClone(input),result=groupTextParagraphs(input);
  assert.equal(result.length,1);
  assert.equal(result[0].text,'Primera línea  con espacios\nSegunda línea');
  assert.equal(result[0].originalLines[1].box.y,14);
  assert.equal(result[0].originalLines[0].box.width,160);
  assert.equal(result[0].box.height,28);
  assert.deepEqual(input,snapshot);
});
test('headings, columns, distinct fonts, rotated text and list items stay independent',()=>{
  for(const second of [
    line('Experiencia laboral',30,54),
    line('Otra columna',310,54),
    line('Otra fuente',30,54,{fontFamily:'Times New Roman'}),
    line('Rotado',30,54,{rotation:90}),
    line('• Otro logro',30,54),
    line('Párrafo lejano',30,84),
  ]) assert.equal(groupTextParagraphs([line('Texto anterior',30,40),second]).length,2);
  assert.equal(groupTextParagraphs([line('Experiencia laboral',30,40),line('Descripción',30,54)]).length,2);
});
test('an intervening paint operation prevents grouping across layers',()=>{
  assert.equal(groupTextParagraphs([{...line('Texto',30,40),paintOrder:1},{...line('Otro',30,54),paintOrder:3}]).length,2);
  assert.equal(groupTextParagraphs([{...line('Texto',30,40),paintOrder:1},{...line('Otro',30,54),paintOrder:2}]).length,1);
});
