/* DrillRig bird: a real 3D model made of plain shapes, drawn by the phone itself (WebGL). No pictures, no library.
   Every part is its own piece with its own spring, so every part moves alone.
   <drill-bird mood="calm" size="240"></drill-bird>   mood | part | view="head" | turn (drag to turn it) */
import { lessMovement } from '../../ui/look.js';
(() => {
if (window.DrillBird) return;
const { sin, cos, abs, min, max, sqrt, PI, hypot, floor, round, exp } = Math, D = PI / 180, clamp = (x, a, b) => min(b, max(a, x));

/* ---------- small maths ---------- */
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const M = (...l) => l.reduce(mul);
const T = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
const S = (x, y = x, z = x) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);
const X = (a) => new Float32Array([1, 0, 0, 0, 0, cos(a), sin(a), 0, 0, -sin(a), cos(a), 0, 0, 0, 0, 1]);
const Y = (a) => new Float32Array([cos(a), 0, -sin(a), 0, 0, 1, 0, 0, sin(a), 0, cos(a), 0, 0, 0, 0, 1]);
const Z = (a) => new Float32Array([cos(a), sin(a), 0, 0, -sin(a), cos(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const at = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const nrm = (v) => { const l = hypot(...v) || 1; return v.map((x) => x / l); };
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const itm = (m) => { const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10], k = 1 / (a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)); return new Float32Array([(e * i - f * h) * k, (c * h - b * i) * k, (b * f - c * e) * k, (f * g - d * i) * k, (a * i - c * g) * k, (c * d - a * f) * k, (d * h - e * g) * k, (b * g - a * h) * k, (a * e - b * d) * k]); };

/* ---------- shapes ---------- */
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
const ell = (p, c, r) => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], a = hypot(x / r[0], y / r[1], z / r[2]), b = hypot(x / r[0] / r[0], y / r[1] / r[1], z / r[2] / r[2]); return b < 1e-9 ? -min(...r) : a * (a - 1) / b; };
const cap = (p, a, b, ra, rb) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], h = clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]), 0, 1); return hypot(q[0] - d[0] * h, q[1] - d[1] * h, q[2] - d[2] * h) - (ra + (rb - ra) * h); };
const body = (p) => smin(smin(ell(p, [0, 1.25, .04], [1.44, 1.19, 1.36]), ell(p, [0, 1.0, -.62], [1.06, .8, 1.1]), .5), ell(p, [0, 2.43, .06], [1.3, 1.1, 1.18]), .34);
const grad = (f, p, e = .004) => nrm([0, 1, 2].map((i) => { const a = [...p], b = [...p]; a[i] += e; b[i] -= e; return f(a) - f(b); }));
const surf = (x, y) => { let z = 2.6; for (let i = 0; i < 60; i++) z -= body([x, y, z]) * .9; return [x, y, z]; };
/* a round skin pulled tight over a shape: nu around, nv from pole to pole; pole = the axis the poles lie on.
   It stops after every row (yield), so the work can be shared out: see prepare() */
function* skin(f, c, nu, nv, R, dir, ex) {
  const pos = [], nor = [], xt = [], idx = [];
  for (let j = 0; j <= nv; j++, yield) for (let i = 0; i <= nu; i++) {
    const d = dir((i / nu) * 2 * PI, (j / nv - .5) * PI); let t = R;
    for (let k = 0; k < 44; k++) { const s = f([c[0] + d[0] * t, c[1] + d[1] * t, c[2] + d[2] * t]); t -= s * .85; if (abs(s) < 4e-4 || t < .004) break; }
    const p = [c[0] + d[0] * t, c[1] + d[1] * t, c[2] + d[2] * t], n = grad(f, p); pos.push(...p); nor.push(...n); xt.push(...(ex ? ex(p, n) : [1, 0, 0]));
    if (i < nu && j < nv) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  return { pos, nor, xt, idx };
}
const up = (a, b) => [cos(b) * sin(a), sin(b), cos(b) * cos(a)], flat = (k) => (a, b) => [sin(b) * k, -cos(b) * cos(a), cos(b) * sin(a)];
/* a tube along a line, r = [half width, half thickness] at t */
function tube(line, r, nt, ns, ex) {
  const pos = [], nor = [], xt = [], idx = [];
  for (let j = 0; j <= nt; j++) { const s0 = j / nt, t = s0 < .6 ? s0 / .6 * .8 : .8 + .2 * sin((s0 - .6) / .4 * PI / 2), c = line(t), a = line(max(0, t - .01)), b = line(min(1, t + .01)), dr = (r(min(1, t + .01))[0] - r(max(0, t - .01))[0]) / (hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1), u = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), s = nrm(crs([0, 0, 1], u)), n = crs(u, s), [w, h] = r(t);
    for (let i = 0; i <= ns; i++) { const q = (i / ns) * 2 * PI, x = cos(q), y = sin(q); pos.push(...[0, 1, 2].map((k) => c[k] + s[k] * x * w + n[k] * y * h)); nor.push(...nrm([0, 1, 2].map((k) => s[k] * x * h + n[k] * y * w - u[k] * dr * min(w, h)))); xt.push(...(ex ? ex(t, x, y) : [1, t, x])); if (i < ns && j < nt) { const m = j * (ns + 1) + i, o = m + ns + 1; idx.push(m, m + 1, o, m + 1, o + 1, o); } } }
  return { pos, nor, xt, idx };
}
const join = (...l) => l.reduce((a, b) => { const k = a.pos.length / 3; return { pos: a.pos.concat(b.pos), nor: a.nor.concat(b.nor), xt: a.xt.concat(b.xt), idx: a.idx.concat(b.idx.map((i) => i + k)) }; });

/* wing: x = thickness (out), -y = along the arm, z = to the front */
const chain = (l, k, th) => (p) => { const q = [p[0] / th, p[1], p[2]]; let d = 9; for (const [a, b, ra, rb] of l) { const e = cap(q, [0, -a[0], a[1]], [0, -b[0], b[1]], ra, rb); d = d > 8 ? e : smin(d, e, k); } return d * min(1, th * 1.25); };
const fin = (c, deg, l, a, b) => [[c[0], c[1]], [c[0] + cos(deg * D) * l, c[1] + sin(deg * D) * l], a, b];
const WC = [0, -.8, 0], PALM = [.82, 0];
const wingA = chain([[[0, 0], [.58, .03], .36, .5], [[.58, .03], [1.12, -.12], .5, .29], [[1.12, -.12], [1.52, -.27], .29, .07]], .16, .42);
/* open wing: a round front edge, feathers in steps along the back edge. No fingers. */
const wingB = chain([[[0, 0], [.6, .02], .31, .38], [[.6, .02], [.98, .02], .38, .3], fin([.9, .05], -2, .6, .26, .165), fin([.84, -.04], -19, .55, .26, .19), fin([.72, -.1], -37, .5, .26, .19), fin([.56, -.12], -56, .44, .25, .18), fin([.4, -.1], -76, .34, .24, .16)], .05, .34);
/* pointing wing: feathers closed to one long tip */
const wingC = chain([[[0, 0], [.6, .02], .31, .38], [[.6, .02], [.95, .0], .38, .29], fin([.85, .02], -3, .74, .28, .1), fin([.76, -.07], -17, .56, .25, .15), fin([.6, -.12], -36, .46, .25, .16), fin([.44, -.12], -58, .36, .24, .15)], .05, .34);

function* build() {
  const ao = (p, n) => { let o = 0, w = .5; for (let i = 1; i < 6; i++) { const h = .13 * i; o += (h - body([p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h])) * w; w *= .72; } return [clamp(1 - o * 1.5, .3, 1), 0, 0]; };
  const G = {};
  G.body = yield* skin(body, [0, 1.8, 0], 72, 56, 3, up, ao);
  const wx = (p) => [1, -p[1], p[2]], wn = 150, wm = 16;
  G.wing = yield* skin(wingA, WC, wn, wm, 1.9, flat(.42), wx); const b = yield* skin(wingB, WC, wn, wm, 1.9, flat(.5)), c = yield* skin(wingC, WC, wn, wm, 1.9, flat(.62)); G.wing.p1 = b.pos; G.wing.n1 = b.nor; G.wing.p2 = c.pos; G.wing.n2 = c.nor;
  const bz = (l) => (t) => { const u = 1 - t; return [0, 1, 2].map((k) => u * u * u * l[0][k] + 3 * u * u * t * l[1][k] + 3 * u * t * t * l[2][k] + t * t * t * l[3][k]); };
  const club = (e) => (t) => { const k = .075 + (e - .075) * (t * t * (3 - 2 * t)), q = t > .86 ? sqrt(max(0, 1 - ((t - .86) / .14) ** 2)) : 1; return [k * q, k * q]; };
  const curl = bz([[0, -.2, 0], [-.05, .64, 0], [.26, 1.3, 0], [.86, .66, 0]]); G.curl = tube(curl, (t) => { const k = .074 + .2 * t ** 1.8, q = t > .8 ? sqrt(max(0, 1 - ((t - .8) / .2) ** 2)) : 1; return [k * q, k * q]; }, 44, 22);
  G.plume = join(tube(bz([[0, -.2, 0], [.02, .42, 0], [-.12, .86, 0], [-.62, 1.0, 0]]), club(.185), 30, 18), tube(bz([[0, -.2, 0], [0, .4, .01], [.2, .72, .01], [.8, .8, .01]]), club(.17), 30, 18));
  G.ball = yield* skin((p) => hypot(...p) - 1, [0, 0, 0], 30, 20, 1.2, (a, q) => [cos(q) * sin(a), cos(q) * cos(a), sin(q)], (p) => [1, 0, 0]);
  const BP = [[-.4, -.05], [-.24, .045], [.0, .085], [.22, .02], [.37, -.01], [.47, .06]], BW = [.012, .088, .128, .1, .06, .004], cr = (a, b, c, d, u) => .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u), cat = (l, t, g) => { const q = t * 5, i = min(4, floor(q)), u = q - i, v = (j) => g(l[clamp(j, 0, 5)]); return cr(v(i - 1), v(i), v(i + 1), v(i + 2), u); };
  const bl = (t) => [cat(BP, t, (e) => e[0]), cat(BP, t, (e) => e[1]), 0], bow = (t) => { const p = bl(t); return [p[0], p[1], .035 - (p[0] * p[0] + p[1] * p[1]) / 2.5]; };
  G.brow = tube(bow, (t) => { const w = max(.003, cat(BW, t, (e) => e)); return [w, .012 + w * .48]; }, 44, 14, (t, x, y) => [1, t, x * (y > -.2 ? 1 : 9)]);
  G.arc = tube((t) => [(t - .5) * .4, .15 * (1 - (2 * t - 1) ** 2) - .05, 0], (t) => { const e = min(1, t * 12, (1 - t) * 12), q = .034 * sqrt(1 - (1 - e) ** 2) + .001; return [q, q]; }, 24, 10);
  const up3 = (p) => smin(cap([p[0] / 1.32, p[1], p[2]], [0, .075, .0], [0, -.045, .4], .2, .035), ell(p, [0, .02, -.02], [.27, .15, .16]), .1), lo3 = (p) => smin(cap([p[0] / 1.3, p[1], p[2]], [0, -.07, .02], [0, -.075, .3], .125, .035), ell(p, [0, -.05, 0], [.2, .1, .14]), .08);
  const cut = (k) => (p) => -.05 + k * p[0] * p[0], bk = (k) => (p) => max(up3(p), -(p[1] - cut(k)(p))), jw = (k) => (p) => max(lo3(p), p[1] - cut(k)(p) + .012);
  const two = function* (f, c, a, b, R) { const g = yield* skin(f(1.15), c, a, b, R, up), h = yield* skin(f(-.75), c, a, b, R, up); g.p1 = g.p2 = h.pos; g.n1 = g.n2 = h.nor; return g; };
  G.beak = yield* two(bk, [0, .07, .1], 60, 34, .8); G.jaw = yield* two(jw, [0, -.1, .08], 48, 24, .7);
  const ft = (p) => { let d = cap(p, [0, .1, 0], [0, .42, -.05], .11, .12); for (const [x, z] of [[-.23, .34], [.02, .46], [.25, .33]]) d = smin(d, cap(p, [0, .1, .02], [x, .085, z], .1, .088), .055); return smin(d, cap(p, [0, .1, 0], [0, .09, -.1], .09, .07), .05); };
  G.foot = yield* skin(ft, [0, .12, .04], 84, 22, .9, up);
  const tl = (p) => { const q = [p[0], p[1] * 1.7, p[2]]; let d = 9; for (const [x, z] of [[-.26, -.72], [0, -.86], [.26, -.72]]) { const e = cap(q, [0, 0, .1], [x, -.1, z], .42, .13); d = d > 8 ? e : smin(d, e, .08); } return d * .5; };
  G.tail = yield* skin(tl, [0, 0, -.2], 64, 16, 1.4, up);
  G.plane = { pos: [-5, 0, -5, 5, 0, -5, -5, 0, 5, 5, 0, 5], nor: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], xt: [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0], idx: [0, 2, 1, 1, 2, 3] };
  return G;
}

