// ===================================================================
// ===================== PACKING CHECK (Studio) ======================
// ===================================================================
// Before an order can move to Shipped, every item on its invoice must be ticked as packed.
// The list is built from the same lines the invoice prints: each product, or each of its
// sub-items when it has them, with the quantity. Ticks are saved on the order
// (order.packCheck.items = { lineKey: qtyTicked }), so a half-packed order keeps its ticks.
// A tick only counts while the quantity still matches: if a line's quantity is edited after
// it was ticked, that line has to be checked again.
(function(){
  if(window.TT_STOCK_MODE) return;

  function esc(s){ return typeof escapeHtml === 'function' ? escapeHtml(s == null ? '' : String(s)) : String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function today(){ return typeof isoLocal === 'function' ? isoLocal() : new Date().toISOString().slice(0, 10); }
  function save(){ if(typeof scheduleSave === 'function') scheduleSave(); }

  // The physical lines on the invoice, in invoice order.
  function lines(order){
    const out = [];
    (order.products || []).forEach(function(p, pi){
      const name = String(p.name || '').trim() || 'Item';
      const base = String(p.id || ('p' + pi));
      const subs = (p.subItems || []).filter(function(si){ return (+si.qty || 0) > 0; });
      if(subs.length){
        subs.forEach(function(si, i){
          out.push({ key: base + ':' + i, name: name, detail: String(si.desc || '').trim(), color: p.color || '', qty: +si.qty || 0 });
        });
      } else if((+p.qty || 0) > 0){
        out.push({ key: base, name: name, detail: '', color: p.color || '', qty: +p.qty || 0 });
      }
    });
    return out;
  }
  function ticks(order){
    if(!order.packCheck || typeof order.packCheck !== 'object') order.packCheck = { items: {} };
    if(!order.packCheck.items || typeof order.packCheck.items !== 'object') order.packCheck.items = {};
    return order.packCheck.items;
  }
  function isTicked(order, l){ const t = (order.packCheck && order.packCheck.items) || {}; return +t[l.key] === l.qty; }
  function status(order){
    const ls = lines(order);
    const done = ls.filter(function(l){ return isTicked(order, l); }).length;
    return { lines: ls, done: done, total: ls.length, complete: ls.length > 0 && done === ls.length };
  }

  // ---------- modal ----------
  const css = document.createElement('style');
  css.textContent =
    '#ttPack{position:fixed;inset:0;z-index:9000;background:rgba(10,20,35,.55);display:none;align-items:flex-start;justify-content:center;padding:4vh 12px;overflow:auto}' +
    '#ttPack.on{display:flex}' +
    '#ttPack .pk{background:var(--bg,#fff);color:var(--text,#1a1a1a);width:min(560px,100%);border-radius:12px;box-shadow:0 20px 60px rgba(0,0,0,.3);overflow:hidden}' +
    '#ttPack .pk-h{padding:16px 18px 10px;border-bottom:1px solid rgba(128,128,128,.25)}' +
    '#ttPack .pk-h b{font-size:18px;display:block}' +
    '#ttPack .pk-h span{font-size:13px;opacity:.7}' +
    '#ttPack .pk-bar{height:6px;background:rgba(128,128,128,.2);border-radius:99px;margin-top:10px;overflow:hidden}' +
    '#ttPack .pk-bar i{display:block;height:100%;background:#00874F;transition:width .2s}' +
    '#ttPack .pk-list{max-height:55vh;overflow:auto;padding:6px 8px}' +
    '#ttPack label.pk-row{display:flex;align-items:center;gap:12px;padding:10px;border-radius:8px;cursor:pointer;min-height:44px}' +
    '#ttPack label.pk-row:hover{background:rgba(128,128,128,.08)}' +
    '#ttPack label.pk-row input{width:22px;height:22px;flex:none;accent-color:#00874F}' +
    '#ttPack .pk-nm{flex:1;min-width:0;font-size:15px}' +
    '#ttPack .pk-nm small{display:block;opacity:.65;font-size:12px}' +
    '#ttPack .pk-q{font-weight:700;font-size:16px;white-space:nowrap}' +
    '#ttPack label.pk-row.ok .pk-nm{text-decoration:line-through;opacity:.6}' +
    '#ttPack .pk-f{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;padding:12px 18px;border-top:1px solid rgba(128,128,128,.25)}' +
    '#ttPack .pk-f button{height:42px;padding:0 16px;border-radius:8px;border:1px solid rgba(128,128,128,.35);background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer}' +
    '#ttPack .pk-f button.go{background:#00874F;border-color:#00874F;color:#fff}' +
    '#ttPack .pk-f button.go:disabled{opacity:.4;cursor:not-allowed}' +
    '#ttPack .pk-note{font-size:13px;opacity:.75;padding:4px 18px 0}' +
    '#ttPack .pk-empty{padding:18px;font-size:14px}';
  document.head.appendChild(css);
  const wrap = document.createElement('div');
  wrap.id = 'ttPack';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  document.body.appendChild(wrap);

  let cur = null; // { order, onPass }
  function draw(){
    if(!cur) return;
    const o = cur.order, s = status(o);
    const pct = s.total ? Math.round(100 * s.done / s.total) : 0;
    wrap.innerHTML = '<div class="pk">' +
      '<div class="pk-h"><b>Packing check · ' + esc(o.displayId || '') + '</b>' +
      '<span>' + esc(o.clientName || o.name || '') + (o.invoiceNumber ? ' · ' + esc(o.invoiceNumber) : '') + ' — tick each item as it goes in the box.</span>' +
      '<div class="pk-bar"><i style="width:' + pct + '%"></i></div></div>' +
      (s.total ? '<div class="pk-list">' + s.lines.map(function(l){
        const on = isTicked(o, l);
        return '<label class="pk-row' + (on ? ' ok' : '') + '"><input type="checkbox" data-pk="' + esc(l.key) + '"' + (on ? ' checked' : '') + '>' +
          '<span class="pk-nm">' + esc(l.name) + (l.detail || l.color ? '<small>' + esc([l.detail, l.color].filter(Boolean).join(' · ')) + '</small>' : '') + '</span>' +
          '<span class="pk-q">× ' + l.qty + '</span></label>';
      }).join('') + '</div>' : '<div class="pk-empty">This order has no items with a quantity, so there is nothing to pack. Add its items first.</div>') +
      (cur.onPass && !s.complete ? '<div class="pk-note">' + (s.total - s.done) + ' of ' + s.total + ' still to tick before it can ship.</div>' : '') +
      '<div class="pk-f"><button type="button" data-pkx>' + (cur.onPass ? 'Not yet' : 'Close') + '</button>' +
      (cur.onPass ? '<button type="button" class="go" data-pkgo' + (s.complete ? '' : ' disabled') + '>All packed · mark shipped</button>' : '') +
      '</div></div>';
  }
  function close(){ wrap.classList.remove('on'); wrap.innerHTML = ''; cur = null; }
  function open(order, onPass){ cur = { order: order, onPass: onPass || null }; draw(); wrap.classList.add('on'); const f = wrap.querySelector('input,button'); if(f) f.focus(); }

  wrap.addEventListener('change', function(e){
    const cb = e.target.closest('[data-pk]'); if(!cb || !cur) return;
    const o = cur.order, key = cb.getAttribute('data-pk'), l = lines(o).find(function(x){ return x.key === key; }); if(!l) return;
    const t = ticks(o);
    if(cb.checked) t[key] = l.qty; else delete t[key];
    const s = status(o);
    o.packCheck.done = s.complete ? (o.packCheck.done || today()) : '';
    save(); draw();
    const again = wrap.querySelector('[data-pk="' + key.replace(/"/g, '\\"') + '"]'); if(again) again.focus();
  });
  wrap.addEventListener('click', function(e){
    if(e.target === wrap || e.target.closest('[data-pkx]')){ close(); return; }
    if(e.target.closest('[data-pkgo]') && cur && status(cur.order).complete){
      const fn = cur.onPass; close(); if(fn) fn();
    }
  });
  document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && wrap.classList.contains('on')) close(); });

  // ---------- public ----------
  window.ttPackStatus = status;
  // True when the order may ship now: already shipped or delivered, or every invoice line ticked.
  // Otherwise opens the checklist and returns false; onPass runs once everything is ticked
  // and "All packed · mark shipped" is pressed.
  window.ttPackGate = function(order, onPass){
    if(!order) return true;
    if(order.shippedDate || order.status === 'delivered' || order.status === 'returned') return true;
    if(status(order).complete) return true;
    open(order, onPass);
    return false;
  };
  window.ttOpenPackCheck = function(orderId){
    const o = (state.orders || []).find(function(x){ return x.id === orderId; });
    if(o) open(o, null);
  };
})();
