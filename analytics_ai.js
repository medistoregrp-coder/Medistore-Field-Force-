async function initAnalyticsAndAiModule() {
  if (!currentProfile) return;
  const r = currentProfile.role;

  // Show Targets, Returns & AI Report Manager tab
  document.getElementById('navReports').classList.remove('hidden');

  // Show Set Target card to anyone who supervises juniors (Senior Sales & above, excluding HR)
  const myRank = ROLE_META[r]?.rank || 0;
  if (myRank >= 40 && r !== 'hr') {
    document.getElementById('setTargetCard').classList.remove('hidden');
  }

  // Show Expiry/Damage Claim submission ONLY to Distributors, Channel Partners, Stockists, or Sales/Admins on behalf of Wholesalers
  const canSubmitReturn = ['super_admin', 'vp', 'local_admin', 'channel_partner', 'stockist', 'sales_manager', 'regional_manager', 'senior_sales', 'sales_rep'].includes(r);
  if (canSubmitReturn) {
    document.getElementById('submitReturnCard').classList.remove('hidden');
  }

  // Admin-Only Client CSV Export button (Super Admin, VP, Local Admin ONLY)
  if (['super_admin', 'vp', 'local_admin'].includes(r)) {
    const exportBtn = document.getElementById('btnAdminExportClients');
    if (exportBtn) exportBtn.classList.remove('hidden');
  }

  await loadTargetsAndIncentives();
  await loadReturnClaims();
  await runAiReportManager();
}

// --- 1. HIERARCHY SALES TARGETS & INCENTIVE CALCULATOR ---
async function saveSalesTarget(e) {
  e.preventDefault();
  const targetUid = document.getElementById('tgUser').value;
  const monthLbl = document.getElementById('tgMonth').value.trim();
  const amt = parseFloat(document.getElementById('tgAmount').value) || 0;
  const incPct = parseFloat(document.getElementById('tgPct').value) || 0;
  const scheme = document.getElementById('tgScheme').value.trim();

  const { error } = await sb.from('sales_targets').upsert({
    company_id: currentProfile.company_id,
    assigned_by: currentProfile.id,
    target_user_id: targetUid,
    month_label: monthLbl,
    target_amount: amt,
    incentive_pct: incPct,
    scheme_note: scheme || null
  }, { onConflict: 'target_user_id,month_label' });

  if (error) notify(error.message, true);
  else {
    notify('Target & scheme saved!');
    e.target.reset();
    loadTargetsAndIncentives();
  }
}

async function loadTargetsAndIncentives() {
  const myRank = ROLE_META[currentProfile.role]?.rank || 0;
  const juniors = visibleProfiles.filter(p => p.id !== currentProfile.id && (ROLE_META[p.role]?.rank || 0) < myRank && !['hr', 'accounts', 'logistics'].includes(p.role));

  const tgSelect = document.getElementById('tgUser');
  if (tgSelect) {
    tgSelect.innerHTML = juniors.map(j =>
      '<option value="' + j.id + '">' + j.full_name + ' (' + (ROLE_META[j.role]?.label || j.role) + ')</option>'
    ).join('');
  }

  const [{ data: targets }, { data: orders }] = await Promise.all([
    sb.from('sales_targets').select('*').order('created_at', { ascending: false }),
    sb.from('orders').select('sales_rep_id, total_amount')
  ]);

  const salesByUser = {};
  (orders || []).forEach(o => {
    salesByUser[o.sales_rep_id] = (salesByUser[o.sales_rep_id] || 0) + Number(o.total_amount || 0);
  });

  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));
  const tbody = document.getElementById('targetsTable');
  if (!tbody) return;

  if (!targets || targets.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6">No targets configured yet.</td></tr>';
    return;
  }

  tbody.innerHTML = targets.map(t => {
    const achieved = salesByUser[t.target_user_id] || 0;
    const pct = t.target_amount > 0 ? Math.min(999, ((achieved / t.target_amount) * 100)).toFixed(1) : '0.0';
    const incentiveEarned = achieved >= t.target_amount ? ((achieved * t.incentive_pct) / 100).toFixed(2) : '0.00';

    return '<tr>' +
      '<td><strong>' + (nameMap[t.target_user_id] || 'Staff') + '</strong><br><small>' + t.month_label + '</small></td>' +
      '<td>₹' + t.target_amount + '</td>' +
      '<td>₹' + achieved.toFixed(2) + '</td>' +
      '<td><span class="badge ' + (Number(pct) >= 100 ? 'online' : 'wholesale') + '">' + pct + '%</span></td>' +
      '<td><strong>₹' + incentiveEarned + '</strong> (' + t.incentive_pct + '%)</td>' +
      '<td><small>' + (t.scheme_note || '—') + '</small></td>' +
      '</tr>';
  }).join('');
}

