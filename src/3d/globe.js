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
 * globe.js: the 3D globe in the HINA card.
 * ============================================================================
 *
 * WHAT THIS FILE IS
 *   The whole Earth, built from satellite elevation data. The countries HINA
 *   works in, or plans to, stand out in amber. Light runs along an arc from
 *   HINA's headquarters in Middleburg, Virginia to its operations center on Molokaʻi,
 *   and from there along arcs to every other place.
 *     - On the overview the globe opens over Virginia, then turns west by
 *       itself, slowly over the Pacific and faster over the far side. Dragging
 *       stops it. Pressing Overview starts it again.
 *     - Choosing a place flies the camera there. Dragging turns the globe.
 *     - Mountains and sea floor are true shapes with the height exaggerated,
 *       because at true scale they would be too flat to see.
 *
 * WHERE IT APPEARS
 *   The HINA card on the home page. hina-map.js starts it and supplies the
 *   places, which are written in index.html.
 *
 * DEPENDS ON
 *   gl.js, and the data files in public/media/globe/:
 *     asia-height.webp, world-height.webp .. elevation. Brighter is higher.
 *                        The coast sits at COAST. "asia" is the sharper one.
 *     asia-places.webp, world-places.webp .. which HINA country each spot
 *                        belongs to (25 times its number, 1 to 9. 10 is the rest
 *                        of the United States).
 *     place-4.webp to place-9.webp .. close-ups of the islands and Virginia, loaded
 *                        when one is chosen. Top half: elevation. Bottom half:
 *                        white where the land belongs to that place. The area
 *                        each one covers is in CLOSE_UPS.
 *     borders.json ..... land borders of Laos, Thailand and Papua New Guinea.
 *   Sources: Terrain Tiles on AWS (SRTM, GMTED2010, ETOPO1), Natural Earth,
 *   and the U.S. Census Bureau for Virginia's outline.
 *
 * HOW TO EDIT
 *   - Places and camera views .. the buttons in index.html, not this file.
 *   - Mountain exaggeration .... RELIEF.
 *   - Colors ................... the SURFACE fragment shader.
 */

import {
  openGL,
  closeGL,
  pacer,
  program,
  mesh,
  lens,
  lookAt,
  multiply,
  norm,
  cross,
  dot,
} from './gl.js'

const RELIEF = 0.05 // how far a 6,000 m mountain rises, where the globe's radius is 1
const COAST = '.51'
const DATA = '/media/globe/'
const RAD = Math.PI / 180
const CLOSE_UPS = {
  // place number: [west, south, east, north]
  4: [140.5, -12, 156.5, -1],
  5: [160, 4, 173, 15],
  6: [176, -20.5, 182, -15.5],
  7: [185.5, -15.8, 191, -12],
  8: [199, 18.2, 205.8, 23],
  9: [271, 33, 290, 43],
}

const GEO = `
uniform sampler2D uAsia, uWorld, uAsiaId, uWorldId, uClose;
uniform float uRelief, uNear; uniform vec4 uBox; // the close-up: how far faded in, and its area
const vec4 A = vec4(92.,3.,128.,25.), P = vec4(0.,-85.,360.,85.); // west, south, east, north
vec2 spot(vec2 g, vec4 b){ vec2 t = (g-b.xy)/(b.zw-b.xy); return vec2(t.x,1.-t.y); }
float inAsia(vec2 g){ vec2 d = min(g-A.xy,A.zw-g); return smoothstep(.15,1.2,min(d.x,d.y)); }
float inClose(vec2 g){ vec2 d = min(g-uBox.xy,uBox.zw-g); return uNear*smoothstep(0.,.14*(uBox.w-uBox.y),min(d.x,d.y)); }
float closeUp(vec2 g, float lower){ vec2 t = clamp(spot(g,uBox),.002,.998); return texture(uClose,vec2(t.x,(t.y+lower)*.5)).r; }
float raw(vec2 g){
  float far = texture(uWorld,spot(g,P)).r, w = inAsia(g);
  float v = w>0. ? mix(far,texture(uAsia,spot(g,A)).r,w) : far, c = inClose(g);
  return c>0. ? mix(v,closeUp(g,0.),c) : v;
}
float rise(float v){ float h = clamp((v-.588)/.412,0.,1.); return h*h*uRelief; }
vec3 around(vec2 g){ g = radians(g); return vec3(cos(g.y)*sin(g.x),sin(g.y),cos(g.y)*cos(g.x)); }`

