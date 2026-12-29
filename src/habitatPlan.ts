export type Theme = 'living' | 'science' | 'engineering'
export type Habitat = {id:string, label:string, theme:Theme}

export const support = {
  living: '달리기 소모 절반',
  science: '광역 탐색',
  engineering: '활공 소모 절반',
}

type Site = {id:string, kind:string, model:string, label:string, zone:string, x:number, z:number, radius:number}

export function entrances(sites:Site[], facing:(p:Site)=>number) {
  const doors:(Site & Habitat & {nx:number,nz:number})[]=[]
  for(const p of sites){
    let theme:Theme
    switch(p.model){
      case 'terrace': case 'residence': theme='living'; break
      case 'garden': case 'habitat': case 'lab': case 'tower': theme='science'; break
      case 'hangar': case 'foundry': case 'spire': theme='engineering'; break
      default: continue
    }
    // The dome and lift have four airlocks. The foundry also has a rear personnel door.
    const count=p.model==='habitat'||p.model==='spire'?4:p.model==='foundry'?2:1
    const yaw=facing(p)
    for(let i=0;i<count;i++){
      const angle=yaw+i*2*Math.PI/count
      const nx=Math.sin(angle),nz=Math.cos(angle)
      // Place the interaction area on the walkable side of the collision ring.
      const distance=p.radius+.55
      doors.push({...p,kind:'entrance',theme,nx,nz,
        x:p.x+nx*distance,z:p.z+nz*distance,radius:2.65})
    }
  }
  return doors
}

// Furniture bounds include player clearance. Use the same outline for camera occlusion.
export function clearFloor(x:number,z:number){
  const u=Math.abs(x)
  if(u>4.3||Math.abs(z)>4.3||u+Math.abs(z)>8)return false
  if(z< -2.83&&(u<1.58||u>2.87))return false
  if(x< -3&&z> -2.64&&z<1.64)return false
  if(x>3&&z> -.92&&z<2.22)return false
  return true
}

export type Station='console'|'equipment'|'lights'|'exit'
export function stationAt(x:number,z:number):Station|undefined{
  if(Math.abs(x)<1.95&&z< -1.72)return 'console'
  if(x< -1.88&&Math.abs(z+.5)<2.1)return 'equipment'
  if(x>1.88&&Math.abs(z-.65)<1.78)return 'lights'
  if(Math.abs(x)<1.8&&z>2.75)return 'exit'
}
