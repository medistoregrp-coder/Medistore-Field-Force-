(function buildModularShell() {
  const root = document.getElementById('appRoot');
  if (!root) return;

  root.innerHTML =
    '<div id="flashBroadcastBar" class="flash-banner hidden"><span id="flashBroadcastText">Announcement</span>' +
    '<button type="button" onclick="dismissFlashBanner()" style="background:rgba(255,255,255,0.2);border:none;color:#fff;padding:3px 8px;border-radius:6px;cursor:pointer;font-weight:700;">×</button></div>' +

    '<div class="topbar"><div class="brand"><div id="topAvatar" class="avatar-top">M</div>' +
    '<div><h1>Medistore Field Force</h1><p id="welcomeText">Loading workspace...</p></div></div>' +
    '<div class="user-bar"><button onclick="showTab(\'alerts\')" class="btn-refresh" style="background:#065f46;color:#fff;border-color:#34d399;">Alerts (<span id="notifCountBadge">0</span>)</button>' +
    '<span id="roleBadge" class="role-pill">...</span><button onclick="logout()" class="btn-logout">Sign Out</button></div></div>' +

    '<div class="nav" id="mainNavBar">' +
      '<button id="navDuty" class="nav-btn active" onclick="showTab(\'duty\')">1. Duty & Live GPS Map</button>' +
      '<button id="navOrders" class="nav-btn" onclick="showTab(\'orders\')">2. Orders & Distributor Bill</button>' +
      '<button id="navClients" class="nav-btn" onclick="showTab(\'clients\')">3. Clients & Visits</button>' +
      '<button id="navBeat" class="nav-btn" onclick="showTab(\'beat\')">4. Beat & Targets</button>' +
      '<button id="navAi" class="nav-btn" onclick="showTab(\'ai\')">5. AI Insights</button>' +
      '<button id="navProducts" class="nav-btn" onclick="showTab(\'products\')">6. Catalog</button>' +
      '<button id="navAttendance" class="nav-btn hidden" onclick="showTab(\'attendance\')">7. Team Attendance</button>' +
      '<button id="navOps" class="nav-btn hidden" onclick="showTab(\'ops\')">8. Accounts & Logistics</button>' +
      '<button id="navStock" class="nav-btn hidden" onclick="showTab(\'stock\')">9. Stock</button>' +
      '<button id="navHr" class="nav-btn hidden" onclick="showTab(\'hr\')">10. HR & Payroll</button>' +
      '<button id="navTeam" class="nav-btn hidden" onclick="showTab(\'team\')">11. Team 360°</button>' +
      '<button id="navMfg" class="nav-btn hidden" onclick="showTab(\'mfg\')">12. Manufacturing</button>' +
      '<button id="navAlerts" class="nav-btn" onclick="showTab(\'alerts\')">Broadcasts</button>' +
      '<button id="navProfile" class="nav-btn" onclick="showTab(\'profile\')">Profile</button>' +
      '<button id="navSettings" class="nav-btn hidden" onclick="showTab(\'settings\')">⚙️ Settings & Access</button>' +
    '</div>' +

    '<div class="container">' +
      '<div id="globalAlert" class="alert hidden"></div>' +
      '<div id="tabDuty"></div>' +
      '<div id="tabOrders" class="hidden"></div>' +
      '<div id="tabClients" class="hidden"></div>' +
      '<div id="tabBeat" class="hidden"></div>' +
      '<div id="tabAi" class="hidden"></div>' +
      '<div id="tabProducts" class="hidden"></div>' +
      '<div id="tabAttendance" class="hidden"></div>' +
      '<div id="tabOps" class="hidden"></div>' +
      '<div id="tabStock" class="grid-2 hidden"></div>' +
      '<div id="tabHr" class="hidden"></div>' +
      '<div id="tabTeam" class="hidden"></div>' +
      '<div id="tabMfg" class="grid-2 hidden"></div>' +
      '<div id="tabAlerts" class="grid-2 hidden"></div>' +
      '<div id="tabProfile" class="card hidden"></div>' +
      '<div id="tabSettings" class="hidden"></div>' +
    '</div><div id="modalsRoot"></div>';

  // MODULE 1: DUTY & EMBEDDED OPENSTREETMAP LIVE VIEW (NEVER BLOCKED, NO EXTERNAL JS NEEDED)
  document.getElementById('tabDuty').innerHTML =
    '<div id="dutyBanner" class="duty-banner"><div><strong style="font-size:15px;color:#064e3b;">Daily Field Duty & GPS + Selfie</strong>' +
    '<div id="todayBeatHighlight" style="font-size:12.5px;font-weight:800;color:#065f46;margin-top:3px;">Checking beat...</div>' +
    '<div id="dutyStatusText" style="font-size:12px;color:#047857;margin-top:2px;">Checking punch-in status...</div>' +
    '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;">' +
    '<label style="font-size:12px;font-weight:700;background:#fff;padding:5px 10px;border-radius:8px;border:1px solid #10b981;cursor:pointer;">Capture Selfie <input type="file" accept="image/*" capture="user" onchange="handleFieldSelfieCapture(event)" style="display:none;" /></label>' +
    '<img id="dutySelfiePreview" class="hidden" style="width:38px;height:38px;object-fit:cover;border-radius:8px;border:1.5px solid #059669;" />' +
    '<input id="visitStopNote" type="text" placeholder="Shop / Market note..." style="width:190px;padding:5px 9px;font-size:12px;" /></div></div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
    '<button id="btnPunchIn" onclick="punchInDuty()" class="btn-punch-in">Start Duty</button>' +
    '<button id="btnCheckpoint" onclick="recordCheckpoint(\'Market Visit Stop\')" class="btn-checkpoint hidden">Geo-Tag Stop</button>' +
    '<button id="btnPunchOut" onclick="punchOutDuty()" class="btn-punch-out hidden">End Duty</button></div></div>' +

    '<div class="card" id="liveRoadmapCard"><div class="card-header"><h2>Live Team GPS Map & Checkpoints</h2>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">' +
    '<select id="mapStaffSelector" onchange="loadMyLiveRoadmap(this.value)" style="width:210px;padding:6px 10px;"><option value="ALL_TEAM">All Active Team Locations</option></select>' +
    '<a id="fullRouteMapLink" href="#" target="_blank" rel="noopener noreferrer" class="btn-refresh hidden" style="text-decoration:none;">Open in Google Maps ↗</a>' +
    '<button class="btn-refresh" onclick="loadMyLiveRoadmap()">Refresh Map</button></div></div>' +
    '<iframe id="osmLiveMapFrame" style="width:100%;height:360px;border:2px solid #10b981;border-radius:12px;margin-bottom:12px;background:#e2e8f0;" loading="lazy"></iframe>' +
    '<div id="liveRoadmapTimeline" style="font-size:13px;color:#334155;">Loading team GPS checkpoints...</div></div>';

  // MODULE 2: ORDERS & DISTRIBUTOR LETTERHEAD BILLING
  document.getElementById('tabOrders').innerHTML =
    '<div class="grid-2"><div class="card" id="orderFormCard"><h2>Collect Order / Distributor Bill</h2><form onsubmit="submitOrder(event)">' +
    '<div class="row-2"><div class="field"><label>Select Client / Retailer *</label><select id="oParty" required onchange="updateOrderRate()"></select></div>' +
    '<div class="field"><label>GST Supply Type</label><select id="oSupplyType"><option value="intra_state">Intra-State (CGST + SGST)</option><option value="inter_state">Inter-State (IGST)</option></select></div></div>' +

    '<div id="oDistBillingBox" class="kyb-box" style="margin-bottom:10px;"><h4>Billing Distributor Letterhead (Auto-Assigned or Dummy)</h4>' +
    '<div class="field"><label>Select Billing Distributor</label><select id="oDistSelect" onchange="onSelectBillingDistributor()"></select></div>' +
    '<div id="oDistLetterheadPreview" style="font-size:12px;color:#065f46;background:#fff;padding:8px;border-radius:6px;border:1px solid #a7f3d0;"></div></div>' +

    '<div class="row-2"><div class="field"><label>Select Product *</label><select id="oProduct" onchange="updateOrderRate()"></select></div><div class="field"><label>Quantity *</label><input id="oQty" type="number" min="1" value="1" onchange="updateOrderRate()" /></div></div>' +
    '<div class="row-2"><div class="field"><label>Trade Discount (%)</label><input id="oDiscountPct" type="number" step="0.1" min="0" max="100" value="0" oninput="renderOrderCart()" /></div><div class="field"><label>Scheme / Offer</label><input id="oScheme" type="text" /></div></div>' +
    '<div id="orderRoutingPreview" class="alert" style="font-size:12px;">Select a client and product to preview rate & GST.</div>' +
    '<button type="button" onclick="addItemToOrderCart()" class="btn-checkpoint" style="width:100%;margin-bottom:10px;">+ Add Product to Order Cart</button>' +
    '<div style="overflow-x:auto;margin-bottom:10px;border:1px solid #cbd5e1;border-radius:8px;"><table><thead><tr><th>Product</th><th>Qty</th><th>Subtotal</th><th>Del</th></tr></thead><tbody id="orderCartTable"></tbody><tfoot><tr><th colspan="2">Grand Total</th><th colspan="2" id="orderCartGrandTotal">₹0.00</th></tr></tfoot></table></div>' +
    '<div class="row-2"><div class="field"><label>Hand Slip No.</label><input id="oHandBill" type="text" /></div><div class="field"><label>Order Notes</label><input id="oNotes" type="text" /></div></div>' +
    '<button type="submit" class="btn-primary">Confirm Order & Generate Bill</button></form></div>' +

    '<div class="card"><div class="card-header"><h2>Recent Orders & Distributor Bills</h2><input type="text" placeholder="Filter orders..." oninput="filterHtmlTable(\'ordersTable\', this.value)" style="width:165px;padding:5px 9px;" /></div>' +
    '<div style="overflow-x:auto;"><table><thead><tr><th>Order</th><th>Client & Scheme</th><th>Bill Letterhead</th><th>Total</th><th>Action</th></tr></thead><tbody id="ordersTable"></tbody></table></div></div></div>';

  // MODULE 3: CLIENTS & VISITS
  document.getElementById('tabClients').innerHTML =
    '<div class="card" style="background:#ecfdf5;border:1.5px solid #10b981;"><div class="card-header" style="margin-bottom:6px;"><h2>Upload Retail / Client List CSV (Team Upload Allowed)</h2>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
    '<label class="btn-punch-in" style="cursor:pointer;font-size:12px;padding:8px 14px;">↑ Choose & Upload CSV File <input type="file" accept=".csv" onchange="importBillsOrPartiesCsv(event)" style="display:none;" /></label>' +
    '<button type="button" class="btn-refresh" onclick="downloadClientCsvSample()">Sample CSV</button>' +
    '<button id="btnAdminExportClients" class="btn-refresh hidden" onclick="exportClientsCsvAdminOnly()">↓ Export Data (VP/Super)</button></div></div>' +
    '<div style="font-size:12px;color:#065f46;">CSV Columns: <strong>Category</strong>, <strong>Shop Name</strong>, <strong>Owner Name</strong>, <strong>Mobile</strong>, <strong>Address</strong>, <strong>Beat Day</strong>, <strong>Beat Area</strong>, <strong>GST</strong>, <strong>FSSAI</strong>.</div></div>' +

    '<div class="card"><div class="card-header"><h2>Today\'s Beat Visit Checklist</h2><div style="display:flex;gap:8px;"><select id="beatChecklistDayFilter" onchange="renderDailyBeatVisitChecklist()" style="width:140px;padding:6px 10px;"><option value="today">Today\'s Beat</option><option value="all">All Beats</option><option value="Monday">Monday</option><option value="Tuesday">Tuesday</option><option value="Wednesday">Wednesday</option><option value="Thursday">Thursday</option><option value="Friday">Friday</option><option value="Saturday">Saturday</option></select><button class="btn-refresh" onclick="renderDailyBeatVisitChecklist()">Refresh</button></div></div>' +
    '<div style="overflow-x:auto;"><table><thead><tr><th>Client Outlet</th><th>Last Visit</th><th>Outcome</th><th>Action</th></tr></thead><tbody id="dailyBeatChecklistTable"></tbody></table></div></div>' +

    '<div class="card"><div class="card-header"><h2>Client Directory <small id="clientTableHeaderNote" style="color:#059669;"></small></h2>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;"><input id="clientSearchInput" type="text" placeholder="Search shop, phone..." oninput="renderFilteredParties()" style="width:150px;padding:6px 10px;" />' +
    '<select id="clientFilterType" onchange="renderFilteredParties()" style="width:120px;padding:6px 10px;"><option value="all">All Types</option><option value="retail">Retail</option><option value="depot_store">Depot</option><option value="wholesale">Wholesaler</option><option value="distributor">Distributor</option></select>' +
    '<select id="clientBeatFilter" onchange="renderFilteredParties()" style="width:115px;padding:6px 10px;"><option value="all">All Days</option><option value="Monday">Monday</option><option value="Tuesday">Tuesday</option><option value="Wednesday">Wednesday</option><option value="Thursday">Thursday</option><option value="Friday">Friday</option><option value="Saturday">Saturday</option></select>' +
    '<button class="btn-refresh" onclick="loadParties()">Refresh</button></div></div>' +
    '<div style="overflow-x:auto;"><table><thead><tr><th>Shop & Beat</th><th>Owner & Phone</th><th>Address</th><th>GST/FSSAI</th><th>Rep</th><th>Action</th></tr></thead><tbody id="partiesTable"></tbody></table></div></div>' +

    '<div class="card" id="partyFormCard"><h2>Add Single Client / Partner</h2><form onsubmit="saveParty(event)">' +
    '<div class="row-2"><div class="field"><label>Category</label><select id="pBizType" onchange="toggleWholesaleFields()"><option value="retail">Retail Store</option><option value="depot_store">Depot Store</option><option value="wholesale">Wholesaler</option><option value="distributor">Distributor</option></select></div><div class="field"><label>Assigned Partner</label><select id="pDistributor"><option value="">-- Select Partner --</option></select></div></div>' +
    '<div class="row-2"><div class="field"><label>Beat Day</label><select id="pBeatDay"><option value="Monday">Monday</option><option value="Tuesday">Tuesday</option><option value="Wednesday">Wednesday</option><option value="Thursday">Thursday</option><option value="Friday">Friday</option><option value="Saturday">Saturday</option></select></div><div class="field"><label>Beat Area</label><input id="pBeatArea" type="text" /></div></div>' +
    '<div class="row-2"><div class="field"><label>Shop Name *</label><input id="pShopName" type="text" required /></div><div class="field"><label>Owner Name *</label><input id="pOwnerName" type="text" required /></div></div>' +
    '<div class="row-2"><div class="field"><label>Mobile *</label><input id="pPhone" type="text" required /></div><div class="field"><label>Address *</label><input id="pAddress" type="text" required /></div></div>' +
    '<div class="row-2"><div class="field"><label>GST</label><input id="pGst" type="text" /></div><div class="field"><label>FSSAI</label><input id="pFssai" type="text" /></div></div>' +
    '<div id="wholesaleKybBox" class="kyb-box hidden"><h4>Wholesaler / Distributor KYB</h4><div class="row-2"><div class="field"><label>Companies</label><input id="kCompanies" type="text" /></div><div class="field"><label>Warehouse</label><input id="kWarehouse" type="text" /></div></div><div class="row-2"><div class="field"><label>Turnover</label><input id="kTurnover" type="text" /></div><div class="field"><label>Trade Lic</label><input id="kTradeLic" type="text" /></div></div><div class="row-2"><div class="field"><label>Credit Limit</label><input id="kCredit" type="number" /></div><div class="field"><label>Discount %</label><input id="kDiscount" type="number" step="0.1" /></div></div><div class="row-2"><div class="field"><label>Payment Terms</label><input id="kPayment" type="text" /></div><div class="field"><label>Transport</label><input id="kTransport" type="text" /></div></div><div class="field"><label>Bank Details</label><input id="kBank" type="text" /></div></div>' +
    '<div class="field"><label>Remarks</label><input id="pRemarks" type="text" /></div><button type="submit" id="savePartyBtn" class="btn-primary">Save Client</button></form></div>';

  // MODULE 4: BEAT PLANNER & SALES TARGETS
  document.getElementById('tabBeat').innerHTML =
    '<div class="grid-2" id="beatSectionGrid"><div class="card hidden" id="beatAssignCard"><h2>Assign Weekly Beat Plan</h2><form onsubmit="saveBeatPlan(event)">' +
    '<div class="row-2"><div class="field"><label>Sales Staff</label><select id="bpRep" required></select></div><div class="field"><label>Day</label><select id="bpDay"><option value="Monday">Monday</option><option value="Tuesday">Tuesday</option><option value="Wednesday">Wednesday</option><option value="Thursday">Thursday</option><option value="Friday">Friday</option><option value="Saturday">Saturday</option></select></div></div>' +
    '<div class="row-2"><div class="field"><label>Beat Area / Route *</label><input id="bpArea" type="text" required /></div><div class="field"><label>Target Calls</label><input id="bpCalls" type="number" value="12" /></div></div>' +
    '<button type="submit" class="btn-primary">Save Beat Plan</button></form></div>' +
    '<div class="card"><div class="card-header"><h2>Weekly Beat Schedule</h2><button class="btn-refresh" onclick="loadBeatPlans()">Refresh</button></div><div style="overflow-x:auto;"><table><thead><tr><th>Staff</th><th>Day</th><th>Beat Area</th><th>Target</th></tr></thead><tbody id="beatPlansTable"></tbody></table></div></div></div>' +

    '<div class="grid-2" id="targetSectionGrid"><div class="card hidden" id="setTargetCard"><h2>Assign Monthly Sales Target</h2><form onsubmit="saveSalesTarget(event)">' +
    '<div class="row-2"><div class="field"><label>Staff</label><select id="tgUser" required></select></div><div class="field"><label>Month</label><input id="tgMonth" type="text" value="Dec 2026" required /></div></div>' +
    '<div class="row-2"><div class="field"><label>Target (₹)</label><input id="tgAmount" type="number" required /></div><div class="field"><label>Incentive %</label><input id="tgPct" type="number" step="0.1" value="2.5" required /></div></div>' +
    '<div class="field"><label>Product Scheme</label><input id="tgScheme" type="text" /></div><button type="submit" class="btn-primary">Assign Target</button></form></div>' +
    '<div class="card"><div class="card-header"><h2>Targets & Achievement</h2><button class="btn-refresh" onclick="loadTargetsAndReturns()">Refresh</button></div><div style="overflow-x:auto;"><table><thead><tr><th>Staff</th><th>Target</th><th>Achieved</th><th>%</th><th>Incentive</th><th>Scheme</th></tr></thead><tbody id="targetsTable"></tbody></table></div></div></div>' +

    '<div class="grid-2"><div class="card hidden" id="submitReturnCard"><h2>Log Expiry / Damage Return</h2><form onsubmit="submitReturnClaim(event)">' +
    '<div class="field"><label>Party</label><select id="rtParty"></select></div><div class="row-2"><div class="field"><label>Product</label><select id="rtProduct" required></select></div><div class="field"><label>Type</label><select id="rtType"><option value="Expired">Expired</option><option value="Damaged">Damaged</option><option value="Near-Expiry">Near-Expiry</option></select></div></div>' +
    '<div class="row-2"><div class="field"><label>Batch *</label><input id="rtBatch" type="text" required /></div><div class="field"><label>Expiry</label><input id="rtExpiry" type="date" /></div></div>' +
    '<div class="field"><label>Qty</label><input id="rtQty" type="number" min="1" required /></div><button type="submit" class="btn-primary">Submit Claim</button></form></div>' +
    '<div class="card"><h2>Expiry & Damage Claims</h2><div style="overflow-x:auto;"><table><thead><tr><th>Claim</th><th>Party</th><th>Product</th><th>Value</th><th>Status</th></tr></thead><tbody id="returnsTable"></tbody></table></div></div></div>';

  // MODULE 5: AI INSIGHTS
  document.getElementById('tabAi').innerHTML =
    '<div class="card"><div class="card-header"><h2>AI Sales, Product & Team Intelligence</h2><button class="btn-refresh" onclick="runAiReportManager()">Refresh AI Analysis</button></div>' +
    '<div id="aiReportOutput"></div>' +
    '<div id="aiChatBox" class="kyb-box" style="margin-top:14px;"><h4>Ask AI Business Assistant</h4>' +
    '<form onsubmit="askAiReportAssistant(event)" class="row-2"><input id="aiChatInput" type="text" placeholder="Ask: best products, slow products, unpaid dues, top clients, active team..." required /><button type="submit" class="btn-primary">Ask AI</button></form>' +
    '<div id="aiChatResponse" style="margin-top:10px;font-size:13px;line-height:1.5;"></div></div></div>';

  // MODULE 11: TEAM 360°
  document.getElementById('tabTeam').innerHTML =
    '<div class="grid-2"><div class="card"><h2>Issue New Staff / Distributor Login ID</h2><form onsubmit="createMember(event)">' +
    '<div class="field"><label>Full Name / Distributor Firm *</label><input id="mName" type="text" required /></div>' +
    '<div class="row-2"><div class="field"><label>Emp / Partner Code</label><input id="mCode" type="text" /></div><div class="field"><label>Territory / Distributor Address & GST</label><input id="mTerritory" type="text" placeholder="e.g. Thangal Bazar Imphal | GST: 14AAB..." /></div></div>' +
    '<div class="row-2"><div class="field"><label>Login ID (Email or Mobile) *</label><input id="mLoginId" type="text" required /></div><div class="field"><label>Password *</label><input id="mPass" type="text" required minlength="6" /></div></div>' +
    '<div class="row-2"><div class="field"><label>Role</label><select id="mRole" onchange="filterReportingManagers()"></select></div><div class="field"><label>Primary Senior</label><select id="mManager"></select></div></div>' +
    '<div class="row-2"><div class="field"><label>2nd Manager</label><select id="mCoManager"></select></div><div class="field"><label>Assigned Distributor (For Rep Billing)</label><select id="mPairedPartner"></select></div></div>' +
    '<button type="submit" id="createMemberBtn" class="btn-primary">Create ID & Activate</button></form></div>' +
    '<div class="card"><div class="card-header"><h2>Staff & Partner Directory (Click 360° / Promote)</h2><input type="text" placeholder="Filter staff..." oninput="filterHtmlTable(\'membersTable\', this.value)" style="width:165px;padding:5px 9px;" /></div>' +
    '<div style="overflow-x:auto;"><table><thead><tr><th>Name & ID</th><th>Role & Reporting</th><th>Status</th><th>Action</th></tr></thead><tbody id="membersTable"></tbody></table></div></div></div>';

  // MODULE 13: BROADCASTS & ALERTS
  document.getElementById('tabAlerts').innerHTML =
    '<div class="card hidden" id="broadcastCard"><h2>Publish Flash Broadcast</h2><form onsubmit="sendBroadcastAlert(event)">' +
    '<div class="field"><label>Headline *</label><input id="bcTitle" type="text" required /></div>' +
    '<div class="field"><label>Message *</label><textarea id="bcBody" rows="3" required></textarea></div>' +
    '<button type="submit" class="btn-primary">Publish Broadcast</button></form></div>' +
    '<div class="card"><div class="card-header"><h2>Notification & Broadcast Feed</h2><div style="display:flex;gap:8px;"><button class="btn-refresh" onclick="markAllNotificationsRead()">Mark Read</button><button class="btn-refresh" onclick="loadNotifications()">Refresh</button></div></div>' +
    '<div id="notifListBox">Loading alerts...</div></div>';

  // MODULE 14: MY PROFILE
  document.getElementById('tabProfile').innerHTML =
    '<div class="card-header"><h2>My Profile, Reporting Line & Promotion History</h2><button class="btn-refresh" onclick="renderEnhancedMyProfile()">Refresh Profile</button></div>' +
    '<div id="myProfileSummary" class="meta-grid"></div>' +
    '<h3 style="margin:14px 0 8px;font-size:14px;color:#064e3b;">My Promotion & Role History</h3><div id="myPromotionTimeline"></div>';

  // MODALS
  document.getElementById('modalsRoot').innerHTML =
    '<div id="partyModal" class="modal-backdrop hidden" onclick="if(event.target===this) closePartyModal()"><div class="modal-card"><div class="modal-top"><div><h2 id="pmTitle" style="margin:0;font-size:18px;">Client Details</h2><p id="pmSub" style="margin:3px 0 0;font-size:12px;color:#a7f3d0;">360° Record</p></div><button onclick="closePartyModal()" class="btn-logout">Close</button></div>' +
    '<div class="modal-body"><div id="pmDetailsGrid" class="meta-grid"></div><div id="managerTransferBox" class="kyb-box hidden"><h4>Reassign or Remove Client</h4><div class="row-2"><select id="transferRepSelect"></select><button type="button" onclick="confirmPartyTransfer()" class="btn-primary">Assign</button></div>' +
    '<div style="margin-top:10px;text-align:right;"><button type="button" onclick="deletePartyApproved()" class="btn-del" style="padding:8px 14px;border-radius:8px;border:none;font-weight:700;cursor:pointer;">Remove Client</button></div></div></div></div></div>' +

    '<div id="employeeModal" class="modal-backdrop hidden" onclick="if(event.target===this) closeEmployeeModal()"><div class="modal-card"><div class="modal-top"><div><h2 id="emTitle" style="margin:0;font-size:18px;">Employee 360° Profile</h2><p id="emSub" style="margin:3px 0 0;font-size:12px;color:#a7f3d0;">Role & Hierarchy</p></div><button onclick="closeEmployeeModal()" class="btn-logout">Close</button></div>' +
    '<div class="modal-body"><div id="emDetailsGrid" class="meta-grid"></div><h4 style="margin:10px 0 6px;font-size:13px;color:#064e3b;">Promotion History</h4><div id="emPromoHistory" style="margin-bottom:14px;"></div>' +
    '<div id="emPromoteBox" class="kyb-box hidden"><h4>Promote / Reassign Dual Reporting / Assign Partner</h4><form onsubmit="saveEmployeePromotion(event)">' +
    '<div class="row-2"><div class="field"><label>New Role</label><select id="emNewRole"></select></div><div class="field"><label>Primary Senior</label><select id="emNewManager"></select></div></div>' +
    '<div class="row-2"><div class="field"><label>2nd Manager</label><select id="emNewCoManager"></select></div><div class="field"><label>Assigned Distributor</label><select id="emNewPartner"></select></div></div>' +
    '<div class="row-2"><div class="field"><label>Territory / Address & GST</label><input id="emNewTerritory" type="text" /></div><div class="field"><label>Remark</label><input id="emPromoNote" type="text" /></div></div>' +
    '<button type="submit" class="btn-primary">Save Update</button></form></div></div></div></div>';
})();

function downloadClientCsvSample() {
  const sample = 'Category,Shop Name,Owner Name,Mobile,Address,Beat Day,Beat Area,GST,FSSAI\nretail,City Care Chemist,Rahul Sharma,9832011122,Hill Cart Road Siliguri,Monday,Hill Cart Road,19AABCU9603R1ZM,12821001000123\n';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([sample], { type: 'text/csv;charset=utf-8;' }));
  a.download = 'Client_Upload_Sample.csv';
  a.click();
}
