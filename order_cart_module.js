let orderCart = [];

function computeLineGst(baseRate, qty, gstPct, taxMode) {
  const gross = baseRate * qty;
  if (taxMode === 'inclusive') {
    const taxable = gross / (1 + gstPct / 100);
    return { taxable: taxable, gstAmt: gross - taxable, netTotal: gross };
  }
  const gstAmt = gross * (gstPct / 100);
  return { taxable: gross, gstAmt: gstAmt, netTotal: gross + gstAmt };
}

function updateOrderRate() {
  const party = allParties.find(p => p.id === document.getElementById('oParty')?.value);
  const prod = allProducts.find(p => p.id === document.getElementById('oProduct')?.value);
  const qty = parseInt(document.getElementById('oQty')?.value) || 1;
  const box = document.getElementById('orderRoutingPreview');
  if (!party || !prod || !box) return;

  const isWholesale = ['wholesale', 'distributor'].includes(party.business_type);
  const rate = isWholesale ? Number(prod.distributor_rate) : Number(prod.retail_rate);
  const gstPct = Number(prod.gst_pct || 12);
  const calc = computeLineGst(rate, qty, gstPct, prod.tax_mode || 'exclusive');

  // Auto-select default Distributor whom the rep or retailer works under
  const distBox = document.getElementById('oDistBillingBox');
  if (distBox) {
    if (!isWholesale) {
      distBox.classList.remove('hidden');
      const defaultDistId = party.assigned_distributor_id || currentProfile.paired_partner_id;
      const distProf = visibleProfiles.find(u => u.id === defaultDistId);
      if (distProf) {
        document.getElementById('oDistIssuerName').value = distProf.full_name;
        if (distProf.territory && !document.getElementById('oDistIssuerAddr').value) {
          document.getElementById('oDistIssuerAddr').value = distProf.territory;
        }
      }
    } else distBox.classList.add('hidden');
  }

  if (prod.active_scheme && document.getElementById('oScheme')) {
    document.getElementById('oScheme').value = prod.active_scheme;
  }

  const templateNote = isWholesale ? 'Company Invoice (Medistore)' : 'Distributor Proforma (' + (document.getElementById('oDistIssuerName')?.value || 'Assigned Partner') + ')';
  box.textContent = templateNote + ' | Base: ₹' + rate + ' × ' + qty + ' + GST (' + gstPct + '%): ₹' + calc.gstAmt.toFixed(2) + ' = ₹' + calc.netTotal.toFixed(2);
  renderOrderCart();
}

function addItemToOrderCart() {
  const party = allParties.find(p => p.id === document.getElementById('oParty').value);
  const prod = allProducts.find(p => p.id === document.getElementById('oProduct').value);
  const qty = parseInt(document.getElementById('oQty').value) || 1;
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
      '<td><button type="button" class="btn-sm btn-del" onclick="removeCartItem(' + idx + ')">✕</button></td></tr>';
  }).join('');

  const netGrand = subTotal - ((subTotal * discPct) / 100);
  if (totalEl) totalEl.textContent = discPct > 0 ? '₹' + netGrand.toFixed(2) + ' (After ' + discPct + '% Disc.)' : '₹' + subTotal.toFixed(2);
}

