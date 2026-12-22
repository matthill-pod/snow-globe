// Snow Globe: tiny progressive enhancements. The site works fully without this file.
{
  const preview = document.body.hasAttribute('data-preview');

  // Lite YouTube: show a thumbnail, load the real player only when someone presses play.
  // Keeps pages fast (Core Web Vitals) while the video is still marked up for search.
  document.addEventListener('click', (e) => {
    const yt = e.target.closest('a.yt[data-id]');
    if (!yt || preview) return;
    e.preventDefault();
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${yt.dataset.id}?autoplay=1&rel=0&modestbranding=1`;
    f.title = 'Snow Globe on YouTube';
    f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    f.allowFullscreen = true;
    yt.replaceChildren(f);
  });

  // Timestamps in chapters, quotes and the transcript seek the audio player.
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
      if (yt) window.open(`https://www.youtube.com/watch?v=${yt.dataset.id}&t=${t}s`, '_blank', 'noopener');
    }
  });

  // Open the transcript when someone lands on a #t123 link.
  const m = location.hash.match(/^#t(\d+)$/);
  if (m) { const d = document.querySelector('.transcript details'); if (d) d.open = true; }
}
