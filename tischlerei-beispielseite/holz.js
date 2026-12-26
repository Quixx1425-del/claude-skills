import * as THREE from 'three';
import {RoomEnvironment} from './lib/RoomEnvironment.js';

// Maße in cm. Schublade 44 x 36 x 12, Holzstärke 2, offene Schwalbenschwanzzinkung 1:6.
const W=44,D=36,H=12,T=2,N=3,TAIL=2.9,SL=T/6,GAP=.025;
const canvas=document.getElementById('c'),still=document.getElementById('still'),story=document.querySelector('.story');
const steps=[...document.querySelectorAll('.step')];
const calm=matchMedia('(prefers-reduced-motion:reduce)');
const fallback=()=>{canvas.hidden=true;still.hidden=false};

function wood(axis,light,dark,seed){
  const m=new THREE.MeshStandardMaterial({roughness:.62,envMapIntensity:.55});
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{uL:{value:new THREE.Color(light)},uD:{value:new THREE.Color(dark)},uS:{value:seed}});
    const map={x:'vP.xyz',y:'vP.yzx',z:'vP.zxy'}[axis],n={x:'vN.x',y:'vN.y',z:'vN.z'}[axis];
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vP,vN;').replace('#include <begin_vertex>','#include <begin_vertex>\nvP=position;vN=normal;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vP,vN;uniform vec3 uL,uD;uniform float uS;
float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
    .replace('#include <color_fragment>',`#include <color_fragment>
vec3 q=${map}+vec3(uS*13.,0.,0.);
vec2 c=q.yz+vec2(3.+uS*1.7,7.+uS*2.3);
c+=vec2(ns(vec3(q.x*.045,c*.12)),ns(vec3(q.x*.045+9.,c*.12)))*3.2;
float r=length(c)*2.3+ns(vec3(q.x*.1,c*.5))*.7;
float f=fract(r),ring=smoothstep(.15,.85,f)*(1.-smoothstep(.88,1.,f));
float fib=ns(vec3(q.x*.55,q.yz*11.)),pore=smoothstep(.62,.85,ns(vec3(q.x*.9+4.,q.yz*17.)));
float e=smoothstep(.6,.95,abs(${n}));
vec3 w=mix(uL,uD,ring*.46+fib*.26);w*=1.-pore*.3*(1.-e);w*=.93+.14*ns(vec3(q.x*.06,q.yz*.25));
w=mix(w,mix(uL,uD,.35+ring*.6)*.74,e);
diffuseColor.rgb=w;`)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor+=ring*.12-fib*.1;');
  };
  m.customProgramCacheKey=()=>axis;
  return m;
}
const OAK=['#cdb08a','#8f6d49'],NUT=['#6f4a32','#2e1b12'];

const yc=i=>-H/2+H/N*(i+.5);
const poly=p=>{const s=new THREE.Shape();p.forEach(([a,b],i)=>i?s.lineTo(a,b):s.moveTo(a,b));s.closePath();return s};
const ext=(shape,d)=>{const b=.05,g=new THREE.ExtrudeGeometry(shape,{depth:d-2*b,bevelSize:b,bevelThickness:b,bevelOffset:-b,bevelSegments:2});g.translate(0,0,b-d/2);return g};
// Seite: Schwalben auf der Brettfläche, am Ende am breitesten
function sideGeo(){
  const p=[],a=D/2-T,b=D/2,o=TAIL/2-GAP,i=TAIL/2-SL-GAP;
  p.push([a,-H/2]);for(let k=0;k<N;k++){const y=yc(k);p.push([a,y-i],[b,y-o],[b,y+o],[a,y+i])}
  p.push([a,H/2],[-a,H/2]);for(let k=N-1;k>=0;k--){const y=yc(k);p.push([-a,y+i],[-b,y+o],[-b,y-o],[-a,y-i])}
  p.push([-a,-H/2]);return ext(poly(p),T).rotateY(Math.PI/2);
}
// Vorder- und Hinterstück: Zinken im Hirnholz trapezförmig, außen schmal
function frontParts(){
  const out=[box(W-2*T,H,T)];
  for(let k=0;k<=N;k++){
    const lo=k?yc(k-1):-1e9,hi=k<N?yc(k):1e9,e=v=>Math.min(H/2,Math.max(-H/2,v));
    const s=poly([[-T/2,e(lo+TAIL/2)],[T/2,e(lo+TAIL/2-SL)],[T/2,e(hi-TAIL/2+SL)],[-T/2,e(hi-TAIL/2)]]);
    // lokales x zeigt nach innen (-z)
    for(const d of[-1,1])out.push(ext(s,T).rotateY(Math.PI/2).translate(d*(W/2-T/2),0,0));
  }
  return out;
}
function box(x,y,z){return ext(poly([[-x/2,-y/2],[x/2,-y/2],[x/2,y/2],[-x/2,y/2]]),z)}

