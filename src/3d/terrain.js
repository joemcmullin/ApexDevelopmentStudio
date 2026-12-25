/*
 * ==========================================================================
 *   Apex Development Studio LLC
 *   https://apexdevelopmentstudio.com
 * ==========================================================================
 *
 *   Designed and engineered by
 *
 *       A P E X   D E V E L O P M E N T   S T U D I O   L L C
 *       https://apexdevelopmentstudio.com
 *       joemcmullin@apexdevelopmentstudio.com
 *
 *   Built with plain HTML, CSS and JavaScript, bundled by Vite.
 *
 *   Copyright (c) 2026 Apex Development Studio LLC. All rights reserved.
 * ==========================================================================
 */

/*
 * ============================================================================
 * terrain.js: the 3D mountain behind the home page headline.
 * ============================================================================
 *
 * WHAT THIS FILE IS
 *   The contour map behind the page headline as a real 3D landscape. It opens as the flat
 *   map seen from straight above, then the camera swings down and the map
 *   turns out to be a mountain, with the Apex mark standing on its summit.
 *     - Moving the pointer moves the summit and leans the camera a little.
 *     - A click or tap plants a peak (up to 5, the oldest goes first).
 *     - Every few seconds a ring of light runs down the slopes: the "signal".
 *
 * WHERE IT APPEARS
 *   The home page hero (started by home.js) and the header of every inner page
 *   (started by page.js), on screens that can draw 3D. It loads only when it is
 *   needed. Visitors who ask for reduced motion, and browsers without 3D
 *   graphics, get the flat map (flat-map.js) on the home page and the still
 *   picture (topo-bg.webp) on the others.
 *
 * DEPENDS ON
 *   gl.js, and the header element it is given. Colors match home.css (--stage, --amber).
 *
 * HOW TO EDIT
 *   - Mountain height, width .... HEIGHT here, and `mountain` in the FIELD shader.
 *   - Where it stands on screen . `frame()` below ("shift", -1 to 1).
 *   - A page's own mountain ..... `seed`. Each number gives different ridges.
 *   - Camera angle .............. LOW (degrees above the ground).
 *   - Lines per unit of height .. STEP. Smaller draws more lines.
 *   - Signal ring timing ........ PULSE (seconds between rings).
 *
 * STAYING LIGHT
 *   It stops drawing when the hero is off screen or the tab is hidden. If a
 *   device can't keep up, it first lowers the picture's sharpness, then hands
 *   back to the flat map.
 */

import {
  openGL,
  pacer,
  closeGL,
  program,
  mesh,
  lens,
  lookAt,
  rotation,
  multiply,
  norm,
  cross,
  dot,
  sub,
} from './gl.js'

const HEIGHT = 2.9
const STEP = 0.115
const LOW = 21
const PULSE = 7
const HALF_X = 17 // the ground reaches this far left and right of the summit
const FAR_Z = -11 // and this far back
const NEAR_Z = 5.5 // and this far forward
const num = (n) => n.toFixed(3) // numbers written into shader code need a decimal point

