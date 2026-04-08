// ============================================================
// ESOX GALLERY — gallery.js
// Built from ESOX_GALLERY_PROMPT_v3
// ============================================================

// ── Film stock map ───────────────────────────────────────────
const filmMap = {
  // B&W — Agfa
  'apx-400':             'Agfa APX 400',
  'agfa-apx-400':        'Agfa APX 400',
  'apx-100':             'Agfa APX 100',
  // B&W — Ilford
  'ilford-hp5':          'Ilford HP5',
  'ilford-fp4':          'Ilford FP4',
  // B&W — Foma
  'fomapan-100':         'Fomapan 100',
  'fomapan-400':         'Fomapan 400',
  // B&W — Kodak
  'kodak-tmax-400':      'Kodak T-MAX 400',
  'kodak-tmax-100':      'Kodak T-MAX 100',
  // B&W — Other
  'rollei-retro-80s':    'Rollei Retro 80S',
  'kentmere-400':        'Kentmere 400',
  'adox-chs-100':        'Adox CHS 100',
  // Color — Kodak
  'kodak-portra-400':    'Kodak Portra 400',
  'kodak-portra-160':    'Kodak Portra 160',
  'kodak-gold-200':      'Kodak Gold 200',
  'kodak-colorplus-200': 'Kodak ColorPlus 200',
  // Color — Fuji
  'fuji-superia-400':    'Fuji Superia 400',
  'fuji-pro-400h':       'Fuji Pro 400H',
  // Color — Other
  'profi-color-plus-100': 'Profi Color Plus 100',
};

const bwSlugs = new Set([
  'apx-400', 'agfa-apx-400', 'apx-100', 'ilford-hp5', 'ilford-fp4',
  'fomapan-100', 'fomapan-400', 'kodak-tmax-400', 'kodak-tmax-100',
  'rollei-retro-80s', 'kentmere-400', 'adox-chs-100',
]);

const colorSlugs = new Set([
  'kodak-portra-400', 'kodak-portra-160', 'kodak-gold-200', 'kodak-colorplus-200',
  'fuji-superia-400', 'fuji-pro-400h', 'profi-color-plus-100',
]);

const locationMap = {
  'bucuresti':     'București',
  'olimp':         'Olimp',
  'sinaia':        'Sinaia',
  'delta-dunarii': 'Delta Dunării',
  'brasov':        'Brașov',
  'constanta':     'Constanța',
};

// ── Metadata parser ──────────────────────────────────────────
function parsePhotoMeta(filename) {
  const base = filename.replace(/\.jpe?g$/i, '');
  const parts = base.split('_');

  if (parts.length < 5) {
    return {
      camera: 'Unknown',
      film: 'Unknown',
      location: 'Unknown',
      year: '—',
      seq: '00',
      isBlackAndWhite: null,
      raw: filename,
    };
  }

  const [camSlug, filmSlug, locSlug, year, seq] = parts;

  const camera = camSlug.split('-').map(p =>
    p.toLowerCase() === 'ttl' ? 'TTL' : p.charAt(0).toUpperCase() + p.slice(1)
  ).join('-');

  const film = filmMap[filmSlug] || filmSlug.split('-').map(p =>
    p.charAt(0).toUpperCase() + p.slice(1)
  ).join(' ');

  const location = locationMap[locSlug] || locSlug.split('-').map(p =>
    p.charAt(0).toUpperCase() + p.slice(1)
  ).join(' ');

  let isBlackAndWhite = null;
  if (bwSlugs.has(filmSlug)) isBlackAndWhite = true;
  else if (colorSlugs.has(filmSlug)) isBlackAndWhite = false;

  return { camera, film, location, year, seq, isBlackAndWhite };
}

// ── State ────────────────────────────────────────────────────
let allPhotos = [];
let filteredPhotos = [];
let activeFilter = 'all';
let activeSort = 'date';
let activeView = 'grid';
let lightboxIndex = -1;
let resizeTimer = null;

// ── DOM refs ─────────────────────────────────────────────────
const galleryGrid    = document.getElementById('gallery-grid');
const contactSheet   = document.getElementById('contact-sheet');
const loadingEl      = document.getElementById('loading');
const emptyEl        = document.getElementById('empty-state');
const lightboxEl     = document.getElementById('lightbox');
const lightboxImg    = document.getElementById('lightbox-img');
const lightboxBlur   = document.getElementById('lightbox-blur');
const lightboxMeta   = document.getElementById('lightbox-meta');
const lightboxStrip  = document.getElementById('lightbox-strip');
const lightboxCount  = document.getElementById('lightbox-count');

