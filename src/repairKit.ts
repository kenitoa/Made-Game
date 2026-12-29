import * as T from 'three'
import {
  Batch, brass, carbon, cold, enamel, gasket, glow, gunmetal, hazard, iron, orange, pearl, steel, teal, type Finish,
} from './baseSurface'
import {switchX,switchZ} from './drone'

const sides = [-1, 1]
const amber: Finish = [0xff881e,.14,.3,.17,.98]
const eye: Finish = [0xff4911,0,.16,0,.93]
const petrol: Finish = [0x265262,.42,.43,.64]
const lamp: Finish = [0xc5e5ff,.04,.2,.11,1]
const paint: Finish = [0x83a1ad,.06,.78,1]
const dark: Finish = [0x14212d,.16,.83,.43]

// Machine bays are independent of the traversable slab. Repeat one indexed
// kit on both sides, with the parked loader and supply reels on opposite sides.
function sideBay() {
  const b = new Batch()
  b.box([10.55,-.07,0],[3.05,.12,20.5],carbon)
  for(const x of [9.16,9.88]){
    b.box([x,.07,0],[.17,.16,20.2],iron)
    b.strip(x,.154,0,.082,20.2,steel)
  }
  for(let i=-9;i<=9;i++) {
    b.strip(9.52,.003,i,.5,.08,gunmetal)
    b.strip(9.52,.003,i+.5,.5,.08,gunmetal)
  }
  for(const z of [-8,-4,0,4,8]){
    // Columns, hatch lights and inset cable trays.
    b.box([10.67,.28,z],[1.41,.65,2.65],gunmetal,.07)
    b.box([10.72,.64,z],[1.21,.12,2.21],iron)
    b.box([10.53,.705,z],[.65,.02,1.99],gasket)
    for(let i=-4;i<=4;i++)b.strip(10.53,.721,z+i*.205,.645,.104,gunmetal)
    b.box([9.27,.2,z],[.48,.4,2.25],carbon,.048)
    b.box([9.15,.41,z],[.16,.04,1.78],cold)
    for(const d of sides){
      b.box([9.2,.207,z+d],[.47,.42,.17],orange)
      b.box([11.66,.95,z+d*1.55],[.64,2,.38],gunmetal)
      b.rod([10.96,.07,z+d*1.56],[11.66,2.21,z+d*1.56],.128,iron)
    }
    b.box([12,1.17,z],[.37,2.5,3.68],carbon)
    b.box([12,2.5,z],[.55,.08,3.78],iron)
    b.box([11.76,1.95,z],[.11,.18,2.07],teal)
    b.box([12.53,.73,z],[.55,1.52,3.78],petrol)
    b.box([14,.11,z],[1.83,.25,3.95],gunmetal)
    b.box([16,.15,z],[1.94,.33,3.95],carbon)
    for(const d of sides) b.strip(14.82,.242,z+d*1.77,.16,.36,hazard)
  }
  for(const z of [-6,6]){
    b.box([10.5,.44,z],[1.02,.87,1.34],iron,.06)
    b.box([10.5,.9,z],[1.071,.16,1.39],orange)
    b.strip(10.5,.984,z,.44,1.37,carbon)
    b.strip(10.5,.988,z,.25,.7,lamp)
  }
  for(let i=0;i<3;i++){
    const x=13+i*.56
    b.rod([x,.75,-10],[x,.75,10],.245,i===0?petrol:gunmetal,12)
    for(let j=-8;j<=8;j+=4)b.rod([x,.75,j-.14],[x,.75,j+.14],.27,iron,12)
  }
  // The deep wall under the bridge is in shadow. Cable ducts and the
  // service catwalk give the crane a fixed support above the lower deck.
  b.box([15,-.43,0],[5.9,.74,21.7],dark)
  for(const x of [14.22,16.81,17.41]){
    b.rod([x,.48,-10.41],[x,.48,10.41],.106,dark)
    for(let j=-10;j<=10;j+=4)b.rod([x,.11,j],[x,.48,j],.064,gunmetal)
  }
  for(const z of [-9.81,-.19,9.81]){
    b.box([15.34,.63,z],[4.18,.5,.39],carbon)
    b.strip(15.34,.89,z,2.16,.14,iron)
    b.strip(15.34,.9,z,1.91,.079,teal)
  }
  return b
}