async function submitOrder(e) {
  e.preventDefault();
  const party = allParties.find(p => p.id === document.getElementById('oParty').value);
  if (!party) return;
  if (orderCart.length === 0) { addItemToOrderCart(); if (orderCart.length === 0) return; }

  const isWholesale = ['wholesale', 'distributor'].includes(party.business_type);
  const discPct = parseFloat(document.getElementById('oDiscountPct')?.value) || 0;
  const schemeText = document.getElementById('oScheme')?.value.trim() || null;

  const rawTaxable = orderCart.reduce((s, it) => s + it.taxable, 0);
  const rawGst = orderCart.reduce((s, it) => s + it.gst_amt, 0);
  const rawGross = orderCart.reduce((s, it) => s + it.line_total, 0);
  const discAmt = (rawGross * discPct) / 100;
  const grandTotal = rawGross - discAmt;

  const defaultDistId = party.assigned_distributor_id || currentProfile.paired_partner_id || null;
  const distName = !isWholesale ? (document.getElementById('oDistIssuerName')?.value.trim() || null) : null;
  const distGst = !isWholesale ? (document.getElementById('oDistIssuerGst')?.value.trim() || null) : null;
  const distAddr = !isWholesale ? (document.getElementById('oDistIssuerAddr')?.value.trim() || null) : null;

  const { data: order, error } = await sb.from('orders').insert({
    company_id: currentProfile.company_id, party_id: party.id, sales_rep_id: currentProfile.id,
    distributor_id: isWholesale ? null : defaultDistId,
    order_channel: isWholesale ? 'direct_wholesale_accounts' : 'retail_via_distributor',
    supply_type: document.getElementById('oSupplyType')?.value || 'intra_state',
    hand_bill_no: document.getElementById('oHandBill').value.trim() || null,
    discount_pct: discPct, discount_amount: discAmt.toFixed(2), applied_scheme: schemeText,
    issuer_header_name: distName, issuer_gstin: distGst, issuer_address: distAddr,
    taxable_amount: rawTaxable.toFixed(2), gst_amount: rawGst.toFixed(2), total_amount: grandTotal.toFixed(2),
    notes: document.getElementById('oNotes').value.trim() || null
  }).select().single();

  if (error) { notify(error.message, true); return; }

  await sb.from('order_items').insert(orderCart.map(it => ({
    order_id: order.id, product_id: it.product_id, qty: it.qty, rate: it.rate, line_total: it.line_total.toFixed(2)
  })));

  notify((isWholesale ? 'Company Order ' : 'Distributor Proforma ') + order.order_no + ' saved (₹' + grandTotal.toFixed(2) + ')!');
  orderCart = []; renderOrderCart(); e.target.reset(); loadOrders();
}

async function loadOrders() {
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
    const btnLabel = o.order_channel === 'retail_via_distributor' ? 'Proforma PDF' : 'GST Bill PDF';
    const printBtn = '<button class="btn-sm btn-view" onclick="printFullGstInvoice(JSON.parse(decodeURIComponent(\'' + orderJson + '\')), JSON.parse(decodeURIComponent(\'' + partyJson + '\')))">' + btnLabel + '</button>';
    const delBtn = canDeleteMedistoreBill ? '<button class="btn-sm btn-del" onclick="deleteMedistoreOrder(\'' + o.id + '\')">Del</button>' : '';

    return '<tr>' +
      '<td><strong>' + o.order_no + '</strong>' + (o.hand_bill_no ? '<br><small>Hand: ' + o.hand_bill_no + '</small>' : '') + '</td>' +
      '<td>' + pObj.shop_name + (o.applied_scheme ? '<br><small style="color:#059669;">Scheme: ' + o.applied_scheme + '</small>' : '') + '</td>' +
      '<td>' + (o.bill_no ? '<strong style="color:#047857">Bill #' + o.bill_no + '</strong>' : '<small>' + (o.issuer_header_name ? 'Dist. Proforma' : 'Pending Bill') + '</small>') + '</td>' +
      '<td>₹' + o.total_amount + (Number(o.discount_pct) > 0 ? '<br><small>Disc: ' + o.discount_pct + '%</small>' : '') + '</td>' +
      '<td>' + printBtn + delBtn + '</td></tr>';
  }).join('');
}

async function deleteMedistoreOrder(orderId) {
  if (!confirm('Delete this order/bill?')) return;
  const { error } = await sb.from('orders').delete().eq('id', orderId);
  if (error) notify(error.message, true); else { notify('Bill deleted.'); loadOrders(); }
}
