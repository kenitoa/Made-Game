import * as THREE from 'three'
import { coating, finishes, uvScale } from './architecture'

export type BlockKind = 'residence' | 'terrace' | 'foundry' | 'lab' | 'tower' | 'garden'
type Point = [number, number, number]
type Profile = [number, number][]
const { ivory, pearl, steel, slate, petrol, graphite, copper, aqua, amber, frost } = finishes
const { ribbon: glass, sky, warm, vault, spruce, fern, lime } = finishes
const teal = 0x118591
const sides = [-1, 1] as const

// A shell is a sequence of convex floor outlines. Only the exposed faces of
// each band are emitted. The shell, window divisions and lamps share one draw.
class Shell {
  private positions: number[] = []
  private normals: number[] = []
  private colors: number[] = []
  private coatings: ReturnType<typeof coating>[] = []
  private uv: number[] = []
  private indices: number[] = []
  private tint = new THREE.Color()
  private nx = new THREE.Vector3()
  private edge = new THREE.Vector3()
  private angle = 0

  constructor(readonly detail: boolean) {}

  face(color: number, points: Point[]) {
    const [a,b,c] = points
    const n = this.nx.set(b[0]-a[0], b[1]-a[1], b[2]-a[2])
    n.cross(this.edge.set(c[0]-a[0], c[1]-a[1], c[2]-a[2])).normalize()
    const cos = Math.cos(this.angle), sin = Math.sin(this.angle)
    const x = Math.round(127 * (n.x*cos + n.z*sin))
    const y = Math.round(127 * n.y)
    const z = Math.round(127 * (n.z*cos - n.x*sin))
    const t = this.tint.setHex(color)
    const scale = 255 * (n.y < -.25 ? .6 : 1)
    const r = Math.round(scale*t.r), g = Math.round(scale*t.g), b8 = Math.round(scale*t.b)
    const start = this.positions.length / 3
    const finish = coating(color)
    const horizontal = Math.hypot(n.x, n.z)
    const tx = horizontal ? n.z / horizontal : 1
    const tz = horizontal ? -n.x / horizontal : 0
    // Fit rooms to the authored window bands and their existing mullions.
    const ribbon = (color === glass || color === sky || color === warm) && points.length === 4
    const rooms = ribbon ? Math.max(1, Math.round(Math.hypot(b[0]-a[0],b[2]-a[2])/1.16)) : 0
    for (const [u,v,w] of points) {
      let s = u*tx + w*tz
      let h = horizontal*v + n.y*(tz*u - tx*w)
      if (ribbon) {
        const corner = this.positions.length / 3 - start
        s = corner === 1 || corner === 2 ? rooms : 0
        h = Math.floor(a[1]) + (corner >= 2 ? 1 : 0)
      } else if (color === vault && Math.abs(n.z) < .5) {
        // Use continuous arc length across the barrel roof's facets.
        s = w
        h = Math.atan2((v - 3.69) / 1.17, u) * 3.7
      }
      this.uv.push(Math.round(s * uvScale), Math.round(h * uvScale))
      this.coatings.push(finish)
      this.positions.push(u*cos + w*sin, v, w*cos - u*sin)
      this.normals.push(x, y, z)
      this.colors.push(r, g, b8)
    }
    for (let i=2; i<points.length; i++) this.indices.push(start, start+i-1, start+i)
  }

  rotate(count: number, draw: (index: number) => void) {
    const angle = this.angle
    for (let i=0; i<count; i++) {
      this.angle = angle + 2*Math.PI*i/count
      draw(i)
    }
    this.angle = angle
  }

  band(lower: Point[], upper: Point[], color: number) {
    for (let i=0; i<lower.length; i++) {
      const j = (i+1) % lower.length
      this.face(color, [lower[i],lower[j],upper[j],upper[i]])
    }
  }

  // Half extents allow the same outline to drive glass, walls and balconies.
  deck(y: number, x: number, z: number, cut = 0, center = 0): Point[] {
    const front = center+z, back = center-z
    if (!cut) return [[-x,y,front],[x,y,front],[x,y,back],[-x,y,back]]
    const u = x-cut, w = front-cut, v = back+cut
    return [[-u,y,front],[u,y,front],[x,y,w],[x,y,v],[u,y,back],[-u,y,back],[-x,y,v],[-x,y,w]]
  }

