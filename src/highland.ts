import * as T from 'three'
import { Batch, surface, blueGlass, brass, carbon, cold, enamel, gasket, glow, gunmetal, hazard, iron, orange, pearl, steel, teal } from './baseSurface'
import sites from './baseSites.json'
import { floor } from './landscape'

const side = [-1, 1] as const
const deckY = 19.48
const halfRamp = 1.2
const radiusSq = 65 ** 2
const pi = Math.PI

// The control pedestal sits just north of the interaction point. A player
// walking up the centre of the ramp never runs into a collision cylinder.
function consolePost() {
  const s = new Batch()
  s.drum([0,-.317,0],.276,.712,iron,.269,8)
  s.drum([0,.12,0],.42,.34,gunmetal,.32,8)
  s.box([0,.65,0],[.47,.9,.34],orange,.04)
  s.box([0,.59,.17],[.34,.53,.09],carbon)
  s.box([0,.74,.22],[.22,.038,.02],glow)
  s.at([0,1.35,0],[-.42,0,0],()=>{
    s.box([0,0,0],[1.06,.78,.26],pearl,.05)
    s.box([0,0,.14],[.98,.71,.08],carbon,.02)
    s.box([0,0,.188],[.87,.56,.022],blueGlass)
    for(let i=0;i<6;i++) {
      const h=.075+Math.sin(.54*i)*.22
      s.box([-.336+i*.134,h*.5-.18,.208],[.062,h,.014],i<4?teal:glow)
    }
    s.box([0,-.211,.208],[.765,.019,.014],cold)
    for(const sign of side)s.rod([sign*.55,-.275,.14],[sign*.55,.276,.14],.036,iron)
  })
  s.rod([-.32,.96,-.14],[-.32,2.1,-.14],.025,steel)
  s.drum([-.32,2.025,-.14],.051,.14,glow)
  return s
}

function surveyCorners() {
  const s=new Batch()
  for(const i of side)for(const j of side) {
    const x=i*5.83, z=j*4.83
    const y=floor(12+x,114+z)-deckY
    s.drum([x,y+.12,z],.092,.57,iron,.074,6)
    s.drum([x,y+.389,z],.089,.106,orange,.089,6)
    s.box([x,y+.51,z],[.091,.128,.092],glow)
  }
  return s
}

// Walking surface at y=0. Adjustable feet meet the actual south slope,
// which drops by nearly two metres between the NW and SE corners.
function hillDeck(rise:number) {
  const s=new Batch()
  s.box([0,-.204,0],[11.98,.32,9.98],gunmetal,.07)
  for(const sign of side) {
    for(let i=-2;i<=2;i++) {
      const x=i*2.825,z=sign*4.69
      const h=deckY-floor(12+x,114+z)
      s.drum([x,-h,z],.36,.33,gunmetal,.28,8)
      s.drum([x,-h*.5,z],.147,h,iron,.147,8)
      s.drum([x,-h*.63,z],.174,h*.4,steel,.174,8)
      s.rod([x,-h+.08,z],[x+.91*(i>0?-1:1),-.236,z],.072,orange,6)
      s.box([x,-.251,sign*4.944],[.536,.35,.124],pearl)
      s.box([x,-.202,sign*5.012],[.35,.062,.02],teal)
    }
    for(let j=-1;j<=1;j++) {
      const z=j*2.48
      if(sign<0&&!j)continue
      const x=5.74*sign,h=deckY-floor(12+x,114+z)
      s.box([x,-h/2,z],[.268,h+.28,.28],iron)
      s.box([x,-h,z],[.54,.233,.52],carbon)
      s.box([x,-.293,z],[.57,.222,.47],orange)
    }
  }
  for(let c=0;c<6;c++) {
    const x=2*c-5
    for(let j=-2;j<=2;j++) {
      const z=2*j
      s.strip(x,-.016,z,1.982,1.986,carbon)
      s.strip(x,0,z,1.958,1.935,j===0?iron:j%2?pearl:steel)
      for(const sign of side) {
        s.strip(x+.805*sign,.003,z-.79,.207,.046,gunmetal)
        s.strip(x+.805*sign,.003,z+.79,.207,.046,gunmetal)
      }
    }
    for(const sign of side) {
      s.strip(x,.006,sign*.862,1.942,.215,gunmetal)
      s.strip(x,.011,sign*.91,1.86,.032,hazard)
      s.strip(x,.012,sign*.822,1.48,.058,teal)
      if(c<4)s.at([x,.012,sign*.21],[0,sign*.724,0],()=>s.strip(0,0,0,.077,.566,pearl))
    }
  }
  const span=Math.hypot(5,rise)
  s.at([-8.5,-rise/2,0],[0,0,Math.atan2(rise,5)],()=>{
    s.box([0,-.105,0],[span,.19,halfRamp*2],gunmetal)
    for(let i=0;i<16;i++) {
      const x=span*((i+.5)/16-.5)
      s.strip(x,0,0,span/16-.017,2.064,i%3?iron:steel)
      for(const sign of side)s.strip(x,.005,.784*sign,.092,.28,carbon)
    }
    for(const sign of side) {
      s.box([0,0,sign*1.114],[span,.098,.154],orange)
      s.strip(0,.05,sign*1.114,span-.16,.051,glow)
    }
  })
  return s
}

