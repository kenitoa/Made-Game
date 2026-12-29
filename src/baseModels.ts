import * as T from 'three'
import { modules, type Base, type Building, type ModuleKind } from './base'
import { floor } from './landscape'
import sites from './baseSites.json'
import { brushedMetal, metalSheet } from './architecture'

import {
  Batch, type Finish, surface, glazing, head, enamel, pearl, steel, iron, gunmetal,
  carbon, gasket, orange, hazard, brass, blueGlass, teal, glow, cold,
} from './baseSurface'

const pi = Math.PI
const sides = [-1, 1] as const
const deckY = 4.8

// Local x/z origin at the centre of the deck, top of walking surface y = 0.
function deck(material: T.Material) {
  const s = new Batch()
  s.box([0,-.17,0], [11.99,.26,9.99], carbon, .045)
  for (const side of sides) {
    s.box([0,-.17,side*4.97],[11.82,.14,.09],iron)
    s.box([side*5.97,-.17,0],[.09,.14,9.83],iron)
    for (let i = 0; i < 7; i++) {
      const x = (i-3)*1.93, z = side*4.77
      s.drum([x,-.55,z], .139, .78, gunmetal, .139, 8)
      s.box([x,-.34,z],[.39,.18,.39],steel)
      s.box([x,-.159,side*4.988],[.34,.245,.11],i % 3 ? pearl : orange)
      s.rod([x,-.5,z],[x*.90,-.21,z],.054,iron,6)
    }
    for (let i = -2; i <= 2; i++) {
      const z = i*1.94
      s.box([side*5.76,-.55,z],[.22,.74,.35],iron)
      s.box([side*5.97,-.17,z],[.13,.18,.87],gunmetal)
      s.box([side*6.04,-.13,z],[.022,.045,.65],teal)
    }
  }
  for (let col = 0; col < 6; col++) {
    const x = col*2-5
    for (let row = 0; row < 5; row++) {
      const z = row*2-4
      s.strip(x,-.013,z,1.986,1.986,gunmetal)
      s.strip(x,0,z,1.966,1.966,row === 2 ? iron : (col+row)%3 ? pearl : steel)
      for (const dx of sides) for (const dz of sides) {
        const cx=x+.88*dx, cz=z+.88*dz
        s.add(head,gunmetal,[cx,.005,cz],[.038,1,.038])
        s.add(head,steel,[cx,.009,cz],[.024,1,.024])
      }
      if (row === 2) continue
      // Recessed lifting points, punched vents, corner wear strips.
      for (const edge of sides) {
        s.strip(x+.803*edge,.006,z,.08,.34,gunmetal)
        s.strip(x+.797*edge,.01,z,.027,.205,steel)
      }
      for (let j = -2; j <= 2; j++) s.strip(x+j*.089,.005,z+.762,.041,.178,iron)
    }
    for (const side of sides) {
      s.strip(x,.009,side*.8,1.94,.225,carbon)
      s.strip(x,.016,side*.79,1.51,.052,teal)
      s.strip(x,.016,side*.935,1.87,.049,hazard)
      s.strip(x,.017,side*.692,1.91,.021,pearl)
      s.box([x,.016,side*.83],[.38,.03,.28],gunmetal)
      s.box([x,.033,side*.844],[.224,.011,.135],brass)
      // Arrow chevrons follow the walking lane.
      s.at([x,.009,side*.17],[0,side*.65,0],()=>s.strip(0,.004,0,.084,.43,pearl))
    }
  }

  // Raise the toe by 35 mm to clear the high corner of the existing trail.
  const rise = deckY - floor(1,10) - .035
  const span = Math.hypot(5,rise)
  s.at([-8.5,-rise/2,0],[0,0,Math.atan2(rise,5)],()=>{
    s.box([0,-.103,0],[span,.184,2.395],gunmetal,.024)
    for (let i=0; i<17; i++) {
      const x = span * ((i+.5)/17 - .5)
      s.box([x,-.009,0],[span/17-.013,.022,2.03],i % 3 ? steel : iron)
      for (const side of sides) {
        s.strip(x,.012,side*.766,.094,.29,gunmetal)
        s.strip(x,.018,side*.994,.213,.043,hazard)
      }
    }
    for (const side of sides) {
      s.box([0,.008,side*1.124],[span,.084,.148],pearl,.027)
      s.box([0,.051,side*1.123],[span-.154,.012,.055],glow)
      s.box([0,-.08,side*1.19],[span-.122,.069,.063],orange)
    }
  })
  const model = s.mesh(material)
  model.position.set(12,deckY,10)
  return model
}

function controller(material: T.Material) {
  const s = new Batch()
  s.drum([0,.02,0],.49,.25,gunmetal,.38,8)
  s.drum([0,.161,0],.38,.063,orange,.361,8)
  s.box([0,.569,-.04],[.42,.825,.48],enamel,.058)
  s.box([0,.536,.186],[.293,.57,.103],carbon,.029)
  s.box([0,.59,.241],[.087,.35,.018],teal)
  for (const side of sides) {
    s.cable([side*.258,.936,-.179],[side*.404,.187,-.32],[side*.182,.068,-.165],.032,side<0 ? orange : gasket)
    s.box([side*.247,.733,-.07],[.101,.21,.355],iron)
  }
  s.at([0,1.232,0],[-.36,0,0],()=>{
    s.box([0,0,0],[1.174,.783,.267],pearl,.067)
    s.box([0,.003,.122],[1.09,.716,.119],carbon,.039)
    s.box([0,.009,.187],[.934,.551,.03],blueGlass,.014)
    s.box([0,.218,.209],[.852,.021,.015],teal)
    s.add(new T.RingGeometry(.098,.126,24),teal,[-.231,-.011,.213])
    for (let i=0; i<5; i++) {
      const length = [.26,.38,.22,.315,.104][i]
      s.box([.017+length/2,.114-i*.059,.214],[length,.024,.015],i===4 ? glow : cold)
    }
    s.box([0,-.363,.26],[1.03,.088,.314],iron,.019)
    for (let j=0; j<6; j++) s.box([-.419+j*.109,-.31,.295],[.083,.032,.077],gunmetal)
    s.drum([.35,-.305,.301],.089,.062,orange)
    for (const edge of sides) {
      const x = edge*.615
      s.rod([x,-.237,0],[x,.237,0],.034,hazard)
      for (const y of sides) s.box([x*.927,y*.239,0],[.161,.072,.092],gunmetal)
    }
  })
  s.rod([-.37,1.486,-.194],[-.37,1.93,-.194],.023,iron)
  s.drum([-.37,1.845,-.194],.058,.142,glow)
  return s.mesh(material)
}

