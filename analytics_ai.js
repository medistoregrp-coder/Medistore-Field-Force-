let cachedAiMetrics = null;

async function initAnalyticsAndAiModule() {
  if (!currentProfile) return;
  if (!hasRight('view_ai')) {
    document.getElementById('navAi')?.classList.add('hidden');
    return;
  }
  await runAiReportManager();
}

async function runAiReportManager() {
  const out = document.getElementById('aiReportOutput');
  if (!out) return;
  out.innerHTML = '<div class="alert">Analyzing live Products, Retail/Distributors, Sales & Active Team...</div>';

  const today = new Date().toISOString().split('T')[0];
  const [{ data: orders }, { data: orderItems }, { data: shifts }, { data: returns }] = await Promise.all([
    sb.from('orders').select('id, party_id, total_amount, accounts_status, payment_status'),
    sb.from('order_items').select('product_id, qty, line_total'),
    sb.from('attendance_shifts').select('user_id').eq('shift_date', today),
    sb.from('return_claims').select('claim_value, status')
  ]);

  const validOrders = (orders || []).filter(o => o.accounts_status !== 'rejected');
  const totalSales = validOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const unpaidDues = validOrders.filter(o => o.payment_status !== 'paid').reduce((s, o) => s + Number(o.total_amount || 0), 0);

  const prodStats = (allProducts || []).map(p => {
    const matching = (orderItems || []).filter(it => it.product_id === p.id);
    const qtySold = matching.reduce((s, it) => s + Number(it.qty || 0), 0);
    const rev = matching.reduce((s, it) => s + Number(it.line_total || 0), 0);
    const tier = qtySold >= 10 ? 'Good-Selling' : (qtySold > 0 ? 'Average' : 'Slow / Zero Orders');
    return { name: p.name, sector: p.sector, qtySold, rev, tier };
  }).sort((a, b) => b.rev - a.rev);

  const clientStats = (allParties || []).filter(p => p.is_active !== false).map(c => {
    const cOrders = validOrders.filter(o => o.party_id === c.id);
    const vol = cOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
    const tier = vol >= 5000 ? 'Top Performing' : (vol > 0 ? 'Active' : 'Zero Orders');
    return { shop: c.shop_name, type: c.business_type, vol, count: cOrders.length, outcome: c.last_visit_outcome || 'Not Visited', tier };
  }).sort((a, b) => b.vol - a.vol);

  cachedAiMetrics = { totalSales, unpaidDues, prodStats, clientStats, activeReps: (shifts || []).length, returnCount: (returns || []).length };

  const topProdsHtml = prodStats.slice(0, 8).map(p =>
    '<tr><td><strong>' + p.name + '</strong> <small>(' + p.sector + ')</small></td><td>' + p.qtySold + '</td><td>₹' + p.rev.toFixed(0) + '</td><td><strong>' + p.tier + '</strong></td></tr>'
  ).join('') || '<tr><td colspan="4">No products found.</td></tr>';

  const topClientsHtml = clientStats.slice(0, 8).map(c =>
    '<tr><td><strong>' + c.shop + '</strong></td><td>' + c.count + '</td><td>₹' + c.vol.toFixed(0) + '</td><td>' + c.outcome + '</td><td><strong>' + c.tier + '</strong></td></tr>'
  ).join('') || '<tr><td colspan="5">No clients found.</td></tr>';

  out.innerHTML =
    '<div class="meta-grid" style="margin-bottom:14px;">' +
      '<div class="meta-item"><small>Total Sales Volume</small><span>₹' + totalSales.toFixed(2) + '</span></div>' +
      '<div class="meta-item"><small>Unpaid Credit Dues</small><span>₹' + unpaidDues.toFixed(2) + '</span></div>' +
      '<div class="meta-item"><small>Active Staff Today</small><span>' + (shifts || []).length + ' On Duty</span></div>' +
      '<div class="meta-item"><small>Return Claims</small><span>' + (returns || []).length + ' Claims</span></div>' +
    '</div><div class="grid-2">' +
      '<div><h4>Product Velocity</h4><table><thead><tr><th>Product</th><th>Sold</th><th>Revenue</th><th>AI Grade</th></tr></thead><tbody>' + topProdsHtml + '</tbody></table></div>' +
      '<div><h4>Client & Distributor Ranking</h4><table><thead><tr><th>Client</th><th>Orders</th><th>Volume</th><th>Visit</th><th>AI Grade</th></tr></thead><tbody>' + topClientsHtml + '</tbody></table></div>' +
    '</div>';
}

function askAiReportAssistant(e) {
  e.preventDefault();
  const q = (document.getElementById('aiChatInput')?.value || '').toLowerCase();
  const resBox = document.getElementById('aiChatResponse');
  if (!resBox || !cachedAiMetrics) return;

  if (q.includes('product') || q.includes('selling') || q.includes('slow') || q.includes('best')) {
    const good = cachedAiMetrics.prodStats.filter(p => p.qtySold > 0).slice(0, 5).map(p => p.name + ' (' + p.qtySold + ' units)').join(', ') || 'None yet';
    const bad = cachedAiMetrics.prodStats.filter(p => p.qtySold === 0).slice(0, 6).map(p => p.name).join(', ') || 'None';
    resBox.innerHTML = '<strong>AI Product Analysis:</strong><br>• <strong>Selling Products:</strong> ' + good + '<br>• <strong>Zero-Order Products:</strong> ' + bad;
  } else if (q.includes('client') || q.includes('retail') || q.includes('distributor') || q.includes('shop')) {
    const topC = cachedAiMetrics.clientStats.filter(c => c.vol > 0).slice(0, 5).map(c => c.shop + ' (₹' + c.vol.toFixed(0) + ')').join(', ') || 'None yet';
    const zeroC = cachedAiMetrics.clientStats.filter(c => c.vol === 0).slice(0, 6).map(c => c.shop).join(', ') || 'None';
    resBox.innerHTML = '<strong>AI Client Analysis:</strong><br>• <strong>Top Buyers:</strong> ' + topC + '<br>• <strong>Outlets Without Orders:</strong> ' + zeroC;
  } else if (q.includes('due') || q.includes('credit') || q.includes('unpaid')) {
    resBox.innerHTML = '<strong>AI Credit Summary:</strong> Total Unpaid Credit Dues stand at <strong>₹' + cachedAiMetrics.unpaidDues.toFixed(2) + '</strong> out of <strong>₹' + cachedAiMetrics.totalSales.toFixed(2) + '</strong> total sales.';
  } else {
    resBox.innerHTML = '<strong>Executive Snapshot:</strong> Total Sales: <strong>₹' + cachedAiMetrics.totalSales.toFixed(2) + '</strong> | Unpaid Dues: <strong>₹' + cachedAiMetrics.unpaidDues.toFixed(2) + '</strong> | Active Staff Today: <strong>' + cachedAiMetrics.activeReps + '</strong> | Return Claims: <strong>' + cachedAiMetrics.returnCount + '</strong>.';
  }
}