// ── Sort ─────────────────────────────────────────────────────
function sortPhotos(photos, mode) {
  const sorted = [...photos];
  switch (mode) {
    case 'date':
      sorted.sort((a, b) => {
        const diff = parseInt(b.meta.year) - parseInt(a.meta.year);
        return diff !== 0 ? diff : a.file.localeCompare(b.file);
      });
      break;
    case 'camera':
      sorted.sort((a, b) => {
        const c = a.meta.camera.localeCompare(b.meta.camera);
        return c !== 0 ? c : parseInt(b.meta.year) - parseInt(a.meta.year);
      });
      break;
    case 'film':
      sorted.sort((a, b) => {
        const f = a.meta.film.localeCompare(b.meta.film);
        return f !== 0 ? f : parseInt(b.meta.year) - parseInt(a.meta.year);
      });
      break;
  }
  return sorted;
}

// ── Filter ───────────────────────────────────────────────────
function applyFilter(photos, filter) {
  switch (filter) {
    case 'bw':    return photos.filter(p => p.meta.isBlackAndWhite === true);
    case 'color': return photos.filter(p => p.meta.isBlackAndWhite === false);
    default:      return photos;
  }
}

// ── Column counts ─────────────────────────────────────────────
function getGridCols() {
  if (window.innerWidth >= 1024) return 3;
  if (window.innerWidth >= 640)  return 2;
  return 1;
}

function getContactCols() {
  if (window.innerWidth >= 1024) return 8;
  if (window.innerWidth >= 640)  return 6;
  return 4;
}

// ── Masonry ──────────────────────────────────────────────────
function layoutMasonry() {
  const cards = [...galleryGrid.querySelectorAll('.photo-card')];
  if (!cards.length) return;

  const cols = getGridCols();
  const gap = 12;
  const w = galleryGrid.offsetWidth;
  const colW = (w - gap * (cols - 1)) / cols;
  const heights = new Array(cols).fill(0);

  cards.forEach(card => {
    const col = heights.indexOf(Math.min(...heights));
    card.style.left  = col * (colW + gap) + 'px';
    card.style.top   = heights[col] + 'px';
    card.style.width = colW + 'px';
    heights[col] += card.offsetHeight + gap;
  });

  galleryGrid.style.height = Math.max(...heights) + 'px';
}

// ── Render grid ───────────────────────────────────────────────
function renderGrid(photos) {
  galleryGrid.innerHTML = '';

  if (!photos.length) { showEmpty(); return; }

  hideEmpty();

  const frag = document.createDocumentFragment();
  let loadedCount = 0;
  const threshold = Math.min(photos.length, getGridCols() * 3);

  photos.forEach((photo, idx) => {
    const card = document.createElement('div');
    card.className = 'photo-card';
    card.dataset.file = photo.file;

    card.innerHTML = `
      <div class="photo-wrapper">
        <img class="photo-blur" src="${photo.blur}" alt="" />
        <img class="photo-thumb"
             src="photos/thumbs/${photo.file}"
             loading="lazy"
             alt="${photo.meta.camera} \u2014 ${photo.meta.film} \u2014 ${photo.meta.location} ${photo.meta.year}" />
      </div>
      <div class="photo-meta">
        <div class="meta-camera">${photo.meta.camera.toUpperCase()}</div>
        <div class="meta-detail">${photo.meta.film} \u00B7 ${photo.meta.location}</div>
        <div class="meta-year">${photo.meta.year}</div>
      </div>`;

    const thumb = card.querySelector('.photo-thumb');
    thumb.addEventListener('load', () => {
      thumb.classList.add('loaded');
      loadedCount++;
      if (loadedCount >= threshold) layoutMasonry();
    }, { once: true });

    card.addEventListener('click', () => openLightbox(idx));
    frag.appendChild(card);
  });

  galleryGrid.appendChild(frag);

  // Fallback layout after short delay
  setTimeout(layoutMasonry, 400);
}

// ── Render contact sheet ──────────────────────────────────────
function renderContactSheet(photos) {
  contactSheet.innerHTML = '';

  if (!photos.length) { showEmpty(); return; }

  hideEmpty();

  const cols = getContactCols();
  const grid = document.createElement('div');
  grid.className = 'contact-grid';
  grid.style.setProperty('--contact-cols', cols);

  photos.forEach((photo, idx) => {
    const cell = document.createElement('div');
    cell.className = 'contact-cell';

    cell.innerHTML = `
      <img src="photos/thumbs/${photo.file}"
           loading="lazy"
           alt="${photo.meta.camera} \u2014 ${photo.meta.location} ${photo.meta.year}" />
      <span class="frame-num">${photo.meta.seq}</span>`;

    cell.addEventListener('click', () => openLightbox(idx));
    grid.appendChild(cell);
  });

  contactSheet.appendChild(grid);
}

