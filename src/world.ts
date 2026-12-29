import * as T from 'three'
import { followSun, outdoor } from './outdoor'
import placements from './placements.json'
import sites from './baseSites.json'
import { createBaseWorld } from './baseWorld'
import { createHighland } from './highland'
import { fieldwork } from './fieldwork'
import { shiftAt, type RepairMethod } from './base'
import type { openBay } from './repairBay'
import type { openHabitat } from './habitat'
import type { openEstate } from './estateEditor'
import type { Theme as PlotTheme } from './estate'
import { support, type Habitat, type Theme } from './habitatPlan'
import { createAvatar } from './avatar'
import { createCrew } from './cast'
import { onLot } from './colony'
import { createProp } from './props'
import { landscape, barrier, doors, floor as terrainFloor, height, trail, rng, type Circle } from './landscape'
import { createRadar } from './radar'
import { createAtlas } from './worldMap'
import { bindControls } from './controls'
import { expedition } from './expedition'
import { panel, get, notify, show, button, close } from './ui'
import { sound } from './sound'
import { baseSpawn, zones } from './mission'
import type { Progress, Zone } from './save'

export type Point = typeof placements[number] & {module?: import('./base').ModuleKind, theme?:Theme}
type Hooks = {
  interact: (id:string, module?:Point['module'])=>void
  blocked: ()=>boolean
  nearby: (point?:Point)=>void
  tick: ()=>void
  change: ()=>void
}
const originals=placements.filter(p=>p.kind!=='facility'&&p.kind!=='collectible')
const points=originals.concat(sites)
const shards=placements.filter(p=>p.kind==='collectible')
const walls=placements.filter(p=>p.kind==='facility'&&p.model!=='array'&&p.model!=='dish')
const doorRange=32, markerRange=45
const {clamp,lerp}=T.MathUtils
const {cos,sin,atan2,hypot}=Math
const wrap=(a:number)=>atan2(sin(a),cos(a))

function sector(x:number,z:number):Zone {
  if(z < -39 && Math.abs(x)<-z+8)return 'O'
  if(Math.abs(x)<Math.max(39,z*.6+14))return 'H'
  return x<0?'S':'R'
}

// Static positions, live object references. The extra 8 m covers all movement
// until the next refresh. Keep source order for overlaps and equal distances.
function neighborhood<T extends {x:number,z:number}>(items:readonly T[], reach:(p:T)=>number) {
  const margin=8, local:T[]=[]
  let cx=Infinity,cz=Infinity
  return (x:number,z:number)=>{
    if((x-cx)**2+(z-cz)**2<=margin**2)return local
    cx=x;cz=z
    let count=0
    for(const p of items){
      if((p.x-x)**2+(p.z-z)**2<=(reach(p)+margin)**2)local[count++]=p
    }
    local.length=count
    return local
  }
}

// A compact local navigation grid, allocated only when a route is requested.
function pathfinder(circles:Circle[], occupied:(x:number,z:number)=>boolean) {
  const side=barrier*2+1,total=side*side
  const cells=new Uint8Array(total), parents=new Int32Array(total),queue=new Uint32Array(total)
  const cell=(x:number,z:number)=>Math.round(x)+barrier+(Math.round(z)+barrier)*side
  const cellX=(id:number)=>id%side-barrier
  const cellZ=(id:number)=>Math.floor(id/side)-barrier
  for(const c of circles){
    // Keep clearance for crates which can deploy after the grid was built.
    const radius=(c.r||.73)+.8
    for(let z=Math.ceil(c.z-radius);z<=c.z+radius;z++)for(let x=Math.ceil(c.x-radius);x<=c.x+radius;x++){
      if((x-c.x)**2+(z-c.z)**2<radius*radius)cells[cell(x,z)]=1
    }
  }
  // Only the 12 × 10 deck can change. Keep BFS storage across edits.
  function route(x:number,z:number,goal:Point,path:number[]){
    const start=cell(x,z)
    // The exit steps of adjacent buildings may have only one free grid cell.
    const reach=Math.min(7,(goal.radius-(goal.theme ? .32 : .6))**2)
    parents.fill(-1)
    let last=1
    queue[0]=start
    parents[start]=start
    const offsets=[1,-1,-side,side,-side+1,-side-1,side+1,side-1]
    for(let i=0;i<last;i++){
      const pos=queue[i]
      if((cellX(pos)-goal.x)**2+(cellZ(pos)-goal.z)**2<reach){
        for(let j=pos;j!==start;j=parents[j])path.push(j)
        return true
      }
      for(const n of offsets){
        const next=pos+n
        if(parents[next]!==-1||cells[next]||Math.abs(cellX(next)-cellX(pos))>1)continue
        const nx=cellX(next),nz=cellZ(next)
        if((nx>=0&&nx<=20&&((nz>=4&&nz<=16)||(nz>=106&&nz<=122)))||
          (nx>=108&&nx<=124&&nz>=-30&&nz<=-13)){
          if(occupied(nx,nz)||occupied((nx+cellX(pos))/2,(nz+cellZ(pos))/2))continue
        }
        parents[next]=pos
        queue[last++]=next
      }
    }
    return false
  }
  return {route,cellX,cellZ}
}

function actors(scene:T.Scene,avatar:ReturnType<typeof createAvatar>, state:Progress) {
  const cache=new Map<string,T.Group>()
  const actors=originals.concat(sites.filter(p=>p.id.startsWith('D-')||p.id.startsWith('W-'))).map(p=>{
    const crew=p.model==='serin'||p.model==='danbi'||p.model==='garam'?createCrew(avatar,p.model):undefined
    const root=crew?.root??new T.Group()
    if(!crew){
      for(const on of [false,true]){
        const key=p.model+on
        if(!cache.has(key))cache.set(key,createProp(p.model as Parameters<typeof createProp>[0],on))
        const model=cache.get(key)!.clone()
        model.visible=!on
        root.add(model)
      }
    }
    root.position.set(p.x,terrainFloor(p.x,p.z),p.z)
    scene.add(root)
    return {root,p,crew,y:root.position.y}
  })
  avatar.setMember('astra')
  return {
    mark(state:Progress) {
      for(const {root,p,crew} of actors){
        if(crew)continue
        const on=p.kind==='construction'?!!((state.base?.crew[p.id[0]==='D'?'danbi':'daon'].tasks??0)&(1<<(Number(p.id[2])-1))):state.flags.includes(p.id)
        root.children[0].visible=!on
        root.children[1].visible=on
      }
    },
    step(x:number,z:number,time:number,delta:number) {
      const still=document.body.classList.contains('reduced')
      for(const {root,p,crew,y} of actors){
        const d=(p.x-x)**2+(p.z-z)**2
        root.visible=d<(crew?30:65)**2&&!(p.model==='danbi'&&state.base?.member==='danbi')
        if(!root.visible)continue
        if(crew)crew.step(still?0:time,d)
        if(p.model==='bot')root.position.y=y+.11*sin(time*2.6+p.x)
        if((crew||p.model==='bot')&&d<110)root.rotation.y+=wrap(atan2(x-p.x,z-p.z)-root.rotation.y)*Math.min(1,delta*5)
      }
    }
  }
}

