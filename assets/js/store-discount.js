/* 0515.kr 목회 스토어 — 교회·사역 등록 승인 회원 할인 표시 (2026-12-31)
   · 로그인한 회원이 교회·사역 등록 승인을 받았으면(교회 30% · 사역자 10% — 관리자가 바꿈)
     상품 카드 · 상세 가격표 · 구매 창의 금액이 승인 할인가로 바뀝니다.
   · 할인율은 서버(/api/me)가 내려 주는 값을 씁니다 — 화면에 숫자를 박아 두지 않습니다.
   · 구매 창(buy-sheet.js)은 window.MJ_MEMBER_DC 를 읽습니다. */
(function () {
  'use strict';
  var E = window.EGMembers;
  if (!E) return;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function won(n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; }

  var DC_CSS = ''
    + '.price .eg-was{font-size:13px;font-weight:600;color:rgba(220,234,255,.62);text-decoration:line-through;margin-right:7px;}'
    + '.price.eg-dc b{color:#f6e3b4;}'
    + '.eg-dc-line{display:block;margin-top:5px;font-size:12.5px;font-weight:800;color:#f6e3b4;}'
    + '.eg-dc-tag{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:800;color:#12377e;background:#f4d486;border-radius:999px;padding:3px 9px;margin-right:6px;vertical-align:middle;}'
    + '.pl-choice-card.eg-choice{box-shadow:0 0 0 2px rgba(201,169,109,.6) inset;}';
  function injectCss() {
    if (document.getElementById('eg-dc-style')) return;
    var st = document.createElement('style'); st.id = 'eg-dc-style'; st.textContent = DC_CSS; document.head.appendChild(st);
  }


  /* 가격 숫자 → 상세 페이지 가격표 모양 (10만 원) */
  function tierVal(n) {
    n = Number(n) || 0;
    if (n >= 10000 && n % 10000 === 0) return (n / 10000).toLocaleString('ko-KR') + '<small>만 원</small>';
    return n.toLocaleString('ko-KR') + '<small>원</small>';
  }

  E.ready(function () {
    var m = E.state.member;
    var rate = E.myRate();
    if (!m || !rate) return;
    var kind = m.churchKind;
    var label = E.rateLabel(kind);                     /* 예: 교회 등록 승인 30% DC */
    window.MJ_MEMBER_DC = { rate: rate, kind: kind, label: label };
    injectCss();

    /* 구매 창이 이미 만들어졌으면 다시 (할인 칸이 생기도록) */
    if (window.MJ_BUY && window.MJ_BUY.refresh) { try { window.MJ_BUY.refresh(); } catch (e) {} }

    /* ① 목록(store.html) 상품 카드 */
    var cards = document.querySelectorAll('.pc');
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var quick = card.querySelector('.js-quickbuy[data-base]');
      if (!quick) continue;
      var base = Number(quick.getAttribute('data-base')) || 0;
      if (!base) continue;
      var price = card.querySelector('.price');
      if (!price || price.getAttribute('data-dc') === '1') continue;
      var b = price.querySelector('b');
      if (!b) continue;
      var orig = b.textContent;
      var dc = E.discounted(base, rate);
      b.innerHTML = '<span class="eg-was">' + esc(orig) + '</span>' + esc(E.manwon(dc));
      price.classList.add('eg-dc');
      price.setAttribute('data-dc', '1');
      var line = document.createElement('span');
      line.className = 'eg-dc-line';
      line.textContent = label + ' 적용';
      price.appendChild(line);
    }

    /* ② 상세 페이지 — 가격표 · 「바로 구매」 단추 · 구매 창 */
    var mount = document.getElementById('buySheet');
    if (!mount) return;
    var dbase = Number(mount.getAttribute('data-base')) || 0;
    if (!dbase) return;
    var ddc = E.discounted(dbase, rate);
    var hcta = document.querySelector('.hcta');
    if (hcta) {
      var buyBtn = hcta.querySelector('button.buy');
      if (buyBtn) buyBtn.textContent = '바로 구매 · ' + E.manwon(ddc) + ' (' + rate + '% DC)';
      var p = hcta.querySelector('p');
      if (p && p.getAttribute('data-dc') !== '1') {
        p.setAttribute('data-dc', '1');
        p.innerHTML = '<span class="eg-dc-tag">' + esc(label) + '</span> 적용가 · 정가 ' + esc(won(dbase));
      }
    }
    var tiers = document.querySelector('.tiers');
    if (tiers && !tiers.querySelector('[data-dc-tier]')) {
      var t = document.createElement('div');
      t.className = 'tier final';
      t.setAttribute('data-dc-tier', '1');
      t.innerHTML = '<div class="t">' + esc(kind === 'church' ? '교회 등록 승인 회원' : '사역자 등록 승인 회원') + ' · ' + rate + '% DC</div>' +
        '<div class="was">' + esc(E.manwon(dbase)) + '</div>' +
        '<div class="v">' + tierVal(ddc) + '</div>' +
        '<div class="s">교회·사역 등록 승인 회원에게 자동 적용</div>';
      tiers.insertBefore(t, tiers.firstChild);
    }
  });
})();