  base(x: number, z: number, cut: number) {
    const ring = this.deck(.25,x,z,cut)
    this.band(this.deck(-1.8,x,z,cut),ring,slate)
    this.face(steel,ring)
  }

  panel(x: number, y: number, z: number, w: number, h: number, color: number) {
    const a=x-w/2, b=x+w/2, low=y-h/2, high=y+h/2
    this.face(color, [[a,low,z],[b,low,z],[b,high,z],[a,high,z]])
  }

  // Single exposed face for the side windows on distant buildings.
  sidePanel(x:number, y:number, width:number, height:number, color:number) {
    const z=width/2, low=y-height/2, high=y+height/2
    this.face(color, [[x,low,z],[x,low,-z],[x,high,-z],[x,high,z]])
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    const bottom = this.deck(y-h/2,w/2,d/2,0,z)
    const top = this.deck(y+h/2,w/2,d/2,0,z)
    for (const p of bottom) p[0] += x
    for (const p of top) p[0] += x
    this.band(bottom,top,color)
    this.face(color,top)
    this.face(color,bottom.reverse())
  }

  // Cross-section in XY, extruded along Z. The profile runs counterclockwise.
  plate(profile: Profile, front: number, back: number, color: number) {
    const outer = profile.map(([x,y]):Point => [x,y,front])
    const inner = profile.map(([x,y]):Point => [x,y,back])
    this.face(color,outer)
    this.band(inner,outer,color)
    this.face(color,inner.reverse())
  }

  circle(n: number, r: number, y: number, x = 0, z = 0): Point[] {
    const points: Point[] = []
    for (let i=0; i<n; i++) {
      const a = 2*Math.PI*(i-.5)/n
      points.push([x+r*Math.sin(a),y,z+r*Math.cos(a)])
    }
    return points
  }

  drum(x: number, z: number, low: number, high: number, r: number, cap: number, color: number, n = 8) {
    const top = this.circle(n,cap,high,x,z)
    this.band(this.circle(n,r,low,x,z),top,color)
    this.face(color,top)
  }

  finish(kind: BlockKind) {
    const geometry = new THREE.BufferGeometry()
    geometry.name = kind + (this.detail ? '-near' : '-far')
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(this.positions,3))
    geometry.setAttribute('normal',new THREE.Int8BufferAttribute(this.normals,3,true))
    geometry.setAttribute('color',new THREE.Uint8BufferAttribute(this.colors,3,true))
    geometry.setAttribute('uv',new THREE.Int16BufferAttribute(this.uv,2))
    const finish = new Uint8Array(this.coatings.length * 4)
    for (let i=0; i<this.coatings.length; i++) finish.set(this.coatings[i], i*4)
    geometry.setAttribute('finish',new THREE.BufferAttribute(finish,4,true))
    geometry.setIndex(new THREE.Uint16BufferAttribute(this.indices,1))
    geometry.computeBoundingSphere()
    return geometry
  }
}

function entrance(s: Shell, z: number, trim: number) {
  if (!s.detail) {
    s.panel(0,1.38,z+.08,2.1,2.36,petrol)
    s.panel(0,2.65,z+.08,2.8,.18,aqua)
    return
  }
  s.plate([[-1.36,.24],[1.36,.24],[1.36,2.31],[.97,2.7],[-.97,2.7],[-1.36,2.31]],z+.25,z-.23,pearl)
  s.panel(0,1.36,z+.26,2.05,2.21,graphite)
  for (const side of sides) {
    s.panel(side*.501,1.37,z+.28,.94,2.12,slate)
    s.panel(side*.501,1.84,z+.30,.76,.64,glass)
    s.panel(side*.501,2.11,z+.31,.76,.065,sky)
    s.panel(side*.501,.78,z+.30,.94,.14,trim)
    s.panel(side*1.18,1.31,z+.29,.1,1.94,trim)
    s.panel(side*1.18,2.10,z+.31,.105,.39,aqua)
  }
  s.box(0,2.73,z+.32,3.12,.21,.83,trim)
  s.panel(0,2.74,z+.75,1.87,.074,frost)
  s.box(0,.12,z+.51,2.67,.24,.57,steel)
  s.box(0,.06,z+.9,2.98,.12,.25,petrol)
}

function mast(s: Shell, x: number, z: number, y: number, h: number) {
  if (s.detail) s.drum(x,z,y-.15,y+.61,.31,.18,steel)
  s.box(x,y+h/2,z,.10,h,.10,petrol)
  s.box(x,y+h,z,.16,.25,.16,amber)
}

