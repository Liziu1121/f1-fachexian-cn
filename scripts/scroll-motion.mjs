// Runs inside the mirror's existing frame loop. All geometry is measured
// before changing styles. Wheel, touch, keyboard and history use native scroll.
function setupScenes(hero, flow, frames, steps) {
  const stage = hero.parentElement;
  const nextCard = hero.querySelector('.round-card');
  const nextTitle = nextCard.querySelector('strong');
  const photo = hero.querySelector('.hero-bg');
  const ready = () => photo.classList.add('photo-ready');
  for (const image of photo.querySelectorAll('img')) {
    if (image.naturalWidth) ready();
    else image.addEventListener('load', ready, {once:true});
  }
  const copy = hero.querySelector('.hero-copy');
  const credit = hero.querySelector('.hero-reel');
  const line = hero.querySelector('.apex-line');
  const path = line.querySelector('path');
  const dot = line.querySelector('circle');
  const distance = path.getTotalLength();
  const small = matchMedia('(max-width: 760px)');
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
    if (!motionPreference.matches) return;
    for (const el of [copy, credit, photo, nextCard, ...captions, ...frames]) {
      el.inert = false;
      for (const key of ['clip-path','opacity','transform','visibility']) el.style.removeProperty(key);
    }
  };
  disable();
  motionPreference.addEventListener?.('change', disable);

  // One continuous photograph. The mask moves while the image stays centred
  // in the remaining pane, including on tall screens.
  function opening(top, header, view, blend) {
    if (motionPreference.matches) return;
    const target = clamp((header - top) / Math.max(1, view * .84));
    const delta = target - previousProgress;
    // Ease discrete wheel steps, but snap on a restored scroll position.
    const progress = Math.abs(delta) < .48 && Math.abs(delta) > .0007 ? previousProgress + delta * blend : target;
    previousProgress = progress;
    const p = range(progress, .04, .94);
    const portrait = small.matches;
    const out = range(progress, 0, .41);
    const enter = range(progress, .36, .9);
    photo.style.transform = portrait ? `translate3d(0,${-21*p}%,0)` : `translate3d(${20*p}%,0,0)`;
    const left = (portrait ? 4 : 23)*p;
    const edge = (portrait ? 2 : 7)*p;
    const cut = (portrait ? 5 : 9)*p;
    const right = 100-left;
    const y = portrait ? 25*p : edge;
    photo.style.clipPath = `polygon(${left+cut}% ${y}%,${right}% ${y}%,${right}% ${100-y-cut}%,${right-cut}% ${100-y}%,${left}% ${100-y}%,${left}% ${y+cut}%)`;
    copy.style.opacity = credit.style.opacity = 1-out;
    copy.style.transform = `translate3d(0,${-68*out}px,0)`;
    copy.inert = credit.inert = out === 1;
    nextCard.inert = enter < .7;
    nextCard.style.opacity = enter;
    nextCard.style.transform = `translate3d(${-45*(1-enter)}px,0,0)`;
    nextTitle.style.clipPath = `inset(0 ${100*(1-enter)}% 0 0)`;
    const draw = range(progress, .09, 1);
    line.style.opacity = range(progress, .05, .25);
    path.style.strokeDashoffset = 1-draw;
    const point = path.getPointAtLength(distance * draw);
    dot.setAttribute('cx', point.x);
    dot.setAttribute('cy', point.y);
    return progress !== target;
  }

  function chapters(position, slides, view, header) {
    if (motionPreference.matches) return;
    const base = Math.floor(position);
    const reveal = position - base;
    const index = Math.round(position);
    const number = String(index + 1).padStart(2, '0');
    if (counter.textContent !== number) counter.textContent = number;
    const edge = 110 - 122 * reveal;
    blade.style.transform = `translate3d(calc(${edge}% - max(2px,.4vw)),0,0)`;
    blade.style.opacity = Math.sin(reveal*Math.PI);
    const loaded = frames.map(frame => frame.complete && frame.naturalWidth > 0);
    const fallback = loaded[base] ? base : loaded.findIndex(Boolean);
    frames.forEach((frame, i) => {
      const front = i === base + 1 && loaded[i] && i !== fallback;
      frame.style.opacity = i === fallback || front ? 1 : 0;
      const delta = Math.min(1, Math.max(-1, i-position));
      const scale = 1.025 + Math.abs(delta)*.13;
      const shift = delta*3;
      // Invert the zoom and pan so the diagonal always meets the stroke,
      // even with portrait aspect ratios and fractional scroll positions.
      const centre = 50 + (edge + 5 - shift - 50)/scale;
      frame.style.clipPath = front ? `polygon(${centre+5}% 0,100% 0,100% 100%,${centre-5}% 100%)` : 'none';
      frame.style.transform = `translate3d(${shift}%,0,0) scale(${scale})`;
      const offset = (slides[i].top - header)/Math.max(1, view-header);
      const fade = range(Math.abs(offset), .20, .49);
      const caption = captions[i];
      caption.style.transform = `translate3d(${-6*fade}%,${-offset*(view-header)*.68}px,0)`;
      caption.style.opacity = 1-fade;
      const distance = Math.abs(offset);
      const detail = 1-range(distance, .08, .38);
      caption.style.setProperty('--shutter', (range(distance, .3, .52)*108-4)+'%');
      caption.style.setProperty('--cut', (1-range(distance, .12, .39))*100+'%');
      caption.style.setProperty('--lift', (1-detail)*30+'px');
      caption.style.setProperty('--detail', detail);
      caption.classList.toggle('offscreen', detail === 0);
    });
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const {target,isIntersecting} of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        target.classList.add('crossed');
      }
    }, {rootMargin:'0px 0px -5% 0px'});
    const seen = new WeakSet();
    const watch = root => {
      for (const el of root.querySelectorAll('.grid-car,.honour-card,.season-honours > a,.circuit-console,.timing,.chapter-block-head h2,.news-card,.video-card,.news-detail figure,.story-image,.news-section,.news-body > p')) {
        if (seen.has(el)) continue;
        seen.add(el);
        observer.observe(el);
      }
    };
    watch(document);
    // New pages and refreshed news lists replace cards in place.
    const lists = document.querySelectorAll('#news,#video,#seasonHonours,#teamRail');
    const changes = new MutationObserver(records => {
      const parents = new Set(records.filter(r => [...r.addedNodes].some(n => n.nodeType === 1)).map(r => r.target));
      for (const parent of parents) watch(parent);
    });
    for (const list of lists) changes.observe(list,{childList:true,subtree:true});
  }
  // A lazy image can finish decoding after the last scroll event.
  for (const frame of frames) frame.addEventListener('load', () => updateMotion());
  return { opening, chapters };
}

