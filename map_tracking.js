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
      css.href = 'https://' + 'unpkg.com';
      document.head.appendChild(css);
    }
    const sc = document.createElement('script');
    sc.src = 'https://' + 'unpkg.com';
    sc.onload = () => resolve(typeof L !== 'undefined');
    sc.onerror = () => {
      const sc2 = document.createElement('script');
      sc2.src = 'https://' + 'cdn.' + 'jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';
      sc2.onload = () => resolve(typeof L !== 'undefined');
      sc2.onerror = () => resolve(false);
      document.head.appendChild(sc2);
    };
    document.head.appendChild(sc);
  });
}

async function ensureLeafletMap(lat, lng) {
  const container = document.getElementById('realInteractiveMap');
  if (!container) return null;
  const ready = await injectLeafletIfMissing();
  if (!ready || typeof L === 'undefined') {
    container.innerHTML = '<div style="padding:30px;text-align:center;color:#b91c1c;font-weight:700;">Map library offline. Check internet and tap Refresh Map.</div>';
    return null;
  }
  const centerLat = lat || 26.7271;
  const centerLng = lng || 88.3953;
  if (!leafletMap) {
    container.innerHTML = '';
    leafletMap = L.map('realInteractiveMap', { zoomControl: true }).setView([centerLat, centerLng], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(leafletMap);
    leafletLayerGroup = L.layerGroup().addTo(leafletMap);
    leafletMap.on('click', function(e) {
      manualFallbackCoords = { lat: e.latlng.lat, lng: e.latlng.lng };
      L.circleMarker([e.latlng.lat, e.latlng.lng], {
        radius: 10, fillColor: '#dc2626', color: '#fff', weight: 2, fillOpacity: 1
      }).addTo(leafletLayerGroup).bindPopup('<strong>Manual Pin Set</strong><br>' + e.latlng.lat.toFixed(5) + ', ' + e.latlng.lng.toFixed(5)).openPopup();
      notify('Manual GPS pin set at ' + e.latlng.lat.toFixed(4) + ', ' + e.latlng.lng.toFixed(4));
    });
  }
  setTimeout(() => { if (leafletMap) leafletMap.invalidateSize(true); }, 250);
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
  if (currentProfile && currentProfile.role === 'hr') return;
  (allParties || []).filter(p => p.lat && p.lng).forEach(p => {
    const cLat = Number(p.lat), cLng = Number(p.lng);
    if (isNaN(cLat) || isNaN(cLng)) return;
    const isPartner = p.business_type === 'distributor' || p.business_type === 'wholesale';
    L.circleMarker([cLat, cLng], {
      radius: 7, fillColor: isPartner ? '#d97706' : '#059669', color: '#ffffff', weight: 2, fillOpacity: 0.9
    }).addTo(leafletLayerGroup).bindPopup('<strong>' + p.shop_name + '</strong> (' + p.business_type.toUpperCase() + ')<br>Beat: ' + (p.beat_day || 'Monday'));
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
    if (box) box.innerHTML = 'No geo-tagged clients yet. Click anywhere on the map to drop a pin.';
    return;
  }
  map.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });
  if (box) box.innerHTML = '<strong>Showing ' + bounds.length + ' Geo-Tagged Clients on Map.</strong>';
}

