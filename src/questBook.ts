import './quests.css'
import { guidebook } from './guidebook'
import { bestTime, chapterNames, chapters, claimed, contractCount, contractGoal, contracts, commissioning, courses, focus, memories, tracked, type Goal } from './campaign'
import { spread, sketch, type RecordPage, type Shortcut } from './journal'
import { grants, grantReserve, type Materials } from './base'
import type { construction } from './construction'
import type { Progress, Zone } from './save'
import { get, button, show, close, notify, paragraph, entry } from './ui'
import { sound } from './sound'
import { icon } from './icons'

const materials=([metal,circuit,fibre]:Materials)=>'합금재 '+metal+' · 회로 '+circuit+' · 섬유 '+fibre
const places=['중앙 거주 링','서쪽 진입대','태양광 능선','정비 격납구','분화구 관측구','승무원실','중앙 데크']
const courseZones=Object.keys(courses) as Zone[]
const courseNotes=[
  '제1장 「'+chapterNames.arrival+'」',
  contracts[1].name+'의 의뢰 「'+contracts[1].title+'」',
  contracts[2].name+'의 의뢰 「'+contracts[2].title+'」',
  '제5장 「'+chapterNames.shutdown+'」',
]
const rewards=['유도선 복구','중앙 작업장','광학 필터','구동 코일','송신부','첫 입주','궤도 등대']
const perks=['달리기 소모 13 → 10 / 초','조사 반경 10m · Q 충전 0.8초']

