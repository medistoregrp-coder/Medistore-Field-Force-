let pendingTadaProofDataUrl = null;

async function initHrAndStockModule() {
  if (!currentProfile) return;
  const r = currentProfile.role;

  // Channel Partners / Stockists / Clients NEVER see HR, Leaves, or TA/DA
  const isExternalPartner = ['channel_partner', 'stockist'].includes(r);
  if (!isExternalPartner) {
    document.getElementById('navHr').classList.remove('hidden');
    await loadHrAndTada();
  }

  const canSeeStock = ['super_admin', 'vp', 'accounts_manager', 'accounts', 'logistics_manager', 'logistics', 'channel_partner', 'stockist'].includes(r);
  if (canSeeStock) {
    document.getElementById('navStock').classList.remove('hidden');
    await loadStockInventory();
  }

  if (['super_admin', 'vp'].includes(r)) {
    document.getElementById('vpSalaryCard').classList.remove('hidden');
    document.getElementById('masterStockCard').classList.remove('hidden');
  }

  if (['super_admin', 'vp', 'local_admin', 'hr'].includes(r)) {
    const bCard = document.getElementById('broadcastCard');
    if (bCard) bCard.classList.remove('hidden');
  }

  await loadNotifications();
}

function handleTadaProofUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 1500 * 1024) {
    notify('Please upload a receipt photo/PDF under 1.5 MB.', true);
    e.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => { pendingTadaProofDataUrl = reader.result; };
  reader.readAsDataURL(file);
}

async function sendBroadcastAlert(e) {
  e.preventDefault();
  const { error } = await sb.from('notifications').insert({
    company_id: currentProfile.company_id, recipient_id: null, sender_id: currentProfile.id,
    title: document.getElementById('bcTitle').value.trim(), body: document.getElementById('bcBody').value.trim(), category: 'broadcast'
  });
  if (error) notify(error.message, true);
  else { notify('Broadcast flash alert published!'); e.target.reset(); loadNotifications(); }
}

async function loadNotifications() {
  const { data } = await sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(15);
  const list = data || [];
  const badge = document.getElementById('notifCountBadge');
  if (badge) badge.textContent = list.filter(n => !n.is_read).length;

  const latestBroadcast = list.find(n => n.category === 'broadcast' || n.recipient_id === null);
  const flashBar = document.getElementById('flashBroadcastBar');
  const flashText = document.getElementById('flashBroadcastText');
  if (flashBar && flashText && latestBroadcast) {
    flashText.textContent = '📢 ' + latestBroadcast.title + ': ' + latestBroadcast.body;
    flashBar.classList.remove('hidden');
  }

  const box = document.getElementById('notifListBox');
  if (!box) return;
  box.innerHTML = list.length === 0 ? '<p style="font-size:13px;color:#64748b;">No notifications yet.</p>' : list.map(n =>
    '<div style="padding:10px;border-left:4px solid ' + (n.is_read ? '#cbd5e1' : '#10b981') + ';background:#f8fafc;border-radius:8px;margin-bottom:8px;">' +
    '<strong>' + n.title + '</strong> <small style="color:#64748b;">(' + new Date(n.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) + ')</small>' +
    '<div style="font-size:12.5px;color:#334155;margin-top:3px;">' + n.body + '</div></div>'
  ).join('');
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
  else { notify('Leave request submitted!'); e.target.reset(); loadHrAndTada(); }
}

async function submitTadaClaim(e) {
  e.preventDefault();
  const { error } = await sb.from('tada_claims').insert({
    company_id: currentProfile.company_id, user_id: currentProfile.id,
    claim_date: document.getElementById('tdDate').value, travel_km: parseFloat(document.getElementById('tdKm').value) || 0,
    ta_amount: parseFloat(document.getElementById('tdTa').value) || 0, da_amount: parseFloat(document.getElementById('tdDa').value) || 0,
    remarks: document.getElementById('tdRemarks').value.trim(), proof_url: pendingTadaProofDataUrl || null
  });
  if (error) notify(error.message, true);
  else { notify('TA/DA claim & receipt uploaded for HR & Reporting Manager verification!'); pendingTadaProofDataUrl = null; e.target.reset(); loadHrAndTada(); }
}

async function saveSalaryRecord(e) {
  e.preventDefault();
  const basic
