var snsGeneratedDataUrl = '';

function getSnsItemsAndMeta() {
  var multi = isMultiMode();
  var targetSeriesList = multi
    ? appData.series.filter(function(s) { return appData.multiSeriesIds.indexOf(s.id) !== -1; })
    : [getCurrentSeries()];
  var onlyTargetEl = document.getElementById('sns-only-target');
  var onlyTarget = onlyTargetEl ? onlyTargetEl.checked : false;
  var items = [];
  for (var sIdx = 0; sIdx < targetSeriesList.length; sIdx++) {
    var ser = targetSeriesList[sIdx];
    var keep = multi ? (parseInt(document.getElementById('keep-count').value, 10) || 0) : ((typeof ser.keepCount === 'number') ? ser.keepCount : 2);
    for (var i = 0; i < ser.cards.length; i++) {
      var c = ser.cards[i];
      var qty = Number(c.qty) || 0;
      var surplus = Math.max(0, qty - keep);
      var isWant = !!c.want;
      if (onlyTarget && surplus <= 0 && !isWant) continue;
      items.push({
        serName: ser.name,
        name: c.name || ('No.' + (i + 1)),
        img: c.img || '',
        qty: qty,
        surplus: surplus,
        want: isWant,
        idx: i
      });
    }
  }
  var title = multi
    ? (targetSeriesList.map(function(s) { return s.name; }).join(' / ') || '複数シリーズ')
    : getCurrentSeries().name;
  return { items: items, title: title, multi: multi };
}

function openSnsModal() {
  var idInput = document.getElementById('sns-user-id');
  var posSel = document.getElementById('sns-id-pos');
  if (idInput) idInput.value = appData.snsUserId || '';
  if (posSel) posSel.value = appData.snsIdPos || 'header';
  var onlyChk = document.getElementById('sns-only-target');
  if (onlyChk) onlyChk.checked = document.getElementById('trade-only-filter').checked;
  document.getElementById('sns-copy-msg').textContent = '';
  buildSnsPostText();
  openModal('modal-sns');
  generateSnsImage();
}

function onSnsOptionChange() {
  appData.snsUserId = document.getElementById('sns-user-id').value;
  appData.snsIdPos = document.getElementById('sns-id-pos').value;
  saveData();
  generateSnsImage();
}

function buildSnsPostText() {
  var meta = getSnsItemsAndMeta();
  var gives = [], wants = [];
  for (var i = 0; i < meta.items.length; i++) {
    var it = meta.items[i];
    var label = meta.multi ? ('[' + it.serName + ']' + it.name) : it.name;
    if (it.want) {
      wants.push(label);
    } else if (it.surplus > 0) {
      gives.push(label + (it.surplus > 1 ? ('×' + it.surplus) : ''));
    }
  }
  var lines = ['【交換募集】' + meta.title, ''];
  lines.push('【譲】' + (gives.length > 0 ? gives.join('、') : '画像参照'));
  lines.push('【求】' + (wants.length > 0 ? wants.join('、') : '同種（画像参照）'));
  lines.push('');
  lines.push('検索からもお気軽にお声がけください！');
  document.getElementById('sns-post-text').value = lines.join('\n');
}

