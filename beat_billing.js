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

  const clientSelect = document.getElementById('bpClients');
  const selectedClientIds = clientSelect
    ? Array.from(clientSelect.selectedOptions).map(opt => opt.value)
    : [];

  const { error } = await sb.from('beat_plans').upsert({
    company_id: currentProfile.company_id,
    assigned_by: currentProfile.id,
    rep_id: repId,
    day_of_week: day,
    beat_area: area,
    target_calls: calls,
    client_ids: selectedClientIds
  }, { onConflict: 'rep_id,day_of_week' });

  if (error) notify(error.message, true);
  else {
    notify('Weekly Beat Plan & Clients saved for ' + day + '!');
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

  const bpClientsSel = document.getElementById('bpClients');
  if (bpClientsSel) {
    bpClientsSel.innerHTML = allParties.map(p => '<option value="' + p.id + '">' + p.shop_name + ' (' + (p.address || p.business_type) + ')</option>').join('');
  }

  const { data: beats } = await sb.from('beat_plans').select('*').order('day_of_week');
  const list = beats || [];
  const partyMap = Object.fromEntries(allParties.map(p => [p.id, p]));
  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));

  // Today's Beat Highlight & Interactive Client Checklist on Tab 1
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayName = days[new Date().getDay()];
  const myTodayBeat = list.find(b => b.rep_id === currentProfile.id && b.day_of_week === todayName);
  const todayBeatBox = document.getElementById('todayBeatHighlight');
  const beatClientsList = document.getElementById('todayBeatClientsList');

  if (todayBeatBox) {
    if (myTodayBeat) {
      const cIds = myTodayBeat.client_ids || [];
      todayBeatBox.textContent = 'Today (' + todayName + ') Beat: ' + myTodayBeat.beat_area + ' • Target: ' + myTodayBeat.target_calls + ' calls (' + cIds.length + ' scheduled shops)';
      if (beatClientsList) {
        if (cIds.length > 0) {
          beatClientsList.classList.remove('hidden');
          beatClientsList.innerHTML = '<strong>Scheduled Shops Today:</strong> ' + cIds.map(cid => {
            const shop = partyMap[cid];
            if (!shop) return '';
            const safeName = shop.shop_name.replace(/'/g, '');
            return '<button type="button" class="btn-sm btn-warn" style="margin:4px 4px 0 0;" onclick="checkInClientVisit(\'' + cid + '\',\'' + safeName + '\')">📍 ' + shop.shop_name + '</button>';
          }).join('');
        } else {
          beatClientsList.classList.add('hidden');
        }
      }
    } else {
      todayBeatBox.textContent = 'Today (' + todayName + '): Open Market / General Beat';
      if (beatClientsList) beatClientsList.classList.add('hidden');
    }
  }

  const tbody = document.getElementById('beatPlansTable');
  if (tbody) {
    tbody.innerHTML = list.map(b => {
      const shopNames = (b.client_ids || []).map(cid => partyMap[cid]?.shop_name).filter(Boolean).join(', ');
      return '<tr><td><strong>' + (nameMap[b.rep_id] || 'Rep') + '</strong></td><td>' + b.day_of_week + '</td>' +
        '<td>' + b.beat_area + (shopNames ? '<br><small style="color:#047857">Shops: ' + shopNames + '</small>' : '') + '</td>' +
        '<td>' + b.target_calls + ' calls</td></tr>';
    }).join('') || '<tr><td colspan="4">No weekly beat plans assigned yet.</td></tr>';
  }
}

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

function sendWhatsAppBillReminder(phone, shopName, billNo, orderNo, amount, dueDate, payStatus) {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (!digits || digits.length < 10) { notify('Valid 10-digit mobile number not found.', true); return; }
  const waPhone = digits.length === 10 ? '91' + digits : digits;
  const dueText = dueDate ? new Date(dueDate).toLocaleDateString('en-IN') : 'Upon Delivery';
  const msg =
    'Hello ' + shopName + ',\nGreetings from *Medistore (Tamz Group)*.\n\n*Bill Update & Payment Reminder:*\n' +
    '• Bill / Order No: *' + (billNo || orderNo) + '*\n• Invoice Amount: *₹' + amount + '*\n' +
    '• Credit Due Date: *' + dueText + '*\n• Current Status: *' + (payStatus || 'unpaid').toUpperCase() + '*\n\nThank you for your business!';
  window.open('https://' + 'wa.me/' + waPhone + '?text=' + encodeURIComponent(msg), '_blank');
}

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
