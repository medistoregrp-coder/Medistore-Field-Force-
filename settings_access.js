let appSettings = {
  sales_config: { default_gst: 12, max_discount_pct: 15, invoice_prefix: 'MED', proforma_prefix: 'PRO', default_credit_days: 30, allow_negative_stock: false },
  access_config: { require_punch_selfie: false, allow_manual_map_pin: true, gps_ping_minutes: 3, geofence_meters: 250, enable_ai_chat: true, enable_mfg: true },
  role_rights: {},
  user_overrides: {},
  dummy_distributors: [
    { id: 'dummy_imphal', name: 'Imphal Valley Pharma Distributors (Dummy)', gstin: '14AABCI1234F1Z5', address: 'Thangal Bazar, Imphal, Manipur' },
    { id: 'dummy_siliguri', name: 'North Bengal Medico Agency (Dummy)', gstin: '19AABCN5678G1Z2', address: 'Sevoke Road, Siliguri, WB' }
  ]
};

const ALL_PERMS = [
  { key: 'view_duty', label: 'Duty & GPS' },
  { key: 'view_map', label: 'Live Team GPS' },
  { key: 'create_order', label: 'Orders/Dist Bill' },
  { key: 'view_clients', label: 'Clients & KYB' },
  { key: 'manage_beat', label: 'Assign Beat/Target' },
  { key: 'view_ai', label: 'AI Insights' },
  { key: 'approve_bill', label: 'Medistore Letterhead' },
  { key: 'manage_stock', label: 'Manage Stock' },
  { key: 'manage_team', label: 'Manage Team' },
  { key: 'export_csv', label: 'Download CSV (VP/Super)' }
];

const TEAM_ADMIN_ROLES = ['super_admin', 'vp', 'local_admin', 'hr'];
const EXPORT_ADMIN_ROLES = ['super_admin', 'vp'];
const COMPANY_BILL_ROLES = ['super_admin', 'vp', 'accounts_manager', 'accounts'];

function isPermLocked(roleKey, permKey) {
  if (roleKey === 'hr' && ['view_map', 'create_order', 'approve_bill'].includes(permKey)) return true;
  if (permKey === 'manage_team' && !TEAM_ADMIN_ROLES.includes(roleKey)) return true;
  if (permKey === 'export_csv' && !EXPORT_ADMIN_ROLES.includes(roleKey)) return true;
  if (permKey === 'approve_bill' && !COMPANY_BILL_ROLES.includes(roleKey)) return true;
  return false;
}

function hasRight(permKey) {
  if (!currentProfile) return false;
  const r = currentProfile.role;
  if (r === 'super_admin' || r === 'vp') return true;
  if (permKey === 'manage_team') return TEAM_ADMIN_ROLES.includes(r);
  if (permKey === 'export_csv') return EXPORT_ADMIN_ROLES.includes(r);
  if (permKey === 'approve_bill') return COMPANY_BILL_ROLES.includes(r);
  if (isPermLocked(r, permKey)) return false;

  const userOv = appSettings.user_overrides?.[currentProfile.id];
  if (userOv && typeof userOv[permKey] === 'boolean') return userOv[permKey];

  const roleVal = appSettings.role_rights?.[r]?.[permKey];
  if (typeof roleVal === 'boolean') return roleVal;

  if (['regional_manager', 'sales_manager', 'senior_sales', 'sales_rep'].includes(r)) {
    return ['view_duty', 'view_map', 'create_order', 'view_clients', 'view_ai'].includes(permKey);
  }
  if (r === 'hr') return ['manage_team', 'view_clients'].includes(permKey);
  if (['accounts_manager', 'accounts'].includes(r)) return ['approve_bill', 'manage_stock'].includes(permKey);
  if (['logistics_manager', 'logistics'].includes(r)) return ['manage_stock'].includes(permKey);
  if (['channel_partner', 'stockist'].includes(r)) return ['create_order', 'view_clients', 'manage_stock'].includes(permKey);
  return false;
}

