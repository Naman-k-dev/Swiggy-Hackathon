/* Campus Circles — culinary materials v2. All surface detail is procedural 3D geometry and object-space shading; no texture image inputs. */
(function(global){'use strict';
const PI=Math.PI, TAU=2*PI;
let meshQuality=1;
const hex=h=>{h=h.replace('#','');return [parseInt(h.slice(0,2),16)/255,parseInt(h.slice(2,4),16)/255,parseInt(h.slice(4,6),16)/255]};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
const add=(a,b)=>a.map((v,i)=>v+b[i]); const sub=(a,b)=>a.map((v,i)=>v-b[i]); const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);const norm=a=>{let l=Math.hypot(...a)||1;return a.map(v=>v/l)};
function rot(v,r){let [x,y,z]=v,[a,b,c]=r;[y,z]=[y*Math.cos(a)-z*Math.sin(a),y*Math.sin(a)+z*Math.cos(a)];[x,z]=[x*Math.cos(b)+z*Math.sin(b),-x*Math.sin(b)+z*Math.cos(b)];[x,y]=[x*Math.cos(c)-y*Math.sin(c),x*Math.sin(c)+y*Math.cos(c)];return [x,y,z]}
class Mesh{
 constructor(){this.data=[];this.material=0}
 use(id){this.material=id;return this}
 vertex(p,n,c){this.data.push(...p,...n,...c,this.material)}
 tri(a,b,c,col){let n=norm(cross(sub(b,a),sub(c,a)));this.vertex(a,n,col);this.vertex(b,n,col);this.vertex(c,n,col)}
 surface(fn,nu,nv,col,pos=[0,0,0],r=[0,0,0],smooth=true){
 nu=Math.max(3,Math.round(nu*meshQuality));nv=Math.max(1,Math.round(nv*meshQuality));
 const C=typeof col==='string'?hex(col):col, p=(u,v)=>add(rot(fn(u,v),r),pos), normal=(u,v)=>{let n=norm(cross(sub(p(u+.0001,v),p(u-.0001,v)),sub(p(u,v+.0001),p(u,v-.0001))));return n};
 for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){let u=i/nu,v=j/nv,U=(i+1)/nu,V=(j+1)/nv;let corners=[[u,v],[U,v],[U,V],[u,V]];for(let face of [[0,1,2],[0,2,3]]){let pts=face.map(k=>p(...corners[k]));let flat=norm(cross(sub(pts[1],pts[0]),sub(pts[2],pts[0])));for(let k=0;k<3;k++){let uv=corners[face[k]],c=typeof C==='function'?C(...uv):C;this.vertex(pts[k],smooth?normal(...uv):flat,c)}}}
 }
 sphere(pos,scale,col,r=[0,0,0],nu=20,nv=12){this.surface((u,v)=>{let a=TAU*u,b=PI*(1-v);return [scale[0]*Math.sin(b)*Math.cos(a),scale[1]*Math.cos(b),scale[2]*Math.sin(b)*Math.sin(a)]},nu,nv,col,pos,r)}
 lathe(profile,col,pos=[0,0,0],r=[0,0,0],segments=64,wave=0){
 const C=typeof col==='string'?hex(col):col;
 for(let k=0;k<profile.length-1;k++){let a=profile[k],b=profile[k+1];this.surface((u,v)=>{let t=TAU*u,rad=a[0]+(b[0]-a[0])*v,y=a[1]+(b[1]-a[1])*v;return [rad*Math.cos(t),y+wave*Math.sin(t*11)*rad,rad*Math.sin(t)]},segments,1,(u,v)=>typeof C==='function'?C(u,(k+v)/(profile.length-1)):C,pos,r)}
 }
 torus(pos,major,minor,col,r=[0,0,0],sy=1){this.surface((u,v)=>{let a=TAU*u,b=TAU*v;return [(major+minor*Math.cos(b))*Math.cos(a),minor*Math.sin(b)*sy,(major+minor*Math.cos(b))*Math.sin(a)]},64,12,col,pos,r)}
 box(pos,s,col,r=[0,0,0]){let C=hex(col),p=[];for(let x of [-1,1])for(let y of [-1,1])for(let z of [-1,1])p.push(add(rot([x*s[0]/2,y*s[1]/2,z*s[2]/2],r),pos));for(let f of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]]){this.tri(p[f[0]],p[f[1]],p[f[2]],C);this.tri(p[f[0]],p[f[2]],p[f[3]],C)}}
 disk(pos,rad,h,col,r=[0,0,0],segments=40){this.lathe([[0,-h/2],[rad*.92,-h/2],[rad,-h*.28],[rad,h*.28],[rad*.92,h/2],[0,h/2]],col,pos,r,segments)}
 leaf(pos,scale,col,r=[0,0,0]){this.surface((u,v)=>{let a=(u-.5)*PI,x=Math.sin(a)*scale[0],z=(v-.5)*scale[2]*Math.cos(a);return [x,scale[1]*Math.sin(v*PI)*Math.cos(a)+.07*Math.sin(u*TAU),z]},14,10,col,pos,r);}
}
// Material ids: 1 baked bread, 2 melted cheese, 3 cured meat, 4 leaf,
// 5 sauce/tomato, 6 seared patty, 7 rice, 8 ceramic, 9 flatbread, 10 roasted filling.
const grain=['#f5d78d','#fff1bf','#d99938','#fff9e4','#f4bb55'];
const rndCol=(a,b,t)=>mix(hex(a),hex(b),t);
function herb(m,pos,sc,angle,col='#377331'){
 m.use(4).surface((u,v)=>{let a=(u-.5)*2, t=v, w=Math.sin(PI*t)**.85;return [sc*w*a,.025*w*(1-a*a)+.017*Math.sin(12*t+3*a)*w,sc*2.15*(t-.5)]},16,12,col,pos,[.06,angle,0]);
 m.use(4).sphere(add(pos,rot([0,.022,0],[0,angle,0])),[.009,.008,sc*1.02],'#9eac5b',[0,angle,0],8,5);
}
function pizza(){let m=new Mesh(),r=rng(47);
 m.use(1).lathe([[0,-.20],[1.30,-.20],[1.53,-.18],[1.65,-.10],[1.69,.02],[1.66,.12],[1.53,.17],[0,.17]],(u,v)=>rndCol('#a75b28','#e5a64e',.35+.5*v),[0,0,0],[0,0,0],100,.019);
 // Raised, uneven hand-stretched rim, with continuous sculpted bubbles.
 m.use(1).surface((u,v)=>{let a=TAU*u,b=TAU*v,rr=1.49+.036*Math.sin(a*9)+.018*Math.sin(a*21),t=.202+.028*Math.sin(a*13)+.014*Math.cos(a*29);return [(rr+t*Math.cos(b))*Math.cos(a),.105+t*.76*Math.sin(b)+.025*Math.sin(a*8),(rr+t*Math.cos(b))*Math.sin(a)]},128,24,(u,v)=>rndCol('#b76c32','#f5c47c',.52+.32*Math.sin(v*TAU+1)+.12*Math.sin(u*TAU*19)));
 m.use(5).disk([0,.117,0],1.43,.10,'#b84425');
 m.use(2).surface((u,v)=>{let a=TAU*u,d=v*(1.40+.018*Math.sin(a*19));return [d*Math.cos(a),.208+.009*Math.sin(a*13+d*17)*v+.008*Math.cos(a*9-d*27)*v,d*Math.sin(a)]},100,28,(u,v)=>rndCol('#efba5b','#ffe1a0',.65+.10*Math.cos(u*TAU*17+v*20)));
 for(let i=0;i<95;i++){let a=r()*TAU,d=Math.sqrt(r())*1.34,sz=.022+r()*.065;m.use(2).sphere([d*Math.cos(a),.217+r()*.012,d*Math.sin(a)],[sz,.016+r()*.018,sz*(.55+r()*.6)],r()>.80?'#be7633':r()>.54?'#efc26a':'#ffe2a0',[0,r()*TAU,0],10,6)}
 // Pepperoni cups: lifted, curled rims plus mottled fat on the surface.
 for(let i=0;i<15;i++){let a=i*2.399,d=.24+(i%4)*.31,rad=.14+r()*.04,x=d*Math.cos(a),z=d*Math.sin(a),base=[x,.249,z];m.use(3).surface((u,v)=>{let t=TAU*u,rr=v*rad*(1+.06*Math.sin(t*6));return [rr*Math.cos(t),.013+.052*v**5+.009*Math.cos(t*5)*v**3,rr*Math.sin(t)]},38,10,(u,v)=>rndCol('#ac3021','#d45a34',.48+.18*Math.cos(u*TAU*9)+.16*v),base);m.use(3).torus([x,.306,z],rad*.94,.012,'#a33624',[0,0,0],.75);for(let j=0;j<7;j++){let t=r()*TAU,dd=Math.sqrt(r())*rad*.72;m.use(3).sphere([x+dd*Math.cos(t),.269,z+dd*Math.sin(t)],[.012+r()*.012,.004,.010+r()*.007],'#edab83',[0,t,0],6,4)}}
 for(let i=0;i<12;i++){let a=r()*TAU,d=.30+r()*.98;herb(m,[d*Math.cos(a),.271,d*Math.sin(a)],.075+r()*.038,r()*TAU,i%2?'#427f38':'#28602b')}
 return m;}
