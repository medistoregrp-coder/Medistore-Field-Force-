let mfgMaterialsList = [];
let mfgBomList = [];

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
  navBtn.textContent = '12. Manufacturing & Costing (VP)';
  tabDiv.className = 'hidden';

  tabDiv.innerHTML =
    '<div class="grid-2">' +
      // 1. RM & Packaging Stock Master
      '<div class="card">' +
        '<h2>1. Raw Material (RM) & Packaging Stock Master</h2>' +
        '<form onsubmit="saveMfgMaterial(event)">' +
          '<div class="row-2">' +
            '<div class="field"><label>Item Category *</label><select id="mmType"><option value="raw_material">Raw Material (Ingredient / Base)</option><option value="packaging">Packaging (Carton / Bottle / Label / Box)</option></select></div>' +
            '<div class="field"><label>Material / Carton Name *</label><input id="mmName" type="text" placeholder="e.g. Master Corrugated Carton (12-Pack)" required /></div>' +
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

    // 3. Full Manufacturing Costing, Transport & Profit Simulator + Batch Runner
    '<div class="card">' +
      '<h2>3. Full Manufacturing Cost Analysis, Transport & Batch Production</h2>' +
      '<form onsubmit="runAndSaveMfgBatch(event)">' +
        '<div class="row-2">' +
          '<div class="field"><label>Finished Product *</label><select id="mcProductSelect" onchange="recalcFullMfgCost()"></select></div>' +
          '<div class="field"><label>Batch No. *</label><input id="mcBatchNo" type="text" placeholder="e.g. BATCH-2026-01" required /></div>' +
        '</div>' +
        '<div class="row-2">' +
          '<div class="field"><label>Batch Production Qty (Units) *</label><input id="mcUnits" type="number" min="1" value="100" oninput="recalcFullMfgCost()" required /></div>' +
          '<div class="field"><label>Labor, Power & Factory Overhead / Unit (₹)</label><input id="mcLaborPerUnit" type="number" step="0.01" min="0" value="0" oninput="recalcFullMfgCost()" /></div>' +
        '</div>' +
        '<div class="row-2">' +
          '<div class="field"><label>Transport / Freight Cost / Unit (₹)</label><input id="mcTransportPerUnit" type="number" step="0.01" min="0" value="0" oninput="recalcFullMfgCost()" /></div>' +
          '<div class="field"><label>Selling Price / Unit (₹) (Distributor / Net Rate)</label><input id="mcSellingPerUnit" type="number" step="0.01" min="0" value="0" oninput="recalcFullMfgCost()" /></div>' +
        '</div>' +
        '<div id="fullCostBreakdownGrid" class="meta-grid" style="margin:12px 0;"></div>' +
        '<div class="row-2">' +
          '<div class="field"><label>Auto-Deduct RM & Cartons from Stock?</label><select id="mcDeductStock"><option value="yes">Yes — Deduct Used RM & Cartons from Stock</option><option value="no">No — Cost Simulation Only</option></select></div>' +
          '<div class="field"><label>Production Notes</label><input id="mcNotes" type="text" /></div>' +
        '</div>' +
        '<button type="submit" class="btn-primary">Record Production Batch & Save Cost Sheet</button>' +
      '</form>' +
      '<div style="overflow-x:auto;margin-top:14px;">' +
        '<table><thead><tr><th>Batch & Product</th><th>Qty</th><th>RM + Pkg / Unit</th><th>Labor + Transport</th><th>Total Mfg Cost</th><th>Selling Price</th><th>Net Profit / Unit</th></tr></thead>' +
        '<tbody id="mfgBatchesTable"></tbody></table>' +
      '</div>' +
    '</div>';

  await loadAllMfgData();
}

