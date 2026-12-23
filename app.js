/* DahalFlix – app.js */
(function () {
  'use strict';

  /* ── Stremio login ───────────────────────────────────────────── */
  const loginUrl = 'https://web.stremio.com/#/intro?form=login';
  let direct = false;
  try { direct = localStorage.getItem('stremioDirect') === '1'; } catch (_) { /* Storage may be disabled. */ }

  /* ── helpers ─────────────────────────────────────────────────── */
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  function svgUse(id, size) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('width', size || 24);
    s.setAttribute('height', size || 24);
    s.setAttribute('aria-hidden', 'true');
    s.classList.add('service');
    const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    u.setAttribute('href', '#' + id);
    s.appendChild(u);
    return s;
  }

  /* ── YouTube helpers ─────────────────────────────────────────── */
  function ytThumb(id) {
    return 'https://i.ytimg.com/vi/' + id + '/maxresdefault.jpg';
  }
  function ytThumbFallback(id) {
    return 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg';
  }
  function ytEmbed(id) {
    return 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1';
  }
  function ytWatch(id) {
    return 'https://www.youtube.com/watch?v=' + id;
  }
  function stremioDetail(id) {
    return 'https://web.stremio.com/#/detail/movie/' + id;
  }
  function ytSearchUrl(q) {
    return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);
  }
  function stremioSearchUrl(q) {
    return 'https://web.stremio.com/#/search?search=' + encodeURIComponent(q);
  }

  /* Check if a string is a valid https://web.stremio.com URL */
  function isStremioUrl(str) {
    try {
      const u = new URL(str);
      return u.protocol === 'https:' && u.origin === 'https://web.stremio.com' && !u.username && !u.password;
    } catch (_) { return false; }
  }

  /* Validate a YouTube URL (including shorts, youtu.be, watch?v=) */
  function extractYtId(url) {
    try {
      const u = new URL(url);
      const host = u.hostname.replace(/^www\./, '');
      if (host === 'youtu.be') {
        const id = u.pathname.slice(1);
        return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
      }
      if (host === 'youtube.com' || host === 'm.youtube.com') {
        // /watch?v=ID
        const v = u.searchParams.get('v');
        if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
        // /shorts/ID, /embed/ID
        const m = u.pathname.match(/^\/(?:shorts|embed|v)\/([A-Za-z0-9_-]{11})(?:\/|$)/);
        if (m) return m[1];
      }
    } catch (_) { /* not a valid URL */ }
    return null;
  }

  /* ── Player dialog ───────────────────────────────────────────── */
  const playerDlg = $('#player');
  const embedDiv = $('#embed');
  const videoTitleEl = $('#videoTitle');
  const externalLink = $('#external');

  function renderPlayerDialog(service, embedSrc, externalHref, title, ariaLabel, extText) {
    videoTitleEl.textContent = title || '';
    externalLink.href = externalHref;
    externalLink.target = service === 'stremio' ? '_self' : '_blank';
    externalLink.textContent = embedSrc === loginUrl ? 'Log in directly' : extText;
    playerDlg.setAttribute('aria-label', ariaLabel);
    playerDlg.dataset.service = service;
    if (playerLoginBtn) playerLoginBtn.hidden = service !== 'stremio' || embedSrc === loginUrl;
    embedDiv.innerHTML = '';
    const iframe = document.createElement('iframe');
    iframe.src = embedSrc;
    iframe.allow = 'fullscreen; autoplay; encrypted-media; picture-in-picture';
    // Let Stremio ask the browser for access to the local Stremio Service.
    if (service === 'stremio') iframe.allow += '; loopback-network https://web.stremio.com';
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.title = title || ariaLabel;
    iframe.style.cssText = 'width:100%;height:100%;border:0';
    embedDiv.appendChild(iframe);
    if (!playerDlg.open) playerDlg.showModal();
  }

  function openPlayer(ytId, title) {
    renderPlayerDialog('youtube', ytEmbed(ytId), ytWatch(ytId), title, 'YouTube player', 'Open in YouTube');
  }

  function openStremio(url, title) {
    if (finderDlg.open) finderDlg.close();
    if (direct) { location.assign(url); return; }
    renderPlayerDialog('stremio', url, url, title || 'Stremio', 'Stremio player', 'Open in Stremio');
  }

  function closePlayer() {
    embedDiv.innerHTML = '';
    playerDlg.close();
  }

  playerDlg.querySelector('.close').addEventListener('click', closePlayer);
  playerDlg.addEventListener('click', function (e) {
    if (e.target === playerDlg) closePlayer();
  });
  playerDlg.addEventListener('close', function () { embedDiv.innerHTML = ''; });

  const playerLoginBtn = $('#playerLogin');
  if (playerLoginBtn) {
    playerLoginBtn.addEventListener('click', function () {
      openStremio(loginUrl, 'Stremio login');
    });
  }

  /* Delegated click handler for Stremio anchors (normal left clicks only) */
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    const a = e.target.closest('a[href]');
    if (!a || a === externalLink || !isStremioUrl(a.href)) return;
    e.preventDefault();
    /* Derive title from context */
    const title = a === watchLink ? titleEl.textContent : a.querySelector('strong')?.textContent;
    openStremio(a.href, title);
  });

  /* ── Finder dialog ────────────────────────────────────────────── */
  const finderDlg = $('#finder');
  const queryInput = $('#query');
  const matchesDiv = $('#matches');
  const choicesDiv = $('#choices');
  const searchForm = $('#searchForm');

  function openFinder() {
    finderDlg.showModal();
    queryInput.value = '';
    matchesDiv.innerHTML = '';
    choicesDiv.innerHTML = '';
    queryInput.focus();
  }

  function closeFinder() {
    finderDlg.close();
  }

  finderDlg.querySelector('.close').addEventListener('click', closeFinder);
  finderDlg.addEventListener('click', function (e) {
    if (e.target === finderDlg) closeFinder();
  });

  $('#search').addEventListener('click', openFinder);

  /* Build a card for a video or movie */
  function makeVideoCard(video) {
    const btn = document.createElement('button');
    btn.className = 'card';
    btn.type = 'button';
    const art = document.createElement('span');
    art.className = 'art';
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.src = ytThumb(video.id);
    img.alt = '';
    img.onerror = function () { this.onerror = null; this.src = ytThumbFallback(video.id); };
    art.appendChild(img);
    if (video.duration) {
      const dur = document.createElement('span');
      dur.className = 'duration';
      dur.textContent = video.duration;
      art.appendChild(dur);
    }
    const strong = document.createElement('strong');
    strong.textContent = video.title;
    const small = document.createElement('small');
    small.textContent = video.channel || '';
    btn.appendChild(art);
    btn.appendChild(strong);
    btn.appendChild(small);
    btn.addEventListener('click', function () {
      closeFinder();
      openPlayer(video.id, video.title);
    });
    return btn;
  }

  function makeMovieCard(movie) {
    const a = document.createElement('a');
    a.className = 'card';
    a.href = stremioDetail(movie.id);
    a.rel = 'noopener';
    const art = document.createElement('span');
    art.className = 'art';
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.src = 'https://images.metahub.space/poster/small/' + movie.id + '/img';
    img.alt = '';
    art.appendChild(img);
    const strong = document.createElement('strong');
    strong.textContent = movie.title;
    const small = document.createElement('small');
    small.textContent = movie.year || '';
    a.appendChild(art);
    a.appendChild(strong);
    a.appendChild(small);
    return a;
  }

  /* Live filter on query input */
  queryInput.addEventListener('input', function () {
    const raw = queryInput.value.trim();
    const q = raw.toLowerCase();
    matchesDiv.innerHTML = '';
    choicesDiv.innerHTML = '';

    if (!q) return;

    /* Check if query is a YouTube link */
    const ytId = extractYtId(raw);
    if (ytId) {
      const action = document.createElement('a');
      action.className = 'action';
      action.href = '#';
      action.textContent = '▶ Play video';
      action.addEventListener('click', function (e) {
        e.preventDefault();
        closeFinder();
        openPlayer(ytId, '');
      });
      choicesDiv.appendChild(action);
      return;
    }

    /* Check if query is a Stremio URL */
    if (isStremioUrl(raw)) {
      const action = document.createElement('a');
      action.className = 'action';
      action.href = raw;
      action.textContent = '▶ Play in Stremio';
      choicesDiv.appendChild(action);
      return;
    }

    /* Filter catalog */
    const matchedVideos = (typeof videos !== 'undefined' ? videos : []).filter(function (v) {
      return v.title.toLowerCase().includes(q) || (v.channel && v.channel.toLowerCase().includes(q));
    });
    const matchedMovies = (typeof movies !== 'undefined' ? movies : []).filter(function (m) {
      return m.title.toLowerCase().includes(q);
    });

    matchedVideos.forEach(function (v) { matchesDiv.appendChild(makeVideoCard(v)); });
    matchedMovies.forEach(function (m) { matchesDiv.appendChild(makeMovieCard(m)); });

    /* Search action links */
    const ytAction = document.createElement('a');
    ytAction.className = 'action';
    ytAction.href = ytSearchUrl(raw);
    ytAction.target = '_blank';
    ytAction.rel = 'noopener';
    ytAction.textContent = 'Search YouTube';
    choicesDiv.appendChild(ytAction);

    const stAction = document.createElement('a');
    stAction.className = 'action';
    stAction.href = stremioSearchUrl(raw);
    stAction.target = '_blank';
    stAction.rel = 'noopener';
    stAction.textContent = 'Search Stremio';
    choicesDiv.appendChild(stAction);
  });

  searchForm.addEventListener('submit', function (e) {
    e.preventDefault();
    const q = queryInput.value.trim();
    if (!q) return;
    const ytId = extractYtId(q);
    if (ytId) {
      closeFinder();
      openPlayer(ytId, '');
    } else if (isStremioUrl(q)) {
      openStremio(q, 'Stremio');
    } else if (document.body.dataset.page === 'stremio') {
      openStremio(stremioSearchUrl(q), 'Stremio search');
    } else {
      location.href = ytSearchUrl(q);
    }
  });

  /* ── Hero slider ──────────────────────────────────────────────── */
  const heroSection = $('#hero');
  const backdropImg = $('#backdrop');
  const titleEl = $('#title');
  const metaEl = $('#meta');
  const descEl = $('#description');
  const watchLink = $('#watch');
  const trailerLink = $('#trailer');
  const dotsContainer = $('#dots');
  const prevBtn = $('#previous');
  const nextBtn = $('#next');

  let heroIndex = 0;
  let featuredMovies = [];

  function initHero() {
    if (typeof movies === 'undefined') return;
    featuredMovies = movies.slice(0, 4);
    if (!featuredMovies.length) return;

    /* Build dots */
    dotsContainer.innerHTML = '';
    featuredMovies.forEach(function (_, i) {
      const btn = document.createElement('button');
      btn.setAttribute('aria-label', 'Show movie ' + (i + 1));
      btn.addEventListener('click', function () { showHero(i); });
      dotsContainer.appendChild(btn);
    });

    showHero(0);
  }

  function showHero(idx) {
    if (!featuredMovies.length) return;
    heroIndex = ((idx % featuredMovies.length) + featuredMovies.length) % featuredMovies.length;
    const m = featuredMovies[heroIndex];

    /* Backdrop */
    backdropImg.src = 'assets/' + m.id + '.jpg';
    if (heroIndex === 0) {
      backdropImg.classList.add('mirror');
    } else {
      backdropImg.classList.remove('mirror');
    }

    /* Title */
    titleEl.textContent = m.title;

    /* Meta: year, runtime, genre, rating */
    metaEl.innerHTML = '';
    const spans = [m.year, m.runtime, m.genre, m.rating];
    spans.forEach(function (val, i) {
      if (i > 0) {
        const dot = document.createElement('span');
        dot.className = 'dot';
        dot.setAttribute('aria-hidden', 'true');
        dot.textContent = '·';
        metaEl.appendChild(dot);
      }
      const span = document.createElement('span');
      if (i === 3) span.className = 'rating';
      span.textContent = val || '';
      metaEl.appendChild(span);
    });

    /* Description */
    descEl.textContent = m.description || '';

    /* Watch link */
    watchLink.href = stremioDetail(m.id);

    /* Trailer link */
    if (m.trailer) {
      trailerLink.style.display = '';
      trailerLink.href = ytWatch(m.trailer);
      trailerLink.onclick = function (e) {
        e.preventDefault();
        openPlayer(m.trailer, m.title + ' – Trailer');
      };
    } else {
      trailerLink.style.display = 'none';
    }

    /* Dots aria-current */
    const dots = dotsContainer.querySelectorAll('button');
    dots.forEach(function (d, i) {
      if (i === heroIndex) {
        d.setAttribute('aria-current', 'true');
      } else {
        d.removeAttribute('aria-current');
      }
    });
  }

  prevBtn.addEventListener('click', function () { showHero(heroIndex - 1); });
  nextBtn.addEventListener('click', function () { showHero(heroIndex + 1); });

  /* ── Shelf builder ────────────────────────────────────────────── */
  function buildShelf(title, iconId, cards, railClass) {
    const section = document.createElement('section');
    section.className = 'shelf';

    const rowHead = document.createElement('div');
    rowHead.className = 'row-head';

    const h2 = document.createElement('h2');
    h2.appendChild(svgUse(iconId, 24));
    h2.appendChild(document.createTextNode(' ' + title));
    rowHead.appendChild(h2);

    const controls = document.createElement('div');
    controls.className = 'row-controls';

    const leftBtn = document.createElement('button');
    leftBtn.setAttribute('aria-label', 'Scroll left');
    leftBtn.appendChild(svgUse('left', 20));
    leftBtn.addEventListener('click', function () {
      rail.scrollBy({ left: -rail.clientWidth, behavior: 'smooth' });
    });

    const rightBtn = document.createElement('button');
    rightBtn.setAttribute('aria-label', 'Scroll right');
    rightBtn.appendChild(svgUse('right', 20));
    rightBtn.addEventListener('click', function () {
      rail.scrollBy({ left: rail.clientWidth, behavior: 'smooth' });
    });

    controls.appendChild(leftBtn);
    controls.appendChild(rightBtn);
    rowHead.appendChild(controls);
    section.appendChild(rowHead);

    const rail = document.createElement('div');
    rail.className = 'rail' + (railClass ? ' ' + railClass : '');
    cards.forEach(function (c) { rail.appendChild(c); });
    section.appendChild(rail);

    /* Disabled states on scroll/resize */
    function updateDisabled() {
      controls.hidden = rail.scrollWidth <= rail.clientWidth + 1;
      leftBtn.disabled = rail.scrollLeft <= 0;
      rightBtn.disabled = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 1;
    }
    rail.addEventListener('scroll', updateDisabled);
    window.addEventListener('resize', updateDisabled, { signal: pageEvents.signal });
    /* Initial check after render */
    requestAnimationFrame(updateDisabled);

    return section;
  }

  /* ── Page rendering ───────────────────────────────────────────── */
  const shelvesContainer = $('#shelves');
  const navLinks = $$('#main-nav a');

  function setActiveNav(page) {
    navLinks.forEach(function (a) {
      if (a.dataset.page === page) {
        a.setAttribute('aria-current', 'page');
      } else {
        a.removeAttribute('aria-current');
      }
    });
  }

  function renderHome() {
    document.body.dataset.page = 'home';
    heroSection.style.display = '';
    shelvesContainer.innerHTML = '';

    if (typeof movies === 'undefined') return;

    /* YouTube shelf */
    const ytCards = (typeof videos !== 'undefined' ? videos : []).map(makeVideoCard);
    if (ytCards.length) {
      shelvesContainer.appendChild(buildShelf('YouTube', 'youtube', ytCards, ''));
    }

    /* Stremio shelf */
    const movieCards = movies.map(makeMovieCard);
    if (movieCards.length) {
      shelvesContainer.appendChild(buildShelf('Stremio', 'stremio', movieCards, 'posters'));
    }
  }

  function renderYouTube() {
    document.body.dataset.page = 'youtube';
    heroSection.style.display = 'none';
    shelvesContainer.innerHTML = '';

    if (typeof videos === 'undefined') return;

    /* Page tools */
    const tools = document.createElement('div');
    tools.className = 'page-tools';
    const h1 = document.createElement('h1');
    h1.textContent = 'YouTube';
    tools.appendChild(h1);
    const openLink = document.createElement('a');
    openLink.className = 'action';
    openLink.href = 'https://www.youtube.com';
    openLink.target = '_blank';
    openLink.rel = 'noopener';
    openLink.textContent = 'Open YouTube';
    tools.appendChild(openLink);
    shelvesContainer.appendChild(tools);

    /* Group videos by category */
    const cats = {};
    videos.forEach(function (v) {
      const cat = v.category || 'Other';
      if (!cats[cat]) cats[cat] = [];
      cats[cat].push(v);
    });

    Object.keys(cats).forEach(function (cat) {
      const cards = cats[cat].map(makeVideoCard);
      shelvesContainer.appendChild(buildShelf(cat, 'youtube', cards, ''));
    });

    /* Trailers shelf from first 4 movies */
    if (typeof movies !== 'undefined') {
      const trailerMovies = movies.slice(0, 4).filter(function (m) { return m.trailer; });
      if (trailerMovies.length) {
        const trailerCards = trailerMovies.map(function (m) {
          const btn = document.createElement('button');
          btn.className = 'card';
          btn.type = 'button';
          const art = document.createElement('span');
          art.className = 'art';
          const img = document.createElement('img');
          img.loading = 'lazy';
          img.src = ytThumb(m.trailer);
          img.alt = '';
          img.onerror = function () { this.onerror = null; this.src = ytThumbFallback(m.trailer); };
          art.appendChild(img);
          const strong = document.createElement('strong');
          strong.textContent = m.title;
          const small = document.createElement('small');
          small.textContent = m.year || '';
          btn.appendChild(art);
          btn.appendChild(strong);
          btn.appendChild(small);
          btn.addEventListener('click', function () {
            openPlayer(m.trailer, m.title + ' – Trailer');
          });
          return btn;
        });
        shelvesContainer.appendChild(buildShelf('Trailers', 'youtube', trailerCards, ''));
      }
    }
  }

  function renderStremio() {
    document.body.dataset.page = 'stremio';
    heroSection.style.display = 'none';
    shelvesContainer.innerHTML = '';

    if (typeof movies === 'undefined') return;

    /* Page tools */
    const tools = document.createElement('div');
    tools.className = 'page-tools';
    const h1 = document.createElement('h1');
    h1.textContent = 'Stremio';
    tools.appendChild(h1);
    const openLink = document.createElement('a');
    openLink.className = 'action';
    openLink.href = 'https://web.stremio.com';
    openLink.target = '_blank';
    openLink.rel = 'noopener';
    openLink.textContent = 'Open Stremio';
    tools.appendChild(openLink);
    const loginBtn = document.createElement('button');
    loginBtn.className = 'login-action';
    loginBtn.type = 'button';
    loginBtn.textContent = 'Log in';
    loginBtn.addEventListener('click', function () {
      openStremio(loginUrl, 'Stremio login');
    });
    tools.appendChild(loginBtn);
    shelvesContainer.appendChild(tools);

    const directLabel = document.createElement('label');
    directLabel.className = 'direct-mode';
    const directCheckbox = document.createElement('input');
    directCheckbox.type = 'checkbox';
    directCheckbox.checked = direct;
    directCheckbox.addEventListener('change', function () {
      direct = directCheckbox.checked;
      try { localStorage.setItem('stremioDirect', direct ? '1' : '0'); } catch (_) { /* Storage may be disabled. */ }
    });
    directLabel.appendChild(directCheckbox);
    directLabel.appendChild(document.createTextNode(' Open Stremio in this tab instead of the player'));
    shelvesContainer.appendChild(directLabel);

    /* Group movies by genre */
    const genres = {};
    movies.forEach(function (m) {
      const g = m.genre || 'Other';
      if (!genres[g]) genres[g] = [];
      genres[g].push(m);
    });

    Object.keys(genres).forEach(function (genre) {
      const cards = genres[genre].map(makeMovieCard);
      shelvesContainer.appendChild(buildShelf(genre, 'stremio', cards, 'posters'));
    });
  }

  /* ── Hash routing ─────────────────────────────────────────────── */
  let pageEvents;
  function navigate() {
    pageEvents?.abort();
    pageEvents = new AbortController();
    const hash = location.hash.replace('#', '') || 'home';
    setActiveNav(hash);
    window.scrollTo(0, 0);

    switch (hash) {
      case 'youtube': renderYouTube(); break;
      case 'stremio': renderStremio(); break;
      default: renderHome(); break;
    }
  }

  window.addEventListener('hashchange', navigate);

  /* ── Clock ────────────────────────────────────────────────────── */
  const clockEl = $('#clock');

  function updateClock() {
    const now = new Date();
    clockEl.textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
  }

  updateClock();
  setInterval(updateClock, 30000);

  /* ── Fullscreen toggle ────────────────────────────────────────── */
  const fsBtn = $('#fullscreen');
  const fsEnter = fsBtn.querySelector('.fs-enter');
  const fsExit = fsBtn.querySelector('.fs-exit');

  if (!document.fullscreenEnabled && !document.webkitFullscreenEnabled) {
    fsBtn.style.display = 'none';
  } else {
    fsBtn.addEventListener('click', function () {
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        const el = document.documentElement;
        (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
      } else {
        (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      }
    });

    function onFsChange() {
      const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
      fsBtn.setAttribute('aria-pressed', String(isFs));
      fsEnter.style.display = isFs ? 'none' : '';
      fsExit.style.display = isFs ? '' : 'none';
    }

    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
  }

  /* ── Init ─────────────────────────────────────────────────────── */
  initHero();
  navigate();
})();
