async function initBeatAndBillingModule() {
  if (!currentProfile) return;
  const r = currentProfile.role;
  const myRank = ROLE_META[r]?.rank || 0;
  if (myRank >= 40 && r !== 'hr') {
    const bpCard = document.getElementById('beatAssignCard');
    if (bpCard) bpCard.classList.remove('hidden');
  }
  await loadBeatPlans();
}

async function saveBeatPlan(e) {
  e.preventDefault();
  const repId = document.getElementById('bpRep').value;
  const day = document.getElementById('bpDay').value;
  const area = document.getElementById('bpArea').value.trim();
  const calls = parseInt(document.getElementById('bpCalls').value) || 10;

  const { error } = await sb.from('beat_plans').upsert({
    company_id: currentProfile.company_id, assigned_by: currentProfile.id,
    rep_id: repId, day_of_week: day, beat_area: area, target_calls: calls
  }, { onConflict: 'rep_id,day_of_week' });

  if (error) notify(error.message, true);
  else { notify('Weekly Beat Plan assigned for ' + day + '!'); e.target.reset(); loadBeatPlans(); }
}

async function loadBeatPlans() {
  const myRank = ROLE_META[currentProfile.role]?.rank || 0;
  const juniors = visibleProfiles.filter(p => p.id !== currentProfile.id && (ROLE_META[p.role]?.rank || 0) < myRank && ['sales_rep', 'senior_sales'].includes(p.role));
  const bpSel = document.getElementById('bpRep');
  if (bpSel) bpSel.innerHTML = juniors.map(j => '<option value="' + j.id + '">' + j.full_name + '</option>').join('');

  const { data: beats } = await sb.from('beat_plans').select('*').order('day_of_week');
  const list = beats || [];

  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayName = days[new Date().getDay()];
  const myTodayBeat = list.find(b => b.rep_id === currentProfile.id && b.day_of_week === todayName);
  const todayBeatBox = document.getElementById('todayBeatHighlight');
  if (todayBeatBox) {
    todayBeatBox.textContent = myTodayBeat
      ? 'Today (' + todayName + ') Assigned Beat: ' + myTodayBeat.beat_area + ' (Target: ' + myTodayBeat.target_calls + ' calls)'
      : 'Today (' + todayName + '): Open Market / General Beat';
  }

  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));
  const tbody = document.getElementById('beatPlansTable');
  if (tbody) {
    tbody.innerHTML = list.map(b =>
      '<tr><td><strong>' + (nameMap[b.rep_id] || 'Rep') + '</strong></td><td>' + b.day_of_week + '</td><td>' + b.beat_area + '</td><td>' + b.target_calls + ' calls</td></tr>'
    ).join('') || '<tr><td colspan="4">No weekly beat plans assigned yet.</td></tr>';
  }
}

