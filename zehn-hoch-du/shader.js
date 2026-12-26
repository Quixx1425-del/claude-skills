// Alle Welten als GLSL. Jede Welt schreibt lineares HDR-Licht; Belichtung und Leuchten kommen am Schluss.
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D;
uniform vec2 R; uniform float T, s, foc; uniform vec3 ro, cr, cu, cf; uniform vec3 finger; uniform sampler3D N;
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
vec2 scr(){ return (gl_FragCoord.xy*2.-R)/min(R.x,R.y); }
vec3 dirOf(vec2 p){ return normalize(cr*p.x+cu*p.y+cf*foc); }
`;
const QUAD = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;

const GLSL = {
/* ---- Punktwolken ---- */
webV: HEAD + `layout(location=0) in vec4 aQ; layout(location=1) in vec4 aD; uniform float grow, px; out vec3 vC; out float soft;
void main(){ vec3 jit=gl_InstanceID==0?vec3(0.):(h3(aQ.xyz*911.+float(gl_InstanceID))-.5)*.022; vec3 q=fract(aQ.xyz+jit+aD.xyz*grow-ro+.5)-.5; vec3 p=vec3(dot(q,cr),dot(q,cu),dot(q,cf));
  float l=length(q)*2., dens=clamp(aD.w*.62*grow+.12,0.,1.); bool big=aQ.w>.985;
  float fade=smoothstep(1.,.45,l)*smoothstep(.012,.13,p.z);
  if(p.z<.004||fade<=0.){ gl_Position=vec4(2.); gl_PointSize=1.; return; }
  vec2 a=R/min(R.x,R.y); gl_Position=vec4(p.xy*foc/a,0.,p.z);
  float r=(big?.020*(.4+dens*1.4):.0006+.0013*dens*dens+.0016*dens*pow(fract(aQ.w*97.),9.))*foc/p.z*px, m=max(r,1.1); gl_PointSize=min(m*2.4,300.);
  vec3 c=mix(vec3(.10,.13,.5),vec3(.62,.25,.85),smoothstep(.1,.42,dens)); c=mix(c,vec3(1.,.62,.36),smoothstep(.4,.75,dens)); c=mix(c,vec3(1.,.93,.82),smoothstep(.75,1.,dens));
  float e=min(r/m,1.); vC=c*fade*(big?.05*dens*dens:e*e*(.30+2.3*dens*dens*dens)*(1.+5.*(1.-grow))); soft=big?1.:0.; }`,
dotF: `#version 300 es
precision highp float; in vec3 vC; in float soft; out vec4 o;
void main(){ vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q); if(d>1.) discard; o=vec4(vC*mix(exp(-d*4.)*(1.-d),(1.-d)*(1.-d)*.8,soft),1.); }`,
starV: HEAD + `layout(location=0) in vec4 aQ; layout(location=1) in vec4 aD; uniform float px; out vec3 vC; out float soft;
void main(){ vec3 q=aQ.xyz; q-=ro; vec3 p=vec3(dot(q,cr),dot(q,cu),dot(q,cf));
  if(p.z<.0005){ gl_Position=vec4(2.); gl_PointSize=1.; return; }
  vec2 a=R/min(R.x,R.y); gl_Position=vec4(p.xy*foc/a,0.,p.z);
  float r=aD.w*foc/p.z*px, m=max(r,1.05); float e=min(r/m,1.); m=min(m,aQ.w>.5?90.:5.); gl_PointSize=m*2.6;
  vC=aD.rgb*(aQ.w>.5?1.4:mix(e*e,1.,.12)*smoothstep(.0005,.004,p.z)); soft=0.; }`,

/* ---- Milchstraße: Gas und Staub als Volumen ---- */
galaxy: FRAG + `
float arm(vec2 p, float off){ float r=length(p), a=atan(p.y,p.x); return cos(2.*(a-4.1*log(r+.06))+off); }
void main(){ vec2 p=scr(); vec3 d=dirOf(p), c=stars(d)*.35;
  float H=.075; float t0=(sign(-d.y)*-H-ro.y)/d.y, ta=(H-ro.y)/d.y, tb=(-H-ro.y)/d.y; float t1=max(0.,min(ta,tb)), t2=min(max(ta,tb),6.);
  vec3 L=vec3(0.); float tr=1.;
  if(t2>t1){ float st=(t2-t1)/26., t=t1+st*h1(vec3(gl_FragCoord.xy,fract(T)*60.));
    for(int i=0;i<26;i++){ vec3 q=ro+d*t; float r=length(q.xz); 
      if(r<1.35){ float th=.016+.02*exp(-r*3.); float v=exp(-q.y*q.y/(th*th)); 
        vec4 n=n4(q*vec3(9.,14.,9.)), n2=n4(q*vec3(31.,40.,31.)+n.xyz*1.5); float f=n.x*.6+n2.x*.4;
        float edge=smoothstep(1.3,.45,r), A=arm(q.xz,(n.y-.5)*1.3), B=arm(q.xz,2.6+(n.z-.5)*1.4);
        float gas=pow(.5+.5*A,2.6)*1.25+pow(.5+.5*B,4.)*.45+.10;
        float e=v*edge*gas*smoothstep(.22,.8,f)*smoothstep(.02,.22,r);
        float dust=v*edge*pow(.5+.5*arm(q.xz,.95+(n.y-.5)*1.5),5.)*smoothstep(.4,.7,n2.y*.5+n.z*.5)*smoothstep(.1,.3,r);
        vec3 col=mix(vec3(1.,.72,.45),vec3(.33,.5,1.),smoothstep(.12,.55,r+(n.w-.5)*.2));
        float hii=smoothstep(.70,.86,n2.z)*smoothstep(.35,.75,gas); col=mix(col,vec3(1.,.16,.34)*2.6,hii*.8);
        float bulge=exp(-r*r*110.-q.y*q.y*260.)*5.+exp(-r*12.-abs(q.y)*26.)*1.0;
        L+=tr*st*(col*e*7.5+vec3(1.,.74,.45)*bulge*3.2); tr*=exp(-st*(dust*62.+e*3.)); }
      t+=st; if(t>t2||tr<.02) break; } }
  float b=length(cross(ro,d)); L+=vec3(1.,.7,.42)*.02/(b*b*9.+.02)*step(0.,-dot(ro,d))*.25*tr*smoothstep(.1,.6,length(ro));
  o=vec4(c*tr+L,1.); }`,

/* ---- Sonne ---- */
sun: FRAG + `uniform vec3 blue;
void main(){ vec2 p=scr(); vec3 d=dirOf(p), c=stars(d)*.55; float b=dot(-ro,d), q=dot(ro,ro)-b*b, l=sqrt(max(q,0.)), D=length(ro);
  // Krone und Protuberanzen
  vec3 cp=normalize(ro+d*max(b,0.)); float front=smoothstep(-.4,.8,b);
  float rays=.35+1.1*pow(fbm(cp*3.2+vec3(0.,0.,T*.03),3),1.5)+.8*pow(ridge(cp*7.+T*.02,2),5.);
  float x=max(l-1.,0.); c+=front*vec3(1.,.36,.09)*(rays*.26*exp(-x*3.)+1.0*exp(-x*26.)+.022/(x*x*3.+.09));
  float fl=fbm(cp*5.+vec3(0.,T*.05,x*3.),4), arch=smoothstep(.0,.05,x)*smoothstep(.36*fl+.02,.0,x-.10*fl)*smoothstep(.5,.68,fbm(cp*4.2+3.,2)+.1); 
  c+=front*step(1.,l)*arch*pow(ridge(cp*15.+vec3(x*16.,T*.12,0.),3),3.)*vec3(6.,1.15,.25);
  if(q<1.&&b>0.){ vec3 n=ro+d*(b-sqrt(1.-q)); float mu=max(dot(n,-d),0.); vec3 w=n; w.xz*=rot(T*.015);
    vec3 fl3=n4(w*3.+T*.03).xyz-.5; float big=fbm(w*2.6+fl3*1.6,4); float g=ridge(w*9.+fl3*3.+T*.05,4); float fine=n3(w*64.+fl3*9.+T*.35)*.6+n3(w*130.-T*.4)*.4;
    float spot=smoothstep(.36,.25,big); float fila=pow(ridge(w*4.+fl3*2.,3),7.)*3.2; float h=.10+big*.80+g*.85+fine*.34-spot*.95; h=max(h,.02);
    vec3 col=vec3(1.5,.34,.045)*pow(h,3.1)*.60+vec3(1.,.85,.45)*fila*smoothstep(.45,.75,big)*.8; col*=.35+.75*pow(mu,.55); col+=vec3(2.2,.52,.08)*pow(1.-mu,3.)*.55;
    c=col; }
  // die Erde als blauer Punkt
  float a=acos(clamp(dot(d,normalize(blue-ro)),-1.,1.)), v=smoothstep(.35,.95,s), sz=.0022+.012*pow(max(s,0.),9.); 
  c+=v*(vec3(.35,.65,1.)*(3.5*smoothstep(sz,sz*.6,a)+.003*v/(a*a*9.+.0006)));
  o=vec4(c,1.); }`,

/* ---- Erde: NASA Blue Marble ---- */
earth: FRAG + `uniform sampler2D day, lay, night; uniform vec3 sunD;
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
  float fog=smoothstep(.80,1.02,s); vec3 fc=mix(vec3(.9,.52,.36),vec3(1.,.8,.62),fbm(d*4.+vec3(0.,0.,T*.3),3)); c=mix(c,fc*.95,fog*smoothstep(-.3,.6,fbm(d*5.+s*4.,3)+fog-.45));
  o=vec4(c,1.); }`,

/* ---- Meer bei Sonnenuntergang ---- */
sea: FRAG + `
const vec3 S=normalize(vec3(.10,.062,-1.));
vec3 sky(vec3 d,bool full){ float y=max(d.y,0.), a=max(dot(d,S),0.); 
  vec3 c=mix(vec3(1.05,.40,.13),vec3(.50,.23,.33),smoothstep(0.,.17,y)); c=mix(c,vec3(.10,.13,.33),smoothstep(.10,.52,y)); c=mix(c,vec3(.015,.03,.12),smoothstep(.45,1.,y));
  c+=vec3(1.,.42,.12)*pow(a,7.)*.55+vec3(1.,.62,.3)*pow(a,90.)*1.1; float disc=smoothstep(.99955,.99972,a); vec3 su=vec3(1.,.70,.38)*(disc*26.+pow(a,1600.)*3.5);
  if(d.y>.004){ vec2 q=d.xz/(d.y+.07); float k=smoothstep(.0,.09,d.y); vec3 w=vec3(q.x*.55+T*.006,q.y*1.15,T*.008); float f=full?fbm(w+n3(w*2.)*.6,5):fbm(w,3); float m=smoothstep(.47,.74,f)*k; 
    float lit=full?fbm(w+vec3(S.x,-.35,0.)*.35,3):f; float ed=clamp((f-lit)*3.4+.55,0.,1.4);
    vec3 cc=mix(vec3(.21,.12,.21),vec3(1.45,.50,.19),ed*(.35+.75*pow(a,2.)))+vec3(1.3,.55,.2)*pow(a,14.)*(1.-m)*1.6; c=mix(c,cc,m*.88); su*=1.-m*.93; }
  if(full) c+=stars(d)*smoothstep(.35,.9,d.y)*.5; return c+su; }
