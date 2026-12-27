import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {merge,same,selfCheck,changes} from '../extension/core.mjs';
const root=await fs.mkdtemp(path.join(os.tmpdir(),'capsule-test-'));
process.env.CAPSULE_DIR=root;
delete process.env.CAPSULE_TOKEN;
delete process.env.CAPSULE_REPO;
const {snapshot,command,cardData,guard,init,reading}=await import('../server/index.mjs');
test('PNG 解码、截断和凭证拦截',()=>{
 const body=Buffer.from('chara\0'+Buffer.from('{"data":{"name":"测试"}}').toString('base64'));
 const chunk=Buffer.alloc(body.length+12);chunk.writeUInt32BE(body.length);chunk.write('tEXt',4);body.copy(chunk,8);
 const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk]);
 assert.equal(cardData(png).data.name,'测试');
 assert.throws(()=>cardData(png.subarray(0,-2)));
 assert.throws(()=>guard('{"apiKey":"fake"}'));
 assert.doesNotMatch(JSON.stringify(selfCheck({dualApi:{apiKey:'fake',model:'abc',fallbacks:[{apiKey:'fake'}]},logs:['fake']})),/fake/);
});
test('删除、独立修改、冲突与数组顺序',()=>{
 assert.ok(same({a:1,b:2},{b:2,a:1}));assert.ok(!same([1,2],[2,1]));
 const a={x:1,y:1,z:2},b={x:2,y:1},c={x:1,y:2,z:2};
 assert.deepEqual(merge(a,b,c,assert.fail),{x:2,y:2});
 assert.equal(changes(b,c).length,3);
 assert.deepEqual(merge({a:1},{a:2},{a:3},(_,x,y,z)=>z),{a:3});
});
test('真实 Git 快照、重复跳过、历史回读与身份隔离',async()=>{
 const git=(...a)=>command(root,...a);
 await git('init','-b','main');
 const item={name:'测试',key:'world/test',data:{entries:{0:{uid:1,content:'旧内容'}}}};
 const a=await snapshot({items:[item]});assert.ok(a.changed);assert.equal(a.synced,false);
 assert.equal((await snapshot({items:[item]})).changed,false);
 item.data.entries[0].content='新版';const b=await snapshot({items:[item]});assert.notEqual(a.id,b.id);
 let post;await init({post:(_,fn)=>post=fn});
 const call=(body,handle='default-user')=>new Promise(resolve=>post({user:{profile:{handle},directories:{}},body},{json:resolve,status(){return this}}));
 assert.ok((await call({op:'history'},'other')).error);
 const old=await call({op:'get',id:a.id,key:item.key});
 assert.ok(old.data,old.error);assert.equal(old.data.entries[0].content,'旧内容');
 assert.equal((await call({op:'history'})).log.length,2);
 assert.ok((await call({op:'get',id:'../bad',key:item.key})).error);
 assert.equal(await git('status','--porcelain'),'');
});
 
import {bundle,safePreset,splitHints} from '../extension/core.mjs';
test('组合保存、动态参数与真实查询值区分',()=>{
 const rules=[{id:'a',findRegex:'one',disabled:true,scriptName:'old'},{id:'b',findRegex:'two',disabled:false,scriptName:'new'}];
 const pack=bundle([{data:{custom_css:'body{}'}},{data:{type:'script',content:'fetch(\u0060/path?key=${encodeURIComponent(code)}\u0060)'}},{data:rules}]);
 guard(JSON.stringify(pack));assert.throws(()=>guard('/path?key=literal'));
 assert.equal(reading(rules).length,2);
 assert.deepEqual(pack.resources[2].data,rules);
 assert.throws(()=>bundle([{data:rules}]));
});
test('保留提示词分组但不保存对话数据，拆分只作提示',()=>{
 const chatHistory={groupId:'group',messages:['private']};
 const d=safePreset({extensions:{baibaiToolkit:{presetPromptGroups:{prompts:{chatHistory}}}}});
 assert.deepEqual(d.extensions.baibaiToolkit.presetPromptGroups.prompts.chatHistory,{groupId:'group'});
 const a={entries:[{comment:'成员',content:'青竹与细雨'}]},b={entries:[{comment:'成员｜青竹'},{comment:'成员｜细雨'}]};
 assert.equal(splitHints(a,b)[0].targets.length,2);
});
