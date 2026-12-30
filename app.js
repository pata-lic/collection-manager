var STORAGE_KEY = 'postcard_manager_data_v4';
var MULTI_ID = '__MULTI__';
var appData = {
  currentSeriesId: 's1', multiSeriesIds: ['s1'], mode: 'own', locked: false, filter: 'all',
  series: [{ id: 's1', name: 'コナンランド ポストカード 2026', memo: '', keepCount: 2, cards: [] }],
  presets: [{
    id: 'p_conan', name: '名探偵コナン（サンプル）',
    items: [
      { name: '江戸川コナン', aliases: ['コナン', '新一', '眼鏡'] },
      { name: '毛利蘭', aliases: ['蘭', '蘭姉ちゃん'] },
      { name: '灰原哀', aliases: ['灰原', '哀ちゃん', 'シェリー'] },
      { name: '怪盗キッド', aliases: ['キッド', '黒羽快斗', '快斗'] },
      { name: '赤井秀一', aliases: ['赤井', 'ライ', '沖矢昴'] },
      { name: '安室透', aliases: ['安室', '降谷零', 'バーボン'] }
    ]
  }]
};

var editingCardId = null, editingCardSeriesId = null, tempCardImage = null, splitLoadedImg = null, editingPresetId = null, tempPresetItems = [], confirmCallback = null;

function askConfirm(title, msg, onYes) {
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-msg').textContent = msg;
  confirmCallback = onYes;
  openModal('modal-confirm');
}
document.getElementById('confirm-ok-btn').onclick = function() {
  closeModal('modal-confirm');
  if (typeof confirmCallback === 'function') { var fn = confirmCallback; confirmCallback = null; fn(); }
};

function setStatus(msg, ok) {
  var bar = document.getElementById('status-bar');
  if (!bar) return;
  bar.textContent = msg;
  if (ok) bar.classList.add('ready'); else bar.classList.remove('ready');
}

function loadData() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('postcard_manager_data_v3');
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.series) && parsed.series.length > 0) appData = parsed;
    }
    if (!Array.isArray(appData.multiSeriesIds)) appData.multiSeriesIds = appData.series.map(function(s) { return s.id; });
    setStatus('準備完了 (自動保存有効)', true);
  } catch (e) { setStatus('準備完了 (一時メモリモード)', true); }
}

function saveData() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(appData)); }
  catch (e) { setStatus('保存容量上限に近づいています。バックアップ推奨', false); }
}

function isMultiMode() { return appData.currentSeriesId === MULTI_ID; }

function getSeriesById(sid) {
  for (var i = 0; i < appData.series.length; i++) {
    if (appData.series[i].id === sid) return appData.series[i];
  }
  return appData.series[0];
}

function getCurrentSeries() {
  if (isMultiMode()) return appData.series[0];
  for (var i = 0; i < appData.series.length; i++) {
    if (appData.series[i].id === appData.currentSeriesId) return appData.series[i];
  }
  appData.currentSeriesId = appData.series[0].id;
  return appData.series[0];
}

function renderAll() {
  var sel = document.getElementById('series-select'); sel.innerHTML = '';
  for (var i = 0; i < appData.series.length; i++) {
    var s = appData.series[i], opt = document.createElement('option');
    opt.value = s.id; opt.textContent = s.name;
    if (s.id === appData.currentSeriesId) opt.selected = true;
    sel.appendChild(opt);
  }
  var mOpt = document.createElement('option');
  mOpt.value = MULTI_ID;
  var activeMultiCount = appData.multiSeriesIds.filter(function(id) { return appData.series.some(function(s) { return s.id === id; }); }).length;
  mOpt.textContent = '📚 複数シリーズ横断表示 (' + activeMultiCount + '件選択中)';
  if (isMultiMode()) mOpt.selected = true;
  sel.appendChild(mOpt);

  var multi = isMultiMode();
  document.getElementById('multi-select-btn').style.display = multi ? 'inline-block' : 'none';
  document.getElementById('series-settings-btn').style.display = multi ? 'none' : 'inline-block';

  var navBtns = document.getElementById('bottom-nav').getElementsByTagName('button');
  for (var b = 0; b < 4; b++) {
    if (navBtns[b]) navBtns[b].style.display = multi ? 'none' : 'flex';
  }

  var cur = getCurrentSeries();
  document.getElementById('keep-count').value = (typeof cur.keepCount === 'number') ? cur.keepCount : 2;
  document.getElementById('series-settings-btn').textContent = (cur.memo && cur.memo.trim()) ? '⚙📝' : '⚙';
  document.getElementById('tab-own').className = 'mode-tab' + (appData.mode === 'own' ? ' active' : '');
  document.getElementById('tab-trade').className = 'mode-tab' + (appData.mode === 'trade' ? ' active' : '');
  document.getElementById('trade-bar').className = appData.mode === 'trade' ? 'show' : '';
  document.getElementById('lock-btn').textContent = appData.locked ? '🔒 ロック中' : '🔓 編集可';
  ['all', 'has', 'miss'].forEach(function(f) {
    document.getElementById('pill-' + f).className = 'pill' + (appData.filter === f ? ' active' : '');
  });
  renderCards();
}

