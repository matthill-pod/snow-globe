#!/usr/bin/env node
// Builds the Snow Globe site into ./dist (or ./preview with --preview).
//   node scripts/build.mjs              live build: fetches the Buzzsprout feed, YouTube feed and transcripts
//   node scripts/build.mjs --fixtures   offline build from ./fixtures (for testing)
//   node scripts/build.mjs --preview    adds index.html to links so the site browses as plain files
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadPodcast, loadYouTube, loadPlaylist, matchVideos, loadTranscript, loadChapters, slugify, toSeconds } from '../src/data.mjs';
import * as R from '../src/render.mjs';

const args = new Set(process.argv.slice(2));
const opts = { fixtures: args.has('--fixtures'), preview: args.has('--preview') };
const OUT = opts.preview ? 'preview' : 'dist';
const readJson = async (f, fallback = {}) => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch { return fallback; } };

const cfg = await readJson('site.config.json');
const people = await readJson('content/people.json');
const editorial = await readJson('content/episodes.json');
const glossary = await readJson('content/glossary.json');
const slate = await readJson('content/slate.json', { episodes: {}, channelClips: [] });
const slugLock = await readJson('content/slugs.lock.json');
const names = await readJson('content/names.json', { fix: {}, drop: [] });
cfg.patreon = await readJson('content/patreon.json', null);
cfg.features = (await readJson('content/features.json', { features: [] })).features;
cfg.forecast = await readJson('content/forecast.json', { outlook: 'snow' });
if (!['snow', 'sun', 'rain', 'clear'].includes(cfg.forecast.outlook)) cfg.forecast.outlook = 'snow';
const fixName = (n) => names.fix?.[n] || n;
delete people._help;

const SPONSOR_NAMES = { 'Mountain Hardware': 'Mountain Hardwear', 'Snow Forecast': 'Snow-Forecast.com', 'snow-forecast.com': 'Snow-Forecast.com', Intersport: 'Intersport Rent', 'Snowboard Asylum': 'The Snowboard Asylum', TSA: 'The Snowboard Asylum' };
const HOSTS = new Set(['ed-leigh', 'tim-warwood']);

// 1. Sources ---------------------------------------------------------------
const podcast = await loadPodcast(cfg, opts);
const videos = await loadYouTube(cfg, opts);
console.log(`feed: ${podcast.episodes.length} episodes · youtube feed: ${videos.length} videos · slate: ${Object.keys(slate.episodes).length} episodes`);

// 2. Merge the layers onto each feed episode --------------------------------
for (const ep of podcast.episodes) {
  const ed = editorial[ep.type === 'trailer' ? 'trailer' : String(ep.number)] || {};
  const sl = slate.episodes[ep.guid] || {};
  ep.slug = slugLock[ep.guid] || (ep.type === 'trailer' ? 'trailer' : `${ep.number}-${slugify(ep.title)}`);
  slugLock[ep.guid] = ep.slug; // URLs never change once published, even if the title is edited later
  ep.summary = ed.summary || firstSentences(ep.descriptionHtml);
  ep.youtubeId = ed.youtubeId || sl.youtubeId || null;
  ep.appleId = sl.applePodcastsEpisodeId || null;
  ep.spotifyId = sl.spotifyEpisodeId || null;
  ep.thumb = ed.thumb || null; // optional 16:9 override in public/; otherwise the YouTube thumbnail is used
  ep.topics = ed.topics || [];
  ep.takeaways = ed.takeaways || [];
  ep.faq = ed.faq || [];
  ep.chapters = (ed.chapters || []).map((c) => ({ seconds: toSeconds(c.t), title: c.title }));
  ep.quotes = (ed.quotes || []).map((q) => ({ ...q, seconds: toSeconds(q.t) }));
  ep.sponsors = [...new Set((sl.sponsors || []).map((n) => SPONSOR_NAMES[n] || n))];
  ep.clips = (sl.clips || []).map((c) => ({ ...c }));
  // Guests: editorial first, then Slate's named guests. Unknown people get a stub page.
  const guestSlugs = [...(ed.guests || [])];
  for (const name of sl.guests || []) { const s = slugify(name); if (!guestSlugs.includes(s)) guestSlugs.push(s); }
  for (const s of guestSlugs) if (!people[s]) people[s] = { name: (sl.guests || []).find((n) => slugify(n) === s) || s, role: 'guest', jobTitle: 'Guest', bio: `Guest on ${cfg.siteName}.`, sameAs: [] };
  ep.guests = guestSlugs.filter((s) => !HOSTS.has(s));
  ep.guestNames = ep.guests.map((g) => people[g].name);
  const exclude = new Set(['Ed Leigh', 'Tim Warwood', ...ep.guestNames.map((n) => n.replace(/ \(.*\)$/, ''))]);
  ep.mentioned = [...new Set((sl.mentioned || []).filter((n) => !(names.drop || []).includes(n)).map(fixName))].filter((n) => !exclude.has(n));
  ep.speakers = ed.speakers || {};
}