// Inset subdivisions in the opaque blue glazing suggest ceiling reflections
// and individual occupied rooms without needing a window texture.
function panes(s: Shell, y: number, z: number, width: number, h: number, count: number, seed: number) {
  const step = width/count
  for (let i=0; i<count; i++) {
    const x = -width/2 + (i+.5)*step
    const lit = (seed*7+i*3)%11
    if (!s.detail && lit!==0) continue
    if (s.detail && i) s.panel(x-step/2,y,z+.05,.085,h,petrol)
    if (lit<3) s.panel(x,y,z+.02,step-.15,h-.21,lit===0 ? warm : sky)
    s.panel(x,y+h*.34,z+.04,step-.22,.075,lit===0 ? amber : lit===1 ? aqua : 0x6496b3)
  }
}

function residence(s: Shell) {
  s.base(3.92,3.32,.95)
  const floor = (y:number,lip=0) => s.deck(y,3.71+lip,3.11+lip,.85)
  for (let i=0; i<5; i++) {
    const y=.25+2.83*i
    // One continuous spandrel between distant floors, with the same window heights.
    const join=!s.detail && i>0 ? .48 : 0
    s.band(floor(y-join),floor(y+.82),i===0 ? slate : pearl)
    s.band(floor(y+.82),floor(y+2.35),glass)
    if(s.detail || i===4)s.band(floor(y+2.35),floor(y+2.83),ivory)
    if (s.detail) {
      s.band(floor(y+2.31),floor(y+2.52,.18),steel)
      s.band(floor(y+2.52,.18),floor(y+2.78,.18),ivory)
      s.band(floor(y+2.78,.18),floor(y+2.82),pearl)
    }
    s.rotate(4,side=>{
      const front = side%2===0
      const z = front?3.11:3.71
      panes(s,y+1.58,z,front?5.64:4.4,1.53,front?5:4,i+side)
      if (!s.detail) return
      s.panel(0,y+.67,z+.02,front?5.64:4.4,.052,steel)
      if (front && i>0) {
        const x = ((i+side)%3-1)*1.18
        s.box(x,y+.07,z+.27,3.16,.2,.73,slate)
        s.box(x,y+.49,z+.56,3.08,.68,.11,teal)
        s.panel(x,y+.77,z+.63,2.91,.055,pearl)
      }
    })
  }
  s.rotate(2,()=>{
    if(!s.detail)return s.panel(2.61,7.44,3.15,.38,14.37,ivory)
    s.box(2.61,7.44,3.15,.38,14.37,.32,ivory)
    s.panel(2.61,10.33,3.321,.15,7.62,teal)
    s.box(-2.63,7.44,3.15,.38,14.37,.32,ivory)
    s.panel(-2.63,4.2,3.321,.15,7.62,copper)
  })
  const roof = floor(14.63,.14)
  s.band(floor(14.4),roof,teal)
  s.face(steel,roof)
  s.box(.72,15,-.44,3.75,.77,3.01,pearl)
  if (s.detail) {
    for (const x of [-1.79,-2.86]) s.drum(x,1,14.64,15.1,.53,.47,petrol,10)
    for (let i=0;i<5;i++) s.box(.45,15.38,-1.53+i*.52,3.5,.15,.19,slate)
    mast(s,2.79,-1.62,14.64,2.08)
  }
  entrance(s,3.11,teal)
}

function shrubs(s: Shell, y: number, z: number, half: number) {
  s.box(0,y,z,2*half,.46,.59,pearl)
  s.box(0,y+.31,z,2*half-.17,.34,.49,spruce)
  if (!s.detail) return
  for (let i=-3; i<=3; i++) {
    const h=.71+.26*Math.sin(i*8+z)
    s.drum(i*half/4,z,y+.36,y+h,.32,.16,i%2 ? fern : lime,5)
  }
}

// The facade and its planted foliage share the same local anchor points.
export const terraceBeds: readonly (readonly [number,number,number])[] = [
  [3.52,2.89,2.96], [6.56,1.07,2.96], [9.59,-.91,1.54]
]

