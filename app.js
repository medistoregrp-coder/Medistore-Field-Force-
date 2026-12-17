const SUPABASE_URL = 'https://' + 'fhwjzdjogxhslhtgtkkn.supabase.co';
const SUPABASE_KEY = 'sb_publishable_-X7nNkEooSe2-LiNAXoiMQ_xPrTJErh';
let sb = null;
let currentProfile = null;
let visibleProfiles = [];
let allParties = [];
let allProducts = [];
let activeShift = null;
let selectedPartyForModal = null;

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
  ['sales', 'products', 'attendance', 'team', 'ops', 'profile'].forEach(t => {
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
  }

  if (['super_admin', 'vp', 'local_admin'].includes(profile.role)) {
    document.getElementById('navProducts').classList.remove('hidden');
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
  if (myRank >= 40) loadAttendanceAndRoutes();
  if (typeof initOperationsModule === 'function') await initOperationsModule();
}

async function checkTodayDuty() {
  const today = new Date().toISOString().split('T')[0];
  const { data } = await sb.from('attendance_shifts').select('*').eq('user_id', currentProfile.id).eq('shift_date', today).order('punch_in_at', { ascending: false }).limit(1);
  activeShift = (data && data.length > 0 && data[0].status === 'active') ? data[0] : null;
  const statusEl = document.getElementById('dutyStatusText');

  if (activeShift) {
    const t = new Date(activeShift.punch_in_at).toLocaleTimeString('en-IN', { timeStyle: 'short' });
    statusEl.textContent = '● Duty Active since ' + t + ' (GPS Route Tracking Enabled)';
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
  checkTodayDuty();
}

async function recordCheckpoint(label) {
  if (!activeShift) return;
  const geo = await getGeoLocation();
  if (!geo.lat || !geo.lng) { notify('Enable GPS permission on your phone to tag route stops.', true); return; }
  await sb.from('route_breadcrumbs').insert({
    company_id: currentProfile.company_id, shift_id: activeShift.id, user_id: currentProfile.id,
    lat: geo.lat, lng: geo.lng, label: label
  });
  notify('GPS Checkpoint added to today\'s route!');
}

async function punchOutDuty() {
  if (!activeShift) return;
  const geo = await getGeoLocation();
  await sb.from('attendance_shifts').update({
    punch_out_at: new Date().toISOString(), punch_out_lat: geo.lat, punch_out_lng: geo.lng, status: 'completed'
  }).eq('id', activeShift.id);
  notify('Duty completed & Punch-Out time recorded!');
  checkTodayDuty();
}

async function saveParty(e) {
  e.preventDefault();
  const btn = document.getElementById('savePartyBtn');
  btn.disabled = true;
  btn.textContent = 'Capturing GPS & Saving...';

  const geo = await getGeoLocation();
  const bizType = document.getElementById('pBizType').value;
  const distId = document.getElementById('pDistributor').value || null;

  const payload = {
    company_id: currentProfile.company_id,
    created_by: currentProfile.id,
    assigned_rep_id: currentProfile.id,
    assigned_distributor_id: (bizType === 'retail' || bizType === 'depot_store') ? distId : null,
    business_type: bizType,
    shop_name: document.getElementById('pShopName').value.trim(),
    owner_name: document.getElementById('pOwnerName').value.trim(),
    phone: document.getElementById('pPhone').value.trim(),
    address: document.getElementById('pAddress').value.trim(),
    lat: geo.lat,
    lng: geo.lng,
    gst_no: document.getElementById('pGst').value.trim() || null,
    fssai_no: document.getElementById('pFssai').value.trim() || null,
    remarks: document.getElementById('pRemarks').value.trim() || null,
    existing_companies: document.getElementById('kCompanies').value.trim() || null,
    warehouse_size: document.getElementById('kWarehouse').value.trim() || null,
    annual_turnover: document.getElementById('kTurnover').value.trim() || null,
    trade_license: document.getElementById('kTradeLic').value.trim() || null,
    credit_limit: parseFloat(document.getElementById('kCredit').value) || 0,
    discount_pct: parseFloat(document.getElementById('kDiscount').value) || 0,
    payment_terms: document.getElementById('kPayment').value.trim() || null,
    transport_name: document.getElementById('kTransport').value.trim() || null,
    bank_details: document.getElementById('kBank').value.trim() || null
  };

  const { error } = await sb.from('parties').insert(payload);
  if (error) {
    notify(error.message, true);
  } else {
    if (activeShift && geo.lat) {
      await sb.from('route_breadcrumbs').insert({
        company_id: currentProfile.company_id, shift_id: activeShift.id, user_id: currentProfile.id,
        lat: geo.lat, lng: geo.lng, label: 'Onboarded: ' + payload.shop_name
      });
    }
    notify('Party onboarded & geo-tagged!');
    e.target.reset();
    toggleWholesaleFields();
    await loadParties();
  }
  btn.disabled = false;
  btn.textContent = 'Save Party with GPS Geo-Tag';
}

async function loadParties() {
  const { data } = await sb.from('parties').select('*').order('created_at', { ascending: false });
  allParties = data || [];

  const dists = visibleProfiles.filter(u => ['stockist', 'channel_partner'].includes(u.role));
  document.getElementById('pDistributor').innerHTML = '<option value="">-- Select Assigned Distributor --</option>' +
    dists.map(d => '<option value="' + d.id + '">' + d.full_name + '</option>').join('');

  document.getElementById('oParty').innerHTML = allParties.length === 0
    ? '<option value="">-- Onboard a Party First --</option>'
    : allParties.map(p => '<option value="' + p.id + '">' + p.shop_name + ' (' + p.business_type.toUpperCase() + ')</option>').join('');

  updateOrderRate();

  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));
  const tbody = document.getElementById('partiesTable');
  if (allParties.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5">No parties assigned or onboarded yet.</td></tr>';
    return;
  }

  tbody.innerHTML = allParties.map(p => {
    const badgeClass = p.business_type === 'retail' ? 'retail' : 'wholesale';
    return '<tr>' +
      '<td><strong>' + p.shop_name + '</strong><br><span class="badge ' + badgeClass + '">' + p.business_type + '</span></td>' +
      '<td>' + p.owner_name + '<br><small style="color:#64748b">' + p.phone + '</small></td>' +
      '<td><small>GST: ' + (p.gst_no || '—') + '</small><br><small>FSSAI: ' + (p.fssai_no || '—') + '</small></td>' +
      '<td><small>By: ' + (nameMap[p.created_by] || 'Rep') + '</small><br><small style="color:#047857">Owner: ' + (nameMap[p.assigned_rep_id] || 'Rep') + '</small></td>' +
      '<td><button class="btn-sm btn-view" onclick="openPartyModal(\'' + p.id + '\')">Details / Assign</button></td>' +
      '</tr>';
  }).join('');
}

