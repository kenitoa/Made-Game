import * as T from 'three'
import { modules, type Building, type ModuleKind } from './base'
import { Batch, gunmetal, carbon, steel, pearl, orange, iron, hazard } from './baseSurface'
import placements from './placements.json'
import { createBaseModels } from './baseModels'
import { floor } from './landscape'
import type { Progress } from './save'
import sites from './baseSites.json'

const deckY = 4.8
const rampY = floor(1, 10) + .035
const zoomAngle = Math.PI / 3
const halfWidth = .28 // clearance for the player and camera
type Bounds = { left: number; right: number; top: number; bottom: number; roof: number }
// Clearance in metres including a few centimetres for moving parts.
const heights:Record<ModuleKind,number>={
  solar:3.15, bench:3.09, tower:9.09, garden:2.55, cabin:3.36, launch:.88,
  lamp1:1.24, lamp2:1.24, lamp3:1.24,
}

// Bend the wind signal south of the observation dome. Both travel directions
// use the same column centres for the HUD, animation, and jump impulse.
export const windPath = [
  {x:-10,z:19}, {x:-31,z:23}, {x:-53,z:15},
]
const fanSite = sites.find(p=>p.id==='B-fan')!
const lookout = placements.find(p=>p.id==='S06')!
const fanY = floor(fanSite.x,fanSite.z)+.17
const landingPads = [{x:-67,z:10},{x:-108,z:28}].map(p=>({...p,y:floor(p.x,p.z)+.41}))

// Fixed guards over a separate pitched impeller. The centre cap doubles as
// the induction terminal so its collider stays inside the marked footprint.
function createFan(scene:T.Scene) {
  const frame=new Batch(), rotor=new Batch()
  frame.drum([0,-.18,0],1.207,.38,gunmetal,1.181,24)
  frame.drum([0,.012,0],1.093,.037,carbon,1.093,24)
  frame.drum([0,.138,0],.361,.232,steel,.286)
  frame.drum([0,.272,0],.251,.046,carbon)
  const rim=new T.TorusGeometry(1.101,.05,5,28).rotateX(Math.PI/2)
  frame.add(rim,pearl,[0,.168,0])
  for(let i=0;i<10;i++) {
    const angle=i*Math.PI/5
    frame.at([0,0,0],[0,angle,0],()=>{
      frame.rod([0,.188,.236],[0,.159,1.079],.021,steel,6)
      frame.box([0,.093,1.13],[.139,.196,.147],i%2?orange:iron)
    })
    rotor.at([0,0,0],[0,angle,0],()=>{
      rotor.at([.022,.093,.651],[0,.158,.314],()=>{
        rotor.box([0,0,0],[.249,.041,.72],iron)
        rotor.box([0,.003,.308],[.256,.047,.061],hazard)
      })
    })
  }
  const body=frame.mesh(new T.MeshLambertMaterial({vertexColors:true}))
  const blades=rotor.mesh(body.material)
  body.name='B-fan'
  body.position.set(fanSite.x,fanY,fanSite.z)
  body.visible=false
  const lamp=new T.Mesh(new T.CylinderGeometry(.203,.203,.041,12),new T.MeshBasicMaterial())
  lamp.position.y=.315
  body.add(blades,lamp)
  scene.add(body)

  // Two tapered, ascending coils are baked once. Only their common rotation
  // changes, even when the simulation runs at a higher display refresh rate.
  const positions:number[]=[], indices:number[]=[]
  for(let strand=0;strand<2;strand++) {
    for(let i=0;i<=42;i++) {
      const f=i/42, a=f*Math.PI*3+Math.PI*strand
      const r=.687+f*1.693, x=r*Math.cos(a),z=r*Math.sin(a)
      const idx=positions.length/3
      const w=.15*Math.sin(f*Math.PI)
      positions.push(x,.26+f*8.6-w,z, x,.26+f*8.6+w,z)
      if(i) indices.push(idx-2,idx-1,idx,idx-1,idx+1,idx)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setIndex(indices)
  const air=new T.Mesh(geometry,new T.MeshBasicMaterial({
    color:0x83f4ff,side:T.DoubleSide,transparent:true,opacity:.39,depthWrite:false,forceSinglePass:true,
  }))
  body.add(air)
  return (visible:boolean,dt:number,powered:boolean,updraft:boolean)=>{
    body.visible=visible
    if (!visible) return
    lamp.material.color.setHex(updraft ? 0xc5fffd : powered ? 0xffc451 : 0x3b6e83)
    air.visible=updraft
    if (updraft || powered) blades.rotation.y-=dt*(updraft?6.8:1.63)
    if (updraft) air.rotation.y+=dt*1.99
  }
}

function createWindSignal(scene:T.Scene) {
  const fan=createFan(scene)
  // 9 path rings, 4 landing rings, 2 lookout rings, 5 turbine rings.
  const rings = new T.InstancedMesh(new T.RingGeometry(.956,1,36).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,opacity:.77,depthWrite:false,forceSinglePass:true}),20)
  rings.frustumCulled=false
  rings.visible=false
  scene.add(rings)
  const matrix = new T.Matrix4()
  const heights=windPath.map(p=>floor(p.x,p.z))
  const lookoutY=floor(lookout.x,lookout.z)
  const cyan=new T.Color(0x9dfffc), gold=new T.Color(0xffcf72), green=new T.Color(0xcbff88)
  function ring(x:number,y:number,z:number,s:number,tint:T.Color) {
    matrix.makeScale(s,1,s).setPosition(x,y,z)
    rings.setMatrixAt(rings.count,matrix)
    rings.setColorAt(rings.count++,tint)
  }
  return (time:number,dt:number,x:number,z:number,path:boolean,enabled:boolean,reading:boolean,powered:boolean,updraft:boolean)=>{
    const near=enabled && (x-fanSite.x)**2+(z-fanSite.z)**2<62**2
    fan(near,dt,powered,updraft)
    rings.count=0
    if((path || reading) && x<40 && x>-122 && Math.abs(z-19)<60) {
      for(let i=0;i<windPath.length;i++) {
        const p=windPath[i]
        for(let n=0;n<3;n++){
          const t=(time*.45+n/3)%1
          ring(p.x,heights[i]+.62+(reading?7:4.5)*t,p.z,1.95*(1-t*t),reading?green:cyan)
        }
      }
    }
    if(reading) {
      for(const pad of landingPads) {
        ring(pad.x,pad.y,pad.z,1.7,green)
        ring(pad.x,pad.y+.057,pad.z,.815,green)
      }
      ring(lookout.x,lookoutY+2.42,lookout.z,.56,gold)
      ring(lookout.x,lookoutY+3.19,lookout.z,.312,gold)
    }
    if(near && (updraft || powered)) {
      for(let i=0;i<(updraft?5:2);i++) {
        const t=(time*.62+i/(updraft?5:2))%1
        if(updraft) ring(fanSite.x,fanY+.45+9*t,fanSite.z,1.186+t*1.52,cyan)
        else ring(fanSite.x,fanY+.54,fanSite.z,.62+4.38*t,gold)
      }
    }
    rings.visible=rings.count>0
    if(!rings.visible)return
    rings.instanceMatrix.needsUpdate=true
    rings.instanceColor!.needsUpdate=true
  }
}

