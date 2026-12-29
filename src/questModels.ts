import * as T from 'three'
import sites from './baseSites.json'
import {
  Batch, type Finish, surface, enamel, steel, carbon, iron, brass, hazard, teal, cold, glow,
} from './baseSurface'

type Location = { x: number, z: number }
type Ground = (x: number, z: number) => number
const pi = Math.PI
const sides = [-1, 1]
const amber: Finish = [0xff9817, 0, .2, 0, .94]
const halfSpan = 2.6

function transmitter(material: T.Material) {
  const base = new Batch(), sweep = new Batch()
  base.drum([0,.05,0],.46,.36,carbon,.36,8)
  base.drum([0,.23,0],.38,.084,teal,.32,8)
  base.drum([0,.34,0],.33,.14,enamel,.24,8)
  base.drum([0,.77,0],.133,.8,iron)
  base.drum([0,1.21,0],.23,.18,carbon,.18)
  base.drum([0,1.46,0],.15,.35,teal)
  base.drum([0,1.66,0],.186,.066,cold)
  base.drum([0,1.74,0],.18,.11,brass,.072)
  for(let i=0;i<3;i++){
    const angle = i*2*pi/3
    base.at([0,0,0],[0,angle,0],()=>{
      base.rod([0,.94,.13],[0,.05,.48],.062,enamel)
      base.rod([0,.54,.29],[0,.31,.38],.072,carbon)
      base.box([0,.8,.13],[.064,.52,.043],cold)
    })
    sweep.at([0,0,0],[0,angle,0],()=>{
      sweep.add(new T.TorusGeometry(.57,.033,5,14,1.63).rotateX(-pi/2),teal,[0,0,0])
      sweep.box([.57,0,0],[.118,.13,.065],cold)
    })
  }
  sweep.add(new T.TorusGeometry(.35,.014,4,32).rotateX(pi/2),cold,[0,.082,0])
  const body = base.mesh(material), ring = sweep.mesh(material)
  ring.castShadow = false
  ring.position.y=1.31
  body.add(ring)
  return { body, ring }
}

// Open portal, with two amber rails projected between low docking shoes.
// All ribs and indicators share a single buffer even on sloping terrain.
function sprintGate(material: T.Material) {
  const arch = new Batch()
  const bend = new T.TorusGeometry(.85,.066,6,10,pi/2)
  const edge = new T.TorusGeometry(1.01,.028,5,10,pi/2)
  for(const side of sides){
    arch.at([halfSpan*side,0,0],[0,side===1?0:pi,0],()=>{
      arch.box([0,.045,0],[.36,.61,.62],carbon,.046)
      arch.box([0,.373,0],[.32,.064,.554],amber)
      arch.box([0,.591,0],[.283,.38,.396],hazard,.029)
      arch.box([0,.82,0],[.31,.124,.434],iron)
      arch.box([0,1.702,0],[.137,1.65,.138],amber)
      arch.box([.16,1.751,0],[.053,1.56,.056],glow)
      arch.add(bend,amber,[-.85,2.52,0])
      arch.add(edge,glow,[-.85,2.52,0])
      // Inward-facing recessed arrows stay legible from either side.
      for(let i=0;i<2;i++)for(const up of sides){
        arch.rod([-.09-i*.18,1.49,0],[.065-i*.18,1.49+up*.172,0],.043,glow,5)
      }
    })
  }
  arch.box([0,3.37,0],[3.5,.132,.132],amber)
  arch.box([0,3.53,0],[3.5,.056,.056],glow)
  for(let i=-2;i<=2;i++)arch.box([i*.34,3.37,0],[.145,.157,.151],glow)
  const gate = arch.mesh(material)
  gate.castShadow = false
  gate.matrixAutoUpdate = false
  return gate
}

function chevrons(material:T.Material) {
  const pair = new Batch()
  for(const side of sides) for(const z of [-.37,.37]){
    pair.at([side*.35,0,z],[0,side*.61,0],()=>{
      pair.box([0,0,0],[.91,.046,.25],carbon)
      pair.box([0,.026,0],[.876,.032,.19],amber)
      pair.box([0,.045,.055],[.85,.01,.05],glow)
    })
  }
  const mesh = pair.mesh(material)
  mesh.castShadow = false
  return mesh
}

