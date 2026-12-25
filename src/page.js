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
 * page.js: the script every inner page loads.
 * ============================================================================
 *
 * WHAT THIS FILE IS
 *   Loads the shared styles, starts whichever form the page carries, the
 *   phone menu and analytics, raises the 3D mountain in the page header, and
 *   sizes the About page's drifting panorama.
 *
 * WHERE IT APPEARS
 *   Build (/services/), the iOS, Android and Web service pages, the Journey
 *   Tracker case study, About and Start a project. Each loads it at the
 *   bottom of its HTML file. The home page uses home.js. Privacy and Terms
 *   use no JavaScript.
 *
 * DEPENDS ON
 *   home.css, page.css, forms.js, nav.js, phones.js, analytics.js and
 *   3d/terrain.js (loaded only when it can run).
 *
 * HOW TO EDIT
 *   - Inner page styles ...... page.css
 *   - Shared styles .......... home.css
 *   - A page's mountain ...... data-terrain on its .page-hero. Any number, each
 *                              gives different ridges.
 *   - Forms .................. forms.js
 */

import './home.css'
import './page.css'
import { initForms } from './forms.js'
import { initNav } from './nav.js'
import { startPhoneStage } from './phones.js'
import { startAnalytics } from './analytics.js'

initForms()
initNav()
startAnalytics()

// The mountain behind the page headline. The still picture (page.css) stays for visitors who
// asked for less motion, and wherever 3D isn't available or runs too slowly.
const header = document.querySelector('.page-hero')
const raiseMountain = async () => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !window.WebGL2RenderingContext)
    return
  try {
    const { startTerrain } = await import('./3d/terrain.js')
    const started = startTerrain(header, {
      seed: +header.dataset.terrain || 0,
      aside: header.querySelector('.phone-stage') ? 1.9 : 0, // the summit shows beside the phone
      onGiveUp: () => header.classList.remove('has-terrain'),
    })
    if (started) header.classList.add('has-terrain')
  } catch (err) {
    console.warn('3D header unavailable, keeping the picture', err)
  }
}
// The words come first. The mountain starts once the browser is idle.
const whenIdle = () => (window.requestIdleCallback || setTimeout)(raiseMountain, { timeout: 1200 })
if (header) {
  if (document.readyState === 'complete') whenIdle()
  else addEventListener('load', whenIdle, { once: true })
}

// Journey Tracker case study: the 3D phone and its screen buttons.
startPhoneStage(document.querySelector('.phone-stage'))

// About page: the drifting Milky Way panorama needs the frame width for its pan.
const pano = document.querySelector('.pano')
if (pano) {
  const setW = () => pano.style.setProperty('--pano-w', pano.clientWidth + 'px')
  new ResizeObserver(setW).observe(pano)
  setW()
}
