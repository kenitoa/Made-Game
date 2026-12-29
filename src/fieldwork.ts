import type * as T from 'three'
import type { Point } from './world'
import type { Progress, Zone } from './save'
import { contractCount, courses, finishCourse } from './campaign'
import { routes, samples, relay, type Course } from './fieldSites'
import { questModels } from './questModels'
import { get, button, show, close, entry, notify } from './ui'
import { sound } from './sound'

type Reading = { result:string, clue?:string, choices?:string[], answer?:number }
const readings:Record<string,Reading>={
  'q-S0':{result:'기준광 8단위 · 서쪽 반사판으로 이동'},
  'q-S1':{result:'광학 필터 회수 · 반사 효율 75%',
    clue:'첫 지점의 빛은 8단위, 여기서 회수한 빛은 6단위입니다. 통과한 빛의 비율과 같은 필터를 고르세요.',
    choices:['25% 필터','75% 필터','50% 필터'],answer:1},
  'q-R0':{result:'구동 코일 회수 · 비상 제동이 먼저 작동했다',
    clue:'바퀴의 발열 기록은 정지 9초 전, 운전석은 11초 전부터 비어 있었습니다. 어떤 회로가 브레이크를 작동시켰을까요?',
    choices:['무인 제동 회로','운전석 페달'],answer:0},
  'q-O0':{result:'송신부 회수 · '+courses.O+' 유도선 발견',
    clue:'소명의 신호는 짧게 두 번, 길게 한 번입니다. 같은 순서의 반송파를 중계로에 연결하세요.',
    choices:['장 · 단 · 단','단 · 장 · 단','단 · 단 · 장'],answer:2},
  'q-H0':{result:'착륙 기준점 확보 · 중앙 데크와 교대선 동기화'},
  'q-H1':{result:'호숫가의 예비 배관에서 뿌리의 맥동 감지'},
  'q-H2':{result:'창가 21°C · 온실의 잎이 열을 잡아 준다'},
  'q-S2':{result:'지지대 1칸 침하 · '+courses.S+' 점검 요청'},
  'q-R1':{result:'로버가 동쪽으로 우회했다 · '+courses.R+' 잠금 해제'},
  'q-R2':{result:'날개 좌우의 압력 차 0 · 상승 기류를 확인하자'},
  'q-O1':{result:'첫 반향 0.4초 · 승강기 쪽에서 더 강하다'},
  'q-O2':{result:'둘째 반향 0.8초 · 음영분지 외벽과 일치'},
}

type Hooks={
  changed:()=>void
  stop:()=>void
  restore:(amount:number)=>void
  face:(x:number,z:number)=>void
}

