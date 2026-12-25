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
 * flat-map.js: the flat amber contour map behind the home page headline.
 * ============================================================================
 *
 * WHAT THIS FILE IS
 *   The still-and-simple version of the home hero. The 3D mountain
 *   (3d/terrain.js) is the main one. This map takes over when a visitor asks
 *   for reduced motion (it is then drawn once and stays still), when the
 *   browser has no 3D graphics, or when 3D runs too slowly.
 *   Its summit follows the pointer, and a click or tap plants up to 5 peaks.
 *
 * WHERE IT APPEARS
 *   The home page only. home.js decides which version to start.
 *
 * DEPENDS ON
 *   #hero and #topo in index.html.
 *
 * HOW TO EDIT
 *   - Where the summit rests . HOME below (0 to 1, across and down the hero).
 *   - Map detail ............. CELL below. Bigger cells are coarser and
 *                              lighter on the processor.
 *   - Space between lines .... STEP below.
 */

/** Draws the map in `hero`. `still` draws it without motion. `onPlant(count)` runs per planted peak. */
export function startFlatMap(hero, { still, onPlant }) {
  const cv = document.getElementById('topo'),
    ctx = cv.getContext('2d')
  // Coarser grid on phones: the field is recomputed every frame, so cell count is the CPU cost.
  const PHONE = matchMedia('(max-width: 700px)').matches
  const CELL = PHONE ? 14 : 9
  let W = 0,
    H = 0,
    cols,
    rows,
    F,
    noise
  // The fixed hills that shape the map: [across, down, spread, height], with
  // across and down from 0 to 1 over the hero.
  const hills = [
    [0.08, 0.85, 0.22, 0.38],
    [0.3, 0.12, 0.18, 0.24],
    [0.9, 0.8, 0.25, 0.4],
    [0.58, 0.98, 0.2, 0.28],
    [0.98, 0.12, 0.16, 0.24],
  ]
  const peaks = [] // peaks planted by clicks or taps, at most 5 (oldest goes first)
  // Where the summit rests when the pointer is away: 78% across, halfway down. On small screens it sits
  // in the open space under the text.
  const HOME = matchMedia('(max-width: 899px)').matches ? { x: 0.56, y: 0.84 } : { x: 0.78, y: 0.5 }
  // The summit eases toward its target (tx, ty, th) every frame. h is its height.
  const summit = { x: HOME.x, y: HOME.y, tx: HOME.x, ty: HOME.y, h: 1.3, th: 1.3 }
  let heroVisible = true

  function resize() {
    const r = hero.getBoundingClientRect()
    const dpr = Math.min(devicePixelRatio || 1, 2)
    W = r.width
    H = r.height
    cv.width = W * dpr
    cv.height = H * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    cols = Math.ceil(W / CELL) + 1
    rows = Math.ceil(H / CELL) + 1
    F = new Float32Array(cols * rows)
    noise = new Float32Array(cols * rows)
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const x = (i * CELL) / W,
          y = (j * CELL) / H
        noise[j * cols + i] =
          0.05 * Math.sin(x * 11 + y * 3) +
          0.04 * Math.sin(y * 13 - x * 5 + 1.3) +
          0.03 * Math.sin((x + y) * 21)
      }
    drawTopo(performance.now())
  }
  new IntersectionObserver((e) => {
    heroVisible = e[0].isIntersecting
  }).observe(hero)

  hero.addEventListener('pointermove', (e) => {
    const r = hero.getBoundingClientRect()
    summit.tx = (e.clientX - r.left) / W
    summit.ty = (e.clientY - r.top) / H
    summit.th = 1.45
  })
  hero.addEventListener('pointerleave', () => {
    summit.th = 1.3
    summit.tx = HOME.x
    summit.ty = HOME.y
  })
  hero.addEventListener('click', (e) => {
    if (e.target.closest('a,button')) return
    const r = hero.getBoundingClientRect()
    peaks.push([(e.clientX - r.left) / W, (e.clientY - r.top) / H, 0, 0.8])
    if (peaks.length > 5) peaks.shift()
    onPlant(peaks.length)
    if (still) {
      peaks[peaks.length - 1][2] = 0.8
      drawTopo(0)
    }
  })

  function field(t) {
    const asp = W / H
    for (let j = 0; j < rows; j++) {
      const y = (j * CELL) / H
      for (let i = 0; i < cols; i++) {
        const x = (i * CELL) / W
        let v = noise[j * cols + i]
        for (const h of hills) {
          const dx = (x - h[0]) * asp,
            dy = y - h[1]
          v += h[3] * Math.exp(-(dx * dx + dy * dy) / (2 * h[2] * h[2]))
        }
        {
          const dx = (x - summit.x) * asp,
            dy = y - summit.y
          v += summit.h * Math.exp(-(dx * dx + dy * dy) / (2 * 0.18 * 0.18))
        }
        for (const p of peaks) {
          const dx = (x - p[0]) * asp,
            dy = y - p[1]
          v += p[2] * Math.exp(-(dx * dx + dy * dy) / (2 * 0.09 * 0.09))
        }
        v += 0.025 * Math.sin(t * 0.0006 + x * 6 + y * 4)
        F[j * cols + i] = v
      }
    }
  }
  function contour(level) {
    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < cols - 1; i++) {
        const a = F[j * cols + i],
          b = F[j * cols + i + 1],
          c = F[(j + 1) * cols + i + 1],
          d = F[(j + 1) * cols + i]
        const idx =
          (a > level ? 8 : 0) | (b > level ? 4 : 0) | (c > level ? 2 : 0) | (d > level ? 1 : 0)
        if (idx === 0 || idx === 15) continue
        const x = i * CELL,
          y = j * CELL
        const top = [x + (CELL * (level - a)) / (b - a), y],
          right = [x + CELL, y + (CELL * (level - b)) / (c - b)],
          bot = [x + (CELL * (level - d)) / (c - d), y + CELL],
          left = [x, y + (CELL * (level - a)) / (d - a)]
        const seg = (p, q) => {
          ctx.moveTo(p[0], p[1])
          ctx.lineTo(q[0], q[1])
        }
        switch (idx) {
          case 1:
          case 14:
            seg(left, bot)
            break
          case 2:
          case 13:
            seg(bot, right)
            break
          case 3:
          case 12:
            seg(left, right)
            break
          case 4:
          case 11:
            seg(top, right)
            break
          case 5:
            seg(left, top)
            seg(bot, right)
            break
          case 6:
          case 9:
            seg(top, bot)
            break
          case 7:
          case 8:
            seg(left, top)
            break
          case 10:
            seg(left, bot)
            seg(top, right)
            break
        }
      }
    }
  }
  const STEP = 0.075 // height between contour lines. Smaller draws more lines.
  function drawTopo(t) {
    if (!W) return
    field(t)
    ctx.clearRect(0, 0, W, H)
    const sx = summit.x * W,
      sy = summit.y * H
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.max(W, H) * 0.35)
    glow.addColorStop(0, 'rgba(242,178,51,.12)')
    glow.addColorStop(1, 'rgba(242,178,51,0)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, W, H)
    let max = -1,
      at = 0
    for (let k = 0; k < F.length; k++)
      if (F[k] > max) {
        max = F[k]
        at = k
      }
    // the label rides the real high point of the terrain, so it never parts from the peak
    const ax = (at % cols) * CELL,
      ay = Math.floor(at / cols) * CELL
    for (let n = 1; n * STEP < max; n++) {
      const lv = n * STEP,
        index = n % 5 === 0,
        top = lv > max - STEP * 1.6
      ctx.beginPath()
      contour(lv)
      ctx.strokeStyle = top ? '#F2B233' : index ? 'rgba(242,178,51,.42)' : 'rgba(242,178,51,.17)'
      ctx.lineWidth = top ? 1.6 : index ? 1.2 : 0.8
      ctx.stroke()
    }
    // Apex mark (arrowhead) on the summit, with its label
    ctx.fillStyle = '#F2B233'
    ctx.beginPath()
    ctx.moveTo(ax, ay - 10)
    ctx.lineTo(ax + 7, ay + 8)
    ctx.lineTo(ax, ay + 4)
    ctx.lineTo(ax - 7, ay + 8)
    ctx.closePath()
    ctx.fill()
    ctx.font = '500 11px "JetBrains Mono", ui-monospace, monospace'
    ctx.fillStyle = '#F3EEE4'
    ctx.fillText('APEX', ax + 13, ay + 4)
  }
  let lastTopo = 0
  function topoLoop(t) {
    summit.x += (summit.tx - summit.x) * 0.16
    summit.y += (summit.ty - summit.y) * 0.16
    summit.h += (summit.th - summit.h) * 0.06
    for (const p of peaks) p[2] += (p[3] - p[2]) * 0.04
    // redraw at most every 24ms, and only while the hero is on screen and the tab is visible
    if (heroVisible && !document.hidden && t - lastTopo > 24) {
      drawTopo(t)
      lastTopo = t
    }
    requestAnimationFrame(topoLoop)
  }
  new ResizeObserver(resize).observe(hero)
  if (!still) requestAnimationFrame(topoLoop)
}
