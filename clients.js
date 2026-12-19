async function saveParty(e) {
  e.preventDefault();
  const btn = document.getElementById('savePartyBtn');
  if (btn) btn.disabled = true;

  const geo = typeof getSmartGeoLocation === 'function' ? await getSmartGeoLocation() : await getGeoLocation();
  const bizType = document.getElementById('pBizType').value;
  const distId = document.getElementById('pDistributor').value || currentProfile.paired_partner_id || null;
  const beatDay = document.getElementById('pBeatDay')?.value || 'Monday';
  const beatArea = document.getElementById('pBeatArea')?.value.trim() || null;

  const payload = {
    company_id: currentProfile.company_id,
    created_by: currentProfile.id,
    assigned_rep_id: currentProfile.id,
    assigned_distributor_id: (bizType === 'retail' || bizType === 'depot_store') ? distId : null,
    business_type: bizType,
    beat_day: beatDay,
    beat_area: beatArea,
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
    is_active: true,
    last_visit_outcome: 'Not Visited'
  };

  const { error } = await sb.from('parties').insert(payload);
  if (error) notify(error.message, true);
  else {
    if (activeShift && geo.lat) {
      await sb.from('route_breadcrumbs').insert({
        company_id: currentProfile.company_id, shift_id: activeShift.id, user_id: currentProfile.id,
        lat: geo.lat, lng: geo.lng, label: 'Added Client: ' + payload.shop_name + ' (' + beatDay + ' Beat)'
      });
    }
    notify('Client "' + payload.shop_name + '" added on ' + beatDay + ' Beat!');
    e.target.reset();
    toggleWholesaleFields();
    await loadParties();
  }
  if (btn) btn.disabled = false;
}

async function loadParties() {
  const { data } = await sb.from('parties').select('*').order('created_at', { ascending: false });
  allParties = data || [];

  const dists = visibleProfiles.filter(u => ['stockist', 'channel_partner'].includes(u.role));
  const distSel = document.getElementById('pDistributor');
  if (distSel) {
    distSel.innerHTML = '<option value="">-- Select Assigned Partner --</option>' +
      dists.map(d => '<option value="' + d.id + '"' + (currentProfile.paired_partner_id === d.id ? ' selected' : '') + '>' + d.full_name + '</option>').join('');
  }

  const activeParties = allParties.filter(p => p.is_active !== false);
  const oPartySel = document.getElementById('oParty');
  if (oPartySel) {
    oPartySel.innerHTML = activeParties.length === 0
      ? '<option value="">-- Add an Active Client First --</option>'
      : activeParties.map(p => '<option value="' + p.id + '">' + p.shop_name + ' [' + (p.beat_day || 'Mon') + ' • ' + p.business_type.toUpperCase() + ']</option>').join('');
  }

  if (['super_admin', 'vp'].includes(currentProfile.role)) {
    document.getElementById('btnAdminExportClients')?.classList.remove('hidden');
  } else {
    document.getElementById('btnAdminExportClients')?.classList.add('hidden');
  }

  if (typeof updateOrderRate === 'function') updateOrderRate();
  renderDailyBeatVisitChecklist();
  renderFilteredParties();
}

