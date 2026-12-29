import * as T from 'three'
import type { createAvatar } from './avatar'
import { clearFloor, stationAt, type Habitat, type Station } from './habitatPlan'
import { createHabitatFurniture } from './habitatFurniture'
import { createHabitatShell } from './habitatShell'
import { get, notify } from './ui'
import { sound } from './sound'
import './habitat.css'

type View={yaw:number,pitch:number,zoom:number}
type Hooks={
  blocked:()=>boolean
  exit:(serviced:boolean)=>void
  remember:(setting:string,on:boolean)=>void
}
const themes={
  living:{accent:0xf18b42,station:'휴식 캡슐',action:'휴식하기'},
  science:{accent:0x16bba8,station:'수경 재배조',action:'생체 신호 분석'},
  engineering:{accent:0xf7a32d,station:'정비대',action:'활공 장치 조정'},
}
// Approach each device from the central aisle. All three targets are on
// unobstructed floor even if the user starts behind a piece of furniture.
const targets={
  equipment:[-2.52,-.5, -Math.PI/2],
  console:[0,-2.38,0],
  lights:[2.52,.65, Math.PI/2],
}
type Device=keyof typeof targets
const devices=Object.keys(targets) as Device[]
// The instruments and their shelves share one draw, so pick their volumes
// directly instead of casting against every triangle of the combined mesh.
const bounds={
  console:new T.Box3(new T.Vector3(-1.25,0,-4.25),new T.Vector3(1.25,2.27,-3.15)),
  equipment:new T.Box3(new T.Vector3(-4.68,0,-2.3),new T.Vector3(-3.32,2.4,1.3)),
  lights:new T.Box3(new T.Vector3(3.32,0,-.6),new T.Vector3(4.68,2.54,1.9)),
}
const {cos,sin,atan2,hypot}=Math
const {clamp,lerp}=T.MathUtils
const turn=(d:number)=>atan2(sin(d),cos(d))

// Reuse the same DOM nodes across visits. A room owns only its meshes and
// handlers, never a second WebGL context, animation loop or player model.
const ui=document.createElement('section')
ui.id='habitat'
ui.setAttribute('aria-label','실내 탐사')
ui.innerHTML=`<header><small></small><strong></strong></header>
  <button id="roomExit">실외로</button>
  <button id="roomUse" hidden><kbd>E</kbd><span></span></button>
  <div id="roomDevices" role="group" aria-label="설비로 이동"></div>`
const shortcuts=devices.map(()=>{
  const node=document.createElement('button')
  ui.querySelector('#roomDevices')!.append(node)
  return node
})

