let mfgMaterialsList = [];
let mfgBomList = [];
let mfgBatchesCache = [];

const FMCG_DIVISIONS = {
  'Division A — Home & Personal Care (Liquids)': ['Phenyl', 'Hand Wash', 'Liquid Dishwash', 'Toilet Cleaner'],
  'Division B — Food & Beverage (Dry & Liquid)': ['Multigrain Chips', 'Noodles', 'Muesli', 'Fruity Juices']
};

function canAccessVpManufacturing() {
  return currentProfile && ['vp', 'super_admin'].includes(currentProfile.role);
}

function toBaseQty(qty, unit) {
  const q = Number(qty) || 0;
  if (unit === 'gm' || unit === 'ml') return q / 1000; // converts g->kg, ml->L
  return q;
}

async function initManufacturingModule() {
  const navBtn = document.getElementById('navMfg');
  const tabDiv = document.getElementById('tabMfg');
  if (!navBtn || !tabDiv) return;

  if (!canAccessVpManufacturing()) {
    navBtn.classList.add('hidden');
    tabDiv.innerHTML = '';
    return;
  }

  navBtn.classList.remove('hidden');
  navBtn.textContent = '12. FMCG Costing & ERP (VP)';
  tabDiv.className = '';

  tabDiv.innerHTML =
    '<div class="card" style="background:#064e3b;color:#fff;margin-bottom:14px;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">' +
        '<div><h2 style="margin:0;color:#fff;">Multi-Category FMCG Manufacturing & Cash-Distribution ERP</h2>' +
        '<p style="margin:3px 0 0;font-size:12px;color:#a7f3d0;">Strict Zero-Credit Cash Realization • Division A (HPC Liquids) & Division B (Food & Beverage)</p></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
          '<button type="button" class="btn-refresh" onclick="scrollToMfgSection(\'secBomMaster\')">1. RM/PM & BOM</button>' +
          '<button type="button" class="btn-refresh" onclick="scrollToMfgSection(\'secBatchLogger\')">2. Batch & Yield Logger</button>' +
          '<button type="button" class="btn-refresh" onclick="scrollToMfgSection(\'secRadar\')">3. MOQ & Expiry Radar</button>' +
          '<button type="button" class="btn-refresh" onclick="scrollToMfgSection(\'secSimulator\')">4. Price & Scheme Simulator</button>' +
        '</div>' +
      '</div>' +
    '</div>' +

    // VIEW 1: ITEM, BOM & RECIPE MASTER
    '<div id="secBomMaster" class="grid-2">' +
      '<div class="card">' +
        '<h2>1A. Raw Material (RM) & Packaging (PM) Master + MOQ</h2>' +
        '<form onsubmit="saveMfgMaterial(event)">' +
          '<div class="row-2">' +
            '<div class="field"><label>Material Type *</label>' +
              '<select id="mmType"><option value="raw_material">Raw Material (Chemical / Herb / Flour / Oil / Juice)</option><option value="packaging">Primary/Secondary PM (Bottle / Nozzle / Pouch / Carton / Tape)</option></select>' +
            '</div>' +
            '<div class="field"><label>Item Name *</label><input id="mmName" type="text" placeholder="e.g. HDPE Bottle 500ml / Master Carton" required /></div>' +
          '</div>' +
          '<div class="row-2">' +
            '<div class="field"><label>Base Unit *</label><select id="mmUnit"><option value="kg">kg</option><option value="gm">gm</option><option value="ltr">L (Liters)</option><option value="ml">ml</option><option value="pcs">pcs</option><option value="roll">roll</option></select></div>' +
            '<div class="field"><label>Latest Purchase Rate / Unit (₹) *</label><input id="mmCost" type="number" step="0.01" min="0" required /></div>' +
          '</div>' +
          '<div class="row-2">' +
            '<div class="field"><label>Add / Opening Stock Qty *</label><input id="mmQty" type="number" step="0.001" min="0" required /></div>' +
            '<div class="field"><label>Supplier Purchase MOQ (Min Order Qty)</label><input id="mmMoq" type="number" step="0.01" min="0" value="0" placeholder="e.g. 200 pcs or 25 kg" /></div>' +
          '</div>' +
          '<div class="row-2">' +
            '<div class="field"><label>Batch Expiry Date (For Shelf-Life Radar)</label><input id="mmExpiry" type="date" /></div>' +
            '<div class="field"><label>Vendor / Supplier</label><input id="mmVendor" type="text" /></div>' +
          '</div>' +
          '<button type="submit" class="btn-primary">Save RM / PM Stock & Recalculate SKUs</button>' +
        '</form>' +
        '<div style="overflow-x:auto;margin-top:12px;">' +
          '<table><thead><tr><th>Type</th><th>RM / PM Name</th><th>Stock</th><th>MOQ</th><th>Rate</th><th>Expiry</th><th>Del</th></tr></thead>' +
          '<tbody id="mfgMaterialsTable"></tbody></table>' +
        '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h2>1B. Multi-Unit SKU Recipe / BOM + Process Yield Rules</h2>' +
        '<form onsubmit="addBomIngredient(event)">' +
          '<div class="row-2">' +
            '<div class="field"><label>Finished SKU *</label><select id="bomProductSelect" onchange="renderSelectedProductBom()"></select></div>' +
            '<div class="field"><label>Category Division</label>' +
              '<select id="bomCategoryType" onchange="toggleYieldFields()">' +
                '<option value="liquid_hpc">Div A: HPC Liquid (Phenyl, Hand Wash, Dishwash, Toilet Cleaner)</option>' +
                '<option value="liquid_juice">Div B: Beverage Liquid (Fruity Juices)</option>' +
                '<option value="dry_food">Div B: Dry/Thermal Food (Multigrain Chips, Noodles, Muesli)</option>' +
              '</select>' +
            '</div>' +
          '</div>' +
          '<div class="row-2">' +
            '<div class="field"><label>Select RM or Primary/Secondary PM *</label><select id="bomMaterialSelect"></select></div>' +
            '<div class="field"><label>Recipe Qty Needed Per 1 Finished Unit *</label><input id="bomQtyPerUnit" type="number" step="0.0001" min="0.0001" placeholder="e.g. 0.0833 for 1/12 carton" required /></div>' +
          '</div>' +
          '<div id="yieldLiquidFields" class="row-2">' +
            '<div class="field"><label>Specific Gravity / Density (kg/L)</label><input id="bomDensity" type="number" step="0.01" value="1.02" oninput="renderSelectedProductBom()" /></div>' +
            '<div class="field"><label>Legal Metrology Overfill + Pipe Residue (%)</label><input id="bomOverfillPct" type="number" step="0.1" value="1.5" oninput="renderSelectedProductBom()" /></div>' +
          '</div>' +
          '<div id="yieldDryFields" class="row-2 hidden">' +
            '<div class="field"><label>Moisture Evaporation / Frying Loss (%)</label><input id="bomThermalLossPct" type="number" step="0.1" value="8.0" oninput="renderSelectedProductBom()" /></div>' +
            '<div class="field"><label>Seasoning & Line Changeover Loss (%)</label><input id="bomSeasoningLossPct" type="number" step="0.1" value="3.0" oninput="renderSelectedProductBom()" /></div>' +
          '</div>' +
          '<button type="submit" class="btn-checkpoint" style="width:100%;">+ Link RM / PM Component to SKU BOM</button>' +
        '</form>' +
        '<div id="bomUnitCostSummary" class="alert" style="margin-top:10px;font-size:12px;">Select an SKU to view Yield-Adjusted RM + PM Cost.</div>' +
        '<div style="overflow-x:auto;margin-top:8px;">' +
          '<table><thead><tr><th>Category</th><th>Component</th><th>Qty/Unit</th><th>Base Cost</th><th>Del</th></tr></thead>' +
          '<tbody id="mfgBomTable"></tbody></table>' +
        '</div>' +
      '</div>' +
    '</div>' +

    // VIEW 2 & 3: BATCH PRODUCTION LOGGER + MOQ & EXPIRY RADAR
    '<div id="secBatchLogger" class="grid-2">' +
      '<div class="card">' +
        '<h2>2. Batch Production, Yield Loss & Rework Logger</h2>' +
        '<form onsubmit="runAndSaveMfgBatch(event)">' +
          '<div class="row-2">' +
            '<div class="field"><label>Finished SKU *</label><select id="mcProductSelect" onchange="recalcFullMfgCost(true)"></select></div>' +
            '<div class="field"><label>Batch Number *</label><input id="mcBatchNo" type="text" placeholder="e.g. HPC-2026-01" required /></div>' +
          '</div>' +
          '<div class="row-2">' +
            '<div class="field"><label>Planned Batch Units *</label><input id="mcPlannedUnits" type="number" min="1" value="500" oninput="recalcFullMfgCost(false)" required /></div>' +
            '<div class="field"><label>Actual Good Packed Units (After Spillage) *</label><input id="mcUnits" type="number" min="1" value="490" oninput="recalcFullMfgCost(false)" required /></div>' +
          '</div>' +
          '<div class="row-2">' +
            '<div class="field"><label>Direct Labor + Utilities (Power/Gas) / Unit (₹)</label><input id="mcLaborPerUnit" type="number" step="0.01" min="0" value="2.50" oninput="recalcFullMfgCost(false)" /></div>' +
            '<div class="field"><label>Inbound Freight + Machine + Fixed Admin / Unit (₹)</label><input id="mcOverheadPerUnit" type="number" step="0.01" min="0" value="1.80" oninput="recalcFullMfgCost(false)" /></div>' +
          '</div>' +
          '<div class="row-2">' +
            '<div class="field"><label>Batch Rework Job Card Cost (Total ₹)</label><input id="mcReworkTotal" type="number" step="0.01" min="0" value="0" oninput="recalcFullMfgCost(false)" /></div>' +
            '<div class="field"><label>Warehouse Volumetric Holding Burn / Unit (₹)</label><input id="mcWarehousePerUnit" type="number" step="0.01" min="0" value="0.40" oninput="recalcFullMfgCost(false)" /></div>' +
          '</div>' +
          '<div class="row-2">' +
            '<div class="field"><label>Outbound Dispatch + Field Sales Cost / Unit (₹)</label><input id="mcTransportPerUnit" type="number" step="0.01" min="0" value="3.20" oninput="recalcFullMfgCost(false)" /></div>' +
            '<div class="field"><label>Pre-GST Cash Selling Price / Unit (₹) *</label><input id="mcSellingPerUnit" type="number" step="0.01" min="0" value="0" oninput="recalcFullMfgCost(false)" required /></div>' +
          '</div>' +
          '<div class="row-2">' +
            '<div class="field"><label>Auto-Deduct RM/PM Stock?</label><select id="mcDeductStock"><option value="yes">Yes — Deduct & Post Finished Goods</option><option value="no">No — Costing Simulation Only</option></select></div>' +
            '<div class="field"><label>Notes / Spillage Reason</label><input id="mcNotes" type="text" /></div>' +
          '</div>' +
          '<button type="submit" class="btn-primary">Save Batch & Lock Waterfall Cost Sheet</button>' +
        '</form>' +
      '</div>' +

      '<div id="secRadar" class="card">' +
        '<h2>3. MOQ Cash-Trap & RM Expiry Radar</h2>' +
        '<div id="moqRiskAlertBox" class="alert" style="font-size:12.5px;margin-bottom:10px;">Checking supplier MOQ exposure...</div>' +
        '<div id="pmSyncAlertBox" class="kyb-box" style="margin-bottom:10px;"><h4>Paired PM Ratio Sync (Bottles vs. Labels vs. Cartons)</h4><div id="pmSyncDetails" style="font-size:12px;"></div></div>' +
        '<div class="kyb-box"><h4>RM Shelf-Life & Expiry Velocity Radar (Next 45 Days)</h4><div id="rmExpiryRadarList" style="font-size:12px;"></div></div>' +
      '</div>' +
    '</div>' +

    // VIEW 4: BEFORE-BILLING SCHEME & FLOOR-PRICE SIMULATOR
    '<div id="secSimulator" class="card">' +
      '<h2>4. "Before Billing" Cash Scheme, GST Slab & Floor-Price Guardrail Simulator</h2>' +
      '<div class="grid-2">' +
        '<div>' +
          '<div class="row-2">' +
            '<div class="field"><label>Free-Goods Scheme (Buy X Units)</label><input id="simBuyQty" type="number" min="1" value="10" oninput="recalcFullMfgCost(false)" /></div>' +
            '<div class="field"><label>+ Free Units Given (Y Free)</label><input id="simFreeQty" type="number" min="0" value="1" oninput="recalcFullMfgCost(false)" /></div>' +
          '</div>' +
          '<div class="row-2">' +
            '<div class="field"><label>Cash / Volume Discount (%)</label><input id="simCashDiscPct" type="number" step="0.1" min="0" value="2.0" oninput="recalcFullMfgCost(false)" /></div>' +
            '<div class="field"><label>Market Damage & Replacement Reserve (%)</label><input id="simDamagePct" type="number" step="0.1" min="0" value="2.5" oninput="recalcFullMfgCost(false)" /></div>' +
          '</div>' +
          '<div class="row-2">' +
            '<div class="field"><label>Applicable HSN GST Slab (%)</label><select id="simGstSlab" onchange="recalcFullMfgCost(false)"><option value="5">5% GST (Food Staples)</option><option value="12" selected>12% GST (Juices / Processed Food)</option><option value="18">18% GST (HPC Liquids / Chips)</option></select></div>' +
            '<div class="field"><label>Target Minimum Floor Margin (%)</label><input id="simFloorMarginPct" type="number" step="0.5" value="15" oninput="recalcFullMfgCost(false)" /></div>' +
          '</div>' +
          '<div id="floorPriceGuardrailAlert" class="alert" style="font-size:13px;font-weight:700;">Calculating floor price guardrail...</div>' +
        '</div>' +
        '<div>' +
          '<h4>Complete Pre-GST & Post-GST Cost-to-Price Waterfall</h4>' +
          '<div style="overflow-x:auto;">' +
            '<table><thead><tr><th>Waterfall Stage</th><th>Per Unit (₹)</th><th>Per 12-Unit Carton (₹)</th></tr></thead>' +
            '<tbody id="waterfallCostTableBody"></tbody></table>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>' +

    // VIEW 5: SAVED BATCH PROFITABILITY WATERFALL LEDGER
    '<div class="card">' +
      '<h2>5. Saved Production Cost Sheets & Batch Waterfall Ledger</h2>' +
      '<div style="overflow-x:auto;">' +
        '<table><thead><tr><th>Batch & SKU</th><th>Good Units</th><th>RM+Yield</th><th>PM (Std)</th><th>Conversion+WH</th><th>Outbound</th><th>Total Cost</th><th>Cash Price</th><th>Net Profit</th><th>Sheet</th></tr></thead>' +
        '<tbody id="mfgBatchesTable"></tbody></table>' +
      '</div>' +
    '</div>';

  await loadAllMfgData();
}

