let cachedAiMetrics = null;

async function initAnalyticsAndAiModule() {
  if (!currentProfile) return;
  const r = currentProfile.role;
  const myRank = ROLE_META[r]?.rank || 0;

  // Accounts Executives & HR do not access Sales Reports/Targets/Beat Plans
  if (['hr', 'accounts', 'accounts_manager'].includes(r)) return;

  document.getElementById('navReports').classList.remove('hidden');

  // Show Interactive Executive AI Chat strictly for VP, Local Admin & Super Admin
  if (['super_admin', 'vp', 'local_admin'].includes(r)) {
    const chatBox = document.getElementById('aiChatBox');
    if (chatBox) chatBox.classList.remove('hidden');
  }

  // Logistics sees only Returns & Supply Summary (hides Beat & Sales Targets)
  if (['logistics', 'logistics_manager'].includes(r)) {
    document.getElementById('beatSectionGrid')?.classList.add('hidden');
    document.getElementById('targetSectionGrid')?.classList.add('hidden');
  }

  if (myRank >= 40 && !['logistics', 'logistics_manager'].includes(r)) {
    document.getElementById('setTargetCard').classList.remove('hidden');
  }

  if (['super_admin', 'vp', 'local_admin', 'stockist', 'channel_partner', 'regional_manager', 'sales_manager'].includes(r)) {
    document.getElementById('submitReturnCard').classList.remove('hidden');
  }

  await loadTargetsAndReturns();
  await runAiReportManager();
}

async function saveSalesTarget(e) {
  e.preventDefault();
  const targetUserId = document.getElementById('tgUser').value;
  const monthLabel = document.getElementById('tgMonth').value.trim();
  const targetAmt = parseFloat(document.getElementById('tgAmount').value) || 0;
  const incPct = parseFloat(document.getElementById('tgPct').value) || 0;
  const scheme = document.getElementById('tgScheme').value.trim() || null;

  const { error } = await sb.from('sales_targets').upsert({
    company_id: currentProfile.company_id, user_id: targetUserId, assigned_by: currentProfile.id,
    month_label: monthLabel, target_amount: targetAmt, incentive_pct: incPct, product_scheme: scheme
  }, { onConflict: 'user_id,month_label' });

  if (error) notify(error.message, true);
  else { notify('Sales Target & Scheme assigned!'); e.target.reset(); loadTargetsAndReturns(); }
}

async function submitReturnClaim(e) {
  e.preventDefault();
  const partyId = document.getElementById('rtParty').value || null;
  const prodId = document.getElementById('rtProduct').value;
  const qty = parseInt(document.getElementById('rtQty').value) || 1;
  const prod = allProducts.find(p => p.id === prodId);
  const claimVal = prod ? (Number(prod.distributor_rate) * qty).toFixed(2) : 0;

  const { error } = await sb.from('return_claims').insert({
    company_id: currentProfile.company_id, party_id: partyId, submitted_by: currentProfile.id,
    product_id: prodId, batch_no: document.getElementById('rtBatch').value.trim(),
    expiry_date: document.getElementById('rtExpiry').value || null, qty: qty,
    claim_type: document.getElementById('rtType').value, claim_value: claimVal
  });

  if (error) notify(error.message, true);
  else { notify('Expiry/Damage claim submitted to Logistics!'); e.target.reset(); loadTargetsAndReturns(); }
}

