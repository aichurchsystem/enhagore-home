/* 0515.kr — 무료 명함 템플릿(cards.html) 단가표 · 주문 신청 (2027-01-01)
   · 단가표는 서버(/api/print/catalog)가 정가·할인가만 내려 줍니다(원가 없음).
   · 회원 등급이 교회 등록(30%)·사역자(10%)로 확인돼 있으면 할인가가 자동 적용됩니다 (한 가지만).
   · 확인 전 회원이 교회 등록·사역자 확인을 골라 신청하면 확인 대기로 접수되고,
     관리자가 승인하면 그때부터 자동으로 할인가가 붙습니다. */
(function () {
  'use strict';
  var E = window.EGMembers;
  var $ = function (s) { return document.querySelector(s); };

  var state = { member: null, doc: null, busy: false };
  var cat = null;
  try { cat = JSON.parse(document.getElementById('catalogData').textContent); } catch (e) { cat = null; }
  if (!cat || !E) return;

  var oKind = $('#oKind'), oTpl = $('#oTpl'), oPaper = $('#oPaper'), oQty = $('#oQty');
  var bStage = $('#bStage'), bCover = $('#bCover'), bInner = $('#bInner'), btplFld = $('#btplFld');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function won(n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; }
  function dateText(iso) { if (!iso) return ''; var d = new Date(iso); if (isNaN(d.getTime())) return String(iso).slice(0, 10); return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0'); }
  function api(path, opts) { return E.api(path, opts); }
  function dcRates() { return (E.state && E.state.discount) || { church: 30, worker: 10 }; }

  function groupList(kind) { return kind === 'bulletin' ? cat.bulletins : cat.cards; }
  function findByKey(list, key) { for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i]; return null; }
  function currentOpt() {
    var kind = oKind.value;
    var g = findByKey(groupList(kind), oPaper.value);
    var q = Number(oQty.value) || 0;
    var opt = null;
    if (g) for (var i = 0; i < g.options.length; i++) if (g.options[i].qty === q) opt = g.options[i];
    return { kind: kind, group: g, opt: opt };
  }
  function discValue() { var r = document.querySelector('input[name="disc"]:checked'); return r ? r.value : 'none'; }
  function chosenDiscount() {
    var m = state.member;
    if (!m) return { rate: 0, kind: 'none', auto: false };  /* 비회원 — 할인 없음(정가) */
    if (m.churchStatus === 'approved' && m.discountRate > 0) return { rate: m.discountRate, kind: m.churchKind, auto: true };
    var v = discValue(), dc = dcRates();
    if (v === 'church') return { rate: dc.church, kind: 'church', auto: false, pending: true };
    if (v === 'worker') return { rate: dc.worker, kind: 'worker', auto: false, pending: true };
    return { rate: 0, kind: 'none', auto: false };
  }

  function fillQtys() {
    var kind = oKind.value;
    var g = findByKey(groupList(kind), oPaper.value);
    var h = '';
    if (g) for (var i = 0; i < g.options.length; i++) {
      var o = g.options[i];
      h += '<option value="' + o.qty + '">' + o.qty.toLocaleString('ko-KR') + (kind === 'bulletin' ? '부' : '장') + ' — ' + won(o.list) + '</option>';
    }
    oQty.innerHTML = h;
    paintSum();
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fillBulletinTpl() {
    if (!bCover || !bInner) return;
    if (!bCover.options.length) {
      var hc = '', hi = '';
      for (var c = 1; c <= 40; c++) hc += '<option value="' + pad2(c) + '">표지 ' + pad2(c) + '번</option>';
      for (var d = 1; d <= 30; d++) hi += '<option value="' + pad2(d) + '">내지 ' + pad2(d) + '번</option>';
      bCover.innerHTML = hc; bInner.innerHTML = hi;
      bCover.value = '07'; bInner.value = '01';
    }
  }
  function bulletinLabel() {
    if (!bCover || !bInner) return '';
    var ct = bCover.options[bCover.selectedIndex], it = bInner.options[bInner.selectedIndex];
    return (bStage ? bStage.value : '3단') + ' 주보 · ' + (ct ? ct.textContent : '표지 07번') + ' · ' + (it ? it.textContent : '내지 01번');
  }
  function fillPapers() {
    var kind = oKind.value;
    var groups = groupList(kind);
    var h = '';
    for (var i = 0; i < groups.length; i++) h += '<option value="' + esc(groups[i].key) + '">' + esc(groups[i].group) + '</option>';
    oPaper.innerHTML = h;
    $('#tplFld').hidden = kind !== 'card';
    if (btplFld) btplFld.hidden = kind !== 'bulletin';
    fillBulletinTpl();
    fillQtys();
  }

  function toggleVerify() { $('#verifyBox').hidden = !state.member || discValue() === 'none'; }
  function showGuestDisc(on) { var g = $('#discGuest'); if (g) g.hidden = !on; }
  function resetGuestDisc() {
    var noneR = document.querySelector('input[name="disc"][value="none"]');
    if (noneR) noneR.checked = true;
  }

  function paintSum() {
    var c = currentOpt(), box = $('#osum');
    if (!c.opt) { box.innerHTML = ''; return; }
    var o = c.opt, d = chosenDiscount(), dc = dcRates();
    var applied = d.auto ? Math.round(o.list * (100 - d.rate) / 100) : o.list;
    var ship = o.list >= cat.shipping.freeFrom ? 0 : cat.shipping.base;
    var total = applied + ship;
    var h = '';
    var tpl = '';
    if (c.kind === 'card') {
      var tsel = oTpl.options[oTpl.selectedIndex];
      tpl = tsel ? (' · ' + tsel.textContent) : '';
    } else if (c.kind === 'bulletin') {
      tpl = ' · ' + bulletinLabel();
    }
    h += '<div class="srow"><span>상품</span><b>' + esc(c.kind === 'bulletin' ? '주보 인쇄 (A4 양면 · 백색모조 80g)' : c.group.group) + ' · ' + o.qty.toLocaleString('ko-KR') + (c.kind === 'bulletin' ? '부' : '장') + esc(tpl) + '</b></div>';
    h += '<div class="srow"><span>정가</span><b>' + (d.auto ? '<s>' + won(o.list) + '</s>' : won(o.list)) + '</b></div>';
    if (d.auto) {
      h += '<div class="srow disc"><span>' + (d.kind === 'church' ? '교회 등록 ' + dc.church + '%' : '사역자(교육자) ' + dc.worker + '%') + ' → ' + won(applied) + ' (자동 적용)</span><b>−' + won(o.list - applied) + '</b></div>';
    } else if (d.pending) {
      var after = Math.round(o.list * (100 - d.rate) / 100);
      h += '<div class="srow pend"><span>확인 대기 — ' + (d.kind === 'church' ? '교회 등록 ' + dc.church + '%' : '사역자 ' + dc.worker + '%') + ' 승인 뒤 자동 적용</span><b>승인 후 ' + won(after) + '</b></div>';
    }
    h += '<div class="srow"><span>배송비</span><b>' + (ship ? won(ship) + ' (택배)' : '무료') + '</b></div>';
    if (c.kind === 'bulletin') h += '<div class="snote">5만 원 이상 무료배송 · 리플렛은 무게에 따라 추가 배송비가 붙을 수 있어 확정 후 안내</div>';
    else h += '<div class="snote">' + (ship ? '주문 정가 5만 원 이상이면 기본 배송비 무료' : '주문 정가 5만 원 이상 — 기본 배송비 무료') + '</div>';
    h += '<div class="srow total"><span>합계 (부가세 포함)</span><b>' + won(total) + '</b></div>';
    box.innerHTML = h;
  }

  /* ── 회원 상태 ─────────────────────────────────────────── */
  function paintMember() {
    var m = E.state.member;
    state.member = m;
    if (!m) {
      /* 비회원 — 로그인 없이 바로 신청. 할인 등급은 보이지만 누르면 로그인 안내가 뜬다 */
      $('#orderLogin').hidden = false;
      $('#orderForm').hidden = false;
      $('#myBox').hidden = true;
      $('#discAuto').hidden = true;
      $('#discOpts').hidden = false;
      $('#discNote').textContent = '한 가지만 적용됩니다 — 교회 등록 30% 또는 사역자 10%';
      resetGuestDisc();
      $('#verifyBox').hidden = true;
      paintSum();
      return;
    }
    showGuestDisc(false);
    $('#orderLogin').hidden = true;
    $('#orderForm').hidden = false;
    if (!$('#oName').value) $('#oName').value = m.name || '';
    if (!$('#oChurch').value && m.churchKind === 'church') $('#oChurch').value = m.churchPlace || '';
    if (!$('#vPlace').value && m.churchPlace) $('#vPlace').value = m.churchPlace;
    if (!$('#vDenom').value && m.churchDenom) $('#vDenom').value = m.churchDenom;
    if (!$('#vRole').value && m.churchRole) $('#vRole').value = m.churchRole;
    $('#vDocNote').textContent = m.hasDoc ? '— 이미 올린 증명서가 있습니다(바꿀 때만 새로 올리세요)' : '— 사진(JPG·PNG) 또는 PDF · 1MB 이하';

    var approved = m.churchStatus === 'approved' && m.discountRate > 0;
    if (approved) {
      $('#discAuto').hidden = false;
      $('#discAuto').innerHTML = '회원님은 <b>' + (m.churchKind === 'church' ? '교회 등록' : '사역자(교육자)') + '</b> 확인됨 — <b>' + m.discountRate + '% 할인</b>이 자동 적용됩니다. (할인은 한 가지만)';
      $('#discOpts').hidden = true;
      $('#verifyBox').hidden = true;
    } else {
      $('#discAuto').hidden = true;
      $('#discOpts').hidden = false;
      $('#discNote').textContent = m.churchStatus === 'pending'
        ? '확인 대기 중 — 관리자가 확인하면 그때부터 할인이 자동으로 붙습니다'
        : '한 가지만 적용됩니다 — 교회 등록 30% 또는 사역자 10%';
      toggleVerify();
    }
    paintSum();
    loadMyOrders();
  }

  /* ── 내 신청 내역 ─────────────────────────────────────── */
  function loadMyOrders() {
    if (!E.state.member) return;
    api('/api/print/orders').then(function (res) {
      if (!res.ok) return;
      var list = res.data.orders || [];
      $('#myBox').hidden = false;
      var box = $('#myList');
      if (!list.length) { box.innerHTML = '<p class="oempty">아직 신청한 주문이 없습니다.</p>'; return; }
      var h = '';
      for (var i = 0; i < list.length; i++) {
        var o = list[i];
        var tpl = (o.kind === 'bulletin') ? '' : (o.template ? (o.template === 'bulletin07' ? '표지 07번' : o.template) : '');
        h += '<div class="oitem"><div class="top"><span class="no">' + esc(o.orderNo) + '</span><span class="st">' + esc(o.statusLabel) + '</span><span class="amt">' + won(o.price + o.shipping) + '</span></div>' +
          '<div>' + esc(o.optionLabel) + (tpl ? ' · ' + esc(tpl) : '') + '</div>' +
          '<div>' + esc(o.receive) + (o.address ? ' · ' + esc(o.address) : '') + ' · ' + esc(dateText(o.createdAt)) +
          (o.discountRate ? ' · ' + (o.discountKind === 'church' ? '교회 등록' : '사역자') + ' ' + o.discountRate + '%' : '') +
          (o.status === 'verify_pending' ? ' · 할인 확인 대기' : '') + '</div></div>';
      }
      box.innerHTML = h;
    });
  }

  /* ── 증명서 파일 ──────────────────────────────────────── */
  var MAX_BYTES = 1000000;
  function b64size(b64) { return Math.floor(b64.length * 3 / 4); }
  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var MAX = 1400, w = img.naturalWidth, h = img.naturalHeight;
          var s = Math.min(1, MAX / Math.max(w, h));
          var cw = Math.round(w * s), ch = Math.round(h * s);
          var c = document.createElement('canvas'); c.width = cw; c.height = ch;
          var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          var q = 0.82, data = c.toDataURL('image/jpeg', q);
          while (b64size(data.split(',')[1]) > MAX_BYTES && q > 0.4) { q -= 0.12; data = c.toDataURL('image/jpeg', q); }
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
  $('#vDoc').addEventListener('change', function () {
    state.doc = null;
    var f = this.files && this.files[0];
    var note = $('#vDocNote');
    if (!f) { note.textContent = ''; return; }
    note.textContent = ' — 올리는 중…';
    var p;
    if (/^image\//.test(f.type)) p = compressImage(f);
    else if (f.type === 'application/pdf') p = readPdf(f);
    else p = Promise.reject(new Error('증명서는 사진(JPG·PNG)이나 PDF 로 올려 주세요.'));
    p.then(function (doc) {
      state.doc = doc;
      note.textContent = ' — ✓ ' + doc.name + ' (' + Math.max(1, Math.round(b64size(doc.data) / 1024)) + 'KB)';
    }).catch(function (e) {
      state.doc = null; $('#vDoc').value = '';
      note.textContent = ' — ' + ((e && e.message) || '파일을 올리지 못했습니다.');
    });
  });

  /* ── 주문 신청 ────────────────────────────────────────── */
  function composeNote(kind) {
    var n = $('#oNote').value.trim();
    if (kind === 'bulletin') {
      var tag = '[주보 템플릿] ' + bulletinLabel();
      return n ? tag + ' / ' + n : tag;
    }
    return n;
  }
  function msg(t, ok) {
    var el = $('#oMsg');
    el.textContent = t || '';
    el.className = 'omsg' + (ok ? ' ok' : '');
  }
  $('#oSubmit').addEventListener('click', function () {
    if (state.busy) return;
    var c = currentOpt();
    if (!c.opt) return msg('종이와 수량을 다시 골라 주세요.');
    var d = chosenDiscount();
    var name = $('#oName').value.trim();
    var phone = $('#oPhone').value.trim();
    var receive = $('#oReceive').value;
    var address = $('#oAddr').value.trim();
    if (!name) { msg('이름을 적어 주세요.'); $('#oName').focus(); return; }
    if (!phone && !state.member) { msg('연락처를 적어 주세요.'); $('#oPhone').focus(); return; }
    if (receive === '택배' && !address) { msg('받으실 주소를 적어 주세요.'); $('#oAddr').focus(); return; }
    var payload = {
      kind: c.kind,
      template: c.kind === 'card' ? oTpl.value : 'bulletin07',
      optionKey: oPaper.value,
      qty: c.opt.qty,
      name: name, church: $('#oChurch').value.trim(), phone: phone,
      receive: receive, address: address, note: composeNote(c.kind),
      verifyKind: d.auto ? 'none' : (d.kind || 'none')
    };
    if (!d.auto && d.kind !== 'none') {
      var place = $('#vPlace').value.trim(), denom = $('#vDenom').value.trim(), role = $('#vRole').value.trim();
      if (!place) { msg(d.kind === 'church' ? '교회 이름을 적어 주세요.' : '사역지·소속을 적어 주세요.'); $('#vPlace').focus(); return; }
      if (!denom) { msg('교단 이름을 적어 주세요.'); $('#vDenom').focus(); return; }
      if (d.kind === 'worker' && !role) { msg('사역 직분을 적어 주세요.'); $('#vRole').focus(); return; }
      if (!state.doc && !(state.member && state.member.hasDoc)) { msg('소속 증명서를 올려 주세요.'); $('#vDoc').focus(); return; }
      payload.churchPlace = place; payload.churchDenom = denom; payload.churchRole = role;
      if (state.doc) { payload.docName = state.doc.name; payload.docMime = state.doc.mime; payload.docData = state.doc.data; }
    }
    state.busy = true;
    var btn = $('#oSubmit'); btn.disabled = true; btn.textContent = '신청하는 중…';
    msg('');
    api('/api/print/orders', { method: 'POST', body: payload }).then(function (res) {
      state.busy = false; btn.disabled = false; btn.textContent = '주문 신청하기';
      if (!res.ok) {
        if (res.status === 401) { paintMember(); msg('로그인이 풀렸습니다. 다시 로그인해 주세요.'); return; }
        msg((res.data && res.data.message) || '신청하지 못했습니다. 잠시 뒤 다시 해 주세요.');
        return;
      }
      showResult(res.data.order);
      state.doc = null; $('#vDoc').value = '';
      E.refresh().then(function () { paintMember(); });
    }).catch(function () {
      state.busy = false; btn.disabled = false; btn.textContent = '주문 신청하기';
      msg('서버에 닿지 않았습니다. 잠시 뒤 다시 해 주세요.');
    });
  });

  function showResult(o) {
    if (!o) return;
    var box = $('#oResult');
    var kindLabel = o.kind === 'bulletin' ? '주보' : '명함';
    var total = o.price + o.shipping;
    var h = '<h3>주문 신청이 접수되었습니다</h3>';
    h += '<div>주문번호 <span class="ono">' + esc(o.orderNo) + '</span> · ' + esc(o.statusLabel) + '</div>';
    h += '<div>' + kindLabel + ' · ' + esc(o.optionLabel) + (o.kind === 'bulletin' ? ' · ' + esc(bulletinLabel()) : (o.template ? ' · ' + esc(o.template) : '')) + '</div>';
    h += '<div>적용가 ' + won(o.listPrice) + (o.discountRate ? ' → ' + (o.discountKind === 'church' ? '교회 등록' : '사역자') + ' ' + o.discountRate + '% ' + won(o.price) : '') + ' · 배송비 ' + (o.shipping ? won(o.shipping) : '무료') + ' · <b>합계 ' + won(total) + '</b></div>';
    if (o.status === 'verify_pending') h += '<div>할인 확인 대기로 접수되었습니다 — 관리자가 증명서를 확인해 승인하면 그 금액에 할인이 자동 적용됩니다.</div>';
    if (o.kind === 'bulletin') h += '<div>주보는 5만 원 이상 무료배송이며, 리플렛은 무게에 따라 추가 배송비가 붙을 수 있어 확정 후 안내드립니다.</div>';
    h += '<div style="margin-top:6px">결제는 아직 진행되지 않았습니다. 담당자가 내용을 확인한 뒤 입금 계좌와 금액을 안내드립니다.</div>';
    box.innerHTML = h;
    box.hidden = false;
    try { box.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
  }

  /* ── 이벤트 ───────────────────────────────────────────── */
  oKind.addEventListener('change', fillPapers);
  oPaper.addEventListener('change', fillQtys);
  oQty.addEventListener('change', paintSum);
  oTpl.addEventListener('change', paintSum);
  if (bStage) bStage.addEventListener('change', paintSum);
  if (bCover) bCover.addEventListener('change', paintSum);
  if (bInner) bInner.addEventListener('change', paintSum);
  var radios = document.querySelectorAll('input[name="disc"]');
  for (var i = 0; i < radios.length; i++) radios[i].addEventListener('change', function () {
    if (!state.member && this.value !== 'none') {
      /* 비회원 — 선택되지 않고 일반으로 돌아가 로그인 안내를 보여 준다 */
      resetGuestDisc();
      showGuestDisc(true);
      toggleVerify(); paintSum();
      return;
    }
    toggleVerify(); paintSum();
  });
  $('#oReceive').addEventListener('change', function () {
    $('#addrFld').hidden = this.value !== '택배';
  });

  var picks = document.querySelectorAll('.btn.pick');
  for (var j = 0; j < picks.length; j++) {
    picks[j].addEventListener('click', function () {
      var code = this.getAttribute('data-tpl');
      oKind.value = 'card';
      fillPapers();
      if (code) oTpl.value = code;
      paintSum();
      var target = document.getElementById('order');
      if (target) try { target.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
    });
  }

  /* ── 시작 ─────────────────────────────────────────────── */
  fillPapers();
  try {
    var qp = new URLSearchParams(window.location.search);
    if (qp.get('kind') === 'bulletin') {
      oKind.value = 'bulletin';
      fillPapers();
      if (bStage && /^(3단|2단)$/.test(qp.get('stage') || '')) bStage.value = qp.get('stage');
      if (bCover && /^\d{2}$/.test(qp.get('cover') || '')) bCover.value = qp.get('cover');
      if (bInner && /^\d{2}$/.test(qp.get('inner') || '')) bInner.value = qp.get('inner');
      paintSum();
    }
  } catch (e) {}
  E.ready(function () { paintMember(); });
})();
