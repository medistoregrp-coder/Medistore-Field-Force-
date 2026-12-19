(function initStandaloneRoadmapModule() {
  const navBar = document.getElementById('mainNavBar');
  const container = document.querySelector('.container');
  if (!navBar || !container || document.getElementById('navRoadmap')) return;

  const btn = document.createElement('button');
  btn.id = 'navRoadmap';
  btn.className = 'nav-btn';
  btn.textContent = '🛣️ Full-Day Road Map';
  btn.onclick = () => showFullDayRoadmapTab();
  navBar.insertBefore(btn, navBar.children[1] || null);

  const tab = document.createElement('div');
  tab.id = 'tabRoadmap';
  tab.className = 'hidden';
  tab.innerHTML =
    '<div class="card">' +
      '<div class="card-header">' +
        '<h2>Full-Day Travel Road Map (Anti-Drift Distance & Fraud Audit)</h2>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">' +
          '<select id="rmStaffSelect" onchange="loadFullDayRoadMap()" style="width:200px;padding:6px 10px;"></select>' +
          '<input id="rmDateInput" type="date" onchange="loadFullDayRoadMap()" style="width:150px;padding:6px 10px;" />' +
          '<button type="button" id="rmGoogleRouteBtn" class="btn-punch-in hidden" style="font-size:12px;padding:7px 12px;">Open Full Road Route in Google Maps ↗</button>' +
          '<button type="button" class="btn-refresh" onclick="loadFullDayRoadMap()">Refresh Trail</button>' +
        '</div>' +
      '</div>' +
      '<div id="rmFraudBanner" class="alert error hidden"></div>' +
      '<div id="rmSummaryMetrics" class="meta-grid" style="margin-bottom:12px;"></div>' +
      '<div id="rmVisualMapBox" style="margin-bottom:14px;"></div>' +
      '<h3 style="font-size:14px;color:#064e3b;margin-bottom:8px;">Chronological Travel Timeline (Start to Finish)</h3>' +
      '<div id="rmTimelineList" style="font-size:13px;color:#334155;">Select a staff member and date to view their full-day road map.</div>' +
    '</div>';

  container.appendChild(tab);
})();

function showFullDayRoadmapTab() {
  if (currentProfile && currentProfile.role === 'hr') {
    notify('HR role does not have GPS route tracking access.', true);
    return;
  }
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.container > div[id^="tab"]').forEach(d => d.classList.add('hidden'));
  document.getElementById('navRoadmap')?.classList.add('active');
  document.getElementById('tabRoadmap')?.classList.remove('hidden');

  const dateEl = document.getElementById('rmDateInput');
  if (dateEl && !dateEl.value) dateEl.value = new Date().toISOString().split('T')[0];

  const staffSel = document.getElementById('rmStaffSelect');
  if (staffSel && typeof visibleProfiles !== 'undefined') {
    const prevVal = staffSel.value || currentProfile.id;
    staffSel.innerHTML =
      '<option value="' + currentProfile.id + '">My Full-Day Road Map (' + currentProfile.full_name + ')</option>' +
      visibleProfiles.filter(u => u.id !== currentProfile.id && u.role !== 'hr').map(u =>
        '<option value="' + u.id + '">' + u.full_name + ' (' + (ROLE_META[u.role]?.label || u.role) + ')</option>'
      ).join('');
    staffSel.value = prevVal;
  }
  loadFullDayRoadMap();
}

function calcHaversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