function renderCards() {
  var grid = document.getElementById('card-grid'); grid.innerHTML = '';
  var q = document.getElementById('search-input').value.trim().toLowerCase();
  var tradeOnly = document.getElementById('trade-only-filter').checked;
  var multi = isMultiMode();

  var targetSeriesList = multi
    ? appData.series.filter(function(s) { return appData.multiSeriesIds.indexOf(s.id) !== -1; })
    : [getCurrentSeries()];

  var totalTypes = 0, ownedTypes = 0, totalQty = 0, shown = 0;

  for (var sIdx = 0; sIdx < targetSeriesList.length; sIdx++) {
    var ser = targetSeriesList[sIdx];
    var keep = multi ? (parseInt(document.getElementById('keep-count').value, 10) || 0) : ((typeof ser.keepCount === 'number') ? ser.keepCount : 2);
    totalTypes += ser.cards.length;
    for (var k = 0; k < ser.cards.length; k++) {
      if (ser.cards[k].qty > 0) ownedTypes++;
      totalQty += ser.cards[k].qty;
    }

    for (var idx = 0; idx < ser.cards.length; idx++) {
      var card = ser.cards[idx], surplus = Math.max(0, card.qty - keep);
      if (appData.filter === 'has' && card.qty <= 0) continue;
      if (appData.filter === 'miss' && card.qty > 0) continue;
      if (appData.mode === 'trade' && tradeOnly && surplus <= 0 && !card.want) continue;
      if (q) {
        var hay = [card.name || '', card.memo || '', multi ? ser.name : ''].concat(card.aliases || []).join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) continue;
      }
      shown++;
      var isGray = (appData.mode === 'own') ? (card.qty <= 0) : (surplus <= 0);
      var div = document.createElement('div');
      div.className = 'card' + (isGray ? ' gray' : '') + (card.want ? ' is-want' : '');

      var imgWrap = document.createElement('div'); imgWrap.className = 'card-img-wrap';
      (function(sid, cid) { imgWrap.onclick = function() { openCardModal(sid, cid); }; })(ser.id, card.id);
      var img = document.createElement('img'); img.src = card.img || makePlaceholderImg(idx + 1); imgWrap.appendChild(img);
      var noSpan = document.createElement('span'); noSpan.className = 'card-no';
      noSpan.textContent = multi ? (ser.name.slice(0, 6) + ' #' + (idx + 1)) : ('#' + (idx + 1));
      imgWrap.appendChild(noSpan);
      if (card.memo) { var mDot = document.createElement('span'); mDot.className = 'memo-dot'; mDot.textContent = '📝'; imgWrap.appendChild(mDot); }
      if (appData.mode === 'own') {
        if (card.qty > 0) { var bOwn = document.createElement('span'); bOwn.className = 'badge'; bOwn.textContent = card.qty + '枚'; imgWrap.appendChild(bOwn); }
      } else {
        if (surplus > 0) { var bGive = document.createElement('span'); bGive.className = 'badge give'; bGive.textContent = '譲 ' + surplus; imgWrap.appendChild(bGive); }
        if (card.want) { var bWant = document.createElement('span'); bWant.className = 'badge want'; bWant.textContent = '求'; imgWrap.appendChild(bWant); }
      }

      var body = document.createElement('div'); body.className = 'card-body';
      var nameDiv = document.createElement('div'); nameDiv.className = 'card-name'; nameDiv.textContent = card.name || ('No.' + (idx + 1));
      (function(sid, cid) { nameDiv.onclick = function() { openCardModal(sid, cid); }; })(ser.id, card.id);
      body.appendChild(nameDiv);

      var ctrls = document.createElement('div'); ctrls.className = 'card-controls';
      var btnMinus = document.createElement('button'); btnMinus.type = 'button'; btnMinus.className = 'qty-btn'; btnMinus.textContent = '－'; btnMinus.disabled = appData.locked || card.qty <= 0;
      (function(sid, cid) { btnMinus.onclick = function() { adjustQty(sid, cid, -1); }; })(ser.id, card.id);
      var valSpan = document.createElement('span'); valSpan.className = 'qty-val'; valSpan.textContent = card.qty;
      var btnPlus = document.createElement('button'); btnPlus.type = 'button'; btnPlus.className = 'qty-btn'; btnPlus.textContent = '＋'; btnPlus.disabled = appData.locked;
      (function(sid, cid) { btnPlus.onclick = function() { adjustQty(sid, cid, 1); }; })(ser.id, card.id);
      ctrls.appendChild(btnMinus); ctrls.appendChild(valSpan); ctrls.appendChild(btnPlus);
      body.appendChild(ctrls); div.appendChild(imgWrap); div.appendChild(body); grid.appendChild(div);
    }
  }

  document.getElementById('stats-text').textContent = '全' + totalTypes + '種 / 所持' + ownedTypes + '種 (計' + totalQty + '枚)';

  if (shown === 0) {
    var empty = document.createElement('div'); empty.className = 'empty-state';
    if (multi && targetSeriesList.length === 0) {
      empty.innerHTML = '表示するシリーズが選択されていません。<br>上の<b>「対象選択」</b>ボタンからシリーズにチェックを入れてください。';
    } else if (!multi && targetSeriesList[0].cards.length === 0) {
      empty.innerHTML = 'まだカードが登録されていません。<br>下のメニューの<b>「🖼 画像分割追加」</b>から一覧画像を取り込むか、<br><b>「➕ 1枚追加」</b>でカードを増やしてください。';
    } else {
      empty.innerHTML = '条件に一致するカードがありません。';
    }
    grid.appendChild(empty);
  }
}

