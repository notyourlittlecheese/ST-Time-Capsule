import fs from 'node:fs/promises';
import {existsSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {homedir} from 'node:os';
import {verify,credential,transfer,urlFor,Notice} from './remote.mjs';
import {updater} from './update.mjs';
const update=updater();
let updating=false;
const run=promisify(execFile);
export const info={id:'time-capsule',name:'时光胶囊',description:'Private local Git snapshots'};
const trial=path.join(homedir(),'.st-capsule-trial');
const formal=path.join(homedir(),'.st-time-capsule');
const useTrial=!process.env.CAPSULE_REPO&&!existsSync(path.join(formal,'.git','HEAD'));
const root=path.resolve(process.env.CAPSULE_DIR||(useTrial?trial:formal));
const marker=path.join(root,'.git','tc-repository');
const repoSlug=process.env.CAPSULE_REPO||(existsSync(marker)?readFileSync(marker,'utf8').trim():'');
const hash=b=>createHash('sha256').update(b).digest('hex');
const valid=s=>/^[a-f0-9]{40}$/.test(s);
const json=x=>JSON.stringify(x,null,2)+'\n';
export function guard(s){
 // Ignore a computed query parameter only when the entire value is a JS placeholder.
 s=s.replace(/([?&](?:key|token|api_key)=)\$\{(?:encodeURIComponent\()?[\w$.]+\)?\}(?=[&`"'])/gi,'');
 if(/"(?:api[_-]?key|access_token|authorization|cookie|password|secret|refresh_token|private_key)"\s*:\s*"[^"]+|(?:sk-|ghp_|github_pat_)[a-zA-Z0-9_-]{18,}|https?:\/\/[^/\s"]+:[^/\s"]+@|[?&](?:key|token|api_key)=[^&\s"]+/i.test(s))throw Error('疑似含凭证，已停止归档');
}
export function cardData(b){
 if(b.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('非 PNG');
 let card;
 for(let i=8;i+12<=b.length;){
  const n=b.readUInt32BE(i),type=b.toString('ascii',i+4,i+8);
  if(i+12+n>b.length)throw Error('PNG 截断');
  if(type==='tEXt'){
   const d=b.subarray(i+8,i+8+n),j=d.indexOf(0),k=d.toString('ascii',0,j).toLowerCase();
   if(['chara','ccv3'].includes(k)){
    const t=Buffer.from(d.subarray(j+1).toString(),'base64').toString();guard(t);
    const v=JSON.parse(t);if(!card||k==='ccv3')card=v;
   }
  }
  i+=12+n;
 }
 if(!(card?.data?.name||card?.name))throw Error('找不到角色数据');
 return card;
}
export function reading(x){
 const rows=Array.isArray(x)?x:x.entries||x.prompts||x.questions||x.data?.character_book?.entries||{};
 const seen=new Set();
 return Object.entries(rows).filter(([,v])=>v&&typeof v==='object').map(([key,v])=>{
  const uid=String(v.uid??v.identifier??v.id??key);
  const id=hash(seen.has(uid)?uid+'/'+key:uid).slice(0,20);seen.add(uid);
  const body=v.scriptName?json({order:Number(key)+1,...v}):v.content??v.text??'';
  return {id,text:'# '+String(v.comment||v.name||v.scriptName||key).replace(/[<>\r\n]/g,' ')+'\n\n'+String(body).split('\n').map(l=>'    '+l).join('\n')+'\n'};
 });
}
export async function command(dir,...args){
 return (await run('git',['-C',dir,...args],{env:{...process.env,GIT_TERMINAL_PROMPT:'0'},maxBuffer:64*1024*1024,timeout:90000})).stdout.trimEnd();
}
const git=(...args)=>command(root,...args);
async function read(p){try{return await fs.readFile(p)}catch(e){if(e.code!=='ENOENT')throw e}}
async function save(p,b){
 await fs.mkdir(path.dirname(p),{recursive:true});
 const tmp=p+'.tmp-'+process.pid;
 await fs.writeFile(tmp,b,{mode:0o600});await fs.rename(tmp,p);
}
async function ready(){
 if(!await read(path.join(root,'.git','HEAD')))throw Error('请按安装说明初始化本地仓库');
 if(await git('branch','--show-current')!=='main')throw Error('需要 main 分支');
}
const file=(key,ext='json')=>'capsule/objects/'+hash(key)+'.'+ext;
const manifest='capsule/index.json';
async function current(){return JSON.parse((await read(path.join(root,manifest)))?.toString()||'{"items":{},"stars":{},"folders":{}}')}
async function sync(id){
 const slug=repoSlug;
 if(!slug)return false;
 const url=urlFor(slug);
 if(await git('remote','get-url','origin')!==url||await git('remote','get-url','--push','--all','origin')!==url)throw new Notice('远端地址不一致，已停止推送');
 const token=await credential(root);
 await verify(slug,token);
 await transfer(slug,token,['push','origin',id+':refs/heads/main'],root,'推送');
 return true;
}
const stateFile=name=>path.join(root,'.git','tc-'+name+'.json');
const state=async name=>JSON.parse((await read(stateFile(name)))?.toString()||'{}');
export function retryPlan(previous,warning,now=Date.now()){
 const failures=Math.min((Number(previous.failures)||0)+1,6);
 return {failures,warning,next:now+Math.min(30,2**(failures-1))*60000};
}
export function dueRetry(s,now=Date.now()){
 return s.retry===true&&s.failures>0&&s.next<=now;
}
async function publish(force=false){
 try{
  const last=await state('sync');
  if(!force&&last.retry&&last.next>Date.now())return {synced:false,warning:'已排队 · '+last.warning};
  await ready();
  const id=await git('rev-parse','HEAD');
  if(await sync(id)){
   await save(stateFile('sync'),json({id,time:Date.now(),retry:!!last.retry}));
   return {synced:true,url:'https://github.com/'+repoSlug+'/commit/'+id};
  }
 }catch(e){
  const warning=e instanceof Notice?e.message:'同步未完成，请检查本机仓库';
  try{
   const last=await state('sync');
   await save(stateFile('sync'),json({...last,...retryPlan(last,warning)}));
  }catch{return {synced:false,warning:warning+' · 无法记录重试计划'}}
  return {synced:false,warning};
 }
 return {synced:false,warning:'尚未设置远端'};
}
async function commit(m,msg){
 const catalog=['# 时光胶囊 · 资源索引',''];
 for(const [k,v] of Object.entries(m.items)){
  const safe=String(v.name).replace(/[\r\n<>\[\]]/g,' ');
  const href='objects/'+hash(k);
  catalog.push('- ['+safe+']('+href+'.json) · [阅读](readable/'+hash(k)+'/index.md)'+(v.ext?' · [附件]('+href+'.'+v.ext+')':''));
 }
 await save(path.join(root,'capsule','README.md'),catalog.join('\n')+'\n');
 await save(path.join(root,manifest),json(m));
 await git('add','--','capsule');
 const changed=!!await git('diff','--cached','--name-only','--','capsule');
 if(changed)await git('-c','user.name=ST Time Capsule','-c','user.email=capsule@localhost','commit','-m',msg,'--','capsule');
 const id=await git('rev-parse','HEAD');
 if(!changed&&repoSlug&&(await state('sync')).id===id)return {changed,id,synced:true};
 return {changed,id,...await publish()};
}
const localName=x=>typeof x==='string'&&x.length<256&&!/[\/\\\0]/.test(x)&&!['.','..',''].includes(x);
async function local(dir,name){
 if(!dir||!localName(name))throw Error('资源名无效');
 const p=path.join(dir,name);if(!(await fs.lstat(p)).isFile())throw Error('资源不可用');
 return fs.readFile(p);
}
export async function snapshot(body,dirs={},scanned=new Map()){
 const m=await current(),pending=[],names=[];

 if(body.binding){
  const {card,folders}=body.binding;
  if(!localName(card)||!Array.isArray(folders)||!folders.length||!folders.every(localName))throw Error('目录名无效');
  for(const folder of folders){
   const prefix='folder/'+encodeURIComponent(folder)+'/card/';
   if(Object.keys(m.items).some(k=>k.startsWith(prefix)&&k!==prefix+card))throw Error('目录已关联其他角色，请另存');
  }
 }
 guard(json(body.binding||{}));guard(String(body.note||''));
 for(const x of body.items||[]){
  if(typeof x.key!=='string'||!x.key.includes('/')||x.key.length>600||typeof x.name!=='string')throw Error('项目无效');
  let data=x.data,bin,ext;
  if(x.card){
   const cached=scanned.get(x.card);
   bin=cached?.bin??await local(dirs.characters,x.card);
   data=cached?.data??cardData(bin);ext='png';
  }
  if(x.avatar){bin=await local(dirs.avatars,x.avatar);ext='img'}
  if(x.png){bin=Buffer.from(x.png,'base64');data=cardData(bin);ext='png'}
  if(!data||typeof data!=='object')throw Error('缺少配置');
  const raw=json(data);guard(raw);guard(json([x.key,x.name]));
  const meta={name:x.name,digest:hash(raw),...(bin?{binary:hash(bin),ext}:{})};
  if(json(m.items[x.key])===json({...meta,path:file(x.key)}))continue;
  m.items[x.key]={...meta,path:file(x.key)};names.push(x.name);pending.push({key:x.key,raw,data,bin,ext});
 }
 for(const {key,raw,data,bin,ext} of pending){
  await save(path.join(root,file(key)),raw);
  if(bin)await save(path.join(root,file(key,ext)),bin);
  const folder=path.join(root,'capsule','readable',hash(key));
  for(const name of await fs.readdir(folder).catch(()=>[]))if(/^[a-f0-9]{20}\.md$/.test(name))await fs.unlink(path.join(folder,name));
  const rows=reading(data);
  for(const row of rows)await save(path.join(folder,row.id+'.md'),row.text);
  await save(path.join(folder,'index.md'),rows.length?rows.map(r=>'- ['+r.text.split('\n')[0].slice(2).replace(/[\[\]]/g,' ')+']('+r.id+'.md)').join('\n')+'\n':'    '+raw.replaceAll('\n','\n    ')+'\n');
 }
 if(body.binding)m.folders[hash(body.binding.card)]=body.binding.folders;
 if(body.rename){
  const {from,to}=body.rename;
  if(!localName(from)||!localName(to))throw Error('目录名无效');
  const prefix=n=>'folder/'+encodeURIComponent(n)+'/';
  const keys=Object.keys(m.items);
  if(keys.some(k=>k.startsWith(prefix(to)))||!keys.some(k=>k.startsWith(prefix(from))))throw Error('目录不存在或目标已存在');
  for(const k of keys.filter(k=>k.startsWith(prefix(from)))){
   const next=prefix(to)+k.slice(prefix(from).length),meta=m.items[k];
   for(const ext of ['json',meta.ext].filter(Boolean))await fs.rename(path.join(root,file(k,ext)),path.join(root,file(next,ext)));
   const folder=key=>path.join(root,'capsule','readable',hash(key));
   try{await fs.rename(folder(k),folder(next))}catch(e){if(e.code!=='ENOENT')throw e}
   m.items[next]={...meta,path:file(next)};delete m.items[k];
  }
  for(const h of Object.keys(m.folders))m.folders[h]=m.folders[h].map(n=>n===from?to:n);
  if(m.items['combo/current']){
   const combo=JSON.parse(await read(path.join(root,file('combo/current'))));
   for(const entry of combo.resources||[])if(entry.key.startsWith(prefix(from)))entry.key=prefix(to)+entry.key.slice(prefix(from).length);
   await save(path.join(root,file('combo/current')),json(combo));m.items['combo/current'].digest=hash(json(combo));
  }
 }
 const note=String(body.note||'').slice(0,180);guard(note);
 return commit(m,(note||'备份')+' · '+names.length+' 项 '+names.join('、').slice(0,240));
}
let liveDirs,timer;
async function tick(){
 if(!liveDirs)return;
 const prefs=await state('prefs');
 if(!prefs.enabled){
  if(repoSlug&&dueRetry(await state('sync')))await publish();
  return;
 }
 const draft=await state('draft');
 if(draft.due&&draft.due<=Date.now()){
  await ready();
  await snapshot(draft.body,liveDirs);await fs.unlink(stateFile('draft'));
 }
 await api({op:'scan'},liveDirs);
 const syncState=await state('sync');
 if(repoSlug&&dueRetry(syncState))await publish();
}
export function exit(){clearInterval(timer);timer=null;liveDirs=null}
async function api(b,d){

 if(b.op==='storage'||b.op==='initialize'){
  const configured=!!repoSlug;
  const present=()=>existsSync(path.join(root,'.git','HEAD'));
  const canInit=!configured&&(!existsSync(root)||(await fs.readdir(root)).length===0);
  if(b.op==='initialize'&&!present()){
   if(!canInit)throw Error('已配置远端或目录非空，未改动。请核对现有目录或克隆私库。');
   await fs.mkdir(root,{recursive:true,mode:0o700});
   await git('init','-b','main');
   await git('-c','user.name=Capsule','-c','user.email=capsule@localhost','commit','--allow-empty','-m','初始化手机本地版本库');
  }
  return {ready:present(),canInit,configured,folder:root===trial?'~/.st-capsule-trial':root===formal?'~/.st-time-capsule':root};
 }
 await ready();
 if(b.op==='mergeDraft'){
  const dir=path.join(root,'.git','tc-reviews');
  if(b.action==='list'){
   const names=await fs.readdir(dir).catch(e=>{if(e.code==='ENOENT')return [];throw e});
   return {drafts:names.filter(n=>/^\d{13}-[a-f0-9]{12}\.json$/.test(n)).sort().reverse()};
  }
  if(b.action==='save'){
   const v=b.value;
   if(!v?.name||![v.a,v.b,v.c].every(x=>x?.data&&typeof x.data==='object'))throw Error('缺少三方底稿');
   const raw=JSON.stringify(v);guard(raw);
   for(const x of [v.a,v.b,v.c])if(x.png)cardData(Buffer.from(x.png,'base64'));
   const id=Date.now()+'-'+hash(raw).slice(0,12)+'.json';
   await save(path.join(dir,id),raw);
   return {id};
  }
  if(typeof b.id!=='string'||!/^\d{13}-[a-f0-9]{12}\.json$/.test(b.id))throw Error('草稿编号无效');
  const filename=path.join(dir,b.id);
  if(b.action==='remove'){await fs.unlink(filename);return {removed:true}}
  if(b.action!=='open')throw Error('未知草稿操作');
  const raw=await fs.readFile(filename,'utf8');
  if(hash(raw).slice(0,12)!==b.id.slice(14,26))throw Error('草稿校验失败');
  return JSON.parse(raw);
 }
 if(b.op==='library'||b.op==='resource'){
  const tree=await git('ls-tree','-r','-z','HEAD','--','presets','worldbooks','characters','styles','regex');
  const files=tree.split('\0').flatMap(row=>{
   const match=/^100(?:644|755) blob ([a-f0-9]{40})\t([^\r\n\t]+\.(?:json|png))$/i.exec(row);
   return match?[{oid:match[1],path:match[2]}]:[];
  });
  if(b.op==='library')return {files};
  const entry=files.find(x=>x.path===b.path&&x.oid===b.oid);
  if(!entry)throw Error('文件不在当前归档中，请刷新列表');
  const {stdout}=await run('git',['-C',root,'cat-file','blob',entry.oid],{encoding:'buffer',maxBuffer:64000000});
  if(/\.png$/i.test(entry.path))return {png:stdout.toString('base64'),data:cardData(stdout)};
  return {data:JSON.parse(stdout.toString().replace(/^\uFEFF/,''))};
 }
 if(b.op==='auto'){
  if(!b.enabled){
   const draft=await state('draft');
   if(draft.body){await snapshot(draft.body,d);await fs.unlink(stateFile('draft'))}
  }
  await save(stateFile('prefs'),json({enabled:!!b.enabled}));
  return {enabled:!!b.enabled};
 }
 if(b.op==='draft'){
  if(!(await state('prefs')).enabled)return {queued:false};
  guard(json(b.body));
  const prev=await state('draft'),now=Date.now(),first=prev.first||now;
  if(prev.body&&json(prev.body)===json(b.body))return {queued:true,due:prev.due};
  if(prev.body&&prev.body.context!==b.body.context)await snapshot(prev.body,d);
  const start=prev.body?.context===b.body.context?first:now;
  await save(stateFile('draft'),json({first:start,due:Math.min(now+900000,start+3600000),body:b.body}));
  return {queued:true};
 }
 if(b.op==='rename'){
  guard(json(b.rename));return snapshot({rename:b.rename,note:'重命名角色目录'},d);
 }
 if(b.op==='diagnostics'){
  const syncState=await state('sync'),prefs=await state('prefs'),draft=await state('draft');
  const st=await fs.statfs(root);
  const count=syncState.id?await git('rev-list','--count','--full-history','--no-merges',syncState.id+'..HEAD','--',manifest):await git('rev-list','--count','HEAD','--',manifest);
  const stamps=JSON.parse((await read(path.join(root,'.git','capsule-stamps.json')))?.toString()||'{}');
  return {failed:Object.keys(stamps).filter(k=>stamps[k].failed),pendingCards:Object.values(stamps).filter(x=>x.due).length,count:Number(count),retry:!!syncState.retry,next:syncState.retry?syncState.next:null,warning:syncState.warning,time:syncState.time,enabled:!!prefs.enabled,due:draft.due,free:st.bavail*st.bsize,error:lastError};
 }
 if(b.op==='scan'){
  const cache=path.join(root,'.git','capsule-stamps.json');
  const prev=await read(cache),state=JSON.parse(prev?.toString()||'{}'),now=Date.now(),items=[];
  const files=await fs.readdir(d.characters),failed=[],scanned=new Map();
  const present=new Set(files);
  for(const old of Object.keys(state))if(!present.has(old))delete state[old];
  for(const name of files){
   if(!/\.png$/i.test(name))continue;
   let st;
   try{st=await fs.lstat(path.join(d.characters,name))}catch(e){if(e.code==='ENOENT')continue;throw e}
   if(!st.isFile())continue;
   const stamp=st.size+'-'+st.mtimeMs,old=state[name];
   if(!old||old.stamp!==stamp)state[name]={stamp,first:old?.first||now,due:!prev?0:!old?now:Math.min(now+900000,(old.first||now)+3600000)};
   const r=state[name];
   if(r.due&&r.due<=now&&items.length<20){
    try{
     const bin=await local(d.characters,name),data=cardData(bin);
     guard(json([name]));guard(json(data));
     scanned.set(name,{bin,data});
     items.push({card:name,key:'library/'+name,name:name.slice(0,-4)});r.first=r.due=0;delete r.failed;
    }catch{failed.push(name);r.failed=true;r.due=now+900000}
   }
   if(!r.due)r.first=0;
  }
  const result=items.length?await snapshot({items,note:'自动归档角色卡'},d,scanned):{changed:false};
  const next=json(state);
  if(prev?.toString()!==next)await save(cache,next);
  return {...result,failed,checked:items.length};
 }
 if(b.op==='backup'){
  const draft=await state('draft');
  if(draft.body){await snapshot(draft.body,d);await fs.unlink(stateFile('draft'))}
  return snapshot({items:b.items,binding:b.binding,note:b.note},d);
 }
 if(b.op==='retryPolicy'){
  if(!repoSlug)throw Error('未设置远端');
  const s=await state('sync');
  await save(stateFile('sync'),json({...s,retry:b.enabled===true}));
  return {retry:b.enabled===true};
 }
 if(b.op==='sync')return publish(true);
 if(b.op==='list'){
  if(b.indexOnly===true)return {index:await current()};
  const cards=(await fs.readdir(d.characters)).filter(s=>s.endsWith('.png'));
  let bytes=0;for(const n of cards)bytes+=(await fs.lstat(path.join(d.characters,n))).size;
  return {cards,bytes,index:await current()};
 }
 if(b.op==='history'){
  const log=await git('log','--format=%H%x09%aI%x09%s','--',manifest);
  return {log:log.split('\n').filter(Boolean).map(s=>s.split('\t')),index:await current()};
 }
 if(b.op==='png')return {card:cardData(Buffer.from(b.png,'base64'))};
 if(!valid(b.id))throw Error('版本无效');
 const m=JSON.parse(await git('cat-file','blob',b.id+':'+manifest));
 if(b.op==='star'){const now=await current();guard(json(b.label));now.stars[b.id]=String(b.label).slice(0,100);return commit(now,'收藏版本 '+b.id.slice(0,8))}
 if(b.op==='index'){
  if(b.delta){
   const parent=await git('rev-list','--parents','-1',b.id).then(x=>x.split(' ')[1]);
   let before={};
   if(parent&&await git('ls-tree',parent,'--',manifest))before=JSON.parse(await git('cat-file','blob',parent+':'+manifest)).items;
   m.changed=Object.keys(m.items).filter(k=>json(before[k])!==json(m.items[k]));
  }
  return m;
 }
 if(!Object.hasOwn(m.items,b.key))throw Error('版本没有该资源');
 const meta=m.items[b.key];
 if(['materialize','binary'].includes(b.op)&&['png','img'].includes(meta.ext)){
  const {stdout}=await run('git',['-C',root,'cat-file','blob',b.id+':'+file(b.key,meta.ext)],{encoding:'buffer',maxBuffer:64000000});
  if(hash(stdout)!==meta.binary)throw Error('附件校验失败');
  if(b.op==='materialize'){
   const dir=meta.ext==='png'?d.characters:d.avatars;
   if(meta.ext==='png')cardData(stdout);
   const ext=meta.ext==='png'?'png':String(b.key.split('/').pop()).split('.').pop().toLowerCase();
   if(!['png','jpg','jpeg','webp','gif'].includes(ext))throw Error('不支持附件格式');
   if(b.variant&&meta.ext==='img'){
    const name='TC-'+meta.binary.slice(0,12)+'-'+meta.digest.slice(0,12)+'.'+ext;
    try{await fs.writeFile(path.join(dir,name),stdout,{flag:'wx',mode:0o600})}catch(e){if(e.code!=='EEXIST'||hash(await local(dir,name))!==meta.binary)throw e}
    return {name};
   }
   for(const name of await fs.readdir(dir)){
    if(!localName(name)||!name.toLowerCase().endsWith('.'+ext))continue;
    const stat=await fs.lstat(path.join(dir,name));
    if(stat.isFile()&&stat.size===stdout.length&&hash(await local(dir,name))===meta.binary)return {name,reused:true};
   }
   const name='TC-'+meta.binary.slice(0,16)+'.'+ext;
   await fs.writeFile(path.join(dir,name),stdout,{flag:'wx',mode:0o600});return {name,reused:false};
  }
  return {base64:stdout.toString('base64')};
 }
 const raw=await git('cat-file','blob',b.id+':'+file(b.key));
 if(hash(raw+'\n')!==meta.digest)throw Error('校验失败');
 return {data:JSON.parse(raw)};
}
let queue=Promise.resolve(),lastError='';
function start(d){
 liveDirs=d;
 if(timer)return;
 let pending=false;
 timer=setInterval(()=>{
  if(pending)return;
  pending=true;
  queue=queue.then(tick).then(()=>{lastError=''}).catch(()=>{lastError='后台归档未完成，请检查分支、文件和磁盘空间'}).finally(()=>{pending=false});
 },60000);
 timer.unref?.();
}
export async function init(router){
 router.post('/action',(req,res)=>{
  const handle=process.env.CAPSULE_USER||'default-user';
  if(req.user?.profile?.handle!==handle)return res.status(403).json({error:'未授权的酒馆用户'});
  if(req.body?.op==='update'){
   if(updating)return res.status(409).json({error:'正在检查或安装更新，请稍候'});
   updating=true;
   return update(req.body).then(v=>res.json(v)).catch(e=>res.status(400).json({error:e.code?'无法读取插件安装文件':e.message.slice(0,120)})).finally(()=>{updating=false});
  }
  start(req.user.directories);
  queue=queue.then(()=>api(req.body,req.user.directories)).then(v=>res.json(v)).catch(e=>res.status(400).json({error:e.code||e.message.includes('git ')?'文件或 Git 操作失败，请检查仓库和文件权限':e.message.slice(0,120)}));
 });
}
