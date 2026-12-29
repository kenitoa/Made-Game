import type { Progress, Zone } from './save'
import type { ModuleKind } from './base'

export type Goal = [id:string, text:string]
export const commissioning:Goal=['B-terminal','궤도 등대 조립하기']
type Chapter = { name:string, brief:string, goal?:Goal }
type Contract = {
  title:string, contact:string, name:string, portrait:string, brief:string, reply:string, steps:Goal[]
}

export const chapterNames = {
  arrival:'첫 출근', workshop:'내 몫의 공구', photos:'같은 시각에 찍었다고?', rover:'빈 운전석',
  shutdown:'정지 14초 전', cabin:'침대는 창가에', beacon:'교대선이 온다',
} as const

export const courses:Record<Zone,string> = {
  H:'에어록 내리막', S:'서쪽 능선길', R:'로버 시험로', O:'분화구 오르막',
}

// Only the next unmet condition needs a marker. Existing workshop and
// investigation saves contribute their original accomplishments directly.
export function chapters(state:Progress, build:Goal): Chapter[] {
  const b=state.base!
  const has=(id:string)=>state.flags.includes(id)
  const next=(...steps:Goal[])=>steps.find(([id])=>!has(id))
  const online=(kind:ModuleKind)=>b.buildings.some(v=>v.kind===kind&&v.on)
  const terminal='B-terminal'
  return [
    {name:chapterNames.arrival,brief:'서린이 그려 준 약도를 무릎에 펴고 언덕 아래를 내려다봤다. 흰 지붕도, 에어록도 보인다. 둘 사이에 서린이 노란 펜으로 그어 놓은 길만 어둡다.',
      goal:next(['H01','서린에게 임무 받기'],['dash-H','Q · '+courses.H+' 발신기'],['H02','에어록 훈련 마치기'])},
    {name:chapterNames.workshop,brief:'에어록 바깥문이 열리자마자 가람에게서 무전이 왔다. 서쪽 보급품 상자에 내 몫의 공구도 챙겨 뒀단다. 아직 계약서에 이름도 안 썼는데.',
      goal:!b.accepted?['H-garam','가람과 건설 계약하기']:!b.b01?build:undefined},
    {name:chapterNames.photos,brief:'다온이 능선 사진 두 장을 보내 왔다. 집전판 한쪽은 눈이 부실 만큼 하얀데 반대편은 그림자가 길게 졌다. 둘 다 같은 시각에 찍었다고 한다.',
      goal:b.b01&&!b.pinned?build:next(['q-S0','Q · 일사량 판독'],['q-S1','Q · 반사광 비교'],['S02','집전기 기록 복구하기'])??(!b.b02?build:undefined)},
    {name:chapterNames.rover,brief:'격납구 앞 먼지 위로 바퀴 자국이 두 줄 길게 끌려 있다. 누가 그렇게 급히 브레이크를 밟았을까. 단비가 봤을 땐 운전석이 비어 있었다는데.',
      goal:next(['q-R0','Q · 로버 제동 흔적'],['R03','화물 배전반 복구하기'])
        ??(!has('R05')&&!has('O02')?['R05','로버 백업 열기']:!b.caches.R.found?['B-rail','이송 기록 회수하기']:undefined)},
    {name:chapterNames.shutdown,brief:'집전기와 화물 서버의 기록을 나란히 놓고 시각에 밑줄을 그었다. 마지막 한 줄은 비워 뒀다. 분화구에서 소명의 무전이 끊긴 시각을 적을 자리다.',
      goal:next(['q-O0','Q · 반송파 분리'],['dash-O','Q · '+courses.O+' 발신기'],['O03','중계 안테나 정렬하기'])
        ??(!b.caches.O.found?['B-wave','수신 기록 회수하기']:next(['H03','정지 원인 대조하기'],['O06','지구에 보고서 보내기']))},
    {name:chapterNames.cabin,brief:'승무원실 도면에 침대를 그려 넣었다가 창가 쪽으로 옮겨 그렸다. 여기까지 불을 켜려면 집광기 출력을 10kW로 올려야 한다.',
      goal:!b.b03||!b.b04?build:undefined},
    {name:chapterNames.beacon,brief:'공작대에 코일과 필터, 송신부를 꺼내 놓았다. 다 모아 봐야 내 두 손에 쏙 들어간다. 이걸로 만든 등대가 저 위 교대선에서도 보일까.',
      goal:has('commissioned')?undefined:next(['q-H0','Q · 착륙 기준점 측정'])
        ??(!online('solar')?[terminal,'집광기 가동하기']:!b.upgraded?[terminal,'집광기 다시 증설하기']:!online('bench')?[terminal,'공작대 가동하기']:
          !online('tower')?[terminal,'측량탑 가동하기']:!online('cabin')?[terminal,'승무원실 가동하기']:commissioning)},
  ]
}

