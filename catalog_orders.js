let orderCart = [];

function handleCatalogUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 1800 * 1024) {
    notify('Please upload a JPG/PNG/PDF smaller than 1.8 MB or paste a link.', true);
    e.target.value = '';
    return;
  }
  pendingCatalogType = file.type.includes('pdf') ? 'pdf' : 'image';
  const reader = new FileReader();
  reader.onload = () => { pendingCatalogDataUrl = reader.result; };
  reader.readAsDataURL(file);
}

function openCatalogPreviewModal(prodId) {
  const pr = allProducts.find(p => p.id === prodId);
  if (!pr || !pr.catalog_url) { notify('No image or brochure attached for this product.', true); return; }

  document.getElementById('catModalTitle').textContent = pr.name + ' (' + pr.sector + ')';
  document.getElementById('catModalDesc').textContent = pr.product_details || '';
  const body = document.getElementById('catModalBody');

  if (pr.catalog_url.startsWith('data:application/pdf') || pr.catalog_url.toLowerCase().endsWith('.pdf')) {
    body.innerHTML = '<iframe src="' + pr.catalog_url + '" style="width:100%;height:460px;border:none;border-radius:8px;"></iframe>';
  } else {
    body.innerHTML = '<img src="' + pr.catalog_url + '" alt="' + pr.name + '" style="max-width:100%;max-height:460px;border-radius:10px;display:block;margin:0 auto;" />';
  }
  document.getElementById('catalogModal').classList.remove('hidden');
}

function closeCatalogModal() {
  document.getElementById('catalogModal').classList.add('hidden');
}

function previewProductFormula() {
  const mrp = parseFloat(document.getElementById('prMrp')?.value) || 0;
  const gst = parseFloat(document.getElementById('prGst')?.value) || 0;
  const mode = document.getElementById('prTaxMode')?.value || 'exclusive';
  const retInput = document.getElementById('prRetail');
  const distInput = document.getElementById('prDist');

  if (mrp > 0 && retInput && !retInput.dataset.manual) {
    const calcRet = (mrp * 0.80).toFixed(2);
    const calcDist = (Number(calcRet) * 0.90).toFixed(2);
    retInput.value = calcRet;
    distInput.value = calcDist;
  }
  const dVal = parseFloat(distInput?.value) || 0;
  const preview = document.getElementById('productFormulaPreview');
  if (preview) {
    const netDist = mode === 'exclusive' ? (dVal * (1 + gst / 100)).toFixed(2) : dVal.toFixed(2);
    preview.textContent = 'GST ' + gst + '% (' + mode.toUpperCase() + ') | Net Distributor Landing w/ GST: ₹' + netDist;
  }
}

async function loadProducts() {
  const { data } = await sb.from('products').select('*').eq('is_active', true).order('name');
  allProducts = data || [];

  const oProd = document.getElementById('oProduct');
  if (oProd) {
    oProd.innerHTML = allProducts.map(pr =>
      '<option value="' + pr.id + '">[' + pr.sector + '] ' + pr.name + ' (GST ' + (pr.gst_pct || 12) + '%)</option>'
    ).join('');
  }

  renderFilteredCatalog();
  updateOrderRate();
}

function renderFilteredCatalog() {
  const catFilter = document.getElementById('catalogCategoryFilter')?.value || 'all';
  const searchTxt = (document.getElementById('catalogSearchInput')?.value || '').toLowerCase().trim();
  const r = currentProfile.role;
  const isVpOrSuper = ['super_admin', 'vp'].includes(r);
  const isHr = r === 'hr';
  const isRestrictedClientOrLog = ['channel_partner', 'stockist', 'logistics', 'logistics_manager'].includes(r);

  const filtered = allProducts.filter(pr => {
    const matchCat = catFilter === 'all' || (pr.sector || '').toLowerCase() === catFilter.toLowerCase();
    const matchTxt = !searchTxt || (pr.name || '').toLowerCase().includes(searchTxt) || (pr.product_details || '').toLowerCase().includes(searchTxt);
    return matchCat && matchTxt;
  });

  const tbody = document.getElementById('productsTable');
  if (!tbody) return;
  if (filtered.length === 0) { tbody.innerHTML = '<tr><td colspan="7">No products match this filter.</td></tr>'; return; }

  tbody.innerHTML = filtered.map(pr => {
    const catBtn = pr.catalog_url
      ? '<button type="button" class="btn-sm btn-view" onclick="openCatalogPreviewModal(\'' + pr.id + '\')">View Pic / PDF</button>'
      : '—';
    const delBtn = isVpOrSuper ? '<button class="btn-sm btn-del" onclick="removeProduct(\'' + pr.id + '\')">Remove</button>' : '—';
    const gstText = (pr.gst_pct || 12) + '% (' + (pr.tax_mode === 'inclusive' ? 'Incl.' : '+GST') + ')';

    // Strict Rate & Scheme visibility rules:
    // HR sees MRP ONLY; Partners/Logistics see Retail Rate ONLY (no schemes); Internal Sales/Admin/Accounts see full rate card & schemes
    let rateCol = 'MRP: ₹' + pr.mrp;
    if (!isHr) {
      rateCol += '<br>Ret: ₹' + pr.retail_rate;
      if (!isRestrictedClientOrLog) rateCol += ' | Dist: ₹' + pr.distributor_rate;
    }
    const schemeCol = (isHr || isRestrictedClientOrLog) ? '—' : '<span class="badge wholesale">' + (pr.active_scheme || 'No Scheme') + '</span>';

    return '<tr>' +
      '<td><span class="badge retail">' + pr.sector + '</span><br><small>HSN: ' + (pr.hsn_code || '3004') + '</small></td>' +
      '<td><strong>' + pr.name + '</strong><br><small style="color:#475569;">' + (pr.product_details || 'Standard Pack') + '</small></td>' +
      '<td>' + rateCol + '</td>' +
      '<td><strong>' + gstText + '</strong></td>' +
      '<td>' + schemeCol + '</td>' +
      '<td>' + catBtn + '</td>' +
      '<td>' + delBtn + '</td>' +
      '</tr>';
  }).join('');
}

