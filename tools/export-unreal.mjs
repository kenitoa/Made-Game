import { closeSync, mkdirSync, openSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createServer } from 'vite'
import decode, {init} from '@jsquash/webp/decode.js'
import * as T from 'three'

const output = process.argv[2] ?? 'Unreal/Intermediate/AstroBake'
mkdirSync(output, { recursive: true })
const names = new Set()
let triangles = 0

// Convert the existing artwork for UE's uncompressed BGRA source format.
async function exportArt(load) {
  const wasm = new URL(import.meta.resolve('@jsquash/webp/codec/dec/webp_dec.wasm'))
  await init(await WebAssembly.compile(readFileSync(wasm)))
  const header = Buffer.allocUnsafe(8)
  function writeArt(name,{data,width,height}) {
    header.writeUInt32LE(width)
    header.writeUInt32LE(height,4)
    for (let i=0;i<data.length;i+=4) {
      const red = data[i]
      data[i]=data[i+2]
      data[i+2]=red
    }
    const file=openSync(join(output,'Art_'+name+'.bgra'),'w')
    try {
      writeFileSync(file,header)
      writeFileSync(file,data)
    } finally {
      closeSync(file)
    }
  }
  for (const name of ['serin','garam','danbi','somyeong','H','O','R','S','handbook','journal'])
    writeArt(name,await decode(readFileSync('public/art/'+name+'.webp')))

  // One terrain chart serves both HUD scales. Use the existing contour and
  // path data so the roads and shoreline follow the actual ground samples.
  const {relief}=await load('mapTerrain')
  const {extent,trail}=await load('landscape')
  const size=512, step=2*extent/size
  const data=new Uint8ClampedArray(4*size*size)
  const chart={data,width:size,height:size}
  for (const _ of relief(size,chart)) { /* consume the incremental rows */ }
  for (let z=0,i=0;z<size;z++) for(let x=0;x<size;x++,i+=4){
    const road=trail((x+.5)*step-extent,(z+.5)*step-extent)
    if (road>1.2) continue
    const coverage=Math.min(1,(1.2-road)*2)
    for(let k=0;k<3;k++) data[i+k]+=(205-data[i+k])*coverage
  }
  writeArt('Atlas',chart)
}

// Geometry is compiled offline, one reusable static mesh at a time. The client
// never loads the modelling library. Each record stores cm, normal and PBR data.
function bake(name, root, building = false) {
  if (!/^[a-zA-Z0-9_]+$/.test(name) || names.has(name)) throw Error(name)
  const parts = []
  let vertices = 0, indices = 0
  root.updateMatrixWorld(true)
  root.traverseVisible(node => {
    if (!node.isMesh || !node.material.colorWrite || node.material.transparent) return
    const g = node.geometry
    if (!g.attributes.position || (node.material.isShaderMaterial && !g.attributes.color && !node.material.uniforms.paint)) return
    if (!g.attributes.normal) g.computeVertexNormals()
    const count = node.isInstancedMesh ? node.count : 1
    for (let i = 0; i < count; i++) {
      const matrix = new T.Matrix4()
      if (node.isInstancedMesh) node.getMatrixAt(i, matrix)
      matrix.premultiply(node.matrixWorld)
      parts.push({ g, mat: node.material, matrix })
      vertices += g.attributes.position.count
      indices += g.index?.count ?? g.attributes.position.count
    }
  })
  if (!vertices || !indices || indices % 3) throw Error('Invalid mesh ' + name)
  const bytes = Buffer.alloc(12 + vertices * 32 + indices * 4)
  bytes.writeUInt32LE(vertices)
  bytes.writeUInt32LE(indices, 4)
  bytes.writeUInt32LE(Number(building), 8)
  const vector = new T.Vector3()
  const color = new T.Color()
  const byte = x => Math.max(0, Math.min(255, Math.round(x * 255)))
  let offset = 12, cursor = 12 + vertices * 32, first = 0
  for (const {g, mat, matrix} of parts) {
    const {position, normal, color: tint, finish} = g.attributes
    const rotation = new T.Matrix3().getNormalMatrix(matrix)
    function writeVector(scale) {
      if (!Number.isFinite(vector.lengthSq())) throw Error('Nonfinite vector in ' + name)
      bytes.writeFloatLE(-vector.z * scale, offset)
      bytes.writeFloatLE(vector.x * scale, offset + 4)
      bytes.writeFloatLE(vector.y * scale, offset + 8)
      offset += 12
    }
    for (let i = 0; i < position.count; i++) {
      vector.fromBufferAttribute(position, i).applyMatrix4(matrix)
      writeVector(100)
      vector.fromBufferAttribute(normal, i).applyNormalMatrix(rotation)
      writeVector(1)
      if (tint) color.fromBufferAttribute(tint, i)
      else color.copy(mat.color ?? mat.uniforms?.paint?.value ?? new T.Color(0x596974))
      const glass = building && color.b > .1 && color.b > color.r * 3
      bytes[offset++] = byte(color.r)
      bytes[offset++] = byte(color.g)
      bytes[offset++] = byte(color.b)
      bytes[offset++] = byte(finish?.getW(i) ?? (mat.isMeshBasicMaterial ? .85 : 0))
      bytes[offset++] = byte(finish?.getX(i) ?? (glass ? .52 : building ? .29 : .07))
      bytes[offset++] = byte(finish?.getY(i) ?? (glass ? .16 : mat.roughness ?? .5))
      offset += 2
    }
    const n = g.index?.count ?? position.count
    for (let i = 0; i < n; i++) {
      const j = g.index ? g.index.getX(i) : i
      if (j >= position.count) throw Error('Bad index in ' + name)
      bytes.writeUInt32LE(first + j, cursor)
      cursor += 4
    }
    first += position.count
  }
  writeFileSync(join(output, name + '.mesh'), bytes)
  names.add(name)
  triangles += indices / 3
}

