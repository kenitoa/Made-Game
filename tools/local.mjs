import { createServer, preview } from 'vite'
import { signalling } from './signalling.mjs'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { engineRoot, prepare, run } from './unreal.mjs'

const host='127.0.0.1'
const production=process.argv.includes('--preview')
const options={host,port:5173,strictPort:true,
  proxy:{'/pixel/':{target:'ws://127.0.0.1:8889',ws:true}}}
// Install before the HTML fallback, including after a Vite config reload.
function registerHost({middlewares}) {
  middlewares.use('/__astranoid',(req,res)=>{
    local(req,res).catch(error=>{ console.error(error);res.writeHead(400);res.end() })
  })
}
const plugins=[{name:'astranoid-host',configureServer:registerHost,configurePreviewServer:registerHost}]
const server=production ? await preview({plugins,preview:options}) : await createServer({
  plugins,
  server:{...options,watch:{ignored:['**/Unreal/**']},
    fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/Unreal/**']}}
})
const origin='http://'+host+':5173'
const signal=signalling({
  playerPort:8889,
  playerWsOptions:{host,verifyClient:info=>info.origin===origin}
})

let phase='idle', game
const saved='Unreal/Saved/'
const hasSave=()=>[0,1].some(slot=>existsSync(saved+'SaveGames/Astranoid'+slot+'.sav'))
const connected=()=>signal.streamerRegistry.streamers.some(streamer=>streamer.streaming)
const stopFile=saved+'LocalStop'
let idleTimer

// Give refreshes and brief network interruptions time to rejoin. The engine
// checks the marker only in local mode and saves via EndPlay before exiting.
function stopGame() {
  if (!game) return
  mkdirSync(saved,{recursive:true})
  writeFileSync(stopFile,'')
}
function scheduleStop(ms) {
  clearTimeout(idleTimer)
  if (game) idleTimer=setTimeout(()=>{
    if (signal.playerRegistry.empty()) stopGame()
  },ms)
}
signal.playerRegistry.on('added',()=>clearTimeout(idleTimer))
signal.playerRegistry.on('removed',()=>scheduleStop(120000))

async function launch(root,progress) {
  try {
    await prepare(root, step=>{ phase=step })
    phase='starting'
    if (progress && !hasSave() && !existsSync(saved+'Import.json')) {
      mkdirSync(saved,{recursive:true})
      writeFileSync(saved+'Import.json',JSON.stringify(progress),{flag:'wx'})
    }
    rmSync(stopFile,{force:true})
    game=run(root)
    scheduleStop(600000)
    game.once('error',error=>{ console.error(error);phase='failed';game=undefined })
    game.once('exit',code=>{
      clearTimeout(idleTimer)
      rmSync(stopFile,{force:true})
      game=undefined
      phase=code===0?'idle':'failed'
    })
  } catch (error) {
    console.error(error)
    phase='failed'
  }
}

async function local(request,response) {
  const reply=(status,body)=> {
    response.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'})
    response.end(JSON.stringify(body))
  }
  if(request.headers.host!=='127.0.0.1:5173') return reply(403,{})
  const root=engineRoot()
  const status=()=>({state:connected()?'online':!root?'missing':phase,
    canImport:!production&&!connected()&&!game&&!hasSave()&&!existsSync(saved+'Import.json')})
  if(request.method==='GET')return reply(200,status())
  if(request.method!=='POST'||request.headers.origin!==origin||
      request.headers['content-type']!=='application/json')return reply(403,{})
  if(!root||connected()||!['idle','failed'].includes(phase))return reply(200,status())
  let body=''
  request.setEncoding('utf8')
  for await(const chunk of request){
    body+=chunk
    if(body.length>131072)return reply(413,{})
  }
  const data=JSON.parse(body)
  let progress
  if(data.progress && status().canImport) {
    const {isProgress}=await server.ssrLoadModule('/src/save.ts')
    if(data.progress.schema!==5||!isProgress(data.progress))return reply(400,{})
    if(!status().canImport) return reply(409,{})
    progress=data.progress
  }
  if(!connected()&&['idle','failed'].includes(phase))void launch(root,progress)
  reply(200,status())
}

if (!production) await server.listen()
server.printUrls()
process.once('exit',stopGame)
for(const event of ['SIGINT','SIGTERM'])process.once(event,()=>process.exit(0))