async function plotAllTeamLiveOnMap() {
  if (currentProfile && currentProfile.role === 'hr') return;
  const map = await ensureLeafletMap();
  if (!map || !leafletLayerGroup) return;
  leafletLayerGroup.clearLayers();
  const bounds = [];
  plotClientsIntoLayer(bounds);

  const today = new Date().toISOString().split('T')[0];
  const [{ data: shifts }, { data: crumbs }] = await Promise.all([
    sb.from('attendance_shifts').select('*').eq('shift_date', today).order('punch_in_at', { ascending: false }),
    sb.from('route_breadcrumbs').select('*').gte('recorded_at', today + 'T00:00:00').order('recorded_at', { ascending: false })
  ]);

  const nameMap = Object.fromEntries((visibleProfiles || []).map(u => [u.id, u]));
  const latestByUser = {};
  (crumbs || []).forEach(c => {
    if (!latestByUser[c.user_id] && c.lat && c.lng) latestByUser[c.user_id] = c;
  });
  (shifts || []).forEach(s => {
    if (!latestByUser[s.user_id] && s.punch_in_lat && s.punch_in_lng) {
      latestByUser[s.user_id] = { user_id: s.user_id, lat: s.punch_in_lat, lng: s.punch_in_lng, label: 'Duty Punch-In', recorded_at: s.punch_in_at };
    }
  });

  const activeUserIds = new Set([
    ...Object.keys(latestByUser),
    ...(shifts || []).filter(s => s.status === 'active').map(s => s.user_id),
    ...(visibleProfiles || []).filter(u => u.is_online && u.last_seen_at && (Date.now() - new Date(u.last_seen_at).getTime() <= 300000)).map(u => u.id)
  ]);

  const timelineRows = [];
  activeUserIds.forEach(uid => {
    const u = nameMap[uid];
    if (!u || u.role === 'hr') return;
    const pt = latestByUser[uid];
    if (pt && pt.lat && pt.lng) {
      const pLat = Number(pt.lat), pLng = Number(pt.lng);
      if (!isNaN(pLat) && !isNaN(pLng)) {
        bounds.push([pLat, pLng]);
        const tStr = new Date(pt.recorded_at).toLocaleTimeString('en-IN', { timeStyle: 'short' });
        L.circleMarker([pLat, pLng], {
          radius: 12, fillColor: '#2563eb', color: '#ffffff', weight: 3, fillOpacity: 1
        }).addTo(leafletLayerGroup).bindPopup('<strong>LIVE: ' + u.full_name + '</strong><br>' + (ROLE_META[u.role]?.label || u.role) + '<br>' + tStr + ' (' + (pt.label || 'GPS') + ')');

        timelineRows.push('<div style="padding:7px 10px;border-left:3px solid #2563eb;margin-bottom:6px;background:#eff6ff;border-radius:6px;">' +
          '<strong>' + u.full_name + '</strong> (' + (ROLE_META[u.role]?.label || u.role) + ') — GPS at <strong>' + tStr + '</strong> (' + Number(pLat).toFixed(4) + ', ' + Number(pLng).toFixed(4) + ')' +
          ' <button type="button" class="btn-sm btn-view" style="margin-left:8px;" onclick="loadMyLiveRoadmap(\'' + uid + '\')">View Trail</button></div>');
        return;
      }
    }
    timelineRows.push('<div style="padding:7px 10px;border-left:3px solid #10b981;margin-bottom:6px;background:#ecfdf5;border-radius:6px;">' +
      '<strong>' + u.full_name + '</strong> (' + (ROLE_META[u.role]?.label || u.role) + ') — <span class="badge online">Online / On Duty</span> <small>(Waiting for GPS pin)</small></div>');
  });

  if (bounds.length > 0) map.fitBounds(bounds, { padding: [45, 45], maxZoom: 15 });
  else map.setView([26.7271, 88.3953], 13);

  const box = document.getElementById('liveRoadmapTimeline');
  if (box) {
    box.innerHTML = timelineRows.length > 0
      ? '<strong>Active Team Status (' + timelineRows.length + ' Active):</strong><div style="margin-top:8px;">' + timelineRows.join('') + '</div>'
      : 'No team members active today yet. Tap "Start Duty" or click the map to drop your pin.';
  }
}

