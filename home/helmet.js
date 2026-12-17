// A small, self-contained turntable. The shell, shield and aero lip are
// separate surfaces. Coordinates are in helmet radii, +Z faces the visor.
(() => {
  const pi = Math.PI;
  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
  const smooth = v => (v = clamp(v), v*v*(3-2*v));

  // Paint once, then sample the enamel and crown in the same draw call.
  function paint(crown) {
    const canvas = document.createElement('canvas');
    canvas.width = crown ? 1024 : 2048;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    ctx.translate(canvas.width/2, 0);
    const white = '#fffefd', black = '#111324', navy = '#121d58';
    const blue = '#193fa7', red = '#e71227', gold = '#ffb814';
    function path(d, color, width) {
      const p = new Path2D(d);
      if (width) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke(p);
      } else {
        ctx.fillStyle = color;
        ctx.fill(p);
      }
    }
    function box(x, y, w, h, c) {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    }
    function disk(x, y, r, c) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2*pi);
      ctx.fill();
    }
    function label(s, x, y, w, h, color, face = '900') {
      ctx.save();
      ctx.translate(x, y);
      ctx.font = `${face} ${h}px Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.scale(w/ctx.measureText(s).width, 1);
      ctx.fillStyle = color;
      ctx.fillText(s, 0, 0);
      ctx.restore();
    }
    function sides(fn) {
      ctx.save();
      fn();
      ctx.scale(-1, 1);
      fn();
      ctx.restore();
    }
    // Proportions taken from the Schuberth 2026 front/side views. The
    // centre of this texture is the chin, the seam is behind the neck.
    function emblem(x,y,size,side) {
      ctx.save();
      ctx.translate(x,y);
      ctx.scale(size*side,size);
      const shape='M-151 -56 Q-180 -72 -159 -80 L-146 -76 Q-161 -72 -143 -59 Q-117 -91 -53 -98 Q-23 -102 -9 -84 L28 -62 Q51 -29 58 5 L85 26 Q98 30 83 36 L64 31 Q71 43 57 42 L26 29 10 34 -12 31 -9 17 -25 11 -11 -2 -34 1 -25 22 -34 42 -67 52 -83 51 -100 27 -96 20 -80 18 -67 35 -48 26 -54 12 -64 6 Q-107 2 -115 10 L-123 30 -160 54 -171 69 -184 65 -181 53 -192 58 -185 39 -157 9 -160 -16 Q-179 -10 -178 -26 Q-181 -40 -151 -56Z';
      path(shape,white,10);
      path(shape,red);
      path('M-127 -25 Q-131 13 -107 4 L-124 3 -131 21 -155 36 -168 53 -176 50 -150 28 -136 13Z M-45 -75 Q-32 -86 -32 -53 Q-36 -72 -45 -75 M18 -4 Q32 -36 44 -2 Q30 -14 18 -4 M-12 20 L7 6 0 22 M32 5 Q42 21 76 35 L57 32 50 34 40 26Z',white);
      ctx.restore();
    }
    function three(x,y,scale) {
      ctx.save();
      ctx.translate(x,y);ctx.scale(scale,scale);
      path('M-45 -45 H70 L24 0 44 0 -12 55 H-83 L-58 29 H-19 L3 9 H-23 L12 -26 H-67Z',blue);
      ctx.restore();
    }
    function screw(x,y,r) {
      for (const [scale,color] of [[1,'#858da3'],[.92,'#f5f2de'],[.79,'#b4b6c0'],[.59,'#5e6470'],[.47,'#ecedea'],[.27,black]]) disk(x,y,r*scale,color);
      box(x-r*.21,y-r*.045,r*.42,r*.09,'#7b8288');
    }
    box(-1024,0,2048,1024,white);
    if (crown) {
      ctx.translate(0,545);
      ctx.scale(1.046,.976);
      for (const [radius,color] of [[344,'#a2a7b5'],[339,white],[331,red],[325,white],[313,'#ba0913'],[293,'#ee1016']]) disk(0,0,radius,color);
      sides(()=>{
        path('M0 289 C58 293 67 239 84 118 L51 149 39 121 27 146 13 117 0 135Z',white);
        path('M0 255 L16 271 24 247 35 261 47 228 60 242 69 159 52 175 39 148 28 163 12 146 0 154Z',red);
        path('M0 -272 L62 -243 105 -184 160 -211 216 -157 190 -151 265 -62 211 -91 179 -4 195 68 130 151 0 65Z','#c60613');
        path('M92 241 L140 175 209 119 186 77 230 26 198 49 169 81 191 116 125 169Z',white);
        path('M87 184 L135 120 112 85 173 54 132 102 154 122Z',white);
        path('M178 55 Q257 11 250 -51 Q248 -83 195 -79 L122 -65 178 -92 Q270 -121 267 -53 Q264 8 178 55Z',white);
        path('M58 -251 Q143 -233 197 -181 L165 -183 242 -110 196 -120 124 -180 162 -172 Q125 -207 58 -228Z',white);
      });
      // In a top view looking from the rear, the front of the car is up.
      ctx.rotate(pi);
      ctx.translate(0,62);
      ctx.scale(1.145,1.09);
      const heart='M0 180 L-152 -2 Q-167 -25 -133 -74 Q-106 -114 -79 -114 L-36 -114 0 -78 36 -114 79 -114 Q106 -114 133 -74 Q167 -25 152 -2Z';
      path(heart,black,36);
      path(heart,white,15);
      path(heart,'#e51118');
      label('JOHAN',0,20,155,66,black);
      path('M-187 39 H187 L138 119 H-138Z',black);
      path('M-165 51 H165 L129 105 H-129Z',white);
      label('ALWAYS IN OUR HEARTS',0,89,254,32,black);
      return canvas;
    }

    box(-1024,115,2048,5,red);
    box(-1024,219,2048,7,blue);
    box(-1024,238,2048,8,'#818292');
    box(-1024,246,2048,446,'#102d9c');
    box(-1024,659,2048,195,white);
    box(-1024,865,2048,159,navy);
    sides(()=>{
      // Cheek panels and metallic red facets.
      path('M0 692 L230 643 470 598 690 527 800 678 1024 660 V890 L255 926 0 1000Z',white);
      path('M42 681 L225 624 310 760 638 850 233 814 211 765 212 864 127 924 47 752Z',red);
      path('M43 711 L115 754 215 645 192 726 117 785 69 763 115 808 185 756 144 878 94 823Z','#ad0610');
      path('M55 691 L149 691 111 748Z','#fc2818');
      path('M63 790 L123 755 113 790Z','#1f2333');
      path('M42 693 L67 726 118 762 217 687 184 747 122 783 66 749Z','#94071a');
      path('M49 709 L119 761 205 697','#ff927d',3);
      path('M110 808 L176 777 190 795 132 891 151 825 164 808Z','#ffbab4',4);
      for (let j=0;j<6;j++) path(`M${70+j*8} ${786-j*5} l5 ${3+j*5}`,'#c4c4ca',1.7);
      path('M215 741 L286 689 385 712 346 789 282 782 310 765 348 765 363 728 286 717 248 755Z',blue);
      path('M0 994 Q410 891 563 840 T1024 793 L1024 1024 H0Z',navy);
      path('M0 997 Q310 936 467 843 Q740 893 820 865 L1024 860 L1024 916 Q485 923 0 1014Z','#1432a3');
      path('M0 996 Q222 970 470 852 L763 855 1024 830',black,18);
      path('M0 991 Q297 1010 670 950 L1024 901 V1024 H0Z',black);
      path('M1024 265 L748 220 555 239 575 533 766 671 1024 692Z',white);
      path('M945 655 L778 615 643 538 722 279 941 271 850 489Z','#aa0713');
      path('M872 637 L712 579 840 378Z',red);
      ctx.save();
      ctx.translate(556,401);
      ctx.scale(.78,1.11);
      disk(0,0,151,white);
      disk(0,0,145,gold);
      ctx.restore();
      ctx.save();
      ctx.translate(642,396);
      ctx.scale(.76,1.38);
      emblem(0,0,1,-1);
      ctx.restore();
      screw(602,789,46);
      path('M0 98 L190 62 157 363 H0Z','#8c96af');
      path('M0 97 L185 63 150 353 H0Z',white);
    });
    disk(0,180,39,gold);
    emblem(-37,178,.35,1);
    emblem(37,178,.35,-1);
    label('Red Bull',0,290,239,76,'#d51220');
    for (const sign of [-1,1]) {
      const sx=sign*510;
      label('Heineken',sx-64,202,213,65,navy,'bold');
      label('★',sx+67,202,45,58,red);
      label('–0.0–',sx+148,202,95,53,navy);
      label('Ford',sign*292,292,92,39,white,'italic 600');
      label('RACING',sign*292,315,80,20,white);
      label('viaplay',sign*303,756,102,34,black,'italic 600');
      label('MAXVERSTAPPEN',sign*474,810,151,22,black,'italic 600');
      ctx.save();
      ctx.translate(sign*595,708);
      ctx.font='900 169px Arial';
      ctx.scale(.46,1);
      ctx.lineWidth=23;
      ctx.strokeStyle=white;
      ctx.lineJoin='round';
      ctx.textAlign='center';
      ctx.strokeText('Red Bull',0,0);
      ctx.fillStyle='#d00815';
      ctx.fillText('Red Bull',0,0);
      ctx.restore();
    }
    // Front chin and seam-spanning rear insignia.
    disk(0,865,35,black);
    disk(0,865,20,white);
    box(0,824,43,40,white); box(1,846,20,19,black);
    label('Gate',0,947,131,53,black);
    for (const x of [-1024,1024]) {
      ctx.save();ctx.translate(x,0);
      box(-121,118,242,102,white);
      three(0,174,.84);
      label('SCHUBERTH',0,278,163,21,black);
      path('M-113 571 L-58 571 0 623 57 571 H113 L0 672Z M-100 659 H-37 L-56 641 H-72Z M100 659 H37 L56 641 H72Z',navy);
      label('VERSTAPPEN.COM',0,706,200,22,blue,'italic 900');
      for(let i=0;i<4;i++)label('★',(i-1.5)*50,536+Math.abs(i-1.5)*14,43,54,'#b08c56');
      ctx.restore();
    }
    return canvas;
  }

  function shield() {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 512;
    const c = canvas.getContext('2d');
    c.translate(1024,0);
    c.fillStyle='#06091d';
    c.fillRect(-1024,0,2048,512);
    c.fillStyle='#191a3a';
    c.fillRect(-1024,4,2048,100);
    c.fillStyle='#adb2c2';
    c.fillRect(-1024,106,2048,4);
    c.fillStyle='#0c1660';
    c.fillRect(-1024,461,2048,46);
    c.fillStyle='#05061b';
    c.fillRect(-1024,111,2048,350);
    c.textAlign='center';
    c.fillStyle='#fff';
    c.save();
    c.scale(1.84,1);
    c.strokeStyle='#fbfdff';
    c.lineWidth=13;
    c.lineJoin='round';
    c.lineCap='square';
    c.stroke(new Path2D('M-215 88 H-203 A35 35 0 1 0-203 18 H-215 A35 35 0 1 0-215 88Z M-151 88 V18 H-100 A20 20 0 0 1 -100 58 H-122 L-90 88 M-76 88 L-36 17 8 88 M-51 67 H-7 M84 18 H51 A35 35 0 1 0 51 88 H84 M105 18 V88 H167 M248 88 H213 A35 35 0 1 1 213 18 H248 M181 53 H241'));
    c.restore();
    c.font='italic 900 26px Arial';
    c.fillText('VERSTAPPEN.COM',0,495);
    for (const sign of [-1,1]) {
      c.fillStyle='#f8f7f7';
      c.fillRect(sign*754-231,4,462,99);
      c.fillStyle='#121c54';
      c.font='900 61px Arial';
      c.fillText('Mobil 1',sign*679,72);
      c.fillStyle='white';
      c.font='bold 38px Arial';
      c.fillText('TAG Heuer',sign*373,495);
      c.font='italic 24px cursive';
      c.fillText('Max',sign*620,494);
      for(const [r,color] of [[43,'#070d23'],[37,'#787ea3'],[31,'#c9cbe9'],[24,'#1d2854'],[12,'#9195ab']]) {
        c.beginPath();
        c.arc(sign*800,382,r,0,pi*2);
        c.fillStyle=color;c.fill();
      }
    }
    return canvas;
  }

  function mesh() {
    // The shell is a loft. The crown, visor sill, lower air passages and
    // carbon skirt each need their own silhouette in side view.
    const profile = [
      [0,0,0,0],[.008,.20,.235,.24],[.03,.368,.43,.46],[.07,.538,.615,.67],
      [.13,.682,.795,.81],[.21,.778,.936,.96],[.278,.822,.985,1.048],
      [.302,.826,.99,1.057],[.327,.829,.964,1.065],[.40,.852,.971,1.078],
      [.51,.887,.998,1.068],[.57,.884,1.04,1.042],[.625,.876,1.075,1.012],
      [.68,.865,1.118,.965],[.701,.859,1.14,.947],[.76,.852,1.185,.895],
      [.822,.822,1.217,.835],[.878,.79,1.247,.78],[.919,.758,1.267,.724],
      [.95,.743,1.269,.672],[.967,.735,1.255,.644],[.982,.73,1.23,.627],
      [1,.7,1.192,.602]
    ];
    function body(a,t,lift=0) {
      let i=1;
      while (i<profile.length-1 && profile[i][0]<t) i++;
      const p=profile[i-1], q=profile[i], f=(t-p[0])/(q[0]-p[0]);
      const prev=profile[i-2]||p, next=profile[i+1]||q;
      const curve=k=>{
        const m=(q[k]-prev[k])/(q[0]-prev[0]);
        const n=(next[k]-p[k])/(next[0]-p[0]);
        return p[k]+smooth(f)*(q[k]-p[k])+(q[0]-p[0])*f*(1-f)*(m*(1-f)-n*f);
      };
      const face=Math.cos(a), flank=Math.sin(a), front=Math.max(0,face);
      // Tuck in the cheek and flare the chin, with bevels along the two ducts.
      const jaw=smooth((t-.62)/.126)*(1-.8*smooth((t-.887)/.098));
      const arch=smooth((.85-t)/.2)*smooth((t-.5)/.1);
      const channel=front*jaw*Math.exp(-((Math.abs(flank)-.567)**2)/.009);
      const width=curve(1)*.854+front*jaw*.038-.009*arch*(1-front);
      const depth=curve(face>0?2:3);
      const rim=.017*smooth((t-.949)*132)-.009*smooth((t-.984)*100);
      const lip=lift+rim-.042*channel;
      // Give the forehead broader shoulders and allow the cheek panels
      // to converge on a short, flat chin instead of a pointed nose.
      const crown=smooth(t/.22);
      const temple=face*face*crown*(face>0 ? .102+.082*jaw : .143);
      const corner=flank*flank*crown*(face>0 ? .103+.144*jaw : .229);
      const chin=front*jaw*(.052*front*front-.105*flank*flank);
      return [flank*(width*(1+temple)+lip), .92-1.72*t-.052*face*t**3-.075*front**4*t**3,
        face*(depth*(1+corner)+lip)+chin-.045];
    }
    function aperture(x) {
      const top=.306+.031*Math.sin(x*pi*.86)**2;
      const bottom=.675-.055*x*x-.144*x**4;
      return [top,bottom];
    }
    const vertices=[], indices=[];
    // Shorten the fore-aft dimension consistently for all fittings and
    // surfaces before computing their normals, in every orientation.
    const depthScale=.89;
    function grid(kind,nu,nv,sample) {
      const point=(u,v)=>{
        const p=sample(u,v);
        p[2]*=depthScale;
        return p;
      };
      const base=vertices.length/9;
      for (let j=0;j<=nv;j++) for (let i=0;i<=nu;i++) {
        const u=i/nu,v=j/nv, p=point(u,v);
        const diff=(a,b)=>a.map((n,k)=>n-b[k]);
        const [a,b,c]=diff(point(u+.002,v),point(u-.002,v));
        const [d,e,f]=diff(point(u,Math.max(0,v-.015)),point(u,Math.min(1,v+.015)));
        vertices.push(...p,b*f-c*e,c*d-a*f,a*e-b*d,u,kind===0?v**1.4:v,kind);
        if (i<nu && j<nv) {
          const k=base+j*(nu+1)+i;
          indices.push(k,k+1,k+nu+1,k+nu+1,k+1,k+nu+2);
        }
      }
    }
    grid(0,180,108,(u,v)=>body((u-.5)*2*pi,.00001+.99999*v**1.4));
    // A raised rubber bead tracks the top and bottom of the visor.
    for (const edge of [0,1]) {
      grid(7,128,6,(u,v)=>{
        const x=u*2-1, t=aperture(x)[edge]+(edge?1:-1)*(.002+.013*v);
        return body(x*1.34,t,.013+.014*Math.sin(pi*v));
      });
    }
    grid(1,128,44,(u,v)=>{
      const x=u*2-1;
      const a=x*(1.45-.13*(v*2-1)**4);
      const [top,bottom]=aperture(x);
      return body(a,top+(bottom-top)*v,.025+.052*Math.sin(v*pi)**.68);
    });
    // The transparent rear spoiler is trimmed into two swept end plates.
    grid(2,72,14,(u,v)=>{
      const x=2*u-1;
      const p=body(pi+x*(1.03-.11*v),.206+.187*v+.03*x*x,.008);
      const edge=-1.215+.046*x*x+.339*x**6;
      p[2]+=(edge-p[2])*smooth(v)*(1-.35*x**8);
      p[1]+=(.104-.07*x*x)*v;
      return p;
    });
    grid(3,60,3,(u,v)=>{
      const p=body(u*2*pi,1);
      return [p[0]*(1-v),p[1]+v*.13,p[2]*(1-v)];
    });
    // Face shield pivots and the central tab protrude from the shell.
    for (const sign of [-1,1]) {
      // Stepped visor pivot: recessed titanium fastener inside an anodised flange.
      grid(4,64,4,(u,v)=>[sign*(.704+.099*v),.193+.125*Math.sin(2*pi*u),.165+.125*Math.cos(2*pi*u)/depthScale]);
      grid(4,64,16,(u,v)=>{
        const r=.128*(1-v);
        const h=.023*smooth(v*8)+.009*smooth((v-.24)*44)-.014*smooth((v-.5)*36);
        return [sign*(.803+h),.193+r*Math.sin(u*2*pi),.165+r*Math.cos(u*2*pi)/depthScale];
      });
      grid(5,32,18,(u,v)=>{
        const a=sign*(.002+u*(.223-.117*v**2));
        return body(a,.675+.114*v,.018+.071*(1-v)*Math.sin(pi*u)**.45);
      });
      // Tear-off post, with a circular washer on each side of the shield.
      grid(8,32,9,(u,v)=>{
        const r=1-v;
        return body(sign*(1.074+.061*r*Math.cos(2*pi*u)),.475+.024*r*Math.sin(2*pi*u),.092+.027*smooth(v*6));
      });
      // The lower skirt catches a thin edge light; a machined scoop on each
      // cheek opens toward the visor. Both cast shadows into the paint.
      grid(9,64,10,(u,v)=>{
        const a=sign*(.25+u*.804);
        const t=.767-.105*u+.033*Math.sin(2*pi*u)+(.006+.044*Math.sin(pi*u))*v;
        const lift=.003+.03*Math.sin(pi*u)**.55*Math.sin(.5*pi*(1-v));
        return body(a,t,lift);
      });
      for(const [a,t] of [[.48,.009],[.705,.045]]) {
        grid(6,24,16,(u,v)=>{
          const lip=Math.sin(pi*u)**.55*(.009+.047*smooth(v*1.3));
          const p=body(sign*(a+(u-.5)*(.16+.09*v)),t+.047*v,.005+lip);
          p[1]+=1.18*lip;
          return p;
        });
      }
    }
    // Rolled bottom edge; its cross section is independent from the decal.
    grid(10,140,8,(u,v)=>body(u*2*pi,.961+v*.039,.006+.013*Math.sin(pi*v)));
    const shellCount=indices.length;
    grid(-2,1,1,(u,v)=>[u*2-1,1-v*2,0]);
    return {vertices,indices,shellCount};
  }

  const vertex = `
    attribute vec3 point, normal, uvKind;
    uniform mat3 rotation;
    varying vec3 n, uv, model, eye;
    void main() {
      uv = uvKind;
      if (uv.z < -.5) {
        gl_Position=vec4(point.xy,0.,1.);
        return;
      }
      vec3 p = rotation*point;
      n = rotation*normalize(normal + vec3(0.,.000001,0.));
      uv = uvKind;
      model = point;
      eye = vec3(0.,0.,6.)-p;
      gl_Position = vec4(p.xy*(4.28-.56*abs(rotation[1].z)), -p.z, 6.-p.z);
    }`;
  const fragment = `
    precision highp float;
    varying vec3 n, uv, model, eye;
    uniform sampler2D paint, top, visor, trail, paper;
    uniform float progress, clock, reveal, sweepLight;
    uniform vec2 screen;
    float band(float x, float w, float blur) {
      return 1.-smoothstep(w,w+blur,abs(x));
    }
    void main() {
      vec2 here=vec2(gl_FragCoord.x,screen.y-gl_FragCoord.y)/screen;
      float wet=1., rim=0., bloom=0., tint=0., tide=0., shine=0.;
      vec3 pearl=vec3(.65,.78,.86);
      if (reveal<.5) {
        // Noise follows the liquid at large scales but stays anchored to
        // the page at the fibre scale. No fresh random values between frames.
        float side=min(screen.x,screen.y);
        vec2 p=gl_FragCoord.xy/side;
        vec2 wind=vec2(.021,-.033)*clock;
        vec2 ripple=texture2D(paper,1.85*p+wind).rg-.5;
        vec2 curl=texture2D(paper,3.6*p+.25*ripple-wind).rg-.5;
        vec3 grit=texture2D(paper,9.2*p+.33*curl).rgb-.5;
        float tooth=texture2D(paper,gl_FragCoord.xy/256.).b-.5;
        vec2 bend=.055*ripple+.016*curl+.002*grit.rg;
        float d=texture2D(trail,here+bend*side/screen).a;
        float dry=texture2D(trail,here+(bend*.82+.008*curl)*side/screen).a;
        float value=d+(.081*grit.r+.124*curl.x+.015*tooth)*smoothstep(.02,.22,d);
        wet=smoothstep(.31,.54,value);
        float bleed=smoothstep(.105,.39,dry+.14*grit.g*dry);
        rim=band(value-.415,.004,.064)*(.72+.34*grit.g+.09*tooth);
        tide=band(dry+.037*curl.x-.22,.003,.038)*(.57+.49*grit.g);
        bloom=(bleed+.22*tide)*(1.-wet);
        tint=clamp(.54+curl.y+.63*grit.r+.17*tooth,0.,1.);
        pearl=mix(vec3(.31,.45,.58),vec3(.91,.95,.98),tint);
        // A travelling highlight follows the edge of an occasional free drop.
        if (sweepLight>0.) {
          float glint=.5+.5*cos(22.*p.x+13.*p.y-7.*clock);
          shine=sweepLight*(.24+.76*glint*glint);
          pearl=mix(pearl,vec3(.47,.9,1.),shine);
        }
      }
      if (uv.z < -1.5) {
        // Dark indigo wash, translucent back-runs and a thin broken wet edge.
        float a=clamp(wet*.45+bloom*(.27+.32*tint)+rim*(.34+.45*shine)+tide*.2,0.,1.)*(1.-reveal);
        vec3 ink=mix(vec3(.012,.026,.063),pearl,.07*tint+(.58+.39*shine)*rim+.28*tide);
        gl_FragColor=vec4(ink*a,a);
        return;
      }
      float coverage=wet+.26*bloom;
      if (coverage<.005) discard;
      vec3 N = normalize(n);
      vec3 V = normalize(eye);
      vec3 R = reflect(-V,N);
      // Key, cool fill and studio strips are evaluated in camera space.
      // Keep the blue visor dark except where it actually catches a light.
      float edge=pow(clamp(1.-abs(dot(N,V)),0.,1.),3.);
      float key=max(dot(N,normalize(vec3(-.57,.85,.62))),0.);
      float x=R.x, y=R.y;
      float angle=atan(x,R.z);
      float bank=band(y-.66-.19*x,.058,.016)*band(angle+.38,.69,.023);
      float strip=band(angle+1.52+.26*y,.07,.035)*band(y,.58,.048);
      float window=band(angle-1.65+.13*y,.29,.028)*band(y-.16,.46,.024);
      float panes=1.-.76*band(fract(7.*angle+.91*y)-.5,.046,.048);
      float glossier=strip+.42*window*panes+.62*bank;
      float keySheen=pow(max(0.,dot(R,normalize(vec3(-.4,.72,.46)))),18.);
      vec3 lights=vec3(.64,.78,1.)*(.47*glossier+.31*keySheen+.26*edge)
        +vec3(.98,.36,.27)*band(angle-2.22,.058,.12)*band(y,.53,.33);
      float light=.51+.38*key+.085*N.y+.126*abs(N.x)+.074*max(N.z,0.);
      vec3 albedo=texture2D(paint,uv.xy).rgb;
      vec2 cap=vec2(.5)+model.xz*vec2(.652,.527);
      albedo=mix(albedo,texture2D(top,cap).rgb,1.-smoothstep(.106,.122,uv.y));
      float sill=smoothstep(.687,.714,uv.y);
      float shadow=mix(1.,.66+.34*sill,step(.66,uv.y)*smoothstep(.42,1.,model.z));
      vec3 c=albedo*light*shadow+lights;
      if (uv.z>.5 && uv.z<1.5) {
        c=texture2D(visor,uv.xy).rgb*(.79+.23*key)+lights*.27;
        if (uv.y>.217 && uv.y<.901 && abs(uv.x-.5)<.454) {
          float t=(uv.y-.217)/.684;
          float edgeBlue=smoothstep(.21,.94,abs(x));
          vec3 glass=mix(vec3(.006,.013,.048),vec3(.016,.03,.161),edgeBlue);
          glass+=vec3(.018,.041,.142)*band(angle+.73,.16,.58);
          glass+=vec3(.18,.34,.74)*window*panes*.77;
          glass+=vec3(.28,.49,.95)*strip*.74;
          glass+=vec3(.42,.17,.46)*band(angle-1.26,.02,.073);
          glass+=vec3(.086,.131,.34)*band(angle+.57-.1*y,.01,.035);
          glass+=vec3(.081,.094,.19)*band(y-.04-.09*x,.052,.23);
          glass+=vec3(.17,.055,.036)*band(angle-.36+.04*y,.009,.018);
          // Lower horizon and a broken reflection from the pit building.
          float horizon=t-.69+.14*x*x+.048*x;
          float lightsRow=band(fract(angle*14.)-.5,.21,.09);
          glass+=vec3(.044,.056,.127)*band(horizon,.011,.023)*lightsRow;
          glass+=vec3(.07,.1,.18)*band(horizon-.045,.002,.006);
          glass*=.48+.52*smoothstep(.0,.26,t);
          c=glass*.70+lights*.17+.11*edge;
        }
        c+=.3*band(uv.y-.984,.006,.009);
      } else if (uv.z>1.5) {
        vec2 st=uv.xy;
        if (uv.z<2.5) {
          c=vec3(.68,.75,.85)+.32*edge+lights;
          coverage*=.13+.31*edge+.46*band(st.y-.98,.012,.035);
        } else if (uv.z<3.5) c=vec3(.016,.021,.038);
        else if (uv.z<4.5 || (uv.z>7.5 && uv.z<8.5)) {
          float v=st.y;
          float spoke=cos(st.x*37.699);
          float cut=step(.75,v-.035*spoke);
          float faceLight=.42+.28*sin(12.566*st.x+.7)+.15*key;
          float chrome=band(v-.12,.023,.045)+band(v-.49,.054,.029)+band(v-.72,.012,.022);
          float grooves=step(.32,v)*step(v,.42)*(.12+.10*cos(st.x*201.1));
          c=vec3(.034,.047,.082)+vec3(.77,.83,1.)*(chrome*faceLight+grooves+.47*edge);
          c=mix(c,vec3(.022,.025,.04)+.08*step(.74,spoke),cut);
        } else if (uv.z<6.5) {
          float bevel=band(st.x-.5,.027,.028)+band(st.x-.15,.012,.024)+band(st.x-.85,.012,.024);
          c=vec3(.32,.38,.46)+.29*bevel+.48*edge+.24*key+lights;
          coverage*=min(1.,.38+.33*bevel+.46*edge);
          if (uv.z<5.5) {
            c+=.25*band(st.y-.42,.011,.027)+.3*band(st.y-.08,.02,.03);
            float r=length((st-vec2(.61,.23))*vec2(1.1,1.));
            if(r<.156) {
              c=vec3(.026+.57*band(r-.122,.01,.025)+.32*band(r-.07,.01,.012));
              coverage=max(wet,reveal);
            }
          } else if (st.y>.84) {
            c*=.6+.43*band(st.y-.925,.012,.024);
            coverage=max(wet,reveal)*.65;
          }
        } else if (uv.z<7.5 || uv.z>9.5) {
          float edgeSeal=band(st.y-.3,.028,.072);
          float weave=.012*cos(st.y*18.+st.x*1256.)*cos(st.y*18.-st.x*1256.);
          c=vec3(.019,.024,.043)+lights*.39+.19*edgeSeal+weave;
        } else {
          float ridge=band(st.y-.14,.017,.054);
          c=vec3(.024,.036,.072)+lights+.19*ridge;
          c=vec3(.58,.66,.86)+lights+.29*ridge;
          coverage*=(.14+.34*ridge+.26*edge)*smoothstep(0.,.1,st.x)*(1.-smoothstep(.88,1.,st.x));
        }
      }
      // Contour scan follows the geometry, not a flat overlay.
      float sweep = model.y+model.x*.40+model.z*.24-(1.-progress*2.)*1.65;
      float wire = max(band(fract(uv.x*28.)-.5,.012,.033),band(fract(uv.y*14.)-.5,.012,.033));
      vec3 ink=vec3(.04,.065,.1)+vec3(.43,.66,.88)*(wire*.53+edge);
      // Keep livery details in the line drawing as the sweep passes.
      vec3 engrave=abs(texture2D(paint,uv.xy+vec2(.002,.004)).rgb-albedo);
      if (uv.z<.5 && uv.y>.15) ink+=engrave*.62;
      c=mix(ink,c,1.-smoothstep(-.05,.03,sweep));
      c+=band(sweep,.008,.04)*vec3(1.,.19,.12);
      c=mix(c,pearl,(.31+.64*shine)*rim+.08*bloom);
      gl_FragColor=vec4(c*coverage,coverage);
    }`;

  // A seamless pair of turbulent fields bends the edges of each brush
  // stroke. The blue channel keeps the paper tooth stationary as ink spreads.
  function paperTexture() {
    const width=256, data=new Uint8Array(width*width*4);
    let seed=341;
    const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    for(let ch=0;ch<2;ch++) {
      const values=new Float32Array(width*width);
      let weight=.62;
      for(let n=4;n<=128;n*=2) {
        const grid=Float32Array.from({length:n*n},()=>random()-.5);
        for(let y=0;y<width;y++) {
          const t=y*n/width,j=Math.floor(t),v=smooth(t-j);
          const a=j*n,b=(j+1)%n*n;
          for(let x=0;x<width;x++) {
            const s=x*n/width,i=Math.floor(s),u=smooth(s-i),k=(i+1)%n;
            values[y*width+x]+=weight*((1-v)*((1-u)*grid[a+i]+u*grid[a+k])+v*((1-u)*grid[b+i]+u*grid[b+k]));
          }
        }
        weight*=.62;
      }
      for(let i=0;i<values.length;i++) data[i*4+ch]=clamp(.5+values[i])*255;
    }
    for(let i=0;i<data.length;i+=4) {data[i+2]=random()*255;data[i+3]=255;}
    return data;
  }

  function renderer(canvas) {
    const gl=canvas.getContext('webgl',{alpha:true,antialias:true,powerPreference:'low-power'});
    if (!gl) return;
    const program=gl.createProgram();
    for (const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const {vertices,indices,shellCount}=mesh();
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
    ['point','normal','uvKind'].forEach((name,i)=>{
      const loc=gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc,3,gl.FLOAT,false,36,i*12);
    });
    ['paint','top','visor'].forEach((name,i)=>{
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,i===2?shield():paint(i===1));
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.uniform1i(gl.getUniformLocation(program,name),i);
    });
    const rot=gl.getUniformLocation(program,'rotation');
    const scan=gl.getUniformLocation(program,'progress');
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,paperTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.uniform1i(gl.getUniformLocation(program,'paper'),4);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    // Also initialise the sampler for a first frame opened directly in full view.
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.uniform1i(gl.getUniformLocation(program,'trail'),3);
    const uniforms=Object.fromEntries(['screen','clock','reveal','sweepLight'].map(k=>[k,gl.getUniformLocation(program,k)]));
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    const rotate=(yaw,pitch)=>{
      const a=Math.cos(yaw), b=Math.sin(yaw), c=Math.cos(pitch), d=Math.sin(pitch);
      gl.uniformMatrix3fv(rot,false,[a,b*d,-b*c, 0,c,d, b,-a*d,a*c]);
    };
    return ({yaw,pitch,scanLine,expose,field,bounds,now,sweepLight=0,x,y,size})=>{
      if (!expose) gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,field);
      gl.uniform2f(uniforms.screen,canvas.width,canvas.height);
      gl.uniform1f(uniforms.clock,now/1000);
      gl.uniform1f(uniforms.reveal,expose);
      gl.uniform1f(uniforms.sweepLight,sweepLight);
      gl.uniform1f(scan,scanLine);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      if (bounds) {
        if (bounds[2]===0) return;
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(Math.floor(bounds[0]*canvas.width),Math.floor(bounds[1]*canvas.height),
          Math.ceil((bounds[2]-bounds[0])*canvas.width),Math.ceil((bounds[3]-bounds[1])*canvas.height));
      }
      if (!expose) gl.drawElements(gl.TRIANGLES,6,gl.UNSIGNED_SHORT,2*shellCount);
      gl.viewport(Math.round(x-size/2),Math.round(canvas.height-y-size/2),size,size);
      gl.enable(gl.DEPTH_TEST);
      rotate(yaw,pitch+.046);
      gl.drawElements(gl.TRIANGLES,shellCount,gl.UNSIGNED_SHORT,0);
      if (bounds) gl.disable(gl.SCISSOR_TEST);
    };
  }

  // On devices without WebGL, threshold the same small field and use it
  // as a stencil over the locally rendered front view of the helmet.
  function flatRenderer(canvas,helmet) {
    const ctx=canvas.getContext('2d');
    if (!ctx) return;
    const grain=paperTexture();
    return ({x,y,size,field,expose,yaw})=>{
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(.05*Math.sin(yaw));
      ctx.drawImage(helmet,-size/2,-size/2,size,size);
      ctx.restore();
      if (expose) return;
      const mask=field.getContext('2d');
      const pixels=mask.getImageData(0,0,field.width,field.height);
      for (let y=0,i=3;y<field.height;y++) for(let x=0;x<field.width;x++,i+=4) {
        const n=4*((x&255)+(y&255)*256);
        const jitter=(grain[n]-127)*.38+(grain[n+2]-128)*.064;
        const alpha=pixels.data[i];
        pixels.data[i]=alpha>0?(alpha+jitter-86)*4:0;
      }
      mask.putImageData(pixels,0,0);
      ctx.save();
      ctx.globalCompositeOperation='destination-in';
      ctx.drawImage(field,0,0,canvas.width,canvas.height);
      ctx.globalCompositeOperation='destination-over';
      ctx.globalAlpha=.11;
      ctx.drawImage(field,0,0,canvas.width,canvas.height);
      ctx.restore();
    };
  }

  // Interpolate by travel distance, not by the number of pointer events.
  // Build a continuous wet core with a few detached beads.
  function liquid(fadeMs) {
    const field=document.createElement('canvas'),stamp=document.createElement('canvas');
    stamp.width=stamp.height=96;
    const ctx=field.getContext('2d',{willReadFrequently:true}),pen=stamp.getContext('2d');
    const gradient=pen.createRadialGradient(48,48,0,48,48,48);
    for (const [r,a] of [[0,1],[.49,.89],[.67,.58],[.81,.17],[1,0]]) gradient.addColorStop(r,`rgba(255,255,255,${a})`);
    pen.fillStyle=gradient;
    pen.fillRect(0,0,96,96);
    const trail=[];
    const drop=(x,y,r,weight)=>{
      if (r<1 || weight<.01) return;
      ctx.globalAlpha=weight;
      ctx.drawImage(stamp,x-r,y-r,r*2,r*2);
    };
    let serial=0;
    function dab(x,y,angle,at,speed,auto,strength) {
      const phase=++serial*2.39996;
      // Leave a few small beads along the stroke, not a spray on every stamp.
      const scatter=[];
      if(serial%3===1) {
        const a=angle+(serial%2 ? -1 : 1)*(1.65+.44*Math.sin(phase));
        const distance=.78+.18*Math.cos(phase*3)+.15*speed;
        scatter.push({x:Math.cos(a)*distance,y:Math.sin(a)*distance,r:.14+.047*Math.sin(phase)});
      }
      trail.push({x,y,at,scatter,speed,phase,auto,strength});
    }
    return (w,h,now,pointer,radius,expansion,center)=>{
      const factor=Math.min(.8,980/w);
      if(field.width!==Math.round(w*factor) || field.height!==Math.round(h*factor)) {
        field.width=Math.round(w*factor);
        field.height=Math.round(h*factor);
        trail.length=0;
      }
      ctx.setTransform(factor,0,0,factor,0,0);
      ctx.clearRect(0,0,w,h);
      ctx.globalCompositeOperation='source-over';
      while(trail.length && (now-trail[0].at>fadeMs || trail.length>48)) trail.shift();
      if(pointer) {
        const last=trail.at(-1);
        const dx=last?pointer.x-last.x:0,dy=last?pointer.y-last.y:0;
        const dist=Math.hypot(dx,dy),elapsed=last?now-last.at:0;
        const {auto=false,strength=1}=pointer;
        if(!last || last.auto!==auto || elapsed>220 || dist>radius*4.3) {
          dab(pointer.x,pointer.y,0,now,0,auto,strength);
        }
        else if(dist>radius*.135) {
          const count=Math.ceil(dist/(radius*.24));
          for(let i=1;i<=count;i++) {
            const f=i/count;
            dab(last.x+dx*f,last.y+dy*f,Math.atan2(dy,dx),last.at+elapsed*f,clamp(dist/Math.max(1,elapsed)/2.5),auto,strength);
          }
        } else {last.at=now;last.strength=strength;}
      }
      let left=w,top=h,right=0,bottom=0;
      for(const point of trail) {
        left=Math.min(left,point.x);
        top=Math.min(top,point.y);
        right=Math.max(right,point.x);
        bottom=Math.max(bottom,point.y);
        const age=clamp((now-point.at)/fadeMs);
        const k=(1-smooth(age))*point.strength;
        const r=radius*(.84-.23*point.speed+.055*Math.cos(point.phase))*(.36+.64*k);
        const x=point.x+Math.sin(point.phase)*age*radius*.085;
        const y=point.y+age*radius*(.135+.053*Math.cos(point.phase));
        drop(x,y,r,k*.9);
        for(const s of point.scatter) {
          const spread=radius*(.83+age*.21);
          drop(x+s.x*spread,y+s.y*spread,r*s.r*(1+.43*age),k*.85);
        }
      }
      if(pointer) drop(pointer.x,pointer.y,radius,.97*(pointer.strength??1));
      if(expansion>0) drop(center.x,center.y,center.size*expansion*1.1,1);
      // Scissor both passes to the wet paper. Include the furthest possible
      // satellite, deformation, and the last fading marks after pointerleave.
      const pad=radius*2.29+.12*Math.min(w,h);
      const bounds=expansion>0?null:trail.length?[
        Math.max(0,left-pad)/w,Math.max(0,h-bottom-pad)/h,
        Math.min(w,right+pad)/w,Math.min(h,h-top+pad)/h
      ]:[0,0,0,0];
      return {field,bounds};
    };
  }

  // A short arc across the visor, a low return, then a diagonal pass.
  // Each pass is bracketed by a clear portrait, including after interaction.
  function glide(index,t,{size,x,y}) {
    const u=.74*t+.26*smooth(t);
    const arc=Math.sin(u*pi);
    const strength=smooth(t/.17)*smooth((1-t)/.21);
    const path=index%3;
    const dx=path===0 ? -.34+.68*u : path===1 ? .31-.64*u : -.29+.58*u;
    const dy=path===0 ? .005-.139*arc+.051*u :
      path===1 ? -.205+.34*u+.052*arc : .188-.424*u+.035*Math.sin(2*pi*u);
    return {x:x+size*dx,y:y+size*dy,strength,auto:true};
  }

  function mount(stage) {
    const hero=stage.closest('.hero');
    const canvas=hero.querySelector('.ink-scene');
    const photo=hero.querySelector('.winner-photo img');
    const fallback=stage.querySelector('img');
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    if (!('IntersectionObserver' in window && 'ResizeObserver' in window)) return;
    let draw, frame, last, visible=false, start, unsupported=false, layout;
    let progress=0, offset=0, yaw=0, pitch=0, mouse, press, locked=false, open=0;
    let nudge=0, pass=0, wake, due, flight;
    const brush=window.F1Motion?.config.brush ?? {holdMs:1380,fadeMs:760};
    const ink=liquid(brush.fadeMs);
    function postpone(delay=4800) {
      clearTimeout(wake);
      wake=flight=undefined;
      due=performance.now()+delay;
    }
    function idleDrop(now) {
      if (progress!==0 || locked || press || open>0) return;
      due??=now+2150;
      if (now<due) return;
      flight??=now;
      const t=(now-flight)/1750;
      if (t<1) return glide(pass,t,layout);
      nudge=now;
      postpone([6500,8200,7200][pass++%3]);
    }
    function request() {
      if (!unsupported && !frame && visible && !document.hidden && !reduce.matches && photo.naturalWidth && fallback.naturalWidth) frame=(window.F1Motion?.frame || requestAnimationFrame)(render);
    }
    let pose={x:0,y:0,scale:1};
    function measure() {
      const box=hero.getBoundingClientRect();
      // Same box on both layouts, independent of the stage's animated pose.
      const stageBox=photo.parentElement.getBoundingClientRect();
      if (!box.width || !stageBox.width) return;
      const ratio=Math.min(2,devicePixelRatio,Math.sqrt(3950000/(box.width*box.height)));
      const w=Math.round(box.width*ratio), h=Math.round(box.height*ratio);
      if (canvas.width!==w || canvas.height!==h) {canvas.width=w;canvas.height=h;}
      const top=parseFloat(getComputedStyle(hero).top)||box.y;
      layout={w:box.width,h:box.height,ratio,size:stageBox.width,left:box.x,top,
        vw:innerWidth/100,svh:(hero.parentElement.offsetHeight+top)/232,
        x:stageBox.x-box.x+stageBox.width/2,y:stageBox.y-box.y+stageBox.height/2};
    }
    function render(now) {
      frame=0;
      if (!visible || document.hidden || reduce.matches) return;
      if (!draw) {
        try { draw=renderer(canvas) || flatRenderer(canvas,fallback); }
        catch (err) { console.warn('Helmet preview',err.message); }
        if (!draw) { unsupported=true; return; }
      }
      if (!layout) measure();
      if (!layout) return;
      const {w,h,ratio}=layout;
      const size=layout.size*pose.scale,x=layout.x+pose.x*layout.vw,y=layout.y+pose.y*layout.svh;
      const dt=clamp(now-(last??now-16),1,70);
      last=now;
      start??=document.getElementById('grid-ignition') ? Math.max(now,980) : now;
      const time=(now-start)*.001;
      const rate=1-Math.exp(-dt/94);
      const close=smooth(progress/.26);
      const target=locked?1:0;
      open+=(target-open)*rate;
      if (Math.abs(open-target)<.003) open=target;
      const full=Math.max(open,close);
      if (mouse && !press && !locked && now-nudge>brush.holdMs) {
        mouse=undefined;
        nudge=now;
      }
      const point=mouse || idleDrop(now);
      const dx=point?clamp((point.x-x)/(.47*size),-1,1):0;
      const dy=point?clamp((point.y-y)/(.44*size),-1,1):0;
      const inspect=smooth((progress-.25)/.75);
      // Slow the turn briefly as the camera clears the visor.
      const mid=inspect-.5;
      const turn=inspect-.71*mid*Math.exp(-mid*mid*26);
      const facing=dx*(.17+.3*open)*(1-close)+offset+turn*pi*(2+.2*smooth(2*turn-1));
      const tilt=dy*(.085+.14*open)*(1-close)+1.75*Math.sin(inspect*pi)**4;
      yaw+=(facing-yaw)*rate;
      pitch+=(tilt-pitch)*rate;
      // Keep the smaller brush independent of click and scroll coverage.
      const radius=size*(.102+.004*Math.sin(time*1.63));
      const {field,bounds}=full===1 ? {} : ink(w,h,now,point,radius,full,layout);
      // Finish the scan before the crown faces the viewer.
      draw({yaw,pitch,scanLine:.65*Math.sin(clamp(inspect/.415)*pi)**6,
        expose:full===1?1:0,field,bounds,now,sweepLight:point?.auto ? point.strength : 0,
        x:x*ratio,y:y*ratio,size:Math.round(size*ratio)});
      stage.classList.add('rendered');
      stage.classList.toggle('inspecting',locked && open>.95 && Math.abs(offset)>.38);
      if ((point && full<1) || now-nudge<brush.fadeMs+50 || open!==target ||
          Math.abs(yaw-facing)+Math.abs(pitch-tilt)>.0005) {
        request();
      } else if (!wake && progress===0 && !locked && !press && due!=null) {
        // No animation loop during the quiet part of the cycle.
        wake=setTimeout(()=>{wake=undefined;request();},Math.max(0,due-now));
      }
    }
    function clear() {
      postpone();
      mouse=press=undefined;
      nudge=performance.now();
      request();
    }
    canvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault();
      postpone();
      stage.classList.remove('rendered','inspecting');
      draw=undefined;
      unsupported=true;
    });
    canvas.addEventListener('webglcontextrestored',()=>{unsupported=false;request();});
    new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      if (visible) {layout=undefined;request();}
      else clear();
    }).observe(hero);
    const observer=new ResizeObserver(()=>{layout=undefined;request();});
    observer.observe(stage);
    observer.observe(hero);
    photo.addEventListener('load',request);
    fallback.addEventListener('load',request);
    document.addEventListener('visibilitychange',clear);
    reduce.addEventListener('change',clear);
    function trace(e) {
      if (reduce.matches || !e.isPrimary || !layout) return;
      postpone();
      nudge=performance.now();
      mouse={x:e.clientX-layout.left,y:e.clientY-layout.top};
      if (press && (press.moved || Math.abs(e.clientX-press.x)>5)) {
        press.moved=true;
        if (progress>.25 || locked) offset=press.start+(e.clientX-press.x)*pi*2/(layout.size*pose.scale);
      }
      request();
    }
    hero.addEventListener('pointermove',trace,{passive:true});
    hero.addEventListener('pointerleave',clear);
    canvas.addEventListener('pointerdown',e=>{
      if (!e.isPrimary || e.button!==0) return;
      press={x:e.clientX,start:offset};
      canvas.setPointerCapture(e.pointerId);
      trace(e);
    });
    canvas.addEventListener('pointerup',e=>{
      postpone();
      nudge=performance.now();
      if (press && !press.moved && progress<.22) {
        locked=!locked;
        if (!locked) offset=0;
      }
      press=undefined;
      if (e.pointerType!=='mouse') clear();
      request();
    });
    canvas.addEventListener('pointercancel',clear);
    canvas.addEventListener('keydown',e=>{
      if (!['ArrowLeft','ArrowRight','Home',' ','Enter','Escape'].includes(e.key)) return;
      e.preventDefault();
      postpone();
      nudge=performance.now();
      if (e.key.startsWith('Arrow')) {
        locked=true;
        offset=clamp(offset+(e.key==='ArrowLeft'?-1:1)*pi/12,-.52,.52);
      } else {
        locked=(e.key===' ' || e.key==='Enter') && !locked;
        offset=0;
      }
      request();
    });
    return (value,transform)=>{
      pose=transform;
      if (value!==progress) {
        if (value===0 || progress===0) postpone();
        if (value>.25) {locked=false;offset=0;}
      }
      progress=value;
      request();
    };
  }
  window.F1_HELMET=mount;
})();
