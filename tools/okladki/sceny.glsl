#version 300 es
// Okładki kafelków: plastelinowe scenki liczone śledzeniem promieni. SCENE wybiera obrazek, reszta to wspólne klocki.
precision highp float; precision highp int;
uniform sampler2D prev; uniform float frame; uniform vec2 res; out vec4 outColor;
#define PI 3.14159265
uint seed;
float rnd(){ seed = seed*747796405u+2891336453u; uint w=((seed>>((seed>>28u)+4u))^seed)*277803737u; return float((w>>22u)^w)/4294967296.0; }
mat2 R(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float noise(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0,1);
  return mix(mix(mix(h31(i),h31(i+e.yxx),f.x),mix(h31(i+e.xyx),h31(i+e.yyx),f.x),f.y),mix(mix(h31(i+e.xxy),h31(i+e.yxy),f.x),mix(h31(i+e.xyy),h31(i+e.yyy),f.x),f.y),f.z); }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float smax(float a,float b,float k){ return -smin(-a,-b,k); }
float ell(vec3 p,vec3 r){ float k=length(p/r),g=length(p/(r*r)); return k*(k-1.)/max(g,1e-4); }
float box(vec3 p,vec3 b,float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float cap(vec3 p,vec3 a,vec3 b,float ra,float rb){ vec3 q=p-a,d=b-a; float h=clamp(dot(q,d)/dot(d,d),0.,1.); return length(q-d*h)-mix(ra,rb,h); }
float cyl(vec3 p,float h,float r,float k){ vec2 d=abs(vec2(length(p.xz),p.y))-vec2(r,h)+k; return min(max(d.x,d.y),0.)+length(max(d,0.))-k; }
float cone(vec3 p,float h,float r){ float d=length(p.xz)-r*(1.-clamp(p.y/h,0.,1.)); return max(max(d*.9,-p.y),p.y-h); }
float ring(vec3 p,float r,float t){ return length(vec2(length(p.xz)-r,p.y))-t; }
float heart2(vec2 p){ p.x=abs(p.x); if(p.y+p.x>1.) return length(p-vec2(.25,.75))-.353553; vec2 a=p-vec2(0,1),b=p-.5*max(p.x+p.y,0.); return sqrt(min(dot(a,a),dot(b,b)))*sign(p.x-p.y); }
/** Pękate serce, środek w zerze, s to rozmiar. */
float heart(vec3 p,float s,float t){ p/=s; float d=heart2((p.xy+vec2(0,.55))*vec2(1.06,1.))-.015; float q=length(vec2(max(d+.32,0.),p.z*.32/t))-.32; return q*s*min(1.,t/.32)*.85; }
float ext(float d,float z,float h,float r){ vec2 w=vec2(d,abs(z)-h)+r; return min(max(w.x,w.y),0.)+length(max(w,0.))-r; }
bool noGlass=false;
#define U(d,m) { float D_=(d); if(D_<o.x) o=vec2(D_,m); }
// kolory: 0 woda 1 piasek 2 skóra 3 skrzela 4 oko 5 krem 6 koral 7 morski 8 granat 9 słońce 10 drewno 11 korek 12 szkło 13 lila 14 zieleń 15 papier 16 jasne drewno 17 ekran 18 bańka 19 chmura 20 skała 21 perła 22 skóra druga 23 skrzela drugie
float cloud(vec3 p){ float d=ell(p,vec3(1.1,.42,.5)); d=smin(d,length(p-vec3(-.45,.3,0))-.42,.2); d=smin(d,length(p-vec3(.28,.42,0))-.52,.2); d=smin(d,length(p-vec3(.85,.12,.05))-.34,.2); return smin(d,length(p-vec3(-1.05,.02,0))-.28,.2); }
void axo(inout vec2 o,vec3 p,float skin,float gill,float wave){
  float far=length(p-vec3(.15,.75,0))-1.45; if(far>.4){ U(far,skin); return; }
  float d=ell(p-vec3(0,.98,0),vec3(.64,.47,.5));
  d=smin(d,ell(p-vec3(0,.42,-.02),vec3(.39,.44,.35)),.12);
  vec3 q=vec3(abs(p.x),p.yz);
  d=smin(d,ell(q-vec3(.23,.07,.2),vec3(.15,.09,.2)),.07);
  vec3 l=vec3(-.5,.34,.26), r=mix(vec3(.5,.34,.26),vec3(.74,.84,.2),wave);
  d=smin(d,cap(p,vec3(-.3,.56,.12),l,.1,.085),.06); d=smin(d,cap(p,vec3(.3,.56,.12),r,.1,.085),.06);
  vec3 t=p-vec3(0,0,-.3); d=smin(d,cap(t,vec3(.1,.22,0),vec3(.62,.24,-.05),.19,.13),.12); d=smin(d,cap(t,vec3(.62,.24,-.05),vec3(.98,.52,0),.13,.05),.1);
  U(d*.9,skin);
  float g=1e3; for(int i=0;i<3;i++){ float a=float(i-1)*.52+.16; vec3 s=vec3(.54,.98+float(i-1)*.15,-.02),e=s+vec3(cos(a),sin(a),-.12)*(i==1?.5:.44); float c=cap(q,s,e,.07,.035); vec3 dir=normalize(e-s); float h=dot(q-s,dir); c-=.045*smoothstep(0.,.1,h)*(.5+.5*sin(h*46.))*smoothstep(.56,.4,h); g=min(g,c*.7); }
  U(g,gill);
  U(length(q-vec3(.35,1.02,.405))-.082,4.); U(length(q-vec3(.325,1.055,.478))-.026,5.);
}
float grass(vec3 p){ return p.y; }
float boat(vec3 p){ return p.y; }
float confetti(vec3 p,out float m){ vec3 c=vec3(.95,.8,.95),i=floor(p/c),f=(fract(p/c)-.5)*c; float a=h31(i+3.1); m=6.+floor(h31(i+7.7)*4.); if(m==8.) m=13.; vec3 off=vec3(h31(i),h31(i+1.3),h31(i+2.6))-.5; f-=off*.45; f.xy*=R(a*6.3); f.yz*=R(a*17.); return a<.35?.32:box(f,vec3(.06,.035,.012),.01); }
#if SCENE==1 // garderoba
const vec3 CAM=vec3(-.3,1.9,7.4),AT=vec3(.12,1.36,0); const vec3 SKY0=vec3(1.,.80,.60),SKY1=vec3(.48,.76,.80); const vec2 SUN=vec2(-.30,.30);
float land(vec2 p){ return length((p-vec2(.1,-.3))*vec2(.72,1.1))-1.75; }
void scene(inout vec2 o,vec3 p){
  U(ell(p-vec3(.1,-.32,-.3),vec3(2.7,.5,1.75)),1.);
  vec3 q=p-vec3(-.62,1.55,-.55); float b=box(q,vec3(1.02,1.38,.42),.09); 
  if(b<.8){ b=smax(b,-box(q-vec3(0,.04,.3),vec3(.9,1.2,.55),.05),.03); U(b,10.);
    U(box(q-vec3(0,1.42,0),vec3(1.13,.09,.52),.07),16.); U(box(q-vec3(0,-1.36,0),vec3(1.1,.1,.5),.06),16.);
    U(ext(length((q.xy-vec2(0,1.46))*vec2(.6,1.))-.3,q.z,.3,.05),16.); U(heart(q-vec3(0,1.6,.34),.24,.3),6.);
    U(cap(q,vec3(-.9,.92,.02),vec3(.9,.92,.02),.03,.03),9.);
    for(int i=0;i<5;i++){ float x=-.66+float(i)*.33; vec3 c=q-vec3(x,.3,.03+.04*sin(float(i)*2.)); c.xz*=R(.95+.15*sin(float(i)*3.)); float w=.2+.13*smoothstep(.45,-.6,c.y);
      float s=box(c,vec3(w,.5-.12*mod(float(i),2.),.06),.05); s=smin(s,cap(vec3(abs(c.x),c.yz),vec3(.12,.44,0),vec3(.27,.12,0),.08,.075),.05); s+=.008*sin(c.x*38.);
      U(s*.8,i==0?6.:i==1?9.:i==2?7.:i==3?13.:5.); U(cap(c,vec3(0,.5,0),vec3(0,.62,0),.015,.015),9.); }
    U(box(q-vec3(-.45,-1.02,.1),vec3(.33,.14,.24),.06),7.); U(box(q-vec3(.4,-1.0,.1),vec3(.3,.17,.24),.06),6.); U(box(q-vec3(.4,-1.,.1),vec3(.05,.18,.25),.02),5.);
    vec3 h=q-vec3(-.45,-.8,.1); U(ell(h,vec3(.16,.13,.16)),5.); U(ell(h-vec3(0,-.05,0),vec3(.28,.03,.26)),5.);
  }
  for(int s=-1;s<=1;s+=2){ vec3 c=q-vec3(float(s)*1.0,0,.42); c.xz*=R(float(s)*-.62); c.x-=float(s)*.46; float dd=box(c,vec3(.46,1.26,.045),.035); U(dd,10.); U(box(c-vec3(0,.52,.04),vec3(.33,.52,.02),.03),16.); U(box(c-vec3(0,-.66,.04),vec3(.33,.45,.02),.03),16.); U(length(c-vec3(float(s)*.36,-.06,.1))-.05,9.); }
  vec3 a=p-vec3(1.28,.16,.75); a.xz*=R(.28); a/=1.02; vec2 k=vec2(1e3,0); axo(k,a,2.,3.,1.);
  vec3 h=a-vec3(-.02,1.4,-.03); h.xy*=R(-.1); if(length(h)<1.4){ if(ell(h-vec3(0,-.02,0),vec3(.62,.045,.55))<k.x) k=vec2(ell(h-vec3(0,-.02,0),vec3(.62,.045,.55)),9.); float c=ell(h-vec3(0,.06,0),vec3(.35,.3,.33)); if(c<k.x)k=vec2(c,9.); c=max(ell(h-vec3(0,.06,0),vec3(.365,.312,.345)),abs(h.y-.08)-.055); if(c<k.x)k=vec2(c,6.); }
  vec3 s=a-vec3(0,.66,.0); float sc=length(vec2(length(s.xz*vec2(1.,1.1))-.33,s.y*.8))-.085; if(sc<k.x)k=vec2(sc*.8,7.); sc=box(a-vec3(.14,.46,.36),vec3(.08,.2,.045),.04); if(sc<k.x)k=vec2(sc,7.);
  U(k.x*1.02,k.y);
  U(cloud((p-vec3(-4.6,3.1,-9.))/1.3)*1.3,19.); U(cloud((p-vec3(5.2,4.3,-11.))/1.5)*1.5,19.); U(ell(p-vec3(6.,-.2,-12.),vec3(3.4,1.5,1.5)),14.);
}
#elif SCENE==2 // listy
const vec3 CAM=vec3(0,1.75,7.),AT=vec3(.05,1.62,0); const vec3 SKY0=vec3(1.,.72,.58),SKY1=vec3(.60,.58,.86); const vec2 SUN=vec2(.27,.27);
float land(vec2 p){ return length((p-vec2(-1.25,-.2))*vec2(.9,1.2))-1.02; }
void env(inout vec2 o,vec3 q,float s,float mat){ q/=s; float b=box(q,vec3(.95,.64,.07),.06); if(b>.6){U(b*s,mat);return;}
  U(b*s,mat); float f=max(abs(q.x)*.70+(-q.y+.02)*1.-.0, -9.); vec2 e=vec2(abs(q.x),q.y); float flap=max(dot(e-vec2(0,-.14),normalize(vec2(.80,-.92)))*-1.,0.); 
  float d=dot(e-vec2(0,-.16),normalize(vec2(.82,-.95))); d=max(d,q.y-.62); d=max(d,e.x-.9); U(ext(-(-d),q.z-.085,.03,.025)*s,mat==5.?15.:5.); U(heart(q-vec3(0,-.13,.15),.27,.24)*s,6.); }
void scene(inout vec2 o,vec3 p){
  U(ell(p-vec3(-1.25,-.3,-.2),vec3(1.35,.48,1.05)),1.);
  vec3 m=p-vec3(-1.3,0,-.25); U(cap(m,vec3(0,0,0),vec3(0,1.1,0),.085,.08),10.);
  vec3 b=m-vec3(0,1.38,.1); b.xz*=R(-.42); float bx=ext(max(length(vec2(b.x,max(b.y,0.)))-.36,-b.y-.28),b.z,.62,.05); bx=max(bx,-ext(max(length(vec2(b.x,max(b.y,0.)))-.29,-b.y-.21),b.z-.35,.4,.02)); U(bx,7.);
  vec3 f=b-vec3(.41,.2,-.1); U(box(f-vec3(0,.12,0),vec3(.025,.3,.035),.02),6.); U(box(f-vec3(0,.36,.1),vec3(.028,.1,.15),.02),6.);
  vec3 i=b-vec3(0,-.05,.55); i.xz*=R(1.57); U(box(i,vec3(.5,.2,.05),.03),15.); vec3 d=b-vec3(0,-.32,.92); U(box(d,vec3(.32,.035,.3),.03),7.);
  vec3 q=p-vec3(1.05,1.95,.5); q.xy*=R(-.2); q.xz*=R(.28); q.yz*=R(.1); env(o,q,.98,5.);
  q=p-vec3(2.35,3.35,-2.6); q.xy*=R(.3); q.xz*=R(.4); env(o,q,.5,13.);
  q=p-vec3(-1.35,3.55,-3.); q.xy*=R(-.35); q.xz*=R(-.3); env(o,q,.42,9.);
  U(cap(p,vec3(-.95,.1,.35),vec3(-.8,.5,.42),.03,.02),14.); U(ell(p-vec3(-.8,.56,.42),vec3(.13,.13,.13)),6.); U(cap(p,vec3(-1.85,.1,.25),vec3(-1.95,.44,.3),.03,.02),14.); U(ell(p-vec3(-1.95,.48,.3),vec3(.11)),9.);
  U(cloud((p-vec3(-5.,3.,-9.))/1.4)*1.4,19.); U(cloud((p-vec3(4.8,1.4,-10.))/1.7)*1.7,19.); U(cloud((p-vec3(.6,5.4,-10.))/1.)*1.,19.);
}
#elif SCENE==3 // ulubione
const vec3 CAM=vec3(0,2.1,7.),AT=vec3(0,1.38,0); const vec3 SKY0=vec3(1.,.80,.76),SKY1=vec3(.93,.56,.66); const vec2 SUN=vec2(-.28,.31);
float land(vec2 p){ return length((p-vec2(0,.05))*vec2(.72,1.05))-1.62; }
float shell(vec3 p,float s){ float a=atan(p.x,p.y+.0001); float r=length(p.xy); vec3 q=p; float d=ell(q-vec3(0,.72,0),vec3(1.25,1.02,.42)); float ribs=.045*cos(a*20.)*smoothstep(.1,.9,r); d=abs(d-ribs)-.055; d=max(d,(q.z*s+.02)); return d*.6; }
void scene(inout vec2 o,vec3 p){
  U(ell(p-vec3(0,-.34,0),vec3(2.35,.5,1.6)),1.);
  vec3 q=p-vec3(0,.28,-.42); q.yz*=R(-.32); q/=1.18; float d=shell(q,1.)*1.18; U(d,13.);
  q=p-vec3(0,.2,-.5); q.yz*=R(-1.72); q/=1.12; U(shell(q,-1.)*1.12,13.);
  q=p-vec3(0,1.32,.42); q.xz*=R(.16); U(heart(q,1.5,.36),6.);
  q=p-vec3(-1.55,.42,1.05); q.xy*=R(.3); U(heart(q,.42,.32),9.); q=p-vec3(1.62,.4,1.);q.xy*=R(-.25); U(heart(q,.46,.32),7.);
  U(length(p-vec3(-1.02,.3,1.2))-.13,21.); U(length(p-vec3(1.08,.27,1.28))-.1,21.); U(length(p-vec3(.78,.3,1.32))-.14,21.);
  q=p-vec3(-1.9,2.95,-1.2); q.xy*=R(.3); U(heart(q,.42,.32),5.); q=p-vec3(1.85,3.05,-1.); q.xy*=R(-.35); U(heart(q,.5,.32),9.); q=p-vec3(2.5,2.1,-1.6); q.xy*=R(.2); U(heart(q,.3,.32),5.); q=p-vec3(-2.45,1.95,-1.3); q.xy*=R(-.2); U(heart(q,.33,.32),13.);
  U(cloud((p-vec3(-5.2,2.4,-9.))/1.4)*1.4,19.); U(cloud((p-vec3(5.2,3.9,-10.))/1.4)*1.4,19.);
}
#elif SCENE==4 // butelka
const vec3 CAM=vec3(0,1.75,7.),AT=vec3(0,1.2,0); const vec3 SKY0=vec3(1.,.76,.50),SKY1=vec3(.36,.52,.80); const vec2 SUN=vec2(.29,.22);
float land(vec2 p){ return min(length((p-vec2(-.05,.25))*vec2(.62,1.6))-.98, length(p-vec2(-7.5,-9.))-3.); }
void scene(inout vec2 o,vec3 p){
  vec3 q=p-vec3(-.12,.66,.25); q.xz*=R(.3); q.xy*=R(1.18); q.y+=.35;
  float r=.52*smoothstep(1.28,.72,q.y)+.17; r=mix(r,.17,smoothstep(1.1,1.3,q.y)); float body=max(length(q.xz)-r,max(-q.y-1.22,q.y-1.86)); body=smin(body,1e3,.01); float b=smax(length(q.xz)-r,abs(q.y-.32)-1.54,.22)*.8;
  float in_=smax(length(q.xz)-r+.045,abs(q.y-.32)-1.49,.2)*.8; if(!noGlass) U(max(b,-in_),12.);
  U(ring(q-vec3(0,1.78,0),.19,.05),7.); U(cyl(q-vec3(0,1.98,0),.2,.15,.04),11.);
  vec3 s=q-vec3(.02,-.12,0); s.xy*=R(.1); float a=atan(s.z,s.x),rr=length(s.xz); float roll=abs(rr-.27-.018*a)-.02; roll=min(roll,abs(rr-.17-.016*a)-.02); U(max(roll,abs(s.y)-.74)*.8,15.); U(max(abs(rr-.31)-.03,abs(s.y)-.07),6.); vec3 bow=s-vec3(0,0,.36); U(heart(bow,.24,.3),6.);
  q=p-vec3(-7.5,-.3,-9.); U(ell(q,vec3(3.1,1.3,1.5)),1.); vec3 t=q-vec3(.6,1.,.4); U(cap(t,vec3(0),vec3(.35,1.7,0),.13,.09),10.); for(int i=0;i<6;i++){ float an=float(i)*1.05; vec3 e=vec3(cos(an)*1.05,-.18,sin(an)*1.); vec3 c=t-vec3(.35,1.75,0); U(min(cap(c,vec3(0),vec3(e.x*.5,.22,e.z*.5),.09,.12),cap(c,vec3(e.x*.5,.22,e.z*.5),e,.12,.03)),14.); }
  U(cloud((p-vec3(5.4,3.8,-10.))/1.4)*1.4,19.); U(cloud((p-vec3(-1.6,4.9,-11.))/1.2)*1.2,19.); U(cloud((p-vec3(3.2,.7,-13.))/1.5)*1.5,19.);
  q=p-vec3(1.9,.06,1.7); q.xz*=R(.5); float st=length(q.xz)*(1.+.42*cos(atan(q.z,q.x)*5.))-.24; U(smax(st*.6,abs(q.y)-.07,.08),6.);
}
#elif SCENE==5 // impreza
const vec3 CAM=vec3(0,1.9,7.4),AT=vec3(0,1.62,0); const vec3 SKY0=vec3(1.,.66,.60),SKY1=vec3(.40,.34,.72); const vec2 SUN=vec2(.0,.30);
float land(vec2 p){ return length((p-vec2(0,0))*vec2(.62,1.05))-1.72; }
void balloon(inout vec2 o,vec3 p,vec3 c,vec3 foot,float m){ float d=ell(p-c,vec3(.42,.5,.42)); d=smin(d,length(p-c+vec3(0,.52,0))-.05,.12); U(d,m); U(cap(p,c-vec3(0,.54,0),foot,.012,.012),5.); }
void party(inout vec2 k,vec3 h,float m){ if(length(h)>1.3) return; float c=cone(h,.66,.27); if(c<k.x)k=vec2(c,m); c=length(h-vec3(0,.68,0))-.1; if(c<k.x)k=vec2(c,5.); c=ring(h,.27,.045); if(c<k.x)k=vec2(c,5.); }
void scene(inout vec2 o,vec3 p){
  U(ell(p-vec3(0,-.34,0),vec3(2.75,.52,1.65)),1.);
  vec3 q=p-vec3(0,1.12,.35); q.yz*=R(.16); U(box(q,vec3(.56,1.0,.075),.07),8.); U(box(q-vec3(0,0,.065),vec3(.49,.92,.02),.05),17.); vec3 c=q-vec3(0,.12,.1);
  U(heart(c-vec3(0,.02,.03),.62,.3),6.); U(box(c-vec3(0,-.62,0),vec3(.32,.06,.03),.04),5.); U(box(c-vec3(0,-.8,0),vec3(.2,.05,.03),.04),5.); U(box(p-vec3(0,.14,.4),vec3(.5,.1,.28),.07),10.);
  vec3 a=p-vec3(-1.35,.12,.45); a.xz*=R(-.25); vec2 k=vec2(1e3,0); axo(k,a,2.,3.,0.); vec3 h=a-vec3(-.04,1.4,0); h.xy*=R(.14); party(k,h,9.); U(k.x,k.y);
  a=p-vec3(1.35,.12,.45); a.xz*=R(.25); k=vec2(1e3,0); axo(k,a,22.,23.,1.); h=a-vec3(.04,1.4,0); h.xy*=R(-.14); party(k,h,6.); U(k.x,k.y);
  balloon(o,p,vec3(-2.05,3.0,-.6),vec3(-1.7,.3,-.5),6.); balloon(o,p,vec3(-1.35,3.45,-.8),vec3(-1.7,.3,-.5),9.); balloon(o,p,vec3(2.0,3.1,-.6),vec3(1.75,.3,-.5),7.); balloon(o,p,vec3(1.32,3.6,-.85),vec3(1.75,.3,-.5),13.);
  if(p.y>1.7&&p.z<1.&&p.z>-3.&&abs(p.x)<3.8){ float m; float d=confetti(p,m); U(d,m); } else U(max(max(1.7-p.y,abs(p.x)-3.8),max(p.z-1.,-3.-p.z))+.06,5.);
  U(cloud((p-vec3(-5.4,1.6,-9.))/1.5)*1.5,19.); U(cloud((p-vec3(5.4,1.9,-10.))/1.6)*1.6,19.);
}
#elif SCENE==6 // plany
const vec3 CAM=vec3(.2,2.,7.),AT=vec3(.05,1.42,0); const vec3 SKY0=vec3(.98,.88,.70),SKY1=vec3(.45,.74,.90); const vec2 SUN=vec2(-.29,.29);
float land(vec2 p){ return length((p-vec2(0,0))*vec2(.7,1.05))-1.7; }
void scene(inout vec2 o,vec3 p){
  U(ell(p-vec3(0,-.34,0),vec3(2.45,.5,1.6)),1.);
  vec3 q=p-vec3(-.1,1.42,-.1); q.xz*=R(.2); q.yz*=R(.14); U(box(q,vec3(1.16,1.18,.1),.09),7.); U(box(q-vec3(0,-.08,.1),vec3(1.05,1.02,.03),.04),15.); U(box(q-vec3(0,.86,.12),vec3(1.06,.24,.04),.06),6.);
  for(int i=0;i<4;i++) { vec3 c=q-vec3(-.75+float(i)*.5,1.14,.02); U(length(vec2(length(c.yz)-.15,c.x))-.035,5.); }
  for(int y=0;y<3;y++) for(int x=0;x<4;x++){ vec3 c=q-vec3(-.75+float(x)*.5,.35-float(y)*.5,.14); int n=y*4+x; float m=n==5?9.:n<5?14.:n==7||n==10?13.:5.; U(box(c,vec3(.19,.19,.035),.07),m); if(n<5){ U(min(cap(c,vec3(-.08,.0,.05),vec3(-.02,-.07,.05),.025,.025),cap(c,vec3(-.02,-.07,.05),vec3(.1,.08,.05),.025,.025)),15.); } if(n==5) U(heart(c-vec3(0,0,.05),.2,.3),6.); }
  q=p-vec3(1.6,.95,.75); q.xy*=R(-.3); U(cyl(q,.66,.115,.03),9.); U(cyl(q-vec3(0,.72,0),.09,.12,.02),5.); U(cyl(q-vec3(0,.86,0),.09,.115,.05),6.); vec3 t=q-vec3(0,-.66,0); t.y=-t.y; U(cone(t,.32,.112),16.); U(cone(t-vec3(0,.22,0),.1,.036),8.);
  q=p-vec3(-1.62,.44,.95); U(cyl(q,.24,.24,.05),6.); U(max(ring(q-vec3(0,.23,0),.2,.05),0.),5.); vec3 g=q-vec3(0,.3,0); for(int i=0;i<5;i++){ float a=float(i)*1.257; U(min(cap(g,vec3(0),vec3(cos(a)*.16,.34,sin(a)*.16),.05,.1),cap(g,vec3(cos(a)*.16,.34,sin(a)*.16),vec3(cos(a)*.34,.52,sin(a)*.3),.1,.02)),14.); }
  U(cloud((p-vec3(-5.,3.2,-9.))/1.4)*1.4,19.); U(cloud((p-vec3(5.,4.,-10.))/1.5)*1.5,19.); U(ell(p-vec3(6.5,-.2,-12.),vec3(3.6,1.4,1.5)),14.);
}
#elif SCENE==7 // przerwa
const vec3 CAM=vec3(0,1.7,7.),AT=vec3(0,1.5,0); const vec3 SKY0=vec3(.98,.80,.86),SKY1=vec3(.52,.62,.92); const vec2 SUN=vec2(.29,.30);
float land(vec2 p){ return length((p-vec2(0,.2))*vec2(.95,1.2))-.98; }
void scene(inout vec2 o,vec3 p){
  U(ell(p-vec3(0,-.3,.1),vec3(1.45,.46,1.05)),1.);
  vec3 a=p-vec3(0,.12,.2); vec2 k=vec2(1e3,0); a/=1.12; axo(k,a,2.,3.,1.);
  vec3 g=vec3(abs(a.x),a.yz)-vec3(.33,1.03,.42); g.xz*=R(.45); g=g.xzy; float fr=ring(g,.185,.05); if(fr<k.x)k=vec2(fr,9.); fr=max(abs(ell(a-vec3(0,1.0,0),vec3(.67,.5,.53)))-.02,abs(a.y-1.05)-.045); if(fr<k.x&&a.z<.42)k=vec2(fr,7.); U(k.x*1.12,k.y);
  U(cap(p,vec3(.82,1.05,.42),vec3(1.02,1.5,.5),.03,.03),6.); vec3 w=p-vec3(1.09,1.7,.52); w=w.xzy; U(ring(w,.19,.035),6.);
  if(!noGlass){ U(length(p-vec3(1.75,2.55,.2))-.5,18.); U(length(p-vec3(-1.7,2.3,-.1))-.62,18.); U(length(p-vec3(-.75,3.35,-.5))-.38,18.); U(length(p-vec3(.72,3.25,-.2))-.26,18.); U(length(p-vec3(2.35,1.35,-.6))-.33,18.); U(length(p-vec3(-2.4,1.05,.3))-.28,18.); U(length(p-vec3(1.55,1.72,1.))-.17,18.); U(length(p-vec3(-1.25,1.35,1.1))-.15,18.); }
  vec3 q=p-vec3(-1.95,.06,1.3); U(ell(q,vec3(.62,.05,.5)),14.); for(int i=0;i<8;i++){ float an=float(i)*.785; vec3 c=q-vec3(0,.1,0); U(cap(c,vec3(0),vec3(cos(an)*.27,.14,sin(an)*.25),.05,.05),i%2==0?5.:3.); } U(length(q-vec3(0,.18,0))-.08,9.);
  q=p-vec3(1.9,.05,1.5); U(ell(q,vec3(.5,.045,.4)),14.);
  U(cloud((p-vec3(-5.,1.7,-9.))/1.5)*1.5,19.); U(cloud((p-vec3(5.4,1.3,-10.))/1.4)*1.4,19.); U(cloud((p-vec3(-2.4,5.2,-11.))/1.1)*1.1,19.);
}
#else // informacje
const vec3 CAM=vec3(0,1.75,7.),AT=vec3(0,1.38,0); const vec3 SKY0=vec3(1.,.74,.60),SKY1=vec3(.44,.60,.84); const vec2 SUN=vec2(-.22,.26);
float land(vec2 p){ return length((p-vec2(0,.05))*vec2(.68,1.05))-1.6; }
void scene(inout vec2 o,vec3 p){
  U(ell(p-vec3(0,-.34,0),vec3(2.4,.5,1.55)),1.);
  vec3 a=p-vec3(-.12,.12,.3); a.xz*=R(-.08); a/=1.42; vec2 k=vec2(1e3,0); axo(k,a,2.,3.,1.); vec3 f=a-vec3(.4,1.36,.18); for(int i=0;i<5;i++){ float an=float(i)*1.257; float c=length(f-vec3(cos(an)*.1,sin(an)*.1,0))-.075; if(c<k.x)k=vec2(c,5.); } float c=length(f-vec3(0,0,.05))-.06; if(c<k.x)k=vec2(c,9.); U(k.x*1.42,k.y);
  vec3 q=p-vec3(1.72,.62,.55); q.xz*=R(.3); q.yz*=R(.12); U(box(q,vec3(.42,.52,.09),.05),7.); U(box(q-vec3(.03,0,.0),vec3(.4,.48,.075),.02),15.); U(heart(q-vec3(0,.04,.11),.36,.25),6.);
  q=p-vec3(-1.75,.2,.9); U(ell(q,vec3(.36,.24,.3)),8.); U(ell(p-vec3(-2.1,.12,.6),vec3(.3,.2,.26)),20.);
  q=p-vec3(-1.85,.2,-.35); U(cap(q,vec3(0),vec3(-.05,.95,0),.05,.04),14.); U(cap(q,vec3(0,.35,0),vec3(.3,.7,.05),.07,.1),14.); for(int i=0;i<7;i++){ float an=float(i)*.898; U(ell(q-vec3(-.05+cos(an)*.2,1.15+sin(an)*.2,.02),vec3(.13,.13,.07)),9.); } U(length(q-vec3(-.05,1.15,.08))-.12,10.);
  U(cloud((p-vec3(5.,3.2,-9.))/1.4)*1.4,19.); U(cloud((p-vec3(-5.2,1.5,-10.))/1.5)*1.5,19.); U(cloud((p-vec3(1.,5.1,-11.))/1.1)*1.1,19.); U(ell(p-vec3(6.,-.3,-13.),vec3(3.6,1.6,1.5)),14.);
}
#endif
float waterY(vec2 p){ float a=smoothstep(-.1,1.2,land(p)); float h=.07*sin(p.x*1.1+p.y*1.6+1.)+.05*sin(p.x*2.3-p.y*1.2)+.03*sin(p.y*4.1+p.x*.8+2.); return h*mix(.35,1.,a)-.02; }
vec2 map(vec3 p){ vec2 o=vec2((p.y-waterY(p.xz))*.75,0.); scene(o,p); return o; }
vec3 normal(vec3 p,float e){ vec2 k=vec2(1,-1); return normalize(k.xyy*map(p+k.xyy*e).x+k.yyx*map(p+k.yyx*e).x+k.yxy*map(p+k.yxy*e).x+k.xxx*map(p+k.xxx*e).x); }
vec2 march(vec3 ro,vec3 rd,float mx,int n){ float t=.002; for(int i=0;i<n;i++){ vec2 r=map(ro+rd*t); if(r.x<.0006*(1.+t)) return vec2(t,r.y); t+=r.x*.92; if(t>mx) break; } return vec2(-1.,0.); }
vec3 sunDir(){ return normalize(vec3(-.55,.95,.75)); }
vec3 sky(vec3 rd,bool cam){ float y=max(rd.y,0.); vec3 c=mix(SKY0,SKY1,smoothstep(.0,.5,y)); c=mix(vec3(1.,.95,.86),c,smoothstep(-.02,.16,y)*.7+.3); if(cam){ float l=dot(c,vec3(.33)); c=max(mix(vec3(l),c,1.55),0.)*1.34; }
  vec2 s=vec2(rd.x/max(-rd.z,.05),rd.y/max(-rd.z,.05)); float d=rd.z<0.?length(s-SUN):9.; c+=vec3(1.,.78,.5)*.30*exp(-d*5.); c=mix(c,cam?vec3(2.6,2.25,1.5):vec3(1.35,1.24,.98),smoothstep(.082,.078,d)); return c; }
vec3 alb(float m,vec3 p,out float gloss){ gloss=.0; float n=noise(p*9.)*.5+noise(p*31.)*.25;
  if(m==0.){ gloss=.9; float l=land(p.xz); vec3 c=mix(vec3(.16,.66,.66),vec3(.03,.34,.44),smoothstep(0.,4.,l)); float w=waterY(p.xz); float f=smoothstep(.30,.12,abs(l-.10-.07*sin(p.x*7.+p.z*3.)-.04*noise(p*5.))) ; f=max(f,smoothstep(.035,.0,abs(l-.62-.1*sin(p.x*3.4+p.z*2.)-.06*sin(p.x*9.)))*.85); f=max(f,smoothstep(.095,.13,w+.012*sin(p.x*17.+p.z*9.))*smoothstep(.8,1.6,l)); if(f>.5) gloss=.05; return mix(c,vec3(.96,.93,.86),clamp(f,0.,1.)); }
  if(m==1.) return vec3(.94,.78,.54)*(.86+.22*n); if(m==2.||m==22.) return m==2.?vec3(.97,.56,.60):vec3(.52,.76,.94); if(m==3.) return vec3(.90,.22,.34); if(m==23.) return vec3(.20,.42,.80);
  if(m==4.){ gloss=.6; return vec3(.03,.035,.07);} if(m==5.) return vec3(.95,.90,.80); if(m==6.){ gloss=.1; return vec3(.93,.27,.24);} if(m==7.) return vec3(.11,.55,.57); if(m==8.) return vec3(.075,.11,.25); if(m==9.) return vec3(.98,.68,.18);
  if(m==10.) return vec3(.62,.34,.19)*(.85+.25*noise(p*vec3(14.,2.5,14.))); if(m==16.) return vec3(.82,.55,.33)*(.88+.2*noise(p*vec3(14.,2.5,14.))); if(m==11.) return vec3(.76,.52,.32)*(.7+.5*noise(p*24.));
  if(m==13.) return vec3(.63,.50,.88); if(m==14.) return vec3(.27,.58,.36); if(m==15.) return vec3(.97,.92,.80); if(m==17.){ gloss=.25; return vec3(.50,.84,.84);} if(m==19.) return vec3(.97,.91,.86); if(m==20.) return vec3(.42,.45,.60); if(m==21.){ gloss=.35; return vec3(.97,.93,.91);} return vec3(.8); }
/** Rumieńce, uśmiech i jaśniejszy brzuszek na skórze aksolotla. Miejsce liczymy tak samo jak w scenie. */
vec3 skinAt(vec3 c,vec3 p,float m){ vec3 a=p; 
#if SCENE==1
  a=p-vec3(1.28,.16,.75); a.xz*=R(.28); a/=1.02;
#elif SCENE==5
  if(m==2.){ a=p-vec3(-1.35,.12,.45); a.xz*=R(-.25);} else { a=p-vec3(1.35,.12,.45); a.xz*=R(.25);}
#elif SCENE==7
  a=(p-vec3(0,.12,.2))/1.12;
#elif SCENE==8
  a=p-vec3(-.12,.12,.3); a.xz*=R(-.08); a/=1.42;
#endif
  if(a.z<.05) return c; vec2 q=vec2(abs(a.x),a.y); vec3 blush=m==2.?vec3(.93,.30,.38):vec3(.95,.50,.62);
  c=mix(c,blush,.75*smoothstep(.115,.05,length((q-vec2(.45,.87))*vec2(.8,1.15)))); c=mix(c,vec3(1.,.86,.80),.7*smoothstep(.30,.2,length((a.xy-vec2(0,.36))*vec2(1.1,.85)))*step(.12,a.z));
  vec2 s=a.xy-vec2(0,.955); float arc=abs(length(s)-.13); if(s.y<-.055&&arc<.017) c=vec3(.35,.07,.13); return c; }
vec3 trace(vec3 ro,vec3 rd){ vec3 col=vec3(0),th=vec3(1); noGlass=false; bool cam=true;
  for(int b=0;b<5;b++){ vec2 h=march(ro,rd,46.,b==0?230:110); if(h.x<0.){ col+=th*sky(rd,cam); break; }
    vec3 p=ro+rd*h.x; float m=h.y; vec3 n=normal(p,m==0.?.004:.0012*(1.+h.x*.2)); 
    if(m==12.||m==18.){ float f=.04+.96*pow(1.-abs(dot(n,rd)),m==18.?3.:4.); vec3 tint=m==18.?.5+.5*cos(6.28*(vec3(.0,.33,.67)+abs(dot(n,rd))*1.6+p.y*.35)):vec3(1.);
      if(rnd()<clamp(f*1.1+(m==12.?.05:.02),0.,1.)){ th*=mix(vec3(1.),tint*1.4,m==18.?.75:0.); rd=reflect(rd,n); ro=p+n*.004*sign(dot(n,rd)); cam=false; vec3 hv=normalize(sunDir()); if(dot(rd,hv)>.97) col+=th*6.; } else { th*=m==12.?mix(vec3(.84,.98,.94),vec3(.16,.55,.52),pow(1.-abs(dot(n,rd)),1.7)):vec3(.99); noGlass=true; ro=p+rd*.004; } continue; }
    float g; vec3 c=alb(m,p,g); if(m==2.||m==22.) c=skinAt(c,p,m);
    if(m!=0.&&m!=4.&&m!=17.){ float e=.03; vec3 bp=vec3(noise(p*26.),noise(p*26.+9.),noise(p*26.+19.))-.5; n=normalize(n+bp*.10); }
    float fr=g*(.035+.965*pow(1.-max(dot(n,-rd),0.),5.)); if(m==0.) fr=min(fr*1.15,.85); 
    if(rnd()<fr){ rd=reflect(rd,n); if(rd.y<.01&&m==0.) rd.y=abs(rd.y)+.01; rd=normalize(rd+(vec3(rnd(),rnd(),rnd())-.5)*(m==0.?.05:.12)); ro=p+n*.004; cam=false; continue; }
    th*=pow(c,vec3(1.15)); if(m==4.||m==6.||m==21.||m==0.){ vec3 hv=normalize(sunDir()-rd); col+=th*0.+vec3(1.,.95,.85)*pow(max(dot(n,hv),0.),m==0.?260.:m==6.?40.:180.)*(m==6.?.05:m==0.?.35:.8)*(b==0?1.:0.); }
    vec3 l=normalize(sunDir()+(vec3(rnd(),rnd(),rnd())-.5)*.32); float nl=dot(n,l); if(nl>0.){ bool was=noGlass; noGlass=true; vec2 s=march(p+n*.006,l,14.,70); noGlass=was; if(s.x<0.) col+=th*vec3(1.42,1.22,.98)*nl; }
    float back=max(dot(n,normalize(vec3(SUN.x,.35,-1.))),0.); col+=th*SKY0*back*.16;
    float u=rnd()*2.-1.,a=rnd()*2.*PI; rd=normalize(n+vec3(sqrt(1.-u*u)*vec2(cos(a),sin(a)),u)*.999); ro=p+n*.005; cam=false; th*=.92; if(b>1){ float q=max(th.x,max(th.y,th.z)); if(rnd()>q) break; th/=max(q,.05); } }
  return min(col,vec3(6.)); }
void main(){ ivec2 px=ivec2(gl_FragCoord.xy); seed=uint(px.x)*1973u+uint(px.y)*9277u+uint(frame)*26699u+1u; rnd();rnd();
  vec2 j=vec2(rnd(),rnd())+vec2(rnd(),rnd())-1.; vec2 uv=(gl_FragCoord.xy+j*.7-.5*res)/res.y; vec3 f=normalize(AT-CAM),r=normalize(cross(f,vec3(0,1,0))),u=cross(r,f);
  vec3 rd=normalize(f*(SCENE==6||SCENE==7?1.52:SCENE==4?1.62:1.36)+r*uv.x+u*uv.y); float fd=length(AT-CAM)-.5; vec3 fp=CAM+rd*fd/dot(rd,f); float a=rnd()*6.283,q=sqrt(rnd())*.045; vec3 ro=CAM+(r*cos(a)+u*sin(a))*q; rd=normalize(fp-ro);
  outColor=vec4(texelFetch(prev,px,0).rgb+trace(ro,rd),1.); }
