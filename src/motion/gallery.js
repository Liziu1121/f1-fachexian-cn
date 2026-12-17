// The site's snap points, arrow buttons and horizontal touch scrolling remain
// native. Only an actual horizontal mouse drag suppresses the following click.
function teamRail(rail,scope) {
  if (!rail) return;
  const section=rail.closest('.grid-showcase');
  const state={progress:0};
  const snap=rail.style.scrollSnapType;
  const cards=[...rail.children];
  let span=0,manual=false,drag,block=false,coast,timeout,skew;
  const release=()=>{ rail.style.scrollSnapType=snap; };
  const measure=()=>{ span=Math.max(0,rail.scrollWidth-rail.clientWidth); };
  measure();
  if (!span) return;
  const stop=()=>{
    if (coast) gsap.ticker.remove(coast);
    coast=undefined;
    if (skew) skew(0);
    release();
  };
  const takeOver=()=>{ manual=true; stop(); };
  scope.listen(section,'focusin',takeOver);
  scope.listen(section,'keydown',takeOver);
  scope.listen(rail,'wheel',e=>{if (e.shiftKey || Math.abs(e.deltaX)>Math.abs(e.deltaY)) takeOver();},{passive:true});
  scope.listen(section,'pointerdown',e=>{
    takeOver();
    block=false;
    if (e.pointerType!=='mouse' || e.button!==0 || !rail.contains(e.target) ||
        e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    drag={start:e.clientX,top:e.clientY,x:e.clientX,at:e.timeStamp,id:e.pointerId,left:rail.scrollLeft,speed:0};
  });
  scope.listen(rail,'dragstart',e=>{ if (drag) e.preventDefault(); });
  scope.listen(window,'pointermove',e=>{
    if (!drag || e.pointerId!==drag.id) return;
    const dx=e.clientX-drag.start;
    if (!block) {
      if (Math.abs(dx)<6 || Math.abs(dx)<Math.abs(e.clientY-drag.top)) return;
      rail.setPointerCapture(drag.id);
      block=true;
      rail.dataset.fxDragging='';
      rail.style.scrollSnapType='none';
      if (!skew) {
        const tilt={x:0};
        const set=gsap.quickSetter(cards,'skewX','deg');
        skew=follow(tilt,'x',{onUpdate:()=>set(tilt.x),onComplete:()=>{
          if (!tilt.x) cards.forEach(c=>c.style.removeProperty('transform'));
        }});
      }
      const tracking=drag;
      coast=(_,dt)=>{
        if (drag===tracking) {
          rail.scrollLeft=tracking.left+tracking.start-tracking.x;
        } else {
          const dx=tracking.speed*185*(1-Math.exp(-dt/185));
          tracking.speed*=Math.exp(-dt/185);
          tracking.pos=gsap.utils.clamp(0,span,tracking.pos+dx);
          rail.scrollLeft=tracking.pos;
          if (Math.abs(tracking.speed)<.018 || tracking.pos===0 || tracking.pos===span) return stop();
        }
        skew(gsap.utils.clamp(-3,3,tracking.speed*1.3));
      };
      gsap.ticker.add(coast);
    }
    const elapsed=Math.max(1,e.timeStamp-drag.at);
    drag.speed+=((drag.x-e.clientX)/elapsed-drag.speed)*(1-Math.exp(-elapsed/38));
    drag.x=e.clientX;
    drag.at=e.timeStamp;
  },{passive:true});
  function up(e) {
    if (!drag || e.pointerId!==drag.id) return;
    if (block) {
      delete rail.dataset.fxDragging;
      drag.pos=drag.left+drag.start-drag.x;
      if (e.timeStamp-drag.at>90 || e.type==='pointercancel') drag.speed=0;
      clearTimeout(timeout);
      timeout=setTimeout(()=>{block=false;},80);
    }
    drag=undefined;
  }
  scope.listen(window,'pointerup',up);
  scope.listen(window,'pointercancel',up);
  scope.listen(window,'blur',()=>{
    drag=undefined;
    block=false;
    delete rail.dataset.fxDragging;
    stop();
  });
  scope.listen(rail,'click',e=>{
    if (block && e.detail) { e.preventDefault(); e.stopPropagation(); block=false; }
  },{capture:true});
  scope.clean(()=>{
    stop();
    skew?.tween.kill();
    clearTimeout(timeout);
    delete rail.dataset.fxDragging;
    cards.forEach(c=>c.style.removeProperty('transform'));
  });
  const gap=Math.max(0,Math.min(40,parseFloat(getComputedStyle(section).marginBottom)-3));
  if (gap>0) {
    const hold=ScrollTrigger.create({
      trigger:rail,start:'top 59%',end:'+='+gap,pin:true,pinSpacing:false,pinType:'transform',
      invalidateOnRefresh:true,
      onRefresh:()=>{rail.parentElement.style.height=rail.getBoundingClientRect().height+'px';}
    });
    const spacer=rail.parentElement;
    gsap.fromTo(spacer,{y:0},{y:()=>hold.start-hold.end,ease:'none',immediateRender:false,
      scrollTrigger:{trigger:section,start:()=>hold.end,end:()=>Math.max(hold.end+1,Math.min(hold.end+130,ScrollTrigger.maxScroll(window))),
        invalidateOnRefresh:true,scrub:motionConfig.scrub}});
  }
  gsap.to(state,{progress:1,ease:'none',
    scrollTrigger:{trigger:section,start:'clamp(top 89%)',end:'clamp(bottom 47%)',
      scrub:motionConfig.scrub, invalidateOnRefresh:true, onRefresh:measure,
      onLeaveBack:()=>{if (!drag && !coast) manual=false;},onScrubComplete:()=>{if(!manual)release();}},
    onUpdate:()=>{
      if (manual) return;
      rail.style.scrollSnapType=state.progress>0 && state.progress<1 ? 'none' : snap;
      rail.scrollLeft=span*state.progress;
    }
  });
}

// Preserve the mirror's own opacity blends and image crop transforms. Only
// the moving portion receives a depth offset or a transient speed impulse.
function flyBy(page,scope,desktop) {
  const entries=[];
  const impulse={speed:0};
  const ease=gsap.parseEase('expo.out');
  const overlap=motionConfig.overlap;
  const strength=desktop?1:.48;
  const limits=gsap.utils.clamp(0,1);
  function paint(entry) {
    const {img,state}=entry;
    const speed=impulse.speed;
    const inbound=1-ease(limits(state.p/(.36+overlap/2)));
    const outbound=1-ease(limits((1-state.p)/(.24+overlap/2)));
    const depth=(inbound+outbound)*strength;
    const amount=(outbound-inbound)*strength;
    if (speed<.002 || state.p<=0 || state.p>=1) {
      if (entry.active) {
        img.style.transform=entry.baseTransform;
        img.style.filter=entry.baseFilter;
        delete img.dataset.fxDriving;
        entry.active=false;
      }
      return;
    }
    const gain=limits(speed*3);
    const blur=2.4*limits((speed-.34)/.66)*strength;
    const scale=1-depth*.22*gain+speed*.017*strength;
    if (!entry.active) img.dataset.fxDriving='';
    img.style.transform=`perspective(1200px) translate3d(${14*amount*gain}%,0,0) rotateX(${depth*6*gain}deg) rotateZ(${amount*2*gain}deg) scale(${scale})`+
      (img.hasAttribute('data-glide')?' translate3d(0,var(--glide,0px),0) scale(1.045)':'');
    if (blur>.02) img.style.filter=`blur(${blur}px)`;
    else img.style.filter=entry.baseFilter;
    entry.active=true;
  }
  const steps=page.querySelectorAll('[data-flow-step]');
  page.querySelectorAll('[data-flow-frame],.chapter-lead img[data-car],.story-image img[data-car]').forEach((img,i)=>{
    const trigger=img.matches('[data-flow-frame]') ? steps[i] : img.parentElement;
    if (!trigger) return;
    const entry={img,state:{p:0},baseTransform:img.style.transform,baseFilter:img.style.filter};
    entries.push(entry);
    gsap.to(entry.state,{p:1,ease:'none',onUpdate:()=>paint(entry),
      scrollTrigger:{trigger,start:'top bottom',end:'bottom top',scrub:motionConfig.focusScrub}});
  });
  if (!entries.length) return;
  const speed=follow(impulse,'speed',{onUpdate:()=>entries.forEach(paint)});
  scope.clean(()=>{impulse.speed=0;entries.forEach(paint);});
  return value=>{
    if (!value && impulse.speed<.002) {
      speed.tween.pause();
      impulse.speed=0;
      entries.forEach(paint);
    } else speed(limits(Math.abs(value)/29));
  };
}
