import * as T from 'three'

type XYZ = [number, number, number]
const pi = Math.PI

// Albedo, metalness, roughness, wear, powered emission. A single draw can
// include everything from anodized brackets to a backlit lens.
export type Finish = readonly [number, number, number, number, number?]
export const enamel: Finish = [0xe6e1d2, .12, .37, .42]
export const pearl: Finish = [0xbcc7cb, .22, .43, .58]
export const steel: Finish = [0xa5b5c0, .76, .31, .74]
export const iron: Finish = [0x617787, .57, .53, .95]
export const gunmetal: Finish = [0x354753, .36, .45, .67]
export const carbon: Finish = [0x1c2731, .21, .57, .38]
export const gasket: Finish = [0x13191f, .02, .82, .23]
export const orange: Finish = [0xf66822, .16, .38, .42]
export const hazard: Finish = [0xffbc43, .13, .42, .35]
export const brass: Finish = [0xd6974f, .68, .32, .68]
export const blueGlass: Finish = [0x173e62, .28, .16, .08]
export const teal: Finish = [0x4bedef, 0, .19, 0, .76]
export const glow: Finish = [0xffdfa0, 0, .22, 0, .93]
export const cold: Finish = [0xc8ffff, 0, .24, 0, .94]

const unit = new T.BoxGeometry()
const face = new T.PlaneGeometry().rotateX(-pi/2)
export const head = new T.CircleGeometry(1,6).rotateX(-pi/2)
const axis = new T.Vector3(0, 1, 0)
const cylinders = new Map<number,T.CylinderGeometry>()
function cylinder(segments:number) {
  let template = cylinders.get(segments)
  if (!template) {
    template = new T.CylinderGeometry(1,1,1,segments)
    cylinders.set(segments,template)
  }
  return template
}

// Share a 96-vertex rounded-box topology across the entire kit. Its inner
// ring sets the flat faces, its outer ring supplies the bevel normals.
const rounded = new T.BoxGeometry(1,1,1,3,3,3)
const {position,normal} = rounded.attributes
const bevelNormal = new T.Vector3()
for (let i=0; i<position.count; i++) {
  bevelNormal.fromBufferAttribute(position,i)
  bevelNormal.set(Math.round(bevelNormal.x*2),Math.round(bevelNormal.y*2),Math.round(bevelNormal.z*2)).normalize()
  normal.setXYZ(i,bevelNormal.x,bevelNormal.y,bevelNormal.z)
}

// Bake each independently moving part as one indexed mesh. Quantize the
// normal and finish channels, and generate metre-scale UVs in local space.
export class Batch {
  private frame = new T.Matrix4()
  private transform = new T.Matrix4()
  private orientation = new T.Matrix3()
  private point = new T.Vector3()
  private normal = new T.Vector3()
  private tint = new T.Color()
  private pos: number[] = []
  private norm: number[] = []
  private color: number[] = []
  private finish: number[] = []
  private indices: number[] = []

  at(center: XYZ, angle: XYZ, draw: () => void) {
    const parent = this.frame
    this.frame = new T.Matrix4().makeRotationFromEuler(new T.Euler(...angle)).setPosition(...center).premultiply(parent)
    draw()
    this.frame = parent
  }

  add(g: T.BufferGeometry, m: Finish, center: XYZ, size?: XYZ, q?: T.Quaternion, radius=0) {
    const matrix = this.transform.identity()
    if (q) matrix.makeRotationFromQuaternion(q)
    if (size && !radius) matrix.scale(this.point.set(...size))
    matrix.setPosition(...center).premultiply(this.frame)
    this.orientation.getNormalMatrix(matrix)
    const start = this.pos.length / 3
    const { position, normal } = g.attributes
    const c = this.tint.setHex(m[0])
    for (let i = 0; i < position.count; i++) {
      const p = this.point.fromBufferAttribute(position,i)
      const n = this.normal.fromBufferAttribute(normal,i)
      if (radius && size) {
        p.x = Math.sign(p.x)*(size[0]/2-radius) + n.x*radius
        p.y = Math.sign(p.y)*(size[1]/2-radius) + n.y*radius
        p.z = Math.sign(p.z)*(size[2]/2-radius) + n.z*radius
      }
      p.applyMatrix4(matrix)
      n.applyNormalMatrix(this.orientation)
      this.pos.push(p.x, p.y, p.z)
      this.norm.push(Math.round(n.x*127), Math.round(n.y*127), Math.round(n.z*127))
      // Darken tucked undersides to retain separation under a bright sky.
      const occlusion = (m[4] ? 1 : .94 + .06*n.y - .16*Math.max(0,-n.y))*255
      this.color.push(Math.round(c.r*occlusion), Math.round(c.g*occlusion), Math.round(c.b*occlusion))
      this.finish.push(m[1]*255, m[2]*255, m[3]*255, (m[4] ?? 0)*255)
    }
    const idx = g.index
    if (idx) {
      for (let i = 0; i < idx.count; i++) this.indices.push(start + idx.getX(i))
    } else {
      for (let i = 0; i < position.count; i++) this.indices.push(start + i)
    }
  }

  box(c: XYZ, size: XYZ, m: Finish, bevel = 0) {
    if (bevel) this.add(rounded, m, c, size, undefined, Math.min(bevel, size[0]/2, size[1]/2, size[2]/2))
    else this.add(unit, m, c, size)
  }

  // Flush stencils and grilles have no visible side or bottom faces.
  strip(x:number,y:number,z:number,w:number,d:number,m:Finish) {
    this.add(face,m,[x,y,z],[w,1,d])
  }