export const memories=[
  '마지막 문을 지나 뒤를 돌아봤다. 서린이 약도에 그어 둔 노란 선이 그대로 언덕까지 이어져 있었다.',
  '측량탑에 불이 들어오자 가람이 공작대에 묻은 내 손자국을 가리켰다. 둘 다 장갑이 새까맸다.',
  '처음 잰 빛은 여덟, 필터를 지난 빛은 여섯. 공작대에 고도 기록을 옮기고 나니 어느 쪽이 다온이 찍은 자리인지 알겠다.',
  '로버가 스스로 멈췄다. 구동 코일을 챙기기 전에 수첩에 써 둔 ‘운전자’ 세 글자를 지웠다.',
  '단비가 차단기를 내리기 11초 전에 집전기에서 이미 경보가 울렸다. 지구에서 답이 오자마자 단비부터 찾았다.',
  '승무원실 문 앞에 내 것 말고도 신발이 한 켤레 더 놓여 있다. 방에 들어서며 처음으로 “다녀왔어” 하고 말했다.',
  '“창밖으로 등대가 보여요.” 교대선에서 온 첫 무전을 받아 적었다. 그다음 말은 외웠다. “이제 집에 왔네요.”',
]

// Array order is the persistent grant bit and must not be changed.
export const contracts:Contract[]=[
  { title:'온실 불은 껐는데',contact:'H-garam',name:'가람',portrait:'garam',
    brief:'어젯밤에 온실 불을 다 껐거든요. 그런데 맨 아래 잎 두 장이 계속 빛나더라고요. 관측 돔에 가시면 재배조 밑으로 물이 어디서 들어오는지 좀 봐 주실래요?',
    reply:'아이고, 이 가느다란 뿌리가 예비 배관까지 갔네요. 이쪽 밸브는 밤에도 열어 둬야겠어요.',
    steps:[['H05','예비 배전반 복구하기'],['q-H1','Q · 급수관 추적'],['H-base35','돔 안 수경 재배조 분석']] },
  { title:'한 줄만 거꾸로예요',contact:'S01',name:'다온',portrait:'bot',
    brief:'여긴 다온. 능선 끝에 딱 한 줄만 해를 등지고 있어요. 추적기를 맞추고 금빛 문을 따라 한 번 달려 주시면 제가 여기서 패널 각도를 비교해 볼게요.',
    reply:'찾았다, 맨 끝 지지대예요. 한 칸만 올리면 되겠어요. 거기서 잠깐만 기다려 봐요. 한꺼번에 펼쳐질 때가 제일 멋있거든요.',
    steps:[['S05','패널 추적기 정렬하기'],['q-S2','Q · 패널 경사 측정'],['dash-S','Q · '+courses.S+' 출발']] },
  { title:'로버 보셨어요?',contact:'R01',name:'단비',portrait:'danbi',
    brief:'한 바퀴만 돌고 오랬더니 로버가 아직도 안 와요. 시험로에 유도선이 끊긴 데가 있나 봐요. 분기기까지 가서 돌아오는 쪽 회로를 열어 주실래요?',
    reply:'왔어요! 방금 제 창문 밑을 지나갔어요. 적재함에 실려 있던 합금재는 작업장으로 보낼게요.',
    steps:[['q-R1','Q · 끊어진 유도선'],['dash-R','Q · '+courses.R+' 출발'],['R04','화물 분기기 전환하기']] },
  { title:'두 번째 ‘잘 자’',contact:'O01',name:'소명',portrait:'somyeong',
    brief:'친구한테 “잘 자” 했더니 한 박자 늦게 “잘 자” 하는 거예요. 친구는 벌써 무전기를 껐다는데. 두 수신점에서 소리가 어느 쪽으로 들어오는지 들어 봐 줄래요?',
    reply:'분지 외벽에 부딪혀 돌아온 제 목소리였군요. 다음엔 저 벽을 향해 말을 걸어 봐야겠어요. 분지 안쪽까지 들릴지도 몰라요.',
    steps:[['q-O1','Q · 첫 번째 반향'],['q-O2','Q · 두 번째 반향'],['O04','음영분지 관찰 기록하기']] },
  { title:'창가 쪽은 안 추워?',contact:'H01',name:'서린',portrait:'serin',
    brief:'다음 교대조에 처음 오는 친구가 있대. 첫날 저녁엔 창가에 앉혀 주고 싶은데 거기 아직 추우려나? 미도네 급수기 손보러 가는 길에 온도 좀 재 줘.',
    reply:'21도면 딱 좋다. 잎사귀 사이로 우리가 걸어온 길이 다 보이네. 네 자리도 옆에 하나 맡아 둘게.',
    steps:[['SQ-H2','미도의 급수기 연결'],['q-H2','Q · 온실 온도 기록'],['H06','관측창에서 기록 남기기']] },
  { title:'또 한쪽으로 쏠려요',contact:'R01',name:'단비',portrait:'danbi',
    brief:'날개를 세 번이나 고쳤는데 능선에만 가면 또 한쪽으로 쏠려요. 격납고 정비대에 제 날개를 뒀어요. 모래가 잰 바람도 그쪽으로 부는지 궁금해요.',
    reply:'어쩐지, 그 자리만 지나면 멀쩡하더라니. 다음엔 능선에서 올라오는 바람에 날개를 맡겨 볼래요. 추진력도 좀 아끼고요.',
    steps:[['R-base41','격납고 안 정비대 사용'],['q-R2','Q · 날개 풍압 측정'],['SQ-S1','모래에게 측량 자료 전송'],['S06','능선 전망대 관찰 기록']] },
]

