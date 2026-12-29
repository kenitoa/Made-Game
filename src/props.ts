import * as THREE from 'three'
import { finishes, Structure } from './facilities'

const { ivory, pearl, steel, slate, petrol, graphite, copper, brass, aqua, amber, frost, display } = finishes

// The clipped silhouette repeats on the screen, case and robot faceplate.
function panel(s: Structure, width: number, height: number, corner: number, z: number, depth: number, color: number) {
  const x = width / 2
  const y = height / 2
  s.plate([
    [-x + corner, -y], [x - corner, -y], [x, corner - y], [x, y - corner],
    [x - corner, y], [corner - x, y], [-x, y - corner], [-x, corner - y],
  ], z, depth, color)
}

function terminal(s: Structure, status: number) {
  s.drum(0, .1, .42, petrol, .36, 8)
  s.drum(.1, .15, .34, status, .31, 8)
  s.drum(.15, .29, .32, steel, .2, 8)
  s.plate([[-.16, .24], [.16, .24], [.105, .76], [.21, 1.05], [-.21, 1.05], [-.105, .76]], -.045, .28, ivory)
  s.box([0, .545, .099], [.097, .48, .02], graphite)
  s.box([0, .59, .111], [.043, .26, .009], status)
  s.at([0, 1.096, 0], [-.43, 0, 0], () => {
    panel(s, .99, .681, .097, -.049, .185, pearl)
    panel(s, .93, .622, .081, .055, .072, graphite)
    panel(s, .808, .51, .061, .097, .021, display)
    s.box([0, .18, .109], [.683, .027, .012], aqua)
    s.box([-.132, -.018, .108], [.019, .239, .012], steel)
    for (let i = 0; i < 4; i++) {
      const length = [.39, .28, .345, .19][i]
      s.box([-.076 + length / 2, .082 - i * .067, .109], [length, .022, .012], i < 2 ? frost : aqua)
    }
    s.add(new THREE.RingGeometry(.07, .09, 10).translate(-.251, -.008, .12), status)
    s.box([0, -.286, .105], [.19, .021, .021], status)
    s.box([0, -.347, .163], [.84, .074, .225], petrol)
    s.box([-.09, -.303, .193], [.54, .021, .067], steel)
    s.box([.301, -.303, .193], [.102, .021, .067], status)
  })
}

function box(s: Structure, status: number) {
  s.at([0, .397, 0], [-Math.PI / 2, 0, 0], () => {
    panel(s, .866, .693, .091, -.156, .482, slate)
    panel(s, .909, .706, .09, -.112, .349, pearl)
    panel(s, .893, .716, .09, .107, .068, status)
    panel(s, .93, .743, .098, .222, .184, petrol)
    panel(s, .854, .692, .085, .342, .06, ivory)
    panel(s, .365, .261, .054, .377, .019, slate)
    s.box([0, 0, .389], [.215, .074, .019], status)
  })
  for (const side of [-1, 1]) {
    s.box([side * .304, .398, 0], [.091, .783, .735], graphite)
    s.box([side * .304, .653, 0], [.109, .273, .762], copper)
    s.box([0, .464, side * .371], [.235, .219, .058], petrol)
    s.box([0, .479, side * .403], [.148, .083, .024], status)
    s.box([side * .457, .284, 0], [.038, .128, .319], graphite)
    s.box([side * .479, .296, 0], [.021, .054, .254], steel)
  }
}

function sensor(s: Structure, status: number) {
  s.drum(0, .17, .34, petrol, .26, 8)
  s.drum(.17, .35, .247, steel, .19, 8)
  s.drum(.35, 1.13, .148, graphite, .107, 8)
  s.drum(1.13, 1.24, .16, status, .205, 8)
  s.drum(1.24, 1.33, .23, petrol, .239, 8)
  s.drum(1.33, 1.36, .155, frost, .132, 8)
  s.around(4, Math.PI / 4, () => {
    s.plate([[-.061, .31], [.061, .31], [.052, 1.13], [0, 1.28], [-.052, 1.13]], .148, .08, pearl)
  })
  s.box([0, .81, .147], [.041, .409, .038], status)
  s.add(new THREE.OctahedronGeometry(.118).scale(1, 1.37, 1).translate(0, 1.618, 0), status)
  s.around(2, 0, () => {
    s.add(new THREE.RingGeometry(.196, .221, 4).scale(1, 1.12, 1).translate(0, 1.618, 0), brass)
  })
}

function bot(s: Structure, status: number) {
  // Jet housing under the face, then the smooth ceramic helmet and visor.
  s.drum(.299, .403, .091, aqua, .13, 6)
  s.drum(.403, .52, .177, petrol, .201, 6)
  s.drum(.52, .562, .212, status, .198, 6)
  s.add(new THREE.SphereGeometry(1, 12, 6).scale(.369, .305, .328).translate(0, .78, 0), ivory)
  s.at([0, .762, 0], [-.075, 0, 0], () => {
    panel(s, .592, .356, .113, .229, .137, steel)
    panel(s, .555, .31, .092, .295, .069, graphite)
    for (const side of [-1, 1]) {
      s.add(new THREE.PlaneGeometry(.071, .042).translate(side * .118, .03, .335), aqua)
      s.add(new THREE.PlaneGeometry(.034, .063).translate(side * .152, .003, .335), aqua)
      s.add(new THREE.PlaneGeometry(.034, .063).translate(side * .083, .003, .335), aqua)
      s.add(new THREE.PlaneGeometry(.068, .014).translate(side * .175, -.065, .335), status)
    }
  })
  for (const side of [-1, 1]) {
    s.box([side * .341, .813, 0], [.103, .118, .129], petrol)
    s.add(new THREE.TorusGeometry(.114, .031, 3, 9).translate(side * .425, .885, 0), status)
  }
  s.drum(1.067, 1.107, .097, petrol, .087, 6)
  s.drum(1.107, 1.15, .076, status, .042, 6)
}

const props = { terminal, box, sensor, bot }

export function createProp(kind: keyof typeof props, powered: boolean): THREE.Group {
  const model = new Structure()
  props[kind](model, powered ? aqua : amber)
  return model.finish(kind)
}