function burger(){let m=new Mesh(),r=rng(19);
 m.use(1).lathe([[0,-.90],[.75,-.90],[1.12,-.83],[1.28,-.68],[1.23,-.53],[.95,-.49],[0,-.49]],(u,v)=>rndCol('#aa5726','#edac5b',v),[0,0,0],[0,0,0],96,.012);
 m.use(6).lathe([[0,-.52],[1.03,-.52],[1.28,-.48],[1.31,-.39],[1.28,-.26],[1.18,-.23],[0,-.23]],(u,v)=>rndCol('#49271a','#82502f',.35+.24*Math.sin(u*TAU*31+v*9)),[0,0,0],[0,0,0],120,.036);
 for(let i=0;i<70;i++){let a=r()*TAU,y=-.46+r()*.18;m.use(6).sphere([1.285*Math.cos(a),y,1.285*Math.sin(a)],[.025+r()*.038,.035,.028+r()*.035],i%3?'#6e3e24':'#985f36',[0,a,0],7,5)}
 // Draped cheese corners, not a rigid box.
 m.use(2).surface((u,v)=>{let a=(u-.5)*2,b=(v-.5)*2;return [a*1.12,-.21-.14*Math.pow(Math.max(Math.abs(a),Math.abs(b)),5)+.025*Math.sin(a*7)*Math.cos(b*6),b*1.12]},24,24,'#f7ad25',[0,0,0],[0,.32,0]);
 for(let i=0;i<7;i++){let a=i*TAU/7;let x=.66*Math.cos(a),z=.66*Math.sin(a);m.use(5).disk([x,-.105,z],.46,.115,'#d54c31',[0,0,0],36);m.use(5).torus([x,-.046,z],.36,.016,'#f27a50');}
 // Folded lettuce with broad ruffles and finer rippled edges.
 for(let k=0;k<2;k++){m.use(4).surface((u,v)=>{let a=TAU*u,rad=v*(1.35+.10*Math.sin(a*12+k)+.045*Math.sin(a*29));return [rad*Math.cos(a),.005+k*.075+.10*Math.sin(a*14+k)*v**3+.035*Math.sin(a*33)*v**6,rad*Math.sin(a)]},128,18,(u,v)=>rndCol('#367137','#8cbc48',.34+.45*v+.12*Math.sin(u*TAU*17)));}
 m.use(1).lathe([[0,.16],[1.04,.16],[1.23,.19],[1.32,.29],[1.32,.34]],'#c17b3a',[0,0,0],[0,0,0],100,.006);
 m.use(1).surface((u,v)=>{let a=TAU*u,b=v*PI/2,d=1.32*Math.sin(b),y=.34+.79*Math.cos(b);return [d*Math.cos(a),y+.006*Math.sin(a*17)*Math.sin(b),d*Math.sin(a)]},110,42,(u,v)=>rndCol('#b56324','#eab46d',.40+.48*Math.sin(v*PI*.80)));
 for(let i=0;i<85;i++){let a=r()*TAU,d=Math.sqrt(r())*1.24,y=.34+.79*Math.sqrt(1-(d/1.32)**2)+.012;let pitch=Math.atan(.79*d/(1.32*1.32*Math.sqrt(1-(d/1.32)**2)));m.use(0).sphere([d*Math.cos(a),y,d*Math.sin(a)],[.038+r()*.022,.017,.023],'#fff0c2',[0,a+r(),pitch*.7],10,6)}return m;}
