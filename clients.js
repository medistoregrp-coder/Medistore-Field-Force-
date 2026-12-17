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
    bank_details: document.getElementById('kBank').value.trim() || null
  };

  const { error } = await sb.from('parties').insert(payload);
  if (error) {
    notify(error.message, true);
  } else {
    if (activeShift && geo.lat) {
      await sb.from('route_breadcrumbs').insert({
        company_id: currentProfile.company_id, shift_id: activeShift.id, user_id: currentProfile.id,
        lat: geo.lat, lng: geo.lng, label: 'Onboarded Client: ' + payload.shop_name
      });
      await renderVisualRoadmap(currentProfile.id);
    }
    notify('Client added & geo-tagged!');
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

  document.getElementById('oParty').innerHTML = allParties.length === 0
    ? '<option value="">-- Add a Client First --</option>'
    : allParties.map(p => '<option value="' + p.id + '">' + p.shop_name + ' (' + p.business_type.toUpperCase() + ')</option>').join('');

  updateOrderRate();
  renderFilteredParties();
  if (typeof loadBeatPlans === 'function') loadBeatPlans();
}

function renderFilteredParties() {
  const filterVal = document.getElementById('clientFilterType')?.value || 'all';
  const searchVal = (document.getElementById('clientSearchInput')?.value || '').toLowerCase().trim();

  let filtered = filterVal === 'all' ? allParties : allParties.filter(p => p.business_type === filterVal);
  if (searchVal) {
    filtered = filtered.filter(p =>
      (p.shop_name || '').toLowerCase().includes(searchVal) ||
      (p.owner_name || '').toLowerCase().includes(searchVal) ||
      (p.phone || '').toLowerCase().includes(searchVal) ||
      (p.address || '').toLowerCase().includes(searchVal)
    );
  }

  const countBadge = document.getElementById('clientTotalCount');
  if (countBadge) countBadge.textContent = filtered.length + ' client(s)';

  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));
  const tbody = document.getElementById('partiesTable');

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5">No clients found matching your filter.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(p => {
    const badgeClass = p.business_type === 'retail' ? 'retail' : 'wholesale';
    const distName = p.assigned_distributor_id ? (nameMap[p.assigned_distributor_id] || 'Distributor') : 'Direct / HQ';
    const safeShop = (p.shop_name || '').replace(/'/g, '');
    return '<tr>' +
      '<td><strong>' + p.shop_name + '</strong> <span class="badge ' + badgeClass + '">' + p.business_type + '</span><br><small style="color:#475569">' + (p.address || '') + '</small></td>' +
      '<td>' + p.owner_name + '<br><small style="color:#64748b">' + p.phone + '</small></td>' +
      '<td><small>GST: ' + (p.gst_no || '—') + '</small><br><small>FSSAI: ' + (p.fssai_no || '—') + '</small></td>' +
      '<td><small>Rep: <strong>' + (nameMap[p.assigned_rep_id] || 'Rep') + '</strong></small><br><small style="color:#047857">Dist: ' + distName + '</small></td>' +
      '<td>' +
        '<button class="btn-sm btn-warn" onclick="checkInClientVisit(\'' + p.id + '\', \'' + safeShop + '\')">📍 Visit</button>' +
        '<button class="btn-sm btn-view" onclick="openPartyModal(\'' + p.id + '\')">Details</button>' +
      '</td>' +
      '</tr>';
  }).join('');
}

async function checkInClientVisit(partyId, shopName) {
  if (!activeShift) {
    notify('Tap "Start Duty (GPS Punch In)" first before checking in at a client.', true);
    return;
  }
  await recordCheckpoint('Visited Client: ' + shopName);
  const oParty = document.getElementById('oParty');
  if (oParty) {
    oParty.value = partyId;
    updateOrderRate();
  }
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
  if (!confirm('Remove this client permanently? (Manager Approved)')) return;
  const { error } = await sb.from('parties').delete().eq('id', selectedPartyForModal.id);
  if (error) notify(error.message, true);
  else { notify('Client removed.'); closePartyModal(); loadParties(); }
}

function closePartyModal() {
  document.getElementById('partyModal').classList.add('hidden');
}