async function loadMyLiveRoadmap(targetUserId) {
  if (currentProfile && currentProfile.role === 'hr') return;
  const staffSel = document.getElementById('mapStaffSelector');
  if (staffSel && visibleProfiles.length > 0) {
    const curVal = targetUserId || staffSel.value || 'ALL_TEAM';
    staffSel.innerHTML = '<option value="ALL_TEAM">All Active Team Live Pins</option>' +
      '<option value="' + currentProfile.id + '">My Live Route (' + currentProfile.full_name + ')</option>' +
      visibleProfiles.filter(u => u.id !== currentProfile.id && u.role !== 'hr').map(u =>
        '<option value="' + u.id + '">' + u.full_name + ' (' + (ROLE_META[u.role]?.label || u.role) + ')</option>'
      ).join('');
    staffSel.value = curVal;
  }

  const selected = targetUserId || staffSel?.value || 'ALL_TEAM';
  if (selected === 'ALL_TEAM') return plotAllTeamLiveOnMap();

  const today = new Date().toISOString().split('T')[0];
  const { data: shifts } = await sb.from('attendance_shifts').select('*').eq('user_id', selected).eq('shift_date', today);
  const box = document.getElementById('liveRoadmapTimeline');
  const mapLink = document.getElementById('fullRouteMapLink');
  const map = await ensureLeafletMap();
  if (!map || !leafletLayerGroup) return;
  leafletLayerGroup.clearLayers();
  const bounds = [];
  plotClientsIntoLayer(bounds);

  if (!shifts || shifts.length === 0) {
    if (bounds.length > 0) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
    if (box) box.innerHTML = 'Selected staff member has not punched in today.';
    if (mapLink) mapLink.classList.add('hidden');
    return;
  }

  const { data: points } = await sb.from('route_breadcrumbs').select('*').in('shift_id', shifts.map(s => s.id)).order('recorded_at', { ascending: true });
  if (!points || points.length === 0) {
    const s0 = shifts[0];
    if (s0.punch_in_lat && s0.punch_in_lng) {
      L.circleMarker([Number(s0.punch_in_lat), Number(s0.punch_in_lng)], { radius: 11, fillColor: '#2563eb', color: '#fff', weight: 3, fillOpacity: 1 })
        .addTo(leafletLayerGroup).bindPopup('<strong>Duty Punch-In Location</strong>').openPopup();
      map.setView([Number(s0.punch_in_lat), Number(s0.punch_in_lng)], 15);
    }
    if (box) box.innerHTML = 'Duty active — waiting for route checkpoints.';
    return;
  }

  const routeLatLngs = [];
  points.forEach((pt, idx) => {
    const pLat = Number(pt.lat), pLng = Number(pt.lng);
    if (isNaN(pLat) || isNaN(pLng)) return;
    routeLatLngs.push([pLat, pLng]);
    bounds.push([pLat, pLng]);
    const isLast = idx === points.length - 1;
    const m = L.circleMarker([pLat, pLng], {
      radius: isLast ? 11 : 7, fillColor: isLast ? '#2563eb' : '#0284c7', color: '#ffffff', weight: 2.5, fillOpacity: 1
    }).addTo(leafletLayerGroup);
    m.bindPopup('<strong>' + (isLast ? 'LIVE LOCATION: ' : 'Stop #' + (idx + 1) + ': ') + (pt.label || 'GPS Stop') + '</strong><br>' + new Date(pt.recorded_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }));
    if (isLast) m.openPopup();
  });

  if (routeLatLngs.length > 1) L.polyline(routeLatLngs, { color: '#2563eb', weight: 4, opacity: 0.9 }).addTo(leafletLayerGroup);
  if (bounds.length > 0) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });
  if (mapLink && routeLatLngs.length > 0) {
    mapLink.href = 'https://' + 'google.com' + routeLatLngs.map(c => c[0] + ',' + c[1]).join('/');
    mapLink.classList.remove('hidden');
  }
  if (box) {
    box.innerHTML = points.map((pt, idx) =>
      '<div style="padding:7px 10px;border-left:3px solid #2563eb;margin-bottom:6px;background:#f8fafc;border-radius:6px;">' +
      '<strong>Stop #' + (idx + 1) + ' (' + new Date(pt.recorded_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }) + '):</strong> ' + (pt.label || 'GPS Point') +
      ' [' + Number(pt.lat).toFixed(4) + ', ' + Number(pt.lng).toFixed(4) + ']</div>'
    ).join('');
  }
}

async function viewStaffLiveRoadmap(userId, staffName) {
  if (currentProfile && currentProfile.role === 'hr') return;
  showTab('duty');
  notify('Showing live GPS map & route for ' + staffName);
  await loadMyLiveRoadmap(userId);
}
