import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAiChange } from './applyChange.js';

test('AI applies and undoes only the compared field, preserving other changes', () => {
  const cvs = [{ id:'cv', personal:{summary:'Original'}, experience:[{id:'first',description:'Keep'},{id:'second',description:'Before',achievements:'Keep too'}] }];
  const context = {contractVersion:1,cvId:'cv',section:'experience',target:{section:'experience',itemId:'second',field:'description'},expectedText:'Before',action:'apply'};
  const next = applyAiChange(cvs,'cv','experience','After',context);
  assert.equal(next[0].experience[0].description,'Keep');
  assert.equal(next[0].experience[1].description,'After');
  assert.equal(cvs[0].experience[1].description,'Before');
  next[0].personal.summary = 'Manual edit';
  const undone = applyAiChange(next,'cv','experience','Before',{...context,expectedText:'After',action:'undo'});
  assert.equal(undone[0].personal.summary,'Manual edit');
  assert.equal(undone[0].experience[1].description,'Before');
  assert.equal(applyAiChange(next,'cv','experience','Unsafe',context),null);
  assert.equal(applyAiChange(next,'other','experience','Unsafe',context),null);
  assert.equal(applyAiChange(next,'cv','personal','Unsafe',context),null);
  assert.equal(applyAiChange(next,'cv','experience','Unsafe',{...context,target:{...context.target,field:'id'}}),null);
});
