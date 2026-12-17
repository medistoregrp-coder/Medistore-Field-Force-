async function saveParty(e) {
  e.preventDefault();
  const btn = document.getElementById('savePartyBtn');
  btn.disabled = true;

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
    bank_details: document.getElementById('kBank').value.trim() || null,
    is_active: true
  };

  const { error } = await sb.from('parties').insert(payload);
  if (error) notify(error.message, true);
  else {
    if (activeShift && geo.lat) {
      await sb.from('route_breadcrumbs').insert({
        company_id: currentProfile.company_id, shift_id: activeShift.id, user_id: currentProfile.id,
        lat: geo.lat, lng: geo.lng, label: 'Visited/Added: ' + payload.shop_name
      });
      await loadMyLiveRoadmap();
    }
    notify('Client saved & geo-tagged!');
    e.target.reset();
    toggleWholesaleFields();
    await loadParties();
  }
  btn.disabled = false;
}

async function loadParties() {
  const { data } = await sb.from('parties').select('*').order('created_at', { ascending: false });
  allParties = data || [];

  const dists = visibleProfiles.filter(u => ['stockist', 'channel_partner'].includes(u.role));
  document.getElementById('pDistributor').innerHTML = '<option value="">-- Select Assigned Distributor --</option>' +
    dists.map(d => '<option value="' + d.id + '">' + d.full_name + '</option>').join('');

  const activeParties = allParties.filter(p => p.is_active !== false);
  document.getElementById('oParty').innerHTML = activeParties.length === 0
    ? '<option value="">-- Add an Active Client First --</option>'
    : activeParties.map(p => '<option value="' + p.id + '">' + p.shop_name + ' (' + p.business_type.toUpperCase() + ')</option>').join('');

  updateOrderRate();
  renderFilteredParties();
}

function renderFilteredParties() {
  const filterVal = document.getElementById('clientFilterType')?.value || 'all';
  const searchVal = (document.getElementById('clientSearchInput')?.value || '').toLowerCase().trim();
  const isSuperOrMgr = ['super_admin', 'vp', 'local_admin', 'regional_manager', 'sales_manager'].includes(currentProfile.role);

  const filtered = allParties.filter(p => {
    const matchCat = filterVal === 'all' || p.business_type === filterVal;
    const matchText = !searchVal ||
      (p.shop_name || '').toLowerCase().includes(searchVal) ||
      (p.owner_name || '').toLowerCase().includes(searchVal) ||
      (p.phone || '').includes(searchVal) ||
      (p.address || '').toLowerCase().includes(searchVal);
    return matchCat && matchText;
  });

  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));
  const tbody = document.getElementById('partiesTable');
  if (filtered.length === 0) { tbody.innerHTML = '<tr><td colspan="6">No clients match your search/filter.</td></tr>'; return; }

  tbody.innerHTML = filtered.map(p => {
    const isAct = p.is_active !== false;
    const statusBadge = isAct ? '<span class="badge online">Active</span>' : '<span class="badge disabled">Deactivated</span>';
    const toggleBtn = isSuperOrMgr
      ? '<button class="btn-sm btn-warn" onclick="togglePartyActive(\'' + p.id + '\',' + (!isAct) + ')">' + (isAct ? 'Deactivate' : 'Activate') + '</button>'
      : '';

    return '<tr style="' + (isAct ? '' : 'opacity:0.65;') + '">' +
      '<td><strong>' + p.shop_name + '</strong><br><span class="badge retail">' + p.business_type + '</span> ' + statusBadge + '</td>' +
      '<td>' + p.owner_name + '<br><small>' + p.phone + '</small></td>' +
      '<td><small>' + (p.address || '—') + '</small></td>' +
      '<td><small>GST: ' + (p.gst_no || '—') + '</small><br><small>FSSAI: ' + (p.fssai_no || '—') + '</small></td>' +
      '<td><small>' + (nameMap[p.assigned_rep_id] || 'Rep') + '</small></td>' +
      '<td><button class="btn-sm btn-view" onclick="openPartyModal(\'' + p.id + '\')">360° Details</button>' + toggleBtn + '</td>' +
      '</tr>';
  }).join('');
}

async function togglePartyActive(partyId, nextActiveState) {
  const { error } = await sb.from('parties').update({ is_active: nextActiveState }).eq('id', partyId);
  if (error) notify(error.message, true);
  else { notify(nextActiveState ? 'Client activated!' : 'Client deactivated!'); await loadParties(); }
}