function terrace(s: Shell) {
  s.base(3.77,3.38,.91)
  for (let i=0; i<3; i++) {
    const y=.25+3.04*i, z=3.17-i*1.82
    const floor = (h:number, lip=0) => s.deck(y+h,3.57+lip,(3.17+z)/2+lip,.61,(z-3.17)/2)
    s.band(floor(0),floor(.83),pearl)
    s.band(floor(.83),floor(2.64),glass)
    const top = floor(3.04,.16)
    s.band(floor(2.64),top,ivory)
    s.face(steel,top)
    if (i>0) shrubs(s,...terraceBeds[i-1])
    s.rotate(2,side=>panes(s,y+1.72,side?3.17:z,5.89,1.81,5,side?i:i*2))
    if (!s.detail) continue
    for (const side of sides) {
      s.box(side*2.77,y+1.41,z,.31,2.82,.33,ivory)
      s.box(side*3.58,y+1.42,-2.22,.22,2.84,.53,copper)
      const count=5-i
      for (let j=1;j<count;j++) s.box(side*3.55,y+1.72,-2.56+j*(z+1.95)/count,.14,1.87,.09,petrol)
    }
    s.box(0,y+2.72,z+.25,5.92,.21,.73,teal)
    s.panel(0,y+2.72,z+.63,4.3,.057,frost)
  }
  s.box(-1.35,9.75,-1.72,2.18,.8,1.63,ivory)
  if (s.detail) {
    shrubs(s,...terraceBeds[2])
    mast(s,2.82,-2.4,9.3,1.37)
  }
  entrance(s,3.17,copper)
}

function foundry(s: Shell) {
  s.base(3.67,3.33,.58)
  s.box(0,3.03,0,7.02,5.56,6.38,slate)
  s.box(0,6.03,0,7.18,.52,6.55,copper)
  // North-light sawtooths with vertical strips of blue glass.
  for (let i=0;i<3;i++) {
    const x=-3.51+i*2.34
    s.plate([[x,6.29],[x+2.29,6.29],[x+2.29,7.68],[x+2.07,7.68]],3.14,-3.14,pearl)
    if (s.detail) {
      s.box(x+2.28,6.97,0,.08,1.17,5.91,glass)
      s.box(x+2.19,7.64,0,.34,.13,6.46,petrol)
      for(let j=0; j<4;j++) s.box(x+2.32,7,-2.16+j*1.44,.08,1.2,.075,steel)
    } else s.sidePanel(x+2.31,6.97,5.92,1.18,glass)
  }
  for (const sign of sides) {
    s.box(sign*3.02,3,3.2,.71,5.5,.63,pearl)
    s.drum(sign*2.82,-2.44,6.3,8.96,.45,.33,petrol,6)
    if (s.detail) {
      s.drum(sign*2.82,-2.44,8.21,8.46,.41,.41,copper,8)
      s.drum(sign*2.82,-2.44,8.93,9.14,.39,.38,steel,8)
      for (let j=0; j<4; j++) s.box(sign*3.53,3.06,-2.71+1.76*j,.46,5.62,.32,pearl)
      s.box(sign*3.56,2.27,0,.24,.63,5.79,copper)
      s.box(sign*3.59,4.14,0,.19,1.59,5.85,glass)
      s.panel(sign*3.02,3,3.53,.16,3.83,amber)
      for (let i=0;i<5;i++) s.panel(sign*3.02,5.13+i*.107,3.54,.39,.05,graphite)
      s.box(sign*2.5,2.19,3.4,.28,4.13,.39,petrol)
    }
  }
  s.panel(0,2.32,3.22,4.9,4.18,graphite)
  s.panel(0,2.18,3.24,4.57,3.93,steel)
  s.box(0,4.51,3.53,5.18,.36,1.1,copper)
  s.panel(0,5.25,3.22,4.93,.6,glass)
  if (!s.detail) {
    s.rotate(4,i=>{
      if (i%2) {
        s.panel(0,4.14,3.57,5.85,1.59,glass)
        s.panel(0,2.27,3.57,5.79,.63,copper)
      } else if (i) s.panel(0,4.37,3.21,6.61,1.78,glass)
    })
    s.panel(0,2.96,3.28,4.55,.75,petrol)
    s.panel(0,4.55,4.105,3.92,.1,amber)
    return
  }
  for (let i=0;i<10;i++) s.panel(0,.34+i*.39,3.26,4.57,.066,slate)
  s.panel(0,2.96,3.28,4.55,.75,petrol)
  for (let j=0;j<6;j++) {
    s.panel(-1.88+j*.75,2.95,3.3,.56,.48,sky)
    s.panel(-1.88+j*.75,3.14,3.33,.56,.066,aqua)
  }
  s.panel(0,4.55,4.105,3.92,.1,amber)
  s.rotate(2,index=>{
    if (index) {
      s.panel(0,4.37,3.21,6.61,1.78,glass)
      panes(s,4.37,3.22,6.61,1.78,6,3)
      entrance(s,3.19,copper)
    }
  })
}