// ── Empty state ───────────────────────────────────────────────
function showEmpty() { emptyEl.style.display = 'block'; }
function hideEmpty() { emptyEl.style.display = 'none'; }

// ── Full re-render ────────────────────────────────────────────
function rerender() {
  filteredPhotos = applyFilter(sortPhotos(allPhotos, activeSort), activeFilter);
  hideEmpty();

  if (activeView === 'grid') {
    galleryGrid.style.display = 'block';
    contactSheet.style.display = 'none';
    renderGrid(filteredPhotos);
  } else {
    galleryGrid.style.display = 'none';
    contactSheet.style.display = 'block';
    renderContactSheet(filteredPhotos);
  }
}

// ── Set filter ────────────────────────────────────────────────
function setFilter(filter) {
  activeFilter = filter;
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.filter === filter);
  });
  rerender();
  updateURL();
}

// ── Set sort ──────────────────────────────────────────────────
function setSort(sort) {
  activeSort = sort;
  document.querySelectorAll('.sort-btn').forEach(btn => {
    const isActive = btn.dataset.sort === sort;
    btn.classList.toggle('active', isActive);
    const arrow = btn.querySelector('.sort-arrow');
    if (arrow) arrow.style.display = isActive ? 'inline' : 'none';
  });
  rerender();
  updateURL();
}

// ── Set view ──────────────────────────────────────────────────
function setView(view) {
  activeView = view;
  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });

  if (view === 'grid') {
    galleryGrid.style.display = 'block';
    contactSheet.style.display = 'none';
    renderGrid(filteredPhotos);
  } else {
    galleryGrid.style.display = 'none';
    contactSheet.style.display = 'block';
    renderContactSheet(filteredPhotos);
  }

  updateURL();
}

// ── URL state ─────────────────────────────────────────────────
function updateURL() {
  const params = new URLSearchParams();
  if (activeFilter !== 'all')  params.set('filter', activeFilter);
  if (activeSort   !== 'date') params.set('sort',   activeSort);
  if (activeView   !== 'grid') params.set('view',   activeView);
  const url = params.toString() ? `?${params}` : location.pathname;
  history.replaceState(null, '', url);
}

function restoreFromURL() {
  const params = new URLSearchParams(location.search);
  activeFilter = params.get('filter') || 'all';
  activeSort   = params.get('sort')   || 'date';
  activeView   = params.get('view')   || 'grid';

  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.filter === activeFilter);
  });
  document.querySelectorAll('.sort-btn').forEach(btn => {
    const isActive = btn.dataset.sort === activeSort;
    btn.classList.toggle('active', isActive);
    const arrow = btn.querySelector('.sort-arrow');
    if (arrow) arrow.style.display = isActive ? 'inline' : 'none';
  });
  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === activeView);
  });

  return params.get('photo') ? params.get('photo') + '.jpg' : null;
}

// ── Lightbox ──────────────────────────────────────────────────
function openLightbox(idx) {
  lightboxIndex = idx;
  const photo = filteredPhotos[idx];

  lightboxEl.style.display = 'flex';
  document.body.style.overflow = 'hidden';

  // Blur placeholder first
  lightboxBlur.src = photo.blur;
  lightboxBlur.style.display = 'block';
  lightboxImg.classList.remove('loaded');
  lightboxImg.src = '';

  // Load full-res
  const fullImg = new Image();
  fullImg.onload = () => {
    lightboxImg.src = fullImg.src;
    lightboxImg.classList.add('loaded');
    lightboxBlur.style.display = 'none';
  };
  fullImg.src = `photos/${photo.file}`;

  lightboxMeta.textContent = [
    photo.meta.camera.toUpperCase(),
    photo.meta.film.toUpperCase(),
    photo.meta.location.toUpperCase(),
    photo.meta.year,
  ].join('  |  ');

  lightboxCount.textContent = `${idx + 1} / ${filteredPhotos.length}`;

  renderStrip(idx);

  // Push state so Back closes lightbox
  const base = photo.file.replace(/\.jpe?g$/i, '');
  const params = new URLSearchParams(location.search);
  params.set('photo', base);
  history.pushState({ lightbox: true }, '', `?${params}`);
}

function closeLightbox() {
  lightboxEl.style.display = 'none';
  document.body.style.overflow = '';
  lightboxImg.src = '';
  lightboxBlur.src = '';
  lightboxIndex = -1;
  if (history.state && history.state.lightbox) history.back();
}

function closeLightboxSilent() {
  lightboxEl.style.display = 'none';
  document.body.style.overflow = '';
  lightboxImg.src = '';
  lightboxBlur.src = '';
  lightboxIndex = -1;
}

