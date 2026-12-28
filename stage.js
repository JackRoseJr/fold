/* The picture: paper on an oak table by a window. While paper moves it is lit from a fixed set of lights; once it is still,
   many more light samples are added up until shadows and edges are as smooth as in a photograph. */
(function (root) {
'use strict';
const V3 = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm: a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); } };
const mul4 = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const KEY = V3.norm([-.62, .5, .74]), MAXK = 16;

/* light arrives from a tall window on the left, and softly from the rest of the room */
function lights(n) {
  const U = V3.norm(V3.cross([0, 0, 1], KEY)), W = V3.cross(KEY, U), out = [];
  for (let i = 0; i < n; i++) {
    const a = halton(i + 1, 2), b = halton(i + 1, 3), u = (a - .5) * .62, v = (b - .5) * .84;
    const key = V3.norm([0, 1, 2].map(k => KEY[k] + U[k] * u + W[k] * v)), z = .1 + .9 * halton(i + 1, 5), p = 2 * Math.PI * halton(i + 1, 7), r = Math.sqrt(1 - z * z), dome = [r * Math.cos(p), r * Math.sin(p), z];
    const side = V3.dot(dome, V3.norm([-.8, .5, 0])), warm = [1.06, .98, .9], cool = [.86, .95, 1.1], t = .5 + .5 * side, amp = .62 + .55 * t * t;
    out.push({ d: key, c: [2.02, 1.93, 1.8], key: 1 }, { d: dome, c: [0, 1, 2].map(k => (warm[k] * (1 - t) + cool[k] * t) * amp * 1.32), key: 0 });
  }
  return out;
}

