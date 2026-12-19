async function initBeatAndBillingModule() {
  if (!currentProfile) return;
  const r = currentProfile.role;
  const myRank = ROLE_META[r]?.rank || 0;

  if (hasRight('manage_beat') || (myRank >= 40 && r !== 'hr')) {
    document.getElementById('beatAssignCard')?.classList.remove('hidden');
    document.getElementById('setTargetCard')?.classList.remove('hidden');
  }
  if (['super_admin', 'vp', 'local_admin', 'stockist', 'channel_partner', 'regional_manager', 'sales_manager'].includes(r)) {
    document.getElementById('submitReturnCard')?.classList.remove('hidden');
  }
  await Promise.all([loadBeatPlans(), loadTargetsAndReturns()]);
}

async function saveBeatPlan(e) {
  e.preventDefault();
  const repId = document.getElementById('bpRep').value;
  const day = document.getElementById('bpDay').value;
  const area = document.getElementById('bpArea').value.trim();
  const calls = parseInt(document.getElementById('bpCalls').value) || 10;
  if (!repId || !area) { notify('Select a staff member and enter a Beat Area.', true); return; }

  const { error } = await sb.from('beat_plans').upsert({
    company_id: currentProfile.company_id, assigned_by: currentProfile.id,
    rep_id: repId, day_of_week: day, beat_area: area, target_calls: calls
  }, { onConflict: 'rep_id,day_of_week' });

  if (error) notify(error.message, true);
  else { notify('Weekly Beat Plan saved for ' + day + '!'); e.target.reset(); loadBeatPlans(); }
}

async function loadBeatPlans() {
  const fieldStaff = visibleProfiles.filter(p => !['hr', 'accounts', 'accounts_manager', 'logistics', 'logistics_manager'].includes(p.role));
  const bpSel = document.getElementById('bpRep');
  if (bpSel) {
    bpSel.innerHTML = fieldStaff.map(j => '<option value="' + j.id + '">' + j.full_name + ' (' + (ROLE_META[j.role]?.label || j.role) + ')</option>').join('');
  }

  const { data: beats } = await sb.from('beat_plans').select('*').order('day_of_week');
  const list = beats || [];
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayName = days[new Date().getDay()];
  const myTodayBeat = list.find(b => b.rep_id === currentProfile.id && b.day_of_week === todayName);
  const todayBeatBox = document.getElementById('todayBeatHighlight');
  if (todayBeatBox) {
    todayBeatBox.textContent = myTodayBeat
      ? 'Today (' + todayName + ') Beat: ' + myTodayBeat.beat_area + ' (Target: ' + myTodayBeat.target_calls + ' calls)'
      : 'Today (' + todayName + '): Open Market / General Beat';
  }

  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));
  const tbody = document.getElementById('beatPlansTable');
  if (tbody) {
    tbody.innerHTML = list.map(b =>
      '<tr><td><strong>' + (nameMap[b.rep_id] || 'Staff') + '</strong></td><td>' + b.day_of_week + '</td><td>' + b.beat_area + '</td><td>' + b.target_calls + ' calls</td></tr>'
    ).join('') || '<tr><td colspan="4">No weekly beat plans assigned yet.</td></tr>';
  }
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
  else { notify('Sales Target assigned!'); e.target.reset(); loadTargetsAndReturns(); }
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
  else { notify('Expiry/Damage claim submitted!'); e.target.reset(); loadTargetsAndReturns(); }
}

async function loadTargetsAndReturns() {
  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));
  const salesStaff = visibleProfiles.filter(p => !['hr', 'accounts', 'accounts_manager', 'logistics', 'logistics_manager'].includes(p.role));
  const tgSel = document.getElementById('tgUser');
  if (tgSel) tgSel.innerHTML = salesStaff.map(j => '<option value="' + j.id + '">' + j.full_name + ' (' + (ROLE_META[j.role]?.label || j.role) + ')</option>').join('');

  const b2bParties = allParties.filter(p => ['wholesale', 'distributor'].includes(p.business_type));
  const rtPartySel = document.getElementById('rtParty');
  if (rtPartySel) rtPartySel.innerHTML = '<option value="">-- Self / Partner Stock --</option>' + b2bParties.map(p => '<option value="' + p.id + '">' + p.shop_name + '</option>').join('');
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
      return '<tr><td><strong>' + (nameMap[t.user_id] || 'Staff') + '</strong><br><small>' + t.month_label + '</small></td><td>₹' + t.target_amount + '</td><td>₹' + achieved.toFixed(2) + '</td><td><span class="badge ' + (pct >= 100 ? 'online' : 'retail') + '">' + pct + '%</span></td><td><strong>₹' + incEarned + '</strong></td><td><small>' + (t.product_scheme || '—') + '</small></td></tr>';
    }).join('') || '<tr><td colspan="6">No targets assigned yet.</td></tr>';
  }

  const prodMap = Object.fromEntries(allProducts.map(p => [p.id, p.name]));
  const partyMap = Object.fromEntries(allParties.map(p => [p.id, p.shop_name]));
  const rtTbody = document.getElementById('returnsTable');
  if (rtTbody) {
    rtTbody.innerHTML = (claims || []).map(c =>
      '<tr><td><strong>' + (c.claim_no || 'CLM') + '</strong><br><small>' + c.claim_type + '</small></td><td>' + (partyMap[c.party_id] || nameMap[c.submitted_by] || 'Partner') + '</td><td>' + (prodMap[c.product_id] || 'Product') + ' (Qty: ' + c.qty + ')</td><td>₹' + c.claim_value + '</td><td>' + c.status.toUpperCase() + '</td></tr>'
    ).join('') || '<tr><td colspan="5">No expiry/damage claims logged.</td></tr>';
  }
}
