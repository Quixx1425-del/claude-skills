import { FrontSide, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, type WebGLProgramParametersWithUniforms } from 'three'
import { U } from './env'

const VERT_HEAD = /* glsl */ `
attribute vec4 aMat;
attribute vec4 aAnim;
uniform float uTime;
uniform float uDying;
float backOut(float t){ t-=1.0; return 1.0+2.4*t*t*t+1.4*t*t; }
vec3 animate(vec3 p){
  float kind=floor(aMat.x/32.0+0.001);
  float id=aMat.x-kind*32.0;
  // Wind in Laub und Tuch
  if(id>7.5&&id<8.5){
    float w=sin(uTime*1.3+p.x*1.7+p.z*1.3)*0.014+sin(uTime*2.7+p.x*4.0+p.y*3.0)*0.006;
    p.x+=w; p.z+=w*0.7;
  } else if(id>13.5&&id<14.5){
    p.xz+=aMat.z*0.16*vec2(sin(uTime*2.6+p.x*1.5+p.y*2.0),cos(uTime*2.1+p.z*1.7));
  }
  if(kind>2.5){ kind=0.0; vec2 q=aAnim.xz; p.y+=(sin(q.x*0.42+q.y*0.23+uTime*0.7)*0.03+sin(q.x*-0.31+q.y*0.55+uTime*0.9)*0.026)*1.1; vec2 r=p.xz-q; p.y+=dot(r,vec2(sin(uTime*0.6+q.x),cos(uTime*0.5+q.y)))*0.006; }
  float age=uTime-aAnim.w;
  if(uDying>0.5){
    float d=clamp(age/0.26,0.0,1.0);
    return aAnim.xyz+(p-aAnim.xyz)*(1.0-d*d*(2.4*d-1.4));
  }
  if(age>0.62) return p;
  if(age<=0.0) return aAnim.xyz;
  float k=backOut(clamp(age/0.6,0.0,1.0));
  vec3 s=vec3(k);
  if(kind>1.5) s=vec3(1.0+0.1*(1.0-k),0.25+0.75*k,1.0+0.1*(1.0-k));
  else if(kind>0.5) s=vec3(0.88+0.12*k,k,0.88+0.12*k);
  return aAnim.xyz+(p-aAnim.xyz)*s;
}`

