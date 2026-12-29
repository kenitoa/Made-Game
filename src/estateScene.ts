import * as T from 'three'
import {
  Batch, brass, carbon, cold, enamel, glow, gunmetal, iron, orange, pearl, steel, surface, teal, type Finish,
} from './baseSurface'
import type { Piece, Theme } from './estate'

type Kind = Piece['kind']
const sides = [-1, 1]
const quarter = Math.PI / 2
const spruce: Finish = [0x256777, .22, .43, .25]
const wood: Finish = [0xd6a16a, .04, .65, .25]
const textile: Finish = [0x398c99, 0, .86, .15]
const linen: Finish = [0xffecdb, 0, .84, .08]
const coral: Finish = [0xe98469, 0, .83, .06]

// A shared local frame keeps joints on the same edge when two tiles
// face one another. North (-Z) is the first wall in each cell.
function partition(b:Batch,kind:Kind) {
  b.at([0,.12,-1],[0,0,0],()=>{
    b.box([0,2.402,0],[1.998,.196,.18],carbon,.025)
    b.box([0,2.452,0],[1.88,.065,.21],steel,.021)
    b.box([0,2.36,0],[1.29,.032,.198],kind==='door'?teal:glow)
    for(const side of sides){
      b.box([side*.93,1.17,0],[.126,2.34,.17],gunmetal,.026)
      b.box([side*.93,1.18,0],[.076,2.18,.19],pearl,.018)
      b.box([side*.93,.33,0],[.098,.19,.203],orange)
    }
    if(kind==='door'){
      for(const side of sides){
        b.box([side*.758,1.17,0],[.227,2.34,.172],enamel,.034)
        b.box([side*.713,1.18,0],[.047,2.02,.18],spruce)
        b.box([side*.713,1.6,0],[.021,.83,.192],teal)
        b.box([side*.815,1.075,0],[.11,.272,.232],carbon,.02)
        b.box([side*.815,1.114,0],[.07,.09,.245],teal)
        b.at([side*.627,2.209,0],[0,0,-side*.785],()=>{
          b.box([0,0,0],[.121,.32,.18],enamel,.036)
        })
      }
      b.box([0,2.267,0],[1.36,.153,.16],enamel,.025)
      b.box([0,2.265,0],[.38,.072,.17],spruce)
      b.box([0,.01,0],[1.34,.02,.21],brass)
      return
    }
    b.box([0,.145,0],[1.81,.29,.169],gunmetal,.022)
    b.box([0,.196,0],[1.78,.056,.185],spruce)
    b.box([0,.286,0],[1.78,.042,.185],steel)
    if(kind==='window'){
      b.box([0,.417,0],[1.76,.269,.148],enamel,.02)
      b.box([0,2.182,0],[1.76,.32,.148],enamel,.02)
      for(const side of sides)b.box([side*.811,1.29,0],[.13,1.57,.16],spruce,.03)
      for(const y of [.568,2])b.box([0,y,0],[1.742,.088,.187],spruce,.022)
      b.box([0,.545,0],[1.77,.058,.286],wood,.018)
      b.box([0,1.72,0],[1.57,.034,.066],steel)
      return
    }
    b.box([0,1.308,0],[1.76,2.06,.14],enamel,.04)
    b.box([0,.815,0],[1.754,.168,.151],spruce)
    b.box([0,.955,0],[1.754,.036,.151],brass)
    for(const side of sides){
      b.box([side*.691,1.918,0],[.121,.074,.16],iron,.016)
      b.box([side*.691,1.918,0],[.064,.021,.17],cold)
    }
    for(let i=-3;i<=3;i++)b.box([i*.078,.486,0],[.039,.159,.15],gunmetal)
  })
}

