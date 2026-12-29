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

import {helperSettings,patchEntry,mergeResources,summary,reconcileScripts,nestedSettings} from '../extension/plan.mjs';
test('恢复单个条目保留其他改动并找回模块顺序',()=>{
 const a={entries:{1:{uid:1,comment:'A',content:'old'}}},b={entries:{1:{uid:1,comment:'A',content:'new'},2:{uid:2,content:'mine'}}};
 const r=patchEntry(b,a,'1');assert.equal(r.entries[2].content,'mine');assert.equal(r.entries[1].content,'old');assert.equal(b.entries[1].content,'new');
 const preset={prompts:[{identifier:'x'}],prompt_order:[{character_id:1,order:[{identifier:'x',enabled:true}]}]};
 assert.deepEqual(patchEntry({prompts:[],prompt_order:[{character_id:1,order:[]}]},preset,'x'),preset);
 assert.match(summary(a,b),/新增1/);
});
test('按标识合并模块、保留作者新增和个人修改',()=>{
 const a={prompts:[{identifier:'x',content:'old'}]},b={prompts:[{identifier:'x',content:'mine'}]},c={prompts:[...a.prompts,{identifier:'y'}]};
 assert.deepEqual(mergeResources(a,b,c,assert.fail).prompts,[...b.prompts,{identifier:'y'}]);
 const original={entries:{0:{uid:0,content:'old'}}},mine={entries:{2:{uid:2,content:'my'},3:{uid:3,content:'other'}}},updated={entries:{0:{uid:0,content:'new'}}};
 assert.deepEqual(mergeResources(original,mine,updated,(_,old,local)=>local,{0:['2','3']}),mine);
});
test('助手 4.x 脚本树及连接凭证留在本机',()=>{
 const tree={scripts:[{id:'x',content:'source',data:{session:'private'}}],enabled:{global:true}};
 const saved=helperSettings({tavern_helper:{script:tree}});
 assert.doesNotMatch(JSON.stringify(saved),/private/);
 assert.deepEqual(reconcileScripts(tree.scripts,saved.scripts),tree.scripts);
 const next=nestedSettings({channels:[{id:'a',apiKey:'keep'},{id:'b'}]},{channels:[{id:'b'},{id:'a',model:'new'}]});
 assert.equal(next.channels[1].apiKey,'keep');assert.equal(next.channels[0].apiKey,undefined);
});
test('队列、旧提交、目录迁移和同名冲突',async()=>{
 let post;await init({post:(_,fn)=>post=fn});
 const call=body=>new Promise(resolve=>post({user:{profile:{handle:'default-user'},directories:{characters:root}},body},{json:resolve,status(){return this}}));
 const item={key:'folder/A/world/book',name:'book',data:{entries:{}}};
 const a=await call({op:'backup',items:[item],binding:{card:'c',folders:['A']}});
 assert.ok(a.id,a.error);
 const r=await call({op:'rename',rename:{from:'A',to:'B'}});assert.ok(r.changed,r.error);
 assert.deepEqual((await call({op:'get',id:a.id,key:item.key})).data,item.data);
 assert.deepEqual((await call({op:'get',id:r.id,key:'folder/B/world/book'})).data,item.data);
 assert.ok((await call({op:'rename',rename:{from:'B',to:'B'}})).error);
 await call({op:'auto',enabled:true});const draft={op:'draft',body:{items:[{...item,key:'world/draft'}],context:'one'}};
 assert.ok((await call(draft)).queued);assert.ok((await call({op:'diagnostics'})).due>Date.now());
 await call({op:'backup',items:[{...item,key:'world/current'}]});
 assert.ok((await call({op:'history'})).index.items['world/draft']);
 assert.equal((await call({op:'diagnostics'})).due,undefined);
});

test('逐条接受作者新增开场白，保留已有开场白',()=>{
 const a={data:{alternate_greetings:['start']}},c={data:{alternate_greetings:['start','second','third']}};
 const result=mergeResources(a,a,c,(path,old,mine,theirs)=>path.endsWith('/2')?theirs:mine);
 assert.deepEqual(result.data.alternate_greetings,['start','third']);
});