async function initSettingsModule() {
  if (!currentProfile) return;
  const { data } = await sb.from('app_settings').select('*').eq('company_id', currentProfile.company_id).maybeSingle();
  if (data) {
    appSettings.sales_config = Object.assign(appSettings.sales_config, data.sales_config || {});
    appSettings.access_config = Object.assign(appSettings.access_config, data.access_config || {});
    appSettings.role_rights = data.role_rights || {};
    appSettings.user_overrides = data.user_overrides || {};
    if (Array.isArray(data.dummy_distributors)) appSettings.dummy_distributors = data.dummy_distributors;
  }

  if (!hasRight('view_duty')) document.getElementById('navDuty')?.classList.add('hidden');
  if (!hasRight('create_order')) document.getElementById('navOrders')?.classList.add('hidden');
  if (!hasRight('view_clients')) document.getElementById('navClients')?.classList.add('hidden');
  if (!hasRight('view_ai')) document.getElementById('navAi')?.classList.add('hidden');
  if (!appSettings.access_config.enable_ai_chat) document.getElementById('aiChatBox')?.classList.add('hidden');
  if (!appSettings.access_config.enable_mfg) document.getElementById('navMfg')?.classList.add('hidden');

  if (!['super_admin', 'vp', 'local_admin'].includes(currentProfile.role)) return;

  document.getElementById('navSettings')?.classList.remove('hidden');
  const sec = document.getElementById('tabSettings');
  if (sec) {
    sec.innerHTML = buildSettingsHtml();
    populateSettingsForm();
  }
}

function buildSettingsHtml() {
  const roles = ['regional_manager', 'sales_manager', 'senior_sales', 'sales_rep', 'accounts_manager', 'accounts', 'logistics_manager', 'logistics', 'hr', 'channel_partner', 'stockist'];

  const matrixRows = roles.map(rk => {
    const label = ROLE_META[rk]?.label || rk;
    const cells = ALL_PERMS.map(p => {
      const locked = isPermLocked(rk, p.key);
      const defOn = (rk === 'hr' && p.key === 'manage_team') || (['accounts', 'accounts_manager'].includes(rk) && p.key === 'approve_bill');
      return '<td style="text-align:center;"><input type="checkbox" style="width:auto;" id="perm_' + rk + '_' + p.key + '" ' + (defOn ? 'checked' : '') + ' ' + (locked ? 'disabled' : '') + ' /></td>';
    }).join('');
    return '<tr><td><strong>' + label + '</strong></td>' + cells + '</tr>';
  }).join('');

  const userChecks = ALL_PERMS.map(p =>
    '<label style="display:flex;align-items:center;gap:6px;text-transform:none;font-size:12.5px;"><input type="checkbox" style="width:auto;" id="uov_' + p.key + '" /> ' + p.label + '</label>'
  ).join('');

  return '<div class="card"><h2>1. Dummy Distributors Master (For Reps Without Assigned Distributor)</h2>' +
    '<p style="font-size:12px;color:#475569;">Add territory dummy distributors (e.g., Imphal, Siliguri) so reps without a paired distributor can still print valid Distributor Letterhead bills:</p>' +
    '<div class="row-2" style="margin-bottom:10px;"><input id="newDummyName" type="text" placeholder="Dummy Distributor Firm Name *" /><input id="newDummyGst" type="text" placeholder="GSTIN (Optional)" /></div>' +
    '<div class="row-2" style="margin-bottom:10px;"><input id="newDummyAddr" type="text" placeholder="Full Market Address *" /><button type="button" class="btn-checkpoint" onclick="addDummyDistributor()">+ Add Dummy Distributor</button></div>' +
    '<div id="dummyDistListBox"></div></div>' +

    '<div class="card"><h2>2. Sales, Discount & Billing Configuration</h2><div class="grid-2">' +
    '<div class="field"><label>Default GST Slab (%)</label><input type="number" id="cfgDefaultGst" value="12" /></div>' +
    '<div class="field"><label>Max Trade Discount (%)</label><input type="number" id="cfgMaxDisc" value="15" /></div>' +
    '<div class="field"><label>Company Invoice Prefix</label><input type="text" id="cfgInvPrefix" value="MED" /></div>' +
    '<div class="field"><label>Distributor Proforma Prefix</label><input type="text" id="cfgProPrefix" value="PRO" /></div>' +
    '<div class="field"><label>Default Credit Days</label><input type="number" id="cfgCreditDays" value="30" /></div>' +
    '<div class="field"><label>Negative Stock Policy</label><select id="cfgNegStock"><option value="false">Block Negative Stock</option><option value="true">Allow Negative Stock</option></select></div>' +
    '</div></div>' +

    '<div class="card"><h2>3. Team Role Permissions Matrix</h2>' +
    '<p style="font-size:12px;color:#475569;">Medistore Letterhead is locked strictly to Accounts, VP & Super Admin. Team Add/Remove is locked to Admin & HR.</p>' +
    '<div style="overflow-x:auto;"><table><thead><tr><th>Team Role</th>' + ALL_PERMS.map(p => '<th style="text-align:center;">' + p.label + '</th>').join('') + '</tr></thead>' +
    '<tbody>' + matrixRows + '</tbody></table></div></div>' +

    '<div class="card"><h2>4. Individual Team Member Access Override</h2>' +
    '<div class="field"><label>Select Team Member</label><select id="cfgUserSelect" onchange="loadUserOverrideCheckboxes()"></select></div>' +
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;padding:12px;background:#f8fafc;border-radius:10px;border:1px solid #cbd5e1;">' + userChecks + '</div>' +
    '<button type="button" class="btn-primary" style="margin-top:14px;" onclick="saveAllSettings()">Save All Settings, Dummy Distributors & User Rights</button></div>';
}

