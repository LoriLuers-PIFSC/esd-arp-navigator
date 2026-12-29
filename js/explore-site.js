(function () {
  const metrics = {
    ctd: {
      temperature: 'Temperature (°C)', salinity: 'Salinity (PSU)'
    },
    water: {
      ph: 'pH, total scale (calculated)', dic: 'Dissolved inorganic carbon (µmol/kg)',
      alkalinity: 'Total alkalinity (µmol/kg)', pco2: 'pCO₂ (µatm; calculated)',
      aragonite: 'Aragonite saturation (calculated)', temperature: 'Best temperature (°C)',
      salinity: 'Best salinity (PSS-78)'
    }
  };
  const svgNS = 'http://www.w3.org/2000/svg';
  const byId = id => document.getElementById(id);
  const format = value => new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(value);

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function svgElement(tag, attributes, text) {
    const node = document.createElementNS(svgNS, tag);
    Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, String(value)));
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function flagSummary(flags) {
    return Object.entries(flags).map(([flag, count]) => `${count} flag ${flag}`).join(', ');
  }

  function renderCau(records) {
    const target = byId('cau-results');
    target.replaceChildren();
    if (!records.length) {
      target.textContent = 'No CAU observations for this site.';
      return;
    }
    const allowed = byId('cau-qc').value === 'strict' ? [0] : [0, 2, 5];
    const summaries = OccObservations.summarizeCau(records, allowed);
    const wrapper = element('div');
    wrapper.className = 'table-wrap';
    const table = element('table');
    const head = element('thead');
    const header = element('tr');
    ['Deployment–recovery period', 'Mean rate', 'Units and quality'].forEach(label => header.appendChild(element('th', label)));
    head.appendChild(header);
    table.appendChild(head);
    const body = element('tbody');
    summaries.forEach(summary => {
      const row = element('tr');
      row.appendChild(element('td', `${summary.start} to ${summary.end}`));
      row.appendChild(element('td', summary.mean === null ? 'No records passing QC' : `${format(summary.mean)} g cm⁻² yr⁻¹`));
      const cell = element('td');
      const details = element('details');
      details.appendChild(element('summary', `n=${summary.unitCount} units; ${summary.includedRecords} included records${summary.includedRecords ? ' (' + flagSummary(summary.flags) + ')' : ''}`));
      const list = element('ul');
      summary.units.forEach(unit => {
        const unitLine = unit.mean === null ? `${unit.unit}: no records passing QC`
          : `${unit.unit}: mean ${format(unit.mean)} g cm⁻² yr⁻¹`;
        const item = element('li', unitLine);
        const includedRows = unit.rows.filter(record => allowed.includes(record.flag));
        const unitFlags = {};
        includedRows.forEach(record => { unitFlags[record.flag] = (unitFlags[record.flag] || 0) + 1; });
        item.title = `${unitLine}; ${includedRows.length} included records${includedRows.length ? ' (' + flagSummary(unitFlags) + ')' : ''}`;
        const sourceRows = element('ul');
        unit.rows.forEach(record => {
          const qc = OccObservations.flagLabels[record.flag] || 'Unknown flag';
          sourceRows.appendChild(element('li', `${format(record.rate)} — flag ${record.flag}: ${qc}${allowed.includes(record.flag) ? '' : ' (excluded)'}`));
        });
        item.appendChild(sourceRows);
        list.appendChild(item);
      });
      details.appendChild(list);
      cell.appendChild(details);
      row.appendChild(cell);
      body.appendChild(row);
    });
    table.appendChild(body);
    wrapper.appendChild(table);
    target.appendChild(wrapper);
  }

  function qualityInfo(row, metric) {
    if (metric === 'temperature') {
      return `Origin: ${row.temperature_origin || 'not recorded'}${row.temperature_origin === 'CTD' && row.temperature_flag ? '; CTD flag: ' + row.temperature_flag : ''}`;
    }
    if (metric === 'salinity') {
      const flag = row.salinity_origin === 'CTD' ? row.salinity_ctd_flag
        : row.salinity_origin === 'Bottle' ? row.salinity_bottle_flag : '';
      return `Origin: ${row.salinity_origin || 'not recorded'}${flag ? '; flag: ' + flag : ''}`;
    }
    if (metric === 'dic') return `DIC flag: ${row.dic_flag || 'not recorded'}`;
    if (metric === 'alkalinity') return `Alkalinity flag: ${row.alkalinity_flag || 'not recorded'}`;
    return `Associated flags — DIC: ${row.dic_flag || 'not recorded'}; alkalinity: ${row.alkalinity_flag || 'not recorded'}`;
  }

  function renderChart(kind, records) {
    const target = byId(`${kind}-results`);
    target.replaceChildren();
    const metric = byId(`${kind}-metric`).value;
    const minInput = byId(`${kind}-depth-min`);
    const maxInput = byId(`${kind}-depth-max`);
    const minDepth = minInput.value === '' ? -Infinity : Number(minInput.value);
    const maxDepth = maxInput.value === '' ? Infinity : Number(maxInput.value);
    if (minInput.validity.badInput || maxInput.validity.badInput || minDepth > maxDepth) {
      const error = element('p', 'Enter a valid depth range: minimum must not exceed maximum.');
      error.className = 'error';
      target.appendChild(error);
      return;
    }
    const rows = records.filter(row => Number.isFinite(row[metric]) && row.depth >= minDepth && row.depth <= maxDepth)
      .sort((a, b) => a.date.localeCompare(b.date) || a.depth - b.depth);
    if (!rows.length) {
      target.appendChild(element('p', 'No observations for this measurement and depth range.'));
      return;
    }
    const times = rows.map(row => Date.parse(row.date));
    const values = rows.map(row => row[metric]);
    const depths = rows.map(row => row.depth);
    let minTime = Math.min(...times), maxTime = Math.max(...times);
    let minValue = Math.min(...values), maxValue = Math.max(...values);
    const depthLow = Math.min(...depths), depthHigh = Math.max(...depths);
    if (minTime === maxTime) { minTime -= 43200000; maxTime += 43200000; }
    const padding = (maxValue - minValue) * 0.08 || Math.max(Math.abs(minValue) * 0.01, 0.01);
    minValue -= padding;
    maxValue += padding;
    const left = 75, right = 780, top = 20, bottom = 265;
    const x = time => left + (time - minTime) / (maxTime - minTime) * (right - left);
    const y = value => bottom - (value - minValue) / (maxValue - minValue) * (bottom - top);
    const svg = svgElement('svg', { viewBox: '0 0 800 305', class: 'chart', role: 'img',
      'aria-label': `${metrics[kind][metric]} versus UTC date; ${rows.length} individual observations` });
    for (let i = 0; i <= 4; i++) {
      const yy = top + (bottom - top) * i / 4;
      svg.appendChild(svgElement('line', { x1: left, y1: yy, x2: right, y2: yy, stroke: '#e2e8f0' }));
      svg.appendChild(svgElement('text', { x: left - 8, y: yy + 4, 'text-anchor': 'end' }, format(maxValue - (maxValue - minValue) * i / 4)));
    }
    for (let i = 0; i <= 4; i++) {
      const time = minTime + (maxTime - minTime) * i / 4;
      const iso = new Date(time).toISOString();
      const label = maxTime - minTime < 172800000 ? iso.slice(0, 16).replace('T', ' ') : iso.slice(0, 10);
      svg.appendChild(svgElement('text', { x: x(time), y: 286, 'text-anchor': 'middle' }, label));
    }
    rows.forEach(row => {
      const fraction = depthHigh === depthLow ? 0.5 : (row.depth - depthLow) / (depthHigh - depthLow);
      const color = `rgb(${Math.round(25 - 15 * fraction)}, ${Math.round(170 - 100 * fraction)}, ${Math.round(210 - 85 * fraction)})`;
      const circle = svgElement('circle', { cx: x(Date.parse(row.date)), cy: y(row[metric]), r: 4, fill: color, opacity: 0.8, tabindex: 0 });
      const id = kind === 'ctd' ? `Cast ${row.cast}` : `Sample ${row.sample}`;
      const quality = kind === 'water' ? `; ${qualityInfo(row, metric)}` : '';
      circle.appendChild(svgElement('title', {}, `${id}; ${row.date.replace('T', ' ').replace('Z', ' UTC')}; depth ${format(row.depth)} m; ${metrics[kind][metric]}: ${format(row[metric])}${quality}`));
      svg.appendChild(circle);
    });
    target.appendChild(element('p', `${metrics[kind][metric]} — ${rows.length} observations. Lighter points are shallower; darker points are deeper (${format(depthLow)}–${format(depthHigh)} m). Hover or focus a point for details.`));
    target.appendChild(svg);
    const details = element('details');
    details.appendChild(element('summary', 'View observation table'));
    const wrapper = element('div');
    wrapper.className = 'table-wrap';
    const table = element('table');
    const head = element('thead');
    const header = element('tr');
    ['Date (UTC)', 'Depth (m)', metrics[kind][metric], kind === 'ctd' ? 'Cast' : 'Sample and source quality'].forEach(label => header.appendChild(element('th', label)));
    head.appendChild(header);
    table.appendChild(head);
    const body = element('tbody');
    rows.forEach(row => {
      const tr = element('tr');
      [row.date.replace('T', ' ').replace('Z', ''), format(row.depth), format(row[metric]),
        kind === 'ctd' ? row.cast : `${row.sample}; ${qualityInfo(row, metric)}`]
        .forEach(value => tr.appendChild(element('td', value)));
      body.appendChild(tr);
    });
    table.appendChild(body);
    wrapper.appendChild(table);
    details.appendChild(wrapper);
    target.appendChild(details);
  }

  async function loadSite() {
    const siteId = new URLSearchParams(location.search).get('site');
    if (!siteId) throw new Error('No site was selected. Return to the map and choose an OCC site.');
    const responses = await Promise.all([fetch('data/occ_sites.geojson'), fetch('data/occ_site_observations.json')]);
    responses.forEach(response => {
      if (!response.ok) throw new Error(`Failed to load ${response.url} (${response.status})`);
    });
    const [geojson, data] = await Promise.all(responses.map(response => response.json()));
    if (!Array.isArray(geojson.features) || !data.sites || typeof data.sites !== 'object') {
      throw new Error('Site data has an invalid format.');
    }
    const site = geojson.features.find(feature => feature.properties.site_id === siteId);
    if (!site) throw new Error(`Site ${siteId} was not found in the OCC site list.`);
    const observations = data.sites[siteId] || { cau: [], ctd: [], water: [] };
    byId('site-title').textContent = `Explore ${siteId}`;
    byId('site-location').textContent = `${site.properties.island} · ${site.properties.region}`;
    document.title = `${siteId} | ESD ARP Navigator`;
    byId('site-content').hidden = false;
    byId('load-status').hidden = true;
    byId('cau-qc').addEventListener('change', () => renderCau(observations.cau));
    for (const kind of ['ctd', 'water']) {
      for (const suffix of ['metric', 'depth-min', 'depth-max']) {
        byId(`${kind}-${suffix}`).addEventListener('input', () => renderChart(kind, observations[kind]));
      }
      renderChart(kind, observations[kind]);
    }
    renderCau(observations.cau);
  }

  loadSite().catch(error => {
    console.error('Error loading site:', error);
    const status = byId('load-status');
    status.className = 'error';
    status.textContent = `Unable to load site: ${error.message}`;
  });
})();
