const SUPABASE_URL = 'https://' + 'fhwjzdjogxhslhtgtkkn.supabase.co';
const SUPABASE_KEY = 'sb_publishable_-X7nNkEooSe2-LiNAXoiMQ_xPrTJErh';
let sb = null;
let currentProfile = null;
let visibleProfiles = [];
let allParties = [];
let allProducts = [];
let activeShift = null;
let selectedPartyForModal = null;
let pendingCatalogDataUrl = null;
let pendingCatalogType = null;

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
  box.textContent = msg;
  box.className = isError ? 'alert error' : 'alert';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showTab(tab) {
  document.getElementById('globalAlert').classList.add('hidden');
  ['sales', 'products', 'attendance', 'ops', 'stock', 'hr', 'team', 'profile'].forEach(t => {
    const el = document.getElementById('tab' + t.charAt(0).toUpperCase() + t.slice(1));
    if (el) el.classList.toggle('hidden', tab !== t);
    const nav = document.getElementById('nav' + t.charAt(0).toUpperCase() + t.slice(1));
    if (nav) nav.classList.toggle('active', tab === t);
  });
}

function getGeoLocation() {
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve({ lat: null, lng: null });
    navigator.geolocation.getCurrentPosition(
      pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve({ lat: null, lng: null }),
      { enableHighAccuracy: true, timeout: 7000 }
    );
  });
}

function toggleWholesaleFields() {
  const val = document.getElementById('pBizType').value;
  document.getElementById('wholesaleKybBox').classList.toggle('hidden', val === 'retail' || val === 'depot_store');
}

async function logout() {
  if (sb) {
    try { await sb.rpc('update_presence', { status_event: 'logout' }); } catch (e) {}
    await sb.auth.signOut();
  }
  window.location.href = 'index.html';
}

async function boot() {
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { window.location.href = 'index.html'; return; }

  const { data: profile } = await sb.from('user_profiles').select('*').eq('id', session.user.id).single();
  if (!profile || profile.is_active === false) { await logout(); return; }

  currentProfile = profile;
  const myRank = ROLE_META[profile.role]?.rank || 0;

  await sb.rpc('update_presence', { status_event: 'login' });
  setInterval(() => { sb.rpc('update_presence', { status_event: 'heartbeat' }); }, 45000);

  document.getElementById('welcomeText').textContent = profile.full_name + ' (' + (profile.phone || profile.email) + ')';
  document.getElementById('roleBadge').textContent = ROLE_META[profile.role]?.label || profile.role;
  document.getElementById('topAvatar').textContent = (profile.full_name || 'M').charAt(0).toUpperCase();

  const isSalesOrAdmin = ['super_admin', 'vp', 'local_admin', 'regional_manager', 'sales_manager', 'senior_sales', 'sales_rep'].includes(profile.role);
  if (!isSalesOrAdmin) {
    document.getElementById('partyFormCard').classList.add('hidden');
    document.getElementById('orderFormCard').querySelector('form').classList.add('hidden');
    document.getElementById('dutyBanner').classList.add('hidden');
    document.getElementById('liveRoadmapCard').classList.add('hidden');
  }

  if (['super_admin', 'vp'].includes(profile.role)) {
    document.getElementById('productEditorCard').classList.remove('hidden');
  }
  if (myRank >= 40) {
    document.getElementById('navAttendance').classList.remove('hidden');
  }
  if (['super_admin', 'vp', 'local_admin', 'hr'].includes(profile.role)) {
    document.getElementById('navTeam').classList.remove('hidden');
    populateAllowedRoles(profile.role);
  }

  document.getElementById('myProfileSummary').innerHTML =
    '<div class="meta-item"><small>Name</small><span>' + profile.full_name + '</span></div>' +
    '<div class="meta-item"><small>Role</small><span>' + (ROLE_META[profile.role]?.label || profile.role) + '</span></div>' +
    '<div class="meta-item"><small>Territory / HQ</small><span>' + (profile.territory || 'General') + '</span></div>' +
    '<div class="meta-item"><small>Employee Code</small><span>' + (profile.employee_code || '—') + '</span></div>';

  const { data: profiles } = await sb.from('user_profiles').select('*').order('created_at', { ascending: false });
  visibleProfiles = profiles || [];

  if (['super_admin', 'vp', 'local_admin', 'hr'].includes(profile.role)) {
    filterReportingManagers();
    renderMembers();
  }

  await Promise.all([checkTodayDuty(), loadProducts(), loadParties(), loadOrders()]);
  if (isSalesOrAdmin) await loadMyLiveRoadmap();
  if (myRank >= 40) loadAttendanceAndRoutes();
  if (typeof initOperationsModule === 'function') await initOperationsModule();
  if (typeof initHrAndStockModule === 'function') await initHrAndStockModule();
}

