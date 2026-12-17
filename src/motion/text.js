// All copies live in generated CSS content. The original text node stays
// accessible (and translatable), and it is the only thing that sets size.
function textPieces(node, mode) {
  const parent = node?.parentElement;
  if (!parent || parent.closest('[data-fx-text]') || !node.data.trim()) return;
  const text = node.data;
  const style = getComputedStyle(parent);
  const size = parseFloat(style.fontSize);
  const height = Math.max(size, parseFloat(style.lineHeight) || size * 1.2);
  const word = mode === 'sentence' && !/[\u3400-\u9fff]/.test(text);
  const parts = word ? /\S+/gu : /\S/gu;
  const range = document.createRange();
  const boxes = [];
  for (const match of text.matchAll(parts)) {
    const end = match.index + match[0].length;
    range.setStart(node, match.index);
    range.setEnd(node, end);
    const r = range.getBoundingClientRect();
    if (!r.width) continue;
    const prev = boxes.at(-1);
    if (prev && (mode === 'line' || mode === 'count') && Math.abs(prev.y-r.y)<1) {
      prev.right = r.right;
      prev.value = text.slice(prev.start,end);
    } else {
      boxes.push({x:r.x,y:r.y,right:r.right,mid:r.y+r.height/2,start:match.index,value:match[0]});
    }
  }
  if (!boxes.length) return;
  const wrap = document.createElement('span');
  const source = document.createElement('span');
  wrap.dataset.fxText = mode;
  source.dataset.fxSource = '';
  const initial = parent.getBoundingClientRect();
  node.replaceWith(wrap);
  wrap.append(source);
  source.append(node);
  const restore = () => {
    if (wrap.parentNode === parent) wrap.replaceWith(...source.childNodes);
  };
  const rect = parent.getBoundingClientRect();
  // A flex label may be subject to unusual wrapping. Never let a split reflow it.
  if (Math.abs(initial.width-rect.width)>.1 || Math.abs(initial.height-rect.height)>.1) {
    restore();
    return;
  }
  const origin = wrap.getClientRects()[0];
  if (!origin) { restore(); return; }
  const faces = boxes.map(box => {
    const mask = document.createElement('span');
    mask.dataset.fxMask = '';
    mask.setAttribute('aria-hidden','true');
    Object.assign(mask.style, {
      left: (box.x-origin.x-size*.16)+'px', top: (box.mid-origin.y-height/2)+'px',
      width: (box.right-box.x+size*.32)+'px', height:height+'px', lineHeight:height+'px'
    });
    const face = document.createElement('span');
    face.dataset.fxFace = box.value;
    if (mode === 'roll') face.dataset.fxTwin = '';
    mask.append(face);
    wrap.append(mask);
    return face;
  });
  return {faces, restore};
}

function rollLabel(control) {
  const walker = document.createTreeWalker(control, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.data.trim() && !node.parentElement.closest('[hidden],[aria-hidden="true"],.sr-only,#followingCount')) nodes.push(node);
  }
  const runs = nodes.map(node=>textPieces(node,'roll')).filter(Boolean);
  const faces = runs.flatMap(run=>run.faces);
  if (!faces.length) return;
  const restore = () => runs.forEach(run=>run.restore());
  const tween = gsap.to(faces, {yPercent:-100, duration:.38, ease:motionConfig.roll,
    stagger:motionConfig.stagger.letter, onComplete:restore});
  return () => { tween.kill(); restore(); };
}

function revealText(el, mode, scope, delay) {
  if (el.childNodes.length !== 1 || el.firstChild.nodeType !== Node.TEXT_NODE) return;
  const value = el.textContent.trim();
  if (mode === 'count' && !/^\d{1,5}$/.test(value)) return;
  const run = textPieces(el.firstChild,mode);
  if (!run) return;
  const {faces,restore} = run;
  scope.clean(restore);
  if (mode === 'line') {
    gsap.fromTo(faces, {yPercent:110}, {yPercent:0,duration:.68,delay,
      stagger:motionConfig.stagger.line,ease:motionConfig.enter,onComplete:restore});
  } else if (mode === 'count') {
    const counter = {value:0};
    const face = faces[0];
    face.dataset.fxFace = '0';
    gsap.to(counter, {value:Number(value),duration:1,delay,ease:motionConfig.enter,
      onUpdate:()=>{face.dataset.fxFace = String(Math.round(counter.value));},onComplete:restore});
  } else {
    // A lead already on screen at page load must never wait for a wheel event
    // to become fully readable, especially on short pages.
    const below = scrollY>0 && el.getBoundingClientRect().top > innerHeight*.62;
    gsap.fromTo(faces, {opacity:.28}, {opacity:1,stagger:{amount:Math.min(.6,faces.length*.026)},duration:.22,ease:motionConfig.enter,
      onComplete:restore, scrollTrigger:below ? {trigger:el,start:'top 96%',end:'top 62%',
        scrub:motionConfig.scrub,once:true} : undefined});
  }
}
