const SUPABASE_URL = 'https://' + 'fhwjzdjogxhslhtgtkkn.supabase.co';
const SUPABASE_KEY = 'sb_publishable_-X7nNkEooSe2-LiNAXoiMQ_xPrTJErh';

let sb = null, currentProfile = null, visibleProfiles = [], allParties = [], allProducts = [], activeShift = null, selectedPartyForModal = null, pendingCatalogDataUrl = null, pendingCatalogType = null;
let gpsAutoTimer = null, pendingFieldSelfie = null, customDivisions = ['Bitly', 'Himalayan Heat', 'Cool It', 'Taras'];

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

function showTab(tab) {
  const alertBox = document.getElementById('globalAlert');
  if (alertBox) alertBox.classList.add('hidden');
  ['sales', 'products', 'mfg', 'attendance', 'ops', 'stock', 'hr', 'reports', 'team', 'alerts', 'profile', 'settings'].forEach(t => {
    const cap = t.charAt(0).toUpperCase() + t.slice(1);
    const el = document.getElementById('tab' + cap);
    if (el) el.classList.toggle('hidden', tab !== t);
    const nav = document.getElementById('nav' + cap);
    if (nav) nav.classList.toggle('active', tab === t);
  });
  if (tab === 'sales' && typeof leafletMap !== 'undefined' && leafletMap) {
    setTimeout(() => leafletMap.invalidateSize(true), 200);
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
      notify('Selfie photo captured & ready! Tap Start Duty or Geo-Tag Visit.');
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function getGeoLocation() {
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve({ lat: null, lng: null });
    navigator.geolocation.getCurrentPosition(
      pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve({ lat: null, lng: null }),
      { enableHighAccuracy: true, timeout: 8000 }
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
  try {
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { window.location.href = 'index.html'; return; }

    const { data: profile, error: profErr } = await sb.from('user_profiles').select('*').eq('id', session.user.id).single();
    if (profErr || !profile || profile.is_active === false) { await logout(); return; }

    currentProfile = profile;
    const r = profile.role;

    if (typeof initSettingsModule === 'function') await initSettingsModule().catch(() => {});

    try { await sb.rpc('update_presence', { status_event: 'login' }); } catch (e) {}
    setInterval(() => { sb.rpc('update_presence', { status_event: 'heartbeat' }).catch(() => {}); }, 45000);

    document.getElementById('welcomeText').textContent = profile.full_name + ' (' + (profile.phone || profile.email) + ')';
    document.getElementById('roleBadge').textContent = ROLE_META[r]?.label || r;
    document.getElementById('topAvatar').textContent = (profile.full_name || 'M').charAt(0).toUpperCase();

    const isSalesOrAdmin = ['super_admin', 'vp', 'local_admin', 'regional_manager', 'sales_manager', 'senior_sales', 'sales_rep'].includes(r);
    const canSeeClients = isSalesOrAdmin || ['channel_partner', 'stockist', 'hr'].includes(r);
    if (!canSeeClients) document.getElementById('navSales')?.classList.add('hidden');

    if (!isSalesOrAdmin) {
      document.getElementById('partyFormCard')?.classList.add('hidden');
      document.getElementById('orderFormCard')?.classList.add('hidden');
      document.getElementById('dutyBanner')?.classList.add('hidden');
      document.getElementById('liveRoadmapCard')?.classList.add('hidden');
    }
    if (r === 'hr') {
      document.getElementById('liveRoadmapCard')?.classList.add('hidden');
      document.getElementById('clientTableHeaderNote').textContent = '(HR Masked View: Category & Territory Only)';
    }
    if (['super_admin', 'vp'].includes(r)) document.getElementById('productEditorCard')?.classList.remove('hidden');

    const canSeeAttendance = ['super_admin', 'vp', 'local_admin', 'hr', 'regional_manager', 'sales_manager', 'senior_sales', 'accounts_manager', 'logistics_manager'].includes(r);
    if (canSeeAttendance) document.getElementById('navAttendance')?.classList.remove('hidden');

    if (['super_admin', 'vp', 'local_admin', 'hr'].includes(r)) {
      document.getElementById('navTeam')?.classList.remove('hidden');
      populateAllowedRoles(r);
    }

    const { data: profiles } = await sb.from('user_profiles').select('*').order('created_at', { ascending: false });
    visibleProfiles = profiles || [];

    if (['super_admin', 'vp', 'local_admin', 'hr'].includes(r)) { filterReportingManagers(); renderMembers(); }

    await Promise.all([
      checkTodayDuty().catch(() => {}),
      typeof loadProducts === 'function' ? loadProducts().catch(() => {}) : Promise.resolve(),
      typeof loadParties === 'function' ? loadParties().catch(() => {}) : Promise.resolve(),
      typeof loadOrders === 'function' ? loadOrders().catch(() => {}) : Promise.resolve()
    ]);

    if (typeof renderEnhancedMyProfile === 'function') await renderEnhancedMyProfile().catch(() => {});
    if (isSalesOrAdmin && r !== 'hr') await loadMyLiveRoadmap().catch(() => {});
    if (canSeeAttendance) loadAttendanceAndRoutes().catch(() => {});
    if (typeof initOperationsModule === 'function') await initOperationsModule().catch(() => {});
    if (typeof initHrAndStockModule === 'function') await initHrAndStockModule().catch(() => {});
    if (typeof initAnalyticsAndAiModule === 'function') await initAnalyticsAndAiModule().catch(() => {});
    if (typeof initBeatAndBillingModule === 'function') await initBeatAndBillingModule().catch(() => {});
    if (typeof initManufacturingModule === 'function') await initManufacturingModule().catch(() => {});

    if (!canSeeClients) {
      if (['accounts_manager', 'accounts', 'logistics_manager', 'logistics'].includes(r)) showTab('ops');
      else showTab('products');
    }
  } catch (err) {
    notify('Startup error: ' + err.message, true);
  }
}

(function loadSdk() {
  const s = document.createElement('script');
  s.src = 'https://' + 'cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  s.onload = boot;
  document.head.appendChild(s);
})();
