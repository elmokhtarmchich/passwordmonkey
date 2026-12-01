(function () {
  'use strict';

  var deferredPrompt = null;
  var modalEl = null;
  var offlineBannerEl = null;
  var reconnectTimer = null;

  function isStandaloneMode() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      window.navigator.standalone === true
    );
  }

  function isIOSDevice() {
    var ua = window.navigator.userAgent || '';
    var isTouchMac = /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
    return /iPhone|iPad|iPod/i.test(ua) || isTouchMac;
  }

  function getInstallButtons() {
    var ids = [
      document.getElementById('install-pwa-topbar-btn'),
      document.getElementById('install-pwa-sidebar-btn'),
      document.getElementById('install-pwa-footer-btn')
    ];
    var extras = Array.prototype.slice.call(document.querySelectorAll('[data-install-pwa-btn]'));
    var all = [];
    ids.concat(extras).forEach(function (el) {
      if (el && all.indexOf(el) === -1) all.push(el);
    });
    return all;
  }

  function syncInstallButtons() {
    var installed = isStandaloneMode();
    var ios = isIOSDevice();
    var topbarBtn = document.getElementById('install-pwa-topbar-btn');
    var sidebarBtn = document.getElementById('install-pwa-sidebar-btn');
    var footerBtn = document.getElementById('install-pwa-footer-btn');
    var extras = document.querySelectorAll('[data-install-pwa-btn]');

    if (installed) {
      if (topbarBtn) topbarBtn.classList.add('hidden');
      if (sidebarBtn) sidebarBtn.classList.add('hidden');
      if (footerBtn) footerBtn.classList.add('hidden');
      extras.forEach(function (el) { el.classList.add('hidden'); });
      return;
    }

    if (sidebarBtn) sidebarBtn.classList.remove('hidden');
    if (footerBtn) footerBtn.classList.remove('hidden');

    if (topbarBtn) {
      if (deferredPrompt || ios) {
        topbarBtn.classList.remove('hidden');
        var label = topbarBtn.querySelector('[data-pwa-label]');
        if (label) {
          label.textContent = ios && !deferredPrompt ? 'Add App' : 'Install App';
        }
      } else {
        topbarBtn.classList.add('hidden');
      }
    }

    extras.forEach(function (el) {
      if (deferredPrompt || ios) {
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
    });
  }

  function ensureInstallModal() {
    if (modalEl) return modalEl;

    var overlay = document.createElement('div');
    overlay.id = 'pwa-install-modal';
    overlay.className = 'no-print fixed inset-0 z-[10050] hidden items-center justify-center bg-black/60 backdrop-blur-sm p-4';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'pwa-modal-title');

    var card = document.createElement('div');
    card.className = 'pm-film-tile w-full max-w-md bg-white/95 dark:bg-card/95 rounded-2xl border border-neutral-200/90 dark:border-white/10 shadow-2xl p-6 text-left';

    var header = document.createElement('div');
    header.className = 'flex items-start justify-between gap-3 mb-3';

    var titleWrap = document.createElement('div');
    titleWrap.className = 'flex items-center gap-2.5';

    var iconWrap = document.createElement('span');
    iconWrap.className = 'inline-flex items-center justify-center w-9 h-9 rounded-xl bg-sky-500/15 text-sky-700 dark:bg-[#42b8ff]/15 dark:text-[#42b8ff] border border-sky-600/30 dark:border-[#42b8ff]/30 shrink-0';
    var iconSpan = document.createElement('span');
    iconSpan.className = 'material-symbols-outlined text-xl';
    iconSpan.setAttribute('aria-hidden', 'true');
    iconSpan.textContent = 'install_mobile';
    iconWrap.appendChild(iconSpan);

    var title = document.createElement('h3');
    title.id = 'pwa-modal-title';
    title.className = 'text-lg font-bold text-slate-900 dark:text-zinc-100';

    titleWrap.appendChild(iconWrap);
    titleWrap.appendChild(title);

    var closeX = document.createElement('button');
    closeX.type = 'button';
    closeX.setAttribute('aria-label', 'Close install guide');
    closeX.className = 'p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-neutral-100 dark:hover:bg-raised transition-colors';
    var closeIcon = document.createElement('span');
    closeIcon.className = 'material-symbols-outlined text-xl';
    closeIcon.setAttribute('aria-hidden', 'true');
    closeIcon.textContent = 'close';
    closeX.appendChild(closeIcon);

    header.appendChild(titleWrap);
    header.appendChild(closeX);

    var body = document.createElement('div');
    body.id = 'pwa-modal-body';
    body.className = 'text-[14px] leading-relaxed text-slate-700 dark:text-zinc-300 space-y-2.5';

    var doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.setAttribute('aria-label', 'Close install instructions');
    doneBtn.className = 'mt-5 w-full bg-sky-700 hover:bg-sky-600 dark:bg-[#42b8ff] dark:hover:bg-sky-400 text-white dark:text-[#09131c] font-semibold text-[14px] py-2.5 px-4 rounded-xl transition-colors';
    doneBtn.textContent = 'Got it';

    card.appendChild(header);
    card.appendChild(body);
    card.appendChild(doneBtn);
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    function closeModal() {
      overlay.classList.add('hidden');
      overlay.classList.remove('flex');
    }

    closeX.addEventListener('click', closeModal);
    doneBtn.addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !overlay.classList.contains('hidden')) {
        closeModal();
      }
    });

    modalEl = overlay;
    return modalEl;
  }

  function showInstallGuide(mode) {
    var modal = ensureInstallModal();
    var titleEl = document.getElementById('pwa-modal-title');
    var bodyEl = document.getElementById('pwa-modal-body');
    if (!titleEl || !bodyEl) return;

    bodyEl.innerHTML = '';

    if (mode === 'ios') {
      titleEl.textContent = 'Install on iPhone / iPad';
      var intro = document.createElement('p');
      intro.textContent = 'Install PasswordMonkey to your Home Screen for full-screen offline access:';
      var steps = document.createElement('ol');
      steps.className = 'list-decimal list-inside space-y-1.5 text-slate-800 dark:text-zinc-200';
      [
        'Tap the Share button in Safari\u2019s toolbar.',
        'Scroll down and tap "Add to Home Screen".',
        'Tap "Add" in the top-right corner.'
      ].forEach(function (stepText) {
        var li = document.createElement('li');
        li.textContent = stepText;
        steps.appendChild(li);
      });
      bodyEl.appendChild(intro);
      bodyEl.appendChild(steps);
    } else {
      titleEl.textContent = 'Install PasswordMonkey App';
      var p1 = document.createElement('p');
      p1.textContent = 'Use PasswordMonkey as a standalone offline app on desktop or mobile:';
      var list = document.createElement('ul');
      list.className = 'list-disc list-inside space-y-1.5 text-slate-800 dark:text-zinc-200';
      [
        'Chrome / Edge: Click the install icon in the address bar or open the browser menu and choose "Install PasswordMonkey".',
        'Android: Open the browser menu and tap "Install app" or "Add to Home screen".',
        'iOS Safari: Tap Share, then "Add to Home Screen".'
      ].forEach(function (itemText) {
        var li = document.createElement('li');
        li.textContent = itemText;
        list.appendChild(li);
      });
      bodyEl.appendChild(p1);
      bodyEl.appendChild(list);
    }

    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  async function triggerInstall() {
    if (isStandaloneMode()) return;

    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        var result = await deferredPrompt.userChoice;
        if (result && result.outcome === 'accepted') {
          deferredPrompt = null;
          syncInstallButtons();
          return;
        }
      } catch (err) {
        // Fall through to guide modal if browser rejected prompt()
      }
      deferredPrompt = null;
      syncInstallButtons();
      return;
    }

    if (isIOSDevice()) {
      showInstallGuide('ios');
    } else {
      showInstallGuide('browser');
    }
  }

  function ensureOfflineBanner() {
    if (offlineBannerEl) return offlineBannerEl;
    var el = document.createElement('div');
    el.id = 'pwa-connectivity-indicator';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.className = 'no-print fixed right-4 bottom-24 lg:bottom-5 z-[9995] hidden items-center gap-2 px-3.5 py-2 rounded-xl text-[12px] font-semibold shadow-lg backdrop-blur-md border transition-all duration-200';
    document.body.appendChild(el);
    offlineBannerEl = el;
    return offlineBannerEl;
  }

  function renderConnectivityStatus(state) {
    var el = ensureOfflineBanner();
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }

    if (state === 'offline') {
      el.className = 'no-print fixed right-4 bottom-24 lg:bottom-5 z-[9995] flex items-center gap-2 px-3.5 py-2 rounded-xl text-[12px] font-semibold shadow-lg backdrop-blur-md border bg-amber-500/95 text-slate-950 border-amber-300/60';
      el.innerHTML = '';
      var dot = document.createElement('span');
      dot.className = 'h-2 w-2 rounded-full bg-slate-950 animate-pulse shrink-0';
      var text = document.createElement('span');
      text.textContent = 'Offline Mode \u2014 Generator still works locally';
      el.appendChild(dot);
      el.appendChild(text);
    } else if (state === 'reconnected') {
      el.className = 'no-print fixed right-4 bottom-24 lg:bottom-5 z-[9995] flex items-center gap-2 px-3.5 py-2 rounded-xl text-[12px] font-semibold shadow-lg backdrop-blur-md border bg-emerald-600/95 text-white border-emerald-400/50';
      el.innerHTML = '';
      var okDot = document.createElement('span');
      okDot.className = 'h-2 w-2 rounded-full bg-white shrink-0';
      var okText = document.createElement('span');
      okText.textContent = 'Back online';
      el.appendChild(okDot);
      el.appendChild(okText);
      reconnectTimer = setTimeout(function () {
        el.classList.add('hidden');
        el.classList.remove('flex');
      }, 2500);
    } else {
      el.classList.add('hidden');
      el.classList.remove('flex');
    }
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .register('/service-worker.js', { scope: '/' })
      .then(function (registration) {
        if (!registration) return;
        registration.addEventListener('updatefound', function () {
          var installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', function () {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              installing.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });
      })
      .catch(function (err) {
        console.warn('Service worker registration failed:', err);
      });
  }

  function initPWA() {
    registerServiceWorker();

    getInstallButtons().forEach(function (btn) {
      if (btn.dataset.pwaBound === '1') return;
      btn.dataset.pwaBound = '1';
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        triggerInstall();
      });
    });

    syncInstallButtons();

    if (!navigator.onLine) {
      renderConnectivityStatus('offline');
    }

    window.addEventListener('online', function () {
      renderConnectivityStatus('reconnected');
    });

    window.addEventListener('offline', function () {
      renderConnectivityStatus('offline');
    });
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    syncInstallButtons();
  });

  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    syncInstallButtons();
  });

  var standaloneMql = window.matchMedia('(display-mode: standalone)');
  if (standaloneMql.addEventListener) {
    standaloneMql.addEventListener('change', syncInstallButtons);
  } else if (standaloneMql.addListener) {
    standaloneMql.addListener(syncInstallButtons);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPWA);
  } else {
    initPWA();
  }
})();