function freightDepot() {
  const s=new Batch()
  // Inset access door, externally latched cargo rails and a bank of vents.
  s.box([0,.113,0],[4.82,.22,3.48],carbon,.062)
  s.box([0,1.492,0],[4.56,2.64,3.17],pearl,.247)
  s.box([0,2.73,0],[4.686,.269,3.272],gunmetal,.082)
  s.box([0,2.942,0],[4.41,.285,3.19],enamel,.117)
  s.box([0,3.102,0],[3.74,.046,2.47],carbon)
  for(let i=-4;i<=4;i++)s.box([i*.388,3.147,0],[.281,.062,2.372],iron)
  for(const sign of side) {
    s.box([sign*1.951,1.51,0],[.27,2.7,3.293],orange,.052)
    s.box([sign*1.457,1.39,1.596],[.558,2.089,.091],gunmetal)
    for(let i=0;i<8;i++)s.box([sign*1.457,.648+i*.196,1.65],[.456,.061,.082],iron)
    s.box([sign*2.263,1.652,0],[.056,.875,2.236],carbon)
    for(let i=-3;i<=3;i++)s.box([sign*2.305,1.652,i*.291],[.068,.697,.131],steel)
    s.box([sign*1.19,2.725,1.663],[1.711,.07,.083],teal)
  }
  s.box([0,1.403,1.612],[2.126,2.347,.193],carbon,.08)
  for(const sign of side) {
    s.box([sign*.474,1.431,1.721],[.916,2.092,.062],iron)
    s.box([sign*.487,1.822,1.761],[.804,.382,.026],blueGlass)
    s.box([sign*.243,1.19,1.772],[.082,.34,.055],brass)
  }
  // Landing lights are recessed into the walkway so neither side is blocked.
  for(let i=0;i<6;i++)for(const sign of side) {
    const x=i*2-1.78,z=3.1+sign*1.125
    s.box([x,.018,z],[.481,.048,.228],gunmetal)
    s.strip(x,.045,z,.333,.084,cold)
  }
  return s
}

function containers() {
  const s=new Batch()
  s.box([0,.098,0],[3.77,.196,2.571],carbon)
  for(const sign of side) {
    const x=sign*.904
    s.box([x,.924,0],[1.691,1.496,2.382],sign>0?orange:iron,.083)
    for(const edge of side) {
      s.box([x+edge*.534,.924,0],[.118,1.548,2.44],gunmetal)
      s.box([x,.982,edge*1.197],[.72,.49,.027],carbon)
      s.box([x,1.015,edge*1.22],[.546,.089,.034],teal)
      for(const y of [.356,1.512])
        s.box([x+edge*.723,y,0],[.258,.108,2.428],steel)
    }
    const end=x+sign*.85
    for(let j=-3;j<=3;j++) {
      s.box([end,.928,j*.298],[.058,.901,.115],gunmetal)
      s.strip(x,1.676,j*.298,.794,.133,steel)
    }
    s.box([end+sign*.03,1.51,-.681],[.04,.126,.644],hazard)
  }
  return s
}

