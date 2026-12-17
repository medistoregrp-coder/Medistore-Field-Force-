const SUPABASE_URL = 'https://' + 'fhwjzdjogxhslhtgtkkn.supabase.co';
const SUPABASE_KEY = 'sb_publishable_-X7nNkEooSe2-LiNAXoiMQ_xPrTJErh';
let sb = null, currentProfile = null, visibleProfiles = [], allParties = [], allProducts = [], activeShift = null, selectedPartyForModal = null, pendingCatalogDataUrl = null, pendingCatalogType = null;
let gpsAutoTimer = null, pendingFieldSelfie = null;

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

function showTab(tab) {
  const alertBox = document.getElementById('globalAlert');
  if (alertBox) alertBox.classList.add('hidden');
  ['sales', 'products', 'mfg', 'attendance', 'ops', 'stock', 'hr', 'reports', 'team', 'alerts', 'profile'].forEach(t => {
    const cap = t.charAt(0).toUpperCase() + t.slice(1);
    const el = document.getElementById('tab' + cap);
    if (el) el.classList.toggle('hidden', tab !== t);
    const nav = document.getElementById('nav' + cap);
    if (nav) nav.classList.toggle('active', tab === t);
  });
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
      notify('Selfie photo attached & compressed!');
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

    try { await sb.rpc('update_presence', { status_event: 'login' }); } catch (e) {}
    setInterval(() => { sb.rpc('update_presence', { status_event: 'heartbeat' }).catch(() => {}); }, 45000);

    const wText = document.getElementById('welcomeText');
    if (wText) wText.textContent = profile.full_name + ' (' + (profile.phone || profile.email) + ')';
    const rBadge = document.getElementById('roleBadge');
    if (rBadge) rBadge.textContent = ROLE_META[r]?.label || r;
    const tAvatar = document.getElementById('topAvatar');
    if (tAvatar) tAvatar.textContent = (profile.full_name || 'M').charAt(0).toUpperCase();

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
      const noteEl = document.getElementById('clientTableHeaderNote');
      if (noteEl) noteEl.textContent = '(HR Masked View: Category & Territory Only)';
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
    if (isSalesOrAdmin) await loadMyLiveRoadmap().catch(() => {});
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
    console.error('Boot error:', err);
    notify('Startup error: ' + err.message, true);
  }
}

async function checkTodayDuty() {
  const today = new Date().toISOString().split('T')[0];
  const { data } = await sb.from('attendance_shifts').select('*').eq('user_id', currentProfile.id).eq('shift_date', today).order('punch_in_at', { ascending: false }).limit(1);
  activeShift = (data && data.length > 0 && data[0].status === 'active') ? data[0] : null;
  const statusEl = document.getElementById('dutyStatusText');
  if (!statusEl) return;
  if (activeShift) {
    statusEl.textContent = '● Duty Active since ' + new Date(activeShift.punch_in_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }) + ' (Auto GPS Ping Every 3 Min)';
    document.getElementById('btnPunchIn')?.classList.add('hidden');
    document.getElementById('btnCheckpoint')?.classList.remove('hidden');
    document.getElementById('btnPunchOut')?.classList.remove('hidden');
    if (!gpsAutoTimer) gpsAutoTimer = setInterval(() => recordCheckpoint('Auto Route Ping', true), 180000);
  } else {
    statusEl.textContent = 'Not punched in yet today. Capture selfie (optional) & tap Start Duty.';
    document.getElementById('btnPunchIn')?.classList.remove('hidden');
    document.getElementById('btnCheckpoint')?.classList.add('hidden');
    document.getElementById('btnPunchOut')?.classList.add('hidden');
    if (gpsAutoTimer) { clearInterval(gpsAutoTimer); gpsAutoTimer = null; }
  }
}

