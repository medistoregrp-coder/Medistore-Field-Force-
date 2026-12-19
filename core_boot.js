const SUPABASE_URL = 'https://' + 'fhwjzdjogxhslhtgtkkn.supabase.co';
const SUPABASE_KEY = 'sb_publishable_-X7nNkEooSe2-LiNAXoiMQ_xPrTJErh';

let sb = null, currentProfile = null, visibleProfiles = [], allParties = [], allProducts = [], activeShift = null, selectedPartyForModal = null, pendingCatalogDataUrl = null, pendingCatalogType = null;
let gpsAutoTimer = null, pendingFieldSelfie = null, customDivisions = ['Bitly', 'Himalayan Heat', 'Cool It', 'Taras'];
let loadedTabsCache = {};

const ROLE_META = {
  super_admin: { label: 'Super Admin', rank: 100 },
  vp: { label: 'VP / Senior Admin', rank: 90 },
  local_admin: { label: 'Local Admin', rank: 80 },
  hr: { label: 'HR Manager', rank: 70 },
  regional_manager: { label: 'Regional Manager', rank: 60 },
  accounts_manager: { label: 'Accounts Manager', rank: 55 },
  logistics_manager: { label: 'Logistics Manager', rank: 55 },
  sales_manager: { label: 'Sales Manager', rank: 50 },
  senior_sales: { label: 'Senior Sales / Officer', rank: 40 },
  accounts: { label: 'Accounts Executive', rank: 30 },
  logistics: { label: 'Logistics Executive', rank: 30 },
  sales_rep: { label: 'Sales Representative', rank: 20 },
  channel_partner: { label: 'Channel Partner', rank: 10 },
  stockist: { label: 'Stockist / Distributor', rank: 10 }
};

