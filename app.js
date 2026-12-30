var STORAGE_KEY = 'postcard_manager_data_v4';
var MULTI_ID = '__MULTI__';
var appData = {
  currentSeriesId: 's1', multiSeriesIds: ['s1'], multiCols: null, mode: 'own', locked: false, filter: 'all', sortBy: 'default',
  series: [{ id: 's1', name: 'コナンランド ポストカード 2026', memo: '', keepCount: 2, cols: 3, cards: [] }],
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
var imgAspectCache = {};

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
    if (!appData.sortBy) appData.sortBy = 'default';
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

function getActiveCols() {
  if (isMultiMode()) {
    if (appData.multiCols) return Math.max(2, Math.min(6, Number(appData.multiCols) || 3));
    var selected = appData.series.filter(function(s) { return appData.multiSeriesIds.indexOf(s.id) !== -1; });
    if (selected.length === 0) return 3;
    var minCols = 6;
    for (var i = 0; i < selected.length; i++) {
      var c = Math.max(2, Math.min(6, Number(selected[i].cols) || 3));
      if (c < minCols) minCols = c;
    }
    return minCols;
  }
  var cur = getCurrentSeries();
  return Math.max(2, Math.min(6, Number(cur.cols) || 3));
}

function onColsChange() {
  var sel = document.getElementById('cols-select');
  if (!sel) return;
  var val = Math.max(2, Math.min(6, parseInt(sel.value, 10) || 3));
  if (isMultiMode()) {
    appData.multiCols = val;
  } else {
    getCurrentSeries().cols = val;
  }
  saveData();
  renderCards();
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
  document.getElementById('sort-select').value = appData.sortBy || 'default';
  var colsSel = document.getElementById('cols-select');
  if (colsSel) colsSel.value = String(getActiveCols());
  ['all', 'has', 'miss'].forEach(function(f) {
    document.getElementById('pill-' + f).className = 'pill' + (appData.filter === f ? ' active' : '');
  });
  renderCards();
}

function updateGridAspectFromSamples(items) {
  var grid = document.getElementById('card-grid');
  var imgs = [];
  for (var i = 0; i < items.length; i++) {
    if (items[i].card.img && items[i].card.img.indexOf('data:image/') === 0) {
      imgs.push(items[i].card.img);
    }
  }
  if (imgs.length === 0) {
    grid.style.setProperty('--grid-aspect', '3 / 4');
    grid.style.setProperty('--grid-fit', 'cover');
    grid.style.setProperty('--grid-pos', 'center center');
    return;
  }

  var checkRatios = function(ratios) {
    var hasPortrait = false, hasLandscape = false, sum = 0;
    for (var j = 0; j < ratios.length; j++) {
      var r = ratios[j];
      if (r < 0.92) hasPortrait = true;
      else if (r > 1.08) hasLandscape = true;
      var clamped = Math.max(0.333, Math.min(3.0, r));
      sum += clamped;
    }
    if (hasPortrait && hasLandscape) {
      grid.style.setProperty('--grid-aspect', '1 / 1');
      grid.style.setProperty('--grid-fit', 'contain');
      grid.style.setProperty('--grid-pos', 'top left');
    } else {
      var avg = sum / ratios.length;
      avg = Math.max(0.333, Math.min(3.0, avg));
      grid.style.setProperty('--grid-aspect', avg.toFixed(3) + ' / 1');
      grid.style.setProperty('--grid-fit', 'cover');
      grid.style.setProperty('--grid-pos', 'center center');
    }
  };

  var results = [];
  var pending = 0;
  for (var k = 0; k < imgs.length; k++) {
    var src = imgs[k];
    if (imgAspectCache[src]) {
      results.push(imgAspectCache[src]);
    } else {
      pending++;
      (function(s) {
        var im = new Image();
        im.onload = function() {
          var ratio = (im.width && im.height) ? (im.width / im.height) : 0.75;
          imgAspectCache[s] = ratio;
          results.push(ratio);
          pending--;
          if (pending === 0 && results.length > 0) checkRatios(results);
        };
        im.onerror = function() {
          pending--;
          if (pending === 0 && results.length > 0) checkRatios(results);
        };
        im.src = s;
      })(src);
    }
  }
  if (results.length > 0) checkRatios(results);
}

function renderCards() {
  var grid = document.getElementById('card-grid');
  var activeCols = getActiveCols();
  grid.style.setProperty('--grid-cols', String(activeCols));
  var colsSel = document.getElementById('cols-select');
  if (colsSel) colsSel.value = String(activeCols);
  grid.innerHTML = '';
  var q = document.getElementById('search-input').value.trim().toLowerCase();
  var tradeOnly = document.getElementById('trade-only-filter').checked;
  var multi = isMultiMode();
  var sortEl = document.getElementById('sort-select');
  var sortBy = (sortEl && sortEl.value) ? sortEl.value : (appData.sortBy || 'default');
  appData.sortBy = sortBy;

  var targetSeriesList = multi
    ? appData.series.filter(function(s) { return appData.multiSeriesIds.indexOf(s.id) !== -1; })
    : [getCurrentSeries()];

  var totalTypes = 0, ownedTypes = 0, totalQty = 0;
  var itemsToShow = [];

  for (var sIdx = 0; sIdx < targetSeriesList.length; sIdx++) {
    var ser = targetSeriesList[sIdx];
    var keep = multi ? (parseInt(document.getElementById('keep-count').value, 10) || 0) : ((typeof ser.keepCount === 'number') ? ser.keepCount : 2);
    totalTypes += ser.cards.length;
    for (var k = 0; k < ser.cards.length; k++) {
      var qNum = Number(ser.cards[k].qty) || 0;
      if (qNum > 0) ownedTypes++;
      totalQty += qNum;
    }

    for (var idx = 0; idx < ser.cards.length; idx++) {
      var card = ser.cards[idx];
      var cardQty = Number(card.qty) || 0;
      var surplus = Math.max(0, cardQty - keep);
      if (appData.filter === 'has' && cardQty <= 0) continue;
      if (appData.filter === 'miss' && cardQty > 0) continue;
      if (appData.mode === 'trade' && tradeOnly && surplus <= 0 && !card.want) continue;
      if (q) {
        var hay = [card.name || '', card.memo || '', multi ? ser.name : ''].concat(card.aliases || []).join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) continue;
      }
      itemsToShow.push({ ser: ser, card: card, cardQty: cardQty, origIdx: idx, surplus: surplus, order: itemsToShow.length });
    }
  }

  updateGridAspectFromSamples(itemsToShow);

  if (sortBy !== 'default') {
    itemsToShow.sort(function(a, b) {
      if (sortBy === 'qty_desc') {
        var valA = (appData.mode === 'trade') ? a.surplus : a.cardQty;
        var valB = (appData.mode === 'trade') ? b.surplus : b.cardQty;
        if (valB !== valA) return valB - valA;
        if (b.cardQty !== a.cardQty) return b.cardQty - a.cardQty;
        return a.order - b.order;
      }
      if (sortBy === 'miss_first') {
        var aMiss = (appData.mode === 'trade') ? (a.surplus <= 0 ? 0 : 1) : (a.cardQty <= 0 ? 0 : 1);
        var bMiss = (appData.mode === 'trade') ? (b.surplus <= 0 ? 0 : 1) : (b.cardQty <= 0 ? 0 : 1);
        if (aMiss !== bMiss) return aMiss - bMiss;
        return a.order - b.order;
      }
      if (sortBy === 'name_asc') {
        var na = String(a.card.name || ('No.' + (a.origIdx + 1)));
        var nb = String(b.card.name || ('No.' + (b.origIdx + 1)));
        if (na < nb) return -1;
        if (na > nb) return 1;
        return a.order - b.order;
      }
      return a.order - b.order;
    });
  }

  for (var m = 0; m < itemsToShow.length; m++) {
    var item = itemsToShow[m], ser = item.ser, card = item.card, idx = item.origIdx, surplus = item.surplus, cardQty = item.cardQty;
    var isGray = (appData.mode === 'own') ? (cardQty <= 0) : (surplus <= 0);
    var div = document.createElement('div');
    div.className = 'card' + (isGray ? ' gray' : '') + (card.want ? ' is-want' : '');

    var imgWrap = document.createElement('div'); imgWrap.className = 'card-img-wrap';
    (function(sid, cid) { imgWrap.onclick = function() { openCardModal(sid, cid); }; })(ser.id, card.id);
    var img = document.createElement('img'); img.src = card.img || makePlaceholderImg(idx + 1); imgWrap.appendChild(img);

    var titleOverlay = document.createElement('div');
    titleOverlay.className = 'card-title-overlay';
    var dispName = card.name || ('No.' + (idx + 1));
    titleOverlay.textContent = multi ? ('[' + ser.name.slice(0, 5) + '] ' + dispName) : dispName;
    imgWrap.appendChild(titleOverlay);

    if (appData.mode === 'own') {
      if (cardQty > 0) { var bOwn = document.createElement('span'); bOwn.className = 'badge'; bOwn.textContent = cardQty + '枚'; imgWrap.appendChild(bOwn); }
    } else {
      if (surplus > 0) { var bGive = document.createElement('span'); bGive.className = 'badge give'; bGive.textContent = '譲 ' + surplus; imgWrap.appendChild(bGive); }
      if (card.want) { var bWant = document.createElement('span'); bWant.className = 'badge want'; bWant.textContent = '求'; imgWrap.appendChild(bWant); }
    }

    var ctrls = document.createElement('div'); ctrls.className = 'card-controls';
    var btnMinus = document.createElement('button'); btnMinus.type = 'button'; btnMinus.className = 'qty-btn'; btnMinus.textContent = '－'; btnMinus.disabled = appData.locked || cardQty <= 0;
    (function(sid, cid) { btnMinus.onclick = function() { adjustQty(sid, cid, -1); }; })(ser.id, card.id);
    var valSpan = document.createElement('span'); valSpan.className = 'qty-val'; valSpan.textContent = cardQty;
    var btnPlus = document.createElement('button'); btnPlus.type = 'button'; btnPlus.className = 'qty-btn'; btnPlus.textContent = '＋'; btnPlus.disabled = appData.locked;
    (function(sid, cid) { btnPlus.onclick = function() { adjustQty(sid, cid, 1); }; })(ser.id, card.id);

    ctrls.appendChild(btnMinus);
    ctrls.appendChild(valSpan);
    ctrls.appendChild(btnPlus);
    if (card.memo && card.memo.trim()) {
      var mTag = document.createElement('span');
      mTag.className = 'memo-tag';
      mTag.textContent = '📝';
      mTag.title = card.memo;
      ctrls.appendChild(mTag);
    }

    div.appendChild(imgWrap);
    div.appendChild(ctrls);
    grid.appendChild(div);
  }

  document.getElementById('stats-text').textContent = '全' + totalTypes + '種 / 所持' + ownedTypes + '種 (計' + totalQty + '枚)';

  if (itemsToShow.length === 0) {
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
  for (var i = 0; i < ser.cards.length; i++) { if (ser.cards[i].id === cardId) { ser.cards[i].qty = Math.max(0, (Number(ser.cards[i].qty) || 0) + delta); break; } }
  saveData(); renderCards();
}

function onSeriesChange() {
  appData.currentSeriesId = document.getElementById('series-select').value;
  if (isMultiMode()) appData.multiCols = null;
  saveData(); renderAll();
  if (isMultiMode()) openMultiSeriesModal();
}

function onSortChange() {
  appData.sortBy = document.getElementById('sort-select').value;
  saveData(); renderCards();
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