function scrollToMfgSection(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
}

function toggleYieldFields() {
  const cat = document.getElementById('bomCategoryType')?.value;
  const isDry = cat === 'dry_food';
  document.getElementById('yieldLiquidFields')?.classList.toggle('hidden', isDry);
  document.getElementById('yieldDryFields')?.classList.toggle('hidden', !isDry);
  renderSelectedProductBom();
}

async function loadAllMfgData() {
  if (!canAccessVpManufacturing()) return;
  const [matRes, bomRes, batchRes] = await Promise.all([
    sb.from('mfg_materials').select('*').order('material_type').order('name'),
    sb.from('mfg_product_bom').select('*'),
    sb.from('mfg_cost_batches').select('*').order('created_at', { ascending: false }).limit(40)
  ]);

  if (matRes.error) {
    notify('Supabase table check: ' + matRes.error.message, true);
    return;
  }

  mfgMaterialsList = matRes.data || [];
  mfgBomList = bomRes.data || [];
  mfgBatchesCache = batchRes.data || [];

  const prodOpts = (allProducts || []).map(p => '<option value="' + p.id + '">[' + p.sector + '] ' + p.name + ' (Rate: ₹' + p.distributor_rate + ')</option>').join('');
  if (document.getElementById('bomProductSelect')) document.getElementById('bomProductSelect').innerHTML = prodOpts || '<option value="">-- Add SKUs in Catalog First --</option>';
  if (document.getElementById('mcProductSelect')) document.getElementById('mcProductSelect').innerHTML = prodOpts || '<option value="">-- Add SKUs in Catalog First --</option>';

  const matOpts = mfgMaterialsList.map(m =>
    '<option value="' + m.id + '">[' + (m.material_type === 'packaging' ? 'PM' : 'RM') + '] ' + m.name + ' (₹' + m.cost_per_unit + '/' + m.unit + ' • Stock: ' + m.stock_qty + ')</option>'
  ).join('');
  if (document.getElementById('bomMaterialSelect')) document.getElementById('bomMaterialSelect').innerHTML = matOpts || '<option value="">-- Add RM/PM on Left First --</option>';

  // Render RM & PM Table
  const matTbody = document.getElementById('mfgMaterialsTable');
  if (matTbody) {
    matTbody.innerHTML = mfgMaterialsList.map(m => {
      const moqVal = m.moq_qty || m.min_order_qty || 0;
      const expStr = m.expiry_date || '—';
      const badge = m.material_type === 'packaging' ? '<span class="badge wholesale">PM</span>' : '<span class="badge retail">RM</span>';
      return '<tr><td>' + badge + '</td><td><strong>' + m.name + '</strong></td>' +
        '<td>' + m.stock_qty + ' ' + m.unit + '</td><td>' + (moqVal > 0 ? moqVal + ' ' + m.unit : '—') + '</td>' +
        '<td>₹' + m.cost_per_unit + '</td><td><small>' + expStr + '</small></td>' +
        '<td><button type="button" class="btn-sm btn-del" onclick="deleteMfgMaterial(\'' + m.id + '\')">×</button></td></tr>';
    }).join('') || '<tr><td colspan="7">No RM or PM items added yet.</td></tr>';
  }

  // Render Expiry & PM Sync Radar
  renderRadarPanels();

  // Render Saved Batches Table
  const prodMap = Object.fromEntries((allProducts || []).map(p => [p.id, p.name]));
  const batchTbody = document.getElementById('mfgBatchesTable');
  if (batchTbody) {
    batchTbody.innerHTML = mfgBatchesCache.map(b => {
      const profColor = Number(b.net_profit_per_unit) >= 0 ? '#047857' : '#b91c1c';
      return '<tr><td><strong>' + b.batch_no + '</strong><br><small>' + (prodMap[b.product_id] || 'SKU') + '</small></td>' +
        '<td>' + b.units_produced + '</td><td>₹' + b.rm_cost_per_unit + '</td><td>₹' + b.pkg_cost_per_unit + '</td>' +
        '<td>₹' + b.labor_overhead_per_unit + '</td><td>₹' + b.transport_cost_per_unit + '</td>' +
        '<td><strong>₹' + b.total_mfg_cost_per_unit + '</strong></td><td>₹' + b.selling_price_per_unit + '</td>' +
        '<td style="color:' + profColor + ';font-weight:800;">₹' + b.net_profit_per_unit + '</td>' +
        '<td><button type="button" class="btn-sm btn-view" onclick="printMfgCostSheet(\'' + b.id + '\')">Cost Sheet</button></td></tr>';
    }).join('') || '<tr><td colspan="10">No production batches logged yet.</td></tr>';
  }

  renderSelectedProductBom();
  recalcFullMfgCost(true);
}