export function createBaseWorld(scene: T.Scene, state: Progress) {
  const model = createBaseModels(scene)
  const wind = createWindSignal(scene)
  const camera = new T.OrthographicCamera(-12, 12, 10, -10, .1, 140)
  camera.position.set(12, deckY + 25 * Math.sin(zoomAngle), 10 + 25 * Math.cos(zoomAngle))
  camera.lookAt(12, deckY, 10)
  const boxes: Bounds[] = []
  const landing={x:0,z:10}
  let launchX=Infinity,launchZ=Infinity
  const access: (typeof sites[number] & {module:ModuleKind})[] = []
  let previous: Progress['base'] | null = null
  let grid: HTMLElement | undefined

  function sync() {
    if (previous === state.base) return false
    previous = state.base
    model.sync(previous)
    boxes.length = 0
    access.length = 0
    launchX=launchZ=Infinity
    if (previous) for (const b of previous.buildings) {
      const x = 6 + b.col * 2, z = 5 + b.row * 2, size = modules[b.kind].size * 2
      if (b.kind==='launch') {
        launchX=x+size/2
        launchZ=z+size/2
      } else {
        const margin=modules[b.kind].kw===0 ? halfWidth-.69 : halfWidth
        boxes.push({ left:x-margin, right:x+size+margin, top:z-margin, bottom:z+size+margin,
          roof:deckY+heights[b.kind] })
      }
      if (modules[b.kind].kw===0) continue
      access.push({id:b.kind,kind:'module',module:b.kind,label:modules[b.kind].label+' 관리',
        x:x+size/2,z:b.row<2?9:11,zone:'H',model:'terminal',radius:1.8})
    }
    return true
  }
  function visible(id: string) {
    if (id.startsWith('P2-')) return !!state.base?.accepted
    if (id === 'B-terminal') return state.flags.includes('H02')
    if (id === 'B-supply') return state.base?.accepted && !state.base.supply
    if (id === 'B-cache'||id==='B-rail'||id==='B-wave') return !!state.base?.b01
    if (id === 'B-fan') return !!state.base?.b02
    if (id.startsWith('D-')||id.startsWith('W-')) {
      const member=state.base?.crew[id[0]==='D' ? 'danbi' : 'daon']
      const task=Number(id[2])-1
      return !!member?.invited && !(member.tasks & (1<<task))
    }
    return true
  }
  function ground(x: number, z: number) {
    if (state.base?.deck && x >= 1 && x <= 18) {
      if (x >= 6 && z >= 5 && z <= 15) {
        const dx=Math.abs(x-launchX),dz=Math.abs(z-launchZ)
        if (dx<1.9 && dz<1.9) {
          // Match the raised base, concentric collar and flat launch disc.
          const r2=dx*dx+dz*dz
          return deckY+(r2<1.6 ? .53 : r2<2.97 ? .47 : .24)
        }
        return deckY
      }
      if (x < 6 && Math.abs(z - 10) <= 1.2) return T.MathUtils.lerp(rampY, deckY, (x-1) / 5)
    }
    if (state.base?.b02 && (x-fanSite.x)**2+(z-fanSite.z)**2 < 1.21**2) return fanY+.178
    return floor(x, z)
  }
  function occupied(x: number, z: number, y=-Infinity) {
    if (x<5 || x>19 || z<4 || z>16) return false
    for (const b of boxes) {
      if (y<b.roof && x>b.left && x<b.right && z>b.top && z<b.bottom) return true
    }
    return false
  }
  // Falling over an inaccessible roof can leave both the current and the
  // previous horizontal position blocked. The service lane is always clear.
  function safeLanding(x:number,z:number) {
    if (!occupied(x,z)) return
    landing.x=T.MathUtils.clamp(x,6.45,17.55)
    landing.z=z<10 ? 9.52 : 10.48
    return landing
  }
  // Intersect the camera arm against the same expanded footprints as movement.
  function clearance(x: number, z: number, dx: number, dz: number, length: number, y=-Infinity) {
    for (const b of boxes) {
      if (y>=b.roof) continue
      const x1=(b.left-x)/(dx||1e-9), x2=(b.right-x)/(dx||1e-9)
      const z1=(b.top-z)/(dz||1e-9), z2=(b.bottom-z)/(dz||1e-9)
      const from=Math.max(Math.min(x1,x2), Math.min(z1,z2))
      if (Math.min(Math.max(x1,x2), Math.max(z1,z2)) >= Math.max(0,from))
        length=Math.min(length,Math.max(.15,from))
    }
    return length
  }

  // Align projected deck corners with the accessible DOM grid, also in portrait.
  function frameGrid() {
    if (!grid) return
    const rect = grid.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const sx = 12 / rect.width, sy = 10 * Math.sin(zoomAngle) / rect.height
    camera.left = -(rect.left + rect.width / 2) * sx
    camera.right = camera.left + innerWidth * sx
    camera.top = (rect.top + rect.height / 2) * sy
    camera.bottom = camera.top - innerHeight * sy
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(frameGrid)
  function edit(element?: HTMLElement) {
    observer.disconnect()
    grid?.closest('dialog')?.removeEventListener('scroll',frameGrid)
    grid = element
    if (grid) {
      observer.observe(grid)
      grid.closest('dialog')?.addEventListener('scroll',frameGrid)
      frameGrid()
    } else model.preview(null, true)
  }
  sync()
  return {
    sync, visible, ground, occupied, safeLanding, clearance, edit, frameGrid, camera,
    onLauncher(x:number,z:number){return (x-launchX)**2+(z-launchZ)**2<1.45**2},
    get launchPad(){return access.find(p=>p.module==='launch')},
    access,
    get editing() { return !!grid },
    preview(building: Building | null, valid: boolean) { model.preview(building,valid) },
    step(time:number,dt:number,x:number,z:number,reduced:boolean,reading=false,powered=false,updraft=false) {
      model.step(time,dt,x,z,reduced)
      wind(reduced?0:time,reduced?0:dt,x,z,!!state.base?.pinned&&!grid,!!state.base?.b02&&!grid,
        reading&&!grid,powered,updraft)
    },
    inWind(x:number,z:number) {
      if (state.base?.pinned) for (const p of windPath) if ((p.x-x)**2+(p.z-z)**2 < 2.25**2) return true
      return false
    },
    safeSpawn(x: number, z: number) {
      if (occupied(x,z)) return false
      for (const site of sites) if ((x-site.x)**2 + (z-site.z)**2 < .75**2) return false
      return true
    },
    dispose() {
      edit()
      model.dispose()
    }
  }
}
