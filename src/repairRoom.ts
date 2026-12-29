import * as T from 'three'
import {surface} from './baseSurface'
import {addBreaker, addDrone, addWorkshop} from './repairKit'
import {switchX,switchZ} from './drone'

export interface RepairFrame {
  x:number
  z:number
  targetX:number
  targetZ:number
  yaw:number
  phase:'idle'|'aim'|'dash'|'vent'|'offline'
  progress:number
  hits:number
  charged:boolean
  beam:number
  playerX:number
  playerZ:number
}

const tau=Math.PI*2
const topVertex=`
  varying vec2 p;
  void main(){
    p=position.xz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`
const lineFunction=`
  float stripe(float d,float halfWidth,float aa){
    return 1.-smoothstep(halfWidth-aa,halfWidth+aa,abs(d));
  }`

// A single opaque pass for the slab, markings, practical light pools and
// soft contact under both actors. No shadow map or screen-space buffers.
function makeFloor(sheet:{value:T.Texture}, ready:{value:number}){
  const actors=new T.Vector4(), heat=new T.Vector3()
  const material=new T.ShaderMaterial({
    uniforms:{sheet,ready,actors:{value:actors},heat:{value:heat}},
    vertexShader:topVertex,
    fragmentShader:`
      varying vec2 p;
      uniform sampler2D sheet;
      uniform float ready;
      uniform vec4 actors;
      uniform vec3 heat;
      ${lineFunction}
      float pool(vec2 delta){
        float r=1./(1.+dot(delta,delta));
        return r*r;
      }
      void main(){
        vec2 a=abs(p);
        float aa=max(.007,fwidth(p.x)*.68);
        float grain=(texture2D(sheet,p*.21).g-.625)*ready;
        vec2 t=vec2(p.x+1.,p.y)*.5;
        vec2 d=abs(fract(t+.5)-.5)*2.;
        vec2 margin=vec2(9.,10.)-a;
        float edge=min(margin.x,margin.y);
        if(edge < -1.98){
          gl_FragColor=vec4(.025,.051,.079,1.);
          return;
        }
        float tile=fract(dot(floor(t),vec2(.155,.638)));
        vec3 metal=mix(vec3(.045,.066,.09),vec3(.069,.095,.117),tile);
        // Deep scuffs follow the two service wheel tracks. Micro-brushing
        // uses the existing 512-pixel metal sheet in data space.
        float scuff=(texture2D(sheet,p.yx*vec2(.31,.082)).g-.625)*ready;
        float tread=stripe(abs(a.x-.17*p.y-1.52)-2.27,.154,.058);
        metal*=1.+grain*4.2+scuff*2.84-tread*(.245+scuff*6.);
        float joint=min(d.x,d.y);
        metal*=1.+.28*stripe(joint-.033,.009,aa)-.74*stripe(joint,.017,aa);
        metal*=1.-.58*stripe(length(d-.115),.032,aa);
        float r=length(p);
        float rings=stripe(r-3.77,.026,aa)+stripe(r-3.58,.048,aa);
        float axes=max(stripe(p.x,.018,aa),stripe(p.y,.018,aa));
        metal=mix(metal,vec3(.28,.42,.48),(.51+grain*2.1)*clamp(
          rings*smoothstep(.25,.28,min(a.x,a.y))+axes*stripe(r-3.58,.6,aa),0.,1.));
        vec3 caution=mix(vec3(.036,.05,.067),vec3(.86,.37,.075),
          smoothstep(.235-aa,.235+aa,abs(fract((a.x+a.y)*1.28)-.5)));
        metal=mix(metal,caution,stripe(edge-.21,.14,aa));
        metal=mix(metal,vec3(.39,.53,.57),stripe(edge-.54,.032,aa));
        // Slim service markings run parallel to the rails.
        float scale=stripe(a.x-8.04,.144,aa)*stripe(fract(p.y*2.+.5)-.5,.055,aa);
        metal=mix(metal,vec3(.43,.49,.56),.53*scale);
        metal*=mix(.062,1.,smoothstep(-1.93,.42,edge));
        // Brushed surface picks up the cool overhead banks and side lamps.
        float light=pool(vec2((a.x-5.4)*.4,(p.y+3.)*.148));
        metal+=vec3(.12,.192,.239)*light*(1.+grain*5.3);
        float skylight=stripe(fract((p.x-p.y*.46)*.112)-.5,.071,.028);
        metal*=1.-.23*skylight;
        float bar=max(0.,abs(fract(p.y*.25+.5)-.5)*4.-.69);
        metal+=vec3(.028,.34,.51)*pool(vec2(margin.x*1.2,bar*2.5));
        metal+=vec3(.065,.245,.314)*pool(vec2(p.x*.33,(p.y+9.92)*.95));
        metal+=vec3(.492,.175,.032)*pool(vec2((a.x-6.05)*.51,(p.y-9.32)*.57));
        metal*=.52+.48*smoothstep(-.5,1.71,edge);
        vec2 drone=p-actors.xy, player=p-actors.zw;
        metal*=1.-.89*pool(drone*vec2(.77,1.));
        metal*=1.-.91*pool(player*vec2(1.71,2.2));
        metal*=1.-.52*pool((drone-vec2(.65,-.82))*vec2(.8,1.52));
        metal*=1.-.64*pool((player-vec2(.39,-.45))*vec2(1.93,2.08));
        metal+=heat*pool(drone*.72);
        metal+=vec3(.43,1.,.95)*stripe(length(player)-.57,.035,aa);
        gl_FragColor=vec4(metal,1.);
        #include <colorspace_fragment>
      }`,
  })
  const floor=new T.Mesh(new T.PlaneGeometry(76,56).rotateX(-Math.PI/2),material)
  floor.renderOrder=1
  return {floor,actors,heat}
}