function supplyCase(material:T.Material) {
  const s = new Batch()
  s.box([0,.36,0],[1.262,.729,.934],gunmetal,.085)
  s.box([0,.394,0],[1.285,.445,.947],orange,.032)
  s.box([0,.482,.474],[.399,.205,.036],carbon)
  s.box([0,.493,.497],[.269,.067,.024],glow)
  for (const side of sides) {
    s.box([side*.414,.35,0],[.137,.754,.979],gasket,.026)
    s.box([side*.414,.556,.501],[.109,.182,.049],steel,.012)
    s.box([side*.64,.391,0],[.046,.159,.488],carbon)
    s.rod([side*.693,.419,-.176],[side*.693,.419,.176],.035,steel)
    for (const end of sides) s.box([side*.665,.419,end*.173],[.099,.076,.075],gunmetal)
  }
  s.box([0,.722,0],[1.158,.048,.827],gasket)
  const body = s.mesh(material)
  const l = new Batch()
  l.box([0,.074,.468],[1.306,.161,.96],pearl,.04)
  for (const side of sides) l.box([side*.415,.079,.467],[.133,.193,.986],gunmetal,.014)
  l.box([0,.153,.47],[.508,.029,.303],carbon)
  l.box([0,.171,.47],[.345,.023,.076],glow)
  const lid = l.mesh(material)
  lid.position.set(0,.751,-.46)
  body.add(lid)
  return {body,lid}
}

// Each module docks at the +Z side of its local frame.
function plinth(s: Batch, radius: number) {
  const r = radius-.1
  s.box([0,.061,0],[r*2,.12,r*2],gasket,.034)
  s.box([0,.161,0],[r*2,.142,r*2],iron,.055)
  s.box([0,.212,0],[r*1.965,.059,r*1.965],gunmetal,.017)
  for (const side of sides) {
    s.box([0,.15,r*side],[r*1.88,.052,.027],brass)
    s.box([r*side,.15,0],[.029,.052,r*1.88],brass)
    for (const end of sides) {
      const x=side*(r-.148), z=end*(r-.148)
      s.drum([x,.251,z],.101,.034,steel,.098,8)
      s.drum([x,.283,z],.061,.036,carbon,.061,6)
    }
  }
  s.box([0,.153,r],[.69,.29,.161],carbon,.045)
  s.box([0,.19,r+.084],[.43,.082,.019],teal)
}

function solar(material:T.Material) {
  const s = new Batch()
  plinth(s,2)
  s.drum([0,.375,0],1.22,.263,pearl,1.04,24)
  s.drum([0,.575,0],1.044,.137,carbon,1.044,24)
  s.drum([0,.697,0],.97,.126,orange,.939,24)
  s.drum([0,.838,0],.868,.198,gunmetal,.655,18)
  s.drum([0,1.546,0],.418,1.39,steel,.307,16)
  for(let k=0;k<8;k++) {
    s.at([0,0,0],[0,pi*k/4,0],()=>{
      s.drum([0,.512,1.101],.073,.052,carbon,.073,6)
      s.box([0,.572,1.043],[.137,.077,.024],k%2 ? teal : iron)
      s.rod([0,.863,.599],[0,1.435,.293],.074,pearl)
    })
  }
  for (const side of sides) {
    s.box([side*1.46,.561,-.044],[.637,.626,2.758],enamel,.066)
    s.box([side*1.46,.851,-.044],[.527,.086,2.52],carbon,.031)
    for(let j=0;j<13;j++) s.box([side*1.46,.91,j*.187-1.171],[.48,.068,.073],iron)
    s.box([side*1.46,.559,1.347],[.418,.41,.066],orange)
    s.box([side*1.46,.567,1.388],[.219,.057,.023],glow)
    s.rod([side*.14,2.21,0],[side*.711,2.21,0],.206,gunmetal)
    s.rod([side*.647,2.21,0],[side*.773,2.21,0],.22,brass)
    s.cable([side*1.441,.451,1.38],[side*1.295,.265,1.92],[side*.262,.263,1.676],.046,orange)
    s.cable([side*.881,.262,.816],[side*.518,.814,1.023],[side*.233,2.104,.14],.033,gasket)
  }
  s.box([0,.484,1.528],[.802,.512,.49],pearl,.067)
  s.box([0,.542,1.775],[.598,.223,.052],carbon)
  for (let i=0;i<6;i++) s.box([i*.085-.217,.551,1.806],[.051,.112,.019],teal)

  // Two hinged wings share the same panel geometry, including the back braces.
  const p = new Batch()
  p.box([0,0,0],[1.774,.116,2.74],steel,.032)
  p.box([0,.057,0],[1.68,.036,2.659],pearl)
  for (let col=0;col<4;col++) {
    const x = (col-1.5)*.417
    for (let row=0;row<7;row++) {
      const z = (row-3)*.378
      p.strip(x,.089,z,.404,.366,blueGlass)
      for (const dx of sides) p.strip(x+.097*dx,.092,z,.006,.366,steel)
    }
  }
  for (const side of sides) {
    p.box([side*.625,-.099,0],[.092,.127,2.668],gunmetal)
    p.box([0,-.159,side*1.151],[1.657,.095,.108],iron)
    p.box([side*.743,.013,side*1.337],[.261,.159,.095],orange)
    for (const dz of sides) p.rod([0,-.126,0],[side*.637,-.161,dz*1.15],.041,iron)
  }
  const root = s.mesh(material)
  const left = p.mesh(material), right = left.clone()
  const hinge = new T.Group()
  hinge.position.y = 2.21
  hinge.add(left,right)
  root.add(hinge)
  let extra:ReturnType<typeof extension>|undefined
  return { root, animate(_t:number, built:number, live:number, base?:Base) {
    if (base?.upgraded && !extra) {
      extra=extension(material)
      root.add(extra)
    }
    if (extra) extra.visible=!!base?.upgraded
    hinge.rotation.x = .35 + live*.172
    const angle = (1-built)*1.164 + (1-live)*.085
    left.rotation.z = -angle
    right.rotation.z = angle
    const dx = .118 + .889*Math.cos(angle), dy = .889*Math.sin(angle)
    left.position.set(-dx,dy,0)
    right.position.set(dx,dy,0)
  } }
}