const FRAG_HEAD = /* glsl */ `
varying vec4 vCol;
varying vec4 vM;
varying vec3 vWp;
uniform float uTime;
uniform float uNight;
uniform vec3 uTop;
uniform vec3 uHorizon;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 h22(vec2 p){ float n=h21(p); return vec2(n,h21(p+n+3.1)); }
float vnoise(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);
}
// Liefert Helligkeit (tint), Höhe (bump) und Rauigkeit eines prozeduralen Materials
void surface(float id, vec2 uv, float fade, inout vec3 col, out float hgt, out float rough, out vec3 emi){
  hgt=0.0; rough=0.86; emi=vec3(0.0);
  float n=vnoise(uv*1.3+vWp.y*0.4)*0.5+vnoise(uv*4.1)*0.3+vnoise(uv*11.0)*0.2;
  if(id<0.5){ col*=0.96+0.08*n; rough=0.7; }
  else if(id<1.5){                                   // Putz mit Pinselspuren
    col*=0.93+0.14*n; hgt=vnoise(uv*vec2(9.0,14.0))*0.006;
    col=mix(col,col*vec3(1.05,1.01,0.94),smoothstep(0.45,0.75,vnoise(uv*0.8)));
  } else if(id<2.5){                                 // Klinker
    vec2 q=uv/vec2(0.24,0.095); q.x+=0.5*mod(floor(q.y),2.0);
    vec2 c=floor(q),f=fract(q);
    float e=min(min(f.x,1.0-f.x)*0.24,min(f.y,1.0-f.y)*0.095);
    float m=smoothstep(0.004,0.013,e);
    float t=h21(c);
    vec3 b=col*(0.84+0.3*t); b=mix(b,b*vec3(1.12,0.95,0.86),step(0.8,t));
    col=mix(col,mix(mix(col,vec3(0.86,0.79,0.7),0.55),b,m),fade); hgt=m*0.008;
  } else if(id<3.5){                                 // Stülpschalung
    float q=uv.y/0.15; float f=fract(q);
    col*=mix(1.0,(0.94+0.1*h21(vec2(floor(q),floor(uv.x*0.45+h21(vec2(floor(q),2.0))*9.0))))*(1.0-0.3*smoothstep(0.8,1.0,f)),fade);
    hgt=(1.0-f)*smoothstep(0.0,0.12,f)*0.016; rough=0.72;
  } else if(id<4.5){                                 // Dachpfannen
    vec2 q=uv/vec2(0.2,0.19); q.x+=0.5*mod(floor(q.y),2.0);
    vec2 f=fract(q); float lip=0.26*sqrt(max(0.0,1.0-pow(abs(f.x*2.0-1.0),2.0)));
    float row=floor(q.y)-step(f.y,0.26-lip); vec2 c=vec2(floor(uv.x/0.2+0.5*mod(row,2.0)),row);
    float t=h21(c); float v=fract(f.y-(0.26-lip));
    float edge=1.0-smoothstep(0.0,0.16,v);
    col*=mix(1.0,(0.84+0.32*t)*(1.0-0.36*edge),fade);
    hgt=((1.0-v)*smoothstep(0.0,0.1,v)*0.018+0.01*(1.0-pow(abs(f.x*2.0-1.0),2.0)));
    rough=0.74;
  } else if(id<5.5){                                 // Kopfsteinpflaster
    vec2 q=uv*3.4; vec2 g=floor(q),f=fract(q); float d1=9.0,d2=9.0; vec2 cid=g;
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec2 o=vec2(float(i),float(j)); vec2 r=o+0.5+(h22(g+o)-0.5)*0.62-f; float d=dot(r,r);
      if(d<d1){d2=d1;d1=d;cid=g+o;} else if(d<d2)d2=d;
    }
    float e=sqrt(d2)-sqrt(d1); float m=smoothstep(0.03,0.2,e);
    col*=mix(1.0,(0.86+0.24*h21(cid))*mix(0.7,1.0,m),fade); hgt=m*0.014;
  } else if(id<6.5){                                 // Quader
    vec2 q=uv/vec2(0.52,0.23); q.x+=0.37*floor(q.y); vec2 f=fract(q);
    float e=min(min(f.x,1.0-f.x)*0.52,min(f.y,1.0-f.y)*0.23);
    float m=smoothstep(0.004,0.02,e);
    col*=mix(1.0,(0.88+0.2*h21(floor(q)))*mix(0.74,1.0,m),fade)*(0.94+0.12*n); hgt=m*0.012;
    float wet=1.0-smoothstep(0.02,0.24,vWp.y); col=mix(col,col*vec3(0.52,0.66,0.58),wet); rough=mix(0.86,0.35,wet);
  } else if(id<7.5){                                 // Glas
    rough=0.12;
    float lit=step(vM.y,0.62)*uNight;
    vec3 V=normalize(cameraPosition-vWp); 
    float fr=0.25+0.5*pow(1.0-abs(V.y),2.0);
    col=mix(col*0.55,mix(uHorizon,uTop,0.45),fr*(0.75-0.5*uNight));
    col*=0.9+0.2*smoothstep(0.2,0.8,vnoise(uv*3.0+vM.y*20.0));
    if(vM.y>0.95) lit=0.0;
    vec3 warm=mix(vec3(1.0,0.44,0.1),vec3(1.0,0.62,0.24),fract(vM.y*7.0));
    emi=warm*lit*(1.0+0.35*sin(uv.y*3.0+vM.y*9.0));
  } else if(id<8.5){ col*=0.82+0.36*vnoise(vWp.xz*7.0+vWp.y*5.0); rough=0.95; }
  else if(id<9.5){                                   // Bohlen
    float q=uv.x/0.19; float f=fract(q); float e=min(f,1.0-f);
    col*=mix(1.0,(0.86+0.26*h21(vec2(floor(q),3.0)))*mix(0.55,1.0,smoothstep(0.03,0.09,e))*(0.92+0.16*vnoise(vec2(q*7.0,uv.y*1.6))),fade); hgt=smoothstep(0.0,0.12,e)*0.012;
  } else if(id<10.5){ emi=col*(0.12+2.6*uNight); }
  else if(id<11.5){ col*=0.82+0.36*vnoise(uv*5.0)*0.6+0.14*vnoise(uv*17.0); hgt=vnoise(uv*15.0)*0.02; rough=1.0; }
  else if(id<12.5){                                  // Reet
    float s=vnoise(vec2(uv.x*46.0+vnoise(uv*3.0)*2.0,uv.y*5.0))*0.6+vnoise(vec2(uv.x*110.0,uv.y*9.0))*0.4;
    float l=fract(uv.y*1.55+vnoise(uv*vec2(2.5,1.0))*0.22); float lay=smoothstep(0.0,0.07,l);
    col*=mix(1.0,(0.74+0.42*s)*mix(0.8,1.0,lay)*(0.93+0.14*vnoise(uv*1.7)),fade*0.6+0.4); hgt=(s*0.01+lay*0.012)*fade; rough=1.0;
  } else if(id<13.5){                                // Schiefer
    vec2 q=uv/vec2(0.17,0.15); q.x+=0.5*mod(floor(q.y),2.0); vec2 f=fract(q);
    float m=smoothstep(0.0,0.07,min(f.x,1.0-f.x))*smoothstep(0.0,0.12,f.y);
    col*=mix(1.0,(0.82+0.36*h21(floor(q)))*mix(0.68,1.0,m),fade); hgt=(1.0-f.y)*0.014*m; rough=0.55;
  } else if(id<14.5){ col*=0.94+0.1*vnoise(vWp.xy*9.0); rough=0.95; }
  else if(id<15.5) rough=0.42;
  else if(id<16.5){                                  // Sand
    float r=sin(uv.x*9.0+vnoise(uv*1.6)*7.0+uv.y*3.0)*0.5+0.5;
    col*=0.93+0.1*n+0.05*r*fade; hgt=r*0.006; rough=1.0;
    float wet=1.0-smoothstep(0.03,0.2,vWp.y+0.04*sin(uTime*0.8+vWp.x*0.4)); col=mix(col,col*vec3(0.72,0.66,0.56),wet); rough=mix(1.0,0.3,wet);
  } else if(id<17.5){                                // Poolwasser
    vec2 q=uv*1.5; float a=vnoise(q+vec2(uTime*0.25,uTime*0.17)),b=vnoise(q-vec2(uTime*0.2,uTime*0.23)+9.0);
    float web=1.0-smoothstep(0.0,0.07,abs(a-b)); vec2 t=abs(fract(uv*4.0+(a-b)*0.12)-0.5);
    col*=mix(1.0,0.88+0.12*step(max(t.x,t.y),0.46),fade); col=mix(col,vec3(1.0),web*0.4);
    vec3 V=normalize(cameraPosition-vWp); col=mix(col,uHorizon,0.45*pow(1.0-abs(V.y),3.0)); rough=0.08;
    emi=col*uNight*0.75;
  } else if(id<18.5){                                // Fels
    float s=vnoise(vec2(uv.x*0.7,uv.y*5.0)); col*=0.78+0.26*s+0.16*vnoise(uv*6.0); hgt=vnoise(uv*7.0)*0.02;
    float wet=1.0-smoothstep(0.02,0.24,vWp.y); col*=mix(1.0,0.6,wet);
  } else {                                           // Naturstein, große Platten
    vec2 f=fract(uv/vec2(0.66,0.66)); float e=min(min(f.x,1.0-f.x),min(f.y,1.0-f.y));
    col*=mix(1.0,mix(0.8,1.0,smoothstep(0.0,0.03,e))*(0.95+0.08*h21(floor(uv/0.66))),fade)*(0.95+0.08*n); rough=0.4;
  }
}`