async function loadTargetsAndReturns() {
  const r = currentProfile.role;
  const myRank = ROLE_META[r]?.rank || 0;
  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));

  const juniors = visibleProfiles.filter(p => p.id !== currentProfile.id && (ROLE_META[p.role]?.rank || 0) < myRank);
  const tgSel = document.getElementById('tgUser');
  if (tgSel) tgSel.innerHTML = juniors.map(j => '<option value="' + j.id + '">' + j.full_name + '</option>').join('');

  const b2bParties = allParties.filter(p => ['wholesale', 'distributor'].includes(p.business_type));
  const rtPartySel = document.getElementById('rtParty');
  if (rtPartySel) {
    rtPartySel.innerHTML = '<option value="">-- Self / Partner Stock --</option>' +
      b2bParties.map(p => '<option value="' + p.id + '">' + p.shop_name + '</option>').join('');
  }
  const rtProdSel = document.getElementById('rtProduct');
  if (rtProdSel) rtProdSel.innerHTML = allProducts.map(p => '<option value="' + p.id + '">' + p.name + '</option>').join('');

  const [{ data: targets }, { data: orders }, { data: claims }] = await Promise.all([
    sb.from('sales_targets').select('*').order('created_at', { ascending: false }),
    sb.from('orders').select('sales_rep_id, distributor_id, total_amount, accounts_status'),
    sb.from('return_claims').select('*').order('created_at', { ascending: false })
  ]);

  const validOrders = (orders || []).filter(o => o.accounts_status !== 'rejected');
  const tgTbody = document.getElementById('targetsTable');
  if (tgTbody) {
    tgTbody.innerHTML = (targets || []).map(t => {
      const achieved = validOrders.filter(o => o.sales_rep_id === t.user_id || o.distributor_id === t.user_id).reduce((s, o) => s + Number(o.total_amount || 0), 0);
      const pct = t.target_amount > 0 ? Math.min(100, Math.round((achieved / t.target_amount) * 100)) : 0;
      const incEarned = ((achieved * Number(t.incentive_pct || 0)) / 100).toFixed(2);
      return '<tr><td><strong>' + (nameMap[t.user_id] || 'Staff') + '</strong><br><small>' + t.month_label + '</small></td>' +
        '<td>₹' + t.target_amount + '</td><td>₹' + achieved.toFixed(2) + '</td>' +
        '<td><span class="badge ' + (pct >= 100 ? 'online' : 'retail') + '">' + pct + '%</span></td>' +
        '<td><strong>₹' + incEarned + '</strong></td><td><small>' + (t.product_scheme || '—') + '</small></td></tr>';
    }).join('') || '<tr><td colspan="6">No targets assigned yet.</td></tr>';
  }

  const prodMap = Object.fromEntries(allProducts.map(p => [p.id, p.name]));
  const partyMap = Object.fromEntries(allParties.map(p => [p.id, p.shop_name]));
  const isLog = ['super_admin', 'vp', 'logistics_manager', 'logistics'].includes(r);

  const rtTbody = document.getElementById('returnsTable');
  if (rtTbody) {
    rtTbody.innerHTML = (claims || []).map(c => {
      let actionHtml = c.status.toUpperCase();
      if (isLog && c.status === 'pending_logistics') {
        actionHtml = '<button class="btn-sm btn-view" onclick="verifyReturnPickup(\'' + c.id + '\')">Verify Pickup</button>';
      }
      return '<tr><td><strong>' + c.claim_no + '</strong><br><small>' + c.claim_type + '</small></td>' +
        '<td>' + (partyMap[c.party_id] || nameMap[c.submitted_by] || 'Partner') + '</td>' +
        '<td>' + (prodMap[c.product_id] || 'Product') + '<br><small>Batch: ' + c.batch_no + ' (Qty: ' + c.qty + ')</small></td>' +
        '<td>₹' + c.claim_value + '</td><td>' + actionHtml + '</td></tr>';
    }).join('') || '<tr><td colspan="5">No expiry/damage claims logged.</td></tr>';
  }
}

async function verifyReturnPickup(claimId) {
  const { error } = await sb.from('return_claims').update({ status: 'verified_by_logistics', verified_by: currentProfile.id }).eq('id', claimId);
  if (error) notify(error.message, true); else { notify('Return verified by Logistics!'); loadTargetsAndReturns(); }
}