// The research core has a flared pressure hull with stacked dark windows.
function lab(s: Shell) {
  const n=s.detail?16:8
  const ring=(r:number,y:number)=>s.circle(n,r,y)
  let edge = ring(3.87,-1.8)
  const layers: [number,number,number][] = s.detail ? [
    [.37,3.87,slate],[.69,3.45,pearl],[3.13,3.45,petrol],
    [3.96,4.36,pearl],[4.28,4.36,teal],[5.74,4.36,glass],
    [6.31,4.12,ivory],[7.14,3.55,steel],[7.38,3.95,pearl],
    [8.75,3.95,glass],[9.41,3.37,ivory],[9.71,3.37,petrol],
    [10.15,3.05,teal],[10.91,2.75,pearl],[11.62,1.93,pearl],[11.95,.83,ivory],
  ] : [
    [.37,3.87,slate],[3.13,3.45,petrol],[4.28,4.36,pearl],[5.74,4.36,glass],
    [7.38,3.95,ivory],[8.75,3.95,glass],[9.71,3.37,ivory],[10.15,3.05,teal],
    [11.62,1.93,pearl],[11.95,.83,ivory],
  ]
  for (const [y,r,color] of layers) {
    const next=ring(r,y)
    s.band(edge,next,color)
    edge=next
  }
  s.face(steel,edge)
  entrance(s,3.4,teal)
  if (!s.detail) {
    s.rotate(4,()=>s.panel(0,7.14,4.04,.49,4.77,pearl))
    return
  }
  s.rotate(16,i=>{
    s.panel(0,4.95,4.29,.075,1.52,steel)
    s.panel(.38,5.49,4.29,.58,.094,i%4?sky:aqua)
    s.panel(.47,8.08,3.89,.112,1.38,petrol)
    s.panel(-.29,8.56,3.89,.76,.095,i%3?sky:amber)
    if (!(i%4)) {
      s.box(0,7.14,4.18,.49,4.77,.57,pearl)
      s.panel(0,7.39,4.48,.15,3.44,teal)
      s.panel(0,5.11,4.48,.15,.45,aqua)
    }
    if (i%2) s.box(0,1.68,3.48,.55,2.91,.33,steel)
  })
  s.band(ring(4.17,6.52),ring(4.17,6.65),aqua)
  s.band(ring(3.47,9.54),ring(3.47,9.63),amber)
  s.drum(0,0,11.92,12.22,.67,.56,steel,12)
  s.drum(0,0,12.22,12.51,.51,.36,glass,12)
  mast(s,-2.89,1.08,9.67,2.82)
}

function tower(s: Shell) {
  const band=(y:number,r:number)=>s.deck(y,r,r,r*.55)
  let last=band(-1.8,3.61)
  const row=(y:number,r:number,color:number)=>{
    const top=band(y,r)
    s.band(last,top,color)
    last=top
  }
  row(.39,3.61,slate)
  row(3.58,3.23,pearl)
  row(4.73,2.38,petrol)
  for (let floor=0;floor<6;floor++) {
    const y=4.73+floor*2.46
    row(y+1.78,2.38,glass)
    row(y+2.46,2.38,ivory)
  }
  row(20.27,3.88,steel)
  row(20.97,3.88,ivory)
  row(22.94,4.31,glass)
  row(23.47,4.2,pearl)
  row(24.28,2.75,ivory)
  s.face(steel,last)
  s.rotate(4,i=>{
    if(!s.detail)return s.panel(-1.15,12.66,2.43,.44,16.57,pearl)
    s.box(-1.15,12.66,2.5,.44,16.57,.68,pearl)
    s.box(-1.15,11.68,2.87,.16,15.12,.1,teal)
    s.box(1.24,12.09,2.46,.29,15.63,.44,steel)
    s.panel(1.24,12.09,2.69,.092,10.32,aqua)
    for (let j=0;j<6;j++) {
      const y=5.62+j*2.46
      panes(s,y,2.38,1.71,1.76,2,i+j)
      s.panel(0,y-.78,2.47,2.02,.134,petrol)
    }
    s.box(-1.95,22.07,3.94,.27,2.69,.91,ivory)
    s.panel(0,20.69,3.91,3.24,.106,aqua)
    s.box(0,23.26,4.25,3.96,.24,.28,copper)
    for (const side of sides) {
      s.box(side*1.65,2.08,3.27,.28,3.54,.62,slate)
      s.panel(side*1.65,2.32,3.6,.11,1.85,amber)
    }
  })
  entrance(s,3.61,teal)
  s.box(0,25.09,0,2.64,1.67,2.64,petrol)
  mast(s,0,0,25.9,4.33)
  if (!s.detail) return
  mast(s,-1.53,-1.28,24.28,3.94)
  s.drum(0,0,25.92,26.36,1.27,.93,copper)
  s.drum(0,0,26.36,26.51,.97,.97,aqua)
}