function door(b:Batch) {
  b.box([0,.98,-10.9],[25,2.08,1.26],carbon)
  b.box([0,1.39,-10.36],[5.4,2.77,.28],gasket)
  for(let i=0;i<8;i++) b.box([0,.18+i*.328,-10.23],[5.33,.31,.13],i===4?petrol:gunmetal)
  b.box([0,2.74,-10.48],[6.37,.41,1],iron,.046)
  b.box([0,2.69,-9.97],[3.73,.147,.084],cold)
  b.strip(0,2.95,-10.36,2.65,.18,lamp)
  for(const d of sides){
    b.box([2.95*d,1.38,-10.44],[.52,2.76,.9],orange,.06)
    b.box([2.95*d,1.38,-9.982],[.28,2.38,.09],carbon)
    b.box([2.95*d,1.3,-9.927],[.13,1.86,.04],amber)
    b.box([5.51*d,2.08,-10.67],[4.41,.22,.98],iron)
    for(let j=0;j<3;j++){
      const x=(4+j*1.55)*d
      b.box([x,.88,-10.27],[1.31,1.56,.27],gunmetal)
      b.box([x,1.62,-10.107],[.634,.11,.051],teal)
      b.strip(x,.011,-9.93,1.25,.12,petrol)
    }
    b.rod([3.37*d,2.52,-10.65],[9.9*d,2.52,-10.65],.155,steel,10)
    for(let j=0;j<3;j++){
      const x=(8.43+j*.82)*d
      b.drum([x,1.41,-10.8],.358,2.79,iron)
      b.drum([x,2.79,-10.8],.36,.16,brass)
      b.drum([x,2.9,-10.8],.22,.12,gunmetal)
    }
    // Low south sill keeps the player visible at the near edge.
    b.box([6.09*d,.2,10.66],[7.87,.525,1.12],gunmetal)
    b.box([6.09*d,.475,10.56],[7.87,.06,.32],carbon)
    for(let i=0;i<3;i++)b.strip((3.3+2.67*i)*d,.509,10.57,1.57,.107,cold)
    b.box([2.12*d,.16,10.55],[.48,.34,.93],orange,.04)
    b.strip(2.12*d,.335,10.55,.21,.51,glow)
    b.strip(1.61*d,.014,10.61,.124,1.14,teal)
    b.strip(1.61*d,.014,11.55,.124,.41,teal)
  }
  b.box([0,-.012,11.19],[3.82,.023,2.42],iron)
  b.strip(0,.007,10.06,3.7,.085,cold)
  for(let i=0;i<7;i++)b.strip(0,.005,10.45+i*.254,2.96,.052,gunmetal)
}

// Stowed articulated maintenance arm, hydraulic cylinder and suspended claw.
function crane(b:Batch) {
  b.drum([0,.29,0],1.34,.58,gunmetal,1.19,24)
  b.drum([0,.68,0],1.14,.21,orange,1.14,24)
  b.drum([0,.85,0],.94,.17,carbon,.94,20)
  b.box([0,1.34,0],[1.56,.96,1.7],hazard,.145)
  b.rod([0,1.42,0],[-1.07,3.61,-1.02],.58,iron)
  b.rod([-1.08,3.62,-1],[-1.08,3.62,2.56],.47,hazard)
  for(const side of sides){
    b.rod([.59*side,.83,.46],[-.98+.51*side,3.56,-.71],.12,steel)
    b.rod([.59*side,.83,.46],[-.44+.56*side,2.05,-.06],.18,gunmetal)
    b.rod([-1.08+.37*side,3.5,-1.23],[-1.08+.37*side,3.5,2.44],.115,iron)
    b.cable([-.7+.21*side,3.66,-1.3],[1.06+.23*side,4.47,.77],[-1.05+.21*side,3.61,1.12],.085,gasket)
    b.rod([-1.08+.23*side,3.47,2.56],[-1.08+.5*side,2.42,2.56],.137,orange)
    b.rod([-1.08+.5*side,2.42,2.56],[-1.08+.16*side,2.14,2.56],.1,steel)
  }
  for(const z of [-1.03,2.52]){
    b.rod([-1.77,3.61,z],[-.38,3.61,z],.55,carbon,14)
    b.rod([-1.8,3.61,z],[-.35,3.61,z],.366,steel,14)
    b.rod([-1.83,3.61,z],[-.32,3.61,z],.168,amber)
  }
}

