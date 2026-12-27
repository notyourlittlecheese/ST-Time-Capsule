import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {homedir} from 'node:os';
const run=promisify(execFile);
export const info={id:'time-capsule',name:'时光胶囊',description:'Private local Git snapshots'};
const root=path.resolve(process.env.CAPSULE_DIR||path.join(homedir(),'.st-time-capsule'));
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
async function save(p,b){await fs.mkdir(path.dirname(p),{recursive:true});await fs.writeFile(p,b)}
async function ready(){
 if(!await read(path.join(root,'.git','HEAD')))throw Error('请按安装说明初始化本地仓库');
 if(await git('branch','--show-current')!=='main')throw Error('需要 main 分支');
}
const file=(key,ext='json')=>'capsule/objects/'+hash(key)+'.'+ext;
const manifest='capsule/index.json';
async function current(){return JSON.parse((await read(path.join(root,manifest)))?.toString()||'{"items":{},"stars":{},"folders":{}}')}
async function sync(){
 const slug=process.env.CAPSULE_REPO;
 if(!slug)return false;
 const token=process.env.CAPSULE_TOKEN||(await run('gh',['auth','token','--hostname','github.com'])).stdout.trim();
 if(!/^[\w.-]+\/[\w.-]+$/.test(slug))throw Error('仓库格式不正确');
 const url='https://github.com/'+slug+'.git';
 if(await git('remote','get-url','--push','origin')!==url)throw Error('远端地址不一致');
 const res=await fetch('https://api.github.com/repos/'+slug,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(12000)});
 const repo=await res.json();
 if(!res.ok||repo.private!==true||repo.full_name.toLowerCase()!==slug.toLowerCase())throw Error('未确认私有仓库');
 const auth=Buffer.from('x-access-token:'+token).toString('base64');
 await run('git',['-C',root,'push','origin','HEAD:refs/heads/main'],{env:{...process.env,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_COUNT:'1',GIT_CONFIG_KEY_0:'http.https://github.com/.extraheader',GIT_CONFIG_VALUE_0:'Authorization: Basic '+auth},timeout:90000});
 return true;
}
async function publish(){try{return {synced:await sync()}}catch{return {synced:false,warning:'远端验证或推送失败，请检查网络、权限和分支差异'}}}
async function commit(m,msg){
 await save(path.join(root,manifest),json(m));
 await git('add','--','capsule');
 const changed=!!await git('diff','--cached','--name-only','--','capsule');
 if(changed)await git('-c','user.name=ST Time Capsule','-c','user.email=capsule@localhost','commit','-m',msg,'--','capsule');
 return {changed,id:await git('rev-parse','HEAD'),...await publish()};
}
const localName=x=>typeof x==='string'&&x.length<256&&!/[\/\\\0]/.test(x)&&!['.','..',''].includes(x);
async function local(dir,name){
 if(!dir||!localName(name))throw Error('资源名无效');
 const p=path.join(dir,name);if(!(await fs.lstat(p)).isFile())throw Error('资源不可用');
 return fs.readFile(p);
}
export async function snapshot(body,dirs={}){
 const m=await current(),pending=[],names=[];
 guard(json(body.binding||{}));guard(String(body.note||''));
 for(const x of body.items||[]){
  if(typeof x.key!=='string'||!x.key.includes('/')||x.key.length>600||typeof x.name!=='string')throw Error('项目无效');
  let data=x.data,bin,ext;
  if(x.card){bin=await local(dirs.characters,x.card);data=cardData(bin);ext='png'}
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
  for(const row of reading(data))await save(path.join(folder,row.id+'.md'),row.text);
 }
 if(body.binding)m.folders[hash(body.binding.card)]=body.binding.folders;
 const note=String(body.note||'').slice(0,180);guard(note);
 return commit(m,(note||'备份')+' · '+names.length+' 项 '+names.join('、').slice(0,240));
}
async function api(b,d){
 await ready();
 if(b.op==='scan'){
  const cache=path.join(root,'.git','capsule-stamps.json');
  const prev=await read(cache),state=JSON.parse(prev?.toString()||'{}'),now=Date.now(),items=[];
  for(const name of await fs.readdir(d.characters)){
   if(!name.endsWith('.png'))continue;
   const st=await fs.lstat(path.join(d.characters,name));if(!st.isFile())continue;
   const stamp=st.size+'-'+st.mtimeMs,old=state[name];
   if(!old||old.stamp!==stamp)state[name]={stamp,first:old?.first||now,due:!prev?0:!old?now:Math.min(now+900000,(old.first||now)+3600000)};
   const r=state[name];
   if(r.due&&r.due<=now){items.push({card:name,key:'library/'+name,name:name.slice(0,-4)});r.first=r.due=0}
   if(!r.due)r.first=0;
  }
  const result=items.length?await snapshot({items,note:'自动归档角色卡'},d):{changed:false};
  await save(cache,json(state));return result;
 }
 if(b.op==='backup')return snapshot(b,d);
 if(b.op==='sync')return publish();
 if(b.op==='list')return {cards:(await fs.readdir(d.characters)).filter(s=>s.endsWith('.png')),index:await current()};
 if(b.op==='history'){
  const log=await git('log','--format=%H%x09%aI%x09%s','--',manifest);
  return {log:log.split('\n').filter(Boolean).map(s=>s.split('\t')),index:await current()};
 }
 if(b.op==='png')return {card:cardData(Buffer.from(b.png,'base64'))};
 if(!valid(b.id))throw Error('版本无效');
 const m=JSON.parse(await git('cat-file','blob',b.id+':'+manifest));
 if(b.op==='star'){const now=await current();guard(json(b.label));now.stars[b.id]=String(b.label).slice(0,100);return commit(now,'收藏版本 '+b.id.slice(0,8))}
 if(b.op==='index')return m;
 if(!Object.hasOwn(m.items,b.key))throw Error('版本没有该资源');
 const meta=m.items[b.key];
 if(b.op==='binary'&&['png','img'].includes(meta.ext)){
  const {stdout}=await run('git',['-C',root,'cat-file','blob',b.id+':'+file(b.key,meta.ext)],{encoding:'buffer',maxBuffer:64000000});
  if(hash(stdout)!==meta.binary)throw Error('附件校验失败');
  return {base64:stdout.toString('base64')};
 }
 const raw=await git('cat-file','blob',b.id+':'+file(b.key));
 if(hash(raw+'\n')!==meta.digest)throw Error('校验失败');
 return {data:JSON.parse(raw)};
}
let queue=Promise.resolve();
export async function init(router){
 router.post('/action',(req,res)=>{
  const handle=process.env.CAPSULE_USER||'default-user';
  if(req.user?.profile?.handle!==handle)return res.status(403).json({error:'未授权的酒馆用户'});
  queue=queue.then(()=>api(req.body,req.user.directories)).then(v=>res.json(v)).catch(e=>res.status(400).json({error:e.code||e.message.includes('git ')?'文件或 Git 操作失败，请检查仓库和文件权限':e.message.slice(0,120)}));
 });
}
