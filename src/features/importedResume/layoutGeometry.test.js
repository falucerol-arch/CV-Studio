import test from 'node:test';
import assert from 'node:assert/strict';
import { fitElementToPage, transformedBounds } from './layoutGeometry.js';
test('explicit fit handles rotated oversized elements without stretching aspect ratio',()=>{
  const box={x:-20,y:40,width:700,height:300,rotation:37};
  const fixed=fitElementToPage(box,{width:595,height:842}),bounds=transformedBounds(fixed);
  assert.ok(bounds.left>=-1e-8&&bounds.top>=-1e-8&&bounds.right<=595+1e-8&&bounds.bottom<=842+1e-8);
  assert.ok(Math.abs(fixed.width/fixed.height-box.width/box.height)<1e-8);
  assert.equal(box.x,-20);
});
