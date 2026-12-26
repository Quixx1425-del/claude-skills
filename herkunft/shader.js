// Erde (NASA Blue Marble, gemeinfrei) und der Lichtstaub, aus dem der Name besteht
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D;
uniform vec2 R; uniform float T, s, foc; uniform vec3 ro, cr, cu, cf; uniform vec2 shift; uniform sampler3D N;
#define PI 3.14159265
float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return textureLod(N,(i+f+.5)/64.,0.).r; }
vec4 n4(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return textureLod(N,(i+f+.5)/64.,0.); }
float fbm(vec3 p,int o){ float a=.5,v=0.; for(int i=0;i<o;i++){ v+=a*n3(p); p=p*2.03+17.3; a*=.5; } return v; }
float ridge(vec3 p,int o){ float a=.5,v=0.; for(int i=0;i<o;i++){ v+=a*(1.-abs(2.*n3(p)-1.)); p=p*2.07+9.1; a*=.5; } return v; }
float h1(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
vec3 h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
mat2 rot(float a){ float c=cos(a), d=sin(a); return mat2(c,-d,d,c); }
vec3 stars(vec3 d){ vec3 c=vec3(0.); for(int k=0;k<2;k++){ float g=k==0?90.:190.; vec3 q=d*g, i=floor(q); vec3 h=h3(i+float(k)*71.); vec3 o=q-i-.25-.5*h; float m=step(.965,h1(i+3.)); float b=pow(h.x,6.)*3.+.35; c+=m*b*exp(-dot(o,o)*(k==0?46.:30.))*mix(vec3(1.,.72,.5),vec3(.6,.76,1.),h.y); } return c; }
`;
const FRAG = HEAD + `out vec4 o;
vec2 scr(){ return (gl_FragCoord.xy*2.-R)/min(R.x,R.y)-shift; }
vec3 dirOf(vec2 p){ return normalize(cr*p.x+cu*p.y+cf*foc); }
`;
const QUAD = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;
const EARTH = FRAG + `uniform sampler2D day, lay, night; uniform vec3 sunD; uniform float light;
vec2 ll(vec3 n){ return vec2(atan(n.x,n.z)/(2.*PI)+.5, .5-asin(clamp(n.y,-1.,1.))/PI); }
vec3 airglow(float mu){ return mix(vec3(1.,.28,.07),vec3(.22,.5,1.),smoothstep(-.08,.32,mu))*smoothstep(-.22,.18,mu); }
void main(){ vec2 p=scr(); vec3 d=dirOf(p), c=stars(d)*.6; float b=dot(-ro,d), q=dot(ro,ro)-b*b, l=sqrt(max(q,0.)), alt=length(ro)-1.;
  { float sd=max(dot(d,sunD),0.); c+=vec3(1.,.93,.82)*(pow(sd,4000.)*60.+pow(sd,180.)*.7)*step(1.,max(l,step(b,0.)*2.)); }
  if(b>0.){ vec3 cp=normalize(ro+d*b); float mu=dot(cp,sunD), h=max(l-1.,0.); float fw=max(dot(d,sunD),0.);
    c+=airglow(mu+.04)*(exp(-h*90.)*1.5+exp(-h*26.)*.28)*(1.+fw*fw*2.2)*smoothstep(.985,1.0,l); }
  if(q<1.&&b>0.){ vec3 n=ro+d*(b-sqrt(1.-q)); vec2 u=ll(n), du=dFdx(u), dv=dFdy(u); if(abs(du.x)>.5)du.x=0.; if(abs(dv.x)>.5)dv.x=0.;
    float mu=dot(n,sunD), nv=max(dot(n,-d),0.); vec3 L=textureGrad(lay,u,du,dv).rgb; float sea=smoothstep(.35,.65,L.b);
    vec3 E=normalize(cross(vec3(0.,1.,0.),n)), Nn=cross(n,E); float e=1./2048.;
    float hx=textureGrad(lay,u+vec2(e,0.),du,dv).g-textureGrad(lay,u-vec2(e,0.),du,dv).g, hy=textureGrad(lay,u-vec2(0.,e),du,dv).g-textureGrad(lay,u+vec2(0.,e),du,dv).g;
    vec3 m=normalize(n-(E*hx+Nn*hy)*2.2*(1.-sea)); float dif=max(dot(m,sunD),0.);
    vec3 al=pow(textureGrad(day,u,du,dv).rgb,vec3(2.)); al=mix(al*1.5,mix(vec3(.004,.018,.05),al,.42),sea);
    vec3 warm=mix(vec3(1.35,.48,.17),vec3(1.12,1.04,.96),smoothstep(-.02,.33,mu)); float lit=smoothstep(-.06,.10,mu);
    vec2 drift=vec2(T*.00012,0.); float cl=textureGrad(lay,u+drift,du,dv).r, cs=textureLod(lay,u+drift+vec2(dot(sunD,E),-dot(sunD,Nn))*.0022,1.).r;
    float det=fbm(n*150.,3)*.75+fbm(n*420.,2)*.35, near=smoothstep(.9,.12,alt); cl=clamp(cl*1.25-.05,0.,1.); cl=mix(cl,clamp(cl*(.45+1.25*det),0.,1.),near);
    vec3 col=al*dif*warm*1.55*(1.-.62*cs); 
    vec3 hv=normalize(sunD-d); float sp=pow(max(dot(n,hv),0.),mix(90.,260.,near))*1.7; col+=sea*sp*warm*lit*(1.-cl)*(.7+.6*n3(n*300.));
    vec3 ns=vec3(1.,.62,.27)*pow(textureGrad(night,u,du,dv).r,1.2)*9.; col+=ns*smoothstep(.06,-.10,mu)*(1.-.75*cl); col+=al*vec3(.03,.05,.10);
    vec3 cc=warm*(.03+max(mu+.05,0.)*1.25)*lit*(1.-.28*(textureLod(lay,u+drift+vec2(dot(sunD,E),-dot(sunD,Nn))*.0015,0.).r-cl)); col=mix(col,cc+vec3(.004,.006,.012),cl*.93);
    float rim=pow(1.-nv,2.6); col=mix(col,airglow(mu)*.95,rim*.85*lit+.05*lit); col+=airglow(mu)*pow(1.-nv,6.)*.9;
    c=col; }
  c*=light; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.15)); c+=(h1(vec3(gl_FragCoord.xy,fract(T)*61.))-.5)/110.; o=vec4(c,1.); }`;
const DUSTV = HEAD + `layout(location=0) in vec4 aN; layout(location=1) in vec4 aG; uniform float make, fall, px, on, dim; out vec3 vC;
void main(){ float r=aN.w, r2=fract(r*57.31), r3=fract(r*913.7); vec2 a=R/min(R.x,R.y);
  vec2 n=aN.xy+.006*vec2(sin(T*1.1+r*40.),cos(T*.9+r2*40.)); float ang=r2*6.283+T*.05; vec2 far=vec2(cos(ang),sin(ang))*(1.1+1.6*r3)*max(a.x,a.y)*.75;
  float m=smoothstep(r*.55,r*.55+.45,make); n=mix(far,n,m)+(1.-m)*m*vec2(sin(r*50.+T),cos(r3*50.+T))*.5;
  vec3 g=aG.xyz*1.004, w=g-ro, v=vec3(dot(w,cr),dot(w,cu),dot(w,cf)); vec2 e=v.xy/v.z*foc+shift; float b=dot(-ro,normalize(w)), q=dot(ro,ro)-b*b; float vis=(q<.999&&length(w)>b)||v.z<0.?0.:1.;
  float f=smoothstep(r3*.5,r3*.5+.5,fall); vec2 p=mix(n,e,f)+f*(1.-f)*vec2(sin(r*30.)*.55,.7+.5*r2); if(v.z<0.) p=n;
  float al=mix(1.,vis*aG.w,smoothstep(.55,1.,f))*on*m; gl_Position=vec4(p/a,0.,1.); float s=(mix(.0062,.0052,f)+.009*pow(r2,14.))*px; gl_PointSize=max(s*2.2,2.); 
  vec3 c=mix(vec3(1.,.90,.76),vec3(1.,.36,.25),pow(r3,1.5)); c=mix(c,vec3(1.,.42,.26),f); vC=c*al*(.55+.45*sin(T*(1.+r2*2.)+r*60.))*mix(.62,.42*dim,f); }`;
const DUSTF = `#version 300 es
precision highp float; in vec3 vC; out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q); if(d>1.) discard; o=vec4(vC*exp(-d*3.2)*(1.-d),1.); }`;
