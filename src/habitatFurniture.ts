import * as T from 'three'
import {
  Batch, type Finish, carbon, cold, enamel, gasket, glazing, glow,
  gunmetal, hazard, iron, orange, pearl, steel, teal,
} from './baseSurface'

import type { Theme } from './habitatPlan'
const sides = [-1,1]
const halfTurn = Math.PI/2
const petrol:Finish = [0x175369,.23,.34,.32]
const ink:Finish = [0x062937,.11,.21,.2]
const quilt:Finish = [0x318d9e,0,.96,1]
const workLamp:Finish = [0x77fcce,0,.2,0,1]
const leaves:Finish[] = [
  [0x159877,0,.56,.4],[0x80c446,0,.57,.4],[0x3ace97,0,.58,.4],[0x297647,0,.47,.4],
]

// Finish attributes are packed by the same indexed kit used at the workshop.
// One material and a single status uniform drive all three equipment banks.
function coating(status:T.Vector3) {
  const mat=new T.MeshPhongMaterial({vertexColors:true,shininess:47,specular:0x53687a})
  mat.onBeforeCompile=program=>{
    const shared='varying vec3 roomPos; varying vec4 coat;\n'
    program.uniforms.systems={value:status}
    program.vertexShader=shared+'attribute vec4 finish;\n'+program.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      roomPos=position;
      coat=finish;
    `)
    program.fragmentShader=shared+'uniform vec3 systems;\n'+program.fragmentShader
      .replace('#include <specularmap_fragment>',`
        float specularStrength = (1.-coat.g)*(.32+coat.r);
      `)
      .replace('#include <opaque_fragment>',`
        float night=systems.z;
        float lit=1.-night*.44;
        vec3 p=roomPos;
        vec2 fabric=vec2(p.x+p.z,p.x-p.z)*4.;
        float aa=clamp(length(fwidth(fabric)),.015,.48);
        if(coat.b>.99) {
          vec2 folded=abs(fract(fabric)-.5);
          float edge=min(folded.x,folded.y);
          float loft=smoothstep(0.,.14+aa,edge);
          outgoingLight*=.65+.45*loft+.13*(1.-smoothstep(.014,.028+aa,edge));
        }
        float station=(1.-step(-3.,p.x))*step(-2.31,p.z);
        if(coat.a>0.) {
          vec3 emission=diffuseColor.rgb*coat.a;
          if(coat.a>.99){
            if(station>.5) emission*=.09+systems.y*1.6;
            else if(p.x>3.) emission=mix(vec3(.98,.57,.18),vec3(.12,.62,1.),night);
            else emission*=.14+systems.x*1.6;
          }
          outgoingLight=emission*lit*1.32+outgoingLight*.09;
        } else {
          vec3 r=transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition),normal),viewMatrix);
          float ribbon=1.-smoothstep(.012,.045+.45*coat.g,abs(r.y-.59));
          outgoingLight+=vec3(.32,.56,.67)*ribbon*lit*(.15+coat.r)*(1.-coat.g);
          outgoingLight*=.65+.35*smoothstep(0.,.52,p.y);
          outgoingLight+=station*systems.y*vec3(.015,.28,.19)*diffuseColor.rgb;
          float beam=1.-smoothstep(.04,1.22,length(p-vec3(0.,1.14,-3.7)));
          outgoingLight+=systems.x*vec3(.003,.23,.35)*beam*beam;
        }
        #include <opaque_fragment>
      `)
  }
  return mat
}

// Each inclined screen has a segmented gauge and a separate readout.
function monitor(b:Batch) {
  b.box([0,0,0],[.69,.46,.089],carbon,.043)
  b.box([0,0,.045],[.619,.369,.012],ink)
  b.add(new T.RingGeometry(.091,.111,22,1,-1,4.65),teal,[-.146,.004,.053])
  b.add(new T.RingGeometry(.091,.111,8,1,3.8,1.27),glow,[-.146,.004,.053])
  for(let i=0;i<6;i++){
    const w=[.236,.17,.221,.115,.175,.072][i]
    b.box([.025+w*.5,.105-.042*i,.054],[w,.015,.004],i===3?glow:i%2?teal:cold)
  }
}

function consoleDesk(b:Batch,paint:Finish) {
  b.box([0,.09,0],[2.27,.18,.93],gunmetal,.064)
  b.box([0,.42,-.084],[1.8,.63,.65],pearl,.118)
  b.box([0,.441,.24],[1.45,.46,.036],petrol,.018)
  for(let i=-5;i<=5;i++) b.box([i*.11,.41,.26],[.055,.18,.012],carbon)
  b.box([0,.671,.03],[2.21,.115,.99],carbon,.042)
  b.box([0,.8,0],[2.5,.2,1.08],enamel,.083)
  b.box([0,.78,.54],[1.86,.06,.014],paint)
  b.drum([0,.929,0],.413,.062,gunmetal,.413,32)
  b.drum([0,.968,0],.365,.024,workLamp,.365,32)
  b.drum([0,.984,0],.313,.018,ink,.313,32)
  b.drum([0,1,0],.186,.025,teal,.176,24)
  for(const side of sides) {
    b.box([1.063*side,.422,0],[.177,.65,.906],paint,.073)
    b.box([1.062*side,.434,.451],[.07,.308,.026],cold)
    b.at([side*.824,1.038,-.095],[-.82,-side*.122,0],()=>monitor(b))
    b.strip(side*.829,.902,.322,.527,.236,gunmetal)
    for(let i=0;i<5;i++) b.box([side*(.632+.098*i),.911,.337],[.073,.023,.081],i===4?orange:pearl)
  }
}

function storage(b:Batch,paint:Finish) {
  b.box([0,.112,0],[2.26,.224,1.01],gunmetal,.067)
  b.box([0,1.38,-.066],[2.49,2.48,1.17],pearl,.128)
  b.box([0,1.368,.51],[2.352,2.193,.116],carbon,.058)
  for(const side of sides){
    const x=side*.743
    b.box([x,1.36,.567],[.806,2.087,.102],enamel,.05)
    b.box([x,2.057,.624],[.788,.129,.013],paint)
    b.box([side*.469,1.349,.623],[.134,.488,.026],gunmetal,.013)
    b.box([side*.469,1.312,.647],[.052,.296,.048],steel,.021)
    b.box([side*.469,1.521,.64],[.089,.053,.013],teal)
    b.box([side*1.244,2.057,-.02],[.008,.129,.986],paint)
    for(let i=0;i<5;i++) b.box([x,.513+.059*i,.62],[.476,.027,.012],gunmetal)
  }
  b.box([0,1.36,.57],[.594,2.088,.098],petrol,.044)
  b.box([0,1.52,.62],[.452,.74,.06],ink,.029)
  b.add(new T.RingGeometry(.097,.13,28),workLamp,[0,1.602,.652])
  for(let i=0;i<7;i++) b.box([.049*(i-3),1.298,.654],[.034,.066,.012],i<4?cold:workLamp)
  b.box([0,2.51,.497],[1.57,.052,.052],cold)
}

function quarters(b:Batch,paint:Finish) {
  b.box([0,.251,0],[3.4,.502,1.264],gunmetal,.101)
  b.box([0,1.235,-.565],[3.571,2.41,.214],petrol,.097)
  for(const d of sides){
    b.box([d*1.649,1.254,0],[.26,2.5,1.329],pearl,.12)
    b.box([d*1.652,1.41,.665],[.13,1.59,.024],paint)
    b.box([d*.738,.273,.626],[1.414,.325,.084],pearl,.041)
    b.box([d*.738,.337,.673],[.51,.062,.014],gunmetal)
  }
  b.box([0,2.404,0],[3.579,.263,1.34],enamel,.12)
  b.box([0,2.286,.456],[2.71,.033,.141],workLamp)
  b.box([0,1.47,-.441],[2.878,1.29,.12],gunmetal,.057)
  b.box([0,2.039,-.375],[2.58,.046,.017],glow)
  b.box([0,.616,.074],[2.993,.245,1.092],enamel,.112)
  b.box([-.422,.748,.084],[2.122,.167,1.116],quilt,.079)
  b.box([.523,.821,.084],[.282,.133,1.126],pearl,.064)
  b.at([1.085,.828,.09],[0,-.037,.126],()=>b.box([0,0,0],[.653,.21,.848],enamel,.105))
  b.at([1.437,1.604,-.014],[0,-halfTurn,0],()=>monitor(b))
}

function fabrication(b:Batch,paint:Finish) {
  b.box([0,.45,-.058],[3.32,.9,1.137],gunmetal,.095)
  for(let i=-1;i<=1;i++){
    b.box([i*1.068,.459,.53],[1.024,.67,.114],pearl,.054)
    b.box([i*1.068,.636,.593],[.633,.107,.016],carbon)
  }
  b.box([0,.922,0],[3.531,.15,1.34],iron,.054)
  b.box([0,.924,.667],[3.342,.07,.015],paint)
  // Locking case and inset cutting bed.
  b.box([-1.193,1.266,0],[.758,.536,.884],steel,.066)
  for(const d of sides)b.box([-1.193+d*.235,1.266,0],[.092,.568,.949],carbon,.036)
  b.box([-1.193,1.324,.45],[.282,.087,.023],hazard)
  b.strip(.03,.999,0,1.351,1.13,carbon)
  for(let i=-4;i<=4;i++) b.strip(.03+i*.14,1.002,0,.094,1,iron)
  // Twin-axis welder with concentric bearings, return hose and hot nozzle.
  b.drum([1.13,1.094,0],.418,.21,carbon,.342)
  b.drum([1.13,1.226,0],.334,.081,orange)
  b.rod([1.13,1.257,0],[1.31,2.12,0],.178,orange,12)
  b.rod([1.31,2.12,0],[.153,1.857,0],.142,orange,12)
  b.cable([1.131,1.279,-.225],[1.78,3.16,-.31],[.153,1.857,-.23],.042,gasket)
  for(const [x,y] of [[1.31,2.12],[.153,1.857]]){
    b.rod([x,y,-.24],[x,y,.24],.198,gunmetal,16)
    b.rod([x,y,.24],[x,y,.26],.133,pearl,16)
    b.rod([x,y,.26],[x,y,.267],.059,workLamp)
  }
  b.drum([.153,1.545,0],.098,.29,steel,.124)
  b.drum([.153,1.342,0],.041,.117,workLamp,.083)
  b.drum([.153,1.142,0],.01,.28,workLamp)
}

// A folded blade is reused for both the hydroponic trays and corner planters.
function blade() {
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([
    0,0,0, -.137,.5,.13, 0,.57,.196, .137,.5,.13,
    -.099,.824,.337, 0,.85,.387, .099,.824,.337, 0,.916,.606,
  ],3))
  const front=[0,2,1,0,3,2,1,2,5,1,5,4,2,3,5,3,6,5,4,5,7,5,6,7]
  geo.setIndex(front)
  geo.computeVertexNormals()
  geo.setIndex(front.concat(front.slice().reverse()))
  return geo
}

function plant(b:Batch,leaf:T.BufferGeometry,scale:number) {
  for(let j=0;j<15;j++) {
    const length=scale*(.64+j*.032)
    b.at([0,0,0],[0,j*2.4,0],()=>{
      b.at([0,0,.059],[.494-j*.047,0,0],()=>{
        b.add(leaf,leaves[j%4],[0,0,0],[length,length,length])
      })
    })
  }
}

function nursery(b:Batch,paint:Finish,leaf:T.BufferGeometry) {
  b.box([0,.37,0],[3.502,.74,1.329],pearl,.09)
  b.box([0,.465,.638],[3.257,.362,.083],petrol,.041)
  b.box([0,.517,.685],[2.854,.046,.017],workLamp)
  b.box([0,1.459,-.566],[3.376,1.531,.21],ink)
  b.box([0,2.309,0],[3.52,.263,1.334],enamel,.116)
  b.box([0,2.187,.034],[3.245,.049,.96],workLamp)
  for(const d of sides) {
    b.box([1.651*d,1.474,0],[.16,1.59,1.273],paint,.07)
    b.box([1.52*d,1.45,-.409],[.076,1.3,.084],cold)
  }
  for(let i=-1;i<=1;i++) {
    b.drum([i*.994,.81,.04],.398,.139,carbon,.447)
    b.drum([i*.994,.891,.04],.421,.036,teal)
    b.at([i*.994,.912,.04],[0,i*.8,0],()=>plant(b,leaf,.834))
  }
}

function projection() {
  const b=new Batch()
  b.add(new T.SphereGeometry(.408,32,20),teal,[0,0,0])
  const moon=new T.SphereGeometry(.041,10,6)
  for(const side of sides){
    b.at([0,0,0],[halfTurn+.381*side,side*.265,0],()=>{
      const radius=side<0?.593:.763
      b.add(new T.TorusGeometry(radius,.007,4,64),side<0?teal:glow,[0,0,0])
      b.add(moon,cold,[side*radius,0,0])
    })
  }
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec3 color;
      varying vec3 p,tint;
      varying float facing;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        p=position; tint=color;
        facing=dot(normalMatrix*normal,-normalize(v.xyz));
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec3 p,tint;
      varying float facing;
      void main(){
        float rim=pow(1.-clamp(facing,0.,1.),2.);
        vec2 grid=vec2(atan(p.x,p.z)*2.54648,p.y*12.);
        vec2 dist=abs(fract(grid+.5)-.5)/max(fwidth(grid),vec2(.001));
        float line=1.-smoothstep(.38,1.,min(dist.x,dist.y));
        float mask=sin(18.*p.x+2.*sin(11.*p.y))+cos(14.*p.z+sin(12.*p.x));
        float land=smoothstep(.14,.31,mask+sin(37.*p.y+18.*p.z)*.31);
        vec3 planet=mix(vec3(.003,.08,.25),vec3(.01,.51,.62),land);
        planet+=vec3(.33,.87,1.)*(.41*line+rim);
        gl_FragColor=length(p)<.46?vec4(planet,.72+.22*rim):vec4(tint,1.);
        #include <colorspace_fragment>
      }`,
  })
  const model=b.mesh(material)
  model.position.set(0,1.809,-3.7)
  return model
}

