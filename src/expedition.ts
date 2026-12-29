import { applyBase, baseError, skillDuration, tickBase, type BaseAction, type Member } from './base'
import sites from './baseSites.json'
import { get, notify } from './ui'
import { sound } from './sound'
import type { Progress } from './save'

const fan=sites.find(p=>p.id==='B-fan')!
const members:Member[]=['astra','danbi','daon']
const names={astra:'아스트라',danbi:'단비',daon:'다온'}
const skills={astra:'기류 판독',danbi:'유도 펄스',daon:'송풍 전개'}
type Field = {
  locked:(action:BaseAction)=>boolean
  airborne:()=>boolean
  charge:()=>number
  recover:()=>void
  refresh:()=>void
  member:(member:Member)=>void
  indoorSkill:(member:Member,duration:number)=>boolean
}

export function expedition(state:Progress,field:Field) {
  const bar=get('party'), label=get('pilot'), ability=get('ability'), meal=get('meal')
  const readout=get('duration')
  const keys=members.map(id=>get(id))
  const nearFan=()=> (state.x-200-fan.x)**2+(state.y-200-fan.z)**2<=25
  let reading=0, power=0, wind=0, lift=0
  let current:Member|undefined
  let lastCooldown=-1, lastDuration=-1
  function update(){
    const b=state.base
    if(!b?.b02)return
    if(bar.hidden)bar.hidden=false
    if(meal.hidden===b.meal)meal.hidden=!b.meal
    if(current!==b.member){
      current=b.member
      field.member(current)
      label.textContent=names[current]
      get('technique').textContent=skills[current]
      lastCooldown=-1
    }
    for(let i=0;i<members.length;i++){
      const m=members[i], key=keys[i]
      const visible=m==='astra'||b.crew[m].joined
      if(key.hidden===visible)key.hidden=!visible
      if(visible&&(key.ariaPressed==='true')!==(m===current))key.ariaPressed=String(m===current)
    }
    const cooldown=Math.ceil(b.cooldowns[current])
    if(lastCooldown!==cooldown){
      get('cooldown').textContent=cooldown?cooldown+'초':''
      ability.ariaDisabled=String(!!cooldown)
      lastCooldown=cooldown
    }
    const duration=Math.ceil(lift||power||wind||reading)
    if(lastDuration!==duration){
      lastDuration=duration
      readout.textContent=duration?(lift?'상승류':power?'단자 전력':wind?'순풍':'기류')+' '+duration+'초':''
    }
  }
  function act(action:BaseAction){
    const b=state.base
    if(!b?.b02||field.locked(action))return
    if(action.type==='eat'&&field.airborne())return notify('지상에서 휴대식을 사용할 수 있습니다.')
    const error=baseError(b,action)
    if(error)return notify(error)
    // Field actions change only personal state. Keep the world's deck reference
    // and route intact across swaps, even while the player is in mid-air.
    Object.assign(b,applyBase(b,action))
    if(action.type==='eat'){
      field.recover()
      notify('휴대식 사용 · 추진력 회복')
    }else if(action.type==='skill'){
      const duration=skillDuration(b,b.member)
      if(field.indoorSkill(b.member,duration)){
        lastDuration=-1
      }else if(b.member==='astra'){
        reading=duration
        notify('기류 판독 · 기류와 착지 지점이 8초간 표시됩니다.')
      }else if(b.member==='danbi'){
        power=duration
        notify(nearFan()?'팬에 전력 공급 · 다온으로 교대해 송풍하세요.':'유도 펄스 · 능선 송풍기 반경 5m에서 연결됩니다.')
      }else{
        wind=duration
        if(nearFan()&&power>0){
          lift=8
          if(!b.combo)Object.assign(b,applyBase(b,{type:'combo'}))
          notify('상승류 연결 · 지금 점프한 뒤 서쪽으로 활공하세요!')
        }else notify('순풍 · 이동과 활공 속도가 증가합니다.')
      }
    }
    lastDuration=-1
    sound(action.type==='skill'?'travel':'record')
    update()
    field.refresh()
  }
  for(let i=0;i<members.length;i++)keys[i].onclick=()=>act({type:'switch',member:members[i]})
  ability.onclick=()=>act({type:'skill'})
  meal.onclick=()=>act({type:'eat',charge:field.charge()})
  function keydown(e:KeyboardEvent){
    if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||bar.hidden)return
    if(e.code==='KeyC')ability.click()
    else if(e.code==='KeyG')meal.click()
    else if(e.code==='Digit1'||e.code==='Digit2'||e.code==='Digit3')keys[Number(e.code[5])-1].click()
  }
  window.addEventListener('keydown',keydown)
  return {
    update,
    step(dt:number){
      if(!state.base?.b01)return
      if(tickBase(state.base,dt)){
        field.refresh()
        notify('재보급 또는 수확 준비 완료 · 지도와 기지 단말을 확인하세요.')
      }
      reading=Math.max(0,reading-dt)
      power=Math.max(0,power-dt)
      wind=Math.max(0,wind-dt)
      lift=Math.max(0,lift-dt)
    },
    get reading(){return reading>0},
    get powered(){return power>0&&nearFan()},
    get updraft(){return lift>0},
    get boosted(){return lift>0&&nearFan()},
    get pace(){return wind>0?1.4:1},
    release(){
      window.removeEventListener('keydown',keydown)
      bar.hidden=true
      label.textContent=names.astra
      for(const key of keys)key.onclick=null
      ability.onclick=meal.onclick=null
    }
  }
}