/* ---------- how light falls ---------- */
const VS = `attribute vec3 p0,n0,p1,n1,p2,n2,ex;uniform mat4 M,VP;uniform mat3 N;uniform vec4 mo,hd;varying vec3 vN,vW,vR,vE;
mat3 rot(vec3 a){float cy=cos(a.x),sy=sin(a.x),cx=cos(a.y),sx=sin(a.y),cz=cos(a.z),sz=sin(a.z);return mat3(cy,0.,-sy,0.,1.,0.,sy,0.,cy)*mat3(1.,0.,0.,0.,cx,sx,0.,-sx,cx)*mat3(cz,sz,0.,-sz,cz,0.,0.,0.,1.);}
void main(){vec3 p=p0,n=n0;vR=p0;vE=ex;
if(hd.w>1.5){p=mix(mix(p0,p1,mo.x),p2,mo.y);vR=p;n=normalize(mix(mix(n0,n1,mo.x),n2,mo.y)+1e-5);
float k=mo.w+1e-4,u=-p.y,a=k*u;vec2 c=vec2(sin(a),1.-cos(a))/k,t=vec2(cos(a),sin(a)),q=vec2(-sin(a),cos(a));vec2 r=c+q*p.z;vec2 m=t*(-n.y)+q*n.z;p=vec3(p.x,-r.x,r.y);n=vec3(n.x,-m.x,m.y);
k=mo.z+1e-4;u=-p.y;a=k*u;c=vec2(sin(a),-(1.-cos(a)))/k;t=vec2(cos(a),-sin(a));q=vec2(sin(a),cos(a));r=c+q*p.x;m=t*(-n.y)+q*n.x;p=vec3(r.y,-r.x,p.z);n=vec3(m.y,-m.x,n.z);}
else if(hd.w>.5){float s=smoothstep(1.3,2.3,p.y);mat3 R=rot(hd.xyz*s);vec3 o=vec3(0.,1.6,0.);p=R*(p-o)+o;n=R*n;}
vec4 w=M*vec4(p,1.);vW=w.xyz;vN=N*n;gl_Position=VP*w;}`;
const FS = `precision highp float;varying vec3 vN,vW,vR,vE;uniform vec3 cam,col,bel;uniform vec4 oc[14],par,pr2;uniform float mt,grain;
const vec3 L=vec3(-.43,.74,.52),F=vec3(.62,.18,.76);
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
if(mt>6.5){float h=par.x;vec2 q=vW.xz-par.zw;float a=exp(-dot(q*vec2(.62,.95),q*vec2(.62,.95))*(1.35+h*.8))*.36*(1.-min(h*.55,.6));float k=0.;for(int i=0;i<2;i++){vec2 d=(vW.xz-oc[i].xz)*vec2(2.1,1.9);k+=exp(-dot(d,d)*1.6)*oc[i].w;}a=1.-(1.-a)*(1.-min(k,1.)*.42);gl_FragColor=vec4(vec3(.10,.13,.14)*a,a);return;}
vec3 N=normalize(vN),V=normalize(cam-vW),c=col;float ao=vE.x,sp=.05,gl=0.;
if(mt>.5&&mt<1.5){ /* body: belly, cheeks, water */
vec2 b=vec2(vR.x/1.03,(vR.y-.88)/.84);float e=pow(pow(abs(b.x),2.25)+pow(abs(b.y),2.25),1./2.25);float w=fwidth(e)*1.1+.002;float m=vR.z>0.?1.-smoothstep(1.-w,1.+w,e):0.;
float ed=vR.z>0.?exp(-pow((e-1.012)/.02,2.)):0.;vec3 be=bel;
float wl=.1+par.x*1.7+.045*sin(vR.x*4.6+par.y*2.6)+.02*sin(vR.x*9.-par.y*3.7);float ww=fwidth(vR.y)+.003;float wm=(1.-smoothstep(wl-ww,wl+ww,vR.y))*step(.004,par.x);vec3 wc=mix(vec3(.03,.27,.62),vec3(.13,.55,.88),clamp((vR.y-.1)/1.6,0.,1.));wc+=vec3(.25,.3,.3)*exp(-pow((vR.y-wl+.03)/.022,2.));
vec2 g=vec2(vR.x*5.,vR.y*5.-par.y*1.7);vec2 gi=floor(g),gf=fract(g)-.5;float bh=hash(gi);wc+=vec3(.18,.24,.24)*smoothstep(.16*bh+.03,.16*bh-.02,length(gf-vec2(bh-.5,fract(bh*7.)-.5)*.5))*step(.6,bh);
be=mix(be,wc,wm*.94);
for(int i=0;i<2;i++){vec3 q=vR-vec3(i==0?-.86:.86,2.12,.84);c=mix(c,c*.6+vec3(.17,.055,.05),exp(-dot(q,q)*17.)*par.z*.85);}
c=mix(c,be,m);ao*=1.-ed*.32;sp=mix(sp,.03,m);if(m>.5&&wm>.5)gl=.35;}
else if(mt>1.5&&mt<2.5){ /* wing: feather lines when it is folded */
float u=vE.y,v=vE.z,l=0.;for(int i=0;i<2;i++){float fi=float(i);float q=u-(.74+fi*.27+.105*abs(cos((v+.05*fi)*10.2))-.32*(v+.05)*(v+.05));l=max(l,exp(-pow(q/.017,2.))*smoothstep(.42-fi*.13,.32-fi*.13,abs(v+.04+fi*.08)));l=max(l,.0);c*=1.-.10*smoothstep(0.,.16,q)*smoothstep(.3,.0,q)*par.x;}c*=1.-l*.42*par.x*step(0.,vR.x);
float op=1.-par.x;vec2 q=vec2(-vR.y-.3,vR.z-.18);float an=atan(q.y,q.x),ra=length(q);float e1=ra-(.66+.075*abs(cos(an*4.6+.35))),e2=ra-(.4+.06*abs(cos(an*5.6)));float in1=smoothstep(.32,.12,an)*smoothstep(-1.75,-1.5,an);
c*=1.-op*in1*(.36*exp(-pow(e1/.016,2.))+.13*smoothstep(0.,.02,e1)*smoothstep(.2,.02,e1)+.26*exp(-pow(e2/.014,2.)));}
else if(mt>2.5&&mt<3.5){ /* eye: par = big, look x, look y */
vec2 q=vR.xy;float R=mix(1.02,.64,par.x);vec2 pc=par.yz*mix(.0,.34,par.x);float d=length(q-pc)/R,w=fwidth(d)*1.2;vec3 ir=mix(vec3(.003,.006,.010),vec3(.03,.115,.15),smoothstep(-.1,-.95,(q-pc).y/R)*smoothstep(.2,.62,d));ir=mix(ir,vec3(.004,.008,.012),smoothstep(.8,.95,d));
vec3 wh=mix(vec3(.93,.94,.93),vec3(.55,.6,.62),smoothstep(.5,1.,length(q)));c=mix(ir,wh,smoothstep(1.-w,1.+w,d));c=mix(c,vec3(.02,.05,.06),smoothstep(.93,.97,length(q))*step(.2,par.x));
float h1=length((q-pc-vec2(par.w*.26,.36)*R)/R),h2=length((q-pc-vec2(-par.w*.3,-.42)*R)/R);float hw=fwidth(h1);c=mix(c,vec3(1.),(1.-smoothstep(.23-hw,.23+hw,h1)));c+=vec3(.3)*(1.-smoothstep(.09,.15,h2));
gl_FragColor=vec4(pow(c,vec3(1./2.2)),1.);return;}
else if(mt>3.5&&mt<4.5){float q=abs(vE.z);float v=vE.y;c*=1.-.3*exp(-pow(q/.07,2.))*smoothstep(.06,.2,v)*smoothstep(.98,.7,v);}
else if(mt>4.5&&mt<5.5){sp=.09;}
else if(mt>5.5){sp=.0;}
float o=ao,sh=1.;for(int i=0;i<14;i++){if(oc[i].w<=0.)continue;vec3 r=oc[i].xyz-vW;float l2=dot(r,r),l=sqrt(l2),R=oc[i].w;o*=1.-clamp(dot(N,r)*R*R/(l2*l)*.85,0.,.86);
float b=dot(r,L),h=b*b-l2+R*R,d=sqrt(max(0.,R*R-h))-R,t=b-sqrt(max(h,0.));if(b>0.)sh*=mix(1.,smoothstep(0.,1.,clamp(3.2*d/max(t,.02),0.,1.)),.62);}
o*=1.-.45*clamp(-N.y,0.,1.)*exp(-max(vW.y,0.)*1.5);
float nl=dot(N,L),d=smoothstep(-.42,1.05,nl);d*=mix(1.,d,.35);float f=max(0.,dot(N,F)*.5+.5);
vec3 am=mix(vec3(.25,.245,.235),vec3(.37,.40,.42),N.y*.5+.5);
vec3 r=c*(am*o+vec3(1.02,1.,.965)*d*.74*mix(1.,sh,.8)*mix(1.,o,.25)+vec3(.95,.98,1.)*f*f*.17*o);
float nv=max(dot(N,V),0.);r+=(vec3(.10,.135,.15)*.55+c*.35)*pow(1.-nv,3.2)*o*(.45+.55*max(N.y+.35,0.));
r+=sp*pow(max(dot(N,normalize(L+V)),0.),9.)*sh*o;r+=gl*pow(max(dot(N,normalize(L+V)),0.),60.)*vec3(1.);
r*=1.+(hash(floor(gl_FragCoord.xy))-.5)*grain;
gl_FragColor=vec4(pow(max(r,0.),vec3(1./2.2)),1.);}`;