function bench(material:T.Material) {
  const s = new Batch()
  plinth(s,2)
  s.box([0,1.429,-1.389],[3.564,2.44,.745],gunmetal,.097)
  s.box([0,1.347,-1.78],[3.344,1.998,.106],pearl,.05)
  s.box([0,1.494,-1.014],[3.12,1.938,.135],carbon,.035)
  s.box([0,1.721,-.931],[1.697,.977,.052],blueGlass,.022)
  for (const side of sides) {
    const x = side*1.611
    // Outer armour, shock absorbers, side windows and recessed battery bay.
    s.box([x,1.333,.103],[.396,2.225,2.996],gunmetal,.091)
    s.box([side*1.809,1.711,-.025],[.06,1.294,2.66],blueGlass,.025)
    s.box([side*1.856,.682,-.126],[.075,.763,2.689],pearl,.03)
    for (let i=0;i<7;i++) s.box([side*1.901,.652,i*.17-.964],[.029,.471,.078],iron)
    s.rod([side*1.871,1.043,-1.174],[side*1.871,2.271,1.026],.056,iron)
    for (const end of sides) {
      s.box([x,1.477,1.544*end],[.396,2.532,.361],enamel,.074)
      s.box([x,1.673,1.673*end],[.209,1.995,.136],orange,.052)
      s.box([x,.58,1.684*end],[.281,.42,.156],iron,.038)
    }
    s.box([x,1.741,1.743],[.076,.88,.025],glow)
    s.cable([side*1.254,2.524,.784],[side*1.57,1.95,.636],[side*1.211,1.178,.884],.038,gasket)
    s.cable([side*1.417,1.712,1.539],[side*1.03,.782,1.859],[side*1.316,.322,1.693],.03,orange)
    s.box([side*1.049,1.745,-.761],[.287,1.132,.453],steel,.043)
    s.box([side*1.045,1.79,-.522],[.171,.777,.041],teal)
    // Rear cooling vents.
    for (let i=0;i<7;i++) s.box([side*.913,1.035+i*.116,-1.837],[1.013,.062,.086],gunmetal)
  }
  s.box([0,.603,.402],[2.83,.727,2.557],steel,.077)
  s.box([0,.651,1.66],[2.69,.697,.155],carbon,.063)
  for (let i=0;i<3;i++) {
    const x=(i-1)*.861
    for (let j=0;j<2;j++) {
      const y=.489+j*.291
      s.box([x,y,1.741],[.823,.267,.099],i===1 ? orange : pearl,.026)
      s.box([x,y+.053,1.798],[.418,.082,.04],gunmetal)
      s.box([x,y+.073,1.825],[.39,.024,.042],steel)
    }
  }
  s.box([0,1.028,.361],[2.922,.151,2.866],iron,.031)
  s.box([0,1.086,1.38],[2.718,.079,.798],steel,.031)
  s.box([0,1.044,1.796],[2.773,.049,.018],brass)
  // A tooling fixture, vice, removable cartridges and sockets.
  s.drum([0,1.142,.213],.657,.079,carbon,.657,24)
  s.drum([0,1.188,.213],.508,.028,teal,.508,24)
  s.drum([0,1.225,.213],.442,.057,iron,.442,24)
  s.box([.57,1.213,1.421],[.623,.162,.331],gunmetal,.021)
  s.rod([.234,1.349,1.414],[.977,1.349,1.414],.046,brass)
  for(const x of [.347,.741]) s.box([x,1.378,1.42],[.117,.326,.301],orange,.016)
  for(let j=0;j<3;j++) {
    const x=.93+j*.169
    s.drum([x,1.289,.315],.073,.354,pearl)
    s.drum([x,1.476,.315],.074,.057,j===1?orange:brass)
  }
  s.at([-.826,1.365,1.497],[-.467,0,0],()=>{
    s.box([0,0,0],[.851,.554,.164],carbon,.052)
    s.box([0,0,.086],[.749,.445,.025],blueGlass)
    for (let j=0;j<9;j++) {
      const h=.073+.189*(.5+.5*Math.sin(j*2.01))
      s.box([j*.072-.291,-.119+h/2,.104],[.045,h,.01],j===7 ? glow : teal)
    }
  })
  // Laminated safety shield between the work cell and the vice.
  const shield = glazing(new T.PlaneGeometry(2.785,1.296))
  shield.position.set(0,1.744,.973)
  const upper = new Batch()
  upper.box([0,0,0],[3.744,.245,3.683],enamel,.09)
  upper.box([0,.131,-.31],[3.27,.121,2.319],steel,.056)
  upper.box([0,.173,-.341],[2.846,.118,1.877],gunmetal,.038)
  for (let i=0;i<14;i++) upper.box([i*.187-1.215,.24,-.341],[.117,.057,1.678],iron)
  upper.box([0,-.096,1.628],[2.874,.178,.257],carbon,.033)
  upper.box([0,-.183,1.628],[2.537,.048,.176],glow)
  upper.box([0,-.043,1.839],[2.571,.061,.045],orange)
  upper.box([0,-.184,.322],[2.532,.155,.083],iron)
  const carriage = new Batch()
  carriage.box([0,0,0],[.462,.239,.427],gunmetal,.04)
  carriage.drum([0,-.19,0],.124,.244,steel)
  carriage.drum([0,-.332,0],.209,.175,orange,.173)
  carriage.drum([0,-.461,0],.146,.103,teal,.188)
  carriage.drum([0,-.566,0],.054,.167,iron,.121)
  for(const side of sides) {
    carriage.rod([side*.163,-.367,0],[side*.289,-.593,0],.04,gunmetal)
    carriage.rod([side*.289,-.593,0],[side*.173,-.747,0],.031,brass)
  }
  const root=s.mesh(material), roof=upper.mesh(material), drone=carriage.mesh(material)
  root.add(roof,shield)
  roof.add(drone)
  return { root, animate(t:number, built:number, live:number) {
    roof.position.y = 2.712 - (1-built)*.212
    drone.position.set(.887*live*Math.sin(t*1.127),-.252-live*.083*(.5+.5*Math.cos(t*2.254)),.322)
    drone.rotation.y = live*Math.sin(t*1.933)*.696
  } }
}

