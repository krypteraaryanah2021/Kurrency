/* =====================================================================
   KURRENCY — Exact 5-Tab Snapchat-Style Expense Tracker PWA
   Tabs: Map · Kurrency (Chats) · Camera (or Admin in L3) · Stories · Spotlight
   Auth: Supabase Google OAuth (prompt: select_account) + Strict CR Gate
   OCR: Dedicated ocr-scanner.js (Tesseract.js v5, grayscale 1.45)
   ===================================================================== */

(function () {
  'use strict';

  const CONFIG = window.KURRENCY_CONFIG || {
    SUPABASE_URL: 'https://obscurgmbcejswwsqcyj.supabase.co',
    SUPABASE_ANON_KEY: 'PASTE_YOUR_PUBLISHABLE_KEY_HERE',
    REDIRECT_URL: 'https://krypteraaryanah2021.github.io/Kurrency/',
    RECEIPTS_BUCKET: 'receipts'
  };

  const RAW_KEY = String(CONFIG.SUPABASE_ANON_KEY || '').trim();
  const IS_SUPABASE_CONFIGURED = Boolean(
    CONFIG.SUPABASE_URL &&
    RAW_KEY &&
    !RAW_KEY.includes('PASTE_YOUR_')
  );

  const LOCAL_STORE_KEY = 'kurrency_v10_state';
  const DEMO_PINS = { koshpal: '2222', koshanayak: '3333' };
  const PAYMENT_MODES = ['UPI', 'Bank Transfer', 'Credit Card', 'Debit Card', 'Cash'];
  const VAULT_FOLDERS = ['Warranty', 'Tax', 'Society Proof', 'Medical', 'Personal Memory'];
  const RINA_STATUSES = [
    { value: 'none', label: 'None' },
    { value: 'owed', label: 'Rina (ऋण) Owed' },
    { value: 'pending', label: 'Rina (ऋण) Pending' },
    { value: 'settled', label: 'Rina (ऋण) Settled' }
  ];

  const ROLE_INFO = {
    sadasya: { level: 1, title: 'Sadasya', badge: 'S', desc: 'Scan/upload receipts, submit bills to Chats, post Stories & view Spotlight.' },
    koshpal: { level: 2, title: 'Koshpal', badge: 'KP', desc: 'Level 2 (PIN-gated). Review and approve/reject submitted bills.' },
    koshanayak: { level: 3, title: 'Koshanayak', badge: 'CR', desc: 'Level 3 Pure Editor Mode (PIN-gated). Hides Camera/OCR, manages Year Switch, Categories, Approvals & Exclusive Delete.' }
  };

  const TAB_META = {
    map: { title: 'Map', theme: 'theme-dark', color: '#0B0E14' },
    chats: { title: 'Kurrency', theme: 'theme-light', color: '#FFFFFF' },
    camera: { title: '', theme: 'theme-dark', color: '#000000' },
    stories: { title: 'Stories', theme: 'theme-light', color: '#FFFFFF' },
    spotlight: { title: '', theme: 'theme-dark', color: '#000000' },
    admin: { title: 'Koshanayak', theme: 'theme-light', color: '#FFFFFF' }
  };

  /* Crisp inline SVG for the yellow K-ghost login emblem (NO "2027" bar) */
  const K_GHOST_SVG = `
    <svg class="auth-ghost-svg" viewBox="0 0 160 160" aria-label="Kurrency Logo">
      <path d="M80 22 C46 22 41 51 41 70 C41 80 29 86 27 96 C25 104 38 109 40 117 C40 128 54 136 64 130 C72 123 88 123 96 130 C106 136 120 128 120 117 C122 109 135 104 133 96 C131 86 119 80 119 70 C119 51 114 22 80 22 Z"
            fill="#FFFFFF" stroke="#000000" stroke-width="8.5" stroke-linejoin="round" />
      <text x="80" y="96" text-anchor="middle" font-family="Inter, Segoe UI, system-ui, sans-serif" font-size="56" font-weight="900" fill="#000000">K</text>
    </svg>
  `;

  /* ---------- Runtime State ---------- */
  let sb = null;
  let realtimeChannel = null;
  let pendingChannel = null;

  const app = {
    mode: 'auth', // 'auth' | 'pending' | 'supabase' | 'demo'
    user: null,
    profile: null,
    activeMode: 'sadasya',
    activeTab: 'chats',
    activeYear: 2026,
    availableYears: [2026, 2027],
    mapFilter: 'top', // 'past' | 'top' | 'recent'
    chatSearch: '',
    selectedChatRoom: null,
    cameraPromptAccepted: false,
    stream: null,
    facingMode: 'environment',
    ocrStatus: '',
    ocrProgress: 0,
    ocrError: '',
    ocrFoundSummary: '',
    categories: [],
    profiles: [],
    chatRooms: [],
    expenses: [],
    stories: [],
    draft: createEmptyDraft()
  };

  function createEmptyDraft() {
    return {
      title: '',
      amount: '',
      expense_date: new Date().toISOString().slice(0, 10),
      category: '',
      paid_by_name: '',
      payment_mode: 'UPI',
      notes: '',
      rina_status: 'none',
      rina_ref: '',
      receipt_data_url: '',
      receipt_blob: null,
      split_members: [],
      chat_room_id: 'personal'
    };
  }

  function createDefaultCategories() {
    return [
      { id: 1, name: 'Groceries', icon: '🧺', color: '#2ED573', is_active: true },
      { id: 2, name: 'Food & Dining', icon: '🍽️', color: '#F23C57', is_active: true },
      { id: 3, name: 'Utilities & Bills', icon: '⚡', color: '#0FADFF', is_active: true },
      { id: 4, name: 'Transport & Fuel', icon: '🛵', color: '#9B51E0', is_active: true },
      { id: 5, name: 'Medical', icon: '🏥', color: '#0FADFF', is_active: true },
      { id: 6, name: 'Education', icon: '📚', color: '#9B51E0', is_active: true },
      { id: 7, name: 'Home & Society', icon: '🏠', color: '#2ED573', is_active: true },
      { id: 8, name: 'Other', icon: '🧾', color: '#656E78', is_active: true }
    ];
  }

  function createLocalDemoState() {
    const today = new Date().toISOString().slice(0, 10);
    return {
      active_year: 2026,
      available_years: [2026, 2027],
      categories: createDefaultCategories(),
      profiles: [
        { id: 'demo-cr', full_name: 'CR (Aaryan)', email: 'krypteraaryanah2021@gmail.com', role: 'koshanayak', approval_status: 'approved', avatar_url: '' },
        { id: 'demo-ananya', full_name: 'Ananya', email: 'ananya@kurrency.demo', role: 'koshpal', approval_status: 'approved', avatar_url: '' },
        { id: 'demo-rohan', full_name: 'Rohan', email: 'rohan@kurrency.demo', role: 'sadasya', approval_status: 'approved', avatar_url: '' },
        { id: 'demo-meera', full_name: 'Meera', email: 'meera@kurrency.demo', role: 'sadasya', approval_status: 'pending', avatar_url: '' }
      ],
      chat_rooms: [
        { id: 'personal', name: 'Personal Chat', room_type: 'personal', members: ['CR (Aaryan)'] }
      ],
      expenses: [
        {
          id: 101, year: 2026, chat_room_id: 'personal', title: 'Sahyadri Fresh Market', amount: 1840,
          expense_date: today, category: 'Groceries', paid_by: 'demo-cr', paid_by_name: 'CR (Aaryan)',
          payment_mode: 'UPI', notes: 'Weekly vegetables & staples', rina_status: 'none', rina_ref: '',
          receipt_url: '', vault_folder: 'Personal Memory', comments: [{ author: 'CR (Aaryan)', text: 'Verified bill.', ts: today }],
          split_members: [], status: 'approved', created_at: new Date(Date.now() - 3600000 * 5).toISOString()
        },
        {
          id: 102, year: 2026, chat_room_id: 'personal', title: 'Mahavitaran Electricity', amount: 2420,
          expense_date: today, category: 'Utilities & Bills', paid_by: 'demo-ananya', paid_by_name: 'Ananya',
          payment_mode: 'Bank Transfer', notes: 'December electricity bill', rina_status: 'owed', rina_ref: 'Split',
          receipt_url: '', vault_folder: 'Society Proof', comments: [],
          split_members: [{ name: 'Ananya', amount: 1210 }, { name: 'Rohan', amount: 1210 }],
          status: 'pending', created_at: new Date(Date.now() - 3600000 * 2).toISOString()
        },
        {
          id: 103, year: 2026, chat_room_id: 'personal', title: 'Sahyadri Fresh Market', amount: 680,
          expense_date: today, category: 'Groceries', paid_by: 'demo-rohan', paid_by_name: 'Rohan',
          payment_mode: 'UPI', notes: 'Fruits & milk', rina_status: 'none', rina_ref: '',
          receipt_url: '', vault_folder: '', comments: [],
          split_members: [], status: 'approved', created_at: new Date(Date.now() - 1800000).toISOString()
        }
      ],
      daily_stories: [
        { id: 301, year: 2026, story_date: today, user_id: 'demo-cr', user_name: 'CR (Aaryan)', story_type: 'daily_spend', amount: 1840, caption: 'Groceries run', color: '#0FADFF' },
        { id: 302, year: 2026, story_date: today, user_id: 'demo-ananya', user_name: 'Ananya', story_type: 'bonus', amount: 500, caption: 'Electricity bill cashback', color: '#2ED573' }
      ]
    };
  }

  function loadLocalDemo() {
    try {
      const raw = localStorage.getItem(LOCAL_STORE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && Array.isArray(p.categories)) return p;
      }
    } catch (e) {}
    return createLocalDemoState();
  }

  function persistLocalDemo() {
    if (app.mode !== 'demo') return;
    try {
      localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify({
        active_year: app.activeYear,
        available_years: app.availableYears,
        categories: app.categories,
        profiles: app.profiles,
        chat_rooms: app.chatRooms,
        expenses: app.expenses,
        daily_stories: app.stories
      }));
    } catch (e) {
      showToast('Storage almost full', 'error');
    }
  }

  /* ---------- Helpers ---------- */
  function fmtINR(n) { return '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN'); }
  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function todayIso() { return new Date().toISOString().slice(0, 10); }
  function isKoshanayak() { return app.activeMode === 'koshanayak'; }
  function isKoshpalOrAbove() { return app.activeMode === 'koshpal' || app.activeMode === 'koshanayak'; }
  function currentUserName() { return (app.profile && app.profile.full_name) || 'Member'; }
  function currentUserId() { return (app.user && app.user.id) || 'demo-cr'; }

  function ensurePersonalChatRoom() {
    if (!app.chatRooms.some((r) => r.id === 'personal')) {
      app.chatRooms.unshift({ id: 'personal', name: 'Personal Chat', room_type: 'personal', members: [currentUserName()] });
    }
  }

  function yearExpenses() { return app.expenses.filter((e) => Number(e.year) === Number(app.activeYear)); }
  function yearStories() { return app.stories.filter((s) => Number(s.year) === Number(app.activeYear)); }

  function showToast(msg, type) {
    const c = document.getElementById('toastContainer');
    if (!c) return;
    const text = String(msg || '');
    // Prevent duplicate stacked banners/toasts with the same message
    const existing = Array.from(c.querySelectorAll('.toast')).find((t) => t.textContent === text);
    if (existing) {
      if (existing._hideTimer) clearTimeout(existing._hideTimer);
      existing._hideTimer = setTimeout(() => existing.remove(), 2700);
      return;
    }
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.textContent = text;
    c.appendChild(el);
    el._hideTimer = setTimeout(() => el.remove(), 2700);
  }

  function openModal(title, html) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = html;
    document.getElementById('modalBackdrop').hidden = false;
    document.getElementById('modalSheet').hidden = false;
  }
  function closeModal() {
    document.getElementById('modalSheet').hidden = true;
    document.getElementById('modalBackdrop').hidden = true;
  }
  function openLightbox(url) {
    if (!url) return;
    document.getElementById('lightboxImg').src = url;
    document.getElementById('lightboxOverlay').hidden = false;
  }

  /* ---------- Supabase Init, Google Account Chooser & Strict CR Gate ---------- */
  function initSupabaseClient() {
    if (!IS_SUPABASE_CONFIGURED || !window.supabase || !window.supabase.createClient) return null;
    return window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
  }

  function hideGates() {
    document.getElementById('authGate').hidden = true;
    document.getElementById('pendingGate').hidden = true;
  }

  function showAuthGate(message) {
    stopLiveCamera();
    app.mode = 'auth';
    document.getElementById('pendingGate').hidden = true;
    document.getElementById('themeColorMeta').setAttribute('content', '#FFFC00');
    const g = document.getElementById('authGate');
    g.className = 'auth-gate login-yellow';
    g.hidden = false;
    g.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;gap:12px">
        ${K_GHOST_SVG}
        <h1 style="margin:0;font-size:1.95rem;font-weight:900;letter-spacing:-0.03em;color:#000">Kurrency</h1>
      </div>

      <div style="width:100%">
        <button class="auth-google-btn-white" id="googleSignInBtn" type="button">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path fill="#4285F4" d="M23.49 12.27c0-.8-.07-1.6-.22-2.36H12v4.47h6.45c-.28 1.48-1.12 2.73-2.39 3.57v2.96h3.87c2.26-2.08 3.56-5.15 3.56-8.64z"/>
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-2.96c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.07C3.25 21.3 7.31 24 12 24z"/>
            <path fill="#FBBC05" d="M5.28 14.34A7.2 7.2 0 0 1 4.9 12c0-.81.14-1.6.38-2.34V6.59H1.28A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.28 5.41l4-3.07z"/>
            <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.7 1.28 6.59l4 3.07C6.23 6.86 8.88 4.75 12 4.75z"/>
          </svg>
          <span>Continue with Google</span>
        </button>

        ${!IS_SUPABASE_CONFIGURED ? `
          <div style="margin-top:12px">
            <button class="auth-demo-subtle" id="enterDemoBtn" type="button">Preview Local Sandbox (Supabase key pending)</button>
          </div>
        ` : ''}
        ${message ? `<p style="margin:12px auto 0;max-width:290px;font-size:0.78rem;font-weight:700;color:#B91C1C">${escapeHtml(message)}</p>` : ''}
      </div>
    `;

    document.getElementById('googleSignInBtn').addEventListener('click', () => {
      if (!IS_SUPABASE_CONFIGURED) {
        showToast('Paste your Supabase Publishable Key in config.js first', 'error');
        return;
      }
      if (!sb) {
        showToast('Supabase SDK failed to load. Check internet connection and refresh.', 'error');
        return;
      }
      signInWithGoogle();
    });
    const demoBtn = document.getElementById('enterDemoBtn');
    if (demoBtn) demoBtn.addEventListener('click', enterDemoMode);
  }

  async function signInWithGoogle() {
    if (!sb) return;
    // Always open native Google account chooser ("Choose an account to continue to Kurrency")
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: {
        queryParams: { prompt: 'select_account' },
        redirectTo: window.location.origin + '/Kurrency/'
      }
    });
    if (error) showToast(error.message, 'error');
  }

  /* STRICT CR APPROVAL GATE */
  function showPendingGate() {
    stopLiveCamera();
    app.mode = 'pending';
    document.getElementById('authGate').hidden = true;
    document.getElementById('themeColorMeta').setAttribute('content', '#FFFFFF');
    const g = document.getElementById('pendingGate');
    g.className = 'auth-gate';
    g.hidden = false;
    const rejected = app.profile && app.profile.approval_status === 'rejected';
    g.innerHTML = `
      <div class="auth-logo-wrap">
        <div style="font-size:3rem">${rejected ? '⛔' : '⏳'}</div>
        <h1 class="auth-title" style="font-size:1.55rem">${rejected ? 'Access Denied' : "Waiting for CR's Approval"}</h1>
        <p class="auth-sub">
          ${rejected
            ? 'Your access request was declined by CR (Koshanayak).'
            : `Signed in as <strong>${escapeHtml(app.profile ? app.profile.email : '')}</strong>. You cannot enter Kurrency until CR (Koshanayak) approves your account.`
          }
        </p>
      </div>
      <div class="auth-actions">
        <button class="btn btn-yellow btn-block" id="checkApprovalBtn" type="button">Check Status</button>
        <button class="btn btn-ghost btn-block" id="pendingSignOutBtn" type="button">Sign Out</button>
      </div>
    `;
    document.getElementById('checkApprovalBtn').addEventListener('click', handleSupabaseSession);
    document.getElementById('pendingSignOutBtn').addEventListener('click', signOut);

    if (sb && app.user && !pendingChannel) {
      pendingChannel = sb.channel('cr-gate-' + app.user.id)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${app.user.id}` }, () => {
          handleSupabaseSession();
        })
        .subscribe();
    }
  }

  function enterDemoMode() {
    const d = loadLocalDemo();
    app.mode = 'demo';
    app.user = { id: 'demo-cr', email: 'krypteraaryanah2021@gmail.com' };
    app.profile = { id: 'demo-cr', full_name: 'CR (Aaryan)', email: 'krypteraaryanah2021@gmail.com', role: 'sadasya', active_mode: 'sadasya', approval_status: 'approved', avatar_url: '' };
    app.activeMode = 'sadasya';
    app.activeYear = Number(d.active_year) || 2026;
    app.availableYears = d.available_years || [2026, 2027];
    app.categories = d.categories || createDefaultCategories();
    app.profiles = d.profiles || [];
    app.chatRooms = d.chat_rooms || [];
    app.expenses = d.expenses || [];
    app.stories = d.daily_stories || [];
    ensurePersonalChatRoom();
    app.activeTab = 'chats';
    hideGates();
    updateChrome();
    renderActiveTab();
  }

  async function handleSupabaseSession() {
    if (!sb) return showAuthGate();
    const { data: { session }, error } = await sb.auth.getSession();
    if (error || !session || !session.user) return showAuthGate();

    app.user = session.user;
    const { data: profile, error: pErr } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    if (pErr || !profile) {
      return showAuthGate('Profile not found. Run ./supabase/schema.sql in Supabase SQL Editor.');
    }
    app.profile = profile;
    if (profile.approval_status !== 'approved') return showPendingGate();

    if (pendingChannel) { sb.removeChannel(pendingChannel); pendingChannel = null; }
    app.mode = 'supabase';
    app.activeMode = profile.active_mode || 'sadasya';
    // Always land on Chats with all 5 bottom icons visible (Map · Chat · Camera · Stories · Spotlight)
    app.activeTab = 'chats';
    hideGates();
    await fetchAllSupabaseData();
    subscribeRealtime();
    updateChrome();
    renderActiveTab();
  }

  async function fetchAllSupabaseData() {
    if (!sb || app.mode !== 'supabase') return;
    const [settingsRes, catRes, profRes, expRes, storyRes, roomRes] = await Promise.all([
      sb.from('app_settings').select('key,value'),
      sb.from('categories').select('*').order('sort_order', { ascending: true }),
      sb.from('profiles').select('id,email,full_name,avatar_url,role,active_mode,approval_status,created_at').order('created_at', { ascending: true }),
      sb.from('expenses').select('*').order('created_at', { ascending: false }),
      sb.from('daily_stories').select('*').order('created_at', { ascending: false }),
      sb.from('chat_rooms').select('*').order('created_at', { ascending: true })
    ]);

    if (settingsRes.data) {
      const y = settingsRes.data.find((s) => s.key === 'active_year');
      if (y) app.activeYear = Number(y.value) || 2026;
      const yrs = settingsRes.data.find((s) => s.key === 'available_years');
      if (yrs) { try { app.availableYears = JSON.parse(yrs.value); } catch (e) {} }
    }
    if (catRes.data) app.categories = catRes.data;
    if (profRes.data) {
      app.profiles = profRes.data;
      const me = profRes.data.find((p) => p.id === app.user.id);
      if (me) { app.profile = me; app.activeMode = me.active_mode || 'sadasya'; }
    }
    if (expRes.data) app.expenses = expRes.data;
    if (storyRes.data) app.stories = storyRes.data;
    if (roomRes.data && !roomRes.error) app.chatRooms = roomRes.data;
    ensurePersonalChatRoom();
  }

  function subscribeRealtime() {
    if (!sb || realtimeChannel) return;
    realtimeChannel = sb.channel('kurrency-live-v10')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, reloadAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_stories' }, reloadAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, reloadAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, reloadAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, reloadAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_rooms' }, reloadAll)
      .subscribe();
  }

  let reloadTimer = null;
  function reloadAll() {
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(async () => {
      await fetchAllSupabaseData();
      updateChrome();
      renderActiveTab();
    }, 180);
  }

  async function signOut() {
    stopLiveCamera();
    if (realtimeChannel && sb) { sb.removeChannel(realtimeChannel); realtimeChannel = null; }
    if (pendingChannel && sb) { sb.removeChannel(pendingChannel); pendingChannel = null; }
    if (sb && app.mode === 'supabase') await sb.auth.signOut();
    app.user = null;
    app.profile = null;
    app.activeMode = 'sadasya';
    app.selectedChatRoom = null;
    closeModal();
    showAuthGate();
  }

  /* ---------- Chrome & Clean Per-Tab Top Bar ---------- */
  function updateChrome() {
    const kn = isKoshanayak();
    // Always keep exact 5 bottom icons visible: Map · Chat · Camera · Stories · Spotlight
    // (In Koshanayak pure editor mode, camera/OCR/bill-entry actions stay hidden inside the view.)
    const navCam = document.getElementById('navCameraTab');
    if (navCam) navCam.hidden = false;

    const meta = TAB_META[app.activeTab] || TAB_META.chats;
    const shell = document.getElementById('appShell');
    shell.className = 'app-shell ' + meta.theme;
    document.getElementById('headerTitle').textContent = meta.title;
    document.getElementById('themeColorMeta').setAttribute('content', meta.color);

    // Header right buttons per strict spec:
    // - Camera & Spotlight: ONLY profile avatar (zero search/settings/add-people icons!)
    // - Kurrency (Chats): Three dots (...) menu ONLY!
    // - Map / Stories / Admin: Settings gear!
    const isChat = app.activeTab === 'chats';
    const isCleanDark = app.activeTab === 'camera' || app.activeTab === 'spotlight';
    document.getElementById('chatMenuBtn').hidden = !isChat || Boolean(app.selectedChatRoom);
    document.getElementById('settingsBtn').hidden = isCleanDark || isChat;

    const role = ROLE_INFO[app.activeMode] || ROLE_INFO.sadasya;
    const avatarEl = document.getElementById('headerAvatarText');
    if (app.profile && app.profile.avatar_url) {
      avatarEl.innerHTML = `<img src="${escapeHtml(app.profile.avatar_url)}" alt="" />`;
    } else {
      avatarEl.textContent = role.badge;
    }
    document.getElementById('headerAvatarDot').className = 'avatar-dot ' + app.activeMode;

    const pendingBills = yearExpenses().filter((e) => e.status === 'pending').length;
    const chatsBadge = document.getElementById('chatsBadge');
    chatsBadge.textContent = pendingBills;
    chatsBadge.hidden = pendingBills === 0;

    document.querySelectorAll('.nav-tab').forEach((b) => {
      const isActive = b.dataset.tab === app.activeTab || (app.activeTab === 'admin' && b.dataset.tab === 'camera');
      b.classList.toggle('active', isActive);
    });
    document.querySelectorAll('.tab-view').forEach((s) => s.classList.toggle('active', s.id === 'tab-' + app.activeTab));
  }

  function switchTab(tabId) {
    if (tabId !== 'camera') stopLiveCamera();
    if (tabId !== 'chats') app.selectedChatRoom = null;
    // In Koshanayak pure editor mode, camera slot opens Admin panel (zero camera/OCR/bill-entry!)
    if (isKoshanayak() && tabId === 'camera') {
      app.activeTab = 'admin';
      updateChrome();
      renderAdminTab();
      return;
    }
    app.activeTab = tabId;
    updateChrome();
    renderActiveTab();
  }

  function renderActiveTab() {
    switch (app.activeTab) {
      case 'map': renderMapTab(); break;
      case 'chats': renderChatsTab(); break;
      case 'camera': renderCameraTab(); break;
      case 'stories': renderStoriesTab(); break;
      case 'spotlight': renderSpotlightTab(); break;
      case 'admin': renderAdminTab(); break;
    }
  }

  /* =====================================================================
     TAB 1 — MAP (Dark Spending Heatmap: Past Bills · Top Spent · Recent Spends)
     ===================================================================== */
  function renderMapTab() {
    const el = document.getElementById('tab-map');
    const exps = yearExpenses().filter((e) => e.status !== 'rejected');

    // Group by merchant to render Merchant + total ₹ on dark heatmap pins
    const byMerchant = {};
    exps.forEach((e) => {
      const k = String(e.title || 'Merchant').trim();
      if (!byMerchant[k]) byMerchant[k] = { merchant: k, total: 0, count: 0, latest: e.created_at || e.expense_date, category: e.category };
      byMerchant[k].total += Number(e.amount || 0);
      byMerchant[k].count += 1;
      if ((e.created_at || e.expense_date) > byMerchant[k].latest) byMerchant[k].latest = e.created_at || e.expense_date;
    });

    let pins = Object.values(byMerchant);
    if (app.mapFilter === 'top') pins.sort((a, b) => b.total - a.total);
    else if (app.mapFilter === 'recent') pins.sort((a, b) => String(b.latest).localeCompare(String(a.latest)));
    else pins.sort((a, b) => b.count - a.count);

    const maxAmt = Math.max(1, ...pins.map((p) => p.total));
    const listBills = app.mapFilter === 'top'
      ? [...exps].sort((a, b) => Number(b.amount) - Number(a.amount))
      : [...exps].sort((a, b) => String(b.created_at || b.expense_date).localeCompare(String(a.created_at || a.expense_date)));

    el.innerHTML = `
      <div class="map-filter-row">
        <button class="map-pill ${app.mapFilter === 'past' ? 'active' : ''}" data-mf="past" type="button">Past Bills</button>
        <button class="map-pill ${app.mapFilter === 'top' ? 'active' : ''}" data-mf="top" type="button">Top Spent</button>
        <button class="map-pill ${app.mapFilter === 'recent' ? 'active' : ''}" data-mf="recent" type="button">Recent Spends</button>
      </div>

      <div class="heatmap-canvas">
        <div class="heatmap-grid"></div>
        ${pins.length ? `
          <div class="heat-pin-grid">
            ${pins.slice(0, 8).map((p) => {
              const ratio = p.total / maxAmt;
              const cls = ratio >= 0.7 ? 'hot' : ratio >= 0.35 ? 'warm' : 'cool';
              return `
                <div class="heat-pin ${cls}">
                  <div class="heat-pin-merchant">📍 ${escapeHtml(p.merchant)}</div>
                  <div class="heat-pin-amt num">${fmtINR(p.total)}</div>
                  <div class="heat-pin-meta">${p.count} ${p.count === 1 ? 'bill' : 'bills'} · ${escapeHtml(p.category)}</div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<div style="position:relative;z-index:2;text-align:center;padding:86px 14px;color:rgba(255,255,255,0.62);font-size:0.86rem;font-weight:700">No spending hotspots in ${app.activeYear} yet.</div>`}
      </div>

      <div style="font-size:0.74rem;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:rgba(255,255,255,0.58);margin:4px 2px 8px">
        ${app.mapFilter === 'past' ? 'Receipt History' : app.mapFilter === 'top' ? 'Highest Spends' : 'Latest Submissions'}
      </div>

      ${listBills.length ? listBills.map((tx) => `
        <button class="map-bill-card" data-map-bill="${tx.id}" type="button">
          <div>
            <div style="font-weight:800;font-size:0.88rem">${escapeHtml(tx.title)}</div>
            <div style="font-size:0.72rem;color:rgba(255,255,255,0.6)">${escapeHtml(tx.category)} · ${escapeHtml(tx.expense_date)} · ${escapeHtml(tx.paid_by_name)}</div>
          </div>
          <div class="num" style="font-weight:900;color:var(--snap-yellow)">${fmtINR(tx.amount)}</div>
        </button>
      `).join('') : `<div style="text-align:center;color:rgba(255,255,255,0.45);padding:18px;font-size:0.82rem">Zero bills recorded in ${app.activeYear}.</div>`}
    `;

    el.querySelectorAll('[data-mf]').forEach((b) => b.addEventListener('click', () => { app.mapFilter = b.dataset.mf; renderMapTab(); }));
    el.querySelectorAll('[data-map-bill]').forEach((b) => b.addEventListener('click', () => openBillDetailSheet(Number(b.dataset.mapBill))));
  }

  /* =====================================================================
     TAB 2 — KURRENCY (CHATS) — ZERO BLOAT
     ONLY: Search bar, Personal Chat, User-created Chats/Groups,
     and 3-dots menu with ONLY: New Chat, New Group, Manage Chats, Manage Friendships
     ===================================================================== */
  function renderChatsTab() {
    const el = document.getElementById('tab-chats');
    ensurePersonalChatRoom();

    // Inside a selected Chat / Group: clean Snapchat-style feed showing ONLY submitted bills!
    if (app.selectedChatRoom) {
      const room = app.chatRooms.find((r) => r.id === app.selectedChatRoom) || { id: 'personal', name: 'Personal Chat', room_type: 'personal' };
      const bills = yearExpenses().filter((e) => (e.chat_room_id || 'personal') === room.id);

      el.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 14px;border-bottom:1px solid var(--bg-subtle)">
          <button class="btn btn-ghost btn-sm" id="backToChatsBtn" type="button">← Kurrency</button>
          <strong style="font-size:0.94rem">${escapeHtml(room.name)}</strong>
          <span class="badge badge-gray">${bills.length}</span>
        </div>

        <div style="padding:12px 14px">
          ${bills.length ? bills.map((tx) => `
            <article class="bill-snap-card">
              ${tx.receipt_url ? `<img data-zoom="${escapeHtml(tx.receipt_url)}" src="${escapeHtml(tx.receipt_url)}" alt="${escapeHtml(tx.title)}" />` : ''}
              <div class="bill-snap-body">
                <div class="row-between">
                  ${tx.status === 'pending'
                    ? '<span class="new-snap-pill"><span class="new-snap-sq"></span>New Snap</span>'
                    : `<span class="badge ${tx.status === 'approved' ? 'badge-green' : 'badge-gray'}">${tx.status.toUpperCase()}</span>`
                  }
                  <span class="badge badge-yellow">${escapeHtml(tx.category)}</span>
                </div>
                <div class="row-between mt-6">
                  <div style="font-size:1rem;font-weight:800">${escapeHtml(tx.title)}</div>
                  <div class="num" style="font-size:1.15rem;font-weight:900">${fmtINR(tx.amount)}</div>
                </div>
                <div class="text-muted mt-6">${escapeHtml(tx.expense_date)} · Paid by <strong>${escapeHtml(tx.paid_by_name)}</strong> · ${escapeHtml(tx.payment_mode)}</div>
                ${tx.notes ? `<div style="font-size:0.78rem;color:var(--text-secondary);margin-top:6px">${escapeHtml(tx.notes)}</div>` : ''}
                <div class="field-row mt-10">
                  <button class="btn btn-ghost btn-sm" data-open-bill="${tx.id}" type="button">Details</button>
                  ${isKoshpalOrAbove() && tx.status === 'pending'
                    ? `<button class="btn btn-green btn-sm" data-quick-approve="${tx.id}" type="button">Approve</button>`
                    : (isKoshanayak() ? `<button class="btn btn-red btn-sm" data-quick-del="${tx.id}" type="button">Delete</button>` : '')
                  }
                </div>
              </div>
            </article>
          `).join('') : `<div class="empty-state">No submitted bills in <strong>${escapeHtml(room.name)}</strong> (${app.activeYear}) yet.</div>`}
        </div>
      `;

      document.getElementById('backToChatsBtn').addEventListener('click', () => {
        app.selectedChatRoom = null;
        updateChrome();
        renderChatsTab();
      });
      el.querySelectorAll('[data-zoom]').forEach((img) => img.addEventListener('click', () => openLightbox(img.dataset.zoom)));
      el.querySelectorAll('[data-open-bill]').forEach((b) => b.addEventListener('click', () => openBillDetailSheet(Number(b.dataset.openBill))));
      el.querySelectorAll('[data-quick-approve]').forEach((b) => b.addEventListener('click', () => reviewBill(Number(b.dataset.quickApprove), 'approved')));
      el.querySelectorAll('[data-quick-del]').forEach((b) => b.addEventListener('click', () => deleteBillExclusive(Number(b.dataset.quickDel))));
      return;
    }

    // Main Kurrency Chat List — ONLY Personal Chat + user-created Chats/Groups!
    const q = app.chatSearch.trim().toLowerCase();
    const visibleRooms = app.chatRooms.filter((r) => !q || r.name.toLowerCase().includes(q));

    el.innerHTML = `
      <div class="kurrency-search-wrap">
        <input class="kurrency-search-input" id="kurrencySearchInput" type="search" placeholder="Search chats..." value="${escapeHtml(app.chatSearch)}" />
      </div>

      ${visibleRooms.length ? visibleRooms.map((r) => {
        const roomBills = yearExpenses().filter((e) => (e.chat_room_id || 'personal') === r.id);
        const pendingCount = roomBills.filter((e) => e.status === 'pending').length;
        const latest = roomBills[0];
        const total = roomBills.filter((e) => e.status !== 'rejected').reduce((s, e) => s + Number(e.amount || 0), 0);
        const ringCls = pendingCount > 0 ? 'red' : (r.room_type === 'personal' ? 'blue' : 'green');
        const icon = r.room_type === 'personal' ? '👤' : (r.room_type === 'direct' ? '💬' : '👥');
        return `
          <button class="chat-row" data-open-room="${escapeHtml(r.id)}" type="button">
            <div class="chat-avatar-ring ${ringCls}"><div class="chat-avatar-inner">${icon}</div></div>
            <div class="chat-main">
              <div class="chat-name">${escapeHtml(r.name)}</div>
              <div class="chat-sub ${pendingCount > 0 ? 'unread' : ''}">
                ${pendingCount > 0
                  ? `<span class="new-snap-sq"></span><span>New Snap • ${pendingCount} awaiting approval</span>`
                  : `<span class="status-sq ${roomBills.length ? 'green' : 'outline-blue'}"></span><span>${latest ? `${fmtINR(total)} total • ${roomBills.length} bill${roomBills.length === 1 ? '' : 's'}` : 'No bills yet'}</span>`
                }
              </div>
            </div>
            <div class="chat-right num">${fmtINR(total)}</div>
          </button>
        `;
      }).join('') : `<div class="empty-state">No chats matching "${escapeHtml(app.chatSearch)}".</div>`}
    `;

    const sInp = document.getElementById('kurrencySearchInput');
    sInp.addEventListener('input', (e) => {
      app.chatSearch = e.target.value;
      renderChatsTab();
      const ref = document.getElementById('kurrencySearchInput');
      if (ref) { ref.focus(); ref.setSelectionRange(ref.value.length, ref.value.length); }
    });
    el.querySelectorAll('[data-open-room]').forEach((b) => b.addEventListener('click', () => {
      app.selectedChatRoom = b.dataset.openRoom;
      updateChrome();
      renderChatsTab();
    }));
  }

  /* Three Dots (...) Menu — EXACTLY 4 Options Only */
  function openChatThreeDotsMenu() {
    openModal('Kurrency Menu', `
      <button class="menu-sheet-row" id="mNewChat" type="button"><span>New Chat</span><span>›</span></button>
      <button class="menu-sheet-row" id="mNewGroup" type="button"><span>New Group</span><span>›</span></button>
      <button class="menu-sheet-row" id="mManageChats" type="button"><span>Manage Chats</span><span>›</span></button>
      <button class="menu-sheet-row" id="mManageFriends" type="button"><span>Manage Friendships</span><span>›</span></button>
    `);
    document.getElementById('mNewChat').addEventListener('click', () => openCreateRoomModal('direct'));
    document.getElementById('mNewGroup').addEventListener('click', () => openCreateRoomModal('group'));
    document.getElementById('mManageChats').addEventListener('click', openManageChatsModal);
    document.getElementById('mManageFriends').addEventListener('click', openManageFriendshipsModal);
  }

  function openCreateRoomModal(type) {
    const label = type === 'direct' ? 'New Chat' : 'New Group';
    const approved = app.profiles.filter((p) => p.approval_status === 'approved');
    openModal(label, `
      <form id="createRoomForm">
        <div class="field">
          <label>${type === 'direct' ? 'Chat Name' : 'Group Name'}</label>
          <input class="input" id="roomNameInp" type="text" required placeholder="${type === 'direct' ? 'e.g. Rohan' : 'e.g. Family Ghar'}" />
        </div>
        <div class="field">
          <label>Members</label>
          ${approved.map((m) => `
            <label style="display:flex;align-items:center;gap:8px;padding:7px 0;font-size:0.86rem;font-weight:700">
              <input type="checkbox" class="room-mem-chk" value="${escapeHtml(m.full_name)}" checked />
              ${escapeHtml(m.full_name)}
            </label>
          `).join('')}
        </div>
        <button class="btn btn-yellow btn-block" type="submit">Create ${type === 'direct' ? 'Chat' : 'Group'}</button>
      </form>
    `);
    document.getElementById('createRoomForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('roomNameInp').value.trim();
      const members = Array.from(document.querySelectorAll('.room-mem-chk:checked')).map((c) => c.value);
      if (!name) return;
      const room = { id: 'room-' + Date.now(), name, room_type: type, members, created_by: currentUserId() };
      if (app.mode === 'supabase' && sb) {
        const { error } = await sb.from('chat_rooms').insert(room);
        if (error) { showToast(error.message, 'error'); return; }
        await fetchAllSupabaseData();
      } else {
        app.chatRooms.push(room);
        persistLocalDemo();
      }
      closeModal(); renderChatsTab();
      showToast(`Created ${name}`, 'success');
    });
  }

  function openManageChatsModal() {
    const customRooms = app.chatRooms.filter((r) => r.id !== 'personal');
    openModal('Manage Chats', `
      ${customRooms.length ? customRooms.map((r) => `
        <div class="row-between" style="padding:10px 0;border-bottom:1px solid var(--bg-subtle)">
          <div>
            <div style="font-weight:800;font-size:0.9rem">${escapeHtml(r.name)}</div>
            <div class="text-muted">${escapeHtml(r.room_type)} · ${(r.members || []).length} member(s)</div>
          </div>
          ${isKoshanayak() ? `<button class="btn btn-red btn-sm" data-del-room="${escapeHtml(r.id)}" type="button">Delete</button>` : '<span class="badge badge-gray">Active</span>'}
        </div>
      `).join('') : '<div class="empty-state">Only Personal Chat exists right now.</div>'}
    `);
    document.querySelectorAll('[data-del-room]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.delRoom;
      if (app.mode === 'supabase' && sb) {
        await sb.from('chat_rooms').delete().eq('id', id);
        await fetchAllSupabaseData();
      } else {
        app.chatRooms = app.chatRooms.filter((r) => r.id !== id);
        persistLocalDemo();
      }
      openManageChatsModal(); renderChatsTab();
    }));
  }

  function openManageFriendshipsModal() {
    openModal('Manage Friendships', `
      ${app.profiles.map((p) => `
        <div class="row-between" style="padding:10px 0;border-bottom:1px solid var(--bg-subtle)">
          <div>
            <div style="font-weight:800;font-size:0.9rem">${escapeHtml(p.full_name)}</div>
            <div class="text-muted">${escapeHtml(p.email)} · ${escapeHtml(p.approval_status)}</div>
          </div>
          ${isKoshanayak() && p.approval_status === 'pending'
            ? `<button class="btn btn-green btn-sm" data-mf-approve="${escapeHtml(p.id)}" type="button">Approve</button>`
            : `<span class="badge ${p.approval_status === 'approved' ? 'badge-green' : 'badge-gray'}">${escapeHtml(p.role)}</span>`
          }
        </div>
      `).join('')}
    `);
    document.querySelectorAll('[data-mf-approve]').forEach((b) => b.addEventListener('click', async () => {
      await decideUser(b.dataset.mfApprove, 'approved');
      openManageFriendshipsModal();
    }));
  }

  /* =====================================================================
     TAB 3 — CAMERA, SEPARATE GALLERY & REAL OCR SCANNER
     - Gallery button: NO capture attribute (opens photo gallery/files!)
     - Camera button: Live <video> + yellow Allow prompt!
     ===================================================================== */
  function renderCameraTab() {
    if (isKoshanayak()) { switchTab('admin'); return; }
    const el = document.getElementById('tab-camera');
    el.innerHTML = `
      <div class="camera-stage">
        <video class="camera-video ${app.stream ? 'is-live' : ''}" id="cameraVideo" autoplay playsinline muted></video>
        ${app.draft.receipt_data_url && !app.stream ? `<img class="camera-preview-img" src="${app.draft.receipt_data_url}" alt="Receipt" />` : ''}

        ${app.ocrStatus ? `
          <div class="ocr-progress-pill" role="status" aria-live="polite">
            <div class="ocr-progress-label" id="ocrProgressLabel">${escapeHtml(app.ocrStatus)}</div>
            <div class="ocr-progress-track"><div class="ocr-progress-bar" id="ocrProgressBar" style="width:${Math.max(6, Math.min(100, app.ocrProgress || 0))}%"></div></div>
          </div>
        ` : ''}

        <div class="camera-guide ${app.ocrStatus ? 'scanning' : ''}">
          <span class="corner tl"></span><span class="corner tr"></span>
          <span class="corner bl"></span><span class="corner br"></span>
          <span class="scan-beam"></span>
          ${!app.stream && !app.ocrStatus && !app.draft.receipt_data_url ? `
            <div class="cam-allow-card">
              <div style="font-size:0.95rem;font-weight:800;color:#fff">Allow Camera Access</div>
              <div style="font-size:0.74rem;color:rgba(255,255,255,0.72);margin-top:4px">Scan receipts live or pick a screenshot from Gallery</div>
              <button class="cam-allow-btn" id="allowCameraBtn" type="button">Allow</button>
            </div>
          ` : ''}
        </div>

        <div class="camera-bottom-dock">
          <div class="shutter-row">
            <!-- Gallery / Memories button: NO capture attribute so OS opens photo gallery/files! -->
            <label class="cam-side-btn" title="Gallery / Memories" aria-label="Open Gallery" style="cursor:pointer">
              <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
              <input type="file" id="galleryFileInput" accept="image/*" hidden />
            </label>

            <button class="snap-shutter" id="captureShutterBtn" type="button" aria-label="Capture receipt"></button>

            <button class="cam-side-btn" id="flipCamBtn" type="button" title="Flip Camera" aria-label="Flip Camera">
              <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.1"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;

    if (app.stream) {
      const v = document.getElementById('cameraVideo');
      if (v) {
        v.srcObject = app.stream;
        v.play().catch(() => {});
      }
    }

    const allowBtn = document.getElementById('allowCameraBtn');
    if (allowBtn) allowBtn.addEventListener('click', startLiveCamera);

    document.getElementById('galleryFileInput').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) processReceiptFile(f);
      e.target.value = '';
    });

    document.getElementById('captureShutterBtn').addEventListener('click', () => {
      if (app.stream) captureFrameFromVideo();
      else startLiveCamera();
    });

    document.getElementById('flipCamBtn').addEventListener('click', async () => {
      app.facingMode = app.facingMode === 'environment' ? 'user' : 'environment';
      stopLiveCamera();
      await startLiveCamera();
    });
  }

  async function startLiveCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Camera unavailable — tap Gallery to pick an image', 'error');
      return;
    }
    try {
      app.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: app.facingMode, width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      app.cameraPromptAccepted = true;
      renderCameraTab();
    } catch (e) {
      showToast('Camera access denied — tap Gallery to upload a screenshot', 'error');
    }
  }

  function stopLiveCamera() {
    if (app.stream) {
      app.stream.getTracks().forEach((t) => t.stop());
      app.stream = null;
    }
  }

  function setOcrProgress(label, pct) {
    app.ocrStatus = label;
    app.ocrProgress = Math.max(0, Math.min(100, Math.round(pct || 0)));
    const lbl = document.getElementById('ocrProgressLabel');
    const bar = document.getElementById('ocrProgressBar');
    if (lbl) lbl.textContent = label;
    if (bar) bar.style.width = `${Math.max(6, app.ocrProgress)}%`;
  }

  function applyOcrResult(result) {
    app.draft.receipt_blob = result.file || app.draft.receipt_blob;
    app.draft.receipt_data_url = result.dataUrl || app.draft.receipt_data_url;
    const p = result.parsed || {};
    const found = result.foundFields || [];
    if (p.title) app.draft.title = p.title;
    if (p.amount) app.draft.amount = String(p.amount);
    if (p.expense_date) app.draft.expense_date = p.expense_date;
    if (p.payment_mode) app.draft.payment_mode = p.payment_mode;
    if (p.notes) app.draft.notes = p.notes;

    if (found.length) {
      app.ocrFoundSummary = `Scanned: ${found.join(' • ')}`;
      showToast(`OCR extracted ${found.join(', ')}`, 'success');
    } else if (result.rawText) {
      app.draft.notes = result.rawText.replace(/\s+/g, ' ').slice(0, 220);
      app.ocrError = 'Text read into Notes; please verify Title & Amount.';
    }
  }

  async function captureFrameFromVideo() {
    const v = document.getElementById('cameraVideo');
    if (!v || !v.videoWidth || !v.videoHeight) {
      showToast('Camera frame not ready — tap shutter again', 'error');
      return;
    }
    if (!window.KurrencyOCR) {
      showToast('OCR module missing (ocr-scanner.js)', 'error');
      return;
    }

    app.draft = createEmptyDraft();
    app.draft.paid_by_name = currentUserName();
    app.draft.category = (app.categories[0] && app.categories[0].name) || 'Other';
    app.draft.chat_room_id = app.selectedChatRoom || 'personal';
    app.ocrError = '';
    app.ocrFoundSummary = '';
    app.ocrStatus = 'Preparing image...';
    app.ocrProgress = 8;

    try {
      const snapCanvas = document.createElement('canvas');
      const scale = Math.min(1, 1600 / v.videoWidth);
      snapCanvas.width = Math.round(v.videoWidth * scale);
      snapCanvas.height = Math.round(v.videoHeight * scale);
      snapCanvas.getContext('2d').drawImage(v, 0, 0, snapCanvas.width, snapCanvas.height);
      const previewUrl = snapCanvas.toDataURL('image/jpeg', 0.9);
      app.draft.receipt_data_url = previewUrl;
      app.draft.receipt_blob = new File([window.KurrencyOCR.dataUrlToBlob(previewUrl)], `receipt-${Date.now()}.jpg`, { type: 'image/jpeg' });
      const blob = await new Promise((res) => snapCanvas.toBlob ? snapCanvas.toBlob((b) => res(b), 'image/jpeg', 0.9) : res(null));
      if (blob) app.draft.receipt_blob = new File([blob], `receipt-${Date.now()}.jpg`, { type: 'image/jpeg' });

      stopLiveCamera();
      renderCameraTab();

      const result = await window.KurrencyOCR.scanFile(app.draft.receipt_blob, setOcrProgress);
      applyOcrResult(result);
    } catch (err) {
      stopLiveCamera();
      const msg = (err && err.message) ? err.message : String(err);
      app.ocrError = `OCR failed: ${msg}`;
      showToast(`OCR failed: ${msg}`, 'error');
    } finally {
      app.ocrStatus = '';
      app.ocrProgress = 0;
      renderCameraTab();
      openBillSubmitModal();
    }
  }

  async function processReceiptFile(file) {
    if (!window.KurrencyOCR) {
      showToast('OCR module missing (ocr-scanner.js)', 'error');
      return;
    }
    app.draft = createEmptyDraft();
    app.draft.paid_by_name = currentUserName();
    app.draft.category = (app.categories[0] && app.categories[0].name) || 'Other';
    app.draft.chat_room_id = app.selectedChatRoom || 'personal';
    app.draft.receipt_blob = file;
    app.ocrError = '';
    app.ocrFoundSummary = '';
    app.ocrStatus = 'Preparing image...';
    app.ocrProgress = 8;
    renderCameraTab();

    try {
      const result = await window.KurrencyOCR.scanFile(file, setOcrProgress);
      applyOcrResult(result);
    } catch (err) {
      const msg = (err && err.message) ? err.message : String(err);
      app.ocrError = `OCR failed: ${msg}`;
      showToast(`OCR failed: ${msg}`, 'error');
    } finally {
      app.ocrStatus = '';
      app.ocrProgress = 0;
      renderCameraTab();
      openBillSubmitModal();
    }
  }

  /* EXACT EXISTING BILL FIELDS (Split Members collapsed by default, zero invented fields) */
  function openBillSubmitModal() {
    const d = app.draft;
    const activeCats = app.categories.filter((c) => c.is_active !== false);
    const approvedMembers = app.profiles.filter((p) => p.approval_status === 'approved');
    ensurePersonalChatRoom();

    openModal('Submit Bill', `
      ${app.ocrError ? `<div class="ocr-notice error">${escapeHtml(app.ocrError)}</div>` : ''}
      ${!app.ocrError && app.ocrFoundSummary ? `<div class="ocr-notice ok">${escapeHtml(app.ocrFoundSummary)}</div>` : ''}

      <form id="billSubmitForm">
        <div class="field"><label>Title / Merchant *</label><input class="input" id="f1Title" required value="${escapeHtml(d.title)}" placeholder="Merchant name" /></div>
        <div class="field-row">
          <div class="field"><label>Amount (₹) *</label><input class="input num" id="f2Amount" type="number" step="0.01" min="0" required value="${escapeHtml(d.amount)}" placeholder="0" /></div>
          <div class="field"><label>Date *</label><input class="input" id="f3Date" type="date" required value="${escapeHtml(d.expense_date)}" /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Category *</label><select class="select" id="f4Category">${activeCats.map((c) => `<option value="${escapeHtml(c.name)}" ${d.category === c.name ? 'selected' : ''}>${escapeHtml(c.icon || '')} ${escapeHtml(c.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Paid By *</label><input class="input" id="f5PaidBy" required value="${escapeHtml(d.paid_by_name || currentUserName())}" /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Payment Mode *</label><select class="select" id="f6PayMode">${PAYMENT_MODES.map((m) => `<option value="${m}" ${d.payment_mode === m ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
          <div class="field"><label>Send to Chat *</label><select class="select" id="fChatRoom">${app.chatRooms.map((r) => `<option value="${escapeHtml(r.id)}" ${d.chat_room_id === r.id ? 'selected' : ''}>${escapeHtml(r.name)}</option>`).join('')}</select></div>
        </div>
        <div class="field"><label>Notes / Description</label><textarea class="textarea" id="f7Notes" placeholder="Extracted items or notes...">${escapeHtml(d.notes)}</textarea></div>
        <div class="field-row">
          <div class="field"><label>Rina (ऋण) Status</label><select class="select" id="f8RinaStatus">${RINA_STATUSES.map((r) => `<option value="${r.value}" ${d.rina_status === r.value ? 'selected' : ''}>${r.label}</option>`).join('')}</select></div>
          <div class="field"><label>Rina (ऋण) Reference</label><input class="input" id="f8RinaRef" value="${escapeHtml(d.rina_ref)}" placeholder="Optional ref" /></div>
        </div>
        <div class="field">
          <label>Receipt Image Attachment</label>
          ${d.receipt_data_url ? `<img class="receipt-thumb" src="${d.receipt_data_url}" alt="Receipt" style="margin-bottom:6px" />` : ''}
          <label class="btn btn-ghost btn-sm btn-block" style="cursor:pointer">
            ${d.receipt_data_url ? 'Replace Photo' : 'Pick from Gallery'}
            <input type="file" id="f9File" accept="image/*" hidden />
          </label>
        </div>

        <details class="split-details">
          <summary><span>Split Members</span><span class="badge badge-gray" id="splitCountBadge">Expand</span></summary>
          <div style="margin-top:8px">
            ${approvedMembers.map((m) => `
              <div class="split-member-row">
                <label style="display:flex;align-items:center;gap:8px;margin:0;font-size:0.84rem;font-weight:700">
                  <input type="checkbox" class="split-chk" data-name="${escapeHtml(m.full_name)}" /> ${escapeHtml(m.full_name)}
                </label>
                <input class="input num split-amt" data-name="${escapeHtml(m.full_name)}" type="number" step="0.01" style="width:100px;padding:6px 8px" placeholder="0" />
              </div>
            `).join('')}
          </div>
        </details>

        <button class="btn btn-yellow btn-block" id="submitBillBtn" type="submit">Submit</button>
      </form>
    `);

    document.getElementById('f9File').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      closeModal();
      processReceiptFile(f);
    });

    document.querySelectorAll('.split-chk').forEach((c) => c.addEventListener('change', () => {
      const chks = Array.from(document.querySelectorAll('.split-chk:checked'));
      const total = Number(document.getElementById('f2Amount').value) || 0;
      const each = chks.length ? Math.round((total / chks.length) * 100) / 100 : 0;
      document.querySelectorAll('.split-amt').forEach((inp) => {
        inp.value = chks.some((k) => k.dataset.name === inp.dataset.name) ? each : '';
      });
      document.getElementById('splitCountBadge').textContent = chks.length ? `${chks.length} selected` : 'Expand';
    }));

    document.getElementById('billSubmitForm').addEventListener('submit', handleSubmitBill);
  }

  async function handleSubmitBill(e) {
    e.preventDefault();
    const btn = document.getElementById('submitBillBtn');
    btn.disabled = true;
    btn.textContent = 'Uploading...';

    try {
      const title = document.getElementById('f1Title').value.trim();
      const amount = Number(document.getElementById('f2Amount').value) || 0;
      const expense_date = document.getElementById('f3Date').value || todayIso();
      const category = document.getElementById('f4Category').value;
      const paid_by_name = document.getElementById('f5PaidBy').value.trim() || currentUserName();
      const payment_mode = document.getElementById('f6PayMode').value;
      const chat_room_id = document.getElementById('fChatRoom').value || 'personal';
      const notes = document.getElementById('f7Notes').value.trim();
      const rina_status = document.getElementById('f8RinaStatus').value;
      const rina_ref = document.getElementById('f8RinaRef').value.trim();

      const split_members = [];
      document.querySelectorAll('.split-chk:checked').forEach((chk) => {
        const nm = chk.dataset.name;
        const inp = document.querySelector(`.split-amt[data-name="${CSS.escape(nm)}"]`);
        split_members.push({ name: nm, amount: Number(inp ? inp.value : 0) || 0 });
      });

      let receipt_url = '';
      let receipt_path = '';

      if (app.mode === 'supabase' && sb) {
        if (app.draft.receipt_blob) {
          const ext = (app.draft.receipt_blob.name || 'receipt.jpg').split('.').pop() || 'jpg';
          receipt_path = `${app.activeYear}/${currentUserId()}-${Date.now()}.${ext}`;
          const { error: upErr } = await sb.storage.from(CONFIG.RECEIPTS_BUCKET).upload(receipt_path, app.draft.receipt_blob, { upsert: true });
          if (upErr) showToast('Upload warning: ' + upErr.message, 'error');
          else receipt_url = sb.storage.from(CONFIG.RECEIPTS_BUCKET).getPublicUrl(receipt_path).data.publicUrl;
        }
        const { error } = await sb.from('expenses').insert({
          year: app.activeYear, chat_room_id, title, amount, expense_date, category,
          paid_by: currentUserId(), paid_by_name, payment_mode, notes,
          rina_status, rina_ref, receipt_url, receipt_path, split_members,
          vault_folder: '', comments: [], status: 'pending'
        });
        if (error) throw error;
        await fetchAllSupabaseData();
      } else {
        receipt_url = app.draft.receipt_data_url || '';
        app.expenses.unshift({
          id: Date.now(), year: app.activeYear, chat_room_id, title, amount, expense_date, category,
          paid_by: currentUserId(), paid_by_name, payment_mode, notes, rina_status, rina_ref,
          receipt_url, receipt_path: '', split_members, vault_folder: '', comments: [],
          status: 'pending', created_at: new Date().toISOString()
        });
        persistLocalDemo();
      }

      app.draft = createEmptyDraft();
      app.ocrError = '';
      app.ocrFoundSummary = '';
      app.selectedChatRoom = chat_room_id;
      closeModal();
      app.activeTab = 'chats';
      updateChrome();
      renderChatsTab();
      showToast('Submitted as New Snap', 'success');
    } catch (err) {
      showToast(err.message || 'Submit failed', 'error');
      btn.disabled = false;
      btn.textContent = 'Submit';
    }
  }

  /* Bill Detail Sheet + Approve / Reject / Exclusive Delete */
  function openBillDetailSheet(billId) {
    const tx = app.expenses.find((e) => Number(e.id) === Number(billId));
    if (!tx) return;
    openModal(tx.title, `
      ${tx.receipt_url ? `<img class="receipt-thumb" id="detailZoomImg" src="${escapeHtml(tx.receipt_url)}" alt="Receipt" style="margin-bottom:12px" />` : ''}
      <div class="card-subtle">
        <div class="row-between">
          <span class="badge ${tx.status === 'approved' ? 'badge-green' : tx.status === 'rejected' ? 'badge-gray' : 'badge-red'}">${tx.status === 'pending' ? 'New Snap' : tx.status.toUpperCase()}</span>
          <span class="badge badge-yellow">${escapeHtml(tx.payment_mode)}</span>
        </div>
        <div class="num" style="font-size:2rem;font-weight:900;margin:6px 0">${fmtINR(tx.amount)}</div>
        <div class="text-muted">${escapeHtml(tx.category)} · ${escapeHtml(tx.expense_date)} · Paid by <strong>${escapeHtml(tx.paid_by_name)}</strong></div>
        ${tx.notes ? `<div style="font-size:0.82rem;margin-top:8px">${escapeHtml(tx.notes)}</div>` : ''}
        ${tx.vault_folder ? `<div class="mt-6"><span class="badge badge-purple">Vault: ${escapeHtml(tx.vault_folder)}</span></div>` : ''}
      </div>
      ${isKoshpalOrAbove() && tx.status === 'pending' ? `
        <div class="field-row">
          <button class="btn btn-red" id="dRejectBtn" type="button">Reject</button>
          <button class="btn btn-green" id="dApproveBtn" type="button">Approve</button>
        </div>
      ` : ''}
      ${isKoshanayak() ? `<button class="btn btn-red btn-block mt-10" id="dDeleteBtn" type="button">Delete Bill (CR Only)</button>` : ''}
    `);
    const zi = document.getElementById('detailZoomImg');
    if (zi) zi.addEventListener('click', () => openLightbox(tx.receipt_url));
    const ap = document.getElementById('dApproveBtn');
    const rj = document.getElementById('dRejectBtn');
    const dl = document.getElementById('dDeleteBtn');
    if (ap) ap.addEventListener('click', () => reviewBill(tx.id, 'approved'));
    if (rj) rj.addEventListener('click', () => reviewBill(tx.id, 'rejected'));
    if (dl) dl.addEventListener('click', () => deleteBillExclusive(tx.id));
  }

  async function reviewBill(billId, status) {
    if (!isKoshpalOrAbove()) { showToast('Requires Koshpal or Koshanayak', 'error'); return; }
    if (app.mode === 'supabase' && sb) {
      const { error } = await sb.from('expenses').update({ status, reviewed_by: currentUserId(), reviewed_at: new Date().toISOString() }).eq('id', billId);
      if (error) { showToast(error.message, 'error'); return; }
      await fetchAllSupabaseData();
    } else {
      const tx = app.expenses.find((e) => Number(e.id) === Number(billId));
      if (tx) tx.status = status;
      persistLocalDemo();
    }
    closeModal(); updateChrome(); renderActiveTab();
    showToast(status === 'approved' ? 'Approved — now live in Spotlight & CSV export' : 'Bill rejected', status === 'approved' ? 'success' : '');
  }

  async function deleteBillExclusive(billId) {
    if (!isKoshanayak()) { showToast('Only Koshanayak can delete bills', 'error'); return; }
    if (!confirm('Permanently delete this bill?')) return;
    if (app.mode === 'supabase' && sb) {
      const { error } = await sb.from('expenses').delete().eq('id', billId);
      if (error) { showToast(error.message, 'error'); return; }
      await fetchAllSupabaseData();
    } else {
      app.expenses = app.expenses.filter((e) => Number(e.id) !== Number(billId));
      persistLocalDemo();
    }
    closeModal(); updateChrome(); renderActiveTab();
    showToast('Bill deleted');
  }

  /* =====================================================================
     TAB 4 — STORIES & DISCOVER
     ===================================================================== */
  function renderStoriesTab() {
    const el = document.getElementById('tab-stories');
    const today = todayIso();
    const todayStories = yearStories().filter((s) => s.story_date === today);
    const exps = yearExpenses().filter((e) => e.status !== 'rejected');

    const catTotals = {};
    exps.filter((e) => e.expense_date === today).forEach((e) => {
      catTotals[e.category] = (catTotals[e.category] || 0) + Number(e.amount || 0);
    });
    const todaySum = Object.values(catTotals).reduce((s, v) => s + v, 0);
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    const monthPrefix = today.slice(0, 7);
    const weekSum = exps.filter((e) => e.expense_date >= weekAgo).reduce((s, e) => s + Number(e.amount || 0), 0);
    const monthSum = exps.filter((e) => String(e.expense_date).startsWith(monthPrefix)).reduce((s, e) => s + Number(e.amount || 0), 0);

    el.innerHTML = `
      <div class="pad-h section-head"><h3>Stories</h3><span class="meta">${todayStories.length} today</span></div>
      <div class="stories-strip">
        ${!isKoshanayak() ? `
          <button class="story-item" id="addDailyBtn" type="button"><div class="story-ring add-ring"><div class="story-inner">+</div></div><span class="story-name">Daily Spend</span><span class="story-amt">Required</span></button>
          <button class="story-item" id="addBonusBtn" type="button"><div class="story-ring bonus-ring"><div class="story-inner">✨</div></div><span class="story-name">Win / Bonus</span><span class="story-amt">Optional</span></button>
        ` : ''}
        ${todayStories.map((st) => `
          <button class="story-item" data-view-st="${st.id}" type="button">
            <div class="story-ring ${st.story_type === 'bonus' ? 'bonus-ring' : ''}"><div class="story-inner">${st.story_type === 'bonus' ? '🏆' : escapeHtml((st.user_name || 'M')[0].toUpperCase())}</div></div>
            <span class="story-name">${escapeHtml(st.user_name)}</span>
            <span class="story-amt num">${fmtINR(st.amount)}</span>
          </button>
        `).join('')}
      </div>

      <div class="pad-h">
        <div class="section-head"><h3>Discover · Today by Category</h3><span class="meta num">${fmtINR(todaySum)}</span></div>
        <div class="card">
          ${Object.keys(catTotals).length ? Object.entries(catTotals).map(([cat, amt]) => {
            const cMeta = app.categories.find((c) => c.name === cat) || { icon: '🧾' };
            return `<div class="cat-total-row"><div class="cat-total-icon">${escapeHtml(cMeta.icon || '🧾')}</div><div style="flex:1;font-weight:700;font-size:0.88rem">${escapeHtml(cat)}</div><strong class="num">${fmtINR(amt)}</strong></div>`;
          }).join('') : `<div class="empty-state" style="padding:18px">No expenses logged today in ${app.activeYear}.</div>`}
        </div>

        <div class="section-head mt-10"><h3>Weekly & Monthly Reports</h3><span class="meta">${app.activeYear}</span></div>
        <div class="report-grid">
          <div class="report-card highlight"><div class="r-label">Weekly (7d)</div><div class="r-val num" style="color:var(--snap-yellow)">${fmtINR(weekSum)}</div><div class="r-sub">${exps.filter((e) => e.expense_date >= weekAgo).length} bills</div></div>
          <div class="report-card"><div class="r-label">Monthly</div><div class="r-val num">${fmtINR(monthSum)}</div><div class="r-sub">${exps.filter((e) => String(e.expense_date).startsWith(monthPrefix)).length} bills</div></div>
        </div>
      </div>
    `;

    const ad = document.getElementById('addDailyBtn');
    const ab = document.getElementById('addBonusBtn');
    if (ad) ad.addEventListener('click', () => openStoryModal('daily_spend'));
    if (ab) ab.addEventListener('click', () => openStoryModal('bonus'));
    el.querySelectorAll('[data-view-st]').forEach((b) => b.addEventListener('click', () => openStoryViewer(Number(b.dataset.viewSt))));
  }

  function openStoryModal(type) {
    const isBonus = type === 'bonus';
    openModal(isBonus ? 'Win / Bonus Story' : 'Daily Spending Entry', `
      <form id="storyForm">
        <div class="field"><label>Amount (₹)</label><input class="input num" id="stAmt" type="number" min="0" required placeholder="0" /></div>
        <div class="field"><label>Caption</label><input class="input" id="stCap" required placeholder="${isBonus ? 'Savings win or bonus...' : 'Summary of today...'}" /></div>
        <button class="btn btn-yellow btn-block" type="submit">Post Story</button>
      </form>
    `);
    document.getElementById('storyForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const amount = Number(document.getElementById('stAmt').value) || 0;
      const caption = document.getElementById('stCap').value.trim();
      const color = isBonus ? '#2ED573' : '#0FADFF';
      if (app.mode === 'supabase' && sb) {
        const { error } = await sb.from('daily_stories').insert({ year: app.activeYear, story_date: todayIso(), user_id: currentUserId(), user_name: currentUserName(), story_type: type, amount, caption, color });
        if (error) { showToast(error.message, 'error'); return; }
        await fetchAllSupabaseData();
      } else {
        app.stories.unshift({ id: Date.now(), year: app.activeYear, story_date: todayIso(), user_id: currentUserId(), user_name: currentUserName(), story_type: type, amount, caption, color });
        persistLocalDemo();
      }
      closeModal(); renderStoriesTab(); showToast('Story posted', 'success');
    });
  }

  function openStoryViewer(id) {
    const st = yearStories().find((s) => Number(s.id) === Number(id));
    if (!st) return;
    const ov = document.getElementById('storyOverlay');
    ov.hidden = false;
    ov.innerHTML = `
      <div class="row-between"><strong>${escapeHtml(st.user_name)}</strong><button class="circle-close-btn" id="closeStOv" type="button" style="background:rgba(255,255,255,0.2);color:#fff">✕</button></div>
      <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
        <span class="badge ${st.story_type === 'bonus' ? 'badge-green' : 'badge-yellow'}">${st.story_type === 'bonus' ? 'Win / Bonus' : 'Daily Spend'}</span>
        <div class="num" style="font-size:3rem;font-weight:900;color:var(--snap-yellow);margin:14px 0">${fmtINR(st.amount)}</div>
        <p style="max-width:280px">${escapeHtml(st.caption)}</p>
      </div>
    `;
    document.getElementById('closeStOv').addEventListener('click', () => ov.hidden = true);
  }

  /* =====================================================================
     TAB 5 — SPOTLIGHT (Vertical Full-Screen Visual Approved Bill Feed)
     Exact 4 Right-Side Actions: Vault · Comment · Share · Split/Reimburse
     ===================================================================== */
  function renderSpotlightTab() {
    const el = document.getElementById('tab-spotlight');
    const items = yearExpenses().filter((e) => e.status === 'approved');
    if (!items.length) {
      el.innerHTML = `<div class="empty-state" style="color:rgba(255,255,255,0.72);padding-top:180px">Approved bills in ${app.activeYear} appear here automatically.</div>`;
      return;
    }

    el.innerHTML = items.map((tx) => {
      const cCount = Array.isArray(tx.comments) ? tx.comments.length : 0;
      return `
        <article class="spotlight-slide">
          <div class="spot-card">
            ${tx.receipt_url ? `<img class="spot-img" data-zoom="${escapeHtml(tx.receipt_url)}" src="${escapeHtml(tx.receipt_url)}" alt="${escapeHtml(tx.title)}" />` : ''}
            <div class="row-between">
              <span class="badge badge-green">Approved</span>
              ${tx.vault_folder ? `<span class="badge badge-purple">${escapeHtml(tx.vault_folder)}</span>` : `<span class="badge badge-gray">${escapeHtml(tx.payment_mode)}</span>`}
            </div>
            <div style="font-size:1.1rem;font-weight:800;margin-top:8px">${escapeHtml(tx.title)}</div>
            <div class="spot-amt num">${fmtINR(tx.amount)}</div>
            <div class="spot-kv"><span>Category</span><span>${escapeHtml(tx.category)}</span></div>
            <div class="spot-kv"><span>Date</span><span>${escapeHtml(tx.expense_date)}</span></div>
            <div class="spot-kv"><span>Paid By</span><span>${escapeHtml(tx.paid_by_name)}</span></div>
          </div>

          <!-- Bottom-left bill overlay -->
          <div class="spot-caption">
            <div style="font-weight:900;font-size:0.96rem">${escapeHtml(tx.title)} · <span class="num" style="color:var(--snap-yellow)">${fmtINR(tx.amount)}</span></div>
            <div style="font-size:0.74rem;opacity:0.8">${escapeHtml(tx.category)} · Paid by ${escapeHtml(tx.paid_by_name)}</div>
          </div>

          <!-- Right-side exact 4-action stack -->
          <div class="spot-rail">
            <!-- 1. Heart / Bookmark (Save to Vault) -->
            <button class="spot-rail-btn ${tx.vault_folder ? 'saved' : ''}" data-spot-vault="${tx.id}" type="button" aria-label="Save to Vault">
              <span class="spot-rail-icon">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="${tx.vault_folder ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
              </span>
              <span>${tx.vault_folder ? 'Saved' : 'Vault'}</span>
            </button>

            <!-- 2. Comment Bubble (Queries & Clarification) -->
            <button class="spot-rail-btn" data-spot-comment="${tx.id}" type="button" aria-label="Comments">
              <span class="spot-rail-icon">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
              </span>
              <span>${cCount}</span>
            </button>

            <!-- 3. Share Arrow (Export & Share) -->
            <button class="spot-rail-btn" data-spot-share="${tx.id}" type="button" aria-label="Share bill">
              <span class="spot-rail-icon">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
              </span>
              <span>Share</span>
            </button>

            <!-- 4. 2-Arrow Repost/Swap Icon (Split / Reimburse) -->
            <button class="spot-rail-btn" data-spot-split="${tx.id}" type="button" aria-label="Split or Reimburse">
              <span class="spot-rail-icon">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
              </span>
              <span>Split</span>
            </button>
          </div>
        </article>
      `;
    }).join('');

    el.querySelectorAll('[data-zoom]').forEach((img) => img.addEventListener('click', () => openLightbox(img.dataset.zoom)));
    el.querySelectorAll('[data-spot-vault]').forEach((b) => b.addEventListener('click', () => openVaultFolderModal(Number(b.dataset.spotVault))));
    el.querySelectorAll('[data-spot-comment]').forEach((b) => b.addEventListener('click', () => openCommentsModal(Number(b.dataset.spotComment))));
    el.querySelectorAll('[data-spot-share]').forEach((b) => b.addEventListener('click', () => shareBillWithImage(Number(b.dataset.spotShare))));
    el.querySelectorAll('[data-spot-split]').forEach((b) => b.addEventListener('click', () => openSplitReimburseModal(Number(b.dataset.spotSplit))));
  }

  function openVaultFolderModal(billId) {
    const tx = app.expenses.find((e) => Number(e.id) === Number(billId));
    if (!tx) return;
    openModal('Save to Vault', `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        ${VAULT_FOLDERS.map((f) => `<button class="btn ${tx.vault_folder === f ? 'btn-yellow' : 'btn-ghost'} btn-sm" data-vf="${escapeHtml(f)}" type="button">${escapeHtml(f)}</button>`).join('')}
      </div>
      ${tx.vault_folder ? `<button class="btn btn-red btn-sm btn-block mt-10" id="clearVaultBtn" type="button">Remove from Vault</button>` : ''}
    `);
    document.querySelectorAll('[data-vf]').forEach((b) => b.addEventListener('click', async () => {
      const folder = b.dataset.vf;
      if (app.mode === 'supabase' && sb) {
        await sb.from('expenses').update({ vault_folder: folder }).eq('id', tx.id);
        await fetchAllSupabaseData();
      } else { tx.vault_folder = folder; persistLocalDemo(); }
      closeModal(); renderSpotlightTab(); showToast(`Saved to ${folder}`, 'success');
    }));
    const cl = document.getElementById('clearVaultBtn');
    if (cl) cl.addEventListener('click', async () => {
      if (app.mode === 'supabase' && sb) { await sb.from('expenses').update({ vault_folder: '' }).eq('id', tx.id); await fetchAllSupabaseData(); }
      else { tx.vault_folder = ''; persistLocalDemo(); }
      closeModal(); renderSpotlightTab();
    });
  }

  function openCommentsModal(billId) {
    const tx = app.expenses.find((e) => Number(e.id) === Number(billId));
    if (!tx) return;
    const list = Array.isArray(tx.comments) ? tx.comments : [];
    openModal(`Queries · ${tx.title}`, `
      <div style="max-height:250px;overflow-y:auto;margin-bottom:10px">
        ${list.length ? list.map((c) => `<div class="chat-bubble ${c.author === currentUserName() ? 'outgoing' : 'incoming'}"><div class="sender">${escapeHtml(c.author)} · ${escapeHtml(c.ts || '')}</div><div>${escapeHtml(c.text)}</div></div>`).join('') : '<div class="empty-state" style="padding:14px">No comments yet. Ask a question below.</div>'}
      </div>
      <form id="commentForm" style="display:flex;gap:8px">
        <input class="input" id="cmtInp" required placeholder="Ask or clarify..." />
        <button class="btn btn-blue btn-sm" type="submit">Post</button>
      </form>
    `);
    document.getElementById('commentForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = document.getElementById('cmtInp').value.trim();
      if (!text) return;
      const next = [...list, { author: currentUserName(), text, ts: todayIso() }];
      if (app.mode === 'supabase' && sb) {
        await sb.from('expenses').update({ comments: next }).eq('id', tx.id);
        await fetchAllSupabaseData();
      } else { tx.comments = next; persistLocalDemo(); }
      openCommentsModal(tx.id); renderSpotlightTab();
    });
  }

  async function shareBillWithImage(billId) {
    const tx = app.expenses.find((e) => Number(e.id) === Number(billId));
    if (!tx) return;
    const text = `${tx.title} — ${fmtINR(tx.amount)}\nCategory: ${tx.category}\nPaid by: ${tx.paid_by_name}\nDate: ${tx.expense_date}${tx.notes ? '\n' + tx.notes : ''}`;
    try {
      if (navigator.share) {
        const payload = { title: tx.title, text };
        if (tx.receipt_url && navigator.canShare) {
          const resp = await fetch(tx.receipt_url);
          const blob = await resp.blob();
          const file = new File([blob], `kurrency-${tx.id}.jpg`, { type: blob.type || 'image/jpeg' });
          if (navigator.canShare({ files: [file] })) payload.files = [file];
        }
        await navigator.share(payload);
        return;
      }
    } catch (e) {}
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
      showToast('Bill summary copied for sharing', 'success');
    }
  }

  function openSplitReimburseModal(billId) {
    const tx = app.expenses.find((e) => Number(e.id) === Number(billId));
    if (!tx) return;
    const members = app.profiles.filter((p) => p.approval_status === 'approved');
    const existing = new Set((tx.split_members || []).map((s) => s.name));
    openModal('Split / Reimburse', `
      <p class="text-muted" style="margin-top:0"><strong>${escapeHtml(tx.title)}</strong> (${fmtINR(tx.amount)}) paid by <strong>${escapeHtml(tx.paid_by_name)}</strong></p>
      <div id="spList">
        ${members.map((m) => `
          <label style="display:flex;align-items:center;gap:8px;padding:9px 0;border-bottom:1px solid var(--bg-subtle);font-weight:700">
            <input type="checkbox" value="${escapeHtml(m.full_name)}" ${existing.has(m.full_name) ? 'checked' : ''} /> ${escapeHtml(m.full_name)}
          </label>
        `).join('')}
      </div>
      <button class="btn btn-yellow btn-block mt-10" id="applySpBtn" type="submit">Apply Split / Request Reimbursement</button>
    `);
    document.getElementById('applySpBtn').addEventListener('click', async () => {
      const picked = Array.from(document.querySelectorAll('#spList input:checked')).map((i) => i.value);
      if (!picked.length) { showToast('Pick at least one member', 'error'); return; }
      const each = Math.round((Number(tx.amount) / picked.length) * 100) / 100;
      const split_members = picked.map((name) => ({ name, amount: each }));
      if (app.mode === 'supabase' && sb) {
        await sb.from('expenses').update({ split_members, rina_status: 'pending' }).eq('id', tx.id);
        await fetchAllSupabaseData();
      } else { tx.split_members = split_members; tx.rina_status = 'pending'; persistLocalDemo(); }
      closeModal(); renderSpotlightTab();
      showToast(`Split among ${picked.length} (${fmtINR(each)} each)`, 'success');
    });
  }

  /* =====================================================================
     KOSHANAYAK (LEVEL 3) PURE EDITOR PANEL
     ===================================================================== */
  function renderAdminTab() {
    if (!isKoshanayak()) { switchTab('chats'); return; }
    const el = document.getElementById('tab-admin');
    const pendingUsers = app.profiles.filter((p) => p.approval_status === 'pending');

    el.innerHTML = `
      <div class="mode-banner">
        <span>Koshanayak Editor Mode (Camera Hidden)</span>
        <button class="btn btn-yellow btn-sm" id="exitEditorModeBtn" type="button" style="padding:4px 10px;font-size:0.68rem">Use Camera</button>
      </div>

      <div class="card">
        <div class="section-head" style="margin-top:0"><h3>Global Year Switch</h3><span class="meta">Active: ${app.activeYear}</span></div>
        <div class="text-muted" style="margin-bottom:8px">2026 = Sandbox. 2027+ starts completely blank with zero legacy data.</div>
        <div class="chip-row">
          ${app.availableYears.map((y) => `<button class="chip ${Number(y) === Number(app.activeYear) ? 'active' : ''}" data-yr="${y}" type="button">${y}</button>`).join('')}
          <button class="chip yellow" id="addYrBtn" type="button">+ Year</button>
        </div>
      </div>

      <div class="card">
        <div class="section-head" style="margin-top:0"><h3>Pending User Approvals</h3><span class="meta">${pendingUsers.length}</span></div>
        ${pendingUsers.length ? pendingUsers.map((u) => `
          <div class="row-between" style="padding:8px 0;border-bottom:1px solid var(--bg-subtle)">
            <div><div style="font-weight:700;font-size:0.86rem">${escapeHtml(u.full_name)}</div><div class="text-muted">${escapeHtml(u.email)}</div></div>
            <div class="row-gap">
              <button class="btn btn-green btn-sm" data-app-u="${escapeHtml(u.id)}" type="button">Approve</button>
              <button class="btn btn-red btn-sm" data-rej-u="${escapeHtml(u.id)}" type="button">Reject</button>
            </div>
          </div>
        `).join('') : '<div class="text-muted">No pending requests.</div>'}
      </div>

      <div class="card">
        <div class="section-head" style="margin-top:0"><h3>Bills (${app.activeYear})</h3><span class="meta">${yearExpenses().length}</span></div>
        ${yearExpenses().length ? yearExpenses().map((tx) => `
          <div class="row-between" style="padding:8px 0;border-bottom:1px solid var(--bg-subtle)">
            <div><div style="font-weight:700;font-size:0.84rem">${escapeHtml(tx.title)} · <span class="num">${fmtINR(tx.amount)}</span></div><div class="text-muted">${escapeHtml(tx.status)} · ${escapeHtml(tx.paid_by_name)}</div></div>
            <div class="row-gap">
              ${tx.status === 'pending' ? `<button class="btn btn-green btn-sm" data-adm-ap="${tx.id}" type="button">✓</button>` : ''}
              <button class="btn btn-red btn-sm" data-adm-dl="${tx.id}" type="button">Delete</button>
            </div>
          </div>
        `).join('') : `<div class="text-muted">Blank year — zero bills in ${app.activeYear}.</div>`}
      </div>

      <div class="card">
        <div class="section-head" style="margin-top:0"><h3>Categories</h3><span class="meta">${app.categories.length}</span></div>
        <form id="addCatForm" style="display:flex;gap:6px;margin-bottom:10px">
          <input class="input" id="cIcon" value="🧾" style="width:52px;text-align:center" maxlength="2" />
          <input class="input" id="cName" required placeholder="New category..." />
          <button class="btn btn-yellow btn-sm" type="submit">Add</button>
        </form>
        ${app.categories.map((c) => `
          <div class="row-between" style="padding:6px 0;border-bottom:1px solid var(--bg-subtle)">
            <span style="font-weight:700;font-size:0.84rem">${escapeHtml(c.icon || '')} ${escapeHtml(c.name)}</span>
            <button class="btn btn-ghost btn-sm" data-rm-cat="${c.id}" type="button">Remove</button>
          </div>
        `).join('')}
      </div>
    `;

    el.querySelectorAll('[data-yr]').forEach((b) => b.addEventListener('click', () => setGlobalYear(Number(b.dataset.yr))));
    const exitBtn = document.getElementById('exitEditorModeBtn');
    if (exitBtn) exitBtn.addEventListener('click', () => completeRoleSwitch('sadasya', ''));
    document.getElementById('addYrBtn').addEventListener('click', () => {
      const next = Math.max(...app.availableYears, 2026) + 1;
      if (!app.availableYears.includes(next)) app.availableYears.push(next);
      setGlobalYear(next);
    });
    el.querySelectorAll('[data-app-u]').forEach((b) => b.addEventListener('click', () => decideUser(b.dataset.appU, 'approved')));
    el.querySelectorAll('[data-rej-u]').forEach((b) => b.addEventListener('click', () => decideUser(b.dataset.rejU, 'rejected')));
    el.querySelectorAll('[data-adm-ap]').forEach((b) => b.addEventListener('click', () => reviewBill(Number(b.dataset.admAp), 'approved')));
    el.querySelectorAll('[data-adm-dl]').forEach((b) => b.addEventListener('click', () => deleteBillExclusive(Number(b.dataset.admDl))));
    el.querySelectorAll('[data-rm-cat]').forEach((b) => b.addEventListener('click', async () => {
      const id = Number(b.dataset.rmCat);
      if (app.mode === 'supabase' && sb) { await sb.from('categories').delete().eq('id', id); await fetchAllSupabaseData(); }
      else { app.categories = app.categories.filter((c) => Number(c.id) !== id); persistLocalDemo(); }
      renderAdminTab();
    }));
    document.getElementById('addCatForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('cName').value.trim();
      const icon = document.getElementById('cIcon').value.trim() || '🧾';
      if (app.mode === 'supabase' && sb) { await sb.from('categories').insert({ name, icon, is_active: true, created_by: currentUserId() }); await fetchAllSupabaseData(); }
      else { app.categories.push({ id: Date.now(), name, icon, color: '#0FADFF', is_active: true }); persistLocalDemo(); }
      renderAdminTab();
    });
  }

  async function setGlobalYear(yr) {
    app.activeYear = yr;
    if (app.mode === 'supabase' && sb) {
      await sb.from('app_settings').upsert([
        { key: 'active_year', value: String(yr), updated_by: currentUserId(), updated_at: new Date().toISOString() },
        { key: 'available_years', value: JSON.stringify(app.availableYears), updated_by: currentUserId(), updated_at: new Date().toISOString() }
      ]);
      await fetchAllSupabaseData();
    } else persistLocalDemo();
    updateChrome(); renderActiveTab();
    showToast(`Active year set to ${yr}`, 'success');
  }

  async function decideUser(uid, status) {
    if (app.mode === 'supabase' && sb) {
      const { error } = await sb.from('profiles').update({ approval_status: status, approved_by: currentUserId(), approved_at: new Date().toISOString() }).eq('id', uid);
      if (error) { showToast(error.message, 'error'); return; }
      await fetchAllSupabaseData();
    } else {
      const u = app.profiles.find((p) => p.id === uid);
      if (u) u.approval_status = status;
      persistLocalDemo();
    }
    updateChrome(); renderActiveTab();
    showToast(`User ${status}`, status === 'approved' ? 'success' : '');
  }

  /* =====================================================================
     PROFILE / ROLE GATES & SETTINGS (Excel / CSV Export of Approved Bills)
     ===================================================================== */
  function openProfileRoleModal() {
    const r = ROLE_INFO[app.activeMode];
    openModal('Role & Authority', `
      <div class="card-subtle row-between">
        <div><strong>${escapeHtml(currentUserName())}</strong><div class="text-muted">Year ${app.activeYear} · Level ${r.level} (${r.title})</div></div>
        <button class="btn btn-ghost btn-sm" id="jumpSettingsBtn" type="button">Settings</button>
      </div>
      ${Object.entries(ROLE_INFO).map(([k, info]) => `
        <button class="menu-sheet-row" data-role="${k}" type="button" style="border:1.5px solid ${app.activeMode === k ? '#000' : 'transparent'}">
          <div><div>${info.title} · Level ${info.level}</div><div class="text-muted" style="font-weight:500">${info.desc}</div></div>
        </button>
      `).join('')}
      ${app.mode === 'demo' ? '<div class="text-muted mt-6">Local Demo PINs: Koshpal <code>2222</code> · Koshanayak <code>3333</code></div>' : ''}
    `);
    document.getElementById('jumpSettingsBtn').addEventListener('click', openSettingsModal);
    document.querySelectorAll('[data-role]').forEach((b) => b.addEventListener('click', () => requestRoleSwitch(b.dataset.role)));
  }

  function requestRoleSwitch(targetRole) {
    if (targetRole === 'sadasya') { completeRoleSwitch('sadasya', ''); return; }
    openModal(`Unlock ${ROLE_INFO[targetRole].title}`, `
      <form id="pinForm">
        <div class="field"><label>Enter ${ROLE_INFO[targetRole].title} PIN</label><input class="input" id="pinInp" type="password" inputmode="numeric" required autofocus placeholder="••••" /></div>
        <button class="btn btn-yellow btn-block" type="submit">Unlock</button>
      </form>
    `);
    document.getElementById('pinForm').addEventListener('submit', (e) => {
      e.preventDefault();
      completeRoleSwitch(targetRole, document.getElementById('pinInp').value);
    });
  }

  async function completeRoleSwitch(targetRole, pin) {
    if (app.mode === 'supabase' && sb) {
      const { data, error } = await sb.rpc('verify_and_switch_mode', { p_target_mode: targetRole, p_pin: pin });
      if (error || !data || !data.ok) { showToast((data && data.error) || (error && error.message) || 'Incorrect PIN', 'error'); return; }
      await fetchAllSupabaseData();
    } else {
      if (targetRole !== 'sadasya' && pin !== DEMO_PINS[targetRole]) { showToast('Incorrect PIN', 'error'); return; }
      app.activeMode = targetRole;
    }
    if (targetRole === 'koshanayak') app.activeTab = 'admin';
    else if (app.activeTab === 'admin') app.activeTab = 'chats';
    closeModal(); updateChrome(); renderActiveTab();
    showToast(`Mode: ${ROLE_INFO[targetRole].title}`, 'success');
  }

  function openSettingsModal() {
    const approvedCount = yearExpenses().filter((e) => e.status === 'approved').length;
    openModal('Settings', `
      <div class="card">
        <div style="font-weight:800">${escapeHtml(currentUserName())}</div>
        <div class="text-muted">${app.mode === 'supabase' ? 'Supabase Connected' : 'Local Preview Mode'} · Active Year: ${app.activeYear}</div>
      </div>
      <div class="card">
        <div class="section-head" style="margin-top:0"><h3>Excel / CSV Export</h3><span class="meta">${approvedCount} approved</span></div>
        <button class="btn btn-yellow btn-block" id="exportCsvBtn" type="button">Export Approved Bills (${app.activeYear})</button>
      </div>
      <button class="btn btn-ghost btn-block mt-6" id="settingsRoleBtn" type="button">Switch Role (Koshpal / Koshanayak)</button>
      <button class="btn btn-red btn-block mt-10" id="signOutBtn" type="button">Sign Out</button>
    `);
    document.getElementById('exportCsvBtn').addEventListener('click', exportApprovedCsv);
    document.getElementById('settingsRoleBtn').addEventListener('click', openProfileRoleModal);
    document.getElementById('signOutBtn').addEventListener('click', signOut);
  }

  function exportApprovedCsv() {
    const rows = yearExpenses().filter((e) => e.status === 'approved');
    const headers = ['ID', 'Year', 'Date', 'Merchant / Title', 'Amount (INR)', 'Category', 'Paid By', 'Payment Mode', 'Vault Folder', 'Notes'];
    const lines = rows.map((e) => [e.id, e.year, e.expense_date, e.title, e.amount, e.category, e.paid_by_name, e.payment_mode, e.vault_folder || '', e.notes || ''].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
    const csv = '\uFEFF' + [headers.join(','), ...lines].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = `kurrency-approved-${app.activeYear}.csv`;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 200);
    showToast(`Exported ${rows.length} approved bill(s)`, 'success');
  }

  /* ---------- Service Worker & Safe Init ---------- */
  function registerSw() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').then((r) => r.update()).catch(() => {});
    }
  }

  async function init() {
    try {
      document.querySelectorAll('.nav-tab').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
      document.getElementById('profileRoleBtn').addEventListener('click', openProfileRoleModal);
      document.getElementById('chatMenuBtn').addEventListener('click', openChatThreeDotsMenu);
      document.getElementById('settingsBtn').addEventListener('click', openSettingsModal);
      document.getElementById('closeModalBtn').addEventListener('click', closeModal);
      document.getElementById('modalBackdrop').addEventListener('click', closeModal);
      document.getElementById('closeLightboxBtn').addEventListener('click', () => { document.getElementById('lightboxOverlay').hidden = true; });

      registerSw();
      sb = initSupabaseClient();
      if (sb) {
        sb.auth.onAuthStateChange((event) => {
          if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') handleSupabaseSession();
          if (event === 'SIGNED_OUT') showAuthGate();
        });
        await handleSupabaseSession();
      } else {
        showAuthGate();
      }
    } catch (err) {
      if (window.__kurrencyError) window.__kurrencyError(err.message || String(err));
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
