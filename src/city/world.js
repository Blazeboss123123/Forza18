// Kazemachi: ground, pavements, houses, street furniture. Answers the same questions as the forest world, so the game does not care where it runs.
import * as THREE from 'three';
import { createMaterial } from '../core/material.js';
import { rng } from '../core/rng.js';
import { TRACK_GLSL } from '../world/fx/tracks.js';
import { ensureTrackHook } from '../world/terrain.js';
import { buildBroadleaf } from '../world/parts.js';
import { createColliders } from '../world/layout/colliders.js';
import { speedProfile } from '../world/layout/roads.js';
import { createCourse } from '../world/course.js';
import { SURFACES } from '../world/layout.js';
import { XS, ZS, WX, WZ, RC, RING, ISLAND, KERB, WALK, PARK, LOT, SIZE, PLAN_GLSL, hill, kerbAt, heightAt, buildStreets, buildCircuit } from './plan.js';
import { cityMaterials, uNight } from './facade.js';
import { createProps } from './props.js';

const GROUND = /* glsl */`${TRACK_GLSL}${PLAN_GLSL}
float line(float a,float w,float aw){ return smoothstep(w+aw,w-aw,abs(a))*min(1.,w/aw+.25); }
void surface(inout Surface s){
  vec2 P=vWP.xz; float dist=distance(uCam,vWP); vec2 b,off,hw; streets(P,b,off,hw); float d=kerbAt(P,b), c=length(P); vec2 fw=max(fwidth(P),1e-4); float aw=max(max(fw.x,fw.y)*.7,.008), near=smoothstep(30.,8.,dist);
  float n1=fbm(P*.11), n2=fbm(P*.7+9.), n3=vnoise(P*7.), grit=vnoise(P*46.)*.6+vnoise(P*93.)*.4; vec3 a; float rough=.88; bool ns=b.x<b.y; float paint=0.; vec3 ink=vec3(.60,.60,.57);
  bool lot=d>${WALK.toFixed(1)}&&P.x>${LOT[0].toFixed(1)}&&P.x<${LOT[1].toFixed(1)}&&P.y>${LOT[2].toFixed(1)}&&P.y<${LOT[3].toFixed(1)}, park=(d>${(WALK - .6).toFixed(1)}&&P.x>${PARK[0].toFixed(1)}&&P.x<${PARK[1].toFixed(1)}&&P.y>${PARK[2].toFixed(1)}&&P.y<${PARK[3].toFixed(1)})||c<${(ISLAND - .5).toFixed(1)};
  if(d<0.||lot){
    a=vec3(.062,.061,.060)*(.72+.42*n1+.22*n2)*(1.+.55*(grit-.5)*near); float pat=step(.72,vnoise(floor(P/vec2(5.3,3.1))*1.7)); a*=1.-.22*pat; 
    vec2 q=P*.55+vec2(fbm(P*.5),fbm(P*.5+7.))*1.6; float cr=abs(vnoise(q)-.5); a*=1.-.5*smoothstep(.016,.0,cr)*smoothstep(.45,.62,n1)*near; rough=.80+.12*grit;
    if(lot){ vec2 o=P-vec2(${(LOT[0] + 14).toFixed(1)},${(LOT[2] + 14).toFixed(1)}); float row=mod(o.y,17.), bay=mod(o.x,2.75)-1.375; bool in0=o.x>-.1&&o.x<63.&&o.y>0.&&o.y<62.; if(in0){ paint=max(line(abs(bay)-1.375,.055,aw)*step(row,10.4),line(row-5.2,.055,aw)); } }
    else if(c>${(RING + 6).toFixed(1)}){
      float w=ns?hw.x:hw.y, u=ns?off.x:off.y, cross=ns?b.y:b.x, along=ns?P.y:P.x; // u: across, cross: metres to the crossing
      if(cross>0.){ bool big=w>7.; if(cross>7.){ if(w>8.){ paint=max(line(abs(u)-.16,.055,aw),0.); ink=vec3(.62,.33,.03); float ds=line(abs(u)-4.2,.06,aw)*smoothstep(3.1,3.,mod(along,8.)); if(ds>paint){ paint=ds; ink=vec3(.6,.6,.57); } } else { paint=line(u,.06,aw)*(big?1.:smoothstep(3.1,3.,mod(along,8.))); if(big) ink=vec3(.62,.33,.03); } paint=max(paint,line(abs(u)-(w-.45),.05,aw)*step(paint,.02)); }
        float zebra=smoothstep(.25+aw,.25-aw,abs(mod(u+.5,1.)-.5))*step(abs(u),w-.6)*smoothstep(1.3-aw,1.3+aw,cross)*smoothstep(4.3+aw,4.3-aw,cross); float stop=line(cross-5.6,.18,aw)*step(0.,(ns?u*sign(P.y-${'ZZ'}):-u*sign(P.x-${'XX'})))*step(abs(u),w-.5); if(max(zebra,stop)>.01){ paint=max(zebra,stop); ink=vec3(.62,.62,.59); } }
    } else { paint=line(c-22.,.06,aw)*smoothstep(1.6,1.5,mod(atan(P.y,P.x)*22.,3.4))*step(b.x,30.)*step(${(ISLAND + 1).toFixed(1)},c)*step(c,${RING.toFixed(1)}); paint=max(paint,line(c-${(ISLAND + .5).toFixed(1)},.06,aw)); }
    float worn=smoothstep(.72,.36,n2*.6+grit*.25+n3*.15); a=mix(a,ink,paint*mix(.30,.90,worn)); 
    float gut=smoothstep(-.42,-.36,d)*step(d,.0); a=mix(a,vec3(.20,.195,.185)*(.8+.3*n3),gut); a*=1.-.35*smoothstep(-1.4,-.2,d)*step(d,0.)*(1.-gut)*(.4+.6*n2); // gutter stones and the dirt beside them
    float man=length(mod(P+vec2(7.,3.),vec2(38.,31.))-vec2(19.,15.)); if(man<.36){ a=vec3(.075)*(.7+.6*step(.5,fract((P.x+P.y)*9.))*near)*smoothstep(.36,.33,man); rough=.45; }
    vec2 tk=trackAt(P); a*=mix(vec3(1.),vec3(.28),smoothstep(.05,.8,tk.g*.75)); 
  } else if(park){ float path=min(abs(P.x-(${((PARK[0] + PARK[1]) / 2).toFixed(1)})+sin(P.y*.07)*7.),abs(P.y-${((PARK[2] + PARK[3]) / 2).toFixed(1)}+sin(P.x*.06)*6.)); if(c<${ISLAND.toFixed(1)}) path=9.; float pa=smoothstep(1.9,1.7,path+.2*n3); a=mix(mix(vec3(.050,.085,.022),vec3(.105,.125,.035),n2)*(.7+.6*grit),vec3(.33,.28,.20)*(.8+.3*grit),pa); rough=.95; }
  else { float k=smoothstep(.30,.27,d); vec2 t=P/.6, f=abs(fract(t)-.5); a=mix(vec3(.30,.295,.28),vec3(.36,.34,.31),hash12(floor(t)))*(.72+.4*n2)*(.9+.2*grit); a*=1.-.38*near*smoothstep(.470,.492,max(f.x,f.y)); a=mix(a,vec3(.40,.395,.38)*(.75+.35*n3)*(1.-.4*near*smoothstep(.485,.495,abs(fract(ns?P.y:P.x)-.5))),k);
    float tac=smoothstep(.17,.15,abs(d-1.5))*step(1.,min(b.x,b.y)*0.+1.); vec2 g=fract(P*7.)-.5; a=mix(a,vec3(.58,.40,.05)*(.75+.35*n2)*(1.-.25*near*smoothstep(.30,.22,length(g))),tac*.9); a*=.80+.20*smoothstep(0.,.8,abs(d-.30)); if(abs(fract(P.x*.013+P.y*.017)-.5)<.0) a*=.9; rough=.82; }
  // rain and night
  float pud=smoothstep(.52,.66,n1*.55+n2*.45+(d<0.&&d>-1.6?.12:0.))*smoothstep(.25,.8,uWet)*(park?0.:1.); float soak=uWet*(d<0.||lot?1.:.7); a*=mix(1.,.52,soak); rough=mix(rough,.30,soak*.8); rough=mix(rough,.04,pud); a*=1.-.5*pud; s.f0=mix(.035,.045,soak);
  float L=lampPool(P,b,off,hw)*uNight; s.emissive=a*vec3(1.,.66,.33)*L*1.15; 
  s.albedo=a; s.roughness=rough; s.normal=normalize(vN+vec3(n3-.5,0.,vnoise(P*7.+31.)-.5)*.05*(1.-pud)*near); s.ao=1.;
}`.replace("P.y-ZZ", 'P.y-crossAt(P.y,true)').replace("P.x-XX", 'P.x-crossAt(P.x,false)').replace('float line(', 'float crossAt(float v,bool z){ float r=0., m=1e9; for(int i=0;i<7;i++){ float q=z?ZS[i]:XS[i]; if(abs(v-q)<m){ m=abs(v-q); r=q; } } return r; }\nfloat line(');