function signal(color: number, radius: number) {
  const material = new T.SpriteMaterial({color, transparent:true, depthWrite:false, blending:T.AdditiveBlending})
  material.onBeforeCompile = program=>{
    program.vertexShader = 'varying vec2 lens;\n' + program.vertexShader.replace(
      '#include <uv_vertex>', '#include <uv_vertex>\nlens = position.xy*2.;')
    program.fragmentShader = 'varying vec2 lens;\n' + program.fragmentShader.replace(
      '#include <opaque_fragment>', `
        float d = length(lens);
        diffuseColor.a *= pow4(max(0.,1.-d)) + .45*smoothstep(0.,1.,1.-abs(lens.y)*33.)*max(0.,1.-d);
        #include <opaque_fragment>`)
  }
  const sprite = new T.Sprite(material)
  sprite.scale.setScalar(radius)
  return sprite
}

function tower(material:T.Material) {
  const s = new Batch()
  plinth(s,1)
  s.drum([0,.528,0],.769,.579,gunmetal,.663,8)
  s.drum([0,.81,0],.678,.115,orange,.632,8)
  s.drum([0,1.843,0],.305,2.043,iron,.262)
  for(let k=0;k<4;k++) s.at([0,0,0],[0,pi*k/2,0],()=>{
    s.box([0,.509,.691],[.531,.416,.095],pearl,.032)
    s.box([0,.547,.747],[.333,.157,.021],carbon)
    s.box([0,.566,.761],[.268,.038,.02],teal)
    s.rod([.584,.248,.584],[.259,2.768,.259],.093,enamel,8)
    s.rod([.553,.323,.553],[.485,.939,.485],.105,orange,8)
    s.rod([.496,.956,.496],[-.274,2.474,.274],.038,iron,6)
    s.rod([-.496,.956,.496],[.274,2.474,.274],.038,iron,6)
    s.box([0,1.843,.313],[.089,1.743,.052],teal)
  })
  s.drum([0,2.783,0],.482,.312,carbon,.387)
  s.drum([0,2.973,0],.399,.074,brass)
  const mast = new Batch()
  mast.drum([0,4.61,0],.217,3.616,steel,.147)
  for (let i=0;i<4;i++) {
    mast.drum([0,3.393+i*.849,0],.244,.14,gunmetal)
    mast.drum([0,3.489+i*.849,0],.245,.053,teal)
  }
  mast.drum([0,6.394,0],.262,.161,orange,.37)
  mast.drum([0,6.604,0],.363,.331,pearl,.341)
  mast.drum([0,7.597,0],.111,1.872,gunmetal,.063)
  mast.drum([0,8.272,0],.243,.427,cold,.217)
  mast.drum([0,8.518,0],.261,.097,brass,.133)
  mast.drum([0,8.749,0],.039,.492,steel,.017,8)
  const a = new Batch()
  a.rod([0,0,-.527],[0,0,.423],.12,iron)
  a.box([0,0,-.587],[.811,.398,.313],enamel,.047)
  a.box([0,0,-.75],[.598,.129,.056],teal)
  a.at([0,0,.294],[1.087,0,0],()=>{
    const profile = [[.112,0],[.4,.092],[.677,.225],[.677,.272],[.4,.142],[.112,.061]]
    a.add(new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),24),pearl,[0,0,0])
    a.drum([0,0,0],.164,.237,gunmetal)
    a.drum([0,.538,0],.084,.154,orange)
    for (let i=0;i<3;i++) a.at([0,0,0],[0,i*2*pi/3,0],()=>{
      a.rod([0,.215,.529],[0,.554,.035],.017,gunmetal,6)
    })
  })
  const root=s.mesh(material), spindle=mast.mesh(material), dish=a.mesh(material)
  const beacon=signal(0x6effff,3.5)
  beacon.position.y=8.338
  dish.position.y=7.096
  spindle.add(dish,beacon)
  root.add(spindle)
  return { root, animate(t:number,built:number,live:number) {
    spindle.position.y = (built-1)*2.36
    dish.rotation.y = t*.515
    beacon.visible = live > 0
    beacon.material.opacity = live*(.72+.27*Math.cos(2.2*t))
  } }
}

// Twin coolant manifolds and capacitor packs sit clear of both folding wings.
function extension(material:T.Material) {
  const s=new Batch()
  for (const side of sides) {
    const x=side*1.109
    s.box([x,.537,1.62],[1.195,.544,.365],carbon,.064)
    s.box([x,.834,1.619],[1.264,.072,.423],orange)
    for (let j=-2; j<=2; j++) {
      s.drum([x+j*.209,.568,1.782],.083,.46,brass,.083,8)
      s.drum([x+j*.209,.577,1.782],.086,.197,cold,.086,8)
    }
    s.cable([x,.865,1.57],[x,.955,1.116],[side*.442,.677,.792],.046,orange)
    s.cable([x,.522,1.494],[x,.655,1.186],[side*.341,.425,1.416],.032,gasket)
  }
  return s.mesh(material)
}

