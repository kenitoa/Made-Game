import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { coating, finishes, hullMaterial, uvScale } from './architecture'

export { finishes }

type Point = [number, number, number]
type Profile = [number, number][]

const tau = Math.PI * 2
const { ivory, pearl, steel, slate, petrol, graphite, glass, copper, brass, coral, aqua, amber, frost, display } = finishes
const lamps = new Set([aqua, amber, frost, display])

// Bake the local transforms into two indexed batches. Small details share
// vertex colors instead of needing a material and a draw for every panel.
export class Structure {
  private hull: THREE.BufferGeometry[] = []
  private lighting: THREE.BufferGeometry[] = []
  private frame = new THREE.Matrix4()

  at(origin: Point, rotation: Point, build: () => void) {
    const parent = this.frame
    const local = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation))
    local.setPosition(...origin)
    this.frame = local.premultiply(parent)
    build()
    this.frame = parent
  }

  around(count: number, offset: number, build: (i: number) => void) {
    for (let i = 0; i < count; i++) {
      this.at([0, 0, 0], [0, offset + tau * i / count, 0], () => build(i))
    }
  }

  add(geometry: THREE.BufferGeometry, color: number, circumference = 0) {
    const lit = lamps.has(color)
    const {position, normal, uv} = geometry.attributes
    const count = position.count
    if (lit) {
      geometry.deleteAttribute('uv')
    } else {
      // Keep each panel's machining direction when its transform is baked.
      // Unroll lathes by arc length so detail follows their curved profile.
      const coords = new Int16Array(count * 2)
      const attributes = new Uint8Array(count * 4)
      const finish = coating(color)
      for (let i = 0; i < count; i++) {
        const top = Math.abs(normal.getY(i)) > .7
        const side = Math.abs(normal.getX(i)) > .7
        const round = circumference && !top
        let u = round ? uv.getX(i)*circumference : side ? position.getZ(i) : position.getX(i)
        let v = top ? position.getZ(i) : position.getY(i)
        if (color === glass) {
          u = uv.getX(i) * Math.max(1, Math.round(circumference/1.16))
          v = uv.getY(i)
        }
        coords[i*2] = Math.round(u*uvScale)
        coords[i*2+1] = Math.round(v*uvScale)
        attributes.set(finish, i*4)
      }
      geometry.setAttribute('uv', new THREE.BufferAttribute(coords, 2))
      geometry.setAttribute('finish', new THREE.BufferAttribute(attributes, 4, true))
    }
    geometry.applyMatrix4(this.frame)
    // Quantize only after transforming the normals, including tilted props.
    const packed = new THREE.BufferAttribute(new Int8Array(count * 3), 3, true)
    for (let i = 0; i < count; i++) packed.setXYZ(i, normal.getX(i), normal.getY(i), normal.getZ(i))
    geometry.setAttribute('normal', packed)
    if (!geometry.index) {
      const indices = new Uint16Array(count)
      for (let i = 0; i < count; i++) indices[i] = i
      geometry.setIndex(new THREE.BufferAttribute(indices, 1))
    }
    const tint = new THREE.Color(color)
    const colors = new THREE.BufferAttribute(new Uint8Array(count * 3), 3, true)
    for (let i = 0; i < count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b)
    geometry.setAttribute('color', colors)
    const batch = lit ? this.lighting : this.hull
    batch.push(geometry)
  }

  box(center: Point, size: Point, color: number) {
    this.add(new THREE.BoxGeometry(...size).translate(...center), color)
  }

  // A clipped or sloping armor plate, drawn in local XY and extruded along Z.
  plate(outline: Profile, z: number, depth: number, color: number) {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
    const plate = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false })
    this.add(plate.translate(0, 0, z - depth / 2), color)
  }

  shell(profile: Profile, color: number, sides = 32, arc = tau, start = 0) {
    const contour = profile.map(([r, y]) => new THREE.Vector2(r, y))
    this.add(new THREE.LatheGeometry(contour, sides, start, arc), color, profile[0][0]*arc)
  }

  drum(bottom: number, top: number, radius: number, color: number, upper = radius, sides = 24) {
    const geometry = new THREE.CylinderGeometry(upper, radius, top - bottom, sides)
    this.add(geometry.translate(0, (top + bottom) / 2, 0), color, Math.PI*(upper+radius))
  }

  rod(from: Point, to: Point, radius: number, color: number) {
    const start = new THREE.Vector3(...from)
    const direction = new THREE.Vector3(...to).sub(start)
    const center = start.addScaledVector(direction, .5)
    const rod = new THREE.CylinderGeometry(radius, radius, direction.length(), 6)
    rod.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, direction.normalize()))
    this.add(rod.translate(center.x, center.y, center.z), color)
  }

  finish(name: string) {
    const group = new THREE.Group()
    group.name = name
    const {material: coat} = hullMaterial()
    const body = new THREE.Mesh(mergeGeometries(this.hull), coat)
    body.castShadow = true
    body.receiveShadow = true
    const lights = new THREE.Mesh(mergeGeometries(this.lighting), new THREE.MeshBasicMaterial({ vertexColors: true }))
    group.add(body, lights)
    return group
  }
}

