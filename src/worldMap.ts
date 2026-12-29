import { get, panel, show, close, type button } from './ui'
import { icon } from './icons'
import { zones } from './mission'
import { modules } from './base'
import { windPath } from './baseWorld'
import { extent, type Circle } from './landscape'
import { landmarks } from './colony'
import { prepareMapTerrain } from './mapTerrain'
import type { Progress, Zone } from './save'
import './worldMap.css'

type Position = { x:number, z:number }
type View = Position & { yaw:number, goal?:Position }
const regions:Zone[]=['H','S','R','O']
// Keep captions in the open ground around each settlement. Move the caption
// to the other side if a player or objective occupies its usual spot.
const labelSites:Record<Zone,[number,number][]> = {
  H:[[0,128],[-64,96],[64,96]],
  S:[[-91,-55],[-93,57],[-91,7]],
  R:[[91,-55],[93,57],[91,7]],
  O:[[0,-132],[0,-48],[66,-99]]
}
function labelSite(z:Zone,view:View){
  const {goal}=view
  return labelSites[z].find(([x,y])=>
    (Math.abs(view.x-x)>54||Math.abs(view.z-y)>25) &&
    (!goal||Math.abs(goal.x-x)>54||Math.abs(goal.z-y)>34)
  )??labelSites[z][0]
}
const span=extent*2
const percent=(m:number)=>m*100/span+'%'
const at=(x:number,z:number)=>'left:'+percent(x+extent)+';top:'+percent(z+extent)
const crew=landmarks.filter(p=>p.kind==='npc')

function landmarksLayer(state:Progress){
  const base=state.base!
  let html=''
  if(base.deck){
    html+='<div class="surveyDeck" style="'+at(6,5)+';width:'+percent(12)+';height:'+percent(10)+'">'
    for(const b of base.buildings){
      const size=modules[b.kind].size
      html+='<i class="'+(b.on?'powered':'')+'" style="left:'+b.col*100/6+'%;top:'+b.row*20+
        '%;width:'+size*100/6+'%;height:'+size*20+'%"></i>'
    }
    html+='</div>'
  }
  if(base.pinned)for(const p of windPath)html+='<i class="airRing" style="'+at(p.x,p.z)+'"></i>'
  for(const p of crew){
    html+='<span class="atlasCrew" style="'+at(p.x,p.z)+'"><b>'+p.label.split(' · ')[0]+'</b></span>'
  }
  return html
}

function playerLayer(view:View){
  const {x,z,yaw,goal}=view
  // Keep a coincident objective visible just beyond the player arrow.
  const above=!goal||goal.z<=z
  return '<span id="atlasPlayer" role="img" aria-label="내 위치" style="'+at(x,z)+'"><i style="transform:rotate('+yaw+'rad)"></i></span>'
    +(goal?'<span id="atlasGoal" role="img" aria-label="현재 목표" class="'+(above?'north':'south')+'" style="'+at(goal.x,goal.z)+'"></span>':'')
}