// New uploads not yet in the Slate snapshot: pair full episodes by title, attach clips by date.
const known = new Set([...podcast.episodes.map((e) => e.youtubeId), ...podcast.episodes.flatMap((e) => e.clips.map((c) => c.id)), ...(slate.channelClips || []).map((c) => c.id)].filter(Boolean));
const fresh = matchVideos(podcast.episodes, videos.filter((v) => !known.has(v.id)));
const byDate = [...podcast.episodes].sort((a, b) => a.pubDate - b.pubDate);
for (const v of fresh) {
  const ep = [...byDate].reverse().find((e) => e.pubDate <= v.published);
  const clip = { id: v.id, title: v.title, published: v.published.toISOString().slice(0, 10), views: v.views, kind: (/forecast|snowfall|snowing|el ni(ñ|n)o/i.test(v.title) ? 'forecast' : '') + (v.isShort ? (/forecast|snow/i.test(v.title) ? '-short' : 'short') : (/forecast|snowfall|snowing/i.test(v.title) ? '' : 'cutdown')) };
  if (ep) ep.clips.push(clip); else slate.channelClips.push(clip);
}
for (const ep of podcast.episodes) ep.clips.sort((a, b) => (/short/.test(a.kind) - /short/.test(b.kind)) || b.views - a.views);

// Transcripts and Podcasting 2.0 chapters
for (const ep of podcast.episodes) {
  ep.transcript = await loadTranscript(ep, glossary, ep.speakers, opts);
  ep.transcriptWords = ep.transcript ? ep.transcript.reduce((n, p) => n + p.text.split(/\s+/).length, 0) : 0;
  await loadChapters(ep, opts);
}

// 3. Write pages ------------------------------------------------------------
await fs.rm(OUT, { recursive: true, force: true });
const helpers = R.makeHelpers(cfg, opts.preview);
// Preview only: the artifact viewer blocks images from YouTube, so use local copies. The live build never does this.
const previewThumbs = opts.preview ? (await fs.readdir('preview-thumbs').catch(() => [])).filter((f) => f.endsWith('.jpg')) : [];
R.setLocalThumbs(previewThumbs.map((f) => f.replace(/\.jpg$/, '')));
const sitemap = [];
async function page(p, html, lastmod) {
  const file = path.join(OUT, p.endsWith('/') || p === '' ? p + 'index.html' : p);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, html);
  if (lastmod) sitemap.push({ path: p, lastmod });
}
const latest = podcast.episodes[0]?.pubDate || new Date();
// Newest first. Two clips with the same title are treated as a re-upload: only the newest is kept.
const titleKey = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const allClips = [...new Map([...podcast.episodes.flatMap((e) => e.clips.map((c) => ({ ...c, episodeSlug: e.slug }))), ...(slate.channelClips || [])]
  .sort((a, b) => new Date(a.published) - new Date(b.published)).map((c) => [titleKey(c.title), c])).values()]
  .sort((a, b) => new Date(b.published) - new Date(a.published));
