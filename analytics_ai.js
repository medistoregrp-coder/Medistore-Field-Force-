async function initAnalyticsAndAiModule() {
  if (!currentProfile) return;
  const r = currentProfile.role;

  // Strict Role Visibility for Tab 7:
  // HR, Accounts, Logistics, and Clients/Partners DO NOT get Targets/Incentives/Beat Plans
  const blockedFromReports = ['hr', 'accounts_manager', 'accounts', 'logistics_manager', 'logistics', 'channel_partner', 'stockist'];
  if (!blockedFromReports.includes(r)) {
    document.getElementById('navReports').classList.remove('hidden');
  }

  // Only Super Admin, VP, and Local Admin can set Targets/Incentives and use Interactive AI Report Chat
  if (['super_admin', 'vp', 'local_admin'].includes(r)) {
    document.getElementById('setTargetCard').classList.remove('hidden');
    document.getElementById('aiChatCard').classList.remove('hidden');
    document.getElementById('btnAdminExportClients').classList.remove('hidden');
  }

  // Expiry & Damage Claims: Allowed for B2B Partners, Sales/Admins, Accounts (Credit Note), and Logistics (Pickup)
  // HR is strictly excluded
  if (r !== 'hr') {
    if (['super_admin', 'vp', 'local_admin', 'channel_partner', 'stockist', 'sales_manager', 'regional_manager', 'senior_sales', 'sales_rep'].includes(r)) {
      document.getElementById('submitReturnCard').classList.remove('hidden');
    }
    await loadReturnClaims();
  }

  if (!blockedFromReports.includes(r)) {
    await loadTargetsAndIncentives();
    await runAiReportManager();
  }
}

