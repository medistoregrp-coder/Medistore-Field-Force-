async function initManufacturingModule() {
  if (!currentProfile) return;
  if (['super_admin', 'vp'].includes(currentProfile.role)) {
    document.getElementById('navMfg').classList.remove('hidden');
    await loadManufacturingMaster();
  }
}

async function saveManufacturingBatch(e) {
  e.preventDefault();
  const prodSel = document.getElementById('mfgProduct');
  const prodId = prodSel.value || null;
  const prodObj = allProducts.find(p => p.id === prodId);
  const pName = prodObj ? prodObj.name : document.getElementById('mfgCustomName').value.trim();

  const rm = parseFloat(document.getElementById('mfgRmCost').value) || 0;
  const pkg = parseFloat(document.getElementById('mfgPkgCost').value) || 0;
  const oth = parseFloat(document.getElementById('mfgOtherCost').value) || 0;
  const qty = parseInt(document.getElementById('mfgQty').value) || 1;
  const unitCost = ((rm + pkg + oth) / qty).toFixed(2);

  const { error } = await sb.from('manufacturing_master').insert({
    company_id: currentProfile.company_id,
    product_id: prodId,
    product_name: pName || 'Batch Item',
    batch_no: document.getElementById('mfgBatch').value.trim(),
    mfg_date: document.getElementById('mfgDate').value,
    exp_date: document.getElementById('mfgExpDate').value,
    raw_material_cost: rm,
    packaging_cost: pkg,
    other_mfg_cost: oth,
    batch_qty: qty,
    unit_landing_cost: unitCost,
    qc_status: document.getElementById('mfgQc').value,
    factory_notes: document.getElementById('mfgNotes').value.trim() || null,
    created_by: currentProfile.id
  });

  if (error) notify(error.message, true);
  else {
    notify('Manufacturing batch recorded! Unit Landing Cost: ₹' + unitCost);
    e.target.reset();
    loadManufacturingMaster();
  }
}

async function loadManufacturingMaster() {
  const mfgSel = document.getElementById('mfgProduct');
  if (mfgSel) {
    mfgSel.innerHTML = '<option value="">-- Select Catalog Product (Or Type Below) --</option>' +
      allProducts.map(p => '<option value="' + p.id + '">' + p.name + '</option>').join('');
  }

  const { data } = await sb.from('manufacturing_master').select('*').order('created_at', { ascending: false });
  const tbody = document.getElementById('mfgTable');
  if (!tbody) return;

  tbody.innerHTML = (data || []).map(m =>
    '<tr>' +
      '<td><strong>' + m.product_name + '</strong><br><small>Batch: ' + m.batch_no + '</small></td>' +
      '<td>Mfg: ' + m.mfg_date + '<br>Exp: ' + m.exp_date + '</td>' +
      '<td>Qty: ' + m.batch_qty + '<br>Total Cost: ₹' + (Number(m.raw_material_cost) + Number(m.packaging_cost) + Number(m.other_mfg_cost)).toFixed(2) + '</td>' +
      '<td><strong>₹' + m.unit_landing_cost + ' / unit</strong></td>' +
      '<td><span class="badge ' + (m.qc_status === 'Approved' ? 'online' : 'wholesale') + '">' + m.qc_status + '</span></td>' +
    '</tr>'
  ).join('') || '<tr><td colspan="5">No manufacturing batches logged yet.</td></tr>';
}