async function checkTodayDuty() {
  const today = new Date().toISOString().split('T')[0];
  const { data } = await sb.from('attendance_shifts').select('*').eq('user_id', currentProfile.id).eq('shift_date', today).order('punch_in_at', { ascending: false }).limit(1);
  activeShift = (data && data.length > 0 && data[0].status === 'active') ? data[0] : null;
  const statusEl = document.getElementById('dutyStatusText');

  if (activeShift) {
    const t = new Date(activeShift.punch_in_at).toLocaleTimeString('en-IN', { timeStyle: 'short' });
    statusEl.textContent = '● Duty Active since ' + t + ' (Live GPS Roadmap Active)';
    document.getElementById('btnPunchIn').classList.add('hidden');
    document.getElementById('btnCheckpoint').classList.remove('hidden');
    document.getElementById('btnPunchOut').classList.remove('hidden');
  } else {
    statusEl.textContent = 'Not punched in yet today. Tap Start Duty to begin GPS route tracking.';
    document.getElementById('btnPunchIn').classList.remove('hidden');
    document.getElementById('btnCheckpoint').classList.add('hidden');
    document.getElementById('btnPunchOut').classList.add('hidden');
  }
}

async function loadMyLiveRoadmap(targetUserId) {
  const uid = targetUserId || currentProfile.id;
  const today = new Date().toISOString().split('T')[0];
  const { data: shifts } = await sb.from('attendance_shifts').select('id').eq('user_id', uid).eq('shift_date', today);
  const box = document.getElementById('liveRoadmapTimeline');
  const mapLink = document.getElementById('fullRouteMapLink');

  if (!shifts || shifts.length === 0) {
    box.innerHTML = 'No punch-in recorded today yet.';
    mapLink.classList.add('hidden');
    return;
  }

  const shiftIds = shifts.map(s => s.id);
  const { data: points } = await sb.from('route_breadcrumbs').select('*').in('shift_id', shiftIds).order('recorded_at', { ascending: true });
  if (!points || points.length === 0) {
    box.innerHTML = 'Duty started — waiting for GPS checkpoints.';
    return;
  }

  const coords = points.map(p => p.lat + ',' + p.lng);
  mapLink.href = 'https://' + 'google.com' + coords.join('/');
  mapLink.classList.remove('hidden');

  box.innerHTML = points.map((pt, idx) => {
    const timeStr = new Date(pt.recorded_at).toLocaleTimeString('en-IN', { timeStyle: 'short' });
    const pinUrl = 'https://' + 'google.com' + pt.lat + ',' + pt.lng;
    return '<div style="padding:7px 10px;border-left:3px solid #10b981;margin-bottom:6px;background:#f8fafc;border-radius:6px;">' +
      '<strong>Stop #' + (idx + 1) + ' (' + timeStr + '):</strong> ' + (pt.label || 'GPS Point') +
      ' <a href="' + pinUrl + '" target="_blank" style="color:#059669;font-weight:700;margin-left:8px;">[' + pt.lat.toFixed(4) + ', ' + pt.lng.toFixed(4) + ' ↗]</a>' +
      '</div>';
  }).join('');
}

async function punchInDuty() {
  const geo = await getGeoLocation();
  const { data, error } = await sb.from('attendance_shifts').insert({
    company_id: currentProfile.company_id,
    user_id: currentProfile.id,
    punch_in_lat: geo.lat,
    punch_in_lng: geo.lng,
    status: 'active'
  }).select().single();

  if (error) { notify(error.message, true); return; }
  activeShift = data;
  if (geo.lat && geo.lng) {
    await sb.from('route_breadcrumbs').insert({
      company_id: currentProfile.company_id, shift_id: activeShift.id, user_id: currentProfile.id,
      lat: geo.lat, lng: geo.lng, label: 'Duty Punch-In Start'
    });
  }
  notify('Duty started & GPS geo-tag recorded!');
  await checkTodayDuty();
  await loadMyLiveRoadmap();
}

async function recordCheckpoint(label) {
  if (!activeShift) return;
  const geo = await getGeoLocation();
  if (!geo.lat || !geo.lng) { notify('Enable GPS permission on your phone to tag route stops.', true); return; }
  await sb.from('route_breadcrumbs').insert({
    company_id: currentProfile.company_id, shift_id: activeShift.id, user_id: currentProfile.id,
    lat: geo.lat, lng: geo.lng, label: label
  });
  notify('GPS Checkpoint added to live roadmap!');
  await loadMyLiveRoadmap();
}