async function loadAllMfgData() {
  if (!canAccessVpManufacturing()) return;
  const [{ data: mats }, { data: boms }, { data: batches }] = await Promise.all([
    sb.from('mfg_materials').select('*').order('material_type').order('name'),
    sb.from('mfg_product_bom').select('*'),
    sb.from('mfg_cost_batches').select('*').order('created_at', { ascending: false }).limit(30)
  ]);
  mfgMaterialsList = mats || [];
  mfgBomList = boms || [];

  // Populate dropdowns
  const prodOpts = (allProducts || []).map(p => '<option value="' + p.id + '">' + p.name + ' (Sell: ₹' + p.distributor_rate + ')</option>').join('');
  if (document.getElementById('bomProductSelect')) document.getElementById('bomProductSelect').innerHTML = prodOpts;
  if (document.getElementById('mcProductSelect')) document.getElementById('mcProductSelect').innerHTML = prodOpts;

  const matOpts = mfgMaterialsList.map(m =>
    '<option value="' + m.id + '">[' + (m.material_type === 'packaging' ? 'PKG/CARTON' : 'RAW MAT') + '] ' + m.name + ' (₹' + m.cost_per_unit + '/' + m.unit + ' • Stock: ' + m.stock_qty + ')</option>'
  ).join('');
  if (document.getElementById('bomMaterialSelect')) document.getElementById('bomMaterialSelect').innerHTML = matOpts;

  // Render RM & Packaging Stock Table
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

  // Render Production Cost History
  const prodMap = Object.fromEntries((allProducts || []).map(p => [p.id, p.name]));
  const batchTbody = document.getElementById('mfgBatchesTable');
  if (batchTbody) {
    batchTbody.innerHTML = (batches || []).map(b => {
      const rmPkg = (Number(b.rm_cost_per_unit) + Number(b.pkg_cost_per_unit)).toFixed(2);
      const labTr = (Number(b.labor_overhead_per_unit) + Number(b.transport_cost_per_unit)).toFixed(2);
      const profColor = Number(b.net_profit_per_unit) >= 0 ? '#047857' : '#b91c1c';
      return '<tr><td><strong>' + b.batch_no + '</strong><br><small>' + (prodMap[b.product_id] || 'Product') + '</small></td>' +
        '<td>' + b.units_produced + '</td><td>₹' + rmPkg + '</td><td>₹' + labTr + '</td>' +
        '<td><strong>₹' + b.total_mfg_cost_per_unit + '</strong></td><td>₹' + b.selling_price_per_unit + '</td>' +
        '<td style="color:' + profColor + ';font-weight:800;">₹' + b.net_profit_per_unit + '</td></tr>';
    }).join('') || '<tr><td colspan="7">No manufacturing batches recorded yet.</td></tr>';
  }

  renderSelectedProductBom();
  const firstProd = (allProducts || [])[0];
  if (firstProd && document.getElementById('mcSellingPerUnit')) {
    document.getElementById('mcSellingPerUnit').value = firstProd.distributor_rate || 0;
  }
  recalcFullMfgCost();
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

function getBomCostsForProduct(productId) {
  const matMap = Object.fromEntries(mfgMaterialsList.map(m => [m.id, m]));
  let rmCost = 0, pkgCost = 0;
  mfgBomList.filter(b => b.product_id === productId).forEach(b => {
    const m = matMap[b.material_id];
    if (!m) return;
    const c = Number(b.qty_per_unit) * Number(m.cost_per_unit);
    if (m.material_type === 'packaging') pkgCost += c;
    else rmCost += c;
  });
  return { rmCost, pkgCost };
}

function recalcFullMfgCost() {
  const pid = document.getElementById('mcProductSelect')?.value;
  if (!pid) return;
  const prod = (allProducts || []).find(p => p.id === pid);
  const sellInput = document.getElementById('mcSellingPerUnit');
  if (prod && sellInput && document.activeElement !== sellInput && Number(sellInput.value) === 0) {
    sellInput.value = prod.distributor_rate || 0;
  }

  const units = parseInt(document.getElementById('mcUnits')?.value) || 1;
  const labor = parseFloat(document.getElementById('mcLaborPerUnit')?.value) || 0;
  const transport = parseFloat(document.getElementById('mcTransportPerUnit')?.value) || 0;
  const sellPrice = parseFloat(sellInput?.value) || 0;

  const { rmCost, pkgCost } = getBomCostsForProduct(pid);
  const totalMfgPerUnit = rmCost + pkgCost + labor + transport;
  const profitPerUnit = sellPrice - totalMfgPerUnit;
  const marginPct = sellPrice > 0 ? ((profitPerUnit / sellPrice) * 100).toFixed(1) : '0.0';
  const totalBatchCost = totalMfgPerUnit * units;
  const totalBatchProfit = profitPerUnit * units;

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

  const { rmCost, pkgCost } = getBomCostsForProduct(pid);
  const totalMfgPerUnit = rmCost + pkgCost + labor + transport;
  const profitPerUnit = sellPrice - totalMfgPerUnit;

  // Deduct used RM & Cartons from stock if selected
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
    notify('Production Batch ' + batchNo + ' recorded & ' + (deduct ? 'RM/Cartons deducted from stock!' : 'cost sheet saved!'));
    e.target.reset();
    await loadAllMfgData();
  }
}
