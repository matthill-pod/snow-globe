// Loads and merges every data source into one model the templates render.
// Sources: Buzzsprout RSS (episodes, audio, transcripts), YouTube channel feed
// (video IDs, clips), and the editorial files in /content.
import fs from 'node:fs/promises';
import path from 'node:path';
import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', textNodeName: '#text', cdataPropName: false });
const arr = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const txt = (x) => (x == null ? '' : typeof x === 'object' ? String(x['#text'] ?? '') : String(x));

async function getText(url, { fixture, cacheFile } = {}) {
  if (fixture) return fs.readFile(fixture, 'utf8');
  const res = await fetch(url, { headers: { 'user-agent': 'SnowGlobeSiteBuilder/1.0 (+https://snowglobe.world)' } });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  const body = await res.text();
  if (cacheFile) { await fs.mkdir(path.dirname(cacheFile), { recursive: true }); await fs.writeFile(cacheFile, body); }
  return body;
}

export function slugify(s) {
  return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '').split('-').slice(0, 8).join('-').replace(/-(of|the|and|a|an|to|in|on|for|with)$/, '');
}

// Titles carry platform suffixes; the site shows the clean editorial title.
export function cleanTitle(t) {
  return t.replace(/\s*\|\s*(snow globe\s*)?full episode\s*$/i, '').replace(/\s*\((episode \d+ )?trailer\)\s*$/i, '').trim();
}

const STOP = new Set('the a an and of to in on is it its for with + full episode snow globe ed tims tim s'.split(' '));
const tokens = (s) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w)));

function parseDuration(d) {
  if (!d) return 0;
  const s = String(d);
  if (/^\d+$/.test(s)) return Number(s);
  return s.split(':').map(Number).reduce((acc, n) => acc * 60 + n, 0);
}

export function htmlToText(html) {
  return String(html).replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\n{3,}/g, '\n\n').trim();
}

export async function loadPodcast(cfg, opts) {
  const xml = await getText(cfg.feeds.podcastRss, { fixture: opts.fixtures && 'fixtures/podcast.xml', cacheFile: '.cache/podcast.xml' });
  const ch = parser.parse(xml).rss.channel;
  const items = arr(ch.item).map((it) => {
    const transcripts = arr(it['podcast:transcript']).map((t) => ({ url: t['@url'], type: t['@type'] }));
    const type = txt(it['itunes:episodeType']) || 'full';
    return {
      guid: txt(it.guid),
      rawTitle: txt(it.title),
      title: cleanTitle(txt(it.title)),
      pubDate: new Date(txt(it.pubDate)),
      type,
      number: type === 'trailer' ? null : Number(txt(it['itunes:episode'])) || null,
      season: Number(txt(it['itunes:season'])) || null,
      duration: parseDuration(txt(it['itunes:duration'])),
      audio: it.enclosure ? { url: it.enclosure['@url'], length: Number(it.enclosure['@length']), type: it.enclosure['@type'] } : null,
      image: it['itunes:image']?.['@href'] || null,
      explicit: txt(it['itunes:explicit']) === 'true',
      descriptionHtml: txt(it['content:encoded']) || txt(it.description),
      transcripts,
      chaptersUrl: it['podcast:chapters']?.['@url'] || null,
    };
  });
  return {
    title: txt(ch.title),
    image: ch['itunes:image']?.['@href'] || txt(ch.image?.url),
    guid: txt(ch['podcast:guid']),
    episodes: items.sort((a, b) => b.pubDate - a.pubDate),
  };
}

export async function loadYouTube(cfg, opts) {
  try {
    const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${cfg.feeds.youtubeChannelId}`;
    const xml = await getText(url, { fixture: opts.fixtures && 'fixtures/youtube.xml', cacheFile: '.cache/youtube.xml' });
    return arr(parser.parse(xml).feed?.entry).map((e) => ({
      id: txt(e['yt:videoId']),
      title: txt(e.title),
      published: new Date(txt(e.published)),
      thumb: e['media:group']?.['media:thumbnail']?.['@url'] || `https://i.ytimg.com/vi/${txt(e['yt:videoId'])}/hqdefault.jpg`,
      views: Number(e['media:group']?.['media:community']?.['media:statistics']?.['@views'] || 0),
      isShort: /#shorts/i.test(txt(e.title)) || /\/shorts\//.test(arr(e.link).map((l) => l['@href']).join(' ')),
    }));
  } catch (err) {
    console.warn(`! YouTube feed skipped: ${err.message}`);
    return [];
  }
}

// A YouTube playlist's own feed (its 15 newest videos). Used for the feature pages,
// so a new Gear Science or Highlights video appears on its page by itself.
// Returns null when the feed can't be read, so the build falls back to content/features.json.
export async function loadPlaylist(id, opts) {
  if (opts.fixtures || !id) return null;
  try {
    const xml = await getText(`https://www.youtube.com/feeds/videos.xml?playlist_id=${id}`, { cacheFile: `.cache/playlist-${id}.xml` });
    return arr(parser.parse(xml).feed?.entry).map((e) => ({
      id: txt(e['yt:videoId']),
      title: txt(e.title),
      published: new Date(txt(e.published)).toISOString().slice(0, 10),
      views: Number(e['media:group']?.['media:community']?.['media:statistics']?.['@views'] || 0),
      isShort: /\/shorts\//.test(arr(e.link).map((l) => l['@href']).join(' ')),
    }));
  } catch (err) {
    console.warn(`! Playlist ${id} feed skipped: ${err.message}`);
    return null;
  }
}

