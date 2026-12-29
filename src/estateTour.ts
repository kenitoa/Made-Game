import type * as T from 'three'
import type { Piece } from './estate'

const radius=.22, limit=11.5, eye=1.58
const cosine=[1,0,-1,0], sine=[0,1,0,-1]

export function estateTour(camera:T.PerspectiveCamera,pieces:readonly Piece[]){
  // The layout is fixed until the next visit. Pack each blocker into four
  // bounds (min X, max X, min Z, max Z), keeping the opening between jambs.
  const floors=new Uint8Array(100)
  let count=0
  for(const p of pieces){
    if(p.kind==='floor')floors[p.z*10+p.x]=1
    else if(p.kind!=='roof')count+=p.kind==='door'?2:1
  }
  const bounds=new Float32Array(count*4)
  let cursor=0
  function box(p:Piece,u:number,v:number,width:number,depth:number){
    const c=cosine[p.turn],s=sine[p.turn]
    const cx=2*p.x-9+c*u-s*v,cz=2*p.z-9+s*u+c*v
    const halfX=(c?width:depth)/2,halfZ=(c?depth:width)/2
    bounds[cursor++]=cx-halfX
    bounds[cursor++]=cx+halfX
    bounds[cursor++]=cz-halfZ
    bounds[cursor++]=cz+halfZ
  }
  for(const p of pieces){
    switch(p.kind){
      case 'window':
      case 'wall': box(p,0,-1,2,.16);break
      case 'door':
        box(p,-.825,-1,.35,.16)
        box(p,.825,-1,.35,.16)
        break
      case 'bed': box(p,0,0,1.35,1.78);break
      case 'desk': box(p,0,-.42,1.6,.82);break
      case 'planter': box(p,0,0,1.55,.72);break
      case 'lamp': box(p,0,0,.48,.48);break
      case 'sofa': box(p,0,-.25,1.76,.9);break
    }
  }

  // Sweep one axis at a time to slide along walls. Round the corners of
  // the clearance area so a diagonal approach to a door doesn't snag.
  function sweep(from:number,delta:number,cross:number,axis:0|2){
    if(Math.abs(delta)<1e-10)return from
    let to=Math.max(-limit,Math.min(limit,from+delta))
    const positive=delta>0,other=2-axis
    for(let i=0;i<bounds.length;i+=4){
      const edge=bounds[i+axis+(positive?0:1)]
      if(positive?edge<from||edge>=to+radius:edge>from||edge<=to-radius)continue
      const gap=Math.max(0,bounds[i+other]-cross,cross-bounds[i+other+1])
      if(gap>=radius)continue
      const reach=gap?Math.sqrt(radius*radius-gap*gap):radius
      to=positive?Math.min(to,edge-reach):Math.max(to,edge+reach)
    }
    return positive?Math.max(from,to):Math.min(from,to)
  }

  let entrance:Piece|undefined
  for(const p of pieces)if(p.kind==='door'&&p.turn===2&&(!entrance||p.z>entrance.z))entrance=p
  let x=entrance?2*entrance.x-9:0,z=11.3,yaw=0,pitch=-.12
  camera.position.set(x,eye,z)
  function look(dx:number,dy:number){
    yaw+=dx*.0046
    pitch=Math.max(-1.35,Math.min(1.35,pitch-dy*.0046))
    camera.rotation.set(pitch,-yaw,0,'YXZ')
  }
  look(0,0)

  function step(dt:number,strafe:number,forward:number,fast:boolean){
    if(!(dt>0))return
    if(strafe||forward){
      const c=Math.cos(yaw),s=Math.sin(yaw)
      const travel=Math.min(33,dt*(fast?5.6:3.35))/Math.max(1,Math.hypot(strafe,forward))
      // Keep diagonal paths straight at low frame rates and sprint speeds.
      const steps=Math.ceil(travel/.1)
      const dx=(strafe*c+forward*s)*travel/steps,dz=(strafe*s-forward*c)*travel/steps
      for(let i=0;i<steps;i++){
        x=sweep(x,dx,z,0)
        z=sweep(z,dz,x,2)
      }
    }
    const col=Math.floor((x+10)/2),row=Math.floor((z+10)/2)
    const raised=col>=0&&col<10&&row>=0&&row<10&&floors[row*10+col]
    const height=eye+(raised ? .12 : 0)
    camera.position.set(x,height+(camera.position.y-height)*Math.exp(-18*dt),z)
  }
  return {step,look,get x(){return x},get z(){return z}}
}
