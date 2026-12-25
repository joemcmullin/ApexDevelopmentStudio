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
 * home.js: everything that moves on the home page.
 * ============================================================================
 *
 * WHAT THIS FILE IS
 *   The home page's animations and interactions, in the order they appear in
 *   this file:
 *     1. Hero mountain ...... the contour map behind the headline, in 3D
 *                             (3d/terrain.js) with a flat stand-in
 *                             (flat-map.js). Its summit follows the pointer,
 *                             and a click or tap plants up to 5 extra peaks.
 *        App cards .......... the phones in the Apex products cards turn in
 *                             3D as the page scrolls (phones.js).
 *     2. HINA tile .......... plays the recording of hinapacific.org while the
 *                             tile is on screen. Hovering, or pressing and
 *                             holding on a phone, pauses it for reading.
 *     3. Biography .......... the "Read more" panel closes itself once the
 *                             reader scrolls past it.
 *     4. Photography tile ... sizes the Milky Way panorama's drift and draws
 *                             the twinkling stars over it.
 *     5. Numbers band ....... the 22 / 18 / 3 / 6 figures spin in like slot
 *                             reels and land on the real numbers.
 *   It also starts the contact form (forms.js) and the phone menu (nav.js).
 *
 * WHERE IT APPEARS
 *   The home page only. index.html loads it at the bottom. Inner pages load
 *   page.js instead.
 *
 * DEPENDS ON
 *   home.css (loaded from here), flat-map.js, 3d/terrain.js, phones.js,
 *   forms.js, nav.js, analytics.js, and these elements in index.html: #hero,
 *   #topo, #legend, .prod .phone, #hinaVideo, #hinaVisual, #founder, #brief,
 *   .pano, #twinkle and .nums.
 *
 * HOW TO EDIT
 *   - The numbers ............ type them in the .nums band in index.html. The
 *                              reels read them from the page.
 *   - Hero hint text ......... #legend in index.html. The "Peak planted" text
 *                              is in the hero section below.
 *   - The mountain ........... 3d/terrain.js. The flat stand-in is flat-map.js.
 *   - Reel speed ............. SPEED and LOOPS in the numbers section.
 *   - HINA video ............. public/media/hina-scroll.mp4 and
 *                              hina-poster.webp, named in index.html.
 *
 * ACCESSIBILITY
 *   Visitors who ask their device for reduced motion get still versions: a
 *   static contour map, flat phone pictures, the HINA poster image in place of
 *   the video, a still panorama with no stars, and the numbers shown plainly. Screen readers
 *   hear each number once, from a hidden copy, not the spinning digits.
 */