const SURFACE_VERTEX = `
in vec2 aGeo; uniform mat4 uView;
out vec2 vGeo; out vec3 vAt;
${GEO}
void main(){ vGeo = aGeo; vAt = around(aGeo)*(1.+rise(raw(aGeo))); gl_Position = uView*vec4(vAt,1); }`

const SURFACE_FRAGMENT = `
in vec2 vGeo; in vec3 vAt;
uniform vec3 uEye, uLight; uniform int uPick, uPart, uCloseIs; uniform float uGlow, uHigh;
out vec4 color;
${GEO}
const vec3 AMBER = vec3(.949,.698,.2);
float line(float v, float width){ float w = max(fwidth(v),1e-5), d = abs(fract(v-.5)-.5)/w; return (1.-smoothstep(width-.5,width+.5,d))*(1.-smoothstep(.25,.6,w)); }
int owner(vec2 g){
  if(inClose(g)>.5) return closeUp(g,1.)>.4 ? uCloseIs : uCloseIs==9 ? int(texture(uWorldId,spot(g,P)).r*10.2+.5) : 0;
  float a = inAsia(g)>.5 ? texture(uAsiaId,spot(g,A)).r : texture(uWorldId,spot(g,P)).r;
  return int(a*10.2+.5);
}
void main(){
  // the finer sheets of ground cover these areas, so the coarse one leaves them out
  if(uPart==0 && (inAsia(vGeo)>.99 || inClose(vGeo)>.99)) discard;
  vec3 up = normalize(vAt), east = normalize(cross(vec3(0,1,0),up)), north = cross(up,east), v = normalize(uEye-vAt);
  float h = raw(vGeo), detail = max(inAsia(vGeo),inClose(vGeo)), step1 = inClose(vGeo)>.5 ? .022 : inAsia(vGeo)>.5 ? .035 : .14;
  float land = smoothstep(-1.,1.,(h-${COAST})/max(fwidth(h),.004));
  // slope of the ground, from the elevation picture itself, so it stays sharp up close
  vec2 s = vec2(raw(vGeo+vec2(step1,0))-raw(vGeo-vec2(step1,0)),raw(vGeo+vec2(0,step1))-raw(vGeo-vec2(0,step1)));
  // the picture holds 256 heights, so flat plains come in tiny steps. Leave those out.
  s = sign(s)*max(abs(s)-1.6/255.,0.)/step1;
  s = clamp(s,-1.6,1.6);
  vec3 n = normalize(up-(east*s.x+north*s.y)*mix(1.1,1.5,land));
  float sun = max(dot(n,uLight),0.), day = .55+.45*max(dot(up,uLight),0.);
  float deep = clamp((.431-h)/.431,0.,1.), tall = clamp((h-.588)/.412,0.,1.);
  float rim = pow(1.-max(dot(up,v),0.),3.);

  vec3 sea = mix(vec3(.10,.175,.27),vec3(.034,.062,.108),smoothstep(0.,.8,deep))*(.6+.8*sun);
  sea += vec3(.10,.16,.25)*line(deep*9.,.6)*.22*max(detail,smoothstep(.5,1.4,uHigh));
  sea += vec3(.9,.8,.6)*pow(max(dot(reflect(-uLight,up),v),0.),26.)*.10;

  int who = owner(vGeo);
  float ours = who==10 ? .42 : who>0 ? 1. : 0., // the United States glows softly, as the home of the headquarters
     picked = who>0 && who==uPick ? uGlow : 0.;
  vec3 plain = mix(vec3(.185,.178,.150),vec3(.44,.415,.355),tall)*(.4+1.2*sun);
  vec3 gold = mix(vec3(.42,.275,.07),vec3(1.,.80,.42),smoothstep(.05,.85,tall))*(.28+1.05*sun*sun);
  gold *= mix(1.,1.45,picked);
  gold += AMBER*line(tall*14.,.55)*smoothstep(.24,.4,tall)*(.07+.20*picked);
  vec3 ground = mix(plain,gold,ours);
  float shore = 1.-smoothstep(0.,1.6,abs(h-${COAST})/max(fwidth(h),.002));
  vec3 c = mix(sea,ground,land);
  c += mix(vec3(.30,.27,.22)*.35,AMBER*(.45+.5*picked),ours)*shore*.8;
  // a fine grid, every 10 degrees
  c += vec3(.35,.42,.55)*max(line(vGeo.x/10.,.4),line(vGeo.y/10.,.4))*.10*(1.-land);
  c = c*day+vec3(.20,.30,.48)*rim*.55;
  color = vec4(c,1.);
}`

