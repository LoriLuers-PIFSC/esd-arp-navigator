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

  function renderStrChart(rows, timeframe) {
    const target = byId('str-results');
    target.replaceChildren();
    const values = rows.flatMap(row => [row.mean, row.min, row.max]).filter(Number.isFinite);
    if (!rows.length || !values.length) {
      target.appendChild(element('p', 'No temperature observations are available for this timeframe.'));
      return;
    }

    let minValue = Math.min(...values), maxValue = Math.max(...values);
    const padding = (maxValue - minValue) * 0.08 || 0.01;
    minValue -= padding;
    maxValue += padding;
    const firstTime = rows[0].time, lastTime = rows[rows.length - 1].time;
    const timeSpan = lastTime === firstTime ? 3600000 : lastTime - firstTime;
    const left = 75, right = 780, top = 20, bottom = 265;
    const x = time => left + (time - firstTime) / timeSpan * (right - left);
    const y = value => bottom - (value - minValue) / (maxValue - minValue) * (bottom - top);
    const svg = svgElement('svg', {
      viewBox: '0 0 800 305', class: 'chart', role: 'img',
      'aria-label': `Hourly mean temperature and within-hour minimum and maximum for ${timeframe}`
    });

    for (let i = 0; i <= 4; i++) {
      const value = maxValue - (maxValue - minValue) * i / 4;
      const yy = top + (bottom - top) * i / 4;
      svg.appendChild(svgElement('line', { x1: left, y1: yy, x2: right, y2: yy, stroke: '#e2e8f0' }));
      svg.appendChild(svgElement('text', { x: left - 8, y: yy + 4, 'text-anchor': 'end' }, format(value)));
    }
    for (let i = 0; i <= 4; i++) {
      const time = firstTime + timeSpan * i / 4;
      const label = new Date(time).toISOString().slice(5, 10);
      svg.appendChild(svgElement('text', { x: x(time), y: 286, 'text-anchor': 'middle' }, label));
    }

    let line = '', segment = [], previousMean = false, previousTime = null;
    const points = [];
    const rangeSegments = [];
    function finishRangeSegment() {
      if (segment.length) rangeSegments.push(segment);
      segment = [];
    }
    rows.forEach(row => {
      if (previousTime !== null && row.time - previousTime > 5400000) {
        previousMean = false;
        finishRangeSegment();
      }
      if (Number.isFinite(row.mean)) {
        line += `${previousMean ? 'L' : 'M'}${x(row.time)},${y(row.mean)} `;
        previousMean = true;
        const point = svgElement('circle', {
          cx: x(row.time), cy: y(row.mean), r: 2.2, fill: '#0369a1', tabindex: 0
        });
        const detail = `${new Date(row.time).toISOString()}; mean ${format(row.mean)} °C; `
          + `min ${Number.isFinite(row.min) ? format(row.min) : 'not recorded'} °C; `
          + `max ${Number.isFinite(row.max) ? format(row.max) : 'not recorded'} °C; `
          + `${row.observations === null ? 'observation count not recorded' : row.observations + ' observations'}`;
        point.appendChild(svgElement('title', {}, detail));
        points.push(point);
      } else {
        previousMean = false;
      }
      if (Number.isFinite(row.min) && Number.isFinite(row.max)) {
        segment.push(row);
      } else {
        finishRangeSegment();
      }
      previousTime = row.time;
    });
    finishRangeSegment();
    rangeSegments.forEach(points => {
      if (points.length < 2) return;
      const upper = points.map(row => `${x(row.time)},${y(row.max)}`).join(' L');
      const lower = points.slice().reverse().map(row => `${x(row.time)},${y(row.min)}`).join(' L');
      svg.appendChild(svgElement('path', {
        d: `M${upper} L${lower} Z`, fill: '#bae6fd', opacity: 0.65
      }));
    });
    if (line) {
      svg.appendChild(svgElement('path', {
        d: line, fill: 'none', stroke: '#0369a1', 'stroke-width': 1.5
      }));
    }
    points.forEach(point => svg.appendChild(point));

    const summaryRows = rows.filter(row => Number.isFinite(row.mean));
    const meanText = summaryRows.length
      ? `${format(summaryRows.reduce((total, row) => total + row.mean, 0) / summaryRows.length)} °C`
      : 'not available';
    const observationCount = rows.reduce((total, row) => total + (row.observations || 0), 0);
    const missingCounts = rows.filter(row => row.observations === null).length;
    target.appendChild(element('p', `${summaryRows.length} hourly means; average hourly mean ${meanText}; `
      + `hourly range ${format(Math.min(...values))}–${format(Math.max(...values))} °C; `
      + `${format(observationCount)} recorded underlying observations${missingCounts ? '; counts missing for ' + missingCounts + ' hours' : ''}. Hover or focus a point for its hourly details.`));
    target.appendChild(svg);

    const details = element('details');
    details.appendChild(element('summary', 'View hourly records'));
    const wrapper = element('div');
    wrapper.className = 'table-wrap';
    const table = element('table');
    const head = element('thead');
    const header = element('tr');
    ['Hour (UTC)', 'Mean (°C)', 'Minimum (°C)', 'Maximum (°C)', 'Observations'].forEach(label =>
      header.appendChild(element('th', label)));
    head.appendChild(header);
    table.appendChild(head);
    const body = element('tbody');
    rows.forEach(row => {
      const tr = element('tr');
      const date = new Date(row.time).toISOString();
      [date, row.mean, row.min, row.max, row.observations].forEach((value, index) =>
        tr.appendChild(element('td', value === null ? 'Not recorded'
          : index === 0 ? value : format(value))));
      body.appendChild(tr);
    });
    table.appendChild(body);
    wrapper.appendChild(table);
    details.appendChild(wrapper);
    target.appendChild(details);
  }

  function renderStrOverview(records, start, end, onMonth) {
    const target = byId('str-overview');
    target.replaceChildren();
    const summaries = OccObservations.summarizeStr(records);
    const values = summaries.flatMap(row => [row.mean, row.min, row.max]).filter(Number.isFinite);
    target.appendChild(element('p', `${format(records.length)} hourly records in this timeframe. `
      + 'Click or keyboard-activate a monthly point to see its hourly records.'));
    if (!values.length) {
      target.appendChild(element('p', 'No temperature observations are available for this timeframe.'));
      return;
    }
    const low = Math.min(...values), high = Math.max(...values);
    const padding = (high - low) * 0.08 || 0.01;
    const left = 75, right = 780, top = 20, bottom = 265;
    const x = time => left + (time - start) / (end - start) * (right - left);
    const y = value => bottom - (value - low + padding) / (high - low + 2 * padding) * (bottom - top);
    const svg = svgElement('svg', { viewBox: '0 0 800 305', class: 'chart',
      role: 'group', 'aria-label': 'Monthly temperature averages and recorded minimum and maximum (UTC)' });
    for (let i = 0; i <= 4; i++) {
      const value = high + padding - (high - low + 2 * padding) * i / 4;
      const yy = top + (bottom - top) * i / 4;
      svg.appendChild(svgElement('line', { x1: left, y1: yy, x2: right, y2: yy, stroke: '#e2e8f0' }));
      svg.appendChild(svgElement('text', { x: left - 8, y: yy + 4, 'text-anchor': 'end' }, format(value)));
      const time = start + (end - start - 1) * i / 4;
      svg.appendChild(svgElement('text', { x: x(time), y: 286,
        'text-anchor': i === 0 ? 'start' : i === 4 ? 'end' : 'middle' },
        new Date(time).toISOString().slice(0, 7)));
    }
    summaries.forEach(row => {
      const monthStart = Date.parse(`${row.month}-01T00:00:00Z`);
      const date = new Date(monthStart);
      date.setUTCMonth(date.getUTCMonth() + 1);
      const monthEnd = date.getTime();
      const xx = x((Math.max(start, monthStart) + Math.min(end, monthEnd)) / 2);
      if (row.min !== null && row.max !== null) {
        svg.appendChild(svgElement('line', { x1: xx, x2: xx, y1: y(row.min), y2: y(row.max),
          stroke: '#7dd3fc', 'stroke-width': 4 }));
      }
      if (row.mean === null) return;
      const label = `${row.month}: average hourly mean ${format(row.mean)} °C; `
        + `minimum ${row.min === null ? 'not recorded' : format(row.min) + ' °C'}; `
        + `maximum ${row.max === null ? 'not recorded' : format(row.max) + ' °C'}; `
        + `${row.hours} hourly means of ${(monthEnd - monthStart) / 3600000} calendar hours; `
        + `${format(row.observations)} recorded underlying observations`
        + `${row.missingCounts ? '; counts missing for ' + row.missingCounts + ' hours' : ''}. Open month.`;
      const point = svgElement('circle', { cx: xx, cy: y(row.mean), r: 5, fill: '#0369a1',
        tabindex: 0, role: 'button', 'aria-label': label });
      point.appendChild(svgElement('title', {}, label));
      point.addEventListener('click', () => onMonth(row.month));
      point.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onMonth(row.month);
        }
      });
      svg.appendChild(point);
    });
    target.appendChild(svg);
  }

  async function loadStrPilot(siteId) {
    const status = byId('str-status');
    try {
      const index = await OccObservations.fetchStrIndex();
      const site = index.sites[siteId];
      if (!site) return;
      byId('str-pilot-section').hidden = false;
      if (!Array.isArray(site.years) || !site.years.length
          || site.years.some(year => !Number.isInteger(year) || year < 1900 || year > 9998)
          || new Set(site.years).size !== site.years.length
          || typeof site.base_url !== 'string' || !site.base_url.startsWith('https://storage.googleapis.com/')) {
        throw new Error('Invalid STR site index.');
      }
      const years = [...site.years].sort((a, b) => a - b);
      const yearSelect = byId('str-year'), monthSelect = byId('str-month');
      const retry = byId('str-retry');
      let records = [], availableYears = [];
      const bounds = () => [
        Date.UTC(Number(yearSelect.value || years[0]), 0, 1),
        Date.UTC(Number(yearSelect.value || years[years.length - 1]) + 1, 0, 1)
      ];
      function options(select, label, values) {
        select.replaceChildren(element('option', label));
        select.firstChild.value = '';
        values.forEach(value => select.appendChild(element('option', String(value))));
      }
      function selectMonth(month) {
        yearSelect.value = month.slice(0, 4);
        updateMonths();
        monthSelect.value = month;
        render();
      }
      function updateMonths() {
        const months = [...new Set(records.filter(row => !yearSelect.value
          || new Date(row.time).getUTCFullYear() === Number(yearSelect.value))
          .map(row => new Date(row.time).toISOString().slice(0, 7)))];
        options(monthSelect, 'All months', months);
      }
      function render() {
        byId('str-range-error').textContent = '';
        byId('str-results').replaceChildren();
        const [start, end] = bounds();
        const rows = records.filter(row => row.time >= start && row.time < end);
        renderStrOverview(rows, start, end, selectMonth);
        const month = monthSelect.value;
        byId('str-breadcrumb').textContent = `All years${yearSelect.value ? ' > ' + yearSelect.value : ''}${month ? ' > ' + month : ''}`;
        if (month) {
          renderStrChart(rows.filter(row => new Date(row.time).toISOString().slice(0, 7) === month), month);
        }
        byId('str-years').querySelectorAll('button').forEach(button =>
          button.setAttribute('aria-pressed', String(button.textContent === yearSelect.value)));
      }
      async function loadYears() {
        retry.disabled = true;
        [yearSelect, monthSelect, byId('str-all-years'), byId('str-start'), byId('str-end'),
          byId('str-apply-range')].forEach(control => { control.disabled = true; });
        byId('str-years').replaceChildren();
        byId('str-overview').replaceChildren();
        byId('str-results').replaceChildren();
        status.className = '';
        status.textContent = `Loading ${years.length} yearly STR files...`;
        const results = await Promise.allSettled(years.map(async year => {
          const url = `${site.base_url}/${year}/${siteId}_${year}_hourly.csv`;
          const response = await fetch(OccObservations.storageMediaUrl(url), {
            credentials: 'omit', signal: AbortSignal.timeout(30000)
          });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const rows = OccObservations.parseStrCsv(await response.text());
          if (!rows.length) throw new Error('No hourly records');
          if (rows.some(row => new Date(row.time).getUTCFullYear() !== year)) {
            throw new Error('CSV contains records outside its indexed year');
          }
          return rows;
        }));
        records = [];
        availableYears = [];
        const errors = [];
        results.forEach((result, i) => {
          if (result.status === 'fulfilled') {
            records.push(...result.value);
            availableYears.push(years[i]);
          } else {
            console.error(`Error loading STR year ${years[i]}:`, result.reason);
            const reason = result.reason;
            const message = reason instanceof TypeError
              ? 'Browser could not fetch the CSV (network or cross-origin access failure)'
              : reason.message;
            errors.push(`${years[i]}: ${message}`);
          }
        });
        records.sort((a, b) => a.time - b.time);
        status.className = errors.length ? 'error' : '';
        status.textContent = (availableYears.length
          ? `${format(records.length)} hourly records loaded from ${availableYears.length} of ${years.length} indexed years.`
          : `Unable to load any STR hourly data. The manifest lists ${years.length} years, but none of their CSVs could be read.`)
          + (errors.length ? ` Incomplete overview. Unavailable files: ${errors.join('; ')}.` : '');
        retry.hidden = !errors.length;
        retry.disabled = false;
        byId('str-sources').replaceChildren();
        years.forEach(year => {
          const item = element('li');
          const link = element('a', `${year}${availableYears.includes(year) ? '' : ' (unavailable)'}`);
          link.href = `${site.base_url}/${year}/${siteId}_${year}_hourly.csv`;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          item.appendChild(link);
          byId('str-sources').appendChild(item);
        });
        options(yearSelect, 'All years', availableYears);
        updateMonths();
        if (!records.length) return;
        [yearSelect, monthSelect, byId('str-all-years'), byId('str-start'), byId('str-end'),
          byId('str-apply-range')].forEach(control => { control.disabled = false; });
        byId('str-start').value = new Date(records[0].time).toISOString().slice(0, 10);
        byId('str-end').value = new Date(records[records.length - 1].time).toISOString().slice(0, 10);
        availableYears.forEach(year => {
          const button = element('button', String(year));
          button.type = 'button';
          button.addEventListener('click', () => {
            yearSelect.value = String(year);
            updateMonths();
            render();
          });
          byId('str-years').appendChild(button);
        });
        render();
      }
      yearSelect.addEventListener('change', () => { updateMonths(); render(); });
      monthSelect.addEventListener('change', () => {
        if (monthSelect.value) selectMonth(monthSelect.value);
        else render();
      });
      byId('str-all-years').addEventListener('click', () => {
        yearSelect.value = '';
        updateMonths();
        render();
      });
      byId('str-range').addEventListener('submit', event => {
        event.preventDefault();
        const start = Date.parse(`${byId('str-start').value}T00:00:00Z`);
        const end = Date.parse(`${byId('str-end').value}T00:00:00Z`) + 86400000;
        if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) {
          byId('str-range-error').textContent = 'Enter a valid timeframe: start date must not exceed end date.';
          return;
        }
        yearSelect.value = '';
        updateMonths();
        byId('str-years').querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', 'false'));
        byId('str-range-error').textContent = '';
        const rows = records.filter(row => row.time >= start && row.time < end);
        byId('str-breadcrumb').textContent = `${byId('str-start').value} to ${byId('str-end').value} (UTC, end date included)`;
        renderStrOverview(rows, start, end, selectMonth);
        byId('str-results').replaceChildren();
        if (end - start <= 31 * 86400000) renderStrChart(rows, 'selected timeframe');
      });
      retry.addEventListener('click', loadYears);
      await loadYears();
    } catch (error) {
      console.error('Error loading STR pilot data:', error);
      byId('str-pilot-section').hidden = false;
      status.className = 'error';
      status.textContent = `Unable to load STR pilot data: ${error.message}`;
    }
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
    loadStrPilot(siteId);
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
