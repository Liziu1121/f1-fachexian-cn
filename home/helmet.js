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
      ctx.translate(0,485);
      ctx.scale(.92,1.17);
      for (const [radius,color] of [[344,'#a2a7b5'],[339,white],[331,red],[325,white],[313,'#ba0913'],[293,'#ee1016']]) disk(0,0,radius,color);
      sides(()=>{
        path('M0 300 L21 282 43 298 62 274 93 288 122 240 149 247 223 168 181 156 242 126 268 56 228 72 Q301 20 281 -70 L251 -60 Q276 -142 208 -206 L200 -170 159 -223 100 -237 95 -276 0 -299',white,12);
        path('M0 -267 L88 -174 132 -206 198 -127 195 -72 170 -21 213 75 116 170 61 109 0 214','#b20714');
        path('M0 297 L19 272 33 291 56 261 75 286 106 152 64 70 36 118 0 85Z',white);
        path('M0 264 L22 242 32 251 56 212 72 229 82 180 63 102 41 154 27 124 0 150Z',red);
        path('M114 128 L177 184 227 138 162 99 202 95 139 37',white,10);
      });
      // In a top view looking from the rear, the front of the car is up.
      ctx.rotate(pi);
      ctx.translate(0,19);
      ctx.scale(1.19,.687);
      const heart='M0 180 L-146 17 Q-186 -22 -147 -66 L-97 -114 Q-62 -142 -24 -103 L0 -79 24 -103 Q62 -142 97 -114 L147 -66 Q186 -22 146 17Z';
      path(heart,black,36);
      path(heart,white,15);
      path(heart,'#e51118');
      label('JOHAN',0,20,155,66,black);
      path('M-205 43 H205 L171 116 H-171Z',black);
      path('M-179 54 H179 L155 100 H-155Z',white);
      label('ALWAYS IN OUR HEARTS',0,89,274,32,black);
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
      for (let j=0;j<6;j++) path(`M${70+j*8} ${786-j*5} l5 ${3+j*5}`,'#c4c4ca',1.7);
      path('M215 741 L286 689 385 712 346 789 282 782 310 765 348 765 363 728 286 717 248 755Z',blue);
      path('M0 983 Q410 830 563 840 T1024 793 L1024 1024 H0Z',navy);
      path('M0 968 Q310 906 467 843 Q740 893 820 865 L1024 860 L1024 916 Q485 923 0 1014Z','#1432a3');
      path('M0 981 Q222 938 470 852 L763 855 1024 830',black,18);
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
      label('Ford',sign*292,309,92,41,white,'italic 600');
      label('RACING',sign*292,335,87,22,white);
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
    label('Gate',0,952,131,53,black);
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
    c.scale(1.67,.86);
    c.font='500 132px Arial';
    c.fillText('ORACLE',0,109,600);
    c.restore();
    c.font='italic 900 26px Arial';
    c.fillText('VERSTAPPEN.COM',0,495);
    for (const sign of [-1,1]) {
      c.fillStyle='#f8f7f7';
      c.fillRect(sign*802-217,4,434,99);
      c.fillStyle='#121c54';
      c.font='900 55px Arial';
      c.fillText('Mobil 1',sign*750,72);
      c.fillStyle='white';
      c.font='bold 31px Arial';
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
    // Height, width, front and rear extensions. Smooth the profile between
    // stations, keeping the bottom rubber seal and shield edges crisp.
    const profile = [
      [0,0,0,0],[.008,.17,.19,.20],[.03,.32,.36,.39],[.07,.49,.56,.58],
      [.13,.64,.75,.77],[.21,.76,.90,.93],[.30,.835,.99,1.02],
      [.40,.88,1.015,1.082],[.50,.895,1.03,1.1],[.58,.89,1.065,1.09],
      [.65,.875,1.115,1.06],[.74,.85,1.18,.99],[.82,.81,1.23,.89],
      [.91,.75,1.26,.74],[.96,.716,1.265,.64],[.99,.69,1.25,.58],[1,.67,1.23,.56]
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
      const width=curve(1)*.847, face=Math.cos(a);
      const depth=curve(face>0?2:3);
      const rim=.013*smooth((t-.954)*120);
      return [Math.sin(a)*(width+lift+rim),.92-1.72*t-(face>0 ? .104 : .055)*face*t**3,
        face*(depth+lift+rim)-.045];
    }
    const vertices=[], indices=[];
    function grid(kind,nu,nv,point) {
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
    grid(0,128,82,(u,v)=>body((u-.5)*2*pi,.00001+.99999*v**1.4));
    grid(1,88,30,(u,v)=>{
      const x=u*2-1;
      // Lower edge sweeps up to the tear-off screws, leaving a deep
      // central viewing area below the sponsor strip.
      const a=x*(1.45-.13*(v*2-1)**4);
      const top=.305+.037*Math.sin(x*pi*.86)**2;
      const bottom=.681-.091*x*x-.117*x**4;
      return body(a,top+(bottom-top)*v,.017+.03*Math.sin(v*pi)**.45);
    });
    grid(2,60,12,(u,v)=>{
      const a=pi+(u-.5)*1.83;
      const p=body(a,.208+.16*v,.003);
      p[2]-=.125*v*Math.sin(u*pi);
      p[1]+=.08*v*Math.sin(u*pi);
      return p;
    });
    grid(3,60,3,(u,v)=>{
      const p=body(u*2*pi,1);
      return [p[0]*(1-v),p[1]+v*.13,p[2]*(1-v)];
    });
    // Face shield pivots and the central tab protrude from the shell.
    for (const sign of [-1,1]) {
      grid(4,56,14,(u,v)=>{
        const r=.136*Math.cos(v*pi/2);
        return [sign*(.752+.062*Math.sin(v*pi/2)),.194+r*Math.sin(u*2*pi),.182+r*Math.cos(u*2*pi)];
      });
      grid(5,12,12,(u,v)=>{
        const a=sign*(.019+u*(.164-.102*v));
        return body(a,.678+.114*v,.006+.063*(1-v)*Math.sin(pi*u)**.4);
      });
      for(const [a,t] of [[.4,.083],[.50,.154]]) {
        grid(6,16,9,(u,v)=>{
          const p=body(sign*(a+(u-.5)*.14),t+.046*v,.014);
          p[1]+=.044*Math.sin(pi*u)*v;
          return p;
        });
      }
    }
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
    uniform sampler2D paint, top, visor, trail;
    uniform float progress, clock, reveal;
    uniform vec2 screen;
    float band(float x, float w, float blur) {
      return 1.-smoothstep(w,w+blur,abs(x));
    }
    void main() {
      vec2 here=vec2(gl_FragCoord.x,screen.y-gl_FragCoord.y)/screen;
      vec2 s=here*screen/min(screen.x,screen.y);
      vec2 flow=vec2(sin(s.y*23.+clock*2.)+sin(11.*s.x-clock),
        cos(s.x*18.-clock*1.7)+sin(s.y*14.+clock));
      float field=texture2D(trail,here+flow*.0055*min(screen.x,screen.y)/screen).a;
      float wet=smoothstep(.42,.46,field);
      float rim=band(field-.44,.008,.036);
      float glint=pow(.5+.5*cos(dot(s,vec2(11.,-8.))+clock*2.),4.);
      vec3 pearl=mix(vec3(.41,.65,.9),vec3(.95,.98,1.),glint);
      if (uv.z < -1.5) {
        float a=(wet*(.09+.052*sin(15.*s.x+12.*s.y+clock))+rim*(.18+.52*glint))*(1.-reveal);
        gl_FragColor=vec4(pearl*a,a);
        return;
      }
      float coverage=max(wet,reveal);
      if (coverage<.005) discard;
      vec3 N = normalize(n);
      vec3 V = normalize(eye);
      vec3 R = reflect(-V,N);
      float edge = pow(1.-abs(dot(N,V)),3.);
      float key = max(dot(N,normalize(vec3(-.6,1.,.65))),0.);
      float light = .72+.095*N.y+.145*key+.08*abs(N.x);
      vec3 albedo = texture2D(paint,uv.xy).rgb;
      vec2 cap = vec2(.5,.5)+model.xz*vec2(.652,.469);
      albedo = mix(albedo,texture2D(top,cap).rgb,1.-smoothstep(.094,.114,uv.y));
      float x=R.x, y=R.y;
      vec3 c=albedo*light+edge*vec3(.22,.29,.4);
      if (uv.z>.5 && uv.z<1.5) {
        c=texture2D(visor,uv.xy).rgb*(.82+.25*key);
        if (uv.y>.217 && uv.y<.901 && abs(uv.x-.5)<.454) {
          float a=atan(x,R.z);
          vec3 glass=mix(vec3(.026,.039,.095),vec3(.06,.12,.29),.5+.5*y);
          glass+=vec3(.12,.21,.57)*band(a+.58,.18,.56);
          glass+=vec3(.21,.39,.7)*band(a-1.37,.06,.19);
          glass+=vec3(.46,.12,.43)*band(a-1.64,.018,.075);
          glass+=vec3(.27,.13,.58)*band(a+1.12,.05,.16);
          glass+=vec3(.47,.65,.96)*band(a+.3,.014,.026);
          glass+=vec3(.2,.31,.55)*band(a-.54,.065,.09);
          glass+=vec3(.38,.59,.95)*band(a+2.03,.1,.05);
          glass*=(.22+.24*smoothstep(.22,.54,uv.y))*(.55+.42*abs(x));
          glass+=vec3(.32,.55,.76)*band(a+.86,.006,.027);
          glass+=vec3(.52,.082,.015)*band(a+.13,.005,.018);
          glass+=vec3(.24,.15,.29)*band(a-.175,.017,.06);
          c+=glass+.23*edge;
        }
        c+=.29*band(uv.y-.985,.004,.012);
      }
      // Reflections of the overhead strip and side softboxes.
      c+=vec3(.74,.83,1.)*(.33*band(y-.72,.019,.022)*band(x+.22,.36,.18)
        + .26*band(y-.63,.008,.014)*band(x+.25,.36,.2)
        + .55*band(x-.87,.026,.012)*band(y-.26,.10,.29)
        + .14*band(y-.56,.08,.31));
      c+=vec3(.25,.36,.56)*band(x+.94,.018,.04)*band(y,.24,.36);
      c+=vec3(.72,.09,.04)*smoothstep(.82,1.,N.x)*(1.-smoothstep(-.85,.15,N.y));
      if (uv.z>1.5) {
        if (uv.z<2.5) {
          c=vec3(.75,.81,.89)+.24*edge;
          coverage*=.15+.34*edge+.48*band(uv.y-.97,.013,.04);
        }
        else if (uv.z<3.5) c=vec3(.022,.026,.04);
        else if (uv.z<4.5) c=vec3(.033,.038,.062)+.17*key+.42*edge+.19*band(uv.y-.64,.018,.06);
        else {
          float bevel=band(uv.x-.5,.038,.055)+band(uv.x-.15,.013,.023)+band(uv.x-.85,.013,.023);
          c=vec3(.48,.55,.67)+.29*bevel+.58*edge+.31*key;
          coverage*=min(1.,.27+.26*bevel+.40*edge);
          if (uv.z<5.5 && length(uv.xy-vec2(.5,.18))<.105) { c=vec3(.06); coverage=max(wet,reveal); }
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
      c+=pearl*rim*(.3+glint*.47)*(1.-reveal);
      gl_FragColor=vec4(c*coverage,coverage);
    }`;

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
      gl.uniform1i(gl.getUniformLocation(program,name),i);
    });
    const rot=gl.getUniformLocation(program,'rotation');
    const scan=gl.getUniformLocation(program,'progress');
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program,'trail'),3);
    const uniforms=Object.fromEntries(['screen','clock','reveal'].map(k=>[k,gl.getUniformLocation(program,k)]));
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    const rotate=(yaw,pitch)=>{
      const a=Math.cos(yaw), b=Math.sin(yaw), c=Math.cos(pitch), d=Math.sin(pitch);
      gl.uniformMatrix3fv(rot,false,[a,b*d,-b*c, 0,c,d, b,-a*d,a*c]);
    };
    return ({yaw,pitch,scanLine,expose,field,now,x,y,size})=>{
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,field);
      gl.uniform2f(uniforms.screen,canvas.width,canvas.height);
      gl.uniform1f(uniforms.clock,now/1000);
      gl.uniform1f(uniforms.reveal,expose);
      gl.uniform1f(scan,scanLine);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES,6,gl.UNSIGNED_SHORT,2*shellCount);
      gl.viewport(Math.round(x-size/2),Math.round(canvas.height-y-size/2),size,size);
      gl.enable(gl.DEPTH_TEST);
      rotate(yaw,pitch+.046);
      gl.drawElements(gl.TRIANGLES,shellCount,gl.UNSIGNED_SHORT,0);
    };
  }

  // On devices without WebGL, threshold the same small field and use it
  // as a stencil over the locally rendered front view of the helmet.
  function flatRenderer(canvas,helmet) {
    const ctx=canvas.getContext('2d');
    if (!ctx) return;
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
      for (let i=3;i<pixels.data.length;i+=4) pixels.data[i]=(pixels.data[i]-105)*18;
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

  // Simulate the liquid as a low-resolution density field. The same
  // threshold is evaluated at display resolution on every surface.
  function liquid() {
    const field=document.createElement('canvas'), stamp=document.createElement('canvas');
    stamp.width=stamp.height=96;
    const ctx=field.getContext('2d',{willReadFrequently:true}), pen=stamp.getContext('2d');
    const gradient=pen.createRadialGradient(48,48,0,48,48,48);
    for (const [r,a] of [[0,1],[.46,.86],[.76,.29],[1,0]]) gradient.addColorStop(r,`rgba(255,255,255,${a})`);
    pen.fillStyle=gradient;
    pen.fillRect(0,0,96,96);
    const trail=[];
    const drop=(x,y,r,weight)=>{
      if (r<1) return;
      ctx.globalAlpha=weight;
      ctx.drawImage(stamp,x-r,y-r,r*2,r*2);
    };
    return (w,h,now,pointer,radius,expansion,center)=>{
      const factor=Math.min(.55,640/w);
      if (field.width!==Math.round(w*factor) || field.height!==Math.round(h*factor)) {
        field.width=Math.round(w*factor);
        field.height=Math.round(h*factor);
        trail.length=0;
      }
      ctx.setTransform(factor,0,0,factor,0,0);
      ctx.clearRect(0,0,w,h);
      ctx.globalCompositeOperation='lighter';
      if (pointer) {
        const last=trail.at(-1);
        const count=last?Math.min(12,Math.ceil(Math.hypot(pointer.x-last.x,pointer.y-last.y)/(radius*.23))):1;
        if (!last || now-last.at>21 || count>1) {
          for (let j=1;j<=Math.max(1,count);j++) {
            const k=j/Math.max(1,count);
            trail.push(last ? {x:last.x+(pointer.x-last.x)*k,y:last.y+(pointer.y-last.y)*k,
              at:last.at+(now-last.at)*k} : {...pointer,at:now});
          }
        }
        drop(pointer.x,pointer.y,radius*.99,.88);
      }
      while (trail.length && (now-trail[0].at>680 || trail.length>44)) trail.shift();
      for (const point of trail) {
        const age=(now-point.at)/680;
        const pulse=Math.sin(point.at*.016);
        const r=radius*(1-age)*(.96+.14*pulse);
        const drift=age*radius;
        const x=point.x+drift*Math.cos(point.at*.01)*.39;
        const y=point.y+drift*(.33+.16*pulse);
        drop(x,y,r,.63);
        if (pulse>.75) drop(x+r*1.09,y-r*.64,r*.17,.54);
      }
      if (expansion>0) drop(center.x,center.y,radius*expansion*6.3,1);
      return field;
    };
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
    let touched=false, nudge=0;
    const ink=liquid();
    function request() {
      if (!unsupported && !frame && visible && !document.hidden && !reduce.matches && photo.naturalWidth && fallback.naturalWidth) frame=requestAnimationFrame(render);
    }
    function measure() {
      const box=hero.getBoundingClientRect();
      const stageBox=stage.getBoundingClientRect();
      if (!box.width || !stageBox.width) return;
      const ratio=Math.min(1.75,devicePixelRatio,Math.sqrt(1850000/(box.width*box.height)));
      const w=Math.round(box.width*ratio), h=Math.round(box.height*ratio);
      if (canvas.width!==w || canvas.height!==h) {canvas.width=w;canvas.height=h;}
      layout={w:box.width,h:box.height,ratio,size:stageBox.width,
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
      const {w,h,ratio,size,x,y}=layout;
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
      let point=mouse;
      // Before the first gesture, demonstrate a diagonal sweep over the eyes.
      if (!touched && time>=0 && progress===0) {
        const phase=(time%5.8)/4;
        if (phase<1) point={x:x+size*.276*Math.cos(phase*pi*1.43+.38),
          y:y+size*(.155*Math.cos(phase*pi*2.48+.35)-.035)};
      }
      const dx=point?clamp((point.x-x)/(.47*size),-1,1):0;
      const dy=point?clamp((point.y-y)/(.44*size),-1,1):0;
      const inspect=smooth((progress-.25)/.75);
      const facing=dx*.16*(1-close)+offset+inspect*pi*(2+.2*smooth(2*inspect-1));
      const tilt=dy*.085*(1-close)+1.48*Math.sin(inspect*pi)**6;
      yaw+=(facing-yaw)*rate;
      pitch+=(tilt-pitch)*rate;
      const radius=size*(.146+.009*Math.sin(time*2.5));
      const field=ink(w,h,now,full<1?point:null,radius,full,{x,y});
      // Finish the scan before the crown faces the viewer.
      draw({yaw,pitch,scanLine:.65*Math.sin(clamp(inspect/.415)*pi)**6,
        expose:full===1?1:0,field,now,
        x:x*ratio,y:y*ratio,size:Math.round(size*ratio)});
      stage.classList.add('rendered');
      if ((point && full<1) || !touched && progress===0 || now-nudge<800 || open!==target ||
          Math.abs(yaw-facing)+Math.abs(pitch-tilt)>.0005) request();
    }
    function clear() {
      mouse=press=undefined;
      nudge=performance.now();
      request();
    }
    canvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault();
      stage.classList.remove('rendered');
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
    document.addEventListener('visibilitychange',request);
    reduce.addEventListener('change',request);
    function trace(e) {
      if (reduce.matches || !e.isPrimary) return;
      const box=hero.getBoundingClientRect();
      touched=true;
      mouse={x:e.clientX-box.x,y:e.clientY-box.y};
      if (press && Math.abs(e.clientX-press.x)>5) {
        press.moved=true;
        if (progress>.25) offset=press.start+(e.clientX-press.x)*pi*2/(layout?.size || box.width);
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
      touched=true;
      if (e.key.startsWith('Arrow')) {
        locked=true;
        offset=clamp(offset+(e.key==='ArrowLeft'?-1:1)*pi/12,-.52,.52);
      } else {
        locked=(e.key===' ' || e.key==='Enter') && !locked;
        offset=0;
      }
      request();
    });
    return value=>{
      if (value!==progress) {
        layout=undefined;
        if (value>.25) {locked=false;offset=0;}
      }
      progress=value;
      request();
    };
  }
  window.F1_HELMET=mount;
})();
