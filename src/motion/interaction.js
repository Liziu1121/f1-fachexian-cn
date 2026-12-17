function mountInteractions(scope, limits) {
  let cancelRoll, rolling, tilt, row, tracker;
  const hovering = new WeakMap();
  const buttons = '.header-links a,#nav a,.top .menu,.nav-video,#language,.action,button.tab';
  const cards = '.grid-car,.story-image,.news-card .news-visual,.video-card .video-cover';
  const items = '.calendar-row,.weekend-session[href],.menu-group a';
  function stopRoll() {
    cancelRoll?.();
    cancelRoll = rolling = undefined;
  }
  function hideRow() {
    row = undefined;
    tracker?.hide();
  }
  function leave() {
    stopRoll();
    hideRow();
    tilt?.release();
    tilt = undefined;
  }
  scope.clean(leave);
  scope.listen(document,'pointerdown',stopRoll,{capture:true});
  scope.listen(document,'pointerover',event=>{
    if (event.pointerType==='touch' || !(event.target instanceof Element)) return;
    const target = event.target;
    if (target.closest('#live,dialog,[role="dialog"]')) return leave();
    const action = target.closest(buttons);
    if (action!==rolling) {
      stopRoll();
      if (action && !action.matches(':disabled,[aria-disabled="true"]')) {
        rolling = action;
        cancelRoll = rollLabel(action);
      }
    }
    const item = target.closest(items);
    if (item && item!==row) {
      tracker ??= rowIndicator(scope);
      tracker.show(item,row);
      row = item;
    } else if (!item && row) hideRow();
    const card = target.closest(cards);
    if (card !== tilt?.card) {
      tilt?.release();
      if (card) {
        hovering.get(card)?.dispose();
        tilt = tiltCard(card,scope,limits);
        hovering.set(card,tilt);
      } else tilt=undefined;
    }
  });
  scope.listen(document,'pointermove',event=>{
    tilt?.point(event);
    const item=event.target.closest?.(items);
    if (item && !row && event.pointerType!=='touch') {
      tracker ??= rowIndicator(scope);
      tracker.show(item);
      row=item;
    }
  },{passive:true});
  scope.listen(document,'pointerout',event=>{ if (!event.relatedTarget) leave(); });
  scope.listen(window,'blur',leave);
  scope.listen(window,'scroll',()=>{ if(row) hideRow(); },{passive:true,capture:true});
  scope.listen(window,'f1:language',leave);
  return leave;
}

function rowIndicator(scope) {
  const bar = layer('row',document.body);
  const move = gsap.quickTo(bar,'y',{duration:.32,ease:motionConfig.enter});
  const show = gsap.quickTo(bar,'opacity',{duration:.21,ease:motionConfig.enter});
  scope.clean(()=>{
    move.tween.kill();
    show.tween.kill();
    bar.remove();
  });
  return {
    show(item,previous) {
      const r = item.getBoundingClientRect();
      Object.assign(bar.style,{width:r.width+'px',height:r.height+'px'});
      gsap.set(bar,{x:r.left});
      if (!previous || previous.parentElement!==item.parentElement) gsap.set(bar,{y:r.top});
      move(r.top);
      show(.28);
    },
    hide:()=>show(0)
  };
}

function tiltCard(card,scope,limits) {
  const bounds = card.getBoundingClientRect();
  const light = layer('glint',card);
  const streak = light.appendChild(document.createElement('i'));
  const ctx = gsap.context(()=>{},card);
  let x, y, closed = false;
  ctx.add(()=>{
    if (getComputedStyle(card).position==='static') gsap.set(card,{position:'relative'});
    gsap.set(card,{transformPerspective:950});
    const options={duration:.44,ease:motionConfig.enter};
    x = gsap.quickTo(card,'rotationX',options);
    y = gsap.quickTo(card,'rotationY',options);
    gsap.fromTo(streak,{xPercent:-100},{xPercent:100,duration:.86,ease:motionConfig.transition});
  });
  function dispose() {
    if (closed) return;
    closed=true;
    ctx.revert();
    light.remove();
    scope.forget(dispose);
  }
  scope.clean(dispose);
  return {
    card,dispose,
    point(e) {
      const limit = gsap.utils.clamp(-1,1);
      x(-limits.tilt*limit((e.clientY-bounds.top)/bounds.height*2-1));
      y(limits.tilt*limit((e.clientX-bounds.left)/bounds.width*2-1));
    },
    release() {
      if (closed) return;
      x(0); y(0);
      ctx.add(()=>{gsap.to(light,{opacity:0,duration:.45,ease:motionConfig.enter,onComplete:dispose});});
    }
  };
}
