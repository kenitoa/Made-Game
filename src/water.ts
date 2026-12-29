import * as T from 'three'

// The bed already contains the positions and elevations we need. Index the
// two reservoirs at terrain resolution and the outer sea at half resolution.
// The dry belt between them keeps the two grids from sharing a visible seam.
function surface(bed:T.BufferAttribute|T.InterleavedBufferAttribute,size:number) {
  const stride=size+1
  function collect(indices?:Uint16Array) {
    let n=0
    for(const step of [1,2]){
      for(let z=0;z<size;z+=step)for(let x=0;x<size;x+=step){
        const inland=Math.max(Math.abs(x-size/2),Math.abs(z-size/2))<size/3
        if(inland!==(step===1))continue
        const a=x+z*stride,b=a+stride*step,c=b+step,d=a+step
        // Allow for crests and the reduced-detail terrain triangles.
        if(Math.min(bed.getY(a),bed.getY(b),bed.getY(c),bed.getY(d))>.7)continue
        if(indices){
          indices[n]=a; indices[n+1]=b; indices[n+2]=d
          indices[n+3]=b; indices[n+4]=c; indices[n+5]=d
        }
        n+=6
      }
    }
    return n
  }
  const indices=new Uint16Array(collect())
  collect(indices)
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',bed)
  mesh.setIndex(new T.BufferAttribute(indices,1))
  return mesh
}

// Periodic wave field, computed once. RG stores slope, B height, A curvature.
// Mip filtering attenuates subpixel waves without regenerating a normal map.
function waveField() {
  const side=128,mask=side-1
  const field=new Float32Array(side*side),wave=new Float32Array(side)
  for(let i=0;i<24;i++) {
    const k=2+i*.72,angle=i*2.4
    const dx=Math.round(Math.cos(angle)*k),dz=Math.round(Math.sin(angle)*k)
    for(let j=0;j<side;j++)wave[j]=Math.sin(2*Math.PI*j/side+i*i)/k
    for(let z=0;z<side;z++)for(let x=0;x<side;x++)field[x+z*side]+=wave[(x*dx+z*dz)&mask]
  }
  const data=new Uint8ClampedArray(4*field.length)
  for(let z=0;z<side;z++)for(let x=0;x<side;x++){
    const i=x+side*z,h=field[i]
    const e=field[((x+1)&mask)+side*z],w=field[((x-1)&mask)+side*z]
    const s=field[x+side*((z+1)&mask)],n=field[x+side*((z-1)&mask)]
    data[i*4]=128+160*(e-w)
    data[i*4+1]=128+160*(s-n)
    data[i*4+2]=128+72*h
    data[i*4+3]=128+430*(4*h-e-w-s-n)
  }
  const texture=new T.DataTexture(new Uint8Array(data.buffer),side,side)
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.needsUpdate=true
  return texture
}

const vertexShader=`
  #include <fog_pars_vertex>
  uniform float tide, edge;
  varying vec3 surfacePoint;
  varying vec2 slope;
  varying float depth;
  void main(){
    vec2 p=position.xz;
    // Stretch only the last, fully submerged row beyond the mountain ring.
    p*=1.+step(vec2(edge-.01),abs(p));
    vec3 kx=vec3(.32,-.66,.24), kz=vec3(.46,.26,.91);
    vec3 phase=p.x*kx+p.y*kz-tide*vec3(1.58,1.96,2.39);
    vec3 amplitude=vec3(.052,.032,.018);
    float y=dot(sin(phase),amplitude);
    vec3 gradient=cos(phase)*amplitude;
    slope=vec2(dot(kx,gradient),dot(kz,gradient));
    surfacePoint=vec3(p.x,y,p.y);
    depth=y-position.y;
    vec4 mvPosition=viewMatrix*vec4(surfacePoint,1.);
    gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
  }`

