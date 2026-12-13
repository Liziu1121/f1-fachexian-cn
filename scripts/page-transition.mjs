// Installed in the mirror's app closure so that commitRoute remains the single
// owner of focus, scroll restoration, media teardown and rendering.
function createPageTransition(preference) {
  const layer = document.querySelector('#route-sweep');
  if (!layer) return commit => commit();
  const [cover, rim, badge, trail] = layer.firstElementChild.children;
  let frame, pending, started, duration;

  function finish() {
    cancelAnimationFrame(frame);
    layer.hidden = true;
    const last = pending;
    pending = null;
    last?.();
  }

  const skip = () => preference.matches || document.hidden;
  const checkMotion = () => { if (skip()) finish(); };
  document.addEventListener('visibilitychange', checkMotion);
  preference.addEventListener?.('change', checkMotion);

  // The centre of the crossbar is solid. Move the pivot there as the mark
  // grows, so the zoom covers all four corners even on portrait screens.
  function zoom(size) {
    const pivot = 42 + 16 * Math.min(1, size);
    return `scale(${size}) translate(-54 ${-pivot})`;
  }

  function paint(now) {
    const t = Math.max(0, Math.min(1, (now - started) / duration));
    if (t >= 1 || skip()) return finish();
    const opening = t >= .5;
    if (opening && pending) {
      const commit = pending;
      pending = null;
      try { commit(); } catch (error) { finish(); throw error; }
    }

    // Grow the solid logo over the old view, then grow its negative space
    // through the same colour. Only the small SVG changes on each frame.
    const phase = Math.min(1, t / .45);
    const exit = Math.max(0, (t - .51) / .49);
    const size = 6.5 * ((phase + .18) / 1.18) ** 5;
    const aperture = 6.5 * exit ** 3.6;
    cover.setAttribute('transform', zoom(size));
    cover.style.display = opening ? 'none' : '';
    rim.style.display = opening ? '' : 'none';
    rim.setAttribute('transform', zoom(Math.max(aperture, .01)));
    const crest = Math.sin(Math.PI * Math.max(0, Math.min(1, (t - .29) / .39)));
    badge.setAttribute('transform', zoom(.066 * crest));
    const arc = Math.sin(Math.PI * t);
    trail.setAttribute('transform', `rotate(${t * 415 - 210}) scale(${.64 + 4 * (1 - arc)})`);
    trail.style.opacity = arc ** 2;
    if (layer.hidden) layer.hidden = false;
    frame = requestAnimationFrame(paint);
  }

  return (commit, animate, detail) => {
    // Repeated navigation before the swap only changes the destination.
    // A new request during the reveal must never replay the previous route.
    if (!animate || skip()) {
      pending = null;
      finish();
      return commit();
    }
    if (pending) {
      pending = commit;
      return;
    }
    cancelAnimationFrame(frame);
    pending = commit;
    duration = detail ? 490 : 780;
    started = performance.now();
    frame = requestAnimationFrame(paint);
  };
}

export function patchTransition(app, html, replace) {
  const start = app.indexOf('    const revision=++routeRevision;');
  const end = app.indexOf('\n  function revealLine(', start);
  if (start < 0 || end < start) throw new Error('Page transition hook unavailable');
  app = replace(app, app.slice(start, end), `    if (currentHash!==undefined && currentHash!==hash) pagePositions.set(currentHash,currentScroll);
    const detail=page===currentPage && page==="news" && hash!==currentHash;
    switchPage(()=>commitRoute(page,key,session,initial,hash), !initial && (page!==currentPage || detail), detail);
  }
`, 'app.js');
  app = replace(app, '  let activeTransition;\n  let fallbackTransition;\n', '', 'app.js');
  app = replace(app, '  let routeRevision = 0;\n', '', 'app.js');
  app = replace(app, 'if (restoreFocus) menuButton.focus();', 'if (restoreFocus) menuButton.focus({preventScroll:true});', 'app.js');
  const anchor = '  function hashRoute(initial=false) {';
  app = replace(app, anchor, `  const switchPage=(${createPageTransition})(motionPreference);\n\n${anchor}`, 'app.js');

  // Same silhouette as the existing .grid-mark, in a 100 by 88 coordinate box.
  const mark = 'M0 69 31 18H69L47 47H69L91 11 100 25 74 70H28L49 41H34L12 84Z';
  const sweep = `<div id="route-sweep" hidden aria-hidden="true" style="position:fixed;inset:0;z-index:200;pointer-events:none;overflow:hidden">
  <svg width="100%" height="100%" viewBox="-50 -50 100 100" preserveAspectRatio="xMidYMid slice" style="display:block;fill:var(--red)">
    <path d="${mark}"/>
    <path fill-rule="evenodd" d="M-5200 -5200H5200V5200H-5200Z ${mark}"/>
    <g><path fill="var(--bg)" d="${mark}"/><path fill="var(--ink)" d="M69 0H79L74 11H64ZM82 13H92L87 24H77Z"/></g>
    <g fill="var(--ink)">
      <path d="M-13 0C-13-6 8-9 12-2C8-8-12-5-13 0Z"/>
      <path d="M13 0C13 6-8 9-12 2C-8 8 12 5 13 0Z"/>
    </g>
  </svg>
</div>`;
  html = replace(html, '</body>', sweep + '\n</body>', 'index.html');
  return { app, html };
}
