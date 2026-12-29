const STAR_SVG = '<svg viewBox="0 0 52 49" fill="currentColor" aria-hidden="true"><path d="M23.4997 2.19323C24.3237 -0.17737 27.6763 -0.177363 28.5003 2.19324L32.8635 14.7457C33.227 15.7915 34.203 16.5006 35.3099 16.5231L48.5964 16.7939C51.1056 16.845 52.1416 20.0335 50.1416 21.5498L39.5518 29.5784C38.6696 30.2472 38.2968 31.3945 38.6174 32.4543L42.4656 45.1741C43.1924 47.5763 40.4801 49.5469 38.42 48.1134L27.5119 40.5228C26.6032 39.8905 25.3968 39.8905 24.488 40.5228L13.5799 48.1134C11.5199 49.5469 8.80759 47.5763 9.53435 45.1741L13.3826 32.4543C13.7032 31.3945 13.3304 30.2472 12.4481 29.5784L1.85834 21.5497C-0.141601 20.0335 0.894411 16.845 3.40362 16.7939L16.6901 16.5231C17.797 16.5006 18.7729 15.7915 19.1364 14.7457L23.4997 2.19323Z"/></svg>';
const SPARK_SVG = '<svg class="review-spark" viewBox="0 0 30 47" fill="currentColor" aria-hidden="true"><path d="M12.7479 35.4797C13.3449 34.1952 11.8583 32.9478 10.697 33.7589L6.9208 36.3962C6.82733 36.4615 6.70618 36.4721 6.60279 36.424L2.42595 34.4825C1.14144 33.8854 -0.105942 35.372 0.705115 36.5333L3.34245 40.3096C3.40773 40.403 3.41833 40.5242 3.37028 40.6276L1.42874 44.8044C0.831662 46.0889 2.31825 47.3363 3.47955 46.5252L7.25579 43.8879C7.34927 43.8226 7.47042 43.812 7.57381 43.8601L11.7506 45.8016C13.0352 46.3987 14.2825 44.9121 13.4715 43.7508L10.8341 39.9746C10.7689 39.8811 10.7583 39.7599 10.8063 39.6566L12.7479 35.4797Z"/><path d="M22.0429 2.60389C21.8677 0.628553 19.1921 0.156791 18.3519 1.95306L15.6196 7.79403C15.5519 7.93861 15.4125 8.03627 15.2535 8.05037L8.83023 8.62017C6.8549 8.7954 6.38314 11.471 8.1794 12.3112L14.0204 15.0435C14.165 15.1112 14.2626 15.2506 14.2767 15.4096L14.8465 21.8329C15.0217 23.8082 17.6973 24.28 18.5376 22.4837L21.2699 16.6427C21.3375 16.4981 21.477 16.4005 21.636 16.3864L28.0592 15.8166C30.0345 15.6413 30.5063 12.9658 28.71 12.1255L22.8691 9.39321C22.7245 9.32558 22.6268 9.1861 22.6127 9.02711L22.0429 2.60389Z"/></svg>';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const starsHtml = (plus) => (plus
  ? `${STAR_SVG.repeat(4)}<span class="review-star-tilt">${STAR_SVG}</span>${SPARK_SVG}`
  : STAR_SVG.repeat(5));