function copySnsText() {
  var ta = document.getElementById('sns-post-text');
  var msgEl = document.getElementById('sns-copy-msg');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(ta.value).then(function() {
      msgEl.textContent = 'コピーしました！';
    }).catch(function() {
      ta.select(); document.execCommand('copy');
      msgEl.textContent = 'コピーしました！';
    });
  } else {
    ta.select(); document.execCommand('copy');
    msgEl.textContent = 'コピーしました！';
  }
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function generateSnsImage() {
  var meta = getSnsItemsAndMeta();
  var items = meta.items;
  var userId = (document.getElementById('sns-user-id').value || '').trim();
  var idPos = document.getElementById('sns-id-pos').value || 'header';
  var previewImg = document.getElementById('sns-preview-img');

  if (items.length === 0) {
    var ec = document.createElement('canvas'); ec.width = 600; ec.height = 180;
    var ectx = ec.getContext('2d'); ectx.fillStyle = '#ffffff'; ectx.fillRect(0, 0, 600, 180);
    ectx.fillStyle = '#6b7280'; ectx.font = 'bold 20px sans-serif'; ectx.textAlign = 'center';
    ectx.fillText('表示対象のカードがありません', 300, 95);
    snsGeneratedDataUrl = ec.toDataURL('image/png');
    previewImg.src = snsGeneratedDataUrl;
    return;
  }

  var loadedImgs = new Array(items.length);
  var remain = items.length;
  var finishRender = function() {
    var cols = getActiveCols();
    if (items.length < cols) cols = Math.max(1, items.length);
    var rows = Math.ceil(items.length / cols);

    var hasP = false, hasL = false, ratioSum = 0, validCnt = 0;
    for (var j = 0; j < loadedImgs.length; j++) {
      var im = loadedImgs[j];
      if (im && im.width && im.height) {
        var r = im.width / im.height;
        if (r < 0.92) hasP = true;
        else if (r > 1.08) hasL = true;
        ratioSum += Math.max(0.333, Math.min(3.0, r));
        validCnt++;
      }
    }
    var mixed = (hasP && hasL);
    var aspect = mixed ? 1.0 : (validCnt > 0 ? Math.max(0.333, Math.min(3.0, ratioSum / validCnt)) : 0.75);

    var pad = 24, gap = 12, headerH = 84, footerH = (userId && idPos === 'bottom') ? 44 : 24;
    var canvasW = 1080;
    var cellW = Math.floor((canvasW - pad * 2 - gap * (cols - 1)) / cols);
    var cellH = Math.round(cellW / aspect);
    var canvasH = headerH + rows * cellH + (rows - 1) * gap + footerH;

    var canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasW, canvasH);

    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'left';
    var headTitle = meta.title.length > 26 ? (meta.title.slice(0, 26) + '...') : meta.title;
    ctx.fillText(headTitle, pad, 46);

    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = '#16a34a';
    ctx.fillText('■ 譲（余剰枚数）', pad, 74);
    ctx.fillStyle = '#ea580c';
    ctx.fillText('■ 求（欲しい）', pad + 190, 74);

    if (userId && (idPos === 'header' || idPos === 'watermark')) {
      ctx.save();
      ctx.fillStyle = '#2563eb';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('ID: ' + userId, canvasW - pad, 46);
      ctx.restore();
    }

    for (var idx = 0; idx < items.length; idx++) {
      var it = items[idx];
      var rIdx = Math.floor(idx / cols);
      var cIdx = idx % cols;
      var x = pad + cIdx * (cellW + gap);
      var y = headerH + rIdx * (cellH + gap);
      var isGray = (!it.want && it.surplus <= 0);

      ctx.save();
      drawRoundedRect(ctx, x, y, cellW, cellH, 10);
      ctx.clip();

      ctx.fillStyle = '#f9fafb';
      ctx.fillRect(x, y, cellW, cellH);

      var imObj = loadedImgs[idx];
      if (imObj && imObj.width && imObj.height) {
        if (isGray) ctx.filter = 'grayscale(100%) opacity(42%)';
        if (mixed) {
          var s = Math.min(cellW / imObj.width, cellH / imObj.height);
          var dw = imObj.width * s, dh = imObj.height * s;
          ctx.drawImage(imObj, x, y, dw, dh);
        } else {
          var sc = Math.max(cellW / imObj.width, cellH / imObj.height);
          var sw = cellW / sc, sh = cellH / sc;
          var sx = (imObj.width - sw) / 2, sy = (imObj.height - sh) / 2;
          ctx.drawImage(imObj, sx, sy, sw, sh, x, y, cellW, cellH);
        }
        ctx.filter = 'none';
      }

      var gradH = Math.max(28, Math.round(cellH * 0.24));
      var grad = ctx.createLinearGradient(0, y + cellH - gradH, 0, y + cellH);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.82)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y + cellH - gradH, cellW, gradH);

      ctx.fillStyle = '#ffffff';
      var nameFont = Math.max(13, Math.min(20, Math.round(cellW * 0.11)));
      ctx.font = 'bold ' + nameFont + 'px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(it.name, x + 8, y + cellH - 8, cellW - 16);

      if (!it.want && it.surplus > 0) {
        var bw = Math.max(54, Math.round(cellW * 0.36)), bh = Math.max(24, Math.round(cellW * 0.15));
        ctx.fillStyle = '#16a34a';
        drawRoundedRect(ctx, x + cellW - bw - 6, y + 6, bw, bh, bh / 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold ' + Math.round(bh * 0.62) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('譲 ' + it.surplus, x + cellW - bw / 2 - 6, y + 6 + bh * 0.72);
      }

      if (it.want) {
        var ww = Math.max(36, Math.round(cellW * 0.24)), wh = Math.max(24, Math.round(cellW * 0.15));
        ctx.fillStyle = '#ea580c';
        drawRoundedRect(ctx, x + 6, y + 6, ww, wh, wh / 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold ' + Math.round(wh * 0.62) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('求', x + 6 + ww / 2, y + 6 + wh * 0.72);
      }

      ctx.restore();

      ctx.strokeStyle = it.want ? '#ea580c' : '#d1d5db';
      ctx.lineWidth = it.want ? 4 : 1.5;
      drawRoundedRect(ctx, x, y, cellW, cellH, 10);
      ctx.stroke();
    }

    if (userId && idPos === 'watermark') {
      ctx.save();
      ctx.translate(canvasW / 2, canvasH / 2);
      ctx.rotate(-22 * Math.PI / 180);
      ctx.fillStyle = 'rgba(37, 99, 235, 0.22)';
      ctx.font = 'bold 54px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(userId, 0, 0);
      ctx.restore();
    }

    if (userId && idPos === 'bottom') {
      ctx.save();
      ctx.fillStyle = '#374151';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('Created by ' + userId, canvasW - pad, canvasH - 14);
      ctx.restore();
    }

    snsGeneratedDataUrl = canvas.toDataURL('image/png');
    previewImg.src = snsGeneratedDataUrl;
  };

  for (var i = 0; i < items.length; i++) {
    (function(index, item) {
      var im = new Image();
      im.onload = function() { loadedImgs[index] = im; remain--; if (remain === 0) finishRender(); };
      im.onerror = function() { loadedImgs[index] = null; remain--; if (remain === 0) finishRender(); };
      im.src = item.img || makePlaceholderImg(item.idx + 1);
    })(i, items[i]);
  }
}

function downloadSnsImage() {
  if (!snsGeneratedDataUrl) return;
  var a = document.createElement('a');
  a.href = snsGeneratedDataUrl;
  a.download = 'trade_list_' + new Date().toISOString().slice(0, 10) + '.png';
  a.click();
}