// --- 2. RETURNS, EXPIRY & DAMAGE CLAIMS (WHOLESALERS, DISTRIBUTORS, CHANNEL PARTNERS & STOCKISTS ONLY) ---
async function submitReturnClaim(e) {
  e.preventDefault();
  const r = currentProfile.role;
  const partyId = document.getElementById('rtParty').value || null;

  // Enforce B2B-only rule on client side as well
  if (!['channel_partner', 'stockist'].includes(r)) {
    const selectedParty = allParties.find(p => p.id === partyId);
    if (!selectedParty || !['wholesale', 'distributor'].includes(selectedParty.business_type)) {
      notify('Expiry & Damage returns are strictly allowed for Wholesalers, Distributors, Channel Partners, and Stockists only.', true);
      return;
    }
  }

  const prod = allProducts.find(p => p.id === document.getElementById('rtProduct').value);
  const qty = parseInt(document.getElementById('rtQty').value) || 1;
  const val = prod ? (prod.distributor_rate * qty) : 0;

  const { error } = await sb.from('return_claims').insert({
    company_id: currentProfile.company_id,
    submitted_by: currentProfile.id,
    party_id: partyId,
    product_id: document.getElementById('rtProduct').value,
    batch_no: document.getElementById('rtBatch').value.trim(),
    expiry_date: document.getElementById('rtExpiry').value || null,
    claim_type: document.getElementById('rtType').value,
    qty: qty,
    claim_value: val
  });

  if (error) notify(error.message, true);
  else {
    notify('Expiry/Damage claim submitted for Logistics pickup & Accounts Credit Note!');
    e.target.reset();
    loadReturnClaims();
  }
}

async function loadReturnClaims() {
  const b2bParties = allParties.filter(p => ['wholesale', 'distributor'].includes(p.business_type));
  const rtPartySel = document.getElementById('rtParty');
  if (rtPartySel) {
    rtPartySel.innerHTML = '<option value="">-- Self (If Distributor/Stockist) or Select Wholesaler --</option>' +
      b2bParties.map(p => '<option value="' + p.id + '">' + p.shop_name + ' (' + p.business_type.toUpperCase() + ')</option>').join('');
  }

  const rtProdSel = document.getElementById('rtProduct');
  if (rtProdSel) {
    rtProdSel.innerHTML = allProducts.map(p => '<option value="' + p.id + '">' + p.name + ' (Dist Rate: ₹' + p.distributor_rate + ')</option>').join('');
  }

  const { data: claims } = await sb.from('return_claims').select('*').order('created_at', { ascending: false });
  const tbody = document.getElementById('returnsTable');
  if (!tbody) return;

  if (!claims || claims.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5">No expiry/damage claims recorded.</td></tr>';
    return;
  }

  const r = currentProfile.role;
  const isLogistics = ['super_admin', 'vp', 'local_admin', 'logistics_manager', 'logistics'].includes(r);
  const isAccounts = ['super_admin', 'vp', 'local_admin', 'accounts_manager', 'accounts'].includes(r);
  const prodMap = Object.fromEntries(allProducts.map(p => [p.id, p.name]));
  const partyMap = Object.fromEntries(allParties.map(p => [p.id, p.shop_name]));

  tbody.innerHTML = claims.map(c => {
    let actionHtml = c.credit_note_no ? '<strong>CN: ' + c.credit_note_no + '</strong>' : c.status.replace('_', ' ').toUpperCase();

    if (c.status === 'pending_pickup' && isLogistics) {
      actionHtml = '<button class="btn-sm btn-warn" onclick="verifyReturnPickup(\'' + c.id + '\')">Verify Pickup</button>';
    } else if (c.status === 'pickup_verified' && isAccounts) {
      actionHtml = '<input id="cnInput_' + c.id + '" type="text" placeholder="Credit Note #" style="width:110px;padding:4px 6px;margin-right:4px;" />' +
        '<button class="btn-sm btn-view" onclick="issueReturnCreditNote(\'' + c.id + '\')">Issue CN</button>';
    }

    return '<tr>' +
      '<td><strong>' + c.claim_no + '</strong><br><small>' + c.claim_type + '</small></td>' +
      '<td>' + (partyMap[c.party_id] || 'Distributor/Partner') + '</td>' +
      '<td>' + (prodMap[c.product_id] || 'Product') + ' × ' + c.qty + '<br><small>Batch: ' + c.batch_no + '</small></td>' +
      '<td>₹' + c.claim_value + '</td>' +
      '<td>' + actionHtml + '</td>' +
      '</tr>';
  }).join('');
}

