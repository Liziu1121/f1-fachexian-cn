import { patchScroll } from './scroll-motion.mjs';

// Reserve the starting animation for a first visit to the home page.
// Opening an article directly or navigating back should go straight to it.
function startIntro(show) {
  const intro = document.getElementById('grid-ignition');
  if (!intro) return;
  if (!show || document.hidden) return intro.remove();
  const events = ['pointerdown','wheel','keydown','touchstart','hashchange'];
  function dismiss() {
    intro.remove();
    for (const type of events) window.removeEventListener(type,dismiss);
  }
  for (const type of events) window.addEventListener(type,dismiss,{passive:true});
  intro.addEventListener('animationend', event => {
    if (event.target === intro) dismiss();
  });
  intro.classList.add('starting');
}

export function patchTransition(app, html, replace) {
  const edit = (from,to) => { app = replace(app,from,to,'app.js'); };
  // The curtain wraps the existing revision-checked commit. Keep the native
  // transition as a fallback and leave focus and scroll restoration to the app.
  const native = '    if (animate && document.startViewTransition) {';
  edit(native, '    if (window.F1Motion?.route(commit, animate)) return;\n' + native);
  edit('if (restoreFocus) menuButton.focus();', 'if (restoreFocus) menuButton.focus({preventScroll:true});');
  edit('    const revision=++routeRevision;', `    if (initial) (${startIntro})(page==="home" && !motionPreference.matches);
    const revision=++routeRevision;`);
  edit('const animate=!initial && page!==currentPage && !motionPreference.matches && !document.hidden;',
    `const detail=page==="news" && hash!==currentHash;
    const animate=!initial && (page!==currentPage || detail) && !motionPreference.matches && !document.hidden;`);
  edit('[{opacity:.7,transform:"translateY(6px)"},{opacity:1,transform:"none"}]', '[{opacity:.35},{opacity:1}]');
  edit(`    if (!motionPreference.matches && !document.hidden && (changed || page==="standings")) {
      queueMicrotask(()=>{if(currentHash===hash) animateEntry(active,changed);});
    }
`, '');

  // The timeline now fades history entries as a unit, including in English.
  edit('  let historyObserver;\n','');
  edit('    historyObserver?.disconnect();\n','');
  const begin = app.indexOf('    if (motionPreference.matches || !("IntersectionObserver" in window)) return;', app.indexOf('  function drawTrackHistory('));
  const end = app.indexOf('  }\n\n  function drawTrack()',begin);
  if (begin < 0 || end < begin) throw Error('Missing track history animation');
  edit(app.slice(begin,end),'');

  // Same silhouette as the existing .grid-mark, in a 100 by 88 coordinate box.
  const mark = 'M0 69 31 18H69L47 47H69L91 11 100 25 74 70H28L49 41H34L12 84Z';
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
  return patchScroll(app, html, replace);
}