function foot(s: Structure, radius: number) {
  s.drum(-1, .2, radius, slate)
  s.drum(.2, .46, radius, steel, radius - .24)
  s.drum(.46, .6, radius - .24, petrol)
}

function beacon(s: Structure, x: number, y: number, z: number) {
  s.at([x, y, z], [0, 0, 0], () => {
    s.drum(0, .48, .23, graphite, .15, 8)
    s.drum(.48, 1.62, .083, steel, .045, 8)
    s.drum(1.62, 1.75, .105, amber, .105, 8)
    s.drum(1.75, 2.25, .052, petrol, .015, 6)
  })
}

function airlock(s: Structure, front: number) {
  s.at([0, 0, front], [0, 0, 0], () => {
    s.plate([[-1.68, .34], [-1.68, 2.97], [-1.05, 3.6], [1.05, 3.6], [1.68, 2.97], [1.68, .34]], -.45, 1.6, pearl)
    s.plate([[-1.28, .42], [-1.28, 2.75], [-.82, 3.21], [.82, 3.21], [1.28, 2.75], [1.28, .42]], .37, .14, graphite)
    for (const side of [-1, 1]) {
      s.box([side * .526, 1.59, .46], [1.01, 2.23, .07], slate)
      s.box([side * .535, 2.09, .504], [.81, .49, .035], glass)
      s.box([side * .535, 2.29, .528], [.8, .047, .022], aqua)
      s.box([side * 1.45, 1.68, .37], [.19, 2.48, .11], copper)
      s.box([side * 1.45, 1.68, .434], [.087, 1.77, .03], frost)
    }
    s.box([0, 2.99, .455], [1.3, .13, .08], aqua)
    s.box([0, .31, .595], [2.62, .3, .7], steel)
    s.box([0, .15, .93], [2.83, .3, .58], petrol)
  })
}

function halo(s: Structure, y: number, radius: number, tilt: number) {
  s.at([0, y, 0], [tilt, 0, -.14], () => {
    const inner = radius - .44
    s.shell([[inner, -.24], [radius, -.24], [radius, .24], [inner, .24], [inner, -.24]], petrol, 48)
    s.shell([[inner - .03, .14], [inner - .03, -.14]], aqua, 48)
    s.shell([[radius + .015, -.1], [radius + .015, .1]], aqua, 48)
    s.around(8, 0, (i) => {
      s.shell([[radius - .06, -.31], [radius + .08, -.31], [radius + .08, .31], [radius - .06, .31]], i % 2 ? ivory : brass, 4, .45, -.225)
      s.box([0, 0, radius + .07], [.24, .8, .22], steel)
      s.box([0, -.32, radius + .2], [.25, .21, .06], aqua)
    })
  })
}

