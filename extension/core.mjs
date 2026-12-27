export const clean=v=>JSON.parse(JSON.stringify(v,(k,x)=>/^(api[_-]?key|endpoint|url|api_url|custom_url|proxy_password|reverse_proxy|password|secret|authorization|cookie|access_token|refresh_token|logs|runtimeLogs|chat_metadata|chatHistory|requestHeaders|custom_include_headers|custom_include_body|temporaryInstructions|pendingInstructionIds|persistentInstructionIds)$/i.test(k)?undefined:x));
export const canon=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
export const same=(a,b)=>canon(a)===canon(b);
export function safePreset(source){
 const result=clean(source);
 const groups=result.extensions?.baibaiToolkit?.presetPromptGroups?.prompts;
 const id=source.extensions?.baibaiToolkit?.presetPromptGroups?.prompts?.chatHistory?.groupId;
 if(groups&&['number','string'].includes(typeof id))groups.chatHistory={groupId:id};
 const upload=result.extensions?.SPreset?.LogUpload;
 if(upload&&source.extensions.SPreset.LogUpload.url==='')upload.url='';
 return result;
}
export function bundle(files){
 const kinds=new Set(),resources=[];
 for(const {name,data} of files){
  const kind=Array.isArray(data)&&data.length&&data.every(r=>typeof r?.findRegex==='string'&&typeof r.disabled==='boolean')?'regex':
   typeof data?.custom_css==='string'?'theme':data?.type==='script'&&typeof data.content==='string'?'script':null;
  if(!kind||kinds.has(kind))throw Error('请各选一份主题、脚本，可附加一份正则');
  kinds.add(kind);resources.push({name,kind,data});
 }
 if(!kinds.has('theme')||!kinds.has('script'))throw Error('请同时选择主题和脚本');
 return {format:'capsule-style-1',resources};
}
export function merge(a,b,c,resolve,path=''){
 if(same(b,c)||same(a,c))return b;
 if(same(a,b))return c;
 if([a,b,c].every(x=>x&&typeof x==='object'&&!Array.isArray(x))){
  return Object.fromEntries([...new Set([...Object.keys(b),...Object.keys(c),...Object.keys(a)])].map(k=>[k,merge(a[k],b[k],c[k],resolve,path+'/'+k)]).filter(([,v])=>v!==undefined));
 }
 return resolve(path,a,b,c);
}
export function changes(a,b,p=''){
 if(same(a,b))return [];
 if([a,b].every(x=>x&&typeof x==='object'&&!Array.isArray(x)))return [...new Set([...Object.keys(a),...Object.keys(b)])].flatMap(k=>changes(a[k],b[k],p+'/'+k));
 return [{path:p,old:a,value:b}];
}
export function splitHints(base,personal){
 const rows=v=>Object.values(v?.entries||v?.data?.character_book?.entries||{});
 const hints=[];
 for(const a of rows(base)){
  const title=String(a.comment||a.name||'');
  const candidates=rows(personal).filter(b=>{
   const label=String(b.comment||b.name||'');
   const parts=label.split(/[｜|·:：]/);
   if(parts.length<2)return false;
   const name=parts.at(-1).trim();
   const family=parts[0].replace(/[^\p{L}\p{N}]/gu,'');
   return family.length>0&&title.includes(family)&&name.length>=2&&String(a.content||'').includes(name);
  });
  if(candidates.length>1)hints.push({title,targets:candidates.map(b=>b.comment||b.name)});
 }
 return hints;
}
export const pick=(obj,keys)=>Object.fromEntries(keys.filter(k=>obj?.[k]!==undefined).map(k=>[k,obj[k]]));
export function selfCheck(s){
 const v=pick(s,['enabled','mode','generalEnabled','characterEnabled','generalPresetId','characterBindings','injection','presets','references','referenceGroups','referencePlans','referencePlanBindings','defaultReferencePlanId']);
 const model=m=>pick(m,['id','name','provider','model','models','enabled','maxAttempts','primaryIndex','maxTokens','timeoutSeconds','candidatePriority','perModelAttempts','failureMode','contextMode','stream']);
 v.dualApi={...model(s.dualApi),fallbacks:(s.dualApi?.fallbacks||[]).map(model)};
 return clean(v);
}
