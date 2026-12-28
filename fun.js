// ===================== V3 FUN LAYER =====================
// Beard playground: drag physics, eye tracking, reactions, toys, tonic bottles, props, head-cam.
(function () {
  const fun = {
    nodes: [], spacing: 16, origin: -30,
    drag: null,
    mouse: { x: -9999, y: -9999, inside: false },
    look: { x: 0, y: 0 },
    react: null, // {kind, t, dur}
    say: null,   // {text, t, dur}
    puff: 0, puffV: 0,
    shakeT: 0,
    stuck: [],
    flying: [],
    bottles: [],
    bubbles: [],
    junk: [],
    bird: { hop: 0, next: 4 },
    tangleIdx: 0,
    lastComb: 0,
  };
  window.__growFun = fun;

  // ---------- physics nodes ----------
  const N = 240;
  for (let i = 0; i < N; i++) fun.nodes.push({ x: 0, v: 0 });
  function nodeDepth(i) { return fun.origin + i * fun.spacing; }
  function beardOffsetAt(d) {
    const f = (d - fun.origin) / fun.spacing;
    if (f <= 0) return fun.nodes[0].x * clamp(1 + f / 6, 0, 1);
    const i = Math.floor(f);
    if (i >= N - 1) return fun.nodes[N - 1].x;
    return lerp(fun.nodes[i].x, fun.nodes[i + 1].x, f - i);
  }
  fun.offsetAt = beardOffsetAt;

  function stepPhysics(dt) {
    const n = fun.nodes;
    const steps = 2; dt = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < N; i++) {
        const d = nodeDepth(i);
        const u = clamp(d / Math.max(60, state.len), 0, 1.2);
        // idle breathing sway grows down the beard
        const idle = Math.sin(state.time * 1.4 + d * 0.004) * (1.5 + 10 * u) + Math.sin(state.time * 2.3 - d * 0.011) * 3 * u;
        let shake = 0;
        if (fun.shakeT > 0) shake = Math.sin(state.time * 42 + i * 0.55) * 46 * Math.min(1, fun.shakeT * 1.4) * Math.min(1, 0.2 + u);
        const target = idle + shake;
        const stiff = 26;
        n[i].v += (target - n[i].x) * stiff * dt;
        if (i > 0) n[i].v += (n[i - 1].x - n[i].x) * 60 * dt;
        if (i < N - 1) n[i].v += (n[i + 1].x - n[i].x) * 60 * dt;
        n[i].v *= Math.exp(-dt * 4.2);
      }
      if (fun.drag) {
        const g = fun.drag;
        const ci = clamp(Math.round((g.d - fun.origin) / fun.spacing), 0, N - 1);
        for (let i = Math.max(0, ci - 14); i <= Math.min(N - 1, ci + 14); i++) {
          const w = Math.exp(-Math.pow((i - ci) / 6, 2));
          const depthFade = clamp((nodeDepth(i) + 20) / 60, 0.15, 1);
          n[i].v += (g.dx * depthFade - n[i].x) * 90 * w * dt;
        }
      }
      for (let i = 0; i < N; i++) {
        n[i].x += n[i].v * dt;
        n[i].x = clamp(n[i].x, -160, 160);
      }
    }
    // puff spring
    fun.puffV += (-fun.puff * 30 - fun.puffV * 6) * dt;
    fun.puff += fun.puffV * dt;
    if (fun.shakeT > 0) fun.shakeT -= dt;
  }

  // ---------- reactions ----------
  function react(kind, dur) { fun.react = { kind, t: 0, dur: dur || 1.6 }; }
  function say(text, dur) { fun.say = { text, t: 0, dur: dur || 1.8 }; }
  fun.setReact = react; fun.setSay = say;

  const SKIN = "#FBEEDA";
  // source-space eye data (guy_top.webp)
  const EYES = [
    { px: 414.2, py: 300.8, x0: 394, x1: 438, y0: 278, y1: 315 },
    { px: 493.6, py: 295.6, x0: 465, x1: 513, y0: 276, y1: 313 },
  ];

  function drawFaceFx(g) {
    // g is in character local coordinates (origin at chin)
    const r = fun.react;
    const kind = r ? r.kind : null;
    const k = r ? Math.min(1, r.t / 0.15, (r.dur - r.t) / 0.3) : 0;
    const blink = state.blink > 0;
    // look direction
    const lx = fun.look.x, ly = fun.look.y;
    for (const e of EYES) {
      const ex = guyX(e.px), ey = guyY(e.py);
      const ew = (e.x1 - e.x0) * GUY_SCALE, eh = (e.y1 - e.y0) * GUY_SCALE;
      const cxE = guyX((e.x0 + e.x1) / 2), cyE = guyY((e.y0 + e.y1) / 2);
      const squint = kind === "squint" || kind === "happy";
      if (blink || squint) {
        g.save();
        g.beginPath(); g.ellipse(cxE, cyE, ew / 2 + 1, eh / 2 + 1, 0, 0, Math.PI * 2); g.clip();
        g.fillStyle = "#FBEEDA";
        if (blink) g.fillRect(cxE - ew, cyE - eh, ew * 2, eh * 2);
        else {
          const cover = eh * (kind === "happy" ? 0.55 : 0.45) * clamp(k, 0, 1);
          g.fillRect(cxE - ew, cyE - eh, ew * 2, eh + cover - eh * 0.0 - (eh - cover) + eh * 0 - 0);
          // lower lid rises for a happy squint
          g.fillRect(cxE - ew, cyE + eh / 2 - cover, ew * 2, eh);
        }
        g.strokeStyle = "#1A120C"; g.lineWidth = 2;
        g.beginPath();
        if (blink) { g.moveTo(cxE - ew / 2, cyE); g.quadraticCurveTo(cxE, cyE + 4, cxE + ew / 2, cyE); }
        else { g.moveTo(cxE - ew / 2, cyE + eh / 2 - eh * 0.5 * clamp(k, 0, 1)); g.quadraticCurveTo(cxE, cyE + eh / 2 - eh * 0.5 * clamp(k, 0, 1) - 5, cxE + ew / 2, cyE + eh / 2 - eh * 0.5 * clamp(k, 0, 1)); }
        g.stroke();
        g.restore();
        continue;
      }
      // move pupil: cover old pupil with sclera, draw new one shifted
      const pr = 4.6 * GUY_SCALE + 1.2;
      g.fillStyle = "#FDFDFD";
      g.beginPath(); g.arc(ex, ey, pr + 0.6, 0, Math.PI * 2); g.fill();
      const maxX = ew * 0.22, maxY = eh * 0.18;
      const nx = ex + lx * maxX, ny = ey + ly * maxY;
      const wide = kind === "shock" ? 1.35 : 1;
      g.fillStyle = "#0B0806";
      g.beginPath(); g.arc(nx, ny, (4.6 * GUY_SCALE + 0.6) / (kind === "shock" ? 1.25 : 1) * (kind === "shock" ? 0.8 : 1), 0, Math.PI * 2); g.fill();
      g.fillStyle = "#fff";
      g.beginPath(); g.arc(nx + 1.2, ny - 1.2, 1.1, 0, Math.PI * 2); g.fill();
      if (kind === "shock") {
        g.strokeStyle = "#0B0806"; g.lineWidth = 1.6;
        g.beginPath(); g.ellipse(cxE, cyE, ew / 2 + 1.5, eh / 2 + 1.5, 0, 0, Math.PI * 2); g.stroke();
      }
    }
    // eyebrow pop
    if (kind === "brow" || kind === "shock") {
      const lift = 7 * clamp(k, 0, 1);
      g.strokeStyle = "#1A120C"; g.lineWidth = 3; g.lineCap = "round";
      g.beginPath(); g.moveTo(guyX(398), guyY(262) - lift); g.quadraticCurveTo(guyX(416), guyY(252) - lift, guyX(436), guyY(260) - lift); g.stroke();
      g.beginPath(); g.moveTo(guyX(466), guyY(256) - lift * 1.3); g.quadraticCurveTo(guyX(488), guyY(246) - lift * 1.3, guyX(508), guyY(256) - lift * 1.3); g.stroke();
    }
    // tongue out for happy / tonic
    if (kind === "tongue" || kind === "happy") {
      const mx = guyX(470), my = guyY(440);
      const len = 26 * clamp(k * 1.4, 0, 1);
      g.fillStyle = "#E8617A";
      g.beginPath();
      g.moveTo(mx - 11, my - 4);
      g.quadraticCurveTo(mx - 13, my + len, mx, my + len + 3);
      g.quadraticCurveTo(mx + 13, my + len, mx + 11, my - 4);
      g.closePath(); g.fill();
      g.strokeStyle = "#8E2E44"; g.lineWidth = 1.6; g.stroke();
      g.beginPath(); g.moveTo(mx, my); g.lineTo(mx, my + len - 2); g.stroke();
    }
    // dizzy stars when shaken
    if (kind === "dizzy") {
      for (let i = 0; i < 3; i++) {
        const a = state.time * 5 + i * 2.1;
        const sx = guyX(455) + Math.cos(a) * 70, syy = guyY(200) + Math.sin(a) * 16;
        drawStarAt(g, sx, syy, 6, "#F2C230");
      }
    }
  }
  function drawStarAt(c, x, y, r, fill) {
    c.save(); c.translate(x, y); c.fillStyle = fill; c.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr2 = i % 2 === 0 ? r : r * 0.45;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      c.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2);
    }
    c.closePath(); c.fill(); c.restore();
  }

  // ---------- character warp ----------
  const baseDraw = drawMemeCharacter;
  drawMemeCharacter = function (bounce) {
    if (!guyReady) return;
    const extraSrc = Math.max(0, state.len - BASE_LEN * GUY_SCALE) / GUY_SCALE;
    const dpr = DPR || 1;
    if (!guyLayer) guyLayer = document.createElement("canvas");
    const lw = Math.ceil(W * dpr), lh = Math.ceil(H * dpr);
    if (guyLayer.width !== lw || guyLayer.height !== lh) { guyLayer.width = lw; guyLayer.height = lh; }
    const g = guyLayer.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, lw, lh);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.translate(cx, sy(0));
    const squash = 1 + bounce * 0.035;
    g.translate(0, -bounce * 6);
    g.scale(squash, 2 - squash);
    const ox = guyX(CROP_X);
    const iw = guyTopImg.width * GUY_SCALE;
    if (extraSrc < 1) {
      g.drawImage(guyFullImg, ox, guyY(CROP_Y), iw, guyFullImg.height * GUY_SCALE);
    } else {
      const cutY = guyY(SRC_CUT);
      g.drawImage(guyTopImg, ox, guyY(CROP_Y), iw, guyTopImg.height * GUY_SCALE);
      const midW = beardMidImg.width * GUY_SCALE;
      const midX = ox;
      let drawn = 0;
      while (drawn < extraSrc - 0.5) {
        const take = Math.min(MID_H, extraSrc - drawn);
        g.drawImage(beardMidImg, 0, 0, beardMidImg.width, take, midX, cutY + drawn * GUY_SCALE, midW, take * GUY_SCALE + 0.6);
        drawn += MID_H;
      }
      const lowerTop = cutY + extraSrc * GUY_SCALE;
      g.drawImage(guyLowerImg, ox, lowerTop, iw, LOWER_H * GUY_SCALE);
      let p = Math.round(extraSrc) % STEP;
      const patchY = lowerTop - OV * GUY_SCALE;
      g.drawImage(seamImg, 0, p * OV, PATCH_W, OV, guyX(PATCH_X0), patchY, PATCH_W * GUY_SCALE, OV * GUY_SCALE);
    }
    drawFaceFx(g);

    // blit in horizontal strips, each shifted by the spring offset at its depth
    const strip = 3;
    const tip = memeTip();
    for (let y = 0; y < H; y += strip) {
      const hgt = Math.min(strip, H - y);
      const worldY = y + hgt / 2 - chinAnchorY() + state.cam;
      let off = 0, puff = 1;
      if (worldY > -60 && worldY < tip + 80) {
        const w = clamp((worldY + 60) / 70, 0, 1);
        off = beardOffsetAt(worldY) * w;
        puff = 1 + fun.puff * w;
      }
      const syPx = y * dpr, shPx = hgt * dpr + 1;
      if (Math.abs(puff - 1) < 0.002) {
        ctx.drawImage(guyLayer, 0, syPx, lw, shPx, off, y, W, hgt + 0.5);
      } else {
        ctx.save();
        ctx.translate(cx + off, 0); ctx.scale(puff, 1); ctx.translate(-cx, 0);
        ctx.drawImage(guyLayer, 0, syPx, lw, shPx, 0, y, W, hgt + 0.5);
        ctx.restore();
      }
    }
  };

  // ---------- beard geometry helpers ----------
  function tipWorld() { return memeTip(); }
  function halfWAt(d) {
    // approximate half width of the meme beard from source alpha profile
    const tip = tipWorld();
    if (d < -150) return 60;
    const u = clamp((d + 150) / Math.max(1, tip + 150), 0, 1);
    return lerp(70, 150, Math.min(1, u * 2.2)) * (u > 0.9 ? 0.85 : 1);
  }
  function beardPoint(d, side) {
    const off = beardOffsetAt(d) * clamp((d + 60) / 70, 0, 1);
    return { x: cx + off + side * halfWAt(d) * (1 + fun.puff), y: sy(d) };
  }
  function overBeard(sx, syy) {
    const d = syy - chinAnchorY() + state.cam;
    if (d < -40 || d > tipWorld() + 10) return false;
    const off = beardOffsetAt(d) * clamp((d + 60) / 70, 0, 1);
    return Math.abs(sx - cx - off) < halfWAt(d) + 30;
  }

  // ---------- pointer ----------
  const cv = el.cv;
  cv.addEventListener("pointermove", (e) => {
    fun.mouse.x = e.clientX; fun.mouse.y = e.clientY; fun.mouse.inside = true;
    if (fun.drag) {
      const d = e.clientY - chinAnchorY() + state.cam;
      fun.drag.dx = clamp(e.clientX - fun.drag.x0, -150, 150);
      fun.drag.d = lerp(fun.drag.d, d, 0.35);
      const moved = Math.abs(e.clientX - fun.drag.lastX);
      if (moved > 6 && performance.now() - fun.lastComb > 90) {
        fun.lastComb = performance.now();
        sfx.comb && sfx.comb();
        if (Math.random() < 0.35) {
          const dd = d;
          state.sparkles.push({ x: e.clientX + (Math.random() - 0.5) * 30, y: dd, vx: (Math.random() - 0.5) * 40, vy: -30, r: 2 + Math.random() * 3, t: 0, life: 0.6, c: "#F6D68A" });
        }
      }
      fun.drag.lastX = e.clientX;
      if (!fun.react || fun.react.kind !== "squint") react("squint", 0.6);
      else fun.react.t = Math.min(fun.react.t, fun.react.dur - 0.5);
    } else {
      cv.classList.toggle("grab", overBeard(e.clientX, e.clientY));
    }
  });
  cv.addEventListener("pointerleave", () => { fun.mouse.inside = false; });
  cv.addEventListener("pointerdown", (e) => {
    if (!overBeard(e.clientX, e.clientY)) {
      // poke the face
      const d = e.clientY - chinAnchorY() + state.cam;
      if (d > -260 && d < -40 && Math.abs(e.clientX - cx) < 120) { react("brow", 1.2); say(["boop!", "hey!", "sup?" ][Math.floor(Math.random() * 3)], 1.2); sfx.pop && sfx.pop(); }
      return;
    }
    cv.setPointerCapture(e.pointerId);
    const d = e.clientY - chinAnchorY() + state.cam;
    fun.drag = { x0: e.clientX, dx: 0, d, lastX: e.clientX };
    cv.classList.add("grabbing");
    react(Math.random() < 0.5 ? "squint" : "tongue", 1.0);
    sfx.boing && sfx.boing();
  });
  const endDrag = () => {
    if (!fun.drag) return;
    // release: fling
    const ci = clamp(Math.round((fun.drag.d - fun.origin) / fun.spacing), 0, N - 1);
    fun.nodes[ci].v += fun.drag.dx * 2;
    fun.drag = null;
    cv.classList.remove("grabbing");
    if (Math.random() < 0.5) say("ahh, fresh", 1.2);
  };
  cv.addEventListener("pointerup", endDrag);
  cv.addEventListener("pointercancel", endDrag);

  // ---------- sounds ----------
  sfx.comb = function () { noise(0.06, 0.05, 2400, "bandpass"); };
  sfx.boing = function () { tone(180, 0.28, "sine", 0.16, 420); };
  sfx.pop = function () { tone(620, 0.08, "square", 0.06, 980); };
  sfx.splash = function () { noise(0.35, 0.22, 1800, "bandpass"); tone(520, 0.25, "sine", 0.1, 1200); [1400, 1800, 2200].forEach((f, i) => tone(f, 0.12, "triangle", 0.05, null, 0.1 + i * 0.06)); };
  sfx.quack = function () { tone(420, 0.12, "sawtooth", 0.08, 300); tone(380, 0.14, "sawtooth", 0.07, 260, 0.14); };
  sfx.whoosh = function () { noise(0.4, 0.16, 900, "bandpass"); };

  // ---------- tonic bottle ----------
  function throwBottle({ wallet = null, sol = null, demo = false } = {}) {
    const tip = tipWorld();
    let targetD = clamp(tip * 0.55, 20, Math.max(20, tip - 30));
    // keep the thrown buy on the visible stretch of beard
    const visTop = state.cam - chinAnchorY() + 280;
    const visBot = state.cam - chinAnchorY() + H - 210;
    const lo = Math.max(30, visTop);
    const hi = Math.min(tip - 24, visBot);
    if (hi > lo) targetD = clamp(targetD, lo, hi);
    else targetD = clamp(tip * 0.7, 30, Math.max(30, tip - 24));
    const fromLeft = Math.random() < 0.5;
    fun.bottles.push({
      t: 0, dur: 0.95,
      x0: fromLeft ? -80 : W + 80, y0: Math.max(200, sy(targetD) - 180 - Math.random() * 40),
      d: targetD, side: fromLeft ? -1 : 1,
      rot: 0, hit: false, wallet, sol,
    });
    sfx.whoosh && sfx.whoosh();
  }
  fun.throwBottle = throwBottle;

  function bottleTarget(b) {
    const p = beardPoint(b.d, b.side * 0.55);
    return p;
  }

  function splashAt(b) {
    const p = bottleTarget(b);
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 220;
      fun.bubbles.push({ x: p.x, y: p.y + state.cam - chinAnchorY() + chinAnchorY() - state.cam + 0, wy: b.d, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, r: 3 + Math.random() * 7, t: 0, life: 0.8 + Math.random() * 0.6, star: i % 3 === 0 });
    }
    // store bubbles in world coords
    for (const bb of fun.bubbles) { if (bb.wx === undefined) { bb.wx = bb.x; bb.wy = bb.wy; } }
    fun.puffV += 2.2;
    react("happy", 1.8);
    say(pick(["ooooh fresh!", "minty!", "smells great!"]), 1.6);
    state.bounceV += 1.2;
    sfx.splash && sfx.splash();
    const ci = clamp(Math.round((b.d - fun.origin) / fun.spacing), 0, N - 1);
    fun.nodes[ci].v += b.side * -120;
  }

  function drawBottleShape(c, scale) {
    c.save(); c.scale(scale, scale);
    // glow
    const glow = c.createRadialGradient(0, 0, 4, 0, 0, 46);
    glow.addColorStop(0, "rgba(255, 198, 26, 0.45)"); glow.addColorStop(1, "rgba(255, 198, 26, 0)");
    c.fillStyle = glow; c.beginPath(); c.arc(0, 0, 46, 0, Math.PI * 2); c.fill();
    // body
    c.fillStyle = "#F26A2E"; c.strokeStyle = "#14110F"; c.lineWidth = 3;
    rr(c, -15, -18, 30, 44, 8); c.fill(); c.stroke();
    // neck + cap
    c.fillStyle = "#D9531E"; rr(c, -6, -28, 12, 12, 3); c.fill(); c.stroke();
    c.fillStyle = "#1B1714"; rr(c, -8, -38, 16, 11, 3); c.fill();
    // label
    c.fillStyle = "#FFF8E6"; rr(c, -11, -8, 22, 22, 4); c.fill();
    c.fillStyle = "#14533E"; c.font = "800 8px 'Plus Jakarta Sans', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText("TONIC", 0, 3);
    // shine
    c.fillStyle = "rgba(255,255,255,0.45)"; rr(c, -11, -14, 4, 30, 2); c.fill();
    c.restore();
  }

  function tagPill(x, y, text, color) {
    ctx.save();
    ctx.font = "700 13px 'JetBrains Mono', monospace";
    const w = ctx.measureText(text).width + 18;
    ctx.fillStyle = "#FFFCF6"; ctx.strokeStyle = "#1B1714"; ctx.lineWidth = 2;
    rr(ctx, x - w / 2, y - 12, w, 24, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, x, y + 1);
    ctx.restore();
  }

  // ---------- tangled objects ----------
  const KINDS = ["bird", "comb", "duck", "pizza", "shades", "coin", "wizard"];
  function tangleOne(kind) {
    const tip = tipWorld();
    const visTop = state.cam - chinAnchorY() + 280;
    const visBot = Math.min(tip - 30, state.cam - chinAnchorY() + H - 170);
    let top = Math.max(20, visTop);
    let bot = Math.max(top + 30, visBot);
    if (top > tip - 30) { top = Math.max(10, tip * 0.3); bot = Math.max(top + 20, tip - 30); }
    const d = top + Math.random() * Math.max(20, bot - top);
    const side = Math.random() < 0.5 ? -1 : 1;
    fun.stuck.push({ kind: kind || KINDS[fun.tangleIdx++ % KINDS.length], d, u: side * (0.15 + Math.random() * 0.45), rot: (Math.random() - 0.5) * 0.6, ph: Math.random() * 6, born: 0 });
    if (fun.stuck.length > 12) fun.stuck.shift();
  }
  fun.tangleOne = tangleOne;

  function drawToy(c, kind, t) {
    c.lineJoin = "round";
    if (kind === "bird") {
      const hop = Math.max(0, Math.sin(t * 3)) * 0;
      c.fillStyle = "#5B8FD6"; c.strokeStyle = "#1B1714"; c.lineWidth = 2.5;
      c.beginPath(); c.ellipse(0, 0, 17, 13, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.beginPath(); c.arc(12, -10, 9, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = "#3E6FB0"; c.beginPath(); c.ellipse(-3, 1, 9, 6, -0.3, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#F2A93B"; c.beginPath(); c.moveTo(20, -11); c.lineTo(29, -8); c.lineTo(20, -6); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#fff"; c.beginPath(); c.arc(14, -12, 3.2, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#111"; c.beginPath(); c.arc(15, -12, 1.7, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "#1B1714"; c.lineWidth = 2;
      c.beginPath(); c.moveTo(-16, 2); c.lineTo(-28, -4); c.moveTo(-16, 5); c.lineTo(-27, 6); c.stroke();
    } else if (kind === "comb") {
      c.fillStyle = "#C8893F"; c.strokeStyle = "#1B1714"; c.lineWidth = 2.5;
      rr(c, -26, -8, 52, 9, 3); c.fill(); c.stroke();
      for (let i = 0; i < 9; i++) { c.fillRect(-24 + i * 5.6, 1, 2.6, 13); }
      c.strokeStyle = "#1B1714";
    } else if (kind === "duck") {
      c.fillStyle = "#FFD83D"; c.strokeStyle = "#1B1714"; c.lineWidth = 2.5;
      c.beginPath(); c.ellipse(0, 4, 18, 12, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.beginPath(); c.arc(10, -9, 9, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = "#F28C28"; c.beginPath(); c.moveTo(18, -10); c.lineTo(29, -7); c.lineTo(18, -4); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#111"; c.beginPath(); c.arc(12, -12, 1.8, 0, Math.PI * 2); c.fill();
    } else if (kind === "pizza") {
      c.fillStyle = "#F2C14E"; c.strokeStyle = "#B5651D"; c.lineWidth = 3;
      c.beginPath(); c.moveTo(0, 20); c.lineTo(-16, -14); c.quadraticCurveTo(0, -22, 16, -14); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#D8412F";
      [[-4, -6], [5, 2], [-3, 10]].forEach(([x, y]) => { c.beginPath(); c.arc(x, y, 3.6, 0, Math.PI * 2); c.fill(); });
    } else if (kind === "shades") {
      c.fillStyle = "#15151A"; c.strokeStyle = "#1B1714"; c.lineWidth = 2.5;
      rr(c, -26, -8, 22, 16, 5); c.fill(); c.stroke();
      rr(c, 4, -8, 22, 16, 5); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-4, -3); c.quadraticCurveTo(0, -8, 4, -3); c.stroke();
      c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(-22, -5, 4, 10); c.fillRect(8, -5, 4, 10);
    } else if (kind === "coin") {
      c.fillStyle = "#F2C230"; c.strokeStyle = "#8A6120"; c.lineWidth = 3;
      c.beginPath(); c.arc(0, 0, 14, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = "#8A6120"; c.font = "800 14px 'Plus Jakarta Sans', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("$", 0, 1);
    } else if (kind === "wizard") {
      c.fillStyle = "#5B3FA6"; c.strokeStyle = "#1B1714"; c.lineWidth = 2.5;
      c.beginPath(); c.moveTo(-18, 12); c.quadraticCurveTo(-4, -6, 2, -28); c.quadraticCurveTo(8, -8, 18, 12); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#3E2A7A"; rr(c, -22, 9, 44, 8, 4); c.fill(); c.stroke();
      drawStarAt(c, -2, -4, 5, "#F2C230");
    }
  }

  function drawStuck() {
    const tip = tipWorld();
    for (const o of fun.stuck) {
      const d = Math.min(o.d, tip - 6);
      if (d < -20) continue;
      const y = sy(d);
      if (y < -60 || y > H + 60) continue;
      const p = beardPoint(d, o.u);
      const sway = Math.sin(state.time * 2.2 + o.ph) * 0.12 + (beardOffsetAt(d) - beardOffsetAt(d - 20)) * 0.02;
      ctx.save();
      ctx.translate(p.x, y);
      ctx.rotate(o.rot + sway);
      const pop = Math.min(1, o.born * 4);
      ctx.scale(1.25 * (0.4 + 0.6 * pop), 1.25 * (0.4 + 0.6 * pop));
      drawToy(ctx, o.kind, state.time + o.ph);
      ctx.restore();
    }
  }

  function shakeOut() {
    fun.shakeT = 1.6;
    state.shake = Math.max(state.shake, 6);
    react("dizzy", 2.0);
    say("brrrrrr!", 1.6);
    sfx.whoosh && sfx.whoosh();
    for (const o of fun.stuck) {
      const d = Math.min(o.d, tipWorld() - 6);
      const p = beardPoint(d, o.u);
      fun.flying.push({ kind: o.kind, x: p.x, wy: d, vx: (o.u >= 0 ? 1 : -1) * (160 + Math.random() * 260), vy: -200 - Math.random() * 220, rot: o.rot, vr: (Math.random() - 0.5) * 12, t: 0 });
    }
    fun.stuck = [];
  }
  fun.shakeOut = shakeOut;

  // toy snip: visual only, springs back
  function toySnip() {
    state.shears = { t: 0, dur: 1.8, dump: false, snipped: false, sol: null, toy: true };
    setTimeout(() => {}, 0);
    react("brow", 1.8);
  }
  fun.toySnip = toySnip;

  // ---------- milestone props in the world ----------
  const PROPS = [
    { d: 330, side: -1, kind: "axe", label: "LUMBERJACK $10K" },
    { d: 520, side: 1, kind: "crystalball", label: "WIZARD $25K" },
    { d: 760, side: -1, kind: "broom", label: "FLOOR DRAGGER $75K" },
    { d: 1250, side: 1, kind: "heli", label: "SKYSCRAPER $150K" },
    { d: 1700, side: -1, kind: "balloon", label: "CLOUD SWEEPER $350K" },
    { d: 2250, side: 1, kind: "rocket", label: "COSMIC $750K" },
  ];
  function drawProps() {
    for (const pr of PROPS) {
      const y = sy(pr.d);
      if (y < -120 || y > H + 120) continue;
      if (state.mc < STAGES[PROPS.indexOf(pr) + 1].mc * 0.98) continue;
      if (y > H - 190) continue;
      const x = cx + pr.side * (halfWAt(pr.d) + 150);
  
      ctx.save();
      ctx.translate(Math.max(250, Math.min(W - 230, x)), y);
      const bob = Math.sin(state.time * 1.5 + pr.d) * 5;
      ctx.translate(0, bob);
      drawProp(pr.kind);
      ctx.font = "800 12px 'JetBrains Mono', monospace";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const w = ctx.measureText(pr.label).width + 18;
      ctx.fillStyle = "#FFFCF6"; ctx.strokeStyle = "#1B1714"; ctx.lineWidth = 2.5;
      rr(ctx, -w / 2, 46, w, 24, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#1B1714"; ctx.fillText(pr.label, 0, 58);
      ctx.restore();
    }
  }
  function drawProp(kind) {
    const c = ctx;
    c.lineWidth = 3; c.strokeStyle = "#1B1714"; c.lineJoin = "round";
    if (kind === "axe") {
      c.fillStyle = "#9A6234"; rr(c, -4, -34, 8, 70, 3); c.fill(); c.stroke();
      c.fillStyle = "#B9C2C9"; c.beginPath(); c.moveTo(2, -34); c.quadraticCurveTo(34, -40, 36, -14); c.lineTo(2, -12); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#7A4A24"; c.beginPath(); c.ellipse(-26, 30, 22, 12, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    } else if (kind === "crystalball") {
      const g = c.createRadialGradient(-8, -12, 4, 0, 0, 30);
      g.addColorStop(0, "#F3E9FF"); g.addColorStop(1, "#8E6FD1");
      c.fillStyle = g; c.beginPath(); c.arc(0, -4, 28, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = "#C8893F"; c.beginPath(); c.moveTo(-22, 22); c.lineTo(22, 22); c.lineTo(16, 36); c.lineTo(-16, 36); c.closePath(); c.fill(); c.stroke();
      drawStarAt(c, 6, -10, 6, "#fff");
    } else if (kind === "broom") {
      c.fillStyle = "#C8893F"; rr(c, -3, -40, 6, 50, 3); c.fill(); c.stroke();
      c.fillStyle = "#E2B15A"; c.beginPath(); c.moveTo(-10, 8); c.lineTo(10, 8); c.lineTo(20, 38); c.lineTo(-20, 38); c.closePath(); c.fill(); c.stroke();
    } else if (kind === "heli") {
      c.fillStyle = "#E4572E"; c.beginPath(); c.ellipse(0, 0, 30, 18, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = "#BFE3F2"; c.beginPath(); c.ellipse(12, -3, 12, 9, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "#1B1714"; c.lineWidth = 3;
      const a = state.time * 14;
      c.beginPath(); c.moveTo(-Math.cos(a) * 44, -24); c.lineTo(Math.cos(a) * 44, -24); c.moveTo(0, -24); c.lineTo(0, -16); c.stroke();
      c.beginPath(); c.moveTo(-30, 4); c.lineTo(-52, 0); c.stroke();
    } else if (kind === "balloon") {
      c.fillStyle = "#E4572E"; c.beginPath(); c.ellipse(0, -12, 24, 30, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = "#FFF3C9"; c.beginPath(); c.ellipse(0, -12, 8, 30, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "#1B1714"; c.beginPath(); c.moveTo(-8, 16); c.lineTo(-6, 30); c.moveTo(8, 16); c.lineTo(6, 30); c.stroke();
      c.fillStyle = "#C8893F"; rr(c, -9, 30, 18, 12, 3); c.fill(); c.stroke();
    } else if (kind === "rocket") {
      c.fillStyle = "#F4F1EA"; c.beginPath(); c.moveTo(0, -40); c.quadraticCurveTo(16, -16, 14, 16); c.lineTo(-14, 16); c.quadraticCurveTo(-16, -16, 0, -40); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#3E78C8"; c.beginPath(); c.arc(0, -12, 6, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = "#E4572E"; c.beginPath(); c.moveTo(-14, 4); c.lineTo(-26, 20); c.lineTo(-14, 16); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(14, 4); c.lineTo(26, 20); c.lineTo(14, 16); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#F2A93B"; c.beginPath(); c.moveTo(-8, 17); c.lineTo(0, 34 + Math.sin(state.time * 20) * 5); c.lineTo(8, 17); c.closePath(); c.fill();
    }
  }

  // ---------- speech bubble near head ----------
  function headScreen() {
    return { x: cx, y: sy(guyY(300)) };
  }
  function drawSay() {
    if (!fun.say) return;
    const h = headScreen();
    if (h.y < 60 || h.y > H - 40) return; // head-cam shows it instead
    const k = fun.say.t / fun.say.dur;
    const a = k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = "800 20px 'Plus Jakarta Sans', sans-serif";
    const w = ctx.measureText(fun.say.text).width + 28;
    const x = h.x + 120, y = h.y - 70 - Math.sin(Math.min(1, k * 4) * Math.PI / 2) * 8;
    ctx.fillStyle = "#FFFCF6"; ctx.strokeStyle = "#1B1714"; ctx.lineWidth = 3;
    rr(ctx, x - w / 2, y - 20, w, 40, 14); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - w / 2 + 8, y + 14); ctx.lineTo(x - w / 2 - 12, y + 30); ctx.lineTo(x - w / 2 + 24, y + 18); ctx.closePath(); ctx.fillStyle = "#FFFCF6"; ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - w / 2 + 8, y + 19); ctx.lineTo(x - w / 2 - 12, y + 30); ctx.lineTo(x - w / 2 + 24, y + 18); ctx.stroke();
    ctx.fillStyle = "#1B1714"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(fun.say.text, x, y + 1);
    ctx.restore();
  }

  // ---------- head cam ----------
  const hc = document.getElementById("headcam");
  const hcCv = document.getElementById("headcam-cv");
  const hcSay = document.getElementById("headcam-say");
  const hctx = hcCv.getContext("2d");
  function drawHeadcam() {
    const faceTop = sy(guyY(120));
    const on = faceTop < 40;
    hc.classList.toggle("on", on);
    const intro = document.getElementById("intro");
    const chinScreen = sy(0);
    intro.classList.toggle("away", chinScreen < 150 || state.cam > 60);
    if (!on || !guyReady) { hcSay.hidden = true; return; }
    hctx.setTransform(1, 0, 0, 1, 0, 0);
    hctx.clearRect(0, 0, 240, 240);
    hctx.fillStyle = "#1F55D6"; hctx.fillRect(0, 0, 240, 240);
    // source crop around the face
    const s = 0.62;
    hctx.save();
    hctx.translate(120, 128);
    hctx.scale(s, s);
    hctx.drawImage(guyTopImg, -455, -330);
    // reuse face fx by mapping source coords: local = (src - SRC) * GUY_SCALE ; invert
    hctx.scale(1 / GUY_SCALE, 1 / GUY_SCALE);
    hctx.translate(SRC_CX, SRC_CHIN);
    drawFaceFx(hctx);
    hctx.restore();
    if (fun.say) { hcSay.hidden = false; hcSay.textContent = fun.say.text; }
    else hcSay.hidden = true;
  }

  // ---------- hooks into buys/sells ----------
  const baseBuy = triggerBuy;
  triggerBuy = function (o = {}) {
    baseBuy(o);
    const sol = o.sol;
    throwBottle({ wallet: o.wallet || null, sol: sol == null ? null : sol });
  };
  const baseSnip = doSnip;
  doSnip = function (sh) {
    baseSnip(sh);
    react("shock", 1.8);
    say(sh.toy ? "HEY!" : pick(["HEY!", "my beard!", "not the beard!"]), 1.6);
  };

  // demo cadence a bit livelier
  // (demoAmbient lives in app.js; leave timing, bottles come from triggerBuy)

  // ---------- update ----------
  const baseUpdate = update;
  update = function (dt) {
    baseUpdate(dt);
    if (state.frozen) return;
    stepPhysics(dt);
    // look
    let tx = 0, ty = 0;
    if (fun.mouse.inside) {
      const h = headScreen();
      tx = clamp((fun.mouse.x - h.x) / 380, -1, 1);
      ty = clamp((fun.mouse.y - h.y) / 300, -1, 1);
    } else {
      tx = Math.sin(state.time * 0.7) * 0.5;
    }
    fun.look.x = lerp(fun.look.x, tx, 1 - Math.exp(-dt * 8));
    fun.look.y = lerp(fun.look.y, ty, 1 - Math.exp(-dt * 8));
    if (fun.react) { fun.react.t += dt; if (fun.react.t >= fun.react.dur) fun.react = null; }
    if (fun.say) { fun.say.t += dt; if (fun.say.t >= fun.say.dur) fun.say = null; }
    for (const o of fun.stuck) o.born += dt;
    // bottles
    for (const b of fun.bottles) {
      b.t += dt;
      if (!b.hit && b.t >= b.dur) { b.hit = true; splashAt(b); }
    }
    fun.bottles = fun.bottles.filter((b) => b.t < b.dur + 0.25);
    for (const bb of fun.bubbles) { bb.t += dt; bb.vy += 260 * dt; bb.wx += bb.vx * dt; bb.wy += bb.vy * dt; }
    fun.bubbles = fun.bubbles.filter((bb) => bb.t < bb.life);
    for (const f of fun.flying) { f.t += dt; f.vy += 700 * dt; f.x += f.vx * dt; f.wy += f.vy * dt; f.rot += f.vr * dt; }
    fun.flying = fun.flying.filter((f) => f.t < 3 && sy(f.wy) < H + 100);
    // ambient bird hop at low MC
    fun.bird.next -= dt;
    if (fun.bird.next <= 0) { fun.bird.hop = 0.5; fun.bird.next = 5 + Math.random() * 5; }
    if (fun.bird.hop > 0) fun.bird.hop -= dt;
  };

  // ---------- render extras ----------
  const baseRender = render;
  render = function () {
    baseRender();
    ctx.save();
    drawProps();
    drawStuck();
    // flying junk
    for (const f of fun.flying) {
      ctx.save(); ctx.translate(f.x, sy(f.wy)); ctx.rotate(f.rot); drawToy(ctx, f.kind, state.time); ctx.restore();
    }
    // bottles
    for (const b of fun.bottles) {
      const k = Math.min(1, b.t / b.dur);
      const p = bottleTarget(b);
      const x = lerp(b.x0, p.x, k);
      const y = Math.max(196, lerp(b.y0, p.y, k) - Math.sin(k * Math.PI) * 70);
      if (b.hit) continue;
      ctx.save(); ctx.translate(x, y); ctx.rotate(b.t * 9 * b.side);
      drawBottleShape(ctx, 1.15);
      ctx.restore();
      const label = (b.wallet ? b.wallet + "  " : "") + (b.sol != null ? "+" + b.sol.toFixed(2) + " SOL · " + usdText(b.sol) : "TONIC");
      tagPill(x, y - 58, label, "#146C4A");
    }
    // bubbles
    for (const bb of fun.bubbles) {
      const k = bb.t / bb.life;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      if (bb.star) drawStarAt(ctx, bb.wx, sy(bb.wy), bb.r, "#FFC61A");
      else {
        ctx.fillStyle = "rgba(255, 198, 26, 0.85)"; ctx.strokeStyle = "#14110F"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(bb.wx, sy(bb.wy), bb.r * (1 + k * 0.4), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
    // sell tags next to shears
    if (state.shears && state.shears.sol != null) {
      const sh = state.shears;
      const k = sh.t / sh.dur;
      if (k > 0.2 && k < 0.85) {
        const tip = tipPoint();
        tagPill(tip.x + 150, sy(tip.y) - 120, "SELL −" + sh.sol.toFixed(2) + " SOL · " + usdText(sh.sol), "#B23A24");
      }
    }
    drawSay();
    ctx.restore();
    drawHeadcam();
  };

  // ---------- UI wiring ----------
  const presets = document.getElementById("dock-presets");
  const range = document.getElementById("dock-range");
  presets.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-mc]");
    if (!b) return;
    const mc = Number(b.dataset.mc);
    if (mc <= MIN_MC && !isLive()) { state.simOverride = false; setTargetMc(TOKEN_CONFIG.demoStartMc); }
    else { markSim(); const up = mc > state.targetMc; setTargetMc(mc); if (up) triggerBuy({ sol: 1.2, feed: false }); else triggerSell({ sol: 0.8, feed: false }); }
    syncDock();
  });
  range.addEventListener("input", () => { markSim(); setTargetMc(tToMc(Number(range.value) / 1000)); syncDock(); });
  document.getElementById("dock-buy").addEventListener("click", () => {
    markSim();
    setTargetMc(Math.min(MAX_MC, state.targetMc * 1.18 + 800));
    triggerBuy({ sol: 0.5 + Math.random() * 1.5 });
  });
  document.getElementById("dock-sell").addEventListener("click", () => {
    markSim();
    setTargetMc(Math.max(MIN_MC, state.targetMc * 0.9));
    triggerSell({ sol: 0.3 + Math.random() * 0.9 });
  });
  const back = document.getElementById("dock-back");
  back.addEventListener("click", () => { state.simOverride = false; setTargetMc(isLive() && lastLiveMc ? lastLiveMc : TOKEN_CONFIG.demoStartMc); syncDock(); });

  document.getElementById("toy-tonic").addEventListener("click", () => { throwBottle({}); });
  document.getElementById("toy-snip").addEventListener("click", () => { toySnip(); });
  document.getElementById("toy-tangle").addEventListener("click", () => {
    tangleOne();
    react("brow", 1.2);
    say(pick(["what's in there?", "cozy!", "a roommate?"]), 1.4);
    if (fun.stuck[fun.stuck.length - 1].kind === "duck") sfx.quack && sfx.quack(); else sfx.pop && sfx.pop();
  });
  document.getElementById("toy-shake").addEventListener("click", () => { shakeOut(); });

  function syncDock() {
    const mc = state.targetMc;
    range.value = String(Math.round(mcToT(mc) * 1000));
    for (const b of presets.children) b.classList.toggle("active", Math.abs(Number(b.dataset.mc) - mc) / mc < 0.03);
    back.hidden = !state.simOverride;
    back.textContent = isLive() ? "Back to Live" : "Back to demo";
  }
  setInterval(syncDock, 200);
  syncDock();

  // expose for screenshots
  window.__grow.fun = fun;
  window.__grow.tangle = (k) => tangleOne(k);
  window.__grow.tonic = () => throwBottle({});
  window.__grow.shake = () => shakeOut();
  window.__grow.toySnip = () => toySnip();
})();