function openPartyModal(partyId) {
  const p = allParties.find(x => x.id === partyId);
  if (!p) return;
  selectedPartyForModal = p;

  document.getElementById('pmTitle').textContent = p.shop_name;
  document.getElementById('pmSub').textContent = p.business_type.toUpperCase() + ' • ' + (p.address || '');

  const mapUrl = 'https://' + 'google.com' + p.lat + ',' + p.lng;
  const mapLink = (p.lat && p.lng) ? '<a href="' + mapUrl + '" target="_blank" style="color:#059669;">View GPS Pin ↗</a>' : 'No GPS pin';

  let html =
    '<div class="meta-item"><small>Owner / Key Person</small><span>' + p.owner_name + '</span></div>' +
    '<div class="meta-item"><small>Mobile</small><span>' + p.phone + '</span></div>' +
    '<div class="meta-item"><small>GST No.</small><span>' + (p.gst_no || '—') + '</span></div>' +
    '<div class="meta-item"><small>FSSAI License</small><span>' + (p.fssai_no || '—') + '</span></div>' +
    '<div class="meta-item"><small>Geo-Location</small><span>' + mapLink + '</span></div>' +
    '<div class="meta-item"><small>Remarks</small><span>' + (p.remarks || '—') + '</span></div>';

  if (p.business_type === 'wholesale' || p.business_type === 'distributor') {
    html +=
      '<div class="meta-item"><small>Existing Companies</small><span>' + (p.existing_companies || '—') + '</span></div>' +
      '<div class="meta-item"><small>Warehouse Size</small><span>' + (p.warehouse_size || '—') + '</span></div>' +
      '<div class="meta-item"><small>Annual Turnover</small><span>' + (p.annual_turnover || '—') + '</span></div>' +
      '<div class="meta-item"><small>Trade License</small><span>' + (p.trade_license || '—') + '</span></div>' +
      '<div class="meta-item"><small>Credit & Discount</small><span>₹' + (p.credit_limit || 0) + ' (' + (p.discount_pct || 0) + '%)</span></div>' +
      '<div class="meta-item"><small>Payment & Transport</small><span>' + (p.payment_terms || '—') + ' / ' + (p.transport_name || '—') + '</span></div>' +
      '<div class="meta-item"><small>Bank Details</small><span>' + (p.bank_details || '—') + '</span></div>';
  }

  document.getElementById('pmDetailsGrid').innerHTML = html;

  // Direct Ladder Assignment: Super Admin, VP, Local Admin, Regional Manager, Sales Manager assign directly without needing lower approval!
  const directAssignRoles = ['super_admin', 'vp', 'local_admin', 'regional_manager', 'sales_manager'];
  const transferBox = document.getElementById('managerTransferBox');

  if (directAssignRoles.includes(currentProfile.role)) {
    transferBox.classList.remove('hidden');
    transferBox.querySelector('h4').textContent = 'Direct Authority Assignment (No Lower Approval Required)';
    const assignableStaff = visibleProfiles.filter(u =>
      ['sales_rep', 'senior_sales', 'sales_manager', 'regional_manager'].includes(u.role)
    );
    document.getElementById('transferRepSelect').innerHTML = assignableStaff.map(r =>
      '<option value="' + r.id + '">' + r.full_name + ' (' + (ROLE_META[r.role]?.label || r.role) + ')</option>'
    ).join('');
  } else {
    transferBox.classList.add('hidden');
  }

  document.getElementById('partyModal').classList.remove('hidden');
}