export function openHabitat(renderer:T.WebGLRenderer,avatar:ReturnType<typeof createAvatar>,
  room:Habitat,view:View,flags:string[],hooks:Hooks){
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(62,1,.046,40)
  const theme=themes[room.theme]
  const shell=createHabitatShell(scene,theme.accent)
  const furniture=createHabitatFurniture(scene,room.theme,theme.accent)
  const outside={...view}
  const lightFlag='night/'+room.id,projectionFlag='standby/'+room.id
  let night=flags.includes(lightFlag),hologram=!flags.includes(projectionFlag),serviced=false
  let x=0,z=1.35,previousX=x,previousZ=z,heading=0,oldHeading=0,speed=0,stride=0,time=0
  let target:Device|undefined,aisle=false
  let near:Station|undefined
  view.yaw=0;view.pitch=.195;view.zoom=3.55
  const play=get('play')
  play.append(ui)
  play.classList.add('inRoom')
  scene.add(avatar.root)
  const exit=get('roomExit'),useButton=get('roomUse'),label=useButton.querySelector('span')!
  ui.querySelector('strong')!.textContent=room.label
  const names={equipment:theme.station,console:'궤도 홀로그램',lights:'조명 제어'}

  function refresh(){
    useButton.hidden=!near
    label.textContent=near==='exit'?'실외로 나가기':near==='lights'?(night?'주간 조명 켜기':'야간 조명 켜기')
      :near==='equipment'?(serviced?'지원 효과 확인':theme.action):hologram?'홀로그램 끄기':'홀로그램 켜기'
    ui.querySelector('small')!.textContent=room.id.toUpperCase()+'　/　'+(night?'야간 조명':'주간 조명')
    for(let i=0;i<devices.length;i++){
      const device=devices[i],node=shortcuts[i]
      node.classList.toggle('current',near===device||target===device)
      node.textContent=target===device?'이동 중':near===device?label.textContent:names[device]
      node.title=target===device?'이동 취소':near===device?label.textContent:names[device]+'로 이동'
    }
  }
  function cancel(){
    if(!target)return
    target=undefined
    refresh()
  }
  function leave(){
    if(!hooks.blocked())hooks.exit(serviced)
  }
  function use(){
    if(hooks.blocked())return
    cancel()
    if(!near)return notify('아래 설비 이름을 누르거나 가까이 다가가세요.')
    if(near==='exit')return leave()
    if(near==='lights'){
      night=!night
      hooks.remember(lightFlag,night)
    }else if(near==='console'){
      hologram=!hologram
      hooks.remember(projectionFlag,!hologram)
    }else{
      serviced=true
      const effect=room.theme==='science'?'별빛 조각과 탐사 지점이 강조됩니다.'
        :room.theme==='living'?'달릴 때 추진력 소모가 절반으로 줄어듭니다.':'활공할 때 추진력 소모가 절반으로 줄어듭니다.'
      notify('실외로 나가면 45초 동안 '+effect)
    }
    sound(near==='lights'?'relay':'record')
    refresh()
  }
  exit.onclick=leave
  useButton.onclick=use
  function select(device:Device){
    if(hooks.blocked())return
    if(target===device)return cancel()
    if(near===device)return use()
    target=device
    // Walk clear of side cabinets before turning towards the device.
    aisle=Math.abs(x)>2.61||z< -2.65
    refresh()
  }
  shortcuts.forEach((node,i)=>{node.onclick=()=>select(devices[i])})
  const canvas=renderer.domElement
  const ray=new T.Raycaster(),ndc=new T.Vector2(),point=new T.Vector3()
  let tap=-1,startX=0,startY=0
  function down(e:PointerEvent){
    if(!e.isPrimary||e.button!==0||hooks.blocked())return
    tap=e.pointerId
    startX=e.clientX;startY=e.clientY
  }
  function up(e:PointerEvent){
    if(e.pointerId!==tap)return
    tap=-1
    if(hypot(e.clientX-startX,e.clientY-startY)>6||hooks.blocked())return
    ndc.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight)
    ray.setFromCamera(ndc,camera)
    let closest:Device|undefined,range=Infinity
    for(const device of devices){
      if(!ray.ray.intersectBox(bounds[device],point))continue
      const d=point.distanceToSquared(camera.position)
      if(d<range){closest=device;range=d}
    }
    if(closest)select(closest)
  }
  canvas.addEventListener('pointerdown',down)
  canvas.addEventListener('pointerup',up)
  refresh()
  function step(dx:number,dz:number,dt:number){
    previousX=x;previousZ=z;oldHeading=heading
    let mx=dx*cos(view.yaw)-dz*sin(view.yaw),mz=dx*sin(view.yaw)+dz*cos(view.yaw)
    if(dx||dz)cancel()
    if(target){
      const [tx,tz,face]=targets[target]
      // First move inwards, keeping clear of the console at the back wall.
      if(aisle&&Math.abs(x)<=2.6&&z>=-2.65)aisle=false
      mx=aisle?clamp(x,-2.4,2.4)-x:tx-x
      mz=aisle?Math.max(z,-2.48)-z:tz-z
      const distance=hypot(mx,mz)
      if(!aisle&&distance<.075){
        mx=mz=0
        heading=face
        cancel()
      }else{
        mx/=distance;mz/=distance
      }
      const reduced=document.body.classList.contains('reduced')
      if(!reduced){
        view.yaw+=turn(face-view.yaw)*Math.min(1,dt*5)
        view.pitch=lerp(view.pitch,.18,dt*5)
      }
    }
    const strideLength=3.65*dt/Math.max(1,hypot(mx,mz))
    if(clearFloor(x+mx*strideLength,z))x+=mx*strideLength
    if(clearFloor(x,z+mz*strideLength))z+=mz*strideLength
    const moved=hypot(x-previousX,z-previousZ)
    speed=moved/dt
    if(speed>.1)heading+=turn(atan2(mx,-mz)-heading)*dt*15
    stride+=moved
    if(stride>1.3){stride=0;sound('metal')}
    const station=stationAt(x,z)
    if(near!==station){near=station;refresh()}
  }
  function resize(){
    camera.aspect=innerWidth/innerHeight
    camera.fov=camera.aspect<1?74:62
    camera.updateProjectionMatrix()
  }
  resize()
  let follow=2.92,shoulder=1
  function render(dt:number,fraction:number){
    const a=lerp(previousX,x,fraction),b=lerp(previousZ,z,fraction)
    avatar.root.position.set(a,0,b)
    avatar.root.rotation.y=-lerp(oldHeading,heading,fraction)
    avatar.animate(dt,speed,false,false)
    const pitch=clamp(view.pitch,-.24,.64)
    const ax=-sin(view.yaw)*cos(pitch),az=cos(view.yaw)*cos(pitch)
    let arm=Math.min(4.1,view.zoom)
    for(let d=.08;d<=arm;d+=.08){
      if(!clearFloor(a+ax*d,b+az*d)){arm=d-.04;break}
    }
    follow=arm<follow?arm:lerp(follow,arm,1-Math.exp(-8*dt))
    // Switch to an eye-level view when backed against a bulkhead.
    const eye=lerp(1.58,1.29,T.MathUtils.smoothstep(follow,.68,2.6))
    avatar.root.visible=follow>1.05
    // Shift over the right shoulder, leaving the active instrument in view.
    // Reduce the offset for narrow viewports and tight corners.
    const offset=Math.min(.68,camera.aspect*.47)*T.MathUtils.smoothstep(follow,1.05,2.85)
    const sx=cos(view.yaw)*offset,sz=sin(view.yaw)*offset
    const cx=a+ax*follow,cz=b+az*follow
    // Keep both the middle and far end of the camera arm clear when orbiting.
    let allowed=1
    for(let i=1;i<=4;i++){
      if(!clearFloor(a+ax*follow*i/4+sx,b+az*follow*i/4+sz)){allowed=0;break}
    }
    shoulder=allowed<shoulder?allowed:lerp(shoulder,allowed,1-Math.exp(-6*dt))
    camera.position.set(cx+sx*shoulder,eye+sin(pitch)*follow,cz+sz*shoulder)
    camera.lookAt(a+sx*shoulder,eye,b+sz*shoulder)
    if(!document.body.classList.contains('reduced'))time+=dt
    shell.update(time,a,b,night)
    furniture.update(time,hologram,serviced,night)
    renderer.render(scene,camera)
  }
  return {render,step,use,resize,cancel,dispose(){
    Object.assign(view,outside)
    avatar.root.visible=true
    scene.remove(avatar.root)
    shell.dispose()
    furniture.dispose()
    canvas.removeEventListener('pointerdown',down)
    canvas.removeEventListener('pointerup',up)
    for(const button of shortcuts)button.onclick=null
    exit.onclick=useButton.onclick=null
    play.classList.remove('inRoom')
    ui.remove()
  }}
}
