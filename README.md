# Apex Development Studio LLC — Company Website

The public website for **Apex Development Studio LLC**: native iOS and Android apps and mission-driven websites. The "Signal" design went live on 2026-10-01 and replaced the anime-themed site.

> **Live site:** [https://apexdevelopmentstudio.com](https://apexdevelopmentstudio.com)
> **Repository:** [github.com/joemcmullin/ApexDevelopmentStudio](https://github.com/joemcmullin/ApexDevelopmentStudio) (local: `~/Projects/Sites/ApexDevelopmentStudio`)
> **Rollback:** the previous site is tagged `anime-site-final`.

---

## Deploy pipeline

Every push to `main` runs GitHub Actions (`.github/workflows/deploy.yml`): `npm ci && npm run build`, then `dist/` is published to GitHub Pages, usually within about two minutes. `public/CNAME` binds the custom domain. Every page carries `<meta name="apex-build">` with the commit and build time. Use it to check whether a browser is showing a cached copy, because GitHub Pages lets browsers cache pages for up to 10 minutes.

```mermaid
flowchart LR
    A["Edit source"] --> B["git push origin main"]
    B --> C["GitHub Actions<br/>npm ci + vite build"]
    C --> D["GitHub Pages"]
    D --> E["apexdevelopmentstudio.com"]
```

---

## Page structure (home)

| Section | What it does |
|---|---|
| Header | Menu links on the right (desktop); menu button and ripple menu (phones). No call-to-action button in the header. |
| Hero | "Built to hold up in the field." over an amber contour map that tilts into a 3D mountain with the Apex mark on its summit; the summit follows the cursor, and a tap plants a peak. A flat contour map stands in where 3D isn't available |
| Ticker | Scrolling strip of advisory topics |
| Executive advisory | Three columns: Security & ATO, Technology strategy, Operations transformation |
| Numbers | 22 / 18 / 3 / 6, slot-reel digits that spin in and land as the band reaches mid-screen |
| Work | **HINA** card with an interactive 3D globe of the whole Earth: an arc from Middleburg, Virginia to Hawaiʻi, then arcs on to Asia and the Pacific, and nine places to fly to, each with a short note, federal and military customers served (agency medallions), and a "Need it built, too?" card linking to Build |
| Founder | "Built on service. Led from the field." A short introduction that links to the full biography on `/about/` |
| Contact | Compact amber band with the contact form |

## Other pages

| URL | Page |
|---|---|
| `/services/` | Services overview and the 6-step process (Discovery → Security, before design → Design → Build → Launch → Support) |
| `/services/ios-app-development/`, `/services/android-app-development/`, `/services/web-development/` | Service pages with FAQs |
| `/work/journey-tracker/` | Journey Tracker case study |
| `/about/` | Founder biography |
| `/start/` | Standalone 4-step project intake |
| `/404.html` | Branded not-found page |

Shared header and footer live in `partials/` and are inserted at build time by the `apex-includes` plugin in `vite.config.js` (`<!-- @include nav.html -->`). Inner pages load `src/page.js`, forms live in `src/forms.js`, and the phone menu is `src/nav.js`. On phones the header shows a menu button that opens a full-screen "contour ripple" menu.

Privacy (`/privacy/`) and Terms (`/terms/`) keep their attorney-reviewed text, restyled to match.

---

## Technology

| Layer | Technology |
|---|---|
| Home page | Plain HTML (`index.html`) + `src/home.css` + `src/home.js` (vanilla JS, canvas animations), built by Vite |
| 3D | `src/3d/` (hand-written WebGL 2, no library): `terrain.js` for the home hero and the inner page headers, `phone.js` for the 3D phones, `globe.js` for the HINA map, `gl.js` shared helpers. `src/phones.js` starts the phones, `src/hina-map.js` runs the HINA map and `src/flat-map.js` is the hero's flat stand-in |
| Legal pages | Static HTML rendered at build time: wording in `src/legal/privacy.js` and `src/legal/terms.js` (attorney-reviewed), markup in `src/legal/render.js`, inserted by the `apex-legal` plugin in `vite.config.js`; styles `src/legal.css`. No JavaScript. |
| Media | `public/media/` (app screenshots and icons, agency medallions, map data for the HINA globe, Milky Way panorama) |
| Map data | `public/media/globe/`: elevation from [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (SRTM, GMTED2010, ETOPO1), country shapes from [Natural Earth](https://www.naturalearthdata.com/), Virginia's outline from the U.S. Census Bureau. HINA's places come from hinapacific.org |
| Forms | **Web3Forms** (`POST https://api.web3forms.com/submit`), same access key as before. Honeypot field, length limits, one send per form per minute (in memory only) |
| Fonts | Plus Jakarta Sans and JetBrains Mono, self-hosted in `public/fonts/` (`src/fonts.css`). No request goes to Google. |
| Social card | `public/og-image.png`, generated from `og-card.html` |

The site stores nothing in the browser (no cookies, no local storage), and the privacy policy says so. Keep it that way, or update the policy along with the code.

Web3Forms sits behind Cloudflare, which challenges headless or scripted browsers. That makes automated form tests fail with a CORS error even though real browsers succeed. To test a form, use a normal browser.

---

## Local development

```bash
cd ~/Projects/Sites/ApexDevelopmentStudio
npm run dev        # http://127.0.0.1:4311
npm run build && npm run preview   # production build at http://127.0.0.1:4312
npm run format     # tidy the code with Prettier (format:check only reports)
```

---

## Products featured

| Product | Status | Link |
|---|---|---|
| **Journey Tracker** | Live on the App Store (iPhone, iPad, Mac) and Google Play (Android) | [journeytracker.app](https://journeytracker.app) |
| **Credential Case** | Live on the App Store (iPhone, iPad); pending on Google Play (Android) | [credentialcase.app](https://credentialcase.app) |
| **Gleaming Beacon** | Coming soon (iOS and Android) | [gleamingbeacon.com](https://gleamingbeacon.com) |
| **HINA** | Client website | [hinapacific.org](https://hinapacific.org) |

---

## Contact

support@apexdevelopmentstudio.com · [apexdevelopmentstudio.com](https://apexdevelopmentstudio.com)

*© 2026 Apex Development Studio LLC. All rights reserved.*
