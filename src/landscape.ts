import * as T from 'three'
import { createColony, landmarks, lots, onLot } from './colony'
import { terraceBeds } from './colonyKit'
import baseSites from './baseSites.json'
import { createFacility } from './facilities'
import { createWater } from './water'
import { entrances } from './habitatPlan'
import { blocksFieldWork } from './fieldSites'

const { sin, cos, exp, min, max, sqrt } = Math
const { smoothstep, clamp } = T.MathUtils
const sites = landmarks.filter(p => p.kind === 'facility')
export const barrier = 149
export type Circle = {x: number, z: number, r: number, canopy?:number}
export function rng(seed: number) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296
}

function mound(x: number, z: number, radius: number) {
  return exp(-(x * x + z * z) / (radius * radius))
}

// World metres, with the launch ridge to the south. The same surface drives walking and the compass.
function elevation(x: number, z: number) {
  const hill = 15.5 * smoothstep(z + 4 * sin(.08*x), 46, 80) * exp(-x*x/2600)
  const west = 8 * mound(x + 89, z + 12, 42)
  const east = 11 * mound(x - 105, z - 10, 47)
  const rim = 18 * mound(x - 8, z + 107, 45)
  const water = 13 * mound(x + 41, z - 49, 21) + 11 * mound(x - 38, z + 35, 26)
  const ripple = sin(x*.089 + .5) * cos(.067*z) * 1.35 + sin(.24*x + .08*z)*.24 + cos(.3*z + .17*x)*.21
  const end = smoothstep(max(Math.abs(x),Math.abs(z)),135,177)
  return max(-1.2, 3.5 + hill + west + east + rim + ripple - water - end*24)
}

export const roads = [
  [[-2,127],[0,91],[-1,79],[6,68],[14,57],[10,43],[1,30],[1,13],[0,-13],[7,-37],[-3,-70],[6,-94],[21,-116]],
  [[-84,-43],[-80,0],[-65,12],[-42,16],[-17,18],[0,26],[19,20],[40,6],[70,2],[96,-4],[123,9]],
  [[-82,4],[-64,-19],[-30,-46],[-3,-70],[43,-62],[68,-40],[75,0],[72,26],[50,44],[14,57]],
]
// Shorter, narrower streets feed the original three main routes.
export const streets = [
  [[0,91],[-24,91],[-46,99],[-86,99],[-104,83],[-100,61],[-80,49],[-76.6,39],[-76.6,29],[-65,12]],
  [[-46,99],[-45,125],[-2,127],[32,130],[58,110],[51,85]],
  [[0,91],[25,86],[51,85],[71,73],[72,54],[50,44]],
  [[71,73],[100,73],[124,51],[130,26],[123,9]],
  [[-84,-43],[-96,-69],[-74,-89],[-56,-104],[-48,-122],[-28,-130],[6,-132],[28,-129],[47,-117],[68,-102],[76,-80],[65,-60],[43,-62]],
  [[65,-60],[96,-65],[123,-52],[140,-30],[141,-12],[140,11],[132,16],[123,9]],
  [[-84,-43],[-126,-44],[-137,-16],[-132,28],[-100,61]],
  [[-96,-69],[-66,-67],[-34,-56],[-30,-46]],
  [[-30,-46],[-12,-34],[7,-37]],
  [[68,-40],[65,-60]],
  [[-80,49],[-64,71],[-46,99]],
  [[51,85],[51,60],[50,44]],
  [[-12,-34],[-9,-20],[0,-13]],
  [[72,54],[96,53],[124,51]],
  [[-45,125],[-79,126],[-100,105],[-104,83]],
  [[58,110],[95,102],[100,73]],
  [[123,-52],[110,-43],[108,-13],[96,-4]],
  [[-126,-44],[-125,-87],[-99,-120],[-65,-128],[-48,-122]],
  [[123,-52],[124,-104],[97,-117],[68,-102]],
]
const segments = [...roads,...streets].flatMap((road,index) => road.slice(1).map(([x,z], i) => {
  const [a,b] = road[i], dx = x-a, dz = z-b
  return {a,b,dx,dz,q:1/(dx*dx+dz*dz),widthFactor:index<roads.length?1:2}
}))

// Ground, grass and radar need only the first six metres of the distance field.
// Index the segment bounds once instead of scanning the whole network per sample.
const roadTiles=new Map<number,typeof segments>()
const roadCell=(coord:number)=>Math.floor(coord/16)
const tileIndex=(col:number,row:number)=>col+row*32
const reach=6
for(const s of segments){
  const left=roadCell(min(s.a,s.a+s.dx)-reach), right=roadCell(max(s.a,s.a+s.dx)+reach)
  const top=roadCell(min(s.b,s.b+s.dz)-reach), bottom=roadCell(max(s.b,s.b+s.dz)+reach)
  for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
    const index=tileIndex(col,row), tile=roadTiles.get(index)
    if(tile)tile.push(s)
    else roadTiles.set(index,[s])
  }
}
function roadSample(x:number,z:number,angle=false) {
  const nearby=angle?segments:roadTiles.get(tileIndex(roadCell(x),roadCell(z)))
  if(!nearby)return reach
  let d=angle?Infinity:reach*reach, dx=0, dz=0
  for (const s of nearby) {
    const a=x-s.a, b=z-s.b
    const t = clamp((a*s.dx+b*s.dz)*s.q,0,1)
    const u=a-t*s.dx, v=b-t*s.dz
    const sq=(u*u+v*v)*(angle?1:s.widthFactor)
    if(sq<d){d=sq;dx=-u;dz=-v}
  }
  return angle?Math.atan2(dx,dz):sqrt(d)
}
export const trail=(x:number,z:number)=>roadSample(x,z)
export function blockYaw(x:number,z:number) {
  // Turn the entrance of the arrival greenhouse toward the ridge junction.
  if(x>5&&x<17&&z>75&&z<87)return Math.atan2(-x,88-z)
  return roadSample(x,z,true)
}
export const landmarkYaw=(p:{x:number})=>-.18*sin(p.x)
export const doors=entrances(lots,p=>blockYaw(p.x,p.z)).concat(entrances(sites,landmarkYaw))

