async function checkTodayDuty() {
  const today = new Date().toISOString().split('T')[0];
  const { data } = await sb.from('attendance_shifts').select('*').eq('user_id', currentProfile.id).eq('shift_date', today).order('punch_in_at', { ascending: false }).limit(1);
  activeShift = (data && data.length > 0 && data[0].status === 'active') ? data[0] : null;
  const statusEl = document.getElementById('dutyStatusText');
  if (!statusEl) return;

  const pingMins = (typeof appSettings !== 'undefined' && appSettings.access_config?.gps_ping_minutes) || 3;

  if (activeShift) {
    statusEl.textContent = 'Duty Active since ' + new Date(activeShift.punch_in_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }) + ' (Auto GPS Every ' + pingMins + ' Min)';
    document.getElementById('btnPunchIn')?.classList.add('hidden');
    document.getElementById('btnCheckpoint')?.classList.remove('hidden');
    document.getElementById('btnPunchOut')?.classList.remove('hidden');
    if (!gpsAutoTimer) gpsAutoTimer = setInterval(() => recordCheckpoint('Auto Route Ping', true), pingMins * 60000);
  } else {
    statusEl.textContent = 'Not punched in yet today. Tap Start Duty (or tap map to drop manual pin).';
    document.getElementById('btnPunchIn')?.classList.remove('hidden');
    document.getElementById('btnCheckpoint')?.classList.add('hidden');
    document.getElementById('btnPunchOut')?.classList.add('hidden');
    if (gpsAutoTimer) { clearInterval(gpsAutoTimer); gpsAutoTimer = null; }
  }
}

async function punchInDuty() {
  const reqSelfie = typeof appSettings !== 'undefined' && appSettings.access_config?.require_punch_selfie;
  if (reqSelfie && !pendingFieldSelfie) {
    notify('Admin Settings require a Field Selfie before starting duty.', true);
    return;
  }
  const geo = await getSmartGeoLocation();
  const selfie = pendingFieldSelfie;
  const { data, error } = await sb.from('attendance_shifts').insert({
    company_id: currentProfile.company_id, user_id: currentProfile.id,
    punch_in_lat: geo.lat, punch_in_lng: geo.lng, punch_in_selfie: selfie, status: 'active'
  }).select().single();
  if (error) { notify(error.message, true); return; }
  activeShift = data;
  if (geo.lat && geo.lng) {
    await sb.from('route_breadcrumbs').insert({
      company_id: currentProfile.company_id, shift_id: activeShift.id, user_id: currentProfile.id,
      lat: geo.lat, lng: geo.lng, label: 'Duty Punch-In Start', selfie_url: selfie
    });
  }
  pendingFieldSelfie = null;
  notify('Duty started' + (geo.lat ? ' & plotted on map!' : ' (Click map to drop pin if GPS is off).'));
  await checkTodayDuty();
  if (typeof plotAllTeamLiveOnMap === 'function') await plotAllTeamLiveOnMap();
}

async function recordCheckpoint(label, isSilent) {
  if (!activeShift) return;
  const geo = await getSmartGeoLocation();
  if (!geo.lat || !geo.lng) {
    if (!isSilent) notify('Tap anywhere on the street map first to drop your location pin, then tap Geo-Tag Stop!', true);
    return;
  }
  const customNote = !isSilent ? (document.getElementById('visitStopNote')?.value.trim() || label) : label;
  await sb.from('route_breadcrumbs').insert({
    company_id: currentProfile.company_id, shift_id: activeShift.id, user_id: currentProfile.id,
    lat: geo.lat, lng: geo.lng, label: customNote, selfie_url: isSilent ? null : pendingFieldSelfie
  });
  if (!isSilent) {
    pendingFieldSelfie = null;
    if (document.getElementById('visitStopNote')) document.getElementById('visitStopNote').value = '';
    notify('Stop geo-tag plotted on map!');
  }
  if (typeof loadMyLiveRoadmap === 'function') await loadMyLiveRoadmap();
}