// The planar capsule has the same 1.3 m radius as the swept hit test. The
// two rails and repeated arrowheads remain readable with motion disabled.
function makeLane(){
  const span={value:0}, offset={value:0}, charge={value:0}
  const material=new T.ShaderMaterial({
    vertexShader:topVertex, uniforms:{span,offset,charge},
    fragmentShader:`
      varying vec2 p;
      uniform float span,offset,charge;
      ${lineFunction}
      void main(){
        float z=(.5-p.y)*(span+2.86)-1.43;
        float x=abs(p.x)*2.86;
        float aa=max(.012,fwidth(z)*.62);
        float radius=length(vec2(x,z-clamp(z,0.,span)));
        float rails=stripe(radius-1.25,.05,aa);
        float ribbon=stripe(radius-.99,.021,aa);
        float flow=abs(fract((z+x*.69-offset)*.56)-.5);
        float arrow=stripe(flow,.064,aa)*stripe(x,.59,aa)*stripe(z-span*.5,span*.5,aa);
        float fill=1.-smoothstep(1.29,1.3+aa,radius);
        vec3 tint=mix(vec3(1.,.039,.014),vec3(1.,.214,.021),charge);
        tint=mix(tint,vec3(1.,.79,.38),max(arrow,.72*rails));
        gl_FragColor=vec4(tint,max(fill*(.28+.18*charge),max(rails,max(.61*ribbon,arrow))));
        #include <colorspace_fragment>
      }`,
    transparent:true,depthWrite:false,
  })
  const lane=new T.Mesh(new T.PlaneGeometry().rotateX(-Math.PI/2),material)
  lane.renderOrder=2
  return {lane,span,offset,charge}
}

function flat<TGeometry extends T.BufferGeometry>(geometry:TGeometry, color:number, opacity=1){
  const material=new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false})
  const mesh=new T.Mesh(geometry,material)
  mesh.renderOrder=3
  return mesh
}