async function loadFullDayRoadMap() {
  if (!currentProfile || currentProfile.role === 'hr') return;
  const uid = document.getElementById('rmStaffSelect')?.value || currentProfile.id;
  const targetDate = document.getElementById('rmDateInput')?.value || new Date().toISOString().split('T')[0];

  const summaryBox = document.getElementById('rmSummaryMetrics');
  const mapBox = document.getElementById('rmVisualMapBox');
  const listBox = document.getElementById('rmTimelineList');
  const fraudBox = document.getElementById('rmFraudBanner');
  const gBtn = document.getElementById('rmGoogleRouteBtn');

  fraudBox?.classList.add('hidden');
  listBox.innerHTML = 'Loading fresh travel data...';

  const { data: shifts } = await sb.from('attendance_shifts')
    .select('*')
    .eq('user_id', uid)
    .eq('shift_date', targetDate)
    .order('punch_in_at', { ascending: true });

  if (!shifts || shifts.length === 0) {
    summaryBox.innerHTML = '';
    mapBox.innerHTML = '';
    gBtn?.classList.add('hidden');
    listBox.innerHTML = '<div class="alert">No duty punch-in or road trail recorded on <strong>' + targetDate + '</strong>.</div>';
    return;
  }

  const { data: crumbs } = await sb.from('route_breadcrumbs')
    .select('*')
    .in('shift_id', shifts.map(s => s.id))
    .order('recorded_at', { ascending: true });

  let rawTrail = (crumbs || []).filter(c => c.lat && c.lng).map(c => ({
    lat: Number(c.lat),
    lng: Number(c.lng),
    time: c.recorded_at,
    label: c.label || 'Market Checkpoint',
    selfie: c.selfie_url || null,
    fraud: c.fraud_flag || null
  }));

  const firstShift = shifts[0];
  const lastShift = shifts[shifts.length - 1];

  if (rawTrail.length === 0 && firstShift.punch_in_lat && firstShift.punch_in_lng) {
    rawTrail.push({
      lat: Number(firstShift.punch_in_lat),
      lng: Number(firstShift.punch_in_lng),
      time: firstShift.punch_in_at,
      label: 'Duty Start (Punch-In)',
      selfie: firstShift.punch_in_selfie || null,
      fraud: null
    });
  }
  if (lastShift.punch_out_at && lastShift.punch_out_lat && lastShift.punch_out_lng) {
    const alreadyHasEnd = rawTrail.some(t => t.label.toLowerCase().includes('punch-out'));
    if (!alreadyHasEnd) {
      rawTrail.push({
        lat: Number(lastShift.punch_out_lat),
        lng: Number(lastShift.punch_out_lng),
        time: lastShift.punch_out_at,
        label: 'Duty End (Punch-Out)',
        selfie: lastShift.punch_out_selfie || null,
        fraud: null
      });
    }
  }

  if (rawTrail.length === 0) {
    summaryBox.innerHTML = '';
    mapBox.innerHTML = '';
    gBtn?.classList.add('hidden');
    listBox.innerHTML = '<div class="alert">Duty was punched in without GPS coordinates on this date.</div>';
    return;
  }

  // Filter out stationary indoor GPS jitter (< 0.08 km = 80 meters) & flag impossible speed (> 140 km/h)
  const cleanTrail = [rawTrail[0]];
  let validRoadKm = 0;
  let fraudWarnings = [];
  if (rawTrail[0].fraud) fraudWarnings.push(rawTrail[0].fraud);

  for (let i = 1; i < rawTrail.length; i++) {
    const prev = cleanTrail[cleanTrail.length - 1];
    const curr = rawTrail[i];
    const segKm = calcHaversineKm(prev.lat, prev.lng, curr.lat, curr.lng);
    const hrs = Math.max(0.001, (new Date(curr.time) - new Date(prev.time)) / 3600000);
    const speedKmh = segKm / hrs;

    if (curr.fraud) fraudWarnings.push(curr.fraud);
    if (segKm > 15 && speedKmh > 140) {
      fraudWarnings.push('IMPOSSIBLE TRAVEL: Jumped ' + segKm.toFixed(1) + ' km in ' + Math.round(hrs * 60) + ' mins (' + Math.round(speedKmh) + ' km/h — Proxy Login Suspected)');
      cleanTrail.push(curr);
      continue;
    }

    // Only count movement >= 80 meters (0.08 km) so stationary phone = 0.0 km!
    if (segKm >= 0.08 || i === rawTrail.length - 1) {
      if (segKm >= 0.08) validRoadKm += segKm;
      cleanTrail.push(curr);
    }
  }

  if (fraudWarnings.length > 0 && fraudBox) {
    fraudBox.textContent = '⚠️ SECURITY ALERT: ' + fraudWarnings[0];
    fraudBox.classList.remove('hidden');
  }

  const startTimeStr = new Date(cleanTrail[0].time).toLocaleTimeString('en-IN', { timeStyle: 'short' });
  const endTimeStr = new Date(cleanTrail[cleanTrail.length - 1].time).toLocaleTimeString('en-IN', { timeStyle: 'short' });
  const totalMins = Math.max(0, Math.round((new Date(cleanTrail[cleanTrail.length - 1].time) - new Date(cleanTrail[0].time)) / 60000));
  const hrsStr = Math.floor(totalMins / 60) + 'h ' + (totalMins % 60) + 'm';
  const staffObj = (visibleProfiles || []).find(u => u.id === uid);
  const devStatus = staffObj?.bound_device_id ? '🔒 Bound (' + (staffObj.bound_device_info || '1 Phone') + ')' : 'Unbound';

  summaryBox.innerHTML =
    '<div class="meta-item"><small>Started At (Origin)</small><span>' + startTimeStr + '</span></div>' +
    '<div class="meta-item"><small>Latest / End Time</small><span>' + endTimeStr + ' (' + hrsStr + ')</span></div>' +
    '<div class="meta-item"><small>Verified Travel Distance</small><span>' + validRoadKm.toFixed(1) + ' km ' + (validRoadKm === 0 ? '(Stationary)' : '') + '</span></div>' +
    '<div class="meta-item"><small>Mobile Hardware Lock</small><span>' + devStatus + '</span></div>';

  if (gBtn) {
    gBtn.classList.remove('hidden');
    gBtn.onclick = () => openExternalMapRoute(cleanTrail);
  }

  const latest = cleanTrail[cleanTrail.length - 1];
  const delta = 0.015;
  const bbox = (latest.lng - delta).toFixed(5) + '%2C' + (latest.lat - delta).toFixed(5) + '%2C' + (latest.lng + delta).toFixed(5) + '%2C' + (latest.lat + delta).toFixed(5);
  const embedSrc = ['https://www.openstreetmap', '.org/export/embed.html?bbox=', bbox, '&layer=mapnik&marker=', latest.lat.toFixed(5), '%2C', latest.lng.toFixed(5)].join('');
  mapBox.innerHTML = '<iframe src="' + embedSrc + '" style="width:100%;height:320px;border:2px solid #0284c7;border-radius:12px;background:#e2e8f0;" loading="lazy"></iframe>';

  listBox.innerHTML = cleanTrail.map((pt, idx) => {
    const isStart = idx === 0;
    const isEnd = idx === cleanTrail.length - 1 && cleanTrail.length > 1;
    const badgeColor = isStart ? '#059669' : (isEnd ? '#dc2626' : '#2563eb');
    const stepTag = isStart ? 'START' : (isEnd ? 'LATEST / END' : 'STOP #' + (idx + 1));

    let legInfo = '';
    if (idx > 0) {
      const prev = cleanTrail[idx - 1];
      const legMins = Math.max(0, Math.round((new Date(pt.time) - new Date(prev.time)) / 60000));
      const rawLegKm = calcHaversineKm(prev.lat, prev.lng, pt.lat, pt.lng);
      const legKm = rawLegKm < 0.08 ? '0.0' : rawLegKm.toFixed(1);
      legInfo = '<div style="font-size:11.5px;color:#64748b;margin:2px 0 6px 14px;">↓ ' +
        (legKm === '0.0' ? 'Stationary at same location (' + legMins + ' mins)' : 'Moved <strong>' + legKm + ' km</strong> in <strong>' + legMins + ' mins</strong>') + '</div>';
    }

    const selfieBtn = pt.selfie ? ' <button type="button" class="btn-sm btn-view" onclick="openDataUrlInNewTab(\'' + pt.selfie + '\', \'Checkpoint Selfie\')">Selfie</button>' : '';

    return legInfo +
      '<div style="padding:9px 12px;border-left:4px solid ' + badgeColor + ';background:#f8fafc;border-radius:8px;margin-bottom:4px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
        '<div><span style="background:' + badgeColor + ';color:#fff;padding:2px 7px;border-radius:6px;font-size:11px;font-weight:800;margin-right:6px;">' + stepTag + '</span>' +
        '<strong>' + new Date(pt.time).toLocaleTimeString('en-IN', { timeStyle: 'short' }) + '</strong> — ' + pt.label +
        '<br><small style="color:#475569;">GPS: ' + pt.lat.toFixed(5) + ', ' + pt.lng.toFixed(5) + '</small></div>' +
        '<div><button type="button" class="btn-sm btn-view" onclick="openExternalMapPin(' + pt.lat + ',' + pt.lng + ')">Pin on Google Maps ↗</button>' + selfieBtn + '</div>' +
      '</div>';
  }).join('');
}