// AI Product & Client Performance Grading (Good-Selling, Average, Bad/Slow-Selling)
async function runAiReportManager() {
  const out = document.getElementById('aiReportOutput');
  if (!out) return;
  out.innerHTML = '<div class="alert">Analyzing live Products, Retail/Depot/Distributors & Sales velocity...</div>';

  const [{ data: orders }, { data: orderItems }, { data: shifts }, { data: returns }] = await Promise.all([
    sb.from('orders').select('id, party_id, total_amount, accounts_status, logistics_status, payment_status'),
    sb.from('order_items').select('product_id, qty, line_total'),
    sb.from('attendance_shifts').select('user_id').eq('shift_date', new Date().toISOString().split('T')[0]),
    sb.from('return_claims').select('claim_value, status')
  ]);

  const validOrders = (orders || []).filter(o => o.accounts_status !== 'rejected');
  const totalSales = validOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const unpaidDues = validOrders.filter(o => o.payment_status !== 'paid').reduce((s, o) => s + Number(o.total_amount || 0), 0);

  // 1. Grade Products: Good-Selling vs Average vs Bad/Slow-Selling
  const prodStats = allProducts.map(p => {
    const matching = (orderItems || []).filter(it => it.product_id === p.id);
    const qtySold = matching.reduce((s, it) => s + Number(it.qty || 0), 0);
    const rev = matching.reduce((s, it) => s + Number(it.line_total || 0), 0);
    const tier = qtySold >= 10 ? '🌟 Good-Selling' : (qtySold > 0 ? '⚖️ Average' : '⚠️ Slow / Bad-Selling');
    return { name: p.name, sector: p.sector, qtySold, rev, tier };
  }).sort((a, b) => b.rev - a.rev);

  // 2. Grade Retail, Depot Stores & Distributors: Top vs Average vs Slow/Bad
  const clientStats = allParties.filter(p => p.is_active !== false).map(c => {
    const cOrders = validOrders.filter(o => o.party_id === c.id);
    const vol = cOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
    const tier = vol >= 5000 ? '🌟 Good-Performing' : (vol > 0 ? '⚖️ Average' : '⚠️ Low / No Orders');
    return { shop: c.shop_name, type: c.business_type, vol, count: cOrders.length, outcome: c.last_visit_outcome || 'Not Visited', tier };
  }).sort((a, b) => b.vol - a.vol);

  cachedAiMetrics = { totalSales, unpaidDues, prodStats, clientStats, activeReps: (shifts || []).length, returnCount: (returns || []).length };

  const topProdsHtml = prodStats.slice(0, 6).map(p =>
    '<tr><td><strong>' + p.name + '</strong> <small>(' + p.sector + ')</small></td><td>' + p.qtySold + ' units</td><td>₹' + p.rev.toFixed(0) + '</td><td><strong>' + p.tier + '</strong></td></tr>'
  ).join('') || '<tr><td colspan="4">No products yet.</td></tr>';

  const topClientsHtml = clientStats.slice(0, 6).map(c =>
    '<tr><td><strong>' + c.shop + '</strong> <small>(' + c.type.replace('_', ' ') + ')</small></td><td>' + c.count + ' orders</td><td>₹' + c.vol.toFixed(0) + '</td><td>' + c.outcome + '</td><td><strong>' + c.tier + '</strong></td></tr>'
  ).join('') || '<tr><td colspan="5">No clients yet.</td></tr>';

  out.innerHTML =
    '<div class="meta-grid" style="margin-bottom:14px;">' +
      '<div class="meta-item"><small>Total Sales Volume</small><span>₹' + totalSales.toFixed(2) + '</span></div>' +
      '<div class="meta-item"><small>Unpaid Credit Dues</small><span>₹' + unpaidDues.toFixed(2) + '</span></div>' +
      '<div class="meta-item"><small>Active Duty Staff Today</small><span>' + (shifts || []).length + ' Staff</span></div>' +
      '<div class="meta-item"><small>Expiry/Damage Claims</small><span>' + (returns || []).length + ' Claims</span></div>' +
    '</div>' +
    '<div class="grid-2">' +
      '<div><h4 style="margin:0 0 6px;color:#064e3b;">AI Product Velocity (Good / Average / Bad-Selling)</h4>' +
      '<table><thead><tr><th>Product</th><th>Sold</th><th>Revenue</th><th>AI Grade</th></tr></thead><tbody>' + topProdsHtml + '</tbody></table></div>' +
      '<div><h4 style="margin:0 0 6px;color:#064e3b;">AI Retail, Depot & Distributor Ranking</h4>' +
      '<table><thead><tr><th>Client</th><th>Orders</th><th>Volume</th><th>Visit Tag</th><th>AI Grade</th></tr></thead><tbody>' + topClientsHtml + '</tbody></table></div>' +
    '</div>';
}

function askAiReportAssistant(e) {
  e.preventDefault();
  const q = (document.getElementById('aiChatInput')?.value || '').toLowerCase();
  const resBox = document.getElementById('aiChatResponse');
  if (!resBox || !cachedAiMetrics) return;

  if (q.includes('product') || q.includes('selling') || q.includes('bad') || q.includes('good')) {
    const good = cachedAiMetrics.prodStats.filter(p => p.tier.includes('Good')).map(p => p.name).join(', ') || 'None yet';
    const bad = cachedAiMetrics.prodStats.filter(p => p.tier.includes('Slow')).map(p => p.name).join(', ') || 'None';
    resBox.innerHTML = '<strong>AI Product Analysis:</strong><br>• <strong>Good-Selling Products:</strong> ' + good + '<br>• <strong>Slow / Bad-Selling (0 Orders):</strong> ' + bad;
  } else if (q.includes('retail') || q.includes('distributor') || q.includes('client') || q.includes('depot')) {
    const topC = cachedAiMetrics.clientStats.slice(0, 3).map(c => c.shop + ' (₹' + c.vol.toFixed(0) + ')').join(', ') || 'None';
    const slowC = cachedAiMetrics.clientStats.filter(c => c.vol === 0).slice(0, 5).map(c => c.shop).join(', ') || 'None';
    resBox.innerHTML = '<strong>AI Client & Distributor Analysis:</strong><br>• <strong>Top Performing Outlets:</strong> ' + topC + '<br>• <strong>Zero-Order Outlets Needing Follow-Up:</strong> ' + slowC;
  } else {
    resBox.innerHTML = '<strong>Executive Summary:</strong> Total Sales: <strong>₹' + cachedAiMetrics.totalSales.toFixed(2) + '</strong> | Unpaid Credit: <strong>₹' + cachedAiMetrics.unpaidDues.toFixed(2) + '</strong> | Active Duty Staff Today: <strong>' + cachedAiMetrics.activeReps + '</strong>.';
  }
}