async function punchOutDuty() {
  if (!activeShift) return;
  const geo = await getSmartGeoLocation();
  const selfie = pendingFieldSelfie;
  await sb.from('attendance_shifts').update({
    punch_out_at: new Date().toISOString(), punch_out_lat: geo.lat, punch_out_lng: geo.lng, punch_out_selfie: selfie, status: 'completed'
  }).eq('id', activeShift.id);
  if (geo.lat && geo.lng) {
    await sb.from('route_breadcrumbs').insert({
      company_id: currentProfile.company_id, shift_id: activeShift.id, user_id: currentProfile.id,
      lat: geo.lat, lng: geo.lng, label: 'Duty Punch-Out End', selfie_url: selfie
    });
  }
  pendingFieldSelfie = null;
  notify('Duty completed & logged out!');
  await checkTodayDuty();
  if (typeof plotAllTeamLiveOnMap === 'function') await plotAllTeamLiveOnMap();
}

async function loadAttendanceAndRoutes() {
  const today = new Date().toISOString().split('T')[0];
  const [{ data: profiles }, { data: shifts }, { data: crumbs }] = await Promise.all([
    sb.from('user_profiles').select('*'),
    sb.from('attendance_shifts').select('*').eq('shift_date', today).order('punch_in_at', { ascending: false }),
    sb.from('route_breadcrumbs').select('*').gte('recorded_at', today + 'T00:00:00').order('recorded_at', { ascending: false })
  ]);
  visibleProfiles = profiles || [];
  const shiftMap = {};
  (shifts || []).forEach(s => { if (!shiftMap[s.user_id]) shiftMap[s.user_id] = s; });

  const latestCrumb = {};
  (crumbs || []).forEach(c => { if (!latestCrumb[c.user_id] && c.lat && c.lng) latestCrumb[c.user_id] = c; });

  const isHr = currentProfile.role === 'hr';
  const tbody = document.getElementById('attendanceTable');
  if (!tbody) return;

  tbody.innerHTML = visibleProfiles.filter(p => p.id !== currentProfile.id).map(s => {
    const sh = shiftMap[s.id];
    const cr = latestCrumb[s.id];
    const isOnDuty = sh && sh.status === 'active';
    const avail = isOnDuty || (s.is_online && s.last_seen_at && (Date.now() - new Date(s.last_seen_at).getTime() <= 300000));
    const inTime = sh ? new Date(sh.punch_in_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }) : 'Not Punched In';
    const outTime = sh && sh.punch_out_at ? new Date(sh.punch_out_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }) : '—';
    const locLabel = (!isHr && cr) ? '<br><small style="color:#059669;">Last GPS: ' + Number(cr.lat).toFixed(4) + ', ' + Number(cr.lng).toFixed(4) + ' (' + (cr.label || 'Ping') + ')</small>' : '';

    const btn = (!isHr && (sh || cr))
      ? '<button class="btn-sm btn-view" onclick="viewStaffLiveRoadmap(\'' + s.id + '\',\'' + s.full_name.replace(/'/g, '') + '\')">Track Live on Map</button>'
      : '<small>' + (isHr ? 'HR Attendance Only' : 'No GPS Today') + '</small>';

    return '<tr><td><strong>' + s.full_name + '</strong>' + locLabel + '</td>' +
      '<td>' + (ROLE_META[s.role]?.label || s.role) + '</td>' +
      '<td><span class="badge ' + (avail ? 'online' : 'offline') + '">' + (isOnDuty ? 'On Field Duty' : (avail ? 'Online' : 'Offline')) + '</span></td>' +
      '<td>In: ' + inTime + ' | Out: ' + outTime + '</td>' +
      '<td>' + btn + '</td></tr>';
  }).join('');
}

function populateAllowedRoles(myRole) {
  const myRank = ROLE_META[myRole]?.rank || 0;
  const sel = document.getElementById('mRole');
  if (sel) sel.innerHTML = Object.entries(ROLE_META).filter(([k, m]) => myRole === 'super_admin' || m.rank < myRank).map(([k, m]) => '<option value="' + k + '">' + m.label + '</option>').join('');
}