const lin = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
const LOOK = {
  amber: { t: 'Rig gold', body: '#d2932f', plume: '#1d5a49', brow: '#f3ead6', belly: '#f4e9d4', beak: '#dfa143', foot: '#cf8f2f' },
  violet: { t: 'Violet', body: '#7f7eae', plume: '#e39a3a', brow: '#f2e8d8', belly: '#f3e8d8', beak: '#7c7cac', foot: '#7473a3' },
  dark: { t: 'Charcoal', body: '#4a4f58', plume: '#6fcfc9', brow: '#f5f4f1', belly: '#f3e9d9', beak: '#5a606b', foot: '#4c515b' },
  green: { t: 'Leaf green', body: '#4f9a63', plume: '#e8a53a', brow: '#f4ecd9', belly: '#f4edda', beak: '#e3a546', foot: '#d6963a' },
  blue: { t: 'Water blue', body: '#4a86b8', plume: '#f0b040', brow: '#f3f1ea', belly: '#eef3f5', beak: '#e6a64a', foot: '#d9973c' },
  teal: { t: 'Deep teal', body: '#3a6d79', plume: '#de5a49', brow: '#eee6d5', belly: '#e6f0f1', beak: '#64748a', foot: '#5f6d80' },
};
for (const k in LOOK) for (const q of ['body', 'plume', 'brow', 'belly', 'beak', 'foot']) LOOK[k][q + 'L'] = lin(LOOK[k][q]);
const C = { mouth: [.16, .018, .02], tongue: [.62, .16, .15], line: [.006, .016, .022] };

let gl, cv, prog, U = {}, G, bad = false, ready = false;
function start() {
  if (ready || bad) return ready;
  cv = document.createElement('canvas'); gl = cv.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl) { bad = true; return false; }
  gl.getExtension('OES_standard_derivatives');
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); return o; };
  prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, '#extension GL_OES_standard_derivatives : enable\n' + FS));
  ['p0', 'n0', 'ex', 'p1', 'n1', 'p2', 'n2'].forEach((a, i) => gl.bindAttribLocation(prog, i, a)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog)); gl.useProgram(prog);
  for (const u of ['M', 'VP', 'N', 'mo', 'hd', 'cam', 'col', 'bel', 'oc', 'par', 'mt', 'grain']) U[u] = gl.getUniformLocation(prog, u);
  if (!G) { const it = build(); let x; while (!(x = it.next()).done); G = x.value; }
  for (const k in G) { const g = G[k], n = g.pos.length / 3, all = [g.pos, g.nor, g.xt, g.p1, g.n1, g.p2, g.n2].filter(Boolean), w = all.length * 3, a = new Float32Array(n * w); all.forEach((l, j) => { for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) a[i * w + j * 3 + q] = l[i * 3 + q]; }); g.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, g.vb); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); g.ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(g.idx), gl.STATIC_DRAW); g.n = g.idx.length; g.w = w; }
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ready = false; }); cv.addEventListener('webglcontextrestored', () => { ready = false; bad = false; start(); });
  return (ready = true);
}
/* The same, in small pieces: a weak phone worked on the shapes for seconds in one go, and nothing could be tapped (30 Dec 2026). */
let coming = null;
const prepare = () => coming ||= (async () => {
  const rest = () => new Promise((ok) => setTimeout(ok)), it = build(); let x, from = performance.now();
  while (!G && !(x = it.next()).done) if (performance.now() - from > 14) { await rest(); from = performance.now(); }
  G ||= x.value; await rest(); return start();
})();
let last;
function put(g, m, col, mt, { par = [0, 0, 0, 0], mo = [0, 0, 0, 0], hd = [0, 0, 0, 0], oc } = {}) {
  if (last !== g) { last = g; gl.bindBuffer(gl.ARRAY_BUFFER, g.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ib); for (let i = 0; i < 7; i++) if (i * 3 < g.w) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, g.w * 4, i * 12); } else { gl.disableVertexAttribArray(i); gl.vertexAttrib3f(i, 0, 0, 1); } }
  gl.uniformMatrix4fv(U.M, false, m); gl.uniformMatrix3fv(U.N, false, itm(m)); gl.uniform3fv(U.col, col); gl.uniform1f(U.mt, mt); gl.uniform4fv(U.par, par); gl.uniform4fv(U.mo, mo); gl.uniform4fv(U.hd, hd);
  const a = new Float32Array(56); (oc || []).forEach((s, i) => a.set(s, i * 4)); gl.uniform4fv(U.oc, a); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_SHORT, 0);
}