/* The shape of the ground: rolling hills, the main mountain with its ridges, and planted peaks. */
const FIELD = `
uniform vec2 uSummit;
uniform float uRise, uTime, uSeed; // uSeed gives each page its own ridges and hills
uniform vec3 uPeaks[5];
uint mixBits(uvec2 q){ q = 1103515245u*((q>>1u)^q.yx); uint n = 1103515245u*(q.x^(q.y>>3u)); return n^(n>>16u); }
vec2 slope(ivec2 c){ float a = float(mixBits(uvec2(c+4096))&65535u)*9.58738e-5; return vec2(cos(a),sin(a)); }
float noise(vec2 p){
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p), w = f*f*f*(f*(f*6.-15.)+10.);
  float a = dot(slope(i),f), b = dot(slope(i+ivec2(1,0)),f-vec2(1,0)),
        c = dot(slope(i+ivec2(0,1)),f-vec2(0,1)), d = dot(slope(i+ivec2(1,1)),f-vec2(1,1));
  return mix(mix(a,b,w.x),mix(c,d,w.x),w.y);
}
float ridges(vec2 p){
  float s = 0., a = .5, k = 1.;
  for(int i=0;i<4;i++){ float v = noise(p)*1.7, n = 1.-sqrt(v*v+.012); n *= n; s += a*n*k; k = clamp(n*1.3,0.,1.); a *= .45; p = mat2(1.6,1.2,-1.2,1.6)*p; }
  return s;
}
float mountain(float r){ return .2*exp(-r*r*.3)+.8*exp(.35-sqrt(.1225+r*r*1.05)); }
// long spurs that run down from the summit, bent so no two are alike
float spurs(vec2 d, float r){
  float a = atan(d.y,d.x)+uSeed+.5*noise(d*.7+2.+uSeed)+.22*r;
  float s = abs(sin(a*2.5+.5+.35*sin(a+1.)));
  float k = abs(sin(a*5.5+1.1+.5*sin(a*2.)));
  return 1.-(.72*sqrt(s*s+.01)+.28*sqrt(k*k+.01)*smoothstep(.5,1.6,r));
}
float ground(vec2 p){
  float r = distance(p,uSummit);
  float open = smoothstep(0.,1.5,r);
  vec2 bend = p+.38*vec2(noise(p*.8+9.),noise(p*.8-5.)); // warps the ridges so they wander
  float hills = .42*noise(p*.42+3.1+uSeed)+.2*noise(p*.95-1.7+uSeed)+.16;
  hills += .55*smoothstep(3.,9.,-p.y)*(ridges(p*.33+7.+uSeed)-.15);
  float h = hills*open + ${num(HEIGHT)}*mountain(r)*mix(1.,.36+.86*spurs(p-uSummit,r)+.62*ridges(bend*1.05+4.7+uSeed),smoothstep(.0,1.3,r)*.95);
  for(int i=0;i<5;i++){
    float q = distance(p,uPeaks[i].xy);
    h += uPeaks[i].z*(.5*exp(-q*q*5.)+.5*exp(1.-sqrt(1.+q*q*26.)))*mix(1.,.6+.7*ridges(p*1.4),smoothstep(0.,.4,q));
  }
  return h*uRise;
}`

const GROUND_VERTEX = `
in vec2 aAt;
uniform mat4 uView;
out vec3 vAt; out vec3 vNormal;
${FIELD}
void main(){
  // the grid is finest in the middle. Slide that part along with the summit.
  float u = aAt.x/${num(HALF_X)};
  vec2 p = vec2(aAt.x+uSummit.x*(1.-u*u)*(1.-u*u),aAt.y);
  float e = .035, h = ground(p);
  vNormal = vec3(h-ground(p+vec2(e,0)), e, h-ground(p+vec2(0,e)));
  vAt = vec3(p.x,h,p.y);
  gl_Position = uView*vec4(vAt,1);
}`

