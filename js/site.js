/* Majal Al-Bena — site behaviour. No framework, no WebGL, no 3D: the home scene is flat image layers.
   Content, links and the finished building work without this file. */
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
  html.classList.add("fx"); // effects may hide text only once this file runs (no JS: everything visible)

  /* ---------------------------------------------------------- header */
  const head = d.querySelector("[data-head]");
  const bld = d.querySelector("[data-bld]");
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

  /* ---------------------------------------------------------- opening scene: the building is built with the scroll
     Flat layers (generated stills) moved with transform / opacity / masks. Scroll-linked only, no wheel capture;
     the copy and buttons never move while being read. Reduced motion: the finished building, static. */
  let bldCtl = null;
  if (bld) bldCtl = initBld(bld);
  function initBld(root) {
    const gear = root.querySelector("[data-bld-gear]");
    const layers = [...root.querySelectorAll(".bl[data-depth]")].map(el => ({ el, d: +el.dataset.depth }));
    const steps = [...root.querySelectorAll("[data-bld-steps] li")], bar = root.querySelector("[data-bld-bar]");
    const dir = rtl ? 1 : -1; // the scene is mirrored in English
    const seg = (p, a, b) => clamp((p - a) / (b - a), 0, 1);
    const sm = t => t * t * (3 - 2 * t);
    let on = false, raf = 0, seen = true, step = -1;
    let tx = 0, ty = 0, mx = 0, my = 0, pmx = 0, sw = 0, swv = 0;
    const st = root.style;
    // a layer that fails to load is hidden instead of showing a broken-image box; the copy is unaffected
    root.querySelectorAll(".bld-scene img").forEach(im => {
      const hide = () => { im.style.visibility = "hidden"; };
      if (im.complete && im.naturalWidth === 0 && im.currentSrc) hide(); else im.addEventListener("error", hide);
    });
    function progress() {
      const r = root.getBoundingClientRect(), span = r.height - innerHeight;
      return span > 4 ? clamp(-r.top / span, 0, 1) : 0;
    }
    function frame() {
      raf = 0; if (!on) return;
      const p = progress();
      // A 0-15%: base and first columns · B 15-46%: the frame rises floor by floor · C 46-80%: the envelope, zone by zone · D: settle
      let s;
      if (p < 0.15) s = lerp(0.2, 0.26, sm(p / 0.15));   // base slab and the first column stubs are there from the start
      else if (p < 0.30) s = lerp(0.26, 0.47, sm(seg(p, 0.15, 0.30)));
      else if (p < 0.34) s = 0.47;
      else s = lerp(0.47, 1, sm(seg(p, 0.34, 0.46)));
      const z1 = sm(seg(p, 0.46, 0.62)), z2 = sm(seg(p, 0.55, 0.71)), z3 = sm(seg(p, 0.63, 0.80));
      const k = lerp(0.22, 1, sm(seg(p, 0.12, 0.42)) * (1 - sm(seg(p, 0.62, 0.86))));  // hook down, then back up
      st.setProperty("--s", s.toFixed(4));
      st.setProperty("--z1", z1.toFixed(4)); st.setProperty("--z2", z2.toFixed(4)); st.setProperty("--z3", z3.toFixed(4));
      st.setProperty("--so", (1 - sm(seg(p, 0.76, 0.82))).toFixed(3));
      st.setProperty("--go", (0.2 * (1 - sm(seg(p, 0.40, 0.70)))).toFixed(3));  // faint target image of the finished building
      st.setProperty("--co", lerp(1, 0.5, sm(seg(p, 0.84, 1))).toFixed(3));
      st.setProperty("--iv", sm(seg(p, 0.86, 1)).toFixed(4));
      gear.style.setProperty("--k", k.toFixed(4));
      root.classList.toggle("is-built", p > 0.815);
      root.classList.toggle("is-ground", p > 0.93);
      const i = p < 0.15 ? 0 : p < 0.46 ? 1 : p < 0.8 ? 2 : 3;
      if (i !== step) { step = i; steps.forEach((li, n) => li.classList.toggle("is-on", n <= i)); }
      bar.style.setProperty("--p", p.toFixed(4));
      // pointer depth (fine pointers) and a damped swing of the hook from that movement
      mx = lerp(mx, tx, 0.08); my = lerp(my, ty, 0.08);
      const vx = mx - pmx; pmx = mx;
      swv += -0.035 * sw - 0.09 * swv - vx * 9 * dir;
      sw = clamp(sw + swv, -3, 3);
      layers.forEach(L => { L.el.style.transform = `translate3d(${(mx * L.d * dir).toFixed(2)}px,${(my * L.d * 0.6).toFixed(2)}px,0)`; });
      gear.style.setProperty("--sw", sw.toFixed(3) + "deg");
      if (Math.abs(mx - tx) > 0.002 || Math.abs(my - ty) > 0.002 || Math.abs(swv) > 0.002 || Math.abs(sw) > 0.01) kick();
    }
    const kick = () => { if (on && seen && !raf) raf = requestAnimationFrame(frame); };
    const onMove = e => { if (e.pointerType !== "mouse") return; tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1; kick(); };
    function enable() {
      const want = !mqReduce.matches;
      if (want === on) { kick(); return; }
      on = want; root.classList.toggle("is-live", on);
      if (on) kick();
      else {
        cancelAnimationFrame(raf); raf = 0;
        ["--s", "--z1", "--z2", "--z3", "--so", "--co", "--go", "--iv"].forEach(v => st.removeProperty(v));
        gear.style.removeProperty("--k"); gear.style.removeProperty("--sw");
        layers.forEach(L => L.el.style.transform = "");
        root.classList.remove("is-built", "is-ground");
      }
    }
    if ("IntersectionObserver" in window) new IntersectionObserver(es => { seen = es[0].isIntersecting; kick(); }).observe(root);
    addEventListener("scroll", kick, { passive: true });
    addEventListener("resize", kick);
    if (mqFine.matches) addEventListener("pointermove", onMove, { passive: true });
    mqReduce.addEventListener("change", enable);
    enable();
    return { kick, enable };
  }

  /* ---------------------------------------------------------- brand pointer: the original Majal symbol
     Mouse / fine pointers only. The system pointer is hidden only after the symbol has loaded and the mouse has moved,
     and only where the page's own cursor would be "none" (links, buttons, the scene); text, fields and the player keep
     the system cursor. The element follows the exact pointer position (no lag) and never takes clicks. */
  (function initCursor() {
    if (!mqFine.matches || matchMedia("(forced-colors: active)").matches) return;
    const brandImg = d.querySelector(".brand img"); if (!brandImg) return;
    const el = d.createElement("div"); el.className = "cur"; el.setAttribute("aria-hidden", "true");
    const im = new Image(); im.alt = ""; im.width = 26; im.height = 31;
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
    const svg = intro.querySelector("svg");
    const wrap = intro.querySelector("[data-intro-logo]"), tilt = intro.querySelector("[data-intro-tilt]");
    const dim = svg.querySelector(".mk-dim"), lit = svg.querySelector(".mk-lit");
    const rise = svg.querySelector(".mk-rise-r"), word = svg.querySelector(".mk-word"), shine = svg.querySelector(".mk-sheen");
    const skip = intro.querySelector("[data-intro-skip]");
    const brand = d.querySelector(".brand img");
    const anims = []; let ended = false, handing = false;
    const canAnimate = typeof Element.prototype.animate === "function";
    const A = (el, kf, o) => { if (!canAnimate || !el) return null; const a = el.animate(kf, Object.assign({ fill: "both", easing: "cubic-bezier(.2,.7,.1,1)" }, o)); anims.push(a); return a; };
    try { sessionStorage.setItem("mb-intro-v3", "1"); } catch (e) { /* private mode: the intro may repeat, still capped */ }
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

    const tHand = setTimeout(handoff, canAnimate ? 1750 : 300);
    const tCap = setTimeout(end, 3200); // hard cap, whatever happens
    skip.addEventListener("click", () => finishNow());
    const onKey = e => { if (e.key === "Escape") finishNow(); };
    addEventListener("keydown", onKey);
    skip.focus({ preventScroll: true });

    function finishNow() { anims.forEach(a => { try { a.finish(); } catch (e) {} }); handoff(true); }
    function handoff(fast) {
      if (handing) return; handing = true; clearTimeout(tHand);
      removeEventListener("pointermove", onMove); tilt.style.transform = "";
      lit.removeAttribute("mask");
      sceneIn();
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
      intro.remove(); sceneIn();
      if (hadFocus) { const m = d.getElementById("main"); if (m) { m.setAttribute("tabindex", "-1"); m.focus({ preventScroll: true }); } }
      bldCtl && bldCtl.kick();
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
  addEventListener("pageshow", e => { if (e.persisted) { headState(); bldCtl && bldCtl.kick(); } });
})();
