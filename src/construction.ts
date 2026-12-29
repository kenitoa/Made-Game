import './construction.css'
import { visitJob } from './expeditionJobs'
import { contractGoal, contracts, focus, type Goal } from './campaign'
import { outpost } from './outpost'
import { constructionJobs, availableLoot, refund, upgradeCost, type Region, applyBase, baseError, emptyBase, modules, power, type Base, type BaseAction, type ModuleKind, type Placement } from './base'
import { saveBase, type Progress } from './save'
import { icon, type Icon } from './icons'
import { button, close, entry, get, notify, panel, paragraph, show } from './ui'
import { sound } from './sound'
import type { startWorld } from './world'

const core: ModuleKind[] = ['solar','bench','tower']
const categories: ModuleKind[][] = [core,['garden','cabin','launch'],['lamp1','lamp2','lamp3']]
const glyph: Record<ModuleKind, Icon> = {solar:'Lightning', bench:'Settings', tower:'Target',
  garden:'Sparkles', cabin:'MessageCircle', launch:'Wind', lamp1:'Star', lamp2:'Star', lamp3:'Star'}
const lamp='독립 전지를 쓰는 유도등입니다. 중앙 통로를 제외한 빈칸에 설치하세요.'
const purpose = {
  solar:'집전판을 펼쳐 작업장에 전력을 공급합니다.',
  bench:'회수한 기록을 읽고 설비 도면을 복원합니다.',
  tower:'귀환등을 밝히고 능선의 고도 신호를 찾습니다.',
  garden:'가동 240초마다 휴대식 한 개를 생산합니다. 지상에서 G로 추진력 40 회복.',
  cabin:'두 동료의 개인 의뢰를 받습니다. 전원을 꺼도 합류한 동료와 계속 탐사합니다.',
  launch:'승강판에서 12m 상공으로 사출합니다. 정점에서 점프를 눌러 활공하세요.',
  lamp1:lamp, lamp2:lamp, lamp3:lamp,
}
const names = {danbi:'단비',daon:'다온'}
const party = ['danbi','daon'] as const
const supplySites = {R:'B-rail',O:'B-wave',S:'B-cache'}
const regions = ['R','O','S'] as const
const sources = {R:'R 격납구', O:'O 관측구', S:'S 능선'}
function supplyInfo(b:Base, region:Region) {
  const c=b.caches[region]
  return sources[region]+' · '+(c.wait>0?Math.ceil(c.wait)+'초 후 입고':materials(c.remaining))
}
type Step = [string,string,ModuleKind]
function expansion(b:Base, preferCrew=false): Step {
  const here='B-terminal'
  const danbi=b.crew.danbi, daon=b.crew.daon
  const cabin=b.buildings.find(v=>v.kind==='cabin')
  const needCrew=!danbi.joined||!daon.joined
  const crewFirst=preferCrew&&needCrew
  if(!crewFirst&&!b.b03){
    if(!b.caches.R.found)return ['B-rail','격납구에서 이송 기록 회수하기','bench']
    if(!b.caches.O.found)return ['B-wave','관측구에서 수신 기록 회수하기','bench']
    if(!b.decoded)return [here,'공작대에서 증설 도면 해독하기','bench']
    if(!b.buildings.some(v=>v.kind==='solar'))return [here,'집광기 다시 설치하기','solar']
  }else{
    for(const m of party){
      const person=b.crew[m]
      if(!person.invited||person.joined)continue
      const prefix=m==='danbi'?'D-':'W-'
      for(let i=0;i<(m==='danbi'?2:3);i++)if(!(person.tasks&(1<<i)))
        return [prefix+(i+1),names[m]+' · '+(m==='danbi'?'시험 회로 분리 ':'풍향 표지 수리 ')+(i+1),'cabin']
    }
    if(!needCrew){
      if(!b.combo)return ['B-fan','능선 송풍기에서 두 기술 연계하기','cabin']
      return [here,danbi.tuned&&daon.tuned?'중앙 정비 데크 관리':'공작대에서 동료 도구 조정하기','bench']
    }
    if(cabin){
      if(!cabin.on)return [here,'승무원실 전원 켜기','cabin']
      if(daon.joined&&!b.caches.R.found)return ['B-rail','단비 · 이송 기록 찾기','cabin']
      return [here,'승무원실에서 개인 의뢰 받기','cabin']
    }
  }
  const upgrade=!crewFirst&&!b.b03
  const cost=upgrade?upgradeCost:modules.cabin.cost
  const choice=upgrade?'solar':'cabin'
  const missing=cost.findIndex((n,i)=>n>b.stock[i])
  if(missing>=0){
    const r=regions.find(r=>availableLoot(b,r)[missing])??regions[missing]
    return [supplySites[r],sources[r]+' · 자재 확보하기',choice]
  }
  return [here,upgrade?'집광기 10kW로 증설하기':'승무원실 설치하기',choice]
}
const cellName = (col: number, row: number) => 'ABCDEF'[col] + (row + 1)
const direction = ['남쪽 ↓','서쪽 ←','북쪽 ↑','동쪽 →']
const materials = (n:number[]) => '합금재 '+n[0]+' · 회로 '+n[1]+' · 섬유 '+n[2]
const jobName = (b:Base) => b.b01 ? 'B02 · '+constructionJobs.B02 : 'B01 · '+constructionJobs.B01

