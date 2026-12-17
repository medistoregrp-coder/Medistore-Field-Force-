async function updateStockQty(e) {
  e.preventDefault();
  const r = currentProfile.role;
  const prodId = document.getElementById('stProduct').value;
  const batchNo = document.getElementById('stBatch').value.trim() || 'BATCH-01';
  const expDate = document.getElementById('stExpiry').value || null;
  const qty = parseInt(document.getElementById('stQty').value) || 0;
  let ownerType = 'warehouse_ops';
  let ownerId = null;

  if (['super_admin', 'vp'].includes(r)) {
    ownerType = document.getElementById('stBucket').value;
    if (ownerType === 'distributor_partner') ownerId = document.getElementById('stPartner').value || null;
  } else if (['channel_partner', 'stockist'].includes(r)) {
    ownerType = 'distributor_partner';
    ownerId = currentProfile.id;
  }

  const { error } = await sb.from('stock_inventory').upsert({
    company_id: currentProfile.company_id, product_id: prodId, owner_type: ownerType, owner_id: ownerId,
    batch_no: batchNo, expiry_date: expDate, qty_available: qty, updated_at: new Date().toISOString()
  }, { onConflict: 'product_id,owner_type,owner_id,batch_no' });

  if (error) notify(error.message, true);
  else { notify('Batch stock updated!'); e.target.reset(); loadStockInventory(); }
}

async function loadStockInventory() {
  const r = currentProfile.role;
  const stProd = document.getElementById('stProduct');
  if (stProd) stProd.innerHTML = allProducts.map(p => '<option value="' + p.id + '">' + p.name + ' (' + p.unit + ')</option>').join('');

  const bucketRow = document.getElementById('vpStockBucketRow');
  if (bucketRow) {
    bucketRow.classList.toggle('hidden', !['super_admin', 'vp'].includes(r));
    const dists = visibleProfiles.filter(u => ['stockist', 'channel_partner'].includes(u.role));
    document.getElementById('stPartner').innerHTML = '<option value="">-- N/A (Warehouse/Master) --</option>' +
      dists.map(d => '<option value="' + d.id + '">' + d.full_name + '</option>').join('');
  }

  const { data: stocks } = await sb.from('stock_inventory').select('*').order('expiry_date', { ascending: true, nullsFirst: false });
  const prodMap = Object.fromEntries(allProducts.map(p => [p.id, p.name]));
  const nameMap = Object.fromEntries(visibleProfiles.map(u => [u.id, u.full_name]));

  const tbody = document.getElementById('stockTable');
  if (tbody) {
    tbody.innerHTML = (stocks || []).map(s => {
      const holder = s.owner_type === 'master_hq' ? 'Master HQ (VP/Super Admin)'
        : (s.owner_type === 'warehouse_ops' ? 'Warehouse (Accounts/Logistics)' : 'Partner: ' + (nameMap[s.owner_id] || 'Distributor'));
      const isNearExpiry = s.expiry_date && ((new Date(s.expiry_date) - new Date()) / (1000 * 3600 * 24) <= 90);
      const expBadge = s.expiry_date ? '<span class="badge ' + (isNearExpiry ? 'disabled' : 'online') + '">Exp: ' + s.expiry_date + '</span>' : '<small>No Expiry</small>';
      return '<tr><td><strong>' + (prodMap[s.product_id] || 'Product') + '</strong><br><small>Batch: ' + (s.batch_no || '—') + '</small></td><td>' + holder + '</td><td>' + expBadge + '</td><td><strong>' + s.qty_available + '</strong></td></tr>';
    }).join('') || '<tr><td colspan="4">No batch stock entries yet.</td></tr>';
  }
}