function navigateLightbox(dir) {
  const next = lightboxIndex + dir;
  if (next < 0 || next >= filteredPhotos.length) return;
  openLightbox(next);
}

// ── Strip ─────────────────────────────────────────────────────
function renderStrip(activeIdx) {
  lightboxStrip.innerHTML = '';

  filteredPhotos.forEach((photo, idx) => {
    const img = document.createElement('img');
    img.className = 'strip-thumb' + (idx === activeIdx ? ' active' : '');
    img.src = `photos/thumbs/${photo.file}`;
    img.loading = 'lazy';
    img.alt = '';
    img.addEventListener('click', () => openLightbox(idx));
    lightboxStrip.appendChild(img);
  });

  const active = lightboxStrip.querySelector('.strip-thumb.active');
  if (active) active.scrollIntoView({ block: 'nearest', inline: 'center' });
}

// ── Touch / swipe ─────────────────────────────────────────────
let touchX = 0, touchY = 0;

lightboxEl.addEventListener('touchstart', e => {
  touchX = e.touches[0].clientX;
  touchY = e.touches[0].clientY;
}, { passive: true });

lightboxEl.addEventListener('touchend', e => {
  const dx = e.changedTouches[0].clientX - touchX;
  const dy = e.changedTouches[0].clientY - touchY;
  if (Math.abs(dx) > Math.abs(dy)) {
    if (Math.abs(dx) > 50) navigateLightbox(dx < 0 ? 1 : -1);
  } else if (dy > 80) {
    closeLightbox();
  }
}, { passive: true });

// ── Keyboard ──────────────────────────────────────────────────
document.addEventListener('keydown', e => {
  if (lightboxEl.style.display !== 'flex') return;
  if (e.key === 'ArrowLeft')  navigateLightbox(-1);
  if (e.key === 'ArrowRight') navigateLightbox(1);
  if (e.key === 'Escape')     closeLightbox();
});

// ── Popstate ──────────────────────────────────────────────────
window.addEventListener('popstate', () => {
  const params = new URLSearchParams(location.search);
  if (params.has('photo')) {
    const filename = params.get('photo') + '.jpg';
    const idx = filteredPhotos.findIndex(p => p.file === filename);
    if (idx !== -1) openLightbox(idx);
  } else {
    closeLightboxSilent();
  }
});

// ── Resize ────────────────────────────────────────────────────
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (activeView === 'grid') layoutMasonry();
    else renderContactSheet(filteredPhotos);
  }, 150);
});

// ── Lightbox close button & overlay click ─────────────────────
document.getElementById('lightbox-close').addEventListener('click', closeLightbox);
document.getElementById('lightbox-prev').addEventListener('click', () => navigateLightbox(-1));
document.getElementById('lightbox-next').addEventListener('click', () => navigateLightbox(1));

lightboxEl.addEventListener('click', e => {
  if (e.target === lightboxEl) closeLightbox();
});

// ── Filter / sort / view buttons ──────────────────────────────
document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => setFilter(btn.dataset.filter));
});
document.querySelectorAll('.sort-btn').forEach(btn => {
  btn.addEventListener('click', () => setSort(btn.dataset.sort));
});
document.querySelectorAll('.view-btn').forEach(btn => {
  btn.addEventListener('click', () => setView(btn.dataset.view));
});

// ── Init ──────────────────────────────────────────────────────
async function init() {
  loadingEl.style.display = 'block';
  galleryGrid.style.display = 'none';
  contactSheet.style.display = 'none';
  emptyEl.style.display = 'none';

  let pendingPhoto = null;

  try {
    const res = await fetch('photos.json');
    if (!res.ok) throw new Error('fetch failed');
    const data = await res.json();

    allPhotos = (data.photos || []).map(p => ({
      ...p,
      meta: parsePhotoMeta(p.file),
    }));

    pendingPhoto = restoreFromURL();

    filteredPhotos = applyFilter(sortPhotos(allPhotos, activeSort), activeFilter);

    loadingEl.style.display = 'none';

    if (allPhotos.length === 0) {
      showEmpty();
      return;
    }

    if (activeView === 'grid') {
      galleryGrid.style.display = 'block';
      renderGrid(filteredPhotos);
    } else {
      contactSheet.style.display = 'block';
      renderContactSheet(filteredPhotos);
    }

    if (pendingPhoto) {
      const idx = filteredPhotos.findIndex(p => p.file === pendingPhoto);
      if (idx !== -1) setTimeout(() => openLightbox(idx), 150);
    }

  } catch (err) {
    loadingEl.style.display = 'none';
    showEmpty();
  }
}

document.addEventListener('DOMContentLoaded', init);