/* Lines on the globe: country borders hug the ground, arcs rise above it. */
const LINE_VERTEX = `
in vec3 aFrom, aTo; in vec3 aEnd; // aEnd: which end, which side, distance along the line
uniform mat4 uView; uniform vec2 uSize; uniform float uWide, uHug;
out float vAlong, vSide;
${GEO}
vec4 place(vec3 p){ return uView*vec4(uHug>.5 ? around(p.xy)*(1.0009+rise(raw(p.xy))) : p,1.); }
void main(){
  vec4 a = place(aFrom), b = place(aTo), p = aEnd.x<.5 ? a : b;
  vec2 d = normalize((b.xy/b.w-a.xy/a.w)*uSize+vec2(1e-5,0));
  p.xy += vec2(-d.y,d.x)*aEnd.y*uWide/uSize*p.w;
  vAlong = aEnd.z; vSide = aEnd.y;
  gl_Position = p;
}`
const LINE_FRAGMENT = `
in float vAlong, vSide; uniform vec4 uInk; uniform float uRun, uDraw;
out vec4 color;
void main(){
  float soft = 1.-smoothstep(.35,1.,abs(vSide)), a = uInk.a;
  if(uRun>=0.){
    float d = fract(vAlong-uRun);
    a *= .32+1.5*exp(-(1.-d)*13.);
    a *= smoothstep(0.,.05,vAlong)*step(vAlong,uDraw);
  }
  a = clamp(a*soft,0.,1.);
  color = vec4(uInk.rgb*a,a);
}`

const HALO_VERTEX = `in vec2 aAt; out vec2 vAt; void main(){ vAt = aAt; gl_Position = vec4(aAt,.9999,1); }`
const HALO_FRAGMENT = `
in vec2 vAt; uniform vec3 uEye, uX, uY, uZ; uniform vec3 uLens; uniform vec2 uShift;
out vec4 color;
void main(){
  vec3 d = normalize(uX*(vAt.x-uShift.x)*uLens.x+uY*(vAt.y-uShift.y)*uLens.y-uZ);
  float near = length(uEye-d*dot(uEye,d))-1.;
  float a = near<0. ? 0. : .55*exp(-near*13.)+.16*exp(-near*3.2);
  color = vec4(vec3(.36,.52,.86)*a,a*.6);
}`

/** A grid of longitude and latitude points covering a box. */
function grid(west, south, east, north, nx, ny) {
  const at = new Float32Array((nx + 1) * (ny + 1) * 2),
    index = []
  for (let j = 0, k = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      at[k++] = west + ((east - west) * i) / nx
      at[k++] = south + ((north - south) * j) / ny
      if (i < nx && j < ny) {
        const n = j * (nx + 1) + i
        index.push(n, n + 1, n + nx + 1, n + 1, n + nx + 2, n + nx + 1)
      }
    }
  return [at, index]
}

/** Turns lists of points into thin ribbons the LINE shader can widen on screen. */
function ribbons(lines) {
  const from = [],
    to = [],
    end = [],
    index = []
  for (const line of lines)
    for (let i = 0; i < line.length - 1; i++) {
      const n = from.length / 3
      for (const [e, s] of [
        [0, -1],
        [0, 1],
        [1, -1],
        [1, 1],
      ]) {
        from.push(...line[i])
        to.push(...line[i + 1])
        end.push(e, s, (i + e) / (line.length - 1))
      }
      index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
    }
  return [
    [
      ['aFrom', 3, new Float32Array(from)],
      ['aTo', 3, new Float32Array(to)],
      ['aEnd', 3, new Float32Array(end)],
    ],
    index,
  ]
}

const point = (lon, lat, r = 1) => [
  r * Math.cos(lat * RAD) * Math.sin(lon * RAD),
  r * Math.sin(lat * RAD),
  r * Math.cos(lat * RAD) * Math.cos(lon * RAD),
]

