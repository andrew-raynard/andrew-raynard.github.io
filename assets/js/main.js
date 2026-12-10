/* Signal from noise: scattered dots gather into the name on load. Visitors can
   add Gaussian noise with the slider, or push the dots around with a pointer. */
(function () {
  "use strict";

  /* ---------- Project filters (work without GSAP) ---------- */

  var filterButtons = document.querySelectorAll(".filters button");
  var projects = document.querySelectorAll(".project");
  var empty = document.querySelector(".projects-empty");

  Array.prototype.forEach.call(filterButtons, function (btn) {
    btn.addEventListener("click", function () {
      var f = btn.getAttribute("data-filter");
      var shown = 0;
      Array.prototype.forEach.call(filterButtons, function (b) {
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
      Array.prototype.forEach.call(projects, function (p) {
        var match = f === "all" || (" " + p.getAttribute("data-tags") + " ").indexOf(" " + f + " ") > -1;
        p.hidden = !match;
        if (match) shown++;
      });
      if (empty) empty.hidden = shown > 0;
    });
  });


  /* ---------- Interactive dot-grid background ----------
     Dots near the pointer light up; a click or tap sends a ripple across the grid. */

  (function () {
    var bg = document.querySelector(".bg-canvas");
    if (!bg || !bg.getContext) return;
    var still = window.matchMedia("(prefers-reduced-motion: reduce)");
    var bctx, W = 0, H = 0, cols = 0, rows = 0, GAP = 28;
    var px = -9999, py = -9999, lastMove = 0;
    var ripples = [];
    var running = false;
    var heat = [];

    function size() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      bg.width = Math.round(W * dpr);
      bg.height = Math.round(H * dpr);
      bctx = bg.getContext("2d");
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      GAP = W < 600 ? 24 : 28;
      cols = Math.ceil(W / GAP) + 1;
      rows = Math.ceil(H / GAP) + 1;
      heat = new Float32Array(cols * rows);
    }

    function frame(now) {
      var R = 150;
      var active = now - lastMove < 1200;
      var any = false;
      bctx.clearRect(0, 0, W, H);

      ripples = ripples.filter(function (r) { return (now - r.t) < 1600; });

      var base = [];
      var lit = [];
      for (var j = 0; j < rows; j++) {
        for (var i = 0; i < cols; i++) {
          var x = i * GAP + GAP / 2;
          var y = j * GAP + GAP / 2;
          var target = 0;
          if (active) {
            var dx = x - px, dy = y - py;
            var d = Math.sqrt(dx * dx + dy * dy);
            if (d < R) target = 1 - d / R;
          }
          for (var k = 0; k < ripples.length; k++) {
            var rp = ripples[k];
            var age = (now - rp.t) / 1000;
            var front = age * 620;
            var dd = Math.abs(Math.sqrt((x - rp.x) * (x - rp.x) + (y - rp.y) * (y - rp.y)) - front);
            if (dd < 40) target = Math.max(target, (1 - dd / 40) * Math.max(0, 1 - age / 1.6));
          }
          var idx = j * cols + i;
          var h = heat[idx] + (target - heat[idx]) * 0.18;
          heat[idx] = h;
          if (h > 0.02) { any = true; lit.push(x, y, h); }
          else base.push(x, y);
        }
      }

      bctx.fillStyle = "#CBD2CD";
      bctx.beginPath();
      for (var b = 0; b < base.length; b += 2) {
        bctx.moveTo(base[b] + 1.1, base[b + 1]);
        bctx.arc(base[b], base[b + 1], 1.1, 0, Math.PI * 2);
      }
      bctx.fill();

      for (var l = 0; l < lit.length; l += 3) {
        var v = lit[l + 2];
        bctx.fillStyle = "rgba(37,70,240," + (0.25 + v * 0.6).toFixed(3) + ")";
        bctx.beginPath();
        bctx.arc(lit[l], lit[l + 1], 1.1 + v * 2.6, 0, Math.PI * 2);
        bctx.fill();
      }

      if (any || active || ripples.length) {
        requestAnimationFrame(frame);
      } else {
        running = false;
      }
    }

    function wake() {
      if (still.matches) return;
      if (!running) {
        running = true;
        requestAnimationFrame(frame);
      }
    }

    size();
    frame(performance.now());

    window.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse") return;
      px = e.clientX; py = e.clientY; lastMove = performance.now();
      wake();
    }, { passive: true });

    window.addEventListener("pointerdown", function (e) {
      if (e.target.closest && e.target.closest("a, button, input, summary, label")) return;
      ripples.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      wake();
    }, { passive: true });

    var t;
    window.addEventListener("resize", function () {
      clearTimeout(t);
      t = setTimeout(function () { size(); frame(performance.now()); }, 150);
    });
  })();

  /* ---------- Name made of dots ---------- */

  var root = document.documentElement;
  var band = document.querySelector(".name-band");
  var canvas = document.querySelector(".name-canvas");
  var slider = document.getElementById("sigma");
  var sigmaOut = document.getElementById("sigma-out");
  var denoise = document.querySelector(".denoise");

  if (!window.gsap || !canvas || !canvas.getContext) {
    root.classList.remove("js");
    return;
  }

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var NOISE = [167, 175, 184];
  var SIGNAL = [37, 70, 240];
  var BUCKETS = 10;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function gauss() {
    var u = 1 - Math.random();
    var v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function easeInOut(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }
  function mix(a, b, t) {
    return "rgb(" +
      Math.round(a[0] + (b[0] - a[0]) * t) + "," +
      Math.round(a[1] + (b[1] - a[1]) * t) + "," +
      Math.round(a[2] + (b[2] - a[2]) * t) + ")";
  }

  var palette = [];
  for (var i = 0; i <= BUCKETS; i++) palette.push(mix(NOISE, SIGNAL, i / BUCKETS));

  var ctx;
  var state = { p: 0, sigma: 0 };
  var dots = [];
  var width = 0;
  var height = 0;
  var dotR = 2;
  var visible = true;
  var start = performance.now();
  var pointer = { x: 0, y: 0, active: false };

  function build() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    /* The name fills the band; the canvas overhangs it so loose dots can roam. */
    var offX = band.getBoundingClientRect().left - canvas.getBoundingClientRect().left;
    var offY = band.getBoundingClientRect().top - canvas.getBoundingClientRect().top;
    var maxW = band.clientWidth;
    var maxH = band.clientHeight;

    var off = document.createElement("canvas");
    var o = off.getContext("2d");
    var font = function (s) { return "800 " + s + "px Anybody, 'Arial Narrow', sans-serif"; };
    o.font = font(100);
    if ("fontStretch" in o) o.fontStretch = "semi-expanded";
    var m = o.measureText("ANDREW");
    var capH = m.actualBoundingBoxAscent || 72;
    var size = Math.min(100 * maxW / m.width, 100 * maxH / capH);

    off.width = Math.ceil(maxW);
    off.height = Math.ceil(maxH);
    o.font = font(size);
    if ("fontStretch" in o) o.fontStretch = "semi-expanded";
    var ascent = o.measureText("ANDREW").actualBoundingBoxAscent || size * 0.72;
    o.fillStyle = "#000";
    o.fillText("ANDREW", 0, ascent + (maxH - ascent) / 2);

    var gap = Math.max(3, Math.round(size / 26));
    var data = o.getImageData(0, 0, off.width, off.height).data;
    var pts = [];
    for (var y = 0; y < off.height; y += gap) {
      for (var x = 0; x < off.width; x += gap) {
        if (data[(y * off.width + x) * 4 + 3] > 140) pts.push([offX + x, offY + y]);
      }
    }
    dotR = Math.max(1.1, gap * 0.36);

    var extra = Math.round(pts.length * 0.3);
    dots = [];
    for (var k = 0; k < pts.length + extra; k++) {
      var t = pts[k];
      dots.push({
        hx: rand(0, width), hy: rand(0, height),
        tx: t ? t[0] : 0, ty: t ? t[1] : 0,
        lands: !!t,
        delay: t ? rand(0, 0.35) + (t[0] / width) * 0.2 : 0,
        amp: rand(4, 14), speed: rand(0.15, 0.45), phase: rand(0, Math.PI * 2),
        gx: gauss(), gy: gauss(),
        ox: 0, oy: 0, vx: 0, vy: 0
      });
    }
  }

  function draw() {
    var p = state.p;
    var sigma = state.sigma;
    var still = reduceMotion.matches;
    var time = still ? 0 : (performance.now() - start) / 1000;
    var push = !still && p > 0.6;
    var R = Math.max(60, width * 0.06);
    ctx.clearRect(0, 0, width, height);

    var groups = [];
    for (var b = 0; b <= BUCKETS; b++) groups.push([]);

    for (var i = 0; i < dots.length; i++) {
      var d = dots[i];
      var nx = d.hx + Math.sin(time * d.speed + d.phase) * d.amp;
      var ny = d.hy + Math.cos(time * d.speed * 0.8 + d.phase) * d.amp;
      var x = nx, y = ny, q = 0;

      if (d.lands) {
        q = easeInOut(Math.min(1, Math.max(0, (p - d.delay) / 0.45)));
        var jx = sigma * (d.gx + 0.25 * Math.sin(time * 1.7 + d.phase));
        var jy = sigma * (d.gy + 0.25 * Math.cos(time * 1.3 + d.phase));
        x = nx + (d.tx + jx - nx) * q;
        y = ny + (d.ty + jy - ny) * q;
      }

      if (push) {
        if (pointer.active) {
          var dx = x + d.ox - pointer.x;
          var dy = y + d.oy - pointer.y;
          var dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < R && dist > 0.01) {
            var f = (1 - dist / R) * 2.2;
            d.vx += (dx / dist) * f;
            d.vy += (dy / dist) * f;
          }
        }
        d.vx = (d.vx - d.ox * 0.06) * 0.86;
        d.vy = (d.vy - d.oy * 0.06) * 0.86;
        d.ox += d.vx;
        d.oy += d.vy;
        x += d.ox;
        y += d.oy;
      }

      if (d.lands) groups[Math.round(q * BUCKETS)].push(x, y, dotR * (0.75 + q * 0.25));
      else groups[0].push(x, y, dotR * 0.7 * (1 - p * 0.5));
    }

    for (var g = 0; g <= BUCKETS; g++) {
      var arr = groups[g];
      if (!arr.length) continue;
      ctx.fillStyle = palette[g];
      ctx.beginPath();
      for (var k = 0; k < arr.length; k += 3) {
        ctx.moveTo(arr[k] + arr[k + 2], arr[k + 1]);
        ctx.arc(arr[k], arr[k + 1], arr[k + 2], 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }

  function setSigma(v, animate) {
    slider.value = v;
    sigmaOut.textContent = "σ = " + Math.round(v);
    slider.style.setProperty("--fill", (v / +slider.max) * 100 + "%");
    if (animate && !reduceMotion.matches) {
      gsap.to(state, { sigma: v, duration: 0.9, ease: "power3.out", overwrite: true });
    } else {
      gsap.killTweensOf(state, "sigma");
      state.sigma = v;
      if (reduceMotion.matches) draw();
    }
  }

  function track(clientX, clientY) {
    var r = canvas.getBoundingClientRect();
    pointer.x = clientX - r.left;
    pointer.y = clientY - r.top;
    pointer.active = true;
  }

  function setup() {
    build();
    slider.addEventListener("input", function () { setSigma(+slider.value, false); });
    denoise.addEventListener("click", function () { setSigma(0, true); });

    if (reduceMotion.matches) {
      state.p = 1;
      draw();
      return;
    }

    canvas.addEventListener("pointermove", function (e) { track(e.clientX, e.clientY); });
    canvas.addEventListener("pointerdown", function (e) { track(e.clientX, e.clientY); });
    canvas.addEventListener("pointerleave", function () { pointer.active = false; });
    canvas.addEventListener("pointerup", function (e) { if (e.pointerType !== "mouse") pointer.active = false; });
    canvas.addEventListener("pointercancel", function () { pointer.active = false; });

    gsap.to(state, { p: 1, duration: 2.4, delay: 0.2, ease: "none" });
    gsap.ticker.add(function () { if (visible) draw(); });
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
    }).observe(canvas);
  }

  var resizeTimer;
  var lastW = window.innerWidth;
  window.addEventListener("resize", function () {
    if (window.innerWidth === lastW) return; /* ignore mobile toolbar height changes */
    lastW = window.innerWidth;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { build(); draw(); }, 150);
  });

  reduceMotion.addEventListener("change", function () { window.location.reload(); });

  var fontReady = document.fonts && document.fonts.load
    ? document.fonts.load("800 100px Anybody")
    : Promise.resolve();
  fontReady.then(setup, setup);
})();