function lighthouse(material: T.Material, ground: Ground) {
  const site = sites.find(p=>p.id==='B-terminal')!
  const tower = new Batch(), orbit = new Batch()
  // The yoke fits behind the existing control screen inside its collision
  // circle. Above head height the structure flares into the antenna array.
  for(const side of sides){
    tower.box([.38*side,1.03,-.392],[.196,2.22,.202],iron,.032)
    tower.box([.38*side,1.09,-.5],[.078,1.89,.023],teal)
    tower.rod([.38*side,1.85,-.38],[.38*side,2.217,.27],.093,steel)
  }
  tower.drum([0,2.23,0],.59,.26,carbon,.79,8)
  tower.drum([0,2.39,0],.782,.071,amber,.782,8)
  tower.drum([0,2.505,0],.781,.165,enamel,.651,8)
  tower.drum([0,4.88,0],.324,4.6,iron,.187,10)
  for(let i=0;i<4;i++){
    tower.at([0,0,0],[0,i*pi/2,0],()=>{
      tower.rod([0,2.571,.52],[0,7.14,.317],.116,enamel)
      tower.rod([0,2.624,.621],[0,7.1,.413],.035,teal,5)
      tower.rod([0,3.06,.52],[.37,5.14,0],.044,steel,6)
      tower.rod([.37,5.14,0],[0,7.11,.32],.044,steel,6)
    })
  }
  for(let i=0;i<3;i++){
    const r=.72-i*.091
    tower.drum([0,2.91+i*2,0],r,.15,carbon,r,12)
    tower.drum([0,3.02+i*2,0],r,.074,brass,r,12)
  }
  tower.drum([0,7.19,0],.46,.33,enamel,.9)
  tower.drum([0,7.405,0],.91,.11,teal)
  tower.drum([0,7.551,0],.925,.18,carbon,.644)
  tower.drum([0,8.59,0],.112,2,brass)
  tower.add(new T.OctahedronGeometry(.47),glow,[0,9.43,0],[1,1.56,1])
  orbit.add(new T.TorusGeometry(1.66,.084,8,56),enamel,[0,0,0])
  orbit.add(new T.TorusGeometry(1.56,.047,6,56),teal,[0,0,0])
  orbit.at([0,0,0],[1.17,0,0],()=>{
    orbit.add(new T.TorusGeometry(1.253,.062,6,48),amber,[0,0,0])
    for(const side of sides)orbit.box([0,side*1.253,0],[.312,.216,.219],glow,.042)
  })
  for(const side of sides){
    orbit.box([side*1.66,0,0],[.239,.586,.284],iron,.038)
    orbit.box([side*1.783,0,0],[.041,.398,.162],cold)
  }
  const mast = tower.mesh(material), array = orbit.mesh(material)
  mast.position.set(site.x,ground(site.x,site.z),site.z)
  array.position.y = 9.43
  mast.add(array)
  return { mast, array }
}

export function questModels(scene: T.Scene, ground: Ground, reduced: boolean) {
  const root = new T.Group()
  scene.add(root)
  const material = surface({value:null},{value:0},{value:1})
  let scan: ReturnType<typeof transmitter> | undefined
  let gate: T.Mesh | undefined, arrow: T.Mesh | undefined
  let beacon: ReturnType<typeof lighthouse> | undefined
  let arrowY = 0

  function show(kind:'scan'|'gate'|'idle', x:number, z:number, next?:Location, previous?:Location) {
    if(scan)scan.body.visible = kind==='scan'
    if(gate)gate.visible = kind==='gate'
    if(arrow)arrow.visible = false
    if(kind==='idle')return
    if(kind==='scan'){
      if(!scan){
        scan = transmitter(material)
        root.add(scan.body)
      }
      scan.body.position.set(x,ground(x,z),z)
    }else{
      if(!gate){
        gate = sprintGate(material)
        root.add(gate)
      }
      const heading = previous ? Math.atan2(previous.x-x,previous.z-z)
        : next ? Math.atan2(x-next.x,z-next.z) : 0
      const c=Math.cos(heading), s=Math.sin(heading)
      const left=ground(x-halfSpan*c,z+halfSpan*s)
      const right=ground(x+halfSpan*c,z-halfSpan*s)
      // Shear the crossbar, keeping the pylons vertical and both feet
      // planted without uploading new vertices at each checkpoint.
      gate.matrix.set(c,0,s,x, (right-left)/(2*halfSpan),1,0,(right+left)/2, -s,0,c,z, 0,0,0,1)
      gate.matrixWorldNeedsUpdate=true
    }
    if(next){
      if(!arrow){
        arrow = chevrons(material)
        root.add(arrow)
      }
      arrow.visible=true
      const angle=Math.atan2(next.x-x,next.z-z), dx=Math.sin(angle), dz=Math.cos(angle)
      const ax=x+dx*2, az=z+dz*2
      const pitch=Math.atan2(ground(ax-dx,az-dz)-ground(ax+dx,az+dz),2)
      const roll=Math.atan2(ground(ax+dz,az-dx)-ground(ax-dz,az+dx),2)
      // Tip the arrows toward an approaching runner. A strip parallel to
      // a descending trail would disappear edge-on at the crest.
      arrowY=ground(ax,az)+.62
      arrow.position.set(ax,arrowY,az)
      arrow.rotation.set(pitch-.49,angle,roll,'YXZ')
    }
  }

  function commission(active:boolean) {
    if(active && !beacon){
      beacon = lighthouse(material,ground)
      root.add(beacon.mast)
    }
    if(beacon)beacon.mast.visible = active
  }

  function update(clock:number, still=reduced) {
    if(!root.visible)return
    const t=still?0:clock
    if(scan?.body.visible){
      scan.ring.rotation.y=t*1.45
      scan.ring.position.y=1.31+Math.sin(t*2.4)*.27
    }
    if(arrow?.visible)arrow.position.y=arrowY+.057*Math.sin(t*3.1)
    if(beacon?.mast.visible)beacon.array.rotation.y=t*.43+.31
  }

  function dispose() {
    root.removeFromParent()
    root.traverse(node=>{ if(node instanceof T.Mesh)node.geometry.dispose() })
    root.clear()
    material.dispose()
  }
  // Retract the mast underfoot so the character can cross the launch pad.
  function clearance(distanceSquared:number) {
    if(scan?.body.visible)scan.body.scale.y=T.MathUtils.clamp(distanceSquared, .1, 1)
  }
  return { root, show, commission, update, clearance, dispose }
}