function renderRadarPanels() {
  // 1. RM Expiry Radar (Next 45 Days)
  const expBox = document.getElementById('rmExpiryRadarList');
  if (expBox) {
    const now = Date.now();
    const expiring = mfgMaterialsList.filter(m => m.expiry_date).map(m => {
      const daysLeft = Math.round((new Date(m.expiry_date).getTime() - now) / 86400000);
      return Object.assign({}, m, { daysLeft });
    }).sort((a, b) => a.daysLeft - b.daysLeft);

    expBox.innerHTML = expiring.map(m => {
      const color = m.daysLeft <= 15 ? '#b91c1c' : (m.daysLeft <= 45 ? '#b45309' : '#047857');
      const valAtRisk = (Number(m.stock_qty) * Number(m.cost_per_unit)).toFixed(0);
      return '<div style="padding:5px 0;border-bottom:1px solid #e2e8f0;color:' + color + ';">' +
        '<strong>' + m.name + '</strong> (' + m.stock_qty + ' ' + m.unit + ' • ₹' + valAtRisk + ') — ' +
        (m.daysLeft < 0 ? 'EXPIRED ' + Math.abs(m.daysLeft) + 'd ago!' : 'Expires in <strong>' + m.daysLeft + ' days</strong> (' + m.expiry_date + ')') + '</div>';
    }).join('') || 'No expiring RM batches flagged.';
  }

  // 2. Paired PM Ratio Sync
  const syncBox = document.getElementById('pmSyncDetails');
  if (syncBox) {
    const pms = mfgMaterialsList.filter(m => m.material_type === 'packaging');
    if (pms.length < 2) {
      syncBox.innerHTML = 'Add bottles, labels, and master cartons to detect mismatched PM stock.';
    } else {
      const stocks = pms.map(p => Number(p.stock_qty) || 0);
      const minS = Math.min(...stocks);
      const maxS = Math.max(...stocks);
      syncBox.innerHTML = pms.map(p => '<div>• <strong>' + p.name + ':</strong> ' + p.stock_qty + ' ' + p.unit + '</div>').join('') +
        (maxS - minS > 50 ? '<div style="color:#b45309;font-weight:700;margin-top:6px;">⚠️ PM Ratio Imbalance Detected: Up to ' + (maxS - minS) + ' mismatched leftover units across packaging components.</div>' : '');
    }
  }
}

