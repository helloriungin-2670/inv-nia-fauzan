'use strict';

(() => {
  const main = document.querySelector('#invitation') || document.querySelector('main');
  if (!main || !('IntersectionObserver' in window)) return;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const EXCLUDE_ANCESTOR =
    '[data-no-scroll-reveal], #keepsake-scene, nav, dialog, .cover, #cover, #toast, .music-toggle, #music-toggle, #rsvp-success';
  const ATOMIC_SELECTOR = 'button, a, .gallery-photo, .countdown > div';
  const TARGET_SELECTOR = [
    ATOMIC_SELECTOR,
    'img',
    'svg',
    'h1',
    'h2',
    'h3',
    'h4',
    'p',
    'blockquote',
    'figcaption',
    'label',
    'fieldset',
    'input',
    'select',
    'textarea',
    '.fine-rule',
    '.flourish',
  ].join(', ');
  const ASSET_SELECTOR = 'img, svg, .gallery-photo';

  let observer = null;
  let items = [];
  const timers = new Set();

  function splitPopUnits(el) {
    if (el.dataset.popReady) return Number(el.dataset.animTotalMs || 1850);
    el.dataset.popReady = '1';
    const units = [];
    const walk = node => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === 3) {
          const text = child.nodeValue || '';
          if (!text) continue;
          const frag = document.createDocumentFragment();
          for (const token of text.split(/(\s+)/)) {
            if (!token) continue;
            if (/^\s+$/.test(token)) {
              frag.appendChild(document.createTextNode(token));
            } else {
              const span = document.createElement('span');
              span.className = 'anim-unit';
              span.textContent = token;
              frag.appendChild(span);
              units.push(span);
            }
          }
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1 && child.tagName !== 'BR') {
          walk(child);
        }
      }
    };
    walk(el);
    if (!units.length) return 0;

    const totalBudgetMs = Number(el.dataset.animDur || 1850);
    const n = units.length;
    const baseStagger = 110;
    const baseDur = 760;
    const rawDelays = units.map((_, i) => i * (baseStagger * (1 - 0.1 * Math.min(1, i / 200))));
    const rawTotal = (rawDelays[n - 1] || 0) + baseDur;
    const fitScale = rawTotal > totalBudgetMs ? totalBudgetMs / rawTotal : 1;
    const unitDur = Math.max(420, Math.round(baseDur * fitScale));

    units.forEach((span, i) => {
      const d = Math.round(rawDelays[i] * fitScale);
      span.style.setProperty('--unit-delay', `${d}ms`);
      span.style.setProperty('--unit-dur', `${unitDur}ms`);
    });

    const finishMs = Math.round((rawDelays[n - 1] || 0) * fitScale) + unitDur;
    el.dataset.animTotalMs = String(finishMs);
    return finishMs;
  }

  function clearTimers() {
    timers.forEach(id => clearTimeout(id));
    timers.clear();
  }

  function scheduleDone(el, delayMs) {
    const animMs = Number(el.dataset.animTotalMs || 860);
    const id = setTimeout(() => {
      timers.delete(id);
      if (el.dataset.sr === 'in') el.dataset.sr = 'done';
    }, delayMs + animMs + 140);
    timers.add(id);
  }

  function revealBatch(elements) {
    if (!elements.length) return;
    elements.sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      if (Math.abs(ra.top - rb.top) > 16) return ra.top - rb.top;
      return ra.left - rb.left;
    });
    elements.forEach((el, idx) => {
      const delay = Math.min(idx * 85, 510);
      el.style.setProperty('--sr-delay', `${delay}ms`);
      el.dataset.sr = 'in';
      scheduleDone(el, delay);
    });
  }

  function revealVisibleInViewport() {
    if (!items.length) return;
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    const entering = [];
    for (const el of items) {
      if (el.dataset.sr !== 'out') continue;
      const r = el.getBoundingClientRect();
      if (r.top < vh + 24 && r.bottom > -24) {
        entering.push(el);
      }
    }
    if (entering.length) revealBatch(entering);
  }

  let sweepTimer = 0;
  let listenersBound = false;

  function setup() {
    if (observer) observer.disconnect();
    clearTimers();
    if (sweepTimer) clearTimeout(sweepTimer);

    const active = !reducedMotion.matches && !main.hasAttribute('inert') && !main.inert;
    main.classList.add('sr-root');
    main.classList.toggle('sr-active', active);

    if (!active) {
      items.forEach(el => {
        el.dataset.sr = 'done';
      });
      return;
    }

    // Ensure legacy .reveal wrappers don't block individual children
    main.querySelectorAll('.reveal').forEach(el => el.classList.add('is-visible'));

    const rootRect = main.getBoundingClientRect();
    const rootCenterX = rootRect.left + rootRect.width / 2;
    const candidates = [...main.querySelectorAll(TARGET_SELECTOR)];
    const selected = [];
    const selectedSet = new Set();

    for (const el of candidates) {
      if (el.closest(EXCLUDE_ANCESTOR)) continue;
      let ancestor = el.parentElement;
      let insideSelected = false;
      while (ancestor && ancestor !== main) {
        if (selectedSet.has(ancestor)) {
          insideSelected = true;
          break;
        }
        ancestor = ancestor.parentElement;
      }
      if (insideSelected) continue;

      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (cs.position === 'fixed' || cs.position === 'sticky') continue;
      if (cs.animationName && cs.animationName !== 'none') continue;

      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      if (el.tagName.toLowerCase() === 'svg' && rect.width < 18 && rect.height < 18) continue;

      if (el.dataset.anim === 'pop') {
        splitPopUnits(el);
      }

      const hasTransform = Boolean(cs.transform && cs.transform !== 'none');
      const hasTranslate = Boolean(cs.translate && cs.translate !== 'none');
      const hasScale = Boolean(cs.scale && cs.scale !== 'none');
      if (hasTransform || hasTranslate || hasScale) {
        el.dataset.srFade = 'true';
      } else if (el.matches(ASSET_SELECTOR)) {
        const dx = rect.left + rect.width / 2 - rootCenterX;
        el.style.setProperty('--sr-x', dx < -42 ? '-16px' : dx > 42 ? '16px' : '0px');
        el.style.setProperty('--sr-y', '18px');
        el.style.setProperty('--sr-scale', '0.96');
      } else {
        el.style.setProperty('--sr-x', '0px');
        el.style.setProperty('--sr-y', '18px');
        el.style.setProperty('--sr-scale', '1');
      }

      el.classList.add('sr-item');
      el.dataset.sr = rect.bottom < 0 ? 'done' : 'out';
      selected.push(el);
      selectedSet.add(el);
    }

    items = selected;
    observer = new IntersectionObserver(
      entries => {
        const entering = [];
        for (const entry of entries) {
          const el = entry.target;
          if (entry.isIntersecting && el.dataset.sr === 'out') {
            entering.push(el);
          }
        }
        if (entering.length) requestAnimationFrame(() => revealBatch(entering));
      },
      { threshold: 0.04, rootMargin: '0px 0px -8px 0px' }
    );

    items.forEach(el => observer.observe(el));
    revealVisibleInViewport();
    sweepTimer = setTimeout(revealVisibleInViewport, 350);

    if (!listenersBound) {
      listenersBound = true;
      window.addEventListener('scroll', () => requestAnimationFrame(revealVisibleInViewport), { passive: true });
      window.addEventListener('resize', () => requestAnimationFrame(revealVisibleInViewport), { passive: true });
      window.addEventListener('load', () => requestAnimationFrame(revealVisibleInViewport), { once: true });
    }
  }

  new MutationObserver(setup).observe(main, { attributes: true, attributeFilter: ['inert', 'aria-hidden'] });
  if (typeof reducedMotion.addEventListener === 'function') {
    reducedMotion.addEventListener('change', setup);
  } else if (typeof reducedMotion.addListener === 'function') {
    reducedMotion.addListener(setup);
  }
  main.addEventListener('focusin', e => {
    const item = e.target.closest?.('.sr-item');
    if (item && item.dataset.sr === 'out') {
      item.style.setProperty('--sr-delay', '0ms');
      item.dataset.sr = 'done';
    }
  });

  setup();
})();
