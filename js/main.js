(() => {
  'use strict';
  const root = document.documentElement;
  const one = (sel, scope = document) => scope.querySelector(sel);
  const all = (sel, scope = document) => [...scope.querySelectorAll(sel)];
  root.classList.add('js');
  one('[data-year]').textContent = new Date().getFullYear();

  // Keep clean web URLs while supporting a double-click preview of either page.
  if (location.protocol === 'file:') {
    all('a[href]').forEach(link => {
      const url = new URL(link.href);
      if (url.protocol === 'file:' && url.pathname.endsWith('/')) {
        url.pathname += 'index.html';
        link.href = url.href;
      }
    });
  }

  // The same header works for both static pages.
  const header = one('.masthead');
  const menu = one('.menu');
  function setMenu(open) {
    header.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    if (open) one('#navigation a').focus({preventScroll: true});
  }
  menu.addEventListener('click', () => setMenu(!header.classList.contains('open')));
  document.addEventListener('click', event => {
    if (!header.contains(event.target) || event.target.closest('a')) setMenu(false);
  });
  document.addEventListener('focusin', event => {
    if (!header.contains(event.target)) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && header.classList.contains('open')) {
      setMenu(false);
      menu.focus();
    }
  });
  matchMedia('(max-width: 760px)').addEventListener('change', () => setMenu(false));
  const navItems = all('#navigation a[href^="#"]:not([aria-current="page"]), #navigation a[data-section]')
    .map(link => [link, document.getElementById(link.dataset.section || link.hash.slice(1))])
    .filter(([, section]) => section);
  let current, scheduled;
  function markPosition() {
    scheduled = false;
    header.classList.toggle('scrolled', scrollY > 18);
    const section = navItems.filter(([, node]) => node.getBoundingClientRect().top <= innerHeight * 0.32).pop();
    if (section !== current) {
      if (current) current[0].removeAttribute('aria-current');
      if (section) section[0].setAttribute('aria-current', 'location');
      current = section;
    }
  }
  window.addEventListener('scroll', () => {
    if (!scheduled) requestAnimationFrame(markPosition);
    scheduled = true;
  }, {passive: true});
  markPosition();

  const gallery = one('.concepts');
  if (gallery) {
    const slides = all('.art', gallery);
    const toggle = one('#gallery-toggle', gallery);
    const caption = one('.figure-caption', gallery);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    let index = 0, touch, timer;
    let paused = reduce.matches;
    let inView = true;

    // A manual change also gives the new illustration a full two seconds.
    function schedule() {
      clearTimeout(timer);
      if (!paused && inView && !document.hidden && !touch) {
        timer = setTimeout(() => shiftBy(1), 2000);
      }
    }
    function setPaused(value) {
      paused = value;
      toggle.classList.toggle('paused', paused);
      toggle.setAttribute('aria-label', paused ? 'Play slideshow' : 'Pause slideshow');
      caption.setAttribute('aria-live', paused ? 'polite' : 'off');
      schedule();
    }
    function shiftBy(amount) {
      index = (index + amount + slides.length) % slides.length;
      slides.forEach((slide, i) => {
        slide.classList.toggle('visible', i === index);
        slide.setAttribute('aria-hidden', String(i !== index));
      });
      one('.figure-title', caption).textContent = slides[index].dataset.label;
      one('.figure-count', caption).textContent = String(index + 1).padStart(2, '0');
      schedule();
    }
    setPaused(paused);
    toggle.addEventListener('click', () => setPaused(!paused));
    reduce.addEventListener('change', event => setPaused(event.matches));
    document.addEventListener('visibilitychange', schedule);
    if (window.IntersectionObserver) {
      new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        schedule();
      }).observe(gallery);
    }
    all('[data-shift]', gallery).forEach(el => el.addEventListener('click', () => shiftBy(Number(el.dataset.shift))));
    gallery.addEventListener('focusin', event => {
      if (event.target.matches(':focus-visible')) setPaused(true);
    });
    gallery.addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      setPaused(true);
      shiftBy(event.key === 'ArrowLeft' ? -1 : 1);
    });
    gallery.addEventListener('touchstart', event => {
      touch = event.touches.length === 1 ? event.touches[0] : null;
      schedule();
    }, {passive: true});
    gallery.addEventListener('touchcancel', () => {
      touch = null;
      schedule();
    });
    gallery.addEventListener('touchend', event => {
      if (!touch) return;
      const dx = event.changedTouches[0].clientX - touch.clientX;
      const dy = event.changedTouches[0].clientY - touch.clientY;
      touch = null;
      if (Math.abs(dx) > Math.max(50, Math.abs(dy) * 1.5)) shiftBy(dx > 0 ? -1 : 1);
      else schedule();
    });
  }

  // Load only the requested video. All demo links still work without JavaScript.
  const player = one('#player');
  if (player?.showModal) {
    const video = one('video', player);
    const playlist = all('button[data-name]', player);
    const error = one('.film-error', player);
    function showFilm(film) {
      error.hidden = true;
      if (!player.open) player.showModal();
      playlist.forEach(button => button.setAttribute('aria-pressed', String(button === film)));
      one('#film-name').textContent = film.textContent;
      video.setAttribute('aria-label', film.textContent + ' demonstration');
      one('#film-description').textContent = film.dataset.description;
      one('a', error).href = video.src = film.dataset.src;
      video.play().catch(() => { /* Keep native controls available if autoplay is blocked. */ });
    }
    all('[data-film]').forEach(link => link.addEventListener('click', event => {
      if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const film = playlist.find(el => el.dataset.name === link.dataset.film);
      if (!film) return;
      event.preventDefault();
      showFilm(film);
    }));
    playlist.forEach(button => button.addEventListener('click', () => showFilm(button)));
    video.addEventListener('error', () => { if (video.error && player.open) error.hidden = false; });
    one('.player-header button').addEventListener('click', () => player.close());
    player.addEventListener('click', event => {
      if (event.target !== player) return;
      const box = player.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) player.close();
    });
    player.addEventListener('close', () => {
      video.pause();
      video.removeAttribute('src');
      video.load();
    });
  }

  const copy = one('.copy');
  let clearStatus;
  copy.addEventListener('click', async () => {
    const email = one('.email');
    const status = one('.copy-status');
    try {
      await navigator.clipboard.writeText(email.textContent.trim());
      status.textContent = 'Email address copied';
      copy.classList.add('success');
    } catch {
      const range = document.createRange();
      range.selectNodeContents(email);
      const selection = document.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = 'Address selected. Use your device’s Copy command.';
    }
    clearTimeout(clearStatus);
    clearStatus = setTimeout(() => {
      copy.classList.remove('success');
      status.textContent = '';
    }, 3200);
  });
})();