function garden(material:T.Material) {
  const s = new Batch()
  plinth(s,2)
  const mint:Finish = [0x459e89,.18,.41,.47]
  const growLight:Finish = [0xffa2cd,0,.32,0,.64]
  s.box([0,.563,0],[3.674,.664,3.162],enamel,.105)
  s.box([0,.856,0],[3.696,.122,3.182],gunmetal,.045)
  s.box([0,.518,1.569],[3.372,.371,.092],mint,.036)
  for (const side of sides) {
    s.box([side*1.152,.529,1.622],[.913,.175,.054],carbon)
    for (let i=-2;i<=2;i++) s.box([side*1.152+i*.137,.525,1.649],[.062,.126,.023],steel)
    s.cable([side*1.523,.424,1.595],[side*1.386,.233,1.881],[side*.353,.251,1.869],.027,orange)
    s.box([0,.965,side*1.465],[3.411,.103,.092],steel)
    s.box([0,1.023,side*1.445],[3.045,.051,.045],teal)
    s.add(new T.CylinderGeometry(1.416,1.416,.128,18,1,false,0,pi).rotateZ(pi/2),pearl,[side*1.68,.95,0])
    s.add(new T.CylinderGeometry(1.153,1.153,.024,18,1,false,0,pi).rotateZ(pi/2),blueGlass,[side*1.751,.957,0])
    s.box([side*1.759,1.112,0],[.047,.163,2.22],mint)
    s.box([0,2.086,side*.619],[3.241,.066,.084],iron)
    s.box([0,2.043,side*.619],[3.148,.044,.063],growLight)
  }
  const rib = new T.TorusGeometry(1.433,.047,5,20,pi).rotateY(pi/2)
  for (let j=-2;j<=2;j++) s.add(rib,j===0 ? mint : steel,[j*.816,.956,0])
  s.box([0,2.392,0],[3.412,.109,.194],mint,.041)
  s.box([0,.592,1.622],[.884,.456,.163],carbon,.053)
  s.box([0,.62,1.713],[.689,.22,.043],blueGlass)
  s.box([0,.63,1.739],[.577,.048,.018],teal)

  // Folded leaf blades form radial rosettes in three irrigation channels.
  const leaf = new T.BufferGeometry()
  leaf.setAttribute('position', new T.Float32BufferAttribute([
    0,0,0, -.092,.228,.144, 0,.248,.133, .092,.228,.144,
    -.068,.322,.277, 0,.351,.276, .068,.322,.277, 0,.317,.381,
  ],3))
  leaf.setIndex([0,1,2,0,2,3,1,4,5,1,5,2,2,5,6,2,6,3,4,7,5,5,7,6])
  leaf.computeVertexNormals()
  const leaves = new Batch()
  const colours:Finish[] = [[0x4e9948,.02,.54,.26],[0xa1be4a,.01,.67,.23],[0x318660,.01,.55,.12]]
  for (let row=-1;row<=1;row++) {
    s.box([0,.964,row*.807],[3.14,.118,.653],carbon)
    for(let col=-2;col<=2;col++) {
      const x=col*.582,z=row*.807
      s.drum([x,1.042,z],.164,.096,gunmetal,.199,8)
      for (let k=0;k<9;k++) {
        const size=1.07-.05*k
        leaves.at([x,0,z],[0,col*.763+row*1.115+k*2.4,0],()=>{
          leaves.add(leaf,colours[k%3],[0,0,0],[size,1.31+k*.112,size])
        })
      }
    }
  }
  const root=s.mesh(material), greens=leaves.mesh(material)
  const dome=glazing(new T.CylinderGeometry(1.431,1.431,3.274,24,1,true,0,pi).rotateZ(pi/2))
  dome.position.y=.956
  greens.position.y=1.078
  greens.castShadow=false
  root.add(dome,greens)
  return {root,animate(_t:number,built:number,_live:number,base?:Base) {
    greens.scale.y=(.34+Math.min(1,(base?.growth??0)/240)*.66)*built+.001
  }}
}