function makePlaceholderImg(num) {
  var c = document.createElement('canvas'); c.width = 150; c.height = 200;
  var ctx = c.getContext('2d'); ctx.fillStyle = '#e5e7eb'; ctx.fillRect(0, 0, 150, 200);
  ctx.fillStyle = '#9ca3af'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('No.' + num, 75, 108);
  return c.toDataURL('image/png');
}

function adjustQty(seriesId, cardId, delta) {
  if (appData.locked) return;
  var ser = getSeriesById(seriesId);
  for (var i = 0; i < ser.cards.length; i++) { if (ser.cards[i].id === cardId) { ser.cards[i].qty = Math.max(0, ser.cards[i].qty + delta); break; } }
  saveData(); renderCards();
}

function onSeriesChange() {
  appData.currentSeriesId = document.getElementById('series-select').value;
  saveData(); renderAll();
  if (isMultiMode()) openMultiSeriesModal();
}

function openMultiSeriesModal() {
  var list = document.getElementById('multi-series-list'); list.innerHTML = '';
  for (var i = 0; i < appData.series.length; i++) {
    var s = appData.series[i];
    var lbl = document.createElement('label');
    lbl.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px;background:#f3f4f6;border-radius:6px;font-weight:600;';
    var cb = document.createElement('input'); cb.type = 'checkbox'; cb.value = s.id;
    cb.checked = appData.multiSeriesIds.indexOf(s.id) !== -1;
    lbl.appendChild(cb);
    lbl.appendChild(document.createTextNode(s.name + ' (' + s.cards.length + '種)'));
    list.appendChild(lbl);
  }
  openModal('modal-multi-series');
}

function toggleAllMultiSeries(flag) {
  var cbs = document.getElementById('multi-series-list').getElementsByTagName('input');
  for (var i = 0; i < cbs.length; i++) cbs[i].checked = flag;
}

function applyMultiSeries() {
  var cbs = document.getElementById('multi-series-list').getElementsByTagName('input');
  var selected = [];
  for (var i = 0; i < cbs.length; i++) { if (cbs[i].checked) selected.push(cbs[i].value); }
  appData.multiSeriesIds = selected;
  saveData(); closeModal('modal-multi-series'); renderAll();
}

