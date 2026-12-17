// Give the existing horizontal list a short dwell within its original gap.
// Its snap points, keyboard control and arrow handlers belong to the site.
function teamRail(rail, scope) {
  if (!rail || rail.scrollWidth<=rail.clientWidth || rail.clientWidth===0) return;
  const state={progress:0};
  let manual = false;
  const snap = rail.style.scrollSnapType;
  const release = () => { rail.style.scrollSnapType=snap; };
  const takeOver = () => { manual=true; release(); };
  const section=rail.closest('.grid-showcase');
  for (const key of ['pointerdown','focusin','keydown']) scope.listen(section,key,takeOver);
  scope.listen(rail,'wheel',e=>{if (e.shiftKey || Math.abs(e.deltaX)>Math.abs(e.deltaY)) takeOver();},{passive:true});
  scope.clean(release);
  const gap=Math.max(0,Math.min(40,parseFloat(getComputedStyle(section).marginBottom)-3));
  if (gap>0) {
    const hold=ScrollTrigger.create({
      trigger:rail, start:'top 59%',end:'+='+gap,
      pin:true, pinSpacing:false, pinType:'transform', invalidateOnRefresh:true,
      // ScrollTrigger normally rounds the spacer to integer layout pixels.
      onRefresh:()=>{rail.parentElement.style.height=rail.getBoundingClientRect().height+'px';}
    });
    // Unwind the pin offset before the next block reaches the reading area.
    const spacer=rail.parentElement;
    gsap.fromTo(spacer,{y:0},{y:()=>hold.start-hold.end,ease:'none',immediateRender:false,
      scrollTrigger:{trigger:section,start:()=>hold.end,end:()=>Math.max(hold.end+1,Math.min(hold.end+130,ScrollTrigger.maxScroll(window))),
        invalidateOnRefresh:true,scrub:motionConfig.scrub}});
  }
  gsap.to(state,{progress:1,ease:'none',
    scrollTrigger:{trigger:section,start:'clamp(top 89%)',end:'clamp(bottom 47%)',
      scrub:motionConfig.scrub, invalidateOnRefresh:true,
      onLeaveBack:()=>{manual=false;},onScrubComplete:release},
    onUpdate:()=>{
      if (manual) return;
      rail.style.scrollSnapType=state.progress>0 && state.progress<1 ? 'none' : snap;
      rail.scrollLeft=(rail.scrollWidth-rail.clientWidth)*state.progress;
    }
  });
}

function readingMotion(page, scope, limits, desktop) {
  const headings = '.page-title,.chapter-block-head h2,.story-copy h2,.feature-heading,.board-podium-heading h2,.garage-section-head h2,.champion-copy h2,.news-archive h2';
  const sentences = '.story-copy>p,.chapter-lead-copy>p,.news-intro,.section-head>p,.garage-note';
  const numbers = '.editorial-stats b,.calendar-season b,.garage-metrics dd';
  const images = '.story-image img,.chapter-lead img,.news-visual img,.video-card .video-cover img,.grid-car img';
  const grid = '.news-card,.video-card,.rule-item,.weekend-session,.compare-driver,.following-round';
  const selectors = [headings,sentences,numbers,images,grid].join(',');
  const seen = new WeakSet();
  const active = new Map();
  const depths = new WeakMap();
  const velocity = {skew:0, lift:0};
  const options = {duration:.46,ease:motionConfig.enter,onUpdate:applyVelocity};
  const skew = gsap.quickTo(velocity,'skew',options);
  const lift = gsap.quickTo(velocity,'lift',options);
  const signed = gsap.utils.clamp(-1,1);
  function applyVelocity() {
    const still = Math.abs(velocity.skew)+Math.abs(velocity.lift)<.005;
    for (const [node,info] of active) {
      if (info.image) {
        // Individual translation preserves native image hover and crop transforms.
        node.style.translate = still ? info.translate : '0 '+(info.depth.value*Math.abs(velocity.lift)/limits.lift)+'%';
      } else {
        node.style.transform = still ? info.transform :
          `translate3d(0,${velocity.lift*info.factor}px,0) skewX(${velocity.skew}deg)`;
      }
    }
  }
  function change(speed) {
    if (!active.size) return;
    skew(signed(speed/68)*limits.skew);
    lift(signed(speed/40)*limits.lift);
  }
  function remove(el) {
    const item=active.get(el);
    if (!item) return;
    if (item.image) el.style.translate=item.translate;
    else el.style.transform=item.transform;
    active.delete(el);
  }
  const watch = new IntersectionObserver(entries=>{
    let rank=0;
    for (const {target:el,isIntersecting} of entries) {
      if (!isIntersecting || !el.isConnected) { remove(el); continue; }
      const img=el.matches(images);
      if (img || el.matches(grid)) {
        if (active.has(el)) continue;
        const i = Array.prototype.indexOf.call(el.parentElement.children,el);
        const info = {image:img, factor:[.4,1,-.55][i%3],
          transform:el.style.transform,translate:el.style.translate};
        active.set(el,info);
        if (img) {
          // Attach once; the mutable progress is shared by repeat visits.
          if (!depths.has(el)) {
            const depth={value:0};
            depths.set(el,depth);
            scope.run(()=>{
              gsap.fromTo(depth,{value:-limits.depth},{value:limits.depth,ease:'none',
                scrollTrigger:{trigger:el.parentElement,start:'top bottom',end:'bottom top',scrub:motionConfig.scrub}});
            });
          }
          info.depth=depths.get(el);
        }
      } else watch.unobserve(el);
      if (seen.has(el)) continue;
      seen.add(el);
      const delay=Math.min(3,rank++)*motionConfig.stagger.card;
      scope.run(()=>{
        if (img) {
          gsap.fromTo(el,{clipPath:'inset(100% 0% 0% 0%)'},
            {clipPath:'inset(0% 0% 0% 0%)',duration:.8,delay,ease:motionConfig.enter,clearProps:'clipPath'});
        } else if (el.matches(headings)) revealText(el,'line',scope,delay);
        else if (el.matches(sentences)) revealText(el,'sentence',scope,delay);
        else if (el.matches(numbers)) revealText(el,'count',scope,delay);
      });
    }
  });
  function register(root) {
    if (root.nodeType!==1 || root.closest('[data-fx-layer],[data-fx-text],.hero,.live-page,.pin-spacer')) return;
    if (root.matches(selectors)) watch.observe(root);
    root.querySelectorAll(selectors).forEach(el=>{
      if (!el.closest('.hero')) watch.observe(el);
    });
  }
  register(page);
  if (desktop) teamRail(page.querySelector('#teamRail'),scope);
  const additions = new MutationObserver(records=>{
    for (const record of records) for (const node of record.addedNodes) register(node);
  });
  additions.observe(page,{childList:true,subtree:true});
  scope.clean(()=>{
    additions.disconnect();
    watch.disconnect();
    for (const node of active.keys()) remove(node);
  });
  return change;
}