export function createAtlas(state:Progress, read:()=>View, obstacles:readonly Circle[]){
  // Only the terrain survives closing the map. The player, current relay gate
  // and workshop are sampled anew. No second WebGL scene or animation loop.
  let pending:ReturnType<typeof prepareMapTerrain>|undefined=prepareMapTerrain()
  let terrain:HTMLCanvasElement|undefined
  function detachTerrain(){
    if(terrain&&(!panel.open||!panel.contains(terrain)))terrain.remove()
  }
  function openMap(travel:(region:Zone)=>void, notes:string, extras:ReturnType<typeof button>[]){
    const view=read(), goal=view.goal
    const canTravel=(z:Zone)=>state.zone!==z&&state.flags.includes('visit-'+z)
    let names='',choices=''
    for(const z of regions){
      const here=state.zone===z
      const status=here?'현재 구역':canTravel(z)?'빠른 이동':'미방문'
      const sign=icon(here?'Location':canTravel(z)?'Flag':'Lock')
      const [x,y]=labelSite(z,view)
      names+=`<button class="areaName" data-area="${z}" style="${at(x,y)}" aria-label="${zones[z]} · ${status}">
        ${sign}${zones[z]}</button>`
      choices+=`<button data-zone="${z}" ${canTravel(z)?'':'disabled'} ${here?'aria-current="location"':''}>
        ${sign}${zones[z]}<small>${status}</small></button>`
    }
    const distance=goal?Math.round(Math.hypot(goal.x-view.x,goal.z-view.z)):0
    const objective=get('objective').querySelector('span')!.textContent
    show('기지 지도',`
      <div id="mapStage">
        <div id="atlasSheet">
          ${landmarksLayer(state)}
          ${names}
          ${playerLayer(view)}
        </div>
      </div>
      <div id="atlasLocation">${icon('Location')}${zones[state.zone]}</div>
      ${goal?'<button id="locateGoal" title="지도에서 목표 보기">'+icon('Compass')+'<span></span><small>'+distance+' m</small></button>':''}
      <button id="travelMenu" aria-expanded="false" aria-controls="mapInfo">${icon('Flag')}빠른 이동${icon('ChevronRight')}</button>
      <div id="northMark" aria-label="북쪽">N<i></i></div>
      <div id="mapScale"><span></span></div>
      <div class="mapTools">
        <button id="mapIn" aria-label="지도 확대" title="확대 (+)">+</button>
        <button id="mapOut" aria-label="지도 축소" title="축소 (−)">−</button>
        <button id="centerMap" title="내 위치 보기" aria-label="내 위치 보기">${icon('Target')}</button>
        <button id="fitMap" title="전체 보기 (Home)">전체</button>
      </div>
      <div class="mapKey"><span>내 위치</span>${goal?'<span>목표</span>':''}<span>승무원</span></div>
      <aside id="mapInfo" aria-label="빠른 이동과 기지 정보" hidden>
        <header><h3>빠른 이동</h3><button id="hideInfo" aria-label="지도 정보 닫기">${icon('Close')}</button></header>
        <div class="sectors">${choices}</div>
        <h3>기지 정보</h3>${notes}
      </aside>`,[],undefined,'atlas')
    if(!terrain){
      terrain=document.createElement('canvas')
      terrain.width=terrain.height=896
      terrain.setAttribute('role','img')
      terrain.setAttribute('aria-label','북쪽이 위인 기지 전도. 서쪽은 태양광 능선, 동쪽은 정비 격납구, 북쪽은 분화구 관측구, 남쪽은 중앙 거주 링.')
      pending!.paint(terrain,obstacles)
      pending=undefined
    }
    get('atlasSheet').prepend(terrain)
    panel.addEventListener('close',detachTerrain,{once:true})
    if(goal)get('locateGoal').querySelector('span')!.textContent=objective

    const info=get('mapInfo'),menu=get('travelMenu'),sectors=info.querySelector('.sectors')!
    for(const item of extras){
      const node=document.createElement('button')
      node.textContent=item.label
      node.insertAdjacentHTML('afterbegin',icon('Flag'))
      node.onclick=item.action
      sectors.append(node)
    }
    function details(visible:boolean,zone?:Zone){
      info.hidden=!visible
      menu.setAttribute('aria-expanded',String(visible))
      for(const el of sectors.querySelectorAll<HTMLElement>('[data-zone]'))el.classList.toggle('pointed',el.dataset.zone===zone)
      if(visible){info.scrollTop=0;get('hideInfo').focus({preventScroll:true})}
      else menu.focus({preventScroll:true})
    }
    menu.onclick=()=>details(!!info.hidden)
    get('hideInfo').onclick=()=>details(false)
    for(const z of regions){
      const link=sectors.querySelector<HTMLButtonElement>('[data-zone="'+z+'"]')!
      link.onclick=()=>{if(canTravel(z))travel(z)}
      get('atlasSheet').querySelector<HTMLButtonElement>('[data-area="'+z+'"]')!.onclick=()=>details(true,z)
    }
    const stage=get('mapStage')
    const navigate=bindMap(stage,view)
    stage.onclick=e=>{
      if(!info.hidden&&!(e.target as Element).closest('button'))details(false)
    }
    panel.onkeydown=e=>{
      if(e.altKey||e.metaKey||e.ctrlKey)return
      if(e.code==='KeyM'){
        e.preventDefault()
        e.stopPropagation()
        if(!e.repeat)close()
      }else if(!info.hidden){
        if(e.key==='Escape'){e.preventDefault();details(false)}
      }else if(navigate(e.key))e.preventDefault()
    }
  }
  function dispose(){
    pending?.cancel()
    pending=undefined
    panel.removeEventListener('close',detachTerrain)
    if(!terrain)return
    terrain.remove()
    terrain.width=terrain.height=0
    terrain=undefined
  }
  return {openMap,dispose}
}

