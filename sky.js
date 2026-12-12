/* سماء اغتراب — فَلَك النصوص
   Loaded ONLY on first tap of the homepage sky entry (see index.html
   loader); the service worker then caches this file stale-while-
   revalidate, so later opens are instant and never heavy.
   Every text is a star; the 15 feelings are constellations.
   Texts come from the already-loaded site data via IghtirabSkyBridge —
   this file downloads nothing else. */
(function(){
"use strict";
var B = window.IghtirabSkyBridge;
if (!B) return;

var FEEL_COLORS = {"الحنين":"#E49435","الشوق":"#EE4D2B","المحبة":"#EE2B65","الفقد":"#7A4ACE","الفراق":"#3D7BAF","الاغتراب":"#37A99E","الصبر":"#56C25B","الإيمان":"#D0A148","اليقين":"#EEBF2B","السكينة":"#51C7BC","الأمل":"#91D247","العزلة":"#619CB8","الذكريات":"#B87761","الحكمة":"#A6754A","الدعاء":"#BB4BCE"};
var REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- styles (injected once, with the file) ---------- */
var css = ""
+ "#skyOverlay{position:fixed;inset:0;z-index:190;background:#01060f;display:none;overflow:hidden;font-family:'Tajawal',sans-serif}"
+ "#skyOverlay.on{display:block}"
+ "#skyCanvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}"
+ "#skyCanvas:active{cursor:grabbing}"
+ ".sky-top{position:absolute;top:0;inset-inline:0;display:flex;align-items:center;gap:.6rem;padding:calc(.7rem + env(safe-area-inset-top)) .9rem .5rem;pointer-events:none;background:linear-gradient(180deg,rgba(1,6,15,.82),transparent)}"
+ ".sky-title{font-family:'Aref Ruqaa',serif;color:#EBCB8B;font-size:1.35rem;line-height:1.4;text-shadow:0 0 18px rgba(212,175,55,.45)}"
+ ".sky-sub{color:rgba(243,235,217,.75);font-size:.78rem;line-height:1.5}"
+ ".sky-top .sp{flex:1}"
+ ".sky-iconbtn{pointer-events:auto;width:2.6rem;height:2.6rem;border-radius:50%;border:1px solid rgba(212,175,55,.55);background:rgba(4,18,32,.72);color:#EBCB8B;font-size:1.05rem;display:flex;align-items:center;justify-content:center;cursor:pointer;flex:none}"
+ ".sky-chips{position:absolute;top:calc(4.4rem + env(safe-area-inset-top));inset-inline:0;display:flex;gap:.45rem;overflow-x:auto;padding:.2rem .9rem .6rem;scrollbar-width:none;-webkit-overflow-scrolling:touch}"
+ ".sky-chips::-webkit-scrollbar{display:none}"
+ ".sky-chip{flex:none;border:1px solid rgba(212,175,55,.4);background:rgba(4,18,32,.66);color:#F3EBD9;border-radius:999px;padding:.34rem .95rem;font-size:.85rem;font-family:'Tajawal',sans-serif;cursor:pointer;display:flex;align-items:center;gap:.4rem;min-height:2.3rem}"
+ ".sky-chip i{width:.55rem;height:.55rem;border-radius:50%;background:var(--fc,#D4AF37);box-shadow:0 0 8px var(--fc,#D4AF37);flex:none}"
+ ".sky-chip.on{border-color:#EBCB8B;background:rgba(212,175,55,.2);color:#fff}"
+ ".sky-actions{position:absolute;bottom:calc(1rem + env(safe-area-inset-bottom));inset-inline:0;display:flex;justify-content:center;gap:.6rem;padding:0 .9rem;pointer-events:none}"
+ ".sky-act{pointer-events:auto;border:1px solid rgba(212,175,55,.6);background:linear-gradient(180deg,rgba(10,34,54,.92),rgba(4,18,32,.92));color:#EBCB8B;border-radius:999px;padding:.6rem 1.25rem;font-size:.92rem;font-weight:700;font-family:'Tajawal',sans-serif;cursor:pointer;min-height:2.8rem;box-shadow:0 8px 24px rgba(0,0,0,.45)}"
+ ".sky-act:active{transform:scale(.97)}"
+ ".sky-hint{position:absolute;bottom:calc(4.6rem + env(safe-area-inset-bottom));inset-inline:0;text-align:center;color:rgba(243,235,217,.62);font-size:.8rem;pointer-events:none;text-shadow:0 1px 8px #000;transition:opacity .8s}"
+ ".sky-search{position:absolute;top:calc(4.3rem + env(safe-area-inset-top));inset-inline:.9rem;display:none;gap:.5rem;z-index:5}"
+ ".sky-search.on{display:flex}"
+ ".sky-search input{flex:1;min-width:0;border:1px solid rgba(212,175,55,.55);background:rgba(4,18,32,.92);color:#F3EBD9;border-radius:999px;padding:.6rem 1.1rem;font-family:'Amiri',serif;font-size:1.05rem;outline:none}"
+ ".sky-card{position:absolute;inset-inline:.8rem;bottom:calc(4.7rem + env(safe-area-inset-bottom));max-height:58dvh;display:none;flex-direction:column;background:linear-gradient(165deg,rgba(10,32,52,.94),rgba(3,14,26,.96));border:1px solid rgba(212,175,55,.65);border-radius:22px;box-shadow:0 24px 60px rgba(0,0,0,.65),inset 0 0 0 1px rgba(235,203,139,.12);padding:1.05rem 1.15rem .95rem;z-index:6}"
+ ".sky-card.on{display:flex;animation:skyRise .45s cubic-bezier(.2,.9,.25,1)}"
+ "@keyframes skyRise{from{transform:translateY(26px);opacity:0}to{transform:none;opacity:1}}"
+ ".sky-card-x{position:absolute;top:.55rem;inset-inline-end:.55rem;width:2.2rem;height:2.2rem;border-radius:50%;border:1px solid rgba(212,175,55,.45);background:rgba(4,18,32,.7);color:#EBCB8B;cursor:pointer;font-size:.95rem}"
+ ".sky-card-chips{display:flex;gap:.4rem;flex-wrap:wrap;margin-bottom:.45rem;padding-inline-end:2.4rem}"
+ ".sky-card-chips span{font-size:.74rem;border:1px solid rgba(212,175,55,.4);color:#EBCB8B;border-radius:999px;padding:.14rem .65rem}"
+ ".sky-card h3{font-family:'Aref Ruqaa',serif;color:#EBCB8B;font-size:1.22rem;line-height:1.55;margin:.1rem 0 .35rem;text-align:center}"
+ ".sky-card-body{overflow-y:auto;font-family:'Amiri',serif;color:#F6EFE0;font-size:1.13rem;line-height:2.05;text-align:center;white-space:pre-line;padding:.15rem .35rem;scrollbar-width:thin}"
+ ".sky-card-author{text-align:center;color:#9fd8cf;font-family:'Amiri',serif;font-size:1rem;margin-top:.45rem}"
+ ".sky-card-btns{display:flex;gap:.5rem;flex-wrap:wrap;justify-content:center;margin-top:.8rem}"
+ ".sky-card-btns button{border:1px solid rgba(212,175,55,.55);background:rgba(212,175,55,.12);color:#EBCB8B;border-radius:999px;padding:.5rem 1.05rem;font-family:'Tajawal',sans-serif;font-size:.88rem;font-weight:700;cursor:pointer;min-height:2.6rem}"
+ ".sky-card-btns button.gold{background:linear-gradient(180deg,#EBCB8B,#C9A227);color:#221701;border-color:#EBCB8B}"
+ ".sky-loading{position:absolute;inset:0;display:none;align-items:center;justify-content:center;color:#EBCB8B;font-family:'Aref Ruqaa',serif;font-size:1.3rem;background:#01060f;z-index:8}"
+ ".sky-loading.on{display:flex}";
var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

/* ---------- DOM ---------- */
var ov = document.createElement("div");
ov.id = "skyOverlay"; ov.setAttribute("role","dialog"); ov.setAttribute("aria-label","سماء اغتراب");
ov.innerHTML =
  '<canvas id="skyCanvas"></canvas>'
+ '<div class="sky-top"><div><div class="sky-title">سماءُ اغتراب</div><div class="sky-sub" id="skySub"></div></div><div class="sp"></div>'
+ '<button type="button" class="sky-iconbtn" id="skySearchBtn" aria-label="ابحث في السماء">⌕</button>'
+ '<button type="button" class="sky-iconbtn" id="skyCloseBtn" aria-label="إغلاق السماء">✕</button></div>'
+ '<div class="sky-search" id="skySearch"><input id="skySearchInput" type="search" placeholder="ابحث عن كلمة أو شاعر…" aria-label="ابحث في السماء">'
+ '<button type="button" class="sky-iconbtn" id="skySearchGo" aria-label="بحث">←</button></div>'
+ '<div class="sky-chips" id="skyChips"></div>'
+ '<div class="sky-hint" id="skyHint">اسحب لتتجول بين النجوم · قرّب بإصبعيك · المس نجمة لتقرأ نصّها</div>'
+ '<div class="sky-actions"><button type="button" class="sky-act" id="skyDailyBtn">✦ نجمة الليلة</button>'
+ '<button type="button" class="sky-act" id="skyRandomBtn">نجمةٌ تختارك</button></div>'
+ '<div class="sky-card" id="skyCard"></div>'
+ '<div class="sky-loading" id="skyLoading">تُضاء النجوم…</div>';
document.body.appendChild(ov);

var canvas = ov.querySelector("#skyCanvas"), ctx = canvas.getContext("2d");
var cardEl = ov.querySelector("#skyCard"), hintEl = ov.querySelector("#skyHint");

/* ---------- world building (deterministic, from live data) ---------- */
function hash(n){ var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
var stars = [], constellations = [], byIdMap = {}, dailyStar = null, built = false;
var WORLD = 5600; /* world units across */

function build(){
  if (built) return; built = true;
  var texts = B.texts(), topics = B.topics();
  var counts = {}; texts.forEach(function(t){ var k = (t.topics && t.topics[0]) || topics[0]; counts[k] = (counts[k]||0)+1; });
  /* constellation centres: golden-angle spiral galaxy */
  topics.forEach(function(tp, i){
    var a = i * 2.399963, r = i === 0 ? 0 : 520 + 440 * Math.sqrt(i);
    constellations.push({ name: tp, color: FEEL_COLORS[tp] || "#D4AF37",
      x: Math.cos(a) * r * 1.25, y: Math.sin(a) * r * 0.82,
      radius: 165 + 21 * Math.sqrt(counts[tp] || 10), count: counts[tp] || 0, stars: [] });
  });
  var cmap = {}; constellations.forEach(function(c){ cmap[c.name] = c; });
  texts.forEach(function(t){
    var c = cmap[(t.topics && t.topics[0])] || constellations[0];
    var h1 = hash(t.id * 3 + 1), h2 = hash(t.id * 7 + 2), h3 = hash(t.id * 13 + 3);
    var ang = h1 * Math.PI * 2, rad = Math.sqrt(h2) * c.radius;
    var s = { t: t, c: c, x: c.x + Math.cos(ang) * rad * 1.18, y: c.y + Math.sin(ang) * rad * 0.8,
      r: 0.9 + Math.min(2.4, (t.body ? t.body.length : 0) / 420) + (t.own ? 0.9 : 0),
      phase: h3 * Math.PI * 2, tw: 0.6 + h3 * 1.4, links: [] };
    stars.push(s); c.stars.push(s); byIdMap[t.id] = s;
    if (t.id === B.dailyId()) dailyStar = s;
  });
  /* constellation lines: each star to its nearest neighbour in-cluster */
  constellations.forEach(function(c){
    var list = c.stars;
    for (var i = 0; i < list.length; i++){
      var best = null, bd = 1e18;
      for (var j = 0; j < list.length; j++){
        if (i === j) continue;
        var dx = list[i].x - list[j].x, dy = list[i].y - list[j].y, d = dx*dx + dy*dy;
        if (d < bd){ bd = d; best = list[j]; }
      }
      if (best && bd < 260*260) list[i].links.push(best);
    }
  });
  ov.querySelector("#skySub").textContent = texts.length.toLocaleString("en-US") + " نجمة · كلُّ نصٍّ نجمة، وكلُّ شعورٍ كوكبة";
  var chips = ov.querySelector("#skyChips");
  chips.innerHTML = '<button type="button" class="sky-chip on" data-sky-feel=""><i style="--fc:#EBCB8B"></i>السماء كلّها</button>'
    + constellations.map(function(c){
        return '<button type="button" class="sky-chip" data-sky-feel="' + B.esc(c.name) + '"><i style="--fc:' + c.color + '"></i>' + B.esc(c.name) + '</button>';
      }).join("");
}

/* ---------- camera & rendering ---------- */
var cam = { x: 0, y: 0, s: 0.16 }, vel = { x: 0, y: 0 }, flight = null;
var W = 0, H = 0, DPR = 1, raf = 0, open = false, focusFeel = "", selected = null;
var shooting = null, nextShoot = 0, stats = { frames: 0, worst: 0, total: 0, drawn: 0 };
var bgStars = [];
for (var i = 0; i < 260; i++) bgStars.push({ x: hash(i+900), y: hash(i+1400), r: hash(i+2000) * 1.1 + 0.3, p: hash(i+2600) * 6.28 });

function resize(){
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = ov.clientWidth; H = ov.clientHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
}
function toScreen(x, y){ return [ (x - cam.x) * cam.s + W/2, (y - cam.y) * cam.s + H/2 ]; }
function flyTo(x, y, s, done){
  flight = { x0: cam.x, y0: cam.y, s0: cam.s, x1: x, y1: y, s1: s,
             t0: performance.now(), dur: REDUCED ? 1 : 1500, done: done || null };
  vel.x = vel.y = 0;
}
function ease(t){ return t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2; }

function draw(now){
  var t0 = performance.now();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  var g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#020a1c"); g.addColorStop(.55, "#031426"); g.addColorStop(.86, "#04263a"); g.addColorStop(1, "#02101e");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  /* distant dust stars (parallax) */
  ctx.fillStyle = "rgba(220,235,255,.55)";
  for (var i = 0; i < bgStars.length; i++){
    var b = bgStars[i];
    var bx = ((b.x * W - cam.x * cam.s * 0.12) % W + W) % W;
    var by = ((b.y * H - cam.y * cam.s * 0.12) % H + H) % H;
    ctx.globalAlpha = .25 + .45 * (0.5 + 0.5 * Math.sin(now / 900 + b.p));
    ctx.beginPath(); ctx.arc(bx, by, b.r, 0, 6.283); ctx.fill();
  }
  ctx.globalAlpha = 1;
  /* nebulae */
  constellations.forEach(function(c){
    var p = toScreen(c.x, c.y), rr = c.radius * 1.7 * cam.s;
    if (p[0] < -rr || p[0] > W + rr || p[1] < -rr || p[1] > H + rr) return;
    var dim = focusFeel && focusFeel !== c.name;
    var ng = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], rr);
    ng.addColorStop(0, hexA(c.color, dim ? .03 : .13));
    ng.addColorStop(.6, hexA(c.color, dim ? .012 : .05));
    ng.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = ng; ctx.beginPath(); ctx.arc(p[0], p[1], rr, 0, 6.283); ctx.fill();
  });
  /* constellation lines */
  if (cam.s > 0.11){
    ctx.lineWidth = 1;
    constellations.forEach(function(c){
      if (focusFeel && focusFeel !== c.name) return;
      ctx.strokeStyle = hexA(c.color, Math.min(.34, (cam.s - .11) * 1.1));
      ctx.beginPath();
      c.stars.forEach(function(s){
        var p = toScreen(s.x, s.y);
        if (p[0] < -60 || p[0] > W + 60 || p[1] < -60 || p[1] > H + 60) return;
        s.links.forEach(function(o){ var q = toScreen(o.x, o.y); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); });
      });
      ctx.stroke();
    });
  }
  /* stars */
  var drawn = 0;
  for (var k = 0; k < stars.length; k++){
    var s = stars[k], p = toScreen(s.x, s.y);
    if (p[0] < -24 || p[0] > W + 24 || p[1] < -24 || p[1] > H + 24) continue;
    drawn++;
    var dimmed = focusFeel && focusFeel !== s.c.name;
    var tw = REDUCED ? 1 : 0.78 + 0.22 * Math.sin(now / 620 * s.tw + s.phase);
    var rr2 = Math.min(4.6, Math.max(0.7, s.r * Math.min(2.6, cam.s * 3.4))) * tw;
    var col = s.t.own ? "#FFD977" : mixWhite(s.c.color);
    ctx.globalAlpha = dimmed ? .13 : .95;
    if (rr2 > 2.3 || (s.t.own && cam.s > .18)){
      var hg = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], rr2 * 4.2);
      hg.addColorStop(0, hexA(col, .5)); hg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(p[0], p[1], rr2 * 4.2, 0, 6.283); ctx.fill();
    }
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(p[0], p[1], rr2, 0, 6.283); ctx.fill();
    if (s.t.own && cam.s > .3){ /* بقلمي: four-point sparkle */
      ctx.strokeStyle = "rgba(255,217,119,.85)"; ctx.lineWidth = 1;
      var L = rr2 * 3.1;
      ctx.beginPath();
      ctx.moveTo(p[0]-L, p[1]); ctx.lineTo(p[0]+L, p[1]);
      ctx.moveTo(p[0], p[1]-L); ctx.lineTo(p[0], p[1]+L); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1; stats.drawn = drawn;
  /* daily star beam */
  if (dailyStar){
    var dp = toScreen(dailyStar.x, dailyStar.y);
    if (dp[0] > -80 && dp[0] < W + 80 && dp[1] > -80 && dp[1] < H + 80){
      var pulse = REDUCED ? .8 : .62 + .38 * Math.sin(now / 480);
      var bg2 = ctx.createLinearGradient(dp[0], dp[1] - 150, dp[0], dp[1]);
      bg2.addColorStop(0, "rgba(235,203,139,0)"); bg2.addColorStop(1, "rgba(235,203,139," + (.3 * pulse) + ")");
      ctx.fillStyle = bg2;
      ctx.beginPath(); ctx.moveTo(dp[0] - 8, dp[1]); ctx.lineTo(dp[0], dp[1] - 150); ctx.lineTo(dp[0] + 8, dp[1]); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(235,203,139," + pulse + ")"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(dp[0], dp[1], 11 + 3 * pulse, 0, 6.283); ctx.stroke();
    }
  }
  /* selected flare */
  if (selected){
    var sp = toScreen(selected.x, selected.y);
    var fl = REDUCED ? 1 : 0.85 + 0.15 * Math.sin(now / 300);
    var fg = ctx.createRadialGradient(sp[0], sp[1], 0, sp[0], sp[1], 46 * fl);
    fg.addColorStop(0, "rgba(255,240,200,.95)"); fg.addColorStop(.25, "rgba(235,203,139,.45)"); fg.addColorStop(1, "rgba(235,203,139,0)");
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(sp[0], sp[1], 46 * fl, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "rgba(235,203,139,.95)"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(sp[0], sp[1], 15 * fl, 0, 6.283); ctx.stroke();
  }
  /* constellation labels */
  ctx.textAlign = "center";
  constellations.forEach(function(c){
    var p = toScreen(c.x, c.y - c.radius - 46);
    if (p[0] < -90 || p[0] > W + 90 || p[1] < 70 || p[1] > H - 90) return;
    var dim = focusFeel && focusFeel !== c.name;
    ctx.font = "700 " + Math.max(13, Math.min(21, 34 * cam.s)) + "px 'Aref Ruqaa',serif";
    ctx.fillStyle = dim ? "rgba(235,203,139,.22)" : "rgba(235,203,139,.96)";
    ctx.shadowColor = "rgba(0,0,0,.9)"; ctx.shadowBlur = 9;
    ctx.fillText(c.name, p[0], p[1]);
    ctx.shadowBlur = 0;
  });
  /* crescent moon */
  var mx = W - 52, my = 178 + (REDUCED ? 0 : Math.sin(now / 2600) * 3);
  ctx.save();
  ctx.shadowColor = "rgba(235,203,139,.8)"; ctx.shadowBlur = 26;
  ctx.fillStyle = "#F3E3B3";
  ctx.beginPath(); ctx.arc(mx, my, 21, 0, 6.283); ctx.fill();
  ctx.shadowBlur = 0; ctx.globalCompositeOperation = "destination-out";
  ctx.beginPath(); ctx.arc(mx + 10, my - 5, 18, 0, 6.283); ctx.fill();
  ctx.restore(); ctx.globalCompositeOperation = "source-over";
  /* sea horizon silhouette */
  var hy = H - 34;
  ctx.fillStyle = "rgba(1,10,20,.92)";
  ctx.beginPath(); ctx.moveTo(0, H);
  for (var x = 0; x <= W; x += 14){
    var wy = hy + Math.sin(x / 57 + now / 1400) * 3.2 + Math.sin(x / 23 - now / 900) * 1.4;
    ctx.lineTo(x, wy);
  }
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(55,169,158,.4)"; ctx.lineWidth = 1;
  ctx.beginPath();
  for (var x2 = 0; x2 <= W; x2 += 14){
    var wy2 = hy + Math.sin(x2 / 57 + now / 1400) * 3.2 + Math.sin(x2 / 23 - now / 900) * 1.4;
    if (x2 === 0) ctx.moveTo(x2, wy2); else ctx.lineTo(x2, wy2);
  }
  ctx.stroke();
  /* shooting star */
  if (!REDUCED){
    if (!shooting && now > nextShoot){
      shooting = { x: W * (0.15 + Math.random() * .6), y: H * (0.08 + Math.random() * .25),
                   vx: 7 + Math.random() * 5, vy: 3.4 + Math.random() * 2, life: 1 };
      nextShoot = now + 5200 + Math.random() * 7000;
    }
    if (shooting){
      shooting.x += shooting.vx; shooting.y += shooting.vy; shooting.life -= .016;
      var sg = ctx.createLinearGradient(shooting.x, shooting.y, shooting.x - shooting.vx * 13, shooting.y - shooting.vy * 13);
      sg.addColorStop(0, "rgba(255,248,225," + Math.max(0, shooting.life) + ")");
      sg.addColorStop(1, "rgba(255,248,225,0)");
      ctx.strokeStyle = sg; ctx.lineWidth = 2; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(shooting.x, shooting.y);
      ctx.lineTo(shooting.x - shooting.vx * 13, shooting.y - shooting.vy * 13); ctx.stroke();
      if (shooting.life <= 0 || shooting.x > W + 90) shooting = null;
    }
  }
  var dt = performance.now() - t0;
  stats.frames++; stats.total += dt; if (dt > stats.worst) stats.worst = dt;
}
function hexA(hex, a){
  var n = parseInt(hex.slice(1), 16);
  return "rgba(" + (n >> 16 & 255) + "," + (n >> 8 & 255) + "," + (n & 255) + "," + a + ")";
}
function mixWhite(hex){
  var n = parseInt(hex.slice(1), 16);
  var r = (n >> 16 & 255), g = (n >> 8 & 255), b = (n & 255);
  r = Math.round(r + (255 - r) * .45); g = Math.round(g + (255 - g) * .45); b = Math.round(b + (255 - b) * .45);
  return "rgb(" + r + "," + g + "," + b + ")";
}
function loop(now){
  if (!open) return;
  if (flight){
    var k = Math.min(1, (now - flight.t0) / flight.dur), e = ease(k);
    cam.x = flight.x0 + (flight.x1 - flight.x0) * e;
    cam.y = flight.y0 + (flight.y1 - flight.y0) * e;
    cam.s = Math.exp(Math.log(flight.s0) + (Math.log(flight.s1) - Math.log(flight.s0)) * e);
    if (k >= 1){ var d = flight.done; flight = null; if (d) d(); }
  } else if (Math.abs(vel.x) > .01 || Math.abs(vel.y) > .01){
    cam.x += vel.x; cam.y += vel.y; vel.x *= .94; vel.y *= .94; clampCam();
  }
  draw(now);
  raf = requestAnimationFrame(loop);
}
function clampCam(){
  var lim = WORLD * .72;
  cam.x = Math.max(-lim, Math.min(lim, cam.x));
  cam.y = Math.max(-lim * .7, Math.min(lim * .7, cam.y));
  cam.s = Math.max(.07, Math.min(2.4, cam.s));
}

/* ---------- gestures ---------- */
var pointers = {}, pinchD = 0, downAt = 0, downXY = null, moved = 0, lastXY = null;
canvas.addEventListener("pointerdown", function(e){
  canvas.setPointerCapture(e.pointerId);
  pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
  var n = Object.keys(pointers).length;
  if (n === 1){ downAt = performance.now(); downXY = { x: e.clientX, y: e.clientY }; lastXY = downXY; moved = 0; vel.x = vel.y = 0; flight = null; }
  if (n === 2){ var p = Object.values(pointers); pinchD = Math.hypot(p[0].x-p[1].x, p[0].y-p[1].y); }
});
canvas.addEventListener("pointermove", function(e){
  if (!pointers[e.pointerId]) return;
  pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
  var pts = Object.values(pointers);
  if (pts.length === 1 && lastXY){
    var dx = e.clientX - lastXY.x, dy = e.clientY - lastXY.y;
    moved += Math.abs(dx) + Math.abs(dy);
    cam.x -= dx / cam.s; cam.y -= dy / cam.s;
    vel.x = -dx / cam.s * .9; vel.y = -dy / cam.s * .9;
    lastXY = { x: e.clientX, y: e.clientY }; clampCam();
  } else if (pts.length === 2){
    var d = Math.hypot(pts[0].x-pts[1].x, pts[0].y-pts[1].y);
    if (pinchD > 0){
      var mid = { x: (pts[0].x+pts[1].x)/2, y: (pts[0].y+pts[1].y)/2 };
      zoomAt(mid.x, mid.y, d / pinchD);
    }
    pinchD = d; moved += 8;
  }
});
function endPointer(e){
  var wasTap = Object.keys(pointers).length === 1 && moved < 9 && performance.now() - downAt < 420;
  delete pointers[e.pointerId]; pinchD = 0; lastXY = null;
  if (wasTap) tapStar(e.clientX, e.clientY);
}
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", function(e){ delete pointers[e.pointerId]; pinchD = 0; lastXY = null; });
canvas.addEventListener("wheel", function(e){
  e.preventDefault(); flight = null;
  zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 0.89);
}, { passive: false });
function zoomAt(px, py, f){
  var wx = cam.x + (px - W/2) / cam.s, wy = cam.y + (py - H/2) / cam.s;
  cam.s = Math.max(.07, Math.min(2.4, cam.s * f));
  cam.x = wx - (px - W/2) / cam.s; cam.y = wy - (py - H/2) / cam.s;
  clampCam();
}
function tapStar(px, py){
  var best = null, bd = 1e18;
  for (var i = 0; i < stars.length; i++){
    var s = stars[i];
    if (focusFeel && focusFeel !== s.c.name) continue;
    var p = toScreen(s.x, s.y), dx = p[0]-px, dy = p[1]-py, d = dx*dx + dy*dy;
    if (d < bd){ bd = d; best = s; }
  }
  var thresh = cam.s < .22 ? 30 : 42;
  if (best && bd < thresh * thresh) selectStar(best, true);
  else closeCard();
}