export function createRepairRoom(scene:T.Scene) {
  const root=new T.Group()
  root.name='Maintenance bay R-07'
  const key=new T.DirectionalLight(0xffecd6,2.72)
  key.position.set(-5,11,4)
  root.add(key,new T.HemisphereLight(0xaacfec,0x526074,1.17))
  const wall=new T.Color(0x060b13)
  const previousBackground=scene.background
  scene.background=wall
  let disposed=false
  const ready={value:0}
  const sheet={value:new T.TextureLoader().load('/art/metal.webp',texture=>{
    if(disposed){texture.dispose();return}
    texture.wrapS=texture.wrapT=T.RepeatWrapping
    ready.value=1
  })}
  const metal=surface(sheet,ready,{value:1})
  const {floor,actors,heat}=makeFloor(sheet,ready)
  const {lane,span,offset,charge}=makeLane()
  addWorkshop(root,metal)
  const breaker=addBreaker(root,metal)
  const {drone,fan,fan2,left,right,vent,beacon}=addDrone(root,metal)
  const warning=flat(new T.RingGeometry(.21,1.88,22,1,-.32,.64).rotateX(-Math.PI/2),0xff7c24,.63)
  const highlight=flat(new T.RingGeometry(1.54,1.625,64).rotateX(-Math.PI/2),0x84faff)
  const dial=flat(new T.RingGeometry(.94,1.014,48).rotateX(-Math.PI/2),0x98ffde)
  const charged=flat(new T.TorusGeometry(.65,.032,5,32).rotateX(-Math.PI/2),0xffd68c)
  const beam=flat(new T.CylinderGeometry(.044,.025,1,7),0x85f9ff)
  const core=flat(new T.CylinderGeometry(.089,.056,1,7),0x3fc9ff,.32)
  beam.add(core)
  const playerHeading=new T.Vector3()
  const up=new T.Vector3(0,1,0)
  const hp=flat(new T.RingGeometry(.49,.598,36,1,.1,tau/3-.2).rotateX(-Math.PI/2),0xb1ffff)
  const bars=[hp,hp.clone(),hp.clone()]
  for(let i=0;i<bars.length;i++){
    bars[i].rotation.y=tau/3*i
    bars[i].position.y=.59
    drone.add(bars[i])
  }
  dial.position.set(switchX,.024,switchZ)
  drone.add(charged)
  root.add(floor,lane,highlight,dial,warning,beam)
  scene.add(root)
  let time=0,shutdown=0,open=0
  function step(dt:number,f:RepairFrame,reduced:boolean){
    const hot=f.phase==='vent', aim=f.phase==='aim', stopped=f.phase==='offline'
    const moving=!reduced&&!stopped
    if(moving)time+=dt
    shutdown=stopped?Math.min(1,shutdown+dt*3):0
    const lift=stopped ? (reduced ? .56 : 1.11-.55*shutdown*shutdown)
      : 1.11+(moving ? .063*Math.sin(time*3.1) : 0)
    actors.set(f.x,f.z,f.playerX,f.playerZ)
    if(aim)heat.set(.63,.048,.003)
    else if(hot)heat.set(.01,.39,.49)
    else heat.set(0,0,0)
    drone.position.set(f.x,lift,f.z)
    drone.rotation.y=f.yaw
    open=reduced?Number(hot):T.MathUtils.clamp(open+(hot?1:-1)*dt*8,0,1)
    left.position.x=.41*open
    right.position.x=-left.position.x
    vent.visible=hot
    vent.position.y=.205+.213*open
    for(let i=0;i<bars.length;i++)bars[i].visible=hot&&i>=f.hits
    beacon.visible=aim
    beacon.rotation.y=moving?time*7:0
    fan.rotation.y=time*11
    fan2.rotation.y=-time*11
    dial.visible=breaker.visible=f.phase==='idle'
    warning.visible=aim
    warning.position.set(f.x,.055,f.z)
    warning.rotation.y=beacon.rotation.y+f.yaw+Math.PI/2
    highlight.visible=hot
    highlight.position.set(f.x,.05,f.z)
    highlight.material.opacity=moving ? .81+.18*Math.sin(time*6) : 1
    charged.visible=f.charged&&!stopped
    charged.position.y=.77+(moving ? .131*Math.sin(time*6.6) : 0)
    lane.visible=aim||f.phase==='dash'
    if(lane.visible){
      span.value=Math.hypot(f.x-f.targetX,f.z-f.targetZ)
      lane.position.set((f.x+f.targetX)/2,.034,(f.z+f.targetZ)/2)
      lane.rotation.y=f.yaw
      lane.scale.set(2.86,1,span.value+2.86)
      offset.value=moving?time*1.48:0
      charge.value=aim&&moving?f.progress:1
    }
    const strength=stopped?Math.max(0,f.beam-shutdown*2):f.beam
    beam.visible=strength>0
    if(beam.visible){
      playerHeading.set(f.x-f.playerX,lift+.64-1.18,f.z-f.playerZ)
      beam.position.set(f.playerX,1.18,f.playerZ).addScaledVector(playerHeading,.5)
      beam.scale.y=playerHeading.length()
      beam.quaternion.setFromUnitVectors(up,playerHeading.normalize())
      beam.material.opacity=strength
      core.material.opacity=strength*.32
    }
  }
  function dispose(){
    if(disposed)return
    disposed=true
    root.removeFromParent()
    if(scene.background===wall)scene.background=previousBackground
    sheet.value.dispose()
    const geometry=new Set<T.BufferGeometry>()
    const materials=new Set<T.Material>()
    root.traverse(part=>{
      if(part instanceof T.Mesh){
        geometry.add(part.geometry)
        materials.add(part.material)
      }
    })
    for(const item of geometry)item.dispose()
    for(const item of materials)item.dispose()
  }
  return {step,dispose}
}
