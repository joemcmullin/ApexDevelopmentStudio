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
 * phone.js: a 3D phone that shows a real app screenshot.
 * ============================================================================
 *
 * WHAT THIS FILE IS
 *   Builds a phone out of simple shapes (body, side buttons, camera), lights it
 *   like a studio product photo, and puts the page's own screenshot on its
 *   screen. The phone leans toward the pointer and turns as the page scrolls.
 *   With `drag` on, it can be spun all the way round, and changing the screen
 *   sends it through one full turn, with the picture swapped while the back
 *   is showing.
 *
 * WHERE IT APPEARS
 *   Loaded by phones.js: the app cards on the home page and the Journey
 *   Tracker case study header.
 *
 * DEPENDS ON
 *   gl.js. The figure's <img> supplies the screen and stays in the page for
 *   screen readers. Styles: .phone.is-3d in home.css.
 *
 * HOW TO EDIT
 *   - Resting angle ........ REST (radians: turn, nod).
 *   - Phone thickness ...... DEEP. Bezel width: BEZEL. (Phone width is 1.)
 *   - Lighting ............. studio() in the shader.
 */

import { pacer, openGL, closeGL, program, mesh, lens, lookAt, rotation, multiply } from './gl.js'

const REST = [-0.5, 0.07]
const DEEP = 0.108
const BEZEL = 0.032
const ROUND = 0.165 // corner radius
const ROOM = 1.42 // the canvas is this much taller than the phone, so turning never clips

const VERTEX = `
in vec3 aAt; in vec3 aNormal;
uniform mat4 uTurn, uView; uniform vec3 uPlace;
out vec3 vAt, vNormal, vWorld; out vec3 vFlat;
void main(){
  vAt = aAt; vFlat = aNormal;
  vNormal = mat3(uTurn)*aNormal;
  vWorld = (uTurn*vec4(aAt+uPlace,1)).xyz;
  gl_Position = uView*vec4(vWorld,1);
}`

const FRAGMENT = `
in vec3 vAt, vNormal, vWorld; in vec3 vFlat;
uniform sampler2D uScreen; uniform vec3 uEye; uniform vec2 uHalf; uniform int uPart;
out vec4 color;
float box(vec2 p, vec2 h, float r){ vec2 q = abs(p)-h+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float panel(vec3 d, vec3 at, vec2 h, float soft){
  vec3 z = normalize(at), x = normalize(cross(vec3(0,1,0),z)), y = cross(z,x);
  float f = dot(d,z); if(f<=0.) return 0.;
  vec2 p = vec2(dot(d,x),dot(d,y))/f;
  return 1.-smoothstep(-soft,soft,box(p,h,.08));
}
// what a shiny surface sees: a tall white softbox on the left, a warm amber strip on the right
vec3 studio(vec3 d){
  vec3 c = mix(vec3(.035,.03,.025),vec3(.17,.155,.135),smoothstep(-.4,1.,d.y));
  c += vec3(1.,.97,.92)*1.25*panel(d,vec3(-1.,.35,.75),vec2(.28,.95),.16);
  c += vec3(1.,.72,.26)*1.1*panel(d,vec3(1.,.1,.35),vec2(.16,1.3),.14);
  c += vec3(1.,.95,.88)*.8*panel(d,vec3(0.,1.,.25),vec2(.9,.3),.2);
  c += vec3(1.,.8,.45)*.5*panel(d,vec3(.2,.1,-1.),vec2(1.6,.16),.2);
  return c;
}
void main(){
  vec3 n = normalize(vNormal), v = normalize(uEye-vWorld), r = reflect(-v,n);
  float edge = pow(1.-max(dot(n,v),0.),5.);
  vec3 c;
  if(uPart==0 && vFlat.z>.999){
    float bezel = ${BEZEL.toFixed(3)}, d = box(vAt.xy,uHalf-bezel,${(ROUND - BEZEL).toFixed(3)});
    float on = 1.-smoothstep(-.5,.5,d/max(fwidth(d),1e-5));
    vec2 uv = vAt.xy/(uHalf-bezel)*.5+.5;
    vec3 screen = texture(uScreen,vec2(uv.x,1.-uv.y),-.6).rgb;
    c = mix(vec3(.012),screen*.97,on) + studio(r)*(.035+.6*edge);
  } else if(uPart==0 && vFlat.z<-.999){
    // frosted glass back
    vec3 soft = studio(normalize(r+n*.9));
    c = vec3(.20,.18,.15)*(.55+1.5*soft) + soft*(.10+.4*edge) + vec3(.05,.04,.025)*(vAt.y/uHalf.y*.5+.5);
  } else if(uPart==2){
    // camera lenses
    float d = length(vAt.xy)/.088;
    vec3 glass = vec3(.012,.012,.016)+studio(r)*(.12+.5*edge);
    float iris = smoothstep(.42,.36,d);
    glass = mix(glass,vec3(.03,.035,.06)+studio(r)*.3,iris);
    c = mix(glass,vec3(.5,.45,.38)*(.25+studio(r)),smoothstep(.80,.86,d));
  } else {
    // brushed metal frame, side buttons and camera plate
    vec3 soft = mix(studio(r),studio(normalize(r+n*.6)),.5);
    c = vec3(.60,.545,.47)*(.10+soft*1.05) + soft*edge*.5;
  }
  color = vec4(c,1.);
}`

