import { patchScroll } from './scroll-motion.mjs';

// Installed in the mirror's app closure so that commitRoute remains the single
// owner of focus, scroll restoration, media teardown and rendering.
function createPageTransition(preference) {
  const layer = document.querySelector('#route-sweep');
  if (!layer) return commit => commit();
  const [cover, rim, badge, trail] = layer.firstElementChild.children;
  let frame, pending, started, duration, reveal;
  const ignition = document.getElementById('grid-ignition');
  function clearIntro() {
    if (!ignition?.isConnected) return;
    ignition.remove();
    for (const type of ['pointerdown','wheel','keydown','touchstart']) window.removeEventListener(type, interrupt);
  }
  const interrupt = () => finish();

  function finish() {
    clearIntro();
    cancelAnimationFrame(frame);
    layer.hidden = true;
    reveal = null;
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
      try {
        const active = commit();
        if (active) reveal = () => animateEntry(active, true);
      } catch (error) { finish(); throw error; }
    }

    // Grow the solid logo over the old view, then grow its negative space
    // through the same colour. Only the small SVG changes on each frame.
    if (t >= .76 && reveal) {
      reveal();
      reveal = null;
    }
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

  function intro() {
    if (!ignition || skip()) return finish();
    for (const type of ['pointerdown','wheel','keydown','touchstart']) window.addEventListener(type, interrupt,{passive:true});
    const image = document.querySelector('#home:not([hidden]) [data-hero-frame].active');
    const ready = image?.decode?.().catch(() => {}) ?? Promise.resolve();
    const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
    // The CSS starts before the deferred bundles. Never wait on an external
    // photo past the deadline or block access to a deep link.
    Promise.all([pause(Math.max(0, 940 - performance.now())), Promise.race([ready, pause(1200)])]).then(() => {
      if (!ignition.isConnected || skip() || performance.now() >= 3250) return clearIntro();
      clearIntro();
      duration = 1440;
      started = performance.now() - duration * .5;
      paint(performance.now());
    });
  }

  return (commit, animate, detail, initial) => {
    if (initial) {
      const active = commit();
      if (active) reveal = () => animateEntry(active, true);
      intro();
      return;
    }
    clearIntro();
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
    reveal = null;
    pending = commit;
    duration = detail ? 710 : 1110;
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
    switchPage(()=>commitRoute(page,key,session,initial,hash), !initial && (page!==currentPage || detail), detail, initial);
  }
`, 'app.js');
  app = replace(app, '  let activeTransition;\n  let fallbackTransition;\n', '', 'app.js');
  app = replace(app, '  let routeRevision = 0;\n', '', 'app.js');
  app = replace(app, 'if (restoreFocus) menuButton.focus();', 'if (restoreFocus) menuButton.focus({preventScroll:true});', 'app.js');
  // Let the page title appear as the mark opens, while it is visible.
  app = replace(app, 'if(currentHash===hash) animateEntry(active,changed);',
    'if(currentHash===hash && !document.getElementById("grid-ignition") && qs("#route-sweep").hidden) animateEntry(active,changed);', 'app.js');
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
  const intro = `<div id="grid-ignition" aria-hidden="true">
    <svg viewBox="-60 -44 220 176" width="190" height="152">
      <g fill="none" stroke="var(--ink)" stroke-width="2">
        <ellipse cx="50" cy="44" rx="104" ry="53" stroke-dasharray="173 48 57 225"/>
        <ellipse cx="50" cy="44" rx="93" ry="46" stroke-dasharray="12 210" stroke-width="5"/>
      </g>
      <path class="ignite-mark" fill="var(--bg)" d="${mark}"/>
      <path fill="var(--ink)" d="M69 0H79L74 11H64ZM82 13H92L87 24H77Z"/>
    </svg>
    <div class="ignite-caption">F1 &nbsp; / &nbsp; STARTING GRID</div>
  </div>`;
  html = replace(html, '<body>', '<body>\n' + intro, 'index.html');
  html = replace(html, '</body>' , sweep + '\n</body>', 'index.html');
  return patchScroll(app, html, replace);
}