function bindMap(stage:HTMLElement,view:View){
  const sheet=get('atlasSheet')
  const plus=get<HTMLButtonElement>('mapIn'),minus=get<HTMLButtonElement>('mapOut')
  const scale=get('mapScale').querySelector('span')!
  const pointers=new Map<number,{x:number,y:number}>()
  const maxZoom=4
  let zoom=1, x=0, z=0
  function render(){
    const limit=extent*(1-1/zoom)
    x=Math.max(-limit,Math.min(limit,x))
    z=Math.max(-limit,Math.min(limit,z))
    stage.style.setProperty('--zoom',String(zoom))
    stage.classList.toggle('detailed',zoom>=1.75)
    sheet.style.transform='translate('+percent(-extent-x)+','+percent(-extent-z)+')'
    plus.disabled=zoom>=maxZoom
    minus.disabled=zoom<=1
    const metres=zoom<1.8?50:zoom<3.2?25:10
    scale.textContent=metres+' m'
    scale.style.width='calc(var(--mapSize) * '+metres*zoom/span+')'
  }
  function focus(p:Position){
    x=p.x;z=p.z;zoom=Math.max(zoom,2.5)
    render()
  }
  function reset(){zoom=1;render()}
  function change(factor:number,dx=0,dy=0,moveX=0,moveY=0){
    // Hold the ground under the cursor or pinch midpoint still while zooming.
    const next=Math.max(1,Math.min(maxZoom,zoom*factor))
    const step=span/sheet.getBoundingClientRect().width
    x+=(dx*(1-zoom/next)-moveX)*step
    z+=(dy*(1-zoom/next)-moveY)*step
    zoom=next
    render()
  }
  plus.onclick=()=>change(1.4)
  minus.onclick=()=>change(1/1.4)
  get('fitMap').onclick=reset
  get('centerMap').onclick=()=>focus(view)
  if(view.goal)get('locateGoal').onclick=()=>focus(view.goal!)
  stage.onwheel=e=>{
    e.preventDefault()
    change(Math.exp(-Math.max(-400,Math.min(400,e.deltaY*(e.deltaMode?16:1)))*.002),e.clientX-innerWidth/2,e.clientY-innerHeight/2)
  }
  stage.onpointerdown=e=>{
    if(e.button!==0||pointers.size>=2||(e.target as Element).closest('button'))return
    stage.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
  }
  stage.onpointermove=e=>{
    const p=pointers.get(e.pointerId)
    if(!p)return
    const dx=e.clientX-p.x,dy=e.clientY-p.y
    if(pointers.size===1)change(1,0,0,dx,dy)
    else for(const other of pointers.values()){
      if(other===p)continue
      const from=Math.hypot(p.x-other.x,p.y-other.y)
      const to=Math.hypot(e.clientX-other.x,e.clientY-other.y)
      if(from>3&&to>3)change(to/from,(e.clientX+other.x-innerWidth)/2,(e.clientY+other.y-innerHeight)/2,dx/2,dy/2)
    }
    p.x=e.clientX;p.y=e.clientY
  }
  stage.onlostpointercapture=e=>{pointers.delete(e.pointerId)}
  render()
  return (key:string)=>{
    switch(key){
      case '+': case '=': plus.click();break
      case '-': minus.click();break
      case '0': case 'Home': reset();break
      case 'ArrowLeft':change(1,0,0,55);break
      case 'ArrowRight':change(1,0,0,-55);break
      case 'ArrowUp':change(1,0,0,0,55);break
      case 'ArrowDown':change(1,0,0,0,-55);break
      default:return false
    }
    return true
  }
}
