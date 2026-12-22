// Snow Globe: progressive enhancements. The site works fully without this file:
// every video link still goes to YouTube if scripts are off.
{
  const preview = document.body.hasAttribute('data-preview');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;

  const embed = (id, { mute, loop, start, controls = true } = {}) =>
    `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1` +
    (mute ? '&mute=1' : '') + (loop ? `&loop=1&playlist=${id}` : '') + (start ? `&start=${start}` : '') + (controls ? '' : '&controls=0');
  const frame = (src, title = 'Snow Globe video') => {
    const f = document.createElement('iframe');
    f.src = src; f.title = title; f.loading = 'eager';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen; web-share';
    f.allowFullscreen = true;
    return f;
  };

  // 1. Pop-up player: videos play on the site instead of sending people to YouTube.
  const box = document.createElement('dialog');
  box.className = 'vbox';
  box.innerHTML = '<button class="vbox-x" type="button" aria-label="Close video">Close</button><div class="vbox-in"></div>';
  document.body.append(box);
  const stage = box.querySelector('.vbox-in');
  const openVideo = (id, short, start) => {
    stage.className = 'vbox-in' + (short ? ' is-short' : '');
    stage.replaceChildren(frame(embed(id, { start })));
    box.showModal();
  };
  box.addEventListener('close', () => stage.replaceChildren());
  box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('.vbox-x')) box.close(); });

  // 2. Inline player for the main episode video: thumbnail first, real player on press.
  document.addEventListener('click', (e) => {
    if (preview) return;
    const v = e.target.closest('[data-yt]');
    if (v) { e.preventDefault(); openVideo(v.dataset.yt, v.hasAttribute('data-short'), v.dataset.start); return; }
    const yt = e.target.closest('a.yt[data-id]:not(.auto)');
    if (!yt) return;
    e.preventDefault();
    yt.replaceChildren(frame(embed(yt.dataset.id)));
  });

  // 3. Muted autoplay: the trailer at the top, the forecast when it scrolls into view,
  //    and the clip reel, where only the clip in the middle plays. Tap for sound opens the pop-up.
  const startMuted = (el, loop) => {
    if (el.querySelector('iframe')) return;
    const id = el.dataset.id || el.dataset.yt;
    const f = frame(embed(id, { mute: true, loop: true, controls: false }), 'Playing muted');
    f.tabIndex = -1;
    el.classList.add('playing');
    el.append(f);
  };
  const stopMuted = (el) => { el.querySelector('iframe')?.remove(); el.classList.remove('playing'); };

  if (!preview && !calm) {
    const hero = document.querySelector('[data-auto="loop"]');
    if (hero) (window.requestIdleCallback || setTimeout)(() => startMuted(hero, true), { timeout: 1500 });

    const watch = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (en.intersectionRatio >= 0.6) startMuted(en.target); else if (en.intersectionRatio < 0.2) stopMuted(en.target);
    }), { threshold: [0, 0.2, 0.6] });
    document.querySelectorAll('[data-auto="view"]').forEach((el) => watch.observe(el));

    // Clip reel: play the card closest to the centre of the reel, one at a time.
    document.querySelectorAll('.reel').forEach((reel) => {
      let current = null, inView = false;
      const cards = [...reel.querySelectorAll('.clip')];
      const pick = () => {
        if (!inView) { if (current) stopMuted(current.querySelector('.clip-img')); current = null; return; }
        const mid = reel.getBoundingClientRect().left + reel.clientWidth / 2;
        const best = cards.reduce((a, c) => { const r = c.getBoundingClientRect(); const d = Math.abs(r.left + r.width / 2 - mid); return d < a.d ? { c, d } : a; }, { c: null, d: Infinity }).c;
        if (best === current) return;
        if (current) stopMuted(current.querySelector('.clip-img'));
        current = best;
        if (best) { const img = best.querySelector('.clip-img'); img.dataset.id = best.dataset.yt; startMuted(img); }
      };
      let t; reel.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(pick, 180); }, { passive: true });
      new IntersectionObserver(([en]) => { inView = en.intersectionRatio >= 0.5; pick(); }, { threshold: [0, 0.5] }).observe(reel);
    });
  }

  // 4. Timestamps in chapters, quotes and the transcript seek the audio player.
  const audio = document.querySelector('.audio audio');
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-t]');
    if (!b) return;
    const t = Number(b.dataset.t);
    history.replaceState(null, '', `#t${t}`);
    if (audio) {
      audio.currentTime = t;
      audio.play().catch(() => {});
      audio.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      const yt = document.querySelector('a.yt[data-id]');
      if (yt && !preview) openVideo(yt.dataset.id, false, t);
      else if (yt) window.open(`https://www.youtube.com/watch?v=${yt.dataset.id}&t=${t}s`, '_blank', 'noopener');
    }
  });

  // Open the transcript when someone lands on a #t123 link.
  const m = location.hash.match(/^#t(\d+)$/);
  if (m) { const d = document.querySelector('.transcript details'); if (d) d.open = true; }
}