/* ---------- card ---------- */
function selectStar(s, fly){
  selected = s;
  if (fly) flyTo(s.x, s.y - 130 / Math.max(cam.s, .5) * .5, Math.max(cam.s, .85));
  var t = s.t, author = B.dispAuthor(t);
  var chips = '<span>' + B.esc(B.doorName(t.door)) + '</span>'
    + (t.topics || []).map(function(tp){ return '<span>' + B.esc(tp) + '</span>'; }).join("")
    + (t.own ? '<span>بقلمي</span>' : '');
  cardEl.innerHTML =
    '<button type="button" class="sky-card-x" id="skyCardX" aria-label="إغلاق النص">✕</button>'
  + '<div class="sky-card-chips">' + chips + '</div>'
  + (t.title ? '<h3>' + B.esc(t.title) + '</h3>' : '')
  + '<div class="sky-card-body">' + B.esc(t.body || "") + '</div>'
  + (author ? '<div class="sky-card-author">— ' + B.esc(author) + '</div>' : '')
  + '<div class="sky-card-btns">'
  + '<button type="button" class="gold" id="skyReadBtn">قراءة كاملة</button>'
  + '<button type="button" id="skyShareBtn">مشاركة بطاقة</button>'
  + '<button type="button" id="skyCopyBtn">نسخ</button>'
  + '<button type="button" id="skyFavBtn">' + (B.isFav(t.id) ? '♥ محفوظة' : '♡ مفضلة') + '</button>'
  + '</div>';
  cardEl.classList.add("on");
  hintEl.style.opacity = "0";
  cardEl.querySelector("#skyCardX").onclick = closeCard;
  cardEl.querySelector("#skyReadBtn").onclick = function(){ closeSky(); B.openReader(t.id); };
  cardEl.querySelector("#skyShareBtn").onclick = function(){ B.openCardStudio(t); };
  cardEl.querySelector("#skyCopyBtn").onclick = function(){ B.copyText((t.body || "") + (author ? "\n\n— " + author : "")); };
  cardEl.querySelector("#skyFavBtn").onclick = function(){
    B.toggleFav(t.id);
    this.textContent = B.isFav(t.id) ? '♥ محفوظة' : '♡ مفضلة';
  };
  if (navigator.vibrate) try { navigator.vibrate(8); } catch(e){}
}
function closeCard(){ selected = null; cardEl.classList.remove("on"); cardEl.innerHTML = ""; }