const SHADOW_VERTEX = `
in vec2 aAt; uniform mat4 uView; uniform vec3 uBox; out vec2 vAt;
void main(){ vAt = aAt; gl_Position = uView*vec4(aAt.x*uBox.x,uBox.z,aAt.y*uBox.y,1); }`
const SHADOW_FRAGMENT = `
in vec2 vAt; out vec4 color;
void main(){ float d = length(vAt); color = vec4(0,0,0,.6*pow(max(1.-d,0.),1.7)); }`

/** A rounded slab, w by h by d, with softened edges. Used for the body, buttons and camera. */
function slab(w, h, d, r, bevel, corner = 14) {
  const at = [],
    normal = [],
    index = []
  const outline = []
  for (const [sx, sy, from] of [
    [1, 1, 0],
    [-1, 1, 1],
    [-1, -1, 2],
    [1, -1, 3],
  ])
    for (let i = 0; i <= corner; i++) {
      const a = (from + i / corner) * (Math.PI / 2)
      outline.push([sx * (w / 2 - r), sy * (h / 2 - r), Math.cos(a), Math.sin(a)])
    }
  const N = outline.length,
    K = 10
  for (let k = 0; k <= K; k++) {
    const t = (k / K) * 2 - 1,
      a = t * (Math.PI / 2)
    const inset = bevel * (1 - Math.cos(a)),
      z = Math.sign(t) * (d / 2 - bevel) + bevel * Math.sin(a)
    for (const [cx, cy, nx, ny] of outline) {
      at.push(cx + nx * (r - inset), cy + ny * (r - inset), z)
      normal.push(nx * Math.cos(a), ny * Math.cos(a), Math.sin(a))
    }
    if (k < K)
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N,
          o = k * N
        index.push(o + i, o + j, o + N + i, o + j, o + N + j, o + N + i)
      }
  }
  for (const side of [1, -1]) {
    const mid = at.length / 3
    at.push(0, 0, (side * d) / 2)
    normal.push(0, 0, side)
    for (const [cx, cy, nx, ny] of outline) {
      at.push(cx + nx * (r - bevel), cy + ny * (r - bevel), (side * d) / 2)
      normal.push(0, 0, side)
    }
    for (let i = 0; i < N; i++) {
      const p = mid + 1 + i,
        q = mid + 1 + ((i + 1) % N)
      if (side > 0) index.push(mid, p, q)
      else index.push(mid, q, p)
    }
  }
  return { at: new Float32Array(at), normal: new Float32Array(normal), index }
}

/**
 * Lays a 3D phone over `figure`. Returns null when 3D isn't available, or an
 * object whose show(image) changes the screen.
 */