function cabin(material:T.Material) {
  const s = new Batch()
  plinth(s,2)
  const blue:Finish = [0x2a6681,.15,.42,.44]
  const fabric:Finish = [0x93755f,.01,.88,.52]
  s.box([0,1.584,-1.426],[3.665,2.729,.662],pearl,.174)
  s.box([0,1.65,-1.768],[3.164,2.183,.073],gunmetal)
  s.box([0,2.871,0],[3.796,.316,3.567],enamel,.125)
  s.box([0,3.027,-.138],[3.183,.136,2.688],iron,.062)
  s.box([0,.481,0],[3.763,.526,3.588],pearl,.119)
  for (const side of sides) {
    const x=side*1.241
    s.box([side*1.696,1.673,.071],[.326,2.27,3.322],enamel,.113)
    s.box([side*1.853,1.804,.186],[.088,1.441,2.34],blueGlass,.033)
    s.box([side*1.879,.848,0],[.072,.288,3.133],blue)
    s.box([side*1.895,1.818,.133],[.066,1.673,.112],steel)
    s.box([x,3.129,-.866],[.475,.179,.727],carbon,.043)
    for (let j=-2;j<=2;j++) s.box([x,3.223,-.866+j*.124],[.391,.075,.059],steel)
    s.box([x,2.574,1.318],[1.07,.062,.153],glow)
    s.box([x,1.203,-.225],[.923,.179,1.928],iron)
    s.box([x,1.34,-.225],[.871,.201,1.879],fabric,.081)
    s.box([x,1.488,-.768],[.631,.166,.498],enamel,.082)
    s.box([x,1.463,.336],[.881,.135,.671],blue,.055)
    s.box([x,.994,1.443],[1.111,.442,.45],gunmetal,.041)
    s.box([x,1.215,1.454],[1.215,.083,.536],brass)
    s.box([x,1.985,-1.075],[.76,.541,.065],carbon)
    s.box([x,2.105,-1.035],[.522,.043,.028],glow)
    s.box([x,1.971,-1.034],[.357,.035,.028],teal)
    s.box([x,2.57,1.667],[1.179,.266,.17],blue)
  }
  // Recessed exterior service panel. The two cabin windows look in on bunks.
  s.box([0,1.618,.969],[1.335,2.27,1.477],gunmetal,.099)
  s.box([0,1.643,1.702],[1.189,2.083,.161],pearl,.071)
  s.box([0,1.702,1.791],[.972,1.84,.089],blue,.037)
  s.box([0,1.896,1.841],[.723,.592,.06],carbon,.026)
  s.box([0,1.896,1.879],[.63,.478,.021],blueGlass)
  for(let i=0;i<3;i++) s.box([-.031*i,1.983-i*.091,1.894],[.428-.062*i,.028,.012],teal)
  s.rod([-.243,1.178,1.871],[.243,1.178,1.871],.034,brass)
  s.box([0,2.637,1.826],[.755,.051,.06],glow)
  const glass=glazing(new T.PlaneGeometry(3.258,1.331))
  glass.position.set(0,1.852,1.604)
  const root=s.mesh(material)
  root.add(glass)
  const kits = sides.map(side=>{
    const kit = new Batch()
    kit.add(new T.SphereGeometry(.176,12,7),side<0 ? orange : pearl,[0,.16,0])
    kit.box([0,.162,.119],[.297,.142,.155],blueGlass,.062)
    kit.drum([0,.035,0],.144,.071,carbon)
    const helmet=kit.mesh(material)
    helmet.position.set(side*1.117,1.25,1.351)
    helmet.castShadow=false
    root.add(helmet)
    return helmet
  })
  return {root,animate(_t:number,_built:number,_live:number,base?:Base) {
    kits[0].visible=!!base?.crew.danbi.joined
    kits[1].visible=!!base?.crew.daon.joined
  }}
}

function launch(material:T.Material) {
  const s = new Batch()
  plinth(s,2)
  s.drum([0,.273,0],1.784,.096,iron,1.771,36)
  s.drum([0,.356,0],1.668,.106,carbon,1.623,36)
  s.drum([0,.424,0],1.515,.063,teal,1.497,36)
  s.drum([0,.457,0],1.431,.092,gunmetal,1.407,36)
  s.drum([0,.502,0],1.13,.051,steel,1.123,36)
  const ring = new Batch()
  for(let i=0;i<12;i++) {
    const angle=i*pi/6
    s.at([0,0,0],[0,angle,0],()=>{
      s.strip(0,.533,.786,.046,.542,gunmetal)
      s.box([0,.468,1.306],[.184,.141,.31],iron)
      s.strip(0,.547,1.313,.103,.187,i%3 ? hazard : cold)
    })
    ring.at([0,0,0],[0,angle,0],()=>{
      ring.box([0,0,1.657],[.59,.108,.211],pearl,.03)
      ring.box([0,.035,1.689],[.316,.059,.067],teal)
    })
  }
  for (const side of sides) {
    for (const edge of sides) {
      const x=side*1.531,z=edge*1.491
      s.box([x,.463,z],[.384,.404,.483],gunmetal,.061)
      s.drum([x,.68,z],.145,.118,brass,.139,8)
      s.drum([x,.788,z],.124,.179,cold,.083,8)
      s.rod([x,.364,z],[x,.283,edge*.804],.046,orange)
    }
    s.at([side*.169,.533,0],[0,-side*.759,0],()=>s.strip(0,0,0,.548,.098,blueGlass))
  }
  const root=s.mesh(material), collar=ring.mesh(material)
  root.add(collar)
  return {root,animate(t:number,built:number,live:number) {
    collar.position.y=.311+.085*built+.092*live
    collar.rotation.y=t*.362
  }}
}

function marker(material:T.Material, previous?:T.Mesh<T.BufferGeometry,T.Material>) {
  if (previous) {
    const root=previous.clone(false)
    root.material=material
    return {root,animate(){}}
  }
  const s = new Batch()
  s.drum([0,.065,0],.301,.13,iron,.258,8)
  s.drum([0,.183,0],.19,.121,orange,.159,8)
  s.drum([0,.518,0],.101,.591,gunmetal,.081,8)
  s.drum([0,.923,0],.135,.398,glow,.135,12)
  s.drum([0,1.146,0],.16,.061,enamel,.126,12)
  for (const side of sides) s.box([side*.138,.923,0],[.026,.412,.053],brass)
  return {root:s.mesh(material),animate(){}}
}

function contacts() {
  const material = new T.MeshBasicMaterial({color:0x080d16,transparent:true,opacity:.61,depthWrite:false})
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 pad;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npad=position.xz*2.;')
    shader.fragmentShader = 'varying vec2 pad;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
        diffuseColor.a *= 1.-smoothstep(.79,1.,max(abs(pad.x),abs(pad.y)));
        #include <opaque_fragment>`)
  }
  // A single transparent draw covers the whole installation. Placement changes
  // are rare, so update instance matrices only when the footprint changes.
  const mesh = new T.InstancedMesh(new T.PlaneGeometry().rotateX(-pi/2),material,9)
  mesh.count=0
  const matrix = new T.Matrix4()
  function reset(base:Base|undefined, omitted?:ModuleKind) {
    mesh.count=0
    if (base) for (const b of base.buildings) {
      if (b.kind===omitted) continue
      const r=modules[b.kind].size, width=modules[b.kind].kw===0 ? .89 : r*2+.57
      matrix.makeScale(width,1,width).setPosition(6+b.col*2+r, deckY+.026, 5+b.row*2+r)
      mesh.setMatrixAt(mesh.count++,matrix)
    }
    mesh.instanceMatrix.needsUpdate=true
    mesh.boundingSphere=null
  }
  return {mesh,reset}
}