export const extent = 172
const size = 240
const pitch = 2*extent/size
const heights = new Float32Array((size+1)*(size+1))
for (let j=0, i=0; j<=size; j++) {
  for (let k=0; k<=size; k++,i++) {
    const x=k*pitch-extent, z=j*pitch-extent
    let h=elevation(x,z)
    for (const s of sites) {
      const d=(x-s.x)**2+(z-s.z)**2
      if (d<(s.radius+4)**2) h=T.MathUtils.lerp(elevation(s.x,s.z),h,smoothstep(sqrt(d),s.radius,s.radius+4))
    }
    heights[i]=h
  }
}
// Flatten just the foundation and feather it into the original slope.
// Roads and travel anchors keep their previous elevation.
for(const lot of lots){
  const pad=lot.radius+2.4
  const y=elevation(lot.x,lot.z)
  for(let j=Math.ceil((lot.z-pad+extent)/pitch);j<=(lot.z+pad+extent)/pitch;j++){
    for(let i=Math.ceil((lot.x-pad+extent)/pitch);i<=(lot.x+pad+extent)/pitch;i++){
      const d=Math.hypot(i*pitch-extent-lot.x,j*pitch-extent-lot.z)
      const index=j*(size+1)+i
      if(d<pad) heights[index]=T.MathUtils.lerp(y,heights[index],smoothstep(d,lot.radius-.25,pad))
    }
  }
}
export function height(x: number,z: number) {
  const fx=clamp((x+extent)/pitch,0,size-.001),fz=clamp((z+extent)/pitch,0,size-.001)
  const i=Math.floor(fx),j=Math.floor(fz),k=j*(size+1)+i
  const u=fx-i,v=fz-j
  return u+v<1 ? heights[k]*(1-u-v)+heights[k+1]*u+heights[k+size+1]*v
    : heights[k+size+2]*(u+v-1)+heights[k+1]*(1-v)+heights[k+size+1]*(1-u)
}
export const floor = (x:number,z:number)=>max(height(x,z),-.14)

// Keep the construction footprint, ramp and the three approach points clear.
// Apply this mask only after generating each candidate so distant scenery stays fixed.
function reserved(x:number,z:number,r:number) {
  if (onLot(x,z,r+.3)) return true
  if (x > 1-r && x < 18+r && z > 109-r && z < 119+r) return true
  if (x > 110-r && x < 122+r && z > -27-r && z < -15+r) return true
  if (x > 6-r && x < 18+r && z > 5-r && z < 15+r) return true
  if (x > 1-r && x < 6+r && z > 8.8-r && z < 11.2+r) return true
  for (const site of baseSites) if ((x-site.x)**2+(z-site.z)**2 < (1.2+r)**2) return true
  return false
}

// The same direction drives the disc, direct light, reflections and shadows.
const sunRay = new T.Vector3(-.91,.68,.28).normalize()
const sunPower = 3.4
// Illumination is driven by the saved habitat clock, independently of wind animation.
function lighting(scene:T.Scene) {
  const phases = [
    { light:.96, sun:0xffdfa9, sky:0xbcd9ff, ground:0xb8a39c, haze:0xabc3dd, density:.0034, dome:0xffe9e0, water:0x4abccc, foliage:0xffedce },
    { light:1, sun:0xfff1d6, sky:0xc3e1ff, ground:0xbbaea6, haze:0x96bfe5, density:.0032, dome:0xffffff, water:0x389caa, foliage:0xfffaed },
    { light:.71, sun:0xffa869, sky:0xbcc9fa, ground:0xca9585, haze:0xe5a499, density:.0041, dome:0xffaf9d, water:0x567a99, foliage:0xf4ba98 },
    { light:.32, sun:0xa5caff, sky:0x9cb7f0, ground:0x766c9c, haze:0x39486f, density:.005, dome:0x6673a0, water:0x14436b, foliage:0x6881b4 },
  ]
  const fog = new T.FogExp2(phases[0].haze)
  const fill = new T.HemisphereLight()
  const key = new T.DirectionalLight()
  key.castShadow=true
  key.position.copy(sunRay).multiplyScalar(100)
  Object.assign(key.shadow.camera,{left:-21,right:21,top:21,bottom:-21,near:48,far:142})
  key.shadow.camera.updateProjectionMatrix()
  const resolution=matchMedia('(pointer: coarse)').matches ? 768 : 1280
  key.shadow.mapSize.set(resolution,resolution)
  key.shadow.bias=-.00012
  key.shadow.normalBias=.022
  key.shadow.radius=1.25
  key.shadow.autoUpdate=false
  scene.add(fill,key,key.target)
  scene.fog=fog
  scene.background=fog.color
  const dome=new T.Color(), water=new T.Color(), foliage=new T.Color()
  const destination=new T.Color()
  function blend(color:T.Color,a:number,b:number,t:number) {
    color.setHex(a).lerp(destination.setHex(b),t)
  }
  let previous=-1
  function update(seconds:number) {
    const phase=Math.floor(seconds/240)%4
    const t=smoothstep(seconds%240,210,240)
    if (phase+t===previous) return
    previous=phase+t
    const a=phases[phase], b=phases[(phase+1)%4]
    const strength=T.MathUtils.lerp(a.light,b.light,t)
    key.intensity=sunPower*strength
    fill.intensity=1.15*strength
    scene.environmentIntensity=.51*strength
    fog.density=T.MathUtils.lerp(a.density,b.density,t)
    blend(key.color,a.sun,b.sun,t)
    blend(fill.color,a.sky,b.sky,t)
    blend(fill.groundColor,a.ground,b.ground,t)
    blend(fog.color,a.haze,b.haze,t)
    blend(dome,a.dome,b.dome,t)
    blend(water,a.water,b.water,t)
    blend(foliage,a.foliage,b.foliage,t)
  }
  update(0)
  return { update, key, dome, water, foliage, haze:fog.color }
}

type Lighting = ReturnType<typeof lighting>
type Clock = { value:number }

// Convert a relief height in metres to a view-space slope. Taking the
// derivatives after layering keeps every scale on the same physical surface.
const surfaceRelief=`
  #include <normal_fragment_maps>
  vec3 surfaceX=-dFdx(vViewPosition),surfaceY=-dFdy(vViewPosition);
  vec3 acrossX=cross(surfaceY,normal),acrossY=cross(normal,surfaceX);
  float area=dot(surfaceX,acrossX);
  vec3 slope=(dFdx(relief)*acrossX+dFdy(relief)*acrossY)*sign(area)/max(abs(area),1.e-7);
  normal=normalize(normal-slope*inversesqrt(max(1.,dot(slope,slope)*1.4)));
`

