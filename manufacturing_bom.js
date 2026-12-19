let mfgMaterialsList = [];
let mfgBomList = [];
let mfgBatchesCache = [];

function canAccessVpManufacturing() {
  return currentProfile && ['vp', 'super_admin'].includes(currentProfile.role);
}

async function initManufacturingModule() {
  const navBtn = document.getElementById('navMfg');
  const tabDiv = document.getElementById('tabMfg');
  if (!navBtn || !tabDiv) return;

  // Strictly VP & Super Admin ONLY
  if (!canAccessVpManufacturing()) {
    navBtn.classList.add('hidden');
    tabDiv.innerHTML = '';
    return;
  }

  navBtn.classList.remove('hidden');
  navBtn.textContent = '12. Manufacturing & Cost Sheet';
  tabDiv.className = '';

  tabDiv.innerHTML =
    '<div class="grid-2">' +
      // 1. RM & Packaging Stock Master
      '<div class="card">' +
        '<h2>1. Raw Material (RM) & Packaging Stock Master</h2>' +
        '<form onsubmit="saveMfgMaterial(event)">' +
          '<div class="row-2">' +
            '<div class="field"><label>Item Category *</label><select id="mmType"><option value="raw_material">Raw Material (Ingredient / Base)</option><option value="packaging">Packaging (Carton / Bottle / Label / Box)</option></select></div>' +
            '<div class="field"><label>Material / Carton Name *</label><input id="mmName" type="text" placeholder="e.g. Master Carton (12-Pack)" required /></div>' +
          '</div>' +
          '<div class="row-2">' +
            '<div class="field"><label>Unit *</label><select id="mmUnit"><option value="pcs">Pieces (pcs)</option><option value="kg">Kilograms (kg)</option><option value="gm">Grams (gm)</option><option value="ltr">Liters (ltr)</option><option value="ml">Milliliters (ml)</option><option value="roll">Rolls (roll)</option><option value="box">Boxes (box)</option></select></div>' +
            '<div class="field"><label>Cost Per Unit (₹) *</label><input id="mmCost" type="number" step="0.01" min="0" required /></div>' +
          '</div>' +
          '<div class="row-2">' +
            '<div class="field"><label>Add / Opening Stock Qty *</label><input id="mmQty" type="number" step="0.001" min="0" required /></div>' +
            '<div class="field"><label>Vendor / Supplier</label><input id="mmVendor" type="text" /></div>' +
          '</div>' +
          '<button type="submit" class="btn-primary">Save / Add to RM & Packaging Stock</button>' +
        '</form>' +
        '<div style="overflow-x:auto;margin-top:14px;">' +
          '<table><thead><tr><th>Type</th><th>RM / Packaging Item</th><th>In Stock</th><th>Rate/Unit</th><th>Stock Value</th><th>Action</th></tr></thead>' +
          '<tbody id="mfgMaterialsTable"></tbody></table>' +
        '</div>' +
      '</div>' +

      // 2. Product Recipe (BOM) Builder
      '<div class="card">' +
        '<h2>2. Product Recipe / BOM (RM + Cartons per 1 Unit)</h2>' +
        '<form onsubmit="addBomIngredient(event)">' +
          '<div class="field"><label>Select Finished Product *</label><select id="bomProductSelect" onchange="renderSelectedProductBom()"></select></div>' +
          '<div class="row-2">' +
            '<div class="field"><label>Select RM or Carton/Packaging *</label><select id="bomMaterialSelect"></select></div>' +
            '<div class="field"><label>Qty Needed For 1 Finished Unit *</label><input id="bomQtyPerUnit" type="number" step="0.0001" min="0.0001" placeholder="e.g. 0.0833 for 1/12 carton" required /></div>' +
          '</div>' +
          '<button type="submit" class="btn-checkpoint" style="width:100%;">+ Link RM / Packaging to Finished Product</button>' +
        '</form>' +
        '<div id="bomUnitCostSummary" class="alert" style="margin-top:10px;font-size:12.5px;">Select a finished product to view its recipe & cost breakdown.</div>' +
        '<div style="overflow-x:auto;margin-top:10px;">' +
          '<table><thead><tr><th>Type</th><th>Material / Carton</th><th>Qty / Unit</th><th>Cost / Unit</th><th>Del</th></tr></thead>' +
          '<tbody id="mfgBomTable"></tbody></table>' +
        '</div>' +
      '</div>' +
    '</div>' +

    // 3. Full Itemized Cost Sheet & Batch Production
    '<div class="card">' +
      '<h2>3. Full Itemized Cost Sheet, Transport & Profit Analysis (VP & Super Admin Only)</h2>' +
      '<form onsubmit="runAndSaveMfgBatch(event)">' +
        '<div class="row-2">' +
          '<div class="field"><label>Finished Product *</label><select id="mcProductSelect" onchange="recalcFullMfgCost(true)"></select></div>' +
          '<div class="field"><label>Batch No. *</label><input id="mcBatchNo" type="text" placeholder="e.g. BATCH-2026-01" required /></div>' +
        '</div>' +
        '<div class="row-2">' +
          '<div class="field"><label>Batch Production Qty (Units) *</label><input id="mcUnits" type="number" min="1" value="100" oninput="recalcFullMfgCost(false)" required /></div>' +
          '<div class="field"><label>Labor, Power & Factory Overhead / Unit (₹)</label><input id="mcLaborPerUnit" type="number" step="0.01" min="0" value="0" oninput="recalcFullMfgCost(false)" /></div>' +
        '</div>' +
        '<div class="row-2">' +
          '<div class="field"><label>Transport / Freight Cost / Unit (₹)</label><input id="mcTransportPerUnit" type="number" step="0.01" min="0" value="0" oninput="recalcFullMfgCost(false)" /></div>' +
          '<div class="field"><label>Selling Price / Unit (₹) (Net Rate)</label><input id="mcSellingPerUnit" type="number" step="0.01" min="0" value="0" oninput="recalcFullMfgCost(false)" /></div>' +
        '</div>' +

        // Live Itemized Cost Sheet Table
        '<div class="kyb-box" style="margin:12px 0;">' +
          '<h4>Live Applicable Cost Sheet (What & How Much Cost Applies)</h4>' +
          '<div style="overflow-x:auto;">' +
            '<table><thead><tr><th>Cost Head / Applicable Material</th><th>Qty Per Unit</th><th>Rate</th><th>Cost / Unit (₹)</th><th>Total Batch Cost (₹)</th></tr></thead>' +
            '<tbody id="liveItemizedCostSheetBody"></tbody></table>' +
          '</div>' +
          '<div id="fullCostBreakdownGrid" class="meta-grid" style="margin-top:12px;"></div>' +
        '</div>' +

        '<div class="row-2">' +
          '<div class="field"><label>Auto-Deduct RM & Cartons from Stock?</label><select id="mcDeductStock"><option value="yes">Yes — Deduct Used RM & Cartons from Stock</option><option value="no">No — Cost Simulation Only</option></select></div>' +
          '<div class="field"><label>Production / Cost Sheet Notes</label><input id="mcNotes" type="text" /></div>' +
        '</div>' +
        '<button type="submit" class="btn-primary">Save Batch & Lock Cost Sheet</button>' +
      '</form>' +

      '<h3 style="margin:18px 0 8px;font-size:14px;color:#064e3b;">Saved Production Cost Sheets</h3>' +
      '<div style="overflow-x:auto;">' +
        '<table><thead><tr><th>Batch & Product</th><th>Qty</th><th>RM + Pkg / Unit</th><th>Labor + Transport</th><th>Total Cost / Unit</th><th>Selling Price</th><th>Net Profit / Unit</th><th>Cost Sheet</th></tr></thead>' +
        '<tbody id="mfgBatchesTable"></tbody></table>' +
      '</div>' +
    '</div>';

  await loadAllMfgData();
}