// Sample rigid joint transforms from the original IK at fixed phases. Geometry
// is shared between the three outfits; no vertex animation frames are stored.
function rigClips(createAvatar) {
  const rig = createAvatar()
  const meshes = [], ids = new Map(), outfits = []
  rig.root.traverse(node => { if (node.isMesh) meshes.push(node) })
  for (const member of ['astra', 'danbi', 'daon']) {
    rig.setMember(member)
    outfits.push(meshes.map(node => {
      if (!ids.has(node.geometry)) {
        const id = 'Joint_' + ids.size
        ids.set(node.geometry, id)
        bake(id, new T.Mesh(node.geometry, node.material))
      }
      return node.visible || node.name === 'Wing' ? ids.get(node.geometry) : ''
    }))
  }
  rig.setMember('astra')
  const frames = 32
  const poses = new Float32Array(frames * 5 * meshes.length * 10)
  const p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3()
  let index = 0
  for (const [speed, air, glide, period] of [[0,false,false,2.67],[4.8,false,false,0],[9.6,false,false,0],[0,true,false,1],[0,true,true,1.75]]) {
    const dt = (period || 1.03 / speed + .397) / frames
    for (let i = 0; i < 3 * frames; i++) rig.animate(dt, speed, air, glide)
    for (let i = 0; i < frames; i++) {
      rig.animate(dt, speed, air, glide)
      rig.root.updateMatrixWorld()
      for (const node of meshes) {
        node.matrixWorld.decompose(p, q, s)
        if (!node.visible) s.setScalar(0)
        poses.set([-p.z*100,p.x*100,p.y*100, q.z,-q.x,-q.y,q.w, s.z,s.x,s.y], index)
        index += 10
      }
    }
  }
  if (!poses.every(Number.isFinite)) throw Error('Invalid joint sample')
  writeFileSync(join(output,'Poses.bin'), poses)
  return outfits
}

