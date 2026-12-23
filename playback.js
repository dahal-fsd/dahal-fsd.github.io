// YouTube controls live outside the embed. YouTube retains its native controls.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const key = 'dahalflix.ytProgress.v1';
  const rate = $('ytRate');
  const stage = $('playerStage');
  const notice = $('playbackNotice');
  let active = null;
  let apiPromise;
  let history = new Map();

  try {
    history = new Map(JSON.parse(localStorage.getItem(key)));
  } catch { /* Storage may be unavailable in private browsing. */ }

  function remember(id, position) {
    if (!history.delete(id) && !position) return;
    if (position) history.set(id, position);
    while (history.size > 40) history.delete(history.keys().next().value);
    try {
      localStorage.setItem(key, JSON.stringify([...history]));
    } catch { /* Keep progress for this tab. */ }
    document.dispatchEvent(new CustomEvent('dahal-progress', { detail: { id } }));
  }

  function source(id) {
    const url = new URL('https://www.youtube-nocookie.com/embed/' + id);
    url.search = new URLSearchParams({ autoplay: 1, enablejsapi: 1, playsinline: 1, origin: location.origin });
    const start = Math.floor(history.get(id)?.time);
    if (start > 0) url.searchParams.set('start', start);
    return url.href;
  }

  function loadAPI() {
    if (window.YT?.Player) return Promise.resolve();
    if (!apiPromise) {
      apiPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        window.onYouTubeIframeAPIReady = resolve;
        script.onerror = () => {
          apiPromise = null;
          script.remove();
          reject();
        };
        document.head.appendChild(script);
      });
    }
    return apiPromise;
  }

  function showNotice(message) {
    if (!active) return;
    $('ytRetry').disabled = !navigator.onLine;
    $('playbackMessage').textContent = message;
    notice.hidden = false;
  }

  function seekable(player) {
    const duration = player.getDuration();
    return Number.isFinite(duration) && duration > 0 && !player.getVideoData?.()?.isLive;
  }

  function save() {
    if (!active?.ready || !active.started) return;
    const { player, id } = active;
    const playingId = player.getVideoData?.()?.video_id;
    if ((playingId && playingId !== id) || !seekable(player)) return;
    const time = player.getCurrentTime();
    const duration = player.getDuration();
    if (!Number.isFinite(time) || time < 3 || active.restarting) return;
    remember(id, duration - time <= 5 ? null : { time, duration });
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds)) return '–:––';
    return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
  }

  function tick(session) {
    if (active !== session || !session.ready) return;
    const { player } = session;
    const time = player.getCurrentTime();
    if (time < 3) session.restarting = false;
    $('ytTime').textContent = formatTime(time) + ' / ' + formatTime(player.getDuration());
    const disabled = !seekable(player);
    for (const id of ['ytBack', 'ytForward', 'ytRestart']) $(id).disabled = disabled;
    if (++session.ticks % 10 === 0 && player.getPlayerState() === 1) save();
  }

  function updateState(session, state) {
    if (active !== session || !session.ready) return;
    const { player, id } = session;
    const playing = state === 1;
    $('ytPlay').setAttribute('aria-pressed', String(playing));
    $('ytPlay').setAttribute('aria-label', playing ? 'Pause' : 'Play');
    if (playing) session.started = true;
    if (playing || !session.started) {
      const available = player.getAvailablePlaybackRates();
      const rates = available?.length ? available : [1];
      rate.replaceChildren(...rates.map(n => new Option(n + '×', n)));
      rate.value = player.getPlaybackRate();
      rate.disabled = rates.length < 2;
    }
    if (state === 2) save();
    if (state === 0) {
      session.started = false;
      remember(id, null);
    }
    tick(session);
  }

  async function attach(iframe, id) {
    detach();
    const session = { iframe, id, ticks: 0 };
    active = session;
    if (!navigator.onLine) showNotice('Offline. Reconnect to retry.');
    try {
      await loadAPI();
    } catch { return; } // The native embed still works if the script is blocked.
    if (active !== session) return;
    session.player = new YT.Player(iframe, {
      host: 'https://www.youtube-nocookie.com',
      events: {
        onReady({ target }) {
          if (active !== session || session.ready) return;
          session.ready = true;
          updateState(session, target.getPlayerState());
          session.interval = setInterval(() => tick(session), 500);
          $('transport').hidden = false;
        },
        onStateChange({ data }) { updateState(session, data); },
        onPlaybackRateChange({ data }) { if (active === session) rate.value = data; },
        onError({ data }) {
          if (active !== session) return;
          showNotice([101, 150].includes(data) ? 'This video requires opening YouTube.' : 'YouTube couldn’t play this video.');
        }
      }
    });
  }

  function detach() {
    if (!active) return;
    save();
    const old = active;
    active = null;
    clearInterval(old.interval);
    old.player?.destroy();
    $('transport').hidden = notice.hidden = true;
  }

  function seek(delta) {
    if (!active?.ready || !seekable(active.player)) return;
    const { player } = active;
    active.restarting = delta === 0;
    if (active.restarting) remember(active.id, null);
    const time = delta ? player.getCurrentTime() + delta : 0;
    player.seekTo(Math.max(0, Math.min(time, player.getDuration())), true);
  }

  $('ytBack').onclick = () => seek(-10);
  $('ytForward').onclick = () => seek(10);
  $('ytRestart').onclick = () => seek(0);
  $('ytPlay').onclick = () => {
    if (!active?.ready) return;
    const { player } = active;
    if (player.getPlayerState() === 1) player.pauseVideo();
    else player.playVideo();
  };
  rate.onchange = () => active?.player?.setPlaybackRate(Number(rate.value));
  $('ytFullscreen').hidden = !document.fullscreenEnabled;
  $('ytFullscreen').onclick = async () => {
    try {
      if (document.fullscreenElement === stage) await document.exitFullscreen();
      else await stage.requestFullscreen();
    } catch { $('ytFullscreen').hidden = true; }
  };
  $('ytRetry').onclick = () => {
    if (!active || !navigator.onLine) return;
    const { iframe, id } = active;
    const next = iframe.cloneNode(false);
    detach();
    next.src = source(id);
    $('embed').replaceChildren(next);
    attach(next, id);
  };

  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  window.addEventListener('offline', () => showNotice('Offline. Reconnect to retry.'));
  window.addEventListener('online', () => {
    if (!notice.hidden) showNotice('Back online. Retry if playback stopped.');
  });

  window.DahalPlayback = { source, attach, detach, progress: id => history.get(id) || null };
})();
