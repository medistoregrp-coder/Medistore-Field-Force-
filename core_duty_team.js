let leafletMap = null;
let leafletLayerGroup = null;
let manualFallbackCoords = null;

function injectLeafletIfMissing() {
  return new Promise(resolve => {
    if (typeof L !== 'undefined') return resolve(true);
    if (!document.getElementById('leafletFallbackCss')) {
      const css = document.createElement('link');
      css.id = 'leafletFallbackCss';
      css.rel = 'stylesheet';
      css.href = 'https://unpkg.com';
      document.head.appendChild(css);
    }
    const sc = document.createElement('script');
    sc.src = 'https://unpkg.com';
    sc.onload = () => resolve(typeof L !== 'undefined');
    sc.onerror = () => resolve(false);
    document.head.appendChild(sc);
  });
}

async function ensureLeafletMap(lat, lng) {
  const container = document.getElementById('realInteractiveMap');
  if (!container) return null;

  const ready = await injectLeafletIfMissing();
  if (!ready || typeof L === 'undefined') {
    container.innerHTML = '<div style="padding:30px;text-align:center;color:#b91c1c;font-weight:700;">Map library could not connect. Check internet connection and tap Refresh Map.</div>';
    return null;
  }

  const centerLat = lat || 26.7271; // Siliguri, West Bengal
  const centerLng = lng || 88.3953;

  if (!leafletMap) {
    container.innerHTML = '';
    leafletMap = L.map('realInteractiveMap', { zoomControl: true }).setView([centerLat, centerLng], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(leafletMap);
    leafletLayerGroup = L.layerGroup().addTo(leafletMap);

    leafletMap.on('click', function(e) {
      manualFallbackCoords = { lat: e.latlng.lat, lng: e.latlng.lng };
      L.circleMarker([e.latlng.lat, e.latlng.lng], {
        radius: 10, fillColor: '#dc2626', color: '#fff', weight: 2, fillOpacity: 1
      }).addTo(leafletLayerGroup)
        .bindPopup('<strong>📌 Pin Set Here</strong><br>' + e.latlng.lat.toFixed(5) + ', ' + e.latlng.lng.toFixed(5) + '<br>Now tap Start Duty, Geo-Tag Visit, or Save Client!')
        .openPopup();
      notify('Map pin set at ' + e.latlng.lat.toFixed(4) + ', ' + e.latlng.lng.toFixed(4) + '!');
    });
  }

  setTimeout(() => { if (leafletMap) leafletMap.invalidateSize(true); }, 300);
  return leafletMap;
}

async function getSmartGeoLocation() {
  const gps = await getGeoLocation();
  if (gps && gps.lat && gps.lng) return gps;
  if (manualFallbackCoords) return manualFallbackCoords;
  return { lat: null, lng: null };
}

function plotClientsIntoLayer(boundsList) {
  if (!leafletLayerGroup || typeof L === 'undefined') return;
  const geoClients = (allParties || []).filter(p => p.lat && p.lng && currentProfile.role !== 'hr');
  geoClients.forEach(p => {
    const cLat = Number(p.lat);
    const cLng = Number(p.lng);
    if (isNaN(cLat) || isNaN(cLng)) return;

    const isPartner = p.business_type === 'distributor' || p.business_type === 'wholesale';
    const marker = L.circleMarker([cLat, cLng], {
      radius: 9,
      fillColor: isPartner ? '#d97706' : '#059669',
      color: '#ffffff',
      weight: 2,
      opacity: 1,
      fillOpacity: 0.95
    }).addTo(leafletLayerGroup);

    const gUrl = 'https://google.com' + cLat + ',' + cLng;
    marker.bindPopup(
      '<strong>🏪 ' + p.shop_name + '</strong> (' + p.business_type.toUpperCase() + ')<br>' +
      'Owner: ' + p.owner_name + ' • ' + p.phone + '<br>' +
      'Beat: <strong>' + (p.beat_day || 'Monday') + '</strong> | Visit: <strong>' + (p.last_visit_outcome || 'Not Visited') + '</strong><br>' +
      '<a href="' + gUrl + '" target="_blank" style="color:#059669;font-weight:700;">Open in Google Maps ↗</a>'
    );
    boundsList.push([cLat, cLng]);
  });
}

async function plotAllClientsOnRealMap() {
  const map = await ensureLeafletMap();
  if (!map || !leafletLayerGroup) return;
  leafletLayerGroup.clearLayers();
  const bounds = [];
  plotClientsIntoLayer(bounds);

  const box = document.getElementById('liveRoadmapTimeline');
  if (bounds.length === 0) {
    map.setView([26.7271, 88.3953], 13);
    if (box) box.innerHTML = 'Map ready! No saved client pins yet — tap anywhere on the street map above to drop a pin, or save a new client.';
    return;
  }
  map.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });
  if (box) box.innerHTML = '<strong>Showing ' + bounds.length + ' Geo-Tagged Retailers, Wholesalers & Distributors on Map.</strong>';
}

