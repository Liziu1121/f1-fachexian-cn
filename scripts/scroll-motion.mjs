import { connectFrames } from '../src/motion/build.mjs';

// Runs inside the mirror's existing frame loop. All geometry is measured
// before changing styles. Wheel, touch, keyboard and history use native scroll.
function setupScenes(hero, flow, frames, steps) {
  const stage = hero.parentElement;
  const nextCard = hero.querySelector('.round-card');
  const nextTitle = nextCard.querySelector('strong');
  const art = hero.querySelector('.driver-art');
  const helmet = hero.querySelector('.helmet-stage');
  const plinth = hero.querySelector('.display-plinth');
  const turn = window.F1_HELMET?.(helmet);
  const copy = hero.querySelector('.hero-copy');
  const credit = hero.querySelector('.hero-reel');
  const small = matchMedia('(max-width: 760px) and (orientation: portrait)');
  const counter = flow.querySelector('.scene-index b');
  const captions = steps.map(step => step.querySelector('.flow-copy'));
  const clamp = x => Math.max(0, Math.min(1, x));
  const ease = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
  const range = (x, a, b) => ease((x - a) / (b - a));
  const race = data.races[initialRace];
  const label = content.circuit[initialRace];
  nextTitle.textContent = label[0];
  nextCard.querySelector('small').textContent = (next ? '下一站' : '最近完成');
  nextCard.querySelector('time').textContent = date(race.sessions.race);
  nextCard.querySelector('em').textContent = label[1];
  nextCard.href = route('weekend', initialRace);
  const round = String(newKeys.indexOf(initialRace) + 1).padStart(2, '0');
  nextCard.querySelector('.round-no').textContent = round;
  let previousProgress;
  const disable = () => {
    previousProgress = undefined;
    stage.classList.toggle('scrub', !motionPreference.matches);
    if (!motionPreference.matches) { updateMotion(); return; }
    for (const caption of captions) caption.classList.remove('offscreen');
    for (const el of [copy, credit, art, plinth, helmet, nextCard, ...captions, ...frames]) {
      el.inert = false;
      for (const key of ['opacity','transform']) el.style.removeProperty(key);
    }
  };
  disable();
  motionPreference.addEventListener?.('change', disable);

  // Without CSS view timelines, fade only the visible reading blocks.
  // The timing board is intentionally excluded from both implementations.
  let updateCards = () => {};
  if (!CSS.supports('animation-timeline: view()') && 'IntersectionObserver' in window) {
    const cards = new Set();
    const selector = '.story-block,.news-card,.news-lead,.video-card,.chapter-lead,.calendar-row,.weekend-session,.podium-card,.garage-section,.track-history li,.following-round,.rule-item,.circuit-console,.season-honours>a,.grid-car,.news-section,.news-body>p,.section-head,.chapter-block-head,.driver-card,.champion-banner,.news-detail figure,.timing,.weekend-summary,.board-podium-heading,.track-panel,.compare-driver,.follow-groups>section,.following-next,.form-profile,.video-spotlight';
    const io = new IntersectionObserver(entries => {
      for (const {target,isIntersecting} of entries) {
        if (isIntersecting) {
          target.dataset.reading = '';
          cards.add(target);
        } else cards.delete(target);
      }
      updateMotion();
    }, {rootMargin:'48px 0px'});
    const observe = el => {
      if (el.matches(selector)) io.observe(el);
      el.querySelectorAll(selector).forEach(card => io.observe(card));
    };
    const main = document.getElementById('main');
    main.querySelectorAll('.page:not(#live)').forEach(observe);
    new MutationObserver(records => {
      for (const {target,addedNodes} of records) {
        if (target.closest('#live')) continue;
        for (const el of addedNodes) if (el.nodeType === 1) observe(el);
      }
    }).observe(main,{childList:true,subtree:true});
    updateCards = (view, header) => {
      const height = Math.max(1,view-header);
      const changes = Array.from(cards, el => {
        const {top,bottom} = el.getBoundingClientRect();
        const enter = range((view-top)/height,0,.14);
        const exit = range((bottom-header)/height,0,.09);
        return [el, Math.min(.45+.55*enter,.58+.42*exit).toFixed(2)];
      });
      for (const [el,opacity] of changes) {
        if (el.style.getPropertyValue('--read-opacity') !== opacity) el.style.setProperty('--read-opacity',opacity);
      }
    };
  }

  function opening(top, header, blend) {
    if (motionPreference.matches) return;
    const target = clamp((header - top) / Math.max(1, stage.offsetHeight - hero.offsetHeight));
    const delta = target - previousProgress;
    const progress = Math.abs(delta) < .55 && Math.abs(delta) > .0005 ? previousProgress + delta*blend : target;
    previousProgress = progress;
    const out = range(progress, 0, .39);
    const enter = range(progress, .54, .94);
    const close = Math.sin(progress * Math.PI) ** 2;
    const portrait = small.matches;
    plinth.style.opacity = range(progress,.12,.24);
    const travel = range(progress,.19,.48)*(1-enter);
    const pose={x:portrait ? 0 : -17*travel, y:portrait ? 16*travel : 3*travel,
      scale:1+(portrait ? .20 : -.09)*close-.15*enter};
    turn?.(progress,pose);
    helmet.style.transform = `translate3d(${pose.x}vw,${pose.y}svh,0) scale(${pose.scale})`;
    art.style.transform = `translate3d(${-9*progress}%,0,0) scale(${1+.23*close})`;
    art.style.opacity = 1-.74*enter;
    copy.style.opacity = credit.style.opacity = 1-out;
    copy.style.transform = `translate3d(${-12*out}%,${38*out}px,0)`;
    copy.inert = credit.inert = out === 1;
    nextCard.inert = enter < .7;
    nextCard.style.opacity = enter;
    nextCard.style.transform = `translate3d(0,${14*(1-enter)}px,0)`;
    return progress !== target;
  }

  // Keep the lower photo opaque. Blending the next one over it avoids a
  // dark flash halfway through, even if a lazy image has not loaded yet.
  function chapters(position, slides, view, header) {
    if (motionPreference.matches) return;
    const number = String(Math.round(position) + 1).padStart(2, '0');
    if (counter.textContent !== number) counter.textContent = number;
    let back = -1, front = -1;
    frames.forEach((frame, i) => {
      if (!frame.complete || !frame.naturalWidth) return;
      if (i <= position) back = i;
      else if (front < 0) front = i;
    });
    const mix = back < 0 ? 1 : front < 0 ? 0 : range((position-back)/(front-back),.12,.88);
    frames.forEach((frame, i) => {
      frame.style.opacity = i === back ? 1 : i === front ? mix : 0;
      const slide = slides[i];
      const offset = slide.top + slide.height/2 - (view+header)/2;
      const distance = Math.abs(offset)/Math.max(1,slide.height);
      const caption = captions[i];
      const fade = range(distance,.23,.58);
      caption.style.opacity = 1-fade;
      caption.style.transform = `translateY(${-offset*.32}px)`;
      caption.classList.toggle('offscreen', fade > .9);
    });
  }

  // A lazy image can finish decoding after the last scroll event.
  for (const frame of frames) frame.addEventListener('load', () => updateMotion());
  return { opening, chapters, updateCards };
}

