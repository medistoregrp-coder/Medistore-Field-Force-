let orderCart = [];

function handleCatalogUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 1500 * 1024) {
    notify('Please upload a JPG/PNG/PDF smaller than 1.5 MB or paste a cloud link.', true);
    e.target.value = '';
    return;
  }
  pendingCatalogType = file.type.includes('pdf') ? 'pdf' : 'image';
  const reader = new FileReader();
  reader.onload = () => { pendingCatalogDataUrl = reader.result; };
  reader.readAsDataURL(file);
}

async function loadProducts() {
  const { data } = await sb.from('products').select('*').eq('is_active', true).order('name');
  allProducts = data || [];
  const isVpOrSuper = ['super_admin', 'vp'].includes(currentProfile.role);

  document.getElementById('oProduct').innerHTML = allProducts.map(pr =>
    '<option value="' + pr.id + '">[' + pr.sector + '] ' + pr.name + ' (' + pr.unit + ')</option>'
  ).join('');

  document.getElementById('productsTable').innerHTML = allProducts.map(pr => {
    const catLink = pr.catalog_url ? '<a href="' + pr.catalog_url + '" target="_blank" style="color:#059669;font-weight:800;">View Catalog ↗</a>' : '—';
    const delBtn = isVpOrSuper ? '<button class="btn-sm btn-del" onclick="removeProduct(\'' + pr.id + '\')">Remove</button>' : '—';
    return '<tr>' +
      '<td>' + pr.sector + '<br><small>' + (pr.sku_code || '') + ' | HSN: ' + (pr.hsn_code || '3004') + '</small></td>' +
      '<td><strong>' + pr.name + '</strong><br><small>Master Stock: ' + (pr.master_stock_qty || 0) + '</small></td>' +
      '<td>MRP: ₹' + pr.mrp + '<br>Ret: ₹' + pr.retail_rate + ' | Dist: ₹' + pr.distributor_rate + '</td>' +
      '<td>' + catLink + '</td>' +
      '<td>' + delBtn + '</td>' +
      '</tr>';
  }).join('');
  updateOrderRate();
}