float wave(vec2 p,int n){ float f=.42,a=1.,v=0.,w=0.,sp=1.25,it=0.; for(int i=0;i<n;i++){ vec2 q=vec2(sin(it),cos(it)); float x=dot(q,p)*f+T*sp, e=exp(sin(x)-1.), dx=-e*cos(x); p+=q*dx*a*.42; v+=e*a; w+=a; a*=.80; f*=1.19; sp*=1.075; it+=1232.4; } return v/w; }
float bird(vec2 p,float ph){ p.x=abs(p.x); float f=sin(T*5.5+ph)*.45; float y=p.x*(1.-p.x*.7)*(.9+f*1.4); return smoothstep(.09,.03,abs(p.y-y))*smoothstep(1.,.85,p.x); }
void main(){ vec2 p=scr(); vec3 d=dirOf(p), c; const float DP=1.55;
  if(d.y>=-.002) c=sky(d,true); else {
    float a=(0.-ro.y)/d.y, b=(-DP-ro.y)/d.y, t=max(a,0.); int n=t>90.?7:11; if(ro.y<0.) t=0.;
    for(int i=0;i<30;i++){ vec3 q=ro+d*t; float h=(wave(q.xz,n)-1.)*DP; float g=q.y-h; if(g<.004*t||t>b) break; t+=max(g*.85,.006*t); }
    vec3 q=ro+d*t; float e=max(.012,t*.0022); int m=t>60.?16:30; float H=wave(q.xz,m), hx=wave(q.xz+vec2(e,0.),m), hz=wave(q.xz+vec2(0.,e),m);
    vec3 nr=normalize(vec3(-(hx-H)*DP/e,1.,-(hz-H)*DP/e)); nr=normalize(mix(nr,vec3(0.,1.,0.),.82*min(1.,sqrt(t*.0085))));
    float fr=.03+.97*pow(1.-max(dot(nr,-d),0.),5.); vec3 r=reflect(d,nr); r.y=abs(r.y); 
    vec3 body=vec3(.004,.030,.045)+vec3(.02,.20,.19)*pow(H,2.2)*(.28+.9*pow(max(dot(d,S)*.5+.5,0.),3.))*exp(-t*.012);
    c=body+fr*sky(normalize(r),false); float gl=pow(max(dot(r,S),0.),420.); c+=vec3(1.,.58,.26)*gl*9.*fr;
    float foam=smoothstep(.74,.93,H)*smoothstep(.45,.75,fbm(vec3(q.xz*3.1,T*.3),3)); c+=foam*vec3(.75,.42,.32)*.55*exp(-t*.05);
    c=mix(c,sky(normalize(vec3(d.x,.015,d.z)),false)*.85,1.-exp(-pow(t*.0052,1.6))); }
  if(s<1.2){ vec2 B=vec2(dot(d,normalize(vec3(1.,0.,.1))),d.y); float k=0.; for(int i=0;i<7;i++){ float f=float(i); vec2 at=vec2(-.42+T*.011-abs(f-3.)*.035+f*.052,.235+.018*sin(f*2.3+T*.3)-abs(f-3.)*.012); k=max(k,bird((B-at)*vec2(40.,40.),f*1.7)); } c=mix(c,vec3(.03,.018,.03),k*.92*smoothstep(-.02,.25,s)); }
  float fog=smoothstep(.24,-.08,s); if(fog>0.){ float f=fbm(d*vec3(5.,8.,5.)+vec3(0.,-s*30.,T*.2),4); c=mix(c,mix(vec3(.9,.50,.34),vec3(1.05,.82,.62),f),clamp(fog*1.7-1.+f*1.3*fog,0.,1.)); }
  o=vec4(pow(max(c,0.),vec3(1.12))*.56,1.); }`,

/* ---- Auge: das Meer war die ganze Zeit nur eine Spiegelung ---- */
eye: FRAG + `uniform sampler2D refl; uniform vec2 gaze; uniform vec2 rs; uniform float zoom, pr;
vec3 mirror(vec2 q){ float r=length(q); vec2 w=q/.40; w*=1.+max(r-.3,0.)*max(r-.3,0.)*2.4; vec2 u=(w*min(R.x,R.y)/R)*.5+.5; vec2 k=smoothstep(vec2(-.02),vec2(.06),u)*smoothstep(vec2(1.02),vec2(.94),u); return texture(refl,clamp(u,.002,.998)*rs).rgb*mix(1.,k.x*k.y,smoothstep(.40,.62,zoom)); }
vec3 iris(vec2 q,float r,float dep){ float a=atan(q.y,q.x), k=clamp((r-pr)/(1.-pr),0.,1.); vec2 e=q/max(r,1e-3); float wob=(n3(vec3(e*3.,k*2.))-.5)*.35; vec2 f=e*rot(wob*(1.-k)*.9+.05*sin(k*9.+a*5.)*.25);
  float f1=ridge(vec3(f*17.,k*1.3+3.),3), f2=ridge(vec3(f*42.,k*2.2),3), f3=n3(vec3(f*120.,k*3.));
  float col=.30+.055*(n3(vec3(e*7.,1.))-.5)*2.; float inner=smoothstep(col+.03,col-.10,k);
  float fib=pow(f1,2.2)*1.0+pow(f2,2.6)*.95+f3*.14; float cry=smoothstep(.60,.74,n3(vec3(f*15.,k*2.6+2.)))*smoothstep(.15,.4,k)*smoothstep(.9,.6,k);
  vec3 out1=mix(vec3(.045,.20,.27),vec3(.10,.42,.50),fib), in1=mix(vec3(.42,.17,.035),vec3(.95,.52,.13),fib); vec3 c=mix(out1,in1,clamp(inner+smoothstep(.62,.2,k)*.38*n3(vec3(e*5.,k*3.))*1.4,0.,1.));
  c*=.24+1.25*fib; c+=vec3(.9,.6,.3)*exp(-pow((k-col)*22.,2.))*pow(f2,2.)*.10; c*=1.-.6*cry; float fur=sin(k*34.+n3(vec3(e*4.,0.))*5.); c*=1.+.10*fur*smoothstep(.45,.9,k);
  c*=smoothstep(0.,.07,k)*.88+.12; c*=1.-.86*smoothstep(.80,1.,k+.05*(f3-.5)); return c; }
