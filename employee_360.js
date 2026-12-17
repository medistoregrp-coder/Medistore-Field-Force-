let selectedEmployeeIdForModal = null;

async function renderEnhancedMyProfile() {
  if (!currentProfile) return;
  const manager = visibleProfiles.find(u => u.id === currentProfile.manager_id);
  const directReports = visibleProfiles.filter(u => u.manager_id === currentProfile.id || u.secondary_manager_id === currentProfile.id);
  const myClients = allParties.filter(p => p.assigned_rep_id === currentProfile.id || p.assigned_distributor_id === currentProfile.id);

  const { data: promos } = await sb.from('promotion_history').select('*').eq('user_id', currentProfile.id).order('created_at', { ascending: false });
  const promoHtml = (promos && promos.length > 0)
    ? promos.map(pr =>
        '<div style="padding:7px 10px;border-left:3px solid #10b981;background:#f8fafc;border-radius:6px;margin-bottom:6px;font-size:12.5px;">' +
        '<strong>' + (ROLE_META[pr.old_role]?.label || pr.old_role) + ' → ' + (ROLE_META[pr.new_role]?.label || pr.new_role) + '</strong>' +
        ' (' + new Date(pr.created_at).toLocaleDateString('en-IN') + ')' + (pr.remarks ? ' — ' + pr.remarks : '') + '</div>'
      ).join('')
    : '<p style="font-size:12.5px;color:#64748b;">No role promotions recorded yet.</p>';

  document.getElementById('myProfileSummary').innerHTML =
    '<div class="meta-item"><small>Full Name</small><span>' + currentProfile.full_name + '</span></div>' +
    '<div class="meta-item"><small>Current Designation / Role</small><span>' + (ROLE_META[currentProfile.role]?.label || currentProfile.role) + '</span></div>' +
    '<div class="meta-item"><small>Employee / Partner Code</small><span>' + (currentProfile.employee_code || '—') + '</span></div>' +
    '<div class="meta-item"><small>Territory / HQ</small><span>' + (currentProfile.territory || 'General') + '</span></div>' +
    '<div class="meta-item"><small>Primary Reporting Senior</small><span>' + (manager ? manager.full_name + ' (' + (ROLE_META[manager.role]?.label || manager.role) + ')' : 'Top Management / Direct') + '</span></div>' +
    '<div class="meta-item"><small>Direct Team & Clients</small><span>' + directReports.length + ' Junior(s) • ' + myClients.length + ' Client(s)</span></div>';

  const myPromoBox = document.getElementById('myPromotionTimeline');
  if (myPromoBox) myPromoBox.innerHTML = promoHtml;
}