const soilLayers=`
  #include <color_fragment>
  vec2 ground=soilPosition.xz;
  // Rotate the detail layers independently to break up the mineral repeat.
  float deposit=(texture2D(soil,ground*.033).g-.62)*soilStrength;
  float grit=(texture2D(soil,mat2(.128,.096,-.096,.128)*ground).g-.62)*soilStrength;
  float dust=(texture2D(soil,mat2(-.42,.56,-.56,-.42)*ground).g-.62)*soilStrength;
  float closeDetail=1.-smoothstep(13.,34.,length(vViewPosition));
  float distanceToRoad=max(length(road.xy),road.z-.72);
  float verge=distanceToRoad+clamp(deposit*3.8+grit*2.5,-.52,.52);
  float lane=1.-smoothstep(1.21,2.22,verge);
  float furrow=abs(distanceToRoad-.81+.4*deposit+.16*grit);
  float rut=(1.-smoothstep(.058,.21,furrow))*lane;
  float bank=(1.-smoothstep(.032,.128,abs(furrow-.235)))*lane;
  float wet=1.-smoothstep(.06,.68,soilPosition.y+deposit*1.4);
  vec3 ochre=mix(vec3(.34,.225,.139),vec3(.59,.455,.303),clamp(.6+deposit*5.+grit*2.,0.,1.));
  vec3 meadow=diffuseColor.rgb*mix(vec3(.71,.82,.73),vec3(1.32,1.13,.85),smoothstep(-.07,.07,deposit));
  vec3 bed=mix(meadow,ochre,lane);

  // Sparse, offset elliptical chips. A narrow occlusion ring around the foot
  // and a convex height profile keep gravel legible at grazing sun angles.
  vec2 cell=ground*5.6;
  vec3 seed=fract(floor(cell).xyx*vec3(.1031,.1030,.0973));
  seed+=dot(seed,seed.yzx+33.33);
  seed=fract((seed.xxy+seed.yzz)*seed.zyx);
  vec2 chip=(fract(cell)-.5-(seed.xy-.5)*.47)*vec2(1.+.7*seed.y,1.+.8*seed.x);
  float radius=.062+.19*seed.z;
  float r2=dot(chip,chip)/(radius*radius);
  float chips=closeDetail*smoothstep(.14,.58,seed.z)*(1.-.82*rut)*(.38+.62*lane);
  float top=(1.-smoothstep(.42,1.03,r2))*chips;
  float contact=(1.-smoothstep(.56,2.34,r2))*chips;
  bed*=clamp(1.+deposit*2.2+grit*4.6+dust*3.7,.26,1.81);
  bed*=1.-.30*rut+.096*bank-.41*contact;
  bed=mix(bed,mix(vec3(.112,.094,.088),vec3(.53,.483,.39),seed.x),top);
  diffuseColor.rgb=bed*road.w*(1.-wet*.45);
  float relief=deposit*.145+grit*.072+dust*.022-.022*rut+.006*bank
    +max(0.,1.-r2)*chips*radius*.061;
`