function furnishing(b:Batch,kind:Kind){
  switch(kind){
    case 'bed':
      b.box([0,.254,0],[1.18,.268,1.64],gunmetal,.053)
      b.box([0,.328,0],[1.34,.155,1.774],wood,.064)
      b.box([0,.446,.025],[1.28,.187,1.708],linen,.086)
      b.box([0,.487,-.831],[1.33,.73,.107],spruce,.05)
      b.box([0,.535,.245],[1.313,.159,1.244],textile,.076)
      b.box([0,.608,-.245],[1.319,.083,.221],pearl,.037)
      b.box([0,.608,.654],[1.322,.042,.137],coral,.02)
      for(const side of sides)b.box([side*.303,.579,-.589],[.53,.129,.327],linen,.063)
      break
    case 'sofa':
      b.box([0,.238,-.25],[1.57,.236,.709],wood,.054)
      b.box([0,.373,-.25],[1.731,.18,.86],spruce,.078)
      b.at([0,.705,-.541],[-.13,0,0],()=>{
        b.box([0,0,0],[1.664,.586,.209],textile,.087)
      })
      for(const side of sides){
        b.box([side*.378,.496,-.185],[.738,.188,.692],textile,.086)
        b.box([side*.805,.514,-.25],[.152,.457,.874],spruce,.069)
        b.at([side*.528,.741,-.317],[-.18,.22*side,.16*side],()=>{
          b.box([0,0,0],[.373,.369,.152],side<0?coral:linen,.073)
        })
      }
      break
    case 'desk':
      for(const side of sides){
        b.box([side*.679,.471,-.42],[.144,.702,.669],gunmetal,.048)
        b.box([side*.679,.196,-.42],[.181,.142,.693],pearl,.022)
      }
      b.box([0,.84,-.42],[1.596,.108,.81],wood,.031)
      b.box([0,.942,-.64],[.171,.19,.12],iron)
      b.box([0,1.239,-.643],[1.239,.612,.106],carbon,.05)
      b.box([0,1.239,-.584],[1.159,.532,.014],spruce)
      for(let i=0;i<9;i++)b.box([i*.062-.481,1.061+i*.013,-.573],[.041,.095+i*.026,.012],teal)
      for(let i=0;i<4;i++)b.box([.305,1.405-i*.065,-.573],[.371-i*.052,.016,.012],i?cold:glow)
      b.box([0,.913,-.198],[.78,.04,.227],carbon,.014)
      for(let j=0;j<3;j++)b.strip(0,.935,-.259+j*.056,.692,.031,iron)
      b.drum([.6,.984,-.301],.075,.18,enamel)
      b.drum([.6,1.077,-.301],.06,.007,carbon)
      break
    case 'lamp':
      b.drum([0,.175,0],.24,.11,gunmetal,.183)
      b.drum([0,.93,0],.041,1.447,brass)
      b.drum([0,1.666,0],.217,.51,glow,.132)
      b.drum([0,1.404,0],.224,.055,spruce)
      b.drum([0,1.923,0],.145,.049,brass)
      break
    case 'planter': {
      b.box([0,.283,0],[1.427,.326,.599],spruce,.07)
      b.box([0,.48,0],[1.54,.172,.702],enamel,.052)
      b.box([0,.56,0],[1.416,.061,.593],carbon,.019)
      const leaf=new T.IcosahedronGeometry(1)
      for(let j=0;j<5;j++){
        const x=(j-2)*.255
        for(let k=0;k<6;k++)b.at([x,.68,0],[0,(k+j)*2.4,0],()=>{
          b.at([0,0,.105],[k*.13+.29,0,0],()=>{
            b.add(leaf,[k%2?0x719936:0x399169,0,.76,.2],[0,.076,0],[.072,.218,.049])
          })
        })
        b.add(leaf,j%2?glow:coral,[x,.959,.017],[.072,.106,.072])
      }
    }
  }
}

function blueprint(kind:Kind,material:T.Material){
  const b=new Batch()
  if(kind==='floor'){
    b.box([0,.056,0],[1.996,.11,1.996],gunmetal)
    b.box([0,.105,0],[1.993,.03,1.993],wood)
    for(let i=-1;i<=1;i++)b.strip(i*.563,.121,0,.026,1.99,[0xb78559,.14,.49,.18])
    for(const x of sides)b.strip(x*.883,.122,0,.024,1.99,brass)
  }else if(kind==='roof'){
    b.box([0,2.667,0],[1.995,.094,1.995],gunmetal)
    b.box([0,2.727,0],[1.966,.105,1.966],pearl,.045)
    b.strip(0,2.781,0,1.684,1.68,steel)
    for(let i=-2;i<=2;i++)b.strip(i*.325,2.783,0,.304,1.618,spruce)
    b.box([0,2.61,0],[.924,.028,.21],glow)
  }else if(kind==='wall'||kind==='door'||kind==='window')partition(b,kind)
  else furnishing(b,kind)
  return b.mesh(material).geometry
}