async function openEmployeeModal(userId) {
  const emp = visibleProfiles.find(u => u.id === userId);
  if (!emp) return;
  selectedEmployeeIdForModal = emp.id;

  const manager = visibleProfiles.find(u => u.id === emp.manager_id);
  const coMgr = visibleProfiles.find(u => u.id === emp.secondary_manager_id);
  const partner = visibleProfiles.find(u => u.id === emp.paired_partner_id);
  const juniors = visibleProfiles.filter(u => u.manager_id === emp.id || u.secondary_manager_id === emp.id);
  const empClients = allParties.filter(p => p.assigned_rep_id === emp.id || p.assigned_distributor_id === emp.id);

  const [{ data: empOrders }, { data: promos }] = await Promise.all([
    sb.from('orders').select('total_amount').or('sales_rep_id.eq.' + emp.id + ',distributor_id.eq.' + emp.id),
    sb.from('promotion_history').select('*').eq('user_id', emp.id).order('created_at', { ascending: false })
  ]);

  const totalSales = (empOrders || []).reduce((s, o) => s + Number(o.total_amount || 0), 0);

  document.getElementById('emTitle').textContent = emp.full_name;
  document.getElementById('emSub').textContent = (ROLE_META[emp.role]?.label || emp.role) + ' • ' + (emp.phone || emp.email);

  document.getElementById('emDetailsGrid').innerHTML =
    '<div class="meta-item"><small>Employee / Partner Code</small><span>' + (emp.employee_code || '—') + '</span></div>' +
    '<div class="meta-item"><small>Territory / HQ</small><span>' + (emp.territory || 'General') + '</span></div>' +
    '<div class="meta-item"><small>Primary Reporting Senior</small><span>' + (manager ? manager.full_name : 'Top Management') + '</span></div>' +
    '<div class="meta-item"><small>2nd Reporting Manager</small><span>' + (coMgr ? coMgr.full_name : 'None') + '</span></div>' +
    '<div class="meta-item"><small>Working With Partner</small><span>' + (partner ? partner.full_name : 'Direct') + '</span></div>' +
    '<div class="meta-item"><small>Direct Team Reporting</small><span>' + (juniors.length > 0 ? juniors.map(j => j.full_name).join(', ') : 'None') + '</span></div>' +
    '<div class="meta-item"><small>Assigned Clients</small><span>' + empClients.length + ' Clients</span></div>' +
    '<div class="meta-item"><small>Total Sales Volume</small><span>₹' + totalSales.toFixed(2) + ' (' + (empOrders || []).length + ' orders)</span></div>';

  document.getElementById('emPromoHistory').innerHTML = (promos && promos.length > 0)
    ? promos.map(pr =>
        '<div style="padding:6px 10px;border-left:3px solid #059669;background:#f8fafc;margin-bottom:5px;font-size:12px;">' +
        '<strong>' + (ROLE_META[pr.old_role]?.label || pr.old_role) + ' → ' + (ROLE_META[pr.new_role]?.label || pr.new_role) + '</strong>' +
        ' (' + new Date(pr.created_at).toLocaleDateString('en-IN') + ')' + (pr.remarks ? ' — ' + pr.remarks : '') + '</div>'
      ).join('')
    : '<small style="color:#64748b;">No previous promotions logged.</small>';

  const canPromote = ['super_admin', 'vp', 'local_admin', 'hr'].includes(currentProfile.role) && emp.id !== currentProfile.id;
  const promoBox = document.getElementById('emPromoteBox');
  if (canPromote) {
    promoBox.classList.remove('hidden');
    const myRank = ROLE_META[currentProfile.role]?.rank || 0;
    const allowedRoles = Object.entries(ROLE_META).filter(([k, m]) => currentProfile.role === 'super_admin' || m.rank < myRank);
    document.getElementById('emNewRole').innerHTML = allowedRoles.map(([k, m]) =>
      '<option value="' + k + '"' + (k === emp.role ? ' selected' : '') + '>' + m.label + '</option>'
    ).join('');

    const seniors = visibleProfiles.filter(u => u.id !== emp.id);
    document.getElementById('emNewManager').innerHTML = '<option value="">-- Direct / Top Management --</option>' +
      seniors.map(s => '<option value="' + s.id + '"' + (s.id === emp.manager_id ? ' selected' : '') + '>' + s.full_name + ' (' + (ROLE_META[s.role]?.label || s.role) + ')</option>').join('');
    document.getElementById('emNewCoManager').innerHTML = '<option value="">-- None --</option>' +
      seniors.map(s => '<option value="' + s.id + '"' + (s.id === emp.secondary_manager_id ? ' selected' : '') + '>' + s.full_name + ' (' + (ROLE_META[s.role]?.label || s.role) + ')</option>').join('');

    const partners = visibleProfiles.filter(u => ['stockist', 'channel_partner'].includes(u.role));
    document.getElementById('emNewPartner').innerHTML = '<option value="">-- None --</option>' +
      partners.map(p => '<option value="' + p.id + '"' + (p.id === emp.paired_partner_id ? ' selected' : '') + '>' + p.full_name + '</option>').join('');

    document.getElementById('emNewTerritory').value = emp.territory || '';
  } else {
    promoBox.classList.add('hidden');
  }

  document.getElementById('employeeModal').classList.remove('hidden');
}

async function saveEmployeePromotion(e) {
  e.preventDefault();
  if (!selectedEmployeeIdForModal) return;

  const { error } = await sb.rpc('admin_promote_or_reassign_member', {
    target_user_id: selectedEmployeeIdForModal,
    updated_role: document.getElementById('emNewRole').value,
    updated_manager_id: document.getElementById('emNewManager').value || null,
    updated_co_manager_id: document.getElementById('emNewCoManager').value || null,
    updated_partner_id: document.getElementById('emNewPartner').value || null,
    updated_territory: document.getElementById('emNewTerritory').value.trim() || null,
    promotion_note: document.getElementById('emPromoNote').value.trim() || null
  });

  if (error) notify(error.message, true);
  else {
    notify('Employee promotion, dual-reporting & partner link updated!');
    document.getElementById('employeeModal').classList.add('hidden');
    const { data: profiles } = await sb.from('user_profiles').select('*').order('created_at', { ascending: false });
    visibleProfiles = profiles || [];
    renderMembers();
    renderEnhancedMyProfile();
  }
}

function closeEmployeeModal() {
  document.getElementById('employeeModal').classList.add('hidden');
}