async function exportWorld(load) {
  const land = await load('landscape')
  const {isBlock, blockGeometry} = await load('colonyKit')
  const {createFacility} = await load('facilities')
  const {createProp} = await load('props')
  const {createAvatar} = await load('avatar')
  const {createCrew} = await load('cast')
  const {routes, samples} = await load('fieldSites')
  const data = file => JSON.parse(readFileSync('src/' + file + '.json','utf8'))
  const points = [...data('placements'), ...data('baseSites')]
  const avatar = createAvatar()
  for (const p of points) {
    const block = isBlock(p.model)
    if (p.kind === 'facility') {
      p.rotation = -T.MathUtils.radToDeg(block ? land.blockYaw(p.x, p.z) : land.landmarkYaw(p))
      p.scale = block ? p.radius / 5 : 1
    }
    const name = 'Site_' + p.model
    if (names.has(name)) continue
    if (block) bake(name, new T.Mesh(blockGeometry(p.model, true)), true)
    else if (p.kind === 'facility') bake(name, createFacility(p.model), true)
    else if (p.model === 'shard') {
      const crystal = new T.Mesh(new T.OctahedronGeometry(.25), new T.MeshBasicMaterial({color:0xffdf72}))
      crystal.scale.set(.72,1.5,.72)
      crystal.add(new T.Mesh(new T.TorusGeometry(.42,.018,6,36),crystal.material))
      bake(name, crystal)
    } else if (['serin','garam','danbi'].includes(p.model)) {
      const crew = createCrew(avatar,p.model)
      crew.step(0,1)
      bake(name,crew.root)
    } else {
      bake(name,createProp(p.model,false))
      bake(name + '_on',createProp(p.model,true))
    }
  }
  points.push(...land.doors)
  for (const zone of Object.keys(routes)) {
    samples[zone].forEach(([x,z],i) => points.push({id:'q-'+zone+i,x,z,zone,kind:'signal',model:'scan',radius:2.6,label:'현장 조사'}))
    routes[zone].forEach(([x,z],i,path) => {
      const [nx,nz] = path[i+1] ?? path[i-1]
      points.push({id:'dash-'+zone+(i?'-'+i:''),x,z,zone,kind:'signal',model:'gate',
        rotation:-T.MathUtils.radToDeg(Math.atan2(x-nx,z-nz)),radius:2.6,label:'릴레이 관문'})
    })
  }
  const ground = new Float32Array(241*241*2)
  for (let j=0; j<=240; j++) for (let i=0; i<=240; i++) {
    const x=i*344/240-172, z=j*344/240-172, offset=2*(j*241+i)
    ground[offset]=land.height(x,z)
    ground[offset+1]=land.trail(x,z)
  }
  if (!ground.every(Number.isFinite)) throw Error('Invalid height field')
  writeFileSync(join(output,'Ground.bin'),ground)
  const {questModels} = await load('questModels')
  const signals=questModels(new T.Scene(),()=>0,true)
  for(const kind of ['scan','gate']){
    signals.show(kind,0,0)
    bake('Site_'+kind,signals.root)
  }
  signals.show('idle',0,0)
  signals.commission(true)
  bake('Beacon',signals.root)
  const {createBaseModels}=await load('baseModels')
  const {emptyBase,modules}=await load('base')
  const scene=new T.Scene(), base=createBaseModels(scene,false)
  const state=emptyBase()
  state.deck=true
  state.buildings=Object.keys(modules).map(kind=>({kind,col:0,row:0,turn:0,on:true}))
  base.sync(state)
  base.step(0,0,12,10,true)
  const group=scene.children[0]
  for(const {kind} of state.buildings){
    const obj=group.getObjectByName(kind)
    obj.position.set(0,0,0)
    bake('Base_'+kind,obj)
  }
  const deck=group.children.find(obj=>obj.visible && obj.isMesh && obj.position.x===12 && obj.position.y===4.8)
  bake('Deck',deck)
  const {createHighland}=await load('highland')
  const hillScene=new T.Scene(), hill=createHighland(hillScene)
  hill.step(116,-17,0,0,false,true,0)
  bake('Yard',hillScene)
  for(let stage=0;stage<=3;stage++){
    hill.step(12,114,stage,0,false,true,0)
    bake('Hill_'+stage,hillScene)
  }
  const {estateScene}=await load('estateScene')
  const {catalogue}=await load('estate')
  for(const theme of ['grove','orbit']){
    const estate=estateScene(theme)
    bake('Plot_'+theme,estate.scene)
    if(theme==='grove'){
      for(const kind of Object.keys(catalogue)){
        estate.rebuild([{kind,x:0,z:0,turn:0}],false)
        const obj=estate.scene.getObjectByName(kind)
        bake('Piece_'+kind,new T.Mesh(obj.geometry,obj.material))
      }
    }
    estate.dispose()
  }
  const {createHabitatShell}=await load('habitatShell')
  const {createHabitatFurniture}=await load('habitatFurniture')
  for(const [theme,accent] of Object.entries({living:0xffb771,science:0x5ce7d1,engineering:0xff7537})){
    const room=new T.Scene()
    createHabitatShell(room,accent)
    createHabitatFurniture(room,theme,accent)
    bake('Room_'+theme,room)
  }
  const {addWorkshop,addDrone,addBreaker}=await load('repairKit')
  const repair=new T.Group(), coat=new T.MeshStandardMaterial({vertexColors:true})
  addWorkshop(repair,coat)
  addBreaker(repair,coat)
  const steel=new T.MeshStandardMaterial({color:0x344458,metalness:.35,roughness:.52})
  const strip=new T.MeshBasicMaterial({color:0x57dcee})
  repair.add(new T.Mesh(new T.BoxGeometry(20,.15,21).translate(0,-.075,0),steel))
  for(let i=-4;i<=4;i++){
    repair.add(new T.Mesh(new T.BoxGeometry(19,.008,.016).translate(0,0,i*2),strip))
    repair.add(new T.Mesh(new T.BoxGeometry(.016,.008,20).translate(i*2,0,0),strip))
  }
  bake('Repair',repair)
  const {drone,left,right,vent}=addDrone(new T.Group(),coat)
  bake('Drone',drone)
  left.position.x=-.35
  right.position.x=.35
  vent.position.y=.42
  bake('Venting',drone)
  const outfits=rigClips(createAvatar)
  writeFileSync(join(output,'Map.json'),JSON.stringify({points,outfits}))
  console.log(names.size+' meshes, '+triangles.toLocaleString()+' triangles, '+points.length+' map entries, '+outfits[0].length+' animated parts')
}

const server = await createServer({ configFile:false, server:{ middlewareMode:true, hmr:false, ws:false, watch:null },
  optimizeDeps:{ noDiscovery:true }, appType:'custom' })
try {
  const load=name => server.ssrLoadModule('/src/'+name+'.ts')
  await exportWorld(load)
  await exportArt(load)
} finally {
  await server.close()
}
