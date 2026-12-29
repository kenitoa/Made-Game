import { freightRoute, shiftAt, shiftSeconds, type BaseAction, type Region, type RepairMethod } from './base'
import { button, close, entry, get, notify, paragraph, show } from './ui'
import type { Progress } from './save'
import type { startWorld } from './world'
import { focus } from './campaign'

type World=Awaited<ReturnType<typeof startWorld>>
type Commit=(action:BaseAction,done:()=>void)=>void
const supplies={
  R:{id:'P2-yard',name:'강철 지지대',place:'R 폐정비장',build:'경사로와 고지 데크'},
  O:{id:'B-wave',name:'유도 송신기',place:'O 안테나 회수함',build:'물류 창고와 이동 거점'},
  S:{id:'B-cache',name:'압축 송풍기',place:'S 능선 회수함',build:'사출대와 기상 관측기'},
}
const methods={tool:'냉각부 정비',combo:'펄스·송풍 연계',manual:'수동 전원 차단'}
const incidents=[
  {name:'준비 · 사라진 유도등',issue:'진입로의 홀수 등은 켜져 있고 짝수 등만 꺼졌습니다. 어느 회로를 연결할까요?',choices:['홀수 회로','짝수 회로'],correct:1,record:'짝수 회로 복구 · 경사로 양쪽의 유도등이 다시 켜졌다.'},
  {name:'점검 · 흔들리는 하중계',issue:'빈 승강판에서 하중계가 12kg을 가리킵니다. 적재 전에 무엇을 할까요?',choices:['빈 판에서 영점 조정','12kg 더 적재'],correct:0,record:'하중계 영점 복구 · 다음 교대에 정확한 적재량을 넘겼다.'},
  {name:'회수 · 뒤섞인 표찰',issue:'파란 상자에는 관측구에서 온 안테나 부품이 들어 있습니다. 어느 표찰을 붙일까요?',choices:['R · 격납구','S · 능선','O · 관측구'],correct:2,record:'화물 분류 완료 · 관측반이 잃어버린 수신기를 되찾았다.'},
  {name:'휴식 · 야간 신호',issue:'숙소에 빛이 들어온다는 무전입니다. 야간 착륙 경로도 열어 두어야 합니다.',choices:['모든 등 끄기','경사로 등만 유지'],correct:1,record:'야간 유도 전환 · 승무원이 잠든 동안에도 착륙선이 돌아왔다.'},
]
const stageNames=['부지 측량','지지대와 데크','물류 창고','고지 발진 기지']
export function outpost(state:Progress,world:World,commit:Commit,changed:(persist?:boolean)=>void){
  const base=()=>state.base!
  const data=()=>base().frontier
  let tracked=data().cargo!=='none'&&!state.flags.some(f=>f.startsWith('track:'))
  const shift=()=>shiftAt(state.seconds)
  const next=()=>freightRoute[data().stage]
  function objective():[string,string]|undefined {
    const f=data()
    if(!tracked||!base().accepted)return
    if(f.resolved==='none')return ['P2-yard','폐정비장에서 드론 정지하기']
    if(!base().b01)return ['B-terminal','중앙 작업장에 전력 복구하기']
    if(f.cargo!=='none')return ['P2-hill','남쪽 언덕에 '+supplies[f.cargo].name+' 인도하기']
    const region=next()
    if(region)return [supplies[region].id,supplies[region].place+' · '+supplies[region].name+' 인수']
    if(!f.upgraded)return ['B-terminal','공작대에서 정비 도구 강화하기']
    return ['P2-hill','남쪽 고지 기지 관리']
  }
  function track(){
    focus(state)
    tracked=true
    close()
    changed(true)
  }
  function summary(){
    const f=data()
    const cargo=f.cargo==='none'?next()?'다음 화물 · '+supplies[next()].name:'운송 완료':'운송 중 · '+supplies[f.cargo].name
    return entry('남쪽 고지 기지',stageNames[f.stage]+'　'+f.stage+' / 3 · '+cargo)
  }
  function journal(){
    const f=data()
    return '<h3>남쪽 기지 원정</h3>'+summary()
      +entry('폐정비장',f.resolved==='none'?'고장 드론을 제압하거나 차단기에서 전원을 분리하세요.':methods[f.resolved]+' 완료 · 냉각 회로의 역류가 과열을 일으켰다.')
      +(f.resolved==='none'?'':entry('정비 도구',f.upgraded?'조정 완료 · Q 회수 반경 15m, 도구 사거리 11m':'정비 부품 1개 · 중앙 공작대에서 조정 가능'))
      +incidents.map((e,i)=>f.events&(1<<i)?entry(e.name,e.record):'').join('')
  }
  function board(){
    const f=data(), region=next()
    const route=f.resolved==='none'?'R 폐정비장에 들어가세요. 드론과 맞서거나 실내 차단기를 사용할 수 있습니다.'
      :!base().b01?'중앙 작업장에 전력을 복구해 화물 운송을 시작하세요.'
      :f.cargo!=='none'?'H 남쪽 언덕에서 화물을 내리면 '+supplies[f.cargo].build+'를 설치합니다.'
      :region?supplies[region].place+'에서 '+supplies[region].name+'를 인수하세요. 기존 회수 자재와 별도로 운반합니다.'
      :'고지 기지가 완성됐습니다. 교대에 맞춰 사건을 해결하고 남쪽 사출대를 이용하세요.'
    show('남쪽 기지 원정',summary()+paragraph(route)+entry('운송 순서','R 지지대 → O 송신기 → S 송풍기 · 한 번에 한 개')
      +entry('길 찾기','추적을 선택한 뒤 왼쪽 위 목표를 누르면 이동합니다. 일지에서 다른 목표로 전환할 수 있습니다.'),[
      button(f.resolved!=='none'&&!base().b01?'중앙 작업장 추적':'남쪽 기지 원정 추적',track,true),
      ...(f.resolved!=='none'?[button('폐정비장 재방문',()=>{close();world.followSite('P2-yard')})]:[]),
      button('돌아가기',close)])
  }
  function finish(method?:RepairMethod){
    if(!method)return
    if(data().resolved!=='none'){
      notify('모의 정비 완료 · '+methods[method])
      return
    }
    commit({type:'repair',method},()=>{
      tracked=true
      changed()
      show('폐정비장 복구',entry('정지 방식',methods[method])
        +paragraph('드론의 냉각 회로에서 역류가 확인됐습니다. 정비 기록을 일지에 보관했습니다.')
        +entry('첫 정비 보상','도구 부품 1개 · 중앙 공작대에서 스캔과 정비 도구를 강화하세요.'),[
        ...(base().b01?[button('강철 지지대 인수',()=>load('R'),true)]:[]),
        button(base().b01?'탐사 계속하기':'중앙 작업장 추적',track)])
    })
  }
  async function enter(){
    show('폐정비장', '<p id="enteringBay" role="status">격납고 내부를 불러오는 중…</p>',[button('취소',close)])
    try{await world.enterBay(finish)}
    catch{
      if(document.getElementById('enteringBay'))show('정비장 연결 실패',paragraph('실내를 불러올 수 없습니다. 잠시 뒤 다시 시도하세요.'),[button('다시 시도',enter,true),button('닫기',close)])
    }
  }
  function hangar(){
    const f=data()
    const practice=f.resolved!=='none'
    show('R · 폐정비장',paragraph(practice?'전원이 차단된 드론입니다. 모의 정비에서 다른 방법을 시험할 수 있습니다. 보상은 최초 한 번 지급됩니다.':'경계 회로가 고장 난 정비 드론이 격납고를 돌고 있습니다.')
      +entry('제압','1.5초간 표시되는 예고선을 피하세요. 냉각부가 열릴 때 '+(f.upgraded?11:8)+'m 이내에서 E로 세 번 맞히세요. 방향키와 Space로 빠르게 이동합니다.')
      +entry('연계','단비의 펄스를 연결한 뒤 냉각부가 열리면 다온으로 송풍하세요.')
      +entry('수동 차단','전투 없이 같은 기록과 부품을 얻습니다. 실내에서 수동 차단을 누르면 차단기로 이동합니다.'),[
      ...(practice&&base().b01&&next()==='R'&&f.cargo==='none'?[button('강철 지지대 인수',()=>load('R'),true)]:[]),
      button(practice?'모의 정비 입장':'폐정비장 입장',enter,!practice),button('돌아가기',close)])
  }
  function load(region:Region){
    commit({type:'freight',region},()=>{
      track()
      notify(supplies[region].name+' 적재 · H 남쪽 언덕으로 운송하세요.')
    })
  }
  function incident(){
    const i=shift(),e=incidents[i]
    show(e.name,paragraph(e.issue)+'<p id="shiftAnswer" role="status"></p>',[
      ...e.choices.map((c,j)=>button(c,()=>{
        if(j!==e.correct){get('shiftAnswer').textContent='아직 문제가 남았습니다. 인계 내용을 다시 확인하세요.';return}
        if(i!==shift())return hill()
        commit({type:'incident',shift:i},()=>{
          show('교대 인계 완료',paragraph(e.record)+entry('근무 보너스','고지 사출 시 추진력 회복량이 10 늘었습니다.'),[button('기지 관리',hill,true),button('탐사 계속하기',close)])
        })
      })),button('뒤로',hill)])
  }
  function hill(){
    const f=data(),i=shift(), cargo=f.cargo,actions=[]
    if(cargo!=='none')actions.push(button(supplies[cargo].build+' 설치',()=>commit({type:'unload'},()=>{
      track()
      notify(supplies[cargo].build+' 설치 완료 · '+data().stage+' / 3')
    }),true))
    else if(f.stage<3)actions.push(button('다음 운송 확인',board,true))
    const count=incidents.filter((_,k)=>f.events&(1<<k)).length
    if(f.stage>=2&&!(f.events&(1<<i)))actions.push(button(incidents[i].name,incident))
    if(f.stage>=2)actions.push(button('물류 창고 입장',()=>{
      close()
      void world.enterHabitat({id:'H-depot',label:'물류 창고',theme:'engineering'})
    }))
    if(f.stage===3)actions.push(button('고지 사출',()=>{close();world.launchHill(count*10)},true))
    show('H · 남쪽 고지 기지',summary()+
      (cargo!=='none'?entry('설치 예정',supplies[cargo].build+' · 밀봉 화물을 개봉합니다.')
      :entry('시설','데크 → 물류 창고와 이동 거점 → 활공 사출대와 기상 관측기'))
      +(f.stage>=2?entry('교대 사건 '+count+' / '+incidents.length,(f.events&(1<<i)?'이번 교대 인계 완료':incidents[i].name)+' · 다음 교대까지 탐사 '+Math.ceil(shiftSeconds-state.seconds%shiftSeconds)+'초')
        +entry('근무 보너스','고지 사출 시 추진력 +'+count*10):''),[...actions,button('탐사 계속하기',close)])
  }
  function visit(id:string,regular:()=>void){
    if(id==='P2-yard'){hangar();return true}
    if(id==='P2-hill'){hill();return true}
    const f=data(),region=next()
    if(region&&supplies[region].id===id&&f.resolved!=='none'&&base().b01&&f.cargo==='none'){
      show(supplies[region].place,entry('고지 기지 특송',supplies[region].name+' · '+supplies[region].build+' 설치용')
        +paragraph('특송 화물은 기존 회수함의 자재와 재보급 시간에 영향을 주지 않습니다.'),[
          button(supplies[region].name+' 인수',()=>load(region),true),
          button('일반 회수함 열기',regular),button('돌아가기',close)])
      return true
    }
    return false
  }
  return {objective,board,visit,summary,journal,
    clear(){tracked=false},
    get bench(){return tracked&&data().stage===3&&!data().upgraded},
    mapButtons(){
      if(data().stage<2)return []
      return [button('남쪽 고지 기지로 이동',()=>{close();world.travel('H',2,114);changed(true)})]
    },
  }
}
