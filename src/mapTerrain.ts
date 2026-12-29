import { doors, extent, height, rng, roads, streets, type Circle } from './landscape'
import placements from './placements.json'

const {abs, max, min, floor} = Math
const unit = (v:number) => max(0,min(1,v))
const mix = (a:number,b:number,t:number) => a+(b-a)*t

// Reuse a small, seamless pigment field at several scales. It only affects
// colour, never the water line, paths or the positions of the buildings.
function texture() {
  const random=rng(73)
  const tile=new Float32Array(128*128)
  for(let i=0;i<tile.length;i++)tile[i]=random()-.5
  return (x:number,z:number)=>{
    const i=floor(x), j=floor(z), a=i&127, b=(i+1)&127
    const c=(j&127)*128, d=((j+1)&127)*128
    return mix(mix(tile[c+a],tile[c+b],x-i),mix(tile[d+a],tile[d+b],x-i),z-j)
  }
}

export function* relief(size:number, image=new ImageData(size,size)) {
  const pixels=image.data, step=extent*2/size
  const grain=texture(), random=rng(82), sampleHeight=height
  // Sliding rows supply central differences for the light and contours.
  // The full height field already lives in landscape.ts.
  let north=new Float32Array(size+2), row=new Float32Array(size+2), south=new Float32Array(size+2)
  function sample(out:Float32Array,z:number) {
    for(let i=0;i<size+2;i++)out[i]=sampleHeight((i-.5)*step-extent,z)
  }
  sample(north,-extent-step*.5)
  sample(row,-extent+step*.5)
  for(let j=0,k=0;j<size;j++) {
    const z=(j+.5)*step-extent
    sample(south,z+step)
    for(let i=1;i<=size;i++,k+=4) {
      const x=(i-.5)*step-extent, h=row[i]
      const patch=grain(x*.096,z*.096), fleck=random()-.5
      const pigment=patch*16+fleck*20
      let r,g,b
      if(h<0) {
        // The two reservoirs and the outer sea share the same shallow bed.
        // Feather only the outer shelf into the surrounding chart colour.
        const sea=unit((max(abs(x),abs(z))-145)/25)
        const fade=1-sea*sea*(3-2*sea)
        const foam=unit(1+h*4), shoal=unit(1+h*.84)
        const swell=grain(x*.28,z*1.8)*11+pigment*.48
        r=9+fade*(10+50*shoal+94*foam+swell)
        g=38+fade*(74+75*shoal+47*foam+swell)
        b=54+fade*(79+56*shoal+37*foam+swell)
      } else {
        const dx=(row[i+1]-row[i-1])/(2*step), dz=(south[i]-north[i])/(2*step)
        const slope=max(abs(dx),abs(dz))
        const light=max(-1,min(1,(dx+dz)*1.65))
        const rock=unit((h-9)*.115+slope*.51+patch*.8+fleck*.27)
        const grass=unit(.4+grain(x*.035,z*.035)+patch*.9+fleck*.34)
        const sand=unit(1-h*.97+fleck*.24)
        const contour=unit(1-abs(h-2*Math.round(h*.5))/(.024+slope*step)) * unit(slope*8)
        const tint=pigment-contour*26
        r=mix(mix(67+grass*83,185,rock),232,sand)+light*56+tint
        g=mix(mix(124+grass*47,156,rock),214,sand)+light*48+tint
        b=mix(mix(101+grass*6,117,rock),167,sand)+light*29+tint
      }
      pixels[k]=r; pixels[k+1]=g; pixels[k+2]=b; pixels[k+3]=255
    }
    const recycle=north
    north=row; row=south; south=recycle
    if(j%4===3)yield
  }
  return image
}

function grove(ctx:CanvasRenderingContext2D,obstacles:readonly Circle[]) {
  const foliage=[
    ['#315d42','#588442','#a2b958'],
    ['#9b4e5d','#d68282','#ffbc9f'],
    ['#245955','#397868','#8eb279']
  ]
  function dot(x:number,z:number,r:number,color:string){
    ctx.beginPath()
    ctx.arc(x,z,r,0,2*Math.PI)
    ctx.fillStyle=color
    ctx.fill()
  }
  for(const p of obstacles){
    if(p.canopy===undefined)continue
    const colors=foliage[p.canopy],r=p.r*5
    dot(p.x+r*.45,p.z+r*.52,r*1.1,'#13313766')
    dot(p.x,p.z,r,colors[0])
    for(let i=0;i<5;i++){
      const a=i*1.257+p.x
      const x=p.x+Math.cos(a)*r*.52,z=p.z+Math.sin(a)*r*.52
      dot(x,z,r*.55,colors[1])
      dot(x-r*.14,z-r*.23,r*.33,colors[2])
    }
    dot(p.x-r*.1,p.z-r*.15,r*.47,colors[2])
  }
}