async function loadMyLiveRoadmap(targetUserId) {
  const uid = targetUserId || currentProfile.id;
  const today = new Date().toISOString().split('T')[0];
  const { data: shifts } = await sb.from('attendance_shifts').select('id').eq('user_id', uid).eq('shift_date', today);
  const box = document.getElementById('liveRoadmapTimeline');
  const mapFrame = document.getElementById('liveGpsIframe');
  const mapLink = document.getElementById('fullRouteMapLink');
  if (!box) return;

  if (!shifts || shifts.length === 0) {
    box.innerHTML = 'No punch-in recorded today yet.';
    if (mapLink) mapLink.classList.add('hidden');
    const geo = await getGeoLocation();
    if (geo.lat && geo.lng && mapFrame) {
      mapFrame.src = 'https://google.com' + geo.lat + ',' + geo.lng + '&z=15&output=embed';
    }
    return;
  }

  const { data: points } = await sb.from('route_breadcrumbs').select('*').in('shift_id', shifts.map(s => s.id)).order('recorded_at', { ascending: true });
  if (!points || points.length === 0) { box.innerHTML = 'Duty started — waiting for GPS checkpoints.'; return; }

  const latest = points[points.length - 1];
  if (mapFrame && latest.lat && latest.lng) {
    mapFrame.src = 'https://google.com' + latest.lat + ',' + latest.lng + '&z=15&output=embed';
  }

  if (mapLink) {
    mapLink.href = 'https://google.com' + points.map(p => p.lat + ',' + p.lng).join('/');
    mapLink.classList.remove('hidden');
  }

  box.innerHTML = points.map((pt, idx) => {
    const selfieLink = pt.selfie_url ? ' <button type="button" class="btn-sm btn-view" onclick="openDataUrlInNewTab(\'' + pt.selfie_url + '\', \'Field Selfie\')">📷 Selfie</button>' : '';
    return '<div style="padding:7px 10px;border-left:3px solid #10b981;margin-bottom:6px;background:#f8fafc;border-radius:6px;">' +
      '<strong>Stop #' + (idx + 1) + ' (' + new Date(pt.recorded_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }) + '):</strong> ' + (pt.label || 'GPS Point') +
      ' <a href="https://google.com' + pt.lat + ',' + pt.lng + '" target="_blank" style="color:#059669;font-weight:700;margin-left:8px;">[' + Number(pt.lat).toFixed(4) + ', ' + Number(pt.lng).toFixed(4) + ' ↗]</a>' + selfieLink + '</div>';
  }).join('');
}

async function punchInDuty() {
  const geo = await getGeoLocation();
  const selfie = pendingFieldSelfie;
  const { data, error } = await sb.from('attendance_shifts').insert({
    company_id: currentProfile.company_id, user_id: currentProfile.id,
    punch_in_lat: geo.lat, punch_in_lng: geo.lng, punch_in_selfie: selfie, status: 'active'
  }).select().single();
  if (error) { notify(error.message, true); return; }
  activeShift = data;
  if (geo.lat && geo.lng) {
    await sb.from('route_breadcrumbs').insert({
      company_id: currentProfile.company_id, shift_id: activeShift.id, user_id: currentProfile.id,
      lat: geo.lat, lng: geo.lng, label: 'Duty Punch-In Start', selfie_url: selfie
    });
  }
  pendingFieldSelfie = null;
  notify('Duty started with GPS & Selfie geo-tag!'); await checkTodayDuty(); await loadMyLiveRoadmap();
}

async function recordCheckpoint(label, isSilent) {
  if (!activeShift) return;
  const geo = await getGeoLocation();
  if (!geo.lat || !geo.lng) { if (!isSilent) notify('Enable GPS permission on your phone.', true); return; }
  const customNote = !isSilent ? (document.getElementById('visitStopNote')?.value.trim() || label) : label;
  await sb.from('route_breadcrumbs').insert({
    company_id: currentProfile.company_id, shift_id: activeShift.id, user_id: currentProfile.id,
    lat: geo.lat, lng: geo.lng, label: customNote, selfie_url: isSilent ? null : pendingFieldSelfie
  });
  if (!isSilent) {
    pendingFieldSelfie = null;
    if (document.getElementById('visitStopNote')) document.getElementById('visitStopNote').value = '';
    notify('Visit geo-tag & selfie recorded!');
  }
  await loadMyLiveRoadmap();
}