function terrain(scene:T.Scene, shades: Circle[], soil:{value:T.Texture|null}, loader:T.TextureLoader) {
  const geometry=new T.PlaneGeometry(extent*2,extent*2,size,size).rotateX(-Math.PI/2)
  const pos=geometry.getAttribute('position')
  const random=rng(102)
  const colors=new Uint8Array(3*pos.count)
  const wear=new Int8Array(4*pos.count)
  const meadow=new T.Color(0x819345), verdant=new T.Color(0x356343), gold=new T.Color(0xbca459)
  const cliff=new T.Color(0x777e86), sand=new T.Color(0xc3ac86), shore=new T.Color(0x767e69)
  const c=new T.Color()
  for (let i=0;i<pos.count;i++) {
    const x=pos.getX(i),z=pos.getZ(i),h=heights[i]
    pos.setY(i,h)
    const distance=trail(x,z)
    // An unsigned distance alone blurs across the road centreline. Store
    // the vector from each road to the vertex, plus a fallback at junctions.
    const distanceByte=min(127,Math.round(distance*127/4))
    if(distance<4) {
      const dx=trail(x+.018,z)-distance, dz=trail(x,z+.018)-distance
      const scale=distanceByte/max(.00001,sqrt(dx*dx+dz*dz))
      wear[i*4]=Math.round(dx*scale)
      wear[i*4+1]=Math.round(dz*scale)
    }
    wear[i*4+2]=distanceByte
    wear[i*4+3]=Math.round(109+random()*18)
    const g=sin(.17*x+.1*z)*cos(.12*z)+.32*cos(.93*x+.25*z)+.25*random()
    c.copy(meadow).lerp(verdant,smoothstep(g,-.6,.84)).lerp(gold,smoothstep(-g,.55,1.4))
    c.lerp(cliff,smoothstep(Math.abs(height(x-1,z)-h)+Math.abs(height(x,z+1)-h),1.25,2))
    c.lerp(sand,1-smoothstep(h,.08,.86))
    c.lerp(shore,1-smoothstep(h,-.45,.28))
    c.multiplyScalar(255).toArray(colors,i*3)
  }
  // Keep ambient contact independent from the road and shoreline blends.
  for (const s of shades) {
    const left=max(0,Math.floor((s.x-s.r+extent)/pitch))
    const right=min(size,Math.ceil((s.x+s.r+extent)/pitch))
    const top=max(0,Math.floor((s.z-s.r+extent)/pitch))
    const bottom=min(size,Math.ceil((s.z+s.r+extent)/pitch))
    const radius2=s.r*s.r
    for(let row=top;row<=bottom;row++){
      const start=row*(size+1)
      const dz2=(pos.getZ(start)-s.z)**2
      for(let i=start+left;i<=start+right;i++){
        const d=((pos.getX(i)-s.x)**2+dz2)/radius2
        if(d<1)wear[i*4+3]=max(32,Math.round(wear[i*4+3]*(.56+.44*d)))
      }
    }
  }
  geometry.deleteAttribute('uv')
  geometry.setAttribute('wear',new T.BufferAttribute(wear,4,true))
  geometry.setAttribute('color',new T.BufferAttribute(colors,3,true))
  geometry.computeVertexNormals()
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.87})
  const strength={value:0}
  let disposed=false
  material.addEventListener('dispose',()=>{disposed=true; soil.value?.dispose()})
  loader.load('/art/regolith.webp',map=>{
    if(disposed){ map.dispose(); return }
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.anisotropy=4
    soil.value=map
    strength.value=1
  })
  material.onBeforeCompile=program=>{
    program.uniforms.soil=soil
    program.uniforms.soilStrength=strength
    const vary='varying vec3 soilPosition; varying vec4 road;\n'
    program.vertexShader=vary+'attribute vec4 wear;\n'+program.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsoilPosition=position;road=vec4(wear.xyz*4.,wear.w);')
    program.fragmentShader=vary+'uniform sampler2D soil; uniform float soilStrength;\n'+program.fragmentShader
      .replace('#include <color_fragment>',soilLayers)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor-grit*1.3-.16*rut-.48*wet-.18*top,.23,.98);`)
      .replace('#include <normal_fragment_maps>',surfaceRelief)
  }
  // Reuse position, colour and normal buffers across patches. Only the indices are local.
  const width=40
  const patches:{mesh:T.Mesh,near:number,far:number}[]=[]
  // Halve the sampling rate only inside distant tiles. Boundary samples
  // remain identical so changing LOD never opens cracks between neighbours.
  function coarse(out:Uint16Array,start:number,x:number,z:number){
    let n=start
    const stride=size+1
    function edge(a:number,b:number,middle:number,split:boolean){
      out[n++]=middle;out[n++]=a
      if(split){
        out[n++]=(a+b)/2
        out[n++]=middle;out[n++]=(a+b)/2
      }
      out[n++]=b
    }
    for(let j=0;j<width;j+=2)for(let i=0;i<width;i+=2){
      const a=(z+j)*stride+x+i, b=a+stride*2,c=b+2,d=a+2
      if(i&&j&&i<width-2&&j<width-2){
        out[n++]=a;out[n++]=b;out[n++]=d
        out[n++]=b;out[n++]=c;out[n++]=d
      }else{
        const center=a+stride+1
        edge(a,b,center,i===0)
        edge(b,c,center,j===width-2)
        edge(c,d,center,i===width-2)
        edge(d,a,center,j===0)
      }
    }
    return n-start
  }
  for(let z=0;z<size;z+=width) for(let x=0;x<size;x+=width) {
    const tile=new T.BufferGeometry()
    for(const name of Object.keys(geometry.attributes))tile.setAttribute(name,geometry.getAttribute(name))
    const full=width*width*6
    const indices=new Uint16Array(full+full/4+(width*2-4)*6+width*6)
    let offset=0
    for(let row=z;row<z+width;row++){
      const from=(row*size+x)*6
      indices.set(geometry.index!.array.subarray(from,from+width*6),offset)
      offset+=width*6
    }
    const far=coarse(indices,full,x,z)
    tile.setIndex(new T.BufferAttribute(indices,1))
    tile.setDrawRange(0,full)
    tile.boundingSphere=new T.Sphere(new T.Vector3((x+width*.5)*pitch-extent,10,(z+width*.5)*pitch-extent),44)
    const patch=new T.Mesh(tile,material)
    patch.receiveShadow=true
    patch.renderOrder=1
    patches.push({mesh:patch,near:full,far})
    scene.add(patch)
  }
  let px=Infinity,pz=Infinity
  function update(camera:T.Camera){
    const {x,z}=camera.position
    if((px-x)**2+(pz-z)**2<4)return
    px=x;pz=z
    for(const p of patches){
      const geo=p.mesh.geometry,center=geo.boundingSphere!.center
      const far=(center.x-x)**2+(center.z-z)**2>86**2
      geo.setDrawRange(far?p.near:0,far?p.far:p.near)
    }
  }
  return {update,bed:pos}
}

function mountainRange(scene:T.Scene, soil:{value:T.Texture|null}) {
  const random=rng(402)
  const n=612, elevations=[-10,14,32,53,73,93]
  const colors:number[]=[],vertices:number[]=[],indices:number[]=[]
  const c=new T.Color(), ice=new T.Color(0xc5d2dc), slate=new T.Color(0x475363), rock=new T.Color(0x857970)
  for(let row=0;row<elevations.length;row++) {
    for(let i=0;i<n;i++) {
      const a=i/n*Math.PI*2
      const peak= .52+.29*cos(11*a+1.3)+.13*sin(27*a)+.09*cos(52*a)
      const h=elevations[row]*peak+random()*(row+2)+sin(a*127)*row*.7+sin(a*217)*row*.34
      const r=185+row*18+random()*13+sin(9*a+row*.7)*15
      vertices.push(sin(a)*r,h,-cos(a)*r)
      c.copy(slate).lerp(rock,random()).lerp(ice,smoothstep(h+random()*18,57,88)*.33)
      c.multiplyScalar(.74+random()*.32).toArray(colors,colors.length)
      if(row) {
        const k=i+row*n, b=(i+1)%n+row*n
        indices.push(k-n,k,b,b,b-n,k-n)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const stone=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  stone.onBeforeCompile=p=>{
    p.uniforms.rockGrain=soil
    p.vertexShader='varying vec3 ridge;\n'+p.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nridge=position;')
    p.fragmentShader='varying vec3 ridge; uniform sampler2D rockGrain;\n'+p.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 coord=ridge.xz*.011+vec2(.006,.003)*ridge.y;
      float rock=texture2D(rockGrain,coord).g-.62;
      float cracks=texture2D(rockGrain,coord*vec2(2.8,.76)+.086*rock).g-.62;
      float shelf=abs(dot(normalize(vNormal),viewMatrix[1].xyz));
      float frost=ridge.y+25.*shelf+rock*96.+cracks*51.+sin(ridge.x*.21)*4.;
      float snow=smoothstep(69.,83.,frost)*smoothstep(.22,.59,shelf+rock);
      float relief=(rock*1.86+cracks*.83)*(1.-.72*snow);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.83,.93),snow)*clamp(.91+rock*4.+cracks*3.,.31,1.23);
    `).replace('#include <normal_fragment_maps>',surfaceRelief)
  }
  scene.add(new T.Mesh(geo,stone))
}

