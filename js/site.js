/* Majal Al-Bena — site behaviour. No framework, no WebGL. Content works without this file. */
(() => {
  "use strict";
  const d = document, html = d.documentElement;
  const mqReduce = matchMedia("(prefers-reduced-motion: reduce)");
  const mqFine = matchMedia("(hover: hover) and (pointer: fine)");
  const rtl = html.dir === "rtl";
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = t => 1 - Math.pow(1 - t, 3);

  /* ---------------------------------------------------------- header */
  const head = d.querySelector("[data-head]");
  const hero = d.querySelector("[data-hero]");
  function headState() {
    const lim = hero ? Math.max(80, innerHeight * 0.55) : 30;
    head && head.classList.toggle("is-solid", scrollY > lim);
  }
  addEventListener("scroll", headState, { passive: true });
  headState();

  /* ---------------------------------------------------------- menu */
  const panel = d.querySelector("[data-menu]");
  const openBtn = d.querySelector("[data-menu-open]");
  const closeBtn = d.querySelector("[data-menu-close]");
  function focusables() { return [...panel.querySelectorAll("a[href],button")]; }
  function openMenu() {
    panel.hidden = false; openBtn.setAttribute("aria-expanded", "true");
    d.body.style.overflow = "hidden"; focusables()[0].focus();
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
        const f = focusables(), first = f[0], last = f[f.length - 1];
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

  /* ---------------------------------------------------------- hero scene */
  let heroScene = null;
  if (hero) heroScene = initHero(hero);
  function heroIn() { if (hero) requestAnimationFrame(() => hero.classList.add("is-in")); }

  function initHero(root) {
    const stage = root.querySelector("[data-stage]");
    const crane = stage.querySelector(".ly-crane");
    const elBox = stage.querySelector("[data-el]");
    const fg = stage.querySelector(".ly-fg");
    const img = elBox.querySelector(".el-f");
    const sheen = elBox.querySelector(".el-sheen");
    const N = +img.dataset.frames, C = +img.dataset.center, base = img.dataset.frameBase;
    const STEP = 5; // degrees between rendered frames
    const flip = rtl ? 1 : -1; // the stage is mirrored in LTR
    let size = "1280";
    const loaded = new Map();
    let mx = 0, my = 0, tx = 0, ty = 0, ang = 0, prog = 0, frame = C, t0 = performance.now();
    let raf = 0, visible = true, stageW = 1, interactive = false;

    function pickSize() { size = stage.getBoundingClientRect().width * (devicePixelRatio || 1) > 1700 ? "2560" : "1280"; stageW = stage.offsetWidth; }
    pickSize();
    function url(i) { return `${base}${String(i).padStart(2, "0")}-${size}.webp`; }
    function preload() {
      // only for fine pointers: touch devices keep the single centre frame
      for (let k = 1; k <= N / 2; k++) for (const i of [C - k, C + k]) {
        if (i < 0 || i >= N || loaded.has(i + size)) continue;
        const im = new Image(); im.decoding = "async"; im.src = url(i);
        (im.decode ? im.decode() : Promise.resolve()).then(() => loaded.set(i + size, true)).catch(() => {});
      }
    }
    function setFrame(i) {
      if (i === frame) return;
      if (!loaded.get(i + size)) return; // never show a frame that is not ready; keep the last good one
      frame = i; const u = url(i);
      img.src = u; img.removeAttribute("srcset");
      sheen.style.setProperty("--mask", `url(${u})`);
    }
    function onMove(e) { tx = clamp((e.clientX / innerWidth) * 2 - 1, -1, 1); ty = clamp((e.clientY / innerHeight) * 2 - 1, -1, 1); kick(); }
    function onLeave() { tx = 0; ty = 0; kick(); }
    function progress() {
      const r = root.getBoundingClientRect(); const span = r.height - innerHeight;
      return span > 4 ? clamp(-r.top / span, 0, 1) : 0;
    }
    function tick(now) {
      raf = 0;
      if (!visible || d.hidden) return;
      const reduce = mqReduce.matches;
      mx = lerp(mx, interactive ? tx : 0, 0.07); my = lerp(my, interactive ? ty : 0, 0.07);
      const p = reduce ? 0 : easeOut(progress()); prog = lerp(prog, p, 0.18);
      const settle = 1 - prog;
      const sway = reduce ? 0 : Math.sin((now - t0) / 1900) * 3.2 * settle;
      const target = reduce ? 0 : (mx * 26 * flip) * settle + sway;
      ang = lerp(ang, target, 0.09);
      setFrame(clamp(Math.round(C + ang / STEP), 0, N - 1));
      const u = stageW / 100;
      const k = reduce ? 0 : 1;
      crane.style.transform = `translate3d(${(-mx * 0.6 * flip) * u * k}px, ${(-my * 0.35) * u * k}px, 0)`;
      elBox.style.transform = `translate3d(${(mx * 0.9 * flip) * u * k}px, ${((my * 0.5) + (prog * 2.2) - 1.6 + Math.sin((now - t0) / 2600) * 0.25 * settle) * u * k}px, 0)`;
      if (fg) fg.style.transform = `translate3d(${(mx * 2.2 * flip) * u * k}px, ${((my * 1.2) - prog * 4) * u * k}px, 0)`;
      sheen.style.setProperty("--sx", `${50 + mx * 34 * flip}%`);
      const moving = Math.abs(mx - tx * interactive) > 0.002 || Math.abs(ang - target) > 0.05 || Math.abs(prog - p) > 0.001 || settle > 0.02;
      if (moving && !reduce) raf = requestAnimationFrame(tick);
    }
    function kick() { if (!raf && visible && !d.hidden) raf = requestAnimationFrame(tick); }

    const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) kick(); else { cancelAnimationFrame(raf); raf = 0; } });
    io.observe(root);
    const onScroll = () => kick();
    const onVis = () => { if (!d.hidden) kick(); };
    const onResize = () => { pickSize(); kick(); };
    function enable() {
      interactive = mqFine.matches && !mqReduce.matches;
      if (interactive) {
        addEventListener("pointermove", onMove, { passive: true });
        d.documentElement.addEventListener("pointerleave", onLeave);
        const go = () => preload();
        "requestIdleCallback" in window ? requestIdleCallback(go, { timeout: 2500 }) : setTimeout(go, 1200);
        root.classList.add("is-live");
      }
      kick();
    }
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onResize);
    d.addEventListener("visibilitychange", onVis);
    mqReduce.addEventListener("change", () => { stop(); enable(); });
    img.addEventListener("error", () => { if (frame !== C) { frame = C; img.src = url(C); } }); // a missing frame falls back to the centre
    loaded.set(C + "1280", true); loaded.set(C + "2560", true);
    function stop() {
      cancelAnimationFrame(raf); raf = 0;
      removeEventListener("pointermove", onMove);
      d.documentElement.removeEventListener("pointerleave", onLeave);
    }
    function destroy() {
      stop(); io.disconnect();
      removeEventListener("scroll", onScroll); removeEventListener("resize", onResize);
      d.removeEventListener("visibilitychange", onVis);
    }
    if (d.readyState === "complete") enable(); else addEventListener("load", enable, { once: true });
    return { destroy, kick };
  }

  /* ---------------------------------------------------------- intro (home, once per session) */
  const intro = d.querySelector("[data-intro]");
  if (intro && !intro.hidden) runIntro(); else heroIn();

  function runIntro() {
    const svg = intro.querySelector("svg");
    const wrap = intro.querySelector("[data-intro-logo]");
    const dim = svg.querySelector(".mk-dim"), lit = svg.querySelector(".mk-lit");
    const rise = svg.querySelector(".mk-rise-r"), word = svg.querySelector(".mk-word"), shine = svg.querySelector(".mk-sheen");
    const skip = intro.querySelector("[data-intro-skip]");
    const brand = d.querySelector(".brand img");
    const anims = []; let ended = false, handing = false;
    const canAnimate = typeof Element.prototype.animate === "function";
    const A = (el, kf, o) => { if (!canAnimate || !el) return null; const a = el.animate(kf, Object.assign({ fill: "both", easing: "cubic-bezier(.2,.7,.1,1)" }, o)); anims.push(a); return a; };
    try { sessionStorage.setItem("mb-intro", "1"); } catch (e) { /* private mode: intro may repeat, still capped */ }
    if (canAnimate) {
      rise.setAttribute("transform", "");
      lit.setAttribute("mask", "url(#mk-rise)");
      A(dim, [{ opacity: 0 }, { opacity: 0.24 }], { duration: 380 });
      A(rise, [{ transform: "translateY(150px)" }, { transform: "translateY(-95px)" }], { delay: 380, duration: 920, easing: "cubic-bezier(.45,0,.2,1)" });
      A(word, [{ opacity: 0, clipPath: "inset(0 50% 0 50%)" }, { opacity: 1, clipPath: "inset(0 0% 0 0%)" }], { delay: 1200, duration: 600 });
      A(shine, [{ opacity: 0, transform: "translateX(0px)" }, { opacity: 1, offset: 0.35 }, { opacity: 0, transform: "translateX(140px)" }], { delay: 1250, duration: 750, easing: "ease-in-out" });
    }
    const tHand = setTimeout(handoff, canAnimate ? 1800 : 300);
    const tCap = setTimeout(end, 3400); // hard cap, whatever happens
    skip.addEventListener("click", () => { finishNow(); });
    const onKey = e => { if (e.key === "Escape") finishNow(); };
    addEventListener("keydown", onKey);
    skip.focus({ preventScroll: true });

    function finishNow() { anims.forEach(a => { try { a.finish(); } catch (e) {} }); handoff(true); }
    function handoff(fast) {
      if (handing) return; handing = true; clearTimeout(tHand);
      lit.removeAttribute("mask");
      heroIn();
      if (!canAnimate || !brand || mqReduce.matches) return end();
      const a = wrap.getBoundingClientRect(), b = brand.getBoundingClientRect();
      if (!a.width || !b.width) return end();
      const s = b.width / a.width, dx = b.left - a.left, dy = b.top - a.top;
      const dur = fast === true ? 380 : 700;
      const m = wrap.animate([{ transform: "translate(0,0) scale(1)" }, { transform: `translate(${dx}px,${dy}px) scale(${s})` }],
        { duration: dur, easing: "cubic-bezier(.65,0,.35,1)", fill: "forwards" });
      intro.animate([{ backgroundColor: "rgba(27,33,23,1)" }, { backgroundColor: "rgba(27,33,23,0)" }], { duration: dur, easing: "ease-in", fill: "forwards" });
      skip.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: "forwards" });
      intro.style.pointerEvents = "none";
      m.finished.then(end, end);
    }
    function end() {
      if (ended) return; ended = true; clearTimeout(tCap); clearTimeout(tHand);
      removeEventListener("keydown", onKey);
      html.classList.remove("intro-on");
      intro.remove(); heroIn();
      const target = d.getElementById("main"); if (d.activeElement === skip || d.activeElement === d.body) target && target.focus && target.setAttribute("tabindex", "-1");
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
  addEventListener("pageshow", e => { if (e.persisted) { headState(); heroScene && heroScene.kick(); } });
  addEventListener("pagehide", e => { if (!e.persisted && heroScene) heroScene.destroy(); });
})();