async function loadAllMfgData() {
  if (!canAccessVpManufacturing()) return;
  const [matRes, bomRes, batchRes] = await Promise.all([
    sb.from('mfg_materials').select('*').order('material_type').order('name'),
    sb.from('mfg_product_bom').select('*'),
    sb.from('mfg_cost_batches').select('*').order('created_at', { ascending: false }).limit(40)
  ]);

  if (matRes.error) {
    notify('Manufacturing SQL tables missing in Supabase: ' + matRes.error.message, true);
    return;
  }

  mfgMaterialsList = matRes.data || [];
  mfgBomList = bomRes.data || [];
  mfgBatchesCache = batchRes.data || [];

  const prodOpts = (allProducts || []).map(p => '<option value="' + p.id + '">' + p.name + ' (Catalog Sell: ₹' + p.distributor_rate + ')</option>').join('');
  if (document.getElementById('bomProductSelect')) document.getElementById('bomProductSelect').innerHTML = prodOpts || '<option value="">-- Add Products in Catalog First --</option>';
  if (document.getElementById('mcProductSelect')) document.getElementById('mcProductSelect').innerHTML = prodOpts || '<option value="">-- Add Products in Catalog First --</option>';

  const matOpts = mfgMaterialsList.map(m =>
    '<option value="' + m.id + '">[' + (m.material_type === 'packaging' ? 'PKG/CARTON' : 'RAW MAT') + '] ' + m.name + ' (₹' + m.cost_per_unit + '/' + m.unit + ' • Stock: ' + m.stock_qty + ')</option>'
  ).join('');
  if (document.getElementById('bomMaterialSelect')) document.getElementById('bomMaterialSelect').innerHTML = matOpts || '<option value="">-- Add RM/Packaging on Left First --</option>';

  const matTbody = document.getElementById('mfgMaterialsTable');
  if (matTbody) {
    matTbody.innerHTML = mfgMaterialsList.map(m => {
      const val = (Number(m.stock_qty) * Number(m.cost_per_unit)).toFixed(2);
      const badge = m.material_type === 'packaging'
        ? '<span class="badge wholesale">Packaging / Carton</span>'
        : '<span class="badge retail">Raw Material</span>';
      return '<tr><td>' + badge + '</td><td><strong>' + m.name + '</strong><br><small>' + (m.supplier_name || '') + '</small></td>' +
        '<td><strong>' + m.stock_qty + ' ' + m.unit + '</strong></td><td>₹' + m.cost_per_unit + '</td><td>₹' + val + '</td>' +
        '<td><button type="button" class="btn-sm btn-del" onclick="deleteMfgMaterial(\'' + m.id + '\')">Del</button></td></tr>';
    }).join('') || '<tr><td colspan="6">No Raw Materials or Cartons added yet.</td></tr>';
  }

  const prodMap = Object.fromEntries((allProducts || []).map(p => [p.id, p.name]));
  const batchTbody = document.getElementById('mfgBatchesTable');
  if (batchTbody) {
    batchTbody.innerHTML = mfgBatchesCache.map(b => {
      const rmPkg = (Number(b.rm_cost_per_unit) + Number(b.pkg_cost_per_unit)).toFixed(2);
      const labTr = (Number(b.labor_overhead_per_unit) + Number(b.transport_cost_per_unit)).toFixed(2);
      const profColor = Number(b.net_profit_per_unit) >= 0 ? '#047857' : '#b91c1c';
      return '<tr><td><strong>' + b.batch_no + '</strong><br><small>' + (prodMap[b.product_id] || 'Product') + '</small></td>' +
        '<td>' + b.units_produced + '</td><td>₹' + rmPkg + '</td><td>₹' + labTr + '</td>' +
        '<td><strong>₹' + b.total_mfg_cost_per_unit + '</strong></td><td>₹' + b.selling_price_per_unit + '</td>' +
        '<td style="color:' + profColor + ';font-weight:800;">₹' + b.net_profit_per_unit + '</td>' +
        '<td><button type="button" class="btn-sm btn-view" onclick="printMfgCostSheet(\'' + b.id + '\')">Print Cost Sheet</button></td></tr>';
    }).join('') || '<tr><td colspan="8">No manufacturing cost sheets saved yet.</td></tr>';
  }

  renderSelectedProductBom();
  recalcFullMfgCost(true);
}