async function skyDome(scene:T.Scene,light:Lighting) {
  const map=await new T.TextureLoader().loadAsync('/art/orbit.webp')
  map.colorSpace=T.SRGBColorSpace
  const shape=new T.SphereGeometry(560,112,46)
  const p=shape.getAttribute('position'),uv=shape.getAttribute('uv')
  const wrap=new Float32Array(p.count*3)
  for(let i=0;i<p.count;i++){
    const angle=Math.atan2(p.getX(i),-p.getZ(i))
    const lat=Math.asin(clamp(p.getY(i)/560,-1,1))
    const u=angle<.25?.5+angle*.56:.64+(angle-.25)*1.035
    uv.setXY(i,clamp(u,.002,.998),clamp(.088+lat/.443,.003,.998))
    wrap[3*i]=.28+.27*cos(3*angle+.4)
    wrap[3*i+1]=Math.max(smoothstep(-angle,.69,.88),smoothstep(angle,.565,.72))
    wrap[3*i+2]=smoothstep(lat,.322,.414)
  }
  shape.setAttribute('skyWrap',new T.BufferAttribute(wrap,3))
  const material=new T.MeshBasicMaterial({map,side:T.BackSide,fog:false,depthWrite:false})
  material.color=light.dome
  material.onBeforeCompile=program=>{
    program.uniforms.haze={value:light.haze}
    program.uniforms.sunRay={value:sunRay}
    program.uniforms.sunTint={value:light.key.color}
    program.vertexShader='attribute vec3 skyWrap; varying vec3 edge, skyRay;\n'+program.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nedge=skyWrap; skyRay=position;')
    program.fragmentShader='varying vec3 edge, skyRay; uniform vec3 haze,sunRay,sunTint;\n'+program.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec3 projection=mix(sampledDiffuseColor.rgb,texture2D(map,vec2(edge.x,vMapUv.y)).rgb,edge.y);
      projection=mix(projection,vec3(.007,.025,.115),edge.z);
      vec3 ray=normalize(skyRay);
      float scatter=max(dot(ray,sunRay),0.);
      float horizon=1.-smoothstep(.015,.295,ray.y);
      float dusk=max(0.,haze.r-haze.b);
      vec3 rim=projection*projection*max(0.,.55-diffuse.r)*.36;
      float day=smoothstep(.12,.7,diffuse.r);
      float luma=dot(projection,vec3(.2126,.7152,.0722));
      projection=mix(projection,vec3(luma),.185);
      vec3 air=mix(haze, sunTint*1.8, day*pow(scatter,4.)*.68);
      vec3 radiance=mix(projection*diffuse*1.2+rim,air,horizon*(.41+.4*dusk));
      // Separate the wider atmospheric lobe from the sharp solar disc.
      float corona=.45*pow(scatter,7.)+1.6*pow(scatter,48.)+5.*pow(scatter,440.);
      radiance+=day*sunTint*(corona+14.*smoothstep(.99978,.99993,scatter));
      // A darker lower hemisphere supplies the ground bounce in reflections.
      diffuseColor.rgb=mix(vec3(.115,.105,.08)*diffuse,radiance,smoothstep(-.18,.005,ray.y));
    `)
  }
  const sky=new T.Mesh(shape,material)
  sky.renderOrder=10
  scene.add(sky)
  return sky
}

export async function landscape(scene:T.Scene) {
  const light=lighting(scene)
  const skyReady=skyDome(scene,light)
  // An unfocused iframe draws only once. Load the ground and foliage in
  // parallel with the sky so that first frame already has surface detail.
  const manager=new T.LoadingManager()
  const surfacesReady=new Promise<void>(resolve=>{manager.onLoad=resolve})
  const loader=new T.TextureLoader(manager)
  const obstacles:Circle[]=[], shades:Circle[]=[]
  const structures=new Map<string,T.Group>()
  for (const p of sites) {
    let shape=structures.get(p.model)
    if (!shape) {
      shape=createFacility(p.model as Parameters<typeof createFacility>[0])
      structures.set(p.model,shape)
    }
    const model=shape.clone()
    model.position.set(p.x,height(p.x,p.z),p.z)
    model.rotation.y=landmarkYaw(p)
    scene.add(model)
    obstacles.push({x:p.x,z:p.z,r:p.radius+.35})
    shades.push({x:p.x+1,z:p.z-1,r:p.radius*1.87})
  }
  const colony=createColony(scene,height,blockYaw)
  for(const p of lots){
    obstacles.push({x:p.x,z:p.z,r:p.radius+.3})
    shades.push({x:p.x+1,z:p.z-1,r:p.radius*1.75})
  }
  const clock={value:0}
  const soil={value:null as T.Texture|null}
  mountainRange(scene,soil)
  scatter(scene,obstacles,shades,clock,light,soil,loader)
  const terrainLevel=terrain(scene,shades,soil,loader)
  const [sky]=await Promise.all([skyReady,surfacesReady])
  const water=createWater(scene,terrainLevel.bed,size,extent,clock,light,sky.material.map!)
  const wind=grass(scene,light,clock)
  return {obstacles, water, sky, key:light.key, update(camera:T.Camera,time:number,seconds:number) {
    light.update(seconds)
    colony(camera,light.key.intensity*(2.27/sunPower))
    sky.position.copy(camera.position)
    clock.value=time
    terrainLevel.update(camera)
    wind.step(camera)
  }}
}

// One wind field keeps the flower heads, tufts and canopy moving together.
const breeze=`
  uniform float habitatTime;
  float wind(vec2 p) {
    return sin(habitatTime*1.9+dot(p,vec2(.84,.49)))+
        .38*sin(habitatTime*1.13+dot(p,vec2(.26,-.41)));
  }
`
function sway(material:T.Material,clock:Clock,amplitude:number) {
  material.onBeforeCompile=program=>{
    program.uniforms.habitatTime=clock
    program.vertexShader=breeze+program.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.x+=${amplitude}*wind(instanceMatrix[3].xz);
    `)
  }
  material.customProgramCacheKey=()=>String(amplitude)
}