// Pad centred at local (4,0). The wind instrument stays clear of the
// ascent volume, even at the tip of a rotating cup.
function launchPad() {
  const s=new Batch()
  s.drum([4,.076,0],1.805,.146,gunmetal,1.708,32)
  s.drum([4,.174,0],1.674,.091,steel,1.674,32)
  s.drum([4,.22,0],1.397,.02,iron,1.397,32)
  for(let i=0;i<16;i++) {
    s.at([4,0,0],[0,pi*i/8,0],()=>{
      s.strip(0,.224,1.523,.45,.122,i%4?teal:hazard)
      s.strip(0,.233,1.176,.058,.245,carbon)
    })
  }
  for(const sign of side) {
    s.strip(4+sign*.41,.238,0,.123,1.345,enamel)
    s.strip(4,.237,0,.74,.133,enamel)
  }
  s.drum([3.5,.228,-3.42],1.124,.428,gunmetal,.869,8)
  s.drum([3.5,.548,-3.42],.713,.247,orange,.648,8)
  s.drum([3.5,2.514,-3.42],.19,3.978,steel,.095,10)
  for(const sign of side)s.rod([3.5+sign*.74,.365,-3.42],[3.5,2.126,-3.42],.052,pearl)
  for(let i=0;i<4;i++)s.drum([3.5,.92+i*.83,-3.42],.208-i*.017,.174,i%2?teal:carbon)
  s.box([3.5,2.693,-3.42],[1.794,.082,.1],iron)
  for(const sign of side) {
    s.drum([3.5+sign*.831,2.916,-3.42],.158,.672,pearl,.158,8)
    s.drum([3.5+sign*.831,3.174,-3.42],.169,.09,orange,.169,8)
  }
  s.drum([3.5,4.77,-3.42],.109,.212,glow)
  return s
}

function anemometer(){
  const s=new Batch()
  const cup=new T.SphereGeometry(.192,8,5,0,pi*2,0,pi/2)
  s.drum([0,0,0],.146,.219,gunmetal)
  for(let i=0;i<3;i++) {
    s.at([0,0,0],[0,2*pi*i/3,0],()=>{
      s.rod([0,0,0],[.8,0,0],.034,iron)
      s.at([.839,0,0],[pi/2,0,0],()=>{
        s.add(cup,orange,[0,0,0])
        s.drum([0,0,0],.191,.029,carbon)
      })
    })
  }
  return s
}