// Dual Template Print Engine:
// 1) Distributor Proforma Invoice (uses Distributor's Name, GSTIN & Address — NOT Medistore)
// 2) Medistore Company Tax Invoice (uses Medistore Company Header, GSTIN, Address & Dispatch Details)
async function printFullGstInvoice(orderObj, partyObj) {
  const { data: items } = await sb.from('order_items').select('*').eq('order_id', orderObj.id);
  const prodMap = Object.fromEntries(allProducts.map(p => [p.id, p]));

  const isDistProforma = orderObj.order_channel === 'retail_via_distributor';
  const issuerTitle = orderObj.issuer_header_name || (isDistProforma ? 'AUTHORIZED DISTRIBUTOR (PROFORMA)' : 'MEDISTORE — TAMZ GROUP');
  const issuerAddr = orderObj.issuer_address || (isDistProforma ? 'Local Distributor Territory' : 'Siliguri, West Bengal');
  const issuerGst = orderObj.issuer_gstin || 'As Applicable';
  const docTypeLabel = isDistProforma ? 'DISTRIBUTOR PROFORMA / RETAIL ESTIMATE' : 'COMPANY GST TAX INVOICE';

  const grandTotal = Number(orderObj.total_amount || 0);
  const discPct = Number(orderObj.discount_pct || 0);
  const discAmt = Number(orderObj.discount_amount || 0);
  const gstTotal = Number(orderObj.gst_amount || 0);
  const taxableTotal = Number(orderObj.taxable_amount || (grandTotal - gstTotal));
  const isInterState = orderObj.supply_type === 'inter_state';

  const taxColumnsHeader = isInterState ? '<th>IGST</th>' : '<th>CGST</th><th>SGST</th>';

  const itemRowsHtml = (items && items.length > 0)
    ? items.map((it, idx) => {
        const pr = prodMap[it.product_id] || { name: 'Product', hsn_code: '3004', gst_pct: 12 };
        const lineNet = Number(it.line_total || 0);
        const gPct = Number(pr.gst_pct || 12);
        const lineTaxable = pr.tax_mode === 'inclusive' ? (lineNet / (1 + gPct / 100)) : (Number(it.rate) * Number(it.qty));
        const lineGst = lineNet - lineTaxable;
        const taxCells = isInterState
          ? '<td>₹' + lineGst.toFixed(2) + ' (' + gPct + '%)</td>'
          : '<td>₹' + (lineGst / 2).toFixed(2) + '</td><td>₹' + (lineGst / 2).toFixed(2) + '</td>';

        return '<tr><td>' + (idx + 1) + '</td><td>' + pr.name + '</td><td>' + (pr.hsn_code || '3004') + '</td><td>' + it.qty + '</td><td>₹' + Number(it.rate).toFixed(2) + '</td><td>₹' + lineTaxable.toFixed(2) + '</td>' + taxCells + '<td><strong>₹' + lineNet.toFixed(2) + '</strong></td></tr>';
      }).join('')
    : '<tr><td>1</td><td>Supply Items</td><td>3004</td><td>1</td><td>₹' + taxableTotal.toFixed(2) + '</td><td>₹' + taxableTotal.toFixed(2) + '</td>' + (isInterState ? '<td>₹' + gstTotal.toFixed(2) + '</td>' : '<td>₹' + (gstTotal / 2).toFixed(2) + '</td><td>₹' + (gstTotal / 2).toFixed(2) + '</td>') + '<td><strong>₹' + grandTotal.toFixed(2) + '</strong></td></tr>';

  const dStr = new Date(orderObj.created_at).toLocaleDateString('en-IN');
  const dueStr = orderObj.due_date ? new Date(orderObj.due_date).toLocaleDateString('en-IN') : 'Against Delivery';
  const colSpanCount = isInterState ? 6 : 7;

  const w = window.open('', '_blank', 'width=920,height=760');
  w.document.write(
    '<html><head><title>' + docTypeLabel + ' ' + (orderObj.bill_no || orderObj.order_no) + '</title>' +
    '<style>body{font-family:system-ui,sans-serif;padding:24px;color:#0f172a;} .box{border:2px solid #064e3b;padding:22px;border-radius:10px;} ' +
    'h1{color:#064e3b;margin:0;font-size:21px;} .flex{display:flex;justify-content:space-between;gap:16px;} ' +
    'table{width:100%;border-collapse:collapse;margin-top:14px;font-size:12.5px;} th,td{border:1px solid #94a3b8;padding:7px;text-align:left;} th{background:#ecfdf5;}</style></head><body>' +
    '<div class="box"><div class="flex"><div><h1>' + issuerTitle + '</h1><p style="margin:3px 0;font-size:13px;">' + issuerAddr + '<br>GSTIN: <strong>' + issuerGst + '</strong></p></div>' +
    '<div style="text-align:right;font-size:13px;"><strong>' + docTypeLabel + '</strong><br>Bill / Ref No: <strong>' + (orderObj.bill_no || orderObj.order_no) + '</strong><br>Order Ref: ' + orderObj.order_no + '<br>Date: ' + dStr + '</div></div><hr/>' +
    '<div class="flex" style="font-size:13px;"><div><strong>Billed To:</strong><br>' + (partyObj.shop_name || 'Client') + '<br>' + (partyObj.address || '') + '<br>Phone: ' + (partyObj.phone || '') + '<br>GSTIN: <strong>' + (partyObj.gst_no || 'URP') + '</strong></div>' +
    '<div style="text-align:right;"><strong>Terms & Dispatch:</strong><br>Supply: ' + (isInterState ? 'Inter-State (IGST)' : 'Intra-State (CGST+SGST)') + '<br>Credit: ' + (orderObj.credit_days || 0) + ' Days (Due: ' + dueStr + ')<br>Dispatch: ' + (orderObj.dispatch_details || orderObj.dispatch_info || 'Standard') + '</div></div>' +
    (orderObj.applied_scheme ? '<p style="background:#fef3c7;padding:6px 10px;border-radius:6px;font-size:12.5px;margin-top:10px;"><strong>Applied Scheme / Offer:</strong> ' + orderObj.applied_scheme + '</p>' : '') +
    '<table><thead><tr><th>#</th><th>Product Description</th><th>HSN</th><th>Qty</th><th>Rate</th><th>Taxable</th>' + taxColumnsHeader + '<th>Net Total</th></tr></thead>' +
    '<tbody>' + itemRowsHtml + '</tbody>' +
    '<tfoot>' +
      (discPct > 0 ? '<tr><th colspan="' + colSpanCount + '" style="text-align:right;">Trade Discount (' + discPct + '%)</th><th colspan="2">− ₹' + discAmt.toFixed(2) + '</th></tr>' : '') +
      '<tr><th colspan="' + colSpanCount + '" style="text-align:right;">Grand Total Payable</th><th colspan="2">₹' + grandTotal.toFixed(2) + '</th></tr>' +
    '</tfoot></table>' +
    '<p style="text-align:right;margin-top:26px;font-size:13px;"><strong>Authorized Signatory — ' + issuerTitle + '</strong></p></div>' +
    '<script>window.print();<\/script></body></html>'
  );
  w.document.close();
}

function sendWhatsAppBillReminder(phone, shopName, billNo, orderNo, amount, dueDate, payStatus) {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (!digits || digits.length < 10) { notify('Valid 10-digit mobile number not found.', true); return; }
  const waPhone = digits.length === 10 ? '91' + digits : digits;
  const dueText = dueDate ? new Date(dueDate).toLocaleDateString('en-IN') : 'Upon Delivery';
  const msg =
    'Hello ' + shopName + ',\nGreetings from *Medistore (Tamz Group)*.\n\n' +
    '*Bill & Payment Update:*\n• Bill/Order: *' + (billNo || orderNo) + '*\n• Net Amount: *₹' + amount + '*\n• Due Date: *' + dueText + '*\n• Status: *' + (payStatus || 'unpaid').toUpperCase() + '*\n\nThank you!';
  window.open('https://' + 'wa.me/' + waPhone + '?text=' + encodeURIComponent(msg), '_blank');
}

async function updateManualPaymentStatus(orderId, newPayStatus) {
  const { error } = await sb.from('orders').update({
    payment_status: newPayStatus,
    manual_payment_note: 'Marked ' + newPayStatus.toUpperCase() + ' manually on ' + new Date().toLocaleDateString('en-IN')
  }).eq('id', orderId);
  if (error) notify(error.message, true);
  else { notify('Payment status updated to ' + newPayStatus.toUpperCase() + '!'); if (typeof loadOperationsDesk === 'function') loadOperationsDesk(); }
}