function setMode(m) { appData.mode = m; saveData(); renderAll(); }
function toggleLock() { appData.locked = !appData.locked; saveData(); renderAll(); }
function onKeepChange() {
  var v = parseInt(document.getElementById('keep-count').value, 10);
  if (!isMultiMode()) { var cur = getCurrentSeries(); cur.keepCount = isNaN(v) ? 0 : Math.max(0, v); }
  saveData(); renderCards();
}
function setFilter(f) { appData.filter = f; renderAll(); }
function clearSearch() { document.getElementById('search-input').value = ''; renderCards(); }
function openModal(id) { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }

function openNewSeriesModal() { document.getElementById('new-series-name').value = ''; openModal('modal-new-series'); }
function createNewSeries() {
  var name = document.getElementById('new-series-name').value.trim(); if (!name) return;
  var newId = 's_' + Date.now();
  appData.series.push({ id: newId, name: name, memo: '', keepCount: 2, cards: [] });
  appData.currentSeriesId = newId;
  appData.multiSeriesIds.push(newId);
  saveData(); closeModal('modal-new-series'); renderAll();
}

function openSeriesSettings() {
  var cur = getCurrentSeries();
  document.getElementById('edit-series-name').value = cur.name;
  document.getElementById('edit-series-memo').value = cur.memo || '';
  openModal('modal-series');
}
function saveSeriesSettings() {
  var cur = getCurrentSeries(), name = document.getElementById('edit-series-name').value.trim();
  if (name) cur.name = name;
  cur.memo = document.getElementById('edit-series-memo').value;
  saveData(); closeModal('modal-series'); renderAll();
}
function deleteCurrentSeries() {
  if (appData.series.length <= 1) { alert('最後の1シリーズは削除できません。'); return; }
  var cur = getCurrentSeries();
  askConfirm('シリーズの削除', '「' + cur.name + '」と中のカードをすべて削除しますか？', function() {
    appData.series = appData.series.filter(function(s) { return s.id !== cur.id; });
    appData.multiSeriesIds = appData.multiSeriesIds.filter(function(id) { return id !== cur.id; });
    appData.currentSeriesId = appData.series[0].id;
    saveData(); closeModal('modal-series'); renderAll();
  });
}

function setupCardFormUI(isNew, num, card, serName) {
  tempCardImage = null;
  var prefix = isMultiMode() && serName ? ('[' + serName + '] ') : '';
  document.getElementById('card-modal-title').textContent = isNew ? ('新規カード追加 (#' + num + ')') : (prefix + '#' + num + ' 詳細・愛称設定');
  document.getElementById('card-img-label').textContent = isNew ? '画像を選択（任意）' : '個別画像の差し替え（任意）';
  document.getElementById('card-save-btn').textContent = isNew ? '追加する' : '保存';
  document.getElementById('card-delete-area').style.display = isNew ? 'none' : 'block';
  document.getElementById('edit-card-preview').src = (card && card.img) ? card.img : makePlaceholderImg(num);
  document.getElementById('edit-card-qty').value = card ? card.qty : 0;
  document.getElementById('edit-card-want').checked = !!(card && card.want);
  document.getElementById('edit-card-name').value = (card && card.name) ? card.name : '';
  document.getElementById('edit-card-memo').value = (card && card.memo) ? card.memo : '';
  document.getElementById('edit-card-file').value = '';

  var aliasBox = document.getElementById('alias-inputs'); aliasBox.innerHTML = '';
  for (var a = 0; a < 10; a++) {
    var inp = document.createElement('input'); inp.type = 'text'; inp.id = 'alias-in-' + a; inp.placeholder = '愛称' + (a + 1);
    inp.value = (card && card.aliases && card.aliases[a]) ? card.aliases[a] : ''; aliasBox.appendChild(inp);
  }
  var pSel = document.getElementById('card-preset-select'); pSel.innerHTML = '';
  for (var p = 0; p < appData.presets.length; p++) {
    var opt = document.createElement('option'); opt.value = appData.presets[p].id; opt.textContent = appData.presets[p].name; pSel.appendChild(opt);
  }
  renderPresetChips(); openModal('modal-card');
}