/* ---------- feelings: where every part wants to be ---------- */
/* wing = [lift, forward, twist, curl to the body, bend, hand, point] (degrees) */
const SHO = [1.27, 1.74, .32], W0 = [43, 26, -25, 1.35, -.26, 0, 0];
const BASE = { yaw: -25, y: 0, lean: 0, pit: 0, sq: 0, hy: 0, hp: 0, hr: 0, px: 0, pz: 0, pl: 1, eL: 1, eR: 1, big: 0, lx: 0, ly: 0, arc: 0, arcL: 0, arcR: 0, bu: 0, ba: 0, bl: 0, mo: 0, ch: .8, wa: 0, tw: 0, tp: 0, fly: 0, flz: 0, flr: 0, fry: 0, frz: 0, frr: 0, go: 0, dn: 0, rol: 0, tg: 0, l: W0, r: W0 }; // on the page, in parts of its own size: go = how far it has walked, dn = how far it went down behind the edge; rol = turned over (degrees); tg = tongue out
const TAU = 2 * PI, sw = (t, s, f = 0) => sin((t / s + f) * TAU), up1 = (x) => max(0, x), voice = (t) => clamp(.42 + .34 * sin(t * 11.3) + .24 * sin(t * 17.9 + 1) + .2 * sin(t * 5.1), .04, 1);
const PACE = .48;
const HAND = [112, 0, 92, 0, .32, 1, 0], ease = (x) => x * x * (3 - 2 * x);
const MOOD = {
  calm: (t) => ({ hr: 2 * sw(t, 5), hy: 5 * sw(t, 7.3), l: [43 + 1.5 * sw(t, 3.6), 26, -25, 1.35, -.26, 0, 0], r: [43 + 1.5 * sw(t, 3.6), 26, -25, 1.35, -.26, 0, 0] }),
  hello: (t) => ({ mo: .7, hr: -6, lean: 2, bu: .9, ch: 1, l: [66 + 13 * sw(t, .62), 18, 100, -.3, 1.1, 1, 0] }),
  listen: (t) => ({ hr: -13, hy: -6, big: 1, lx: .9, ly: .1, bu: .5, bl: .3, px: 3 * sw(t, .5), pz: 5 * sw(t, .42), l: [83, -3, 130, 1.9, .49, .8, 0], sq: .004 * sw(t, .5) }),
  think: (t) => ({ big: .85, lx: .7 * sw(t, 4.2), ly: .55, hp: -5, hy: 7 * sw(t, 4.2), bu: .4, bl: .35, spin: 1, wa: ease(clamp((t % 6.4) / 5, 0, 1)) * (t % 6.4 > 5.9 ? ease((6.4 - t % 6.4) / .5) : 1), l: [129, 18, 130, 1.18, .28, .5, 0] }),
  talk: (t) => ({ mo: voice(t) * .85, hr: 4 * sw(t, 2.4), hy: 6 * sw(t, 3.1), bu: .35 + .3 * sw(t, 1.7), l: [60 + 8 * sw(t, 1.5), 20, 100, -.3, 1 + .12 * sw(t, 1.1), 1, 0], r: [46 + 9 * up1(sw(t, 2.2)), 26, -30, 1.2, -.2, .1, 0] }),
  happy: (t) => { const j = abs(sin(t * 3.1)), k = 1 - exp(-j * 4); return { y: .62 * j, sq: j < .16 ? -.055 * (1 - j / .16) : .02, mo: .75, arcL: 1, arcR: 1, bu: .9, ch: .9, lean: 4 * sin(t * 3.1), l: [71 + 16 * .7 * sw(t, .5), 16, 100, -.24, 1.1, 1, 0], r: [71 + 16 * .7 * sw(t, .5), 16, 100, -.24, 1.1, 1, 0], fly: .34 * k, flz: .72 * k, flr: -66 * k, fry: .34 * k, frz: .72 * k, frr: -66 * k, tw: 14 * sw(t, .4) }; },
  money: (t) => ({ mo: .7, arcL: 1, arcR: 1, bu: .8, ch: .9, y: .05 * abs(sw(t, 1.2)), hr: 5 * sw(t, 1.6), l: [71 + 6 * sw(t, .9), 16, 100, -.24, 1.1, 1, 0], r: [71 + 6 * sw(t, .9, .3), 16, 100, -.24, 1.1, 1, 0] }),
  saved: (t) => ({ mo: .5, arcR: 1, bu: .6, hr: 6, lean: -2, ch: .8, l: [71 + 5 * .7 * sw(t, 1.4), 16, 100, -.24, 1.1, 1, 0] }),
  party: (t) => ({ mo: .8, arcL: 1, arcR: 1, ch: .9, bu: .9, lean: 9 * sw(t, .84), y: .16 * abs(sw(t, .84)), hr: -7 * sw(t, .84), yaw: -25 + 12 * sw(t, 1.68), l: [71 + 26 * .7 * sw(t, .42), 16, 100, -.24, 1.1, 1, 0], r: [71 + 26 * .7 * sw(t, .42, .5), 16, 100, -.24, 1.1, 1, 0], fly: .5 * up1(sw(t, .84)), flz: .5 * up1(sw(t, .84)), flr: -42 * up1(sw(t, .84)), fry: .5 * up1(-sw(t, .84)), frz: .5 * up1(-sw(t, .84)), frr: -42 * up1(-sw(t, .84)), tw: 12 * sw(t, .42) }),
  alert: (t) => ({ mo: .3, hr: -3, hy: -8, lx: -.6, bu: .55, pl: 1.05, pz: 4 * sw(t, .5), l: [89 + 2 * sw(t, .9), 25 + 5 * sw(t, .9), 107, -.05, .07, 0, 1] }),
  worry: (t) => ({ ba: 1, bu: .35, hr: 3, hp: 4, sq: -.012, ch: .8, lx: -.3 + .3 * sw(t, 2.6), px: 8, y: 0, yaw: -22 + .7 * sw(t, .17), l: [41, 61, -11, .99, .59, .28, 0], r: [41, 61, -11, .99, .59, .28, 0] }),
  wow: (t) => ({ big: 1, mo: 1, bu: 1.5, sq: .035, pl: 1.14, hp: -5, l: [67 + 3 * sw(t, .3), 18, -66, .46, .39, .7, 0], r: [67 + 3 * sw(t, .3), 18, -66, .46, .39, .7, 0] }),
  sorry: (t) => ({ ba: 1.15, bu: .1, hp: 13, hr: -5, ly: -.8, ch: .8, px: 26, pz: -6, sq: -.02, l: [39, 60, -11, 1.02, .59, .24, 0], r: [39, 60, -11, 1.02, .59, .24, 0], fry: 0, frz: .05 + .05 * sw(t, 1.6), frr: -4 + 4 * sw(t, 1.6) }),
  walk: (t) => { const a = sw(t, .8), b = -a; return { yaw: -42, mo: .3, lx: -.5, lean: 4.5 * a, y: .06 * abs(sw(t, .8)), hy: 4 * a, tw: -9 * a, l: [47 + 7 * a, 26 + 12 * b, -25, 1.2, -.24, .1, 0], r: [47 - 7 * a, 26 + 12 * a, -25, 1.2, -.24, .1, 0], fly: .28 * up1(sw(t, .8, .25)), flz: .34 * a, flr: -24 * up1(a), fry: .28 * up1(-sw(t, .8, .25)), frz: .34 * b, frr: -24 * up1(b) }; },
  /* in the air: both wings beat together, the feet hang back, the body follows the beat. "off" = the other way */
  fly: (t) => { const w = sw(t, .3), d = sw(t, .3, .18); return { yaw: -46, mo: .35, bu: .7, lean: 4, pit: 15, hp: -14, y: .2 - .15 * d, sq: .012 * d, px: 16, l: [74 + 48 * w, 4, 84, -.15 - .35 * d, .3, .6, 0], r: [74 + 48 * w, 4, 84, -.15 - .35 * d, .3, .6, 0], fly: .34, flz: -.55, flr: 58, fry: .26, frz: -.62, frr: 64, tp: -12 + 5 * d }; },
  flyoff: (t) => ({ ...MOOD.fly(t), yaw: 46, lean: -4 }),
  /* talks to the one on its other side: the bubble on the Home page */
  tell: (t) => { const m = MOOD.talk(t); return { ...m, yaw: 24, l: m.r, r: m.l }; },
  sleep: (t) => ({ arcL: -1, arcR: -1, hp: 9, hr: 6, y: -.17, sq: -.03 + .022 * sw(t, 4.2), px: 20 + 3 * sw(t, 4.2), pz: 14, bu: -.35, ch: .7, l: [43 + 2 * sw(t, 4.2), 26, -25, 1.35, -.26, 0, 0], r: [43 + 2 * sw(t, 4.2), 26, -25, 1.35, -.26, 0, 0], fly: .22, flz: .62, flr: -72, fry: .22, frz: .62, frr: -72 }),
  still: () => ({}),
  /* ---- like a real bird (owner, 30 Dec 2026): thinks while it walks up and down, laughs, eats, drinks, writes, claps, cleans its feathers */
  pace: (t) => { const q = (t + 1.5) % 8.4, out = q < 4.2, u = q % 4.2, walk = u < 3, k = out ? 1 : -1, a = walk ? 1 : 0, w = sw(t, .62) * a, x = (walk ? ease(clamp(u / 3, 0, 1)) * 2 - 1 : 1) * k * PACE;
    return { go: x, yaw: walk ? 64 * k : 64 * k - 88 * k * ease(clamp((u - 3) / .5, 0, 1)), y: .07 * abs(w), lean: -3 * w, pit: 5 * a, hp: walk ? 6 + 5 * sw(t, .31) * a : -9, hy: walk ? 0 : 9 * sw(t, 1.2), hr: walk ? 0 : 8 * k, big: walk ? .25 : .85, lx: walk ? .4 * k : .6 * sw(t, 1.2), ly: walk ? -.2 : .7, bu: walk ? .1 : .6, bl: .4, spin: walk ? 0 : 1,
      tw: (walk ? 17 : 7) * sw(t, walk ? .62 : .5), tp: 6 * sw(t, .31) * a, l: walk ? [44, 52, -25, 1.2, -.1, 0, 0] : [129, 18, 130, 1.18, .28, .5, 0], r: [44, 30 + 4 * w, -25, 1.25, -.24, 0, 0], fly: .3 * up1(sw(t, .62, .25)) * a, flz: .36 * w, flr: -24 * up1(w), fry: .3 * up1(-sw(t, .62, .25)) * a, frz: -.36 * w, frr: -24 * up1(-w) }; },
  laugh: (t) => { const q = t % 3.4, big = q < 2.3 ? 1 : .35, h = abs(sin(t * 11)) * big; return { mo: .35 + .7 * h, arcL: 1, arcR: 1, bu: 1.1, ch: 1, hp: -13 * big + 5 * h, hr: 5 * sw(t, 1.1), lean: 3 * sw(t, .55) * big, pit: -5 * big, y: .05 * h, sq: .03 * h - .012, tw: 8 * sw(t, .28) * big, px: 8 * h, l: [47, 60, -11, 1.5, .5, .3, 0], r: [47, 60, -11, 1.5, .5, .3, 0] }; },
  eat: (t) => { const q = t % 4.2, n = q < 2.4, d = n ? up1(sin(q / .8 * TAU - .9)) ** .7 : 0; return { yaw: -62, y: .1 * d, pit: 13 + 21 * d, hp: n ? 8 + 24 * d : -6, tp: 8 + 20 * d, tw: 4 * sw(t, .5), mo: n ? .05 + .2 * (1 - d) : .16 + .16 * sin(t * 19), arcL: n ? 0 : 1, arcR: n ? 0 : 1, ly: n ? -.8 : 0, lx: -.5, ch: 1, px: -30 * d, l: [43, 22, -25, 1.35, -.26, 0, 0], r: [43, 22, -25, 1.35, -.26, 0, 0] }; },
  drink: (t) => { const q = t % 4, d = q < 1.4 ? ease(clamp(q / .5, 0, 1)) : 1 - ease(clamp((q - 1.4) / .5, 0, 1)), up = q > 1.8 ? ease(clamp((q - 1.8) / .4, 0, 1)) * (1 - ease(clamp((q - 3.5) / .45, 0, 1))) : 0; return { yaw: -62, y: .1 * d, pit: 12 + 22 * d - 9 * up, hp: 6 + 28 * d - 38 * up, tp: 18 * d, mo: up ? .12 + .1 * sin(t * 9) : .12 * d, arcL: up > .6 ? 1 : 0, arcR: up > .6 ? 1 : 0, ly: -.6 * d, lx: -.5, ch: .9, wa: .12 * up, px: -32 * d, l: [43, 22, -25, 1.35, -.26, 0, 0], r: [43, 22, -25, 1.35, -.26, 0, 0] }; },
  write: (t) => { const q = t % 5, up = q > 3.9; return { yaw: -16, hp: up ? -7 : 17, hy: up ? 9 : -5 + 5 * sw(t, 1.6), hr: up ? -9 : 5, ly: up ? .7 : -.8, lx: up ? .5 : .3 * sw(t, 1.6), big: up ? .8 : .3, bu: up ? .6 : .1, bl: .3, spin: up ? 1 : 0, l: [39, 60, -11, 1.02, .59, .24, 0], r: up ? [86, 20, 112, 1.1, .3, .5, 1] : [45 + 3 * sw(t, .33), 60 + 3 * sw(t, .21), -8, .95 + .12 * sw(t, 1.6), .55, .3, .4] }; },
  clap: (t) => { const c = .5 + .5 * sin(t * 12), j = abs(sin(t * 4)); const w = [44 + 16 * (1 - c), 64 - 14 * (1 - c), -11 + 40 * (1 - c), 1.15 - 1.25 * (1 - c), .6 - .2 * (1 - c), .5, 0]; return { yaw: -12, y: .22 * j, sq: j < .18 ? -.04 : .012, mo: .7, arcL: 1, arcR: 1, bu: .9, ch: 1, hr: 5 * sw(t, 1.4), lean: 3 * sw(t, 1.57), tw: 12 * sw(t, .4), l: w, r: w }; },
  no: (t) => { const q = t % 3.2, k = q < 2.1 ? 1 : 0; return { ba: 1, bu: .3, hy: 24 * sw(t, .72) * k, hp: 5, mo: .06, lx: k ? 0 : -.3, ch: .7, px: 6, pz: 8 * sw(t, .72) * k, l: [41, 61, -11, .99, .59, .28, 0], r: [41, 61, -11, .99, .59, .28, 0] }; },
  preen: (t) => { const q = t % 4.6, d = ease(clamp(q / .6, 0, 1)) * (1 - ease(clamp((q - 3.6) / .6, 0, 1))), n = sin(t * 15) * d; return { yaw: -30 + 10 * d, hy: -70 * d, hp: 24 * d + 3 * n, hr: -13 * d, arcL: d > .7 ? 1 : 0, arcR: d > .7 ? 1 : 0, mo: .12 + .14 * up1(n), sq: -.01 * d, l: [43 + 30 * d, 10, -25 + 30 * d, .7, -.2, .25 * d, 0], tw: 7 * sw(t, .6), px: 5 * n }; },
  stretch: (t) => { const q = t % 5, d = ease(clamp(q / 1, 0, 1)) * (1 - ease(clamp((q - 2.7) / .8, 0, 1))), s1 = q > 3.5 && q < 4.3 ? sin(t * 32) : 0; return { yaw: -25 + 5 * s1, sq: .05 * d, hp: -16 * d, mo: .95 * d, arcL: d > .5 ? -1 : 0, arcR: d > .5 ? -1 : 0, bu: .5 * d, tp: 18 * d, hr: 7 * s1, tw: 14 * s1, px: 10 * d, l: [43 + 74 * d + 5 * s1, 26 - 22 * d, -25 + 110 * d, 1.35 - 1.5 * d, -.26, .9 * d, 0], r: [43 + 74 * d + 5 * s1, 26 - 22 * d, -25 + 110 * d, 1.35 - 1.5 * d, -.26, .9 * d, 0], frz: -.3 * d, frr: 20 * d }; },
  /* ---- naughty (owner, 31 Dec 2026: "innum settai"). Each one is a small story and ends as it began */
  peek: (t) => { // goes down behind the card, looks over the edge, and jumps out
    if (t < 1.2) return { dn: t < .25 ? 0 : 1.05, y: t < .25 ? .12 : 0, big: .6, arcL: t > .3 ? 1 : 0, arcR: t > .3 ? 1 : 0 };
    if (t < 3.7) return { dn: .35 + .015 * sw(t, .9), yaw: -6, big: 1, lx: t < 2.2 ? -1 : t < 3.1 ? 1 : 0, hy: t < 2.2 ? -16 : t < 3.1 ? 16 : 0, bu: 1.2, hr: 5 * sw(t, 1.7), pz: 8 * sw(t, .8) };
    if (t < 4.15) return { dn: 1, big: 1 };
    return { ...MOOD.happy(t - 4.15), y: .5 * abs(sin((t - 4.15) * 3.1)), yaw: -14 }; },
  slip: (t) => { // nearly falls off the edge, hangs there, climbs back and wipes its head
    const f = [92 + 40 * sin(t * 21), 4, 84, -.2, .3, .6, 0];
    if (t < .7) return { yaw: 30, lx: .5, hr: 4, tw: 8 * sw(t, .4) };
    if (t < 2.3) { const g = clamp((t - .7) / 1.5, .25, 1), w = sin(t * 8.5) * g; return { yaw: 18, lean: 17 * w, rol: 11 * w, big: 1, mo: .55, bu: 1.4, sq: .02, l: f, r: f, tw: 20 * w, frr: -40 * up1(w), fry: .3 * up1(w), flr: -40 * up1(-w), fly: .3 * up1(-w) }; }
    if (t < 3.5) return { dn: .3 + .02 * sin(t * 12), rol: 7 * sin(t * 6), yaw: -6, big: 1, mo: .9, bu: 1.6, ba: .4, ly: .5, l: [84, 24, 100, -.2, .9, 1, 0], r: [84, 24, 100, -.2, .9, 1, 0] };
    if (t < 4.1) return { y: .25, sq: .03, mo: .3, big: .5, l: f, r: f };
    return { yaw: -14, arcL: 1, arcR: 1, mo: .28, hp: -5, sq: -.02 + .015 * sw(t, .6), hr: 6 * sw(t, .9), l: [128, 24 + 9 * sw(t, .45), 128, 1.1, .3, .6, 0] }; },
  chase: (t) => { // runs after its own tail, one way, then the other, and is dizzy
    const run = { y: .09 * abs(sin(t * 15)), tw: 30, tp: 14, hy: -34, hp: 9, mo: .4, big: .4, pit: 8, fly: .25 * up1(sin(t * 15)), fry: .25 * up1(-sin(t * 15)), l: [66, 20, 40, .5, 0, .3, 0], r: [66, 20, 40, .5, 0, .3, 0] };
    if (t < .8) return { hy: -72, hp: 10, lx: -1, bu: .8, tw: 22 * sw(t, .3) };
    if (t < 2.6) return { ...run, yaw: -25 + 720 * ease(clamp((t - .8) / 1.6, 0, 1)) };
    if (t < 3) return { yaw: 695, hy: 60, lx: 1, bu: .9, tw: -20 };
    if (t < 4.6) return { ...run, hy: 34, tw: -30, yaw: 695 - 720 * ease(clamp((t - 3) / 1.4, 0, 1)) };
    return { lean: 9 * sin(t * 5), hr: 11 * cos(t * 5), hy: 12 * sin(t * 5), lx: sin(t * 9), ly: cos(t * 9), big: 1, mo: .25, sq: -.02, ba: .3, tw: 10 * sin(t * 5) }; },
  sneeze: (t) => { // a … a … tchoo! feathers fly
    if (t < 1.9) { const n = t < .7 ? .4 : t < 1.3 ? .7 : 1; return { yaw: -14, hp: -19 * n, mo: .25 + .35 * n, arcL: n > .5 ? -1 : 0, arcR: n > .5 ? -1 : 0, bu: 1.2 * n, sq: .03 * n, ch: 1, px: 14 * n, l: [43 + 14 * n, 26, -25, 1.35, -.26, 0, 0], r: [43 + 14 * n, 26, -25, 1.35, -.26, 0, 0] }; }
    if (t < 2.25) return { yaw: -10, hp: 32, pit: 17, mo: 1.1, arcL: 1, arcR: 1, ba: .5, sq: -.07, y: .12, px: -40, tp: 26, l: [76, -16, 60, .2, 0, .5, 0], r: [76, -16, 60, .2, 0, .5, 0] };
    if (t < 3.3) return { yaw: -14, big: 1, bu: 1.3, mo: .12, lx: t < 2.8 ? -.8 : .8, pl: 1.15, pz: 26 * sin(t * 16) * (3.3 - t) };
    return { yaw: -14, arcL: 1, arcR: 1, mo: .2, hr: -8, hp: 5, l: [120, 24, 120, 1.25, .5, .5, 0] }; },
  knock: (t) => { // pecks at the card, tok tok tok, listens, and laughs at you
    const q = t < 1.9 ? t : t - 1.9, hit = t < 3.8 && q > .3 && q < 1.25, d = hit ? up1(sin((q - .3) * 20)) : 0;
    if (t < 3.8) return { yaw: 58, pit: 14 + 22 * d, hp: 4 + 27 * d, tp: 6 + 18 * d, y: .06 * d, px: -26 * d, mo: .04, ly: hit ? -.8 : .3, hr: hit ? 0 : 17, big: hit ? .2 : 1, bu: hit ? 0 : 1, tw: 6 * sw(t, .4) };
    return { ...MOOD.laugh(t - 3.8), yaw: -10 }; },
  rasp: (t) => t > 2.7 ? { ...MOOD.laugh(t - 2.7), yaw: -10 } : { yaw: -6 + 7 * sin(t * 9), lean: 5 * sin(t * 9), hr: 10, hp: -3, mo: .5, tg: 1 + .16 * sin(t * 24), arcR: 1, bl: .7, bu: .5, big: .3, tw: 22 * sin(t * 13), px: 12 * sin(t * 9), l: [92, 6, 112, .9, .5, 1, 0], r: [92, 6, 112, .9, .5, 1, 0] }, // tongue out, one eye shut, both hands at the ears
  groove: (t) => { const a = sw(t, .92), h = abs(sw(t, .92)), k = floor(t / 1.84) % 2 ? 1 : -1; return { yaw: 26 * a * k - 6, lean: 9 * a, rol: 3.5 * a, y: .17 * h, sq: h < .3 ? -.035 : .01, hr: -11 * a, hp: 5 * sw(t, .46), arcL: 1, arcR: 1, mo: .28 + .2 * h, ch: 1, tw: 20 * a, px: 20 * sw(t, .46), l: [66 + 34 * a, 16, 100, -.24, 1.1, 1, 0], r: [66 - 34 * a, 16, 100, -.24, 1.1, 1, 0], fly: .4 * up1(a), flr: -30 * up1(a), fry: .4 * up1(-a), frr: -30 * up1(-a) }; },
  toss: (t) => { // throws a coin up and catches it; the last one it hides behind its back and looks away
    if (t > 3.9) return { yaw: -8, lx: t < 4.6 ? -1 : 1, ly: .5, bu: .7, mo: .12, hr: 6 * sw(t, 1.2), hp: -7, l: [44, 58, -25, 1.2, -.1, 0, 0], r: [44, 58, -25, 1.2, -.1, 0, 0], tw: 12 * sw(t, .5) };
    const q = t % 1.3, up = q > .25 && q < 1.12; return { yaw: -12, hp: up ? -13 : 3, ly: up ? 1 : -.4, lx: .5, big: .6, bu: .5, mo: .2, y: q < .3 ? .06 : 0, sq: q < .2 ? -.03 : .01, r: [q > .2 && q < .42 ? 104 : 76, 22, 100, -.2, 1, 1, 0], tw: 8 * sw(t, .5) }; },
  stand: (t) => { // stands on its head, the feet kick in the air
    if (t < .5) return { sq: -.06, hp: 16, ly: -.6, yaw: -8, bu: .4 };
    if (t < 4.1) return { rol: 180, dn: .03, yaw: -4, arcL: t % 2 > 1.5 ? 1 : 0, arcR: t % 2 > 1.5 ? 1 : 0, big: .5, mo: .5, lean: 5 * sw(t, 1.1), l: [100, 10, 100, -.1, .5, .8, 0], r: [100, 10, 100, -.1, .5, .8, 0], fly: .12, flz: .34 * sw(t, .5), flr: -34 * sw(t, .5), fry: .12, frz: -.34 * sw(t, .5), frr: 34 * sw(t, .5), tw: 12 * sw(t, .7) };
    return { yaw: -10, y: t < 4.5 ? .3 : 0, mo: .7, arcL: 1, arcR: 1, ch: 1, l: [108, 8, 100, -.24, .8, 1, 0], r: [108, 8, 100, -.24, .8, 1, 0], tw: 10 * sw(t, .4) }; },
  doze: (t) => { // nods off, starts up, and acts as if nothing was
    if (t < 3.3) return { ...MOOD.sleep(t), y: 0, fly: 0, flz: 0, flr: 0, fry: 0, frz: 0, frr: 0, hp: 6 + 15 * ease((t / 1.1) % 1), lean: 7 * clamp(t / 3, 0, 1), yaw: -14 };
    if (t < 4.2) return { ...MOOD.wow(t), y: t < 3.65 ? .5 : 0, yaw: -10, pl: 1.2 };
    return { yaw: -8, lx: t < 5 ? -1 : 1, ly: .55, bu: .8, mo: .1, hp: -7, hr: 5 * sw(t, 1.2), l: [44, 58, -25, 1.2, -.1, 0, 0], r: [44, 58, -25, 1.2, -.1, 0, 0] }; },
  tickle: (t) => ({ ...MOOD.laugh(t), yaw: -12 + 16 * sin(t * 13), lean: 9 * sin(t * 13), rol: 4 * sin(t * 13), y: .16 * abs(sin(t * 9)), fly: .25 * up1(sin(t * 13)), fry: .25 * up1(-sin(t * 13)) }),
};
const PART = {
  crest: () => ({ spin: 1 }), eyes: (t) => { const q = floor(t / 1.1) % 6; return [{ lx: -1 }, { lx: 1 }, { big: 1, lx: -.8 }, { big: 1, ly: .8 }, { arcL: 1, arcR: 1 }, { arcR: 1 }][q]; },
  brows: (t) => [{ bu: 1.5 }, { ba: 1 }, { bl: .8 }, { bu: -.4 }][floor(t / .9) % 4], beak: (t) => ({ mo: voice(t) }),
  wings: (t) => { const q = floor(t / 1.7) % 4, h = [71 + 18 * .7 * sw(t, .5), 16, 100, -.24, 1.1, 1, 0]; return [{ l: h, r: h }, { l: [89, 25, 107, -.05, .07, 0, 1] }, { l: [41, 61, -11, .99, .59, .28, 0], r: [41, 61, -11, .99, .59, .28, 0] }, { l: [83, -3, 130, 1.9, .49, .8, 0] }][q]; },
  belly: (t) => ({ wa: .5 - .5 * cos(t * 1.1) }), feet: (t) => { const f = MOOD.walk(t); return { fly: f.fly, flz: f.flz, flr: f.flr, fry: f.fry, frz: f.frz, frr: f.frr }; }, tail: (t) => ({ tw: 26 * sw(t, .42), yaw: -62 }), head: (t) => ({ hy: 26 * sw(t, 3.2), hr: 9 * sw(t, 2.3), hp: 6 * sw(t, 2.9) }),
};
/* its own spring for every part: [stiffness, damping] */
const SPR = { go: [60, 16], dn: [170, 21], rol: [130, 16], tg: [420, 26], tp: [160, 14], px: [70, 5.5], pz: [70, 5.5], pl: [160, 9], l: [150, 15], r: [150, 15], eL: [900, 60], eR: [900, 60], arcL: [420, 34], arcR: [420, 34], big: [190, 15], mo: [700, 44], lx: [210, 25], ly: [210, 25], bu: [170, 13], ba: [170, 15], hy: [80, 13], hp: [90, 13], hr: [90, 12], y: [900, 60], yaw: [70, 13], wa: [60, 16], tw: [220, 14], sq: [260, 17], fly: [500, 40], fry: [500, 40], flz: [400, 36], frz: [400, 36], flr: [400, 36], frr: [400, 36] };

