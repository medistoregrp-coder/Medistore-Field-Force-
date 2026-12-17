let orderCart = [];
let editingProductId = null;

function handleCatalogUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 2000 * 1024) { notify('Please upload an image/PDF under 2 MB.', true); e.target.value = ''; return; }
  pendingCatalogType = file.type.includes('pdf') ? 'pdf' : 'image';
  const reader = new FileReader();
  reader.onload = ev => {
    if (pendingCatalogType === 'pdf') { pendingCatalogDataUrl = ev.target.result; notify('PDF brochure attached!'); return; }
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 800 / img.width);
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      pendingCatalogDataUrl = canvas.toDataURL('image/jpeg', 0.82);
      const prevImg = document.getElementById('prImagePreview');
      if (prevImg) { prevImg.src = pendingCatalogDataUrl; prevImg.classList.remove('hidden'); }
      notify('Product image attached!');
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function previewProductFormula(forceRecalc) {
  const mrp = parseFloat(document.getElementById('prMrp')?.value) || 0;
  const gst = parseFloat(document.getElementById('prGst')?.value) || 0;
  const mode = document.getElementById('prTaxMode')?.value || 'exclusive';
  const retInput = document.getElementById('prRetail');
  const distInput = document.getElementById('prDist');

  if (mrp > 0 && retInput && distInput && (forceRecalc || !retInput.dataset.manual)) {
    const calcRet = (mrp * 0.80).toFixed(2);
    const calcDist = (Number(calcRet) * 0.90).toFixed(2);
    retInput.value = calcRet;
    distInput.value = calcDist;
  }
  const dVal = parseFloat(distInput?.value) || 0;
  const preview = document.getElementById('productFormulaPreview');
  if (preview) {
    const netDist = mode === 'exclusive' ? (dVal * (1 + gst / 100)).toFixed(2) : dVal.toFixed(2);
    preview.textContent = 'Auto Formula: Retail = MRP − 20% | Dist = Retail − 10% | GST ' + gst + '% (' + mode.toUpperCase() + ') → Net Dist Landing: ₹' + netDist;
  }
}