function openAddSingleCardModal() {
  var cur = getCurrentSeries();
  editingCardId = null; editingCardSeriesId = cur.id;
  setupCardFormUI(true, cur.cards.length + 1, null, cur.name);
}

function openCardModal(seriesId, cardId) {
  var ser = getSeriesById(seriesId), card = null, index = 0;
  for (var i = 0; i < ser.cards.length; i++) { if (ser.cards[i].id === cardId) { card = ser.cards[i]; index = i; break; } }
  if (!card) return;
  editingCardId = cardId; editingCardSeriesId = seriesId;
  setupCardFormUI(false, index + 1, card, ser.name);
}

function renderPresetChips() {
  var pId = document.getElementById('card-preset-select').value, wrap = document.getElementById('preset-chips'); wrap.innerHTML = '';
  var preset = null;
  for (var i = 0; i < appData.presets.length; i++) { if (appData.presets[i].id === pId) { preset = appData.presets[i]; break; } }
  if (!preset) return;
  for (var j = 0; j < preset.items.length; j++) {
    var item = preset.items[j], chip = document.createElement('button'); chip.type = 'button'; chip.className = 'chip'; chip.textContent = item.name;
    (function(it) {
      chip.onclick = function() {
        document.getElementById('edit-card-name').value = it.name;
        for (var k = 0; k < 10; k++) document.getElementById('alias-in-' + k).value = (it.aliases && it.aliases[k]) ? it.aliases[k] : '';
      };
    })(item);
    wrap.appendChild(chip);
  }
}

function changeModalQty(delta) { var inp = document.getElementById('edit-card-qty'); inp.value = Math.max(0, (parseInt(inp.value, 10) || 0) + delta); }

