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
  const blade = flow.querySelector('.scene-blade');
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
    nextTitle.style.removeProperty('clip-path');
    for (const el of [copy, credit, art, plinth, helmet, nextCard, ...captions, ...frames]) {
      el.inert = false;
      for (const key of ['clip-path','opacity','transform','visibility']) el.style.removeProperty(key);
    }
  };
  disable();
  motionPreference.addEventListener?.('change', disable);

  // Older browsers without view timelines only measure the cards close to
  // the viewport. Ignore the frequently replaced timing and radio entries.
  let updateCards = () => {};
  if (!CSS.supports('animation-timeline: view()') && 'IntersectionObserver' in window) {
    const cards = new Set();
    const selector = '.story-block,.news-card,.video-card,.chapter-block,.chapter-lead,.calendar-row,.weekend-session,.podium-card,.detail-section,.garage-section,.track-history li,.following-round,.rule-item,.circuit-console,.season-honours>a,.grid-car,.live-notes';
    const io = new IntersectionObserver(entries => {
      for (const {target,isIntersecting} of entries) {
        if (isIntersecting) cards.add(target);
        else cards.delete(target);
      }
      updateMotion();
    }, {rootMargin:'60px 0px'});
    const observe = el => {
      if (el.matches(selector)) io.observe(el);
      el.querySelectorAll(selector).forEach(card => io.observe(card));
    };
    const main = document.getElementById('main');
    observe(main);
    new MutationObserver(records => {
      for (const {target,addedNodes} of records) {
        if (target.closest('#live')) continue;
        for (const el of addedNodes) if (el.nodeType === 1) observe(el);
      }
    }).observe(main,{childList:true,subtree:true});
    updateCards = view => {
      const changes = Array.from(cards, el => {
        const top = el.getBoundingClientRect().top - Number(el.dataset.lift || 0);
        return [el, Math.round(22 * range(top/view,.82,1))];
      });
      for (const [el,lift] of changes) {
        if (Number(el.dataset.lift || 0) === lift) continue;
        el.dataset.lift = lift;
        el.style.setProperty('--card-lift', lift+'px');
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
    turn?.(progress);
    plinth.style.opacity = range(progress,.12,.24);
    const travel = range(progress,.19,.48)*(1-enter);
    helmet.style.transform = `translate3d(${portrait ? 0 : -17*travel}vw,${portrait ? 16*travel : 3*travel}svh,0) scale(${1+(portrait ? .20 : -.09)*close-.15*enter})`;
    art.style.transform = `translate3d(${-9*progress}%,0,0) scale(${1+.23*close})`;
    art.style.opacity = 1-.74*enter;
    copy.style.opacity = credit.style.opacity = 1-out;
    copy.style.transform = `translate3d(${-12*out}%,${38*out}px,0)`;
    copy.inert = credit.inert = out === 1;
    nextCard.inert = enter < .7;
    nextCard.style.opacity = enter;
    nextCard.style.transform = `translate3d(0,${50*(1-enter)}px,0)`;
    nextTitle.style.clipPath = `inset(0 ${100*(1-enter)}% 0 0)`;
    return progress !== target;
  }

  // Draw the wipe and its leading stroke in viewport space. The incoming
  // photo is panning & zooming, so undo its transform for the clip alone.
  function wipe(index, t, lead = 0) {
    if (index === 1) {
      const points = [[0,101]];
      for (let i = 0; i < 7; i++) {
        const y = 101 - 102*range(t, i*.055, .67 + i*.055) - lead;
        points.push([100*i/7,y],[100*(i+1)/7,y]);
      }
      return [...points, [100,101]];
    }
    if (index === 2) {
      const r = 109*t + lead;
      return [[50-r,50],[50+r*.12,50-r],[50+r,50],[50-r*.12,50+r]];
    }
    const x = 107 - 122*t - lead;
    return [[x+10,0],[100,0],[100,100],[x,100]];
  }
  const polygon = (points, scale = 1, shift = 0) => points.map(([x,y]) =>
    `${50+(x-50-shift)/scale}% ${50+(y-50)/scale}%`).join(',');

  function chapters(position, slides, view, header) {
    if (motionPreference.matches) return;
    const base = Math.floor(position);
    const reveal = position - base;
    const index = Math.round(position);
    const number = String(index + 1).padStart(2, '0');
    if (counter.textContent !== number) counter.textContent = number;
    const cut = wipe(base, reveal);
    const stroke = wipe(base, reveal, base === 1 ? 1.3 : .8);
    blade.style.clipPath = `polygon(evenodd,${polygon([...cut,cut[0],...stroke,stroke[0]])})`;
    blade.style.background = base === 1 ? 'var(--ice)' : 'var(--red)';
    blade.style.opacity = Math.sin(reveal*Math.PI);
    const loaded = frames.map(frame => frame.complete && frame.naturalWidth > 0);
    const fallback = loaded[base] ? base : loaded.findIndex(Boolean);
    frames.forEach((frame, i) => {
      const front = i === base + 1 && loaded[i] && i !== fallback;
      frame.style.opacity = i === fallback || front ? 1 : 0;
      const delta = Math.min(1, Math.max(-1, i-position));
      const scale = 1.025 + Math.abs(delta)*.13;
      const shift = delta*3;
      frame.style.clipPath = front ? `polygon(${polygon(cut,scale,shift)})` : 'none';
      frame.style.transform = `translate3d(${shift}%,0,0) scale(${scale})`;
      const offset = (slides[i].top - header)/Math.max(1, view-header);
      const fade = range(Math.abs(offset), .13, .58);
      const caption = captions[i];
      caption.style.transform = `translate3d(${-6*fade}%,${-offset*(view-header)*.68}px,0)`;
      caption.style.opacity = 1-fade;
      const distance = Math.abs(offset);
      const detail = 1-range(distance, .08, .38);
      caption.style.setProperty('--shutter', (range(distance, .28, .57)*108-4)+'%');
      caption.style.setProperty('--cut', (1-range(distance, .12, .39))*100+'%');
      caption.style.setProperty('--lift', (1-detail)*30+'px');
      caption.style.setProperty('--detail', detail);
      caption.classList.toggle('offscreen', detail === 0);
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
  markup('<div class="flow-meter"></div>', '<div class="scene-blade"></div><div class="scene-index"><b>01</b><span>/ 04</span></div><div class="flow-meter"></div>');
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
    'scenes.updateCards(view);\n      if(home && heroTop > -2*view && scenes.opening(heroTop,headerHeight,blend)) schedule();');
  const observer = app.indexOf('    if ("IntersectionObserver" in window) {',app.indexOf('  function activateMotion()'));
  const render = app.indexOf('    let previousFrame;',observer);
  if (observer<0 || render<0) throw Error('Missing motion loop');
  edit(app.slice(observer,render),'    motionPreference.addEventListener?.("change",schedule);\n');
  const from=app.indexOf('      // Keep an opaque frame underneath');
  const to=app.indexOf('      flow.style.setProperty("--flow-progress"',from);
  if(from<0||to<0) throw new Error('Season flow renderer changed');
  edit(app.slice(from,to),'      scenes.chapters(position,slides,view,headerHeight);\n');
  edit('flow.style.setProperty("--flow-header",headerHeight+"px");',
    'flow.style.setProperty("--flow-header",headerHeight+"px");\n      qs("#home").style.setProperty("--mast",headerHeight+"px");');
  return {app,html};
}
