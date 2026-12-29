import {clean,same,merge,pick} from './core.mjs';
export function manualEditor(path,old,mine,theirs){
 const candidates=[mine,theirs,old];
 const seed=mine??theirs??old;
 const source=mine!=null?'我的版本':theirs!=null?'作者新版':'共同原版';
 const entry=/^\/entries\/[^/]+$/.test(path);
 if(entry&&seed&&typeof seed.content==='string'&&!Array.isArray(seed)){
  return {text:true,value:seed.content,hint:'以'+source+'为底稿，只改正文，保留该版条目参数。'+(mine==null?'保存后会加入个人版。':''),
   read:value=>({...seed,content:value})};
 }
 if(!path.startsWith('拆分/')&&typeof seed==='string'&&candidates.every(x=>x==null||typeof x==='string')){
  return {text:true,value:seed,hint:'以'+source+'为底稿，可直接回车换行。',read:value=>value};
 }
 return {text:false,value:JSON.stringify(seed??null,null,2),hint:'请编辑完整 JSON，保留原有数据类型。',read:value=>{
  const data=JSON.parse(value);
  if(seed!=null&&(data===null||typeof data!==typeof seed||Array.isArray(seed)!==Array.isArray(data)))throw Error('类型错误');
  return data;
 }};
}
export const kind=k=>k.replace(/^folder\/[^/]+\//,'').split('/')[0];
export const resource=k=>k.replace(/^folder\/[^/]+\//,'');
export function helperSettings(e){
 const h=e.tavern_helper?.script;
 if(!Array.isArray(h?.scripts))return null;
 const tree=xs=>xs.map(x=>({...pick(x,['type','id','name','content','enabled','info','button','icon','color']),...(Array.isArray(x.scripts)?{scripts:tree(x.scripts)}:{})}));
 return clean({enabled:h.enabled,scripts:tree(h.scripts)});
}
export function reconcileScripts(live,saved){
 const byId=new Map((live||[]).filter(x=>x.id).map(x=>[x.id,x]));
 return saved.map(x=>{
  const prev=byId.get(x.id);
  return {...prev,...x,...(Array.isArray(x.scripts)?{scripts:reconcileScripts(prev?.scripts,x.scripts)}:{})};
 });
}
export function nestedSettings(current,snapshot){
 if(Array.isArray(snapshot))return snapshot.map((x,i)=>nestedSettings(x?.id?current?.find?.(y=>y?.id===x.id):current?.[i],x));
 if(!snapshot||typeof snapshot!=='object')return snapshot;
 const out={...current};
 for(const [k,v] of Object.entries(snapshot)){
  if(['__proto__','prototype','constructor'].includes(k))continue;
  out[k]=nestedSettings(current?.[k],v);
 }
 return out;
}
export function entryMap(x){
 const rows=x?.entries instanceof Function?x:x?.entries||x?.prompts||x?.questions;
 if(!rows)return [];
 return Object.entries(rows).map(([key,v])=>({key,id:String(v.identifier??v.uid??v.id??key),name:v.comment||v.name||v.scriptName||key,v}));
}
export function patchEntry(live,old,id){
 const copy=structuredClone(live),target=entryMap(old).find(x=>x.id===id);
 if(!target)throw Error('历史条目不存在');
 const prior=entryMap(copy).find(x=>x.id===id);
 if(copy.entries&&typeof copy.entries==='object'){
  if(prior&&prior.name!==target.name)throw Error('编号已被其他条目使用，请先手动合并');
  copy.entries[prior?.key??target.key]=target.v;
 }else{
  const rows=Array.isArray(copy)?copy:copy.prompts||copy.questions;
  if(!rows)throw Error('无法定位条目');
  if(prior)rows[Number(prior.key)]=target.v;
  else{
   rows.splice(Number(target.key),0,target.v);
   if(copy.prompt_order&&old.prompt_order)for(const order of copy.prompt_order){
    const source=old.prompt_order.find(r=>r.character_id===order.character_id)?.order||[];
    const i=source.findIndex(x=>x.identifier===id);
    if(i>=0&&!order.order.some(x=>x.identifier===id))order.order.splice(i,0,source[i]);
   }
  }
 }
 return copy;
}
export function summary(a,b){
 const left=entryMap(a),right=entryMap(b),map=new Map(left.map(x=>[x.id,x]));
 const totals={新增:0,删除:0,修改:0,开关:0,移动:0};
 for(const r of right){
  const l=map.get(r.id);if(!l){totals.新增++;continue}
  if(l.key!==r.key)totals.移动++;
  if(l.v.disable!==r.v.disable||l.v.disabled!==r.v.disabled||l.v.enabled!==r.v.enabled)totals.开关++;
  if(!same(l.v,r.v))totals.修改++;
  map.delete(r.id);
 }
 totals.删除=map.size;
 const size=rows=>rows.reduce((n,x)=>n+String(x.v.content??x.v.text??x.v.replaceString??'').length,0);
 const delta=size(right)-size(left);
 return Object.entries(totals).filter(([,n])=>n).map(([k,n])=>k+n).join(' · ')+(delta?' 正文 '+(delta>0?'+':'')+delta+' 字符':'');
}
export function mergeResources(a,b,c,resolve,links={}){
 const safe=structuredClone(c),base=structuredClone(a);
 for(const [key,ids] of Object.entries(links)){
  if(!ids.length||!base.entries?.[key])continue;
  if(!same(base.entries[key],safe.entries?.[key])){
   const chosen=resolve('拆分/'+key,base.entries[key],ids.map(id=>b.entries?.[id]),safe.entries?.[key]);
   if(!Array.isArray(chosen)||chosen.length!==ids.length)throw Error('拆分结果需与目标条目数量一致');
   b=structuredClone(b);
   ids.forEach((id,i)=>{if(!b.entries?.[id]||!chosen[i])throw Error('请核对拆分目标');b.entries[id]={...chosen[i],uid:b.entries[id].uid}});
  }
  delete base.entries[key];delete safe.entries[key];
 }
 return indexedMerge(base,b,safe,resolve);
}
export function indexedMerge(a,b,c,resolve,p=''){
 if(same(a,c)||same(b,c))return b;
 if(p.endsWith('/first_mes')&&same(a,b)&&!same(a,c))return resolve(p,a,b,c);
 if(same(a,b)&&!p.endsWith('/alternate_greetings')&&(!a||typeof a!=='object'||!c||typeof c!=='object'))return c;
 if([a,b,c].every(Array.isArray)){
  const key=['identifier','uid','id'].find(k=>[a,b,c].every(xs=>xs.every(x=>x?.[k]!=null)&&new Set(xs.map(x=>x[k])).size===xs.length));
  if(key){
   const maps=[a,b,c].map(xs=>new Map(xs.map(x=>[x[key],x])));
   const [base,mine,theirs]=maps.map(m=>[...m.keys()]);
   const common=ids=>ids.filter(id=>maps.every(m=>m.has(id)));
   const changed=ids=>!same(common(ids),common(base));
   let primary=changed(theirs)&&!changed(mine)?theirs:mine;
   if(changed(mine)&&changed(theirs)&&!same(common(mine),common(theirs))){
    primary=resolve(p+'/排列顺序',base,mine,theirs);
    if(!Array.isArray(primary)||primary.some(id=>!maps.some(m=>m.has(id)))||new Set(primary).size!==primary.length)throw Error('排列顺序需为已有编号的无重复数组');
   }
   const order=[...primary];
   for(const ids of [mine,theirs,base]){
    let prev;
    for(const id of ids){
     if(!order.includes(id))order.splice(prev===undefined?0:order.indexOf(prev)+1,0,id);
     prev=id;
    }
   }
   return order.map(id=>indexedMerge(...maps.map(m=>m.get(id)),resolve,p+'/'+id)).filter(x=>x!==undefined);
  }
  if(p.endsWith('/alternate_greetings')){
   const out=[];
   for(let i=0;i<Math.max(a.length,b.length,c.length);i++){
    const v=!same(a[i],c[i])&&!same(b[i],c[i])?resolve(p+'/'+i,a[i],b[i],c[i]):indexedMerge(a[i],b[i],c[i],resolve,p+'/'+i);
    if(v!==undefined)out.push(v);
   }
   return out;
  }
 }
 if([a,b,c].every(x=>x&&typeof x==='object'&&!Array.isArray(x))){
  return Object.fromEntries([...new Set([...Object.keys(b),...Object.keys(c),...Object.keys(a)])].map(k=>[k,indexedMerge(a[k],b[k],c[k],resolve,p+'/'+k)]).filter(([,v])=>v!==undefined));
 }
 if(same(a,b))return c;
 return resolve(p,a,b,c);
}

export function undoScope(rows,full){
 const types=new Set(rows.map(r=>kind(r.key)==='library'?'card':kind(r.key)));
 const globals=full||rows.some(r=>kind(r.key)==='world'&&r.scopes?.includes('global'));
 const worldScopes=[...new Set(rows.filter(r=>kind(r.key)==='world').flatMap(r=>r.scopes||[]))];
 return {types:[...types],globals,worldScopes,full};
}
export function undoRows(rows,scope){
 if(scope.full)return rows;
 return rows.flatMap(r=>{
  const k=kind(r.key);
  if(!scope.types.includes(k))return [];
  if(k!=='world')return [r];
  const scopes=(r.scopes||[]).filter(s=>scope.worldScopes.includes(s));
  return scopes.length?[{...r,scopes}]:[];
 });
}
export function checkRestore(rows,combo,full,api){
 const kinds=new Set(),books=new Set();
 for(const r of rows){
  const k=kind(r.key)==='library'?'card':kind(r.key);
  if(k==='world'){
   if(books.has(r.name))throw Error('同名世界书请只选一个版本');
   books.add(r.name);
  }else if(kinds.has(k))throw Error('同类配置请只选一个版本');
  kinds.add(k);
  if(k==='preset'&&resource(r.key)!=='preset/'+api)throw Error('请先切换到原 API');
  if(k==='model'&&r.data.api!==api)throw Error('模型渠道不匹配');
 }
 if(full&&(!Array.isArray(combo?.global)||combo.global.some(name=>!books.has(name))))throw Error('部分全局书未备份，请使用单项恢复');
 if(rows.some(r=>kind(r.key)==='world'&&r.scopes?.includes('user'))&&!kinds.has('user'))throw Error('请同时选择关联 User，以免错绑');
 return kinds;
}

export function conflictInfo(path,...sources){
 const fields={tags:'标签',_wm:'附加标识',_build:'构建信息',character_version:'版本号',extensions:'扩展配置',first_mes:'首条开场白',alternate_greetings:'候选开场白',description:'描述',content:'正文',personality:'性格',scenario:'场景',mes_example:'示例对话',regex_scripts:'正则脚本',enabled:'启用状态',disable:'停用状态',order:'排序',position:'插入位置'};
 const parts=path.split('/').filter(Boolean),root=parts[0],last=parts.at(-1);
 const meta=['tags','_wm','_build','character_version'].includes(root)||root==='data'&&['tags','character_version'].includes(parts[1]);
 const entry=root==='entries'?parts[1]:null;
 const label=sources.map(x=>x?.entries?.[entry]?.comment).find(Boolean);
 const greeting=parts.includes('alternate_greetings');
 const text=root==='拆分'||greeting||['content','first_mes','description','personality','scenario','mes_example','system_prompt','post_history_instructions'].includes(last)||entry!=null&&parts.length===2;
 const group=meta?'meta':text?'text':'config';
 const title=entry!=null?'条目 '+entry+' · '+(label||fields[last]||last)+(label&&last!=='content'&&parts.length>2?' · '+(fields[last]||last):''):
 greeting?'候选开场白'+(/^\d+$/.test(last)?' '+(Number(last)+1):''):
 root==='拆分'?'拆分条目 '+parts[1]:fields[last]||fields[root]||last||'完整文件';
 return {group,title};
}

export function chatGuard({generating,editing,draft}){
 if(generating)return '消息正在生成，请等回复结束后再恢复';
 if(editing)return '正在编辑聊天消息，请完成编辑后再恢复';
 if(draft)return '输入框中有未发送的内容，请先妥善保存再恢复';
 return '';
}
export function restoreNotice(types,windowBook){
 const notes=[];
 if(types.has('card'))notes.push('可能打开另一张卡及其最近聊天。');
 if(types.has('user'))notes.push('将切换当前人设，可能更新当前聊天的人设锁定。');
 if(windowBook)notes.push('将更新当前聊天绑定的世界书。');
 return notes.join('\n');
}