function notify(msg, isError) {
  const box = document.getElementById('globalAlert');
  if (!box) return;
  box.textContent = msg;
  box.className = isError ? 'alert error' : 'alert';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function filterHtmlTable(tbodyId, query) {
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;
  const q = (query || '').toLowerCase().trim();
  Array.from(tbody.querySelectorAll('tr')).forEach(tr => {
    const txt = (tr.textContent || '').toLowerCase();
    tr.style.display = (!q || txt.includes(q)) ? '' : 'none';
  });
}

function getOrCreateHardwareDeviceId() {
  try {
    let devId = localStorage.getItem('medistore_hw_device_id');
    if (!devId) {
      devId = 'DEV-' + Math.random().toString(36).substring(2, 10).toUpperCase() + '-' + Date.now().toString(36).toUpperCase();
      localStorage.setItem('medistore_hw_device_id', devId);
    }
    return devId;
  } catch (e) {
    return 'DEV-FALLBACK';
  }
}

function getDeviceSummaryLabel() {
  const ua = navigator.userAgent || '';
  const plat = /Android/i.test(ua) ? 'Android' : (/iPhone|iPad/i.test(ua) ? 'iOS' : 'Browser');
  return plat + ' (' + window.screen.width + 'x' + window.screen.height + ')';
}

function showTab(tab) {
  const alertBox = document.getElementById('globalAlert');
  if (alertBox) alertBox.classList.add('hidden');

  ['duty', 'roadmap', 'orders', 'clients', 'beat', 'ai', 'products', 'attendance', 'ops', 'stock', 'hr', 'team', 'mfg', 'alerts', 'profile', 'settings'].forEach(t => {
    const cap = t.charAt(0).toUpperCase() + t.slice(1);
    const el = document.getElementById('tab' + cap);
    if (el) el.classList.toggle('hidden', tab !== t);
    const nav = document.getElementById('nav' + cap);
    if (nav) nav.classList.toggle('active', tab === t);
  });

  if (tab === 'roadmap' && typeof showFullDayRoadmapTab === 'function') {
    showFullDayRoadmapTab();
    return;
  }
  if (tab === 'mfg' && typeof initManufacturingModule === 'function') {
    initManufacturingModule().catch(err => notify('Manufacturing load error: ' + err.message, true));
  }
  if (tab === 'alerts') {
    if (['super_admin', 'vp', 'local_admin', 'hr'].includes(currentProfile?.role)) {
      document.getElementById('broadcastCard')?.classList.remove('hidden');
    }
    if (typeof loadNotifications === 'function') loadNotifications().catch(() => {});
  }
  if (tab === 'profile' && typeof renderEnhancedMyProfile === 'function') {
    renderEnhancedMyProfile().catch(() => {});
  }
  if (tab === 'team') {
    if (typeof populateAllowedRoles === 'function') populateAllowedRoles(currentProfile.role);
    if (typeof filterReportingManagers === 'function') filterReportingManagers();
    if (typeof renderMembers === 'function') renderMembers();
  }

  if (!loadedTabsCache[tab]) {
    loadedTabsCache[tab] = true;
    if (tab === 'duty' && typeof plotAllTeamLiveOnMap === 'function') plotAllTeamLiveOnMap().catch(() => {});
    if (tab === 'orders' && typeof loadOrders === 'function') loadOrders().catch(() => {});
    if (tab === 'clients' && typeof loadParties === 'function') loadParties().catch(() => {});
    if (tab === 'beat' && typeof initBeatAndBillingModule === 'function') initBeatAndBillingModule().catch(() => {});
    if (tab === 'ai' && typeof initAnalyticsAndAiModule === 'function') initAnalyticsAndAiModule().catch(() => {});
    if (tab === 'products' && typeof loadProducts === 'function') loadProducts().catch(() => {});
    if (tab === 'attendance' && typeof loadAttendanceAndRoutes === 'function') loadAttendanceAndRoutes().catch(() => {});
    if (tab === 'ops' && typeof initOperationsModule === 'function') initOperationsModule().catch(() => {});
    if ((tab === 'stock' || tab === 'hr') && typeof initHrAndStockModule === 'function') initHrAndStockModule().catch(() => {});
  }
}

function handleFieldSelfieCapture(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 480 / img.width);
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      pendingFieldSelfie = canvas.toDataURL('image/jpeg', 0.72);
      const prev = document.getElementById('dutySelfiePreview');
      if (prev) { prev.src = pendingFieldSelfie; prev.classList.remove('hidden'); }
      notify('Selfie captured & ready!');
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function getGeoLocation() {
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve({ lat: null, lng: null, accuracy: null });
    navigator.geolocation.getCurrentPosition(
      pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy || 50 }),
      () => resolve({ lat: null, lng: null, accuracy: null }),
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 }
    );
  });
}

function toggleWholesaleFields() {
  const val = document.getElementById('pBizType')?.value;
  document.getElementById('wholesaleKybBox')?.classList.toggle('hidden', val === 'retail' || val === 'depot_store');
}

async function logout() {
  if (gpsAutoTimer) clearInterval(gpsAutoTimer);
  if (sb) { try { await sb.rpc('update_presence', { status_event: 'logout' }); } catch (e) {} await sb.auth.signOut(); }
  window.location.href = 'index.html';
}