async function checkTodayDuty() {
  const today = new Date().toISOString().split('T')[0];
  const { data } = await sb.from('attendance_shifts').select('*').eq('user_id', currentProfile.id).eq('shift_date', today).order('punch_in_at', { ascending: false }).limit(1);
  activeShift = (data && data.length > 0 && data[0].status === 'active') ? data[0] : null;
  const statusEl = document.getElementById('dutyStatusText');
  if (!statusEl) return;

  if (activeShift) {
    statusEl.textContent = '● Duty Active since ' + new Date(activeShift.punch_in_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }) + ' (Auto GPS Every 3 Min)';
    document.getElementById('btnPunchIn')?.classList.add('hidden');
    document.getElementById('btnCheckpoint')?.classList.remove('hidden');
    document.getElementById('btnPunchOut')?.classList.remove('hidden');
    if (!gpsAutoTimer) gpsAutoTimer = setInterval(() => recordCheckpoint('Auto Route Ping', true), 180000);
  } else {
    statusEl.textContent = 'Not punched in yet today. Tap Start Duty (or tap map to drop manual pin).';
    document.getElementById('btnPunchIn')?.classList.remove('hidden');
    document.getElementById('btnCheckpoint')?.classList.add('hidden');
    document.getElementById('btnPunchOut')?.classList.add('hidden');
    if (gpsAutoTimer) { clearInterval(gpsAutoTimer); gpsAutoTimer = null; }
  }
}

