let pendingTadaReceipt = null;
let currentTopFlashId = null;

function handleTadaReceiptUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 1500 * 1024) {
    notify('Upload a receipt photo/PDF under 1.5 MB.', true);
    e.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => { pendingTadaReceipt = reader.result; };
  reader.readAsDataURL(file);
}

async function initHrAndStockModule() {
  if (!currentProfile) return;
  const r = currentProfile.role;

  const isPartner = ['channel_partner', 'stockist'].includes(r);
  if (!isPartner) document.getElementById('navHr')?.classList.remove('hidden');

  const canSeeStock = ['super_admin', 'vp', 'accounts_manager', 'accounts', 'logistics_manager', 'logistics', 'channel_partner', 'stockist'].includes(r);
  if (canSeeStock) document.getElementById('navStock')?.classList.remove('hidden');

  if (['super_admin', 'vp'].includes(r)) {
    document.getElementById('vpSalaryCard')?.classList.remove('hidden');
    document.getElementById('masterStockCard')?.classList.remove('hidden');
  }
  if (r === 'hr') {
    document.getElementById('salaryLedgerCard')?.classList.add('hidden');
  }
  if (['super_admin', 'vp', 'local_admin', 'hr'].includes(r)) {
    document.getElementById('broadcastCard')?.classList.remove('hidden');
  }

  if (!isPartner) await loadHrAndTada();
  await loadNotifications();
  if (canSeeStock && typeof loadStockInventory === 'function') await loadStockInventory();
}

async function sendBroadcastAlert(e) {
  e.preventDefault();
  const { error } = await sb.from('notifications').insert({
    company_id: currentProfile.company_id, recipient_id: null, sender_id: currentProfile.id,
    title: document.getElementById('bcTitle').value.trim(), body: document.getElementById('bcBody').value.trim(), category: 'broadcast'
  });
  if (error) notify(error.message, true);
  else { notify('Flash broadcast published!'); e.target.reset(); loadNotifications(); }
}

function dismissFlashBanner() {
  document.getElementById('flashBroadcastBar')?.classList.add('hidden');
  if (currentTopFlashId) {
    try { localStorage.setItem('dismissed_flash_' + currentTopFlashId, '1'); } catch (e) {}
  }
}

async function loadNotifications() {
  const { data } = await sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(30);
  const list = data || [];
  const badge = document.getElementById('notifCountBadge');
  if (badge) badge.textContent = list.filter(n => !n.is_read).length;

  const latestBc = list.find(n => n.category === 'broadcast' || n.recipient_id === null);
  const flashBar = document.getElementById('flashBroadcastBar');
  const flashText = document.getElementById('flashBroadcastText');
  const isDismissed = latestBc && localStorage.getItem('dismissed_flash_' + latestBc.id) === '1';

  if (flashBar && flashText && latestBc && !isDismissed) {
    currentTopFlashId = latestBc.id;
    flashText.textContent = '📢 ' + latestBc.title + ': ' + latestBc.body;
    flashBar.classList.remove('hidden');
  } else if (flashBar) {
    flashBar.classList.add('hidden');
  }

  const canDelAny = ['super_admin', 'vp', 'local_admin', 'hr'].includes(currentProfile.role);
  const box = document.getElementById('notifListBox');
  if (!box) return;

  box.innerHTML = list.map(n => {
    const canDel = canDelAny || n.recipient_id === currentProfile.id || n.sender_id === currentProfile.id;
    const delBtn = canDel
      ? '<button type="button" class="btn-sm btn-del" style="float:right;" onclick="deleteNotification(\'' + n.id + '\')">Delete</button>'
      : '';
    return '<div id="notifItem_' + n.id + '" style="padding:10px;border-left:4px solid ' + (n.is_read ? '#cbd5e1' : '#10b981') + ';background:#f8fafc;border-radius:8px;margin-bottom:8px;">' +
      delBtn +
      '<strong>' + n.title + '</strong> <small>(' + new Date(n.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) + ')</small>' +
      '<div style="font-size:12.5px;margin-top:3px;">' + n.body + '</div></div>';
  }).join('') || '<p style="font-size:13px;color:#64748b;">No notifications or broadcasts.</p>';
}

