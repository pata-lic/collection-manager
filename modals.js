var currentZoomScale = 1.0;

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

function setupCardFormUI(isNew, num, card, ser) {
  tempCardImage = null;
  var prefix = isMultiMode() && ser ? ('[' + ser.name + '] ') : '';
  document.getElementById('card-modal-title').textContent = isNew ? ('新規カード追加 (#' + num + ')') : (prefix + '#' + num + ' 詳細・検索ワード設定');
  document.getElementById('card-img-label').textContent = isNew ? '画像を選択（任意）' : '個別画像の差し替え（任意）';
  document.getElementById('card-save-btn').textContent = isNew ? '追加する' : '保存';
  document.getElementById('card-delete-area').style.display = isNew ? 'none' : 'block';
  document.getElementById('edit-card-preview').src = (card && card.img) ? card.img : makePlaceholderImg(num);
  document.getElementById('edit-card-qty').value = card ? card.qty : 0;
  document.getElementById('edit-card-want').checked = !!(card && card.want);
  document.getElementById('edit-card-name').value = (card && card.name) ? card.name : '';
  document.getElementById('edit-card-memo').value = (card && card.memo) ? card.memo : '';
  document.getElementById('edit-card-file').value = '';

  var posSel = document.getElementById('edit-card-pos');
  posSel.innerHTML = '';
  var totalSlots = isNew ? (ser.cards.length + 1) : ser.cards.length;
  for (var idx = 0; idx < totalSlots; idx++) {
    var optPos = document.createElement('option');
    optPos.value = idx;
    var labelName = '';
    if (!isNew && ser.cards[idx] && idx !== (num - 1)) {
      labelName = ' (' + (ser.cards[idx].name || ('No.' + (idx + 1))).slice(0, 8) + 'の位置)';
    } else if (isNew && idx === totalSlots - 1) {
      labelName = ' (末尾)';
    }
    optPos.textContent = '#' + (idx + 1) + labelName;
    if (idx === num - 1) optPos.selected = true;
    posSel.appendChild(optPos);
  }

  var aliasBox = document.getElementById('alias-inputs'); aliasBox.innerHTML = '';
  for (var a = 0; a < 10; a++) {
    var inp = document.createElement('input'); inp.type = 'text'; inp.id = 'alias-in-' + a; inp.placeholder = '検索ワード' + (a + 1);
    inp.value = (card && card.aliases && card.aliases[a]) ? card.aliases[a] : ''; aliasBox.appendChild(inp);
  }
  var pSel = document.getElementById('card-preset-select'); pSel.innerHTML = '';
  if (!Array.isArray(appData.presets)) appData.presets = [];
  for (var p = 0; p < appData.presets.length; p++) {
    var opt = document.createElement('option'); opt.value = appData.presets[p].id; opt.textContent = appData.presets[p].name; pSel.appendChild(opt);
  }
  renderPresetChips(); openModal('modal-card');
}

function addCurrentCardToPreset() {
  var pId = document.getElementById('card-preset-select').value;
  var nameVal = document.getElementById('edit-card-name').value.trim();
  if (!nameVal) { alert('プリセットに追加する「表示名」を入力してください。'); return; }
  var als = [];
  for (var a = 0; a < 10; a++) {
    var el = document.getElementById('alias-in-' + a);
    if (el) {
      var v = el.value.trim();
      if (v) als.push(v);
    }
  }
  if (!Array.isArray(appData.presets) || appData.presets.length === 0) {
    appData.presets = [{ id: 'p_' + Date.now(), name: 'マイプリセット', items: [] }];
    pId = appData.presets[0].id;
  }
  var preset = null;
  for (var i = 0; i < appData.presets.length; i++) {
    if (appData.presets[i].id === pId) { preset = appData.presets[i]; break; }
  }
  if (!preset) preset = appData.presets[0];

  var existingIdx = -1;
  for (var j = 0; j < preset.items.length; j++) {
    if (preset.items[j].name === nameVal) { existingIdx = j; break; }
  }
  if (existingIdx !== -1) {
    preset.items[existingIdx].aliases = als;
    saveData(); renderPresetChips();
    alert('プリセット「' + preset.name + '」の「' + nameVal + '」の検索ワードを更新しました。');
  } else {
    preset.items.push({ name: nameVal, aliases: als });
    saveData(); renderPresetChips();
    alert('プリセット「' + preset.name + '」に「' + nameVal + '」を追加しました。');
  }
}

function showZoomWithSrc(src, initialScale) {
  var zImg = document.getElementById('zoom-image');
  zImg.onload = function() {
    currentZoomScale = initialScale || 1.0;
    applyZoomScale();
  };
  zImg.src = src;
  openModal('modal-zoom');
}