async function saveMfgMaterial(e) {
  e.preventDefault();
  if (!canAccessVpManufacturing()) return;
  const name = document.getElementById('mmName').value.trim();
  const type = document.getElementById('mmType').value;
  const unit = document.getElementById('mmUnit').value;
  const cost = parseFloat(document.getElementById('mmCost').value) || 0;
  const addQty = parseFloat(document.getElementById('mmQty').value) || 0;
  const vendor = document.getElementById('mmVendor').value.trim() || null;

  const existing = mfgMaterialsList.find(m => m.name.toLowerCase() === name.toLowerCase() && m.material_type === type);
  if (existing) {
    const newStock = Number(existing.stock_qty) + addQty;
    const { error } = await sb.from('mfg_materials').update({
      stock_qty: newStock, cost_per_unit: cost, supplier_name: vendor || existing.supplier_name, updated_at: new Date().toISOString()
    }).eq('id', existing.id);
    if (error) { notify(error.message, true); return; }
    notify('Updated stock & rate for ' + name + ' (Total: ' + newStock + ' ' + unit + ')');
  } else {
    const { error } = await sb.from('mfg_materials').insert({
      company_id: currentProfile.company_id, material_type: type, name, unit, stock_qty: addQty, cost_per_unit: cost, supplier_name: vendor
    });
    if (error) { notify(error.message, true); return; }
    notify('Added ' + name + ' to Manufacturing Stock!');
  }
  e.target.reset();
  await loadAllMfgData();
}

