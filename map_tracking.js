async function getSmartGeoLocation() {
  return await getGeoLocation();
}

async function loadMyLiveRoadmap(targetUserId) {
  if (currentProfile && currentProfile.role === 'hr') return;
  const staffSel = document.getElementById('mapStaffSelector');
  if (staffSel && visibleProfiles.length > 0) {
    const curVal = targetUserId || staffSel.value || 'ALL_TEAM';
    staffSel.innerHTML = '<option value="ALL_TEAM">All Active Team Locations</option>' +
      '<option value="' + currentProfile.id + '">My Route (' + currentProfile.full_name + ')</option>' +
      visibleProfiles.filter(u => u.id !== currentProfile.id && u.role !== 'hr').map(u =>
        '<option value="' + u.id + '">' + u.full_name + ' (' + (ROLE_META[u.role]?.label || u.role) + ')</option>'
      ).join('');
    staffSel.value = curVal;
  }

  const selected = targetUserId || staffSel?.value || 'ALL_TEAM';
  const today = new Date().toISOString().split('T')[0];
  const box = document.getElementById('liveRoadmapTimeline');
  const mapLink = document.getElementById('fullRouteMapLink');
  if (!box) return;

  if (selected === 'ALL_TEAM') {
    if (mapLink) mapLink.classList.add('hidden');
    const [{ data: shifts }, { data: crumbs }] = await Promise.all([
      sb.from('attendance_shifts').select('*').eq('shift_date', today).order('punch_in_at', { ascending: false }),
      sb.from('route_breadcrumbs').select('*').gte('recorded_at', today + 'T00:00:00').order('recorded_at', { ascending: false })
    ]);

    const nameMap = Object.fromEntries((visibleProfiles || []).map(u => [u.id, u]));
    const latestByUser = {};
    (crumbs || []).forEach(c => { if (!latestByUser[c.user_id] && c.lat && c.lng) latestByUser[c.user_id] = c; });
    (shifts || []).forEach(s => {
      if (!latestByUser[s.user_id] && s.punch_in_lat && s.punch_in_lng) {
        latestByUser[s.user_id] = { user_id: s.user_id, lat: s.punch_in_lat, lng: s.punch_in_lng, label: 'Duty Punch-In', recorded_at: s.punch_in_at };
      }
    });

    const activeIds = new Set([
      ...Object.keys(latestByUser),
      ...(shifts || []).filter(s => s.status === 'active').map(s => s.user_id),
      ...(visibleProfiles || []).filter(u => u.is_online && u.last_seen_at && (Date.now() - new Date(u.last_seen_at).getTime() <= 300000)).map(u => u.id)
    ]);

    const rows = [];
    activeIds.forEach(uid => {
      const u = nameMap[uid];
      if (!u || u.role === 'hr') return;
      const pt = latestByUser[uid];
      if (pt && pt.lat && pt.lng) {
        const gUrl = 'https://' + 'google.com' + pt.lat + ',' + pt.lng;
        const tStr = new Date(pt.recorded_at).toLocaleTimeString('en-IN', { timeStyle: 'short' });
        rows.push('<div style="padding:8px 12px;border-left:4px solid #2563eb;margin-bottom:8px;background:#eff6ff;border-radius:8px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
          '<div><strong>' + u.full_name + '</strong> (' + (ROLE_META[u.role]?.label || u.role) + ') — Last GPS at <strong>' + tStr + '</strong> (' + (pt.label || 'Ping') + ')</div>' +
          '<div><a href="' + gUrl + '" target="_blank" class="btn-sm btn-view" style="text-decoration:none;">Open Google Map ↗</a> ' +
          '<button type="button" class="btn-sm btn-warn" onclick="loadMyLiveRoadmap(\'' + uid + '\')">Full Day Stops</button></div></div>');
      } else {
        rows.push('<div style="padding:8px 12px;border-left:4px solid #10b981;margin-bottom:8px;background:#ecfdf5;border-radius:8px;">' +
          '<strong>' + u.full_name + '</strong> (' + (ROLE_META[u.role]?.label || u.role) + ') — <span class="badge online">Online / On Duty</span></div>');
      }
    });

    box.innerHTML = rows.length > 0 ? rows.join('') : 'No team members active today yet. Tap "Start Duty" to log your GPS location.';
    return;
  }

  const { data: shifts } = await sb.from('attendance_shifts').select('*').eq('user_id', selected).eq('shift_date', today);
  if (!shifts || shifts.length === 0) {
    box.innerHTML = 'Selected staff member has not punched in today.';
    if (mapLink) mapLink.classList.add('hidden');
    return;
  }

  const { data: points } = await sb.from('route_breadcrumbs').select('*').in('shift_id', shifts.map(s => s.id)).order('recorded_at', { ascending: true });
  if (!points || points.length === 0) {
    box.innerHTML = 'Duty active — waiting for GPS checkpoints.';
    return;
  }

  const valid = points.filter(p => p.lat && p.lng);
  if (mapLink && valid.length > 0) {
    mapLink.href = 'https://' + 'google.com' + valid.map(c => c.lat + ',' + c.lng).join('/');
    mapLink.classList.remove('hidden');
  }

  box.innerHTML = valid.map((pt, idx) => {
    const gPin = 'https://' + 'google.com' + pt.lat + ',' + pt.lng;
    const selfieLink = pt.selfie_url ? ' <button type="button" class="btn-sm btn-view" onclick="openDataUrlInNewTab(\'' + pt.selfie_url + '\', \'Field Selfie\')">Selfie</button>' : '';
    return '<div style="padding:7px 10px;border-left:3px solid #2563eb;margin-bottom:6px;background:#f8fafc;border-radius:6px;">' +
      '<strong>Stop #' + (idx + 1) + ' (' + new Date(pt.recorded_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }) + '):</strong> ' + (pt.label || 'GPS Point') +
      ' <a href="' + gPin + '" target="_blank" style="color:#059669;font-weight:700;margin-left:8px;">Google Map [' + Number(pt.lat).toFixed(4) + ', ' + Number(pt.lng).toFixed(4) + '] ↗</a>' + selfieLink + '</div>';
  }).join('');
}

const plotAllTeamLiveOnMap = () => loadMyLiveRoadmap('ALL_TEAM');

async function viewStaffLiveRoadmap(userId, staffName) {
  if (currentProfile && currentProfile.role === 'hr') return;
  showTab('duty');
  notify('Showing GPS checkpoints for ' + staffName);
  await loadMyLiveRoadmap(userId);
}