async function punchOutDuty() {
  if (!activeShift) return;
  const geo = await getGeoLocation();
  await sb.from('attendance_shifts').update({
    punch_out_at: new Date().toISOString(), punch_out_lat: geo.lat, punch_out_lng: geo.lng, status: 'completed'
  }).eq('id', activeShift.id);
  notify('Duty completed & Punch-Out time recorded!');
  await checkTodayDuty();
  await loadMyLiveRoadmap();
}

function handleCatalogUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 1500 * 1024) {
    notify('Please upload a JPG/PNG/PDF smaller than 1.5 MB or paste a cloud PDF link.', true);
    e.target.value = '';
    return;
  }
  pendingCatalogType = file.type.includes('pdf') ? 'pdf' : 'image';
  const reader = new FileReader();
  reader.onload = () => { pendingCatalogDataUrl = reader.result; };
  reader.readAsDataURL(file);
}

async function loadProducts() {
  const { data } = await sb.from('products').select('*').eq('is_active', true).order('name');
  allProducts = data || [];
  const isVpOrSuper = ['super_admin', 'vp'].includes(currentProfile.role);

  document.getElementById('oProduct').innerHTML = allProducts.map(pr =>
    '<option value="' + pr.id + '">[' + pr.sector + '] ' + pr.name + ' (' + pr.unit + ')</option>'
  ).join('');

  document.getElementById('productsTable').innerHTML = allProducts.map(pr => {
    const catLink = pr.catalog_url
      ? '<a href="' + pr.catalog_url + '" target="_blank" style="color:#059669;font-weight:800;">View Catalog ↗</a>'
      : '—';
    const delBtn = isVpOrSuper
      ? '<button class="btn-sm btn-del" onclick="removeProduct(\'' + pr.id + '\')">Remove</button>'
      : '—';

    return '<tr>' +
      '<td>' + pr.sector + '<br><small>' + (pr.sku_code || '') + '</small></td>' +
      '<td><strong>' + pr.name + '</strong><br><small>Master Stock: ' + (pr.master_stock_qty || 0) + '</small></td>' +
      '<td>MRP: ₹' + pr.mrp + '<br>Ret: ₹' + pr.retail_rate + ' | Dist: ₹' + pr.distributor_rate + '</td>' +
      '<td>' + catLink + '</td>' +
      '<td>' + delBtn + '</td>' +
      '</tr>';
  }).join('');
  updateOrderRate();
}

async function addProduct(e) {
  e.preventDefault();
  const manualUrl = document.getElementById('prCatalogUrl').value.trim();
  const finalCatalog = pendingCatalogDataUrl || manualUrl || null;

  const { error } = await sb.from('products').insert({
    company_id: currentProfile.company_id,
    sector: document.getElementById('prSector').value,
    sku_code: document.getElementById('prSku').value.trim(),
    name: document.getElementById('prName').value.trim(),
    unit: document.getElementById('prUnit').value.trim(),
    mrp: parseFloat(document.getElementById('prMrp').value),
    retail_rate: parseFloat(document.getElementById('prRetail').value),
    distributor_rate: parseFloat(document.getElementById('prDist').value),
    master_stock_qty: parseInt(document.getElementById('prStock').value) || 0,
    catalog_url: finalCatalog,
    catalog_type: pendingCatalogType || (manualUrl ? 'pdf' : null)
  });

  if (error) notify(error.message, true);
  else {
    notify('Product & catalog added!');
    pendingCatalogDataUrl = null;
    e.target.reset();
    loadProducts();
  }
}

async function removeProduct(prodId) {
  if (!confirm('Remove this product from catalog?')) return;
  const { error } = await sb.from('products').update({ is_active: false }).eq('id', prodId);
  if (error) notify(error.message, true);
  else { notify('Product removed.'); loadProducts(); }
}

function updateOrderRate() {
  const party = allParties.find(p => p.id === document.getElementById('oParty').value);
  const prod = allProducts.find(p => p.id === document.getElementById('oProduct').value);
  const qty = parseInt(document.getElementById('oQty').value) || 1;
  const box = document.getElementById('orderRoutingPreview');
  if (!party || !prod) return;

  const isWholesale = ['wholesale', 'distributor'].includes(party.business_type);
  const rate = isWholesale ? prod.distributor_rate : prod.retail_rate;
  const total = (rate * qty).toFixed(2);
  const routeTarget = isWholesale ? 'Routed to ACCOUNTS for Official Medistore Bill' : 'Routed to ASSIGNED DISTRIBUTOR';
  box.textContent = 'Rate: ₹' + rate + ' × ' + qty + ' = ₹' + total + ' | ' + routeTarget;
}

