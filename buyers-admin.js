// ===================================================================
// ===================== BUYER APP (Master side) =====================
// ===================================================================
// Trade buyers (toy resellers, lamp wholesalers) get their own app in buyer/.
// Same pattern as the Partner app: Studio publishes one "buyer pack" per client
// into buyer_packs (their catalogue at their tier price, their orders, invoices
// and production progress), and buyers send orders back through
// buyer_submit_request into buyer_requests, which land in this tab's inbox.
// Buyers never read studio_rows.
//
// Pricing (decided Oct 2026). The Buyer app sells toys only; lamps are left out.
//   base      weight x Rs 4 per gram
//   discount  dealer tier % (from spend on orders dated in the last 30 days)
//             + quantity slab % (from the order's total pieces, products mixed),
//             capped. Orders need a minimum per product and per order.
// Prices are always recomputed here when an order is created; the price a buyer
// saw in their app is only shown for comparison.
(function(){
  if(window.TT_STOCK_MODE) return;

  const TIER_DAYS = 30;
  // Trade price = MRP less a discount set by how many pieces of that product are ordered
  // (per product, not the order total), plus the brand partner's loyalty tier — capped.
  const DEFAULT_TERMS = { model: 'mrp', minPerProduct: 10, minOrder: 10, maxDiscount: 55,
    slabs: [{ min: 10, pct: 10 }, { min: 25, pct: 15 }, { min: 50, pct: 20 }, { min: 100, pct: 25 }, { min: 250, pct: 30 },
      { min: 500, pct: 35 }, { min: 1000, pct: 40 }, { min: 2500, pct: 45 }, { min: 5000, pct: 50 }, { min: 10000, pct: 55 }] };
  function terms(){
    // Settings saved under the old weight-based model don't carry over (only the per-product minimum does).
    const saved = state.buyerSettings || {};
    const t = Object.assign({}, DEFAULT_TERMS, saved.model === 'mrp' ? saved : { minPerProduct: saved.minPerProduct || DEFAULT_TERMS.minPerProduct });
    t.slabs = (Array.isArray(t.slabs) ? t.slabs : DEFAULT_TERMS.slabs)
      .map(function(x){ return { min: Math.max(1, Math.round(+x.min || 0)), pct: Math.max(0, Math.min(100, +x.pct || 0)) }; })
      .filter(function(x){ return x.min > 0; }).sort(function(a, b){ return a.min - b.min; });
    return t;
  }
  function slabPct(qty){ let p = 0; terms().slabs.forEach(function(x){ if(qty >= x.min) p = x.pct; }); return p; }
  // Discount for `qty` pieces of one product.
  function orderDiscount(tierPct, qty){ return Math.min(terms().maxDiscount, (tierPct || 0) + slabPct(qty)); }
  const HASH_KEY = 'tt-buyer-pack-hashes-v1';
  const B = { requests: [], prod: {}, known: null, hashes: {}, missing: false, seen: {}, at: 0, showDone: false, thumbs: {}, publishing: false };
  try{ B.hashes = JSON.parse(localStorage.getItem(HASH_KEY)) || {}; }catch(e){}
  function saveHashes(){ try{ localStorage.setItem(HASH_KEY, JSON.stringify(B.hashes)); }catch(e){} }

  // ---------- pricing ----------
  function kindOf(item){
    const test = function(s){
      s = (s || '').toLowerCase();
      if(/toy|clicker|fidget|flexi/.test(s)) return 'toy';
      if(/lamp|light|pendant|chandelier|sconce|wall/.test(s)) return 'lamp';
      return '';
    };
    return test(item.category) || test(item.name);
  }
  // Base for trade pricing is the MRP: the D2C price set in the Product Catalog, else the
  // website price. No MRP means "price on request". Lamps aren't offered in the Buyer app.
  function mrpOf(item){
    const d = parseFloat(item.d2cPrice) || 0;
    if(d > 0) return Math.round(d);
    const w = WEB.items.find(function(x){ return nameKey(x.name) === nameKey(item.name || ''); });
    return w ? Math.round(w.retail || 0) : 0;
  }
  function basePrice(item){ return kindOf(item) === 'lamp' ? 0 : mrpOf(item); }
  // What one piece costs to make (Studio's own formula), for the below-cost check.
  function makeCost(item){
    const g = parseFloat(item.weight) || 0, h = parseFloat(item.hours) || 0;
    if(!(g > 0) || typeof unitProductionCost !== 'function') return 0;
    return unitProductionCost({ fil: g, hrs: h, material: item.material, color: item.color });
  }
  function tierPrice(base, pct){ return Math.round(base * (1 - (pct || 0) / 100)); }

  // ---------- tiers ----------
  function isoDaysAgo(n){ const d = new Date(); d.setDate(d.getDate() - n); return isoLocal(d); }
  function orderDate(o){ return o.orderedDate || o.productionStartDate || o.quotedDate || o.dueDate || ''; }
  function counts(o){ return ['quoted', 'lost', 'cancelled', 'returned'].indexOf(o.status) === -1; }
  function spend30(cid){
    const cutoff = isoDaysAgo(TIER_DAYS);
    return state.orders.reduce(function(sum, o){
      if(o.clientId !== cid || !counts(o) || orderDate(o) < cutoff) return sum;
      return sum + (orderTotals(o).orderValue || 0);
    }, 0);
  }
  function tiers(){ return (state.dealerTiers || []).slice().sort(function(a, b){ return (a.minRevenue || 0) - (b.minRevenue || 0); }); }
  function tierOf(cid){
    const spend = spend30(cid);
    let cur = null, next = null;
    tiers().forEach(function(t){ if(spend >= (t.minRevenue || 0)) cur = t; else if(!next) next = t; });
    const on = state.dealerRewardsEnabled !== false;
    return {
      name: cur ? (cur.name || 'Tier') : '', pct: on && cur ? (parseFloat(cur.discountPct) || 0) : 0, spend: Math.round(spend), days: TIER_DAYS,
      next: next ? { name: next.name || 'Next tier', pct: parseFloat(next.discountPct) || 0, minRevenue: next.minRevenue || 0, need: Math.max(0, Math.round((next.minRevenue || 0) - spend)) } : null,
      ladder: tiers().map(function(t){ return { name: t.name || '', minRevenue: t.minRevenue || 0, pct: parseFloat(t.discountPct) || 0 }; })
    };
  }

  // ---------- packs ----------
  // The Buyer app is for trade clients only; D2C (consumer) clients never get a pack.
  function isTrade(c){ return !/\bd2c\b|consumer|individual|marketplace/i.test((c && c.type) || ''); }  // a marketplace (e.g. Ikiru) sells for us; it isn't a trade buyer
  function emailOf(c){
    const em = String((c && c.email) || '').trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) ? em : '';
  }
  function gstinOf(c){
    if(c.gstin) return c.gstin;
    const o = state.orders.filter(function(x){ return x.clientId === c.id && x.clientGstin; }).pop();
    return o ? o.clientGstin : '';
  }
  // Studio stores photos as full-size data URLs; packs carry small JPEG thumbnails instead.
  function thumbKey(item){ return item.id + ':' + String(item.photo || '').length; }
  function makeThumb(src){
    return new Promise(function(resolve){
      const img = new Image();
      img.onload = function(){
        try{
          const s = Math.min(1, 320 / Math.max(img.width, img.height));
          const cv = document.createElement('canvas');
          cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          resolve(cv.toDataURL('image/jpeg', 0.72));
        }catch(e){ resolve(''); }
      };
      img.onerror = function(){ resolve(''); };
      img.src = src;
    });
  }
  async function ensureThumbs(){
    const jobs = (state.productCatalog || []).filter(function(i){
      return i.photo && /^data:image\//.test(i.photo) && basePrice(i) > 0 && B.thumbs[thumbKey(i)] === undefined;
    }).map(async function(i){ B.thumbs[thumbKey(i)] = await makeThumb(i.photo); });
    await Promise.all(jobs);
  }
  function photoOf(item){
    if(!item.photo) return '';
    if(/^https?:\/\//.test(item.photo)) return item.photo;
    return B.thumbs[thumbKey(item)] || '';
  }
  // ---------- website products (threadtribe.co) ----------
  // Every product on the store except lamps shows in the Buyer app with its photo and MRP.
  // Everything is priced from its MRP with the per-product discount table; products with no
  // MRP anywhere are "price on request" and Studio sets the price on confirming.
  const SHOP_URL = 'https://threadtribe.co', WEB_KEY = 'tt-buyer-web-shop-v2';
  const WEB = { items: [], at: 0, loading: null };
  try{ const c = JSON.parse(localStorage.getItem(WEB_KEY)); if(c && Array.isArray(c.items)){ WEB.items = c.items; WEB.at = c.at || 0; } }catch(e){}
  function cleanName(t){ return String(t || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\u200D]/gu, '').replace(/\s+/g, ' ').trim(); }
  function nameKey(t){ return cleanName(t).toLowerCase().replace(/[^a-z0-9]/g, ''); }
  // Shop category for a website product; '' leaves it out (lamps and lamp parts, gift cards, add-ons).
  function webCategory(x){
    const t = String(x.product_type || '').trim(), n = cleanName(x.title).toLowerCase(), tags = (x.tags || []).join(' ').toLowerCase(), tn = t.toLowerCase() + ' ' + n;
    if(/lamp|light|pendant|chandelier|sconce|lantern/.test(tn) || /\blamp/.test(tags)) return '';
    if(/gift card/.test(n) || /^(accessory|accessories|add-on|add on)$/i.test(t)) return '';
    if(t === 'Flexi Toys' || /\bflexi\b/.test(tags)) return 'Flexi Toys';
    if(t === 'Fidget Clickers') return 'Fidget Clickers';
    if(/hamper|upcycling box/.test(tn)) return 'Gift Hampers';
    if(/coaster/.test(n)) return 'Coasters';
    if(/vase|planter/.test(tn)) return 'Vases & Planters';
    if(/organi[sz]er|desk|pen (stand|holder)|cable|phone rest|laptop|wrist rest|headphone|calendar|clip|tray/.test(tn)) return 'Desk & Organisers';
    return 'Home & Living';
  }
  function loadWebToys(force){
    if(WEB.loading) return WEB.loading;
    if(!force && WEB.at && Date.now() - WEB.at < 6 * 3600 * 1000) return Promise.resolve();
    WEB.loading = (async function(){
      try{
        let all = [];
        for(let page = 1; page <= 4; page++){
          const r = await fetch(SHOP_URL + '/products.json?limit=250&page=' + page);
          if(!r.ok) break;
          const ps = ((await r.json()) || {}).products || [];
          all = all.concat(ps);
          if(ps.length < 250) break;
        }
        const items = all.filter(function(x){ return !!webCategory(x); }).map(function(x){
          const img = x.images && x.images[0] ? x.images[0].src : '';
          const prices = (x.variants || []).map(function(v){ return parseFloat(v.price) || 0; }).filter(function(v){ return v > 0; });
          return { handle: x.handle, name: cleanName(x.title), category: webCategory(x), retail: prices.length ? Math.min.apply(null, prices) : 0, published: (x.published_at || x.created_at || '').slice(0, 10),
            photo: img ? img + (img.indexOf('?') === -1 ? '?' : '&') + 'width=600' : '' };
        });
        if(items.length){ WEB.items = items; WEB.at = Date.now(); try{ localStorage.setItem(WEB_KEY, JSON.stringify({ items: items, at: WEB.at })); }catch(e){} }
      }catch(e){ console.warn('[buyers] website toys', e); }
      finally{ WEB.loading = null; }
    })();
    return WEB.loading;
  }
  function webItem(productId){
    const h = /^web:/.test(productId || '') ? productId.slice(4) : null;
    return h ? WEB.items.find(function(w){ return w.handle === h; }) : null;
  }
  // Studio catalogue items offered in the Buyer app: every toy, plus any other non-lamp product
  // that is also on the website (so private or custom one-off items never show).
  function studioToys(){
    const web = {}; WEB.items.forEach(function(w){ web[nameKey(w.name)] = 1; });
    return (state.productCatalog || []).filter(function(i){ const k = kindOf(i); return (i.name || '').trim() && (k === 'toy' || (k !== 'lamp' && web[nameKey(i.name)])); });
  }

  function catalogue(pct){
    const web = {};
    WEB.items.forEach(function(w){ web[nameKey(w.name)] = w; });
    const used = {};
    const out = studioToys().map(function(i){
      const base = basePrice(i), w = web[nameKey(i.name)];
      if(w) used[w.handle] = 1;
      // Suggested retail: a D2C price set by hand, else the website price. The auto D2C
      // formula is lamp-only and would put a 10 g clicker at Rs 500.
      const retail = basePrice(i);
      return { id: i.id, name: i.name.trim(), category: (w && w.category) || i.category || '', kind: kindOf(i) === 'toy' ? 'toy' : 'goods', weight: parseFloat(i.weight) || 0, hours: parseFloat(i.hours) || 0,
        color: i.color || '', size: i.size || '', material: i.material || '', photo: photoOf(i) || (w ? w.photo : ''),
        base: base, price: tierPrice(base, orderDiscount(pct, terms().minPerProduct)), retail: retail, onRequest: base <= 0 };
    });
    WEB.items.forEach(function(w){
      if(used[w.handle]) return;
      out.push({ id: 'web:' + w.handle, name: w.name, category: w.category, kind: /toy|clicker/i.test(w.category) ? 'toy' : 'goods', weight: 0, hours: 0, color: '', size: '', material: '',
        photo: w.photo, base: Math.round(w.retail || 0), price: tierPrice(Math.round(w.retail || 0), orderDiscount(pct, terms().minPerProduct)), retail: w.retail, onRequest: !(w.retail > 0) });
    });
    // Designs added in Studio's Shop tab (shop-admin.js).
    // A Shop design replaces a same-named catalogue item that has no MRP yet.
    const have = {}; out.forEach(function(x){ if(!x.onRequest) have[nameKey(x.name)] = 1; });
    (window.TTShop ? window.TTShop.list() : []).forEach(function(sp){
      if(have[nameKey(sp.name)]) return;
      const mrp = Math.round(+sp.mrp || 0);
      for(let k = out.length - 1; k >= 0; k--){ if(out[k].onRequest && nameKey(out[k].name) === nameKey(sp.name)) out.splice(k, 1); }
      out.push({ id: 'sp:' + sp.id, name: sp.name, category: sp.category, kind: /toy|clicker/i.test(sp.category) ? 'toy' : 'goods', weight: +sp.weight || 0, hours: +sp.hours || 0,
        color: '', size: '', material: '', photo: (sp.photos || [])[0] || '', base: mrp, price: tierPrice(mrp, orderDiscount(pct, terms().minPerProduct)), retail: mrp, onRequest: !(mrp > 0) });
    });
    return out.sort(function(a, b){ return a.name.localeCompare(b.name); });
  }
  function catalogIdFor(line){
    if(line.catalogId) return line.catalogId;
    const n = (line.name || '').trim().toLowerCase();
    const hit = n && (state.productCatalog || []).find(function(i){ return (i.name || '').trim().toLowerCase() === n; });
    return hit ? hit.id : '';
  }
  function orderView(o){
    const t = orderTotals(o), ps = B.prod[o.id];
    const open = o.status === 'booked' || o.status === 'in_production';
    const noDue = o.status === 'quoted' || o.status === 'cancelled' || o.status === 'returned' || o.paymentStatus === 'paid' || o.paymentStatus === 'refunded';
    return {
      // Studio has no "shipped" status; a made order with a dispatch date reads as shipped to the buyer.
      id: o.id, displayId: o.displayId || '', name: o.name || '', status: o.status === 'production_done' && o.shippedDate ? 'shipped' : o.status, orderedDate: orderDate(o), dueDate: o.dueDate || '',
      dispatchBy: o.dispatchBy || '', shippedDate: o.shippedDate || '', courier: o.courier || '', trackingNo: o.trackingNo || '',
      // Second and later parcels of the same order.
      moreShipments: (Array.isArray(o.extraShipments) ? o.extraShipments : []).filter(function(x){ return x && x.trackingNo; }).map(function(x){ return { courier: x.courier || '', trackingNo: x.trackingNo, date: x.date || '' }; }),
      productionDoneDate: o.productionDoneDate || '', deliveryDate: o.deliveryDate || '',
      lines: o.products.filter(function(p){ return (p.qty || 0) > 0; }).map(function(p){
        // Made = Studio's own count, or the pieces the workshop bridge has seen finish on the
        // printers for this line, whichever is higher (bridge counts one plate as per_plate pieces).
        const farm = ps && ps.lines && ps.lines[p.id] ? (ps.lines[p.id].made || 0) : 0;
        return { name: p.name || '', color: p.color || '', material: p.material || '', qty: p.qty || 0, made: Math.min(Math.max(p.already || 0, farm), p.qty || 0),
          unitPrice: p.actualPrice || 0, listPrice: p.listPrice || 0, catalogId: catalogIdFor(p) };
      }),
      subtotal: t.orderValue, delivery: t.deliveryCharge || 0, discount: t.discount, gstRate: t.gstRate, gst: t.gstAmount, total: t.grandTotal,
      // CGST + SGST within the seller's state, IGST otherwise, so invoices show the split clients ask for.
      gstSplit: t.gst ? { inter: t.gst.inter, cgstRate: t.gst.cgstRate, cgst: t.gst.cgst, sgstRate: t.gst.sgstRate, sgst: t.gst.sgst, igstRate: t.gst.igstRate, igst: t.gst.igst } : null,
      paid: o.paymentStatus === 'paid' ? t.grandTotal : (o.amountPaid || 0), due: noDue ? 0 : Math.max(0, Math.round((t.grandTotal - (o.amountPaid || 0)) * 100) / 100),
      paymentStatus: o.paymentStatus || 'unpaid', invoiceNumber: o.invoiceNumber || '',
      reservedHours: open ? Math.round(t.hours * 10) / 10 : 0,
      production: ps ? { printers: ps.printers || [], printerCount: ps.printer_count || 0, printingNow: ps.printing_now || 0,
        printHours: Math.round((ps.print_seconds || 0) / 360) / 10, platesDone: ps.plates_done || 0, platesFailed: ps.plates_failed || 0,
        unitsGood: ps.units_good || 0, unitsRejected: ps.units_rejected || 0, updatedAt: ps.updated_at || '' } : null
    };
  }
  // Every order the client has ever placed, old ones included. Orders typed before the
  // client was saved (no clientId) count too when their Client Name or GSTIN matches exactly.
  function ordersFor(cid){
    const c = (state.clients || []).find(function(x){ return x.id === cid; }) || {};
    const nm = (c.name || '').trim().toLowerCase(), gst = gstinOf(c).toUpperCase();
    return state.orders.filter(function(o){
      if(o.status === 'lost') return false;
      if(o.clientId) return o.clientId === cid;
      return (!!nm && (o.clientName || '').trim().toLowerCase() === nm) || (!!gst && (o.clientGstin || '').trim().toUpperCase() === gst);
    }).sort(function(a, b){ return orderDate(b).localeCompare(orderDate(a)); }).slice(0, 1000).map(orderView);
  }
  function buildPack(c){
    const tier = tierOf(c.id), biz = state.business || {};
    const pack = {
      type: 'tt-buyer-pack', version: 1, generatedAt: new Date().toISOString(),
      business: { name: biz.name || 'Thread Tribe Studios', phone: biz.phone || '', email: biz.email || '', gst: biz.gst || '', address: biz.address || '', gstRate: biz.gstRate || 0 },
      client: { id: c.id, name: c.name || '', contact: c.contact || '', phone: c.phone || '', email: emailOf(c), gstin: gstinOf(c), address: c.address || '', city: c.city || '', state: c.state || '' },
      // The tier name is not sent: buyers see their price, not their rank.
      terms: Object.assign(terms(), { tierPct: tier.pct, note: 'Prices are ex-GST. Orders are confirmed by Thread Tribe before production starts.' }),
      catalogue: catalogue(tier.pct).filter(function(i){ return !i.onRequest; }),
      trending: trending(),
      collections: activeCollections(),
      orders: ordersFor(c.id),
      // Help & FAQ, only once it has been reviewed and saved in Support.
      faq: Array.isArray(state.buyerFaq) ? state.buyerFaq : []
    };
    if(JSON.stringify(pack).length > 4000000) pack.catalogue.forEach(function(i){ i.photo = ''; });
    return pack;
  }

  async function publish(){
    if(!(typeof cloudIsOn === 'function' && cloudIsOn()) || B.missing || B.publishing) return;
    // Only owners publish brand partner packs; a team member's device would see no packs and resend all.
    if(typeof cloudIsOwner === 'function' && !cloudIsOwner()) return;
    B.publishing = true;
    try{
      if(!B.known){
        const r = await cloud.sb.from('buyer_packs').select('client_id');
        if(r.error){ B.missing = /buyer_packs|does not exist|schema cache|relation/i.test(r.error.message || ''); return; }
        B.known = {};
        (r.data || []).forEach(function(x){ B.known[x.client_id] = 1; });
      }
      await loadWebToys();
      await ensureThumbs();
      const want = {};
      (state.clients || []).forEach(function(c){
        const em = emailOf(c);
        if(!c.buyerApp || !em || !isTrade(c)) return;
        const pack = buildPack(c);
        want[c.id] = { pack: pack, em: em, h: cloudHash(em + '|' + cloudCanon(Object.assign({}, pack, { generatedAt: '' }))) };
      });
      const ups = Object.keys(want).filter(function(id){ return B.hashes[id] !== want[id].h || !B.known[id]; })
        .map(function(id){ return { client_id: id, email: want[id].em, pack: want[id].pack, updated_at: new Date().toISOString() }; });
      const dels = Object.keys(B.known).filter(function(id){ return !want[id]; });
      if(ups.length){
        const r = await cloud.sb.from('buyer_packs').upsert(ups, { onConflict: 'client_id' });
        if(r.error){ console.warn('[buyers] publish', r.error); return; }
        ups.forEach(function(u){ B.hashes[u.client_id] = want[u.client_id].h; B.known[u.client_id] = 1; });
      }
      if(dels.length){
        const r = await cloud.sb.from('buyer_packs').delete().in('client_id', dels);
        if(!r.error) dels.forEach(function(id){ delete B.known[id]; delete B.hashes[id]; });
      }
      if(ups.length || dels.length){ saveHashes(); if(typeof cloudPing === 'function') cloudPing('buyers'); }
    } finally { B.publishing = false; }
  }

  async function pull(){
    if(!(typeof cloudIsOn === 'function' && cloudIsOn())) return;
    const res = await Promise.all([
      cloud.sb.from('buyer_requests').select('*').order('created_at', { ascending: false }).limit(300),
      cloud.sb.from('production_stats').select('*')
    ]);
    const r = res[0], p = res[1];
    if(r.error){
      B.missing = /buyer_requests|does not exist|schema cache|relation/i.test(r.error.message || '');
    } else {
      B.missing = false;
      const firstLoad = !B.at;
      const fresh = (r.data || []).filter(function(q){ return q.status === 'open' && !B.seen[q.id]; });
      fresh.forEach(function(q){ B.seen[q.id] = 1; });
      B.requests = r.data || [];
      B.at = Date.now();
      if(fresh.length && !firstLoad) showToast(fresh.length === 1 ? clientName(fresh[0].client_id) + ': new ' + (fresh[0].kind === 'order' ? 'order' : 'request') + ' from the Buyer app' : fresh.length + ' new Buyer app requests');
    }
    if(!p.error){ B.prod = {}; (p.data || []).forEach(function(x){ B.prod[x.order_id] = x; }); }
    await publish();
    refreshViews();
  }

  // Ride along with Studio's own sync: every pull (about every 15 s, and on live
  // pings) also pulls buyer requests; every push also republishes changed packs.
  const origPull = cloudPullReports;
  cloudPullReports = async function(){
    await origPull();
    try{ await pull(); }catch(e){ console.warn('[buyers] pull', e); }
  };
  const origPublish = cloudPublishPacks;
  cloudPublishPacks = async function(){
    await origPublish();
    try{ await publish(); }catch(e){ console.warn('[buyers] publish', e); }
  };

  // ---------- inbox actions ----------
  function client(id){ return (state.clients || []).find(function(c){ return c.id === id; }); }
  function clientName(id){ const c = client(id); return c ? (c.name || 'Client') : 'Unknown client'; }
  function money(v){ return '₹' + Math.round(v || 0).toLocaleString('en-IN'); }
  function esc(s){ return escapeHtml(s == null ? '' : String(s)); }

  async function reply(id, status, text){
    const q = B.requests.find(function(x){ return x.id === id; });
    if(!q) return false;
    const r = await cloud.sb.from('buyer_requests').update({ status: status, reply: String(text || '').slice(0, 1000) }).eq('id', id);
    if(r.error){ showNoticeModal('Couldn’t update the request: ' + r.error.message); return false; }
    q.status = status; q.reply = text || '';
    if(typeof cloudPing === 'function') cloudPing('buyers');
    refreshViews();
    return true;
  }

  // Current prices for a request's lines, whatever the buyer's screen said.
  function priced(q){
    const c = client(q.client_id), tierPct = c ? tierOf(c.id).pct : 0;
    const rows = ((q.payload && q.payload.lines) || []).map(function(l){
      const item = (state.productCatalog || []).find(function(i){ return i.id === l.productId; });
      const web = item ? null : webItem(l.productId);
      const sp = item || web || !window.TTShop ? null : window.TTShop.find(l.productId);
      const base = item ? basePrice(item) : web ? Math.round(web.retail || 0) : sp ? Math.round(+sp.mrp || 0) : 0;
      return { line: l, item: item || (sp ? { weight: +sp.weight || 0, hours: +sp.hours || 0 } : null), web: web, name: item ? item.name : web ? web.name : sp ? sp.name : (l.name || '?'),
        offered: item ? kindOf(item) !== 'lamp' : !!web || !!(sp && sp.status === 'live') || /^web:/.test(l.productId || ''),
        qty: Math.max(0, Math.round(parseFloat(l.qty) || 0)), base: base, seen: parseFloat(l.unitPrice) || 0 };
    });
    // Each product's discount comes from its own quantity.
    const total = rows.reduce(function(s, x){ return s + (x.offered ? x.qty : 0); }, 0);
    let list = 0, net = 0;
    rows.forEach(function(x){ x.pct = orderDiscount(tierPct, x.qty); x.price = tierPrice(x.base, x.pct); list += x.base * x.qty; net += x.price * x.qty; });
    rows.pct = list > 0 ? Math.round(100 * (1 - net / list)) : 0; rows.tierPct = tierPct; rows.totalQty = total;
    return rows;
  }

  function createOrder(id){
    const q = B.requests.find(function(x){ return x.id === id; });
    const c = q && client(q.client_id);
    if(!q || !c){ showNoticeModal('That client no longer exists in Studio.'); return; }
    const lines = priced(q).filter(function(x){ return x.offered && x.qty > 0; });
    if(!lines.length){ showNoticeModal('None of the toys in this request are offered any more. Decline it with a note instead.'); return; }
    const onRequest = lines.filter(function(x){ return x.base <= 0; });
    const order = newOrderShell('booked');
    Object.assign(order, {
      name: 'Buyer app order' + (q.payload.reference ? ' · ' + String(q.payload.reference).slice(0, 60) : ''),
      clientId: c.id, clientName: c.name || '', clientPhone: c.phone || '', clientAddress: c.address || '', clientState: c.state || '', clientGstin: gstinOf(c),
      orderSource: 'Buyer app', orderedDate: isoLocal(), notes: String(q.payload.notes || '').slice(0, 2000),
      buyerRequestId: q.id
    });
    order.products = lines.map(function(x){
      const it = x.item || {};
      return { id: newId(), name: x.name || '', qty: x.qty, already: 0, failed: 0, hrs: it.hours || 0, fil: it.weight || 0,
        color: x.line.color || it.color || '', colorHex: '', material: (it.material || '').trim() || 'PLA', listPrice: x.base, actualPrice: x.price, catalogId: it.id || '' };
    });
    state.orders.push(order);
    renderOrders(); recalcQueue(); renderInventory(); scheduleSave();
    reply(q.id, 'accepted', 'Confirmed as order ' + order.displayId + '.' +
      (onRequest.length ? ' We’ll confirm the price of ' + onRequest.length + ' product' + (onRequest.length === 1 ? '' : 's') + ' shortly.' : ' We’ll update you as it moves through production.'));
    if(onRequest.length) showNoticeModal('Order ' + order.displayId + ' created. ' + onRequest.length + ' product' + (onRequest.length === 1 ? ' is' : 's are') + ' price on request (' +
      onRequest.map(function(x){ return x.name; }).join(', ') + '): open the order in Orders and set the price — and add an MRP (D2C price) in the Product Catalog so it’s priced automatically next time.');
    else showToast('Order ' + order.displayId + ' created for ' + (c.name || 'client'));
  }

  // ---------- damage / replacement claims ----------
  const ISSUE_LABEL = { broken: 'Broken', missing: 'Missing pieces', colour: 'Wrong colour', defect: 'Print defect', other: 'Other' };
  function claimReplace(id){
    const q = B.requests.find(function(x){ return x.id === id; });
    const c = q && client(q.client_id);
    if(!q || !c) return;
    const p = q.payload || {}, src = state.orders.find(function(o){ return o.id === p.orderId; });
    const order = newOrderShell('booked');
    Object.assign(order, {
      name: 'Replacement for ' + (p.displayId || 'order') + ' (' + (ISSUE_LABEL[p.issue] || 'claim') + ')',
      clientId: c.id, clientName: c.name || '', clientPhone: c.phone || '', clientAddress: c.address || '', clientState: c.state || '', clientGstin: gstinOf(c),
      orderSource: 'Buyer app claim', orderedDate: isoLocal(), notes: String(p.notes || '').slice(0, 2000), buyerRequestId: q.id
    });
    order.products = (p.lines || []).map(function(l){
      const it = (state.productCatalog || []).find(function(i){ return i.id === l.catalogId; }) ||
        (src && src.products.find(function(x){ return (x.name || '') === l.name; })) || {};
      return { id: newId(), name: l.name || '', qty: Math.max(1, Math.round(+l.qty || 0)), already: 0, failed: 0, hrs: it.hours || it.hrs || 0, fil: it.weight || it.fil || 0,
        color: it.color || '', colorHex: '', material: (it.material || '').trim() || 'PLA', listPrice: 0, actualPrice: 0, catalogId: l.catalogId || '' };
    });
    state.orders.push(order);
    renderOrders(); recalcQueue(); renderInventory(); scheduleSave();
    reply(q.id, 'accepted', 'Replacements are booked as ' + order.displayId + ' at no charge. Sorry about that.');
    showToast('Replacement order ' + order.displayId + ' created');
  }
  function claimCredit(id){
    const q = B.requests.find(function(x){ return x.id === id; });
    if(!q) return;
    const worth = ((q.payload && q.payload.lines) || []).reduce(function(t, l){ return t + (+l.qty || 0) * (+l.unitPrice || 0); }, 0);
    const amt = prompt('Credit amount (₹) for the buyer’s next order. These pieces were worth ' + money(worth) + '.', String(Math.round(worth)));
    if(amt === null) return;
    const v = Math.max(0, Math.round(parseFloat(amt) || 0));
    if(!v) return;
    reply(q.id, 'done', money(v) + ' credit will be taken off your next order. Sorry about that.');
    showNoticeModal('Remember to apply the ' + money(v) + ' credit as a discount on this buyer’s next order.');
  }

  function applyProfile(id){
    const q = B.requests.find(function(x){ return x.id === id; });
    const c = q && client(q.client_id);
    if(!q || !c) return;
    const p = q.payload || {};
    ['contact', 'phone', 'address', 'city', 'state', 'gstin'].forEach(function(f){ if(typeof p[f] === 'string' && p[f].trim()) c[f] = p[f].trim().slice(0, 300); });
    if(typeof tidyClientCity === 'function') tidyClientCity(c);
    scheduleSave();
    if(typeof renderClients === 'function') renderClients();
    reply(q.id, 'done', 'Your details are updated.');
  }

  // ---------- view ----------
  // The Buyer app lives in its own repo (TT-Buyer-App) so it installs as its own app.
  // config.js can override this, e.g. for a copy hosted elsewhere.
  const BUYER_APP_URL = 'https://threadtribestore-hash.github.io/TT-Buyer-App/';
  function appUrl(){ return (window.TT_CONFIG && window.TT_CONFIG.buyerAppUrl) || BUYER_APP_URL; }
  function openCount(){ return B.requests.filter(function(q){ return q.status === 'open'; }).length; }
  function refreshViews(){
    const n = openCount();
    const tb = document.querySelector('.tab-btn[data-tab="buyers"]');
    if(tb) tb.innerHTML = 'Buyer App' + (n ? ' <span class="pon-badge">' + n + '</span>' : '');
    const t = document.getElementById('tabBuyers');
    if(t && t.style.display !== 'none' && !(document.activeElement && t.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) render();
  }

  function requestCard(q){
    const when = new Date(q.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    const head = '<div class="ba-req-head"><b>' + esc(clientName(q.client_id)) + '</b><span class="ba-dim">' + esc(when) + '</span>' +
      '<span class="ba-pill ' + (q.status === 'open' ? 'warn' : q.status === 'accepted' || q.status === 'done' ? 'ok' : '') + '">' + esc(q.status) + '</span></div>';
    let body = '';
    if(q.kind === 'order'){
      const rows = priced(q);
      let total = 0;
      body = '<table class="ba-table"><tr><th>Product</th><th class="num">Qty</th><th class="num">Price now</th><th class="num">Buyer saw</th><th class="num">Line</th></tr>' +
        rows.map(function(x){
          total += x.price * x.qty;
          const warn = !x.offered ? ' <span class="ba-pill bad">not offered</span>' : (x.base <= 0 ? ' <span class="ba-pill warn">price on request</span>' : '') +
            (x.qty < terms().minPerProduct ? ' <span class="ba-pill warn">below ' + terms().minPerProduct + ' per product</span>' : '');
          const diff = x.item && x.seen && Math.round(x.seen) !== x.price ? ' class="ba-warn"' : '';
          const por = x.offered && x.base <= 0;
          return '<tr><td>' + esc(x.name) + (x.line.color ? ' · ' + esc(x.line.color) : '') + warn + (x.base > 0 ? ' <span class="ba-dim">MRP ' + money(x.base) + ' · ' + x.pct + '% off</span>' : '') + '</td><td class="num">' + x.qty +
            '</td><td class="num">' + (por ? 'on request' : money(x.price)) + '</td><td class="num"' + diff + '>' + (por ? '—' : money(x.seen)) + '</td><td class="num">' + (por ? '—' : money(x.price * x.qty)) + '</td></tr>';
        }).join('') +
        '<tr><td colspan="4"><b>Total (ex-GST)</b> <span class="ba-dim">' + rows.totalQty + ' pcs · ' + rows.pct + '% off MRP overall (each product by its quantity' + (rows.tierPct ? ' + tier ' + rows.tierPct + '%' : '') + ', max ' + terms().maxDiscount + '%)' +
          (rows.totalQty < terms().minOrder ? ' · <span class="ba-warn">below ' + terms().minOrder + ' pcs order minimum</span>' : '') + '</span></td><td class="num"><b>' + money(total) + '</b></td></tr></table>' +
        (q.payload.reorderOf ? '<div class="ba-dim">Repeat of ' + esc(q.payload.reorderOf) + '</div>' : '') +
        (q.payload.notes ? '<div class="ba-note">“' + esc(q.payload.notes) + '”</div>' : '');
    } else if(q.kind === 'claim'){
      const p = q.payload || {}, pcs = (p.lines || []).reduce(function(t, l){ return t + (+l.qty || 0); }, 0);
      const worth = (p.lines || []).reduce(function(t, l){ return t + (+l.qty || 0) * (+l.unitPrice || 0); }, 0);
      body = '<div><b>Problem with ' + esc(p.displayId || 'an order') + '</b> · ' + esc(ISSUE_LABEL[p.issue] || p.issue || '') + ' · ' + pcs + ' pcs (worth ' + money(worth) + ') · wants ' + (p.want === 'credit' ? 'credit' : 'replacements') + '</div>' +
        '<ul class="ba-list">' + (p.lines || []).map(function(l){ return '<li>' + esc(l.name) + ': <b>' + (+l.qty || 0) + '</b></li>'; }).join('') + '</ul>' +
        (p.notes ? '<div class="ba-note">“' + esc(p.notes) + '”</div>' : '') +
        ((p.photos || []).length ? '<div class="ba-photos">' + p.photos.map(function(d){ return typeof d === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(d) ? '<a data-ba="photo" href="#"><img src="' + d + '" alt="claim photo"></a>' : ''; }).join('') + '</div>' : '');
    } else if(q.kind === 'profile'){
      const p = q.payload || {};
      body = '<div class="ba-dim">Asked to update their details:</div><ul class="ba-list">' +
        ['contact', 'phone', 'address', 'city', 'state', 'gstin'].filter(function(f){ return p[f]; }).map(function(f){ return '<li>' + f + ': <b>' + esc(p[f]) + '</b></li>'; }).join('') + '</ul>';
    } else {
      body = '<div class="ba-note">“' + esc((q.payload && q.payload.text) || '') + '”</div>';
    }
    let actions = '';
    if(q.status === 'open'){
      actions = '<div class="ba-actions">' +
        (q.kind === 'order' ? '<button class="ba-btn primary" data-ba="create" data-id="' + q.id + '">Create order</button>' : '') +
        (q.kind === 'profile' ? '<button class="ba-btn primary" data-ba="apply" data-id="' + q.id + '">Apply changes</button>' : '') +
        (q.kind === 'message' ? '<button class="ba-btn primary" data-ba="answer" data-id="' + q.id + '">Reply</button>' : '') +
        (q.kind === 'claim' ? '<button class="ba-btn primary" data-ba="claim-replace" data-id="' + q.id + '">Send replacements</button><button class="ba-btn" data-ba="claim-credit" data-id="' + q.id + '">Give credit</button>' : '') +
        '<button class="ba-btn" data-ba="decline" data-id="' + q.id + '">' + (q.kind === 'message' ? 'Close' : 'Decline') + '</button></div>';
    } else if(q.reply){
      actions = '<div class="ba-dim">Reply: ' + esc(q.reply) + '</div>';
    }
    return '<div class="ba-req">' + head + body + actions + '</div>';
  }

  function render(){
    const root = document.getElementById('buyerRoot');
    if(!root) return;
    if(!(typeof cloudIsOn === 'function' && cloudIsOn())){
      root.innerHTML = '<div class="panel"><div class="panel-title">Buyer App</div><p class="ba-dim">Sign in to Cloud sync (Settings) to run the Buyer app.</p></div>';
      return;
    }
    if(B.missing){
      root.innerHTML = '<div class="panel"><div class="panel-title">Buyer App</div><p class="ba-dim">The Buyer app tables aren’t set up in the database yet. Run <code>buyer_setup.sql</code> once in Supabase → SQL Editor, then reload.</p></div>';
      return;
    }
    const open = B.requests.filter(function(q){ return q.status === 'open'; });
    const done = B.requests.filter(function(q){ return q.status !== 'open'; }).slice(0, 30);
    const hiddenD2c = (state.clients || []).filter(function(c){ return !isTrade(c); }).length;
    const clients = (state.clients || []).filter(isTrade).sort(function(a, b){ return (b.buyerApp ? 1 : 0) - (a.buyerApp ? 1 : 0) || (a.name || '').localeCompare(b.name || ''); });
    const cat = studioToys();
    const T = terms();

    let html = '<div class="panel"><div class="panel-title" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;"><span>Buyer App</span>' +
      '<span><button class="ba-btn" data-ba="copy-link">Copy invite message</button></span></div>' +
      '<p class="ba-dim">Buyers sign in at <a href="' + esc(appUrl()) + '" target="_blank" rel="noopener"><b>' + esc(appUrl()) + '</b></a> with their email and can install it from there as its own app. They see the catalogue at their tier price, their orders with production progress, invoices and what they owe — nothing else.</p></div>';

    html += '<div class="panel"><div class="panel-title">Order requests' + (open.length ? ' <span class="pon-badge">' + open.length + '</span>' : '') + '</div>' +
      (open.length ? open.map(requestCard).join('') : '<p class="ba-dim">No open requests.</p>') +
      (done.length ? '<button class="ba-btn" data-ba="toggle-done">' + (B.showDone ? 'Hide' : 'Show') + ' answered (' + done.length + ')</button>' + (B.showDone ? done.map(requestCard).join('') : '') : '') + '</div>';

    html += '<div class="panel"><div class="panel-title">Buyers</div><p class="ba-dim">Tier = spend on orders dated in the last ' + TIER_DAYS + ' days, toys and lamps together' +
      (state.dealerRewardsEnabled === false ? '. <b>Dealer rewards are switched off in Settings, so no tier discounts apply.</b>' : '.') +
      (hiddenD2c ? ' ' + hiddenD2c + ' D2C client' + (hiddenD2c === 1 ? ' is' : 's are') + ' left out — the Buyer app is for trade clients only.' : '') + '</p>' +
      '<div style="overflow-x:auto"><table class="ba-table"><tr><th>Access</th><th>Client</th><th>Email</th><th class="num">30-day spend</th><th>Tier</th><th>Next</th><th></th></tr>' +
      clients.map(function(c){
        const em = emailOf(c), t = tierOf(c.id);
        return '<tr><td><input type="checkbox" data-ba="access" data-id="' + c.id + '"' + (c.buyerApp ? ' checked' : '') + (em ? '' : ' disabled title="Add an email in Clients first"') + '></td>' +
          '<td>' + esc(c.name || '(no name)') + (c.type ? ' <span class="ba-dim">' + esc(c.type) + '</span>' : '') + '</td>' +
          '<td>' + (em ? esc(em) : '<span class="ba-dim">no email</span>') + '</td><td class="num">' + money(t.spend) + '</td>' +
          '<td>' + (t.name ? esc(t.name) + ' · ' + t.pct + '%' : '—') + '</td>' +
          '<td class="ba-dim">' + (t.next ? money(t.next.need) + ' to ' + esc(t.next.name) : 'top tier') + '</td>' +
          '<td>' + (c.buyerApp && em ? '<button class="ba-btn" data-ba="invite" data-id="' + c.id + '" title="Opens WhatsApp with the invite">Invite</button>' : '') + '</td></tr>';
      }).join('') + '</table></div></div>';

    const buyerIds = {};
    (state.clients || []).forEach(function(c){ if(c.buyerApp && isTrade(c)) buyerIds[c.id] = c.name || 'Client'; });
    const toShip = state.orders.filter(function(o){ return buyerIds[o.clientId] && ['booked', 'in_production', 'production_done'].indexOf(o.status) !== -1; })
      .sort(function(a, b){ return (a.dispatchBy || a.dueDate || '9').localeCompare(b.dispatchBy || b.dueDate || '9'); });
    html += '<div class="panel"><div class="panel-title">Dispatch</div><p class="ba-dim">What buyers see under Purchases. Set an expected dispatch date early; add the courier and tracking number when it leaves.</p>' +
      (toShip.length ? '<div style="overflow-x:auto"><table class="ba-table"><tr><th>Order</th><th>Status</th><th>Expected dispatch</th><th>Courier</th><th>Tracking / AWB</th><th></th></tr>' +
        toShip.map(function(o){
          const sent = !!o.shippedDate;
          return '<tr><td><b>' + esc(o.displayId || '') + '</b> ' + esc(buyerIds[o.clientId]) + '<div class="ba-dim" style="margin:0">' + esc(o.name || '') + '</div></td>' +
            '<td>' + (sent ? '<span class="ba-pill ok">Dispatched ' + esc(o.shippedDate) + '</span>' + trackCell(o) : esc(statusLabel(o.status))) + '</td>' +
            '<td><input type="date" data-disp="dispatchBy" data-id="' + o.id + '" value="' + esc(o.dispatchBy || '') + '"></td>' +
            '<td><input list="baCouriers" data-disp="courier" data-id="' + o.id + '" value="' + esc(o.courier || '') + '" placeholder="Courier" style="width:120px">' +
              (o.extraShipments || []).map(function(x, i){ return '<div class="ba-ship"><input list="baCouriers" data-disp-x="' + i + ':courier" data-id="' + o.id + '" value="' + esc(x.courier || '') + '" placeholder="Courier" style="width:120px"></div>'; }).join('') +
              '<div><button class="ba-link" data-ba="ship-add" data-id="' + o.id + '" title="Another parcel for this order">+ Add shipment</button></div></td>' +
            '<td><input data-disp="trackingNo" data-id="' + o.id + '" value="' + esc(o.trackingNo || '') + '" placeholder="AWB no." style="width:130px">' +
              (o.extraShipments || []).map(function(x, i){ return '<div class="ba-ship"><input data-disp-x="' + i + ':trackingNo" data-id="' + o.id + '" value="' + esc(x.trackingNo || '') + '" placeholder="AWB no. ' + (i + 2) + '" style="width:130px"><button class="ba-link" data-ba="ship-del" data-id="' + o.id + '" data-i="' + i + '" title="Remove this shipment">\u2715</button></div>'; }).join('') + '</td>' +
            '<td>' + (sent ? '<button class="ba-btn" data-ba="undispatch" data-id="' + o.id + '">Undo</button><button class="ba-btn' + (TK.rows[o.id] && TK.rows[o.id].tag === 'Delivered' && TK.rows[o.id].awb === o.trackingNo ? ' primary" title="The courier says it was delivered' : '') + '" data-ba="delivered" data-id="' + o.id + '">Delivered</button>'
              : '<button class="ba-btn primary" data-ba="dispatch" data-id="' + o.id + '">Mark dispatched</button>') + '</td></tr>';
        }).join('') + '</table></div>' : '<p class="ba-dim">No open orders for Buyer app clients.</p>') +
      '<datalist id="baCouriers">' + ['Delhivery', 'Blue Dart', 'DTDC', 'Shiprocket', 'India Post', 'Ekart', 'Xpressbees', 'Ecom Express', 'Shadowfax', 'Professional Couriers', 'Porter', 'Own delivery'].map(function(c){ return '<option value="' + c + '">'; }).join('') + '</datalist></div>';

    html += '<div class="panel"><div class="panel-title">Order discounts</div>' +
      '<p class="ba-dim">Trade price = MRP minus a discount set by how many pieces of <b>that product</b> are ordered, plus the brand partner’s loyalty tier, never more than the max. Changes reach buyers on the next sync.</p>' +
      '<div class="ba-form"><label>Min per product <input type="number" min="1" data-bs="minPerProduct" value="' + T.minPerProduct + '"></label>' +
      '<label>Min per order <input type="number" min="1" data-bs="minOrder" value="' + T.minOrder + '"></label>' +
      '<label>Max total discount % <input type="number" min="0" max="100" data-bs="maxDiscount" value="' + T.maxDiscount + '"></label></div>' +
      '<table class="ba-table" style="max-width:420px"><tr><th>Pieces of a product from</th><th class="num">Discount off MRP %</th><th></th></tr>' +
      T.slabs.map(function(x, i){ return '<tr><td><input type="number" min="1" data-slab="' + i + '" data-f="min" value="' + x.min + '"></td><td class="num"><input type="number" min="0" max="100" step="0.5" data-slab="' + i + '" data-f="pct" value="' + x.pct + '"></td><td><button class="ba-btn" data-ba="slab-del" data-i="' + i + '">✕</button></td></tr>'; }).join('') +
      '</table><button class="ba-btn" data-ba="slab-add">+ Add slab</button>' + belowCostHtml() + '</div>';

    html += '<div class="panel"><div class="panel-title">Collections</div>' + collectionsHtml() + '</div>';
    const tr = trending();
    html += '<div class="panel"><div class="panel-title">Trending · what buyers see</div>' + (tr.length ? '<p class="ba-dim">' + tr.map(function(n, i){ return (i + 1) + '. ' + esc(n); }).join(' · ') + '</p>' : '<p class="ba-dim">Nothing yet — builds from trade orders in the last 60 days.</p>') + '</div>';
    html += '<div class="panel"><div class="panel-title">Brand partners’ sales · last 90 days</div>' + resaleHtml() + '</div>';

    const all = catalogue(0), noMrp = all.filter(function(x){ return x.onRequest; });
    html += '<div class="panel"><div class="panel-title">Price check</div><p class="ba-dim">The Buyer app shows ' + all.length + ' products (every non-lamp product on threadtribe.co plus the toys in your Product Catalog). ' +
      (all.length - noMrp.length) + ' have an MRP, so they’re priced automatically from the discount table. ' + (noMrp.length ? noMrp.length + ' have no MRP and are <b>hidden from the Buyer app</b> until they get one (set a D2C price in the Product Catalog, or a price on the website):' : 'Every product has an MRP.') + '</p>' +
      (noMrp.length ? '<ul class="ba-list">' + noMrp.slice(0, 60).map(function(i){ return '<li>' + esc(i.name) + ' <span class="ba-dim">(' + esc(i.category || 'no category') + ')</span></li>'; }).join('') + '</ul>' : '') + '</div>';

    root.innerHTML = html;
  }
  // ---------- live parcel tracking (AfterShip via the track-parcel function; parcel_tracking table) ----------
  const TK = { rows: {}, at: 0, busy: {} };
  const TK_LABEL = { Pending: 'Waiting for scan', InfoReceived: 'Booked', InTransit: 'In transit', OutForDelivery: 'Out for delivery', AttemptFail: 'Attempt failed', Delivered: 'Delivered', AvailableForPickup: 'Ready for pickup', Exception: 'Exception', Expired: 'No updates' };
  async function loadTracking(){
    if(!(typeof cloudIsOn === 'function' && cloudIsOn())) return;
    const r = await cloud.sb.from('parcel_tracking').select('order_id,awb,tag,subtag_message,eta,checkpoints,fetched_at');
    TK.at = Date.now();
    if(r.error) return;
    TK.rows = {}; (r.data || []).forEach(function(x){ TK.rows[x.order_id] = x; });
    refreshViews();
  }
  async function checkTracking(id){
    if(TK.busy[id]) return;
    TK.busy[id] = true; refreshViews();
    try{
      const r = await cloud.sb.functions.invoke('track-parcel', { body: { orderId: id, force: true } });
      const err = r.error ? ((r.data && r.data.error) || r.error.message || 'error') : (r.data && r.data.error);
      if(r.data && r.data.tracking) TK.rows[id] = r.data.tracking;
      else if(/not-found/.test(String(err))) showToast('Not in the Buyer app yet — try again in a couple of minutes, after it publishes');
      else if(/not-configured/.test(String(err))) showToast('Add the AFTERSHIP_API_KEY secret in Supabase first');
      else if(err) showToast('Tracking: ' + String(err).slice(0, 120));
    }catch(e){ showToast('Tracking isn’t set up yet (track-parcel function)'); }
    TK.busy[id] = false; refreshViews();
  }
  function trackCell(o){
    const t = TK.rows[o.id];
    if(TK.busy[o.id]) return '<div class="ba-dim" style="margin:2px 0 0">Checking…</div>';
    if(!o.trackingNo) return '';
    if(!t || t.awb !== o.trackingNo) return '<div><button class="ba-btn" data-ba="track" data-id="' + o.id + '">Check tracking</button></div>';
    const last = (t.checkpoints || [])[0], tone = t.tag === 'Delivered' || t.tag === 'OutForDelivery' ? 'ok' : t.tag === 'Exception' || t.tag === 'AttemptFail' ? 'bad' : '';
    return '<div style="margin-top:4px"><span class="ba-pill ' + tone + '">' + esc(TK_LABEL[t.tag] || t.tag) + '</span>' + (last && last.loc ? ' <span class="ba-dim">' + esc(last.loc) + '</span>' : '') +
      (t.eta && t.tag !== 'Delivered' ? ' <span class="ba-dim">· ETA ' + esc(t.eta) + '</span>' : '') + ' <button class="ba-btn" data-ba="track" data-id="' + o.id + '" title="Ask the courier again">↻</button></div>';
  }
  // ---------- resale totals (from resellers' own invoices; no names or prices) ----------
  const R = { rows: null, at: 0, missing: false, loading: false };
  async function loadResale(){
    if(R.loading || !(typeof cloudIsOn === 'function' && cloudIsOn())) return;
    R.loading = true;
    try{
      const r = await cloud.sb.rpc('reseller_summary', { p_since: isoDaysAgo(90) });
      if(r.error){ R.missing = /reseller_summary|does not exist|schema cache/i.test(r.error.message || ''); R.rows = []; }
      else { R.missing = false; R.rows = r.data || []; }
      R.at = Date.now();
    } finally { R.loading = false; }
    refreshViews();
  }
  function resaleHtml(){
    if(R.missing) return '<p class="ba-dim">Run <code>buyer_tools_setup.sql</code> in Supabase to switch on the brand partners’ business tools.</p>';
    if(!R.rows) return '<p class="ba-dim">Loading…</p>';
    if(!R.rows.length) return '<p class="ba-dim">No sales invoices from brand partners yet. Their customer names and selling prices stay private; you see units by product and city.</p>';
    function top(key){
      const m = {};
      R.rows.forEach(function(r){ const k = r[key] || '—'; m[k] = (m[k] || 0) + (+r.units || 0); });
      return Object.keys(m).map(function(k){ return [k, m[k]]; }).sort(function(a, b){ return b[1] - a[1]; }).slice(0, 12);
    }
    function table(title, list){ return '<div><b>' + title + '</b><table class="ba-table">' + list.map(function(x){ return '<tr><td>' + esc(x[0]) + '</td><td class="num">' + Math.round(x[1]).toLocaleString('en-IN') + '</td></tr>'; }).join('') + '</table></div>'; }
    const total = R.rows.reduce(function(s, r){ return s + (+r.units || 0); }, 0);
    return '<p class="ba-dim">' + Math.round(total).toLocaleString('en-IN') + ' units sold on by brand partners. Names and selling prices stay private to each brand partner.</p>' +
      '<div class="ba-cols">' + table('By product', top('product')) + table('By city', top('city')) + table('By brand partner', top('client_name')) + '</div>';
  }

  // Read-only view of buyer data for the Control Room tab (control-room.js).
  window.TTBuyers = {
    requests: function(){ return B.requests; }, prod: function(){ return B.prod; },
    reply: reply, clientName: clientName, refresh: function(){ return pull(); },
    // Toys with trade (base) price and MRP, for the Sales app's catalogue.
    catalogue: function(){ return catalogue(0); }, orderView: orderView, loadWeb: function(){ return WEB.at ? Promise.resolve() : loadWebToys(); }
  };
  window.renderBuyers = function(){
    if(!WEB.at) loadWebToys().then(function(){ refreshViews(); });
    if(!R.at || Date.now() - R.at > 300000) loadResale();
    if(!TK.at || Date.now() - TK.at > 300000) loadTracking().catch(function(){}); render(); if(typeof cloudIsOn === 'function' && cloudIsOn() && !B.at) pull().catch(function(e){ console.warn('[buyers]', e); }); };

  document.addEventListener('click', function(e){
    const b = e.target.closest('[data-ba]');
    if(!b || !document.getElementById('tabBuyers').contains(b)) return;
    const act = b.getAttribute('data-ba'), id = b.getAttribute('data-id');
    if(act === 'create') createOrder(id);
    else if(act === 'apply') applyProfile(id);
    else if(act === 'claim-replace'){ if(confirm('Book the claimed pieces as a free replacement order?')) claimReplace(id); }
    else if(act === 'claim-credit') claimCredit(id);
    else if(act === 'dispatch'){
      const o = orderById(id); if(!o) return;
      if(o.status !== 'production_done' && !confirm(o.displayId + ' isn’t marked Production Done yet. Mark it dispatched anyway?')) return;
      const dispatch = function(){
        o.shippedDate = isoLocal();
        if(o.status !== 'production_done') setOrderStatusDirect(o.id, 'production_done');
        scheduleSave(); render(); showToast(o.displayId + ' marked dispatched' + (o.trackingNo ? '' : ' — add the tracking number too'));
      };
      if(!o.shippedDate && typeof window.ttPackGate === 'function' && !window.ttPackGate(o, dispatch)) return;
      dispatch();
    }
    else if(act === 'track') checkTracking(id);
    else if(act === 'ship-add' || act === 'ship-del'){
      const o = state.orders.find(function(x){ return x.id === id; }); if(!o) return;
      if(!Array.isArray(o.extraShipments)) o.extraShipments = [];
      if(act === 'ship-add') o.extraShipments.push({ courier: o.courier || '', trackingNo: '', date: o.shippedDate || isoLocal() });
      else o.extraShipments.splice(+b.getAttribute('data-i'), 1);
      scheduleSave(); render();
    }
    else if(act === 'undispatch'){ const o = orderById(id); if(o){ o.shippedDate = ''; scheduleSave(); render(); } }
    else if(act === 'delivered'){ const o = orderById(id); if(o){ setOrderStatusDirect(o.id, 'delivered'); setTimeout(render, 300); } }
    else if(act === 'photo'){ e.preventDefault(); const im = b.querySelector('img'); const w = window.open(''); if(w && im){ const big = w.document.createElement('img'); big.src = im.src; big.style.maxWidth = '100%'; w.document.body.appendChild(big); } }
    else if(act === 'decline'){
      const why = prompt('Tell the buyer why (they’ll see this):', '');
      if(why !== null) reply(id, 'declined', why);
    } else if(act === 'answer'){
      const txt = prompt('Your reply (the buyer sees this):', '');
      if(txt) reply(id, 'done', txt);
    } else if(act === 'toggle-done'){ B.showDone = !B.showDone; render(); }
    else if(act === 'col-add'){ const list = collections().slice(); list.push({ id: newId(), name: '', note: '', until: '', items: [] }); saveCollections(list); render(); }
    else if(act === 'col-del'){ if(confirm('Delete this collection?')){ saveCollections(collections().filter(function(x){ return x.id !== id; })); render(); } }
    else if(act === 'slab-add'){ const t = terms(); const last = t.slabs[t.slabs.length - 1]; t.slabs.push({ min: last ? last.min * 2 : 10, pct: last ? Math.min(t.maxDiscount, last.pct + 5) : 10 }); saveTerms(t); render(); }
    else if(act === 'slab-del'){ const t = terms(); t.slabs.splice(+b.getAttribute('data-i'), 1); saveTerms(t); render(); }
    else if(act === 'copy-link'){
      const msg = inviteMessage(null);
      (navigator.clipboard ? navigator.clipboard.writeText(msg) : Promise.reject()).then(function(){ showToast('Invite message copied — paste it in WhatsApp'); }).catch(function(){ prompt('Copy this:', msg); });
    }
    else if(act === 'invite'){
      const c = client(id); if(!c) return;
      let phone = String(c.phone || '').replace(/\D/g, '');
      if(phone.length === 10) phone = '91' + phone;
      window.open('https://wa.me/' + (phone.length >= 11 ? phone : '') + '?text=' + encodeURIComponent(inviteMessage(c)), '_blank');
    }
  });
  function orderById(id){ return state.orders.find(function(o){ return o.id === id; }); }
  // Invite: what the app does for a reseller, in WhatsApp-friendly lines.
  function inviteMessage(c){
    const first = c ? String(c.contact || c.name || '').trim().split(/\s+/)[0] : '';
    return [
      'Hi' + (first ? ' ' + first : '') + '! 👋',
      '',
      'Thread Tribe now has a trade app for our brand partners: *TT Trade*. It’s built to save you time and help you sell more:',
      '',
      '✅ Your trade prices on every toy — mix any toys, and bigger orders get more off',
      '✅ Order and reorder in a few taps, and follow production and delivery live',
      '✅ Send your buyers a catalogue under *your* name with *your* prices',
      '✅ Make GST invoices for your buyers and send payment reminders on WhatsApp',
      '✅ Track your stock — see what’s running low and restock in one tap',
      '✅ See what you’ve earned from your buyers and saved with us',
      '',
      'Open it here: ' + appUrl(),
      c && emailOf(c) ? 'Sign in with: ' + emailOf(c) + ' (we’ll email you a code — no password)' : 'Sign in with the email you gave us — we’ll email you a code, no password.',
      'Tap *Install app* to keep it on your home screen.',
      '',
      '— Thread Tribe'
    ].join('\n');
  }
  // ---------- trending and collections ----------
  // Trending = toys moving fastest across all trade buyers (their orders with Thread
  // Tribe in the last 60 days, plus units resellers invoiced onward). Buyers get the
  // rank only: no quantities, no buyer names.
  function trending(){
    const since = isoDaysAgo(60), score = {}, name = {};
    function add(n, units){ const k = nameKey(n); if(!k || !units) return; score[k] = (score[k] || 0) + units; name[k] = name[k] || cleanName(n); }
    state.orders.forEach(function(o){
      const c = client(o.clientId);
      if(!c || !isTrade(c) || !counts(o) || orderDate(o) < since) return;
      o.products.forEach(function(p){ add(p.name, p.qty || 0); });
    });
    (R.rows || []).forEach(function(r){ if((r.month || '') >= since.slice(0, 7)) add(r.product, +r.units || 0); });
    const toys = {};
    catalogue(0).forEach(function(x){ toys[nameKey(x.name)] = 1; });
    return Object.keys(score).filter(function(k){ return toys[k]; }).sort(function(a, b){ return score[b] - score[a]; }).slice(0, 10).map(function(k){ return name[k]; });
  }
  function collections(){ return Array.isArray(state.buyerCollections) ? state.buyerCollections : []; }
  function activeCollections(){
    const t = isoLocal();
    return collections().filter(function(c){ return c.name && (c.items || []).length && (!c.until || c.until >= t); })
      .map(function(c){ return { id: c.id, name: c.name, note: c.note || '', until: c.until || '', items: c.items.slice(0, 200) }; });
  }
  function saveCollections(list){ state.buyerCollections = list; scheduleSave(); }
  function collectionsHtml(){
    const toys = catalogue(0).slice().sort(function(a, b){ return a.name.localeCompare(b.name); }), t = isoLocal();
    return '<p class="ba-dim">Group toys for a season or launch (e.g. Diwali Collection). Buyers see it as its own section in the shop until the end date.</p>' +
      collections().map(function(c){
        const live = c.name && (c.items || []).length && (!c.until || c.until >= t);
        return '<div class="ba-req"><div class="ba-req-head"><input data-col="name" data-id="' + c.id + '" value="' + esc(c.name || '') + '" placeholder="Collection name" style="flex:1;min-width:160px">' +
          '<label class="ba-dim" style="margin:0">until <input type="date" data-col="until" data-id="' + c.id + '" value="' + esc(c.until || '') + '"></label>' +
          '<span class="ba-pill ' + (live ? 'ok' : '') + '">' + (live ? 'live' : 'not shown') + '</span><button class="ba-btn" data-ba="col-del" data-id="' + c.id + '">Delete</button></div>' +
          '<input data-col="note" data-id="' + c.id + '" value="' + esc(c.note || '') + '" placeholder="Short note for buyers, e.g. Ships before 20 Oct" style="width:100%;margin:4px 0 8px">' +
          '<details><summary class="ba-dim">' + (c.items || []).length + ' toys — choose</summary><div class="ba-cols" style="margin-top:6px">' +
          toys.map(function(x){ const on = (c.items || []).indexOf(x.name) !== -1;
            return '<label class="ba-dim" style="margin:0"><input type="checkbox" data-colitem="' + esc(x.name) + '" data-id="' + c.id + '"' + (on ? ' checked' : '') + '> ' + esc(x.name) + '</label>'; }).join('') + '</div></details></div>';
      }).join('') + '<button class="ba-btn" data-ba="col-add">+ New collection</button>';
  }

  function saveTerms(t){ state.buyerSettings = { model: 'mrp', minPerProduct: t.minPerProduct, minOrder: t.minOrder, maxDiscount: t.maxDiscount, slabs: t.slabs }; scheduleSave(); }
  // Products whose price at the deepest discount would be below what they cost to make.
  function belowCostHtml(){
    const T = terms(), deepest = T.maxDiscount;
    const shopItems = (window.TTShop ? window.TTShop.list() : []).map(function(sp){ return { name: sp.name, weight: sp.weight, hours: sp.hours, d2cPrice: sp.mrp, category: sp.category }; });
    const rows = studioToys().concat(shopItems).map(function(i){
      const mrp = basePrice(i), cost = makeCost(i);
      if(!(mrp > 0) || !(cost > 0)) return null;
      const floor = tierPrice(mrp, deepest);
      return floor < cost ? { name: i.name, mrp: mrp, cost: cost, floor: floor, safe: Math.max(0, Math.floor(100 * (1 - cost / mrp))) } : null;
    }).filter(Boolean);
    const unknown = studioToys().concat(shopItems).filter(function(i){ return basePrice(i) > 0 && !(makeCost(i) > 0); }).length;
    return '<div style="margin-top:12px"><b>Below-cost check</b> <span class="ba-dim">at ' + deepest + '% off MRP</span>' +
      (rows.length ? '<table class="ba-table"><tr><th>Product</th><th class="num">MRP</th><th class="num">Price at ' + deepest + '% off</th><th class="num">Cost to make</th><th class="num">Safe max discount</th></tr>' +
        rows.map(function(r){ return '<tr><td>' + esc(r.name) + '</td><td class="num">' + money(r.mrp) + '</td><td class="num ba-warn">' + money(r.floor) + '</td><td class="num">' + money(r.cost) + '</td><td class="num">' + r.safe + '%</td></tr>'; }).join('') + '</table>'
        : '<p class="ba-dim">Every product with a weight in the Product Catalog stays above its making cost at ' + deepest + '% off.</p>') +
      (unknown ? '<p class="ba-dim">' + unknown + ' product' + (unknown === 1 ? '' : 's') + ' have no weight in the Product Catalog, so their cost can’t be checked.</p>' : '') + '</div>';
  }
  document.addEventListener('change', function(e){
    const tab = document.getElementById('tabBuyers');
    if(tab && tab.contains(e.target) && (e.target.hasAttribute('data-col') || e.target.hasAttribute('data-colitem'))){
      const list = collections().slice(), c = list.find(function(x){ return x.id === e.target.getAttribute('data-id'); });
      if(!c) return;
      if(e.target.hasAttribute('data-col')) c[e.target.getAttribute('data-col')] = String(e.target.value || '').trim().slice(0, 120);
      else { const n = e.target.getAttribute('data-colitem'); c.items = (c.items || []).filter(function(x){ return x !== n; }); if(e.target.checked) c.items.push(n); }
      saveCollections(list); showToast('Collection saved');
      return;
    }
    if(tab && tab.contains(e.target) && e.target.hasAttribute('data-disp-x')){
      const o = state.orders.find(function(x){ return x.id === e.target.getAttribute('data-id'); });
      const parts = e.target.getAttribute('data-disp-x').split(':'), sh = o && (o.extraShipments || [])[+parts[0]];
      if(sh){ sh[parts[1]] = String(e.target.value || '').trim().slice(0, 80); scheduleSave(); showToast('Saved \u2014 the buyer sees it on the next sync'); }
      return;
    }
    if(tab && tab.contains(e.target) && e.target.hasAttribute('data-disp')){
      const o = orderById(e.target.getAttribute('data-id'));
      if(o){ o[e.target.getAttribute('data-disp')] = String(e.target.value || '').trim().slice(0, 80); scheduleSave(); showToast('Saved — the buyer sees it on the next sync'); }
      return;
    }
    if(tab && tab.contains(e.target) && (e.target.hasAttribute('data-bs') || e.target.hasAttribute('data-slab'))){
      const t = terms(), v = Math.max(0, parseFloat(e.target.value) || 0);
      if(e.target.hasAttribute('data-bs')) t[e.target.getAttribute('data-bs')] = Math.round(v * 10) / 10;
      else t.slabs[+e.target.getAttribute('data-slab')][e.target.getAttribute('data-f')] = v;
      t.minPerProduct = Math.max(1, Math.round(t.minPerProduct)); t.minOrder = Math.max(t.minPerProduct, Math.round(t.minOrder));
      t.maxDiscount = Math.min(100, t.maxDiscount);
      saveTerms(t); render(); showToast('Order discounts saved');
      return;
    }
    const b = e.target.closest('[data-ba="access"]');
    if(!b) return;
    const c = client(b.getAttribute('data-id'));
    if(!c) return;
    c.buyerApp = b.checked;
    scheduleSave();
    showToast(b.checked ? (c.name || 'Client') + ' can now use the Buyer app' : 'Buyer app access removed');
  });

  const css = document.createElement('style');
  css.textContent =
    '#tabBuyers .ba-dim{color:var(--dim);font-size:12px;margin:4px 0 10px}' +
    '#tabBuyers .ba-btn{background:var(--input-bg);color:var(--text);border:1px solid var(--line);border-radius:8px;padding:6px 12px;font:12px "JetBrains Mono",monospace;cursor:pointer;margin:4px 6px 4px 0}' +
    '#tabBuyers .ba-btn.primary{background:var(--cyan);border-color:var(--cyan);color:#0d1117;font-weight:600}' +
    '#tabBuyers .ba-req{border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin:10px 0}' +
    '#tabBuyers .ba-req-head{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:6px}' +
    '#tabBuyers .ba-pill{border:1px solid var(--line);border-radius:999px;padding:1px 8px;font-size:11px;color:var(--dim)}' +
    '#tabBuyers .ba-pill.ok{color:var(--green);border-color:var(--green)} #tabBuyers .ba-pill.warn{color:var(--amber);border-color:var(--amber)} #tabBuyers .ba-pill.bad{color:var(--red);border-color:var(--red)}' +
    '#tabBuyers .ba-table{width:100%;border-collapse:collapse;font-size:12px}' +
    '#tabBuyers .ba-table th,#tabBuyers .ba-table td{text-align:left;padding:6px 8px;border-top:1px solid var(--line)}' +
    '#tabBuyers .ba-table th{color:var(--dim);font-weight:500}' +
    '#tabBuyers .num{text-align:right;font-variant-numeric:tabular-nums}' +
    '#tabBuyers .ba-warn{color:var(--amber)}' +
    '#tabBuyers .ba-note{margin:6px 0;font-style:italic}' +
    '#tabBuyers .ba-list{margin:4px 0 8px 18px;font-size:12px}' +
    '#tabBuyers .ba-actions{margin-top:8px}' +
    '#tabBuyers input[data-col]{background:var(--input-bg);color:var(--text);border:1px solid var(--line);border-radius:6px;padding:6px 8px;font:12px "JetBrains Mono",monospace}' +
    '#tabBuyers .ba-ship{margin-top:6px;display:flex;gap:4px;align-items:center} #tabBuyers .ba-link{background:none;border:none;color:var(--cyan);cursor:pointer;font-size:12px;padding:4px 0}' +
    '#tabBuyers input[type=date],#tabBuyers input[data-disp],#tabBuyers input[data-disp-x]{background:var(--input-bg);color:var(--text);border:1px solid var(--line);border-radius:6px;padding:5px 7px;font:12px "JetBrains Mono",monospace}' +
    '#tabBuyers .ba-photos{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0}' +
    '#tabBuyers .ba-photos img{width:110px;height:110px;object-fit:cover;border-radius:8px;border:1px solid var(--line)}' +
    '#tabBuyers .ba-form{display:flex;gap:14px;flex-wrap:wrap;margin:6px 0 10px}' +
    '#tabBuyers .ba-form label{font-size:12px;color:var(--dim);display:flex;flex-direction:column;gap:4px}' +
    '#tabBuyers input[type=number]{background:var(--input-bg);color:var(--text);border:1px solid var(--line);border-radius:6px;padding:5px 7px;width:90px;font:12px "JetBrains Mono",monospace}' +
    '#tabBuyers .ba-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px}';
  document.head.appendChild(css);
})();