async function punchOutDuty() {
  if (!activeShift) return;
  const geo = await getGeoLocation();
  const selfie = pendingFieldSelfie;
  await sb.from('attendance_shifts').update({
    punch_out_at: new Date().toISOString(), punch_out_lat: geo.lat, punch_out_lng: geo.lng, punch_out_selfie: selfie, status: 'completed'
  }).eq('id', activeShift.id);
  if (geo.lat && geo.lng) {
    await sb.from('route_breadcrumbs').insert({
      company_id: currentProfile.company_id, shift_id: activeShift.id, user_id: currentProfile.id,
      lat: geo.lat, lng: geo.lng, label: 'Duty Punch-Out End', selfie_url: selfie
    });
  }
  pendingFieldSelfie = null;
  notify('Duty completed & logged out!'); await checkTodayDuty(); await loadMyLiveRoadmap();
}

async function loadAttendanceAndRoutes() {
  const { data: profiles } = await sb.from('user_profiles').select('*');
  visibleProfiles = profiles || [];
  const today = new Date().toISOString().split('T')[0];
  const { data: shifts } = await sb.from('attendance_shifts').select('*').eq('shift_date', today);
  const shiftMap = Object.fromEntries((shifts || []).map(s => [s.user_id, s]));
  const isHr = currentProfile.role === 'hr';

  const tbody = document.getElementById('attendanceTable');
  if (!tbody) return;
  tbody.innerHTML = visibleProfiles.filter(p => p.id !== currentProfile.id).map(s => {
    const avail = s.is_online && s.last_seen_at && (Date.now() - new Date(s.last_seen_at).getTime() <= 180000);
    const sh = shiftMap[s.id];
    const inTime = sh ? new Date(sh.punch_in_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }) : 'Not Punched In';
    const outTime = sh && sh.punch_out_at ? new Date(sh.punch_out_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }) : '—';
    const btn = (!isHr && sh) ? '<button class="btn-sm btn-view" onclick="viewStaffLiveRoadmap(\'' + s.id + '\',\'' + s.full_name.replace(/'/g, '') + '\')">View Live Map</button>' : '<small>' + (isHr ? 'HR Attendance Only' : 'No Duty') + '</small>';
    return '<tr><td><strong>' + s.full_name + '</strong></td><td>' + (ROLE_META[s.role]?.label || s.role) + '</td><td><span class="badge ' + (avail ? 'online' : 'offline') + '">' + (avail ? '● Available' : '○ Offline') + '</span></td><td>In: ' + inTime + ' | Out: ' + outTime + '</td><td>' + btn + '</td></tr>';
  }).join('');
}

async function viewStaffLiveRoadmap(userId, staffName) {
  showTab('sales'); document.getElementById('liveRoadmapCard')?.classList.remove('hidden'); notify('Showing live GPS map & route for ' + staffName); await loadMyLiveRoadmap(userId);
}

function populateAllowedRoles(myRole) {
  const myRank = ROLE_META[myRole]?.rank || 0;
  const sel = document.getElementById('mRole');
  if (sel) sel.innerHTML = Object.entries(ROLE_META).filter(([k, m]) => myRole === 'super_admin' || m.rank < myRank).map(([k, m]) => '<option value="' + k + '">' + m.label + '</option>').join('');
}