async function addProduct(e) {
  e.preventDefault();
  const manualUrl = document.getElementById('prCatalogUrl').value.trim();
  const finalCatalog = pendingCatalogDataUrl || manualUrl || null;

  const { error } = await sb.from('products').insert({
    company_id: currentProfile.company_id,
    sector: document.getElementById('prSector').value,
    sku_code: document.getElementById('prSku').value.trim(),
    hsn_code: document.getElementById('prHsn').value.trim() || '3004',
    name: document.getElementById('prName').value.trim(),
    product_details: document.getElementById('prDetails').value.trim() || null,
    active_scheme: document.getElementById('prScheme').value.trim() || null,
    unit: document.getElementById('prUnit').value.trim(),
    mrp: parseFloat(document.getElementById('prMrp').value),
    retail_rate: parseFloat(document.getElementById('prRetail').value),
    distributor_rate: parseFloat(document.getElementById('prDist').value),
    gst_pct: parseFloat(document.getElementById('prGst').value) || 12,
    tax_mode: document.getElementById('prTaxMode').value,
    master_stock_qty: parseInt(document.getElementById('prStock').value) || 0,
    catalog_url: finalCatalog,
    catalog_type: pendingCatalogType || (manualUrl ? 'pdf' : null)
  });

  if (error) notify(error.message, true);
  else {
    notify('Product, GST formula & catalog added!');
    pendingCatalogDataUrl = null;
    document.getElementById('prRetail').dataset.manual = '';
    e.target.reset();
    loadProducts();
  }
}

async function removeProduct(prodId) {
  if (!confirm('Remove this product from catalog?')) return;
  const { error } = await sb.from('products').update({ is_active: false }).eq('id', prodId);
  if (error) notify(error.message, true);
  else { notify('Product removed.'); loadProducts(); }
}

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
  const picBtn = document.getElementById('btnOrderProdPreview');
  if (!prod || !box) return;

  if (picBtn) {
    picBtn.classList.toggle('hidden', !prod.catalog_url);
    picBtn.onclick = () => openCatalogPreviewModal(prod.id);
  }
  if (!party) return;

  const isWholesale = ['wholesale', 'distributor'].includes(party.business_type);
  const rate = isWholesale ? Number(prod.distributor_rate) : Number(prod.retail_rate);
  const gstPct = Number(prod.gst_pct || 12);
  const calc = computeLineGst(rate, qty, gstPct, prod.tax_mode || 'exclusive');
  box.textContent = 'Base: ₹' + rate + ' × ' + qty + ' | Taxable: ₹' + calc.taxable.toFixed(2) + ' + GST (' + gstPct + '%): ₹' + calc.gstAmt.toFixed(2) + ' = Net ₹' + calc.netTotal.toFixed(2);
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

  orderCart.push({ product_id: prod.id, name: prod.name, qty: qty, rate: rate, gst_pct: gstPct, taxable: calc.taxable, gst_amt: calc.gstAmt, line_total: calc.netTotal });
  renderOrderCart();
}

function removeCartItem(index) {
  orderCart.splice(index, 1);
  renderOrderCart();
}

