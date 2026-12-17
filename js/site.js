/* Majal Al-Bena — site behaviour. No framework, no WebGL. Content and links work without this file. */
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
  const saveData = !!(navigator.connection && navigator.connection.saveData);

  /* ---------------------------------------------------------- header */
  const head = d.querySelector("[data-head]");
  const cine = d.querySelector("[data-cine]");
  function headState() { head && head.classList.toggle("is-solid", scrollY > (cine ? 40 : 30)); }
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

  /* ---------------------------------------------------------- background loops (muted, inline, never with sound)
     - no source is attached until the frame is near the viewport, and never with reduced motion or Save-Data
     - autoplay refusal leaves the poster and a working play button
     - paused off screen and in hidden tabs; a user pause is respected until the user presses play */
  const loops = [...d.querySelectorAll("video[data-loop]")].map(v => {
    const box = v.closest("figure"), btn = box && box.querySelector("[data-pp]");
    return { v, box, btn, user: null, seen: false, ok: true };
  });
  function setBtn(L, playing) {
    if (!L.btn) return;
    L.btn.setAttribute("aria-pressed", playing ? "true" : "false");
    L.btn.querySelector(".pp-l").textContent = playing ? L.btn.dataset.lPause : L.btn.dataset.lPlay;
    L.box.classList.toggle("is-playing", playing);
  }
  function attach(L) {
    if (L.v.src) return;
    const big = (L.box.getBoundingClientRect().width * (devicePixelRatio || 1)) > 1100;
    const h264 = L.v.canPlayType('video/mp4; codecs="avc1.640028"'), vp9 = L.v.canPlayType('video/webm; codecs="vp9"');
    L.v.src = (big ? L.v.dataset.srcL : L.v.dataset.srcS) + (h264 || !vp9 ? ".mp4" : ".webm");
  }
  function tryPlay(L) {
    if (!L.ok) return;
    attach(L);
    const p = L.v.play();
    if (p && p.catch) p.catch(() => setBtn(L, false));
  }
  const autoOK = () => !mqReduce.matches && !saveData;
  loops.forEach(L => {
    L.v.addEventListener("playing", () => setBtn(L, true));
    L.v.addEventListener("pause", () => setBtn(L, false));
    L.v.addEventListener("error", () => { L.ok = false; setBtn(L, false); L.box.classList.add("media-failed"); if (L.btn) L.btn.hidden = true; });
    if (L.btn) L.btn.addEventListener("click", () => {
      if (L.v.paused) { L.user = "play"; tryPlay(L); } else { L.user = "pause"; L.v.pause(); }
    });
  });
  if (loops.length && "IntersectionObserver" in window) {
    const vio = new IntersectionObserver(es => es.forEach(en => {
      const L = loops.find(x => x.box === en.target); if (!L) return;
      L.seen = en.isIntersecting;
      if (en.isIntersecting) { if (L.user === "play" || (L.user === null && autoOK())) tryPlay(L); }
      else if (!L.v.paused) L.v.pause();
    }), { rootMargin: "120px 0px", threshold: 0.01 });
    loops.forEach(L => vio.observe(L.box));
    d.addEventListener("visibilitychange", () => loops.forEach(L => {
      if (d.hidden) { if (!L.v.paused) L.v.pause(); }
      else if (L.seen && (L.user === "play" || (L.user === null && autoOK()))) tryPlay(L);
    }));
    mqReduce.addEventListener("change", m => { if (m.matches) loops.forEach(L => { if (L.user !== "play") L.v.pause(); }); });
  }

  /* ---------------------------------------------------------- opening scene: the film frame becomes the project card
     Scroll-linked only (no wheel capture). Desktop with motion allowed; everything is in normal flow otherwise. */
  let cineCtl = null;
  if (cine) cineCtl = initCine(cine);
  function initCine(root) {
    const frame = root.querySelector("[data-cine-frame]"), copy = root.querySelector("[data-cine-copy]"), cap = root.querySelector("[data-cine-cap]");
    let on = false, raf = 0, base = null, cur = 0;
    function measure() {
      frame.style.transform = ""; const r = frame.getBoundingClientRect(), top = r.top - root.getBoundingClientRect().top;
      const vw = html.clientWidth, vh = innerHeight, headH = (head && head.offsetHeight) || 84;
      const gut = clamp(vw * 0.045, 20, 64); // same as --gut in the CSS
      const s = clamp(vw >= 1300 ? 0.56 : 0.5, 0.4, 0.6);
      const w = r.width * s, h = r.height * s;
      const tx = rtl ? gut : vw - gut - w;
      const ty = headH + Math.max(24, (vh - headH - h) / 2);
      base = { x: r.left, y: top, s, dx: tx - r.left, dy: ty - top };
    }
    function progress() {
      const r = root.getBoundingClientRect(), span = r.height - innerHeight;
      return span > 4 ? clamp(-r.top / span, 0, 1) : 0;
    }
    function render() {
      raf = 0; if (!on) return;
      const p = progress();
      const t = ease(clamp((p - 0.08) / 0.62, 0, 1));
      cur = t;
      const sc = 1 - (1 - base.s) * t;
      frame.style.transform = `translate3d(${base.dx * t}px, ${base.dy * t}px, 0) scale(${sc})`;
      const co = clamp(1 - t * 2.2, 0, 1);
      copy.style.opacity = co; copy.style.transform = `translate3d(0, ${-t * 60}px, 0)`;
      copy.style.pointerEvents = co < 0.3 ? "none" : "";
      const ci = clamp((t - 0.78) / 0.22, 0, 1);
      cap.style.opacity = ci; cap.style.transform = `translate3d(0, ${(1 - ci) * 36}px, 0)`;
      cap.style.pointerEvents = ci < 0.5 ? "none" : "";
      root.classList.toggle("is-card", t > 0.98);
    }
    const kick = () => { if (on && !raf) raf = requestAnimationFrame(render); };
    function enable() {
      const want = mqWide.matches && !mqReduce.matches;
      if (want === on) { if (on) { measure(); kick(); } return; }
      on = want; root.classList.toggle("is-scrolly", on);
      if (on) { measure(); kick(); }
      else { cancelAnimationFrame(raf); raf = 0; [frame, copy, cap].forEach(el => { el.style.transform = ""; el.style.opacity = ""; el.style.pointerEvents = ""; }); }
    }
    // keyboard users reach the caption: bring the card fully into view when focus enters it
    cap.addEventListener("focusin", () => {
      if (!on || cur > 0.98) return;
      const r = root.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + (r.height - innerHeight), behavior: "instant" });
    });
    copy.addEventListener("focusin", () => { if (on && cur > 0.3) scrollTo({ top: scrollY + root.getBoundingClientRect().top, behavior: "instant" }); });
    addEventListener("scroll", kick, { passive: true });
    addEventListener("resize", () => { if (on) { measure(); kick(); } else enable(); });
    mqWide.addEventListener("change", enable); mqReduce.addEventListener("change", enable);
    enable();
    return { kick, enable };
  }

  /* ---------------------------------------------------------- second scene: the Najran window opens as it arrives */
  const reelFrame = d.querySelector("[data-reel-frame]");
  if (reelFrame) {
    let raf = 0;
    const live = () => !mqReduce.matches;
    const render = () => {
      raf = 0;
      if (!live()) { reelFrame.style.removeProperty("--r"); return; }
      const r = reelFrame.getBoundingClientRect(), vh = innerHeight;
      const t = clamp((vh - r.top) / (vh * 0.85), 0, 1);
      reelFrame.style.setProperty("--r", (1 - ease(t)).toFixed(4));
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(render); };
    reelFrame.classList.add("is-live");
    addEventListener("scroll", kick, { passive: true }); addEventListener("resize", kick);
    mqReduce.addEventListener("change", kick); render();
  }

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
      loops.forEach(L => { if (!L.v.paused) { L.v.pause(); L.resume = true; } });
      dlg.showModal();
      const p = v.play(); if (p && p.catch) p.catch(() => {});
      v.focus({ preventScroll: true });
    });
    const close = () => { if (dlg.open) dlg.close(); };
    dlg.querySelector("[data-film-close]").addEventListener("click", close);
    dlg.addEventListener("click", e => { if (e.target === dlg) close(); });
    dlg.addEventListener("close", () => {
      v.pause(); v.removeAttribute("src"); v.load();
      loops.forEach(L => { if (L.resume) { L.resume = false; if (L.seen) tryPlay(L); } });
      if (opener) opener.focus();
    });
  }

  /* ---------------------------------------------------------- intro (home, once per session) */
  const intro = d.querySelector("[data-intro]");
  if (intro && !intro.hidden) runIntro(); else cineIn();
  function cineIn() { if (cine) requestAnimationFrame(() => cine.classList.add("is-in")); }

  function runIntro() {
    const svg = intro.querySelector("svg");
    const wrap = intro.querySelector("[data-intro-logo]"), tilt = intro.querySelector("[data-intro-tilt]");
    const dim = svg.querySelector(".mk-dim"), lit = svg.querySelector(".mk-lit");
    const rise = svg.querySelector(".mk-rise-r"), word = svg.querySelector(".mk-word"), shine = svg.querySelector(".mk-sheen");
    const skip = intro.querySelector("[data-intro-skip]");
    const brand = d.querySelector(".brand img");
    const anims = []; let ended = false, handing = false;
    const canAnimate = typeof Element.prototype.animate === "function";
    const A = (el, kf, o) => { if (!canAnimate || !el) return null; const a = el.animate(kf, Object.assign({ fill: "both", easing: "cubic-bezier(.2,.7,.1,1)" }, o)); anims.push(a); return a; };
    try { sessionStorage.setItem("mb-intro", "1"); } catch (e) { /* private mode: the intro may repeat, still capped */ }
    if (canAnimate) {
      rise.setAttribute("transform", "");
      lit.setAttribute("mask", "url(#mk-rise)");
      A(dim, [{ opacity: 0 }, { opacity: 0.24 }], { duration: 300 });
      A(rise, [{ transform: "translateY(150px)" }, { transform: "translateY(-95px)" }], { delay: 250, duration: 780, easing: "cubic-bezier(.45,0,.2,1)" });
      A(word, [{ opacity: 0, clipPath: "inset(0 50% 0 50%)" }, { opacity: 1, clipPath: "inset(0 0% 0 0%)" }], { delay: 880, duration: 480 });
      A(shine, [{ opacity: 0, transform: "translateX(0px)" }, { opacity: 1, offset: 0.35 }, { opacity: 0, transform: "translateX(140px)" }], { delay: 920, duration: 620, easing: "ease-in-out" });
    }
    // light pointer response while the logo is on screen: a few degrees of tilt and a moving highlight
    let tx = 0, ty = 0, mx = 0, my = 0, traf = 0;
    const onMove = e => { tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1; if (!traf) traf = requestAnimationFrame(tiltTick); };
    function tiltTick() {
      traf = 0; mx = lerp(mx, tx, 0.12); my = lerp(my, ty, 0.12);
      tilt.style.transform = `perspective(900px) rotateY(${mx * 6}deg) rotateX(${-my * 5}deg)`;
      tilt.style.setProperty("--gx", `${50 + mx * 40}%`); tilt.style.setProperty("--gy", `${50 + my * 40}%`);
      if (Math.abs(mx - tx) > 0.002 || Math.abs(my - ty) > 0.002) traf = requestAnimationFrame(tiltTick);
    }
    if (mqFine.matches) { addEventListener("pointermove", onMove, { passive: true }); tilt.classList.add("is-live"); }

    const tHand = setTimeout(handoff, canAnimate ? 1500 : 300);
    const tCap = setTimeout(end, 3000); // hard cap, whatever happens
    skip.addEventListener("click", () => finishNow());
    const onKey = e => { if (e.key === "Escape") finishNow(); };
    addEventListener("keydown", onKey);
    skip.focus({ preventScroll: true });

    function finishNow() { anims.forEach(a => { try { a.finish(); } catch (e) {} }); handoff(true); }
    function handoff(fast) {
      if (handing) return; handing = true; clearTimeout(tHand);
      removeEventListener("pointermove", onMove); tilt.style.transform = "";
      lit.removeAttribute("mask");
      cineIn();
      if (!canAnimate || !brand || mqReduce.matches) return end();
      const a = wrap.getBoundingClientRect(), b = brand.getBoundingClientRect();
      if (!a.width || !b.width) return end();
      const s = b.width / a.width, dx = b.left - a.left, dy = b.top - a.top;
      const dur = fast === true ? 360 : 620;
      const m = wrap.animate([{ transform: "translate(0,0) scale(1)" }, { transform: `translate(${dx}px,${dy}px) scale(${s})` }],
        { duration: dur, easing: "cubic-bezier(.65,0,.35,1)", fill: "forwards" });
      intro.animate([{ backgroundColor: "rgba(27,33,23,1)" }, { backgroundColor: "rgba(27,33,23,0)" }], { duration: dur, easing: "ease-in", fill: "forwards" });
      skip.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: "forwards" });
      intro.style.pointerEvents = "none";
      m.finished.then(end, end);
    }
    function end() {
      if (ended) return; ended = true; clearTimeout(tCap); clearTimeout(tHand);
      removeEventListener("keydown", onKey); removeEventListener("pointermove", onMove);
      const hadFocus = d.activeElement === skip;
      html.classList.remove("intro-on");
      intro.remove(); cineIn();
      if (hadFocus) { const m = d.getElementById("main"); if (m) { m.setAttribute("tabindex", "-1"); m.focus({ preventScroll: true }); } }
      cineCtl && cineCtl.enable();
    }
  }

  /* ---------------------------------------------------------- featured projects (home) */
  const rows = d.querySelectorAll("[data-fp]");
  const frames = d.querySelectorAll("[data-fp-frame]");
  if (rows.length) {
    let cur = 0;
    const show = i => {
      if (i === cur) return;
      frames.forEach(f => f.classList.remove("was-on"));
      frames[cur].classList.add("was-on"); frames[cur].classList.remove("is-on");
      rows[cur].classList.remove("is-on");
      cur = i; frames[i].classList.add("is-on"); rows[i].classList.add("is-on");
    };
    rows[0].classList.add("is-on");
    rows.forEach(r => {
      const i = +r.dataset.fp;
      r.addEventListener("pointerenter", () => show(i));
      r.addEventListener("focus", () => show(i));
    });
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
  addEventListener("pageshow", e => { if (e.persisted) { headState(); cineCtl && cineCtl.enable(); } });
})();