function patchVertex(s: WebGLProgramParametersWithUniforms) {
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT_HEAD}`).replace('#include <begin_vertex>', 'vec3 transformed=animate(position);')
}

function make(dying: boolean) {
  const uDying = { value: dying ? 1 : 0 }
  const material = new MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: FrontSide })
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uDying })
    patchVertex(s)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCol;\nvarying vec4 vCol;\nvarying vec4 vM;\nvarying vec3 vWp;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvCol=aCol; vM=vec4(aMat.x-floor(aMat.x/32.0+0.001)*32.0,aMat.yzw); vWp=transformed;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        vec3 cBase=pow(vCol.rgb,vec3(2.05)); float hgt,sRough; vec3 sEmi;
        float fw=max(length(dFdx(vM.zw)),length(dFdy(vM.zw)));
        float sFade=1.0-smoothstep(0.02,0.085,fw);
        surface(floor(vM.x+0.5),vM.zw,sFade,cBase,hgt,sRough,sEmi);
        float bakedAo=vCol.a;
        diffuseColor.rgb=cBase*mix(1.0,bakedAo,0.6);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=sRough;')
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        {
          vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
          float px=0.55*max(length(sx),length(sy)); vec2 dh=clamp(vec2(dFdx(hgt),dFdy(hgt)),-px,px)*(1.0-smoothstep(0.004,0.02,fw));
          vec3 r1=cross(sy,normal), r2=cross(normal,sx);
          float det=dot(sx,r1)*faceDirection;
          vec3 g=sign(det)*(dh.x*r1+dh.y*r2);
          vec3 pn=abs(det)*normal-g;
          if(dot(pn,pn)>1e-12) normal=normalize(mix(normal,normalize(pn),0.85));
        }`,
      )
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=sEmi+cBase*vec3(1.0,0.5,0.2)*uNight*0.34*exp(-max(0.0,vWp.y-0.5)*0.55);')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n if(!(dot(gl_FragColor.rgb,vec3(1.0))<200.0)) gl_FragColor.rgb=diffuseColor.rgb;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=mix(1.0,bakedAo,0.55);')
  }
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
  depth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.uTime, uDying })
    patchVertex(s)
  }
  return { material, depth }
}

export const live = make(false)
export const dying = make(true)