async function loadMyLiveRoadmap(targetUserId) {
  const staffSel = document.getElementById('mapStaffSelector');
  if (staffSel && staffSel.options.length <= 1 && visibleProfiles.length > 0) {
    staffSel.innerHTML = '<option value="' + currentProfile.id + '">My Live Route + Clients</option>' +
      visibleProfiles.filter(u => u.id !== currentProfile.id).map(u =>
        '<option value="' + u.id + '">👤 ' + u.full_name + ' (' + (ROLE_META[u.role]?.label || u.role) + ')</option>'
      ).join('');
  }

  const uid = (targetUserId && targetUserId !== '') ? targetUserId : currentProfile.id;
  if (staffSel && staffSel.value !== uid) staffSel.value = uid;

  const today = new Date().toISOString().split('T')[0];
  const { data: shifts } = await sb.from('attendance_shifts').select('id').eq('user_id', uid).eq('shift_date', today);
  const box = document.getElementById('liveRoadmapTimeline');
  const mapLink = document.getElementById('fullRouteMapLink');

  const map = await ensureLeafletMap();
  if (!map || !leafletLayerGroup) return;
  leafletLayerGroup.clearLayers();
  const bounds = [];

  plotClientsIntoLayer(bounds);

  if (!shifts || shifts.length === 0) {
    const geo = await getSmartGeoLocation();
    if (geo.lat && geo.lng) {
      L.circleMarker([geo.lat, geo.lng], { radius: 10, fillColor: '#2563eb', color: '#fff', weight: 3, fillOpacity: 1 })
        .addTo(leafletLayerGroup).bindPopup('<strong>🔵 Your Live Position</strong>').openPopup();
      bounds.push([geo.lat, geo.lng]);
    }
    if (bounds.length > 0) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
    else map.setView([26.7271, 88.3953], 13);

    const geoMsg = geo.lat
      ? 'Live GPS active (' + geo.lat.toFixed(4) + ', ' + geo.lng.toFixed(4) + '). '
      : 'Map loaded! Tap anywhere on the map above to drop your pin (or allow Location in browser). ';
    if (box) box.innerHTML = geoMsg + 'Showing ' + (allParties || []).filter(p => p.lat && p.lng).length + ' client pins.';
    if (mapLink) mapLink.classList.add('hidden');
    return;
  }

  const { data: points } = await sb.from('route_breadcrumbs').select('*').in('shift_id', shifts.map(s => s.id)).order('recorded_at', { ascending: true });
  if (!points || points.length === 0) {
    if (bounds.length > 0) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
    if (box) box.innerHTML = 'Duty active — tap "Geo-Tag Visit + Selfie" or click the map to drop a stop.';
    return;
  }

  const routeLatLngs = [];
  points.forEach((pt, idx) => {
    const pLat = Number(pt.lat);
    const pLng = Number(pt.lng);
    if (isNaN(pLat) || isNaN(pLng)) return;
    routeLatLngs.push([pLat, pLng]);
    bounds.push([pLat, pLng]);

    const isLast = idx === points.length - 1;
    const m = L.circleMarker([pLat, pLng], {
      radius: isLast ? 11 : 7,
      fillColor: isLast ? '#2563eb' : '#0284c7',
      color: '#ffffff',
      weight: 2.5,
      fillOpacity: 1
    }).addTo(leafletLayerGroup);

    m.bindPopup(
      '<strong>' + (isLast ? '🔵 LIVE LOCATION: ' : 'Stop #' + (idx + 1) + ': ') + (pt.label || 'GPS Stop') + '</strong><br>' +
      'Time: ' + new Date(pt.recorded_at).toLocaleTimeString('en-IN', { timeStyle: 'short' })
    );
    if (isLast) m.openPopup();
  });

  if (routeLatLngs.length > 1) {
    L.polyline(routeLatLngs, { color: '#2563eb', weight: 4, opacity: 0.9 }).addTo(leafletLayerGroup);
  }
  if (bounds.length > 0) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });

  if (mapLink && routeLatLngs.length > 0) {
    mapLink.href = 'https://google.com' + routeLatLngs.map(c => c[0] + ',' + c[1]).join('/');
    mapLink.classList.remove('hidden');
  }

  if (box) {
    box.innerHTML = points.map((pt, idx) => {
      const selfieLink = pt.selfie_url ? ' <button type="button" class="btn-sm btn-view" onclick="openDataUrlInNewTab(\'' + pt.selfie_url + '\', \'Field Selfie\')">📷 Selfie</button>' : '';
      const gPin = 'https://google.com' + pt.lat + ',' + pt.lng;
      return '<div style="padding:7px 10px;border-left:3px solid #2563eb;margin-bottom:6px;background:#f8fafc;border-radius:6px;">' +
        '<strong>Stop #' + (idx + 1) + ' (' + new Date(pt.recorded_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }) + '):</strong> ' + (pt.label || 'GPS Point') +
        ' <a href="' + gPin + '" target="_blank" style="color:#059669;font-weight:700;margin-left:8px;">[' + Number(pt.lat).toFixed(4) + ', ' + Number(pt.lng).toFixed(4) + ' ↗]</a>' + selfieLink + '</div>';
    }).join('');
  }
}

async function punchInDuty() {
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
  await checkTodayDuty(); await loadMyLiveRoadmap();
}