function fixtures() {
  const b=new Batch()
  door(b)
  for(const d of sides){
    // Recessed transverse cable trunks behind both doorways.
    b.box([0,-.42,12.41*d],[35.9,.8,3.22],dark)
    for(const h of [11.54,12.49]){
      b.rod([-17.93,.06,h*d],[17.93,.06,h*d],.36,carbon,10)
      for(let x=-16;x<=16;x+=4)b.rod([x-.17,.06,h*d],[x+.17,.06,h*d],.38,gunmetal,10)
    }
    for(let x=-15;x<18;x+=6){
      b.box([x,.2,d*13.13],[5.96,.61,1.24],carbon)
      b.box([x,.5,d*13.2],[4.86,.055,.67],dark)
      b.strip(x,.533,d*13.2,1.32,.076,iron)
    }
  }
  b.at([14,.24,-4.5],[0,.14,0],()=>crane(b))
  b.at([-14,.24,4.5],[0,Math.PI+.08,0],()=>crane(b))
  for(const d of sides)b.at([15*d,.24,4*d],[0,d===1?0:Math.PI,0],()=>{
    for(const z of [-2.83,0,2.83]){
      b.drum([0,1.53,z],1.14,2.94,petrol,1.14,18)
      b.drum([0,1.52,z],1.156,.261,gunmetal,1.156,18)
      b.drum([0,2.82,z],1.149,.114,hazard,1.149,18)
      b.drum([0,3,z],1.18,.18,steel,1.18,18)
      b.drum([0,3.16,z],.91,.14,iron)
      b.drum([0,3.27,z],.44,.08,carbon)
      b.drum([0,3.34,z],.19,.093,orange)
      for(let j=0;j<8;j++){
        const angle=j*Math.PI/4
        b.drum([Math.sin(angle)*.983,3.09,z+Math.cos(angle)*.983],.049,.061,carbon,.049,6)
      }
      b.rod([0,3.47,z],[-1.56,3.47,z],.082,brass)
      b.rod([-1.56,3.47,z],[-1.56,.14,z],.082,brass)
    }
    b.rod([-1.56,3.47,-3.04],[-1.56,3.47,3.04],.116,iron)
  })
  // Large worn R / 07 stencil at the north end.
  b.at([0,.012,-8.46],[0,0,0],()=>{
    for(const x of [-1.98,-.124,.62])b.strip(x,0,0,.146,1.2,paint)
    for(const z of [-.53,.53])b.strip(.248,0,z,.608,.14,paint)
    for(const z of [-.53,0])b.strip(-1.57,0,z,.7,.14,paint)
    b.strip(-1.18,0,-.27,.142,.66,paint)
    b.strip(-.653,0,0,.456,.156,paint)
    b.strip(1.45,0,-.53,.91,.14,paint)
    b.at([-1.42,0,.282],[0,.723,0],()=>b.strip(0,0,0,.165,.74,paint))
    b.at([1.594,0,.038],[0,-.412,0],()=>b.strip(0,0,0,.159,1.19,paint))
    for(const d of sides){
      b.strip(4.92*d,0,0,4.53,.042,paint)
      b.strip(2.52*d,0,0,.088,.34,paint)
    }
  })
  return b
}

export function addWorkshop(root:T.Group,material:T.Material) {
  const bay=sideBay().mesh(material), mirrored=bay.clone()
  mirrored.rotation.y=Math.PI
  root.add(bay,mirrored,fixtures().mesh(material))
}

// A recessed disconnect stays flush with the floor during the charge.
export function addBreaker(root:T.Group,material:T.Material) {
  const socket=new Batch(), panel=new Batch()
  socket.strip(switchX,.008,switchZ,1.43,1.22,gunmetal)
  socket.strip(switchX,.01,switchZ,1.24,1.08,carbon)
  for(const d of sides){
    socket.strip(switchX+d*.676,.015,switchZ,.06,.96,teal)
    socket.strip(switchX,.015,switchZ+d*.53,1.26,.065,teal)
  }
  root.add(socket.mesh(material))
  panel.box([0,.44,0],[.66,.83,.45],gunmetal,.072)
  panel.box([0,.91,0],[1.14,.19,.82],pearl,.05)
  panel.box([0,1,0],[1.02,.036,.68],gasket)
  panel.box([-.21,1.02,0],[.52,.017,.54],petrol)
  for(let j=0;j<3;j++)panel.strip(-.208,1.03,-.122+.106*j,.37,.048,teal)
  for(const d of sides)panel.rod([.3,1.05,.121*d],[.3,1.16,.121*d],.043,steel)
  panel.rod([.3,1.17,-.2],[.3,1.17,.2],.088,orange)
  const terminal=panel.mesh(material)
  terminal.position.set(switchX,0,switchZ)
  terminal.name='Disconnect'
  root.add(terminal)
  return terminal
}

