import { injectSpeedInsights } from '@vercel/speed-insights';

// Cookie consent: Google Maps and Vercel Analytics/Speed Insights are only
// loaded once the visitor accepts them via the cookie banner (or clicks the
// map's own "load" placeholder) — see datenschutz.html for what each does.
const CONSENT_KEY = 'mellifluus-consent';
const MAPS_EMBED_SRC = 'https://www.google.com/maps?q=Kampstra%C3%9Fe+7,+32423+Minden&output=embed';

const getConsent = () => {
  try { return localStorage.getItem(CONSENT_KEY); } catch { return null; }
};

const setConsent = (value) => {
  try { localStorage.setItem(CONSENT_KEY, value); } catch {}
};

let analyticsLoaded = false;
const loadAnalytics = () => {
  if (analyticsLoaded) return;
  analyticsLoaded = true;

  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  const script = document.createElement('script');
  script.defer = true;
  script.src = '/_vercel/insights/script.js';
  document.head.appendChild(script);

  injectSpeedInsights();
};

const loadMapEmbed = (container) => {
  if (!container || container.dataset.loaded === 'true') return;
  container.dataset.loaded = 'true';
  const iframe = document.createElement('iframe');
  iframe.title = 'Mellifluus auf Google Maps';
  iframe.loading = 'lazy';
  iframe.referrerPolicy = 'no-referrer-when-downgrade';
  iframe.src = MAPS_EMBED_SRC;
  container.replaceChildren(iframe);
};

const applyConsent = (value) => {
  if (value !== 'all') return;
  loadAnalytics();
  loadMapEmbed(document.getElementById('locationMap'));
};

const showConsentBanner = () => {
  if (document.getElementById('cookieBanner')) return;

  const banner = document.createElement('div');
  banner.className = 'cookie-banner';
  banner.id = 'cookieBanner';
  banner.setAttribute('role', 'dialog');
  banner.setAttribute('aria-label', 'Cookie-Einstellungen');
  banner.innerHTML = `
    <p>Wir verwenden technisch notwendige Funktionen sowie – nur mit Ihrer Zustimmung – Google Maps und ein datenschutzfreundliches Analyse-Tool. Details in unserer <a href="datenschutz.html">Datenschutzerklärung</a>.</p>
    <div class="cookie-banner-buttons">
      <button type="button" class="btn btn-ghost" id="cookieRejectBtn">Nur essenzielle</button>
      <button type="button" class="btn btn-dark" id="cookieAcceptBtn">Alle akzeptieren</button>
    </div>
  `;
  document.body.appendChild(banner);

  document.getElementById('cookieAcceptBtn').addEventListener('click', () => {
    setConsent('all');
    applyConsent('all');
    banner.remove();
  });
  document.getElementById('cookieRejectBtn').addEventListener('click', () => {
    setConsent('essential');
    banner.remove();
  });
};

// --- Monatsspecial carousel ------------------------------------------------
// Behaviour knobs live here; layout knobs (card size, gap, poster ratio) live
// in css/style.css under "Monatsspecial". Posters sit side by side while they
// fit — all of them on desktop, two per view on tablets, one on phones. Once
// there are more than that, the row turns into a swipeable, autoplaying
// carousel with dots.
const MONATSSPECIAL_CONFIG = {
  dataUrl: 'data/monatsspecial.json',
  autoplayMs: 5000,
  resumeAfterInteractionMs: 9000,
};
// Must match the .special-card breakpoints in css/style.css
const SPECIAL_ONE_PER_VIEW = '(max-width: 639px)';
const SPECIAL_TWO_PER_VIEW = '(max-width: 1023px)';