async function deleteNotification(notifId) {
  const rowEl = document.getElementById('notifItem_' + notifId);
  if (rowEl) rowEl.style.opacity = '0.4';

  const { error } = await sb.from('notifications').delete().eq('id', notifId);
  if (error) {
    if (rowEl) rowEl.style.opacity = '1';
    notify('Could not delete: ' + error.message, true);
    return;
  }
  if (currentTopFlashId === notifId) {
    document.getElementById('flashBroadcastBar')?.classList.add('hidden');
  }
  notify('Notification deleted permanently!');
  await loadNotifications();
}

async function markAllNotificationsRead() {
  await sb.from('notifications').update({ is_read: true }).eq('recipient_id', currentProfile.id);
  loadNotifications();
}

async function submitLeaveRequest(e) {
  e.preventDefault();
  const { error } = await sb.from('leave_requests').insert({
    company_id: currentProfile.company_id, user_id: currentProfile.id,
    leave_type: document.getElementById('lvType').value, from_date: document.getElementById('lvFrom').value,
    to_date: document.getElementById('lvTo').value, reason: document.getElementById('lvReason').value.trim()
  });
  if (error) notify(error.message, true);
  else { notify('Leave submitted!'); e.target.reset(); loadHrAndTada(); }
}

async function submitTadaClaim(e) {
  e.preventDefault();
  const { error } = await sb.from('tada_claims').insert({
    company_id: currentProfile.company_id, user_id: currentProfile.id,
    claim_date: document.getElementById('tdDate').value, travel_km: parseFloat(document.getElementById('tdKm').value) || 0,
    ta_amount: parseFloat(document.getElementById('tdTa').value) || 0, da_amount: parseFloat(document.getElementById('tdDa').value) || 0,
    remarks: document.getElementById('tdRemarks').value.trim(), receipt_url: pendingTadaReceipt
  });
  if (error) notify(error.message, true);
  else { notify('TA/DA report & receipt submitted!'); pendingTadaReceipt = null; e.target.reset(); loadHrAndTada(); }
}

function previewNetSalary() {
  const basic = parseFloat(document.getElementById('salBasic')?.value) || 0;
  const hra = parseFloat(document.getElementById('salHra')?.value) || 0;
  const inc = parseFloat(document.getElementById('salInc')?.value) || 0;
  const tada = parseFloat(document.getElementById('salTada')?.value) || 0;
  const pf = parseFloat(document.getElementById('salPf')?.value) || 0;
  const tds = parseFloat(document.getElementById('salTds')?.value) || 0;
  const gross = basic + hra + inc + tada;
  const ded = pf + tds;
  const net = gross - ded;
  const box = document.getElementById('salaryNetPreview');
  if (box) box.textContent = 'Gross: ₹' + gross.toFixed(2) + ' – Deductions: ₹' + ded.toFixed(2) + ' = Net Payable: ₹' + net.toFixed(2);
}

async function saveSalaryRecord(e) {
  e.preventDefault();
  const basic = parseFloat(document.getElementById('salBasic').value) || 0;
  const hra = parseFloat(document.getElementById('salHra').value) || 0;
  const inc = parseFloat(document.getElementById('salInc').value) || 0;
  const tada = parseFloat(document.getElementById('salTada').value) || 0;
  const pf = parseFloat(document.getElementById('salPf').value) || 0;
  const tds = parseFloat(document.getElementById('salTds').value) || 0;
  const netPaid = (basic + hra + inc + tada) - (pf + tds);

  const { error } = await sb.from('salary_records').insert({
    company_id: currentProfile.company_id, user_id: document.getElementById('salUser').value,
    month_label: document.getElementById('salMonth').value.trim(), basic_salary: basic,
    hra_allowance: hra, incentive: inc, tada_payout: tada, pf_esic_deduction: pf,
    tds_advance_deduction: tds, deduction_notes: document.getElementById('salDedNote').value.trim() || null,
    net_paid: netPaid.toFixed(2), created_by: currentProfile.id
  });
  if (error) notify(error.message, true);
  else { notify('Payroll slip saved! Net Paid: ₹' + netPaid.toFixed(2)); e.target.reset(); loadHrAndTada(); }
}