function yardShell() {
  const s=new Batch()
  // The hull is centred four metres behind the threshold. Its skirt
  // extends below the lowest terrain sample at the rear of the building.
  s.box([0,1.833,-4.06],[9.52,5.904,7.788],iron,.724)
  s.box([0,-.282,-4.068],[9.785,1.512,7.832],gunmetal,.123)
  s.box([0,4.691,-4.046],[7.716,.451,7.822],pearl,.141)
  for(let i=0;i<5;i++) {
    const z=-.43-i*1.784
    s.box([0,4.943,z],[7.824,.184,.306],steel)
    for(const sign of side) {
      s.box([sign*4.785,2.064,z],[.343,3.654,.307],i%2?pearl:orange,.042)
      s.at([sign*4.367,4.417,z],[0,0,sign*pi/4],()=>s.box([0,0,0],[.351,1.464,.307],steel))
    }
  }
  for(const sign of side) {
    const x=sign*2.352
    s.box([x,4.934,-4.008],[2.15,.174,5.787],carbon)
    for(let j=0;j<12;j++)s.box([x,5.069,-6.5+.449*j],[2,.113,.26],gunmetal)
    s.rod([sign*4.669,.772,-7.971],[sign*4.669,.772,-.057],.122,steel)
    s.rod([sign*4.823,1.113,-7.971],[sign*4.823,1.113,-.057],.077,brass)
    s.box([sign*4.754,2.386,-4.047],[.074,.972,6.701],carbon)
    for(let j=0;j<4;j++) {
      const z=-1.318-j*1.784
      s.box([sign*4.809,2.376,z],[.089,.724,1.282],blueGlass)
      s.box([sign*4.86,2.809,z],[.072,.062,1.087],teal)
    }
  }
  // Recessed blast doors face south. Each half has a latching edge,
  // warning bars and an illuminated guide to the shared entry point.
  s.box([0,2.001,-.284],[7.619,4.303,.483],carbon,.167)
  for(const sign of side) {
    const x=sign*1.544
    s.box([x,1.772,-.057],[3.056,3.48,.103],steel,.039)
    for(let j=0;j<5;j++)s.box([x,.57+j*.573,.015],[2.837,.502,.072],iron)
    s.box([sign*.188,1.784,.067],[.177,3.327,.083],gunmetal)
    s.box([sign*.183,1.716,.116],[.064,2.549,.031],teal)
    s.box([sign*3.31,1.82,-.084],[.41,3.788,.488],orange,.052)
    s.box([sign*3.31,1.592,.19],[.244,2.858,.11],gunmetal)
    for(let j=0;j<4;j++)
      s.at([sign*3.31,.585+j*.581,.251],[0,0,sign*.467],()=>s.box([0,0,0],[.202,.139,.026],hazard))
    for(const edge of side)
      s.at([sign*1.524,1.68+edge*.333,.067],[0,0,sign*edge*.74],()=>s.box([0,0,0],[1.024,.175,.02],enamel))
    s.box([sign*4.023,1.456,-.097],[.709,2.26,.344],gunmetal,.085)
    for(let j=0;j<7;j++)s.box([sign*4.023,.595+j*.185,.087],[.582,.057,.092],steel)
    s.box([sign*4.023,2.166,.082],[.497,.415,.104],blueGlass)
    s.box([sign*4.023,2.209,.147],[.376,.071,.036],glow)
    s.box([sign*1.703,3.812,.148],[2.949,.116,.101],cold)
    s.drum([sign*3.495,4.961,-.665],.161,.46,gunmetal)
    s.drum([sign*3.495,5.292,-.665],.132,.215,glow)
  }
  s.box([0,4.06,-.103],[7.273,.32,.66],pearl,.077)
  s.box([0,3.754,-.034],[6.564,.291,.284],gunmetal)
  s.box([0,.144,-.132],[6.67,.173,.491],steel)
  return s
}

