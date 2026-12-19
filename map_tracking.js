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
      css.href = 'https://' + 'cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(css);
    }
    const sc = document.createElement('script');
    sc.src = 'https://' + 'cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';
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
    container.innerHTML = '<div style="padding:30px;text-align:center;color:#b91c1c;font-weight:700;">Map library offline. Check internet and tap Refresh Map.</div>';
    return null;
  }
  const centerLat = lat || 26.7271;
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
        .bindPopup('<strong>Pin Set Here</strong><br>' + e.latlng.lat.toFixed(5) + ', ' + e.latlng.lng.toFixed(5))
        .openPopup();
      notify('Map pin set at ' + e.latlng.lat.toFixed(4) + ', ' + e.latlng.lng.toFixed(4) + '!');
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
  const geoClients = (allParties || []).filter(p => p.lat && p.lng);
  geoClients.forEach(p => {
    const cLat = Number(p.lat);
    const cLng = Number(p.lng);
    if (isNaN(cLat) || isNaN(cLng)) return;
    const isPartner = p.business_type === 'distributor' || p.business_type === 'wholesale';
    const marker = L.circleMarker([cLat, cLng], {
      radius: 9, fillColor: isPartner ? '#d97706' : '#059669', color: '#ffffff', weight: 2, opacity: 1, fillOpacity: 0.95
    }).addTo(leafletLayerGroup);
    const gUrl = 'https://' + 'google.com' + cLat + ',' + cLng;
    marker.bindPopup(
      '<strong>' + p.shop_name + '</strong> (' + p.business_type.toUpperCase() + ')<br>' +
      'Beat: <strong>' + (p.beat_day || 'Monday') + '</strong> | Visit: <strong>' + (p.last_visit_outcome || 'Not Visited') + '</strong><br>' +
      '<a href="' + gUrl + '" target="_blank" style="color:#059669;font-weight:700;">Open in Google Maps</a>'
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
    if (box) box.innerHTML = 'Map ready! Tap anywhere on the street map above to drop a pin, or save a new client.';
    return;
  }
  map.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });
  if (box) box.innerHTML = '<strong>Showing ' + bounds.length + ' Geo-Tagged Clients on Map.</strong>';
}

async function loadMyLiveRoadmap(targetUserId) {
  if (currentProfile && currentProfile.role === 'hr') return;
  const staffSel = document.getElementById('mapStaffSelector');
  if (staffSel && staffSel.options.length <= 1 && visibleProfiles.length > 0) {
    staffSel.innerHTML = '<option value="' + currentProfile.id + '">My Live Route + Clients</option>' +
      visibleProfiles.filter(u => u.id !== currentProfile.id && u.role !== 'hr').map(u =>
        '<option value="' + u.id + '">' + u.full_name + ' (' + (ROLE_META[u.role]?.label || u.role) + ')</option>'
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
        .addTo(leafletLayerGroup).bindPopup('<strong>Your Live Position</strong>').openPopup();
      bounds.push([geo.lat, geo.lng]);
    }
    if (bounds.length > 0) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
    else map.setView([26.7271, 88.3953], 13);
    if (box) box.innerHTML = (geo.lat ? 'Live GPS active (' + geo.lat.toFixed(4) + ', ' + geo.lng.toFixed(4) + '). ' : 'Tap map to drop pin. ') + 'Showing ' + (allParties || []).filter(p => p.lat && p.lng).length + ' client pins.';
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
      radius: isLast ? 11 : 7, fillColor: isLast ? '#2563eb' : '#0284c7', color: '#ffffff', weight: 2.5, fillOpacity: 1
    }).addTo(leafletLayerGroup);
    m.bindPopup('<strong>' + (isLast ? 'LIVE LOCATION: ' : 'Stop #' + (idx + 1) + ': ') + (pt.label || 'GPS Stop') + '</strong><br>Time: ' + new Date(pt.recorded_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }));
    if (isLast) m.openPopup();
  });

  if (routeLatLngs.length > 1) L.polyline(routeLatLngs, { color: '#2563eb', weight: 4, opacity: 0.9 }).addTo(leafletLayerGroup);
  if (bounds.length > 0) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });
  if (mapLink && routeLatLngs.length > 0) {
    mapLink.href = 'https://' + 'google.com' + routeLatLngs.map(c => c[0] + ',' + c[1]).join('/');
    mapLink.classList.remove('hidden');
  }
  if (box) {
    box.innerHTML = points.map((pt, idx) => {
      const selfieLink = pt.selfie_url ? ' <button type="button" class="btn-sm btn-view" onclick="openDataUrlInNewTab(\'' + pt.selfie_url + '\', \'Field Selfie\')">Selfie</button>' : '';
      const gPin = 'https://' + 'google.com' + pt.lat + ',' + pt.lng;
      return '<div style="padding:7px 10px;border-left:3px solid #2563eb;margin-bottom:6px;background:#f8fafc;border-radius:6px;">' +
        '<strong>Stop #' + (idx + 1) + ' (' + new Date(pt.recorded_at).toLocaleTimeString('en-IN', { timeStyle: 'short' }) + '):</strong> ' + (pt.label || 'GPS Point') +
        ' <a href="' + gPin + '" target="_blank" style="color:#059669;font-weight:700;margin-left:8px;">[' + Number(pt.lat).toFixed(4) + ', ' + Number(pt.lng).toFixed(4) + ']</a>' + selfieLink + '</div>';
    }).join('');
  }
}

async function viewStaffLiveRoadmap(userId, staffName) {
  if (currentProfile && currentProfile.role === 'hr') return;
  showTab('sales');
  document.getElementById('liveRoadmapCard')?.classList.remove('hidden');
  notify('Showing live GPS map & route for ' + staffName);
  await loadMyLiveRoadmap(userId);
}
