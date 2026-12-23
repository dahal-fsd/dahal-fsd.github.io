(function () {
  const KEY = 'dahalStremioMode';
  let mem = null;

  function load() {
    try { return localStorage.getItem(KEY) || ''; } catch (e) { return mem || ''; }
  }

  function save(v) {
    mem = v;
    try { localStorage.setItem(KEY, v); } catch (e) { /* ignore */ }
  }

  function current() {
    return load() || 'standard';
  }

  function origin(url) {
    try { return new URL(url).origin + '/'; } catch (e) { return ''; }
  }

  function validSession(s) {
    return typeof s === 'string' && /^https:\/\//.test(s) && /\/s\/[^/]+\/?$/.test(s);
  }

  function resolve(url, session) {
    const mode = current();
    if (mode !== 'local' && mode !== 'paired') return url;
    const u = new URL(url);
    if (u.origin !== 'https://web.stremio.com') return url;
    const paired = mode === 'paired';
    if (paired && !validSession(session)) return url;
    const hash = u.hash || '#/';
    const qi = hash.indexOf('?');
    const route = qi < 0 ? hash : hash.slice(0, qi);
    const params = new URLSearchParams(qi < 0 ? '' : hash.slice(qi + 1));
    params.set('streamingServerUrl', paired ? origin(session) : 'http://127.0.0.1:11470/');
    return (paired ? session + 'launch' : u.origin + '/') + route + '?' + params.toString();
  }

  function show(session, callback) {
    let d = document.getElementById('stremioMode');

    if (!d) {
      d = document.createElement('dialog');
      d.id = 'stremioMode';
      d.innerHTML = `<style>
        #stremioMode {
          background: var(--surface, #1a1a2e);
          color: #fff;
          border: 1px solid #333;
          border-radius: 14px;
          max-width: 490px;
          width: 90vw;
          padding: 22px;
          position: fixed;
          overflow-wrap: anywhere;
        }
        #stremioMode::backdrop {
          background: rgba(0,0,0,0.6);
        }
        #stremioMode h2 {
          color: #fff;
          margin: 0 0 16px;
          font-size: 20px;
        }
        .mode-close {
          position: absolute;
          top: 12px;
          right: 12px;
          width: 44px;
          height: 44px;
          background: transparent;
          border: none;
          color: #c1c8d6;
          font-size: 22px;
          cursor: pointer;
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .mode-close:hover,
        .mode-close:focus-visible {
          background: rgba(255,255,255,0.08);
          color: #fff;
        }
        .mode-choice {
          display: flex;
          flex-direction: column;
          gap: 5px;
          width: 100%;
          padding: 14px 16px;
          margin-bottom: 10px;
          background: rgba(255,255,255,0.04);
          border: 2px solid #333;
          border-radius: 12px;
          cursor: pointer;
          text-align: left;
          color: #fff;
          transition: border-color 0.15s, background 0.15s;
        }
        .mode-choice:hover:not(:disabled) {
          border-color: #555;
          background: rgba(255,255,255,0.07);
        }
        .mode-choice:focus-visible {
          outline: 2px solid #4a9eff;
          outline-offset: 2px;
        }
        .mode-choice[aria-pressed="true"] {
          border-color: #4a9eff;
        }
        .mode-choice:disabled {
          opacity: 0.68;
          cursor: not-allowed;
        }
        .mode-choice strong {
          color: #fff;
          font-size: 16px;
        }
        .mode-choice small {
          color: #c1c8d6;
          font-size: 14px;
        }
      </style>
      <h2 id="stremioModeHeading">Stremio playback</h2>
      <button class="mode-choice" data-mode="paired"><strong>Paired server</strong><small></small></button>
      <button class="mode-choice" data-mode="local"><strong>This computer</strong><small>Use the Stremio Service installed on this computer. Allow local network access when asked.</small></button>
      <button class="mode-choice" data-mode="standard"><strong>Standard</strong><small>Use web.stremio.com with its current settings.</small></button>
      <button class="mode-close" aria-label="Close">\u2715</button>`;
      document.body.appendChild(d);
    }

    d.setAttribute('aria-labelledby', 'stremioModeHeading');

    d.onclick = function (e) {
      const b = e.target.closest('.mode-choice');
      if (b) {
        const m = b.dataset.mode;
        save(m);
        d.close();
        if (callback) callback(m);
        return;
      }
      if (e.target.closest('.mode-close')) {
        d.close();
      }
    };

    const cur = current();
    const paired = d.querySelector('[data-mode="paired"]');
    const small = paired.querySelector('small');

    if (validSession(session)) {
      paired.disabled = false;
      small.textContent = 'Use your home server at ' + new URL(session).host + '. Only continue if you recognize this address. This copy of Stremio Web may require a separate sign-in.';
    } else {
      paired.disabled = true;
      small.textContent = 'Use your DahalFlix pairing link in this browser first.';
    }

    d.querySelectorAll('.mode-choice').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.mode === cur ? 'true' : 'false');
    });

    d.showModal();
  }

  window.stremioMode = { resolve, show, current };
})();