const GROUND_FRAGMENT = `
in vec3 vAt; in vec3 vNormal;
uniform vec3 uEye;
uniform vec2 uSummit, uSize;
uniform float uRise, uTime, uTilt, uPhone, uTop;
out vec4 color;
const vec3 STAGE = vec3(.047,.043,.035), AMBER = vec3(.949,.698,.2);
float line(float v, float width){
  float w = fwidth(v), d = abs(fract(v-.5)-.5)/max(w,1e-5);
  return (1.-smoothstep(width-.5,width+.5,d))*(1.-smoothstep(.3,.75,w));
}
void main(){
  vec3 n = normalize(vNormal), toEye = normalize(uEye-vAt);
  float level = vAt.y/${num(STEP)}, high = clamp(vAt.y/uTop,0.,1.);
  // a low warm light from behind and to the right, a faint one from the left
  float key = max(dot(n,normalize(vec3(.85,.42,.12))),0.), fill = max(dot(n,normalize(vec3(-.8,.45,.25))),0.);
  float rim = pow(1.-max(dot(n,toEye),0.),3.);
  vec3 land = STAGE*.82 + AMBER*(key*key*.62*(.12+.88*high) + rim*.12*high) + vec3(.10,.085,.06)*fill*.55*(.25+high);
  float px = uPhone>.5 ? 1. : .72;
  float every = line(level,px*.72), fifth = line(level/5.,px);
  float light = .42+.85*key+.35*high;
  vec3 lines = AMBER*max(every*.40, fifth*(.42+.5*high))*light;
  // the summit ring: the last line below the top is the brightest, as on the flat map
  float crown = smoothstep(uTop-${num(STEP)}*3.2,uTop-${num(STEP)}*1.4,vAt.y)*(1.-step(1.4,distance(vAt.xz,uSummit)));
  lines += AMBER*every*crown*.75;
  // the signal: a ring of light that starts at the top and runs downhill
  float at = 1.15-1.3*fract(uTime/${num(PULSE)});
  float ring = exp(-pow((high-at)*(at>high?22.:7.),2.))*smoothstep(-.05,.25,at);
  float near = exp(-pow(distance(vAt.xz,uSummit)*.3,2.));
  lines += AMBER*(every*.8+.05)*ring*near;
  vec3 c = land+lines;
  // fade into the page: with distance, at the edges of the ground, and behind the headline
  float seen = (1.-smoothstep(5.5,10.5,length(vAt.xz*vec2(.62,1.))))*smoothstep(${num(NEAR_Z)},${num(NEAR_Z - 2.5)},vAt.z);
  vec2 s = gl_FragCoord.xy/uSize;
  float copy = uPhone>.5 ? smoothstep(.60,.34,s.y) : smoothstep(.30,.66,s.x+.10*(1.-s.y));
  c = mix(STAGE,c,mix(uPhone>.5?.16:.30+.22*near,1.,copy));
  color = vec4(c*seen,seen);
}`

const MARK_VERTEX = `
in vec3 aAt; in vec3 aNormal;
uniform mat4 uView, uTurn; uniform vec3 uPlace; uniform float uScale;
out vec3 vNormal; out vec3 vAt;
void main(){
  vNormal = mat3(uTurn)*aNormal;
  vAt = (uTurn*vec4(aAt,1)).xyz*uScale+uPlace;
  gl_Position = uView*vec4(vAt,1);
}`

const MARK_FRAGMENT = `
in vec3 vNormal; in vec3 vAt;
uniform vec3 uEye; uniform float uGlow;
out vec4 color;
void main(){
  vec3 n = normalize(vNormal), v = normalize(uEye-vAt), r = reflect(-v,n);
  if(dot(n,v)<0.) r = reflect(-v,-n);
  float sky = smoothstep(-.2,.9,r.y), side = smoothstep(.35,.95,dot(r,normalize(vec3(.8,.35,.5))));
  float left = smoothstep(.6,.98,dot(r,normalize(vec3(-.8,.3,.5))));
  vec3 gold = vec3(.949,.698,.2);
  vec3 c = gold*(.52+.45*sky) + vec3(1.,.86,.55)*(side*.75+left*.4);
  color = vec4(mix(c,gold,uGlow),1.);
}`

/** The Apex mark as solid shapes: the arrowhead (a faceted needle) and its ring. */
function markShapes() {
  const at = [],
    normal = [],
    index = []
  const face = (a, b, c) => {
    const n = norm(cross(sub(b, a), sub(c, a)))
    for (const p of [a, b, c]) {
      index.push(at.length / 3)
      at.push(...p)
      normal.push(...n)
    }
  }
  // the outline of the arrowhead in favicon.svg, scaled so the ring's radius is 1
  const s = 1 / 26
  const tip = [0, 19 * s, 0],
    right = [13 * s, -15 * s, 0],
    notch = [0, -7 * s, 0],
    left = [-13 * s, -15 * s, 0]
  for (const z of [0.2, -0.2]) {
    const ridge = [0, -2 * s, z],
      f = z > 0 ? face : (a, b, c) => face(a, c, b)
    f(ridge, right, tip)
    f(ridge, tip, left)
    f(ridge, left, notch)
    f(ridge, notch, right)
  }
  const needle = { at, normal, index }

  const ring = { at: [], normal: [], index: [] },
    A = 72,
    B = 10
  for (let i = 0; i <= A; i++)
    for (let j = 0; j <= B; j++) {
      const a = (i / A) * 6.28319,
        b = (j / B) * 6.28319
      const n = [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)]
      ring.at.push(Math.cos(a) + n[0] * 0.07, Math.sin(a) + n[1] * 0.07, n[2] * 0.07)
      ring.normal.push(...n)
      if (i < A && j < B) {
        const k = i * (B + 1) + j
        ring.index.push(k, k + B + 1, k + 1, k + 1, k + B + 1, k + B + 2)
      }
    }
  return { needle, ring }
}