const keptClips = new Set(allClips.map((c) => c.id));
for (const ep of podcast.episodes) ep.clips = ep.clips.filter((c) => keptClips.has(c.id));
// Feature pages: each playlist's own feed on every build, or the stored list if the feed can't be read.
const videoIndex = new Map(allClips.map((c) => [c.id, c]));
for (const e of podcast.episodes) if (e.youtubeId) videoIndex.set(e.youtubeId, { id: e.youtubeId, title: e.title, published: e.pubDate.toISOString().slice(0, 10), kind: 'episode', views: 0, episodeSlug: e.slug });
const featureVideos = {}, featureMoments = {};
for (const f of cfg.features) {
  const feed = await loadPlaylist(f.playlist, opts);
  const list = feed ? feed.map((v) => ({ ...v, kind: v.isShort ? 'short' : '', ...videoIndex.get(v.id), title: videoIndex.get(v.id)?.title || v.title }))
    : (f.snapshot || []).map((id) => videoIndex.get(id)).filter(Boolean);
  if (f.key === 'forecast') for (const v of list) v.kind = /forecast/.test(v.kind) ? v.kind : 'forecast' + (/short/.test(v.kind) ? '-short' : '');
  featureVideos[f.key] = [...new Map(list.map((v) => [v.id, v])).values()].sort((a, b) => new Date(b.published) - new Date(a.published));
  // Matching chapters in the full episodes. The Cold Open is each show's first chapter.
  featureMoments[f.key] = podcast.episodes.filter((e) => e.type !== 'trailer').flatMap((ep) => {
    if (f.chapters === 'first') {
      const ch = ep.chapters.map((c) => ({ ...c, title: c.title.replace(/^coming up(,?\s*and\s*)?/i, '') })).find((c) => c.title.trim());
      return ch ? [{ ep, ch: { ...ch, title: ch.title[0].toUpperCase() + ch.title.slice(1) } }] : [];
    }
    const re = f.chapters ? new RegExp(f.chapters, 'i') : null;
    return re ? ep.chapters.filter((c) => re.test(c.title)).map((ch) => ({ ep, ch })) : [];
  });
}
// Latest video in each feature, for the thumbnails in the Features list. The Cold Open uses the latest episode.
cfg.featureLatest = Object.fromEntries(cfg.features.map((f) => [f.key, f.chapters === 'first'
  ? podcast.episodes.find((e) => e.type !== 'trailer' && e.youtubeId)?.youtubeId
  : (featureVideos[f.key] || []).find((v) => !/short/.test(v.kind))?.id || featureVideos[f.key]?.[0]?.id]));
const forecasts = [...new Map([...featureVideos.forecast || [], ...allClips.filter((c) => /forecast/.test(c.kind))].map((c) => [c.id, c])).values()]
  .sort((a, b) => new Date(b.published) - new Date(a.published));

