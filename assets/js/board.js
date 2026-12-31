/* 0515.kr — 동역자 게시판 / 후원자 게시판 (board.html)
   · 탭 두 개: 동역자 게시판 · 후원자 게시판
   · 동역자 회원은 동역자 탭, 후원자 회원은 후원자 탭만 — 권한 없는 탭은 안내문
   · 관리자는 둘 다 보고 글을 쓰고 고치고 지운다 */
(function () {
  'use strict';
  var E = window.EGMembers;
  var $ = function (s) { return document.querySelector(s); };

  var bodyEl = $('#boardBody'), tabs = $('#boardTabs');
  var compose = $('#compose'), cpTitle = $('#cpTitle'), cpBody = $('#cpBody'), cpMsg = $('#cpMsg'), cpSave = $('#cpSave'), cpCancel = $('#cpCancel'), composeTitle = $('#composeTitle');

  var state = { board: new URLSearchParams(location.search).get('board') === 'sponsor' ? 'sponsor' : 'partner', posts: [], admin: false, editing: null };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function fmtDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 10);
    return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function boardName(b) { return b === 'sponsor' ? '후원자 게시판' : '동역자 게시판'; }
  function needName(b) { return b === 'sponsor' ? '후원자' : '동역자'; }

  function paintTabs() {
    var bs = tabs.querySelectorAll('button');
    for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].dataset.board === state.board);
  }

  function showCompose(show, editing) {
    compose.hidden = !show;
    state.editing = editing || null;
    if (show) {
      composeTitle.textContent = editing ? boardName(state.board) + ' 공지 고치기 (관리자)' : boardName(state.board) + ' 공지 글 쓰기 (관리자)';
      cpTitle.value = editing ? editing.title : '';
      cpBody.value = editing ? editing.body : '';
      cpCancel.hidden = !editing;
      cpSave.textContent = editing ? '고쳐서 저장' : '올리기';
      cpMsg.className = 'formmsg';
      cpMsg.textContent = '';
    }
  }

  function renderPosts() {
    if (!state.posts.length) {
      bodyEl.innerHTML = '<div class="emptybox"><b>아직 공지 글이 없습니다</b><p>' + esc(boardName(state.board)) + '에 올라온 공지가 아직 없습니다. 새 글이 올라오면 여기에 보입니다.</p></div>';
      return;
    }
    var html = '<div class="posts">';
    for (var i = 0; i < state.posts.length; i++) {
      var p = state.posts[i];
      html += '<article class="post" data-id="' + p.id + '">' +
        '<h3>' + esc(p.title) + '</h3>' +
        '<div class="meta"><span>' + esc(p.author || '관리자') + '</span><span>' + esc(fmtDate(p.created_at)) + '</span>' +
        (p.updated_at && p.updated_at !== p.created_at ? '<span>(수정 ' + esc(fmtDate(p.updated_at)) + ')</span>' : '') + '</div>' +
        '<div class="body">' + esc(p.body) + '</div>' +
        (state.admin ? '<div class="pacts"><button class="btn btn-line btn-sm" type="button" data-edit="' + p.id + '">수정</button><button class="btn btn-line btn-sm" type="button" data-del="' + p.id + '">삭제</button></div>' : '') +
        '</article>';
    }
    html += '</div>';
    bodyEl.innerHTML = html;
  }

  function renderDenied(message, need) {
    var m = E.state.member;
    var lead = esc(message);
    var extra = m
      ? '<p>' + esc(m.name) + '님은 지금 <b>' + esc(m.gradeLabel) + '</b>입니다. ' + esc(needName(need)) + ' 회원 등급은 관리자가 부여합니다. 문의: 010-5328-3683</p>'
      : '<p>회원가입 · 로그인한 뒤 등급에 맞는 게시판을 볼 수 있습니다.</p>';
    bodyEl.innerHTML = '<div class="emptybox"><b>' + lead + '</b>' + extra +
      (m ? '' : '<div class="acts"><a class="btn btn-gold btn-sm" href="account.html?mode=login" style="display:inline-flex;align-items:center;text-decoration:none">로그인</a><a class="btn btn-line btn-sm" href="account.html?mode=signup" style="display:inline-flex;align-items:center;text-decoration:none">회원가입</a></div>') +
      '</div>';
  }

  function load() {
    paintTabs();
    showCompose(false);
    bodyEl.innerHTML = '<div class="emptybox"><p>불러오는 중…</p></div>';
    E.api('/api/board/posts?board=' + state.board).then(function (res) {
      if (!res.ok) {
        if (res.status === 403) { renderDenied(res.data.message || (needName(state.board) + '만 볼 수 있습니다.'), state.board); return; }
        bodyEl.innerHTML = '<div class="emptybox"><b>게시판을 불러오지 못했습니다</b><p>' + esc((res.data && res.data.message) || '잠시 뒤 다시 해 주세요.') + '</p></div>';
        return;
      }
      state.posts = res.data.posts || [];
      state.admin = !!res.data.admin;
      renderPosts();
      showCompose(state.admin, null);
    });
  }

  tabs.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-board]');
    if (!b) return;
    state.board = b.dataset.board;
    history.replaceState(null, '', 'board.html' + (state.board === 'sponsor' ? '?board=sponsor' : ''));
    load();
  });

  bodyEl.addEventListener('click', function (e) {
    var ed = e.target.closest('[data-edit]');
    if (ed) {
      var p = state.posts.filter(function (x) { return String(x.id) === ed.dataset.edit; })[0];
      if (p) { showCompose(true, p); compose.scrollIntoView({ behavior: 'smooth', block: 'center' }); cpTitle.focus(); }
      return;
    }
    var del = e.target.closest('[data-del]');
    if (del) {
      if (!confirm('이 공지를 지울까요?')) return;
      E.api('/api/admin/posts/' + del.dataset.del, { method: 'DELETE' }).then(function (res) {
        if (!res.ok) { alert((res.data && res.data.message) || '지우지 못했습니다.'); return; }
        load();
      });
    }
  });

  cpCancel.addEventListener('click', function () { showCompose(true, null); cpTitle.focus(); });

  cpSave.addEventListener('click', function () {
    var title = cpTitle.value.trim(), body = cpBody.value;
    if (!title) { cpMsg.className = 'formmsg is-on bad'; cpMsg.textContent = '제목을 적어 주세요.'; cpTitle.focus(); return; }
    if (!body.trim()) { cpMsg.className = 'formmsg is-on bad'; cpMsg.textContent = '내용을 적어 주세요.'; cpBody.focus(); return; }
    cpSave.disabled = true;
    var req = state.editing
      ? E.api('/api/admin/posts/' + state.editing.id, { method: 'PUT', body: { title: title, body: body } })
      : E.api('/api/admin/posts', { method: 'POST', body: { board: state.board, title: title, body: body } });
    req.then(function (res) {
      cpSave.disabled = false;
      if (!res.ok) { cpMsg.className = 'formmsg is-on bad'; cpMsg.textContent = (res.data && res.data.message) || '저장하지 못했습니다.'; return; }
      load();
    });
  });

  E.ready(function () { load(); });
})();