async function loadHrAndTada() {
  const r = currentProfile.role;
  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));
  const salSelect = document.getElementById('salUser');
  if (salSelect && visibleProfiles.length > 0) salSelect.innerHTML = visibleProfiles.map(u => '<option value="' + u.id + '">' + u.full_name + '</option>').join('');

  const { data: leaves } = await sb.from('leave_requests').select('*').order('created_at', { ascending: false });
  const canApproveLeave = ['super_admin', 'vp', 'hr'].includes(r);
  const lvTbody = document.getElementById('leavesTable');
  if (lvTbody) {
    lvTbody.innerHTML = (leaves || []).map(l => {
      const btns = (canApproveLeave && l.status === 'pending')
        ? '<button class="btn-sm btn-view" onclick="decideLeave(\'' + l.id + '\',\'approved\')">Approve</button><button class="btn-sm btn-del" onclick="decideLeave(\'' + l.id + '\',\'rejected\')">Reject</button>'
        : l.status.toUpperCase();
      return '<tr><td>' + (nameMap[l.user_id] || 'Staff') + '</td><td>' + l.leave_type + '</td><td>' + l.from_date + ' → ' + l.to_date + '</td><td>' + btns + '</td></tr>';
    }).join('') || '<tr><td colspan="4">No leave records.</td></tr>';
  }

  const { data: claims } = await sb.from('tada_claims').select('*').order('created_at', { ascending: false });
  const canVerifyTada = ['super_admin', 'vp', 'hr', 'regional_manager', 'sales_manager'].includes(r);
  const tdTbody = document.getElementById('tadaTable');
  if (tdTbody) {
    tdTbody.innerHTML = (claims || []).map(c => {
      const total = (Number(c.ta_amount) + Number(c.da_amount)).toFixed(2);
      const proof = c.receipt_url ? ' <a href="' + c.receipt_url + '" target="_blank" style="color:#059669;font-weight:700;">[Bill]</a>' : '';
      const btns = (canVerifyTada && c.status === 'pending' && c.user_id !== currentProfile.id)
        ? '<button class="btn-sm btn-view" onclick="decideTada(\'' + c.id + '\',\'approved\')">Verify</button><button class="btn-sm btn-del" onclick="decideTada(\'' + c.id + '\',\'rejected\')">Reject</button>'
        : c.status.toUpperCase();
      return '<tr><td>' + (nameMap[c.user_id] || 'Me') + '</td><td>' + c.claim_date + ' (' + c.travel_km + ' km)' + proof + '</td><td>₹' + total + '</td><td>' + btns + '</td></tr>';
    }).join('') || '<tr><td colspan="4">No TA/DA claims visible.</td></tr>';
  }

  if (r !== 'hr') {
    const { data: sals } = await sb.from('salary_records').select('*').order('created_at', { ascending: false });
    const salTbody = document.getElementById('salaryTable');
    if (salTbody) {
      salTbody.innerHTML = (sals || []).map(s => {
        const totDed = (Number(s.pf_esic_deduction || 0) + Number(s.tds_advance_deduction || 0)).toFixed(2);
        return '<tr><td>' + (nameMap[s.user_id] || 'Me') + '</td><td>' + s.month_label + '</td><td>₹' + s.basic_salary + ' (+₹' + (Number(s.hra_allowance || 0) + Number(s.incentive || 0) + Number(s.tada_payout || 0)).toFixed(0) + ')</td><td style="color:#b91c1c;">-₹' + totDed + '</td><td><strong>₹' + s.net_paid + '</strong></td></tr>';
      }).join('') || '<tr><td colspan="5">No salary slips available.</td></tr>';
    }
  }
}

async function decideLeave(id, status) {
  const { error } = await sb.from('leave_requests').update({ status: status, reviewed_by: currentProfile.id }).eq('id', id);
  if (error) notify(error.message, true); else { notify('Leave ' + status); loadHrAndTada(); }
}

async function decideTada(id, status) {
  const { error } = await sb.from('tada_claims').update({ status: status, approved_by: currentProfile.id }).eq('id', id);
  if (error) notify(error.message, true); else { notify('TA/DA ' + status); loadHrAndTada(); }
}