test('首次使用可以初始化空仓库，重复点击不改写历史',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'capsule-setup-'));
 process.env.CAPSULE_DIR=dir;
 const service=await import('../server/index.mjs?setup');
 let post;await service.init({post:(_,fn)=>post=fn});
 const call=op=>new Promise(resolve=>post({user:{profile:{handle:'default-user'},directories:{}},body:{op}},{json:resolve,status(){return this}}));
 await fs.writeFile(path.join(dir,'keep.txt'),'keep');
 assert.ok((await call('initialize')).error);
 await fs.unlink(path.join(dir,'keep.txt'));
 assert.equal((await call('storage')).ready,false);
 assert.equal((await call('initialize')).ready,true);
 const head=await command(dir,'rev-parse','HEAD');
 await call('initialize');assert.equal(await command(dir,'rev-parse','HEAD'),head);
 assert.equal(await command(dir,'remote'),'');
 service.exit();
});

import {joinHistory} from '../connect.mjs';
test('接入独立私库、读取旧快照、按清单浏览、重复接入及冲突保护',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tc-private-'));
 const git=(...args)=>command(dir,'-c','user.name=Test','-c','user.email=test@localhost',...args);
 await git('init','-b','main');
 await fs.mkdir(path.join(dir,'presets'));
 await fs.writeFile(path.join(dir,'presets','测试.json'),'{"prompts":[]}');
 await fs.writeFile(path.join(dir,'other.json'),'{}');
 await git('add','.');await git('commit','-m','private');
 const old=await command(root,'rev-parse','HEAD');
 assert.equal(await joinHistory(dir,root),true);
 const tip=await git('rev-parse','HEAD');
 assert.equal(await joinHistory(dir,root),false);
 assert.equal(await git('rev-parse','HEAD'),tip);
 assert.equal(await command(root,'rev-parse','HEAD'),old);
 process.env.CAPSULE_DIR=dir;
 const service=await import('../server/index.mjs?private');
 let post;await service.init({post:(_,fn)=>post=fn});
 const call=body=>new Promise(resolve=>post({user:{profile:{handle:'default-user'},directories:{}},body},{json:resolve,status(){return this}}));
 const {files}=await call({op:'library'});
 assert.equal(files.length,1);
 assert.deepEqual((await call({op:'resource',...files[0]})).data,{prompts:[]});
 assert.ok((await call({op:'resource',...files[0],path:'../other.json'})).error);
 assert.ok((await call({op:'resource',...files[0],oid:await git('rev-parse','HEAD:other.json')})).error);
 assert.ok((await call({op:'history'})).log.some(([id])=>id===old));
 assert.ok((await call({op:'index',id:old})).items);
 service.exit();
 await command(root,'-c','user.name=Test','-c','user.email=test@localhost','commit','--allow-empty','-m','new');
 await assert.rejects(joinHistory(dir,root),/独立快照/);
 assert.equal(await git('rev-parse','HEAD'),tip);
});

import {verify,credential,remember} from '../server/remote.mjs';
test('私库核验拒绝错误目标、公开、无权限与超时，不回显密钥',async()=>{
 const info={private:true,permissions:{push:true},default_branch:'main',full_name:'demo/data'};
 const check=patch=>verify('demo/data','fake',async()=>({ok:true,json:async()=>({...info,...patch})}));
 await check({});
 for(const bad of [{private:false},{permissions:{}},{full_name:'other/data'},{default_branch:'other'}])await assert.rejects(check(bad),/私库/);
 await assert.rejects(verify('demo/data','fake',async()=>{throw Error('fake')}),/API 连接失败/);
 await assert.rejects(verify('demo/data','fake',async()=>({status:401})),/401/);
});
test('本机令牌不进入版本库且可更换和移除',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tc-credential-'));
 await command(dir,'init','-b','main');
 await remember(dir,'first');await remember(dir,'second');
 assert.equal(await credential(dir),'second');
 assert.equal(await command(dir,'status','--porcelain'),'');
 await remember(dir,null);
 await assert.rejects(fs.stat(path.join(dir,'.git','tc-access')), {code:'ENOENT'});
});