async function verifyReturnPickup(claimId) {
  const { error } = await sb.from('return_claims').update({ status: 'pickup_verified', handled_by: currentProfile.id }).eq('id', claimId);
  if (error) notify(error.message, true);
  else { notify('Return pickup verified! Routed to Accounts for Credit Note.'); loadReturnClaims(); }
}

async function issueReturnCreditNote(claimId) {
  const cn = document.getElementById('cnInput_' + claimId).value.trim();
  if (!cn) { notify('Enter Credit Note Number.', true); return; }
  const { error } = await sb.from('return_claims').update({
    status: 'credit_note_issued',
    credit_note_no: cn,
    handled_by: currentProfile.id
  }).eq('id', claimId);
  if (error) notify(error.message, true);
  else { notify('Credit Note #' + cn + ' issued!'); loadReturnClaims(); }
}

// --- 3. ADMIN-ONLY CSV/EXCEL EXPORT & PRINTABLE PDF INVOICE ---
function exportClientsCsvAdminOnly() {
  if (!['super_admin', 'vp', 'local_admin'].includes(currentProfile.role)) {
    notify('Security Alert: Only Super Admin, VP, or Local Admin can export client lists.', true);
    return;
  }
  const headers = ['Shop Name', 'Category', 'Owner Name', 'Phone', 'Address', 'GST', 'FSSAI', 'Credit Limit', 'Discount %'];
  const rows = allParties.map(p => [
    p.shop_name, p.business_type, p.owner_name, p.phone, p.address || '', p.gst_no || '', p.fssai_no || '', p.credit_limit || 0, p.discount_pct || 0
  ].map(val => '"' + String(val).replace(/"/g, '""') + '"').join(','));

  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
  const link = document.createElement('a');
  link.setAttribute('href', encodeURI(csvContent));
  link.setAttribute('download', 'Tamz_Medistore_Clients_' + new Date().toISOString().split('T')[0] + '.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  notify('Client Master CSV exported!');
}

function printMedistoreInvoice(orderNo, partyName, billNo, handSlip, amount, dateStr) {
  const w = window.open('', '_blank', 'width=800,height=650');
  w.document.write(
    '<html><head><title>Medistore Invoice ' + (billNo || orderNo) + '</title>' +
    '<style>body{font-family:system-ui,sans-serif;padding:30px;color:#0f172a;} .box{border:2px solid #064e3b;padding:24px;border-radius:12px;} h1{color:#064e3b;margin:0;} table{width:100%;border-collapse:collapse;margin-top:20px;} th,td{border:1px solid #cbd5e1;padding:10px;text-align:left;} th{background:#ecfdf5;}</style></head><body>' +
    '<div class="box"><h1>MEDISTORE — TAMZ GROUP</h1><p>Official Order & Billing Summary</p><hr/>' +
    '<p><strong>Order No:</strong> ' + orderNo + ' &nbsp;|&nbsp; <strong>Date:</strong> ' + dateStr + '</p>' +
    '<p><strong>Medistore Bill No:</strong> ' + (billNo || 'Proforma / Pending') + ' &nbsp;|&nbsp; <strong>Hand Slip:</strong> ' + (handSlip || '—') + '</p>' +
    '<p><strong>Client / Party:</strong> ' + partyName + '</p>' +
    '<table><thead><tr><th>Description</th><th>Net Payable Amount</th></tr></thead>' +
    '<tbody><tr><td>Pharmaceutical / Wellness Order Supply (' + orderNo + ')</td><td><strong>₹' + amount + '</strong></td></tr></tbody></table>' +
    '<p style="margin-top:30px;font-size:12px;color:#64748b;">Authorized Computer-Generated Document • Medistore Field Force</p></div>' +
    '<script>window.print();<\/script></body></html>'
  );
  w.document.close();
}

// --- 4. AI REPORT MANAGER (Real-Time Operational & Sales Insights) ---
async function runAiReportManager() {
  const box = document.getElementById('aiReportOutput');
  if (!box) return;
  box.innerHTML = 'Analyzing live sales, billing, attendance, and target pipelines...';

  const [{ data: orders }, { data: targets }, { data: claims }] = await Promise.all([
    sb.from('orders').select('*'),
    sb.from('sales_targets').select('*'),
    sb.from('return_claims').select('*')
  ]);

  const orderList = orders || [];
  const totalRev = orderList.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
  const unbilledCount = orderList.filter(o => o.accounts_status === 'pending').length;
  const undeliveredCount = orderList.filter(o => o.logistics_status !== 'delivered').length;
  const openReturns = (claims || []).filter(c => c.status !== 'credit_note_issued').length;

  const onlineStaff = visibleProfiles.filter(p => p.id !== currentProfile.id && p.is_online && p.last_seen_at && (Date.now() - new Date(p.last_seen_at).getTime() <= 180000)).length;

  // Rank top performer from permitted orders
  const repTotals = {};
  orderList.forEach(o => { repTotals[o.sales_rep_id] = (repTotals[o.sales_rep_id] || 0) + Number(o.total_amount || 0); });
  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));
  const sortedReps = Object.entries(repTotals).sort((a, b) => b[1] - a[1]);
  const topRepText = sortedReps.length > 0
    ? (nameMap[sortedReps[0][0]] || 'Top Rep') + ' (₹' + sortedReps[0][1].toFixed(2) + ')'
    : 'No orders recorded yet';

  box.innerHTML =
    '<div style="background:#ecfdf5;border:1.5px solid #10b981;border-radius:12px;padding:14px;margin-bottom:12px;">' +
      '<strong style="color:#064e3b;font-size:14px;">AI Executive Brief (' + new Date().toLocaleDateString('en-IN') + ')</strong>' +
      '<ul style="margin:8px 0 0;padding-left:18px;line-height:1.6;">' +
        '<li><strong>Pipeline Volume:</strong> ₹' + totalRev.toFixed(2) + ' across ' + orderList.length + ' permitted orders.</li>' +
        '<li><strong>Top Revenue Contributor:</strong> ' + topRepText + '.</li>' +
        '<li><strong>Live Team Presence:</strong> ' + onlineStaff + ' subordinate(s) actively online right now.</li>' +
        '<li><strong>Billing & Dispatch Bottlenecks:</strong> ' + unbilledCount + ' order(s) awaiting Medistore Bill; ' + undeliveredCount + ' order(s) pending final delivery.</li>' +
        '<li><strong>B2B Returns Watch:</strong> ' + openReturns + ' expiry/damage claim(s) awaiting pickup or Credit Note.</li>' +
      '</ul>' +
    '</div>';
}