try{
  const R=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'});
  R.toneMapping=THREE.NeutralToneMapping;R.toneMappingExposure=1.08;R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFShadowMap;
  const S=new THREE.Scene(),cam=new THREE.PerspectiveCamera(26,1,5,900);
  const pm=new THREE.PMREMGenerator(R);S.environment=pm.fromScene(new RoomEnvironment(),.04).texture;pm.dispose();
  const key=new THREE.DirectionalLight('#fff4e4',2.5);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0006;key.shadow.normalBias=.06;key.shadow.radius=7;
  Object.assign(key.shadow.camera,{left:-95,right:95,top:95,bottom:-95,near:10,far:340});S.add(key,key.target);
  const mesh=(g,m,p)=>{const o=new THREE.Group();for(const x of[].concat(g)){const k=new THREE.Mesh(x,m);k.castShadow=k.receiveShadow=true;o.add(k)}p.add(o);return o};

  const dr=new THREE.Group(),tb=new THREE.Group();S.add(dr,tb);
  const front=mesh(frontParts(),wood('x',...NUT,1),dr),back=mesh(frontParts(),wood('x',...OAK,2),dr);
  const right=mesh(sideGeo(),wood('z',...OAK,3),dr),left=mesh(sideGeo(),wood('z',...OAK,5),dr),base=mesh(box(W-2*T+.8,.8,D-2*T+.8),wood('x',...OAK,4),dr);
  front.position.z=D/2-T/2;back.position.z=-D/2+T/2;back.rotation.y=Math.PI;
  const knob=new THREE.Mesh(new THREE.CylinderGeometry(1.15,.8,2.2,40),new THREE.MeshStandardMaterial({color:'#1d1f1e',roughness:.45,metalness:.3}));knob.rotation.x=Math.PI/2;knob.castShadow=true;knob.position.set(0,0,D/2+1);dr.add(knob);

  // Tischgestell
  const legM=wood('y',...OAK,6),LX=24.1,LZ=20.4,legs=[];
  for(const x of[-1,1])for(const z of[-1,1]){const g=box(3.2,46,3.2),p=g.attributes.position;for(let i=0;i<p.count;i++){const k=1-.34*Math.max(0,(18-p.getY(i))/41);p.setX(i,(p.getX(i)+x*1.6)*k-x*1.6);p.setZ(i,(p.getZ(i)+z*1.6)*k-z*1.6)}g.computeVertexNormals();const l=mesh(g,legM,tb);l.position.set(x*LX,23,z*LZ);legs.push(l)}
  const rails=[mesh(box(2*LX-3.2,H+1,1.8),wood('x',...OAK,7),tb),mesh(box(2*LX-3.2,1.6,3),wood('x',...OAK,8),tb),mesh(box(1.8,H+1,2*LZ-3.2),wood('z',...OAK,9),tb),mesh(box(1.8,H+1,2*LZ-3.2),wood('z',...OAK,10),tb)];
  [[0,39.4,-LZ],[0,32.2,LZ],[-LX,39.4,0],[LX,39.4,0]].forEach((p,i)=>rails[i].position.set(...p));
  const top=mesh(box(56,2.2,47),wood('x',...OAK,11),tb);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(700,700),new THREE.ShadowMaterial({opacity:.15,depthWrite:false}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;S.add(floor);

  const ss=(a,b,v)=>{v=Math.min(1,Math.max(0,(v-a)/(b-a)));return v*v*(3-2*v)},mix=(a,b,t)=>a+(b-a)*t;
  // Kamera je Abschnitt: Ziel relativ zur Schublade, Drehung, Höhe, Abstand
  const CAM=[{t:[23,0,9],a:1.12,e:.4,d:88},{t:[14,0,10],a:1.04,e:.34,d:86},{t:[0,-1,0],a:.6,e:.52,d:138},{t:[0,-14,-6],a:.5,e:.2,d:190}];
  const v=new THREE.Vector3();
  function pose(s){
    right.position.x=W/2-T/2+13*(1-ss(.12,.9,s));
    const bk=1-ss(1.08,1.5,s),lf=1-ss(1.4,1.9,s);
    back.position.x=-130*bk;base.position.set(-130*bk,-H/2+1.6,0);left.position.x=-W/2+T/2-130*lf;back.visible=base.visible=left.visible=s>1.04;
    knob.scale.setScalar(Math.max(.001,ss(1.85,2,s)));
    const up=1-ss(2.08,2.6,s);legs.forEach(l=>l.position.y=23-150*up);rails.forEach((r,i)=>r.position.y=(i==1?32.2:39.4)-150*up);
    top.position.set(0,47.1+150*(1-ss(2.25,2.72,s)),0);tb.visible=s>2.06;
    const z=mix(46,12.5,ss(2.55,2.98,s));dr.position.set(0,39.4,LZ+1.6-D/2+z-.2);
    floor.position.y=mix(33.3,0,ss(2,2.3,s));
    const i=Math.min(2,Math.floor(s)),k=ss(.08,.92,s-i),A=CAM[i],B=CAM[i+1],g=j=>mix(A[j],B[j],k);
    const a=g('a'),e=g('e'),d=(g('d')+(i==2?34*Math.sin(Math.PI*k):0))*Math.max(1,1.06/cam.aspect);
    v.set(mix(A.t[0],B.t[0],k),39.4+mix(A.t[1],B.t[1],k),mix(dr.position.z,2,ss(2,2.9,s))+mix(A.t[2],B.t[2],k));
    cam.position.set(v.x+Math.sin(a)*Math.cos(e)*d,v.y+Math.sin(e)*d,v.z+Math.cos(a)*Math.cos(e)*d);cam.lookAt(v);
    key.target.position.copy(v);key.position.set(v.x-45,v.y+95,v.z+62);key.target.updateMatrixWorld();
  }
  let tops=[],lastW=0,cur=-1,vis=true,raf=0;
  const measure=()=>{tops=steps.map(e=>e.offsetTop-steps[0].offsetTop)};
  const size=()=>{const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;R.setPixelRatio(Math.min(devicePixelRatio,innerWidth<760?1.75:2));R.setSize(w,h,false);const v=innerWidth>760?w*7/12:w;cam.aspect=v/h;cam.setViewOffset(v,h,v-w,0,w,h);measure()};
  const goal=()=>{const y=scrollY-story.offsetTop;let i=0;while(i<2&&y>=tops[i+1])i++;const s=i+Math.min(1,Math.max(0,(y-tops[i])/(tops[i+1]-tops[i])));return calm.matches?Math.round(s):s};
  const tick=t=>{raf=0;if(!vis)return;const g=goal();cur=cur<0||calm.matches?g:cur+(g-cur)*.16;if(Math.abs(g-cur)<.0006)cur=g;pose(cur);R.render(S,cam);if(cur!==g)ask()};
  const ask=()=>{raf||=requestAnimationFrame(tick)};
  // Nur bei neuer Breite anpassen: die Adressleiste am Handy ändert ständig die Höhe
  addEventListener('resize',()=>{if(innerWidth!==lastW||innerWidth>760){lastW=innerWidth;size();ask()}});
  addEventListener('scroll',ask,{passive:true});calm.addEventListener('change',ask);
  const io=new IntersectionObserver(e=>{vis=e[0].isIntersecting;vis&&ask()});io.observe(story);
  canvas.addEventListener('webglcontextlost',fallback);
  lastW=innerWidth;size();ask();
}catch(e){console.warn('Kein WebGL, zeige Standbild',e);fallback()}
