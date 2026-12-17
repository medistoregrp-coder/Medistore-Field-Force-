let editingProductId = null;

async function syncCustomDivisions() {
  try {
    const { data } = await sb.from('product_divisions').select('*').order('name');
    const dbNames = (data || []).map(d => d.name);
    const prodNames = allProducts.map(p => p.sector).filter(Boolean);
    customDivisions = Array.from(new Set(['Bitly', 'Himalayan Heat', 'Cool It', 'Taras', ...dbNames, ...prodNames]));
  } catch (e) {}

  const formSel = document.getElementById('prSector');
  if (formSel) formSel.innerHTML = customDivisions.map(d => '<option value="' + d + '">' + d + '</option>').join('');

  const filtSel = document.getElementById('catalogCategoryFilter');
  if (filtSel) {
    const prev = filtSel.value || 'all';
    filtSel.innerHTML = '<option value="all">All Divisions / Categories</option>' +
      customDivisions.map(d => '<option value="' + d + '">' + d + '</option>').join('');
    filtSel.value = prev;
  }
}

async function addNewCustomDivision() {
  const inp = document.getElementById('newCustomDivInput');
  const val = (inp?.value || '').trim();
  if (!val) { notify('Enter a division/category name first.', true); return; }
  const { error } = await sb.from('product_divisions').insert({ company_id: currentProfile.company_id, name: val });
  if (error && !error.message.includes('duplicate')) { notify(error.message, true); return; }
  if (inp) inp.value = '';
  notify('Division "' + val + '" added!');
  await syncCustomDivisions();
}

async function removeCustomDivision() {
  const divName = document.getElementById('prSector')?.value;
  if (!divName || !confirm('Remove division "' + divName + '" from dropdown?')) return;
  await sb.from('product_divisions').delete().eq('company_id', currentProfile.company_id).eq('name', divName);
  customDivisions = customDivisions.filter(d => d !== divName);
  notify('Division "' + divName + '" removed.');
  await syncCustomDivisions();
}

function handleCatalogUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 2000 * 1024) { notify('Upload image/PDF under 2 MB.', true); e.target.value = ''; return; }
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
  await syncCustomDivisions();

  const oProd = document.getElementById('oProduct');
  if (oProd) {
    oProd.innerHTML = allProducts.map(pr =>
      '<option value="' + pr.id + '">[' + pr.sector + '] ' + pr.name + ' (MRP ₹' + pr.mrp + ' • GST ' + (pr.gst_pct || 12) + '%)</option>'
    ).join('');
  }
  renderFilteredCatalog();
  if (typeof updateOrderRate === 'function') updateOrderRate();
}