async function deleteMfgMaterial(id) {
  if (!confirm('Remove this RM / Packaging item?')) return;
  await sb.from('mfg_materials').delete().eq('id', id);
  await loadAllMfgData();
}

async function addBomIngredient(e) {
  e.preventDefault();
  if (!canAccessVpManufacturing()) return;
  const productId = document.getElementById('bomProductSelect').value;
  const materialId = document.getElementById('bomMaterialSelect').value;
  const qtyPerUnit = parseFloat(document.getElementById('bomQtyPerUnit').value) || 0;
  if (!productId || !materialId || qtyPerUnit <= 0) return;

  const { error } = await sb.from('mfg_product_bom').upsert({
    company_id: currentProfile.company_id, product_id: productId, material_id: materialId, qty_per_unit: qtyPerUnit
  }, { onConflict: 'product_id,material_id' });

  if (error) notify(error.message, true);
  else {
    notify('Linked RM / Carton to Finished Product recipe!');
    document.getElementById('bomQtyPerUnit').value = '';
    await loadAllMfgData();
    document.getElementById('bomProductSelect').value = productId;
    renderSelectedProductBom();
  }
}

function renderSelectedProductBom() {
  const pid = document.getElementById('bomProductSelect')?.value;
  const tbody = document.getElementById('mfgBomTable');
  const sumBox = document.getElementById('bomUnitCostSummary');
  if (!tbody || !pid) return;

  const matMap = Object.fromEntries(mfgMaterialsList.map(m => [m.id, m]));
  const items = mfgBomList.filter(b => b.product_id === pid);

  let rmCost = 0, pkgCost = 0;
  tbody.innerHTML = items.map(b => {
    const m = matMap[b.material_id];
    if (!m) return '';
    const lineCost = Number(b.qty_per_unit) * Number(m.cost_per_unit);
    if (m.material_type === 'packaging') pkgCost += lineCost;
    else rmCost += lineCost;

    return '<tr><td>' + (m.material_type === 'packaging' ? 'Packaging/Carton' : 'Raw Material') + '</td>' +
      '<td><strong>' + m.name + '</strong></td><td>' + b.qty_per_unit + ' ' + m.unit + '</td>' +
      '<td>₹' + lineCost.toFixed(2) + '</td>' +
      '<td><button type="button" class="btn-sm btn-del" onclick="removeBomIngredient(\'' + b.id + '\')">×</button></td></tr>';
  }).join('') || '<tr><td colspan="5">No RM or Cartons linked to this product yet.</td></tr>';

  if (sumBox) {
    sumBox.innerHTML = '<strong>1 Unit Material Breakdown:</strong> Raw Material Cost: <strong>₹' + rmCost.toFixed(2) +
      '</strong> + Packaging & Cartons: <strong>₹' + pkgCost.toFixed(2) + '</strong> = <strong>₹' + (rmCost + pkgCost).toFixed(2) + ' / unit</strong>';
  }
}

