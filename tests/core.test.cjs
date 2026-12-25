'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const {audit,parse}=require('../core.js');
const root=path.resolve(__dirname,'..');
const fixture=name=>JSON.parse(readFileSync(path.join(root,'examples',name+'.json'),'utf8'));
const bundle=(before,after,extra={})=>({format:'openai',before,after,...extra});
const call=(id='c')=>({role:'assistant',tool_calls:[{type:'function',id,function:{name:'read',arguments:'{}'}}]});
const result=(id='c',content='done')=>({role:'tool',tool_call_id:id,content});
const u=content=>({role:'user',content});
const codes=r=>r.after.issues.map(i=>i.code);
test('broken demo finds 2 lost pins, orphan result and changed protected pair',()=>{
 const r=audit(fixture('broken'));assert.equal(r.pass,false);assert.equal(r.pins.filter(p=>p.status==='lost').length,2);
 assert.ok(codes(r).includes('orphan_result'));assert.equal(r.protectedCalls[0].status,'changed');
});
test('passing example removes unprotected complete pair',()=>{
 const r=audit(fixture('safe'));assert.equal(r.pass,true);assert.equal(r.pairs.find(p=>p.id==='call_read').status,'removed_or_broken');
 assert.equal(r.diff.removed,2);
});
test('exact text in wrong role is not retained',()=>{
 const r=audit(bundle([{role:'system',content:'RULE'}],[u('RULE')],{pins:[{role:'system',text:'RULE'}]}));
 assert.equal(r.pins[0].status,'lost');assert.equal(r.pass,false);
});
test('false baseline pin fails closed',()=>{
 const r=audit(bundle([u('hello')],[u('RULE')],{pins:[{role:'user',text:'RULE'}]}));
 assert.equal(r.pins[0].status,'not_in_baseline');assert.equal(r.pass,false);
});
test('pin cannot match text inside a tool result block',()=>{
 const b={system:'RULE',messages:[{role:'assistant',content:[{type:'tool_use',id:'c',name:'read',input:{}}]},{role:'user',content:[{type:'tool_result',tool_use_id:'c',content:'RULE'}]}]};
 const r=audit({format:'anthropic',before:b,after:{messages:b.messages},pins:[{role:'system',text:'RULE'}]});
 assert.equal(r.pins[0].status,'lost');assert.equal(r.before.issues.length,0);
});
test('parallel tools returned in reverse order remain valid',()=>{
 const c=call('a');c.tool_calls.push(call('b').tool_calls[0]);
 const b=[c,result('b'),result('a')];assert.equal(audit(bundle(b,b)).pass,true);
});
test('IDs missing, reused or unmatched are reported',()=>{
 const b=[call(),result()];
 const r=audit(bundle(b,[call(),call(),result(),result(),result('missing')]));
 for(const code of ['duplicate_call_id','duplicate_result','orphan_result','interrupted_tool_batch']) assert.ok(codes(r).includes(code));
});
test('detect missing result and early result',()=>{
 const b=[call(),result()];
 assert.ok(codes(audit(bundle(b,[call()]))).includes('missing_result'));
 assert.ok(codes(audit(bundle(b,[result(),call()]))).includes('result_before_call'));
});
test('invalid arguments, incomplete baseline block pass',()=>{
 const c=call();c.tool_calls[0].function.arguments='not-json';
 const r=audit(bundle([c,result()],[call(),result()]));assert.equal(r.pass,false);
 assert.ok(r.before.issues.some(x=>x.code==='invalid_arguments_json'));
});
test('exact occurrence-aware duplicates and re-order',()=>{
 const r=audit(bundle([u('a'),u('a'),u('b')],[u('b'),u('a')]));
 assert.equal(r.diff.retained,2);assert.equal(r.diff.removed,1);assert.equal(r.diff.orderChanged,true);
});
test('object key reordering is canonical, payload changes are not',()=>{
 const a=call();a.tool_calls[0].function.arguments='{"x":1}';
 const b=structuredClone(a); b.tool_calls[0]={function:b.tool_calls[0].function,id:'c',type:'function'};
 const r=audit(bundle([a,result()],[b,result('c','different')],{protectCalls:['c']}));
 assert.equal(r.diff.retained,1);assert.equal(r.protectedCalls[0].status,'changed');
});
test('Anthropic correct and late result ordering',()=>{
 const c={role:'assistant',content:[{type:'tool_use',id:'c',name:'read',input:{}}]};
 const out={role:'user',content:[{type:'tool_result',tool_use_id:'c',content:'done'},{type:'text',text:'next'}]};
 const b=[c,out];const ok=audit({format:'anthropic',before:b,after:b});assert.equal(ok.pass,true);
 const wrong=structuredClone(out);wrong.content.reverse();
 assert.ok(codes(audit({format:'anthropic',before:b,after:[c,wrong]})).includes('result_after_other_content'));
});
test('mixed formats and unsupported input rejected',()=>{
 assert.throws(()=>audit(bundle([u('x')],[{role:'user',content:[{type:'tool_result',tool_use_id:'x'}]}])));
 assert.throws(()=>parse('invalid'));
 assert.throws(()=>audit({before:[],after:[] ,pins:[{role:'user',text:''}]}));
 assert.throws(()=>parse(' '.repeat(4_000_001)));
});
test('findings exclude raw text / arguments / output',()=>{
 const secret='private-demo-string';
 const a=call();a.tool_calls[0].function.arguments=JSON.stringify({secret});
 const r=audit(bundle([a,result('c',secret)],[a,result('c',secret)],{pins:[{role:'user',text:secret}]}));
 assert.equal(JSON.stringify(r).includes(secret),false);
});
test('CLI exit codes and JSON on both examples',()=>{
 for(const [file,code] of [['safe.json',0],['broken.json',1],['absent.json',2]]){
  const r=spawnSync(process.execPath,[path.join(root,'bin/turnknot.cjs'),path.join(root,'examples',file)],{encoding:'utf8'});
  assert.equal(r.status,code,r.stderr);
  if(code!==2)assert.equal(JSON.parse(r.stdout).pass,code===0);
 }
});
