/* 0515.kr — 관리자 회원 관리 (admin-members.html)
   서버: /api/admin/* (관리자 세션 쿠키 — HttpOnly). 기본 계정 Church / 0000 · 마스터키 Church0515 */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };

  var GRADES = [['general', '일반 회원'], ['consumer', '소비자 회원'], ['partner', '동역자 회원'], ['sponsor', '후원자 회원']];
  var KINDS = [['none', '신청 안 함'], ['church', '교회 등록'], ['worker', '사역자 등록']];
  var STATUS = [['none', '신청 안 함'], ['pending', '신청'], ['approved', '승인'], ['rejected', '반려']];

  var state = { members: [], q: '', open: {}, settings: { discountChurch: 30, discountWorker: 10 }, posts: [], editing: null, board: 'partner' };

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
  function toast(t) { var el = $('#toast'); el.textContent = t; el.classList.add('is-on'); clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove('is-on'); }, 2200); }
  function dateText(iso) { if (!iso) return ''; var d = new Date(iso); if (isNaN(d.getTime())) return String(iso).slice(0, 10); return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0'); }
  function kindLabel(k) { return k === 'church' ? '교회' : k === 'worker' ? '사역자' : ''; }

  /* ── 관리자 들어가기 ───────────────────────────────────── */
  function enter() {
    $('#gateCard').hidden = true;
    $('#app').hidden = false;
    loadMembers();
    loadPosts();
  }

  function gateError(t) { var e = $('#gateErr'); e.textContent = t || ''; e.classList.toggle('is-on', !!t); }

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

  /* ── 회원 목록 ─────────────────────────────────────────── */
  function loadMembers() {
    api('/api/admin/members?q=' + encodeURIComponent(state.q)).then(function (res) {
      if (res.status === 401) { $('#app').hidden = true; $('#gateCard').hidden = false; gateError('관리자로 다시 들어와 주세요.'); return; }
      if (!res.ok) { toast((res.data && res.data.message) || '회원 목록을 불러오지 못했습니다.'); return; }
      state.members = res.data.members || [];
      state.settings = res.data.settings || state.settings;
      paintRates();
      paintStats(res.data.counts || {});
      paintMembers();
    });
  }

  function paintRates() {
    if (document.activeElement !== $('#dcChurch')) $('#dcChurch').value = state.settings.discountChurch;
    if (document.activeElement !== $('#dcWorker')) $('#dcWorker').value = state.settings.discountWorker;
  }

  function paintStats(c) {
    var g = c.byGrade || {};
    $('#memCount').textContent = state.members.length + '명';
    var html = '';
    html += '<span class="stat">전체 <b>' + state.members.length + '</b></span>';
    html += '<span class="stat">교회·사역 신청 대기 <b>' + (c.pending || 0) + '</b></span>';
    html += '<span class="stat">승인 <b>' + (c.approved || 0) + '</b></span>';
    html += '<span class="stat">반려 <b>' + (c.rejected || 0) + '</b></span>';
    for (var i = 0; i < GRADES.length; i++) html += '<span class="stat">' + GRADES[i][1] + ' <b>' + (g[GRADES[i][0]] || 0) + '</b></span>';
    $('#stats').innerHTML = html;
  }

  function gradeSelect(m) {
    var h = '<select class="grade" data-grade="' + m.id + '">';
    for (var i = 0; i < GRADES.length; i++) h += '<option value="' + GRADES[i][0] + '"' + (m.grade === GRADES[i][0] ? ' selected' : '') + '>' + GRADES[i][1] + '</option>';
    return h + '</select>';
  }

  function paintMembers() {
    var rows = '';
    if (!state.members.length) {
      rows = '<tr><td colspan="10" style="text-align:center;padding:26px;color:rgba(220,234,255,.75)">회원이 없습니다.</td></tr>';
      $('#memberRows').innerHTML = rows;
      return;
    }
    for (var i = 0; i < state.members.length; i++) {
      var m = state.members[i];
      var place = m.churchKind === 'none' ? '<span style="color:#93A1AE">—</span>' :
        '<b>' + esc(m.churchPlace || '') + '</b><span class="sub">' + esc(kindLabel(m.churchKind)) + ' · ' + esc(m.churchDenom || '교단 미기재') + (m.churchRole ? ' · ' + esc(m.churchRole) : '') + '</span>';
      var status = '<span class="badge b-' + m.churchStatus + '">' + esc(m.churchStatusLabel) + '</span>' +
        (m.churchStatus === 'rejected' && m.rejectReason ? '<span class="sub">' + esc(m.rejectReason) + '</span>' : '');
      var dc = m.discountRate > 0 ? '<b style="color:#1F6B4A">' + m.discountRate + '%</b>' : '<span style="color:#93A1AE">—</span>';
      rows += '<tr data-id="' + m.id + '">' +
        '<td><span class="nm">' + esc(m.name) + '</span><span class="sub">#' + m.id + '</span></td>' +
        '<td>' + place + '</td>' +
        '<td class="em">' + esc(m.email) + '</td>' +
        '<td class="tel">' + esc(m.phone) + '</td>' +
        '<td>' + (m.phoneVerified ? '<span class="ok">✓ 인증</span>' : '<span class="no">미인증</span>') + '</td>' +
        '<td>' + gradeSelect(m) + '</td>' +
        '<td>' + status + '</td>' +
        '<td>' + dc + '</td>' +
        '<td class="tel">' + esc(dateText(m.createdAt)) + '</td>' +
        '<td><div class="acts">' +
          (m.hasDoc ? '<button class="mini" type="button" data-doc="' + m.id + '">증명서 보기</button>' : '') +
          '<button class="mini gold" type="button" data-toggle="' + m.id + '">교회·사역 관리</button>' +
          '<button class="mini danger" type="button" data-del="' + m.id + '">삭제</button>' +
        '</div></td></tr>';
      if (state.open[m.id]) rows += detailRow(m);
    }
    $('#memberRows').innerHTML = rows;
  }

  function selectHtml(name, list, value, id) {
    var h = '<select id="' + id + '">';
    for (var i = 0; i < list.length; i++) h += '<option value="' + list[i][0] + '"' + (value === list[i][0] ? ' selected' : '') + '>' + list[i][1] + '</option>';
    return h + '</select>';
  }

  function detailRow(m) {
    return '<tr class="det" data-det="' + m.id + '"><td colspan="10">' +
      '<div class="detail-grid">' +
        '<div class="fld"><label>구분</label>' + selectHtml('kind', KINDS, m.churchKind, 'dKind' + m.id) + '</div>' +
        '<div class="fld"><label>교회명 / 사역지</label><input id="dPlace' + m.id + '" type="text" maxlength="60" value="' + esc(m.churchPlace || '') + '"></div>' +
        '<div class="fld"><label>교단</label><input id="dDenom' + m.id + '" type="text" maxlength="40" value="' + esc(m.churchDenom || '') + '"></div>' +
        '<div class="fld"><label>직분</label><input id="dRole' + m.id + '" type="text" maxlength="40" value="' + esc(m.churchRole || '') + '"></div>' +
        '<div class="fld"><label>등록 상태</label>' + selectHtml('status', STATUS, m.churchStatus, 'dStatus' + m.id) + '</div>' +
        '<div class="fld"><label>반려 사유</label><input id="dReason' + m.id + '" type="text" maxlength="200" value="' + esc(m.rejectReason || '') + '" placeholder="반려일 때만"></div>' +
      '</div>' +
      '<div class="detail-acts">' +
        '<button class="mini gold" type="button" data-save="' + m.id + '" data-status="approved" style="min-height:36px;padding:7px 13px;font-size:12.5px">승인</button>' +
        '<button class="mini danger" type="button" data-save="' + m.id + '" data-status="rejected" style="min-height:36px;padding:7px 13px;font-size:12.5px">반려</button>' +
        '<button class="mini" type="button" data-save="' + m.id + '" data-status="" style="min-height:36px;padding:7px 13px;font-size:12.5px">고친 내용 저장</button>' +
        (m.hasDoc ? '<span class="hint">증명서: ' + esc(m.docName || '') + ' (' + Math.round((m.docSize || 0) / 1024) + 'KB)</span>' : '<span class="hint" style="color:#ffc4b4">올린 증명서 없음</span>') +
      '</div>' +
    '</td></tr>';
  }

  $('#memberRows').addEventListener('change', function (e) {
    var sel = e.target.closest('select[data-grade]');
    if (!sel) return;
    var id = sel.dataset.grade, grade = sel.value;
    api('/api/admin/members/' + id + '/grade', { method: 'POST', body: { grade: grade } }).then(function (res) {
      if (!res.ok) { toast((res.data && res.data.message) || '등급을 바꾸지 못했습니다.'); loadMembers(); return; }
      toast('등급을 「' + res.data.gradeLabel + '」로 바꿨습니다.');
      loadMembers();
    });
  });

  $('#memberRows').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.doc) { window.open('/api/admin/members/' + b.dataset.doc + '/document', '_blank', 'noopener'); return; }
    if (b.dataset.toggle) { var id = Number(b.dataset.toggle); state.open[id] = !state.open[id]; paintMembers(); return; }
    if (b.dataset.del) {
      var m = state.members.filter(function (x) { return String(x.id) === b.dataset.del; })[0];
      if (!confirm((m ? m.name + ' (' + m.email + ')' : '') + ' 회원을 지울까요? 되돌릴 수 없습니다.')) return;
      api('/api/admin/members/' + b.dataset.del, { method: 'DELETE' }).then(function (res) {
        if (!res.ok) { toast((res.data && res.data.message) || '지우지 못했습니다.'); return; }
        toast('회원을 지웠습니다.');
        loadMembers();
      });
      return;
    }
    if (b.dataset.save) {
      var mid = b.dataset.save;
      var forced = b.dataset.status;
      var statusVal = forced || $('#dStatus' + mid).value;
      var body = {
        churchKind: $('#dKind' + mid).value,
        churchPlace: $('#dPlace' + mid).value,
        churchDenom: $('#dDenom' + mid).value,
        churchRole: $('#dRole' + mid).value,
        churchStatus: statusVal,
        rejectReason: $('#dReason' + mid).value
      };
      if (statusVal === 'rejected' && !body.rejectReason.trim()) {
        var r = prompt('반려 사유를 적어 주세요. (회원이 내 정보에서 봅니다)');
        if (r == null) return;
        body.rejectReason = r;
      }
      api('/api/admin/members/' + mid + '/church', { method: 'POST', body: body }).then(function (res) {
        if (!res.ok) { toast((res.data && res.data.message) || '저장하지 못했습니다.'); return; }
        toast(statusVal === 'approved' ? '승인했습니다.' : statusVal === 'rejected' ? '반려했습니다.' : '저장했습니다.');
        loadMembers();
      });
    }
  });

  $('#qInput').addEventListener('input', function () {
    clearTimeout(state.qt);
    state.qt = setTimeout(function () { state.q = $('#qInput').value.trim(); loadMembers(); }, 200);
  });
  $('#reloadBtn').addEventListener('click', function () { state.q = $('#qInput').value.trim(); loadMembers(); });

  /* ── 할인율 ────────────────────────────────────────────── */
  $('#rateSave').addEventListener('click', function () {
    var cc = Number($('#dcChurch').value), cw = Number($('#dcWorker').value);
    api('/api/admin/settings', { method: 'POST', body: { discountChurch: cc, discountWorker: cw } }).then(function (res) {
      if (!res.ok) { toast((res.data && res.data.message) || '저장하지 못했습니다.'); return; }
      state.settings = res.data.settings;
      paintRates();
      toast('할인율을 저장했습니다. 교회 ' + state.settings.discountChurch + '% · 사역자 ' + state.settings.discountWorker + '%');
      loadMembers();
    });
  });

  /* ── 게시판 관리 ───────────────────────────────────────── */
  function loadPosts() {
    api('/api/admin/posts?board=' + state.board).then(function (res) {
      if (!res.ok) { toast((res.data && res.data.message) || '게시판을 불러오지 못했습니다.'); return; }
      state.posts = res.data.posts || [];
      paintPosts();
    });
  }

  function paintPosts() {
    if (!state.posts.length) { $('#postList').innerHTML = '<p style="font-size:13px;color:rgba(220,234,255,.75);padding:10px 2px">아직 올린 공지가 없습니다.</p>'; return; }
    var h = '';
    for (var i = 0; i < state.posts.length; i++) {
      var p = state.posts[i];
      h += '<div class="pitem" data-id="' + p.id + '"><b>' + esc(p.title) + '</b><div class="pb">' + esc(p.body) + '</div>' +
        '<div class="pm">' + esc(p.author || '관리자') + ' · ' + esc(dateText(p.created_at)) + ' · ' + (state.board === 'sponsor' ? '후원자 게시판' : '동역자 게시판') + '</div>' +
        '<div class="pacts"><button class="mini" type="button" data-pedit="' + p.id + '">수정</button><button class="mini danger" type="button" data-pdel="' + p.id + '">삭제</button></div></div>';
    }
    $('#postList').innerHTML = h;
  }

  $('#boardSel').addEventListener('change', function () { state.board = $('#boardSel').value; cancelEdit(); loadPosts(); });
  $('#boardReload').addEventListener('click', loadPosts);

  function cancelEdit() { state.editing = null; $('#pTitle').value = ''; $('#pBody').value = ''; $('#pEditNote').textContent = ''; $('#pSave').textContent = '공지 올리기'; }

  $('#postList').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.pedit) {
      var p = state.posts.filter(function (x) { return String(x.id) === b.dataset.pedit; })[0];
      if (!p) return;
      state.editing = p;
      $('#pTitle').value = p.title; $('#pBody').value = p.body;
      $('#pEditNote').textContent = '고치는 중: 「' + p.title + '」 (저장하면 덮어씁니다)';
      $('#pSave').textContent = '고쳐서 저장';
      $('#pTitle').focus();
      return;
    }
    if (b.dataset.pdel) {
      if (!confirm('이 공지를 지울까요?')) return;
      api('/api/admin/posts/' + b.dataset.pdel, { method: 'DELETE' }).then(function (res) {
        if (!res.ok) { toast((res.data && res.data.message) || '지우지 못했습니다.'); return; }
        toast('공지를 지웠습니다.'); loadPosts();
      });
    }
  });

  $('#pSave').addEventListener('click', function () {
    var title = $('#pTitle').value.trim(), body = $('#pBody').value;
    if (!title) { toast('제목을 적어 주세요.'); $('#pTitle').focus(); return; }
    if (!body.trim()) { toast('내용을 적어 주세요.'); $('#pBody').focus(); return; }
    var req = state.editing
      ? api('/api/admin/posts/' + state.editing.id, { method: 'PUT', body: { title: title, body: body } })
      : api('/api/admin/posts', { method: 'POST', body: { board: state.board, title: title, body: body } });
    req.then(function (res) {
      if (!res.ok) { toast((res.data && res.data.message) || '저장하지 못했습니다.'); return; }
      toast(state.editing ? '공지를 고쳤습니다.' : '공지를 올렸습니다.');
      cancelEdit(); loadPosts();
    });
  });

  /* ── 시작 ──────────────────────────────────────────────── */
  api('/api/me').then(function (res) {
    if (res.ok && res.data.admin) enter();
  });
})();
