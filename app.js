/* ==========================================================================
   ألحان عيد الميلاد المجيد — App Logic
   ========================================================================== */
(() => {
  'use strict';

  const CATEGORIES = [
    { id: 'all',          label: 'الكل',                 icon: '☩' },
    { id: 'paramoun',     label: 'البرمون',              icon: '✦' },
    { id: 'vespers',      label: 'عشية العيد',           icon: '☽' },
    { id: 'doxologies',   label: 'الذكصولوجيات',         icon: '❖' },
    { id: 'matins',       label: 'باكر العيد',           icon: '☀' },
    { id: 'liturgy',      label: 'القداس الإلهي',        icon: '✟' },
    { id: 'distribution', label: 'التوزيع',              icon: '♪' }
  ];

  const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

  const HYMNS = [
    ...(window.NATIVITY_HYMNS_PART1 || []),
    ...(window.NATIVITY_HYMNS_PART2 || [])
  ];

  const STORAGE_KEYS = {
    favs: 'nativity_hymns_favs_v1',
    theme: 'nativity_hymns_theme_v1',
    scale: 'nativity_hymns_scale_v1',
    cols: 'nativity_hymns_cols_v1'
  };

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }
  function saveJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }

  const state = {
    category: 'all',
    search: '',
    onlyFavorites: false,
    activeHymnId: null,
    favorites: new Set(loadJSON(STORAGE_KEYS.favs, [])),
    theme: loadJSON(STORAGE_KEYS.theme, 'light'),
    scale: loadJSON(STORAGE_KEYS.scale, 1),
    cols: loadJSON(STORAGE_KEYS.cols, { coptic: true, copticAr: true, arabic: true }),
    focusMode: false,
    hazzatOpen: false,
    lbZoom: 1
  };

  // DOM References
  const $ = id => document.getElementById(id);
  const homeScreen = $('home-screen');
  const enterAppBtn = $('enter-app-btn');
  const directoryView = $('directory-view');
  const readerView = $('reader-view');
  const hymnGrid = $('hymn-grid');
  const categoryTabs = $('category-tabs');
  const searchInput = $('search-input');
  const searchClear = $('search-clear');
  const resultsCount = $('results-count');
  const emptyState = $('empty-state');
  const emptyMessage = $('empty-message');
  const resetFiltersBtn = $('reset-filters-btn');
  const favoritesToggle = $('favorites-toggle');
  const favCount = $('fav-count');
  const themeToggle = $('theme-toggle');
  const themeLabel = $('theme-label');
  const themeIconMoon = $('theme-icon-moon');
  const themeIconSun = $('theme-icon-sun');
  const fontDec = $('font-dec');
  const fontInc = $('font-inc');
  const brandHomeBtn = $('brand-home-btn');
  const backBtn = $('back-btn');
  const hymnArticle = $('hymn-article');
  const readerFavBtn = $('reader-fav-btn');
  const copyHymnBtn = $('copy-hymn-btn');
  const copyLabel = $('copy-label');
  const focusModeBtn = $('focus-mode-btn');
  const prevHymnBtn = $('prev-hymn-btn');
  const nextHymnBtn = $('next-hymn-btn');
  const prevHymnTitle = $('prev-hymn-title');
  const nextHymnTitle = $('next-hymn-title');
  const toastEl = $('toast');
  const hazzatLightbox = $('hazzat-lightbox');
  const lightboxTitle = $('lightbox-title');
  const lightboxImg = $('lightbox-img');
  const lbZoomVal = $('lb-zoom-val');
  const lbZoomIn = $('lb-zoom-in');
  const lbZoomOut = $('lb-zoom-out');
  const lbZoomReset = $('lb-zoom-reset');
  const lbClose = $('lb-close');

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    const isDark = state.theme === 'dark';
    themeIconMoon.hidden = isDark;
    themeIconSun.hidden = !isDark;
    themeLabel.textContent = isDark ? 'نهاري' : 'ليلي';
    themeToggle.setAttribute('aria-label', isDark ? 'التبديل للوضع النهاري' : 'التبديل للوضع الليلي');
  }

  function applyScale() {
    document.documentElement.style.setProperty('--reader-scale', String(state.scale));
  }

  function updateFavBadge() {
    const n = state.favorites.size;
    favCount.textContent = String(n);
    favCount.hidden = n === 0;
  }

  function normalizeText(str) {
    return (str || '')
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u0300-\u036F\u0304\u0305]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه');
  }

  function getFilteredHymns() {
    const q = normalizeText(state.search.trim());
    return HYMNS.filter(h => {
      if (state.onlyFavorites && !state.favorites.has(h.id)) return false;
      if (state.category !== 'all' && h.category !== state.category) return false;
      if (!q) return true;
      const haystack = normalizeText([
        h.titleAr,
        h.titleCoptic,
        h.subtitle,
        CATEGORY_MAP[h.category]?.label || '',
        ...h.verses.map(v => `${v.coptic || ''} ${v.copticAr || ''} ${v.arabic || ''} ${v.role || ''}`)
      ].join(' '));
      return haystack.includes(q);
    });
  }

  function renderCategoryTabs() {
    categoryTabs.innerHTML = '';

    // When a specific category is selected, hide all other categories
    if (state.category !== 'all') {
      const activeCat = CATEGORY_MAP[state.category];
      if (activeCat) {
        const count = HYMNS.filter(h => h.category === activeCat.id).length;

        const backCatBtn = document.createElement('button');
        backCatBtn.type = 'button';
        backCatBtn.className = 'cat-tab cat-tab-back';
        backCatBtn.setAttribute('aria-label', 'العودة إلى جميع الأقسام');
        backCatBtn.innerHTML = `<span aria-hidden="true">→</span><span>كل الأقسام</span>`;
        backCatBtn.addEventListener('click', () => {
          state.category = 'all';
          renderCategoryTabs();
          renderGrid();
        });
        categoryTabs.appendChild(backCatBtn);

        const activeBtn = document.createElement('button');
        activeBtn.type = 'button';
        activeBtn.className = 'cat-tab active';
        activeBtn.setAttribute('aria-pressed', 'true');
        activeBtn.title = 'اضغط لإظهار جميع الأقسام';
        activeBtn.innerHTML = `<span aria-hidden="true">${activeCat.icon}</span><span>${activeCat.label}</span><span class="cat-count">${count}</span><span class="cat-close" aria-hidden="true">✕</span>`;
        activeBtn.addEventListener('click', () => {
          state.category = 'all';
          renderCategoryTabs();
          renderGrid();
        });
        categoryTabs.appendChild(activeBtn);
        return;
      }
    }

    CATEGORIES.forEach(cat => {
      const count = cat.id === 'all'
        ? HYMNS.length
        : HYMNS.filter(h => h.category === cat.id).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-tab' + (state.category === cat.id ? ' active' : '');
      btn.setAttribute('aria-pressed', String(state.category === cat.id));
      btn.innerHTML = `<span aria-hidden="true">${cat.icon}</span><span>${cat.label}</span><span class="cat-count">${count}</span>`;
      btn.addEventListener('click', () => {
        state.category = cat.id;
        renderCategoryTabs();
        renderGrid();
      });
      categoryTabs.appendChild(btn);
    });
  }

  function escapeHTML(str) {
    return (str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderGrid() {
    const list = getFilteredHymns();
    hymnGrid.innerHTML = '';

    if (list.length === 0) {
      emptyState.hidden = false;
      emptyMessage.textContent = state.onlyFavorites
        ? 'لم تقم بإضافة أي ألحان إلى المفضلة بعد.'
        : 'لا توجد ألحان مطابقة لبحثك.';
      resultsCount.textContent = '0 لحن';
      return;
    }

    emptyState.hidden = true;
    const totalLabel = list.length === HYMNS.length
      ? `عرض جميع الألحان (${list.length} لحناً)`
      : `عرض ${list.length} من أصل ${HYMNS.length} لحناً`;
    resultsCount.textContent = state.onlyFavorites ? `المفضلة: ${list.length}` : totalLabel;

    list.forEach(hymn => {
      const cat = CATEGORY_MAP[hymn.category];
      const isFav = state.favorites.has(hymn.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hymn-card-btn';
      btn.dataset.category = hymn.category;
      btn.dataset.hymnId = hymn.id;
      btn.setAttribute('aria-label', `${hymn.titleAr} — ${hymn.titleCoptic}`);

      btn.innerHTML = `
        <div class="card-top">
          <span class="card-cat">${escapeHTML(cat?.icon || '')} ${escapeHTML(cat?.label || '')}</span>
          <span class="card-badges">
            ${hymn.hazzatImage ? '<span class="card-hazzat-badge" title="يتضمن الهزات اللحنية">♪ الهزات</span>' : ''}
            ${isFav ? '<span class="card-fav-indicator" title="في المفضلة" aria-label="في المفضلة">★</span>' : ''}
          </span>
        </div>
        <h2 class="card-title-ar">${escapeHTML(hymn.titleAr)}</h2>
        <p class="card-title-cop" lang="cop" dir="ltr">${escapeHTML(hymn.titleCoptic)}</p>
        <div class="card-bottom">
          <span>${escapeHTML(hymn.pageRef)}</span>
          <span class="card-open-hint">فتح اللحن ←</span>
        </div>
      `;

      btn.addEventListener('click', () => openHymn(hymn.id));
      hymnGrid.appendChild(btn);
    });
  }

  function syncLangToggleButtons() {
    document.querySelectorAll('.toggle-chip').forEach(btn => {
      const col = btn.dataset.col;
      btn.setAttribute('aria-pressed', String(Boolean(state.cols[col])));
    });
  }

  function renderReader(hymn) {
    const cat = CATEGORY_MAP[hymn.category];
    const hasCoptic = hymn.verses.some(v => v.coptic);
    const hasCopticAr = hymn.verses.some(v => v.copticAr);
    const hasArabic = hymn.verses.some(v => v.arabic);

    const showCoptic = state.cols.coptic && hasCoptic;
    const showCopticAr = state.cols.copticAr && hasCopticAr;
    const showArabic = state.cols.arabic && hasArabic;

    const activeCols = [];
    if (showCoptic) activeCols.push({ key: 'coptic', label: 'القبطي', cls: 'col-coptic', dir: 'ltr', lang: 'cop' });
    if (showCopticAr) activeCols.push({ key: 'copticAr', label: 'القبطي المعرّب', cls: 'col-coptic-ar', dir: 'rtl', lang: 'ar' });
    if (showArabic) activeCols.push({ key: 'arabic', label: 'العربي', cls: 'col-arabic', dir: 'rtl', lang: 'ar' });

    // Fallback if user hid the only available column(s)
    if (activeCols.length === 0) {
      if (hasCoptic) activeCols.push({ key: 'coptic', label: 'القبطي', cls: 'col-coptic', dir: 'ltr', lang: 'cop' });
      if (hasCopticAr) activeCols.push({ key: 'copticAr', label: 'القبطي المعرّب', cls: 'col-coptic-ar', dir: 'rtl', lang: 'ar' });
      if (hasArabic) activeCols.push({ key: 'arabic', label: 'العربي', cls: 'col-arabic', dir: 'rtl', lang: 'ar' });
    }

    const colClass = `cols-${Math.min(activeCols.length, 3)}`;

    const hazzatBtnHTML = hymn.hazzatImage
      ? `
        <div class="hazzat-action-row">
          <button type="button" id="toggle-hazzat-btn" class="hazzat-btn" aria-expanded="${state.hazzatOpen}" aria-controls="hazzat-panel">
            <span aria-hidden="true">♪</span>
            <span>الهزات</span>
            <span class="hazzat-chevron" aria-hidden="true">${state.hazzatOpen ? '▲' : '▼'}</span>
          </button>
        </div>
      `
      : '';

    const hazzatPanelHTML = hymn.hazzatImage
      ? `
        <section id="hazzat-panel" class="hazzat-panel" aria-label="الهزات اللحنية" ${state.hazzatOpen ? '' : 'hidden'}>
          <div class="hazzat-panel-head">
            <span class="hazzat-panel-title">${escapeHTML(hymn.hazzatTitle || 'الهزات اللحنية')}</span>
            <div class="hazzat-panel-actions">
              <button type="button" id="hazzat-fullscreen-btn" class="icon-btn compact" aria-label="تكبير الهزات بملء الشاشة">
                ⤢ تكبير
              </button>
              <button type="button" id="hazzat-hide-btn" class="icon-btn compact" aria-label="إخفاء الهزات">
                إخفاء ✕
              </button>
            </div>
          </div>
          <div class="hazzat-img-wrap">
            <img
              src="${escapeHTML(hymn.hazzatImage)}"
              alt="${escapeHTML(hymn.hazzatTitle || 'الهزات اللحنية')}"
              class="hazzat-img"
              id="hazzat-inline-img"
              loading="lazy"
            />
          </div>
          <p class="hazzat-hint">اضغط على الصورة لتكبيرها بملء الشاشة</p>
        </section>
      `
      : '';

    const notesHTML = hymn.notes && hymn.notes.length
      ? `
        <aside class="rubric-box" aria-label="ملاحظات طقسية">
          <p class="rubric-box-title">✦ ملاحظات طقسية</p>
          <ul>
            ${hymn.notes.map(n => `<li>${escapeHTML(n)}</li>`).join('')}
          </ul>
        </aside>
      `
      : '';

    const headersHTML = activeCols.length > 1
      ? `<div class="columns-header ${colClass}">
          ${activeCols.map(c => `<div>${c.label}</div>`).join('')}
        </div>`
      : '';

    const versesHTML = hymn.verses.map(v => {
      const roleHTML = v.role ? `<div class="verse-role">☩ ${escapeHTML(v.role)}</div>` : '';
      const colsHTML = activeCols.map(c => {
        const val = v[c.key];
        if (!val) return `<div class="verse-col ${c.cls} missing">—</div>`;
        return `<div class="verse-col ${c.cls}" dir="${c.dir}" lang="${c.lang}">${escapeHTML(val)}</div>`;
      }).join('');
      return `<div class="verse-row ${colClass}">${roleHTML}${colsHTML}</div>`;
    }).join('');

    hymnArticle.innerHTML = `
      <header class="article-header">
        <div class="article-meta-row">
          <span class="article-badge">${escapeHTML(cat?.icon || '')} ${escapeHTML(cat?.label || '')}</span>
          <span class="article-page-badge">${escapeHTML(hymn.pageRef)}</span>
        </div>
        <h1 class="article-title-ar">${escapeHTML(hymn.titleAr)}</h1>
        <p class="article-title-cop" lang="cop" dir="ltr">${escapeHTML(hymn.titleCoptic)}</p>
        ${hymn.subtitle ? `<p class="article-subtitle">${escapeHTML(hymn.subtitle)}</p>` : ''}
        ${hazzatBtnHTML}
      </header>
      ${hazzatPanelHTML}
      ${notesHTML}
      <div class="verses-container">
        ${headersHTML}
        ${versesHTML}
      </div>
    `;

    // Wire Hazzat controls if present
    if (hymn.hazzatImage) {
      const toggleBtn = $('toggle-hazzat-btn');
      const panel = $('hazzat-panel');
      const hideBtn = $('hazzat-hide-btn');
      const fsBtn = $('hazzat-fullscreen-btn');
      const inlineImg = $('hazzat-inline-img');

      const setHazzatOpen = open => {
        state.hazzatOpen = open;
        panel.hidden = !open;
        toggleBtn.setAttribute('aria-expanded', String(open));
        const chev = toggleBtn.querySelector('.hazzat-chevron');
        if (chev) chev.textContent = open ? '▲' : '▼';
        if (open) {
          panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      };

      toggleBtn.addEventListener('click', () => setHazzatOpen(!state.hazzatOpen));
      hideBtn.addEventListener('click', () => setHazzatOpen(false));
      fsBtn.addEventListener('click', () => openHazzatLightbox(hymn));
      inlineImg.addEventListener('click', () => openHazzatLightbox(hymn));
    }

    // Update favorite button state
    const isFav = state.favorites.has(hymn.id);
    readerFavBtn.setAttribute('aria-pressed', String(isFav));
    readerFavBtn.setAttribute('aria-label', isFav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة');

    // Update prev / next navigation
    const idx = HYMNS.findIndex(h => h.id === hymn.id);
    const prev = idx > 0 ? HYMNS[idx - 1] : null;
    const next = idx >= 0 && idx < HYMNS.length - 1 ? HYMNS[idx + 1] : null;

    prevHymnBtn.disabled = !prev;
    prevHymnTitle.textContent = prev ? prev.titleAr : '—';
    prevHymnBtn.onclick = prev ? () => openHymn(prev.id) : null;

    nextHymnBtn.disabled = !next;
    nextHymnTitle.textContent = next ? next.titleAr : '—';
    nextHymnBtn.onclick = next ? () => openHymn(next.id) : null;
  }

  function applyLightboxZoom() {
    lightboxImg.style.width = `${Math.round(state.lbZoom * 100)}%`;
    lightboxImg.style.maxWidth = state.lbZoom <= 1 ? '900px' : 'none';
    lbZoomVal.textContent = `${Math.round(state.lbZoom * 100)}%`;
  }

  function openHazzatLightbox(hymn) {
    state.lbZoom = 1;
    lightboxTitle.textContent = hymn.hazzatTitle || 'الهزات اللحنية';
    lightboxImg.src = hymn.hazzatImage;
    lightboxImg.alt = hymn.hazzatTitle || 'الهزات اللحنية';
    applyLightboxZoom();
    hazzatLightbox.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeHazzatLightbox() {
    hazzatLightbox.hidden = true;
    document.body.style.overflow = '';
  }

  lbZoomIn.addEventListener('click', () => {
    state.lbZoom = Math.min(2.6, Number((state.lbZoom + 0.25).toFixed(2)));
    applyLightboxZoom();
  });
  lbZoomOut.addEventListener('click', () => {
    state.lbZoom = Math.max(0.6, Number((state.lbZoom - 0.25).toFixed(2)));
    applyLightboxZoom();
  });
  lbZoomReset.addEventListener('click', () => {
    state.lbZoom = 1;
    applyLightboxZoom();
  });
  lbClose.addEventListener('click', closeHazzatLightbox);
  hazzatLightbox.addEventListener('click', e => {
    if (e.target === hazzatLightbox || e.target.id === 'lightbox-scroll') {
      closeHazzatLightbox();
    }
  });

  function showHomeScreen(updateHash = true) {
    state.activeHymnId = null;
    state.focusMode = false;
    document.body.classList.remove('focus-mode');
    document.body.classList.add('is-home');
    focusModeBtn.setAttribute('aria-pressed', 'false');
    homeScreen.hidden = false;
    directoryView.hidden = true;
    readerView.hidden = true;
    if (updateHash && location.hash) {
      history.pushState(null, '', location.pathname + location.search);
    }
    window.scrollTo({ top: 0 });
  }

  function showDirectory(updateHash = true) {
    state.activeHymnId = null;
    state.focusMode = false;
    document.body.classList.remove('focus-mode', 'is-home');
    focusModeBtn.setAttribute('aria-pressed', 'false');
    homeScreen.hidden = true;
    readerView.hidden = true;
    directoryView.hidden = false;
    renderCategoryTabs();
    renderGrid();
    if (updateHash && location.hash !== '#hymns') {
      history.pushState(null, '', '#hymns');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openHymn(id, updateHash = true) {
    const hymn = HYMNS.find(h => h.id === id);
    if (!hymn) return;
    state.activeHymnId = id;
    state.hazzatOpen = false;
    document.body.classList.remove('is-home');
    homeScreen.hidden = true;
    directoryView.hidden = true;
    readerView.hidden = false;
    syncLangToggleButtons();
    renderReader(hymn);
    if (updateHash && location.hash !== `#${id}`) {
      history.pushState(null, '', `#${id}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function closeReader(updateHash = true) {
    showDirectory(updateHash);
  }

  function toggleFavorite(id) {
    if (state.favorites.has(id)) {
      state.favorites.delete(id);
      showToast('تمت الإزالة من المفضلة');
    } else {
      state.favorites.add(id);
      showToast('تم الحفظ في المفضلة ★');
    }
    saveJSON(STORAGE_KEYS.favs, [...state.favorites]);
    updateFavBadge();
    if (state.activeHymnId === id) {
      const isFav = state.favorites.has(id);
      readerFavBtn.setAttribute('aria-pressed', String(isFav));
    } else {
      renderGrid();
    }
  }

  function copyActiveHymn() {
    const hymn = HYMNS.find(h => h.id === state.activeHymnId);
    if (!hymn) return;
    const lines = [
      `${hymn.titleAr}`,
      `${hymn.titleCoptic}`,
      hymn.subtitle ? `(${hymn.subtitle})` : '',
      '────────────────────'
    ].filter(Boolean);

    hymn.verses.forEach(v => {
      if (v.role) lines.push(`[${v.role}]`);
      if (v.coptic && state.cols.coptic) lines.push(v.coptic);
      if (v.copticAr && state.cols.copticAr) lines.push(v.copticAr);
      if (v.arabic && state.cols.arabic) lines.push(v.arabic);
      lines.push('');
    });

    const text = lines.join('\n').trim();
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        copyLabel.textContent = 'تم النسخ';
        showToast('تم نسخ نص اللحن بنجاح');
        setTimeout(() => { copyLabel.textContent = 'نسخ'; }, 1800);
      }).catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('تم نسخ نص اللحن بنجاح');
    } catch {
      showToast('تعذر النسخ التلقائي');
    }
    ta.remove();
  }

  // Event Listeners
  searchInput.addEventListener('input', () => {
    state.search = searchInput.value;
    searchClear.hidden = !state.search;
    renderGrid();
  });

  searchClear.addEventListener('click', () => {
    searchInput.value = '';
    state.search = '';
    searchClear.hidden = true;
    searchInput.focus();
    renderGrid();
  });

  resetFiltersBtn.addEventListener('click', () => {
    state.search = '';
    state.category = 'all';
    state.onlyFavorites = false;
    searchInput.value = '';
    searchClear.hidden = true;
    favoritesToggle.setAttribute('aria-pressed', 'false');
    renderCategoryTabs();
    renderGrid();
  });

  favoritesToggle.addEventListener('click', () => {
    state.onlyFavorites = !state.onlyFavorites;
    favoritesToggle.setAttribute('aria-pressed', String(state.onlyFavorites));
    if (state.activeHymnId) {
      closeReader();
    } else {
      renderGrid();
    }
  });

  themeToggle.addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    saveJSON(STORAGE_KEYS.theme, state.theme);
    applyTheme();
  });

  fontDec.addEventListener('click', () => {
    state.scale = Math.max(0.8, Number((state.scale - 0.1).toFixed(2)));
    saveJSON(STORAGE_KEYS.scale, state.scale);
    applyScale();
  });

  fontInc.addEventListener('click', () => {
    state.scale = Math.min(1.6, Number((state.scale + 0.1).toFixed(2)));
    saveJSON(STORAGE_KEYS.scale, state.scale);
    applyScale();
  });

  enterAppBtn.addEventListener('click', () => showDirectory());
  brandHomeBtn.addEventListener('click', () => showHomeScreen());
  backBtn.addEventListener('click', () => closeReader());

  readerFavBtn.addEventListener('click', () => {
    if (state.activeHymnId) toggleFavorite(state.activeHymnId);
  });

  copyHymnBtn.addEventListener('click', copyActiveHymn);

  focusModeBtn.addEventListener('click', () => {
    state.focusMode = !state.focusMode;
    document.body.classList.toggle('focus-mode', state.focusMode);
    focusModeBtn.setAttribute('aria-pressed', String(state.focusMode));
  });

  document.querySelectorAll('.toggle-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      const col = btn.dataset.col;
      state.cols[col] = !state.cols[col];
      if (!state.cols.coptic && !state.cols.copticAr && !state.cols.arabic) {
        state.cols[col] = true;
        showToast('يجب إظهار عمود واحد على الأقل');
        return;
      }
      saveJSON(STORAGE_KEYS.cols, state.cols);
      syncLangToggleButtons();
      const hymn = HYMNS.find(h => h.id === state.activeHymnId);
      if (hymn) renderReader(hymn);
    });
  });

  window.addEventListener('popstate', () => {
    const hashId = location.hash.replace('#', '');
    if (hashId === 'hymns') {
      showDirectory(false);
    } else if (hashId && HYMNS.some(h => h.id === hashId)) {
      openHymn(hashId, false);
    } else {
      showHomeScreen(false);
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!hazzatLightbox.hidden) {
        closeHazzatLightbox();
      } else if (state.activeHymnId) {
        if (state.focusMode) {
          state.focusMode = false;
          document.body.classList.remove('focus-mode');
          focusModeBtn.setAttribute('aria-pressed', 'false');
        } else {
          closeReader();
        }
      }
    }
  });

  // Init
  applyTheme();
  applyScale();
  updateFavBadge();
  renderCategoryTabs();
  renderGrid();

  const initialHash = location.hash.replace('#', '');
  if (initialHash === 'hymns') {
    showDirectory(false);
  } else if (initialHash && HYMNS.some(h => h.id === initialHash)) {
    openHymn(initialHash, false);
  } else {
    showHomeScreen(false);
  }
})();
