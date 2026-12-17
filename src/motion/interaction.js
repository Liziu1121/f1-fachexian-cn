function mountInteractions(scope, limits) {
  let cancelRoll, rolling, tilt, row, tracker, magnet;
  const hovering = new WeakMap();
  const ctas = new WeakMap();
  if (limits===motionConfig.desktop) groupFocus(scope);
  const buttons = '.header-links a,#nav a,.top .menu,.nav-video,#language,.action,.tab';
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
    magnet?.release();
    magnet=undefined;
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
    const magnetic = limits===motionConfig.desktop && action?.matches('.action,.tab') &&
      !action.matches(':disabled,[aria-disabled="true"]') ? action : undefined;
    if (magnetic!==magnet?.el) {
      magnet?.release();
      ctas.get(magnetic)?.dispose();
      magnet=magnetic?magneticButton(magnetic,scope):undefined;
      if (magnet) ctas.set(magnetic,magnet);
    }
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
    magnet?.point(event);
  },{passive:true});
  scope.listen(document,'pointerout',event=>{ if (!event.relatedTarget) leave(); });
  scope.listen(window,'blur',leave);
  scope.listen(window,'scroll',()=>{ if(row) hideRow(); if(magnet || tilt) leave(); },{passive:true,capture:true});
  scope.listen(window,'f1:language',leave);
  return leave;
}

function rowIndicator(scope) {
  const bar = layer('row',document.body);
  const move = follow(bar,'y');
  const height = follow(bar,'scaleY');
  const show = gsap.quickTo(bar,'opacity',{duration:.21,ease:motionConfig.enter});
  scope.clean(()=>{
    move.tween.kill();
    height.tween.kill();
    show.tween.kill();
    bar.remove();
  });
  return {
    show(item,previous) {
      const r = item.getBoundingClientRect();
      Object.assign(bar.style,{width:r.width+'px',height:'1px'});
      gsap.set(bar,{x:r.left});
      if (!previous || previous.parentElement!==item.parentElement) gsap.set(bar,{y:r.top,scaleY:r.height});
      move(r.top);
      height(r.height);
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
    x = follow(card,'rotationX');
    y = follow(card,'rotationY');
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

function magneticButton(el,scope) {
  const bounds=el.getBoundingClientRect();
  const state={x:0,y:0};
  const text=[...el.childNodes].find(n=>n.nodeType===3 && n.data.trim());
  const label=document.createElement('span');
  if (text) {
    label.dataset.fxMagnet='';
    text.replaceWith(label);
    label.append(text);
  }
  const paint=()=>{
    el.style.translate=`${state.x}px ${state.y}px`;
    label.style.translate=`${state.x*.3}px ${state.y*.3}px`;
  };
  const x=follow(state,'x',{onUpdate:paint});
  const y=follow(state,'y',{onUpdate:paint});
  let returning;
  const dispose=()=>{
    returning?.kill();
    x.tween.kill();y.tween.kill();
    if (label.parentNode) label.replaceWith(...label.childNodes);
    el.style.removeProperty('translate');
    scope.forget(dispose);
  };
  scope.clean(dispose);
  const limit=gsap.utils.clamp(-1,1);
  return {el,dispose,point(e){
    x(limit(2*(e.clientX-bounds.x)/bounds.width-1)*4);
    y(limit(2*(e.clientY-bounds.y)/bounds.height-1)*4);
  },release(){
    x.tween.pause();y.tween.pause();
    returning=gsap.to(state,{x:0,y:0,duration:.56,ease:motionConfig.spring,onUpdate:paint,onComplete:dispose});
  }};
}

// Keep the original grid tracks, hover targets and responsive breakpoints.
function groupFocus(scope) {
  const selectors='.grid-car,.video-card,.news-card,.podium-card,.chapter-index>a';
  const targets=new Map();
  let current;
  function reset() {
    current=undefined;
    for (const [el,entry] of targets) {
      entry.tween.kill();
      el.style.scale=entry.scale;
      el.style.opacity=entry.opacity;
    }
    targets.clear();
  }
  function set(el,amount,alpha) {
    if (!el) return;
    let item=targets.get(el);
    if (!item) {
      item={scale:el.style.scale,opacity:el.style.opacity,state:{size:1,alpha:1}};
      targets.set(el,item);
    }
    item.tween?.kill();
    item.tween=gsap.to(item.state,{size:amount,alpha,duration:.45,ease:motionConfig.roll,
      onUpdate:()=>{
        el.style.scale=item.state.size;
        el.style.opacity=item.state.alpha;
      },
      onComplete:()=>{
        if (amount!==1) return;
        el.style.scale=item.scale;
        el.style.opacity=item.opacity;
        targets.delete(el);
      }});
  }
  function leave() {
    if (!current) return;
    for (const el of targets.keys()) set(el,1,1);
    current=undefined;
  }
  scope.listen(document,'pointerover',e=>{
    if (e.pointerType!=='mouse') return;
    const card=e.target.closest(selectors);
    if (card===current) return;
    leave();
    if (!card || card.closest('#live,[data-fx-dragging]')) return;
    const group=[card.previousElementSibling,card,card.nextElementSibling]
      .filter(el=>el?.matches(selectors));
    if (group.length<2) return;
    current=card;
    for (const el of group) {
      if (el!==card) set(el,.985,.91);
      else {
        const img=el.querySelector('.grid-car img,.podium-photo.car,.news-visual img,.video-cover img');
        if (img) set(img,1.06,1);
      }
    }
  });
  scope.listen(window,'blur',leave);
  scope.listen(window,'scroll',leave,{passive:true,capture:true});
  scope.listen(document,'pointerleave',leave);
  scope.listen(window,'hashchange',reset);
  scope.clean(reset);
}