export function initGalleryReel() {
  const gallery = document.getElementById('gallerySlideshow');
  const track = gallery?.querySelector('.gallery-reel-track');
  if (!gallery || !track) return;

  const photos = [...track.children].map((img) => ({
    src: img.getAttribute('src'),
    lb: img.getAttribute('data-lightbox-src'),
    cap: img.getAttribute('data-lightbox-caption'),
    alt: img.getAttribute('alt'),
  }));
  track.innerHTML = '';

  const BT = 1;
  const BB = 1;
  const SLACK = 2;
  const BASE_SPEED = 36;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let COLS = 3, rowH = 0, ROWS = 10;
  let pos = 0, vel = reducedMotion ? 0 : BASE_SPEED;
  let d0 = -BT, paused = false, drag = null, dragged = false;
  const cache = new Map();

  const makeItem = () => {
    const fig = document.createElement('figure');
    fig.className = 'gallery-reel-item';
    const img = document.createElement('img');
    img.className = 'gallery-reel-img';
    img.draggable = false;
    const cap = document.createElement('figcaption');
    cap.className = 'gallery-reel-cap';
    fig.append(img, cap);
    return fig;
  };
  const applyPhoto = (item, pi) => {
    const p = photos[pi];
    item._pi = pi;
    const img = item.querySelector('.gallery-reel-img');
    const cap = item.querySelector('.gallery-reel-cap');
    img.src = p.src;
    img.alt = p.alt;
    item.setAttribute('data-lightbox-src', p.lb);
    item.setAttribute('data-lightbox-caption', p.cap);
    if (cap) cap.textContent = p.cap && p.cap !== 'Фото из поездки' ? p.cap : '';
  };
  const randRow = (adj) => {
    const row = [];
    for (let c = 0; c < COLS; c++) {
      let pi, guard = 0;
      do {
        pi = Math.floor(Math.random() * photos.length);
      } while (photos.length > 1 && guard++ < 30 &&
        (row.includes(pi) || (adj && [c - 1, c, c + 1].some((k) => adj[k] === pi))));
      row.push(pi);
    }
    return row;
  };
  const remember = (idx, sources) => {
    if (cache.size > 400) cache.delete(cache.keys().next().value);
    cache.set(idx, sources);
  };
  const recycleDown = () => {
    const top = [...track.children].slice(0, COLS);
    const sources = randRow(cache.get(d0 + ROWS - 1));
    top.forEach((el, i) => applyPhoto(el, sources[i]));
    top.forEach((el) => track.appendChild(el));
    remember(d0 + ROWS, sources);
  };
  const recycleUp = () => {
    const bottom = [...track.children].slice(-COLS);
    const idx = d0 - 1;
    const adj = cache.get(d0);
    let sources = cache.get(idx);
    const valid = sources && !sources.some((pi, c) => [c - 1, c, c + 1].some((k) => adj?.[k] === pi));
    if (!valid) sources = randRow(adj);
    bottom.forEach((el, i) => applyPhoto(el, sources[i]));
    track.prepend(...bottom);
    remember(idx, sources);
  };
  const fillRows = (count) => {
    track.innerHTML = '';
    cache.clear();
    const frag = document.createDocumentFragment();
    let prev = null;
    for (let r = -BT; r < count - BT; r++) {
      const sources = randRow(prev);
      prev = sources;
      sources.forEach((pi) => {
        const im = makeItem();
        applyPhoto(im, pi);
        frag.appendChild(im);
      });
      remember(r, sources);
    }
    track.appendChild(frag);
  };
  const measure = () => {
    const first = track.querySelector('.gallery-reel-item');
    if (!first) return;
    const cols = Math.max(1, getComputedStyle(track).gridTemplateColumns.split(' ').length);
    const gap = parseFloat(getComputedStyle(track).rowGap) || 0;
    const rh = first.offsetHeight + gap;
    const reel = gallery.clientHeight;
    if (!rh || !reel) return;
    const rows = Math.ceil(reel / rh) + BT + BB + SLACK;
    rowH = rh;
    if (cols !== COLS || rows !== ROWS) {
      COLS = cols;
      ROWS = rows;
      pos = 0;
      d0 = -BT;
      fillRows(ROWS);
    }
  };
  const maintain = () => {
    if (!rowH) return;
    const desired = Math.floor(pos / rowH) - BT;
    let guard = 0;
    while (d0 < desired && guard++ < 600) { recycleDown(); d0++; }
    while (d0 > desired && guard++ < 600) { recycleUp(); d0--; }
  };

  let last = 0;
  const tick = (t) => {
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    if (!drag) {
      const target = paused || reducedMotion ? 0 : BASE_SPEED;
      vel += (target - vel) * (1 - Math.exp(-dt / (paused ? 0.35 : 0.55)));
      pos += vel * dt;
    }
    maintain();
    track.style.transform = `translate3d(0, ${(d0 * rowH - pos).toFixed(2)}px, 0)`;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame((t) => { last = t; tick(t); });

  fillRows(ROWS);
  measure();
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(measure, 200);
  });
  window.addEventListener('load', () => setTimeout(measure, 300));
  if (document.fonts?.ready) document.fonts.ready.then(() => setTimeout(measure, 300));

  gallery.addEventListener('pointerenter', () => { paused = true; });
  gallery.addEventListener('pointerleave', () => { paused = false; });
  gallery.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drag = { y: e.clientY, pos0: pos, samples: [] };
    dragged = false;
    gallery.classList.add('is-dragging');
    gallery.setPointerCapture(e.pointerId);
  });
  gallery.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const now = performance.now();
    drag.samples.push({ y: e.clientY, t: now });
    if (drag.samples.length > 6) drag.samples.shift();
    const dy = e.clientY - drag.y;
    if (Math.abs(dy) > 6) dragged = true;
    if (dragged) pos = drag.pos0 - dy;
  });
  const endDrag = () => {
    if (!drag) return;
    const s = drag.samples;
    if (s.length >= 2) {
      const dt = (s[s.length - 1].t - s[0].t) / 1000;
      if (dt > 0.01) vel = Math.max(-1600, Math.min(1600, -((s[s.length - 1].y - s[0].y) / dt)));
    }
    drag = null;
    gallery.classList.remove('is-dragging');
  };
  gallery.addEventListener('pointerup', endDrag);
  gallery.addEventListener('pointercancel', endDrag);
  gallery.addEventListener('click', (e) => {
    if (dragged) {
      e.preventDefault();
      e.stopPropagation();
      dragged = false;
    }
  }, true);
}

