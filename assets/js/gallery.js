/*
 * Bildrutnät enligt mall1.jpg – 3 kolumner x 5 rader = 15 rutor per sida.
 *  - Första sidan: mittenrutan (nr 8) är OM, rutan längst ner till höger är pil framåt.
 *  - Mellansidor: pil bakåt längst ner till vänster, pil framåt längst ner till höger.
 *  - Sista sidan: bara pil bakåt längst ner till vänster.
 * Bildlistan ligger i window.GALLERY (se askar.html).
 */
(function () {
  var G = window.GALLERY;
  var SLOTS = 15, CENTER = 7, BOTTOM_LEFT = 12, BOTTOM_RIGHT = 14;
  var grid = document.getElementById('grid');

  // Dela upp bilderna på sidor
  function buildPages(images) {
    var pages = [], i = 0, n = images.length;
    while (i < n || pages.length === 0) {
      var first = pages.length === 0;
      var reserved = [];
      if (first) reserved.push(CENTER); else reserved.push(BOTTOM_LEFT);
      // finns det fler bilder än som får plats om vi inte reserverar framåtpilen?
      var capIfLast = SLOTS - reserved.length;
      var isLast = (n - i) <= capIfLast;
      if (!isLast) reserved.push(BOTTOM_RIGHT);
      var slots = [];
      for (var s = 0; s < SLOTS; s++) {
        if (first && s === CENTER) slots.push({ type: 'om' });
        else if (!first && s === BOTTOM_LEFT) slots.push({ type: 'prev' });
        else if (!isLast && s === BOTTOM_RIGHT) slots.push({ type: 'next' });
        else if (i < n) slots.push({ type: 'img', index: i++ });
        else slots.push({ type: 'empty' });
      }
      pages.push(slots);
    }
    return pages;
  }

  // Fast layout (en enda sida, t.ex. KAROSS): G.layout = 15 poster, filnamn eller {type:'om', ...}
  function buildLayout(layout) {
    return [layout.map(function (e) {
      if (typeof e === 'string') return { type: 'img', index: G.images.indexOf(e) };
      return e;
    })];
  }

  var pages = G.layout ? buildLayout(G.layout) : buildPages(G.images);
  var params = new URLSearchParams(location.search);
  var page = Math.min(Math.max(parseInt(params.get('sida'), 10) || 1, 1), pages.length);

  function url(p) { return G.pageUrl + (p > 1 ? '?sida=' + p : ''); }
  function icon(id) { return '<svg aria-hidden="true"><use href="#' + id + '"/></svg>'; }

  var html = '';
  pages[page - 1].forEach(function (slot) {
    if (slot.type === 'img') {
      var src = G.base + G.images[slot.index];
      html += '<button class="tile tile-img" type="button" data-index="' + slot.index + '" aria-label="Visa bild ' + (slot.index + 1) + '">' +
              '<img src="' + src + '" alt="Verk av Åskar Lilja" decoding="async"></button>';
    } else if (slot.type === 'om') {
      html += '<a class="tile tile-om" href="' + (slot.href || G.omHref) + '" aria-label="' + (slot.label || G.omLabel || 'Om') + '">' + icon(slot.symbol || 'om-icon') + '</a>';
    } else if (slot.type === 'next') {
      html += '<a class="tile tile-next" href="' + url(page + 1) + '" rel="next" aria-label="Nästa sida">' + icon('arrow-icon') + '</a>';
    } else if (slot.type === 'prev') {
      html += '<a class="tile tile-prev" href="' + url(page - 1) + '" rel="prev" aria-label="Föregående sida">' + icon('arrow-icon') + '</a>';
    } else {
      html += '<div class="tile tile-empty" aria-hidden="true"></div>';
    }
  });
  grid.innerHTML = html;
  if (pages.length > 1) document.title = document.title.replace(/^(.+?) –/, '$1 ' + page + '/' + pages.length + ' –');

  // OM-rutan (finns bara på första sidan) skakar till en gång när sidan har laddats
  var om = grid.querySelector('.tile-om');
  if (om && G.shakeOnLoad !== false) {
    var shake = function () { setTimeout(function () { om.classList.add('shake'); }, 150); };
    if (document.readyState === 'complete') shake();
    else window.addEventListener('load', shake);
    om.addEventListener('animationend', function () { om.classList.remove('shake'); });
  }

  // Lightbox
  var lb = document.getElementById('lightbox');
  var lbImg = lb.querySelector('img');
  var current = 0;
  var preloaded = {};
  function preload(i) {
    i = (i + G.images.length) % G.images.length;
    if (preloaded[i]) return;
    preloaded[i] = new Image();
    preloaded[i].src = G.base + G.images[i];
  }
  function show(i) {
    current = (i + G.images.length) % G.images.length;
    lbImg.src = G.base + G.images[current];
    preload(current + 1); preload(current - 1);
  }
  grid.addEventListener('click', function (e) {
    var t = e.target.closest('.tile-img');
    if (!t) return;
    show(+t.dataset.index);
    lb.showModal();
    // Öppnad med finger/mus (inte tangentbord): ta bort fokus från stäng-knappen så att ingen fokusram syns
    if (e.detail > 0 && document.activeElement) document.activeElement.blur();
  });
  lb.querySelector('.lb-close').onclick = function () { lb.close(); };
  lb.querySelector('.lb-prev').onclick = function (e) { e.stopPropagation(); show(current - 1); };
  lb.querySelector('.lb-next').onclick = function (e) { e.stopPropagation(); show(current + 1); };
  var justSwiped = false;
  lb.addEventListener('click', function (e) {
    if (justSwiped) { justSwiped = false; return; }
    if (e.target === lb || e.target === lbImg) lb.close();
  });

  // Swipe i bildvisningen (mobil): vänster/höger = nästa/föregående bild, nedåt = stäng.
  // Bilden följer fingret medan man drar.
  var sx = 0, sy = 0, st = 0, dx = 0, dy = 0, axis = null, tracking = false;
  function setImg(transform, opacity, animate) {
    lbImg.style.transition = animate ? 'transform .22s ease-out, opacity .22s ease-out' : 'none';
    lbImg.style.transform = transform;
    lbImg.style.opacity = opacity;
  }
  lb.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1 || e.target.closest('button')) { tracking = false; return; }
    tracking = true; axis = null; dx = dy = 0;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now();
  }, { passive: true });
  lb.addEventListener('touchmove', function (e) {
    if (!tracking) return;
    if (e.touches.length !== 1) { tracking = false; setImg('', '', true); return; }
    dx = e.touches[0].clientX - sx; dy = e.touches[0].clientY - sy;
    if (!axis && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (!axis) return;
    e.preventDefault();
    if (axis === 'x') setImg('translateX(' + dx + 'px)', 1 - Math.min(Math.abs(dx) / innerWidth, .5), false);
    else if (dy > 0) setImg('translateY(' + dy + 'px)', 1 - Math.min(dy / innerHeight, .6), false);
  }, { passive: false });
  lb.addEventListener('touchend', function () {
    if (!tracking || !axis) { tracking = false; return; }
    tracking = false; justSwiped = true;
    setTimeout(function () { justSwiped = false; }, 400);
    var fast = (Date.now() - st) < 300;
    if (axis === 'x' && (Math.abs(dx) > innerWidth * .2 || (fast && Math.abs(dx) > 40))) {
      var dir = dx < 0 ? 1 : -1;
      setImg('translateX(' + (-dir * innerWidth) + 'px)', 0, true);
      setTimeout(function () {
        show(current + dir);
        setImg('translateX(' + (dir * innerWidth * .4) + 'px)', 0, false);
        void lbImg.offsetWidth;
        setImg('translateX(0)', 1, true);
      }, 180);
    } else if (axis === 'y' && (dy > innerHeight * .2 || (fast && dy > 60))) {
      setImg('translateY(' + innerHeight + 'px)', 0, true);
      setTimeout(function () { lb.close(); }, 180);
    } else {
      setImg('', '', true);
    }
  });
  lb.addEventListener('touchcancel', function () { tracking = false; setImg('', '', true); });
  lb.addEventListener('close', function () { setImg('', '', false); });

  // Swipe på rutnätet (mobil): vänster/höger = nästa/föregående sida
  var gx = 0, gy = 0, gt = 0, gTrack = false;
  document.addEventListener('touchstart', function (e) {
    gTrack = !lb.open && e.touches.length === 1;
    if (gTrack) { gx = e.touches[0].clientX; gy = e.touches[0].clientY; gt = Date.now(); }
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (!gTrack || lb.open) return;
    gTrack = false;
    var t = e.changedTouches[0], ddx = t.clientX - gx, ddy = t.clientY - gy;
    if (Math.abs(ddx) < 50 || Math.abs(ddx) < Math.abs(ddy) * 1.5 || Date.now() - gt > 800) return;
    if (ddx < 0 && page < pages.length) location.href = url(page + 1);
    if (ddx > 0 && page > 1) location.href = url(page - 1);
  }, { passive: true });

  // Hover-skak (används på KAROSS): OM-rutorna skakar när muspekaren förs över dem
  if (G.shakeOnHover) {
    grid.querySelectorAll('.tile-om').forEach(function (t) {
      t.addEventListener('mouseenter', function () {
        t.classList.remove('hover-shake'); void t.offsetWidth; t.classList.add('hover-shake');
      });
      t.addEventListener('animationend', function () { t.classList.remove('hover-shake'); });
    });
  }

  // Tangentbord: piltangenter bläddrar
  document.addEventListener('keydown', function (e) {
    if (lb.open) {
      if (e.key === 'ArrowLeft') show(current - 1);
      if (e.key === 'ArrowRight') show(current + 1);
      return;
    }
    if (e.key === 'ArrowLeft' && page > 1) location.href = url(page - 1);
    if (e.key === 'ArrowRight' && page < pages.length) location.href = url(page + 1);
  });
})();
