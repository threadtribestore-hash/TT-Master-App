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

  const COURIERS = ['Delhivery', 'Blue Dart', 'DTDC', 'Shiprocket', 'India Post', 'Ekart', 'Xpressbees', 'Ecom Express', 'Shadowfax', 'Professional Couriers', 'Porter', 'Own delivery'];
  function hasTracking(order){ return !!String(order.trackingNo || '').trim() || !!order.noTracking; }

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
    '#ttPack .pk-empty{padding:18px;font-size:14px}' +
    '#ttPack .pk-fields{padding:14px 18px;display:grid;gap:12px}' +
    '#ttPack .pk-fields label{display:block;font-size:13px;opacity:.8}' +
    '#ttPack .pk-fields input{display:block;width:100%;box-sizing:border-box;margin-top:4px;height:44px;padding:0 12px;border:1px solid rgba(128,128,128,.4);border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:16px}' +
    '#ttPack .pk-fields label.pk-own{display:flex;align-items:center;gap:10px;font-size:14px;opacity:1;min-height:40px;cursor:pointer}' +
    '#ttPack .pk-fields label.pk-own input{width:20px;height:20px;flex:none;margin:0;padding:0;accent-color:#00874F}' +
    '#ttPack .pk-err{color:#c8321f;font-size:13px;min-height:1em}';
  document.head.appendChild(css);
  const wrap = document.createElement('div');
  wrap.id = 'ttPack';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  document.body.appendChild(wrap);

  let cur = null; // { order, onPass, step: 'pack' | 'track' }
  function drawTrack(){
    const o = cur.order, own = /own delivery/i.test(o.courier || '') || !!o.noTracking;
    wrap.innerHTML = '<div class="pk">' +
      '<div class="pk-h"><b>Tracking · ' + esc(o.displayId || '') + '</b><span>' + esc(o.clientName || o.name || '') + ' — add the courier and tracking ID before it is marked shipped.</span></div>' +
      '<datalist id="pkCouriers">' + COURIERS.map(function(c){ return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>' +
      '<div class="pk-fields">' +
      '<label>Courier<input id="pkCourier" list="pkCouriers" autocomplete="off" value="' + esc(o.courier || '') + '" placeholder="e.g. Delhivery"></label>' +
      '<label>Tracking ID / AWB<input id="pkAwb" autocomplete="off" value="' + esc(o.trackingNo || '') + '"' + (own ? ' disabled' : '') + '></label>' +
      '<label>Tracking link (optional)<input id="pkUrl" type="url" inputmode="url" autocomplete="off" value="' + esc(o.trackingUrl || '') + '" placeholder="https://"' + (own ? ' disabled' : '') + '></label>' +
      '<label class="pk-own"><input type="checkbox" id="pkOwn"' + (own ? ' checked' : '') + '>Hand delivery / no tracking ID</label>' +
      '<div class="pk-err" id="pkErr"></div></div>' +
      '<div class="pk-f"><button type="button" data-pkx>Not yet</button><button type="button" class="go" data-pktrack>Save · mark shipped</button></div></div>';
    const f = wrap.querySelector(own ? '#pkCourier' : '#pkAwb'); if(f) f.focus();
  }
  function draw(){
    if(!cur) return;
    if(cur.step === 'track'){ drawTrack(); return; }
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
  function open(order, onPass, step){ cur = { order: order, onPass: onPass || null, step: step || 'pack' }; draw(); wrap.classList.add('on'); if(cur.step === 'pack'){ const f = wrap.querySelector('input,button'); if(f) f.focus(); } }

  wrap.addEventListener('change', function(e){
    if(e.target.id === 'pkOwn' && cur){
      const on = e.target.checked;
      ['pkAwb', 'pkUrl'].forEach(function(id){ const el = document.getElementById(id); if(el) el.disabled = on; });
      return;
    }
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
      if(!hasTracking(cur.order)){ cur.step = 'track'; draw(); return; }
      const fn = cur.onPass; close(); if(fn) fn();
      return;
    }
    if(e.target.closest('[data-pktrack]') && cur) saveTracking();
  });
  function saveTracking(){
    const o = cur.order;
    const courier = String((document.getElementById('pkCourier') || {}).value || '').trim().slice(0, 80);
    const own = !!(document.getElementById('pkOwn') || {}).checked;
    const awb = String((document.getElementById('pkAwb') || {}).value || '').trim().slice(0, 80);
    const url = String((document.getElementById('pkUrl') || {}).value || '').trim().slice(0, 300);
    const err = document.getElementById('pkErr');
    if(!own && !awb){ if(err) err.textContent = 'Add the tracking ID, or tick hand delivery.'; return; }
    if(!own && !courier){ if(err) err.textContent = 'Add the courier name.'; return; }
    if(url && !/^https:\/\//i.test(url)){ if(err) err.textContent = 'The tracking link should start with https://'; return; }
    o.courier = own ? (courier || 'Own delivery') : courier;
    if(own){ o.noTracking = true; } else { delete o.noTracking; o.trackingNo = awb; if(url) o.trackingUrl = url; }
    save();
    const fn = cur.onPass; close(); if(fn) fn();
  }
  wrap.addEventListener('keydown', function(e){ if(e.key === 'Enter' && cur && cur.step === 'track' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox'){ e.preventDefault(); saveTracking(); } });
  document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && wrap.classList.contains('on')) close(); });

  // ---------- public ----------
  window.ttPackStatus = status;
  // Ready to ship: every invoice line ticked, and a tracking ID (or hand delivery) recorded.
  window.ttShipReady = function(order){ return status(order).complete && hasTracking(order); };
  // True when the order may ship now: already shipped or delivered, or packed with tracking.
  // Otherwise opens the packing checklist (then the tracking step) and returns false; onPass
  // runs once both are done.
  window.ttPackGate = function(order, onPass){
    if(!order) return true;
    if(order.shippedDate || order.status === 'delivered' || order.status === 'returned') return true;
    const packed = status(order).complete;
    if(packed && hasTracking(order)) return true;
    open(order, onPass, packed ? 'track' : 'pack');
    return false;
  };
  window.ttOpenPackCheck = function(orderId){
    const o = (state.orders || []).find(function(x){ return x.id === orderId; });
    if(o) open(o, null);
  };
})();