test('扫描隔离损坏卡、重复跳过、历史标记变化、关停前保存队列',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tc-scan-'));
 const cards=await fs.mkdtemp(path.join(os.tmpdir(),'tc-cards-'));
 process.env.CAPSULE_DIR=dir;
 const server=await import('../server/index.mjs?scan');
 let post;await server.init({post:(_,fn)=>post=fn});
 const call=(op,args={})=>new Promise(resolve=>post({user:{profile:{handle:'default-user'},directories:{characters:cards}},body:{op,...args}},{json:resolve,status(){return this}}));
 await call('initialize');await call('auto',{enabled:true});await call('scan');
 const body=Buffer.from('chara\0'+Buffer.from('{"data":{"name":"Test"}}').toString('base64'));
 const chunk=Buffer.alloc(body.length+12);chunk.writeUInt32BE(body.length);chunk.write('tEXt',4);body.copy(chunk,8);
 const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk]);
 await fs.writeFile(path.join(cards,'bad.png'),'broken');
 await fs.writeFile(path.join(cards,'good.png'),png);
 const result=await call('scan');
 assert.deepEqual(result.failed,['bad.png']);assert.equal(result.checked,1);
 assert.deepEqual((await call('index',{id:result.id,delta:true})).changed,['library/good.png']);
 assert.equal((await call('scan')).changed,false);
 assert.deepEqual((await call('diagnostics')).failed,['bad.png']);
 const draft={body:{context:'one',items:[{key:'world/test',name:'test',data:{entries:{}}}]}};
 await call('draft',draft);const due=(await call('diagnostics')).due;
 assert.equal((await call('draft',draft)).due,due);
 await call('auto',{enabled:false});
 const history=await call('history');
 assert.ok(history.index.items['world/test']);
 assert.deepEqual((await call('index',{id:history.log[0][0],delta:true})).changed,['world/test']);
 server.exit();
});

import {checkRestore,undoRows,undoScope} from '../extension/plan.mjs';
test('单项撤销限制范围，世界书不跨窗口，同类卡冲突在写入前停止',()=>{
 const rows=[{key:'preset/openai'},{key:'world/a',name:'a',scopes:['global','window']},{key:'card/test'},{key:'model/main',data:{api:'openai'}}];
 assert.deepEqual(undoRows(rows,undoScope([rows[0]],false)),[rows[0]]);
 assert.deepEqual(undoRows(rows,undoScope([{key:'world/a',scopes:['global']}],false)),[{...rows[1],scopes:['global']}]);
 assert.deepEqual(undoRows(rows,undoScope([{key:'library/test'}],false)),[rows[2]]);
 assert.throws(()=>checkRestore([rows[2],{key:'library/test'}],{},false,'openai'),/同类/);
 assert.throws(()=>checkRestore([rows[0]],{global:['missing']},true,'openai'),/未备份/);
 assert.throws(()=>checkRestore([rows[3]],{},false,'other'),/模型/);
 assert.throws(()=>checkRestore([rows[1],rows[1]],{},false,'openai'),/同名/);
 assert.deepEqual(undoRows(rows,undoScope(rows,true)),rows);
});

test('作者调整顺序与个人正文同时保留，双方重排需确认',()=>{
 const build=ids=>({prompts:ids.map(identifier=>({identifier,content:identifier}))});
 const a=build(['a','b','c']),b=structuredClone(a),c=build(['c','a','d','b']);
 b.prompts[0].content='edit';
 const out=mergeResources(a,b,c,assert.fail);
 assert.equal(out.prompts[1].content,'edit');
 assert.deepEqual(out.prompts.map(x=>x.identifier),['c','a','d','b']);
 let seen=false;
 const mixed=mergeResources(a,build(['b','a','c']),c,(p,old,mine,theirs)=>{seen=p.endsWith('/排列顺序');return theirs});
 assert.ok(seen);assert.deepEqual(mixed,c);
});
test('作者改写首条和删除候选开场白均可拒绝',()=>{
 const a={data:{first_mes:'start',alternate_greetings:['1','2']}},c={data:{first_mes:'new',alternate_greetings:['3']}};
 assert.deepEqual(mergeResources(a,a,c,(_,old,mine)=>mine),a);
 assert.deepEqual(mergeResources(a,a,c,(_,old,mine,theirs)=>theirs),c);
});

import {conflictInfo} from '../extension/plan.mjs';
test('正文、配置和附加字段分组，不把条目开关当正文',()=>{
 const book={entries:{3:{comment:'示例标题'}}};
 const keys=['/entries/3/content','/entries/6/content','/extensions','/character_version','/tags','/_wm'];
 assert.deepEqual(keys.map(p=>conflictInfo(p,book).group),['text','text','config','meta','meta','meta']);
 assert.equal(conflictInfo(keys[0],book).title,'条目 3 · 示例标题');
 assert.equal(conflictInfo('/entries/3/disable',book).group,'config');
 assert.equal(conflictInfo('/data/alternate_greetings/1').group,'text');
});