function docks(scene:T.Scene,material:T.Material){
  const beams=new Batch()
  for(let j=0;j<4;j++)beams.at([0,0,0],[0,j*quarter,0],()=>{
    for(const side of sides){
      beams.box([side*7.14,-1.19,-12.69],[.44,1.52,1.71],carbon)
      beams.box([side*7.14,-.402,-12.82],[.315,.051,1.372],orange)
      beams.box([side*6,-.688,-13.52],[12,.481,.184],steel)
      for(let i=0;i<6;i++){
        const x=side*(i*1.87+1.17)
        beams.box([x,-.503,-15.53],[1.83,.117,4.139],gunmetal)
        for(let k=0;k<9;k++)beams.strip(x,-.44,-17.32+.443*k,1.753,.396,spruce)
        beams.strip(x,-.436,-15.54,.018,4.02,pearl)
        beams.strip(x,-.435,-13.702,1.57,.038,cold)
      }
      const x=side*11.8
      beams.box([x,-.639,-13.64],[.208,.324,3.527],iron)
      beams.drum([x,.26,-13.42],.161,1.724,iron,.07)
      beams.drum([x,1.18,-13.42],.086,.24,teal)
    }
  })
  scene.add(beams.mesh(material))
}

function orchard(scene:T.Scene,material:T.Material){
  const water=new T.MeshStandardMaterial({color:0x52b7c7,roughness:.42})
  water.onBeforeCompile = shader=>{
    shader.vertexShader='varying vec2 lake;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n lake=position.xz;')
    shader.fragmentShader='varying vec2 lake;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=lake*vec2(.924,.364);
      float ripples=sin(p.x*3.+sin(p.y*5.))+sin(p.y*12.+sin(p.x*2.));
      float band=.5+.5*sin(11.*(p.x+p.y)+ripples);
      float bank=smoothstep(12.,16.,max(abs(lake.x),abs(lake.y)));
      diffuseColor.rgb=mix(diffuseColor.rgb*.34,diffuseColor.rgb,bank);
      diffuseColor.rgb+=.02*band+.24*smoothstep(1.7,2.,ripples)*band;
    `)
  }
  const lake=new T.Mesh(new T.PlaneGeometry(215,215).rotateX(-quarter),water)
  lake.position.y=-1.37
  lake.receiveShadow=true
  scene.add(lake)
  let seed=73
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  const terrain=new Batch(),tree=new Batch(),far=new Batch()
  const rock=new T.IcosahedronGeometry(1,0),puff=new T.IcosahedronGeometry(1,1)
  const bark:Finish=[0x643944,.06,.75,.38]
  const grass:Finish=[0x79ad76,0,.89,.1]
  const granite:Finish=[0x718297,.11,.81,.43]
  const petals:Finish[]=[[0xffc6cf,0,.75,.22],[0xec92b2,0,.76,.23],[0xffdce7,0,.66,.1],[0xdc759d,0,.82,.13]]
  // Nearby islands share detailed branches. Distant trees use a smaller
  // silhouette, omit fine petals and never enter the static shadow pass.
  far.add(puff,grass,[0,-.605,0],[3.71,.967,3.416])
  far.rod([0,0,0],[.04,2.85,.17],.237,bark,5)
  for(let i=0;i<5;i++){
    const angle=i*2.4
    far.add(rock,petals[i%3],[1.63*Math.sin(angle),2.63+i*.258,1.38*Math.cos(angle)],[1.974,1.21,1.58])
  }
  far.add(rock,petals[2],[.23,4.36,-.21],[1.72,1.24,1.63])
  tree.add(puff,granite,[0,-.781,0],[3.77,1.02,3.32])
  tree.add(puff,grass,[0,-.531,0],[3.48,.908,3.116])
  for(let j=0;j<15;j++){
    const a=2.4*j, x=Math.cos(a), z=Math.sin(a)
    tree.add(rock,j%3?[0x95b75d,0,.88,.08]:granite,[x*2.9,-.15,z*2.62],[.51,.22+rand()*.39,.56])
    tree.add(rock,j%2?coral:linen,[x*2.36,.242,z*2.03],[.147,.125,.17])
  }
  tree.rod([0,0,0],[.293,1.7,.1],.261,bark)
  tree.rod([.293,1.63,.1],[-.25,3.46,-.12],.156,bark)
  for(let i=0;i<8;i++){
    const angle=2.4*i,h=2.61+i*.281
    const x=Math.cos(angle)*(2.33-.22*i),z=Math.sin(angle)*(2.15-.17*i)
    tree.rod([.12,Math.min(3.36,h-1.298),0],[x*.67,h-.77,z*.67],.093,bark)
    tree.rod([x*.67,h-.77,z*.67],[x,h,z],.079,bark,6)
    tree.add(puff,petals[i%2],[x,h,z],[1.494,.861,1.434])
    for(let k=0;k<9;k++){
      const a=k*2.4
      const y=rand()*.961-.251
      tree.add(rock,petals[Math.floor(rand()*4)],[x+Math.sin(a)*1.11,h+y,z+Math.cos(a)*1.15],[.499,.386,.461])
    }
  }
  const islands=[[-11,-16,1.35],[2,-17,.91],[10,-19,1.33],[-17,1,1.01],[17,10,1.21],[0,18,1.17],[-18,12,.78],[21,-6,1.28]]
  const distant:number[][]=[]
  for(let j=0;j<31;j++){
    const a=j*2.4,r=26+rand()*11
    distant.push([r*Math.sin(a),r*Math.cos(a),.62+rand()*1.27])
    terrain.add(rock,j%3?granite:grass,[Math.sin(a)*54,-2,Math.cos(a)*54],[12,5+rand()*10,14])
  }
  function plant(batch:Batch,locations:number[][],close:boolean){
    const instance=new T.InstancedMesh(batch.mesh(material).geometry,material,locations.length)
    const m=new T.Matrix4(),scale=new T.Vector3()
    locations.forEach(([x,z,s],i)=>{
      instance.setMatrixAt(i,m.makeRotationY(i*2.4).scale(scale.setScalar(s)).setPosition(x,-.791,z))
    })
    instance.castShadow=instance.receiveShadow=close
    scene.add(instance)
  }
  plant(tree,islands,true)
  plant(far,distant,false)
  const mountains=terrain.mesh(material)
  mountains.castShadow=mountains.receiveShadow=false
  scene.add(mountains)
}

function scenery(scene:T.Scene,grove:boolean,material:T.Material){
  scene.fog=new T.FogExp2(grove?0xffddd7:0x263360,grove ? .011 : .005)
  const geometry=new T.SphereGeometry(79,36,24)
  const sky=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 dir;
      void main(){
        dir=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }
    `,
    fragmentShader:`
      varying vec3 dir;
      float hash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
        q+=dot(q,q.yzx+19.19);
        return fract((q.x+q.y)*q.z);
      }
      void main(){
        vec3 d=normalize(dir);
        ${grove?`
          vec3 c=mix(vec3(1.,.78,.65),vec3(.094,.38,.87),smoothstep(-.09,.58,d.y));
          float sun=max(0.,dot(d,normalize(vec3(-.9,.35,-.48))));
          c+=vec3(1.,.7,.38)*(pow(sun,16.)*.34+pow(sun,540.));
        `:`
          vec3 axis=normalize(vec3(-.82,-.26,-.48));
          vec3 u=normalize(cross(axis,vec3(0.,1.,0.)));
          vec2 uv=vec2(dot(d,u),dot(d,cross(u,axis)));
          float haze=sin(d.x*7.+sin(d.y*11.))*.067;
          float cloud=exp(-abs(d.y+dot(d.xz,vec2(-.42,.295))+haze+.31)*8.);
          vec3 c=vec3(.008,.012,.045)+cloud*vec3(.062,.059,.12);
          vec2 stars=(d.xy+d.zz*vec2(.412,.248))*260.;
          float seed=hash(floor(stars));
          float sparkle=1.-smoothstep(.03,.23,length(fract(stars)-.5));
          c+=sparkle*smoothstep(.91,.99,seed)*vec3(.67,.82,1.);
          if(dot(d,axis)>.1){
            vec2 p=uv/.275;
            float r=length(p);
            c+=vec3(.055,.32,.62)*exp(-abs(r-1.)*10.);
            vec2 ring=vec2(dot(p,vec2(.928,.372)),dot(p,vec2(-.372,.928))*3.15);
            float band=length(ring);
            if(r<1.){
              vec3 n=vec3(p,sqrt(max(0.,1.-r*r)));
              float w=p.y+.14*p.x+.029*sin(p.x*6.+sin(p.y*15.))+.006*sin(p.x*24.-p.y*35.);
              float swell=.48+.19*sin(w*21.)+.22*sin(w*13.)+.062*sin(w*159.);
              vec3 pigment=mix(vec3(.055,.23,.49),vec3(.74,.93,1.),swell);
              c=pigment*(.117+max(0.,dot(n,normalize(vec3(-.92,.86,.21)))));
              c+=vec3(.26,.66,1.)*pow(1.-n.z,3.);
            }
            if((r>=1.||ring.y<0.)&&band>1.22&&band<1.86){
              float steps=(1.-smoothstep(.007,.022,abs(band-1.57)))*.45;
              float rings=.35+.135*sin(135.*band)+.178*sin(42.*band)-steps;
              c=mix(c,vec3(1.,.812,.663),max(rings,0.));
            }
          }
        `}
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }
    `,
  })
  const dome=new T.Mesh(geometry,sky)
  dome.frustumCulled=false
  dome.renderOrder=10
  scene.add(dome)
  if(grove)orchard(scene,material)
  else docks(scene,material)
}

