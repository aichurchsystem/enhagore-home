/* 0515.kr 소식 게시판 — assets/news/news.json 을 읽어 네 갈래 목록과 '다른 소식'을 그린다.
   · news.html        : #tabs(갈래 탭) · #panels(갈래별 게시판) · #newsState(안내)
   · news-<…>.html    : body[data-news-id] · #more(다른 소식)
   규칙은 assets/news/README.md. */
(function () {
  'use strict';
  var SRC = 'assets/news/news.json';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[1] + '. ' + m[2] + '. ' + m[3] + '.' : String(iso || '');
  }
  function sortItems(list) {
    return (list || []).slice().sort(function (a, b) {
      var da = String(a.date || ''), db = String(b.date || '');
      if (da !== db) return da < db ? 1 : -1;
      return String(b.id || '').localeCompare(String(a.id || ''));
    });
  }
  function catName(data, key) {
    var cats = data.categories || [];
    for (var i = 0; i < cats.length; i++) if (cats[i].key === key) return cats[i].name;
    return key || '';
  }
  function load() {
    return fetch(SRC, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  /* ── 목록 화면 (news.html) ───────────────────────────────── */
  function initList() {
    var tabs = document.getElementById('tabs');
    var panels = document.getElementById('panels');
    var state = document.getElementById('newsState');
    if (!tabs || !panels) return;

    load().then(function (data) {
      var cats = data.categories || [];
      var items = sortItems(data.items);
      if (!cats.length) cats = [{ key: 'youth', name: '청소년', desc: '' }];

      var keys = cats.map(function (c) { return c.key; });

      tabs.innerHTML = cats.map(function (c, i) {
        var n = items.filter(function (it) { return it.cat === c.key; }).length;
        return '<button type="button" role="tab" data-cat="' + esc(c.key) + '" aria-selected="' + (i === 0 ? 'true' : 'false') + '">' +
          esc(c.name) + '<b>' + n + '</b></button>';
      }).join('');

      panels.innerHTML = cats.map(function (c) {
        var mine = items.filter(function (it) { return it.cat === c.key; });
        var rows = mine.map(function (it) {
          return '<a class="row" href="' + esc(it.href) + '">' +
            '<div class="ph"><img src="' + esc(it.image) + '" alt="" loading="lazy"></div>' +
            '<div class="tx"><span class="cat">' + esc(c.name) + '</span>' +
              '<h3>' + esc(it.title) + '</h3>' +
              '<p>' + esc(it.summary) + '</p>' +
              '<div class="meta"><b>' + esc(it.source) + '</b> · ' + esc(fmtDate(it.date)) + '</div></div>' +
            '<span class="go">자세히 →</span></a>';
        }).join('');
        if (!mine.length) rows = '<p class="empty">아직 이 게시판에 올라온 소식이 없습니다. 새 소식이 올라오면 여기에 보입니다.</p>';
        return '<section class="panel" id="panel-' + esc(c.key) + '" data-cat="' + esc(c.key) + '" role="tabpanel">' +
          '<div class="phead"><span class="pnum">' + (c.key === 'youth' ? 'YOUTH' : c.key === 'baekseok' ? 'BAEKSEOK' : c.key === 'christian' ? 'CHRISTIAN' : 'EVENTS') + '</span>' +
            '<div class="ptx"><h2>' + esc(c.name) + ' 게시판</h2><p>' + esc(c.desc || '') + '</p></div>' +
            '<span class="pcnt"><b>' + mine.length + '</b>건</span></div>' +
          '<div class="board">' + rows + '</div></section>';
      }).join('');

      if (state) state.hidden = true;

      function select(cat, push) {
        if (keys.indexOf(cat) < 0) cat = keys[0];
        var btns = tabs.querySelectorAll('button');
        for (var i = 0; i < btns.length; i++) {
          var on = btns[i].getAttribute('data-cat') === cat;
          btns[i].className = on ? 'on' : '';
          btns[i].setAttribute('aria-selected', on ? 'true' : 'false');
        }
        var ps = panels.querySelectorAll('.panel');
        for (var j = 0; j < ps.length; j++) ps[j].hidden = (ps[j].getAttribute('data-cat') !== cat);
        if (push !== false) {
          try {
            var u = new URL(location.href);
            if (cat === keys[0]) u.searchParams.delete('cat'); else u.searchParams.set('cat', cat);
            u.hash = '';
            history.replaceState(null, '', u.pathname + u.search);
          } catch (e) { /* file:// 등 */ }
        }
      }

      function fromUrl() {
        var q = '';
        try { q = new URLSearchParams(location.search).get('cat') || ''; } catch (e) {}
        var h = (location.hash || '').replace(/^#/, '');
        if (q && keys.indexOf(q) >= 0) return q;
        if (h && keys.indexOf(h) >= 0) return h;
        return keys[0];
      }

      tabs.addEventListener('click', function (ev) {
        var b = ev.target.closest ? ev.target.closest('button[data-cat]') : null;
        if (b) select(b.getAttribute('data-cat'));
      });
      window.addEventListener('hashchange', function () { select(fromUrl()); });
      select(fromUrl(), false);
    }).catch(function () {
      if (state) { state.hidden = false; state.textContent = '소식을 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.'; }
    });
  }

  /* ── 상세 화면의 '다른 소식' ─────────────────────────────── */
  function initMore() {
    var box = document.getElementById('more');
    var list = document.getElementById('moreList');
    if (!box || !list) return;
    var cur = document.body.getAttribute('data-news-id') || '';
    load().then(function (data) {
      var items = sortItems(data.items).filter(function (it) { return it.id !== cur; }).slice(0, 3);
      if (!items.length) { box.hidden = true; return; }
      list.innerHTML = items.map(function (it) {
        return '<a class="mc" href="' + esc(it.href) + '">' +
          '<span class="mcat">' + esc(catName(data, it.cat)) + '</span>' +
          '<h3>' + esc(it.title) + '</h3>' +
          '<div class="mmeta"><b>' + esc(it.source) + '</b> · ' + esc(fmtDate(it.date)) + '</div>' +
          '<span class="mgo">자세히 →</span></a>';
      }).join('');
      box.hidden = false;
    }).catch(function () { box.hidden = true; });
  }

  function start() { initList(); initMore(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
