// The site replaces tabs and whole lists with new nodes. Capture on the
// bubbling action's way in, then match the new nodes by their existing keys.
function mountSwitches(page,scope,refresh) {
  const controls='.tab:not([data-grid-step]),.garage-tab,.session-link,#ruleTabs button,[role="tab"]';
  const selected='[aria-current]:not([aria-current="false"]),[aria-pressed="true"],[aria-selected="true"]';
  const cards='.podium-card,.calendar-row,.rule-item,.weekend-session,.following-round,.compare-driver,.news-card,.video-card';
  let pending,timer,fade,flight,box,move;
  const keys=new Map();
  function stop() {
    clearTimeout(timer);
    flight?.progress(1);
    fade?.kill();
    move?.progress(1);
    box?.remove();
    pending=flight=fade=move=box=undefined;
    for (const [node,prior] of keys) {
      if (prior===null) node.removeAttribute('data-flip-id');
      else node.setAttribute('data-flip-id',prior);
      delete node.dataset.fxFlipping;
    }
    keys.clear();
  }
  function visibleCards() {
    const list=[];
    let index=0;
    for (const el of page.querySelectorAll(cards)) {
      index++;
      const r=el.getBoundingClientRect();
      if (!r.width || r.bottom<0 || r.top>innerHeight) continue;
      if (!keys.has(el)) keys.set(el,el.getAttribute('data-flip-id'));
      const identity=el.dataset.detail || el.getAttribute('href') ||
        el.querySelector('a[href]')?.getAttribute('href') || index;
      el.dataset.flipId='fx-'+el.classList[0]+'-'+identity;
      el.dataset.fxFlipping='';
      list.push(el);
    }
    return list;
  }
  function position(rect) {
    Object.assign(box.style,{left:rect.left+'px',top:rect.top+'px',
      width:rect.width+'px',height:rect.height+'px'});
  }
  function capture(event) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
    const tab=event.target.closest(controls);
    const details=event.target.closest('summary')?.parentElement;
    const list=event.type==='change' && event.target.matches('select');
    if (!tab && !details && !list) return;
    if (tab?.matches(selected) || tab?.matches('[target="_blank"],[download],:disabled')) return;
    stop();
    const group=tab?.parentElement;
    const from=group?.querySelector(selected);
    let pill;
    if (from) {
      const style=getComputedStyle(from);
      box=layer('pill',document.body);
      Object.assign(box.style,{borderRadius:style.borderRadius,background:style.backgroundColor,
        border:style.border,opacity:'.62'});
      position(from.getBoundingClientRect());
      pill=Flip.getState(box,{simple:true});
    }
    const items=visibleCards();
    const before=items.length?Flip.getState(items,{simple:true}):null;
    pending={pill,before,group,groupId:group?.id,groupIndex:group?[...page.querySelectorAll('.switcher')].indexOf(group):-1};
    timer=setTimeout(stop,950);
    if (!tab?.matches('a[href]')) gsap.ticker.add(apply,true);
  }
  function apply() {
    if (!pending) return;
    const {pill,before,group,groupId,groupIndex}=pending;
    pending=undefined;
    const now=group?.isConnected?group:groupId?document.getElementById(groupId):page.querySelectorAll('.switcher')[groupIndex];
    const next=now?.querySelector(selected);
    const config={duration:.65,ease:motionConfig.transition,nested:true,scale:true};
    if (pill && next) {
      position(next.getBoundingClientRect());
      flight=Flip.from(pill,{...config,absolute:true});
      fade=gsap.to(box,{opacity:0,delay:.44,duration:.21,ease:motionConfig.enter});
    } else box?.remove();
    // Cards remain in-flow; only the indicator may leave its original box.
    if (before) {
      const targets=visibleCards();
      if (targets.length) move=Flip.from(before,{...config,targets,prune:true});
    }
    clearTimeout(timer);
    timer=setTimeout(stop,700);
    refresh();
  }
  scope.listen(page,'click',capture,{capture:true});
  scope.listen(page,'change',capture,{capture:true});
  scope.listen(window,'hashchange',apply);
  scope.listen(window,'scroll',()=>{if (box && !pending) fade?.progress(1);},{passive:true});
  scope.clean(()=>{gsap.ticker.remove(apply);stop();});
}