async function removeBomIngredient(bomId) {
  await sb.from('mfg_product_bom').delete().eq('id', bomId);
  await loadAllMfgData();
}

function getBomBreakdownForProduct(productId) {
  const matMap = Object.fromEntries(mfgMaterialsList.map(m => [m.id, m]));
  let rmCost = 0, pkgCost = 0;
  const lines = [];
  mfgBomList.filter(b => b.product_id === productId).forEach(b => {
    const m = matMap[b.material_id];
    if (!m) return;
    const c = Number(b.qty_per_unit) * Number(m.cost_per_unit);
    if (m.material_type === 'packaging') pkgCost += c;
    else rmCost += c;
    lines.push({
      type: m.material_type === 'packaging' ? 'Packaging / Carton' : 'Raw Material',
      name: m.name,
      qtyPerUnit: Number(b.qty_per_unit),
      unit: m.unit,
      rate: Number(m.cost_per_unit),
      costPerUnit: c
    });
  });
  return { rmCost, pkgCost, lines };
}

function recalcFullMfgCost(resetSellPrice) {
  const pid = document.getElementById('mcProductSelect')?.value;
  if (!pid) return;
  const prod = (allProducts || []).find(p => p.id === pid);
  const sellInput = document.getElementById('mcSellingPerUnit');
  if (prod && sellInput && resetSellPrice) {
    sellInput.value = prod.distributor_rate || 0;
  }

  const units = parseInt(document.getElementById('mcUnits')?.value) || 1;
  const labor = parseFloat(document.getElementById('mcLaborPerUnit')?.value) || 0;
  const transport = parseFloat(document.getElementById('mcTransportPerUnit')?.value) || 0;
  const sellPrice = parseFloat(sellInput?.value) || 0;

  const { rmCost, pkgCost, lines } = getBomBreakdownForProduct(pid);
  const totalMfgPerUnit = rmCost + pkgCost + labor + transport;
  const profitPerUnit = sellPrice - totalMfgPerUnit;
  const marginPct = sellPrice > 0 ? ((profitPerUnit / sellPrice) * 100).toFixed(1) : '0.0';
  const totalBatchCost = totalMfgPerUnit * units;
  const totalBatchProfit = profitPerUnit * units;

  const sheetBody = document.getElementById('liveItemizedCostSheetBody');
  if (sheetBody) {
    const matRows = lines.map(l =>
      '<tr><td><strong>[' + l.type + ']</strong> ' + l.name + '</td><td>' + l.qtyPerUnit + ' ' + l.unit + '</td><td>₹' + l.rate.toFixed(2) + '</td><td>₹' + l.costPerUnit.toFixed(2) + '</td><td>₹' + (l.costPerUnit * units).toFixed(2) + '</td></tr>'
    ).join('');

    const overheadRows =
      '<tr><td><strong>[Factory Overhead]</strong> Labor, Power & Processing</td><td>1 unit</td><td>₹' + labor.toFixed(2) + '</td><td>₹' + labor.toFixed(2) + '</td><td>₹' + (labor * units).toFixed(2) + '</td></tr>' +
      '<tr><td><strong>[Logistics]</strong> Transport & Freight Cost</td><td>1 unit</td><td>₹' + transport.toFixed(2) + '</td><td>₹' + transport.toFixed(2) + '</td><td>₹' + (transport * units).toFixed(2) + '</td></tr>' +
      '<tr style="background:#ecfdf5;"><th colspan="3">TOTAL APPLICABLE MANUFACTURING COST</th><th>₹' + totalMfgPerUnit.toFixed(2) + ' / unit</th><th>₹' + totalBatchCost.toFixed(2) + '</th></tr>';

    sheetBody.innerHTML = (matRows || '<tr><td colspan="5"><em>No RM/Cartons linked in Step 2 yet — showing Labor & Transport only.</em></td></tr>') + overheadRows;
  }

  const grid = document.getElementById('fullCostBreakdownGrid');
  if (grid) {
    grid.innerHTML =
      '<div class="meta-item"><small>RM + Packaging / Unit</small><span>₹' + rmCost.toFixed(2) + ' + ₹' + pkgCost.toFixed(2) + '</span></div>' +
      '<div class="meta-item"><small>Total Mfg + Transport / Unit</small><span>₹' + totalMfgPerUnit.toFixed(2) + '</span></div>' +
      '<div class="meta-item"><small>Net Profit / Unit (Margin)</small><span style="color:' + (profitPerUnit >= 0 ? '#047857' : '#b91c1c') + ';">₹' + profitPerUnit.toFixed(2) + ' (' + marginPct + '%)</span></div>' +
      '<div class="meta-item"><small>Batch Total Cost / Profit (' + units + ' u)</small><span>₹' + totalBatchCost.toFixed(0) + ' / ₹' + totalBatchProfit.toFixed(0) + '</span></div>';
  }
}