async function openPartyModal(partyId) {
  const p = allParties.find(x => x.id === partyId);
  if (!p) return;
  selectedPartyForModal = p;

  const { data: partyOrders } = await sb.from('orders').select('total_amount, payment_status').eq('party_id', p.id);
  const ordCount = (partyOrders || []).length;
  const totalVol = (partyOrders || []).reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const unpaidVol = (partyOrders || []).filter(o => o.payment_status !== 'paid').reduce((s, o) => s + Number(o.total_amount || 0), 0);

  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));
  document.getElementById('pmTitle').textContent = p.shop_name;
  document.getElementById('pmSub').textContent = p.business_type.toUpperCase() + ' • ' + (p.address || '');

  const mapUrl = 'https://' + 'google.com' + p.lat + ',' + p.lng;
  const mapLink = (p.lat && p.lng) ? '<a href="' + mapUrl + '" target="_blank" style="color:#059669;">View GPS Pin ↗</a>' : 'No GPS pin';

  let html =
    '<div class="meta-item"><small>Owner / Key Person</small><span>' + p.owner_name + '</span></div>' +
    '<div class="meta-item"><small>Mobile</small><span>' + p.phone + '</span></div>' +
    '<div class="meta-item"><small>Assigned Sales Rep</small><span>' + (nameMap[p.assigned_rep_id] || '—') + '</span></div>' +
    '<div class="meta-item"><small>Supplying Distributor</small><span>' + (nameMap[p.assigned_distributor_id] || 'Direct / Company') + '</span></div>' +
    '<div class="meta-item"><small>Total Business Volume</small><span>₹' + totalVol.toFixed(2) + ' (' + ordCount + ' orders)</span></div>' +
    '<div class="meta-item"><small>Unpaid / Credit Balance</small><span>₹' + unpaidVol.toFixed(2) + '</span></div>' +
    '<div class="meta-item"><small>GST No.</small><span>' + (p.gst_no || '—') + '</span></div>' +
    '<div class="meta-item"><small>FSSAI License</small><span>' + (p.fssai_no || '—') + '</span></div>' +
    '<div class="meta-item"><small>Geo-Location</small><span>' + mapLink + '</span></div>' +
    '<div class="meta-item"><small>Status</small><span>' + (p.is_active !== false ? 'Active' : 'Deactivated') + '</span></div>';

  if (p.business_type === 'wholesale' || p.business_type === 'distributor') {
    html +=
      '<div class="meta-item"><small>Existing Companies</small><span>' + (p.existing_companies || '—') + '</span></div>' +
      '<div class="meta-item"><small>Warehouse Size</small><span>' + (p.warehouse_size || '—') + '</span></div>' +
      '<div class="meta-item"><small>Annual Turnover</small><span>' + (p.annual_turnover || '—') + '</span></div>' +
      '<div class="meta-item"><small>Credit & Discount</small><span>₹' + (p.credit_limit || 0) + ' (' + (p.discount_pct || 0) + '%)</span></div>' +
      '<div class="meta-item"><small>Payment & Transport</small><span>' + (p.payment_terms || '—') + ' / ' + (p.transport_name || '—') + '</span></div>' +
      '<div class="meta-item"><small>Bank Details</small><span>' + (p.bank_details || '—') + '</span></div>';
  }

  document.getElementById('pmDetailsGrid').innerHTML = html;

  const canManageClient = ['super_admin', 'vp', 'local_admin', 'regional_manager', 'sales_manager'].includes(currentProfile.role);
  const transferBox = document.getElementById('managerTransferBox');
  if (canManageClient) {
    transferBox.classList.remove('hidden');
    const assignableStaff = visibleProfiles.filter(u => ['sales_rep', 'senior_sales', 'sales_manager', 'regional_manager'].includes(u.role));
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
  else { notify('Client reassigned!'); closePartyModal(); loadParties(); }
}

async function deletePartyApproved() {
  if (!selectedPartyForModal) return;
  if (!confirm('Remove this client permanently?')) return;
  const { error } = await sb.from('parties').delete().eq('id', selectedPartyForModal.id);
  if (error) notify(error.message, true);
  else { notify('Client removed.'); closePartyModal(); loadParties(); }
}

function closePartyModal() {
  document.getElementById('partyModal').classList.add('hidden');
}
