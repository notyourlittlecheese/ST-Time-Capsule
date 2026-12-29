import {getChatCompletionPreset,getPresetApplicationPromise} from '../../../openai.js';
import {getThemeObject} from '../../../power-user.js';
import * as host from '../../../../script.js';
import {saveSettings} from '../../../../script.js';
import {chatGuard,restoreNotice,manualEditor,conflictInfo,undoScope,undoRows,checkRestore,kind,resource,entryMap,patchEntry,summary,mergeResources,helperSettings,nestedSettings,reconcileScripts} from './plan.mjs';
import {selected_world_info,world_info,updateWorldInfoSettings,getWorldInfoSettings} from '../../../world-info.js';
import {user_avatar,setUserAvatar,getUserAvatars} from '../../../personas.js';
import {clean,changes,merge,same,pick,selfCheck,safePreset,bundle,splitHints} from './core.mjs';
const ctx=()=>SillyTavern.getContext(),sc='sillytavern_self_check';
const config='tc-auto-v1';
async function api(op,fields={}){
 const controller=new AbortController();
 const timer=['storage','diagnostics','list','history'].includes(op)?setTimeout(()=>controller.abort(),12000):null;
 try{
  const response=await fetch('/api/plugins/time-capsule/action',{method:'POST',headers:ctx().getRequestHeaders(),body:JSON.stringify({op,...fields}),signal:controller.signal});
  const json=response.headers.get('content-type')?.includes('json');
  const x=json?await response.json():null;
  if(!response.ok||!json){
   const reason=response.status===404?'找不到服务端插件，请检查安装目录和 enableServerPlugins':response.status===403?'请刷新登录状态并检查酒馆用户权限':x?.error||'服务端未返回 JSON，请检查插件和登录状态';
   throw Error(op+' · HTTP '+response.status+' · '+reason);
  }
  if(op==='storage'&&typeof x?.ready!=='boolean')throw Error('服务端版本不匹配，请更新前后端并重启酒馆');
  return x;
 }catch(e){if(controller.signal.aborted)throw Error(op+' · 等待服务端超时，请稍后重试');throw e}
 finally{clearTimeout(timer)}
}
const panel=document.createElement('dialog');panel.onclose=()=>panel.querySelectorAll('.tc-reader').forEach(x=>x.remove());panel.id='tc-panel';
panel.innerHTML='<header><strong>时光胶囊 <small>0.6.5</small></strong><button>关闭</button></header><nav></nav><main></main><output aria-live="polite">本地历史 · Git 同步</output><footer></footer>';
document.body.append(panel);
const $=s=>panel.querySelector(s),main=$('main'),foot=$('footer');
$('header button').onclick=()=>panel.close();
const status=s=>$('output').textContent=s;
function el(tag,t='',parent=main,cls=''){const e=document.createElement(tag);e.className=cls;e.textContent=t;parent.append(e);return e}
function btn(t,fn,parent=foot,cls=''){const b=el('button',t,parent,cls);b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){status('未完成 · '+e.message)}finally{b.disabled=false}};return b}
function field(h,v='',p=main){const i=el('input','',p);i.placeholder=h;i.setAttribute('aria-label',h);i.value=v;return i}
function filePicker(label,accept,multiple=false,parent=main){
 const box=el('div','',parent,'tc-picker'),input=el('input','',box);
 input.type='file';input.accept=accept;input.multiple=multiple;input.hidden=true;
 const open=el('button',label,box,'go');open.type='button';open.onclick=()=>input.click();
 const tip=el('span','未选择文件',box);tip.setAttribute('aria-live','polite');
 input.onchange=()=>tip.textContent=[...input.files].map(f=>f.name).join('、')||'未选择文件';
 return input;
}
function check(t,on=true,p=main){const l=el('label',t,p),i=document.createElement('input');i.type='checkbox';i.checked=on;l.prepend(i);return i}
function reset(){main.replaceChildren();foot.replaceChildren();main.scrollTop=0}
const show=r=>{status((r.changed===false?'无新变化 · ':'')+(r.synced?'已同步到私有仓库':remoteConfigured?'仅保存在本地 · 未同步':'仅保存在本地')+(r.id?' · '+r.id.slice(0,8):'')+(r.warning&&r.warning!=='尚未设置远端'?' · '+r.warning:''));if(r.url){const a=el('a',' 查看提交',$('output'));a.href=r.url;a.target='_blank';a.rel='noopener noreferrer'}};
const identity=()=>JSON.stringify([ctx().characters[ctx().characterId]?.avatar,ctx().chatId,user_avatar]);
const role=()=>ctx().characters[ctx().characterId];
const preset=()=>{const c=ctx(),p=c.getPresetManager();return {key:'preset/'+c.mainApi,name:p.getSelectedPresetName(),data:safePreset(c.mainApi==='openai'?getChatCompletionPreset():p.getPresetSettings(p.getSelectedPresetName()))}};
function choices(){
 const c=ctx(),e=c.extensionSettings,u=c.powerUserSettings,ch=role(),items=[];
 const add=(key,name,data,extra={})=>items.push({key,name,data,...extra});
 if(c.getPresetManager())items.push(preset());
 add('model/main','正文模型与参数',clean({api:c.mainApi,model:c.mainApi==='openai'?c.getChatCompletionModel():c.textCompletionSettings?.model,...pick(c.chatCompletionSettings,['temp_openai','top_p_openai','top_k_openai','chat_completion_source','openai_max_tokens',...Object.keys(c.chatCompletionSettings||{}).filter(k=>k.endsWith('_model')&&typeof c.chatCompletionSettings[k]==='string'&&k.startsWith(c.chatCompletionSettings.chat_completion_source+'_'))])}));
 if(e[sc])add('self/check','自检 · 预设、资料与模型',selfCheck(e[sc]));
 if(e.regex)add('regex/global','全局正则',clean(e.regex));
 add('theme/current','主题与 CSS',getThemeObject(u.theme||'当前主题'));
 const scripts=helperSettings(e);
 if(scripts)add('scripts/global','酒馆助手脚本',scripts);
 const {world_info:ignored,...policy}=getWorldInfoSettings();
 add('policy/world','世界书触发参数',policy);
 const books=new Map();
 function book(name,scope){if(name)books.set(name,[...(books.get(name)||[]),scope])}
 selected_world_info.forEach(n=>book(n,'global'));
 book(c.chatMetadata?.world_info,'window');
 if(ch){
  add('card/'+ch.avatar,ch.name,null,{card:ch.avatar,optional:true});
  book(ch.data?.extensions?.world,'role');
  world_info.charLore?.find(x=>x.name===ch.avatar.replace(/\.png$/i,''))?.extraBooks?.forEach(n=>book(n,'role'));
 }
 if(user_avatar){
  add('user/'+user_avatar,c.name1,{name:c.name1,descriptor:pick(u.persona_descriptions?.[user_avatar],['title','position','depth','role','description','lorebook']),...pick(u,['persona_description','persona_description_position','persona_description_depth','persona_description_role','persona_description_lorebook'])},{avatar:user_avatar,optional:true});
  book(u.persona_description_lorebook,'user');
 }
 for(const [name,scopes] of books)add('world/'+name,name,null,{world:true,scopes,optional:!scopes.some(s=>['global','window'].includes(s))});
 return items;
}
async function collect(rows){
 const id=identity(),items=[];
 const omitted=choices().filter(x=>!rows.some(r=>r.key.replace(/^folder\/[^/]+\//,'')===x.key)).map(x=>pick(x,['key','name']));
 for(const r of rows){
  const x={...r};if(x.world){x.data=await ctx().loadWorldInfo(x.name);if(!x.data?.entries)throw Error('世界书不可用 '+x.name)}
  items.push(x);
 }
 if(id!==identity())throw Error('窗口已切换，请重试');
 items.push({key:'combo/current',name:'配置组合',data:{omitted,role:role()?.avatar,user:user_avatar,locked:ctx().chatMetadata?.persona===user_avatar,global:[...selected_world_info],resources:items.map(x=>pick(x,['key','name','scopes']))}});
 return items;
}
let pageToken=0,remoteConfigured=false;
function problem(page,e){
 reset();el('h3','暂时无法打开'+(Object.keys(pages).find(k=>pages[k]===page)||'页面'));
 el('p',e.message||String(e));el('p','如果刚更新过插件，请确认已重启酒馆服务，并刷新浏览器。');
 btn('重新连接',()=>navigate(page),main,'go');
 if(page===backup){
  el('h3','当前配置 · 只读');
  try{for(const row of choices())el('p',row.name)}catch(err){el('p','读取配置失败 · '+err.message)}
 }
 status('未连接 · 未执行写入');
}
async function navigate(page){
 const token=++pageToken;
 reset();el('p','正在读取配置…');status('正在连接本地服务…');
 try{await page()}catch(e){if(token===pageToken)problem(page,e)}
}
async function storage(page){
 const token=pageToken;
 let s;
 try{s=await api('storage')}catch(e){
  if(!e.message.includes('请按安装说明初始化本地仓库')&&!e.message.includes('版本不匹配'))throw e;
  throw Error('当前运行的是旧版服务端。请停止酒馆进程，重新安装前后端后再启动。');
 }
 if(token!==pageToken)return false;
 remoteConfigured=!!s.configured;
 status(s.configured?'已连接 · 已设置远端':'已连接 · 本地模式');
 if(s.ready)return true;
 reset();el('h3','设置本地仓库');
 el('p',s.folder);
 if(s.canInit){
  el('p','在手机上新建独立 Git 仓库。已有酒馆配置不会被修改，也不会上传到 GitHub。');
  btn('初始化本地仓库',async()=>{
   status('正在创建本地版本库…');await api('initialize');await navigate(page);
  },main,'go');
  status('等待初始化 · 只需操作一次');
 }else{
  el('p',s.configured?'已配置远端，请先把私库克隆到上面的目录。':'目录中已有其他文件，请检查目录。不会覆盖现有文件。');
  status('未找到可用的 Git 仓库');
 }
 btn('重新检查',()=>navigate(page));return false;
}
async function backup(){
 if(!await storage(backup))return;
 reset();const id=identity(),rows=choices(),selected=[];
 const heading=el('div','',main,'tc-heading');
 el('h3','备份范围',heading);const count=el('span','',heading,'tc-count');
 el('p','请先保存编辑器草稿。备份不包含聊天记录。',main,'tc-help');
 const groups=new Map();
 const scopes={global:'全局',window:'当前聊天',role:'角色',user:'人设'};
 const section=x=>x.world?'世界书':x.optional?'角色与人设':['theme','scripts','regex'].includes(kind(x.key))?'美化与脚本':'提示词与模型';
 for(const title of ['提示词与模型','世界书','角色与人设','美化与脚本']){
  const members=rows.filter(x=>section(x)===title);if(!members.length)continue;
  const group=el('section','',main,'tc-section');
  el('h4',title,group);
  for(const x of members)groups.set(x,group);
 }
 for(const x of rows){
  const group=groups.get(x),i=check('',!x.optional,group);
  const label=i.parentElement;el('span',x.name,label);
  const tag=x.world?[...new Set(x.scopes)].map(s=>scopes[s]||s).join(' / '):({preset:'预设',user:'人设',card:'角色卡'})[kind(x.key)];
  if(tag)el('small',tag,label,'tc-tag');
  selected.push([x,i]);
  if(x.card)i.onchange=()=>selected.forEach(([r,b])=>{if(r.optional)b.checked=i.checked});
 }
 const missingPlugins=[!rows.some(r=>r.key==='scripts/global')&&'助手脚本',!rows.some(r=>r.key==='self/check')&&'自检配置'].filter(Boolean);
 if(missingPlugins.length)el('p','未检测到 '+missingPlugins.join('、'),main,'tc-help');
 const scope=el('p','',main,'tc-help');
 const updateScope=()=>{const missing=selected.filter(([,i])=>!i.checked).map(([r])=>r.name);count.textContent='已选 '+(selected.length-missing.length)+' / '+selected.length;scope.textContent=missing.length?'不随组合恢复 · '+missing.join('、'):'已选择全部列出项'};
 for(const [,i] of selected)i.addEventListener('change',updateScope);updateScope();
 const folders=field('角色目录，多选用中文逗号分隔',role()?.name||'');if(!role())folders.style.setProperty('display','none','important');
 const note=field('写下这次为什么修改（可选）');
 const token=pageToken,list=await api('list',{indexOnly:true});
 if(token!==pageToken||!folders.isConnected)return;
 if(id!==identity())throw Error('当前窗口已变化，请重新打开备份页');
 const card=role()?.avatar;
 const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
 if(card&&globalThis.crypto?.subtle)folders.value=list.index.folders[await hash(card)]?.join('，')||folders.value;
 if(token!==pageToken||!folders.isConnected)return;
 const directories=[...new Set(Object.keys(list.index.items).filter(k=>k.startsWith('folder/')).map(k=>decodeURIComponent(k.split('/')[1])))];
 if(card){
  const box=el('details');el('summary','已有目录与重命名',box);
  for(const dir of directories){
   const selected=check(dir,folders.value.split('，').includes(dir),box);
   selected.onchange=()=>{const set=new Set(folders.value.split(/[,，]/).filter(Boolean));if(selected.checked)set.add(dir);else set.delete(dir);folders.value=[...set].join('，')};
   btn('重命名整个目录',async()=>{const to=prompt('所有内容一起迁移。仅另存请直接修改上面的输入框。',dir)?.trim();if(!to||to===dir)return;show(await api('rename',{rename:{from:dir,to}}));await backup()},box);
  }
 }
 const prepare=async()=>{
  if(id!==identity())throw Error('请重新打开备份页');
  const fresh=choices(),keys=selected.filter(([,i])=>i.checked).map(([r])=>r.key);
  const wanted=fresh.filter(r=>keys.includes(r.key));if(!keys.length||wanted.length!==keys.length)throw Error('检查选择或重新打开备份页');
  const dirs=[...new Set(folders.value.split(/[,，]/).map(x=>x.trim()).filter(Boolean))];
  const scoped=!!card&&wanted.some(x=>x.optional);if(scoped&&!dirs.length)throw Error('请填写角色目录');
  const rows=scoped?wanted.flatMap(x=>x.optional?dirs.map(d=>({...x,key:'folder/'+encodeURIComponent(d)+'/'+x.key})):x):wanted;
  const items=await collect(rows);
  if(id!==identity())throw Error('窗口已变化，请重新备份');
  return {items,note:note.value,binding:scoped?{card,folders:dirs}:undefined};
 };
 btn('查看差异',async()=>{
  const b=await prepare(),h=await api('history');if(token!==pageToken)return;
  main.querySelector('.tc-diff')?.remove();
  const view=el('section','',main,'tc-section tc-diff');el('h4','本次选择',view);view.scrollIntoView({block:'start'});
  for(const item of b.items){
   if(!view.isConnected)return;
   const old=h.index.items[item.key];
   if(!old){el('p','新增 · '+item.name,view);continue}
   if(!item.data){el('p',item.name+' · 归档时检查附件',view);continue}
   const prev=(await api('get',{id:h.log[0][0],key:item.key})).data;
   if(same(prev,item.data)){el('p','无变化 · '+item.name,view);continue}
   el('h3',item.name,view);diff(prev,item.data,view);
  }
 });
 btn('一键备份',async()=>{status('正在保存…');show(await api('backup',await prepare()))},foot,'go');
 const previous=$('output').textContent,info=await api('diagnostics');
 if(token!==pageToken||previous!==$('output').textContent)return;
 status((info.error||info.warning||'本地服务已连接')+(remoteConfigured?' · '+info.count+' 个待同步':' · 仅本地')+' · 可用 '+(info.free/1073741824).toFixed(1)+' GB'+(info.time?' · 上次同步 '+new Date(info.time).toLocaleString():'')+(info.due?' · 计划 '+new Date(info.due).toLocaleTimeString():''));

}
function download(name,data){
 const a=document.createElement('a');a.href=URL.createObjectURL(data instanceof Blob?data:new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function preview(data,parent=main){
 const c=data.data||data;
 for(const [i,t] of [c.first_mes,...(c.alternate_greetings||[])].entries()){
  if(!t)continue;el('h3','开场白 '+(i+1),parent);const p=el('pre',t,parent,'clip'),bar=el('div','',parent,'bar');p.style.webkitLineClamp=localStorage.getItem('tc-lines')||'4';
  btn('展开 / 折叠',()=>p.classList.toggle('clip'),bar);
  btn('全屏',()=>{
   const view=el('section','',panel,'tc-reader'),controls=el('div','',view,'bar'),text=el('pre',t,view);
   const all=[c.first_mes,...(c.alternate_greetings||[])];let index=i;
   const prefs=JSON.parse(localStorage.getItem('tc-reader')||'[17,1.8]');
   function layout(){text.style.fontSize=prefs[0]+'px';text.style.lineHeight=prefs[1];localStorage.setItem('tc-reader',JSON.stringify(prefs))}
   function move(n){index=(index+n+all.length)%all.length;text.textContent=all[index];text.scrollTop=0}
   btn('上一条',()=>move(-1),controls);btn('下一条',()=>move(1),controls);
   btn('字号',()=>{prefs[0]=prefs[0]>=23?15:prefs[0]+2;layout()},controls);
   btn('行距',()=>{prefs[1]=prefs[1]>=2.1?1.4:prefs[1]+0.2;layout()},controls);
   btn('关闭',()=>view.remove(),controls);layout();
  },bar);
  btn('渲染',()=>{const f=el('iframe','',parent);f.setAttribute('sandbox','');f.srcdoc='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; base-uri \'none\'; form-action \'none\'">'+t.replace(/<meta\b[^>]*>/gi,'')},bar);
 }
}
function readable(value,parent,cls=''){
 if(typeof value==='string'||value==null||typeof value!=='object'){
  el('pre',value===undefined?'（无此项）':value===''?'（空文本）':String(value),parent,cls);
  return;
 }
 if(!Object.keys(value).length){el('pre',JSON.stringify(value),parent,cls);return}
 const rows=Array.isArray(value)?value:value.prompts||Object.values(value.entries||{});
 if(Array.isArray(rows)&&rows.length){
  for(const [i,row] of rows.entries()){
   const box=el('details','',parent);
   el('summary',row?.comment||row?.name||row?.identifier||'第 '+(i+1)+' 项',box);
   readable(row,box,cls);
  }
 }else{
  const source=value.data?.name?value.data:value;
  let fields=parent;
  if(typeof source.content==='string'){
   if(source.disable===true||source.disabled===true||source.enabled===false)el('small','已停用',parent,'tc-help');
   readable(source.content,parent,cls);
   if(Object.keys(source).length>1){
    fields=el('details','',parent,'tc-params');el('summary','条目参数',fields);
   }
  }
  for(const [key,v] of Object.entries(source)){
   if(key==='content'&&typeof v==='string')continue;
   if(typeof v==='string'||v===null||typeof v!=='object'){
    el('strong',key,fields);readable(v,fields,cls);
   }else if(!Object.keys(v).length){
    el('pre',key+' · '+JSON.stringify(v),fields,cls);
   }else{
    const box=el('details','',fields);el('summary',key,box);
    box.ontoggle=()=>{if(box.open&&box.children.length===1)readable(v,box,cls)};
   }
  }
 }
 const raw=el('details','',parent);el('summary','查看原始 JSON',raw);
 raw.ontoggle=()=>{if(raw.open&&!raw.querySelector('pre'))el('pre',JSON.stringify(value,null,2),raw,cls)};
}
function diff(a,b,parent=main){
 const d=changes(a,b);el('h3',d.length+' 处差异 '+summary(a,b),parent);
 for(const x of d){const box=el('details','',parent);el('summary',x.path,box);el('strong','修改前',box);readable(x.old,box,'old');el('strong','修改后',box);readable(x.value,box,'new')}
}

function checkChat(){
 const visible=s=>[...document.querySelectorAll(s)].some(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden');
 const reason=chatGuard({
  generating:busyGenerating(),
  editing:visible('#chat .edit_textarea, #chat textarea.mes_edit_textarea'),
  draft:!!document.querySelector('#send_textarea')?.value?.length
 });
 if(reason)throw Error(reason);
}
async function applyRows(rows,combo,full){
 checkChat();
 const c=ctx(),pm=c.getPresetManager(),e=c.extensionSettings,u=c.powerUserSettings;
 const worlds=new Map(),byKind=k=>rows.filter(x=>kind(x.key)===k);
 for(const {key,name,data} of byKind('preset')){
  if(resource(key)!=='preset/'+c.mainApi)throw Error('请先切换对应 API');
  if(same(preset().data,data))continue;
  const match=pm.getAllPresets().find(n=>same(safePreset(pm.getCompletionPresetByName(n)||{}),data));
  if(match)await pm.selectPreset(pm.findPreset(match));
  else await pm.savePreset(name+' · '+Date.now(),data);
  if(c.mainApi==='openai')await getPresetApplicationPromise();
  if(!same(preset().data,data))throw Error('预设回读有差异');
 }
 for(const {name,data} of byKind('world')){
  let found;
  const names=c.getWorldInfoNames();
  for(const n of new Set([name,...names]))if(names.includes(n)&&same(await c.loadWorldInfo(n),data)){found=n;break}
  if(!found){
   found=name+' · '+Date.now();
   await c.saveWorldInfo(found,data,true);await c.updateWorldInfoList();
  }
  const res=await fetch('/api/worldinfo/get',{method:'POST',headers:c.getRequestHeaders(),body:JSON.stringify({name:found})});
  if(!res.ok||!same(await res.json(),data))throw Error('世界书落盘核验失败 '+name);
  worlds.set(name,found);
 }
 const selected=byKind('world').filter(x=>x.scopes?.includes('global'));
 const active=full?[...combo.global]:[...selected_world_info];
 for(const x of selected)if(!active.includes(x.name))active.push(x.name);
 if(selected.length||full||byKind('policy').length){
  const global=[...new Set(active.map(n=>worlds.get(n)||n))];
  world_info.globalSelect=global;updateWorldInfoSettings({...byKind('policy')[0]?.data},global);
 }
 for(const row of rows){
  const d=row.data;
  switch(kind(row.key)){
   case 'model':{
    if(d.api!==c.mainApi)throw Error('模型渠道不匹配');
    if(d.api==='openai'){
     const target=c.chatCompletionSettings;
     if(d.chat_completion_source!==target.chat_completion_source)throw Error('请先在本机选择匹配的模型渠道');
     Object.assign(target,pick(d,['temp_openai','top_p_openai','top_k_openai','openai_max_tokens',d.chat_completion_source+'_model']));
     if(d.model&&c.getChatCompletionModel()!==d.model)throw Error('请在本机匹配模型 '+d.model);
    }else if(d.model!==c.textCompletionSettings?.model)throw Error('请先手动匹配文本模型');
    break;
   }
   case 'self':{
    if(!e[sc])throw Error('自检扩展未加载');
    const old=e[sc].dualApi||{},next=d.dualApi||{};
    if(next.provider&&old.provider!==next.provider)throw Error('自检渠道不同，请先手动匹配');
    if(next.fallbacks?.some((x,i)=>x.id?!(old.fallbacks||[]).some(y=>y.id===x.id):old.fallbacks?.[i]?.provider!==x.provider))throw Error('自检候选渠道缺失');
    Object.assign(e[sc],nestedSettings(e[sc],d));break;
   }
   case 'regex':e.regex=structuredClone(d);break;
   case 'scripts':{
    const script=e.tavern_helper?.script;if(!script||!Array.isArray(d.scripts))throw Error('缺少匹配的酒馆助手');
    script.scripts=reconcileScripts(script.scripts,d.scripts);script.enabled=structuredClone(d.enabled);break;
   }
   case 'theme':Object.assign(u,pick(d,Object.keys(getThemeObject('')).filter(k=>k!=='name')));u.theme=d.name;break;
  }
 }
 const card=rows.find(r=>['card','library'].includes(kind(r.key)));
 if(card){
  const {name}=await api('materialize',{id:card.id,key:card.key});
  if(role()?.avatar!==name){
   await c.getCharacters();checkChat();const i=ctx().characters.findIndex(x=>x.avatar===name);
   if(i<0)throw Error('角色未加载');await ctx().selectCharacterById(i);
   if(role()?.avatar!==name)throw Error('未成功切换角色');
  }
 }
 const user=byKind('user')[0];
 if(user){
  const {name}=await api('materialize',{id:user.id,key:user.key});
  const v=user.data,descriptor={...v.descriptor,description:v.persona_description,position:v.persona_description_position,depth:v.persona_description_depth,role:v.persona_description_role,lorebook:worlds.get(v.persona_description_lorebook)||v.persona_description_lorebook};
  let target=name;
  if(u.personas[name]&&(u.personas[name]!==v.name||!same(pick(u.persona_descriptions[name],Object.keys(descriptor)),descriptor))){
   target=(await api('materialize',{id:user.id,key:user.key,variant:true})).name;
  }
  if(u.personas[target]&&(u.personas[target]!==v.name||!same(pick(u.persona_descriptions[target],Object.keys(descriptor)),descriptor)))throw Error('目标人设已修改，未覆盖');
  if(!u.personas[target]){u.personas[target]=v.name;u.persona_descriptions[target]={...descriptor,connections:[]}}
  await getUserAvatars(false);
  checkChat();await setUserAvatar(target);if(user_avatar!==target)throw Error('人设切换失败');
  if(combo?.locked||ctx().chatMetadata.persona){ctx().chatMetadata.persona=target;await ctx().saveMetadata()}
 }
 for(const w of byKind('world')){
  const name=worlds.get(w.name);
  if(w.scopes?.includes('window')){ctx().chatMetadata.world_info=name;await ctx().saveMetadata()}
  if(w.scopes?.includes('role')&&role()){
   const avatar=role().avatar.replace(/\.png$/i,'');
   const lore=world_info.charLore??=[];
   let line=lore.find(x=>x.name===avatar);
   if(!line){line={name:avatar,extraBooks:[]};lore.push(line)}
   line.extraBooks=(line.extraBooks||[]).map(n=>n===w.name?name:n);
   if(role().data?.extensions?.world!==name&&!line.extraBooks.includes(name))line.extraBooks.push(name);
  }
 }
 let confirmed=false;
 const event=ctx().eventTypes.SETTINGS_UPDATED,ack=()=>{confirmed=true};
 if(event)ctx().eventSource.on(event,ack);
 try{await saveSettings()}finally{if(event)ctx().eventSource.removeListener(event,ack)}
 if(event&&!confirmed)throw Error('酒馆未确认设置保存，请核对');

}
async function restore(rows,combo={},full=false,resetGlobals=full){
 checkChat();
 if(restoring)throw Error('已有恢复正在进行');
 const startIdentity=identity();
 if(!rows.length&&!resetGlobals)throw Error('请先选择恢复项目');
 const ids=checkRestore(rows,combo,full,ctx().mainApi);
 const scope=undoScope(rows,full);
 if(resetGlobals){scope.globals=true;if(!scope.types.includes('world'))scope.types.push('world');if(!scope.worldScopes.includes('global'))scope.worldScopes.push('global')}
 const missing=full&&combo.omitted?.length?'\n未包含 '+combo.omitted.map(r=>r.name).join('、')+'，这些项目不随组合恢复。':'';
 const live=choices();
 for(const r of rows){
  const k=kind(r.key);
  if(['self','scripts','regex'].includes(k)&&!live.some(x=>kind(x.key)===k))throw Error('当前缺少 '+r.name+'，无法创建对应的保护版本');
  if(k==='model'&&r.data.api==='openai'&&r.data.chat_completion_source!==ctx().chatCompletionSettings.chat_completion_source)throw Error('请先在本机选择匹配的模型渠道');
  if(['card','library','user'].includes(k))await api('binary',{id:r.id,key:r.key});
 }
 const risk=rows.some(r=>['scripts','regex','card','library','preset','theme'].includes(kind(r.key)));
 const text=rows.map(r=>r.name).join('、')||'全局世界书挂载列表';

 if(rows.some(r=>kind(r.key)==='world'&&r.scopes?.includes('role'))&&!ids.has('card')&&combo?.role!==role()?.avatar)throw Error('请切换到原角色或联选角色卡');

 if(resetGlobals&&!full&&!confirm('撤销会重置全局世界书挂载顺序，之后手动调整的挂载也会被替换。继续吗？'))return;
 const impact=restoreNotice(ids,rows.some(r=>r.scopes?.includes('window')));
 if(!confirm('恢复 '+text+'？'+(impact?'\n'+impact:'')+'\n先保护当前配置，找不到相同版本时会新建。'+missing+(risk?'\n包含脚本、正则或样式，请先确认来源可信。':'')+'\n请先保存编辑器草稿，操作中不要切换聊天。'))return;
 const original=identity();
 if(original!==startIdentity||restoring)throw Error('窗口或恢复状态已变化，请重试');
 restoring=true;clearTimeout(staging);
 try{
  const before=await collect(choices()),protection=await api('backup',{items:before,note:'恢复前保护'});
  if(!/^[0-9a-f]{40}$/.test(protection.id||''))throw Error('未取得保护版本，已停止恢复');
  if(!protection.synced&&!confirm('仅有本地保护版本 '+protection.id.slice(0,8)+'，仍离线继续？'))return;
  if(original!==identity())throw Error('窗口已改变，未执行恢复');
  checkChat();
  const rememberUndo=()=>localStorage.setItem('tc-undo-v2',JSON.stringify({id:protection.id,scope,context:identity()}));
  rememberUndo();
  localStorage.setItem('tc-last-protection',protection.id);
  try{
   await applyRows(rows,combo,resetGlobals);
   rememberUndo();
   const after=await api('backup',{items:await collect(choices()),note:'恢复 '+text});
   const reload=['theme','scripts','regex'].some(k=>ids.has(k));
   show(after);status($('output').textContent+(reload?' · 美化或脚本若未生效，可在聊天保存后刷新。':'')+' · 历史页可撤销');
  }catch(err){
   let result='请从历史中手动恢复';
   if(original===identity()){
    try{
     const old=undoRows(before.slice(0,-1),scope).map(x=>({...x,id:protection.id}));
     await applyRows(old,before.at(-1).data,scope.globals);result='已尝试恢复操作前版本，请核对';
    }catch{}
   }
   throw Error(err.message+' · '+result+' '+protection.id.slice(0,8));
  }
 }finally{restoring=false}
}
async function historical(id,combo){
 const rows=[],seen=new Set();
 for(const r of combo.resources||[]){
  const idKey=resource(r.key);if(seen.has(idKey))continue;seen.add(idKey);
  const data=(await api('get',{id,key:r.key})).data;
  rows.push({...r,id,data});
 }
 return rows;
}

const categories={presets:'预设',characters:'角色卡与角色世界书',worldbooks:'全局世界书',styles:'美化与脚本',regex:'全局正则'};
async function library(){
 const token=pageToken,{files=[]}=await api('library');if(token!==pageToken)return;
 reset();btn('返回历史',history);status('仓库文件 · '+files.length+' 份');
 const q=field('搜索名称或目录'),list=el('div');
 if(!files.length)el('p','当前仓库没有分类文件。连接私库后可在这里查看原版与个人版。');
 q.oninput=()=>{
  list.replaceChildren();
  for(const [dir,title] of Object.entries(categories)){
   const rows=files.filter(f=>(f.path.startsWith('worldbooks/characters/')?dir==='characters':f.path.startsWith(dir+'/'))&&f.path.toLowerCase().includes(q.value.trim().toLowerCase()));
   if(!rows.length)continue;
   el('h3',title+' · '+rows.length,list);
   for(const f of rows){
    const box=el('details','',list);el('summary',f.path.replace(/^worldbooks\/characters\//,'角色世界书/').replace(new RegExp('^'+dir+'/'),''),box);
    btn('查看内容',async()=>{
     const r=await api('resource',f);
     if(token!==pageToken||!box.isConnected)return;
     const name=f.path.split('/').pop();
     reset();btn('返回文件',library);el('h3',name);
     btn('下载',()=>download(name,r.png?new Blob([Uint8Array.from(atob(r.png),c=>c.charCodeAt(0))],{type:'image/png'}):r.data));
     if(r.png)preview(r.data);
     readable(r.data,main);
    },box);
   }
  }
 };q.oninput();
}
async function history(){
 if(!await storage(history))return;
 const token=pageToken,h=await api('history');if(token!==pageToken)return;reset();status(h.log.length+' 个历史提交');if(!h.log.length)el('p','还没有本地快照。请先到备份页创建第一份。');
 btn('仓库文件',library);
 const heading=el('div','',main,'tc-heading');el('h3','历史快照',heading);const matches=el('span',h.log.length+' 份',heading,'tc-count');
 const q=field('搜索日期、提交号、说明或收藏名');
 const date=field('目标时间');date.type='datetime-local';
 const compare=el('select');compare.setAttribute('aria-label','对照快照');el('option','与最新归档对比',compare).value='';
 const boxes=[],terms=[];
 const empty=el('p','没有匹配的快照',main,'tc-help');empty.hidden=true;
 q.oninput=()=>{const term=q.value.trim().toLowerCase();let n=0;boxes.forEach((box,i)=>{box.hidden=!terms[i].includes(term);if(!box.hidden)n++});matches.textContent=n+' 份';empty.hidden=!!n||!h.log.length};
 const brief=msg=>msg.replace(/(· \d+ 项) .+$/,'$1');
 for(const [id,when,msg] of h.log)el('option',new Date(when).toLocaleString()+' · '+brief(msg),compare).value=id;
 btn('定位日期',()=>{
  const i=h.log.findIndex(([,when])=>Date.parse(when)<=Date.parse(date.value));
  if(i<0)throw Error('未找到更早的快照');q.value='';q.oninput();const d=boxes[i];d.hidden=false;d.open=true;d.scrollIntoView();status('已定位 '+h.log[i][1]);
 });
 const undo=localStorage.getItem('tc-last-protection');
 if(undo)el('p','上次恢复前的配置 · '+undo.slice(0,8)+'。撤销只处理上次操作范围，不恢复聊天正文。',main,'tc-help');
 if(undo)btn('撤销恢复',async()=>{
  const info=JSON.parse(localStorage.getItem('tc-undo-v2')||'null');
  if(info?.id!==undo)throw Error('旧版保护记录缺少操作范围，请从历史手动选择 '+undo.slice(0,8));
  if(info.context!==identity())throw Error('角色、窗口或 User 已切换，请回原窗口撤销，或从历史手动恢复');
  const combo=(await api('get',{id:undo,key:'combo/current'})).data;
  const rows=undoRows(await historical(undo,combo),info.scope);
  await restore(rows,combo,info.scope.full,info.scope.globals);
 });
 for(const [id,date,msg] of h.log){
  const box=el('details','',main,'tc-record'),title=el('summary','',box);
  el('span',(h.index.stars[id]?'★ '+h.index.stars[id]+' · ':'')+brief(msg),title);
  el('small',new Date(date).toLocaleString()+'  ·  '+id.slice(0,8),title);
  if(msg!==brief(msg))el('p',msg.slice(brief(msg).length).trim(),box);
  boxes.push(box);
  terms.push((title.textContent+' '+date+' '+msg+' '+id).toLowerCase());
  const bar=el('div','',box,'bar');
  btn('收藏',async()=>{const label=prompt('收藏名，留空取消收藏',h.index.stars[id]||'');if(label!==null){await api('star',{id,label});await history()}},bar);
  btn('校验快照',async()=>{
   const m=await api('index',{id,delta:true});
   const combo=m.items['combo/current']?(await api('get',{id,key:'combo/current'})).data:null;
   const keys=combo?[...new Set(['combo/current',...combo.resources.map(x=>x.key),...(m.changed||[])])]:Object.keys(m.items);
   let n=0;
   for(const key of keys){
    const item=m.items[key];if(!item)throw Error('缺失资源 '+key);
    status('正在校验 '+(n+1)+' / '+keys.length+' · '+item.name);
    await api('get',{id,key});if(item.ext)await api('binary',{id,key});n++;
   }
   status('已存资源校验通过 · '+n+' 项'+(combo?.omitted?.length?' · 组合未选 '+combo.omitted.length+' 项':'')+' · 未改动当前配置');
  },bar);
  btn('打开版本',async()=>{
   const other=compare.value||h.log[0][0],otherIndex=await api('index',{id:other});
   const m=await api('index',{id,delta:true});reset();el('h3',brief(msg));const sel=[];
   const combo=m.items['combo/current']?(await api('get',{id,key:'combo/current'})).data:null;
   if(combo)el('p','组合 · '+(combo.role||'未选角色')+' / '+(combo.user||'无 User')+' · '+combo.resources.length+' 项。其余为仓库留存项。');
   if(combo?.omitted?.length)el('p','未随组合保存 · '+combo.omitted.map(r=>r.name).join('、'));
   const changed=new Set(m.changed||[]);
   const filter=field('搜索资源名称或路径'),only=check('只看本次新增或修改（'+changed.size+'）',false);
   const visible=[];filter.oninput=only.onchange=()=>{for(const [key,d] of visible)d.hidden=(only.checked&&!changed.has(key))||!(key+' '+m.items[key].name).toLowerCase().includes(filter.value.toLowerCase())};
   for(const [key,meta] of Object.entries(m.items).sort(([a],[b])=>Number(changed.has(b))-Number(changed.has(a)))){
    const ref=combo?.resources?.find(x=>x.key===key);
    const k=kind(key);
    const row=el('div'),d=el('details','',row);visible.push([key,row]);el('summary',(changed.has(key)?'本次 · ':'')+meta.name+' · '+key,d);
    const get=async()=> (await api('get',{id,key})).data;
    const actions=el('div','',d,'bar');
    btn('下载',async()=>download(meta.name+'.json',await get()),actions);
    if(key.startsWith('style-pack/'))btn('应用组合',async()=>{
     const pack=await get(),rows=[];
     for(const r of pack.resources){
      if(r.kind==='script'){
       const tree=helperSettings(ctx().extensionSettings);if(!tree)throw Error('未检测到酒馆助手');
       const i=tree.scripts.findIndex(x=>x.id===r.data.id);
       if(i<0)tree.scripts.push(r.data);else tree.scripts[i]=r.data;
       rows.push({key:'scripts/global',name:r.name,data:tree});
      }else rows.push({key:r.kind+'/pack',name:r.name,data:r.data});
     }
     await restore(rows);
    },actions);
    if(key.startsWith('style-pack/'))btn('取出配套文件',async()=>{
     const pack=await get();
     for(const r of pack.resources)btn('下载 '+r.kind,()=>download(r.name,r.data),d);
    },actions);
    if(meta.ext)btn('原附件',async()=>download(meta.name+'.'+meta.ext,new Blob([Uint8Array.from(atob((await api('binary',{id,key})).base64),c=>c.charCodeAt(0))])),actions);
    btn('查看',async()=>{const data=await get();preview(data);readable(data,d)},actions);
    if(otherIndex.items[key])btn('对比',async()=>{const a=await get(),b=(await api('get',{id:other,key})).data;el('h3',meta.name+' · 选定版本 → 对照版');diff(a,b);main.lastElementChild?.scrollIntoView()},actions);
    if(k==='saved-preset'&&key.split('/')[1]===ctx().mainApi)btn('恢复预设',async()=>restore([{key:'preset/'+ctx().mainApi,name:meta.name,data:await get(),id}]),actions);
    if(['preset','world','regex','model','self','theme','scripts','policy','card','library','user'].includes(k)){
     const i=check('恢复 '+meta.name+(ref?'':'（留存）'),false,row);
     sel.push({i,get,key,name:meta.name,scopes:ref?.scopes||[],id});
     if(['world','regex','preset'].includes(k))btn('按条目',async()=>{
      const old=await get(),picker=el('select','',d);
      for(const row of entryMap(old))el('option',row.name,picker).value=row.id;
      btn('仅取回此条',async()=>{
       const live=k==='world'?await ctx().loadWorldInfo(meta.name):k==='regex'?ctx().extensionSettings.regex:preset().data;
       if(!live)throw Error('当前找不到对应资源');
       await restore([{id,key,name:meta.name,scopes:ref?.scopes||[],data:patchEntry(live,old,picker.value)}],combo);
      },d);
     },actions);
    }
   }
   btn('返回',history);
   if(combo)btn('恢复组合',async()=>restore(await historical(id,combo),combo,true));
   btn('恢复所选',async()=>restore(await Promise.all(sel.filter(x=>x.i.checked).map(async x=>({...x,data:await x.get()}))),combo),foot,'go');
  },bar);
 }
}

async function readInput(f){
 if(!f)throw Error('请选择文件');
 if(!/\.png$/i.test(f.name))return {data:JSON.parse(await f.text())};
 const png=await new Promise((resolve,reject)=>{const r=new FileReader();r.onerror=reject;r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(f)});
 return {png,data:(await api('png',{png})).card};
}
async function author(){
 if(!await storage(author))return;
 reset();el('h3','合并作者更新');el('p','选好三个版本，逐项核对差异。缺少旧版时只能对比。',main,'tc-help');
 const token=pageToken,h=await api('history');if(token!==pageToken)return;const saved=el('select');el('option','已归档的作者旧版',saved).value='';
 for(const [key,m] of Object.entries(h.index.items))if(key.startsWith('author/'))el('option',m.name,saved).value=key;
 saved.hidden=saved.options.length===1;saved.setAttribute('aria-label','已归档的作者旧版');
 const label=field('系列名（可选，用于关联后续更新）');
 saved.onchange=()=>label.value=h.index.items[saved.value]?.name||'';
 const {files:catalog=[]}=await api('library');if(token!==pageToken)return;
 const picks=[];
 const stored=Object.entries(h.index.items).filter(([k])=>['merged','previous','base','author','preset','world','card','library','regex','saved-preset'].includes(kind(k)));
 const inputs=['作者旧版','我的版本','作者新版'].map((t,i)=>{
 const group=el('section','',main,'tc-section tc-source');
 const header=el('h4','',group);el('span','ABC'[i],header,'tc-letter');el('span',t,header);
 el('small',['共同原版，可批量归档','已修改的内容','准备更新的内容'][i],header);
 const pick=el('select','',group);pick.setAttribute('aria-label',t);picks.push(pick);pick.hidden=!catalog.length&&!stored.length;
 el('option','从仓库选择',pick).value='';
 for(const f of catalog)el('option',f.path,pick).value=f.path;
 for(const [key,m] of stored)el('option','本机 · '+m.name+' · '+key,pick).value=':'+key;
 const input=filePicker(['选择旧版','选择个人版','选择新版'][i],'.json,.png',i===0,group);
 pick.onchange=()=>{if(pick.value){input.value='';input.onchange();if(!i)saved.value=''}};
 input.addEventListener('change',()=>{if(input.files.length){pick.value='';if(!i)saved.value=''}});
 return input});
 saved.addEventListener('change',()=>{if(saved.value){picks[0].value='';inputs[0].value='';inputs[0].onchange()}});
 const chosen=i=>{
  const value=picks[i].value;
  if(value.startsWith(':'))return {key:value.slice(1),path:h.index.items[value.slice(1)].name};
  return catalog.find(f=>f.path===value);
 };
 const getInput=async i=>{
  const f=chosen(i);
  if(!f)return inputs[i].files[0]?readInput(inputs[i].files[0]):null;
  if(!f.key)return api('resource',f);
  const ref={id:h.log[0][0],key:f.key};
  const {data}=await api('get',ref);
  return h.index.items[f.key].ext==='png'?{data,png:(await api('binary',ref)).base64}:{data};
 };
 btn('归档旧版',async()=>{
  const files=[...inputs[0].files];if(!files.length&&!chosen(0))throw Error('请先选原版');
  const items=[];
  if(chosen(0)){const name=label.value.trim()||chosen(0).path.split('/').pop();items.push({key:'author/'+name,name,...await getInput(0)})}
  for(const f of files){const name=files.length===1&&label.value.trim()||f.name;items.push({key:'author/'+name,name,...await readInput(f)})}
  if(new Set(items.map(x=>x.key)).size!==items.length)throw Error('批量导入含同名文件，请拆开并填写系列名');
  if(items.some(x=>h.index.items[x.key])&&!confirm('已有同名原版，保存为更新版本？'))return;
  show(await api('backup',{items,note:'导入作者原版'}));preview(items[0].data);
 });
 const localDraft=async(action,fields={})=>api('mergeDraft',{action,...fields});
 const resumeBox=el('details');el('summary','本机合并草稿',resumeBox);
 const savedList=el('div','',resumeBox);
 const listDrafts=async()=>{
  const {drafts=[]}=await localDraft('list');savedList.replaceChildren();
  if(!drafts.length)el('p','暂无草稿。核对冲突时可暂存，稍后继续。',savedList);
  for(const id of drafts){
   const when=new Date(Number(id.slice(0,13))).toLocaleString();
   el('p',when,savedList);
   const line=el('div','',savedList,'bar');
   btn('继续核对',async()=>{
    const draft=await localDraft('open',{id});
    if(token!==pageToken)return;
    if(!confirm('继续核对「'+draft.name+'」？将使用暂存时的三份文件，不会载入此后更新。'))return;
    startReview(draft.a,draft.b,draft.c,draft.name,draft.prior,draft.answers);
   },line,'go');
   btn('删除草稿',async()=>{if(confirm('删除 '+when+' 的本机草稿？')){await localDraft('remove',{id});await listDrafts()}},line);
  }
 };
 resumeBox.ontoggle=()=>{if(resumeBox.open)listDrafts().catch(e=>status(e.message))};
 btn('比较与合并',async()=>{
  if(inputs[0].files.length>1)throw Error('比较时请选择一个共同原版');
  let [a,b,c]=await Promise.all([0,1,2].map(getInput));if(!b||!c)throw Error('请提供个人版和作者新版');
  const read=async key=>(await api('get',{id:h.log[0][0],key})).data;
  if(!a&&saved.value)a={data:await read(saved.value)};
  const name=label.value.trim()||inputs[0].files[0]?.name||chosen(0)?.path.split('/').pop()||inputs[1].files[0]?.name||chosen(1).path.split('/').pop();
  const mk='mapping/'+name,prior=h.index.items[mk]?await read(mk):{};
  if(token!==pageToken)return;
  startReview(a,b,c,name,prior);
 },foot,'go');
 function startReview(a,b,c,name,prior,answers){
  const mk='mapping/'+name;
  const baseDigest=prior.baseDigest??h.index.items['author/'+name]?.digest??'';
  reset();btn('返回',author);el('h3',name);
  if(!a){status('缺少共同原版 · 仅展示差异');preview(c.data);diff(b.data,c.data);return}
  const types=[a,b,c].map(v=>v.data.data?.name?'card':v.data.entries&&!Array.isArray(v.data)?'world':v.data.prompts?'preset':'other');
  if(new Set(types).size!==1){
   if(types.includes('world')&&types.every(t=>['card','world'].includes(t))){
    for(const v of [a,b,c])if(v.data.data?.character_book){
     const entries=ctx().convertCharacterBook(structuredClone(v.data.data.character_book))?.entries;
     if(!entries)throw Error('请先导出独立世界书');v.data={entries};delete v.png;
    }
    if(![a,b,c].every(x=>x.data.entries&&!Array.isArray(x.data)))throw Error('卡片缺少内嵌世界书，请提供独立世界书');
   }else throw Error('资源类型不同，请重新选择');
  }
  const hints=splitHints(a.data,b.data),links={...prior.links},keep=new Set(prior.keep||[]);
  const left=Object.entries(a.data.entries||{}),right=Object.entries(b.data.entries||{});
  if(left.length){
   el('p','拆分或合并时为作者条目填写个人条目编号，多个用逗号分隔。留空按原编号比较。');
   const keymap=el('details');el('summary','查看个人条目编号',keymap);el('pre',right.map(([k,v])=>k+'  '+v.comment).join('\n'),keymap);
   for(const [k,v] of left){
    const hint=hints.find(x=>x.title===v.comment);
    const suggested=right.filter(([,r])=>hint?.targets.includes(r.comment)).map(([id])=>id);
    const box=el('details');box.open=!!hint;el('summary',k+' · '+v.comment+(hint?' · 疑似拆分':''),box);
    const f=field('目标编号',links[k]?.join(',')||'',box);
    if(suggested.length)btn('采用建议 '+suggested.join(','),()=>{f.value=suggested.join(',');f.oninput()},box);
    f.oninput=()=>links[k]=[...new Set(f.value.split(/[,，]/).map(x=>x.trim()).filter(Boolean))];
   }
  }
  const bar=el('div','',main,'bar');
  btn('查看作者改动',()=>diff(a.data,c.data),bar);btn('阅读开场白',()=>preview(c.data),bar);
  const review=()=>{
   for(const list of Object.values(links))if(list.some(k=>!Object.hasOwn(b.data.entries||{},k)))throw Error('请核对目标编号');
   reset();btn('返回',author);
   const conflicts=new Map(),groups={};
   const draftBar=el('div','',main,'bar');
   btn('暂存进度',async()=>{
    const answers=Object.fromEntries([...conflicts].map(([p,x])=>[p,{mode:x.select.selectedIndex,value:x.edit.value,persist:x.persist.checked}]));
    const {id}=await localDraft('save',{value:{name,a,b,c,prior:{links,keep:[...keep],baseDigest},answers}});
    if(!id)throw Error('请升级服务端后再暂存');
    status('已暂存至本机 · 合并 → 本机合并草稿可继续，不上传 GitHub');
   },draftBar);
   el('h3','核对合并内容');
   el('p',name,main,'tc-series');
   const meter=el('div','',main,'tc-meter');
   for(const [id,title,hint] of [
    ['text','正文','逐条选择保留我的、采用作者或手动编辑。'],
    ['config','功能配置','可能影响触发方式、顺序或脚本，请核对后再归档。'],
    ['meta','版本与附加信息','默认保留我的版本。展开可核对标签、版本号和附加标识。']
   ]){
    const area=el('details','',main,'tc-group tc-'+id);
    const head=el('summary',title,area),count=el('span','',head);
    el('p',hint,area,'tc-help');area.open=id==='text';area.hidden=true;
    groups[id]={area,count,n:0};
   }
   mergeResources(a.data,b.data,c.data,(p,old,mine,theirs)=>{
    const {group,title}=conflictInfo(p,b.data,c.data,a.data);
    const g=groups[group];g.area.hidden=false;g.count.textContent=String(++g.n);
    const card=el('article','',g.area,'tc-conflict');
    el('h3',title,card);
    const editor=manualEditor(p,old,mine,theirs),plain=editor.text;
    const split=p.startsWith('拆分/');
    const opts=split?['保留我的','手动合并']:['保留我的','采用作者','手动编辑'];
    const modes=el('div','',card,'tc-modes');
    modes.setAttribute('role','group');modes.setAttribute('aria-label',title+'的处理方式');
    const select={selectedIndex:0};
    const buttons=opts.map((t,i)=>btn(t,()=>{
     select.selectedIndex=i;refresh();updateMeter();
    },modes));
    const hint=el('p','',card,'tc-help');
    const edit=el('textarea','',card);edit.value=editor.value;edit.rows=7;
    edit.setAttribute('aria-label',plain?'手动编辑正文':'手动编辑 JSON');
    const shown=el('div','',card,'tc-chosen');
    const expand=btn('展开全文',()=>{const clipped=shown.classList.toggle('tc-short');expand.textContent=clipped?'展开全文':'收起全文'},card,'tc-expand');
    const refresh=()=>{
     const manual=select.selectedIndex===opts.length-1;
     buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===select.selectedIndex)));
     edit.hidden=!manual;shown.hidden=manual;shown.replaceChildren();
     const value=select.selectedIndex===0?mine:theirs;
     card.dataset.choice=manual?'edit':select.selectedIndex===0?'mine':'author';
     const body=typeof value==='string'?value:value?.content;
     hint.textContent=split?'该条已拆分，需手动分配作者改动。':manual?editor.hint:theirs===undefined?'作者新版没有此项，采用作者会移除该项。':mine===undefined?'个人版没有此项，保留我的将不加入此项。':'';
     hint.hidden=!hint.textContent;
     expand.hidden=manual||typeof body!=='string'||(body.length<100&&body.split('\n').length<5);
     shown.classList.toggle('tc-short',!expand.hidden);expand.textContent='展开全文';
     if(!manual)readable(value,shown);
    };
    const answer=answers&&Object.hasOwn(answers,p)?answers[p]:null;
    if(answer&&opts[answer.mode]){select.selectedIndex=answer.mode;edit.value=answer.value}
    refresh();
    const d=el('details','',card);el('summary','对照三个版本',d);
    el('p',p,d,'tc-help');
    for(const [label,v] of [['A · 共同原版',old],['B · 我的版本',mine],['C · 作者新版',theirs]]){
     const pane=el('div','',d,'tc-variant');el('strong',label,pane);
     if(/\/(first_mes|alternate_greetings\/\d+)$/.test(p)&&typeof v==='string'&&v)preview({first_mes:v},pane);
     else readable(v,pane);
    }
    if(plain){const raw=el('details','',d);el('summary','查看原始 JSON',raw);el('pre',JSON.stringify({old,mine,theirs},null,2),raw)}
    const persist=check('后续优先保留我的修改',answer?.persist??keep.has(p),card);
    conflicts.set(p,{select,edit,persist,editor,card,title});return mine;
   },links);
   if(!groups.text.n){
    const first=Object.values(groups).find(g=>g.n);
    if(first&&first!==groups.meta)first.area.open=true;
   }
   const updateMeter=()=>{
    const choices=[...conflicts.values()].map(x=>x.card.dataset.choice);
    meter.replaceChildren();
    for(const [k,t] of [['mine','我的'],['author','作者'],['edit','手动']])el('span',t+' '+choices.filter(x=>x===k).length,meter,'tc-'+k);
   };

   updateMeter();meter.hidden=!conflicts.size;
   if(!conflicts.size)el('p','没有冲突，可以直接预览自动合并的内容。');
   const result=()=>mergeResources(a.data,b.data,c.data,(p,old,mine,theirs)=>{
    const {select,edit,persist,editor,card,title}=conflicts.get(p);if(persist.checked)keep.add(p);else keep.delete(p);
    if(select.selectedIndex===0)return mine;
    if(select.selectedIndex===1&&!p.startsWith('拆分/'))return theirs;
    try{return editor.read(edit.value)}
    catch{
     card.closest('.tc-group').open=true;
     edit.focus();card.scrollIntoView({block:'center'});
     throw Error(title+' 的 JSON 格式或类型不正确，请检查括号和引号，或切回原版本。');
    }
   },links);
   status('正文 '+groups.text.n+' · 功能配置 '+groups.config.n+' · 附加信息 '+groups.meta.n);
   const output=el('div','',main);
   btn('预览结果',()=>{
    const merged=result();output.replaceChildren();
    const start=el('h3','预览 · 我的版本 → 合并稿',output);
    diff(b.data,merged,output);start.scrollIntoView({block:'start'});
   });
   btn('下载草稿',()=>download(name+'-草稿.json',result()),draftBar);
   btn('确认归档',async()=>{
    const data=result();
    const fresh=await api('history');
    if((fresh.index.items['author/'+name]?.digest||'')!==baseDigest)throw Error('作者基准已更新，请先下载草稿，重新核对新版');
    if(!confirm('保存个人旧版、合并稿及关联，并将作者新版设为下次基准？不会改动酒馆。'))return;
    const r=await api('backup',{note:'合并作者更新 '+name,items:[
     {key:'base/'+name,name,...a},{key:'previous/'+name,name,...b},{key:'merged/'+name,name,data},
     {key:'author/'+name,name,...c},{key:mk,name,data:{links,keep:[...keep]}}
    ]});show(r);download(name+'-合并稿.json',data);
   },foot,'go');
  };
  btn('核对冲突',review);
  if(answers)review();
 }
}
async function settings(){
 if(!await storage(settings))return;
 const token=pageToken,list=await api('list');if(token!==pageToken)return;reset();
 const updates=el('details','',main,'tc-record');const versionInfo=el('summary','',updates);el('span','版本与更新',versionInfo);el('small','检查新版本或回退到上一版',versionInfo);
 el('p','只更新插件文件，不自动重启或刷新。检查更新会访问插件的公开 GitHub 仓库。',updates,'tc-help');
 const toolbar=el('div','',updates,'bar'),report=el('div','',updates);
 const inspect=async action=>{
  report.replaceChildren();status('检查插件文件…');
  const v=await api('update',{action});
  if(!report.isConnected)return;
  if(!v.changed.length){status('已是当前版本 · '+v.to);return}
  el('strong',v.from+' → '+v.to,report);el('p',v.summary,report);
  const note=v.restart?'下次重启酒馆并刷新页面后生效':'下次刷新页面后生效';
  el('p',note+'。请等聊天保存后再操作。',report);
  const details=el('details','',report);el('summary',v.changed.length+' 个文件有变化',details);
  el('pre',v.changed.join('\n'),details);
  const apply=btn(action==='rollback'?'确认回退':'安装更新',async()=>{
   checkChat();
   if(!confirm('安装时光胶囊 '+v.to+'？仅在信任插件来源时继续。'+note+'。'))return;
   const result=await api('update',{action:'apply',ticket:v.ticket});
   apply.remove();status('已写入 '+result.version+' · '+note+'，可以稍后操作');
  },report,'go');
  status('已检查，等待确认');
 };
 btn('检查更新',()=>inspect('check'),toolbar);
 btn('回退上一版',()=>inspect('rollback'),toolbar);
 el('h3','开场白折叠行数');const lines=el('select');for(const n of [3,4,5])el('option',String(n),lines);lines.value=localStorage.getItem('tc-lines')||'4';lines.onchange=()=>localStorage.setItem('tc-lines',lines.value);
 el('h3','配套美化归档');
 el('p','同时选择主题和脚本 JSON，可附加一份正则。只保存文件，不执行脚本。',main,'tc-help');
 const packName=field('组合名称'),files=filePicker('选择配套文件','.json',true);
 btn('保存组合',async()=>{
  const name=packName.value.trim();if(!name)throw Error('请填写组合名称');
  const data=bundle(await Promise.all([...files.files].map(async f=>({name:f.name,data:JSON.parse((await f.text()).replace(/^\uFEFF/,''))}))));
  show(await api('backup',{items:[{key:'style-pack/'+name,name,data}],note:'归档配套美化'}));
 },main);
 const info=await api('diagnostics');
 if(token!==pageToken)return;
 if(remoteConfigured){
  el('h3','GitHub 同步');
  el('p',info.count+' 个待同步'+(info.time?' · 上次同步 '+new Date(info.time).toLocaleString():''));
  if(info.warning)el('p',info.warning);
  const retry=check('推送失败后自动重试',info.retry);
  retry.onchange=async()=>{
   try{
    const r=await api('retryPolicy',{enabled:retry.checked});
    retry.checked=r.retry;
    status(r.retry?'已开启自动重试':'已关闭后台重试，仍可手动同步');
   }catch(e){retry.checked=!retry.checked;status(e.message)}
  };
  el('p','仅在酒馆服务运行时重试失败的推送。间隔逐步增加至 30 分钟，不会强推。',main,'tc-help');
  if(info.next)el('p','预计重试 · '+new Date(info.next).toLocaleString());
 }
 if(info.pendingCards)el('p','等待归档的角色卡 · '+info.pendingCards+' 张');
 if(info.failed?.length)el('p','读取失败，稍后重试 · '+info.failed.join('、'));
 el('h3','自动备份');
 const auto=check('自动归档新卡、角色变更与已保存配置',info.enabled);
 const intercept=check('额外保护 · 覆盖或删除前备份',localStorage.getItem('tc-intercept-v1')==='yes');
 intercept.disabled=!auto.checked;
 intercept.onchange=()=>{
  localStorage.setItem('tc-intercept-v1',intercept.checked?'yes':'no');
  status(intercept.checked?'下次打开页面生效，聊天时无需刷新':'已停止拦截后续操作');
 };
 el('p','默认不接管网络请求。额外保护会包装浏览器 fetch，和后台生成扩展共用时建议关闭。关闭后仍按分钟扫描新卡，覆盖或删除前请手动备份。',main,'tc-help');
 auto.onchange=async()=>{try{
  if(!auto.checked&&!confirm('关闭时会先保存并尝试同步排队中的配置，继续吗？')){auto.checked=true;return}
  const enabled=auto.checked;auto.disabled=true;
  try{await api('auto',{enabled});localStorage.setItem(config,enabled?'yes':'no')}
  catch(e){auto.checked=!enabled;throw e}
  finally{auto.disabled=false}
  intercept.disabled=!auto.checked;
  if(auto.checked){await api('scan');dirty()}
 }catch(e){status(e.message)}};
 el('p','首次扫描只建立基准。服务端每分钟检查角色卡，已保存的配置由前端送入本地队列。停改 15 分钟归档，持续编辑约 60 分钟归档。',main,'tc-help');
 el('h3','批量归档 · '+list.cards.length+' 张 · 约 '+((list.bytes||0)/1048576).toFixed(1)+' MB');
 const filter=field('搜索角色卡');const all=check('全选当前结果',false);
 const cards=list.cards.map(name=>[name,check(name,false)]);
 const updateCards=()=>{
  const visible=cards.filter(([,i])=>!i.parentElement.hidden),checked=visible.filter(([,i])=>i.checked).length;
  all.checked=!!checked&&visible.length===checked;all.indeterminate=checked>0&&!all.checked;all.disabled=!visible.length;
  const total=cards.filter(([,i])=>i.checked).length;
  archive.textContent=total?'归档所选 ('+total+')':'归档所选';
  archive.title='包含搜索范围外已勾选的 '+(total-checked)+' 张角色卡';
  hiddenCount.hidden=total===checked;hiddenCount.textContent=archive.title;
 };
 const hiddenCount=el('p','',main,'tc-help');
 all.onchange=()=>{for(const [,i] of cards)if(!i.parentElement.hidden)i.checked=all.checked;updateCards()};
 for(const [,i] of cards)i.onchange=updateCards;
 filter.oninput=()=>{for(const [name,i] of cards)i.parentElement.hidden=!name.toLowerCase().includes(filter.value.trim().toLowerCase());updateCards()};
 if(remoteConfigured)btn('同步重试',async()=>show(await api('sync')));
 const archive=btn('归档所选',async()=>{const chosen=cards.filter(([,i])=>i.checked),hidden=chosen.filter(([,i])=>i.parentElement.hidden).length;if(hidden&&!confirm('共选中 '+chosen.length+' 张角色卡，其中 '+hidden+' 张在搜索结果之外。一起归档吗？'))return;const items=chosen.map(([card])=>cardItem(card));if(!items.length)throw Error('请选择角色卡');for(let i=0;i<items.length;i+=20){status('归档 '+(i+1)+' / '+items.length);show(await api('backup',{items:items.slice(i,i+20),note:'批量归档'}))}});
 filter.after(hiddenCount);updateCards();
}
const cardItem=card=>({card,key:'library/'+card,name:card.replace(/\.png$/i,'')});
const pages={备份:backup,历史:history,合并:author,设置:settings};
for(const [t,fn] of Object.entries(pages)){
 const b=btn(t,async()=>{for(const x of $('nav').children){x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b))}await navigate(fn)},$('nav'));
}
const launch=el('div','',document.querySelector('#extensionsMenu')||document.body,'list-group-item flex-container flexGap5 interactable');
launch.setAttribute('role','button');launch.tabIndex=0;launch.title='打开时光胶囊';
el('i','',launch,'fa-solid fa-clock-rotate-left').setAttribute('aria-hidden','true');
el('span','时光胶囊',launch);
launch.onclick=()=>{panel.showModal();$('nav button').click()};
launch.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();launch.click()}};
launch.id='tc-launch';
const settingsHost=document.querySelector('#extensions_settings');
if(settingsHost){
 const group=el('div','',settingsHost,'extension_container');
 const open=btn('时光胶囊',()=>launch.click(),group,'menu_button menu_button_icon');
 open.id='tc-settings-launch';open.style.cssText='display:flex;align-items:center;justify-content:center;white-space:nowrap;width:100%;min-height:42px;margin:6px 0';
}
if(launch.parentElement===document.body)launch.style.cssText='position:fixed;right:12px;bottom:64px;z-index:1001';
let staging,restoring=false,collecting=false,startingUntil=0;
function busyGenerating(){
 const c=ctx(),stop=document.querySelector('#mes_stop'),stream=c.streamingProcessor;
 // 1.19.1 can emit STARTED for a slash command without ever showing the stop button or emitting ENDED.
 return Date.now()<startingUntil||host.isGenerating?.()===true||c.isGenerating===true||c.is_send_press===true||
  (stream?.isFinished===false&&!stream.isStopped&&!stream.abortController?.signal?.aborted)||
  !!(stop?.getClientRects().length&&getComputedStyle(stop).visibility!=='hidden');
}
for(const [name,on] of [['GENERATION_STARTED',true],['GENERATION_ENDED',false],['GENERATION_STOPPED',false]]){
 const event=ctx().eventTypes[name];
 if(event)ctx().eventSource.on(event,(_type,_options,dryRun)=>{
  if(dryRun)return;
  startingUntil=on?Date.now()+5000:0;
  if(!on&&staging&&!busyGenerating())dirty();
 });
}
async function stage(){
 if(restoring||localStorage.getItem(config)!=='yes')return;
 if(busyGenerating()||collecting){dirty(15000);return}
 collecting=true;
 try{
 const context=JSON.stringify([role()?.avatar,user_avatar]);
 const items=await collect(choices().filter(x=>!x.optional||x.avatar||x.world));
 if(restoring||context!==JSON.stringify([role()?.avatar,user_avatar]))return;
 if(busyGenerating()){dirty(15000);return}
 await api('draft',{body:{items,context,note:'自动保存配置'}});
 }finally{collecting=false}
}
function dirty(delay){
 if(restoring||localStorage.getItem(config)!=='yes')return;
 clearTimeout(staging);
 staging=setTimeout(()=>{staging=null;stage().catch(e=>status(e.message))},delay===15000?15000:2500);
}
for(const name of ['WORLDINFO_UPDATED','PRESET_CHANGED','OAI_PRESET_CHANGED_AFTER','WORLDINFO_SETTINGS_UPDATED','PERSONA_CHANGED','SETTINGS_UPDATED','CHARACTER_EDITED']){
 const event=ctx().eventTypes[name];if(event)ctx().eventSource.on(event,dirty);
}
api('storage').then(async s=>{if(!s.ready){localStorage.setItem(config,'no');return}const x=await api('diagnostics');localStorage.setItem(config,x.enabled?'yes':'no');if(x.enabled)await api('scan')}).catch(e=>status(e.message));


// Opt in per browser. By default leave the host's fetch chain untouched.
if(localStorage.getItem('tc-intercept-v1')==='yes'&&localStorage.getItem(config)==='yes'){
const nativeFetch=window.fetch.bind(window);
let imports=new Set(),batchTimer;
async function flushImports(){
 const batch=[...imports];imports.clear();
 if(!batch.length||localStorage.getItem(config)!=='yes')return;
 try{show(await api('backup',{items:batch.map(cardItem),note:'导入角色卡'}))}
 catch(e){status('导入后归档失败 · '+e.message);window.toastr?.warning('时光胶囊未完成归档，请手动检查')}
}
window.fetch=function(input,options){
 if(restoring||localStorage.getItem(config)!=='yes'||localStorage.getItem('tc-intercept-v1')!=='yes'||typeof input!=='string'||options?.method?.toUpperCase()!=='POST')return nativeFetch(input,options);
 const url=new URL(input,location.href),route=url.pathname;
 if(url.origin!==location.origin||!['/api/characters/import','/api/characters/delete','/api/worldinfo/delete','/api/presets/delete','/api/presets/save'].includes(route))return nativeFetch(input,options);
 return protect(input,options,route);
};
async function protect(input,options,route){
 const body=options.body;
 let item;
 try{
  if(route==='/api/characters/import'){
   const name=body.get('preserved_name');if(name)item=cardItem(name);
  }else{
   const value=JSON.parse(body);
   if(route==='/api/characters/delete')item=cardItem(value.avatar_url);
   if(route==='/api/worldinfo/delete'){
    const book=await ctx().loadWorldInfo(value.name);
    if(!book?.entries)throw Error('无法读取旧世界书');
    item={key:'world/'+value.name,name:value.name,data:book};
   }
   if(route.startsWith('/api/presets/')&&['openai','textgenerationwebui','kobold','novel'].includes(value.apiId)){
    const pm=ctx().getPresetManager(value.apiId);
    if(pm?.getAllPresets().includes(value.name)){
     const old=pm.getCompletionPresetByName(value.name);
     if(old&&!same(old,value.preset))item={key:'saved-preset/'+value.apiId+'/'+value.name,name:value.name,data:safePreset(old)};
    }
   }
  }
  if(item){
   const result=await api('backup',{items:[item],note:'覆盖或删除前保护'});
   if(!result.id)throw Error('本地保护未完成');
   if(!result.synced)status('操作前版本已保存在本地 · 待同步');
  }
 }catch(e){
  window.toastr?.error('时光胶囊保护失败，已中止本次操作。'+e.message);
  throw e;
 }
 const response=await nativeFetch(input,options);
 if(response.ok&&route==='/api/characters/import'){
  try{
   const data=await response.clone().json();
   if(data.file_name){imports.add(data.file_name.replace(/\.png$/i,'')+'.png');clearTimeout(batchTimer);batchTimer=setTimeout(flushImports,2200)}
  }catch{status('等待服务端扫描新卡')}
 }
 return response;
}
}