// At the return ridge only the outer silhouette, panel angle and lit
// navigation strips are legible. Keep the full mast as a landmark.
function silhouette(kind:'deck'|ModuleKind, material:T.Material) {
  const s = new Batch()
  if (kind==='deck') {
    s.box([0,-.24,0],[12,.45,10],steel)
    for (const side of sides) s.box([0,0,side*.8],[12,.031,.09],teal)
    s.at([-8.5,-.39,0],[0,0,.12],()=>s.box([0,0,0],[5,.18,2.4],iron))
  } else if (kind==='solar') {
    s.box([0,.138,0],[3.8,.276,3.8],iron)
    s.drum([0,1.16,0],.547,2.069,steel,.341,8)
    for (const side of sides) {
      s.box([side*1.46,.557,0],[.642,.623,2.756],pearl)
      s.at([side*1.007,2.21,0],[.48,0,0],()=>{
        s.box([0,0,0],[1.774,.116,2.74],steel)
        s.box([0,.077,0],[1.68,.052,2.66],blueGlass)
      })
    }
  } else if (kind==='garden') {
    s.box([0,.484,0],[3.685,.873,3.271],pearl)
    s.add(new T.CylinderGeometry(1.419,1.419,3.434,9,1,false,0,pi).rotateZ(pi/2),[0x398573,.15,.28,.13],[0,.937,0])
    s.box([0,.923,1.571],[3.072,.078,.063],teal)
  } else if (kind==='launch') {
    s.box([0,.128,0],[3.84,.263,3.84],iron)
    s.drum([0,.361,0],1.647,.179,teal,1.402,12)
    s.drum([0,.461,0],1.343,.088,gunmetal,1.27,12)
  } else {
    s.box([0,1.36,0],[3.58,2.68,3.51],gunmetal)
    s.box([0,.709,1.724],[2.627,.647,.114],pearl)
    s.box([0,2.713,0],[3.744,.245,3.683],enamel)
    s.box([0,2.479,1.791],[2.64,.081,.044],glow)
    for (const side of sides) s.box([side*1.61,1.48,1.717],[.359,2.456,.161],enamel)
  }
  return s.mesh(material)
}

const blueprints = {solar,bench,tower,garden,cabin,launch,lamp1:marker,lamp2:marker,lamp3:marker}
const kinds = Object.keys(blueprints) as ModuleKind[]

function place(model:T.Object3D, building:Building) {
  const size = modules[building.kind].size
  model.position.set(6+building.col*2+size,deckY,5+building.row*2+size)
  model.rotation.y = -building.turn*pi/2
}

function atSite(object:T.Object3D, id:string) {
  const site = sites.find(p=>p.id===id)!
  object.position.set(site.x,floor(site.x,site.z),site.z)
  object.name = site.id
}

