/* Majal Al-Bena — site behaviour. No framework. The home scenes are films rendered in Blender and scrubbed by
   the scroll on a canvas; a still stands in whenever a film cannot or should not run.
   Content, links and the still work without this file. */
(() => {
  "use strict";
  const d = document, html = d.documentElement;
  const mqReduce = matchMedia("(prefers-reduced-motion: reduce)");
  const mqFine = matchMedia("(hover: hover) and (pointer: fine)");
  const mqWide = matchMedia("(min-width: 901px)");
  const rtl = html.dir === "rtl";
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const HERE = new URL(".", (d.currentScript && d.currentScript.src) || location.href);
  html.classList.add("fx"); // effects may hide text only once this file runs (no JS: everything visible)

  /* ---------------------------------------------------------- header */
  const head = d.querySelector("[data-head]");
  const bld = d.querySelector('[data-scn="hero"]');
  function headState() { head && head.classList.toggle("is-solid", scrollY > (bld ? 40 : 30)); }
  addEventListener("scroll", headState, { passive: true });
  headState();

  /* ---------------------------------------------------------- menu */
  const panel = d.querySelector("[data-menu]");
  const openBtn = d.querySelector("[data-menu-open]");
  const closeBtn = d.querySelector("[data-menu-close]");
  function focusables(root) { return [...root.querySelectorAll("a[href],button:not([disabled]),video[controls]")]; }
  function openMenu() {
    panel.hidden = false; openBtn.setAttribute("aria-expanded", "true");
    d.body.style.overflow = "hidden"; focusables(panel)[0].focus();
  }
  function closeMenu(ret = true) {
    panel.hidden = true; openBtn.setAttribute("aria-expanded", "false");
    d.body.style.overflow = ""; if (ret) openBtn.focus();
  }
  if (panel && openBtn) {
    openBtn.addEventListener("click", openMenu);
    closeBtn.addEventListener("click", () => closeMenu());
    panel.addEventListener("keydown", e => {
      if (e.key === "Escape") { e.preventDefault(); closeMenu(); }
      if (e.key === "Tab") {
        const f = focusables(panel), first = f[0], last = f[f.length - 1];
        if (e.shiftKey && d.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && d.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    matchMedia("(min-width: 1101px)").addEventListener("change", m => { if (m.matches && !panel.hidden) closeMenu(false); });
  }

  /* ---------------------------------------------------------- line reveals */
  const rvs = d.querySelectorAll(".rv");
  if ("IntersectionObserver" in window && !mqReduce.matches) {
    const io = new IntersectionObserver(es => es.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
    }), { rootMargin: "0px 0px -12% 0px" });
    rvs.forEach(el => io.observe(el));
  } else rvs.forEach(el => el.classList.add("is-in"));

  /* ---------------------------------------------------------- scenes: films scrubbed by the scroll
     Three films rendered in Blender (the building, the table of sectors, the closing shot) are drawn on a canvas as a
     pure function of scroll progress, so scrolling back plays them backwards. Scroll-linked only, no wheel capture.
     Frames load coarse-to-fine, only when the section is near, and the nearest loaded frame is shown: a slow network
     or a fast scroll gives fewer steps, never a blank stage. Reduced motion, Save-Data, very low memory or too many
     missing frames: a finished still and normal page height. */
  const conn = navigator.connection || {};
  const lowEnd = conn.saveData || (navigator.deviceMemory && navigator.deviceMemory < 2);
  const ss = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const scenes = {};
  function scrub(root, o) {
    const canvas = root.querySelector("canvas"), stick = root.querySelector(".scn-stick"), view = root.querySelector(".scn-view");
    const SETS = { d: { n: +root.dataset.fd, w: 1600, h: 900, ax: .3, ay: .5 }, m: { n: +root.dataset.fm, w: 810, h: 1440, ax: .5, ay: .62 } };
    let ctx = null; try { ctx = canvas.getContext("2d", { alpha: false }); } catch (e) { /* static */ }
    let on = false, broken = false, near = !!o.eager, raf = 0, p = 0, want = 0, shown = -1, key = "", set = null, imgs = [], ok = [], gen = 0, cw = 0, ch = 0;
    const st = { key: "", set: null, vw: 0, vh: 0, vx: 0, vy: 0 };
    const pick = () => (innerWidth / innerHeight < 0.9 ? "m" : "d");
    const url = (k, i) => new URL(`../assets/${root.dataset.dir}/${k}/f_${String(i).padStart(3, "0")}.webp`, HERE).href;
    function progress() {
      const r = root.getBoundingClientRect(), span = r.height - innerHeight;
      return span > 4 ? clamp(-r.top / span, 0, 1) : 0;
    }
    function load(k) {
      key = st.key = k; set = st.set = SETS[k]; root.dataset.set = k;
      const n = set.n, g = ++gen; imgs = new Array(n); ok = new Array(n).fill(false); shown = -1;
      root.classList.remove("is-film");
      // coarse to fine: where the visitor is now, then every 16th, 8th, 4th, 2nd frame, then the rest
      const order = [], seen = new Set(), here = Math.round((o.map ? o.map(progress()) : progress()) * (n - 1));
      const add = i => { if (i >= 0 && i < n && !seen.has(i)) { seen.add(i); order.push(i); } };
      add(here); add(0); add(n - 1);
      for (const stp of [16, 8, 4, 2, 1]) for (let i = 0; i < n; i += stp) add(i);
      let next = 0, live = 0, bad = 0;
      const get = (i, again) => {
        const im = new Image(); im.decoding = "async";
        im.onload = () => { live--; if (g !== gen) return; imgs[i] = im; ok[i] = true; root.classList.add("is-film"); shown = -1; kick(); pump(); };
        im.onerror = () => {
          if (g !== gen) return void live--;
          if (!again) return void setTimeout(() => get(i, true), 700);      // one retry: a busy server may drop a burst
          live--; if (++bad > Math.max(8, n * .06)) return fail(); pump();
        };
        im.src = url(k, i) + (again ? "?r=1" : "");
      };
      const pump = () => { while (g === gen && live < 5 && next < order.length) { live++; get(order[next++]); } };
      pump();
    }
    // too many frames missing: the film would stutter, so the section becomes its still instead
    function fail() { gen++; on = false; broken = true; root.classList.remove("is-live", "is-film"); root.classList.add("is-static"); o.off && o.off(); }
    function nearest(i) {
      if (ok[i]) return i;
      for (let k = 1; k < set.n; k++) { if (i - k >= 0 && ok[i - k]) return i - k; if (i + k < set.n && ok[i + k]) return i + k; }
      return -1;
    }
    function size() {
      const r = view.getBoundingClientRect(), s0 = stick.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      st.vw = r.width; st.vh = r.height; st.vx = r.left - s0.left; st.vy = r.top - s0.top; st.sw = s0.width; st.sh = s0.height;
      const w = Math.round(Math.min(r.width * dpr, set.w * 1.25)), h = Math.round(w * r.height / r.width);
      if (w !== cw || h !== ch) { canvas.width = cw = w; canvas.height = ch = h; shown = -1; }
    }
    function draw(i) {
      const im = imgs[i], s = Math.max(cw / set.w, ch / set.h), w = set.w * s, h = set.h * s;
      ctx.drawImage(im, (cw - w) * set.ax, (ch - h) * set.ay, w, h);      // same maths as object-fit: cover + object-position
    }
    function frame() {
      raf = 0; if (!on) return;
      want = progress();
      p = Math.abs(want - p) < .0006 ? want : p + (want - p) * .16;        // a short glide, so wheel steps read as camera movement
      if (set) {
        const i = nearest(Math.round((o.map ? o.map(p) : p) * (set.n - 1)));
        if (i >= 0 && i !== shown) { draw(i); shown = i; }
      }
      o.on && o.on(p, st);
      if (p !== want) kick();
    }
    const kick = () => { if (on && !raf) raf = requestAnimationFrame(frame); };
    function enable() {
      const k = pick(), can = !mqReduce.matches && !lowEnd && !broken;
      on = can && !!ctx && SETS[k].n > 1;
      root.classList.toggle("is-live", on); root.classList.toggle("is-static", !on && !(can && o.stills && o.stills(true)));
      if (!on) { root.classList.remove("is-film"); gen++; key = ""; if (!(can && o.stills)) o.off && o.off(); return; }
      o.stills && o.stills(false);
      if (!near) return;                                                   // frames wait until the section is close
      if (k !== key) load(k);
      size(); p = progress(); kick();
    }
    if (!near && "IntersectionObserver" in window) {
      const io = new IntersectionObserver(es => { if (es.some(en => en.isIntersecting)) { near = true; io.disconnect(); enable(); } }, { rootMargin: "150% 0px" });
      io.observe(root);
    } else near = true;
    addEventListener("scroll", kick, { passive: true });
    let rz = 0;
    addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(enable, 120); if (on && near && set) { size(); kick(); } });
    mqReduce.addEventListener("change", enable);
    enable();
    return { kick, enable };
  }

  /* a slight drift of the picture with the mouse (fine pointers only, never on touch): the scene has depth, the copy stays put */
  const DRIFT = 1.014, drift = mqFine.matches && !mqReduce.matches;
  if (drift) d.querySelectorAll(".scn-stick").forEach(stk => {
    const v = stk.querySelector(".scn-view"); let rf = 0, mx = 0, my = 0;
    const put = () => { rf = 0; v.style.setProperty("--mx", mx.toFixed(3)); v.style.setProperty("--my", my.toFixed(3)); };
    stk.addEventListener("pointermove", e => { if (e.pointerType !== "mouse") return; const r = stk.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - .5; my = (e.clientY - r.top) / r.height - .5; if (!rf) rf = requestAnimationFrame(put); }, { passive: true });
    stk.addEventListener("pointerleave", () => { mx = my = 0; if (!rf) rf = requestAnimationFrame(put); });
  });

  /* the building: captions about the company, then the entrance becomes the frame of a real project photograph */
  const hero = d.querySelector('[data-scn="hero"]');
  if (hero) {
    const hand = hero.querySelector("[data-hand]"), fig = hero.querySelector("[data-hand-fig]"), cap = hero.querySelector("[data-hand-cap]"), bg = hero.querySelector(".hand-bg");
    const ar = +hand.dataset.ar, FILM_END = .80;                         // the film takes the first 80% of the track
    let stage = -1, open = -1, still = -1;
    const off = () => { delete hero.dataset.stage; hand.classList.remove("is-open"); fig.removeAttribute("style"); bg.style.opacity = ""; hand.style.visibility = ""; fig.style.setProperty("--ar", `${ar}`); };
    scenes.hero = scrub(hero, {
      eager: true,
      map: p => Math.min(1, p / FILM_END),
      off,
      on(p, v) {
        const q = Math.min(1, p / FILM_END), g = ss(p, FILM_END + .01, .95);
        const s = q < .16 ? 1 : q > .30 && q < .48 ? 2 : q > .52 && q < .72 ? 3 : q > .76 && q < .885 ? 4 : 0;   // each caption waits until the load has left its side of the sky
        if (s !== stage) { stage = s; hero.dataset.stage = s; }
        // where the entrance glazing is on screen (the canvas covers the view like object-fit: cover)
        const R = hero.dataset["rect" + (v.key === "m" ? "M" : "D")].split(",").map(Number), f = v.set;
        const sc = Math.max(v.vw / f.w, v.vh / f.h), ox = (v.vw - f.w * sc) * f.ax, oy = (v.vh - f.h * sc) * f.ay;
        let x0 = ox + R[0] * f.w * sc, x1 = ox + R[2] * f.w * sc; const y0 = v.vy + oy + R[1] * f.h * sc, y1 = v.vy + oy + R[3] * f.h * sc;
        if (!rtl && v.key === "d") { const a = v.vw - x1, b = v.vw - x0; x0 = a; x1 = b; }      // the English desktop view is mirrored
        if (drift) { const cx = v.vw / 2; x0 = cx + (x0 - cx) * DRIFT; x1 = cx + (x1 - cx) * DRIFT; }   // the picture is a touch larger where it follows the mouse
        x0 += v.vx; x1 += v.vx;
        const yc = v.vy + v.vh / 2, Y0 = drift ? yc + (y0 - yc) * DRIFT : y0, Y1 = drift ? yc + (y1 - yc) * DRIFT : y1;
        // where the photograph ends up: whole, in its own proportions, above its caption
        const pad = Math.max(16, v.sw * .04), top = (head ? head.offsetHeight : 64) + 14, room = v.sh - top - cap.offsetHeight - 26;
        const tw = Math.min(v.sw - pad * 2, room * ar), th = tw / ar, tx = (v.sw - tw) / 2, ty = top + Math.max(0, (room - th) / 2);
        const e2 = ease(g);
        fig.style.cssText = `left:${lerp(x0, tx, e2).toFixed(1)}px;top:${lerp(Y0, ty, e2).toFixed(1)}px;width:${lerp(x1 - x0, tw, e2).toFixed(1)}px;height:${lerp(Y1 - Y0, th, e2).toFixed(1)}px;opacity:${ss(q, .965, 1).toFixed(3)}`;
        cap.style.top = (ty + th + 14).toFixed(1) + "px";
        bg.style.opacity = ss(g, .1, .75).toFixed(3);
        hand.style.visibility = q > .96 ? "visible" : "hidden";
        const op = g > .8 ? 1 : 0; if (op !== open) { open = op; hand.classList.toggle("is-open", !!op); }
        const hd = q > .88 ? 1 : 0; if (hd !== still) { still = hd; hero.classList.toggle("is-hand", !!hd); }   // the picture stops following the mouse before the hand-over
      }
    });
  }

  /* the table of sectors: the film on wide screens, five stills that follow the scroll on phones */
  const sect = d.querySelector('[data-scn="sect"]');
  if (sect) {
    const n = sect.querySelectorAll("[data-sx]").length;
    let cur = -1, stillsOn = false;
    const setStage = p => { const u = p * (n - 1), i = Math.round(u), s = Math.abs(u - i) < .34 ? i + 1 : 0; if (s !== cur) { cur = s; sect.dataset.stage = s; if (s) sect.dataset.at = s; } };
    const onScroll = () => { if (!stillsOn) return; const r = sect.getBoundingClientRect(), span = r.height - innerHeight; const p = span > 4 ? clamp(-r.top / span, 0, 1) : 0; const i = Math.round(p * (n - 1)) + 1; if (i !== cur) { cur = i; sect.dataset.stage = i; sect.dataset.at = i; } };
    addEventListener("scroll", onScroll, { passive: true });
    scenes.sect = scrub(sect, {
      on: p => setStage(p),
      off() { stillsOn = false; sect.classList.remove("is-stills"); delete sect.dataset.stage; delete sect.dataset.at; cur = -1; },
      stills(yes) { stillsOn = yes; sect.classList.toggle("is-stills", yes); cur = -1; if (yes) onScroll(); return yes; }
    });
  }

  /* the closing shot: the camera pulls back, then the invitation appears in the open sky */
  const closeScn = d.querySelector('[data-scn="close"]');
  if (closeScn) {
    let o2 = -1;
    scenes.close = scrub(closeScn, { on(p) { const v = p > .58 ? 1 : 0; if (v !== o2) { o2 = v; closeScn.classList.toggle("is-open", !!v); } }, off() { closeScn.classList.remove("is-open"); } });
  }

  /* one timeline per block: image, title and data come in on one timing when the block arrives */
  const tls = d.querySelectorAll(".tl");
  if ("IntersectionObserver" in window && !mqReduce.matches) {
    const io2 = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add("is-in"); io2.unobserve(en.target); } }), { rootMargin: "0px 0px -18% 0px" });
    tls.forEach(el => io2.observe(el));
  } else tls.forEach(el => el.classList.add("is-in"));

  /* ---------------------------------------------------------- brand pointer: the original Majal symbol
     Mouse / fine pointers only. The system pointer is hidden only after the symbol has loaded and the mouse has moved,
     and only where the page's own cursor would be "none" (links, buttons, the scene); text, fields and the player keep
     the system cursor. The element follows the exact pointer position (no lag) and never takes clicks. */
  (function initCursor() {
    if (!mqFine.matches || matchMedia("(forced-colors: active)").matches) return;
    const brandImg = d.querySelector(".brand img"); if (!brandImg) return;
    const el = d.createElement("div"); el.className = "cur"; el.setAttribute("aria-hidden", "true");
    const im = new Image(); im.alt = ""; im.width = 20; im.height = 24;
    let armed = false, live = false, x = -99, y = -99, raf = 0, last = null;
    im.onload = () => { el.appendChild(im); d.body.appendChild(el); armed = true; };
    im.src = brandImg.getAttribute("src").replace("logo-rev.svg", "mark.svg");
    const place = () => { raf = 0; el.style.transform = `translate3d(${x}px,${y}px,0)`; };
    const off = () => { el.classList.remove("is-on"); last = null; };
    function check(t) {
      last = t;
      const hide = getComputedStyle(t).cursor === "none";
      el.classList.toggle("is-on", live && hide);
      el.classList.toggle("is-link", !!t.closest("a[href],button,summary,[role=button]"));
    }
    addEventListener("pointermove", e => {
      if (e.pointerType !== "mouse") { if (live) { live = false; html.classList.remove("has-cur"); off(); } return; }
      if (!armed) return;
      if (!live) { live = true; html.classList.add("has-cur"); last = null; }
      x = e.clientX; y = e.clientY; if (!raf) raf = requestAnimationFrame(place);
      if (e.target !== last && e.target instanceof Element) check(e.target);
    }, { passive: true });
    html.addEventListener("mouseleave", off);
    addEventListener("blur", off);
    d.addEventListener("scroll", () => { last = null; }, { passive: true });
    mqFine.addEventListener("change", m => { if (!m.matches) { live = false; html.classList.remove("has-cur"); off(); } });
  })();

  /* ---------------------------------------------------------- film player: loads only on request */
  const dlg = d.querySelector("[data-film-dlg]");
  if (dlg && typeof dlg.showModal === "function") {
    const v = dlg.querySelector("video"), title = dlg.querySelector(".film-dlg-t");
    let opener = null;
    d.addEventListener("click", e => {
      const a = e.target.closest("[data-film]"); if (!a) return;
      e.preventDefault(); opener = a;
      title.textContent = a.dataset.filmTitle || "";
      v.poster = a.dataset.filmPoster || ""; v.src = a.getAttribute("href");
      dlg.showModal();
      const p = v.play(); if (p && p.catch) p.catch(() => {});
      v.focus({ preventScroll: true });
    });
    const close = () => { if (dlg.open) dlg.close(); };
    dlg.querySelector("[data-film-close]").addEventListener("click", close);
    dlg.addEventListener("click", e => { if (e.target === dlg) close(); });
    dlg.addEventListener("close", () => {
      v.pause(); v.removeAttribute("src"); v.load();
      if (opener) opener.focus();
    });
  }

  /* ---------------------------------------------------------- intro (home, once per session) */
  const intro = d.querySelector("[data-intro]");
  if (intro && !intro.hidden) runIntro(); else sceneIn();
  function sceneIn() { if (bld) requestAnimationFrame(() => bld.classList.add("is-in")); }

  function runIntro() {
    const v = intro.querySelector("[data-intro-v]"), skip = intro.querySelector("[data-intro-skip]");
    const k = innerWidth / innerHeight < 0.8 ? "M" : "D";
    const still = mqReduce.matches;
    let handing = false, ended = false;
    try { sessionStorage.setItem("mb-intro-v6", "1"); } catch (e) { /* private mode: it may repeat, still capped */ }
    v.poster = intro.dataset["poster" + k];
    const tCap = setTimeout(end, 6600);              // hard cap, whatever happens
    let tStall = 0;
    if (still) setTimeout(() => handoff(true), 900); // reduced motion: the final frame as a still, then straight in
    else {
      v.src = intro.dataset["src" + k];
      v.addEventListener("ended", () => setTimeout(handoff, 260));       // a breath on the finished logo
      v.addEventListener("error", () => handoff(true));
      tStall = setTimeout(() => { if (v.currentTime < 0.2) handoff(true); }, 2200);   // slow network: do not hold the visitor
      const pr = v.play(); if (pr && pr.catch) pr.catch(() => handoff(true));
    }
    skip.addEventListener("click", () => handoff(true));
    const onKey = e => { if (e.key === "Escape") handoff(true); };
    addEventListener("keydown", onKey);
    skip.focus({ preventScroll: true });

    // The film ends on the logo. Then the whole panel lifts like a curtain and the site is underneath, already
    // in place: no second logo is swapped in, so there is no jump in colour, size or position.
    function handoff(fast) {
      if (handing) return; handing = true; clearTimeout(tStall);
      intro.classList.add("is-leaving"); intro.style.pointerEvents = "none";
      if (fast === true && !still) v.pause();
      if (typeof intro.animate !== "function") { sceneIn(); return end(); }
      const dur = still ? 380 : fast === true ? 620 : 1050;
      setTimeout(sceneIn, dur * .28);                // the scene settles and the title rises as the curtain clears it
      const a = still
        ? intro.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur, fill: "forwards" })
        : intro.animate([{ clipPath: "inset(0 0 0 0)" }, { clipPath: "inset(0 0 100% 0)" }], { duration: dur, easing: "cubic-bezier(.76,0,.24,1)", fill: "forwards" });
      if (!still) v.animate([{ transform: "translateY(0)" }, { transform: "translateY(-7%)" }], { duration: dur, easing: "cubic-bezier(.76,0,.24,1)", fill: "forwards" });
      a.finished.then(end, end);
    }
    function end() {
      if (ended) return; ended = true; clearTimeout(tCap); clearTimeout(tStall);
      removeEventListener("keydown", onKey);
      const hadFocus = d.activeElement === skip;
      html.classList.remove("intro-on");
      try { v.pause(); v.removeAttribute("src"); v.load(); } catch (e) {}
      intro.remove(); sceneIn();
      if (hadFocus) { const m = d.getElementById("main"); if (m) { m.setAttribute("tabindex", "-1"); m.focus({ preventScroll: true }); } }
      scenes.hero && scenes.hero.kick();
    }
  }

  /* ---------------------------------------------------------- projects filter */
  const chips = d.querySelectorAll("[data-filter]");
  if (chips.length) {
    const cards = d.querySelectorAll(".pc[data-ent]");
    const count = d.querySelector("[data-count] .num");
    chips.forEach(c => c.addEventListener("click", () => {
      const f = c.dataset.filter; let n = 0;
      chips.forEach(x => { const on = x === c; x.classList.toggle("is-on", on); x.setAttribute("aria-pressed", on); });
      cards.forEach(card => { const show = f === "*" || card.dataset.ent === f; card.hidden = !show; if (show) n++; });
      if (count) count.textContent = n;
    }));
  }

  /* ---------------------------------------------------------- contact: real mailto, no fake success */
  const form = d.querySelector("[data-mailform]");
  if (form) {
    const status = form.querySelector("[data-status]");
    form.addEventListener("submit", e => {
      e.preventDefault();
      let ok = true, firstBad = null;
      form.querySelectorAll("[required]").forEach(f => {
        const bad = !f.value.trim(); const err = d.getElementById(f.id + "-e");
        f.setAttribute("aria-invalid", bad ? "true" : "false");
        if (err) { err.hidden = !bad; err.textContent = bad ? form.dataset.req : ""; if (bad) f.setAttribute("aria-describedby", err.id); }
        if (bad) { ok = false; firstBad = firstBad || f; }
      });
      if (!ok) { firstBad.focus(); return; }
      const v = n => (form.elements[n] && form.elements[n].value || "").trim();
      const labels = [...form.querySelectorAll("label")].reduce((m, l) => (m[l.htmlFor] = l.textContent.replace(/\s*\(.*\)$/, ""), m), {});
      const lines = [[labels["f-name"], v("name")], [labels["f-org"], v("organisation")], [labels["f-reply"], v("reply")]].filter(x => x[1]).map(x => `${x[0]}: ${x[1]}`);
      const body = `${v("message")}\n\n${lines.join("\n")}`;
      const href = `mailto:${form.dataset.to}?subject=${encodeURIComponent(v("subject") + " — " + v("name"))}&body=${encodeURIComponent(body)}`;
      status.hidden = false;
      location.href = href;
    });
  }
  const copyBtn = d.querySelector("[data-copy]");
  if (copyBtn) copyBtn.addEventListener("click", async () => {
    const t = copyBtn.dataset.copy, label = copyBtn.textContent;
    try { await navigator.clipboard.writeText(t); copyBtn.textContent = copyBtn.dataset.copied; setTimeout(() => copyBtn.textContent = label, 2200); }
    catch (e) { prompt("", t); }
  });

  /* ---------------------------------------------------------- bfcache */
  addEventListener("pageshow", e => { if (e.persisted) { headState(); Object.values(scenes).forEach(c => c.kick()); } });
})();