import {manualEditor} from '../extension/plan.mjs';
test('整条冲突个人版缺失，直接编辑作者正文并保留参数',()=>{
 const old={uid:10,content:'old'},author={uid:10,content:'new',disable:false,groupWeight:100,extensions:{x:1}};
 for(const missing of [undefined,null]){
  const editor=manualEditor('/entries/10',old,missing,author);
  assert.equal(editor.value,'new');
  assert.match(editor.hint,/作者新版/);
  const text='看了看\n"引用"';
  assert.deepEqual(editor.read(text),{...author,content:text});
  assert.equal(author.content,'new');
  assert.deepEqual(mergeResources({entries:{10:old}},{entries:{}},{entries:{10:author}},(p,a,b,c)=>manualEditor(p,a,b,c).read(text)),{entries:{10:{...author,content:text}}});
 }
 assert.equal(manualEditor('/entries/10',old,old,undefined).value,'old');
 assert.equal(manualEditor('/entries/10/content','old',null,'new').read('正文'),'正文');
 assert.throws(()=>manualEditor('/extensions',{}, {},{}).read('null看了看'));
});

test('合并暂存可续接，不入 Git，拒绝异常路径、凭据和损坏草稿',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tc-reviews-'));
 process.env.CAPSULE_DIR=dir;
 const service=await import('../server/index.mjs?reviews');
 let post;await service.init({post:(_,fn)=>post=fn});
 const call=body=>new Promise(resolve=>post({user:{profile:{handle:'default-user'},directories:{}},body:{op:'mergeDraft',...body}},{json:resolve,status(){return this}}));
 await call({op:'initialize'});
 const a={data:{entries:{}}},value={a,b:a,c:a,name:'test',answers:{text:{mode:2,value:'a\nb'}}};
 const {id}=await call({action:'save',value});
 assert.deepEqual((await call({action:'list'})).drafts,[id]);
 assert.deepEqual(await call({action:'open',id}),value);
 assert.equal(await command(dir,'status','--porcelain'),'');
 assert.ok((await call({action:'open',id:'../index'})).error);
 assert.ok((await call({action:'save',value:{...value,password:'mock'}})).error);
 await fs.writeFile(path.join(dir,'.git','tc-reviews',id),'{}');
 assert.ok((await call({action:'open',id})).error);
 assert.ok((await call({action:'remove',id})).removed);
 service.exit();
});

test('离线推送重试限频、授权开关、手动重试与重启保留',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tc-retry-'));
 process.env.CAPSULE_DIR=dir;process.env.CAPSULE_REPO='demo/test';
 await command(dir,'init','-b','main');
 await command(dir,'-c','user.name=demo','-c','user.email=demo@localhost','commit','--allow-empty','-m','initial');
 await command(dir,'remote','add','origin','https://example.invalid/demo.git');
 const svc=await import('../server/index.mjs?retry');
 delete process.env.CAPSULE_REPO;
 let s={retry:true};
 assert.equal(svc.dueRetry(s),false);
 for(const mins of [1,2,4,8,16,30,30]){
  s={...s,...svc.retryPlan(s,'offline',100)};
  assert.equal(s.next,100+mins*60000);assert.equal(svc.dueRetry(s,s.next-1),false);
  assert.ok(svc.dueRetry(s,s.next));assert.ok(!svc.dueRetry({...s,retry:false},s.next));
 }
 let post;await svc.init({post:(_,fn)=>post=fn});
 const call=(op,enabled)=>new Promise(resolve=>post({user:{profile:{handle:'default-user'},directories:{}},body:{op,enabled}},{json:resolve,status(){return this}}));
 await call('retryPolicy',true);
 assert.match((await call('sync')).warning,/远端地址/);
 const first=await call('diagnostics');assert.ok(first.next>Date.now());
 await call('sync');assert.ok((await call('diagnostics')).next>first.next);
 const onDisk=JSON.parse(await fs.readFile(path.join(dir,'.git','tc-sync.json')));
 assert.ok(onDisk.retry);assert.equal(onDisk.failures,2);
 await call('retryPolicy',false);assert.equal((await call('diagnostics')).next,null);
 svc.exit();
});