function applyZoomScale() {
  var zImg = document.getElementById('zoom-image');
  var box = document.getElementById('zoom-scroll-area');
  if (!zImg || !zImg.naturalWidth) return;
  var fitW = Math.max(200, (box.clientWidth || window.innerWidth * 0.9) - 8);
  var targetW = Math.round(fitW * currentZoomScale);
  zImg.style.width = targetW + 'px';
  zImg.style.height = 'auto';
  document.getElementById('zoom-scale-label').textContent = Math.round(currentZoomScale * 100) + '%';
}

function changeZoomScale(delta) {
  currentZoomScale = Math.max(0.5, Math.min(5.0, currentZoomScale + delta));
  applyZoomScale();
}

function resetZoomScale() {
  currentZoomScale = 1.0;
  applyZoomScale();
}

function openImageZoom() {
  var src = document.getElementById('edit-card-preview').src;
  if (!src) return;
  showZoomWithSrc(src, 1.0);
}

function openSplitZoom() {
  if (!splitLoadedImg) { alert('先に一覧画像を選択してください。'); return; }
  var canvas = document.getElementById('split-canvas');
  try {
    showZoomWithSrc(canvas.toDataURL('image/png'), 2.0);
  } catch (e) {
    alert('拡大プレビューの生成に失敗しました: ' + e.message);
  }
}

function openAddSingleCardModal() {
  var cur = getCurrentSeries();
  editingCardId = null; editingCardSeriesId = cur.id;
  setupCardFormUI(true, cur.cards.length + 1, null, cur);
}

