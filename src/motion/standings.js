// The original glyphs, punctuation and units stay in the source text. Only
// aria-hidden rollers move, so even formatted decimals need no numeric conversion.
function rollMetric(el,scope) {
  if (el.childNodes.length!==1 || el.firstChild.nodeType!==Node.TEXT_NODE ||
      !/^[^0-9]{0,5}\d[\d.,\s]*[^0-9]{0,9}$/u.test(el.textContent.trim())) return;
  const run=textPieces(el.firstChild,'count');
  if (!run) return;
  const digits=run.faces.filter(f=>/^\d$/.test(f.dataset.fxFace));
  const done=()=>{run.restore();scope.forget(done);};
  scope.clean(done);
  digits.forEach((f,i)=>{
    const steps='0123456789'.indexOf(f.dataset.fxFace)||10;
    f.dataset.fxReel=['0',...'1234567890'.slice(0,steps)].join('\n');
    gsap.to(f,{yPercent:-100*steps,duration:motionConfig.tower.roll,
      delay:Math.min(i,6)*.024,ease:'power3.out',onComplete:i===digits.length-1?done:undefined});
  });
}

function enterRow(row,index,scope,width) {
  if (!row.isConnected || row.hasAttribute('data-fx-row')) return;
  const {tower,enter}=motionConfig;
  const cells=[...row.cells];
  if (!cells.length) return;
  const edge=getComputedStyle(cells[0]).borderBottomColor;
  const draw=!!row.nextElementSibling;
  row.dataset.fxRow='';
  const bodies=cells.map(cell=>{
    const mask=document.createElement('span');
    mask.dataset.fxCell='';
    const body=document.createElement('span');
    body.append(...cell.childNodes);
    mask.append(body);
    cell.append(mask);
    return body;
  });
  const line=draw ? layer('separator',cells[0],'i') : null;
  if (line) Object.assign(line.style,{backgroundColor:edge,width:width+'px'});
  const done=()=>{
    line?.remove();
    for (const body of bodies) body.parentNode?.replaceWith(...body.childNodes);
    delete row.dataset.fxRow;
    scope.forget(done);
  };
  scope.clean(done);
  const tl=gsap.timeline({onComplete:done});
  if (line) tl.fromTo(line,{scaleX:0},{scaleX:1,duration:.48,ease:enter},index*tower.line);
  tl.fromTo(bodies,{yPercent:100},{yPercent:0,duration:.5,stagger:tower.column,ease:enter},index*tower.row);
}

function fillMeter(fill,scope) {
  const spark=layer('spark',fill,'i');
  fill.dataset.fxFill='';
  const done=()=>{
    spark.remove();
    delete fill.dataset.fxFill;
    scope.forget(done);
  };
  scope.clean(done);
  gsap.timeline({onComplete:done})
    .fromTo(fill,{scaleX:0},{scaleX:1,duration:motionConfig.tower.roll,
      ease:'power3.out',clearProps:'transform'},0)
    .fromTo(spark,{opacity:.78},{opacity:0,duration:.44,ease:motionConfig.enter},.86);
}

function mountStandings(page,scope) {
  const metrics='.editorial-stats b,.calendar-season b,.garage-metrics dd,.form-profile dd,'+
    '.archive-totals b,.following-metrics dd,.podium-label .numeric,.race-facts b,.track-facts b,.duel-totals strong';
  const rows='.table-wrap tbody tr';
  const selector=[metrics,rows,'.form-bar i'].join(',');
  const seen=new WeakSet();
  const view=new IntersectionObserver(entries=>{
    const rank=new Map();
    scope.run(()=>{
      for (const {target:el,isIntersecting,boundingClientRect} of entries) {
        if (!isIntersecting || !el.isConnected || seen.has(el)) continue;
        view.unobserve(el);
        seen.add(el);
        if (el.matches(rows)) {
          const n=rank.get(el.parentNode)||0;
          rank.set(el.parentNode,n+1);
          enterRow(el,n,scope,boundingClientRect.width);
        } else if (el.matches('.form-bar i')) fillMeter(el,scope);
        else rollMetric(el,scope);
      }
    });
  });
  function collect(root,add) {
    if (root.nodeType!==1 || root.closest('[data-fx-text],[data-fx-row],[data-fx-layer]')) return;
    const watch=el=>{if (!seen.has(el)) add?view.observe(el):view.unobserve(el);};
    if (root.matches(selector)) watch(root);
    root.querySelectorAll(selector).forEach(watch);
  }
  collect(page,true);
  const changes=new MutationObserver(records=>{
    for (const record of records) {
      for(const item of record.removedNodes) collect(item,false);
      for(const item of record.addedNodes) collect(item,true);
    }
  });
  changes.observe(page,{childList:true,subtree:true});
  scope.clean(()=>{changes.disconnect();view.disconnect();});
  tableFocus(page,scope);
}

