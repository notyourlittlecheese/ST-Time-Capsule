export const clean=v=>JSON.parse(JSON.stringify(v,(k,x)=>/^(api[_-]?key|endpoint|url|api_url|custom_url|proxy_password|reverse_proxy|password|secret|authorization|cookie|access_token|refresh_token|logs|runtimeLogs|chat_metadata|chatHistory|requestHeaders|custom_include_headers|custom_include_body|temporaryInstructions|pendingInstructionIds|persistentInstructionIds)$/i.test(k)?undefined:x));
export const canon=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
export const same=(a,b)=>canon(a)===canon(b);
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
export const pick=(obj,keys)=>Object.fromEntries(keys.filter(k=>obj?.[k]!==undefined).map(k=>[k,obj[k]]));
export function selfCheck(s){
 const v=pick(s,['enabled','mode','generalEnabled','characterEnabled','generalPresetId','characterBindings','injection','presets','references','referenceGroups','referencePlans','referencePlanBindings','defaultReferencePlanId']);
 const model=m=>pick(m,['id','name','provider','model','models','enabled','maxAttempts','primaryIndex','maxTokens','timeoutSeconds','candidatePriority','perModelAttempts','failureMode','contextMode','stream']);
 v.dualApi={...model(s.dualApi),fallbacks:(s.dualApi?.fallbacks||[]).map(model)};
 return clean(v);
}
