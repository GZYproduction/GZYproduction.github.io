/* A CRT for a 2D canvas: every output pixel is computed from its position on the tube. Own code, using the
   usual techniques of CRT shaders (crt-lottes, crt-royale): a curved screen, a gaussian electron spot that
   is wider for bright pixels and softer towards the corners, colour guns that drift apart towards the edges,
   a phosphor stripe mask on the real screen pixels, halation, noise and vignetting. */
/* Two passes, to spare the battery: the tube itself (beam, mask, halation: some forty texture reads per pixel) is
   computed only when the picture or a setting has changed, and kept; every frame then only lays the noise and the
   slow flicker over it. */
window.GZYCRT = function (canvas, source) {
  var gl = canvas.getContext("webgl", { antialias: false, powerPreference: "low-power" });
  if (!gl) return null;
  var vs = "attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}";
  var fs = [
    "precision highp float;varying vec2 v;uniform sampler2D tex;uniform vec2 src,res,power;",
    "uniform float curve,scan,mask,conv,bloom,focus,vig,dpr,gauss,phase;",
    "vec2 warp(vec2 u){vec2 p=u*2.-1.;p*=1.+vec2(p.y*p.y*curve*.75,p.x*p.x*curve);return p*.5+.5;}",
    "vec3 lin(vec2 px){vec3 c=texture2D(tex,px/src).rgb;return c*c;}",               // to linear light
    "vec3 row(float x,float line,float hard){float c=floor(x)+.5;vec3 s=vec3(0.);float w=0.;",
    " for(int i=-1;i<=1;i++){float q=c+float(i),d=x-q,g=exp(-d*d*hard);s+=lin(vec2(q,line))*g;w+=g;}return s/w;}",
    "vec3 beam(vec2 p,float hard,float r2,float amount){float l0=floor(p.y)+.5;vec3 sum=vec3(0.),mid=vec3(0.);",
    " for(int j=-1;j<=1;j++){float l=l0+float(j);vec3 c=row(p.x,l,hard);if(j==0)mid=c;",
    "  vec3 wd=mix(vec3(.27),vec3(.50),sqrt(c))*(1.+.3*r2);float d=p.y-l;sum+=c*exp(-.5*d*d/(wd*wd));}",
    " return mix(mid,sum*1.18,amount);}",
    "void main(){",
    " vec2 u=(v-.5)/max(power,vec2(.001))+.5;vec2 w=warp(u);",
    " w+=gauss*.026*vec2(sin(w.y*21.+phase),sin(w.x*17.-phase*1.3));",             // degauss: the picture swims
    " vec2 e=min(w,1.-w)*vec2(src.x/src.y,1.);float corner=.025;vec2 k=max(corner-e,0.);",
    " float inside=smoothstep(corner,corner-.004,length(k))*step(0.,e.x)*step(0.,e.y);",
    " if(inside<=0.){gl_FragColor=vec4(0.);return;}",
    " vec2 c=w*2.-1.;float r2=dot(c,c)*.5;vec2 p=w*src;",
    " vec2 off=c*conv*r2+gauss*7.*vec2(sin(phase+w.y*9.),cos(phase*.8+w.x*7.));",                                              // convergence error grows outwards
    " float hard=mix(5.0,1.6,clamp(r2*focus,0.,1.));",                                // the spot defocuses outwards
    " float amount=scan*smoothstep(1.3,2.6,res.y/src.y);",                           // no scanlines if the screen is too coarse
    " vec3 col=vec3(beam(p+off,hard,r2,amount).r,beam(p,hard,r2,amount).g,beam(p-off,hard,r2,amount).b);",
    " vec3 halo=vec3(0.);for(int i=0;i<8;i++){float a=float(i)*.785398;vec2 d=vec2(cos(a),sin(a));",
    "  halo+=lin(p+d*2.2)+lin(p+d*5.5)*.6;}col+=halo/12.8*bloom;",
    " float t=max(1.,floor(dpr+.5));vec2 f=floor(gl_FragCoord.xy/t);",               // phosphor stripes, staggered
    " float m=mod(f.x,3.);vec3 st=vec3(1.-mask);if(m<1.)st.r=1.+mask;else if(m<2.)st.g=1.+mask;else st.b=1.+mask;",
    " if(mod(f.y+step(3.,mod(f.x,6.))*2.,4.)<1.)st*=1.-mask*.55;",
    " col*=st/(1.-mask*.42);",
    " col*=mix(1.,pow(clamp(16.*w.x*w.y*(1.-w.x)*(1.-w.y),0.,1.),vig),1.);",
    " col*=max(vec3(0.),1.+gauss*.6*vec3(sin(w.x*8.+phase),sin(w.y*10.+phase+2.1),sin((w.x+w.y)*7.+phase+4.2)));",   // and its colours
    " col+=halo/12.8*.015+vec3(.0012,.0016,.002);",                                   // glass is never fully black
    " col*=1.+(1.-power.y)*5.+(1.-power.x)*3.;",
    " gl_FragColor=vec4(sqrt(max(col,0.)),inside);}"
  ].join("\n");
  /* the pass of every frame */
  var live = [
    "precision mediump float;varying vec2 v;uniform sampler2D pic;uniform vec2 res;uniform float time,noise;",
    "float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}",
    "void main(){vec4 t=texture2D(pic,gl_FragCoord.xy/res);",
    " vec3 col=t.rgb*sqrt(1.+.025*sin(v.y*6.+time*2.1))+(hash(gl_FragCoord.xy+fract(time)*61.)-.5)*noise;",
    " gl_FragColor=vec4(col*t.a,1.);}"
  ].join("\n");
  function shader(type, text) { var s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function program(code) {
    var p = gl.createProgram(); gl.attachShader(p, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, code));
    gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
    var u = {}; ["src", "res", "power", "time", "curve", "scan", "mask", "conv", "bloom", "focus", "noise", "vig", "dpr", "gauss", "phase"].forEach(function (n) { u[n] = gl.getUniformLocation(p, n); });
    return { p: p, u: u };
  }
  var tube = program(fs), frame = program(live);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  function texture() {
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST); });
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE); });
    return t;
  }
  var picture = texture(), kept = texture(), buffer = gl.createFramebuffer(), key = "";
  function warp(x, y, curve) { var px = x * 2 - 1, py = y * 2 - 1;
    return [(px * (1 + py * py * curve * .75)) * .5 + .5, (py * (1 + px * px * curve)) * .5 + .5]; }
  /* the other way round: where on the screen a point of the picture is seen */
  function shownAt(x, y, curve) { var u = x, v = y; for (var i = 0; i < 6; i++) { var p = warp(u, v, curve); u += x - p[0]; v += y - p[1]; } return [u, v]; }
  return {
    /* a point on the flat output (0..1) -> the point of the source picture seen there */
    warp: warp,
    /* o.changed: what differs in the source since the last call: nothing (null), everything (true), or a list of
       [x, y, w, h] that already include what spills over (glow, beam) */
    draw: function (o) {
      var w = canvas.width, h = canvas.height, names = ["curve", "scan", "mask", "conv", "bloom", "focus", "vig", "dpr", "gauss", "phase"];
      var now = [w, h, o.powerX, o.powerY].concat(names.map(function (n) { return o[n]; })).join();
      gl.viewport(0, 0, w, h);
      var all = now !== key || o.changed === true || o.powerX < 1 || o.powerY < 1;
      if (all || o.changed) {
        if (now.split(",").slice(0, 2).join() !== key.split(",").slice(0, 2).join()) {       /* a new size */
          gl.bindTexture(gl.TEXTURE_2D, kept); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, kept, 0);
        }
        key = now;
        gl.useProgram(tube.p); gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        gl.bindTexture(gl.TEXTURE_2D, picture); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
        gl.uniform2f(tube.u.src, source.width, source.height); gl.uniform2f(tube.u.res, w, h); gl.uniform2f(tube.u.power, o.powerX, o.powerY);
        names.forEach(function (n) { gl.uniform1f(tube.u[n], o[n]); });
        if (all) gl.drawArrays(gl.TRIANGLES, 0, 3);
        else {                                                          /* only where the picture has changed */
          gl.enable(gl.SCISSOR_TEST);
          o.changed.forEach(function (r) {
            var x0 = 1, y0 = 1, x1 = 0, y1 = 0;                          /* the curved rectangle's bounds on screen */
            for (var i = 0; i < 9; i++) {
              var at = shownAt((r[0] + r[2] * (i % 3) / 2) / source.width, (r[1] + r[3] * Math.floor(i / 3) / 2) / source.height, o.curve);
              x0 = Math.min(x0, at[0]); y0 = Math.min(y0, at[1]); x1 = Math.max(x1, at[0]); y1 = Math.max(y1, at[1]);
            }
            var left = Math.max(0, Math.floor(x0 * w) - 2), bottom = Math.max(0, Math.floor((1 - y1) * h) - 2);
            gl.scissor(left, bottom, Math.min(w, Math.ceil(x1 * w) + 2) - left, Math.min(h, Math.ceil((1 - y0) * h) + 2) - bottom);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
          });
          gl.disable(gl.SCISSOR_TEST);
        }
      }
      gl.useProgram(frame.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, kept);
      gl.uniform2f(frame.u.res, w, h); gl.uniform1f(frame.u.time, o.time); gl.uniform1f(frame.u.noise, o.noise);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  };
};