function addEffects(scene:T.Scene) {
  const random=rng(109)
  const dust=new Float32Array(210*3)
  for(let i=0;i<dust.length;i+=3) {
    dust[i]=(random()-.5)*40
    dust[i+1]=random()*10-1
    dust[i+2]=(random()-.5)*40
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(dust,3))
  const sparks=new T.Points(geometry,new T.PointsMaterial({size:.044,color:0xfff9cd,transparent:true,opacity:.81,depthWrite:false}))
  const shade=new T.Mesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0x192853,transparent:true,opacity:.39,depthWrite:false}))
  shade.material.onBeforeCompile=prog=>{
    prog.vertexShader='varying vec2 shadowUV;\n'+prog.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nshadowUV=position.xy;')
    prog.fragmentShader='varying vec2 shadowUV;\n'+prog.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=1.-smoothstep(.18,1.,length(shadowUV));')
  }
  const pulse=new T.Mesh(new T.RingGeometry(.974,1,90),new T.MeshBasicMaterial({color:0x8bfff4,transparent:true,depthWrite:false,side:T.DoubleSide}))
  pulse.rotation.x=shade.rotation.x=-Math.PI/2
  pulse.visible=false
  scene.add(shade,sparks,pulse)
  return {shade,sparks,pulse}
}

function starlight(scene:T.Scene,state:Progress) {
  const crystal=new T.OctahedronGeometry(.25)
  const glow=new T.MeshBasicMaterial({color:0xffed87})
  const loop=new T.TorusGeometry(.37,.016,4,22)
  const items=shards.map(p=>{
    const model=new T.Group()
    const core=new T.Mesh(crystal,glow)
    core.scale.set(.7,1.45,.7)
    const orbit=new T.Mesh(loop,glow)
    orbit.rotation.set(.75,0,.4)
    model.add(core,orbit)
    model.position.set(p.x,terrainFloor(p.x,p.z)+1.16,p.z)
    scene.add(model)
    return {p,model,y:model.position.y,found:state.flags.includes(p.id)}
  })
  let count=items.filter(i=>i.found).length
  return {
    get complete(){return count===items.length},
    step(x:number,y:number,z:number,time:number,scanAge:number,surveying:boolean,quiet:boolean) {
      let collected=false
      for(const item of items) {
        const {p,model}=item
        const d=(x-p.x)**2+(z-p.z)**2
        model.visible=!item.found&&d<70**2
        if(!model.visible)continue
        model.rotation.y=time*1.8
        model.position.y=item.y+sin(time*2+p.x)*.135
        const scanning=scanAge<1.25
        model.scale.setScalar(scanAge<5||surveying?1.45:1)
        const reach=scanning?Math.min(state.base?.frontier.upgraded?15:10,scanAge*28):p.radius
        if(d+(y+1-model.position.y)**2>reach**2)continue
        item.found=true
        model.visible=false
        state.flags.push(p.id)
        count++
        collected=true
      }
      if(collected) {
        sound('record')
        if(!quiet||count===items.length)notify(count===items.length?'별빛 수집 완료 · 무제한 활공 해제':'별빛 조각  '+count+' / '+items.length+'  ·  추진력 회복')
      }
      return collected
    }
  }
}

function disposeScene(scene:T.Scene) {
  const geo=new Set<T.BufferGeometry>(),mats=new Set<T.Material>()
  scene.traverse(o=>{
    if(o instanceof T.InstancedMesh)o.dispose()
    if(o instanceof T.Mesh||o instanceof T.Points){
      geo.add(o.geometry)
      mats.add(o.material)
    }
  })
  for(const g of geo)g.dispose()
  for(const m of mats) {
    if(m instanceof T.MeshBasicMaterial)m.map?.dispose()
    m.dispose()
  }
}

