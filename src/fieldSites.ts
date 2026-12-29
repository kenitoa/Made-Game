// World coordinates [x, z] in metres. Scan the first point, then sprint
// through the remaining gates in order. H is a straight downhill tutorial.
export const routes = {
  H: [[0,83], [3,76], [6,69], [9,62], [12,55]],
  S: [[-76,6], [-76,-3], [-71,-12], [-62,-19], [-53,-29], [-44,-36]],
  R: [[76,13], [85,13], [95,16], [105,15], [114,10], [119,4]],
  O: [[0,-79], [2,-88], [7,-94], [14,-103], [14,-112], [6,-116]],
} as const

export const samples = {
  H: [[28,62], [-36,63], [-13,24]],   // 보급 상자 동쪽, 서쪽 호숫가, 통합 기록실 옆 관측 돔 북쪽
  S: [[-94,-11], [-105,21], [-57,1]], // 서쪽 전지판 사이, 능선 전망대 북동쪽, 로버 흔적 옆 전지판
  R: [[71,-7], [96,-9], [113,2]],     // 로버 격납고 서쪽, 선체 정비동 남쪽, 격납고 관제창 앞
  O: [[-24,-94], [5,-96], [32,-82]],  // 광학 자료실 옆 안테나, 중계 안테나 단말 서쪽, 화물 승강기 북쪽
} as const

export type Course = readonly (readonly [number, number])[]

const courses = Object.values(routes)
const surveyPoints = Object.values(samples).flat()

// Keep the entire sprint line clear, including the gaps between gates.
export function blocksFieldWork(x:number,z:number,radius:number) {
  const limit=radius*radius
  for(const [a,b] of surveyPoints)if((x-a)**2+(z-b)**2<limit)return true
  for(const path of courses)for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1], dx=path[i][0]-a, dz=path[i][1]-b
    const t=Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)))
    if((x-a-t*dx)**2+(z-b-t*dz)**2<limit)return true
  }
  return false
}

// Only an actual ground sprint counts. Time starts on movement and has
// no cut-off. Each run is local to a continuous visit to the course.
export function relay(path:Course) {
  let gate=1, seconds=0, stride=0, warned=false
  return {
    get index(){return gate},
    get seconds(){return seconds},
    step(x:number,z:number,distance:number,sprinting:boolean,dt:number){
      if(seconds||distance>.001)seconds+=dt
      const [gx,gz]=path[gate]
      const d2=(x-gx)**2+(z-gz)**2
      if(d2>32**2)return 'lost'
      stride=sprinting?stride+distance:0
      if(d2>2.6**2){warned=false;return}
      if(stride<1.2||distance<.015){
        if(!warned){warned=true;return 'walk'}
        return
      }
      if(gate===path.length-1)return 'finish'
      gate++
      warned=false
      stride=0
      return 'gate'
    },
  }
}