/** A great-circle arc between two places, rising higher the farther apart they are. */
function arc(a, b) {
  const p = point(...a),
    q = point(...b),
    angle = Math.acos(Math.max(-1, Math.min(1, dot(p, q))))
  return Array.from({ length: 65 }, (_, i) => {
    const t = i / 64,
      u = Math.sin((1 - t) * angle) / Math.sin(angle),
      v = Math.sin(t * angle) / Math.sin(angle)
    const r = 1.004 + Math.sin(t * Math.PI) * angle * 0.13
    return [0, 1, 2].map((k) => (p[k] * u + q[k] * v) * r)
  })
}

/** Loads an image from the map data folder. */
const picture = async (name) => {
  const img = new Image()
  img.src = DATA + name
  await img.decode()
  return img
}

/**
 * Starts the globe inside `stage`.
 *   places ... [{ number, view: [lon, lat, height], pins: [{ lon, lat, el }] }]
 *              first: true marks the place whose arc runs into the hub
 *   hub ...... [lon, lat] the other arcs start from
 *   still .... no motion: draw only when something changes, and jump, not fly
 *   onGiveUp . runs if 3D stops working, after everything is cleaned up
 * Resolves to null when 3D isn't available, or to { go(place) }.
 */
export async function mountGlobe(stage, { places, hub, still, onGiveUp }) {
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  const gl = openGL(canvas)
  if (!gl) return null
  const [borders, ...pictures] = await Promise.all([
    fetch(DATA + 'borders.json').then((r) => r.json()),
    picture('asia-height.webp'),
    picture('world-height.webp'),
    picture('asia-places.webp'),
    picture('world-places.webp'),
  ])

  const surface = program(gl, SURFACE_VERTEX, SURFACE_FRAGMENT),
    ink = program(gl, LINE_VERTEX, LINE_FRAGMENT),
    halo = program(gl, HALO_VERTEX, HALO_FRAGMENT)
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
  /** Hands an image to the graphics chip in the numbered slot. */
  const load = (img, slot, shrink, enlarge, sideways = gl.CLAMP_TO_EDGE) => {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + slot)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    if (shrink === gl.LINEAR_MIPMAP_LINEAR) gl.generateMipmap(gl.TEXTURE_2D)
    const set = (k, v) => gl.texParameteri(gl.TEXTURE_2D, k, v)
    set(gl.TEXTURE_MIN_FILTER, shrink)
    set(gl.TEXTURE_MAG_FILTER, enlarge)
    set(gl.TEXTURE_WRAP_S, sideways) // the world picture joins up around the back
    set(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return texture
  }
  pictures.forEach((img, i) =>
    i < 2
      ? load(img, i, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, i ? gl.REPEAT : gl.CLAMP_TO_EDGE)
      : load(img, i, gl.NEAREST, gl.NEAREST, i === 3 ? gl.REPEAT : gl.CLAMP_TO_EDGE),
  )
  const ground = ([at, index]) => mesh(gl, surface, [['aGeo', 2, at]], index)
  const drawAsia = ground(grid(92, 3, 128, 25, 300, 190)),
    drawWorld = ground(grid(0, -90, 360, 90, 400, 200))

  /* Close-ups of the islands and Virginia. One shows at a time. */
  const closeUps = {}
  let shown = null, // the close-up on screen, and how far it has faded in
    near = 0
  /** Fetches a place's close-up the first time it is needed. */
  async function fetchCloseUp(number) {
    const box = CLOSE_UPS[number]
    if (!box || closeUps[number]) return
    const mine = (closeUps[number] = { number, box, ready: false })
    try {
      const img = await picture(`place-${number}.webp`)
      if (over) return
      mine.texture = load(img, 4, gl.LINEAR, gl.LINEAR)
      mine.draw = ground(grid(...box, 200, 160))
      mine.ready = true
      if (still) draw()
    } catch {
      delete closeUps[number] // the coarser map stays. Choosing the place again retries.
    }
  }
  const drawBorders = mesh(
    gl,
    ink,
    ...ribbons(
      borders.map((b) =>
        Array.from({ length: b.length / 2 }, (_, i) => [b[i * 2], b[i * 2 + 1], 0]),
      ),
    ),
  )
  const spotOf = (p) => [p.pins[0].lon, p.pins[0].lat]
  const arcs = places
    .filter((p) => p.pins.length && p.pins[0].lon !== hub[0])
    .map((p) => ({
      place: p,
      draw: mesh(gl, ink, ...ribbons([p.first ? arc(spotOf(p), hub) : arc(hub, spotOf(p))])),
    }))
    // the link into the hub comes first, then the links out of it
    .sort((a, b) => (b.place.first ? 1 : 0) - (a.place.first ? 1 : 0))
  const drawHalo = mesh(
    gl,
    halo,
    [['aAt', 2, new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1])]],
    [0, 1, 2, 0, 2, 3],
  )
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  let W = 1,
    H = 1,
    sharp = Math.min(devicePixelRatio || 1, 2),
    seen = false,
    over = false,
    raf = 0,
    last = 0,
    clock = 0,
    glow = 1,
    place = places[0],
    trip = null
  const cam = { lon: 278, lat: 26, high: 3.1 } // opens over Virginia, then turns west
  let turning = !still // the overview turns by itself until someone drags it
  const nudge = { lon: 0, lat: 0, vLon: 0, vLat: 0, held: false } // from dragging
  const lean = { x: 0, y: 0, tx: 0, ty: 0 }

  /** On phones the map is narrower, so the camera stands farther back. */
  const height = (p) =>
    Math.max(p.view[2], Math.min(3.3, p.view[2] * Math.max(1, Math.min(1.75, 1.55 / (W / H)))))

  function go(next) {
    place = next
    fetchCloseUp(next.number)
    turning = !still && !next.number
    const from = { ...cam, lon: cam.lon + nudge.lon, lat: cam.lat + nudge.lat }
    // the overview picks up from wherever the globe is. A place is reached the short way round.
    const lon = turning ? from.lon : next.view[0]
    const to = {
      lon: lon - Math.round((lon - from.lon) / 360) * 360,
      lat: next.view[1],
      high: height(next),
    }
    nudge.lon = nudge.lat = nudge.vLon = nudge.vLat = 0
    if (still) {
      Object.assign(cam, to)
      draw()
      return
    }
    const far = Math.hypot(to.lon - from.lon, to.lat - from.lat)
    trip = { from, to, t: 0, takes: 1.3 + Math.min(1.7, far / 45), hop: Math.min(0.9, far / 70) }
    glow = 0
    wake()
  }

  function draw() {
    const wide = W > 900 // the words sit over the left of the map
    const lon = cam.lon + nudge.lon + lean.x * 3 * cam.high,
      lat = Math.max(-50, Math.min(62, cam.lat + nudge.lat + lean.y * 2 * cam.high))
    const up = point(lon, lat),
      north = norm(cross(up, cross([0, 1, 0], up)))
    // closer in, look toward the horizon. Farther out, look straight down.
    const tilt = Math.max(0.12, 0.62 - cam.high * 0.24)
    const eye = up.map(
      (u, k) => u * (1 + cam.high * Math.cos(tilt)) - north[k] * cam.high * Math.sin(tilt),
    )
    const look = lookAt(eye, up, north)
    const fov = 34,
      far = Math.max(0, Math.min(1, (cam.high - 0.9) / 1.6)),
      shift = wide ? [0.3 + 0.12 * far, 0.1 + 0.07 * far] : [0, 0]
    const front = Math.max(0.02, cam.high * 0.2)
    const view = multiply(lens(fov, W / H, front, cam.high + 2.5, shift), look.view)
    const light = norm([0, 1, 2].map((k) => look.x[k] * -0.62 + look.y[k] * 0.52 + up[k] * 0.62))

    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

    gl.disable(gl.DEPTH_TEST)
    gl.useProgram(halo.p)
    const tan = Math.tan((fov * RAD) / 2)
    gl.uniform3fv(halo.u.uEye, eye)
    gl.uniform3fv(halo.u.uX, look.x)
    gl.uniform3fv(halo.u.uY, look.y)
    gl.uniform3fv(halo.u.uZ, look.z)
    gl.uniform3f(halo.u.uLens, (tan * W) / H, tan, 0)
    gl.uniform2fv(halo.u.uShift, shift)
    drawHalo()

    gl.enable(gl.DEPTH_TEST)
    const relief = RELIEF * Math.min(1, 0.35 + cam.high * 0.5)
    const chosen = closeUps[place.number]
    if (still || !near) {
      shown = chosen?.ready ? chosen : null
      if (still) near = shown ? 1 : 0
    }
    if (shown) {
      gl.activeTexture(gl.TEXTURE4)
      gl.bindTexture(gl.TEXTURE_2D, shown.texture)
    }
    const common = ({ u }) => {
      gl.uniform1i(u.uClose, 4)
      gl.uniform1f(u.uNear, shown ? near : 0)
      gl.uniform4fv(u.uBox, shown ? shown.box : [0, 0, 1, 1])
      gl.uniformMatrix4fv(u.uView, false, view)
      gl.uniform1i(u.uAsia, 0)
      gl.uniform1i(u.uWorld, 1)
      gl.uniform1i(u.uAsiaId, 2)
      gl.uniform1i(u.uWorldId, 3)
      gl.uniform1f(u.uRelief, relief)
    }
    gl.useProgram(surface.p)
    common(surface)
    gl.uniform3fv(surface.u.uEye, eye)
    gl.uniform3fv(surface.u.uLight, light)
    gl.uniform1i(surface.u.uPick, place.number)
    gl.uniform1f(surface.u.uGlow, glow)
    gl.uniform1f(surface.u.uHigh, cam.high)
    gl.uniform1i(surface.u.uCloseIs, shown ? shown.number : 0)
    gl.uniform1i(surface.u.uPart, 1)
    drawAsia()
    if (shown && near) shown.draw()
    gl.uniform1i(surface.u.uPart, 0)
    drawWorld()

    gl.useProgram(ink.p)
    common(ink)
    gl.enable(gl.BLEND)
    gl.depthMask(false)
    gl.uniform2f(ink.u.uSize, canvas.width, canvas.height)
    gl.uniform1f(ink.u.uHug, 1)
    gl.uniform1f(ink.u.uRun, -1)
    gl.uniform1f(ink.u.uWide, 1.7 * sharp)
    gl.uniform4f(ink.u.uInk, 0.05, 0.035, 0.015, Math.max(0, 0.95 - cam.high * 0.3))
    drawBorders()
    gl.uniform1f(ink.u.uHug, 0)
    arcs.forEach(({ place: p, draw: drawArc }, i) => {
      const on = p === place,
        quiet = place.number && !on && !place.hub
      gl.uniform1f(ink.u.uWide, (on ? 3.4 : 2.4) * sharp)
      gl.uniform1f(ink.u.uRun, still ? 0.5 : (clock * 0.16 + i * 0.137) % 1)
      gl.uniform1f(
        ink.u.uDraw,
        still ? 1 : Math.min(1, Math.max(0, clock * 0.5 - (p.first ? 0.3 : 1.2 + i * 0.12))),
      )
      gl.uniform4f(ink.u.uInk, 0.98, 0.76, 0.34, quiet ? 0.22 : on ? 0.95 : 0.7)
      drawArc()
    })
    gl.depthMask(true)
    gl.disable(gl.BLEND)

    // the name tags in the page ride along with their spots on the globe
    for (const p of places)
      for (const pin of p.pins) {
        const at = point(pin.lon, pin.lat, 1.004),
          w = view[3] * at[0] + view[7] * at[1] + view[11] * at[2] + view[15]
        const x =
            ((view[0] * at[0] + view[4] * at[1] + view[8] * at[2] + view[12]) / w) * 0.5 + 0.5,
          y = 0.5 - ((view[1] * at[0] + view[5] * at[1] + view[9] * at[2] + view[13]) / w) * 0.5
        const facing = dot(norm([0, 1, 2].map((k) => eye[k] - at[k])), at) > 0.12
        const inside = x > 0.01 && x < 0.97 && y > 0.08 && y < 0.98
        pin.el.classList.toggle('off', !facing || !inside)
        pin.el.style.transform = `translate(${(x * W).toFixed(1)}px, ${(y * H).toFixed(1)}px)`
      }
  }

  const pace = pacer(() => {
    if (sharp > 1) {
      sharp = 1
      size()
    } else giveUp()
  })
  let pace360 = 0 // how fast the overview turns, in degrees a second
  function tick(now) {
    raf = requestAnimationFrame(tick)
    if (last && now - last < 14) return
    if (last) pace(now - last)
    if (over) return
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016
    last = now
    clock += dt
    glow = Math.min(1, glow + dt * 0.8)
    // the last close-up fades out before the next one fades in
    near = Math.max(0, Math.min(1, near + dt * (shown?.number === place.number ? 1.6 : -2.5)))
    if (trip) {
      trip.t = Math.min(1, trip.t + dt / trip.takes)
      const e = trip.t * trip.t * trip.t * (trip.t * (trip.t * 6 - 15) + 10),
        { from, to } = trip
      cam.lon = from.lon + (to.lon - from.lon) * e
      cam.lat = from.lat + (to.lat - from.lat) * e
      // zooming feels even when the height changes by ratio. Long trips climb on the way.
      cam.high = from.high * Math.pow(to.high / from.high, e) + Math.sin(e * Math.PI) * trip.hop
      if (trip.t === 1) trip = null
    }
    if (turning && !trip) {
      // the far side of the world, with nothing marked on it, passes faster
      const at = ((cam.lon % 360) + 360) % 360,
        busy = at > 105 && at < 290
      pace360 += ((busy ? 5 : 16) - pace360) * (1 - Math.exp(-1.2 * dt))
      cam.lon -= pace360 * dt
    }
    if (!nudge.held) {
      nudge.lon += nudge.vLon * dt
      nudge.lat += nudge.vLat * dt
      nudge.vLon *= Math.exp(-3 * dt)
      nudge.vLat *= Math.exp(-3 * dt)
    }
    keepNear()
    lean.x += (lean.tx - lean.x) * (1 - Math.exp(-3 * dt))
    lean.y += (lean.ty - lean.y) * (1 - Math.exp(-3 * dt))
    draw()
  }
  /** Dragging stops short of the poles. */
  function keepNear() {
    nudge.lat = Math.max(-45 - cam.lat, Math.min(60 - cam.lat, nudge.lat))
  }
  const sleep = () => {
    cancelAnimationFrame(raf)
    raf = last = 0
  }
  function wake() {
    if (still) return
    if (!raf && seen && !document.hidden && !over) raf = requestAnimationFrame(tick)
  }

  function size() {
    const r = stage.getBoundingClientRect()
    W = r.width
    H = r.height
    canvas.width = Math.round(W * sharp)
    canvas.height = Math.round(H * sharp)
    if (!trip && !raf) cam.high = still ? height(place) : cam.high
    draw()
  }

  /* ---------- drag and pointer ---------- */
  const off = new AbortController(),
    on = (el, type, fn) => el.addEventListener(type, fn, { signal: off.signal })
  let px = 0,
    py = 0,
    pt = 0
  on(canvas, 'pointerdown', (e) => {
    if (e.button) return
    canvas.setPointerCapture(e.pointerId)
    nudge.held = true
    turning = false
    pace360 = 0
    nudge.vLon = nudge.vLat = 0
    px = e.clientX
    py = e.clientY
    pt = e.timeStamp
  })
  on(canvas, 'pointermove', (e) => {
    if (!nudge.held) {
      if (e.pointerType !== 'mouse') return
      const r = stage.getBoundingClientRect()
      lean.tx = ((e.clientX - r.left) / W) * 2 - 1
      lean.ty = 1 - ((e.clientY - r.top) / H) * 2
      return
    }
    const k = (cam.high * 36) / H, // degrees of globe per pixel, so the ground follows the hand
      dt = Math.max(8, e.timeStamp - pt) / 1000
    const dLon = -(e.clientX - px) * k,
      dLat = e.pointerType === 'mouse' ? (e.clientY - py) * k : 0
    nudge.lon += dLon
    nudge.lat += dLat
    nudge.vLon = nudge.vLon * 0.6 + (dLon / dt) * 0.4
    nudge.vLat = nudge.vLat * 0.6 + (dLat / dt) * 0.4
    px = e.clientX
    py = e.clientY
    pt = e.timeStamp
    keepNear()
    if (still) {
      nudge.vLon = nudge.vLat = 0
      draw()
    }
  })
  const release = () => (nudge.held = false)
  on(canvas, 'pointerup', release)
  on(canvas, 'pointercancel', release)
  on(canvas, 'pointerleave', () => (lean.tx = lean.ty = 0))
  on(document, 'visibilitychange', () => (document.hidden ? sleep() : wake()))

  const watch = new IntersectionObserver(
    ([e]) => {
      seen = e.isIntersecting
      if (seen) wake()
      else sleep()
    },
    { threshold: 0.15 },
  )
  const fit = new ResizeObserver(size)
  canvas.addEventListener('webglcontextlost', giveUp)
  function giveUp() {
    if (over) return
    over = true
    sleep()
    off.abort()
    watch.disconnect()
    fit.disconnect()
    canvas.remove()
    closeGL(gl)
    onGiveUp()
  }

  stage.append(canvas)
  size()
  go(place)
  fit.observe(stage)
  watch.observe(stage)
  return { go: (next) => !over && go(next) }
}