float lidU(float x){ return .90-.17*x*x-.02*sin(x*2.); } float lidL(float x){ return -1.03+.185*x*x+.03*x; }
void main(){ vec2 p=scr(), q=p*zoom; vec2 g=gaze*smoothstep(.45,1.2,zoom); vec2 i=q-g; float r=length(i); 
  vec3 L=normalize(vec3(-.35,.55,.75)); vec3 c; float open=1.; float bl=smoothstep(.0,.04,abs(fract(T*.13+.35)-.5)-.0); float shut=(1.-bl)*smoothstep(1.0,1.2,zoom); float yu=mix(lidU(q.x),lidL(q.x)+.02,shut), yl=lidL(q.x);
  vec3 n=normalize(vec3(q*.36,1.)); float dl=max(dot(n,L),0.);
  float ve=pow(ridge(vec3(q*2.3+n3(vec3(q*3.,4.))*.5,2.),4),9.)*smoothstep(1.05,2.1,length(q)); vec3 sc=mix(vec3(.46,.36,.32),vec3(.42,.07,.04),clamp(ve*1.7,0.,.75)); sc*=.30+.72*dl; sc*=mix(1.,.55,smoothstep(1.35,2.4,abs(q.x)));
  vec2 par=i*(1.+.05*sqrt(max(1.-r*r,0.))); vec3 ir=iris(par,length(par),0.); float cau=smoothstep(.95,-.7,dot(i,normalize(L.xy))*1.1); ir*=.42+.72*pow(cau,1.7);
  ir*=1.3; float inP=smoothstep(pr+.012,pr-.012,length(par)); ir=mix(ir,vec3(.0025,.002,.003),inP);
  c=mix(ir,sc*(1.-.45*smoothstep(1.12,1.,r)),smoothstep(.975,1.035,r));
  // Spiegelung des Sonnenuntergangs auf der Hornhaut
  float start=smoothstep(.62,.40,zoom)*smoothstep(.45,.2,s); float m=mix(.34*smoothstep(.62,.36,r)+.03,1.,start); m*=smoothstep(1.08,.85,r)*mix(1.,.0,smoothstep(.72,.95,s)); vec3 mi=mirror(i); c=c*(1.-start)+mi*m;
  float spz=pow(max(dot(normalize(vec3(i*.62,1.)),normalize(vec3(-.21,.26,1.))),0.),2600.); c+=vec3(1.,.86,.7)*spz*1.6*(1.-start)*smoothstep(.95,.7,s);
  // Lider, Feuchtigkeit, Wimpern
  float du=yu-q.y, dlw=q.y-yl; float ins=min(du,dlw); c*=mix(1.,smoothstep(-.02,.42,du)*.82+.18,1.-start); c*=smoothstep(-.02,.14,dlw)*.4+.6;
  float skin=smoothstep(.012,-.012,ins); if(skin>0.){ float up=step(dlw,du); float e=max(-ins,0.); float tex=fbm(vec3(q*vec2(9.,13.),1.),4); vec3 sk=vec3(.34,.135,.075)*(.62+.40*fbm(vec3(q*3.1,2.),2))*(.22+.78*exp(-e*2.1)); float crease=exp(-pow((e-.40-.05*q.x*q.x)*13.,2.)); sk*=1.-.72*crease*(1.-up); sk*=.42+.75*smoothstep(0.,.28,e)*(1.-.25*smoothstep(.5,1.1,e)); sk=mix(vec3(.36,.11,.08),sk,smoothstep(.02,.085,e)); c=mix(c,sk,skin); }
  float wet=exp(-pow((dlw-.012)*70.,2.)); c+=vec3(1.,.75,.6)*wet*.35*pow(n3(vec3(q.x*7.,T*.1,0.)),2.)*step(-.02,du);
  if(zoom>.8){ float la=0.; for(int k=0;k<62;k++){ float f=float(k), x0=(f-30.5)*.072+(h1(vec3(f,1.,2.))-.5)*.05, up=1.; vec2 a=vec2(x0,mix(lidU(x0),lidL(x0)+.02,shut)+.012); float len=(.44+.22*h1(vec3(f,5.,1.)))*(1.-.45*shut), sx=x0*.30+(h1(vec3(f,9.,4.))-.5)*.16; vec2 w=q-a; float tt=clamp((w.y+.09*len)/(len*.9),0.,1.); float bx=sx*tt*tt*1.5; float by=len*(-.38*tt+1.28*tt*tt)*.9; tt=clamp(tt,0.,1.); 
      vec2 cu2=vec2(sx*tt*1.3,len*(tt*tt*1.15-.28*tt)); float best=9.; for(int j=0;j<5;j++){ float z=(float(j)+.5)/5.; vec2 A=vec2(sx*(z-.1)*1.3,len*((z-.1)*(z-.1)*.85+.16*(z-.1))), Bq=vec2(sx*(z+.1)*1.3,len*((z+.1)*(z+.1)*.85+.16*(z+.1))); vec2 ba=Bq-A, pa=w-A; float hh=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); float dd=length(pa-ba*hh)-.0145*(1.-(z-.1+.2*hh)*.95); best=min(best,dd); } la=max(la,smoothstep(.007,-.004,best)); }
    c=mix(c,vec3(.012,.007,.006),la*.96); }
  o=vec4(max(c,0.),1.); }`,

/* ---- Nervenzellen ---- */
neuron: FRAG + `const float C=3.4; float glow; 
vec3 nd(vec3 i){ return (i+.5+(h3(i)-.5)*.62)*C; }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float seg(vec3 p,vec3 a,vec3 b,float ph){ vec3 ba=b-a; float L=dot(ba,ba), h=clamp(dot(p-a,ba)/L,0.,1.); vec3 m=a+ba*h; float w=h*(1.-h)*4.; vec3 of=w*.30*sin(h*6.+ph*6.+vec3(0.,2.1,4.2)); of-=ba*dot(of,ba)/L; vec3 q=p-m-of; float e=min(h,1.-h); float r=.052+.20*exp(-e*12.)+.012*sin(h*60.+ph*9.); float d=length(q)-r;
  float x=(h-fract(T*(.20+.16*ph)+ph*7.)*1.3+.15)*sqrt(L); glow+=exp(-x*x*5.)/(1.+max(d,0.)*max(d,0.)*70.)*(.6+finger.z*2.); return d; }
