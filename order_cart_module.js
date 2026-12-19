let orderCart = [];
let selectedBillingDistributor = { id: null, name: '', gstin: '', address: '' };

function computeLineGst(baseRate, qty, gstPct, taxMode) {
  const gross = baseRate * qty;
  if (taxMode === 'inclusive') {
    const taxable = gross / (1 + gstPct / 100);
    return { taxable: taxable, gstAmt: gross - taxable, netTotal: gross };
  }
  const gstAmt = gross * (gstPct / 100);
  return { taxable: gross, gstAmt: gstAmt, netTotal: gross + gstAmt };
}

function getAllAvailableDistributors() {
  const list = [];
  // 1. Real Distributors from user_profiles (stockist / channel_partner)
  (visibleProfiles || []).filter(u => ['stockist', 'channel_partner'].includes(u.role) && u.is_active !== false).forEach(u => {
    const rawTerr = u.territory || '';
    const gstMatch = rawTerr.match(/GST[:\s]*([A-Z0-9]{15})/i);
    list.push({
      id: u.id,
      type: 'real',
      name: u.full_name,
      gstin: gstMatch ? gstMatch[1].toUpperCase() : 'URP / As Applicable',
      address: rawTerr || 'Assigned Territory'
    });
  });
  // 2. Real Distributors from parties table
  (allParties || []).filter(p => p.business_type === 'distributor' && p.is_active !== false).forEach(p => {
    if (!list.some(x => x.name.toLowerCase() === p.shop_name.toLowerCase())) {
      list.push({
        id: 'party_' + p.id,
        type: 'party_dist',
        name: p.shop_name,
        gstin: p.gst_no || 'URP / As Applicable',
        address: p.address || 'Local Market'
      });
    }
  });
  // 3. Dummy Distributors from appSettings
  const dummies = (typeof appSettings !== 'undefined' && Array.isArray(appSettings.dummy_distributors))
    ? appSettings.dummy_distributors
    : [
        { id: 'dummy_imphal', name: 'Imphal Valley Pharma Distributors (Dummy)', gstin: '14AABCI1234F1Z5', address: 'Thangal Bazar, Imphal, Manipur' },
        { id: 'dummy_siliguri', name: 'North Bengal Medico Agency (Dummy)', gstin: '19AABCN5678G1Z2', address: 'Sevoke Road, Siliguri, WB' }
      ];
  dummies.forEach(d => {
    list.push({ id: d.id, type: 'dummy', name: d.name, gstin: d.gstin || 'URP', address: d.address || '' });
  });
  return list;
}

function populateBillingDistributorDropdown(party) {
  const sel = document.getElementById('oDistSelect');
  if (!sel) return;
  const dists = getAllAvailableDistributors();
  const preferredId = party?.assigned_distributor_id || currentProfile?.paired_partner_id || '';

  sel.innerHTML = dists.map(d =>
    '<option value="' + d.id + '"' + (d.id === preferredId ? ' selected' : '') + '>' +
    (d.type === 'dummy' ? '[Dummy] ' : '[Assigned] ') + d.name + '</option>'
  ).join('');

  if (preferredId && dists.some(d => d.id === preferredId)) sel.value = preferredId;
  onSelectBillingDistributor();
}

function onSelectBillingDistributor() {
  const sel = document.getElementById('oDistSelect');
  const prev = document.getElementById('oDistLetterheadPreview');
  const dists = getAllAvailableDistributors();
  const chosen = dists.find(d => d.id === sel?.value) || dists[0] || { id: null, name: 'Authorized Distributor', gstin: 'URP', address: '' };
  selectedBillingDistributor = chosen;
  if (prev) {
    prev.innerHTML = '<strong>Bill Letterhead:</strong> ' + chosen.name + ' | <strong>GSTIN:</strong> ' + chosen.gstin + '<br><small>' + chosen.address + '</small>';
  }
}

