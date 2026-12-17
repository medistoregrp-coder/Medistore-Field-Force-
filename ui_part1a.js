document.getElementById('appRoot').innerHTML = `
  <div id="flashBroadcastBar" class="flash-banner hidden">
    <span id="flashBroadcastText">📢 Announcement</span>
    <button onclick="document.getElementById('flashBroadcastBar').classList.add('hidden')" style="background:rgba(255,255,255,0.2);border:none;color:#fff;padding:3px 8px;border-radius:6px;cursor:pointer;font-weight:700;">✕</button>
  </div>

  <div class="topbar">
    <div class="brand">
      <div id="topAvatar" class="avatar-top">M</div>
      <div><h1>Medistore Field Force</h1><p id="welcomeText">Loading workspace...</p></div>
    </div>
    <div class="user-bar">
      <button onclick="showTab('alerts')" class="btn-refresh" style="background:#065f46;color:#fff;border-color:#34d399;">🔔 Alerts (<span id="notifCountBadge">0</span>)</button>
      <span id="roleBadge" class="role-pill">...</span>
      <button onclick="logout()" class="btn-logout">Sign Out</button>
    </div>
  </div>

  <div class="nav">
    <button id="navSales" class="nav-btn active" onclick="showTab('sales')">1. Field Duty, Beat Visits & Clients</button>
    <button id="navProducts" class="nav-btn" onclick="showTab('products')">2. Product Catalog & Schemes</button>
    <button id="navMfg" class="nav-btn hidden" onclick="showTab('mfg')">🏭 Manufacturing Master (VP/Super)</button>
    <button id="navAttendance" class="nav-btn hidden" onclick="showTab('attendance')">3. Team Attendance & Routes</button>
    <button id="navOps" class="nav-btn hidden" onclick="showTab('ops')">4. Medistore GST Billing & Logistics</button>
    <button id="navStock" class="nav-btn hidden" onclick="showTab('stock')">5. Batch & Expiry Stock (FEFO)</button>
    <button id="navHr" class="nav-btn hidden" onclick="showTab('hr')">6. HR Leave, Salary & TA/DA</button>
    <button id="navReports" class="nav-btn hidden" onclick="showTab('reports')">7. Beat Plan, Targets & AI Manager</button>
    <button id="navTeam" class="nav-btn hidden" onclick="showTab('team')">8. Staff 360°, Promotions & IDs</button>
    <button id="navAlerts" class="nav-btn" onclick="showTab('alerts')">🔔 Broadcasts</button>
    <button id="navProfile" class="nav-btn" onclick="showTab('profile')">My Profile</button>
  </div>

  <div class="container">
    <div id="globalAlert" class="alert hidden"></div>

    <div id="tabSales">
      <div id="dutyBanner" class="duty-banner">
        <div>
          <strong style="font-size:15px;color:#064e3b;">Daily Field Duty, Beat Plan & GPS + Selfie Verification</strong>
          <div id="todayBeatHighlight" style="font-size:12.5px;font-weight:800;color:#065f46;margin-top:3px;">Loading today's scheduled beat...</div>
          <div id="dutyStatusText" style="font-size:12px;color:#047857;margin-top:2px;">Checking today's punch-in status...</div>
          <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <label style="font-size:12px;font-weight:700;background:#fff;padding:5px 10px;border-radius:8px;border:1px solid #10b981;cursor:pointer;">
              📷 Capture Selfie / Store Photo <input type="file" accept="image/*" capture="user" onchange="handleFieldSelfieCapture(event)" style="display:none;" />
            </label>
            <input id="visitStopNote" type="text" placeholder="Shop / Market visit note..." style="width:200px;padding:5px 9px;font-size:12px;" />
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button id="btnPunchIn" onclick="punchInDuty()" class="btn-punch-in">▶ Start Duty (GPS + Selfie)</button>
          <button id="btnCheckpoint" onclick="recordCheckpoint('Market Visit Stop')" class="btn-checkpoint hidden">📍 Geo-Tag Visit + Selfie</button>
          <button id="btnPunchOut" onclick="punchOutDuty()" class="btn-punch-out hidden">■ End Duty (Punch Out)</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2>Today's Beat Client Visit Checklist (Mark Good, Repeat Order, No Order or Bad)</h2>
          <button class="btn-refresh" onclick="renderDailyBeatVisitChecklist()">↻ Refresh Beat List</button>
        </div>
        <div style="overflow-x:auto;">
          <table>
            <thead><tr><th>Client Outlet & Category</th><th>Last Visit Status</th><th>Visit Outcome</th><th>Action</th></tr></thead>
            <tbody id="dailyBeatChecklistTable"><tr><td colspan="4">Loading beat outlets...</td></tr></tbody>
          </table>
        </div>
      </div>

      <div class="card" id="liveRoadmapCard">
        <div class="card-header">
          <h2>Live GPS Map & Today's Route Roadmap</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a id="fullRouteMapLink" href="#" target="_blank" class="btn-refresh hidden" style="text-decoration:none;">Open Full Route on Google Maps ↗</a>
            <button class="btn-refresh" onclick="loadMyLiveRoadmap()">↻ Refresh Live Map</button>
          </div>
        </div>
        <iframe id="liveGpsIframe" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
        <div id="liveRoadmapTimeline" style="font-size:13px;color:#334155;">Punch in to plot your live GPS route on the map...</div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2>Client Directory (Filter by Category & Visit Outcome) <small id="clientTableHeaderNote" style="color:#059669;"></small></h2>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <input id="clientSearchInput" type="text" placeholder="Search shop, owner, phone..." oninput="renderFilteredParties()" style="width:180px;padding:6px 10px;" />
            <select id="clientFilterType" onchange="renderFilteredParties()" style="width:155px;padding:6px 10px;">
              <option value="all">All Categories</option><option value="retail">Retail Store</option>
              <option value="depot_store">Depot Store</option><option value="wholesale">Wholesaler</option><option value="distributor">Distributor</option>
            </select>
            <select id="clientOutcomeFilter" onchange="renderFilteredParties()" style="width:155px;padding:6px 10px;">
              <option value="all">All Visit Outcomes</option><option value="Good">🟢 Good Visit</option>
              <option value="Repeat Order">🔁 Repeat Order</option><option value="No Order">⚪ No Order</option>
              <option value="Bad">🔴 Bad / Complaint</option><option value="Not Visited">Not Visited Yet</option>
            </select>
            <button id="btnAdminExportClients" class="btn-refresh hidden" onclick="exportClientsCsvAdminOnly()">⬇ Export CSV</button>
            <button class="btn-refresh" onclick="loadParties()">↻ Refresh</button>
          </div>
        </div>
        <div style="overflow-x:auto;">
          <table>
            <thead><tr><th>Shop / Firm & Visit Tag</th><th>Owner & Phone</th><th>Market / Address</th><th>GST / FSSAI</th><th>Owner Rep</th><th>Action</th></tr></thead>
            <tbody id="partiesTable"><tr><td colspan="6">Loading clients...</td></tr></tbody>
          </table>
        </div>
      </div>

      <div id="salesFormsSlot"></div>
    </div>
    <div id="dashboardTabsPart2"></div>
  </div>
`;