async function recordCheckpoint(label, isSilent) {
  if (!activeShift) return;
  const geo = await getSmartGeoLocation();
  if (!geo.lat || !geo.lng) {
    if (!isSilent) notify('Tap anywhere on the street map first to drop your location pin, then tap Geo-Tag Visit!', true);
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
    notify('Visit geo-tag & selfie plotted on map!');
  }
  await loadMyLiveRoadmap();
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
  notify('Duty completed & logged out!'); await checkTodayDuty(); await loadMyLiveRoadmap();
}

async function loadAttendanceAndRoutes() {
  const { data: profiles } = await sb.from('user_profiles').select('*');
  visibleProfiles = profiles || [];
  const today = new Date().toISOString().split('T')[0];
  const { data: shifts } = await sb.from('attendance_shifts').select('*').eq('shift_date', today);
  const shiftMap = Object.fromEntries((shifts || []).map(s => [s.user_id, s]));
  const isHr = currentProfile.role === 'hr';

  const tbody = document.getElementById('attendanceTable');
  if (!tbody) return;
  tbody.innerHTML = visibleProfiles.filter(p => p.id !== currentProfile.id).map(s => {
    const avail = s.is_online && s.last_seen_at && (Date.now() - new Date(s.last_seen_at).getTime() <= 180000);
    const sh = shiftMap[s.id];
    const inTime = sh ? new Date(sh.punch_in_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }) : 'Not Punched In';
    const outTime = sh && sh.punch_out_at ? new Date(sh.punch_out_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }) : '—';
    const btn = (!isHr && sh) ? '<button class="btn-sm btn-view" onclick="viewStaffLiveRoadmap(\'' + s.id + '\',\'' + s.full_name.replace(/'/g, '') + '\')">View Live Map</button>' : '<small>' + (isHr ? 'HR Attendance Only' : 'No Duty') + '</small>';
    return '<tr><td><strong>' + s.full_name + '</strong></td><td>' + (ROLE_META[s.role]?.label || s.role) + '</td><td><span class="badge ' + (avail ? 'online' : 'offline') + '">' + (avail ? '● Available' : '○ Offline') + '</span></td><td>In: ' + inTime + ' | Out: ' + outTime + '</td><td>' + btn + '</td></tr>';
  }).join('');
}

async function viewStaffLiveRoadmap(userId, staffName) {
  showTab('sales');
  document.getElementById('liveRoadmapCard')?.classList.remove('hidden');
  notify('Showing live GPS map & route for ' + staffName);
  await loadMyLiveRoadmap(userId);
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
  const btn = document.getElementById('createMemberBtn'); btn.disabled = true;
  const { error } = await sb.rpc('admin_create_member', {
    new_login_id: document.getElementById('mLoginId').value.trim(),
    new_password: document.getElementById('mPass').value,
    new_full_name: document.getElementById('mName').value.trim(),
    new_role: document.getElementById('mRole').value,
    new_phone: null,
    assign_manager_id: document.getElementById('mManager').value || null,
    assign_co_manager_id: document.getElementById('mCoManager')?.value || null,
    assign_partner_id: document.getElementById('mPairedPartner')?.value || null,
    new_territory: document.getElementById('mTerritory').value.trim() || null,
    new_emp_code: document.getElementById('mCode').value.trim() || null
  });
  if (error) notify(error.message, true);
  else { notify('Account created!'); e.target.reset(); const { data } = await sb.from('user_profiles').select('*'); visibleProfiles = data || []; renderMembers(); }
  btn.disabled = false;
}

async function manageMember(id, action) {
  if (action === 'delete' && !confirm('Mark this staff member as quit and permanently remove their login ID?')) return;
  const { error } = await sb.rpc('admin_manage_member', { target_user_id: id, action_type: action });
  if (error) notify(error.message, true);
  else { notify(action === 'delete' ? 'Employee removed from directory.' : 'Status updated.'); const { data } = await sb.from('user_profiles').select('*'); visibleProfiles = data || []; renderMembers(); }
}