export function patchScroll(app, html, replace) {
  const card = `      <a class="round-card" inert><span class="round-no" aria-hidden="true"></span><small></small><strong></strong><em></em><time></time></a>`;
  const markup = (from,to) => { html = replace(html,from,to,'index.html'); };
  const edit = (from,to) => { app = replace(app,from,to,'app.js'); };
  markup('<section class="hero"','<div class="hero-scroll"><section class="hero"');
  markup('      <div class="hero-copy frame">',card+'\n      <div class="hero-copy frame">');
  markup('    <section class="frame circuit-console"', '    </div>\n    <section class="frame circuit-console"');
  markup('<div class="flow-meter"></div>', '<div class="scene-index"><b>01</b><span>/ 04</span></div><div class="flow-meter"></div>');
  const anchor='    const glide=[...document.querySelectorAll("[data-glide]")];';
  edit(anchor, anchor+'\n    const scenes=('+setupScenes+')(hero,flow,frames,steps);');
  edit('const heroTop=home?hero.getBoundingClientRect().top:0;', 'const heroTop=home?hero.parentElement.getBoundingClientRect().top:0;');
  edit('    function render() {\n      ticking=false;', `    let previousFrame;
    function render(now) {
      ticking=false;
      const elapsed = previousFrame === undefined ? 16 : Math.min(64, now-previousFrame);
      previousFrame = now;
      if (motionPreference.matches) return;
      const blend = 1-Math.exp(-elapsed/48);`);
  edit('const blend=clamp((ratio-.26)/.48,0,1);','const blend=clamp((ratio-.075)/.85,0,1);');
  edit('if (!supportsMotion) return;\n    const hero=qs(".hero");','const hero=qs(".hero");');
  edit('position+(input-position)*.24', 'position+(input-position)*blend');
  edit('if(home) hero.style.setProperty("--parallax",clamp(-heroTop*.16,0,58)+"px");',
    'scenes.updateCards(view,headerHeight);\n      if(home && heroTop > -2*view && scenes.opening(heroTop,headerHeight,blend)) schedule();');
  const observer = app.indexOf('    if ("IntersectionObserver" in window) {',app.indexOf('  function activateMotion()'));
  const render = app.indexOf('    let previousFrame;',observer);
  if (observer<0 || render<0) throw Error('Missing motion loop');
  edit(app.slice(observer,render),'    motionPreference.addEventListener?.("change",schedule);\n');
  const from=app.indexOf('      // Keep an opaque frame underneath');
  const to=app.indexOf('      flow.style.setProperty("--flow-progress"',from);
  if(from<0||to<0) throw new Error('Season flow renderer changed');
  edit(app.slice(from,to),'      scenes.chapters(position,slides,view,headerHeight);\n');
  edit('flow.style.setProperty("--flow-header",headerHeight+"px");',
    'flow.style.setProperty("--flow-header",headerHeight+"px");\n      qs("#main").style.setProperty("--mast",headerHeight+"px");');
  return {app:connectFrames(app,replace),html};
}