function updateOrderRate() {
  const partySel = document.getElementById('oParty');
  const prodSel = document.getElementById('oProduct');
  if (partySel && partySel.options.length === 0 && allParties.length > 0) {
    const activeParties = allParties.filter(p => p.is_active !== false);
    partySel.innerHTML = activeParties.map(p => '<option value="' + p.id + '">' + p.shop_name + ' [' + (p.beat_day || 'Mon') + ' • ' + p.business_type.toUpperCase() + ']</option>').join('');
  }
  if (prodSel && prodSel.options.length === 0 && allProducts.length > 0) {
    prodSel.innerHTML = allProducts.map(pr => '<option value="' + pr.id + '">[' + pr.sector + '] ' + pr.name + ' (GST ' + (pr.gst_pct || 12) + '%)</option>').join('');
  }

  const party = allParties.find(p => p.id === partySel?.value);
  const prod = allProducts.find(p => p.id === prodSel?.value);
  const qty = parseInt(document.getElementById('oQty')?.value) || 1;
  const box = document.getElementById('orderRoutingPreview');
  if (!party || !prod || !box) return;

  const isWholesale = ['wholesale', 'distributor'].includes(party.business_type);
  const rate = isWholesale ? Number(prod.distributor_rate) : Number(prod.retail_rate);
  const gstPct = Number(prod.gst_pct || 12);
  const calc = computeLineGst(rate, qty, gstPct, prod.tax_mode || 'exclusive');

  const distBox = document.getElementById('oDistBillingBox');
  if (distBox) {
    if (!isWholesale) {
      distBox.classList.remove('hidden');
      populateBillingDistributorDropdown(party);
    } else {
      distBox.classList.add('hidden');
    }
  }

  if (prod.active_scheme && document.getElementById('oScheme') && !document.getElementById('oScheme').value) {
    document.getElementById('oScheme').value = prod.active_scheme;
  }

  const templateNote = isWholesale
    ? 'Wholesale Order → Sent to Accounts for Medistore Tax Invoice'
    : 'Retail Order → Direct Bill on ' + (selectedBillingDistributor.name || 'Distributor') + ' Letterhead';

  box.textContent = templateNote + ' | Rate: ₹' + rate + ' × ' + qty + ' + GST (' + gstPct + '%): ₹' + calc.gstAmt.toFixed(2) + ' = ₹' + calc.netTotal.toFixed(2);
  renderOrderCart();
}

function addItemToOrderCart() {
  const party = allParties.find(p => p.id === document.getElementById('oParty')?.value);
  const prod = allProducts.find(p => p.id === document.getElementById('oProduct')?.value);
  const qty = parseInt(document.getElementById('oQty')?.value) || 1;
  if (!party || !prod) { notify('Select an active client and product first.', true); return; }

  const isWholesale = ['wholesale', 'distributor'].includes(party.business_type);
  const rate = isWholesale ? Number(prod.distributor_rate) : Number(prod.retail_rate);
  const gstPct = Number(prod.gst_pct || 12);
  const calc = computeLineGst(rate, qty, gstPct, prod.tax_mode || 'exclusive');

  orderCart.push({
    product_id: prod.id, name: prod.name, hsn: prod.hsn_code || '3004',
    qty: qty, rate: rate, gst_pct: gstPct, taxable: calc.taxable, gst_amt: calc.gstAmt, line_total: calc.netTotal
  });
  renderOrderCart();
}

function removeCartItem(index) { orderCart.splice(index, 1); renderOrderCart(); }

function renderOrderCart() {
  const tbody = document.getElementById('orderCartTable');
  const totalEl = document.getElementById('orderCartGrandTotal');
  if (!tbody) return;
  const discPct = parseFloat(document.getElementById('oDiscountPct')?.value) || 0;

  if (orderCart.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4">Cart empty — add items or submit directly.</td></tr>';
    if (totalEl) totalEl.textContent = '₹0.00';
    return;
  }

  let subTotal = 0;
  tbody.innerHTML = orderCart.map((item, idx) => {
    subTotal += item.line_total;
    return '<tr><td>' + item.name + '<br><small>GST ' + item.gst_pct + '%</small></td><td>' + item.qty + '</td><td>₹' + item.line_total.toFixed(2) + '</td>' +
      '<td><button type="button" class="btn-sm btn-del" onclick="removeCartItem(' + idx + ')">×</button></td></tr>';
  }).join('');

  const netGrand = subTotal - ((subTotal * discPct) / 100);
  if (totalEl) totalEl.textContent = discPct > 0 ? '₹' + netGrand.toFixed(2) + ' (After ' + discPct + '% Disc.)' : '₹' + subTotal.toFixed(2);
}