function garden(s: Shell) {
  s.base(3.66,3.37,.6)
  s.box(0,1.89,0,6.96,3.28,6.39,pearl)
  s.box(0,3.42,0,7.17,.54,6.56,spruce)
  // A barrel vault whose framing is separate from its curved glazing.
  const segments=s.detail?12:6
  const profile=(r:number):Profile=>{
    const points:Profile=[]
    for(let i=0;i<=segments;i++) {
      const t=Math.PI*i/segments
      points.push([Math.cos(t)*r,3.69+Math.sin(t)*r*1.17])
    }
    return points
  }
  s.plate(profile(3.43),3.09,-3.09,vault)
  const rib=(z:number,thickness:number)=>{
    const edge=profile(3.56)
    const inner=profile(3.39)
    for(let i=0;i<segments;i++) {
      const [x,y]=edge[i], [u,v]=edge[i+1]
      s.face(pearl,[[x,y,z],[x,y,z-thickness],[u,v,z-thickness],[u,v,z]])
      for(const side of sides) {
        if(!s.detail && side*z<0)continue
        const depth=z+(side<0?-thickness:0)
        const panel:Point[]=[[x,y,depth],[u,v,depth],[inner[i+1][0],inner[i+1][1],depth],[inner[i][0],inner[i][1],depth]]
        s.face(steel,side>0?panel:panel.reverse())
      }
    }
  }
  rib(3.22,.2)
  rib(-3.02,.2)
  s.box(0,7.76,0,.75,.23,6.48,spruce)
  s.box(0,7.91,0,.3,.1,6.51,amber)
  entrance(s,3.2,spruce)
  if (s.detail) for (const z of [-1.44,.09,1.62]) rib(z,.17)
  s.rotate(2,side=>{
    for (let i=-2;i<=2;i++) {
      const x=i*1.06
      const h=Math.sqrt(3.4**2-x*x)*1.17
      s.panel(x,3.69+.5*h,3.13,.091,h,pearl)
    }
    s.panel(0,4.92,3.15,6.44,.122,pearl)
    s.panel(0,3.87,3.14,6.73,.093,amber)
    for(const x of sides) {
      s.panel(x*2.44,1.95,3.21,1.32,1.76,glass)
      s.panel(x*2.44,2.64,3.23,1.17,.071,aqua)
    }
    if (!s.detail) {
      s.sidePanel(3.49,1.91,4.96,1.49,glass)
      return
    }
    s.box(3.46,1.78,0,.26,2.42,5.56,teal)
    s.box(3.58,1.91,0,.23,1.49,4.96,glass)
    s.box(3.7,1.26,0,.13,.2,4.86,steel)
    for(let j=-2;j<=2;j++){
      s.box(3.67,1.92,j*1.18,.13,1.51,.055,petrol)
      s.box(3.64,3.42,j*1.18,.16,.10,.82,j===0?amber:aqua)
    }
    for(let j=0;j<14;j++)s.drum(3.68,j*.335-2.16,1.35,1.64+.14*Math.sin(4*j),.172,.07,j%2?spruce:fern,5)
    s.box(3.65,2.59,0,.13,.072,4.86,amber)
    if(side) shrubs(s,.79,3.46,2.51)
  })
}

const blocks = { residence, terrace, foundry, lab, tower, garden }

export function isBlock(model:string): model is BlockKind {
  return Object.hasOwn(blocks,model)
}

export function blockGeometry(kind: BlockKind, detail: boolean): THREE.BufferGeometry {
  const shell = new Shell(detail)
  blocks[kind](shell)
  return shell.finish(kind)
}