async function submitOrder(e) {
  e.preventDefault();
  const party = allParties.find(p => p.id === document.getElementById('oParty').value);
  const prod = allProducts.find(p => p.id === document.getElementById('oProduct').value);
  const qty = parseInt(document.getElementById('oQty').value) || 1;
  if (!party || !prod) return;

  const isWholesale = ['wholesale', 'distributor'].includes(party.business_type);
  const rate = isWholesale ? prod.distributor_rate : prod.retail_rate;
  const total = rate * qty;

  const { data: order, error } = await sb.from('orders').insert({
    company_id: currentProfile.company_id,
    party_id: party.id,
    sales_rep_id: currentProfile.id,
    distributor_id: isWholesale ? null : party.assigned_distributor_id,
    order_channel: isWholesale ? 'direct_wholesale_accounts' : 'retail_via_distributor',
    hand_bill_no: document.getElementById('oHandBill').value.trim() || null,
    total_amount: total,
    notes: document.getElementById('oNotes').value.trim() || null
  }).select().single();

  if (error) { notify(error.message, true); return; }

  await sb.from('order_items').insert({ order_id: order.id, product_id: prod.id, qty: qty, rate: rate, line_total: total });
  notify('Order ' + order.order_no + ' booked!');
  e.target.reset();
  loadOrders();
}

async function loadOrders() {
  const { data } = await sb.from('orders').select('*').order('created_at', { ascending: false }).limit(25);
  const tbody = document.getElementById('ordersTable');
  if (!data || data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5">No orders found in your queue.</td></tr>';
    return;
  }
  const canDeleteMedistoreBill = ['super_admin', 'vp', 'accounts_manager', 'accounts'].includes(currentProfile.role);
  const partyMap = Object.fromEntries(allParties.map(p => [p.id, p.shop_name]));

  tbody.innerHTML = data.map(o => {
    const delBtn = canDeleteMedistoreBill
      ? '<button class="btn-sm btn-del" onclick="deleteMedistoreOrder(\'' + o.id + '\')">Delete</button>'
      : '—';
    return '<tr>' +
      '<td><strong>' + o.order_no + '</strong>' + (o.hand_bill_no ? '<br><small>Hand Slip: ' + o.hand_bill_no + '</small>' : '') + '</td>' +
      '<td>' + (partyMap[o.party_id] || 'Client') + '</td>' +
      '<td>' + (o.bill_no ? '<strong style="color:#047857">Medistore #' + o.bill_no + '</strong>' : '<small>Pending Medistore Bill</small>') + '</td>' +
      '<td>₹' + o.total_amount + '</td>' +
      '<td>' + delBtn + '</td>' +
      '</tr>';
  }).join('');
}

async function deleteMedistoreOrder(orderId) {
  if (!confirm('Delete this Medistore order/bill? (Accounts/VP/Super Admin only)')) return;
  const { error } = await sb.from('orders').delete().eq('id', orderId);
  if (error) notify(error.message, true);
  else { notify('Medistore bill deleted.'); loadOrders(); }
}

async function loadAttendanceAndRoutes() {
  const { data: profiles } = await sb.from('user_profiles').select('*');
  visibleProfiles = profiles || [];
  const today = new Date().toISOString().split('T')[0];
  const { data: shifts } = await sb.from('attendance_shifts').select('*').eq('shift_date', today);
  const shiftMap = Object.fromEntries((shifts || []).map(s => [s.user_id, s]));

  const isHr = currentProfile.role === 'hr';
  const staff = visibleProfiles.filter(p => p.id !== currentProfile.id);
  const tbody = document.getElementById('attendanceTable');

  tbody.innerHTML = staff.map(s => {
    const avail = s.is_online && s.last_seen_at && (Date.now() - new Date(s.last_seen_at).getTime() <= 180000);
    const sh = shiftMap[s.id];
    const inTime = sh ? new Date(sh.punch_in_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }) : 'Not Punched In';
    const outTime = sh && sh.punch_out_at ? new Date(sh.punch_out_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }) : '—';
    const roadmapBtn = (!isHr && sh)
      ? '<button class="btn-sm btn-view" onclick="viewStaffLiveRoadmap(\'' + s.id + '\', \'' + s.full_name + '\')">Load Live Roadmap</button>'
      : '<small>' + (isHr ? 'HR Attendance Only' : 'No Duty Today') + '</small>';

    return '<tr>' +
      '<td><strong>' + s.full_name + '</strong></td>' +
      '<td>' + (ROLE_META[s.role]?.label || s.role) + '</td>' +
      '<td><span class="badge ' + (avail ? 'online' : 'offline') + '">' + (avail ? '● Available' : '○ Offline') + '</span></td>' +
      '<td>In: ' + inTime + ' | Out: ' + outTime + '</td>' +
      '<td>' + roadmapBtn + '</td>' +
      '</tr>';
  }).join('');
}

