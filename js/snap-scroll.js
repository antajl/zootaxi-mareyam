// Секционный скролл: колесо мыши и свайп листают блоки как слайды
export function initSnapScroll({ siteHeader, siteNav, closeNav, orderSection, activateOrderTab }) {
  const SNAP_SECTIONS = [...document.querySelectorAll('main > section')];
  const topOf = (i) => {
    if (i <= 0) return 0;
    const raw = SNAP_SECTIONS[i].offsetTop;
    if (i === SNAP_SECTIONS.length - 1) {
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      return Math.min(raw, maxScroll);
    }
    return raw;
  };

  const heroSection = SNAP_SECTIONS[0];
  const fitHero = () => {
    if (document.activeElement?.matches('input, textarea, select')) return;
    if (heroSection) {
      heroSection.style.minHeight = Math.max(0, window.innerHeight - heroSection.offsetTop) + 'px';
    }
  };
  fitHero();
  window.addEventListener('resize', fitHero);
  window.addEventListener('orientationchange', fitHero);
  document.fonts?.ready.then(fitHero);

  const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let snapTarget = null;
  let snapRafId = null;
  let snapFailSafeTimer = null;
  let lastLanded = null;
  let wheelAcc = 0;
  let wheelIdleTimer = null;

  const animateScrollTo = (targetY) => {
    if (snapRafId !== null) {
      cancelAnimationFrame(snapRafId);
      snapRafId = null;
    }
    if (snapFailSafeTimer !== null) {
      clearTimeout(snapFailSafeTimer);
      snapFailSafeTimer = null;
    }
    const clamped = Math.max(0, targetY);
    const startY = window.scrollY;
    const dist = clamped - startY;
    if (Math.abs(dist) < 2) {
      snapTarget = null;
      return;
    }
    snapTarget = clamped;
    const duration = window.innerWidth < 768
      ? Math.min(620, 280 + Math.abs(dist) * 0.18)
      : Math.min(820, 320 + Math.abs(dist) * 0.2);
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / duration);
      const eased = p < 0.5 ? 8 * p * p * p * p : 1 - Math.pow(-2 * p + 2, 4) / 2;
      window.scrollTo({ top: startY + dist * eased, behavior: 'instant' });
      if (p < 1) {
        snapRafId = requestAnimationFrame(step);
      } else {
        snapRafId = null;
        snapTarget = null;
        lastLanded = clamped;
      }
    };
    snapRafId = requestAnimationFrame(step);
    snapFailSafeTimer = setTimeout(() => {
      snapTarget = null;
      snapFailSafeTimer = null;
    }, 2000);
  };

  const isInsideScrollable = (el) => {
    let node = el;
    while (node && node.nodeType === 1 && node !== document.body) {
      if (node.closest('input, textarea, select, [contenteditable="true"]')) return true;
      const style = getComputedStyle(node);
      if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 4) {
        return true;
      }
      node = node.parentElement;
    }
    return false;
  };

  const currentSectionIndex = () => {
    const mid = window.scrollY + window.innerHeight * 0.5;
    let idx = 0;
    SNAP_SECTIONS.forEach((s, i) => {
      if (mid >= s.offsetTop) idx = i;
    });
    return idx;
  };

  const stepScroll = (dir) => {
    const idx = currentSectionIndex();
    const sec = SNAP_SECTIONS[idx];
    const secTop = sec.offsetTop;
    const secBottom = idx === SNAP_SECTIONS.length - 1
      ? document.documentElement.scrollHeight
      : secTop + sec.offsetHeight;
    const vh = window.innerHeight;
    const mobileBar = document.querySelector('.mobile-bar');
    const effectiveStep = window.innerWidth < 768
      ? Math.max(240, vh - (siteHeader?.offsetHeight || 56) - (mobileBar?.offsetHeight || 0) - 20)
      : vh;
    const lastPage = Math.max(0, secBottom - vh - 2);

    let target;
    if (idx === 0 && dir > 0) {
      target = topOf(1);
    } else if (dir > 0) {
      if (secBottom <= window.scrollY + vh + 12) {
        target = idx + 1 < SNAP_SECTIONS.length ? topOf(idx + 1) : lastPage;
      } else {
        const rel = Math.max(0, window.scrollY - secTop);
        let page = secTop + (Math.floor(rel / effectiveStep) + 1) * effectiveStep;
        if (lastPage - page < 80) page = lastPage;
        if (page - window.scrollY < 60) {
          const further = Math.min(secTop + (Math.floor(rel / effectiveStep) + 2) * effectiveStep, lastPage);
          page = further > window.scrollY + 60
            ? further
            : (idx + 1 < SNAP_SECTIONS.length ? topOf(idx + 1) : lastPage);
        }
        target = page;
      }
    } else if (secTop >= window.scrollY - 12) {
      target = topOf(idx - 1);
    } else {
      const rel = window.scrollY - secTop;
      let page = Math.max(secTop, secTop + (Math.ceil(rel / effectiveStep) - 1) * effectiveStep);
      if (page - secTop < 80) page = secTop;
      if (window.scrollY - page < 60) {
        const further = Math.max(secTop, page - effectiveStep);
        page = further < window.scrollY - 60 ? further : topOf(idx - 1);
      }
      target = page;
    }

    animateScrollTo(target);
  };

  window.addEventListener('wheel', (e) => {
    if (reduceMotionQuery.matches || e.ctrlKey) return;
    if (isInsideScrollable(e.target)) return;
    const dialog = document.getElementById('lightboxDialog');
    if (dialog && dialog.open) return;
    if (siteNav?.classList.contains('is-open')) {
      closeNav();
      return;
    }
    if (snapTarget !== null) {
      e.preventDefault();
      if (Math.abs(window.scrollY - snapTarget) > 4) return;
      snapTarget = null;
    }
    e.preventDefault();
    wheelAcc += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    clearTimeout(wheelIdleTimer);
    wheelIdleTimer = setTimeout(() => { wheelAcc = 0; }, 220);
    if (Math.abs(wheelAcc) < 90) return;
    const dir = Math.sign(wheelAcc);
    wheelAcc = 0;
    stepScroll(dir);
  }, { passive: false });

  const isTouchExcluded = (target) =>
    Boolean(target?.closest?.('input, textarea, select, [contenteditable="true"], iframe'));

  const canScrollInternally = (target, dy) => {
    let node = target;
    while (node && node.nodeType === 1 && node !== document.body) {
      const style = getComputedStyle(node);
      if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 4) {
        if (dy < 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 2) return true;
        if (dy > 0 && node.scrollTop > 2) return true;
      }
      node = node.parentElement;
    }
    return false;
  };

  let touchState = null;
  window.addEventListener('touchstart', (e) => {
    if (reduceMotionQuery.matches || e.touches.length !== 1) return;
    const dialog = document.getElementById('lightboxDialog');
    if (dialog && dialog.open) return;
    if (siteNav?.classList.contains('is-open') && !e.target.closest('.site-header')) {
      closeNav();
      return;
    }
    if (isTouchExcluded(e.target)) return;
    const t = e.touches[0];
    touchState = { x: t.clientX, y: t.clientY, lastY: t.clientY, t: performance.now(), target: e.target, axis: null, handled: false, ignore: false };
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (!touchState || touchState.ignore) return;
    if (e.touches.length !== 1) { touchState.ignore = true; return; }
    const t = e.touches[0];
    const dx = t.clientX - touchState.x;
    const dy = t.clientY - touchState.y;
    touchState.lastY = t.clientY;
    if (!touchState.axis) {
      if (Math.hypot(dx, dy) < 8) return;
      touchState.axis = Math.abs(dy) >= Math.abs(dx) * 1.15 ? 'y' : 'x';
    }
    if (touchState.axis === 'x') return;
    if (canScrollInternally(touchState.target, dy)) { touchState.ignore = true; return; }
    e.preventDefault();
    if (touchState.handled) return;
    if (snapTarget !== null && Math.abs(window.scrollY - snapTarget) > 4) return;
    if (Math.abs(dy) >= 44) {
      touchState.handled = true;
      stepScroll(dy < 0 ? 1 : -1);
    }
  }, { passive: false });

  const endTouch = () => {
    if (touchState && touchState.axis === 'y' && !touchState.handled && !touchState.ignore) {
      const dy = touchState.lastY - touchState.y;
      const dt = performance.now() - touchState.t;
      if (Math.abs(dy) >= 26 && dt < 350 && snapTarget === null) stepScroll(dy < 0 ? 1 : -1);
    }
    touchState = null;
  };
  window.addEventListener('touchend', endTouch, { passive: true });
  window.addEventListener('touchcancel', endTouch, { passive: true });

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const id = a.getAttribute('href').slice(1);
    const el = id ? document.getElementById(id) : null;
    if (!el) return;
    e.preventDefault();
    if (siteNav?.classList.contains('is-open')) closeNav();
    history.replaceState(null, '', '#' + id);

    const orderBlock = el.closest('.order-block');
    if (orderBlock) activateOrderTab(orderBlock.dataset.orderTab);

    let targetY;
    if (orderBlock && orderSection && SNAP_SECTIONS.includes(orderSection)) {
      targetY = topOf(SNAP_SECTIONS.indexOf(orderSection));
    } else if (el.matches('section') && SNAP_SECTIONS.includes(el)) {
      targetY = topOf(SNAP_SECTIONS.indexOf(el));
    } else {
      targetY = el.getBoundingClientRect().top + window.scrollY - (siteHeader?.offsetHeight || 64) - 16;
    }
    animateScrollTo(targetY);
  });

  const settleSnap = () => {
    if (lastLanded !== null && Math.abs(window.scrollY - lastLanded) < 60) {
      window.scrollTo({ top: lastLanded, behavior: 'instant' });
    }
  };
  window.addEventListener('load', settleSnap);
  document.fonts?.ready.then(() => setTimeout(settleSnap, 300));

  return { SNAP_SECTIONS, topOf, animateScrollTo, currentSectionIndex };
}
