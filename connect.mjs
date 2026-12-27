import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {credential,remember,verify,transfer,urlFor,Notice} from './server/remote.mjs';
const exec=promisify(execFile);
const run=async(bin,args,cwd)=>(await exec(bin,args,{cwd,timeout:180000,maxBuffer:32*1024*1024,env:{...process.env,GIT_TERMINAL_PROMPT:'0'}})).stdout.trimEnd();
const git=(cwd,...args)=>run('git',args,cwd);
const exists=async p=>{try{await fs.lstat(p);return true}catch(e){if(e.code==='ENOENT')return false;throw e}};
export async function joinHistory(dir,trial){
 if(!await exists(path.join(trial,'.git','HEAD')))return false;
 if(await git(trial,'status','--porcelain'))throw Error('试用仓库有未提交文件，已停止，原仓库保留。');
 if((await git(trial,'-c','core.quotePath=false','log','--format=','--name-only','HEAD')).split('\n').some(p=>p&&!p.startsWith('capsule/')))throw Error('试用历史含其他目录，未导入。');
 const tip=await git(trial,'rev-parse','HEAD');
 if(!await exists(path.join(trial,'capsule','index.json')))return false;
 const bundle=path.join(dir,'.git','tc-trial.bundle');
 await git(trial,'bundle','create',bundle,'HEAD');
 try{await git(dir,'bundle','unbundle',bundle)}finally{await fs.unlink(bundle)}
 if(tip!==await git(trial,'rev-parse','HEAD'))throw Error('试用历史有变化，请停止酒馆再接入。');
 const known=await git(dir,'branch','--contains',tip,'--list','main');
 if(known)return false;
 if(await exists(path.join(dir,'capsule')))throw Error('远端已有独立快照，请先核对两份历史，未覆盖。');
 await git(dir,'-c','user.name=ST Time Capsule','-c','user.email=capsule@localhost','merge','--allow-unrelated-histories','--no-edit','-m','接入本地时光胶囊历史',tip);
 if(await git(dir,'rev-parse','HEAD:capsule')!==await git(trial,'rev-parse','HEAD:capsule'))throw Error('本地快照校验失败');
 return true;
}
async function connect(){
 const slug=process.argv[2];
 const url=urlFor(slug);
 const home=os.homedir(),target=path.join(home,'.st-time-capsule'),trial=path.join(home,'.st-capsule-trial');
 const manual=process.argv[3]==='--stdin';
 let token='';
 if(manual){
  if(process.stdin.isTTY)throw new Notice('请用 bash connect-token.sh 输入令牌');
  for await(const piece of process.stdin)token+=piece;
  token=token.trim();
  if(!/^github_pat_[A-Za-z0-9_]+$/.test(token))throw new Notice('仅支持 GitHub 细粒度令牌');
 }else token=await credential();
 console.log('1/3 核验私库和账号权限…');
 await verify(slug,token);
 console.log('2/3 检查本机目录，首次接入将克隆私库…');
 if(await exists(target)){
  if(await git(target,'remote','get-url','origin')!==url||await git(target,'remote','get-url','--push','origin')!==url)throw Error('已存在不同的工作区，未覆盖。');
  if(await git(target,'branch','--show-current')!=='main'||await git(target,'status','--porcelain'))throw Error('正式工作区含未提交内容或不在 main，已停止。');
  if(await exists(path.join(trial,'capsule','index.json'))&&!await git(target,'branch','--contains',await git(trial,'rev-parse','HEAD'),'--list','main'))throw Error('已有正式库未包含当前试用历史，已停止。');
  await remember(target,manual?token:null);
  await fs.writeFile(path.join(target,'.git','tc-repository'),slug,{mode:0o600});
  console.log('已确认现有私库。使用原脚本启动酒馆即可。');return;
 }
 const dir=await fs.mkdtemp(path.join(home,'.tc-connect-'));
 try{
  await transfer(slug,token,['clone','--single-branch','--branch','main',url,dir],home,'克隆');
  console.log('3/3 校验并合并试用历史…');
  const remote=await git(dir,'rev-parse','HEAD');
  const imported=await joinHistory(dir,trial);
  await remember(dir,manual?token:null);
  await fs.writeFile(path.join(dir,'.git','tc-repository'),slug,{mode:0o600});
  await fs.writeFile(path.join(dir,'.git','tc-sync.json'),JSON.stringify({id:remote,time:Date.now()}));
  await fs.rename(dir,target);
  console.log('已接入 '+slug+'。'+(imported?'手机快照已合并到本地，尚未推送。':'私库已就绪。')+'重启后进入历史 → 仓库文件。');
 }catch(e){await remember(dir,null).catch(()=>{});console.error('连接未完成，临时目录保留在 '+dir);throw e}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))connect().catch(e=>{console.error(e.code?'连接失败，请检查 git、gh auth status、网络和已有工作区。':e.message);process.exitCode=1});