async function importBillsOrPartiesCsv(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (currentProfile.role === 'hr') {
    notify('HR cannot upload client lists.', true);
    e.target.value = '';
    return;
  }
  const text = await file.text();
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) {
    notify('CSV file is empty. Header + at least 1 row required.', true);
    e.target.value = '';
    return;
  }

  let imported = 0;
  const validDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map(c => c.replace(/^"|"$/g, '').trim());
    if (cols.length < 3 || !cols[1]) continue;

    const rawType = (cols[0] || 'retail').toLowerCase();
    const bizType = ['retail', 'depot_store', 'wholesale', 'distributor'].includes(rawType) ? rawType : 'retail';
    const rawDay = cols[5] ? cols[5].charAt(0).toUpperCase() + cols[5].slice(1).toLowerCase() : 'Monday';
    const beatDay = validDays.includes(rawDay) ? rawDay : 'Monday';

    const { error } = await sb.from('parties').insert({
      company_id: currentProfile.company_id,
      created_by: currentProfile.id,
      assigned_rep_id: currentProfile.id,
      assigned_distributor_id: (bizType === 'retail' || bizType === 'depot_store') ? (currentProfile.paired_partner_id || null) : null,
      business_type: bizType,
      shop_name: cols[1],
      owner_name: cols[2] || 'Owner',
      phone: cols[3] || '0000000000',
      address: cols[4] || 'Local Market',
      beat_day: beatDay,
      beat_area: cols[6] || null,
      gst_no: cols[7] || null,
      fssai_no: cols[8] || null,
      is_active: true,
      last_visit_outcome: 'Not Visited'
    });
    if (!error) imported++;
  }

  notify('Uploaded ' + imported + ' clients/retailers into your directory!');
  e.target.value = '';
  await loadParties();
}

function exportClientsCsvAdminOnly() {
  if (!['super_admin', 'vp'].includes(currentProfile.role)) {
    notify('Access Denied: Only VP & Super Admin can download data.', true);
    return;
  }
  const rows = [['Category', 'Beat Day', 'Beat Area', 'Shop Name', 'Owner', 'Phone', 'Address', 'GST', 'FSSAI', 'Last Visit']];
  allParties.forEach(p => rows.push([p.business_type, p.beat_day || 'Monday', p.beat_area || '', p.shop_name, p.owner_name, p.phone, p.address, p.gst_no || '', p.fssai_no || '', p.last_visit_outcome || 'Not Visited']));
  const csv = rows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = 'Medistore_Clients_' + new Date().toISOString().split('T')[0] + '.csv';
  a.click();
}

async function switchClientBeatDay(partyId, newBeatDay) {
  const { error } = await sb.from('parties').update({ beat_day: newBeatDay }).eq('id', partyId);
  if (error) notify(error.message, true);
  else { notify('Client switched to ' + newBeatDay + ' Beat!'); await loadParties(); }
}

function renderDailyBeatVisitChecklist() {
  const tbody = document.getElementById('dailyBeatChecklistTable');
  if (!tbody) return;
  const beatDayFilter = document.getElementById('beatChecklistDayFilter')?.value || 'today';
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayName = days[new Date().getDay()];

  let activeList = allParties.filter(p => p.is_active !== false);
  if (beatDayFilter === 'today' && todayName !== 'Sunday') {
    const todayMatches = activeList.filter(p => (p.beat_day || 'Monday') === todayName);
    if (todayMatches.length > 0) activeList = todayMatches;
  } else if (beatDayFilter !== 'all' && beatDayFilter !== 'today') {
    activeList = activeList.filter(p => (p.beat_day || 'Monday') === beatDayFilter);
  }

  if (activeList.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4">No clients scheduled for this beat day.</td></tr>';
    return;
  }

  const todayStr = new Date().toISOString().split('T')[0];
  tbody.innerHTML = activeList.map(p => {
    const visitedToday = p.last_visited_at && p.last_visited_at.startsWith(todayStr);
    const badgeColor = p.last_visit_outcome === 'Repeat Order' || p.last_visit_outcome === 'Good' ? 'online' : (p.last_visit_outcome === 'Bad' ? 'disabled' : 'wholesale');
    return '<tr><td><strong>' + p.shop_name + '</strong> <span class="badge retail">' + p.business_type.replace('_', ' ') + '</span> <span class="badge wholesale">' + (p.beat_day || 'Monday') + '</span><br><small>' + (p.address || '') + '</small></td>' +
      '<td><span class="badge ' + badgeColor + '">' + (p.last_visit_outcome || 'Not Visited') + '</span>' + (visitedToday ? ' <small style="color:#059669;font-weight:700;">(Today)</small>' : '') + '</td>' +
      '<td><select id="visitOutcome_' + p.id + '" style="padding:5px 8px;font-size:12px;width:145px;"><option value="Good">Good Visit</option><option value="Repeat Order">Repeat Order</option><option value="No Order">No Order</option><option value="Bad">Bad / Complaint</option><option value="Follow-Up">Follow-Up</option></select></td>' +
      '<td><button class="btn-sm btn-view" onclick="logClientBeatVisit(\'' + p.id + '\')">Log Visit + GPS</button></td></tr>';
  }).join('');
}

