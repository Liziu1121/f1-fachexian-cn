// One-shot callbacks share GSAP's frame clock. Keep performance.now() as the
// time base for the existing WebGL renderer and its inactivity timers.
function nextFrame(callback) {
  // Bootstrap the first paint even if the ticker hasn't advanced yet.
  if (!runtime || preference.matches || !gsap.ticker.frame) return requestAnimationFrame(callback);
  runtime.queue.add(callback);
  return callback;
}

// Cache document-space positions when a page is mounted or its layout changes.
// The native scene renderer can then project boxes into the viewport by
// subtraction, including on devices without CSS view timelines.
function sceneGeometry(scope) {
  let cache=new WeakMap(), dirty=true, documentHeight=0;
  let schedule;
  const invalidate=()=>{dirty=true; schedule?.();};
  const sizes=new ResizeObserver(invalidate);
  sizes.observe(document.body);
  sizes.observe(document.documentElement);
  scope.clean(()=>sizes.disconnect());
  const elements=new Set();
  function watch(el) {
    if (!el || elements.has(el)) return;
    elements.add(el);
    sizes.observe(el);
  }
  function rect(el) {
    let item=cache.get(el);
    if (!item) {
      const {top,height,width,left}=el.getBoundingClientRect();
      item={offset:top+scrollY,height,width,left,top,bottom:top+height};
      cache.set(el,item);
    }
    item.top=item.offset-scrollY;
    item.bottom=item.top+item.height;
    return item;
  }
  function read(hero,flow,steps,glide,home,request) {
    schedule=request;
    if (dirty) {
      cache=new WeakMap();
      documentHeight=document.documentElement.scrollHeight;
      [hero,hero.parentElement,flow,...steps,...glide.map(img=>img.parentElement)].forEach(watch);
      dirty=false;
    }
    const box=home?rect(flow):null;
    const slides=box && box.bottom>0 && box.top<innerHeight?steps.map(rect):[];
    const stage=home?rect(hero.parentElement):null;
    const images=[];
    for (const img of glide) {
      const r=rect(img.parentElement);
      if (r.width) images.push([img,r]);
    }
    return {slides,images,heroTop:stage?.top??0,
      travel:home?stage.height-rect(hero).height:0,length:documentHeight-innerHeight};
  }
  return {read,invalidate,rect};
}

// Damp a property on the ticker; mouse/scroll handlers only set targets.
function follow(target,property,extra={}) {
  return gsap.quickTo(target,property,{...motionConfig.follow,...extra});
}

function cursorRing(scope) {
  if (!matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  const ring=layer('cursor',document.body);
  let x=0,y=0,px=0,py=0,wide=1,w=1,h=1,active=false,idle;
  const hide=()=>{
    clearTimeout(idle);
    gsap.ticker.remove(draw);
    ring.style.opacity='0';
    active=false;
  };
  function draw(_,dt) {
    const rate=1-Math.exp(-Math.min(80,dt)*.024);
    px+=(x-px)*rate; py+=(y-py)*rate;
    w+=(wide-w)*rate;
    h+=((wide>2 ? 1.32 : wide)-h)*rate;
    ring.style.transform=`translate3d(${px}px,${py}px,0) translate(-50%,-50%) scale(${w},${h})`;
    ring.style.opacity='.66';
  }
  scope.listen(document,'pointermove',e=>{
    if (e.pointerType!=='mouse') return;
    x=e.clientX; y=e.clientY;
    wide=e.target.closest?.('.ink-scene,#teamRail,canvas[tabindex]')?2.35:
      e.target.closest?.('a,button,select,summary,[role="button"]')?1.72:1;
    if (!active) {
      px=x; py=y; active=true;
      gsap.ticker.add(draw);
    }
    clearTimeout(idle);
    idle=setTimeout(hide,780);
  },{passive:true});
  scope.listen(document,'pointerleave',hide);
  scope.listen(window,'blur',hide);
  scope.clean(()=>{hide();ring.remove();});
}