function spire(s: Structure) {
  foot(s, 6.8)
  s.drum(.59, 3.65, 5.96, petrol, 5.54)
  s.drum(3.65, 4.02, 5.62, aqua)
  s.drum(4.02, 4.36, 5.89, copper)
  s.drum(4.36, 6.62, 5.85, pearl, 3.71)
  s.drum(6.62, 8.24, 3.71, graphite, 2.45)
  s.drum(8.24, 28.15, 2.42, petrol, 1.14, 16)
  s.drum(28.15, 32.1, 1.14, glass, 1.85, 16)
  s.drum(32.1, 36, 1.85, brass, .66, 16)
  s.drum(36, 41, .66, pearl, .19, 12)
  s.drum(41, 45, .19, aqua, .018, 8)
  s.around(4, 0, () => {
    airlock(s, 5.59)
    s.rod([0, 7.9, 2.45], [0, 28.35, 1.16], .155, aqua)
    s.at([0, 0, 0], [0, Math.PI / 4, 0], () => {
      // Swept pylons with an exposed service spine and a contrasting inner seam.
      s.at([0, 0, 0], [0, -Math.PI / 2, 0], () => {
        s.plate([[1.63, 7], [4, 1], [6.75, 1], [6.6, 5], [3.16, 17.75], [1.7, 23.1]], 0, 2.04, slate)
        s.plate([[5.95, .58], [6.88, .58], [6.83, 5.2], [2.76, 20.35], [2.76, 17.35], [5.84, 4.94]], 0, 2.16, ivory)
        s.plate([[6.88, 1.52], [6.88, 3.7], [6.95, 3.7], [6.95, 1.52]], 0, 2.18, coral)
        s.plate([[1.01, 14.7], [2.15, 15.92], [2.34, 28.87], [3.43, 32.93], [2.18, 36.27], [1.14, 31.87]], 0, 1.03, pearl)
        s.plate([[2.36, 29.03], [3.45, 32.91], [3.6, 32.67], [2.57, 28.88]], 0, .64, brass)
      })
      s.rod([0, 5.65, 6.78], [0, 16.88, 3.75], .105, aqua)
      s.rod([0, 18.61, 2.32], [0, 28.48, 2.43], .092, frost)
    })
  })
  for (const [y, r] of [[8.19, 2.78], [14.67, 2.21], [23.38, 1.68], [27.83, 1.56], [35.38, .99]]) {
    s.drum(y, y + .26, r, brass)
    s.drum(y + .26, y + .44, r, graphite)
  }
  halo(s, 25.8, 6.59, .15)
  halo(s, 28.5, 4.69, .15)
}

function habitat(s: Structure) {
  foot(s, 5.55)
  s.drum(.58, 1.79, 5.04, pearl, 5.29, 32)
  s.drum(1.79, 3.25, 5.26, graphite, 5.24, 32)
  s.drum(3.14, 3.31, 5.42, copper, 5.37, 32)
  s.shell([[5.34, 3.24], [5.42, 3.45], [5.4, 3.69], [5.15, 4.18], [4.5, 4.91], [3.52, 5.56], [2.59, 5.95], [1.64, 6.12]], slate)
  s.around(12, 0, (i) => {
    s.shell([[5.32, 1.94], [5.31, 3.06]], i % 3 ? glass : slate, 4, .462, -.231)
    s.shell([[5.35, 2.91], [5.35, 3.06]], i % 3 ? aqua : amber, 4, .462, -.231)
    s.shell([[5.37, 3.26], [5.48, 3.48], [5.45, 3.72], [5.22, 4.21], [4.58, 4.96], [3.57, 5.63], [2.64, 6.03], [1.66, 6.19]], i % 3 ? ivory : pearl, 6, .508, -.254)
    s.box([0, 1.08, 5.25], [.85, .24, .16], steel)
    s.box([0, 1.09, 5.344], [.53, .085, .06], petrol)
    if (i % 3 === 0) airlock(s, 4.83)
  })
  s.drum(6.06, 6.33, 1.83, petrol)
  s.drum(6.33, 6.45, 1.69, aqua)
  s.drum(6.45, 6.72, 1.76, pearl, 1.43)
  s.drum(6.72, 6.87, 1.08, glass, .97)
  beacon(s, .78, 6.71, .41)
  beacon(s, -.64, 6.16, -.3)
}