async function saveMfgMaterial(e) {
  e.preventDefault();
  if (!canAccessVpManufacturing()) return;
  const name = document.getElementById('mmName').value.trim();
  const type = document.getElementById('mmType').value;
  const unit = document.getElementById('mmUnit').value;
  const newRate = parseFloat(document.getElementById('mmCost').value) || 0;
  const addQty = parseFloat(document.getElementById('mmQty').value) || 0;
  const moq = parseFloat(document.getElementById('mmMoq')?.value) || 0;
  const expiry = document.getElementById('mmExpiry')?.value || null;
  const vendor = document.getElementById('mmVendor').value.trim() || null;

  // Weighted Average Costing (WAC) recalculation when adding new stock to existing RM/PM
  const existing = mfgMaterialsList.find(m => m.name.toLowerCase() === name.toLowerCase() && m.material_type === type);
  if (existing) {
    const oldQty = Number(existing.stock_qty) || 0;
    const oldRate = Number(existing.cost_per_unit) || 0;
    const totalQty = oldQty + addQty;
    const wacRate = totalQty > 0 ? (((oldQty * oldRate) + (addQty * newRate)) / totalQty) : newRate;

    const payload = {
      stock_qty: totalQty,
      cost_per_unit: wacRate.toFixed(2),
      supplier_name: vendor || existing.supplier_name,
      updated_at: new Date().toISOString()
    };
    if (moq > 0) payload.moq_qty = moq;
    if (expiry) payload.expiry_date = expiry;

    const { error } = await sb.from('mfg_materials').update(payload).eq('id', existing.id);
    if (error) {
      // Fallback if optional moq_qty/expiry_date columns weren't added yet
      delete payload.moq_qty; delete payload.expiry_date;
      const retry = await sb.from('mfg_materials').update(payload).eq('id', existing.id);
      if (retry.error) { notify(retry.error.message, true); return; }
    }
    notify('WAC Updated for ' + name + ': New Stock = ' + totalQty + ' ' + unit + ' @ ₹' + wacRate.toFixed(2) + '/' + unit);
  } else {
    const ins = {
      company_id: currentProfile.company_id, material_type: type, name, unit,
      stock_qty: addQty, cost_per_unit: newRate, supplier_name: vendor, moq_qty: moq, expiry_date: expiry
    };
    const { error } = await sb.from('mfg_materials').insert(ins);
    if (error) {
      delete ins.moq_qty; delete ins.expiry_date;
      const retry = await sb.from('mfg_materials').insert(ins);
      if (retry.error) { notify(retry.error.message, true); return; }
    }
    notify('Added ' + name + ' to RM/PM Master!');
  }
  e.target.reset();
  await loadAllMfgData();
}

