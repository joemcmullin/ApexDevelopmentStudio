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
 *     2. HINA map ........... a 3D globe of the places HINA works in
 *                             (3d/globe.js) with a button for each place
 *                             (hina-map.js).
 *        Descent film ....... swaps the picture for the player on click
 *                             (film.js).
 *     3. Numbers band ....... the 22 / 18 / 3 / 6 figures spin in like slot
 *                             reels and land on the real numbers.
 *   It also starts the contact form (forms.js) and the phone menu (nav.js).
 *
 * WHERE IT APPEARS
 *   The home page only. index.html loads it at the bottom. Inner pages load
 *   page.js instead.
 *
 * DEPENDS ON
 *   home.css (loaded from here), flat-map.js, 3d/terrain.js, phones.js,
 *   hina-map.js, film.js, forms.js, nav.js, analytics.js, and these elements in
 *   index.html: #hero, #topo, #legend, .prod .phone, #hinaMap,
 *   #filmStage and .nums.
 *
 * HOW TO EDIT
 *   - The numbers ............ type them in the .nums band in index.html. The
 *                              reels read them from the page.
 *   - Hero hint text ......... #legend in index.html. The "Peak planted" text
 *                              is in the hero section below.
 *   - The mountain ........... 3d/terrain.js. The flat stand-in is flat-map.js.
 *   - Reel speed ............. SPEED and LOOPS in the numbers section.
 *   - HINA places ............ the buttons and texts in #hinaMap, index.html.
 *
 * ACCESSIBILITY
 *   Visitors who ask their device for reduced motion get still versions: a
 *   static contour map, flat phone pictures, a globe that jumps between places
 *   and never moves by itself, and the numbers shown plainly. Screen readers
 *   hear each number once, from a hidden copy, not the spinning digits.
 */

import './home.css'
import { startFlatMap } from './flat-map.js'
import { startPhones } from './phones.js'
import { startHinaMap } from './hina-map.js'
import { startFilm } from './film.js'
import { initForms } from './forms.js'
import { initNav } from './nav.js'
import { startAnalytics } from './analytics.js'
;(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches

  /* ================= hero: the 3D mountain, or the flat contour map ================= */
  const hero = document.getElementById('hero'),
    under = document.getElementById('topo')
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
      if (!startTerrain(hero, { under, onPlant, onGiveUp: flat })) flat()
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

  /* ================= HINA: the 3D globe and its places ================= */
  startHinaMap(document.getElementById('hinaMap'))

  /* ================= Descent: the film plays when asked ================= */
  startFilm(document.getElementById('filmStage'))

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