function settlement(ctx:CanvasRenderingContext2D) {
  // Road vertices are shared with the walking surface. A stroked path
  // avoids computing the distance to every segment at every map pixel.
  ctx.lineCap='round'
  ctx.lineJoin='round'
  function paths(network:number[][][],scale:number) {
    ctx.beginPath()
    for(const road of network) {
      ctx.moveTo(road[0][0],road[0][1])
      for(let i=1;i<road.length;i++)ctx.lineTo(road[i][0],road[i][1])
    }
    ctx.strokeStyle='#5545347d'; ctx.lineWidth=3.35*scale; ctx.stroke()
    ctx.strokeStyle='#ebd6ac'; ctx.lineWidth=2.6*scale; ctx.stroke()
    ctx.strokeStyle='#ffefc8'; ctx.lineWidth=1.15*scale; ctx.stroke()
  }
  paths(streets,Math.SQRT1_2)
  paths(roads,1)

  for(const p of placements) {
    if(p.kind!=='facility')continue
    const entry=doors.find(d=>d.id===p.id)
    const angle=entry?Math.atan2(entry.nx,entry.nz):0
    const round=['spire','tower','lab','dish','habitat'].includes(p.model)
    const r=p.radius*.79
    ctx.save()
    // Offset the plinth and shadow in world space, then paint the roof
    // directly over the footprint, aligned to the original airlock.
    ctx.translate(p.x+.45,p.z+.6)
    ctx.rotate(-angle)
    ctx.beginPath()
    if(round)ctx.arc(0,0,r,0,Math.PI*2)
    else ctx.roundRect(-r,-r*.84,2*r,r*1.68,r*.16)
    ctx.strokeStyle='#14374066'; ctx.lineWidth=1.62; ctx.stroke()
    ctx.fillStyle='#203d4a'
    ctx.fill()
    ctx.strokeStyle='#244556'; ctx.lineWidth=.44; ctx.stroke()
    ctx.restore()
    ctx.save()
    ctx.translate(p.x,p.z)
    ctx.rotate(-angle)
    ctx.beginPath()
    ctx.fillStyle='#e7e6cf'
    if(round) {
      ctx.arc(0,0,r*.86,0,Math.PI*2); ctx.fill()
      ctx.beginPath()
      ctx.arc(0,0,r*.57,0,Math.PI*2)
      ctx.fillStyle=p.model==='spire'?'#e89047':'#5091a0'; ctx.fill()
      ctx.strokeStyle='#305665'; ctx.lineWidth=.42; ctx.stroke()
      ctx.fillStyle='#fbf5d9'; ctx.fillRect(-.6,-.6,1.2,1.2)
    } else {
      ctx.fillRect(-r*.91,-r*.75,r*1.82,r*1.5)
      ctx.fillStyle=p.model==='garden'?'#398e81':p.model==='array'?'#385c86':
        p.model==='foundry'||p.model==='hangar'?'#b66a42':'#7e98a1'
      const strips=p.model==='array'?5:p.model==='terrace'?3:2
      const pitch=r*1.52/strips
      for(let i=0;i<strips;i++)ctx.fillRect(-r*.76+i*pitch,-r*.61,pitch-.32,r*1.04)
    }
    ctx.restore()
  }
}

// The 384² relief costs 576 KiB. Prepare it in short idle slices while
// outdoors, leaving the full canvas unallocated until the map is opened.
export function prepareMapTerrain(){
  const rows=relief(384)
  let image:ImageData|undefined, idle:number|undefined
  function advance(deadline?:IdleDeadline){
    const start=performance.now()
    while(!image){
      if(deadline&&(deadline.timeRemaining()<1||performance.now()-start>=1.5)){
        idle=requestIdleCallback(advance)
        return
      }
      const part=rows.next()
      if(part.done)image=part.value
    }
  }
  if(typeof requestIdleCallback==='function')idle=requestIdleCallback(advance)
  function cancel(){
    if(idle!==undefined)cancelIdleCallback(idle)
    idle=undefined
  }
  return {
    paint(canvas:HTMLCanvasElement,obstacles:readonly Circle[]){
      cancel()
      advance()
      paintMapTerrain(canvas,obstacles,image!)
      image=undefined
    },
    cancel
  }
}

function paintMapTerrain(canvas:HTMLCanvasElement,obstacles:readonly Circle[],image:ImageData) {
  const ctx=canvas.getContext('2d',{alpha:false})
  if(!ctx)return
  const scale=canvas.width/(2*extent)
  // Landscape has 240 cells across. Paint relief at up to 1.6 samples per
  // cell, reusing the destination canvas for scaling. Roads and the colony
  // retain full display resolution even on high pixel density screens.
  const size=image.width
  ctx.putImageData(image,0,0)
  if(size<canvas.width)ctx.drawImage(canvas,0,0,size,size,0,0,canvas.width,canvas.height)
  ctx.save()
  ctx.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2)
  grove(ctx,obstacles)
  settlement(ctx)
  ctx.restore()
}