async function deleteMfgMaterial(id) {
  if (!confirm('Remove this RM / PM item?')) return;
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
    notify('Component linked to SKU BOM!');
    document.getElementById('bomQtyPerUnit').value = '';
    await loadAllMfgData();
    document.getElementById('bomProductSelect').value = productId;
    renderSelectedProductBom();
  }
}

function getYieldMultiplier() {
  const cat = document.getElementById('bomCategoryType')?.value || 'liquid_hpc';
  if (cat === 'dry_food') {
    const therm = parseFloat(document.getElementById('bomThermalLossPct')?.value) || 0;
    const seas = parseFloat(document.getElementById('bomSeasoningLossPct')?.value) || 0;
    return 1 + ((therm + seas) / 100);
  }
  const density = parseFloat(document.getElementById('bomDensity')?.value) || 1.0;
  const overfill = parseFloat(document.getElementById('bomOverfillPct')?.value) || 0;
  return (1 + (overfill / 100)) * (density > 0 ? density : 1);
}

function getBomCostsWithYield(productId, plannedUnits, actualGoodUnits) {
  const matMap = Object.fromEntries(mfgMaterialsList.map(m => [m.id, m]));
  const yieldMult = getYieldMultiplier();
  const spillageFactor = actualGoodUnits > 0 ? (plannedUnits / actualGoodUnits) : 1;

  let stdRmPerUnit = 0, stdPmPerUnit = 0, worstCasePmExtraPerUnit = 0;
  const moqWarnings = [];

  mfgBomList.filter(b => b.product_id === productId).forEach(b => {
    const m = matMap[b.material_id];
    if (!m) return;
    const q = Number(b.qty_per_unit);
    const rate = Number(m.cost_per_unit);

    if (m.material_type === 'raw_material') {
      stdRmPerUnit += (q * rate * yieldMult * spillageFactor);
    } else {
      stdPmPerUnit += (q * rate * spillageFactor);
      const neededForBatch = q * plannedUnits;
      const inStock = Number(m.stock_qty) || 0;
      const moq = Number(m.moq_qty || m.min_order_qty || 0);
      if (neededForBatch > inStock && moq > (neededForBatch - inStock)) {
        const shortfall = neededForBatch - inStock;
        const forcedBuy = moq;
        const trappedUnits = forcedBuy - shortfall;
        const trappedCash = trappedUnits * rate;
        worstCasePmExtraPerUnit += (trappedCash / Math.max(1, actualGoodUnits));
        moqWarnings.push(m.name + ': Need ' + shortfall.toFixed(0) + ' ' + m.unit + ', Supplier MOQ forces buying ' + forcedBuy + ' ' + m.unit + ' (₹' + trappedCash.toFixed(0) + ' trapped cash)');
      }
    }
  });

  return {
    rmPerUnit: stdRmPerUnit,
    pmStdPerUnit: stdPmPerUnit,
    pmWorstCasePerUnit: stdPmPerUnit + worstCasePmExtraPerUnit,
    moqWarnings
  };
}