import {chatGuard,restoreNotice} from '../extension/plan.mjs';
test('聊天生成、编辑与待发草稿阻止恢复，提示角色及窗口影响',()=>{
 assert.equal(chatGuard({}),'');
 assert.match(chatGuard({generating:true}),/生成/);
 assert.match(chatGuard({draft:true}),/未发送/);
 assert.match(chatGuard({editing:true}),/编辑/);
 assert.equal(restoreNotice(new Set(['preset']),false),'');
 assert.match(restoreNotice(new Set(['card','user']),true),/最近聊天[\s\S]+人设[\s\S]+世界书/);
});

import {updater} from '../server/update.mjs';
test('更新预检、票据失效、语法失败、前端回退、服务端重启与聊天隔离',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tc-update-'));
 const plugins=path.join(dir,'plugins'),back=path.join(plugins,'time-capsule'),front=path.join(dir,'public/scripts/extensions/third-party/time-capsule');
 const original={};
 for(const [folder,dest,files] of [['extension',front,['index.js','core.mjs','plan.mjs','manifest.json','style.css']],['server',back,['index.mjs','remote.mjs','update.mjs']]]){
  await fs.mkdir(dest,{recursive:true});
  for(const key of files){
   const data=key==='manifest.json'?'{"version":"1.0.0"}':'// test';
   original[folder+'/'+key]=data;
   await fs.writeFile(path.join(dest,key),data);
  }
 }
 const sentinel=path.join(dir,'messages.jsonl');await fs.writeFile(sentinel,'untouched');
 const pack={...original,'extension/manifest.json':'{"version":"1.0.1"}','extension/index.js':'bad('};
 const update=updater(plugins,async()=>({pack:structuredClone(pack)}));
 await assert.rejects(update({action:'rollback'}),/副本/);
 let check=await update({action:'check'});
 await assert.rejects(update({action:'apply',ticket:'bad'}),/重新检查/);
 const apply=()=>update({action:'apply',ticket:check.ticket});
 await assert.rejects(apply(),/代码检查/);
 assert.equal(await fs.readFile(path.join(front,'index.js'),'utf8'),'// test');
 pack['extension/index.js']='export const demo=1';
 check=await update({action:'check'});assert.equal(check.restart,false);
 assert.equal((await apply()).version,'1.0.1');
 await assert.rejects(apply(),/重新检查/);
 check=await update({action:'rollback'});assert.equal((await apply()).version,'1.0.0');
 pack['server/index.mjs']='export const demo=2';
 check=await update({action:'check'});assert.equal(check.restart,true);
 await fs.writeFile(path.join(front,'style.css'),'changed');
 await assert.rejects(apply(),/状态已变化/);
 assert.equal(await fs.readFile(sentinel,'utf8'),'untouched');
});

import {latest} from '../server/update.mjs';
import {createHash as gitHash} from 'node:crypto';
test('更新接口用树编号查询，按提交下载，未变文件不下载，异常清单拒绝',async()=>{
 const commit='a'.repeat(40),treeId='b'.repeat(40);
 const keys=['extension/core.mjs','extension/plan.mjs','extension/index.js','extension/style.css','extension/manifest.json','server/index.mjs','server/remote.mjs','server/update.mjs'];
 const pack=Object.fromEntries(keys.map(k=>[k,'abc']));
 const blob=gitHash('sha1').update('blob 3\0abc').digest('hex');
 const tree={sha:treeId,truncated:false,tree:keys.map(path=>({path,type:'blob',mode:'100644',size:3,sha:blob}))};
 let downloads=0;
 const load=async url=>{
  if(url.endsWith('/commits/main'))return {json:async()=>({sha:commit,commit:{tree:{sha:treeId},message:'test'}})};
  if(url.includes('/git/trees/')){
   assert.ok(url.endsWith('/git/trees/'+treeId+'?recursive=1'));
   return {json:async()=>tree};
  }
  assert.ok(url.endsWith('/'+commit+'/server/update.mjs'));downloads++;
  return {arrayBuffer:async()=>Buffer.from('abc')};
 };
 assert.deepEqual((await latest(pack,load)).pack,pack);assert.equal(downloads,0);
 await latest({...pack,'server/update.mjs':'old'},load);assert.equal(downloads,1);
 tree.sha=commit;await assert.rejects(latest(pack,load),/编号不匹配/);
 tree.sha=treeId;tree.truncated=true;await assert.rejects(latest(pack,load),/不完整/);
});

