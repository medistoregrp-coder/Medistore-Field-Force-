document.getElementById('dashboardTabsPart2').innerHTML = `
  <!-- TAB 2: PRODUCT CATALOG -->
  <div id="tabProducts" class="hidden">
    <div class="card hidden" id="productEditorCard">
      <h2>Add Product (Formula + GST % + Details + Scheme) — VP & Super Admin Only</h2>
      <form onsubmit="addProduct(event)">
        <div class="row-2">
          <div class="field"><label>Category / Division</label><select id="prSector"><option value="Pharma">Pharma</option><option value="FMCG">FMCG</option><option value="Ayurvedic / Herbal">Ayurvedic / Herbal</option><option value="Nutraceuticals">Nutraceuticals</option><option value="Surgical & Devices">Surgical & Devices</option><option value="Cosmeceuticals">Cosmeceuticals</option></select></div>
          <div class="field"><label>Product Name *</label><input id="prName" type="text" required /></div>
        </div>
        <div class="row-2">
          <div class="field"><label>Product Details / Composition *</label><input id="prDetails" type="text" required /></div>
          <div class="field"><label>Active Scheme / Bonus</label><input id="prScheme" type="text" /></div>
        </div>
        <div class="row-2">
          <div class="field"><label>SKU Code</label><input id="prSku" type="text" /></div>
          <div class="field"><label>HSN Code *</label><input id="prHsn" type="text" value="3004" required /></div>
        </div>
        <div class="row-2">
          <div class="field"><label>MRP (₹) *</label><input id="prMrp" type="number" step="0.01" required oninput="previewProductFormula()" /></div>
          <div class="field"><label>Unit</label><input id="prUnit" type="text" value="Box" /></div>
        </div>
        <div class="row-2">
          <div class="field"><label>Retail Base Rate (₹) *</label><input id="prRetail" type="number" step="0.01" required oninput="this.dataset.manual='1';previewProductFormula()" /></div>
          <div class="field"><label>Wholesaler / Dist. Base Rate (₹) *</label><input id="prDist" type="number" step="0.01" required oninput="previewProductFormula()" /></div>
        </div>
        <div class="row-2">
          <div class="field"><label>GST Rate (%)</label><select id="prGst" onchange="previewProductFormula()"><option value="0">0%</option><option value="5">5%</option><option value="12" selected>12%</option><option value="18">18%</option><option value="28">28%</option></select></div>
          <div class="field"><label>Tax Mode</label><select id="prTaxMode" onchange="previewProductFormula()"><option value="exclusive">Exclusive (+ GST)</option><option value="inclusive">Inclusive (GST included)</option></select></div>
        </div>
        <div id="productFormulaPreview" class="alert" style="font-size:12px;">Enter MRP to preview auto-calculated rates.</div>
        <div class="row-2">
          <div class="field"><label>Initial Master Stock</label><input id="prStock" type="number" value="0" /></div>
          <div class="field"><label>Catalog Brochure (JPG/PNG/PDF)</label><input id="prCatalogFile" type="file" accept=".jpg,.jpeg,.png,.pdf" onchange="handleCatalogUpload(event)" /><input id="prCatalogUrl" type="text" placeholder="Or paste URL" style="margin-top:6px;" /></div>
        </div>
        <button type="submit" class="btn-primary">Save Product, GST Formula & Scheme</button>
      </form>
    </div>
    <div class="card">
      <div class="card-header">
        <h2>Product Catalog, GST & Schemes</h2>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input id="catalogSearchInput" type="text" placeholder="Search product..." oninput="renderFilteredCatalog()" style="width:200px;padding:6px 10px;" />
          <select id="catalogCategoryFilter" onchange="renderFilteredCatalog()" style="width:170px;padding:6px 10px;"><option value="all">All Categories</option><option value="Pharma">Pharma</option><option value="FMCG">FMCG</option><option value="Ayurvedic / Herbal">Ayurvedic / Herbal</option><option value="Nutraceuticals">Nutraceuticals</option><option value="Surgical & Devices">Surgical & Devices</option><option value="Cosmeceuticals">Cosmeceuticals</option></select>
        </div>
      </div>
      <div style="overflow-x:auto;">
        <table>
          <thead><tr><th>Category & HSN</th><th>Product & Details</th><th>Rates</th><th>GST</th><th>Scheme</th><th>File</th><th>Action</th></tr></thead>
          <tbody id="productsTable"></tbody>
        </table>
      </div>
    </div>
  </div>

  <!-- MANUFACTURING MASTER (VP & SUPER ADMIN ONLY) -->
  <div id="tabMfg" class="grid-2 hidden">
    <div class="card">
      <h2>Log Manufacturing Batch (VP & Super Admin Only)</h2>
      <form onsubmit="saveManufacturingBatch(event)">
        <div class="field"><label>Link Catalog Product</label><select id="mfgProduct"></select></div>
        <div class="row-2"><div class="field"><label>Custom Product Name</label><input id="mfgCustomName" type="text" /></div><div class="field"><label>Batch Number *</label><input id="mfgBatch" type="text" required /></div></div>
        <div class="row-2"><div class="field"><label>Mfg Date *</label><input id="mfgDate" type="date" required /></div><div class="field"><label>Expiry Date *</label><input id="mfgExpDate" type="date" required /></div></div>
        <div class="row-2"><div class="field"><label>Raw Material Cost (₹)</label><input id="mfgRmCost" type="number" step="0.01" value="0" /></div><div class="field"><label>Packaging Cost (₹)</label><input id="mfgPkgCost" type="number" step="0.01" value="0" /></div></div>
        <div class="row-2"><div class="field"><label>Other Cost (₹)</label><input id="mfgOtherCost" type="number" step="0.01" value="0" /></div><div class="field"><label>Batch Output Qty *</label><input id="mfgQty" type="number" min="1" required /></div></div>
        <div class="row-2"><div class="field"><label>QC Status</label><select id="mfgQc"><option value="Approved">Approved</option><option value="Pending Lab">Pending Lab</option><option value="Hold">On Hold</option></select></div><div class="field"><label>Notes</label><input id="mfgNotes" type="text" /></div></div>
        <button type="submit" class="btn-primary">Save Batch</button>
      </form>
    </div>
    <div class="card">
      <h2>Manufacturing Master Ledger</h2>
      <div style="overflow-x:auto;"><table><thead><tr><th>Product & Batch</th><th>Mfg / Exp</th><th>Qty & Cost</th><th>Unit Landing</th><th>QC</th></tr></thead><tbody id="mfgTable"></tbody></table></div>
    </div>
  </div>

  <!-- TAB 3: TEAM ATTENDANCE & LIVE ROUTES -->
  <div id="tabAttendance" class="hidden">
    <div class="card">
      <div class="card-header"><h2>Team Live Availability & On-Screen GPS Roadmaps</h2><button class="btn-refresh" onclick="loadAttendanceAndRoutes()">↻ Refresh</button></div>
      <div style="overflow-x:auto;"><table><thead><tr><th>Staff</th><th>Role</th><th>Status</th><th>Today's Duty & Selfie</th><th>Live Map</th></tr></thead><tbody id="attendanceTable"></tbody></table></div>
    </div>
  </div>

  <!-- TAB 4: MEDISTORE GST BILLING, CSV TOOLS & LOGISTICS -->
  <div id="tabOps" class="hidden">
    <div id="adminCsvToolsBar" class="card hidden" style="background:#ecfdf5;border:1.5px solid #10b981;">
      <div class="card-header" style="margin-bottom:0;">
        <strong>Super Admin / VP / Local Admin — CSV Export, Bulk Upload & Bill Controls</strong>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <button class="btn-refresh" onclick="exportBillsCsvAdmin()">⬇ Download Bills CSV</button>
          <label style="font-size:12px;font-weight:700;background:#fff;color:#065f46;padding:6px 12px;border-radius:8px;border:1px solid #10b981;cursor:pointer;">
            ⬆ Upload Bulk CSV <input type="file" accept=".csv" onchange="importBillsOrPartiesCsv(event)" style="display:none;" />
          </label>
        </div>
      </div>
    </div>
    <div class="card hidden" id="accountsDeskCard">
      <div class="card-header"><h2>Medistore GST Billing, Credit-Days & WhatsApp Reminder Desk</h2><button class="btn-refresh" onclick="loadOperationsDesk()">↻ Refresh</button></div>
      <div style="overflow-x:auto;"><table><thead><tr><th>Order / Hand Slip</th><th>Client & GST</th><th>Amount</th><th>Credit Status</th><th>Action</th></tr></thead><tbody id="accountsTable"></tbody></table></div>
    </div>
    <div class="card hidden" id="logisticsDeskCard">
      <div class="card-header"><h2>Logistics Dispatch Desk</h2><button class="btn-refresh" onclick="loadOperationsDesk()">↻ Refresh</button></div>
      <div style="overflow-x:auto;"><table><thead><tr><th>Order & Bill #</th><th>Client & Transport</th><th>Status</th><th>Dispatch / LR</th></tr></thead><tbody id="logisticsTable"></tbody></table></div>
    </div>
    <div class="card hidden" id="distributorDeskCard">
      <div class="card-header"><h2>Distributor Portal — Assigned Retailers</h2><button class="btn-refresh" onclick="loadOperationsDesk()">↻ Refresh</button></div>
      <div style="overflow-x:auto;"><table><thead><tr><th>Order #</th><th>Retailer</th><th>Amount</th><th>Bill & Status</th><th>Action</th></tr></thead><tbody id="distributorOrdersTable"></tbody></table></div>
    </div>
  </div>

  <!-- TAB 5: BATCH & EXPIRY STOCK (FEFO) -->
  <div id="tabStock" class="grid-2 hidden">
    <div class="card" id="masterStockCard">
      <h2>Update Batch & Expiry Stock (FEFO)</h2>
      <form onsubmit="updateStockQty(event)">
        <div class="field"><label>Product</label><select id="stProduct" required></select></div>
        <div id="vpStockBucketRow" class="row-2 hidden">
          <div class="field"><label>Stock Bucket</label><select id="stBucket"><option value="master_hq">Master HQ</option><option value="warehouse_ops">Warehouse</option><option value="distributor_partner">Partner / Stockist</option></select></div>
          <div class="field"><label>Partner</label><select id="stPartner"></select></div>
        </div>
        <div class="row-2"><div class="field"><label>Batch No. *</label><input id="stBatch" type="text" required /></div><div class="field"><label>Expiry Date</label><input id="stExpiry" type="date" /></div></div>
        <div class="field"><label>Available Qty</label><input id="stQty" type="number" min="0" required /></div>
        <button type="submit" class="btn-primary">Save Batch Stock</button>
      </form>
    </div>
    <div class="card">
      <h2>FEFO Stock Ledger</h2>
      <div style="overflow-x:auto;"><table><thead><tr><th>Product & Batch</th><th>Owner</th><th>Expiry</th><th>Qty</th></tr></thead><tbody id="stockTable"></tbody></table></div>
    </div>
  </div>

  <!-- TAB 6: HR LEAVE, SALARY & TA/DA -->
  <div id="tabHr" class="hidden">
    <div class="grid-2">
      <div class="card">
        <h2>Apply for Leave</h2>
        <form onsubmit="submitLeaveRequest(event)">
          <div class="row-2"><div class="field"><label>Type</label><select id="lvType"><option value="Casual">Casual</option><option value="Sick">Sick</option><option value="Earned">Earned</option></select></div><div class="field"><label>From</label><input id="lvFrom" type="date" required /></div></div>
          <div class="row-2"><div class="field"><label>To</label><input id="lvTo" type="date" required /></div><div class="field"><label>Reason</label><input id="lvReason" type="text" required /></div></div>
          <button type="submit" class="btn-primary">Submit Leave</button>
        </form>
        <h2 style="margin-top:20px;">Upload TA/DA Report & Bills</h2>
        <form onsubmit="submitTadaClaim(event)">
          <div class="row-2"><div class="field"><label>Date</label><input id="tdDate" type="date" required /></div><div class="field"><label>KM</label><input id="tdKm" type="number" step="0.1" required /></div></div>
          <div class="row-2"><div class="field"><label>TA (₹)</label><input id="tdTa" type="number" step="0.01" required /></div><div class="field"><label>DA (₹)</label><input id="tdDa" type="number" step="0.01" required /></div></div>
          <div class="field"><label>Upload Bill / Ticket Photo or PDF</label><input type="file" accept=".jpg,.jpeg,.png,.pdf" onchange="handleTadaReceiptUpload(event)" /></div>
          <div class="field"><label>Remarks</label><input id="tdRemarks" type="text" /></div>
          <button type="submit" class="btn-primary">Submit TA/DA Report</button>
        </form>
      </div>
      <div class="card">
        <h2>Leave Register</h2>
        <div style="overflow-x:auto;"><table><thead><tr><th>Staff</th><th>Type</th><th>Dates</th><th>Status</th></tr></thead><tbody id="leavesTable"></tbody></table></div>
        <h2 style="margin-top:20px;">TA/DA Reports & Verification</h2>
        <div style="overflow-x:auto;"><table><thead><tr><th>Staff</th><th>Date, KM & Proof</th><th>Total</th><th>Status</th></tr></thead><tbody id="tadaTable"></tbody></table></div>
      </div>
    </div>
    <div class="card hidden" id="vpSalaryCard">
      <h2>Salary, Allowances & Deductions Builder (VP & Super Admin Exclusive — Hidden from HR)</h2>
      <form onsubmit="saveSalaryRecord(event)">
        <div class="row-2"><div class="field"><label>Staff Member</label><select id="salUser"></select></div><div class="field"><label>Salary Month *</label><input id="salMonth" type="text" placeholder="e.g. Dec 2026" required /></div></div>
        <div class="row-2"><div class="field"><label>Basic Salary (₹) *</label><input id="salBasic" type="number" step="0.01" required oninput="previewNetSalary()" /></div><div class="field"><label>HRA / Allowances (₹)</label><input id="salHra" type="number" step="0.01" value="0" oninput="previewNetSalary()" /></div></div>
        <div class="row-2"><div class="field"><label>Sales Incentive (₹)</label><input id="salInc" type="number" step="0.01" value="0" oninput="previewNetSalary()" /></div><div class="field"><label>Approved TA/DA (₹)</label><input id="salTada" type="number" step="0.01" value="0" oninput="previewNetSalary()" /></div></div>
        <div class="row-2"><div class="field"><label>PF / ESIC / PT Deduction (₹)</label><input id="salPf" type="number" step="0.01" value="0" oninput="previewNetSalary()" /></div><div class="field"><label>TDS / Advance Deduction (₹)</label><input id="salTds" type="number" step="0.01" value="0" oninput="previewNetSalary()" /></div></div>
        <div class="field"><label>Deduction / Adjustment Remarks</label><input id="salDedNote" type="text" /></div>
        <div id="salaryNetPreview" class="alert" style="font-size:12px;">Enter salary components to preview net payout.</div>
        <button type="submit" class="btn-primary">Save Payroll & Deduction Slip</button>
      </form>
    </div>
    <div class="card" id="salaryLedgerCard">
      <h2>Salary & Deduction Payslips</h2>
      <div style="overflow-x:auto;"><table><thead><tr><th>Staff</th><th>Month</th><th>Basic + Allowances</th><th>Deductions</th><th>Net Paid</th></tr></thead><tbody id="salaryTable"></tbody></table></div>
    </div>
  </div>

  <!-- TAB 7: BEAT PLAN, TARGETS, B2B RETURNS & AI REPORT MANAGER -->
  <div id="tabReports" class="hidden">
    <div class="card">
      <div class="card-header"><h2>AI Report Manager & Interactive Data Assistant</h2><button class="btn-refresh" onclick="runAiReportManager()">↻ Re-Analyze Live Data</button></div>
      <div id="aiReportOutput"></div>
      <div id="aiChatBox" class="kyb-box hidden" style="margin-top:14px;">
        <h4>AI Executive Report Chat (VP, Local Admin & Super Admin Exclusive)</h4>
        <form onsubmit="askAiReportAssistant(event)" class="row-2"><input id="aiChatInput" type="text" placeholder="Ask: total billed sales, pending bills, overdue credit..." required /><button type="submit" class="btn-primary">Ask AI</button></form>
        <div id="aiChatResponse" style="margin-top:10px;font-size:13px;color:#064e3b;"></div>
      </div>
    </div>
    <div class="grid-2" id="beatSectionGrid">
      <div class="card hidden" id="beatAssignCard">
        <h2>Assign Weekly Beat Plan (Monday–Saturday)</h2>
        <form onsubmit="saveBeatPlan(event)">
          <div class="row-2"><div class="field"><label>Sales Rep</label><select id="bpRep" required></select></div><div class="field"><label>Day</label><select id="bpDay"><option value="Monday">Monday</option><option value="Tuesday">Tuesday</option><option value="Wednesday">Wednesday</option><option value="Thursday">Thursday</option><option value="Friday">Friday</option><option value="Saturday">Saturday</option></select></div></div>
          <div class="row-2"><div class="field"><label>Beat Area *</label><input id="bpArea" type="text" required /></div><div class="field"><label>Target Calls</label><input id="bpCalls" type="number" value="12" /></div></div>
          <button type="submit" class="btn-primary">Save Beat</button>
        </form>
      </div>
      <div class="card" id="beatScheduleCard">
        <h2>Assigned Weekly Beat Schedule</h2>
        <div style="overflow-x:auto;"><table><thead><tr><th>Staff</th><th>Day</th><th>Beat Area</th><th>Target</th></tr></thead><tbody id="beatPlansTable"></tbody></table></div>
      </div>
    </div>
    <div class="grid-2" id="targetSectionGrid">
      <div class="card hidden" id="setTargetCard">
        <h2>Set Junior Sales Target & Scheme</h2>
        <form onsubmit="saveSalesTarget(event)">
          <div class="row-2"><div class="field"><label>Junior Staff</label><select id="tgUser" required></select></div><div class="field"><label>Month</label><input id="tgMonth" type="text" value="Dec 2026" required /></div></div>
          <div class="row-2"><div class="field"><label>Target (₹)</label><input id="tgAmount" type="number" required /></div><div class="field"><label>Incentive %</label><input id="tgPct" type="number" step="0.1" value="2.5" required /></div></div>
          <div class="field"><label>Scheme</label><input id="tgScheme" type="text" /></div>
          <button type="submit" class="btn-primary">Assign Target</button>
        </form>
      </div>
      <div class="card" id="targetLedgerCard">
        <h2>Targets, Achievement & Incentive Calculator</h2>
        <div style="overflow-x:auto;"><table><thead><tr><th>Staff & Month</th><th>Target</th><th>Achieved</th><th>%</th><th>Incentive</th><th>Scheme</th></tr></thead><tbody id="targetsTable"></tbody></table></div>
      </div>
    </div>
    <div class="grid-2">
      <div class="card hidden" id="submitReturnCard">
        <h2>Log Expiry / Damage Claim</h2>
        <form onsubmit="submitReturnClaim(event)">
          <div class="field"><label>Account</label><select id="rtParty"></select></div>
          <div class="row-2"><div class="field"><label>Product</label><select id="rtProduct" required></select></div><div class="field"><label>Type</label><select id="rtType"><option value="Expired">Expired</option><option value="Damaged">Damaged</option><option value="Near-Expiry">Near-Expiry</option></select></div></div>
          <div class="row-2"><div class="field"><label>Batch No. *</label><input id="rtBatch" type="text" required /></div><div class="field"><label>Expiry Date</label><input id="rtExpiry" type="date" /></div></div>
          <div class="field"><label>Quantity</label><input id="rtQty" type="number" min="1" required /></div>
          <button type="submit" class="btn-primary">Submit Return Claim</button>
        </form>
      </div>
      <div class="card">
        <h2>B2B Expiry & Damage Claims</h2>
        <div style="overflow-x:auto;"><table><thead><tr><th>Claim #</th><th>Party</th><th>Product & Batch</th><th>Value</th><th>Status / CN</th></tr></thead><tbody id="returnsTable"></tbody></table></div>
      </div>
    </div>
  </div>

  <!-- TAB 8: STAFF 360°, PROMOTIONS & CREATE IDS -->
  <div id="tabTeam" class="hidden">
    <div class="grid-2">
      <div class="card">
        <h2>Issue New Staff / Distributor Login ID</h2>
        <form onsubmit="createMember(event)">
          <div class="field"><label>Full Name / Distributor Firm *</label><input id="mName" type="text" required /></div>
          <div class="row-2"><div class="field"><label>Employee / Partner Code</label><input id="mCode" type="text" /></div><div class="field"><label>Territory / HQ</label><input id="mTerritory" type="text" /></div></div>
          <div class="row-2"><div class="field"><label>Login ID (Email or Mobile) *</label><input id="mLoginId" type="text" required /></div><div class="field"><label>Password *</label><input id="mPass" type="text" required minlength="6" /></div></div>
          <div class="row-2"><div class="field"><label>Role</label><select id="mRole" onchange="filterReportingManagers()"></select></div><div class="field"><label>Primary Reporting Senior</label><select id="mManager"></select></div></div>
          <div class="row-2"><div class="field"><label>2nd Reporting Manager</label><select id="mCoManager"></select></div><div class="field"><label>Assigned Partner</label><select id="mPairedPartner"></select></div></div>
          <button type="submit" id="createMemberBtn" class="btn-primary">Create ID & Activate Now</button>
        </form>
      </div>
      <div class="card">
        <h2>Staff & Partner Directory (Click "360° / Promote" for Full Details)</h2>
        <div style="overflow-x:auto;"><table><thead><tr><th>Name & ID</th><th>Role & Reporting</th><th>Status</th><th>Action</th></tr></thead><tbody id="membersTable"></tbody></table></div>
      </div>
    </div>
  </div>

  <!-- TAB 9: BROADCASTS & ALERTS -->
  <div id="tabAlerts" class="grid-2 hidden">
    <div class="card hidden" id="broadcastCard">
      <h2>Publish Flash Broadcast Banner</h2>
      <form onsubmit="sendBroadcastAlert(event)">
        <div class="field"><label>Flash Headline *</label><input id="bcTitle" type="text" required /></div>
        <div class="field"><label>Message *</label><textarea id="bcBody" rows="3" required></textarea></div>
        <button type="submit" class="btn-primary">Publish Flash Broadcast</button>
      </form>
    </div>
    <div class="card">
      <div class="card-header"><h2>Notification Feed</h2><button class="btn-refresh" onclick="markAllNotificationsRead()">✓ Mark All Read</button></div>
      <div id="notifListBox">Loading alerts...</div>
    </div>
  </div>

  <!-- TAB 10: MY PROFILE -->
  <div id="tabProfile" class="card hidden">
    <h2>My Profile, Reporting Line & Promotion History</h2>
    <div id="myProfileSummary" class="meta-grid"></div>
    <h3 style="margin:14px 0 8px;font-size:14px;color:#064e3b;">My Promotion & Role History</h3>
    <div id="myPromotionTimeline"></div>
  </div>

  <!-- CLIENT 360° MODAL -->
  <div id="partyModal" class="modal-backdrop hidden" onclick="if(event.target===this) closePartyModal()">
    <div class="modal-card">
      <div class="modal-top">
        <div><h2 id="pmTitle" style="margin:0;font-size:18px;">Client Details</h2><p id="pmSub" style="margin:3px 0 0;font-size:12px;color:#a7f3d0;">360° KYB, Sales Volume & Ownership Record</p></div>
        <button onclick="closePartyModal()" class="btn-logout">✕ Close</button>
      </div>
      <div class="modal-body">
        <div id="pmDetailsGrid" class="meta-grid"></div>
        <div id="managerTransferBox" class="kyb-box hidden">
          <h4>Manager Authority: Reassign or Remove Client</h4>
          <div class="row-2"><select id="transferRepSelect"></select><button type="button" onclick="confirmPartyTransfer()" class="btn-primary">Assign Client</button></div>
          <div style="margin-top:10px;text-align:right;"><button type="button" onclick="deletePartyApproved()" class="btn-del" style="padding:8px 14px;border-radius:8px;border:none;font-weight:700;cursor:pointer;">Remove Client</button></div>
        </div>
      </div>
    </div>
  </div>

  <!-- EMPLOYEE 360° & PROMOTION MODAL -->
  <div id="employeeModal" class="modal-backdrop hidden" onclick="if(event.target===this) closeEmployeeModal()">
    <div class="modal-card">
      <div class="modal-top">
        <div><h2 id="emTitle" style="margin:0;font-size:18px;">Employee 360° Profile</h2><p id="emSub" style="margin:3px 0 0;font-size:12px;color:#a7f3d0;">Role, Reporting & Performance</p></div>
        <button onclick="closeEmployeeModal()" class="btn-logout">✕ Close</button>
      </div>
      <div class="modal-body">
        <div id="emDetailsGrid" class="meta-grid"></div>
        <h4 style="margin:10px 0 6px;font-size:13px;color:#064e3b;">Promotion & Role History</h4>
        <div id="emPromoHistory" style="margin-bottom:14px;"></div>
        <div id="emPromoteBox" class="kyb-box hidden">
          <h4>Promote Role / Reassign Dual Reporting / Assign Partner</h4>
          <form onsubmit="saveEmployeePromotion(event)">
            <div class="row-2"><div class="field"><label>New Role</label><select id="emNewRole"></select></div><div class="field"><label>Primary Reporting Senior</label><select id="emNewManager"></select></div></div>
            <div class="row-2"><div class="field"><label>2nd Reporting Manager</label><select id="emNewCoManager"></select></div><div class="field"><label>Assigned Partner</label><select id="emNewPartner"></select></div></div>
            <div class="row-2"><div class="field"><label>Territory / HQ</label><input id="emNewTerritory" type="text" /></div><div class="field"><label>Promotion Remark</label><input id="emPromoNote" type="text" /></div></div>
            <button type="submit" class="btn-primary">Save Promotion / Hierarchy Update</button>
          </form>
        </div>
      </div>
    </div>
  </div>
`;
