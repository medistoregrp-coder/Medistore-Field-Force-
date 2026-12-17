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
  const { data: orders } = await sb.from('orders').select('*').order('created_at', { ascending: false }).limit(40);
  const list = orders || [];

  const partyInfoMap = {};
  for (const o of list) {
    if (!partyInfoMap[o.party_id]) {
      const { data: pInfo } = await sb.rpc('get_order_party_summary', { p_id: o.party_id });
      partyInfoMap[o.party_id] = pInfo || { shop_name: 'Party', address: '', gst_no: '—', transport_name: '—' };
    }
  }

  // 1. Accounts Table (Direct Wholesale / Distributor orders only)
  const accTbody = document.getElementById('accountsTable');
  if (accTbody) {
    const wholesaleOrders = list.filter(o => o.order_channel === 'direct_wholesale_accounts');
    if (wholesaleOrders.length === 0) {
      accTbody.innerHTML = '<tr><td colspan="5">No wholesale/distributor orders pending billing.</td></tr>';
    } else {
      accTbody.innerHTML = wholesaleOrders.map(o => {
        const p = partyInfoMap[o.party_id];
        const actionHtml = o.accounts_status === 'pending'
          ? '<input id="billInput_' + o.id + '" type="text" placeholder="Enter Bill No." style="width:130px;display:inline-block;margin-right:6px;padding:5px 8px;" />' +
            '<button class="btn-sm btn-view" onclick="approveAndBillOrder(\'' + o.id + '\')">Confirm & Bill</button>' +
            '<button class="btn-sm btn-del" onclick="rejectOrderBill(\'' + o.id + '\')">Reject</button>'
          : '<strong>Bill: ' + (o.bill_no || '—') + '</strong>';

        return '<tr>' +
          '<td><strong>' + o.order_no + '</strong><br><small>' + new Date(o.created_at).toLocaleDateString('en-IN') + '</small></td>' +
          '<td>' + p.shop_name + '<br><small>GST: ' + (p.gst_no || '—') + '</small></td>' +
          '<td>₹' + o.total_amount + '</td>' +
          '<td><span class="badge ' + (o.accounts_status === 'billed' ? 'online' : 'wholesale') + '">' + o.accounts_status + '</span></td>' +
          '<td>' + actionHtml + '</td>' +
          '</tr>';
      }).join('');
    }
  }

  // 2. Logistics Table (Billed wholesale orders + retail orders ready for dispatch)
  const logTbody = document.getElementById('logisticsTable');
  if (logTbody) {
    const dispatchOrders = list.filter(o => o.accounts_status === 'billed' || o.order_channel === 'retail_via_distributor');
    if (dispatchOrders.length === 0) {
      logTbody.innerHTML = '<tr><td colspan="4">No billed orders ready for dispatch.</td></tr>';
    } else {
      logTbody.innerHTML = dispatchOrders.map(o => {
        const p = partyInfoMap[o.party_id];
        const controls = o.logistics_status !== 'delivered'
          ? '<input id="lrInput_' + o.id + '" type="text" placeholder="LR / Vehicle No." value="' + (o.dispatch_info || '') + '" style="width:140px;display:inline-block;margin-right:6px;padding:5px 8px;" />' +
            '<button class="btn-sm btn-warn" onclick="updateDispatchStatus(\'' + o.id + '\', \'dispatched\')">Dispatch</button>' +
            '<button class="btn-sm btn-view" onclick="updateDispatchStatus(\'' + o.id + '\', \'delivered\')">Mark Delivered</button>'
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

  // 3. Distributor / Stockist Portal (Strictly their assigned retail orders)
  const distTbody = document.getElementById('distributorOrdersTable');
  if (distTbody) {
    const distOrders = list.filter(o => o.distributor_id === currentProfile.id);
    if (distOrders.length === 0) {
      distTbody.innerHTML = '<tr><td colspan="5">No retail orders assigned to your distributorship yet.</td></tr>';
    } else {
      distTbody.innerHTML = distOrders.map(o => {
        const p = partyInfoMap[o.party_id];
        const actionHtml = !o.bill_no
          ? '<input id="distBill_' + o.id + '" type="text" placeholder="Dist. Bill #" style="width:120px;display:inline-block;margin-right:6px;padding:5px 8px;" />' +
            '<button class="btn-sm btn-view" onclick="distributorIssueBill(\'' + o.id + '\')">Save Bill</button>'
          : (o.logistics_status !== 'delivered'
              ? '<button class="btn-sm btn-view" onclick="updateDispatchStatus(\'' + o.id + '\', \'delivered\')">Mark Delivered</button>'
              : '✓ Completed');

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
  if (!billVal) { notify('Please enter a Bill / Invoice Number first.', true); return; }

  const { error } = await sb.from('orders').update({
    bill_no: billVal,
    accounts_status: 'billed',
    billed_by: currentProfile.id,
    billed_at: new Date().toISOString()
  }).eq('id', orderId);

  if (error) notify(error.message, true);
  else {
    notify('Order confirmed & Bill #' + billVal + ' sent to Logistics!');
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
  const updates = {
    logistics_status: newStatus,
    dispatched_by: currentProfile.id
  };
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