function renderFilteredCatalog() {
  const catFilter = document.getElementById('catalogCategoryFilter')?.value || 'all';
  const priceFilter = document.getElementById('catalogPriceFilter')?.value || 'all';
  const searchTxt = (document.getElementById('catalogSearchInput')?.value || '').toLowerCase().trim();
  const isVpOrSuper = ['super_admin', 'vp'].includes(currentProfile.role);

  const filtered = allProducts.filter(pr => {
    const matchCat = catFilter === 'all' || (pr.sector || '').toLowerCase() === catFilter.toLowerCase();
    const mrp = Number(pr.mrp || 0);
    const matchPrice = priceFilter === 'all' ||
      (priceFilter === 'under100' && mrp < 100) ||
      (priceFilter === '100to500' && mrp >= 100 && mrp <= 500) ||
      (priceFilter === 'above500' && mrp > 500) ||
      (priceFilter === 'scheme' && Boolean(pr.active_scheme));
    const matchTxt = !searchTxt ||
      (pr.name || '').toLowerCase().includes(searchTxt) ||
      (pr.sector || '').toLowerCase().includes(searchTxt) ||
      (pr.product_details || '').toLowerCase().includes(searchTxt) ||
      (pr.active_scheme || '').toLowerCase().includes(searchTxt) ||
      String(pr.mrp).includes(searchTxt);
    return matchCat && matchPrice && matchTxt;
  });

  const tbody = document.getElementById('productsTable');
  if (!tbody) return;
  if (filtered.length === 0) { tbody.innerHTML = '<tr><td colspan="7">No products match your filter.</td></tr>'; return; }

  tbody.innerHTML = filtered.map(pr => {
    let mediaHtml = '—';
    if (pr.catalog_url) {
      if (pr.catalog_url.startsWith('data:image')) {
        mediaHtml = '<img src="' + pr.catalog_url + '" onclick="openDataUrlInNewTab(this.src, \'' + pr.name.replace(/'/g, '') + '\')" style="width:48px;height:48px;object-fit:cover;border-radius:8px;border:1px solid #10b981;cursor:pointer;" />';
      } else if (pr.catalog_url.startsWith('data:application/pdf')) {
        mediaHtml = '<button type="button" class="btn-sm btn-view" onclick="openDataUrlInNewTab(\'' + pr.catalog_url + '\', \'' + pr.name.replace(/'/g, '') + '\')">PDF</button>';
      } else {
        mediaHtml = '<a href="' + pr.catalog_url + '" target="_blank" style="color:#059669;font-weight:800;">View ↗</a>';
      }
    }
    const actions = isVpOrSuper
      ? '<button type="button" class="btn-sm btn-warn" onclick="startEditProduct(\'' + pr.id + '\')">Edit</button>' +
        '<button type="button" class="btn-sm btn-del" onclick="removeProduct(\'' + pr.id + '\')">Del</button>'
      : '—';
    return '<tr>' +
      '<td><span class="badge retail">' + pr.sector + '</span><br><small>HSN: ' + (pr.hsn_code || '3004') + '</small></td>' +
      '<td><strong>' + pr.name + '</strong><br><small style="color:#475569;">' + (pr.product_details || 'Standard Pack') + '</small></td>' +
      '<td>MRP: ₹' + pr.mrp + '<br>Ret: ₹' + pr.retail_rate + ' | Dist: ₹' + pr.distributor_rate + '</td>' +
      '<td><strong>' + (pr.gst_pct || 12) + '%</strong></td>' +
      '<td><span class="badge wholesale">' + (pr.active_scheme || 'No Scheme') + '</span></td>' +
      '<td>' + mediaHtml + '</td><td>' + actions + '</td></tr>';
  }).join('');
}

function startEditProduct(prodId) {
  const pr = allProducts.find(p => p.id === prodId);
  if (!pr) return;
  editingProductId = pr.id;
  document.getElementById('productFormHeading').textContent = 'Edit Product: ' + pr.name;
  document.getElementById('prSaveBtn').textContent = 'Update Product';
  document.getElementById('prCancelEditBtn').classList.remove('hidden');

  document.getElementById('prSector').value = pr.sector || customDivisions[0];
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
  editingProductId = null; pendingCatalogDataUrl = null;
  document.getElementById('productFormHeading').textContent = 'Add Product — VP & Super Admin Only';
  document.getElementById('prSaveBtn').textContent = 'Save Product';
  document.getElementById('prCancelEditBtn').classList.add('hidden');
  document.getElementById('prRetail').dataset.manual = '';
  document.getElementById('prImagePreview')?.classList.add('hidden');
  document.getElementById('productForm').reset();
}

async function addProduct(e) {
  e.preventDefault();
  const manualUrl = document.getElementById('prCatalogUrl').value.trim();
  const payload = {
    company_id: currentProfile.company_id, sector: document.getElementById('prSector').value,
    sku_code: document.getElementById('prSku').value.trim(), hsn_code: document.getElementById('prHsn').value.trim() || '3004',
    name: document.getElementById('prName').value.trim(), product_details: document.getElementById('prDetails').value.trim() || null,
    active_scheme: document.getElementById('prScheme').value.trim() || null, unit: document.getElementById('prUnit').value.trim(),
    mrp: parseFloat(document.getElementById('prMrp').value), retail_rate: parseFloat(document.getElementById('prRetail').value),
    distributor_rate: parseFloat(document.getElementById('prDist').value), gst_pct: parseFloat(document.getElementById('prGst').value) || 12,
    tax_mode: document.getElementById('prTaxMode').value, master_stock_qty: parseInt(document.getElementById('prStock').value) || 0,
    catalog_url: pendingCatalogDataUrl || manualUrl || null, catalog_type: pendingCatalogType || (manualUrl ? 'pdf' : 'image')
  };
  const res = editingProductId
    ? await sb.from('products').update(payload).eq('id', editingProductId)
    : await sb.from('products').insert(payload);
  if (res.error) notify(res.error.message, true);
  else { notify(editingProductId ? 'Product updated!' : 'Product added!'); cancelEditProduct(); await loadProducts(); }
}

async function removeProduct(prodId) {
  if (!confirm('Remove this product?')) return;
  const { error } = await sb.from('products').update({ is_active: false }).eq('id', prodId);
  if (error) notify(error.message, true); else { notify('Product removed.'); loadProducts(); }
}