const fragmentShader=`
  #include <fog_pars_fragment>
  uniform float tide;
  uniform sampler2D waves, orbit;
  uniform vec3 water, haze, skyTint, sun, sunDirection;
  uniform vec3 contactPoint;
  uniform vec4 steps[4];
  varying vec3 surfacePoint;
  varying vec2 slope;
  varying float depth;

  // Project the reflected direction into the same orbital panorama as the
  // sky dome. No second scene render, screen copy or reflection framebuffer.
  vec3 sky(vec3 ray){
    float angle=atan(ray.x,-ray.z);
    float u=angle<.25?.5+angle*.56:.64+(angle-.25)*1.035;
    float wrap=max(smoothstep(.69,.88,-angle),smoothstep(.565,.72,angle));
    u=mix(u,.28+.27*cos(3.*angle+.4),wrap);
    vec2 uv=clamp(vec2(u,.088+ray.y/.43),.003,.997);
    vec3 colour=texture2D(orbit,uv,1.).rgb;
    colour=mix(colour,vec3(.002,.013,.132),smoothstep(.35,.54,ray.y));
    return mix(haze*.76,colour*skyTint,smoothstep(.035,.36,ray.y));
  }

  void main(){
    vec2 p=surfacePoint.xz;
    vec2 pixel=fwidth(p);
    float footprint=max(pixel.x,pixel.y);
    float closeUp=1.-smoothstep(.025,.16,footprint);
    vec4 wind=texture2D(waves,p*.146-tide*vec2(.043,.062))-.5;
    vec4 swell=texture2D(waves,p.yx*.318+tide*vec2(-.085,.051)+wind.rg*.028)-.5;
    vec4 grain=texture2D(waves,p*.81+wind.gr*.044-tide*vec2(.057,.126))-.5;
    vec2 gradient=slope+.26*wind.rg+.19*swell.gr+.12*grain.rg*closeUp;
    float spray=0.;
    for(int i=0;i<4;i++){
      vec4 event=steps[i];
      float age=tide-event.z;
      if(age>0. && age<1.14){
        vec2 offset=p-event.xy;
        float radius=length(offset);
        float front=radius-.13-age*2.16+.085*wind.b+.064*swell.b;
        float weight=event.w*(1.-smoothstep(.04,1.14,age))*(1.-smoothstep(.04,.39,abs(front)));
        gradient+=offset/max(radius,.05)*weight*.14*sin(front*23.);
        float bubbles=smoothstep(-.19,.31,grain.b+.45*swell.a);
        spray+=weight*(.14+bubbles)*(1.-smoothstep(.008,.086+footprint,abs(front)));
      }
    }
    vec3 normal=normalize(vec3(-gradient.x,1.,-gradient.y));
    vec3 eye=normalize(cameraPosition-surfacePoint);
    vec3 reflection=reflect(-eye,normal);
    float facing=clamp(dot(normal,eye),0.,1.);
    float fresnel=.055+.89*pow(1.-facing,5.);
    float illumination=max(.12,dot(haze,vec3(.3,.5,.2)));
    float glint=max(0.,dot(reflection,sunDirection));
    float specular=.27*pow(glint,44.)+3.8*pow(glint,480.);

    float d=max(0.,depth);
    float shoal=1.-smoothstep(.03,1.28,d+.08*wind.b);
    vec3 body=water*mix(vec3(.26,.53,.76),vec3(1.65,1.37,1.12),shoal);
    body*=.98+.28*wind.b+.12*swell.b-.7*dot(gradient,sunDirection.xz);
    float caustic=smoothstep(.17,.51,wind.a+.58*swell.a);
    body+=vec3(.19,.39,.27)*caustic*illumination*closeUp*(.28+.72*shoal);
    vec3 colour=mix(body,sky(reflection),fresnel)+sun*specular*illumination;

    float edgeWidth=min(.075,fwidth(depth));
    float lace=d+.13*wind.b+.08*swell.b+.06*grain.b;
    float foam=(1.-smoothstep(.014,.098+edgeWidth,abs(lace)))*(.54+.9*grain.b);
    foam+=.24*(1.-smoothstep(.02,.07+edgeWidth,abs(lace-.18)))*smoothstep(-.12,.33,swell.b);
    foam=clamp((foam+spray*.43)*closeUp,0.,1.);
    colour=mix(colour,vec3(.87,.98,1.)*illumination*1.26,foam);
    // Ground the boots where the translucent layer meets the player.
    vec2 delta=(p-contactPoint.xz)*vec2(1.7,2.5)+wind.rg*.28;
    float shadow=max(0.,1.-dot(delta,delta));
    colour*=1.-.55*shadow*shadow*(1.-smoothstep(.04,.68,contactPoint.y));
    float opacity=1.-.91*exp(-2.2*d)*(1.-fresnel)*(1.-foam);
    gl_FragColor=vec4(colour,opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`

type Lighting={water:T.Color,haze:T.Color,dome:T.Color,key:T.DirectionalLight}

export function createWater(scene:T.Scene,bed:T.BufferAttribute|T.InterleavedBufferAttribute,
  size:number,edge:number,clock:{value:number},light:Lighting,orbit:T.Texture) {
  const field=waveField()
  const steps=Array.from({length:4},()=>new T.Vector4(0,0,-2,0))
  const contactPoint=new T.Vector3(0,1,0)
  const sunDirection=light.key.position.clone().sub(light.key.target.position).normalize()
  const material=new T.ShaderMaterial({
    name:'Reservoir', transparent:true, fog:true, vertexShader, fragmentShader,
    uniforms:{
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      tide:clock,edge:{value:edge},waves:{value:field},orbit:{value:orbit},
      water:{value:light.water},haze:{value:light.haze},skyTint:{value:light.dome},
      sun:{value:light.key.color},sunDirection:{value:sunDirection},steps:{value:steps},contactPoint:{value:contactPoint}
    }
  })
  material.addEventListener('dispose',()=>field.dispose())
  const water=new T.Mesh(surface(bed,size),material)
  water.renderOrder=-1
  water.frustumCulled=false
  scene.add(water)
  let cursor=0
  function wake(x:number,z:number,landing=false){
    if(clock.value<=0)return
    steps[cursor].set(x,z,clock.value,landing?1.65:1)
    cursor=(cursor+1)%steps.length
  }
  return {wake,contactPoint}
}