function platform(scene:T.Scene,material:T.Material,grove:boolean){
  const b=new Batch()
  const accent=grove?brass:orange
  b.box([0,-.636,0],[24,1.242,24],gunmetal,.24)
  b.box([0,-1.829,0],[22,1.9,22],iron,.31)
  for(let j=0;j<4;j++)b.at([0,0,0],[0,j*quarter,0],()=>{
    for(let i=-5;i<=5;i++){
      const x=i*2
      b.box([x,-.118,-11],[1.985,.233,1.964],grove?pearl:iron,.032)
      b.strip(x,.004,-10.144,1.866,.057,carbon)
      b.strip(x,.004,-11.574,1.923,.159,spruce)
      b.strip(x,.005,-11.574,1.243,.056,j===0?glow:teal)
      b.box([x,-.695,-11.994],[1.784,.19,.04],teal)
    }
    b.box([-11,-.081,-11],[1.997,.161,1.997],carbon,.032)
    b.box([-11,-.021,-11],[1.617,.044,1.617],steel)
    b.strip(-11,.005,-11,1.346,1.346,spruce)
    for(const s of sides){
      b.strip(s*9.613,.005,-10.106,.774,.141,accent)
      b.strip(s*9.93,.005,-9.648,.14,.704,accent)
    }
    for(let i=-2;i<=2;i++)b.strip(-11,.006,-11+.184*i,.871,.056,cold)
  })
  // A pair of gold chevrons on the north approach.
  for(const s of sides)for(const offset of [0,.39]){
    b.at([s*.437,.011,-11.108+offset],[0,-s*.52,0],()=>{
      b.strip(0,0,0,1.1,.19,carbon)
      b.strip(0,.001,0,1.071,.122,glow)
    })
  }
  const trim=b.mesh(material)
  trim.renderOrder=0
  scene.add(trim)
  const grid={value:1}
  const deck=new T.MeshStandardMaterial({color:grove?0x729098:0x495770,roughness:.69})
  deck.onBeforeCompile = shader=>{
    shader.uniforms.guides=grid
    shader.vertexShader='varying vec2 tile;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n tile=position.xz;')
    shader.fragmentShader='uniform float guides; varying vec2 tile;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 d=abs(mod(tile+1.,2.)-1.);
      float aa=max(.0001,length(fwidth(tile))*.54);
      float seam=min(d.x,d.y);
      float joint=1.-smoothstep(.014-aa,.014+aa,seam);
      float node=1.-smoothstep(.084-aa,.084+aa,length(d));
      float corner=1.-smoothstep(.25,.65,seam);
      diffuseColor.rgb*=.95-.17*corner-.28*joint;
      diffuseColor.rgb+=guides*(joint*.24+node*.37)*vec3(.55,.97,1.);
    `)
  }
  const plate=new T.Mesh(new T.PlaneGeometry(20,20).rotateX(-quarter),deck)
  plate.receiveShadow=true
  scene.add(plate)
  return (visible:boolean)=>{grid.value=Number(visible)}
}

function sunlight(scene:T.Scene,grove:boolean){
  const sky=grove?0xfff9ed:0xc2ddff
  const light=new T.DirectionalLight(grove?0xffe1c0:0xffd6b6,grove?2.43:1.87)
  light.position.set(-11,18,8)
  light.castShadow=true
  Object.assign(light.shadow.camera,{left:-17,right:17,top:17,bottom:-17,near:1,far:50})
  light.shadow.mapSize.set(1024,1024)
  light.shadow.bias=-.0007
  light.shadow.normalBias=.027
  light.shadow.autoUpdate=false
  light.shadow.needsUpdate=true
  scene.add(new T.HemisphereLight(sky,grove?0x9fa8b8:0x8f7db4,grove?1.63:1.88),light)
  return light.shadow
}

export function estateScene(theme:Theme){
  const scene=new T.Scene()
  const grove=theme==='grove'
  const shadow=sunlight(scene,grove)
  const finish=surface({value:null},{value:0},{value:1})
  const grid=platform(scene,finish,grove)
  scenery(scene,grove,finish)

  // Each kind is a small instanced pool allocated on first use. A single
  // window pane pass serves both sides of the entire house.
  const pools=new Map<Kind,T.InstancedMesh>()
  const ghostPaint=new T.MeshLambertMaterial({transparent:true,opacity:.64,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-2})
  const ghost=new T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>(undefined,ghostPaint)
  ghost.visible=false
  ghost.renderOrder=9
  scene.add(ghost)
  let panes:T.InstancedMesh|undefined
  function pool(kind:Kind){
    const existing=pools.get(kind)
    if(existing)return existing
    const capacity=kind==='wall'||kind==='door'||kind==='window'?220:100
    const mesh=new T.InstancedMesh(blueprint(kind,finish),finish,capacity)
    mesh.name=kind
    mesh.receiveShadow=mesh.castShadow=true
    mesh.count=0
    mesh.renderOrder=-2
    mesh.frustumCulled=false
    pools.set(kind,mesh)
    scene.add(mesh)
    if(kind==='window'){
      const glass=new T.MeshStandardMaterial({color:0x77bde6,roughness:.13,transparent:true,opacity:.35,
        side:T.DoubleSide,depthWrite:false})
      glass.forceSinglePass=true
      panes=new T.InstancedMesh(new T.PlaneGeometry(1.54,1.4).translate(0,1.4,-1),glass,capacity)
      panes.count=0
      panes.frustumCulled=false
      scene.add(panes)
    }
    return mesh
  }
  const m=new T.Matrix4()
  function rebuild(pieces:readonly Piece[],hideRoof:boolean){
    for(const mesh of pools.values())mesh.count=0
    if(panes)panes.count=0
    for(const p of pieces){
      if(hideRoof&&p.kind==='roof')continue
      const mesh=pool(p.kind)
      m.makeRotationY(-p.turn*quarter).setPosition(p.x*2-9,0,p.z*2-9)
      mesh.setMatrixAt(mesh.count++,m)
      if(panes&&p.kind==='window')panes.setMatrixAt(panes.count++,m)
    }
    for(const mesh of pools.values()){
      mesh.visible=mesh.count>0
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true
    }
    if(panes){
      panes.visible=panes.count>0
      if(panes.visible)panes.instanceMatrix.needsUpdate=true
    }
    shadow.needsUpdate=true
  }
  function preview(p:Piece|undefined,valid:boolean){
    ghost.visible=!!p
    if(!p)return
    ghost.geometry=pool(p.kind).geometry
    ghost.position.set(p.x*2-9,.018,p.z*2-9)
    ghost.rotation.y=-p.turn*quarter
    ghostPaint.color.setHex(valid?0x35ffee:0xff4a51)
    ghostPaint.emissive.setHex(valid?0x06867e:0x9b0903)
  }
  function dispose(){
    const geometries=new Set<T.BufferGeometry>()
    const materials=new Set<T.Material>([ghostPaint,finish])
    scene.traverse(object=>{
      if(!(object instanceof T.Mesh))return
      if(object instanceof T.InstancedMesh)object.dispose()
      geometries.add(object.geometry)
      materials.add(object.material)
    })
    for(const geometry of geometries)geometry.dispose()
    for(const material of materials)material.dispose()
    shadow.dispose()
    pools.clear()
    scene.clear()
  }
  return {scene,rebuild,preview,grid,dispose}
}