function renderSelectedProductBom() {
  const pid = document.getElementById('bomProductSelect')?.value;
  const tbody = document.getElementById('mfgBomTable');
  const sumBox = document.getElementById('bomUnitCostSummary');
  if (!tbody || !pid) return;

  const matMap = Object.fromEntries(mfgMaterialsList.map(m => [m.id, m]));
  const items = mfgBomList.filter(b => b.product_id === pid);

  tbody.innerHTML = items.map(b => {
    const m = matMap[b.material_id];
    if (!m) return '';
    const lineCost = Number(b.qty_per_unit) * Number(m.cost_per_unit);
    return '<tr><td>' + (m.material_type === 'packaging' ? 'PM' : 'RM') + '</td>' +
      '<td><strong>' + m.name + '</strong></td><td>' + b.qty_per_unit + ' ' + m.unit + '</td>' +
      '<td>₹' + lineCost.toFixed(2) + '</td>' +
      '<td><button type="button" class="btn-sm btn-del" onclick="removeBomIngredient(\'' + b.id + '\')">×</button></td></tr>';
  }).join('') || '<tr><td colspan="5">No RM or PM linked to this SKU yet.</td></tr>';

  const { rmPerUnit, pmStdPerUnit } = getBomCostsWithYield(pid, 100, 100);
  if (sumBox) {
    sumBox.innerHTML = '<strong>Yield-Adjusted Material Cost (1 Good Unit):</strong> RM (with Density/Evaporation/Overfill): <strong>₹' + rmPerUnit.toFixed(2) +
      '</strong> + PM (Primary + Carton): <strong>₹' + pmStdPerUnit.toFixed(2) + '</strong> = <strong>₹' + (rmPerUnit + pmStdPerUnit).toFixed(2) + '</strong>';
  }
}

async function removeBomIngredient(bomId) {
  await sb.from('mfg_product_bom').delete().eq('id', bomId);
  await loadAllMfgData();
}

function recalcFullMfgCost(resetSellPrice) {
  const pid = document.getElementById('mcProductSelect')?.value;
  if (!pid) return;
  const prod = (allProducts || []).find(p => p.id === pid);
  const sellInput = document.getElementById('mcSellingPerUnit');
  if (prod && sellInput && resetSellPrice) {
    sellInput.value = prod.distributor_rate || 0;
  }

  const plannedUnits = parseInt(document.getElementById('mcPlannedUnits')?.value) || 100;
  const goodUnits = parseInt(document.getElementById('mcUnits')?.value) || plannedUnits;
  const yieldDropFactor = goodUnits > 0 ? (plannedUnits / goodUnits) : 1;

  const labor = (parseFloat(document.getElementById('mcLaborPerUnit')?.value) || 0) * yieldDropFactor;
  const overhead = (parseFloat(document.getElementById('mcOverheadPerUnit')?.value) || 0) * yieldDropFactor;
  const reworkTotal = parseFloat(document.getElementById('mcReworkTotal')?.value) || 0;
  const reworkPerUnit = reworkTotal / Math.max(1, goodUnits);
  const warehouseBurn = parseFloat(document.getElementById('mcWarehousePerUnit')?.value) || 0;
  const outboundAndSales = parseFloat(document.getElementById('mcTransportPerUnit')?.value) || 0;
  const baseCashSellPrice = parseFloat(sellInput?.value) || 0;

  const { rmPerUnit, pmStdPerUnit, pmWorstCasePerUnit, moqWarnings } = getBomCostsWithYield(pid, plannedUnits, goodUnits);

  // MOQ Radar Alert
  const moqBox = document.getElementById('moqRiskAlertBox');
  if (moqBox) {
    moqBox.className = moqWarnings.length > 0 ? 'alert error' : 'alert';
    moqBox.innerHTML = moqWarnings.length > 0
      ? '<strong>⚠️ MOQ Cash-Trap Warning:</strong><br>' + moqWarnings.join('<br>')
      : '<strong>✓ PM Stock & MOQ Clear:</strong> Current PM stock covers this batch without forced MOQ cash traps.';
  }

  // Scheme, Cash Discount & Damage Reserve Dilution
  const buyX = parseInt(document.getElementById('simBuyQty')?.value) || 10;
  const freeY = parseInt(document.getElementById('simFreeQty')?.value) || 0;
  const cashDiscPct = parseFloat(document.getElementById('simCashDiscPct')?.value) || 0;
  const damagePct = parseFloat(document.getElementById('simDamagePct')?.value) || 0;
  const gstSlab = parseFloat(document.getElementById('simGstSlab')?.value) || 12;
  const floorMarginPct = parseFloat(document.getElementById('simFloorMarginPct')?.value) || 15;

  const exFactoryStd = rmPerUnit + pmStdPerUnit + labor + overhead + reworkPerUnit + warehouseBurn;
  const exFactoryWorst = rmPerUnit + pmWorstCasePerUnit + labor + overhead + reworkPerUnit + warehouseBurn;

  // Free scheme cost: cost of (X + Y) units + outbound freight on free units spread across X billed units
  const freeSchemeCostPerBilledUnit = buyX > 0 ? ((freeY * (exFactoryStd + outboundAndSales)) / buyX) : 0;
  const cashDiscAmt = baseCashSellPrice * (cashDiscPct / 100);
  const damageReserveAmt = baseCashSellPrice * (damagePct / 100);

  const totalCostStd = exFactoryStd + outboundAndSales + freeSchemeCostPerBilledUnit + cashDiscAmt + damageReserveAmt;
  const totalCostWorst = exFactoryWorst + outboundAndSales + freeSchemeCostPerBilledUnit + cashDiscAmt + damageReserveAmt;

  const netCashProfitStd = baseCashSellPrice - totalCostStd;
  const netCashProfitWorst = baseCashSellPrice - totalCostWorst;
  const actualMarginPct = baseCashSellPrice > 0 ? ((netCashProfitStd / baseCashSellPrice) * 100) : 0;
  const minFloorPrice = totalCostStd / Math.max(0.1, (1 - (floorMarginPct / 100)));
  const postGstBillingPrice = baseCashSellPrice * (1 + (gstSlab / 100));

  // Floor Price Guardrail Banner
  const guardBox = document.getElementById('floorPriceGuardrailAlert');
  if (guardBox) {
    if (baseCashSellPrice < minFloorPrice) {
      guardBox.className = 'alert error';
      guardBox.innerHTML = '🚨 FLOOR-PRICE GUARDRAIL BREACH: Pre-GST Cash Price (₹' + baseCashSellPrice.toFixed(2) +
        ') is BELOW Minimum Break-Even Floor Price (₹' + minFloorPrice.toFixed(2) + ' for ' + floorMarginPct + '% margin)! Net Margin: ' + actualMarginPct.toFixed(1) + '%';
    } else {
      guardBox.className = 'alert';
      guardBox.innerHTML = '✅ SAFE CASH MARGIN (' + actualMarginPct.toFixed(1) + '%): Pre-GST Price ₹' + baseCashSellPrice.toFixed(2) +
        ' ≥ Floor Price ₹' + minFloorPrice.toFixed(2) + ' | Post-GST (' + gstSlab + '%) Cash Invoice: ₹' + postGstBillingPrice.toFixed(2) + '/unit';
    }
  }

  // Render Waterfall Table (Per Unit & Per 12-Unit Carton)
  const wfBody = document.getElementById('waterfallCostTableBody');
  if (wfBody) {
    const row = (label, val, bold) =>
      '<tr' + (bold ? ' style="background:#f1f5f9;font-weight:700;"' : '') + '><td>' + label + '</td><td>₹' + val.toFixed(2) + '</td><td>₹' + (val * 12).toFixed(2) + '</td></tr>';

    wfBody.innerHTML =
      row('1. Raw Material + Category Yield & Spillage Loss', rmPerUnit, false) +
      row('2A. Packaging Material (Standard Consumed Cost)', pmStdPerUnit, false) +
      row('2B. Packaging Material (Worst-Case MOQ Cash Risk)', pmWorstCasePerUnit, false) +
      row('3. Conversion (Labor + Utilities + Overhead + Rework)', labor + overhead + reworkPerUnit, false) +
      row('4. Warehouse Volumetric Holding Burn', warehouseBurn, false) +
      row('5. Outbound Dispatch + Field Sales Force Cost', outboundAndSales, false) +
      row('6. Free-Goods Scheme (' + buyX + '+' + freeY + ') + Cash Disc + Damage Reserve', freeSchemeCostPerBilledUnit + cashDiscAmt + damageReserveAmt, false) +
      row('TOTAL ALL-IN COST (Standard / Worst-Case MOQ)', totalCostStd, true) +
      '<tr><td><strong>Pre-GST Cash Selling Price (Zero Credit)</strong></td><td><strong>₹' + baseCashSellPrice.toFixed(2) + '</strong></td><td><strong>₹' + (baseCashSellPrice * 12).toFixed(2) + '</strong></td></tr>' +
      '<tr><td>Post-GST (' + gstSlab + '%) Cash Invoice Amount</td><td>₹' + postGstBillingPrice.toFixed(2) + '</td><td>₹' + (postGstBillingPrice * 12).toFixed(2) + '</td></tr>' +
      '<tr style="background:' + (netCashProfitStd >= 0 ? '#ecfdf5' : '#fef2f2') + ';color:' + (netCashProfitStd >= 0 ? '#047857' : '#b91c1c') + ';">' +
        '<th>NET CASH PROFIT (Std / Worst-Case MOQ)</th>' +
        '<th>₹' + netCashProfitStd.toFixed(2) + ' / ₹' + netCashProfitWorst.toFixed(2) + '</th>' +
        '<th>₹' + (netCashProfitStd * 12).toFixed(2) + ' / ₹' + (netCashProfitWorst * 12).toFixed(2) + '</th>' +
      '</tr>';
  }
}