class Bird {
  constructor() { this.s = {}; this.v = {}; this.t = Math.random() * 3; this.mt = 0; this.mood = 'calm'; this.part = ''; this.spin = 0; this.sv = 0; this.blink = 1 + Math.random() * 3; this.turn = 0; this.ty = 0; this.gx = 0; this.gy = 0; for (const k in BASE) { this.s[k] = Array.isArray(BASE[k]) ? [...BASE[k]] : BASE[k]; this.v[k] = Array.isArray(BASE[k]) ? BASE[k].map(() => 0) : 0; } }
  set(m, p) { m = MOOD[m] ? m : 'calm'; if (m !== this.mood || p !== this.part) { this.mood = m; this.part = p || ''; this.mt = 0; } }
  goal() { const g = { ...BASE, ...(this.part ? PART[this.part] && PART[this.part](this.mt) : MOOD[this.mood](this.mt)) }; g.lx += this.gx; g.ly += this.gy; if (this.mood !== 'pace' && abs(this.s.go) > .06) g.y += .2 * abs(sin(this.t * 13)); return g; }
  step(dt) {
    this.t += dt; this.mt += dt; const g = this.goal(), s = this.s, v = this.v;
    /* blink */
    this.blink -= dt; const cl = g.arcL || g.arcR; if (this.blink < 0) { this.blink = cl ? 2 : (Math.random() < .2 ? .28 : 2.2 + Math.random() * 3); this.bk = .13; } if (this.bk > 0) { this.bk -= dt; g.eL = g.eR = .04; }
    if (g.arcL) g.eL = .02; if (g.arcR) g.eR = .02;
    /* the plume lags behind the head, like a real one */
    g.pz += clamp(-(v.hr || 0) * .22 - (v.lean || 0) * .22, -26, 26); g.px += clamp((v.hp || 0) * .2 + (v.y || 0) * 2.2, -24, 24);
    const n = max(1, Math.ceil(dt / .009)), h = dt / n, air = this.mood.startsWith('fly'); // a beat is quicker than any gesture
    for (let q = 0; q < n; q++) { for (const k in BASE) { const [a, b] = air && (k === 'l' || k === 'r') ? [1100, 46] : SPR[k] || [120, 18]; if (Array.isArray(s[k])) for (let i = 0; i < 7; i++) { v[k][i] += (a * (g[k][i] - s[k][i]) - b * v[k][i]) * h; s[k][i] += v[k][i] * h; } else { v[k] += (a * (g[k] - s[k]) - b * v[k]) * h; s[k] += v[k] * h; } }
      if (g.spin) this.sv += (1.75 - this.sv) * h * 3; else { const to = round(this.spin / TAU) * TAU; this.sv += (26 * (to - this.spin) - 8 * this.sv) * h; } this.spin += this.sv * h; this.turn += (this.ty - this.turn) * min(1, h * 12); }
  }
  /* settle at once: for still pictures */
  jump(m, t = 0, p = '') { this.mood = m; this.part = p; this.mt = t; const g = this.goal(); if (g.arcL) g.eL = .02; if (g.arcR) g.eR = .02; for (const k in BASE) this.s[k] = Array.isArray(g[k]) ? [...g[k]] : g[k]; this.spin = g.spin ? t * 1.75 : 0; }
  draw(px, view, look = 'amber') {
    const s = this.s, K0 = LOOK[look] || LOOK.amber, dk = K0.bodyL.map((x) => x * .82), breathe = .012 * sin(this.t * 1.7), head = view === 'head';
    if (cv.width !== px) { cv.width = cv.height = px; } gl.viewport(0, 0, px, px); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); last = null;
    const dist = 21, tilt = 9 * D, span = head ? 3.3 : 5.85, ty = head ? 2.9 : 2.3, tx = head ? -.16 : -.12, cam = [tx, ty + dist * sin(tilt), dist * cos(tilt)], f = 2 * dist / span, n = 8, fr = 40;
    const P = new Float32Array([f, 0, 0, 0, 0, f, 0, 0, 0, 0, (fr + n) / (n - fr), -1, 0, 0, 2 * fr * n / (n - fr), 0]), VP = M(P, X(tilt), T(-cam[0], -cam[1], -cam[2]));
    gl.uniformMatrix4fv(U.VP, false, VP); gl.uniform3fv(U.cam, cam); gl.uniform3fv(U.bel, K0.bellyL); gl.uniform1f(U.grain, .035);
    const yw = (s.yaw * D) + this.turn, B0 = M(T(0, s.y, 0), Y(yw)), B = M(B0, Z(s.lean * D), X(s.pit * D), S(1 - s.sq * .6 - breathe * .3, 1 + s.sq + breathe, 1 - s.sq * .6 + breathe * .5));
    const hr = [s.hy * D, s.hp * D, s.hr * D], H = M(B, T(0, 1.6, 0), Y(hr[0]), X(hr[1]), Z(hr[2]), T(0, -1.6, 0));
    /* wings */
    const wing = (a, k) => M(B, S(k, 1, 1), T(...SHO), Z(a[0] * D), X(-a[1] * D), Y(a[2] * D)), wp = (m, a, u) => { let k = a[4] + 1e-4, q = [sin(k * u) / k, (1 - cos(k * u)) / k]; const zz = q[1]; k = a[3] + 1e-4; const u2 = q[0]; q = [sin(k * u2) / k, -(1 - cos(k * u2)) / k]; return at(m, [q[1], -q[0], zz]); };
    const wl = wing(s.l, -1), wr = wing(s.r, 1), oL = [.2, .62, 1.05].map((u, i) => [...wp(wl, s.l, u), [.2, .27, .2][i]]), oR = [.2, .62, 1.05].map((u, i) => [...wp(wr, s.r, u), [.2, .27, .2][i]]);
    const bs = [[...at(B, [0, 1.3, 0]), 1.3], [...at(H, [0, 2.44, .06]), 1.12]], bkP = at(H, [0, 2.28, 1.3]);
    const feet = [[-1, s.fly, s.flz, s.flr], [1, s.fry, s.frz, s.frr]].map(([k, y, z, r]) => M(B0, T(k * .54, y - (y > 0 ? 0 : 0) + (s.y < 0 ? -s.y : 0), .42 + z), Y(k * 9 * D), X(r * D), S(1.12)));
    const fo = feet.map((m) => [...at(m, [0, .1, .15]), .16]);
    if (!head && !this.mood.startsWith('fly') && abs(s.rol) < 60) { gl.depthMask(false); put(G.plane, S(1), dk, 7, { par: [max(0, s.y), 0, .06, .02], oc: feet.map((m) => { const q = at(m, [0, 0, .16]); return [q[0], 0, q[2], clamp(1 - q[1] * 2.6, 0, 1)]; }) }); gl.depthMask(true); }
    put(G.body, B, K0.bodyL, 1, { par: [s.wa, this.t, s.ch, 0], hd: [...hr, 1], oc: [...oL, ...oR, [bkP[0], bkP[1], bkP[2], .17], ...fo] });
    const wo = (a) => ({ par: [clamp(1 - a[5] - a[6], 0, 1), 0, 0, 0], mo: [clamp(a[5], 0, 1.1), clamp(a[6], 0, 1), a[3], a[4]], hd: [0, 0, 0, 2], oc: bs });
    put(G.wing, wl, K0.bodyL, 2, { ...wo(s.l), oc: [...bs, ...oR.slice(1)] }); put(G.wing, wr, K0.bodyL, 2, { ...wo(s.r), oc: [...bs, ...oL.slice(1)] });
    const ta = 30 * D * max(0, cos(this.turn)) * clamp(s.yaw / 20, -1, 1); put(G.tail, M(B, Y(ta), T(0, .6, -1.36), Y(s.tw * D), X((-14 + s.tp) * D)), dk, 0, { oc: bs });
    if (!head) feet.forEach((m, i) => put(G.foot, m, K0.footL, 0, { oc: [bs[0]] }));
    /* face */
    const on = (x, y, lift = 0) => { const p = surf(x, y), n = grad(body, p), a = nrm(crs([0, 1, 0], n)), b = crs(n, a); return new Float32Array([...a, 0, ...b, 0, ...n, 0, p[0] + n[0] * lift, p[1] + n[1] * lift, p[2] + n[2] * lift, 1]); };
    const F = Bird.F || (Bird.F = { eye: [on(-.57, 2.52), on(.57, 2.52)], brow: [on(-.77, 2.86), on(.77, 2.86)], beak: on(0, 2.27, -.06) });
    [-1, 1].forEach((k, i) => {
      const op = max(.03, i ? s.eR : s.eL), arc = i ? s.arcR : s.arcL, b = s.big, r = .205 + .073 * b;
      if (op > .06) put(G.ball, M(H, F.eye[i], S(r, r * 1.13 * min(op, 1.05), .062)), C.line, 3, { par: [clamp(b, 0, 1), clamp(s.lx, -1.1, 1.1), clamp(s.ly, -1, 1), -1] });
      if (op < .3) put(G.arc, M(H, F.eye[i], T(0, 0, .012), S(1, abs(arc) < .12 ? .12 : arc, 1)), C.line, 6, {});
      put(G.brow, M(H, F.brow[i], T(k * .03 * s.ba, 0.07 + .085 * s.bu + (i ? .16 : -.05) * s.bl - .02 * s.ba, 0), Z(k * (-24 * s.ba + 2 * s.bu - 7) * D), S(k * .96, 1.02, 1)), K0.browL, 4, { oc: [] });
    });
    const K = M(H, F.beak, S(1.24)), mo = clamp(s.mo, 0, 1.1), sad = clamp(s.ba, 0, 1);
    { const ms = C.mouth.map((x, i) => K0.beakL[i] * .12 + (x - K0.beakL[i] * .12) * min(1, mo * 4)); put(G.ball, M(K, T(0, -.05 - .08 * mo, .05), S(.17 + .03 * min(1, mo * 3), .035 + .14 * mo, .15 + .03 * mo)), ms, 6, {}); if (mo > .12) put(G.ball, M(K, T(0, -.07 - .17 * mo, .1), X(20 * mo * D), S(.125, .05, .14)), C.tongue, 0, {}); if (s.tg > .1) put(G.ball, M(K, T(0, -.13 - .2 * s.tg, .24 + .05 * s.tg), X(62 * D), S(.115, .055, .1 + .24 * s.tg)), C.tongue, 0, {}); }
    put(G.jaw, M(K, T(0, -.045, 0), X(38 * mo * D), T(0, 0, -.01)), K0.beakL, 5, { mo: [sad, 0, 0, 0], hd: [0, 0, 0, 2], oc: [[...at(K, [0, .08, .12]), .12]] });
    put(G.beak, M(K, X(-9 * mo * D)), K0.beakL, 5, { mo: [sad, 0, 0, 0], hd: [0, 0, 0, 2] });
    /* plume */
    const top = Bird.top || (Bird.top = (() => { let y = 4.2; for (let i = 0; i < 40; i++) y -= body([0, y, .02]) * .9; return y; })());
    put(look === 'teal' ? G.plume : G.curl, M(H, T(0, top, .02), X(s.px * D), Z(s.pz * D), Y(this.spin + .3), S(1, s.pl, 1)), K0.plumeL, 0, { oc: [[...at(H, [0, 2.5, .05]), 1.0]] });
    this.nib = at(K, [0, -.06, .34]); this.tip = wp(wr, s.r, 1.2);
    this.pj = (p) => { const q = at(VP, p), w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15]; return [(q[0] / w + 1) / 2, (1 - q[1] / w) / 2]; };
  }
}