export const claimed=(state:Progress,index:number)=>!!(state.base!.grants & (1<<index))
export const contractCount=(state:Progress)=>contracts.reduce((sum,_,i)=>sum+Number(claimed(state,i)),0)

export function contractGoal(state:Progress,index:number):Goal|undefined {
  if(claimed(state,index))return
  const has=(id:string)=>state.flags.includes(id)
  const job=contracts[index]
  for(const step of job.steps){
    const id=step[0]
    if(has(id))continue
    if(id==='SQ-H2')return !has('H04')?['H04','온실 보급대장 확인']:!has('R02')?['R02','보급품 라벨 확인']:['H04',step[1]]
    if(id==='SQ-S1')return ['S04',step[1]]
    return step
  }
  return [job.contact,job.name+'에게 결과 전달']
}

export function focus(state:Progress,value?:string) {
  const i=state.flags.findIndex(f=>f.startsWith('track:'))
  if(i!==-1)state.flags.splice(i,1)
  if(value)state.flags.push('track:'+value)
}

export function tracked(state:Progress):Goal|undefined {
  const pin=state.flags.find(f=>f.startsWith('track:'))?.slice(6)
  if(!pin)return
  const zone=pin.slice(5) as Zone
  if(pin.startsWith('dash-')&&Object.hasOwn(courses,zone)&&state.flags.includes(pin))return [pin,'Q · '+courses[zone]+' 재도전']
  const index=Number(pin)
  if(state.base?.accepted&&Number.isInteger(index)&&contracts[index])return contractGoal(state,index)
}

export function bestTime(state:Progress,id:string){
  const record=Number(state.flags.find(f=>f.startsWith('best:'+id+':'))?.split(':')[2])
  return Number.isFinite(record)&&record>0?record:0
}

export function finishCourse(state:Progress,id:string,seconds:number){
  const prefix='best:'+id+':'
  const ticks=Math.max(1,Math.round(seconds*100))
  const best=bestTime(state,id)
  if(!state.flags.includes(id))state.flags.push(id)
  if(state.flags.includes('track:'+id))focus(state)
  if(best&&best<=ticks)return false
  const i=state.flags.findIndex(f=>f.startsWith(prefix))
  if(i!==-1)state.flags.splice(i,1)
  state.flags.push(prefix+ticks)
  return true
}