function array(s: Structure) {
  foot(s, 2.98)
  s.drum(.59, 1.29, 2.34, ivory, 1.67)
  s.drum(1.29, 1.66, 1.68, graphite)
  s.drum(1.66, 1.93, 1.75, copper, 1.5)
  s.drum(1.93, 2.86, 1.29, slate, .68)
  s.drum(2.86, 3.04, .79, aqua)
  s.drum(3.04, 3.84, .82, pearl)
  s.rod([-4.67, 3.73, 0], [4.67, 3.73, 0], .29, slate)
  for (const side of [-1, 1]) {
    s.rod([side * .42, 2.06, 0], [side * 3.45, 3.73, 0], .13, steel)
    s.rod([side * .62, 3.73, 0], [side * 1.08, 3.73, 0], .51, brass)
    s.at([side * 3.14, 3.73, 0], [-.58, 0, 0], () => {
      s.box([0, 0, .43], [4.27, 4.41, .19], pearl)
      s.box([0, 0, .55], [4.11, 4.24, .08], steel)
      for (let x = -2; x <= 2; x++) {
        for (let y = -3; y <= 3; y++) {
          s.box([x * .81, y * .597, .605], [.777, .568, .05], y < -1 ? 0x1e3870 : y < 2 ? 0x27518a : 0x3769a3)
        }
      }
      for (const edge of [-1, 1]) {
        s.box([edge * 1.59, 0, .23], [.16, 4.27, .25], slate)
        s.rod([0, 0, .05], [edge * 1.59, 2.07, .26], .081, steel)
        s.rod([0, 0, .05], [edge * 1.59, -2.07, .26], .081, steel)
        s.box([edge * 2.05, 2.13, .44], [.27, .24, .3], copper)
      }
    })
  }
}

function hangar(s: Structure) {
  // Interlocking pressure sections with a recessed ribbed shutter on the front.
  const arch: Profile = [[-6.27, -1], [-6.27, 3.58], [-5.59, 4.94], [-4.11, 5.93], [4.11, 5.93], [5.59, 4.94], [6.27, 3.58], [6.27, -1]]
  s.plate(arch, 0, 8.87, petrol)
  for (let i = -2; i <= 2; i++) {
    s.plate(arch.map(([x, y]) => [x * 1.041, y * 1.048]), i * 1.74, 1.61, i === 1 ? steel : pearl)
  }
  s.plate([[-4.62, -.72], [-4.62, 3.68], [-3.71, 4.7], [3.71, 4.7], [4.62, 3.68], [4.62, -.72]], 4.54, .23, graphite)
  for (let row = 0; row < 10; row++) {
    const width = row === 9 ? 7.53 : 8.34
    s.box([0, .19 + row * .43, 4.685], [width, .397, .094], row % 3 ? slate : steel)
  }
  s.box([0, 2.14, 4.77], [.15, 4.27, .093], graphite)
  s.box([0, 4.88, 4.51], [7.65, .24, .31], aqua)
  s.box([0, 5.38, 4.447], [7.75, .58, .22], graphite)
  for (let i = -3; i <= 3; i++) {
    s.box([i * 1.06, 5.38, 4.58], [.95, .41, .073], glass)
    s.box([i * 1.06, 5.56, 4.627], [.91, .066, .036], frost)
  }
  for (const side of [-1, 1]) {
    s.at([0, 0, 0], [0, side < 0 ? Math.PI : 0, 0], () => {
      for (const z of [-3.58, 0, 3.58]) {
        s.plate([[5.74, -.83], [6.83, -.83], [6.83, 3.17], [5.77, 5.21], [4.11, 6.36], [3.95, 5.92], [5.5, 3.93]], z, .52, ivory)
        s.box([6.77, 1.4, z], [.27, .52, .59], coral)
      }
      s.box([6.49, 2.45, 0], [.24, .95, 6.77], petrol)
      for (let i = -4; i <= 4; i++) {
        s.box([6.632, 2.51, .74 * i], [.115, .57, .57], glass)
        s.box([6.695, 2.72, .74 * i], [.024, .1, .57], aqua)
      }
      s.box([2.78, 6.31, -.67], [1.77, .35, 4.55], slate)
      for (let i = -4; i <= 4; i++) s.box([2.78, 6.54, -.67 + .46 * i], [1.63, .15, .26], steel)
    })
    s.box([side * 5.46, 1.82, 4.58], [1.17, 4.17, .52], pearl)
    s.box([side * 5.45, 1.85, 4.934], [.64, 3.31, .29], graphite)
    s.box([side * 5.45, 2.53, 5.111], [.27, 1.59, .09], amber)
    s.box([side * 4.61, .2, 4.95], [.38, 1.93, .78], copper)
  }
  beacon(s, 3.17, 6.21, 2.98)
  beacon(s, -3.17, 6.21, 2.98)
}