/* ---------- small things around it ---------- */
/* what it eats from, drinks from and writes on; q = the time inside the mood, so the grain goes when it is picked */
function prop(c, m, q, t, S1, b) {
  if (!b?.pj) return; const P = (x, y, z) => b.pj([x, y, z]).map((v) => v * S1), u = S1 * .0245; c.lineCap = c.lineJoin = 'round';
  if (m === 'write') { const [x, y] = P(-.12, .9, 1.62); c.save(); c.translate(x, y); c.rotate(-.05); c.scale(u, u); c.shadowColor = 'rgba(15,40,45,.3)'; c.shadowBlur = u; c.shadowOffsetY = u * .4; c.fillStyle = '#1f6b57'; c.beginPath(); c.roundRect(-5.2, -4, 10.4, 7.6, 1); c.fill(); c.shadowColor = 'transparent'; c.fillStyle = '#fffdf6'; c.beginPath(); c.roundRect(-4.6, -3.4, 9.2, 6.4, .6); c.fill();
    c.strokeStyle = '#8fb5a8'; c.lineWidth = .5; const n = clamp((q % 5) / 3.9, 0, 1) * 4; for (let i = 0; i < 4; i++) { const w = clamp(n - i, 0, 1); if (w) { c.beginPath(); c.moveTo(-3.6, -2 + i * 1.35); c.lineTo(-3.6 + 6.8 * w * [1, .8, .95, .6][i], -2 + i * 1.35); c.stroke(); } } c.restore();
    const [a, d] = b.pj(b.tip).map((v) => v * S1); c.save(); c.translate(a, d); c.rotate((q % 5) > 3.9 ? .5 : .8 + .12 * sin(t * 19)); c.scale(u, u); c.fillStyle = '#e8a53a'; c.fillRect(-.55, -4.4, 1.1, 6.6); c.fillStyle = '#d9776c'; c.fillRect(-.55, -5.2, 1.1, .9); c.fillStyle = '#f3e3c4'; c.beginPath(); c.moveTo(-.55, 2.2); c.lineTo(0, 3.7); c.lineTo(.55, 2.2); c.fill(); c.fillStyle = '#2b2b2b'; c.beginPath(); c.arc(0, 3.35, .28, 0, TAU); c.fill(); c.restore(); return; }
  const [x, y] = P(-1.86, .16, 1.12), e = m === 'eat', f = (q % 4.2) / .8; c.save(); c.translate(x, y); c.scale(u, u);
  c.fillStyle = 'rgba(20,45,45,.2)'; c.beginPath(); c.ellipse(0, 2.5, 6, 1.3, 0, 0, TAU); c.fill();
  const g = c.createLinearGradient(-5, 0, 5, 0); if (e) { g.addColorStop(0, '#a8683a'); g.addColorStop(.45, '#cf8f58'); g.addColorStop(1, '#8a4f28'); } else { g.addColorStop(0, '#8fa3ad'); g.addColorStop(.4, '#f2f7f9'); g.addColorStop(1, '#7b909b'); }
  c.fillStyle = g; c.beginPath(); c.moveTo(-5, -1); c.bezierCurveTo(-4.6, 3.4, 4.6, 3.4, 5, -1); c.fill(); c.fillStyle = e ? '#7c4523' : '#a9bcc5'; c.beginPath(); c.ellipse(0, -1, 5, 1.6, 0, 0, TAU); c.fill();
  if (e) { const left = [13, 9, 6, 3][min(3, floor(f + .1))]; for (let i = 0; i < left; i++) { c.save(); c.translate(-3.2 + (i * 2.3) % 6.4, -1.3 + ((i * 1.7) % 1.5) - .5); c.rotate(i); c.fillStyle = ['#f2c14e', '#e6a92f', '#f7d57c'][i % 3]; c.beginPath(); c.ellipse(0, 0, .75, .48, 0, 0, TAU); c.fill(); c.restore(); }
    if (f < 3) { const z = (f + .62) % 1; if (z < .5) for (let i = 0; i < 4; i++) { const a = [-2.4, -1, 1.2, 2.6][i]; c.fillStyle = '#e6a92f'; c.globalAlpha = 1 - z * 2; c.beginPath(); c.arc(a * (1 + z * 3), -2 - 12 * z * (1 - 1.4 * z), .4, 0, TAU); c.fill(); } } }
  else { c.fillStyle = '#4fa8dc'; c.beginPath(); c.ellipse(0, -.9, 4.5, 1.3, 0, 0, TAU); c.fill(); const z = q % 4; if (z > .4 && z < 1.6) { const h = ((z - .4) * 1.6) % 1; c.strokeStyle = `rgba(255,255,255,${.9 * (1 - h)})`; c.lineWidth = .28; c.beginPath(); c.ellipse(0, -.9, .6 + 3.6 * h, .2 + h, 0, 0, TAU); c.stroke(); } }
  c.restore();
  if (!e) { const z = q % 4; if (z > 1.55 && z < 2.3) { const h = (z - 1.55) / .75, [a, d] = b.pj(b.nib).map((v) => v * S1); c.fillStyle = '#5aa9e0'; c.globalAlpha = 1 - h; c.beginPath(); c.arc(a, d + S1 * .2 * h * h, u * .6, 0, TAU); c.fill(); c.globalAlpha = 1; } }
}
function things(c, m, t, S1, k, b) {
  if (m === 'eat' || m === 'drink' || m === 'write') { c.save(); c.globalAlpha = ease(clamp(k * 3, 0, 1)); prop(c, m, k, t, S1, b); c.restore(); return; }
  const a = ease(clamp(k * 3, 0, 1)); if (!a) return; c.save(); c.globalAlpha = a; const o = (x, y, r) => { c.translate(x * S1, y * S1); const z = r * S1 * (.6 + .4 * a); c.scale(z, z); };
  const disc = (g1, g2) => { const g = c.createRadialGradient(-.3, -.4, .1, 0, 0, 1.1); g.addColorStop(0, g1); g.addColorStop(1, g2); c.shadowColor = 'rgba(15,40,45,.28)'; c.shadowBlur = .02 * S1; c.shadowOffsetY = .008 * S1; c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); c.shadowColor = 'transparent'; c.strokeStyle = '#fff'; c.fillStyle = '#fff'; c.lineCap = c.lineJoin = 'round'; };
  if (m === 'sneeze') { const q = k - 1.95; if (q > 0 && q < 2.2) for (let i = 0; i < 9; i++) { const an = -2.9 + i * .33, v = .5 + .3 * ((i * 7) % 4) / 4, x = .47 + cos(an) * v * (1 - exp(-q * 3)), y = .42 + sin(an) * v * .75 * (1 - exp(-q * 3)) + .16 * q * q; c.save(); c.globalAlpha = clamp((2.2 - q) * 1.6, 0, 1); c.translate((x + .02 * sin(q * 7 + i)) * S1, y * S1); c.rotate(an + q * (i % 2 ? 2.4 : -2.4)); c.fillStyle = ['#f6b63c', '#fde2a0', '#e58f1f'][i % 3]; c.beginPath(); c.ellipse(0, 0, .042 * S1, .014 * S1, 0, 0, TAU); c.fill(); c.strokeStyle = 'rgba(120,70,10,.5)'; c.lineWidth = .004 * S1; c.beginPath(); c.moveTo(-.05 * S1, 0); c.lineTo(.035 * S1, 0); c.stroke(); c.restore(); } }
  else if (m === 'knock') { const q = k < 1.9 ? k : k - 1.9; if (k < 3.8 && q > .34 && q < 1.4) { const h = (((q - .3) * 20 / TAU + .75) % 1); c.strokeStyle = `rgba(23,80,63,${.75 * (1 - h)})`; c.lineWidth = .012 * S1; c.lineCap = 'round'; for (const a1 of [-2.5, -1.57, -.64]) { c.beginPath(); c.moveTo((.86 + cos(a1) * .03) * S1, (.9 + sin(a1) * .03) * S1); c.lineTo((.86 + cos(a1) * (.04 + .06 * h)) * S1, (.9 + sin(a1) * (.04 + .06 * h)) * S1); c.stroke(); } } }
  else if (m === 'groove') { c.fillStyle = '#17503f'; for (let i = 0; i < 3; i++) { const q = (t / 2.4 + i / 3) % 1, x = (i % 2 ? .9 : .1) + .03 * sin(q * 9), y = .5 - .42 * q; c.save(); c.globalAlpha = a * min(1, q * 5, (1 - q) * 3); c.translate(x * S1, y * S1); c.rotate(.2 * sin(q * 9)); const z = .05 * S1; c.scale(z, z); c.beginPath(); c.ellipse(-.3, .8, .42, .32, -.35, 0, TAU); c.fill(); c.fillRect(.02, -.9, .15, 1.7); c.beginPath(); c.moveTo(.1, -.9); c.quadraticCurveTo(.9, -.6, .62, .15); c.quadraticCurveTo(.6, -.35, .1, -.42); c.fill(); c.restore(); } }
  else if (m === 'toss') { if (k < 3.9) { const q = k % 1.3, h = q > .28 && q < 1.12 ? (q - .28) / .84 : -1, p = b?.tip && b.pj ? b.pj(b.tip) : [.86, .5], y = h < 0 ? p[1] - .05 : p[1] - .05 - 1.5 * h * (1 - h); o(p[0], max(.07, y), .062); c.scale(h < 0 ? 1 : max(.1, abs(cos(h * 14))), 1); disc('#ffe07a', '#eba21c'); c.strokeStyle = '#c98412'; c.lineWidth = .1; c.beginPath(); c.arc(0, 0, .72, 0, TAU); c.stroke(); } }
  else if (m === 'doze' && k > 3.3) { /* awake: no z any more */ }
  else if (m === 'saved') { o(.83, .27, .062); disc('#5cc07f', '#2f9a58'); c.lineWidth = .24; c.beginPath(); c.moveTo(-.42, .04); c.lineTo(-.1, .36); c.lineTo(.46, -.3); c.stroke(); }
  else if (m === 'alert') { const p = 1 + .07 * up1(sw(t, 1)); o(.83, .27, .062 * p); disc('#ee6a5c', '#cf3a30'); c.lineWidth = .27; c.beginPath(); c.moveTo(0, -.5); c.lineTo(0, .12); c.moveTo(0, .5); c.lineTo(0, .51); c.stroke(); }
  else if (m === 'money') { const q = cos(t * 2.4), e = max(.06, abs(q)); o(.895, .27 - .018 * abs(sw(t, 1.2)), .07); c.fillStyle = '#b9770e'; c.beginPath(); c.ellipse(.1 * sin(t * 2.4), .03, e + .02, 1, 0, 0, TAU); c.fill(); c.save(); c.scale(e, 1); disc('#ffe07a', '#eba21c'); c.strokeStyle = '#c98412'; c.lineWidth = .09; c.beginPath(); c.arc(0, 0, .77, 0, TAU); c.stroke(); c.fillStyle = '#9a5f07'; c.font = '800 1.15px Inter,system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('₹', 0, .06); c.restore(); c.strokeStyle = '#f0b63c'; c.lineWidth = .1; for (const z of [-.6, -.2, .2, .6]) { c.beginPath(); c.moveTo(sin(z) * 1.35, -cos(z) * 1.35); c.lineTo(sin(z) * 1.62, -cos(z) * 1.62); c.stroke(); } }
  else if (m === 'sleep' || m === 'doze') { c.fillStyle = '#6fa3dc'; c.textAlign = 'center'; [[.8, .3, .07], [.88, .19, .1]].forEach(([x, y, z], i) => { const q = (t / 2.8 + i * .4) % 1; c.globalAlpha = a * min(1, q * 4, (1 - q) * 3); c.font = `800 ${z * S1}px Inter,system-ui,sans-serif`; c.fillText('z', (x + .02 * sin(q * 6)) * S1, (y + .05 - .09 * q) * S1); }); }
  else if (m === 'party') { ['#ef4444', '#2563eb', '#facc15', '#22a857', '#fb7185', '#f97316', '#38bdf8', '#a78bfa', '#facc15', '#ef4444'].forEach((k1, i) => { const q = (t * .42 + i * .137) % 1, x = (.08 + ((i * .271) % .86)) + .02 * sin(t * 2 + i), y = -.02 + q * .92; c.save(); c.globalAlpha = a * min(1, (1 - q) * 4); c.translate(x * S1, y * S1); c.rotate(t * 2.2 + i); c.scale(1, abs(cos(t * 3 + i * 2)) * .8 + .2); c.fillStyle = k1; c.beginPath(); c.roundRect(-.013 * S1, -.009 * S1, .026 * S1, .018 * S1, .004 * S1); c.fill(); c.restore(); }); }
  c.restore();
}
function drop(c, p, t, S1, k) { const a = ease(clamp(k * 3, 0, 1)), q = (t / 2.2) % 1; c.save(); c.globalAlpha = a * min(1, q * 6, (1 - q) * 4); c.translate(p[0] * S1, (p[1] + .05 * q * q) * S1); const z = .034 * S1; c.scale(z, z); const g = c.createLinearGradient(-.6, -1, .6, 1); g.addColorStop(0, '#d9f1ff'); g.addColorStop(1, '#5aa9e0'); c.fillStyle = g; c.beginPath(); c.moveTo(0, -1.3); c.bezierCurveTo(.5, -.5, .78, -.1, .78, .35); c.arc(0, .35, .78, 0, PI); c.bezierCurveTo(-.78, -.1, -.5, -.5, 0, -1.3); c.fill(); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = .2; c.lineCap = 'round'; c.beginPath(); c.arc(0, .35, .45, 2.2, 3.4); c.stroke(); c.restore(); }