export function initReviewsCarousel(profiReviews, avitoReviews) {
  const carousel = document.getElementById('reviewsCarousel');
  const track = carousel?.querySelector('.reviews-track');
  if (!carousel || !track) return;

  const allReviews = [...profiReviews, ...avitoReviews];
  const photoReviews = allReviews.filter((r) => r.photo);
  const textReviews = allReviews.filter((r) => !r.photo);
  const boostedReviews = [];
  let pi = 0, ti = 0;
  while (pi < photoReviews.length || ti < textReviews.length) {
    for (let i = 0; i < 2 && ti < textReviews.length; i++) boostedReviews.push(textReviews[ti++]);
    if (pi < photoReviews.length) boostedReviews.push(photoReviews[pi++]);
  }

  boostedReviews.forEach((r) => {
    const card = document.createElement('article');
    card.className = 'review-shot-card review-card' + (r.photo ? ' has-photo' : '');
    card.innerHTML =
      '<div class="review-card-head">' +
        '<strong class="review-card-name"></strong>' +
        '<span class="review-stars" aria-label="' + (r.plus ? '5 с плюсом' : '5 из 5 звёзд') + '">' + starsHtml(r.plus) + '</span>' +
      '</div>' +
      '<div class="review-card-sub">' +
        '<span class="review-card-service"></span>' +
        '<span class="review-card-date"></span>' +
      '</div>' +
      '<p class="review-card-text"></p>' +
      (r.photo
        ? `<button type="button" class="review-card-photo" data-lightbox-src="${esc(r.photo)}" data-lightbox-caption="Фото из отзыва ${esc(r.name)} на Профи.ру" aria-label="Открыть фото из отзыва ${esc(r.name)}"><img src="${esc(r.photo)}" alt="" loading="lazy"></button>`
        : '');
    card.querySelector('.review-card-name').textContent = r.name;
    card.querySelector('.review-card-date').textContent = r.date;
    card.querySelector('.review-card-service').textContent = r.service;
    card.querySelector('.review-card-text').textContent = r.text;
    track.appendChild(card);
  });

  if (!track.children.length) return;
  const fragment = track.cloneNode(true);
  fragment.querySelectorAll('.review-card').forEach((c) => {
    c.setAttribute('aria-hidden', 'true');
    c.querySelectorAll('button, a').forEach((el) => el.setAttribute('tabindex', '-1'));
  });
  while (fragment.firstChild) track.appendChild(fragment.firstChild);

  const BASE_SPEED = -44;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let halfW = 0;
  const measure = () => { halfW = track.scrollWidth / 2; };
  measure();
  document.fonts?.ready.then(measure);
  window.addEventListener('load', measure);
  window.addEventListener('resize', measure);

  let pos = 0, vel = reducedMotion ? 0 : BASE_SPEED;
  let paused = false, drag = null, dragged = false, last = 0;

  const tick = (t) => {
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    if (!drag) {
      const target = paused || reducedMotion ? 0 : BASE_SPEED;
      vel += (target - vel) * (1 - Math.exp(-dt / (paused ? 0.35 : 0.55)));
      pos += vel * dt;
    }
    const p = halfW ? (((pos % halfW) + halfW) % halfW) : 0;
    track.style.transform = `translate3d(${(p - halfW).toFixed(2)}px, 0, 0)`;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame((t) => { last = t; tick(t); });

  carousel.addEventListener('pointerenter', () => { paused = true; });
  carousel.addEventListener('pointerleave', () => { paused = false; });
  carousel.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.review-card-photo')) return;
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drag = { x: e.clientX, pos0: pos, samples: [] };
    dragged = false;
    carousel.classList.add('is-dragging');
    carousel.setPointerCapture(e.pointerId);
  });
  carousel.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const now = performance.now();
    drag.samples.push({ x: e.clientX, t: now });
    if (drag.samples.length > 6) drag.samples.shift();
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 6) dragged = true;
    if (dragged) pos = drag.pos0 + dx;
  });
  const endDrag = () => {
    if (!drag) return;
    const s = drag.samples;
    if (s.length >= 2) {
      const dt = (s[s.length - 1].t - s[0].t) / 1000;
      if (dt > 0.01) vel = Math.max(-1600, Math.min(1600, (s[s.length - 1].x - s[0].x) / dt));
    }
    drag = null;
    carousel.classList.remove('is-dragging');
  };
  carousel.addEventListener('pointerup', endDrag);
  carousel.addEventListener('pointercancel', endDrag);
}