// --- INTERACTIVE AI REPORT MANAGER CHAT (SUPER ADMIN, VP & LOCAL ADMIN ONLY) ---
async function askAiReportAssistant(e) {
  e.preventDefault();
  const qInput = document.getElementById('aiChatQuestion');
  const q = qInput.value.trim();
  if (!q) return;

  const chatLog = document.getElementById('aiChatHistory');
  chatLog.innerHTML += '<div style="text-align:right;margin:8px 0;"><span style="background:#064e3b;color:#fff;padding:7px 12px;border-radius:10px;display:inline-block;font-size:12.5px;">' + q + '</span></div>';
  qInput.value = '';

  // Query live company records to answer accurately
  const [{ data: orders }, { data: targets }, { data: claims }, { data: tada }, { data: stocks }] = await Promise.all([
    sb.from('orders').select('*'),
    sb.from('sales_targets').select('*'),
    sb.from('return_claims').select('*'),
    sb.from('tada_claims').select('*'),
    sb.from('stock_inventory').select('*')
  ]);

  const ql = q.toLowerCase();
  const ordList = orders || [];
  const totalSales = ordList.reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const totalGst = ordList.reduce((s, o) => s + Number(o.gst_amount || 0), 0);
  const unpaidAmt = ordList.filter(o => o.payment_status !== 'paid').reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const overdueBills = ordList.filter(o => o.due_date && o.payment_status !== 'paid' && new Date(o.due_date) < new Date());
  const pendingBills = ordList.filter(o => o.accounts_status === 'pending').length;
  const pendingDispatch = ordList.filter(o => o.logistics_status !== 'delivered').length;
  const openReturns = (claims || []).filter(c => c.status !== 'credit_note_issued');
  const pendingTada = (tada || []).filter(t => t.status === 'pending');

  // Top & Bottom Rep Calculation
  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));
  const repSales = {};
  ordList.forEach(o => { repSales[o.sales_rep_id] = (repSales[o.sales_rep_id] || 0) + Number(o.total_amount || 0); });
  const rankedReps = Object.entries(repSales).sort((a, b) => b[1] - a[1]);

  let answerHtml = '';
  if (ql.includes('gst') || ql.includes('tax') || ql.includes('bill') || ql.includes('credit') || ql.includes('due') || ql.includes('overdue')) {
    answerHtml = '<strong>GST & Credit Billing Report:</strong><br>' +
      '• Total Billed/Booked Volume: <strong>₹' + totalSales.toFixed(2) + '</strong> (Total GST Component: <strong>₹' + totalGst.toFixed(2) + '</strong>)<br>' +
      '• Unpaid / Credit Outstanding: <strong>₹' + unpaidAmt.toFixed(2) + '</strong><br>' +
      '• Overdue Credit Bills: <strong>' + overdueBills.length + '</strong> bill(s) past due date<br>' +
      '• Pending Medistore Bills (Accounts Queue): <strong>' + pendingBills + '</strong> order(s)';
  } else if (ql.includes('rep') || ql.includes('sales') || ql.includes('top') || ql.includes('target') || ql.includes('performance')) {
    const breakdown = rankedReps.map(([uid, amt], i) => (i + 1) + '. ' + (nameMap[uid] || 'Rep') + ': ₹' + amt.toFixed(2)).join('<br>') || 'No sales booked yet.';
    answerHtml = '<strong>Sales Team Performance Breakdown:</strong><br>' + breakdown +
      '<br>• Active Targets Configured: <strong>' + (targets || []).length + '</strong>';
  } else if (ql.includes('stock') || ql.includes('expiry') || ql.includes('damage') || ql.includes('return')) {
    const totalUnits = (stocks || []).reduce((s, st) => s + Number(st.qty_available || 0), 0);
    answerHtml = '<strong>Inventory & B2B Returns Report:</strong><br>' +
      '• Total Stock Units Across Buckets: <strong>' + totalUnits + '</strong> units<br>' +
      '• Open Expiry/Damage Claims: <strong>' + openReturns.length + '</strong> claim(s) awaiting pickup or Credit Note.';
  } else if (ql.includes('ta') || ql.includes('da') || ql.includes('expense') || ql.includes('attendance') || ql.includes('active')) {
    const activeNow = visibleProfiles.filter(p => p.is_online && p.last_seen_at && (Date.now() - new Date(p.last_seen_at).getTime() <= 180000)).length;
    answerHtml = '<strong>Live Workforce & TA/DA Report:</strong><br>' +
      '• Staff Online Right Now: <strong>' + activeNow + ' / ' + visibleProfiles.length + '</strong><br>' +
      '• Pending TA/DA Claims Awaiting Approval: <strong>' + pendingTada.length + '</strong>';
  } else {
    answerHtml = '<strong>Complete Live Company Audit:</strong><br>' +
      '• Total Revenue: <strong>₹' + totalSales.toFixed(2) + '</strong> (GST: ₹' + totalGst.toFixed(2) + ') across ' + ordList.length + ' orders<br>' +
      '• Top Performer: <strong>' + (rankedReps.length ? (nameMap[rankedReps[0][0]] + ' (₹' + rankedReps[0][1].toFixed(2) + ')') : 'N/A') + '</strong><br>' +
      '• Credit Unpaid: <strong>₹' + unpaidAmt.toFixed(2) + '</strong> (' + overdueBills.length + ' overdue)<br>' +
      '• Operations Queue: ' + pendingBills + ' pending bills, ' + pendingDispatch + ' pending deliveries, ' + openReturns.length + ' open B2B returns, ' + pendingTada.length + ' pending TA/DA claims.';
  }

  chatLog.innerHTML += '<div style="margin:8px 0;padding:10px 12px;background:#ecfdf5;border:1px solid #6ee7b7;border-radius:10px;font-size:12.5px;line-height:1.6;">' + answerHtml + '</div>';
  chatLog.scrollTop = chatLog.scrollHeight;
}

// --- SALES TARGETS & INCENTIVES ---
async function saveSalesTarget(e) {
  e.preventDefault();
  const targetUid = document.getElementById('tgUser').value;
  const monthLbl = document.getElementById('tgMonth').value.trim();
  const amt = parseFloat(document.getElementById('tgAmount').value) || 0;
  const incPct = parseFloat(document.getElementById('tgPct').value) || 0;
  const scheme = document.getElementById('tgScheme').value.trim();

  const { error } = await sb.from('sales_targets').upsert({
    company_id: currentProfile.company_id, assigned_by: currentProfile.id,
    target_user_id: targetUid, month_label: monthLbl, target_amount: amt, incentive_pct: incPct, scheme_note: scheme || null
  }, { onConflict: 'target_user_id,month_label' });

  if (error) notify(error.message, true);
  else { notify('Target & incentive assigned!'); e.target.reset(); loadTargetsAndIncentives(); }
}

