// HTML, JSON-LD, Markdown and crawler files. No framework: plain template strings,
// so every page is fully rendered HTML that search engines and AI crawlers can read
// without running JavaScript.
import { htmlToText } from './data.mjs';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/London' });
const isoDur = (s) => `PT${Math.floor(s / 3600) ? Math.floor(s / 3600) + 'H' : ''}${Math.floor((s % 3600) / 60)}M${s % 60}S`;
const mins = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} hr ${Math.round((s % 3600) / 60)} min` : `${Math.round(s / 60)} min`);
const stamp = (s) => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const andList = (a) => new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(a);
const truncate = (s, n) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1)) + '…');
export const epLabel = (ep) => (ep.type === 'trailer' ? 'Trailer' : ep.type === 'bonus' ? 'Bonus' : `Episode ${ep.number}`);

// YouTube thumbnails. The live site loads them straight from YouTube by video ID, so every new
// upload has its image with no extra step. The preview build registers local copies (preview-thumbs/)
// because the artifact viewer blocks images from other websites.
let LOCAL_THUMBS = new Set();
export const setLocalThumbs = (ids) => { LOCAL_THUMBS = new Set(ids); };
const ytThumb = (id, h, size = 'hqdefault') => (LOCAL_THUMBS.has(id) ? `${h.root}thumbs/${id}.jpg` : `https://i.ytimg.com/vi/${id}/${size}.jpg`);

const SPONSORED = /heidi\.com|intersportrent|snowboard-asylum/i;

// Keep the feed's show notes but only safe, meaningful tags; mark sponsor links.
function cleanNotes(html) {
  return String(html)
    .replace(/<(script|style|iframe)[\s\S]*?<\/\1>/gi, '')
    .replace(/<(\/?)(\w+)([^>]*)>/g, (m, close, tag, attrs) => {
      tag = tag.toLowerCase();
      if (!['p', 'br', 'a', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'h3', 'h4'].includes(tag)) return '';
      if (close) return `</${tag}>`;
      if (tag === 'a') {
        const href = (attrs.match(/href\s*=\s*["']([^"']+)["']/i) || [])[1] || '#';
        return `<a href="${esc(href)}" rel="${SPONSORED.test(href) ? 'sponsored ' : ''}noopener">`;
      }
      return `<${tag}>`;
    });
}

export function makeHelpers(cfg, preview) {
  return (depth) => {
    const root = '../'.repeat(depth);
    const href = (p = '') => { const u = root + p; return preview ? (u === '' || u.endsWith('/') ? u + 'index.html' : u) : u || './'; };
    return { root, href, abs: (p = '') => cfg.siteUrl + '/' + p };
  };
}

