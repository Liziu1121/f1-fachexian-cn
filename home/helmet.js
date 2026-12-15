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
    box(-1024,0,2048,1024,white);
    if (crown) {
      ctx.translate(0,497);
      ctx.scale(.88,1.16);
      for (const [radius,color] of [[340,navy],[334,white],[328,red],[319,white],[309,'#cf1222'],[286,red]]) disk(0,0,radius,color);
      sides(() => {
        path('M0 290 L25 257 62 270 98 209 72 232 102 171 129 239 169 206 162 173 230 123 195 125 261 53 239 41 280 -18 219 -20 238 -96 179 -83 175 -166 146 -142 92 -229 0 -276',white,12);
        path('M0 169 L73 107 67 74 122 113 193 36 168 47 209 -3 149 2 178 -67 104 -50 128 -130 69 -118 0 -208','#ae0d21');
        path('M3 267 L27 243 60 254 78 218 47 242 22 231 0 247',white);
      });
      // The small memorial on the crown was specific to Yas Marina, 2026.
      const heart = 'M0 -175 C-54 -119 -150 -70 -150 24 C-150 117 -46 132 0 75 C52 133 150 112 150 24 C150 -70 54 -119 0 -175Z';
      path(heart,black,33);
      path(heart,white,13);
      path(heart,'#d7192b');
      path('M-200 -123 L-165 -79 -201 -40 H201 L165 -79 200 -123Z',black);
      box(-165,-103,330,50,white);
      label('JOHAN',0,30,154,62,black);
      label('ALWAYS IN OUR HEARTS',0,-68,264,26,black);
      label('3',0,-349,102,92,blue,'italic 900');
      return canvas;
    }

    // Continuous UV across the chin. Each side has independent, legible type.
    box(-1024,184,2048,7,blue);
    box(-1024,197,2048,4,red);
    box(-1024,205,2048,407,navy);
    box(-1024,603,2048,20,blue);
    box(-1024,633,2048,5,navy);
    box(-1024,659,2048,363,red);
    sides(() => {
      disk(491,389,191,white);
      disk(491,389,183,gold);
      path('M0 364 L154 332 287 367 394 571 263 700 0 728',navy);
      path('M0 631 L196 625 386 556 266 686 0 747',white);
      path('M0 662 L210 644 367 579 262 702 0 765',red);
      path('M0 805 L207 745 419 631 283 752 1024 662 V1024 H0',white);
      path('M0 838 L251 771 431 701 1024 692 V1000 H0',navy);
      path('M0 856 L164 806 268 814 508 738 1024 735 V950 L427 911 0 960',blue);
      path('M0 882 L165 833 252 843 210 864 565 790 1024 770 V935 L705 936 380 901 0 987',white);
      path('M0 924 L210 877 186 902 404 848 418 861 623 849 1024 862 V940 L438 926 0 981',red);
      path('M0 958 L234 908 216 931 610 898 1024 913 V1000 H0',navy);
      // Charging bull silhouette, drawn directly on the curved shell.
      const bull = 'M243 333 Q273 351 270 320 L256 291 298 310 312 287 353 290 349 263 396 272 Q432 240 473 253 L500 263 548 235 596 256 626 251 665 214 662 232 636 265 598 273 627 314 673 320 709 365 733 353 704 383 649 346 609 346 664 412 689 429 653 426 622 399 551 375 529 341 486 362 471 397 437 417 431 459 398 475 395 462 411 442 399 398 416 371 388 379 356 420 305 434 290 414 311 394 325 360 287 353 257 372Z';
      path(bull,white,14);
      path(bull,'#d91327');
      path('M344 360 L388 319 355 335 373 311 324 349 M472 282 L433 302 443 316 388 351 418 345 399 366 463 340 480 310 521 300 565 274 513 287', '#9e0b1f');
      path('M307 366 L338 352 325 370 M514 317 L557 274 540 303 598 328 570 321 594 351',gold);
      path('M0 227 L42 203 68 241 98 228 78 273 H0',red);
      for (let i=0;i<4;i++) {
        const x = 22+i*33;
        path(`M${x} 855 l23 -6 -11 -54 -23 5Z`,black);
        path(`M${x} 855 l23 -6`,'#cdd4e9',3);
      }
      for (const [r,c] of [[29,white],[25,'#41434d'],[19,'#16192c'],[12,'#b5b6bf'],[6,black]]) disk(647,682,r,c);
    });
    disk(0,256,42,gold);
    box(-1024,969,2048,55,'#0b0e17');
    box(-1024,967,2048,3,'#80848d');
    for (const sign of [-1,1]) {
      label('Heineken   ★   0.0',sign*515,171,395,54,navy);
      label('Red Bull',sign*624,552,247,88,white);
      label('Red Bull',sign*624,549,243,82,'#cb1027');
      label('Mobil 1',sign*522,680,144,44,black);
      label('V I S A',sign*771,533,158,54,white,'italic 900');
      label('SCHUBERTH',sign*356,880,158,28,navy);
      label('3',sign*865,373,151,176,white,'italic 900');
    }
    box(-136,678,272,44,red);
    label('VERSTAPPEN.COM',0,711,256,28,white);
    label('ORACLE',0,995,158,25,white,'600');
    return canvas;
  }

  function shield() {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 512;
    const c = canvas.getContext('2d');
    c.fillStyle = '#0a0e1a';
    c.fillRect(0,0,2048,512);
    c.fillStyle = '#f7fafa';
    c.fillRect(0,120,2048,360);
    c.fillStyle = '#050508';
    c.fillRect(0,125,2048,351);
    c.translate(1024,0);
    c.textAlign = 'center';
    c.fillStyle = '#fff';
    c.save();
    c.scale(1.31,.95);
    c.font = '600 106px Arial';
    c.fillText('O R A C L E',0,98);
    c.restore();
    for (const sign of [-1,1]) {
      c.fillStyle = 'white';
      c.fillRect(sign*534-85,18,170,78);
      c.fillStyle = '#131835';
      c.font = 'bold 40px Arial';
      c.fillText('Mobil 1',sign*534,70);
      for (const [r,color] of [[97,'#080b18'],[88,'#575f77'],[80,'#12162a'],[56,'#080b16'],[42,'#a9acb4'],[30,'#424451'],[19,'#12131b']]) {
        c.beginPath();
        c.arc(sign*891,250,r,0,pi*2);
        c.fillStyle = color;
        c.fill();
      }
      c.fillStyle = '#ccd2e4';
      c.fillRect(sign*891-20,247,40,6);
      c.beginPath();
      c.arc(sign*710,355,20,0,pi*2);
      c.fill();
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
      const width=curve(1), face=Math.cos(a);
      const depth=curve(face>0?2:3);
      const rim=.013*smooth((t-.954)*120);
      return [Math.sin(a)*(width+lift+rim),.92-1.69*t-.12*face*t**3,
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
        vertices.push(...p,b*f-c*e,c*d-a*f,a*e-b*d,u,v,kind);
        if (i<nu && j<nv) {
          const k=base+j*(nu+1)+i;
          indices.push(k,k+1,k+nu+1,k+nu+1,k+1,k+nu+2);
        }
      }
    }
    grid(0,128,82,(u,v)=>body((u-.5)*2*pi,.00001+.99999*v**1.4));
    grid(1,88,30,(u,v)=>{
      const x=u*2-1;
      const a=x*(1.63-.136*(v*2-1)**4);
      const t=.292+.304*v+(.018-.081*v)*x*x-.045*smooth((Math.abs(x)-.68)/.32)*v;
      return body(a,t,.016+.036*Math.sin(v*pi)**.45);
    });
    grid(2,60,12,(u,v)=>{
      const a=pi+(u-.5)*2.08;
      const p=body(a,.25+.19*v,.003);
      p[2]-=.19*v*Math.sin(u*pi);
      p[1]+=.09*v*Math.sin(u*pi);
      return p;
    });
    grid(3,60,3,(u,v)=>{
      const p=body(u*2*pi,1);
      return [p[0]*(1-v),p[1]+v*.13,p[2]*(1-v)];
    });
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
      gl_Position = vec4(p.xy*4.28, -p.z, 6.-p.z);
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
      float light = .51+.27*N.y+.39*key+.13*abs(N.x);
      vec3 albedo = texture2D(paint,uv.xy).rgb;
      vec2 cap = vec2(.5,.5)+model.xz*vec2(.645,.512);
      albedo = mix(albedo,texture2D(top,cap).rgb,1.-smoothstep(.12,.148,uv.y));
      float x=R.x, y=R.y;
      vec3 c=albedo*light+edge*vec3(.22,.29,.4);
      if (uv.z>.5 && uv.z<1.5) {
        c=texture2D(visor,uv.xy).rgb*(.82+.25*key);
        if (uv.y>.24 && uv.y<.926 && abs(uv.x-.5)<.397) {
          float a=atan(x,R.z);
          vec3 glass=mix(vec3(.026,.039,.095),vec3(.06,.12,.29),.5+.5*y);
          glass+=vec3(.12,.21,.57)*band(a+.58,.18,.56);
          glass+=vec3(.21,.39,.7)*band(a-1.37,.06,.19);
          glass+=vec3(.46,.12,.43)*band(a-1.64,.018,.075);
          glass+=vec3(.27,.13,.58)*band(a+1.12,.05,.16);
          glass+=vec3(.47,.65,.96)*band(a+.3,.014,.026);
          glass+=vec3(.2,.31,.55)*band(a-.54,.065,.09);
          glass+=vec3(.38,.59,.95)*band(a+2.03,.1,.05);
          glass*=.66+.34*smoothstep(.22,.54,uv.y);
          c+=glass+.23*edge;
        }
        c+=.29*band(uv.y-.985,.004,.012);
      }
      // Reflections of the overhead strip and side softboxes.
      c+=vec3(.74,.83,1.)*(.6*band(y-.72,.027,.03)*band(x+.22,.42,.18)
        + .26*band(y-.63,.008,.014)*band(x+.25,.36,.2)
        + .55*band(x-.87,.026,.012)*band(y-.26,.10,.29)
        + .14*band(y-.56,.08,.31));
      c+=vec3(.25,.36,.56)*band(x+.94,.018,.04)*band(y,.24,.36);
      c+=vec3(.72,.09,.04)*smoothstep(.82,1.,N.x)*(1.-smoothstep(-.85,.15,N.y));
      if (uv.z>1.5) c=uv.z<2.5?vec3(.12,.16,.21)+edge*.7+.63*band(uv.y-.98,.013,.04):vec3(.022,.026,.04);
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
      const facing=dx*.16*(1-close)+offset+inspect*pi*2.2;
      const tilt=dy*.085*(1-close)+.58*Math.sin(inspect*pi)**4;
      yaw+=(facing-yaw)*rate;
      pitch+=(tilt-pitch)*rate;
      const radius=size*(.146+.009*Math.sin(time*2.5));
      const field=ink(w,h,now,full<1?point:null,radius,full,{x,y});
      draw({yaw,pitch,scanLine:.54*Math.sin(inspect*pi)**8,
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