import './home.css'
import { startFlatMap } from './flat-map.js'
import { startPhones } from './phones.js'
import { initForms } from './forms.js'
import { initNav } from './nav.js'
import { startAnalytics } from './analytics.js'
;(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches

  /* ================= hero: the 3D mountain, or the flat contour map ================= */
  const hero = document.getElementById('hero')
  const onPlant = (count) => {
    document.getElementById('legend').textContent = 'Peak planted · ' + count + ' of 5'
  }
  // Let the headline paint first (it is the page's largest element). The map starts once the
  // browser is idle.
  const startHero = async () => {
    const flat = () => startFlatMap(hero, { still: reduce, onPlant })
    if (reduce || !window.WebGL2RenderingContext) return flat()
    try {
      const { startTerrain } = await import('./3d/terrain.js')
      if (!startTerrain(hero, { onPlant, onGiveUp: flat })) flat()
    } catch (err) {
      console.warn('3D hero unavailable, showing the flat map', err)
      flat()
    }
  }
  if (document.readyState === 'complete')
    (window.requestIdleCallback || setTimeout)(startHero, { timeout: 1200 })
  else
    addEventListener(
      'load',
      () => (window.requestIdleCallback || setTimeout)(startHero, { timeout: 1200 }),
      { once: true },
    )

  /* ================= app cards: the phones turn in 3D ================= */
  startPhones(document.querySelectorAll('.prod .phone'))

  /* ================= HINA: a recording of the real site scrolling itself ================= */
  ;(function hina() {
    const v = document.getElementById('hinaVideo')
    if (reduce) return // reduced motion keeps the still poster
    // Plays while on screen. Hovering (or pressing and holding on a phone) holds the page still
    // for reading.
    let inView = false,
      holding = false
    const sync = () => {
      if (inView && !holding) v.play().catch(() => {})
      else v.pause()
    }
    new IntersectionObserver(
      (e) => {
        inView = e[0].isIntersecting
        if (inView && v.preload === 'none') {
          v.preload = 'auto'
          v.load()
        }
        sync()
      },
      { threshold: 0.2 },
    ).observe(v)
    const box = document.getElementById('hinaVisual')
    // always show the page's full width: fill the tile when it is wider than the video,
    // otherwise fit the whole video (the strips above and below match the page's white)
    const VA = 800 / 840
    const fit = () => {
      const r = box.getBoundingClientRect()
      v.style.objectFit = r.width / r.height >= VA ? 'cover' : 'contain'
    }
    new ResizeObserver(fit).observe(box)
    fit()
    box.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') {
        holding = true
        sync()
      }
    })
    box.addEventListener('pointerleave', () => {
      holding = false
      sync()
    })
    box.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') {
        holding = true
        sync()
      }
    })
    box.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'mouse') {
        holding = false
        sync()
      }
    })
    box.addEventListener('pointercancel', () => {
      holding = false
      sync()
    })
  })()

  /* ================= biography: closes itself once the reader scrolls away ================= */
  ;(function bio() {
    const brief = document.getElementById('brief')
    new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting || !brief.open) return
        const above = brief.getBoundingClientRect().bottom <= 0 // the reader scrolled on past it, down the page
        const after = document.getElementById('founder').nextElementSibling
        const before = after.getBoundingClientRect().top
        brief.open = false
        // keep what the reader is looking at still: undo any shift (browsers that anchor scrolling shift less, or none)
        if (above) {
          const moved = after.getBoundingClientRect().top - before
          if (moved) window.scrollBy({ top: moved, behavior: 'instant' })
        }
      },
      { threshold: 0 },
    ).observe(brief)
  })()

  /* ================= personal project: panorama drift + twinkle ================= */
  ;(function pano() {
    // the biography's drifting panorama pans across its own frame width
    document.querySelectorAll('.pano').forEach((el) => {
      const setW = () => el.style.setProperty('--pano-w', el.clientWidth + 'px')
      new ResizeObserver(setW).observe(el)
      setW()
    })
    const box = document.querySelector('.pano')
    if (reduce) return
    const cv = document.getElementById('twinkle'),
      c = cv.getContext('2d')
    let w = 0,
      h = 0,
      stars = [],
      on = false
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 2)
      w = box.clientWidth
      h = box.clientHeight
      cv.width = w * d
      cv.height = h * d
      c.setTransform(d, 0, 0, d, 0, 0)
      stars = Array.from({ length: Math.round((w * h) / 2600) }, () => ({
        x: Math.random() * w,
        y: Math.random() * h * 0.7,
        r: Math.random() * 1.1 + 0.3,
        s: Math.random() * 2 + 0.6,
        p: Math.random() * 6.3,
      }))
    }
    new ResizeObserver(size).observe(box)
    new IntersectionObserver((e) => {
      on = e[0].isIntersecting
    }).observe(box)
    ;(function tick(t) {
      if (on && !document.hidden) {
        c.clearRect(0, 0, w, h)
        for (const st of stars) {
          const a = Math.max(0, Math.sin(t * 0.001 * st.s + st.p))
          if (a < 0.55) continue
          c.globalAlpha = (a - 0.55) * 1.6
          c.fillStyle = '#FFF4D6'
          c.beginPath()
          c.arc(st.x, st.y, st.r, 0, 6.283)
          c.fill()
        }
        c.globalAlpha = 1
      }
      requestAnimationFrame(tick)
    })(0)
  })()

  /* ================= numbers: slot-reel digits =================
     Each digit becomes a reel. Reels spin while the band scrolls into view,
     then slow down and snap onto the real number once the middle of the band
     rises to 58% of the way down the screen (and has spun for at least 0.6 s).
     The final number is never shown before the spin. */
  ;(() => {
    const band = document.querySelector('.nums')
    if (!band || reduce) return
    const SPEED = 26 // cells per second while spinning
    const LOOPS = 7 // strip length in 0-9 loops
    const reels = []
    band.querySelectorAll('.num b').forEach((b, n) => {
      const target = b.textContent.trim()
      b.textContent = ''
      const sr = document.createElement('span')
      sr.className = 'sr-only'
      sr.textContent = target
      b.append(sr)
      ;[...target].forEach((ch, i) => {
        if (!/\d/.test(ch)) {
          const s = document.createElement('span')
          s.textContent = ch
          s.setAttribute('aria-hidden', 'true')
          b.append(s)
          return
        }
        const win = document.createElement('span')
        win.className = 'reel'
        win.setAttribute('aria-hidden', 'true')
        const strip = document.createElement('span')
        strip.className = 'reel-strip'
        strip.innerHTML = Array.from(
          { length: LOOPS * 10 },
          (_, k) => `<span>${k % 10}</span>`,
        ).join('')
        win.append(strip)
        b.append(win)
        reels.push({ strip, d: +ch, delay: n * 0.18 + i * 0.22, off: Math.random() * 10 })
      })
    })

    // easeOutBack with a light overshoot: fast start, slow finish, small snap past and back.
    const S = 0.7,
      ease = (x) => 1 + (S + 1) * Math.pow(x - 1, 3) + S * Math.pow(x - 1, 2)
    const set = (r, pos, vel) => {
      r.strip.style.transform = `translateY(${-pos}em)`
      r.strip.style.filter = vel > 6 ? `blur(${Math.min(1.4, vel / 22).toFixed(2)}px)` : ''
    }
    const spinPos = (r, t) => 10 + ((r.off + SPEED * t) % 10)

    let state = 'idle',
      t0 = 0,
      tLand = 0,
      raf = 0
    const reset = () => {
      state = 'idle'
      cancelAnimationFrame(raf)
      raf = 0
      reels.forEach((r) => {
        r.land = null
        r.off = Math.random() * 10
        set(r, spinPos(r, 0), 0)
      })
    }
    reset()

    const frame = (now) => {
      raf = 0
      const t = (now - t0) / 1000
      const rect = band.getBoundingClientRect(),
        mid = rect.top + rect.height / 2
      if (state === 'spin' && t > 0.6 && mid <= innerHeight * 0.58) {
        state = 'land'
        tLand = t
        reels.forEach((r) => {
          const p0 = spinPos(r, t + r.delay),
            dur = 1.5 + r.delay * 1.6
          const ideal = (SPEED * dur) / (3 + S) // matches spin speed at the start of the ease
          const dist = ideal + ((((r.d - (p0 + ideal)) % 10) + 10) % 10)
          r.land = { p0, dist, dur, start: tLand }
        })
      }
      let moving = false
      reels.forEach((r) => {
        if (!r.land) {
          set(r, spinPos(r, t + r.delay), SPEED)
          moving = true
          return
        }
        const { p0, dist, dur } = r.land
        // all reels start easing together. Later digits take longer, so they land left to right.
        const x = Math.min(1, Math.max(0, (t - r.land.start) / dur))
        const e = ease(x),
          de = (ease(Math.min(1, x + 0.01)) - e) / 0.01
        set(r, p0 + dist * e, x < 1 ? (dist * de) / dur : 0)
        if (x < 1) moving = true
      })
      if (moving) raf = requestAnimationFrame(frame)
      else state = 'done'
    }

    new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && state === 'idle') {
          state = 'spin'
          t0 = performance.now()
          raf = requestAnimationFrame(frame)
        } else if (!e.isIntersecting) reset() // replays next time the band comes into view
      },
      { threshold: 0 },
    ).observe(band)
  })()

  initForms()
  initNav()
  startAnalytics()
})()