async function logClientBeatVisit(partyId) {
  const p = allParties.find(x => x.id === partyId);
  if (!p) return;
  const outcome = document.getElementById('visitOutcome_' + partyId)?.value || 'Good';
  const geo = typeof getSmartGeoLocation === 'function' ? await getSmartGeoLocation() : await getGeoLocation();

  const { error } = await sb.from('client_visits').insert({
    company_id: currentProfile.company_id, party_id: p.id, visited_by: currentProfile.id,
    outcome: outcome, lat: geo.lat, lng: geo.lng
  });
  if (error) { notify(error.message, true); return; }

  await sb.from('parties').update({
    last_visit_outcome: outcome, last_visited_at: new Date().toISOString(), visit_count: (p.visit_count || 0) + 1
  }).eq('id', p.id);

  if (activeShift && geo.lat && geo.lng) {
    await sb.from('route_breadcrumbs').insert({
      company_id: currentProfile.company_id, shift_id: activeShift.id, user_id: currentProfile.id,
      lat: geo.lat, lng: geo.lng, label: 'Beat Visit: ' + p.shop_name + ' [' + outcome + ']'
    });
  }
  notify('Logged "' + outcome + '" visit at ' + p.shop_name + '!');
  await loadParties();
}

function renderFilteredParties() {
  const r = currentProfile.role;
  const filterVal = document.getElementById('clientFilterType')?.value || 'all';
  const beatVal = document.getElementById('clientBeatFilter')?.value || 'all';
  const searchVal = (document.getElementById('clientSearchInput')?.value || '').toLowerCase().trim();
  const isSuperOrMgr = ['super_admin', 'vp', 'local_admin', 'regional_manager', 'sales_manager'].includes(r);

  const filtered = allParties.filter(p => {
    const matchCat = filterVal === 'all' || p.business_type === filterVal;
    const matchBeat = beatVal === 'all' || (p.beat_day || 'Monday') === beatVal;
    const matchText = !searchVal ||
      (p.shop_name || '').toLowerCase().includes(searchVal) ||
      (p.owner_name || '').toLowerCase().includes(searchVal) ||
      (p.phone || '').includes(searchVal) ||
      (p.address || '').toLowerCase().includes(searchVal);
    return matchCat && matchBeat && matchText;
  });

  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));
  const tbody = document.getElementById('partiesTable');
  if (!tbody) return;
  if (filtered.length === 0) { tbody.innerHTML = '<tr><td colspan="6">No clients match your filter.</td></tr>'; return; }

  if (r === 'hr') {
    tbody.innerHTML = filtered.map((p, i) =>
      '<tr><td><strong>Outlet #' + (i + 1) + '</strong> <span class="badge retail">' + p.business_type.replace('_', ' ') + '</span></td>' +
      '<td><small>Protected (HR Restricted)</small></td><td><small>' + (p.beat_area || 'Territory') + '</small></td>' +
      '<td><small>Protected</small></td><td><small>' + (nameMap[p.assigned_rep_id] || 'Field Rep') + '</small></td>' +
      '<td><span class="badge wholesale">' + (p.last_visit_outcome || 'Not Visited') + '</span></td></tr>'
    ).join('');
    return;
  }

  const beatDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  tbody.innerHTML = filtered.map(p => {
    const isAct = p.is_active !== false;
    const canDel = isSuperOrMgr || p.created_by === currentProfile.id || p.assigned_rep_id === currentProfile.id;
    const beatSwitcher = '<select onchange="switchClientBeatDay(\'' + p.id + '\', this.value)" style="padding:3px 5px;font-size:11px;margin-top:4px;width:110px;">' +
      beatDays.map(d => '<option value="' + d + '"' + ((p.beat_day || 'Monday') === d ? ' selected' : '') + '>' + d + ' Beat</option>').join('') + '</select>';
    const toggleBtn = isSuperOrMgr ? '<button class="btn-sm btn-warn" onclick="togglePartyActive(\'' + p.id + '\',' + (!isAct) + ')">' + (isAct ? 'Deactivate' : 'Activate') + '</button>' : '';
    const delBtn = canDel ? '<button class="btn-sm btn-del" onclick="deletePartyDirect(\'' + p.id + '\',\'' + (p.shop_name || '').replace(/'/g, '') + '\')">Delete</button>' : '';

    return '<tr style="' + (isAct ? '' : 'opacity:0.65;') + '">' +
      '<td><strong>' + p.shop_name + '</strong><br><span class="badge retail">' + p.business_type.replace('_', ' ') + '</span> <span class="badge wholesale">' + (p.last_visit_outcome || 'Not Visited') + '</span><br>' + beatSwitcher + '</td>' +
      '<td>' + p.owner_name + '<br><small>' + p.phone + '</small></td>' +
      '<td><small>' + (p.address || '—') + '</small></td>' +
      '<td><small>GST: ' + (p.gst_no || '—') + '</small><br><small>FSSAI: ' + (p.fssai_no || '—') + '</small></td>' +
      '<td><small>' + (nameMap[p.assigned_rep_id] || 'Rep') + '</small></td>' +
      '<td><button class="btn-sm btn-view" onclick="openPartyModal(\'' + p.id + '\')">360° Details</button>' + toggleBtn + delBtn + '</td></tr>';
  }).join('');
}

