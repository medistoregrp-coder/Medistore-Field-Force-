async function initHrAndStockModule() {
  if (!currentProfile) return;
  const r = currentProfile.role;

  // Show HR, Leave & TA/DA tab to everyone (content filters automatically by role!)
  document.getElementById('navHr').classList.remove('hidden');

  // Show Stock Inventory tab to Super Admin, VP, Accounts, Logistics, Channel Partner, Stockist
  const canSeeStock = ['super_admin', 'vp', 'accounts_manager', 'accounts', 'logistics_manager', 'logistics', 'channel_partner', 'stockist'].includes(r);
  if (canSeeStock) {
    document.getElementById('navStock').classList.remove('hidden');
  }

  // Only VP & Super Admin see Salary & TA/DA Approval boxes
  if (['super_admin', 'vp'].includes(r)) {
    document.getElementById('vpSalaryCard').classList.remove('hidden');
    document.getElementById('masterStockCard').classList.remove('hidden');
  }

  await loadHrAndTada();
  if (canSeeStock) await loadStockInventory();
}

async function submitLeaveRequest(e) {
  e.preventDefault();
  const { error } = await sb.from('leave_requests').insert({
    company_id: currentProfile.company_id,
    user_id: currentProfile.id,
    leave_type: document.getElementById('lvType').value,
    from_date: document.getElementById('lvFrom').value,
    to_date: document.getElementById('lvTo').value,
    reason: document.getElementById('lvReason').value.trim()
  });
  if (error) notify(error.message, true);
  else { notify('Leave request submitted!'); e.target.reset(); loadHrAndTada(); }
}

async function submitTadaClaim(e) {
  e.preventDefault();
  const { error } = await sb.from('tada_claims').insert({
    company_id: currentProfile.company_id,
    user_id: currentProfile.id,
    claim_date: document.getElementById('tdDate').value,
    travel_km: parseFloat(document.getElementById('tdKm').value) || 0,
    ta_amount: parseFloat(document.getElementById('tdTa').value) || 0,
    da_amount: parseFloat(document.getElementById('tdDa').value) || 0,
    remarks: document.getElementById('tdRemarks').value.trim()
  });
  if (error) notify(error.message, true);
  else { notify('TA/DA claim sent to VP / Super Admin!'); e.target.reset(); loadHrAndTada(); }
}

async function saveSalaryRecord(e) {
  e.preventDefault();
  const basic = parseFloat(document.getElementById('salBasic').value) || 0;
  const inc = parseFloat(document.getElementById('salInc').value) || 0;
  const tada = parseFloat(document.getElementById('salTada').value) || 0;

  const { error } = await sb.from('salary_records').insert({
    company_id: currentProfile.company_id,
    user_id: document.getElementById('salUser').value,
    month_label: document.getElementById('salMonth').value.trim(),
    basic_salary: basic,
    incentive: inc,
    tada_payout: tada,
    net_paid: basic + inc + tada,
    created_by: currentProfile.id
  });
  if (error) notify(error.message, true);
  else { notify('Salary & TA/DA payout recorded!'); e.target.reset(); loadHrAndTada(); }
}

async function loadHrAndTada() {
  const r = currentProfile.role;
  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));

  // Populate Salary staff dropdown for VP / Super Admin
  const salSelect = document.getElementById('salUser');
  if (salSelect && visibleProfiles.length > 0) {
    salSelect.innerHTML = visibleProfiles.map(u => '<option value="' + u.id + '">' + u.full_name + ' (' + u.role + ')</option>').join('');
  }

  // 1. Leaves (HR, VP, Super Admin can approve; Local Admin sees status only)
  const { data: leaves } = await sb.from('leave_requests').select('*').order('created_at', { ascending: false });
  const canApproveLeave = ['super_admin', 'vp', 'hr'].includes(r);
  const lvTbody = document.getElementById('leavesTable');
  if (lvTbody) {
    lvTbody.innerHTML = (leaves || []).map(l => {
      const btns = (canApproveLeave && l.status === 'pending')
        ? '<button class="btn-sm btn-view" onclick="decideLeave(\'' + l.id + '\', \'approved\')">Approve</button>' +
          '<button class="btn-sm btn-del" onclick="decideLeave(\'' + l.id + '\', \'rejected\')">Reject</button>'
        : l.status.toUpperCase();
      return '<tr><td>' + (nameMap[l.user_id] || 'Staff') + '</td><td>' + l.leave_type + '</td><td>' + l.from_date + ' → ' + l.to_date + '</td><td>' + btns + '</td></tr>';
    }).join('') || '<tr><td colspan="4">No leave records.</td></tr>';
  }

  // 2. TA/DA Claims (RLS automatically hides other staff's claims from HR & Local Admin!)
  const { data: claims } = await sb.from('tada_claims').select('*').order('created_at', { ascending: false });
  const canApproveTada = ['super_admin', 'vp'].includes(r);
  const tdTbody = document.getElementById('tadaTable');
  if (tdTbody) {
    tdTbody.innerHTML = (claims || []).map(c => {
      const total = (Number(c.ta_amount) + Number(c.da_amount)).toFixed(2);
      const btns = (canApproveTada && c.status === 'pending')
        ? '<button class="btn-sm btn-view" onclick="decideTada(\'' + c.id + '\', \'approved\')">Approve</button>' +
          '<button class="btn-sm btn-del" onclick="decideTada(\'' + c.id + '\', \'rejected\')">Reject</button>'
        : c.status.toUpperCase();
      return '<tr><td>' + (nameMap[c.user_id] || 'Me') + '</td><td>' + c.claim_date + ' (' + c.travel_km + ' km)</td><td>₹' + total + '</td><td>' + btns + '</td></tr>';
    }).join('') || '<tr><td colspan="4">No TA/DA claims visible.</td></tr>';
  }

  // 3. Salary Records (RLS shows ONLY own payslip to staff; all to VP & Super Admin)
  const { data: sals } = await sb.from('salary_records').select('*').order('created_at', { ascending: false });
  const salTbody = document.getElementById('salaryTable');
  if (salTbody) {
    salTbody.innerHTML = (sals || []).map(s =>
      '<tr><td>' + (nameMap[s.user_id] || 'Me') + '</td><td>' + s.month_label + '</td><td>₹' + s.basic_salary + '</td><td>₹' + s.tada_payout + '</td><td><strong>₹' + s.net_paid + '</strong></td></tr>'
    ).join('') || '<tr><td colspan="5">No salary slips available.</td></tr>';
  }
}