function scatter(scene:T.Scene,obstacles:Circle[],shades:Circle[],clock:Clock,light:Lighting,soil:{value:T.Texture|null},loader:T.TextureLoader) {
  const random=rng(3461)
  const dummy=new T.Object3D()
  const bark=new T.MeshStandardMaterial({roughness:.91})
  // Intersecting, slightly curved sprays. Each branch keeps its orientation
  // when the camera rotates. Vertex colour carries the dome cultivar tint.
  const leafShape=new T.PlaneGeometry(2.55,2.58,3,2)
  const pos=leafShape.getAttribute('position')
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i),y=pos.getY(i)
    pos.setXYZ(i,x,y-.18*x*x,.56-.34*x*x-.19*y*y)
  }
  leafShape.computeVertexNormals()
  const map=loader.load('/art/bough.webp')
  map.colorSpace=T.SRGBColorSpace
  const canopy=new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.34,alphaToCoverage:true})
  canopy.addEventListener('dispose',()=>map.dispose())
  canopy.onBeforeCompile=program=>{
    program.uniforms.habitatTime=clock
    program.uniforms.leafTint={value:light.foliage}
    program.vertexShader=breeze+program.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.x+=.036*wind(instanceMatrix[3].xz)*(.7+position.y*.45);
    `)
    program.fragmentShader='uniform vec3 leafTint;\n'+program.fragmentShader.replace('#include <map_fragment>',`
      vec4 sprig=texture2D(map,vMapUv);
      float luminance=dot(sprig.rgb,vec3(.22,.68,.1));
      float tip=smoothstep(.02,.86,vMapUv.y);
      diffuseColor*=vec4(mix(vec3(luminance),sprig.rgb,.13)*(3.3+2.4*tip),sprig.a);
    `).replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      // Leaf clusters face the sky even when the camera sees a spray from below.
      normal=normalize(normal*.57+viewMatrix[1].xyz*.86);
      totalEmissiveRadiance+=leafTint*diffuseColor.rgb*(.06+.14*tip);
    `)
  }
  const treeShape=new T.CylinderGeometry(.34,1,1,10,4)
  const wood=treeShape.getAttribute('position')
  for(let i=0;i<wood.count;i++) {
    const x=wood.getX(i),z=wood.getZ(i),t=wood.getY(i)+.5
    const flare=1+.29*exp(-t*12)+.074*cos(Math.atan2(z,x)*5+t*2)
    wood.setXYZ(i,x*flare+.14*sin(t*6),t-.5,z*flare)
  }
  treeShape.computeVertexNormals()
  // Sample the existing mineral texture along the grain of the trunk.
  bark.onBeforeCompile=program=>{
    program.uniforms.bark=soil
    program.vertexShader='varying vec2 wood;\n'+program.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nwood=uv;')
    program.fragmentShader='varying vec2 wood; uniform sampler2D bark;\n'+program.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float ridge=texture2D(bark,wood*vec2(2.,.35)).g-.62;
      float crack=texture2D(bark,wood*vec2(4.,.86)+ridge*.06).g-.62;
      float groove=abs(sin(wood.x*69.115+sin(wood.y*11.)+ridge*4.));
      float relief=.031*ridge+.018*crack+.008*groove;
      diffuseColor.rgb*=clamp(.62+4.2*ridge+2.4*crack+.54*groove,.32,1.72)*(.59+.65*wood.y);
    `).replace('#include <normal_fragment_maps>',surfaceRelief)
  }
  const stoneShape=new T.IcosahedronGeometry(1,1)
  const stonePoints=stoneShape.getAttribute('position')
  for(let i=0;i<stonePoints.count;i++){
    const x=stonePoints.getX(i),y=stonePoints.getY(i),z=stonePoints.getZ(i)
    const k=1+.135*sin(7*x-4*z+y)+.084*cos(z*15+y*4)
    stonePoints.setXYZ(i,k*x+.14*y,min(.76+.09*x,y*k),k*z+.11*x*y)
  }
  stoneShape.computeVertexNormals()
  const normals=stoneShape.getAttribute('normal')
  for(let i=0;i<stonePoints.count;i++){
    normals.setXYZ(i,normals.getX(i)+stonePoints.getX(i)*.86,
      normals.getY(i)+stonePoints.getY(i)*.86,normals.getZ(i)+stonePoints.getZ(i)*.86)
  }
  stoneShape.normalizeNormals()
  const mineral=new T.MeshStandardMaterial({roughness:.78})
  mineral.onBeforeCompile=program=>{
    program.uniforms.rockGrain=soil
    const vary='varying vec4 surfacePos;\n'
    program.vertexShader=vary+program.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsurfacePos=vec4((instanceMatrix*vec4(position,1.)).xyz,position.y);')
    program.fragmentShader=vary+'uniform sampler2D rockGrain;\n'+program.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      // World-scale triplanar grain keeps the vertical faces as sharp as the tops.
      vec3 q=surfacePos.xyz;
      vec3 weights=abs(transformDirectionByInverseViewMatrix(vNormal,viewMatrix));
      weights*=weights;
      vec3 grain=vec3(texture2D(rockGrain,q.yz*.34).g,texture2D(rockGrain,q.xz*.34).g,texture2D(rockGrain,q.xy*.34).g);
      float g=dot(grain,weights)-.62;
      float seam=texture2D(rockGrain,q.xz*.037+q.y*vec2(.12,.29)).g-.62;
      float layer=sin(q.y*18.+q.x*3.1+q.z*1.86+seam*8.+g*3.);
      float fissure=1.-smoothstep(.012,.19,abs(layer+.65));
      float relief=.063*g+.12*seam+.006*layer-.009*fissure;
      vec3 oxide=mix(vec3(.68,.74,.83),vec3(1.23,.99,.78),smoothstep(-.072,.063,seam));
      diffuseColor.rgb*=oxide*clamp(.87+.43*surfacePos.w+5.2*g+2.2*seam-.31*fissure,.19,1.65);
    `).replace('#include <normal_fragment_maps>',surfaceRelief)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+g+seam*2.+.08*fissure,.46,.96);`)
  }
  const jewelShape=new T.OctahedronGeometry(1)
  let omitted=false
  // Partition static scatter data once. Frustum culling can now drop entire
  // groves behind the camera. No per-frame instance sorting or buffer uploads.
  const divide: (()=>void)[]=[]
  function batch(shape:T.BufferGeometry,capacity:number,material:T.Material,plantedSlots=0) {
    const mesh=new T.InstancedMesh(shape,material,capacity+plantedSlots)
    mesh.count=0
    const c=new T.Color()
    let generated=0
    divide.push(()=>{
      const cells=shape===stoneShape?6:4
      const counts=new Uint16Array(cells*cells)
      const keys=new Uint8Array(mesh.count)
      const chunks:T.InstancedMesh[]=[]
      const matrix=new T.Matrix4()
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix)
        const col=clamp(Math.floor((matrix.elements[12]+160)*cells/320),0,cells-1)
        const row=clamp(Math.floor((matrix.elements[14]+160)*cells/320),0,cells-1)
        keys[i]=col+cells*row
        counts[keys[i]]++
      }
      for(let i=0;i<counts.length;i++){
        if(!counts[i])continue
        const chunk=chunks[i]=new T.InstancedMesh(shape,material,counts[i])
        chunk.count=0
        chunk.castShadow=shape!==jewelShape
        chunk.receiveShadow=true
        if(shape===leafShape)chunk.renderOrder=2
        scene.add(chunk)
      }
      for(let i=0;i<mesh.count;i++){
        const chunk=chunks[keys[i]]
        mesh.getMatrixAt(i,matrix)
        mesh.getColorAt(i,c)
        chunk.setMatrixAt(chunk.count,matrix)
        chunk.setColorAt(chunk.count++,c)
      }
      mesh.dispose()
    })
    return (x:number,y:number,z:number,w:number,h:number,d:number,color:number,roll=0,lean=0,planted=false)=>{
      if(planted ? plantedSlots--<=0 : generated++>=capacity)return
      const rotation=random()*6.28
      if(!planted && (omitted || reserved(x,z,max(w,d))))return
      dummy.position.set(x,y,z)
      dummy.scale.set(w,h,d)
      if(shape===leafShape)dummy.rotation.set(.55*sin(rotation*3),rotation,.52*cos(rotation*2),'YXZ')
      else dummy.rotation.set(lean,rotation,roll,'ZXY')
      dummy.updateMatrix()
      mesh.setMatrixAt(mesh.count,dummy.matrix)
      mesh.setColorAt(mesh.count++,c.setHex(color))
    }
  }
  const terraces=lots.filter(p=>p.model==='terrace')
  const leaf=batch(leafShape,5200,canopy,terraces.length*terraceBeds.length*14)
  const timber=batch(treeShape,730,bark)
  const rock=batch(stoneShape,1450+segments.length*8,mineral)
  const gem=batch(jewelShape,950,new T.MeshStandardMaterial({roughness:.18,metalness:.14,emissive:0x063b50}))
  const trees=[[0x427445,0x578642,0x80a646,0xb7c667],[0x993b54,0xbd6174,0xf49ba2,0xffc6b3],[0x235452,0x31786d,0x588e73,0x83aa7e]]
  function blocksApproach(x:number,z:number,r:number){
    return reserved(x,z,r)||blocksFieldWork(x,z,r+1.8)||
      doors.some(p=>(p.x-x)**2+(p.z-z)**2<(p.radius+r)**2)
  }
  function tree(x:number,z:number,k:number,type:number) {
    const y=height(x,z), colors=trees[type]
    omitted=blocksApproach(x,z,.32*k+.28)
    const turn=(random()-.5)*.48
    timber(x,y+1.9*k,z,.37*k,4.9*k,.37*k,0x533e31,turn)
    const top=x-2*turn*k
    for(let j=0;j<5;j++) {
      const a=1.257*j+turn*3
      const vx=cos(a),vz=sin(a), radius=(1.25+random()*.97)*k
      const bx=top+radius*vx,bz=z+radius*vz,by=y+(3.95+random()*1.3)*k
      const width=(1.4+random()*.8)*k
      timber(top+vx*.75*k,y+3.35*k,z+vz*.75*k,.19*k,2.7*k,.19*k,0x67533d,-vx*.77,vz*.77)
      leaf(bx,by,bz,width,1.13*k,width*.92,colors[j%2])
      leaf(bx+.13*k,by+.66*k,bz,width*.95,1.05*k,width,colors[2])
      leaf(bx-.5*k,by+1.06*k,bz+.37*k,width*.62,.78*k,width*.76,colors[3])
      for(let t=0;t<5;t++) {
        const b=random()*6.28, w=k*(.3+random()*.54)
        leaf(bx+cos(b)*width*.88,by+.35*k+random()*.44*k,bz+sin(b)*width*.85,w,.45*w,w*.85,colors[1+Math.floor(random()*3)])
      }
    }
    leaf(top,y+5.6*k,z,2.15*k,1.55*k,2.1*k,colors[2])
    leaf(top-.38*k,y+6.31*k,z,1.81*k,1.22*k,1.72*k,colors[3])
    if(!omitted) {
      obstacles.push({x,z,r:.32*k+.28,canopy:type})
      shades.push({x:x+1.5*k,z:z-1,r:k*4.35})
    }
    omitted=false
  }
  tree(-8.6,82,1.33,1)
  tree(15.2,78,.87,0)
  tree(-16,69,.87,0)
  tree(9,97,1.5,0)
  const safe=(x:number,z:number,r:number)=> height(x,z)>.52 && trail(x,z)>r+1.75 &&
    !landmarks.some(p=>(p.x-x)**2+(p.z-z)**2<(r+(p.kind==='facility'?p.radius:1.8))**2)
  for(let i=0;i<115;i++) {
    const x=(random()-.5)*288,z=(random()-.5)*288
    if(!safe(x,z,3) || (Math.abs(x)<19 && z>40))continue
    tree(x,z,.64+random()*.97,Math.floor(random()*3))
  }
  const stones=[0x586370,0x959695,0x77858b,0xb1aa9b,0x62606b]
  for(let i=0;i<255;i++) {
    const x=(random()-.5)*315,z=(random()-.5)*315
    const size=.25+random()**3*3.7
    if(!safe(x,z,size) || (Math.abs(x)<9 && z>70 && z<101))continue
    // Keep the approach wide enough for the one-metre navigation grid.
    omitted=blocksApproach(x,z,size*.68)
    if(!omitted && size>1) {
      obstacles.push({x,z,r:size*.68})
      shades.push({x,z,r:size*1.5})
    }
    for(let n=0;n<5;n++) {
      const a=x+(random()-.5)*size*1.8, b=z+(random()-.5)*size*1.65
      const k=size*(n===0?1:.18+random()*.7)
      rock(a,height(a,b)-k*.16,b,k,k*(.52+random()),k*.84,stones[i%5],random()*.4)
    }
    omitted=false
  }
  function crystal(x:number,z:number,size:number) {
    for(let i=0;i<7;i++){
      const a=x+(random()-.5)*size,b=z+(random()-.5)*size
      const k=size*(i===0?1:.2+random()*.65)
      const h=height(a,b)
      const angle=(random()-.5)*.7
      omitted=reserved(a,b,.65*k)
      gem(a,h+.48*k,b,.25*k,1.3*k,.24*k,i%3===0?0x77faff:i%2?0x509fff:0x5be7e4,angle)
      rock(a,h,b,.35*k,.26*k,.31*k,0x566d98)
      omitted=false
    }
  }
  crystal(4.6,88,1.06)
  crystal(-5.2,86,.68)
  for(let i=0;i<69;i++) {
    const x=(random()-.5)*278,z=(random()-.5)*278
    if(safe(x,z,1))crystal(x,z,.5+random()*2.4)
  }
  for(let i=0;i<165;i++) {
    const a=random()*6.28, r=164+random()*51
    const x=cos(a)*r,z=sin(a)*r,h=5+random()**2*32
    rock(x,0,z,h*.8,h,h*.7,stones[i%5],random()*.2)
  }
  // Keep decoration last so it never changes the random stream
  // for interactive trees, crystals, or the navigation obstacle list.
  for(const s of segments) {
    for(let cluster=0;cluster<2;cluster++) {
      const t=random(),side=(cluster?1:-1)*(1.4+random()*.92)*sqrt(s.q/s.widthFactor)
      const x=s.a+t*s.dx-side*s.dz,z=s.b+t*s.dz+side*s.dx
      for(let j=0;j<4;j++) {
        const px=x+random()-.5,pz=z+random()-.5,k=.026+random()**2*.12
        const y=height(px,pz)
        if(y>.1)rock(px,y-k*.16,pz,k,k*.68,k*.89,stones[j],random()*.55)
      }
    }
  }
  // Place two sprays per planter in the existing canopy batches. Only these
  // authored locations can bypass the vegetation exclusion around buildings.
  for(const p of terraces) {
    const yaw=blockYaw(p.x,p.z), k=p.radius/5, dx=cos(yaw)*k, dz=sin(yaw)*k
    const base=height(p.x,p.z)
    for(const [y,z,half] of terraceBeds) {
      for(let i=-3;i<=3;i++) {
        const x=i*half/4, px=p.x+x*dx+z*dz, pz=p.z+z*dx-x*dz
        const py=base+(y+.71+.22*sin(i*8+z))*k
        const palette=trees[i%2 ? 0 : 2]
        leaf(px,py,pz,.39*k,.31*k,.3*k,palette[1],0,0,true)
        leaf(px,py+.1*k,pz,.32*k,.25*k,.3*k,palette[3],0,0,true)
      }
    }
  }
  for(const partition of divide)partition()
}

function grass(scene:T.Scene,light:Lighting,clock:Clock) {
  const random=rng(6210)
  const vertices:number[]=[],indices:number[]=[]
  // Three triangles give each blade a bend and a taper. The same vertices
  // form a single triangle per blade in the outer ring of meadow patches.
  const blades=8
  for(let i=0;i<blades;i++) {
    const a=i*2.4,x=sin(a),z=cos(a),n=i*5
    const r=.061+.019*i,h=.81+.16*cos(3*i),w=.027+.009*sin(i*4)
    vertices.push(
      x*r-z*w,0,z*r+x*w,x*r+z*w,0,z*r-x*w,
      x*r*1.32-z*w*.7,h*.65,z*r*1.32+x*w*.7,x*r*1.32+z*w*.7,h*.65,z*r*1.32-x*w*.7,
      x*r*1.98,h,z*r*1.98)
    indices.push(n,n+1,n+2,n+2,n+1,n+3,n+2,n+3,n+4)
  }
  const coarse=indices.length
  for(let n=0;n<20;n+=5)indices.push(n,n+1,n+4)
  const positions=new T.Float32BufferAttribute(vertices,3)
  const triangles=new T.Uint16BufferAttribute(indices,1)
  const material=new T.MeshLambertMaterial({side:T.DoubleSide})
  material.onBeforeCompile=program=>{
    program.uniforms.habitatTime=clock
    program.uniforms.foliage={value:light.foliage}
    program.vertexShader=breeze+'attribute vec4 tuft; varying vec3 bladeColor;\n'+program.vertexShader
      .replace('#include <beginnormal_vertex>',`
        float blade=position.y;
        float radius=length(cameraPosition.xz-tuft.xz);
        float size=abs(tuft.w)*(1.-smoothstep(22.,35.,radius));
        float angle=tuft.w*27.;
        vec2 axis=vec2(cos(angle),sin(angle));
        vec2 fan=mat2(axis,vec2(-axis.y,axis.x))*position.xz;
        float breeze=wind(tuft.xz);
        vec3 objectNormal=vec3(fan.x*2.2-.15*breeze,1.,fan.y*2.2);
      `).replace('#include <begin_vertex>',`
        vec3 transformed=tuft.xyz+vec3(fan.x,blade*size-.047,fan.y);
        transformed.x+=blade*blade*size*(.21+.29*breeze);
        transformed.z+=blade*size*breeze*.056;
        float dryness=.5+.5*sin(tuft.x*.36+tuft.z*.21+.47*axis.x);
        vec3 green=mix(vec3(.028,.119,.044),vec3(.235,.293,.066),dryness);
        vec3 tip=mix(green,vec3(.68,.51,.143),.21*dryness);
        bladeColor=mix(green*.23,tip*1.52,blade)*(.91+.23*axis.y);
      `)
    program.fragmentShader='uniform vec3 foliage; varying vec3 bladeColor;\n'+program.fragmentShader
      .replace('#include <color_fragment>',`
        diffuseColor.rgb*=bladeColor;
        totalEmissiveRadiance+=bladeColor*foliage*.11;
      `).replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;')
  }
  const petals=new T.BufferGeometry(), blossom=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  sway(blossom,clock,.54)
  const flowerVerts:number[]=[], petalColors:number[]=[]
  for(let j=0;j<5;j++){
    const a=j*Math.PI*.4
    flowerVerts.push(0,0,0,cos(a-.55),.3,sin(a-.55),1.22*cos(a),.82,1.22*sin(a),cos(a+.55),.3,sin(a+.55))
    petalColors.push(1,.53,.08,1,.96,.85,1,1,1,1,.96,.85)
  }
  petals.setAttribute('position',new T.Float32BufferAttribute(flowerVerts,3))
  petals.setAttribute('color',new T.Float32BufferAttribute(petalColors,3))
  petals.setIndex(Array.from({length:5},(_,j)=>[0,1,2,0,2,3].map(i=>i+4*j)).flat())
  petals.computeVertexNormals()
  const color=new T.Color(),dummy=new T.Object3D()

  const group=new T.Group()
  scene.add(group)
  const block=24
  const chunks:{x:number,z:number,mesh:T.Mesh,flowers:T.InstancedMesh}[]=[]
  const data=new Float32Array(2060*4),buds:number[]=[]
  for(let j=-6;j<6;j++) for(let k=-6;k<6;k++) {
    const a=k*block,b=j*block
    let used=0
    buds.length=0
    for(let i=0;i<2060;i++) {
      const x=a+random()*block, z=b+random()*block
      const y=height(x,z)
      if(y<.32 || trail(x,z)<1.45+random()*.9)continue
      const size=.19+random()**2*.42
      const wild=sin(x*.86+sin(z*1.4))*cos(z*.72)
      const bloom=wild>.25 && random()<.36
      const clear=reserved(x,z,.4)
      if(!clear) {
        data[used++]=x
        data[used++]=y
        data[used++]=z
        data[used++]=bloom?-size:size
      }
      // Hidden buds still consume the same scale sample in the second pass.
      if(bloom)buds.push(x,y,z,clear?-size:size,wild)
    }
    const flowers=new T.InstancedMesh(petals,blossom,buds.length/5)
    flowers.count=0
    flowers.receiveShadow=true
    for(let index=0;index<buds.length;index+=5){
      const x=buds[index],y=buds[index+1],z=buds[index+2],size=buds[index+3],wild=buds[index+4]
      const scale=.8+random()*.84
      if(size<0)continue
      dummy.position.set(x+.055,y+size*.82,z)
      dummy.rotation.set(.56*sin(x*10),z*8,cos(z)*.45)
      dummy.scale.set(.052,.032,.051).multiplyScalar(scale)
      dummy.updateMatrix()
      flowers.setMatrixAt(flowers.count,dummy.matrix)
      flowers.setColorAt(flowers.count++,color.setHex(wild>.8?0xfffaef:sin(x+z*.4)>.3?0xffc339:sin(z*.4)<-.3?0xfff7e2:0xc18aff))
    }
    group.add(flowers)
    const geo=new T.InstancedBufferGeometry()
    geo.setAttribute('position',positions)
    geo.setIndex(triangles)
    geo.setAttribute('tuft',new T.InstancedBufferAttribute(data.slice(0,used),4))
    geo.instanceCount=used/4
    geo.boundingSphere=new T.Sphere(new T.Vector3(a+block*.5,10,b+block*.5),22)
    const mesh=new T.Mesh(geo,material)
    mesh.receiveShadow=true
    mesh.renderOrder=2
    group.add(mesh)
    chunks.push({x:a+block*.5,z:b+block*.5,mesh,flowers})
  }
  let x=Infinity,z=Infinity
  return { step(camera:T.Camera) {
    if((camera.position.x-x)**2+(camera.position.z-z)**2<4)return
    x=camera.position.x
    z=camera.position.z
    for(const chunk of chunks) {
      const d=(chunk.x-x)**2+(chunk.z-z)**2
      // Reduce the patch to four triangular blades in the outer ring.
      chunk.mesh.visible=d<39*39
      if(d<22*22)chunk.mesh.geometry.setDrawRange(0,coarse)
      else chunk.mesh.geometry.setDrawRange(coarse,triangles.count-coarse)
      chunk.flowers.visible=d<32*32
    }
  }}
}
