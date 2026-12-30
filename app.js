/* =====================================================================
   KURRENCY — Supabase-Powered Snapchat-Style Expense Tracker PWA
   3-Tier Sanskrit Hierarchy:
     - Sadasya (Level 1 — Member)
     - Koshpal (Level 2 — Group Head, PIN-gated)
     - Koshanayak (Level 3 — Admin, PIN-gated PURE EDITOR MODE)
   Terminology: Rina (ऋण) everywhere.
   ===================================================================== */

(function () {
  'use strict';

  const CONFIG = window.KURRENCY_CONFIG || {
    SUPABASE_URL: 'https://obscurgmbcejswwsqcyj.supabase.co',
    SUPABASE_ANON_KEY: 'PASTE_YOUR_PUBLISHABLE_KEY_HERE',
    REDIRECT_URL: 'https://krypteraaryanah2021.github.io/Kurrency/',
    RECEIPTS_BUCKET: 'receipts'
  };

  const IS_SUPABASE_CONFIGURED = Boolean(
    CONFIG.SUPABASE_URL &&
    CONFIG.SUPABASE_ANON_KEY &&
    !CONFIG.SUPABASE_ANON_KEY.includes('PASTE_YOUR_')
  );

  const LOCAL_STORE_KEY = 'kurrency_v6_local_state';
  const DEMO_PINS = { koshpal: '2222', koshanayak: '3333' };
  const PAYMENT_MODES = ['UPI', 'Bank Transfer', 'Credit Card', 'Debit Card', 'Cash'];
  const RINA_STATUSES = [
    { value: 'none', label: 'None' },
    { value: 'owed', label: 'Rina (ऋण) Owed' },
    { value: 'pending', label: 'Rina (ऋण) Pending' },
    { value: 'settled', label: 'Rina (ऋण) Settled' }
  ];

  const ROLE_INFO = {
    sadasya: { level: 1, title: 'Sadasya', badge: 'S', desc: 'Scan/upload bills, submit expenses, post Stories & track Rina (ऋण).' },
    koshpal: { level: 2, title: 'Koshpal', badge: 'KP', desc: 'Group Head (PIN-gated). Review & approve/reject pending bills in Group Chats.' },
    koshanayak: { level: 3, title: 'Koshanayak', badge: 'KN', desc: 'Pure Editor Mode (PIN-gated). Year Switch, Categories, Approvals & Exclusive Delete. Camera/bill-entry hidden.' }
  };

  const TAB_META = {
    chats: { title: 'Group Chats', theme: 'theme-light', color: '#FFFFFF' },
    camera: { title: '', theme: 'theme-dark', color: '#000000' },
    stories: { title: 'Stories', theme: 'theme-light', color: '#FFFFFF' },
    spotlight: { title: '', theme: 'theme-dark', color: '#000000' },
    admin: { title: 'Koshanayak', theme: 'theme-light', color: '#FFFFFF' }
  };

  /* ---------- Supabase Client & Live Channels ---------- */
  let sb = null;
  let realtimeChannel = null;
  let pendingChannel = null;
  let tesseractPromise = null;

  /* ---------- Application State ---------- */
  const app = {
    mode: 'auth', // 'auth' | 'pending' | 'supabase' | 'demo'
    user: null,
    profile: null,
    activeMode: 'sadasya', // 'sadasya' | 'koshpal' | 'koshanayak'
    activeTab: 'camera',
    chatFilter: 'all', // 'all' | 'pending' | 'approved' | 'rina'
    activeYear: 2026,
    availableYears: [2026, 2027],
    categories: [],
    profiles: [],
    expenses: [],
    rinaEntries: [],
    stories: [],
    chatMessages: [],
    stream: null,
    facingMode: 'environment',
    ocrStatus: '',
    ocrProgress: 0,
    ocrError: '',
    ocrFoundSummary: '',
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
      split_members: [] // [{ name, amount }]
    };
  }

  /* ---------- Local Demo Data (ONLY for 2026 Testing Sandbox; 2027+ starts 100% BLANK!) ---------- */
  function createDefaultCategories() {
    return [
      { id: 1, name: 'Groceries', icon: '🧺', color: '#2ED573', is_active: true },
      { id: 2, name: 'Food & Dining', icon: '🍽️', color: '#F23C57', is_active: true },
      { id: 3, name: 'Utilities & Bills', icon: '⚡', color: '#0FADFF', is_active: true },
      { id: 4, name: 'Transport & Fuel', icon: '🛵', color: '#9B51E0', is_active: true },
      { id: 5, name: 'Health & Medical', icon: '🏥', color: '#0FADFF', is_active: true },
      { id: 6, name: 'Education & Books', icon: '📚', color: '#9B51E0', is_active: true },
      { id: 7, name: 'Home & Essentials', icon: '🏠', color: '#2ED573', is_active: true },
      { id: 8, name: 'Rina (ऋण) Settlement', icon: '🤝', color: '#FFFC00', is_active: true },
      { id: 9, name: 'Other', icon: '🧾', color: '#656E78', is_active: true }
    ];
  }

  function createLocalDemoState() {
    const today = new Date().toISOString().slice(0, 10);
    return {
      active_year: 2026,
      available_years: [2026, 2027],
      categories: createDefaultCategories(),
      profiles: [
        { id: 'demo-owner', full_name: 'Aaryan', email: 'aaryan@kurrency.demo', role: 'koshanayak', approval_status: 'approved', avatar_url: '' },
        { id: 'demo-ananya', full_name: 'Ananya', email: 'ananya@kurrency.demo', role: 'koshpal', approval_status: 'approved', avatar_url: '' },
        { id: 'demo-rohan', full_name: 'Rohan', email: 'rohan@kurrency.demo', role: 'sadasya', approval_status: 'approved', avatar_url: '' },
        { id: 'demo-meera', full_name: 'Meera', email: 'meera@kurrency.demo', role: 'sadasya', approval_status: 'pending', avatar_url: '' }
      ],
      expenses: [
        {
          id: 101, year: 2026, title: 'Sahyadri Fresh Market', amount: 1840, expense_date: today,
          category: 'Groceries', paid_by: 'demo-owner', paid_by_name: 'Aaryan', payment_mode: 'UPI',
          notes: 'Weekly vegetables & staples', rina_status: 'none', rina_ref: '',
          receipt_url: '', split_members: [{ name: 'Aaryan', amount: 920 }, { name: 'Ananya', amount: 920 }],
          status: 'approved', created_at: new Date().toISOString()
        },
        {
          id: 102, year: 2026, title: 'Mahavitaran Electricity', amount: 2420, expense_date: today,
          category: 'Utilities & Bills', paid_by: 'demo-ananya', paid_by_name: 'Ananya', payment_mode: 'Bank Transfer',
          notes: 'Home power bill', rina_status: 'owed', rina_ref: 'Split with Rohan',
          receipt_url: '', split_members: [{ name: 'Ananya', amount: 1210 }, { name: 'Rohan', amount: 1210 }],
          status: 'pending', created_at: new Date().toISOString()
        },
        {
          id: 103, year: 2026, title: 'City Fuel Station', amount: 1150, expense_date: today,
          category: 'Transport & Fuel', paid_by: 'demo-rohan', paid_by_name: 'Rohan', payment_mode: 'UPI',
          notes: 'Commute refill', rina_status: 'pending', rina_ref: 'Half share pending',
          receipt_url: '', split_members: [{ name: 'Rohan', amount: 575 }, { name: 'Aaryan', amount: 575 }],
          status: 'pending', created_at: new Date().toISOString()
        }
      ],
      rina_entries: [
        { id: 201, year: 2026, expense_id: 102, from_name: 'Rohan', to_name: 'Ananya', amount: 1210, reference: 'Electricity split', status: 'open', nudge_count: 0, created_at: new Date().toISOString() },
        { id: 202, year: 2026, expense_id: 103, from_name: 'Aaryan', to_name: 'Rohan', amount: 575, reference: 'Fuel split', status: 'open', nudge_count: 1, created_at: new Date().toISOString() }
      ],
      daily_stories: [
        { id: 301, year: 2026, story_date: today, user_id: 'demo-owner', user_name: 'Aaryan', story_type: 'daily_spend', amount: 1840, caption: 'Groceries run completed', color: '#0FADFF', created_at: new Date().toISOString() },
        { id: 302, year: 2026, story_date: today, user_id: 'demo-ananya', user_name: 'Ananya', story_type: 'bonus', amount: 500, caption: 'Cashback win on utility bill!', color: '#2ED573', created_at: new Date().toISOString() }
      ],
      chat_messages: [
        { id: 401, year: 2026, expense_id: 102, sender_id: 'demo-ananya', sender_name: 'Ananya', message_type: 'bill', body: 'Submitted Mahavitaran Electricity (₹2,420)', created_at: new Date().toISOString() },
        { id: 402, year: 2026, expense_id: 103, sender_id: 'demo-rohan', sender_name: 'Rohan', message_type: 'bill', body: 'Submitted City Fuel Station (₹1,150)', created_at: new Date().toISOString() },
        { id: 403, year: 2026, expense_id: null, sender_id: 'demo-owner', sender_name: 'Aaryan', message_type: 'text', body: 'Welcome to Kurrency! 2026 is our sandbox; 2027 launches completely blank.', created_at: new Date().toISOString() }
      ]
    };
  }

  function loadLocalDemo() {
    try {
      const raw = localStorage.getItem(LOCAL_STORE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && p.categories) return p;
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
        expenses: app.expenses,
        rina_entries: app.rinaEntries,
        daily_stories: app.stories,
        chat_messages: app.chatMessages
      }));
    } catch (e) {
      showToast('Local storage almost full', 'error');
    }
  }

  /* ---------- Formatting & Safety Helpers ---------- */
  function fmtINR(n) {
    return '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
  }
  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function todayIso() { return new Date().toISOString().slice(0, 10); }
  function isKoshanayak() { return app.activeMode === 'koshanayak'; }
  function isKoshpalOrAbove() { return app.activeMode === 'koshpal' || app.activeMode === 'koshanayak'; }
  function currentUserName() { return (app.profile && app.profile.full_name) || 'Member'; }
  function currentUserId() { return (app.user && app.user.id) || 'demo-owner'; }

  function yearExpenses() { return app.expenses.filter((e) => Number(e.year) === Number(app.activeYear)); }
  function yearRina() { return app.rinaEntries.filter((r) => Number(r.year) === Number(app.activeYear)); }
  function yearStories() { return app.stories.filter((s) => Number(s.year) === Number(app.activeYear)); }
  function yearChats() { return app.chatMessages.filter((m) => Number(m.year) === Number(app.activeYear)); }

  function showToast(msg, type) {
    const c = document.getElementById('toastContainer');
    if (!c) return;
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.textContent = msg;
    c.appendChild(el);
    setTimeout(() => { el.remove(); }, 2700);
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

  /* ---------- Supabase Auth, Load & Realtime ---------- */
  function initSupabaseClient() {
    if (!IS_SUPABASE_CONFIGURED || !window.supabase || !window.supabase.createClient) return null;
    return window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
  }

  function enterDemoMode() {
    const d = loadLocalDemo();
    app.mode = 'demo';
    app.user = { id: 'demo-owner', email: 'demo@kurrency.app' };
    app.profile = { id: 'demo-owner', full_name: 'Aaryan', email: 'demo@kurrency.app', role: 'sadasya', active_mode: 'sadasya', approval_status: 'approved', avatar_url: '' };
    app.activeMode = 'sadasya';
    app.activeYear = Number(d.active_year) || 2026;
    app.availableYears = d.available_years || [2026, 2027];
    app.categories = d.categories || createDefaultCategories();
    app.profiles = d.profiles || [];
    app.expenses = d.expenses || [];
    app.rinaEntries = d.rina_entries || [];
    app.stories = d.daily_stories || [];
    app.chatMessages = d.chat_messages || [];
    app.activeTab = 'camera';
    hideGates();
    updateChrome();
    renderActiveTab();
  }

  function hideGates() {
    document.getElementById('authGate').hidden = true;
    document.getElementById('pendingGate').hidden = true;
  }

  function showAuthGate(message) {
    stopLiveCamera();
    app.mode = 'auth';
    document.getElementById('pendingGate').hidden = true;
    const g = document.getElementById('authGate');
    g.className = 'auth-gate yellow-top';
    g.hidden = false;
    g.innerHTML = `
      <div class="auth-logo-wrap">
        <img class="auth-logo-img" src="./icons/icon-192.png" alt="Kurrency Icon" />
        <h1 class="auth-title">Kurrency</h1>
        <p class="auth-sub">Group & personal expense tracking with OCR receipt scanning, in-chat approvals, and Rina (ऋण) clarity.</p>
      </div>

      <div class="auth-actions">
        ${IS_SUPABASE_CONFIGURED ? `
          <button class="auth-google-btn" id="googleSignInBtn" type="button">
            <span>Sign in with Google</span>
          </button>
        ` : `
          <div class="auth-note">
            <strong>Supabase setup pending:</strong> Paste your publishable key into <code>./config.js</code> (<code>SUPABASE_ANON_KEY</code>) to enable Google OAuth, Storage & Realtime sync.
          </div>
        `}
        <button class="btn btn-ghost btn-block" id="enterDemoBtn" type="button">
          ${IS_SUPABASE_CONFIGURED ? 'Preview Local Sandbox' : 'Open Kurrency (Local Mode)'}
        </button>
        ${message ? `<div class="auth-note" style="color:var(--snap-red);font-weight:700">${escapeHtml(message)}</div>` : ''}
      </div>
    `;
    const gBtn = document.getElementById('googleSignInBtn');
    if (gBtn) gBtn.addEventListener('click', signInWithGoogle);
    document.getElementById('enterDemoBtn').addEventListener('click', enterDemoMode);
  }

  async function signInWithGoogle() {
    if (!sb) return;
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: CONFIG.REDIRECT_URL }
    });
    if (error) showToast(error.message, 'error');
  }

  function showPendingGate() {
    stopLiveCamera();
    app.mode = 'pending';
    document.getElementById('authGate').hidden = true;
    const g = document.getElementById('pendingGate');
    g.className = 'auth-gate';
    g.hidden = false;
    const rejected = app.profile && app.profile.approval_status === 'rejected';
    g.innerHTML = `
      <div class="auth-logo-wrap">
        <div style="font-size:3.2rem">${rejected ? '⛔' : '⏳'}</div>
        <h1 class="auth-title" style="font-size:1.5rem">${rejected ? 'Access Rejected' : 'Pending Approval'}</h1>
        <p class="auth-sub">
          ${rejected
            ? 'Your account was rejected by Koshanayak. Contact your group admin if this was a mistake.'
            : `Signed in as <strong>${escapeHtml(app.profile ? app.profile.email : '')}</strong>. Waiting for <strong>Koshanayak (Level 3)</strong> to approve your access.`
          }
        </p>
      </div>
      <div class="auth-actions">
        <button class="btn btn-yellow btn-block" id="refreshApprovalBtn" type="button">Check Approval Status</button>
        <button class="btn btn-ghost btn-block" id="pendingSignOutBtn" type="button">Sign Out</button>
      </div>
    `;
    document.getElementById('refreshApprovalBtn').addEventListener('click', () => handleSupabaseSession());
    document.getElementById('pendingSignOutBtn').addEventListener('click', signOut);

    if (sb && app.user && !pendingChannel) {
      pendingChannel = sb.channel('pending-profile-' + app.user.id)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${app.user.id}` }, () => {
          handleSupabaseSession();
        })
        .subscribe();
    }
  }

  async function handleSupabaseSession() {
    if (!sb) return showAuthGate();
    const { data: { session }, error } = await sb.auth.getSession();
    if (error || !session || !session.user) {
      showAuthGate();
      return;
    }
    app.user = session.user;
    const { data: profile, error: pErr } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    if (pErr || !profile) {
      showAuthGate('Profile not ready yet. Make sure ./supabase/schema.sql has been executed.');
      return;
    }
    app.profile = profile;
    if (profile.approval_status !== 'approved') {
      showPendingGate();
      return;
    }
    if (pendingChannel) { sb.removeChannel(pendingChannel); pendingChannel = null; }
    app.mode = 'supabase';
    app.activeMode = profile.active_mode || 'sadasya';
    app.activeTab = isKoshanayak() ? 'admin' : 'camera';
    hideGates();
    await fetchAllSupabaseData();
    subscribeRealtime();
    updateChrome();
    renderActiveTab();
  }

  async function fetchAllSupabaseData() {
    if (!sb || app.mode !== 'supabase') return;
    const [settingsRes, catRes, profRes, expRes, rinaRes, storyRes, chatRes] = await Promise.all([
      sb.from('app_settings').select('key,value'),
      sb.from('categories').select('*').order('sort_order', { ascending: true }),
      sb.from('profiles').select('id,email,full_name,avatar_url,role,active_mode,approval_status,created_at').order('created_at', { ascending: true }),
      sb.from('expenses').select('*').order('created_at', { ascending: false }),
      sb.from('rina_entries').select('*').order('created_at', { ascending: false }),
      sb.from('daily_stories').select('*').order('created_at', { ascending: false }),
      sb.from('chat_messages').select('*').order('created_at', { ascending: true })
    ]);

    if (settingsRes.data) {
      const y = settingsRes.data.find((s) => s.key === 'active_year');
      if (y) app.activeYear = Number(y.value) || 2026;
      const yrs = settingsRes.data.find((s) => s.key === 'available_years');
      if (yrs) {
        try { app.availableYears = JSON.parse(yrs.value); } catch (e) {}
      }
    }
    if (catRes.data) app.categories = catRes.data;
    if (profRes.data) {
      app.profiles = profRes.data;
      const me = profRes.data.find((p) => p.id === app.user.id);
      if (me) {
        app.profile = me;
        app.activeMode = me.active_mode || 'sadasya';
      }
    }
    if (expRes.data) app.expenses = expRes.data;
    if (rinaRes.data) app.rinaEntries = rinaRes.data;
    if (storyRes.data) app.stories = storyRes.data;
    if (chatRes.data) app.chatMessages = chatRes.data;
  }

  function subscribeRealtime() {
    if (!sb || realtimeChannel) return;
    realtimeChannel = sb.channel('kurrency-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, reloadAndRender)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages' }, reloadAndRender)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_stories' }, reloadAndRender)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rina_entries' }, reloadAndRender)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, reloadAndRender)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, reloadAndRender)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, reloadAndRender)
      .subscribe();
  }

  let reloadDebounce = null;
  function reloadAndRender() {
    clearTimeout(reloadDebounce);
    reloadDebounce = setTimeout(async () => {
      await fetchAllSupabaseData();
      updateChrome();
      renderActiveTab();
    }, 180);
  }

  async function signOut() {
    stopLiveCamera();
    if (realtimeChannel && sb) { sb.removeChannel(realtimeChannel); realtimeChannel = null; }
    if (pendingChannel && sb) { sb.removeChannel(pendingChannel); pendingChannel = null; }
    if (sb && app.mode === 'supabase') {
      await sb.auth.signOut();
    }
    app.user = null;
    app.profile = null;
    app.activeMode = 'sadasya';
    closeModal();
    showAuthGate();
  }

  /* ---------- Chrome & Tab Switching (Hides Camera in Koshanayak Mode!) ---------- */
  function updateChrome() {
    // STRICT RULE: In Koshanayak pure editor mode, camera/bill-entry is COMPLETELY HIDDEN!
    const kn = isKoshanayak();
    if (kn && app.activeTab === 'camera') app.activeTab = 'admin';
    if (!kn && app.activeTab === 'admin') app.activeTab = 'camera';

    document.getElementById('navCameraTab').hidden = kn;
    document.getElementById('navAdminTab').hidden = !kn;

    const meta = TAB_META[app.activeTab] || TAB_META.stories;
    const shell = document.getElementById('appShell');
    shell.className = 'app-shell ' + meta.theme;
    document.getElementById('headerTitle').textContent = meta.title;
    document.getElementById('themeColorMeta').setAttribute('content', meta.color);
    document.getElementById('headerYearText').textContent = String(app.activeYear);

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

    const pendingUsers = app.profiles.filter((p) => p.approval_status === 'pending').length;
    const adminBadge = document.getElementById('adminBadge');
    adminBadge.textContent = pendingUsers + pendingBills;
    adminBadge.hidden = (pendingUsers + pendingBills) === 0;

    document.querySelectorAll('.nav-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === app.activeTab);
    });
    document.querySelectorAll('.tab-view').forEach((s) => {
      s.classList.toggle('active', s.id === 'tab-' + app.activeTab);
    });
  }

  function switchTab(tabId) {
    if (isKoshanayak() && tabId === 'camera') {
      showToast('Camera is hidden in Koshanayak editor mode', 'error');
      return;
    }
    if (tabId !== 'camera') stopLiveCamera();
    app.activeTab = tabId;
    updateChrome();
    renderActiveTab();
  }

  function renderActiveTab() {
    switch (app.activeTab) {
      case 'chats': renderChatsTab(); break;
      case 'camera': renderCameraTab(); break;
      case 'stories': renderStoriesTab(); break;
      case 'spotlight': renderSpotlightTab(); break;
      case 'admin': renderAdminTab(); break;
    }
  }

  /* =====================================================================
     TAB 1 — GROUP CHATS, IN-CHAT APPROVALS ("New Snap") & RINA (ऋण)
     ===================================================================== */
  function renderChatsTab() {
    const el = document.getElementById('tab-chats');
    const exps = yearExpenses();
    const pending = exps.filter((e) => e.status === 'pending');
    const approved = exps.filter((e) => e.status === 'approved');
    const rinas = yearRina();
    const chats = yearChats();

    let html = `
      <div class="chat-toolbar">
        <div class="chip-row">
          <button class="chip ${app.chatFilter === 'all' ? 'active' : ''}" data-cf="all">All</button>
          <button class="chip ${app.chatFilter === 'pending' ? 'active' : ''}" data-cf="pending">New Snap (${pending.length})</button>
          <button class="chip ${app.chatFilter === 'approved' ? 'active' : ''}" data-cf="approved">Approved (${approved.length})</button>
          <button class="chip ${app.chatFilter === 'rina' ? 'active' : ''}" data-cf="rina">Rina (ऋण) (${rinas.filter((r) => r.status === 'open').length})</button>
        </div>
      </div>
    `;

    // Empty Year State (e.g., 2027+ starts completely blank!)
    if (!exps.length && !chats.length && !rinas.length) {
      html += `<div class="empty-state">Year <strong>${app.activeYear}</strong> is completely blank.<br/>No legacy or mock records.</div>`;
    }

    const camSvg = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`;
    const showCamBtn = !isKoshanayak();

    // Submitted Bills with "New Snap" indicator
    if (app.chatFilter === 'all' || app.chatFilter === 'pending') {
      if (pending.length) {
        html += `<div class="chat-section-label">Pending Bills · New Snap</div>`;
        html += pending.map((tx) => `
          <div class="chat-row">
            <button class="chat-row-tap" data-open-bill="${tx.id}" type="button">
              <div class="chat-avatar-ring red">
                <div class="chat-avatar-inner">
                  ${tx.receipt_url ? `<img src="${escapeHtml(tx.receipt_url)}" alt="" />` : '🧾'}
                </div>
              </div>
              <div class="chat-main">
                <div class="chat-name">${escapeHtml(tx.title)}</div>
                <div class="chat-sub unread">
                  <span class="new-snap-sq"></span>
                  <span>New Snap • ${escapeHtml(tx.paid_by_name)} • ${escapeHtml(tx.category)}</span>
                </div>
              </div>
            </button>
            <div class="chat-right num">
              <span>${fmtINR(tx.amount)}</span>
              ${showCamBtn ? `<button class="chat-cam-btn" data-jump-camera type="button" title="Scan bill" aria-label="Open OCR Camera">${camSvg}</button>` : ''}
            </div>
          </div>
        `).join('');
      } else if (app.chatFilter === 'pending') {
        html += `<div class="empty-state">No pending bills awaiting review.</div>`;
      }
    }

    // Approved Bills
    if (app.chatFilter === 'all' || app.chatFilter === 'approved') {
      if (approved.length) {
        html += `<div class="chat-section-label">Approved Bills</div>`;
        html += approved.map((tx) => `
          <div class="chat-row">
            <button class="chat-row-tap" data-open-bill="${tx.id}" type="button">
              <div class="chat-avatar-ring green">
                <div class="chat-avatar-inner">
                  ${tx.receipt_url ? `<img src="${escapeHtml(tx.receipt_url)}" alt="" />` : '✅'}
                </div>
              </div>
              <div class="chat-main">
                <div class="chat-name">${escapeHtml(tx.title)}</div>
                <div class="chat-sub">
                  <span class="status-sq green"></span>
                  <span>Approved • ${escapeHtml(tx.expense_date)} • ${escapeHtml(tx.paid_by_name)}</span>
                </div>
              </div>
            </button>
            <div class="chat-right num">
              <span>${fmtINR(tx.amount)}</span>
              ${showCamBtn ? `<button class="chat-cam-btn" data-jump-camera type="button" title="Scan bill" aria-label="Open OCR Camera">${camSvg}</button>` : ''}
            </div>
          </div>
        `).join('');
      } else if (app.chatFilter === 'approved') {
        html += `<div class="empty-state">No approved bills in ${app.activeYear}.</div>`;
      }
    }

    // Rina (ऋण) Tracker
    if (app.chatFilter === 'all' || app.chatFilter === 'rina') {
      html += `<div class="chat-section-label">Rina (ऋण) Ledger</div>`;
      if (rinas.length) {
        html += rinas.map((r) => `
          <button class="chat-row" data-open-rina="${r.id}" type="button">
            <div class="chat-avatar-ring ${r.status === 'open' ? 'red' : 'blue'}">
              <div class="chat-avatar-inner">ऋ</div>
            </div>
            <div class="chat-main">
              <div class="chat-name">${escapeHtml(r.from_name)} → ${escapeHtml(r.to_name)}</div>
              <div class="chat-sub ${r.status === 'open' ? 'unread' : ''}">
                <span class="status-sq ${r.status === 'open' ? 'red' : 'blue'}"></span>
                <span>${r.status === 'open' ? 'Rina (ऋण) pending' : 'Settled'} • ${escapeHtml(r.reference || 'Split')}</span>
              </div>
            </div>
            <div class="chat-right num">${fmtINR(r.amount)}</div>
          </button>
        `).join('');
      } else {
        html += `<div class="empty-state" style="padding:18px">Zero Rina (ऋण) entries in ${app.activeYear}.</div>`;
      }
    }

    // Group Chat Messages
    if (app.chatFilter === 'all') {
      html += `<div class="chat-section-label">Group Thread (${app.activeYear})</div>`;
      html += `<div style="padding:6px 14px">`;
      html += chats.map((m) => `
        <div class="chat-bubble ${m.sender_id === currentUserId() ? 'outgoing' : 'incoming'}">
          <div class="sender">${escapeHtml(m.sender_name)}${m.message_type === 'bill' ? ' · New Snap' : ''}</div>
          <div>${escapeHtml(m.body)}</div>
        </div>
      `).join('') || `<div class="text-muted" style="padding:10px 0">Start a conversation below.</div>`;
      html += `</div>
        <form class="chat-composer" id="chatSendForm">
          ${showCamBtn ? `<button class="chat-cam-btn" data-jump-camera type="button" title="Scan receipt" aria-label="Open OCR Camera">${camSvg}</button>` : ''}
          <input class="input" id="chatMsgInput" type="text" placeholder="Message group..." required />
          <button class="btn btn-blue btn-sm" type="submit">Send</button>
        </form>
      `;
    }

    el.innerHTML = html;

    el.querySelectorAll('[data-cf]').forEach((b) => b.addEventListener('click', () => { app.chatFilter = b.dataset.cf; renderChatsTab(); }));
    el.querySelectorAll('[data-open-bill]').forEach((b) => b.addEventListener('click', () => openBillDetailSheet(Number(b.dataset.openBill))));
    el.querySelectorAll('[data-open-rina]').forEach((b) => b.addEventListener('click', () => openRinaSheet(Number(b.dataset.openRina))));
    el.querySelectorAll('[data-jump-camera]').forEach((b) => b.addEventListener('click', () => switchTab('camera')));
    const sendForm = document.getElementById('chatSendForm');
    if (sendForm) sendForm.addEventListener('submit', handleSendChat);
  }

  async function handleSendChat(e) {
    e.preventDefault();
    const inp = document.getElementById('chatMsgInput');
    const body = inp.value.trim();
    if (!body) return;
    inp.value = '';
    if (app.mode === 'supabase' && sb) {
      const { error } = await sb.from('chat_messages').insert({
        year: app.activeYear, sender_id: currentUserId(), sender_name: currentUserName(), message_type: 'text', body
      });
      if (error) { showToast(error.message, 'error'); return; }
      await fetchAllSupabaseData();
    } else {
      app.chatMessages.push({ id: Date.now(), year: app.activeYear, expense_id: null, sender_id: currentUserId(), sender_name: currentUserName(), message_type: 'text', body, created_at: new Date().toISOString() });
      persistLocalDemo();
    }
    renderChatsTab();
  }

  function openBillDetailSheet(billId) {
    const tx = app.expenses.find((e) => Number(e.id) === Number(billId));
    if (!tx) return;
    const canReview = isKoshpalOrAbove();
    const canDelete = isKoshanayak();
    const splits = Array.isArray(tx.split_members) ? tx.split_members : [];

    openModal(tx.title, `
      ${tx.receipt_url ? `<img class="receipt-thumb" id="billThumbImg" src="${escapeHtml(tx.receipt_url)}" alt="Receipt" style="margin-bottom:12px" />` : ''}
      <div class="card-subtle">
        <div class="row-between">
          <span class="badge ${tx.status === 'approved' ? 'badge-green' : tx.status === 'rejected' ? 'badge-gray' : 'badge-red'}">
            ${tx.status === 'pending' ? 'New Snap · Pending' : tx.status.toUpperCase()}
          </span>
          <span class="badge badge-yellow">${escapeHtml(tx.payment_mode)}</span>
        </div>
        <div class="num" style="font-size:2rem;font-weight:900;margin:6px 0">${fmtINR(tx.amount)}</div>
        <div class="text-muted">${escapeHtml(tx.category)} · ${escapeHtml(tx.expense_date)} · Paid by <strong>${escapeHtml(tx.paid_by_name)}</strong></div>
        ${tx.notes ? `<div style="font-size:0.82rem;margin-top:8px">${escapeHtml(tx.notes)}</div>` : ''}
        ${tx.rina_status && tx.rina_status !== 'none' ? `<div class="mt-6"><span class="badge badge-purple">Rina (ऋण): ${escapeHtml(tx.rina_status)} ${tx.rina_ref ? '· ' + escapeHtml(tx.rina_ref) : ''}</span></div>` : ''}
        ${splits.length ? `<div class="mt-6 text-muted">Split: ${splits.map((s) => `${escapeHtml(s.name)} ${fmtINR(s.amount)}`).join(' · ')}</div>` : ''}
      </div>

      ${canReview && tx.status === 'pending' ? `
        <div class="field-row">
          <button class="btn btn-red" id="rejectBillBtn" type="button">Reject</button>
          <button class="btn btn-green" id="approveBillBtn" type="button">Approve</button>
        </div>
      ` : ''}

      ${canDelete ? `<button class="btn btn-red btn-block mt-10" id="deleteBillBtn" type="button">Delete Bill (Koshanayak Only)</button>` : ''}
    `);

    const thumb = document.getElementById('billThumbImg');
    if (thumb) thumb.addEventListener('click', () => openLightbox(tx.receipt_url));

    const ap = document.getElementById('approveBillBtn');
    const rj = document.getElementById('rejectBillBtn');
    const dl = document.getElementById('deleteBillBtn');
    if (ap) ap.addEventListener('click', () => reviewBill(tx.id, 'approved'));
    if (rj) rj.addEventListener('click', () => reviewBill(tx.id, 'rejected'));
    if (dl) dl.addEventListener('click', () => deleteBillExclusive(tx.id));
  }

  async function reviewBill(billId, status) {
    if (!isKoshpalOrAbove()) { showToast('Requires Koshpal or Koshanayak', 'error'); return; }
    if (app.mode === 'supabase' && sb) {
      const { error } = await sb.from('expenses').update({
        status, reviewed_by: currentUserId(), reviewed_at: new Date().toISOString()
      }).eq('id', billId);
      if (error) { showToast(error.message, 'error'); return; }
      await sb.from('chat_messages').insert({
        year: app.activeYear, expense_id: billId, sender_id: currentUserId(), sender_name: currentUserName(),
        message_type: 'status', body: `${ROLE_INFO[app.activeMode].title} ${status} bill #${billId}`
      });
      await fetchAllSupabaseData();
    } else {
      const tx = app.expenses.find((e) => Number(e.id) === Number(billId));
      if (tx) tx.status = status;
      app.chatMessages.push({ id: Date.now(), year: app.activeYear, expense_id: billId, sender_id: currentUserId(), sender_name: currentUserName(), message_type: 'status', body: `${ROLE_INFO[app.activeMode].title} ${status} bill #${billId}`, created_at: new Date().toISOString() });
      persistLocalDemo();
    }
    closeModal(); updateChrome(); renderActiveTab();
    showToast(`Bill ${status}`, status === 'approved' ? 'success' : '');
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
      app.chatMessages = app.chatMessages.filter((m) => Number(m.expense_id) !== Number(billId));
      persistLocalDemo();
    }
    closeModal(); updateChrome(); renderActiveTab();
    showToast('Bill deleted');
  }

  function openRinaSheet(rinaId) {
    const r = app.rinaEntries.find((x) => Number(x.id) === Number(rinaId));
    if (!r) return;
    openModal('Rina (ऋण) Entry', `
      <div class="card-subtle">
        <div class="row-between"><strong>${escapeHtml(r.from_name)} → ${escapeHtml(r.to_name)}</strong><span class="badge ${r.status === 'settled' ? 'badge-blue' : 'badge-red'}">${r.status === 'settled' ? 'Settled' : 'Open'}</span></div>
        <div class="num" style="font-size:1.9rem;font-weight:900;margin:6px 0">${fmtINR(r.amount)}</div>
        <div class="text-muted">${escapeHtml(r.reference || 'Expense split')} · Reminded ${r.nudge_count || 0}×</div>
      </div>
      ${r.status === 'open' ? `
        <div class="field-row">
          <button class="btn btn-yellow" id="nudgeRinaBtn" type="button">Remind</button>
          <button class="btn btn-blue" id="settleRinaBtn" type="button">Mark Settled</button>
        </div>
      ` : ''}
    `);
    const nb = document.getElementById('nudgeRinaBtn');
    const sbBtn = document.getElementById('settleRinaBtn');
    if (nb) nb.addEventListener('click', async () => {
      const msg = `Friendly Kurrency reminder: Hi ${r.from_name}, Rina (ऋण) of ${fmtINR(r.amount)} to ${r.to_name} (${r.reference || 'split'}) is pending.`;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(msg).catch(() => {});
      if (app.mode === 'supabase' && sb) {
        await sb.from('rina_entries').update({ nudge_count: (r.nudge_count || 0) + 1, last_nudged_at: new Date().toISOString() }).eq('id', r.id);
        await fetchAllSupabaseData();
      } else {
        r.nudge_count = (r.nudge_count || 0) + 1;
        persistLocalDemo();
      }
      closeModal(); renderChatsTab();
      showToast('Reminder copied!', 'success');
    });
    if (sbBtn) sbBtn.addEventListener('click', async () => {
      if (app.mode === 'supabase' && sb) {
        await sb.from('rina_entries').update({ status: 'settled' }).eq('id', r.id);
        await fetchAllSupabaseData();
      } else {
        r.status = 'settled';
        persistLocalDemo();
      }
      closeModal(); renderChatsTab();
      showToast('Rina (ऋण) settled', 'success');
    });
  }

  /* =====================================================================
     TAB 2 — REAL CAMERA / GALLERY OCR SCANNER (Exact 10-Field Pop-up)
     NO fake preset buttons, NO Hotspot tags!
     ===================================================================== */
  function renderCameraTab() {
    if (isKoshanayak()) { switchTab('admin'); return; }
    const el = document.getElementById('tab-camera');
    el.innerHTML = `
      <div class="camera-stage">
        <video class="camera-video" id="cameraVideo" autoplay playsinline muted style="display:${app.stream ? 'block' : 'none'}"></video>
        ${app.draft.receipt_data_url && !app.stream ? `<img class="camera-preview-img" src="${app.draft.receipt_data_url}" alt="Receipt" />` : ''}

        ${app.ocrStatus ? `
          <div class="ocr-progress-pill" role="status" aria-live="polite">
            <div class="ocr-progress-label" id="ocrProgressLabel">${escapeHtml(app.ocrStatus)}</div>
            <div class="ocr-progress-track"><div class="ocr-progress-bar" id="ocrProgressBar" style="width:${Math.max(6, Math.min(100, app.ocrProgress || 0))}%"></div></div>
          </div>
        ` : ''}

        <div class="camera-guide ${app.ocrStatus ? 'scanning' : ''}" id="cameraGuide">
          <span class="corner tl"></span><span class="corner tr"></span>
          <span class="corner bl"></span><span class="corner br"></span>
          <span class="scan-beam"></span>
          ${!app.stream && !app.draft.receipt_data_url ? `
            <div style="color:#fff;font-weight:800;font-size:0.95rem">Scan Receipt</div>
            <div style="color:rgba(255,255,255,0.72);font-size:0.74rem;margin-top:4px">Capture photo or choose from gallery</div>
          ` : ''}
        </div>

        <div class="camera-bottom-dock">
          <button class="manual-entry-link" id="openManualFormBtn" type="button">Enter 10-field bill form</button>
          <div class="shutter-row">
            <label class="cam-side-btn" title="Gallery / Camera File Upload" style="cursor:pointer">
              <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
              <input type="file" id="galleryFileInput" accept="image/*" capture="environment" hidden />
            </label>

            <button class="snap-shutter" id="captureShutterBtn" type="button" aria-label="Capture receipt"></button>

            <button class="cam-side-btn" id="flipCamBtn" type="button" title="Toggle / Flip Camera">
              <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.1"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;

    if (app.stream) {
      const v = document.getElementById('cameraVideo');
      if (v) v.srcObject = app.stream;
    }

    document.getElementById('galleryFileInput').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) processReceiptFile(f);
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

    document.getElementById('openManualFormBtn').addEventListener('click', () => {
      app.draft = createEmptyDraft();
      app.draft.paid_by_name = currentUserName();
      app.draft.category = (app.categories[0] && app.categories[0].name) || 'Other';
      app.ocrError = '';
      app.ocrFoundSummary = '';
      openTenFieldBillModal();
    });
  }

  async function startLiveCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Live camera unavailable — use file/camera upload button', 'error');
      const fi = document.getElementById('galleryFileInput');
      if (fi) fi.click();
      return;
    }
    try {
      app.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: app.facingMode, width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      renderCameraTab();
    } catch (e) {
      showToast('Camera permission denied (' + (e && e.message ? e.message : 'blocked') + ') — use upload button', 'error');
    }
  }

  function stopLiveCamera() {
    if (app.stream) {
      app.stream.getTracks().forEach((t) => t.stop());
      app.stream = null;
    }
  }

  function dataUrlToBlob(dataUrl) {
    const parts = dataUrl.split(',');
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const binary = atob(parts[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  function captureFrameFromVideo() {
    const v = document.getElementById('cameraVideo');
    if (!v || !v.videoWidth || !v.videoHeight) {
      showToast('Camera frame not ready yet — wait a second and tap shutter again', 'error');
      return;
    }
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1400 / v.videoWidth);
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    canvas.getContext('2d').drawImage(v, 0, 0, canvas.width, canvas.height);
    const frameDataUrl = canvas.toDataURL('image/jpeg', 0.88);
    stopLiveCamera();

    if (canvas.toBlob) {
      canvas.toBlob((blob) => {
        const finalBlob = blob || dataUrlToBlob(frameDataUrl);
        const file = new File([finalBlob], `receipt-${Date.now()}.jpg`, { type: 'image/jpeg' });
        processReceiptFile(file, frameDataUrl);
      }, 'image/jpeg', 0.88);
    } else {
      const file = new File([dataUrlToBlob(frameDataUrl)], `receipt-${Date.now()}.jpg`, { type: 'image/jpeg' });
      processReceiptFile(file, frameDataUrl);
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

  function loadTesseract() {
    if (window.Tesseract && typeof window.Tesseract.recognize === 'function') {
      return Promise.resolve(window.Tesseract);
    }
    if (tesseractPromise) return tesseractPromise;
    tesseractPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
      s.async = true;
      s.onload = () => {
        if (window.Tesseract && typeof window.Tesseract.recognize === 'function') resolve(window.Tesseract);
        else { tesseractPromise = null; reject(new Error('Tesseract.js loaded without recognize() API')); }
      };
      s.onerror = () => {
        tesseractPromise = null; // Allow clean retry on next scan!
        reject(new Error('Could not load Tesseract.js from CDN (check internet connection)'));
      };
      document.head.appendChild(s);
    });
    return tesseractPromise;
  }

  /* High-contrast grayscale preprocessing for crisp receipt OCR */
  function preprocessReceiptImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          const srcW = img.naturalWidth || img.width;
          const srcH = img.naturalHeight || img.height;
          if (!srcW || !srcH) { reject(new Error('Invalid image dimensions')); return; }

          // Scale to optimal receipt OCR resolution (900px min if small, 1400px max if huge)
          let targetW = srcW;
          if (srcW > 1400) targetW = 1400;
          else if (srcW < 900) targetW = Math.min(1200, Math.round(srcW * 2));
          const targetH = Math.round(srcH * (targetW / srcW));

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, targetW, targetH);

          const imgData = ctx.getImageData(0, 0, targetW, targetH);
          const d = imgData.data;
          const pixelCount = targetW * targetH;
          const grays = new Uint8Array(pixelCount);
          const hist = new Uint32Array(256);

          // Step 1: Luminance grayscale
          for (let i = 0, p = 0; i < d.length; i += 4, p++) {
            const g = Math.min(255, Math.max(0, Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2])));
            grays[p] = g;
            hist[g]++;
          }

          // Step 2: 2%-98% percentile contrast stretch (handles dim lighting / thermal fade)
          const lowCut = Math.floor(pixelCount * 0.02);
          const highCut = Math.floor(pixelCount * 0.98);
          let acc = 0, minG = 0, maxG = 255;
          for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= lowCut) { minG = v; break; } }
          acc = 0;
          for (let v = 255; v >= 0; v--) { acc += (hist[v]); if (acc >= pixelCount - highCut) { maxG = v; break; } }
          const range = Math.max(20, maxG - minG);

          // Step 3: Apply high-contrast S-curve push around midpoint for crisp ink vs paper
          for (let i = 0, p = 0; i < d.length; i += 4, p++) {
            let norm = (grays[p] - minG) / range;
            norm = Math.max(0, Math.min(1, norm));
            // Boost contrast cleanly without harsh clipping that drops thin characters
            const contrasted = norm < 0.5
              ? Math.pow(norm * 2, 1.35) / 2
              : 1 - Math.pow((1 - norm) * 2, 1.35) / 2;
            const out = Math.round(contrasted * 255);
            d[i] = out;
            d[i + 1] = out;
            d[i + 2] = out;
            d[i + 3] = 255;
          }

          ctx.putImageData(imgData, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error('Could not decode receipt image for OCR preprocessing'));
      img.src = dataUrl;
    });
  }

  /* Regex & Heuristic Receipt Parser -> Auto-fills 10-field pop-up */
  function parseReceiptOcr(text) {
    const raw = String(text || '').replace(/\r/g, '');
    const lines = raw.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const out = {};

    // 1. Title / Merchant: first clean non-numeric header line (skip invoice boilerplate)
    const boilerplate = /^(tax\s*invoice|invoice|cash\s*memo|bill\s*(of\s*supply)?|receipt|original|duplicate|triplicate|welcome|thank\s*you|gstin|gst\s*no|cin\s*no|fssai|pan\s*no|tel|phone|mob|ph\.|email|www\.|http|date|time|table|token|order\s*no|bill\s*no|sr\.?\s*no)/i;
    for (const line of lines) {
      if (line.length < 3 || line.length > 52) continue;
      if (boilerplate.test(line)) continue;
      if (/^[\d\s\-/:.,*#=+|₹$]+$/.test(line)) continue;
      if (/\b\d{2}[-/.]\d{2}[-/.]\d{2,4}\b/.test(line)) continue;
      const letters = (line.match(/[A-Za-z]/g) || []).length;
      if (letters >= 3) {
        out.title = line.replace(/^[^A-Za-z]+/, '').slice(0, 48).trim();
        break;
      }
    }

    // 2. Amount (₹): prioritize Grand Total / Net / Total / Amount / Rs / ₹ / INR
    const parseMoneyNums = (str) => {
      const cleaned = str.replace(/(\d)\s+(?=\d{2}\b)/g, '$1.'); // occasional OCR space instead of decimal
      const matches = [...cleaned.matchAll(/(?:₹|rs\.?|inr)?\s*([0-9]{1,3}(?:,[0-9]{2,3})+(?:\.[0-9]{1,2})?|[0-9]{1,6}(?:\.[0-9]{1,2})?)/gi)];
      return matches
        .map((m) => parseFloat(m[1].replace(/,/g, '')))
        .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 5000000);
    };

    const priorityRegex = /(grand\s*total|net\s*payable|net\s*amount|amount\s*payable|amount\s*paid|total\s*payable|total\s*amount|bill\s*amount|total\s*due|final\s*total|\bnet\b|\btotal\b|\bamount\b)/i;
    const skipTotalRegex = /(sub\s*total|subtotal|cgst|sgst|igst|discount|saved|items?|qty|quantity|gstin|phone|mobile|bill\s*no|invoice\s*no|order\s*no|ref\s*no)/i;
    const currencyRegex = /(?:₹|rs\.?|inr)\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/gi;

    let priorityAmounts = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!priorityRegex.test(line) || skipTotalRegex.test(line)) continue;
      let nums = parseMoneyNums(line);
      // Often label is on line i and value is on line i+1
      if (!nums.length && lines[i + 1]) nums = parseMoneyNums(lines[i + 1]);
      if (nums.length) priorityAmounts.push(nums[nums.length - 1]);
    }

    if (priorityAmounts.length) {
      out.amount = Math.max(...priorityAmounts);
    } else {
      const currMatches = [...raw.matchAll(currencyRegex)]
        .map((m) => parseFloat(m[1].replace(/,/g, '')))
        .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 5000000);
      if (currMatches.length) out.amount = Math.max(...currMatches);
    }

    // 3. Date: ISO, DD/MM/YYYY, DD-MM-YYYY, DD.MM.YY, written month ("30 Dec 2026")
    const MONTHS = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
    const toValidIso = (yyyy, mm, dd) => {
      const y = Number(yyyy), m = Number(mm), d = Number(dd);
      if (y < 2020 || y > 2099 || m < 1 || m > 12 || d < 1 || d > 31) return '';
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    };

    const iso = raw.match(/\b(20\d{2})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])\b/);
    const dmy4 = raw.match(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](20\d{2})\b/);
    const dmy2 = raw.match(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](\d{2})\b/);
    const textDate1 = raw.match(/\b(0?[1-9]|[12]\d|3[01])[\s\-,.]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-,.]*(20\d{2}|\d{2})\b/i);
    const textDate2 = raw.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-,.]*(0?[1-9]|[12]\d|3[01])[\s\-,.]*(20\d{2}|\d{2})\b/i);

    if (iso) out.expense_date = toValidIso(iso[1], iso[2], iso[3]);
    else if (dmy4) out.expense_date = toValidIso(dmy4[3], dmy4[2], dmy4[1]);
    else if (dmy2) out.expense_date = toValidIso('20' + dmy2[3], dmy2[2], dmy2[1]);
    else if (textDate1) {
      const yr = textDate1[3].length === 2 ? '20' + textDate1[3] : textDate1[3];
      out.expense_date = toValidIso(yr, MONTHS[textDate1[2].toLowerCase().slice(0, 3)], textDate1[1]);
    } else if (textDate2) {
      const yr = textDate2[3].length === 2 ? '20' + textDate2[3] : textDate2[3];
      out.expense_date = toValidIso(yr, MONTHS[textDate2[1].toLowerCase().slice(0, 3)], textDate2[2]);
    }

    // 4. Payment Mode heuristic
    if (/\b(upi|gpay|google\s*pay|phonepe|paytm|bhim|utr)\b/i.test(raw)) out.payment_mode = 'UPI';
    else if (/\b(credit\s*card|visa|mastercard|amex|rupay\s*credit)\b/i.test(raw)) out.payment_mode = 'Credit Card';
    else if (/\b(debit\s*card|atm\s*card)\b/i.test(raw)) out.payment_mode = 'Debit Card';
    else if (/\b(neft|imps|rtgs|net\s*bank|bank\s*transfer)\b/i.test(raw)) out.payment_mode = 'Bank Transfer';
    else if (/\bcash\b/i.test(raw)) out.payment_mode = 'Cash';

    // 5. Notes / Description: clean extracted OCR text summary (short preview)
    const refMatch = raw.match(/(?:utr|upi\s*ref|ref(?:\s*no\.?)?|rrn|inv(?:oice)?\s*(?:no\.?|#))[:\s#\-]*([A-Z0-9\-\/]{4,22})/i);
    const previewLines = lines
      .filter((l) => l !== out.title && l.length >= 4 && !/^[=\-*_~]+$/.test(l))
      .slice(0, 5)
      .join(' | ');
    const notesParts = [];
    if (refMatch) notesParts.push(`Ref: ${refMatch[1]}`);
    if (previewLines) notesParts.push(previewLines.slice(0, 190));
    if (notesParts.length) out.notes = notesParts.join(' — ');

    return out;
  }

  async function processReceiptFile(file, existingDataUrl) {
    app.draft = createEmptyDraft();
    app.draft.paid_by_name = currentUserName();
    app.draft.category = (app.categories[0] && app.categories[0].name) || 'Other';
    app.draft.receipt_blob = file;
    app.ocrError = '';
    app.ocrFoundSummary = '';

    try {
      app.draft.receipt_data_url = existingDataUrl || await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result);
        r.onerror = () => rej(new Error('Could not read image file'));
        r.readAsDataURL(file);
      });

      app.ocrStatus = 'Preparing receipt image...';
      app.ocrProgress = 8;
      renderCameraTab();

      // Pre-process to high-contrast grayscale canvas image before OCR
      const grayscaleDataUrl = await preprocessReceiptImage(app.draft.receipt_data_url);
      setOcrProgress('Loading OCR engine...', 18);

      const Tesseract = await loadTesseract();
      setOcrProgress('Scanning receipt... 0%', 24);

      const result = await Tesseract.recognize(grayscaleDataUrl, 'eng', {
        logger: (m) => {
          if (!m || !m.status) return;
          if (m.status === 'loading tesseract core') {
            setOcrProgress('Loading OCR core...', 22);
          } else if (m.status === 'loading language traineddata') {
            setOcrProgress(`Loading English model... ${Math.round((m.progress || 0) * 100)}%`, 25 + (m.progress || 0) * 20);
          } else if (m.status === 'recognizing text') {
            const p = Math.round((m.progress || 0) * 100);
            setOcrProgress(`Scanning receipt... ${p}%`, 45 + (m.progress || 0) * 53);
          }
        }
      });

      const extractedText = result && result.data ? String(result.data.text || '').trim() : '';
      if (!extractedText) {
        app.ocrError = 'OCR completed, but no readable text was detected in this photo. Try brighter lighting or fill the fields below.';
        showToast('No readable text detected — review manually', 'error');
      } else {
        const parsed = parseReceiptOcr(extractedText);
        const found = [];
        if (parsed.title) { app.draft.title = parsed.title; found.push('Merchant'); }
        if (parsed.amount) { app.draft.amount = String(parsed.amount); found.push(`₹${parsed.amount}`); }
        if (parsed.expense_date) { app.draft.expense_date = parsed.expense_date; found.push('Date'); }
        if (parsed.payment_mode) { app.draft.payment_mode = parsed.payment_mode; found.push(parsed.payment_mode); }
        if (parsed.notes) { app.draft.notes = parsed.notes; found.push('Notes'); }

        if (found.length) {
          app.ocrFoundSummary = `Extracted: ${found.join(' • ')}`;
          showToast(`OCR extracted ${found.join(', ')}`, 'success');
        } else {
          app.draft.notes = extractedText.replace(/\s+/g, ' ').slice(0, 220);
          app.ocrError = 'Text was read into Notes, but Title/Amount could not be confidently matched. Please verify before submitting.';
          showToast('Partial OCR read — please verify fields', 'error');
        }
      }
    } catch (err) {
      const msg = (err && err.message) ? err.message : String(err || 'Unknown OCR failure');
      app.ocrError = `OCR failed: ${msg}`;
      console.error('[Kurrency OCR Error]', err);
      showToast(`OCR failed: ${msg}`, 'error');
    } finally {
      app.ocrStatus = '';
      app.ocrProgress = 0;
      renderCameraTab();
      openTenFieldBillModal();
    }
  }

  /* EXACT 10-FIELD OCR BILL POP-UP */
  function openTenFieldBillModal() {
    const d = app.draft;
    const activeCats = app.categories.filter((c) => c.is_active !== false);
    const approvedMembers = app.profiles.filter((p) => p.approval_status === 'approved');
    const selectedMap = {};
    (d.split_members || []).forEach((sm) => { selectedMap[sm.name] = sm.amount; });

    openModal('Submit Expense (10 Fields)', `
      ${app.ocrError ? `<div class="ocr-notice error">${escapeHtml(app.ocrError)}</div>` : ''}
      ${!app.ocrError && app.ocrFoundSummary ? `<div class="ocr-notice ok">${escapeHtml(app.ocrFoundSummary)}</div>` : ''}
      <form id="tenFieldForm">
        <!-- 1. Title / Merchant -->
        <div class="field">
          <label>1. Title / Merchant *</label>
          <input class="input" id="f1Title" type="text" required value="${escapeHtml(d.title)}" placeholder="Merchant or bill title" />
        </div>

        <div class="field-row">
          <!-- 2. Amount (₹) -->
          <div class="field">
            <label>2. Amount (₹) *</label>
            <input class="input num" id="f2Amount" type="number" step="0.01" min="0" required value="${escapeHtml(d.amount)}" placeholder="0" />
          </div>
          <!-- 3. Date -->
          <div class="field">
            <label>3. Date *</label>
            <input class="input" id="f3Date" type="date" required value="${escapeHtml(d.expense_date)}" />
          </div>
        </div>

        <div class="field-row">
          <!-- 4. Category -->
          <div class="field">
            <label>4. Category *</label>
            <select class="select" id="f4Category">
              ${activeCats.map((c) => `<option value="${escapeHtml(c.name)}" ${d.category === c.name ? 'selected' : ''}>${escapeHtml(c.icon || '')} ${escapeHtml(c.name)}</option>`).join('')}
            </select>
          </div>
          <!-- 5. Paid By -->
          <div class="field">
            <label>5. Paid By *</label>
            <input class="input" id="f5PaidBy" type="text" required value="${escapeHtml(d.paid_by_name || currentUserName())}" />
          </div>
        </div>

        <!-- 6. Payment Mode -->
        <div class="field">
          <label>6. Payment Mode *</label>
          <select class="select" id="f6PayMode">
            ${PAYMENT_MODES.map((m) => `<option value="${m}" ${d.payment_mode === m ? 'selected' : ''}>${m}</option>`).join('')}
          </select>
        </div>

        <!-- 7. Notes / Description -->
        <div class="field">
          <label>7. Notes / Description</label>
          <textarea class="textarea" id="f7Notes" placeholder="Optional details, invoice or UTR note...">${escapeHtml(d.notes)}</textarea>
        </div>

        <!-- 8. Rina (ऋण) status / reference -->
        <div class="field-row">
          <div class="field">
            <label>8. Rina (ऋण) Status</label>
            <select class="select" id="f8RinaStatus">
              ${RINA_STATUSES.map((r) => `<option value="${r.value}" ${d.rina_status === r.value ? 'selected' : ''}>${r.label}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Rina (ऋण) Reference</label>
            <input class="input" id="f8RinaRef" type="text" value="${escapeHtml(d.rina_ref)}" placeholder="Who / ref..." />
          </div>
        </div>

        <!-- 9. Receipt Image attachment -->
        <div class="field">
          <label>9. Receipt Image Attachment</label>
          ${d.receipt_data_url ? `<img class="receipt-thumb" id="f9Preview" src="${d.receipt_data_url}" alt="Receipt" style="margin-bottom:6px" />` : ''}
          <label class="btn btn-ghost btn-sm btn-block" style="cursor:pointer">
            ${d.receipt_data_url ? 'Replace Receipt Photo' : 'Attach Receipt Photo'}
            <input type="file" id="f9File" accept="image/*" hidden />
          </label>
        </div>

        <!-- 10. Collapsed Split Members toggle -->
        <details class="split-details" id="f10SplitDetails">
          <summary>
            <span>10. Split Members</span>
            <span class="badge badge-gray" id="splitCountBadge">${d.split_members.length ? `${d.split_members.length} selected` : 'Expand'}</span>
          </summary>
          <div style="margin-top:8px">
            <div class="text-muted" style="margin-bottom:4px">Pick members & auto-calculate equal shares (or edit shares):</div>
            ${approvedMembers.map((m) => `
              <div class="split-member-row">
                <label style="display:flex;align-items:center;gap:8px;margin:0;font-size:0.84rem;font-weight:700">
                  <input type="checkbox" class="split-chk" data-name="${escapeHtml(m.full_name)}" ${selectedMap[m.full_name] !== undefined ? 'checked' : ''} />
                  ${escapeHtml(m.full_name)}
                </label>
                <input class="input num split-amt" data-name="${escapeHtml(m.full_name)}" type="number" step="0.01" style="width:100px;padding:6px 8px" value="${selectedMap[m.full_name] !== undefined ? selectedMap[m.full_name] : ''}" placeholder="0" />
              </div>
            `).join('')}
          </div>
        </details>

        <button class="btn btn-yellow btn-block" id="submitBillBtn" type="submit">Submit to Group Chat</button>
      </form>
    `);

    const f9 = document.getElementById('f9File');
    f9.addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      closeModal();
      processReceiptFile(f);
    });

    const recalcEqual = () => {
      const chks = Array.from(document.querySelectorAll('.split-chk:checked'));
      const total = Number(document.getElementById('f2Amount').value) || 0;
      const each = chks.length ? Math.round((total / chks.length) * 100) / 100 : 0;
      document.querySelectorAll('.split-amt').forEach((inp) => {
        const isSel = chks.some((c) => c.dataset.name === inp.dataset.name);
        inp.value = isSel ? each : '';
      });
      document.getElementById('splitCountBadge').textContent = chks.length ? `${chks.length} selected` : 'Expand';
    };
    document.querySelectorAll('.split-chk').forEach((c) => c.addEventListener('change', recalcEqual));

    document.getElementById('tenFieldForm').addEventListener('submit', handleSubmitBill);
  }

  async function handleSubmitBill(e) {
    e.preventDefault();
    const btn = document.getElementById('submitBillBtn');
    btn.disabled = true;
    btn.textContent = 'Submitting...';

    try {
      const title = document.getElementById('f1Title').value.trim();
      const amount = Number(document.getElementById('f2Amount').value) || 0;
      const expense_date = document.getElementById('f3Date').value || todayIso();
      const category = document.getElementById('f4Category').value;
      const paid_by_name = document.getElementById('f5PaidBy').value.trim() || currentUserName();
      const payment_mode = document.getElementById('f6PayMode').value;
      const notes = document.getElementById('f7Notes').value.trim();
      const rina_status = document.getElementById('f8RinaStatus').value;
      const rina_ref = document.getElementById('f8RinaRef').value.trim();

      const split_members = [];
      document.querySelectorAll('.split-chk:checked').forEach((chk) => {
        const nm = chk.dataset.name;
        const amtInp = document.querySelector(`.split-amt[data-name="${CSS.escape(nm)}"]`);
        split_members.push({ name: nm, amount: Number(amtInp ? amtInp.value : 0) || 0 });
      });

      let receipt_url = '';
      let receipt_path = '';

      if (app.mode === 'supabase' && sb) {
        if (app.draft.receipt_blob) {
          const ext = (app.draft.receipt_blob.name || 'receipt.jpg').split('.').pop() || 'jpg';
          receipt_path = `${app.activeYear}/${currentUserId()}-${Date.now()}.${ext}`;
          const { error: upErr } = await sb.storage.from(CONFIG.RECEIPTS_BUCKET).upload(receipt_path, app.draft.receipt_blob, { upsert: true });
          if (upErr) {
            showToast('Receipt upload failed: ' + upErr.message, 'error');
          } else {
            const pub = sb.storage.from(CONFIG.RECEIPTS_BUCKET).getPublicUrl(receipt_path);
            receipt_url = pub.data.publicUrl;
          }
        }
        const { data: ins, error } = await sb.from('expenses').insert({
          year: app.activeYear, title, amount, expense_date, category,
          paid_by: currentUserId(), paid_by_name, payment_mode, notes,
          rina_status, rina_ref, receipt_url, receipt_path, split_members, status: 'pending'
        }).select().single();
        if (error) throw error;

        await sb.from('chat_messages').insert({
          year: app.activeYear, expense_id: ins.id, sender_id: currentUserId(), sender_name: currentUserName(),
          message_type: 'bill', body: `New Snap: ${title} (${fmtINR(amount)})`
        });

        // Create Rina (ऋण) entries for split members other than payer
        for (const sm of split_members) {
          if (sm.name !== paid_by_name && sm.amount > 0) {
            await sb.from('rina_entries').insert({
              year: app.activeYear, expense_id: ins.id, from_name: sm.name, to_name: paid_by_name,
              amount: sm.amount, reference: title, status: 'open', created_by: currentUserId()
            });
          }
        }
        await fetchAllSupabaseData();
      } else {
        receipt_url = app.draft.receipt_data_url || '';
        const newId = Date.now();
        app.expenses.unshift({
          id: newId, year: app.activeYear, title, amount, expense_date, category,
          paid_by: currentUserId(), paid_by_name, payment_mode, notes, rina_status, rina_ref,
          receipt_url, receipt_path: '', split_members, status: 'pending', created_at: new Date().toISOString()
        });
        app.chatMessages.push({
          id: newId + 1, year: app.activeYear, expense_id: newId, sender_id: currentUserId(), sender_name: currentUserName(),
          message_type: 'bill', body: `New Snap: ${title} (${fmtINR(amount)})`, created_at: new Date().toISOString()
        });
        split_members.forEach((sm, i) => {
          if (sm.name !== paid_by_name && sm.amount > 0) {
            app.rinaEntries.unshift({
              id: newId + 10 + i, year: app.activeYear, expense_id: newId, from_name: sm.name, to_name: paid_by_name,
              amount: sm.amount, reference: title, status: 'open', nudge_count: 0, created_at: new Date().toISOString()
            });
          }
        });
        persistLocalDemo();
      }

      app.draft = createEmptyDraft();
      app.ocrError = '';
      app.ocrFoundSummary = '';
      closeModal();
      switchTab('chats');
      showToast('Bill sent as New Snap for approval', 'success');
    } catch (err) {
      showToast(err.message || 'Could not save bill', 'error');
      btn.disabled = false;
      btn.textContent = 'Submit to Group Chat';
    }
  }

  /* =====================================================================
     TAB 3 — STORIES & DISCOVER (No Red Budget Warning Banner!)
     ===================================================================== */
  function renderStoriesTab() {
    const el = document.getElementById('tab-stories');
    const today = todayIso();
    const stories = yearStories();
    const todayStories = stories.filter((s) => s.story_date === today);
    const exps = yearExpenses().filter((e) => e.status !== 'rejected');

    // Today's category spending totals
    const todayCatMap = {};
    exps.filter((e) => e.expense_date === today).forEach((e) => {
      todayCatMap[e.category] = (todayCatMap[e.category] || 0) + Number(e.amount || 0);
    });
    const todayTotal = Object.values(todayCatMap).reduce((s, v) => s + v, 0);

    // Weekly (last 7 days) & Monthly (current month) report totals
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
    const monthPrefix = today.slice(0, 7);
    const weekTotal = exps.filter((e) => e.expense_date >= weekAgo).reduce((s, e) => s + Number(e.amount || 0), 0);
    const monthTotal = exps.filter((e) => String(e.expense_date).startsWith(monthPrefix)).reduce((s, e) => s + Number(e.amount || 0), 0);
    const yearTotal = exps.reduce((s, e) => s + Number(e.amount || 0), 0);

    el.innerHTML = `
      <div class="pad-h section-head">
        <h3>Stories</h3>
        <span class="meta">${todayStories.length} today</span>
      </div>

      <div class="stories-strip">
        ${!isKoshanayak() ? `
          <button class="story-item" id="addDailySpendBtn" type="button">
            <div class="story-ring add-ring"><div class="story-inner">+</div></div>
            <span class="story-name">Daily Spend</span>
            <span class="story-amt">Required</span>
          </button>
          <button class="story-item" id="addBonusStoryBtn" type="button">
            <div class="story-ring bonus-ring"><div class="story-inner">✨</div></div>
            <span class="story-name">Win / Bonus</span>
            <span class="story-amt">Optional</span>
          </button>
        ` : ''}
        ${todayStories.map((st) => `
          <button class="story-item" data-view-story="${st.id}" type="button">
            <div class="story-ring ${st.story_type === 'bonus' ? 'bonus-ring' : ''}">
              <div class="story-inner">${st.story_type === 'bonus' ? '🏆' : escapeHtml((st.user_name || 'M')[0].toUpperCase())}</div>
            </div>
            <span class="story-name">${escapeHtml(st.user_name)}</span>
            <span class="story-amt num">${fmtINR(st.amount)}</span>
          </button>
        `).join('')}
      </div>

      <div class="pad-h">
        <div class="section-head">
          <h3>Discover · Today by Category</h3>
          <span class="meta num">${fmtINR(todayTotal)}</span>
        </div>

        <div class="card">
          ${Object.keys(todayCatMap).length ? Object.entries(todayCatMap).map(([cat, amt]) => {
            const meta = app.categories.find((c) => c.name === cat) || { icon: '🧾' };
            return `
              <div class="cat-total-row">
                <div class="cat-total-icon">${escapeHtml(meta.icon || '🧾')}</div>
                <div style="flex:1;font-size:0.88rem;font-weight:700">${escapeHtml(cat)}</div>
                <div class="num" style="font-size:0.92rem;font-weight:800">${fmtINR(amt)}</div>
              </div>
            `;
          }).join('') : `<div class="empty-state" style="padding:18px">No expenses logged today in ${app.activeYear}.</div>`}
        </div>

        <div class="section-head mt-10">
          <h3>Weekly & Monthly Reports</h3>
          <span class="meta">${app.activeYear}</span>
        </div>

        <div class="report-grid">
          <div class="report-card highlight">
            <div class="r-label">Weekly (7d)</div>
            <div class="r-val num" style="color:var(--snap-yellow)">${fmtINR(weekTotal)}</div>
            <div class="r-sub">${exps.filter((e) => e.expense_date >= weekAgo).length} bills</div>
          </div>

          <div class="report-card">
            <div class="r-label">Monthly</div>
            <div class="r-val num">${fmtINR(monthTotal)}</div>
            <div class="r-sub">${exps.filter((e) => String(e.expense_date).startsWith(monthPrefix)).length} bills</div>
          </div>

          <div class="report-card">
            <div class="r-label">Year ${app.activeYear}</div>
            <div class="r-val num">${fmtINR(yearTotal)}</div>
            <div class="r-sub">${exps.length} total bills</div>
          </div>

          <div class="report-card">
            <div class="r-label">Open Rina (ऋण)</div>
            <div class="r-val num">${fmtINR(yearRina().filter((r) => r.status === 'open').reduce((s, r) => s + Number(r.amount || 0), 0))}</div>
            <div class="r-sub">${yearRina().filter((r) => r.status === 'open').length} pending</div>
          </div>
        </div>
      </div>
    `;

    const addDaily = document.getElementById('addDailySpendBtn');
    const addBonus = document.getElementById('addBonusStoryBtn');
    if (addDaily) addDaily.addEventListener('click', () => openAddStoryModal('daily_spend'));
    if (addBonus) addBonus.addEventListener('click', () => openAddStoryModal('bonus'));
    el.querySelectorAll('[data-view-story]').forEach((b) => b.addEventListener('click', () => openStoryViewer(Number(b.dataset.viewStory))));
  }

  function openAddStoryModal(type) {
    const isBonus = type === 'bonus';
    openModal(isBonus ? 'Post Win / Bonus Story' : 'Compulsory Daily Spending', `
      <form id="storyPostForm">
        <div class="field"><label>${isBonus ? 'Bonus / Win Amount (₹)' : "Today's Total Spend (₹)"}</label><input class="input num" id="stAmt" type="number" min="0" required placeholder="0" /></div>
        <div class="field"><label>Caption</label><input class="input" id="stCap" type="text" required placeholder="${isBonus ? 'Cashback, savings win, bonus...' : 'Quick summary of today...'}" /></div>
        <button class="btn btn-yellow btn-block" type="submit">Post to Stories</button>
      </form>
    `);
    document.getElementById('storyPostForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const amount = Number(document.getElementById('stAmt').value) || 0;
      const caption = document.getElementById('stCap').value.trim();
      const color = isBonus ? '#2ED573' : '#0FADFF';
      if (app.mode === 'supabase' && sb) {
        const { error } = await sb.from('daily_stories').insert({
          year: app.activeYear, story_date: todayIso(), user_id: currentUserId(), user_name: currentUserName(),
          story_type: type, amount, caption, color
        });
        if (error) { showToast(error.message, 'error'); return; }
        await fetchAllSupabaseData();
      } else {
        app.stories.unshift({ id: Date.now(), year: app.activeYear, story_date: todayIso(), user_id: currentUserId(), user_name: currentUserName(), story_type: type, amount, caption, color, created_at: new Date().toISOString() });
        persistLocalDemo();
      }
      closeModal(); renderStoriesTab();
      showToast('Story posted!', 'success');
    });
  }

  function openStoryViewer(id) {
    const st = yearStories().find((s) => Number(s.id) === Number(id));
    if (!st) return;
    const ov = document.getElementById('storyOverlay');
    ov.hidden = false;
    ov.innerHTML = `
      <div class="row-between">
        <div><strong>${escapeHtml(st.user_name)}</strong> · <span style="opacity:0.7;font-size:0.75rem">${escapeHtml(st.story_date)}</span></div>
        <button class="circle-close-btn" id="closeStOv" type="button" style="background:rgba(255,255,255,0.2);color:#fff">✕</button>
      </div>
      <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
        <span class="badge ${st.story_type === 'bonus' ? 'badge-green' : 'badge-yellow'}">${st.story_type === 'bonus' ? 'Win / Bonus' : 'Daily Spend'}</span>
        <div class="num" style="font-size:3rem;font-weight:900;color:var(--snap-yellow);margin:14px 0">${fmtINR(st.amount)}</div>
        <p style="font-size:1rem;max-width:290px">${escapeHtml(st.caption)}</p>
      </div>
    `;
    document.getElementById('closeStOv').addEventListener('click', () => ov.hidden = true);
  }

  /* =====================================================================
     TAB 4 — SPOTLIGHT (Approved Bills & Receipt Feed)
     ===================================================================== */
  function renderSpotlightTab() {
    const el = document.getElementById('tab-spotlight');
    const items = yearExpenses().filter((e) => e.status === 'approved');
    if (!items.length) {
      el.innerHTML = `<div class="empty-state" style="color:rgba(255,255,255,0.72);padding-top:180px">No approved bills in ${app.activeYear} yet.</div>`;
      return;
    }

    el.innerHTML = items.map((tx) => `
      <article class="spotlight-slide">
        <div class="spot-card">
          ${tx.receipt_url ? `<img class="spot-img" data-zoom="${escapeHtml(tx.receipt_url)}" src="${escapeHtml(tx.receipt_url)}" alt="${escapeHtml(tx.title)}" />` : ''}
          <div class="row-between">
            <span class="badge badge-green">Approved</span>
            <span class="badge badge-yellow">${escapeHtml(tx.payment_mode)}</span>
          </div>
          <div style="font-size:1.08rem;font-weight:800;margin-top:8px">${escapeHtml(tx.title)}</div>
          <div class="spot-amt num">${fmtINR(tx.amount)}</div>
          <div class="spot-kv"><span>Category</span><span>${escapeHtml(tx.category)}</span></div>
          <div class="spot-kv"><span>Date</span><span>${escapeHtml(tx.expense_date)}</span></div>
          <div class="spot-kv"><span>Paid By</span><span>${escapeHtml(tx.paid_by_name)}</span></div>
          ${tx.rina_status && tx.rina_status !== 'none' ? `<div class="spot-kv"><span>Rina (ऋण)</span><span>${escapeHtml(tx.rina_status)}</span></div>` : ''}
        </div>

        <div class="spot-caption">
          <div style="font-weight:800">${escapeHtml(tx.title)}</div>
          <div style="font-size:0.74rem;opacity:0.76">${escapeHtml(tx.notes || `${tx.category} · ${tx.expense_date}`)}</div>
        </div>

        <div class="spot-rail">
          <button class="spot-rail-btn" data-share-tx="${tx.id}" type="button">
            <span class="spot-rail-icon"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg></span>
            <span>Share</span>
          </button>
          ${isKoshanayak() ? `
            <button class="spot-rail-btn" data-del-tx="${tx.id}" type="button">
              <span class="spot-rail-icon" style="background:rgba(242,60,87,0.85)"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/></svg></span>
              <span>Delete</span>
            </button>
          ` : ''}
        </div>
      </article>
    `).join('');

    el.querySelectorAll('[data-zoom]').forEach((img) => img.addEventListener('click', () => openLightbox(img.dataset.zoom)));
    el.querySelectorAll('[data-share-tx]').forEach((b) => b.addEventListener('click', () => {
      const tx = app.expenses.find((x) => Number(x.id) === Number(b.dataset.shareTx));
      if (!tx) return;
      const txt = `${tx.title} — ${fmtINR(tx.amount)} (${tx.category}, ${tx.expense_date}) paid by ${tx.paid_by_name}`;
      if (navigator.share) navigator.share({ title: tx.title, text: txt }).catch(() => {});
      else if (navigator.clipboard) { navigator.clipboard.writeText(txt).catch(() => {}); showToast('Copied', 'success'); }
    }));
    el.querySelectorAll('[data-del-tx]').forEach((b) => b.addEventListener('click', () => deleteBillExclusive(Number(b.dataset.delTx))));
  }

  /* =====================================================================
     TAB 5 — KOSHANAYAK PURE EDITOR ADMIN PANEL (Level 3 ONLY)
     ===================================================================== */
  function renderAdminTab() {
    if (!isKoshanayak()) { switchTab('stories'); return; }
    const el = document.getElementById('tab-admin');
    const pendingUsers = app.profiles.filter((p) => p.approval_status === 'pending');
    const pendingBills = yearExpenses().filter((e) => e.status === 'pending');

    el.innerHTML = `
      <div class="mode-banner">
        <span>Koshanayak Pure Editor Mode</span>
        <span>Camera Hidden</span>
      </div>

      <!-- Global Year Switch -->
      <div class="card">
        <div class="section-head" style="margin-top:0"><h3>Global Year Switch</h3><span class="meta">Active: ${app.activeYear}</span></div>
        <div class="text-muted" style="margin-bottom:8px">2026 = Testing Sandbox. Switching to 2027+ starts completely blank with zero legacy data.</div>
        <div class="chip-row">
          ${app.availableYears.map((y) => `
            <button class="chip ${Number(y) === Number(app.activeYear) ? 'active' : ''}" data-set-year="${y}" type="button">${y}${Number(y) === 2026 ? ' (Sandbox)' : ' (Live)'}</button>
          `).join('')}
          <button class="chip yellow" id="addYearBtn" type="button">+ Year</button>
        </div>
      </div>

      <!-- Pending Users -->
      <div class="card">
        <div class="section-head" style="margin-top:0"><h3>Pending User Approvals</h3><span class="meta">${pendingUsers.length}</span></div>
        ${pendingUsers.length ? pendingUsers.map((u) => `
          <div class="row-between" style="padding:8px 0;border-bottom:1px solid var(--bg-subtle)">
            <div>
              <div style="font-size:0.86rem;font-weight:700">${escapeHtml(u.full_name)}</div>
              <div class="text-muted">${escapeHtml(u.email)}</div>
            </div>
            <div class="row-gap">
              <button class="btn btn-green btn-sm" data-approve-user="${escapeHtml(u.id)}" type="button">Approve</button>
              <button class="btn btn-red btn-sm" data-reject-user="${escapeHtml(u.id)}" type="button">Reject</button>
            </div>
          </div>
        `).join('') : '<div class="text-muted">No pending user sign-ins.</div>'}
      </div>

      <!-- Pending Bills -->
      <div class="card">
        <div class="section-head" style="margin-top:0"><h3>Bills Moderation (${app.activeYear})</h3><span class="meta">${pendingBills.length} pending</span></div>
        ${yearExpenses().length ? yearExpenses().map((tx) => `
          <div class="row-between" style="padding:8px 0;border-bottom:1px solid var(--bg-subtle)">
            <div>
              <div style="font-size:0.84rem;font-weight:700">${escapeHtml(tx.title)} · <span class="num">${fmtINR(tx.amount)}</span></div>
              <div class="text-muted">${escapeHtml(tx.status)} · ${escapeHtml(tx.paid_by_name)}</div>
            </div>
            <div class="row-gap">
              ${tx.status === 'pending' ? `<button class="btn btn-green btn-sm" data-adm-approve="${tx.id}" type="button">✓</button>` : ''}
              <button class="btn btn-red btn-sm" data-adm-del="${tx.id}" type="button">Delete</button>
            </div>
          </div>
        `).join('') : `<div class="text-muted">Zero bills in ${app.activeYear}.</div>`}
      </div>

      <!-- Category Manager -->
      <div class="card">
        <div class="section-head" style="margin-top:0"><h3>Categories</h3><span class="meta">${app.categories.length}</span></div>
        <form id="addCatForm" style="display:flex;gap:6px;margin-bottom:10px">
          <input class="input" id="newCatIcon" type="text" value="🧾" style="width:52px;text-align:center" maxlength="2" />
          <input class="input" id="newCatName" type="text" required placeholder="New category name..." />
          <button class="btn btn-yellow btn-sm" type="submit">Add</button>
        </form>
        ${app.categories.map((c) => `
          <div class="row-between" style="padding:7px 0;border-bottom:1px solid var(--bg-subtle)">
            <span style="font-size:0.84rem;font-weight:700">${escapeHtml(c.icon || '')} ${escapeHtml(c.name)}</span>
            <button class="btn btn-ghost btn-sm" data-del-cat="${c.id}" type="button">Remove</button>
          </div>
        `).join('')}
      </div>
    `;

    el.querySelectorAll('[data-set-year]').forEach((b) => b.addEventListener('click', () => setGlobalYear(Number(b.dataset.setYear))));
    document.getElementById('addYearBtn').addEventListener('click', () => {
      const next = Math.max(...app.availableYears, 2026) + 1;
      if (!app.availableYears.includes(next)) app.availableYears.push(next);
      setGlobalYear(next);
    });
    el.querySelectorAll('[data-approve-user]').forEach((b) => b.addEventListener('click', () => decideUser(b.dataset.approveUser, 'approved')));
    el.querySelectorAll('[data-reject-user]').forEach((b) => b.addEventListener('click', () => decideUser(b.dataset.rejectUser, 'rejected')));
    el.querySelectorAll('[data-adm-approve]').forEach((b) => b.addEventListener('click', () => reviewBill(Number(b.dataset.admApprove), 'approved')));
    el.querySelectorAll('[data-adm-del]').forEach((b) => b.addEventListener('click', () => deleteBillExclusive(Number(b.dataset.admDel))));
    el.querySelectorAll('[data-del-cat]').forEach((b) => b.addEventListener('click', () => removeCategory(Number(b.dataset.delCat))));
    document.getElementById('addCatForm').addEventListener('submit', addCategory);
  }

  async function setGlobalYear(yr) {
    app.activeYear = yr;
    if (app.mode === 'supabase' && sb) {
      await sb.from('app_settings').upsert([
        { key: 'active_year', value: String(yr), updated_by: currentUserId(), updated_at: new Date().toISOString() },
        { key: 'available_years', value: JSON.stringify(app.availableYears), updated_by: currentUserId(), updated_at: new Date().toISOString() }
      ]);
      await fetchAllSupabaseData();
    } else {
      persistLocalDemo();
    }
    updateChrome(); renderActiveTab();
    showToast(`Switched globally to ${yr}${yr >= 2027 && !yearExpenses().length ? ' (blank slate)' : ''}`, 'success');
  }

  async function decideUser(uid, status) {
    if (app.mode === 'supabase' && sb) {
      const { error } = await sb.from('profiles').update({
        approval_status: status, approved_by: currentUserId(), approved_at: new Date().toISOString()
      }).eq('id', uid);
      if (error) { showToast(error.message, 'error'); return; }
      await fetchAllSupabaseData();
    } else {
      const u = app.profiles.find((p) => p.id === uid);
      if (u) u.approval_status = status;
      persistLocalDemo();
    }
    updateChrome(); renderAdminTab();
    showToast(`User ${status}`, status === 'approved' ? 'success' : '');
  }

  async function addCategory(e) {
    e.preventDefault();
    const name = document.getElementById('newCatName').value.trim();
    const icon = document.getElementById('newCatIcon').value.trim() || '🧾';
    if (!name) return;
    if (app.mode === 'supabase' && sb) {
      const { error } = await sb.from('categories').insert({ name, icon, is_active: true, created_by: currentUserId() });
      if (error) { showToast(error.message, 'error'); return; }
      await fetchAllSupabaseData();
    } else {
      app.categories.push({ id: Date.now(), name, icon, color: '#0FADFF', is_active: true });
      persistLocalDemo();
    }
    renderAdminTab();
    showToast(`Added "${name}"`, 'success');
  }

  async function removeCategory(id) {
    if (app.mode === 'supabase' && sb) {
      const { error } = await sb.from('categories').delete().eq('id', id);
      if (error) { showToast(error.message, 'error'); return; }
      await fetchAllSupabaseData();
    } else {
      app.categories = app.categories.filter((c) => Number(c.id) !== Number(id));
      persistLocalDemo();
    }
    renderAdminTab();
  }

  /* =====================================================================
     ROLE SWITCHER (PIN-Gated Koshpal L2 & Koshanayak L3)
     ===================================================================== */
  function openRoleSwitcherModal() {
    openModal('Role & Authority', `
      <div class="card-subtle text-muted">Active mode: <strong>${ROLE_INFO[app.activeMode].title} (Level ${ROLE_INFO[app.activeMode].level})</strong></div>
      ${Object.entries(ROLE_INFO).map(([key, r]) => `
        <button class="chat-row" data-pick-role="${key}" type="button" style="border:1.5px solid ${app.activeMode === key ? '#000' : 'var(--border-light)'};border-radius:14px;margin-bottom:8px">
          <div class="chat-avatar-ring plain"><div class="chat-avatar-inner" style="background:var(--snap-yellow);font-size:0.84rem;font-weight:900">${r.badge}</div></div>
          <div class="chat-main">
            <div class="chat-name">${r.title} · Level ${r.level}</div>
            <div class="text-muted" style="white-space:normal">${r.desc}</div>
          </div>
        </button>
      `).join('')}
      ${app.mode === 'demo' ? '<div class="text-muted mt-6">Demo PINs: Koshpal <code>2222</code> · Koshanayak <code>3333</code></div>' : ''}
    `);
    document.querySelectorAll('[data-pick-role]').forEach((b) => b.addEventListener('click', () => requestRoleSwitch(b.dataset.pickRole)));
  }

  function requestRoleSwitch(targetRole) {
    if (targetRole === 'sadasya') {
      completeRoleSwitch('sadasya', '');
      return;
    }
    openModal(`Unlock ${ROLE_INFO[targetRole].title}`, `
      <form id="pinGateForm">
        <div class="field">
          <label>Enter ${ROLE_INFO[targetRole].title} PIN / Password</label>
          <input class="input" id="rolePinInput" type="password" inputmode="numeric" required placeholder="••••" autofocus />
        </div>
        <button class="btn btn-yellow btn-block" type="submit">Unlock Mode</button>
      </form>
    `);
    document.getElementById('pinGateForm').addEventListener('submit', (e) => {
      e.preventDefault();
      completeRoleSwitch(targetRole, document.getElementById('rolePinInput').value);
    });
  }

  async function completeRoleSwitch(targetRole, pin) {
    if (app.mode === 'supabase' && sb) {
      const { data, error } = await sb.rpc('verify_and_switch_mode', { p_target_mode: targetRole, p_pin: pin });
      if (error || !data || !data.ok) {
        showToast((data && data.error) || (error && error.message) || 'Incorrect PIN', 'error');
        return;
      }
      await fetchAllSupabaseData();
    } else {
      if (targetRole !== 'sadasya' && pin !== DEMO_PINS[targetRole]) {
        showToast('Incorrect PIN (Demo: 2222 / 3333)', 'error');
        return;
      }
      app.activeMode = targetRole;
    }
    if (targetRole === 'koshanayak') app.activeTab = 'admin';
    else if (app.activeTab === 'admin') app.activeTab = 'camera';
    closeModal(); updateChrome(); renderActiveTab();
    showToast(`Switched to ${ROLE_INFO[targetRole].title}`, 'success');
  }

  /* =====================================================================
     SEARCH & SETTINGS (Excel/CSV Export, Role Switcher, Clean Sign-Out)
     ===================================================================== */
  function openSearchModal() {
    openModal('Search', `
      <input class="input" id="searchInp" type="search" placeholder="Search bills, category or Rina (ऋण)..." autofocus />
      <div id="searchRes" class="mt-10"></div>
    `);
    const render = (q) => {
      const term = String(q || '').trim().toLowerCase();
      const hits = yearExpenses().filter((e) => !term || e.title.toLowerCase().includes(term) || e.category.toLowerCase().includes(term) || (e.paid_by_name || '').toLowerCase().includes(term));
      document.getElementById('searchRes').innerHTML = hits.length
        ? hits.map((tx) => `<div class="row-between" style="padding:8px 0;border-bottom:1px solid var(--bg-subtle)"><div><div style="font-weight:700;font-size:0.86rem">${escapeHtml(tx.title)}</div><div class="text-muted">${escapeHtml(tx.category)} · ${escapeHtml(tx.expense_date)}</div></div><strong class="num">${fmtINR(tx.amount)}</strong></div>`).join('')
        : '<div class="text-muted">No matching bills.</div>';
    };
    render('');
    document.getElementById('searchInp').addEventListener('input', (e) => render(e.target.value));
  }

  function openSettingsModal() {
    const r = ROLE_INFO[app.activeMode];
    openModal('Settings', `
      <div class="card">
        <div class="row-between">
          <div>
            <div style="font-weight:800">${escapeHtml(currentUserName())}</div>
            <div class="text-muted">${app.mode === 'supabase' ? 'Supabase Realtime Connected' : 'Local Demo Mode (add publishable key in config.js)'}</div>
          </div>
          <span class="badge badge-yellow">${r.title}</span>
        </div>
      </div>

      <div class="card">
        <div class="section-head" style="margin-top:0"><h3>Role Switcher</h3><span class="meta">Level ${r.level}</span></div>
        <button class="btn btn-ghost btn-block" id="openRoleBtn" type="button">Switch Role (Sadasya / Koshpal / Koshanayak)</button>
      </div>

      <div class="card">
        <div class="section-head" style="margin-top:0"><h3>Export Data (${app.activeYear})</h3><span class="meta">${yearExpenses().length} bills</span></div>
        <button class="btn btn-yellow btn-block" id="exportCsvBtn" type="button">Export Excel / CSV (${app.activeYear})</button>
      </div>

      <button class="btn btn-red btn-block mt-10" id="signOutBtn" type="button">Sign Out</button>
    `);
    document.getElementById('openRoleBtn').addEventListener('click', openRoleSwitcherModal);
    document.getElementById('exportCsvBtn').addEventListener('click', exportActiveYearCsv);
    document.getElementById('signOutBtn').addEventListener('click', signOut);
  }

  function exportActiveYearCsv() {
    const rows = yearExpenses();
    const headers = ['ID', 'Year', 'Date', 'Title', 'Amount (INR)', 'Category', 'Paid By', 'Payment Mode', 'Rina (ऋण) Status', 'Rina (ऋण) Reference', 'Status', 'Notes'];
    const csvRows = rows.map((e) => [
      e.id, e.year, e.expense_date, e.title, e.amount, e.category, e.paid_by_name,
      e.payment_mode, e.rina_status, e.rina_ref, e.status, e.notes
    ].map((v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(','));
    // UTF-8 BOM so Microsoft Excel displays ₹ and ऋण accurately!
    const csv = '\uFEFF' + [headers.join(','), ...csvRows].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = `kurrency-${app.activeYear}.csv`;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 200);
    showToast(`Exported kurrency-${app.activeYear}.csv`, 'success');
  }

  /* ---------- Service Worker & Bootstrap ---------- */
  function registerSw() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').then((reg) => reg.update()).catch(() => {});
    }
  }

  async function init() {
    try {
      document.querySelectorAll('.nav-tab').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
      document.getElementById('profileRoleBtn').addEventListener('click', openRoleSwitcherModal);
      document.getElementById('yearPillBtn').addEventListener('click', () => {
        if (isKoshanayak()) switchTab('admin');
        else showToast(`Active Year: ${app.activeYear}`);
      });
      document.getElementById('searchBtn').addEventListener('click', openSearchModal);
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
        // Publishable key placeholder not replaced yet -> show crisp auth gate with one-tap local preview
        showAuthGate();
      }
    } catch (err) {
      if (window.__kurrencyError) window.__kurrencyError(err.message || String(err));
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
