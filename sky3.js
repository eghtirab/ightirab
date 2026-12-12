/* سماء اغتراب v3 — فَلَك النصوص (realistic PSF stars, quiet labels, film grain)
   Loaded ONLY on first tap of the homepage sky entry (see index.html
   loader); the service worker then caches this file and the sky assets
   (assets3/*.webp) stale-while-revalidate, so later opens are instant
   and nothing downloads before the reader asks for the sky.
   Every text is a star orbiting its feeling's planet; the 15 feelings
   are real rendered planets over a photographic nebula. Texts come
   from the already-loaded site data via IghtirabSkyBridge. */
(function(){
"use strict";
var B = window.IghtirabSkyBridge;
if (!B) return;

var FEEL_COLORS = {"الحنين":"#E49435","الشوق":"#EE4D2B","المحبة":"#EE2B65","الفقد":"#7A4ACE","الفراق":"#3D7BAF","الاغتراب":"#37A99E","الصبر":"#56C25B","الإيمان":"#D0A148","اليقين":"#EEBF2B","السكينة":"#51C7BC","الأمل":"#91D247","العزلة":"#619CB8","الذكريات":"#B87761","الحكمة":"#A6754A","الدعاء":"#BB4BCE"};
/* planet sprite radius as a fraction of the 512px sprite half-size
   (ringed planets are smaller in-frame so their rings fit) */
var R_FRAC = [0.6953,0.6953,0.4062,0.6953,0.6953,0.4062,0.6953,0.4062,0.6953,0.6953,0.6953,0.6953,0.6953,0.4062,0.4062];
var RINGED = [0,0,1,0,0,1,0,1,0,0,0,0,0,1,1];
var PAR = 0.8; /* main-layer parallax (nebula .05, ambient .25/.55, near 1.15) */
var REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- styles (injected once, with the file) ---------- */
var css = ""
+ "#skyOverlay{position:fixed;inset:0;z-index:190;background:#01040c;display:none;overflow:hidden;font-family:'Tajawal',sans-serif}"
+ "#skyOverlay.on{display:block}"
+ "#skyCanvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}"
+ "#skyCanvas:active{cursor:grabbing}"
+ ".sky-top{position:absolute;top:0;inset-inline:0;display:flex;align-items:center;gap:.6rem;padding:calc(.7rem + env(safe-area-inset-top)) .9rem .5rem;pointer-events:none;background:linear-gradient(180deg,rgba(1,4,12,.85),transparent)}"
+ ".sky-title{font-family:'Aref Ruqaa',serif;color:#EBCB8B;font-size:1.35rem;line-height:1.4;text-shadow:0 0 18px rgba(212,175,55,.45)}"
+ ".sky-sub{color:rgba(243,235,217,.78);font-size:.78rem;line-height:1.5;text-shadow:0 1px 8px #000}"
+ ".sky-top .sp{flex:1}"
+ ".sky-iconbtn{pointer-events:auto;width:2.6rem;height:2.6rem;border-radius:50%;border:1px solid rgba(212,175,55,.55);background:rgba(4,14,28,.72);color:#EBCB8B;font-size:1.05rem;display:flex;align-items:center;justify-content:center;cursor:pointer;flex:none;backdrop-filter:blur(6px)}"
+ ".sky-chips{position:absolute;top:calc(4.4rem + env(safe-area-inset-top));inset-inline:0;display:flex;gap:.45rem;overflow-x:auto;padding:.2rem .9rem .6rem;scrollbar-width:none;-webkit-overflow-scrolling:touch}"
+ ".sky-chips::-webkit-scrollbar{display:none}"
+ ".sky-chip{flex:none;border:1px solid rgba(212,175,55,.4);background:rgba(4,14,28,.66);color:#F3EBD9;border-radius:999px;padding:.34rem .95rem;font-size:.85rem;font-family:'Tajawal',sans-serif;cursor:pointer;display:flex;align-items:center;gap:.45rem;min-height:2.3rem;backdrop-filter:blur(6px)}"
+ ".sky-chip i{width:.85rem;height:.85rem;border-radius:50%;flex:none;background:radial-gradient(circle at 34% 30%,rgba(255,255,255,.95),var(--fc,#D4AF37) 52%,rgba(0,0,0,.85) 105%);box-shadow:0 0 9px var(--fc,#D4AF37)}"
+ ".sky-chip.on{border-color:#EBCB8B;background:rgba(212,175,55,.2);color:#fff}"
+ ".sky-actions{position:absolute;bottom:calc(1rem + env(safe-area-inset-bottom));inset-inline:0;display:flex;justify-content:center;gap:.6rem;padding:0 .9rem;pointer-events:none}"
+ ".sky-act{pointer-events:auto;border:1px solid rgba(212,175,55,.6);background:linear-gradient(180deg,rgba(10,30,52,.92),rgba(4,14,28,.92));color:#EBCB8B;border-radius:999px;padding:.6rem 1.25rem;font-size:.92rem;font-weight:700;font-family:'Tajawal',sans-serif;cursor:pointer;min-height:2.8rem;box-shadow:0 8px 24px rgba(0,0,0,.45)}"
+ ".sky-act:active{transform:scale(.97)}"
+ ".sky-hint{position:absolute;bottom:calc(4.6rem + env(safe-area-inset-bottom));inset-inline:0;text-align:center;color:rgba(243,235,217,.72);font-size:.8rem;pointer-events:none;text-shadow:0 1px 8px #000;transition:opacity .8s;padding:0 1rem}"
+ ".sky-search{position:absolute;top:calc(4.3rem + env(safe-area-inset-top));inset-inline:.9rem;display:none;gap:.5rem;z-index:5}"
+ ".sky-search.on{display:flex}"
+ ".sky-search input{flex:1;min-width:0;border:1px solid rgba(212,175,55,.55);background:rgba(4,14,28,.92);color:#F3EBD9;border-radius:999px;padding:.6rem 1.1rem;font-family:'Amiri',serif;font-size:1.05rem;outline:none}"
+ ".sky-card{position:absolute;inset-inline:.8rem;bottom:calc(4.7rem + env(safe-area-inset-bottom));max-height:58dvh;display:none;flex-direction:column;background:linear-gradient(165deg,rgba(10,30,52,.94),rgba(3,12,24,.96));border:1px solid rgba(212,175,55,.65);border-radius:22px;box-shadow:0 24px 60px rgba(0,0,0,.65),inset 0 0 0 1px rgba(235,203,139,.12);padding:1.05rem 1.15rem .95rem;z-index:6;backdrop-filter:blur(10px)}"
+ ".sky-card.on{display:flex;animation:skyRise .45s cubic-bezier(.2,.9,.25,1)}"
+ "@keyframes skyRise{from{transform:translateY(26px);opacity:0}to{transform:none;opacity:1}}"
+ ".sky-card-x{position:absolute;top:.55rem;inset-inline-end:.55rem;width:2.2rem;height:2.2rem;border-radius:50%;border:1px solid rgba(212,175,55,.45);background:rgba(4,14,28,.7);color:#EBCB8B;cursor:pointer;font-size:.95rem}"
+ ".sky-card-chips{display:flex;gap:.4rem;flex-wrap:wrap;margin-bottom:.45rem;padding-inline-end:2.4rem}"
+ ".sky-card-chips span{font-size:.74rem;border:1px solid rgba(212,175,55,.4);color:#EBCB8B;border-radius:999px;padding:.14rem .65rem}"
+ ".sky-card h3{font-family:'Aref Ruqaa',serif;color:#EBCB8B;font-size:1.22rem;line-height:1.55;margin:.1rem 0 .35rem;text-align:center}"
+ ".sky-card-body{overflow-y:auto;font-family:'Amiri',serif;color:#F6EFE0;font-size:1.13rem;line-height:2.05;text-align:center;white-space:pre-line;padding:.15rem .35rem;scrollbar-width:thin}"
+ ".sky-card-author{text-align:center;color:#9fd8cf;font-family:'Amiri',serif;font-size:1rem;margin-top:.45rem}"
+ ".sky-card-btns{display:flex;gap:.5rem;flex-wrap:wrap;justify-content:center;margin-top:.8rem}"
+ ".sky-card-btns button{border:1px solid rgba(212,175,55,.55);background:rgba(212,175,55,.12);color:#EBCB8B;border-radius:999px;padding:.5rem 1.05rem;font-family:'Tajawal',sans-serif;font-size:.88rem;font-weight:700;cursor:pointer;min-height:2.6rem}"
+ ".sky-card-btns button.gold{background:linear-gradient(180deg,#EBCB8B,#C9A227);color:#221701;border-color:#EBCB8B}"
+ ".sky-loading{position:absolute;inset:0;display:none;align-items:center;justify-content:center;color:#EBCB8B;font-family:'Aref Ruqaa',serif;font-size:1.35rem;background:radial-gradient(70% 55% at 50% 42%,#07263e,#01040c 75%);z-index:8;transition:opacity .6s}"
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
+ '<div class="sky-hint" id="skyHint">اسحب لتتجول بين الكواكب · قرّب بإصبعيك · المس كوكبًا أو نجمة لتقرأ</div>'
+ '<div class="sky-actions"><button type="button" class="sky-act" id="skyDailyBtn">✦ نجمة الليلة</button>'
+ '<button type="button" class="sky-act" id="skyRandomBtn">نجمةٌ تختارك</button></div>'
+ '<div class="sky-card" id="skyCard"></div>'
+ '<div class="sky-loading" id="skyLoading">تُضاء السماء…</div>';
document.body.appendChild(ov);

var canvas = ov.querySelector("#skyCanvas"), ctx = canvas.getContext("2d");
var cardEl = ov.querySelector("#skyCard"), hintEl = ov.querySelector("#skyHint");
var loadingEl = ov.querySelector("#skyLoading");

/* ---------- helpers ---------- */
function hash(n){ var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function hexA(hex, a){
  var n = parseInt(hex.slice(1), 16);
  return "rgba(" + (n >> 16 & 255) + "," + (n >> 8 & 255) + "," + (n & 255) + "," + a + ")";
}
function mixRGB(hex, f){
  var n = parseInt(hex.slice(1), 16);
  var r = (n >> 16 & 255), g = (n >> 8 & 255), b = (n & 255);
  return [Math.round(r + (255 - r) * f), Math.round(g + (255 - g) * f), Math.round(b + (255 - b) * f)];
}
function mixWhite(hex, f){
  var m = mixRGB(hex, f);
  return "rgb(" + m[0] + "," + m[1] + "," + m[2] + ")";
}
function rgbaOf(m, a){ return "rgba(" + m[0] + "," + m[1] + "," + m[2] + "," + a + ")"; }
var glowCache = {};
function glowSprite(color){
  if (glowCache[color]) return glowCache[color];
  var c = document.createElement("canvas"); c.width = c.height = 128;
  var g = c.getContext("2d");
  var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  /* steep photographic falloff — no blobby disc edge */
  gr.addColorStop(0, hexA(color, .5)); gr.addColorStop(.16, hexA(color, .24));
  gr.addColorStop(.42, hexA(color, .08)); gr.addColorStop(.72, hexA(color, .022));
  gr.addColorStop(1, hexA(color, 0));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  glowCache[color] = c; return c;
}
/* point-spread sprite for the brightest text-stars: white-hot core,
   whisper of feeling tint in the halo only */
var psfCache = {};
function psfSprite(color){
  if (psfCache[color]) return psfCache[color];
  var c = document.createElement("canvas"); c.width = c.height = 64;
  var g = c.getContext("2d");
  var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,.95)");
  gr.addColorStop(.07, rgbaOf(mixRGB(color, .78), .8));
  gr.addColorStop(.2, rgbaOf(mixRGB(color, .62), .3));
  gr.addColorStop(.45, rgbaOf(mixRGB(color, .5), .09));
  gr.addColorStop(1, rgbaOf(mixRGB(color, .5), 0));
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  psfCache[color] = c; return c;
}
/* diffraction spikes: one pre-rendered tapered cross, drawn rotated at
   low alpha for the brightest few only — never a cartoon plus-sign */
var spikeImg = null;
function spikeSprite(){
  if (spikeImg) return spikeImg;
  var c = document.createElement("canvas"); c.width = c.height = 160;
  var g = c.getContext("2d");
  for (var k = 0; k < 4; k++){
    g.save(); g.translate(80, 80); g.rotate(k * Math.PI / 2);
    var gr = g.createLinearGradient(0, 0, 78, 0);
    gr.addColorStop(0, "rgba(255,246,222,.85)");
    gr.addColorStop(.35, "rgba(255,246,222,.32)");
    gr.addColorStop(1, "rgba(255,246,222,0)");
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, -1.15); g.lineTo(78, 0); g.lineTo(0, 1.15); g.closePath(); g.fill();
    g.restore();
  }
  spikeImg = c; return c;
}
/* soft foreground bokeh disc (edge slightly brighter, like a defocused lens) */
var bokehCache = {};
function bokehSprite(warm){
  var key = warm ? "w" : "c";
  if (bokehCache[key]) return bokehCache[key];
  var c = document.createElement("canvas"); c.width = c.height = 128;
  var g = c.getContext("2d");
  var base = warm ? "255,232,196" : "196,220,255";
  var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(" + base + ",.05)");
  gr.addColorStop(.72, "rgba(" + base + ",.035)");
  gr.addColorStop(.92, "rgba(" + base + ",.1)");
  gr.addColorStop(1, "rgba(" + base + ",0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  bokehCache[key] = c; return c;
}
/* dark contact-shadow sprite behind planets (ambient occlusion) */
var shadowImg = null;
function shadowSprite(){
  if (shadowImg) return shadowImg;
  var c = document.createElement("canvas"); c.width = c.height = 128;
  var g = c.getContext("2d");
  var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(0,0,4,.62)"); gr.addColorStop(.55, "rgba(0,0,4,.34)");
  gr.addColorStop(1, "rgba(0,0,4,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  shadowImg = c; return c;
}

/* ---------- world building (deterministic, from live data) ---------- */
var stars = [], planets = [], byIdMap = {}, dailyStar = null, built = false;
var WORLD_X = 3600, WORLD_Y = 2700;
/* placement rank: signature + largest planets near the centre */
var RANK = {5:0, 2:1, 13:2, 4:3, 1:4, 7:5, 3:6, 6:7, 0:8, 14:9, 10:10, 11:11, 8:12, 12:13, 9:14};

function build(){
  if (built) return; built = true;
  var texts = B.texts(), topics = B.topics();
  var counts = {}; texts.forEach(function(t){ var k = (t.topics && t.topics[0]) || topics[0]; counts[k] = (counts[k]||0)+1; });
  topics.forEach(function(tp, i){
    var rank = (RANK[i] !== undefined ? RANK[i] : i);
    var a = rank * 2.399963 + 0.65;
    var r = rank === 0 ? 0 : 640 + 475 * Math.sqrt(rank);
    var count = counts[tp] || 0;
    var R = Math.max(92, Math.min(152, 88 + 2.6 * Math.sqrt(count)));
    planets.push({ idx: i, name: tp, color: FEEL_COLORS[tp] || "#D4AF37",
      x: Math.cos(a) * r * 1.28, y: Math.sin(a) * r * 0.84,
      R: R, shellIn: R * 1.3, shellOut: R * 2.05 + 13 * Math.sqrt(count),
      count: count, stars: [], phase: hash(i * 31 + 7) * 6.283,
      img: null, imgAt: 0, label: null });
  });
  var pmap = {}; planets.forEach(function(p){ pmap[p.name] = p; });
  texts.forEach(function(t){
    var p = pmap[(t.topics && t.topics[0])] || planets[0];
    var h1 = hash(t.id * 3 + 1), h2 = hash(t.id * 7 + 2), h3 = hash(t.id * 13 + 3);
    var rad = p.shellIn + (p.shellOut - p.shellIn) * Math.pow(h2, 0.75);
    /* magnitude: many faint, few brilliant — length compressed hard,
       بقلمي lifted into the bright class */
    var len = t.body ? t.body.length : 0;
    var mag = Math.pow(Math.min(1, len / 1500), 0.62);
    if (t.own) mag = Math.max(mag, 0.78);
    var alpha = 0.3 + 0.7 * Math.pow(mag, 0.8);
    var s = { t: t, p: p, ang: h1 * Math.PI * 2, rad: rad,
      w: REDUCED ? 0 : 0.016 * (300 / rad) * (0.75 + h3 * 0.5),
      r: 0.85 + Math.min(2.3, len / 460) + (t.own ? 0.85 : 0),
      mag: mag, bin: Math.min(3, Math.floor(alpha * 4)),
      bright: mag > 0.8, spike: !!t.own || mag > 0.94,
      spikeRot: (hash(t.id * 17 + 5) - 0.5) * 0.55,
      phase: h3 * Math.PI * 2, tw: 0.6 + h3 * 1.4, frozen: null };
    stars.push(s); p.stars.push(s); byIdMap[t.id] = s;
    if (t.id === B.dailyId()) dailyStar = s;
  });
  ov.querySelector("#skySub").textContent = texts.length.toLocaleString("en-US") + " نجمة · كلُّ نصٍّ نجمة، وكلُّ شعورٍ كوكب";
  var chips = ov.querySelector("#skyChips");
  chips.innerHTML = '<button type="button" class="sky-chip on" data-sky-feel=""><i style="--fc:#EBCB8B"></i>السماء كلّها</button>'
    + planets.map(function(p){
        return '<button type="button" class="sky-chip" data-sky-feel="' + B.esc(p.name) + '"><i style="--fc:' + p.color + '"></i>' + B.esc(p.name) + '</button>';
      }).join("");
}
function planetPos(p, now){
  return { x: p.x, y: p.y + (REDUCED ? 0 : Math.sin(now / 5200 + p.phase) * 9) };
}
function starPos(s, now){
  var c = planetPos(s.p, now);
  var a = s.frozen !== null ? s.frozen : s.ang + (now / 1000) * s.w;
  return { x: c.x + Math.cos(a) * s.rad, y: c.y + Math.sin(a) * s.rad * 0.8, back: Math.sin(a) < 0 };
}

/* ---------- assets (requested only when the sky first opens) ---------- */
var nebulaImg = null, assetsLoaded = 0, assetsStarted = false;
function loadAssets(){
  if (assetsStarted) return; assetsStarted = true;
  var neb = new Image();
  neb.onload = function(){ nebulaImg = neb; assetsLoaded++; hideLoading(); };
  neb.onerror = function(){ hideLoading(); };
  neb.src = "assets3/sky-nebula.webp";
  planets.forEach(function(p){
    var im = new Image();
    im.onload = function(){ p.img = im; p.imgAt = performance.now(); assetsLoaded++; };
    im.src = "assets3/planet-" + p.idx + ".webp";
  });
  setTimeout(hideLoading, 2600);
}
var loadingHidden = false;
function hideLoading(){
  if (loadingHidden) return; loadingHidden = true;
  loadingEl.style.opacity = "0";
  setTimeout(function(){ loadingEl.classList.remove("on"); }, 650);
}

/* ---------- ambient depth starfield (pre-rendered tiles + near layer) ---------- */
var TILE = 1024;
function makeTile(seed, count, maxR, brightEvery){
  var c = document.createElement("canvas"); c.width = c.height = TILE;
  var g = c.getContext("2d");
  var temps = ["#ffffff", "#ffffff", "#eef4ff", "#dbe9ff", "#fff4e0", "#ffe9c4", "#e8f4ff"];
  for (var i = 0; i < count; i++){
    var x = hash(seed + i * 3) * TILE, y = hash(seed + i * 3 + 1) * TILE;
    var mag = Math.pow(hash(seed + i * 3 + 2), 3.4); /* steep: mostly faint pinpoints */
    var r = 0.3 + mag * maxR, col = temps[Math.floor(hash(seed + i * 7) * temps.length)];
    var a = 0.22 + mag * 0.78;
    /* wrap copies (incl. corners) so tiles are seamless */
    for (var ox = -TILE; ox <= TILE; ox += TILE)
    for (var oy = -TILE; oy <= TILE; oy += TILE){
      var px = x + ox, py = y + oy;
      if (px < -40 || px > TILE + 40 || py < -40 || py > TILE + 40) continue;
      if (i % brightEvery === 0){ /* PSF halo + thin rotated spikes, brightest only */
        var hg = g.createRadialGradient(px, py, 0, px, py, r * 8);
        hg.addColorStop(0, "rgba(255,250,238,.42)"); hg.addColorStop(.3, "rgba(255,250,238,.12)");
        hg.addColorStop(1, "rgba(255,250,238,0)");
        g.fillStyle = hg; g.beginPath(); g.arc(px, py, r * 8, 0, 6.283); g.fill();
        var L = r * 7.5, rot = (hash(seed + i * 11) - 0.5) * 0.6;
        g.save(); g.translate(px, py); g.rotate(rot);
        g.strokeStyle = "rgba(255,250,238,.22)"; g.lineWidth = 0.7;
        g.beginPath(); g.moveTo(-L, 0); g.lineTo(L, 0); g.moveTo(0, -L); g.lineTo(0, L); g.stroke();
        g.restore();
      } else if (mag > 0.45){ /* faint halo for mid stars */
        var mg = g.createRadialGradient(px, py, 0, px, py, r * 3.6);
        mg.addColorStop(0, "rgba(240,246,255,.16)"); mg.addColorStop(1, "rgba(240,246,255,0)");
        g.fillStyle = mg; g.beginPath(); g.arc(px, py, r * 3.6, 0, 6.283); g.fill();
      }
      g.globalAlpha = a; g.fillStyle = col;
      g.beginPath(); g.arc(px, py, r, 0, 6.283); g.fill();
      if (mag > 0.6){ /* white-hot core */
        g.globalAlpha = Math.min(1, a + 0.25); g.fillStyle = "#ffffff";
        g.beginPath(); g.arc(px, py, r * 0.45, 0, 6.283); g.fill();
      }
      g.globalAlpha = 1;
    }
  }
  return c;
}
var tileFar = null, tileMid = null, nearStars = [], bokeh = [];
for (var ni = 0; ni < 130; ni++) nearStars.push({
  x: hash(ni + 5100), y: hash(ni + 5700), r: 0.45 + Math.pow(hash(ni + 6300), 2.4) * 1.25,
  p: hash(ni + 6900) * 6.283, col: ["#ffffff","#ffffff","#dbe9ff","#ffe9c4"][ni % 4] });
/* few large, very soft defocused discs drifting in the near foreground */
for (var bi = 0; bi < 11; bi++) bokeh.push({
  x: hash(bi + 9100), y: hash(bi + 9700), r: 34 + hash(bi + 10300) * 62,
  warm: bi % 3 === 0, a: 0.5 + hash(bi + 10900) * 0.5 });

/* ---------- camera & rendering ---------- */
var cam = { x: 0, y: 0, s: 0.2 }, vel = { x: 0, y: 0 }, flight = null;
var W = 0, H = 0, DPR = 1, raf = 0, open = false, focusFeel = "", selected = null;
var shooting = null, nextShoot = 0, stats = { frames: 0, worst: 0, total: 0, drawn: 0 };
var vignette = null, cineGrad = null, prevCam = null, screenVel = { x: 0, y: 0 };
var grainTile = null, grainOx = 0, grainOy = 0, grainAt = 0;
function makeGrain(){
  var c = document.createElement("canvas"); c.width = c.height = 256;
  var g = c.getContext("2d"), img = g.createImageData(256, 256), d = img.data;
  for (var i = 0; i < d.length; i += 4){
    var v = 96 + Math.floor(Math.random() * 64); /* centred near overlay-neutral grey */
    d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function resize(){
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = ov.clientWidth; H = ov.clientHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  vignette = ctx.createRadialGradient(W/2, H/2, Math.min(W, H) * .36, W/2, H/2, Math.max(W, H) * .76);
  vignette.addColorStop(0, "rgba(0,0,0,0)"); vignette.addColorStop(.62, "rgba(0,2,8,.18)");
  vignette.addColorStop(1, "rgba(0,1,6,.78)");
  cineGrad = ctx.createLinearGradient(0, 0, 0, H);
  cineGrad.addColorStop(0, "rgba(0,1,6,.34)"); cineGrad.addColorStop(.16, "rgba(0,1,6,0)");
  cineGrad.addColorStop(.84, "rgba(0,1,6,0)"); cineGrad.addColorStop(1, "rgba(0,1,6,.4)");
}
function toScreen(x, y){ return [ (x - cam.x * PAR) * cam.s + W/2, (y - cam.y * PAR) * cam.s + H/2 ]; }
function flyTo(x, y, s, dur, done){
  var dist = Math.hypot(x - cam.x * PAR, y - cam.y * PAR);
  flight = { x0: cam.x, y0: cam.y, s0: cam.s, x1: x / PAR, y1: y / PAR, s1: s,
             t0: performance.now(), dur: REDUCED ? 1 : (dur || Math.min(1900, 1150 + dist * 0.2)),
             arc: Math.min(0.42, dist / 5200), done: done || null };
  vel.x = vel.y = 0;
}
function ease(t){ return t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2; }
function fitScale(){ return Math.max(.05, Math.min(W / (WORLD_X * 2.05), H / (WORLD_Y * 2.05))); }
function clampCam(){
  cam.x = Math.max(-WORLD_X / PAR, Math.min(WORLD_X / PAR, cam.x));
  cam.y = Math.max(-WORLD_Y / PAR, Math.min(WORLD_Y / PAR, cam.y));
  cam.s = Math.max(.05, Math.min(2.6, cam.s));
}

function drawTileLayer(tile, factor, alpha){
  if (!tile) return;
  var ox = ((-cam.x * factor * cam.s) % TILE + TILE) % TILE - TILE;
  var oy = ((-cam.y * factor * cam.s) % TILE + TILE) % TILE - TILE;
  ctx.globalAlpha = alpha;
  for (var x = ox; x < W; x += TILE)
    for (var y = oy; y < H; y += TILE)
      ctx.drawImage(tile, x, y);
  ctx.globalAlpha = 1;
}

function draw(now){
  var t0 = performance.now();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  /* deep space base */
  var g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#020713"); g.addColorStop(.6, "#03101f"); g.addColorStop(1, "#010409");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  /* photographic nebula backdrop — barely moves (parallax .05), slow breathing */
  if (nebulaImg){
    var breathe = REDUCED ? 1 : 1 + 0.012 * Math.sin(now / 9000);
    var cover = Math.max(W / nebulaImg.width, H / nebulaImg.height) * 1.16 * breathe;
    var nw = nebulaImg.width * cover, nh = nebulaImg.height * cover;
    var nx = (W - nw) / 2 - cam.x * 0.05 * cam.s;
    var ny = (H - nh) / 2 - cam.y * 0.05 * cam.s;
    nx = Math.max(W - nw, Math.min(0, nx)); ny = Math.max(H - nh, Math.min(0, ny));
    ctx.globalAlpha = .96;
    ctx.drawImage(nebulaImg, nx, ny, nw, nh);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(1,5,14,.13)"; ctx.fillRect(0, 0, W, H);
  }
  /* depth starfield */
  drawTileLayer(tileFar, 0.25, REDUCED ? .68 : .62 + .07 * Math.sin(now / 1700));
  drawTileLayer(tileMid, 0.55, .86);

  /* camera speed -> streaks */
  var speed = Math.hypot(screenVel.x, screenVel.y);
  var streak = REDUCED ? 0 : Math.max(0, Math.min(30, (speed - 300) / 26));
  var sdx = speed > 1 ? -screenVel.x / speed : 0, sdy = speed > 1 ? -screenVel.y / speed : 0;

  var drawn = 0;
  /* zoom grows cores gently and caps small — stars stay points, not discs */
  var flare = Math.max(.72, Math.min(1.85, cam.s * 1.18));
  var BIN_ALPHA = [.34, .52, .74, .96];

  function drawStarBatch(backPass){
    /* batch by feeling x magnitude-bin: alpha varies by magnitude while
       staying a handful of paths. Colour is near-white (mixWhite .75) —
       the feeling survives only as a whisper of tint. */
    var groups = {};
    for (var k = 0; k < stars.length; k++){
      var s = stars[k];
      var pos = starPos(s, now);
      if (pos.back !== backPass) continue;
      var p = toScreen(pos.x, pos.y);
      if (p[0] < -30 || p[0] > W + 30 || p[1] < -30 || p[1] > H + 30) continue;
      drawn++;
      var dimmed = focusFeel && focusFeel !== s.p.name;
      /* scintillation moves alpha (bright pass) far more than size (±5%) */
      var tw = REDUCED ? 1 : 0.95 + 0.05 * Math.sin(now / 620 * s.tw + s.phase);
      var rr = Math.min(2.5, (0.4 + 1.18 * Math.pow(s.mag, 1.45) + (s.t.own ? .3 : 0)) * flare) * tw;
      var key = (s.t.own ? "own" : s.p.name) + "|" + s.bin + (dimmed ? "|d" : "");
      (groups[key] = groups[key] || []).push([s, p, rr]);
    }
    var gIdx = 0;
    Object.keys(groups).forEach(function(key){
      var list = groups[key], dimmed = key.slice(-2) === "|d";
      var own = key.indexOf("own") === 0;
      var bin = list[0][0].bin;
      var baseA = BIN_ALPHA[bin] * (dimmed ? .12 : 1);
      var coreCol = own ? "#FFF1CF" : mixWhite(list[0][0].p.color, .75);
      ctx.lineCap = "round";
      if (streak > 2){
        /* tapered streaks: long faint tail + short brighter head segment,
           alpha scaled by camera speed */
        var sA = Math.min(.8, .22 + streak / 42) * (dimmed ? .25 : 1);
        ctx.strokeStyle = coreCol;
        ctx.globalAlpha = sA * .38; ctx.lineWidth = .7;
        ctx.beginPath();
        list.forEach(function(it){
          var p = it[1], len = streak * (0.55 + it[2] * .35);
          ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + sdx * len, p[1] + sdy * len);
        });
        ctx.stroke();
        ctx.globalAlpha = sA; ctx.lineWidth = 1.15;
        ctx.beginPath();
        list.forEach(function(it){
          var p = it[1], len = streak * (0.55 + it[2] * .35) * .38;
          ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + sdx * len, p[1] + sdy * len);
        });
        ctx.stroke();
        ctx.globalAlpha = 1;
        return;
      }
      /* PSF layers, all batched: wide faint halo (bright bins), mid falloff,
         tiny near-white core */
      var breathe = REDUCED ? 1 : 0.9 + 0.1 * Math.sin(now / 940 + gIdx * 1.7);
      gIdx++;
      if (bin >= 2){
        ctx.globalAlpha = baseA * .075 * breathe;
        ctx.fillStyle = own ? "#FFE3A1" : mixWhite(list[0][0].p.color, .55);
        ctx.beginPath();
        list.forEach(function(it){
          var p = it[1], hr = it[2] * 3.1;
          ctx.moveTo(p[0] + hr, p[1]); ctx.arc(p[0], p[1], hr, 0, 6.283);
        });
        ctx.fill();
      }
      if (bin >= 1){
        ctx.globalAlpha = baseA * .16 * breathe;
        ctx.fillStyle = own ? "#FFEDBE" : mixWhite(list[0][0].p.color, .66);
        ctx.beginPath();
        list.forEach(function(it){
          var p = it[1], mr = it[2] * 1.75;
          ctx.moveTo(p[0] + mr, p[1]); ctx.arc(p[0], p[1], mr, 0, 6.283);
        });
        ctx.fill();
      }
      ctx.globalAlpha = baseA;
      ctx.fillStyle = coreCol;
      ctx.beginPath();
      list.forEach(function(it){
        var p = it[1], rr = it[2];
        ctx.moveTo(p[0] + rr, p[1]); ctx.arc(p[0], p[1], rr, 0, 6.283);
      });
      ctx.fill();
      /* brightest few: true PSF sprite + (بقلمي / longest only) thin rotated
         diffraction spikes at low alpha, alpha scintillating per star */
      if (bin === 3 && cam.s > .14){
        list.forEach(function(it){
          var s = it[0];
          if (!s.bright) return;
          var p = it[1];
          var scint = REDUCED ? .85 : 0.72 + 0.28 * Math.sin(now / 480 * s.tw + s.phase * 2);
          var gs = it[2] * 10.5;
          ctx.globalAlpha = (dimmed ? .05 : .42) * scint;
          ctx.drawImage(psfSprite(s.t.own ? "#FFD977" : s.p.color), p[0] - gs/2, p[1] - gs/2, gs, gs);
          if (s.spike && cam.s > .26){
            var L = (s.t.own ? 40 : 32) * Math.min(1.5, flare);
            ctx.save();
            ctx.translate(p[0], p[1]); ctx.rotate(s.spikeRot);
            ctx.globalAlpha = (dimmed ? .04 : .3) * scint;
            ctx.drawImage(spikeSprite(), -L/2, -L/2, L, L);
            ctx.restore();
          }
        });
      }
      ctx.globalAlpha = 1;
    });
  }

  /* no drawn ellipses in space — only the focused planet keeps a
     near-invisible orbital hint; then back stars, planets, front stars */
  if (focusFeel){
    planets.forEach(function(pl){
      if (pl.name !== focusFeel) return;
      var c = planetPos(pl, now), p = toScreen(c.x, c.y);
      var ro = pl.shellOut * .86 * cam.s;
      if (p[0] < -ro || p[0] > W + ro || p[1] < -ro || p[1] > H + ro) return;
      ctx.strokeStyle = hexA(pl.color, .05);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(p[0], p[1], ro, ro * .8, 0, 0, 6.283); ctx.stroke();
    });
  }
  drawStarBatch(true);

  /* planets */
  planets.forEach(function(pl){
    var c = planetPos(pl, now), p = toScreen(c.x, c.y);
    var R = pl.R * cam.s;
    var spriteD = (2 * R) / R_FRAC[pl.idx];
    if (p[0] < -spriteD || p[0] > W + spriteD || p[1] < -spriteD || p[1] > H + spriteD){ pl.label = null; return; }
    var dim = focusFeel && focusFeel !== pl.name;
    /* ambient occlusion: soft contact shadow grounds the planet in the field */
    var shs = R * 3.5;
    ctx.globalAlpha = dim ? .22 : .5;
    ctx.drawImage(shadowSprite(), p[0] + R * .16 - shs/2, p[1] + R * .24 - shs/2, shs, shs);
    /* atmosphere glow — tighter and dimmer than v2, barely pulsing */
    var pulse = REDUCED ? 1 : 0.95 + 0.05 * Math.sin(now / 1500 + pl.phase);
    var gs = R * 3.7 * pulse;
    ctx.globalAlpha = dim ? .035 : .15;
    ctx.drawImage(glowSprite(pl.color), p[0] - gs/2, p[1] - gs/2, gs, gs);
    ctx.globalAlpha = 1;
    var fade = pl.img ? Math.min(1, (now - pl.imgAt) / 700) : 0;
    ctx.globalAlpha = (dim ? .38 : 1) * (pl.img ? fade : 1);
    if (pl.img){
      ctx.drawImage(pl.img, p[0] - spriteD/2, p[1] - spriteD/2, spriteD, spriteD);
    } else { /* fallback sphere until the sprite arrives / if it fails */
      var fg = ctx.createRadialGradient(p[0] - R*.4, p[1] - R*.4, R*.1, p[0], p[1], R);
      fg.addColorStop(0, mixWhite(pl.color, .55)); fg.addColorStop(.55, pl.color); fg.addColorStop(1, "rgba(2,6,14,1)");
      ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(p[0], p[1], R, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    /* faint chromatic rim on the lit limb (upper-left) */
    if (!dim && R > 14){
      ctx.strokeStyle = hexA(pl.color, .16); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(p[0], p[1], R * 1.005, Math.PI * .92, Math.PI * 1.68); ctx.stroke();
    }
    pl._sx = p[0]; pl._sy = p[1]; pl._sR = R;
  });
  drawStarBatch(false);
  stats.drawn = drawn;

  /* near foreground (parallax 1.15 — rushes past the camera):
     large soft bokeh discs first, then fine dust */
  bokeh.forEach(function(b){
    var bw = W + 320, bh = H + 320;
    var bx = ((b.x * bw - cam.x * 1.15 * cam.s) % bw + bw) % bw - 160;
    var by = ((b.y * bh - cam.y * 1.15 * cam.s) % bh + bh) % bh - 160;
    ctx.globalAlpha = .55 * b.a;
    ctx.drawImage(bokehSprite(b.warm), bx - b.r, by - b.r, b.r * 2, b.r * 2);
  });
  ctx.globalAlpha = 1;
  ctx.lineCap = "round";
  nearStars.forEach(function(b){
    var bx = ((b.x * (W + 80) - cam.x * 1.15 * cam.s) % (W + 80) + (W + 80)) % (W + 80) - 40;
    var by = ((b.y * (H + 80) - cam.y * 1.15 * cam.s) % (H + 80) + (H + 80)) % (H + 80) - 40;
    var a = REDUCED ? .5 : .22 + .4 * (0.5 + 0.5 * Math.sin(now / 800 + b.p));
    ctx.globalAlpha = a; ctx.fillStyle = b.col; ctx.strokeStyle = b.col;
    if (streak > 2){
      ctx.globalAlpha = a * Math.min(1, .3 + streak / 30);
      ctx.lineWidth = Math.max(.6, b.r * .8);
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + sdx * streak * 1.5, by + sdy * streak * 1.5); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(bx, by, b.r, 0, 6.283); ctx.fill();
    }
  });
  ctx.globalAlpha = 1;

  /* daily star beam */
  if (dailyStar){
    var dpos = starPos(dailyStar, now), dp = toScreen(dpos.x, dpos.y);
    if (dp[0] > -90 && dp[0] < W + 90 && dp[1] > -90 && dp[1] < H + 90){
      var pulse2 = REDUCED ? .8 : .62 + .38 * Math.sin(now / 480);
      var bg2 = ctx.createLinearGradient(dp[0], dp[1] - 170, dp[0], dp[1]);
      bg2.addColorStop(0, "rgba(235,203,139,0)"); bg2.addColorStop(1, "rgba(235,203,139," + (.32 * pulse2) + ")");
      ctx.fillStyle = bg2;
      ctx.beginPath(); ctx.moveTo(dp[0] - 9, dp[1]); ctx.lineTo(dp[0], dp[1] - 170); ctx.lineTo(dp[0] + 9, dp[1]); ctx.closePath(); ctx.fill();
      var dgs = 46 * pulse2;
      ctx.globalAlpha = .65;
      ctx.drawImage(psfSprite("#EBCB8B"), dp[0] - dgs/2, dp[1] - dgs/2, dgs, dgs);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "rgba(235,203,139," + (.8 * pulse2) + ")"; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(dp[0], dp[1], 12 + 3 * pulse2, 0, 6.283); ctx.stroke();
    }
  }
  /* selected flare */
  if (selected){
    var spos = starPos(selected, now), sp = toScreen(spos.x, spos.y);
    var fl = REDUCED ? 1 : 0.88 + 0.12 * Math.sin(now / 300);
    var sgs = 76 * fl;
    ctx.globalAlpha = .85;
    ctx.drawImage(psfSprite("#FFE9B0"), sp[0] - sgs/2, sp[1] - sgs/2, sgs, sgs);
    ctx.globalAlpha = .5;
    var L2 = 92 * fl;
    ctx.drawImage(spikeSprite(), sp[0] - L2/2, sp[1] - L2/2, L2, L2);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(235,203,139,.9)"; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.arc(sp[0], sp[1], 15 * fl, 0, 6.283); ctx.stroke();
  }

  /* planet labels: quiet gold name + tiny count, NO pill — soft shadow
     only, offset clear of disc/rings, fading with distance. Zoomed far,
     only the nearest few (and the focused planet) keep a label. */
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  var nearRank = {};
  planets.filter(function(pl){ return pl._sx !== undefined; })
    .slice().sort(function(a, b){
      var da = (a._sx - W/2) * (a._sx - W/2) + (a._sy - H/2) * (a._sy - H/2);
      var db = (b._sx - W/2) * (b._sx - W/2) + (b._sy - H/2) * (b._sy - H/2);
      return da - db;
    }).forEach(function(pl, i){ nearRank[pl.idx] = i; });
  planets.forEach(function(pl){
    if (pl._sx === undefined){ pl.label = null; return; }
    var dim = focusFeel && focusFeel !== pl.name;
    /* distance fade: small on screen = faint; far zoom keeps nearest 4 */
    var fade = Math.max(0, Math.min(1, (pl._sR - 8) / 15));
    if (cam.s < .13 && nearRank[pl.idx] > 3 && focusFeel !== pl.name) fade = 0;
    if (focusFeel === pl.name) fade = Math.max(fade, .95);
    else if (nearRank[pl.idx] < 4) fade = Math.max(fade, cam.s < .13 ? .8 : .55);
    if (fade < .16){ pl.label = null; return; }
    var nameSize = Math.max(14, Math.min(21, 9.5 + 25 * cam.s));
    var showCount = cam.s > .135 || focusFeel === pl.name;
    var countSize = Math.max(9, nameSize * .52);
    ctx.font = "700 " + nameSize + "px 'Aref Ruqaa',serif";
    var nameW = ctx.measureText(pl.name).width;
    var countTxt = pl.count.toLocaleString("en-US") + " نجمة";
    var countW = 0;
    if (showCount){
      ctx.font = "600 " + countSize + "px 'Tajawal',sans-serif";
      countW = ctx.measureText(countTxt).width;
    }
    var pw = Math.max(nameW, countW) + 12;
    var ph = nameSize + (showCount ? countSize + 5 : 2) + 8;
    /* clear of the disc and, for ringed planets, of the ring plane */
    var clear = pl._sR * (RINGED[pl.idx] ? 1.78 : 1.16);
    var lx = Math.max(pw/2 + 4, Math.min(W - pw/2 - 4, pl._sx));
    var ly = pl._sy + clear + ph / 2 + 4;
    if (pl._sx < -24 || pl._sx > W + 24 || pl._sy < 40 || pl._sy > H - 60 || ly < 60 || ly > H - 64){ pl.label = null; return; }
    pl.label = { x: lx - pw/2, y: ly - ph/2, w: pw, h: ph, font: nameSize };
    ctx.globalAlpha = fade * (dim ? .32 : 1);
    /* hairline gold tick above the name */
    ctx.strokeStyle = "rgba(212,175,55,.5)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(lx - 9, ly - ph/2 + 1); ctx.lineTo(lx + 9, ly - ph/2 + 1); ctx.stroke();
    ctx.font = "700 " + nameSize + "px 'Aref Ruqaa',serif";
    ctx.fillStyle = "#EBCB8B";
    ctx.shadowColor = "rgba(0,0,0,.95)"; ctx.shadowBlur = 7; ctx.shadowOffsetY = 1;
    var nameY = showCount ? ly - countSize / 2 - 1 : ly + 2;
    ctx.fillText(pl.name, lx, nameY);
    ctx.fillText(pl.name, lx, nameY); /* second pass deepens shadow, keeps glyphs crisp */
    if (showCount){
      ctx.font = "600 " + countSize + "px 'Tajawal',sans-serif";
      ctx.fillStyle = "rgba(196,212,204,.82)";
      ctx.shadowBlur = 5;
      ctx.fillText(countTxt, lx, ly + nameSize / 2 + 4);
    }
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.globalAlpha = 1;
  });
  ctx.textBaseline = "alphabetic";

  /* shooting star */
  if (!REDUCED){
    if (!shooting && now > nextShoot){
      shooting = { x: W * (0.15 + Math.random() * .6), y: H * (0.08 + Math.random() * .25),
                   vx: 7 + Math.random() * 5, vy: 3.4 + Math.random() * 2, life: 1 };
      nextShoot = now + 5200 + Math.random() * 7000;
    }
    if (shooting){
      shooting.x += shooting.vx; shooting.y += shooting.vy; shooting.life -= .018;
      var life = Math.max(0, shooting.life);
      /* tapered tail: three segments, thinning and fading backwards */
      ctx.lineCap = "round";
      for (var seg = 0; seg < 3; seg++){
        var f0 = seg * 3.6, f1 = f0 + 3.6;
        ctx.strokeStyle = "rgba(255,248,225," + (life * (.85 - seg * .28)) + ")";
        ctx.lineWidth = 1.5 - seg * .45;
        ctx.beginPath();
        ctx.moveTo(shooting.x - shooting.vx * f0, shooting.y - shooting.vy * f0);
        ctx.lineTo(shooting.x - shooting.vx * f1, shooting.y - shooting.vy * f1);
        ctx.stroke();
      }
      /* glowing head */
      ctx.globalAlpha = life * .8;
      ctx.drawImage(psfSprite("#FFF3D6"), shooting.x - 9, shooting.y - 9, 18, 18);
      ctx.globalAlpha = 1;
      if (shooting.life <= 0 || shooting.x > W + 90) shooting = null;
    }
  }
  /* vignette + cinematic top/bottom falloff */
  if (vignette){ ctx.fillStyle = vignette; ctx.fillRect(0, 0, W, H); }
  if (cineGrad){ ctx.fillStyle = cineGrad; ctx.fillRect(0, 0, W, H); }
  /* film grain: pre-rendered noise tile, overlay, jitter throttled to ~11fps */
  if (grainTile){
    if (!REDUCED && now - grainAt > 90){
      grainAt = now;
      grainOx = Math.floor(Math.random() * 256); grainOy = Math.floor(Math.random() * 256);
    }
    ctx.save();
    ctx.globalCompositeOperation = "overlay";
    ctx.globalAlpha = REDUCED ? .03 : .05;
    for (var gx = -grainOx; gx < W; gx += 256)
      for (var gy = -grainOy; gy < H; gy += 256)
        ctx.drawImage(grainTile, gx, gy);
    ctx.restore();
  }

  var dt = performance.now() - t0;
  stats.frames++; stats.total += dt; if (dt > stats.worst) stats.worst = dt;
}

var lastNow = 0;
function loop(now){
  if (!open) return;
  var dtms = lastNow ? Math.min(80, now - lastNow) : 16.7; lastNow = now;
  if (flight){
    var k = Math.min(1, (now - flight.t0) / flight.dur), e = ease(k);
    cam.x = flight.x0 + (flight.x1 - flight.x0) * e;
    cam.y = flight.y0 + (flight.y1 - flight.y0) * e;
    cam.s = Math.exp(Math.log(flight.s0) + (Math.log(flight.s1) - Math.log(flight.s0)) * e)
            * (1 - flight.arc * Math.sin(Math.PI * k));
    if (k >= 1){ cam.s = flight.s1; var d = flight.done; flight = null; if (d) d(); }
  } else if (Math.abs(vel.x) > .01 || Math.abs(vel.y) > .01){
    cam.x += vel.x; cam.y += vel.y; vel.x *= .94; vel.y *= .94; clampCam();
  }
  if (prevCam){
    var ivx = -(cam.x - prevCam.x) * PAR * cam.s / dtms * 1000;
    var ivy = -(cam.y - prevCam.y) * PAR * cam.s / dtms * 1000;
    screenVel.x += (ivx - screenVel.x) * .35;
    screenVel.y += (ivy - screenVel.y) * .35;
  }
  prevCam = { x: cam.x, y: cam.y };
  draw(now);
  raf = requestAnimationFrame(loop);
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
    cam.x -= dx / (cam.s * PAR); cam.y -= dy / (cam.s * PAR);
    vel.x = Math.max(-90, Math.min(90, -dx / (cam.s * PAR) * .9)); vel.y = Math.max(-90, Math.min(90, -dy / (cam.s * PAR) * .9));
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
  if (wasTap) tapAt(e.clientX, e.clientY);
}
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", function(e){ delete pointers[e.pointerId]; pinchD = 0; lastXY = null; });
canvas.addEventListener("wheel", function(e){
  e.preventDefault(); flight = null;
  zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 0.89);
}, { passive: false });
function zoomAt(px, py, f){
  var wx = cam.x * PAR + (px - W/2) / cam.s, wy = cam.y * PAR + (py - H/2) / cam.s;
  cam.s = Math.max(.05, Math.min(2.6, cam.s * f));
  cam.x = (wx - (px - W/2) / cam.s) / PAR;
  cam.y = (wy - (py - H/2) / cam.s) / PAR;
  clampCam();
}
function planetFlyScale(pl){
  return Math.max(.3, Math.min(.8, (Math.min(W, H) * .98) / (pl.shellOut * 2.15)));
}
function flyToPlanet(pl){
  closeCard(); setFocus(pl.name); hintEl.style.opacity = "0";
  var c = planetPos(pl, performance.now());
  flyTo(c.x, c.y, planetFlyScale(pl));
}
function tapAt(px, py){
  var now = performance.now();
  var best = null, bd = 1e18;
  for (var i = 0; i < stars.length; i++){
    var s = stars[i];
    if (focusFeel && focusFeel !== s.p.name) continue;
    var pos = starPos(s, now), p = toScreen(pos.x, pos.y);
    var dx = p[0]-px, dy = p[1]-py, d = dx*dx + dy*dy;
    if (d < bd){ bd = d; best = s; }
  }
  var thresh = cam.s < .22 ? 30 : 42;
  if (best && bd < thresh * thresh){ selectStar(best, true); return; }
  /* planet tap -> fly to it */
  for (var j = 0; j < planets.length; j++){
    var pl = planets[j];
    if (pl._sx === undefined) continue;
    var ddx = pl._sx - px, ddy = pl._sy - py;
    if (Math.hypot(ddx, ddy) < Math.max(34, pl._sR * 1.18)){ flyToPlanet(pl); return; }
  }
  closeCard();
}

/* ---------- card ---------- */
function selectStar(s, fly){
  if (selected && selected !== s) unfreeze(selected);
  selected = s;
  s.frozen = s.ang + (performance.now() / 1000) * s.w; /* hold still while reading */
  if (fly){
    var pos = starPos(s, performance.now());
    var ts = Math.max(cam.s, .95);
    flyTo(pos.x, pos.y - (H * .17) / ts, Math.min(1.25, ts));
  }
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
function unfreeze(s){
  if (s.frozen !== null){ s.ang = s.frozen - (performance.now() / 1000) * s.w; s.frozen = null; }
}
function closeCard(){
  if (selected) unfreeze(selected);
  selected = null; cardEl.classList.remove("on"); cardEl.innerHTML = "";
}
function flyToStar(s, dur){
  selectStar(s, false);
  var pos = starPos(s, performance.now());
  flyTo(pos.x, pos.y - (H * .17) / 1.05, 1.05, dur);
}

/* ---------- controls ---------- */
ov.querySelector("#skyCloseBtn").onclick = function(){ closeSky(); };
ov.querySelector("#skyDailyBtn").onclick = function(){
  if (!dailyStar) return;
  setFocus("");
  flyToStar(dailyStar);
};
ov.querySelector("#skyRandomBtn").onclick = function(){
  var pool = focusFeel ? stars.filter(function(s){ return s.p.name === focusFeel; }) : stars;
  var s = pool[Math.floor(Math.random() * pool.length)];
  flyToStar(s, 2300); /* long flight: speed streaks */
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
  closeCard(); hintEl.style.opacity = "0";
  if (!name){ setFocus(""); flyTo(0, 0, fitScale()); return; }
  var pl = planets.filter(function(x){ return x.name === name; })[0];
  if (pl) flyToPlanet(pl);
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
  flyToStar(hits[0]);
  B.toast("وجدنا " + hits.length.toLocaleString("en-US") + " نجمة — هذه أولاها");
}
ov.querySelector("#skySearchGo").onclick = doSearch;
searchInput.addEventListener("keydown", function(e){ if (e.key === "Enter") doSearch(); });

/* ---------- open / close ---------- */
var firstOpen = true;
function openSky(){
  build();
  if (!tileFar){ tileFar = makeTile(101, 560, .95, 64); tileMid = makeTile(707, 360, 1.35, 44); }
  if (!grainTile) grainTile = makeGrain();
  ov.classList.add("on"); open = true;
  document.body.style.overflow = "hidden";
  resize();
  if (firstOpen){
    firstOpen = false;
    loadingEl.classList.add("on");
    loadAssets();
    cam.x = 0; cam.y = 320 / PAR; cam.s = 0.085;
    flyTo(0, 0, 0.175, 1900);
    setTimeout(function(){ hintEl.style.opacity = "0"; }, 7000);
  }
  nextShoot = performance.now() + 2800;
  lastNow = 0; prevCam = null; screenVel.x = screenVel.y = 0;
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
  else { lastNow = 0; prevCam = null; cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }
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
  _stars: function(){ return stars.length; },
  _assets: function(){ return assetsLoaded; },
  _planets: function(){
    return planets.map(function(p){
      return { name: p.name, count: p.count, sx: p._sx, sy: p._sy, sR: p._sR,
               label: p.label, img: !!p.img };
    });
  },
  _flyPlanet: function(name){
    var pl = planets.filter(function(x){ return x.name === name; })[0];
    if (pl) flyToPlanet(pl); return !!pl;
  }
};
})();
