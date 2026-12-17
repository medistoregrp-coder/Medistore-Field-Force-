document.getElementById('salesFormsSlot').innerHTML = `
  <div class="grid-2">
    <div class="card" id="partyFormCard">
      <h2>Add New Client (Retail / Depot Store / Wholesaler / Distributor)</h2>
      <form onsubmit="saveParty(event)">
        <div class="row-2">
          <div class="field"><label>Client Category</label><select id="pBizType" onchange="toggleWholesaleFields()"><option value="retail">Retail Store / Chemist</option><option value="depot_store">Depot Store</option><option value="wholesale">Wholesaler</option><option value="distributor">Distributor / Stockist</option></select></div>
          <div class="field"><label>Working With Distributor / Partner</label><select id="pDistributor"><option value="">-- Select Assigned Partner --</option></select></div>
        </div>
        <div class="row-2">
          <div class="field"><label>Shop / Firm Name *</label><input id="pShopName" type="text" required /></div>
          <div class="field"><label>Owner / Key Person Name *</label><input id="pOwnerName" type="text" required /></div>
        </div>
        <div class="row-2">
          <div class="field"><label>Mobile Number *</label><input id="pPhone" type="text" required /></div>
          <div class="field"><label>Market / Full Address *</label><input id="pAddress" type="text" required /></div>
        </div>
        <div class="row-2">
          <div class="field"><label>GST Number</label><input id="pGst" type="text" /></div>
          <div class="field"><label>FSSAI License No.</label><input id="pFssai" type="text" /></div>
        </div>
        <div id="wholesaleKybBox" class="kyb-box hidden">
          <h4>Wholesaler / Distributor First-Time KYB & Commercial Terms</h4>
          <div class="row-2"><div class="field"><label>Existing Companies</label><input id="kCompanies" type="text" /></div><div class="field"><label>Warehouse Size</label><input id="kWarehouse" type="text" /></div></div>
          <div class="row-2"><div class="field"><label>Annual Turnover</label><input id="kTurnover" type="text" /></div><div class="field"><label>Trade License No.</label><input id="kTradeLic" type="text" /></div></div>
          <div class="row-2"><div class="field"><label>Credit Limit (₹)</label><input id="kCredit" type="number" /></div><div class="field"><label>Agreed Discount (%)</label><input id="kDiscount" type="number" step="0.1" /></div></div>
          <div class="row-2"><div class="field"><label>Payment Terms</label><input id="kPayment" type="text" /></div><div class="field"><label>Preferred Transport</label><input id="kTransport" type="text" /></div></div>
          <div class="field"><label>Bank Name, Account No. & IFSC</label><input id="kBank" type="text" /></div>
        </div>
        <div class="field"><label>Remarks / Visit Notes</label><input id="pRemarks" type="text" /></div>
        <button type="submit" id="savePartyBtn" class="btn-primary">Save Client with GPS Geo-Tag</button>
      </form>
    </div>

    <div class="card" id="orderFormCard">
      <h2>Make Order / Proforma Bill (With Discount, Scheme & Template)</h2>
      <form onsubmit="submitOrder(event)">
        <div class="row-2">
          <div class="field"><label>Select Active Client</label><select id="oParty" required onchange="updateOrderRate()"></select></div>
          <div class="field"><label>GST Supply Type</label><select id="oSupplyType"><option value="intra_state">Intra-State (CGST + SGST)</option><option value="inter_state">Inter-State (IGST)</option></select></div>
        </div>

        <div id="oDistBillingBox" class="kyb-box" style="margin-bottom:12px;">
          <h4>Distributor Proforma Header (Printed on Retail Proforma — Not Medistore)</h4>
          <div class="row-2">
            <div class="field"><label>Distributor / Billing Firm Name</label><input id="oDistIssuerName" type="text" placeholder="e.g. Siliguri Pharma Distributors" /></div>
            <div class="field"><label>Distributor GSTIN</label><input id="oDistIssuerGst" type="text" placeholder="Optional" /></div>
          </div>
          <div class="field"><label>Distributor Address</label><input id="oDistIssuerAddr" type="text" placeholder="Distributor Market Address" /></div>
        </div>

        <div class="row-2">
          <div class="field"><label>Select Product</label><select id="oProduct" onchange="updateOrderRate()"></select></div>
          <div class="field"><label>Quantity</label><input id="oQty" type="number" min="1" value="1" onchange="updateOrderRate()" /></div>
        </div>
        <div class="row-2">
          <div class="field"><label>Trade Discount (%)</label><input id="oDiscountPct" type="number" step="0.1" min="0" max="100" value="0" oninput="renderOrderCart()" /></div>
          <div class="field"><label>Scheme / Bonus Offer</label><input id="oScheme" type="text" placeholder="e.g. 10+1 Free" /></div>
        </div>

        <div id="orderRoutingPreview" class="alert" style="font-size:12px;">Select a client and product to see GST & template details.</div>
        <div style="margin-bottom:12px;"><button type="button" onclick="addItemToOrderCart()" class="btn-checkpoint" style="width:100%;">+ Add Item to Order Cart</button></div>

        <div style="overflow-x:auto;margin-bottom:12px;border:1.5px solid #cbd5e1;border-radius:8px;">
          <table>
            <thead><tr><th>Product & GST</th><th>Qty</th><th>Net Subtotal</th><th>Remove</th></tr></thead>
            <tbody id="orderCartTable"><tr><td colspan="4">Cart empty — add items or submit directly.</td></tr></tbody>
            <tfoot><tr><th colspan="2">Grand Total Payable</th><th colspan="2" id="orderCartGrandTotal">₹0.00</th></tr></tfoot>
          </table>
        </div>

        <div class="row-2">
          <div class="field"><label>Hand / Field Slip No.</label><input id="oHandBill" type="text" placeholder="e.g. HB-1024" /></div>
          <div class="field"><label>Order Notes</label><input id="oNotes" type="text" /></div>
        </div>
        <button type="submit" class="btn-primary">Confirm Order / Generate Proforma</button>
      </form>

      <h2 style="margin-top:20px;">Recent Orders & Proforma / GST Bills</h2>
      <div style="overflow-x:auto;">
        <table>
          <thead><tr><th>Order / Hand Bill</th><th>Client & Scheme</th><th>Template / Bill</th><th>Total</th><th>Action</th></tr></thead>
          <tbody id="ordersTable"><tr><td colspan="5">Loading orders...</td></tr></tbody>
        </table>
      </div>
    </div>
  </div>
`;
