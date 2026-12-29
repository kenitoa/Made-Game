import * as T from 'three'
import { Batch, carbon, cold, enamel, gasket, gunmetal, orange, pearl, steel, teal, type Finish } from './baseSurface'

const pi = Math.PI
const sides = [-1, 1]
const petrol:Finish = [0x124854,.32,.41,.2]

// Sweep a radial / depth profile around a filleted opening. One topology
// handles both the deep rounded cabin walls and the thin pressure seals.
function frame(width:number, height:number, radius:number, profile:[number,number][]) {
  const segments=7, count=4*(segments+1)
  const pos:number[]=[], norm:number[]=[], idx:number[]=[]
  for (let j=1;j<profile.length;j++) {
    const [r0,z0]=profile[j-1], [r1,z1]=profile[j]
    const len=Math.hypot(z1-z0,r0-r1), outer=(z1-z0)/len
    for(let i=0;i<count;i++) {
      const corner=Math.floor(i/(segments+1))
      const a=(corner+i%(segments+1)/segments)*pi/2
      const c=Math.cos(a),s=Math.sin(a)
      const x=(width/2-radius)*(corner===0||corner===3?1:-1)
      const y=(height/2-radius)*(corner<2?1:-1)
      const start=pos.length/3, next=i+1===count ? start-2*i : start+2
      pos.push(x+c*(radius+r0),y+s*(radius+r0),z0,x+c*(radius+r1),y+s*(radius+r1),z1)
      for(let k=0;k<2;k++)norm.push(c*outer,s*outer,(r0-r1)/len)
      idx.push(start,next,start+1,next,next+1,start+1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
  g.setIndex(idx)
  return g
}

function buildCabin(b:Batch, paint:Finish) {
  const offset:[number,number,number]=[0,2,0]
  b.add(frame(10,4.8,.8,[[0,5.1],[0,-5.1]]),pearl,offset)
  const beam=frame(10,4.8,.8,[[0,.18],[-.08,.16],[-.13,.12],[-.13,-.12],[-.08,-.16],[0,-.18]])
  const fascia=frame(9.75,4.55,.675,[[0,.108],[-.06,.086],[-.06,-.086],[0,-.108]])
  const trace=frame(9.62,4.42,.61,[[0,.014],[0,-.014]])
  for(const z of [-4.8,-2.4,0,2.4,4.8]) {
    b.add(beam,carbon,[0,2,z])
    b.add(fascia,enamel,[0,2,z])
    b.add(trace,Math.abs(z)>4?teal:steel,[0,2,z])
  }
  for(const side of sides) {
    b.at([side*5,0,0],[0,-side*pi/2,0],()=>{
      b.box([0,.29,.06],[9.78,.58,.164],carbon)
      b.box([0,.38,.15],[9.78,.13,.063],steel)
      b.box([0,.19,.16],[9.76,.036,.046],teal)
      for(const x of [-3.6,-1.2,1.2,3.6]) {
        b.box([x,1.93,.02],[2.01,2.66,.12],enamel,.059)
        b.box([x,1.1,.084],[2,.152,.018],paint)
        b.box([x,3.43,.048],[2.06,.34,.16],carbon,.064)
        b.box([x,3.43,.125],[1.68,.212,.052],petrol,.026)
        b.box([x,3.43,.154],[1.42,.115,.03],cold,.015)
        for(const d of sides) {
          b.box([x+d*.92,3.43,.127],[.042,.144,.014],orange)
          b.box([x+d*.77,2.94,.083],[.15,.05,.02],gunmetal,.01)
        }
        b.box([x,2.54,.08],[.96,.315,.046],pearl,.023)
        for(let i=-5;i<=5;i++)b.box([x+i*.073,2.54,.105],[.038,.167,.01],gunmetal)
      }
    })
    b.box([side*3.04,4.25,0],[.91,.32,9.95],carbon,.09)
    b.box([side*3.04,4.095,0],[.67,.083,9.95],petrol,.036)
    b.box([side*3.04,4.05,0],[.32,.05,9.95],cold,.023)
    b.box([side*1.86,4.185,0],[.115,.11,9.95],gunmetal)
    for(const z of [-4.8,-2.4,0,2.4,4.8]) {
      b.box([side*3.04,4.044,z],[.87,.103,.208],gunmetal,.038)
      b.box([side*3.04,3.99,z],[.56,.015,.04],paint)
    }
  }
  for(const z of [-3.6,-1.2,1.2,3.6]) {
    b.box([0,4.285,z],[3.48,.22,1.98],enamel,.1)
    b.box([0,4.17,z],[2.65,.065,.57],gunmetal,.032)
    b.box([0,4.14,z],[2.35,.044,.312],cold,.021)
  }
  b.box([0,2.2,-5.095],[10,4.6,.15],pearl)
  const center:[number,number,number]=[0,2.23,-5.04]
  b.add(frame(8.8,3.74,1.23,[[0,0],[0,.09],[-.05,.16],[-.08,.16],[-.08,0]]),carbon,center)
  b.add(frame(8.8,3.74,1.23,[[-.08,0],[-.08,.17],[-.145,.29],[-.19,.31],[-.28,.31],[-.31,.285]]),enamel,center)
  b.add(frame(8.8,3.74,1.23,[[-.31,.285],[-.31,.22],[-.39,.136],[-.39,0]]),petrol,center)
  b.add(frame(8.8,3.74,1.23,[[-.313,.24],[-.313,.196]]),teal,center)
  for(const d of sides) {
    b.box([d*2.67,2.23,-4.95],[.112,3.11,.117],carbon,.028)
    b.box([d*2.67,2.23,-4.88],[.055,3.11,.04],steel,.018)
    for(const y of [.52,3.94]) {
      b.box([d*1.82,y,-4.73],[.62,.202,.076],paint,.032)
      b.box([d*1.82,y,-4.69],[.22,.052,.012],gasket)
    }
  }
}

function buildHatch(b:Batch,paint:Finish) {
  // Reverse the assembly so the sill projects inwards from the south wall.
  b.at([0,0,5],[0,pi,0],()=>{
    b.box([0,2.2,-.08],[10,4.6,.15],enamel)
    const c:[number,number,number]=[0,1.64,0]
    b.add(frame(3.92,3.96,1.02,[[0,-.01],[0,.1],[-.085,.16],[-.17,.16]]),petrol,c)
    b.add(frame(3.92,3.96,1.02,[[-.17,.16],[-.221,.222],[-.36,.222],[-.41,.165]]),pearl,c)
    b.add(frame(3.92,3.96,1.02,[[-.41,.165],[-.58,.157],[-.58,.014]]),carbon,c)
    b.add(frame(3.92,3.96,1.02,[[-.47,.162],[-.505,.162]]),teal,c)
    b.box([0,1.56,.017],[2.86,3.18,.056],gasket)
    for(const s of sides) {
      b.box([s*.701,1.5,.048],[1.36,3.08,.086],gunmetal,.039)
      b.box([s*.764,1.46,.089],[1.19,2.81,.069],pearl,.034)
      b.box([s*.756,1.22,.125],[1.202,.18,.026],paint)
      b.box([s*.764,1.94,.121],[.86,.7,.089],carbon,.044)
      b.box([s*.764,1.94,.165],[.698,.545,.049],petrol,.024)
      b.box([s*.764,2.153,.19],[.545,.024,.012],teal)
      b.box([s*1.675,1.52,.222],[.217,.72,.081],orange,.037)
      for(const y of [1.33,1.42,1.51,1.6,1.69])b.box([s*1.675,y,.269],[.148,.029,.015],carbon)
      b.box([s*3.31,1.89,.03],[2.35,3.58,.135],pearl,.064)
      b.box([s*3.31,2.6,.095],[2.04,1.2,.076],enamel,.037)
      b.box([s*3.31,1.39,.095],[2.04,1.01,.076],enamel,.037)
      b.box([s*3.31,1.81,.15],[1.93,.062,.038],paint)
      b.box([s*3.31,.54,.095],[1.81,.365,.061],gunmetal,.029)
      for(let i=0;i<4;i++)b.box([s*3.31,.42+i*.079,.13],[1.68,.045,.012],gasket)
      b.at([s*.162,3.18,.247],[0,0,-s*.51],()=>b.box([0,0,0],[.39,.076,.03],cold))
    }
    b.box([0,3.18,.181],[1.37,.38,.12],petrol,.057)
    b.box([2.41,1.54,.174],[.322,.54,.146],carbon,.061)
    b.box([2.41,1.58,.248],[.22,.208,.038],teal,.018)
    b.box([2.41,1.39,.25],[.23,.05,.022],orange)
  })
}

const utilities=`
  uniform float dim;
  float lineAt(float d, float width, float aa) {
    return 1.-smoothstep(width-aa,width+aa,abs(d));
  }
  float pool(vec2 offset) {
    float d=1./(1.+dot(offset,offset));
    return d*d;
  }
  float hash(vec2 p) {
    vec3 t=fract(p.xyx*vec3(.1031,.11369,.13787));
    t+=dot(t,t.yzx+19.19);
    return fract((t.x+t.y)*t.z);
  }
  vec3 mode(vec3 c){
    return c*mix(vec3(1.),vec3(.17,.32,.51),dim);
  }
`

// The ceiling rails and the window appear in the enamel and brushed inlays
// using their reflected directions. No cubemap or screen colour copy.
const hullFragment=`
  varying vec3 p, n, pigment;
  varying vec4 coat;
  ${utilities}
  void main(){
    vec3 N=normalize(n), V=normalize(cameraPosition-p);
    vec3 R=reflect(-V,N);
    float edge=1.-clamp(dot(V,N),0.,1.);
    float fresnel=edge*edge*edge*edge;
    vec3 albedo=pigment;
    vec2 uv=abs(N.y)>.8?p.xz:vec2(abs(N.z)>.8?p.x:p.z,p.y);
    vec2 aa=clamp(fwidth(uv),.001,.04);
    float brush=hash(floor(uv*vec2(24.,340.)))-.5;
    albedo*=1.+.26*brush*coat.b*(1.-smoothstep(.001,.009,aa.y));
    // Butt joints and recessed adjustment screws on the large wall panels.
    if(albedo.g>.38 && abs(N.y)<.08) {
      vec2 tile=abs(fract(uv/vec2(1.2,1.8)+vec2(.5,.38))-.5)*vec2(1.2,1.8);
      float d=min(tile.x,tile.y);
      float a=max(aa.x,aa.y)*.63;
      float pin=length(tile-.061);
      albedo*=1.-.48*lineAt(d,.006,a)+.18*lineAt(d-.013,.005,a)
                  -.65*lineAt(pin,.016,a)+.29*lineAt(pin-.02,.004,a);
    }
    vec3 light=vec3(.44,.56,.62)+.32*max(N.y,0.);
    light+=vec3(.47,.49,.48)*max(0.,dot(N,vec3(-.39,.81,-.44)));
    float window=1.-smoothstep(-5.,-.75,p.z);
    light+=vec3(.14,.36,.54)*window;
    float h=1.98*(fract((p.z+1.2)/2.4)-.5);
    float sconce=pool(vec2(max(0.,abs(h)-.48)*4.,(p.y-3.43)*1.95));
    light+=vec3(.28,.54,.72)*sconce;
    float side=abs(p.x);
    float arch=1.-smoothstep(4.43,5.04,side)*.54;
    float ao=arch*(.47+.53*smoothstep(.0,.94,p.y));
    ao*=1.-.26*smoothstep(3.82,4.4,p.y);
    ao*=1.-.31*smoothstep(4.46,5.06,abs(p.z));
    float gloss=1.-coat.g;
    float width=.015+coat.g*.31;
    vec3 env=mix(vec3(.066,.093,.14),vec3(.48,.66,.71),smoothstep(-.3,.5,R.y));
    env+=vec3(.7,1.12,1.5)*smoothstep(.59,.89,-R.z);
    env+=vec3(2.1,2.5,2.7)*lineAt(abs(R.x)-.7*R.y,.024,width)*smoothstep(.21,.8,R.y);
    vec3 direct=albedo*light*(1.-coat.r*.66);
    vec3 reflection=mix(vec3(.043),albedo,coat.r);
    vec3 c=mode((direct+env*mix(reflection,vec3(.76),fresnel)*gloss)*ao);
    c+=vec3(.018,.13,.155)*sconce;
    c=mix(c,albedo*(1.75-.79*dim),min(coat.a*2.,1.));
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }
`

const panoramaFragment=`
  varying vec3 p;
  uniform float time;
  ${utilities}
  float noiseAt(vec2 uv) {
    vec2 i=floor(uv), t=fract(uv);
    t=t*t*(3.-2.*t);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),t.x),
               mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),t.x),t.y);
  }
  float whorl(vec2 uv){
    mat2 turn=mat2(1.63,1.47,-1.47,1.63);
    float n=.56*noiseAt(uv);
    uv=turn*uv;
    n+=.26*noiseAt(uv);
    uv=turn*uv;
    return n+.127*noiseAt(uv)+.057*noiseAt(turn*uv);
  }
  float stars(vec2 uv){
    vec2 cell=floor(uv);
    vec2 offset=fract(uv)-.23-.54*vec2(hash(cell),hash(cell+14.));
    float flux=hash(cell+68.);
    float spread=max(.058,length(fwidth(uv))*.46);
    return step(.81,flux)*flux*flux*(1.-smoothstep(.0,spread,length(offset)))*min(1.,.09/spread);
  }
  void main(){
    vec3 ray=normalize(p-cameraPosition);
    // The sky follows the viewing ray rather than a fixed image on the glass.
    vec2 sky=ray.xy;
    vec3 c=mix(vec3(.005,.011,.09),vec3(.03,.24,.63),1.-smoothstep(-.1,.23,sky.y));
    float haze=exp(-abs(sky.y+.093)*16.);
    c+=vec3(.38,.63,.72)*haze;
    float dust=whorl(sky*vec2(7.,16.)+3.);
    c+=vec3(.16,.077,.184)*dust*dust*lineAt(sky.y-.36*sky.x,.032,.087);
    c+=vec3(.66,.89,1.)*(stars(sky*46.)+.44*stars(sky*113.));
    vec2 orb=(sky-vec2(.149,.046))*9.3;
    float r=length(orb), aa=clamp(fwidth(r),.001,.07);
    float fringe=abs(r-1.);
    c+=vec3(.15,.55,1.)*exp(-fringe*9.);
    vec2 spin=mat2(.959,-.283,.283,.959)*orb;
    vec2 ring=vec2(spin.x,spin.y*5.42);
    float radius=length(ring);
    float bandAA=clamp(fwidth(radius),.008,.4);
    float bands=lineAt(radius-1.68,.26,bandAA)*.38+lineAt(radius-2.05,.04,bandAA)*.86
        +lineAt(radius-2.21,.016,bandAA)*.82+lineAt(radius-1.8,.058,bandAA)*.56;
    if(r<1.+aa){
      float z=sqrt(max(0.,1.-dot(orb,orb)));
      vec3 n=vec3(orb,z);
      float lit=clamp(.22+dot(n,vec3(-.79,.57,.24)),0.,1.);
      vec2 coords=vec2(spin.x/(z+.95)+time*.0018,spin.y);
      float drift=whorl(coords*5.);
      float land=whorl(coords*9.+drift*2.8);
      float cloud=whorl(coords*vec2(13.,29.)+drift*3.16+land*.95);
      vec3 surface=mix(vec3(.009,.048,.31),vec3(.021,.314,.523),drift);
      surface=mix(surface,vec3(.21,.58,.53),smoothstep(.45,.75,land));
      surface=mix(surface,vec3(.93,.98,1.),smoothstep(.48,.69,cloud));
      vec3 planet=surface*(.13+lit*1.32);
      planet+=vec3(.128,.39,1.)*pow(1.-z,2.)*(.71+lit);
      planet+=vec3(.87,.97,1.)*exp(-fringe*47.)*(.17+lit);
      c=mix(c,planet,1.-smoothstep(1.-aa,1.+aa,r));
    }
    if(spin.y<0.||r>1.) {
      bands*=.7+.3*noiseAt(vec2(radius*65.,3.));
      c=mix(c,mix(vec3(.31,.59,.94),vec3(1.,.897,.69),smoothstep(-.7,.7,-orb.x)),bands);
    }
    // Distant ridges break the horizon. Icy facets face the bright left rim.
    float ridge=whorl(vec2(sky.x*33.,1.41));
    float horizon=-.118+.076*ridge+.02*sin(31.*sky.x);
    float heightAA=clamp(fwidth(sky.y),.001,.008);
    vec3 cliffs=mix(vec3(.058,.141,.293),vec3(.55,.84,.98),ridge);
    c=mix(c,cliffs,smoothstep(-heightAA,heightAA,horizon-sky.y));
    float nearRidge=-.158+.076*whorl(vec2(sky.x*31.,3.1));
    c=mix(c,vec3(.018,.077,.187),smoothstep(-heightAA,heightAA,nearRidge-sky.y));
    vec2 uv=vec2(p.x,p.y-2.23);
    float reflection=lineAt(abs(uv.x-uv.y*.17)-3.6,.13,.18);
    float rim=length(max(abs(uv)-vec2(3.17,.64),0.));
    c+=vec3(.15,.53,.65)*(.14*reflection+smoothstep(.63,.88,rim)*.26);
    c*=1.-.24*dim;
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }
`

const planeVertex=`
  varying vec3 p;
  void main(){
    p=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`

const deckFragment=`
  varying vec3 p;
  uniform vec2 player;
  uniform vec3 paint;
  ${utilities}
  float softBox(vec2 q, vec2 halfSize) {
    vec2 offset=max(vec2(0.),abs(q)-halfSize);
    return pool(offset*2.44);
  }
  void main(){
    vec2 q=p.xz, a=abs(q);
    float aa=clamp(max(fwidth(q.x),fwidth(q.y))*.6,.001,.05);
    vec2 uv=q/vec2(1.6,1.2)+.5;
    vec2 tile=abs(fract(uv)-.5)*vec2(1.6,1.2);
    vec2 m=vec2(.8,.6)-tile;
    float d=min(min(m.x,m.y),(m.x+m.y-.105)*.707);
    float seam=lineAt(d,.008,aa), bevel=lineAt(d-.024,.008,aa);
    float fastener=length(m-.095);
    float bolt=lineAt(fastener,.023,aa);
    float lock=lineAt(fastener-.029,.005,aa);
    float apron=smoothstep(2.32,2.41,a.x);
    float grain=(hash(floor(q*vec2(140.,389.)))-.5)*(1.-smoothstep(.001,.009,aa));
    vec3 base=mix(vec3(.186,.254,.291),vec3(.073,.118,.141),apron);
    base*=.87+.14*hash(floor(uv))+.09*grain;
    // Recessed, staggered non-slip lozenges fade before sub-pixel aliasing.
    vec2 grip=q*vec2(13.,19.);
    grip.x+=.5*mod(floor(grip.y),2.);
    vec2 t=abs(fract(grip)-.5);
    float tread=(1.-smoothstep(.125,.39,t.x*.59+t.y))*(1.-smoothstep(.004,.019,aa));
    base*=1.-.245*tread*smoothstep(.065,.092,d);
    base*=1.-.89*seam+.41*bevel-.75*bolt+.41*lock;
    float rail=a.x-1.56;
    float slot=lineAt(rail,.115,aa);
    base=mix(base,vec3(.018,.041,.056),slot);
    base=mix(base,paint,.78*lineAt(rail-.14,.025,aa));
    float seamZ=fract(q.y/1.2+.5);
    float guide=lineAt(rail,.025,aa)*lineAt(seamZ-.5,.398,aa);
    float gate=lineAt(a.x,.92,aa)*lineAt(a.y-3.94,.11,aa);
    float chevron=lineAt(fract(3.*(q.x+q.y*.63))-.5,.23,aa*3.);
    if(q.y>0.)base=mix(base,mix(vec3(.025,.04,.057),vec3(.96,.41,.075),chevron),gate);
    float ring=abs(length(q)-1.19);
    float ticks=lineAt(ring,.058,aa)*lineAt(min(a.x,a.y),.27,aa);
    base=mix(base,paint,.74*max(ticks,lineAt(ring,.016,aa)));
    vec3 c=base*vec3(.89,.97,1.02);
    float light=pool(vec2((a.x-3.04)*1.16,2.5*(fract(q.y/2.4)-.5)));
    c+=vec3(.051,.077,.087)*light;
    c+=vec3(.04,.105,.16)*pool(vec2(q.x*.22,(q.y+4.75)*.53));
    // Project the ceiling and the panoramic window onto a brushed deck.
    vec3 V=normalize(cameraPosition-p);
    float edge=1.-clamp(V.y,0.,1.);
    vec2 roof=q-V.xz*(4.1/max(.01,V.y));
    float streak=lineAt(abs(roof.x)-3.04,.32,.79)*lineAt(roof.y,4.7,1.8);
    streak+=lineAt(roof.x,1.08,.73)*lineAt(fract(roof.y/2.4)-.5,.096,.177)*lineAt(roof.y,4.7,1.8);
    c+=vec3(.25,.32,.35)*streak*(.25+.75*edge)*(1.+.3*grain);
    vec2 portal=vec2(q.x,0.)+vec2(-V.x,V.y)*(q.y+5.)/max(V.z,.001);
    float glass=pool(vec2(portal.x*.225,(portal.y-2.2)*.68))*smoothstep(.03,.4,V.z);
    c+=vec3(.08,.28,.47)*glass*(.18+edge*edge)*(1.+.36*grain);
    float edgeAO=smoothstep(.0,.92,5.-max(a.x,a.y));
    c=mode(c)*(.27+.73*edgeAO);
    c+=vec3(.025,.114,.164)*pool(vec2(rail*4.6,0.));
    c=mix(c,vec3(.12,.91,.96)*(.9-.39*dim),guide);
    // Fixed footprints mirror the workstations. Player contacts stay live.
    c*=1.-.78*softBox(q-vec2(0.,-3.7),vec2(1.14,.44));
    c*=1.-.81*softBox(q-vec2(-4.,-.5),vec2(.57,1.69));
    c*=1.-.81*softBox(q-vec2(4.,.65),vec2(.56,1.14));
    c*=1.-.86*pool((vec2(a.x,q.y)-vec2(3.85,-3.8))*1.63);
    vec2 stepDelta=q-player;
    c*=1.-.96*pool(stepDelta*vec2(1.96,2.52));
    c*=1.-.48*pool((stepDelta-vec2(.21,.36))*vec2(1.76,1.21));
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }
`

export function createHabitatShell(scene:T.Scene, accent:number) {
  const root=new T.Group()
  root.name='Observation cabin'
  const dim={value:0}, time={value:0}, player={value:new T.Vector2()}
  const key=new T.DirectionalLight(0xffedd6,2.16)
  key.position.set(-3,8,4)
  const fill=new T.HemisphereLight(0xc1f5ff,0x72869d,1.61)
  const rim=new T.DirectionalLight(0x80daff,1.45)
  rim.position.set(2,3,-6)
  root.add(key,fill,rim)
  const paint:Finish=[accent,.2,.35,.4]
  const batch=new Batch()
  buildCabin(batch,paint)
  buildHatch(batch,paint)
  const walls=batch.mesh(new T.ShaderMaterial({
    uniforms:{dim},vertexColors:true,
    vertexShader:`
      attribute vec4 finish;
      varying vec3 p, n, pigment;
      varying vec4 coat;
      void main(){
        p=position;
        n=normal;
        pigment=color;
        coat=finish;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:hullFragment,
  }))
  walls.castShadow=walls.receiveShadow=false
  walls.renderOrder=1
  const floor=new T.Mesh(new T.PlaneGeometry(10,10).rotateX(-pi/2),new T.ShaderMaterial({
    uniforms:{dim,player,paint:{value:new T.Color(accent)}},
    vertexShader:planeVertex,fragmentShader:deckFragment,
  }))
  // Overlap the inner rubber seal by 2 cm to hide the pane's perimeter.
  const pane=new T.Shape()
  for(let i=0;i<4;i++){
    const x=i===0||i===3?3.17:-3.17, y=i<2?.64:-.64
    pane.absarc(x,y,.86,i*pi/2,(i+1)*pi/2,false)
  }
  const glass=new T.Mesh(new T.ShapeGeometry(pane,8).translate(0,2.23,-4.995),new T.ShaderMaterial({
    uniforms:{dim,time},vertexShader:planeVertex,fragmentShader:panoramaFragment,
  }))
  root.add(walls,floor,glass)
  scene.add(root)
  return {
    update(seconds:number,playerX:number,playerZ:number,night:boolean){
      time.value=seconds
      player.value.set(playerX,playerZ)
      const level=night?1:0
      if(dim.value===level)return
      dim.value=level
      key.intensity=night ? .66 : 2.16
      fill.intensity=night ? .97 : 1.61
      rim.intensity=night ? 1.21 : 1.45
    },
    dispose(){
      scene.remove(root)
      for(const mesh of [walls,glass,floor]){
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    }
  }
}
