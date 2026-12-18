// Exercise the real CLI and MCP handler in a new, disposable CODEX_HOME.
// No installed profile, desktop or gateway is used.
const {spawnSync}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const dir=path.resolve(__dirname,'../artifacts')
const exe=path.join(dir,'bin','LonglongMeter.exe')
const home=fs.mkdtempSync(path.join(dir,'journal-cli-'))
const folder=path.join(home,'plugins','marketplaces','longlong-local')
const lines=path.join(folder,'journal-lines.json')
const run=(args,input='')=>spawnSync(exe,args,{env:{...process.env,CODEX_HOME:home,LONGLONG_NO_UI:'1'},input,windowsHide:true,timeout:12000,encoding:'utf8'})
function add(...args){
  const data=run(['--journal-add',...args])
  assert.equal(data.error,undefined)
  return {...JSON.parse(data.stdout),status:data.status}
}
try{
  const a='龙龙给你留了 {count} 颗星。'
  assert.deepEqual(add('gpt','calls',a),{ok:true,code:'saved',status:0})
  assert.equal(add('gpt','calls',a).code,'duplicate')
  assert.equal(add('gpt','cache',a).status,2)
  assert.equal(add('gpt','calls').code,'invalid')
  const manual=JSON.parse(fs.readFileSync(lines,'utf8'))
  assert.deepEqual(manual,{schema:1,entries:[{actor:'gpt',topic:'calls',text:a}]})
  const entry={actor:'claude',topic:'any',text:'一页写完，给自己留一点空白。'}
  const req=(id,method,params={})=>JSON.stringify({jsonrpc:'2.0',id,method,params})
  const call=(id,args)=>req(id,'tools/call',{name:'add_journal_line',arguments:args})
  const payload=[req(1,'initialize'),req(null,'notifications/initialized'),req(2,'tools/list'),call(3,entry),call(4,entry),
    call(5,{...entry,path:'../wrong'}),call(6,{...entry,text:'<script>'}),call(7,{...entry,actor:'other'}),call(8,{}),
    req(9,'tools/call',{name:'current_usage',arguments:{}})]
  const mcp=run(['--mcp'],payload.join('\n')+'\n')
  assert.equal(mcp.status,0)
  const responses=mcp.stdout.trim().split(/\r?\n/).map(line=>JSON.parse(line).result)
  assert.equal(responses.length,9)
  const tool=responses[1].tools.find(t=>t.name==='add_journal_line')
  assert.equal(tool.annotations.readOnlyHint,false)
  assert.equal(tool.annotations.openWorldHint,false)
  assert.equal(tool.inputSchema.additionalProperties,false)
  assert.deepEqual(tool.inputSchema.properties.actor.enum.sort(),['claude','deepseek','gemini','gpt'])
  assert.deepEqual(tool.inputSchema.properties.topic.enum.sort(),['agents','any','cache','calls','messages','output','peak','rest','streak'])
  assert.deepEqual(responses.slice(2,8).map(r=>JSON.parse(r.content[0].text).code),['saved','duplicate','invalid','invalid','invalid','invalid'])
  assert.deepEqual(responses.slice(2,8).map(r=>r.isError),[false,false,true,true,true,true])
  assert(!mcp.stdout.includes(entry.text)&&!mcp.stdout.includes(a))
  assert.deepEqual(JSON.parse(fs.readFileSync(lines,'utf8')).entries,[...manual.entries,entry])
  assert.deepEqual(fs.readdirSync(folder),['journal-lines.json'])
  console.log('PASS CLI and MCP saved and deduplicated two Unicode templates, refused four malformed writes and returned no personal lines')
}finally{
  if(fs.existsSync(lines))fs.unlinkSync(lines)
  for(const d of [folder,path.dirname(folder),path.join(home,'plugins'),home])
    if(fs.existsSync(d)&&fs.readdirSync(d).length===0)fs.rmdirSync(d)
}