async function addProduct(e) {
  e.preventDefault();
  const manualUrl = document.getElementById('prCatalogUrl').value.trim();
  const finalCatalog = pendingCatalogDataUrl || manualUrl || null;

  const { error } = await sb.from('products').insert({
    company_id: currentProfile.company_id,
    sector: document.getElementById('prSector').value,
    sku_code: document.getElementById('prSku').value.trim(),
    name: document.getElementById('prName').value.trim(),
    unit: document.getElementById('prUnit').value.trim(),
    mrp: parseFloat(document.getElementById('prMrp').value),
    retail_rate: parseFloat(document.getElementById('prRetail').value),
    distributor_rate: parseFloat(document.getElementById('prDist').value),
    master_stock_qty: parseInt(document.getElementById('prStock').value) || 0,
    catalog_url: finalCatalog,
    catalog_type: pendingCatalogType || (manualUrl ? 'pdf' : null)
  });

  if (error) notify(error.message, true);
  else {
    notify('Product & catalog added!');
    pendingCatalogDataUrl = null;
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

// --- MULTI-ITEM ORDER CART ---
function updateOrderRate() {
  const party = allParties.find(p => p.id === document.getElementById('oParty').value);
  const prod = allProducts.find(p => p.id === document.getElementById('oProduct').value);
  const qty = parseInt(document.getElementById('oQty').value) || 1;
  const box = document.getElementById('orderRoutingPreview');
  if (!party || !prod) return;

  const isWholesale = ['wholesale', 'distributor'].includes(party.business_type);
  const rate = isWholesale ? prod.distributor_rate : prod.retail_rate;
  const lineTotal = (rate * qty).toFixed(2);
  const routeTarget = isWholesale ? 'Routed to ACCOUNTS for Medistore GST Bill' : 'Routed to ASSIGNED DISTRIBUTOR';
  box.textContent = 'Selected Item: ₹' + rate + ' × ' + qty + ' = ₹' + lineTotal + ' | ' + routeTarget;
}

function addItemToOrderCart() {
  const party = allParties.find(p => p.id === document.getElementById('oParty').value);
  const prod = allProducts.find(p => p.id === document.getElementById('oProduct').value);
  const qty = parseInt(document.getElementById('oQty').value) || 1;
  if (!party || !prod) { notify('Select a client and product first.', true); return; }

  const isWholesale = ['wholesale', 'distributor'].includes(party.business_type);
  const rate = isWholesale ? Number(prod.distributor_rate) : Number(prod.retail_rate);

  const existing = orderCart.find(item => item.product_id === prod.id);
  if (existing) {
    existing.qty += qty;
    existing.line_total = existing.qty * existing.rate;
  } else {
    orderCart.push({
      product_id: prod.id,
      name: prod.name,
      unit: prod.unit,
      qty: qty,
      rate: rate,
      line_total: rate * qty
    });
  }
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
    tbody.innerHTML = '<tr><td colspan="4">Cart empty — click "+ Add Item to Cart" or submit single item directly.</td></tr>';
    if (totalEl) totalEl.textContent = '₹0.00';
    return;
  }

  let grand = 0;
  tbody.innerHTML = orderCart.map((item, idx) => {
    grand += item.line_total;
    return '<tr><td>' + item.name + '</td><td>' + item.qty + ' ' + item.unit + '</td><td>₹' + item.line_total.toFixed(2) + '</td>' +
      '<td><button type="button" class="btn-sm btn-del" onclick="removeCartItem(' + idx + ')">✕</button></td></tr>';
  }).join('');
  if (totalEl) totalEl.textContent = '₹' + grand.toFixed(2);
}

async function submitOrder(e) {
  e.preventDefault();
  const party = allParties.find(p => p.id === document.getElementById('oParty').value);
  if (!party) return;

  // If cart is empty, automatically use the currently selected dropdown item
  if (orderCart.length === 0) {
    addItemToOrderCart();
    if (orderCart.length === 0) return;
  }

  const isWholesale = ['wholesale', 'distributor'].includes(party.business_type);
  const grandTotal = orderCart.reduce((s, it) => s + it.line_total, 0);

  const { data: order, error } = await sb.from('orders').insert({
    company_id: currentProfile.company_id,
    party_id: party.id,
    sales_rep_id: currentProfile.id,
    distributor_id: isWholesale ? null : party.assigned_distributor_id,
    order_channel: isWholesale ? 'direct_wholesale_accounts' : 'retail_via_distributor',
    hand_bill_no: document.getElementById('oHandBill').value.trim() || null,
    total_amount: grandTotal,
    notes: document.getElementById('oNotes').value.trim() || null
  }).select().single();

  if (error) { notify(error.message, true); return; }

  const lineRows = orderCart.map(it => ({
    order_id: order.id,
    product_id: it.product_id,
    qty: it.qty,
    rate: it.rate,
    line_total: it.line_total
  }));

  await sb.from('order_items').insert(lineRows);
  notify('Multi-item Order ' + order.order_no + ' (' + orderCart.length + ' items, ₹' + grandTotal.toFixed(2) + ') booked!');
  orderCart = [];
  renderOrderCart();
  e.target.reset();
  loadOrders();
}

async function loadOrders() {
  const { data } = await sb.from('orders').select('*').order('created_at', { ascending: false }).limit(25);
  const tbody = document.getElementById('ordersTable');
  if (!data || data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5">No orders found in your queue.</td></tr>';
    return;
  }
  const canDeleteMedistoreBill = ['super_admin', 'vp', 'accounts_manager', 'accounts'].includes(currentProfile.role);
  const partyMap = Object.fromEntries(allParties.map(p => [p.id, p.shop_name]));

  tbody.innerHTML = data.map(o => {
    const pName = (partyMap[o.party_id] || 'Client').replace(/'/g, '');
    const dStr = new Date(o.created_at).toLocaleDateString('en-IN');
    const printBtn = '<button class="btn-sm btn-view" onclick="printMedistoreInvoice(\'' + o.order_no + '\',\'' + pName + '\',\'' + (o.bill_no || '') + '\',\'' + (o.hand_bill_no || '') + '\',\'' + o.total_amount + '\',\'' + dStr + '\')">PDF</button>';
    const delBtn = canDeleteMedistoreBill ? '<button class="btn-sm btn-del" onclick="deleteMedistoreOrder(\'' + o.id + '\')">Del</button>' : '';

    return '<tr>' +
      '<td><strong>' + o.order_no + '</strong>' + (o.hand_bill_no ? '<br><small>Hand Slip: ' + o.hand_bill_no + '</small>' : '') + '</td>' +
      '<td>' + pName + '</td>' +
      '<td>' + (o.bill_no ? '<strong style="color:#047857">Medistore #' + o.bill_no + '</strong>' : '<small>Pending Bill</small>') + '</td>' +
      '<td>₹' + o.total_amount + '</td>' +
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