// Pair each episode with its full-length YouTube upload: strong title overlap,
// published within 4 days. An explicit youtubeId in content/episodes.json wins.
export function matchVideos(episodes, videos) {
  const used = new Set();
  for (const ep of episodes) {
    if (ep.youtubeId) { used.add(ep.youtubeId); continue; }
    const et = tokens(ep.title);
    let best = null, bestScore = 0;
    for (const v of videos) {
      if (used.has(v.id) || v.isShort) continue;
      if (Math.abs(v.published - ep.pubDate) > 4 * 864e5) continue;
      const vt = tokens(cleanTitle(v.title));
      const overlap = [...et].filter((w) => vt.has(w)).length / Math.max(1, Math.min(et.size, vt.size));
      const score = overlap + (/full episode/i.test(v.title) ? 0.2 : 0);
      if (score > bestScore) { best = v; bestScore = score; }
    }
    if (best && bestScore >= 0.6) { ep.youtubeId = best.id; ep.youtube = best; used.add(best.id); }
  }
  return videos.filter((v) => !used.has(v.id));
}

// ---- Transcripts ---------------------------------------------------------
function applyGlossary(text, glossary) {
  let out = text;
  for (const [from, to] of Object.entries(glossary)) {
    if (from.startsWith('_')) continue;
    const re = new RegExp(`\\b${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    out = out.replace(re, to);
  }
  return out;
}

function parseVtt(vtt) {
  const segs = [];
  for (const block of vtt.split(/\n\s*\n/)) {
    const m = block.match(/(\d+:)?(\d+):(\d+)[.,](\d+)\s*-->/);
    if (!m) continue;
    const start = (Number(m[1]?.slice(0, -1) || 0) * 3600) + Number(m[2]) * 60 + Number(m[3]);
    const lines = block.split('\n').slice(block.split('\n').findIndex((l) => l.includes('-->')) + 1).join(' ');
    const sp = lines.match(/^<v\s+([^>]+)>/) || lines.match(/^([A-Z_0-9 ]{3,30}):\s/);
    segs.push({ start, speaker: sp ? sp[1].trim() : '', body: lines.replace(/<[^>]+>/g, '').replace(/^[A-Z_0-9 ]{3,30}:\s/, '').trim() });
  }
  return segs;
}

export async function loadTranscript(ep, glossary, speakers, opts) {
  const id = ep.guid.replace(/\W+/g, '');
  const cache = path.join('.cache', 'transcripts', `${id}.json`);
  let segs = null;
  ep.transcriptSource = 'buzzsprout';
  // 1. Podcast Rex / Atlas transcript saved in content/transcripts (more accurate, speakers named where Atlas has analysed the episode)
  try {
    const rex = JSON.parse(await fs.readFile(path.join('content', 'transcripts', `${id}.json`), 'utf8'));
    if (rex.segments?.length) { segs = rex.segments; ep.transcriptSource = 'podcastrex'; }
  } catch {}
  // 2. Buzzsprout's own transcript from the feed (cached), or the offline fixture
  if (!segs) try { segs = JSON.parse(await fs.readFile(opts.fixtures ? path.join('fixtures', 'transcripts', `${id}.json`) : cache, 'utf8')); } catch {}
  if (!segs && !opts.fixtures) {
    const json = ep.transcripts.find((t) => /json/.test(t.type));
    const vtt = ep.transcripts.find((t) => /vtt/.test(t.type));
    try {
      if (json) {
        const data = JSON.parse(await getText(json.url));
        segs = arr(data.segments).map((s) => ({ start: Number(s.startTime) || 0, speaker: s.speaker || '', body: String(s.body || '').trim() }));
      } else if (vtt) segs = parseVtt(await getText(vtt.url));
      if (segs?.length) { await fs.mkdir(path.dirname(cache), { recursive: true }); await fs.writeFile(cache, JSON.stringify(segs)); }
    } catch (err) { console.warn(`! transcript skipped for "${ep.title}": ${err.message}`); }
  }
  if (!segs?.length) return null;
  // Merge into readable paragraphs: one per speaker turn, split every ~90s.
  const paras = [];
  for (const s of segs) {
    const who = speakers?.[s.speaker] || (s.speaker && !/^(SPEAKER_|UNKNOWN$)/i.test(s.speaker) ? s.speaker : '');
    const last = paras[paras.length - 1];
    if (last && last.rawSpeaker === s.speaker && s.start - last.start < 90) last.text += ' ' + s.body;
    else paras.push({ start: s.start, rawSpeaker: s.speaker, speaker: who, text: s.body });
  }
  for (const p of paras) p.text = applyGlossary(p.text.replace(/\s+/g, ' '), glossary);
  return paras;
}

export async function loadChapters(ep, opts) {
  if (ep.chapters?.length || !ep.chaptersUrl || opts.fixtures) return;
  try {
    const data = JSON.parse(await getText(ep.chaptersUrl));
    ep.chapters = arr(data.chapters).filter((c) => c.title).map((c) => ({ seconds: Number(c.startTime) || 0, title: c.title }));
  } catch {}
}

export const toSeconds = (t) => (typeof t === 'number' ? t : String(t).split(':').map(Number).reduce((a, n) => a * 60 + n, 0));