async function runAndSaveMfgBatch(e) {
  e.preventDefault();
  if (!canAccessVpManufacturing()) return;
  const pid = document.getElementById('mcProductSelect').value;
  const batchNo = document.getElementById('mcBatchNo').value.trim();
  const units = parseInt(document.getElementById('mcUnits').value) || 1;
  const labor = parseFloat(document.getElementById('mcLaborPerUnit').value) || 0;
  const transport = parseFloat(document.getElementById('mcTransportPerUnit').value) || 0;
  const sellPrice = parseFloat(document.getElementById('mcSellingPerUnit').value) || 0;
  const deduct = document.getElementById('mcDeductStock').value === 'yes';

  const { rmCost, pkgCost } = getBomBreakdownForProduct(pid);
  const totalMfgPerUnit = rmCost + pkgCost + labor + transport;
  const profitPerUnit = sellPrice - totalMfgPerUnit;

  if (deduct) {
    const bomItems = mfgBomList.filter(b => b.product_id === pid);
    for (const b of bomItems) {
      const mat = mfgMaterialsList.find(m => m.id === b.material_id);
      if (mat) {
        const usedQty = Number(b.qty_per_unit) * units;
        const remaining = Math.max(0, Number(mat.stock_qty) - usedQty);
        await sb.from('mfg_materials').update({ stock_qty: remaining, updated_at: new Date().toISOString() }).eq('id', mat.id);
      }
    }
  }

  const { error } = await sb.from('mfg_cost_batches').insert({
    company_id: currentProfile.company_id,
    batch_no: batchNo,
    product_id: pid,
    units_produced: units,
    rm_cost_per_unit: rmCost.toFixed(2),
    pkg_cost_per_unit: pkgCost.toFixed(2),
    labor_overhead_per_unit: labor.toFixed(2),
    transport_cost_per_unit: transport.toFixed(2),
    total_mfg_cost_per_unit: totalMfgPerUnit.toFixed(2),
    selling_price_per_unit: sellPrice.toFixed(2),
    net_profit_per_unit: profitPerUnit.toFixed(2),
    notes: document.getElementById('mcNotes').value.trim() || null,
    created_by: currentProfile.id
  });

  if (error) notify(error.message, true);
  else {
    notify('Cost Sheet & Batch ' + batchNo + ' saved!');
    e.target.reset();
    await loadAllMfgData();
  }
}