export function createHabitatFurniture(scene:T.Scene,theme:Theme,accent:number) {
  const b=new Batch(),leaf=blade()
  const paint:Finish=[accent,.14,.32,.3]
  b.at([0,0,-3.7],[0,0,0],()=>consoleDesk(b,paint))
  b.at([4,0,.65],[0,-halfTurn,0],()=>storage(b,paint))
  b.at([-4,0,-.5],[0,halfTurn,0],()=>{
    if(theme==='living') quarters(b,paint)
    else if(theme==='engineering') fabrication(b,paint)
    else nursery(b,paint,leaf)
  })
  for(const d of sides) {
    b.at([d*3.85,0,-3.8],[0,d*.638,0],()=>{
      b.drum([0,.077,0],.352,.154,gunmetal)
      b.drum([0,.403,0],.319,.556,enamel,.489,20)
      b.drum([0,.669,0],.497,.099,paint,.497,20)
      b.drum([0,.726,0],.45,.034,carbon,.45,20)
      b.at([0,.737,0],[0,0,0],()=>plant(b,leaf,.95))
    })
  }
  const status=new T.Vector3()
  const kit=b.mesh(coating(status)),orbit=projection()
  scene.add(kit,orbit)
  const pane=theme==='science'?glazing(new T.PlaneGeometry(3.15,1.472)):null
  if(pane){
    pane.rotation.y=halfTurn
    pane.position.set(-3.391,1.462,-.5)
    scene.add(pane)
  }
  return {
    update(time:number,hologram:boolean,active:boolean,night:boolean) {
      status.set(Number(hologram),Number(active),Number(night))
      orbit.visible=hologram
      orbit.rotation.y=time*.253
    },
    dispose(){
      for(const part of [kit,orbit,pane]){
        if(!part)continue
        part.removeFromParent()
        part.geometry.dispose()
        part.material.dispose()
      }
    },
  }
}
