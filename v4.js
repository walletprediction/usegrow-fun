// ===================== GROW V4 WORLD =====================
// Bold flat comic outdoor world. The beard grows down off a hilltop, across the
// countryside, through a pop town, into the clouds, then out into space.
(function () {
  const INK = "#14110F";
  const SKY = "#1F55D6";
  const SKY_DEEP = "#173FA8";
  const SUN = "#FFC61A";
  const HILL = "#FFB21E";
  const HILL_2 = "#FF8A1F";
  const FIELD_A = "#F2A21C";
  const FIELD_B = "#E8851A";
  const TOWN_SKY = "#F26A2E";
  const CLOUD_SKY = "#6E3FB5";
  const SPACE = "#141A4A";

  // world bands (world y, 0 at chin, positive down the beard)
  const HILL_Y = 215;       // hilltop horizon
  const HILL_END = 560;     // hill -> fields
  const FIELD_END = 1040;   // fields -> town
  const TOWN_END = 1720;    // town -> cloud sea
  const CLOUD_END = 2360;   // clouds -> space

  // center the guy more than v3 did
  const baseResize = resize;
  resize = function () {
    baseResize();
    cx = Math.round(W * 0.5 + (W > 1100 ? 40 : W > 860 ? 30 : 0));
  };
  resize();

  sceneDarkness = function (y) {
    if (y < TOWN_END - 80) return 0;
    if (y < CLOUD_END) return 0.7;
    return 1;
  };

  function ink(w) { ctx.strokeStyle = INK; ctx.lineWidth = w || 4; ctx.lineJoin = "round"; ctx.lineCap = "round"; }

  function band(y0, y1, color) {
    const a = sy(y0), b = sy(y1);
    if (b < 0 || a > H) return;
    ctx.fillStyle = color;
    ctx.fillRect(0, Math.max(-2, a), W, Math.min(H + 2, b) - Math.max(-2, a) + 1);
  }

  function cloud(x, y, s, fill) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(-70, 18);
    ctx.arc(-46, 4, 22, Math.PI * 0.5, Math.PI * 1.15);
    ctx.arc(-18, -16, 28, Math.PI * 1.0, Math.PI * 1.75);
    ctx.arc(22, -12, 26, Math.PI * 1.2, Math.PI * 1.95);
    ctx.arc(50, 6, 20, Math.PI * 1.45, Math.PI * 0.5);
    ctx.closePath();
    ctx.fillStyle = fill || "#FFFDF6";
    ctx.fill();
    ink(4); ctx.stroke();
    ctx.restore();
  }

  function sun(x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(state.time * 0.05);
    ctx.fillStyle = SUN;
    ink(4);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(r + 10, -9);
      ctx.lineTo(r + 46, 0);
      ctx.lineTo(r + 10, 9);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = SUN; ctx.fill(); ctx.stroke();
    // goofy sun face
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-r * 0.32, -r * 0.12, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.32, -r * 0.12, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, r * 0.08, r * 0.42, 0.25, Math.PI - 0.25); ctx.stroke();
    ctx.restore();
  }

  function bird(x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.lineCap = "round";
    const flap = Math.sin(state.time * 6 + x) * 4;
    ctx.beginPath();
    ctx.moveTo(-16, 0); ctx.quadraticCurveTo(-8, -10 - flap, 0, 0); ctx.quadraticCurveTo(8, -10 - flap, 16, 0);
    ctx.stroke();
    ctx.restore();
  }

  function tree(x, y, s, col) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = "#7A3E1D"; ink(4);
    ctx.fillRect(-7, -34, 14, 36); ctx.strokeRect(-7, -34, 14, 36);
    ctx.fillStyle = col || "#E23B2F";
    ctx.beginPath(); ctx.arc(0, -62, 34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(-24, -44, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(24, -44, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // redraw center to hide inner strokes
    ctx.beginPath(); ctx.arc(0, -52, 26, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function flower(x, y, s, col) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -22); ctx.stroke();
    ctx.fillStyle = col; ink(3);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(Math.cos(a) * 8, -28 + Math.sin(a) * 8, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = SUN; ctx.beginPath(); ctx.arc(0, -28, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // ---------- sky + hilltop ----------
  function drawHilltop() {
    const horizon = sy(HILL_Y);
    ctx.fillStyle = SKY;
    ctx.fillRect(0, 0, W, Math.max(0, Math.min(H, horizon)) + 2);

    // flat comic sunburst rays from the sun, drawn as solid wedges (no gradient)
    const sx = W * 0.80, syy = sy(-250);
    sun(sx, syy, 62);

    const drift = (state.time * 8) % (W + 400);
    cloud(W * 0.60 + Math.sin(state.time * 0.3) * 12, sy(-215), 0.8);
    cloud(cx + 250, sy(-330), 0.5);
    cloud(W * 0.62, sy(-300), 0.85);
    cloud(W * 0.93, sy(-60), 0.6);
    bird(W * 0.18, sy(-40), 1);
    bird(W * 0.24, sy(-70), 0.7);
    bird(W * 0.70, sy(-150), 0.8);

    if (horizon > H + 200) return;

    // rolling hill: big flat amber mound spanning the full width, black horizon line
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, horizon + 70);
    ctx.quadraticCurveTo(W * 0.25, horizon - 60, W * 0.5, horizon + 6);
    ctx.quadraticCurveTo(W * 0.75, horizon + 70, W, horizon - 20);
    ctx.lineTo(W, sy(HILL_END) + 4);
    ctx.lineTo(0, sy(HILL_END) + 4);
    ctx.closePath();
    ctx.fillStyle = HILL;
    ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, horizon + 70);
    ctx.quadraticCurveTo(W * 0.25, horizon - 60, W * 0.5, horizon + 6);
    ctx.quadraticCurveTo(W * 0.75, horizon + 70, W, horizon - 20);
    ctx.stroke();
    ctx.restore();

    // second hill band, deeper orange, full bleed
    const h2 = sy(HILL_Y + 120);
    ctx.beginPath();
    ctx.moveTo(0, h2 + 30);
    ctx.quadraticCurveTo(W * 0.3, h2 - 40, W * 0.55, h2 + 20);
    ctx.quadraticCurveTo(W * 0.8, h2 + 70, W, h2 - 10);
    ctx.lineTo(W, sy(HILL_END) + 4);
    ctx.lineTo(0, sy(HILL_END) + 4);
    ctx.closePath();
    ctx.fillStyle = HILL_2; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, h2 + 30);
    ctx.quadraticCurveTo(W * 0.3, h2 - 40, W * 0.55, h2 + 20);
    ctx.quadraticCurveTo(W * 0.8, h2 + 70, W, h2 - 10);
    ctx.stroke();

    // trees and flowers on the hill, kept off the character
    tree(W * 0.06, sy(HILL_Y + 150), 1.1, "#E23B2F");
    tree(W * 0.14, sy(HILL_Y + 190), 0.8, "#FFC61A");
    tree(W * 0.90, sy(HILL_Y + 140), 1.0, "#E23B2F");
    tree(W * 0.97, sy(HILL_Y + 200), 0.75, "#7B4BD6");
    flower(W * 0.22, sy(HILL_Y + 210), 1, "#FFFDF6");
    flower(W * 0.80, sy(HILL_Y + 215), 1, "#FFFDF6");
  }

  // ---------- countryside fields ----------
  function drawFields() {
    const top = sy(HILL_END), bot = sy(FIELD_END);
    if (bot < 0 || top > H) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, top, W, bot - top); ctx.clip();
    ctx.fillStyle = FIELD_A; ctx.fillRect(0, top, W, bot - top);
    // bold horizontal field stripes, alternating flat colors, full width
    const rows = 7;
    for (let i = 0; i < rows; i++) {
      const y0 = HILL_END + (i * (FIELD_END - HILL_END)) / rows;
      const y1 = HILL_END + ((i + 1) * (FIELD_END - HILL_END)) / rows;
      ctx.fillStyle = i % 2 ? FIELD_B : "#FFC233";
      ctx.fillRect(0, sy(y0), W, sy(y1) - sy(y0) + 1);
      ctx.strokeStyle = INK; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, sy(y0)); ctx.lineTo(W, sy(y0)); ctx.stroke();
    }
    // a winding river crossing the fields, flat cobalt
    ctx.beginPath();
    ctx.moveTo(0, sy(HILL_END + 250));
    ctx.bezierCurveTo(W * 0.3, sy(HILL_END + 180), W * 0.6, sy(HILL_END + 360), W, sy(HILL_END + 260));
    ctx.lineTo(W, sy(HILL_END + 330));
    ctx.bezierCurveTo(W * 0.6, sy(HILL_END + 430), W * 0.3, sy(HILL_END + 250), 0, sy(HILL_END + 320));
    ctx.closePath();
    ctx.fillStyle = SKY; ctx.fill();
    ink(4); ctx.stroke();

    tree(W * 0.08, sy(HILL_END + 150), 1.2, "#E23B2F");
    tree(W * 0.92, sy(HILL_END + 170), 1.1, "#7B4BD6");
    tree(W * 0.18, sy(FIELD_END - 60), 1.0, "#FFC61A");
    tree(W * 0.84, sy(FIELD_END - 40), 1.3, "#E23B2F");
    // hay bales
    for (const [fx, wy] of [[0.12, HILL_END + 420], [0.88, HILL_END + 400]]) {
      const x = W * fx, y = sy(wy);
      ctx.fillStyle = SUN; ink(4);
      ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 14, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(W, top); ctx.stroke();
  }

  // ---------- pop town ----------
  function drawTown() {
    const top = sy(FIELD_END), bot = sy(TOWN_END);
    if (bot < 0 || top > H) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, top, W, bot - top); ctx.clip();
    ctx.fillStyle = TOWN_SKY; ctx.fillRect(0, top, W, bot - top);
    // big flat sun low in the town sky
    ctx.fillStyle = SUN; ink(5);
    ctx.beginPath(); ctx.arc(W * 0.16, sy(FIELD_END + 150), 90, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    cloud(W * 0.78, sy(FIELD_END + 110), 1.1);
    cloud(W * 0.45, sy(FIELD_END + 60), 0.7);

    const cols = ["#FFC61A", "#1F55D6", "#FFF4D6", "#E23B2F", "#7B4BD6", "#FFB21E"];
    const base = sy(TOWN_END - 40);
    let x = -20, i = 0;
    while (x < W + 20) {
      const bw = 110 + rnd(i, 4) * 90;
      const bh = 180 + rnd(i, 9) * 300;
      const yTop = base - bh;
      ctx.fillStyle = cols[i % cols.length];
      ink(5);
      ctx.fillRect(x, yTop, bw, bh + 60);
      ctx.strokeRect(x, yTop, bw, bh + 60);
      // roof cap
      if (i % 3 === 0) {
        ctx.fillStyle = "#E23B2F";
        ctx.beginPath(); ctx.moveTo(x - 8, yTop); ctx.lineTo(x + bw / 2, yTop - 46); ctx.lineTo(x + bw + 8, yTop); ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      // windows
      const winCol = cols[i % cols.length] === "#1F55D6" ? SUN : "#FFFDF6";
      for (let wy = yTop + 26; wy < base - 20; wy += 52) {
        for (let wx = x + 18; wx < x + bw - 30; wx += 44) {
          ctx.fillStyle = ((Math.round(wx) + Math.round(wy)) % 3 === 0) ? INK : winCol;
          ctx.fillRect(wx, wy, 24, 30);
          ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(wx, wy, 24, 30);
        }
      }
      x += bw; i++;
    }
    // street
    ctx.fillStyle = "#2A2440"; ctx.fillRect(0, base, W, sy(TOWN_END) - base + 2);
    ctx.fillStyle = SUN;
    for (let sx2 = 0; sx2 < W; sx2 += 70) ctx.fillRect(sx2, base + 26, 36, 7);
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(W, top); ctx.stroke();
  }

  // ---------- cloud sea ----------
  function drawCloudSea() {
    const top = sy(TOWN_END), bot = sy(CLOUD_END);
    if (bot < 0 || top > H) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, top, W, bot - top); ctx.clip();
    ctx.fillStyle = CLOUD_SKY; ctx.fillRect(0, top, W, bot - top);
    // moon
    ctx.fillStyle = "#FFF4D6"; ink(5);
    ctx.beginPath(); ctx.arc(W * 0.84, sy(TOWN_END + 140), 64, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = CLOUD_SKY;
    ctx.beginPath(); ctx.arc(W * 0.84 + 26, sy(TOWN_END + 124), 54, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 9; i++) {
      const x = rnd(i, 21) * W;
      const y = sy(TOWN_END + 40 + rnd(i, 22) * (CLOUD_END - TOWN_END - 80));
      cloud(x, y + Math.sin(state.time * 0.5 + i) * 5, 1.1 + rnd(i, 23) * 0.9, i % 3 === 0 ? "#FFE7A3" : "#FFFDF6");
    }
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(W, top); ctx.stroke();
  }

  // ---------- space ----------
  function drawSpaceV4() {
    const top = sy(CLOUD_END);
    if (top > H) return;
    ctx.fillStyle = SPACE;
    ctx.fillRect(0, Math.max(0, top), W, H - Math.max(0, top) + 2);
    for (let i = 0; i < 70; i++) {
      const x = rnd(i, 31) * W;
      const wy = CLOUD_END + rnd(i, 32) * 1400;
      const y = sy(wy);
      if (y < -20 || y > H + 20) continue;
      const r = 2 + rnd(i, 33) * 4;
      ctx.fillStyle = i % 4 === 0 ? SUN : "#FFFDF6";
      if (i % 5 === 0) {
        ctx.save(); ctx.translate(x, y); ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const rr2 = k % 2 ? r * 0.45 : r * 1.8;
          const a = -Math.PI / 2 + (k * Math.PI) / 4;
          ctx.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2);
        }
        ctx.closePath(); ctx.fill(); ctx.restore();
      } else {
        ctx.fillRect(x, y, r, r);
      }
    }
    // ringed planet
    const px = W * 0.18, py = sy(CLOUD_END + 260);
    ctx.save(); ctx.translate(px, py); ctx.rotate(-0.35);
    ctx.fillStyle = "#FF8A1F"; ink(5);
    ctx.beginPath(); ctx.ellipse(0, 0, 120, 26, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#E23B2F";
    ctx.beginPath(); ctx.arc(0, 0, 62, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#FF8A1F";
    ctx.beginPath(); ctx.ellipse(0, 8, 120, 18, 0, 0.15, Math.PI - 0.15); ctx.fill();
    ctx.restore();
    // small yellow planet
    ctx.fillStyle = SUN; ink(5);
    ctx.beginPath(); ctx.arc(W * 0.86, sy(CLOUD_END + 520), 46, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(W, top); ctx.stroke();
  }

  drawWorld = function () {
    ctx.fillStyle = SKY;
    ctx.fillRect(0, 0, W, H);
    const topW = state.cam - chinAnchorY() - 40;
    const botW = topW + H + 80;
    if (topW < HILL_END + 40) drawHilltop();
    if (botW > HILL_END - 40 && topW < FIELD_END + 40) drawFields();
    if (botW > FIELD_END - 40 && topW < TOWN_END + 40) drawTown();
    if (botW > TOWN_END - 40 && topW < CLOUD_END + 40) drawCloudSea();
    if (botW > CLOUD_END - 40) drawSpaceV4();
  };
})();
