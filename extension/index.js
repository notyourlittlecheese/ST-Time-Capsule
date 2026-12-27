import {getChatCompletionPreset,getPresetApplicationPromise} from '../../../openai.js';
import {selected_world_info,world_info,updateWorldInfoSettings} from '../../../world-info.js';
import {user_avatar} from '../../../personas.js';
import {clean,changes,merge,same,pick,selfCheck,safePreset,bundle,splitHints} from './core.mjs';
const ctx=()=>SillyTavern.getContext(),sc='sillytavern_self_check';
const config='tc-auto-v1';
async function api(op,fields={}){
 const response=await fetch('/api/plugins/time-capsule/action',{method:'POST',headers:ctx().getRequestHeaders(),body:JSON.stringify({op,...fields})});
 if(!response.headers.get('content-type')?.includes('json'))throw Error('请检查服务端插件安装、登录和上传大小限制');
 const x=await response.json();if(!response.ok)throw Error(x.error||'请求失败');return x;
}
const panel=document.createElement('dialog');panel.id='tc-panel';
panel.innerHTML='<header><strong>时光胶囊</strong><button>关闭</button></header><nav></nav><main></main><output>本地历史 · Git 同步</output><footer></footer>';
document.body.append(panel);
const $=s=>panel.querySelector(s),main=$('main'),foot=$('footer');
$('header button').onclick=()=>panel.close();
const status=s=>$('output').textContent=s;
function el(tag,t='',parent=main,cls=''){const e=document.createElement(tag);e.className=cls;e.textContent=t;parent.append(e);return e}
function btn(t,fn,parent=foot,cls=''){const b=el('button',t,parent,cls);b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){status('未完成 · '+e.message)}finally{b.disabled=false}};return b}
function field(h,v='',p=main){const i=el('input','',p);i.placeholder=h;i.value=v;return i}
function check(t,on=true,p=main){const l=el('label',t,p),i=document.createElement('input');i.type='checkbox';i.checked=on;l.prepend(i);return i}
function reset(){main.replaceChildren();foot.replaceChildren();main.scrollTop=0}
const show=r=>status((r.changed===false?'无新变化 · ':'')+(r.synced?'已同步到私有仓库':'仅保存在本地 · 未同步')+(r.id?' · '+r.id.slice(0,8):'')+(r.warning?' · '+r.warning:''));
const identity=()=>JSON.stringify([ctx().characters[ctx().characterId]?.avatar,ctx().chatId,user_avatar]);
const role=()=>ctx().characters[ctx().characterId];
const preset=()=>{const c=ctx(),p=c.getPresetManager();return {key:'preset/'+c.mainApi,name:p.getSelectedPresetName(),data:safePreset(c.mainApi==='openai'?getChatCompletionPreset():p.getPresetSettings(p.getSelectedPresetName()))}};
function choices(){
 const c=ctx(),e=c.extensionSettings,u=c.powerUserSettings,ch=role(),items=[];
 const add=(key,name,data,extra={})=>items.push({key,name,data,...extra});
 if(c.getPresetManager())items.push(preset());
 add('model/main','正文模型与参数',clean({api:c.mainApi,model:c.mainApi==='openai'?c.getChatCompletionModel():c.textCompletionSettings?.model,...pick(c.chatCompletionSettings,['temperature','top_p','top_k','chat_completion_source','openai_max_tokens'])}));
 if(e[sc])add('self/check','自检 · 预设、资料与模型',selfCheck(e[sc]));
 if(e.regex)add('regex/global','全局正则',clean(e.regex));
 add('theme/current','主题与 CSS',pick(u,['theme','custom_css','font_scale','blur_strength','main_text_color','italics_text_color','quote_text_color','blur_tint_color','chat_tint_color']));
 const scripts=e.TavernHelper?.scripts??e.tavern_helper?.scripts;
 if(Array.isArray(scripts))add('scripts/global','酒馆助手脚本',clean(scripts.map(s=>pick(s,['name','id','content','enabled','type']))));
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
  add('user/'+user_avatar,c.name1,{name:c.name1,...pick(u,['persona_description','persona_description_position','persona_description_depth','persona_description_role','persona_description_lorebook'])},{avatar:user_avatar,optional:true});
  book(u.persona_description_lorebook,'user');
 }
 for(const [name,scopes] of books)add('world/'+name,name,null,{world:true,scopes,optional:!scopes.some(s=>['global','window'].includes(s))});
 return items;
}
async function collect(rows){
 const id=identity(),items=[];
 for(const r of rows){
  const x={...r};if(x.world){x.data=await ctx().loadWorldInfo(x.name);if(!x.data?.entries)throw Error('世界书不可用 '+x.name)}
  items.push(x);
 }
 if(id!==identity())throw Error('窗口已切换，请重试');
 items.push({key:'combo/current',name:'配置组合',data:{role:role()?.avatar,user:user_avatar,global:[...selected_world_info],resources:items.map(x=>pick(x,['key','name','scopes']))}});
 return items;
}
async function backup(){
 reset();const id=identity(),rows=choices(),selected=[];
 el('h3','当前配置');el('p','按已保存状态归档 · 请先保存编辑器草稿');
 for(const x of rows){const i=check(({preset:'预设',world:'世界书',user:'User',card:'角色卡'}[x.key.split('/')[0]]||'配置')+'  ·  '+x.name,!x.optional);selected.push([x,i]);if(x.card)i.onchange=()=>selected.forEach(([r,b])=>{if(r.optional)b.checked=i.checked})}
 if(!rows.some(r=>r.key==='scripts/global'))el('p','未识别酒馆助手脚本接口，未包含全局脚本。');
 if(!rows.some(r=>r.key==='self/check'))el('p','未检测到自检配置。');
 const folders=field('角色目录，多选用中文逗号分隔',role()?.name||'');
 const note=field('写下这次为什么修改（可选）');
 const list=await api('list');if(id!==identity()||!folders.isConnected)return;
 const card=role()?.avatar;
 const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
 if(card)folders.value=list.index.folders[await hash(card)]?.join('，')||folders.value;
 const prepare=async()=>{
  if(id!==identity())throw Error('请重新打开备份页');
  const fresh=choices(),keys=selected.filter(([,i])=>i.checked).map(([r])=>r.key);
  const wanted=fresh.filter(r=>keys.includes(r.key));if(!keys.length||wanted.length!==keys.length)throw Error('检查选择或重新打开备份页');
  const dirs=[...new Set(folders.value.split(/[,，]/).map(x=>x.trim()).filter(Boolean))];
  const scoped=wanted.some(x=>x.card);if(scoped&&!dirs.length)throw Error('请填写角色目录');
  const rows=scoped?wanted.flatMap(x=>x.optional?dirs.map(d=>({...x,key:'folder/'+encodeURIComponent(d)+'/'+x.key})):x):wanted;
  return {items:await collect(rows),note:note.value,binding:scoped?{card,folders:dirs}:undefined};
 };
 btn('查看选择',async()=>{const b=await prepare();status(b.items.map(x=>x.name).join(' · '))});
 btn('一键备份',async()=>{status('正在保存…');show(await api('backup',await prepare()))},foot,'go');
 status('已连接本地服务 · '+list.cards.length+' 张卡');
}
function download(name,data){
 const a=document.createElement('a');a.href=URL.createObjectURL(data instanceof Blob?data:new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function preview(data){
 const c=data.data||data;
 for(const [i,t] of [c.first_mes,...(c.alternate_greetings||[])].entries()){
  if(!t)continue;el('h3','开场白 '+(i+1));const p=el('pre',t,main,'clip'),bar=el('div','',main,'bar');
  btn('展开 / 折叠',()=>p.classList.toggle('clip'),bar);
  btn('全屏',()=>{p.classList.remove('clip');p.style.cssText='background:white;padding:20px;overflow:auto';return p.requestFullscreen()},bar);
  btn('渲染',()=>{const f=el('iframe');f.setAttribute('sandbox','');f.srcdoc='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; base-uri \'none\'; form-action \'none\'">'+t.replace(/<meta\b[^>]*>/gi,'')},bar);
 }
}
function diff(a,b){
 const d=changes(a,b);el('h3',d.length+' 处差异');
 for(const x of d){const box=el('details');el('summary',x.path,box);el('pre',JSON.stringify(x.old,null,2)??'无',box,'old');el('pre',JSON.stringify(x.value,null,2)??'无',box,'new')}
}
async function restore(rows){
 const c=ctx(),pm=c.getPresetManager(),id=identity();
 if(!rows.length||!confirm('将先同步保护快照，再恢复所选预设或全局世界书。请确认编辑已保存。'))return;
 const before=await collect(choices().filter(x=>x.key.startsWith('preset/')||x.scopes?.includes('global')));
 const protection=await api('backup',{items:before,note:'恢复前保护'});
 if(!protection.synced||id!==identity())throw Error('保护未同步或窗口已变，未执行恢复');
 let active=[...selected_world_info];
 for(const {key,name,data} of rows){
  if(id!==identity())throw Error('窗口已变化，请核查已恢复项');
  if(key==='preset/'+c.mainApi){
   if(same(preset().data,data))continue;
   const match=pm.getAllPresets().find(n=>same(safePreset(pm.getCompletionPresetByName(n)||{}),data));
   if(match)await pm.selectPreset(pm.findPreset(match));
   else await pm.savePreset(name+' · '+Date.now(),data);
   if(c.mainApi==='openai')await getPresetApplicationPromise();
   if(!same(preset().data,data))throw Error('预设回读有差异，请核查保护快照');
  }else if(key.startsWith('world/')){
   let found;
   for(const n of c.getWorldInfoNames())if(same(await c.loadWorldInfo(n),data)){found=n;break}
   if(!found){found=name+' · '+Date.now();await c.saveWorldInfo(found,data,true);await c.updateWorldInfoList()}
   if(!same(await c.loadWorldInfo(found),data))throw Error('世界书回读不一致');
   active=active.map(n=>n===name?found:n);if(!active.includes(found))active.push(found);
  }
 }
 updateWorldInfoSettings({},[...new Set(active)]);c.saveSettingsDebounced();status('已执行恢复 · 保护版本 '+protection.id.slice(0,8));
}
async function history(){
 reset();const h=await api('history');status(h.log.length+' 个历史提交');
 const q=field('搜索日期、提交说明或收藏名');
 for(const [id,date,msg] of h.log){
  const box=el('details'),title=el('summary',new Date(date).toLocaleString()+' · '+(h.index.stars[id]?'★ '+h.index.stars[id]+' · ':'')+msg,box);
  q.addEventListener('input',()=>box.hidden=!(title.textContent+date).includes(q.value));
  const bar=el('div','',box,'bar');
  btn('收藏',async()=>{const label=prompt('收藏名，留空取消收藏',h.index.stars[id]||'');if(label!==null){await api('star',{id,label});await history()}},bar);
  btn('打开版本',async()=>{
   const m=await api('index',{id});reset();el('h3',msg);const sel=[];
   const combo=m.items['combo/current']?(await api('get',{id,key:'combo/current'})).data:null;
   for(const [key,meta] of Object.entries(m.items)){
    const d=el('details');el('summary',meta.name+' · '+key,d);
    const get=async()=> (await api('get',{id,key})).data;
    const actions=el('div','',d,'bar');
    btn('下载',async()=>download(meta.name+'.json',await get()),actions);
    if(key.startsWith('style-pack/'))btn('取出配套文件',async()=>{
     const pack=await get();
     for(const r of pack.resources)btn('下载 '+r.kind,()=>download(r.name,r.data),d);
    },actions);
    if(meta.ext)btn('原附件',async()=>download(meta.name+'.'+meta.ext,new Blob([Uint8Array.from(atob((await api('binary',{id,key})).base64),c=>c.charCodeAt(0))])),actions);
    btn('查看',async()=>{const data=await get();preview(data);el('pre',JSON.stringify(data,null,2),d)},actions);
    if(h.index.items[key])btn('对比最新',async()=>diff(await get(),(await api('get',{id:h.log[0][0],key})).data),actions);
    if(key==='preset/'+ctx().mainApi||key.startsWith('world/')&&combo?.resources.some(x=>x.key===key&&x.scopes?.includes('global'))){
     const i=check('恢复 '+meta.name,false);sel.push({i,get,key,name:meta.name});
    }
   }
   btn('返回',history);btn('恢复所选',async()=>restore(await Promise.all(sel.filter(x=>x.i.checked).map(async x=>({...x,data:await x.get()})))),foot,'go');
  },bar);
 }
}

async function readInput(f){
 if(!f)throw Error('请选择文件');
 if(!/\.png$/i.test(f.name))return {data:JSON.parse(await f.text())};
 const png=await new Promise((resolve,reject)=>{const r=new FileReader();r.onerror=reject;r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(f)});
 return {png,data:(await api('png',{png})).card};
}
function author(){
 reset();el('h3','作者原版与个人修改');el('p','导入只保存到历史，不会替换酒馆中的卡。三方比较按字段进行，数组冲突整段选择。');
 const inputs=['A · 作者旧版','B · 个人当前版','C · 作者新版'].map(t=>{el('p',t);const f=field('');f.type='file';f.accept='.json,.png';return f});
 btn('归档 A',async()=>{const f=inputs[0].files[0],v=await readInput(f);show(await api('backup',{items:[{key:'author/'+f.name,name:f.name,...v}],note:'导入作者原版'}));preview(v.data)});
 btn('比较与合并',async()=>{
  const [a,b,c]=await Promise.all(inputs.map(i=>i.files[0]?readInput(i.files[0]):null));if(!b||!c)throw Error('请提供个人版和作者新版');
  reset();btn('返回',author);preview(c.data);diff(b.data,c.data);
  if(!a){status('缺少共同原版 · 仅展示差异');return}
  const hints=splitHints(a.data,b.data);
  if(hints.length){
   const warning=el('section','');
   main.prepend(warning);
   el('h3','可能有拆分条目 · 请先核对',warning);
   for(const h of hints)el('p',h.title+' → '+h.targets.join('、'),warning);
   el('p','按正文中出现的名称推测，不能直接按编号覆盖。建议先在个人版手动调整。',warning);
   status('检测到疑似拆分，暂停自动合并。可继续看差异。');return;
  }
  if([a,b,c].some(v=>v.data.data?.character_book)&&![a,b,c].every(v=>v.data.data?.character_book)){
   status('角色卡和外置世界书格式不同，仅比较，不合并。');return;
  }
  const conflicts=new Map();
  merge(a.data,b.data,c.data,(path,old,mine,theirs)=>{
   el('h3',path);const select=el('select');
   ['保留我的','采用作者','手动编辑 JSON'].forEach(t=>el('option',t,select));
   const edit=el('textarea');edit.value=JSON.stringify(mine??null,null,2);edit.rows=6;
   const d=el('details');el('summary','共同原版和作者新版',d);el('pre',JSON.stringify([old,theirs],null,2),d);
   conflicts.set(path,{select,edit});return mine;
  });
  status(conflicts.size+' 处冲突 · 仅导出 JSON，请核查脚本后导入');
  btn('导出合并稿',()=>{
   const result=merge(a.data,b.data,c.data,(p,_,mine,theirs)=>{const {select,edit}=conflicts.get(p);return select.selectedIndex===2?JSON.parse(edit.value):select.selectedIndex?theirs:mine});
   download('合并稿.json',result);
  });
 });
}
async function settings(){
 reset();const list=await api('list');
 el('h3','配套美化归档');
 el('p','同时选择主题和脚本 JSON，可附加一份正则。只保存文件，不执行脚本。');
 const packName=field('组合名称'),files=field('');files.type='file';files.accept='.json';files.multiple=true;
 btn('保存组合',async()=>{
  const name=packName.value.trim();if(!name)throw Error('请填写组合名称');
  const data=bundle(await Promise.all([...files.files].map(async f=>({name:f.name,data:JSON.parse((await f.text()).replace(/^\uFEFF/,''))}))));
  show(await api('backup',{items:[{key:'style-pack/'+name,name,data}],note:'归档配套美化'}));
 },main);
 const auto=check('自动归档新卡与修改 · 前端运行时',localStorage.getItem(config)==='yes');
 auto.onchange=()=>{localStorage.setItem(config,auto.checked?'yes':'no');if(auto.checked)scan().catch(e=>status(e.message))};
 el('p','自动归档只包含角色 PNG 和内嵌内容。首次启用后，已有卡可在下方勾选归档。');
 el('h3','批量归档 · '+list.cards.length+' 张');
 const all=check('全选',false);
 const cards=list.cards.map(name=>[name,check(name,false)]);all.onchange=()=>cards.forEach(([,i])=>i.checked=all.checked);
 btn('同步重试',async()=>show(await api('sync')));
 btn('归档所选',async()=>{const items=cards.filter(([,i])=>i.checked).map(([card])=>cardItem(card));if(!items.length)throw Error('请选择角色卡');show(await api('backup',{items,note:'批量归档'}))});
}
const cardItem=card=>({card,key:'library/'+card,name:card.replace(/\.png$/i,'')});
const pages={备份:backup,历史:history,合并:author,设置:settings};
for(const [t,fn] of Object.entries(pages)){
 const b=btn(t,async()=>{for(const x of $('nav').children)x.classList.toggle('active',x===b);await fn()},$('nav'));
}
const launch=btn('时光胶囊',()=>{panel.showModal();$('nav button').click()},document.querySelector('#extensionsMenu')||document.body);
launch.id='tc-launch';
if(launch.parentElement===document.body)launch.style.cssText='position:fixed;right:12px;bottom:64px;z-index:1001';
let scanning=false;
async function scan(){
 if(scanning||localStorage.getItem(config)!=='yes')return;
 scanning=true;
 try{
  const r=await api('scan');if(r.changed)show(r);
 }finally{scanning=false}
}
setInterval(()=>scan().catch(e=>status(e.message)),60000);
scan().catch(e=>status(e.message));
let first=0,timer;
function dirty(){
 if(localStorage.getItem(config)!=='yes')return;
 first||=Date.now();clearTimeout(timer);
 timer=setTimeout(async()=>{
  first=0;if(localStorage.getItem(config)!=='yes')return;
  try{const items=await collect(choices().filter(x=>!x.optional));show(await api('backup',{items,note:'自动保存配置'}))}catch(e){status(e.message)}
 },Math.min(900000,Math.max(0,first+3600000-Date.now())));
}
for(const name of ['WORLDINFO_UPDATED','PRESET_CHANGED','OAI_PRESET_CHANGED_AFTER','WORLDINFO_SETTINGS_UPDATED','PERSONA_CHANGED']){
 const event=ctx().eventTypes[name];if(event)ctx().eventSource.on(event,dirty);
}
