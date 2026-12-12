// key10000 — site interactions. Small, dependency-free, progressive.
(() => {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(pointer: fine)').matches;
  const isEn = () => root.lang === 'en';

  /* ---------------- language ---------------- */
  const langButtons = [...document.querySelectorAll('.lang button')];

  function setLang(l, save) {
    root.lang = l === 'en' ? 'en' : 'zh-CN';
    langButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.l === l)));
    const body = document.body;
    if (body && body.dataset.titleZh) {
      document.title = l === 'en' ? body.dataset.titleEn : body.dataset.titleZh;
    }
    if (save) {
      try { localStorage.setItem('lang', l); } catch (e) { /* ignore */ }
    }
    window.dispatchEvent(new Event('langchange'));
  }

  const visibleState = () => document.querySelector('.state ' + (isEn() ? '.en-only' : '.zh-only'));

  /* ---------------- hero scramble ---------------- */
  const scramble = (() => {
    let pool = null;
    const latin = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    const running = new WeakMap();

    function cjkPool() {
      if (!pool) {
        const chars = new Set((document.body.textContent.match(/[一-鿿]/g) || ['一']));
        pool = [...chars];
      }
      return pool;
    }

    return function scramble(el, total = 900) {
      if (reduce || !el) return;
      const nodes = [];
      const walk = (n) => {
        n.childNodes.forEach((c) => {
          if (c.nodeType === 3) nodes.push(c);
          else if (c.nodeType === 1) walk(c);
        });
      };
      walk(el);
      const finals = nodes.map((n) => (n.__final ??= n.nodeValue));
      const len = finals.reduce((a, s) => a + s.length, 0) || 1;
      const step = Math.min(55, (total - 250) / len);
      const t0 = performance.now();
      const id = {};
      running.set(el, id);
      const P = cjkPool();

      setTimeout(() => {
        if (running.get(el) !== id) return;
        running.delete(el);
        nodes.forEach((n, j) => { n.nodeValue = finals[j]; });
      }, total + 300);

      (function frame(now) {
        if (running.get(el) !== id) return;
        let k = 0;
        let done = true;
        nodes.forEach((n, j) => {
          let out = '';
          for (const ch of finals[j]) {
            const settle = 250 + k * step;
            k++;
            if (now - t0 >= settle || !/[一-鿿A-Za-z]/.test(ch)) {
              out += ch;
              continue;
            }
            done = false;
            out += /[A-Za-z]/.test(ch) ? latin[(Math.random() * latin.length) | 0] : P[(Math.random() * P.length) | 0];
          }
          n.nodeValue = out;
        });
        if (!done) requestAnimationFrame(frame);
      })(t0);
    };
  })();

  window.addEventListener('langchange', () => scramble(visibleState(), 700));

  langButtons.forEach((b) => {
    b.addEventListener('click', () => setLang(b.dataset.l, true));
  });
  setLang(root.lang === 'en' ? 'en' : 'zh', false);

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => scramble(visibleState(), 1100));
  } else {
    scramble(visibleState(), 900);
  }

  /* ---------------- dot grid spotlight ---------------- */
  (() => {
    const fx = document.querySelector('.fx');
    if (!fx || !finePointer || reduce) return;
    let tx = -999, ty = -999, x = -999, y = -999;
    let raf = 0;

    function tick() {
      x += (tx - x) * 0.18;
      y += (ty - y) * 0.18;
      fx.style.setProperty('--mx', x.toFixed(1) + 'px');
      fx.style.setProperty('--my', y.toFixed(1) + 'px');
      if (Math.abs(tx - x) > 0.5 || Math.abs(ty - y) > 0.5) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
      }
    }

    window.addEventListener('pointermove', (e) => {
      tx = e.clientX;
      ty = e.clientY;
      fx.style.setProperty('--on', '1');
      if (!raf) raf = requestAnimationFrame(tick);
    }, { passive: true });

    document.addEventListener('pointerleave', () => {
      fx.style.setProperty('--on', '0');
    });
  })();

  /* ---------------- section spy (home) ---------------- */
  (() => {
    const links = [...document.querySelectorAll('.spy a')];
    if (!links.length) return;
    const targets = links
      .map((a) => document.querySelector(a.getAttribute('href')))
      .filter(Boolean);

    let ticking = false;
    function update() {
      ticking = false;
      const probe = window.scrollY + window.innerHeight * 0.38;
      let active = 0;
      targets.forEach((t, i) => {
        const top = t.getBoundingClientRect().top + window.scrollY;
        if (top <= probe) active = i;
      });
      links.forEach((a, i) => a.classList.toggle('on', i === active));
    }
    function onScroll() {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
  })();

  /* ---------------- reveal on scroll ---------------- */
  (() => {
    if (reduce || !('IntersectionObserver' in window)) return;
    const items = document.querySelectorAll(
      '.sec, .hero > .poem, .hero > .lede, .hero > .focus, .post-item, .year-group, .page-head, .article-head, .article-wrap, .pager'
    );
    if (!items.length) return;
    items.forEach((el) => el.classList.add('reveal'));
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.04, rootMargin: '0px 0px -6% 0px' });
    items.forEach((el) => io.observe(el));
  })();

  /* ---------------- reading progress ---------------- */
  (() => {
    const bar = document.querySelector('.progress');
    if (!bar) return;
    let ticking = false;
    function update() {
      ticking = false;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      bar.style.width = (p * 100).toFixed(2) + '%';
    }
    window.addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    window.addEventListener('resize', update);
    update();
  })();

  /* ---------------- TOC active heading ---------------- */
  (() => {
    const links = [...document.querySelectorAll('.toc a')];
    if (!links.length) return;
    const byId = new Map();
    links.forEach((a) => {
      const id = decodeURIComponent(a.getAttribute('href').slice(1));
      if (!byId.has(id)) byId.set(id, []);
      byId.get(id).push(a);
    });
    const headings = [...document.querySelectorAll('.prose h2[id], .prose h3[id]')]
      .filter((h) => byId.has(h.id));
    if (!headings.length) return;

    let ticking = false;
    function update() {
      ticking = false;
      let current = null;
      for (const h of headings) {
        if (h.getBoundingClientRect().top <= 120) current = h;
        else break;
      }
      links.forEach((a) => a.classList.remove('on'));
      if (current) (byId.get(current.id) || []).forEach((a) => a.classList.add('on'));
    }
    window.addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    window.addEventListener('resize', update);
    update();
  })();

  /* ---------------- image lightbox ---------------- */
  (() => {
    const dlg = document.getElementById('lightbox');
    if (!dlg || typeof dlg.showModal !== 'function') return;
    const img = dlg.querySelector('img');
    const closeBtn = dlg.querySelector('.lb-close');
    document.querySelectorAll('.prose img').forEach((im) => {
      im.addEventListener('click', () => {
        img.src = im.currentSrc || im.src;
        img.alt = im.alt || '';
        dlg.showModal();
      });
    });
    if (closeBtn) closeBtn.addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  })();
})();