async function viewStaffLiveRoadmap(userId, staffName) {
  showTab('sales');
  document.getElementById('liveRoadmapCard').classList.remove('hidden');
  notify('Showing live GPS roadmap for ' + staffName);
  await loadMyLiveRoadmap(userId);
}

function populateAllowedRoles(myRole) {
  const myRank = ROLE_META[myRole]?.rank || 0;
  const allowed = Object.entries(ROLE_META).filter(([k, m]) => myRole === 'super_admin' || m.rank < myRank);
  document.getElementById('mRole').innerHTML = allowed.map(([k, m]) => '<option value="' + k + '">' + m.label + '</option>').join('');
}

function filterReportingManagers() {
  const targetRank = ROLE_META[document.getElementById('mRole').value]?.rank || 0;
  const seniors = visibleProfiles.filter(p => (ROLE_META[p.role]?.rank || 0) > targetRank);
  document.getElementById('mManager').innerHTML = '<option value="">-- Direct / Default Higher Authority --</option>' +
    seniors.map(s => '<option value="' + s.id + '">' + s.full_name + ' (' + (ROLE_META[s.role]?.label || s.role) + ')</option>').join('');
}

function renderMembers() {
  const tbody = document.getElementById('membersTable');
  tbody.innerHTML = visibleProfiles.map(m => {
    const actions = m.id !== currentProfile.id
      ? '<button class="btn-sm btn-warn" onclick="manageMember(\'' + m.id + '\', \'toggle_active\')">' + (m.is_active ? 'Disable' : 'Enable') + '</button>' +
        '<button class="btn-sm btn-del" onclick="manageMember(\'' + m.id + '\', \'delete\')">Remove</button>'
      : '<small>You</small>';
    return '<tr>' +
      '<td><strong>' + m.full_name + '</strong><br><small>' + (m.phone || m.email) + '</small></td>' +
      '<td>' + (ROLE_META[m.role]?.label || m.role) + '</td>' +
      '<td><span class="badge ' + (m.is_active ? 'online' : 'disabled') + '">' + (m.is_active ? 'Active' : 'Disabled') + '</span></td>' +
      '<td>' + actions + '</td>' +
      '</tr>';
  }).join('');
}

async function createMember(e) {
  e.preventDefault();
  const btn = document.getElementById('createMemberBtn');
  btn.disabled = true;
  const { error } = await sb.rpc('admin_create_member', {
    new_login_id: document.getElementById('mLoginId').value.trim(),
    new_password: document.getElementById('mPass').value,
    new_full_name: document.getElementById('mName').value.trim(),
    new_role: document.getElementById('mRole').value,
    new_phone: null,
    assign_manager_id: document.getElementById('mManager').value || null,
    new_territory: document.getElementById('mTerritory').value.trim() || null,
    new_emp_code: document.getElementById('mCode').value.trim() || null
  });
  if (error) notify(error.message, true);
  else {
    notify('Account created!');
    e.target.reset();
    const { data: profiles } = await sb.from('user_profiles').select('*');
    visibleProfiles = profiles || [];
    renderMembers();
  }
  btn.disabled = false;
}

async function manageMember(id, action) {
  if (action === 'delete' && !confirm('Remove this user?')) return;
  const { error } = await sb.rpc('admin_manage_member', { target_user_id: id, action_type: action });
  if (error) notify(error.message, true);
  else {
    const { data: profiles } = await sb.from('user_profiles').select('*');
    visibleProfiles = profiles || [];
    renderMembers();
  }
}

(function loadSdk() {
  const s = document.createElement('script');
  s.src = 'https://' + 'cdn.' + 'jsdelivr.net/npm/@supabase/supabase-js@2';
  s.onload = boot;
  document.head.appendChild(s);
})();
