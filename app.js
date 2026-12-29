/* =====================================================================
   KURRENCY — Snapchat-Style Family & Personal Finance PWA (Kakshagram)
   Default Launch Tab: Camera (Smart OCR Bill Scanner)
   Light Tabs: Map, Chat, Stories · Full-Bleed Black Tabs: Camera, Spotlight
   ===================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'kurrency_kakshagram_v1';

  /* ---------- Constants & Domain Metadata ---------- */
  const ROLES = {
    L3: { id: 'L3', short: 'CR', label: 'CR · L3', title: 'Chief Registrar / Kosha Nayak', user: 'CR', desc: 'Full control, all space approvals, Kosha Split config, reserve edits & audit access.' },
    L2: { id: 'L2', short: 'AN', label: 'Co-Admin · L2', title: 'Space Co-Admin', user: 'Ananya', assignedSpace: 'family', desc: 'Manage bills & approve splits inside Family Ghar only. Global split & audit locked.' },
    L1: { id: 'L1', short: 'RH', label: 'Member · L1', title: 'Standard Member', user: 'Rohan', desc: 'Add bills, view space transparency, post queries & settle IOUs. Approvals locked.' }
  };

  const MEMBERS = [
    { id: 'CR', name: 'CR (Kosha Nayak)', short: 'CR', emoji: '👑' },
    { id: 'Ananya', name: 'Ananya', short: 'Ananya', emoji: '🪔' },
    { id: 'Rohan', name: 'Rohan', short: 'Rohan', emoji: '🧭' },
    { id: 'Aai', name: 'Aai (Parents)', short: 'Aai', emoji: '🌺' }
  ];

  const HOTSPOTS = [
    { id: 'kitchen', name: 'Kitchen & Mandi', emoji: '🧺' },
    { id: 'utilities', name: 'Utilities Grid', emoji: '⚡' },
    { id: 'transit', name: 'Transit Hub', emoji: '🛵' },
    { id: 'play', name: 'Play Arcade', emoji: '🎬' },
    { id: 'seva', name: 'Seva Kendra', emoji: '🪔' },
    { id: 'skills', name: 'Skill Studio', emoji: '📚' }
  ];

  const CATEGORIES = [
    { id: 'Groceries & Kitchen', bucket: 'essentials', hotspot: 'kitchen', defaultType: 'need' },
    { id: 'Utilities & Bills', bucket: 'essentials', hotspot: 'utilities', defaultType: 'need' },
    { id: 'House Tax Sinking Fund', bucket: 'essentials', hotspot: 'utilities', defaultType: 'need' },
    { id: 'Transit & Fuel', bucket: 'essentials', hotspot: 'transit', defaultType: 'need' },
    { id: 'Health & Rakshana', bucket: 'essentials', hotspot: 'seva', defaultType: 'need' },
    { id: 'Dining & Outings', bucket: 'play', hotspot: 'play', defaultType: 'want' },
    { id: 'Entertainment & Play', bucket: 'play', hotspot: 'play', defaultType: 'want' },
    { id: 'Golden Pot Festive', bucket: 'golden_pot', hotspot: 'seva', defaultType: 'want' },
    { id: 'Skills & Education', bucket: 'skills', hotspot: 'skills', defaultType: 'need' },
    { id: 'Dharma / Seva', bucket: 'dharma', hotspot: 'seva', defaultType: 'need' },
    { id: 'Financial Freedom (SIP)', bucket: 'freedom', hotspot: 'utilities', defaultType: 'need' },
    { id: 'Emergency Reserve', bucket: 'emergency', hotspot: 'utilities', defaultType: 'need' },
    { id: 'Tax Reserve', bucket: 'tax', hotspot: 'utilities', defaultType: 'need' }
  ];

  const VAULT_TAGS = [
    'Emergency Proof',
    'Tax Proof',
    'Warranty',
    'Annual House Tax',
    'Golden Pot Receipt',
    'Seva / 80G'
  ];

  const SAMPLE_RECEIPTS = [
    {
      label: 'Groceries',
      merchant: 'Sahyadri Fresh Mandi',
      amount: 1840,
      bank: 'HDFC Bank UPI',
      date: '2026-12-29',
      utr: '436299881104',
      type: 'need',
      category: 'Groceries & Kitchen',
      hotspot: 'kitchen',
      spaceId: 'family',
      rawText: 'Paid Rs. 1,840.00 to Sahyadri Fresh Mandi via HDFC Bank UPI on 29-12-2026. UPI Ref/UTR: 436299881104'
    },
    {
      label: 'Play Dinner',
      merchant: 'Deccan Spice Bistro',
      amount: 1250,
      bank: 'ICICI iMobile UPI',
      date: '2026-12-28',
      utr: '436277450912',
      type: 'want',
      category: 'Dining & Outings',
      hotspot: 'play',
      spaceId: 'play_space',
      rawText: 'INR 1250.00 debited from ICICI Bank for Deccan Spice Bistro on 2026-12-28. Ref No 436277450912'
    },
    {
      label: '⚠️ Dup UTR',
      merchant: 'MetroMart Superstore',
      amount: 2480,
      bank: 'HDFC Bank UPI',
      date: '2026-12-24',
      utr: '436289104512',
      type: 'need',
      category: 'Groceries & Kitchen',
      hotspot: 'kitchen',
      spaceId: 'family',
      rawText: 'Paid ₹2,480 to MetroMart Superstore via HDFC Bank on 24-12-2026. UTR: 436289104512'
    },
    {
      label: 'Course Fee',
      merchant: 'Kakshagram Learning',
      amount: 3200,
      bank: 'SBI YONO UPI',
      date: '2026-12-27',
      utr: '436255901234',
      type: 'need',
      category: 'Skills & Education',
      hotspot: 'skills',
      spaceId: 'personal',
      rawText: 'Amount Rs 3,200.00 paid to Kakshagram Learning from SBI Bank. Date: 2026-12-27. UPI Ref: 436255901234'
    }
  ];

  const APPS_SCRIPT_SNIPPET = `// Google Sheets -> Extensions -> Apps Script -> Deploy as Web App
function doPost(e) {
  const payload = JSON.parse(e.postData.contents || '{}');
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const write = (name, headers, rows) => {
    let sh = ss.getSheetByName(name) || ss.insertSheet(name);
    sh.clearContents(); sh.appendRow(headers);
    if (rows && rows.length) sh.getRange(2,1,rows.length,headers.length)
      .setValues(rows.map(r => headers.map(h => r[h] ?? '')));
  };
  write('Transactions',['id','date','merchant','amount','bank','utr','type','category','hotspot','spaceId','paidBy','status','vaultTag'], payload.transactions);
  write('IOUs',['id','from','to','amount','reason','status','createdAt','lastNudge'], payload.ious);
  write('Spaces',['id','name','emoji','coAdmin','monthlyCap'], payload.spaces);
  return ContentService.createTextOutput(JSON.stringify({ok:true, syncedAt:new Date().toISOString()}))
    .setMimeType(ContentService.MimeType.JSON);
}`;

  const TAB_META = {
    map: { title: 'Snap Map', theme: 'theme-map', barColor: '#E9EFF4' },
    chats: { title: 'Chat', theme: 'theme-light', barColor: '#FFFFFF' },
    camera: { title: '', theme: 'theme-dark', barColor: '#000000' },
    stories: { title: 'Stories', theme: 'theme-light', barColor: '#FFFFFF' },
    spotlight: { title: '', theme: 'theme-dark', barColor: '#000000' }
  };

  /* ---------- Seed Data (Preserved 100% Kosha Split) ---------- */
  function createSeedState() {
    return {
      activeRole: 'L3',
      activeTab: 'camera', // Default launch tab: Snapchat Camera!
      snapUiBootstrapped: true,
      koshaSplit: {
        monthlyIncome: 100000,
        houseTaxAnnualTarget: 18000,
        houseTaxSaved: 13500,
        goldenPotMonthsCompleted: 9,
        buckets: [
          { key: 'dharma', label: 'Dharma (Seva / Give)', group: 'savings', pct: 7, note: 'Charity, community seva & gratitude' },
          { key: 'tax', label: 'Tax Reserve', group: 'savings', pct: 10, note: 'Editable placeholder buffer for advance tax' },
          { key: 'essentials', label: 'Essentials (Jeevana)', group: 'spendings', pct: 24, note: 'Includes annual house/property tax sinking fund' },
          { key: 'play', label: 'Play (Kama, capped)', group: 'spendings', pct: 7, note: 'Strict cap — Stories ring turns Red if crossed' },
          { key: 'golden_pot', label: 'Golden Pot (12-mo cycle)', group: 'spendings', pct: 5, note: 'Unlocks ₹60,000 for Dusshera–Diwali Golden Month' },
          { key: 'skills', label: 'Skills & Education', group: 'investments', pct: 11, note: 'Books, courses, certifications & growth' },
          { key: 'freedom', label: 'Financial Freedom (Artha & Vriddhi)', group: 'investments', pct: 26, note: 'Long-term equity, index SIP & compounding' },
          { key: 'emergency', label: 'Compulsory Emergency (Rakshana)', group: 'investments', pct: 10, note: 'Apad-Dhana reserve — non-negotiable shield' }
        ]
      },
      assets: {
        emergency: 245000,
        freedom: 1180000,
        golden_pot: 45000,
        tax: 62000,
        dharma: 18500
      },
      spaces: [
        { id: 'family', name: 'Family Ghar', emoji: '🏠', coAdmin: 'Ananya', members: ['CR', 'Ananya', 'Rohan'], monthlyCap: 28000 },
        { id: 'play_space', name: 'Play & Outings', emoji: '🎭', coAdmin: 'CR', members: ['CR', 'Ananya', 'Rohan'], monthlyCap: null },
        { id: 'personal', name: 'Personal Vault', emoji: '💼', coAdmin: 'CR', members: ['CR'], monthlyCap: 15000 },
        { id: 'parents', name: 'Parents & Health', emoji: '🌺', coAdmin: 'CR', members: ['CR', 'Aai'], monthlyCap: 12000 }
      ],
      transactions: [
        {
          id: 'tx-101', date: '2026-12-24', merchant: 'MetroMart Superstore', amount: 2480,
          bank: 'HDFC Bank UPI', utr: '436289104512', type: 'need', category: 'Groceries & Kitchen',
          hotspot: 'kitchen', spaceId: 'family', paidBy: 'CR', splitMembers: ['CR', 'Ananya'],
          splitShares: { CR: 1240, Ananya: 1240 }, status: 'approved', vaultTag: '',
          notes: 'Monthly staples, grains & cold-pressed oil', imageData: '',
          comments: [{ id: 'c1', author: 'Ananya', text: 'Rice bag & dal included for January too!', ts: 'Dec 24 · 7:20 PM' }]
        },
        {
          id: 'tx-102', date: '2026-12-23', merchant: 'Mahavitaran Electricity', amount: 3420,
          bank: 'ICICI Bank Net', utr: '436201938475', type: 'need', category: 'Utilities & Bills',
          hotspot: 'utilities', spaceId: 'family', paidBy: 'Ananya', splitMembers: ['CR', 'Ananya', 'Rohan'],
          splitShares: { CR: 1140, Ananya: 1140, Rohan: 1140 }, status: 'approved', vaultTag: 'Tax Proof',
          notes: 'December home electricity bill', imageData: '', comments: []
        },
        {
          id: 'tx-103', date: '2026-12-22', merchant: 'Multiplex & Cafe Crawl', amount: 2890,
          bank: 'Axis Bank UPI', utr: '436110229944', type: 'want', category: 'Entertainment & Play',
          hotspot: 'play', spaceId: 'play_space', paidBy: 'Rohan', splitMembers: ['CR', 'Ananya', 'Rohan'],
          splitShares: { CR: 963, Ananya: 963, Rohan: 964 }, status: 'pending', vaultTag: '',
          notes: 'Weekend movie + popcorn & shakes', imageData: '',
          comments: [{ id: 'c2', author: 'CR', text: 'Play cap crossed for December!', ts: 'Dec 22 · 10:10 PM' }]
        },
        {
          id: 'tx-104', date: '2026-12-20', merchant: 'Indira Coastal Kitchen', amount: 2650,
          bank: 'HDFC Credit Card', utr: '435998772211', type: 'want', category: 'Dining & Outings',
          hotspot: 'play', spaceId: 'play_space', paidBy: 'CR', splitMembers: ['CR', 'Ananya'],
          splitShares: { CR: 1325, Ananya: 1325 }, status: 'approved', vaultTag: '',
          notes: 'Family celebration dinner', imageData: '', comments: []
        },
        {
          id: 'tx-105', date: '2026-12-18', merchant: 'Sunset Rooftop Games', amount: 1880,
          bank: 'Kotak 811 UPI', utr: '435887661133', type: 'want', category: 'Entertainment & Play',
          hotspot: 'play', spaceId: 'play_space', paidBy: 'Ananya', splitMembers: ['CR', 'Ananya'],
          splitShares: { CR: 940, Ananya: 940 }, status: 'approved', vaultTag: '',
          notes: 'Bowling & arcade outing', imageData: '', comments: []
        },
        {
          id: 'tx-106', date: '2026-12-15', merchant: 'Pragati Books & Certs', amount: 4200,
          bank: 'SBI YONO UPI', utr: '435500112299', type: 'need', category: 'Skills & Education',
          hotspot: 'skills', spaceId: 'personal', paidBy: 'CR', splitMembers: ['CR'],
          splitShares: { CR: 4200 }, status: 'approved', vaultTag: 'Tax Proof',
          notes: 'Arthashastra & systems architecture reading bundle', imageData: '', comments: []
        },
        {
          id: 'tx-107', date: '2026-12-12', merchant: 'Annakshetra Seva Trust', amount: 3500,
          bank: 'HDFC Bank UPI', utr: '435211009988', type: 'need', category: 'Dharma / Seva',
          hotspot: 'seva', spaceId: 'parents', paidBy: 'CR', splitMembers: ['CR', 'Aai'],
          splitShares: { CR: 3500, Aai: 0 }, status: 'approved', vaultTag: 'Seva / 80G',
          notes: 'Monthly food seva donation (Dharma 7% pool)', imageData: '', comments: []
        },
        {
          id: 'tx-108', date: '2026-12-10', merchant: 'Municipal Property Sinking', amount: 1500,
          bank: 'SBI Auto-Sweep', utr: '435009182736', type: 'need', category: 'House Tax Sinking Fund',
          hotspot: 'utilities', spaceId: 'family', paidBy: 'CR', splitMembers: ['CR'],
          splitShares: { CR: 1500 }, status: 'pending', vaultTag: 'Annual House Tax',
          notes: 'Dec allocation toward annual ₹18,000 property tax', imageData: '', comments: []
        },
        {
          id: 'tx-109', date: '2026-12-08', merchant: 'Bharat Petroleum Station', amount: 1650,
          bank: 'ICICI iMobile UPI', utr: '434812349876', type: 'need', category: 'Transit & Fuel',
          hotspot: 'transit', spaceId: 'family', paidBy: 'Rohan', splitMembers: ['CR', 'Rohan'],
          splitShares: { CR: 825, Rohan: 825 }, status: 'approved', vaultTag: '',
          notes: 'Full tank commute fuel', imageData: '', comments: []
        },
        {
          id: 'tx-110', date: '2026-12-05', merchant: 'Sahyadri Pharmacy', amount: 1180,
          bank: 'HDFC Bank UPI', utr: '434500778811', type: 'need', category: 'Health & Rakshana',
          hotspot: 'seva', spaceId: 'parents', paidBy: 'CR', splitMembers: ['CR'],
          splitShares: { CR: 1180 }, status: 'approved', vaultTag: 'Emergency Proof',
          notes: 'Monthly prescription refill for Aai', imageData: '', comments: []
        }
      ],
      ious: [
        { id: 'iou-1', from: 'Rohan', to: 'Ananya', amount: 1140, reason: 'Electricity bill split', txId: 'tx-102', status: 'open', createdAt: '2026-12-23', nudgeCount: 1, lastNudge: '2h ago' },
        { id: 'iou-2', from: 'Ananya', to: 'CR', amount: 1325, reason: 'Coastal Kitchen dinner', txId: 'tx-104', status: 'open', createdAt: '2026-12-20', nudgeCount: 0, lastNudge: '' },
        { id: 'iou-3', from: 'CR', to: 'Rohan', amount: 825, reason: 'Fuel refill split', txId: 'tx-109', status: 'open', createdAt: '2026-12-08', nudgeCount: 0, lastNudge: '' },
        { id: 'iou-4', from: 'Rohan', to: 'CR', amount: 600, reason: 'Festive sweets box', txId: '', status: 'settled', createdAt: '2026-11-22', nudgeCount: 1, lastNudge: 'Nov 25' }
      ],
      messages: [
        { id: 'm1', spaceId: 'family', sender: 'Ananya', text: 'Uploaded Mahavitaran electricity receipt — UTR verified.', ts: 'Dec 23' },
        { id: 'm2', spaceId: 'family', sender: 'CR', text: 'Approved! Property tax sinking transfer queued.', ts: 'Dec 24' },
        { id: 'm3', spaceId: 'play_space', sender: 'Rohan', text: 'Added Multiplex outing (₹2,890). Play ring turned red.', ts: 'Dec 22' },
        { id: 'm4', spaceId: 'play_space', sender: 'CR', text: 'Let us pause Play outings until Jan 1 reset.', ts: 'Dec 22' },
        { id: 'm5', spaceId: 'personal', sender: 'CR', text: 'Book bundle archived in Tax Proof vault.', ts: 'Dec 15' },
        { id: 'm6', spaceId: 'parents', sender: 'Aai', text: 'Pharmacy refill received. Thank you!', ts: 'Dec 12' }
      ],
      auditLog: [
        { ts: '2026-12-24 09:05', actor: 'CR', role: 'L3', action: 'Bill Approved', detail: 'MetroMart Superstore ₹2,480 (UTR 436289104512)' },
        { ts: '2026-12-22 22:10', actor: 'System', role: 'Engine', action: 'Cap Alert', detail: 'Play (Kama) crossed monthly cap ₹7,000 → ₹7,420' },
        { ts: '2026-12-15 14:12', actor: 'CR', role: 'L3', action: 'Vault Tag', detail: 'Pragati Books ₹4,200 saved to Tax Proof' },
        { ts: '2026-12-01 08:00', actor: 'CR', role: 'L3', action: 'Kosha Split', detail: 'Default 100% split verified (₹1,00,000/mo)' }
      ],
      sync: {
        webhookUrl: '',
        includeImages: false,
        lastSyncedAt: '',
        lastStatus: 'Not configured'
      }
    };
  }

  /* ---------- Runtime State ---------- */
  let state = loadState();
  let mapMode = 'heatmap';
  let mapSpaceFilter = 'all';
  let selectedHotspot = 'play';
  let chatsFilter = 'all';
  let spotlightFilter = 'all';
  let activeStream = null;
  let facingMode = 'environment';
  let flashOn = false;
  let storyTimer = null;

  let ocrDraft = {
    merchant: '',
    amount: '',
    bank: '',
    date: new Date().toISOString().slice(0, 10),
    utr: '',
    type: 'need',
    category: 'Groceries & Kitchen',
    hotspot: 'kitchen',
    spaceId: 'family',
    paidBy: 'CR',
    splitMode: 'equal',
    splitMembers: ['CR', 'Ananya'],
    customShares: {},
    notes: '',
    imageData: '',
    rawText: '',
    overrideDup: false
  };

  /* ---------- Safe Persistence ---------- */
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createSeedState();
      const seed = createSeedState();
      const parsed = JSON.parse(raw);
      const merged = Object.assign({}, seed, parsed, {
        koshaSplit: Object.assign({}, seed.koshaSplit, parsed.koshaSplit || {}),
        assets: Object.assign({}, seed.assets, parsed.assets || {}),
        sync: Object.assign({}, seed.sync, parsed.sync || {})
      });
      // First launch on Snapchat overhaul opens straight to Camera tab!
      if (!parsed.snapUiBootstrapped) {
        merged.activeTab = 'camera';
        merged.snapUiBootstrapped = true;
      }
      if (!TAB_META[merged.activeTab]) merged.activeTab = 'camera';
      return merged;
    } catch (e) {
      return createSeedState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      showToast('Storage almost full — try clearing old receipt photos.', 'error');
    }
  }

  function logAudit(action, detail) {
    const role = getCurrentRole();
    const ts = new Date().toISOString().slice(0, 16).replace('T', ' ');
    state.auditLog.unshift({ ts, actor: role.user, role: role.id, action, detail });
    if (state.auditLog.length > 80) state.auditLog.length = 80;
    saveState();
  }

  /* ---------- Helpers ---------- */
  function fmtINR(n) {
    return '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getCurrentRole() { return ROLES[state.activeRole] || ROLES.L3; }
  function canEditGlobalSplit() { return state.activeRole === 'L3'; }
  function canViewAudit() { return state.activeRole === 'L3'; }
  function canApproveSpace(spaceId) {
    const role = getCurrentRole();
    return role.id === 'L3' || (role.id === 'L2' && role.assignedSpace === spaceId);
  }

  function getBucketAmount(key) {
    const b = state.koshaSplit.buckets.find((x) => x.key === key);
    return b ? Math.round((state.koshaSplit.monthlyIncome * b.pct) / 100) : 0;
  }

  function getPlayCap() { return getBucketAmount('play'); }
  function getGoldenPotTarget() { return getBucketAmount('golden_pot') * 12; }

  function getPlaySpent() {
    return state.transactions
      .filter((t) => {
        const cat = CATEGORIES.find((c) => c.id === t.category);
        return (cat && cat.bucket === 'play') || t.spaceId === 'play_space';
      })
      .reduce((s, t) => s + Number(t.amount || 0), 0);
  }

  function getSpaceSpent(spaceId) {
    return state.transactions
      .filter((t) => t.spaceId === spaceId)
      .reduce((s, t) => s + Number(t.amount || 0), 0);
  }

  function getSpaceCap(space) {
    return space.id === 'play_space' ? getPlayCap() : (space.monthlyCap || 20000);
  }

  function getSpace(spaceId) {
    return state.spaces.find((s) => s.id === spaceId) || { id: spaceId, name: 'General', emoji: '💬', members: ['CR'] };
  }

  function getBucketActual(bucketKey) {
    return state.transactions
      .filter((t) => {
        const cat = CATEGORIES.find((c) => c.id === t.category);
        return cat && cat.bucket === bucketKey;
      })
      .reduce((s, t) => s + Number(t.amount || 0), 0);
  }

  function findDuplicateUtr(utr) {
    const clean = String(utr || '').trim().toUpperCase();
    if (clean.length < 4) return null;
    return state.transactions.find((t) => String(t.utr || '').trim().toUpperCase() === clean) || null;
  }

  function computeSplitShares(total, selectedMembers, mode, customShares) {
    const shares = {};
    if (!selectedMembers.length) return shares;
    const amt = Math.round(Number(total) || 0);
    if (mode === 'custom') {
      selectedMembers.forEach((m) => { shares[m] = Math.max(0, Math.round(Number(customShares[m]) || 0)); });
      return shares;
    }
    const base = Math.floor(amt / selectedMembers.length);
    let rem = amt - base * selectedMembers.length;
    selectedMembers.forEach((m) => {
      shares[m] = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
    });
    return shares;
  }

  function showToast(msg, type) {
    const c = document.getElementById('toastContainer');
    if (!c) return;
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.textContent = msg;
    c.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.22s ease';
      setTimeout(() => el.remove(), 240);
    }, 2600);
  }

  function openModal(title, html) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = html;
    document.getElementById('modalBackdrop').hidden = false;
    document.getElementById('modalSheet').hidden = false;
  }

  function closeModal() {
    document.getElementById('modalSheet').hidden = true;
    if (!document.getElementById('koshaDrawer').classList.contains('open')) {
      document.getElementById('modalBackdrop').hidden = true;
    }
  }

  function openKoshaDrawer() {
    renderKoshaDrawer();
    document.getElementById('koshaBackdrop').hidden = false;
    document.getElementById('koshaDrawer').classList.add('open');
    document.getElementById('koshaDrawer').setAttribute('aria-hidden', 'false');
  }

  function closeKoshaDrawer() {
    document.getElementById('koshaDrawer').classList.remove('open');
    document.getElementById('koshaDrawer').setAttribute('aria-hidden', 'true');
    document.getElementById('koshaBackdrop').hidden = true;
  }

  /* ---------- Chrome Sync (Dynamic Light/Dark Snapchat Themes) ---------- */
  function updateChrome() {
    const shell = document.getElementById('appShell');
    const meta = TAB_META[state.activeTab] || TAB_META.camera;
    shell.className = 'app-shell ' + meta.theme;
    document.getElementById('headerTitle').textContent = meta.title;

    const themeMeta = document.getElementById('themeColorMeta');
    if (themeMeta) themeMeta.setAttribute('content', meta.barColor);

    const role = getCurrentRole();
    document.getElementById('headerAvatarText').textContent = role.short;
    document.getElementById('headerAvatarDot').className = 'avatar-dot ' + role.id.toLowerCase();

    const pendingCount = state.transactions.filter((t) => t.status === 'pending').length;
    const openIous = state.ious.filter((i) => i.status === 'open').length;
    const chatsBadge = document.getElementById('chatsBadge');
    const alerts = pendingCount + openIous;
    chatsBadge.textContent = alerts;
    chatsBadge.hidden = alerts === 0;

    document.getElementById('storiesAlertDot').hidden = !(getPlaySpent() > getPlayCap());

    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
    });
    document.querySelectorAll('.tab-view').forEach((sec) => {
      sec.classList.toggle('active', sec.id === 'tab-' + state.activeTab);
    });
  }

  function switchTab(tabId) {
    if (tabId !== 'camera' && activeStream) stopLiveCamera();
    state.activeTab = tabId;
    saveState();
    updateChrome();
    renderActiveTab();
  }

  function renderActiveTab() {
    switch (state.activeTab) {
      case 'map': renderMapTab(); break;
      case 'chats': renderChatsTab(); break;
      case 'camera': renderCameraTab(); break;
      case 'stories': renderStoriesTab(); break;
      case 'spotlight': renderSpotlightTab(); break;
    }
  }

  /* =====================================================================
     SEARCH MODAL (Top Header Circular Search Pill)
     ===================================================================== */
  function openSearchModal() {
    openModal('Search Kurrency', `
      <input class="input" id="globalSearchInput" type="search" placeholder="Search merchants, UTR, spaces or IOUs..." autofocus />
      <div id="globalSearchResults" style="margin-top:12px"></div>
    `);
    const renderResults = (q) => {
      const term = String(q || '').trim().toLowerCase();
      const box = document.getElementById('globalSearchResults');
      const txs = state.transactions.filter((t) =>
        !term ||
        t.merchant.toLowerCase().includes(term) ||
        t.utr.toLowerCase().includes(term) ||
        t.category.toLowerCase().includes(term) ||
        t.bank.toLowerCase().includes(term)
      ).slice(0, 6);
      const ious = state.ious.filter((i) =>
        !term ||
        i.from.toLowerCase().includes(term) ||
        i.to.toLowerCase().includes(term) ||
        i.reason.toLowerCase().includes(term)
      ).slice(0, 4);

      box.innerHTML = `
        <div class="chat-sub-section" style="padding:4px 0">Bills (${txs.length})</div>
        ${txs.length ? txs.map((t) => `
          <div class="row-between" style="padding:9px 0;border-bottom:1px solid var(--bg-subtle)">
            <div>
              <div style="font-size:0.86rem;font-weight:700">${escapeHtml(t.merchant)}</div>
              <div class="text-muted">${escapeHtml(t.date)} · UTR ${escapeHtml(t.utr)}</div>
            </div>
            <div style="text-align:right">
              <div class="num" style="font-weight:800">${fmtINR(t.amount)}</div>
              <span class="badge ${t.type === 'need' ? 'badge-need' : 'badge-want'}">${t.type === 'need' ? 'Need' : 'Want'}</span>
            </div>
          </div>
        `).join('') : '<div class="text-muted" style="padding:8px 0">No matching bills.</div>'}

        <div class="chat-sub-section" style="padding:12px 0 4px">Udhari / IOUs (${ious.length})</div>
        ${ious.length ? ious.map((i) => `
          <div class="row-between" style="padding:8px 0;border-bottom:1px solid var(--bg-subtle)">
            <div>
              <div style="font-size:0.84rem;font-weight:700">${escapeHtml(i.from)} → ${escapeHtml(i.to)}</div>
              <div class="text-muted">${escapeHtml(i.reason)}</div>
            </div>
            <span class="badge ${i.status === 'settled' ? 'badge-need' : 'badge-want'} num">${fmtINR(i.amount)}</span>
          </div>
        `).join('') : '<div class="text-muted" style="padding:8px 0">No matching IOUs.</div>'}
      `;
    };
    renderResults('');
    document.getElementById('globalSearchInput').addEventListener('input', (e) => renderResults(e.target.value));
  }

  /* =====================================================================
     TAB 1 — SNAP MAP (Clean Light Canvas: Zero-GPS Hotspots & Wealth Map)
     ===================================================================== */
  function renderMapTab() {
    const el = document.getElementById('tab-map');
    const playOver = getPlaySpent() > getPlayCap();

    let html = `
      <div class="segmented-control">
        <button class="segmented-btn ${mapMode === 'heatmap' ? 'active' : ''}" data-map-mode="heatmap" type="button">Expense Hotspots</button>
        <button class="segmented-btn ${mapMode === 'wealth' ? 'active' : ''}" data-map-mode="wealth" type="button">Wealth Map</button>
      </div>
    `;

    if (mapMode === 'heatmap') {
      const filteredTxs = mapSpaceFilter === 'all'
        ? state.transactions
        : state.transactions.filter((t) => t.spaceId === mapSpaceFilter);

      const zoneStats = HOTSPOTS.map((z) => {
        const list = filteredTxs.filter((t) => t.hotspot === z.id);
        const total = list.reduce((s, t) => s + Number(t.amount || 0), 0);
        const wants = list.filter((t) => t.type === 'want').reduce((s, t) => s + Number(t.amount || 0), 0);
        return { ...z, count: list.length, total, wants, needs: total - wants, list };
      });
      const maxZone = Math.max(1, ...zoneStats.map((z) => z.total));
      const activeZone = zoneStats.find((z) => z.id === selectedHotspot) || zoneStats[0];

      html += `
        <div class="chip-row">
          <button class="chip ${mapSpaceFilter === 'all' ? 'active' : ''}" data-map-space="all">All Spaces</button>
          ${state.spaces.map((s) => `
            <button class="chip ${mapSpaceFilter === s.id ? 'active' : ''}" data-map-space="${s.id}">${escapeHtml(s.emoji)} ${escapeHtml(s.name)}</button>
          `).join('')}
        </div>

        <div class="snap-map-canvas">
          <div class="map-road-grid"></div>
          <div class="map-top-tag">
            <span class="map-pill-label">🛡️ Zero-GPS · Tag Zones</span>
            <span class="map-pill-label num">${filteredTxs.length} bills</span>
          </div>
          <div class="hotspot-zones">
            ${zoneStats.map((z) => {
              const r = z.total / maxZone;
              const cls = r >= 0.65 ? 'heat-high' : r >= 0.3 ? 'heat-mid' : 'heat-low';
              return `
                <button class="hotspot-pin ${cls} ${activeZone.id === z.id ? 'active' : ''}" data-hotspot="${z.id}" type="button">
                  <span class="hotspot-emoji">${z.emoji}</span>
                  <span class="hotspot-name">${escapeHtml(z.name)}</span>
                  <span class="hotspot-amt num">${fmtINR(z.total)}</span>
                  <span class="hotspot-cnt">${z.count} ${z.count === 1 ? 'bill' : 'bills'}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div class="snap-card">
          <div class="row-between">
            <div>
              <div style="font-size:0.96rem;font-weight:800">${activeZone.emoji} ${escapeHtml(activeZone.name)}</div>
              <div class="text-muted">${activeZone.count} tagged bills · zero location data</div>
            </div>
            <div style="text-align:right">
              <div class="num" style="font-size:1.1rem;font-weight:900">${fmtINR(activeZone.total)}</div>
              ${activeZone.id === 'play' && playOver ? '<span class="badge badge-want">Over Cap</span>' : '<span class="badge badge-green">Tracked</span>'}
            </div>
          </div>

          <div class="mt-10">
            <div class="row-between" style="font-size:0.72rem;font-weight:700;margin-bottom:5px">
              <span style="color:#0077C2">Need (Jeevana): ${fmtINR(activeZone.needs)}</span>
              <span style="color:var(--snap-red)">Want (Kama): ${fmtINR(activeZone.wants)}</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill ${activeZone.wants > activeZone.needs ? 'red' : ''}"
                   style="width:${activeZone.total ? Math.round((activeZone.needs / activeZone.total) * 100) : 0}%"></div>
            </div>
          </div>

          <div class="divider"></div>
          ${activeZone.list.length ? activeZone.list.slice(0, 4).map((t) => `
            <div class="row-between" style="padding:7px 0;border-bottom:1px solid var(--bg-subtle)">
              <div>
                <div style="font-size:0.84rem;font-weight:700">${escapeHtml(t.merchant)}</div>
                <div class="text-muted" style="font-size:0.7rem">${escapeHtml(getSpace(t.spaceId).name)} · ${escapeHtml(t.date)}</div>
              </div>
              <div style="text-align:right">
                <div class="num" style="font-size:0.86rem;font-weight:800">${fmtINR(t.amount)}</div>
                <span class="badge ${t.type === 'need' ? 'badge-need' : 'badge-want'}">${t.type === 'need' ? 'Need' : 'Want'}</span>
              </div>
            </div>
          `).join('') : '<div class="empty-state" style="padding:14px">No bills in this zone yet.</div>'}
        </div>
      `;
    } else {
      const totalReserves = Object.values(state.assets).reduce((s, v) => s + Number(v || 0), 0) + state.koshaSplit.houseTaxSaved;
      const essentialsMonthly = Math.max(1, getBucketAmount('essentials'));
      const runway = (state.assets.emergency / essentialsMonthly).toFixed(1);
      const emergencyTarget = essentialsMonthly * 12;
      const goldenTarget = getGoldenPotTarget();
      const goldenPct = Math.min(100, Math.round((state.assets.golden_pot / Math.max(1, goldenTarget)) * 100));
      const housePct = Math.min(100, Math.round((state.koshaSplit.houseTaxSaved / Math.max(1, state.koshaSplit.houseTaxAnnualTarget)) * 100));

      html += `
        <div class="wealth-hero-card">
          <div class="w-label">Total Kosha Reserves</div>
          <div class="w-amt num">${fmtINR(totalReserves)}</div>
          <div class="w-sub">Pay Yourself First · 47% Investments + 17% Dharma & Tax</div>
        </div>

        <div class="asset-card">
          <div class="asset-top">
            <div>
              <div class="asset-title">🛡️ Emergency Reserve (Rakshana)</div>
              <div class="asset-sub">Compulsory 10% · +${fmtINR(getBucketAmount('emergency'))}/mo</div>
            </div>
            <div class="asset-bal num">${fmtINR(state.assets.emergency)}</div>
          </div>
          <div class="progress-track"><div class="progress-fill green" style="width:${Math.min(100, Math.round((state.assets.emergency / emergencyTarget) * 100))}%"></div></div>
          <div class="asset-meta"><span>${runway} mo runway</span><span>12-mo Goal: ${fmtINR(emergencyTarget)}</span></div>
        </div>

        <div class="asset-card">
          <div class="asset-top">
            <div>
              <div class="asset-title">📈 Financial Freedom (Artha & Vriddhi)</div>
              <div class="asset-sub">26% compounding · +${fmtINR(getBucketAmount('freedom'))}/mo</div>
            </div>
            <div class="asset-bal num">${fmtINR(state.assets.freedom)}</div>
          </div>
          <div class="progress-track"><div class="progress-fill purple" style="width:74%"></div></div>
          <div class="asset-meta"><span>Long-term Corpus</span><span>Milestone: ₹25,00,000</span></div>
        </div>

        <div class="asset-card">
          <div class="asset-top">
            <div>
              <div class="asset-title">✨ Golden Pot (12-Month Rolling)</div>
              <div class="asset-sub">Dusshera–Diwali Golden Month unlock</div>
            </div>
            <div class="asset-bal num">${fmtINR(state.assets.golden_pot)}</div>
          </div>
          <div class="progress-track"><div class="progress-fill yellow" style="width:${goldenPct}%"></div></div>
          <div class="asset-meta"><span>${state.koshaSplit.goldenPotMonthsCompleted}/12 months</span><span>Target: ${fmtINR(goldenTarget)}</span></div>
        </div>

        <div class="asset-card">
          <div class="asset-top">
            <div>
              <div class="asset-title">🏛️ Tax Reserve & Dharma Pool</div>
              <div class="asset-sub">Tax Buffer 10% · Seva / Give 7%</div>
            </div>
            <div class="asset-bal num">${fmtINR(state.assets.tax + state.assets.dharma)}</div>
          </div>
          <div class="row-between" style="font-size:0.74rem;font-weight:700;color:var(--text-secondary)">
            <span>Tax: ${fmtINR(state.assets.tax)}</span>
            <span>Dharma: ${fmtINR(state.assets.dharma)}</span>
          </div>
        </div>

        <div class="asset-card">
          <div class="asset-top">
            <div>
              <div class="asset-title">🏠 House / Property Tax Sinking Fund</div>
              <div class="asset-sub">Inside Essentials (Jeevana 24%)</div>
            </div>
            <div class="asset-bal num">${fmtINR(state.koshaSplit.houseTaxSaved)}</div>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${housePct}%"></div></div>
          <div class="asset-meta"><span>${housePct}% funded</span><span>Goal: ${fmtINR(state.koshaSplit.houseTaxAnnualTarget)}</span></div>
        </div>

        ${canEditGlobalSplit()
          ? `<button class="btn btn-yellow btn-block mt-6" id="updateReservesBtn" type="button">Edit Reserve Balances (CR)</button>`
          : `<div class="snap-card-subtle text-muted">Only Chief Registrar (CR · L3) can edit reserve balances.</div>`
        }
      `;
    }

    el.innerHTML = html;

    el.querySelectorAll('[data-map-mode]').forEach((b) => b.addEventListener('click', () => { mapMode = b.dataset.mapMode; renderMapTab(); }));
    el.querySelectorAll('[data-map-space]').forEach((b) => b.addEventListener('click', () => { mapSpaceFilter = b.dataset.mapSpace; renderMapTab(); }));
    el.querySelectorAll('[data-hotspot]').forEach((b) => b.addEventListener('click', () => { selectedHotspot = b.dataset.hotspot; renderMapTab(); }));
    const upd = document.getElementById('updateReservesBtn');
    if (upd) upd.addEventListener('click', openUpdateReservesModal);
  }

  function openUpdateReservesModal() {
    openModal('Update Wealth Reserves', `
      <form id="reservesForm">
        <div class="field"><label>Emergency Reserve (Rakshana)</label><input class="input num" type="number" name="emergency" value="${state.assets.emergency}" /></div>
        <div class="field"><label>Financial Freedom (Artha & Vriddhi)</label><input class="input num" type="number" name="freedom" value="${state.assets.freedom}" /></div>
        <div class="field"><label>Golden Pot Balance</label><input class="input num" type="number" name="golden_pot" value="${state.assets.golden_pot}" /></div>
        <div class="field-row">
          <div class="field"><label>Tax Reserve</label><input class="input num" type="number" name="tax" value="${state.assets.tax}" /></div>
          <div class="field"><label>Dharma Pool</label><input class="input num" type="number" name="dharma" value="${state.assets.dharma}" /></div>
        </div>
        <div class="field"><label>House / Property Tax Sinking Fund</label><input class="input num" type="number" name="houseTaxSaved" value="${state.koshaSplit.houseTaxSaved}" /></div>
        <button class="btn btn-yellow btn-block" type="submit">Save Reserves</button>
      </form>
    `);
    document.getElementById('reservesForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      state.assets.emergency = Number(fd.get('emergency')) || 0;
      state.assets.freedom = Number(fd.get('freedom')) || 0;
      state.assets.golden_pot = Number(fd.get('golden_pot')) || 0;
      state.assets.tax = Number(fd.get('tax')) || 0;
      state.assets.dharma = Number(fd.get('dharma')) || 0;
      state.koshaSplit.houseTaxSaved = Number(fd.get('houseTaxSaved')) || 0;
      logAudit('Reserves Updated', 'CR updated Kosha asset reserves');
      saveState();
      closeModal();
      renderMapTab();
      showToast('Reserves updated', 'success');
    });
  }

  /* =====================================================================
     TAB 2 — CHAT (Exact Snapchat Pure-White Chat Feed)
     ===================================================================== */
  function renderChatsTab() {
    const el = document.getElementById('tab-chats');
    const pendingTxs = state.transactions.filter((t) => t.status === 'pending');
    const openIous = state.ious.filter((i) => i.status === 'open');
    const settledIous = state.ious.filter((i) => i.status === 'settled');

    const cameraIcon = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`;

    let html = `
      <div class="chat-toolbar">
        <div class="chip-row" style="padding-bottom:8px">
          <button class="chip ${chatsFilter === 'all' ? 'active' : ''}" data-chat-filter="all">All</button>
          <button class="chip ${chatsFilter === 'spaces' ? 'active' : ''}" data-chat-filter="spaces">Spaces</button>
          <button class="chip ${chatsFilter === 'approvals' ? 'active' : ''}" data-chat-filter="approvals">Pending (${pendingTxs.length})</button>
          <button class="chip ${chatsFilter === 'ious' ? 'active' : ''}" data-chat-filter="ious">Udhari (${openIous.length})</button>
          <button class="chip yellow active" id="newIouBtn" type="button">+ Udhari</button>
          ${canEditGlobalSplit() ? `<button class="chip" id="newSpaceBtn" type="button">+ Space</button>` : ''}
        </div>
      </div>
    `;

    // Pending Approvals (exact Snapchat Red Square status)
    if ((chatsFilter === 'all' || chatsFilter === 'approvals') && pendingTxs.length > 0) {
      html += `<div class="chat-sub-section">Pending Approvals</div>`;
      html += pendingTxs.map((tx) => {
        const sp = getSpace(tx.spaceId);
        return `
          <button class="chat-row" data-open-approval="${tx.id}" type="button">
            <div class="chat-avatar-ring red"><div class="chat-avatar-inner">${sp.emoji}</div></div>
            <div class="chat-main">
              <div class="chat-name">${escapeHtml(tx.merchant)}</div>
              <div class="chat-status-line unread">
                <span class="status-sq red"></span>
                <span>New Bill • ${fmtINR(tx.amount)} • ${escapeHtml(tx.paidBy)}</span>
              </div>
            </div>
            <span class="chat-right-action">${cameraIcon}</span>
          </button>
        `;
      }).join('');
    } else if (chatsFilter === 'approvals' && pendingTxs.length === 0) {
      html += `<div class="empty-state">All bills approved. Zero pending reviews.</div>`;
    }

    // Space Threads
    if (chatsFilter === 'all' || chatsFilter === 'spaces') {
      html += `<div class="chat-sub-section">Spaces</div>`;
      html += state.spaces.map((sp) => {
        const spent = getSpaceSpent(sp.id);
        const cap = getSpaceCap(sp);
        const over = spent > cap;
        const lastMsg = state.messages.filter((m) => m.spaceId === sp.id).slice(-1)[0];
        const ringCls = over ? 'red' : (sp.id === 'personal' ? 'purple' : 'blue');
        return `
          <button class="chat-row" data-open-space="${sp.id}" type="button">
            <div class="chat-avatar-ring ${ringCls}"><div class="chat-avatar-inner">${escapeHtml(sp.emoji)}</div></div>
            <div class="chat-main">
              <div class="chat-name">${escapeHtml(sp.name)}</div>
              <div class="chat-status-line ${over ? 'unread' : ''}">
                <span class="status-sq ${over ? 'red' : 'blue-outline'}"></span>
                <span>${over ? `Over Cap • ${fmtINR(spent)}` : `${fmtINR(spent)} / ${fmtINR(cap)} • ${lastMsg ? escapeHtml(lastMsg.ts) : 'Active'}`}</span>
              </div>
            </div>
            <span class="chat-right-action">${cameraIcon}</span>
          </button>
        `;
      }).join('');
    }

    // Udhari / IOU Rows (Open + Settled)
    if (chatsFilter === 'all' || chatsFilter === 'ious') {
      html += `<div class="chat-sub-section">Udhari & IOUs</div>`;
      const allIous = [...openIous, ...settledIous];
      if (!allIous.length) {
        html += `<div class="empty-state">All square. Zero Udhari IOUs.</div>`;
      } else {
        html += allIous.map((iou) => {
          const isOpen = iou.status === 'open';
          const fromMeta = MEMBERS.find((m) => m.id === iou.from) || { emoji: '🙂' };
          return `
            <button class="chat-row" data-open-iou="${iou.id}" type="button">
              <div class="chat-avatar-ring ${isOpen ? 'red' : 'plain'}"><div class="chat-avatar-inner">${fromMeta.emoji}</div></div>
              <div class="chat-main">
                <div class="chat-name">${escapeHtml(iou.from)} → ${escapeHtml(iou.to)}</div>
                <div class="chat-status-line ${isOpen ? 'unread' : 'settled'}">
                  <span class="status-sq ${isOpen ? 'red' : 'blue'}"></span>
                  <span>${isOpen ? `Udhari pending • ${fmtINR(iou.amount)}` : `Settled • ${escapeHtml(iou.lastNudge || iou.createdAt)}`}</span>
                </div>
              </div>
              <span class="chat-right-action" style="color:${isOpen ? 'var(--snap-red)' : 'var(--snap-blue)'}">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="9 18 15 12 9 6"/></svg>
              </span>
            </button>
          `;
        }).join('');
      }
    }

    el.innerHTML = html;

    el.querySelectorAll('[data-chat-filter]').forEach((b) => b.addEventListener('click', () => { chatsFilter = b.dataset.chatFilter; renderChatsTab(); }));
    el.querySelectorAll('[data-open-approval]').forEach((b) => b.addEventListener('click', () => openApprovalSheet(b.dataset.openApproval)));
    el.querySelectorAll('[data-open-space]').forEach((b) => b.addEventListener('click', () => openSpaceThreadModal(b.dataset.openSpace)));
    el.querySelectorAll('[data-open-iou]').forEach((b) => b.addEventListener('click', () => openIouActionSheet(b.dataset.openIou)));
    document.getElementById('newIouBtn').addEventListener('click', openNewIouModal);
    const ns = document.getElementById('newSpaceBtn');
    if (ns) ns.addEventListener('click', openNewSpaceModal);
  }

  function openApprovalSheet(txId) {
    const tx = state.transactions.find((t) => t.id === txId);
    if (!tx) return;
    const sp = getSpace(tx.spaceId);
    const allowed = canApproveSpace(tx.spaceId);
    openModal('Review Bill', `
      <div class="snap-card-subtle">
        <div class="row-between">
          <strong style="font-size:1rem">${escapeHtml(tx.merchant)}</strong>
          <span class="badge ${tx.type === 'need' ? 'badge-need' : 'badge-want'}">${tx.type === 'need' ? 'Need' : 'Want'}</span>
        </div>
        <div class="num" style="font-size:1.8rem;font-weight:900;margin:6px 0">${fmtINR(tx.amount)}</div>
        <div class="text-muted">${sp.emoji} ${escapeHtml(sp.name)} · Paid by <strong>${escapeHtml(tx.paidBy)}</strong> · ${escapeHtml(tx.date)}</div>
        <div class="text-muted mt-6">UTR: <strong>${escapeHtml(tx.utr)}</strong> · ${escapeHtml(tx.bank)}</div>
      </div>
      ${allowed ? `
        <div class="field-row">
          <button class="btn btn-red" id="rejectTxBtn" type="button">Reject</button>
          <button class="btn btn-green" id="approveTxBtn" type="button">Approve</button>
        </div>
      ` : `<div class="snap-card-subtle text-muted">Requires ${sp.id === 'family' ? 'Co-Admin (L2) or CR (L3)' : 'CR (L3)'} to approve.</div>`}
    `);
    const ap = document.getElementById('approveTxBtn');
    const rj = document.getElementById('rejectTxBtn');
    if (ap) ap.addEventListener('click', () => {
      tx.status = 'approved';
      logAudit('Bill Approved', `${tx.merchant} ${fmtINR(tx.amount)} (${tx.utr})`);
      saveState(); updateChrome(); closeModal(); renderChatsTab();
      showToast('Bill approved', 'success');
    });
    if (rj) rj.addEventListener('click', () => {
      state.transactions = state.transactions.filter((t) => t.id !== txId);
      logAudit('Bill Rejected', `${tx.merchant} ${fmtINR(tx.amount)}`);
      saveState(); updateChrome(); closeModal(); renderChatsTab();
      showToast('Bill rejected & removed');
    });
  }

  function openIouActionSheet(iouId) {
    const iou = state.ious.find((i) => i.id === iouId);
    if (!iou) return;
    openModal('Udhari / IOU', `
      <div class="snap-card-subtle">
        <div class="row-between">
          <strong>${escapeHtml(iou.from)} owes ${escapeHtml(iou.to)}</strong>
          <span class="badge ${iou.status === 'settled' ? 'badge-need' : 'badge-want'}">${iou.status === 'settled' ? 'Settled' : 'Pending'}</span>
        </div>
        <div class="num" style="font-size:1.8rem;font-weight:900;margin:6px 0">${fmtINR(iou.amount)}</div>
        <div class="text-muted">${escapeHtml(iou.reason)} · ${escapeHtml(iou.createdAt)}</div>
        ${iou.nudgeCount ? `<div class="text-muted mt-6">Reminded ${iou.nudgeCount}× (${escapeHtml(iou.lastNudge)})</div>` : ''}
      </div>
      ${iou.status === 'open' ? `
        <div class="field-row">
          <button class="btn btn-yellow" id="nudgeSheetBtn" type="button">Nudge / Remind</button>
          <button class="btn btn-blue" id="settleSheetBtn" type="button">Mark Settled</button>
        </div>
      ` : '<div class="text-muted" style="text-align:center">This Udhari is settled.</div>'}
    `);
    const nb = document.getElementById('nudgeSheetBtn');
    const sb = document.getElementById('settleSheetBtn');
    if (nb) nb.addEventListener('click', () => {
      iou.nudgeCount = (iou.nudgeCount || 0) + 1;
      iou.lastNudge = 'Just now';
      const msg = `Friendly Kurrency reminder: Hi ${iou.from}, ${fmtINR(iou.amount)} is pending toward ${iou.to} for "${iou.reason}".`;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(msg).catch(() => {});
      logAudit('Udhari Nudge', `Reminded ${iou.from} for ${fmtINR(iou.amount)}`);
      saveState(); closeModal(); renderChatsTab();
      showToast(`Nudge sent & copied for ${iou.from}`, 'success');
    });
    if (sb) sb.addEventListener('click', () => {
      iou.status = 'settled';
      iou.lastNudge = 'Just now';
      logAudit('Udhari Settled', `${iou.from} settled ${fmtINR(iou.amount)} to ${iou.to}`);
      saveState(); updateChrome(); closeModal(); renderChatsTab();
      showToast('Marked settled', 'success');
    });
  }

  function openNewIouModal() {
    const opts = MEMBERS.map((m) => `<option value="${m.id}">${escapeHtml(m.name)}</option>`).join('');
    openModal('New Udhari / IOU', `
      <form id="newIouForm">
        <div class="field-row">
          <div class="field"><label>Who Owes</label><select class="select" name="from">${opts}</select></div>
          <div class="field"><label>Owed To</label><select class="select" name="to">${opts}</select></div>
        </div>
        <div class="field"><label>Amount (₹)</label><input class="input num" type="number" name="amount" min="1" required placeholder="500" /></div>
        <div class="field"><label>Reason</label><input class="input" type="text" name="reason" required placeholder="Dinner split, groceries..." /></div>
        <button class="btn btn-yellow btn-block" type="submit">Add Udhari</button>
      </form>
    `);
    document.getElementById('newIouForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const from = fd.get('from');
      const to = fd.get('to');
      if (from === to) { showToast('Pick two different members', 'error'); return; }
      const amount = Math.round(Number(fd.get('amount')) || 0);
      state.ious.unshift({
        id: 'iou-' + Date.now(), from, to, amount, reason: String(fd.get('reason')).trim(),
        txId: '', status: 'open', createdAt: new Date().toISOString().slice(0, 10), nudgeCount: 0, lastNudge: ''
      });
      logAudit('Udhari Added', `${from} owes ${to} ${fmtINR(amount)}`);
      saveState(); updateChrome(); closeModal(); renderChatsTab();
      showToast('Udhari added', 'success');
    });
  }

  function openNewSpaceModal() {
    openModal('Create Space', `
      <form id="newSpaceForm">
        <div class="field-row">
          <div class="field"><label>Name</label><input class="input" type="text" name="name" required placeholder="Goa Trip 2027" /></div>
          <div class="field"><label>Emoji</label><input class="input" type="text" name="emoji" value="✈️" maxlength="2" /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Monthly Cap (₹)</label><input class="input num" type="number" name="cap" value="10000" min="500" /></div>
          <div class="field"><label>Co-Admin</label><select class="select" name="coAdmin">${MEMBERS.map((m) => `<option value="${m.id}">${m.short}</option>`).join('')}</select></div>
        </div>
        <button class="btn btn-yellow btn-block" type="submit">Create Space</button>
      </form>
    `);
    document.getElementById('newSpaceForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const sp = {
        id: 'sp-' + Date.now(),
        name: String(fd.get('name')).trim(),
        emoji: String(fd.get('emoji') || '💬'),
        coAdmin: fd.get('coAdmin'),
        members: ['CR', fd.get('coAdmin')].filter((v, i, a) => a.indexOf(v) === i),
        monthlyCap: Number(fd.get('cap')) || 10000
      };
      state.spaces.push(sp);
      state.messages.push({ id: 'm-' + Date.now(), spaceId: sp.id, sender: 'CR', text: `Created ${sp.name}.`, ts: 'Now' });
      saveState(); closeModal(); renderChatsTab();
      showToast(`Created ${sp.name}`, 'success');
    });
  }

  function openSpaceThreadModal(spaceId) {
    const sp = getSpace(spaceId);
    const msgs = state.messages.filter((m) => m.spaceId === spaceId);
    const role = getCurrentRole();
    const spent = getSpaceSpent(spaceId);
    const cap = getSpaceCap(sp);

    openModal(`${sp.emoji} ${sp.name}`, `
      <div class="row-between" style="margin-bottom:10px">
        <span class="badge ${spent > cap ? 'badge-want' : 'badge-need'} num">${fmtINR(spent)} / ${fmtINR(cap)}</span>
        <span class="text-muted">Co-Admin: ${escapeHtml(sp.coAdmin || 'CR')}</span>
      </div>
      <div style="max-height:260px;overflow-y:auto;padding-bottom:8px">
        ${msgs.map((m) => `
          <div class="chat-bubble ${m.sender === role.user ? 'outgoing' : 'incoming'}">
            <div class="sender">${escapeHtml(m.sender)} · ${escapeHtml(m.ts)}</div>
            <div>${escapeHtml(m.text)}</div>
          </div>
        `).join('')}
      </div>
      <form id="spaceMsgForm" style="display:flex;gap:7px;margin-top:8px">
        <input class="input" type="text" placeholder="Send a chat..." required />
        <button class="btn btn-blue btn-sm" type="submit">Send</button>
      </form>
    `);
    document.getElementById('spaceMsgForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = e.target.querySelector('input').value.trim();
      if (!text) return;
      state.messages.push({ id: 'm-' + Date.now(), spaceId, sender: role.user, text, ts: 'Now' });
      saveState(); openSpaceThreadModal(spaceId); renderChatsTab();
    });
  }

  /* =====================================================================
     TAB 3 — CAMERA (DEFAULT LAUNCH TAB — FULL-BLEED PURE BLACK OCR)
     ===================================================================== */
  function parseOcrText(text) {
    const res = {};
    const t = String(text || '');
    const amt = t.match(/(?:₹|Rs\.?|INR|Amount[:\s]*)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
    if (amt) res.amount = Math.round(parseFloat(amt[1].replace(/,/g, '')));
    const utr = t.match(/(?:UTR|UPI\s*Ref(?:\/UTR)?|Ref(?:\s*No\.?)?|RRN)[:\s#\-]*([A-Z0-9]{8,18})/i) || t.match(/\b(\d{12})\b/);
    if (utr) res.utr = utr[1].toUpperCase();
    const bank = t.match(/\b(HDFC|ICICI|SBI|Axis|Kotak|PNB|BOB|IndusInd|Yes Bank|GPay|PhonePe|Paytm)\b/i);
    if (bank) res.bank = bank[1] + ' UPI';
    const iso = t.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
    const dmy = t.match(/\b(\d{2})[-/](\d{2})[-/](20\d{2})\b/);
    if (iso) res.date = iso[1];
    else if (dmy) res.date = `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
    const merch = t.match(/(?:paid to|to|for|at)\s+([A-Za-z0-9 &'.-]{3,32}?)(?=\s+(?:via|from|on|UTR|UPI|Ref|Date|$))/i);
    if (merch) res.merchant = merch[1].trim();
    return res;
  }

  function renderCameraTab() {
    const el = document.getElementById('tab-camera');
    el.innerHTML = `
      <div class="camera-stage">
        <video class="camera-video" id="cameraVideo" autoplay playsinline muted style="display:${activeStream ? 'block' : 'none'}"></video>
        ${ocrDraft.imageData && !activeStream ? `<img class="camera-preview-img" src="${ocrDraft.imageData}" alt="Receipt preview" />` : ''}
        ${flashOn ? '<div class="camera-flash-overlay"></div>' : ''}

        <!-- Minimal OCR Corner Frame Guide -->
        <div class="camera-frame-guide" id="cameraGuide">
          <span class="corner tl"></span>
          <span class="corner tr"></span>
          <span class="corner bl"></span>
          <span class="corner br"></span>
          <span class="scan-beam"></span>
          ${!activeStream && !ocrDraft.imageData ? `
            <div class="camera-hint-title">Scan Bill or Receipt</div>
            <div class="camera-hint-sub">Tap shutter to log, or pick a sample below</div>
          ` : ''}
        </div>

        <!-- Translucent Right-Side Snapchat Tool Rail -->
        <div class="camera-tool-rail">
          <button class="cam-tool-btn ${flashOn ? 'active' : ''}" id="camFlashBtn" type="button" title="Flash">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
          </button>

          <button class="cam-tool-btn" id="camFlipBtn" type="button" title="Flip Camera">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
          </button>

          <label class="cam-tool-btn" title="Upload Bill" style="cursor:pointer">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
            <input type="file" id="camUploadInput" accept="image/*" hidden />
          </label>

          <button class="cam-tool-btn ${ocrDraft.type === 'need' ? 'need-mode' : 'want-mode'}" id="camNeedWantBtn" type="button" title="Toggle Need / Want">
            ${ocrDraft.type === 'need' ? 'N' : 'W'}
          </button>
        </div>

        <!-- Bottom Dock: Quick Sample OCR Pills + Iconic Hollow White Shutter -->
        <div class="camera-bottom-dock">
          <div class="cam-sample-row">
            ${SAMPLE_RECEIPTS.map((s, idx) => `
              <button class="cam-sample-pill ${idx === 2 ? 'dup' : ''}" data-sample-idx="${idx}" type="button">${escapeHtml(s.label)}</button>
            `).join('')}
          </div>

          <div class="shutter-row">
            <button class="cam-side-circle" id="camPasteBtn" type="button" title="Paste UPI SMS Text">
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>
            </button>

            <button class="snap-shutter" id="snapShutterBtn" type="button" aria-label="Capture and confirm bill"></button>

            <button class="cam-side-circle" id="camLiveBtn" type="button" title="${activeStream ? 'Stop Camera' : 'Start Live Camera'}">
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;

    if (activeStream) {
      const v = document.getElementById('cameraVideo');
      if (v) v.srcObject = activeStream;
    }

    document.getElementById('camFlashBtn').addEventListener('click', () => {
      flashOn = !flashOn;
      renderCameraTab();
      showToast(flashOn ? 'Flash beam ON' : 'Flash OFF');
    });
    document.getElementById('camFlipBtn').addEventListener('click', async () => {
      facingMode = facingMode === 'environment' ? 'user' : 'environment';
      if (activeStream) { stopLiveCamera(); await startLiveCamera(); }
      else showToast(`Camera lens: ${facingMode}`);
    });
    document.getElementById('camNeedWantBtn').addEventListener('click', () => {
      ocrDraft.type = ocrDraft.type === 'need' ? 'want' : 'need';
      renderCameraTab();
      showToast(ocrDraft.type === 'need' ? 'Mode: Need (Jeevana)' : 'Mode: Want (Kama / Play)');
    });
    document.getElementById('camUploadInput').addEventListener('change', handleBillUpload);
    document.getElementById('camLiveBtn').addEventListener('click', () => activeStream ? (stopLiveCamera(), renderCameraTab()) : startLiveCamera());
    document.getElementById('camPasteBtn').addEventListener('click', openPasteOcrModal);
    document.getElementById('snapShutterBtn').addEventListener('click', () => {
      const guide = document.getElementById('cameraGuide');
      if (guide) guide.classList.add('scanning');
      setTimeout(() => {
        if (guide) guide.classList.remove('scanning');
        openBillConfirmSheet();
      }, 360);
    });
    el.querySelectorAll('[data-sample-idx]').forEach((b) => {
      b.addEventListener('click', () => loadSampleAndOpenSheet(Number(b.dataset.sampleIdx)));
    });
  }

  async function startLiveCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Camera unavailable — use Upload or Sample pills', 'error');
      return;
    }
    try {
      activeStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode } });
      renderCameraTab();
    } catch (e) {
      showToast('Camera permission denied — tap shutter or upload image', 'error');
    }
  }

  function stopLiveCamera() {
    if (activeStream) {
      activeStream.getTracks().forEach((t) => t.stop());
      activeStream = null;
    }
  }

  function handleBillUpload(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 540 / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        ocrDraft.imageData = canvas.toDataURL('image/jpeg', 0.68);
        if (!ocrDraft.merchant) ocrDraft.merchant = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 28) || 'Scanned Receipt';
        if (!ocrDraft.bank) ocrDraft.bank = 'UPI / Bank';
        if (!ocrDraft.utr) ocrDraft.utr = String(Math.floor(436300000000 + Math.random() * 99999999));
        renderCameraTab();
        openBillConfirmSheet();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function loadSampleAndOpenSheet(idx) {
    const s = SAMPLE_RECEIPTS[idx];
    if (!s) return;
    const guide = document.getElementById('cameraGuide');
    if (guide) guide.classList.add('scanning');
    setTimeout(() => {
      if (guide) guide.classList.remove('scanning');
      ocrDraft = {
        ...ocrDraft,
        merchant: s.merchant, amount: String(s.amount), bank: s.bank, date: s.date,
        utr: s.utr, type: s.type, category: s.category, hotspot: s.hotspot, spaceId: s.spaceId,
        rawText: s.rawText, overrideDup: false
      };
      openBillConfirmSheet();
    }, 380);
  }

  function openPasteOcrModal() {
    openModal('Paste UPI SMS / Receipt', `
      <div class="field">
        <label>SMS or Payment Receipt Text</label>
        <textarea class="textarea" id="pasteRawOcr" placeholder="Paid Rs. 1,450 to FreshMart via HDFC UPI on 29-12-2026. UTR: 436299112233">${escapeHtml(ocrDraft.rawText)}</textarea>
      </div>
      <button class="btn btn-yellow btn-block" id="runPasteParseBtn" type="button">Extract OCR Schema</button>
    `);
    document.getElementById('runPasteParseBtn').addEventListener('click', () => {
      const raw = document.getElementById('pasteRawOcr').value;
      ocrDraft.rawText = raw;
      const p = parseOcrText(raw);
      if (p.merchant) ocrDraft.merchant = p.merchant;
      if (p.amount) ocrDraft.amount = String(p.amount);
      if (p.bank) ocrDraft.bank = p.bank;
      if (p.date) ocrDraft.date = p.date;
      if (p.utr) ocrDraft.utr = p.utr;
      ocrDraft.overrideDup = false;
      openBillConfirmSheet();
    });
  }

  /* Sleek White Rounded Bottom-Sheet Confirmation Modal */
  function openBillConfirmSheet() {
    const dupTx = findDuplicateUtr(ocrDraft.utr);
    const shares = computeSplitShares(ocrDraft.amount, ocrDraft.splitMembers, ocrDraft.splitMode, ocrDraft.customShares);
    const splitSum = Object.values(shares).reduce((s, v) => s + v, 0);

    openModal('Confirm Scanned Bill', `
      ${dupTx ? `
        <div class="dup-warning" role="alert">
          <div style="font-size:1.25rem">⚠️</div>
          <div>
            <strong>Duplicate UTR Detected</strong>
            <p>UTR <b>${escapeHtml(dupTx.utr)}</b> already exists (${escapeHtml(dupTx.merchant)} · ${fmtINR(dupTx.amount)} on ${escapeHtml(dupTx.date)}).</p>
            <label style="display:flex;align-items:center;gap:6px;margin-top:6px;font-size:0.74rem;font-weight:700;cursor:pointer">
              <input type="checkbox" id="overrideDupChk" ${ocrDraft.overrideDup ? 'checked' : ''} /> Override & save anyway
            </label>
          </div>
        </div>
      ` : ''}

      <form id="confirmBillForm">
        <div class="field"><label>Merchant / Title</label><input class="input" id="fMerchant" required value="${escapeHtml(ocrDraft.merchant)}" placeholder="Sahyadri Fresh Mandi" /></div>
        <div class="field-row">
          <div class="field"><label>Amount (₹)</label><input class="input num" id="fAmount" type="number" min="1" required value="${escapeHtml(ocrDraft.amount)}" placeholder="1250" /></div>
          <div class="field"><label>Date</label><input class="input" id="fDate" type="date" required value="${escapeHtml(ocrDraft.date)}" /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Bank / App</label><input class="input" id="fBank" required value="${escapeHtml(ocrDraft.bank)}" placeholder="HDFC Bank UPI" /></div>
          <div class="field"><label>UTR / UPI Ref</label><input class="input num" id="fUtr" required value="${escapeHtml(ocrDraft.utr)}" placeholder="12-digit UTR" style="${dupTx ? 'border-color:var(--snap-red);background:var(--snap-red-soft)' : ''}" /></div>
        </div>

        <div class="field">
          <label>Classification</label>
          <div class="nw-toggle">
            <button class="nw-pill need ${ocrDraft.type === 'need' ? 'active' : ''}" data-nw="need" type="button">Need<small>Jeevana</small></button>
            <button class="nw-pill want ${ocrDraft.type === 'want' ? 'active' : ''}" data-nw="want" type="button">Want<small>Kama / Play</small></button>
          </div>
        </div>

        <div class="field-row">
          <div class="field"><label>Category</label><select class="select" id="fCategory">${CATEGORIES.map((c) => `<option value="${escapeHtml(c.id)}" ${ocrDraft.category === c.id ? 'selected' : ''}>${escapeHtml(c.id)}</option>`).join('')}</select></div>
          <div class="field"><label>Space</label><select class="select" id="fSpace">${state.spaces.map((s) => `<option value="${s.id}" ${ocrDraft.spaceId === s.id ? 'selected' : ''}>${s.emoji} ${escapeHtml(s.name)}</option>`).join('')}</select></div>
        </div>

        <div class="field-row">
          <div class="field"><label>Hotspot Tag</label><select class="select" id="fHotspot">${HOTSPOTS.map((h) => `<option value="${h.id}" ${ocrDraft.hotspot === h.id ? 'selected' : ''}>${h.emoji} ${escapeHtml(h.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Paid By</label><select class="select" id="fPaidBy">${MEMBERS.map((m) => `<option value="${m.id}" ${ocrDraft.paidBy === m.id ? 'selected' : ''}>${escapeHtml(m.short)}</option>`).join('')}</select></div>
        </div>

        <div class="field">
          <div class="row-between" style="margin-bottom:6px">
            <label style="margin:0">Split Members (Sum: <span class="num">${fmtINR(splitSum)}</span>)</label>
            <div class="row-gap">
              <button class="chip ${ocrDraft.splitMode === 'equal' ? 'active' : ''}" style="padding:3px 9px;font-size:0.68rem" data-split-mode="equal" type="button">Equal</button>
              <button class="chip ${ocrDraft.splitMode === 'custom' ? 'active' : ''}" style="padding:3px 9px;font-size:0.68rem" data-split-mode="custom" type="button">Custom</button>
            </div>
          </div>
          ${MEMBERS.map((m) => {
            const sel = ocrDraft.splitMembers.includes(m.id);
            const sh = shares[m.id] || 0;
            return `
              <div class="member-row ${sel ? 'selected' : ''}">
                <label style="display:flex;align-items:center;gap:8px;margin:0;cursor:pointer;font-size:0.84rem;font-weight:700;color:var(--text-primary)">
                  <input type="checkbox" data-split-mem="${m.id}" ${sel ? 'checked' : ''} /> ${m.emoji} ${escapeHtml(m.short)}
                </label>
                ${sel && ocrDraft.splitMode === 'custom'
                  ? `<input class="split-pct-input num" type="number" min="0" data-custom-share="${m.id}" value="${sh}" />`
                  : `<span class="num" data-share-for="${m.id}" style="font-size:0.82rem;font-weight:800">${sel ? fmtINR(sh) : '—'}</span>`
                }
              </div>
            `;
          }).join('')}
        </div>

        <button class="btn btn-yellow btn-block" type="submit" ${dupTx && !ocrDraft.overrideDup ? 'disabled' : ''}>
          ${canApproveSpace(ocrDraft.spaceId) ? 'Save & Approve Bill' : 'Submit for Approval'}
        </button>
      </form>
    `);

    const syncField = (id, key) => {
      document.getElementById(id).addEventListener('input', (e) => {
        ocrDraft[key] = e.target.value;
        if (key === 'amount') {
          const upd = computeSplitShares(ocrDraft.amount, ocrDraft.splitMembers, ocrDraft.splitMode, ocrDraft.customShares);
          document.querySelectorAll('[data-share-for]').forEach((sp) => {
            const mid = sp.dataset.shareFor;
            if (ocrDraft.splitMembers.includes(mid)) sp.textContent = fmtINR(upd[mid] || 0);
          });
        }
      });
    };
    syncField('fMerchant', 'merchant');
    syncField('fAmount', 'amount');
    syncField('fDate', 'date');
    syncField('fBank', 'bank');

    document.getElementById('fUtr').addEventListener('change', (e) => { ocrDraft.utr = e.target.value.trim(); ocrDraft.overrideDup = false; openBillConfirmSheet(); });
    const ovChk = document.getElementById('overrideDupChk');
    if (ovChk) ovChk.addEventListener('change', (e) => { ocrDraft.overrideDup = e.target.checked; openBillConfirmSheet(); });

    document.querySelectorAll('[data-nw]').forEach((b) => b.addEventListener('click', () => { ocrDraft.type = b.dataset.nw; openBillConfirmSheet(); }));
    document.getElementById('fCategory').addEventListener('change', (e) => {
      ocrDraft.category = e.target.value;
      const meta = CATEGORIES.find((c) => c.id === e.target.value);
      if (meta) { ocrDraft.hotspot = meta.hotspot; ocrDraft.type = meta.defaultType; }
      openBillConfirmSheet();
    });
    document.getElementById('fSpace').addEventListener('change', (e) => { ocrDraft.spaceId = e.target.value; openBillConfirmSheet(); });
    document.getElementById('fHotspot').addEventListener('change', (e) => ocrDraft.hotspot = e.target.value);
    document.getElementById('fPaidBy').addEventListener('change', (e) => ocrDraft.paidBy = e.target.value);

    document.querySelectorAll('[data-split-mode]').forEach((b) => b.addEventListener('click', () => {
      ocrDraft.splitMode = b.dataset.splitMode;
      if (ocrDraft.splitMode === 'custom') ocrDraft.customShares = computeSplitShares(ocrDraft.amount, ocrDraft.splitMembers, 'equal', {});
      openBillConfirmSheet();
    }));
    document.querySelectorAll('[data-split-mem]').forEach((chk) => chk.addEventListener('change', () => {
      const id = chk.dataset.splitMem;
      if (chk.checked && !ocrDraft.splitMembers.includes(id)) ocrDraft.splitMembers.push(id);
      if (!chk.checked) ocrDraft.splitMembers = ocrDraft.splitMembers.filter((m) => m !== id);
      if (!ocrDraft.splitMembers.length) ocrDraft.splitMembers = [ocrDraft.paidBy];
      openBillConfirmSheet();
    }));
    document.querySelectorAll('[data-custom-share]').forEach((inp) => inp.addEventListener('input', () => {
      ocrDraft.customShares[inp.dataset.customShare] = Number(inp.value) || 0;
    }));

    document.getElementById('confirmBillForm').addEventListener('submit', handleSaveScannedBill);
  }

  function handleSaveScannedBill(e) {
    e.preventDefault();
    const amt = Math.round(Number(ocrDraft.amount) || 0);
    if (amt <= 0) { showToast('Enter a valid amount', 'error'); return; }
    const dup = findDuplicateUtr(ocrDraft.utr);
    if (dup && !ocrDraft.overrideDup) { showToast('Blocked: duplicate UTR!', 'error'); return; }

    const shares = computeSplitShares(amt, ocrDraft.splitMembers, ocrDraft.splitMode, ocrDraft.customShares);
    const autoApproved = canApproveSpace(ocrDraft.spaceId);
    const tx = {
      id: 'tx-' + Date.now(),
      date: ocrDraft.date || new Date().toISOString().slice(0, 10),
      merchant: ocrDraft.merchant.trim(),
      amount: amt,
      bank: ocrDraft.bank.trim(),
      utr: ocrDraft.utr.trim().toUpperCase(),
      type: ocrDraft.type,
      category: ocrDraft.category,
      hotspot: ocrDraft.hotspot,
      spaceId: ocrDraft.spaceId,
      paidBy: ocrDraft.paidBy,
      splitMembers: [...ocrDraft.splitMembers],
      splitShares: shares,
      status: autoApproved ? 'approved' : 'pending',
      vaultTag: '',
      notes: ocrDraft.notes.trim(),
      imageData: ocrDraft.imageData || '',
      comments: []
    };
    state.transactions.unshift(tx);

    let iousCreated = 0;
    Object.entries(shares).forEach(([mem, shareAmt]) => {
      if (mem !== tx.paidBy && shareAmt > 0) {
        state.ious.unshift({
          id: 'iou-' + Date.now() + '-' + mem, from: mem, to: tx.paidBy, amount: shareAmt,
          reason: `${tx.merchant} (${tx.utr.slice(-6)})`, txId: tx.id, status: 'open',
          createdAt: tx.date, nudgeCount: 0, lastNudge: ''
        });
        iousCreated++;
      }
    });

    const playOver = getPlaySpent() > getPlayCap();
    logAudit('Bill Saved', `${tx.merchant} ${fmtINR(amt)} (UTR ${tx.utr})`);
    saveState();

    ocrDraft.merchant = ''; ocrDraft.amount = ''; ocrDraft.utr = ''; ocrDraft.imageData = ''; ocrDraft.rawText = ''; ocrDraft.overrideDup = false;
    closeModal();
    updateChrome();
    renderCameraTab();
    showToast(`Saved ${fmtINR(amt)}${iousCreated ? ` · +${iousCreated} IOU` : ''}${playOver && tx.type === 'want' ? ' · Play Cap Crossed!' : ''}`, playOver && tx.type === 'want' ? 'error' : 'success');
  }

  /* =====================================================================
     TAB 4 — STORIES / DISCOVER (Pure White + 2-Col Portrait Cards)
     ===================================================================== */
  function renderStoriesTab() {
    const el = document.getElementById('tab-stories');
    const playSpent = getPlaySpent();
    const playCap = getPlayCap();
    const playOver = playSpent > playCap;

    const totalOutflow = state.transactions.reduce((s, t) => s + Number(t.amount || 0), 0);
    const totalNeeds = state.transactions.filter((t) => t.type === 'need').reduce((s, t) => s + Number(t.amount || 0), 0);
    const needPct = totalOutflow ? Math.round((totalNeeds / totalOutflow) * 100) : 0;
    const goldenUnlock = getGoldenPotTarget();
    const cycleWealth = (getBucketAmount('freedom') + getBucketAmount('emergency')) * 22;

    const topZone = HOTSPOTS.map((h) => ({
      ...h, sum: state.transactions.filter((t) => t.hotspot === h.id).reduce((s, t) => s + Number(t.amount || 0), 0)
    })).sort((a, b) => b.sum - a.sum)[0];

    el.innerHTML = `
      <div class="stories-pad section-heading">
        <h3>Spaces</h3>
        <span class="meta">${playOver ? 'Play cap crossed' : 'All healthy'}</span>
      </div>

      <div class="stories-strip">
        ${state.spaces.map((sp) => {
          const spent = getSpaceSpent(sp.id);
          const cap = getSpaceCap(sp);
          const over = spent > cap;
          return `
            <button class="story-item" data-story-space="${sp.id}" type="button">
              <div class="story-ring ${over ? 'over-cap' : 'healthy'}">
                <div class="story-inner">${escapeHtml(sp.emoji)}</div>
              </div>
              <span class="story-label">${escapeHtml(sp.name)}</span>
              <span class="story-amt num ${over ? 'over' : ''}">${fmtINR(spent)}</span>
            </button>
          `;
        }).join('')}
      </div>

      ${playOver ? `
        <div class="play-alert-strip">
          <span style="font-size:1.1rem">🔴</span>
          <div><strong>Play / Outings over 7% cap:</strong> ${fmtINR(playSpent)} spent vs ${fmtINR(playCap)} limit (${fmtINR(playSpent - playCap)} over).</div>
        </div>
      ` : ''}

      <div class="stories-pad section-heading">
        <h3>For You · Kurrency Wrapped</h3>
        <span class="meta">2027 → 2028</span>
      </div>

      <div class="discover-grid">
        <button class="discover-card tall-hero" id="openWrappedBtn" type="button">
          <span class="discover-pill">Wrapped</span>
          <div>
            <div class="discover-big num">${fmtINR(cycleWealth)}</div>
            <div class="discover-title">Cycle Wealth Path</div>
            <div class="discover-sub">Jan 1, 2027 → Diwali Padwa 2028</div>
          </div>
        </button>

        <button class="discover-card yellow-grad" id="goldenCardBtn" type="button">
          <span class="discover-pill">Golden Pot</span>
          <div>
            <div class="discover-big num">${fmtINR(goldenUnlock)}</div>
            <div class="discover-title">12-Mo Unlock</div>
            <div class="discover-sub">${state.koshaSplit.goldenPotMonthsCompleted}/12 months funded</div>
          </div>
        </button>

        <button class="discover-card red-grad" data-story-space="play_space" type="button">
          <span class="discover-pill">Play Cap</span>
          <div>
            <div class="discover-big num">${Math.round((playSpent / Math.max(1, playCap)) * 100)}%</div>
            <div class="discover-title">${playOver ? 'Cap Crossed' : 'Within Cap'}</div>
            <div class="discover-sub">${fmtINR(playSpent)} / ${fmtINR(playCap)}</div>
          </div>
        </button>

        <button class="discover-card blue-grad" id="needRatioBtn" type="button">
          <span class="discover-pill">Discipline</span>
          <div>
            <div class="discover-big num">${needPct}% Need</div>
            <div class="discover-title">Jeevana vs Kama</div>
            <div class="discover-sub">${100 - needPct}% Want spending</div>
          </div>
        </button>

        <button class="discover-card purple-grad" id="hotspotCardBtn" type="button">
          <span class="discover-pill">Top Tag</span>
          <div>
            <div class="discover-big">${topZone ? topZone.emoji + ' ' + escapeHtml(topZone.name.split(' ')[0]) : '—'}</div>
            <div class="discover-title">Zero-GPS Leader</div>
            <div class="discover-sub">${topZone ? fmtINR(topZone.sum) : 'No data'}</div>
          </div>
        </button>

        <button class="discover-card green-grad" id="taxFundCardBtn" type="button">
          <span class="discover-pill">Shield</span>
          <div>
            <div class="discover-big num">${fmtINR(state.koshaSplit.houseTaxSaved)}</div>
            <div class="discover-title">Property Tax Fund</div>
            <div class="discover-sub">Goal ${fmtINR(state.koshaSplit.houseTaxAnnualTarget)} / yr</div>
          </div>
        </button>
      </div>
    `;

    el.querySelectorAll('[data-story-space]').forEach((b) => b.addEventListener('click', () => openStoryViewer(b.dataset.storySpace)));
    document.getElementById('openWrappedBtn').addEventListener('click', () => openWrappedViewer(0));
    document.getElementById('goldenCardBtn').addEventListener('click', openKoshaDrawer);
    document.getElementById('needRatioBtn').addEventListener('click', () => switchTab('spotlight'));
    document.getElementById('hotspotCardBtn').addEventListener('click', () => { mapMode = 'heatmap'; switchTab('map'); });
    document.getElementById('taxFundCardBtn').addEventListener('click', () => { mapMode = 'wealth'; switchTab('map'); });
  }

  function openStoryViewer(spaceId) {
    const idx = Math.max(0, state.spaces.findIndex((s) => s.id === spaceId));
    const sp = state.spaces[idx];
    const list = state.transactions.filter((t) => t.spaceId === sp.id);
    const spent = list.reduce((s, t) => s + Number(t.amount || 0), 0);
    const cap = getSpaceCap(sp);
    const over = spent > cap;

    const ov = document.getElementById('storyOverlay');
    ov.className = 'story-overlay' + (over ? ' over-cap' : '');
    ov.hidden = false;
    ov.innerHTML = `
      <div class="story-bars">${state.spaces.map((_, i) => `<div class="story-bar ${i < idx ? 'done' : i === idx ? 'active' : ''}"></div>`).join('')}</div>
      <div class="row-between" style="margin-bottom:18px">
        <div class="row-gap">
          <span style="font-size:1.5rem">${escapeHtml(sp.emoji)}</span>
          <div>
            <div style="font-weight:800">${escapeHtml(sp.name)}</div>
            <div style="font-size:0.72rem;opacity:0.75">${list.length} receipts</div>
          </div>
        </div>
        <button class="circle-close-btn" id="closeStoryBtn" type="button" style="background:rgba(255,255,255,0.18);color:#fff">✕</button>
      </div>
      <div style="text-align:center;margin:12px 0 22px">
        <div style="font-size:0.74rem;font-weight:800;text-transform:uppercase;opacity:0.85">${over ? 'Monthly Cap Crossed' : 'Within Monthly Cap'}</div>
        <div class="num" style="font-size:2.6rem;font-weight:900;margin:6px 0">${fmtINR(spent)}</div>
        <div style="font-size:0.82rem;opacity:0.85">Cap: ${fmtINR(cap)}</div>
      </div>
      <div style="flex:1;overflow-y:auto">
        ${list.map((t) => `
          <div style="display:flex;justify-content:space-between;padding:11px 12px;border-radius:14px;background:rgba(255,255,255,0.1);margin-bottom:8px">
            <div><div style="font-weight:700;font-size:0.86rem">${escapeHtml(t.merchant)}</div><div style="font-size:0.7rem;opacity:0.75">${escapeHtml(t.date)} · ${escapeHtml(t.paidBy)}</div></div>
            <div class="num" style="font-weight:800">${fmtINR(t.amount)}</div>
          </div>
        `).join('')}
      </div>
      <div class="row-between mt-10">
        <button class="btn btn-sm" id="prevStoryBtn" type="button" style="background:rgba(255,255,255,0.18);color:#fff">Prev</button>
        <button class="btn btn-yellow btn-sm" id="nextStoryBtn" type="button">Next</button>
      </div>
    `;
    clearTimeout(storyTimer);
    const next = () => (idx + 1 >= state.spaces.length ? closeStoryViewer() : openStoryViewer(state.spaces[idx + 1].id));
    storyTimer = setTimeout(next, 5000);
    document.getElementById('closeStoryBtn').addEventListener('click', closeStoryViewer);
    document.getElementById('nextStoryBtn').addEventListener('click', next);
    document.getElementById('prevStoryBtn').addEventListener('click', () => openStoryViewer(state.spaces[(idx - 1 + state.spaces.length) % state.spaces.length].id));
  }

  function closeStoryViewer() {
    clearTimeout(storyTimer);
    document.getElementById('storyOverlay').hidden = true;
  }

  function openWrappedViewer(idx) {
    const freedom22 = getBucketAmount('freedom') * 22;
    const emergency22 = getBucketAmount('emergency') * 22;
    const goldenUnlock = getGoldenPotTarget();
    const dharma22 = getBucketAmount('dharma') * 22;

    const slides = [
      { tag: 'Chapter 1', icon: '🗓️', title: 'Jan 1, 2027 → Diwali Padwa 2028', big: '22 Months', desc: 'Your Pay-Yourself-First window inside Kakshagram.' },
      { tag: 'Chapter 2', icon: '📈', title: 'Artha + Rakshana Path', big: fmtINR(freedom22 + emergency22), desc: `Financial Freedom (${fmtINR(freedom22)}) + Emergency Shield (${fmtINR(emergency22)}).` },
      { tag: 'Chapter 3', icon: '✨', title: 'Golden Month Unlock', big: fmtINR(goldenUnlock), desc: `12-month rolling Golden Pot (${state.koshaSplit.goldenPotMonthsCompleted}/12 funded).` },
      { tag: 'Chapter 4', icon: '🙏', title: 'Dharma / Seva Impact', big: fmtINR(dharma22), desc: 'Projected 7% Seva allocation across the 22-month cycle.' }
    ];
    const s = slides[idx] || slides[0];
    const ov = document.getElementById('wrappedOverlay');
    ov.hidden = false;
    ov.innerHTML = `
      <div class="story-bars">${slides.map((_, i) => `<div class="story-bar ${i <= idx ? 'done' : ''}"></div>`).join('')}</div>
      <div class="row-between">
        <span class="badge badge-yellow">${s.tag}</span>
        <button class="circle-close-btn" id="closeWrapBtn" type="button" style="background:rgba(255,255,255,0.18);color:#fff">✕</button>
      </div>
      <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:12px">
        <div style="font-size:3.2rem;margin-bottom:10px">${s.icon}</div>
        <div style="font-size:1rem;font-weight:700;opacity:0.85">${escapeHtml(s.title)}</div>
        <div class="num" style="font-size:2.4rem;font-weight:900;color:var(--snap-yellow);margin:10px 0">${escapeHtml(s.big)}</div>
        <p style="font-size:0.88rem;line-height:1.5;max-width:290px;opacity:0.82">${escapeHtml(s.desc)}</p>
      </div>
      <div class="row-between">
        <button class="btn btn-sm" id="prevWrapBtn" type="button" ${idx === 0 ? 'disabled' : ''} style="background:rgba(255,255,255,0.18);color:#fff">Back</button>
        <button class="btn btn-yellow btn-sm" id="nextWrapBtn" type="button">${idx === slides.length - 1 ? 'Done' : 'Next'}</button>
      </div>
    `;
    document.getElementById('closeWrapBtn').addEventListener('click', () => ov.hidden = true);
    document.getElementById('prevWrapBtn').addEventListener('click', () => openWrappedViewer(Math.max(0, idx - 1)));
    document.getElementById('nextWrapBtn').addEventListener('click', () => idx >= slides.length - 1 ? (ov.hidden = true) : openWrappedViewer(idx + 1));
  }

  /* =====================================================================
     TAB 5 — SPOTLIGHT (Full-Bleed Pure Black Vertical Receipt Feed)
     ===================================================================== */
  function renderSpotlightTab() {
    const el = document.getElementById('tab-spotlight');
    const items = state.transactions.filter((t) => {
      if (spotlightFilter === 'need') return t.type === 'need';
      if (spotlightFilter === 'want') return t.type === 'want';
      if (spotlightFilter === 'vaulted') return Boolean(t.vaultTag);
      if (spotlightFilter === 'pending') return t.status === 'pending';
      return true;
    });

    el.innerHTML = `
      <div class="spotlight-filters">
        <button class="spot-pill ${spotlightFilter === 'all' ? 'active' : ''}" data-spot-filter="all">All</button>
        <button class="spot-pill ${spotlightFilter === 'need' ? 'active' : ''}" data-spot-filter="need">Needs</button>
        <button class="spot-pill ${spotlightFilter === 'want' ? 'active' : ''}" data-spot-filter="want">Wants</button>
        <button class="spot-pill ${spotlightFilter === 'vaulted' ? 'active' : ''}" data-spot-filter="vaulted">Vaulted</button>
        <button class="spot-pill ${spotlightFilter === 'pending' ? 'active' : ''}" data-spot-filter="pending">Pending</button>
      </div>

      ${items.length ? items.map((tx) => {
        const sp = getSpace(tx.spaceId);
        const cCount = (tx.comments || []).length;
        return `
          <article class="spotlight-slide ${tx.type === 'want' ? 'want-slide' : ''}">
            <div class="spot-receipt-card">
              ${tx.imageData ? `<img class="spot-receipt-img" src="${tx.imageData}" alt="${escapeHtml(tx.merchant)}" />` : ''}
              <div class="spot-receipt-top">
                <span class="badge ${tx.type === 'need' ? 'badge-need' : 'badge-want'}">${tx.type === 'need' ? 'Need · Jeevana' : 'Want · Kama'}</span>
                <span class="badge ${tx.status === 'approved' ? 'badge-green' : 'badge-want'}">${tx.status === 'approved' ? 'Approved' : 'Pending'}</span>
              </div>
              <div class="spot-receipt-merchant">${escapeHtml(tx.merchant)}</div>
              <div class="spot-receipt-amt num">${fmtINR(tx.amount)}</div>
              <div class="spot-kv"><span>Bank</span><span>${escapeHtml(tx.bank)}</span></div>
              <div class="spot-kv"><span>UTR Ref</span><span class="num">${escapeHtml(tx.utr)}</span></div>
              <div class="spot-kv"><span>Date</span><span>${escapeHtml(tx.date)}</span></div>
              <div class="spot-kv"><span>Category</span><span>${escapeHtml(tx.category)}</span></div>
              <div class="spot-kv"><span>Split</span><span>${(tx.splitMembers || [tx.paidBy]).join(', ')}</span></div>
              ${tx.vaultTag ? `<div class="spot-kv"><span>Vault</span><span style="color:var(--snap-purple)">${escapeHtml(tx.vaultTag)}</span></div>` : ''}
            </div>

            <div class="spot-caption">
              <div class="spot-caption-title">${sp.emoji} ${escapeHtml(sp.name)} · ${escapeHtml(tx.merchant)}</div>
              <div class="spot-caption-meta">${escapeHtml(tx.notes || 'Digitized receipt · Kakshagram Kurrency')}</div>
            </div>

            <div class="spot-rail">
              <button class="spot-rail-btn ${tx.vaultTag ? 'saved' : ''}" data-spot-vault="${tx.id}" type="button">
                <span class="spot-rail-icon">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="${tx.vaultTag ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.1"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
                </span>
                <span>${tx.vaultTag ? 'Saved' : 'Vault'}</span>
              </button>

              <button class="spot-rail-btn" data-spot-comment="${tx.id}" type="button">
                <span class="spot-rail-icon">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                </span>
                <span>${cCount}</span>
              </button>

              <button class="spot-rail-btn" data-spot-share="${tx.id}" type="button">
                <span class="spot-rail-icon">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
                </span>
                <span>Share</span>
              </button>

              <button class="spot-rail-btn" data-spot-split="${tx.id}" type="button">
                <span class="spot-rail-icon">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                </span>
                <span>Split</span>
              </button>
            </div>
          </article>
        `;
      }).join('') : `<div class="empty-state" style="color:rgba(255,255,255,0.65);padding-top:160px">No receipts match this filter.</div>`}
    `;

    el.querySelectorAll('[data-spot-filter]').forEach((b) => b.addEventListener('click', () => { spotlightFilter = b.dataset.spotFilter; renderSpotlightTab(); }));
    el.querySelectorAll('[data-spot-vault]').forEach((b) => b.addEventListener('click', () => openVaultModal(b.dataset.spotVault)));
    el.querySelectorAll('[data-spot-comment]').forEach((b) => b.addEventListener('click', () => openCommentsModal(b.dataset.spotComment)));
    el.querySelectorAll('[data-spot-share]').forEach((b) => b.addEventListener('click', () => {
      const tx = state.transactions.find((t) => t.id === b.dataset.spotShare);
      if (!tx) return;
      shareText(tx.merchant, `${tx.merchant}\n${fmtINR(tx.amount)} (${tx.type})\nBank: ${tx.bank}\nUTR: ${tx.utr}\nDate: ${tx.date}`);
    }));
    el.querySelectorAll('[data-spot-split]').forEach((b) => b.addEventListener('click', () => openReimburseModal(b.dataset.spotSplit)));
  }

  function openVaultModal(txId) {
    const tx = state.transactions.find((t) => t.id === txId);
    if (!tx) return;
    openModal('Save to Vault', `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        ${VAULT_TAGS.map((tag) => `<button class="btn ${tx.vaultTag === tag ? 'btn-purple' : 'btn-ghost'} btn-sm" data-pick-vault="${escapeHtml(tag)}" type="button">${escapeHtml(tag)}</button>`).join('')}
      </div>
      ${tx.vaultTag ? `<button class="btn btn-red btn-sm btn-block mt-10" id="clearVaultBtn" type="button">Remove from Vault</button>` : ''}
    `);
    document.querySelectorAll('[data-pick-vault]').forEach((b) => b.addEventListener('click', () => {
      tx.vaultTag = b.dataset.pickVault; saveState(); closeModal(); renderSpotlightTab();
      showToast(`Saved to ${tx.vaultTag}`, 'success');
    }));
    const clr = document.getElementById('clearVaultBtn');
    if (clr) clr.addEventListener('click', () => { tx.vaultTag = ''; saveState(); closeModal(); renderSpotlightTab(); });
  }

  function openCommentsModal(txId) {
    const tx = state.transactions.find((t) => t.id === txId);
    if (!tx) return;
    const role = getCurrentRole();
    tx.comments = tx.comments || [];
    openModal(`Queries · ${tx.merchant}`, `
      <div style="max-height:240px;overflow-y:auto;margin-bottom:10px">
        ${tx.comments.length ? tx.comments.map((c) => `
          <div class="chat-bubble ${c.author === role.user ? 'outgoing' : 'incoming'}">
            <div class="sender">${escapeHtml(c.author)} · ${escapeHtml(c.ts)}</div>
            <div>${escapeHtml(c.text)}</div>
          </div>
        `).join('') : '<div class="empty-state" style="padding:14px">No queries yet.</div>'}
      </div>
      <form id="commentForm" style="display:flex;gap:7px">
        <input class="input" type="text" required placeholder="Ask about this bill..." />
        <button class="btn btn-blue btn-sm" type="submit">Post</button>
      </form>
    `);
    document.getElementById('commentForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const val = e.target.querySelector('input').value.trim();
      if (!val) return;
      tx.comments.push({ id: 'c-' + Date.now(), author: role.user, text: val, ts: 'Just now' });
      saveState(); openCommentsModal(txId); renderSpotlightTab();
    });
  }

  function openReimburseModal(txId) {
    const tx = state.transactions.find((t) => t.id === txId);
    if (!tx) return;
    const sel = new Set(tx.splitMembers || [tx.paidBy]);
    openModal('Split / Reimburse', `
      <p class="text-muted" style="margin-top:0">${escapeHtml(tx.merchant)} (${fmtINR(tx.amount)}) paid by <strong>${escapeHtml(tx.paidBy)}</strong>.</p>
      <div id="reimbList">
        ${MEMBERS.map((m) => `
          <label class="member-row" style="cursor:pointer">
            <span style="display:flex;align-items:center;gap:8px;font-weight:700"><input type="checkbox" value="${m.id}" ${sel.has(m.id) ? 'checked' : ''} /> ${m.emoji} ${escapeHtml(m.name)}</span>
          </label>
        `).join('')}
      </div>
      <button class="btn btn-purple btn-block mt-10" id="applySplitBtn" type="button">Apply Split & Create IOUs</button>
    `);
    document.getElementById('applySplitBtn').addEventListener('click', () => {
      const checked = Array.from(document.querySelectorAll('#reimbList input:checked')).map((i) => i.value);
      if (!checked.length) return;
      const shares = computeSplitShares(tx.amount, checked, 'equal', {});
      tx.splitMembers = checked; tx.splitShares = shares;
      let added = 0;
      Object.entries(shares).forEach(([mem, amt]) => {
        if (mem !== tx.paidBy && amt > 0) {
          state.ious.unshift({ id: 'iou-' + Date.now() + '-' + mem, from: mem, to: tx.paidBy, amount: amt, reason: `Split: ${tx.merchant}`, txId: tx.id, status: 'open', createdAt: new Date().toISOString().slice(0, 10), nudgeCount: 0, lastNudge: '' });
          added++;
        }
      });
      saveState(); updateChrome(); closeModal(); renderSpotlightTab();
      showToast(`Created ${added} IOU(s)`, 'success');
    });
  }

  function shareText(title, text) {
    if (navigator.share) { navigator.share({ title, text }).catch(() => {}); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(() => {});
    showToast('Copied to clipboard', 'success');
  }

  /* =====================================================================
     KOSHA SPLIT DRAWER (Pure White Snapchat Sheet)
     ===================================================================== */
  function renderKoshaDrawer() {
    const body = document.getElementById('koshaDrawerBody');
    const editable = canEditGlobalSplit();
    const ks = state.koshaSplit;
    const totalPct = ks.buckets.reduce((s, b) => s + Number(b.pct || 0), 0);
    const groupSum = (g) => ks.buckets.filter((b) => b.group === g).reduce((s, b) => s + Number(b.pct || 0), 0);
    const goldenUnlock = getGoldenPotTarget();

    body.innerHTML = `
      <div class="formula-card">
        <div class="formula-line">Income − Investments − Savings = Spendings</div>
        <div class="formula-sub">Pay Yourself First · Arthashastra Allocation</div>
      </div>

      <div class="field-row" style="align-items:end;margin-bottom:10px">
        <div class="field mb-0">
          <label>Monthly Income (₹)</label>
          <input class="input num" type="number" id="ksIncomeInput" value="${ks.monthlyIncome}" min="1000" step="1000" ${editable ? '' : 'disabled'} />
        </div>
        <div style="text-align:right;padding-bottom:6px">
          <div class="text-muted" style="font-size:0.68rem">Allocation Total</div>
          <div class="num" id="ksTotalPct" style="font-size:1.25rem;font-weight:900;color:${totalPct === 100 ? 'var(--snap-green)' : 'var(--snap-red)'}">${totalPct}%</div>
        </div>
      </div>

      <div class="snap-card-subtle row-between" style="font-size:0.72rem;font-weight:800;padding:8px 12px">
        <span style="color:var(--snap-blue)">Savings ${groupSum('savings')}%</span>
        <span>Spendings ${groupSum('spendings')}%</span>
        <span style="color:var(--snap-purple)">Invest ${groupSum('investments')}%</span>
      </div>

      ${!editable ? `<div class="snap-card-subtle text-muted">Read-only view. Switch to CR · L3 to edit Kosha Split.</div>` : ''}

      <div id="ksBucketsList">
        ${ks.buckets.map((b) => {
          const alloc = Math.round((ks.monthlyIncome * b.pct) / 100);
          const actual = getBucketActual(b.key);
          const used = alloc > 0 ? Math.min(100, Math.round((actual / alloc) * 100)) : 0;
          const over = b.key === 'play' && actual > alloc;
          const barCls = over ? 'red' : (b.group === 'investments' ? 'purple' : (b.key === 'golden_pot' ? 'yellow' : 'green'));
          return `
            <div class="split-row">
              <div class="split-row-top">
                <div style="min-width:0">
                  <div class="split-row-name">${escapeHtml(b.label)}</div>
                  <div class="split-row-sub">${escapeHtml(b.note)}</div>
                </div>
                <div style="text-align:right">
                  <div class="row-gap" style="justify-content:flex-end">
                    <input class="split-pct-input num" type="number" min="0" max="100" data-bucket-pct="${b.key}" value="${b.pct}" ${editable ? '' : 'disabled'} />
                    <span style="font-size:0.76rem;font-weight:800">%</span>
                  </div>
                  <div class="num" data-bucket-amt="${b.key}" style="font-size:0.74rem;font-weight:800;margin-top:2px">${fmtINR(alloc)}/mo</div>
                </div>
              </div>
              <div class="progress-track" style="height:5px;margin-top:6px"><div class="progress-fill ${barCls}" style="width:${used}%"></div></div>
              <div class="row-between" style="font-size:0.66rem;font-weight:600;color:var(--text-secondary);margin-top:4px">
                <span>Logged: ${fmtINR(actual)}${over ? ' (Over cap)' : ''}</span>
                ${b.key === 'golden_pot' ? `<span data-golden-unlock style="font-weight:800;color:var(--text-primary)">12-mo: ${fmtINR(goldenUnlock)}</span>` : `<span>${b.group}</span>`}
              </div>
            </div>
          `;
        }).join('')}
      </div>

      ${editable ? `
        <button class="btn btn-yellow btn-block mt-10" id="saveKoshaBtn" type="button">Save Kosha Split</button>
        <button class="btn btn-ghost btn-sm btn-block mt-6" id="resetKoshaDefaultBtn" type="button">Reset Default 100% Split</button>
      ` : ''}
    `;

    if (editable) {
      const saveBtn = document.getElementById('saveKoshaBtn');
      const recalc = () => {
        const inc = Number(document.getElementById('ksIncomeInput').value) || 0;
        let sum = 0;
        body.querySelectorAll('[data-bucket-pct]').forEach((inp) => {
          const pct = Number(inp.value) || 0;
          sum += pct;
          const row = inp.closest('.split-row');
          if (row) {
            const amtEl = row.querySelector('[data-bucket-amt]');
            if (amtEl) amtEl.textContent = fmtINR(Math.round((inc * pct) / 100)) + '/mo';
            const u = row.querySelector('[data-golden-unlock]');
            if (u) u.textContent = '12-mo: ' + fmtINR(Math.round((inc * pct) / 100) * 12);
          }
        });
        const tot = document.getElementById('ksTotalPct');
        tot.textContent = sum + '%';
        tot.style.color = sum === 100 ? 'var(--snap-green)' : 'var(--snap-red)';
        saveBtn.disabled = sum !== 100 || inc <= 0;
      };
      document.getElementById('ksIncomeInput').addEventListener('input', recalc);
      body.querySelectorAll('[data-bucket-pct]').forEach((i) => i.addEventListener('input', recalc));
      saveBtn.addEventListener('click', () => {
        const inc = Math.round(Number(document.getElementById('ksIncomeInput').value) || 100000);
        ks.monthlyIncome = inc;
        body.querySelectorAll('[data-bucket-pct]').forEach((i) => {
          const b = ks.buckets.find((x) => x.key === i.dataset.bucketPct);
          if (b) b.pct = Math.max(0, Number(i.value) || 0);
        });
        logAudit('Kosha Split Updated', `Income ${fmtINR(inc)}`);
        saveState(); updateChrome(); renderKoshaDrawer(); renderActiveTab();
        showToast('Kosha Split saved', 'success');
      });
      document.getElementById('resetKoshaDefaultBtn').addEventListener('click', () => {
        state.koshaSplit = createSeedState().koshaSplit;
        saveState(); updateChrome(); renderKoshaDrawer(); renderActiveTab();
        showToast('Restored default split', 'success');
      });
    }
  }

  /* =====================================================================
     ROLE SWITCHER & SETTINGS / GOOGLE SHEETS SYNC
     ===================================================================== */
  function openRoleModal() {
    openModal('Authority Hierarchy', `
      <p class="text-muted" style="margin-top:0">Switch active role to preview Kakshagram permission levels:</p>
      ${Object.values(ROLES).map((r) => `
        <button class="chat-row" data-switch-role="${r.id}" type="button" style="border-radius:14px;border:1.5px solid ${state.activeRole === r.id ? 'var(--text-primary)' : 'var(--border-light)'};margin-bottom:8px">
          <div class="chat-avatar-ring plain"><div class="chat-avatar-inner" style="background:var(--snap-yellow);font-size:0.86rem">${r.short}</div></div>
          <div class="chat-main">
            <div class="chat-name">${escapeHtml(r.title)}</div>
            <div style="font-size:0.72rem;color:var(--text-secondary);margin-top:2px;line-height:1.3">${escapeHtml(r.desc)}</div>
          </div>
        </button>
      `).join('')}
    `);
    document.querySelectorAll('[data-switch-role]').forEach((b) => b.addEventListener('click', () => {
      state.activeRole = b.dataset.switchRole;
      saveState(); updateChrome(); renderActiveTab(); closeModal();
      showToast(`Role: ${getCurrentRole().title}`, 'success');
    }));
  }

  function buildSyncPayload() {
    const payload = {
      app: 'Kurrency', ecosystem: 'Kakshagram', exportedAt: new Date().toISOString(),
      koshaSplit: state.koshaSplit, assets: state.assets, spaces: state.spaces,
      transactions: state.transactions.map(({ imageData, ...rest }) => rest),
      ious: state.ious, auditLog: state.auditLog
    };
    if (state.sync.includeImages) {
      payload.receiptFiles = state.transactions.filter((t) => t.imageData).map((t) => ({ filename: `Kurrency_${t.date}_${t.utr}.jpg`, dataUrl: t.imageData }));
    }
    return payload;
  }

  function openSettingsModal() {
    const s = state.sync;
    const auditOk = canViewAudit();
    openModal('Settings & Sync', `
      <div class="snap-card">
        <div class="section-heading" style="margin-top:0"><h3>Google Sheets + Drive Sync</h3><span class="meta">${s.lastSyncedAt ? 'Synced' : 'Local'}</span></div>
        <div class="field"><label>Apps Script Web App URL</label><input class="input" id="webhookUrlInput" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="${escapeHtml(s.webhookUrl)}" /></div>
        <label style="display:flex;align-items:center;gap:7px;font-size:0.75rem;font-weight:600;margin-bottom:10px;cursor:pointer">
          <input type="checkbox" id="syncImagesChk" ${s.includeImages ? 'checked' : ''} /> Upload receipt images to Drive
        </label>
        <div class="field-row">
          <button class="btn btn-yellow btn-sm" id="syncNowBtn" type="button">Sync Now</button>
          <button class="btn btn-ghost btn-sm" id="saveWebhookBtn" type="button">Save URL</button>
        </div>
        <div class="text-muted mt-6" id="syncStatusText">Status: <strong>${escapeHtml(s.lastStatus)}</strong></div>
      </div>

      <div class="snap-card">
        <div class="section-heading" style="margin-top:0"><h3>Backup & Export</h3><span class="meta">Offline PWA</span></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <button class="btn btn-ghost btn-sm" id="exportJsonBtn" type="button">Export JSON</button>
          <button class="btn btn-ghost btn-sm" id="exportCsvBtn" type="button">Export CSV</button>
          <label class="btn btn-ghost btn-sm" style="cursor:pointer">Import JSON<input type="file" id="importJsonInput" accept=".json" hidden /></label>
          <button class="btn btn-red btn-sm" id="resetDemoBtn" type="button">Reset Demo</button>
        </div>
      </div>

      <div class="snap-card">
        <div class="row-between" style="margin-bottom:6px">
          <h3 style="margin:0;font-size:0.88rem">Code.gs Snippet</h3>
          <button class="btn btn-ghost btn-sm" id="copyGasBtn" type="button">Copy</button>
        </div>
        <pre class="code-box">${escapeHtml(APPS_SCRIPT_SNIPPET)}</pre>
      </div>

      <div class="snap-card">
        <div class="section-heading" style="margin-top:0"><h3>Audit Log</h3><span class="meta">${auditOk ? `${state.auditLog.length}` : 'CR only'}</span></div>
        ${auditOk
          ? `<div style="max-height:150px;overflow-y:auto">${state.auditLog.slice(0, 15).map((a) => `<div class="audit-item"><strong>${escapeHtml(a.action)}</strong> · ${escapeHtml(a.actor)} (${escapeHtml(a.ts)})<div>${escapeHtml(a.detail)}</div></div>`).join('')}</div>`
          : '<div class="text-muted">Restricted to Chief Registrar (CR · L3).</div>'
        }
      </div>
    `);

    document.getElementById('saveWebhookBtn').addEventListener('click', () => {
      state.sync.webhookUrl = document.getElementById('webhookUrlInput').value.trim();
      state.sync.includeImages = document.getElementById('syncImagesChk').checked;
      saveState(); showToast('Webhook saved', 'success');
    });
    document.getElementById('syncNowBtn').addEventListener('click', async () => {
      const url = document.getElementById('webhookUrlInput').value.trim();
      if (!url) { showToast('Paste your /exec URL first', 'error'); return; }
      state.sync.webhookUrl = url;
      const st = document.getElementById('syncStatusText');
      st.innerHTML = 'Status: <strong>Syncing...</strong>';
      try {
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(buildSyncPayload()) });
        state.sync.lastSyncedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
        state.sync.lastStatus = res.ok ? 'Synced' : `HTTP ${res.status}`;
        saveState();
        st.innerHTML = `Status: <strong>${escapeHtml(state.sync.lastStatus)}</strong>`;
        showToast('Sync sent', 'success');
      } catch (e) {
        state.sync.lastStatus = 'Offline / CORS blocked';
        saveState();
        st.innerHTML = `Status: <strong>${escapeHtml(state.sync.lastStatus)}</strong>`;
        showToast('Offline — local data stays safe', 'error');
      }
    });
    document.getElementById('exportJsonBtn').addEventListener('click', () => downloadFile('kurrency-backup.json', JSON.stringify(buildSyncPayload(), null, 2), 'application/json'));
    document.getElementById('exportCsvBtn').addEventListener('click', () => {
      const headers = ['Date', 'Merchant', 'Amount', 'Type', 'Category', 'Hotspot', 'Space', 'PaidBy', 'Bank', 'UTR', 'Status', 'Vault'];
      const rows = state.transactions.map((t) => [t.date, t.merchant, t.amount, t.type, t.category, t.hotspot, getSpace(t.spaceId).name, t.paidBy, t.bank, t.utr, t.status, t.vaultTag || ''].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
      downloadFile('kurrency-transactions.csv', [headers.join(','), ...rows].join('\n'), 'text/csv');
    });
    document.getElementById('importJsonInput').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const d = JSON.parse(r.result);
          if (d.transactions) state.transactions = d.transactions;
          if (d.ious) state.ious = d.ious;
          if (d.spaces) state.spaces = d.spaces;
          if (d.koshaSplit) state.koshaSplit = d.koshaSplit;
          if (d.assets) state.assets = d.assets;
          saveState(); updateChrome(); renderActiveTab(); closeModal();
          showToast('Backup imported', 'success');
        } catch (err) { showToast('Invalid JSON file', 'error'); }
      };
      r.readAsText(f);
    });
    document.getElementById('copyGasBtn').addEventListener('click', () => {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(APPS_SCRIPT_SNIPPET).catch(() => {});
      showToast('Code.gs copied', 'success');
    });
    document.getElementById('resetDemoBtn').addEventListener('click', () => {
      if (!confirm('Reset Kurrency to fresh demo data?')) return;
      state = createSeedState();
      saveState(); updateChrome(); renderActiveTab(); closeModal();
      showToast('Demo data reset', 'success');
    });
  }

  function downloadFile(filename, content, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: mime }));
    a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 200);
  }

  /* ---------- Service Worker Registration ---------- */
  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').then((reg) => reg.update()).catch(() => {});
    }
  }

  /* ---------- Safe Bootstrap (Never Blank!) ---------- */
  function init() {
    try {
      document.querySelectorAll('.nav-tab').forEach((btn) => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
      });
      document.getElementById('roleBadgeBtn').addEventListener('click', openRoleModal);
      document.getElementById('searchBtn').addEventListener('click', openSearchModal);
      document.getElementById('koshaDrawerBtn').addEventListener('click', openKoshaDrawer);
      document.getElementById('closeKoshaDrawer').addEventListener('click', closeKoshaDrawer);
      document.getElementById('koshaBackdrop').addEventListener('click', closeKoshaDrawer);
      document.getElementById('settingsBtn').addEventListener('click', openSettingsModal);
      document.getElementById('closeModalBtn').addEventListener('click', closeModal);
      document.getElementById('modalBackdrop').addEventListener('click', closeModal);

      updateChrome();
      renderActiveTab();
      registerServiceWorker();
    } catch (err) {
      if (window.__kurrencyError) window.__kurrencyError(err.message || String(err));
      else alert('Kurrency error: ' + (err.message || err));
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
