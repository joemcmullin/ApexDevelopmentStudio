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
 * hina-map.js: the places, buttons and name tags on the HINA map.
 * ============================================================================
 *
 * WHAT THIS FILE IS
 *   Runs the HINA card on the home page. Each place has a button and a short
 *   text. Pressing a button shows the text and flies the 3D globe
 *   (3d/globe.js) there. Overview sets the globe turning. Without 3D a still picture of the map stays in place
 *   and the buttons still work. With reduced motion the globe jumps instead of
 *   flying and nothing moves by itself.
 *
 * WHERE IT APPEARS
 *   The HINA card in Work, home page only. Started by home.js.
 *
 * DEPENDS ON
 *   #hinaMap in index.html, 3d/globe.js, and public/media/hina-map.webp (the
 *   still picture).
 *
 * HOW TO EDIT
 *   Everything about a place is in index.html:
 *   - data-place ... its number in the map data (0 is the overview)
 *   - data-view .... where the camera goes: longitude, latitude, height
 *                    (smaller is closer). Longitudes run 0 to 360.
 *   - data-still-view .. the same, for visitors who asked for less motion. The
 *                    overview uses it, since their globe doesn't turn by itself.
 *   - data-hub ..... the operations center, where the arcs meet
 *   - data-first ... the headquarters, whose arc runs into the hub
 *   - data-pins .... towns, as "Name,longitude,latitude" split by ";"
 *   - its text ..... the paragraph whose id is in aria-controls
 */

export function startHinaMap(card) {
  if (!card) return
  const stage = card.querySelector('.map-stage'),
    tags = card.querySelector('.map-tags'),
    buttons = [...card.querySelectorAll('[data-place]')]
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  let globe = null

  const places = buttons.map((button) => ({
    button,
    number: +button.dataset.place,
    hub: button.hasAttribute('data-hub'),
    first: button.hasAttribute('data-first'),
    view: ((still && button.dataset.stillView) || button.dataset.view).split(',').map(Number),
    // the first town also carries the country's name when the whole map is showing
    pins: (button.dataset.pins || '')
      .split(';')
      .filter(Boolean)
      .map((pin, i) => {
        const [town, lon, lat] = pin.split(',')
        const el = document.createElement('span')
        el.className = 'map-tag' + (i ? ' town-only' : '')
        const name = document.createElement('b')
        name.textContent = button.textContent
        const small = document.createElement('i')
        small.textContent = town
        el.append(name, small)
        tags.append(el)
        return { lon: +lon, lat: +lat, el }
      }),
  }))

  const choose = (place) => {
    for (const p of places) {
      const on = p === place
      p.button.setAttribute('aria-pressed', String(on))
      document.getElementById(p.button.getAttribute('aria-controls')).hidden = !on
      p.pins.forEach(({ el }) => el.classList.toggle('on', on))
    }
    tags.classList.toggle('close', place.number > 0)
    globe?.go(place)
  }
  let current = places[0]
  places.forEach((p) => {
    const pick = () => choose((current = p))
    p.button.addEventListener('click', pick)
    p.pins.forEach(({ el }) => el.addEventListener('click', pick))
  })

  if (!window.WebGL2RenderingContext) return
  const near = new IntersectionObserver(
    async ([e]) => {
      if (!e.isIntersecting) return
      near.disconnect()
      try {
        const { mountGlobe } = await import('./3d/globe.js')
        const hub = places.find((p) => p.hub).pins[0]
        globe = await mountGlobe(stage, {
          places,
          hub: [hub.lon, hub.lat],
          still,
          onGiveUp: () => {
            globe = null
            card.classList.remove('is-3d')
          },
        })
        if (!globe) return
        card.classList.add('is-3d')
        if (current !== places[0]) globe.go(current)
      } catch (err) {
        console.warn('3D map unavailable, keeping the picture', err)
      }
    },
    { rootMargin: '500px' },
  )
  near.observe(card)
}