await page('', R.homePage(cfg, helpers(0), podcast, people, allClips, opts.preview), latest);
await page('episodes/', R.episodesPage(cfg, helpers(1), podcast, opts.preview), latest);
const eps = podcast.episodes;
for (const [i, ep] of eps.entries()) {
  const nav = { newer: eps[i - 1], older: eps[i + 1] };
  const lastClip = ep.clips.reduce((d, c) => Math.max(d, new Date(c.published)), ep.pubDate);
  await page(`episodes/${ep.slug}/`, R.episodePage(cfg, helpers(2), ep, podcast, people, nav, opts.preview), new Date(lastClip));
  await page(`episodes/${ep.slug}/index.md`, R.episodeMarkdown(cfg, ep, people));
}
for (const [slug, p] of Object.entries(people)) {
  if (slug.startsWith('_')) continue;
  const theirs = HOSTS.has(slug) ? eps : eps.filter((e) => e.guests.includes(slug));
  if (!theirs.length) continue;
  await page(`people/${slug}/`, R.personPage(cfg, helpers(2), slug, p, theirs, podcast, opts.preview), theirs[0].pubDate);
}
const guests = Object.entries(people).filter(([s, p]) => !s.startsWith('_') && p.role === 'guest' && eps.some((e) => e.guests.includes(s)));
await page('about/', R.aboutPage(cfg, helpers(1), podcast, people, guests, opts.preview), latest);
await page('listen/', R.listenPage(cfg, helpers(1), podcast, opts.preview), latest);
if (forecasts.length) await page('snow-forecast/', R.forecastPage(cfg, helpers(1), podcast, forecasts, featureMoments.forecast || [], opts.preview), new Date(forecasts[0].published));
for (const f of cfg.features) {
  if (f.key === 'forecast') continue; // the snow forecast page is this feature's page
  const vids = featureVideos[f.key], mom = featureMoments[f.key];
  const last = vids[0] ? new Date(vids[0].published) : mom[0]?.ep.pubDate || latest;
  await page(f.path, R.featurePage(cfg, helpers(f.path.split('/').length - 1), f, vids, mom, podcast, opts.preview), last);
}
await page('members/', R.membersPage(cfg, helpers(1), opts.preview), latest);
await page('404.html', R.notFoundPage(cfg, helpers(0), podcast, opts.preview));

// 4. Crawler and machine-readable files ---------------------------------------
const md = (e) => R.episodeMarkdown(cfg, e, people);
await fs.writeFile(path.join(OUT, 'sitemap.xml'), R.sitemap(cfg, sitemap));
await fs.writeFile(path.join(OUT, 'robots.txt'), R.robots(cfg));
await fs.writeFile(path.join(OUT, 'llms.txt'), R.llmsTxt(cfg, podcast, people, false, md));
await fs.writeFile(path.join(OUT, 'llms-full.txt'), R.llmsTxt(cfg, podcast, people, true, md));
await fs.writeFile(path.join(OUT, '_redirects'), cfg.platforms.map((p) => `${p.short} ${p.url} 302`).concat(['/latest /episodes/' + eps[0].slug + '/ 302', '/feed ' + cfg.feeds.podcastRss + ' 302']).join('\n') + '\n');
await fs.writeFile(path.join(OUT, '_headers'), `/assets/*\n  Cache-Control: public, max-age=604800\n/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n`);
if (process.env.INDEXNOW_KEY) await fs.writeFile(path.join(OUT, `${process.env.INDEXNOW_KEY}.txt`), process.env.INDEXNOW_KEY);
await fs.cp('public', OUT, { recursive: true });
if (previewThumbs.length) await fs.cp('preview-thumbs', path.join(OUT, 'thumbs'), { recursive: true });
await fs.writeFile('content/slugs.lock.json', JSON.stringify(slugLock, null, 2) + '\n');
await fs.writeFile(path.join(OUT, 'build.json'), JSON.stringify({ builtAt: new Date().toISOString(), episodes: eps.length, latest: eps[0]?.title, urls: sitemap.map((u) => cfg.siteUrl + '/' + u.path) }, null, 2));

const withTx = eps.filter((e) => e.transcript).length, withVid = eps.filter((e) => e.youtubeId).length;
console.log(`built ${sitemap.length} pages into ./${OUT} · ${withVid}/${eps.length} episodes with video · ${withTx}/${eps.length} with transcripts · ${allClips.length} clips · ${forecasts.length} forecasts`);

function firstSentences(html) {
  const t = html.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
  return (t.match(/^(.+?[.!?])(\s.+?[.!?])?(\s|$)/) || [t])[0].trim().slice(0, 400);
}
