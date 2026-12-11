/* «اغتراب» — Story video card engine.
   Lazy-loaded only on the first switch to «فيديو ستوري» in the share
   studio. It shares the studio state through window.IghtirabCardBridge,
   renders the same design as a 9:16 animated scene, and exports on-device
   with canvas.captureStream + WebAudio + MediaRecorder. No heavy library,
   no server rendering, and no music/font download before the reader asks. */
(function () {
  "use strict";
  var B = window.IghtirabCardBridge;
  if (!B) return;
  var S = B.state;
  var LW = 1080, LH = 1920;
  var SAFE_TOP = 230, SAFE_BOTTOM = 1590, SAFE_H = SAFE_BOTTOM - SAFE_TOP;
  var FEEL_TRACKS = [
    { id: "feel-shawq", title: "موسيقى الشوق", file: "feel-shawq.mp3" },
    { id: "feel-hanin", title: "موسيقى الحنين", file: "feel-hanin.mp3" },
    { id: "feel-firaq", title: "موسيقى الفراق", file: "feel-firaq.mp3" },
    { id: "feel-ightirab", title: "موسيقى الاغتراب", file: "feel-ightirab.mp3" }
  ];
  var opts = {
    duration: 15,
    reveal: "ink",
    quality: 720,
    bgMotion: true,
    musicSource: "none",
    track: null,
    offset: 0,
    volume: 0.7
  };
  var els = {};
  var initialized = false;
  var preview = { t: opts.duration, playing: false, raf: 0, last: 0 };
  var audio = null;
  var anasheedCache = null;
  var anasheedLoading = null;
  var layoutCache = { key: "", value: null };
  var exporting = null;
  var lastResult = null;
  var pointers = {};
  var pinch = null;
  var drag = null;
  var inlineEditingKind = null;

  function $(sel) { return document.querySelector(sel); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function smooth(v) { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function hexA(hex, a) {
    var h = String(hex || "#ffffff").replace("#", "");
    if (h.length === 3) h = h.split("").map(function (c) { return c + c; }).join("");
    var n = parseInt(h, 16);
    if (isNaN(n)) return "rgba(255,255,255," + a + ")";
    return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
  }
  function fmtDur(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
  }
  function timeline(duration) {
    return {
      duration: duration,
      revealStart: duration * 0.05,
      revealEnd: duration * 0.62,
      authorStart: duration * 0.68,
      authorEnd: duration * 0.84,
      fullTextFrom: duration * 0.62
    };
  }
  function revealProgress(t, duration) {
    var tl = timeline(duration);
    return clamp((t - tl.revealStart) / Math.max(0.001, tl.revealEnd - tl.revealStart), 0, 1);
  }
  function authorProgress(t, duration) {
    var tl = timeline(duration);
    return smooth((t - tl.authorStart) / Math.max(0.001, tl.authorEnd - tl.authorStart));
  }

  function injectCSS() {
    if ($("#storyVideoCSS")) return;
    var st = document.createElement("style");
    st.id = "storyVideoCSS";
    st.textContent = [
      ".story-seg{display:grid;gap:.35rem;margin:.35rem 0 .65rem}",
      ".story-seg.c2{grid-template-columns:repeat(2,minmax(0,1fr))}",
      ".story-seg.c3{grid-template-columns:repeat(3,minmax(0,1fr))}",
      ".story-seg.c4{grid-template-columns:repeat(4,minmax(0,1fr))}",
      ".story-seg button{border:1px solid var(--line);background:rgba(255,255,255,.04);color:var(--ink-soft);border-radius:12px;padding:.55rem .25rem;font-family:var(--font-ui);font-size:.86rem;font-weight:700;cursor:pointer;line-height:1.45;min-width:0}",
      ".story-seg button.on{background:rgba(233,205,138,.16);border-color:rgba(233,205,138,.75);color:#E9CD8A}",
      ".story-track-list{display:grid;gap:.4rem;margin:.4rem 0 .65rem;max-height:15.5rem;overflow-y:auto;padding-inline-end:.15rem}",
      ".story-track{display:flex;justify-content:space-between;align-items:center;gap:.6rem;width:100%;text-align:right;border:1px solid var(--line);background:rgba(255,255,255,.035);color:var(--ink);border-radius:12px;padding:.55rem .7rem;font-family:var(--font-ui);cursor:pointer}",
      ".story-track.on{border-color:rgba(233,205,138,.8);background:rgba(233,205,138,.13);color:#E9CD8A}",
      ".story-track small{color:var(--ink-soft);white-space:nowrap}",
      ".story-note{color:var(--ink-soft);font-size:.8rem;line-height:1.75;margin:.25rem 0 .6rem}",
      ".story-toggle{display:flex;align-items:center;justify-content:space-between;gap:.7rem;margin:.55rem 0;color:var(--ink);font-family:var(--font-ui);font-size:.9rem}",
      ".story-toggle input{width:1.25rem;height:1.25rem;accent-color:var(--gold)}",
      ".story-range-val{min-width:3.2rem;text-align:center;color:var(--ink-soft);font-size:.82rem}"
    ].join("\n");
    document.head.appendChild(st);
  }

  function segHTML(name, items, cols) {
    return '<div class="story-seg c' + cols + '" role="group" aria-label="' + esc(name) + '">' + items.map(function (it) {
      return '<button type="button" data-story-opt="' + esc(it.k) + '" data-story-val="' + esc(it.v) + '">' + esc(it.label) + '</button>';
    }).join("") + '</div>';
  }

  function buildControls() {
    injectCSS();
    var box = $("#storyControls");
    if (!box) return;
    box.innerHTML =
      '<div class="card-ctl"><h4>مدة الفيديو</h4>' +
        segHTML("مدة الفيديو", [
          { k: "duration", v: "10", label: "١٠ ثوانٍ" },
          { k: "duration", v: "15", label: "١٥ ثانية" },
          { k: "duration", v: "30", label: "٣٠ ثانية" }
        ], 3) + '</div>' +
      '<div class="card-ctl"><h4>طريقة ظهور الكلمات</h4>' +
        segHTML("طريقة ظهور الكلمات", [
          { k: "reveal", v: "ink", label: "انسياب الحبر" },
          { k: "reveal", v: "lines", label: "سطراً سطراً" },
          { k: "reveal", v: "words", label: "كلمةً كلمة" },
          { k: "reveal", v: "fade", label: "تلاشٍ ناعم" }
        ], 2) +
        '<label class="story-toggle"><span>حركة هادئة في الخلفية</span><input type="checkbox" id="storyBgMotion" checked /></label></div>' +
      '<div class="card-ctl"><h4>الموسيقى</h4>' +
        segHTML("مصدر الموسيقى", [
          { k: "musicSource", v: "none", label: "بدون موسيقى" },
          { k: "musicSource", v: "feel", label: "موسيقى المشاعر" },
          { k: "musicSource", v: "anasheed", label: "من الأناشيد" }
        ], 3) +
        '<div id="storyFeelList" hidden><div class="story-track-list">' +
          FEEL_TRACKS.map(function (tr, i) {
            return '<button type="button" class="story-track" data-feel-track="' + i + '"><span>' + esc(tr.title) + '</span><small>تتكرر بهدوء</small></button>';
          }).join("") +
        '</div></div>' +
        '<div id="storyAnasheedList" hidden></div>' +
        '<div id="storyMusicSliders" hidden>' +
          '<div class="fit-row" id="storyOffsetRow" hidden><span>بداية المقطع</span><input type="range" id="storyOffset" min="0" max="0" step="1" value="0" aria-label="بداية المقطع الصوتي" /><span class="story-range-val" id="storyOffsetVal">0:00</span></div>' +
          '<div class="fit-row"><span>مستوى الصوت</span><input type="range" id="storyVolume" min="0" max="100" step="1" value="70" aria-label="مستوى صوت الموسيقى" /><span class="story-range-val" id="storyVolumeVal">٧٠٪</span></div>' +
          '<p class="story-note">يُخفَّض الصوت تلقائياً في أول الفيديو وآخره. لا يُحمَّل أي مقطع إلا بعد اختيارك له.</p>' +
        '</div></div>' +
      '<div class="fit-row"><button type="button" class="card-more-btn" id="storyMoreOpts" aria-expanded="false" style="margin:0">المزيد من خيارات الفيديو</button></div>' +
      '<div class="card-ctl" id="storyQualityCtl" hidden><h4>جودة التصدير</h4>' +
        segHTML("جودة التصدير", [
          { k: "quality", v: "720", label: "720×1280 — أخف" },
          { k: "quality", v: "1080", label: "1080×1920 — عالية" }
        ], 2) +
        '<p class="story-note">التصدير يتم على جهازك ويستغرق مدة الفيديو نفسها تقريباً. النص والزخارف تبقى داخل منطقة الأمان في الستوري.</p></div>';
    els.controls = box;
    els.feelList = $("#storyFeelList");
    els.anasheedList = $("#storyAnasheedList");
    els.musicSliders = $("#storyMusicSliders");
    els.offsetRow = $("#storyOffsetRow");
    els.offset = $("#storyOffset");
    els.offsetVal = $("#storyOffsetVal");
    els.volume = $("#storyVolume");
    els.volumeVal = $("#storyVolumeVal");
    els.bgMotion = $("#storyBgMotion");
    syncControls();
  }

  function syncControls() {
    if (!els.controls) return;
    els.controls.querySelectorAll("[data-story-opt]").forEach(function (b) {
      var k = b.getAttribute("data-story-opt"), v = b.getAttribute("data-story-val");
      var cur = k === "duration" || k === "quality" ? String(opts[k]) : opts[k];
      b.classList.toggle("on", cur === v);
      b.setAttribute("aria-pressed", cur === v ? "true" : "false");
    });
    if (els.feelList) els.feelList.hidden = opts.musicSource !== "feel";
    if (els.anasheedList) els.anasheedList.hidden = opts.musicSource !== "anasheed";
    if (els.musicSliders) els.musicSliders.hidden = !opts.track;
    if (els.offsetRow) els.offsetRow.hidden = !(opts.track && opts.track.kind === "nasheed");
    if (els.bgMotion) els.bgMotion.checked = !!opts.bgMotion;
    if (els.volume) els.volume.value = Math.round(opts.volume * 100);
    if (els.volumeVal) els.volumeVal.textContent = Math.round(opts.volume * 100) + "٪";
    updateOffsetUI();
    if (els.feelList) {
      els.feelList.querySelectorAll("[data-feel-track]").forEach(function (b, i) {
        b.classList.toggle("on", !!opts.track && opts.track.id === FEEL_TRACKS[i].id);
      });
    }
    if (els.anasheedList) {
      els.anasheedList.querySelectorAll("[data-nasheed-track]").forEach(function (b) {
        b.classList.toggle("on", !!opts.track && opts.track.id === b.getAttribute("data-nasheed-track"));
      });
    }
  }

  function updateOffsetUI() {
    if (!els.offset) return;
    var max = 0;
    if (opts.track && opts.track.kind === "nasheed" && opts.track.dur) {
      max = Math.max(0, Math.floor(opts.track.dur - opts.duration));
    }
    opts.offset = clamp(opts.offset || 0, 0, max);
    els.offset.max = String(max);
    els.offset.value = String(Math.round(opts.offset));
    if (els.offsetVal) els.offsetVal.textContent = fmtDur(opts.offset);
  }

  function ensureFont() {
    var p = B.loadFont(S.font);
    var F = B.fonts[S.font] || B.fonts[0];
    if (document.fonts && document.fonts.load) {
      p = Promise.resolve(p).then(function () {
        return Promise.all([
          document.fonts.load(F.w + " 60px '" + F.f + "'").catch(function () {}),
          document.fonts.load("400 44px '" + F.f + "'").catch(function () {})
        ]);
      });
    }
    return Promise.resolve(p).then(function () { layoutCache.key = ""; drawPreview(); });
  }

  function computeLayout() {
    var C = B.colors[S.color], O = B.effOrn(), F = B.fonts[S.font] || B.fonts[0];
    var body = B.shownText() || "";
    var author = B.authorShown() || "";
    var key = JSON.stringify([S.color, S.orn, S.frame, S.font, S.ink, S.fpct, S.tx, S.ty, S.stageW, body, author]);
    if (layoutCache.key === key && layoutCache.value) return layoutCache.value;
    var cv = document.createElement("canvas");
    var ctx = cv.getContext("2d");
    var fam = "'" + F.f + "', serif";
    var maxW = LW - 216;
    var size = 64, lines = [];
    while (true) {
      ctx.font = F.w + " " + size + "px " + fam;
      lines = B.wrapLines(ctx, body, maxW);
      if (lines.length * size * 1.95 <= 1040 || size <= 28) break;
      size -= 2;
    }
    var fp = (S.fpct || 100) / 100;
    if (fp !== 1) {
      size = clamp(Math.round(size * fp), 24, 92);
      ctx.font = F.w + " " + size + "px " + fam;
      lines = B.wrapLines(ctx, body, maxW);
      while (lines.length * size * 1.95 > 1120 && size > 24) {
        size -= 2;
        ctx.font = F.w + " " + size + "px " + fam;
        lines = B.wrapLines(ctx, body, maxW);
      }
    }
    ctx.font = F.w + " " + size + "px " + fam;
    var spaceW = ctx.measureText(" ").width;
    ctx.font = "400 42px " + fam;
    var authorWidth = author ? ctx.measureText("— " + author).width : 0;
    var wordLines = lines.map(function (line) {
      var words = line.split(/\s+/).filter(Boolean).map(function (w) {
        return { text: w, width: ctx.measureText(w).width };
      });
      var total = words.reduce(function (a, w) { return a + w.width; }, 0) + Math.max(0, words.length - 1) * spaceW;
      return { text: line, words: words, total: total };
    });
    var lh = size * 1.95;
    var textH = lines.length * lh;
    var dividerH = author ? 118 : 0;
    var authorH = author ? 72 : 0;
    var totalH = textH + dividerH + authorH;
    var stageScale = LW / (S.stageW || 360);
    var ox = clamp((S.tx || 0) * stageScale, -260, 260);
    var oy = clamp((S.ty || 0) * stageScale, -360, 360);
    var startY = SAFE_TOP + (SAFE_H - totalH) / 2 + size + oy;
    var minY = SAFE_TOP + size + 24;
    var maxY = SAFE_BOTTOM - totalH + size - 24;
    if (maxY >= minY) startY = clamp(startY, minY, maxY);
    var value = {
      C: C, O: O, F: F, fam: fam, body: body, author: author,
      size: size, lh: lh, lines: wordLines,
      wordCount: wordLines.reduce(function (a, l) { return a + l.words.length; }, 0),
      spaceW: spaceW, ox: ox, startY: startY, maxW: maxW, authorWidth: authorWidth,
      ink: S.ink || C.ink, sub: C.sub, fontWeight: F.w,
      dividerY: startY + textH - lh + 34,
      authorY: startY + textH - lh + dividerH + 62,
      stageScale: stageScale
    };
    layoutCache = { key: key, value: value };
    return value;
  }

  function drawPlaced(ctx, L, alpha) {
    if (!S.placed.length || alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    S.placed.forEach(function (p) {
      var cx = clamp(p.x * LW, 92, LW - 92);
      var cy = clamp(SAFE_TOP + p.y * SAFE_H, SAFE_TOP + 72, SAFE_BOTTOM - 72);
      ctx.save();
      if (p.kind === "c") {
        if (["crescent", "olive", "arabesque", "palm"].indexOf(p.code) >= 0) {
          var k = p.s * L.stageScale * 88 / 150;
          ctx.translate(cx - 75 * k, cy - 75 * k);
          ctx.scale(k, k);
          B.drawCornerMotif(ctx, p.code, L.C.sub);
        } else {
          var g = B.cornerGlyph(p.code);
          if (g) {
            ctx.fillStyle = L.C.sub;
            ctx.font = Math.round(46 * p.s * L.stageScale) + "px serif";
            ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText(g, cx, cy);
          }
        }
      } else {
        if (["waves", "scroll", "sun", "arches", "muqarnas", "tulip"].indexOf(p.code) >= 0) {
          var k2 = (230 * p.s * L.stageScale) / 660;
          ctx.translate(cx, cy); ctx.scale(k2, k2);
          B.drawDividerArt(ctx, p.code, L.C.sub, 0, -52);
        } else {
          var g2 = B.dividerGlyph(p.code);
          if (g2) {
            ctx.fillStyle = L.C.sub;
            ctx.font = Math.round(30 * p.s * L.stageScale) + "px serif";
            ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText(g2, cx, cy);
          }
        }
      }
      ctx.restore();
    });
    ctx.restore();
  }

  function drawScene(ctx, width, height, t, duration, hideKind) {
    var L = computeLayout();
    var p = duration > 0 ? clamp(t / duration, 0, 1) : 1;
    var rp = revealProgress(t, duration);
    var ap = authorProgress(t, duration);
    var ornP = smooth(clamp(t / Math.max(0.001, duration * 0.14), 0, 1));
    ctx.setTransform(width / LW, 0, 0, height / LH, 0, 0);
    ctx.clearRect(0, 0, LW, LH);

    var drift = opts.bgMotion ? Math.sin(p * Math.PI * 2) * 95 : 0;
    var gr = ctx.createLinearGradient(drift, 0, LW * 0.38 + drift, LH);
    gr.addColorStop(0, L.C.g[0]); gr.addColorStop(0.55, L.C.g[1]); gr.addColorStop(1, L.C.g[2]);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, LW, LH);
    if (B.drawBgPhoto) B.drawBgPhoto(ctx, LW, LH);
    B.drawPattern(ctx, L.O.p, L.C.sub, LW, LH);
    if (opts.bgMotion) {
      var sx = LW * (0.22 + 0.56 * p), sy = LH * (0.18 + 0.58 * p);
      var glow = ctx.createRadialGradient(sx, sy, 20, sx, sy, 620);
      glow.addColorStop(0, hexA(L.C.sub, 0.16));
      glow.addColorStop(1, hexA(L.C.sub, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, LW, LH);
    }

    /* Frame and fixed corners live inside the Story safe area. */
    ctx.save();
    ctx.globalAlpha = 0.25 + 0.75 * ornP;
    ctx.translate(0, 190);
    ctx.scale(1, (LH - 190 - 300) / LH);
    B.drawFrame(ctx, L.O.f, L.C.sub, LW, LH);
    B.drawCorners(ctx, L.O.c, L.C.sub, LW, LH);
    ctx.restore();

    drawPlaced(ctx, L, ornP);

    var ink = S.ink || L.C.ink;
    ctx.save();
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.font = L.F.w + " " + L.size + "px " + L.fam;
    var wordIndex = 0;
    if (hideKind !== "text") L.lines.forEach(function (line, li) {
      var y = L.startY + li * L.lh;
      if (opts.reveal === "fade") {
        ctx.globalAlpha = smooth(rp);
        ctx.fillStyle = ink;
        ctx.fillText(line.text, LW / 2 + L.ox, y);
      } else if (opts.reveal === "lines") {
        var lp = smooth(clamp(rp * Math.max(1, L.lines.length) - li, 0, 1));
        ctx.globalAlpha = lp;
        ctx.fillStyle = ink;
        ctx.fillText(line.text, LW / 2 + L.ox, y + (1 - lp) * 20);
      } else if (opts.reveal === "words") {
        var right = LW / 2 + L.ox + line.total / 2;
        var cursor = right;
        line.words.forEach(function (w) {
          var wp = smooth(clamp(rp * Math.max(1, L.wordCount) - wordIndex, 0, 1));
          ctx.globalAlpha = wp;
          ctx.fillStyle = ink;
          ctx.fillText(w.text, cursor - w.width / 2, y + (1 - wp) * 12);
          cursor -= w.width + L.spaceW;
          wordIndex++;
        });
      } else { /* ink flow: a soft right-to-left ink sweep, shaping intact */
        var left = LW / 2 + L.ox - 500, right2 = LW / 2 + L.ox + 500;
        var grad = ctx.createLinearGradient(right2, 0, left, 0);
        var soft = 0.16;
        grad.addColorStop(0, hexA(ink, rp <= 0 ? 0 : 1));
        grad.addColorStop(clamp(rp - soft, 0, 1), hexA(ink, rp <= 0 ? 0 : 1));
        grad.addColorStop(clamp(rp + soft, 0, 1), hexA(ink, rp >= 1 ? 1 : 0));
        grad.addColorStop(1, hexA(ink, rp >= 1 ? 1 : 0));
        ctx.globalAlpha = 1;
        ctx.fillStyle = grad;
        ctx.fillText(line.text, LW / 2 + L.ox, y);
      }
    });
    ctx.restore();

    if (L.author && ap > 0 && hideKind !== "author") {
      ctx.save();
      ctx.globalAlpha = ap;
      ctx.direction = "rtl";
      ctx.textAlign = "center";
      var dv = B.dividerGlyph(L.O.d);
      var isNewDivider = ["waves", "scroll", "sun", "arches", "muqarnas", "tulip"].indexOf(L.O.d) >= 0;
      if (isNewDivider) {
        ctx.save(); ctx.translate(L.ox, 0);
        B.drawDividerArt(ctx, L.O.d, L.C.sub, LW, L.dividerY);
        ctx.restore();
      } else if (dv) {
        ctx.font = "34px " + L.fam;
        ctx.fillStyle = L.C.sub;
        ctx.fillText(dv, LW / 2 + L.ox, L.dividerY + 42);
      }
      ctx.font = "400 42px " + L.fam;
      ctx.fillStyle = L.C.sub;
      ctx.fillText("— " + L.author, LW / 2 + L.ox, L.authorY + (1 - ap) * 16);
      ctx.restore();
    }
    if (B.drawLogo) B.drawLogo(ctx, LW, LH);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function drawPreview() {
    if (!els.canvas) return;
    drawScene(els.canvas.getContext("2d"), els.canvas.width, els.canvas.height, preview.t, opts.duration, inlineEditingKind);
    updateTransport();
  }
  function updateTransport() {
    if (els.scrub) els.scrub.value = String(Math.round(preview.t / opts.duration * 1000));
    if (els.time) els.time.textContent = preview.t.toFixed(1) + " / " + opts.duration + "s";
    if (els.play) {
      els.play.textContent = preview.playing ? "❚❚" : "▶";
      els.play.setAttribute("aria-label", preview.playing ? "إيقاف المعاينة" : "تشغيل المعاينة");
    }
  }

  function stopAudio(unload) {
    if (!audio) return;
    try { audio.pause(); } catch (e) {}
    if (unload) {
      audio.removeAttribute("src");
      try { audio.load(); } catch (e) {}
    }
  }
  function ensureAudio() {
    if (!opts.track) return null;
    if (!audio) {
      audio = new Audio();
      audio.preload = "none";
    }
    var url = new URL(opts.track.file, location.href).href;
    if (audio.src !== url) {
      audio.src = url;
      audio.preload = "auto";
      audio.loop = opts.track.kind === "feel";
    }
    audio.volume = opts.volume;
    return audio;
  }
  function syncAudio(play) {
    var a = ensureAudio();
    if (!a) return;
    var desired = (opts.offset || 0) + preview.t;
    if (opts.track.kind === "feel" && isFinite(a.duration) && a.duration > 0) desired = desired % a.duration;
    try {
      if (Math.abs((a.currentTime || 0) - desired) > 0.4) a.currentTime = desired;
    } catch (e) {
      a.addEventListener("loadedmetadata", function once() {
        a.removeEventListener("loadedmetadata", once);
        try { a.currentTime = desired; } catch (err) {}
        if (play && preview.playing) a.play().catch(function () {});
      });
    }
    if (play) a.play().catch(function () { B.toast("تعذّر تشغيل الموسيقى في المعاينة"); });
    else a.pause();
  }
  function previewFadeFactor() {
    var fade = Math.min(1.2, opts.duration / 5);
    return clamp(Math.min(preview.t / fade, (opts.duration - preview.t) / fade, 1), 0, 1);
  }
  function setPlaying(on) {
    if (on && preview.t >= opts.duration) preview.t = 0;
    preview.playing = !!on;
    cancelAnimationFrame(preview.raf);
    if (preview.playing) {
      preview.last = performance.now();
      syncAudio(true);
      var step = function (now) {
        if (!preview.playing) return;
        preview.t += Math.min(0.1, (now - preview.last) / 1000);
        preview.last = now;
        if (audio && opts.track) audio.volume = opts.volume * previewFadeFactor();
        if (preview.t >= opts.duration) {
          preview.t = opts.duration;
          preview.playing = false;
          stopAudio(false);
          drawPreview();
          return;
        }
        drawPreview();
        preview.raf = requestAnimationFrame(step);
      };
      preview.raf = requestAnimationFrame(step);
    } else {
      stopAudio(false);
    }
    updateTransport();
  }

  function loadAnasheed() {
    if (anasheedCache) { renderAnasheed(); return Promise.resolve(anasheedCache); }
    if (anasheedLoading) return anasheedLoading;
    if (els.anasheedList) els.anasheedList.innerHTML = '<p class="story-note">جارٍ تحميل قائمة الأناشيد…</p>';
    anasheedLoading = fetch("anasheed.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("anasheed " + r.status); return r.json(); })
      .then(function (data) {
        anasheedCache = (data && data.items) || [];
        anasheedLoading = null;
        renderAnasheed();
        return anasheedCache;
      })
      .catch(function (err) {
        anasheedLoading = null;
        if (els.anasheedList) {
          els.anasheedList.innerHTML = '<p class="story-note">تعذّر تحميل قائمة الأناشيد.</p>' +
            '<button type="button" class="orn-chip" id="storyAnasheedRetry">حاول مجددًا</button>';
        }
        throw err;
      });
    return anasheedLoading;
  }
  function renderAnasheed() {
    if (!els.anasheedList || !anasheedCache) return;
    if (!anasheedCache.length) {
      els.anasheedList.innerHTML = '<p class="story-note">لا أناشيد منشورة بعد.</p>';
      return;
    }
    els.anasheedList.innerHTML = '<div class="story-track-list">' + anasheedCache.map(function (tr) {
      var sub = [tr.performer || "", tr.dur ? fmtDur(tr.dur) : ""].filter(Boolean).join(" · ");
      return '<button type="button" class="story-track" data-nasheed-track="' + esc(tr.id) + '"><span>' + esc(tr.title || "نشيد") + '</span><small>' + esc(sub) + '</small></button>';
    }).join("") + '</div>';
    syncControls();
  }
  function chooseTrack(track) {
    var same = opts.track && track && opts.track.id === track.id && opts.track.kind === track.kind;
    opts.track = track;
    if (!same) {
      opts.offset = 0;
      stopAudio(true);
    }
    syncControls();
    if (opts.track) ensureAudio(); /* chosen track may preload; nothing loads before choice */
    if (preview.playing) syncAudio(true);
  }

  function supportedMimes(hasAudio) {
    var list = hasAudio ? [
      'video/mp4;codecs="avc1.640028,mp4a.40.2"',
      'video/mp4;codecs="avc1.42E01E,mp4a.40.2"',
      'video/mp4;codecs="avc1,mp4a"',
      "video/mp4",
      'video/webm;codecs="vp9,opus"',
      'video/webm;codecs="vp8,opus"',
      "video/webm"
    ] : [
      'video/mp4;codecs="avc1.640028"',
      'video/mp4;codecs="avc1.42E01E"',
      "video/mp4",
      'video/webm;codecs="vp9"',
      'video/webm;codecs="vp8"',
      "video/webm"
    ];
    if (typeof MediaRecorder === "undefined") return [];
    return list.filter(function (m) {
      try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; }
    });
  }

  function setExportUI(active, pct, label) {
    var box = $("#storyExportProgress"), bar = $("#storyProgressBar"), lab = $("#storyExportLabel"), btn = $("#storyExportBtn");
    if (box) box.classList.toggle("on", !!active);
    if (bar) bar.style.width = Math.round(clamp(pct || 0, 0, 1) * 100) + "%";
    if (lab && label) lab.textContent = label;
    if (btn) btn.disabled = !!active;
  }
  async function sniffCodecs(blob) {
    try {
      var bytes = new Uint8Array(await blob.arrayBuffer());
      function has(str) {
        var pat = [];
        for (var i = 0; i < str.length; i++) pat.push(str.charCodeAt(i));
        outer: for (var j = 0; j + pat.length <= bytes.length; j++) {
          for (var k = 0; k < pat.length; k++) if (bytes[j + k] !== pat[k]) continue outer;
          return true;
        }
        return false;
      }
      return { avc: has("avc1"), aac: has("mp4a"), vp9: has("vp09"), opus: has("Opus") };
    } catch (e) { return null; }
  }
  function showResult(result) {
    lastResult = result;
    var box = $("#storyResult"), video = $("#storyResultVideo"), note = $("#storyFormatNote");
    if (!box || !video) return;
    if (video.src && video.src.indexOf("blob:") === 0) URL.revokeObjectURL(video.src);
    video.src = result.url;
    var mb = (result.blob.size / 1048576).toFixed(1);
    if (note) {
      var standardMp4 = result.ext === "mp4" && (!result.codecs || (result.codecs.avc && (!result.hasAudio || result.codecs.aac)));
      note.textContent = standardMp4
        ? "MP4 جاهز للستوري — " + result.width + "×" + result.height + "، " + result.duration + " ثانية، " + mb + " MB."
        : (result.ext === "mp4" ? "MP4 بترميز هذا المتصفح — قد لا يقبله إنستغرام مباشرة. " : "WebM — قد لا يقبله إنستغرام مباشرة. ")
          + result.width + "×" + result.height + "، " + result.duration + " ثانية، " + mb + " MB.";
    }
    box.classList.add("on");
    setTimeout(function () { box.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, 60);
  }

  async function exportClip(secondsOverride, qualityOverride) {
    if (exporting) return exporting.promise;
    if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) {
      throw new Error("MediaRecorder غير مدعوم في هذا المتصفح");
    }
    setPlaying(false);
    await ensureFont();
    if (B.ensureLogo) await B.ensureLogo();
    var duration = secondsOverride || opts.duration;
    var quality = qualityOverride || opts.quality;
    var width = quality === 1080 ? 1080 : 720;
    var height = quality === 1080 ? 1920 : 1280;
    var canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    var ctx = canvas.getContext("2d");
    drawScene(ctx, width, height, 0, duration);
    var stream = canvas.captureStream(30);

    var audioCtx = null, source = null, gain = null;
    if (opts.track) {
      var resp = await fetch(opts.track.file);
      if (!resp.ok) throw new Error("تعذّر تحميل الموسيقى المختارة");
      var buf = await resp.arrayBuffer();
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error("WebAudio غير مدعوم في هذا المتصفح");
      audioCtx = new AC();
      var decoded = await audioCtx.decodeAudioData(buf);
      source = audioCtx.createBufferSource();
      source.buffer = decoded;
      source.loop = opts.track.kind === "feel";
      gain = audioCtx.createGain();
      var dest = audioCtx.createMediaStreamDestination();
      source.connect(gain); gain.connect(dest);
      dest.stream.getAudioTracks().forEach(function (tr) { stream.addTrack(tr); });
      var now = audioCtx.currentTime + 0.05;
      var fadeIn = Math.min(1.2, duration / 4), fadeOut = Math.min(1.5, duration / 4);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(opts.volume, now + fadeIn);
      gain.gain.setValueAtTime(opts.volume, Math.max(now + fadeIn, now + duration - fadeOut));
      gain.gain.linearRampToValueAtTime(0, now + duration);
      var startAt = opts.track.kind === "feel" && decoded.duration > 0
        ? (opts.offset || 0) % decoded.duration
        : clamp(opts.offset || 0, 0, Math.max(0, decoded.duration - 0.1));
      source.start(now, startAt);
      if (audioCtx.state === "suspended") await audioCtx.resume();
    }

    var mimes = supportedMimes(!!opts.track);
    if (!mimes.length) {
      if (audioCtx) audioCtx.close();
      throw new Error("لا توجد صيغة فيديو مدعومة للتصدير في هذا المتصفح");
    }
    var mime = mimes[0];
    var recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: quality === 1080 ? 6000000 : 3500000,
      audioBitsPerSecond: 128000
    });
    var chunks = [];
    recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };

    var state = { cancelled: false, recorder: recorder, source: source, audioCtx: audioCtx, promise: null };
    exporting = state;
    setExportUI(true, 0, "جارٍ إنشاء الفيديو… ٠٪");
    state.promise = new Promise(function (resolve, reject) {
      var started = performance.now();
      var raf = 0;
      function cleanup() {
        cancelAnimationFrame(raf);
        try { if (source) source.stop(); } catch (e) {}
        if (audioCtx) audioCtx.close().catch(function () {});
        stream.getTracks().forEach(function (tr) { try { tr.stop(); } catch (e) {} });
        if (exporting === state) exporting = null;
        setExportUI(false, 0, "");
      }
      recorder.onerror = function (e) { cleanup(); reject(e.error || new Error("تعذّر إنشاء الفيديو")); };
      recorder.onstop = async function () {
        var wasCancelled = state.cancelled;
        cleanup();
        if (wasCancelled) { resolve(null); return; }
        var blob = new Blob(chunks, { type: mime.split(";")[0] });
        var ext = mime.indexOf("mp4") >= 0 ? "mp4" : "webm";
        var result = {
          blob: blob, url: URL.createObjectURL(blob), mime: mime, ext: ext,
          width: width, height: height, duration: duration, hasAudio: !!opts.track,
          codecs: await sniffCodecs(blob)
        };
        showResult(result);
        B.toast("جهز فيديو الستوري");
        resolve(result);
      };
      function frame(now) {
        var elapsed = (now - started) / 1000;
        if (state.cancelled) {
          if (recorder.state !== "inactive") recorder.stop();
          return;
        }
        if (elapsed >= duration) {
          drawScene(ctx, width, height, duration, duration);
          setExportUI(true, 1, "جارٍ إنهاء الفيديو… ١٠٠٪");
          setTimeout(function () { if (recorder.state !== "inactive") recorder.stop(); }, 140);
          return;
        }
        drawScene(ctx, width, height, elapsed, duration);
        setExportUI(true, elapsed / duration, "جارٍ إنشاء الفيديو… " + Math.round(elapsed / duration * 100) + "٪");
        raf = requestAnimationFrame(frame);
      }
      recorder.start(250);
      raf = requestAnimationFrame(frame);
    });
    return state.promise;
  }
  function cancelExport() {
    if (!exporting) return;
    exporting.cancelled = true;
    try { if (exporting.recorder.state !== "inactive") exporting.recorder.stop(); } catch (e) {}
    B.toast("أُلغي إنشاء الفيديو");
  }
  function resultFile() {
    if (!lastResult) return null;
    var id = S.t && S.t.id ? S.t.id : "story";
    return new File([lastResult.blob], "ightirab-story-" + id + "." + lastResult.ext, { type: lastResult.blob.type });
  }

  function bind() {
    els.canvas = $("#storyCanvas");
    els.play = $("#storyPlayBtn");
    els.scrub = $("#storyScrub");
    els.time = $("#storyTime");
    if (els.play) els.play.addEventListener("click", function () { setPlaying(!preview.playing); });
    if (els.scrub) els.scrub.addEventListener("input", function () {
      preview.t = (+els.scrub.value / 1000) * opts.duration;
      drawPreview();
      if (opts.track) syncAudio(preview.playing);
    });
    document.addEventListener("click", function (e) {
      if (!e.target.closest) return;
      var opt = e.target.closest("[data-story-opt]");
      if (opt && els.controls && els.controls.contains(opt)) {
        var k = opt.getAttribute("data-story-opt"), v = opt.getAttribute("data-story-val");
        if (k === "duration") { opts.duration = +v; preview.t = clamp(preview.t, 0, opts.duration); updateOffsetUI(); }
        else if (k === "quality") opts.quality = +v;
        else if (k === "reveal") opts.reveal = v;
        else if (k === "musicSource") {
          opts.musicSource = v;
          if (v === "none") chooseTrack(null);
          if (v === "anasheed") loadAnasheed().catch(function () {});
        }
        syncControls(); drawPreview();
        return;
      }
      var feel = e.target.closest("[data-feel-track]");
      if (feel) {
        var tr = FEEL_TRACKS[+feel.getAttribute("data-feel-track")];
        chooseTrack({ kind: "feel", id: tr.id, title: tr.title, file: tr.file, dur: 0 });
        return;
      }
      var nasheed = e.target.closest("[data-nasheed-track]");
      if (nasheed && anasheedCache) {
        var item = anasheedCache.filter(function (x) { return String(x.id) === nasheed.getAttribute("data-nasheed-track"); })[0];
        if (item) chooseTrack({ kind: "nasheed", id: String(item.id), title: item.title, file: item.file, dur: item.dur || 0 });
        return;
      }
      if (e.target.id === "storyMoreOpts") { var qc = $("#storyQualityCtl"); if (qc) { qc.hidden = !qc.hidden; e.target.setAttribute("aria-expanded", qc.hidden ? "false" : "true"); e.target.textContent = qc.hidden ? "المزيد من خيارات الفيديو" : "عرض أقل"; } return; }
      if (e.target.id === "storyAnasheedRetry") { loadAnasheed().catch(function () {}); return; }
      if (e.target.closest("#storyExportBtn")) {
        exportClip().catch(function (err) { setExportUI(false, 0, ""); B.toast(err.message || "تعذّر إنشاء الفيديو"); });
        return;
      }
      if (e.target.closest("#storyCancelBtn")) { cancelExport(); return; }
      if (e.target.closest("#storyDlBtn")) {
        var f = resultFile(); if (!f) return;
        var a = document.createElement("a");
        a.href = lastResult.url; a.download = f.name;
        document.body.appendChild(a); a.click(); a.remove();
        return;
      }
      if (e.target.closest("#storyShareBtn")) {
        var file = resultFile(); if (!file) return;
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file] }).catch(function (err) {
            if (!err || err.name !== "AbortError") B.toast("تعذّرت المشاركة — جرّب التنزيل");
          });
        } else {
          B.toast("المشاركة المباشرة غير متاحة هنا — نزّل الفيديو ثم شاركه");
        }
      }
    });
    document.addEventListener("input", function (e) {
      if (!e.target) return;
      if (e.target.id === "storyOffset") {
        opts.offset = +e.target.value;
        updateOffsetUI();
        if (opts.track) syncAudio(preview.playing);
      } else if (e.target.id === "storyVolume") {
        opts.volume = clamp(+e.target.value / 100, 0, 1);
        if (audio) audio.volume = opts.volume * (preview.playing ? previewFadeFactor() : 1);
        syncControls();
      } else if (e.target.id === "storyBgMotion") {
        opts.bgMotion = !!e.target.checked;
        drawPreview();
      }
    });

    function inlineHitKind(lx, ly) {
      var L = computeLayout();
      if (L.author && Math.abs(lx - (LW / 2 + L.ox)) <= Math.max(90, L.authorWidth / 2 + 36) && ly >= L.authorY - 58 && ly <= L.authorY + 24) return "author";
      for (var li = 0; li < L.lines.length; li++) {
        var top = L.startY - L.lh / 2 + li * L.lh;
        if (ly >= top && ly <= top + L.lh && Math.abs(lx - (LW / 2 + L.ox)) <= Math.max(90, L.lines[li].total / 2 + 36)) return "text";
      }
      var blockTop = L.startY - L.lh / 2, blockBottom = blockTop + L.lines.length * L.lh;
      if (ly >= blockTop && ly <= blockBottom && Math.abs(lx - (LW / 2 + L.ox)) <= 260) return "text";
      return null;
    }
    if (els.canvas) {
      els.canvas.addEventListener("pointerdown", function (e) {
        els.canvas.setPointerCapture(e.pointerId);
        pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
        var ids = Object.keys(pointers);
        if (ids.length === 2) {
          var a = pointers[ids[0]], b = pointers[ids[1]];
          pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), fpct: S.fpct || 100, bgZoom: S.bgPhoto ? (S.bgPhoto.zoom || 1) : 1 };
          drag = null;
          return;
        }
        var r = els.canvas.getBoundingClientRect();
        var lx = (e.clientX - r.left) / r.width * LW;
        var ly = (e.clientY - r.top) / r.height * LH;
        if (S.bgPhoto && S.bgMove) {
          drag = { kind: "photo", x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, startT: Date.now(), moved: false, tapKind: null };
          return;
        }
        var hit = -1;
        S.placed.forEach(function (p, i) {
          var px = clamp(p.x * LW, 92, LW - 92);
          var py = clamp(SAFE_TOP + p.y * SAFE_H, SAFE_TOP + 72, SAFE_BOTTOM - 72);
          if (Math.hypot(lx - px, ly - py) < 120) hit = i;
        });
        if (hit >= 0) {
          S.selOrn = hit;
          drag = { kind: "orn", pi: hit, x: e.clientX, y: e.clientY, startT: Date.now(), moved: false, tapKind: null };
          B.renderPreview();
        } else {
          drag = { kind: "text", x: e.clientX, y: e.clientY, tx: S.tx || 0, ty: S.ty || 0, startT: Date.now(), moved: false, tapKind: inlineHitKind(lx, ly) };
        }
      });
      els.canvas.addEventListener("pointermove", function (e) {
        if (!pointers[e.pointerId]) return;
        pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
        var ids = Object.keys(pointers);
        if (ids.length === 2 && pinch) {
          var a = pointers[ids[0]], b = pointers[ids[1]];
          var d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d > 0 && pinch.d > 0 && S.bgPhoto && S.bgMove) {
            S.bgPhoto.zoom = clamp(pinch.bgZoom * d / pinch.d, 1, 3);
            if (B.clampBgPhoto) B.clampBgPhoto(LW, LH);
            if (B.syncBgPhotoUI) B.syncBgPhotoUI();
            drawPreview();
          } else if (d > 0 && pinch.d > 0) {
            S.fpct = clamp(pinch.fpct * d / pinch.d, 50, 160);
            B.syncFitUI();
            drawPreview();
          }
          return;
        }
        if (!drag) return;
        var moveDist = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
        if (!drag.moved && moveDist <= 8) return;
        var wasMoved = drag.moved;
        drag.moved = true;
        var r = els.canvas.getBoundingClientRect();
        if (drag.kind === "photo") {
          var adjP = moveDist > 0 ? Math.max(0, moveDist - 8) / moveDist : 0;
          var stepX = wasMoved ? (e.clientX - drag.lastX) : (e.clientX - drag.x) * adjP;
          var stepY = wasMoved ? (e.clientY - drag.lastY) : (e.clientY - drag.y) * adjP;
          if (B.moveBgPhoto) B.moveBgPhoto(stepX * LW / r.width, stepY * LH / r.height, LW, LH);
          if (B.syncBgPhotoUI) B.syncBgPhotoUI();
          drawPreview();
        } else if (drag.kind === "orn") {
          var p = S.placed[drag.pi]; if (!p) return;
          p.x = clamp((e.clientX - r.left) / r.width, 0.02, 0.98);
          p.y = clamp(((e.clientY - r.top) / r.height * LH - SAFE_TOP) / SAFE_H, 0.02, 0.98);
          drawPreview();
        } else {
          var L = computeLayout();
          var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
          var adj = moveDist > 0 ? Math.max(0, moveDist - 8) / moveDist : 0;
          S.tx = drag.tx + dx * adj * (LW / r.width) / L.stageScale;
          S.ty = drag.ty + dy * adj * (LH / r.height) / L.stageScale;
          layoutCache.key = "";
          drawPreview();
        }
        drag.lastX = e.clientX; drag.lastY = e.clientY;
      });
      function endPointer(e) {
        var wasTap = e.type === "pointerup" && drag && !drag.moved && drag.tapKind &&
          Date.now() - drag.startT <= 600 &&
          Math.hypot(e.clientX - drag.x, e.clientY - drag.y) <= 8 &&
          Object.keys(pointers).length === 1;
        var tapKind = wasTap ? drag.tapKind : null;
        delete pointers[e.pointerId];
        if (Object.keys(pointers).length < 2) pinch = null;
        if (!Object.keys(pointers).length) {
          drag = null;
          if (tapKind && B.inlineTap) B.inlineTap(tapKind, e.clientX, e.clientY);
          else B.renderPreview();
        }
      }
      els.canvas.addEventListener("pointerup", endPointer);
      els.canvas.addEventListener("pointercancel", endPointer);
    }
  }

  function init() {
    if (initialized) return;
    initialized = true;
    buildControls();
    bind();
  }

  window.IghtirabStoryVideo = {
    enterMode: function () {
      init();
      syncControls();
      return ensureFont().then(function () { drawPreview(); if (B.ensureLogo) B.ensureLogo().then(function () { drawPreview(); }); });
    },
    shareToStory: function () {
      var file = resultFile(); if (!file) return false;
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file] }).catch(function (err) {
          if (!err || err.name !== "AbortError") B.toast("تعذّرت المشاركة — جرّب التنزيل");
        });
        return true;
      }
      B.toast("المشاركة المباشرة غير متاحة هنا — نزّل الفيديو ثم أضفه إلى الستوري من المعرض", 5200);
      return true;
    },
    leaveMode: function () {
      inlineEditingKind = null;
      setPlaying(false);
      if (exporting) cancelExport();
    },
    close: function () {
      inlineEditingKind = null;
      setPlaying(false);
      if (exporting) cancelExport();
    },
    resetForText: function () {
      inlineEditingKind = null;
      setPlaying(false);
      preview.t = opts.duration;
      layoutCache.key = "";
      var box = $("#storyResult");
      if (box) box.classList.remove("on");
      if (S.mode === "video") drawPreview();
      updateTransport();
    },
    refresh: function () {
      if (!initialized || S.mode !== "video") return;
      layoutCache.key = "";
      drawPreview();
    },
    pauseForInlineEdit: function () {
      var wasPlaying = preview.playing;
      setPlaying(false);
      preview.t = opts.duration;
      drawPreview();
      return wasPlaying;
    },
    setInlineEditing: function (kind) {
      inlineEditingKind = kind || null;
      drawPreview();
    },
    inlineLayout: function () {
      var L = computeLayout();
      return {
        size: L.size, lh: L.lh, startY: L.startY, ox: L.ox, maxW: L.maxW,
        authorY: L.authorY, authorWidth: L.authorWidth,
        fontFamily: L.fam, fontWeight: L.fontWeight, ink: L.ink, sub: L.sub,
        lines: L.lines.map(function (line) { return { text: line.text, total: line.total }; })
      };
    }
  };

  /* Internal verification hook: production UI remains 10/15/30 seconds. */
  window.__IghtirabStoryTest = {
    opts: opts,
    timeline: timeline,
    revealProgress: revealProgress,
    authorProgress: authorProgress,
    supportedMimes: supportedMimes,
    layout: function () { var L = computeLayout(); return { lines: L.lines.length, fontSize: L.fontSize, blockH: L.blockH, authorY: L.authorY, safeTop: SAFE_TOP, safeBottom: SAFE_BOTTOM }; },
    setTime: function (t) { preview.t = clamp(t, 0, opts.duration); drawPreview(); return preview.t; },
    renderAt: function (t) {
      preview.t = clamp(t, 0, opts.duration);
      drawPreview();
      return els.canvas.toDataURL("image/png");
    },
    exportClip: function (seconds, quality) { return exportClip(seconds || 2.5, quality || 720); },
    lastResult: function () { return lastResult; }
  };
})();