const mix = (a, b, t) => a + (b - a) * t
const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10)

/**
 * Starts the mountain inside `hero`, behind its words. Returns false when 3D
 * isn't available. `under` is the element the mountain goes right after (left
 * out, it goes first). `seed` picks the shape. `aside` rests the summit
 * farther right on wide screens, clear of anything in front of it. `onPlant(count)` runs after each planted peak. `onGiveUp()` runs if 3D stops
 * working or runs too slowly, after everything here has been cleaned up.
 */
export function startTerrain(hero, { under, seed = 0, aside = 0, onPlant, onGiveUp }) {
  const canvas = document.createElement('canvas')
  canvas.className = 'terrain'
  canvas.setAttribute('aria-hidden', 'true')
  const gl = openGL(canvas)
  if (!gl) return false

  const ground = program(gl, GROUND_VERTEX, GROUND_FRAGMENT)
  const mark = program(gl, MARK_VERTEX, MARK_FRAGMENT)

  const small = matchMedia('(max-width: 700px)').matches
  const NX = small ? 150 : 340,
    NZ = small ? 150 : 210
  const at = new Float32Array((NX + 1) * (NZ + 1) * 2),
    index = []
  for (let j = 0, k = 0; j <= NZ; j++)
    for (let i = 0; i <= NX; i++) {
      // points sit closer together near the summit, where the shape is busiest
      const u = (i / NX) * 2 - 1,
        v = j / NZ
      at[k++] = HALF_X * u * (0.3 + 0.7 * u * u)
      at[k++] = mix(FAR_Z, NEAR_Z, 1 - Math.pow(1 - v, 1.35))
      if (i < NX && j < NZ) {
        const n = j * (NX + 1) + i
        index.push(n, n + NX + 1, n + 1, n + 1, n + NX + 1, n + NX + 2)
      }
    }
  const drawGround = mesh(gl, ground, [['aAt', 2, at]], index)
  const shapes = markShapes()
  const [drawNeedle, drawRing] = [shapes.needle, shapes.ring].map((s) =>
    mesh(
      gl,
      mark,
      [
        ['aAt', 3, new Float32Array(s.at)],
        ['aNormal', 3, new Float32Array(s.normal)],
      ],
      s.index,
    ),
  )
  gl.enable(gl.DEPTH_TEST)

  const label = document.createElement('span')
  label.className = 'summit-label'
  label.setAttribute('aria-hidden', 'true')
  label.textContent = 'APEX'
  if (under) under.after(canvas, label)
  else hero.prepend(canvas, label)

  let W = 1,
    H = 1,
    sharp = Math.min(devicePixelRatio || 1, small ? 2 : 1.75),
    seen = true,
    over = false,
    raf = 0,
    clock = 0,
    last = 0,
    camera = null
  const rest = innerWidth < 961 ? 0 : aside
  const summit = { x: rest, z: 0, tx: rest, tz: 0 } // eases from x, z toward tx, tz
  const lean = { x: 0, y: 0, tx: 0, ty: 0 } // the pointer's pull on the camera, -1 to 1
  const peaks = [] // [x, z, height now, full height]
  const peakData = new Float32Array(15)

  const size = () => {
    const r = hero.getBoundingClientRect()
    W = r.width
    H = r.height
    canvas.width = Math.round(W * sharp)
    canvas.height = Math.round(H * sharp)
  }

  /** Where the camera is and where the summit sits on screen, for this moment. */
  function frame() {
    const phone = W < 900 // phones and small tablets: the mountain stands below the text
    const open = smooth(Math.min(1, clock / 2.8)) // 0 = straight above, 1 = down at the mountain
    const gone = Math.min(1, Math.max(0, scrollY / (H || 1)))
    const tilt = mix(89, LOW + lean.y * 4 + gone * 26, open) * (Math.PI / 180)
    const turn = open * (0.13 * Math.sin(clock * 0.11) + lean.x * 0.16)
    const back = phone ? 14 : 10.6
    const target = [0, mix(0, 1.2, open), 0]
    const eye = [
      target[0] + Math.sin(turn) * Math.cos(tilt) * back,
      target[1] + Math.sin(tilt) * back,
      target[2] + Math.cos(turn) * Math.cos(tilt) * back,
    ]
    const shift = phone ? [0.08, -0.75] : [W < 1100 ? 0.5 : 0.48, mix(0, -0.1, open)]
    const aspect = W / H
    // keep the mountain the same share of the hero whatever its shape
    const fov = phone ? Math.max(38, 2 * Math.atan(0.3 / aspect) * 57.2958 * 0.62) : 34
    const look = lookAt(eye, target, [0, 1, 0])
    const view = multiply(lens(fov, aspect, 0.5, 40, shift), look.view)
    const f = 1 / Math.tan((fov * Math.PI) / 360)
    camera = { eye, view, look, shift, f, aspect, phone, open }
    return camera
  }

  /** The spot on the ground under a point on the screen. */
  function groundAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect(),
      c = camera || frame()
    const x = ((((clientX - r.left) / W) * 2 - 1 - c.shift[0]) * c.aspect) / c.f,
      y = (1 - ((clientY - r.top) / H) * 2 - c.shift[1]) / c.f
    const d = [0, 1, 2].map((k) => c.look.x[k] * x + c.look.y[k] * y - c.look.z[k])
    if (d[1] > -0.02) return null // pointing at the sky
    const t = (0.35 - c.eye[1]) / d[1]
    return [c.eye[0] + d[0] * t, c.eye[2] + d[2] * t]
  }

  function draw() {
    const c = frame()
    const rise = Math.min(1, 0.9 + 0.1 * c.open)
    const top = HEIGHT * rise
    peakData.fill(0)
    peaks.forEach((p, i) => peakData.set([p[0], p[1], p[2]], i * 3))
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.useProgram(ground.p)
    gl.uniformMatrix4fv(ground.u.uView, false, c.view)
    gl.uniform3fv(ground.u.uEye, c.eye)
    gl.uniform2f(ground.u.uSummit, summit.x, summit.z)
    gl.uniform3fv(ground.u.uPeaks, peakData)
    gl.uniform2f(ground.u.uSize, canvas.width, canvas.height)
    gl.uniform1f(ground.u.uRise, rise)
    gl.uniform1f(ground.u.uTime, clock)
    gl.uniform1f(ground.u.uSeed, seed)
    gl.uniform1f(ground.u.uTop, top)
    gl.uniform1f(ground.u.uPhone, c.phone ? 1 : 0)
    drawGround()

    // the mark floats just above the summit and lies flat while the camera is overhead
    const scale = c.phone ? 0.3 : 0.32
    // a peak planted under the mark lifts it
    const lift = peaks.reduce((sum, p) => {
      const q = Math.hypot(p[0] - summit.x, p[1] - summit.z)
      return sum + p[2] * Math.exp(-q * q * 4)
    }, 0)
    const place = [
      summit.x,
      top + lift + 0.06 + scale * 1.07 * c.open + 0.03 * Math.sin(clock * 1.3),
      summit.z,
    ]
    const lie = -(Math.PI / 2) * (1 - c.open)
    gl.useProgram(mark.p)
    gl.uniformMatrix4fv(mark.u.uView, false, c.view)
    gl.uniform3fv(mark.u.uEye, c.eye)
    gl.uniform3fv(mark.u.uPlace, place)
    gl.uniform1f(mark.u.uScale, scale)
    gl.uniform1f(mark.u.uGlow, 1 - c.open)
    gl.uniformMatrix4fv(mark.u.uTurn, false, rotation(0.22 * Math.sin(clock * 0.4), lie))
    drawRing()
    gl.uniformMatrix4fv(mark.u.uTurn, false, rotation(c.open * 0.75 * Math.sin(clock * 0.7), lie))
    drawNeedle()

    // the label rides beside the mark
    const m = c.view,
      p = [place[0], place[1], place[2]]
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]
    const lx = (((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w) * 0.5 + 0.5) * W
    const ly = (0.5 - ((m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w) * 0.5) * H
    const off = (scale * 1.07 * c.f * H * 0.5) / w + 12
    label.style.transform = `translate(${(lx + off).toFixed(1)}px, ${ly.toFixed(1)}px) translateY(-50%)`
  }

  /* ---------- keeping up: soften the picture first, then give up ---------- */
  const pace = pacer(() => {
    if (sharp > 1) {
      sharp = 1
      size()
    } else stop()
  })

  function tick(now) {
    raf = requestAnimationFrame(tick)
    if (now - last < 14) return // no need to draw faster than 60 times a second
    const ms = last ? now - last : 16
    last = now
    pace(ms)
    if (over) return
    const dt = Math.min(ms, 60) / 1000,
      ease = (rate) => 1 - Math.exp(-rate * dt)
    clock += dt
    summit.x += (summit.tx - summit.x) * ease(3.2)
    summit.z += (summit.tz - summit.z) * ease(3.2)
    lean.x += (lean.tx - lean.x) * ease(2.6)
    lean.y += (lean.ty - lean.y) * ease(2.6)
    for (const p of peaks) p[2] += (p[3] - p[2]) * ease(3)
    draw()
  }
  const run = () => {
    const should = seen && !document.hidden && !over
    if (should && !raf) {
      last = 0
      raf = requestAnimationFrame(tick)
    } else if (!should && raf) {
      cancelAnimationFrame(raf)
      raf = 0
    }
  }

  /* ---------- pointer ---------- */
  const move = (e) => {
    const r = hero.getBoundingClientRect()
    lean.tx = ((e.clientX - r.left) / W) * 2 - 1
    lean.ty = 1 - ((e.clientY - r.top) / H) * 2
    // the summit stands under the pointer, from one edge of the hero to the other,
    // held in a little so its mark stays in sight
    const c = camera || frame()
    summit.tz = Math.max(-1.6, Math.min(1.2, -1.2 * lean.ty))
    const mid = [0, 0.8, summit.tz],
      depth = dot(c.look.z, sub(c.eye, mid)),
      across = ((lean.tx * 0.9 - c.shift[0]) * c.aspect * depth) / c.f
    const reach = (across - dot(c.look.x, sub(mid, c.eye))) / c.look.x[0]
    summit.tx = Math.max(-HALF_X * 0.7, Math.min(HALF_X * 0.7, reach))
  }
  const leave = () => {
    summit.tx = rest
    summit.tz = lean.tx = lean.ty = 0
  }
  const plant = (e) => {
    if (e.target.closest('a,button,.phone-stage') || String(getSelection())) return
    const g = groundAt(e.clientX, e.clientY)
    if (!g || g[1] < -8) return
    peaks.push([g[0], g[1], 0, 0.95])
    if (peaks.length > 5) peaks.shift()
    onPlant?.(peaks.length)
  }
  const lost = (e) => {
    e.preventDefault()
    stop()
  }
  hero.addEventListener('pointermove', move)
  hero.addEventListener('pointerleave', leave)
  hero.addEventListener('click', plant)
  canvas.addEventListener('webglcontextlost', lost)
  document.addEventListener('visibilitychange', run)
  const watch = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting
    run()
  })
  const fit = new ResizeObserver(size)

  function stop() {
    if (over) return
    over = true
    run()
    hero.removeEventListener('pointermove', move)
    hero.removeEventListener('pointerleave', leave)
    hero.removeEventListener('click', plant)
    canvas.removeEventListener('webglcontextlost', lost)
    document.removeEventListener('visibilitychange', run)
    watch.disconnect()
    fit.disconnect()
    closeGL(gl)
    canvas.remove()
    label.remove()
    onGiveUp()
  }

  size()
  fit.observe(hero)
  watch.observe(hero)
  return true
}