function filterReportingManagers() {
  const mRoleEl = document.getElementById('mRole');
  if (!mRoleEl) return;
  const targetRank = ROLE_META[mRoleEl.value]?.rank || 0;
  const seniors = visibleProfiles.filter(p => (ROLE_META[p.role]?.rank || 0) > targetRank);
  const opts = '<option value="">-- None / Direct --</option>' +
    seniors.map(s => '<option value="' + s.id + '">' + s.full_name + ' (' + (ROLE_META[s.role]?.label || s.role) + ')</option>').join('');
  if (document.getElementById('mManager')) document.getElementById('mManager').innerHTML = opts;
  if (document.getElementById('mCoManager')) document.getElementById('mCoManager').innerHTML = opts;

  const partners = visibleProfiles.filter(p => ['stockist', 'channel_partner'].includes(p.role));
  if (document.getElementById('mPairedPartner')) {
    document.getElementById('mPairedPartner').innerHTML = '<option value="">-- No Paired Partner --</option>' +
      partners.map(pt => '<option value="' + pt.id + '">' + pt.full_name + '</option>').join('');
  }
}

function renderMembers() {
  const tbody = document.getElementById('membersTable');
  if (!tbody) return;
  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));
  tbody.innerHTML = visibleProfiles.map(m => {
    const rep1 = m.manager_id ? (nameMap[m.manager_id] || 'Senior') : 'Top Mgmt';
    const rep2 = m.secondary_manager_id ? ' + ' + (nameMap[m.secondary_manager_id] || '') : '';
    const viewBtn = '<button class="btn-sm btn-view" onclick="openEmployeeModal(\'' + m.id + '\')">360° / Promote</button>';
    const actions = m.id !== currentProfile.id
      ? viewBtn +
        '<button class="btn-sm btn-warn" onclick="manageMember(\'' + m.id + '\',\'toggle_active\')">' + (m.is_active ? 'Disable' : 'Enable') + '</button>' +
        '<button class="btn-sm btn-del" onclick="manageMember(\'' + m.id + '\',\'delete\')">Quit / Del</button>'
      : viewBtn;
    return '<tr><td><strong>' + m.full_name + '</strong><br><small>' + (m.phone || m.email) + '</small></td>' +
      '<td>' + (ROLE_META[m.role]?.label || m.role) + '<br><small>Reports: ' + rep1 + rep2 + '</small></td>' +
      '<td><span class="badge ' + (m.is_active ? 'online' : 'disabled') + '">' + (m.is_active ? 'Active' : 'Quit / Disabled') + '</span></td>' +
      '<td>' + actions + '</td></tr>';
  }).join('');
}

async function createMember(e) {
  e.preventDefault();
  const btn = document.getElementById('createMemberBtn'); btn.disabled = true;
  const { error } = await sb.rpc('admin_create_member', {
    new_login_id: document.getElementById('mLoginId').value.trim(),
    new_password: document.getElementById('mPass').value,
    new_full_name: document.getElementById('mName').value.trim(),
    new_role: document.getElementById('mRole').value,
    new_phone: null,
    assign_manager_id: document.getElementById('mManager').value || null,
    assign_co_manager_id: document.getElementById('mCoManager')?.value || null,
    assign_partner_id: document.getElementById('mPairedPartner')?.value || null,
    new_territory: document.getElementById('mTerritory').value.trim() || null,
    new_emp_code: document.getElementById('mCode').value.trim() || null
  });
  if (error) notify(error.message, true);
  else { notify('Account created!'); e.target.reset(); const { data } = await sb.from('user_profiles').select('*'); visibleProfiles = data || []; renderMembers(); }
  btn.disabled = false;
}

async function manageMember(id, action) {
  if (action === 'delete' && !confirm('Mark this staff member as quit and permanently remove their login ID?')) return;
  const { error } = await sb.rpc('admin_manage_member', { target_user_id: id, action_type: action });
  if (error) notify(error.message, true);
  else { notify(action === 'delete' ? 'Employee removed from directory.' : 'Status updated.'); const { data } = await sb.from('user_profiles').select('*'); visibleProfiles = data || []; renderMembers(); }
}

(function loadSdk() {
  const s = document.createElement('script');
  s.src = 'https://jsdelivr.net';
  s.onload = boot;
  s.onerror = function() {
    var el = document.getElementById('bootDebugMsg');
    if (el) el.innerHTML = '<span style="color:#b91c1c;font-weight:700;">Failed to load Supabase SDK. Check internet connection.</span>';
  };
  document.head.appendChild(s);
})();