function biryani(){let m=new Mesh(),r=rng(73);
 m.use(8).lathe([[0,-.88],[.63,-.88],[.93,-.79],[1.17,-.50],[1.40,-.09],[1.46,.13],[1.42,.18],[1.34,.11],[1.22,-.23],[.82,-.62],[0,-.72]],(u,v)=>rndCol('#75401f','#e9b977',.2+.55*v),[0,0,0],[0,0,0],100,.005);m.use(8).torus([0,.12,0],1.40,.065,'#f4cf94');m.use(8).torus([0,-.47,0],1.18,.025,'#a56937');m.use(7).sphere([0,.08,0],[1.32,.52,1.32],'#dca54e');
 // Hundreds of individually oriented basmati grains with tapered silhouettes.
 for(let i=0;i<Math.round(520*(meshQuality<1?.75:1));i++){let a=r()*TAU,d=Math.sqrt(r())*1.30,y=.17+.53*Math.sqrt(Math.max(0,1-(d/1.34)**2))+(r()-.35)*.073;let len=.073+r()*.046;m.use(7).sphere([Math.cos(a)*d,y,Math.sin(a)*d],[len,.024+r()*.009,.024+r()*.009],grain[Math.floor(r()*grain.length)],[r()*.8,r()*TAU,r()*.9],9,6)}
 for(let i=0;i<13;i++){let a=i*2.4,d=.24+(i%4)*.25;m.use(10).sphere([d*Math.cos(a),.48+.12*(1-d),d*Math.sin(a)],[.17+r()*.07,.105+r()*.055,.14+r()*.045],i%3?'#b16a35':'#e08a40',[.2,a,.35],15,10)}
 for(let i=0;i<10;i++){let a=r()*TAU,d=r()*1.1;herb(m,[Math.cos(a)*d,.22+.49*Math.sqrt(1-(d/1.34)**2),Math.sin(a)*d],.08+r()*.03,r()*TAU)}
 for(let i=0;i<13;i++){let a=r()*TAU,d=.28+r()*.86;m.use(10).surface((u,v)=>{let t=u*PI*1.6,b=v*TAU;return [(.12+.018*Math.cos(b))*Math.cos(t),.018*Math.sin(b)+.015*Math.sin(t*4),(.12+.018*Math.cos(b))*Math.sin(t)]},18,6,'#975329',[d*Math.cos(a),.18+.47*Math.sqrt(1-(d/1.34)**2),d*Math.sin(a)],[.2,r()*TAU,.1])}return m;}