export function createHighland(scene:T.Scene) {
  const hill=sites.find(p=>p.id==='P2-hill')!
  const yard=sites.find(p=>p.id==='P2-yard')!
  const cx=hill.x+8, cz=hill.z
  const postZ=cz-1.38, postY=floor(hill.x,postZ)
  const toeY=Math.max(floor(cx-11,cz-halfRamp),floor(cx-11,cz+halfRamp))+.025
  const rise=deckY-toeY
  const doorY=floor(yard.x,yard.z)
  const landing={x:0,z:0}

  // Only create a building once it has been unlocked and approached.
  // The PBR finish shares the workshop shader, without a second metal map.
  const power={value:1}
  const material=surface({value:null},{value:0},power)
  const group=new T.Group()
  group.name='Highland outpost'
  scene.add(group)
  let stage=-1, hasFreight=false
  let terminal:T.Mesh|undefined, stakes:T.Mesh|undefined, deck:T.Mesh|undefined
  let depot:T.Mesh|undefined, boxes:T.Mesh|undefined, pad:T.Mesh|undefined
  let rotor:T.Mesh|undefined, hangar:T.Mesh|undefined
  function install(name:string,s:Batch,x:number,y:number,z:number) {
    const mesh=s.mesh(material)
    mesh.name=name
    mesh.position.set(x,y,z)
    mesh.castShadow=mesh.receiveShadow=false
    group.add(mesh)
    return mesh
  }
  function step(x:number,z:number,level:number,shift:number,loaded:boolean,reduced:boolean,dt:number) {
    stage=level
    hasFreight=loaded
    const nearHill=(x-cx)**2+(z-cz)**2<radiusSq
    const nearYard=(x-yard.x)**2+(z-yard.z)**2<radiusSq
    group.visible=nearHill||nearYard
    if(!group.visible)return
    const light=shift===3 ? 1.26 : shift===2 ? .91 : shift===1 ? .59 : .73
    power.value=nearHill&&stage<0 ? .18 : light
    if(nearYard)hangar??=install('P2-yard',yardShell(),yard.x,doorY,yard.z-1)
    if(hangar)hangar.visible=nearYard
    if(nearHill) {
      terminal??=install('P2-hill',consolePost(),hill.x,postY,postZ)
      if(stage<1)stakes??=install('Survey boundary',surveyCorners(),cx,deckY,cz)
      if(stage>=1)deck??=install('Highland deck',hillDeck(rise),cx,deckY,cz)
      if(stage>=2) {
        depot??=install('Freight depot',freightDepot(),cx-3.22,deckY,cz-3.1)
        if(loaded)boxes??=install('Freight',containers(),cx-2.38,deckY,cz+2.97)
      }
      if(stage>=3) {
        pad??=install('Launch pad',launchPad(),cx,deckY,cz)
        rotor??=install('Anemometer',anemometer(),cx+3.5,deckY+4.519,cz-3.42)
        if(!reduced)rotor.rotation.y=(rotor.rotation.y+dt*(1.26+.48*shift))%(pi*2)
      }
    }
    if(terminal) {
      terminal.visible=nearHill
      terminal.position.y=stage>=1?toeY+rise*.6:postY
    }
    if(stakes)stakes.visible=nearHill&&stage<1
    if(deck)deck.visible=nearHill&&stage>=1
    if(depot)depot.visible=nearHill&&stage>=2
    if(boxes)boxes.visible=nearHill&&stage>=2&&loaded
    if(pad)pad.visible=nearHill&&stage>=3
    if(rotor)rotor.visible=nearHill&&stage>=3
  }

  function ground(x:number,z:number) {
    if(stage<1||x<cx-11||x>cx+6||Math.abs(z-cz)>5)return
    if(x<cx-6) {
      if(Math.abs(z-cz)<=halfRamp)return toeY+rise*(x-cx+11)/5
      return
    }
    if(stage>=3&&(x-cx-4)**2+(z-cz)**2<=1.805**2)return deckY+.23
    return deckY
  }

  function occupied(x:number,z:number,y=-Infinity) {
    // Include walking clearance at the steel skirts and front door, while
    // leaving the anchor itself and the middle of the deck walkable.
    if(Math.abs(x-yard.x)<5.26&&z>yard.z-9.28&&z<yard.z-.46)return y<doorY+5.4
    if(Math.abs(x-hill.x)<.82&&Math.abs(z-postZ)<.65)return y<(stage>=1?deckY:postY)+2.16
    if(stage<2||Math.abs(x-cx)>6.3||Math.abs(z-cz)>5.3)return false
    if(Math.abs(x-cx+3.22)<2.7&&Math.abs(z-cz+3.1)<2.04)return y<deckY+3.23
    if(hasFreight&&Math.abs(x-cx+2.38)<2.16&&Math.abs(z-cz-2.97)<1.58)return y<deckY+1.75
    return stage>=3&&y<deckY+5&&(x-cx-3.5)**2+(z-cz+3.42)**2<1.41**2
  }

  function safeLanding(x:number,z:number) {
    if(!occupied(x,z))return
    if(Math.abs(x-yard.x)<5.26) {
      landing.x=yard.x
      landing.z=yard.z+1
    }else{
      landing.x=T.MathUtils.clamp(x,cx-5.65,cx+5.65)
      landing.z=cz
    }
    return landing
  }

  // Reuse movement clearance for the follow camera, including the round
  // mast base. Probe only near a structure, then refine the first contact.
  function clearance(x:number,z:number,dx:number,dz:number,length:number,y:number) {
    if((x-cx)**2+(z-cz)**2>(length+10)**2&&
       (x-yard.x)**2+(z-yard.z)**2>(length+11)**2)return length
    let from=0
    while(from<length) {
      let to=Math.min(from+.25,length)
      if(occupied(x+dx*to,z+dz*to,y)) {
        for(let i=0;i<5;i++) {
          const mid=(from+to)*.5
          if(occupied(x+dx*mid,z+dz*mid,y))to=mid
          else from=mid
        }
        return Math.min(length,Math.max(.15,from))
      }
      from=to
    }
    return length
  }

  function dispose() {
    group.removeFromParent()
    for(const mesh of group.children)if(mesh instanceof T.Mesh)mesh.geometry.dispose()
    group.clear()
    material.dispose()
  }
  return {step,ground,occupied,safeLanding,clearance,dispose}
}
