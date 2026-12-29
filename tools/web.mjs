import { createServer } from 'node:http'
import { createHmac } from 'node:crypto'
import { createReadStream, existsSync, readdirSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { signalling } from './signalling.mjs'
import { packagedGame, profile, sessionSlot } from './web-session.mjs'

const contentTypes = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png',
  '.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'
}

function websiteFiles() {
  const root=resolve('dist')
  if (!existsSync(join(root,'index.html'))) throw Error('npm run build 명령으로 웹 플레이어를 먼저 빌드하세요.')
  const files = new Map([['/',join(root,'index.html')],['/index.html',join(root,'index.html')]])
  for (const dir of ['assets','art']) {
    for (const file of readdirSync(join(root,dir),{withFileTypes:true})) {
      if (file.isFile() && contentTypes[extname(file.name)])
        files.set('/'+dir+'/'+file.name,join(root,dir,file.name))
    }
  }
  return files
}

// A TURN REST credential expires. Its signing secret stays on the host.
function connectivity() {
  const stun=process.env.ASTRANOID_STUN
  const urls=process.env.ASTRANOID_TURN?.split(',').map(value=>value.trim())
  const key=process.env.ASTRANOID_TURN_SECRET
  if (urls && (!key || urls.some(url=>!/^turns?:/.test(url)))) throw Error('TURN URL과 공유 키를 확인하세요.')
  return ({peerId})=>{
    const iceServers=stun ? [{urls:stun}] : []
    if (urls) {
      const username=(Math.floor(Date.now()/1000)+3600)+':'+peerId
      const credential=createHmac('sha1',key).update(username).digest('base64')
      iceServers.push({urls,username,credential})
    }
    return {iceServers}
  }
}

export function serve({port=5173,streamerPort=8888,runtime=packagedGame(streamerPort)}={}) {
  const host='127.0.0.1'
  const local='http://'+host+':'+port
  const origin=process.env.ASTRANOID_ORIGIN || local
  const secure=origin.startsWith('https://')
  const expectedHost=new URL(origin).host
  if (new URL(origin).origin!==origin || (!secure && origin!==local))
    throw Error('ASTRANOID_ORIGIN은 끝에 /가 없는 HTTPS 사이트 주소여야 합니다.')
  const files=websiteFiles()
  const slot=sessionSlot(runtime,secure,()=>signal.streamerRegistry.streamers.some(s=>s.streaming))
  const site=createServer((request,response)=>{
    const path=request.url.split('?')[0]
    response.setHeader('X-Content-Type-Options','nosniff')
    response.setHeader('X-Frame-Options','SAMEORIGIN')
    response.setHeader('Cache-Control','no-store')
    if (request.headers.host!==expectedHost) return response.writeHead(403).end()
    if (path==='/__astranoid') {
      const start=request.method==='POST'
      if (start && (request.headers.origin!==origin || request.headers['content-type']!=='application/json'))
        return response.writeHead(403).end()
      if (!start && request.method!=='GET') return response.writeHead(405).end()
      request.resume()
      const state=start ? slot.start(request,response) : slot.state(profile(request,secure))
      response.writeHead(200,{'Content-Type':'application/json'})
      return response.end(JSON.stringify({state,canImport:false}))
    }
    if (!['HEAD','GET'].includes(request.method)) return response.writeHead(405).end()
    const filename=files.get(path)
    if (!filename) return response.writeHead(404).end()
    if (path.startsWith('/assets/')) response.setHeader('Cache-Control','public,max-age=31536000,immutable')
    else if (path.startsWith('/art/')) response.setHeader('Cache-Control','public,max-age=3600')
    response.setHeader('Content-Type',contentTypes[extname(filename)])
    if (request.method==='HEAD') return response.end()
    const body=createReadStream(filename)
    response.once('close',()=>body.destroy())
    body.once('error',()=>response.destroy())
    body.pipe(response)
  })
  const signal=signalling({
    httpServer:site,streamerPort,peerOptionsProvider:connectivity(),
    playerWsOptions:{path:'/pixel/',verifyClient:({origin:source,req})=>
      source===origin && req.headers.host===expectedHost && signal.playerRegistry.empty() && slot.canJoin(req)}
  })
  signal.playerRegistry.on('added',slot.onJoin)
  signal.playerRegistry.on('removed',slot.onLeave)
  site.listen(port,host,()=>console.log('Astranoid · '+origin+'  →  '+local))
  return {site,slot}
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const {slot}=serve({port:Number(process.env.PORT || 5173)})
  for (const event of ['SIGINT','SIGTERM']) process.once(event,()=>{ slot.stop(); process.exit(0) })
}
