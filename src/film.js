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
 * film.js: plays the Descent film on the home page.
 * ============================================================================
 *
 * WHAT THIS FILE IS
 *   The page shows only a picture with a play button, so the film costs a
 *   visitor nothing until they ask for it. A click swaps the picture for the
 *   browser's own video player and starts it with sound. When the film ends,
 *   the picture comes back.
 *
 * WHERE IT APPEARS
 *   The home page, in the "Studio film" section above Experience.
 *
 * DEPENDS ON
 *   #filmStage in index.html, the film rules in home.css and the files in
 *   public/media/descent/.
 *
 * HOW TO EDIT
 *   - Which file plays ....... the link in #filmStage: href is the 1080p film,
 *                              data-small the 720p one for phones and for
 *                              visitors who ask their browser to save data.
 *
 * ACCESSIBILITY
 *   The play button is a plain link to the film, so it works from the keyboard
 *   and even without JavaScript. Nothing plays by itself. The film has music
 *   and sound but no speech, so there is nothing to caption.
 */

export function startFilm(stage) {
  const link = stage?.querySelector('.film-open')
  if (!link) return

  link.addEventListener('click', (e) => {
    // Let "open in a new tab" and similar clicks do what the visitor meant.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()

    const small = navigator.connection?.saveData || matchMedia('(max-width: 760px)').matches
    const video = document.createElement('video')
    video.controls = true
    video.playsInline = true
    video.poster = link.querySelector('img').currentSrc
    video.setAttribute('aria-label', 'Descent, a 62-second film')
    video.src = small ? link.dataset.small : link.href

    const restore = () => {
      const hadFocus = stage.contains(document.activeElement)
      video.remove()
      link.hidden = false
      if (hadFocus) link.focus({ preventScroll: true })
    }
    video.addEventListener('ended', async () => {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {})
      restore()
    })
    // If the film cannot load, bring the picture back so the visitor can try again.
    video.addEventListener('error', restore)

    link.hidden = true
    stage.append(video)
    video.focus({ preventScroll: true })
    // If the browser refuses to start it, the player's own play button is still there.
    video.play().catch(() => {})
  })
}