export function fieldwork(scene:T.Scene, floor:(x:number,z:number)=>number, state:Progress, hooks:Hooks){
  const models=questModels(scene,floor,false)
  const play=get('play')
  const hud=get('routeHud'), scan=get('scan'), dash=get('dash')
  const label=hud.querySelector('span')!, timer=hud.querySelector('b')!, tip=hud.querySelector('small')!
  const target:Point={id:'',label:'',model:'',zone:'H',kind:'signal',x:0,z:0,radius:3}
  let path:Course|undefined, run:ReturnType<typeof relay>|undefined
  let lastTime=-1, count=0, ready=false
  let startLabel=''
  function updateGoal(){
    const objective=get('objective')
    const text=run?'Shift · '+target.label:startLabel
    objective.querySelector('span')!.textContent=text
    objective.title=run?'다음 게이트 방향 맞추기':'목표까지 자동 이동'
    objective.setAttribute('aria-label',text+' · '+objective.title)
    get('beacon').setAttribute('aria-label',objective.title)
  }
  function place(){
    const index=run?.index??0
    const [x,z]=path?.[index]??samples[target.zone as Zone][Number(target.id.at(-1))]
    target.x=x
    target.z=z
    const at=(i:number)=>path?.[i]?{x:path[i][0],z:path[i][1]}:undefined
    models.show(run?'gate':'scan',x,z,at(index+1),at(index-1))
    hud.hidden=false
    play.classList.add('fielding')
    play.classList.toggle('racing',!!run)
    timer.textContent=''
    lastTime=-1
    if(run&&path){
      label.textContent='게이트  '+index+' / '+(path.length-1)
      tip.textContent='달리며 통과  ·  Q 방향 맞추기'
    }else{
      label.textContent=path?'Q  ·  출발 신호 수신':'Q  ·  신호 분석'
      tip.textContent=path?'출발점 3m 안에서 스캔':'발신기 '+target.radius+'m 안에서 스캔'
    }
    dash.classList.toggle('lit',!!run)
  }
  function select(id=''){
    models.commission(state.flags.includes('commissioned'))
    count=contractCount(state)
    if(target.id===id&&id){
      if(run)updateGoal()
      return target
    }
    run=path=undefined
    target.id=''
    dash.classList.remove('lit')
    scan.classList.remove('lit')
    ready=false
    if(!readings[id]&&!id.startsWith('dash-')){
      hud.hidden=true
      play.classList.remove('fielding','racing')
      models.show('idle',0,0)
      return
    }
    const zone=id.split('-')[1][0] as Zone
    if(id.startsWith('dash-'))path=routes[zone]
    startLabel=get('objective').querySelector('span')!.textContent??''
    target.id=id
    target.zone=zone
    target.label=path?courses[zone]:'조사 발신기'
    target.radius=path?3:count>=6||state.base?.frontier.upgraded?10:6
    place()
    return target
  }
  function reset(){
    if(!run)return
    run=undefined
    ready=false
    updateGoal()
    place()
    notify('코스를 벗어났습니다. 출발점에서 Q로 재시작하세요.')
  }
  function align(){
    hooks.face(target.x,target.z)
  }
  function ping(x:number,z:number,grounded:boolean){
    if(!target.id)return
    if(run){align();return}
    if(!grounded)return notify('착지한 뒤 발신기를 스캔하세요.')
    const distance=Math.hypot(x-target.x,z-target.z)
    if(distance>target.radius){
      const direction=['북','북동','동','남동','남','남서','서','북서']
      const i=(Math.round(Math.atan2(target.x-x,z-target.z)*4/Math.PI)+8)%8
      notify('신호 포착 · '+direction[i]+'쪽 '+Math.ceil(distance)+'m · '+target.radius+'m 이내에서 Q')
      return
    }
    hooks.stop()
    if(path){
      run=relay(path)
      updateGoal()
      scan.classList.remove('lit')
      hooks.restore(100)
      place()
      if(target.zone==='H'){
        const [gx,gz]=path[path.length-1]
        hooks.face(gx,gz)
      }else align()
      notify(matchMedia('(pointer: coarse)').matches?'달리기 버튼과 이동 패드로 금빛 문 통과':'Shift + 이동 · 금빛 문을 순서대로 지나세요.')
      return
    }
    const id=target.id, reading=readings[id]
    const record=()=>{
      if(!state.flags.includes(id))state.flags.push(id)
      hooks.changed()
      sound('relay')
      notify(reading.result)
    }
    if(!reading.choices)return record()
    show('Q · 주파수 분석',entry('탐색 결과',reading.clue!)+'<p id="reading" role="status"></p>',
      reading.choices.map((choice,i)=>button(choice,()=>{
        if(i!==reading.answer){get('reading').textContent='파형이 일치하지 않습니다. 관측값을 다시 대조하세요.';return}
        close()
        record()
      })))
  }
  function step(x:number,z:number,distance:number,sprinting:boolean,dt:number){
    if(!run){
      if(!target.id)return
      const d2=(target.x-x)**2+(target.z-z)**2
      models.clearance(d2)
      const near=d2<=target.radius**2
      if(near!==ready){
        ready=near
        scan.classList.toggle('lit',ready)
        timer.textContent=ready?'범위 안':''
      }
      return
    }
    const event=run.step(x,z,distance,sprinting,dt)
    const tenths=Math.floor(run.seconds*10)
    if(tenths!==lastTime){
      lastTime=tenths
      timer.textContent=(tenths/10).toFixed(1)+'초'
    }
    if(!event)return
    if(event==='walk')return notify('도움닫기가 필요합니다. Shift를 누르고 2m 이상 달리세요.')
    if(event==='lost')return reset()
    hooks.restore(12)
    sound('relay')
    if(event==='gate')return place()
    const seconds=run.seconds
    const best=finishCourse(state,target.id,seconds)
    run=undefined
    hooks.stop()
    hooks.changed()
    notify('완주 '+seconds.toFixed(2)+'초'+(best?' · 개인 최고 기록!':'')+' · J에서 재도전')
  }
  return {select,step,reset,ping,align,update:models.update,
    get racing(){return !!run},
    get efficient(){return count>=3},
    get cooldown(){return count>=6 ? .8 : 1.5},
    dispose(){
      play.classList.remove('fielding','racing')
      hud.hidden=true
      scan.classList.remove('lit')
      dash.classList.remove('lit')
      models.dispose()
    },
  }
}
