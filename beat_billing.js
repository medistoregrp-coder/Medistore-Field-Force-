async function initBeatAndBillingModule() {
  if (!currentProfile) return;
  const r = currentProfile.role;

  // Show Beat Plan Manager form to Senior Sales, Managers, Admins, VP, Super Admin
  const myRank = ROLE_META[r]?.rank || 0;
  if (myRank >= 40 && r !== 'hr') {
    const bpCard = document.getElementById('beatAssignCard');
    if (bpCard) bpCard.classList.remove('hidden');
  }

  await loadBeatPlans();
}

// --- 1. WEEKLY BEAT PLAN SCHEDULER ---
async function saveBeatPlan(e) {
  e.preventDefault();
  const repId = document.getElementById('bpRep').value;
  const day = document.getElementById('bpDay').value;
  const area = document.getElementById('bpArea').value.trim();
  const calls = parseInt(document.getElementById('bpCalls').value) || 10;

  const { error } = await sb.from('beat_plans').upsert({
    company_id: currentProfile.company_id,
    assigned_by: currentProfile.id,
    rep_id: repId,
    day_of_week: day,
    beat_area: area,
    target_calls: calls
  }, { onConflict: 'rep_id,day_of_week' });

  if (error) notify(error.message, true);
  else {
    notify('Weekly Beat Plan assigned for ' + day + '!');
    e.target.reset();
    loadBeatPlans();
  }
}

async function loadBeatPlans() {
  const myRank = ROLE_META[currentProfile.role]?.rank || 0;
  const juniors = visibleProfiles.filter(p => p.id !== currentProfile.id && (ROLE_META[p.role]?.rank || 0) < myRank && ['sales_rep', 'senior_sales'].includes(p.role));

  const bpSel = document.getElementById('bpRep');
  if (bpSel) {
    bpSel.innerHTML = juniors.map(j => '<option value="' + j.id + '">' + j.full_name + '</option>').join('');
  }

  const { data: beats } = await sb.from('beat_plans').select('*').order('day_of_week');
  const list = beats || [];

  // Show today's beat on top banner for the logged-in rep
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

// --- 2. FULL GST TAX INVOICE PRINT (WITH CGST/SGST & CREDIT DUE DATE) ---
function printFullGstInvoice(orderObj, partyObj) {
  const amt = Number(orderObj.total_amount || 0);
  const gstPct = 12;
  const taxable = (amt / (1 + gstPct / 100)).toFixed(2);
  const halfTax = ((amt - Number(taxable)) / 2).toFixed(2);
  const dStr = new Date(orderObj.created_at).toLocaleDateString('en-IN');
  const dueStr = orderObj.due_date ? new Date(orderObj.due_date).toLocaleDateString('en-IN') : 'Against Delivery';

  const w = window.open('', '_blank', 'width=850,height=720');
  w.document.write(
    '<html><head><title>Medistore GST Invoice ' + (orderObj.bill_no || orderObj.order_no) + '</title>' +
    '<style>body{font-family:system-ui,sans-serif;padding:28px;color:#0f172a;} .box{border:2px solid #064e3b;padding:24px;border-radius:10px;} ' +
    'h1{color:#064e3b;margin:0;font-size:22px;} .flex{display:flex;justify-content:space-between;gap:16px;} ' +
    'table{width:100%;border-collapse:collapse;margin-top:18px;font-size:13px;} th,td{border:1px solid #94a3b8;padding:9px;text-align:left;} th{background:#ecfdf5;}</style></head><body>' +
    '<div class="box"><div class="flex"><div><h1>MEDISTORE — TAMZ GROUP</h1><p style="margin:3px 0;">Pharma, Wellness & FMCG Distribution<br>Siliguri, West Bengal</p></div>' +
    '<div style="text-align:right;"><strong>TAX INVOICE / BILL</strong><br>Bill No: <strong>' + (orderObj.bill_no || 'PROFORMA') + '</strong><br>Order Ref: ' + orderObj.order_no + '<br>Date: ' + dStr + '</div></div><hr/>' +
    '<div class="flex"><div><strong>Billed To:</strong><br>' + (partyObj.shop_name || 'Client') + '<br>' + (partyObj.address || '') + '<br>Phone: ' + (partyObj.phone || '') + '<br>GSTIN: <strong>' + (partyObj.gst_no || 'URP') + '</strong></div>' +
    '<div style="text-align:right;"><strong>Credit & Payment Terms:</strong><br>Credit Period: ' + (orderObj.credit_days || 0) + ' Days<br>Due Date: <strong>' + dueStr + '</strong><br>Payment Status: <strong>' + (orderObj.payment_status || 'UNPAID').toUpperCase() + '</strong></div></div>' +
    '<table><thead><tr><th>Description</th><th>HSN</th><th>Taxable Value</th><th>CGST (6%)</th><th>SGST (6%)</th><th>Grand Total</th></tr></thead>' +
    '<tbody><tr><td>Pharmaceutical / Healthcare Goods (' + orderObj.order_no + ')</td><td>3004</td><td>₹' + taxable + '</td><td>₹' + halfTax + '</td><td>₹' + halfTax + '</td><td><strong>₹' + amt.toFixed(2) + '</strong></td></tr></tbody></table>' +
    '<p style="margin-top:26px;font-size:12px;color:#475569;">Subject to Siliguri Jurisdiction. This is a computer-generated Medistore GST Invoice.</p>' +
    '<p style="text-align:right;margin-top:30px;"><strong>Authorized Signatory — Medistore (Tamz Group)</strong></p></div>' +
    '<script>window.print();<\/script></body></html>'
  );
  w.document.close();
}

// --- 3. ONE-CLICK WHATSAPP BILL & CREDIT PAYMENT REMINDER ---
function sendWhatsAppBillReminder(phone, shopName, billNo, orderNo, amount, dueDate, payStatus) {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (!digits || digits.length < 10) {
    notify('Valid 10-digit mobile number not found for this party.', true);
    return;
  }
  const waPhone = digits.length === 10 ? '91' + digits : digits;
  const dueText = dueDate ? new Date(dueDate).toLocaleDateString('en-IN') : 'Upon Delivery';
  const statusUpper = (payStatus || 'unpaid').toUpperCase();

  const msg =
    'Hello ' + shopName + ',\n' +
    'Greetings from *Medistore (Tamz Group)*.\n\n' +
    '*Bill Update & Payment Reminder:*\n' +
    '• Bill / Order No: *' + (billNo || orderNo) + '*\n' +
    '• Invoice Amount: *₹' + amount + '*\n' +
    '• Credit Due Date: *' + dueText + '*\n' +
    '• Current Status: *' + statusUpper + '*\n\n' +
    'Kindly arrange payment on or before the due date. Thank you for your business!';

  const waUrl = 'https://' + 'wa.me/' + waPhone + '?text=' + encodeURIComponent(msg);
  window.open(waUrl, '_blank');
}

// --- 4. MANUAL CREDIT PAYMENT STATUS UPDATE (Accounts / VP / Super Admin) ---
async function updateManualPaymentStatus(orderId, newPayStatus) {
  const { error } = await sb.from('orders').update({
    payment_status: newPayStatus,
    manual_payment_note: 'Marked ' + newPayStatus.toUpperCase() + ' manually on ' + new Date().toLocaleDateString('en-IN')
  }).eq('id', orderId);

  if (error) notify(error.message, true);
  else {
    notify('Manual payment status updated to ' + newPayStatus.toUpperCase() + '!');
    if (typeof loadOperationsDesk === 'function') loadOperationsDesk();
    if (typeof loadOrders === 'function') loadOrders();
  }
}