function nextStep(b:Base): [string,string,ModuleKind] {
  const here = 'B-terminal'
  if (!b.deck) return [here,'서쪽 단말에서 데크 펼치기','solar']
  if (b.b01 && b.pinned && !b.record) return ['B-cache','능선에서 고도 기록 회수하기','tower']
  const needsTower = !b.pinned && !b.b02
  if(b.b02)return expansion(b)
  const needed = core.filter(k => k === 'solar' || (k === 'bench' ? !b.b01 || b.pinned : needsTower))
  for (const k of needed) {
    if (k==='tower' && !b.blueprint) return [here,'공작대에서 측량탑 도면 복원하기','bench']
    if (k==='tower' && !b.supply) return ['B-supply','서쪽 보급품 회수하기','tower']
    const unit = b.buildings.find(unit=>unit.kind===k)
    if (!unit?.on) return [here,modules[k].label+(unit?' 전원 켜기':' 설치하기'),k]
  }
  return b.pinned ? [here,'공작대에 고도 기록 제출하기','bench'] : [here,'측량탑에서 신호 고정하기','tower']
}

type World = Awaited<ReturnType<typeof startWorld>>

export function construction(state:Progress, world:World, persistent:boolean, changed:(persist?:boolean)=>void, home:()=>void) {
  state.base ??= emptyBase()
  const base = () => state.base!
  const editor = get<HTMLDialogElement>('builder')
  let tracking = false, pending = false
  let choice: ModuleKind = 'solar'
  let ghost: Placement | undefined
  const stopping:ModuleKind[]=[]
  let confirmation: 'reroute'|'remove'|'toggle'|undefined
  let note = ''
  const active = () => state.flags.includes('H02')
  let interrupted=false
  const installed = (kind:ModuleKind) => base().buildings.find(unit=>unit.kind===kind)
  let trackedSite:Region|undefined
  let lookout:'S04'|'S06'|undefined
  let crewFirst=false
  const frontier=outpost(state,world,commit,changed)
  function campaignStep():Goal {
    const [id,label]=nextStep(base())
    return [id,label]
  }
  function untrack(){
    frontier.clear()
    tracking=crewFirst=false
    trackedSite=lookout=undefined
  }
  function reward(index:number, done:()=>void){
    if(contractGoal(state,index)?.[0]===contracts[index].contact)void commit({type:'grant',index},done)
  }
  function currentStep():Step {
    const b=base()
    if(!b.b02)return nextStep(b)
    if(lookout==='S04'&&!state.flags.includes('S-service'))return ['S04','정비로 · 모래의 수첩 찾기','cabin']
    if((lookout||b.combo)&&!state.flags.includes('S-weather'))return ['S06','능선 전망대의 보상함 열기','bench']
    return expansion(b,crewFirst)
  }
  function objective(): [string,string] | undefined {
    if (!base().accepted) return
    const route=frontier.objective()
    if(route)return route
    if (!tracking) return
    if (trackedSite) return [supplySites[trackedSite],sources[trackedSite]+' · 자재 회수하기']
    const [id,text]=currentStep()
    return [id,text]
  }
  function track(enable:boolean,region?:Region,crew=false,route?:'S04'|'S06') {
    frontier.clear()
    focus(state)
    lookout=route
    tracking=enable
    trackedSite=region
    crewFirst=crew
    close()
    changed(true)
  }
  function journalEntry() {
    const b=base()
    if (!active()) return entry('기지 건설','에어록 훈련을 마치면 가람이 무전을 보냅니다.')
    if (!b.accepted) return entry('새 의뢰','가람 · '+constructionJobs.B01)
    return entry('B01 · '+constructionJobs.B01,b.b01?'완료 · 작업장 전력 복구':nextStep(b)[1])
      + (b.b01?entry('B02 · '+constructionJobs.B02, b.b02?'완료 · 첫 바람길 기록됨':nextStep(b)[1]):'')
      + (b.b02?entry('B03 · '+constructionJobs.B03,b.b03?'완료 · 증설 기술 확보':expansion(b)[1])
        +entry('B04 · '+constructionJobs.B04,b.b04?'완료 · 첫 동료 합류':expansion(b,true)[1])
        +entry('원정대',party.map(m=>names[m]+' '+(b.crew[m].joined?(b.crew[m].tuned?'조정 완료':'합류'):b.crew[m].invited?'의뢰 중':'초대 전')).join(' · '))
        +entry('능선 송풍기',b.crew.danbi.tuned&&b.crew.daon.tuned?'조정 완료 · 펄스 8초, 순풍 6초':b.combo?'첫 연계 성공 · 공작대에서 도구를 조정하세요.':'단비의 유도 펄스가 유지될 때 다온의 송풍을 연결하세요.'):'')
      + (state.flags.includes('S-service')?entry('모래의 수첩','측량 스캐너에서 남서쪽으로 걸어가면 전망대에 닿는다.'):'')
      + (state.flags.includes('S-weather')?entry('전망대 보상 · 교대 일지','집전판이 처음 바람을 맞은 날, 세 사람이 능선에 함께 섰다.'):'')
      + entry('보관 자재',materials(b.stock))
      + frontier.journal()
  }
  function mapEntry() {
    const b=base()
    if (!b.accepted) return ''
    const p=power(b)
    return entry('H · 중앙 정비 데크',b.deck?b.buildings.length+'개 설치 · 사용 '+p.used+' / '+p.supply+' kW':'통합 기록실 북동쪽 · 서쪽 진입대')
      +frontier.summary()
      + (b.pinned?entry('S · 첫 바람길', '지도에 표시된 세 개의 청록색 고리 안에서 점프한 뒤 활공하세요. 관측 돔 남쪽 정비로를 따라 걸어갈 수도 있습니다.'):'')
      + (b.b01?regions.map(r=>entry('회수함',supplyInfo(b,r))).join(''):'')
  }
  function jobButtons(includeReturn=true) {
    if (!active()) return []
    if (!base().accepted) return [button('가람의 건설 의뢰',offer,true)]
    const focused=!!frontier.objective()
    const buttons=[button('남쪽 기지 원정',frontier.board)]
    if(includeReturn&&(tracking||focused))buttons.unshift(button('메인 퀘스트 추적',()=>track(false)))
    if(!tracking&&!focused)buttons.unshift(button('건설 의뢰 추적하기',()=>track(true)))
    if(focused&&!base().b01)buttons.push(button('건설 의뢰 추적하기',()=>track(true)))
    if(base().b01)buttons.push(button('기지 목표 선택',()=>{
      const b=base()
      show('기지 목표 선택',entry('기지',nextStep(b)[1])+entry('재보급','탐사 중 240초마다 한 묶음이 준비됩니다. 일시정지와 편집 중에는 시간이 흐르지 않습니다.'),[
        button('건설 의뢰 추적하기',()=>track(true),true),
        ...(b.b02?[button('동료 의뢰 추적하기',()=>track(true,undefined,true))]:[]),
        ...(b.b02&&!state.flags.includes('S-service')?[button('외곽 정비로 · 수첩 찾기',()=>track(true,undefined,false,'S04'))]:[]),
        ...(b.b02&&!state.flags.includes('S-weather')?[button('능선 전망대 · 보상함 찾기',()=>track(true,undefined,false,'S06'))]:[]),
        ...regions.map(r=>button(supplyInfo(b,r),()=>track(true,r)))])
    }))
    return buttons
  }
  async function commit(action:BaseAction, done:()=>void) {
    if (pending) return
    const host=editor.open?editor:panel
    pending=true
    interrupted=false
    host.setAttribute('aria-busy','true')
    host.inert=true
    try {
      const next=applyBase(base(),action)
      if (persistent) await saveBase(state,next)
      else state.base=next
    } catch (err) {
      if(interrupted)return
      const msg=err instanceof Error && !(err instanceof DOMException) ? err.message : '저장 공간과 브라우저 권한을 확인하세요.'
      if (editor.open) {
        get('buildMessage').textContent='변경하지 못했습니다. '+msg
      } else {
        show('저장 실패',paragraph('자재와 진행 상태를 유지했습니다. '+msg),[
          button('다시 시도',()=>commit(action,done),true),button('취소',close)])
      }
      return
    } finally {
      pending=false
      host.inert=false
      host.removeAttribute('aria-busy')
    }
    if(action.type==='record'||action.type==='loot')trackedSite=undefined
    if(action.type==='invite'){lookout=undefined;crewFirst=true;trackedSite=undefined}
    if(action.type==='invite')frontier.clear()
    if(action.type==='accept')untrack()
    changed()
    if(interrupted)return
    sound(action.type==='toggle'||action.type==='build'?'relay':'record')
    done()
  }

  function offer() {
    if (!active() || base().accepted) return
    show('가람 · '+constructionJobs.B01,
      paragraph('기록실 북동쪽에 빈 정비 부지가 있어요. 작업장에 불을 켜 주실래요? 측량탑까지 살리면 능선에서 돌아오는 길도 보일 거예요.')
      + entry('초기 자재','합금재 8 · 회로 4 · 섬유 2')
      + paragraph(persistent?'기지 완공에 필요한 작업장입니다. 수락하면 J 일지에서 자재를 주는 현장 의뢰 6건도 열립니다.':'임시 플레이 중입니다. 페이지를 닫으면 건설 기록이 사라집니다.'),[
        button('건설 의뢰 수락',()=>commit({type:'accept'},()=>{
          close()
          notify('건설 계약 체결 · J에서 현장 의뢰 6건을 확인하세요.')
        }),true),button('나중에 하기',close),
      ],'garam')
  }
  function interact(id:string) {
    if (!active()) return
    if (!base().accepted) return offer()
    if (frontier.visit(id,()=>visitJob(id,base(),commit)))return
    if (visitJob(id,base(),commit)) return
    if (id==='B-fan'){
      show('능선 송풍기',paragraph('단자 반경 5m 안에서 단비로 유도 펄스(2 → C)를 보내고 다온으로 바꿔 송풍을 전개하세요(3 → C).')
        +entry('상승류 8초','점프한 뒤 활공해 서쪽 관측대에 착륙하세요. 아스트라의 기류 판독(1 → C)으로 착지점을 찾을 수 있습니다.')
        +entry('정비로','남서쪽으로 걸어가도 같은 관측대에 도착합니다.'),[button('탐사 계속하기',close,true)])
    } else if (id==='B-supply') {
      show('H · 서쪽 보급품',paragraph('측량탑 조립에 사용할 밀폐 부품과 회로가 남아 있습니다.')
        + entry('회수 자재',materials([2,2,1])),[
          button('보급품 회수',()=>commit({type:'supply'},()=>{
            close()
            notify('측량탑 자재 확보 · 단말로 복귀하세요.')
          }),true),button('돌아가기',close),
        ])
    } else if (!base().deck) {
      show('중앙 정비 데크', paragraph('서쪽 진입대의 잠금을 풀면 12 × 10m 데크와 비상 전원이 전개됩니다.')
        +entry('가용 면적','24칸 · 중앙 통로 6칸 제외')+entry('보유 자재',materials(base().stock)),[
          button('데크 펼치기',()=>commit({type:'deck'},openEditor),true),button('뒤로',close)])
    } else openEditor()
  }

  function openEditor(module?:ModuleKind) {
    close()
    choice=module ?? (frontier.bench?'bench':currentStep()[2])
    ghost=confirmation=undefined
    note=''
    editor.innerHTML=`
      <header>
        <div><small>H &nbsp;/&nbsp; 01　CENTRAL DECK</small><h2 id="buildTitle">중앙 정비 데크</h2></div>
        <div id="resources"></div>
        <button id="exitBuild" aria-label="탐사로 돌아가기">${icon('Close')}</button>
      </header>
      <section class="yard">
        <aside><div id="load"></div><div id="categories"></div><div id="plans"></div></aside>
        <div class="deckFrame"><div id="grid" role="group" aria-label="건설 부지 6열 5행"></div></div>
        <section class="inspector"><div id="detail"></div>
          <div id="buildMessage" role="status" aria-live="polite"></div>
          <div id="actions"></div></section>
      </section>
      <footer><span id="jobStep"></span><span class="keyGuide">방향키 이동　 R 회전　 Enter 확정　 Esc 뒤로</span></footer>`
    get('exitBuild').onclick=exit
    const grid=get('grid')
    for(let i=0;i<30;i++){
      const cell=document.createElement('button')
      cell.onclick=()=>selectCell(i%6,Math.floor(i/6))
      grid.append(cell)
    }
    editor.oncancel=e=>{e.preventDefault();back()}
    editor.onkeydown=handleKey
    editor.showModal()
    render()
    world.edit(grid)
  }
  function closeEditor(){
    world.edit()
    editor.close()
    editor.replaceChildren()
    editor.onkeydown=editor.oncancel=null
  }
  function exit() {
    if(pending)return
    closeEditor()
    const goal=get('objective').querySelector('span')?.textContent
    if (!base().b02&&goal) notify(goal)
  }
  function back(){
    if(pending)return
    if(ghost || confirmation) choose(choice)
    else exit()
  }
  function choose(k:ModuleKind) {
    if(pending)return
    choice=k
    note=''
    ghost=confirmation=undefined
    render()
  }
  function occupant(col:number,row:number){
    return base().buildings.find(b=>{
      const size=modules[b.kind].size
      return col>=b.col && col<b.col+size && row>=b.row && row<b.row+size
    })
  }
  function selectCell(col:number,row:number){
    if(pending||confirmation)return
    if(!ghost){
      const unit=occupant(col,row)
      if(unit)return choose(unit.kind)
      if(installed(choice)||choice==='tower'&&!base().blueprint)return
      ghost={kind:choice,col,row,turn:row<2?0:2}
    }
    ghost.col=Math.min(5,Math.max(0,col))
    ghost.row=Math.min(4,Math.max(0,row))
    render()
  }
  function begin(){
    const existing=installed(choice)
    const size=modules[choice].size
    note=''
    ghost=existing?{kind:choice,col:existing.col,row:existing.row,turn:existing.turn}:
      {kind:choice,col:0,row:2-size,turn:0}
    if(!existing) {
      for(const row of modules[choice].kw===0?[4,0,1,3]:[2-size,3]){
        for(let col=0;col<=6-size;col++){
          const p={kind:choice,col,row,turn:row<2?0:2}
          if(!baseError(base(),{type:'build',...p})){
            ghost=p
            return render()
          }
        }
      }
    }
    render()
  }
  function rotate(){
    if(ghost) { ghost.turn=(ghost.turn+1)%4; render() }
  }
  function handleKey(e:KeyboardEvent){
    if(!ghost||pending||e.altKey||e.ctrlKey||e.metaKey)return
    if(e.key.startsWith('Arrow')){
      e.preventDefault()
      selectCell(ghost.col+Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'),
        ghost.row+Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp'))
    }else if(e.code==='KeyR'&&!e.repeat){
      e.preventDefault()
      rotate()
    }else if(e.key==='Enter' && (e.target as Element).closest('#grid')){
      e.preventDefault()
      if(!e.repeat)get<HTMLButtonElement>('place').click()
    }
  }

  function run(action:BaseAction, message:string) {
    const complete=base().b01
    void commit(action,()=>{
      ghost=confirmation=undefined
      note=(!complete&&base().b01)?'B01 완료 · 정착금 500크레딧을 받았습니다. 밖에서 B로 서린의 분양 편지를 읽어 보세요.':message
      if(action.type==='submit'){
        exit()
        show('B02 완료 · '+constructionJobs.B02,paragraph('가람의 수신기가 맑게 울립니다. “여기서도 보여요. 우리가 켠 불빛이 능선까지 닿았네요.”')
          +entry('첫 바람길','고도 기록을 일지와 지도에 보관했습니다. 탑을 옮겨도 경로는 남습니다.')
          +entry('새 도면과 기술','재배실·승무원실·사출대·표지등을 지을 수 있습니다. C로 기류를 판독하세요.')
          +entry('원정 후 보유 자재',materials(base().stock)),[button('탐사 계속하기',close,true)])
        return
      }
      if(action.type==='blueprint'&&base().supply)choice='tower'
      render()
    })
  }
  function render(){
    const b=base(), saved=installed(choice), def=modules[choice], size=def.size
    const {supply,used}=power(b)
    const locked=choice==='tower'&&!b.blueprint
    get('resources').innerHTML=['합금재','회로','섬유'].map((name,i)=>`<span>${name} <b>${b.stock[i]}</b></span>`).join('')
    get('load').innerHTML=`${icon('Lightning')} <span>사용 전력</span><b>${used} / ${supply} kW</b>
      <i style="--power:${supply?used/supply*100:0}%"></i>`
    const plans=get('plans')
    plans.replaceChildren()
    const tabs=get('categories')
    tabs.replaceChildren()
    const page=categories.findIndex(set=>set.includes(choice))
    if(b.b02)categories.forEach((set,i)=>{
      const tab=document.createElement('button')
      tab.textContent=['기본','확장','조명'][i]
      tab.setAttribute('aria-pressed',String(i===page))
      tab.onclick=()=>choose(set[0])
      tabs.append(tab)
    })
    for(const k of categories[page]){
      const btn=document.createElement('button'), unit=installed(k)
      const status=unit ? (unit.on?'가동 중':'전원 꺼짐') : k==='tower'&&!b.blueprint?'도면 잠김':'미설치'
      btn.innerHTML=icon(glyph[k])+`<span>${modules[k].label}<small>${status}</small></span>`
      btn.setAttribute('aria-pressed',String(k===choice))
      btn.onclick=()=>choose(k)
      plans.append(btn)
    }
    const placement=ghost?{...ghost,type:saved?'move' as const:'build' as const}:undefined
    const warning=placement?baseError(b,placement):''
    world.preview(ghost?{...ghost,on:saved?.on??false}:null,!warning)
    const grid=get('grid')
    grid.classList.toggle('placing',!!ghost)
    for(let i=0;i<30;i++){
      const cell=grid.children[i] as HTMLButtonElement, col=i%6, row=Math.floor(i/6)
      const unit=occupant(col,row)
      const over=ghost && col>=ghost.col && col<ghost.col+size && row>=ghost.row && row<ghost.row+size
      const name=cellName(col,row)
      cell.className=over?(warning?'invalid':'valid'):row===2?'aisle':unit?.kind===choice&&!ghost?'chosen':''
      cell.textContent=ghost ? name : ''
      cell.setAttribute('aria-label',name+' · '+(unit?modules[unit.kind].label:row===2?'중앙 통로':'빈 칸'))
      cell.tabIndex=ghost && col===ghost.col && row===ghost.row ? 0 : -1
      cell.disabled=!!confirmation||(!ghost&&!unit&&!!(locked||saved))
    }
    const detail=get('detail'), actions=get('actions'), message=get('buildMessage')
    const desc=locked?'공작대를 가동해 측량탑 도면을 복원하세요.':purpose[choice]
    const rate=choice==='solar'&&b.upgraded?10:def.kw
    const upgrade=choice==='solar'&&b.decoded&&!b.upgraded&&saved
    const price=upgrade?upgradeCost:def.cost
    const cost=saved&&!upgrade?'':`<div class="cost">${price.map((v,i)=>`<span class="${b.stock[i]<v?'short':''}">${['합금재','회로','섬유'][i]} ${v}</span>`).join('')}</div>`
    detail.innerHTML=`<h3>${def.label} <small>${size} × ${size}　${rate>0?'+':''}${rate} kW</small></h3>
      <p>${desc}</p>${cost}`
    if(b.b01&&(!saved||upgrade)&&price.some((n,i)=>n>b.stock[i]))
      detail.insertAdjacentHTML('beforeend','<small>'+regions.map(r=>supplyInfo(b,r)).join('<br>')+'</small>')
    actions.replaceChildren()
    const add=(label:string,fn:()=>void,primary=false,disabled=false)=>{
      const btn=document.createElement('button')
      btn.textContent=label
      btn.disabled=disabled
      btn.classList.toggle('action',primary)
      btn.onclick=fn
      actions.append(btn)
      return btn
    }
    const next=currentStep()
    let info=note
    if(placement){
      const remaining=b.stock.map((n,i)=>n-(saved?0:def.cost[i]))
      const afterSupply=supply+(!saved&&choice==='solar'?def.kw:0)
      const at=cellName(placement.col,placement.row)+' · 접속면 '+direction[placement.turn]
      info=at+'　'+(warning||('배치 후 '+materials(remaining)+' · 여유 '+(afterSupply-used)+'kW'))
      add(saved?'이전 확정':'설치 확정',()=>run(placement,saved?'이전 완료':def.label+' 설치 완료'+(choice==='solar'?' · 전력 공급 시작':' · 전원을 켜세요.')),true,!!warning).id='place'
      add('회전 R',rotate)
      add('취소',back)
    }else if(confirmation==='reroute'){
      const action:BaseAction={type:'toggle',kind:choice,off:stopping}
      const newUsage=used-def.kw+stopping.reduce((sum,k)=>sum+modules[k].kw,0)
      const error=baseError(b,action)
      info='사용 '+used+' → '+newUsage+' / '+supply+' kW · '+(error||'선택한 설비를 정지하고 '+def.label+' 가동')
      for(const u of b.buildings){
        if(!u.on||modules[u.kind].kw>=0)continue
        const selected=stopping.includes(u.kind)
        const btn=add((selected?'정지':'유지')+' · '+modules[u.kind].label+' '+(-modules[u.kind].kw)+'kW',()=>{
          if(selected)stopping.splice(stopping.indexOf(u.kind),1)
          else stopping.push(u.kind)
          render()
        })
        btn.setAttribute('aria-pressed',String(selected))
      }
      add('전력 전환 확정',()=>run(action,'전력 전환 완료'),true,!!error)
      add('취소',back)
    }else if(confirmation){
      const remove=confirmation==='remove'
      const off=choice==='solar'?b.buildings.filter(v=>modules[v.kind].kw<0&&v.on).map(v=>modules[v.kind].label):[]
      info=(remove?'반환 '+materials(refund(b,choice)):'발전을 중단합니다.')+(off.length?' · 함께 정지할 설비 '+off.join(', '):'')
      const action:BaseAction={type:confirmation,kind:choice}
      add(remove?'철거 확정':'전원 차단 확정',()=>run(action,remove?'철거 완료 · 자재를 모두 반환했습니다.':'전원을 차단했습니다.'),true)
      add('취소',back)
    }else if(saved){
      if(choice==='cabin'||choice==='garden'){
        const id=choice
        add('실내 입장',()=>{
          closeEditor()
          void world.enterHabitat({id:'H-'+id,label:def.label,theme:id==='cabin'?'living':'science'})
        },false,!saved.on)
      }
      const toggle:BaseAction={type:'toggle',kind:choice}
      const error=baseError(b,toggle)
      if(choice==='bench'&&saved.on&&b.frontier.resolved!=='none'&&!b.frontier.upgraded)
        add('정비 도구 강화',()=>run({type:'calibrate'},'부품 장착 완료 · Q 회수 반경 15m, 모의 정비 사거리 11m'),true)
      if(choice==='bench'&&saved.on&&!b.blueprint)
        add('측량탑 도면 복원',()=>run({type:'blueprint'},b.supply?'도면 복원 완료':'도면 복원 완료 · 탐사로 돌아가 서쪽 보급품을 회수하세요.'),true)
      if(choice==='tower'&&saved.on&&b.b01&&!b.pinned)
        add('능선 신호 고정',()=>run({type:'pin'},'신호 고정 완료 · 지도에 표시된 청록색 고리 안에서 점프한 뒤 활공하세요.'),true)
      if(choice==='bench'&&saved.on&&b.record&&b.pinned&&!b.b02)
        add('고도 기록 제출',()=>run({type:'submit'},''),true)
      if (b.b02) {
        const offerAction=(label:string,action:BaseAction,text:string)=>{
          const reason=baseError(b,action)
          const btn=add(label,()=>run(action,text),true,!!reason)
          if(reason){btn.title=reason;info ||=reason}
        }
        if(choice==='solar'&&b.decoded&&!b.upgraded)
          offerAction('집광기 증설 +4 kW',{type:'upgrade'},'B03 완료 · 단비 “여유 전력 4kW, 계기판에서도 확인했어요.”')
        if(choice==='bench'&&saved.on){
          if(!b.decoded)offerAction('증설 도면 해독',{type:'decode'},'도면 복원 완료 · 집광기에서 증설하세요.')
          if(b.combo)for(const m of party)if(!b.crew[m].tuned)
            offerAction(names[m]+' 도구 조정',{type:'tune',member:m},names[m]+'의 기술 지속 시간이 2초 늘었습니다.')
        }
        if(choice==='garden'&&saved.on)offerAction('휴대식 수확',{type:'harvest'},'휴대식 수령 · 지상에서 G를 눌러 사용하세요.')
        if(choice==='launch'&&saved.on)add('12m 사출',()=>{exit();world.launch()},true)
        if(choice==='cabin'&&saved.on){
          for(const m of party){
            if(!b.crew[m].invited)offerAction(names[m]+(m==='danbi'?' · 꺼지지 않는 회로':' · 풍향 표지 셋'),{type:'invite',member:m},
              m==='danbi'?'단비 “비상등은 그대로 두고 두 시험 회로만 분리해 주세요.”':'다온 “표지 셋을 고쳐야 낮은 길로 돌아올 수 있어요.”')
            else if(b.crew[m].joined)add(names[m]+' 교대 대화',()=>{
              note=(m==='danbi'?'단비 “비상등은 밤새 켜져 있었어요.':'다온 “오늘도 세 표지 모두 서풍을 가리켜요.')
                +(state.flags.includes('private')?' 사적인 무전은 기지 안에만 남겨 뒀어요.”':state.flags.includes('full')?' 지상 관제에서 교대 기록을 받았대요.”':' 다음 교대도 함께해요.”')
              render()
            })
          }
        }
      }
      if(error&&supply&&def.kw<0)add('전력 전환',()=>{stopping.length=0;confirmation='reroute';render()},true)
      else add(saved.on?'전원 끄기':'전원 켜기',()=>{
        if(choice==='solar'&&saved.on&&used){confirmation='toggle';render()}
        else run(toggle,saved.on?'전원을 껐습니다.':'전원을 켰습니다.')
      },!saved.on,!!error)
      add('이전',begin)
      add('철거',()=>{confirmation='remove';render()})
      info ||= error || (cellName(saved.col,saved.row)+' · '+direction[saved.turn]+' · '+(saved.on?'가동 중':'전원 꺼짐'))
    }else if(locked){
      add('공작대 보기',()=>choose('bench'),true)
    }else {
      add('배치 시작',begin,true)
      info ||= '위치를 선택한 뒤 중앙 통로 쪽으로 접속면을 돌리세요.'
    }
    if(!ghost&&!confirmation&&(next[0]!=='B-terminal'||b.b02))add('탐사로 돌아가기',exit,!b.b02)
    message.textContent=info
    message.classList.toggle('caution',!!(warning||confirmation))
    get('jobStep').textContent=b.b02?'원정대　'+next[1]:jobName(b)+'　'+next[1]
    const focus=ghost ? grid.children[ghost.row*6+ghost.col] as HTMLElement : actions.querySelector('button:enabled') as HTMLElement
    focus?.focus({preventScroll:true})
    world.frameGrid()
  }
  return {objective,interact,openEditor,journalEntry,jobButtons,mapEntry,offer,campaignStep,untrack,reward,
    home,
    get racing(){return world.racing},
    followGoal:world.followGoal,
    resetRelay(){close();world.resetRelay();world.followGoal()},
    overview(){close();world.overview()},
    mapButtons:frontier.mapButtons,dispatch:frontier.board,
    get editing(){return editor.open},
    get saving(){return pending},
    interrupt(){interrupted=true;if(editor.open)closeEditor()},
  }
}