async function submitOrder(e) {
  e.preventDefault();
  const party = allParties.find(p => p.id === document.getElementById('oParty')?.value);
  if (!party) { notify('Please select a client first.', true); return; }
  if (orderCart.length === 0) { addItemToOrderCart(); if (orderCart.length === 0) return; }

  const isWholesale = ['wholesale', 'distributor'].includes(party.business_type);
  const discPct = parseFloat(document.getElementById('oDiscountPct')?.value) || 0;
  const schemeText = document.getElementById('oScheme')?.value.trim() || null;

  const rawTaxable = orderCart.reduce((s, it) => s + it.taxable, 0);
  const rawGst = orderCart.reduce((s, it) => s + it.gst_amt, 0);
  const rawGross = orderCart.reduce((s, it) => s + it.line_total, 0);
  const discAmt = (rawGross * discPct) / 100;
  const grandTotal = rawGross - discAmt;

  // Use real UUID only if selected distributor is a user_profiles distributor; otherwise null (dummy/party distributor)
  const isRealUserDist = selectedBillingDistributor.type === 'real' && selectedBillingDistributor.id;
  const realDistId = (!isWholesale && isRealUserDist) ? selectedBillingDistributor.id : null;

  const distName = !isWholesale ? (selectedBillingDistributor.name || 'Authorized Distributor') : null;
  const distGst = !isWholesale ? (selectedBillingDistributor.gstin || 'URP') : null;
  const distAddr = !isWholesale ? (selectedBillingDistributor.address || '') : null;

  const { data: order, error } = await sb.from('orders').insert({
    company_id: currentProfile.company_id,
    party_id: party.id,
    sales_rep_id: currentProfile.id,
    distributor_id: realDistId,
    order_channel: isWholesale ? 'direct_wholesale_accounts' : 'retail_via_distributor',
    supply_type: document.getElementById('oSupplyType')?.value || 'intra_state',
    hand_bill_no: document.getElementById('oHandBill')?.value.trim() || null,
    discount_pct: discPct,
    discount_amount: discAmt.toFixed(2),
    applied_scheme: schemeText,
    issuer_header_name: distName,
    issuer_gstin: distGst,
    issuer_address: distAddr,
    taxable_amount: rawTaxable.toFixed(2),
    gst_amount: rawGst.toFixed(2),
    total_amount: grandTotal.toFixed(2),
    notes: document.getElementById('oNotes')?.value.trim() || null
  }).select().single();

  if (error) { notify(error.message, true); return; }

  await sb.from('order_items').insert(orderCart.map(it => ({
    order_id: order.id, product_id: it.product_id, qty: it.qty, rate: it.rate, line_total: it.line_total.toFixed(2)
  })));

  notify((isWholesale ? 'Wholesale Order ' : 'Distributor Bill ') + (order.order_no || '') + ' saved (₹' + grandTotal.toFixed(2) + ')!');
  orderCart = [];
  renderOrderCart();
  e.target.reset();
  updateOrderRate();
  loadOrders();
}

async function loadOrders() {
  updateOrderRate();
  const { data } = await sb.from('orders').select('*').order('created_at', { ascending: false }).limit(30);
  const tbody = document.getElementById('ordersTable');
  if (!tbody) return;
  if (!data || data.length === 0) { tbody.innerHTML = '<tr><td colspan="5">No orders found.</td></tr>'; return; }

  const canDeleteMedistoreBill = ['super_admin', 'vp', 'local_admin', 'accounts_manager', 'accounts'].includes(currentProfile.role);
  const partyObjMap = Object.fromEntries(allParties.map(p => [p.id, p]));

  tbody.innerHTML = data.map(o => {
    const pObj = partyObjMap[o.party_id] || { shop_name: 'Client', address: '', phone: '', gst_no: 'URP' };
    const orderJson = encodeURIComponent(JSON.stringify(o));
    const partyJson = encodeURIComponent(JSON.stringify(pObj));
    const btnLabel = o.order_channel === 'retail_via_distributor' ? 'Distributor Bill PDF' : 'Company GST PDF';
    const printBtn = '<button class="btn-sm btn-view" onclick="printFullGstInvoice(JSON.parse(decodeURIComponent(\'' + orderJson + '\')), JSON.parse(decodeURIComponent(\'' + partyJson + '\')))">' + btnLabel + '</button>';
    const delBtn = canDeleteMedistoreBill ? '<button class="btn-sm btn-del" onclick="deleteMedistoreOrder(\'' + o.id + '\')">Del</button>' : '';

    return '<tr>' +
      '<td><strong>' + (o.order_no || 'ORD') + '</strong>' + (o.hand_bill_no ? '<br><small>Hand: ' + o.hand_bill_no + '</small>' : '') + '</td>' +
      '<td>' + pObj.shop_name + (o.applied_scheme ? '<br><small style="color:#059669;">Scheme: ' + o.applied_scheme + '</small>' : '') + '</td>' +
      '<td>' + (o.bill_no ? '<strong style="color:#047857">Bill #' + o.bill_no + '</strong>' : '<small>' + (o.issuer_header_name || 'Pending Accounts Bill') + '</small>') + '</td>' +
      '<td>₹' + o.total_amount + (Number(o.discount_pct) > 0 ? '<br><small>Disc: ' + o.discount_pct + '%</small>' : '') + '</td>' +
      '<td>' + printBtn + delBtn + '</td></tr>';
  }).join('');
}

async function deleteMedistoreOrder(orderId) {
  if (!confirm('Delete this order/bill?')) return;
  const { error } = await sb.from('orders').delete().eq('id', orderId);
  if (error) notify(error.message, true); else { notify('Bill deleted.'); loadOrders(); }
}
