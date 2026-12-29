import './stream.css'
import { icon } from './icons'
import { canStream, inspectHost, type HostState } from './launch'

const listeners = new AbortController()
const { signal } = listeners
const lobby = document.querySelector<HTMLElement>('#lobby')!
const viewport = document.querySelector<HTMLElement>('#stream')!
const connect = document.querySelector<HTMLButtonElement>('#connect')!
const label = connect.querySelector('span')!
const help = document.querySelector<HTMLButtonElement>('#help')!
const dialog = document.querySelector<HTMLDialogElement>('#controls')!
const status = document.querySelector<HTMLElement>('#lobby-status')!
const expand = document.querySelector<HTMLButtonElement>('#lobby-expand')!
connect.insertAdjacentHTML('afterbegin',icon('Play'))
help.insertAdjacentHTML('afterbegin',icon('BookOpen'))
help.onclick=()=>dialog.showModal()
expand.hidden=!document.fullscreenEnabled
expand.innerHTML=icon('Expand')
expand.onclick=async()=>{
  try {
    if(document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { status.textContent='전체 화면으로 전환할 수 없습니다.' }
}
document.addEventListener('fullscreenchange',()=>{
  expand.setAttribute('aria-label',document.fullscreenElement?'전체 화면 닫기':'전체 화면')
},{signal})

const preparing = {
  compile:'게임 모듈 빌드 중…', bake:'달 기지와 캐릭터 에셋 준비 중…',
  starting:'탐사 지역을 불러오는 중…',
}
const play = new URLSearchParams(location.search).get('play')
const external:string|undefined = import.meta.env.VITE_PIXEL_STREAM_URL
const signalling = external || location.origin.replace(/^http/,'ws')+'/pixel/'
let player:import('@epicgames-ps/lib-pixelstreamingfrontend-ue5.7').PixelStreaming|undefined
let timer=0, waitingForPlay=false, connecting=false, active=false
let closing=''
let streamed=false

// Use physical keys for Korean IME users. Only forward game bindings and
// release them on blur, even if the browser never receives the keyup.
const keys=new Map<string,number>(Object.entries({
  ArrowUp:38,ArrowDown:40,ArrowLeft:37,ArrowRight:39,ShiftLeft:16,ShiftRight:253,
  Enter:13,Space:32,Escape:27,Home:36,Equal:187,Minus:173,NumpadAdd:107,NumpadSubtract:109,
}))
for(const letter of 'ABCDEFGHJKMQSTW')keys.set('Key'+letter,letter.charCodeAt(0))
for(const digit of '123')keys.set('Digit'+digit,digit.charCodeAt(0))
const supportedCodes=new Set(keys.values())
function gameKey(event:KeyboardEvent){
  const physical=keys.get(event.code)
  if(physical)return physical
  // Remote desktops and virtual keyboards may omit the physical scan code.
  if(supportedCodes.has(event.keyCode))return event.keyCode
  if(event.key.length===1)return keys.get('Key'+event.key.toUpperCase())
  return keys.get(event.key)
}
const held=new Set<number>()
function releaseKeys(){
  for(const code of held)player?.toStreamerHandlers.get('KeyUp')?.([code])
  held.clear()
}
window.addEventListener('blur',releaseKeys,{signal})
document.addEventListener('keydown',event=>{
  if(!lobby.hidden || event.ctrlKey || event.metaKey || event.altKey)return
  const code=gameKey(event)
  if(!code)return
  event.preventDefault()
  if(held.has(code) || event.repeat)return
  held.add(code)
  player?.toStreamerHandlers.get('KeyDown')?.([code,0])
},{capture:true,signal})
document.addEventListener('keyup',event=>{
  const code=gameKey(event)
  if(code && held.delete(code))player?.toStreamerHandlers.get('KeyUp')?.([code])
},{capture:true,signal})

async function startHost(canImport:boolean):Promise<HostState> {
  let progress
  if(import.meta.env.DEV && canImport){
    const {load}=await import('./save')
    progress=await load()
  }
  const response=await fetch('/__astranoid', {
    method:'POST',cache:'no-store',signal:AbortSignal.timeout(8000),
    headers:{'Content-Type':'application/json'},body:JSON.stringify({progress})
  })
  if(!response.ok)throw Error('게임 서버에 연결할 수 없습니다.')
  return response.json()
}

async function launchBrowser(){
  // A failed WebRTC attempt may have installed SDK-wide input handlers.
  // Unload that document before creating a WebGL context.
  if(player){
    location.replace('/?play=web')
    return
  }
  if(dialog.open)dialog.close()
  help.disabled=true
  expand.disabled=true
  label.textContent='준비 중…'
  status.textContent='웹 버전 · 탐사 지역을 불러오는 중…'
  try {
    const {started}=await import('./main')
    await started
    listeners.abort()
    lobby.remove()
    viewport.remove()
    dialog.remove()
  } catch(error) {
    console.error(error)
    document.body.replaceChildren(lobby,dialog)
    help.disabled=false
    expand.disabled=false
    ready('게임 파일을 불러오지 못했습니다. 연결을 확인하고 다시 시도하세요.','다시 시작')
    connect.onclick=()=>location.reload()
  }
}

function unavailable(){
  if(streamed)ready('기지와 연결이 끊겼습니다. 다시 연결해 탐사를 이어가세요.')
  else return launchBrowser()
}
function ready(message:string,button='다시 연결'){
  clearTimeout(timer)
  releaseKeys()
  connecting=false
  lobby.hidden=false
  connect.disabled=false
  label.textContent=button
  status.textContent=message
}
function endStream(message:string){
  if(!active || closing)return
  closing=message
  clearTimeout(timer)
  releaseKeys()
  connect.disabled=true
  player?.disconnect()
}
async function stream(){
  status.textContent='기지에 연결 중…'
  if(!player){
    const [{Config,PixelStreaming},{Logger,LogLevel}]=await Promise.all([
      import('@epicgames-ps/lib-pixelstreamingfrontend-ue5.7'),
      import('@epicgames-ps/lib-pixelstreamingcommon-ue5.7')
    ])
    Logger.InitLogging(LogLevel.Warning,false)
    const config=new Config({useUrlParams:false,initialSettings:{
      ss:signalling,AutoConnect:false,AutoPlayVideo:true,StartVideoMuted:false,
      HoveringMouse:true,FakeMouseWithTouches:false,WaitForStreamer:false,
      MatchViewportRes:false,MaxReconnectAttempts:0,KeyboardInput:false,
    }})
    player=new PixelStreaming(config,{videoElementParent:viewport})
    // Epic's playStream event fires before the browser accepts playback.
    viewport.addEventListener('playing',event=>{
      if(!active || closing || !(event.target instanceof HTMLVideoElement))return
      clearTimeout(timer)
      streamed=true
      connecting=false
      waitingForPlay=false
      if(dialog.open)dialog.close()
      lobby.hidden=true
      viewport.focus()
    },true)
    player.addEventListener('playStreamRejected',()=>{
      if(!active || closing)return
      waitingForPlay=true
      ready('브라우저에서 재생을 허용하려면 버튼을 누르세요.','화면 재생')
    })
    player.addEventListener('webRtcDisconnected',()=>{
      if(!active)return
      active=false
      waitingForPlay=false
      held.clear()
      if(streamed)ready(closing || '기지와의 연결이 종료되었습니다.')
      else void launchBrowser()
      closing=''
    })
    player.addEventListener('streamerListMessage',event=>{
      if(!event.data.autoSelectedStreamerId)endStream('연결할 게임 화면을 찾지 못했습니다.')
    })
    player.addEventListener('subscribeFailed',()=>endStream('다른 탐사자가 접속 중입니다.'))
    const failure=()=>endStream('게임 연결이 끊겼습니다. 다시 연결하세요.')
    player.addEventListener('webRtcFailed',failure)
    player.addEventListener('dataChannelClose',failure)
    player.addEventListener('dataChannelError',failure)
    player.addEventListener('playStreamError',failure)
  }
  active=true
  timer=window.setTimeout(()=>endStream('영상 연결 시간이 초과되었습니다.'),25000)
  if(waitingForPlay) player.play()
  else player.connect()
}
async function chooseHost():Promise<HostState | undefined>{
  if(play==='web' || !window.RTCPeerConnection)return
  if(external)return {state:'online',canImport:false}
  return inspectHost()
}
const initial=chooseHost()
async function begin(){
  if(connecting || closing)return
  connecting=true
  connect.disabled=true
  label.textContent='준비 중…'
  try {
    if(!waitingForPlay){
      const host=streamed?await chooseHost():await initial
      if(!canStream(host))return unavailable()
      if(!external){
        let info=await startHost(host.canImport)
        let startingSince=0
        while(info.state==='compile' || info.state==='bake' || info.state==='starting'){
          if(info.state==='starting'){
            startingSince ||= Date.now()
            if(Date.now()-startingSince>120000)return unavailable()
          }
          status.textContent=preparing[info.state]
          await new Promise(done=>setTimeout(done,1800))
          const update=await inspectHost()
          if(!update)return unavailable()
          info=update
        }
        if(info.state!=='online')return unavailable()
      }
    }
    await stream()
  }catch{
    if(active)endStream('게임 서버와 연결할 수 없습니다.')
    else return unavailable()
  }
}
connect.onclick=begin
document.addEventListener('keydown',event=>{
  if(event.key==='Enter' && !dialog.open && !lobby.hidden && event.target===document.body) connect.click()
},{signal})
window.addEventListener('pagehide',()=>endStream('기지와의 연결이 종료되었습니다.'),{signal})

async function initialize(){
  if(play==='1' || play==='web')return begin()
  const info=await initial
  if(connecting || active || streamed)return
  if(!canStream(info)){
    status.textContent='웹 버전 · 이 브라우저에서 플레이'
    document.getElementById('guide-keys')!.textContent='목표 선택 · H'
    document.getElementById('guide-actions')!.textContent='자동 이동 · 탐사 수첩'
    document.getElementById('map-keys')!.textContent='M · J · B'
    document.getElementById('map-actions')!.textContent='지도 · 일지 · 내 부지'
    return
  }
  status.textContent='Unreal Engine 5.7 · 실시간 스트리밍'
  if(import.meta.env.DEV && info.canImport){
    const {load}=await import('./save')
    const previous=await load().catch(()=>null)
    if(previous && !connecting && !active && !streamed){
      status.textContent='이 브라우저의 탐사 기록을 로컬 Unreal 게임으로 가져옵니다.'
      label.textContent='이어하기'
    }
  }
}
void initialize()