/** Collects boxes and faces, one buffer per material. */
class Mason {
  constructor() { this.parts = new Map(); }
  at(name) { let p = this.parts.get(name); if (!p) this.parts.set(name, p = { pos: [], nor: [], uv: [], col: [], idx: [] }); return p; }
  quad(name, P, n, uv, col) { const p = this.at(name), o = p.pos.length / 3; for (let i = 0; i < 4; i++) { p.pos.push(...P[i]); p.nor.push(...n); p.uv.push(...(uv ? uv[i] : [-1, 0])); p.col.push(...(col || [1, 1, 1, 0])); } p.idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  /** Box from (x0, z0) to (x1, z1), y0 to y1. side(face, length) -> { uv, col } or null */
  box(name, x0, x1, y0, y1, z0, z1, side, top = true, topName = 'plain', topCol = [.16, .16, .155, 0]) {
    const F = [[[x1, z0], [x1, z1], [1, 0, 0]], [[x0, z1], [x0, z0], [-1, 0, 0]], [[x1, z1], [x0, z1], [0, 0, 1]], [[x0, z0], [x1, z0], [0, 0, -1]]];
    F.forEach(([a, b, n], i) => { const len = Math.hypot(a[0] - b[0], a[1] - b[1]), s = side ? side(i, len, n) : {}; if (!s) return; this.quad(name, [[b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]]], n, s.uv, s.col); });
    if (top) this.quad(topName, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], null, topCol);
  }
  geometry(name) { const p = this.at(name), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 4)); g.setIndex(p.idx); return g; }
}

