function layer(kind,container,tag='div') {
  const el = document.createElement(tag);
  el.dataset.fxLayer=kind;
  el.setAttribute('aria-hidden','true');
  container.append(el);
  return el;
}

function motionScope(root) {
  const context=gsap.context(()=>{},root);
  const jobs=new Set();
  const events=new AbortController();
  return {
    run(fn) { if (!events.signal.aborted) context.add(fn); },
    clean(fn) { jobs.add(fn); },
    forget(fn) { jobs.delete(fn); },
    listen(el,key,fn,options={}) { el.addEventListener(key,fn,{...options,signal:events.signal}); },
    revert() {
      events.abort();
      context.revert();
      for (const job of jobs) job();
      jobs.clear();
    }
  };
}

let runtime, media, loaded=false, scrollVelocity=0;
const preference = matchMedia('(prefers-reduced-motion: reduce)');
function engine(desktop) {
  const scope=motionScope(document.body);
  const limits=desktop ? motionConfig.desktop : motionConfig.mobile;
  const lenis=new Lenis({
    ...motionConfig.wheel,autoRaf:false,allowNestedScroll:true,
    prevent:node=>node.closest?.('#live,dialog,[role="dialog"],#nav,input,select,textarea,video,iframe'),
    virtualScroll:({event})=>!event.shiftKey
  });
  let pageScope, velocity, pending, curtain, timeline, timer, raf=0, idle=0, active;
  let lastWidth=innerWidth, lastHeight=innerHeight;
  const tick = seconds => lenis.raf(seconds*1000);
  const settle = () => { scrollVelocity=0; velocity?.(0); };
  lenis.on('scroll',ScrollTrigger.update);
  lenis.on('scroll',event=>{
    scrollVelocity=event.velocity;
    velocity?.(scrollVelocity);
    clearTimeout(idle);
    if (scrollVelocity) idle=setTimeout(settle,100);
  });
  gsap.ticker.add(tick);
  const leave = mountInteractions(scope,limits);

  function refresh() {
    cancelAnimationFrame(raf);
    raf=requestAnimationFrame(()=>{
      raf=0;
      lenis.resize();
      ScrollTrigger.refresh();
    });
  }
  function unmount() {
    leave();
    velocity=undefined;
    pageScope?.revert();
    pageScope=undefined;
    active=null;
  }
  function mount(first=false) {
    unmount();
    active=document.querySelector('.page[data-page]:not([hidden])');
    if (!active || active.id==='live') return refresh();
    const page=active;
    pageScope=motionScope(page);
    pageScope.run(()=>{
      const hero=page.querySelector('.hero');
      if (hero) mountHero(hero,pageScope,limits,first && scrollY<5);
      velocity=readingMotion(page,pageScope,limits,desktop);
    });
    refresh();
  }
  function clearCurtain() {
    timeline?.kill();
    curtain?.remove();
    timeline=curtain=undefined;
  }
  function swap() {
    if (!pending) return;
    const commit=pending;
    pending=undefined;
    unmount();
    try {
      commit();
      lenis.reset();
      mount();
    } catch (error) {
      clearCurtain();
      throw error;
    }
  }
  function finish() {
    clearCurtain();
    swap();
    settle();
  }
  function route(commit,animate) {
    leave();
    lenis.reset();
    if (!animate || preference.matches || document.hidden) {
      pending=undefined;
      clearCurtain();
      // Filters and changes of year keep the current page and its scroll.
      queueMicrotask(()=>{
        if (!pageScope && !active) mount();
        else refresh();
      });
      return false;
    }
    if (pending) { pending=commit; return true; }
    pending=commit;
    timeline?.kill();
    curtain ??= layer('curtain',document.body);
    const y = gsap.getProperty(curtain,'yPercent') || 0;
    if (!timeline) gsap.set(curtain,{y:0,yPercent:100});
    else gsap.set(curtain,{yPercent:y});
    timeline=gsap.timeline({defaults:{ease:motionConfig.transition},onComplete:clearCurtain});
    timeline.to(curtain,{yPercent:0,duration:motionConfig.curtain})
      .call(swap)
      .to(curtain,{yPercent:-100,duration:motionConfig.curtain});
    return true;
  }
  scope.listen(document,'visibilitychange',()=>{if(document.hidden)finish();});
  scope.listen(window,'f1:language',()=>mount());
  scope.listen(window,'resize',()=>{
    clearTimeout(timer);
    timer=setTimeout(()=>{
      if (innerWidth!==lastWidth) mount();
      else if (innerHeight!==lastHeight) refresh();
      lastWidth=innerWidth;
      lastHeight=innerHeight;
    },160);
  },{passive:true});
  // Stop outstanding wheel inertia before a native anchor or keyboard jump.
  scope.listen(document,'keydown',e=>{
    if (['Tab','PageUp','PageDown','Home','End','ArrowUp','ArrowDown',' '].includes(e.key)) lenis.reset();
  },{capture:true});
  scope.listen(document,'click',event=>{
    if (event.target.closest?.('a,button')) lenis.reset();
  },{capture:true});
  mount(true);
  return {
    route,
    destroy() {
      const commit=pending;
      pending=undefined;
      clearCurtain();
      clearTimeout(timer);
      clearTimeout(idle);
      cancelAnimationFrame(raf);
      unmount();
      gsap.ticker.remove(tick);
      lenis.destroy();
      scope.revert();
      scrollVelocity=0;
      commit?.();
    }
  };
}

function startMotion() {
  if (media || preference.matches || !window.ResizeObserver || !window.IntersectionObserver) return;
  if (!loaded) {
    // Give UMD exports a writable host without assigning to window.window.
    loadVendors.call({window});
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({autoRefreshEvents:'visibilitychange,DOMContentLoaded,load'});
    loaded=true;
  } else ScrollTrigger.enable();
  gsap.ticker.lagSmoothing(0);
  media=gsap.matchMedia();
  media.add({desktop:'(min-width: 768px)', mobile:'(max-width: 767.99px)'},({conditions})=>{
    if (preference.matches) return;
    runtime=engine(conditions.desktop);
    return ()=>{runtime?.destroy();runtime=undefined;};
  });
}
function stopMotion() {
  if (!media) return;
  media?.revert();
  media=undefined;
  ScrollTrigger.disable();
}
window.F1Motion = {
  config:motionConfig,
  get scrollVelocity(){ return scrollVelocity; },
  route:(commit,animate)=>runtime?.route(commit,animate)
};
document.addEventListener('DOMContentLoaded',startMotion,{once:true});
window.addEventListener('pagehide',stopMotion);
window.addEventListener('pageshow',startMotion);
preference.addEventListener('change',()=>preference.matches?stopMotion():startMotion());