async function runAndSaveMfgBatch(e) {
  e.preventDefault();
  if (!canAccessVpManufacturing()) return;
  const pid = document.getElementById('mcProductSelect').value;
  const batchNo = document.getElementById('mcBatchNo').value.trim();
  const plannedUnits = parseInt(document.getElementById('mcPlannedUnits').value) || 100;
  const goodUnits = parseInt(document.getElementById('mcUnits').value) || plannedUnits;
  const yieldDropFactor = goodUnits > 0 ? (plannedUnits / goodUnits) : 1;

  const labor = (parseFloat(document.getElementById('mcLaborPerUnit').value) || 0) * yieldDropFactor;
  const overhead = (parseFloat(document.getElementById('mcOverheadPerUnit').value) || 0) * yieldDropFactor;
  const reworkPerUnit = (parseFloat(document.getElementById('mcReworkTotal').value) || 0) / Math.max(1, goodUnits);
  const warehouseBurn = parseFloat(document.getElementById('mcWarehousePerUnit').value) || 0;
  const outboundAndSales = parseFloat(document.getElementById('mcTransportPerUnit').value) || 0;
  const sellPrice = parseFloat(document.getElementById('mcSellingPerUnit').value) || 0;
  const deduct = document.getElementById('mcDeductStock').value === 'yes';

  const { rmPerUnit, pmStdPerUnit } = getBomCostsWithYield(pid, plannedUnits, goodUnits);
  const conversionTotal = labor + overhead + reworkPerUnit + warehouseBurn;
  const totalMfgPerUnit = rmPerUnit + pmStdPerUnit + conversionTotal + outboundAndSales;
  const profitPerUnit = sellPrice - totalMfgPerUnit;

  if (deduct) {
    const bomItems = mfgBomList.filter(b => b.product_id === pid);
    const yieldMult = getYieldMultiplier();
    for (const b of bomItems) {
      const mat = mfgMaterialsList.find(m => m.id === b.material_id);
      if (mat) {
        const mult = mat.material_type === 'raw_material' ? yieldMult : 1;
        const usedQty = Number(b.qty_per_unit) * plannedUnits * mult;
        const remaining = Math.max(0, Number(mat.stock_qty) - usedQty);
        await sb.from('mfg_materials').update({ stock_qty: remaining.toFixed(3), updated_at: new Date().toISOString() }).eq('id', mat.id);
      }
    }
    // Also increment Finished Goods stock in inventory_stock if present
    const { data: fgRow } = await sb.from('inventory_stock').select('*').eq('product_id', pid).is('owner_id', null).maybeSingle();
    if (fgRow) {
      await sb.from('inventory_stock').update({ qty_available: Number(fgRow.qty_available || 0) + goodUnits }).eq('id', fgRow.id);
    }
  }

  const { error } = await sb.from('mfg_cost_batches').insert({
    company_id: currentProfile.company_id,
    batch_no: batchNo,
    product_id: pid,
    units_produced: goodUnits,
    rm_cost_per_unit: rmPerUnit.toFixed(2),
    pkg_cost_per_unit: pmStdPerUnit.toFixed(2),
    labor_overhead_per_unit: conversionTotal.toFixed(2),
    transport_cost_per_unit: outboundAndSales.toFixed(2),
    total_mfg_cost_per_unit: totalMfgPerUnit.toFixed(2),
    selling_price_per_unit: sellPrice.toFixed(2),
    net_profit_per_unit: profitPerUnit.toFixed(2),
    notes: document.getElementById('mcNotes').value.trim() || null,
    created_by: currentProfile.id
  });

  if (error) notify(error.message, true);
  else {
    notify('Batch ' + batchNo + ' recorded & Waterfall Cost Sheet saved!');
    e.target.reset();
    await loadAllMfgData();
  }
}

