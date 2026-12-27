/* =====================================================================
   KURRENCY — Kakshagram Ecosystem PWA
   Single-page application logic, Kosha Split engine, 3-level authority,
   Zero-GPS hotspot & wealth map, Smart OCR scanner + duplicate UTR guard,
   Stories/Wrapped, Spotlight visual bill feed, and Google Sheets sync.
   ===================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'kurrency_kakshagram_v1';

  /* ---------- Constants & Domain Metadata ---------- */
  const ROLES = {
    L3: { id: 'L3', label: 'CR · L3', title: 'Chief Registrar / Kosha Nayak', user: 'CR', desc: 'Full control, all space approvals, Kosha Split config, reserve edits & audit access.' },
    L2: { id: 'L2', label: 'Co-Admin · L2', title: 'Space Co-Admin', user: 'Ananya', assignedSpace: 'family', desc: 'Manage bills & approve splits inside Family Ghar only. Global split & audit are locked.' },
    L1: { id: 'L1', label: 'Member · L1', title: 'Standard Member', user: 'Rohan', desc: 'Add bills, view space transparency, post queries & settle IOUs. Approvals are locked.' }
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
      date: '2026-12-27',
      utr: '436299881104',
      type: 'need',
      category: 'Groceries & Kitchen',
      hotspot: 'kitchen',
      spaceId: 'family',
      rawText: 'Paid Rs. 1,840.00 to Sahyadri Fresh Mandi via HDFC Bank UPI on 27-12-2026. UPI Ref/UTR: 436299881104'
    },
    {
      label: 'Play Dinner',
      merchant: 'Deccan Spice Bistro',
      amount: 1250,
      bank: 'ICICI iMobile UPI',
      date: '2026-12-26',
      utr: '436277450912',
      type: 'want',
      category: 'Dining & Outings',
      hotspot: 'play',
      spaceId: 'play_space',
      rawText: 'INR 1250.00 debited from ICICI Bank for Deccan Spice Bistro on 2026-12-26. Ref No 436277450912'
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
      date: '2026-12-25',
      utr: '436255901234',
      type: 'need',
      category: 'Skills & Education',
      hotspot: 'skills',
      spaceId: 'personal',
      rawText: 'Amount Rs 3,200.00 paid to Kakshagram Learning from SBI Bank. Date: 2026-12-25. UPI Ref: 436255901234'
    }
  ];

  const APPS_SCRIPT_SNIPPET = `// Paste in Google Sheets -> Extensions -> Apps Script -> Deploy as Web App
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

  /* ---------- Seed Data ---------- */
  function createSeedState() {
    return {
      activeRole: 'L3',
      activeTab: 'map',
      koshaSplit: {
        monthlyIncome: 100000,
        houseTaxAnnualTarget: 18000,
        houseTaxSaved: 13500,
        goldenPotMonthsCompleted: 9,
        buckets: [
          { key: 'dharma', label: 'Dharma (Seva / Give)', group: 'savings', pct: 7, note: 'Charity, community seva & gratitude' },
          { key: 'tax', label: 'Tax Reserve', group: 'savings', pct: 10, note: 'Editable placeholder buffer for advance tax' },
          { key: 'essentials', label: 'Essentials (Jeevana)', group: 'spendings', pct: 24, note: 'Includes annual house/property tax sinking fund' },
          { key: 'play', label: 'Play (Kama, capped)', group: 'spendings', pct: 7, note: 'Strict monthly cap — Story ring turns Red if crossed' },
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
        { id: 'play_space', name: 'Play & Outings', emoji: '🎭', coAdmin: 'CR', members: ['CR', 'Ananya', 'Rohan'], monthlyCap: null }, // dynamically tied to Kosha Play cap!
        { id: 'personal', name: 'Personal Vault', emoji: '🪙', coAdmin: 'CR', members: ['CR'], monthlyCap: 15000 },
        { id: 'parents', name: 'Parents & Health', emoji: '🌺', coAdmin: 'CR', members: ['CR', 'Aai'], monthlyCap: 12000 }
      ],
      transactions: [
        {
          id: 'tx-101',
          date: '2026-12-24',
          merchant: 'MetroMart Superstore',
          amount: 2480,
          bank: 'HDFC Bank UPI',
          utr: '436289104512',
          type: 'need',
          category: 'Groceries & Kitchen',
          hotspot: 'kitchen',
          spaceId: 'family',
          paidBy: 'CR',
          splitMembers: ['CR', 'Ananya'],
          splitShares: { CR: 1240, Ananya: 1240 },
          status: 'approved',
          vaultTag: '',
          notes: 'Monthly staples, grains & cold-pressed oil',
          imageData: '',
          comments: [
            { id: 'c1', author: 'Ananya', text: 'Rice bag & dal included for January too!', ts: '2026-12-24 19:20' }
          ]
        },
        {
          id: 'tx-102',
          date: '2026-12-23',
          merchant: 'Mahavitaran Electricity',
          amount: 3420,
          bank: 'ICICI Bank Net',
          utr: '436201938475',
          type: 'need',
          category: 'Utilities & Bills',
          hotspot: 'utilities',
          spaceId: 'family',
          paidBy: 'Ananya',
          splitMembers: ['CR', 'Ananya', 'Rohan'],
          splitShares: { CR: 1140, Ananya: 1140, Rohan: 1140 },
          status: 'approved',
          vaultTag: 'Tax Proof',
          notes: 'December home electricity bill',
          imageData: '',
          comments: []
        },
        {
          id: 'tx-103',
          date: '2026-12-22',
          merchant: 'Multiplex & Cafe Crawl',
          amount: 2890,
          bank: 'Axis Bank UPI',
          utr: '436110229944',
          type: 'want',
          category: 'Entertainment & Play',
          hotspot: 'play',
          spaceId: 'play_space',
          paidBy: 'Rohan',
          splitMembers: ['CR', 'Ananya', 'Rohan'],
          splitShares: { CR: 963, Ananya: 963, Rohan: 964 },
          status: 'pending',
          vaultTag: '',
          notes: 'Weekend movie + popcorn & shakes',
          imageData: '',
          comments: [
            { id: 'c2', author: 'CR', text: 'Flagged: Play cap crossed for December!', ts: '2026-12-22 22:10' }
          ]
        },
        {
          id: 'tx-104',
          date: '2026-12-20',
          merchant: 'Indira Coastal Kitchen',
          amount: 2650,
          bank: 'HDFC Credit Card',
          utr: '435998772211',
          type: 'want',
          category: 'Dining & Outings',
          hotspot: 'play',
          spaceId: 'play_space',
          paidBy: 'CR',
          splitMembers: ['CR', 'Ananya'],
          splitShares: { CR: 1325, Ananya: 1325 },
          status: 'approved',
          vaultTag: '',
          notes: 'Family celebration dinner',
          imageData: '',
          comments: []
        },
        {
          id: 'tx-105',
          date: '2026-12-18',
          merchant: 'Sunset Rooftop Games',
          amount: 1880,
          bank: 'Kotak 811 UPI',
          utr: '435887661133',
          type: 'want',
          category: 'Entertainment & Play',
          hotspot: 'play',
          spaceId: 'play_space',
          paidBy: 'Ananya',
          splitMembers: ['CR', 'Ananya'],
          splitShares: { CR: 940, Ananya: 940 },
          status: 'approved',
          vaultTag: '',
          notes: 'Bowling & arcade outing',
          imageData: '',
          comments: []
        },
        {
          id: 'tx-106',
          date: '2026-12-15',
          merchant: 'Pragati Books & Certs',
          amount: 4200,
          bank: 'SBI YONO UPI',
          utr: '435500112299',
          type: 'need',
          category: 'Skills & Education',
          hotspot: 'skills',
          spaceId: 'personal',
          paidBy: 'CR',
          splitMembers: ['CR'],
          splitShares: { CR: 4200 },
          status: 'approved',
          vaultTag: 'Tax Proof',
          notes: 'Arthashastra & systems architecture reading bundle',
          imageData: '',
          comments: []
        },
        {
          id: 'tx-107',
          date: '2026-12-12',
          merchant: 'Annakshetra Seva Trust',
          amount: 3500,
          bank: 'HDFC Bank UPI',
          utr: '435211009988',
          type: 'need',
          category: 'Dharma / Seva',
          hotspot: 'seva',
          spaceId: 'parents',
          paidBy: 'CR',
          splitMembers: ['CR', 'Aai'],
          splitShares: { CR: 3500, Aai: 0 },
          status: 'approved',
          vaultTag: 'Seva / 80G',
          notes: 'Monthly food seva donation (Dharma 7% pool)',
          imageData: '',
          comments: []
        },
        {
          id: 'tx-108',
          date: '2026-12-10',
          merchant: 'Municipal Property Sinking',
          amount: 1500,
          bank: 'SBI Auto-Sweep',
          utr: '435009182736',
          type: 'need',
          category: 'House Tax Sinking Fund',
          hotspot: 'utilities',
          spaceId: 'family',
          paidBy: 'CR',
          splitMembers: ['CR'],
          splitShares: { CR: 1500 },
          status: 'pending',
          vaultTag: 'Annual House Tax',
          notes: 'Dec allocation toward annual ₹18,000 property tax',
          imageData: '',
          comments: []
        },
        {
          id: 'tx-109',
          date: '2026-12-08',
          merchant: 'Bharat Petroleum Station',
          amount: 1650,
          bank: 'ICICI iMobile UPI',
          utr: '434812349876',
          type: 'need',
          category: 'Transit & Fuel',
          hotspot: 'transit',
          spaceId: 'family',
          paidBy: 'Rohan',
          splitMembers: ['CR', 'Rohan'],
          splitShares: { CR: 825, Rohan: 825 },
          status: 'approved',
          vaultTag: '',
          notes: 'Full tank commute fuel',
          imageData: '',
          comments: []
        },
        {
          id: 'tx-110',
          date: '2026-12-05',
          merchant: 'Sahyadri Pharmacy',
          amount: 1180,
          bank: 'HDFC Bank UPI',
          utr: '434500778811',
          type: 'need',
          category: 'Health & Rakshana',
          hotspot: 'seva',
          spaceId: 'parents',
          paidBy: 'CR',
          splitMembers: ['CR'],
          splitShares: { CR: 1180 },
          status: 'approved',
          vaultTag: 'Emergency Proof',
          notes: 'Monthly prescription refill for Aai',
          imageData: '',
          comments: []
        }
      ],
      ious: [
        {
          id: 'iou-1',
          from: 'Rohan',
          to: 'Ananya',
          amount: 1140,
          reason: 'Electricity bill split (Mahavitaran)',
          txId: 'tx-102',
          status: 'open',
          createdAt: '2026-12-23',
          nudgeCount: 1,
          lastNudge: '2026-12-25 10:15'
        },
        {
          id: 'iou-2',
          from: 'Ananya',
          to: 'CR',
          amount: 1325,
          reason: 'Indira Coastal Kitchen dinner share',
          txId: 'tx-104',
          status: 'open',
          createdAt: '2026-12-20',
          nudgeCount: 0,
          lastNudge: ''
        },
        {
          id: 'iou-3',
          from: 'CR',
          to: 'Rohan',
          amount: 825,
          reason: 'Fuel refill split (Bharat Petroleum)',
          txId: 'tx-109',
          status: 'open',
          createdAt: '2026-12-08',
          nudgeCount: 0,
          lastNudge: ''
        },
        {
          id: 'iou-4',
          from: 'Rohan',
          to: 'CR',
          amount: 600,
          reason: 'Festive sweets box contribution',
          txId: '',
          status: 'settled',
          createdAt: '2026-11-22',
          nudgeCount: 1,
          lastNudge: '2026-11-25 18:00'
        }
      ],
      messages: [
        { id: 'm1', spaceId: 'family', sender: 'Ananya', text: 'Uploaded the Mahavitaran electricity receipt — UTR verified cleanly.', ts: 'Dec 23, 6:40 PM' },
        { id: 'm2', spaceId: 'family', sender: 'CR', text: 'Approved ✅ House Tax Sinking Fund transfer for Dec is queued for review.', ts: 'Dec 24, 9:05 AM' },
        { id: 'm3', spaceId: 'play_space', sender: 'Rohan', text: 'Added the Multiplex outing bill (₹2,890). Notice our Kama ring went Red!', ts: 'Dec 22, 10:02 PM' },
        { id: 'm4', spaceId: 'play_space', sender: 'CR', text: 'Good transparency! Let us pause Play outings until Jan 1 reset.', ts: 'Dec 22, 10:15 PM' },
        { id: 'm5', spaceId: 'personal', sender: 'CR', text: 'Skills & Education book bundle archived under Tax Proof vault.', ts: 'Dec 15, 2:10 PM' },
        { id: 'm6', spaceId: 'parents', sender: 'Aai', text: 'Pharmacy refill received. Thank you for the Seva contribution too!', ts: 'Dec 12, 5:30 PM' }
      ],
      auditLog: [
        { ts: '2026-12-24 09:05', actor: 'CR', role: 'L3', action: 'Bill Approved', detail: 'MetroMart Superstore ₹2,480 (UTR 436289104512)' },
        { ts: '2026-12-22 22:10', actor: 'System', role: 'Engine', action: 'Cap Alert', detail: 'Play (Kama) crossed monthly cap ₹7,000 → ₹7,420' },
        { ts: '2026-12-15 14:12', actor: 'CR', role: 'L3', action: 'Vault Tag', detail: 'Pragati Books ₹4,200 saved to Tax Proof' },
        { ts: '2026-12-01 08:00', actor: 'CR', role: 'L3', action: 'Kosha Split', detail: 'Pay-Yourself-First 100% split verified (₹1,00,000/mo)' }
      ],
      sync: {
        webhookUrl: '',
        includeImages: false,
        autoSync: false,
        lastSyncedAt: '',
        lastStatus: 'Not configured'
      }
    };
  }

  /* ---------- Runtime State ---------- */
  let state = loadState();
  let mapMode = 'heatmap'; // 'heatmap' | 'wealth'
  let mapSpaceFilter = 'all';
  let selectedHotspot = 'play';
  let chatsFilter = 'all'; // 'all' | 'spaces' | 'approvals' | 'ious'
  let spotlightFilter = 'all'; // 'all' | 'need' | 'want' | 'vaulted' | 'pending'
  let activeStream = null;
  let storyTimer = null;

  // Camera OCR Draft State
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

  /* ---------- Persistence Helpers ---------- */
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createSeedState();
      const parsed = JSON.parse(raw);
      return Object.assign(createSeedState(), parsed);
    } catch (e) {
      return createSeedState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      showToast('Storage almost full — try clearing old receipt images.', 'error');
    }
  }

  function logAudit(action, detail) {
    const role = getCurrentRole();
    const ts = new Date().toISOString().slice(0, 16).replace('T', ' ');
    state.auditLog.unshift({ ts, actor: role.user, role: role.id, action, detail });
    if (state.auditLog.length > 80) state.auditLog.length = 80;
    saveState();
  }

  /* ---------- Formatting & Calculation Helpers ---------- */
  function fmtINR(n) {
    const num = Math.round(Number(n) || 0);
    return '₹' + num.toLocaleString('en-IN');
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getCurrentRole() {
    return ROLES[state.activeRole] || ROLES.L3;
  }

  function canEditGlobalSplit() {
    return state.activeRole === 'L3';
  }

  function canApproveSpace(spaceId) {
    const role = getCurrentRole();
    if (role.id === 'L3') return true;
    if (role.id === 'L2' && role.assignedSpace === spaceId) return true;
    return false;
  }

  function canViewAudit() {
    return state.activeRole === 'L3';
  }

  function getBucketAmount(key) {
    const b = state.koshaSplit.buckets.find((x) => x.key === key);
    if (!b) return 0;
    return Math.round((state.koshaSplit.monthlyIncome * b.pct) / 100);
  }

  function getPlayCap() {
    return getBucketAmount('play');
  }

  function getPlaySpent() {
    return state.transactions
      .filter((t) => {
        const cat = CATEGORIES.find((c) => c.id === t.category);
        return (cat && cat.bucket === 'play') || t.spaceId === 'play_space';
      })
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  }

  function getGoldenPotTarget() {
    return getBucketAmount('golden_pot') * 12;
  }

  function getSpaceSpent(spaceId) {
    return state.transactions
      .filter((t) => t.spaceId === spaceId)
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  }

  function getSpaceCap(space) {
    if (space.id === 'play_space') return getPlayCap();
    return space.monthlyCap || 20000;
  }

  function getSpace(spaceId) {
    return state.spaces.find((s) => s.id === spaceId) || { id: spaceId, name: 'General', emoji: '🪙', members: ['CR'] };
  }

  function findDuplicateUtr(utr) {
    const clean = String(utr || '').trim().toUpperCase();
    if (clean.length < 4) return null;
    return state.transactions.find((t) => String(t.utr || '').trim().toUpperCase() === clean) || null;
  }

  function getBucketActual(bucketKey) {
    return state.transactions
      .filter((t) => {
        const cat = CATEGORIES.find((c) => c.id === t.category);
        return cat && cat.bucket === bucketKey;
      })
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  }

  function computeSplitShares(total, selectedMembers, mode, customShares) {
    const shares = {};
    if (!selectedMembers.length) return shares;
    const amt = Math.round(Number(total) || 0);
    if (mode === 'custom') {
      selectedMembers.forEach((m) => {
        shares[m] = Math.max(0, Math.round(Number(customShares[m]) || 0));
      });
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

  /* ---------- Toast & Overlays ---------- */
  function showToast(msg, type) {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2800);
  }

  function openModal(title, htmlContent) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = htmlContent;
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

  /* ---------- Header & Badges ---------- */
  function updateChrome() {
    const role = getCurrentRole();
    const roleBtn = document.getElementById('roleBadgeBtn');
    const roleText = document.getElementById('roleBadgeText');
    roleBtn.className = 'role-badge ' + role.id.toLowerCase();
    roleText.textContent = role.label;

    const pendingCount = state.transactions.filter((t) => t.status === 'pending').length;
    const openIous = state.ious.filter((i) => i.status === 'open').length;
    const chatsBadge = document.getElementById('chatsBadge');
    const totalAlerts = pendingCount + openIous;
    if (totalAlerts > 0) {
      chatsBadge.textContent = totalAlerts;
      chatsBadge.hidden = false;
    } else {
      chatsBadge.hidden = true;
    }

    const playOver = getPlaySpent() > getPlayCap();
    document.getElementById('storiesAlertDot').hidden = !playOver;

    // Active tab highlight
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
    });
    document.querySelectorAll('.tab-view').forEach((sec) => {
      sec.classList.toggle('active', sec.id === 'tab-' + state.activeTab);
    });
  }

  function switchTab(tabId) {
    if (tabId !== 'camera' && activeStream) {
      stopLiveCamera();
    }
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
     TAB 1 — MAP (Zero-GPS Hotspots & Wealth Map)
     ===================================================================== */
  function renderMapTab() {
    const el = document.getElementById('tab-map');
    const playOver = getPlaySpent() > getPlayCap();

    let html = `
      <div class="privacy-banner">
        <span>🛡️ Tag-based merchant & category zones only — zero location tracking.</span>
        <span class="privacy-pill">Zero-GPS</span>
      </div>

      <div class="pill-toggle-group" role="tablist">
        <button class="pill-toggle-btn ${mapMode === 'heatmap' ? 'active' : ''}" data-map-mode="heatmap" type="button">🔥 Expense Heatmap</button>
        <button class="pill-toggle-btn ${mapMode === 'wealth' ? 'active' : ''}" data-map-mode="wealth" type="button">🪙 Wealth / Asset Map</button>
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

        <div class="hotspot-map-canvas">
          <div class="hotspot-grid-lines"></div>
          <div class="map-compass-tag">
            <span>Kakshagram Kosha Grid</span>
            <span>${filteredTxs.length} tagged bills</span>
          </div>
          <div class="hotspot-zones">
            ${zoneStats.map((z) => {
              const ratio = z.total / maxZone;
              const heatCls = ratio >= 0.65 ? 'heat-high' : ratio >= 0.3 ? 'heat-mid' : 'heat-low';
              return `
                <button class="hotspot-node ${heatCls} ${activeZone.id === z.id ? 'active' : ''}" data-hotspot="${z.id}" type="button">
                  <span class="hotspot-emoji">${z.emoji}</span>
                  <span class="hotspot-name">${escapeHtml(z.name)}</span>
                  <span class="hotspot-amt num">${fmtINR(z.total)}</span>
                  <span class="hotspot-count">${z.count} ${z.count === 1 ? 'bill' : 'bills'}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div class="card">
          <div class="row-between">
            <div>
              <div style="font-size:0.96rem;font-weight:900;color:var(--maroon-deep)">${activeZone.emoji} ${escapeHtml(activeZone.name)}</div>
              <div class="text-muted">${activeZone.count} bills in this Zero-GPS hotspot</div>
            </div>
            <div style="text-align:right">
              <div class="num" style="font-size:1.1rem;font-weight:900;color:var(--maroon-deep)">${fmtINR(activeZone.total)}</div>
              ${activeZone.id === 'play' && playOver ? '<span class="tag-badge tag-want">Over Cap!</span>' : '<span class="tag-badge tag-gold">Tag Verified</span>'}
            </div>
          </div>

          <div class="mt-10">
            <div class="row-between" style="font-size:0.7rem;font-weight:800;margin-bottom:4px">
              <span style="color:var(--need-green)">🟢 Need: ${fmtINR(activeZone.needs)}</span>
              <span style="color:var(--want-red)">🔴 Want: ${fmtINR(activeZone.wants)}</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill ${activeZone.total ? (activeZone.wants > activeZone.needs ? 'red' : 'green') : ''}"
                   style="width:${activeZone.total ? Math.round((activeZone.needs / activeZone.total) * 100) : 0}%"></div>
            </div>
          </div>

          <div class="divider"></div>
          ${activeZone.list.length ? activeZone.list.slice(0, 4).map((t) => `
            <div class="row-between" style="padding:6px 0;border-bottom:1px dotted rgba(74,4,4,0.14)">
              <div>
                <div style="font-size:0.8rem;font-weight:800;color:var(--maroon-deep)">${escapeHtml(t.merchant)}</div>
                <div style="font-size:0.68rem;color:var(--maroon-muted)">${escapeHtml(getSpace(t.spaceId).name)} · ${escapeHtml(t.date)}</div>
              </div>
              <div style="text-align:right">
                <div class="num" style="font-size:0.84rem;font-weight:900">${fmtINR(t.amount)}</div>
                <span class="tag-badge ${t.type === 'need' ? 'tag-need' : 'tag-want'}">${t.type === 'need' ? 'Jeevana' : 'Kama'}</span>
              </div>
            </div>
          `).join('') : '<div class="empty-state" style="padding:14px">No bills tagged in this zone yet.</div>'}
        </div>
      `;
    } else {
      // Wealth / Asset Map View
      const totalReserves = Object.values(state.assets).reduce((s, v) => s + Number(v || 0), 0) + state.koshaSplit.houseTaxSaved;
      const essentialsMonthly = Math.max(1, getBucketAmount('essentials'));
      const runwayMonths = (state.assets.emergency / essentialsMonthly).toFixed(1);
      const emergencyTarget = essentialsMonthly * 12;
      const goldenTarget = getGoldenPotTarget();
      const goldenPct = Math.min(100, Math.round((state.assets.golden_pot / Math.max(1, goldenTarget)) * 100));
      const housePct = Math.min(100, Math.round((state.koshaSplit.houseTaxSaved / Math.max(1, state.koshaSplit.houseTaxAnnualTarget)) * 100));

      html += `
        <div class="card-maroon">
          <div class="wealth-hero">
            <span class="wealth-hero-label">Total Kosha Wealth Reserves</span>
            <div class="wealth-hero-amount num">${fmtINR(totalReserves)}</div>
            <div class="wealth-hero-sub">Pay Yourself First · 47% Investments + 17% Dharma/Tax Buffers</div>
          </div>
        </div>

        <div class="asset-grid">
          <div class="asset-card featured">
            <div class="asset-top">
              <div>
                <div class="asset-title">🪔 Golden Pot (12-Month Rolling)</div>
                <div class="asset-sub">Unlocks for Dusshera–Diwali Golden Month</div>
              </div>
              <div class="asset-balance num">${fmtINR(state.assets.golden_pot)}</div>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${goldenPct}%"></div></div>
            <div class="asset-meta-row">
              <span>${state.koshaSplit.goldenPotMonthsCompleted}/12 months • +${fmtINR(getBucketAmount('golden_pot'))}/mo</span>
              <span>Target: ${fmtINR(goldenTarget)} (${goldenPct}%)</span>
            </div>
          </div>

          <div class="asset-card">
            <div class="asset-top">
              <div>
                <div class="asset-title">🛡️ Emergency Reserve (Rakshana / Apad-Dhana)</div>
                <div class="asset-sub">Compulsory 10% · ${fmtINR(getBucketAmount('emergency'))}/mo</div>
              </div>
              <div class="asset-balance num">${fmtINR(state.assets.emergency)}</div>
            </div>
            <div class="progress-track"><div class="progress-fill green" style="width:${Math.min(100, Math.round((state.assets.emergency / emergencyTarget) * 100))}%"></div></div>
            <div class="asset-meta-row">
              <span>${runwayMonths} months Essentials runway</span>
              <span>12-mo Shield: ${fmtINR(emergencyTarget)}</span>
            </div>
          </div>

          <div class="asset-card">
            <div class="asset-top">
              <div>
                <div class="asset-title">📈 Financial Freedom (Artha & Vriddhi)</div>
                <div class="asset-sub">26% monthly compounding engine • +${fmtINR(getBucketAmount('freedom'))}/mo</div>
              </div>
              <div class="asset-balance num">${fmtINR(state.assets.freedom)}</div>
            </div>
            <div class="progress-track"><div class="progress-fill gold" style="width:74%"></div></div>
            <div class="asset-meta-row">
              <span>Core Freedom Corpus</span>
              <span>Target Milestone: ₹25,00,000</span>
            </div>
          </div>

          <div class="asset-card">
            <div class="asset-top">
              <div>
                <div class="asset-title">🏛️ Tax Reserve & Dharma Pools</div>
                <div class="asset-sub">Tax Buffer (10%) · Seva / Give (7%)</div>
              </div>
              <div class="asset-balance num">${fmtINR(state.assets.tax + state.assets.dharma)}</div>
            </div>
            <div class="row-between" style="font-size:0.75rem;font-weight:800;margin-top:4px">
              <span>Tax Reserve: ${fmtINR(state.assets.tax)}</span>
              <span>Dharma Pool: ${fmtINR(state.assets.dharma)}</span>
            </div>
          </div>

          <div class="asset-card">
            <div class="asset-top">
              <div>
                <div class="asset-title">🏠 House / Property Tax Sinking Fund</div>
                <div class="asset-sub">Built inside Essentials (Jeevana 24%)</div>
              </div>
              <div class="asset-balance num">${fmtINR(state.koshaSplit.houseTaxSaved)}</div>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${housePct}%"></div></div>
            <div class="asset-meta-row">
              <span>${housePct}% funded</span>
              <span>Annual Goal: ${fmtINR(state.koshaSplit.houseTaxAnnualTarget)}</span>
            </div>
          </div>
        </div>

        <div class="mt-10">
          ${canEditGlobalSplit()
            ? `<button class="btn btn-maroon btn-block" id="updateReservesBtn" type="button">✏️ Update Reserve Balances (CR)</button>`
            : `<div class="privacy-banner"><span>🔒 Only Chief Registrar (CR · L3) can modify reserve balances.</span><span class="tag-badge tag-lock">Locked</span></div>`
          }
        </div>
      `;
    }

    el.innerHTML = html;

    // Event Bindings
    el.querySelectorAll('[data-map-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mapMode = btn.dataset.mapMode;
        renderMapTab();
      });
    });
    el.querySelectorAll('[data-map-space]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mapSpaceFilter = btn.dataset.mapSpace;
        renderMapTab();
      });
    });
    el.querySelectorAll('[data-hotspot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedHotspot = btn.dataset.hotspot;
        renderMapTab();
      });
    });
    const updBtn = document.getElementById('updateReservesBtn');
    if (updBtn) updBtn.addEventListener('click', openUpdateReservesModal);
  }

  function openUpdateReservesModal() {
    openModal('Update Wealth Reserves', `
      <form id="reservesForm">
        <div class="field"><label>Emergency Reserve (Rakshana / Apad-Dhana)</label><input class="input num" type="number" name="emergency" value="${state.assets.emergency}" /></div>
        <div class="field"><label>Financial Freedom (Artha & Vriddhi)</label><input class="input num" type="number" name="freedom" value="${state.assets.freedom}" /></div>
        <div class="field"><label>Golden Pot Balance</label><input class="input num" type="number" name="golden_pot" value="${state.assets.golden_pot}" /></div>
        <div class="field-row">
          <div class="field"><label>Tax Reserve</label><input class="input num" type="number" name="tax" value="${state.assets.tax}" /></div>
          <div class="field"><label>Dharma / Seva Pool</label><input class="input num" type="number" name="dharma" value="${state.assets.dharma}" /></div>
        </div>
        <div class="field"><label>House / Property Tax Sinking Fund</label><input class="input num" type="number" name="houseTaxSaved" value="${state.koshaSplit.houseTaxSaved}" /></div>
        <button class="btn btn-maroon btn-block" type="submit">Save Reserves</button>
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
      logAudit('Reserves Updated', `Total reserves updated by CR`);
      saveState();
      closeModal();
      renderMapTab();
      showToast('Wealth reserves updated.', 'success');
    });
  }

  /* =====================================================================
     TAB 2 — CHATS (Spaces, Approvals & Udhari/IOU)
     ===================================================================== */
  function renderChatsTab() {
    const el = document.getElementById('tab-chats');
    const pendingTxs = state.transactions.filter((t) => t.status === 'pending');
    const openIous = state.ious.filter((i) => i.status === 'open');
    const settledIous = state.ious.filter((i) => i.status === 'settled');
    const role = getCurrentRole();

    let html = `
      <div class="chip-row">
        <button class="chip ${chatsFilter === 'all' ? 'active' : ''}" data-chat-filter="all">All</button>
        <button class="chip ${chatsFilter === 'spaces' ? 'active' : ''}" data-chat-filter="spaces">Spaces (${state.spaces.length})</button>
        <button class="chip ${chatsFilter === 'approvals' ? 'active' : ''}" data-chat-filter="approvals">Approvals (${pendingTxs.length})</button>
        <button class="chip ${chatsFilter === 'ious' ? 'active' : ''}" data-chat-filter="ious">Udhari / IOU (${openIous.length})</button>
      </div>

      <div class="action-row" style="margin-top:0;margin-bottom:12px">
        <button class="btn btn-maroon btn-sm" id="newIouBtn" type="button">+ New Udhari</button>
        ${canEditGlobalSplit()
          ? `<button class="btn btn-outline btn-sm" id="newSpaceBtn" type="button">+ New Space</button>`
          : `<span class="tag-badge tag-lock">Role: ${role.label}</span>`
        }
      </div>
    `;

    // Pending Approvals Section
    if (chatsFilter === 'all' || chatsFilter === 'approvals') {
      html += `
        <div class="section-heading">
          <h3>Pending Bill Approvals</h3>
          <span class="meta">${pendingTxs.length} awaiting sign-off</span>
        </div>
      `;
      if (pendingTxs.length === 0) {
        html += `<div class="card empty-state" style="padding:14px">All bills are approved! Zero pending reviews.</div>`;
      } else {
        html += pendingTxs.map((tx) => {
          const sp = getSpace(tx.spaceId);
          const allowed = canApproveSpace(tx.spaceId);
          return `
            <div class="approval-card">
              <div class="row-between">
                <div>
                  <div style="font-size:0.86rem;font-weight:900;color:var(--maroon-deep)">${escapeHtml(tx.merchant)}</div>
                  <div class="text-muted">${sp.emoji} ${escapeHtml(sp.name)} · by ${escapeHtml(tx.paidBy)} · ${escapeHtml(tx.date)}</div>
                </div>
                <div style="text-align:right">
                  <div class="num" style="font-size:0.98rem;font-weight:900;color:var(--maroon-deep)">${fmtINR(tx.amount)}</div>
                  <span class="tag-badge ${tx.type === 'need' ? 'tag-need' : 'tag-want'}">${tx.type === 'need' ? 'Need' : 'Want'}</span>
                </div>
              </div>
              <div style="font-size:0.68rem;color:var(--maroon-muted);margin-top:4px">UTR: <strong>${escapeHtml(tx.utr)}</strong> · ${escapeHtml(tx.bank)}</div>
              <div class="action-row">
                ${allowed ? `
                  <button class="btn btn-green btn-sm" data-approve-tx="${tx.id}" type="button">✓ Approve</button>
                  <button class="btn btn-danger btn-sm" data-reject-tx="${tx.id}" type="button">✕ Reject</button>
                ` : `
                  <span class="tag-badge tag-lock">🔒 Requires ${sp.id === 'family' ? 'Co-Admin (L2) or CR (L3)' : 'CR (L3)'}</span>
                `}
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // Space Threads Section
    if (chatsFilter === 'all' || chatsFilter === 'spaces') {
      html += `
        <div class="section-heading mt-10">
          <h3>Family & Personal Space Threads</h3>
          <span class="meta">Tap to chat</span>
        </div>
      `;
      html += state.spaces.map((sp) => {
        const spMsgs = state.messages.filter((m) => m.spaceId === sp.id);
        const lastMsg = spMsgs[spMsgs.length - 1];
        const spent = getSpaceSpent(sp.id);
        const cap = getSpaceCap(sp);
        const isOver = spent > cap;
        return `
          <button class="thread-card" data-open-space="${sp.id}" type="button">
            <div class="thread-avatar">${escapeHtml(sp.emoji)}</div>
            <div class="thread-body">
              <div class="thread-title-row">
                <span class="thread-title">${escapeHtml(sp.name)}</span>
                <span class="thread-time">${lastMsg ? escapeHtml(lastMsg.ts.split(',')[0]) : 'New'}</span>
              </div>
              <div class="thread-preview">${lastMsg ? `<strong>${escapeHtml(lastMsg.sender)}:</strong> ${escapeHtml(lastMsg.text)}` : 'No messages yet'}</div>
              <div class="thread-meta">
                <span class="tag-badge ${isOver ? 'tag-want' : 'tag-gold'} num">${fmtINR(spent)} / ${fmtINR(cap)}</span>
                <span class="text-muted" style="font-size:0.65rem">${sp.members.length} members</span>
              </div>
            </div>
          </button>
        `;
      }).join('');
    }

    // Udhari / IOU Tracking Section
    if (chatsFilter === 'all' || chatsFilter === 'ious') {
      html += `
        <div class="section-heading mt-10">
          <h3>Udhari / IOU Ledger</h3>
          <span class="meta">${openIous.length} open · ${settledIous.length} settled</span>
        </div>
      `;
      const displayIous = [...openIous, ...settledIous];
      if (!displayIous.length) {
        html += `<div class="card empty-state">All square! Zero Udhari IOUs.</div>`;
      } else {
        html += displayIous.map((iou) => `
          <div class="iou-card ${iou.status === 'settled' ? 'settled' : ''}">
            <div class="iou-header">
              <div>
                <div class="iou-names">${escapeHtml(iou.from)} → owes → ${escapeHtml(iou.to)}</div>
                <div class="iou-note">${escapeHtml(iou.reason)}</div>
                <div style="font-size:0.66rem;color:var(--maroon-muted);margin-top:3px">
                  ${escapeHtml(iou.createdAt)}${iou.nudgeCount ? ` · Reminded ${iou.nudgeCount}×` : ''}${iou.lastNudge ? ` (${escapeHtml(iou.lastNudge)})` : ''}
                </div>
              </div>
              <div style="text-align:right">
                <div class="iou-amt num">${fmtINR(iou.amount)}</div>
                <span class="tag-badge ${iou.status === 'settled' ? 'tag-need' : 'tag-warn'}">${iou.status === 'settled' ? 'Settled' : 'Open'}</span>
              </div>
            </div>
            ${iou.status === 'open' ? `
              <div class="action-row">
                <button class="btn btn-gold btn-sm" data-nudge-iou="${iou.id}" type="button">🔔 Nudge / Remind</button>
                <button class="btn btn-green btn-sm" data-settle-iou="${iou.id}" type="button">✓ Mark Settled</button>
              </div>
            ` : ''}
          </div>
        `).join('');
      }
    }

    el.innerHTML = html;

    el.querySelectorAll('[data-chat-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        chatsFilter = btn.dataset.chatFilter;
        renderChatsTab();
      });
    });
    el.querySelectorAll('[data-approve-tx]').forEach((btn) => {
      btn.addEventListener('click', () => handleTxDecision(btn.dataset.approveTx, 'approved'));
    });
    el.querySelectorAll('[data-reject-tx]').forEach((btn) => {
      btn.addEventListener('click', () => handleTxDecision(btn.dataset.rejectTx, 'rejected'));
    });
    el.querySelectorAll('[data-open-space]').forEach((btn) => {
      btn.addEventListener('click', () => openSpaceThreadModal(btn.dataset.openSpace));
    });
    el.querySelectorAll('[data-nudge-iou]').forEach((btn) => {
      btn.addEventListener('click', () => nudgeIou(btn.dataset.nudgeIou));
    });
    el.querySelectorAll('[data-settle-iou]').forEach((btn) => {
      btn.addEventListener('click', () => settleIou(btn.dataset.settleIou));
    });
    document.getElementById('newIouBtn').addEventListener('click', openNewIouModal);
    const nsBtn = document.getElementById('newSpaceBtn');
    if (nsBtn) nsBtn.addEventListener('click', openNewSpaceModal);
  }

  function handleTxDecision(txId, decision) {
    const tx = state.transactions.find((t) => t.id === txId);
    if (!tx) return;
    if (!canApproveSpace(tx.spaceId)) {
      showToast('Permission denied for your current role level.', 'error');
      return;
    }
    if (decision === 'approved') {
      tx.status = 'approved';
      logAudit('Bill Approved', `${tx.merchant} ${fmtINR(tx.amount)} (${tx.utr})`);
      showToast(`Approved ${tx.merchant} (${fmtINR(tx.amount)})`, 'success');
    } else {
      state.transactions = state.transactions.filter((t) => t.id !== txId);
      logAudit('Bill Rejected', `Removed ${tx.merchant} ${fmtINR(tx.amount)}`);
      showToast(`Rejected & removed ${tx.merchant}`);
    }
    saveState();
    updateChrome();
    renderChatsTab();
  }

  function nudgeIou(iouId) {
    const iou = state.ious.find((i) => i.id === iouId);
    if (!iou) return;
    iou.nudgeCount = (iou.nudgeCount || 0) + 1;
    iou.lastNudge = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const reminderMsg = `🙏 Friendly Kurrency reminder: Hi ${iou.from}, ${fmtINR(iou.amount)} is pending toward ${iou.to} for "${iou.reason}". Please settle when convenient — Kakshagram Kosha.`;
    logAudit('Udhari Nudge', `Reminded ${iou.from} for ${fmtINR(iou.amount)} (${iou.reason})`);
    saveState();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(reminderMsg).catch(() => {});
    }
    renderChatsTab();
    showToast(`Nudge sent & copied for ${iou.from} (${fmtINR(iou.amount)})`, 'success');
  }

  function settleIou(iouId) {
    const iou = state.ious.find((i) => i.id === iouId);
    if (!iou) return;
    iou.status = 'settled';
    logAudit('Udhari Settled', `${iou.from} settled ${fmtINR(iou.amount)} to ${iou.to}`);
    saveState();
    updateChrome();
    renderChatsTab();
    showToast(`Marked settled: ${iou.from} → ${iou.to} (${fmtINR(iou.amount)})`, 'success');
  }

  function openNewIouModal() {
    const opts = MEMBERS.map((m) => `<option value="${m.id}">${escapeHtml(m.name)}</option>`).join('');
    openModal('Add Udhari / IOU', `
      <form id="newIouForm">
        <div class="field-row">
          <div class="field"><label>Who Owes (From)</label><select class="select" name="from">${opts}</select></div>
          <div class="field"><label>Owed To</label><select class="select" name="to">${opts}</select></div>
        </div>
        <div class="field"><label>Amount (₹)</label><input class="input num" type="number" name="amount" min="1" required placeholder="500" /></div>
        <div class="field"><label>Reason / Reference</label><input class="input" type="text" name="reason" required placeholder="Dinner split, groceries, ticket..." /></div>
        <button class="btn btn-maroon btn-block" type="submit">Add to Udhari Ledger</button>
      </form>
    `);
    document.getElementById('newIouForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const from = fd.get('from');
      const to = fd.get('to');
      if (from === to) {
        showToast('Choose two different members.', 'error');
        return;
      }
      const amt = Math.round(Number(fd.get('amount')) || 0);
      const reason = String(fd.get('reason')).trim();
      state.ious.unshift({
        id: 'iou-' + Date.now(),
        from,
        to,
        amount: amt,
        reason,
        txId: '',
        status: 'open',
        createdAt: new Date().toISOString().slice(0, 10),
        nudgeCount: 0,
        lastNudge: ''
      });
      logAudit('Udhari Added', `${from} owes ${to} ${fmtINR(amt)} (${reason})`);
      saveState();
      updateChrome();
      closeModal();
      renderChatsTab();
      showToast('Udhari recorded!', 'success');
    });
  }

  function openNewSpaceModal() {
    openModal('Create Space (CR Only)', `
      <form id="newSpaceForm">
        <div class="field-row">
          <div class="field"><label>Space Name</label><input class="input" type="text" name="name" required placeholder="e.g. Goa Trip 2027" /></div>
          <div class="field"><label>Emoji Icon</label><input class="input" type="text" name="emoji" value="✨" maxlength="2" /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Monthly Cap (₹)</label><input class="input num" type="number" name="cap" value="10000" min="500" /></div>
          <div class="field"><label>Co-Admin</label><select class="select" name="coAdmin">${MEMBERS.map((m) => `<option value="${m.id}">${m.short}</option>`).join('')}</select></div>
        </div>
        <button class="btn btn-maroon btn-block" type="submit">Create Space</button>
      </form>
    `);
    document.getElementById('newSpaceForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const name = String(fd.get('name')).trim();
      const sp = {
        id: 'sp-' + Date.now(),
        name,
        emoji: String(fd.get('emoji') || '🪙'),
        coAdmin: fd.get('coAdmin'),
        members: ['CR', fd.get('coAdmin')].filter((v, i, a) => a.indexOf(v) === i),
        monthlyCap: Number(fd.get('cap')) || 10000
      };
      state.spaces.push(sp);
      state.messages.push({ id: 'm-' + Date.now(), spaceId: sp.id, sender: 'CR', text: `Space "${name}" created under Kakshagram Kosha.`, ts: 'Just now' });
      logAudit('Space Created', `${sp.name} (Cap ${fmtINR(sp.monthlyCap)})`);
      saveState();
      closeModal();
      renderChatsTab();
      showToast(`Created space "${name}"`, 'success');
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
        <span class="tag-badge ${spent > cap ? 'tag-want' : 'tag-gold'} num">Spent ${fmtINR(spent)} / Cap ${fmtINR(cap)}</span>
        <span class="text-muted">Co-Admin: <strong>${escapeHtml(sp.coAdmin || 'CR')}</strong></span>
      </div>
      <div id="spaceChatList" style="max-height:260px;overflow-y:auto;padding-bottom:8px">
        ${msgs.map((m) => `
          <div class="chat-bubble ${m.sender === role.user ? 'outgoing' : 'incoming'}">
            <div class="sender">${escapeHtml(m.sender)} · ${escapeHtml(m.ts)}</div>
            <div>${escapeHtml(m.text)}</div>
          </div>
        `).join('')}
      </div>
      <form id="spaceMsgForm" style="display:flex;gap:6px;margin-top:8px">
        <input class="input" type="text" name="msg" placeholder="Message ${escapeHtml(sp.name)}..." required />
        <button class="btn btn-maroon btn-sm" type="submit">Send</button>
      </form>
    `);
    document.getElementById('spaceMsgForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = e.target.querySelector('input');
      const text = input.value.trim();
      if (!text) return;
      state.messages.push({
        id: 'm-' + Date.now(),
        spaceId,
        sender: role.user,
        text,
        ts: 'Just now'
      });
      saveState();
      openSpaceThreadModal(spaceId);
      renderChatsTab();
    });
  }

  /* =====================================================================
     TAB 3 — CAMERA (Smart OCR Bill Scanner + Duplicate UTR Detection)
     ===================================================================== */
  function parseOcrText(text) {
    const res = {};
    const t = String(text || '');
    // Amount
    const amtMatch = t.match(/(?:₹|Rs\.?|INR|Amount[:\s]*)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
    if (amtMatch) res.amount = Math.round(parseFloat(amtMatch[1].replace(/,/g, '')));
    // UTR / UPI Ref (typically 10-16 alphanumeric/digits)
    const utrMatch = t.match(/(?:UTR|UPI\s*Ref(?:\/UTR)?|Ref(?:\s*No\.?)?|RRN)[:\s#\-]*([A-Z0-9]{8,18})/i)
      || t.match(/\b(\d{12})\b/);
    if (utrMatch) res.utr = utrMatch[1].toUpperCase();
    // Bank
    const bankMatch = t.match(/\b(HDFC|ICICI|SBI|Axis|Kotak|PNB|BOB|IndusInd|Yes Bank|GPay|PhonePe|Paytm)\b/i);
    if (bankMatch) res.bank = bankMatch[1] + ' UPI';
    // Date
    const isoDate = t.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
    const dmyDate = t.match(/\b(\d{2})[-/](\d{2})[-/](20\d{2})\b/);
    if (isoDate) res.date = isoDate[1];
    else if (dmyDate) res.date = `${dmyDate[3]}-${dmyDate[2]}-${dmyDate[1]}`;
    // Merchant
    const merchMatch = t.match(/(?:paid to|to|for|at)\s+([A-Za-z0-9 &'.-]{3,32}?)(?=\s+(?:via|from|on|UTR|UPI|Ref|Date|$))/i);
    if (merchMatch) res.merchant = merchMatch[1].trim();
    return res;
  }

  function renderCameraTab() {
    const el = document.getElementById('tab-camera');
    const dupTx = findDuplicateUtr(ocrDraft.utr);
    const shares = computeSplitShares(ocrDraft.amount, ocrDraft.splitMembers, ocrDraft.splitMode, ocrDraft.customShares);
    const totalSplit = Object.values(shares).reduce((s, v) => s + v, 0);

    el.innerHTML = `
      <div class="viewfinder" id="ocrViewfinder">
        <video id="cameraVideo" autoplay playsinline muted style="display:${activeStream ? 'block' : 'none'}"></video>
        ${ocrDraft.imageData && !activeStream ? `<img class="preview-img" src="${ocrDraft.imageData}" alt="Scanned receipt preview" />` : ''}
        <div class="reticle" id="ocrReticle">
          <div style="font-size:0.84rem;font-weight:900;color:var(--gold-bright)">Smart OCR Bill Scanner</div>
          <div style="font-size:0.7rem;opacity:0.9">Capture receipt, upload image, or tap a sample below</div>
          <div class="action-row" style="justify-content:center;margin-top:4px">
            <button class="btn btn-gold btn-sm" id="toggleLiveCamBtn" type="button">${activeStream ? '⏹ Stop Camera' : '📷 Open Camera'}</button>
            <label class="btn btn-outline btn-sm" style="color:var(--gold-bright);border-color:var(--gold-bright);cursor:pointer">
              📁 Upload Bill
              <input type="file" id="billFileInput" accept="image/*" hidden />
            </label>
          </div>
          <div class="sample-strip">
            ${SAMPLE_RECEIPTS.map((s, idx) => `
              <button class="chip" style="background:rgba(255,215,0,0.22);color:var(--gold-bright);border-color:rgba(255,215,0,0.55)" data-sample-idx="${idx}" type="button">${escapeHtml(s.label)}</button>
            `).join('')}
          </div>
        </div>
      </div>

      ${dupTx ? `
        <div class="dup-warning" role="alert">
          <div style="font-size:1.3rem">⚠️</div>
          <div>
            <strong>Duplicate UTR / UPI Reference Detected!</strong>
            <p>UTR <b>${escapeHtml(dupTx.utr)}</b> already exists: <b>${escapeHtml(dupTx.merchant)}</b> (${fmtINR(dupTx.amount)}) on ${escapeHtml(dupTx.date)} in ${escapeHtml(getSpace(dupTx.spaceId).name)}.</p>
            <label style="display:flex;align-items:center;gap:6px;margin-top:6px;font-size:0.72rem;font-weight:800;cursor:pointer">
              <input type="checkbox" id="overrideDupChk" ${ocrDraft.overrideDup ? 'checked' : ''} />
              Allow override & save anyway
            </label>
          </div>
        </div>
      ` : ''}

      <div class="card">
        <div class="field">
          <label>Paste UPI SMS / Receipt Text for Instant OCR Parse</label>
          <textarea class="textarea" id="ocrRawInput" placeholder="e.g. Paid Rs. 1,450 to FreshMart via HDFC UPI on 27-12-2026. UTR: 436299112233">${escapeHtml(ocrDraft.rawText)}</textarea>
          <button class="btn btn-gold btn-sm mt-6" id="parseOcrBtn" type="button">✨ Parse OCR Schema</button>
        </div>
      </div>

      <form class="card" id="ocrSaveForm">
        <div class="section-heading" style="margin-top:0">
          <h3>Extracted Receipt Schema</h3>
          <span class="meta">${ocrDraft.utr ? (dupTx ? '⚠️ Dup' : '✓ Unique UTR') : 'Enter UTR'}</span>
        </div>

        <div class="field">
          <label>Merchant / Bill Title *</label>
          <input class="input" type="text" id="fMerchant" required placeholder="e.g. Sahyadri Fresh Mandi" value="${escapeHtml(ocrDraft.merchant)}" />
        </div>

        <div class="field-row">
          <div class="field">
            <label>Amount (₹) *</label>
            <input class="input num" type="number" id="fAmount" min="1" required placeholder="1250" value="${escapeHtml(ocrDraft.amount)}" />
          </div>
          <div class="field">
            <label>Date *</label>
            <input class="input" type="date" id="fDate" required value="${escapeHtml(ocrDraft.date)}" />
          </div>
        </div>

        <div class="field-row">
          <div class="field">
            <label>Bank / Payment App *</label>
            <input class="input" type="text" id="fBank" required placeholder="HDFC Bank UPI" value="${escapeHtml(ocrDraft.bank)}" />
          </div>
          <div class="field">
            <label>UTR / UPI Ref No. *</label>
            <input class="input num" type="text" id="fUtr" required placeholder="12-digit UTR" value="${escapeHtml(ocrDraft.utr)}" style="${dupTx ? 'border-color:#DC2626;background:#FEE2E2' : ''}" />
          </div>
        </div>

        <div class="field">
          <label>Required Classification *</label>
          <div class="need-want-toggle">
            <button class="nw-btn need ${ocrDraft.type === 'need' ? 'active' : ''}" data-nw="need" type="button">
              <span>🟢 Need</span>
              <small>Jeevana (Essential)</small>
            </button>
            <button class="nw-btn want ${ocrDraft.type === 'want' ? 'active' : ''}" data-nw="want" type="button">
              <span>🔴 Want</span>
              <small>Kama / Play (Capped)</small>
            </button>
          </div>
        </div>

        <div class="field-row">
          <div class="field">
            <label>Category</label>
            <select class="select" id="fCategory">
              ${CATEGORIES.map((c) => `<option value="${escapeHtml(c.id)}" ${ocrDraft.category === c.id ? 'selected' : ''}>${escapeHtml(c.id)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Zero-GPS Hotspot</label>
            <select class="select" id="fHotspot">
              ${HOTSPOTS.map((h) => `<option value="${h.id}" ${ocrDraft.hotspot === h.id ? 'selected' : ''}>${h.emoji} ${escapeHtml(h.name)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="field-row">
          <div class="field">
            <label>Space</label>
            <select class="select" id="fSpace">
              ${state.spaces.map((s) => `<option value="${s.id}" ${ocrDraft.spaceId === s.id ? 'selected' : ''}>${escapeHtml(s.emoji)} ${escapeHtml(s.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Paid By</label>
            <select class="select" id="fPaidBy">
              ${MEMBERS.map((m) => `<option value="${m.id}" ${ocrDraft.paidBy === m.id ? 'selected' : ''}>${escapeHtml(m.short)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="field">
          <div class="row-between" style="margin-bottom:5px">
            <label style="margin:0">Selective Multi-Member Split</label>
            <div class="row-gap">
              <button class="chip ${ocrDraft.splitMode === 'equal' ? 'active' : ''}" style="padding:3px 9px;font-size:0.68rem" data-split-mode="equal" type="button">Equal</button>
              <button class="chip ${ocrDraft.splitMode === 'custom' ? 'active' : ''}" style="padding:3px 9px;font-size:0.68rem" data-split-mode="custom" type="button">Custom ₹</button>
            </div>
          </div>
          <div class="member-split-list">
            ${MEMBERS.map((m) => {
              const selected = ocrDraft.splitMembers.includes(m.id);
              const share = shares[m.id] || 0;
              return `
                <div class="member-chip-row ${selected ? 'selected' : ''}">
                  <label class="member-chip-left" style="margin:0;cursor:pointer">
                    <input type="checkbox" data-split-member="${m.id}" ${selected ? 'checked' : ''} />
                    <span>${m.emoji} ${escapeHtml(m.short)}</span>
                  </label>
                  ${selected && ocrDraft.splitMode === 'custom'
                    ? `<input class="split-pct-input num" type="number" min="0" data-custom-share="${m.id}" value="${share}" />`
                    : `<span class="member-share-amt num" data-share-for="${m.id}">${selected ? fmtINR(share) : '—'}</span>`
                  }
                </div>
              `;
            }).join('')}
          </div>
          <div class="text-muted mt-6" style="font-size:0.69rem">
            Split sum: <strong class="num">${fmtINR(totalSplit)}</strong> · Auto-creates Udhari IOUs for other members.
          </div>
        </div>

        <div class="field">
          <label>Notes (optional)</label>
          <input class="input" type="text" id="fNotes" placeholder="Receipt memo..." value="${escapeHtml(ocrDraft.notes)}" />
        </div>

        <button class="btn btn-maroon btn-block" type="submit" ${dupTx && !ocrDraft.overrideDup ? 'disabled' : ''}>
          ${canApproveSpace(ocrDraft.spaceId) ? '✓ Save & Approve Bill' : '📤 Submit for Approval'}
        </button>
      </form>
    `;

    // Bind Live Camera Video if already active
    if (activeStream) {
      const video = document.getElementById('cameraVideo');
      if (video) video.srcObject = activeStream;
    }

    document.getElementById('toggleLiveCamBtn').addEventListener('click', toggleLiveCamera);
    document.getElementById('billFileInput').addEventListener('change', handleBillUpload);

    el.querySelectorAll('[data-sample-idx]').forEach((btn) => {
      btn.addEventListener('click', () => loadSampleReceipt(Number(btn.dataset.sampleIdx)));
    });

    document.getElementById('parseOcrBtn').addEventListener('click', () => {
      const raw = document.getElementById('ocrRawInput').value;
      ocrDraft.rawText = raw;
      const parsed = parseOcrText(raw);
      if (parsed.merchant) ocrDraft.merchant = parsed.merchant;
      if (parsed.amount) ocrDraft.amount = String(parsed.amount);
      if (parsed.bank) ocrDraft.bank = parsed.bank;
      if (parsed.date) ocrDraft.date = parsed.date;
      if (parsed.utr) ocrDraft.utr = parsed.utr;
      ocrDraft.overrideDup = false;
      triggerScanPulse();
      setTimeout(() => {
        renderCameraTab();
        showToast(Object.keys(parsed).length ? 'OCR fields extracted!' : 'No structured fields matched — edit manually.', Object.keys(parsed).length ? 'success' : '');
      }, 450);
    });

    const overrideChk = document.getElementById('overrideDupChk');
    if (overrideChk) {
      overrideChk.addEventListener('change', (e) => {
        ocrDraft.overrideDup = e.target.checked;
        renderCameraTab();
      });
    }

    // Keep draft synced with inputs
    ['fMerchant', 'fAmount', 'fDate', 'fBank', 'fNotes'].forEach((id) => {
      document.getElementById(id).addEventListener('input', (e) => {
        const key = id.slice(1).toLowerCase();
        ocrDraft[key] = e.target.value;
        if (id === 'fAmount') {
          const upd = computeSplitShares(ocrDraft.amount, ocrDraft.splitMembers, ocrDraft.splitMode, ocrDraft.customShares);
          el.querySelectorAll('[data-share-for]').forEach((span) => {
            const memberId = span.dataset.shareFor;
            if (ocrDraft.splitMembers.includes(memberId)) span.textContent = fmtINR(upd[memberId] || 0);
          });
        }
      });
    });

    document.getElementById('fUtr').addEventListener('change', (e) => {
      ocrDraft.utr = e.target.value.trim();
      ocrDraft.overrideDup = false;
      renderCameraTab();
    });

    el.querySelectorAll('[data-nw]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ocrDraft.type = btn.dataset.nw;
        renderCameraTab();
      });
    });

    document.getElementById('fCategory').addEventListener('change', (e) => {
      ocrDraft.category = e.target.value;
      const meta = CATEGORIES.find((c) => c.id === e.target.value);
      if (meta) {
        ocrDraft.hotspot = meta.hotspot;
        ocrDraft.type = meta.defaultType;
      }
      renderCameraTab();
    });
    document.getElementById('fHotspot').addEventListener('change', (e) => ocrDraft.hotspot = e.target.value);
    document.getElementById('fSpace').addEventListener('change', (e) => {
      ocrDraft.spaceId = e.target.value;
      renderCameraTab();
    });
    document.getElementById('fPaidBy').addEventListener('change', (e) => ocrDraft.paidBy = e.target.value);

    el.querySelectorAll('[data-split-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ocrDraft.splitMode = btn.dataset.splitMode;
        if (ocrDraft.splitMode === 'custom') {
          ocrDraft.customShares = computeSplitShares(ocrDraft.amount, ocrDraft.splitMembers, 'equal', {});
        }
        renderCameraTab();
      });
    });
    el.querySelectorAll('[data-split-member]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const id = chk.dataset.splitMember;
        if (chk.checked && !ocrDraft.splitMembers.includes(id)) ocrDraft.splitMembers.push(id);
        if (!chk.checked) ocrDraft.splitMembers = ocrDraft.splitMembers.filter((m) => m !== id);
        if (!ocrDraft.splitMembers.length) ocrDraft.splitMembers = [ocrDraft.paidBy];
        renderCameraTab();
      });
    });
    el.querySelectorAll('[data-custom-share]').forEach((inp) => {
      inp.addEventListener('input', () => {
        ocrDraft.customShares[inp.dataset.customShare] = Number(inp.value) || 0;
      });
    });

    document.getElementById('ocrSaveForm').addEventListener('submit', handleSaveScannedBill);
  }

  function triggerScanPulse() {
    const ret = document.getElementById('ocrReticle');
    if (ret) ret.classList.add('scanning');
  }

  function loadSampleReceipt(idx) {
    const s = SAMPLE_RECEIPTS[idx];
    if (!s) return;
    triggerScanPulse();
    setTimeout(() => {
      ocrDraft = {
        ...ocrDraft,
        merchant: s.merchant,
        amount: String(s.amount),
        bank: s.bank,
        date: s.date,
        utr: s.utr,
        type: s.type,
        category: s.category,
        hotspot: s.hotspot,
        spaceId: s.spaceId,
        rawText: s.rawText,
        overrideDup: false
      };
      renderCameraTab();
      if (findDuplicateUtr(s.utr)) {
        showToast('⚠️ Duplicate UTR detected! Review warning banner.', 'error');
      } else {
        showToast(`Loaded "${s.merchant}" via Smart OCR`, 'success');
      }
    }, 450);
  }

  async function toggleLiveCamera() {
    if (activeStream) {
      stopLiveCamera();
      renderCameraTab();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Camera unavailable — use Upload Bill or Sample Receipts.', 'error');
      return;
    }
    try {
      activeStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      renderCameraTab();
    } catch (e) {
      showToast('Camera permission denied — use Upload Bill instead.', 'error');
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
    triggerScanPulse();
    const reader = new FileReader();
    reader.onload = () => {
      // Compress receipt image slightly for safe localStorage caching
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 540;
        const scale = Math.min(1, maxW / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        ocrDraft.imageData = canvas.toDataURL('image/jpeg', 0.68);
        // Simulate OCR extraction hint from filename
        const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
        if (!ocrDraft.merchant) ocrDraft.merchant = cleanName.slice(0, 28) || 'Scanned Receipt';
        if (!ocrDraft.bank) ocrDraft.bank = 'UPI / Bank Receipt';
        if (!ocrDraft.utr) ocrDraft.utr = String(Math.floor(436300000000 + Math.random() * 99999999));
        renderCameraTab();
        showToast('Receipt uploaded & OCR draft ready!', 'success');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function handleSaveScannedBill(e) {
    e.preventDefault();
    const amt = Math.round(Number(ocrDraft.amount) || 0);
    if (amt <= 0) {
      showToast('Enter a valid amount.', 'error');
      return;
    }
    const dup = findDuplicateUtr(ocrDraft.utr);
    if (dup && !ocrDraft.overrideDup) {
      showToast('Blocked: duplicate UTR reference!', 'error');
      return;
    }

    const shares = computeSplitShares(amt, ocrDraft.splitMembers, ocrDraft.splitMode, ocrDraft.customShares);
    const autoApproved = canApproveSpace(ocrDraft.spaceId);
    const newTx = {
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

    state.transactions.unshift(newTx);

    // Auto-create Udhari IOUs for split members other than payer
    let newIouCount = 0;
    Object.entries(shares).forEach(([memberId, shareAmt]) => {
      if (memberId !== newTx.paidBy && shareAmt > 0) {
        state.ious.unshift({
          id: 'iou-' + Date.now() + '-' + memberId,
          from: memberId,
          to: newTx.paidBy,
          amount: shareAmt,
          reason: `${newTx.merchant} (${newTx.utr.slice(-6)})`,
          txId: newTx.id,
          status: 'open',
          createdAt: newTx.date,
          nudgeCount: 0,
          lastNudge: ''
        });
        newIouCount++;
      }
    });

    const playNowOver = getPlaySpent() > getPlayCap();
    logAudit('Bill Scanned', `${newTx.merchant} ${fmtINR(amt)} (${newTx.type.toUpperCase()}, UTR ${newTx.utr})${dup ? ' [Dup Override]' : ''}`);
    saveState();

    // Reset draft
    ocrDraft.merchant = '';
    ocrDraft.amount = '';
    ocrDraft.utr = '';
    ocrDraft.notes = '';
    ocrDraft.imageData = '';
    ocrDraft.rawText = '';
    ocrDraft.overrideDup = false;

    updateChrome();
    renderCameraTab();
    showToast(
      `Saved ${fmtINR(amt)}${autoApproved ? ' (Approved)' : ' (Pending)'}${newIouCount ? ` · +${newIouCount} IOU` : ''}${playNowOver && newTx.type === 'want' ? ' · 🔴 Play Cap Crossed!' : ''}`,
      playNowOver && newTx.type === 'want' ? 'error' : 'success'
    );
  }

  /* =====================================================================
     TAB 4 — STORIES / DISCOVER (Kurrency Wrapped & Transparency)
     ===================================================================== */
  function renderStoriesTab() {
    const el = document.getElementById('tab-stories');
    const playSpent = getPlaySpent();
    const playCap = getPlayCap();
    const playOver = playSpent > playCap;

    const totalOutflow = state.transactions.reduce((s, t) => s + Number(t.amount || 0), 0);
    const totalNeeds = state.transactions.filter((t) => t.type === 'need').reduce((s, t) => s + Number(t.amount || 0), 0);
    const totalWants = totalOutflow - totalNeeds;
    const needPct = totalOutflow ? Math.round((totalNeeds / totalOutflow) * 100) : 0;
    const goldenUnlock = getGoldenPotTarget();
    const cycleMonths = 22; // Jan 1, 2027 -> Diwali Padwa (Oct 2028) ≈ 22 months
    const projectedWealth = getBucketAmount('freedom') * cycleMonths + getBucketAmount('emergency') * cycleMonths;

    // Top Hotspot
    const zoneTotals = HOTSPOTS.map((h) => ({
      ...h,
      sum: state.transactions.filter((t) => t.hotspot === h.id).reduce((s, t) => s + Number(t.amount || 0), 0)
    })).sort((a, b) => b.sum - a.sum);
    const topZone = zoneTotals[0];

    el.innerHTML = `
      <div class="section-heading">
        <h3>Daily Space Transparency Rings</h3>
        <span class="meta">${playOver ? '🔴 Play cap crossed!' : 'All caps healthy'}</span>
      </div>

      <div class="stories-strip">
        ${state.spaces.map((sp) => {
          const spent = getSpaceSpent(sp.id);
          const cap = getSpaceCap(sp);
          const isOver = spent > cap;
          const isPlay = sp.id === 'play_space';
          return `
            <button class="story-ring-item" data-story-space="${sp.id}" type="button">
              <div class="story-ring ${isOver ? 'over-cap' : 'healthy'}">
                <div class="story-ring-inner">${escapeHtml(sp.emoji)}</div>
              </div>
              <span class="story-name">${escapeHtml(sp.name)}</span>
              <span class="story-amt num ${isOver ? 'over' : ''}">${fmtINR(spent)}${isPlay && isOver ? '!' : ''}</span>
            </button>
          `;
        }).join('')}
      </div>

      ${playOver ? `
        <div class="dup-warning" style="margin-top:4px;margin-bottom:12px">
          <div style="font-size:1.2rem">🔴</div>
          <div>
            <strong>Play / Outings (Kama) Ring Turned Red</strong>
            <p>Spent <b class="num">${fmtINR(playSpent)}</b> vs monthly cap <b class="num">${fmtINR(playCap)}</b> (${fmtINR(playSpent - playCap)} over). Pause Kama spends to protect Golden Pot & Freedom compounding.</p>
          </div>
        </div>
      ` : ''}

      <!-- Kurrency Wrapped Hero Card -->
      <div class="wrapped-card">
        <span class="wrapped-eyebrow">✨ Kurrency Wrapped · Kakshagram Cycle</span>
        <h2 class="wrapped-title">Your Golden Ledger</h2>
        <div class="wrapped-timeline">Jan 1, 2027 → Diwali Padwa 2028</div>

        <div class="wrapped-stats-grid">
          <div class="wrapped-stat">
            <div class="wrapped-stat-label">Cycle Wealth Path</div>
            <div class="wrapped-stat-val num">${fmtINR(projectedWealth)}</div>
          </div>
          <div class="wrapped-stat">
            <div class="wrapped-stat-label">Golden Pot Unlock</div>
            <div class="wrapped-stat-val num">${fmtINR(goldenUnlock)}</div>
          </div>
          <div class="wrapped-stat">
            <div class="wrapped-stat-label">Need vs Want Split</div>
            <div class="wrapped-stat-val num">${needPct}% / ${100 - needPct}%</div>
          </div>
          <div class="wrapped-stat">
            <div class="wrapped-stat-label">Top Hotspot Tag</div>
            <div class="wrapped-stat-val">${topZone ? topZone.emoji + ' ' + escapeHtml(topZone.name.split(' ')[0]) : '—'}</div>
          </div>
        </div>

        <div class="action-row" style="margin-top:0">
          <button class="btn btn-gold" id="openWrappedBtn" type="button" style="flex:1">▶ Open Full Wrapped</button>
          <button class="btn btn-outline" id="shareWrappedBtn" type="button" style="color:var(--gold-bright);border-color:var(--gold-bright)">Share</button>
        </div>
      </div>

      <div class="section-heading">
        <h3>Discover Insights</h3>
        <span class="meta">Live from Kosha Engine</span>
      </div>

      <div class="discover-grid">
        <div class="discover-tile">
          <div class="tile-icon">${playOver ? '🚨' : '🎯'}</div>
          <div class="tile-title">Play / Outings Cap</div>
          <div class="tile-val num" style="color:${playOver ? 'var(--want-red)' : 'var(--need-green)'}">${Math.round((playSpent / Math.max(1, playCap)) * 100)}%</div>
          <div class="tile-note">${fmtINR(playSpent)} of ${fmtINR(playCap)} Kama limit used.</div>
        </div>
        <div class="discover-tile">
          <div class="tile-icon">🪔</div>
          <div class="tile-title">Golden Pot Cycle</div>
          <div class="tile-val num">${state.koshaSplit.goldenPotMonthsCompleted}/12 mo</div>
          <div class="tile-note">Unlocks ${fmtINR(goldenUnlock)} for Dusshera–Diwali.</div>
        </div>
        <div class="discover-tile">
          <div class="tile-icon">🏠</div>
          <div class="tile-title">Property Tax Fund</div>
          <div class="tile-val num">${fmtINR(state.koshaSplit.houseTaxSaved)}</div>
          <div class="tile-note">Of ${fmtINR(state.koshaSplit.houseTaxAnnualTarget)} sinking goal in Essentials.</div>
        </div>
        <div class="discover-tile">
          <div class="tile-icon">🛡️</div>
          <div class="tile-title">UTR Duplicate Shield</div>
          <div class="tile-val num">${state.transactions.length} unique</div>
          <div class="tile-note">100% of stored bills indexed by UTR/UPI Ref.</div>
        </div>
      </div>
    `;

    el.querySelectorAll('[data-story-space]').forEach((btn) => {
      btn.addEventListener('click', () => openStoryViewer(btn.dataset.storySpace));
    });
    document.getElementById('openWrappedBtn').addEventListener('click', () => openWrappedViewer(0));
    document.getElementById('shareWrappedBtn').addEventListener('click', () => {
      const txt = `🪙 Kurrency Wrapped (Jan 1, 2027 → Diwali Padwa 2028)\n• Cycle Wealth Path: ${fmtINR(projectedWealth)}\n• Golden Pot Unlock: ${fmtINR(goldenUnlock)}\n• Need/Want Discipline: ${needPct}% Jeevana / ${100 - needPct}% Kama\n• Tracked Outflow (Month): ${fmtINR(totalOutflow)} (Wants: ${fmtINR(totalWants)})\n— Part of Kakshagram Ecosystem`;
      shareText('Kurrency Wrapped', txt);
    });
  }

  function openStoryViewer(spaceId) {
    const idx = state.spaces.findIndex((s) => s.id === spaceId);
    const sp = state.spaces[idx >= 0 ? idx : 0];
    const list = state.transactions.filter((t) => t.spaceId === sp.id);
    const spent = list.reduce((s, t) => s + Number(t.amount || 0), 0);
    const cap = getSpaceCap(sp);
    const isOver = spent > cap;
    const needs = list.filter((t) => t.type === 'need').reduce((s, t) => s + Number(t.amount || 0), 0);
    const wants = spent - needs;

    const overlay = document.getElementById('storyOverlay');
    overlay.className = 'story-overlay' + (isOver ? ' over-cap' : '');
    overlay.hidden = false;
    overlay.innerHTML = `
      <div class="story-bars">
        ${state.spaces.map((s, i) => `<div class="story-bar ${i < idx ? 'done' : i === idx ? 'active' : ''}"></div>`).join('')}
      </div>
      <div class="row-between" style="margin-bottom:16px">
        <div class="row-gap">
          <span style="font-size:1.6rem">${escapeHtml(sp.emoji)}</span>
          <div>
            <div style="font-size:1rem;font-weight:900;color:var(--gold-bright)">${escapeHtml(sp.name)}</div>
            <div style="font-size:0.7rem;opacity:0.8">Daily Transparency · ${list.length} receipts</div>
          </div>
        </div>
        <button class="circle-close-btn" id="closeStoryBtn" type="button" style="background:rgba(255,215,0,0.2);color:#fff">✕</button>
      </div>

      <div class="card-maroon" style="border-color:${isOver ? '#F87171' : 'var(--gold-bright)'};text-align:center">
        <div style="font-size:0.72rem;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;opacity:0.85">${isOver ? '🚨 Monthly Cap Crossed' : '✓ Within Monthly Cap'}</div>
        <div class="num" style="font-size:2.3rem;font-weight:900;color:${isOver ? '#FCA5A5' : 'var(--gold-bright)'};margin:4px 0">${fmtINR(spent)}</div>
        <div style="font-size:0.8rem">Cap: <strong class="num">${fmtINR(cap)}</strong> · Remaining: <strong class="num">${fmtINR(cap - spent)}</strong></div>
        <div class="progress-track mt-10" style="background:rgba(255,255,255,0.2)">
          <div class="progress-fill ${isOver ? 'red' : 'gold'}" style="width:${Math.min(100, Math.round((spent / Math.max(1, cap)) * 100))}%"></div>
        </div>
      </div>

      <div class="field-row" style="margin-bottom:12px">
        <div class="wrapped-stat"><div class="wrapped-stat-label">🟢 Need (Jeevana)</div><div class="wrapped-stat-val num">${fmtINR(needs)}</div></div>
        <div class="wrapped-stat"><div class="wrapped-stat-label">🔴 Want (Kama)</div><div class="wrapped-stat-val num">${fmtINR(wants)}</div></div>
      </div>

      <div style="flex:1;overflow-y:auto">
        <div style="font-size:0.75rem;font-weight:800;color:var(--gold-bright);margin-bottom:8px">Recent Receipts in ${escapeHtml(sp.name)}</div>
        ${list.length ? list.map((t) => `
          <div style="display:flex;justify-content:space-between;padding:9px 11px;border-radius:12px;background:rgba(255,255,255,0.08);margin-bottom:7px;border:1px solid rgba(255,215,0,0.2)">
            <div>
              <div style="font-size:0.82rem;font-weight:800">${escapeHtml(t.merchant)}</div>
              <div style="font-size:0.68rem;opacity:0.78">${escapeHtml(t.date)} · ${escapeHtml(t.paidBy)}</div>
            </div>
            <div class="num" style="font-weight:900;color:var(--gold-bright)">${fmtINR(t.amount)}</div>
          </div>
        `).join('') : '<div style="opacity:0.75;text-align:center;padding:24px">No receipts yet.</div>'}
      </div>

      <div class="row-between mt-10">
        <button class="btn btn-outline btn-sm" id="prevStoryBtn" type="button" style="color:var(--gold-bright);border-color:var(--gold-bright)">← Prev</button>
        <button class="btn btn-gold btn-sm" id="nextStoryBtn" type="button">Next →</button>
      </div>
    `;

    clearTimeout(storyTimer);
    const goNext = () => {
      const nextIdx = (idx + 1) % state.spaces.length;
      if (nextIdx === 0) closeStoryViewer();
      else openStoryViewer(state.spaces[nextIdx].id);
    };
    const goPrev = () => {
      const prevIdx = (idx - 1 + state.spaces.length) % state.spaces.length;
      openStoryViewer(state.spaces[prevIdx].id);
    };
    storyTimer = setTimeout(goNext, 5000);
    document.getElementById('closeStoryBtn').addEventListener('click', closeStoryViewer);
    document.getElementById('nextStoryBtn').addEventListener('click', goNext);
    document.getElementById('prevStoryBtn').addEventListener('click', goPrev);
  }

  function closeStoryViewer() {
    clearTimeout(storyTimer);
    document.getElementById('storyOverlay').hidden = true;
  }

  function openWrappedViewer(slideIdx) {
    const dharmaAnnual = getBucketAmount('dharma') * 22;
    const freedom22 = getBucketAmount('freedom') * 22;
    const emergency22 = getBucketAmount('emergency') * 22;
    const goldenUnlock = getGoldenPotTarget();
    const totalOutflow = state.transactions.reduce((s, t) => s + Number(t.amount || 0), 0);
    const needs = state.transactions.filter((t) => t.type === 'need').reduce((s, t) => s + Number(t.amount || 0), 0);
    const needPct = totalOutflow ? Math.round((needs / totalOutflow) * 100) : 0;

    const slides = [
      {
        badge: 'Chapter 1 · The Timeline',
        icon: '🪙',
        title: 'Jan 1, 2027 → Diwali Padwa 2028',
        big: '22 Months',
        desc: 'Your Arthashastra wealth discipline window inside the Kakshagram ecosystem. Income − Investments − Savings = Spendings.'
      },
      {
        badge: 'Chapter 2 · Pay Yourself First',
        icon: '📈',
        title: 'Compounding Shield',
        big: fmtINR(freedom22 + emergency22),
        desc: `Projected new capital across Financial Freedom (${fmtINR(freedom22)}) and Compulsory Emergency Rakshana (${fmtINR(emergency22)}).`
      },
      {
        badge: 'Chapter 3 · Golden Month',
        icon: '🪔',
        title: 'Dusshera–Diwali Unlock',
        big: fmtINR(goldenUnlock),
        desc: `12-month rolling Golden Pot (${state.koshaSplit.buckets.find((b) => b.key === 'golden_pot').pct}% monthly). Currently ${state.koshaSplit.goldenPotMonthsCompleted}/12 months funded.`
      },
      {
        badge: 'Chapter 4 · Dharma & Discipline',
        icon: '🙏',
        title: 'Seva + Jeevana Focus',
        big: `${needPct}% Need`,
        desc: `Projected Dharma/Seva flow over the cycle: ${fmtINR(dharmaAnnual)}. Every receipt checked by UTR Duplicate Shield.`
      }
    ];
    const s = slides[slideIdx] || slides[0];
    const ov = document.getElementById('wrappedOverlay');
    ov.hidden = false;
    ov.innerHTML = `
      <div class="story-bars">
        ${slides.map((_, i) => `<div class="story-bar ${i <= slideIdx ? 'done' : ''}"></div>`).join('')}
      </div>
      <div class="row-between">
        <span class="wrapped-eyebrow">${escapeHtml(s.badge)}</span>
        <button class="circle-close-btn" id="closeWrappedBtn" type="button" style="background:rgba(255,215,0,0.2);color:#fff">✕</button>
      </div>
      <div style="flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:10px">
        <div style="font-size:3.5rem;margin-bottom:12px">${s.icon}</div>
        <div style="font-size:1rem;font-weight:800;color:var(--gold-cream);opacity:0.9">${escapeHtml(s.title)}</div>
        <div class="num" style="font-size:2.4rem;font-weight:900;color:var(--gold-bright);margin:10px 0">${escapeHtml(s.big)}</div>
        <p style="font-size:0.86rem;line-height:1.5;max-width:300px;color:rgba(255,246,194,0.9)">${escapeHtml(s.desc)}</p>
      </div>
      <div class="row-between">
        <button class="btn btn-outline btn-sm" id="prevWrapBtn" type="button" ${slideIdx === 0 ? 'disabled' : ''} style="color:var(--gold-bright);border-color:var(--gold-bright)">← Back</button>
        <button class="btn btn-gold btn-sm" id="nextWrapBtn" type="button">${slideIdx === slides.length - 1 ? 'Done ✨' : 'Next →'}</button>
      </div>
    `;
    document.getElementById('closeWrappedBtn').addEventListener('click', () => ov.hidden = true);
    document.getElementById('prevWrapBtn').addEventListener('click', () => openWrappedViewer(Math.max(0, slideIdx - 1)));
    document.getElementById('nextWrapBtn').addEventListener('click', () => {
      if (slideIdx >= slides.length - 1) ov.hidden = true;
      else openWrappedViewer(slideIdx + 1);
    });
  }

  /* =====================================================================
     TAB 5 — SPOTLIGHT (Vertical Visual Bill Feed)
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
        <button class="spot-chip ${spotlightFilter === 'all' ? 'active' : ''}" data-spot-filter="all">All (${state.transactions.length})</button>
        <button class="spot-chip ${spotlightFilter === 'need' ? 'active' : ''}" data-spot-filter="need">🟢 Needs</button>
        <button class="spot-chip ${spotlightFilter === 'want' ? 'active' : ''}" data-spot-filter="want">🔴 Wants</button>
        <button class="spot-chip ${spotlightFilter === 'vaulted' ? 'active' : ''}" data-spot-filter="vaulted">🔖 Vaulted</button>
        <button class="spot-chip ${spotlightFilter === 'pending' ? 'active' : ''}" data-spot-filter="pending">⏳ Pending</button>
      </div>

      ${items.length ? items.map((tx) => {
        const sp = getSpace(tx.spaceId);
        const hs = HOTSPOTS.find((h) => h.id === tx.hotspot) || { emoji: '📍', name: tx.hotspot };
        const commentsCount = (tx.comments || []).length;
        return `
          <article class="spotlight-card ${tx.type === 'want' ? 'want-theme' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="tag-badge ${tx.type === 'need' ? 'tag-need' : 'tag-want'}">${tx.type === 'need' ? '🟢 Need · Jeevana' : '🔴 Want · Kama'}</span>
              <span class="tag-badge ${tx.status === 'approved' ? 'tag-gold' : 'tag-warn'}">${tx.status === 'approved' ? '✓ Approved' : '⏳ Pending'}</span>
            </div>

            <div class="receipt-visual">
              ${tx.imageData ? `<div class="receipt-img-wrap"><img src="${tx.imageData}" alt="Receipt for ${escapeHtml(tx.merchant)}" /></div>` : ''}
              <div class="receipt-head">
                <div>
                  <div class="receipt-merchant">${escapeHtml(tx.merchant)}</div>
                  <div class="receipt-bank">${escapeHtml(tx.bank)}</div>
                </div>
                <div style="font-size:1.5rem">${hs.emoji}</div>
              </div>

              <div class="receipt-amount-big num">${fmtINR(tx.amount)}</div>

              <div class="receipt-kv"><span>UTR / UPI Ref</span><span class="num">${escapeHtml(tx.utr)}</span></div>
              <div class="receipt-kv"><span>Date</span><span>${escapeHtml(tx.date)}</span></div>
              <div class="receipt-kv"><span>Category</span><span>${escapeHtml(tx.category)}</span></div>
              <div class="receipt-kv"><span>Space</span><span>${sp.emoji} ${escapeHtml(sp.name)}</span></div>
              <div class="receipt-kv"><span>Paid By</span><span>${escapeHtml(tx.paidBy)}</span></div>
              <div class="receipt-kv"><span>Split Among</span><span>${(tx.splitMembers || [tx.paidBy]).join(', ')}</span></div>
              ${tx.vaultTag ? `<div class="receipt-kv"><span>Vault</span><span>🔖 ${escapeHtml(tx.vaultTag)}</span></div>` : ''}
            </div>

            <div class="spotlight-caption">
              <div class="cap-title">${hs.emoji} ${escapeHtml(hs.name)} · Zero-GPS Tag</div>
              <div class="cap-meta">${escapeHtml(tx.notes || 'Digitized & verified via Kurrency Smart OCR')}</div>
            </div>

            <!-- Right-Side Vertical Action Icons -->
            <div class="spotlight-rail">
              <button class="rail-btn ${tx.vaultTag ? 'saved' : ''}" data-spot-vault="${tx.id}" type="button" title="Save to Vault / Category">
                <span class="rail-icon">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="${tx.vaultTag ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.2">
                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
                  </svg>
                </span>
                <span>${tx.vaultTag ? 'Saved' : 'Vault'}</span>
              </button>

              <button class="rail-btn" data-spot-comment="${tx.id}" type="button" title="Comments & Queries">
                <span class="rail-icon">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                  </svg>
                </span>
                <span>${commentsCount} Q&A</span>
              </button>

              <button class="rail-btn" data-spot-share="${tx.id}" type="button" title="Share Receipt">
                <span class="rail-icon">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2">
                    <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
                    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/>
                    <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
                  </svg>
                </span>
                <span>Share</span>
              </button>

              <button class="rail-btn" data-spot-split="${tx.id}" type="button" title="Split / Reimburse">
                <span class="rail-icon">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                    <circle cx="9" cy="7" r="4"/>
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                    <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                  </svg>
                </span>
                <span>Split</span>
              </button>
            </div>
          </article>
        `;
      }).join('') : `<div class="empty-state" style="color:var(--gold-cream);padding-top:90px">No bills match this Spotlight filter.</div>`}
    `;

    el.querySelectorAll('[data-spot-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        spotlightFilter = btn.dataset.spotFilter;
        renderSpotlightTab();
      });
    });
    el.querySelectorAll('[data-spot-vault]').forEach((btn) => {
      btn.addEventListener('click', () => openVaultModal(btn.dataset.spotVault));
    });
    el.querySelectorAll('[data-spot-comment]').forEach((btn) => {
      btn.addEventListener('click', () => openCommentsModal(btn.dataset.spotComment));
    });
    el.querySelectorAll('[data-spot-share]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tx = state.transactions.find((t) => t.id === btn.dataset.spotShare);
        if (!tx) return;
        const txt = `🧾 ${tx.merchant}\nAmount: ${fmtINR(tx.amount)} (${tx.type === 'need' ? 'Need/Jeevana' : 'Want/Kama'})\nBank: ${tx.bank}\nUTR: ${tx.utr}\nDate: ${tx.date}\nSpace: ${getSpace(tx.spaceId).name}\n— Kurrency (Kakshagram)`;
        shareText(tx.merchant, txt);
      });
    });
    el.querySelectorAll('[data-spot-split]').forEach((btn) => {
      btn.addEventListener('click', () => openReimburseModal(btn.dataset.spotSplit));
    });
  }

  function openVaultModal(txId) {
    const tx = state.transactions.find((t) => t.id === txId);
    if (!tx) return;
    openModal('Save to Vault / Category', `
      <p class="text-muted" style="margin-top:0">Archive <strong>${escapeHtml(tx.merchant)}</strong> (${fmtINR(tx.amount)}) in a long-term vault folder:</p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        ${VAULT_TAGS.map((tag) => `
          <button class="btn ${tx.vaultTag === tag ? 'btn-maroon' : 'btn-outline'} btn-sm" data-pick-vault="${escapeHtml(tag)}" type="button">🔖 ${escapeHtml(tag)}</button>
        `).join('')}
      </div>
      ${tx.vaultTag ? `<button class="btn btn-danger btn-sm btn-block mt-10" id="clearVaultBtn" type="button">Remove from Vault</button>` : ''}
    `);
    document.querySelectorAll('[data-pick-vault]').forEach((b) => {
      b.addEventListener('click', () => {
        tx.vaultTag = b.dataset.pickVault;
        logAudit('Vault Save', `${tx.merchant} → ${tx.vaultTag}`);
        saveState();
        closeModal();
        renderSpotlightTab();
        showToast(`Saved to Vault: ${tx.vaultTag}`, 'success');
      });
    });
    const clr = document.getElementById('clearVaultBtn');
    if (clr) clr.addEventListener('click', () => {
      tx.vaultTag = '';
      saveState();
      closeModal();
      renderSpotlightTab();
      showToast('Removed from Vault.');
    });
  }

  function openCommentsModal(txId) {
    const tx = state.transactions.find((t) => t.id === txId);
    if (!tx) return;
    const role = getCurrentRole();
    tx.comments = tx.comments || [];
    openModal(`Comments · ${tx.merchant}`, `
      <div style="max-height:240px;overflow-y:auto;margin-bottom:10px">
        ${tx.comments.length ? tx.comments.map((c) => `
          <div class="chat-bubble ${c.author === role.user ? 'outgoing' : 'incoming'}">
            <div class="sender">${escapeHtml(c.author)} · ${escapeHtml(c.ts)}</div>
            <div>${escapeHtml(c.text)}</div>
          </div>
        `).join('') : '<div class="empty-state" style="padding:14px">No queries yet. Ask about this bill below.</div>'}
      </div>
      <form id="commentForm" style="display:flex;gap:6px">
        <input class="input" type="text" required placeholder="Add query or note..." />
        <button class="btn btn-maroon btn-sm" type="submit">Post</button>
      </form>
    `);
    document.getElementById('commentForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const val = e.target.querySelector('input').value.trim();
      if (!val) return;
      tx.comments.push({
        id: 'c-' + Date.now(),
        author: role.user,
        text: val,
        ts: new Date().toISOString().slice(0, 16).replace('T', ' ')
      });
      saveState();
      openCommentsModal(txId);
      renderSpotlightTab();
    });
  }

  function openReimburseModal(txId) {
    const tx = state.transactions.find((t) => t.id === txId);
    if (!tx) return;
    const selected = new Set(tx.splitMembers || [tx.paidBy]);
    openModal(`Split / Reimburse`, `
      <div style="font-size:0.84rem;font-weight:800;color:var(--maroon-deep);margin-bottom:8px">${escapeHtml(tx.merchant)} · <span class="num">${fmtINR(tx.amount)}</span></div>
      <p class="text-muted" style="margin-top:0">Paid by <strong>${escapeHtml(tx.paidBy)}</strong>. Select members to split equally and create Udhari IOUs:</p>
      <div class="member-split-list" id="reimbList">
        ${MEMBERS.map((m) => `
          <label class="member-chip-row" style="cursor:pointer">
            <span class="member-chip-left">
              <input type="checkbox" value="${m.id}" ${selected.has(m.id) ? 'checked' : ''} />
              ${m.emoji} ${escapeHtml(m.name)}
            </span>
          </label>
        `).join('')}
      </div>
      <button class="btn btn-maroon btn-block mt-10" id="applySplitBtn" type="button">Apply Split & Create IOUs</button>
    `);
    document.getElementById('applySplitBtn').addEventListener('click', () => {
      const checked = Array.from(document.querySelectorAll('#reimbList input:checked')).map((i) => i.value);
      if (!checked.length) { showToast('Pick at least one member.', 'error'); return; }
      const shares = computeSplitShares(tx.amount, checked, 'equal', {});
      tx.splitMembers = checked;
      tx.splitShares = shares;
      let added = 0;
      Object.entries(shares).forEach(([mem, amt]) => {
        if (mem !== tx.paidBy && amt > 0) {
          state.ious.unshift({
            id: 'iou-' + Date.now() + '-' + mem,
            from: mem,
            to: tx.paidBy,
            amount: amt,
            reason: `Split: ${tx.merchant}`,
            txId: tx.id,
            status: 'open',
            createdAt: new Date().toISOString().slice(0, 10),
            nudgeCount: 0,
            lastNudge: ''
          });
          added++;
        }
      });
      logAudit('Bill Split', `${tx.merchant} split among ${checked.join(', ')}`);
      saveState();
      updateChrome();
      closeModal();
      renderSpotlightTab();
      showToast(`Split updated! Created ${added} Udhari IOU(s).`, 'success');
    });
  }

  function shareText(title, text) {
    if (navigator.share) {
      navigator.share({ title, text }).catch(() => {});
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    showToast('Receipt summary copied to clipboard!', 'success');
  }

  /* =====================================================================
     KOSHA SPLIT DRAWER (Saved Income Allocation Engine)
     ===================================================================== */
  function renderKoshaDrawer() {
    const body = document.getElementById('koshaDrawerBody');
    const editable = canEditGlobalSplit();
    const ks = state.koshaSplit;
    const totalPct = ks.buckets.reduce((s, b) => s + Number(b.pct || 0), 0);
    const groupSum = (grp) => ks.buckets.filter((b) => b.group === grp).reduce((s, b) => s + Number(b.pct || 0), 0);
    const goldenUnlock = getGoldenPotTarget();

    body.innerHTML = `
      <div class="formula-card">
        <div class="formula-line">Income − Investments − Savings = Spendings</div>
        <div class="formula-sub">Pay Yourself First · Arthashastra Pre-Planned Allocation</div>
      </div>

      <div class="field-row" style="align-items:end;margin-bottom:10px">
        <div class="field mb-0">
          <label>Monthly Income (₹)</label>
          <input class="input num" type="number" id="ksIncomeInput" value="${ks.monthlyIncome}" min="1000" step="1000" ${editable ? '' : 'disabled'} />
        </div>
        <div style="text-align:right;padding-bottom:6px">
          <div style="font-size:0.68rem;font-weight:800;color:var(--maroon-muted)">Allocation Total</div>
          <div class="num" id="ksTotalPct" style="font-size:1.18rem;font-weight:900;color:${totalPct === 100 ? 'var(--need-green)' : 'var(--want-red)'}">${totalPct}%</div>
        </div>
      </div>

      <div class="row-between" style="font-size:0.69rem;font-weight:800;margin-bottom:10px;background:rgba(74,4,4,0.08);padding:7px 10px;border-radius:10px">
        <span>Savings: ${groupSum('savings')}%</span>
        <span>Spendings: ${groupSum('spendings')}%</span>
        <span>Investments: ${groupSum('investments')}%</span>
      </div>

      ${!editable ? `<div class="privacy-banner"><span>🔒 Read-only preview. Switch to CR · L3 to edit Kosha Split.</span><span class="tag-badge tag-lock">Locked</span></div>` : ''}

      <div id="ksBucketsList">
        ${ks.buckets.map((b) => {
          const allocAmt = Math.round((ks.monthlyIncome * b.pct) / 100);
          const actual = getBucketActual(b.key);
          const pctUsed = allocAmt > 0 ? Math.min(100, Math.round((actual / allocAmt) * 100)) : 0;
          const over = b.key === 'play' && actual > allocAmt;
          return `
            <div class="split-row">
              <div class="split-row-top">
                <div style="min-width:0">
                  <div class="split-row-name">${escapeHtml(b.label)}</div>
                  <div class="split-row-sub">${escapeHtml(b.note)}</div>
                </div>
                <div class="split-row-right">
                  <div class="row-gap" style="justify-content:flex-end">
                    <input class="split-pct-input num" type="number" min="0" max="100" step="1" data-bucket-pct="${b.key}" value="${b.pct}" ${editable ? '' : 'disabled'} />
                    <span style="font-size:0.76rem;font-weight:900">%</span>
                  </div>
                  <div class="num" data-bucket-amt="${b.key}" style="font-size:0.74rem;font-weight:900;color:var(--maroon-deep);margin-top:2px">${fmtINR(allocAmt)}/mo</div>
                </div>
              </div>
              <div class="progress-track" style="height:6px;margin-top:4px">
                <div class="progress-fill ${over ? 'red' : b.group === 'investments' ? 'green' : 'gold'}" style="width:${pctUsed}%"></div>
              </div>
              <div class="row-between" style="font-size:0.65rem;font-weight:700;color:var(--maroon-muted);margin-top:3px">
                <span>Logged this mo: ${fmtINR(actual)}${over ? ' (Over cap!)' : ''}</span>
                ${b.key === 'golden_pot' ? `<span data-golden-unlock style="color:var(--maroon-deep)">12-mo unlock: ${fmtINR(goldenUnlock)}</span>` : `<span>${b.group}</span>`}
              </div>
            </div>
          `;
        }).join('')}
      </div>

      ${editable ? `
        <button class="btn btn-maroon btn-block mt-10" id="saveKoshaBtn" type="button">Save Kosha Split</button>
        <button class="btn btn-outline btn-sm btn-block mt-6" id="resetKoshaDefaultBtn" type="button">Reset to Default 100% Split</button>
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
            const unlockEl = row.querySelector('[data-golden-unlock]');
            if (unlockEl) unlockEl.textContent = '12-mo unlock: ' + fmtINR(Math.round((inc * pct) / 100) * 12);
          }
        });
        const totEl = document.getElementById('ksTotalPct');
        totEl.textContent = sum + '%';
        totEl.style.color = sum === 100 ? 'var(--need-green)' : 'var(--want-red)';
        saveBtn.disabled = sum !== 100 || inc <= 0;
      };
      document.getElementById('ksIncomeInput').addEventListener('input', recalc);
      body.querySelectorAll('[data-bucket-pct]').forEach((inp) => inp.addEventListener('input', recalc));

      saveBtn.addEventListener('click', () => {
        const inc = Math.round(Number(document.getElementById('ksIncomeInput').value) || 100000);
        let sum = 0;
        body.querySelectorAll('[data-bucket-pct]').forEach((inp) => sum += Number(inp.value) || 0);
        if (sum !== 100) { showToast('Split must equal 100%.', 'error'); return; }
        ks.monthlyIncome = inc;
        body.querySelectorAll('[data-bucket-pct]').forEach((inp) => {
          const b = ks.buckets.find((x) => x.key === inp.dataset.bucketPct);
          if (b) b.pct = Math.max(0, Number(inp.value) || 0);
        });
        logAudit('Kosha Split Updated', `Monthly income ${fmtINR(inc)}, Golden Pot unlock ${fmtINR(getGoldenPotTarget())}`);
        saveState();
        updateChrome();
        renderKoshaDrawer();
        renderActiveTab();
        showToast('Kosha Split saved!', 'success');
      });

      document.getElementById('resetKoshaDefaultBtn').addEventListener('click', () => {
        const seed = createSeedState().koshaSplit;
        state.koshaSplit = seed;
        logAudit('Kosha Split Reset', 'Restored default 7/10/24/7/5/11/26/10 split');
        saveState();
        updateChrome();
        renderKoshaDrawer();
        renderActiveTab();
        showToast('Restored default 100% Kosha Split!', 'success');
      });
    }
  }

  /* =====================================================================
     ROLE SWITCHER MODAL (Authority Hierarchy L3 / L2 / L1)
     ===================================================================== */
  function openRoleModal() {
    openModal('Authority Hierarchy', `
      <p class="text-muted" style="margin-top:0">Switch active role to preview Kakshagram permission levels across all 5 tabs:</p>
      ${Object.values(ROLES).map((r) => `
        <button class="thread-card" data-switch-role="${r.id}" type="button" style="${state.activeRole === r.id ? 'border:2px solid var(--maroon-deep);background:#FFF099' : ''}">
          <div class="thread-avatar" style="font-size:0.9rem;font-weight:900">${r.id}</div>
          <div class="thread-body">
            <div class="thread-title">${escapeHtml(r.title)}</div>
            <div style="font-size:0.72rem;color:var(--maroon-muted);margin-top:2px;line-height:1.3">${escapeHtml(r.desc)}</div>
          </div>
        </button>
      `).join('')}
    `);
    document.querySelectorAll('[data-switch-role]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeRole = btn.dataset.switchRole;
        saveState();
        updateChrome();
        renderActiveTab();
        closeModal();
        showToast(`Active role: ${getCurrentRole().title} (${getCurrentRole().label})`, 'success');
      });
    });
  }

  /* =====================================================================
     SETTINGS & GOOGLE SHEETS / DRIVE SYNC MODAL
     ===================================================================== */
  function buildSyncPayload() {
    const payload = {
      app: 'Kurrency',
      ecosystem: 'Kakshagram',
      exportedAt: new Date().toISOString(),
      koshaSplit: state.koshaSplit,
      assets: state.assets,
      spaces: state.spaces,
      transactions: state.transactions.map(({ imageData, ...rest }) => rest),
      ious: state.ious,
      auditLog: state.auditLog
    };
    if (state.sync.includeImages) {
      payload.receiptFiles = state.transactions
        .filter((t) => t.imageData)
        .map((t) => ({ filename: `Kurrency_${t.date}_${t.utr}.jpg`, dataUrl: t.imageData }));
    }
    return payload;
  }

  function openSettingsModal() {
    const sync = state.sync;
    const auditAllowed = canViewAudit();

    openModal('Settings & Google Sheets Sync', `
      <div class="card" style="background:#FFFDF0">
        <div class="section-heading" style="margin-top:0">
          <h3>Google Sheets + Drive Webhook</h3>
          <span class="meta">${sync.lastSyncedAt ? 'Synced' : 'Offline Mode'}</span>
        </div>
        <div class="field">
          <label>Google Apps Script Web App URL</label>
          <input class="input" type="url" id="webhookUrlInput" placeholder="https://script.google.com/macros/s/.../exec" value="${escapeHtml(sync.webhookUrl)}" />
        </div>
        <label style="display:flex;align-items:center;gap:7px;font-size:0.74rem;font-weight:700;margin-bottom:8px;cursor:pointer">
          <input type="checkbox" id="syncImagesChk" ${sync.includeImages ? 'checked' : ''} />
          Include receipt thumbnails for Google Drive backup
        </label>
        <div class="action-row">
          <button class="btn btn-maroon btn-sm" id="syncNowBtn" type="button">☁️ Sync Now</button>
          <button class="btn btn-outline btn-sm" id="saveWebhookBtn" type="button">Save URL</button>
        </div>
        <div class="text-muted mt-6" id="syncStatusText" style="font-size:0.7rem">
          Status: <strong>${escapeHtml(sync.lastStatus)}</strong>${sync.lastSyncedAt ? ` (${escapeHtml(sync.lastSyncedAt)})` : ''}
        </div>
      </div>

      <div class="card" style="background:#FFFDF0">
        <div class="section-heading" style="margin-top:0"><h3>Local Backup & Export</h3><span class="meta">Offline PWA</span></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px">
          <button class="btn btn-gold btn-sm" id="exportJsonBtn" type="button">⬇ Export JSON</button>
          <button class="btn btn-gold btn-sm" id="exportCsvBtn" type="button">⬇ Export CSV</button>
          <label class="btn btn-outline btn-sm" style="cursor:pointer">⬆ Import JSON<input type="file" id="importJsonInput" accept=".json" hidden /></label>
          <button class="btn btn-danger btn-sm" id="resetDemoBtn" type="button">↺ Reset Demo</button>
        </div>
      </div>

      <div class="card" style="background:#FFFDF0">
        <div class="row-between" style="margin-bottom:6px">
          <h3 style="margin:0;font-size:0.86rem;color:var(--maroon-deep)">Apps Script Snippet (Code.gs)</h3>
          <button class="btn btn-outline btn-sm" id="copyGasBtn" type="button">Copy</button>
        </div>
        <pre class="code-box">${escapeHtml(APPS_SCRIPT_SNIPPET)}</pre>
      </div>

      <div class="card" style="background:#FFFDF0">
        <div class="section-heading" style="margin-top:0">
          <h3>Audit Log</h3>
          <span class="meta">${auditAllowed ? `${state.auditLog.length} events` : 'CR Only'}</span>
        </div>
        ${auditAllowed ? `
          <div style="max-height:170px;overflow-y:auto">
            ${state.auditLog.slice(0, 20).map((a) => `
              <div class="audit-item">
                <strong>${escapeHtml(a.action)}</strong> · <span style="opacity:0.75">${escapeHtml(a.actor)} (${escapeHtml(a.role)}) · ${escapeHtml(a.ts)}</span>
                <div>${escapeHtml(a.detail)}</div>
              </div>
            `).join('')}
          </div>
        ` : `<div class="privacy-banner mb-0"><span>🔒 Audit Log is restricted to Chief Registrar (CR · L3).</span><span class="tag-badge tag-lock">Locked</span></div>`}
      </div>
    `);

    document.getElementById('saveWebhookBtn').addEventListener('click', () => {
      state.sync.webhookUrl = document.getElementById('webhookUrlInput').value.trim();
      state.sync.includeImages = document.getElementById('syncImagesChk').checked;
      saveState();
      showToast('Webhook settings saved!', 'success');
    });

    document.getElementById('syncNowBtn').addEventListener('click', async () => {
      const url = document.getElementById('webhookUrlInput').value.trim();
      state.sync.webhookUrl = url;
      state.sync.includeImages = document.getElementById('syncImagesChk').checked;
      const statusEl = document.getElementById('syncStatusText');
      if (!url) {
        showToast('Paste your Google Apps Script /exec URL first.', 'error');
        return;
      }
      statusEl.innerHTML = 'Status: <strong>Syncing to Google Sheets...</strong>';
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(buildSyncPayload())
        });
        const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
        state.sync.lastSyncedAt = nowStr;
        state.sync.lastStatus = res.ok ? 'Synced cleanly' : `HTTP ${res.status} (check deployment access)`;
        logAudit('Sheets Sync', `Webhook POST → ${state.sync.lastStatus}`);
        saveState();
        statusEl.innerHTML = `Status: <strong>${escapeHtml(state.sync.lastStatus)}</strong> (${nowStr})`;
        showToast('Sync request sent to Google Sheets!', 'success');
      } catch (err) {
        state.sync.lastStatus = 'Offline / CORS blocked (data safe in localStorage)';
        saveState();
        statusEl.innerHTML = `Status: <strong>${escapeHtml(state.sync.lastStatus)}</strong>`;
        showToast('Could not reach webhook — offline data stays safe.', 'error');
      }
    });

    document.getElementById('exportJsonBtn').addEventListener('click', () => {
      downloadFile(`kurrency-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(buildSyncPayload(), null, 2), 'application/json');
      showToast('JSON backup exported!', 'success');
    });

    document.getElementById('exportCsvBtn').addEventListener('click', () => {
      const headers = ['Date', 'Merchant', 'Amount', 'Type', 'Category', 'Hotspot', 'Space', 'PaidBy', 'Bank', 'UTR', 'Status', 'Vault'];
      const rows = state.transactions.map((t) => [
        t.date, t.merchant, t.amount, t.type, t.category, t.hotspot, getSpace(t.spaceId).name, t.paidBy, t.bank, t.utr, t.status, t.vaultTag || ''
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
      downloadFile(`kurrency-transactions-${new Date().toISOString().slice(0, 10)}.csv`, [headers.join(','), ...rows].join('\n'), 'text/csv');
      showToast('CSV exported for Google Sheets!', 'success');
    });

    document.getElementById('importJsonInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const data = JSON.parse(r.result);
          if (data.transactions) state.transactions = data.transactions;
          if (data.ious) state.ious = data.ious;
          if (data.spaces) state.spaces = data.spaces;
          if (data.koshaSplit) state.koshaSplit = data.koshaSplit;
          if (data.assets) state.assets = data.assets;
          saveState();
          updateChrome();
          renderActiveTab();
          closeModal();
          showToast('Backup imported successfully!', 'success');
        } catch (err) {
          showToast('Invalid JSON backup file.', 'error');
        }
      };
      r.readAsText(file);
    });

    document.getElementById('copyGasBtn').addEventListener('click', () => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(APPS_SCRIPT_SNIPPET).catch(() => {});
      }
      showToast('Apps Script snippet copied!', 'success');
    });

    document.getElementById('resetDemoBtn').addEventListener('click', () => {
      if (!confirm('Reset Kurrency to fresh demo data? Any local edits will be replaced.')) return;
      state = createSeedState();
      saveState();
      updateChrome();
      renderActiveTab();
      closeModal();
      showToast('Demo data restored.', 'success');
    });
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 200);
  }

  /* ---------- Service Worker Registration ---------- */
  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  /* ---------- Bootstrap ---------- */
  function init() {
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    document.getElementById('roleBadgeBtn').addEventListener('click', openRoleModal);
    document.getElementById('koshaDrawerBtn').addEventListener('click', openKoshaDrawer);
    document.getElementById('closeKoshaDrawer').addEventListener('click', closeKoshaDrawer);
    document.getElementById('koshaBackdrop').addEventListener('click', closeKoshaDrawer);
    document.getElementById('settingsBtn').addEventListener('click', openSettingsModal);
    document.getElementById('closeModalBtn').addEventListener('click', closeModal);
    document.getElementById('modalBackdrop').addEventListener('click', closeModal);

    updateChrome();
    renderActiveTab();
    registerServiceWorker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
