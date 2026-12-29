import * as T from 'three'
import { catalogue, plotPrice, buildBudget, earned, spent, conflict, removalError, isPlot, type Piece, type Theme } from './estate'
import { estateScene } from './estateScene'
import { estateTour } from './estateTour'
import { savePlot, type Progress } from './save'
import { addresses } from './residence'
import { guidebook } from './guidebook'
import { get, button, show, panel, close, paragraph, entry } from './ui'
import { sound } from './sound'
import './estate.css'

type Kind=Piece['kind']
const kits:Kind[][]=[['floor','wall','window','door','roof'],['bed','desk','sofa','planter','lamp']]
const directions=['북','동','남','서']
const facing=({kind,turn}:Piece)=>directions[(turn+(kits[1].includes(kind)?2:0))%4]

// A small furnished plan made of normal, individually editable pieces.
function cottage(){
  const plan:Piece[]=[]
  function add(kind:Kind,x:number,z:number,turn=0){plan.push({kind,x,z,turn})}
  for(let z=3;z<=5;z++)for(let x=3;x<=6;x++){
    add('floor',x,z)
    if(z===3)add(x===4||x===5?'window':'wall',x,z)
    if(x===3)add(z===4?'window':'wall',x,z,3)
    if(x===6)add(z===4?'window':'wall',x,z,1)
    if(z===5)add(x===5?'door':x===4?'window':'wall',x,z,2)
    add('roof',x,z)
  }
  add('bed',3,3);add('desk',5,3);add('lamp',6,3)
  add('sofa',3,4,3);add('planter',6,5);add('floor',5,6)
  return plan
}