function printMfgCostSheet(batchId) {
  if (!canAccessVpManufacturing()) return;
  const b = mfgBatchesCache.find(x => x.id === batchId);
  if (!b) return;
  const prod = (allProducts || []).find(p => p.id === b.product_id);
  const units = Number(b.units_produced) || 1;
  const marginPct = Number(b.selling_price_per_unit) > 0
    ? ((Number(b.net_profit_per_unit) / Number(b.selling_price_per_unit)) * 100).toFixed(1)
    : '0.0';

  const html = '<!DOCTYPE html><html><head><title>FMCG Cost Sheet - ' + b.batch_no + '</title><style>' +
    'body{font-family:Arial,sans-serif;padding:24px;color:#0f172a;}h1{color:#064e3b;margin-bottom:4px;}table{width:100%;border-collapse:collapse;margin-top:14px;}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left;font-size:13px;}th{background:#f1f5f9;}.box{background:#ecfdf5;padding:12px;border-radius:8px;margin-top:14px;border:1px solid #10b981;}' +
    '</style></head><body>' +
    '<h1>MEDISTORE FMCG — CONFIDENTIAL COST WATERFALL SHEET</h1>' +
    '<p><strong>Access:</strong> VP & Super Admin Only | <strong>Batch:</strong> ' + b.batch_no + ' | <strong>Date:</strong> ' + new Date(b.created_at).toLocaleDateString('en-IN') + '</p>' +
    '<p><strong>SKU:</strong> ' + (prod ? prod.name : 'SKU') + ' | <strong>Good Packed Output:</strong> ' + units + ' Units | <strong>Terms:</strong> Zero-Credit Cash Realization</p>' +
    '<table><thead><tr><th>Waterfall Stage</th><th>Cost / Unit (₹)</th><th>Cost / 12-Unit Carton (₹)</th><th>Total Batch (₹)</th></tr></thead><tbody>' +
    '<tr><td>1. Raw Material + Category Yield & Spillage Loss</td><td>₹' + b.rm_cost_per_unit + '</td><td>₹' + (Number(b.rm_cost_per_unit)*12).toFixed(2) + '</td><td>₹' + (Number(b.rm_cost_per_unit)*units).toFixed(2) + '</td></tr>' +
    '<tr><td>2. Primary & Secondary Packaging Material (PM)</td><td>₹' + b.pkg_cost_per_unit + '</td><td>₹' + (Number(b.pkg_cost_per_unit)*12).toFixed(2) + '</td><td>₹' + (Number(b.pkg_cost_per_unit)*units).toFixed(2) + '</td></tr>' +
    '<tr><td>3. Conversion Overheads, Rework & Warehouse Burn</td><td>₹' + b.labor_overhead_per_unit + '</td><td>₹' + (Number(b.labor_overhead_per_unit)*12).toFixed(2) + '</td><td>₹' + (Number(b.labor_overhead_per_unit)*units).toFixed(2) + '</td></tr>' +
    '<tr><td>4. Outbound Dispatch & Field Sales Cost</td><td>₹' + b.transport_cost_per_unit + '</td><td>₹' + (Number(b.transport_cost_per_unit)*12).toFixed(2) + '</td><td>₹' + (Number(b.transport_cost_per_unit)*units).toFixed(2) + '</td></tr>' +
    '</tbody></table>' +
    '<div class="box">' +
      '<strong>Total Landed Cost / Unit:</strong> ₹' + b.total_mfg_cost_per_unit + ' &nbsp;|&nbsp; ' +
      '<strong>Pre-GST Cash Price / Unit:</strong> ₹' + b.selling_price_per_unit + ' &nbsp;|&nbsp; ' +
      '<strong>Net Cash Profit / Unit:</strong> ₹' + b.net_profit_per_unit + ' (' + marginPct + '% Margin)<br>' +
      '<strong>Total Batch Cost:</strong> ₹' + (Number(b.total_mfg_cost_per_unit) * units).toFixed(2) + ' &nbsp;|&nbsp; ' +
      '<strong>Total Batch Net Cash Profit:</strong> ₹' + (Number(b.net_profit_per_unit) * units).toFixed(2) +
    '</div><script>window.print();<\/script></body></html>';

  const w = window.open('', '_blank');
  if (w) { w.document.write(html); w.document.close(); }
}
