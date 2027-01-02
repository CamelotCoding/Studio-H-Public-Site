# Studio H website (studiohgames.com)

The public website of Studio H and its games, hosted on GitHub Pages from
[CamelotCoding/Studio-H-Public-Site](https://github.com/CamelotCoding/studio-h-public-site).

Plain HTML and CSS with a few lines of vanilla JavaScript: there is no build step, no framework and no
external script. Edit a file, commit, push to `main`, and GitHub Pages publishes it within a minute or two.

## Layout

| Path | What it is |
|---|---|
| `index.html` | Studio H home page: tagline, one card per game (`#games`), what we make, contact (`#contact`) |
| `hollowmere/` | Hollowmere: Cozy Witch Farm |
| `sevenfold/` | Sevenfold: The Broken Seal |
| `camelot/` | Camelot Tea Legends: Idle Hero-Collector RPG |
| `ararat-acres/` | Ararat Acres: Bible Farm |
| `leafy/` | Leafy Tycoon: Idle Plant Shop |
| `picturepatch/` | Picture Patch: Cozy Idle Tapper |
| `aegis/` | Aegis of the Ancients: Myth Tower Defense |
| `brightwake/` | Brightwake: a 2D pixel MMORPG in closed beta (web, no App Store links) |
| `hollowmere/guide/` | Hollowmere player guide (same wiki template; `pages.js` sets `label`); numbers come from the game code, check them at each game update |
| `hollowmere/invite/` | Page behind every friend invite link, and its preview card. Text: `index.html` (English) and `i18n/<code>.json` (same keys as `en.json`; a missing file shows English). `GAME_12_LIVE` in `invite.js` switches the Android wording when version 1.2 is out. Check with `node --test tools/invite.test.mjs` |
| `brightwake/wiki/` | Brightwake player wiki: one folder per topic page, plus `pages.js` (the page list) |
| `<game>/index.html` | Game page: hero, features, screenshots, FAQ, Support (this is the App Store **Support URL**) |
| `<game>/privacy/index.html` | The game's Privacy Policy (e.g. `https://studiohgames.com/hollowmere/privacy/`) |
| `<game>/terms/index.html` | The game's Terms of Use (e.g. `https://studiohgames.com/hollowmere/terms/`) |
| `<game>/shots/*.webp` | Screenshots taken from the game, plus one wide image for the hero and home page card |
| `<game>/og.png` | Share image for link previews (1200×630) |
| `assets/site.css` | The one shared stylesheet (colours, fonts, light and dark mode) |
| `assets/site.js` | Tiny optional script: the `GAMES` map of App Store links and the footer year |
| `assets/wiki.css`, `assets/wiki.js` | Shared player-wiki styles and script, used by every game's `wiki/` (see *Adding a wiki*) |
| `assets/brand/` | Studio H brand assets: `logo.svg`, `logo-512.png` (full logo), `icon.svg`, `icon-1024.png` (badge icon), `favicon.ico`, `favicon-16/32/48.png`, `apple-touch-icon.png`, `android-chrome-192x192.png`, `android-chrome-512x512.png` |
| `og.png` | Share image for the home page link preview (1200×630) |
| `favicon.svg` | The brand icon, kept at the root for old links (pages use `assets/brand/`) |
| `404.html` | "Page not found" page (GitHub Pages serves it automatically) |
| `app-ads.txt` | AdMob authorised sellers file (must stay at the site root) |
| `CNAME` | Custom domain for GitHub Pages (`studiohgames.com`) |
| `robots.txt`, `sitemap.xml` | For search engines; `sitemap.xml` is written by `node tools/sitemap.mjs` |
| `.nojekyll` | Tells GitHub Pages to serve the files as they are |

Every page repeats the same header and footer (there is no build step to include them), so a change to the
navigation or footer has to be made in each HTML file.

Every page's `<head>` links the brand favicon set (`/assets/brand/`) and the Google Fonts, and the header shows
the Studio H icon and name. Game pages keep their own hero art, `og.png` and `theme-color`.

Every page's `<head>` must also start with the Google Analytics 4 tag (`gtag.js`, Measurement ID `G-XDE1H2LTJW`):
copy it from any existing page when adding a new one. Exception: `hollowmere/invite/` has no Analytics, because
its address and links hold a player's friend code.

**Theme** (`assets/site.css`): the brand colours are Black `#000000`, Deep Navy `#09163C`, Electric Blue
`#2359F5` and White `#FFFFFF`, as CSS variables at the top of the file; dark mode follows the visitor's system
setting. Headings use Saira Bold (uppercase, wide tracking) and body text Inter, both from Google Fonts. The
legacy token names `--plum-*` and `--gold` are kept: `--plum-*` now hold navy shades and `--gold` is the
game-title gold. `--font-game` (Grenze Gotisch) is for game hero titles and wiki titles; `leafy/` and
`ararat-acres/` also load Fredoka.

**Brand rules.** Don't recolour, stretch or rotate the logo, add effects to it, or place it on busy
backgrounds. Keep clear space of 1/4 of the badge width around it. Minimum size: 64 px for the full logo,
16 px for the icon.

## When a game goes live on the App Store

Open `assets/site.js` and set that game's `url` in the `GAMES` map at the top, for example:

```js
hollowmere: { name: 'Hollowmere', url: 'https://apps.apple.com/app/idXXXXXXXXXX', note: 'Free to play on iPhone and iPad.' },
```

The "Coming soon to the App Store" badge on the game page (the element with `data-app-store="hollowmere"`)
then becomes a working "Download on the App Store" link, and the text of the matching
`data-store-note="hollowmere"` element is replaced with `note`. If you'd rather use Apple's official badge
artwork, download it from <https://developer.apple.com/app-store/marketing/guidelines/>, save it as
`<game>/app-store-badge.svg`, and replace the `<svg>` and text inside the `<a class="store-badge">` element with
`<img src="/<game>/app-store-badge.svg" alt="Download on the App Store" width="160" height="54">`.

## The legal pages

The text of the privacy policy and terms is copied word for word from the game repo
(`Witch-Idle/docs/legal/privacy.html` and `terms.html`). When a policy changes, update the source first,
then replace everything between `<main id="main" class="legal">` … `</main>` (after the breadcrumb line)
with the content of the source file's `<main>` element. Keep the wording identical.

## Adding a game

1. **Folder.** Create a folder named after the game's slug (lower case, hyphens), e.g. `newgame/`, by copying
   an existing game folder. It holds:

   ```
   newgame/
     index.html          game page
     shots/*.webp        screenshots + one wide hero image (keep each under about 400 KB)
     og.png              share image, 1200×630
     privacy/index.html  Privacy Policy
     terms/index.html    Terms of Use
   ```

   Keep the `<head>` block from the existing game page (brand favicon links and fonts), and change the
   `<title>`, description, canonical URL, Open Graph and Twitter tags, `theme-color`, the hero text,
   features, screenshots, FAQ and support details.
2. **Hero image.** Set the art on the hero section with the `--hero-img` custom property:
   `<section class="game-hero" style="--hero-img: url('/newgame/shots/hero-wide.webp')">`.
3. **App Store badge.** Give the badge `data-app-store="newgame"` and its note `data-store-note="newgame"`,
   and add a matching entry to the `GAMES` map in `assets/site.js`:
   `newgame: { name: 'New Game', url: '', note: 'Free to play on iPhone and iPad.' },`.
   Leave `url` empty while the game is coming soon and set it once the App Store link exists.
4. **Home page card.** In `index.html`, copy one `<article class="card game-card">` inside
   `<section id="games">` and update the image (with `alt`, `loading="lazy"`, `width` and `height`), the
   status eyebrow, name, subtitle, one-sentence pitch and the `/newgame/` link.
5. **Sitemap.** Add `/newgame/`, `/newgame/privacy/` and `/newgame/terms/` to `sitemap.xml`.

## Adding a wiki

Every game can have a player wiki at `/<game>/wiki/`. `brightwake/wiki/` is the model to copy. The style and
behaviour are shared; each game only supplies its page list and its page text.

1. **Folder.** Copy `brightwake/wiki/` to `newgame/wiki/`. Keep the home page (`wiki/index.html`) and one
   topic page as templates, one folder per topic: `newgame/wiki/<topic>/index.html`.
2. **Page list.** Edit `newgame/wiki/pages.js`. It sets `window.WIKI = { game, gameUrl, base, pages }`, where
   each page is `{ slug, title, summary, keywords }` (`slug: ''` is the wiki home). The order is the
   reading order. `assets/wiki.js` builds from this list:
   - the sidebar page list and the "← Back to <game>" link (`<aside data-wiki-side>`),
   - "On this page" contents, on any page with three or more `<h2>`s (headings without an `id` get one),
   - previous / next links (`<div data-wiki-pager>`),
   - on the wiki home, one card per page (`<ul data-wiki-cards>`) and the search box (`<input data-wiki-search>`,
     result count in `data-wiki-count`). Search matches title, summary and keywords; `?q=word` pre-fills it.
3. **Each page.** Change the `<title>`, description, canonical and Open Graph URLs, the breadcrumbs
   (Studio H › Game › Wiki › Page), the banner `<h1>` and its line, and the text inside
   `<article class="wiki-article">`. Keep the copied `<head>` brand favicon links and fonts. Load `/assets/wiki.css` after `site.css`, and the scripts in this order:
   `pages.js`, `/assets/wiki.js`, `/assets/site.js`. Give the banner art with
   `<div class="wiki-banner" style="--wiki-img:url('/newgame/shots/x.webp')">` (optional).
4. **Building blocks** for article text: `.lead` (intro), `.note` (callout), `.table-scroll` around a `<table>`
   (scrolls on phones), `.kit` cards (a titled box with a list), `.star` (gold marker), `<kbd>` for keys,
   and `<figure>` images.
5. **Links.** Link the wiki from the game page, add every wiki page to `sitemap.xml`, and keep each file under
   about 16 KB (split a long topic into two pages). Player-facing text only: no spoilers, no internal details.

Without JavaScript the pages still work: the sidebar shows a back link, and the home lists the pages.

## Preview locally

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

Links start with `/`, so open the site from its root as above (not by double-clicking a file).

## Pointing studiohgames.com at GitHub Pages (GoDaddy)

### 1. GoDaddy DNS

1. Sign in at <https://dcc.godaddy.com>, open **My Products → Domains → studiohgames.com → DNS** (Manage DNS).
2. **Remove what GoDaddy added by default:**
   - Delete the existing **A** record for `@` that points to GoDaddy's "Parked" page or website builder
     (often labelled *Parked*, or an IP that isn't one of GitHub's below).
   - Under **Forwarding** (on the same DNS page, or *Domain Settings → Forwarding*), delete any domain or
     subdomain forwarding.
   - If GoDaddy Website Builder / Websites + Marketing is connected to the domain, disconnect it.
3. **Add four A records** for the root domain:

   | Type | Name | Value | TTL |
   |---|---|---|---|
   | A | @ | 185.199.108.153 | 1 hour |
   | A | @ | 185.199.109.153 | 1 hour |
   | A | @ | 185.199.110.153 | 1 hour |
   | A | @ | 185.199.111.153 | 1 hour |

4. **Add (or edit) the CNAME** for `www`. GoDaddy usually already has a `www` CNAME pointing to `@`;
   edit it instead of adding a second one:

   | Type | Name | Value | TTL |
   |---|---|---|---|
   | CNAME | www | camelotcoding.github.io | 1 hour |

5. Save. DNS changes usually take a few minutes, sometimes up to 48 hours. You can check with
   `dig studiohgames.com +short` (it should list the four GitHub IPs).

### 2. GitHub Pages

1. On GitHub open the repository **CamelotCoding/Studio-H-Public-Site → Settings → Pages**.
2. **Build and deployment → Source:** *Deploy from a branch*. **Branch:** `main`, folder **`/ (root)`** → Save.
3. **Custom domain:** enter `studiohgames.com` → Save. (The `CNAME` file in this repo already contains it.)
   Wait until the DNS check shows a green tick.
4. Tick **Enforce HTTPS** once it becomes available (GitHub issues the certificate after the DNS check
   passes; this can take up to an hour).
5. Optional but recommended: in your GitHub account **Settings → Pages → Add a domain**, verify
   `studiohgames.com` (GitHub gives you a TXT record to add in GoDaddy). This stops anyone else from using
   the domain with their own Pages site.

Afterwards these should all work:

- <https://studiohgames.com/> and <https://www.studiohgames.com/> (redirects to the root domain)
- <https://studiohgames.com/hollowmere/> (App Store Support URL and Marketing URL)
- <https://studiohgames.com/hollowmere/privacy/> (App Store Privacy Policy URL)
- <https://studiohgames.com/app-ads.txt> (then in AdMob: *Apps → app-ads.txt* to re-check)

## Search (SEO) rules

- `<title>` at most 60 characters, with the words players search (genre and platforms), e.g.
  "Hollowmere: Cozy Witch Farming Game for iPhone & Android".
- `<meta name="description">` at most 155 characters (Google cuts longer ones).
- Every public page has a canonical link and a `<script type="application/ld+json">` block before `</head>`:
  the home page has the Studio H `Organization` (alternate name "Studio H Games", to tell us apart from
  Hachette's board-game Studio H) and `WebSite`; each game page has a `VideoGame` (plus `MobileApplication` for
  phone games) with store links in `sameAs` and a free `Offer` once it is live, and a `FAQPage` built from its
  `<details>` FAQ; every other page has a `BreadcrumbList`. When a FAQ question changes, change it in both places.
- Store ratings go in structured data only if the page itself shows them.
- `hollowmere/download/` is the ad landing page; its canonical points to `/hollowmere/` so the two don't compete
  in search, and it is left out of the sitemap.
- Private pages (`admin`, `invite`, `gift`) carry `noindex`; the sitemap script skips them.
- After adding, removing or changing pages, run `node tools/sitemap.mjs` and commit `sitemap.xml`.