function dish(s: Structure) {
  foot(s, 3.65)
  s.drum(.58, 1.5, 3.04, ivory, 2.62)
  s.drum(1.5, 1.87, 2.62, graphite)
  s.drum(1.87, 2.01, 2.59, aqua)
  s.drum(2.01, 2.41, 2.65, steel, 2.03)
  s.drum(2.41, 2.77, 2.06, copper)
  s.drum(2.77, 4.26, 1.49, petrol, .94)
  for (const side of [-1, 1]) {
    const support: Profile = [[.91, 2.58], [1.97, 2.58], [1.66, 3.31], [1.02, 4.91], [.68, 4.91]]
    s.plate(support.map(([x, y]) => [side * x, y]), 0, 1.44, pearl)
    s.rod([0, 4.59, 0], [side * 1.32, 4.59, 0], .56, slate)
    s.rod([side * 1.32, 4.59, 0], [side * 1.48, 4.59, 0], .39, brass)
  }
  s.at([0, 4.59, 0], [.92, -.15, .14], () => {
    // Closed parabolic reflector. The outward profile goes from the hub to
    // the lip, then back to the hub on the concave receiving face.
    const bowl: Profile = [[.4, .48], [1.22, .63], [2.38, .99], [3.49, 1.48], [4.25, 1.97],
      [4.25, 2.12], [3.49, 1.65], [2.38, 1.16], [1.22, .82], [.4, .72]]
    s.drum(0, .97, .81, slate, .5)
    s.drum(.96, 1.12, .52, aqua)
    s.around(16, 0, (i) => {
      s.shell(bowl, i % 2 ? pearl : ivory, 3, tau / 16)
      s.rod([0, .43, .75], [0, .94, 2.44], .085, slate)
      s.rod([0, .94, 2.44], [0, 1.95, 4.23], .078, steel)
      s.box([0, 2.055, 4.23], [.19, .27, .16], i % 4 ? steel : copper)
      if (i % 4 === 0) {
        s.rod([0, 2.06, 4.15], [0, 4.82, .28], .063, petrol)
        s.rod([0, 2.23, 3.92], [0, 2.91, 2.96], .101, brass)
      }
    })
    s.shell([[4.268, 1.984], [4.268, 2.11]], petrol, 48)
    s.drum(4.39, 4.91, .43, graphite, .27, 12)
    s.drum(4.91, 5.12, .28, aqua, .28, 12)
    s.drum(5.12, 5.45, .28, brass, .123, 12)
  })
}

const builders = { spire, habitat, array, hangar, dish }

export function createFacility(kind: keyof typeof builders): THREE.Group {
  const structure = new Structure()
  builders[kind](structure)
  return structure.finish(kind)
}