export function openEstate(renderer:T.WebGLRenderer,state:Progress,theme:Theme,persistent:boolean,exit:(compare:boolean)=>void){
  const model=estateScene(theme)
  const camera=new T.PerspectiveCamera(51,1,.045,400)
  const canvas=renderer.domElement
  const play=get('play')
  const ui=document.createElement('section')
  ui.id='estate'
  ui.setAttribute('aria-label','개인 부지')
  ui.innerHTML=`
    <header>
      <div class="address"><small></small><strong>${addresses[theme]}</strong><span></span></div>
      <div class="lotMenu">
        <button id="houseGuide">수첩</button><button id="lotRoof">지붕</button>
        <button id="lotTour">둘러보기</button><button id="lotExit">돌아가기</button>
      </div>
    </header>
    <div id="lotView"><button id="lotIn" aria-label="확대">＋</button><button id="lotOut" aria-label="축소">−</button><button id="lotReset">원위치</button></div>
    <div id="lotShelf">
      <div id="lotInfo" role="status"></div>
      <div id="lotOffer">
        <button id="comparePlot">다른 부지 보기</button>
        <button id="deed" class="primary">계약서 보기　${plotPrice} CR</button>
      </div>
      <div id="toolsBuild">
        <div id="lotTabs">
          <button>골조</button><button>가구</button><button>편집</button>
          <button id="housePlan">작은 집 도면</button>
          <button id="lotUndo">되돌리기</button>
        </div>
        <div id="lotParts"></div>
        <div id="lotActions">
          <span id="lotCell"></span>
          <select id="lotObjects" aria-label="이 칸의 부품"></select>
          <button id="lotRotate">회전 R</button><button id="lotPlace" class="primary">설치</button>
          <button id="lotMove">이동</button><button id="lotRemove">철거</button><button id="lotCancel">취소</button>
        </div>
      </div>
    </div>
    <div id="tourStick" hidden><i></i></div>
    <div id="tourHint" hidden>WASD 이동　·　화면을 끌어 둘러보기</div>`
  play.append(ui)
  play.classList.add('atHome')
  const el=<E extends HTMLElement=HTMLElement>(id:string)=>get<E>(id)
  const btn=(id:string)=>el<HTMLButtonElement>(id)
  const header=ui.querySelector('header')!, shelf=el('lotShelf')
  const info=el('lotInfo'), title=header.querySelector('small')!
  const select=el<HTMLSelectElement>('lotObjects')
  const abort=new AbortController()
  const options={signal:abort.signal}
  const keys=new Set<string>()
  const trail:Piece[][]=[]
  const cursor:Piece={kind:'floor',x:4,z:5,turn:0}
  const tourStick=el('tourStick')
  let tour:ReturnType<typeof estateTour>|undefined
  let tab=0, moving=-1, pending=false, disposed=false, dirty=true, hideRoof=true
  let placed=true
  let yaw=.55,pitch=.82,zoom=1,drag=-1,startX=0,startY=0,lastX=0,lastY=0,rotating=false
  let stickX=0,stickY=0
  const design=cottage()
  // A preview house has no effect on ownership or the material account.
  const pieces=()=>state.plot?.pieces??design
  const overlay=new T.Mesh(new T.RingGeometry(1.28,1.4,4,1,Math.PI/4),new T.MeshBasicMaterial({
    color:0xf8b84d,side:T.DoubleSide,transparent:true,opacity:.95,depthTest:false,depthWrite:false,
  }))
  overlay.rotation.x=-Math.PI/2
  overlay.renderOrder=11
  model.scene.add(overlay)

  const corner=new T.Vector3()
  let focusX=0,focusZ=0
  function resize(){
    const w=innerWidth,h=innerHeight
    camera.clearViewOffset()
    camera.zoom=1
    camera.aspect=w/h
    camera.fov=tour?70:51
    if(!tour){
      const tools=shelf.getBoundingClientRect()
      const top=header.getBoundingClientRect().bottom+6
      const sidePanel=tools.top<top+12
      const bottom=sidePanel?h-5:tools.top-5
      const left=sidePanel?tools.right+6:5
      const right=w-(sidePanel?70:5)
      const r=36
      camera.position.set(Math.sin(yaw)*Math.cos(pitch)*r,Math.sin(pitch)*r,Math.cos(yaw)*Math.cos(pitch)*r)
      camera.lookAt(0,.55,0)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      // Fit the projected plot to the space between controls, including
      // landscape layouts where the build controls sit at the left.
      let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
      for(let i=0;i<4;i++){
        corner.set(i&1?10:-10,0,i&2?10:-10).project(camera)
        minX=Math.min(minX,corner.x);maxX=Math.max(maxX,corner.x)
        minY=Math.min(minY,corner.y);maxY=Math.max(maxY,corner.y)
      }
      camera.zoom=zoom*Math.max(.15,Math.min(2*(right-left)/w/(maxX-minX),2*(bottom-top)/h/(maxY-minY)))
      corner.set(focusX,0,focusZ).project(camera)
      const blend=Math.min(1,Math.max(0,(zoom-1)*1.5))
      const cx=T.MathUtils.lerp((minX+maxX)/2,corner.x,blend)
      const cy=T.MathUtils.lerp((minY+maxY)/2,corner.y,blend)
      camera.setViewOffset(w,h,(w-left-right+w*camera.zoom*cx)/2,(h-top-bottom-h*camera.zoom*cy)/2,w,h)
    }
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    dirty=true
  }
  function detail(text:string,error=false){
    info.textContent=text
    info.classList.toggle('invalid',error)
  }
  function display(){
    const owned=!!state.plot
    const parts=pieces()
    title.textContent=owned?(tour?'산책 중':'BUILD　/　자재 '+(buildBudget-spent(parts))+'점'):'분양 답사　/　20 × 20 m'
    header.querySelector('span')!.textContent=owned&&!tour?'잔액 '+(earned(state.base!)-plotPrice)+' CR':''
    btn('lotTour').textContent=tour?'위에서 보기':'둘러보기'
    btn('lotRoof').hidden=!!tour
    btn('lotRoof').textContent=hideRoof?'지붕 보기':'지붕 숨기기'
    btn('housePlan').hidden=!!parts.length
    btn('lotUndo').disabled=!trail.length
    el('lotOffer').hidden=owned
    el('toolsBuild').hidden=!owned
    shelf.hidden=!!tour
    tourStick.hidden=el('tourHint').hidden=!tour
    el('lotView').hidden=!!tour
    model.grid(!tour&&owned)
    model.rebuild(parts,hideRoof&&!tour)
    if(owned)palette()
    else detail('견본 주택입니다. 계약하면 빈 부지와 건축 자재 '+buildBudget+'점을 받아요.')
    preview()
    resize()
  }
  function palette(){
    const list=el('lotParts')
    list.replaceChildren()
    list.hidden=tab===2
    ui.querySelectorAll<HTMLButtonElement>('#lotTabs button').forEach((b,i)=>{
      if(i<3)b.setAttribute('aria-pressed',String(i===tab))
    })
    for(const kind of kits[tab]??[]){
      const b=document.createElement('button')
      const def=catalogue[kind]
      b.innerHTML=def.name+'<small>'+def.cost+'점</small>'
      b.setAttribute('aria-pressed',String(cursor.kind===kind))
      b.onclick=()=>{
        placed=false
        cursor.kind=kind
        if(kind==='roof'&&hideRoof)toggleRoof()
        palette();preview()
        list.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({preventScroll:true})
      }
      list.append(b)
    }
  }
  function preview(keepSelection=false){
    dirty=true
    overlay.visible=!!state.plot&&!tour
    if(!overlay.visible){model.preview(undefined,true);return}
    const {x,z}=cursor
    const parts=pieces()
    const editing=tab===2&&moving<0
    el('lotCell').textContent='ABCDEFGHIJ'[x]+(z+1)+(editing?'':'　'+facing(cursor))
    overlay.position.set(x*2-9,.14,z*2-9)
    select.hidden=btn('lotMove').hidden=btn('lotRemove').hidden=!editing
    btn('lotRotate').hidden=btn('lotPlace').hidden=editing
    btn('lotCancel').hidden=moving<0
    if(editing){
      if(!keepSelection){
        select.replaceChildren()
        parts.forEach((p,i)=>{
          if(p.x===x&&p.z===z)select.add(new Option(catalogue[p.kind].name+' · '+facing(p),String(i)))
        })
      }
      const index=select.value===''?-1:Number(select.value)
      btn('lotMove').disabled=select.disabled=index<0
      btn('lotRemove').disabled=!!removalError(parts,index)
      model.preview(parts[index],true)
      detail(index<0?'고칠 부품이 놓인 칸을 눌러 주세요.':removalError(parts,index)||'목록에서 부품을 골라 옮기거나 철거하세요.')
    }else{
      const error=conflict(parts,cursor,moving)
      const idle=placed&&!!error
      if(idle)overlay.visible=false
      model.preview(idle?undefined:cursor,!error)
      btn('lotPlace').disabled=!!error
      btn('lotPlace').textContent=moving<0?'설치':'이동 확정'
      if(idle)detail('건축할 칸을 짚거나 편집에서 설치한 부품을 고르세요.')
      else detail(error||(moving<0?catalogue[cursor.kind].name+' · 땅을 짚고 설치하세요. 끌면 시점이 돌아갑니다.':'옮길 자리를 고르세요.'),!!error)
    }
  }
  function changeTab(index:number){
    placed=false
    moving=-1
    tab=index
    if(tab!==2){cursor.kind=kits[index][0];cursor.turn=0}
    palette();preview();resize()
  }
  function toggleRoof(){
    hideRoof=!hideRoof
    btn('lotRoof').textContent=hideRoof?'지붕 보기':'지붕 숨기기'
    model.rebuild(pieces(),hideRoof)
    dirty=true
  }

  async function apply(parts:Piece[],action:'buy'|'edit'|'undo'='edit'){
    if(pending||disposed)return
    const next={theme,pieces:parts}, b=state.base!
    if(!isPlot(next,b))return detail('부지 배치와 자재를 다시 확인하세요.',true)
    if(action==='buy'?(!!state.plot||earned(b)<plotPrice):state.plot?.theme!==theme)return
    const previous=state.plot
    ui.inert=pending=true
    detail('저장 중…')
    try{
      if(persistent)await savePlot(state,next)
      else state.plot=next
    }catch{
      if(!disposed)detail('저장하지 못했습니다. 변경 전 상태를 유지합니다. 저장 공간과 다른 탭을 확인하세요.',true)
      return
    }finally{
      ui.inert=pending=false
    }
    if(disposed)return
    if(action==='undo')trail.pop()
    if(previous&&action==='edit'){
      if(trail.length>=12)trail.shift()
      trail.push(previous.pieces)
    }
    moving=-1
    placed=true
    display()
    if(action==='buy')detail('열쇠를 받았습니다. 직접 짓거나 작은 집 도면을 펼쳐 보세요.')
    else if(action==='undo')detail('이전 배치로 돌아왔습니다.')
    else detail(persistent?'저장 완료 · 다음 칸을 고르세요.':'임시 플레이 · 이 창에서만 유지됩니다.')
    sound('relay')
  }
  function place(){
    if(tab===2&&moving<0||conflict(pieces(),cursor,moving))return
    const next=pieces().slice()
    if(moving>=0)next[moving]={...cursor}
    else next.push({...cursor})
    void apply(next)
  }
  function rotate(){
    if(tab===2&&moving<0)return
    placed=false
    cursor.turn=(cursor.turn+1)%4
    preview()
  }
  function purchase(){
    const balance=earned(state.base!)
    show('개인 부지 계약서',entry('주소',addresses[theme]+'　·　20 × 20 m')+
      entry('분양가',plotPrice+'크레딧　 /　보유 '+balance)+entry('계약 후',(balance-plotPrice)+'크레딧 · 건축 자재 '+buildBudget+'점')+
      paragraph('이 기록에 한 곳만 소유할 수 있어요. 계약한 뒤에는 부지를 교환할 수 없습니다. 견본 주택은 포함되지 않습니다.')+
      (persistent?'':paragraph('임시 플레이 중입니다. 창을 닫으면 계약과 건축 기록이 사라집니다.')),[
      button('계약 취소',close),button(plotPrice+'크레딧으로 구매',()=>{close();void apply([],'buy')},true)])
  }
  function toggleTour(){
    stop()
    tour=tour?undefined:estateTour(camera,pieces())
    display()
  }
  function leave(){
    if(!pending)exit(false)
  }
  btn('lotTour').onclick=toggleTour
  btn('houseGuide').onclick=()=>{stop();guidebook(state.plot?5:4)}
  btn('lotExit').onclick=leave
  btn('lotRoof').onclick=toggleRoof
  btn('deed').onclick=purchase
  btn('comparePlot').onclick=()=>exit(true)
  btn('housePlan').onclick=()=>show('작은 집 도면',paragraph('방 세로 세 칸, 가로 네 칸. 남쪽으로 현관을 내고 침대와 책상을 북쪽 창가에 둡니다. 모든 부품은 다시 옮기거나 철거할 수 있어요.')+
    entry('필요 자재',spent(design)+'점 / '+buildBudget+'점'),[
    button('돌아가기',close),button('도면대로 짓기',()=>{close();void apply(design)},true)])
  btn('lotUndo').onclick=()=>{if(trail.length)void apply(trail[trail.length-1],'undo')}
  btn('lotRotate').onclick=rotate
  btn('lotPlace').onclick=place
  btn('lotMove').onclick=()=>{
    if(!select.value)return
    placed=false
    moving=Number(select.value)
    Object.assign(cursor,pieces()[moving])
    preview()
  }
  btn('lotRemove').onclick=()=>{
    if(!select.value)return
    const i=Number(select.value)
    if(!removalError(pieces(),i))void apply(pieces().filter((_,index)=>i!==index))
  }
  btn('lotCancel').onclick=()=>{moving=-1;preview()}
  select.onchange=()=>preview(true)
  ui.querySelectorAll<HTMLButtonElement>('#lotTabs button').forEach((b,i)=>{if(i<3)b.onclick=()=>changeTab(i)})

  const ray=new T.Raycaster(), pointer=new T.Vector2(), hit=new T.Vector3()
  const plane=new T.Plane(new T.Vector3(0,1,0),-.12)
  function pointAt(px:number,py:number){
    if(!state.plot||tour)return
    pointer.set(px/innerWidth*2-1,1-py/innerHeight*2)
    ray.setFromCamera(pointer,camera)
    if(!ray.ray.intersectPlane(plane,hit))return
    const x=Math.floor((hit.x+10)*.5),z=Math.floor((hit.z+10)*.5)
    if(x<0||x>9||z<0||z>9)return detail('격자 안쪽을 눌러 주세요.',true)
    placed=false
    cursor.x=x;cursor.z=z
    preview()
  }
  function magnify(factor:number){
    if(zoom<=1){
      focusX=state.plot?cursor.x*2-9:0
      focusZ=state.plot?cursor.z*2-9:0
    }
    zoom=T.MathUtils.clamp(zoom*factor,.75,2.3)
    resize()
  }
  btn('lotIn').onclick=()=>magnify(1.18)
  btn('lotOut').onclick=()=>magnify(1/1.18)
  btn('lotReset').onclick=()=>{yaw=.55;pitch=.82;zoom=1;resize()}
  canvas.addEventListener('wheel',e=>{
    if(panel.open||tour||pending)return
    e.preventDefault()
    magnify(Math.exp(-e.deltaY*.001))
  },{...options,passive:false})
  canvas.addEventListener('pointerdown',e=>{
    if(drag!==-1||pending||panel.open)return
    startX=lastX=e.clientX
    startY=lastY=e.clientY
    drag=e.pointerId
    rotating=false
    canvas.setPointerCapture(drag)
  },options)
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerId!==drag||panel.open||pending)return
    const dx=e.clientX-lastX,dy=e.clientY-lastY
    lastX=e.clientX;lastY=e.clientY
    if(tour){tour.look(dx,dy);return}
    if(!rotating&&Math.abs(lastX-startX)+Math.abs(lastY-startY)<6)return
    rotating=true
    yaw-=dx*.007
    pitch=T.MathUtils.clamp(pitch+dy*.006,.46,1.52)
    resize()
  },options)
  canvas.addEventListener('pointerup',e=>{
    if(e.pointerId===drag&&!rotating&&!panel.open&&!pending)pointAt(e.clientX,e.clientY)
    if(e.pointerId===drag)drag=-1
  },options)
  canvas.addEventListener('lostpointercapture',()=>{drag=-1},options)

  function stick(e:PointerEvent){
    if(!tourStick.hasPointerCapture(e.pointerId))return
    const box=tourStick.getBoundingClientRect()
    stickX=T.MathUtils.clamp((e.clientX-box.left-box.width/2)/28,-1,1)
    stickY=T.MathUtils.clamp((box.top+box.height/2-e.clientY)/28,-1,1)
    tourStick.firstElementChild!.setAttribute('style','transform:translate('+stickX*22+'px,'+(-stickY*22)+'px)')
  }
  function stop(){
    drag=-1;stickX=stickY=0;keys.clear()
    tourStick.firstElementChild!.removeAttribute('style')
  }
  tourStick.onpointerdown=e=>{tourStick.setPointerCapture(e.pointerId);stick(e)}
  tourStick.onpointermove=stick
  tourStick.onlostpointercapture=stop
  window.addEventListener('blur',stop,options)
  window.addEventListener('keydown',e=>{
    if(panel.open||pending||e.altKey||e.metaKey||e.ctrlKey)return
    const k=e.code
    if(k==='Escape'||k==='KeyB'){
      e.preventDefault()
      if(!e.repeat){
        if(tour)toggleTour()
        else if(moving>=0)btn('lotCancel').click()
        else leave()
      }
      return
    }
    if(k==='KeyH'&&!e.repeat){btn('houseGuide').click();return}
    if(tour){keys.add(k);return}
    if(!state.plot||e.target===select)return
    if(k==='KeyR'&&!e.repeat)rotate()
    if(k==='Enter'&&!e.repeat&&(e.target===document.body||e.target===canvas)){
      e.preventDefault()
      place()
    }
    if(!k.startsWith('Arrow'))return
    e.preventDefault()
    placed=false
    cursor.x=T.MathUtils.clamp(cursor.x+Number(k==='ArrowRight')-Number(k==='ArrowLeft'),0,9)
    cursor.z=T.MathUtils.clamp(cursor.z+Number(k==='ArrowDown')-Number(k==='ArrowUp'),0,9)
    if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
    preview()
  },options)
  window.addEventListener('keyup',e=>keys.delete(e.code),options)
  const down=(code:string)=>Number(keys.has(code))
  display()
  return {resize,
    render(dt:number){
      if(!dirty&&!tour)return
      if(tour){
        if(keys.size)tour.look((down('ArrowRight')-down('ArrowLeft'))*380*dt,(down('ArrowDown')-down('ArrowUp'))*270*dt)
        tour.step(dt,stickX+down('KeyD')-down('KeyA'),stickY+down('KeyW')-down('KeyS'),keys.has('ShiftLeft')||keys.has('ShiftRight'))
      }
      renderer.render(model.scene,camera)
      dirty=false
    },
    dispose(){
      disposed=true
      abort.abort()
      ui.remove()
      play.classList.remove('atHome')
      model.dispose()
    },
  }
}
