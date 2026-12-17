// The hash router remains the sole owner of navigation, focus and saved positions.
// Its revision-checked callback also covers browser back/forward and deep links.
function pageTransitions(scope, lenis, {mount, unmount, refresh, leave, settle}) {
  const {beats, transition, enter} = motionConfig;
  const root = document.getElementById('main');
  const current = () => root.querySelector('.page[data-page]:not([hidden])');
  let phase='IDLE', pending, curtain, sequence, view, timeout, incoming;
  const state = () => phase;
  const release = () => {
    clearTimeout(timeout);
    sequence?.kill();
    sequence=undefined;
    view?.revert();
    view=undefined;
    curtain?.remove();
    curtain=undefined;
    root.removeAttribute('data-fx-switching');
    phase='IDLE';
    lenis.start();
    runtime?.geometry.invalidate();
    settle();
  };
  function ready() {
    if (!incoming) return;
    incoming=false;
    mount();
  }
  function commitPage() {
    const commit=pending;
    pending=undefined;
    if (!commit) return current();
    unmount();
    incoming=true;
    const page=commit();
    // Native anchors and restored reading positions must win over a reset.
    if (page && window.scrollY===0) lenis.scrollTo(0,{immediate:true,force:true});
    else lenis.reset();
    return page;
  }
  function finish() {
    if (phase==='IDLE') return;
    try { commitPage(); }
    finally {
      release();
      ready();
    }
  }
  function play() {
    phase='LEAVING';
    timeout=setTimeout(finish,beats.timeout);
    lenis.stop();
    root.dataset.fxSwitching='';
    curtain=layer('curtain',document.body);
    const logo=document.querySelector('.top .brand .grid-mark')?.cloneNode(true);
    if (logo) curtain.append(logo);
    const old=current();
    const origin=()=> '50% '+(scrollY+innerHeight*.44)+'px';
    const full='polygon(0% 0%,100% 0%,100% 100%,0% 100%)';
    const covered=beats.cover;
    const openAt=covered+beats.hold;
    const arrival=openAt+beats.reveal-beats.overlap;
    view=gsap.context(()=>{},root);
    sequence=gsap.timeline({defaults:{ease:transition,force3D:true},onComplete:release});
    if (old) view.add(()=>{
      sequence.to(old,{y:-36,scale:.985,opacity:.65,transformOrigin:origin(),duration:beats.leave},0);
    });
    sequence.fromTo(curtain,{clipPath:'polygon(0% 110%,100% 100%,100% 100%,0% 100%)'},
      {clipPath:full,duration:covered},0);
    if (logo) {
      // .grid-mark is the header's CSS mark. Its pseudo-elements stay intact.
      sequence.fromTo(logo,{scale:.86,clipPath:'polygon(0% 0%,-25% 0%,0% 100%,0% 100%)'},
        {scale:1,clipPath:full,duration:.18,ease:enter},covered-.18)
        .to(logo,{yPercent:-140,opacity:0,duration:.24,ease:enter},openAt);
    }
    sequence.addPause(covered,()=>{
      phase='SWITCHING';
      const held=sequence;
      try {
        if (old) gsap.set(old,{clearProps:'transform,transformOrigin,opacity'});
        commitPage();
      } catch(error) { finish(); throw error; }
      // Don't let a long frame combine commit and reveal: the locale observer
      // needs its microtask to reflow translated titles and native anchors.
      queueMicrotask(()=>{
        if (held!==sequence || phase!=='SWITCHING') return;
        try {
          lenis.resize();
          ScrollTrigger.refresh();
          held.play();
        } catch (error) { finish(); throw error; }
      });
    })
      .call(()=>{
        phase='ENTERING';
        // Let the locale observer finish wrapping translated lines before
        // scaling. Native scroll anchoring must use untransformed geometry.
        const target=current();
        if (target) view.add(()=>{
          gsap.set(target,{transformOrigin:origin(),scale:1.06,force3D:true});
        });
      },null,openAt)
      .to(curtain,{clipPath:'polygon(0% 0%,100% 0%,100% -10%,0% 0%)',duration:beats.reveal},openAt)
      .call(()=>{
        try {
          // Measurements for the new page are made at its unscaled size.
          const page=current();
          if (page) gsap.set(page,{clearProps:'transform,transformOrigin'});
          ready();
          if (page) view.add(()=>{
            sequence.fromTo(page,{scale:1.06,transformOrigin:origin()},
              {scale:1,ease:enter,duration:.34,clearProps:'transform,transformOrigin'},arrival);
          });
        } catch(error) { finish(); throw error; }
      },null,arrival);
  }
  function route(commit,animate) {
    leave();
    lenis.reset();
    if (!animate || preference.matches || document.hidden) {
      pending=undefined;
      if (phase!=='IDLE') { release(); incoming=true; }
      queueMicrotask(()=>{ if (incoming) ready(); else refresh(); });
      return false;
    }
    if (phase==='LEAVING') { pending=commit; return true; }
    if (phase!=='IDLE') finish();
    pending=commit;
    try { play(); }
    catch(error) { finish(); console.warn('Page transition',error); }
    return true;
  }
  scope.listen(document,'click',event=>{
    if (phase==='IDLE' || event.defaultPrevented || event.button!==0 ||
      event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link=event.target.closest?.('a[href]');
    if (!link || link.hasAttribute('download') || link.target && link.target!=='_self') return;
    const url=new URL(link.href,document.baseURI);
    if (url.origin!==location.origin || url.pathname!==location.pathname ||
        url.search!==location.search || !url.hash.startsWith('#/')) return;
    event.preventDefault();
    event.stopPropagation();
  },{capture:true});
  // Back/forward emits popstate before hashchange. Let the hash router supply
  // the new commit; never write a second history entry here.
  scope.listen(window,'popstate',()=>{lenis.reset();});
  scope.listen(document,'visibilitychange',()=>{if(document.hidden)finish();});
  return {route,state,finish};
}