async function boot() {
  const welcomeEl = document.getElementById('welcomeText');
  try {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then(regs => regs.forEach(r => r.unregister())).catch(() => {});
    }

    if (!window.supabase) {
      if (welcomeEl) welcomeEl.textContent = 'Loading database SDK...';
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.' + 'jsdelivr.net/npm/@supabase/supabase-js@2';
        s.onload = resolve;
        s.onerror = reject;
        document.head.appendChild(s);
      });
    }

    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    const { data: { session }, error: sessErr } = await sb.auth.getSession();
    if (sessErr || !session) { window.location.href = 'index.html'; return; }

    const { data: profile, error: profErr } = await sb.from('user_profiles').select('*').eq('id', session.user.id).single();
    if (profErr || !profile || profile.is_active === false) { await logout(); return; }

    try {
      const { data: devCheck } = await sb.rpc('verify_or_bind_device', {
        p_device_id: getOrCreateHardwareDeviceId(),
        p_device_info: getDeviceSummaryLabel()
      });
      if (devCheck && devCheck.allowed === false) {
        alert(devCheck.reason);
        await logout();
        return;
      }
    } catch (e) {}

    currentProfile = profile;
    const r = profile.role;

    if (welcomeEl) welcomeEl.textContent = profile.full_name + ' (' + (profile.phone || profile.email) + ')';
    const roleEl = document.getElementById('roleBadge');
    if (roleEl) roleEl.textContent = ROLE_META[r]?.label || r;
    const avEl = document.getElementById('topAvatar');
    if (avEl) avEl.textContent = (profile.full_name || 'M').charAt(0).toUpperCase();

    const [profRes, prodRes, partyRes] = await Promise.all([
      sb.from('user_profiles').select('*').order('created_at', { ascending: false }),
      sb.from('products').select('*').eq('is_active', true).order('name'),
      sb.from('parties').select('*').order('created_at', { ascending: false })
    ]);
    visibleProfiles = profRes.data || [];
    allProducts = prodRes.data || [];
    allParties = partyRes.data || [];

    if (typeof initSettingsModule === 'function') await initSettingsModule().catch(() => {});

    try { sb.rpc('update_presence', { status_event: 'login' }); } catch (e) {}
    setInterval(() => { try { sb.rpc('update_presence', { status_event: 'heartbeat' }); } catch (e) {} }, 45000);

    if (r === 'hr') {
      document.getElementById('liveRoadmapCard')?.classList.add('hidden');
      document.getElementById('navRoadmap')?.classList.add('hidden');
      const note = document.getElementById('clientTableHeaderNote');
      if (note) note.textContent = '(HR Masked View: Category & Territory Only)';
    }

    if (['super_admin', 'vp'].includes(r)) {
      document.getElementById('productEditorCard')?.classList.remove('hidden');
      document.getElementById('navMfg')?.classList.remove('hidden');
      document.getElementById('btnAdminExportClients')?.classList.remove('hidden');
    } else {
      document.getElementById('navMfg')?.classList.add('hidden');
    }

    const canSeeAttendance = ['super_admin', 'vp', 'local_admin', 'hr', 'regional_manager', 'sales_manager', 'senior_sales', 'accounts_manager', 'logistics_manager'].includes(r);
    if (canSeeAttendance) document.getElementById('navAttendance')?.classList.remove('hidden');

    const isAcc = ['super_admin', 'vp', 'local_admin', 'accounts_manager', 'accounts'].includes(r);
    const isLog = ['super_admin', 'vp', 'local_admin', 'logistics_manager', 'logistics'].includes(r);
    const isDist = ['stockist', 'channel_partner'].includes(r);
    if (isAcc || isLog || isDist) {
      document.getElementById('navOps')?.classList.remove('hidden');
      document.getElementById('navStock')?.classList.remove('hidden');
    }
    if (!isDist) document.getElementById('navHr')?.classList.remove('hidden');

    if (['super_admin', 'vp', 'local_admin', 'hr'].includes(r)) {
      document.getElementById('navTeam')?.classList.remove('hidden');
      document.getElementById('broadcastCard')?.classList.remove('hidden');
      if (typeof populateAllowedRoles === 'function') populateAllowedRoles(r);
      if (typeof filterReportingManagers === 'function') filterReportingManagers();
      if (typeof renderMembers === 'function') renderMembers();
    }

    if (typeof checkTodayDuty === 'function') checkTodayDuty().catch(() => {});
    if (typeof loadNotifications === 'function') loadNotifications().catch(() => {});

    if (['accounts_manager', 'accounts', 'logistics_manager', 'logistics'].includes(r)) showTab('ops');
    else if (r === 'hr') showTab('attendance');
    else if (['channel_partner', 'stockist'].includes(r)) showTab('orders');
    else showTab('duty');
  } catch (err) {
    if (welcomeEl) welcomeEl.textContent = 'Boot Error: ' + err.message;
    notify('Startup error: ' + err.message, true);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
