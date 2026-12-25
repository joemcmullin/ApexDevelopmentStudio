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
 * gl.js: the small 3D toolbox shared by terrain.js and phone.js.
 * ============================================================================
 *
 * WHAT THIS FILE IS
 *   The few helpers both 3D scenes need: opening WebGL 2 (the browser's
 *   built-in 3D drawing), compiling shaders (the small programs that run on
 *   the graphics chip), uploading shapes, and a little matrix math. Written by
 *   hand so the site needs no 3D library.
 *
 * WHERE IT APPEARS
 *   Nowhere by itself. See terrain.js (home hero) and phone.js (3D phones).
 *
 * HOW TO EDIT
 *   Most people never need to touch this file.
 */

/**
 * Opens WebGL 2 on a canvas, or returns null when 3D is missing or would run
 * on the processor instead of a graphics chip. Callers then keep the flat version.
 */
export function openGL(canvas) {
  return canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    failIfMajorPerformanceCaveat: true,
  })
}

/** Builds a shader program and looks up its uniforms (the values set from JavaScript). */
export function program(gl, vertex, fragment) {
  const p = gl.createProgram()
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const s = gl.createShader(type)
    gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost())
      throw new Error('Shader: ' + gl.getShaderInfoLog(s))
    gl.attachShader(p, s)
  }
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
    throw new Error('Program: ' + gl.getProgramInfoLog(p))
  const u = {}
  const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0
  for (let i = 0; i < count; i++) {
    const name = gl.getActiveUniform(p, i).name.replace('[0]', '')
    u[name] = gl.getUniformLocation(p, name)
  }
  return { p, u }
}

/**
 * Uploads a shape. `attributes` lists [name, numbers per point, Float32Array];
 * `index` lists which points make each triangle. Returns a function that draws it.
 */
export function mesh(gl, prog, attributes, index) {
  const vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  for (const [name, size, data] of attributes) {
    const at = gl.getAttribLocation(prog.p, name)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    if (at < 0) continue
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0)
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(index), gl.STATIC_DRAW)
  gl.bindVertexArray(null)
  return () => {
    gl.bindVertexArray(vao)
    gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_INT, 0)
  }
}

/** Frees the graphics memory and the context itself. */
export const closeGL = (gl) => gl.getExtension('WEBGL_lose_context')?.loseContext()

/**
 * Watches whether a scene keeps up. Call the returned function with the milliseconds since the
 * last frame; `onSlow` runs when most recent frames were late, sooner when they were very late.
 */
export function pacer(onSlow) {
  let slow = 0,
    counted = 0
  return (ms) => {
    if (ms > 400) return // the tab was away
    counted++
    if (ms > 42) slow += ms > 90 ? 3 : 1
    const struggling = slow > 24
    if (!struggling && counted < 45) return
    slow = counted = 0
    if (struggling) onSlow()
  }
}

/* ---------- vectors and matrices (column-major, the order WebGL expects) ---------- */
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const norm = (a) => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
export function multiply(a, b) {
  const o = new Float32Array(16)
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]
  return o
}

/** A perspective lens. `shift` slides the picture sideways or up without turning the camera. */
export function lens(fovDegrees, aspect, near, far, shift = [0, 0]) {
  const f = 1 / Math.tan((fovDegrees * Math.PI) / 360)
  const d = 1 / (near - far)
  // prettier-ignore
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    -shift[0], -shift[1], (far + near) * d, -1,
    0, 0, 2 * far * near * d, 0,
  ])
}

/** A camera at `eye` facing `target`. Also returns its axes, for turning a click into a ray. */
export function lookAt(eye, target, up) {
  const z = norm(sub(eye, target)),
    x = norm(cross(up, z)),
    y = cross(z, x)
  // prettier-ignore
  const view = new Float32Array([
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -dot(x, eye), -dot(y, eye), -dot(z, eye), 1,
  ])
  return { view, x, y, z }
}

/** Turns a shape: pitch (nod) after yaw (turn), then roll (lean). */
export function rotation(yaw, pitch, roll = 0) {
  const [cy, sy, cx, sx, cz, sz] = [
    Math.cos(yaw),
    Math.sin(yaw),
    Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(roll),
    Math.sin(roll),
  ]
  // prettier-ignore
  const Y = [cy, 0, -sy, 0, 0, 1, 0, 0, sy, 0, cy, 0, 0, 0, 0, 1]
  // prettier-ignore
  const X = [1, 0, 0, 0, 0, cx, sx, 0, 0, -sx, cx, 0, 0, 0, 0, 1]
  // prettier-ignore
  const Z = [cz, sz, 0, 0, -sz, cz, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
  return multiply(Z, multiply(X, Y))
}