const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 uv; layout(location=3) in float lay; uniform mat4 VP; out vec3 P; out vec3 N; out vec2 T; void main(){P=p+n*lay;N=n;T=uv;vec4 c=VP*vec4(p,1.),d=VP*vec4(P,1.);gl_Position=vec4(c.xy,d.z/d.w*c.w,c.w);}`;
const DVS = `#version 300 es
layout(location=0) in vec3 p0; layout(location=1) in vec3 n; layout(location=3) in float lay; uniform vec4 U,V,D; void main(){vec3 p=p0+n*lay;gl_Position=vec4(dot(p,U.xyz)-U.w,dot(p,V.xyz)-V.w,dot(p,D.xyz)-D.w,1.);}`;
const DFS = `#version 300 es
precision mediump float; void main(){}`;
const LIT = `
uniform int K; uniform vec4 LU[${MAXK}],LV[${MAXK}],LD[${MAXK}]; uniform vec3 LC[${MAXK}]; uniform float SR,SB; uniform highp sampler2DArrayShadow SH; uniform highp sampler2DArray SZ; uniform vec3 eye; uniform vec3 tint; uniform vec4 zone; uniform float seed; uniform vec2 wide;
vec2 rn; void grain(){vec2 p=gl_FragCoord.xy+seed*vec2(5.588,3.17);rn=vec2(fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))),fract(52.9829189*fract(dot(p.yx+17.3,vec2(.06711056,.00583715)))));}
float seen(int i,vec3 p,vec3 n){
  vec3 q=vec3(dot(p,LU[i].xyz)-LU[i].w,dot(p,LV[i].xyz)-LV[i].w,dot(p,LD[i].xyz)-LD[i].w);if(abs(q.x)>.995||abs(q.y)>.995)return 1.;
  float f=float(i),w=(i&1)==0?wide.x:wide.y,a=6.2832*fract(rn.x+f*.618034),b=sqrt(fract(rn.y+f*.754878)); vec2 e=vec2(cos(a),sin(a)),g=vec2(-e.y,e.x); vec3 m=vec3(dot(n,LU[i].xyz),dot(n,LV[i].xyz),dot(n,LD[i].xyz))*zone.w; vec2 gr=abs(m.z)>.12?-m.xy/m.z:vec2(0); gr*=min(1.,3./(length(gr)+1e-4));
  float R=w*.34,z=min(texture(SZ,vec3((q.xy+e*b*R)*.5+.5,f)).r-dot(gr,e*b*R)*.5,texture(SZ,vec3((q.xy-g*(1.-b*.7)*R)*.5+.5,f)).r+dot(gr,g*(1.-b*.7)*R)*.5)*2.-1.; z=min(z,texture(SZ,vec3(q.xy*.5+.5,f)).r*2.-1.); float ds=max(0.,q.z-z-SB*4.);
  vec2 o=(e*b)*min(w*ds,.2); return texture(SH,vec4((q.xy+o)*.5+.5,f,(q.z+dot(gr,o))*.5+.5-SB-length(o)*.004));}
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
`;
const PFS = `#version 300 es
precision highp float; precision highp int; in vec3 P; in vec3 N; in vec2 T; out vec4 o; ${LIT}
uniform sampler2D A,B,F,C,INK; uniform vec2 size; uniform float fresh,inkOn; uniform vec3 back; uniform float gloss;
float hgt(vec2 t){vec2 q=t*size;vec4 c=texture(C,t);return texture(F,q*5.).r*.62+texture(F,q*13.+.3).r*.3-(c.r+c.g*fresh)*1.5;}
void main(){grain();
  bool front=gl_FrontFacing; vec3 n=dot(N,N)>1e-6?normalize(N):normalize(cross(dFdx(P),dFdy(P))+vec3(0,0,1e-9))*(gl_FrontFacing?1.:-1.); if(!front)n=-n; vec3 v=normalize(eye-P);
  vec2 dx=dFdx(T),dy=dFdy(T); float px=length(dx*size)+length(dy*size), fade=clamp(.0035/px,0.,1.);
  float h0=hgt(T),hx=hgt(T+dx)-h0,hy=hgt(T+dy)-h0; vec3 sx=dFdx(P),sy=dFdy(P),r1=cross(sy,n),r2=cross(n,sx); float dt=dot(sx,r1);
  float bump=(front?1.:-1.)*.00042*mix(.45,1.,fade); vec3 nn=abs(dt)*n-sign(dt)*bump*(hx*r1+hy*r2);nn=dot(nn,nn)>1e-24?normalize(nn):n; if(dot(nn,v)<.02)nn=normalize(nn+v*.05);
  vec4 cr=texture(C,T); float wear=clamp(cr.r+cr.g*fresh,0.,1.); vec3 ca=texture(A,T).rgb, cb=texture(B,T).rgb, col=front?ca:cb, oth=front?cb:ca; bool white=front?back.x>.5:back.x<.5;
  float mott=texture(F,T*size*2.3).g-.5, fib=texture(F,T*size*6.).b;
  if(white){col*=1.+mott*.045+fib*.035-.012;col*=mix(vec3(1),oth,.075);col*=1.-wear*vec3(.3,.32,.35);}else{col*=1.+mott*.09+fib*.09-.03;col=mix(col,vec3(.93,.9,.86),wear*.36*(.6+.8*texture(F,T*size*21.).r));}
  if(inkOn>0.){vec4 dk=texture(INK,vec2((T.x+(front?0.:1.))*.5,T.y));col=mix(col,dk.rgb,dk.a*inkOn);}
  vec3 off=P+n*SR, thru=P-n*SR*.4, d=vec3(0),t=vec3(0),s=vec3(0); float rough=white?.62:mix(.5,.36,gloss), a2=rough*rough*rough*rough; float nv=max(dot(nn,v),.05);
  for(int i=0;i<K;i++){vec3 l=-LD[i].xyz*zone.w; float nl=dot(nn,l),g=dot(n,l); if(g>0.){float V=seen(i,off+l*SR*.6,n);d+=LC[i]*max(nl,0.)*mix(tint,vec3(1),V); if(V>0.&&nl>0.){vec3 h=normalize(l+v);float nh=max(dot(nn,h),0.),q=nh*nh*(a2-1.)+1.,D=a2/(3.1416*q*q),k=rough*rough*.5,G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.),fr=.04+.96*pow(1.-max(dot(v,h),0.),5.);s+=LC[i]*nl*V*D*G*fr*3.1416;}}
    else {float V=seen(i,thru+l*SR*.6,n);t+=LC[i]*(-g)*V;}}
  vec3 tr=mix(oth*col,sqrt(max(oth*col,0.)),.35)*.34; float low=.5-.5*nn.z; vec3 bounce=vec3(.5,.34,.2)*low*1.15;
  vec3 e=col*(d+bounce)+tr*t+s*(white?.25:.55+.6*gloss);o=vec4(e.r+e.g+e.b<200.?max(e,0.):col,1.);
}`;
const TVS = `#version 300 es
layout(location=0) in vec2 q; uniform mat4 VP; out vec3 P; void main(){P=vec3(q*7.,0.);gl_Position=VP*vec4(P,1.);}`;
const TFS = `#version 300 es
precision highp float; precision highp int; in vec3 P; out vec4 o; ${LIT}
uniform sampler2D W; uniform float haveW,rad; uniform vec3 E0,KD;
void main(){grain();
  vec2 q=P.xy; vec2 w=vec2(q.x*.36+.13,q.y*.36+.31); vec3 c=haveW>.5?texture(W,w).rgb:vec3(.36,.2,.1); float px=length(fwidth(q));
  float g1=noise(vec2(q.x*9.,q.y*260.)),g2=noise(vec2(q.x*34.+7.,q.y*900.)),pore=smoothstep(.72,.95,noise(vec2(q.x*26.,q.y*620.+3.))),f=clamp(.0022/px,0.,1.); c*=1.+f*((g1-.5)*.16+(g2-.5)*.13)-f*pore*.2; float lum=dot(c,vec3(.3,.6,.1));c=mix(vec3(lum),c,.8)*vec3(1.,1.,1.02);
  vec3 v=normalize(eye-P),n=normalize(vec3((g1-.5)*.012,(g2-.5)*.05*f+(g1-.5)*.03,1.)); vec3 d=E0; float vis=1.; float r=length(q-zone.xy);
  if(r<zone.z){d=vec3(0);float kv=0.,kn=0.;vec3 off=P+vec3(0,0,SR*.5);for(int i=0;i<K;i++){vec3 l=-LD[i].xyz*zone.w;float V=seen(i,off,vec3(0,0,1));d+=LC[i]*l.z*mix(tint*.8,vec3(1),V);if((i&1)==0){kv+=V;kn+=1.;}}vis=kv/kn;}
  float win=dot(normalize(q-vec2(.3,-.3)),normalize(KD.xy))*length(q-vec2(.3,-.3)); d*=clamp(1.02+.2*win-.035*dot(q,q),.35,1.5);
  vec3 h=normalize(KD+v);float nh=max(dot(n,h),0.),s1=exp(-pow(acos(min(nh,.99999))/.3,2.)*1.4),fr=.035+.6*pow(1.-max(v.z,0.),5.);
  o=vec4(c*d+vec3(1.,.96,.9)*s1*fr*2.2*vis,1.);
}`;
const QVS = `#version 300 es
layout(location=0) in vec2 q; out vec2 T; void main(){T=q*.5+.5;gl_Position=vec4(q,0.,1.);}`;
const AFS = `#version 300 es
precision highp float; in vec2 T; out vec4 o; uniform sampler2D A,B; uniform float k; void main(){o=mix(texture(A,T),texture(B,T),k);}`;
const OFS = `#version 300 es
precision highp float; in vec2 T; out vec4 o; uniform sampler2D A; uniform vec2 res; uniform float expo,vig;
vec3 tone(vec3 c){float x=min(c.r,min(c.g,c.b)),of=x<.08?x-6.25*x*x:.04;c-=of;float p=max(c.r,max(c.g,c.b));if(p<.76)return c;float d=.24,np=1.-d*d/(p+d-.76);c*=np/p;float g=1.-1./(.15*(p-np)+1.);return mix(c,vec3(np),g);}
float h(vec2 p){p=fract(p*vec2(5.3983,5.4427));p+=dot(p.yx,p+vec2(21.5351,14.3137));return fract(p.x*p.y*95.4337);}
void main(){vec3 c=texture(A,T).rgb*expo;vec2 q=(T-.5)*vec2(1.,.92);c*=1.-vig*smoothstep(.12,.62,dot(q,q)*1.7);c=tone(c);c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));o=vec4(c+(h(gl_FragCoord.xy)-.5)/255.*1.6,1.);}`;

class Stage {
  constructor(canvas, o = {}) {
    this.cv = canvas; const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!o.keep }); if (!gl) throw Error('no webgl2');
    this.float = gl.getExtension('EXT_color_buffer_float'); this.half = this.float || gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear'); this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const phone = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 900; this.K = o.K || (phone ? 10 : 16); this.S = o.S || (phone ? 1536 : 2048); this.passes = o.passes || (phone ? 28 : 40); this.phone = phone;
    this.L = lights(this.K * (this.passes + 2) / 2); this.pass = 0; this.view = { yaw: 0, pitch: 57, dist: 2.6, at: [0, 0, 0], fov: 30 }; this.dirty = true; this.scale = 1; this.maxW = 3840; this.sheetSize = [1, 1]; this.tint = [.2, .1, .08]; this.fresh = 0; this.inkOn = 0; this.gloss = .3; this.up = 1;
    this.build(); this.lost = false; canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; }); canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.build(); this.dirty = true; o.restore && o.restore(); });
  }
  prog(v, f) { const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw Error(gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, a.name); } return { p, u }; }
  build() {
    const gl = this.gl; this.pPaper = this.prog(VS, PFS); this.pTable = this.prog(TVS, TFS); this.pDepth = this.prog(DVS, DFS); this.pAdd = this.prog(QVS, AFS); this.pOut = this.prog(QVS, OFS);
    this.quad = gl.createVertexArray(); gl.bindVertexArray(this.quad); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.sh = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.sh); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, this.S, this.S, this.K);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v);
    const smp = (cmp, f) => { const m = gl.createSampler(); gl.samplerParameteri(m, gl.TEXTURE_MIN_FILTER, f); gl.samplerParameteri(m, gl.TEXTURE_MAG_FILTER, f); gl.samplerParameteri(m, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(m, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.samplerParameteri(m, gl.TEXTURE_COMPARE_MODE, cmp ? gl.COMPARE_REF_TO_TEXTURE : gl.NONE); gl.samplerParameteri(m, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); return m; }; this.smC = smp(true, gl.LINEAR); this.smZ = smp(false, gl.NEAREST);
    this.fbS = gl.createFramebuffer(); this.blank = gl.createTexture(); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, this.blank); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 0, 255])); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); this.tex = {}; this.w = this.h = 0; this.mesh = null; if (this.src) for (const k in this.src) this.image(k, ...this.src[k]); else this.src = {}; if (this.lastMesh) this.setMesh(...this.lastMesh);
  }
  /* pictures: A and B are the two sides of the paper, C holds creases and ink, F the fibres, W the wood */
  image(k, img, o = {}) { const gl = this.gl; this.src[k] = [img, o]; const t = this.tex[k] || (this.tex[k] = gl.createTexture()); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!o.flip); gl.texImage2D(gl.TEXTURE_2D, 0, o.srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); const r = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, r); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, o.repeat === 'mirror' ? gl.MIRRORED_REPEAT : r); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); gl.generateMipmap(gl.TEXTURE_2D); this.touch(); }
  setMesh(uv, tri, size) {
    const gl = this.gl; this.lastMesh = [uv, tri, size]; this.sheetSize = size; if (this.mesh) { gl.deleteVertexArray(this.mesh.vao); this.mesh.bufs.forEach(b => gl.deleteBuffer(b)); } const vao = gl.createVertexArray(), n = uv.length / 2, B = [0, 0, 0, 0, 0].map(() => gl.createBuffer()); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, B[0]); gl.bufferData(gl.ARRAY_BUFFER, n * 12, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, B[1]); gl.bufferData(gl.ARRAY_BUFFER, n * 12, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, B[2]); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, B[3]); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tri, gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, B[4]); gl.bufferData(gl.ARRAY_BUFFER, n * 4, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null); this.mesh = { vao, bufs: B, count: tri.length }; if (this.pos && this.pos.length === n * 3) this.setShape(this.pos, this.nor);
  }
  setShape(pos, nor) {
    this.pos = pos; this.nor = nor; if (!this.mesh) return; const gl = this.gl; if (pos.length * 3 !== undefined) { gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh.bufs[0]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos); gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh.bufs[1]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, nor); }
    let a = 9, b = 9, c = 9, d = -9, e = -9, f = -9; for (let i = 0; i < pos.length; i += 3) { const x = pos[i], y = pos[i + 1], z = pos[i + 2]; if (x < a) a = x; if (x > d) d = x; if (y < b) b = y; if (y > e) e = y; if (z < c) c = z; if (z > f) f = z; }
    this.ball = { c: [(a + d) / 2, (b + e) / 2, (c + f) / 2], r: Math.hypot(d - a, e - b, f - c) / 2 + .01, top: f }; this.touch();
  }
  setLayers(a) { if (!this.mesh || this.layA === a && this.layM === this.mesh) return; this.layA = a; this.layM = this.mesh; const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh.bufs[4]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, a); this.touch(); }
  touch() { this.pass = 0; this.dirty = true; }
  resize(cw, ch, dpr) { const gl = this.gl, k = Math.min(dpr, this.maxW / Math.max(cw, 1), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) / Math.max(cw, ch, 1)), w = Math.max(2, Math.round(cw * k)), h = Math.max(2, Math.round(ch * k)); this.cw = cw; this.ch = ch; if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; this.touch(); } }
  target(w, h) {
    if (this.w === w && this.h === h) return; const gl = this.gl; this.w = w; this.h = h; for (const k of ['cA', 'cB', 'cS']) if (this[k]) { gl.deleteTexture(this[k].t); gl.deleteFramebuffer(this[k].f); } if (this.ms) { gl.deleteRenderbuffer(this.ms.c); gl.deleteRenderbuffer(this.ms.d); gl.deleteFramebuffer(this.ms.f); }
    const F = this.half ? gl.RGBA16F : gl.RGBA8, mk = f => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, f === gl.RGBA32F ? gl.NEAREST : gl.LINEAR); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE); const b = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f: b }; };
    this.cS = mk(F); this.cA = mk(F); this.cB = mk(F); const smp = Math.min(4, ...[gl.getInternalformatParameter(gl.RENDERBUFFER, F, gl.SAMPLES)].map(a => a && a.length ? a[0] : 1), gl.getParameter(gl.MAX_SAMPLES)), c = gl.createRenderbuffer(), d = gl.createRenderbuffer(), f = gl.createFramebuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, F, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, gl.DEPTH_COMPONENT24, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); this.ms = { c, d, f }; this.pass = 0;
  }
  camera(jx = 0, jy = 0) {
    const v = this.view, p = v.pitch * Math.PI / 180, y = v.yaw * Math.PI / 180, dir = [Math.sin(y) * Math.cos(p), -Math.cos(y) * Math.cos(p), Math.sin(p)], eye = v.at.map((a, i) => a + dir[i] * v.dist), R = [Math.cos(y), Math.sin(y), 0], U = V3.cross(dir, R), f = 1 / Math.tan(v.fov * Math.PI / 360), as = this.cw / this.ch, n = .05, F = 30, fy = as >= 1 ? f : f * Math.max(as, .3);
    const M = new Float32Array([R[0], U[0], dir[0], 0, R[1], U[1], dir[1], 0, R[2], U[2], dir[2], 0, -V3.dot(R, eye), -V3.dot(U, eye), -V3.dot(dir, eye), 1]), Pm = new Float32Array([fy / as, 0, 0, 0, 0, fy, 0, 0, jx, jy, (F + n) / (n - F), -1, 0, 0, 2 * F * n / (n - F), 0]); this.eye = eye; return mul4(Pm, M);
  }
  /* where a point on the table shows up on the page, in CSS pixels */
  project(p) { const M = this.vp || (this.vp = this.camera()), w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15]; return [(M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12]) / w * .5 * this.cw + this.cw / 2, this.ch / 2 - (M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13]) / w * .5 * this.ch]; }
  uniforms(q, S) { const gl = this.gl, u = q.u; gl.uniform1i(u.K, this.K); gl.uniform4fv(u.LU, S.U); gl.uniform4fv(u.LV, S.V); gl.uniform4fv(u.LD, S.D); gl.uniform3fv(u.LC, S.C); gl.uniform1f(u.SR, S.r * 1.7 / this.S); gl.uniform1f(u.SB, 1.1 / this.S); gl.uniform3fv(u.eye, this.eye); gl.uniform3fv(u.tint, this.tint); gl.uniform4f(u.zone, S.c[0], S.c[1], S.r * 1.05 + this.ball.top * 3.2 + .05, S.r); gl.uniform1f(u.seed, S.f); gl.uniform2f(u.wide, 1.05 / Math.sqrt(this.K / 2), 1.7 / Math.sqrt(this.K / 2)); gl.uniform1i(u.SH, 0); gl.uniform1i(u.SZ, 9); for (const [t, m] of [[0, this.smC], [9, this.smZ]]) { gl.activeTexture(gl.TEXTURE0 + t); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.sh); gl.bindSampler(t, m); } }
  bind(q, name, unit, tex) { const gl = this.gl; if (!q.u[name]) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(q.u[name], unit); }
  /* draw once. moving: a single quick pass; still: one more pass added to the average. Returns true while there is more to add */
  draw(moving) {
    if (this.lost || !this.mesh || !this.ball || !this.cw) return false; if (!moving && this.pass >= this.passes) return false; const gl = this.gl, K = this.K, S = this.S; if (moving) this.pass = 0;
    const k = moving ? this.scale : 1, w = Math.max(2, Math.round(this.cv.width * k)), h = Math.max(2, Math.round(this.cv.height * k)); this.target(w, h);
    const f = this.pass, jx = f ? (halton(f, 2) - .5) * 2 / w : 0, jy = f ? (halton(f, 3) - .5) * 2 / h : 0; this.vp = this.camera(); const VP = f ? this.camera(jx, jy) : this.vp, c = this.ball.c, r = this.ball.r, L = { U: new Float32Array(4 * K), V: new Float32Array(4 * K), D: new Float32Array(4 * K), C: new Float32Array(3 * K), c, r, f: moving ? (this.tick = (this.tick || 0) + 1) % 16 : f }, E0 = [0, 0, 0];
    gl.useProgram(this.pDepth.p); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbS); gl.viewport(0, 0, S, S); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.bindVertexArray(this.mesh.vao); gl.drawBuffers([gl.NONE]);
    for (let i = 0; i < K; i++) {
      const q = this.L[f * K + i], a = this.L[f * K + i].d, U = V3.norm(V3.cross(Math.abs(a[2]) > .9 ? [0, 1, 0] : [0, 0, 1], a)), W = V3.cross(a, U), m = 1 / r, D = a.map(x => -x * m); L.U.set([...U.map(x => x * m), V3.dot(U, c) * m], 4 * i); L.V.set([...W.map(x => x * m), V3.dot(W, c) * m], 4 * i); L.D.set([...D, V3.dot(D, c)], 4 * i); const g = 2 / K; L.C.set(q.c.map(x => x * g), 3 * i); q.c.forEach((x, j) => E0[j] += x * g * a[2]);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, this.sh, 0, i); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniform4fv(this.pDepth.u.U, L.U.subarray(4 * i, 4 * i + 4)); gl.uniform4fv(this.pDepth.u.V, L.V.subarray(4 * i, 4 * i + 4)); gl.uniform4fv(this.pDepth.u.D, L.D.subarray(4 * i, 4 * i + 4)); gl.drawElements(gl.TRIANGLES, this.mesh.count, gl.UNSIGNED_INT, 0);
    }
    if (!this.E0) { this.E0 = [0, 0, 0]; for (const q of this.L) q.c.forEach((x, j) => this.E0[j] += x * q.d[2] * 2 / this.L.length); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms.f); gl.drawBuffers([gl.COLOR_ATTACHMENT0]); gl.viewport(0, 0, w, h); gl.clearColor(.1, .06, .04, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    let q = this.pTable; gl.useProgram(q.p); this.uniforms(q, L); gl.uniformMatrix4fv(q.u.VP, false, VP); gl.uniform1f(q.u.haveW, this.tex.W ? 1 : 0); this.bind(q, 'W', 1, this.tex.W || this.blank); gl.uniform3fv(q.u.E0, E0); gl.uniform3fv(q.u.KD, KEY); gl.bindVertexArray(this.quad); gl.depthMask(false); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true);
    q = this.pPaper; gl.useProgram(q.p); this.uniforms(q, L); gl.uniformMatrix4fv(q.u.VP, false, VP); ['A', 'B', 'F', 'C', 'INK'].forEach((n, i) => this.bind(q, n, i + 1, this.tex[n] || this.blank)); gl.uniform2fv(q.u.size, this.sheetSize); gl.uniform1f(q.u.fresh, this.fresh); gl.uniform1f(q.u.inkOn, this.inkOn); gl.uniform3f(q.u.back, this.up, 0, 0); gl.uniform1f(q.u.gloss, this.gloss); gl.bindVertexArray(this.mesh.vao); gl.drawElements(gl.TRIANGLES, this.mesh.count, gl.UNSIGNED_INT, 0);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.cS.f); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.quad); let src = this.cS;
    if (!moving) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.cB.f); q = this.pAdd; gl.useProgram(q.p); this.bind(q, 'A', 1, this.cA.t); this.bind(q, 'B', 2, this.cS.t); gl.uniform1f(q.u.k, 1 / (f + 1)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); [this.cA, this.cB] = [this.cB, this.cA]; src = this.cA; this.pass++; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.cv.width, this.cv.height); q = this.pOut; gl.useProgram(q.p); this.bind(q, 'A', 1, src.t); gl.uniform2f(q.u.res, w, h); gl.uniform1f(q.u.expo, this.expo || .54); gl.uniform1f(q.u.vig, .3); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindVertexArray(null); this.dirty = false; return !moving && this.pass < this.passes;
  }
}
root.Stage = Stage; root.StageLights = { KEY };
})(window);