async function deletePartyDirect(partyId, shopName) {
  if (!confirm('Permanently delete "' + shopName + '" from Client Directory?')) return;
  const { error } = await sb.from('parties').delete().eq('id', partyId);
  if (error) notify('Could not delete client: ' + error.message, true);
  else { notify('Client "' + shopName + '" deleted!'); await loadParties(); }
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
  document.getElementById('pmSub').textContent = p.business_type.toUpperCase() + ' • ' + (p.beat_day || 'Monday') + ' Beat';
  document.getElementById('pmDetailsGrid').innerHTML =
    '<div class="meta-item"><small>Owner</small><span>' + p.owner_name + ' (' + p.phone + ')</span></div>' +
    '<div class="meta-item"><small>Assigned Beat</small><span>' + (p.beat_day || 'Monday') + (p.beat_area ? ' — ' + p.beat_area : '') + '</span></div>' +
    '<div class="meta-item"><small>Assigned Sales Rep</small><span>' + (nameMap[p.assigned_rep_id] || '—') + '</span></div>' +
    '<div class="meta-item"><small>Total Volume / Unpaid</small><span>₹' + totalVol.toFixed(2) + ' / ₹' + unpaidVol.toFixed(2) + ' (' + ordCount + ' orders)</span></div>';

  const canManageClient = ['super_admin', 'vp', 'local_admin', 'regional_manager', 'sales_manager'].includes(currentProfile.role);
  const transferBox = document.getElementById('managerTransferBox');
  if (canManageClient) {
    transferBox.classList.remove('hidden');
    const assignableStaff = visibleProfiles.filter(u => ['sales_rep', 'senior_sales', 'sales_manager', 'regional_manager'].includes(u.role));
    document.getElementById('transferRepSelect').innerHTML = assignableStaff.map(r => '<option value="' + r.id + '">' + r.full_name + '</option>').join('');
  } else transferBox.classList.add('hidden');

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
  if (!selectedPartyForModal || !confirm('Remove this client permanently?')) return;
  const { error } = await sb.from('parties').delete().eq('id', selectedPartyForModal.id);
  if (error) notify(error.message, true);
  else { notify('Client removed.'); closePartyModal(); loadParties(); }
}

function closePartyModal() { document.getElementById('partyModal').classList.add('hidden'); }