float map(vec3 p){ vec3 i=floor(p/C); vec3 c=nd(i); float d=length(p-c)-.40-.07*sin(p.x*7.)*sin(p.y*6.+1.)*sin(p.z*7.); vec3 e=vec3(1.,0.,0.);
  for(int k=0;k<3;k++){ vec3 a=nd(i+e), b=nd(i-e); float h=h1(i+e*.37), g=h1(i-e+e*.37); d=smin(d,seg(p,c,a,h),.20); d=smin(d,seg(p,b,c,g),.20); e=e.zxy; }
  return d; }
void main(){ vec2 p=scr(); vec3 d=dirOf(p); float t=.05+.1*h1(vec3(gl_FragCoord.xy,1.)); vec3 G=vec3(0.); float hit=0., halo=0.;
  for(int i=0;i<96;i++){ glow=0.; float m=map(ro+d*t); G+=glow*exp(-t*.13)*vec3(1.,.50,.16)*.030; halo+=exp(-max(m,0.)*6.)*.007*exp(-t*.12); if(m<.0022*t+.002){ hit=1.; break; } vec3 cp=ro+d*t, bd=(step(0.,d)*C-mod(cp,C))/d; t+=min(m*.6,min(bd.x,min(bd.y,bd.z))+.015); if(t>16.) break; }
  vec3 bg=mix(vec3(.006,.012,.04),vec3(.05,.012,.055),fbm(d*2.5+3.,3)); vec3 c=bg;
  if(hit>.5){ vec3 q=ro+d*t; float e=.004+.0012*t; vec2 k=vec2(1.,-1.); vec3 n=normalize(k.xyy*map(q+k.xyy*e)+k.yyx*map(q+k.yyx*e)+k.yxy*map(q+k.yxy*e)+k.xxx*map(q+k.xxx*e)); n=normalize(n+(n4(q*13.).xyz-.5)*.45);
    float f=pow(1.-max(dot(n,-d),0.),2.2), l=max(dot(n,normalize(vec3(.4,.8,.5))),0.), sp=pow(max(dot(reflect(d,n),normalize(vec3(.4,.8,.5))),0.),24.);
    float th=fbm(q*3.2,3); vec3 a=mix(vec3(.10,.16,.48),vec3(.46,.12,.44),smoothstep(.3,.65,th)); float som=length(q-nd(floor(q/C))); vec3 nuc=vec3(1.,.36,.16)*exp(-som*som*9.)*1.1;
    c=a*(.10+.55*l)+vec3(.20,.48,1.)*f*1.05+sp*.45+nuc*(.6+.4*sin(T*2.+h1(floor(q/C))*30.)); c=mix(bg,c,exp(-t*t*.011)); }
  vec3 mot=vec3(0.); for(int k=1;k<4;k++){ float z=float(k)*1.6; vec3 q=(ro+d*z)*2.1, i=floor(q); vec3 h=h3(i+7.); vec3 w=q-i-.3-.4*h; mot+=step(.8,h.z)*exp(-dot(w,w)*150.)*vec3(.5,.7,1.)*.35; }
  o=vec4(c+G+halo*vec3(.18,.28,.9)+mot,1.); }`,

/* ---- DNA: jedes Atom eine Kugel ---- */
dnaB: FRAG + `void main(){ vec2 p=scr(); vec3 d=dirOf(p); vec3 c=mix(vec3(.002,.016,.030),vec3(.012,.085,.105),pow(fbm(d*2.2+vec3(0.,T*.02,0.),4),1.4)*1.5); c+=vec3(.05,.22,.26)*exp(-dot(p,p)*.9)*.35; 
  for(int k=1;k<5;k++){ float z=float(k)*2.2; vec3 q=(ro+d*z)*.9+vec3(0.,T*.05,0.), i=floor(q), h=h3(i+float(k)); vec3 w=q-i-.3-.4*h; float r=dot(w,w); c+=step(.72,h.z)*(smoothstep(.012,.007,r)*.045+exp(-r*90.)*.03)*vec3(.3,.9,1.); } o=vec4(c,1.); }`,
dnaV: HEAD + `layout(location=0) in vec4 aQ; layout(location=1) in vec4 aD; uniform float px; uniform vec4 inst; flat out vec3 vC, vP; flat out float vR, vS; out vec2 k; flat out float fogK;
void main(){ vec3 q=aQ.xyz+.018*sin(T*3.+aQ.yzx*17.+aQ.x*31.); float br=.06*sin(q.y*.35+T*.7); q.x+=br; q.z+=.05*cos(q.y*.3+T*.5); q.xz*=rot(inst.w+T*(.10+inst.w*.01)); if(inst.w!=0.) q.xy*=rot(inst.w*.7); q+=inst.xyz-ro; vec3 p=vec3(dot(q,cr),dot(q,cu),dot(q,cf));
  if(p.z<aQ.w+.03){ gl_Position=vec4(2.); return; }
  vec2 a=R/min(R.x,R.y); float z0=sqrt(max(p.z*p.z-aQ.w*aQ.w,1e-4)); vec2 co=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec2 ctr=p.xy/p.z; float ex=aQ.w/z0*(1.06+.75*dot(ctr,ctr)); gl_Position=vec4((ctr+co*ex)*foc/a,0.,1.); vC=aD.rgb; vP=p; vR=aQ.w; vS=aD.w; fogK=exp(-pow(max(p.z-1.,0.)*.082,1.7)); }`,
dnaF: HEAD + `flat in vec3 vC, vP; flat in float vR, vS, fogK; out vec4 o;
void main(){ vec2 p=(gl_FragCoord.xy*2.-R)/min(R.x,R.y); vec3 d=normalize(vec3(p,foc)); float b=dot(vP,d), h=vR*vR-dot(vP,vP)+b*b; if(h<0.) discard; float t=b-sqrt(h); vec3 q=d*t, n=(q-vP)/vR; float z=q.z; gl_FragDepth=clamp(1.-.05/z,0.,1.);
  vec3 L=normalize(vec3(-.5,.75,-.65)), K=normalize(vec3(.8,-.25,.35)); float nv=max(dot(n,-d),0.), l=max(dot(n,L),0.), f=pow(1.-nv,3.);
  float ao=.45+.55*smoothstep(-.9,.6,-n.z)*.9; vec3 c=vC*(.035+.80*l*l)*ao+vC*vec3(.2,.7,.9)*.28*max(dot(n,K),0.)+vec3(.25,.85,1.)*f*.75*(.4+.6*max(dot(n,K)+.4,0.)); vec3 rf=reflect(d,n); c+=pow(max(dot(rf,L),0.),60.)*1.7+pow(max(dot(rf,L),0.),9.)*.10; c+=vC*vS*(.55+.45*sin(T*2.2+vP.y));
  c=mix(vec3(.006,.045,.060),c,fogK); o=vec4(c,1.); }`,

/* ---- Kohlenstoff: Elektronenwolke und Kern ---- */
atom: FRAG + `uniform vec4 kern[12]; const float RN=.021;
float lobe(vec3 q,vec3 a){ float c=dot(q,a), r=length(q); return max(c,0.)*max(c,0.)*max(c,0.)*exp(-r*4.6)*17./(r+.12); }
void main(){ vec2 p=scr(); vec3 d=dirOf(p), c=mix(vec3(.004,.004,.016),vec3(.018,.006,.045),fbm(d*2.,3)); float D=length(ro); float b=dot(-ro,d), q=dot(ro,ro)-b*b; 
  const float B=1.75; if(q<B*B){ float h=sqrt(B*B-q), t=max(b-h,0.), te=b+h, n=0.; vec3 L=vec3(0.); float near=clamp(D/1.2,0.,1.); float ds=(te-t)/54.; t+=ds*h1(vec3(gl_FragCoord.xy,fract(T)*77.));
    for(int i=0;i<54;i++){ vec3 x=ro+d*t; float r=length(x); vec3 y=x; y.xz*=rot(T*.13); y.xy*=rot(.4+T*.05); const float k=.57735;
      float a1=lobe(y,vec3(k,k,k)),a2=lobe(y,vec3(-k,-k,k)),a3=lobe(y,vec3(-k,k,-k)),a4=lobe(y,vec3(k,-k,-k)); float w=a1+a2+a3+a4;
      float ph=.62+.38*sin(r*30.-T*2.6), nse=.45+1.1*n3(y*10.+T*.35); float core=exp(-pow((r-.16)*13.,2.))*.35; float e=(w*ph+core*.8)*nse;
      vec3 col=mix(vec3(.12,.42,1.),vec3(.85,.16,.95),clamp((a1+a3)/(w+.02),0.,1.)); col=mix(col,vec3(.4,.95,1.),smoothstep(.5,.1,r)); 
      vec3 g=y*30.; vec3 id=floor(g); vec3 hh=h3(id+floor(T*7.+h1(id)*7.)); vec3 u=fract(g)-.25-.5*hh; float spk=step(.90,hh.z)*exp(-dot(u,u)*60.)*w*16.*near;
      L+=ds*(col*e*1.7+vec3(.8,.92,1.)*spk)*mix(.10,1.15,near); t+=ds; }
    c+=L; }
  float x=sqrt(max(q,0.)); float vis=smoothstep(3.2,.5,D); if(b>0.) c+=vec3(1.,.55,.25)*(RN*RN*.9/(x*x+RN*RN*.55))*mix(.35,.16,smoothstep(.3,.05,D))*(.5+vis);
  if(q<RN*RN*9.){ float best=1e9; vec3 nn; vec4 kk; for(int i=0;i<12;i++){ vec3 z=ro-kern[i].xyz*RN; float bb=dot(z,d), cc=dot(z,z)-RN*RN*.2116, h=bb*bb-cc; if(h>0.){ float t=-bb-sqrt(h); if(t>0.&&t<best){ best=t; nn=normalize(z+d*t); kk=kern[i]; } } }
    if(best<1e8){ float f=pow(1.-max(dot(nn,-d),0.),2.), l=max(dot(nn,normalize(cr*-.5+cu*.8-cf*.6)),0.); vec3 a=kk.w>.5?vec3(1.,.17,.05):vec3(.16,.30,.85); vec3 pl=nn*3.+kk.xyz*9.; float sw=ridge(pl+n4(pl+T*.6).xyz*1.4,3); 
      vec3 k=a*(.10+.75*l)+a*pow(sw,5.)*4.2+mix(a,vec3(1.,.8,.6),.5)*f*1.5+pow(max(dot(reflect(d,nn),normalize(cr*-.5+cu*.8-cf*.6)),0.),40.)*1.2; float heat=smoothstep(.72,1.08,s); k+=vec3(1.,.72,.42)*heat*heat*1.8*(.4+f); c=mix(c,k,smoothstep(.8,.2,D)); } }
  o=vec4(c,1.); }`,

/* ---- Nachbearbeitung ---- */
down: `#version 300 es
precision highp float; uniform sampler2D t; uniform vec2 px, sub; uniform float first; out vec4 o; uniform vec2 dst;
void main(){ vec2 uv=gl_FragCoord.xy/dst*sub, m=sub-px*.5; vec3 c=texture(t,min(uv,m)).rgb*4.; for(int i=0;i<4;i++){ vec2 k=vec2(i&1,i>>1)*2.-1.; c+=texture(t,min(uv+px*k,m)).rgb; } c/=8.; if(first>.5){ c=min(c,vec3(14.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.25,1.4,l); } o=vec4(c,1.); }`,
up: `#version 300 es
precision highp float; uniform sampler2D t; uniform vec2 px, dst; uniform float k; out vec4 o;
void main(){ vec2 uv=gl_FragCoord.xy/dst; vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 d=vec2(i&1,i>>1)*2.-1.; c+=texture(t,uv+px*d).rgb*2.; vec2 e=i<2?vec2(d.x*2.,0.):vec2(0.,d.x*2.); c+=texture(t,uv+px*e).rgb; } o=vec4(c/12.*k,1.); }`,
mixF: `#version 300 es
precision highp float; uniform sampler2D A,B; uniform vec2 sa,sb,R; uniform float k,mode,T; out vec4 o; uniform vec3 white;
vec3 g(sampler2D t,vec2 u,vec2 s){ return texture(t,clamp(u,.002,.998)*s).rgb; }
void main(){ vec2 u=gl_FragCoord.xy/R, e=u-.5; vec2 p=e*2.*R/min(R.x,R.y); if(k<=0.){ o=vec4(g(A,u,sa),1.); return; }
  if(mode>.5){ o=vec4(mix(g(A,u,sa),g(B,u,sb),smoothstep(0.,1.,k)),1.); return; }
  float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453), z=1.+k*k*1.6, bl=.20*sin(k*3.14159); vec3 a=vec3(0.), b=vec3(0.);
  for(int i=0;i<9;i++){ float f=(float(i)+j)/9.; a+=g(A,.5+e/z*(1.-bl*f),sa); b+=g(B,.5+e*(1.-bl*.8*f),sb); } a/=9.; b/=9.;
  float r=length(p), m=smoothstep(-.1,1.,(k*3.4-r*1.05)); m=mix(m,smoothstep(.2,.85,k),.35); m=k>=1.?1.:m; vec3 c=mix(a,b,m); c+=white*pow(sin(k*3.14159),1.5); o=vec4(c,1.); }`,
end: `#version 300 es
precision highp float; uniform sampler2D t,b; uniform vec2 R; uniform float T,flash,expo; out vec4 o;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){ vec2 u=gl_FragCoord.xy/R, e=u-.5, ca=e*dot(e,e)*.008; vec3 c=vec3(texture(t,u+ca).r,texture(t,u).g,texture(t,u-ca).b); c=c+texture(b,u).rgb*.17; c*=1.-dot(e,e)*.75; c=c*expo+flash*vec3(1.,.93,.84);
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.15)); c+=(h(gl_FragCoord.xy+fract(T)*91.)-.5)/90.; o=vec4(c,1.); }`,
};
