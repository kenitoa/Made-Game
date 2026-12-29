import * as T from 'three'
import placements from './placements.json'
import { blockGeometry, isBlock, type BlockKind } from './colonyKit'
import { hullMaterial } from './architecture'

type Lot = typeof placements[number] & {model:BlockKind}
export const lots = placements.filter((p):p is Lot => isBlock(p.model))
export const landmarks = placements.filter(p => !isBlock(p.model))

// Index only the small part of the world where a building can displace grass.
// This lookup also runs for individual blades during terrain generation.
const tiles = new Map<number, Lot[]>()
const cell = (x:number,z:number)=>Math.floor(x/16)+Math.floor(z/16)*32
for (const lot of lots) {
  for(let x=lot.x-16;x<=lot.x+16;x+=16)for(let z=lot.z-16;z<=lot.z+16;z+=16){
    const index=cell(x,z)
    const tile=tiles.get(index)
    if(tile)tile.push(lot)
    else tiles.set(index,[lot])
  }
}

export function onLot(x:number,z:number,padding:number) {
  const tile=tiles.get(cell(x,z))
  if(tile)for(const p of tile)if((x-p.x)**2+(z-p.z)**2<(p.radius+padding)**2)return true
  return false
}

export function createColony(scene:T.Scene,height:(x:number,z:number)=>number,orientation:(x:number,z:number)=>number){
  const {material,dusk}=hullMaterial()
  function batch(model:BlockKind,detail:boolean,count:number) {
    const mesh=new T.InstancedMesh(blockGeometry(model,detail),material,count)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.name=mesh.geometry.name
    mesh.frustumCulled=false
    mesh.castShadow=mesh.receiveShadow=detail
    // The terrain and nearby facades occlude much of the distant district.
    // Instanced batches have no useful per-building depth for the opaque sort.
    mesh.renderOrder=detail?0:2
    mesh.count=0
    scene.add(mesh)
    return mesh
  }
  const batches:T.InstancedMesh[]=[]
  const blocks=lots.map(p=>{
    const scale=p.radius/5
    const pose=new T.Matrix4().makeRotationY(orientation(p.x,p.z))
    pose.scale(new T.Vector3(scale,scale,scale))
    pose.setPosition(p.x,height(p.x,p.z),p.z)
    return {p,pose}
  })
  const districts=Array.from(new Set(lots.map(p=>p.model)),model=>{
    const units=blocks.filter(unit=>unit.p.model===model)
    const near=batch(model,true,units.length),far=batch(model,false,units.length)
    batches.push(near,far)
    return units.map(({p,pose})=>{
      const bounds=near.geometry.boundingSphere!.clone().applyMatrix4(pose)
      bounds.radius+=.2
      return {p,pose,near,far,bounds,detailed:false,visible:false}
    })
  }).flat()
  const frustum=new T.Frustum(),clip=new T.Matrix4(),last=new T.Matrix4()
  return (camera:T.Camera,intensity:number)=>{
    dusk.value=T.MathUtils.smoothstep(1.85-intensity,0,.9)
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    if(clip.equals(last))return
    last.copy(clip)
    frustum.setFromProjectionMatrix(clip)
    let changed=false
    for(const lot of districts) {
      const d=(camera.position.x-lot.p.x)**2+(camera.position.z-lot.p.z)**2
      // Preserve nearby shadows as their casters leave the camera frustum.
      const visible=d<26**2 || frustum.intersectsSphere(lot.bounds)
      if(visible!==lot.visible){lot.visible=visible;changed=true}
      if(!visible)continue
      const detailed=d<(lot.detailed?36:30)**2
      if(detailed!==lot.detailed){lot.detailed=detailed;changed=true}
    }
    if(!changed)return
    for(const mesh of batches)mesh.count=0
    for(const lot of districts) {
      if(!lot.visible)continue
      const mesh=lot.detailed?lot.near:lot.far
      mesh.setMatrixAt(mesh.count++,lot.pose)
    }
    for(const mesh of batches) {
      mesh.visible=mesh.count>0
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true
    }
  }
}