// ---------------------------------------------------------------- Schema
function seriesNode(cfg, podcast) {
  return {
    '@type': 'PodcastSeries', '@id': `${cfg.siteUrl}/#series`, name: cfg.siteName, url: cfg.siteUrl + '/',
    description: cfg.description, inLanguage: cfg.language, image: `${cfg.siteUrl}/images/cover-square.jpg`, webFeed: cfg.feeds.podcastRss,
    author: [{ '@id': `${cfg.siteUrl}/people/ed-leigh/#person` }, { '@id': `${cfg.siteUrl}/people/tim-warwood/#person` }],
    publisher: { '@id': `${cfg.siteUrl}/#org` }, genre: ['Sports', 'Skiing', 'Snowboarding'],
    sameAs: cfg.platforms.filter((p) => p.id !== 'rss').map((p) => p.url.split('?')[0]).concat(cfg.social.map((s) => s.url)),
  };
}
function orgNode(cfg) {
  return { '@type': 'Organization', '@id': `${cfg.siteUrl}/#org`, name: cfg.publisher.name, url: cfg.siteUrl + '/', email: cfg.contactEmail, logo: `${cfg.siteUrl}/images/icon-512.png`,
    brand: cfg.siteName, parentOrganization: { '@type': 'Organization', name: cfg.publisher.producer, url: cfg.publisher.producerUrl } };
}
function personNode(cfg, slug, p, extra = {}) {
  return { '@type': 'Person', '@id': `${cfg.siteUrl}/people/${slug}/#person`, name: p.name, url: `${cfg.siteUrl}/people/${slug}/`, jobTitle: p.jobTitle, description: p.bio, ...(p.sameAs?.length ? { sameAs: p.sameAs } : {}), ...extra };
}
const faqNode = (faq) => ({ '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
const crumbs = (cfg, items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${cfg.siteUrl}/${p}` })) });
const ld = (graph) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`;

// ---------------------------------------------------------------- Shell

const PLATFORM_ICONS = {
  youtube: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8zM9.7 15V9l5.8 3z"/></svg>',
  apple: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a10 10 0 0 0-3.6 19.3l.4-2.3A8 8 0 1 1 15.2 19l.4 2.3A10 10 0 0 0 12 2zm0 4a6 6 0 0 0-2.5 11.5l.4-2.2a4 4 0 1 1 4.2 0l.4 2.2A6 6 0 0 0 12 6zm0 4.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zm-1.2 4.6-.8 7.2h4l-.8-7.2a2.6 2.6 0 0 1-2.4 0z"/></svg>',
  spotify: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 1.5a10.5 10.5 0 1 0 0 21 10.5 10.5 0 0 0 0-21zm4.8 15.2a.7.7 0 0 1-1 .2c-2.6-1.6-5.9-2-9.8-1.1a.7.7 0 1 1-.3-1.4c4.2-1 7.9-.5 10.8 1.3.3.2.4.6.3 1zm1.3-2.9a.9.9 0 0 1-1.2.3c-3-1.8-7.5-2.4-11-1.3a.9.9 0 0 1-.5-1.7c4-1.2 9-.6 12.4 1.5.4.3.5.8.3 1.2zm.1-3c-3.6-2.1-9.6-2.3-13-1.3a1 1 0 1 1-.6-2.1c4-1.2 10.6-1 14.7 1.5a1 1 0 0 1-1.1 1.9z"/></svg>',
  patreon: '<svg viewBox="0 0 24 24"><circle cx="15" cy="9.5" r="6.5" fill="currentColor"/><rect x="2.5" y="3" width="3.5" height="18" fill="currentColor"/></svg>',
  rss: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 4a16 16 0 0 1 16 16h-3A13 13 0 0 0 4 7zm0 6a10 10 0 0 1 10 10h-3a7 7 0 0 0-7-7zm2 6.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/></svg>',
};
export const platformButtons = (cfg, ids, cls = '') => cfg.platforms.filter((p) => !ids || ids.includes(p.id))
  .map((p) => `<a class="pf ${cls}" style="--pf:${p.colour}" href="${esc(p.url)}" rel="noopener">${PLATFORM_ICONS[p.id] || ''}<span>${esc(p.label)}</span></a>`).join('');

export function epPlatformButtons(cfg, ep, cls = '') {
  const urls = { youtube: ep.youtubeId && `https://www.youtube.com/watch?v=${ep.youtubeId}`,
    apple: ep.appleId && `https://podcasts.apple.com/gb/podcast/id${cfg.appleAppId}?i=${ep.appleId}`,
    spotify: ep.spotifyId && `https://open.spotify.com/episode/${ep.spotifyId}` };
  return cfg.platforms.filter((p) => ['youtube', 'apple', 'spotify', 'patreon'].includes(p.id))
    .map((p) => `<a class="pf ${cls}" style="--pf:${p.colour}" href="${esc(urls[p.id] || p.url)}" rel="noopener">${PLATFORM_ICONS[p.id] || ''}<span>${esc(p.label)}</span></a>`).join('');
}
export const epLinks = (cfg, ep) => [ep.youtubeId && `https://www.youtube.com/watch?v=${ep.youtubeId}`, ep.appleId && `https://podcasts.apple.com/gb/podcast/id${cfg.appleAppId}?i=${ep.appleId}`, ep.spotifyId && `https://open.spotify.com/episode/${ep.spotifyId}`].filter(Boolean);

export const clipNode = (cfg, c, pageUrl) => ({ '@type': 'VideoObject', '@id': `${pageUrl}#v-${c.id}`, name: c.title.replace(/\s*[\u{1F300}-\u{1FAFF}\u2600-\u27BF]+/gu, '').trim(), description: `${c.title} From ${cfg.siteName} with Ed Leigh and Tim Warwood.`,
  thumbnailUrl: `https://i.ytimg.com/vi/${c.id}/hqdefault.jpg`, uploadDate: new Date(c.published).toISOString(), embedUrl: `https://www.youtube.com/embed/${c.id}`, contentUrl: `https://www.youtube.com/watch?v=${c.id}` });

const vidAttrs = (id, short, start) => `data-yt="${id}"${short ? ' data-short' : ''}${start ? ` data-start="${Math.floor(start)}"` : ''}`;
export const clipCard = (c, h) => `<a class="clip${/short/.test(c.kind) ? ' is-short' : ''}${/forecast/.test(c.kind) ? ' is-fc' : ''}" href="https://www.youtube.com/watch?v=${c.id}" rel="noopener" ${vidAttrs(c.id, /short/.test(c.kind))}><span class="clip-img"><img src="${ytThumb(c.id, h)}" alt="" loading="lazy" onerror="this.remove()"><span class="yt-play sm" aria-hidden="true"></span></span><span class="clip-t">${esc(c.title)}</span>${/forecast/.test(c.kind) ? '<span class="tag">Snow forecast</span>' : ''}</a>`;

export function layout(cfg, h, { title, description, path, image, graph = [], body, type = 'website', preview, noindex }) {
  const url = `${cfg.siteUrl}/${path}`;
  return `<!DOCTYPE html>
<html lang="${cfg.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(truncate(description, 158))}">
<link rel="canonical" href="${esc(url)}">
${noindex ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">'}
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${esc(cfg.siteName)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(truncate(description, 200))}">
<meta property="og:url" content="${esc(url)}">
${image ? `<meta property="og:image" content="${esc(image)}"><meta name="twitter:image" content="${esc(image)}">` : ''}
<meta property="og:locale" content="en_GB">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#4E5978">
<link rel="alternate" type="application/rss+xml" title="${esc(cfg.siteName)} podcast feed" href="${esc(cfg.feeds.podcastRss)}">
<link rel="alternate" type="text/plain" title="LLM summary" href="${cfg.siteUrl}/llms.txt">
<link rel="icon" href="${h.root}images/favicon-64.png" type="image/png"><link rel="apple-touch-icon" href="${h.root}images/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap">
<link rel="stylesheet" href="${h.root}assets/site.css">
${ld(graph)}
</head>
<body${preview ? ' data-preview' : ''}>
<a class="skip" href="#main">Skip to content</a>
<header class="nav">
  <a class="brand" href="${h.href('')}"><img src="${h.root}images/logo-inline.png" alt="Ed &amp; Tim's Snow Globe" width="176" height="44"></a>
  <nav aria-label="Main"><a href="${h.href('episodes/')}">Episodes</a><details class="menu"><summary>Features</summary><div class="menu-list">${(cfg.features || []).map((f) => `<a href="${h.href(f.path)}">${esc(f.title)}</a>`).join('')}</div></details><a href="${h.href('snow-forecast/')}">Snow forecast</a><a href="${h.href('about/')}">About</a><a href="${h.href('listen/')}">Listen</a><a class="cta" href="${esc(cfg.patreon.url)}" rel="noopener" aria-label="Join Snow Globe free on Patreon">Join free<span class="wide">&nbsp;on Patreon</span></a></nav>
</header>
<main id="main">
${body}
</main>
${footer(cfg, h)}
<script src="${h.root}assets/site.js" defer></script>
</body>
</html>`;
}

function footer(cfg, h) {
  return `<footer class="foot">
  <div class="foot-in">
    <div><p class="foot-title"><img src="${h.root}images/logo-stacked.png" alt="${esc(cfg.siteName)}" width="170" height="133"></p><p>${esc(cfg.tagline)}. New episode every ${cfg.releaseDay}.</p>
    <p>Send your clips and stories: <a href="mailto:${cfg.contactEmail}">${cfg.contactEmail}</a></p>
    <p><a class="btn sun" href="${esc(cfg.patreon.url)}" rel="noopener">Join free on Patreon</a></p><p><a href="${h.href('members/')}">What members get</a></p></div>
    <div><p class="foot-h">Watch and listen</p><ul>${cfg.platforms.map((p) => `<li><a href="${esc(p.url)}" rel="noopener">${esc(p.label)}</a></li>`).join('')}</ul></div>
    <div><p class="foot-h">Follow</p><ul>${cfg.social.map((s) => `<li><a href="${esc(s.url)}" rel="noopener">${esc(s.label)}</a></li>`).join('')}</ul></div>
    <div><p class="foot-h">With thanks to</p><ul>${cfg.partners.map((p) => `<li><a href="${esc(p.url)}" rel="sponsored noopener">${esc(p.name)}</a> <small>${esc(p.role)}</small></li>`).join('')}</ul></div>
  </div>
  <p class="foot-legal">© ${new Date().getFullYear()} ${esc(cfg.publisher.name)}. Produced by <a href="${cfg.publisher.producerUrl}">${esc(cfg.publisher.producer)}</a>. <a href="${h.href('llms.txt')}">llms.txt</a> · <a href="${h.href('sitemap.xml')}">Sitemap</a></p>
</footer>`;
}

// ---------------------------------------------------------------- Components
function art(ep, podcast, h, cls = '') {
  const src = ep.thumb ? h.root + ep.thumb : ep.youtubeId ? ytThumb(ep.youtubeId, h) : ep.image || podcast.image;
  return `<div class="art ${cls}" aria-hidden="true"><img class="art-g" src="${h.root}images/icon-globe.png" alt=""><span class="art-n${ep.type === 'trailer' ? ' t' : ''}">${ep.type === 'trailer' ? 'Trailer' : ep.number}</span>${src ? `<img class="art-img" src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</div>`;
}

function player(ep, podcast, h) {
  if (ep.youtubeId) {
    return `<a class="yt" href="https://www.youtube.com/watch?v=${ep.youtubeId}" data-id="${ep.youtubeId}" rel="noopener" aria-label="Play ${esc(ep.title)} on YouTube">
      <img src="${ytThumb(ep.youtubeId, h, 'maxresdefault')}" alt="" onerror="if(this.dataset.f){this.remove()}else{this.dataset.f=1;this.src='https://i.ytimg.com/vi/${ep.youtubeId}/hqdefault.jpg'}"><span class="yt-play" aria-hidden="true"></span></a>`;
  }
  return `<div class="yt yt-none">${art(ep, podcast, h, 'art-xl')}<a class="yt-chan" href="https://www.youtube.com/@SnowGlobePodcast/videos" rel="noopener"><span class="yt-play" aria-hidden="true"></span><span>Watch the full episode on YouTube</span></a></div>`;
}

const audio = (ep) => (ep.audio ? `<div class="audio"><p class="lbl">Prefer to listen?</p><audio controls preload="none" src="${esc(ep.audio.url)}"></audio></div>` : '');

function card(ep, podcast, h) {
  return `<article class="card"><a href="${h.href(`episodes/${ep.slug}/`)}">${art(ep, podcast, h)}
    <p class="meta">${epLabel(ep)} · <time datetime="${ep.pubDate.toISOString()}">${fmtDate(ep.pubDate)}</time>${ep.duration ? ` · ${mins(ep.duration)}` : ''}</p>
    <h3>${esc(ep.title)}</h3>${ep.guestNames.length ? `<p class="guests">With ${esc(andList(ep.guestNames))}</p>` : ''}</a></article>`;
}

// Features: recurring segments from content/features.json. Not every feature runs in every show.
const PLAYLIST = (id) => `https://www.youtube.com/playlist?list=${id}`;
const segList = (cfg, h) => `<ol class="segs">${(cfg.features || []).map((f) => { const v = cfg.featureLatest?.[f.key]; return `<li class="seg-${f.key}"><a href="${h.href(f.path)}">
  <span class="seg-logo"><img src="${h.root}images/${f.logo[0]}" alt="" width="${f.logo[1]}" height="${f.logo[2]}" loading="lazy"></span>
  <span class="seg-txt"><h3>${esc(f.title)}</h3><span class="seg-p">${esc(f.text)}</span><span class="seg-link">${f.key === 'forecast' ? 'Every forecast' : 'Watch them all'}</span></span>
  ${v ? `<span class="seg-th"><img src="${ytThumb(v, h)}" alt="" loading="lazy" onerror="this.remove()"></span>` : ''}</a></li>`; }).join('')}</ol>`;

// Ed's Snow Forecast: crystal-ball artwork from the Snow Globe thumbnail maker, background set by content/forecast.json
const fcImg = (cfg, h, cls = 'fc-img') => { const o = cfg.forecast?.outlook || 'snow'; return `<img class="${cls}" src="${h.root}images/forecast/${o}.jpg" srcset="${h.root}images/forecast/${o}-960.jpg 960w, ${h.root}images/forecast/${o}.jpg 1800w" sizes="100vw" width="1800" height="1031" loading="lazy" alt="Ed Leigh staring into a crystal ball in front of a weather chart">`; };
function forecastBand(cfg, h, latest) {
  if (!latest) return '';
  return `<section class="fc-band" aria-labelledby="fc-h">
  <div class="fc-art"><a class="yt auto" href="https://www.youtube.com/watch?v=${latest.id}" rel="noopener" data-id="${latest.id}" data-auto="view" ${vidAttrs(latest.id)} aria-label="Watch ${esc(latest.title)}">
    <img src="${ytThumb(latest.id, h, 'maxresdefault')}" alt="" loading="lazy" onerror="if(this.dataset.f){this.remove()}else{this.dataset.f=1;this.src='https://i.ytimg.com/vi/${latest.id}/hqdefault.jpg'}"><span class="yt-play" aria-hidden="true"></span><span class="muted-tag" aria-hidden="true">Playing muted · tap for sound</span></a></div>
  <div class="fc-txt">
    <img class="fc-title" src="${h.root}images/logo-forecast-title.png" width="720" height="262" alt="Ed's Snow Forecast">
    <h2 id="fc-h" class="sr">Where is it snowing?</h2>
    ${cfg.forecast?.line ? `<p class="lede">${esc(cfg.forecast.line)}</p>` : ''}
    <p class="fc-latest">Latest: ${esc(latest.title)} · ${fmtDate(new Date(latest.published))}</p>
    <div class="pfs"><a class="btn sun" href="https://www.youtube.com/watch?v=${latest.id}" rel="noopener" ${vidAttrs(latest.id)}>Watch with sound</a><a class="btn ghost" href="${h.href('snow-forecast/')}">Every forecast</a></div>
  </div>
</section>`;
}


// ---------------------------------------------------------------- Pages
export function homePage(cfg, h, podcast, people, clips, preview) {
  const eps = podcast.episodes, latest = eps.find((e) => e.type !== 'trailer') || eps[0];
  const hosts = ['ed-leigh', 'tim-warwood'];
  const graph = [seriesNode(cfg, podcast), orgNode(cfg), { '@type': 'WebSite', '@id': `${cfg.siteUrl}/#site`, name: cfg.siteName, url: cfg.siteUrl + '/', inLanguage: cfg.language, publisher: { '@id': `${cfg.siteUrl}/#org` } },
    ...hosts.map((s) => personNode(cfg, s, people[s])), { '@type': 'ItemList', name: 'Latest episodes', itemListElement: eps.slice(0, 10).map((e, i) => ({ '@type': 'ListItem', position: i + 1, url: `${cfg.siteUrl}/episodes/${e.slug}/` })) }];
  const trailer = eps.find((e) => e.type === 'trailer' && e.youtubeId);
  const fc = clips.find((c) => /forecast/.test(c.kind) && !/short/.test(c.kind));
  const body = `
<section class="hero">
  <div class="hero-media">
    ${trailer ? `<a class="yt auto hero-yt" href="https://www.youtube.com/watch?v=${trailer.youtubeId}" rel="noopener" data-id="${trailer.youtubeId}" data-auto="loop" ${vidAttrs(trailer.youtubeId)} aria-label="Watch the Snow Globe trailer">` : '<div class="hero-yt">'}
      <img class="hero-img" src="${h.root}images/cover-hero.jpg" srcset="${h.root}images/cover-hero-1080.jpg 1080w, ${h.root}images/cover-hero.jpg 1920w" sizes="(max-width: 900px) 100vw, 66vw" width="1920" height="1080" alt="Ed Leigh and Tim Warwood on a chairlift at sunset, with the Snow Globe logo" fetchpriority="high">
    ${trailer ? '<span class="muted-tag" aria-hidden="true">Trailer · tap for sound</span></a>' : '</div>'}
  </div>
  <div class="hero-txt">
    <p class="kicker">New episode every ${cfg.releaseDay}</p>
    <h1><span class="sr">Ed &amp; Tim's Snow Globe: </span>The weekly ski and snowboard show</h1>
    <p class="lede">From Ed Leigh and Tim Warwood, the voices of BBC Ski Sunday and the Winter Olympics. News, your clips in the Commentary Booth, the snow forecast and the big interview.</p>
    <div class="pfs hero-cta"><a class="btn sun big" href="${esc(cfg.patreon.url)}" rel="noopener">Join free on Patreon</a>${trailer ? `<a class="btn ghost" href="https://www.youtube.com/watch?v=${trailer.youtubeId}" rel="noopener" ${vidAttrs(trailer.youtubeId)}>Watch the trailer</a>` : ''}</div>
    <div class="pfs small">${platformButtons(cfg, ['youtube', 'apple', 'spotify'])}</div>
  </div>
</section>

<section class="band latest" aria-labelledby="latest-h">
  <div class="latest-in">
    <div class="latest-media">${player(latest, podcast, h)}</div>
    <div class="latest-txt">
      <p class="kicker dark">Latest · ${epLabel(latest)} · ${fmtDate(latest.pubDate)}</p>
      <h2 id="latest-h"><a href="${h.href(`episodes/${latest.slug}/`)}">${esc(latest.title)}</a></h2>
      <p>${esc(latest.summary)}</p>
      <p><a class="btn" href="${h.href(`episodes/${latest.slug}/`)}">Episode notes and transcript</a></p>
      ${audio(latest)}
    </div>
  </div>
</section>

${forecastBand(cfg, h, fc)}

<section class="band" aria-labelledby="eps-h">
  <div class="sec-head"><h2 id="eps-h">More episodes</h2><a href="${h.href('episodes/')}">All episodes</a></div>
  <div class="grid ep-rail">${eps.filter((e) => e !== latest).slice(0, 5).map((e) => card(e, podcast, h)).join('')}</div>
</section>

${clips.length ? `<section class="band clips" aria-labelledby="clips-h"><div class="sec-head"><h2 id="clips-h">Latest clips and forecasts</h2><a href="https://www.youtube.com/@SnowGlobePodcast/shorts" rel="noopener">More on YouTube</a></div>
  <p class="reel-hint">Swipe for more. Tap a clip to watch with sound.</p>
  <div class="reel">${clips.filter((c) => c !== fc).slice(0, 12).map((c) => clipCard(c, h)).join('')}</div></section>` : ''}

<section class="band format" aria-labelledby="fmt-h">
  <h2 id="fmt-h">Features</h2>
  ${segList(cfg, h)}
</section>

${hostsBlock(h, people, 'Your hosts')}

${sendClip(cfg, h)}

${patreonBand(cfg, h)}`;
  return layout(cfg, h, { title: `${cfg.siteName}: the weekly ski and snowboard show and podcast`, description: cfg.description, path: '', image: `${cfg.siteUrl}/images/cover-hero.jpg`, graph, body, preview });
}

const hostsBlock = (h, people, title) => `<section class="hosts" aria-labelledby="hosts-h">
  <img class="hosts-img" src="${h.root}images/commentary-booth.jpg" width="1400" height="822" loading="lazy" alt="Ed Leigh and Tim Warwood in headsets in the commentary booth">
  <div class="hosts-txt"><h2 id="hosts-h">${title}</h2>${['ed-leigh', 'tim-warwood'].map((s) => `<a class="host" href="${h.href(`people/${s}/`)}"><b>${esc(people[s].name)}</b><span>${esc(people[s].bio)}</span></a>`).join('')}</div>
</section>`;

const sendClip = (cfg, h) => `<section class="band send" aria-labelledby="send-h">
  <div><h2 id="send-h">Got a clip? Send it in.</h2><p>Tricks, crashes and stories from the slopes could end up in the Commentary Booth. Email <a href="mailto:${cfg.contactEmail}">${cfg.contactEmail}</a>.</p></div>
  <div class="pfs"><a class="btn dark" href="mailto:${cfg.contactEmail}">Send us your clip</a></div>
</section>`;

// Patreon. snowglobe.world is the address said on the show for joining, so joining is never more than a click away.
const patreonBand = (cfg, h, { top = false } = {}) => `<section class="pat${top ? ' pat-top' : ''}" aria-labelledby="pat-h">
  <div class="pat-txt">
    <p class="kicker dark">Free to join</p>
    <${top ? 'h1' : 'h2'} id="pat-h">Join Snow Globe on Patreon</${top ? 'h1' : 'h2'}>
    <p class="lede">${esc(cfg.patreon.pitch)}</p>
    <ul class="pat-list">${cfg.patreon.benefits.map((b) => `<li>${esc(b.title)}</li>`).join('')}</ul>
    <p class="pat-cta"><a class="btn dark big" href="${esc(cfg.patreon.url)}" rel="noopener">Join free on Patreon</a>${top ? '' : `<a class="pat-more" href="${h.href('members/')}">What members get</a>`}</p>
  </div>
  <img class="pat-ed" src="${h.root}images/ed-join.webp" width="636" height="900" alt="Ed Leigh pointing both thumbs at himself" loading="lazy">
</section>`;
const benefitList = (cfg) => `<ul class="perks">${cfg.patreon.benefits.map((b, i) => `<li><span class="perk-n">${i + 1}</span><h3>${esc(b.title)}</h3><p>${esc(b.text)}</p></li>`).join('')}</ul>`;


export function membersPage(cfg, h, preview) {
  const url = `${cfg.siteUrl}/members/`;
  const p = cfg.patreon;
  const faq = [
    ['How much does it cost?', p.tiers.length ? 'There is a free membership, plus the levels listed on this page.' : 'Nothing. Snow Globe membership on Patreon is free.'],
    ['What do members get?', p.benefits.map((b, i) => (i ? b.title[0].toLowerCase() + b.title.slice(1) : b.title).replace(/snow globers/i, 'Snow Globers')).join(', ').replace(/, ([^,]*)$/, ' and $1') + '.'],
    ['How do I join?', `Go to snowglobe.world and press Join, or go straight to ${p.url.replace(/^https?:\/\/(www\.)?/, '')}. You need a free Patreon account.`],
    ['Where is the show itself?', `A new episode comes out every ${cfg.releaseDay} on YouTube, Apple Podcasts, Spotify and Patreon.`],
  ];
  const graph = [{ '@type': 'WebPage', '@id': url, url, name: `Join Snow Globe on Patreon | ${cfg.siteName}`, description: p.pitch, about: { '@id': `${cfg.siteUrl}/#series` } },
    { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    crumbs(cfg, [['Home', ''], ['Members', 'members/']])];
  const body = `${patreonBand(cfg, h, { top: true })}
<section class="band members"><h2>What members get</h2>${benefitList(cfg)}</section>
${p.tiers.length ? `<section class="band"><h2>Membership levels</h2><div class="tiers">${p.tiers.map((t) => `<div class="tier"><h3>${esc(t.name)}</h3><p class="price">${esc(t.price)}</p><ul>${t.benefits.map((b) => `<li>${esc(b)}</li>`).join('')}</ul><a class="btn sun" href="${esc(t.url || p.url)}" rel="noopener">Join</a></div>`).join('')}</div></section>` : ''}
<section class="band faq"><h2>Questions</h2>${faq.map(([q, a]) => `<details open><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</section>`;
  return layout(cfg, h, { title: `Join Snow Globe on Patreon | ${cfg.siteName}`, description: `Free membership: ${p.pitch.replace(/^Sign up to get /, '')}`, path: 'members/', image: `${cfg.siteUrl}/images/cover-hero.jpg`, graph, body, preview });
}

export function episodesPage(cfg, h, podcast, preview) {
  const eps = podcast.episodes;
  const graph = [{ '@type': 'CollectionPage', name: 'All episodes', url: `${cfg.siteUrl}/episodes/`, isPartOf: { '@id': `${cfg.siteUrl}/#series` } }, seriesNode(cfg, podcast), crumbs(cfg, [['Home', ''], ['Episodes', 'episodes/']])];
  const body = `<section class="band page-head"><h1>All episodes</h1><p class="lede">Every episode of Ed &amp; Tim's Snow Globe, newest first. A new show lands every ${cfg.releaseDay} on YouTube and in every podcast app.</p></section>
  <section class="band"><div class="grid">${eps.map((e) => card(e, podcast, h)).join('')}</div></section>`;
  return layout(cfg, h, { title: `All episodes | ${cfg.siteName}`, description: `Every episode of ${cfg.siteName}, the weekly ski and snowboard podcast from Ed Leigh and Tim Warwood, with notes, guests and full transcripts.`, path: 'episodes/', image: `${cfg.siteUrl}/images/cover-hero.jpg`, graph, body, preview });
}

export function episodeFaq(cfg, ep, people) {
  const name = `${cfg.siteName} ${ep.type === 'trailer' ? 'trailer' : `episode ${ep.number}`}`;
  const faq = [{ q: `What is ${name} about?`, a: ep.summary }];
  if (ep.guests.length) faq.push({ q: `Who is the guest on ${name}?`, a: ep.guests.map((g) => `${people[g].name}, ${people[g].jobTitle.toLowerCase()}`).join('; ') + '.' });
  faq.push({ q: `When was ${name} released?`, a: `${fmtDate(ep.pubDate)}. New episodes of Snow Globe come out every ${cfg.releaseDay}.` });
  faq.push({ q: `Where can I watch or listen to ${name}?`, a: `Watch the full video on YouTube, or listen on Apple Podcasts, Spotify, the free Snow Globe Patreon or any podcast app.` });
  return faq.concat(ep.faq || []);
}

export function episodePage(cfg, h, ep, podcast, people, nav, preview) {
  const url = `${cfg.siteUrl}/episodes/${ep.slug}/`;
  const hostRefs = ['ed-leigh', 'tim-warwood'].map((s) => ({ '@id': `${cfg.siteUrl}/people/${s}/#person` }));
  const faq = episodeFaq(cfg, ep, people);
  const image = ep.youtubeId ? `https://i.ytimg.com/vi/${ep.youtubeId}/maxresdefault.jpg` : ep.thumb ? `${cfg.siteUrl}/${ep.thumb}` : ep.image || podcast.image;
  const episodeNode = {
    '@type': 'PodcastEpisode', '@id': `${url}#episode`, url, name: ep.title, description: ep.summary, datePublished: ep.pubDate.toISOString(),
    ...(ep.number ? { episodeNumber: ep.number } : {}), ...(ep.duration ? { timeRequired: isoDur(ep.duration) } : {}), inLanguage: cfg.language, image,
    partOfSeries: { '@id': `${cfg.siteUrl}/#series` }, actor: hostRefs, ...(ep.guests.length ? { contributor: ep.guests.map((g) => ({ '@id': `${cfg.siteUrl}/people/${g}/#person` })) } : {}),
    ...(ep.topics?.length ? { keywords: ep.topics.join(', ') } : {}),
    ...(ep.takeaways?.length ? { abstract: ep.takeaways.join(' ') } : {}),
    ...(ep.audio ? { associatedMedia: { '@type': 'AudioObject', contentUrl: ep.audio.url, encodingFormat: ep.audio.type, ...(ep.duration ? { duration: isoDur(ep.duration) } : {}) } } : {}),
    ...(ep.youtubeId ? { video: { '@id': `${url}#video` } } : {}),
    ...(epLinks(cfg, ep).length ? { sameAs: epLinks(cfg, ep) } : {}),
    ...(ep.mentioned?.length ? { mentions: ep.mentioned.map((n) => ({ '@type': 'Person', name: n })) } : {}),
    ...(ep.sponsors?.length ? { sponsor: ep.sponsors.map((n) => ({ '@type': 'Organization', name: n })) } : {}),
  };
  const graph = [episodeNode, seriesNode(cfg, podcast), crumbs(cfg, [['Home', ''], ['Episodes', 'episodes/'], [ep.title, `episodes/${ep.slug}/`]]), faqNode(faq),
    ...ep.guests.map((g) => personNode(cfg, g, people[g]))];
  if (ep.youtubeId) graph.push({ '@type': 'VideoObject', '@id': `${url}#video`, name: `${ep.title} | ${cfg.siteName}`, description: ep.summary,
    thumbnailUrl: [`https://i.ytimg.com/vi/${ep.youtubeId}/maxresdefault.jpg`, `https://i.ytimg.com/vi/${ep.youtubeId}/hqdefault.jpg`],
    uploadDate: (ep.youtube?.published || ep.pubDate).toISOString(), embedUrl: `https://www.youtube.com/embed/${ep.youtubeId}`, contentUrl: `https://www.youtube.com/watch?v=${ep.youtubeId}`,
    ...(ep.chapters?.length ? { hasPart: ep.chapters.map((c, i) => ({ '@type': 'Clip', name: c.title, startOffset: c.seconds, ...(ep.chapters[i + 1] ? { endOffset: ep.chapters[i + 1].seconds } : {}), url: `https://www.youtube.com/watch?v=${ep.youtubeId}&t=${c.seconds}s` })) } : {}) });

  for (const c of ep.clips || []) graph.push(clipNode(cfg, c, url));
  const notes = cleanNotes(ep.descriptionHtml);
  const body = `
<nav class="crumbs band-x" aria-label="Breadcrumb"><a href="${h.href('')}">Home</a> / <a href="${h.href('episodes/')}">Episodes</a> / <span>${epLabel(ep)}</span></nav>
<article class="ep">
  <header class="ep-head band-x"><div class="ep-top"><div>
    <p class="kicker dark">${epLabel(ep)} · <time datetime="${ep.pubDate.toISOString()}">${fmtDate(ep.pubDate)}</time>${ep.duration ? ` · ${mins(ep.duration)}` : ''}</p>
    <h1>${esc(ep.title)}</h1>
    <p class="summary">${esc(ep.summary)}</p>
      </div></div>
  </header>
  <div class="ep-media band-x">${player(ep, podcast, h)}${audio(ep)}
    <div class="pfs sm">${epPlatformButtons(cfg, ep, 'sm')}</div>
    <p class="follow">Enjoying the show? <a href="${esc(cfg.platforms.find((p) => p.id === 'apple').url)}" rel="noopener">Follow Snow Globe on Apple Podcasts</a> so the next episode downloads itself.</p>
  </div>
  <div class="ep-body band-x">
    <div class="ep-main">
      ${ep.topics?.length ? `<ul class="tags" aria-label="Topics">${ep.topics.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      ${ep.takeaways?.length ? `<section><h2>Key takeaways</h2><ul class="topics">${ep.takeaways.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>` : ''}
      ${ep.quotes?.length ? `<section class="quotes">${ep.quotes.map((q) => `<blockquote><p>${esc(q.text)}</p><footer>${esc(q.speaker)} · <button type="button" data-t="${q.seconds}">${stamp(q.seconds)}</button></footer></blockquote>`).join('')}</section>` : ''}
      ${ep.chapters?.length ? `<section><h2>Chapters</h2><ol class="chapters">${ep.chapters.map((c) => `<li><button type="button" data-t="${c.seconds}">${stamp(c.seconds)}</button> ${esc(c.title)}</li>`).join('')}</ol></section>` : ''}
      ${ep.clips?.length ? `<section class="ep-clips"><h2>Clips from this episode</h2><div class="clip-grid">${ep.clips.map((c) => clipCard(c, h)).join('')}</div></section>` : ''}
      ${notes.trim() ? `<section class="notes"><h2>Show notes</h2>${notes}</section>` : ''}
      <section class="faq"><h2>Questions about this episode</h2>${faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</section>
      <section class="transcript" id="transcript"><h2>Transcript</h2>
        ${ep.transcript ? `<details${ep.transcript.length < 40 ? ' open' : ''}><summary>Read the full transcript (${ep.transcriptWords.toLocaleString('en-GB')} words)</summary>
        <p class="note">${ep.transcriptSource === 'podcastrex' ? 'Machine transcript from Podcast Rex, with speakers identified where possible' : 'Transcribed automatically by Buzzsprout'}, so expect the odd slip. Select a time to jump the audio there.</p>
        <div class="tx">${ep.transcript.map((p) => `<p id="t${Math.floor(p.start)}"><button type="button" data-t="${Math.floor(p.start)}">${stamp(p.start)}</button>${p.speaker ? `<b>${esc(p.speaker)}</b> ` : ''}${esc(p.text)}</p>`).join('')}</div></details>`
        : '<p class="note">The transcript appears here automatically once Buzzsprout has finished transcribing the episode.</p>'}
      </section>
    </div>
    <aside class="ep-side">
      ${ep.guests.length ? `<h2>On this episode</h2>${ep.guests.map((g) => `<a class="guest" href="${h.href(`people/${g}/`)}"><b>${esc(people[g].name)}</b><span>${esc(people[g].jobTitle)}</span></a>`).join('')}` : ''}
      <h2>Hosts</h2>${['ed-leigh', 'tim-warwood'].map((s) => `<a class="guest" href="${h.href(`people/${s}/`)}"><b>${people[s].name}</b><span>${people[s].jobTitle}</span></a>`).join('')}
      ${ep.mentioned?.length ? `<h2>Also mentioned</h2><p class="mentions">${ep.mentioned.map(esc).join(', ')}</p>` : ''}
      ${ep.sponsors?.length ? `<h2>Supported by</h2><p class="mentions">${ep.sponsors.map((n) => { const p = cfg.partners.find((x) => x.name === n); return p ? `<a href="${esc(p.url)}" rel="sponsored noopener">${esc(n)}</a>` : esc(n); }).join(', ')}</p>` : ''}
      <h2>Send us a clip</h2><p>Your tricks, crashes and stories could make the Commentary Booth: <a href="mailto:${cfg.contactEmail}">${cfg.contactEmail}</a></p>
    </aside>
  </div>
  <nav class="pager band-x" aria-label="More episodes">
    ${nav.newer ? `<a href="${h.href(`episodes/${nav.newer.slug}/`)}"><small>Newer</small>${esc(nav.newer.title)}</a>` : '<span></span>'}
    ${nav.older ? `<a class="older" href="${h.href(`episodes/${nav.older.slug}/`)}"><small>Older</small>${esc(nav.older.title)}</a>` : '<span></span>'}
  </nav>
</article>`;
  const guestBit = ep.guestNames.length ? ` with ${andList(ep.guestNames)}` : '';
  return layout(cfg, h, { title: `${ep.title} | ${cfg.shortName} ${ep.number ? 'Ep ' + ep.number : 'Trailer'}`, description: ep.summary || `${epLabel(ep)} of ${cfg.siteName}${guestBit}.`, path: `episodes/${ep.slug}/`, image, graph, body, type: 'article', preview });
}

export function personPage(cfg, h, slug, p, eps, podcast, preview) {
  const url = `${cfg.siteUrl}/people/${slug}/`;
  const isHost = p.role === 'host';
  const graph = [personNode(cfg, slug, p, { subjectOf: eps.map((e) => ({ '@id': `${cfg.siteUrl}/episodes/${e.slug}/#episode` })), ...(isHost ? { worksFor: { '@id': `${cfg.siteUrl}/#org` } } : {}) }),
    { '@type': 'ProfilePage', url, mainEntity: { '@id': `${url}#person` } }, crumbs(cfg, [['Home', ''], [p.name, `people/${slug}/`]])];
  const body = `<section class="band page-head"><p class="kicker">${isHost ? 'Host' : 'Guest'} · ${esc(p.jobTitle)}</p><h1>${esc(p.name)}${isHost ? '' : ' on Snow Globe'}</h1><p class="lede">${esc(p.bio)}</p>
  ${p.sameAs?.length ? `<p class="same">${p.sameAs.map((u) => `<a href="${esc(u)}" rel="noopener">${esc(new URL(u).hostname.replace('www.', ''))}</a>`).join(' · ')}</p>` : ''}</section>
  <section class="band"><h2>${isHost ? 'Every episode' : `Episodes with ${esc(p.name.split(' (')[0])}`}</h2><div class="grid">${eps.map((e) => card(e, podcast, h)).join('')}</div></section>`;
  return layout(cfg, h, { title: `${p.name}${isHost ? `, host of ${cfg.siteName}` : ` interview | ${cfg.siteName}`}`, description: p.bio, path: `people/${slug}/`, image: `${cfg.siteUrl}/images/${isHost ? 'commentary-booth' : 'cover-hero'}.jpg`, graph, body, type: 'profile', preview });
}

export const SHOW_FAQ = (cfg) => [
  { q: 'What is Snow Globe?', a: cfg.description },
  { q: 'Who hosts Snow Globe?', a: 'Ed Leigh and Tim Warwood, who presented BBC Ski Sunday and commentate on snowboard and freeski at the Winter Olympics.' },
  { q: 'When do new episodes come out?', a: `Every ${cfg.releaseDay}, on YouTube and in every podcast app at the same time.` },
  { q: 'Where can I watch or listen?', a: 'The full video is on YouTube. The podcast is on Apple Podcasts, Spotify, iHeart and every other podcast app, and on the free Snow Globe Patreon.' },
  { q: 'Is the Snow Globe Patreon free?', a: 'Yes. Joining the free tier gets you behind-the-scenes clips, extended interviews, snow forecasts by email and tickets to Snow Globe events.' },
  { q: 'How do I get my clip on the show?', a: `Email it to ${cfg.contactEmail}. The best tricks, crashes and stories go into the Commentary Booth.` },
];

export function aboutPage(cfg, h, podcast, people, guests, preview) {
  const faq = SHOW_FAQ(cfg);
  const graph = [{ '@type': 'AboutPage', url: `${cfg.siteUrl}/about/`, about: { '@id': `${cfg.siteUrl}/#series` } }, seriesNode(cfg, podcast), orgNode(cfg), faqNode(faq),
    ...['ed-leigh', 'tim-warwood'].map((s) => personNode(cfg, s, people[s])), crumbs(cfg, [['Home', ''], ['About', 'about/']])];
  const body = `<section class="band page-head"><h1>About Snow Globe</h1><p class="lede">${esc(cfg.description)}</p></section>
  <section class="band format"><h2>Features</h2>${segList(cfg, h)}</section>
  ${hostsBlock(h, people, 'The hosts')}
  <section class="band"><h2>Guests so far</h2><ul class="guest-list">${guests.map(([s, p]) => `<li><a href="${h.href(`people/${s}/`)}"><b>${esc(p.name)}</b> ${esc(p.jobTitle)}</a></li>`).join('')}</ul></section>
  <section class="band faq"><h2>Frequently asked questions</h2>${faq.map((f) => `<details open><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</section>
  <section class="band"><h2>Partners</h2><ul class="guest-list">${cfg.partners.map((p) => `<li><a href="${esc(p.url)}" rel="sponsored noopener"><b>${esc(p.name)}</b> ${esc(p.role)}</a></li>`).join('')}</ul>
  <p>Snow Globe is made by ${esc(cfg.publisher.name)} and produced by <a href="${cfg.publisher.producerUrl}">${esc(cfg.publisher.producer)}</a>. Press and partnership enquiries: <a href="mailto:${cfg.contactEmail}">${cfg.contactEmail}</a></p></section>
  ${sendClip(cfg, h)}
${patreonBand(cfg, h)}`;
  return layout(cfg, h, { title: `About ${cfg.siteName} | Ed Leigh and Tim Warwood's ski and snowboard show`, description: cfg.description, path: 'about/', image: `${cfg.siteUrl}/images/cover-hero.jpg`, graph, body, preview });
}

export function listenPage(cfg, h, podcast, preview) {
  const graph = [seriesNode(cfg, podcast), crumbs(cfg, [['Home', ''], ['Listen', 'listen/']])];
  const body = `<section class="band page-head"><h1>Watch and listen</h1><p class="lede">Snow Globe comes out every ${cfg.releaseDay}. Watch the full show on YouTube, ideally on the big screen, or follow the podcast in your app of choice so each new episode arrives automatically.</p></section>
  <section class="band"><div class="pfs big">${platformButtons(cfg, null, 'big')}</div>
  <p class="note">Short links to say on air: ${cfg.platforms.map((p) => `<code>${cfg.siteUrl.replace('https://', '')}${p.short}</code>`).join(' · ')}</p></section>`;
  return layout(cfg, h, { title: `Watch and listen | ${cfg.siteName}`, description: `Where to watch and listen to ${cfg.siteName}: YouTube, Apple Podcasts, Spotify, Patreon and RSS.`, path: 'listen/', image: `${cfg.siteUrl}/images/cover-hero.jpg`, graph, body, preview });
}

export function forecastPage(cfg, h, podcast, allForecasts, moments, preview) {
  const forecasts = allForecasts.filter((c) => !/short/.test(c.kind)); // 16:9 forecasts only; the vertical ones live in the clips
  const url = `${cfg.siteUrl}/snow-forecast/`;
  const [latest, ...rest] = forecasts; // newest first
  const faq = [
    { q: 'Where does the Snow Globe snow forecast come from?', a: `Ed Leigh presents it every week in the show, using data from Snow-Forecast.com, then it goes out as a stand-alone video on YouTube and social.` },
    { q: 'How often is the snow forecast updated?', a: `Every week. The full forecast is in each ${cfg.releaseDay} episode, with shorter updates on YouTube Shorts during the week.` },
    { q: 'Which resorts and regions does it cover?', a: 'Wherever the snow is: recent forecasts have covered the Alps, Scotland, Japan, North America and New Zealand, plus the big picture such as El Niño.' },
  ];
  const graph = [{ '@type': 'CollectionPage', '@id': url, name: 'Snow Globe snow forecast', url, isPartOf: { '@id': `${cfg.siteUrl}/#series` }, about: 'Snow forecasts for ski resorts', author: { '@id': `${cfg.siteUrl}/people/ed-leigh/#person` },
    ...(latest ? { dateModified: new Date(latest.published).toISOString() } : {}), hasPart: forecasts.map((c) => ({ '@id': `${url}#v-${c.id}` })) },
    ...forecasts.map((c) => clipNode(cfg, c, url)), faqNode(faq), crumbs(cfg, [['Home', ''], ['Snow forecast', 'snow-forecast/']])];
  const body = `<section class="fc-hero">${fcImg(cfg, h)}<img class="fc-logo" src="${h.root}images/logo-forecast.png" width="720" height="426" alt="Ed's Snow Forecast"></section>
  <section class="band fc-intro"><div class="fc-intro-in">
    <div><p class="kicker dark">Updated every week</p><h1>The Snow Globe snow forecast</h1>
    <p class="lede">Where is it snowing, and where should you go? Every week Ed Leigh reads the charts with data from Snow-Forecast.com, from the Alps and Scotland to Japan and North America.</p>
    ${cfg.forecast?.line ? `<p class="fc-now"><b>This week:</b> ${esc(cfg.forecast.line)}</p>` : ''}</div>
    ${latest ? `<div><a class="yt is-fc${/short/.test(latest.kind) ? ' yt-short' : ''}" href="https://www.youtube.com/watch?v=${latest.id}" data-id="${latest.id}" rel="noopener"><img src="${ytThumb(latest.id, h)}" alt="" onerror="this.remove()"><span class="yt-play" aria-hidden="true"></span></a>
      <p class="fc-latest"><b>Latest forecast, ${fmtDate(new Date(latest.published))}:</b> ${esc(latest.title)}${latest.episodeSlug ? `. <a href="${h.href(`episodes/${latest.episodeSlug}/`)}">From this episode</a>` : ''}</p></div>` : ''}
  </div></section>
  <section class="band fc-list-band"><h2>Previous forecasts</h2><ol class="fc-list">${rest.map((c) => `<li><a href="https://www.youtube.com/watch?v=${c.id}" rel="noopener" ${vidAttrs(c.id)}>
    <time datetime="${c.published}"><b>${new Date(c.published).toLocaleDateString('en-GB', { day: 'numeric', timeZone: 'Europe/London' })}</b>${new Date(c.published).toLocaleDateString('en-GB', { month: 'short', timeZone: 'Europe/London' })}</time>
    <span class="fc-t">${esc(c.title.replace(/\s*[|:-]\s*ed'?s snow forecast.*$/i, '').replace(/\s*#\S+/g, ''))}</span>
    <span class="fc-th${/short/.test(c.kind) ? ' is-short' : ''}"><img src="${ytThumb(c.id, h)}" alt="" loading="lazy" onerror="this.remove()"></span></a></li>`).join('')}</ol></section>
  ${moments.length ? `<section class="band moments-band"><h2>The forecast in the full episodes</h2>${momentList(h, podcast, moments)}</section>` : ''}
  <section class="band faq"><h2>About the forecast</h2>${faq.map((f) => `<details open><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</section>`;
  return layout(cfg, h, { title: `Snow forecast for ski resorts, updated weekly | ${cfg.siteName}`, description: 'The weekly Snow Globe snow forecast from Ed Leigh, with data from Snow-Forecast.com: where it is snowing now and where to ski or ride this weekend.', path: 'snow-forecast/', image: latest ? `https://i.ytimg.com/vi/${latest.id}/hqdefault.jpg` : podcast.image, graph, body, preview });
}

// Feature pages: one per recurring segment. Videos come from the feature's YouTube playlist feed;
// 'moments' are the matching chapters in the full episodes (from the Atlas chapters).
const momentList = (h, podcast, moments) => `<ol class="moments">${moments.map(({ ep, ch }) => `<li>
  <a class="m-art" href="${h.href(`episodes/${ep.slug}/`)}" tabindex="-1" aria-hidden="true">${art(ep, podcast, h)}</a>
  <div><p class="meta">${epLabel(ep)} · ${fmtDate(ep.pubDate)}</p>
  <h3><a href="${h.href(`episodes/${ep.slug}/`)}">${esc(ch.title)}</a></h3>
  ${ep.youtubeId ? `<a class="m-play" href="https://www.youtube.com/watch?v=${ep.youtubeId}&amp;t=${Math.floor(ch.seconds)}s" rel="noopener" ${vidAttrs(ep.youtubeId, false, ch.seconds)}>Watch from ${stamp(ch.seconds)}</a>` : ''}</div></li>`).join('')}</ol>`;

const featureHead = (h, f, extra = '') => `<section class="feat-head seg-${f.key}">
  <h1><img src="${h.root}images/${f.logo[0]}" width="${f.logo[1]}" height="${f.logo[2]}" alt="${esc(f.title)}"></h1>
  <div class="feat-txt"><p class="lede">${esc(f.text)}</p>${f.extra ? `<p>${esc(f.extra)}</p>` : ''}${extra}
  ${f.playlist ? `<p><a class="btn sun" href="${PLAYLIST(f.playlist)}" rel="noopener">Watch the playlist on YouTube</a></p>` : ''}</div>
</section>`;

export function featurePage(cfg, h, f, videos, moments, podcast, preview) {
  const url = `${cfg.siteUrl}/${f.path}`;
  const graph = [{ '@type': 'CollectionPage', '@id': url, name: `${f.title} | ${cfg.siteName}`, url, description: f.text, isPartOf: { '@id': `${cfg.siteUrl}/#series` },
    ...(videos[0] ? { dateModified: new Date(videos[0].published).toISOString() } : {}), hasPart: videos.map((c) => ({ '@id': `${url}#v-${c.id}` })) },
    ...videos.map((c) => clipNode(cfg, c, url)), crumbs(cfg, [['Home', ''], [f.title, f.path]])];
  const cold = f.chapters === 'first';
  const body = `${featureHead(h, f)}
  ${videos.length ? `<section class="band"><h2>Latest</h2><div class="clip-grid">${videos.map((c) => clipCard(c, h)).join('')}</div></section>` : ''}
  ${moments.length ? `<section class="band moments-band"><h2>${cold ? 'How each show opened' : `${esc(f.title)} in the full episodes`}</h2>${momentList(h, podcast, moments)}</section>` : ''}
  <section class="band feat-more"><h2>More features</h2>${segList({ features: cfg.features.filter((x) => x.key !== f.key) }, h)}</section>`;
  return layout(cfg, h, { title: `${f.title} | ${cfg.siteName}`, description: `${f.text} From ${cfg.siteName} with Ed Leigh and Tim Warwood.`, path: f.path,
    image: videos[0] ? `https://i.ytimg.com/vi/${videos[0].id}/hqdefault.jpg` : `${cfg.siteUrl}/images/cover-hero.jpg`, graph, body, preview });
}

export function notFoundPage(cfg, h, podcast, preview) {
  return layout(cfg, h, { title: `Page not found | ${cfg.siteName}`, description: 'Page not found', path: '404.html', graph: [], noindex: true, preview,
    body: `<section class="band page-head"><h1>Lost in the white-out</h1><p class="lede">That page isn't here. Try the <a href="${h.href('episodes/')}">episode list</a> or go back to the <a href="${h.href('')}">home page</a>.</p></section>` });
}

// ---------------------------------------------------------------- Machine-readable
export function episodeMarkdown(cfg, ep, people) {
  const lines = [`# ${ep.title}`, '', `${cfg.siteName}, ${epLabel(ep)}. Released ${fmtDate(ep.pubDate)}${ep.duration ? `, ${mins(ep.duration)}` : ''}. Hosts: Ed Leigh and Tim Warwood.`, '', `URL: ${cfg.siteUrl}/episodes/${ep.slug}/`, '', '## Summary', '', ep.summary, ''];
  if (ep.guests.length) lines.push('## Guests', '', ...ep.guests.map((g) => `- ${people[g].name}: ${people[g].bio}`), '');
  if (ep.takeaways?.length) lines.push('## Key takeaways', '', ...ep.takeaways.map((t) => `- ${t}`), '');
  if (ep.chapters?.length) lines.push('## Chapters', '', ...ep.chapters.map((c) => `- ${stamp(c.seconds)} ${c.title}`), '');
  if (ep.topics?.length) lines.push('## Topics', '', ...ep.topics.map((t) => `- ${t}`), '');
  if (ep.clips?.length) lines.push('## Clips', '', ...ep.clips.map((c) => `- [${c.title}](https://www.youtube.com/watch?v=${c.id})`), '');
  lines.push('## Watch and listen', '', ...(ep.youtubeId ? [`- YouTube: https://www.youtube.com/watch?v=${ep.youtubeId}`] : []), ...(ep.audio ? [`- Audio: ${ep.audio.url}`] : []), ...cfg.platforms.map((p) => `- ${p.label}: ${p.url}`), '');
  const notes = htmlToText(ep.descriptionHtml);
  if (notes) lines.push('## Show notes', '', notes, '');
  if (ep.transcript) lines.push('## Transcript (automatic)', '', ...ep.transcript.map((p) => `[${stamp(p.start)}] ${p.speaker ? p.speaker + ': ' : ''}${p.text}`), '');
  return lines.join('\n');
}

export function llmsTxt(cfg, podcast, people, full, mdFor) {
  const eps = podcast.episodes;
  const out = [`# ${cfg.siteName}`, '', `> ${cfg.description}`, '',
    `Hosts: Ed Leigh and Tim Warwood. Released every ${cfg.releaseDay} on YouTube and as a podcast. Publisher: ${cfg.publisher.name}, produced by ${cfg.publisher.producer}. Language: British English. Contact: ${cfg.contactEmail}.`, '',
    '## Episodes', '', ...eps.map((e) => `- [${epLabel(e)}: ${e.title}](${cfg.siteUrl}/episodes/${e.slug}/index.md): ${fmtDate(e.pubDate)}. ${e.summary}`), '',
    '## People', '', ...Object.entries(people).filter(([k]) => !k.startsWith('_')).map(([s, p]) => `- [${p.name}](${cfg.siteUrl}/people/${s}/): ${p.jobTitle}`), '',
    '## Watch and listen', '', ...cfg.platforms.map((p) => `- [${p.label}](${p.url})`), '',
    '## Optional', '', `- [About the show](${cfg.siteUrl}/about/)`, `- [Weekly snow forecast videos](${cfg.siteUrl}/snow-forecast/)`, `- [Full text of every episode, with transcripts](${cfg.siteUrl}/llms-full.txt)`, ''];
  if (!full) return out.join('\n');
  return [out.join('\n'), '---', '', ...eps.map((e) => mdFor(e) + '\n---\n')].join('\n');
}

export function sitemap(cfg, urls) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${cfg.siteUrl}/${u.path}</loc><lastmod>${u.lastmod.toISOString().slice(0, 10)}</lastmod></url>`).join('\n')}\n</urlset>\n`;
}

export function robots(cfg) {
  const ai = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Bingbot', 'CCBot'];
  return `# Snow Globe welcomes search engines and AI answer engines.\nUser-agent: *\nAllow: /\n\n${ai.map((b) => `User-agent: ${b}\nAllow: /`).join('\n\n')}\n\nSitemap: ${cfg.siteUrl}/sitemap.xml\n`;
}
