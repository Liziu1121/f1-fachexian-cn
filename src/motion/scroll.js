function readingMotion(page, scope, limits, desktop) {
  const headings = '.page-title,.chapter-block-head h2,.story-copy h2,.feature-heading,.board-podium-heading h2,.garage-section-head h2,.champion-copy h2,.news-archive h2';
  const sentences = '.story-copy>p,.chapter-lead-copy>p,.news-intro,.section-head>p,.garage-note';
  const fly=flyBy(page,scope,desktop);
  const images = '.news-visual img,.video-card .video-cover img,.grid-car img';
  const grid = '.news-card,.video-card,.rule-item,.weekend-session,.compare-driver,.following-round';
  const selectors = [headings,sentences,images,grid].join(',');
  const seen = new WeakSet();
  const active = new Map();
  const depths = new WeakMap();
  const velocity = {skew:0, lift:0};
  const options = {...motionConfig.follow,onUpdate:applyVelocity};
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
        node.style.willChange=still?'':'transform';
        node.style.transform = still ? info.transform :
          `translate3d(0,${velocity.lift*info.factor}px,0) skewX(${velocity.skew}deg)`;
      }
    }
  }
  function change(speed) {
    fly?.(speed);
    if (!active.size && !velocity.skew && !velocity.lift) return;
    skew(signed(speed/68)*limits.skew);
    lift(signed(speed/40)*limits.lift);
  }
  function remove(el) {
    const item=active.get(el);
    if (!item) return;
    if (item.image) el.style.translate=item.translate;
    else {el.style.transform=item.transform;delete el.dataset.fxMoving;}
    el.style.removeProperty('will-change');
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
        if (!img) el.dataset.fxMoving='';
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
      const delay=Math.min(3,rank++)*motionConfig.stagger.card*(1-motionConfig.overlap);
      scope.run(()=>{
        if (img) {
          gsap.fromTo(el,{clipPath:'inset(100% 0% 0% 0%)'},
            {clipPath:'inset(0% 0% 0% 0%)',duration:.8,delay,ease:motionConfig.enter,clearProps:'clipPath'});
        } else if (el.matches(headings)) revealText(el,'line',scope,delay);
        else if (el.matches(sentences)) revealText(el,'sentence',scope,delay);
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
    if (records.some(record=>record.removedNodes.length)) for (const el of active.keys()) {
      if (!el.isConnected) {remove(el);watch.unobserve(el);}
    }
  });
  additions.observe(page,{childList:true,subtree:true});
  scope.clean(()=>{
    additions.disconnect();
    watch.disconnect();
    for (const node of active.keys()) remove(node);
  });
  return change;
}