async function decideLeave(id, status) {
  const { error } = await sb.from('leave_requests').update({ status: status, reviewed_by: currentProfile.id }).eq('id', id);
  if (error) notify(error.message, true); else { notify('Leave ' + status); loadHrAndTada(); }
}

async function decideTada(id, status) {
  const { error } = await sb.from('tada_claims').update({ status: status, approved_by: currentProfile.id }).eq('id', id);
  if (error) notify(error.message, true); else { notify('TA/DA claim ' + status); loadHrAndTada(); }
}

// --- STOCK INVENTORY (Master vs Warehouse vs Distributor Partner) ---
async function updateStockQty(e) {
  e.preventDefault();
  const r = currentProfile.role;
  const prodId = document.getElementById('stProduct').value;
  const qty = parseInt(document.getElementById('stQty').value) || 0;
  let ownerType = 'warehouse_ops';
  let ownerId = null;

  if (['super_admin', 'vp'].includes(r)) {
    ownerType = document.getElementById('stBucket').value;
    if (ownerType === 'distributor_partner') ownerId = document.getElementById('stPartner').value || null;
  } else if (['channel_partner', 'stockist'].includes(r)) {
    ownerType = 'distributor_partner';
    ownerId = currentProfile.id;
  }

  const { error } = await sb.from('stock_inventory').upsert({
    company_id: currentProfile.company_id,
    product_id: prodId,
    owner_type: ownerType,
    owner_id: ownerId,
    qty_available: qty,
    updated_at: new Date().toISOString()
  }, { onConflict: 'product_id,owner_type,owner_id' });

  if (error) notify(error.message, true);
  else { notify('Stock quantity updated!'); loadStockInventory(); }
}

async function loadStockInventory() {
  const r = currentProfile.role;
  const stProd = document.getElementById('stProduct');
  if (stProd) {
    stProd.innerHTML = allProducts.map(p => '<option value="' + p.id + '">' + p.name + ' (' + p.unit + ')</option>').join('');
  }

  const bucketRow = document.getElementById('vpStockBucketRow');
  if (bucketRow) {
    bucketRow.classList.toggle('hidden', !['super_admin', 'vp'].includes(r));
    const dists = visibleProfiles.filter(u => ['stockist', 'channel_partner'].includes(u.role));
    document.getElementById('stPartner').innerHTML = '<option value="">-- N/A (Warehouse/Master) --</option>' +
      dists.map(d => '<option value="' + d.id + '">' + d.full_name + '</option>').join('');
  }

  const { data: stocks } = await sb.from('stock_inventory').select('*').order('updated_at', { ascending: false });
  const prodMap = Object.fromEntries(allProducts.map(p => [p.id, p.name]));
  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));

  const tbody = document.getElementById('stockTable');
  if (tbody) {
    tbody.innerHTML = (stocks || []).map(s => {
      const holder = s.owner_type === 'master_hq' ? 'Master HQ (VP/Super Admin)'
        : (s.owner_type === 'warehouse_ops' ? 'Warehouse (Accounts/Logistics)' : 'Partner: ' + (nameMap[s.owner_id] || 'Distributor'));
      return '<tr><td>' + (prodMap[s.product_id] || 'Product') + '</td><td>' + holder + '</td><td><strong>' + s.qty_available + '</strong></td></tr>';
    }).join('') || '<tr><td colspan="3">No stock entries in your permitted bucket yet.</td></tr>';
  }
}