export async function startWorld(state:Progress,hooks:Hooks,limit:number,adaptive=true,antialias=false) {
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(56,innerWidth/innerHeight,.075,740)
  const world=await landscape(scene)
  const renderer=new T.WebGLRenderer({antialias,alpha:false,powerPreference:'high-performance'})
  // Submit the near opaque surfaces before the deck and terrain so depth
  // testing rejects covered fragments before the PBR shader runs.
  renderer.setOpaqueSort((a,b)=>a.renderOrder-b.renderOrder||a.z-b.z||a.id-b.id)
  const lighting=outdoor(renderer,scene,camera,world.sky,antialias)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const centreShadows=followSun(world.key)
  let shadowTime=-1
  function updateShadows(time:number, px:number, py:number, pz:number) {
    const idle=grounded && vx*vx+vz*vz<.001
    if (shadowTime<0 || time-shadowTime >= (idle ? 1/15 : 1/48)) {
      centreShadows(px,py,pz)
      shadowTime=time
    }
  }
  const canvas=renderer.domElement
  get('render').replaceChildren(canvas)
  const base=createBaseWorld(scene,state)
  const hill=createHighland(scene)
  let bay:ReturnType<typeof openBay>|undefined
  let room:ReturnType<typeof openHabitat>|undefined
  let estate:ReturnType<typeof openEstate>|undefined
  let benefit:Theme|undefined,remainingSupport=0
  const service=get('service')
  let previousSecond=0
  const floor=(x:number,z:number)=>hill.ground(x,z)??base.ground(x,z)
  const occupied=(x:number,z:number,y?:number)=>base.occupied(x,z,y)||hill.occupied(x,z,y)
  const avatar=createAvatar((x,z)=>bay||room?0:floor(x,z))
  avatar.root.traverse(node=>{if(node instanceof T.Mesh)node.renderOrder=-3})
  const actorsInWorld=actors(scene,avatar,state)
  scene.add(avatar.root)
  const {shade,sparks,pulse}=addEffects(scene)
  const stars=starlight(scene,state)
  const markers=get('points')
  // Share a single approach prompt between buildings. Door IDs never enter
  // mission dispatch, where a hyphen usually denotes a fast travel route.
  let visibleDoor:typeof doors[number]|undefined
  const approach=document.createElement('button')
  approach.className='floating approach'
  approach.hidden=true
  approach.onclick=()=>{if(visibleDoor)walkTo(visibleDoor)}
  markers.append(approach)
  const nearbyTags=points.map(p=>{
    const b=document.createElement('button')
    b.className='floating'
    b.textContent=p.label
    b.hidden=true
    b.onclick=()=>walkTo(p)
    markers.append(b)
    return b
  })
  const radar=createRadar(get<HTMLCanvasElement>('radar'),height,trail,state)
  const beacon=get('beacon'),metres=get('metres'),energy=get('energy'),jumpControl=get('jump'),meter=get('meter')
  const collisions=world.obstacles
  const crateStart=collisions.length
  const crates=sites.filter(p=>p.model==='box')
  for(const p of crates)collisions.push({x:p.x,z:p.z,r:.73})
  for(const p of points){
    // The deck fan is flush with its platform. Inactive supply crates are
    // retracted and should not block the initial walk through the habitat.
    if(p.id.startsWith('P2-')||p.id==='B-fan'||p.model==='box'&&p.kind==='construction')continue
    collisions.push({x:p.x,z:p.z,r:p.kind==='npc'?.62:.73})
  }
  // The camera arm is at most 8 m plus .25 m clearance. A retracted
  // crate can grow to .73 m without moving or invalidating this list.
  const localCollisions=neighborhood(collisions,c=>9+c.r)
  const localDoors=neighborhood(doors,()=>doorRange)
  const localWalls=neighborhood(walls,p=>markerRange+p.radius*.8)
  const path:number[]=[]
  let navigator:ReturnType<typeof pathfinder>|undefined
  let selected:Point|undefined,goal:Point|undefined,nearest:Point|undefined
  let x=0,z=0,y=0,vx=0,vz=0,vy=0,heading=0,grounded=true,gliding=false,charge=100
  let jumpRequested=false,scanTime=-10,exhausted=false
  let previousX=0,previousZ=0,previousY=0
  let tickTime=0,clock=0,cameraY=0,prevHud=-1,lastDistance=-1
  let lastHeading=0
  let strideDistance=0
  const panorama=get('panorama')
  function leaveOverview(){
    if(panorama.hidden)return
    panorama.hidden=true
    get('play').classList.remove('overview')
    prevHud=-1
  }
  panorama.onclick=leaveOverview
  let inWind=false,launched=false
  const team=expedition(state,{
    locked(action){
      if(estate)return true
      if(room)return true
      if(bay&&action.type==='eat')return true
      if(bay&&action.type==='skill'&&!bay.live){notify('제압을 시작한 뒤 기술을 사용하세요.');return true}
      if(launched&&vy>0){notify('사출이 끝나면 교대할 수 있습니다.');return true}
      if(hooks.blocked()){notify('대화와 편집을 마친 뒤 교대하세요.');return true}
      return false
    },
    airborne:()=>!grounded,
    charge:()=>charge,
    recover(){charge=Math.min(100,charge+40);exhausted=false},
    refresh:hooks.change,
    member:avatar.setMember,
    indoorSkill(member,duration){
      if(!bay)return false
      bay.skill(member,duration)
      return true
    },
  })
  const controls=bindControls(canvas,{
    blocked:hooks.blocked,
    fixedCamera:()=>!!bay,
    jump(){
      if(!panorama.hidden)return leaveOverview()
      if(hooks.blocked()||room)return
      if(bay)bay.dodge()
      else jumpRequested=true
    },
    cancel(){selected=undefined;path.length=0;room?.cancel();leaveOverview()},
    interact:useNearby,
    scan(){
      if(!panorama.hidden)return leaveOverview()
      if(bay||room)return
      if(hooks.blocked())return
      if(field.racing)return field.align()
      const cooldown=field.cooldown-(clock-scanTime)
      if(cooldown>0)return notify('스캔 충전 중 · '+cooldown.toFixed(1)+'초')
      scanTime=clock
      pulse.position.set(x,floor(x,z)+.18,z)
      sound('record')
      field.ping(x,z,grounded)
    }
  })
  const {view}=controls
  const field=fieldwork(scene,floor,state,{
    changed:hooks.change,
    stop(){controls.stop();vx=vz=0;jumpRequested=false},
    restore(n){charge=Math.min(100,charge+n);exhausted=false},
    face(tx,tz){
      view.yaw=atan2(tx-x,z-tz)
      view.pitch=.17
      if(vx===0&&vz===0)heading=lastHeading=view.yaw
    },
  })
  async function enterHabitat(site:Habitat){
    if(room||bay||hooks.blocked()||!grounded)return
    controls.stop()
    vx=vz=0
    jumpRequested=false
    show(site.label,'<p role="status">가압실 연결 중…</p>',[button('취소',close)])
    const loading=panel.querySelector('p')
    try{
      const {openHabitat}=await import('./habitat')
      if(!canvas.isConnected||!panel.open||!loading?.isConnected||room||bay)return
      field.reset()
      room=openHabitat(renderer,avatar,site,view,state.flags,{
        blocked:hooks.blocked,
        remember(flag,on){
          const index=state.flags.indexOf(flag)
          if(on&&index<0)state.flags.push(flag)
          if(!on&&index>=0)state.flags.splice(index,1)
          hooks.change()
        },
        exit(serviced){
          controls.stop()
          room?.dispose()
          room=undefined
          scene.add(avatar.root)
          if(serviced){
            charge=100
            exhausted=false
            benefit=site.theme
            remainingSupport=45
            previousSecond=-1
            notify('추진력 회복 · '+support[benefit]+' 45초')
            if((site.id==='H-base35'||site.id==='R-base41')&&!state.flags.includes(site.id)){
              state.flags.push(site.id)
              hooks.change()
              notify('설비 점검 기록 · '+support[benefit]+' 45초')
            }
          }
          prevHud=-1
          hooks.nearby(nearest)
          sound('relay')
        },
      })
      close()
      sound('relay')
      hooks.change()
    }catch(error){
      console.error(error)
      if(panel.open&&loading?.isConnected)show('실내 연결 실패','<p>연결을 확인하고 다시 시도하세요.</p>',[
        button('다시 시도',()=>{close();void enterHabitat(site)},true),button('취소',close)])
    }
  }
  function interact(p:Point){
    if(p.kind==='signal')return notify('발신기 도착 · Q 또는 탐색 버튼으로 신호를 받으세요.')
    if(p.theme)return void enterHabitat({id:p.id,label:p.label,theme:p.theme})
    hooks.interact(p.id,p.module)
  }
  function useNearby() {
    if(!panorama.hidden)return leaveOverview()
    if(field.racing)return
    if(room)return room.use()
    if(bay)return bay.use()
    if(nearest&&!hooks.blocked())interact(nearest)
  }
  function walkTo(p:Point){
    if(hooks.blocked()||room||bay)return
    if(p.kind==='signal'&&field.racing)return field.align()
    controls.stop()
    if(!grounded){notify('착지 후 다시 시도하세요.');return}
    if(hypot(p.x-x,p.z-z)<p.radius){interact(p);return}
    navigator??=pathfinder(collisions,occupied)
    if(navigator.route(x,z,p,path))selected=p
    else notify('장애물에서 조금 떨어진 뒤 다시 시도하세요.')
  }
  function stepHill(dt:number){
    const b=state.base
    hill.step(x,z,b?.accepted?b.frontier.stage:-1,shiftAt(state.seconds),
      !!b&&b.frontier.cargo!=='none',document.body.classList.contains('reduced'),dt)
  }
  function mark(id?:string) {
    for(let i=0;i<crates.length;i++){
      const deployed=crates[i].id==='B-supply'?state.base?.accepted:state.base?.b01
      collisions[crateStart+i].r=deployed ? .73 : 0
    }
    if (base.sync()) {
      shadowTime=-1
      stepHill(0)
      controls.stop()
      if(nearest&&(nearest.module||!base.visible(nearest.id))){nearest=undefined;hooks.nearby()}
    }
    team.update()
    goal=field.select(id)??points.find(p=>p.id===id)??doors.find(p=>p.id===id)
    if(selected?.kind==='signal'&&selected!==goal)controls.stop()
    actorsInWorld.mark(state)
    prevHud=-1
    lastDistance=-1
    beacon.hidden=!goal
    if(goal)beacon.setAttribute('aria-label',field.racing?'다음 게이트 방향 맞추기':goal.label+' 방향으로 이동')
    updateHUD()
  }
  beacon.onclick=()=>{if(goal)walkTo(goal)}
  function relocate(nx:number,nz:number) {
    shadowTime=-1
    field.reset()
    controls.stop()
    const safe=hill.safeLanding(nx,nz)
    if(safe){nx=safe.x;nz=safe.z}
    // A save made before the housing expansion can lie inside a new wall.
    // Choose a nearby navigable spot, including when saved at the exact centre.
    if(onLot(nx,nz,.32)){
      let found=false
      for(let r=1;r<=12&&!found;r++)for(let i=0;i<16;i++){
        const tx=nx+cos(i*Math.PI/8)*r,tz=nz+sin(i*Math.PI/8)*r
        if(Math.abs(tx)>barrier||Math.abs(tz)>barrier)continue
        if(!base.safeSpawn(tx,tz)||occupied(tx,tz)||collisions.some(c=>(tx-c.x)**2+(tz-c.z)**2<(c.r+.82)**2))continue
        nx=tx;nz=tz;found=true
        break
      }
      if(!found)[nx,nz]=baseSpawn[state.zone]
    }
    if(!base.safeSpawn(nx,nz)){nx=4;nz=10}
    x=previousX=nx
    z=previousZ=nz
    y=previousY=cameraY=floor(x,z)
    vx=vz=vy=0
    grounded=true
    launched=false
    gliding=false
    inWind=false
    heading=lastHeading=view.yaw=0
    view.pitch=.072
    state.x=x+200
    state.y=z+200
    state.zone=sector(x,z)
    nearest=undefined
    hooks.nearby()
    prevHud=-1
  }
  stepHill(0)
  if(!state.flags.includes('terrain-v2')){
    state.flags.push('terrain-v2')
    relocate(...baseSpawn[state.zone])
  }else relocate(clamp(state.x-200,-barrier,barrier),clamp(state.y-200,-barrier,barrier))
  function launch(){
    const pad=state.base?.buildings.find(b=>b.kind==='launch'&&b.on)
    if(!pad)return
    eject(8+pad.col*2,7+pad.row*2)
  }
  function eject(cx:number,cz:number){
    if(!base.safeSpawn(cx,cz)||collisions.some(c=>(cx-c.x)**2+(cz-c.z)**2<c.r*c.r))return notify('승강판에 장애물이 있습니다.')
    relocate(cx,cz)
    launched=true
    grounded=false
    vy=19.73
    view.pitch=.28
    sound('travel')
    notify('사출 중 · 정점에서 점프를 눌러 활공하세요.')
  }
  function physics(dt:number){
    team.step(dt)
    if(room)return room.step(controls.x,controls.z,dt)
    if(bay)return bay.step(controls.x,controls.z)
    if(benefit){
      remainingSupport-=dt
      if(remainingSupport<=0)benefit=undefined
    }
    previousX=x
    previousY=y
    previousZ=z
    lastHeading=heading
    let dx=controls.x*cos(view.yaw)-controls.z*sin(view.yaw),dz=controls.x*sin(view.yaw)+controls.z*cos(view.yaw)
    if(selected&&navigator){
      const cell=path[path.length-1]
      dx=navigator.cellX(cell)-x
      dz=navigator.cellZ(cell)-z
      const remaining=hypot(selected.x-x,selected.z-z)
      if(remaining<selected.radius-.22&&grounded){
        const target=selected
        controls.stop()
        interact(target)
        return
      }
      if(dx*dx+dz*dz<.12&&(!selected.theme||path.length>1))path.pop()
      if(path.length===0)controls.stop()
      view.yaw+=wrap(atan2(dx,-dz)-view.yaw)*dt*4.5
    }
    const speed=hypot(dx,dz)
    if(charge>20)exhausted=false
    if(jumpRequested){
      if(grounded){
        vy=team.boosted?18:inWind?15:8.2
        grounded=false
        sound(inWind?'travel':'press')
      }else if(!exhausted&&(!launched||vy<=0)){
        launched=false
        gliding=!gliding
        if(gliding)vy=Math.max(vy,0)
      }
      jumpRequested=false
    }
    const sprint=grounded&&!exhausted&&speed>.1&&(controls.sprint||selected!==undefined)
    if(sprint||(gliding&&!stars.complete)){
      const assisted=gliding?benefit==='engineering':benefit==='living'
      charge=Math.max(0,charge-dt*(gliding?9:field.efficient?10:13)*(assisted ? .5 : 1))
      if(!charge){gliding=false;exhausted=true}
    }else if(grounded)charge=Math.min(100,charge+18*dt)
    if(gliding&&speed<.1){dx=sin(view.yaw);dz=-cos(view.yaw)}
    if(launched){dx=0;dz=0}
    const stride=team.pace*(gliding?10:sprint?9.6:5.2)/Math.max(1,speed)
    const blend=1-Math.exp(-dt*(grounded?17:7))
    vx=lerp(vx,dx*stride,blend)
    vz=lerp(vz,dz*stride,blend)
    if(vx*vx+vz*vz>.09)heading+=wrap(atan2(vx,-vz)-heading)*dt*14
    x=clamp(x+vx*dt,-barrier,barrier)
    z=clamp(z+vz*dt,-barrier,barrier)
    for(const c of localCollisions(x,z)){
      const a=x-c.x,b=z-c.z,d=a*a+b*b
      if(d>=c.r*c.r||d===0)continue
      const push=c.r/Math.sqrt(d)-1
      x+=a*push
      z+=b*push
    }
    if(occupied(x,z,y)){
      const safe=!grounded&&occupied(previousX,previousZ,y)?hill.safeLanding(x,z)??base.safeLanding(x,z):undefined
      if(safe){x=previousX=safe.x;z=previousZ=safe.z}
      else if(!occupied(previousX,z,y))x=previousX
      else if(!occupied(x,previousZ,y))z=previousZ
      else{x=previousX;z=previousZ}
    }
    const land=floor(x,z)
    if(!grounded){
      const rising=vy>0
      vy=Math.max(gliding?-1.3:launched?-4:-22,vy-dt*(gliding?7:16))
      if(launched&&rising&&vy<=0)notify('정점 도달 · 지금 활공하세요!')
      y+=vy*dt
    }
    if(!grounded&&y<=land&&land<0)world.water.wake(x,z,true)
    if(grounded||y<=land){y=land;grounded=true;vy=0;gliding=launched=false}
    const boosted=grounded&&(team.boosted||base.inWind(x,z))
    if(boosted&&!inWind)notify('상승 기류 · 점프하면 더 높이 뜹니다. 공중에서 다시 눌러 활공하세요.')
    inWind=boosted
    if(grounded){
      strideDistance+=hypot(x-previousX,z-previousZ)
      if(strideDistance>(sprint?2.05:1.52)){
        if(land<0)world.water.wake(x,z)
        sound(state.base?.deck && land>terrainFloor(x,z)?'metal':'soil')
        strideDistance=0
      }
    }
    state.x=x+200
    state.y=z+200
    if(goal?.kind==='signal')field.step(x,z,hypot(x-previousX,z-previousZ),sprint&&controls.sprint&&!selected,dt)
    const zone=sector(x,z)
    if(state.zone!==zone){
      state.zone=zone
      if(!state.flags.includes('visit-'+zone)){
        state.flags.push('visit-'+zone)
        notify(zones[zone]+' · 새 이동 거점 발견')
      }
      hooks.change()
    }
    if(field.racing){
      if(nearest){nearest=undefined;hooks.nearby()}
      return
    }
    let candidate:Point|undefined,best=Infinity
    if(grounded && base.onLauncher(x,z)){
      candidate=base.launchPad
      best=0
    }else if(grounded && z>=9 && z<=11){
      for(const p of base.access){
        const d=(p.x-x)**2+(p.z-z)**2
        if(d<p.radius*p.radius&&d<best){candidate=p;best=d}
      }
    }
    for(const p of points){
      const d=(p.x-x)**2+(p.z-z)**2
      if(d<p.radius*p.radius&&d<best&&grounded&&base.visible(p.id)){candidate=p;best=d}
    }
    if(grounded&&!candidate)for(const door of localDoors(x,z)){
      const d=(door.x-x)**2+(door.z-z)**2
      if(d<door.radius**2&&d<best){candidate=door;best=d}
    }
    if(candidate!==nearest){nearest=candidate;hooks.nearby(candidate)}
  }

  const projection=new T.Vector3()
  function behindWall(p:Point){
    const dx=p.x-camera.position.x,dz=p.z-camera.position.z
    const length2=dx*dx+dz*dz
    if(length2<1)return false
    for(const wall of localWalls(x,z)){
      if(p.id===wall.id)continue
      const u=wall.x-camera.position.x,v=wall.z-camera.position.z
      const depth=dx*u+dz*v
      if(depth<=0||depth>=length2)continue
      if((u*dz-v*dx)**2<length2*(wall.radius*.8)**2)return true
    }
    return false
  }
  function showDoor(scanning:boolean){
    if(nearest?.theme){
      visibleDoor=undefined
      if(!approach.hidden)approach.hidden=true
      return
    }
    let next:typeof visibleDoor
    let best=(scanning?doorRange:16)**2,px=0,py=0
    for(const door of localDoors(x,z)){
      const dx=x-door.x,dz=z-door.z,d=dx*dx+dz*dz
      if(d>=best||nearest===door||dx*door.nx+dz*door.nz<-.9)continue
      projection.set(door.x,terrainFloor(door.x,door.z)+2.7,door.z).project(camera)
      if(projection.z>1||projection.z< -1||Math.abs(projection.x)>.86||Math.abs(projection.y)>.76)continue
      const u=(projection.x+1)*.5*innerWidth,v=(1-projection.y)*.5*innerHeight
      if(u<80||u>innerWidth-80||v<77||u<245&&v<185||behindWall(door))continue
      best=d;next=door;px=u;py=v
    }
    if(next!==visibleDoor){
      visibleDoor=next
      approach.hidden=!next
      if(next)approach.textContent=next.label+' 입구'
    }
    if(next)approach.style.transform='translate3d('+Math.round(px)+'px,'+Math.round(py)+'px,0) translate(-50%,-100%)'
  }
  const toolbar=get('play').querySelector<HTMLElement>('.tools')!
  let toolbarBounds: DOMRect | undefined
  let lastHeight=Infinity
  function updateHUD(){
    // The play area is hidden during loading. Measure on its first visible
    // frame and after resizing, not on every update of the target marker.
    if(!toolbarBounds && !get('play').hidden)toolbarBounds=toolbar.getBoundingClientRect()
    team.update()
    radar(x,z,view.yaw,goal)
    const scanning=clock-scanTime<5||team.reading||benefit==='science'
    if(!field.racing)showDoor(scanning)
    const second=benefit?Math.ceil(remainingSupport):0
    if(previousSecond!==second){
      previousSecond=second
      service.hidden=!benefit
      service.textContent=benefit?support[benefit]+' · '+second+'초':''
    }
    if(goal){
      const dist=Math.round(hypot(goal.x-x,goal.z-z))
      const vertical=Math.round(floor(goal.x,goal.z)-y)
      if(lastDistance!==dist||lastHeight!==vertical){
        lastDistance=dist
        lastHeight=vertical
        const extra=state.base?.pinned&&Math.abs(vertical)>=2&&state.base.buildings.some(b=>b.on&&b.kind==='tower')
          ?' · '+(vertical>0?'↑':'↓')+Math.abs(vertical)+' m':''
        metres.textContent=get('distance').textContent=dist+' m'+extra
      }
      projection.set(goal.x,floor(goal.x,goal.z)+(field.racing?3.65:2.7),goal.z).project(camera)
      const offset=wrap(atan2(goal.x-x,z-goal.z)-view.yaw)
      const behind=projection.z>1
      const u=behind?(offset<0?34:innerWidth-34):clamp((projection.x+1)*.5*innerWidth,34,innerWidth-34)
      let top=goal.kind==='signal'&&innerWidth<560&&innerHeight>600?Math.min(310,innerHeight*.48):95
      if(toolbarBounds){
        const nearTools=u>toolbarBounds.left-23
        const nearMeter=!meter.hidden && u>toolbarBounds.right-320
        if(nearTools || nearMeter)top=Math.max(top,toolbarBounds.bottom+(nearMeter?96:64))
      }
      const v=behind?innerHeight*.49:clamp((1-projection.y)*.5*innerHeight,top,innerHeight*.74)
      beacon.style.transform='translate3d('+Math.round(u)+'px,'+Math.round(v)+'px,0)'
      beacon.hidden=nearest===goal||goal.kind==='signal'&&!field.racing&&dist<goal.radius
    }
    for(let i=0;!field.racing&&i<points.length;i++){
      const p=points[i], node=nearbyTags[i]
      const distance=(p.x-x)**2+(p.z-z)**2
      if(p===goal||distance>(scanning?markerRange:p.kind==='npc'?13:7)**2||nearest===p||!base.visible(p.id)){
        if(!node.hidden)node.hidden=true
        continue
      }
      projection.set(p.x,terrainFloor(p.x,p.z)+2.35,p.z).project(camera)
      const hidden=projection.z>1||Math.abs(projection.x)>.91||Math.abs(projection.y)>.82||
        (clock-scanTime>=5&&behindWall(p))
      if(node.hidden!==hidden)node.hidden=hidden
      if(!hidden)node.style.transform='translate3d('+Math.round((1+projection.x)*innerWidth*.5)+'px,'+Math.round((1-projection.y)*innerHeight*.5)+'px,0) translate(-50%,-100%)'
    }
    const stamina=Math.round(charge)
    if(stamina!==prevStamina){
      energy.style.transform='scaleX('+charge/100+')'
      get('charge').textContent=String(stamina)
      prevStamina=stamina
    }
    const action=grounded?(inWind?'상승 기류 타기':'점프'):gliding?'접기':'활공'
    if(jumpControl.dataset.action!==action){
      jumpControl.dataset.action=action
      jumpControl.title=action
      jumpControl.setAttribute('aria-label',action)
    }
  }
  let prevStamina=-1
  const look=new T.Vector3()
  let follow=view.zoom
  function draw(dt:number,fraction:number){
    if(room)return room.render(dt,fraction)
    if(bay){
      team.update()
      bay.render(dt,fraction)
      return
    }
    stepHill(dt)
    const a=lerp(previousX,x,fraction),b=lerp(previousZ,z,fraction),h=lerp(previousY,y,fraction)
    const ground=floor(a,b)
    avatar.root.position.set(a,h,b)
    world.water.contactPoint.copy(avatar.root.position)
    avatar.root.rotation.y=-lerp(lastHeading,heading,fraction)
    avatar.animate(dt,hypot(vx,vz),!grounded,gliding)
    actorsInWorld.step(a,b,clock,dt)
    shade.position.set(a,ground+.04,b)
    shade.rotation.set(-Math.PI/2+atan2(floor(a,b+.25)-floor(a,b-.25),.5),-atan2(floor(a+.25,b)-floor(a-.25,b),.5),0)
    shade.scale.set(.63,.39,1)
    shade.material.opacity=.53/Math.max(1,1+h-ground)
    sparks.position.set(a+.6*sin(clock*.7),h+.3*cos(clock),b)
    const t=clock-scanTime
    if(!hooks.blocked()&&stars.step(x,y,z,clock,t,benefit==='science',field.racing)){charge=100;hooks.change()}
    pulse.visible=t<1.25
    if(pulse.visible){pulse.scale.setScalar(1+t*28);pulse.material.opacity=.85-.65*t}
    cameraY=lerp(cameraY,h,1-Math.exp(-dt*(grounded?15:10)))
    const cy=cameraY+1.72
    const dirX=sin(view.yaw),dirZ=-cos(view.yaw)
    let arm=view.zoom
    for(const c of localCollisions(a,b)){
      if(c.r<1)continue
      const ax=a-c.x,az=b-c.z
      const along=ax*dirX+az*dirZ
      if(along<=0||along>arm+c.r+1)continue
      const side=ax*dirZ-az*dirX
      const d=(c.r+.25)**2-side*side
      if(d>0)arm=Math.min(arm,Math.max(.64,along-Math.sqrt(d)))
    }
    arm=base.clearance(a,b,-dirX,-dirZ,arm,h)
    arm=hill.clearance(a,b,-dirX,-dirZ,arm,h)
    follow=arm<follow?arm:lerp(follow,arm,1-Math.exp(-7*dt))
    const xcam=a-dirX*follow*cos(view.pitch),zcam=b-dirZ*follow*cos(view.pitch)
    const ycam=Math.max(cy+follow*sin(view.pitch),floor(xcam,zcam)+.42)
    camera.position.set(xcam,ycam,zcam)
    look.set(a,cy,b)
    camera.lookAt(look)
    camera.updateMatrixWorld()
    const reduced=document.body.classList.contains('reduced')
    field.update(clock,reduced)
    world.update(camera,reduced?0:clock,state.seconds)
    base.step(clock+assemblyClock,dt,a,b,reduced,team.reading,team.powered,team.updraft)
    updateShadows(clock+assemblyClock,a,h,b)
    avatar.root.visible=follow>.65
    if(clock-prevHud>1/36){prevHud=clock;updateHUD()}
    lighting.draw()
  }
  let quality=1
  function resize(){
    toolbarBounds=undefined
    estate?.resize()
    bay?.resize()
    room?.resize()
    base.frameGrid()
    camera.aspect=innerWidth/innerHeight
    camera.fov=camera.aspect<1?68:56
    camera.updateProjectionMatrix()
    const scale=Math.min(devicePixelRatio,1.5,Math.sqrt(1500000/(innerWidth*innerHeight)))*quality
    renderer.setSize(Math.round(innerWidth*scale),Math.round(innerHeight*scale),false)
  }
  resize()
  window.addEventListener('resize',resize)
  const intervals=new Float32Array(360)
  let count=0,last=0,reported=0,sampleStart=0
  let frame=0,phase=0,anchor=0,cap=limit,low=0
  let highRateTicks=0,editFrame=0,assemblyClock=0,stable=0
  let fastDisplay=false
  function measure(){
    const now=performance.now()
    if(!last){
      sampleStart=last=now
      reported=count=0
      return
    }
    intervals[count++%intervals.length]=now-last
    last=now
    if(now-sampleStart<1000)return
    const fps=Math.round((count-reported)*1000/(now-sampleStart))
    if(!meter.hidden){
      const samples=intervals.slice(0,count).sort()
      meter.textContent=fps+' FPS · P95 '+samples[Math.floor(samples.length*.95)].toFixed(1)+' ms · '+canvas.width+'×'+canvas.height
    }
    // Keep the detected display cadence across GPU-bound intervals.
    if(!cap&&highRateTicks>22)fastDisplay=true
    // Leave headroom below peak refresh so a busy skyline doesn't blur
    // clothing and panel details on displays already rendering above 90 Hz.
    const target=!cap&&fastDisplay?90:cap===30?28:54
    highRateTicks=0
    low=fps<target?low+1:0
    stable=fps>=target?stable+1:0
    if(adaptive&&low>=2&&quality>.81){
      quality=Math.max(.8,quality-.1)
      resize()
      low=0
    }else if(adaptive&&stable>=30&&quality<1){
      quality=Math.min(1,quality+.1)
      resize()
      stable=0
    }
    reported=count
    sampleStart=now
  }
  let speaking=false
  function conversation(dt:number){
    // The comms portrait belongs to the caller. Frame the listener from the
    // front, without moving the player or advancing any expedition timer.
    if(!speaking){
      speaking=true
      avatar.setMember('astra')
      avatar.speak(true)
      avatar.root.visible=true
      actorsInWorld.step(x,z,clock,0)
    }
    avatar.animate(dt,0,false,false)
    const distance=innerWidth<700?1.42:1.12
    const side=innerWidth<700?0:.22
    // Short screens reserve the right half for dialogue and choices.
    const split=innerWidth>innerHeight&&innerHeight<=600
    const compact=!split&&innerHeight<=660
    if(split||compact)camera.setViewOffset(innerWidth,innerHeight,
      split?innerWidth*.27:0,compact?innerHeight*.06:0,innerWidth,innerHeight)
    camera.position.set(x+sin(heading)*distance+cos(heading)*side,y+1.58,z-cos(heading)*distance+sin(heading)*side)
    look.set(x,y+1.39,z)
    camera.lookAt(look)
    camera.updateMatrixWorld()
    world.update(camera,clock,state.seconds)
    world.key.shadow.needsUpdate=true
    lighting.draw(distance)
    if(split||compact)camera.clearViewOffset()
  }
  function loop(now:number){
    frame=requestAnimationFrame(loop)
    if(estate){
      if(document.hidden||!document.hasFocus()||panel.open){anchor=0;return}
      if(cap&&phase>now+.2)return
      phase=cap?(phase&&now-phase<1000/cap?phase:now)+1000/cap:now
      const delta=anchor?clamp((now-anchor)/1000,0,1/15):1/60
      anchor=now
      estate.render(delta)
      return
    }
    if(hooks.blocked()||!document.hasFocus()){
      anchor=last=phase=0
      if(panel.open&&panel.classList.contains('speech')&&!document.hidden&&document.hasFocus()){
        if(now-editFrame>=1000/30&&(!speaking||!document.body.classList.contains('reduced'))){
          conversation(Math.min(.06,(now-editFrame)/1000))
          editFrame=now
        }
      }else if(base.editing&&!document.hidden&&document.hasFocus()&&now-editFrame>=1000/40){
        const delta=Math.min(.06,(now-editFrame)/1000)
        editFrame=now
        assemblyClock+=delta
        const reduced=document.body.classList.contains('reduced')
        avatar.root.visible=shade.visible=sparks.visible=pulse.visible=false
        base.step(clock+assemblyClock,delta,12,10,reduced)
        updateShadows(clock+assemblyClock,12,floor(12,10),10)
        world.update(base.camera,reduced?0:clock,state.seconds)
        renderer.render(scene,base.camera)
      }
      return
    }
    if(speaking){
      speaking=false
      avatar.speak(false)
      avatar.setMember(state.base?.member??'astra')
    }
    if(cap&&phase>now+.2)return
    phase=cap?(phase&&now-phase<1000/cap?phase:now)+1000/cap:now
    const dt=anchor?clamp((now-anchor)/1000,0,1/15):1/60
    if(dt>.002&&dt<.0075)highRateTicks++
    anchor=now
    clock+=dt
    if(!panorama.hidden){
      const reduced=document.body.classList.contains('reduced')
      const narrow=camera.aspect<1
      camera.position.set(narrow?-6:-3,narrow?18:13,narrow?26:21)
      camera.lookAt(9,8.6,9)
      camera.updateMatrixWorld()
      world.update(camera,reduced?0:clock,state.seconds)
      base.step(clock+assemblyClock,dt,12,10,reduced)
      field.update(clock,reduced)
      updateShadows(clock+assemblyClock,9,8,11)
      lighting.draw()
      return
    }
    state.seconds+=dt
    tickTime+=dt
    while(tickTime>=1/60&&!hooks.blocked()){
      physics(1/60)
      tickTime-=1/60
    }
    hooks.tick()
    draw(dt,Math.min(tickTime*60,1))
    measure()
  }
  draw(1/60,1)
  frame=requestAnimationFrame(loop)
  const atlas=createAtlas(state,()=>({x,z,yaw:view.yaw,goal}),world.obstacles)
  function leaveEstate(){
    if(!estate)return
    estate.dispose()
    estate=undefined
    anchor=last=phase=0
    prevHud=shadowTime=-1
    controls.stop()
  }
  return {
    canvas,mark,relocate,useNearby,launch,
    openMap:atlas.openMap,
    get atHome(){return !!estate},
    leaveEstate,
    async enterEstate(theme:PlotTheme,persistent:boolean,compare:()=>void){
      if(room||bay||estate||!state.base?.b01)return
      controls.stop()
      vx=vz=0
      jumpRequested=false
      show('개인 부지','<p id="plotLoading" role="status">부지 도면을 펼치는 중…</p>',[button('취소',close)])
      const pending=get('plotLoading')
      try{
        const {openEstate}=await import('./estateEditor')
        if(!canvas.isConnected||!pending.isConnected||!panel.open)return
        field.reset()
        get('notice').textContent=''
        estate=openEstate(renderer,state,theme,persistent,(browse)=>{
          leaveEstate()
          hooks.change()
          if(browse)compare()
        })
        close()
        sound('travel')
      }catch(error){
        console.error(error)
        if(pending.isConnected)show('부지를 열 수 없습니다.','<p>진행 기록은 그대로입니다. 연결을 확인하고 다시 시도하세요.</p>',[button('돌아가기',close)])
      }
    },
    get racing(){return field.racing},
    resetRelay:field.reset,
    overview(){
      controls.stop()
      panorama.hidden=false
      get('play').classList.add('overview')
      panorama.focus()
    },
    get indoors(){return !!bay||!!room},
    enterHabitat,
    async enterBay(finish:(method?:RepairMethod)=>void){
      const {openBay}=await import('./repairBay')
      if(!canvas.isConnected||!panel.open||!panel.querySelector('#enteringBay')||bay)return
      field.reset()
      controls.stop()
      const progress=state.base!.frontier
      bay=openBay(renderer,avatar,{blocked:hooks.blocked,exit(result){
        controls.stop()
        bay?.dispose()
        bay=undefined
        scene.add(avatar.root)
        prevHud=-1
        finish(result)
      }},progress.upgraded,progress.resolved!=='none')
      panel.close()
    },
    launchHill(bonus:number){
      if(state.base?.frontier.stage===3){
        charge=Math.min(100,charge+bonus)
        eject(16,114)
      }
    },
    followSite(id:string){
      const site=points.find(p=>p.id===id)
      if(site&&base.visible(site.id))walkTo(site)
    },
    preview:base.preview,frameGrid:base.frameGrid,
    edit(grid?:HTMLElement){
      if(grid){
        const yaw=view.yaw, pitch=view.pitch
        relocate(x<6 || x>18 || z<9 || z>11 ? 4 : x,10)
        view.yaw=yaw
        view.pitch=pitch
        heading=lastHeading=Math.PI/2
      }
      base.edit(grid)
      shade.visible=sparks.visible=true
      prevHud=-1
    },
    setLimit(value:number,auto:boolean){
      if(cap===value&&adaptive===auto)return
      adaptive=auto
      cap=value
      phase=last=low=highRateTicks=stable=0
      if(quality!==1){quality=1;resize()}
    },
    stopMoving(){controls.stop();vx=vz=0;jumpRequested=false},
    followGoal(){if(!goal)return false;walkTo(goal);return true},
    travel(_zone:Zone,nx:number,nz:number){relocate(nx,nz)},
    release(){
      cancelAnimationFrame(frame)
      atlas.dispose()
      leaveEstate()
      controls.release()
      window.removeEventListener('resize',resize)
      markers.replaceChildren()
      beacon.onclick=null
      team.release()
      field.dispose()
      leaveOverview()
      panorama.onclick=null
      service.hidden=true
      if(room){room.dispose();room=undefined;scene.add(avatar.root)}
      if(bay){bay.dispose();bay=undefined;scene.add(avatar.root)}
      hill.dispose()
      avatar.dispose()
      base.dispose()
      world.key.shadow.dispose()
      lighting.dispose()
      disposeScene(scene)
      renderer.dispose()
      canvas.remove()
    }
  }
}
