# snowglobe.world

The website for Ed & Tim's Snow Globe. It builds itself from the show's own feeds every hour, so a new episode, a new YouTube upload or a finished transcript appears on the site with nobody touching it. Editorial extras (summaries, chapters, takeaways) sit in small JSON files and improve a page the next time it builds.

## What it does for discovery

| Best practice | How the site does it |
|---|---|
| A crawlable page for every episode | `/episodes/<slug>/`, full HTML, no JavaScript needed to read it. URLs are locked in `content/slugs.lock.json` so they never change once live. |
| Answer first | Every episode page opens with a two to three sentence summary of what the episode is about, which is also the meta description and the first FAQ answer. |
| Full transcripts | Podcast Rex (Atlas) transcripts, which are more accurate and name the speakers, with Buzzsprout's as the automatic fallback. Cleaned with `content/glossary.json`, every paragraph timestamped and seekable. |
| Video first | The full YouTube episode is the hero of each page (Sounds Profitable's 2026 Discovery Playbook puts YouTube at 40% of favourite-show discovery). Lite embed, so pages stay fast. |
| Structured data | `PodcastSeries`, `PodcastEpisode` (with audio, hosts, guests, mentions, sponsors, Apple/Spotify/YouTube `sameAs`), `VideoObject` for every episode and clip, `Clip` key moments from chapters, `Person`, `FAQPage`, `BreadcrumbList`, `Organization`. |
| Entity pages | A page for each host and guest (`/people/<slug>/`) listing every appearance. Add `sameAs` links in `content/people.json` to tie them to Wikipedia, Instagram and so on. |
| A topic hub on the best-performing content | `/snow-forecast/` gathers every forecast video, newest first. Forecasts are the show's best-travelling content. |
| AI answer engines | `llms.txt`, `llms-full.txt`, a Markdown copy of each episode (`/episodes/<slug>/index.md`), and a `robots.txt` that explicitly admits GPTBot, ClaudeBot, PerplexityBot, Google-Extended and the rest. |
| Fresh signals | `sitemap.xml` with real `lastmod` dates, and an IndexNow ping of only the changed URLs after each deploy. |
| Follow prompts | Per-episode deep links to Apple and Spotify, an Apple follow prompt on every episode, and short links to say on air: `snowglobe.world/apple`, `/spotify`, `/youtube`, `/patreon`, `/rss`, `/latest`. |

## Where the data comes from

| Layer | Source | Updates |
|---|---|---|
| Episodes, audio, artwork, show notes, transcripts | Buzzsprout RSS (`rss.buzzsprout.com/2658796.rss`) | Automatically, every hour |
| New YouTube uploads | YouTube channel feed | Automatically, every hour. Full episodes are paired by title; clips attach to the episode they followed. |
| Video IDs for every episode and clip, named guests and mentions, sponsors, Apple and Spotify episode IDs | Slate, snapshot in `content/slate.json` | Ask Claude to refresh it from Slate. Matters most when a YouTube title differs from the podcast title (Ep2), which automatic matching can miss. |
| Summaries, takeaways, chapters, pull quotes, transcript speaker names | Atlas episode analysis and transcript search, written into `content/episodes.json` | Ask Claude after each release: "Add this week's Snow Globe episode from Atlas and Slate." |
| Transcripts | Podcast Rex (Atlas) transcripts saved in `content/transcripts/`, used first. Buzzsprout's transcript from the feed is the fallback for any episode without one. | Ask Claude after each release to add the new episode's Podcast Rex transcript. |
| Show-wide facts, platforms, partners | `site.config.json` | By hand |

Nothing in the JSON is required: a brand-new episode publishes from the feed alone, then gets richer when the editorial layer is added.

## Running it

```bash
npm install
npm run build     # live build into ./dist from the real feeds
npm test          # offline build from ./fixtures
npm run preview   # offline build into ./preview that browses as plain files
```

## Going live (one-off, about 30 minutes)

1. Put this folder in a GitHub repository.
2. Make a Cloudflare API token with the Cloudflare Pages: Edit permission (the first run creates the `snowglobe-world` Pages project), then point the `snowglobe.world` domain at that project. (Netlify works too: the `_redirects` and `_headers` files are read by both; swap the deploy step in the workflow.)
3. In the repository's Settings › Secrets, add `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `INDEXNOW_KEY` (any 32-character hex string).
4. Run the "Build and deploy" workflow once by hand. From then on it builds every hour, but only deploys when something on the site has changed (Cloudflare's free plan allows 500 deploys a month).
5. Verify the domain in Google Search Console and Bing Webmaster Tools and submit `https://snowglobe.world/sitemap.xml`.
6. In Buzzsprout, check the podcast website is set to `https://snowglobe.world` (it already is in the feed) and add the episode page URL to each episode's description so every app links back.

## Fixes found while building this

- `snowglobe.world` currently does not load, yet it is the website in the RSS feed and on Apple. Every app's "website" link is a dead end until this goes live.
- The release day is Wednesday in the feed, on Apple, Spotify and Patreon. The project context doc says Tuesday.
- Ep4's published description names the Midlife Crisis film "Time Line"; in the episode Ed calls it "Fast Forward". The site uses "Fast Forward".
- The trailer's date differs by source: 29 Oct in the feed and Atlas, 19 Oct in Slate.
- Feed metadata is inconsistent: Ep2 is marked explicit (the show is not) and has an empty author; the trailer's author is "Snow Globe Productions"; only Ep1 and Ep2 have their own artwork.
- The feed has no chapters. The timestamps in `content/episodes.json` can be pasted into Buzzsprout's chapter markers so Apple and Spotify show them too.
- Transcripts: Podcast Rex names the speakers for Ep5 to Ep7. For Ep1 to Ep4 it serves the publisher transcript with `SPEAKER_00`-style labels, which `content/episodes.json` maps to names per episode. Ep2 and the trailer have no saved Podcast Rex transcript yet, so they use Buzzsprout's.
- Slate's and Atlas's people lists come from machine transcripts. A few names may be misheard (for example "John Overity", "Jerome Foam", "Volle Nivell"): check before they matter.
- Episode artwork: only Ep4 and Ep5 have the 4:5 thumbnails on file. Add Ep1 to Ep3 (and each new one) to `public/images/episodes/` and an `art` line in `content/episodes.json`; until then those cards use the YouTube thumbnail.
- Photos: the proofs in the Drive photos folder carry a filename watermark and green screen, and the Snow Forecast, Commentary and Messing Around folders hold only 128 MB TIF masters. The site uses the retouched cover and the cleaned commentary-booth crop from the design system. Retouched JPGs of the forecast shot would suit the snow forecast page.
- Logo: the site uses the white PNG logos from the design system. SVG masters from Wonky Design Co would be sharper on large screens.

## Brand and images

Built to the Snow Globe design system (Wonky Design Co guidelines): flush square colour blocks, no rounded corners, shadows or gradients, Montserrat throughout (Ascoli has no web licence yet), Sunset as one accent, and never Sunset, Shadow or Shalimar text on white.

Ed's Snow Forecast artwork (Ed with the crystal ball on a weather chart, in snow, sun, rain and clear versions) and the Ed's Snow Forecast and Gear Science segment logos come from the Snow Globe thumbnail maker. The forecast hero on the home page and the snow forecast page uses the background named in `content/forecast.json` (`outlook`: snow, sun, rain or clear), with a one-line summary of the week (`line`). Change both when Ed's headline changes.

Features (content/features.json): six recurring segments, each with its own page, a place in the Features menu and a card on the home and about pages. Card copy comes from the YouTube playlist descriptions; change it only if a playlist description changes. On every build the site reads each playlist's YouTube feed, so a new Gear Science or Highlights video lands on its page by itself; if a feed can't be read, the stored `snapshot` list is used. Each page also lists the matching chapters from the full episodes (the `chapters` pattern; The Cold Open uses each show's first chapter). The four newer logos were set from letters cut out of the existing brand lettering; `scripts/lettering.py` rebuilds them. They are a stopgap: ask Wonky Design Co for proper versions before using them large.

Patreon (content/patreon.json): snowglobe.world is the address given on the show for joining the Patreon, so a "Join free on Patreon" button sits in the header of every page and in a band straight under the home page hero, all linking straight to Patreon. Further down the home page, the footer and the clip band on every page link to the benefits page at /members/. Change the wording or the list of benefits in content/patreon.json; `tiers` can list membership levels and the page shows them when it isn't empty.

Thumbnails: every episode, clip and feature video uses its YouTube thumbnail, loaded from YouTube by video ID, so new uploads need no extra step. Order of preference: an optional 16:9 `thumb` override in content/episodes.json, then the YouTube thumbnail, then the feed's episode image, then the show cover. When two clips share a title, only the newest is kept (YouTube re-uploads). `preview-thumbs/` holds local copies used only by the `--preview` build, because the artifact viewer blocks images from other websites; the live build never uses them.

`public/images/` holds web-sized copies of the white inline and stacked logos, the globe icon, the main podcast cover (hero and square), the commentary-booth photo, favicons, and the Ep4 and Ep5 4:5 thumbnails.

## Files

```
site.config.json            show-wide settings
content/episodes.json       editorial layer per episode (Atlas-sourced)
content/slate.json          Slate snapshot: video IDs, clips, people, sponsors, platform IDs
content/people.json         hosts and guests
content/glossary.json       transcript corrections
content/slugs.lock.json     permanent episode URLs (the build adds new ones)
src/data.mjs                feed, YouTube and transcript loading
src/render.mjs              pages, structured data, Markdown, llms.txt, sitemap
scripts/build.mjs           the build
scripts/indexnow.mjs        change notifications for search engines
public/                     CSS, JS, logos, photos, icons
.github/workflows/          hourly build and deploy
fixtures/                   offline test data
```