function renderDummyDistributorsList() {
  const box = document.getElementById('dummyDistListBox');
  if (!box) return;
  box.innerHTML = (appSettings.dummy_distributors || []).map((d, idx) =>
    '<div style="padding:7px 10px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;">' +
    '<div><strong>' + d.name + '</strong> | GST: ' + (d.gstin || 'URP') + '<br><small>' + d.address + '</small></div>' +
    '<button type="button" class="btn-sm btn-del" onclick="removeDummyDistributor(' + idx + ')">Remove</button></div>'
  ).join('') || '<small>No dummy distributors added yet.</small>';
}

function addDummyDistributor() {
  const name = document.getElementById('newDummyName')?.value.trim();
  const gstin = document.getElementById('newDummyGst')?.value.trim() || 'URP';
  const address = document.getElementById('newDummyAddr')?.value.trim();
  if (!name || !address) { notify('Enter Dummy Distributor Name and Address.', true); return; }
  appSettings.dummy_distributors.push({ id: 'dummy_' + Date.now(), name, gstin, address });
  document.getElementById('newDummyName').value = '';
  document.getElementById('newDummyGst').value = '';
  document.getElementById('newDummyAddr').value = '';
  renderDummyDistributorsList();
  notify('Added to list — click "Save All Settings" below to store permanently.');
}

function removeDummyDistributor(idx) {
  appSettings.dummy_distributors.splice(idx, 1);
  renderDummyDistributorsList();
}

function populateSettingsForm() {
  renderDummyDistributorsList();
  const s = appSettings.sales_config;
  document.getElementById('cfgDefaultGst').value = s.default_gst ?? 12;
  document.getElementById('cfgMaxDisc').value = s.max_discount_pct ?? 15;
  document.getElementById('cfgInvPrefix').value = s.invoice_prefix || 'MED';
  document.getElementById('cfgProPrefix').value = s.proforma_prefix || 'PRO';
  document.getElementById('cfgCreditDays').value = s.default_credit_days ?? 30;
  document.getElementById('cfgNegStock').value = String(Boolean(s.allow_negative_stock));

  Object.entries(appSettings.role_rights || {}).forEach(([rk, perms]) => {
    Object.entries(perms || {}).forEach(([pk, val]) => {
      const cb = document.getElementById('perm_' + rk + '_' + pk);
      if (cb && !cb.disabled) cb.checked = Boolean(val);
    });
  });

  const uSel = document.getElementById('cfgUserSelect');
  if (uSel) {
    uSel.innerHTML = '<option value="">-- Select Staff Member --</option>' +
      (visibleProfiles || []).filter(u => !['super_admin', 'vp'].includes(u.role)).map(u =>
        '<option value="' + u.id + '">' + u.full_name + ' (' + (ROLE_META[u.role]?.label || u.role) + ')</option>'
      ).join('');
  }
}