export function createBaseModels(scene:T.Scene, loadTextures = true) {
  const group = new T.Group()
  group.name = 'Central workshop'
  scene.add(group)

  // Reject hidden fragments inside densely packed machinery before sampling
  // the PBR finish. Reuse existing buffers and transforms, including hinges.
  const depthOnly=new T.MeshBasicMaterial({colorWrite:false})
  function primeDepth(root:T.Object3D){
    const parts:T.Mesh[]=[]
    root.traverse(node=>{
      if(node instanceof T.Mesh && node.material instanceof T.MeshStandardMaterial &&
        !node.material.transparent && node.geometry.hasAttribute('finish'))parts.push(node)
    })
    for(const part of parts){
      const depth=new T.Mesh(part.geometry,depthOnly)
      depth.renderOrder=-6
      depth.matrixAutoUpdate=false
      part.add(depth)
    }
  }

  // The permanent terminal owns the workshop's share of the colony sheet.
  const {sheet, available} = brushedMetal
  const finish = (power:{value:number})=>surface(sheet,available,power)
  const terminalFinish = finish({value:1})
  let requested = !loadTextures
  function loadSheet() {
    requested=true
    metalSheet(terminalFinish)
  }
  const terminal = controller(terminalFinish)
  primeDepth(terminal)
  atSite(terminal,'B-terminal')
  group.add(terminal)
  function supply(id:string, template?:ReturnType<typeof supplyCase>) {
    const power={value:1}
    const material=finish(power)
    const {body,lid} = template ? {
      body:template.body.clone(false), lid:template.lid.clone(false),
    } : supplyCase(material)
    if (template) {
      body.material=lid.material=material
      body.add(lid)
    }
    const light = signal(0xffbf61,1.1)
    light.position.set(0,.495,.546)
    body.add(light)
    atSite(body,id)
    group.add(body)
    return {body,lid,power,light}
  }
  const west=supply('B-supply')
  const caches = {
    S:supply('B-cache',west), R:supply('B-rail',west), O:supply('B-wave',west),
  }
  const zones = ['S','R','O'] as const
  const shade=contacts()
  group.add(shade.mesh)
  const feed={value:0}
  let platform: ReturnType<typeof deck> | undefined, farDeck: ReturnType<typeof deck> | undefined
  let near=false

  // One local light, even when unpowered, keeps the light-count shader key
  // stable across toggles and lets the lamp illuminate the visiting character.
  const lamp = new T.PointLight(0xffd194,0,4.9,2)
  group.add(lamp)
  const ghost = new T.MeshLambertMaterial({transparent:true,opacity:.62,depthWrite:false})
  const edge = new T.MeshBasicMaterial()
  const outline = new Batch()
  for (const side of sides) {
    outline.box([0,.053,side],[1.998,.026,.034],teal)
    outline.box([side,.053,0],[.034,.026,1.998],teal)
    outline.at([side*.117,.065,1.089],[0,side*.724,0],()=>outline.box([0,0,0],[.326,.037,.063],teal))
  }
  const footprint=outline.mesh(edge)
  footprint.visible=false
  footprint.castShadow=false
  group.add(footprint)

  // Keep at most one mesh set per blueprint. A move or preview reuses the
  // same geometry as the installed facility, including the moving parts.
  let post:T.Mesh<T.BufferGeometry,T.Material>|undefined
  function makeRig(kind:ModuleKind) {
    const power={value:0}
    const material=finish(power)
    const {root,animate}=blueprints[kind](material,post)
    if (!post && modules[kind].kw===0) post=root
    const far=modules[kind].size===1 ? undefined : silhouette(kind,material)
    if (far) {
      far.visible=false
      group.add(far)
    }
    root.name=kind
    primeDepth(root)
    group.add(root)
    let placed:Building|undefined
    let assembly=1, clock=0, previewing=false
    return {
      set(building:Building|undefined, initial:boolean) {
        if (building && !placed) {
          assembly=initial ? 1 : 0
          power.value=initial && building.on ? 1 : 0
        }
        placed=building
        root.visible=!!building
        if (building) {
          place(root,building)
          if (far) place(far,building)
          if (kind==='bench') {
            lamp.position.set(0,2.285,1.694).applyQuaternion(root.quaternion).add(root.position)
          }
        }
      },
      showPreview(building:Building|null) {
        if (previewing!==!!building) {
          previewing=!!building
          root.traverse(node=>{
            if (node instanceof T.Mesh) {
              if (node.material===material || node.material===ghost) {
                node.material=previewing ? ghost : material
                node.castShadow=!previewing
              } else node.visible=!previewing
            }
          })
        }
        const target=building ?? placed
        root.visible=!!target
        if (target) place(root,target)
      },
      step(dt:number, reduced:boolean) {
        if (far) far.visible=!!placed && !previewing && !near
        if (!placed && !previewing) {
          root.visible=false
          if (kind==='bench') lamp.intensity=0
          return
        }
        root.visible=previewing || near || kind==='tower' || (modules[kind].kw===0 && terminal.visible)
        const on = placed?.on ? 1 : 0
        assembly=reduced ? 1 : Math.min(1,assembly+dt/1.2)
        power.value=reduced ? on : T.MathUtils.damp(power.value,on,13,dt)
        if (Math.abs(power.value-on)<.001) power.value=on
        if (kind==='bench') lamp.intensity=near && !previewing ? power.value*5.9 : 0
        if (!root.visible) return
        if (!reduced && on && !previewing) clock+=dt
        animate(reduced?0:clock,previewing?1:T.MathUtils.smoothstep(assembly,0,1),previewing?0:power.value,base)
      },
    }
  }
  const rigs: Partial<Record<ModuleKind,ReturnType<typeof makeRig>>> = {}
  function rig(kind:ModuleKind) {
    return rigs[kind] ??= makeRig(kind)
  }
  let selected:ModuleKind|undefined, base:Base|undefined, initialized=false
  function preview(building:Building|null,valid:boolean) {
    if (selected && selected!==building?.kind) rig(selected).showPreview(null)
    if (selected!==building?.kind) shade.reset(base,building?.kind)
    selected=building?.kind
    footprint.visible=!!building
    if (!building) return
    rig(building.kind).showPreview(building)
    place(footprint,building)
    const radius=modules[building.kind].size
    footprint.scale.set(radius,1,radius)
    edge.color.setHex(valid?0x8cffff:0xff664b)
    ghost.color.setHex(valid?0x5cd9ec:0xff7154)
  }

  function sync(next:Base|undefined) {
    preview(null,true)
    base=next
    lamp.visible=!!base?.deck
    west.power.value=base?.supply ? 0 : 1
    shade.reset(base)
    if (base?.deck && !platform) {
      platform=deck(finish(feed))
      primeDepth(platform)
      platform.renderOrder=-1
      farDeck=silhouette('deck',platform.material)
      farDeck.position.copy(platform.position)
      group.add(platform,farDeck)
    }
    for (const kind of kinds) {
      const building=base?.buildings.find(b=>b.kind===kind)
      if (building || rigs[kind]) rig(kind).set(building,!initialized)
      if (kind==='solar') feed.value=building?.on?1:0
    }
    initialized=true
  }
  function updateCrate(crate:ReturnType<typeof supply>,ready:number,pulse:number,reduced:boolean,dt:number) {
    crate.power.value=ready
    crate.light.visible=!!ready
    crate.light.material.opacity=pulse
    const angle=ready ? 0 : -1.267
    crate.lid.rotation.x=reduced ? angle : T.MathUtils.damp(crate.lid.rotation.x,angle,10,dt)
  }
  function step(time:number,dt:number,x:number,z:number,reduced:boolean) {
    const d=(x-12)**2+(z-10)**2
    near = d < (near ? 56**2 : 48**2)
    if (!requested && d<45**2) loadSheet()
    terminal.visible=d<65**2
    west.body.visible=terminal.visible && !!base?.accepted
    if (platform) platform.visible=near && !!base?.deck
    if (farDeck) farDeck.visible=!near && !!base?.deck
    shade.mesh.visible=near && shade.mesh.count>0
    const pulse=reduced?1:.81+.17*Math.cos(time*2.5)
    if (west.body.visible) updateCrate(west,west.power.value,pulse,reduced,dt)
    for (const region of zones) {
      const crate=caches[region]
      const p=crate.body.position
      const distance=(x-p.x)**2+(z-p.z)**2
      crate.body.visible=distance<52**2 && !!base?.b01
      if (!base || !crate.body.visible) continue
      if (!requested && distance<32**2) loadSheet()
      updateCrate(crate,base.caches[region].wait>0 ? 0 : 1,pulse,reduced,dt)
    }
    for (const kind of kinds) rigs[kind]?.step(dt,reduced)
  }

  function dispose() {
    preview(null,true)
    group.removeFromParent()
    const geometry = new Set<T.BufferGeometry>()
    const materials = new Set<T.Material>([ghost])
    group.traverse(node=>{
      if (node instanceof T.InstancedMesh) node.dispose()
      if (node instanceof T.Mesh) {
        geometry.add(node.geometry)
        materials.add(node.material)
      } else if (node instanceof T.Sprite) materials.add(node.material)
    })
    for (const g of geometry) g.dispose()
    for (const m of materials) m.dispose()
  }
  return {sync,preview,step,dispose}
}