import {readRelease,release} from '../server/update.mjs';
import {execFileSync as runGit} from 'node:child_process';
test('公开 Git 读取八个文件，不依赖 API；回退保留 403 来源',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tc-pack-'));
 const git=(...args)=>{
  const out=runGit('git',args,{cwd:dir,encoding:'utf8'});
  return args[0]==='cat-file'?out:out.trimEnd();
 };
 git('init','-b','main');
 for(const file of ['extension/core.mjs','extension/plan.mjs','extension/index.js','extension/style.css','extension/manifest.json','server/index.mjs','server/remote.mjs','server/update.mjs']){
  await fs.mkdir(path.dirname(path.join(dir,file)),{recursive:true});
  await fs.writeFile(path.join(dir,file),'模拟内容\n');
 }
 git('add','.');git('-c','user.name=Test','-c','user.email=test@localhost','commit','-m','test');
 await fs.writeFile(path.join(dir,'.git','FETCH_HEAD'),git('rev-parse','HEAD')+'\n');
 const result=await release({},()=>readRelease(git),assert.fail);
 assert.equal(Object.keys(result.pack).length,8);
 assert.equal(result.pack['extension/index.js'],'模拟内容\n');
 const fail=async()=>{throw Error('network')};
 assert.equal(await release({},fail,async()=>42),42);
 await assert.rejects(release({},fail,async()=>{throw Error('api.github.com HTTP 403')}),/api.github.com HTTP 403/);
});

test('默认不开启请求包装，生成路由不在保护名单内',async()=>{
 const src=await fs.readFile(new URL('../extension/index.js',import.meta.url),'utf8');
 const guard=src.indexOf("if(localStorage.getItem('tc-intercept-v1')==='yes'");
 assert.ok(guard>0&&guard<src.indexOf('window.fetch='));
 const wrapper=src.slice(src.indexOf('window.fetch='),src.indexOf('async function protect'));
 assert.ok(wrapper.includes('return nativeFetch(input,options)'));
 assert.doesNotMatch(wrapper,/generate|chat-completions|baibaoku/);
});

test('后台扫描合并积压的定时任务，非 main 分支保留到期草稿，空扫描不重写缓存',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'capsule-idle-'));
 const cards=await fs.mkdtemp(path.join(os.tmpdir(),'capsule-images-'));
 process.env.CAPSULE_DIR=dir;delete process.env.CAPSULE_REPO;
 const server=await import('../server/index.mjs?idle');
 let post,run;
 await server.init({post:(_,fn)=>post=fn});
 t.after(()=>server.exit());
 const call=(op,args={},directories={characters:cards})=>new Promise(resolve=>post({user:{profile:{handle:'default-user'},directories},body:{op,...args}},{json:resolve,status(){return this}}));
 const timer=t.mock.method(globalThis,'setInterval',fn=>{run=fn;return {}});
 try{await call('initialize')}finally{timer.mock.restore()}
 await call('auto',{enabled:true});await call('scan');
 assert.ok((await call('list',{indexOnly:true},{})).index);
 const cache=path.join(dir,'.git','capsule-stamps.json');
 await fs.utimes(cache,1,1);
 await call('scan');assert.equal((await fs.stat(cache)).mtimeMs,1000);
 const file=path.join(dir,'.git','tc-draft.json');
 const draft={due:1,body:{items:[{key:'world/queue',name:'test',data:{entries:{}}}]}};
 await fs.writeFile(file,JSON.stringify(draft));
 await command(dir,'switch','-c','other');
 run();await call('storage');
 assert.equal((await fs.readFile(file,'utf8')),JSON.stringify(draft));
 assert.equal(await command(dir,'status','--porcelain'),'');
 await command(dir,'switch','main');
 const reads=t.mock.method(fs,'readdir');
 run();run();run();
 await call('storage');reads.mock.restore();
 assert.equal(reads.mock.calls.filter(c=>c.arguments[0]===cards).length,1);
 assert.ok((await call('history')).index.items['world/queue']);
 await assert.rejects(fs.stat(file),{code:'ENOENT'});
});