/** Splits a rectangle into house lots. */
function lots(r, x0, x1, z0, z1, out = []) {
  const w = x1 - x0, d = z1 - z0, big = 27; if (w <= big && d <= big) { out.push([x0, x1, z0, z1]); return out; }
  const f = r.range(.38, .62); if (w > d) { const m = x0 + w * f; lots(r, x0, m, z0, z1, out); lots(r, m, x1, z0, z1, out); } else { const m = z0 + d * f; lots(r, x0, x1, z0, m, out); lots(r, x0, x1, m, z1, out); } return out;
}

export async function createCity(engine, progress = () => {}) {
  const step = async (p, label) => { progress(p, label); await new Promise(f => setTimeout(f, 0)); };
  await step(.05, 'Streets'); const r = rng('kazemachi'), half = SIZE / 2, colliders = createColliders(), route = buildCircuit(speedProfile), streets = buildStreets();
  const n = SIZE + 1, data = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data[j * n + i] = heightAt(i - half, j - half); engine.setGround({ data, n, x0: -half, z0: -half, size: SIZE });
  ensureTrackHook(engine); const M = cityMaterials(), use = (geo, mat, o = {}) => { const m = new THREE.Mesh(geo, mat.main); m.userData = { mats: mat, castShadow: !!mat.shadow, inProbe: !!mat.probe, ...o }; engine.addMesh(m); return m; };
  const groundMat = createMaterial({ name: 'streets', defines: { RECEIVE_CAR_AO: 1, GROUND: 1 }, uniforms: { uTrackTex: engine.trackTex, uTrackRect: engine.trackRect, uNight }, uniformsGLSL: 'uniform sampler2D uTrackTex; uniform vec4 uTrackRect; uniform float uNight;', surface: GROUND });

  // Road surface in tiles, then one raised slab per block with a kerb
  const slope = (x, z) => { const e = .5, a = (hill(x + e, z) - hill(x - e, z)) / (2 * e), b = (hill(x, z + e) - hill(x, z - e)) / (2 * e), l = 1 / Math.hypot(a, 1, b); return [-a * l, l, -b * l]; };
  for (let tz = -4; tz < 4; tz++) for (let tx = -4; tx < 4; tx++) { const N = 22, S = 88 / N, p = [], q = [], ix = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = tx * 88 + i * S, z = tz * 88 + j * S; p.push(x, hill(x, z), z); q.push(...slope(x, z)); if (i < N && j < N) { const o = j * (N + 1) + i; ix.push(o, o + N + 1, o + 1, o + 1, o + N + 1, o + N + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); g.setIndex(ix); const m = use(g, groundMat); m.renderOrder = 20; }
  const edge = [-352, ...XS, 352], edgeZ = [-352, ...ZS, 352], blocks = []; const slab = { p: [], n: [], i: [] };
  const addSlab = (cx, cz, R) => { // rings around a centre out to the kerb
    const K = 120, G = 7, o = slab.p.length / 3, rim = []; for (let k = 0; k < K; k++) { const t = k / K * Math.PI * 2, dx = Math.cos(t), dz = Math.sin(t); const open = m => kerbAt(cx + dx * m, cz + dz * m) > 0 && Math.abs(cx + dx * m) < 351 && Math.abs(cz + dz * m) < 351; let a = 0; while (a < R && open(a + .5)) a += .5; let b = a + .5; for (let q = 0; q < 14; q++) { const m = (a + b) / 2; if (open(m)) a = m; else b = m; } rim.push([dx, dz, a]); }
    for (let g = 0; g <= G; g++) for (let k = 0; k < K; k++) { const [dx, dz, L] = rim[k], f = g / G, x = cx + dx * L * f, z = cz + dz * L * f; slab.p.push(x, hill(x, z) + KERB, z); slab.n.push(...slope(x, z)); if (g < G) { const a = o + g * K + k, b = o + g * K + (k + 1) % K; slab.i.push(a, b, a + K, b, b + K, a + K); } }
    const e = slab.p.length / 3; for (let k = 0; k < K; k++) { const [dx, dz, L] = rim[k], [ax, az, aL] = rim[(k + 1) % K], [bx, bz, bL] = rim[(k + K - 1) % K], tx = ax * aL - bx * bL, tz = az * aL - bz * bL, l = Math.hypot(tx, tz) || 1, x = cx + dx * L, z = cz + dz * L; for (const y of [KERB, -.3]) { slab.p.push(x, hill(x, z) + y, z); slab.n.push(tz / l, 0, -tx / l); } const a = e + k * 2, b = e + ((k + 1) % K) * 2; slab.i.push(a, b, a + 1, b, b + 1, a + 1); }
  };
  for (let i = 0; i < edge.length - 1; i++) for (let j = 0; j < edgeZ.length - 1; j++) { const x0 = edge[i] + (i ? WX[i - 1] : 0), x1 = edge[i + 1] - (i < 7 ? WX[i] : 0), z0 = edgeZ[j] + (j ? WZ[j - 1] : 0), z1 = edgeZ[j + 1] - (j < 7 ? WZ[j] : 0); blocks.push({ x0, x1, z0, z1, i, j, outer: i === 0 || j === 0 || i === 7 || j === 7 }); addSlab((x0 + x1) / 2, (z0 + z1) / 2, 120); }
  addSlab(0, 0, 20);
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(slab.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(slab.n, 3)); g.setIndex(slab.i); const m = use(g, groundMat); m.renderOrder = 19; }

  await step(.25, 'Houses'); const crowns = [], seeds = [], inside = (b, [a0, a1, c0, c1]) => b.x0 > a0 && b.x1 < a1 && b.z0 > c0 && b.z1 < c1, trees = [];
  const house = (T, x0, x1, z0, z1, H, sty, seed, base) => {
    const cw0 = [3.0, 3.4, 3.1, 4.2, 3.6][sty], y0 = base - 2, tag = (len, yb, yt) => { const c = Math.max(1, Math.round(len / cw0)), cw = len / c, col = [seed, sty / 8, H / 128, cw / 8]; return { uv: [[0, yb], [c, yb], [c, yt], [0, yt]], col }; };
    const tier = sty < 2 && H > 38 ? [[0, H * r.range(.45, .7)], [r.range(1.6, 3.2), H]] : [[0, H]]; let yb = -2;
    tier.forEach(([ins, top], k) => { const a = x0 + ins, b = x1 - ins, c = z0 + ins, d = z1 - ins; T.box('wall', a, b, base + yb, base + top, c, d, (i, len) => tag(len, yb, top)); T.box('plain', a - .18, b + .18, base + top - .35, base + top + .75, c - .18, d + .18, () => ({ col: sty === 0 ? [.09, .10, .11, 0] : [.30, .29, .27, 0] }), false); T.box('plain', a + .25, b - .25, base + top, base + top + .74, c + .25, d - .25, () => null, false); yb = top; });
    const [ins] = tier[tier.length - 1], a = x0 + ins + 1, b = x1 - ins - 1, c = z0 + ins + 1, d = z1 - ins - 1; for (let k = 0; k < 2 + r() * 4; k++) { const w = r.range(1.2, 4), q = r.range(1.2, 3.4), h = r.range(1, 3.2), x = r.range(a, Math.max(a + .1, b - w)), z = r.range(c, Math.max(c + .1, d - q)); T.box('plain', x, x + w, base + H, base + H + h, z, z + q, () => ({ col: [.26, .27, .27, 0] })); }
    if (H > 60) T.box('plain', (a + b) / 2 - .12, (a + b) / 2 + .12, base + H, base + H + 11, (c + d) / 2 - .12, (c + d) / 2 + .12, () => ({ col: [.4, .05, .04, 0] }));
    if (sty === 3) for (let y = 7.7; y < H - 1.5; y += 3.3) for (const [px0, px1, pz0, pz1] of [[x0 - .95, x0, z0 + 1, z1 - 1], [x1, x1 + .95, z0 + 1, z1 - 1], [x0 + 1, x1 - 1, z0 - .95, z0], [x0 + 1, x1 - 1, z1, z1 + .95]]) { T.box('plain', px0, px1, base + y - .14, base + y, pz0, pz1, () => ({ col: [.5, .49, .46, 0] }), true, 'plain', [.42, .41, .39, 0]); T.quadRail?.(); const o = [px0 === x1 ? px1 - .06 : px0, px0 === x1 ? px1 : px0 + .06]; if (px1 - px0 < 1) T.box('plain', o[0], o[1], base + y, base + y + 1.0, pz0, pz1, () => ({ col: [.36, .40, .41, 0] }), true, 'plain', [.3, .3, .3, 0]); else { const t = pz1 <= z0 + .01 ? [pz0, pz0 + .06] : [pz1 - .06, pz1]; T.box('plain', px0, px1, base + y, base + y + 1.0, t[0], t[1], () => ({ col: [.36, .40, .41, 0] }), true, 'plain', [.3, .3, .3, 0]); } }
    colliders.box('building', (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, 0);
    const R = Math.min(x1 - x0, z1 - z0) / 2 - 1; if (R > 2) for (let x = x0 + R + 1; x <= x1 - R - .9; x += Math.max(1, Math.min(R, x1 - R - 1 - x + .01))) { for (let z = z0 + R + 1; z <= z1 - R - .9; z += Math.max(1, Math.min(R, z1 - R - 1 - z + .01))) { crowns.push(x, z, Math.min(H, 60) / 2, R, Math.min(H, 60) / 2 * 1.25, .9, 0); if (z1 - z0 - 2 * R < 2.2) break; } if (x1 - x0 - 2 * R < 2.2) break; }
    // tall signs on the street sides
    if (H > 11 && r() < .62) { const f = Math.floor(r() * 4), h = Math.min(H - 5.5, r.range(4.5, 9)), k = Math.floor(r() * 8), yb = base + 5, w = h / 8, e = r() < .5 ? 1.2 : -1.2 - .28, uv = [[k / 8, 0], [(k + 1) / 8, 0], [(k + 1) / 8, 1], [k / 8, 1]], flip = [[(k + 1) / 8, 0], [k / 8, 0], [k / 8, 1], [(k + 1) / 8, 1]]; const X = f === 0 ? [x1 + .15, x1 + .15 + w] : f === 1 ? [x0 - .15 - w, x0 - .15] : null, Zc = e > 0 ? z0 + e : z1 + e, Xc = e > 0 ? x0 + e : x1 + e, Z = f === 2 ? [z1 + .15, z1 + .15 + w] : [z0 - .15 - w, z0 - .15];
      const pad = [[-1, 0], [-1, 0], [-1, 0], [-1, 0]]; if (X) T.box('neon', X[0], X[1], yb, yb + h, Zc, Zc + .28, i => ({ uv: i > 1 ? uv : pad }), false); else T.box('neon', Xc, Xc + .28, yb, yb + h, Z[0], Z[1], i => ({ uv: i < 2 ? uv : pad }), false); void flip; }
  };
  for (const b of blocks) {
    if (inside(b, PARK)) { for (let k = 0; k < 60; k++) { const x = r.range(b.x0 + 7, b.x1 - 7), z = r.range(b.z0 + 7, b.z1 - 7); if (Math.hypot(x, z) < RING + 6 || Math.abs(x + 50 + Math.sin(z * .07) * 7) < 3 || Math.abs(z - 50 + Math.sin(x * .06) * 6) < 3 || trees.some(t => Math.hypot(t[0] - x, t[1] - z) < 6.5)) continue; trees.push([x, z]); } continue; }
    if (inside(b, LOT)) continue;
    const T = new Mason(), W = WALK, X0 = b.i ? b.x0 + W : b.x0, X1 = b.i < 7 ? b.x1 - W : b.x1, Z0 = b.j ? b.z0 + W : b.z0, Z1 = b.j < 7 ? b.z1 - W : b.z1; let list = lots(r, X0, X1, Z0, Z1);
    for (const [x0, x1, z0, z1] of list) {
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, cx = Math.min(Math.abs(x0), Math.abs(x1)), cz = Math.min(Math.abs(z0), Math.abs(z1)); if (Math.hypot(cx, cz) < RING + 4.5) { if (Math.hypot(mx, mz) > RING + 9) trees.push([mx, mz]); continue; }
      const far = Math.hypot(mx, mz), core = Math.max(0, 1 - far / 230), seed = Math.floor(r() * 997) / 997, k = r(); let H = b.outer ? r.range(16, 46) : r.range(9, 22) + core * core * r.range(18, 95), sty = H > 34 ? (k < .55 ? 0 : 1) : k < .22 ? 1 : k < .62 ? 2 : 3; H = sty === 0 ? 4.4 + Math.round((H - 4.4) / 3.9) * 3.9 : sty === 1 ? 4.4 + Math.round((H - 4.4) / 3.7) * 3.7 : 4.4 + Math.max(1, Math.round((H - 4.4) / 3.3)) * 3.3; H += .6;
      const base = Math.max(heightAt(x0, z0), heightAt(x1, z0), heightAt(x0, z1), heightAt(x1, z1)) - .3, g = .0; house(T, x0 + g, x1 - g, z0 + g, z1 - g, H, sty, seed, base);
      // screens towards the roundabout and along the avenues
      if (!b.outer && far < 120 && H > 24 && Math.min(cx, cz) < 16 && r() < .85) { const onX = cx < cz, y0 = base + 9.5, w = Math.min(15, (onX ? z1 - z0 : x1 - x0) - 3), h = w / 2, k = Math.floor(r() * 2), v = Math.floor(r() * 2), uv = [[k, v], [k + .999, v], [k + .999, v + .999], [k, v + .999]], s = Math.sign(onX ? mx : mz); const f0 = onX ? (s > 0 ? x0 - .5 : x1 + .1) : (s > 0 ? z0 - .5 : z1 + .1), pad = [[-1, 0], [-1, 0], [-1, 0], [-1, 0]]; if (onX) T.box('ad', f0, f0 + .4, y0, y0 + h, mz - w / 2, mz + w / 2, i => ({ uv: i < 2 ? uv : pad }), false); else T.box('ad', mx - w / 2, mx + w / 2, y0, y0 + h, f0, f0 + .4, i => ({ uv: i > 1 ? uv : pad }), false); }
    }
    for (const [name, mat] of Object.entries({ wall: M.wall, plain: M.plain, neon: M.neon, ad: M.ad })) if (T.parts.has(name)) use(T.geometry(name), mat);
    void seeds;
  }
  // Outer walls so that nobody leaves the city, and a landmark on the island
  { const T = new Mason(), b0 = heightAt(0, 0); for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283, x = Math.cos(a) * 2.6, z = Math.sin(a) * 2.6; T.box('plain', x - .35, x + .35, b0, b0 + 9 + k * 1.6, z - .35, z + .35, () => ({ col: [.55, .06, .03, 0] }), true, 'plain', [.9, .85, .1, 1]); } T.box('plain', -4.2, 4.2, b0, b0 + .7, -4.2, 4.2, () => ({ col: [.4, .39, .37, 0] }), true, 'plain', [.44, .43, .41, 0]); use(T.geometry('plain'), M.plain); colliders.box('stone', 0, 0, 4.2, 4.2, 0); }

  await step(.55, 'Street trees'); const kinds = buildBroadleaf(engine, { only: ['maple', 'broadleaf'] });
  const free = (x, z, m) => { for (const [a, b] of trees) if (Math.hypot(a - x, b - z) < m) return false; return kerbAt(x, z) > .6; };
  const lamps = [], lights = [], poles = []; XS.forEach((X, k) => { for (let t = -270; t < 270; t += 15) { const s = ((t + 270) / 15) % 2 ? -1 : 1, z = s > 0 ? Math.round(t / 30) * 30 : Math.round((t - 15) / 30) * 30 + 15, x = X + s * (WX[k] + .75); if (kerbAt(x, z) > .5 && Math.hypot(x, z) > RING + 1) lamps.push([x, z, s > 0 ? -Math.PI / 2 : Math.PI / 2]); if ((k === 0 || k === 3 || k === 6) && s > 0) for (const q of [-1, 1]) { const tx = X + q * (WX[k] + 1.6), tz = z + 8; if (kerbAt(tx, tz) > 1.2 && Math.hypot(tx, tz) > RING + 4) trees.push([tx, tz, .62]); } } });
  ZS.forEach((Z, k) => { for (let t = -270; t < 280; t += 15) { const s = ((t + 270) / 15) % 2 ? -1 : 1, x = s > 0 ? Math.round(t / 30) * 30 : Math.round((t - 15) / 30) * 30 + 15, z = Z + s * (WZ[k] + .75); if (kerbAt(x, z) > .5 && Math.hypot(x, z) > RING + 1) lamps.push([x, z, s > 0 ? Math.PI : 0]); if ((k === 3) && s > 0) for (const q of [-1, 1]) { const tz = Z + q * (WZ[k] + 1.6), tx = x + 8; if (kerbAt(tx, tz) > 1.2 && Math.hypot(tx, tz) > RING + 4) trees.push([tx, tz, .62]); } } });
  void lights; void free;
  { const uniq = lamps.filter((a, i) => !lamps.some((b, j) => j < i && Math.hypot(a[0] - b[0], a[1] - b[1]) < 3)); const g = merge([[new THREE.CylinderGeometry(.06, .10, 7.4, 8).translate(0, 3.7, 0), [.09, .10, .10, 0]], [new THREE.BoxGeometry(.09, .09, 2.3).translate(0, 7.35, 1.1), [.09, .10, .10, 0]], [new THREE.BoxGeometry(.26, .12, .75).translate(0, 7.3, 2.1), [.10, .11, .11, 0]], [new THREE.BoxGeometry(.2, .03, .62).translate(0, 7.225, 2.1), [1, .72, .40, 1]]]);
    instanced(engine, g, uniq.map(([x, z, a]) => [x, hill(x, z) + KERB, z, 1, a, 0, 0, .5]), 'lamp'); for (const [x, z] of uniq) colliders.circle('post', x, z, .13); }
  { const at = []; for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { if (i === 3 && j === 3) continue; for (const [sx, sz, a] of [[1, 1, Math.PI], [-1, -1, 0]]) { const x = XS[i] + sx * (WX[i] + .9), z = ZS[j] + sz * (WZ[j] + .9); at.push([x + sx * 1.2, hill(x, z) + KERB, z + sz * 1.2, 1, a, 0, 0, .5]); colliders.circle('post', x + sx * 1.2, z + sz * 1.2, .14); } }
    const g = merge([[new THREE.CylinderGeometry(.08, .11, 6, 8).translate(0, 3, 0), [.2, .21, .21, 0]], [new THREE.BoxGeometry(5.2, .09, .09).translate(2.6, 5.7, 0), [.2, .21, .21, 0]], [new THREE.BoxGeometry(1.25, .42, .24).translate(4.6, 5.5, 0), [.03, .03, .03, 0]], ...[[4.22, [.02, .9, .45, 1]], [4.6, [.05, .035, .0, 0]], [4.98, [.05, .005, .0, 0]]].map(([x, c]) => [new THREE.CylinderGeometry(.14, .14, .28, 12).rotateX(Math.PI / 2).translate(x, 5.5, 0), c])]); instanced(engine, g, at, 'signal'); }
  function merge(list) { const p = [], q = [], c = [], ix = []; for (const [g, col] of list) { const o = p.length / 3, A = g.attributes; for (let i = 0; i < A.position.count; i++) { p.push(A.position.getX(i), A.position.getY(i), A.position.getZ(i)); q.push(A.normal.getX(i), A.normal.getY(i), A.normal.getZ(i)); c.push(...col); } for (const i of g.index.array) ix.push(i + o); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); g.setIndex(ix); return g; }
  function instanced(e, base, list, name) { const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(list.flat()), 8); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(buf, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(buf, 4, 4)); g.instanceCount = list.length;
    const m = use(g, createMaterial({ name, scatter: true, attrs: ['color'], uniforms: { uNight }, uniformsGLSL: 'uniform float uNight;', surface: 'void surface(inout Surface s){ s.albedo=vCol.rgb*(vCol.a>.5?.6:1.); s.roughness=.5; s.metallic=vCol.a>.5?0.:.4; s.emissive=vCol.a>.5?vCol.rgb*mix(.35,22.,uNight):vec3(0.); }' }), { cascades: [0, 1] }); m.frustumCulled = false; return m; }
  { const all = [...kinds.maple, ...kinds.broadleaf], by = all.map(() => []); const park = v => v; trees.forEach(([x, z, s], i) => { if (kerbAt(x, z) < .8 || Math.hypot(x - route.start.x, z - route.start.z) < 13) return; const v = s ? 4 + i % 2 * 2 : i % all.length, k = all[v], sc = (s || 1) * (.85 + r() * .3), a = r() * 6.283; by[v].push(x, hill(x, z) + KERB - .05, z, sc, a, 0, 0, r()); colliders.circle('tree', x, z, Math.max(.16, k.trunkRadius * sc)); crowns.push(x, z, k.crown.centerH * sc, k.crown.radius * sc, k.crown.halfHeight * sc, k.crown.density, 0); void park; }); by.forEach((a, i) => { if (a.length) engine.scatter.add({ name: 'street tree' + i, ...all[i], instances: new Float32Array(a) }); }); }

  await step(.80, 'Parked cars');
  const layout = { city: true, size: SIZE, half, heightAt, terrainAt: heightAt, colliders, collide: colliders.collide, routes: [route], roads: streets, lanterns: [], creek: { n: 0 },
    masks: { size: 4, extraSize: 4, roadmap: new Uint8Array(64).fill(255), groundmap: new Uint8Array(64), extra: new Uint8Array(64) },
    normalAt(x, z, o = { x: 0, y: 1, z: 0 }) { const e = .2, a = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), b = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e), l = 1 / Math.hypot(a, 1, b); o.x = -a * l; o.y = l; o.z = -b * l; return o; },
    surfaceAt(x, z, o = {}) { const d = kerbAt(x, z), g = d > WALK && x > PARK[0] && x < PARK[1] && z > PARK[2] && z < PARK[3], s = g ? SURFACES.grass : SURFACES.asphalt; o.type = g ? 'grass' : 'asphalt'; o.grip = s.grip * (d > 0 && !g ? .96 : 1); o.roughness = s.roughness; o.drag = s.drag; o.wet = 0; return o; },
    nearestRoad(x, z, out = {}) { let b = 1e9; streets.forEach((s, k) => { const ns = k < 7, i = Math.max(12, Math.min(s.n - 12, Math.round(ns ? z + 270 : x + 280))), d = Math.hypot(s.x[i] - x, s.z[i] - z); if (d < b && Math.hypot(s.x[i], s.z[i]) > RING - 8) { b = d; out.road = s; out.index = i; out.s = i; out.dist = d; out.edge = d - s.width[i] / 2; } }); return out; } };
  const props = await createProps(engine, layout, r), course = createCourse(engine, layout, route);
  colliders.build(); await step(.90, 'Light between the houses'); engine.bakeVisibility(new Float32Array(crowns));
  const L = route.line, back = (L.n - Math.round(13 / L.step)) % L.n, home = { x: L.x[back] + L.tz[back] * 2.2, z: L.z[back] - L.tx[back] * 2.2, heading: Math.atan2(L.tx[back], L.tz[back]) }, brook = { near: 0, x: 0, z: 0 }, o = {}, laps = route.lapSeconds;
  return { city: true, layout, props, course, home, freeStart: home, medals: { city: { time: { gold: Math.round(laps * 1.30), silver: Math.round(laps * 1.48), bronze: Math.round(laps * 1.8) }, drift: { gold: 12000, silver: 6500, bronze: 3000 } } },
    update(camera, dt) { props.update(dt, camera); }, setNight(v) { uNight.value = v; }, setWeather() {},
    collideCamera(a, b) { const n = 6; for (let i = 1; i <= n; i++) { const k = i / n, h = colliders.collide(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, .28, o); if (h && h.depth > 0 && h.type === 'building') return Math.max(.3, k - .2); } return 1; },
    creekNear: () => brook, forestAt: () => .12, placeName: (x, z) => layout.nearestRoad(x, z).road?.name || null };
}