export function questBook(state:Progress,base:ReturnType<typeof construction>,refresh:()=>void,archive:()=>RecordPage[]){
  const has=(id:string)=>state.flags.includes(id)
  const story=()=>chapters(state,base.campaignStep())
  function target():Goal {
    return base.objective()??tracked(state)??story().find(c=>c.goal)?.goal??['','기지 완공 · 자유 탐사']
  }
  function caption(){
    if(base.objective())return '기지 의뢰'
    const pin=tracked(state)
    if(pin)return pin[0].startsWith('dash-')&&has(pin[0])?'릴레이 재도전':'현장 의뢰 · '+contracts.find((_,i)=>has('track:'+i))?.title
    const list=story()
    const index=list.findIndex(c=>c.goal)
    return index===-1?'기지 완공':'메인 '+(index+1)+' / '+list.length+' · '+list[index].name
  }
  function track(pin?:string){
    base.untrack()
    focus(state,pin)
    close()
    refresh()
    notify(caption()+' · '+target()[1])
  }

  function journal(){
    const pin=tracked(state)
    open(!pin?0:state.flags.some(f=>f.startsWith('track:dash-'))?2:1)
  }

  function open(tab:number,page?:number){
    const links:Shortcut[]=[
      {...button('서린의 탐사 수첩',()=>guidebook(0,base.home)),key:'H'},
      {...button(state.plot?'내 부지에서 건축':state.base!.b01?'서린의 분양 편지':'개인 부지 분양',base.home),key:'B'},
    ]
    const actions:ReturnType<typeof button>[]=[]
    function heading(label:string,title:string){
      return '<div class="byline">'+label+'</div><h3>'+title+'</h3>'
    }
    function objective(goal:Goal){
      return '<div class="nextGoal">'+icon('Compass')+goal[1]+'</div>'
    }
    if(tab===0){
      const list=story()
      const current=list.findIndex(c=>c.goal)
      const i=page??(current<0?list.length-1:current)
      const c=list[i]
      const pages=list.map((chapter,j)=>({
        title:chapter.name,done:!chapter.goal,current:current===j,later:!!chapter.goal&&current!==j,
      }))
      const closed=pages[i].later
      let body=sketch(i)+heading('제'+(i+1)+'장　'+places[i],c.name)
      if(closed){
        body+=paragraph('아직 쓰지 않은 쪽이다. 책갈피는 「'+list[current].name+'」에 꽂아 두었다.')
        actions.push(button('읽던 곳으로',()=>open(0),true))
      }else if(c.goal){
        body+=paragraph(c.brief)
        const id=c.goal[0]
        if(id.startsWith('dash-'))body+='<p class="marginNote">발신기 옆에서 Q를 누른 뒤 Shift로 금빛 문을 통과한다.</p>'
        else if(id.startsWith('q-'))body+='<p class="marginNote">신호 가까이에서 Q를 눌러 읽는다.</p>'
        body+=objective(c.goal)
        if(base.racing&&target()[0]===id)actions.push(button('달리기 계속하기',close,true))
        else actions.push(button('길 안내',()=>{track();base.followGoal()},true))
        if(base.objective()||tracked(state))actions.unshift(button('메인 퀘스트 추적',()=>track()))
      }else{
        body+=paragraph(memories[i])+'<div class="imprint">'+icon('Check')+'완료　'+rewards[i]+'</div>'
        if(current===-1&&i===list.length-1){
          actions.push(button('완공한 기지 둘러보기',base.overview,true))
          if(base.objective()||tracked(state))actions.unshift(button('추적 해제',()=>track()))
        }else actions.push(button('다음 장',()=>open(0,i+1),true))
      }
      if(state.flags.includes('H02'))links.push(button('기지와 원정',()=>open(3,1)))
      spread(tab,i,pages,'기지 근무 일지',body,actions,links,open)
    }else if(tab===1){
      const count=contractCount(state)
      const trackedIndex=contracts.findIndex((_,j)=>has('track:'+j))
      const i=page??(trackedIndex>=0?trackedIndex:Math.max(0,contracts.findIndex((_,j)=>!claimed(state,j))))
      const pages=contracts.map((c,j)=>({title:c.title,note:c.name,done:claimed(state,j),current:j===trackedIndex}))
      const c=contracts[i], goal=contractGoal(state,i)
      const portrait=c.portrait==='bot'?'<span class="radio"></span>':'<img src="/art/'+c.portrait+'.webp" alt="">'
      let body='<div class="letter"><div class="photo">'+portrait+'</div>'+
        heading(c.name+(goal?'의 부탁':'의 답장'),c.title)+paragraph(goal?c.brief:c.reply)+'</div>'
      body+='<ol class="errands">'+c.steps.map(([id,label])=>
        '<li class="'+(has(id)?'checked':'')+'">'+(has(id)?icon('Check'):'<i></i>')+label+'</li>').join('')+'</ol>'
      body+=entry(goal?'사례':'받은 자재',materials(grants[i])+' · 100크레딧')
      if(!state.base!.accepted){
        body+='<p class="marginNote">에어록 훈련을 마치고 가람과 건설 계약을 맺으면 부탁을 맡을 수 있다.</p>'
        actions.push(...base.jobButtons(),button('메인으로',()=>open(0)))
      }else if(goal){
        body+=objective(goal)
        actions.push(button(i===trackedIndex?'안내 계속하기':'의뢰 추적',()=>track(String(i)),true))
      }
      const reserve=grantReserve(state.base!)
      body+='<details><summary>우주복 개선과 예비 자재</summary>'
        +perks.map((p,j)=>entry((j+1)*3+'건'+(count>=(j+1)*3?' 달성':''),p)).join('')
        +entry('예비분',reserve.some(Boolean)?materials(reserve):'자재가 60개를 넘으면 여기에 보관된다.')+'</details>'
      spread(tab,i,pages,'승무원의 편지　'+count+' / '+contracts.length,body,actions,links,open)
    }else if(tab===2){
      const course=target()[0]
      const i=page??Math.max(0,courseZones.findIndex(z=>course==='dash-'+z))
      const pages=courseZones.map(z=>{
        const id='dash-'+z, time=bestTime(state,id)
        return {title:courses[z],note:time?(time/100).toFixed(2)+'초':'',current:id===course,done:id!==course&&has(id)}
      })
      const id='dash-'+courseZones[i]
      const time=bestTime(state,id)
      let body=sketch([0,2,3,4][i])+heading(courseNotes[i],pages[i].title)
      body+=paragraph('출발점에서 Q를 누르고, 금빛 문을 향해 Shift로 달린다. 방향을 잃으면 Q를 한 번 더. 첫걸음부터 시간을 잰다.')
        +entry('개인 최고',time?(time/100).toFixed(2)+'초':has(id)?'완주':'아직 기록이 없다.')
        +'<p class="courseHint">제한 시간은 없다. 문을 지날 때마다 추진력이 12씩 찬다. 코스를 벗어나거나 빠른 이동을 쓰면 기록이 취소된다.</p>'
      if(base.racing)actions.push(button('현재 기록 취소 · 출발점으로',base.resetRelay,true))
      if(has(id)&&(!base.racing||course!==id))actions.push(button('재도전',()=>track(id),!base.racing))
      if(tracked(state)?.[0].startsWith('dash-'))actions.push(button('메인으로 돌아가기',()=>track()))
      spread(tab,i,pages,'달리기 기록',body,actions,links,open)
    }else{
      const pages=archive(), i=page??0
      const record=pages[i]
      const body=(i===1?'':sketch(7))+heading('기록 보관소',record.title)+record.html
      spread(tab,i,pages,'탐사 기록',body,record.actions,links,open)
    }
  }
  function offers(portrait:string){
    if(!state.base!.accepted)return []
    const options=contracts.flatMap((c,i)=>c.portrait===portrait&&!claimed(state,i)?[button('의뢰 · '+c.title,()=>open(1,i))]:[])
    if(portrait==='serin'&&!state.plot)options.push(button('개인 부지 이야기',base.home))
    return options
  }
  function report(id:string){
    const index=contracts.findIndex((c,i)=>c.contact===id&&has('track:'+i))
    if(index<0||base.objective()||contractGoal(state,index)?.[0]!==id)return false
    const job=contracts[index]
    show(job.name+'<small>'+job.title+'</small>',paragraph(job.reply)+entry('건설 자재',materials(grants[index])),[
      button('결과 전달 · 보상 받기',()=>base.reward(index,()=>{
        focus(state)
        refresh()
        const count=contractCount(state)
        show('의뢰 완료',entry(job.name,job.title)+entry('수령',materials(grants[index]))+entry('보유',materials(state.base!.stock))
          +(count===3||count===6?entry('우주복 개선',perks[count/3-1]):''),
          [button('탐사 계속하기',close,true),button('남은 의뢰 보기',()=>open(1))])
      }),true),button('나중에 전달',close),
    ],job.portrait)
    return true
  }
  function commission(){
    if(target()!==commissioning)return false
    const parts=['송신부','광학 필터','구동 코일']
    const steps=[2,1,0]
    function assemble(index:number){
      const complete=index===steps.length
      const options=parts.flatMap((part,i)=>steps.indexOf(i)<index?[]:[button(part+' 결합',()=>{
        if(i!==steps[index]){
          get('slotHint').textContent='먼저 '+['회전축을 움직일 부품','빛을 거를 부품','신호를 보낼 부품'][index]+'을 결합하세요.'
          return
        }
        sound('relay')
        assemble(index+1)
      })])
      if(complete)options.push(button('등대 건설 · 교대선 유도',()=>{
        if(target()!==commissioning)return
        state.flags.push('commissioned')
        refresh()
        sound('travel')
        show('기지 완공 · '+chapterNames.beacon,paragraph('“여기는 교대선. 창밖으로 등대가 보여요. 이제 집에 왔네요.”')+
          entry('중앙 데크','궤도 등대 작동 중 · 첫 교대조 ' + (state.base!.crew.danbi.joined?'단비':'다온'))+
          entry('지구 수신',has('private')?'장비 기록으로 사고 원인을 확인했습니다. 개인 음성은 기지에 남았습니다.':'교대조는 전송된 음성을 들으며 착륙합니다.'),
          [button('완공한 기지 둘러보기',base.overview,true),button('현장 의뢰 보기',()=>open(1))])
      },true))
      show('궤도 등대 조립',paragraph('회전축을 돌리고 빛을 거른 다음 교대선으로 신호를 쏘세요.')+
        entry('연결 '+index+' / 3',steps.slice(0,index).map(i=>parts[i]).join(' → ')||'빈 회전축')+
        '<p id="slotHint" role="status"></p>',[...options,button('기지 설비 관리',()=>base.openEditor())])
    }
    assemble(0)
    return true
  }
  return {journal,records:()=>open(3),target,caption,offers,report,commission}
}
