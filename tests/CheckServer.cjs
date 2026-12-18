// Run only against the disposable, unauthenticated test profile.
const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')
const path = require('node:path')
const home = path.resolve(__dirname, '../artifacts/install-test/codex-test-home')
const p = spawn(process.argv[2], ['app-server','--stdio'], {
  cwd:path.dirname(home),env:{...process.env, CODEX_HOME:home, LONGLONG_NO_UI:'1'}, windowsHide:true,stdio:['pipe','pipe','pipe']
})
let ok=false, done=false, step=0, server=''
function end(pass, reason) {
  if(done) return
  done=true;ok=pass; console.log(reason)
  p.stdin.end()
  setTimeout(()=>{if(p.exitCode===null) p.kill()},1000).unref()
}
const timer=setTimeout(()=>end(false,'Test server did not report meter integration on time'),16000)
p.on('close',()=>{clearTimeout(timer);process.exitCode=ok?0:1})
p.on('error',e=>end(false,e.code))
p.stderr.on('data',d=>{const s=d.toString();if(s.includes('longlong_meter')) console.log(s.slice(-500))})
const send=(method,id,params={})=>p.stdin.write(JSON.stringify({jsonrpc:'2.0',method,id,params})+'\n')
createInterface({input:p.stdout}).on('line',line=>{
  if(done) return
  let r;try { r=JSON.parse(line) } catch {return}
  if(r.id===1 && r.result) {
    send('initialized')
    send('mcpServerStatus/list',2,{})
  } else if(r.id===2) {
    if(r.error) return end(false,JSON.stringify(r.error))
    const item=r.result.data.find(s=>s.name.includes('longlong_meter'))
    if(item && item.tools?.current_usage && item.tools?.show_meter && item.tools?.add_journal_line) {
      server=item.name
      send('thread/start',4,{ephemeral:true,cwd:path.dirname(home),approvalPolicy:'never',sandbox:'read-only'})
      return
    }
    if(++step>=5) return end(false,'No meter tools in app-server status: '+JSON.stringify(item || r.result.data.map(s=>s.name)).slice(0,600))
    setTimeout(()=>{if(!done)send('mcpServerStatus/list',2,{})},1500)
  } else if(r.id===4) {
    if(r.error) return end(false,JSON.stringify(r.error))
    send('mcpServer/tool/call',3,{threadId:r.result.thread.id,server,tool:'current_usage',arguments:{}})
  } else if(r.id===3) {
    if(r.error) return end(false,JSON.stringify(r.error))
    if(r.result?.isError || !r.result?.content?.[0]?.text) return end(false,'Meter did not return a result')
    const decoded=JSON.parse(r.result.content[0].text)
    return end(decoded.selection==='none','All three tools registered, current_usage returned an empty state on a fresh profile: '+decoded.selection)
  } else if(r.id===1 && r.error) end(false,JSON.stringify(r.error))
})
send('initialize',1,{clientInfo:{name:'meter-test',version:'1.0.0'},capabilities:{experimentalApi:true}})