export function patchScroll(app, html, replace) {
  const card = `      <svg class="apex-line" aria-hidden="true" viewBox="0 0 1200 260" preserveAspectRatio="none">
        <path pathLength="1" d="M-10 227 C320 214 364 222 500 154 L725 41 C796 5 846 52 793 104 L753 143 C703 193 757 231 840 199 L1170 58"/>
        <circle r="7" cx="-10" cy="227"/>
      </svg>
      <a class="round-card" inert><span class="round-no" aria-hidden="true"></span><small></small><strong></strong><em></em><time></time></a>`;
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
      const blend = 1-Math.exp(-elapsed/62);`);
  edit('position+(input-position)*.24', 'position+(input-position)*blend');
  edit('if(home) hero.style.setProperty("--parallax",clamp(-heroTop*.16,0,58)+"px");',
    'if(home && heroTop > -2*view && scenes.opening(heroTop,headerHeight,view,blend)) schedule();');
  const from=app.indexOf('      // Keep an opaque frame underneath');
  const to=app.indexOf('      flow.style.setProperty("--flow-progress"',from);
  if(from<0||to<0) throw new Error('Season flow renderer changed');
  edit(app.slice(from,to),'      scenes.chapters(position,slides,view,headerHeight);\n');
  edit('flow.style.setProperty("--flow-header",headerHeight+"px");',
    'flow.style.setProperty("--flow-header",headerHeight+"px");\n      qs("#home").style.setProperty("--mast",headerHeight+"px");');
  return {app,html};
}