function openCardModal(seriesId, cardId) {
  var ser = getSeriesById(seriesId), card = null, index = 0;
  for (var i = 0; i < ser.cards.length; i++) { if (ser.cards[i].id === cardId) { card = ser.cards[i]; index = i; break; } }
  if (!card) return;
  editingCardId = cardId; editingCardSeriesId = seriesId;
  setupCardFormUI(false, index + 1, card, ser);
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
  var targetPos = parseInt(document.getElementById('edit-card-pos').value, 10);
  var als = [];
  for (var a = 0; a < 10; a++) { var val = document.getElementById('alias-in-' + a).value.trim(); if (val) als.push(val); }

  if (editingCardId === null) {
    var num = ser.cards.length + 1;
    var newCard = {
      id: 'c_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      name: nameVal || ('No.' + num), aliases: als, qty: qtyVal, want: wantVal, memo: memoVal, img: tempCardImage || ''
    };
    var insertIdx = isNaN(targetPos) ? ser.cards.length : Math.max(0, Math.min(ser.cards.length, targetPos));
    ser.cards.splice(insertIdx, 0, newCard);
  } else {
    var curIdx = -1;
    for (var i = 0; i < ser.cards.length; i++) {
      if (ser.cards[i].id === editingCardId) { curIdx = i; break; }
    }
    if (curIdx !== -1) {
      var c = ser.cards[curIdx];
      c.qty = qtyVal; c.want = wantVal; c.name = nameVal; c.memo = memoVal; c.aliases = als;
      if (tempCardImage) c.img = tempCardImage;
      if (!isNaN(targetPos) && targetPos !== curIdx) {
        ser.cards.splice(curIdx, 1);
        var moveIdx = Math.max(0, Math.min(ser.cards.length, targetPos));
        ser.cards.splice(moveIdx, 0, c);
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

function toggleSplitStartRow() {
  var radios = document.getElementsByName('split-mode');
  var isReplace = false;
  for (var i = 0; i < radios.length; i++) {
    if (radios[i].checked && radios[i].value === 'replace') isReplace = true;
  }
  document.getElementById('split-start-row').style.display = isReplace ? 'flex' : 'none';
  document.getElementById('split-exec-btn').textContent = isReplace ? '分割して差し替え' : '分割して追加';
}

function loadSplitImage(e) {
  var file = e.target.files[0]; if (!file) return;
  var reader = new FileReader();
  reader.onload = function(ev) {
    var img = new Image();
    img.onload = function() {
      splitLoadedImg = img;
      document.getElementById('split-img-size').textContent = '原本: ' + img.width + ' × ' + img.height + ' px';
      document.getElementById('split-zoom-hint').style.display = 'block';
      drawSplitPreview();
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}
function getSplitParams() {
  return {
    cols: Math.max(1, parseInt(document.getElementById('sp-cols').value, 10) || 1),
    rows: Math.max(1, parseInt(document.getElementById('sp-rows').value, 10) || 1),
    left: Math.max(0, parseFloat(document.getElementById('sp-left').value) || 0),
    right: Math.max(0, parseFloat(document.getElementById('sp-right').value) || 0),
    top: Math.max(0, parseFloat(document.getElementById('sp-top').value) || 0),
    bottom: Math.max(0, parseFloat(document.getElementById('sp-bottom').value) || 0),
    gapX: Math.max(0, parseFloat(document.getElementById('sp-gapx').value) || 0),
    gapY: Math.max(0, parseFloat(document.getElementById('sp-gapy').value) || 0)
  };
}
function drawSplitPreview() {
  if (!splitLoadedImg) return;
  var canvas = document.getElementById('split-canvas');
  var maxPreviewW = 1400;
  var scale = Math.min(1, maxPreviewW / splitLoadedImg.width);
  canvas.width = Math.round(splitLoadedImg.width * scale);
  canvas.height = Math.round(splitLoadedImg.height * scale);
  var ctx = canvas.getContext('2d');
  ctx.drawImage(splitLoadedImg, 0, 0, canvas.width, canvas.height);

  var p = getSplitParams();
  var origW = splitLoadedImg.width;
  var origH = splitLoadedImg.height;
  var availOrigW = origW - p.left - p.right;
  var availOrigH = origH - p.top - p.bottom;
  var cellOrigW = (availOrigW - p.gapX * (p.cols - 1)) / p.cols;
  var cellOrigH = (availOrigH - p.gapY * (p.rows - 1)) / p.rows;
  if (cellOrigW <= 0 || cellOrigH <= 0) return;

  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = Math.max(2, Math.round(2 * scale));
  for (var r = 0; r < p.rows; r++) {
    for (var c = 0; c < p.cols; c++) {
      var rx = (p.left + c * (cellOrigW + p.gapX)) * scale;
      var ry = (p.top + r * (cellOrigH + p.gapY)) * scale;
      ctx.strokeRect(rx, ry, cellOrigW * scale, cellOrigH * scale);
    }
  }
}
function executeSplit() {
  if (!splitLoadedImg) { alert('先に画像ファイルを選択してください。'); return; }
  var p = getSplitParams(), W = splitLoadedImg.width, H = splitLoadedImg.height;
  var availW = W - p.left - p.right, availH = H - p.top - p.bottom;
  var cellW = (availW - p.gapX * (p.cols - 1)) / p.cols, cellH = (availH - p.gapY * (p.rows - 1)) / p.rows;
  if (cellW <= 1 || cellH <= 1) { alert('余白やスキマのピクセル数が原本サイズを超えています。数値を小さくしてください。'); return; }

  var radios = document.getElementsByName('split-mode');
  var isReplace = false;
  for (var i = 0; i < radios.length; i++) {
    if (radios[i].checked && radios[i].value === 'replace') isReplace = true;
  }
  var startIdx = Math.max(0, (parseInt(document.getElementById('sp-start-no').value, 10) || 1) - 1);

  var cur = getCurrentSeries(), targetW = 240, targetH = Math.max(60, Math.round(targetW * (cellH / cellW)));
  var off = document.createElement('canvas'); off.width = targetW; off.height = targetH;
  var octx = off.getContext('2d');
  var slotIdx = startIdx;

  for (var r = 0; r < p.rows; r++) {
    for (var c = 0; c < p.cols; c++) {
      octx.clearRect(0, 0, targetW, targetH);
      octx.drawImage(splitLoadedImg, p.left + c * (cellW + p.gapX), p.top + r * (cellH + p.gapY), cellW, cellH, 0, 0, targetW, targetH);
      var dataUrl = off.toDataURL('image/jpeg', 0.78);
      if (isReplace && slotIdx < cur.cards.length) {
        cur.cards[slotIdx].img = dataUrl;
        slotIdx++;
      } else {
        var num = cur.cards.length + 1;
        cur.cards.push({ id: 'c_' + Date.now() + '_' + r + '_' + c + '_' + Math.floor(Math.random() * 1000), name: 'No.' + num, aliases: [], qty: 0, want: false, memo: '', img: dataUrl });
        if (isReplace) slotIdx++;
      }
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
  if (!Array.isArray(appData.presets)) appData.presets = [];
  var list = document.getElementById('preset-list-area');
  if (list) {
    list.innerHTML = '';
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
    var nameIn = document.createElement('input'); nameIn.type = 'text'; nameIn.placeholder = '表示名'; nameIn.style.flex = '1'; nameIn.value = it.name;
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
    var aliasIn = document.createElement('input'); aliasIn.type = 'text'; aliasIn.placeholder = '検索ワードをカンマ区切り（最大10個）'; aliasIn.style.fontSize = '12px'; aliasIn.value = (it.aliases || []).join(', ');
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