/* ---------- controls ---------- */
ov.querySelector("#skyCloseBtn").onclick = function(){ closeSky(); };
ov.querySelector("#skyDailyBtn").onclick = function(){
  if (!dailyStar) return;
  setFocus("");
  selectStar(dailyStar, false);
  flyTo(dailyStar.x, dailyStar.y - 90, 1.05);
};
ov.querySelector("#skyRandomBtn").onclick = function(){
  var pool = focusFeel ? stars.filter(function(s){ return s.c.name === focusFeel; }) : stars;
  var s = pool[Math.floor(Math.random() * pool.length)];
  selectStar(s, false);
  flyTo(s.x, s.y - 90, 1.0);
};
function setFocus(name){
  focusFeel = name;
  ov.querySelectorAll("[data-sky-feel]").forEach(function(ch){
    ch.classList.toggle("on", ch.getAttribute("data-sky-feel") === name);
  });
}
ov.querySelector("#skyChips").addEventListener("click", function(e){
  var chip = e.target.closest("[data-sky-feel]"); if (!chip) return;
  var name = chip.getAttribute("data-sky-feel");
  closeCard(); setFocus(name); hintEl.style.opacity = "0";
  if (!name){ flyTo(0, 0, fitScale()); return; }
  var c = constellations.filter(function(x){ return x.name === name; })[0];
  if (c) flyTo(c.x, c.y, Math.min(1.15, Math.max(.34, (Math.min(W, H) * .92) / (c.radius * 2.35))));
});
var searchBox = ov.querySelector("#skySearch"), searchInput = ov.querySelector("#skySearchInput");
ov.querySelector("#skySearchBtn").onclick = function(){
  searchBox.classList.toggle("on");
  if (searchBox.classList.contains("on")) searchInput.focus();
};
function normAr(s){
  return String(s || "").replace(/[ً-ٰٟ]/g, "").replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").toLowerCase();
}
function doSearch(){
  var q = normAr(searchInput.value.trim()); if (!q) return;
  var hits = stars.filter(function(s){
    return normAr(s.t.title).indexOf(q) > -1 || normAr(s.t.author).indexOf(q) > -1 || normAr(s.t.body).indexOf(q) > -1;
  });
  if (!hits.length){ B.toast("لا نجمة بهذا الاسم في سماء اغتراب"); return; }
  searchBox.classList.remove("on");
  setFocus("");
  selectStar(hits[0], false);
  flyTo(hits[0].x, hits[0].y - 90, 1.05);
  B.toast("وجدنا " + hits.length.toLocaleString("en-US") + " نجمة — هذه أولاها");
}
ov.querySelector("#skySearchGo").onclick = doSearch;
searchInput.addEventListener("keydown", function(e){ if (e.key === "Enter") doSearch(); });

