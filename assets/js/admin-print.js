/* 0515.kr — 관리자 인쇄 주문 · 확인 대기 · 공지 (admin-print.html)
   서버: /api/admin/print/orders · /api/admin/members/:id/church · /api/admin/notices (관리자 세션 쿠키) */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var state = { orders: [], pending: [], statuses: [], notices: [], busy: false };

  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', credentials: 'same-origin', headers: {} };
    if (opts.body !== undefined) { init.headers['content-type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    return fetch(path, init).then(function (r) {
      return r.json().catch(function () { return { ok: false, message: '응답을 읽지 못했습니다.' }; })
        .then(function (d) { return { ok: r.ok && d && d.ok !== false, status: r.status, data: d }; });
    }).catch(function () { return { ok: false, status: 0, data: { ok: false, message: '서버에 닿지 않습니다.' } }; });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function won(n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; }
  function toast(t) { var el = $('#toast'); el.textContent = t; el.classList.add('is-on'); clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove('is-on'); }, 2400); }
  function dateText(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 16).replace('T', ' ');
    return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function kindLabel(k) { return k === 'church' ? '교회 등록' : k === 'worker' ? '사역자 확인' : ''; }

  /* ── 관리자 들어가기 ─────────────────────────────────── */
  function gateError(t) { var e = $('#gateErr'); e.textContent = t || ''; e.classList.toggle('is-on', !!t); }
  function enter() {
    $('#gateCard').hidden = true;
    $('#app').hidden = false;
    loadAll();
  }
  function doLogin() {
    gateError('');
    var id = $('#admId').value.trim(), pw = $('#admPw').value.trim();
    if (!pw && !id) { gateError('아이디와 비밀번호(또는 마스터키)를 넣어 주세요.'); return; }
    var btn = $('#gateBtn'); btn.disabled = true;
    api('/api/admin/login', { method: 'POST', body: { id: id, password: pw } }).then(function (res) {
      btn.disabled = false;
      if (!res.ok) { gateError((res.data && res.data.message) || '들어올 수 없습니다.'); return; }
      $('#admPw').value = '';
      enter();
    });
  }
  $('#gateBtn').addEventListener('click', doLogin);
  $('#admPw').addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });
  $('#admId').addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });

  function loadAll() {
    api('/api/admin/print/orders').then(function (res) {
      if (res.status === 401) { $('#app').hidden = true; $('#gateCard').hidden = false; gateError('관리자로 다시 들어와 주세요.'); return; }
      if (!res.ok) { toast((res.data && res.data.message) || '불러오지 못했습니다.'); return; }
      state.orders = res.data.orders || [];
      state.pending = res.data.pending || [];
      state.statuses = res.data.statuses || [];
      paintOrders();
      paintPending();
    });
    loadNotices();
  }
  $('#reloadBtn').addEventListener('click', loadAll);

  function paintOrders() {
    var os = state.orders;
    $('#ordCount').textContent = os.length + '건';
    var counts = {};
    for (var i = 0; i < os.length; i++) counts[os[i].status] = (counts[os[i].status] || 0) + 1;
    var st = '<span class="stat">전체 <b>' + os.length + '</b></span>';
    for (var s = 0; s < state.statuses.length; s++) {
      var k = state.statuses[s].key;
      if (counts[k]) st += '<span class="stat">' + esc(state.statuses[s].label) + ' <b>' + counts[k] + '</b></span>';
    }
    $('#ordStats').innerHTML = st;

    var rows = '';
    if (!os.length) {
      rows = '<tr><td colspan="7" style="text-align:center;padding:26px;color:rgba(220,234,255,.75)">아직 들어온 인쇄 주문이 없습니다.</td></tr>';
      $('#ordRows').innerHTML = rows;
      return;
    }
    for (var i = 0; i < os.length; i++) {
      var o = os[i];
      var kind = o.kind === 'bulletin' ? '주보' : '명함';
      var tpl = o.template === 'bulletin07' ? '표지 07번' : o.template;
      var amount = '<span class="strike">' + won(o.listPrice) + '</span><br>';
      if (o.discountRate) amount += '<span class="dc">' + (o.discountKind === 'church' ? '교회 등록' : '사역자') + ' ' + o.discountRate + '%</span><br>';
      amount += '<b>' + won(o.price) + '</b><br><span class="sub">배송비 ' + (o.shipping ? won(o.shipping) : '무료') + ' · 합계 <b>' + won(o.price + o.shipping) + '</b></span>';
      var sel = '<select data-st="' + o.id + '">';
      for (var s2 = 0; s2 < state.statuses.length; s2++) {
        sel += '<option value="' + state.statuses[s2].key + '"' + (o.status === state.statuses[s2].key ? ' selected' : '') + '>' + esc(state.statuses[s2].label) + '</option>';
      }
      sel += '</select>';
      rows += '<tr data-id="' + o.id + '">' +
        '<td><span class="ono">' + esc(o.orderNo) + '</span><span class="sub">' + esc(dateText(o.createdAt)) + '</span></td>' +
        '<td><b>' + kind + '</b> · ' + esc(tpl || '') + '<span class="sub">' + esc(o.optionLabel) + '</span>' +
          (o.verifyKind !== 'none' ? '<span class="sub">할인 확인 신청: ' + esc(kindLabel(o.verifyKind)) + '</span>' : '') + '</td>' +
        '<td class="amt">' + amount + '</td>' +
        '<td>' + (o.memberId ? '' : '<span class="badge b-guest" style="margin-right:5px">비회원</span>') + '<b>' + esc(o.name) + '</b>' + (o.church ? '<span class="sub">' + esc(o.church) + '</span>' : '') + '<span class="sub">' + esc(o.phone) + '</span></td>' +
        '<td>' + esc(o.receive) + (o.address ? '<span class="sub">' + esc(o.address) + '</span>' : '') + '</td>' +
        '<td>' + esc(o.note || '') + '</td>' +
        '<td>' + sel + '<input class="an" type="text" maxlength="500" value="' + esc(o.adminNote || '') + '" placeholder="관리 메모">' +
          '<div class="acts"><button class="mini gold" type="button" data-save="' + o.id + '">저장</button></div></td>' +
        '</tr>';
    }
    $('#ordRows').innerHTML = rows;
  }

  $('#ordRows').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-save]');
    if (!b) return;
    var id = b.getAttribute('data-save');
    var tr = b.closest('tr');
    var status = tr.querySelector('select[data-st]').value;
    var note = tr.querySelector('input.an').value.trim();
    b.disabled = true;
    api('/api/admin/print/orders/' + id + '/status', { method: 'POST', body: { status: status, adminNote: note } }).then(function (res) {
      b.disabled = false;
      if (!res.ok) { toast((res.data && res.data.message) || '저장하지 못했습니다.'); return; }
      toast('주문 상태를 저장했습니다.');
      loadAll();
    });
  });

  function paintPending() {
    var ps = state.pending;
    $('#pendCount').textContent = ps.length + '명';
    var rows = '';
    if (!ps.length) {
      rows = '<tr><td colspan="7" style="text-align:center;padding:26px;color:rgba(220,234,255,.75)">확인 대기 중인 회원이 없습니다.</td></tr>';
      $('#pendRows').innerHTML = rows;
      return;
    }
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      rows += '<tr data-id="' + p.id + '">' +
        '<td><b>' + esc(p.name) + '</b><span class="sub">#' + p.id + ' · ' + esc(p.email) + '</span></td>' +
        '<td><span class="badge b-pending">확인 대기</span><span class="sub">' + esc(kindLabel(p.churchKind)) + '</span></td>' +
        '<td><b>' + esc(p.churchPlace || '') + '</b><span class="sub">' + esc(p.churchDenom || '') + (p.churchRole ? ' · ' + esc(p.churchRole) : '') + '</span></td>' +
        '<td>' + esc(p.phone || '') + '</td>' +
        '<td>' + (p.hasDoc ? '<a class="mini" style="text-decoration:none;display:inline-block" href="/api/admin/members/' + p.id + '/document" target="_blank" rel="noopener">증명서 보기</a>' : '<span class="sub">없음</span>') + '</td>' +
        '<td><span class="sub" style="margin-top:0">' + esc(dateText(p.updatedAt)) + '</span></td>' +
        '<td><div class="acts">' +
          '<button class="mini gold" type="button" data-ok="' + p.id + '" data-kind="' + esc(p.churchKind) + '">승인</button>' +
          '<button class="mini danger" type="button" data-rej="' + p.id + '">반려</button>' +
        '</div></td>' +
        '</tr>';
    }
    $('#pendRows').innerHTML = rows;
  }

  $('#pendRows').addEventListener('click', function (e) {
    var ok = e.target.closest('button[data-ok]');
    var rej = e.target.closest('button[data-rej]');
    if (ok) {
      var id = ok.getAttribute('data-ok'), kind = ok.getAttribute('data-kind');
      if (!confirm('이 회원의 ' + kindLabel(kind) + ' 할인을 승인할까요? 승인하면 확인 대기 주문에 할인가가 자동으로 붙습니다.')) return;
      ok.disabled = true;
      api('/api/admin/members/' + id + '/church', { method: 'POST', body: { churchStatus: 'approved', churchKind: kind } }).then(function (res) {
        ok.disabled = false;
        if (!res.ok) { toast((res.data && res.data.message) || '승인하지 못했습니다.'); return; }
        toast('승인했습니다. 확인 대기 주문에 할인이 적용됩니다.');
        loadAll();
      });
    } else if (rej) {
      var rid = rej.getAttribute('data-rej');
      var reason = prompt('반려 사유를 적어 주세요 (회원에게 보입니다).', '');
      if (reason == null) return;
      rej.disabled = true;
      api('/api/admin/members/' + rid + '/church', { method: 'POST', body: { churchStatus: 'rejected', rejectReason: reason } }).then(function (res) {
        rej.disabled = false;
        if (!res.ok) { toast((res.data && res.data.message) || '반려하지 못했습니다.'); return; }
        toast('반려했습니다.');
        loadAll();
      });
    }
  });

  /* ── 공지사항 ─────────────────────────────────────────── */
  function loadNotices() {
    api('/api/admin/notices').then(function (res) {
      if (!res.ok) return;
      state.notices = res.data.notices || [];
      paintNotices();
    });
  }
  function paintNotices() {
    var box = $('#nList');
    if (!state.notices.length) { box.innerHTML = '<p style="font-size:12.5px;color:rgba(220,234,255,.7)">올린 공지가 없습니다.</p>'; return; }
    var h = '';
    for (var i = 0; i < state.notices.length; i++) {
      var n = state.notices[i];
      h += '<div class="nitem"><b>' + (n.pinned ? '[고정] ' : '') + esc(n.title) + '</b><div class="nb">' + esc(n.body) + '</div>' +
        '<div class="nm">' + esc(dateText(n.created_at)) + '</div>' +
        '<div class="pacts"><button class="mini" type="button" data-ndel="' + n.id + '">지우기</button></div></div>';
    }
    box.innerHTML = h;
  }
  $('#nSave').addEventListener('click', function () {
    var title = $('#nTitle').value.trim(), body = $('#nBody').value.trim();
    if (!title) { toast('공지 제목을 적어 주세요.'); return; }
    if (!body) { toast('공지 내용을 적어 주세요.'); return; }
    var b = this; b.disabled = true;
    api('/api/admin/notices', { method: 'POST', body: { title: title, body: body, pinned: $('#nPin').checked } }).then(function (res) {
      b.disabled = false;
      if (!res.ok) { toast((res.data && res.data.message) || '공지를 올리지 못했습니다.'); return; }
      $('#nTitle').value = ''; $('#nBody').value = ''; $('#nPin').checked = false;
      toast('공지를 올렸습니다.');
      loadNotices();
    });
  });
  $('#nList').addEventListener('click', function (e) {
    var d = e.target.closest('button[data-ndel]');
    if (!d) return;
    var id = d.getAttribute('data-ndel');
    if (!confirm('이 공지를 지울까요?')) return;
    api('/api/admin/notices/' + id, { method: 'DELETE' }).then(function (res) {
      if (!res.ok) { toast('지우지 못했습니다.'); return; }
      toast('지웠습니다.'); loadNotices();
    });
  });

  /* 처음 — 이미 관리자 세션이 있으면 바로 들어가기 */
  api('/api/admin/print/orders').then(function (res) { if (res.ok) enter(); });
})();