export async function mountPhone(figure, { drag = false } = {}) {
  const img = figure.querySelector('img')
  await img.decode().catch(() => {})
  if (!img.naturalWidth) return null

  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  const gl = openGL(canvas)
  if (!gl) return null
  const body = program(gl, VERTEX, FRAGMENT),
    shade = program(gl, SHADOW_VERTEX, SHADOW_FRAGMENT)

  // the phone is 1 wide, and as tall as its screenshot needs
  const inner = 1 - BEZEL * 2
  const tall = (inner * img.naturalHeight) / img.naturalWidth + BEZEL * 2
  const part = (s) =>
    mesh(
      gl,
      body,
      [
        ['aAt', 3, s.at],
        ['aNormal', 3, s.normal],
      ],
      s.index,
    )
  const drawBody = part(slab(1, tall, DEEP, ROUND, 0.022))
  const drawPower = part(slab(0.03, 0.27, 0.036, 0.012, 0.007, 5))
  const drawVolume = part(slab(0.03, 0.15, 0.036, 0.012, 0.007, 5))
  const drawPlate = part(slab(0.46, 0.46, 0.035, 0.13, 0.012))
  const drawLens = part(slab(0.176, 0.176, 0.05, 0.0879, 0.008, 16))
  const drawShadow = mesh(
    gl,
    shade,
    [['aAt', 2, new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1])]],
    [0, 1, 2, 0, 2, 3],
  )

  const sharpen = gl.getExtension('EXT_texture_filter_anisotropic')
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  const paint = (image) => {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.generateMipmap(gl.TEXTURE_2D)
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  if (sharpen) gl.texParameterf(gl.TEXTURE_2D, sharpen.TEXTURE_MAX_ANISOTROPY_EXT, 8)
  // the larger file in srcset gives a crisper screen
  const largest = (img.getAttribute('srcset') || '').split(',').pop().trim().split(' ')[0]
  let screen = img
  if (largest) {
    const big = new Image()
    big.src = largest
    await big.decode().then(
      () => (screen = big),
      () => {},
    )
  }
  paint(screen)
  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.CULL_FACE)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  let W = 1,
    H = 1,
    seen = false,
    raf = 0,
    last = 0,
    clock = 0,
    over = false,
    waiting = null // the next screen, held until the phone's back is showing
  const now = { yaw: REST[0] - 0.7, pitch: REST[1] } // where the phone is
  const aim = { x: 0, y: 0 } // the pointer's pull, -1 to 1
  const spin = { extra: 0, nod: 0, speed: 0, held: false, turns: null } // from dragging and screen changes

  const size = () => {
    const h = figure.clientHeight * ROOM,
      w = Math.max(figure.clientWidth * 1.9, h * 0.72),
      d = Math.min(devicePixelRatio || 1, 2)
    W = w
    H = h
    canvas.style.width = w + 'px'
    canvas.style.height = h + 'px'
    canvas.width = Math.round(w * d)
    canvas.height = Math.round(h * d)
    wake()
  }

  function draw() {
    const fov = 24,
      away = (tall * ROOM * 0.5) / Math.tan((fov * Math.PI) / 360) + DEEP / 2
    const eye = [0, 0, away]
    const view = multiply(lens(fov, W / H, 0.5, away * 2), lookAt(eye, [0, 0, 0], [0, 1, 0]).view)
    const bob = drag ? 0.018 * Math.sin(clock * 1.1) : 0
    const turn = rotation(now.yaw, now.pitch, -0.035)
    turn[13] = bob
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

    gl.useProgram(shade.p)
    gl.enable(gl.BLEND)
    gl.disable(gl.CULL_FACE)
    gl.depthMask(false)
    gl.uniformMatrix4fv(shade.u.uView, false, view)
    const wide = 0.42 + 0.42 * Math.abs(Math.cos(now.yaw))
    gl.uniform3f(shade.u.uBox, wide, 0.5, -tall / 2 - 0.1)
    drawShadow()
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    gl.enable(gl.CULL_FACE)

    gl.useProgram(body.p)
    gl.uniformMatrix4fv(body.u.uView, false, view)
    gl.uniformMatrix4fv(body.u.uTurn, false, turn)
    gl.uniform3fv(body.u.uEye, eye)
    gl.uniform2f(body.u.uHalf, 0.5, tall / 2)
    const put = (kind, x, y, z, shape) => {
      gl.uniform1i(body.u.uPart, kind)
      gl.uniform3f(body.u.uPlace, x, y, z)
      shape()
    }
    put(0, 0, 0, 0, drawBody)
    const top = tall / 2
    put(1, 0.497, top - 0.66, 0, drawPower)
    put(1, -0.497, top - 0.58, 0, drawVolume)
    put(1, -0.497, top - 0.78, 0, drawVolume)
    // seen from the back, the camera sits top left
    const cx = 0.5 - 0.3,
      cy = top - 0.3,
      cz = -DEEP / 2
    put(1, cx, cy, cz - 0.01, drawPlate)
    for (const [x, y] of [
      [0.105, 0.105],
      [0.105, -0.105],
      [-0.105, 0],
    ])
      put(2, cx + x, cy + y, cz - 0.03, drawLens)
  }

  /** How far the phone has travelled up the screen: -1 entering at the bottom, 1 leaving at the top. */
  const travel = () => {
    const r = figure.getBoundingClientRect()
    return Math.max(-1, Math.min(1, 1 - (r.top + r.height / 2) / (innerHeight / 2)))
  }

  /** Hands back to the flat picture, if 3D stops working or can't keep up. */
  function giveUp() {
    if (over) return
    over = true
    sleep()
    off.abort()
    watch.disconnect()
    fit.disconnect()
    figure.classList.remove('is-3d', 'can-drag')
    figure.closest('.is-3d')?.classList.remove('is-3d')
    canvas.remove()
    closeGL(gl)
  }
  const pace = pacer(giveUp)

  const FULL = Math.PI * 2
  function tick(t) {
    raf = requestAnimationFrame(tick)
    if (last) pace(t - last)
    if (over) return
    const dt = last ? Math.min((t - last) / 1000, 0.05) : 0.016
    last = t
    clock += dt
    if (!spin.held) {
      spin.extra += spin.speed * dt
      spin.speed *= Math.exp(-2.6 * dt)
      // settle on the nearest front view, or on the turn a new screen asked for
      const front = Math.round(spin.extra / FULL) * FULL
      const goal = spin.turns ?? front
      const turning = spin.turns !== null
      if (turning || Math.abs(spin.speed) < 1.2)
        spin.extra += (goal - spin.extra) * (1 - Math.exp(-(turning ? 3.4 : 2.2) * dt))
      if (turning && Math.abs(goal - spin.extra) < 0.02) spin.turns = null
      spin.nod += (0 - spin.nod) * (1 - Math.exp(-2.2 * dt))
    }
    const sway = drag ? 0.07 * Math.sin(clock * 0.6) : 0
    const yaw = (drag ? REST[0] : REST[0] + 0.45 * travel()) + aim.x * 0.42 + sway + spin.extra
    const pitch = REST[1] + aim.y * 0.14 + spin.nod
    const k = 1 - Math.exp(-(spin.held ? 18 : 6) * dt)
    now.yaw += (yaw - now.yaw) * k
    now.pitch += (pitch - now.pitch) * k
    if (waiting && Math.cos(now.yaw) < -0.1) {
      paint(waiting)
      waiting = null
    }
    draw()
    // the cards rest once they stop moving. Scrolling or the pointer wakes them.
    if (!drag && Math.abs(yaw - now.yaw) + Math.abs(pitch - now.pitch) < 0.0008) sleep()
  }
  const sleep = () => {
    cancelAnimationFrame(raf)
    raf = 0
    last = 0
  }
  function wake() {
    if (!raf && seen && !document.hidden && !over) raf = requestAnimationFrame(tick)
  }

  /* ---------- pointer, scroll and drag ---------- */
  const area = figure.closest('.prod, .page-hero') || figure
  const off = new AbortController(),
    on = (el, type, fn, more) =>
      el.addEventListener(type, fn, { signal: off.signal, passive: true, ...more })
  on(area, 'pointermove', (e) => {
    if (e.pointerType !== 'mouse' || spin.held) return
    const r = figure.getBoundingClientRect()
    aim.x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (area.clientWidth / 2)))
    aim.y = Math.max(
      -1,
      Math.min(1, (e.clientY - (r.top + r.height / 2)) / (area.clientHeight / 2)),
    )
    wake()
  })
  on(area, 'pointerleave', () => {
    aim.x = aim.y = 0
    wake()
  })
  if (!drag) on(window, 'scroll', wake)
  on(document, 'visibilitychange', () => (document.hidden ? sleep() : wake()))
  if (drag) {
    let px = 0,
      py = 0,
      pt = 0
    on(figure, 'pointerdown', (e) => {
      if (e.button) return
      figure.setPointerCapture(e.pointerId)
      spin.held = true
      spin.speed = 0
      spin.turns = null
      if (waiting) {
        paint(waiting)
        waiting = null
      }
      px = e.clientX
      py = e.clientY
      pt = e.timeStamp
    })
    on(figure, 'pointermove', (e) => {
      if (!spin.held) return
      const dx = (e.clientX - px) * 0.0105,
        dt = Math.max(8, e.timeStamp - pt) / 1000
      spin.extra += dx
      spin.speed = spin.speed * 0.6 + Math.max(-14, Math.min(14, dx / dt)) * 0.4
      spin.nod = Math.max(-0.5, Math.min(0.5, spin.nod + (e.clientY - py) * 0.004))
      px = e.clientX
      py = e.clientY
      pt = e.timeStamp
    })
    const release = () => (spin.held = false)
    on(figure, 'pointerup', release)
    on(figure, 'pointercancel', release)
  }

  const watch = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting
    if (seen) wake()
    else sleep()
  })
  const fit = new ResizeObserver(size)
  canvas.addEventListener('webglcontextlost', giveUp)
  addEventListener('pagehide', (e) => e.persisted || closeGL(gl), { signal: off.signal })

  size()
  draw()
  figure.append(canvas)
  figure.classList.add('is-3d')
  if (drag) figure.classList.add('can-drag')
  fit.observe(figure)
  watch.observe(figure)

  return {
    show(image) {
      if (over) return
      waiting = image
      spin.speed = 0
      spin.turns = (Math.round(spin.extra / FULL) + 1) * FULL
      wake()
    },
  }
}