function renderOrderCart() {
  const tbody = document.getElementById('orderCartTable');
  const totalEl = document.getElementById('orderCartGrandTotal');
  if (!tbody) return;
  if (orderCart.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4">Cart empty — add multiple items or submit single item directly.</td></tr>';
    if (totalEl) totalEl.textContent = '₹0.00';
    return;
  }
  let grand = 0;
  tbody.innerHTML = orderCart.map((item, idx) => {
    grand += item.line_total;
    return '<tr><td>' + item.name + '</td><td>' + item.qty + '</td><td>₹' + item.line_total.toFixed(2) + '</td><td><button type="button" class="btn-sm btn-del" onclick="removeCartItem(' + idx + ')">✕</button></td></tr>';
  }).join('');
  if (totalEl) totalEl.textContent = '₹' + grand.toFixed(2);
}

async function submitOrder(e) {
  e.preventDefault();
  const party = allParties.find(p => p.id === document.getElementById('oParty').value);
  if (!party) return;
  if (orderCart.length === 0) { addItemToOrderCart(); if (orderCart.length === 0) return; }

  const isWholesale = ['wholesale', 'distributor'].includes(party.business_type);
  const totTaxable = orderCart.reduce((s, it) => s + it.taxable, 0);
  const totGst = orderCart.reduce((s, it) => s + it.gst_amt, 0);
  const grandTotal = orderCart.reduce((s, it) => s + it.line_total, 0);

  const { data: order, error } = await sb.from('orders').insert({
    company_id: currentProfile.company_id,
    party_id: party.id,
    sales_rep_id: currentProfile.id,
    distributor_id: isWholesale ? null : party.assigned_distributor_id,
    order_channel: isWholesale ? 'direct_wholesale_accounts' : 'retail_via_distributor',
    supply_type: document.getElementById('oSupplyType')?.value || 'intra_state',
    hand_bill_no: document.getElementById('oHandBill').value.trim() || null,
    taxable_amount: totTaxable.toFixed(2),
    gst_amount: totGst.toFixed(2),
    total_amount: grandTotal.toFixed(2),
    notes: document.getElementById('oNotes').value.trim() || null
  }).select().single();

  if (error) { notify(error.message, true); return; }

  await sb.from('order_items').insert(orderCart.map(it => ({
    order_id: order.id, product_id: it.product_id, qty: it.qty, rate: it.rate, line_total: it.line_total.toFixed(2)
  })));

  notify('Order ' + order.order_no + ' booked (₹' + grandTotal.toFixed(2) + ')!');
  orderCart = [];
  renderOrderCart();
  e.target.reset();
  loadOrders();
}

async function loadOrders() {
  const { data } = await sb.from('orders').select('*').order('created_at', { ascending: false }).limit(25);
  const tbody = document.getElementById('ordersTable');
  if (!tbody) return;
  if (!data || data.length === 0) { tbody.innerHTML = '<tr><td colspan="5">No orders found.</td></tr>'; return; }

  const canDeleteMedistoreBill = ['super_admin', 'vp', 'accounts_manager', 'accounts'].includes(currentProfile.role);
  const partyObjMap = Object.fromEntries(allParties.map(p => [p.id, p]));

  tbody.innerHTML = data.map(o => {
    const pObj = partyObjMap[o.party_id] || { shop_name: 'Client', address: '', phone: '', gst_no: 'URP' };
    const orderJson = encodeURIComponent(JSON.stringify(o));
    const partyJson = encodeURIComponent(JSON.stringify(pObj));
    const printBtn = '<button class="btn-sm btn-view" onclick="printFullGstInvoice(JSON.parse(decodeURIComponent(\'' + orderJson + '\')), JSON.parse(decodeURIComponent(\'' + partyJson + '\')))">GST PDF</button>';
    const delBtn = canDeleteMedistoreBill ? '<button class="btn-sm btn-del" onclick="deleteMedistoreOrder(\'' + o.id + '\')">Del</button>' : '';

    return '<tr>' +
      '<td><strong>' + o.order_no + '</strong>' + (o.hand_bill_no ? '<br><small>Hand: ' + o.hand_bill_no + '</small>' : '') + '</td>' +
      '<td>' + pObj.shop_name + '</td>' +
      '<td>' + (o.bill_no ? '<strong style="color:#047857">Medistore #' + o.bill_no + '</strong>' : '<small>Pending Bill</small>') + '</td>' +
      '<td>₹' + o.total_amount + '<br><small>Tax: ₹' + (o.gst_amount || 0) + '</small></td>' +
      '<td>' + printBtn + delBtn + '</td>' +
      '</tr>';
  }).join('');
}

async function deleteMedistoreOrder(orderId) {
  if (!confirm('Delete this Medistore order/bill?')) return;
  const { error } = await sb.from('orders').delete().eq('id', orderId);
  if (error) notify(error.message, true);
  else { notify('Medistore bill deleted.'); loadOrders(); }
}
