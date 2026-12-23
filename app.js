/* DahalFlix – app.js */
(function () {
  'use strict';

  /* ── Road Trip & Karaoke constants ───────────────────────────── */
  const TRIP_URL = 'https://new-mexico-tour-2026.web.app';
  const KARAOKE_QUEUE_KEY = 'dahalKaraokeQueueV1';
  const GATEWAY_SESSION_KEY = 'dahalGatewaySessionUrl';
  const GATEWAY_SESSION_EXP_KEY = 'dahalGatewaySessionExp';
  const GATEWAY_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  const GATEWAY_ORIGIN_KEY = 'dahalGatewayOrigin';

  function loadKaraokeQueue() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KARAOKE_QUEUE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.filter(function (x) { return x && typeof x.id === 'string'; }) : [];
    } catch (_) { return []; }
  }
  function saveKaraokeQueue(q) {
    try { localStorage.setItem(KARAOKE_QUEUE_KEY, JSON.stringify(q)); } catch (_) { /* ignore */ }
  }
  function isGatewaySessionUrl(str) {
    return /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.ts\.net:8443\/s\/[A-Za-z0-9_-]{43}\/$/.test(String(str || ''));
  }
  function getGatewaySessionUrl() {
    try {
      const u = localStorage.getItem(GATEWAY_SESSION_KEY) || '';
      const exp = Number(localStorage.getItem(GATEWAY_SESSION_EXP_KEY) || '0');
      if (!u || !isGatewaySessionUrl(u) || (exp && Date.now() > exp)) {
        localStorage.removeItem(GATEWAY_SESSION_KEY);
        localStorage.removeItem(GATEWAY_SESSION_EXP_KEY);
        return '';
      }
      return u;
    } catch (_) { return ''; }
  }
  function setGatewaySessionUrl(url) {
    try {
      localStorage.setItem(GATEWAY_SESSION_KEY, url);
      localStorage.setItem(GATEWAY_SESSION_EXP_KEY, String(Date.now() + GATEWAY_SESSION_TTL_MS));
    } catch (_) { /* ignore */ }
  }
  function clearGatewaySessionUrl() {
    try {
      localStorage.removeItem(GATEWAY_SESSION_KEY);
      localStorage.removeItem(GATEWAY_SESSION_EXP_KEY);
    } catch (_) { /* ignore */ }
  }
  function isGatewayOrigin(str) {
    try {
      const u = new URL(str);
      return u.protocol === 'https:' && !u.username && !u.password && /^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$/.test(u.hostname);
    } catch (_) { return false; }
  }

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
    if (window.DahalPlayback) return window.DahalPlayback.source(id);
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

  const playerVocalBtn = $('#playerVocalToggle');
  let karaokeCtx = null;

  function cleanSongTitle(raw) {
    const base = String(raw || '').split('|')[0]
      .replace(/[\(\[][^\)\]]*(karaoke|lyrics?|instrumental|official|video|audio|hd|4k|clean|version|full song|scrolling|sing[\s-]*along)[^\)\]]*[\)\]]/gi, ' ')
      .replace(/\b(karaoke|with lyrics|lyrics?|instrumental|sing[\s-]*along|official video|official audio|clean version|full song)\b/gi, ' ')
      .replace(/[-–—:]\s*$/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    return base.length >= 2 ? base : String(raw || '').trim();
  }

  function syncPlayerVocalBtn() {
    if (!playerVocalBtn) return;
    if (!karaokeCtx) {
      playerVocalBtn.hidden = true;
      playerVocalBtn.disabled = false;
      return;
    }
    playerVocalBtn.hidden = false;
    playerVocalBtn.disabled = false;
    playerVocalBtn.dataset.state = karaokeCtx.vocalsOn ? 'on' : 'off';
    playerVocalBtn.textContent = karaokeCtx.vocalsOn ? '🎤 Vocals OFF' : '🎵 Vocals ON';
    playerVocalBtn.title = karaokeCtx.vocalsOn ? 'Switch to karaoke (no vocals)' : 'Switch to original song with vocals';
  }

  function renderPlayerDialog(service, embedSrc, externalHref, title, ariaLabel, extText) {
    window.DahalPlayback?.detach();
    videoTitleEl.textContent = title || '';
    externalLink.href = externalHref;
    externalLink.target = service === 'stremio' ? '_self' : '_blank';
    externalLink.textContent = externalHref === loginUrl ? 'Log in directly' : extText;
    playerDlg.setAttribute('aria-label', ariaLabel);
    playerDlg.dataset.service = service;
    if (playerLoginBtn) playerLoginBtn.hidden = service !== 'stremio' || externalHref === loginUrl;
    if (playerModeBtn) playerModeBtn.hidden = service !== 'stremio';
    if (playerVocalBtn) playerVocalBtn.hidden = true;
    embedDiv.innerHTML = '';
    const iframe = document.createElement('iframe');
    iframe.src = embedSrc;
    iframe.allow = 'fullscreen; autoplay; encrypted-media; picture-in-picture';
    // Let Stremio ask the browser for access to the local Stremio Service.
    if (service === 'stremio' && !isStremioUrl(embedSrc)) {
      iframe.referrerPolicy = 'no-referrer';
      iframe.allow += '; loopback-network ' + new URL(embedSrc).origin + '; local-network ' + new URL(embedSrc).origin;
    } else if (service === 'stremio') iframe.allow += '; loopback-network https://web.stremio.com; local-network https://web.stremio.com';
    if (!iframe.referrerPolicy) iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.title = title || ariaLabel;
    iframe.style.cssText = 'width:100%;height:100%;border:0';
    embedDiv.appendChild(iframe);
    if (!playerDlg.open) playerDlg.showModal();
  }

  function openPlayer(ytId, title) {
    karaokeCtx = null;
    renderPlayerDialog('youtube', ytEmbed(ytId), ytWatch(ytId), title, 'YouTube player', 'Open in YouTube');
    window.DahalPlayback?.attach(embedDiv.firstElementChild, ytId);
  }

  function openKaraokePlayer(ytId, title, vocalsOn) {
    karaokeCtx = { id: ytId, title: title || 'Karaoke', vocalsOn: Boolean(vocalsOn) };
    renderPlayerDialog('youtube', ytEmbed(ytId), ytWatch(ytId), karaokeCtx.title, 'Karaoke player', 'Open in YouTube');
    window.DahalPlayback?.attach(embedDiv.firstElementChild, ytId);
    syncPlayerVocalBtn();
  }

  function openStremio(url, title) {
    karaokeCtx = null;
    if (finderDlg.open) finderDlg.close();
    const session = getGatewaySessionUrl();
    if (window.stremioMode?.current() === 'paired' && !session) {
      window.stremioMode.show('', () => openStremio(url, title));
      return;
    }
    const resolved = window.stremioMode?.resolve(url, session) || url;
    if (direct) { location.assign(resolved); return; }
    renderPlayerDialog('stremio', resolved, url, title || 'Stremio', 'Stremio player', 'Open in Stremio');
  }

  function closePlayer() {
    window.DahalPlayback?.detach();
    karaokeCtx = null;
    if (playerVocalBtn) playerVocalBtn.hidden = true;
    embedDiv.innerHTML = '';
    playerDlg.close();
  }

  playerDlg.querySelector('.close').addEventListener('click', closePlayer);
  playerDlg.addEventListener('click', function (e) {
    if (e.target === playerDlg) closePlayer();
  });
  playerDlg.addEventListener('close', function () {
    if (playerDlg.open) return;
    window.DahalPlayback?.detach();
    karaokeCtx = null;
    if (playerVocalBtn) playerVocalBtn.hidden = true;
    embedDiv.innerHTML = '';
  });

  if (playerVocalBtn) {
    playerVocalBtn.addEventListener('click', async function () {
      if (!karaokeCtx) return;
      const prevCtx = karaokeCtx;
      const targetVocals = !prevCtx.vocalsOn;
      const base = cleanSongTitle(prevCtx.title);
      const q = base + (targetVocals ? ' lyrics' : ' karaoke lyrics');
      const gwSessionUrl = getGatewaySessionUrl();
      if (!gwSessionUrl) {
        playerVocalBtn.textContent = 'Pair screen first';
        playerVocalBtn.disabled = true;
        window.open(ytSearchUrl(q), '_blank', 'noopener');
        setTimeout(function () { if (karaokeCtx === prevCtx) syncPlayerVocalBtn(); }, 2000);
        return;
      }
      playerVocalBtn.disabled = true;
      playerVocalBtn.textContent = 'Switching…';
      try {
        const resp = await fetch(gwSessionUrl + 'yt-search?q=' + encodeURIComponent(q), {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(10000),
        });
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        const data = await resp.json();
        const items = Array.isArray(data.results) ? data.results.filter(function (x) {
          return x && typeof x.id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(x.id);
        }) : [];
        if (!items.length) throw new Error('Empty');
        const pick = items.find(function (x) { return x.id !== prevCtx.id; }) || items[0];
        if (karaokeCtx !== prevCtx) return;
        openKaraokePlayer(pick.id, pick.title, targetVocals);
      } catch (_) {
        if (karaokeCtx !== prevCtx) return;
        playerVocalBtn.textContent = 'Not found';
        setTimeout(function () { if (karaokeCtx === prevCtx) syncPlayerVocalBtn(); }, 1800);
      }
    });
  }

  const playerLoginBtn = $('#playerLogin');
  if (playerLoginBtn) {
    playerLoginBtn.addEventListener('click', function () {
      openStremio(loginUrl, 'Stremio login');
    });
  }

  const playerModeBtn = $('#playerMode');
  if (playerModeBtn) {
    playerModeBtn.addEventListener('click', function () {
      chooseStremioMode();
    });
  }

  function chooseStremioMode() {
    let url = 'https://web.stremio.com/#/settings';
    let title = 'Streaming settings';
    if (playerDlg.open && playerDlg.dataset.service === 'stremio') {
      url = externalLink.href;
      title = videoTitleEl.textContent || title;
    }
    window.stremioMode.show(getGatewaySessionUrl(), function () {
      openStremio(url, title);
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
  function updateProgress(mark) {
    const saved = window.DahalPlayback?.progress(mark.dataset.videoId);
    mark.style.width = (saved?.duration ? 100 * saved.time / saved.duration : 0) + '%';
  }
  function trackVideoCard(art, id) {
    const mark = document.createElement('span');
    mark.className = 'watch-progress';
    mark.dataset.videoId = id;
    art.appendChild(mark);
    updateProgress(mark);
  }
  document.addEventListener('dahal-progress', () => document.querySelectorAll('.watch-progress').forEach(updateProgress));

  function makeVideoCard(video, onPlay) {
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
    trackVideoCard(art, video.id);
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
      if (typeof onPlay === 'function') onPlay(video);
      else openPlayer(video.id, video.title);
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

    /* Road Trip Hub quick-launch bar */
    const hub = document.createElement('section');
    hub.className = 'trip-hub-section';
    const grid = document.createElement('div');
    grid.className = 'trip-launch-grid';
    [
      { href: '#trip', icon: 'trip-icon', title: 'Road Trip Cockpit', sub: 'Live map, Superchargers, weather & SoC' },
      { href: '#karaoke', icon: 'karaoke-icon', title: 'Car Karaoke', sub: 'Direct YouTube search & sing-along queue' },
    ].forEach(function (item) {
      const a = document.createElement('a');
      a.className = 'trip-launch-card';
      a.href = item.href;
      const ic = document.createElement('span');
      ic.className = 'trip-launch-icon';
      ic.appendChild(svgUse(item.icon, 26));
      const cp = document.createElement('span');
      cp.className = 'trip-launch-copy';
      const st = document.createElement('strong');
      st.textContent = item.title;
      const sp = document.createElement('span');
      sp.textContent = item.sub;
      cp.appendChild(st);
      cp.appendChild(sp);
      a.appendChild(ic);
      a.appendChild(cp);
      grid.appendChild(a);
    });
    hub.appendChild(grid);
    shelvesContainer.appendChild(hub);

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

  function renderTrip() {
    document.body.dataset.page = 'trip';
    heroSection.style.display = 'none';
    shelvesContainer.innerHTML = '';

    const wrap = document.createElement('div');
    wrap.className = 'app-embed-view';

    const bar = document.createElement('div');
    bar.className = 'embed-toolbar';
    const ttl = document.createElement('div');
    ttl.className = 'embed-toolbar-title';
    ttl.appendChild(svgUse('trip-icon', 18));
    ttl.appendChild(document.createTextNode('New Mexico EV Road Trip Cockpit'));
    const acts = document.createElement('div');
    acts.className = 'embed-toolbar-actions';

    const reloadBtn = document.createElement('button');
    reloadBtn.type = 'button';
    reloadBtn.className = 'embed-btn';
    reloadBtn.textContent = 'Reload';

    const popLink = document.createElement('a');
    popLink.className = 'embed-btn embed-btn-primary';
    popLink.href = TRIP_URL;
    popLink.target = '_blank';
    popLink.rel = 'noopener';
    popLink.textContent = 'Open Full Tab ↗';

    acts.appendChild(reloadBtn);
    acts.appendChild(popLink);
    bar.appendChild(ttl);
    bar.appendChild(acts);

    const frame = document.createElement('iframe');
    frame.className = 'app-embed-frame';
    frame.src = TRIP_URL;
    frame.title = 'New Mexico EV Road Trip Cockpit';
    frame.allow = 'geolocation; fullscreen; clipboard-write';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';

    reloadBtn.addEventListener('click', function () {
      frame.src = TRIP_URL;
    });

    wrap.appendChild(bar);
    wrap.appendChild(frame);
    shelvesContainer.appendChild(wrap);
  }

  function renderKaraoke() {
    document.body.dataset.page = 'karaoke';
    heroSection.style.display = 'none';
    shelvesContainer.innerHTML = '';

    const tools = document.createElement('div');
    tools.className = 'page-tools';
    const h1 = document.createElement('h1');
    h1.textContent = 'Car Karaoke';
    tools.appendChild(h1);
    shelvesContainer.appendChild(tools);

    /* Direct YouTube Search / paste URL toolbar */
    const toolbar = document.createElement('div');
    toolbar.className = 'karaoke-toolbar';
    const form = document.createElement('form');
    form.className = 'karaoke-search-form';
    const inp = document.createElement('input');
    inp.type = 'search';
    inp.className = 'karaoke-input';
    inp.placeholder = 'Search any song on YouTube (e.g. "Kesariya", "Bohemian Rhapsody") or paste a link…';
    inp.autocomplete = 'off';
    const goBtn = document.createElement('button');
    goBtn.type = 'submit';
    goBtn.className = 'embed-btn embed-btn-primary';
    goBtn.style.minHeight = '46px';
    goBtn.textContent = 'Search';

    let vocalsOn = false;

    const seg = document.createElement('div');
    seg.className = 'vocal-segment';
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Vocals mode');

    const offBtn = document.createElement('button');
    offBtn.type = 'button';
    offBtn.className = 'vocal-seg-btn active';
    offBtn.dataset.mode = 'off';
    offBtn.setAttribute('aria-pressed', 'true');
    offBtn.textContent = '🎤 Vocals OFF';
    offBtn.title = 'Karaoke instrumental with lyrics';

    const onBtn = document.createElement('button');
    onBtn.type = 'button';
    onBtn.className = 'vocal-seg-btn';
    onBtn.dataset.mode = 'on';
    onBtn.setAttribute('aria-pressed', 'false');
    onBtn.textContent = '🎵 Vocals ON';
    onBtn.title = 'Original singer with lyrics';

    seg.appendChild(offBtn);
    seg.appendChild(onBtn);

    const ytSearchBtn = document.createElement('a');
    ytSearchBtn.className = 'embed-btn';
    ytSearchBtn.style.minHeight = '46px';
    ytSearchBtn.target = '_blank';
    ytSearchBtn.rel = 'noopener';
    ytSearchBtn.href = ytSearchUrl('road trip karaoke lyrics');
    ytSearchBtn.textContent = 'YouTube ↗';

    form.appendChild(inp);
    form.appendChild(goBtn);
    toolbar.appendChild(form);
    toolbar.appendChild(seg);
    toolbar.appendChild(ytSearchBtn);
    shelvesContainer.appendChild(toolbar);

    /* 1-tap quick search chips */
    const chipsRow = document.createElement('div');
    chipsRow.className = 'karaoke-chips';
    [
      'Bollywood',
      'Nepali',
      '80s / 90s Hits',
      'Disney',
      'Classic Rock',
      'Road Trip Hits',
    ].forEach(function (label) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'karaoke-chip';
      chip.textContent = label;
      chip.addEventListener('click', function () {
        inp.value = label;
        updateYtFallbackLink(label);
        renderCatalog(label);
        runYouTubeSearch(label);
      });
      chipsRow.appendChild(chip);
    });
    shelvesContainer.appendChild(chipsRow);

    /* Persistent queue panel */
    const queuePanel = document.createElement('section');
    queuePanel.className = 'karaoke-queue-panel';
    shelvesContainer.appendChild(queuePanel);

    /* Live YouTube Search Results section */
    const resultsSection = document.createElement('section');
    resultsSection.className = 'karaoke-results-section';
    resultsSection.hidden = true;
    shelvesContainer.appendChild(resultsSection);

    const shelvesHost = document.createElement('div');
    shelvesContainer.appendChild(shelvesHost);

    function effectiveQuery(raw) {
      const clean = (raw || '').trim();
      if (!clean) return '';
      if (vocalsOn) {
        const stripped = clean.replace(/\b(karaoke|instrumental)\b/gi, '').replace(/\s{2,}/g, ' ').trim();
        const base = stripped || clean;
        return /\blyrics?\b/i.test(base) ? base : base + ' lyrics';
      }
      if (!/\b(karaoke|instrumental)\b/i.test(clean)) {
        return /\blyrics?\b/i.test(clean) ? clean + ' karaoke' : clean + ' karaoke lyrics';
      }
      return clean;
    }

    function updateYtFallbackLink(raw) {
      const eq = effectiveQuery(raw);
      ytSearchBtn.href = ytSearchUrl(eq || (vocalsOn ? 'road trip hits lyrics' : 'road trip karaoke lyrics'));
    }

    function setVocalsMode(nextOn) {
      vocalsOn = Boolean(nextOn);
      offBtn.classList.toggle('active', !vocalsOn);
      offBtn.setAttribute('aria-pressed', String(!vocalsOn));
      onBtn.classList.toggle('active', vocalsOn);
      onBtn.setAttribute('aria-pressed', String(vocalsOn));
      updateYtFallbackLink(inp.value);
      const val = inp.value.trim();
      if (val && !extractYtId(val)) {
        runYouTubeSearch(val);
      }
    }

    offBtn.addEventListener('click', function () { if (vocalsOn) setVocalsMode(false); });
    onBtn.addEventListener('click', function () { if (!vocalsOn) setVocalsMode(true); });

    function renderQueue() {
      const q = loadKaraokeQueue();
      queuePanel.innerHTML = '';
      const head = document.createElement('div');
      head.className = 'karaoke-queue-head';
      const title = document.createElement('h2');
      title.textContent = 'Sing-Along Queue (' + q.length + ')';
      head.appendChild(title);
      const qActs = document.createElement('div');
      qActs.className = 'embed-toolbar-actions';
      if (q.length) {
        const playNext = document.createElement('button');
        playNext.type = 'button';
        playNext.className = 'embed-btn embed-btn-primary';
        playNext.textContent = '▶ Play Next';
        playNext.addEventListener('click', function () {
          const cur = loadKaraokeQueue();
          if (!cur.length) return;
          const next = cur.shift();
          saveKaraokeQueue(cur);
          renderQueue();
          openKaraokePlayer(next.id, next.title, Boolean(next.vocalsOn));
        });
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'embed-btn';
        clearBtn.textContent = 'Clear';
        clearBtn.addEventListener('click', function () {
          saveKaraokeQueue([]);
          renderQueue();
        });
        qActs.appendChild(playNext);
        qActs.appendChild(clearBtn);
      }
      head.appendChild(qActs);
      queuePanel.appendChild(head);

      if (!q.length) {
        const empty = document.createElement('p');
        empty.style.cssText = 'font-size:0.86rem;color:#98a2b3;';
        empty.textContent = 'Search any song above or tap "+ Queue" on any track to build your parked sing-along lineup.';
        queuePanel.appendChild(empty);
        return;
      }

      const list = document.createElement('div');
      list.className = 'karaoke-queue-list';
      q.forEach(function (song, idx) {
        const row = document.createElement('div');
        row.className = 'karaoke-queue-item';
        const meta = document.createElement('div');
        meta.className = 'karaoke-queue-meta';
        const st = document.createElement('strong');
        st.textContent = (idx + 1) + '. ' + song.title;
        const sm = document.createElement('small');
        sm.textContent = song.channel || 'YouTube Karaoke';
        meta.appendChild(st);
        meta.appendChild(sm);
        const rActs = document.createElement('div');
        rActs.className = 'embed-toolbar-actions';
        const pBtn = document.createElement('button');
        pBtn.type = 'button';
        pBtn.className = 'embed-btn embed-btn-primary';
        pBtn.textContent = 'Sing';
        pBtn.addEventListener('click', function () {
          const cur = loadKaraokeQueue();
          cur.splice(idx, 1);
          saveKaraokeQueue(cur);
          renderQueue();
          openKaraokePlayer(song.id, song.title, Boolean(song.vocalsOn));
        });
        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'embed-btn';
        rmBtn.textContent = '✕';
        rmBtn.setAttribute('aria-label', 'Remove from queue');
        rmBtn.addEventListener('click', function () {
          const cur = loadKaraokeQueue();
          cur.splice(idx, 1);
          saveKaraokeQueue(cur);
          renderQueue();
        });
        rActs.appendChild(pBtn);
        rActs.appendChild(rmBtn);
        row.appendChild(meta);
        row.appendChild(rActs);
        list.appendChild(row);
      });
      queuePanel.appendChild(list);
    }

    function showBanner(msg, fallbackQuery, showPairLink) {
      resultsSection.hidden = false;
      resultsSection.innerHTML = '';
      const box = document.createElement('div');
      box.className = 'karaoke-status-banner';
      const p = document.createElement('p');
      p.textContent = msg;
      box.appendChild(p);
      const acts = document.createElement('div');
      acts.className = 'embed-toolbar-actions';
      const ytBtn = document.createElement('a');
      ytBtn.className = 'embed-btn embed-btn-primary';
      ytBtn.href = ytSearchUrl(fallbackQuery || 'road trip karaoke lyrics');
      ytBtn.target = '_blank';
      ytBtn.rel = 'noopener';
      ytBtn.textContent = 'Open YouTube Search ↗';
      acts.appendChild(ytBtn);
      if (showPairLink) {
        let savedGw = '';
        try { savedGw = localStorage.getItem(GATEWAY_ORIGIN_KEY) || ''; } catch (_) { /* ignore */ }
        if (savedGw && isGatewayOrigin(savedGw)) {
          const pairBtn = document.createElement('a');
          pairBtn.className = 'embed-btn';
          pairBtn.href = savedGw;
          pairBtn.target = '_blank';
          pairBtn.rel = 'noopener';
          pairBtn.textContent = 'Pair Screen ↗';
          acts.appendChild(pairBtn);
        }
      }
      const clr = document.createElement('button');
      clr.type = 'button';
      clr.className = 'embed-btn';
      clr.textContent = 'Dismiss';
      clr.addEventListener('click', function () {
        resultsSection.hidden = true;
        resultsSection.innerHTML = '';
      });
      acts.appendChild(clr);
      box.appendChild(acts);
      resultsSection.appendChild(box);
    }

    function makeSearchResultCard(item) {
      const wrap = document.createElement('div');
      wrap.className = 'karaoke-result-wrap';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'card';
      const art = document.createElement('span');
      art.className = 'art';
      const img = document.createElement('img');
      img.loading = 'lazy';
      img.src = ytThumbFallback(item.id);
      img.alt = '';
      art.appendChild(img);
      if (item.duration) {
        const dur = document.createElement('span');
        dur.className = 'karaoke-dur-badge';
        dur.textContent = item.duration;
        art.appendChild(dur);
      }
      const strong = document.createElement('strong');
      strong.textContent = item.title;
      const small = document.createElement('small');
      small.textContent = item.channel || 'YouTube';
      btn.appendChild(art);
      btn.appendChild(strong);
      btn.appendChild(small);
      const resultVocalsOn = vocalsOn;
      btn.addEventListener('click', function () {
        openKaraokePlayer(item.id, item.title, resultVocalsOn);
      });

      const qBtn = document.createElement('button');
      qBtn.type = 'button';
      qBtn.className = 'karaoke-q-btn';
      qBtn.textContent = '+ Queue';
      qBtn.addEventListener('click', function () {
        const cur = loadKaraokeQueue();
        if (!cur.some(function (x) { return x.id === item.id; })) {
          cur.push({ id: item.id, title: item.title, channel: item.channel || 'YouTube', vocalsOn: resultVocalsOn });
          saveKaraokeQueue(cur);
          renderQueue();
        }
        qBtn.textContent = '✓ Queued';
        setTimeout(function () { qBtn.textContent = '+ Queue'; }, 1200);
      });

      wrap.appendChild(btn);
      wrap.appendChild(qBtn);
      return wrap;
    }

    let searchSeq = 0;
    async function runYouTubeSearch(rawQuery) {
      const q = effectiveQuery(rawQuery);
      if (!q) return;
      const gwSessionUrl = getGatewaySessionUrl();
      if (!gwSessionUrl) {
        showBanner('Re-open your DahalFlix pairing link once to enable live in-app YouTube search for 7 days.', q, true);
        return;
      }

      const mySeq = ++searchSeq;
      resultsSection.hidden = false;
      resultsSection.innerHTML = '';
      const loading = document.createElement('div');
      loading.className = 'karaoke-status-banner';
      const lp = document.createElement('p');
      lp.textContent = 'Searching YouTube for "' + q + '"…';
      loading.appendChild(lp);
      resultsSection.appendChild(loading);

      try {
        const resp = await fetch(gwSessionUrl + 'yt-search?q=' + encodeURIComponent(q), {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(10000),
        });
        if (mySeq !== searchSeq) return;
        if (resp.status === 403) {
          clearGatewaySessionUrl();
          showBanner('Your pairing session expired. Re-open your DahalFlix pairing link to re-enable live YouTube search.', q, true);
          return;
        }
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        const data = await resp.json();
        const items = Array.isArray(data.results) ? data.results.filter(function (x) {
          return x && typeof x.id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(x.id);
        }) : [];
        if (!items.length) {
          showBanner('No YouTube videos found for "' + q + '". Try another search term.', q, false);
          return;
        }

        resultsSection.innerHTML = '';
        const head = document.createElement('div');
        head.className = 'karaoke-results-head';
        const ht = document.createElement('h2');
        ht.textContent = 'YouTube Results · ' + q;
        const clrBtn = document.createElement('button');
        clrBtn.type = 'button';
        clrBtn.className = 'embed-btn';
        clrBtn.textContent = 'Clear results';
        clrBtn.addEventListener('click', function () {
          resultsSection.hidden = true;
          resultsSection.innerHTML = '';
        });
        head.appendChild(ht);
        head.appendChild(clrBtn);
        resultsSection.appendChild(head);

        const grid = document.createElement('div');
        grid.className = 'karaoke-results-grid';
        items.forEach(function (item) {
          grid.appendChild(makeSearchResultCard(item));
        });
        resultsSection.appendChild(grid);
      } catch (_) {
        if (mySeq !== searchSeq) return;
        showBanner('Live YouTube search is temporarily unreachable. You can open YouTube search directly or browse the curated songs below.', q, true);
      }
    }

    function makeKaraokeCard(song) {
      const wrap = document.createElement('div');
      wrap.className = 'karaoke-card-wrap';
      const card = makeVideoCard(song, function (v) {
        openKaraokePlayer(v.id, v.title, false);
      });
      const qBtn = document.createElement('button');
      qBtn.type = 'button';
      qBtn.className = 'karaoke-q-btn';
      qBtn.textContent = '+ Queue';
      qBtn.addEventListener('click', function () {
        const cur = loadKaraokeQueue();
        if (!cur.some(function (x) { return x.id === song.id; })) {
          cur.push({ id: song.id, title: song.title, channel: song.channel || 'Karaoke', vocalsOn: false });
          saveKaraokeQueue(cur);
          renderQueue();
        }
        qBtn.textContent = '✓ Queued';
        setTimeout(function () { qBtn.textContent = '+ Queue'; }, 1200);
      });
      wrap.appendChild(card);
      wrap.appendChild(qBtn);
      return wrap;
    }

    function renderCatalog(filterText) {
      shelvesHost.innerHTML = '';
      const q = (filterText || '').trim().toLowerCase();
      const source = typeof karaokeSongs !== 'undefined' ? karaokeSongs : [];
      const filtered = q
        ? source.filter(function (s) {
            return s.title.toLowerCase().includes(q) || (s.channel && s.channel.toLowerCase().includes(q)) || (s.category && s.category.toLowerCase().includes(q));
          })
        : source;

      if (!filtered.length) {
        const p = document.createElement('p');
        p.style.cssText = 'padding:10px var(--side-pad);color:#98a2b3;';
        p.textContent = 'No curated matches — tap "Search" above to find it directly on YouTube.';
        shelvesHost.appendChild(p);
        return;
      }

      const cats = {};
      filtered.forEach(function (s) {
        const c = s.category || 'Karaoke';
        if (!cats[c]) cats[c] = [];
        cats[c].push(s);
      });
      Object.keys(cats).forEach(function (cat) {
        const cards = cats[cat].map(makeKaraokeCard);
        shelvesHost.appendChild(buildShelf(cat, 'karaoke-icon', cards, ''));
      });
    }

    inp.addEventListener('input', function () {
      const val = inp.value.trim();
      updateYtFallbackLink(val);
      renderCatalog(val);
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      const val = inp.value.trim();
      if (!val) return;
      const ytId = extractYtId(val);
      if (ytId) {
        const cur = loadKaraokeQueue();
        cur.push({ id: ytId, title: 'Custom Karaoke Track', channel: 'YouTube link', vocalsOn: vocalsOn });
        saveKaraokeQueue(cur);
        renderQueue();
        inp.value = '';
        updateYtFallbackLink('');
        openKaraokePlayer(ytId, 'Karaoke', vocalsOn);
        return;
      }
      renderCatalog(val);
      runYouTubeSearch(val);
    });

    renderQueue();
    renderCatalog('');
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
          trackVideoCard(art, m.trailer);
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
    const playbackOptionsBtn = document.createElement('button');
    playbackOptionsBtn.className = 'login-action';
    playbackOptionsBtn.type = 'button';
    playbackOptionsBtn.textContent = 'Playback options';
    playbackOptionsBtn.addEventListener('click', function () {
      chooseStremioMode();
    });
    tools.appendChild(playbackOptionsBtn);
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
    let hash = location.hash.replace('#', '') || 'home';
    if (hash.startsWith('connect=')) {
      const params = new URLSearchParams(hash);
      const url = params.get('connect');
      history.replaceState(null, '', '#stremio');
      hash = 'stremio';
      if (url && isGatewaySessionUrl(url)) {
        if (url !== getGatewaySessionUrl()) {
          try { localStorage.removeItem('dahalStremioMode'); } catch { /* Storage unavailable. */ }
        }
        try { localStorage.setItem(GATEWAY_ORIGIN_KEY, new URL(url).origin + '/'); } catch (_) { /* ignore */ }
        setGatewaySessionUrl(url);
        chooseStremioMode();
      }
    }
    setActiveNav(hash);
    window.scrollTo(0, 0);

    switch (hash) {
      case 'youtube': renderYouTube(); break;
      case 'stremio': renderStremio(); break;
      case 'trip': renderTrip(); break;
      case 'karaoke': renderKaraoke(); break;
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