async function confirmPartyTransfer() {
  if (!selectedPartyForModal) return;
  const newRepId = document.getElementById('transferRepSelect').value;
  const { error } = await sb.rpc('manager_transfer_party', { target_party_id: selectedPartyForModal.id, new_rep_id: newRepId });
  if (error) notify(error.message, true);
  else {
    notify('Party assigned directly!');
    closePartyModal();
    loadParties();
  }
}

function closePartyModal() {
  document.getElementById('partyModal').classList.add('hidden');
}

async function loadProducts() {
  const { data } = await sb.from('products').select('*').eq('is_active', true).order('name');
  allProducts = data || [];
  document.getElementById('oProduct').innerHTML = allProducts.map(pr =>
    '<option value="' + pr.id + '">[' + pr.sector + '] ' + pr.name + ' (' + pr.unit + ')</option>'
  ).join('');
  document.getElementById('productsTable').innerHTML = allProducts.map(pr =>
    '<tr><td>' + pr.sector + '<br><small>' + (pr.sku_code || '') + '</small></td><td>' + pr.name + '</td><td>₹' + pr.mrp + '</td><td>₹' + pr.retail_rate + '</td><td>₹' + pr.distributor_rate + '</td></tr>'
  ).join('');
  updateOrderRate();
}

async function addProduct(e) {
  e.preventDefault();
  const { error } = await sb.from('products').insert({
    company_id: currentProfile.company_id,
    sector: document.getElementById('prSector').value,
    sku_code: document.getElementById('prSku').value.trim(),
    name: document.getElementById('prName').value.trim(),
    unit: document.getElementById('prUnit').value.trim(),
    mrp: parseFloat(document.getElementById('prMrp').value),
    retail_rate: parseFloat(document.getElementById('prRetail').value),
    distributor_rate: parseFloat(document.getElementById('prDist').value)
  });
  if (error) notify(error.message, true);
  else { notify('Product added!'); e.target.reset(); loadProducts(); }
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
  const routeTarget = isWholesale ? 'Direct Wholesale/Distributor → Routed to ACCOUNTS' : 'Retail/Depot → Routed to ASSIGNED DISTRIBUTOR';
  box.textContent = 'Rate: ₹' + rate + ' × ' + qty + ' = ₹' + total + ' | Route: ' + routeTarget;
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
    total_amount: total,
    notes: document.getElementById('oNotes').value.trim() || null
  }).select().single();

  if (error) { notify(error.message, true); return; }

  await sb.from('order_items').insert({ order_id: order.id, product_id: prod.id, qty: qty, rate: rate, line_total: total });
  notify('Order ' + order.order_no + ' booked (₹' + total + ')!');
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
  const partyMap = Object.fromEntries(allParties.map(p => [p.id, p.shop_name]));
  tbody.innerHTML = data.map(o => {
    const isAcc = o.order_channel === 'direct_wholesale_accounts';
    return '<tr>' +
      '<td><strong>' + o.order_no + '</strong>' + (o.bill_no ? '<br><small style="color:#047857">Bill: ' + o.bill_no + '</small>' : '') + '</td>' +
      '<td>' + (partyMap[o.party_id] || 'Party') + '</td>' +
      '<td><span class="badge ' + (isAcc ? 'wholesale' : 'retail') + '">' + (isAcc ? 'Accounts Bill' : 'Distributor') + '</span></td>' +
      '<td>₹' + o.total_amount + '</td>' +
      '<td><small>Acc: ' + o.accounts_status + '</small><br><small>Log: ' + o.logistics_status + '</small></td>' +
      '</tr>';
  }).join('');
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
    const pinUrl = sh ? ('https://' + 'google.com' + sh.punch_in_lat + ',' + sh.punch_in_lng) : '';
    const routeBtn = (!isHr && sh && sh.punch_in_lat) ? '<a href="' + pinUrl + '" target="_blank" style="color:#059669;font-size:11px;font-weight:800;">View GPS Pin ↗</a>' : '';

    return '<tr>' +
      '<td><strong>' + s.full_name + '</strong></td>' +
      '<td>' + (ROLE_META[s.role]?.label || s.role) + '</td>' +
      '<td><span class="badge ' + (avail ? 'online' : 'offline') + '">' + (avail ? '● Available' : '○ Offline') + '</span></td>' +
      '<td>In: ' + inTime + ' | Out: ' + outTime + '<br>' + routeBtn + '</td>' +
      '<td><small>' + (isHr ? 'HR Attendance Only' : 'Route & Visits Active') + '</small></td>' +
      '</tr>';
  }).join('');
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