function fitScale(){ return Math.max(.09, Math.min(W, H) / (WORLD * .78)); }

/* ---------- open / close ---------- */
var firstOpen = true;
function openSky(){
  build();
  ov.classList.add("on"); open = true;
  document.body.style.overflow = "hidden";
  resize();
  if (firstOpen){
    firstOpen = false;
    cam.x = 0; cam.y = 260; cam.s = fitScale() * .55;
    flyTo(0, 0, fitScale());
    setTimeout(function(){ hintEl.style.opacity = "0"; }, 6500);
  }
  nextShoot = performance.now() + 2600;
  cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
}
function closeSky(){
  open = false; ov.classList.remove("on");
  document.body.style.overflow = "";
  cancelAnimationFrame(raf);
}
document.addEventListener("visibilitychange", function(){
  if (!open) return;
  if (document.hidden) cancelAnimationFrame(raf);
  else { cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }
});
window.addEventListener("resize", function(){ if (open) resize(); });

window.IghtirabSky = {
  open: openSky, close: closeSky,
  isOpen: function(){ return open; },
  backStep: function(){
    if (!open) return false;
    if (cardEl.classList.contains("on")){ closeCard(); return true; }
    if (searchBox.classList.contains("on")){ searchBox.classList.remove("on"); return true; }
    closeSky(); return true;
  },
  _stats: stats, _cam: cam,
  _select: function(id){ var s = byIdMap[id]; if (s) selectStar(s, false); return !!s; },
  _stars: function(){ return stars.length; }
};
})();
