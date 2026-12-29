import { get } from './ui'

type Actions = { jump:()=>void, interact:()=>void, scan:()=>void, cancel:()=>void, blocked:()=>boolean, fixedCamera:()=>boolean }

export function bindControls(canvas:HTMLCanvasElement, actions:Actions) {
  const keys=new Set<string>()
  const capture=new AbortController()
  const options={signal:capture.signal}
  const view={yaw:0,pitch:.072,zoom:4.5}
  const pad=get('pad')
  const stick=pad.firstElementChild as HTMLElement
  let padX=0,padY=0,dashing=false,drag=-1,lastX=0,lastY=0
  const axis=['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight']
  function clearStick() {
    padX=padY=0
    stick.style.transform=''
  }
  function stop() {
    keys.clear()
    dashing=false
    dash.removeAttribute('aria-pressed')
    drag=-1
    clearStick()
    actions.cancel()
  }
  window.addEventListener('blur',stop,options)
  function toggleSprint(){
    dashing=!dashing
    dash.setAttribute('aria-pressed',String(dashing))
  }
  window.addEventListener('keydown',e=>{
    if(actions.blocked()||e.ctrlKey||e.metaKey||e.altKey)return
    if(axis.includes(e.code)){
      e.preventDefault()
      actions.cancel()
      if(e.code.startsWith('Shift')&&document.body.classList.contains('toggle-sprint')){
        if(!e.repeat)toggleSprint()
        return
      }
      keys.add(e.code)
    }
    if(e.code==='Space')e.preventDefault()
    if(e.repeat)return
    if(e.code==='Space')actions.jump()
    if(e.code==='KeyE'||e.code==='KeyF')actions.interact()
    if(e.code==='KeyQ')actions.scan()
  },options)
  window.addEventListener('keyup',e=>keys.delete(e.code),options)
  canvas.addEventListener('pointerdown',e=>{
    if(actions.blocked()||actions.fixedCamera()||drag!==-1)return
    actions.cancel()
    canvas.setPointerCapture(e.pointerId)
    lastX=e.clientX
    lastY=e.clientY
    drag=e.pointerId
  },options)
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerId!==drag||actions.blocked())return
    const sensitivity=e.pointerType==='touch'?.007:.0046
    view.yaw+=(e.clientX-lastX)*sensitivity
    view.pitch=Math.max(-.42,Math.min(1.15,view.pitch+(e.clientY-lastY)*sensitivity))
    lastX=e.clientX
    lastY=e.clientY
  },options)
  canvas.addEventListener('lostpointercapture',e=>{if(e.pointerId===drag)drag=-1},options)
  canvas.addEventListener('contextmenu',e=>e.preventDefault(),options)
  canvas.addEventListener('wheel',e=>{
    if(actions.blocked())return
    e.preventDefault()
    if(actions.fixedCamera())return
    view.zoom=Math.min(8,Math.max(2.75,view.zoom+e.deltaY*.004))
  },{...options,passive:false})
  function moveStick(e:PointerEvent) {
    if(!pad.hasPointerCapture(e.pointerId))return
    const bounds=pad.getBoundingClientRect()
    const x=e.clientX-bounds.x-bounds.width*.5,z=e.clientY-bounds.y-bounds.height*.5
    const mag=Math.max(28,Math.hypot(x,z))
    padX=x/mag
    padY=z/mag
    stick.style.transform='translate('+padX*29+'px,'+padY*29+'px)'
  }
  pad.addEventListener('pointerdown',e=>{
    actions.cancel()
    pad.setPointerCapture(e.pointerId)
    moveStick(e)
  },options)
  pad.addEventListener('pointermove',moveStick,options)
  pad.addEventListener('lostpointercapture',clearStick,options)
  get('jump').addEventListener('click',actions.jump,options)
  get('scan').addEventListener('click',actions.scan,options)
  const dash=get('dash')
  dash.addEventListener('pointerdown',e=>{
    if(actions.blocked())return
    if(document.body.classList.contains('toggle-sprint'))return toggleSprint()
    dashing=true
    dash.setPointerCapture(e.pointerId)
  },options)
  dash.addEventListener('lostpointercapture',()=>{if(!document.body.classList.contains('toggle-sprint'))dashing=false},options)
  dash.addEventListener('click',e=>{if(e.detail===0&&!actions.blocked())toggleSprint()},options)
  return {
    view,stop,
    get x(){return padX+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))},
    get z(){return padY+Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'))},
    get sprint(){return dashing||keys.has('ShiftLeft')||keys.has('ShiftRight')},
    release(){stop();capture.abort()},
  }
}
