import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);
export class Notice extends Error {}
export function urlFor(slug){
 if(!/^[a-z0-9][a-z0-9-]*\/[\w.-]+$/i.test(slug)||/\/\.{1,2}$/.test(slug))throw new Notice('请指定 用户名/私库名');
 return 'https://github.com/'+slug+'.git';
}
const keyFile=root=>path.join(root,'.git','tc-access');
export async function remember(root,token){
 const dest=keyFile(root);
 if(!token){await fs.rm(dest,{force:true});return}
 const tmp=dest+'.'+process.pid;
 await fs.writeFile(tmp,token,{flag:'wx',mode:0o600});
 await fs.rename(tmp,dest);
}
export async function credential(root){
 if(root){
  const p=keyFile(root);
  const st=await fs.lstat(p).catch(e=>{if(e.code!=='ENOENT')throw e});
  if(st){
   if(!st.isFile()||(process.platform!=='win32'&&(st.mode&0o077)))throw new Notice('本机凭据权限异常，请重新接入');
   return (await fs.readFile(p,'utf8')).trim();
  }
 }
 if(process.env.CAPSULE_TOKEN)return process.env.CAPSULE_TOKEN;
 try{return (await exec('gh',['auth','token','--hostname','github.com'],{timeout:12000})).stdout.trim()}
 catch{throw new Notice('未取得 gh 登录凭据，可用 bash connect-token.sh 用户名/私库名')}
}
export async function verify(slug,token,request=fetch){
 urlFor(slug);
 if(!token||/[\s\x00-\x1f]/.test(token))throw new Notice('凭据为空或包含空白');
 let res,info;
 try{
  res=await request('https://api.github.com/repos/'+slug,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(20000)});
  if(res.ok)info=await res.json();
 }catch{throw new Notice('GitHub API 连接失败，请检查网络或代理')}
 if(!res.ok)throw new Notice('GitHub API '+res.status+' · '+({401:'凭据无效或已过期',403:'请检查仓库授权、组织审批或请求限额',404:'请检查仓库名和令牌的仓库范围'}[res.status]||'暂时无法核验私库'));
 if(info?.private!==true||info.full_name?.toLowerCase()!==slug.toLowerCase()||info.default_branch!=='main'||info.permissions?.push!==true)throw new Notice('需要同名、可写、默认分支为 main 的私库，未传输文件');
}
export async function transfer(slug,token,args,cwd,op){
 const url=urlFor(slug);
 const env={...process.env,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_COUNT:'3',
 GIT_CONFIG_KEY_0:'http.'+url+'.extraheader',GIT_CONFIG_VALUE_0:'Authorization: Basic '+Buffer.from('x-access-token:'+token).toString('base64'),
 GIT_CONFIG_KEY_1:'credential.helper',GIT_CONFIG_VALUE_1:'',
 GIT_CONFIG_KEY_2:'http.followRedirects',GIT_CONFIG_VALUE_2:'false'};
 try{await exec('git',args,{cwd,env,timeout:op==='克隆'?180000:90000})}
 catch(e){
  const detail=e.killed?'连接超时':/non-fast-forward|fetch first|rejected/i.test(e.stderr)?'远端有变化或拒绝写入，未强推':/403|401|Authentication failed|permission denied/i.test(e.stderr)?'检查令牌的 Contents 读写权限':'请检查网络、磁盘和仓库授权';
  throw new Notice(op+'失败 · '+detail);
 }
}
