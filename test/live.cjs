const {chromium}=require('playwright');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),{spawn}=require('node:child_process'),assert=require('node:assert/strict'),wait=require('node:timers/promises').setTimeout;
const source=path.resolve(process.argv[2]||'./SillyTavern');
const base=fs.mkdtempSync(path.join(process.env.TC_TEST_ROOT||require('node:os').tmpdir(),'tc-live-'));
const st=path.join(base,'host');
let port,url;
function prepare(){
 assert.equal(JSON.parse(fs.readFileSync(path.join(source,'package.json'),'utf8')).version,'1.19.1');
 fs.mkdirSync(st);
 for(const name of ['src','default','public','server.js','package.json','package-lock.json','webpack.config.js','plugins/package.json']){
  fs.cpSync(path.join(source,name),path.join(st,name),{recursive:true,filter:p=>path.basename(p)!=='third-party'});
 }
 fs.cpSync(path.join(source,'node_modules'),path.join(st,'node_modules'),{recursive:true,verbatimSymlinks:true});
}
const env={...process.env,CAPSULE_DIR:path.join(base,'git')};
for(const k of Object.keys(env)) if(/^(CAPSULE_(?!DIR)|GITHUB_|GH_|SILLYTAVERN_|OPENAI_|GIT_)/i.test(k))delete env[k];
let server,browser,page,mode='normal',seen=[],actions=[],errors=[];
const mock=http.createServer(async(req,res)=>{
 let raw='';for await(const x of req)raw+=x;
 if(!req.url.endsWith('chat/completions'))return res.end('{}');
 const input=JSON.parse(raw);
 seen.push({model:input.model,stream:input.stream,mode});console.log(seen.at(-1));
 if(mode==='drop')return req.socket.destroy();
 if(mode==='slow')await wait(3600);
 res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache'});
 for(const delta of [{reasoning_content:'思考'},{content:'收到'},{content:'回复'}]){
   res.write('data: '+JSON.stringify({choices:[{index:0,delta}]})+'\n\n');await wait(80);
 }
 res.end('data: [DONE]\n\n');
});
async function run(){
 prepare();
 const probe=http.createServer();
 await new Promise(r=>probe.listen(0,'127.0.0.1',r));
 port=probe.address().port;url='http://127.0.0.1:'+port;
 await new Promise(r=>probe.close(r));
 await new Promise(r=>mock.listen(0,'127.0.0.1',r));
 for(const [from,to] of [['extension','public/scripts/extensions/third-party/time-capsule'],['server','plugins/time-capsule']])fs.cpSync(path.join(__dirname,'..',from),path.join(st,to),{recursive:true});
 const cfg=fs.readFileSync(path.join(st,'default/config.yaml'),'utf8').replace('enableServerPlugins: false','enableServerPlugins: true').replace('enableServerPluginsAutoUpdate: true','enableServerPluginsAutoUpdate: false').replace(/(browserLaunch:[\s\S]*?enabled: )true/,'$1false').replace('autoDownload: true','autoDownload: false').replace('enableDownloadableTokenizers: true','enableDownloadableTokenizers: false');
 fs.writeFileSync(path.join(base,'config.yaml'),cfg);
 const log=fs.openSync(path.join(base,'st.log'),'w');
 console.log(base);
 server=spawn(process.execPath,['server.js','--port',String(port),'--configPath',path.join(base,'config.yaml')],{cwd:st,env,windowsHide:true,stdio:['ignore',log,log]});
 for(let i=0;;i++){if(server.exitCode!==null||i>=360)throw Error('server not ready');if(await fetch(url).then(r=>r.ok).catch(()=>false))break;await wait(300)}
 browser=await chromium.launch({...(process.env.TC_CHROME?{executablePath:process.env.TC_CHROME}:{channel:'chrome'}),headless:true});
 page=await browser.newPage({viewport:{width:390,height:814},locale:'zh-CN'});
 page.setDefaultTimeout(30000);
 page.on('pageerror',e=>{errors.push(e.message);console.log('JS',e.message)});
 page.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,140))});
 page.on('dialog',d=>d.accept());
 page.on('request',r=>{if(r.url().endsWith('time-capsule/action'))actions.push(r.postDataJSON().op)});
 await page.route('**/*',r=>{
  const target=r.request().url();
  if(target.startsWith(url+'/api/horde/'))return r.fulfill({json:[]});
  return target.startsWith(url+'/')?r.continue():r.abort();
 });
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#tc-launch',{state:'attached',timeout:24000});
 await wait(1200);

 await page.evaluate(()=>{for(const d of document.querySelectorAll('dialog[open]'))d.close();document.querySelector('#tc-launch').click()});
 const click=t=>page.locator('#tc-panel').getByRole('button',{name:t,exact:true}).first().click();
 await click('初始化本地仓库');
 await page.getByText('一键备份',{exact:true}).waitFor();
 await page.waitForFunction(()=>document.querySelector('#tc-panel output').innerText.includes('仅本地'));
 const views=async()=>{
  for(const width of [320,390]){
   await page.setViewportSize({width,height:814});
   assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#tc-panel button,#tc-panel main,#tc-panel footer')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.tagName+' '+e.innerText.slice(0,16))),[]);
  }
 };
 await views();
 const first=page.locator('#tc-panel main label input').first(),countText=page.locator('#tc-panel .tc-count');
 const original=await countText.innerText();await first.click();assert.notEqual(await countText.innerText(),original);await first.click();assert.equal(await countText.innerText(),original);
 for(let i=0;i<2;i++){await click('查看差异');await page.locator('#tc-panel .tc-diff').waitFor();await page.locator('#tc-panel footer button:disabled').waitFor({state:'hidden'})}
 assert.equal(await page.locator('#tc-panel .tc-diff').count(),1);
 await page.locator('#tc-panel main').evaluate(m=>m.scrollTop=0);
 await page.screenshot({path:path.join(base,'before.png')});
 await click('一键备份');
 await page.waitForFunction(()=>/未完成|仅保存在本地/.test(document.querySelector('#tc-panel output').textContent));
 assert.match(await page.locator('#tc-panel output').innerText(),/仅保存在本地/);
 for(const [idx,t] of ['历史','合并','设置'].entries()){
  await click(t);
  if(idx===0)await page.locator('#tc-panel main details summary').first().waitFor();
  if(idx===1)await page.locator('#tc-panel .tc-picker').last().waitFor();
  if(idx===2)await page.getByText('归档所选',{exact:true}).waitFor();
  await wait(250);
  await views();
  await page.screenshot({path:path.join(base,'tab'+idx+'.png')});
  if(idx===0){
   const q=page.getByPlaceholder('搜索日期、提交号、说明或收藏名');
   const short=(await page.locator('#tc-panel .tc-record summary small').first().innerText()).slice(-8);
   await q.fill('nothing-found');assert.equal(await page.locator('#tc-panel .tc-record:visible').count(),0);
   await q.fill(short.toUpperCase());assert.equal(await page.locator('#tc-panel .tc-record:visible').count(),1);
   await page.locator('#tc-panel main details summary').first().click();
   await click('校验快照');await page.waitForFunction(()=>document.querySelector('#tc-panel output').innerText.includes('校验通过'));
   console.log('verified',await page.locator('#tc-panel output').innerText());
  }
  if(idx===2){
   const filter=page.getByPlaceholder('搜索角色卡');
   await page.locator('#tc-panel main label').filter({hasText:'.png'}).first().click();
   await filter.fill('no-such-character-example');
   await page.getByText('包含搜索范围外已勾选的 1 张角色卡').waitFor();
   assert.equal(await page.locator('#tc-panel main label:visible').filter({hasText:'.png'}).count(),0);
  }
 }
 await click('关闭');
 await page.evaluate(async port=>{
  const o=await import('/scripts/openai.js'),c=window.SillyTavern.getContext();
  Object.assign(o.oai_settings,{chat_completion_source:'custom',custom_url:'http://127.0.0.1:'+port+'/v1',custom_model:'local-test',stream_openai:true,show_thoughts:true});
  window.tcApi=async (op,fields={})=>{const r=await fetch('/api/plugins/time-capsule/action',{method:'POST',headers:c.getRequestHeaders(),body:JSON.stringify({op,...fields})});if(!r.ok)throw Error(await r.text());return r.json()};
  await window.tcApi('auto',{enabled:true});localStorage.setItem('tc-auto-v1','yes');
  window.doTest=async ()=>{
   const output=[];
   try{const gen=await o.sendOpenAIRequest('normal',[{role:'user',content:'test'}]);
    for await(const x of gen())output.push([x.text,x.state.reasoning]);
    return output;
   }catch(e){return {error:String(e)}}
  };
 },mock.address().port);
 for(mode of ['normal','slow','drop','retry']){
  const before=seen.length;
  if(mode==='slow')await page.evaluate(async()=>{
   const c=SillyTavern.getContext();
   await c.eventSource.emit(c.eventTypes.GENERATION_STARTED,'normal',{},false);
   await c.eventSource.emit(c.eventTypes.SETTINGS_UPDATED);
  });
  const response=page.evaluate(()=>window.doTest());
  if(mode==='slow'){
   await wait(200);
   console.log('concurrent scan',await page.evaluate(()=>tcApi('scan')));
  }
  const out=await Promise.race([response,wait(20000,null,{ref:false}).then(()=>{throw Error('stream timeout')})]);console.log(mode,out);
  assert.equal(seen.length,before+1);assert.equal(seen.at(-1).stream,true);
  if(mode==='drop')assert.match(out.error,/502/);
  else assert.deepEqual(out.at(-1),['收到回复','思考']);
  if(mode==='slow'){
   assert.equal(actions.includes('draft'),false);
   await page.evaluate(async()=>{const c=SillyTavern.getContext();await c.eventSource.emit(c.eventTypes.GENERATION_ENDED,0)});
   for(let i=0;i<50&&!actions.includes('draft');i++)await wait(100);assert.ok(actions.includes('draft'));
  }
 }
 const count=actions.filter(k=>k==='draft').length;
 await page.evaluate(async()=>{
   const c=SillyTavern.getContext();
   await c.eventSource.emit(c.eventTypes.GENERATION_STARTED,'normal',{},false);
   await c.eventSource.emit(c.eventTypes.SETTINGS_UPDATED);
 });
 await wait(18500);
 assert.equal(actions.filter(k=>k==='draft').length,count+1);
 console.log('actions',actions,errors);
 assert.ok(actions.includes('backup'));assert.deepEqual(errors,[]);
}
run().catch(async e=>{console.error(e);process.exitCode=1;if(page)console.log(await page.evaluate(()=>[document.querySelector('#tc-panel')?.innerText.slice(0,450),document.querySelector('dialog[open]')?.innerText.slice(0,200)]).catch(()=>null));if(fs.existsSync(path.join(base,'st.log')))console.log(fs.readFileSync(path.join(base,'st.log'),'utf8').slice(-900))}).finally(async()=>{await browser?.close();server?.kill();mock.closeAllConnections();mock.close()});