function filterReportingManagers() {
  const mRoleEl = document.getElementById('mRole');
  if (!mRoleEl) return;
  const targetRank = ROLE_META[mRoleEl.value]?.rank || 0;
  const seniors = visibleProfiles.filter(p => (ROLE_META[p.role]?.rank || 0) > targetRank);
  const opts = '<option value="">-- None / Direct --</option>' +
    seniors.map(s => '<option value="' + s.id + '">' + s.full_name + ' (' + (ROLE_META[s.role]?.label || s.role) + ')</option>').join('');
  if (document.getElementById('mManager')) document.getElementById('mManager').innerHTML = opts;
  if (document.getElementById('mCoManager')) document.getElementById('mCoManager').innerHTML = opts;

  const partners = visibleProfiles.filter(p => ['stockist', 'channel_partner'].includes(p.role));
  if (document.getElementById('mPairedPartner')) {
    document.getElementById('mPairedPartner').innerHTML = '<option value="">-- No Paired Partner --</option>' +
      partners.map(pt => '<option value="' + pt.id + '">' + pt.full_name + '</option>').join('');
  }
}

function renderMembers() {
  const tbody = document.getElementById('membersTable');
  if (!tbody) return;
  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));
  tbody.innerHTML = visibleProfiles.map(m => {
    const rep1 = m.manager_id ? (nameMap[m.manager_id] || 'Senior') : 'Top Mgmt';
    const rep2 = m.secondary_manager_id ? ' + ' + (nameMap[m.secondary_manager_id] || '') : '';
    const viewBtn = '<button class="btn-sm btn-view" onclick="openEmployeeModal(\'' + m.id + '\')">360° / Promote</button>';
    const actions = m.id !== currentProfile.id
      ? viewBtn +
        '<button class="btn-sm btn-warn" onclick="manageMember(\'' + m.id + '\',\'toggle_active\')">' + (m.is_active ? 'Disable' : 'Enable') + '</button>' +
        '<button class="btn-sm btn-del" onclick="manageMember(\'' + m.id + '\',\'delete\')">Quit / Del</button>'
      : viewBtn;
    return '<tr><td><strong>' + m.full_name + '</strong><br><small>' + (m.phone || m.email) + '</small></td>' +
      '<td>' + (ROLE_META[m.role]?.label || m.role) + '<br><small>Reports: ' + rep1 + rep2 + '</small></td>' +
      '<td><span class="badge ' + (m.is_active ? 'online' : 'disabled') + '">' + (m.is_active ? 'Active' : 'Quit / Disabled') + '</span></td>' +
      '<td>' + actions + '</td></tr>';
  }).join('');
}

async function createMember(e) {
  e.preventDefault();
  if (!['super_admin', 'vp', 'local_admin', 'hr'].includes(currentProfile.role)) {
    notify('Only Super Admin, VP, Local Admin, or HR can add team members.', true);
    return;
  }
  const btn = document.getElementById('createMemberBtn');
  if (btn) btn.disabled = true;
  try {
    const { error } = await sb.rpc('admin_create_member', {
      new_login_id: document.getElementById('mLoginId').value.trim(),
      new_password: document.getElementById('mPass').value,
      new_full_name: document.getElementById('mName').value.trim(),
      new_role: document.getElementById('mRole').value,
      new_phone: null,
      assign_manager_id: document.getElementById('mManager')?.value || null,
      assign_co_manager_id: document.getElementById('mCoManager')?.value || null,
      assign_partner_id: document.getElementById('mPairedPartner')?.value || null,
      new_territory: document.getElementById('mTerritory')?.value.trim() || null,
      new_emp_code: document.getElementById('mCode')?.value.trim() || null
    });
    if (error) notify(error.message, true);
    else {
      notify('Team member account created!');
      e.target.reset();
      const { data } = await sb.from('user_profiles').select('*').order('created_at', { ascending: false });
      visibleProfiles = data || [];
      renderMembers();
    }
  } catch (err) {
    notify('Create error: ' + err.message, true);
  }
  if (btn) btn.disabled = false;
}

async function manageMember(id, action) {
  if (!['super_admin', 'vp', 'local_admin', 'hr'].includes(currentProfile.role)) {
    notify('Only Super Admin, VP, Local Admin, or HR can manage team members.', true);
    return;
  }
  if (action === 'delete' && !confirm('Mark this staff member as quit and permanently remove their login ID?')) return;
  const { error } = await sb.rpc('admin_manage_member', { target_user_id: id, action_type: action });
  if (error) notify(error.message, true);
  else {
    notify(action === 'delete' ? 'Employee removed from directory.' : 'Status updated.');
    const { data } = await sb.from('user_profiles').select('*').order('created_at', { ascending: false });
    visibleProfiles = data || [];
    renderMembers();
  }
}
