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
 * phones.js: turns the flat phone pictures into 3D phones.
 * ============================================================================
 *
 * WHAT THIS FILE IS
 *   Every phone on the site starts as an ordinary picture in a CSS frame
 *   (<figure class="phone">). This file loads the 3D version (3d/phone.js) when
 *   the picture is about to scroll into view and lays it over the top. If 3D
 *   isn't available, or the visitor asks for reduced motion, the picture stays.
 *   It also runs the screen buttons on the Journey Tracker case study, which
 *   work with or without 3D.
 *
 * WHERE IT APPEARS
 *   The two app cards on the home page (started by home.js) and the Journey
 *   Tracker case study header (started by page.js).
 *
 * DEPENDS ON
 *   3d/phone.js. In the page: figure.phone with an <img>, and for the case
 *   study .phone-stage with buttons that carry data-screen.
 *
 * HOW TO EDIT
 *   - Change a phone's screen .. swap the <img> in the page. The 3D phone
 *                                copies whatever picture is there.
 *   - Add a screen button ...... copy a button in .phone-screens and set
 *                                data-screen to the picture and data-alt to
 *                                its description.
 */

const flatOnly = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches || !window.WebGL2RenderingContext

/** Upgrades each figure when it nears the screen. `drag` lets the visitor spin the phone. */
export function startPhones(figures, { drag = false, onReady } = {}) {
  if (flatOnly()) return
  const near = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue
        near.unobserve(target)
        import('./3d/phone.js')
          .then(({ mountPhone }) => mountPhone(target, { drag }))
          .then((phone) => phone && onReady?.(phone))
          .catch((err) => console.warn('3D phone unavailable, keeping the picture', err))
      }
    },
    { rootMargin: '300px' },
  )
  figures.forEach((f) => near.observe(f))
}

/** The case study's phone: 3D when possible, with buttons that change its screen. */
export function startPhoneStage(stage) {
  if (!stage) return
  const img = stage.querySelector('.phone img'),
    buttons = [...stage.querySelectorAll('[data-screen]')]
  let phone = null
  startPhones([stage.querySelector('.phone')], {
    drag: true,
    onReady: (p) => {
      phone = p
      stage.classList.add('is-3d')
    },
  })
  const load = (b) => {
    const next = new Image()
    next.src = b.dataset.screen
    return next
  }
  // fetch the other screens once someone reaches for the buttons, so a press feels instant
  stage
    .querySelector('.phone-screens')
    .addEventListener('pointerenter', () => buttons.forEach(load), { once: true })
  buttons.forEach((b) =>
    b.addEventListener('click', async () => {
      if (b.getAttribute('aria-pressed') === 'true') return
      buttons.forEach((o) => o.setAttribute('aria-pressed', String(o === b)))
      const next = load(b)
      await next.decode().catch(() => {})
      if (b.getAttribute('aria-pressed') !== 'true') return // another button was pressed meanwhile
      img.removeAttribute('srcset')
      img.src = next.src
      img.alt = b.dataset.alt
      phone?.show(next)
    }),
  )
}