function openDataUrlInNewTab(dataUrl, title) {
  const w = window.open('', '_blank');
  if (!w) { notify('Allow popups to view image/PDF.', true); return; }
  if (dataUrl.startsWith('data:application/pdf')) {
    w.document.write('<iframe src="' + dataUrl + '" style="width:100%;height:100vh;border:none;"></iframe>');
  } else {
    w.document.write('<html><head><title>' + title + '</title></head><body style="margin:0;background:#0f172a;display:flex;justify-content:center;align-items:center;min-height:100vh;"><img src="' + dataUrl + '" style="max-width:96%;max-height:96vh;border-radius:10px;" /></body></html>');
  }
  w.document.close();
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
  const isVpOrSuper = ['super_admin', 'vp'].includes(currentProfile.role);

  const filtered = allProducts.filter(pr => {
    const matchCat = catFilter === 'all' || (pr.sector || '').toLowerCase() === catFilter.toLowerCase();
    const matchTxt = !searchTxt || (pr.name || '').toLowerCase().includes(searchTxt) || (pr.product_details || '').toLowerCase().includes(searchTxt) || (pr.active_scheme || '').toLowerCase().includes(searchTxt);
    return matchCat && matchTxt;
  });

  const tbody = document.getElementById('productsTable');
  if (!tbody) return;
  if (filtered.length === 0) { tbody.innerHTML = '<tr><td colspan="7">No products match this division/filter.</td></tr>'; return; }

  tbody.innerHTML = filtered.map(pr => {
    let mediaHtml = '—';
    if (pr.catalog_url) {
      if (pr.catalog_url.startsWith('data:image')) {
        mediaHtml = '<img src="' + pr.catalog_url + '" onclick="openDataUrlInNewTab(this.src, \'' + pr.name.replace(/'/g, '') + '\')" style="width:48px;height:48px;object-fit:cover;border-radius:8px;border:1px solid #10b981;cursor:pointer;" title="Click to enlarge" />';
      } else if (pr.catalog_url.startsWith('data:application/pdf')) {
        mediaHtml = '<button type="button" class="btn-sm btn-view" onclick="openDataUrlInNewTab(\'' + pr.catalog_url + '\', \'' + pr.name.replace(/'/g, '') + '\')">Open PDF</button>';
      } else {
        mediaHtml = '<a href="' + pr.catalog_url + '" target="_blank" style="color:#059669;font-weight:800;">View File ↗</a>';
      }
    }

    const actions = isVpOrSuper
      ? '<button type="button" class="btn-sm btn-warn" onclick="startEditProduct(\'' + pr.id + '\')">Edit</button>' +
        '<button type="button" class="btn-sm btn-del" onclick="removeProduct(\'' + pr.id + '\')">Del</button>'
      : '—';
    const gstText = (pr.gst_pct || 12) + '% (' + (pr.tax_mode === 'inclusive' ? 'Incl.' : '+GST') + ')';

    return '<tr>' +
      '<td><span class="badge retail">' + pr.sector + '</span><br><small>HSN: ' + (pr.hsn_code || '3004') + '</small></td>' +
      '<td><strong>' + pr.name + '</strong><br><small style="color:#475569;">' + (pr.product_details || 'Standard Pack') + '</small></td>' +
      '<td>MRP: ₹' + pr.mrp + '<br>Ret: ₹' + pr.retail_rate + ' | Dist: ₹' + pr.distributor_rate + '</td>' +
      '<td><strong>' + gstText + '</strong></td>' +
      '<td><span class="badge wholesale">' + (pr.active_scheme || 'No Scheme') + '</span></td>' +
      '<td>' + mediaHtml + '</td>' +
      '<td>' + actions + '</td>' +
      '</tr>';
  }).join('');
}

function startEditProduct(prodId) {
  const pr = allProducts.find(p => p.id === prodId);
  if (!pr) return;
  editingProductId = pr.id;
  document.getElementById('productFormHeading').textContent = 'Edit Product: ' + pr.name;
  document.getElementById('prSaveBtn').textContent = 'Update Product';
  document.getElementById('prCancelEditBtn').classList.remove('hidden');

  document.getElementById('prSector').value = pr.sector || 'Bitly';
  document.getElementById('prName').value = pr.name || '';
  document.getElementById('prDetails').value = pr.product_details || '';
  document.getElementById('prScheme').value = pr.active_scheme || '';
  document.getElementById('prSku').value = pr.sku_code || '';
  document.getElementById('prHsn').value = pr.hsn_code || '3004';
  document.getElementById('prMrp').value = pr.mrp || 0;
  document.getElementById('prUnit').value = pr.unit || 'Box';
  document.getElementById('prRetail').value = pr.retail_rate || 0;
  document.getElementById('prRetail').dataset.manual = '1';
  document.getElementById('prDist').value = pr.distributor_rate || 0;
  document.getElementById('prGst').value = String(pr.gst_pct ?? 12);
  document.getElementById('prTaxMode').value = pr.tax_mode || 'exclusive';
  document.getElementById('prStock').value = pr.master_stock_qty || 0;
  document.getElementById('prCatalogUrl').value = (pr.catalog_url && !pr.catalog_url.startsWith('data:')) ? pr.catalog_url : '';

  pendingCatalogDataUrl = pr.catalog_url || null;
  const prevImg = document.getElementById('prImagePreview');
  if (prevImg) {
    if (pr.catalog_url && pr.catalog_url.startsWith('data:image')) { prevImg.src = pr.catalog_url; prevImg.classList.remove('hidden'); }
    else prevImg.classList.add('hidden');
  }
  previewProductFormula(false);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function cancelEditProduct() {
  editingProductId = null;
  pendingCatalogDataUrl = null;
  document.getElementById('productFormHeading').textContent = 'Add Product (Formula + GST % + Details + Scheme) — VP & Super Admin Only';
  document.getElementById('prSaveBtn').textContent = 'Save Product, GST Formula & Scheme';
  document.getElementById('prCancelEditBtn').classList.add('hidden');
  document.getElementById('prRetail').dataset.manual = '';
  document.getElementById('prImagePreview')?.classList.add('hidden');
  document.getElementById('productForm').reset();
}

async function addProduct(e) {
  e.preventDefault();
  const manualUrl = document.getElementById('prCatalogUrl').value.trim();
  const finalCatalog = pendingCatalogDataUrl || manualUrl || null;

  const payload = {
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
    catalog_type: pendingCatalogType || (manualUrl ? 'pdf' : 'image')
  };

  const res = editingProductId
    ? await sb.from('products').update(payload).eq('id', editingProductId)
    : await sb.from('products').insert(payload);

  if (res.error) notify(res.error.message, true);
  else { notify(editingProductId ? 'Product updated!' : 'Product added!'); cancelEditProduct(); await loadProducts(); }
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
  } else {
    const gstAmt = gross * (gstPct / 100);
    return { taxable: gross, gstAmt: gstAmt, netTotal: gross + gstAmt };
  }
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

  // Auto-fill distributor billing details if retail order
  const distBox = document.getElementById('oDistBillingBox');
  if (distBox) {
    if (!isWholesale) {
      distBox.classList.remove('hidden');
      const distProf = visibleProfiles.find(u => u.id === party.assigned_distributor_id);
      if (distProf && !document.getElementById('oDistIssuerName').value) {
        document.getElementById('oDistIssuerName').value = distProf.full_name;
        document.getElementById('oDistIssuerAddr').value = distProf.territory || '';
      }
    } else {
      distBox.classList.add('hidden');
    }
  }

  if (prod.active_scheme && document.getElementById('oScheme') && !document.getElementById('oScheme').value) {
    document.getElementById('oScheme').value = prod.active_scheme;
  }

  const templateNote = isWholesale ? 'Template: Medistore Company Invoice' : 'Template: Distributor Proforma Invoice';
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

function removeCartItem(index) {
  orderCart.splice(index, 1);
  renderOrderCart();
}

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

  const discAmt = (subTotal * discPct) / 100;
  const netGrand = subTotal - discAmt;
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

  // For Retail orders: Store Distributor Proforma Header Details
  const distName = !isWholesale ? (document.getElementById('oDistIssuerName')?.value.trim() || null) : null;
  const distGst = !isWholesale ? (document.getElementById('oDistIssuerGst')?.value.trim() || null) : null;
  const distAddr = !isWholesale ? (document.getElementById('oDistIssuerAddr')?.value.trim() || null) : null;

  const { data: order, error } = await sb.from('orders').insert({
    company_id: currentProfile.company_id,
    party_id: party.id,
    sales_rep_id: currentProfile.id,
    distributor_id: isWholesale ? null : party.assigned_distributor_id,
    order_channel: isWholesale ? 'direct_wholesale_accounts' : 'retail_via_distributor',
    supply_type: document.getElementById('oSupplyType')?.value || 'intra_state',
    hand_bill_no: document.getElementById('oHandBill').value.trim() || null,
    discount_pct: discPct,
    discount_amount: discAmt.toFixed(2),
    applied_scheme: schemeText,
    issuer_header_name: distName,
    issuer_gstin: distGst,
    issuer_address: distAddr,
    taxable_amount: rawTaxable.toFixed(2),
    gst_amount: rawGst.toFixed(2),
    total_amount: grandTotal.toFixed(2),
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
  const { data } = await sb.from('orders').select('*').order('created_at', { ascending: false }).limit(25);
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
      '<td>' + printBtn + delBtn + '</td>' +
      '</tr>';
  }).join('');
}

async function deleteMedistoreOrder(orderId) {
  if (!confirm('Delete this order/bill?')) return;
  const { error } = await sb.from('orders').delete().eq('id', orderId);
  if (error) notify(error.message, true);
  else { notify('Bill deleted.'); loadOrders(); }
}
