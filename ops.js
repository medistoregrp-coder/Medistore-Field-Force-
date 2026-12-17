async function initOperationsModule() {
  if (!currentProfile) return;
  const r = currentProfile.role;

  const isAcc = ['super_admin', 'vp', 'local_admin', 'accounts_manager', 'accounts'].includes(r);
  const isLog = ['super_admin', 'vp', 'local_admin', 'logistics_manager', 'logistics'].includes(r);
  const isDist = ['stockist', 'channel_partner'].includes(r);

  if (isAcc || isLog || isDist) {
    document.getElementById('navOps').classList.remove('hidden');
  }
  if (isAcc) document.getElementById('accountsDeskCard').classList.remove('hidden');
  if (isLog) document.getElementById('logisticsDeskCard').classList.remove('hidden');
  if (isDist) document.getElementById('distributorDeskCard').classList.remove('hidden');

  if (isAcc || isLog || isDist) {
    await loadOperationsDesk();
  }
}

async function loadOperationsDesk() {
  const { data: orders } = await sb.from('orders').select('*').order('created_at', { ascending: false }).limit(50);
  const list = orders || [];

  const partyInfoMap = {};
  for (const o of list) {
    if (!partyInfoMap[o.party_id]) {
      const { data: pInfo } = await sb.rpc('get_order_party_summary', { p_id: o.party_id });
      partyInfoMap[o.party_id] = pInfo || { shop_name: 'Party', phone: '', address: '', gst_no: '—', transport_name: '—' };
    }
  }

  // 1. Accounts Billing & Manual Credit Ageing Desk
  const accTbody = document.getElementById('accountsTable');
  if (accTbody) {
    const wholesaleOrders = list.filter(o => o.order_channel === 'direct_wholesale_accounts');
    if (wholesaleOrders.length === 0) {
      accTbody.innerHTML = '<tr><td colspan="5">No wholesale/distributor orders in billing queue.</td></tr>';
    } else {
      accTbody.innerHTML = wholesaleOrders.map(o => {
        const p = partyInfoMap[o.party_id];
        const isOverdue = o.due_date && o.payment_status !== 'paid' && new Date(o.due_date) < new Date();
        const dueLabel = o.due_date ? new Date(o.due_date).toLocaleDateString('en-IN') : '—';

        let actionHtml = '';
        if (o.accounts_status === 'pending') {
          actionHtml =
            '<input id="billInput_' + o.id + '" type="text" placeholder="Medistore Bill #" style="width:120px;padding:4px 6px;margin-right:4px;" />' +
            '<select id="creditDays_' + o.id + '" style="width:95px;padding:4px 6px;margin-right:4px;">' +
              '<option value="0">0 Days (Cash)</option><option value="15">15 Days</option><option value="21">21 Days</option><option value="30" selected>30 Days</option><option value="45">45 Days</option>' +
            '</select>' +
            '<button class="btn-sm btn-view" onclick="approveAndBillOrder(\'' + o.id + '\')">Issue GST Bill</button>' +
            '<button class="btn-sm btn-del" onclick="rejectOrderBill(\'' + o.id + '\')">Reject</button>';
        } else {
          const orderJson = encodeURIComponent(JSON.stringify(o));
          const partyJson = encodeURIComponent(JSON.stringify(p));
          actionHtml =
            '<strong>Bill: ' + (o.bill_no || '—') + '</strong> (Due: ' + dueLabel + ')' +
            (isOverdue ? ' <span class="badge disabled">OVERDUE</span>' : '') + '<br>' +
            '<button class="btn-sm btn-view" onclick="printFullGstInvoice(JSON.parse(decodeURIComponent(\'' + orderJson + '\')), JSON.parse(decodeURIComponent(\'' + partyJson + '\')))">GST PDF</button>' +
            '<button class="btn-sm btn-warn" onclick="sendWhatsAppBillReminder(\'' + (p.phone || '') + '\',\'' + (p.shop_name || '').replace(/'/g, '') + '\',\'' + (o.bill_no || '') + '\',\'' + o.order_no + '\',\'' + o.total_amount + '\',\'' + (o.due_date || '') + '\',\'' + (o.payment_status || 'unpaid') + '\')">📲 WhatsApp</button>' +
            '<select onchange="updateManualPaymentStatus(\'' + o.id + '\', this.value)" style="width:95px;padding:3px 5px;font-size:11px;">' +
              '<option value="unpaid"' + (o.payment_status === 'unpaid' ? ' selected' : '') + '>Unpaid</option>' +
              '<option value="partial"' + (o.payment_status === 'partial' ? ' selected' : '') + '>Partial</option>' +
              '<option value="paid"' + (o.payment_status === 'paid' ? ' selected' : '') + '>Paid (Manual)</option>' +
            '</select>';
        }

        return '<tr>' +
          '<td><strong>' + o.order_no + '</strong>' + (o.hand_bill_no ? '<br><small>Hand: ' + o.hand_bill_no + '</small>' : '') + '</td>' +
          '<td>' + p.shop_name + '<br><small>GST: ' + (p.gst_no || '—') + '</small></td>' +
          '<td>₹' + o.total_amount + '</td>' +
          '<td><span class="badge ' + (o.payment_status === 'paid' ? 'online' : 'wholesale') + '">' + (o.payment_status || o.accounts_status) + '</span></td>' +
          '<td>' + actionHtml + '</td>' +
          '</tr>';
      }).join('');
    }
  }

  // 2. Logistics Dispatch Desk
  const logTbody = document.getElementById('logisticsTable');
  if (logTbody) {
    const dispatchOrders = list.filter(o => o.accounts_status === 'billed' || o.order_channel === 'retail_via_distributor');
    if (dispatchOrders.length === 0) {
      logTbody.innerHTML = '<tr><td colspan="4">No billed orders ready for dispatch.</td></tr>';
    } else {
      logTbody.innerHTML = dispatchOrders.map(o => {
        const p = partyInfoMap[o.party_id];
        const controls = o.logistics_status !== 'delivered'
          ? '<input id="lrInput_' + o.id + '" type="text" placeholder="LR / Vehicle No." value="' + (o.dispatch_info || '') + '" style="width:130px;padding:4px 6px;margin-right:4px;" />' +
            '<button class="btn-sm btn-warn" onclick="updateDispatchStatus(\'' + o.id + '\', \'dispatched\')">Dispatch</button>' +
            '<button class="btn-sm btn-view" onclick="updateDispatchStatus(\'' + o.id + '\', \'delivered\')">Delivered</button>'
          : '<small style="color:#047857">Delivered (' + (o.dispatch_info || 'Done') + ')</small>';

        return '<tr>' +
          '<td><strong>' + o.order_no + '</strong><br><small>Bill: ' + (o.bill_no || 'Distributor Bill') + '</small></td>' +
          '<td>' + p.shop_name + ' (' + (p.address || '') + ')<br><small>Transport: ' + (p.transport_name || 'Local') + '</small></td>' +
          '<td><span class="badge ' + (o.logistics_status === 'delivered' ? 'online' : 'retail') + '">' + o.logistics_status + '</span></td>' +
          '<td>' + controls + '</td>' +
          '</tr>';
      }).join('');
    }
  }

  // 3. Distributor Portal (Isolated to their assigned retail orders + WhatsApp reminder)
  const distTbody = document.getElementById('distributorOrdersTable');
  if (distTbody) {
    const distOrders = list.filter(o => o.distributor_id === currentProfile.id);
    if (distOrders.length === 0) {
      distTbody.innerHTML = '<tr><td colspan="5">No retail orders assigned to your distributorship yet.</td></tr>';
    } else {
      distTbody.innerHTML = distOrders.map(o => {
        const p = partyInfoMap[o.party_id];
        const waBtn = '<button class="btn-sm btn-warn" onclick="sendWhatsAppBillReminder(\'' + (p.phone || '') + '\',\'' + (p.shop_name || '').replace(/'/g, '') + '\',\'' + (o.bill_no || '') + '\',\'' + o.order_no + '\',\'' + o.total_amount + '\',\'\',\'' + (o.payment_status || 'unpaid') + '\')">📲 WhatsApp</button>';
        const actionHtml = !o.bill_no
          ? '<input id="distBill_' + o.id + '" type="text" placeholder="Dist. Bill #" style="width:110px;padding:4px 6px;margin-right:4px;" />' +
            '<button class="btn-sm btn-view" onclick="distributorIssueBill(\'' + o.id + '\')">Save Bill</button>'
          : (o.logistics_status !== 'delivered'
              ? '<button class="btn-sm btn-view" onclick="updateDispatchStatus(\'' + o.id + '\', \'delivered\')">Mark Delivered</button>' + waBtn
              : '✓ Delivered ' + waBtn);

        return '<tr>' +
          '<td><strong>' + o.order_no + '</strong></td>' +
          '<td>' + p.shop_name + '<br><small>' + (p.phone || '') + '</small></td>' +
          '<td>₹' + o.total_amount + '</td>' +
          '<td>' + (o.bill_no ? 'Bill: ' + o.bill_no : 'Unbilled') + ' (' + o.logistics_status + ')</td>' +
          '<td>' + actionHtml + '</td>' +
          '</tr>';
      }).join('');
    }
  }
}

async function approveAndBillOrder(orderId) {
  const billVal = document.getElementById('billInput_' + orderId).value.trim();
  const cDays = parseInt(document.getElementById('creditDays_' + orderId).value) || 0;
  if (!billVal) { notify('Please enter a Medistore Bill Number first.', true); return; }

  const due = new Date();
  due.setDate(due.getDate() + cDays);

  const { error } = await sb.from('orders').update({
    bill_no: billVal,
    credit_days: cDays,
    due_date: due.toISOString().split('T')[0],
    payment_status: cDays === 0 ? 'paid' : 'unpaid',
    accounts_status: 'billed',
    billed_by: currentProfile.id,
    billed_at: new Date().toISOString()
  }).eq('id', orderId);

  if (error) notify(error.message, true);
  else {
    notify('Medistore GST Bill #' + billVal + ' issued (' + cDays + ' days credit)!');
    loadOperationsDesk();
    loadOrders();
  }
}

async function rejectOrderBill(orderId) {
  if (!confirm('Reject this wholesale order?')) return;
  const { error } = await sb.from('orders').update({ accounts_status: 'rejected' }).eq('id', orderId);
  if (error) notify(error.message, true);
  else { notify('Order rejected.'); loadOperationsDesk(); }
}

async function updateDispatchStatus(orderId, newStatus) {
  const lrInput = document.getElementById('lrInput_' + orderId);
  const dispatchText = lrInput ? lrInput.value.trim() : null;
  const updates = { logistics_status: newStatus, dispatched_by: currentProfile.id };
  if (dispatchText) updates.dispatch_info = dispatchText;
  if (newStatus === 'delivered') updates.delivered_at = new Date().toISOString();

  const { error } = await sb.from('orders').update(updates).eq('id', orderId);
  if (error) notify(error.message, true);
  else {
    notify('Delivery status updated to ' + newStatus.toUpperCase() + '!');
    loadOperationsDesk();
    loadOrders();
  }
}

async function distributorIssueBill(orderId) {
  const billVal = document.getElementById('distBill_' + orderId).value.trim();
  if (!billVal) { notify('Enter your Distributor Bill Number.', true); return; }

  const { error } = await sb.from('orders').update({
    bill_no: billVal,
    accounts_status: 'billed',
    logistics_status: 'dispatched'
  }).eq('id', orderId);

  if (error) notify(error.message, true);
  else {
    notify('Distributor Bill #' + billVal + ' recorded!');
    loadOperationsDesk();
    loadOrders();
  }
}