function printMfgCostSheet(batchId) {
  if (!canAccessVpManufacturing()) return;
  const b = mfgBatchesCache.find(x => x.id === batchId);
  if (!b) return;
  const prod = (allProducts || []).find(p => p.id === b.product_id);
  const { lines } = getBomBreakdownForProduct(b.product_id);
  const units = Number(b.units_produced) || 1;
  const marginPct = Number(b.selling_price_per_unit) > 0
    ? ((Number(b.net_profit_per_unit) / Number(b.selling_price_per_unit)) * 100).toFixed(1)
    : '0.0';

  const itemRows = lines.map(l =>
    '<tr><td>' + l.type + '</td><td>' + l.name + '</td><td>' + l.qtyPerUnit + ' ' + l.unit + '</td><td>₹' + l.rate.toFixed(2) + '</td><td>₹' + l.costPerUnit.toFixed(2) + '</td><td>₹' + (l.costPerUnit * units).toFixed(2) + '</td></tr>'
  ).join('');

  const html = '<!DOCTYPE html><html><head><title>Cost Sheet - ' + b.batch_no + '</title><style>' +
    'body{font-family:Arial,sans-serif;padding:24px;color:#0f172a;}h1{color:#064e3b;margin-bottom:4px;}table{width:100%;border-collapse:collapse;margin-top:14px;}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left;font-size:13px;}th{background:#f1f5f9;}.box{background:#ecfdf5;padding:12px;border-radius:8px;margin-top:14px;border:1px solid #10b981;}' +
    '</style></head><body>' +
    '<h1>MEDISTORE — CONFIDENTIAL MANUFACTURING COST SHEET</h1>' +
    '<p><strong>Access Level:</strong> VP & Super Admin Only | <strong>Batch No:</strong> ' + b.batch_no + ' | <strong>Date:</strong> ' + new Date(b.created_at).toLocaleDateString('en-IN') + '</p>' +
    '<p><strong>Finished Product:</strong> ' + (prod ? prod.name : 'Product') + ' | <strong>Batch Qty:</strong> ' + units + ' Units</p>' +
    '<table><thead><tr><th>Category</th><th>Applicable Material / Cost Head</th><th>Qty / Unit</th><th>Unit Rate</th><th>Cost / Unit</th><th>Total Batch Cost</th></tr></thead><tbody>' +
    itemRows +
    '<tr><td>Factory Overhead</td><td>Labor, Power & Processing</td><td>1 unit</td><td>₹' + b.labor_overhead_per_unit + '</td><td>₹' + b.labor_overhead_per_unit + '</td><td>₹' + (Number(b.labor_overhead_per_unit) * units).toFixed(2) + '</td></tr>' +
    '<tr><td>Logistics</td><td>Transport & Freight Cost</td><td>1 unit</td><td>₹' + b.transport_cost_per_unit + '</td><td>₹' + b.transport_cost_per_unit + '</td><td>₹' + (Number(b.transport_cost_per_unit) * units).toFixed(2) + '</td></tr>' +
    '</tbody></table>' +
    '<div class="box">' +
      '<strong>Total Manufacturing Cost / Unit:</strong> ₹' + b.total_mfg_cost_per_unit + ' &nbsp;|&nbsp; ' +
      '<strong>Selling Price / Unit:</strong> ₹' + b.selling_price_per_unit + ' &nbsp;|&nbsp; ' +
      '<strong>Net Profit / Unit:</strong> ₹' + b.net_profit_per_unit + ' (' + marginPct + '% Margin)<br>' +
      '<strong>Total Batch Cost:</strong> ₹' + (Number(b.total_mfg_cost_per_unit) * units).toFixed(2) + ' &nbsp;|&nbsp; ' +
      '<strong>Total Batch Net Profit:</strong> ₹' + (Number(b.net_profit_per_unit) * units).toFixed(2) +
    '</div>' +
    '<script>window.print();<\/script></body></html>';

  const w = window.open('', '_blank');
  if (w) { w.document.write(html); w.document.close(); }
}
