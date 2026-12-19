let appSettings = {
  sales_config: { default_gst: 12, max_discount_pct: 15, invoice_prefix: 'MED', proforma_prefix: 'PRO', allow_negative_stock: false },
  access_config: { require_punch_selfie: false, gps_ping_minutes: 3, geofence_meters: 250, enable_ai_chat: true, enable_mfg: true },
  role_rights: {}
};

function hasRight(permKey) {
  if (!currentProfile) return false;
  const r = currentProfile.role;
  if (r === 'super_admin' || r === 'vp') return true;
  if (r === 'hr' && ['view_map', 'create_order', 'approve_bill'].includes(permKey)) return false;
  return Boolean(appSettings.role_rights?.[r]?.[permKey]);
}

async function initSettingsModule() {
  if (!currentProfile) return;
  const { data } = await sb.from('app_settings').select('*').eq('company_id', currentProfile.company_id).maybeSingle();
  if (data) {
    appSettings.sales_config = Object.assign(appSettings.sales_config, data.sales_config || {});
    appSettings.access_config = Object.assign(appSettings.access_config, data.access_config || {});
    appSettings.role_rights = data.role_rights || {};
  }

  const maxDiscEl = document.getElementById('oDiscountPct');
  if (maxDiscEl && !['super_admin', 'vp'].includes(currentProfile.role)) {
    maxDiscEl.max = String(appSettings.sales_config.max_discount_pct ?? 15);
  }

  if (!appSettings.access_config.enable_ai_chat) document.getElementById('aiChatBox')?.classList.add('hidden');
  if (!appSettings.access_config.enable_mfg) document.getElementById('navMfg')?.classList.add('hidden');

  if (!['super_admin', 'vp', 'local_admin'].includes(currentProfile.role)) return;

  const navBar = document.querySelector('.nav') || document.getElementById('navProfile')?.parentElement;
  if (navBar && !document.getElementById('navSettings')) {
    const btn = document.createElement('button');
    btn.id = 'navSettings';
    btn.className = 'nav-btn';
    btn.textContent = '⚙️ Settings & Access';
    btn.onclick = () => showTab('settings');
    navBar.appendChild(btn);
  }

  const mainContainer = document.getElementById('tabProfile')?.parentElement;
  if (mainContainer && !document.getElementById('tabSettings')) {
    const sec = document.createElement('div');
    sec.id = 'tabSettings';
    sec.className = 'hidden';
    sec.innerHTML = buildSettingsHtml();
    mainContainer.appendChild(sec);
    populateSettingsForm();
  }
}

function buildSettingsHtml() {
  const roles = ['regional_manager', 'sales_manager', 'senior_sales', 'sales_rep', 'accounts_manager', 'accounts', 'logistics_manager', 'logistics', 'hr', 'channel_partner', 'stockist'];
  const perms = [
    { key: 'view_map', label: 'Live GPS Map' },
    { key: 'create_order', label: 'Create Orders' },
    { key: 'approve_bill', label: 'Approve GST Bills' },
    { key: 'manage_stock', label: 'Manage Stock' },
    { key: 'manage_team', label: 'Manage Staff' },
    { key: 'export_csv', label: 'Export CSV' }
  ];

  const matrixRows = roles.map(rk => {
    const label = ROLE_META[rk]?.label || rk;
    const cells = perms.map(p => {
      const locked = (rk === 'hr' && ['view_map', 'create_order', 'approve_bill'].includes(p.key));
      return '<td style="text-align:center;"><input type="checkbox" style="width:auto;" id="perm_' + rk + '_' + p.key + '" ' + (locked ? 'disabled title="Locked by Compliance"' : '') + ' /></td>';
    }).join('');
    return '<tr><td><strong>' + label + '</strong></td>' + cells + '</tr>';
  }).join('');

  return '<div class="card"><h2>1. Sales & Billing Configuration</h2>' +
    '<div class="grid-2">' +
    '<div class="field"><label>Default GST Slab (%)</label><input type="number" id="cfgDefaultGst" value="12" /></div>' +
    '<div class="field"><label>Max Allowed Trade Discount (%)</label><input type="number" id="cfgMaxDisc" value="15" /></div>' +
    '<div class="field"><label>Company Invoice Prefix</label><input type="text" id="cfgInvPrefix" value="MED" /></div>' +
    '<div class="field"><label>Distributor Proforma Prefix</label><input type="text" id="cfgProPrefix" value="PRO" /></div>' +
    '<div class="field"><label>Allow Negative Stock?</label><select id="cfgNegStock"><option value="false">No (Strict Stock Check)</option><option value="true">Yes</option></select></div>' +
    '</div></div>' +

    '<div class="card"><h2>2. Field Access & GPS Configuration</h2>' +
    '<div class="grid-2">' +
    '<div class="field"><label>Require Selfie on Punch-In?</label><select id="cfgReqSelfie"><option value="false">Optional</option><option value="true">Mandatory</option></select></div>' +
    '<div class="field"><label>Auto GPS Ping Interval (Mins)</label><input type="number" id="cfgGpsMins" value="3" min="1" max="30" /></div>' +
    '<div class="field"><label>Client Geo-Fence Radius (Meters)</label><input type="number" id="cfgGeoMeters" value="250" /></div>' +
    '<div class="field"><label>Enable Executive AI Chat?</label><select id="cfgAiChat"><option value="true">Enabled</option><option value="false">Hidden</option></select></div>' +
    '<div class="field"><label>Enable Manufacturing Tab?</label><select id="cfgMfgTab"><option value="true">Enabled</option><option value="false">Hidden</option></select></div>' +
    '</div></div>' +

    '<div class="card"><h2>3. User Rights & Role Permissions Matrix</h2>' +
    '<p style="font-size:12.5px;color:#475569;">HR Live GPS & Billing permissions remain locked OFF for privacy compliance.</p>' +
    '<div style="overflow-x:auto;"><table><thead><tr><th>Role</th>' + perms.map(p => '<th style="text-align:center;">' + p.label + '</th>').join('') + '</tr></thead>' +
    '<tbody>' + matrixRows + '</tbody></table></div>' +
    '<button type="button" class="btn-primary" style="margin-top:14px;" onclick="saveAllSettings()">Save All Settings & User Rights</button></div>';
}