function loadUserOverrideCheckboxes() {
  const uid = document.getElementById('cfgUserSelect')?.value;
  const member = (visibleProfiles || []).find(u => u.id === uid);
  ALL_PERMS.forEach(p => {
    const cb = document.getElementById('uov_' + p.key);
    if (!cb) return;
    if (!member) { cb.checked = false; cb.disabled = true; return; }
    cb.disabled = isPermLocked(member.role, p.key);
    if (p.key === 'manage_team') { cb.checked = TEAM_ADMIN_ROLES.includes(member.role); return; }
    if (p.key === 'export_csv') { cb.checked = EXPORT_ADMIN_ROLES.includes(member.role); return; }
    if (p.key === 'approve_bill') { cb.checked = COMPANY_BILL_ROLES.includes(member.role); return; }
    const ov = appSettings.user_overrides?.[uid];
    if (ov && typeof ov[p.key] === 'boolean') cb.checked = ov[p.key];
    else cb.checked = Boolean(appSettings.role_rights?.[member.role]?.[p.key]);
  });
}

async function saveAllSettings() {
  const roles = ['regional_manager', 'sales_manager', 'senior_sales', 'sales_rep', 'accounts_manager', 'accounts', 'logistics_manager', 'logistics', 'hr', 'channel_partner', 'stockist'];
  const newRights = {};
  roles.forEach(rk => {
    newRights[rk] = {};
    ALL_PERMS.forEach(p => {
      if (p.key === 'manage_team') { newRights[rk][p.key] = TEAM_ADMIN_ROLES.includes(rk); return; }
      if (p.key === 'export_csv') { newRights[rk][p.key] = EXPORT_ADMIN_ROLES.includes(rk); return; }
      if (p.key === 'approve_bill') { newRights[rk][p.key] = COMPANY_BILL_ROLES.includes(rk); return; }
      const cb = document.getElementById('perm_' + rk + '_' + p.key);
      newRights[rk][p.key] = cb && !cb.disabled ? cb.checked : false;
    });
  });

  const uid = document.getElementById('cfgUserSelect')?.value;
  const member = (visibleProfiles || []).find(u => u.id === uid);
  const newOverrides = Object.assign({}, appSettings.user_overrides || {});
  if (uid && member) {
    newOverrides[uid] = {};
    ALL_PERMS.forEach(p => {
      if (p.key === 'manage_team') { newOverrides[uid][p.key] = TEAM_ADMIN_ROLES.includes(member.role); return; }
      if (p.key === 'export_csv') { newOverrides[uid][p.key] = EXPORT_ADMIN_ROLES.includes(member.role); return; }
      if (p.key === 'approve_bill') { newOverrides[uid][p.key] = COMPANY_BILL_ROLES.includes(member.role); return; }
      const cb = document.getElementById('uov_' + p.key);
      newOverrides[uid][p.key] = cb && !cb.disabled ? cb.checked : false;
    });
  }

  const payload = {
    company_id: currentProfile.company_id,
    sales_config: {
      default_gst: parseFloat(document.getElementById('cfgDefaultGst').value) || 12,
      max_discount_pct: parseFloat(document.getElementById('cfgMaxDisc').value) || 15,
      invoice_prefix: document.getElementById('cfgInvPrefix').value.trim() || 'MED',
      proforma_prefix: document.getElementById('cfgProPrefix').value.trim() || 'PRO',
      default_credit_days: parseInt(document.getElementById('cfgCreditDays').value) || 30,
      allow_negative_stock: document.getElementById('cfgNegStock').value === 'true'
    },
    access_config: appSettings.access_config,
    role_rights: newRights,
    user_overrides: newOverrides,
    dummy_distributors: appSettings.dummy_distributors,
    updated_at: new Date().toISOString()
  };

  const { error } = await sb.from('app_settings').upsert(payload, { onConflict: 'company_id' });
  if (error) notify(error.message, true);
  else {
    appSettings = payload;
    notify('All Settings, Dummy Distributors & User Rights saved!');
  }
}
