import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);
const repo='notyourlittlecheese/ST-Time-Capsule';
const files=['extension/core.mjs','extension/plan.mjs','extension/index.js','extension/style.css','extension/manifest.json','server/index.mjs','server/remote.mjs','server/update.mjs'];
const base=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const version=pack=>JSON.parse(pack['extension/manifest.json']).version;
const digest=data=>createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex');
async function request(url){
 const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!res.ok)throw Error('更新源响应 '+res.status+'，请稍后再试');
 return res;
}
export async function latest(installed,load=request){
 const api='https://api.github.com/repos/'+repo;
 const head=await (await load(api+'/commits/main')).json();
 if(!/^[a-f0-9]{40}$/.test(head.sha))throw Error('无效更新版本');
 const treeId=head.commit?.tree?.sha;
 if(!/^[a-f0-9]{40}$/.test(treeId))throw Error('更新提交缺少文件树编号');
 const tree=await (await load(api+'/git/trees/'+treeId+'?recursive=1')).json();
 if(tree.truncated||!Array.isArray(tree.tree))throw Error('GitHub 返回的文件列表不完整');
 if(tree.sha!==treeId)throw Error('更新文件树编号不匹配，已停止安装');
 const pack={};
 await Promise.all(files.map(async key=>{
  const row=tree.tree.find(r=>r.path===key);
  if(row?.type!=='blob'||row.mode!=='100644'||row.size>2000000)throw Error('安装清单变化，请使用终端更新');
  if(typeof installed?.[key]==='string'&&digest(Buffer.from(installed[key]))===row.sha){
   pack[key]=installed[key];return;
  }
  const data=Buffer.from(await (await load('https://raw.githubusercontent.com/'+repo+'/'+head.sha+'/'+key)).arrayBuffer());
  if(digest(data)!==row.sha)throw Error('下载校验失败');
  pack[key]=data.toString('utf8');
 }));
 return {pack,sha:head.sha,summary:head.commit.message.slice(0,300)};
}
export function updater(plugins=base,source=latest){
 const back=path.join(plugins,'time-capsule');
 const front=path.resolve(plugins,'../public/scripts/extensions/third-party/time-capsule');
 const target=k=>path.join(k.startsWith('server/')?back:front,path.basename(k));
 const backup=path.join(back,'.tc-previous.json');
 let staged;
 async function current(){
  const pack={};
  for(const k of files){
   if(!(await fs.lstat(target(k))).isFile())throw Error('安装文件异常');
   pack[k]=await fs.readFile(target(k),'utf8');
  }
  return pack;
 }
 async function write(dest,data){
  const tmp=dest+'.'+randomUUID()+'.tmp';
  try{await fs.writeFile(tmp,data,{flag:'wx',mode:0o600});await fs.rename(tmp,dest)}
  finally{await fs.rm(tmp,{force:true})}
 }
 return async b=>{
  const previous=await current();
  if(b.action==='check'||b.action==='rollback'){
   staged=null;
   const undo=b.action==='rollback';
   let next;
   if(undo){
    try{next={pack:JSON.parse(await fs.readFile(backup,'utf8')),summary:'回退到上次安装前的版本'}}
    catch{throw Error('尚无插件内更新的回退副本')}
   }else next=await source(previous);
   if(!files.every(k=>typeof next.pack[k]==='string'&&next.pack[k].length))throw Error('文件不完整');
   const to=version(next.pack);
   if(!/^\d+\.\d+\.\d+$/.test(to))throw Error('版本号无效');

   const changed=files.filter(k=>previous[k]!==next.pack[k]);
   const restart=changed.some(k=>k.startsWith('server/'));
   const ticket=randomUUID();
   staged={ticket,previous,changed,restart,pack:next.pack};
   return {from:version(previous),to,changed,restart,ticket,summary:next.summary,sha:next.sha};
  }
  if(b.action!=='apply'||!staged||b.ticket!==staged.ticket)throw Error('请重新检查更新');
  const job=staged;staged=null;
  if(!job.changed.length||files.some(k=>job.previous[k]!==previous[k]))throw Error('安装状态已变化，请重新检查');
  for(const k of job.changed.filter(k=>/\.m?js$/.test(k))){
   const tmp=path.join(back,'.check-'+randomUUID()+'.mjs');
   try{await fs.writeFile(tmp,job.pack[k],{flag:'wx'});await exec(process.execPath,['--check',tmp],{timeout:15000})}
   catch{throw Error('代码检查失败，未安装')}
   finally{await fs.rm(tmp,{force:true})}
  }
  await write(backup,JSON.stringify(previous));
  const done=[];
  try{
   for(const k of job.changed){await write(target(k),job.pack[k]);done.push(k)}
   const check=await current();
   if(files.some(k=>check[k]!==job.pack[k]))throw Error('写入校验失败');
  }catch{
   try{for(const k of done.reverse())await write(target(k),previous[k])}
   catch{throw Error('未完全回退，请用终端重装插件')}
   throw Error('安装失败，已恢复原文件');
  }
  return {version:version(job.pack),restart:job.restart};
 };
}
