export function galleryPhotos(item) {
  const photos = (item.photos ?? []).filter(photo => !photo.deletedAt && photo.photo);
  if (item.photo && !(item.photos ?? []).some(photo => photo.photo === item.photo || (item.photoPath && photo.photoPath === item.photoPath))) {
    photos.unshift({ id: 'legacy', photo: item.photo, thumb: item.thumb || '', photoPath: item.photoPath, userId: /^[0-9a-f-]{36}\//i.test(item.photoPath ?? '') ? item.photoPath.split('/')[0] : '', contributorName: 'Contributor unknown' });
  }
  return photos.filter(photo => !(item.photoRemovals ?? []).some(removal => removal.photoPath === (photo.photoPath || photo.photo))).sort((a,b) => Number(b.id === item.coverPhotoId) - Number(a.id === item.coverPhotoId));
}

export function photoAttribution(photo, { compact = false } = {}) {
  const contributor = String(photo?.contributorName ?? '').trim();
  if (!contributor || contributor === 'Contributor unknown') {
    return compact ? 'Contributor unavailable (legacy)' : 'Legacy photo · Contributor unavailable';
  }
  return `Photo by ${contributor}`;
}

// Keep both the upload path and row ID stable when retrying a lost response.
export async function commitQueuedPhoto(pending, { upload, insert, find }) {
  // A reserved path is not proof that Storage received the file. Older queued
  // records can contain a path even when the upload failed before sending bytes.
  if (!pending.uploaded) {
    if (pending.path) {
      const { data, error } = await find(pending.id);
      if (!error && data?.photo_path === pending.path) return;
    }
    const uploaded = await upload(pending.file, pending);
    if (uploaded && typeof uploaded === "object") {
      pending.path = uploaded.path;
      pending.thumbPath = uploaded.thumbPath ?? pending.thumbPath;
    } else {
      pending.path = uploaded;
    }
    pending.uploaded = true;
  }
  const { error } = await insert(pending.id, pending.path, pending.thumbPath);
  if (!error) return;
  const { data, error: lookupError } = await find(pending.id);
  if (lookupError || data?.photo_path !== pending.path) throw error;
}

// Vertical page scrolling stays native. A clearly horizontal finger swipe still pages photos.
const CAROUSEL_AXIS_PX = 10;

function bindDishCarouselTouch(track) {
  if (track.dataset.carouselTouchReady === "1" || track.children.length < 2) return;
  track.dataset.carouselTouchReady = "1";
  let axis = null;
  let startX = 0;
  let startY = 0;
  let startScroll = 0;
  const snap = () => {
    if (axis !== "horizontal") {
      axis = null;
      return;
    }
    const width = Math.max(track.clientWidth, 1);
    const index = Math.max(0, Math.min(track.children.length - 1, Math.round(track.scrollLeft / width)));
    track.scrollTo({ left: index * width, behavior: "instant" });
    axis = null;
  };
  track.addEventListener("touchstart", (event) => {
    const touch = event.touches[0];
    if (!touch) return;
    axis = null;
    startX = touch.clientX;
    startY = touch.clientY;
    startScroll = track.scrollLeft;
  }, { passive: true });
  track.addEventListener("touchmove", (event) => {
    const touch = event.touches[0];
    if (!touch) return;
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;
    if (!axis) {
      if (Math.hypot(dx, dy) < CAROUSEL_AXIS_PX) return;
      axis = Math.abs(dx) > Math.abs(dy) * 1.15 ? "horizontal" : "vertical";
    }
    if (axis !== "horizontal") return;
    if (event.cancelable) event.preventDefault();
    track.scrollLeft = startScroll - dx;
  }, { passive: false });
  track.addEventListener("touchend", snap, { passive: true });
  track.addEventListener("touchcancel", snap, { passive: true });
}

const mountedDishCarousels = new WeakSet();
const carouselUpdates = new WeakMap();

// Restoration already measured all tracks. Reuse its index instead of reading
// geometry between pagination writes for each carousel.
export function syncDishCarouselPosition(track, index) {
  const update = carouselUpdates.get(track);
  if (update) update(index);
}

export function mountDishCarousels(root) {
  // Read every new track before any label/disabled writes. Interleaving these
  // operations forces one layout per carousel on long restaurant details.
  const mounts = [...root.querySelectorAll('.dish-carousel')].filter(carousel => !mountedDishCarousels.has(carousel)).map(carousel => {
    const track = carousel.querySelector('.dish-photo-track');
    const position = carousel.querySelector('[data-photo-position]');
    const previous = carousel.querySelector('[data-action="dish-photo-prev"]');
    const next = carousel.querySelector('[data-action="dish-photo-next"]');
    if (!track || !position || !previous || !next) return null;
    return { carousel, track, position, previous, next, initialIndex: Math.round(track.scrollLeft / Math.max(track.clientWidth, 1)) };
  }).filter(Boolean);
  for (const { carousel, track, position, previous, next, initialIndex } of mounts) {
    mountedDishCarousels.add(carousel);
    const current = () => Math.round(track.scrollLeft / Math.max(track.clientWidth, 1));
    const update = (index = current()) => {
      const label = `${index + 1} / ${track.children.length}`;
      if (position.textContent !== label) position.textContent = label;
      if (previous.disabled !== (index === 0)) previous.disabled = index === 0;
      if (next.disabled !== (index === track.children.length - 1)) next.disabled = index === track.children.length - 1;
    };
    carouselUpdates.set(track, update);
    track.onscroll = () => update();
    const move = delta => track.scrollTo({left: (current() + delta) * track.clientWidth, behavior: 'instant'});
    previous.onclick = () => move(-1);
    next.onclick = () => move(1);
    bindDishCarouselTouch(track);
    track.onkeydown = event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const index = Math.max(0, Math.min(track.children.length - 1, current() + (event.key === 'ArrowLeft' ? -1 : 1)));
      track.children[index].focus({preventScroll: true});
      track.scrollTo({left:index * track.clientWidth, behavior:'instant'});
    };
    update(initialIndex);
  }
}

const reducedMotion = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const ZOOM_PLUS = 'm20 20-4.2-4.2M8.5 11h5M11 8.5v5';
const ZOOM_MINUS = 'm20 20-4.2-4.2M8.5 11h5';
const DISMISS_PX = 110;
const DISMISS_SETTLE_MS = 280;
const DISMISS_OMEGA = 2 * Math.PI / 0.3; // Critically damped, 0.3s response.
const galleryCleanup = new WeakMap();

const AVATAR_TONES = ['teal', 'amber', 'violet', 'rose', 'emerald', 'sky'];
const VERDICT_LABELS = { must_order: 'Must order', solid: 'Solid', skip: 'Skip' };

function reviewAvatarTone(name) {
  let hash = 0;
  const text = String(name ?? '');
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function reviewInitial(name) {
  const clean = String(name ?? '').trim();
  return clean ? clean[0].toUpperCase() : '?';
}

function reviewDisclosureVisibility(container) {
  const trigger = container?.querySelector('[data-single-review]');
  const prose = container?.querySelector('.gallery-review-preview .gallery-review-prose');
  if (!trigger || !prose) return;
  const clipped = prose.scrollHeight > prose.clientHeight + 1;
  if (!clipped && trigger === container.ownerDocument.activeElement) container.focus({ preventScroll: true });
  trigger.hidden = !clipped;
  const card = container.querySelector('.gallery-review-preview');
  card?.classList.toggle('is-expandable', clipped);
}

function createStarRow(doc, rating) {
  const wrap = doc.createElement('span');
  wrap.className = 'gallery-overview-stars';
  wrap.setAttribute('aria-hidden', 'true');
  const numeric = Number(rating) || 0;
  for (let i = 1; i <= 5; i++) {
    const span = doc.createElement('span');
    span.className = numeric >= i - 0.25 ? 'is-full' : numeric >= i - 0.75 ? 'is-half' : 'is-empty';
    span.textContent = '★';
    wrap.append(span);
  }
  return wrap;
}

// Context is read-only dish information, separate from the photo contributor.
// Build with textContent so authored names and prose cannot become markup.
function renderGalleryContext(container, context, { onOpenReviews } = {}) {
  if (!container) return;
  container.replaceChildren();
  container.hidden = !context?.reviews?.length;
  if (container.hidden) return;
  const doc = container.ownerDocument;
  const node = (tag, className, text) => {
    const element = doc.createElement(tag);
    element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };
  const heading = node('div', 'gallery-dish-heading');
  const titleWrap = node('div', 'gallery-dish-title-wrap');
  const name = node('h3', '', context.name);
  name.id = 'galleryDishTitle';
  titleWrap.append(name);
  if (context.verdict && VERDICT_LABELS[context.verdict]) {
    titleWrap.append(node('span', `dish-verdict-badge dish-verdict-badge--${context.verdict}`, VERDICT_LABELS[context.verdict]));
  }
  const score = node('p', 'gallery-dish-score');
  const total = context.reviews.length;
  score.setAttribute('aria-label', `${context.average} out of 5, ${total} ${total === 1 ? 'rating' : 'ratings'}`);
  const star = node('span', 'gallery-score-star', '★');
  star.setAttribute('aria-hidden', 'true');
  score.append(star, node('strong', '', `${context.average}`), node('span', 'gallery-score-count', `(${total})`));
  heading.append(titleWrap, score);

  const preview = context.reviews.find(entry => entry.notes) ?? context.reviews[0];
  const canExpand = total > 1 || Boolean(preview.notes);
  const card = node('article', `gallery-review-preview${total > 1 ? ' is-expandable' : ''}`);
  const avatar = node('span', `gallery-review-avatar gallery-review-avatar--${reviewAvatarTone(preview.name)}`, reviewInitial(preview.name));
  avatar.setAttribute('aria-hidden', 'true');
  const content = node('div', 'gallery-review-preview-body');
  const author = node('p', 'gallery-review-author');
  author.append(node('strong', '', preview.name));
  if (preview.isYou) author.append(node('span', 'gallery-review-you-inline', '(You)'));
  const inlineScore = node('span', 'gallery-review-inline-score');
  const inlineStar = node('span', 'gallery-score-star', '★');
  inlineStar.setAttribute('aria-hidden', 'true');
  inlineScore.append(inlineStar, doc.createTextNode(` ${preview.score}`));
  author.append(inlineScore);
  content.append(author);
  if (preview.notes) content.append(node('p', 'gallery-review-prose', preview.notes));
  card.append(avatar, content);

  container.append(heading, card);

  if (canExpand) {
    const trigger = doc.createElement('button');
    trigger.type = 'button';
    trigger.className = 'gallery-reviews-trigger';
    trigger.dataset.galleryOpenReviews = '';
    const labelSpan = doc.createElement('span');
    labelSpan.textContent = total > 1 ? `Read all reviews (${total})` : 'Read full review';
    const chev = doc.createElement('span');
    chev.className = 'gallery-trigger-chevron';
    chev.setAttribute('aria-hidden', 'true');
    chev.textContent = '›';
    trigger.append(labelSpan, chev);
    if (total === 1) {
      trigger.dataset.singleReview = '';
      trigger.hidden = true;
    }
    trigger.onclick = () => onOpenReviews?.(trigger);
    card.onclick = (event) => {
      if (event.target.closest('button, a')) return;
      if (!trigger.hidden) onOpenReviews?.(trigger);
    };
    container.append(trigger);
  }
}

function renderReviewsSheetContent(body, context, activeFilter, { onFilter, onEditReview }) {
  if (!body || !context?.reviews?.length) return;
  body.replaceChildren();
  const doc = body.ownerDocument;
  const node = (tag, className, text) => {
    const element = doc.createElement(tag);
    element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };
  const reviews = context.reviews;
  const total = reviews.length;
  const writtenCount = reviews.filter(entry => Boolean(entry.notes)).length;

  // Rating breakdown card with 5-to-1 warm amber histogram when >= 3 ratings.
  if (total >= 3) {
    const overview = node('section', 'gallery-reviews-overview');
    overview.setAttribute('aria-label', 'Rating summary');
    const summary = node('div', 'gallery-overview-left');
    summary.append(
      node('strong', 'gallery-overview-avg', String(context.average)),
      createStarRow(doc, context.average),
      node('span', 'gallery-overview-count', `${total} ratings`)
    );
    const bars = node('div', 'gallery-overview-bars');
    const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const entry of reviews) {
      const bucket = Math.max(1, Math.min(5, Math.round(Number(entry.rating ?? entry.score) || 0)));
      counts[bucket] += 1;
    }
    for (let starNum = 5; starNum >= 1; starNum--) {
      const row = node('div', 'gallery-overview-bar-row');
      const pct = total ? Math.round((counts[starNum] / total) * 100) : 0;
      const track = node('div', 'gallery-overview-track');
      const fill = node('div', 'gallery-overview-fill');
      fill.style.width = `${pct}%`;
      track.append(fill);
      row.append(
        node('span', 'gallery-overview-star-label', String(starNum)),
        track,
        node('span', 'gallery-overview-bar-count', String(counts[starNum]))
      );
      bars.append(row);
    }
    overview.append(summary, bars);
    body.append(overview);
  }

  // Filter pills + optional Edit yours / Rate dish action.
  const showFilters = total >= 2;
  if (showFilters || onEditReview) {
    const toolbar = node('div', 'gallery-reviews-toolbar');
    const pills = node('div', 'gallery-reviews-filters');
    if (showFilters) {
      pills.setAttribute('role', 'group');
      pills.setAttribute('aria-label', 'Filter dish reviews');
      const options = [
        ['all', `All (${total})`],
        ...(writtenCount > 0 && writtenCount < total ? [['written', `With notes (${writtenCount})`]] : []),
        ['highest', 'Highest'],
        ['lowest', 'Lowest']
      ];
      for (const [id, label] of options) {
        const btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = `gallery-reviews-pill${activeFilter === id ? ' is-active' : ''}`;
        btn.dataset.galleryReviewFilter = id;
        btn.setAttribute('aria-pressed', String(activeFilter === id));
        btn.textContent = label;
        btn.onclick = () => onFilter?.(id);
        pills.append(btn);
      }
    }
    toolbar.append(pills);
    if (onEditReview) {
      const editBtn = doc.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'gallery-reviews-edit-cta';
      editBtn.dataset.galleryEditReview = '';
      editBtn.textContent = context.hasOwnReview ? 'Edit yours' : 'Rate dish';
      editBtn.onclick = () => onEditReview();
      toolbar.append(editBtn);
    }
    body.append(toolbar);
  }

  let visible = [...reviews];
  if (activeFilter === 'written') visible = visible.filter(entry => Boolean(entry.notes));
  else if (activeFilter === 'highest') visible.sort((a, b) => (Number(b.rating ?? b.score) || 0) - (Number(a.rating ?? a.score) || 0));
  else if (activeFilter === 'lowest') visible.sort((a, b) => (Number(a.rating ?? a.score) || 0) - (Number(b.rating ?? b.score) || 0));

  const list = node('div', 'gallery-reviews-list');
  for (const entry of visible) {
    const card = node('article', 'gallery-review');
    const head = node('div', 'gallery-review-head');
    const identity = node('div', 'gallery-review-identity');
    const avatar = node('span', `gallery-review-avatar gallery-review-avatar--lg gallery-review-avatar--${reviewAvatarTone(entry.name)}`, reviewInitial(entry.name));
    avatar.setAttribute('aria-hidden', 'true');
    const meta = node('div', 'gallery-review-meta');
    const nameRow = node('p', 'gallery-review-author');
    nameRow.append(node('strong', '', entry.name));
    if (entry.isYou) nameRow.append(node('span', 'gallery-review-you-badge', 'YOU'));
    meta.append(nameRow);
    if (entry.dateLabel) meta.append(node('span', 'gallery-review-date', entry.dateLabel));
    identity.append(avatar, meta);

    const scorePill = node('span', 'gallery-review-score-pill');
    const star = node('span', 'gallery-score-star', '★');
    star.setAttribute('aria-hidden', 'true');
    scorePill.append(star, doc.createTextNode(` ${entry.score}`));
    head.append(identity, scorePill);
    card.append(head);
    if (entry.notes) card.append(node('p', 'gallery-review-prose', entry.notes));
    list.append(card);
  }
  body.append(list);
}

export function mountGallery({ dialog, photos, title, startId, onCover, canCover, coverId, canRemove, onRemove, extraAction, getContext, onClose }) {
  if (!photos.length) return;
  galleryCleanup.get(dialog)?.();
  photos = [...photos];
  let index = Math.max(0, photos.findIndex(photo => photo.id === startId));
  const image = dialog.querySelector('img');
  const loadingMessage = dialog.querySelector('[data-gallery-loading]');
  const shell = dialog.querySelector('.photo-viewer-shell');
  const view = dialog.ownerDocument.defaultView;
  const viewport = dialog.querySelector('.gallery-viewport');
  const caption = dialog.querySelector('[data-gallery-caption]');
  const context = dialog.querySelector('[data-gallery-context]');
  const footer = dialog.querySelector('.photo-viewer-footer');
  const error = dialog.querySelector('[data-gallery-error]');
  const previous = dialog.querySelector('[data-gallery-prev]');
  const next = dialog.querySelector('[data-gallery-next]');
  const cover = dialog.querySelector('[data-gallery-cover]');
  const remove = dialog.querySelector('[data-gallery-remove]');
  const extra = dialog.querySelector('[data-gallery-extra]');
  const zoom = dialog.querySelector('[data-gallery-zoom]');
  const zoomGlyph = zoom.querySelector('[data-zoom-plus]');
  const moreBtn = dialog.querySelector('[data-gallery-more]');
  const actionsMenu = dialog.querySelector('[data-gallery-actions-menu]');
  const counterEl = dialog.querySelector('[data-gallery-counter]');
  const filmstrip = dialog.querySelector('[data-gallery-filmstrip]');
  const actions = dialog.querySelector('[data-gallery-actions]');
  const navigation = dialog.querySelector('[data-gallery-navigation]');
  const confirmPanel = dialog.querySelector('[data-gallery-confirm]');
  const confirmCancel = dialog.querySelector('[data-gallery-confirm-cancel]');
  const confirmRemove = dialog.querySelector('[data-gallery-confirm-remove]');
  const reviewsSheet = dialog.querySelector('[data-gallery-reviews-sheet]');
  const reviewsCard = dialog.querySelector('[data-gallery-reviews-card]');
  const reviewsHandle = dialog.querySelector('[data-gallery-reviews-handle]');
  const reviewsTitle = dialog.querySelector('#galleryReviewsSheetTitle');
  const reviewsSubtitle = dialog.querySelector('[data-gallery-reviews-subtitle]');
  const reviewsBody = dialog.querySelector('[data-gallery-reviews-body]');
  const reviewsClose = dialog.querySelector('[data-gallery-reviews-close]');
  const controls = [...dialog.querySelectorAll('button')];
  let photoReady = false, photoGeneration = 0, pagingMotion = null;
  let busy = false, handedOff = false, scale = 1, x = 0, y = 0, gesture = null, lastTap = 0;
  let activeContext = null, reviewsFilter = 'all', reviewsOpener = null, reviewsSwipe = null;
  const pointers = new Map();
  let dismissPosition = 0, dismissMotion = null, measureFrame = 0, active = true;
  const actionsMenuOpen = () => Boolean(actionsMenu && !actionsMenu.hidden);
  const reviewsSheetOpen = () => Boolean(reviewsSheet && !reviewsSheet.hidden);
  function closeActionsMenu({ focus = false } = {}) {
    if (!actionsMenu) return;
    actionsMenu.hidden = true;
    moreBtn?.setAttribute('aria-expanded', 'false');
    if (focus && moreBtn && !moreBtn.hidden) moreBtn.focus({ preventScroll: true });
  }
  function openActionsMenu() {
    if (!actionsMenu || !moreBtn || moreBtn.hidden || busy) return;
    actionsMenu.hidden = false;
    moreBtn.setAttribute('aria-expanded', 'true');
    const firstItem = [...actions.querySelectorAll('button')].find(btn => !btn.hidden && !btn.disabled);
    firstItem?.focus({ preventScroll: true });
  }
  function renderReviewsSheet() {
    if (!reviewsBody || !activeContext?.reviews?.length) return;
    const total = activeContext.reviews.length;
    const writtenCount = activeContext.reviews.filter(entry => Boolean(entry.notes)).length;
    if (reviewsTitle) reviewsTitle.textContent = activeContext.name;
    if (reviewsSubtitle) {
      const parts = [];
      if (activeContext.restaurantName) parts.push(activeContext.restaurantName);
      parts.push(`${total} ${total === 1 ? 'rating' : 'ratings'}`);
      if (writtenCount) parts.push(`${writtenCount} written`);
      reviewsSubtitle.textContent = parts.join(' · ');
    }
    renderReviewsSheetContent(reviewsBody, activeContext, reviewsFilter, {
      onFilter: (nextFilter) => {
        reviewsFilter = nextFilter;
        renderReviewsSheet();
        reviewsBody.querySelector(`[data-gallery-review-filter="${nextFilter}"]`)?.focus({ preventScroll: true });
      },
      onEditReview: activeContext.onEditReview
        ? () => {
            const editHandler = activeContext.onEditReview;
            handedOff = true;
            closeReviewsSheet();
            dialog.close();
            editHandler();
          }
        : null
    });
  }
  function openReviewsSheet(opener = null) {
    if (!reviewsSheet || !activeContext?.reviews?.length) return;
    closeActionsMenu();
    reviewsOpener = opener;
    reviewsFilter = 'all';
    renderReviewsSheet();
    reviewsSheet.hidden = false;
    shell.classList.add('is-reviews-sheet-open');
    if (reviewsBody) reviewsBody.scrollTop = 0;
    reviewsClose?.focus({ preventScroll: true });
  }
  function closeReviewsSheet({ focus = false } = {}) {
    if (!reviewsSheet) return;
    reviewsSwipe = null;
    reviewsCard?.style.removeProperty('transform');
    reviewsSheet.hidden = true;
    shell.classList.remove('is-reviews-sheet-open');
    if (focus) {
      const target = reviewsOpener?.isConnected && !reviewsOpener.hidden
        ? reviewsOpener
        : context?.querySelector('[data-gallery-open-reviews]:not([hidden])') ?? context;
      target?.focus?.({ preventScroll: true });
    }
    reviewsOpener = null;
  }
  function renderFilmstrip() {
    if (!filmstrip) return;
    filmstrip.replaceChildren();
    filmstrip.hidden = photos.length < 2;
    if (filmstrip.hidden) return;
    const doc = dialog.ownerDocument;
    photos.forEach((photo, idx) => {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'photo-viewer-thumb';
      btn.setAttribute('role', 'listitem');
      btn.dataset.galleryThumb = String(idx);
      const label = photo.galleryLabel ? `Photo ${idx + 1} of ${photos.length} · ${photo.galleryLabel}` : `Photo ${idx + 1} of ${photos.length}`;
      btn.setAttribute('aria-label', label);
      const img = doc.createElement('img');
      img.src = photo.thumb || photo.photo;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.draggable = false;
      btn.append(img);
      btn.onclick = () => {
        if (busy || idx === index) return;
        show(idx - index);
      };
      filmstrip.append(btn);
    });
  }
  function syncFilmstripActive({ smooth = true } = {}) {
    if (!filmstrip || filmstrip.hidden) return;
    for (const btn of filmstrip.children) {
      const current = Number(btn.dataset.galleryThumb) === index;
      btn.classList.toggle('is-active', current);
      if (current) {
        btn.setAttribute('aria-current', 'true');
        btn.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
      } else {
        btn.removeAttribute('aria-current');
      }
    }
  }
  const scheduleMeasure = () => {
    if (measureFrame) view.cancelAnimationFrame(measureFrame);
    measureFrame = view.requestAnimationFrame(() => {
      measureFrame = 0;
      if (active && dialog.open) {
        reviewDisclosureVisibility(context);
        if (gesture) gesture.bounds = { width: viewport.clientWidth, height: viewport.clientHeight };
        if (scale > 1) transform();
      }
    });
  };
  const observer = typeof view.ResizeObserver === 'function' ? new view.ResizeObserver(scheduleMeasure) : null;
  if (context) observer?.observe(context);
  observer?.observe(viewport);
  view.addEventListener('resize', scheduleMeasure);
  dialog.ownerDocument.fonts?.addEventListener('loadingdone', scheduleMeasure);
  dialog.ownerDocument.fonts?.ready.then(() => { if (active) scheduleMeasure(); });
  function springPoint(start, target, velocity, seconds) {
    const displacement = start - target, slope = velocity + DISMISS_OMEGA * displacement;
    const decay = Math.exp(-DISMISS_OMEGA * seconds);
    return { position: target + (displacement + slope * seconds) * decay,
      velocity: (velocity - DISMISS_OMEGA * slope * seconds) * decay };
  }
  function setDismissProgress(position) {
    dismissPosition = Math.max(0, position);
    shell.style.transform = `translateY(${dismissPosition}px)`;
    shell.classList.toggle('is-dismissing', dismissPosition > 0);
  }
  function interruptDismiss() {
    if (!dismissMotion) return 0;
    const motion = dismissMotion;
    const point = springPoint(motion.start, motion.target, motion.velocity, Number(motion.animation.currentTime ?? 0) / 1000);
    dismissMotion = null;
    // Read the presentation transform before cancelling, avoiding a jump on re-grab.
    const matrix = view.getComputedStyle(shell).transform;
    const position = view.DOMMatrixReadOnly && matrix !== 'none' ? new view.DOMMatrixReadOnly(matrix).m42 : point.position;
    motion.animation.cancel();
    setDismissProgress(position);
    return point.velocity;
  }
  function resetDismiss() {
    interruptDismiss();
    dismissPosition = 0;
    shell.style.removeProperty('transform');
    shell.classList.remove('is-dismissing');
  }
  function settleDismiss(close, velocity = 0) {
    interruptDismiss();
    const start = dismissPosition, target = close ? dialog.clientHeight + 80 : 0;
    if (reducedMotion() || !shell.animate) { resetDismiss(); if (close) dialog.close(); return; }
    const frames = Array.from({length: 21}, (_, index) => {
      const progress = index / 20;
      const position = index === 20 ? target : springPoint(start, target, velocity, progress * DISMISS_SETTLE_MS / 1000).position;
      return { transform: `translateY(${Math.max(0, position)}px)`, offset: progress };
    });
    const animation = shell.animate(frames, { duration: DISMISS_SETTLE_MS, easing: 'linear', fill: 'forwards' });
    dismissMotion = { animation, start, target, velocity };
    animation.finished.then(() => {
      if (dismissMotion?.animation !== animation) return;
      dismissMotion = null;
      animation.cancel();
      if (close) { if (dialog.open) dialog.close(); }
      else resetDismiss();
    }).catch(() => {}); // A new gesture, photo or Close owns cancelled motion.
  }
  const cleanup = () => {
    active = false;
    photoGeneration += 1;
    cancelPaging();
    image.onload = image.onerror = null;
    observer?.disconnect();
    view.removeEventListener('resize', scheduleMeasure);
    dialog.ownerDocument.fonts?.removeEventListener('loadingdone', scheduleMeasure);
    if (measureFrame) view.cancelAnimationFrame(measureFrame);
    clearTimeout(ease.timer);
    viewport.classList.remove('is-easing');
    resetDismiss();
  };
  galleryCleanup.set(dialog, cleanup);
  const fail = message => { error.textContent = message; error.hidden = false; };
  const clearError = () => { error.hidden = true; error.textContent = ''; };
  const confirming = () => Boolean(confirmPanel && !confirmPanel.hidden);
  const isCover = photo => photo.id === coverId || (!coverId && photo.id === 'legacy');
  function ease() {
    if (reducedMotion()) return;
    viewport.classList.add('is-easing');
    clearTimeout(ease.timer);
    ease.timer = setTimeout(() => viewport.classList.remove('is-easing'), 260);
  }
  let zoomedState = null;
  function transform() {
    const bounds = gesture?.bounds ?? { width: viewport.clientWidth, height: viewport.clientHeight };
    const maxX = bounds.width * (scale - 1) / 2;
    const maxY = bounds.height * (scale - 1) / 2;
    x = Math.max(-maxX, Math.min(maxX, x)); y = Math.max(-maxY, Math.min(maxY, y));
    image.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    const zoomed = scale > 1;
    if (zoomedState === zoomed) return;
    zoomedState = zoomed;
    const label = zoomed ? 'Zoom out' : 'Zoom in';
    zoom.setAttribute('aria-label', label);
    zoom.setAttribute('aria-pressed', String(scale > 1));
    zoomGlyph?.setAttribute('d', scale > 1 ? ZOOM_MINUS : ZOOM_PLUS);
    viewport.classList.toggle('is-zoomed', scale > 1);
  }
  function resetZoom() { scale = 1; x = y = 0; pointers.clear(); gesture = null; transform(); }
  function syncActionVisibility() {
    const hasActions = [...actions.querySelectorAll('button')].some(button => !button.hidden);
    actions.hidden = !hasActions;
    if (moreBtn) {
      moreBtn.hidden = !hasActions || confirming();
      if (moreBtn.hidden) closeActionsMenu();
    }
    if (navigation) navigation.hidden = !extra || extra.hidden || extra.parentElement !== navigation || confirming();
  }
  function closeConfirm({ focus = false } = {}) {
    if (!confirmPanel) return;
    confirmPanel.hidden = true;
    syncActionVisibility();
    if (focus) {
      if (moreBtn && !moreBtn.hidden) moreBtn.focus({ preventScroll: true });
      else if (!remove.hidden) remove.focus();
    }
  }
  function cancelPaging() { pagingMotion?.cancel(); pagingMotion = null; }
  function syncAvailability() {
    for (const control of [cover, remove, extra, confirmRemove, zoom, moreBtn]) {
      if (control) control.disabled = busy || !photoReady;
    }
    cover.disabled ||= isCover(photos[index] ?? {});
  }
  function show(delta = 0, { animate = true } = {}) {
    index = (index + delta + photos.length) % photos.length;
    const photo = photos[index];
    const generation = ++photoGeneration;
    photoReady = false;
    cancelPaging();
    closeActionsMenu();
    closeReviewsSheet();
    image.style.visibility = 'hidden';
    viewport.setAttribute('aria-busy', 'true');
    if (loadingMessage) loadingMessage.hidden = false;
    resetDismiss(); resetZoom(); clearError(); closeConfirm();
    image.alt = `${title}, photo ${index + 1}`;
    if (counterEl) {
      counterEl.hidden = photos.length < 2;
      counterEl.textContent = `${index + 1} / ${photos.length}`;
    }
    activeContext = getContext?.(photo) ?? null;
    renderGalleryContext(context, activeContext, { onOpenReviews: (opener) => openReviewsSheet(opener) });
    caption.replaceChildren();
    const doc = dialog.ownerDocument;
    const hidePrefix = photos.length > 1 || Boolean(activeContext?.reviews?.length);
    const prefixText = `${index + 1} of ${photos.length} · ${photo.galleryLabel ? `${photo.galleryLabel} · ` : ''}`;
    if (hidePrefix && activeContext?.reviews?.length) {
      const sr = doc.createElement('span');
      sr.className = 'sr-only';
      sr.textContent = prefixText;
      caption.append(sr, doc.createTextNode(photoAttribution(photo)));
    } else if (photos.length > 1) {
      const sr = doc.createElement('span');
      sr.className = 'sr-only';
      sr.textContent = `${index + 1} of ${photos.length} · `;
      caption.append(sr, doc.createTextNode(`${photo.galleryLabel ? `${photo.galleryLabel} · ` : ''}${photoAttribution(photo)}`));
    } else {
      caption.textContent = `${prefixText}${photoAttribution(photo)}`;
    }
    syncFilmstripActive({ smooth: animate && delta !== 0 });
    scheduleMeasure();
    if (footer) footer.scrollTop = 0;
    previous.hidden = next.hidden = photos.length < 2;
    cover.hidden = !onCover || (canCover ? !canCover(photo) : false);
    const main = isCover(photo);
    cover.querySelector('span').textContent = main ? 'Main photo' : 'Set as main';
    cover.setAttribute('aria-label', main ? 'Main photo' : 'Set as main photo');
    cover.classList.toggle('is-current', main);
    cover.disabled = main;
    remove.hidden = !onRemove || !canRemove?.(photo);
    const handoff = extra ? extraAction?.(photo) ?? null : null;
    if (extra) {
      extra.hidden = !handoff;
      const destination = handoff?.kind === 'navigation' && navigation ? navigation : actions;
      if (extra.parentElement !== destination) {
        if (destination === actions) actions.insertBefore(extra, remove);
        else destination.append(extra);
      }
      if (handoff) {
        extra.querySelector('span').textContent = handoff.label;
        extra.querySelector('[data-extra-icon]')?.setAttribute('d', handoff.icon ?? '');
      }
    }
    syncActionVisibility();
    syncAvailability();
    const current = () => active && generation === photoGeneration;
    const ready = () => {
      if (!current() || photoReady || !image.complete || !image.naturalWidth) return;
      photoReady = true;
      image.style.visibility = 'visible';
      viewport.setAttribute('aria-busy', 'false');
      if (loadingMessage) loadingMessage.hidden = true;
      syncAvailability();
      if (delta && animate && !reducedMotion()) {
        const motion = image.animate?.([{opacity:0.2, transform:`translateX(${delta * 28}px)`}, {opacity:1, transform:'translateX(0)'}], {duration:220, easing:'cubic-bezier(0.23, 1, 0.32, 1)'});
        pagingMotion = motion;
        motion?.finished.then(() => { if (pagingMotion === motion) pagingMotion = null; }).catch(() => {});
      }
    };
    const failed = () => {
      if (!current()) return;
      viewport.setAttribute('aria-busy', 'false');
      if (loadingMessage) loadingMessage.hidden = true;
      fail('This photo could not load. Try another photo or close and reopen the viewer.');
    };
    image.onload = () => {
      if (!current()) return;
      if (image.decode) image.decode().then(ready).catch(failed);
      else ready();
    };
    image.onerror = failed;
    image.src = photo.photo || photo.thumb;
    if (image.complete && image.naturalWidth) image.onload();
  }
  async function mutate(action, label) {
    if (busy || !photoReady || !active) return;
    resetDismiss();
    busy = true; clearError(); controls.forEach(control => { control.disabled = true; });
    try { await action(); }
    catch (cause) { closeConfirm(); fail(`${label} failed. ${cause.message || 'Please try again.'}`); }
    finally {
      busy = false; controls.forEach(control => { control.disabled = false; });
      syncAvailability();
    }
  }
  if (moreBtn) {
    moreBtn.onclick = (event) => {
      event.stopPropagation();
      if (actionsMenuOpen()) closeActionsMenu({ focus: true });
      else openActionsMenu();
    };
  }
  shell.onclick = (event) => {
    if (actionsMenuOpen() && !event.target.closest('[data-gallery-actions-menu], [data-gallery-more]')) {
      closeActionsMenu();
    }
  };
  if (reviewsClose) reviewsClose.onclick = () => closeReviewsSheet({ focus: true });
  if (reviewsSheet) {
    reviewsSheet.onclick = (event) => {
      if (event.target === reviewsSheet) closeReviewsSheet({ focus: true });
    };
  }
  const reviewsDragZone = reviewsCard?.querySelector('.gallery-reviews-sheet-header');
  const startReviewsSwipe = (event) => {
    if (!reviewsCard || (event.button !== undefined && event.button !== 0)) return;
    if (event.target.closest('button')) return;
    reviewsSwipe = { pointerId: event.pointerId, startY: event.clientY, dy: 0 };
    try { reviewsCard.setPointerCapture(event.pointerId); } catch {}
  };
  if (reviewsHandle) reviewsHandle.onpointerdown = startReviewsSwipe;
  if (reviewsDragZone) reviewsDragZone.onpointerdown = startReviewsSwipe;
  if (reviewsCard) {
    reviewsCard.onpointermove = (event) => {
      if (!reviewsSwipe || event.pointerId !== reviewsSwipe.pointerId) return;
      const dy = Math.max(0, event.clientY - reviewsSwipe.startY);
      reviewsSwipe.dy = dy;
      reviewsCard.style.transform = `translateY(${dy}px)`;
    };
    const endReviewsSwipe = (event) => {
      if (!reviewsSwipe || event.pointerId !== reviewsSwipe.pointerId) return;
      const dy = reviewsSwipe.dy;
      reviewsSwipe = null;
      if (dy > 80) closeReviewsSheet({ focus: true });
      else reviewsCard.style.removeProperty('transform');
    };
    reviewsCard.onpointerup = endReviewsSwipe;
    reviewsCard.onpointercancel = endReviewsSwipe;
  }
  cover.onclick = () => {
    closeActionsMenu();
    return mutate(async () => {
      await onCover(photos[index]); coverId = photos[index].id; show();
    }, 'Main photo update');
  };
  remove.onclick = () => {
    if (busy || !photoReady) return;
    if (!canRemove?.(photos[index])) { fail('You can only remove your own photos.'); return; }
    clearError();
    closeActionsMenu();
    actions.hidden = true;
    if (moreBtn) moreBtn.hidden = true;
    confirmPanel.hidden = false;
    if (navigation) navigation.hidden = true;
    confirmRemove.focus();
  };
  confirmCancel.onclick = () => closeConfirm({ focus: true });
  if (extra) extra.onclick = () => {
    if (busy || !photoReady) return;
    const photo = photos[index];
    const handoff = extraAction?.(photo);
    if (!handoff) return;
    closeActionsMenu();
    handedOff = true;
    dialog.close();
    handoff.run(photo);
  };
  confirmRemove.onclick = () => mutate(async () => {
    const photo = photos[index];
    if (!canRemove?.(photo)) throw new Error('You can only remove your own photos.');
    confirmRemove.textContent = 'Moving…';
    try { await onRemove(photo); }
    finally { confirmRemove.textContent = 'Move to Trash'; }
    photos.splice(index, 1);
    if (!photos.length) { dialog.close(); return; }
    index = Math.min(index, photos.length - 1);
    renderFilmstrip();
    show();
    zoom.focus();
  }, 'Photo removal');
  zoom.onclick = () => { if (!photoReady) return; closeActionsMenu(); cancelPaging(); ease(); scale = scale > 1 ? 1 : 2.5; x = y = 0; transform(); };
  viewport.onwheel = event => {
    if (busy || !photoReady || reviewsSheetOpen() || (!event.ctrlKey && !event.metaKey)) return;
    event.preventDefault();
    cancelPaging();
    scale = Math.max(1, Math.min(4, scale + (event.deltaY < 0 ? 0.25 : -0.25)));
    transform();
  };
  previous.onclick = () => { if (!busy) show(-1); }; next.onclick = () => { if (!busy) show(1); };
  dialog.oncancel = event => {
    if (busy) { event.preventDefault(); return; }
    if (reviewsSheetOpen()) { event.preventDefault(); closeReviewsSheet({ focus: true }); return; }
    if (actionsMenuOpen()) { event.preventDefault(); closeActionsMenu({ focus: true }); return; }
    if (confirming()) { event.preventDefault(); closeConfirm({ focus: true }); }
  };
  dialog.onclose = () => { if (dialog.open) return; cleanup(); resetZoom(); closeActionsMenu(); closeReviewsSheet(); closeConfirm(); image.removeAttribute('src'); activeContext = null; renderGalleryContext(context, null); onClose?.({ handedOff }); };
  dialog.onkeydown = event => {
    if (busy || confirming() || reviewsSheetOpen() || actionsMenuOpen() || event.target.closest?.('[data-gallery-context], [data-gallery-filmstrip]')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      if (scale > 1) { x += event.key === 'ArrowLeft' ? 60 : -60; transform(); }
      else show(event.key === 'ArrowLeft' ? -1 : 1, {animate:false});
    }
    if (scale > 1 && ['ArrowUp','ArrowDown'].includes(event.key)) { event.preventDefault(); y += event.key === 'ArrowUp' ? 60 : -60; transform(); }
    if (photoReady && ['+', '=', '-'].includes(event.key)) { event.preventDefault(); cancelPaging(); ease(); scale = Math.max(1, Math.min(4, scale + (event.key === '-' ? -.5 : .5))); transform(); }
  };
  const distance = () => { const [a,b] = [...pointers.values()]; return Math.hypot(a.x-b.x,a.y-b.y); };
  viewport.onpointerdown = event => {
    if (busy || confirming() || reviewsSheetOpen() || (event.button !== undefined && event.button !== 0)) return;
    closeActionsMenu();
    const bounds = { width: viewport.clientWidth, height: viewport.clientHeight };
    cancelPaging();
    const carriedVelocity = interruptDismiss();
    pointers.set(event.pointerId, {x:event.clientX, y:event.clientY});
    try { viewport.setPointerCapture(event.pointerId); } catch { /* Synthetic events do not have an active pointer. */ }
    if (pointers.size === 2) { if (!photoReady) { pointers.clear(); gesture = null; return; } resetDismiss(); gesture = {pinch:true, bounds, distance:Math.max(1,distance()), scale}; }
    else gesture = {bounds,startX:event.clientX,startY:event.clientY,x,y,moved:false,dismiss:dismissPosition > 0,axis:null,baseY:dismissPosition,
      velocity:carriedVelocity,samples:[{position:dismissPosition,time:performance.now()}]};
  };
  viewport.onpointermove = event => {
    if (!gesture || !pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, {x:event.clientX,y:event.clientY});
    if (pointers.size === 2 && gesture.pinch) { scale = Math.max(1,Math.min(4,gesture.scale * distance()/gesture.distance)); transform(); return; }
    if (gesture.pinch) return;
    const dx = event.clientX-gesture.startX, dy = event.clientY-gesture.startY;
    if (Math.hypot(dx,dy)>8) gesture.moved = true;
    if (scale > 1) { x=gesture.x+dx; y=gesture.y+dy; transform(); return; }
    if (gesture.moved && !gesture.axis) gesture.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'horizontal' : 'vertical';
    if (gesture.dismiss || (gesture.axis === 'vertical' && dy > 0 && dy > Math.abs(dx) * 1.2)) {
      gesture.dismiss = true;
      setDismissProgress(gesture.baseY + dy);
      gesture.samples.push({position:dismissPosition,time:performance.now()});
    }
  };
  viewport.onpointerup = event => {
    if (!gesture) return;
    const dx = event.clientX-gesture.startX, dy = event.clientY-gesture.startY;
    if (gesture.dismiss) {
      setDismissProgress(gesture.baseY + dy);
      const now = performance.now();
      gesture.samples.push({position:dismissPosition,time:now});
      const samples = gesture.samples.filter(sample => now - sample.time <= 80);
      const first = samples[0], last = samples.at(-1);
      // Coalesced events can share a clock tick, or leave only the release in
      // the recent window. Use the last segment's direction, not old momentum.
      const origin = last.time > first.time ? first : gesture.samples.at(-2);
      const velocity = origin && last.position !== origin.position
        ? Math.max(-3000, Math.min(3000, (last.position-origin.position) * 1000 / Math.max(1, last.time-origin.time)))
        : origin && last.time > origin.time ? 0 : gesture.velocity;
      const close = velocity >= -250 && (dismissPosition > DISMISS_PX || (dismissPosition > 35 && velocity > 650));
      settleDismiss(close, velocity);
    }
    else if (!gesture.pinch && scale === 1 && Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy)*1.2) show(dx<0?1:-1);
    else if (!gesture.pinch && !gesture.moved && Math.hypot(dx,dy)<8) {
      const now = performance.now();
      if (now-lastTap < 300 && lastTap) { zoom.onclick(); lastTap=0; } else lastTap=now;
    }
    pointers.delete(event.pointerId);
    if (!pointers.size) gesture=null;
  };
  viewport.onpointercancel = () => {
    if (gesture?.dismiss) settleDismiss(false);
    pointers.clear(); gesture=null;
  };
  viewport.onlostpointercapture = event => { if (pointers.has(event.pointerId)) viewport.onpointercancel(); };
  dialog.querySelector('h2').textContent = title;
  renderFilmstrip();
  show(); dialog.showModal();
  dialog.querySelector('#closeSharedGallery')?.focus({ preventScroll: true });
}