function rolls(){let m=new Mesh(),r=rng(92);for(let k=0;k<2;k++){let pos=[k*.60-.27,k*.22-.20,k*.65-.35],rotat=[0,.22+k*.12,PI/2-.27];m.use(9).lathe([[0,-1.10],[.42,-1.10],[.51,-1.04],[.55,-.72],[.56,.66],[.53,1.02],[.47,1.09],[.38,1.10]],(u,v)=>rndCol('#c18a48','#ffe1a2',.5+.20*Math.sin(u*TAU*9+v*11)),pos,rotat,100,.009);
 // Raised diagonal seam in the folded paratha.
 m.use(9).surface((u,v)=>{let a=u*TAU*1.26,b=v*TAU,rad=.548-.035*Math.pow(Math.abs(2*u-1),8)+.008*Math.cos(b);return [rad*Math.cos(a),-.91+1.78*u+.010*Math.sin(b),rad*Math.sin(a)]},75,6,'#d3a05c',pos,rotat);
 let end=add(pos,rot([0,1.085,0],rotat));m.use(4).disk(end,.42,.055,'#54863e',rotat,36);for(let i=0;i<28;i++){let a=r()*TAU,d=Math.sqrt(r())*.35,p=add(pos,rot([d*Math.cos(a),1.10+r()*.07,d*Math.sin(a)],rotat));m.use([10,2,5,4][i%4]).sphere(p,[.055+r()*.055,.07+r()*.04,.05+r()*.05],['#d68c4b','#f0d38b','#bc4e2c','#67a549'][i%4],[r(),a,r()],12,8)}
 for(let i=0;i<30;i++){let a=r()*TAU,y=r()*1.85-.92,p=add(pos,rot([.562*Math.cos(a),y,.562*Math.sin(a)],rotat));m.use(9).sphere(p,[.024+r()*.025,.009,.026+r()*.025],'#ad7238',rotat,8,5)}}return m;}
