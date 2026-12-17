let routeMapInstance = null;
let routeLayerGroup = null;
let autoGpsTimer = null;

function initVisualRouteMap() {
  const mapEl = document.getElementById('interactiveRouteMap');
  if (!mapEl || typeof L === 'undefined') return;
  if (!routeMapInstance) {
    // Default center: Siliguri, West Bengal (26.7271, 88.3953)
    routeMapInstance = L.map('interactiveRouteMap').setView([26.7271, 88.3953], 13);
    L.tileLayer('https://' + '{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap'
    }).addTo(routeMapInstance);
    routeLayerGroup = L.layerGroup().addTo(routeMapInstance);
  }
}

function calcDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function startAutoGpsTracker() {
  if (autoGpsTimer) clearInterval(autoGpsTimer);
  autoGpsTimer = setInterval(async () => {
    if (!activeShift) return;
    const geo = await getGeoLocation();
    if (geo.lat && geo.lng) {
      await sb.from('route_breadcrumbs').insert({
        company_id: currentProfile.company_id,
        shift_id: activeShift.id,
        user_id: currentProfile.id,
        lat: geo.lat,
        lng: geo.lng,
        label: 'Auto Route Ping'
      });
      await renderVisualRoadmap(currentProfile.id);
    }
  }, 180000); // Auto-records route point every 3 minutes while on duty
}

async function renderVisualRoadmap(targetUserId) {
  initVisualRouteMap();
  const uid = targetUserId || currentProfile.id;
  const today = new Date().toISOString().split('T')[0];
  const { data: shifts } = await sb.from('attendance_shifts').select('*').eq('user_id', uid).eq('shift_date', today);
  const box = document.getElementById('liveRoadmapTimeline');
  const mapLink = document.getElementById('fullRouteMapLink');
  const distBadge = document.getElementById('routeDistanceBadge');

  if (!shifts || shifts.length === 0) {
    box.innerHTML = 'No punch-in recorded today yet. Tap <strong>Start Duty (GPS Punch In)</strong> to begin.';
    if (mapLink) mapLink.classList.add('hidden');
    if (distBadge) distBadge.textContent = '0.0 km';
    return;
  }

  const { data: points } = await sb.from('route_breadcrumbs')
    .select('*')
    .in('shift_id', shifts.map(s => s.id))
    .order('recorded_at', { ascending: true });

  const validPoints = (points || []).filter(p => p.lat && p.lng);
  if (validPoints.length === 0) {
    box.innerHTML = 'Duty active — waiting for first GPS coordinate lock (ensure Location/GPS is enabled on phone).';
    return;
  }

  // Calculate total km traveled
  let totalKm = 0;
  for (let i = 1; i < validPoints.length; i++) {
    totalKm += calcDistanceKm(validPoints[i - 1].lat, validPoints[i - 1].lng, validPoints[i].lat, validPoints[i].lng);
  }
  if (distBadge) distBadge.textContent = totalKm.toFixed(2) + ' km covered';

  // Build valid Google Maps multi-stop directions URL
  if (mapLink) {
    const waypoints = validPoints.slice(0, 10).map(p => p.lat + ',' + p.lng).join('/');
    mapLink.href = 'https://' + 'google.com' + waypoints;
    mapLink.classList.remove('hidden');
  }

  // Plot pins & route polyline on interactive Leaflet map
  if (routeMapInstance && routeLayerGroup) {
    routeLayerGroup.clearLayers();
    const latLngs = [];

    validPoints.forEach((pt, idx) => {
      const ll = [pt.lat, pt.lng];
      latLngs.push(ll);
      const timeStr = new Date(pt.recorded_at).toLocaleTimeString('en-IN', { timeStyle: 'short' });
      const marker = L.circleMarker(ll, {
        radius: idx === 0 ? 9 : 7,
        fillColor: idx === 0 ? '#059669' : '#f59e0b',
        color: '#ffffff',
        weight: 2,
        fillOpacity: 1
      }).bindPopup('<strong>Stop #' + (idx + 1) + '</strong><br>' + (pt.label || 'Route Stop') + '<br><small>' + timeStr + '</small>');
      marker.addTo(routeLayerGroup);
    });

    if (latLngs.length > 1) {
      L.polyline(latLngs, { color: '#059669', weight: 4, opacity: 0.85 }).addTo(routeLayerGroup);
    }
    const bounds = L.latLngBounds(latLngs);
    routeMapInstance.fitBounds(bounds, { padding: [30, 30], maxZoom: 16 });
    setTimeout(() => routeMapInstance.invalidateSize(), 200);
  }

  // Render clean step-by-step timeline below map
  box.innerHTML = validPoints.map((pt, idx) => {
    const timeStr = new Date(pt.recorded_at).toLocaleTimeString('en-IN', { timeStyle: 'short' });
    const pinUrl = 'https://' + 'google.com' + pt.lat + ',' + pt.lng;
    return '<div style="padding:7px 10px;border-left:3px solid #10b981;margin-bottom:6px;background:#f8fafc;border-radius:6px;display:flex;justify-content:space-between;align-items:center;">' +
      '<span><strong>Stop #' + (idx + 1) + ' (' + timeStr + '):</strong> ' + (pt.label || 'GPS Point') + '</span>' +
      '<a href="' + pinUrl + '" target="_blank" style="color:#059669;font-weight:700;font-size:12px;">Pin ↗</a></div>';
  }).join('');
}