/* ---------- the tag ---------- */
const live = new Set(); let raf = 0, before = 0;
const calm = { get matches() { return lessMovement(); } };
function frame(now) { raf = 0; const dt = min(.05, (now - before) / 1000 || .016); before = now; let any = false; for (const e of live) if (e.vis) { any = true; e.paint(dt); } if (any && !calm.matches) raf = requestAnimationFrame(frame); }
const kick = () => { if (!raf) { before = performance.now(); raf = requestAnimationFrame(frame); } };
class Tag extends HTMLElement {
  static get observedAttributes() { return ['look', 'mood', 'part', 'size', 'view', 'turn']; }
  connectedCallback() {
    if (!this.c) { this.b = new Bird(); this.c = document.createElement('canvas'); this.c.style.cssText = 'display:block;width:100%;height:100%'; this.setAttribute('aria-hidden', 'true'); this.appendChild(this.c); this.hook(); }
    this.style.display = 'inline-block'; this.style.flex = 'none'; this.style.lineHeight = '0'; this.vis = true; this.sync(); live.add(this);
    this.io = new IntersectionObserver((l) => { this.vis = l[l.length - 1].isIntersecting; if (this.vis) kick(); }); this.io.observe(this); kick();
  }
  disconnectedCallback() { live.delete(this); this.io && this.io.disconnect(); }
  attributeChangedCallback() { if (this.c) { this.sync(); kick(); } }
  sync() { const z = +this.getAttribute('size') || 200; this.z = z; this.style.width = this.style.height = z + 'px'; this.b.set(this.getAttribute('mood') || 'calm', this.getAttribute('part') || ''); if (calm.matches && this.b) this.b.jump(this.b.mood, 1.2, this.b.part); }
  hook() { /* drag = turn it round, tap or move = it looks at your finger */
    let x0 = null, t0 = 0; const look = (e) => { const r = this.getBoundingClientRect(); this.b.gx = clamp((e.clientX - r.left - r.width / 2) / r.width * 1.6, -1, 1); this.b.gy = clamp((r.top + r.height * .45 - e.clientY) / r.height * 1.4, -1, 1); };
    this.addEventListener('pointerdown', (e) => { if (!this.hasAttribute('turn')) return; x0 = e.clientX; t0 = this.b.ty; this.setPointerCapture(e.pointerId); look(e); });
    this.addEventListener('pointermove', (e) => { if (!this.hasAttribute('turn')) return; look(e); if (x0 != null) this.b.ty = t0 + (e.clientX - x0) * .013; });
    const end = () => { if (x0 != null) { x0 = null; this.b.ty = round(this.b.ty / TAU) * TAU; } this.b.gx = this.b.gy = 0; }; this.addEventListener('pointerup', end); this.addEventListener('pointercancel', end); this.addEventListener('pointerleave', () => { if (x0 == null) this.b.gx = this.b.gy = 0; });
    if (this.hasAttribute('turn')) { this.style.touchAction = 'pan-y'; this.style.cursor = 'grab'; }
  }
  paint(dt) {
    if (!start()) return; const dpr = min(this.z < 90 ? 3 : 2, window.devicePixelRatio || 1), px = round(this.z * dpr), big = round(px * (this.z < 90 ? 2 : px > 500 ? 1 : 1.3)); if (this.c.width !== px) this.c.width = this.c.height = px;
    if (!calm.matches) this.b.step(dt); const v = this.getAttribute('view') || ''; this.b.draw(big, v, this.getAttribute('look') || 'amber'); const c = this.c.getContext('2d'); c.clearRect(0, 0, px, px); c.imageSmoothingQuality = 'high'; c.drawImage(cv, 0, 0, big, big, 0, 0, px, px); const go = round(this.b.s.go * this.z * 2) / 2; const dn = round(this.b.s.dn * this.z * 2) / 2, rol = round(this.b.s.rol * 2) / 2, tr = go || dn || rol ? `translate(${go}px,${dn}px) rotate(${rol}deg)` : ''; if (tr !== this.tr) { this.tr = tr; this.c.style.transform = tr; }
    if (v !== 'head' && !this.b.part) { things(c, this.b.mood, this.b.t, px, this.b.mt, this.b); if (this.b.mood === 'worry') { const p = this.b.pj([.98, 3.02, .9]); drop(c, [p[0] + .02, p[1]], this.b.t, px, this.b.mt); } }
  }
}
window.DrillBird = { _: { body, grad, M, T, X, Y, Z, S, at, SHO }, LOOK, Bird, start, prepare, things, drop, get cv() { return cv; }, moods: Object.keys(MOOD), parts: Object.keys(PART) };
if (!customElements.get('drill-bird')) customElements.define('drill-bird', Tag);
})();
