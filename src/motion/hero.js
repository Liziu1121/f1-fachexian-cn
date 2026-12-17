function mountHero(hero, scope, limits, first) {
  const art = hero.querySelector('.driver-art');
  const orbit = art?.querySelector('.satellites');
  if (!art) return;
  // The existing offscreen ink renderer owns the helmet mask. Leave the
  // portrait, its registration and the pointer coordinate system alone.
  const intro = document.getElementById('grid-ignition');
  if (first && intro?.classList.contains('starting')) {
    gsap.fromTo(intro, {clipPath:'inset(0% 0 0)'}, {clipPath:'inset(0% 0 100%)',
      duration:.5,delay:.24,ease:motionConfig.transition});
    const reveal = gsap.timeline({defaults:{ease:motionConfig.enter}});
    reveal.fromTo(hero, {clipPath:'circle(0% at 65% 45%)'},
      {clipPath:'circle(120% at 65% 45%)',duration:.79,clearProps:'clipPath'},.22);
    reveal.fromTo(art.querySelector('svg'), {scale:1.08},
      {scale:1,duration:motionConfig.aperture,transformOrigin:'center',clearProps:'transform,transformOrigin'},0);
    reveal.fromTo(hero.querySelectorAll('.hero-copy .eyebrow,.hero-copy .page-title,.hero-copy p,.hero-actions'),
      {yPercent:110,clipPath:'inset(0 0 100% 0)'},
      {yPercent:0,clipPath:'inset(0 0 0% 0)',stagger:motionConfig.stagger.line,
        duration:.44,clearProps:'clipPath,transform'},.34);
    const finish = () => reveal.progress(1);
    for (const key of ['pointerdown','wheel','keydown','touchstart']) scope.listen(window,key,finish,{once:true,passive:true});
  }
  const canvas = layer('terrain',art,'canvas');
  scope.clean(()=>canvas.remove());
  const pen = canvas.getContext('2d');
  if (!pen) return;
  const {radius,opacity} = motionConfig.field;
  const stroke = getComputedStyle(hero).color;
  let width, height, step, left, top, visible = false, last = -1;
  const resize = () => {
    width = art.clientWidth;
    height = art.clientHeight;
    left = hero.offsetLeft;
    top = parseFloat(getComputedStyle(hero).top) || 0;
    step = Math.max(24,Math.min(width,height)/22);
    const scale = Math.min(devicePixelRatio,1.5);
    canvas.width = Math.round(width*scale);
    canvas.height = Math.round(height*scale);
    pen.setTransform(scale,0,0,scale,0,0);
    pen.globalAlpha = opacity;
    pen.strokeStyle = stroke;
    pen.lineWidth = .85;
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(art);
  scope.clean(()=>resizeObserver.disconnect());

  const point = {x:-radius,y:-radius,power:0};
  let strength = 0;
  scope.listen(hero,'pointermove',e=>{
    if (!width) return;
    point.x = e.clientX-left;
    point.y = e.clientY-top;
    strength = 1;
  },{passive:true});
  scope.listen(hero,'pointerleave',()=>{ strength=0; });
  function draw(time) {
    if (!visible || !width || document.hidden || time-last < (point.power>.02 ? .006 : .048)) return;
    const dt = Math.min(.1,time-last);
    last = time;
    point.power += (strength-point.power)*(1-Math.exp(-dt*(strength ? 14 : 5)));
    pen.clearRect(0,0,width,height);
    pen.beginPath();
    for (let row=-7; row<=height/step+7; row++) {
      for (let x=-32; x<width+40; x+=9) {
        const t = row*.14;
        const y = row*step + Math.sin(x*.005+t+time*.12)*step*1.6
          + Math.cos(x*.008-t*1.5-time*.085)*step*.73
          + Math.sin(x*.0024-t*1.1+time*.09)*step*2.4;
        const dx = x-point.x, dy = y-point.y;
        const d = Math.sqrt(dx*dx+dy*dy);
        const force = d<radius ? point.power*(1-d/radius)**2*(1.32+.28*Math.cos(.062*d-5*time)) : 0;
        const px = x+dx*force, py = y+dy*force;
        if (x< -30) pen.moveTo(px,py);
        else pen.lineTo(px,py);
      }
    }
    pen.stroke();
  }
  // The existing SVG owns its rotation. Translate the nested orbit instead.
  const float = orbit && gsap.fromTo(orbit.querySelectorAll('.orbit'),
    {y:-limits.float},{y:limits.float,duration:motionConfig.floatPeriod/2,
    ease:'sine.inOut',repeat:-1,yoyo:true,paused:true});
  const view = new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    float?.paused(!visible);
    if (visible) gsap.ticker.add(draw);
    else gsap.ticker.remove(draw);
  });
  view.observe(hero);
  scope.clean(()=>{view.disconnect(); gsap.ticker.remove(draw);});
}