const initMonatsspecial = () => {
  const section = document.getElementById('monatsspecial');
  if (!section) return;

  const track = section.querySelector('.special-track');
  const dotsWrap = section.querySelector('.special-dots');
  const navLink = document.querySelector('.main-nav a[href="#monatsspecial"]');
  const keepHidden = () => { section.hidden = true; if (navLink) navLink.hidden = true; };

  fetch(MONATSSPECIAL_CONFIG.dataUrl, { cache: 'no-cache' })
    .then(res => (res.ok ? res.json() : Promise.reject(new Error('no data'))))
    .then(data => {
      const today = new Date().toISOString().slice(0, 10);
      const specials = (data && Array.isArray(data.specials) ? data.specials : []).filter(s => {
        if (!s || !s.poster) return false;
        if (s.start && s.start > today) return false; // not started yet
        if (s.end && s.end < today) return false;     // already expired
        return true;
      });

      if (specials.length === 0) { keepHidden(); return; }

      const captionFor = (s) => {
        const fmt = (iso) => {
          const [y, m, d] = String(iso).split('-');
          return d && m && y ? `${d}.${m}.${y}` : '';
        };
        if (s.end && fmt(s.end)) return `Nur bis ${fmt(s.end)}`;
        if (s.start && fmt(s.start)) return `Ab ${fmt(s.start)}`;
        return '';
      };

      track.replaceChildren(...specials.map((s, i) => {
        const li = document.createElement('li');
        li.className = 'special-card';
        li.setAttribute('role', 'group');
        li.setAttribute('aria-roledescription', 'Monatsspecial');
        li.setAttribute('aria-label', `${i + 1} von ${specials.length}`);

        const img = document.createElement('img');
        img.className = 'special-card-photo';
        img.src = s.poster;
        img.alt = s.alt || 'Monatsspecial';
        img.loading = i === 0 ? 'eager' : 'lazy';
        img.decoding = 'async';
        li.appendChild(img);

        const caption = document.createElement('p');
        caption.className = 'special-card-caption';
        caption.textContent = captionFor(s);
        li.appendChild(caption);

        return li;
      }));

      section.hidden = false;
      if (navLink) navLink.hidden = false;

      const cards = Array.from(track.children);
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const onePerView = window.matchMedia(SPECIAL_ONE_PER_VIEW);
      const twoPerView = window.matchMedia(SPECIAL_TWO_PER_VIEW);

      let index = 0;
      let pages = 0; // 0 = every poster fits, no carousel
      let dots = [];

      const paint = () => dots.forEach((d, i) => {
        d.classList.toggle('is-active', i === index);
        if (i === index) d.setAttribute('aria-current', 'true');
        else d.removeAttribute('aria-current');
      });
      const goTo = (i, smooth = true) => {
        if (!pages) return;
        index = (i + pages) % pages;
        track.scrollTo({
          left: cards[index].offsetLeft - cards[0].offsetLeft,
          behavior: smooth && !reduceMotion ? 'smooth' : 'auto',
        });
        paint();
      };

      // ---- autoplay ----
      let timer = 0;
      let resumeTimer = 0;
      const play = () => {
        if (reduceMotion || timer || !pages) return;
        timer = window.setInterval(() => goTo(index + 1), MONATSSPECIAL_CONFIG.autoplayMs);
      };
      const stop = () => { window.clearInterval(timer); timer = 0; };
      const nudge = () => {
        stop();
        window.clearTimeout(resumeTimer);
        resumeTimer = window.setTimeout(play, MONATSSPECIAL_CONFIG.resumeAfterInteractionMs);
      };

      // Re-run whenever the viewport crosses one of the per-view breakpoints
      const layout = () => {
        const perView = onePerView.matches ? 1 : twoPerView.matches ? 2 : cards.length;
        pages = cards.length > perView ? cards.length - perView + 1 : 0;
        track.classList.toggle('is-carousel', pages > 0);
        dotsWrap.hidden = pages === 0;
        stop();

        dots = Array.from({ length: pages }, (_, i) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'special-dot';
          b.setAttribute('aria-label', `Special ${i + 1} anzeigen`);
          b.addEventListener('click', () => { goTo(i); nudge(); });
          return b;
        });
        dotsWrap.replaceChildren(...dots);

        index = Math.min(index, Math.max(pages - 1, 0));
        if (pages) goTo(index, false);
        else track.scrollLeft = 0;
        play();
      };

      // Keep the active dot in sync when the visitor scrolls / swipes by hand
      let raf = 0;
      track.addEventListener('scroll', () => {
        if (!pages) return;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          const step = cards[1].offsetLeft - cards[0].offsetLeft;
          const nearest = Math.min(pages - 1, Math.max(0, Math.round(track.scrollLeft / step)));
          if (nearest !== index) { index = nearest; paint(); }
        });
      }, { passive: true });

      // Drag-to-scroll for mouse users (touch scrolls natively)
      let dragging = false;
      let dragStartX = 0;
      let dragStartScroll = 0;
      track.addEventListener('pointerdown', (e) => {
        if (!pages || e.pointerType === 'touch') return;
        dragging = true;
        dragStartX = e.clientX;
        dragStartScroll = track.scrollLeft;
        track.setPointerCapture(e.pointerId);
      });
      track.addEventListener('pointermove', (e) => {
        if (dragging) track.scrollLeft = dragStartScroll - (e.clientX - dragStartX);
      });
      const endDrag = () => { if (dragging) { dragging = false; nudge(); } };
      track.addEventListener('pointerup', endDrag);
      track.addEventListener('pointercancel', endDrag);

      section.addEventListener('mouseenter', stop);
      section.addEventListener('mouseleave', play);
      section.addEventListener('focusin', stop);
      section.addEventListener('focusout', play);
      track.addEventListener('touchstart', nudge, { passive: true });
      document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else play(); });

      onePerView.addEventListener('change', layout);
      twoPerView.addEventListener('change', layout);
      layout();
    })
    .catch(keepHidden);
};

