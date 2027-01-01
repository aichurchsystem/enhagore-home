/* 0515.kr — 회원가입 · 로그인 · 내 정보 화면 (account.html) */
(function () {
  'use strict';
  var E = window.EGMembers;
  var $ = function (s) { return document.querySelector(s); };

  var panelSignup = $('#panelSignup'), panelLogin = $('#panelLogin'), panelMe = $('#panelMe');
  var tabs = $('#acctTabs');
  var state = { verifiedPhone: '', doc: null, cooldownTimer: null, busy: false };

  var params = new URLSearchParams(location.search);
  var next = params.get('next') || '';

  /* ── 탭 ─────────────────────────────────────────────────── */
  function showTab(name) {
    panelSignup.hidden = name !== 'signup';
    panelLogin.hidden = name !== 'login';
    panelMe.hidden = true;
    tabs.hidden = false;
    var bs = tabs.querySelectorAll('button');
    for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].dataset.tab === name);
  }
  tabs.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-tab]');
    if (b) showTab(b.dataset.tab);
  });

  function msg(el, text, kind) {
    el.className = 'formmsg' + (text ? ' is-on ' + (kind || 'bad') : '');
    el.textContent = text || '';
  }

  /* ── 내 정보 ────────────────────────────────────────────── */
  function paintMe() {
    var m = E.state.member;
    if (!m) return false;
    tabs.hidden = true;
    panelSignup.hidden = true;
    panelLogin.hidden = true;
    panelMe.hidden = false;
    var topH = document.querySelector('.top h1'), topP = document.querySelector('.top p');
    if (topH) topH.textContent = '내 정보';
    if (topP) topP.innerHTML = '<b>' + esc(m.name) + '</b>님의 회원 정보입니다. 교회·사역 등록 상태와 할인율을 확인하실 수 있습니다.';
    $('#meHello').textContent = m.name + '님, 안녕하세요';
    $('#meEmail').textContent = m.email;
    $('#meName').textContent = m.name;
    $('#mePhone').textContent = m.phone + (m.phoneVerified ? ' ✓' : '');
    $('#meGrade').textContent = m.gradeLabel;
    $('#mePlace').textContent = m.churchPlace ? (m.churchKind === 'worker' ? '사역 · ' : '교회 · ') + m.churchPlace : '등록 안 함';

    var box = $('#meChurch');
    var st = m.churchStatus;
    if (st === 'none') {
      box.innerHTML = '교회·사역 등록을 아직 신청하지 않으셨습니다. 교회·사역 정보와 소속 증명서를 올려 신청하면 관리자 확인 뒤 할인을 받으실 수 있습니다. <a href="account.html?mode=signup" style="color:#f6e3b4;font-weight:800">교회·사역 등록 신청하기 →</a>';
    } else if (st === 'pending') {
      box.innerHTML = '<b>교회·사역 등록 승인 대기 중</b> — ' + esc(m.churchKind === 'worker' ? '사역자 등록' : '교회 등록') + ' 신청이 접수되었습니다. 관리자가 교단과 소속 증명서를 확인한 뒤 승인·반려합니다.';
    } else if (st === 'approved') {
      box.innerHTML = '<span class="badge approved">교회·사역 승인</span> <b>' + esc(m.churchPlace) + '</b> · ' + esc(m.churchDenom) + (m.churchRole ? ' · ' + esc(m.churchRole) : '') + ' — 승인이 확인되었습니다.';
    } else if (st === 'rejected') {
      box.innerHTML = '<span class="badge rejected">반려</span> 교회·사역 등록이 반려되었습니다.' + (m.rejectReason ? ' 사유: <b>' + esc(m.rejectReason) + '</b>' : '') + ' 관리자에게 문의해 주세요.';
    }
    var dc = $('#meDc');
    if (m.discountRate > 0) {
      dc.hidden = false;
      dc.innerHTML = '<b>' + esc(E.rateLabel(m.churchKind)) + '</b> 적용 중 — 스토어 상품 가격이 승인된 할인율로 표시됩니다.';
    } else {
      dc.hidden = true;
    }
    return true;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  /* ── 문자 인증 ─────────────────────────────────────────── */
  var otpBtn = $('#otpBtn'), otpRow = $('#otpRow'), otpMsg = $('#otpMsg'), otpCode = $('#otpCode');
  var suPhone = $('#suPhone');

  suPhone.addEventListener('input', function () {
    if (state.verifiedPhone) {
      state.verifiedPhone = '';
      otpMsg.className = 'hint';
      otpMsg.textContent = '휴대폰 번호가 바뀌었습니다. 다시 인증해 주세요.';
    }
  });

  function startCooldown(sec) {
    clearInterval(state.cooldownTimer);
    var left = sec;
    otpBtn.disabled = true;
    otpBtn.textContent = left + '초 뒤 다시';
    state.cooldownTimer = setInterval(function () {
      left -= 1;
      if (left <= 0) {
        clearInterval(state.cooldownTimer);
        otpBtn.disabled = false;
        otpBtn.textContent = '인증번호 다시 받기';
      } else {
        otpBtn.textContent = left + '초 뒤 다시';
      }
    }, 1000);
  }

  otpBtn.addEventListener('click', function () {
    if (otpBtn.disabled) return;
    otpMsg.className = 'hint';
    otpMsg.textContent = '';
    var phone = suPhone.value.trim();
    otpBtn.disabled = true;
    E.api('/api/otp/request', { method: 'POST', body: { phone: phone } }).then(function (res) {
      if (!res.ok) {
        otpBtn.disabled = false;
        otpMsg.className = 'hint err';
        otpMsg.textContent = (res.data && res.data.message) || '인증번호를 보내지 못했습니다.';
        return;
      }
      otpRow.hidden = false;
      otpCode.value = '';
      otpCode.focus();
      otpMsg.className = 'hint ok';
      if (res.data.devCode) {
        otpMsg.textContent = '문자 발송 설정 전이라 시험용 인증번호를 보여 드립니다: ' + res.data.devCode;
      } else {
        otpMsg.textContent = '인증번호를 문자로 보냈습니다. 5분 안에 넣어 주세요.';
      }
      startCooldown(60);
    });
  });

  $('#otpVerifyBtn').addEventListener('click', function () {
    var phone = suPhone.value.trim();
    var code = otpCode.value.replace(/\D/g, '');
    if (code.length !== 6) { otpMsg.className = 'hint err'; otpMsg.textContent = '인증번호 6자리를 넣어 주세요.'; return; }
    E.api('/api/otp/verify', { method: 'POST', body: { phone: phone, code: code } }).then(function (res) {
      if (!res.ok) {
        otpMsg.className = 'hint err';
        otpMsg.textContent = (res.data && res.data.message) || '인증번호가 맞지 않습니다.';
        return;
      }
      state.verifiedPhone = phone.replace(/\D/g, '');
      otpRow.hidden = true;
      otpMsg.className = 'hint ok';
      otpMsg.textContent = '✓ 휴대폰 인증이 끝났습니다.';
      otpBtn.disabled = false;
      otpBtn.textContent = '인증 완료 ✓';
    });
  });

  /* ── 교회 · 사역자 등록 칸 ─────────────────────────────── */
  var regFields = $('#regFields'), suPlaceLabel = $('#suPlaceLabel'), suRoleLabel = $('#suRoleLabel');
  var suPlace = $('#suPlace'), suDenom = $('#suDenom'), suRole = $('#suRole');
  function kindValue() {
    var r = document.querySelector('input[name="churchKind"]:checked');
    return r ? r.value : 'none';
  }
  function paintKind() {
    var k = kindValue();
    regFields.hidden = k === 'none';
    if (k === 'church') {
      suPlaceLabel.innerHTML = '교회 이름<span class="req">*</span>';
      suPlace.placeholder = '예: 글로벌비전교회';
      suRoleLabel.innerHTML = '직분<span class="req">*</span>';
      suRole.placeholder = '예: 담임목사';
    } else if (k === 'worker') {
      suPlaceLabel.innerHTML = '사역지 · 소속<span class="req">*</span>';
      suPlace.placeholder = '예: GV청소년선교회';
      suRoleLabel.innerHTML = '직분<span class="req">*</span>';
      suRole.placeholder = '예: 전도사 · 선교사 · 강사';
    }
  }
  var kinds = document.querySelectorAll('input[name="churchKind"]');
  for (var i = 0; i < kinds.length; i++) kinds[i].addEventListener('change', paintKind);

  /* ── 증명서 파일 (사진은 줄여서, PDF 는 그대로) ─────────── */
  var docFile = $('#docFile'), docName = $('#docName');
  var MAX_BYTES = 1000000;

  function b64size(b64) { return Math.floor(b64.length * 3 / 4); }

  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var MAX = 1400;
          var w = img.naturalWidth, h = img.naturalHeight;
          var s = Math.min(1, MAX / Math.max(w, h));
          var cw = Math.round(w * s), ch = Math.round(h * s);
          var c = document.createElement('canvas');
          c.width = cw; c.height = ch;
          var ctx = c.getContext('2d');
          ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          var q = 0.82, data = c.toDataURL('image/jpeg', q);
          while (b64size(data.split(',')[1]) > MAX_BYTES && q > 0.4) {
            q -= 0.12;
            data = c.toDataURL('image/jpeg', q);
          }
          URL.revokeObjectURL(url);
          var b64 = data.split(',')[1];
          if (b64size(b64) > MAX_BYTES) reject(new Error('사진을 1MB 이하로 줄이지 못했습니다. 더 작은 사진이나 PDF 로 올려 주세요.'));
          else resolve({ name: file.name.replace(/\.[^.]+$/, '') + '.jpg', mime: 'image/jpeg', data: b64 });
        } catch (e) { reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('사진을 읽지 못했습니다.')); };
      img.src = url;
    });
  }

  function readPdf(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () {
        var data = String(r.result || '').split(',')[1] || '';
        if (b64size(data) > MAX_BYTES) reject(new Error('PDF 는 1MB 이하만 올릴 수 있습니다. 사진으로 찍어 올리시면 자동으로 줄여집니다.'));
        else resolve({ name: file.name, mime: 'application/pdf', data: data });
      };
      r.onerror = function () { reject(new Error('파일을 읽지 못했습니다.')); };
      r.readAsDataURL(file);
    });
  }

  docFile.addEventListener('change', function () {
    state.doc = null;
    var f = docFile.files && docFile.files[0];
    if (!f) { docName.textContent = '아직 올린 파일이 없습니다'; return; }
    docName.textContent = '올리는 중…';
    var p;
    if (/^image\//.test(f.type)) p = compressImage(f);
    else if (f.type === 'application/pdf') p = readPdf(f);
    else p = Promise.reject(new Error('증명서는 사진(JPG·PNG)이나 PDF 로 올려 주세요.'));
    p.then(function (doc) {
      state.doc = doc;
      docName.textContent = '✓ ' + doc.name + ' (' + Math.max(1, Math.round(b64size(doc.data) / 1024)) + 'KB)';
    }).catch(function (e) {
      state.doc = null;
      docFile.value = '';
      docName.textContent = (e && e.message) || '파일을 올리지 못했습니다.';
    });
  });

  /* ── 가입 ──────────────────────────────────────────────── */
  var suMsg = $('#suMsg'), suSubmit = $('#suSubmit');
  $('#signupForm').addEventListener('submit', function (e) {
    e.preventDefault();
    if (state.busy) return;
    msg(suMsg, '');
    var name = $('#suName').value.trim();
    var email = $('#suEmail').value.trim();
    var phone = suPhone.value.trim();
    var pw = $('#suPw').value, pw2 = $('#suPw2').value;
    var kind = kindValue();
    function bad(t, focus) { msg(suMsg, t, 'bad'); if (focus && focus.focus) focus.focus(); return; }
    if (!name) return bad('이름을 적어 주세요.', $('#suName'));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return bad('이메일 주소를 바르게 적어 주세요.', $('#suEmail'));
    if (!state.verifiedPhone || state.verifiedPhone !== phone.replace(/\D/g, '')) return bad('휴대폰 인증을 먼저 마쳐 주세요. 「인증번호 받기」를 누르세요.', suPhone);
    if (pw.length < 8) return bad('비밀번호는 8자 이상으로 정해 주세요.', $('#suPw'));
    if (pw !== pw2) return bad('비밀번호가 서로 다릅니다.', $('#suPw2'));
    if (kind !== 'none') {
      if (!suPlace.value.trim()) return bad(kind === 'church' ? '교회 이름을 적어 주세요.' : '사역지·소속을 적어 주세요.', suPlace);
      if (!suDenom.value.trim()) return bad('교단 이름을 적어 주세요.', suDenom);
      if (!suRole.value.trim()) return bad('직분을 적어 주세요.', suRole);
      if (!state.doc) return bad('소속 증명서를 올려 주세요.', docFile);
    }
    if (!$('#suAgree').checked) return bad('이용약관과 개인정보 처리방침에 동의해 주세요.', $('#suAgree'));

    var payload = {
      name: name, email: email, phone: phone, password: pw, password2: pw2,
      churchKind: kind,
      churchPlace: kind === 'none' ? '' : suPlace.value.trim(),
      churchDenom: kind === 'none' ? '' : suDenom.value.trim(),
      churchRole: kind === 'none' ? '' : suRole.value.trim(),
      docName: kind === 'none' ? '' : state.doc.name,
      docMime: kind === 'none' ? '' : state.doc.mime,
      docData: kind === 'none' ? '' : state.doc.data
    };
    state.busy = true; suSubmit.disabled = true; suSubmit.textContent = '가입하는 중…';
    E.api('/api/signup', { method: 'POST', body: payload }).then(function (res) {
      state.busy = false; suSubmit.disabled = false; suSubmit.textContent = '가입하기';
      if (!res.ok) {
        msg(suMsg, (res.data && res.data.message) || '가입하지 못했습니다. 잠시 뒤 다시 해 주세요.', 'bad');
        return;
      }
      return E.refresh().then(function () {
        if (paintMe()) {
          if (next === 'forms') { location.href = 'forms.html'; return; }
          if (next === 'cards') { location.href = 'cards.html#order'; return; }
          var m = E.state.member;
          $('#meHello').textContent = m.name + '님, 가입이 끝났습니다';
        }
      });
    });
  });

  /* ── 로그인 · 로그아웃 ─────────────────────────────────── */
  var liMsg = $('#liMsg'), liSubmit = $('#liSubmit');
  $('#loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    msg(liMsg, '');
    var email = $('#liEmail').value.trim(), pw = $('#liPw').value;
    if (!email || !pw) return msg(liMsg, '이메일과 비밀번호를 적어 주세요.', 'bad');
    liSubmit.disabled = true; liSubmit.textContent = '로그인 중…';
    E.api('/api/login', { method: 'POST', body: { email: email, password: pw } }).then(function (res) {
      liSubmit.disabled = false; liSubmit.textContent = '로그인';
      if (!res.ok) return msg(liMsg, (res.data && res.data.message) || '로그인하지 못했습니다.', 'bad');
      return E.refresh().then(function () {
        if (next === 'forms') { location.href = 'forms.html'; return; }
        if (next === 'cards') { location.href = 'cards.html#order'; return; }
        paintMe();
      });
    });
  });

  $('#meLogout').addEventListener('click', function () {
    E.api('/api/logout', { method: 'POST', body: {} }).then(function () {
      return E.refresh().then(function () { showTab('login'); msg(liMsg, '로그아웃했습니다.', 'good'); });
    });
  });

  /* ── 시작 ──────────────────────────────────────────────── */
  paintKind();
  E.ready(function () {
    if (E.state.member) { paintMe(); return; }
    showTab(params.get('mode') === 'login' ? 'login' : 'signup');
    if (E.state.offline) {
      msg(suMsg, '회원 서버에 닿지 않습니다. (0515.kr 에 올린 뒤에 쓸 수 있습니다)', 'bad');
    }
    if (location.hash === '#register') {
      showTab('signup');
      setTimeout(function () { try { $('#regBox').scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} }, 120);
    }
  });
})();