// A single underlay per hovered table, behind the original links and badges.
// Relative row offsets keep the highlighter aligned with native horizontal scroll.
function tableFocus(page,scope) {
  let current,wrap,bar,move,stretch,fade,preview,previewX,previewY;
  const rows='.table-wrap tbody tr';
  function clear() {
    if (!current) return;
    delete current.dataset.fxFocus;
    const cells=current.querySelectorAll('td:first-child,td:last-child');
    gsap.to(cells,{x:0,duration:.36,ease:motionConfig.roll,overwrite:true,clearProps:'transform'});
    current=undefined;
    fade(0);
    previewX?.tween.kill();
    previewY?.tween.kill();
    if (preview) {gsap.killTweensOf(preview); preview.remove();}
    preview=undefined;
  }
  function release() {
    if (!wrap) return;
    if (current) delete current.dataset.fxFocus;
    current=undefined;
    preview?.remove();
    for (const cell of wrap.querySelectorAll('td:first-child,td:last-child')) {
      gsap.killTweensOf(cell,'x');
      cell.style.removeProperty('transform');
    }
    for (const quick of [move,stretch,fade,previewX,previewY]) quick?.tween.kill();
    delete wrap.dataset.fxTable;
    bar.remove();
    wrap=undefined;
  }
  scope.listen(page,'pointerover',event=>{
    if (event.pointerType!=='mouse') return;
    const row=event.target.closest(rows);
    if (row===current) return;
    clear();
    if (!row) return;
    const container=row.closest('.table-wrap');
    if (wrap!==container) {
      release();
      wrap=container;
      wrap.dataset.fxTable='';
      bar=layer('table-focus',wrap);
      bar.style.width=row.closest('table').offsetWidth+'px';
      gsap.set(bar,{y:row.offsetTop,scaleY:row.offsetHeight});
      move=follow(bar,'y');
      stretch=follow(bar,'scaleY');
      fade=follow(bar,'opacity',{duration:.18});
    }
    current=row;
    row.dataset.fxFocus='';
    move(row.offsetTop);
    stretch(row.offsetHeight);
    fade(1);
    scope.run(()=>gsap.to(row.querySelectorAll('td:first-child,td:last-child'),
      {x:6,duration:.33,ease:motionConfig.roll,overwrite:true}));
    const photo=row.querySelector('img:not(.team-logo):not(.driver-number img):not([aria-hidden="true"])');
    if (photo?.complete && photo.naturalWidth && matchMedia('(min-width:768px)').matches) {
      preview=layer('preview',document.body);
      preview.append(photo.cloneNode());
      gsap.set(preview,{x:event.clientX+18,y:event.clientY+12});
      previewX=follow(preview,'x');
      previewY=follow(preview,'y');
      gsap.fromTo(preview,{clipPath:'inset(100% 0 0)'},{clipPath:'inset(0% 0 0)',duration:.36});
    }
  });
  scope.listen(page,'pointermove',e=>{
    if (!preview) return;
    previewX(e.clientX+(e.clientX>innerWidth-205?-194:18));
    previewY(e.clientY+(e.clientY>innerHeight-132?-120:12));
  },{passive:true});
  scope.listen(page,'pointerleave',clear);
  scope.listen(window,'blur',clear);
  scope.clean(release);
}
