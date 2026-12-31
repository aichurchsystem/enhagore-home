/* 0515.kr — 회원 공용 (2026-12-31)
   ────────────────────────────────────────────────────────────────
   · 회원가입 · 로그인 화면(account.html), 동역자 게시판(board.html),
     관리자 화면(admin-members.html), 서식 내려받기(forms.html),
     스토어 할인 표시가 모두 이 파일 하나를 거칩니다.
   · 서버는 같은 주소의 /api/* (Cloudflare Worker · 0515.kr/api/*).
     주소를 따로 둘 때만 <script> 앞에 window.EG_API = 'https://…' 로 지정합니다.
   · 쿠키(세션)는 서버가 HttpOnly 로 굽습니다 — 이 스크립트는 토큰을 저장하지 않습니다.
   ──────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  var API = (window.EG_API != null ? String(window.EG_API) : '').replace(/\/+$/, '');
  var state = { member: null, admin: false, discount: { church: 30, worker: 10 }, offline: false, loaded: false };
  var waiters = [];

  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', credentials: 'same-origin', headers: {} };
    if (opts.body !== undefined) {
      init.headers['content-type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    return fetch(API + path, init).then(function (r) {
      var ct = r.headers.get('content-type') || '';
      if (ct.indexOf('application/json') === -1) {
        return { ok: false, status: r.status, data: { ok: false, message: '서버에 닿지 않았습니다.', offline: true } };
      }
      return r.json().catch(function () { return { ok: false, message: '응답을 읽지 못했습니다.' }; })
        .then(function (data) { return { ok: r.ok && data && data.ok !== false, status: r.status, data: data }; });
    }).catch(function () {
      return { ok: false, status: 0, data: { ok: false, message: '서버에 닿지 않습니다. 잠시 뒤 다시 해 주세요.', offline: true } };
    });
  }

  /* ── 내 상태 ─────────────────────────────────────────────── */
  function refresh() {
    return api('/api/me').then(function (res) {
      if (res.status === 0 || (res.data && res.data.offline)) {
        state.offline = true;
      } else if (res.ok) {
        state.member = res.data.member || null;
        state.admin = !!res.data.admin;
        if (res.data.discount) state.discount = res.data.discount;
        state.offline = false;
      }
      state.loaded = true;
      paintNav();
      var w = waiters; waiters = [];
      for (var i = 0; i < w.length; i++) { try { w[i](state); } catch (e) { console.error(e); } }
      return state;
    });
  }

  /* ready(cb) — 회원 상태를 확인한 뒤 cb(state) 를 부릅니다. cb 없이 부르면 Promise */
  function ready(cb) {
    if (typeof cb === 'function') {
      if (state.loaded) { try { cb(state); } catch (e) { console.error(e); } }
      else waiters.push(cb);
      return;
    }
    if (state.loaded) return Promise.resolve(state);
    return new Promise(function (resolve) { waiters.push(resolve); });
  }

  function paintNav() {
    var gate = document.getElementById('dlgate');
    if (gate) gate.classList.toggle('is-member', !!state.member);
    var links = document.querySelectorAll('.hd nav a.acct, .eg-hd nav a.acct');
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      if (a.getAttribute('data-acct-orig') == null) a.setAttribute('data-acct-orig', a.textContent);
      if (state.member) {
        a.textContent = state.member.name + '님';
        a.href = 'account.html';
        a.title = '내 정보 · 로그아웃';
      } else {
        a.textContent = a.getAttribute('data-acct-orig') || '회원가입 · 로그인';
        a.href = 'account.html';
      }
    }
  }

  /* ── 숫자·할인 도움 ──────────────────────────────────────── */
  function won(n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; }
  function manwon(n) {
    n = Number(n || 0);
    if (n >= 10000 && n % 10000 === 0) return (n / 10000).toLocaleString('ko-KR') + '만 원';
    return won(n);
  }
  function discounted(base, rate) {
    base = Number(base) || 0; rate = Number(rate) || 0;
    if (!rate) return base;
    return Math.round(base * (100 - rate) / 100 / 10) * 10;  /* 10원 단위로 반올림 */
  }
  function myRate() {
    var m = state.member;
    if (!m || m.churchStatus !== 'approved') return 0;
    if (m.churchKind === 'church') return Number(state.discount.church) || 0;
    if (m.churchKind === 'worker') return Number(state.discount.worker) || 0;
    return 0;
  }
  function rateLabel(kind) {
    if (kind === 'church') return '교회 등록 승인 ' + state.discount.church + '% DC';
    if (kind === 'worker') return '사역자 등록 승인 ' + state.discount.worker + '% DC';
    return '';
  }

  /* ── 무료 서식 내려받기 — 로그인한 회원만 ────────────────── */
  function installFormsGate() {
    var grid = document.getElementById('grid');
    var zipbar = document.querySelector('.zipbar');
    if (!grid && !zipbar) return;
    function gate(e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href*="downloads/forms/"]') : null;
      if (!a) return;
      var href = a.getAttribute('href') || '';
      if (a.getAttribute('data-direct') === '1') return;
      e.preventDefault();
      var rel = href.split('?')[0];
      try { rel = decodeURIComponent(rel); } catch (err) {}
      if (state.member) {
        /* 로그인 회원 — 서버가 세션을 확인한 뒤 파일을 내려 줍니다 */
        window.location.href = API + '/api/download?path=' + encodeURIComponent(rel);
        return;
      }
      showLoginNotice(rel);
    }
    document.addEventListener('click', gate, true);
  }

  var GATE_CSS = ''
    + '.eg-gate-back{position:fixed;inset:0;z-index:9500;display:none;align-items:center;justify-content:center;padding:20px;background:rgba(4,14,34,.66);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);}'
    + '.eg-gate-back.is-on{display:flex;}'
    + '.eg-gate-card{position:relative;width:100%;max-width:460px;padding:28px 26px 24px;border-radius:22px;text-align:center;color:#eaf2ff;font-family:P, Pretendard, \"Noto Sans KR\", sans-serif;'
    + 'background:radial-gradient(420px 180px at 88% 0%,rgba(244,212,134,.2),transparent 62%),linear-gradient(158deg,#1a4585,#0d2a5c 60%,#081d42);'
    + 'border:1.5px solid rgba(244,212,134,.5);box-shadow:0 30px 70px -20px #000;}'
    + '.eg-gate-x{position:absolute;right:12px;top:12px;width:36px;height:36px;border-radius:50%;border:0;background:rgba(255,255,255,.1);color:#eaf2ff;font-size:20px;line-height:1;cursor:pointer;}'
    + '.eg-gate-k{font-size:11px;font-weight:800;letter-spacing:.18em;color:#f4d486;}'
    + '.eg-gate-card h2{margin-top:8px;font-size:22px;font-weight:800;letter-spacing:-.03em;color:#fff;line-height:1.3;}'
    + '.eg-gate-t{margin-top:10px;font-size:14px;line-height:1.65;color:rgba(224,236,255,.86);font-weight:500;}'
    + '.eg-gate-acts{display:flex;gap:10px;justify-content:center;margin-top:18px;flex-wrap:wrap;}'
    + '.eg-gate-acts a{flex:1 1 140px;display:flex;align-items:center;justify-content:center;min-height:50px;border-radius:14px;font-size:15.5px;font-weight:800;text-decoration:none;}'
    + '.eg-gate-acts .eg-gate-p{background:linear-gradient(172deg,#F6E6C0,#D3B075 46%,#C19A4B);color:#14233f;}'
    + '.eg-gate-acts .eg-gate-s{background:rgba(255,255,255,.12);border:1.5px solid rgba(255,255,255,.45);color:#eaf2ff;}';

  function showLoginNotice(rel) {
    var back = document.getElementById('eg-gate-back');
    if (!back) {
      var st = document.createElement('style');
      st.id = 'eg-gate-style';
      st.textContent = GATE_CSS;
      document.head.appendChild(st);
      back = document.createElement('div');
      back.id = 'eg-gate-back';
      back.className = 'eg-gate-back';
      back.innerHTML =
        '<div class="eg-gate-card" role="dialog" aria-modal="true" aria-labelledby="egGateTitle">' +
          '<button type="button" class="eg-gate-x" aria-label="닫기">×</button>' +
          '<p class="eg-gate-k">MEMBER ONLY</p>' +
          '<h2 id="egGateTitle">회원가입 후 내려받을 수 있습니다</h2>' +
          '<p class="eg-gate-t">서식 목록과 미리보기는 누구나 볼 수 있습니다.<br>내려받기(108종 한글 파일 · ZIP)는 회원가입한 회원만 받을 수 있습니다.</p>' +
          '<div class="eg-gate-acts">' +
            '<a class="eg-gate-p" href="account.html?mode=signup&next=forms">회원가입</a>' +
            '<a class="eg-gate-s" href="account.html?mode=login&next=forms">로그인</a>' +
          '</div>' +
        '</div>';
      document.body.appendChild(back);
      back.addEventListener('click', function (e) {
        if (e.target === back || (e.target.classList && e.target.classList.contains('eg-gate-x'))) back.classList.remove('is-on');
      });
    }
    back.classList.add('is-on');
  }

  /* ── 첫 화면 배너의 할인율 숫자를 설정값으로 맞춘다 ────── */
  function paintDiscountText() {
    var c = document.querySelectorAll('[data-dc-church]');
    var w = document.querySelectorAll('[data-dc-worker]');
    if (!c.length && !w.length) return;
    api('/api/config').then(function (res) {
      if (!res.ok || !res.data.discount) return;
      state.discount = res.data.discount;
      for (var i = 0; i < c.length; i++) c[i].textContent = state.discount.church + '%';
      for (var j = 0; j < w.length; j++) w[j].textContent = state.discount.worker + '%';
    });
  }

  window.EGMembers = {
    api: api, refresh: refresh, ready: ready, state: state,
    won: won, manwon: manwon, discounted: discounted, myRate: myRate, rateLabel: rateLabel,
    installFormsGate: installFormsGate, paintDiscountText: paintDiscountText
  };

  function boot() {
    paintDiscountText();
    installFormsGate();
    refresh();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
