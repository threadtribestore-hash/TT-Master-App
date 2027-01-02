// ===================================================================
// ======================= MARKETING (Studio) ========================
// ===================================================================
// Instagram marketing, run from Studio: campaigns, the content pipeline and calendar, the
// asset library (files stay in Google Drive; rows hold links, tags and status), campaign
// templates, gap reminders, ideas drawn from the business, and campaign and channel results.
//
// Measures, Instagram only for now:
//   North star     trade enquiries from Instagram per week (logged enquiries + Sales-app leads
//                  with source Instagram), and new trade accounts from Instagram per month.
//   Content health sends per reach first, then saves per reach, follows per 1k reach, reach per
//                  post and posts per week, from the weekly Meta Business Suite export.
// Campaigns are tied to results by a campaign code (WhatsApp link, DM keyword) and by the
// Campaign field on orders.
//
// Tables: mkt_team, mkt_docs (~/PrintFarm/tt-bridge/marketing_setup.sql). Signed out, data is
// kept on this device only (state.mktLocal) so the tab still works.
(function(){
  if(window.TT_STOCK_MODE) return;

  // Two Instagram accounts share this tab. Records saved before accounts existed belong to India.
  const ACCOUNTS = [['india', 'India', '@threadtribe.india'], ['daily', 'Daily', '@threadtribe.daily']];
  const PER_ACCOUNT = ['cadenceMin', 'cadenceMax', 'dismissed'];  // settings each account keeps its own copy of
  const READY = [['footage', 'Footage'], ['caption', 'Caption'], ['approved', 'Approved']];
  // Ticked one by one before a reel can be approved.
  const CHECKS = [['hand', 'The first frame shows the product, close, in a hand'], ['ip', 'No licensed characters or other brands’ logos'],
    ['moq', 'Prices and MOQ are right (MOQ is 100)'], ['sound', 'Watched it once with the sound on'], ['names', 'Any customer names shown are OK to show']];
  const STAGES = [['idea', 'Idea'], ['script', 'Script'], ['shoot', 'Shoot'], ['edit', 'Edit'], ['review', 'Review'], ['scheduled', 'Scheduled'], ['posted', 'Posted']];
  const PHASES = [['awareness', 'Awareness'], ['engagement', 'Engagement & trust'], ['conversion', 'Conversion']];
  const FORMATS = ['Reel', 'Carousel', 'Static', 'Story'];
  const VOICES = ['Brand', 'Founder'];
  const ASSET_STATUS = [['raw', 'Raw'], ['edited', 'Edited'], ['review', 'Needs approval'], ['approved', 'Approved'], ['used', 'Used']];
  const COLOURS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#4a3aa7', '#e34948', '#008300'];
  const DAY = 86400000;
  // Campaign templates: steps are days from the campaign date, so one date lays out the whole plan.
  const TEMPLATES = [
    { id: 'launch', name: 'Product launch', phase: 'conversion', steps: [
      [-7, 'Reel', 'Brand', 'awareness', 'Teaser: {p} in the dark'],
      [-3, 'Reel', 'Founder', 'engagement', 'Making of {p}'],
      [0, 'Reel', 'Brand', 'conversion', '{p} is here (WhatsApp CTA)'],
      [1, 'Carousel', 'Brand', 'engagement', '{p}: sizes, colours, details'],
      [3, 'Story', 'Brand', 'engagement', '{p} Q&A in stories'],
      [7, 'Reel', 'Founder', 'conversion', 'Why dealers stock {p} (margin, MOQ 25)'] ] },
    { id: 'festival', name: 'Festival push', phase: 'conversion', steps: [
      [-14, 'Carousel', 'Brand', 'awareness', 'Festive lookbook'],
      [-10, 'Reel', 'Brand', 'awareness', 'Festive glow reel'],
      [-7, 'Reel', 'Brand', 'engagement', 'Gifting and hampers'],
      [-3, 'Story', 'Brand', 'conversion', 'Last dates to order'],
      [0, 'Static', 'Brand', 'awareness', 'Festival greeting'] ] },
    { id: 'trade', name: 'Trade push', phase: 'conversion', steps: [
      [0, 'Reel', 'Brand', 'awareness', 'Why shops stock Thread Tribe'],
      [2, 'Carousel', 'Brand', 'conversion', 'Dealer margin and MOQ 25'],
      [4, 'Reel', 'Founder', 'engagement', 'Founder: how we build for dealers'],
      [7, 'Reel', 'Brand', 'engagement', 'Dealer story / testimonial'] ] },
    { id: 'toys', name: 'Toy drop', phase: 'conversion', steps: [
      [-3, 'Reel', 'Brand', 'awareness', 'Teaser: {p}'],
      [0, 'Reel', 'Brand', 'conversion', '{p} drop'],
      [2, 'Carousel', 'Brand', 'engagement', '{p} colours and pack'],
      [5, 'Reel', 'Brand', 'engagement', 'Kids react to {p}'] ] }
  ];

  const X = { docs: [], team: [], loaded: false, loading: false, missing: false, local: false, leads: [] };
  const V = { view: 'overview', month: null, edit: null, assetQ: '', assetSt: '', account: 'india', weekOff: 1 };
  try{ if(localStorage.getItem('tt_mkt_account') === 'daily') V.account = 'daily'; }catch(e){}

  // ---------- helpers ----------
  function esc(s){ return escapeHtml(s == null ? '' : String(s)); }
  function on(){ return typeof cloudIsOn === 'function' && cloudIsOn(); }
  function uid(p){ return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function iso(d){ return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function today(){ return iso(new Date()); }
  function addDays(s, n){ const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); }
  // Stored timestamps are UTC ("...Z"); read them as the local date. Plain dates and local times pass through.
  function dayOf(s){ if(!s) return ''; s = String(s); if(/Z$|[+-]\d\d:\d\d$/.test(s)){ const d = new Date(s); if(!isNaN(d)) return iso(d); } return s.slice(0, 10); }
  function fmt(s){ if(!s) return '—'; const d = new Date(dayOf(s) + 'T00:00:00'); return isNaN(d) ? s : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }); }
  function money(v){ return '₹' + Math.round(v || 0).toLocaleString('en-IN'); }
  function pct(v){ return v == null || !isFinite(v) ? '—' : (Math.round(v * 1000) / 10) + '%'; }
  function label(list, k){ const x = list.find(function(i){ return i[0] === k; }); return x ? x[1] : k; }
  function opts(list, cur){ return list.map(function(o){ const v = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join(''); }
  function kind(k){ return X.docs.filter(function(d){ return d.kind === k; }).map(function(d){ return d.data; }); }
  function byId(id){ const d = X.docs.find(function(x){ return x.id === id; }); return d ? d.data : null; }
  function accOf(d){ return d && d.account === 'daily' ? 'daily' : 'india'; }
  function accName(a){ return label(ACCOUNTS, a); }
  function handle(a){ return ACCOUNTS.find(function(x){ return x[0] === a; })[2]; }
  function mine(list, a){ a = a || V.account; return list.filter(function(d){ return accOf(d) === a; }); }
  // The India values sit at the top level (where they always were); Daily keeps its own under .daily.
  function settings(a){
    const raw = byId('settings') || {}, s = Object.assign({ cadenceMin: 6, cadenceMax: 8, driveFolder: '', waPhone: (state.business && state.business.phone) || '', dismissed: {} }, raw);
    if((a || V.account) === 'daily') Object.assign(s, { cadenceMin: 3, cadenceMax: 5, dismissed: {} }, raw.daily || {});
    return s;
  }
  function allCampaigns(){ return kind('campaign').sort(function(a, b){ return (b.start || '').localeCompare(a.start || ''); }); }
  function campaigns(a){ return mine(allCampaigns(), a); }
  function allPieces(){ return kind('piece'); }
  function pieces(a){ return mine(allPieces(), a); }
  function campaign(id){ return id ? kind('campaign').find(function(c){ return c.id === id; }) : null; }
  function campColour(c){ return c ? (c.colour || COLOURS[Math.abs(hash(c.id)) % COLOURS.length]) : 'var(--dim)'; }
  function hash(s){ let h = 0; String(s).split('').forEach(function(ch){ h = (h * 31 + ch.charCodeAt(0)) | 0; }); return h; }
  function waPhone(raw){ let d = String(raw || '').replace(/\D/g, ''); if(d.length === 10) d = '91' + d; return d; }
  function driveId(url){ const m = String(url || '').match(/\/d\/([\w-]{10,})|[?&]id=([\w-]{10,})|\/folders\/([\w-]{10,})/); return m ? (m[1] || m[2] || m[3]) : ''; }
  function thumb(a){ const id = driveId(a.url); return a.thumb || (id ? 'https://drive.google.com/thumbnail?id=' + id + '&sz=w400' : ''); }

  // ---------- data ----------
  async function load(){
    if(X.loading) return;
    X.loading = true;
    try{
      if(!on()){
        X.local = true; X.missing = false;
        X.docs = Array.isArray(state.mktLocal) ? state.mktLocal : (state.mktLocal = []);
        X.team = []; X.loaded = true; return;
      }
      X.local = false;
      const r = await cloud.sb.from('mkt_docs').select('id,kind,data,updated_by,updated_at').limit(10000);
      if(r.error){ X.missing = /mkt_docs|does not exist|schema cache|relation/i.test(r.error.message || ''); X.loaded = true; return; }
      const t = await cloud.sb.from('mkt_team').select('email,name,role,active').order('name');
      X.docs = r.data || []; X.team = t.data || []; X.missing = false; X.loaded = true;
      // Sales-app leads say where they came from; Instagram ones count as enquiries.
      const since = new Date(Date.now() - 70 * DAY).toISOString();
      const l = await cloud.sb.from('sales_leads').select('id,data,updated_at').gte('updated_at', since).limit(5000);
      X.leads = (l.data || []).filter(function(x){ return /insta/i.test((x.data || {}).source || ''); });
    } finally { X.loading = false; }
  }
  async function save(kindName, data){
    if(!data.id) data.id = uid(kindName.slice(0, 2) + '_');
    const row = { id: data.id, kind: kindName, data: data, updated_at: new Date().toISOString() };
    const i = X.docs.findIndex(function(d){ return d.id === data.id; });
    if(i === -1) X.docs.push(row); else X.docs[i] = row;
    if(X.local){ state.mktLocal = X.docs; scheduleSave(); return true; }
    const r = await cloud.sb.from('mkt_docs').upsert({ id: row.id, kind: kindName, data: data });
    if(r.error){ showNoticeModal('Couldn’t save: ' + r.error.message); return false; }
    return true;
  }
  // Several posts in one write, so a plan or a swap is saved whole or not at all.
  async function saveMany(list){
    const was = X.docs.slice(), now = new Date().toISOString();
    list.forEach(function(d){ const row = { id: d.id, kind: 'piece', data: d, updated_at: now }, i = X.docs.findIndex(function(x){ return x.id === d.id; }); if(i === -1) X.docs.push(row); else X.docs[i] = row; });
    if(X.local){ state.mktLocal = X.docs; scheduleSave(); return true; }
    const r = await cloud.sb.from('mkt_docs').upsert(list.map(function(d){ return { id: d.id, kind: 'piece', data: d }; }));
    if(r.error){ X.docs = was; showNoticeModal('Couldn’t save: ' + r.error.message); return false; }
    return true;
  }
  async function remove(id){
    X.docs = X.docs.filter(function(d){ return d.id !== id; });
    if(X.local){ state.mktLocal = X.docs; scheduleSave(); return; }
    const r = await cloud.sb.from('mkt_docs').delete().eq('id', id);
    if(r.error) showNoticeModal('Couldn’t delete: ' + r.error.message);
  }
  async function saveSettings(patch){
    const raw = Object.assign({}, byId('settings') || {}, { id: 'settings' });
    Object.keys(patch).forEach(function(k){
      if(V.account === 'daily' && PER_ACCOUNT.indexOf(k) !== -1) raw.daily = Object.assign({}, raw.daily, { [k]: patch[k] });
      else raw[k] = patch[k];
    });
    await save('settings', raw);
  }

  // ---------- measures ----------
  function weekStart(s){ const d = new Date(s + 'T00:00:00'); const k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); return iso(d); }
  // A lead or order belongs to the account of the campaign it names; without one it counts for India.
  function leadAccount(d){
    d = d || {};
    const c = campaign(d.campaignId) || (d.campaign ? allCampaigns().find(function(x){ return x.code === d.campaign || x.name === d.campaign; }) : null);
    return c ? accOf(c) : accOf(d);
  }
  function orderAccount(o){
    if(o.campaignId) return accOf(campaign(o.campaignId));
    const l = X.leads.find(function(x){ return (x.data || {}).clientId && x.data.clientId === o.clientId; });
    return l ? leadAccount(l.data) : 'india';
  }
  function enquiriesBetween(a, b){
    const logged = mine(kind('enquiry')).filter(function(e){ return !e.leadOnly && e.date >= a && e.date < b; });
    const leads = X.leads.filter(function(l){ return leadAccount(l.data) === V.account; }).filter(function(l){ const d = dayOf((l.data || {}).createdAt || l.updated_at); return d >= a && d < b; });
    return { logged: logged, leads: leads, n: logged.length + leads.length };
  }
  function isTrade(c){ return c && !/\bd2c\b|consumer|individual|marketplace/i.test((c.type || '') + ' ' + (c.notes || '')); }  // a marketplace (e.g. Ikiru) sells for us; it isn't a trade buyer
  function counts(o){ return ['quoted', 'lost', 'cancelled', 'returned'].indexOf(o.status) === -1; }
  function orderDay(o){ return o.orderedDate || o.productionStartDate || o.dueDate || ''; }
  function fromInstagram(o){
    if(o.campaignId || o.orderSource === 'insta_dm') return true;
    return X.leads.some(function(l){ return (l.data || {}).clientId && (l.data || {}).clientId === o.clientId; });
  }
  // A client's first counted order, when it came through Instagram, makes a new trade account.
  function newAccounts(a, b, acc){
    acc = acc || V.account;
    const first = {};
    state.orders.filter(counts).forEach(function(o){
      if(!o.clientId || (typeof orderChannel === 'function' && orderChannel(o) === 'd2c')) return;
      const d = orderDay(o); if(!d) return;
      if(!first[o.clientId] || d < orderDay(first[o.clientId])) first[o.clientId] = o;
    });
    return Object.keys(first).map(function(k){ return first[k]; }).filter(function(o){
      const d = orderDay(o), c = (state.clients || []).find(function(x){ return x.id === o.clientId; });
      return d >= a && d < b && isTrade(c) && fromInstagram(o) && orderAccount(o) === acc;
    });
  }
  function allMetrics(){ return kind('metric'); }
  function metrics(a){ return mine(allMetrics(), a); }
  function rate(list, num){ const reach = list.reduce(function(s, m){ return s + (m.reach || 0); }, 0); return reach ? list.reduce(function(s, m){ return s + (m[num] || 0); }, 0) / reach : null; }
  function health(acc){
    const t = today(), ms = metrics(acc);
    const recent = ms.filter(function(m){ return dayOf(m.publishedAt) > addDays(t, -7); });
    const base = ms.filter(function(m){ const d = dayOf(m.publishedAt); return d <= addDays(t, -7) && d > addDays(t, -37); });
    const s = settings(acc);
    const postsWeek = pieces(acc).filter(function(p){ return p.stage === 'posted' && dayOf(p.postAt) > addDays(t, -7) && dayOf(p.postAt) <= t; }).length || recent.length;
    function row(name, cur, was, fmtFn, note){
      let st = 'none';
      if(cur != null && was != null && was > 0) st = cur >= was ? 'good' : cur >= was * 0.85 ? 'watch' : 'bad';
      return { name: name, cur: cur, was: was, fmt: fmtFn, st: st, note: note };
    }
    const avgReach = function(l){ return l.length ? l.reduce(function(s, m){ return s + (m.reach || 0); }, 0) / l.length : null; };
    const follows = function(l){ const r = rate(l, 'follows'); return r == null ? null : r * 1000; };
    return {
      has: ms.length > 0, lastImport: ms.reduce(function(m, x){ return x.importedAt > m ? x.importedAt : m; }, ''),
      rows: [
        row('Sends per reach', rate(recent, 'shares'), rate(base, 'shares'), pct, 'Main measure: people forwarding a post'),
        row('Saves per reach', rate(recent, 'saves'), rate(base, 'saves'), pct, 'Posts worth coming back to'),
        row('Follows per 1,000 reached', follows(recent), follows(base), function(v){ return v == null ? '—' : (Math.round(v * 10) / 10).toString(); }, 'New people choosing to stay'),
        row('Reach per post', avgReach(recent), avgReach(base), function(v){ return v == null ? '—' : Math.round(v).toLocaleString('en-IN'); }, 'How far each post travels'),
        { name: 'Posts this week', cur: postsWeek, was: s.cadenceMin, fmt: function(v){ return String(v); }, st: postsWeek >= s.cadenceMin ? 'good' : postsWeek >= s.cadenceMin - 2 ? 'watch' : 'bad', note: 'Target ' + s.cadenceMin + '–' + s.cadenceMax + ' a week' }
      ]
    };
  }
  function scorecard(c){
    const ps = allPieces().filter(function(p){ return p.campaignId === c.id; });
    const posted = ps.filter(function(p){ return p.stage === 'posted'; });
    const ms = allMetrics().filter(function(m){ return m.pieceId && ps.some(function(p){ return p.id === m.pieceId; }); });
    const enq = kind('enquiry').filter(function(e){ return e.campaignId === c.id; }).length +
      X.leads.filter(function(l){ const d = l.data || {}; return d.campaignId === c.id || (c.code && new RegExp('\\b' + c.code + '\\b', 'i').test((d.notes || '') + ' ' + (d.campaign || ''))); }).length;
    const orders = state.orders.filter(function(o){ return counts(o) && o.campaignId === c.id; });
    const revenue = orders.reduce(function(s, o){ try{ return s + orderTotals(o).orderValue; }catch(e){ return s; } }, 0);
    const accounts = newAccounts('0000-00-00', '9999-99-99', accOf(c)).filter(function(o){ return o.campaignId === c.id; }).length;
    const cost = (+c.budget || 0);
    return { pieces: ps.length, posted: posted.length, reach: ms.reduce(function(s, m){ return s + (m.reach || 0); }, 0), sendsRate: rate(ms, 'shares'),
      enquiries: enq, orders: orders.length, revenue: revenue, accounts: accounts,
      perEnquiry: enq ? cost / enq : null, perAccount: accounts ? cost / accounts : null, cost: cost };
  }

  // ---------- gaps, reminders and ideas ----------
  // Home shows both accounts (Daily once it has posts); the Marketing tab shows the one that is open.
  function needs(){
    if(!X.loaded || X.missing) return [];
    const two = pieces('daily').length > 0;
    return needsFor('india', two ? 'Instagram India' : 'Instagram').concat(two ? needsFor('daily', 'Instagram Daily') : [], assetNeeds());
  }
  function needsFor(acc, who){
    const out = [], t = today(), s = settings(acc), ps = pieces(acc);
    const next7 = ps.filter(function(p){ const d = dayOf(p.postAt); return d >= t && d < addDays(t, 7) && p.stage !== 'idea'; }).length;
    if(next7 < s.cadenceMin) out.push({ level: 1, rank: 2, score: s.cadenceMin - next7, text: who + ': ' + next7 + ' post' + (next7 === 1 ? '' : 's') + ' planned for the next 7 days (target ' + s.cadenceMin + '–' + s.cadenceMax + ')', act: 'tab', id: 'marketing', btn: 'Plan' });
    const late = ps.filter(function(p){ return p.postAt && dayOf(p.postAt) < t && ['scheduled', 'posted'].indexOf(p.stage) === -1 && p.stage !== 'idea'; });
    if(late.length) out.push({ level: 1, rank: 2, score: late.length, text: late.length + ' ' + who + ' post' + (late.length === 1 ? ' is' : 's are') + ' past their date and not scheduled', act: 'tab', id: 'marketing', btn: 'Pipeline' });
    const stuck = ps.filter(function(p){ return (p.stage === 'shoot' && p.shootBy && p.shootBy < t) || (p.stage === 'edit' && p.editBy && p.editBy < t); });
    if(stuck.length) out.push({ level: 2, rank: 1, score: stuck.length, text: (who === 'Instagram' ? '' : who + ': ') + stuck.length + ' shoot or edit deadline' + (stuck.length === 1 ? '' : 's') + ' missed', act: 'tab', id: 'marketing', btn: 'Pipeline' });
    const h = health(acc);
    if(ps.some(function(p){ return p.stage === 'posted'; }) && (!h.lastImport || h.lastImport < addDays(t, -8))) out.push({ level: 2, rank: 2, score: 1, text: who + ' results not imported this week', act: 'tab', id: 'marketing', btn: 'Import' });
    return out;
  }
  // The asset library is shared by both accounts.
  function assetNeeds(){
    const n = kind('asset').filter(function(a){ return a.status === 'review'; }).length;
    return n ? [{ level: 2, rank: 1, score: n, text: n + ' asset' + (n === 1 ? '' : 's') + ' waiting for approval', act: 'tab', id: 'marketing', btn: 'Assets' }] : [];
  }

  function approveChecks(p){
    const html = '<p class="mk-dim">Approve “' + esc(p.title || 'this reel') + '” once all of these are true.</p>' +
      CHECKS.map(function(c){ return '<label class="mk-check"><input type="checkbox" name="ck_' + c[0] + '"> ' + esc(c[1]) + '</label>'; }).join('');
    openModal('Before approving', html, async function(f){
      if(CHECKS.some(function(c){ return !f('ck_' + c[0]); })){ showNoticeModal('Tick every check, or fix the reel first.'); return false; }
      const r = Object.assign(ready(p), { approved: true, approvedBy: (typeof cloud !== 'undefined' && cloud.email) || '', approvedAt: new Date().toISOString(), checks: CHECKS.map(function(c){ return c[0]; }) });
      if(!await save('piece', Object.assign({}, p, { ready: r }))) return false;
      showToast('Approved');
    });
  }

  // ---------- results and verdicts, one reel at a time ----------
  // Imported numbers and numbers typed in from Insights: whichever is newer wins.
  function resultsOf(p){
    const ms = allMetrics().filter(function(m){ return m.pieceId === p.id; }).sort(function(a, b){ return (b.importedAt || '').localeCompare(a.importedAt || ''); });
    const imp = ms[0], man = p.results;
    if(imp && (!man || dayOf(imp.importedAt) >= (man.at || ''))) return Object.assign({ src: 'import' }, imp);
    return man ? Object.assign({ src: 'manual' }, man) : null;
  }
  function enqOf(p){ return kind('enquiry').filter(function(e){ return e.pieceId === p.id; }).length; }
  function per1k(r){ const base = r && (r.reach || r.views); return base ? (r.follows || 0) / base * 1000 : null; }
  function verdict(p){
    const r = resultsOf(p), posted = dayOf(p.postAt), age = posted ? Math.floor((new Date(today()) - new Date(posted)) / DAY) : 0, f = per1k(r);
    if(enqOf(p)) return { k: 'repeat', t: 'Repeat', why: 'Brought a trade enquiry' };
    if(!r) return { k: 'none', t: 'Add numbers', why: 'No results yet' };
    if(age < 7) return { k: 'wait', t: 'Check ' + fmt(addDays(posted, 7)), why: 'Verdicts come after 7 days' };
    if((r.views || 0) < 1000) return { k: 'hook', t: 'Fix the hook', why: 'Under 1,000 views' + (f >= 2 ? ', but it converts well: keep the content, change the first second' : ': the first second isn’t stopping people') };
    if(f != null && f >= 2) return { k: 'repeat', t: 'Repeat', why: '2+ follows per 1,000 reached' };
    return { k: 'offer', t: 'Change the offer', why: 'Seen, but few follows and no enquiries' };
  }
  function n0(v){ return v == null || v === '' ? '—' : Math.round(v).toLocaleString('en-IN'); }
  function resultsHtml(){
    const list = pieces().filter(function(p){ return p.stage === 'posted'; }).sort(function(a, b){ return (b.postAt || '').localeCompare(a.postAt || ''); });
    if(!list.length) return '<div class="panel"><p class="mk-dim">Nothing posted on ' + esc(handle(V.account)) + ' yet. Mark a reel as posted from Today, then add its numbers here.</p></div>';
    const rows = list.map(function(p){
      const r = resultsOf(p), v = verdict(p), f = per1k(r), e = enqOf(p);
      return '<tr><td>' + esc(fmt(p.postAt)) + '</td><td><button class="mk-wt" data-mk="edit-piece" data-id="' + esc(p.id) + '"><b>' + esc(p.title || 'Untitled') + '</b></button>' +
        (p.permalink ? '<a class="mk-dim" href="' + esc(p.permalink) + '" target="_blank" rel="noopener">open</a>' : '<span class="mk-bad">no link</span>') + ' ' + playBtn(p) + '</td>' +
        '<td>' + n0(r && r.views) + '</td><td>' + n0(r && r.reach) + '</td><td>' + (f == null ? '—' : (Math.round(f * 10) / 10)) + '</td><td>' + n0(r && r.saves) + '</td><td>' + n0(r && r.shares) + '</td><td>' + (e || '—') + '</td>' +
        '<td><span class="mk-verdict v-' + v.k + '" title="' + esc(v.why) + '">' + esc(v.t) + '</span><div class="mk-dim mk-why">' + esc(v.why) + '</div></td>' +
        '<td class="mk-ra"><button class="mk-btn" data-mk="res-add" data-id="' + esc(p.id) + '">' + (r ? 'Update numbers' : 'Add numbers') + '</button>' +
        (v.k === 'repeat' || v.k === 'hook' ? '<button class="mk-btn" data-mk="again" data-id="' + esc(p.id) + '">' + (v.k === 'repeat' ? 'Make another like this' : 'Remake with a new hook') + '</button>' : '') + '</td></tr>';
    }).join('');
    return '<div class="panel"><div class="mk-res-wrap"><table class="mk-res"><thead><tr><th>Posted</th><th>Reel</th><th>Views</th><th>Reach</th><th>Follows / 1,000</th><th>Saves</th><th>Shares</th><th>Enquiries</th><th>Verdict</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="mk-dim">Numbers come from the weekly import, or type them in from the reel’s Insights. Repeat: 2+ follows per 1,000 reached or a trade enquiry. Fix the hook: under 1,000 views. Change the offer: seen, but few follows.</p></div>';
  }
  function addResults(p){
    const r = p.results || {};
    const html = '<p class="mk-dim">From the reel’s Insights on Instagram.</p><div class="mk-3">' + inp('views', 'Views', r.views, 'number') + inp('reach', 'Accounts reached', r.reach, 'number') + inp('follows', 'Follows', r.follows, 'number') + '</div>' +
      '<div class="mk-3">' + inp('saves', 'Saves', r.saves, 'number') + inp('shares', 'Shares', r.shares, 'number') + inp('likes', 'Likes', r.likes, 'number') + '</div>';
    openModal('Results · ' + (p.title || 'reel'), html, async function(f){
      const res = { at: today() }; ['views', 'reach', 'follows', 'saves', 'shares', 'likes'].forEach(function(k){ const v = f(k); res[k] = v === '' ? null : Math.max(0, +v || 0); });
      if(res.views == null){ showNoticeModal('Add at least the views.'); return false; }
      if(!await save('piece', Object.assign({}, p, { results: res }))) return false;
      showToast('Numbers saved');
    });
  }

  // ---------- watch the finished video ----------
  function driveId(u){ const m = String(u || '').match(/\/d\/([\w-]{10,})/) || String(u || '').match(/[?&]id=([\w-]{10,})/); return m ? m[1] : ''; }
  function playBtn(p){ return p.videoUrl ? '<button class="mk-play" data-mk="play" data-id="' + esc(p.id) + '" title="Play the finished video">▶ Play</button>' : ''; }
  function playVideo(p){
    if(!p || !p.videoUrl) return;
    let v = document.getElementById('mkViewer');
    if(!v){ v = document.createElement('div'); v.id = 'mkViewer'; v.className = 'mk-viewer'; document.body.appendChild(v);
      v.addEventListener('click', function(e){ if(e.target === v || e.target.closest('[data-mkv=close]')){ v.classList.remove('on'); v.innerHTML = ''; } });
      document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && v.classList.contains('on')){ v.classList.remove('on'); v.innerHTML = ''; } }); }
    const id = driveId(p.videoUrl), url = esc(p.videoUrl);
    const media = id ? '<iframe src="https://drive.google.com/file/d/' + id + '/preview" allow="autoplay; fullscreen" allowfullscreen></iframe>'
      : '<video src="' + url + '" controls autoplay playsinline></video>';
    v.innerHTML = '<div class="mk-vbox"><div class="mk-vh"><b>' + esc(p.title || 'Video') + '</b><button class="mk-x" data-mkv="close" aria-label="Close">✕</button></div>' + media +
      '<div class="mk-vf"><a href="' + url + '" target="_blank" rel="noopener">Open in ' + (id ? 'Drive' : 'a new tab') + '</a>' + (id ? '<span class="mk-dim">Won’t play? Sign in to Google, or ask for access to the file.</span>' : '') + '</div></div>';
    v.classList.add('on');
  }

  // ---------- today: post from here ----------
  function todayHtml(){
    const t = today(), ps = pieces();
    const due = ps.filter(function(p){ return dayOf(p.postAt) === t && p.stage !== 'idea'; }).sort(function(a, b){ return (a.postAt || '').localeCompare(b.postAt || ''); });
    const next = ps.filter(function(p){ return dayOf(p.postAt) > t && p.stage !== 'posted' && p.stage !== 'idea'; }).sort(function(a, b){ return (a.postAt || '').localeCompare(b.postAt || ''); }).slice(0, 4);
    const late = ps.filter(function(p){ const d = dayOf(p.postAt); return d && d < t && ['review', 'scheduled'].indexOf(p.stage) !== -1; });
    const numbers = ps.filter(function(p){ const d = dayOf(p.postAt); return p.stage === 'posted' && d && d <= addDays(t, -2) && d >= addDays(t, -14) && !resultsOf(p); });
    let h = '<div class="mk-today">';
    h += due.length ? due.map(todayCard).join('') : '<div class="panel"><b>Nothing planned for today on ' + esc(handle(V.account)) + '.</b><p class="mk-dim">' + (next.length ? 'Next up: ' + esc(next[0].title || 'Untitled') + ', ' + esc(fmt(next[0].postAt)) + '. Move it to today, or post something else.' : 'Add a reel for today, or pick one from Ideas.') + '</p><button class="mk-btn primary" data-mk="day" data-d="' + t + '" data-stage="review">+ Post for today</button></div>';
    h += '</div><div class="mk-grid">';
    h += '<div class="panel"><div class="panel-title">Next up</div>' + (next.length ? next.map(pieceRow).join('') : '<p class="mk-dim">Nothing planned after today.</p>') + '</div>';
    h += '<div class="panel"><div class="panel-title">Needs you</div>' +
      (late.length ? late.map(function(p){ return '<div class="mk-prow" data-mk="edit-piece" data-id="' + esc(p.id) + '"><span class="mk-cdot" style="background:var(--red)"></span><b>' + esc(p.title || 'Untitled') + '</b><span class="mk-dim">Was due ' + esc(fmt(p.postAt)) + '. Posted? Mark it, or move the date.</span><span class="mk-stage st-' + p.stage + '">' + esc(label(STAGES, p.stage)) + '</span></div>'; }).join('') : '') +
      (numbers.length ? numbers.map(function(p){ return '<div class="mk-prow" data-mk="res-add" data-id="' + esc(p.id) + '"><span class="mk-cdot" style="background:var(--amber)"></span><b>' + esc(p.title || 'Untitled') + '</b><span class="mk-dim">Posted ' + esc(fmt(p.postAt)) + ': add its numbers from Insights</span><span class="mk-stage">Numbers</span></div>'; }).join('') : '') +
      (!late.length && !numbers.length ? '<p class="mk-dim">All caught up.</p>' : '') + '</div></div>';
    return h;
  }
  function todayCard(p){
    const r = ready(p), done = p.stage === 'posted', time = String(p.postAt || '').slice(11, 16);
    return '<div class="panel mk-tcard' + (done ? ' done' : isReady(p) ? ' ready' : '') + '"><div class="mk-th"><div><b>' + esc(p.title || 'Untitled') + '</b><div class="mk-dim">' + esc([time ? 'Today ' + time : 'Today', p.format, label(STAGES, p.stage)].filter(Boolean).join(' · ')) + '</div></div>' +
      (done ? '<span class="mk-verdict v-repeat">Posted</span>' : isReady(p) ? '<span class="mk-verdict v-repeat">Ready</span>' : '<span class="mk-verdict v-hook">Not approved</span>') + '</div>' +
      (p.caption ? '<div class="mk-cap">' + esc(p.caption) + '</div>' : '<p class="mk-bad">No caption yet.</p>') +
      (done ? '' : '<div class="mk-ticks mk-ticks-row">' + READY.map(function(k){ return '<label class="mk-tick"><input type="checkbox" data-mk-tick="' + k[0] + '" data-id="' + esc(p.id) + '"' + (r[k[0]] ? ' checked' : '') + '> ' + k[1] + '</label>'; }).join('') + '</div>') +
      '<div class="mk-row-a">' + (p.videoUrl ? '<button class="mk-btn primary" data-mk="play" data-id="' + esc(p.id) + '">▶ Play video</button>' : '<button class="mk-btn" data-mk="edit-piece" data-id="' + esc(p.id) + '">Add video link</button>') +
      (p.caption ? '<button class="mk-btn" data-mk="copy-cap" data-id="' + esc(p.id) + '">Copy caption</button>' : '') +
      (done ? (p.permalink ? '<a class="mk-btn" href="' + esc(p.permalink) + '" target="_blank" rel="noopener">View on Instagram</a>' : '<button class="mk-btn primary" data-mk="mark-posted" data-id="' + esc(p.id) + '">Add Instagram link</button>') : '<button class="mk-btn primary" data-mk="mark-posted" data-id="' + esc(p.id) + '">Mark posted</button>') +
      '<button class="mk-btn" data-mk="edit-piece" data-id="' + esc(p.id) + '">Edit</button></div></div>';
  }
  function markPosted(p){
    const now = new Date(), local = iso(now) + 'T' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    const html = (isReady(p) || p.stage === 'posted' ? '' : '<p class="mk-bad">This reel isn’t approved yet.</p>') +
      inp('permalink', 'Instagram link', p.permalink, 'url', 'https://www.instagram.com/reel/…') + inp('postedAt', 'Posted at', p.stage === 'posted' && p.postAt ? String(p.postAt).slice(0, 16) : local, 'datetime-local') +
      '<p class="mk-dim">The link lets imported results match this reel. Copy it from the reel’s ⋯ menu.</p>';
    openModal('Mark posted', html, async function(f){
      const link = f('permalink');
      if(link && !/instagram\.com\//i.test(link)){ showNoticeModal('That doesn’t look like an Instagram link.'); return false; }
      if(!await save('piece', Object.assign({}, p, { stage: 'posted', permalink: link, postAt: f('postedAt') || local }))) return false;
      showToast(link ? 'Marked posted' : 'Marked posted. Add the link later so results match');
    });
  }

  // ---------- ready to post: footage, caption, approved ----------
  function ready(p){ return Object.assign({ footage: false, caption: false, approved: false }, p.ready); }
  function isReady(p){ const r = ready(p); return r.footage && r.caption && r.approved; }
  // Approval covers the footage and caption as they were, so changing either one clears it.
  async function tick(p, k){
    const r = ready(p), on1 = !r[k];
    if(on1 && k === 'caption' && !String(p.caption || '').trim()){ showToast('Write the caption first'); editPiece(p); return; }
    if(on1 && k === 'approved' && !(r.footage && r.caption)){ showToast('Tick footage and caption before approving'); return; }
    if(on1 && k === 'approved'){ approveChecks(p); return; }
    r[k] = on1;
    if(k === 'approved'){ r.approvedBy = on1 ? ((typeof cloud !== 'undefined' && cloud.email) || '') : ''; r.approvedAt = on1 ? new Date().toISOString() : ''; }
    else if(!on1 && r.approved){ r.approved = false; r.approvedBy = ''; r.approvedAt = ''; showToast('Approval removed: ' + label(READY, k).toLowerCase() + ' is no longer ready'); }
    if(!await save('piece', Object.assign({}, p, { ready: r }))){ const i = X.docs.findIndex(function(d){ return d.id === p.id; }); if(i !== -1) X.docs[i] = Object.assign({}, X.docs[i], { data: p }); }
    render();
  }
  function ideas(){
    const t = today(), s = settings(), dis = s.dismissed || {}, ps = pieces(), out = [];
    const featured = {}; ps.forEach(function(p){ if(p.product && dayOf(p.postAt || p.created) > addDays(t, -120)) featured[p.product.toLowerCase()] = 1; });
    (state.productCatalog || []).filter(function(c){ return c.name && !featured[c.name.toLowerCase()]; }).slice(-40).reverse().slice(0, 5).forEach(function(c){
      out.push({ id: 'new:' + c.id, kind: 'Never featured', title: 'Feature ' + c.name, why: 'In the catalogue but not in any post for 4 months.', product: c.name, format: 'Reel', phase: 'awareness' });
    });
    state.orders.filter(function(o){ const d = o.deliveryDate || o.productionDoneDate || ''; return ['production_done', 'delivered'].indexOf(o.status) !== -1 && d >= addDays(t, -21); })
      .map(function(o){ return { o: o, q: (o.products || []).reduce(function(s, p){ return s + (+p.qty || 0); }, 0) }; })
      .filter(function(x){ return x.q >= 50; }).sort(function(a, b){ return b.q - a.q; }).slice(0, 3).forEach(function(x){
        const top = (x.o.products || []).slice().sort(function(a, b){ return (b.qty || 0) - (a.qty || 0); })[0] || {};
        out.push({ id: 'big:' + x.o.id, kind: 'Big order finished', title: 'Behind the scenes: ' + x.q + ' pieces of ' + (top.name || 'an order') + ' leaving the farm', why: (x.o.displayId || '') + '. Ask the client before naming them.', product: top.name || '', format: 'Reel', phase: 'engagement' });
      });
    const sold = {};
    state.orders.filter(function(o){ return counts(o) && orderDay(o) >= addDays(t, -30); }).forEach(function(o){ (o.products || []).forEach(function(p){ if(p.name) sold[p.name] = (sold[p.name] || 0) + (+p.qty || 0); }); });
    Object.keys(sold).sort(function(a, b){ return sold[b] - sold[a]; }).slice(0, 3).forEach(function(n){
      out.push({ id: 'top:' + n.toLowerCase(), kind: 'Top seller', title: n + ': our bestseller this month', why: sold[n] + ' pieces ordered in the last 30 days.', product: n, format: 'Reel', phase: 'conversion' });
    });
    if(window.TTUpsell){
      try{
        const cross = {};
        window.TTUpsell.analyse().opps.filter(function(x){ return x.type === 'cross'; }).forEach(function(x){ const n = x.title.replace(/^Offer /, ''); cross[n] = (cross[n] || 0) + 1; });
        Object.keys(cross).sort(function(a, b){ return cross[b] - cross[a]; }).slice(0, 2).forEach(function(n){
          out.push({ id: 'up:' + n.toLowerCase(), kind: 'Upsell pick', title: 'Why dealers add ' + n, why: cross[n] + ' client' + (cross[n] === 1 ? '' : 's') + ' are likely to add it (Upsell analysis).', product: n, format: 'Carousel', phase: 'conversion' });
        });
      }catch(e){}
    }
    return out.filter(function(i){ return !dis[i.id]; });
  }

  // ---------- the quarter's reels (Daily) ----------
  // The words live in marketing-plan.js. Posts made from it carry plan (which quarter) and slot (which type of reel).
  const PLAN = window.TT_REEL_PLAN || null;
  const TAGS = '#fidgetclicker #stallbusiness #threadtribe';
  function planTag(){ const p = pieces('daily').find(function(x){ return x.campaignId && x.stage === 'idea' && /STALL/.test(x.cta || ''); }); return p ? p.campaignId : ''; }
  function fromRow(r, id){
    const line = r[5] ? r[5] + (r[6] === 'NAME' ? '\n\nprinted to order, made in India.\n\nDM \'NAME\' to order.\n\n' : '\n\nMOQ is 100, mix any designs. printed to order, made in India.\n\nDM \'' + r[6] + '\' for the catalog.\n\n') + TAGS : '';
    return { id: id, account: PLAN.account, title: r[2], hook: r[3], shootSetup: r[4], caption: line, cta: 'DM ' + r[6], notes: r[7] || '', format: 'Reel', voice: 'Brand',
      phase: r[1] === 'order' ? 'conversion' : r[1] === 'range' ? 'awareness' : 'engagement', created: today(), campaignId: planTag() };
  }
  function weekOf(i){ return addDays(PLAN.start, 7 * i); }
  // A planned post is ready to film. The first week is filmed on its own Monday and edited on the Tuesday.
  function placed(d, type, day, shootBy, editBy){
    const cap = PLAN.withKeywords(d.caption, d.title, type);
    return Object.assign({}, d, { caption: cap, stage: 'shoot', plan: PLAN.id, slot: type, postAt: day + 'T' + PLAN.time, shootBy: shootBy, editBy: editBy, replacedOn: '', ready: Object.assign(ready(d), { caption: !!String(d.caption || '').trim(), approved: false }) });
  }
  function planPosts(){
    const out = [];
    PLAN.weeks.forEach(function(w, i){
      const mon = weekOf(i);
      w.posts.forEach(function(r){
        const own = r[2] && r[2].use, have = own ? byId(own) : null;
        if(have && (have.stage !== 'idea' || have.postAt)) return;   // already being made, or dated by hand
        const d = have || (own ? { id: 'rp_' + PLAN.id + '_' + r[0], account: PLAN.account, title: r[3], format: 'Reel', voice: 'Brand', phase: 'engagement', created: today() } : fromRow(r, 'rp_' + PLAN.id + '_' + r[0]));
        out.push(placed(d, r[1], addDays(mon, PLAN.types[r[1]].day), i ? addDays(mon, PLAN.shoot) : mon, i ? addDays(mon, PLAN.edit) : addDays(mon, 1)));
      });
    });
    return out;
  }
  function planned(){ return PLAN ? pieces(PLAN.account).filter(function(p){ return p.plan === PLAN.id; }) : []; }
  function canReplace(p){ return !!PLAN && accOf(p) === PLAN.account && !!p.postAt && ['idea', 'script', 'shoot'].indexOf(p.stage) !== -1 && !p.videoUrl && !ready(p).footage; }
  function replaceBtn(p){ return canReplace(p) ? '<button class="mk-play mk-swap" data-mk="swap" data-id="' + esc(p.id) + '">↻ Replace idea</button>' : ''; }
  // Ideas not used yet: the same type first, then the undated ones in the pipeline, then the other types.
  function spares(type){
    const own = PLAN.spares.map(function(r){ return { type: r[1], d: fromRow(r, 'rs_' + PLAN.id + '_' + r[0]) }; }).filter(function(x){ return !byId(x.d.id); });
    const inPlan = {}; if(!planned().length) PLAN.weeks.forEach(function(w){ w.posts.forEach(function(r){ if(r[2].use) inPlan[r[2].use] = 1; }); });
    const loose = pieces(PLAN.account).filter(function(p){ return p.stage === 'idea' && !p.postAt && !p.replacedOn && p.hook && !inPlan[p.id]; }).map(function(p){ return { type: 'range', d: p }; });
    const all = own.concat(loose);
    return all.filter(function(x){ return x.type === type; }).concat(all.filter(function(x){ return x.type !== type; }));
  }
  function swapIdea(p){
    const type = p.slot || 'range', list = spares(type); let at = 0;
    if(!list.length){ showNoticeModal('No spare ideas left. Open the post and write your own.'); return; }
    function body(){
      return '<p class="mk-dim">Now, on ' + esc(fmt(p.postAt)) + ': <b>' + esc(p.title || 'Untitled') + '</b></p>' + list.slice(at, at + 3).map(function(x, i){
        return '<label class="mk-pick"><input type="radio" name="pick" value="' + (at + i) + '"' + (i ? '' : ' checked') + '><span><b>' + esc(x.d.title) + '</b><i>“' + esc(x.d.hook) + '”</i><small>' + esc(PLAN.types[x.type].name) + ' · ' + esc(x.d.shootSetup || '') + '</small></span></label>'; }).join('') +
        '<p class="mk-dim">The new idea takes this date and its deadlines. The old one goes back to Ideas in the Pipeline.</p>';
    }
    openModal('Replace idea', body(), async function(){
      const el = modal.querySelector('[name=pick]:checked'); if(!el) return false;
      const cur = byId(p.id);
      if(!cur || !canReplace(cur)){ showNoticeModal('This reel has moved on since you opened it, so it wasn’t replaced.'); return; }
      const next = Object.assign(placed(list[+el.value].d, type, dayOf(cur.postAt), cur.shootBy || '', cur.editBy || ''), { postAt: cur.postAt, plan: cur.plan || '' });
      const old = Object.assign({}, cur, { stage: 'idea', postAt: '', shootBy: '', editBy: '', plan: '', replacedOn: today() });
      if(!await saveMany([next, old])) return false;
      showToast('Idea replaced');
    }, list.length > 3 ? '<button class="mk-btn" data-mkm="more">Show 3 more</button>' : '', { save: 'Use this idea', more: function(){ at = at + 3 >= list.length ? 0 : at + 3; return body(); } });
  }
  async function addPlan(){
    const t = today(), list = planPosts().filter(function(p){ return dayOf(p.postAt) >= t; });
    if(planned().length || !list.length) return;
    if(await saveMany(list)) showToast(list.length + ' reels added to the calendar');
    render();
  }
  function quarterHtml(){
    if(!PLAN) return '';
    const live = planned(), isLive = live.length > 0, t = today(), ps = isLive ? pieces(PLAN.account).filter(function(p){ return p.postAt && !(p.stage === 'idea' && !p.plan); }) : planPosts().filter(function(p){ return dayOf(p.postAt) >= t; });
    const filmed = live.filter(function(p){ return p.stage === 'posted' || p.videoUrl || ready(p).footage; }).length, posted = live.filter(function(p){ return p.stage === 'posted'; }).length;
    let h = '<div class="panel"><div class="mk-q-h"><div><b>' + esc(PLAN.name) + '</b><div class="mk-dim">' + (isLive ? live.length + ' reels planned · ' + filmed + ' filmed · ' + posted + ' posted' : ps.length + ' reels ready to add. Nothing is on the calendar yet.') + '</div></div>' +
      (isLive ? '' : ps.length ? '<button class="mk-btn primary" data-mk="plan-add">Add ' + ps.length + ' reels to the calendar</button>' : '') + '</div>' +
      '<div class="mk-q-types">' + Object.keys(PLAN.types).map(function(k){ const y = PLAN.types[k]; return '<div><b>' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][y.day] + ' · ' + esc(y.name) + '</b><span class="mk-dim">' + esc(y.why) + '</span></div>'; }).join('') + '</div>' +
      '<p class="mk-dim">Making them: film next week’s reels together on Tuesday, edit by Thursday, approve on Saturday.</p></div>';
    PLAN.weeks.forEach(function(w, i){
      const mon = weekOf(i), end = addDays(mon, 7), list = ps.filter(function(p){ const d = dayOf(p.postAt); return d >= mon && d < end; }).sort(function(a, b){ return a.postAt.localeCompare(b.postAt); });
      const now = t >= mon && t < end;
      h += '<section class="mk-q-w' + (now ? ' now' : '') + '"><div class="mk-q-wh"><b>' + esc(w.theme) + '</b><span class="mk-dim">' + fmt(mon) + ' – ' + fmt(addDays(mon, 6)) + ' · film by ' + fmt(i ? addDays(mon, PLAN.shoot) : mon) + '</span></div><div class="mk-q-row">' +
        (list.length ? list.map(function(p){
          const y = PLAN.types[p.slot];
          return '<div class="mk-wc st-' + p.stage + (isReady(p) ? ' ready' : '') + '"><' + (isLive ? 'button data-mk="edit-piece" data-id="' + esc(p.id) + '"' : 'div') + ' class="mk-wt"><span class="mk-dim">' + esc(fmt(p.postAt)) + (y ? ' · ' + esc(y.name) : '') + '</span><b>' + esc(p.title || 'Untitled') + '</b>' + (p.hook ? '<span class="mk-dim">“' + esc(p.hook) + '”</span>' : '') + '</' + (isLive ? 'button' : 'div') + '>' +
            (isLive ? playBtn(p) + (replaceBtn(p) || '<span class="mk-dim">' + esc(p.stage === 'shoot' && ready(p).footage ? 'Filmed' : label(STAGES, p.stage)) + '</span>') : '') + '</div>';
        }).join('') : '<p class="mk-dim">No reels this week.</p>') + '</div></section>';
    });
    return h;
  }

  // ---------- campaign templates ----------
  function templates(){
    const custom = kind('template');
    return TEMPLATES.map(function(t){ return custom.find(function(c){ return c.id === 'tpl_' + t.id; }) || Object.assign({}, t, { id: 'tpl_' + t.id }); })
      .concat(custom.filter(function(c){ return !TEMPLATES.some(function(t){ return 'tpl_' + t.id === c.id; }); }));
  }
  async function applyTemplate(c, tplId){
    const tpl = templates().find(function(t){ return t.id === tplId; }); if(!tpl || !c.start) return 0;
    let n = 0;
    for(const st of tpl.steps){
      const day = addDays(c.start, st[0]);
      await save('piece', { title: st[4].replace(/\{p\}/g, c.product || c.name), stage: 'script', campaignId: c.id, format: st[1], voice: st[2], phase: st[3],
        account: accOf(c), product: c.product || '', postAt: day + 'T20:00', shootBy: addDays(day, -3), editBy: addDays(day, -1), cta: c.code ? 'WhatsApp link with ' + c.code : '', created: today() });
      n++;
    }
    return n;
  }

  // ---------- CSV import ----------
  function parseCSV(text){
    const rows = []; let row = [], cell = '', q = false;
    text = text.replace(/^﻿/, '');
    for(let i = 0; i < text.length; i++){
      const ch = text[i];
      if(q){ if(ch === '"'){ if(text[i + 1] === '"'){ cell += '"'; i++; } else q = false; } else cell += ch; }
      else if(ch === '"') q = true;
      else if(ch === ',' || ch === '\t'){ row.push(cell); cell = ''; }
      else if(ch === '\n' || ch === '\r'){ if(ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if(cell || row.length){ row.push(cell); rows.push(row); }
    const head = (rows.shift() || []).map(function(h){ return h.trim().toLowerCase(); });
    return rows.filter(function(r){ return r.some(function(c){ return c.trim(); }); }).map(function(r){ const o = {}; head.forEach(function(h, i){ o[h] = (r[i] || '').trim(); }); return o; });
  }
  function col(row, names){ for(const n of names){ for(const k in row){ if(k === n || k.indexOf(n) === 0) return row[k]; } } return ''; }
  function num(v){ const n = parseFloat(String(v || '').replace(/,/g, '')); return isFinite(n) ? n : 0; }
  function parseWhen(v){
    v = String(v || '').trim(); if(!v) return '';
    let m = v.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/);
    if(m) return m[1] + '-' + m[2] + '-' + m[3] + (m[4] ? 'T' + m[4].padStart(2, '0') + ':' + m[5] : '');
    m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/); // Meta exports use MM/DD/YYYY
    if(m) return m[3] + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0') + (m[4] ? 'T' + m[4].padStart(2, '0') + ':' + m[5] : '');
    const d = new Date(v); return isNaN(d) ? '' : iso(d);
  }
  // Meta Business Suite > Insights > Content > Export: one row per post.
  async function importResults(text){
    const rows = parseCSV(text), now = new Date().toISOString();
    let added = 0, matched = 0; const by = {}, skipped = {};
    for(const r of rows){
      const link = col(r, ['permalink', 'link']), pid = col(r, ['post id', 'media id', 'id']) || link;
      if(!pid) continue;
      // The export names the account on each row; trust that over the account that happens to be open.
      const user = col(r, ['account username']).replace(/^@/, '').toLowerCase();
      const known = ACCOUNTS.find(function(a){ return a[2] === '@' + user; });
      if(user && !known){ skipped[user] = (skipped[user] || 0) + 1; continue; }
      const acc = known ? known[0] : V.account, ps = pieces(acc);
      const when = parseWhen(col(r, ['publish time', 'published', 'date', 'created']));
      const m = { id: 'm_' + String(pid).replace(/\W/g, '').slice(-40), account: acc, postId: pid, permalink: link, publishedAt: when, caption: col(r, ['description', 'caption', 'title']).slice(0, 300),
        type: col(r, ['post type', 'type']), reach: num(col(r, ['reach', 'accounts reached'])), views: num(col(r, ['views', 'plays', 'impressions'])),
        likes: num(col(r, ['likes'])), comments: num(col(r, ['comments'])), shares: num(col(r, ['shares', 'sends'])), saves: num(col(r, ['saves'])),
        follows: num(col(r, ['follows'])), importedAt: now };
      const prev = byId(m.id);
      let piece = ps.find(function(p){ return (link && p.permalink === link) || (prev && prev.pieceId === p.id); });
      if(!piece && when) piece = ps.find(function(p){ return !p.permalink && p.postAt && Math.abs(new Date(dayOf(p.postAt)) - new Date(dayOf(when))) <= DAY && ['scheduled', 'posted', 'review'].indexOf(p.stage) !== -1; });
      if(piece){
        m.pieceId = piece.id; matched++;
        if(!piece.permalink || piece.stage !== 'posted'){ piece.permalink = link || piece.permalink; piece.stage = 'posted'; await save('piece', piece); }
      }
      await save('metric', m); added++; by[acc] = (by[acc] || 0) + 1;
    }
    return { added: added, matched: matched, by: by, skipped: skipped };
  }
  // The Notion pipeline export (and an Upbase export with the same columns): Instagram rows only.
  async function importPipeline(text){
    const rows = parseCSV(text); let n = 0;
    for(const r of rows){
      const plat = col(r, ['platforms', 'platform']);
      if(plat && !/insta/i.test(plat)) continue;
      const title = col(r, ['piece', 'title', 'name', 'task']); if(!title) continue;
      const st = col(r, ['stage', 'status']).toLowerCase();
      const stage = (STAGES.find(function(s){ return st.indexOf(s[0]) === 0 || st === s[1].toLowerCase(); }) || ['idea'])[0];
      await save('piece', { account: V.account, title: title, stage: stage, format: /carousel/i.test(col(r, ['format'])) ? 'Carousel' : /static|post/i.test(col(r, ['format'])) ? 'Static' : 'Reel',
        voice: /founder/i.test(col(r, ['voice'])) ? 'Founder' : 'Brand', phase: 'awareness', pillar: col(r, ['pillar']), product: /^none$/i.test(col(r, ['product'])) ? '' : col(r, ['product']),
        postAt: parseWhen(col(r, ['ig date', 'instagram date', 'post date', 'date', 'due'])), hook: col(r, ['hook']), shootSetup: col(r, ['shoot setup', 'shoot']),
        notes: [col(r, ['dependency']) ? 'Needs: ' + col(r, ['dependency']) : '', col(r, ['notes', 'description'])].filter(Boolean).join('\n'), created: today() });
      n++;
    }
    return n;
  }

  // ---------- view ----------
  function chip(view, text){ return '<button class="mk-tab' + (V.view === view ? ' on' : '') + '" data-mk-view="' + view + '">' + text + '</button>'; }
  function header(){
    let h = '<div class="mk-head"><div><div class="mk-title">Marketing</div><div class="mk-sub">Instagram · ' + handle(V.account) + '</div></div>' +
      '<div class="mk-acc" role="group" aria-label="Instagram account">' + ACCOUNTS.map(function(a){ return '<button data-mk="account" data-id="' + a[0] + '" aria-pressed="' + (V.account === a[0]) + '"' + (V.account === a[0] ? ' class="on"' : '') + '>' + a[1] + '</button>'; }).join('') + '</div>' +
      '<div class="mk-actions"><button class="mk-btn" data-mk="log-enq">+ Log enquiry</button><button class="mk-btn" data-mk="new-piece">+ Post</button><button class="mk-btn primary" data-mk="new-camp">+ Campaign</button></div></div>';
    if(X.missing) h += '<div class="mk-note warn">Marketing isn’t set up in the cloud yet. Run <b>marketing_setup.sql</b> (in ~/PrintFarm/tt-bridge) in Supabase → SQL Editor, then reopen this tab.</div>';
    else if(X.local) h += '<div class="mk-note">Not signed in to cloud sync: marketing data is kept on this device only and isn’t shared with your team.</div>';
    return h + '<div class="mk-tabs">' + chip('overview', 'Overview') + chip('today', 'Today') + chip('week', 'Next week') + (PLAN && V.account === PLAN.account ? chip('quarter', 'Quarter') : '') + chip('results', 'Results') + chip('calendar', 'Calendar') + chip('pipeline', 'Pipeline') + chip('campaigns', 'Campaigns') + chip('assets', 'Assets') + chip('ideas', 'Ideas') + chip('settings', 'Settings') + '</div>';
  }
  function trend(cur, was){ if(was == null) return ''; const d = cur - was; return '<span class="mk-trend ' + (d > 0 ? 'up' : d < 0 ? 'down' : '') + '">' + (d > 0 ? '▲ ' : d < 0 ? '▼ ' : '') + (d === 0 ? 'same as' : Math.abs(d) + (d > 0 ? ' more than' : ' fewer than')) + ' last ' + '</span>'; }
  function overviewHtml(){
    const t = today(), ws = weekStart(t), lastWs = addDays(ws, -7);
    const eNow = enquiriesBetween(ws, addDays(ws, 7)), eWas = enquiriesBetween(lastWs, ws);
    const ms = t.slice(0, 7) + '-01', d = new Date(ms + 'T00:00:00'); d.setMonth(d.getMonth() - 1);
    const lastMs = iso(d), nextMs = (function(){ const x = new Date(ms + 'T00:00:00'); x.setMonth(x.getMonth() + 1); return iso(x); })();
    const aNow = newAccounts(ms, nextMs), aWas = newAccounts(lastMs, ms), h = health(), s = settings();
    let out = '<div class="mk-ns">' +
      '<div class="mk-tile hero"><div class="k">North star · this week</div><div class="v">' + eNow.n + '</div><div class="s">trade enquir' + (eNow.n === 1 ? 'y' : 'ies') + ' from Instagram ' + trend(eNow.n, eWas.n) + 'week</div><div class="s2">' + eNow.logged.length + ' logged · ' + eNow.leads.length + ' Sales-app lead' + (eNow.leads.length === 1 ? '' : 's') + '</div></div>' +
      '<div class="mk-tile hero"><div class="k">This month</div><div class="v">' + aNow.length + '</div><div class="s">new trade account' + (aNow.length === 1 ? '' : 's') + ' from Instagram ' + trend(aNow.length, aWas.length) + 'month</div><div class="s2">' + (aNow.length ? esc(aNow.map(function(o){ return o.clientName || o.displayId; }).slice(0, 3).join(', ')) : 'First orders from Instagram-sourced clients') + '</div></div>' +
    '</div>' + (V.account === 'daily' ? '<p class="mk-dim">Sales-app leads and orders count here only when they’re linked to a Daily campaign.</p>' : '');
    out += '<div class="mk-grid"><div class="panel"><div class="panel-title">Instagram health · last 7 days vs the 30 before</div>';
    if(!h.has) out += '<p class="mk-dim">No post results yet. Once a week, export your posts from Meta Business Suite (Insights → Content → Export) and import the file here.</p>';
    out += '<div class="mk-health">' + h.rows.map(function(r){
      return '<div class="mk-h-r"><span class="mk-dot ' + r.st + '"></span><span class="mk-h-n">' + esc(r.name) + '<i>' + esc(r.note) + '</i></span><span class="mk-h-v">' + r.fmt(r.cur) + '</span><span class="mk-h-w">' + (r.name === 'Posts this week' ? 'target ' + s.cadenceMin : 'was ' + r.fmt(r.was)) + '</span></div>';
    }).join('') + '</div><div class="mk-row-a"><label class="mk-btn">Import post results<input type="file" accept=".csv,text/csv" data-mk-file="results" hidden></label>' +
      (h.lastImport ? '<span class="mk-dim">Last import ' + fmt(h.lastImport) + '</span>' : '') + '</div></div>';
    const nd = needsFor(V.account, 'Instagram').concat(assetNeeds());
    out += '<div class="panel"><div class="panel-title">Needs attention</div>' + (nd.length ? nd.map(function(n){ return '<div class="mk-need"><span class="mk-dot ' + (n.level <= 1 ? 'bad' : 'watch') + '"></span>' + esc(n.text) + '</div>'; }).join('') : '<p class="mk-dim">Nothing waiting. The next 7 days are planned.</p>');
    const up = pieces().filter(function(p){ const d = dayOf(p.postAt); return d >= t && d < addDays(t, 7); }).sort(function(a, b){ return (a.postAt || '').localeCompare(b.postAt || ''); });
    out += '<div class="panel-title" style="margin-top:16px">Next 7 days</div>' + (up.length ? up.map(pieceRow).join('') : '<p class="mk-dim">Nothing planned.</p>') + '</div></div>';
    return out;
  }
  function pieceRow(p){
    const c = campaign(p.campaignId);
    return '<div class="mk-prow" data-mk="edit-piece" data-id="' + p.id + '"><span class="mk-cdot" style="background:' + campColour(c) + '"></span><b>' + esc(p.title || 'Untitled') + '</b>' +
      '<span class="mk-dim">' + fmt(p.postAt) + ' · ' + esc(p.format || '') + (c ? ' · ' + esc(c.name) : '') + '</span><span class="mk-stagebox">' + playBtn(p) + '<span class="mk-stage st-' + p.stage + '">' + esc(label(STAGES, p.stage)) + '</span></span></div>';
  }
  function weekHtml(){
    const s = settings(), t = today(), from = addDays(weekStart(t), 7 * V.weekOff), to = addDays(from, 7);
    const all = pieces().filter(function(p){ const d = dayOf(p.postAt); return d >= from && d < to; }).sort(function(a, b){ return (a.postAt || '').localeCompare(b.postAt || ''); });
    const plan = all.filter(function(p){ return p.stage !== 'idea'; }), todo = plan.filter(function(p){ return p.stage !== 'posted'; });
    const lack = READY.map(function(k){ return [k[1].toLowerCase(), todo.filter(function(p){ return !ready(p)[k[0]]; }).length]; }).filter(function(x){ return x[1]; });
    const name = V.weekOff === 0 ? 'This week' : V.weekOff === 1 ? 'Next week' : fmt(from);
    let h = '<div class="mk-cal-head"><button class="mk-btn" data-mk="week" data-d="-1" aria-label="Week before">‹</button><b>' + esc(name) + '</b><button class="mk-btn" data-mk="week" data-d="1" aria-label="Week after">›</button>' +
      (V.weekOff === 1 ? '' : '<button class="mk-btn" data-mk="week" data-d="0">Next week</button>') + '<span class="mk-dim">' + fmt(from) + ' – ' + fmt(addDays(from, 6)) + '</span></div>';
    h += '<div class="mk-wsum"><span class="' + (plan.length >= s.cadenceMin ? 'ok' : 'low') + '"><b>' + plan.length + '</b> planned, target ' + s.cadenceMin + '–' + s.cadenceMax + '</span>' +
      '<span class="' + (todo.length && !lack.length ? 'ok' : '') + '"><b>' + todo.filter(isReady).length + '</b> of ' + todo.length + ' ready to post</span>' +
      (lack.length ? '<span class="low">Missing: ' + lack.map(function(x){ return x[1] + ' ' + (x[0] === 'approved' ? 'approval' : x[0]) + (x[1] > 1 && x[0] !== 'footage' ? 's' : ''); }).join(', ') + '</span>' : '') + '</div><div class="mk-week">';
    for(let i = 0; i < 7; i++){
      const k = addDays(from, i), list = all.filter(function(p){ return dayOf(p.postAt) === k; });
      h += '<div class="mk-wd' + (k === t ? ' today' : '') + '"><div class="mk-wd-h">' + fmt(k) + '</div>' + list.map(weekCard).join('') +
        '<button class="mk-add" data-mk="day" data-d="' + k + '" data-stage="script">+ Post</button></div>';
    }
    return h + '</div><p class="mk-dim">Ideas (dashed) don’t count as planned. Approve last: changing the footage tick or the caption removes the approval.</p>';
  }
  function weekCard(p){
    const c = campaign(p.campaignId), r = ready(p), time = String(p.postAt || '').slice(11, 16), done = p.stage === 'posted';
    return '<div class="mk-wc st-' + p.stage + (!done && isReady(p) ? ' ready' : '') + '" style="border-left-color:' + campColour(c) + '"><button class="mk-wt" data-mk="edit-piece" data-id="' + esc(p.id) + '"><b>' + esc(p.title || 'Untitled') + '</b>' +
      '<span class="mk-dim">' + esc([time, p.format, label(STAGES, p.stage)].filter(Boolean).join(' · ')) + '</span></button>' + playBtn(p) + replaceBtn(p) +
      (done ? '' : '<div class="mk-ticks">' + READY.map(function(k){ return '<label class="mk-tick"><input type="checkbox" data-mk-tick="' + k[0] + '" data-id="' + esc(p.id) + '"' + (r[k[0]] ? ' checked' : '') + '> ' + k[1] + '</label>'; }).join('') + '</div>' +
        (r.approved && r.approvedAt ? '<span class="mk-dim">Approved ' + fmt(r.approvedAt) + (r.approvedBy ? ' by ' + esc(r.approvedBy.split('@')[0]) : '') + '</span>' : '') +
        (p.stage === 'scheduled' && !isReady(p) ? '<span class="mk-bad">Scheduled but not ready</span>' : '')) + '</div>';
  }
  function calendarHtml(){
    const base = V.month || today().slice(0, 7);
    const first = new Date(base + '-01T00:00:00'), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
    const t = today(), s = settings(), byDay = {};
    pieces().forEach(function(p){ const d = dayOf(p.postAt); if(d) (byDay[d] = byDay[d] || []).push(p); });
    let h = '<div class="mk-cal-head"><button class="mk-btn" data-mk="month" data-d="-1">‹</button><b>' + first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) + '</b><button class="mk-btn" data-mk="month" data-d="1">›</button><button class="mk-btn" data-mk="month" data-d="0">Today</button>' +
      '<span class="mk-legend">' + campaigns().slice(0, 6).map(function(c){ return '<span><i style="background:' + campColour(c) + '"></i>' + esc(c.name) + '</span>'; }).join('') + '</span></div>';
    h += '<div class="mk-cal">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Week'].map(function(n){ return '<div class="mk-cal-h">' + n + '</div>'; }).join('');
    const d = new Date(start);
    for(let w = 0; w < 6; w++){
      let wk = 0;
      for(let i = 0; i < 7; i++){
        const k = iso(d), list = (byDay[k] || []).sort(function(a, b){ return (a.postAt || '').localeCompare(b.postAt || ''); });
        wk += list.filter(function(p){ return p.stage !== 'idea'; }).length;
        h += '<div class="mk-day' + (k.slice(0, 7) !== base ? ' out' : '') + (k === t ? ' today' : '') + '" data-mk="day" data-d="' + k + '"><span class="mk-dn">' + d.getDate() + '</span>' +
          list.map(function(p){ const c = campaign(p.campaignId); return '<div class="mk-chip st-' + p.stage + '" data-mk="edit-piece" data-id="' + p.id + '" style="border-left-color:' + campColour(c) + ';--c:' + campColour(c) + '" title="' + esc(label(STAGES, p.stage) + ' · ' + (p.title || '')) + '">' + esc(p.format === 'Reel' ? '▶ ' : p.format === 'Carousel' ? '▦ ' : '') + esc(p.title || 'Untitled') + '</div>'; }).join('') + '</div>';
        d.setDate(d.getDate() + 1);
      }
      h += '<div class="mk-wk ' + (wk >= s.cadenceMin ? 'ok' : wk ? 'low' : '') + '">' + wk + '<i>/' + s.cadenceMin + '</i></div>';
      if(iso(d).slice(0, 7) > base) break; // next week starts in the following month
    }
    return h + '</div><p class="mk-dim">Tap a day to add a post. The week column counts planned posts against your target of ' + s.cadenceMin + '–' + s.cadenceMax + '.</p>';
  }
  function pipelineHtml(){
    const ps = pieces();
    return '<div class="mk-board">' + STAGES.map(function(st){
      const list = ps.filter(function(p){ return p.stage === st[0]; }).sort(function(a, b){ return (a.postAt || '9').localeCompare(b.postAt || '9'); });
      const shown = st[0] === 'posted' ? list.slice(-12).reverse() : list;
      return '<div class="mk-col"><div class="mk-col-h">' + st[1] + ' <b>' + list.length + '</b></div>' + shown.map(function(p){
        const c = campaign(p.campaignId), late = p.postAt && dayOf(p.postAt) < today() && ['scheduled', 'posted'].indexOf(p.stage) === -1 && p.stage !== 'idea';
        return '<div class="mk-card" data-mk="edit-piece" data-id="' + p.id + '" style="border-left-color:' + campColour(c) + '"><b>' + esc(p.title || 'Untitled') + '</b>' +
          '<span class="' + (late ? 'mk-bad' : 'mk-dim') + '">' + (p.postAt ? fmt(p.postAt) : 'no date') + ' · ' + esc(p.format || '') + ' · ' + esc(p.voice || '') + '</span>' +
          (c ? '<span class="mk-dim">' + esc(c.name) + '</span>' : '') + (p.replacedOn && p.stage === 'idea' ? '<span class="mk-dim">Replaced ' + fmt(p.replacedOn) + '</span>' : '') + (p.videoUrl ? '<div>' + playBtn(p) + '</div>' : '') + '</div>';
      }).join('') + (st[0] === 'idea' ? '<button class="mk-add" data-mk="new-piece">+ Idea</button>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function campaignsHtml(){
    const cs = campaigns();
    if(!cs.length) return '<div class="panel"><p class="mk-dim">No campaigns yet. Start one from a template: Product launch, Festival push, Trade push or Toy drop.</p><button class="mk-btn primary" data-mk="new-camp">+ Campaign</button></div>';
    const s = settings();
    return cs.map(function(c){
      const sc = scorecard(c), waText = 'Hi, I saw the ' + c.name + (c.code ? ' (' + c.code + ')' : '') + ' on Instagram. Please share details.';
      const link = 'https://wa.me/' + waPhone(s.waPhone) + '?text=' + encodeURIComponent(waText);
      function goal(cur, target, name){ if(!target) return ''; const p = Math.min(100, Math.round(cur / target * 100)); return '<div class="mk-goal"><span>' + name + ' <b>' + cur + '</b> / ' + target + '</span><i><i style="width:' + p + '%"></i></i></div>'; }
      return '<div class="panel mk-camp"><div class="mk-camp-h"><span class="mk-cdot" style="background:' + campColour(c) + '"></span><b>' + esc(c.name) + '</b>' +
        '<span class="mk-pill">' + esc(label(PHASES, c.phase)) + '</span><span class="mk-dim">' + fmt(c.start) + (c.end ? ' – ' + fmt(c.end) : '') + '</span>' +
        (c.code ? '<span class="mk-code">' + esc(c.code) + '</span>' : '') +
        '<span class="mk-camp-a"><button class="mk-btn" data-mk="copy" data-v="' + esc(link) + '">Copy WhatsApp link</button><button class="mk-btn" data-mk="edit-camp" data-id="' + c.id + '">Edit</button></span></div>' +
        (c.goal ? '<p class="mk-dim">Goal: ' + esc(c.goal) + '</p>' : '') +
        '<div class="mk-goals">' + goal(sc.enquiries, +c.targetEnquiries || 0, 'Enquiries') + goal(sc.orders, +c.targetOrders || 0, 'Orders') + '</div>' +
        '<div class="mk-sc">' +
          '<div><i>Posts</i><b>' + sc.posted + '/' + sc.pieces + '</b></div>' +
          '<div><i>Reach</i><b>' + sc.reach.toLocaleString('en-IN') + '</b></div>' +
          '<div><i>Sends / reach</i><b>' + pct(sc.sendsRate) + '</b></div>' +
          '<div><i>Enquiries</i><b>' + sc.enquiries + '</b></div>' +
          '<div><i>Orders</i><b>' + sc.orders + '</b></div>' +
          '<div><i>Revenue</i><b>' + money(sc.revenue) + '</b></div>' +
          '<div><i>New accounts</i><b>' + sc.accounts + '</b></div>' +
          '<div><i>Cost / enquiry</i><b>' + (sc.perEnquiry == null ? '—' : money(sc.perEnquiry)) + '</b></div>' +
          '<div><i>Cost / new account</i><b>' + (sc.perAccount == null ? '—' : money(sc.perAccount)) + '</b></div>' +
        '</div>' + (c.keyword ? '<p class="mk-dim">DM keyword: <b>' + esc(c.keyword) + '</b></p>' : '') + '</div>';
    }).join('');
  }
  function assetsHtml(){
    const s = settings(), q = V.assetQ.toLowerCase();
    const list = kind('asset').filter(function(a){
      return (!V.assetSt || a.status === V.assetSt) && (!q || [a.title, a.product, (a.tags || []).join(' '), (campaign(a.campaignId) || {}).name].join(' ').toLowerCase().indexOf(q) !== -1);
    }).sort(function(a, b){ return (b.added || '').localeCompare(a.added || ''); });
    const used = {}; pieces().forEach(function(p){ (p.assetIds || []).forEach(function(id){ (used[id] = used[id] || []).push(p); }); });
    let h = '<div class="mk-a-bar"><input data-mk-q placeholder="Search title, product, tag, campaign" value="' + esc(V.assetQ) + '"><select data-mk-ast><option value="">All statuses</option>' + opts(ASSET_STATUS, V.assetSt) + '</select>' +
      (s.driveFolder ? '<a class="mk-btn" href="' + esc(s.driveFolder) + '" target="_blank" rel="noopener">Open Drive folder</a>' : '') +
      '<button class="mk-btn primary" data-mk="new-asset">+ Add from Drive</button></div>';
    if(!s.driveFolder) h += '<p class="mk-dim">Files live in Google Drive. Add your shared marketing folder in Settings so everyone opens the same place.</p>';
    if(!list.length) return h + '<p class="mk-dim">' + (kind('asset').length ? 'No assets match.' : 'No assets yet. Paste Google Drive links to add them.') + '</p>';
    return h + '<div class="mk-assets">' + list.map(function(a){
      const c = campaign(a.campaignId), th = thumb(a), u = used[a.id] || [];
      return '<div class="mk-asset"><a class="mk-thumb" href="' + esc(a.url) + '" target="_blank" rel="noopener">' + (th ? '<img src="' + esc(th) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<span>' + esc((a.type || 'File').slice(0, 5)) + '</span>') + '</a>' +
        '<div class="mk-asset-b"><b>' + esc(a.title || 'Untitled') + '</b><span class="mk-dim">' + esc([a.product, c && c.name].filter(Boolean).join(' · ') || '—') + '</span>' +
        ((a.tags || []).length ? '<span class="mk-tags">' + a.tags.map(function(t){ return '<i>' + esc(t) + '</i>'; }).join('') + '</span>' : '') +
        '<select data-mk-asset-st="' + a.id + '">' + opts(ASSET_STATUS, a.status) + '</select>' +
        '<span class="mk-dim">' + (u.length ? 'Used in ' + u.length + ' post' + (u.length === 1 ? '' : 's') : 'Not used yet') + ' · <a href="#" data-mk="edit-asset" data-id="' + a.id + '">Edit</a></span></div></div>';
    }).join('') + '</div>';
  }
  function ideasHtml(){
    const list = ideas();
    if(!list.length) return '<div class="panel"><p class="mk-dim">No new ideas from the business right now. They come from new catalogue products, big finished orders, top sellers and the Upsell analysis.</p></div>';
    return '<div class="mk-ideas">' + list.map(function(i){
      return '<div class="panel mk-idea"><span class="mk-pill">' + esc(i.kind) + '</span><b>' + esc(i.title) + '</b><p class="mk-dim">' + esc(i.why) + '</p>' +
        '<div class="mk-row-a"><button class="mk-btn primary" data-mk="idea-add" data-id="' + esc(i.id) + '">Add to pipeline</button><button class="mk-btn" data-mk="idea-skip" data-id="' + esc(i.id) + '">Dismiss</button></div></div>';
    }).join('') + '</div>';
  }
  function settingsHtml(){
    const s = settings();
    let h = '<div class="mk-grid"><div class="panel"><div class="panel-title">Basics</div>' +
      '<label>Shared Google Drive folder</label><input data-mk-set="driveFolder" placeholder="https://drive.google.com/drive/folders/…" value="' + esc(s.driveFolder) + '">' +
      '<label>WhatsApp number for campaign links</label><input data-mk-set="waPhone" value="' + esc(s.waPhone) + '">' +
      '<div class="mk-2"><div><label>' + accName(V.account) + ': posts a week, at least</label><input type="number" min="0" data-mk-set="cadenceMin" value="' + s.cadenceMin + '"></div><div><label>at most</label><input type="number" min="0" data-mk-set="cadenceMax" value="' + s.cadenceMax + '"></div></div>' +
      '<div class="panel-title" style="margin-top:16px">Import</div>' +
      '<p class="mk-dim">Post results: Meta Business Suite → Insights → Content → Export (CSV). Pipeline: the Notion or Upbase content pipeline export (CSV); only Instagram rows are taken.</p>' +
      '<div class="mk-row-a"><label class="mk-btn">Import post results<input type="file" accept=".csv,text/csv" data-mk-file="results" hidden></label><label class="mk-btn">Import pipeline CSV<input type="file" accept=".csv,text/csv" data-mk-file="pipeline" hidden></label></div></div>';
    h += '<div class="panel"><div class="panel-title">Team</div>' + (X.local || X.missing ? '<p class="mk-dim">Sign in to cloud sync (and run the setup) to add your content creator.</p>' :
      (X.team.length ? X.team.map(function(m){ return '<div class="mk-team"><b>' + esc(m.name) + '</b><span class="mk-dim">' + esc(m.email) + ' · ' + esc(m.role) + (m.active ? '' : ' · off') + '</span><button class="mk-btn" data-mk="team-toggle" data-id="' + esc(m.email) + '">' + (m.active ? 'Turn off' : 'Turn on') + '</button></div>'; }).join('') : '<p class="mk-dim">No one yet.</p>') +
      '<div class="mk-2"><input data-mk-team="name" placeholder="Name"><input data-mk-team="email" placeholder="Email they sign in with"></div><select data-mk-team="role">' + opts([['creator', 'Content creator'], ['manager', 'Marketing manager']], 'creator') + '</select><button class="mk-btn primary" data-mk="team-add">Add to team</button>');
    h += '<div class="panel-title" style="margin-top:16px">Campaign templates</div>' + templates().map(function(t){
      return '<details class="mk-tpl"><summary>' + esc(t.name) + ' <span class="mk-dim">' + t.steps.length + ' posts</span></summary><textarea data-mk-tpl="' + esc(t.id) + '" rows="' + (t.steps.length + 1) + '">' +
        esc(t.steps.map(function(st){ return [st[0], st[1], st[2], st[3], st[4]].join(' | '); }).join('\n')) + '</textarea><p class="mk-dim">One post a line: days from the campaign date | format | voice | phase | title ({p} = product).</p></details>';
    }).join('') + '</div></div>';
    return h;
  }

  function render(){
    const root = document.getElementById('marketingRoot'); if(!root) return;
    if(!X.loaded){ root.innerHTML = '<p class="mk-dim">Loading…</p>'; load().then(render); return; }
    if(V.view === 'quarter' && !(PLAN && V.account === PLAN.account)) V.view = 'week';
    const body = V.view === 'quarter' ? quarterHtml() : V.view === 'today' ? todayHtml() : V.view === 'results' ? resultsHtml() : V.view === 'week' ? weekHtml() : V.view === 'calendar' ? calendarHtml() : V.view === 'pipeline' ? pipelineHtml() : V.view === 'campaigns' ? campaignsHtml() :
      V.view === 'assets' ? assetsHtml() : V.view === 'ideas' ? ideasHtml() : V.view === 'settings' ? settingsHtml() : overviewHtml();
    root.innerHTML = header() + body;
  }
  window.renderMarketing = function(){ X.loaded = false; render(); };

  // ---------- forms (one modal for every editor) ----------
  let modal = null;
  function openModal(title, html, onSave, extra, opt){
    opt = opt || {};
    if(!modal){ modal = document.createElement('div'); modal.className = 'mk-modal'; document.body.appendChild(modal); }
    modal.innerHTML = '<div class="mk-box"><div class="mk-box-h"><b>' + esc(title) + '</b><button class="mk-x" data-mkm="close">✕</button></div><div class="mk-box-b">' + html + '</div>' +
      '<div class="mk-box-f">' + (extra || '') + '<span style="flex:1"></span><button class="mk-btn" data-mkm="close">Cancel</button><button class="mk-btn primary" data-mkm="save">' + esc(opt.save || 'Save') + '</button></div></div>';
    modal.classList.add('on');
    modal.onclick = async function(e){
      const b = e.target.closest('[data-mkm]'); if(!b && e.target !== modal) return;
      const a = b ? b.getAttribute('data-mkm') : 'close';
      if(a === 'close'){ modal.classList.remove('on'); return; }
      if(a === 'more' && opt.more){ modal.querySelector('.mk-box-b').innerHTML = opt.more(); return; }
      if(a === 'save'){ const ok = await onSave(field); if(ok !== false){ modal.classList.remove('on'); render(); } return; }
      if(a === 'delete' && b.dataset.id){ showConfirmModal('Delete this for everyone?', async function(){ await remove(b.dataset.id); modal.classList.remove('on'); render(); }, 'Delete'); }
    };
  }
  function field(name){ const el = modal.querySelector('[name="' + name + '"]'); if(!el) return ''; if(el.type === 'checkbox') return el.checked; if(el.multiple) return [].filter.call(el.options, function(o){ return o.selected; }).map(function(o){ return o.value; }); return el.value.trim(); }
  function inp(name, labelText, val, type, ph){ return '<label>' + labelText + '<input name="' + name + '" type="' + (type || 'text') + '" value="' + esc(val == null ? '' : val) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '></label>'; }
  function sel(name, labelText, list, cur){ return '<label>' + labelText + '<select name="' + name + '">' + opts(list, cur) + '</select></label>'; }
  function area(name, labelText, val, ph){ return '<label>' + labelText + '<textarea name="' + name + '" rows="3"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '>' + esc(val || '') + '</textarea></label>'; }
  function productList(){ return [['', '—']].concat((state.productCatalog || []).filter(function(c){ return c.name; }).map(function(c){ return [c.name, c.name]; })); }
  function campaignList(a){ return [['', 'No campaign']].concat(campaigns(a).map(function(c){ return [c.id, c.name]; })); }
  function allCampaignList(){ return [['', 'No campaign']].concat(allCampaigns().map(function(c){ return [c.id, c.name + (accOf(c) === 'daily' ? ' (Daily)' : '')]; })); }

  function editPiece(p){
    p = p || { stage: 'idea', format: 'Reel', voice: 'Brand', phase: 'awareness' };
    const acc = p.id ? accOf(p) : p.account || V.account;
    const assets = kind('asset');
    const html = inp('title', 'Title', p.title) +
      '<div class="mk-2">' + sel('stage', 'Stage', STAGES, p.stage) + inp('postAt', 'Post on', p.postAt ? String(p.postAt).slice(0, 16) : '', 'datetime-local') + '</div>' +
      '<div class="mk-3">' + sel('format', 'Format', FORMATS, p.format) + sel('voice', 'Voice', VOICES, p.voice) + sel('phase', 'Funnel phase', PHASES, p.phase) + '</div>' +
      '<div class="mk-2">' + sel('account', 'Account', ACCOUNTS, acc) + sel('campaignId', 'Campaign (' + accName(acc) + ')', campaignList(acc), p.campaignId || '') + '</div>' + sel('product', 'Product', productList(), p.product || '') +
      area('hook', 'Hook (first 2 seconds)', p.hook) + '<div class="mk-2">' + area('shootSetup', 'Shoot setup', p.shootSetup) + area('caption', 'Caption', p.caption) + '</div>' +
      inp('videoUrl', 'Finished video (Drive link)', p.videoUrl, 'url', 'https://drive.google.com/file/d/…') +
      '<div class="mk-2">' + inp('shootBy', 'Shoot by', p.shootBy, 'date') + inp('editBy', 'Edit by', p.editBy, 'date') + '</div>' +
      inp('cta', 'Call to action', p.cta, 'text', 'e.g. WhatsApp link with KARA25, or DM KARA') +
      (assets.length ? '<label>Assets<select name="assetIds" multiple size="4">' + assets.map(function(a){ return '<option value="' + a.id + '"' + ((p.assetIds || []).indexOf(a.id) !== -1 ? ' selected' : '') + '>' + esc(a.title || a.url) + '</option>'; }).join('') + '</select></label>' : '') +
      inp('permalink', 'Instagram link (once posted)', p.permalink) + area('notes', 'Notes', p.notes);
    openModal(p.id ? 'Edit post' : 'New post', html, async function(f){
      if(!f('title')){ showNoticeModal('Give the post a title.'); return false; }
      const capWas = String(p.caption || '').trim(), moved = f('account') !== acc;
      p.account = f('account');
      ['title', 'stage', 'format', 'voice', 'phase', 'campaignId', 'product', 'hook', 'shootSetup', 'caption', 'shootBy', 'editBy', 'cta', 'permalink', 'notes', 'postAt', 'videoUrl'].forEach(function(k){ p[k] = f(k); });
      if(assets.length) p.assetIds = f('assetIds');
      if(!p.created) p.created = today();
      let note = '';
      if(moved && p.campaignId){ p.campaignId = ''; note = ', campaign cleared'; }  // campaigns belong to one account
      const capNow = String(p.caption || '').trim(), r = ready(p);
      if(capNow !== capWas && (r.approved || (r.caption && !capNow))){
        if(r.approved) note += '; caption changed, so approve it again';
        p.ready = Object.assign(r, { caption: r.caption && !!capNow, approved: false, approvedBy: '', approvedAt: '' });
      }
      if(!await save('piece', p)) return false;
      if(moved) for(const m of allMetrics().filter(function(x){ return x.pieceId === p.id; })) await save('metric', Object.assign({}, m, { account: p.account }));
      showToast('Post saved' + (moved ? ' to ' + accName(p.account) : '') + note);
    }, p.id ? '<button class="mk-btn danger" data-mkm="delete" data-id="' + p.id + '">Delete</button>' : '');
  }
  function editCampaign(c){
    const isNew = !c; c = c || { phase: 'conversion', start: addDays(today(), 7) };
    const html = inp('name', 'Campaign name', c.name, 'text', 'e.g. Kara launch') +
      '<div class="mk-2">' + sel('product', 'Product', productList(), c.product || '') + sel('phase', 'Funnel phase', PHASES, c.phase) + '</div>' +
      '<div class="mk-2">' + inp('start', 'Campaign date (launch day)', c.start, 'date') + inp('end', 'Ends', c.end, 'date') + '</div>' +
      inp('goal', 'Goal, in one line', c.goal, 'text', 'e.g. 15 trade enquiries and 3 first orders in 30 days') +
      '<div class="mk-3">' + inp('targetEnquiries', 'Target enquiries', c.targetEnquiries, 'number') + inp('targetOrders', 'Target orders', c.targetOrders, 'number') + inp('budget', 'Budget / cost (₹)', c.budget, 'number') + '</div>' +
      '<div class="mk-3">' + inp('code', 'Campaign code', c.code, 'text', 'e.g. KARA25') + inp('keyword', 'DM keyword', c.keyword, 'text', 'e.g. KARA') + inp('colour', 'Colour', c.colour || COLOURS[campaigns().length % COLOURS.length], 'color') + '</div>' +
      (isNew ? sel('template', 'Start from a template', [['', 'Blank — add posts yourself']].concat(templates().map(function(t){ return [t.id, t.name + ' (' + t.steps.length + ' posts)']; })), 'tpl_launch') : '');
    openModal((isNew ? 'New campaign' : 'Edit campaign') + ' · ' + accName(isNew ? V.account : accOf(c)), html, async function(f){
      if(!f('name')){ showNoticeModal('Give the campaign a name.'); return false; }
      ['name', 'product', 'phase', 'start', 'end', 'goal', 'targetEnquiries', 'targetOrders', 'budget', 'keyword', 'colour'].forEach(function(k){ c[k] = f(k); });
      c.code = (f('code') || (c.name.replace(/[^a-z0-9]/gi, '').slice(0, 6) + (c.start || '').slice(8, 10))).toUpperCase();
      if(isNew) c.account = V.account;
      await save('campaign', c);
      const n = isNew && f('template') ? await applyTemplate(c, f('template')) : 0;
      showToast(n ? 'Campaign created with ' + n + ' posts' : 'Campaign saved');
      if(n){ V.view = 'calendar'; V.month = (c.start || today()).slice(0, 7); }
    }, !isNew ? '<button class="mk-btn danger" data-mkm="delete" data-id="' + c.id + '">Delete</button>' : '');
  }
  function editAsset(a){
    const isNew = !a; a = a || { status: 'raw' };
    const html = (isNew ? area('urls', 'Google Drive links, one a line', '', 'https://drive.google.com/file/d/…') : inp('url', 'Google Drive link', a.url)) +
      inp('title', isNew ? 'Title (optional, used for all)' : 'Title', a.title) +
      '<div class="mk-2">' + sel('product', 'Product', productList(), a.product || '') + sel('campaignId', 'Campaign', allCampaignList(), a.campaignId || '') + '</div>' +
      '<div class="mk-2">' + sel('type', 'Type', ['Reel', 'Photo', 'Raw footage', 'Carousel', 'Catalogue', 'Brand file'], a.type || 'Photo') + sel('status', 'Status', ASSET_STATUS, a.status) + '</div>' +
      inp('tags', 'Tags, comma separated', (a.tags || []).join(', '), 'text', 'e.g. night shot, warm white, flat lay') +
      '<label class="mk-check"><input type="checkbox" name="rights"' + (a.rights ? ' checked' : '') + '> Has people or client products: permission recorded</label>';
    openModal(isNew ? 'Add assets from Drive' : 'Edit asset', html, async function(f){
      const common = { title: f('title'), product: f('product'), campaignId: f('campaignId'), type: f('type'), status: f('status'), tags: f('tags').split(',').map(function(t){ return t.trim(); }).filter(Boolean), rights: f('rights') };
      if(isNew){
        const urls = f('urls').split(/\s+/).filter(function(u){ return /^https?:\/\//.test(u); });
        if(!urls.length){ showNoticeModal('Paste at least one Google Drive link.'); return false; }
        for(let i = 0; i < urls.length; i++) await save('asset', Object.assign({}, common, { url: urls[i], title: common.title ? common.title + (urls.length > 1 ? ' ' + (i + 1) : '') : 'Drive file ' + driveId(urls[i]).slice(0, 6), added: new Date().toISOString() }));
        showToast(urls.length + ' asset' + (urls.length === 1 ? '' : 's') + ' added');
      } else { Object.assign(a, common, { url: f('url') }); await save('asset', a); showToast('Asset saved'); }
    }, !isNew ? '<button class="mk-btn danger" data-mkm="delete" data-id="' + a.id + '">Delete</button>' : '');
  }
  function logEnquiry(){
    const html = '<div class="mk-2">' + inp('date', 'Date', today(), 'date') + sel('via', 'Came in by', ['Instagram DM', 'WhatsApp (from Instagram)', 'Comment', 'Call'], 'Instagram DM') + '</div>' +
      '<div class="mk-2">' + inp('name', 'Business or person', '') + inp('phone', 'Phone (optional)', '', 'tel') + '</div>' + sel('campaignId', 'Campaign (if they mentioned a code or post)', campaignList(), '') +
      sel('pieceId', 'Which reel brought them (if you know)', [['', 'Not sure']].concat(pieces().filter(function(p){ return p.stage === 'posted' && dayOf(p.postAt) >= addDays(today(), -45); }).sort(function(a, b){ return (b.postAt || '').localeCompare(a.postAt || ''); }).map(function(p){ return [p.id, fmt(p.postAt) + ' · ' + (p.title || 'Untitled')]; })), '') +
      (window.TTSales && window.TTSales.createLead ? sel('channel', 'Hand to a salesperson as a lead', [['', 'No, just count it'], ['toys', 'Toys'], ['lighting', 'Lighting'], ['gifting', 'HoReCa & gifting']], '') : '') +
      '<label class="mk-check"><input type="checkbox" name="trade" checked> Trade enquiry (dealer, wholesaler, reseller, corporate)</label>' + area('note', 'Note', '') +
      '<p class="mk-dim">Don’t log ones a rep has already added as a lead with source Instagram; those are counted already.</p>';
    openModal('Log an Instagram enquiry · ' + accName(V.account), html, async function(f){
      if(!f('trade')){ showToast('Only trade enquiries count toward the north star'); }
      const ch = f('channel'), c = campaign(f('campaignId'));
      let leadNote = '';
      if(ch && window.TTSales && window.TTSales.createLead){
        if(!f('name')){ showNoticeModal('Add the business or person to hand it to a salesperson.'); return false; }
        const r = await window.TTSales.createLead(ch, { business: f('name'), phone: f('phone'), notes: [f('via'), c ? 'Campaign ' + c.name + (c.code ? ' (' + c.code + ')' : '') : '', f('note')].filter(Boolean).join(' \u00b7 '), campaignId: f('campaignId') || '', account: V.account, campaign: c ? c.code || c.name : '' });
        // Leads with source Instagram already count toward the north star, so don't count it twice.
        if(r.ok){
          // The lead already counts toward the north star; this record only credits the reel.
          if(f('pieceId')) await save('enquiry', { account: V.account, date: f('date'), via: f('via'), name: f('name'), pieceId: f('pieceId'), campaignId: f('campaignId'), trade: f('trade'), leadOnly: true });
          showToast('Lead created' + (r.owner ? ' for ' + r.owner : '') + '; it counts as an Instagram enquiry'); return;
        }
        leadNote = ' (lead not created: ' + r.why + ')';
      }
      await save('enquiry', { account: c ? accOf(c) : V.account, date: f('date'), via: f('via'), name: f('name'), phone: f('phone'), campaignId: f('campaignId'), pieceId: f('pieceId'), trade: f('trade'), note: f('note') });
      showToast('Enquiry logged' + leadNote);
    });
  }

  // ---------- events ----------
  function inTab(e){ const t = document.getElementById('tabMarketing'); return t && t.contains(e.target); }
  document.addEventListener('click', async function(e){
    if(!inTab(e)) return;
    const v = e.target.closest('[data-mk-view]'); if(v){ V.view = v.getAttribute('data-mk-view'); render(); return; }
    const b = e.target.closest('[data-mk]'); if(!b) return;
    const a = b.getAttribute('data-mk'), id = b.getAttribute('data-id');
    if(b.tagName === 'A') e.preventDefault();
    if(a === 'edit-piece'){ e.stopPropagation(); editPiece(byId(id)); }
    else if(a === 'new-piece') editPiece(null);
    else if(a === 'account'){ if(id === V.account) return; V.account = id === 'daily' ? 'daily' : 'india'; try{ localStorage.setItem('tt_mkt_account', V.account); }catch(err){} render(); }
    else if(a === 'week'){ const d = +b.getAttribute('data-d'); V.weekOff = d ? V.weekOff + d : 1; render(); }
    else if(a === 'day'){ editPiece({ stage: b.getAttribute('data-stage') || 'idea', format: 'Reel', voice: 'Brand', phase: 'awareness', postAt: b.getAttribute('data-d') + 'T20:00' }); }
    else if(a === 'play'){ e.stopPropagation(); playVideo(byId(id)); }
    else if(a === 'swap'){ e.stopPropagation(); const p = byId(id); if(p && canReplace(p)) swapIdea(p); }
    else if(a === 'plan-add'){ b.disabled = true; await addPlan(); }
    else if(a === 'mark-posted') markPosted(byId(id));
    else if(a === 'res-add') addResults(byId(id));
    else if(a === 'copy-cap'){ const p = byId(id), t = p && p.caption || ''; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function(){ showToast('Caption copied'); }).catch(function(){ prompt('Copy:', t); }); }
    else if(a === 'again'){
      const p = byId(id); if(!p) return; const v = verdict(p), r = resultsOf(p);
      await save('piece', { account: accOf(p), title: (v.k === 'repeat' ? 'Another like: ' : 'New hook for: ') + (p.title || 'reel'), stage: 'idea', format: p.format, voice: p.voice, phase: p.phase, campaignId: p.campaignId || '', product: p.product || '',
        hook: v.k === 'repeat' ? p.hook || '' : '', notes: (v.k === 'repeat' ? 'Repeat of' : 'Remake of') + ' “' + (p.title || '') + '” (' + n0(r && r.views) + ' views). ' + v.why + '.', created: today() });
      showToast('Added to Ideas in the pipeline'); render();
    }
    else if(a === 'new-camp') editCampaign(null);
    else if(a === 'edit-camp') editCampaign(byId(id));
    else if(a === 'new-asset') editAsset(null);
    else if(a === 'edit-asset') editAsset(byId(id));
    else if(a === 'log-enq') logEnquiry();
    else if(a === 'month'){ const d = +b.getAttribute('data-d'); if(!d) V.month = null; else { const m = new Date((V.month || today().slice(0, 7)) + '-01T00:00:00'); m.setMonth(m.getMonth() + d); V.month = iso(m).slice(0, 7); } render(); }
    else if(a === 'copy'){ const t = b.getAttribute('data-v'); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function(){ showToast('Link copied'); }).catch(function(){ prompt('Copy:', t); }); }
    else if(a === 'idea-add' || a === 'idea-skip'){
      const i = ideas().find(function(x){ return x.id === id; }); if(!i) return;
      if(a === 'idea-add') await save('piece', { account: V.account, title: i.title, stage: 'idea', product: i.product, format: i.format, voice: 'Brand', phase: i.phase, notes: i.kind + ': ' + i.why, created: today() });
      const d = Object.assign({}, settings().dismissed); d[id] = today(); await saveSettings({ dismissed: d });
      showToast(a === 'idea-add' ? 'Added to the pipeline as an idea' : 'Dismissed'); render();
    }
    else if(a === 'team-add'){
      const root = document.getElementById('marketingRoot'), g = function(k){ const el = root.querySelector('[data-mk-team="' + k + '"]'); return el ? el.value.trim() : ''; };
      const email = g('email').toLowerCase();
      if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !g('name')){ showNoticeModal('Add a name and a valid email.'); return; }
      const r = await cloud.sb.from('mkt_team').upsert({ email: email, name: g('name'), role: g('role') || 'creator', active: true });
      if(r.error){ showNoticeModal('Couldn’t add: ' + r.error.message); return; }
      X.loaded = false; render(); showToast(g('name') + ' added');
    }
    else if(a === 'team-toggle'){
      const m = X.team.find(function(x){ return x.email === id; }); if(!m) return;
      const r = await cloud.sb.from('mkt_team').update({ active: !m.active }).eq('email', id);
      if(r.error){ showNoticeModal(r.error.message); return; }
      X.loaded = false; render();
    }
  });
  document.addEventListener('change', async function(e){
    if(!inTab(e)) return;
    const t = e.target;
    if(t.hasAttribute('data-mk-tick')){ const p = byId(t.getAttribute('data-id')); if(!p) return; await tick(p, t.getAttribute('data-mk-tick')); render(); return; }
    if(t.hasAttribute('data-mk-file')){
      const f = t.files && t.files[0]; if(!f) return;
      const text = await f.text();
      if(t.getAttribute('data-mk-file') === 'results'){ const r = await importResults(text); showNoticeModal('Imported ' + r.added + ' post' + (r.added === 1 ? '' : 's') + '; ' + r.matched + ' matched to posts in the calendar.' +
        (r.added ? ' Saved to ' + Object.keys(r.by).map(function(k){ return accName(k) + ' (' + r.by[k] + ')'; }).join(' and ') + '.' : '') +
        (Object.keys(r.skipped).length ? ' Skipped posts from ' + Object.keys(r.skipped).map(function(k){ return '@' + k; }).join(', ') + '.' : '')); }
      else { const n = await importPipeline(text); showNoticeModal('Imported ' + n + ' Instagram post' + (n === 1 ? '' : 's') + ' into the pipeline.'); }
      t.value = ''; render();
    } else if(t.hasAttribute('data-mk-set')){
      const k = t.getAttribute('data-mk-set'), val = /cadence/.test(k) ? Math.max(0, Math.round(+t.value || 0)) : t.value.trim();
      await saveSettings({ [k]: val }); showToast('Saved');
    } else if(t.hasAttribute('data-mk-asset-st')){
      const a = byId(t.getAttribute('data-mk-asset-st')); if(!a) return; a.status = t.value; await save('asset', a); showToast('Status updated');
    } else if(t.hasAttribute('data-mk-ast')){ V.assetSt = t.value; render(); }
    else if(t.hasAttribute('data-mk-tpl')){
      const id = t.getAttribute('data-mk-tpl'), base = templates().find(function(x){ return x.id === id; }); if(!base) return;
      const steps = t.value.split('\n').map(function(l){ const p = l.split('|').map(function(x){ return x.trim(); }); return p.length >= 5 && isFinite(+p[0]) ? [+p[0], p[1], p[2], p[3], p.slice(4).join(' | ')] : null; }).filter(Boolean);
      if(!steps.length){ showNoticeModal('Each line needs: days | format | voice | phase | title'); return; }
      await save('template', { id: id, name: base.name, phase: base.phase, steps: steps }); showToast('Template saved');
    }
  });
  document.addEventListener('input', function(e){
    if(!inTab(e) || !e.target.hasAttribute('data-mk-q')) return;
    V.assetQ = e.target.value; const pos = e.target.selectionStart; render();
    const el = document.querySelector('#marketingRoot [data-mk-q]'); if(el){ el.focus(); try{ el.setSelectionRange(pos, pos); }catch(err){} }
  });

  // For Home (Needs you) and the order pop-up's Campaign field.
  window.TTMarketing = { needs: needs, campaigns: allCampaigns, pieces: allPieces, team: function(){ return X.team; }, save: save,
    // For Product Lab: a launch campaign laid out from a template (posts start at Script).
    createCampaign: async function(c, tplId){ if(!X.loaded) await load(); await save('campaign', c); return tplId ? applyTemplate(c, tplId) : 0; }, load: function(){ return X.loaded ? Promise.resolve() : load(); }, loaded: function(){ return X.loaded; } };
  setTimeout(function(){ load().catch(function(){}); }, 3000);

  // ---------- styles ----------
  const css = document.createElement('style');
  css.textContent = [
    '#tabMarketing{font-family:"Space Grotesk",sans-serif}',
    '#tabMarketing .mk-head{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;margin:4px 0 14px}',
    '#tabMarketing .mk-title{font-size:26px;font-weight:700;color:var(--text)}',
    '#tabMarketing .mk-sub,#tabMarketing .mk-dim{color:var(--dim);font-size:12.5px}',
    '#tabMarketing p.mk-dim{margin:4px 0 10px}',
    '#tabMarketing .mk-bad{color:var(--red);font-size:12.5px}',
    '#tabMarketing .mk-actions,#tabMarketing .mk-row-a{display:flex;gap:8px;flex-wrap:wrap;align-items:center}',
    '.mk-btn{background:var(--input-bg);color:var(--text);border:1px solid var(--line);border-radius:9px;padding:7px 13px;font:13px "Space Grotesk",sans-serif;cursor:pointer;text-decoration:none;display:inline-block}',
    '.mk-btn:hover{border-color:var(--cyan)}',
    '.mk-btn.primary{background:var(--cyan);border-color:var(--cyan);color:#06201d;font-weight:600}',
    '.mk-btn.danger{color:var(--red);border-color:rgba(232,97,90,.45);background:transparent}',
    '#tabMarketing .mk-note{border:1px solid var(--line);background:var(--panel);border-radius:10px;padding:10px 12px;font-size:13px;margin-bottom:12px}',
    '#tabMarketing .mk-note.warn{border-color:var(--amber);background:rgba(240,168,60,.08)}',
    '#tabMarketing .mk-play{border:1px solid var(--cyan);background:transparent;color:var(--cyan);border-radius:999px;padding:3px 10px;font:600 11.5px "Space Grotesk",sans-serif;cursor:pointer;white-space:nowrap} #tabMarketing .mk-play:hover{background:var(--cyan);color:#06201d}',
    '#tabMarketing .mk-stagebox{grid-area:s;display:flex;gap:6px;align-items:center} #tabMarketing .mk-wc .mk-play{align-self:flex-start} #tabMarketing .mk-card .mk-play{margin-top:4px}',
    '.mk-viewer{position:fixed;inset:0;background:rgba(10,14,18,.78);display:none;align-items:center;justify-content:center;z-index:9998;padding:16px} .mk-viewer.on{display:flex}',
    '.mk-vbox{background:var(--panel,#fff);border-radius:14px;width:min(420px,100%);max-height:96vh;display:flex;flex-direction:column;overflow:hidden}',
    '.mk-vh{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 14px;font:14px "Space Grotesk",sans-serif;color:var(--text)} .mk-vh .mk-x{border:none;background:none;font-size:18px;cursor:pointer;color:var(--dim)}',
    '.mk-vbox iframe,.mk-vbox video{width:100%;aspect-ratio:9/16;max-height:78vh;border:0;background:#000;display:block}',
    '.mk-vf{display:flex;flex-direction:column;gap:2px;padding:10px 14px;font:13px "Space Grotesk",sans-serif} .mk-vf a{color:var(--cyan)}',
    '#tabMarketing .mk-today{display:flex;flex-direction:column;gap:12px;margin-bottom:12px}',
    '#tabMarketing .mk-tcard{display:flex;flex-direction:column;gap:10px;margin:0;border-left:3px solid var(--amber)} #tabMarketing .mk-tcard.ready{border-left-color:var(--green)} #tabMarketing .mk-tcard.done{border-left-color:var(--cyan)}',
    '#tabMarketing .mk-th{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}',
    '#tabMarketing .mk-cap{white-space:pre-wrap;font-size:13.5px;line-height:1.5;background:var(--input-bg);border-radius:10px;padding:10px 12px;max-height:220px;overflow:auto;color:var(--text)}',
    '#tabMarketing .mk-tcard .mk-ticks.mk-ticks-row{flex-direction:row;flex-wrap:wrap;gap:4px 18px}',
    '#tabMarketing .mk-verdict{font:11px "JetBrains Mono",monospace;letter-spacing:.5px;text-transform:uppercase;border-radius:999px;padding:3px 9px;white-space:nowrap;border:1px solid var(--line);color:var(--dim)}',
    '#tabMarketing .v-repeat{color:var(--green);border-color:var(--green)} #tabMarketing .v-hook{color:var(--amber);border-color:var(--amber)} #tabMarketing .v-offer{color:var(--red);border-color:var(--red)}',
    '#tabMarketing .mk-res-wrap{overflow-x:auto} #tabMarketing table.mk-res{width:100%;border-collapse:collapse;font-size:13px;min-width:860px}',
    '#tabMarketing .mk-res th{text-align:left;font:10.5px "JetBrains Mono",monospace;text-transform:uppercase;letter-spacing:.6px;color:var(--dim);padding:6px 8px;border-bottom:1px solid var(--line)}',
    '#tabMarketing .mk-res td{padding:9px 8px;border-bottom:1px solid var(--line);vertical-align:top;color:var(--text)} #tabMarketing .mk-res td .mk-wt{display:block}',
    '#tabMarketing .mk-why{font-size:11.5px;margin-top:4px;max-width:220px} #tabMarketing .mk-ra{display:flex;flex-direction:column;gap:6px;align-items:flex-start}',
    '#tabMarketing .mk-acc{display:inline-flex;background:var(--input-bg);border:1px solid var(--line);border-radius:10px;padding:3px;margin-right:auto}',
    '#tabMarketing .mk-acc button{border:none;background:transparent;border-radius:7px;padding:7px 16px;font:13.5px "Space Grotesk",sans-serif;color:var(--dim);cursor:pointer}',
    '#tabMarketing .mk-acc button.on{background:var(--cyan);color:#06201d;font-weight:600}',
    '#tabMarketing .mk-wsum{display:flex;gap:6px 18px;flex-wrap:wrap;font-size:13.5px;color:var(--text);margin:0 0 12px} #tabMarketing .mk-wsum .ok b{color:var(--green)} #tabMarketing .mk-wsum .low{color:var(--amber)}',
    '#tabMarketing .mk-week{display:grid;grid-template-columns:repeat(7,minmax(150px,1fr));gap:8px;overflow-x:auto;padding-bottom:8px}',
    '#tabMarketing .mk-wd{background:var(--input-bg);border:1px solid transparent;border-radius:12px;padding:8px;display:flex;flex-direction:column;gap:6px;min-height:150px} #tabMarketing .mk-wd.today{border-color:var(--cyan)}',
    '#tabMarketing .mk-wd-h{font-size:12px;color:var(--dim);padding:2px 4px}',
    '#tabMarketing .mk-wc{background:var(--panel);border:1px solid var(--line);border-left:3px solid var(--dim);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--text)}',
    '#tabMarketing .mk-wc.st-idea{border-style:dashed;opacity:.75} #tabMarketing .mk-wc.ready{border-color:var(--green)}',
    '#tabMarketing .mk-wt{background:none;border:none;padding:0;text-align:left;cursor:pointer;color:var(--text);font:13px "Space Grotesk",sans-serif;display:flex;flex-direction:column;gap:2px;overflow-wrap:anywhere}',
    '#tabMarketing .mk-ticks{display:flex;flex-direction:column;gap:2px}',
    '#tabMarketing label.mk-tick{display:flex;gap:7px;align-items:center;margin:0;padding:3px 0;font-size:12.5px;color:var(--text);cursor:pointer} #tabMarketing .mk-tick input{width:16px;height:16px;margin:0;accent-color:var(--green)}',
    '#tabMarketing .mk-tabs{display:flex;gap:4px;flex-wrap:wrap;background:var(--input-bg);border-radius:12px;padding:4px;margin-bottom:14px;width:fit-content;max-width:100%}',
    '#tabMarketing .mk-tab{border:none;background:transparent;border-radius:9px;padding:8px 14px;font:13.5px "Space Grotesk",sans-serif;color:var(--dim);cursor:pointer}',
    '#tabMarketing .mk-tab.on{background:var(--panel);color:var(--text);font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.12)}',
    '#tabMarketing .mk-ns{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin-bottom:14px}',
    '#tabMarketing .mk-tile{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px 18px;position:relative;overflow:hidden}',
    '#tabMarketing .mk-tile::before{content:"";position:absolute;inset:0 0 auto;height:3px;background:var(--cyan)}',
    '#tabMarketing .mk-tile .k{font:10.5px "JetBrains Mono",monospace;letter-spacing:1px;text-transform:uppercase;color:var(--dim)}',
    '#tabMarketing .mk-tile .v{font-size:34px;font-weight:700;color:var(--text);margin-top:4px}',
    '#tabMarketing .mk-tile .s{font-size:13px;color:var(--text)}',
    '#tabMarketing .mk-tile .s2{font-size:12px;color:var(--dim);margin-top:4px}',
    '#tabMarketing .mk-trend{color:var(--dim)} #tabMarketing .mk-trend.up{color:var(--green)} #tabMarketing .mk-trend.down{color:var(--red)}',
    '#tabMarketing .mk-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:14px;align-items:start}',
    '#tabMarketing .mk-health{display:flex;flex-direction:column}',
    '#tabMarketing .mk-h-r{display:grid;grid-template-columns:14px 1fr auto auto;gap:10px;align-items:center;padding:9px 0;border-top:1px solid var(--line);font-size:13.5px}',
    '#tabMarketing .mk-h-n i{display:block;font-style:normal;font-size:11.5px;color:var(--dim)}',
    '#tabMarketing .mk-h-v{font:600 14px "JetBrains Mono",monospace;color:var(--text)}',
    '#tabMarketing .mk-h-w{font-size:12px;color:var(--dim);min-width:80px;text-align:right}',
    '#tabMarketing .mk-dot{width:9px;height:9px;border-radius:50%;background:var(--line);display:inline-block;flex:none}',
    '#tabMarketing .mk-dot.good{background:var(--green)} #tabMarketing .mk-dot.watch{background:var(--amber)} #tabMarketing .mk-dot.bad{background:var(--red)}',
    '#tabMarketing .mk-need{display:flex;gap:10px;align-items:center;padding:8px 0;border-top:1px solid var(--line);font-size:13.5px}',
    '#tabMarketing .mk-prow{display:grid;grid-template-columns:10px 1fr auto;grid-template-areas:"d t s" "d m s";gap:2px 10px;align-items:center;padding:8px 0;border-top:1px solid var(--line);cursor:pointer;font-size:13.5px}',
    '#tabMarketing .mk-prow .mk-cdot{grid-area:d} #tabMarketing .mk-prow b{grid-area:t;font-weight:600} #tabMarketing .mk-prow .mk-dim{grid-area:m} #tabMarketing .mk-prow .mk-stage{grid-area:s}',
    '#tabMarketing .mk-cdot{width:10px;height:10px;border-radius:3px;display:inline-block;flex:none}',
    '#tabMarketing .mk-stage,#tabMarketing .mk-pill{font:10.5px "JetBrains Mono",monospace;letter-spacing:.6px;text-transform:uppercase;border:1px solid var(--line);border-radius:999px;padding:2px 8px;color:var(--dim);white-space:nowrap}',
    '#tabMarketing .st-scheduled{color:var(--cyan);border-color:rgba(79,209,197,.5)} #tabMarketing .st-posted{color:var(--green);border-color:rgba(126,208,138,.5)} #tabMarketing .st-review{color:var(--amber);border-color:rgba(240,168,60,.5)}',
    '#tabMarketing .mk-cal-head{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px}',
    '#tabMarketing .mk-cal-head b{font-size:16px;min-width:140px;text-align:center}',
    '#tabMarketing .mk-legend{display:flex;gap:10px;flex-wrap:wrap;margin-left:auto;font-size:12px;color:var(--dim)}',
    '#tabMarketing .mk-legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}',
    '#tabMarketing .mk-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr)) 54px;gap:4px}',
    '#tabMarketing .mk-cal-h{font:10.5px "JetBrains Mono",monospace;color:var(--dim);text-transform:uppercase;text-align:center;padding:4px 0}',
    '#tabMarketing .mk-day{background:var(--panel);border:1px solid var(--line);border-radius:8px;min-height:96px;padding:5px;cursor:pointer;display:flex;flex-direction:column;gap:3px;min-width:0}',
    '#tabMarketing .mk-day:hover{border-color:var(--cyan)}',
    '#tabMarketing .mk-day.out{opacity:.45} #tabMarketing .mk-day.today{border-color:var(--cyan);box-shadow:inset 0 0 0 1px var(--cyan)}',
    '#tabMarketing .mk-dn{font-size:11.5px;color:var(--dim)}',
    '#tabMarketing .mk-chip{font-size:11.5px;background:var(--input-bg);border-left:3px solid var(--dim);border-radius:4px;padding:3px 5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--text)}',
    '#tabMarketing .mk-chip.st-idea{opacity:.6;border-style:dashed} #tabMarketing .mk-chip.st-posted{text-decoration:none;opacity:.75}',
    '#tabMarketing .mk-wk{display:flex;align-items:center;justify-content:center;font:600 15px "JetBrains Mono",monospace;color:var(--dim);border-radius:8px;background:var(--input-bg)}',
    '#tabMarketing .mk-wk i{font-style:normal;font-size:11px;font-weight:400}',
    '#tabMarketing .mk-wk.ok{color:var(--green)} #tabMarketing .mk-wk.low{color:var(--amber)}',
    '#tabMarketing .mk-board{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(210px,1fr);gap:10px;overflow-x:auto;padding-bottom:8px}',
    '#tabMarketing .mk-col{background:var(--input-bg);border-radius:12px;padding:8px;display:flex;flex-direction:column;gap:6px;min-height:120px}',
    '#tabMarketing .mk-col-h{font:11px "JetBrains Mono",monospace;letter-spacing:.8px;text-transform:uppercase;color:var(--dim);padding:2px 4px 4px}',
    '#tabMarketing .mk-card{background:var(--panel);border:1px solid var(--line);border-left:3px solid var(--dim);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:2px;cursor:pointer;font-size:13px}',
    '#tabMarketing .mk-card:hover{border-color:var(--cyan)}',
    '#tabMarketing .mk-add{border:1px dashed var(--line);background:transparent;border-radius:8px;padding:7px;color:var(--dim);cursor:pointer;font:13px "Space Grotesk",sans-serif}',
    '#tabMarketing .mk-camp-h{display:flex;gap:8px 10px;align-items:center;flex-wrap:wrap;font-size:15px}',
    '#tabMarketing .mk-camp-a{margin-left:auto;display:flex;gap:6px}',
    '#tabMarketing .mk-code{font:600 12px "JetBrains Mono",monospace;background:var(--input-bg);border-radius:6px;padding:2px 8px}',
    '#tabMarketing .mk-goals{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin:10px 0}',
    '#tabMarketing .mk-goal span{font-size:13px} #tabMarketing .mk-goal > i{display:block;height:6px;background:var(--line);border-radius:3px;margin-top:4px;overflow:hidden} #tabMarketing .mk-goal > i > i{display:block;height:100%;background:var(--cyan)}',
    '#tabMarketing .mk-sc{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}',
    '#tabMarketing .mk-sc div{background:var(--input-bg);border-radius:9px;padding:8px 10px}',
    '#tabMarketing .mk-sc i{display:block;font-style:normal;font-size:11px;color:var(--dim)} #tabMarketing .mk-sc b{font:600 15px "JetBrains Mono",monospace}',
    '#tabMarketing .mk-a-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}',
    '#tabMarketing .mk-a-bar input{flex:1 1 240px;min-height:38px;border-radius:9px}',
    '#tabMarketing .mk-a-bar select{min-height:38px;border-radius:9px}',
    '#tabMarketing .mk-assets{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}',
    '#tabMarketing .mk-asset{background:var(--panel);border:1px solid var(--line);border-radius:12px;overflow:hidden;display:flex;flex-direction:column}',
    '#tabMarketing .mk-thumb{aspect-ratio:4/3;background:var(--input-bg);display:flex;align-items:center;justify-content:center;color:var(--dim);font-size:12px;text-decoration:none}',
    '#tabMarketing .mk-thumb img{width:100%;height:100%;object-fit:cover}',
    '#tabMarketing .mk-asset-b{padding:10px;display:flex;flex-direction:column;gap:5px;font-size:13px}',
    '#tabMarketing .mk-asset-b select{min-height:32px;border-radius:8px;font-size:12.5px}',
    '#tabMarketing .mk-tags{display:flex;gap:4px;flex-wrap:wrap} #tabMarketing .mk-tags i{font-style:normal;font-size:11px;background:var(--input-bg);border-radius:999px;padding:1px 7px;color:var(--dim)}',
    '#tabMarketing .mk-ideas{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}',
    '#tabMarketing .mk-idea{display:flex;flex-direction:column;gap:6px;margin:0} #tabMarketing .mk-idea .mk-pill{align-self:flex-start}',
    '#tabMarketing label{display:block;font-size:12px;color:var(--dim);margin:8px 0 4px}',
    '#tabMarketing .panel input:not([type=checkbox]):not([type=file]),#tabMarketing .panel select,#tabMarketing .panel textarea{width:100%;box-sizing:border-box;border-radius:9px;min-height:38px;font-family:"Space Grotesk",sans-serif}',
    '#tabMarketing .mk-2,.mk-box .mk-2{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
    '.mk-box .mk-3{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}',
    '#tabMarketing .mk-team{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:8px 0;border-top:1px solid var(--line)}',
    '#tabMarketing .mk-team .mk-btn{margin-left:auto}',
    '#tabMarketing .mk-tpl summary{cursor:pointer;padding:6px 0;font-size:13.5px} #tabMarketing .mk-tpl textarea{font:12px "JetBrains Mono",monospace!important}',
    '.mk-modal{position:fixed;inset:0;z-index:1100;background:rgba(5,8,12,.6);display:none;align-items:flex-start;justify-content:center;padding:5vh 14px;overflow-y:auto}',
    '.mk-modal.on{display:flex}',
    '.mk-box{background:var(--panel);border-radius:16px;width:min(640px,100%);box-shadow:0 24px 70px rgba(0,0,0,.35);font-family:"Space Grotesk",sans-serif}',
    '.mk-box-h{display:flex;justify-content:space-between;align-items:center;padding:16px 18px;border-bottom:1px solid var(--line);font-size:17px}',
    '.mk-x{background:none;border:none;font-size:16px;color:var(--dim);cursor:pointer}',
    '.mk-box-b{padding:6px 18px 14px;max-height:68vh;overflow-y:auto}',
    '.mk-box-b label{display:block;font-size:12px;color:var(--dim);margin:10px 0 0}',
    '.mk-box-b input:not([type=checkbox]),.mk-box-b select,.mk-box-b textarea{display:block;width:100%;box-sizing:border-box;margin-top:4px;border-radius:9px;min-height:38px;font:14px "Space Grotesk",sans-serif}',
    '.mk-box-b input[type=color]{padding:3px}',
    '.mk-box-b .mk-check{display:flex;gap:8px;align-items:center;font-size:13px;color:var(--text)}',
    '.mk-box-b p{font-size:12px;color:var(--dim)}',
    '.mk-box-b label.mk-pick{display:flex;gap:10px;align-items:flex-start;border:1px solid var(--line);border-radius:10px;padding:10px 12px;cursor:pointer;color:var(--text)} .mk-box-b label.mk-pick:has(:checked){border-color:var(--cyan)}',
    '.mk-box-b .mk-pick input[type=radio]{width:18px;height:18px;min-height:0;margin:2px 0 0;flex:none} .mk-pick span{display:flex;flex-direction:column;gap:3px;font-size:14px} .mk-pick i{font-style:normal;font-size:13px} .mk-pick small{font-size:12px;color:var(--dim)}',
    '#tabMarketing .mk-wc .mk-swap{align-self:flex-start}',
    '#tabMarketing .mk-q-h{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;font-size:17px;color:var(--text)}',
    '#tabMarketing .mk-q-types{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin:14px 0 8px} #tabMarketing .mk-q-types div{display:flex;flex-direction:column;gap:2px;font-size:13.5px;color:var(--text)}',
    '#tabMarketing .mk-q-w{margin:0 0 20px} #tabMarketing .mk-q-wh{display:flex;gap:4px 12px;align-items:baseline;flex-wrap:wrap;margin:0 0 8px;font-size:15px;color:var(--text)} #tabMarketing .mk-q-w.now .mk-q-wh b{color:var(--cyan)}',
    '#tabMarketing .mk-q-row{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px} #tabMarketing .mk-q-row .mk-wt{flex:1} #tabMarketing .mk-q-row div.mk-wt{cursor:default}',
    '.mk-box-f{display:flex;gap:8px;align-items:center;padding:12px 18px;border-top:1px solid var(--line)}',
    '@media (max-width:760px){' +
      '#tabMarketing .mk-cal{grid-template-columns:repeat(7,minmax(0,1fr))}#tabMarketing .mk-cal-h:nth-child(8),#tabMarketing .mk-wk{display:none}' +
      '#tabMarketing .mk-day{min-height:58px;padding:3px}#tabMarketing .mk-chip{font-size:0;height:6px;padding:0;border-left-width:0;background:var(--c,var(--dim))}' +
      '#tabMarketing .mk-camp-a{margin-left:0}.mk-box .mk-3,#tabMarketing .mk-2,.mk-box .mk-2{grid-template-columns:1fr}' +
      '#tabMarketing .mk-grid{grid-template-columns:1fr}' +
      '#tabMarketing .mk-week{grid-template-columns:1fr}#tabMarketing .mk-wd{min-height:0}#tabMarketing label.mk-tick{padding:7px 0}' +
    '}'
  ].join('');
  document.head.appendChild(css);
})();