function ingredient(kind){let m=new Mesh();if(kind==='tomato'){m.use(5).disk([0,0,0],.32,.13,'#d44833');m.use(5).disk([0,.075,0],.27,.025,'#f47a54');for(let i=0;i<6;i++){let a=i*TAU/6;m.use(5).sphere([.15*Math.cos(a),.095,.15*Math.sin(a)],[.03,.014,.045],'#ffdb8d',[0,a,0],8,6)}}else if(kind==='leaf'){herb(m,[0,0,0],.34,0,'#4a913d');}else if(kind==='cheese'){m.use(2).box([0,0,0],[.39,.25,.40],'#f5c35a',[.2,.3,.1]);}else if(kind==='chilli'){m.use(5).surface((u,v)=>{let a=u*TAU,t=v;let R=.13*Math.sin(PI*(.08+.91*t));return [Math.cos(a)*R+ .26*Math.sin(t*PI*.9),.62*(t-.5),Math.sin(a)*R]},28,24,'#c73529');m.use(4).sphere([0,-.32,0],[.07,.14,.05],'#56873a');}else if(kind==='rice'){for(let i=0;i<9;i++){let a=i*2.4;m.use(7).sphere([.12*Math.cos(a),.09*(i%2),.12*Math.sin(a)],[.21,.055,.055],grain[i%5],[.3,a,.2],12,7)}}else{m.use(10).sphere([0,0,0],[.29,.26,.29],'#d6a04b');}return m;}
const models={pizza,burger,biryani,rolls};
const palettes={pizza:['tomato','leaf','cheese','tomato','leaf'],biryani:['rice','chilli','leaf','cheese','rice'],burger:['tomato','leaf','cheese','tomato','leaf'],rolls:['leaf','chilli','cheese','tomato','leaf']};
const positions=[[-2.65,.90,-.32],[2.73,1.12,-.48],[-2.52,-.84,.58],[2.45,-.69,1.14],[.91,1.67,-.85]];
function mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o}
function perspective(fov,aspect,near,far){let f=1/Math.tan(fov/2);return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0])}
function look(eye,target){let z=norm(sub(eye,target)),x=norm(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1])}
function transform(pos,r,s=1){let x=rot([s,0,0],r),y=rot([0,s,0],r),z=rot([0,0,s],r);return new Float32Array([...x,0,...y,0,...z,0,...pos,1]);}
// Object-space 3D value noise; patterns move with the mesh, not the camera.
const VS=`attribute vec3 p;attribute vec3 n;attribute vec3 c;attribute float matId;
uniform mat4 vp;uniform mat4 model;varying vec3 N;varying vec3 P;varying vec3 C;varying vec3 Q;varying float M;
void main(){vec4 q=model*vec4(p,1.);P=q.xyz;Q=p;N=normalize(mat3(model)*n);C=c;M=matId;gl_Position=vp*q;}`;
const FS=`precision highp float;
varying vec3 N;varying vec3 P;varying vec3 C;varying vec3 Q;varying float M;uniform vec3 eye;uniform mat4 model;
float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){vec3 n=normalize(N);if(!gl_FrontFacing)n=-n;vec3 v=normalize(eye-P);if(dot(n,v)<0.)n=-n;
float m=floor(M+.5);vec3 q=Q;float coarse=noise(q*13.),mid=noise(q*43.),fine=noise(q*118.);float tint=1.,rough=.62,bump=.035;vec3 color=C;
if(m==1.||m==9.){float toast=smoothstep(.58,.86,coarse*.8+mid*.2);float pore=smoothstep(.65,.94,fine);color=mix(C,vec3(.26,.085,.025),toast*(m==9.?.67:.42));tint=1.+(mid-.5)*.23-pore*.19;rough=.71;bump=.14;}
else if(m==2.){float blister=smoothstep(.66,.87,coarse*.67+mid*.33);color=mix(C,vec3(.53,.22,.055),blister*.64);tint=1.+(fine-.5)*.12;rough=.35;bump=.05;}
else if(m==3.){float fleck=smoothstep(.62,.89,noise(q*72.));color=mix(C,vec3(.94,.66,.46),fleck*.55);tint=.88+mid*.27;rough=.36;bump=.08;}
else if(m==4.){float vein=pow(1.-abs(sin((q.x+q.z*.34)*62.+coarse*2.5)),18.);tint=.83+mid*.25+vein*.15;rough=.48;bump=.07;}
else if(m==5.){tint=.86+coarse*.2+fine*.10;rough=.24;bump=.035;}
else if(m==6.||m==10.){float sear=smoothstep(.60,.86,coarse*.5+mid*.5);color=mix(C,vec3(.13,.055,.025),sear*.56);tint=.78+mid*.34+fine*.14;rough=.68;bump=.18;}
else if(m==7.){tint=.89+mid*.16+fine*.08;rough=.49;bump=.045;}
else if(m==8.){tint=.96+coarse*.07;rough=.24;bump=.012;}
vec3 grad=vec3(noise(q*43.+vec3(.5,0,0))-mid,noise(q*43.+vec3(0,.5,0))-mid,noise(q*43.+vec3(0,0,.5))-mid);n=normalize(n+mat3(model)*grad*bump);vec3 l=normalize(vec3(-3.5,6.,4.)),fill=normalize(vec3(4.,2.,-3.));
float dif=max(dot(n,l),0.),back=max(dot(n,fill),0.);float spec=pow(max(dot(n,normalize(l+v)),0.),mix(88.,12.,rough))*(1.-rough)*.48;
float rim=pow(1.-max(dot(n,v),0.),3.)*.085;vec3 col=color*tint*(.43+.59*dif+.15*back+.09*max(n.y,0.))+vec3(1.,.91,.72)*spec+vec3(.95,.84,.70)*rim;gl_FragColor=vec4(clamp(col,0.,1.),1.);}`;
function shader(gl,type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
function makeScene(canvas,key,onlyIngredient=false){let gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,preserveDrawingBuffer:false,powerPreference:'low-power'});if(!gl)throw Error('WebGL unavailable');let prog=gl.createProgram(),vs=shader(gl,gl.VERTEX_SHADER,VS),fs=shader(gl,gl.FRAGMENT_SHADER,FS);gl.attachShader(prog,vs);gl.attachShader(prog,fs);gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));gl.useProgram(prog);let a=['p','n','c','matId'].map(n=>gl.getAttribLocation(prog,n)),u=['vp','model','eye'].map(n=>gl.getUniformLocation(prog,n));function upload(mesh){let b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.data),gl.STATIC_DRAW);return {b,count:mesh.data.length/10};}let body=upload(onlyIngredient?ingredient(palettes[key][0]):models[key]()),bits=onlyIngredient?[]:palettes[key].map(k=>upload(ingredient(k)));gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);let destroyed=false,lastReducedSize="";function draw(b,m){gl.bindBuffer(gl.ARRAY_BUFFER,b.b);for(let i=0;i<4;i++){gl.enableVertexAttribArray(a[i]);gl.vertexAttribPointer(a[i],i===3?1:3,gl.FLOAT,false,40,i*12)}gl.uniformMatrix4fv(u[1],false,m);gl.drawArrays(gl.TRIANGLES,0,b.count)}
 return {draw(time,px,py,drag,reduced){if(destroyed)return;let w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;let size=w+"x"+h;if(reduced&&lastReducedSize===size)return;lastReducedSize=reduced?size:"";let dpr=Math.min(devicePixelRatio||1,1.6);let W=Math.round(w*dpr),H=Math.round(h*dpr);if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;gl.viewport(0,0,W,H)}let aspect=w/h,dist=aspect<1?Math.max(7.7,6.5/aspect):7.7,eye=[0,dist*.39,dist*.94];let vp=mul(perspective(PI/4.3,aspect,.1,60),look(eye,[0,0,0]));gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(prog);gl.uniformMatrix4fv(u[0],false,vp);gl.uniform3fv(u[2],eye);let y=reduced?0:Math.sin(time*.0008)*.19+px*.35+drag;let pitch=reduced?0:py*.10;let tilt=key==='pizza'?.24:key==='rolls'?.08:0;draw(body,transform([0,0,0],[tilt+pitch,y,-.08],onlyIngredient?3.8:1.15));for(let i=0;i<bits.length;i++){let p=positions[i].slice(),t=time*.001+i*1.8;if(!reduced){p[1]+=Math.sin(t*.95)*.18;p[0]+=px*.15*(i%2?1:-1);p[2]+=Math.cos(t)*.12;}if(aspect<.8){p[0]*=.72;p[1]*=1.15;}draw(bits[i],transform(p,[.2+(reduced?0:t*.14),i+(reduced?0:t*.25),i*.4],i===4?.82:1));}},destroy(){destroyed=true;for(let x of [body,...bits])gl.deleteBuffer(x.b);gl.deleteProgram(prog);gl.deleteShader(vs);gl.deleteShader(fs);}};
}
// CPU rasterizer: actual perspective-projected triangle meshes with a per-pixel z-buffer
// and interpolated lighting. It does not rely on image sprites or CSS 3D tricks.
function makeSoftwareScene(canvas,key,onlyIngredient=false){
 const ctx=canvas.getContext('2d',{alpha:true});if(!ctx)throw Error('Canvas unavailable');
 let old=meshQuality;meshQuality=.64;let body,bits;try{body=onlyIngredient?ingredient(palettes[key][0]):models[key]();bits=onlyIngredient?[]:palettes[key].map(k=>ingredient(k));}finally{meshQuality=old;}
 let groups=[body,...bits],last=-Infinity,lastSize='',dead=false;
 return {draw(time,px,py,drag,reduced,force=false){if(dead)return;let cssW=canvas.clientWidth,cssH=canvas.clientHeight;if(!cssW||!cssH)return;let size=cssW+'x'+cssH;if(!force&&lastSize===size&&(reduced||time-last<150))return;last=time;lastSize=size;let scale=Math.min(1,820/cssW,640/cssH),w=Math.max(1,Math.round(cssW*scale)),h=Math.max(1,Math.round(cssH*scale));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}let img=ctx.createImageData(w,h),pixels=img.data,depth=new Float32Array(w*h);depth.fill(Infinity);
 let aspect=w/h,dist=aspect<1?Math.max(7.7,6.5/aspect):7.7,eye=[0,dist*.39,dist*.94],z=norm(eye),x=norm(cross([0,1,0],z)),y=cross(z,x),f=h/(2*Math.tan(PI/8.6)),light=norm([-3.5,6,4]);
 function project(p){let v=sub(p,eye),dep=-dot(v,z);return [w/2+dot(v,x)*f/dep,h/2-dot(v,y)*f/dep,dep]}
 function shade(n,p,col,mat){let view=norm(sub(eye,p));if(dot(n,view)<0)n=n.map(v=>-v);let d=.51+.62*Math.max(dot(n,light),0)+.12*Math.max(n[1],0),rough=mat===5||mat===8?.25:mat===2||mat===3?.4:mat===1||mat===6||mat===9||mat===10?.72:.52,spec=(1-rough)*.47*Math.pow(Math.max(dot(n,norm(add(light,view))),0),88-76*rough);return col.map((v,i)=>Math.min(255,Math.max(0,(v*d+spec*(i===0?1:i===1?.8:.55))*255)))}
 function hash(x,y,z){let h=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,2147483647);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295;}
 function noise(x,y,z,f){x*=f;y*=f;z*=f;let a=Math.floor(x),b=Math.floor(y),c=Math.floor(z),u=x-a,v=y-b,t=z-c;u=u*u*(3-2*u);v=v*v*(3-2*v);t=t*t*(3-2*t);let l=(i,j,k)=>hash(a+i,b+j,c+k),ab=(i,j)=>l(0,i,j)*(1-u)+l(1,i,j)*u;return (ab(0,0)*(1-v)+ab(1,0)*v)*(1-t)+(ab(0,1)*(1-v)+ab(1,1)*v)*t;}
 function raster(a,b,c,ca,cb,cc,qa,qb,qc,mat){let den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(den)<.00001||a[2]<.1||b[2]<.1||c[2]<.1)return;let minX=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),maxX=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0]))),minY=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),maxY=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));let inv=1/den,ax=(b[1]-c[1])*inv,ay=(c[0]-b[0])*inv,bx=(c[1]-a[1])*inv,by=(a[0]-c[0])*inv;
 for(let yy=minY;yy<=maxY;yy++){let wa=ax*(minX+.5-c[0])+ay*(yy+.5-c[1]),wb=bx*(minX+.5-c[0])+by*(yy+.5-c[1]);for(let xx=minX;xx<=maxX;xx++,wa+=ax,wb+=bx){let wc=1-wa-wb;if(wa<-.0001||wb<-.0001||wc<-.0001)continue;let dep=1/(wa/a[2]+wb/b[2]+wc/c[2]),i=yy*w+xx;if(dep>=depth[i])continue;depth[i]=dep;let j=i*4;let qx=(qa[0]*wa/a[2]+qb[0]*wb/b[2]+qc[0]*wc/c[2])*dep,qy=(qa[1]*wa/a[2]+qb[1]*wb/b[2]+qc[1]*wc/c[2])*dep,qz=(qa[2]*wa/a[2]+qb[2]*wb/b[2]+qc[2]*wc/c[2])*dep;
 let n=noise(qx,qy,qz,13),f=hash(Math.floor(qx*113),Math.floor(qy*113),Math.floor(qz*113)),mid=noise(qx,qy,qz,43),t=1.,dark=0,red=0;
 if(mat===1||mat===9){dark=Math.max(0,(n*.8+mid*.2-.56)*1.8)*(mat===9?.90:.62);t=1+(mid-.5)*.23-Math.max(0,f-.72)*.37;}
 else if(mat===2){dark=Math.max(0,(n*.67+mid*.33-.63)*2.6)*.70;t=1+(f-.5)*.13;}
 else if(mat===3){red=Math.max(0,(mid*.65+f*.35-.60)*2.2)*.5;t=.88+mid*.27;}
 else if(mat===4){t=.83+mid*.25+Math.pow(1-Math.abs(Math.sin((qx+qz*.34)*62+n*2.5)),18)*.15;}
 else if(mat===5){t=.86+n*.2+f*.1;}
 else if(mat===6||mat===10){dark=Math.max(0,(n*.5+mid*.5-.58)*2.2)*.58;t=.78+mid*.34+f*.14;}
 else if(mat===7){t=.89+mid*.16+f*.08;}else if(mat===8){t=.96+n*.07;}
 for(let k=0;k<3;k++){let col=(ca[k]*wa+cb[k]*wb+cc[k]*wc)*t;col=col*(1-dark)+[68,24,7][k]*dark;pixels[j+k]=col*(1-red)+[240,165,115][k]*red;}pixels[j+3]=255;}}}
 function push(mesh,pos,r,s){let data=mesh.data;for(let i=0;i<data.length;i+=30){let pts=[],cols=[],local=[],mat=data[i+9];for(let j=0;j<3;j++){let k=i+j*10,q=[data[k],data[k+1],data[k+2]],p=add(rot(q.map(v=>v*s),r),pos),n=rot([data[k+3],data[k+4],data[k+5]],r);local.push(q);pts.push(project(p));cols.push(shade(n,p,[data[k+6],data[k+7],data[k+8]],mat));}raster(...pts,...cols,...local,mat)}}
 let turn=reduced?0:Math.sin(time*.0008)*.19+px*.35+drag,tilt=key==='pizza'?.24:key==='rolls'?.08:0;push(groups[0],[0,0,0],[tilt+(reduced?0:py*.10),turn,-.08],onlyIngredient?3.8:1.15);for(let i=1;i<groups.length;i++){let p=positions[i-1].slice(),t=time*.001+(i-1)*1.8;if(!reduced){p[1]+=Math.sin(t*.95)*.18;p[0]+=px*.15*(i%2?1:-1);p[2]+=Math.cos(t)*.12}if(aspect<.8){p[0]*=.72;p[1]*=1.15}push(groups[i],p,[.2+(reduced?0:t*.14),i-1+(reduced?0:t*.25),(i-1)*.4],i===5?.82:1)}ctx.putImageData(img,0,0);
 },destroy(){dead=true;groups=[];}};
}
global.CampusFoodGL={makeScene,makeSoftwareScene};
})(typeof window!=='undefined'?window:globalThis);