  drum(c: XYZ, r: number, h: number, m: Finish, top = r, segments = 16) {
    if (r === top) this.add(cylinder(segments), m, c, [r,h,r])
    else this.add(new T.CylinderGeometry(top, r, h, segments), m, c)
  }

  rod(from: XYZ, to: XYZ, r: number, m: Finish, segments = 8) {
    const d = new T.Vector3(...to).sub(new T.Vector3(...from))
    const center: XYZ = [from[0]+d.x/2,from[1]+d.y/2,from[2]+d.z/2]
    const scale: XYZ = [r, d.length(), r]
    this.add(cylinder(segments), m,
      center, scale, new T.Quaternion().setFromUnitVectors(axis, d.normalize()))
  }

  cable(start: XYZ, control: XYZ, end: XYZ, r: number, m: Finish) {
    const curve = new T.QuadraticBezierCurve3(new T.Vector3(...start), new T.Vector3(...control), new T.Vector3(...end))
    this.add(new T.TubeGeometry(curve, 10, r, 6), m, [0,0,0])
  }

  mesh(material: T.Material) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    geometry.setAttribute('normal', new T.Int8BufferAttribute(this.norm, 3, true))
    geometry.setAttribute('color', new T.Uint8BufferAttribute(this.color, 3, true))
    geometry.setAttribute('finish', new T.Uint8BufferAttribute(this.finish, 4, true))
    geometry.setIndex(this.indices)
    const mesh = new T.Mesh(geometry, material)
    mesh.renderOrder=-2
    mesh.receiveShadow = mesh.castShadow = true
    return mesh
  }
}

export function surface(sheet: {value:T.Texture | null}, available: {value:number}, power: {value:number}) {
  const mat = new T.MeshStandardMaterial({vertexColors:true})
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { sheet, available, power })
    shader.vertexShader = 'attribute vec4 finish; varying vec4 coating; varying vec2 wearUv;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        coating = finish;
        vec3 side = abs(normal);
        wearUv = (side.y>.65 ? position.xz : side.z>.6 ? position.xy : position.zy) * .59;`)
    shader.fragmentShader = `
      varying vec4 coating;
      varying vec2 wearUv;
      uniform sampler2D sheet;
      uniform float available;
      uniform float power;
    ` + shader.fragmentShader
      .replace('#include <metalnessmap_fragment>', `
        float wear = (texture2D(sheet, wearUv).g - .625) * 2.25 * available * coating.b;
        float metalnessFactor = saturate(coating.r + .32 * max(wear,0.));
        roughnessFactor = clamp(coating.g - wear * .55, .12, .95);
        // Fine tooling marks and scuffed paint catch light independently.
        diffuseColor.rgb *= 1. + wear;
        float chips = smoothstep(.15,.37,wear) * coating.b;
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.49,.55,.59),chips);
        metalnessFactor = mix(metalnessFactor,.83,chips);
        if (coating.a > .0) {
          totalEmissiveRadiance += diffuseColor.rgb * (power * coating.a * 2.1);
          diffuseColor.rgb *= .085;
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        // Reuse the same filtered luminance for microrelief. Gradients are
        // scaled down at distance so distant panel edges do not shimmer.
        vec2 slope = vec2(dFdx(wear),dFdy(wear));
        normal = normalize(normal - vec3(slope * .24,0.) * saturate(1.-length(vViewPosition)*.07));`)
      .replace('#include <opaque_fragment>', `
        #ifndef USE_ENVMAP
        // Interior scenes without an environment use an analytic dome.
        vec3 V = normalize(vViewPosition);
        vec3 ray = transformDirectionByInverseViewMatrix(reflect(-V,normal), viewMatrix);
        float spread = .035 + .52*roughnessFactor;
        float sky = smoothstep(-spread,spread,ray.y);
        vec3 bounce = mix(vec3(.17,.17,.14),vec3(.54,.67,.89),sky);
        // Reflect the luminous band at the dome horizon and the dark ribs.
        float band = 1.-smoothstep(.02,.064+spread,abs(ray.y-.19));
        float rib = 1.-smoothstep(.012,.035+spread,abs(ray.x*.86-ray.z*.51));
        bounce += vec3(1.05,.88,.67) * band * (1.-roughnessFactor);
        bounce *= 1.-rib*sky*.57;
        float rim = pow4(1.-saturate(dot(normal,V)));
        vec3 f0 = mix(vec3(.04),diffuseColor.rgb,metalnessFactor);
        #if NUM_HEMI_LIGHTS > 0
          bounce *= mix(hemisphereLights[0].groundColor,hemisphereLights[0].skyColor,sky)*.63;
        #endif
        outgoingLight += bounce * mix(f0,vec3(1.),rim) * (1. - roughnessFactor*.82);
        #endif
        #include <opaque_fragment>`)
  }
  return mat
}

// Thin protective glass. Fresnel and the skylight reflection need no
// transmission pass or extra scene-colour render target.
export function glazing(shape:T.BufferGeometry) {
  const material = new T.MeshStandardMaterial({
    color:0x91bed2, roughness:.15, transparent:true, opacity:.105, depthWrite:false,
  })
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 glassView = normalize(vViewPosition);
      float edge = pow4(1.-saturate(dot(glassView,normal)));
      vec3 reflection = transformDirectionByInverseViewMatrix(reflect(-glassView,normal),viewMatrix);
      float skylight = 1.-smoothstep(.027,.15,abs(reflection.y-.28));
      #if NUM_HEMI_LIGHTS > 0 && !defined(USE_ENVMAP)
        outgoingLight += hemisphereLights[0].skyColor*(skylight*.66 + edge*.37);
      #endif
      diffuseColor.a += .43*edge + .14*skylight;
      #include <opaque_fragment>`)
  }
  return new T.Mesh(shape, material)
}