function onSingleImageChange(e) {
  var file = e.target.files[0]; if (!file) return;
  var reader = new FileReader();
  reader.onload = function(ev) {
    var img = new Image();
    img.onload = function() {
      var scale = Math.min(1, 360 / img.width), c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      tempCardImage = c.toDataURL('image/jpeg', 0.8);
      document.getElementById('edit-card-preview').src = tempCardImage;
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function saveCardDetail() {
  var ser = getSeriesById(editingCardSeriesId || appData.currentSeriesId);
  var qtyVal = Math.max(0, parseInt(document.getElementById('edit-card-qty').value, 10) || 0);
  var wantVal = document.getElementById('edit-card-want').checked;
  var nameVal = document.getElementById('edit-card-name').value.trim();
  var memoVal = document.getElementById('edit-card-memo').value;
  var als = [];
  for (var a = 0; a < 10; a++) { var val = document.getElementById('alias-in-' + a).value.trim(); if (val) als.push(val); }

  if (editingCardId === null) {
    var num = ser.cards.length + 1;
    ser.cards.push({
      id: 'c_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      name: nameVal || ('No.' + num), aliases: als, qty: qtyVal, want: wantVal, memo: memoVal, img: tempCardImage || ''
    });
  } else {
    for (var i = 0; i < ser.cards.length; i++) {
      if (ser.cards[i].id === editingCardId) {
        var c = ser.cards[i];
        c.qty = qtyVal; c.want = wantVal; c.name = nameVal; c.memo = memoVal; c.aliases = als;
        if (tempCardImage) c.img = tempCardImage;
        break;
      }
    }
  }
  saveData(); closeModal('modal-card'); renderCards();
}

function deleteCurrentCard() {
  if (!editingCardId) return;
  var ser = getSeriesById(editingCardSeriesId), targetName = 'このカード';
  for (var i = 0; i < ser.cards.length; i++) { if (ser.cards[i].id === editingCardId) { targetName = '「' + (ser.cards[i].name || 'No.' + (i + 1)) + '」'; break; } }
  askConfirm('カードの削除', targetName + 'を削除しますか？', function() {
    ser.cards = ser.cards.filter(function(c) { return c.id !== editingCardId; });
    saveData(); closeModal('modal-card'); renderCards();
  });
}

function webSearchCard() {
  var ser = getSeriesById(editingCardSeriesId || appData.currentSeriesId), name = document.getElementById('edit-card-name').value.trim();
  window.open('https://www.google.com/search?q=' + encodeURIComponent(ser.name + ' ' + name), '_blank');
}
function downloadCardImage() {
  var src = document.getElementById('edit-card-preview').src; if (!src) return;
  var a = document.createElement('a'); a.href = src; a.download = 'card_image.jpg'; a.click();
}

function loadSplitImage(e) {
  var file = e.target.files[0]; if (!file) return;
  var reader = new FileReader();
  reader.onload = function(ev) { var img = new Image(); img.onload = function() { splitLoadedImg = img; drawSplitPreview(); }; img.src = ev.target.result; };
  reader.readAsDataURL(file);
}
function getSplitParams() {
  return {
    cols: Math.max(1, parseInt(document.getElementById('sp-cols').value, 10) || 1),
    rows: Math.max(1, parseInt(document.getElementById('sp-rows').value, 10) || 1),
    left: parseFloat(document.getElementById('sp-left').value) || 0, right: parseFloat(document.getElementById('sp-right').value) || 0,
    top: parseFloat(document.getElementById('sp-top').value) || 0, bottom: parseFloat(document.getElementById('sp-bottom').value) || 0,
    gapX: parseFloat(document.getElementById('sp-gapx').value) || 0, gapY: parseFloat(document.getElementById('sp-gapy').value) || 0
  };
}
function drawSplitPreview() {
  if (!splitLoadedImg) return;
  var canvas = document.getElementById('split-canvas'), scale = Math.min(1, 600 / splitLoadedImg.width);
  canvas.width = Math.round(splitLoadedImg.width * scale); canvas.height = Math.round(splitLoadedImg.height * scale);
  var ctx = canvas.getContext('2d'); ctx.drawImage(splitLoadedImg, 0, 0, canvas.width, canvas.height);
  var p = getSplitParams(), W = canvas.width, H = canvas.height;
  var x0 = W * (p.left / 100), y0 = H * (p.top / 100), availW = W * (1 - (p.left + p.right) / 100), availH = H * (1 - (p.top + p.bottom) / 100);
  var gx = W * (p.gapX / 100), gy = H * (p.gapY / 100), cellW = (availW - gx * (p.cols - 1)) / p.cols, cellH = (availH - gy * (p.rows - 1)) / p.rows;
  ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2;
  for (var r = 0; r < p.rows; r++) for (var c = 0; c < p.cols; c++) ctx.strokeRect(x0 + c * (cellW + gx), y0 + r * (cellH + gy), cellW, cellH);
}
function executeSplit() {
  if (!splitLoadedImg) { alert('先に画像ファイルを選択してください。'); return; }
  var p = getSplitParams(), W = splitLoadedImg.width, H = splitLoadedImg.height;
  var x0 = W * (p.left / 100), y0 = H * (p.top / 100), availW = W * (1 - (p.left + p.right) / 100), availH = H * (1 - (p.top + p.bottom) / 100);
  var gx = W * (p.gapX / 100), gy = H * (p.gapY / 100), cellW = (availW - gx * (p.cols - 1)) / p.cols, cellH = (availH - gy * (p.rows - 1)) / p.rows;
  var cur = getCurrentSeries(), targetW = 240, targetH = Math.max(60, Math.round(targetW * (cellH / cellW)));
  var off = document.createElement('canvas'); off.width = targetW; off.height = targetH;
  var octx = off.getContext('2d');
  for (var r = 0; r < p.rows; r++) {
    for (var c = 0; c < p.cols; c++) {
      octx.clearRect(0, 0, targetW, targetH);
      octx.drawImage(splitLoadedImg, x0 + c * (cellW + gx), y0 + r * (cellH + gy), cellW, cellH, 0, 0, targetW, targetH);
      var num = cur.cards.length + 1;
      cur.cards.push({ id: 'c_' + Date.now() + '_' + r + '_' + c + '_' + Math.floor(Math.random() * 1000), name: 'No.' + num, aliases: [], qty: 0, want: false, memo: '', img: off.toDataURL('image/jpeg', 0.78) });
    }
  }
  saveData(); closeModal('modal-split'); renderCards();
}

function applyBulkNames() {
  var lines = document.getElementById('bulk-text').value.split(/\r?\n/), cur = getCurrentSeries(), idx = 0;
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim(); if (!line) continue;
    if (idx >= cur.cards.length) break;
    var parts = line.split(/[,、]/).map(function(s) { return s.trim(); }).filter(Boolean);
    if (parts.length > 0) { cur.cards[idx].name = parts[0]; cur.cards[idx].aliases = parts.slice(1, 11); }
    idx++;
  }
  saveData(); closeModal('modal-bulk'); renderCards();
}

function openPresetModal() {
  var sel = document.getElementById('apply-preset-select'); sel.innerHTML = '';
  for (var i = 0; i < appData.presets.length; i++) { var opt = document.createElement('option'); opt.value = appData.presets[i].id; opt.textContent = appData.presets[i].name; sel.appendChild(opt); }
  var list = document.getElementById('preset-list-area'); list.innerHTML = '';
  for (var j = 0; j < appData.presets.length; j++) {
    var pr = appData.presets[j], row = document.createElement('div');
    row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:6px 8px;background:#f3f4f6;border-radius:6px;font-size:12px;gap:6px;';
    var titleSpan = document.createElement('span'); titleSpan.style.flex = '1'; titleSpan.textContent = pr.name + ' (' + pr.items.length + '件)'; row.appendChild(titleSpan);
    var editBtn = document.createElement('button'); editBtn.type = 'button'; editBtn.className = 'btn-sm btn-primary'; editBtn.textContent = '編集';
    (function(pid) { editBtn.onclick = function() { openPresetEditModal(pid); }; })(pr.id);
    row.appendChild(editBtn);
    var del = document.createElement('button'); del.type = 'button'; del.className = 'btn-sm btn-danger'; del.textContent = '削除';
    (function(pid, pname) {
      del.onclick = function() {
        askConfirm('プリセットの削除', 'プリセット「' + pname + '」を削除しますか？', function() {
          appData.presets = appData.presets.filter(function(x) { return x.id !== pid; });
          saveData(); openPresetModal();
        });
      };
    })(pr.id, pr.name);
    row.appendChild(del); list.appendChild(row);
  }
  openModal('modal-preset');
}

function openPresetEditModal(pid) {
  var preset = null;
  for (var i = 0; i < appData.presets.length; i++) { if (appData.presets[i].id === pid) { preset = appData.presets[i]; break; } }
  if (!preset) return;
  editingPresetId = pid; document.getElementById('edit-preset-title').value = preset.name;
  tempPresetItems = preset.items.map(function(it) { return { name: it.name || '', aliases: (it.aliases || []).slice(0, 10) }; });
  renderPresetEditItems(); closeModal('modal-preset'); openModal('modal-preset-edit');
}

function renderPresetEditItems() {
  var box = document.getElementById('edit-preset-items'); box.innerHTML = '';
  for (var i = 0; i < tempPresetItems.length; i++) {
    var it = tempPresetItems[i], card = document.createElement('div'); card.className = 'preset-item-card';
    var topRow = document.createElement('div'); topRow.style.cssText = 'display:flex;gap:6px;align-items:center;';
    var numBadge = document.createElement('span'); numBadge.style.cssText = 'font-size:11px;font-weight:700;color:#6b7280;min-width:26px;'; numBadge.textContent = '#' + (i + 1);
    var nameIn = document.createElement('input'); nameIn.type = 'text'; nameIn.placeholder = '正式名称'; nameIn.style.flex = '1'; nameIn.value = it.name;
    (function(idx) { nameIn.oninput = function(e) { tempPresetItems[idx].name = e.target.value; }; })(i);
    var delBtn = document.createElement('button'); delBtn.type = 'button'; delBtn.className = 'btn-sm btn-danger'; delBtn.textContent = '削除';
    (function(idx) {
      delBtn.onclick = function() {
        syncPresetEditInputs();
        var nm = tempPresetItems[idx].name || ('#' + (idx + 1));
        askConfirm('候補の削除', '「' + nm + '」をプリセットから削除しますか？', function() {
          tempPresetItems.splice(idx, 1); renderPresetEditItems();
        });
      };
    })(i);
    topRow.appendChild(numBadge); topRow.appendChild(nameIn); topRow.appendChild(delBtn);
    var aliasIn = document.createElement('input'); aliasIn.type = 'text'; aliasIn.placeholder = '愛称をカンマ区切り（最大10個）'; aliasIn.style.fontSize = '12px'; aliasIn.value = (it.aliases || []).join(', ');
    (function(idx) {
      aliasIn.oninput = function(e) { tempPresetItems[idx].aliases = e.target.value.split(/[,、]/).map(function(s) { return s.trim(); }).filter(Boolean).slice(0, 10); };
    })(i);
    card.appendChild(topRow); card.appendChild(aliasIn); box.appendChild(card);
  }
}

function syncPresetEditInputs() {
  var cards = document.getElementById('edit-preset-items').children;
  for (var i = 0; i < cards.length; i++) {
    if (!tempPresetItems[i]) continue;
    var inputs = cards[i].getElementsByTagName('input');
    if (inputs[0]) tempPresetItems[i].name = inputs[0].value;
    if (inputs[1]) tempPresetItems[i].aliases = inputs[1].value.split(/[,、]/).map(function(s) { return s.trim(); }).filter(Boolean).slice(0, 10);
  }
}
function addPresetItemRow() { syncPresetEditInputs(); tempPresetItems.push({ name: '', aliases: [] }); renderPresetEditItems(); }
function overwritePresetFromSeries() {
  var cur = getCurrentSeries();
  tempPresetItems = cur.cards.map(function(c, idx) { return { name: c.name || ('No.' + (idx + 1)), aliases: (c.aliases || []).slice(0, 10) }; });
  renderPresetEditItems();
}
function savePresetEdit() {
  syncPresetEditInputs();
  var title = document.getElementById('edit-preset-title').value.trim();
  if (!title) { alert('プリセット名を入力してください。'); return; }
  for (var i = 0; i < appData.presets.length; i++) {
    if (appData.presets[i].id === editingPresetId) {
      appData.presets[i].name = title;
      appData.presets[i].items = tempPresetItems.filter(function(it) { return it.name.trim() !== ''; }).map(function(it) { return { name: it.name.trim(), aliases: (it.aliases || []).slice(0, 10) }; });
      break;
    }
  }
  saveData(); closeModal('modal-preset-edit'); openPresetModal();
}
function saveSeriesAsPreset() {
  var pName = document.getElementById('new-preset-name').value.trim(); if (!pName) return;
  var cur = getCurrentSeries(), items = [];
  for (var i = 0; i < cur.cards.length; i++) items.push({ name: cur.cards[i].name || ('No.' + (i + 1)), aliases: (cur.cards[i].aliases || []).slice(0, 10) });
  appData.presets.push({ id: 'p_' + Date.now(), name: pName, items: items });
  document.getElementById('new-preset-name').value = ''; saveData(); openPresetModal();
}
function applyPresetToSeries() {
  var pid = document.getElementById('apply-preset-select').value, preset = null;
  for (var i = 0; i < appData.presets.length; i++) { if (appData.presets[i].id === pid) { preset = appData.presets[i]; break; } }
  if (!preset) return;
  var cur = getCurrentSeries();
  for (var j = 0; j < preset.items.length; j++) {
    if (j >= cur.cards.length) break;
    cur.cards[j].name = preset.items[j].name; cur.cards[j].aliases = (preset.items[j].aliases || []).slice(0, 10);
  }
  saveData(); closeModal('modal-preset'); renderCards();
}
function exportBackup() {
  var blob = new Blob([JSON.stringify(appData)], { type: 'text/plain;charset=utf-8' });
  var url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = 'postcard_backup_' + new Date().toISOString().slice(0, 10) + '.txt';
  a.click(); URL.revokeObjectURL(url);
}
function importBackup(e) {
  var file = e.target.files[0]; if (!file) return;
  var reader = new FileReader();
  reader.onload = function(ev) {
    try {
      var text = String(ev.target.result || '').replace(/^\uFEFF/, '').trim();
      if (!text) { alert('ファイルの中身が空です。'); return; }
      var parsed = JSON.parse(text);
      if (parsed && Array.isArray(parsed.series) && parsed.series.length > 0) {
        appData = parsed;
        if (!Array.isArray(appData.multiSeriesIds)) appData.multiSeriesIds = appData.series.map(function(s) { return s.id; });
        saveData(); closeModal('modal-backup'); renderAll();
        alert('バックアップから復元しました。');
      } else {
        alert('バックアップデータの形式が正しくありません。');
      }
    } catch (err) {
      alert('読み込みエラー: ' + err.message);
    } finally {
      e.target.value = '';
    }
  };
  reader.onerror = function() { alert('ファイルの読み取りに失敗しました。'); };
  reader.readAsText(file, 'UTF-8');
}

loadData();
renderAll();