function populateSettingsForm() {
  const s = appSettings.sales_config;
  const a = appSettings.access_config;
  document.getElementById('cfgDefaultGst').value = s.default_gst ?? 12;
  document.getElementById('cfgMaxDisc').value = s.max_discount_pct ?? 15;
  document.getElementById('cfgInvPrefix').value = s.invoice_prefix || 'MED';
  document.getElementById('cfgProPrefix').value = s.proforma_prefix || 'PRO';
  document.getElementById('cfgNegStock').value = String(Boolean(s.allow_negative_stock));

  document.getElementById('cfgReqSelfie').value = String(Boolean(a.require_punch_selfie));
  document.getElementById('cfgGpsMins').value = a.gps_ping_minutes ?? 3;
  document.getElementById('cfgGeoMeters').value = a.geofence_meters ?? 250;
  document.getElementById('cfgAiChat').value = String(a.enable_ai_chat !== false);
  document.getElementById('cfgMfgTab').value = String(a.enable_mfg !== false);

  Object.entries(appSettings.role_rights || {}).forEach(([rk, perms]) => {
    Object.entries(perms || {}).forEach(([pk, val]) => {
      const cb = document.getElementById('perm_' + rk + '_' + pk);
      if (cb && !cb.disabled) cb.checked = Boolean(val);
    });
  });
}

async function saveAllSettings() {
  const roles = ['regional_manager', 'sales_manager', 'senior_sales', 'sales_rep', 'accounts_manager', 'accounts', 'logistics_manager', 'logistics', 'hr', 'channel_partner', 'stockist'];
  const perms = ['view_map', 'create_order', 'approve_bill', 'manage_stock', 'manage_team', 'export_csv'];
  const newRights = {};
  roles.forEach(rk => {
    newRights[rk] = {};
    perms.forEach(pk => {
      const cb = document.getElementById('perm_' + rk + '_' + pk);
      newRights[rk][pk] = cb && !cb.disabled ? cb.checked : false;
    });
  });

  const payload = {
    company_id: currentProfile.company_id,
    sales_config: {
      default_gst: parseFloat(document.getElementById('cfgDefaultGst').value) || 12,
      max_discount_pct: parseFloat(document.getElementById('cfgMaxDisc').value) || 15,
      invoice_prefix: document.getElementById('cfgInvPrefix').value.trim() || 'MED',
      proforma_prefix: document.getElementById('cfgProPrefix').value.trim() || 'PRO',
      allow_negative_stock: document.getElementById('cfgNegStock').value === 'true'
    },
    access_config: {
      require_punch_selfie: document.getElementById('cfgReqSelfie').value === 'true',
      gps_ping_minutes: parseInt(document.getElementById('cfgGpsMins').value) || 3,
      geofence_meters: parseInt(document.getElementById('cfgGeoMeters').value) || 250,
      enable_ai_chat: document.getElementById('cfgAiChat').value === 'true',
      enable_mfg: document.getElementById('cfgMfgTab').value === 'true'
    },
    role_rights: newRights,
    updated_at: new Date().toISOString()
  };

  const { error } = await sb.from('app_settings').upsert(payload, { onConflict: 'company_id' });
  if (error) notify(error.message, true);
  else {
    appSettings = payload;
    notify('Sales Config, Access Rules & User Rights saved!');
  }
}