document.addEventListener('DOMContentLoaded', () => {
  initMonatsspecial();

  // Mobile nav toggle (not present on danke.html)
  const navToggle = document.getElementById('navToggle');
  const mainNav = document.getElementById('mainNav');

  if (navToggle && mainNav) {
    const closeNav = () => {
      mainNav.classList.remove('open');
      navToggle.setAttribute('aria-expanded', false);
    };

    navToggle.addEventListener('click', () => {
      const isOpen = mainNav.classList.toggle('open');
      navToggle.setAttribute('aria-expanded', isOpen);
    });

    mainNav.querySelectorAll('a').forEach(link => link.addEventListener('click', closeNav));

    // The drawer only exists below 860px (see css/style.css) — don't leave it
    // open in the background when the window is widened past that.
    window.matchMedia('(min-width: 860px)').addEventListener('change', closeNav);
  }

  // Menu tabs + phone accordion. Below 640px each menu group collapses to its
  // heading and only one is open at a time (the first one by default) — the
  // breakpoint matches the .menu-accordion styles in css/style.css.
  const tabs = document.querySelectorAll('.menu-tab');
  const panels = document.querySelectorAll('.menu-panel');
  const menuSection = document.getElementById('speisekarte');
  const accordionMq = window.matchMedia('(max-width: 639px)');

  const syncGroupA11y = (group) => {
    const title = group.querySelector('.menu-group-title');
    if (accordionMq.matches) {
      title.setAttribute('role', 'button');
      title.tabIndex = 0;
      title.setAttribute('aria-expanded', String(group.classList.contains('is-open')));
    } else {
      title.removeAttribute('role');
      title.removeAttribute('tabindex');
      title.removeAttribute('aria-expanded');
    }
  };
  const setGroupOpen = (group, open) => {
    group.classList.toggle('is-open', open);
    syncGroupA11y(group);
  };
  const openFirstGroup = (panel) => {
    panel.querySelectorAll('.menu-group').forEach((g, i) => setGroupOpen(g, i === 0));
  };

  if (menuSection) {
    menuSection.querySelectorAll('.menu-group').forEach(group => {
      const title = group.querySelector('.menu-group-title');
      const chevron = document.createElement('span');
      chevron.className = 'menu-group-chevron';
      chevron.setAttribute('aria-hidden', 'true');
      title.appendChild(chevron);

      const toggle = () => {
        if (!accordionMq.matches) return;
        const wasOpen = group.classList.contains('is-open');
        group.closest('.menu-panel').querySelectorAll('.menu-group').forEach(g => setGroupOpen(g, false));
        if (wasOpen) return;
        setGroupOpen(group, true);
        // Collapsing a longer group above can push this heading up under the
        // sticky header (72px) — scroll it back into view.
        const top = title.getBoundingClientRect().top;
        if (top < 80) window.scrollBy({ top: top - 84, behavior: 'smooth' });
      };
      title.addEventListener('click', toggle);
      title.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
      });
    });

    panels.forEach(openFirstGroup);
    menuSection.classList.add('menu-accordion');
    accordionMq.addEventListener('change', () => {
      menuSection.querySelectorAll('.menu-group').forEach(syncGroupA11y);
    });
  }

  // WAI-ARIA tabs: only the active tab is in the Tab order, arrow keys move between tabs
  const selectTab = (tab) => {
    tabs.forEach(t => { t.classList.remove('active'); t.setAttribute('aria-selected', 'false'); t.tabIndex = -1; });
    panels.forEach(p => p.classList.remove('active'));

    tab.classList.add('active');
    tab.setAttribute('aria-selected', 'true');
    tab.tabIndex = 0;
    const panel = document.getElementById(tab.dataset.target);
    panel.classList.add('active');
    openFirstGroup(panel);
  };
  tabs.forEach((tab, i) => {
    tab.tabIndex = tab.classList.contains('active') ? 0 : -1;
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', (e) => {
      const keys = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 };
      if (!(e.key in keys)) return;
      e.preventDefault();
      const next = tabs[(keys[e.key] + tabs.length) % tabs.length];
      selectTab(next);
      next.focus();
    });
  });

  // Hero background video: some mobile browsers (notably iOS Safari) silently
  // pause the video under memory/power pressure or after the tab is backgrounded,
  // and don't resume it on their own even with autoplay/loop — it just freezes
  // on whatever frame it stopped at. Nudge it back to playing whenever that happens.
  // Visitors who ask for reduced motion get the still poster; everyone can pause
  // the video with the button in the hero's corner.
  const heroVideo = document.querySelector('.hero-video');
  const heroVideoToggle = document.getElementById('heroVideoToggle');
  if (heroVideo) {
    heroVideo.muted = true;
    let heroVideoStopped = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (heroVideoStopped) heroVideo.pause();

    if (heroVideoToggle) {
      const label = heroVideoToggle.querySelector('.visually-hidden');
      const syncToggle = () => {
        heroVideoToggle.classList.toggle('is-stopped', heroVideoStopped);
        label.textContent = heroVideoStopped ? 'Hintergrundvideo abspielen' : 'Hintergrundvideo anhalten';
      };
      heroVideoToggle.addEventListener('click', () => {
        heroVideoStopped = !heroVideoStopped;
        if (heroVideoStopped) heroVideo.pause(); else heroVideo.play().catch(() => {});
        syncToggle();
      });
      syncToggle();
      heroVideoToggle.hidden = false;
    }

    const resumeHeroVideo = () => {
      if (!heroVideoStopped && document.visibilityState === 'visible' && heroVideo.paused) {
        heroVideo.play().catch(() => {});
      }
    };

    // The video file is picked once, by screen shape. A phone turned sideways needs the full
    // picture; it then keeps it, because the full one fits an upright screen too.
    const fullSource = heroVideo.querySelector('source[media]');
    if (fullSource) {
      window.matchMedia(fullSource.media).addEventListener('change', (event) => {
        if (!event.matches || heroVideo.currentSrc === fullSource.src) return;
        heroVideo.autoplay = !heroVideoStopped;
        heroVideo.load();
        resumeHeroVideo();
      });
    }

    heroVideo.addEventListener('pause', resumeHeroVideo);
    heroVideo.addEventListener('stalled', resumeHeroVideo);
    heroVideo.addEventListener('suspend', resumeHeroVideo);
    document.addEventListener('visibilitychange', resumeHeroVideo);
    window.addEventListener('pageshow', resumeHeroVideo);

    // Safari blocks autoplay in Low Power Mode (Mac and iPhone) but allows play()
    // from a user gesture, so start the video on the visitor's first tap, click or key.
    const gestureEvents = ['pointerdown', 'touchstart', 'keydown'];
    const playOnGesture = () => resumeHeroVideo();
    gestureEvents.forEach(type => document.addEventListener(type, playOnGesture, { passive: true }));
    heroVideo.addEventListener('playing', () => {
      gestureEvents.forEach(type => document.removeEventListener(type, playOnGesture));
    }, { once: true });
  }

  // Footer year (not present on danke.html)
  const yearEl = document.getElementById('year');
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  // Cookie consent: apply a stored choice, otherwise ask
  const existingConsent = getConsent();
  if (existingConsent === 'all') {
    applyConsent('all');
  } else if (existingConsent !== 'essential') {
    showConsentBanner();
  }

  // Google Maps placeholder (index.html only): load on demand regardless of
  // the general banner choice — clicking it is its own specific consent.
  const loadMapBtn = document.getElementById('loadMapBtn');
  if (loadMapBtn) {
    loadMapBtn.addEventListener('click', () => {
      loadMapEmbed(document.getElementById('locationMap'));
    });
  }

  // Footer link to reopen the cookie banner and change consent later
  const cookieSettingsBtn = document.getElementById('cookieSettingsBtn');
  if (cookieSettingsBtn) {
    cookieSettingsBtn.addEventListener('click', () => {
      document.getElementById('cookieBanner')?.remove();
      showConsentBanner();
    });
  }

  // Submit the reservation to Web3Forms via fetch instead of a plain HTML
  // form POST, and do the redirect to danke.html ourselves. A plain POST
  // would land on Web3Forms' own result page; this way the guest stays on
  // our site and the navigation works the same on every server.
  const reservationForm = document.getElementById('reservationForm');
  const formStatus = document.getElementById('formStatus');

  // Reservation date & time: block Tuesdays, past dates, same-day times less than
  // two hours from now (the kitchen needs at least that much notice), and times
  // later than LAST_BOOKING_BEFORE_CLOSING minutes before that day's closing time.
  const dateInput = document.getElementById('date');
  const timeInput = document.getElementById('time');
  const pad = (n) => String(n).padStart(2, '0');
  const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  // Betriebsurlaub: first/last closed day (inclusive, YYYY-MM-DD) come from
  // data-from / data-to on #closureNotice (the popup) in index.html. Empty -> off.
  // Until the last closed day is over, the popup is shown on every visit (OK / Escape /
  // a click on the backdrop closes it for that page view - nothing is stored), the note
  // in the reservation section is shown, and the form refuses those days (see validateDate).
  // All texts are written here from the two dates and put into the empty elements of
  // index.html, so the page source never says "Betriebsurlaub" when there is none (search
  // engines and AI assistants read hidden text too). They name the range ("vom 25. bis
  // 30. November") and the first open day after it (Tuesday is Ruhetag).
  const closureNotice = document.getElementById('closureNotice');
  const closureFrom = closureNotice ? closureNotice.dataset.from || '' : '';
  const closureTo = closureNotice ? closureNotice.dataset.to || '' : '';
  const closureWarning = document.getElementById('closureWarning');
  const isoDate = /^\d{4}-\d{2}-\d{2}$/;
  const closureActive = isoDate.test(closureFrom) && isoDate.test(closureTo) &&
    closureFrom <= closureTo && todayStr() <= closureTo;
  const localDate = (iso) => new Date(iso + 'T00:00:00');
  const fmtDay = (d, opts) => d.toLocaleDateString('de-DE', opts).replace(/ /g, '\u00a0');
  const closureRangeText = () => {
    const from = localDate(closureFrom);
    const to = localDate(closureTo);
    if (closureFrom === closureTo) return `am ${fmtDay(to, {day: 'numeric', month: 'long'})}`;
    const longOpts = {day: 'numeric', month: 'long'};
    if (from.getFullYear() !== to.getFullYear()) {
      const withYear = {...longOpts, year: 'numeric'};
      return `vom ${fmtDay(from, withYear)} bis ${fmtDay(to, withYear)}`;
    }
    const fromText = from.getMonth() !== to.getMonth() ? fmtDay(from, longOpts) : `${from.getDate()}.`;
    return `vom ${fromText} bis ${fmtDay(to, longOpts)}`;
  };
  const closureReopenText = () => {
    const d = localDate(closureTo);
    do { d.setDate(d.getDate() + 1); } while (d.getDay() === 2); // skip the Tuesday Ruhetag
    return fmtDay(d, {weekday: 'long', day: 'numeric', month: 'long'});
  };
  const capitalize = (text) => text[0].toUpperCase() + text.slice(1);
  if (closureActive) {
    const range = closureRangeText();
    const reopen = closureReopenText();
    closureNotice.innerHTML = `
      <div class="closure-card" role="dialog" aria-labelledby="closureTitle">
        <p class="closure-card-title" id="closureTitle">
          <svg class="closure-card-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4"></circle>
            <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M5.6 18.4l1.6-1.6M16.8 7.2l1.6-1.6"></path>
          </svg>
          <span>Betriebsurlaub ${range}</span>
        </p>
        <p class="closure-card-text">Ab ${reopen} sind wir wieder für Sie da. In dieser Zeit sind leider keine Reservierungen möglich.</p>
        <button type="button" class="btn btn-dark" id="closureOkBtn">OK</button>
      </div>`;
    document.querySelectorAll('[data-closure-note]').forEach((el) => {
      el.textContent = `${capitalize(range)} ist Betriebsurlaub – in dieser Zeit sind keine Reservierungen möglich.`;
    });
    if (closureWarning) {
      closureWarning.textContent = `${capitalize(range)} ist Betriebsurlaub – an diesen Tagen sind keine Reservierungen möglich. Bitte wählen Sie einen anderen Tag. Ab ${reopen} sind wir wieder für Sie da.`;
    }

    const closeClosureNotice = () => { closureNotice.hidden = true; };
    document.querySelectorAll('[data-closure-note]').forEach((el) => { el.hidden = false; });
    closureNotice.hidden = false;
    document.getElementById('closureOkBtn')?.focus({ preventScroll: true });
    document.getElementById('closureOkBtn')?.addEventListener('click', closeClosureNotice);
    closureNotice.addEventListener('click', (event) => {
      if (event.target === closureNotice) closeClosureNotice();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !closureNotice.hidden) closeClosureNotice();
    });
  }

  // Opening hours for reservations. Keep in sync with the hours shown in index.html.
  const LAST_BOOKING_BEFORE_CLOSING = 30; // minutes
  const OPENING_TIME = '09:00';
  const CLOSING_TIMES = ['19:00', '18:00', null, '18:00', '18:00', '19:00', '19:00']; // Sunday first, null = Ruhetag
  const HOLIDAY_CLOSING_TIME = '16:00';

  const toMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
  const toTime = (minutes) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

  // Easter Sunday (Gregorian calendar, anonymous algorithm)
  const easterSunday = (year) => {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const n = h + l - 7 * m + 114;
    return new Date(year, Math.floor(n / 31) - 1, (n % 31) + 1);
  };
  // Public holidays in Nordrhein-Westfalen
  const FIXED_HOLIDAYS = ['01-01', '05-01', '10-03', '11-01', '12-25', '12-26'];
  // Days after Easter Sunday: Karfreitag, Ostermontag, Christi Himmelfahrt, Pfingstmontag, Fronleichnam
  const EASTER_HOLIDAYS = [-2, 1, 39, 50, 60];
  const isHoliday = (dateStr) => {
    if (FIXED_HOLIDAYS.includes(dateStr.slice(5))) return true;
    const easter = easterSunday(Number(dateStr.slice(0, 4)));
    return EASTER_HOLIDAYS.some((offset) => {
      const d = new Date(easter.getFullYear(), easter.getMonth(), easter.getDate() + offset);
      return dateStr.slice(5) === `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    });
  };
  // Closing time of a day, null on the Ruhetag. No date chosen yet -> the latest one of the week.
  const closingTimeForDate = (dateStr) => {
    if (!dateStr) return CLOSING_TIMES.filter(Boolean).sort().pop();
    const regular = CLOSING_TIMES[localDate(dateStr).getDay()];
    return regular && isHoliday(dateStr) ? HOLIDAY_CLOSING_TIME : regular;
  };
  // Machine-readable hours (the JSON-LD block in index.html) list the normal week. Add the
  // dated exceptions from the same facts the booking check uses: the Betriebsurlaub and the
  // public holidays of the next twelve months. "00:00 to 00:00" means closed all day.
  const hoursData = document.querySelector('script[type="application/ld+json"]');
  // Never let a typo in that hand-edited block stop the booking checks below.
  if (hoursData) try {
    const data = JSON.parse(hoursData.textContent);
    const addHours = (validFrom, validThrough, closes) => data.openingHoursSpecification.push({
      '@type': 'OpeningHoursSpecification',
      opens: closes ? OPENING_TIME : '00:00',
      closes: closes || '00:00',
      validFrom,
      validThrough,
    });
    if (closureActive) addHours(closureFrom, closureTo, null);
    const d = new Date();
    for (let i = 0; i < 366; i++, d.setDate(d.getDate() + 1)) {
      const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const inClosure = closureActive && iso >= closureFrom && iso <= closureTo;
      if (!inClosure && isHoliday(iso)) addHours(iso, iso, closingTimeForDate(iso));
    }
    hoursData.textContent = JSON.stringify(data);
  } catch (error) {
    console.error('Opening hours (JSON-LD):', error);
  }

  // Opening hours list: mark what applies today, from the same facts as the booking check.
  // A public holiday has its own row; during the Betriebsurlaub the day's hours are replaced.
  const hoursList = document.getElementById('hoursList');
  if (hoursList) {
    const today = todayStr();
    const closingTime = closingTimeForDate(today); // null on the Ruhetag
    const onLeave = closureActive && today >= closureFrom && today <= closureTo;
    const row = !onLeave && closingTime && isHoliday(today)
      ? hoursList.querySelector('.hours-holiday')
      : hoursList.children[(new Date().getDay() + 6) % 7]; // the list starts on Monday
    if (row) {
      row.classList.add('is-today');
      const badge = document.createElement('span');
      badge.className = 'hours-today';
      badge.textContent = 'Heute';
      row.querySelector('.hours-day').after(badge);
      if (onLeave && closingTime) {
        const time = row.querySelector('.hours-time');
        time.textContent = 'Betriebsurlaub';
        time.classList.add('closed');
      }
    }
  }

  const lastBookingMinutes = (closingTime) => toMinutes(closingTime) - LAST_BOOKING_BEFORE_CLOSING;
  // In minutes, so late in the evening it goes past 24:00 instead of wrapping to the morning
  const minMinutesForDate = (dateStr) => {
    const opening = toMinutes(OPENING_TIME);
    if (dateStr !== todayStr()) return opening;
    const now = new Date();
    return Math.max(opening, now.getHours() * 60 + now.getMinutes() + 2 * 60);
  };
  const validateDate = () => {
    if (!dateInput) return;
    if (!dateInput.value) {
      dateInput.setCustomValidity('');
      if (closureWarning) closureWarning.hidden = true;
      return;
    }
    const inClosure = closureActive && dateInput.value >= closureFrom && dateInput.value <= closureTo;
    if (closureWarning) closureWarning.hidden = !inClosure;
    if (inClosure) {
      dateInput.setCustomValidity(`${capitalize(closureRangeText())} sind wir im Betriebsurlaub. Bitte wählen Sie einen anderen Tag.`);
      return;
    }
    const closingTime = closingTimeForDate(dateInput.value);
    if (!closingTime) {
      dateInput.setCustomValidity('Dienstags ist Ruhetag. Bitte wählen Sie einen anderen Tag.');
    } else if (minMinutesForDate(dateInput.value) > lastBookingMinutes(closingTime)) {
      dateInput.setCustomValidity('Für heute sind leider keine Reservierungen mehr möglich. Bitte wählen Sie einen anderen Tag.');
    } else {
      dateInput.setCustomValidity('');
    }
  };
  const validateTime = () => {
    if (!dateInput || !timeInput) return;
    const closingTime = closingTimeForDate(dateInput.value);
    const minMinutes = minMinutesForDate(dateInput.value);
    // Ruhetag, or too late for today: validateDate already refuses the day itself
    if (!closingTime || minMinutes > lastBookingMinutes(closingTime)) {
      timeInput.setCustomValidity('');
      return;
    }
    const minTime = toTime(minMinutes);
    const maxTime = toTime(lastBookingMinutes(closingTime));
    timeInput.setAttribute('min', minTime);
    timeInput.setAttribute('max', maxTime);
    if (!timeInput.value) { timeInput.setCustomValidity(''); return; }
    if (timeInput.value < minTime) {
      timeInput.setCustomValidity(dateInput.value === todayStr()
        ? 'Bitte wählen Sie eine Uhrzeit mindestens zwei Stunden im Voraus.'
        : `Bitte wählen Sie eine Uhrzeit ab ${OPENING_TIME} Uhr.`);
    } else if (timeInput.value > maxTime) {
      timeInput.setCustomValidity(dateInput.value
        ? `An diesem Tag schließen wir um ${closingTime} Uhr. Reservierungen sind bis ${maxTime} Uhr möglich.`
        : `Bitte wählen Sie eine Uhrzeit bis ${maxTime} Uhr.`);
    } else {
      timeInput.setCustomValidity('');
    }
  };

  if (dateInput) {
    dateInput.setAttribute('min', todayStr());
    dateInput.addEventListener('input', () => {
      validateDate();
      validateTime();
      // a closed day is explained by the red #closureWarning, so skip the browser's bubble
      if (!closureWarning || closureWarning.hidden) dateInput.reportValidity();
    });
  }
  if (timeInput) {
    timeInput.addEventListener('input', () => {
      validateTime();
      timeInput.reportValidity();
    });
  }

  // Telefon: digits only, plus an optional leading "+" (international numbers)
  // and spaces for readability. Anything else is dropped as it's typed or pasted.
  const phoneInput = document.getElementById('phone');
  const MIN_PHONE_DIGITS = 6;
  const validatePhone = () => {
    if (!phoneInput) return;
    const digits = phoneInput.value.replace(/\D/g, '').length;
    phoneInput.setCustomValidity(phoneInput.value && digits < MIN_PHONE_DIGITS
      ? 'Bitte geben Sie eine gültige Telefonnummer ein.'
      : '');
  };
  if (phoneInput) {
    phoneInput.addEventListener('input', () => {
      const raw = phoneInput.value;
      const clean = raw.replace(/[^\d+ ]/g, '').replace(/(?!^)\+/g, '').replace(/ {2,}/g, ' ');
      if (clean !== raw) {
        const caret = Math.max(0, (phoneInput.selectionStart ?? raw.length) - (raw.length - clean.length));
        phoneInput.value = clean;
        phoneInput.setSelectionRange(caret, caret);
      }
      validatePhone();
    });
  }

  // Party size stepper (1 … 8+) feeding the hidden "Personen" field, which
  // sends "1" … "7" or "8+".
  const guestsInput = document.getElementById('guests');
  const guestsValue = document.getElementById('guestsValue');
  const guestsDec = document.getElementById('guestsDec');
  const guestsInc = document.getElementById('guestsInc');
  if (guestsInput && guestsValue && guestsDec && guestsInc) {
    const MAX_GUESTS = 8;
    let guests = Math.min(MAX_GUESTS, Math.max(1, parseInt(guestsInput.value, 10) || 2));
    const renderGuests = () => {
      guestsValue.textContent = guests >= MAX_GUESTS ? `${MAX_GUESTS}+ Personen` : guests === 1 ? '1 Person' : `${guests} Personen`;
      guestsInput.value = guests >= MAX_GUESTS ? `${MAX_GUESTS}+` : String(guests);
      // aria-disabled rather than disabled, so keyboard focus isn't dropped at the limits
      guestsDec.setAttribute('aria-disabled', String(guests <= 1));
      guestsInc.setAttribute('aria-disabled', String(guests >= MAX_GUESTS));
    };
    guestsDec.addEventListener('click', () => { guests = Math.max(1, guests - 1); renderGuests(); });
    guestsInc.addEventListener('click', () => { guests = Math.min(MAX_GUESTS, guests + 1); renderGuests(); });
    renderGuests();
  }

  // Shape the form fields into what the café reads in the reservation email:
  // a subject with the key facts (visible right in the inbox), the date with
  // its weekday, the booking details first, and empty fields left out.
  const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  const describeReservation = (fields) => {
    const day = new Date(fields.Datum + 'T00:00:00');
    const weekday = WEEKDAYS[day.getDay()];
    const shortDate = `${pad(day.getDate())}.${pad(day.getMonth() + 1)}.`;
    const time = `${fields.Uhrzeit} Uhr`;
    const guests = fields.Personen === '1' ? '1 Person' : `${fields.Personen} Personen`;
    const details = Object.fromEntries(Object.entries({
      Name: fields.Name,
      Datum: `${weekday}, ${shortDate}${day.getFullYear()}`,
      Uhrzeit: time,
      Personen: fields.Personen,
      Telefon: fields.Telefon,
      email: fields.email,
      Nachricht: fields.Nachricht,
    }).map(([key, value]) => [key, String(value ?? '').trim()]).filter(([, value]) => value));
    return {
      subject: `Reservierung: ${weekday.slice(0, 2)}, ${shortDate} · ${time} · ${guests} · ${details.Name}`,
      details,
    };
  };

  // If Web3Forms is unreachable or rejects the request, don't lose the guest:
  // offer a mailto link with their reservation details already filled in.
  const showMailFallback = (recipient, subject, details) => {
    const body = Object.entries(details)
      .map(([key, value]) => `${key === 'email' ? 'E-Mail' : key}: ${value}`)
      .join('\r\n');
    const link = document.createElement('a');
    link.href = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    link.textContent = recipient;
    formStatus.textContent = 'Senden fehlgeschlagen. Bitte versuchen Sie es erneut oder schicken Sie uns Ihre Reservierung per E-Mail (Ihre Angaben sind schon eingetragen): ';
    formStatus.append(link);
  };

  if (reservationForm) {
    reservationForm.addEventListener('submit', (event) => {
      event.preventDefault();
      validateDate();
      validateTime();
      validatePhone();
      if (!reservationForm.checkValidity()) {
        if (closureWarning && !closureWarning.hidden) {
          // closed day: the red text explains it - bring it into view instead of a bubble
          closureWarning.scrollIntoView({ block: 'center', behavior: 'smooth' });
        } else {
          reservationForm.reportValidity();
        }
        return;
      }

      const submitButton = reservationForm.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      formStatus.textContent = 'Wird gesendet ...';

      const fields = {};
      new FormData(reservationForm).forEach((value, key) => { fields[key] = value; });
      const { subject, details } = describeReservation(fields);
      // Web3Forms' own fields first, then the details in reading order.
      // botcheck is undefined unless a bot ticked it, and JSON drops it then.
      const { access_key, from_name, botcheck } = fields;
      const payload = { access_key, from_name, botcheck, subject, ...details };
      const recipient = reservationForm.dataset.mailto;

      fetch(reservationForm.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(response => {
          if (!response.ok) throw new Error('Request failed');
          return response.json();
        })
        .then(result => {
          // Don't send the guest to danke.html if Web3Forms says the
          // reservation wasn't delivered (success: false).
          if (String(result.success) === 'false') throw new Error(result.message || 'Request rejected');
          window.location.href = new URL('danke.html', window.location.href).href;
        })
        .catch(() => {
          submitButton.disabled = false;
          showMailFallback(recipient, subject, details);
        });
    });
  }
});