async function loadTargetsAndIncentives() {
  const r = currentProfile.role;
  const isAdminSetter = ['super_admin', 'vp', 'local_admin'].includes(r);
  const salesStaff = visibleProfiles.filter(p => ['regional_manager', 'sales_manager', 'senior_sales', 'sales_rep'].includes(p.role));

  const tgSelect = document.getElementById('tgUser');
  if (tgSelect) {
    tgSelect.innerHTML = salesStaff.map(j => '<option value="' + j.id + '">' + j.full_name + ' (' + (ROLE_META[j.role]?.label || j.role) + ')</option>').join('');
  }

  const [{ data: targets }, { data: orders }] = await Promise.all([
    sb.from('sales_targets').select('*').order('created_at', { ascending: false }),
    sb.from('orders').select('sales_rep_id, total_amount')
  ]);

  const salesByUser = {};
  (orders || []).forEach(o => { salesByUser[o.sales_rep_id] = (salesByUser[o.sales_rep_id] || 0) + Number(o.total_amount || 0); });

  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));
  const tbody = document.getElementById('targetsTable');
  if (!tbody) return;
  if (!targets || targets.length === 0) { tbody.innerHTML = '<tr><td colspan="6">No targets assigned yet.</td></tr>'; return; }

  tbody.innerHTML = targets.map(t => {
    const achieved = salesByUser[t.target_user_id] || 0;
    const pct = t.target_amount > 0 ? Math.min(999, ((achieved / t.target_amount) * 100)).toFixed(1) : '0.0';
    const incentiveEarned = achieved >= t.target_amount ? ((achieved * t.incentive_pct) / 100).toFixed(2) : '0.00';
    // Field reps see achievement progress; Admin/VP/Local Admin see full incentive payout calculation
    const incCol = isAdminSetter ? ('<strong>₹' + incentiveEarned + '</strong> (' + t.incentive_pct + '%)') : 'Approved by Admin';

    return '<tr><td><strong>' + (nameMap[t.target_user_id] || 'Staff') + '</strong><br><small>' + t.month_label + '</small></td>' +
      '<td>₹' + t.target_amount + '</td><td>₹' + achieved.toFixed(2) + '</td>' +
      '<td><span class="badge ' + (Number(pct) >= 100 ? 'online' : 'wholesale') + '">' + pct + '%</span></td>' +
      '<td>' + incCol + '</td><td><small>' + (t.scheme_note || '—') + '</small></td></tr>';
  }).join('');
}

// --- B2B EXPIRY & DAMAGE CLAIMS ---
async function submitReturnClaim(e) {
  e.preventDefault();
  const r = currentProfile.role;
  const partyId = document.getElementById('rtParty').value || null;
  if (!['channel_partner', 'stockist'].includes(r)) {
    const selectedParty = allParties.find(p => p.id === partyId);
    if (!selectedParty || !['wholesale', 'distributor'].includes(selectedParty.business_type)) {
      notify('Expiry & Damage returns are strictly for Wholesalers, Distributors, Channel Partners, and Stockists.', true);
      return;
    }
  }
  const prod = allProducts.find(p => p.id === document.getElementById('rtProduct').value);
  const qty = parseInt(document.getElementById('rtQty').value) || 1;
  const val = prod ? (prod.distributor_rate * qty) : 0;

  const { error } = await sb.from('return_claims').insert({
    company_id: currentProfile.company_id, submitted_by: currentProfile.id, party_id: partyId,
    product_id: document.getElementById('rtProduct').value, batch_no: document.getElementById('rtBatch').value.trim(),
    expiry_date: document.getElementById('rtExpiry').value || null, claim_type: document.getElementById('rtType').value,
    qty: qty, claim_value: val
  });

  if (error) notify(error.message, true);
  else { notify('Expiry/Damage claim submitted!'); e.target.reset(); loadReturnClaims(); }
}

