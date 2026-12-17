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
    <button id="navSales" class="nav-btn active" onclick="showTab('sales')">1. Field Duty, Live Map & Clients</button>
    <button id="navProducts" class="nav-btn" onclick="showTab('products')">2. Catalog & Schemes</button>
    <button id="navMfg" class="nav-btn hidden" onclick="showTab('mfg')">🏭 Manufacturing (VP/Super)</button>
    <button id="navAttendance" class="nav-btn hidden" onclick="showTab('attendance')">3. Team Attendance & Routes</button>
    <button id="navOps" class="nav-btn hidden" onclick="showTab('ops')">4. Billing & Logistics</button>
    <button id="navStock" class="nav-btn hidden" onclick="showTab('stock')">5. Batch & Expiry Stock</button>
    <button id="navHr" class="nav-btn hidden" onclick="showTab('hr')">6. HR, Salary & TA/DA</button>
    <button id="navReports" class="nav-btn hidden" onclick="showTab('reports')">7. Beat, Targets & AI</button>
    <button id="navTeam" class="nav-btn hidden" onclick="showTab('team')">8. Staff 360° & Promotions</button>
    <button id="navAlerts" class="nav-btn" onclick="showTab('alerts')">🔔 Broadcasts</button>
    <button id="navProfile" class="nav-btn" onclick="showTab('profile')">My Profile</button>
  </div>

  <div class="container">
    <div id="globalAlert" class="alert hidden"></div>

    <div id="tabSales">
      <div id="dutyBanner" class="duty-banner">
        <div>
          <strong style="font-size:15px;color:#064e3b;">Daily Field Duty, Beat Plan & GPS + Selfie</strong>
          <div id="todayBeatHighlight" style="font-size:12.5px;font-weight:800;color:#065f46;margin-top:3px;">Loading today's beat...</div>
          <div id="dutyStatusText" style="font-size:12px;color:#047857;margin-top:2px;">Checking punch-in status...</div>
          <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <label style="font-size:12px;font-weight:700;background:#fff;padding:5px 10px;border-radius:8px;border:1px solid #10b981;cursor:pointer;">
              📷 Take Selfie / Store Photo <input type="file" accept="image/*" capture="user" onchange="handleFieldSelfieCapture(event)" style="display:none;" />
            </label>
            <img id="dutySelfiePreview" class="hidden" style="width:38px;height:38px;object-fit:cover;border-radius:8px;border:1.5px solid #059669;" />
            <input id="visitStopNote" type="text" placeholder="Shop / Market note..." style="width:185px;padding:5px 9px;font-size:12px;" />
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button id="btnPunchIn" onclick="punchInDuty()" class="btn-punch-in">▶ Start Duty (GPS + Selfie)</button>
          <button id="btnCheckpoint" onclick="recordCheckpoint('Market Visit Stop')" class="btn-checkpoint hidden">📍 Geo-Tag Visit + Selfie</button>
          <button id="btnPunchOut" onclick="punchOutDuty()" class="btn-punch-out hidden">■ End Duty</button>
        </div>
      </div>

      <div class="card" id="liveRoadmapCard">
        <div class="card-header">
          <h2 id="liveMapHeading">Real Interactive GPS Map — Team & Client Locations</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <select id="mapStaffSelector" onchange="loadMyLiveRoadmap(this.value)" style="width:185px;padding:6px 10px;">
              <option value="">My Live Route + Clients</option>
            </select>
            <button class="btn-refresh" onclick="plotAllClientsOnRealMap()">📍 Show All Clients on Map</button>
            <a id="fullRouteMapLink" href="#" target="_blank" class="btn-refresh hidden" style="text-decoration:none;">Google Maps Directions ↗</a>
            <button class="btn-refresh" onclick="loadMyLiveRoadmap()">↻ Refresh Map</button>
          </div>
        </div>
        <div id="realInteractiveMap"></div>
        <div id="liveRoadmapTimeline" style="font-size:13px;color:#334155;">Loading live street map, GPS stops, and geo-tagged retailers...</div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2>Today's Beat Client Visit Checklist (Good / Repeat Order / No Order / Bad)</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <select id="beatChecklistDayFilter" onchange="renderDailyBeatVisitChecklist()" style="width:145px;padding:6px 10px;">
              <option value="today">Today's Beat</option>
              <option value="all">All Beats</option>
              <option value="Monday">Monday</option><option value="Tuesday">Tuesday</option>
              <option value="Wednesday">Wednesday</option><option value="Thursday">Thursday</option>
              <option value="Friday">Friday</option><option value="Saturday">Saturday</option>
            </select>
            <button class="btn-refresh" onclick="renderDailyBeatVisitChecklist()">↻ Refresh</button>
          </div>
        </div>
        <div style="overflow-x:auto;">
          <table>
            <thead><tr><th>Client Outlet & Beat</th><th>Last Visit</th><th>Visit Outcome</th><th>Action</th></tr></thead>
            <tbody id="dailyBeatChecklistTable"><tr><td colspan="4">Loading beat outlets...</td></tr></tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2>Client Directory & Beat Switcher <small id="clientTableHeaderNote" style="color:#059669;"></small></h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input id="clientSearchInput" type="text" placeholder="Search shop, beat, phone..." oninput="renderFilteredParties()" style="width:165px;padding:6px 10px;" />
            <select id="clientFilterType" onchange="renderFilteredParties()" style="width:140px;padding:6px 10px;">
              <option value="all">All Categories</option><option value="retail">Retail Store</option>
              <option value="depot_store">Depot Store</option><option value="wholesale">Wholesaler</option><option value="distributor">Distributor</option>
            </select>
            <select id="clientBeatFilter" onchange="renderFilteredParties()" style="width:135px;padding:6px 10px;">
              <option value="all">All Beat Days</option><option value="Monday">Monday</option>
              <option value="Tuesday">Tuesday</option><option value="Wednesday">Wednesday</option>
              <option value="Thursday">Thursday</option><option value="Friday">Friday</option><option value="Saturday">Saturday</option>
            </select>
            <select id="clientOutcomeFilter" onchange="renderFilteredParties()" style="width:140px;padding:6px 10px;">
              <option value="all">All Outcomes</option><option value="Good">🟢 Good</option>
              <option value="Repeat Order">🔁 Repeat Order</option><option value="No Order">⚪ No Order</option>
              <option value="Bad">🔴 Bad</option><option value="Not Visited">Not Visited</option>
            </select>
            <button id="btnAdminExportClients" class="btn-refresh hidden" onclick="exportClientsCsvAdminOnly()">⬇ CSV</button>
            <button class="btn-refresh" onclick="loadParties()">↻</button>
          </div>
        </div>
        <div style="overflow-x:auto;">
          <table>
            <thead><tr><th>Shop, Visit Tag & Beat</th><th>Owner & Phone</th><th>Address & Beat Area</th><th>GST / FSSAI</th><th>Rep</th><th>Action</th></tr></thead>
            <tbody id="partiesTable"></tbody>
          </table>
        </div>
      </div>

      <div class="grid-2">
        <div class="card" id="partyFormCard">
          <h2>Add New Client / Partner (With Beat Plan)</h2>
          <form onsubmit="saveParty(event)">
            <div class="row-2">
              <div class="field"><label>Category</label><select id="pBizType" onchange="toggleWholesaleFields()"><option value="retail">Retail Store / Chemist</option><option value="depot_store">Depot Store</option><option value="wholesale">Wholesaler</option><option value="distributor">Distributor / Stockist</option></select></div>
              <div class="field"><label>Working With Partner</label><select id="pDistributor"><option value="">-- Select Partner --</option></select></div>
            </div>
            <div class="row-2">
              <div class="field"><label>Assigned Beat Day *</label><select id="pBeatDay"><option value="Monday">Monday Beat</option><option value="Tuesday">Tuesday Beat</option><option value="Wednesday">Wednesday Beat</option><option value="Thursday">Thursday Beat</option><option value="Friday">Friday Beat</option><option value="Saturday">Saturday Beat</option></select></div>
              <div class="field"><label>Beat Area / Route Name</label><input id="pBeatArea" type="text" placeholder="e.g. Hill Cart Road / Sevoke" /></div>
            </div>
            <div class="row-2"><div class="field"><label>Shop / Firm Name *</label><input id="pShopName" type="text" required /></div><div class="field"><label>Owner Name *</label><input id="pOwnerName" type="text" required /></div></div>
            <div class="row-2"><div class="field"><label>Mobile *</label><input id="pPhone" type="text" required /></div><div class="field"><label>Market / Address *</label><input id="pAddress" type="text" required /></div></div>
            <div class="row-2"><div class="field"><label>GST Number</label><input id="pGst" type="text" /></div><div class="field"><label>FSSAI License</label><input id="pFssai" type="text" /></div></div>
            <div id="wholesaleKybBox" class="kyb-box hidden">
              <h4>Wholesaler / Distributor KYB</h4>
              <div class="row-2"><div class="field"><label>Existing Companies</label><input id="kCompanies" type="text" /></div><div class="field"><label>Warehouse Size</label><input id="kWarehouse" type="text" /></div></div>
              <div class="row-2"><div class="field"><label>Turnover</label><input id="kTurnover" type="text" /></div><div class="field"><label>Trade License</label><input id="kTradeLic" type="text" /></div></div>
              <div class="row-2"><div class="field"><label>Credit Limit (₹)</label><input id="kCredit" type="number" /></div><div class="field"><label>Discount (%)</label><input id="kDiscount" type="number" step="0.1" /></div></div>
              <div class="row-2"><div class="field"><label>Payment Terms</label><input id="kPayment" type="text" /></div><div class="field"><label>Transport</label><input id="kTransport" type="text" /></div></div>
              <div class="field"><label>Bank Details</label><input id="kBank" type="text" /></div>
            </div>
            <div class="field"><label>Remarks</label><input id="pRemarks" type="text" /></div>
            <button type="submit" id="savePartyBtn" class="btn-primary">Save Client on Beat & Map</button>
          </form>
        </div>

        <div class="card" id="orderFormCard">
          <h2>Make Order / Distributor Proforma Bill</h2>
          <form onsubmit="submitOrder(event)">
            <div class="row-2">
              <div class="field"><label>Active Client</label><select id="oParty" required onchange="updateOrderRate()"></select></div>
              <div class="field"><label>GST Supply Type</label><select id="oSupplyType"><option value="intra_state">Intra-State (CGST+SGST)</option><option value="inter_state">Inter-State (IGST)</option></select></div>
            </div>
            <div id="oDistBillingBox" class="kyb-box" style="margin-bottom:10px;">
              <h4>Distributor Proforma Header (Default: Paired Distributor)</h4>
              <div class="row-2"><div class="field"><label>Distributor Firm Name</label><input id="oDistIssuerName" type="text" /></div><div class="field"><label>Distributor GSTIN</label><input id="oDistIssuerGst" type="text" /></div></div>
              <div class="field"><label>Distributor Address</label><input id="oDistIssuerAddr" type="text" /></div>
            </div>
            <div class="row-2"><div class="field"><label>Product</label><select id="oProduct" onchange="updateOrderRate()"></select></div><div class="field"><label>Quantity</label><input id="oQty" type="number" min="1" value="1" onchange="updateOrderRate()" /></div></div>
            <div class="row-2"><div class="field"><label>Discount (%)</label><input id="oDiscountPct" type="number" step="0.1" min="0" max="100" value="0" oninput="renderOrderCart()" /></div><div class="field"><label>Scheme / Bonus</label><input id="oScheme" type="text" /></div></div>
            <div id="orderRoutingPreview" class="alert" style="font-size:12px;">Select client & product.</div>
            <button type="button" onclick="addItemToOrderCart()" class="btn-checkpoint" style="width:100%;margin-bottom:10px;">+ Add Item to Cart</button>
            <div style="overflow-x:auto;margin-bottom:10px;border:1px solid #cbd5e1;border-radius:8px;">
              <table><thead><tr><th>Product</th><th>Qty</th><th>Subtotal</th><th>Del</th></tr></thead><tbody id="orderCartTable"></tbody><tfoot><tr><th colspan="2">Grand Total</th><th colspan="2" id="orderCartGrandTotal">₹0.00</th></tr></tfoot></table>
            </div>
            <div class="row-2"><div class="field"><label>Hand Slip No.</label><input id="oHandBill" type="text" /></div><div class="field"><label>Notes</label><input id="oNotes" type="text" /></div></div>
            <button type="submit" class="btn-primary">Confirm Order / Generate Proforma</button>
          </form>
          <div class="card-header" style="margin-top:18px;">
            <h2>Recent Orders & Bills</h2>
            <input type="text" placeholder="Filter orders/bills..." oninput="filterHtmlTable('ordersTable', this.value)" style="width:165px;padding:5px 9px;" />
          </div>
          <div style="overflow-x:auto;">
            <table><thead><tr><th>Order</th><th>Client & Scheme</th><th>Template / Bill</th><th>Total</th><th>Action</th></tr></thead><tbody id="ordersTable"></tbody></table>
          </div>
        </div>
      </div>
    </div>

    <div id="tabProducts" class="hidden"></div>
    <div id="tabMfg" class="grid-2 hidden"></div>
    <div id="tabAttendance" class="hidden"></div>
    <div id="tabOps" class="hidden"></div>
    <div id="tabStock" class="grid-2 hidden"></div>
    <div id="tabHr" class="hidden"></div>
    <div id="tabReports" class="hidden"></div>
    <div id="tabTeam" class="hidden"></div>
    <div id="tabAlerts" class="grid-2 hidden"></div>
    <div id="tabProfile" class="card hidden"></div>
  </div>
  <div id="modalsRoot"></div>
`;
