// Tideglass Angler — procedural canvas art. Every fish, reed and ripple is drawn
// from code: no images, no fonts, nothing fetched. Shapes are deliberately simple
// silhouettes with pattern overlays so each species reads at a glance.

export function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function lerp(a, b, t) { return a + (b - a) * t; }
export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function mixColor(c1, c2, t) {
  const p = (c) => c.startsWith('rgb')
    ? c.match(/\d+/g).slice(0, 3).map(Number)
    : [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const a = p(c1), b = p(c2);
  const m = a.map((v, i) => Math.round(lerp(v, b[i], clamp(t, 0, 1))));
  return `rgb(${m[0]},${m[1]},${m[2]})`;
}

// Draw a fish centred at (0,0), facing +x, `len` long. `wag` animates the tail.
// `silhouette` renders a flat shadow (unknown codex entries, underwater shadows).
export function drawFish(ctx, sp, len, wag, opts = {}) {
  const h = len * 0.34;
  const body = opts.silhouette ? 'rgba(10,30,40,0.55)' : sp.body;
  const belly = opts.silhouette ? 'rgba(10,30,40,0.55)' : sp.belly;
  const fin = opts.silhouette ? 'rgba(10,30,40,0.55)' : sp.fin;
  ctx.save();
  if (opts.flip) ctx.scale(-1, 1);
  ctx.rotate(opts.tilt || 0);

  // tail fin, wagging
  const tailSwing = Math.sin(wag) * h * 0.55;
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.38, 0);
  ctx.quadraticCurveTo(-len * 0.58, -h * 0.75 + tailSwing, -len * 0.62, -h * 0.95 + tailSwing);
  ctx.quadraticCurveTo(-len * 0.5, tailSwing * 0.6, -len * 0.62, h * 0.95 + tailSwing);
  ctx.quadraticCurveTo(-len * 0.58, h * 0.75 + tailSwing, -len * 0.38, 0);
  ctx.fill();

  // dorsal fin
  ctx.beginPath();
  ctx.moveTo(-len * 0.12, -h * 0.42);
  ctx.quadraticCurveTo(len * 0.02, -h * 0.95, len * 0.2, -h * 0.4);
  ctx.quadraticCurveTo(len * 0.02, -h * 0.3, -len * 0.12, -h * 0.42);
  ctx.fill();

  // body
  const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  grad.addColorStop(0, body);
  grad.addColorStop(0.62, body);
  grad.addColorStop(1, belly);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(len * 0.5, 0);
  ctx.quadraticCurveTo(len * 0.28, -h * 0.55, -len * 0.05, -h * 0.5);
  ctx.quadraticCurveTo(-len * 0.34, -h * 0.42, -len * 0.42, 0);
  ctx.quadraticCurveTo(-len * 0.34, h * 0.42, -len * 0.05, h * 0.5);
  ctx.quadraticCurveTo(len * 0.28, h * 0.55, len * 0.5, 0);
  ctx.fill();

  if (!opts.silhouette) {
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = fin;
    if (sp.pattern === 'bands') {
      for (let i = 0; i < 4; i++) {
        const x = len * (0.22 - i * 0.16);
        ctx.beginPath();
        ctx.ellipse(x, 0, len * 0.045, h * 0.55, 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (sp.pattern === 'spots') {
      const spots = [[0.3,-0.18],[0.12,0.1],[-0.02,-0.22],[-0.16,0.14],[-0.28,-0.08],[0.2,0.24]];
      for (const [sx, sy] of spots) {
        ctx.beginPath();
        ctx.arc(len * sx, h * sy, len * 0.045, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (sp.pattern === 'stripe') {
      ctx.fillRect(-len * 0.45, -h * 0.1, len * 0.95, h * 0.2);
    } else if (sp.pattern === 'patch') {
      ctx.beginPath(); ctx.ellipse(len * 0.15, -h * 0.15, len * 0.16, h * 0.34, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-len * 0.2, h * 0.12, len * 0.13, h * 0.3, -0.3, 0, Math.PI * 2); ctx.fill();
    } else if (sp.pattern === 'glow') {
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#ffe9a3';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(len * (0.32 - i * 0.17), h * 0.18, len * 0.028, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // gill curve + pectoral fin
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = Math.max(1, len * 0.012);
    ctx.beginPath();
    ctx.arc(len * 0.3, 0, h * 0.34, -1.1, 1.1);
    ctx.stroke();
    ctx.fillStyle = fin;
    ctx.beginPath();
    ctx.ellipse(len * 0.16, h * 0.3, len * 0.11, h * 0.16, 0.7 + Math.sin(wag * 1.3) * 0.25, 0, Math.PI * 2);
    ctx.fill();
    // eye
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(len * 0.36, -h * 0.14, len * 0.045, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#16232b';
    ctx.beginPath(); ctx.arc(len * 0.375, -h * 0.14, len * 0.026, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(len * 0.385, -h * 0.19, len * 0.01, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// The angler on the dock: hat, coat, rod arm. `pose` bends the rod and leans the body.
// Returns the rod tip position so the line can be drawn from it.
export function drawAngler(ctx, x, y, s, pose) {
  // pose: { lean:-1..1, rodAngle, bend:0..1, reelSpin }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.rotate(pose.lean * 0.08);

  // legs + boots
  ctx.fillStyle = '#3d4a57';
  ctx.fillRect(-7, -34, 6, 34);
  ctx.fillRect(3, -34, 6, 34);
  ctx.fillStyle = '#2a2f36';
  ctx.fillRect(-9, -4, 11, 5);
  ctx.fillRect(2, -4, 11, 5);
  // coat
  const coat = ctx.createLinearGradient(0, -78, 0, -30);
  coat.addColorStop(0, '#d96f4e');
  coat.addColorStop(1, '#b34f33');
  ctx.fillStyle = coat;
  rr(ctx, -11, -80, 24, 50, 8); ctx.fill();
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(-11, -46, 24, 4);
  // scarf
  ctx.fillStyle = '#2f7f7a';
  rr(ctx, -8, -84, 18, 8, 4); ctx.fill();
  ctx.fillRect(-10, -78, 6, 16 + Math.sin(pose.t * 2.2) * 2);
  // head + hat
  ctx.fillStyle = '#f0c297';
  ctx.beginPath(); ctx.arc(2, -92, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8b64c';
  ctx.beginPath(); ctx.ellipse(2, -99, 17, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  rr(ctx, -7, -112, 18, 14, 5); ctx.fill();
  ctx.fillStyle = '#2f7f7a';
  ctx.fillRect(-7, -102, 18, 4);
  // eye
  ctx.fillStyle = '#26313a';
  ctx.beginPath(); ctx.arc(8, -92, 1.6, 0, Math.PI * 2); ctx.fill();

  // arms to the rod grip
  const gripX = 22, gripY = -58;
  ctx.strokeStyle = '#c65f40';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(6, -72); ctx.quadraticCurveTo(16, -66, gripX, gripY); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, -66); ctx.quadraticCurveTo(14, -58, gripX - 3, gripY + 5); ctx.stroke();
  ctx.fillStyle = '#f0c297';
  ctx.beginPath(); ctx.arc(gripX, gripY, 4, 0, Math.PI * 2); ctx.fill();

  // rod: a bending quadratic from grip to tip
  const rodLen = 150;
  const ang = pose.rodAngle;
  const tipX = gripX + Math.cos(ang) * rodLen;
  const tipY = gripY + Math.sin(ang) * rodLen + pose.bend * 46;
  const midX = gripX + Math.cos(ang) * rodLen * 0.55;
  const midY = gripY + Math.sin(ang) * rodLen * 0.55 + pose.bend * 10;
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(gripX - 8, gripY + 6); ctx.quadraticCurveTo(midX, midY, tipX, tipY); ctx.stroke();
  ctx.strokeStyle = 'rgba(240,220,180,0.85)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(midX, midY); ctx.quadraticCurveTo(lerp(midX, tipX, 0.6), lerp(midY, tipY, 0.6) + pose.bend * 8, tipX, tipY); ctx.stroke();
  // reel
  ctx.fillStyle = '#39434e';
  ctx.beginPath(); ctx.arc(gripX - 2, gripY + 9, 6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9d4dc';
  ctx.lineWidth = 2;
  const ra = pose.reelSpin || 0;
  ctx.beginPath();
  ctx.moveTo(gripX - 2, gripY + 9);
  ctx.lineTo(gripX - 2 + Math.cos(ra) * 8, gripY + 9 + Math.sin(ra) * 8);
  ctx.stroke();

  ctx.restore();
  // rod tip in world space (approx: undo lean, it is small)
  return { x: x + (gripX + Math.cos(ang) * rodLen) * s, y: y + (gripY + Math.sin(ang) * rodLen + pose.bend * 46) * s };
}

export function drawDock(ctx, x, y, w, night) {
  ctx.save();
  const wood = night ? '#4a3a2c' : '#8a6a48';
  const woodDark = night ? '#382b20' : '#6f5439';
  // posts
  ctx.fillStyle = woodDark;
  for (const px of [x + 14, x + w * 0.45, x + w - 22]) ctx.fillRect(px, y, 12, 92);
  // planks
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = i % 2 ? wood : woodDark;
    ctx.fillRect(x + i * (w / 7), y - 8, w / 7 - 3, 10);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(x, y + 2, w, 4);
  // lantern post at the end
  ctx.fillStyle = woodDark;
  ctx.fillRect(x + w - 30, y - 74, 6, 66);
  ctx.fillRect(x + w - 30, y - 74, 20, 5);
  ctx.restore();
}

export function drawLantern(ctx, x, y, t, lit) {
  ctx.save();
  if (lit) {
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 74);
    glow.addColorStop(0, 'rgba(255,196,92,0.5)');
    glow.addColorStop(1, 'rgba(255,196,92,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, 74, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#2e3742';
  rr(ctx, x - 8, y - 12, 16, 24, 4); ctx.fill();
  const flick = lit ? 0.85 + Math.sin(t * 11) * 0.08 + Math.sin(t * 23) * 0.05 : 0.25;
  ctx.fillStyle = `rgba(255,${Math.round(190 * flick + 40)},90,${flick})`;
  rr(ctx, x - 5, y - 8, 10, 16, 3); ctx.fill();
  ctx.fillStyle = '#2e3742';
  ctx.fillRect(x - 9, y - 15, 18, 4);
  ctx.restore();
}

export function drawReeds(ctx, x, baseY, n, t, color, spread = 46) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const rx = x + (i / Math.max(1, n - 1) - 0.5) * spread + Math.sin(i * 7.3) * 6;
    const hgt = 52 + ((i * 37) % 40);
    const sway = Math.sin(t * 1.1 + i * 1.7) * 5;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rx, baseY);
    ctx.quadraticCurveTo(rx + sway * 0.4, baseY - hgt * 0.6, rx + sway, baseY - hgt);
    ctx.stroke();
    if (i % 3 === 0) {
      ctx.fillStyle = '#7a5a38';
      ctx.beginPath();
      ctx.ellipse(rx + sway, baseY - hgt - 6, 3.4, 9, sway * 0.02, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawLily(ctx, x, y, r, flower) {
  ctx.save();
  ctx.fillStyle = 'rgba(63,130,84,0.92)';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, r, 0.32, Math.PI * 2 - 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,80,50,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + r * 0.8, y - r * 0.25); ctx.stroke();
  if (flower) {
    ctx.fillStyle = '#f6b8d0';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * 5, y - 4 + Math.sin(a) * 3, 6, 3.6, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffd94e';
    ctx.beginPath(); ctx.arc(x, y - 4, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawBoat(ctx, x, y, t, tier) {
  // tier 0: none (dock only) — callers skip. 1 rowboat, 2 sailboat silhouette at anchor.
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 0.9) * 2.5);
  ctx.rotate(Math.sin(t * 0.7) * 0.02);
  ctx.fillStyle = '#7a4a34';
  ctx.beginPath();
  ctx.moveTo(-52, 0); ctx.lineTo(52, 0); ctx.lineTo(38, 20); ctx.lineTo(-36, 20); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#96603f';
  ctx.fillRect(-52, -5, 104, 7);
  if (tier >= 2) {
    ctx.strokeStyle = '#5a4030';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, -92); ctx.stroke();
    ctx.fillStyle = 'rgba(250,246,235,0.95)';
    ctx.beginPath();
    ctx.moveTo(3, -90); ctx.quadraticCurveTo(38, -50, 4, -12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(238,228,205,0.9)';
    ctx.beginPath();
    ctx.moveTo(-3, -84); ctx.quadraticCurveTo(-30, -48, -4, -14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d96f4e';
    ctx.beginPath();
    ctx.moveTo(0, -92); ctx.lineTo(20, -86); ctx.lineTo(0, -80); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