function droneShell() {
  const b=new Batch()
  b.box([0,-.04,0],[1.19,.47,1.65],carbon,.18)
  b.box([0,-.17,0],[1.29,.23,1.35],iron,.096)
  b.box([0,.063,-.79],[.97,.43,.53],enamel,.15)
  b.box([0,.149,-1.013],[.76,.172,.107],gasket,.055)
  b.box([0,.15,-1.078],[.464,.069,.032],eye)
  b.box([0,.09,.734],[.94,.36,.344],orange,.086)
  b.strip(0,.273,.696,.522,.168,carbon)
  b.drum([0,.215,0],.538,.14,steel,.46,24)
  b.drum([0,.304,0],.417,.086,gasket,.417,24)
  for(const d of sides) {
    b.rod([d*.397,.069,-.38],[d*.975,.068,-.313],.092,gunmetal)
    b.rod([d*.37,.041,.38],[d*.894,.13,.33],.108,iron)
    b.rod([d*.34,-.223,-.51],[d*.57,-.472,-.61],.064,steel)
    b.rod([d*.34,-.223,.44],[d*.57,-.472,.53],.064,steel)
    b.rod([d*.57,-.472,-.71],[d*.57,-.472,.67],.078,gasket)
    b.box([d*.468,.055,-.677],[.288,.31,.54],orange,.076)
    b.rod([d*.36,.15,.77],[d*.56,.16,.92],.115,carbon)
    b.rod([d*.56,.16,.92],[d*.63,.16,.982],.089,teal)
    b.drum([d*.956,.079,0],.445,.244,iron,.485,20)
    b.drum([d*.956,.192,0],.485,.061,orange,.485,20)
    b.drum([d*.956,.224,0],.391,.015,gasket,.391,20)
    b.drum([d*.956,.256,0],.104,.043,steel,.077,10)
    b.box([d*.861,.036,.53],[.313,.29,.26],pearl,.044)
    b.strip(d*.861,.184,.53,.202,.11,amber)
    b.cable([d*.71,.059,.59],[d*.724,.035,.975],[d*.367,.043,.861],.032,brass)
  }
  return b
}

export function addDrone(root:T.Group,material:T.Material) {
  const drone=droneShell().mesh(material)
  drone.name='R-07'
  root.add(drone)
  const blades=new Batch()
  for(let i=0;i<7;i++)blades.at([0,0,0],[0,i*Math.PI*2/7,0],()=>{
    blades.at([.22,0,.035],[.184,.25,0],()=>blades.strip(0,0,0,.286,.098,steel))
  })
  const fan=blades.mesh(material)
  fan.position.set(.956,.25,0)
  const fan2=fan.clone()
  fan2.position.x=-.956
  const shell=new Batch()
  shell.box([.17,.415,-.034],[.33,.153,.945],orange,.073)
  shell.box([.396,.353,-.027],[.148,.106,.692],pearl,.04)
  for(let i=0;i<4;i++)shell.strip(.183,.493,.008+i*.077,.18,.036,gunmetal)
  shell.strip(.162,.494,-.22,.194,.079,glow)
  const left=shell.mesh(material), right=left.clone()
  right.rotation.y=Math.PI
  const core=new Batch()
  core.drum([0,0,0],.32,.355,brass,.32,18)
  for(let i=-1;i<=1;i++)core.drum([0,i*.121,0],.346,.048,teal,.346,20)
  core.drum([0,.204,0],.295,.039,carbon,.295,20)
  core.drum([0,.234,0],.236,.023,cold,.236,20)
  const vent=core.mesh(material)
  const alarm=new Batch()
  alarm.drum([0,0,0],.147,.082,carbon,.147,12)
  alarm.drum([0,.071,0],.119,.12,eye,.117,12)
  alarm.box([0,.108,-.117],[.189,.054,.086],glow)
  const beacon=alarm.mesh(material)
  beacon.position.set(0,.33,.711)
  drone.add(fan,fan2,left,right,vent,beacon)
  return {drone,fan,fan2,left,right,vent,beacon}
}
