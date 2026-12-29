import * as T from 'three'
import type { createAvatar } from './avatar'
import type { Member, RepairMethod } from './base'
import { DroneRun, switchX, switchZ } from './drone'
import { createRepairRoom } from './repairRoom'
import { button, close, entry, get, notify, paragraph, show } from './ui'
import { sound } from './sound'
import './repairBay.css'

type Hooks={
  blocked:()=>boolean
  exit:(result?:RepairMethod)=>void
}

// This module is loaded on first entry. Only the controls survive a visit.
const ui=document.createElement('section')
ui.id='bay'
ui.setAttribute('aria-label','폐정비장 드론 제어')
ui.innerHTML=`<header><small id="bayMode"></small>
  <strong>폐정비장</strong><span id="bayHits">냉각부　0 / 3</span></header>
  <button id="bayExit">실외로</button>
  <div id="alertStrip"><strong id="warning" role="status"></strong><span id="bayClock"></span><i></i></div>
  <div id="bayKeys"><button id="breaker">수동 차단</button>
  <button id="evade" hidden>회피 <kbd>Space</kbd></button>
  <button id="tool">제압 시작 <kbd>E</kbd></button></div>`

export function openBay(renderer:T.WebGLRenderer,avatar:ReturnType<typeof createAvatar>,hooks:Hooks,upgraded:boolean,practice:boolean){
  const scene=new T.Scene()
  const room=createRepairRoom(scene)
  const camera=new T.OrthographicCamera(-12,12,12,-12,.1,80)
  const run=new DroneRun()
  const reach=upgraded?11:8
  const canvas=renderer.domElement
  const play=get('play')
  play.append(ui)
  play.classList.add('indoors')
  scene.add(avatar.root)
  avatar.root.visible=true
  const warning=get('warning'),alertStrip=get('alertStrip'),hits=get('bayHits'),timer=get('bayClock')
  const tool=get<HTMLButtonElement>('tool'),breaker=get<HTMLButtonElement>('breaker'),evade=get<HTMLButtonElement>('evade')
  get('bayMode').textContent='R　/　07　 '+(practice?'모의 정비':'정비 구역')
  function resetKeys(){
    breaker.hidden=false
    evade.hidden=true
    tool.hidden=false
    tool.innerHTML='제압 시작 <kbd>E</kbd>'
  }
  resetKeys()
  let lastLabel='',lastTime=-1,previousHits=-1
  let walking=false,toBreaker=false,destX=0,destZ=0
  let result:RepairMethod|undefined,endTicks=0
  let px=0,pz=7
  const ray=new T.Raycaster(),ndc=new T.Vector2(),target=new T.Vector3()
  const floor=new T.Plane(new T.Vector3(0,1,0),0)
  function resize(){
    const aspect=innerWidth/innerHeight
    const h=Math.max(11.9,10.5/aspect)
    camera.top=h;camera.bottom=-h
    camera.left=-h*aspect;camera.right=h*aspect
    camera.position.set(0,22,12)
    camera.lookAt(0,0,0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  function tap(e:PointerEvent){
    if(hooks.blocked()||!e.isPrimary||result)return
    ndc.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)
    ray.setFromCamera(ndc,camera)
    if(!ray.ray.intersectPlane(floor,target))return
    if(run.live&&Math.hypot(target.x-run.x,target.z-run.z)<1.65){use();return}
    if(!run.live&&Math.hypot(target.x-switchX,target.z-switchZ)<1.7){approach();return}
    walking=true
    toBreaker=false
    destX=T.MathUtils.clamp(target.x,-8.3,8.3)
    destZ=T.MathUtils.clamp(target.z,-9.25,9.25)
  }
  function manual(){
    walking=toBreaker=false
    let isolated=false
    function draw(){
      show('보조 전원반',paragraph('제어 단자를 먼저 분리한 뒤 주전원을 차단하세요. 정비 기록과 부품은 온전히 보존됩니다.')
        +entry('제어 단자',isolated?'분리됨':'연결됨')+'<p id="breakerFeedback" role="status"></p>',[
        ...(!isolated?[button('제어 단자 분리',()=>{isolated=true;draw()},true)]:[]),
        button('주전원 차단',()=>{
          if(!isolated){get('breakerFeedback').textContent='보호 잠금 · 제어 단자를 먼저 분리하세요.';return}
          close()
          finish('manual')
        },isolated),button('취소',close)])
    }
    draw()
  }
  function approach(){
    if(hooks.blocked()||run.live||result)return
    if(run.atSwitch)return manual()
    walking=toBreaker=true;destX=switchX+.85;destZ=switchZ
  }
  function finish(method:RepairMethod){
    result=method
    walking=toBreaker=false
    run.phase='offline'
    run.speed=0
    endTicks=27
    sound('relay')
  }
  function begin(){
    walking=toBreaker=false
    run.start()
    px=run.playerX;pz=run.playerZ
    tool.innerHTML='냉각부 조준 <kbd>E</kbd>'
    breaker.hidden=true
    evade.hidden=false
    sound('warning')
  }
  function use(){
    if(hooks.blocked()||result)return
    if(!run.live){
      if(run.atSwitch)return manual()
      return begin()
    }
    const shot=run.shoot(reach)
    if(shot==='tool')finish(shot)
    if(shot==='hit')sound('metal')
    if(shot==='far')notify('드론에서 '+reach+'m 안쪽으로 접근하세요.')
    if(shot==='closed')notify('돌진이 끝나면 냉각부가 열립니다.')
  }
  function dodge(){if(!hooks.blocked())run.dodge()}
  function fail(){
    walking=toBreaker=false
    px=run.playerX;pz=run.playerZ
    resetKeys()
    sound('relay')
    show('입구로 긴급 복귀',paragraph('드론의 돌진에 맞았습니다. 자재와 운송 화물은 그대로입니다.')
      +entry('회피 요령','예고선 옆으로 이동하세요. 돌진이 끝나면 E로 냉각부를 세 번 맞히세요.'),[
      button('다시 도전',()=>{close();begin()},true),button('수동 차단으로 전환',()=>{close();approach()}),
      button('실외로',()=>{close();hooks.exit()})])
  }
  function skill(member:Member,duration:number){
    if(!run.live)return
    if(run.skill(member,duration))finish('combo')
    else if(member==='daon')notify('펄스 연결 후 냉각부가 열리면 송풍하세요.')
    else if(member==='astra')notify('예고선 밖으로 이동한 뒤 냉각부를 겨냥하세요.')
  }

  function updateReadout(){
    const p=run.phase
    const text=p==='idle'?(toBreaker?'차단기로 이동 중':'바닥을 누르거나 방향키로 이동')
      :p==='aim'?(run.charged?'펄스 연결 · 예고선 밖으로 이동':'돌진 경고 · 예고선 밖으로 이동')
      :p==='dash'?(run.charged?'돌진 중 · 송풍 준비':'돌진 중')
      :p==='vent'?(run.charged?'냉각부 개방 · 다온으로 송풍':run.distance>reach?'냉각부 개방 · '+reach+'m 안으로 이동':'냉각부 개방 · 도구 발사')
      :'전원 차단 완료'
    if(text!==lastLabel){
      lastLabel=text
      warning.textContent=text
      alertStrip.dataset.phase=p
    }
    if(previousHits!==run.hits){
      previousHits=run.hits
      hits.textContent='냉각부　'+run.hits+' / 3'
    }
    const time=run.live?Math.ceil(run.seconds*10):0
    if(lastTime!==time){
      timer.textContent=time?(time/10).toFixed(1)+'초':''
      lastTime=time
      alertStrip.style.setProperty('--remaining',String(run.live?1-run.progress:1))
    }
    const active=p==='vent'&&run.distance<=reach&&run.ready
    const atSwitch=p==='idle'&&run.atSwitch
    if(tool.hidden!==atSwitch)tool.hidden=atSwitch
    if(active!==tool.classList.contains('fire'))tool.classList.toggle('fire',active)
    if(evade.disabled===run.dodgeReady)evade.disabled=!run.dodgeReady
  }
  function step(dx:number,dz:number){
    if(result){
      if(--endTicks===0)hooks.exit(result)
      return
    }
    if(dx||dz)walking=toBreaker=false
    if(walking){
      dx=destX-run.playerX;dz=destZ-run.playerZ
      const d=Math.hypot(dx,dz)
      if(d<.13){
        walking=false;dx=dz=0
        if(toBreaker)return manual()
      }else{dx/=d;dz/=d}
    }
    px=run.playerX;pz=run.playerZ
    const prior=run.phase
    if(run.step(dx,dz))return fail()
    if(prior!==run.phase)sound(run.phase==='aim'?'warning':run.phase==='dash'?'travel':'metal')
  }
  function render(dt:number,fraction:number){
    const reduced=document.body.classList.contains('reduced')
    avatar.root.position.set(T.MathUtils.lerp(px,run.playerX,fraction),0,T.MathUtils.lerp(pz,run.playerZ,fraction))
    avatar.root.rotation.y=-run.facing
    avatar.animate(dt,run.speed,false,false)
    room.step(dt,run,reduced)
    updateReadout()
    renderer.render(scene,camera)
  }
  function exit(){
    if(!hooks.blocked()&&!result)hooks.exit()
  }
  const exitButton=get('bayExit')
  exitButton.onclick=exit
  tool.onclick=use
  breaker.onclick=approach
  evade.onclick=dodge
  canvas.addEventListener('pointerdown',tap)
  resize()
  updateReadout()
  return {
    step,render,resize,skill,use,dodge,
    get live(){return run.live},
    dispose(){
      canvas.removeEventListener('pointerdown',tap)
      exitButton.onclick=tool.onclick=breaker.onclick=evade.onclick=null
      scene.remove(avatar.root)
      room.dispose()
      play.classList.remove('indoors')
      ui.remove()
    }
  }
}