async function loadReturnClaims() {
  const b2bParties = allParties.filter(p => ['wholesale', 'distributor'].includes(p.business_type));
  const rtPartySel = document.getElementById('rtParty');
  if (rtPartySel) {
    rtPartySel.innerHTML = '<option value="">-- Self (If Distributor/Stockist) or Select Wholesaler --</option>' +
      b2bParties.map(p => '<option value="' + p.id + '">' + p.shop_name + '</option>').join('');
  }
  const rtProdSel = document.getElementById('rtProduct');
  if (rtProdSel) rtProdSel.innerHTML = allProducts.map(p => '<option value="' + p.id + '">' + p.name + '</option>').join('');

  const { data: claims } = await sb.from('return_claims').select('*').order('created_at', { ascending: false });
  const r = currentProfile.role;
  const isLogistics = ['super_admin', 'vp', 'local_admin', 'logistics_manager', 'logistics'].includes(r);
  const isAccounts = ['super_admin', 'vp', 'local_admin', 'accounts_manager', 'accounts'].includes(r);
  const prodMap = Object.fromEntries(allProducts.map(p => [p.id, p.name]));
  const partyMap = Object.fromEntries(allParties.map(p => [p.id, p.shop_name]));

  const renderRow = c => {
    let actionHtml = c.credit_note_no ? '<strong>CN: ' + c.credit_note_no + '</strong>' : c.status.replace('_', ' ').toUpperCase();
    if (c.status === 'pending_pickup' && isLogistics) {
      actionHtml = '<button class="btn-sm btn-warn" onclick="verifyReturnPickup(\'' + c.id + '\')">Verify Pickup</button>';
    } else if (c.status === 'pickup_verified' && isAccounts) {
      actionHtml = '<input id="cnInput_' + c.id + '" type="text" placeholder="Credit Note #" style="width:105px;padding:4px 6px;margin-right:4px;" />' +
        '<button class="btn-sm btn-view" onclick="issueReturnCreditNote(\'' + c.id + '\')">Issue CN</button>';
    }
    return '<tr><td><strong>' + c.claim_no + '</strong><br><small>' + c.claim_type + '</small></td><td>' + (partyMap[c.party_id] || 'Partner') + '</td>' +
      '<td>' + (prodMap[c.product_id] || 'Product') + ' × ' + c.qty + '<br><small>Batch: ' + c.batch_no + '</small></td><td>₹' + c.claim_value + '</td><td>' + actionHtml + '</td></tr>';
  };

  const html = (claims && claims.length > 0) ? claims.map(renderRow).join('') : '<tr><td colspan="5">No expiry/damage claims recorded.</td></tr>';
  const tbody1 = document.getElementById('returnsTable');
  const tbody2 = document.getElementById('opsReturnsTable');
  if (tbody1) tbody1.innerHTML = html;
  if (tbody2) tbody2.innerHTML = html;
}

async function verifyReturnPickup(claimId) {
  const { error } = await sb.from('return_claims').update({ status: 'pickup_verified', handled_by: currentProfile.id }).eq('id', claimId);
  if (error) notify(error.message, true); else { notify('Pickup verified!'); loadReturnClaims(); }
}

async function issueReturnCreditNote(claimId) {
  const cn = document.getElementById('cnInput_' + claimId).value.trim();
  if (!cn) { notify('Enter Credit Note Number.', true); return; }
  const { error } = await sb.from('return_claims').update({ status: 'credit_note_issued', credit_note_no: cn, handled_by: currentProfile.id }).eq('id', claimId);
  if (error) notify(error.message, true); else { notify('Credit Note #' + cn + ' issued!'); loadReturnClaims(); }
}

function exportClientsCsvAdminOnly() {
  if (!['super_admin', 'vp', 'local_admin'].includes(currentProfile.role)) { notify('Admin only.', true); return; }
  const headers = ['Shop Name', 'Category', 'Owner Name', 'Phone', 'Address', 'GST', 'FSSAI', 'Status'];
  const rows = allParties.map(p => [p.shop_name, p.business_type, p.owner_name, p.phone, p.address || '', p.gst_no || '', p.fssai_no || '', p.is_active !== false ? 'Active' : 'Deactivated']
    .map(v => '"' + String(v).replace(/"/g, '""') + '"').join(','));
  const link = document.createElement('a');
  link.setAttribute('href', encodeURI('data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n')));
  link.setAttribute('download', 'Tamz_Medistore_Clients_' + new Date().toISOString().split('T')[0] + '.csv');
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
}

async function runAiReportManager() {
  const box = document.getElementById('aiReportOutput');
  if (!box) return;
  const [{ data: orders }, { data: claims }] = await Promise.all([sb.from('orders').select('*'), sb.from('return_claims').select('*')]);
  const orderList = orders || [];
  const totalRev = orderList.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
  const unbilledCount = orderList.filter(o => o.accounts_status === 'pending').length;
  const undeliveredCount = orderList.filter(o => o.logistics_status !== 'delivered').length;
  const openReturns = (claims || []).filter(c => c.status !== 'credit_note_issued').length;

  box.innerHTML =
    '<div style="background:#ecfdf5;border:1.5px solid #10b981;border-radius:12px;padding:14px;">' +
      '<strong style="color:#064e3b;font-size:14px;">Live Operational Snapshot (' + new Date().toLocaleDateString('en-IN') + ')</strong>' +
      '<ul style="margin:8px 0 0;padding-left:18px;line-height:1.6;font-size:13px;">' +
        '<li><strong>Permitted Order Pipeline:</strong> ₹' + totalRev.toFixed(2) + ' across ' + orderList.length + ' orders.</li>' +
        '<li><strong>Pending Accounts Billing:</strong> ' + unbilledCount + ' order(s) | <strong>Pending Dispatch:</strong> ' + undeliveredCount + ' order(s).</li>' +
        '<li><strong>Open B2B Expiry/Damage Claims:</strong> ' + openReturns + ' claim(s).</li>' +
      '</ul>' +
    '</div>';
}
