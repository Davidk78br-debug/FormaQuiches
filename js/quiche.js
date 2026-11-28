/*
 * Fôrma Quicharia: a quiche renderizada em WebGL.
 *
 * Cena feita com raymarching de campos de distância: casca de massa canelada,
 * creme de ovos com gratinado, recheio procedural e uma fatia já cortada,
 * mostrando o creme por dentro. Luz principal pela esquerda, sombra suave
 * projetada no fundo transparente.
 *
 * O tremor segue o modelo da versão anterior: impulsos amortecidos, mais
 * fortes no centro e nulos na borda de massa.
 *
 * API: const q = FormaQuiche.criar(canvas, { aoPrimeiroQuadro })
 *      q.sabor('lorraine')  q.balancar(amp, dx, dy)  q.redesenhar()
 * Retorna null quando o navegador não oferece WebGL.
 */
(function () {
  'use strict';

  var VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';

  var FRAG = [
    '#extension GL_OES_standard_derivatives : enable',
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',

    'uniform vec2 uRes;',
    'uniform vec4 uImp[4];',
    'uniform vec4 uA[10];',
    'uniform vec4 uB[10];',
    'uniform float uMix;',
    'uniform vec4 uSombra;',
    'uniform vec4 uCorte;',
    'uniform vec4 uCam;',

    '#define PI 3.14159265',
    '#define TAU 6.28318531',
    'const float RIN = 0.905;',
    'const float HC = 0.205;',
    'const float HR = 0.236;',
    'const float BASE = 0.046;',
    'const float NFL = 30.0;',
    'const float ZMAX = 0.272;',
    'const vec3 LUZ = vec3(-0.6273, 0.3178, 0.7109);',
    'const vec3 PREENCHE = vec3(0.6767, -0.6301, 0.3804);',

    /* ---------- ruído ---------- */
    'float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}',
    'vec4 h42(vec2 p){vec4 q=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099));q+=dot(q,q.wzxy+33.33);return fract((q.xxyz+q.yzzw)*q.zywx);}',
    'float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}',
    'float rn(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);',
    '  return mix(mix(h12(i),h12(i+vec2(1,0)),u.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),u.x),u.y);}',
    'float rn3(vec3 p){vec3 i=floor(p),f=fract(p);vec3 u=f*f*(3.-2.*f);',
    '  float a=mix(mix(h13(i),h13(i+vec3(1,0,0)),u.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),u.x),u.y);',
    '  float b=mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),u.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),u.x),u.y);',
    '  return mix(a,b,u.z);}',
    'float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*rn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s/.9375;}',
    'float fbm3(vec3 p){float s=0.,a=.5;for(int i=0;i<3;i++){s+=a*rn3(p);p=p*2.07+5.3;a*=.5;}return s/.875;}',

    /* ---------- forma ---------- */
    'float canelado(float th){return abs(cos(th*NFL*.5));}',
    'float raioFora(float th,float z){float c=canelado(th);',
    '  return .954+.026*(2.*c-c*c)+.006*z-.022*(1.-smoothstep(0.,.055,z));}',

    'vec3 tremor(vec2 xy,float r){',
    '  float x=clamp(r/RIN,0.,1.);float w=cos(x*PI*.5);w*=w;',
    '  vec2 o=vec2(0.);float dz=0.;',
    '  for(int i=0;i<4;i++){vec4 m=uImp[i];float s=m.z*sin(m.w-1.4*r)*w;o+=m.xy*s;dz+=s*dot(m.xy,xy);}',
    '  return vec3(o*.62,dz*.55);}',

    'float alturaCreme(vec2 q,float r){',
    '  float h=HC+.011*(1.-r*r);',
    '  h+=(rn(q*2.4+4.)-.5)*.015+(rn(q*6.1+9.)-.5)*.006;',
    '  h+=.008*smoothstep(RIN-.17,RIN-.02,r);',
    '  return h;}',

    'float alturaBorda(vec2 xy,float r,float ro){',
    '  vec2 d=xy/max(r,1e-4);',
    '  float e=(rn(d*4.5+11.)-.5)*.018+(rn(d*14.+2.)-.5)*.006;',
    '  float x=clamp((r-RIN)/max(ro-RIN,.01),0.,1.);',
    '  return HR+e-.03*x*x*x-.008*(1.-x)*(1.-x);}',

    'float topo(vec2 xy,float r,float ro,vec3 j){',
    '  float k=smoothstep(RIN-.02,RIN+.014,r);float h=0.;',
    '  if(k<1.)h=alturaCreme(xy-j.xy,r)+j.z;',
    '  if(k>0.)h=mix(h,alturaBorda(xy,r,ro),k);',
    '  return h;}',

    'float distCorte(vec3 p){',
    '  float d=max(dot(p.xy,uCorte.xy),dot(p.xy,uCorte.zw));',
    '  if(abs(d)<.03){float ru=smoothstep(RIN-.03,RIN+.01,length(p.xy))+step(p.z,BASE+.004);',
    '    d+=(rn3(p*46.)-.5)*(.0035+.006*clamp(ru,0.,1.));}',
    '  return d;}',

    'float mapa(vec3 p){',
    '  float r=length(p.xy);float th=atan(p.y,p.x);',
    '  float ro=raioFora(th,p.z);',
    '  vec3 j=tremor(p.xy,r);',
    '  float d=max((r-ro)*.82,(p.z-topo(p.xy,r,ro,j))*.58);',
    '  d=max(d,-p.z);',
    '  d=max(d,-distCorte(p));',
    '  return d;}',

    'vec3 normal(vec3 p){const vec2 k=vec2(1.,-1.);float e=.0011;',
    '  return normalize(k.xyy*mapa(p+k.xyy*e)+k.yyx*mapa(p+k.yyx*e)+k.yxy*mapa(p+k.yxy*e)+k.xxx*mapa(p+k.xxx*e));}',

    'vec2 limites(vec3 ro,vec3 rd){',
    '  float R=.995;float a=dot(rd.xy,rd.xy),b=dot(ro.xy,rd.xy),c=dot(ro.xy,ro.xy)-R*R;',
    '  float h=b*b-a*c;if(h<0.)return vec2(-1.);h=sqrt(h);',
    '  float tn=(-b-h)/a,tf=(-b+h)/a;',
    '  float z0=-ro.z/rd.z,z1=(ZMAX-ro.z)/rd.z;',
    '  float t0=max(tn,min(z0,z1)),t1=min(tf,max(z0,z1));',
    '  return t0<t1?vec2(t0,t1):vec2(-1.);}',

    'float sombraSuave(vec3 ro,vec3 rd){',
    '  float res=1.,t=.004;',
    '  for(int i=0;i<28;i++){float h=mapa(ro+rd*t);res=min(res,9.*h/t);t+=clamp(h,.006,.09);',
    '    if(res<.003||t>2.2)break;}',
    '  return clamp(res,0.,1.);}',

    'float oclusao(vec3 p,vec3 n){float o=0.,s=1.;',
    '  for(int i=1;i<=5;i++){float h=.006*float(i*i);o+=(h-mapa(p+n*h))*s;s*=.6;}',
    '  return clamp(1.-o*9.,0.,1.);}',

    /* ---------- ingredientes ---------- */
    'vec2 forma(float tp,vec2 l,float rnd,float corte){',
    '  float r=length(l);float a=atan(l.y,l.x);',
    '  if(tp<1.5){',          // anel de alho poró
    '    if(corte>.5){float d=max(abs(r-.7)-.11,-l.x-.25);return vec2(d,smoothstep(.62,.8,r));}',
    '    float rr=length(l*vec2(1.,1.12))*(1.+.06*sin(a*3.+rnd*9.));',
    '    float d=abs(rr-.66)-.26;',
    '    d=max(d,-(sin(a+rnd*6.)+.35+.6*rnd)*.45*step(.3,rnd));',
    '    float t=max(smoothstep(.78,.94,rr)*.9,.22*smoothstep(.6,1.,.5+.5*cos(rr*24.)));',
    '    return vec2(d,t);}',
    '  if(tp<2.5){',          // cubo
    '    vec2 b=abs(l)-vec2(.62,.42+.2*rnd);',
    '    float d=length(max(b,0.))+min(max(b.x,b.y),0.)-.18+.16*(rn(l*2.2+rnd*17.)-.5);',
    '    float t=smoothstep(-.12,.2,l.y+.22*sin(l.x*5.+rnd*6.)-.15);',
    '    return vec2(d,t);}',
    '  if(tp<3.5){',          // migalha
    '    vec2 dr=l/max(r,1e-3);float rad=.5+.46*rn(dr*1.9+rnd*11.)+.1*rn(dr*5.+rnd*5.);',
    '    float t=smoothstep(.07,0.,abs(rn(l*2.4+rnd*13.)-.5))*.8+.25*rn(l*5.+rnd*3.);',
    '    return vec2(r-rad,t);}',
    '  if(tp<4.5){',          // folha
    '    float x=clamp(l.x,-1.,1.);float w=.44*sqrt(max(0.,1.-x*x))*(1.+.12*sin(x*9.+rnd*5.));',
    '    float d=max(abs(l.y)-w,abs(l.x)-1.)*.8;',
    '    float t=1.-smoothstep(0.,.07,abs(l.y-.04*sin(l.x*3.)))*1.;',
    '    t=max(t*step(abs(l.x),.86),.35*smoothstep(.3,.9,abs(l.y)/max(w,.01)));',
    '    return vec2(d,t);}',
    '  if(tp<5.5){',          // lasca
    '    float d=length(l/vec2(1.,.34))-1.;return vec2(d*.34,step(.5,rnd));}',
    '  if(tp<6.5){',          // fatia de cogumelo
    '    l.y+=.12;float dc=max((length(l/vec2(1.,.72))-1.)*.72,-(l.y+.04));',
    '    vec2 q=l-vec2(0.,-.3);vec2 b=abs(q)-vec2(.27,.27);',
    '    float ds=length(max(b,0.))+min(max(b.x,b.y),0.)-.05;',
    '    float d=min(dc,ds);',
    '    float pele=smoothstep(-.12,-.045,dc)*step(-.02,l.y);',
    '    float lam=smoothstep(.05,0.,abs(l.y+.03))*step(abs(l.x),.9)*.75;',
    '    return vec2(d,max(pele,lam));}',
    '  float d=max(abs(r-.7)-.13,-l.x-.3);',   // lâmina de cebola
    '  return vec2(d,smoothstep(.6,.84,r));}',

    'vec4 camada(vec2 q,vec4 a,vec4 b,vec4 c,float px,float corte,inout float hh){',
    '  if(a.x<.5)return vec4(0.);',
    '  vec2 g=q*a.y+a.w*17.;vec2 id=floor(g);vec2 f=fract(g);vec2 o=step(.5,f)-1.;',
    '  float bd=1e3,bt=0.,br=0.;',
    '  for(int j=0;j<2;j++)for(int i=0;i<2;i++){',
    '    vec2 cel=id+o+vec2(float(i),float(j));vec4 h=h42(cel+a.w*31.7);',
    '    if(h.w>a.z*(.45+1.1*rn(cel/a.y*2.2+a.w*3.)))continue;',
    '    vec2 l=g-(cel+.25+.5*h.xy);',
    '    float an=h.z*TAU;float cs=cos(an),sn=sin(an);l=mat2(cs,-sn,sn,cs)*l;',
    '    float sz=b.w*(.66+.62*fract(h.z*7.13));',
    '    vec2 st=forma(a.x,l/sz,h.y,corte);float d=st.x*sz;',
    '    if(d<bd){bd=d;bt=st.y;br=h.x;}}',
    '  float aw=px*a.y+(corte>.5?.012:.03);',
    '  float m=1.-smoothstep(-aw,aw,bd);',
    '  if(corte<.5)m*=smoothstep(.12,.42,rn(q*13.+a.w*5.)*.7+rn(q*37.)*.3);',
    '  vec3 cor=mix(b.rgb,c.rgb,clamp(bt,0.,1.))*(.86+.26*br);',
    '  if(corte<.5)cor*=mix(1.,.72,smoothstep(-.1,0.,bd)*step(.004,c.w));',
    '  hh=max(hh,m*c.w*smoothstep(0.,-.14,bd));',
    '  return vec4(cor,m*(corte>.5?1.:mix(.55,1.,smoothstep(.1,.35,br))));}',

    'void recheio(vec2 q,float px,float corte,vec4 F0,vec4 F1,vec4 F2,vec4 F3,vec4 F4,vec4 F5,vec4 F6,vec4 F7,vec4 F8,inout vec3 cor,inout float hh){',
    '  vec2 s=corte>.5?vec2(1.35,.65):vec2(1.,1.);',
    '  vec4 L;',
    '  L=camada(q,F0*vec4(1.,s.x,s.y,1.),F1,F2,px*s.x,corte,hh);cor=mix(cor,L.rgb,L.a);',
    '  L=camada(q,F3*vec4(1.,s.x,s.y,1.),F4,F5,px*s.x,corte,hh);cor=mix(cor,L.rgb,L.a);',
    '  L=camada(q,F6*vec4(1.,s.x,s.y,1.),F7,F8,px*s.x,corte,hh);cor=mix(cor,L.rgb,L.a);}',

    'vec3 lin(vec3 c){return c*c*(c*.305306+.682171)+c*.012523;}',

    /* tom do creme assado na superfície */
    'vec3 creme(vec2 q,float r,vec3 tint,float grat,out float hh){',
    '  vec2 w=q+.18*vec2(fbm(q*3.+1.7),fbm(q*3.+8.3));',
    '  float relevo=rn(q*2.4+4.);',
    '  float n1=fbm(w*2.6+tint.g*9.);float n2=fbm(w*8.+5.);float n3=rn(q*34.);',
    '  float borda=smoothstep(RIN-.3,RIN-.02,r);',
    '  vec3 claro=lin(vec3(.93,.81,.52));vec3 ouro=lin(vec3(.88,.66,.31));vec3 tost=lin(vec3(.70,.43,.16));vec3 esc=lin(vec3(.43,.24,.09));',
    '  vec3 c=mix(claro,ouro,smoothstep(.3,.8,n1*.6+n2*.25+relevo*.15))*tint;',
    '  float tb=smoothstep(.42,.8,n1*.38+n2*.3+relevo*.22+n3*.06+borda*.26+grat*.1);',
    '  c=mix(c,tost,tb*(.62+.33*grat));',
    '  c=mix(c,esc,smoothstep(.72,.95,tb*.6+n2*.4)*.45*(.4+.6*grat));',
    '  vec2 g=q*24.;vec2 id=floor(g),f=fract(g);float f1=8.;',
    '  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 o=vec2(float(i),float(j));vec4 hb=h42(id+o);vec2 pp=o+hb.xy*.8+.1-f;',
    '    f1=min(f1,length(pp)/(.35+.4*hb.z));}',
    '  float bolha=(1.-smoothstep(.55,.95,f1))*grat*smoothstep(.35,.7,n2);',
    '  c=mix(c,tost*.9,bolha*(1.-smoothstep(.0,.6,f1))*.36);',
    '  c=mix(c,esc,smoothstep(.9,.985,rn(q*55.+2.))*.5);',
    '  hh=tb*.0022+bolha*.0016+n3*.0006+n2*.002;',
    '  return c;}',

    'vec3 massa(vec3 p,float r,float th,float expo,out float hh){',
    '  float n1=fbm3(p*vec3(11.,11.,16.));float n2=rn3(p*vec3(70.,70.,40.));float n3=rn3(p*160.);',
    '  vec3 palida=lin(vec3(.93,.77,.52));vec3 dour=lin(vec3(.84,.58,.29));vec3 marr=lin(vec3(.64,.37,.15));vec3 esc=lin(vec3(.40,.21,.08));',
    '  float cr=canelado(th);',
    '  float b=.18+.55*expo+.18*cr+.32*(n1-.5)+.08*(n2-.5);',
    '  vec3 c=mix(palida,dour,smoothstep(.05,.55,b));',
    '  c=mix(c,marr,smoothstep(.5,.92,b));',
    '  c=mix(c,esc,smoothstep(.86,1.1,b+n3*.12)*.8);',
    '  c*=.92+.16*n3;',
    '  hh=n2*.0035+n3*.0012+n1*.004;',
    '  return c;}',

    'vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}',

    'void main(){',
    '  vec2 uv=(gl_FragCoord.xy-.5*uRes)/uRes.y;',
    '  uv.y+=uCam.y;',
    '  float el=uCam.z;vec3 alvo=vec3(0.,.035,.1);',
    '  vec3 ro=alvo+uCam.w*vec3(0.,-cos(el),sin(el));',
    '  vec3 fw=normalize(alvo-ro);vec3 rt=normalize(cross(fw,vec3(0.,0.,1.)));vec3 up=cross(rt,fw);',
    '  vec3 rd=normalize(fw+(uv.x*rt+uv.y*up)*2.*uCam.x);',
    '  float pxw=uCam.w*2.*uCam.x/uRes.y;',

    '  vec2 bd=limites(ro,rd);',
    '  float t=0.,acerto=0.;',
    '  if(bd.x>0.){t=bd.x;',
    '    for(int i=0;i<120;i++){float d=mapa(ro+rd*t);if(d<.00022*t){acerto=1.;break;}t+=d;if(t>bd.y)break;}}',

    '  vec3 P;vec3 n=vec3(0.,0.,1.);vec3 alb=vec3(0.);float hh=0.,mat=-1.;',
    '  float brilho=0.,dureza=8.,envolve=0.,sss=0.;',
    '  if(acerto>.5){',
    '    P=ro+rd*t;n=normal(P);',
    '    float r=length(P.xy);float th=atan(P.y,P.x);float ro2=raioFora(th,P.z);',
    '    vec3 j=tremor(P.xy,r);',
    '    float dc=(r-ro2)*.82;float dt=(P.z-topo(P.xy,r,ro2,j))*.58;float dx=-distCorte(P);',
    '    float px=pxw*1.4/max(.3,dot(n,-rd));',
    '    float k=uMix;',
    '    if(dx>max(dc,dt)-.0008){',
    /* face do corte */
    '      vec2 dirU=dot(P.xy,uCorte.xy)>dot(P.xy,uCorte.zw)?vec2(uCorte.y,-uCorte.x):vec2(-uCorte.w,uCorte.z);',
    '      float u=abs(dot(P.xy,dirU));',
    '      float topoLocal=topo(P.xy,r,ro2,j);',
    '      float ehMassa=max(smoothstep(RIN-.012,RIN+.004,r),1.-smoothstep(BASE-.004,BASE+.004,P.z+(rn(vec2(u*40.,1.))-.5)*.008));',
    '      vec2 qc=vec2(u,P.z*1.7)+vec2(3.1,7.7);',
    '      vec3 cc=lin(vec3(.97,.85,.52));',
    '      vec4 T0=mix(uA[0],uB[0],k);',
    '      cc*=mix(vec3(1.),T0.rgb,.6);',
    '      cc*=.95+.08*fbm(qc*7.);',
    '      float hc=0.;',
    '      if(k<.999)recheio(qc,px,1.,uA[1],uA[2],uA[3],uA[4],uA[5],uA[6],uA[7],uA[8],uA[9],cc,hc);',
    '      if(k>.001){vec3 cb=cc;float hb=0.;recheio(qc,px,1.,uB[1],uB[2],uB[3],uB[4],uB[5],uB[6],uB[7],uB[8],uB[9],cb,hb);cc=mix(cc,cb,k);}',
    '      float poro=rn(qc*48.);cc*=1.-.18*smoothstep(.82,.95,poro);',
    '      float pele=smoothstep(.016,.004,topoLocal-P.z);',
    '      cc=mix(cc,lin(vec3(.78,.55,.26)),pele*.75);',
    '      float sh2=0.;vec3 cm=massa(P*vec3(1.,1.,.6),r,th,.15,sh2);',
    '      vec3 miolo=lin(vec3(.9,.7,.42))*(.86+.2*rn(vec2(u*90.,P.z*240.)));',
    '      float casca=max(smoothstep(.014,.0,ro2-r),smoothstep(.012,.0,P.z));float junta=smoothstep(.006,0.,abs(P.z-BASE))*(1.-smoothstep(RIN-.02,RIN,r));',
    '      vec3 cmassa=mix(miolo,cm,casca*.85);',
    '      alb=mix(cc,cmassa,ehMassa);alb*=1.-.25*junta;',
    '      hh=mix(hc*.4+poro*.0006,rn(vec2(u*120.,P.z*300.))*.0016,ehMassa);',
    '      brilho=mix(.22,.04,ehMassa);dureza=mix(26.,8.,ehMassa);envolve=mix(.35,.1,ehMassa);sss=mix(.35,0.,ehMassa);mat=2.;',
    '    } else if(dt>dc&&r<RIN-.006){',
    /* topo do creme */
    '      vec2 q=P.xy-j.xy;',
    '      vec4 T=mix(uA[0],uB[0],k);',
    '      float hc=0.;vec3 c=creme(q,r,T.rgb,T.a,hc);',
    '      float hr=0.;vec3 ca=c;',
    '      if(k<.999)recheio(q,px,0.,uA[1],uA[2],uA[3],uA[4],uA[5],uA[6],uA[7],uA[8],uA[9],ca,hr);',
    '      if(k>.001){float dis=smoothstep(k*1.25-.25,k*1.25,rn(q*5.)*.75+.25*rn(q*23.));',
    '        vec3 cb=c;float hb=0.;recheio(q,px,0.,uB[1],uB[2],uB[3],uB[4],uB[5],uB[6],uB[7],uB[8],uB[9],cb,hb);',
    '        ca=mix(cb,ca,dis);hr=mix(hb,hr,dis);}',
    '      float pel=smoothstep(.4,.8,rn(q*22.+3.));',
    '      vec3 ct=mix(ca,c,.08+.16*pel);ct=mix(ct,ct*lin(vec3(.86,.7,.5)),hr*120.*(.3+.7*pel));',
    '      float bord=smoothstep(RIN-.08,RIN-.008,r);',
    '      ct=mix(ct,lin(vec3(.7,.43,.17)),bord*.45);',
    '      alb=ct;hh=hc+hr*.55;',
    '      brilho=.32;dureza=38.;envolve=.4;sss=.45;mat=0.;',
    '    } else {',
    /* massa */
    '      float expo=clamp(smoothstep(.05,HR,P.z)*.75+smoothstep(.4,1.,n.z)*.45,0.,1.2);',
    '      alb=massa(P,r,th,expo,hh);',
    '      float vale=1.-canelado(th);alb*=1.-.22*vale*vale*(1.-n.z);',
    '      brilho=.07;dureza=10.;envolve=.12;mat=1.;',
    '    }',
    '  } else {',
    '    t=-ro.z/rd.z;P=ro+rd*t;P.z=0.;',
    '  }',

    /* relevo fino, fora de qualquer desvio para as derivadas serem válidas */
    '  vec3 dpx=dFdx(P),dpy=dFdy(P);float dhx=dFdx(hh),dhy=dFdy(hh);',
    '  vec3 r1=cross(dpy,n),r2=cross(n,dpx);float det=dot(dpx,r1);',
    '  vec3 grad=sign(det)*(dhx*r1+dhy*r2);',
    '  vec3 nb=normalize(abs(det)*n-grad);',
    '  if(length(dpx)+length(dpy)>pxw*8.||abs(det)<1e-12)nb=n;',
    '  if(acerto<.5)nb=n;',

    '  vec4 saida;',
    '  if(acerto>.5){',
    '    float som=sombraSuave(P+n*.003,LUZ);',
    '    float oc=oclusao(P,n);',
    '    float dif=clamp((dot(nb,LUZ)+envolve)/(1.+envolve),0.,1.);',
    '    vec3 H=normalize(LUZ-rd);',
    '    float fr=.04+.96*pow(1.-clamp(dot(nb,-rd),0.,1.),5.);',
    '    float esp=(pow(clamp(dot(nb,H),0.,1.),dureza)+.18*pow(clamp(dot(nb,H),0.,1.),dureza*.2))*brilho*(.35+fr);',
    '    vec3 L2=vec3(-.2,.85,.49);vec3 H2=normalize(L2-rd);',
    '    float esp2=pow(clamp(dot(nb,H2),0.,1.),dureza*2.2)*brilho*.55;',
    '    vec3 chave=vec3(1.,.93,.82)*2.55;',
    '    vec3 enche=vec3(.82,.88,1.)*.62;',
    '    vec3 ceu=vec3(1.,.96,.9)*.42;',
    '    vec3 c=alb*(chave*dif*som+enche*clamp(dot(nb,PREENCHE)*.5+.5,0.,1.)*oc*.8+ceu*(.55+.45*nb.z)*oc);',
    '    c+=alb*vec3(1.,.55,.2)*sss*chave*.16*(1.-dif)*som;',
    '    c+=chave*esp*som+vec3(1.,.95,.88)*1.6*esp2;',
    '    c=aces(c*.66);',
    '    c=pow(c,vec3(1./2.2));',
    '    saida=vec4(c,1.);',
    '  } else {',
    '    float som=1.;',
    '    vec2 b2=limites(P+LUZ*.001,LUZ);',
    '    if(b2.x>-.5)som=sombraSuave(P+vec3(0.,0.,.002),LUZ);',
    '    float rr=length(P.xy);',
    '    float contato=exp(-max(mapa(vec3(P.xy,.012)),0.)*28.);',
    '    float a=max((1.-som)*.62,contato*.7);',
    '    vec2 sc=gl_FragCoord.xy/uRes;',
    '    float borda=smoothstep(0.,.08,sc.x)*smoothstep(1.,.92,sc.x)*smoothstep(0.,.08,sc.y)*smoothstep(1.,.92,sc.y);',
    '    a*=uSombra.a*borda;',
    '    saida=vec4(uSombra.rgb*a,a);',
    '  }',
    '  gl_FragColor=saida;',
    '}'
  ].join('\n');

  /* ---------- Sabores: camadas de recheio ---------- */
  var TIPO = { anel: 1, cubo: 2, migalha: 3, folha: 4, lasca: 5, cogumelo: 6, cebola: 7 };

  function hexRgb(h) {
    var n = parseInt(h.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  function linear(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function lrgb(h) { return hexRgb(h).map(linear); }

  var RECEITAS = {
    'alho-poro': { tom: [1.0, 0.97, 0.88], gratinado: 1.0, camadas: [
      { tipo: 'anel', escala: 5.4, densidade: 0.46, semente: 1.3, cor: '#B9BB74', cor2: '#748636', tam: 0.33, alt: 0.0035 },
      { tipo: 'cebola', escala: 7.5, densidade: 0.34, semente: 2.7, cor: '#A9B562', cor2: '#7C8C3A', tam: 0.36, alt: 0.0025 }
    ] },
    'lorraine': { tom: [1.0, 0.95, 0.85], gratinado: 0.55, camadas: [
      { tipo: 'cebola', escala: 6.6, densidade: 0.3, semente: 3.3, cor: '#E3C788', cor2: '#C49A58', tam: 0.4, alt: 0.0018 },
      { tipo: 'cubo', escala: 6.8, densidade: 0.62, semente: 4.1, cor: '#7E4330', cor2: '#D9AE8A', tam: 0.35, alt: 0.0075 },
      { tipo: 'lasca', escala: 27, densidade: 0.26, semente: 5.9, cor: '#6E4123', cor2: '#4E2E18', tam: 0.26, alt: 0 }
    ] },
    'cogumelos': { tom: [1.0, 0.95, 0.86], gratinado: 0.65, camadas: [
      { tipo: 'cogumelo', escala: 4.9, densidade: 0.64, semente: 6.2, cor: '#9E7E5C', cor2: '#563A23', tam: 0.4, alt: 0.005 },
      { tipo: 'lasca', escala: 29, densidade: 0.42, semente: 7.7, cor: '#66733A', cor2: '#4A5527', tam: 0.3, alt: 0.0006 }
    ] },
    'abobora': { tom: [1.03, 0.93, 0.78], gratinado: 0.3, camadas: [
      { tipo: 'cubo', escala: 6.4, densidade: 0.6, semente: 8.4, cor: '#D37A26', cor2: '#EAA94C', tam: 0.36, alt: 0.0065 },
      { tipo: 'migalha', escala: 7.6, densidade: 0.4, semente: 9.1, cor: '#EEE3C4', cor2: '#8A9688', tam: 0.36, alt: 0.0045 },
      { tipo: 'folha', escala: 3.1, densidade: 0.24, semente: 10.6, cor: '#89916A', cor2: '#C6CAA2', tam: 0.42, alt: 0.002 }
    ] },
    'espinafre': { tom: [0.95, 0.97, 0.84], gratinado: 0.25, camadas: [
      { tipo: 'migalha', escala: 8.2, densidade: 0.82, semente: 11.2, cor: '#2C3A16', cor2: '#4A5A24', tam: 0.38, alt: 0.003 },
      { tipo: 'migalha', escala: 5.2, densidade: 0.4, semente: 12.8, cor: '#F7F1DF', cor2: '#E8DDC0', tam: 0.36, alt: 0.0065 },
      { tipo: 'lasca', escala: 18, densidade: 0.3, semente: 13.3, cor: '#EAC23A', cor2: '#D7A626', tam: 0.32, alt: 0.001 }
    ] }
  };

  function empacotar(id) {
    var r = RECEITAS[id] || RECEITAS['alho-poro'];
    var out = new Float32Array(40);
    out.set([r.tom[0], r.tom[1], r.tom[2], r.gratinado], 0);
    for (var i = 0; i < 3; i++) {
      var c = r.camadas[i];
      var o = 4 + i * 12;
      if (!c) continue;
      var c1 = lrgb(c.cor), c2 = lrgb(c.cor2);
      out.set([TIPO[c.tipo], c.escala, c.densidade, c.semente], o);
      out.set([c1[0], c1[1], c1[2], c.tam], o + 4);
      out.set([c2[0], c2[1], c2[2], c.alt], o + 8);
    }
    return out;
  }

  /* ---------- Fatia cortada: a cunha de 45° voltada para quem olha ---------- */
  function normaisCorte(centroGraus, aberturaGraus) {
    var c = centroGraus * Math.PI / 180, h = aberturaGraus * Math.PI / 360;
    var a1 = c - h, a2 = c + h;
    return [Math.sin(a1), -Math.cos(a1), -Math.sin(a2), Math.cos(a2)];
  }

  var FREQ = 1.5, AMORT = 0.95, TAU = Math.PI * 2;

  function criar(canvas, opcoes) {
    opcoes = opcoes || {};
    var gl = null;
    try {
      gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' }) ||
           canvas.getContext('experimental-webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
    } catch (e) { gl = null; }
    if (!gl || !gl.getExtension('OES_standard_derivatives')) return null;

    function compilar(tipo, src) {
      var s = gl.createShader(tipo);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        if (window.console) console.warn('quiche shader:', gl.getShaderInfoLog(s));
        return null;
      }
      return s;
    }
    var vs = compilar(gl.VERTEX_SHADER, VERT), fs = compilar(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return null;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    var U = {};
    ['uRes', 'uImp', 'uA', 'uB', 'uMix', 'uSombra', 'uCorte', 'uCam'].forEach(function (n) {
      U[n] = gl.getUniformLocation(prog, n);
    });
    gl.uniform4fv(U.uCorte, normaisCorte(-74, 45));

    var atual = 'alho-poro';
    var dadosA = empacotar(atual), dadosB = dadosA;
    var transicao = null;
    var impulsos = [];
    var reduz = !!opcoes.reduzMovimento;
    var largura = 0, altura = 0, primeiro = false;
    var imp = new Float32Array(16);

    function lerSombra() {
      var v = getComputedStyle(canvas).getPropertyValue('--quiche-sombra').trim();
      var p = v ? v.split(',').map(parseFloat) : [];
      if (p.length !== 4 || p.some(isNaN)) p = [64, 38, 14, 0.5];
      return [p[0] / 255, p[1] / 255, p[2] / 255, p[3]];
    }
    var sombra = lerSombra();

    function camera() {
      // A quiche ocupa a largura toda; a altura da vista se ajusta à proporção do canvas.
      var asp = largura / Math.max(1, altura);
      var vista = Math.max(1.62, 2.18 / asp);
      var dist = 6.5;
      return [vista / (2 * dist), -0.035, 40 * Math.PI / 180, dist];
    }

    function desenhar(agora) {
      if (!largura) return;
      gl.viewport(0, 0, largura, altura);
      gl.uniform2f(U.uRes, largura, altura);
      gl.uniform4fv(U.uCam, camera());
      gl.uniform4fv(U.uSombra, sombra);

      imp.fill(0);
      for (var i = 0; i < impulsos.length && i < 4; i++) {
        var im = impulsos[i], t = (agora - im.t0) / 1000;
        if (t < 0) continue;
        var env = Math.exp(-t / AMORT) * (1 - Math.exp(-t / 0.08));
        imp[i * 4] = im.dx; imp[i * 4 + 1] = im.dy;
        imp[i * 4 + 2] = im.amp * env; imp[i * 4 + 3] = TAU * FREQ * t;
      }
      gl.uniform4fv(U.uImp, imp);

      var k = 1;
      if (transicao) {
        var p = Math.min(1, (agora - transicao.t0) / transicao.dur);
        k = 1 - Math.pow(1 - p, 3);
      }
      gl.uniform4fv(U.uA, transicao ? dadosA : dadosB);
      gl.uniform4fv(U.uB, dadosB);
      gl.uniform1f(U.uMix, transicao ? k : 1);

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!primeiro) {
        primeiro = true;
        if (opcoes.aoPrimeiroQuadro) opcoes.aoPrimeiroQuadro();
      }
    }

    /* Resolução adaptativa: em GPUs fracas a animação roda numa resolução menor
       e o quadro parado volta à nitidez total. */
    var baseL = 0, baseA = 0, fatorAnim = 1, fatorAtual = 1;
    var raf = 0, ultimoT = 0, intervalos = [];
    function aplicarFator(f) {
      fatorAtual = f;
      var w = Math.max(1, Math.round(baseL * f)), h = Math.max(1, Math.round(baseA * f));
      if (w === largura && h === altura) return;
      canvas.width = w; canvas.height = h;
      largura = w; altura = h;
    }
    function passo(agora) {
      raf = 0;
      if (ultimoT) {
        intervalos.push(agora - ultimoT);
        if (intervalos.length >= 5) {
          var soma = 0;
          for (var k = 0; k < intervalos.length; k++) soma += intervalos[k];
          if (soma / intervalos.length > 30 && fatorAnim > 0.45) {
            fatorAnim = Math.max(0.45, fatorAnim * 0.75);
            aplicarFator(fatorAnim);
          }
          intervalos = [];
        }
      }
      ultimoT = agora;
      for (var i = impulsos.length - 1; i >= 0; i--) {
        if ((agora - impulsos[i].t0) / 1000 > AMORT * 6) impulsos.splice(i, 1);
      }
      if (transicao && agora - transicao.t0 > transicao.dur) transicao = null;
      var continua = impulsos.length || transicao;
      if (!continua && fatorAtual !== 1) aplicarFator(1);
      desenhar(agora);
      if (continua) raf = requestAnimationFrame(passo);
      else { ultimoT = 0; intervalos = []; }
    }
    function animar() {
      if (raf) return;
      if (fatorAtual !== fatorAnim) aplicarFator(fatorAnim);
      raf = requestAnimationFrame(passo);
    }

    function ajustar() {
      var rect = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      // Pelo menos 1,5x para suavizar a silhueta em telas comuns; teto para não pesar.
      var escala = Math.max(dpr, 1.5);
      var w = Math.round(rect.width * escala), h = Math.round(rect.height * escala);
      var maxW = 1500;
      if (w > maxW) { h = Math.round(h * maxW / w); w = maxW; }
      if (!w || !h || (w === baseL && h === baseA)) return;
      baseL = w; baseA = h;
      aplicarFator(raf ? fatorAnim : 1);
      desenhar(performance.now());
    }
    if (window.ResizeObserver) new ResizeObserver(ajustar).observe(canvas);
    else window.addEventListener('resize', ajustar);
    ajustar();

    return {
      sabor: function (id) {
        if (!RECEITAS[id] || id === atual) return;
        var agora = performance.now();
        dadosA = dadosB;
        dadosB = empacotar(id);
        atual = id;
        if (reduz) { transicao = null; desenhar(agora); return; }
        transicao = { t0: agora, dur: 900 };
        animar();
      },
      balancar: function (amp, dx, dy) {
        if (reduz) return;
        var n = Math.hypot(dx, dy) || 1;
        impulsos.push({ t0: performance.now(), amp: amp, dx: dx / n, dy: dy / n });
        if (impulsos.length > 4) impulsos.shift();
        animar();
      },
      reduzirMovimento: function (v) { reduz = !!v; },
      redesenhar: function () { sombra = lerSombra(); desenhar(performance.now()); },
      ajustar: ajustar
    };
  }

  window.FormaQuiche = { criar: criar, sabores: Object.keys(RECEITAS) };
})();
