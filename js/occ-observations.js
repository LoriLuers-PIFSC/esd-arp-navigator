(function () {
  const flagLabels = {
    0: 'Good data',
    1: 'Best estimate for missing entry',
    2: 'Plate or filters weighed once',
    3: 'Replicate weights differ by at least 0.1 g',
    4: 'Missing filter paper or tray start weights',
    5: 'Weight difference between -0.15 and 0.15 g',
    6: 'Weight difference between -0.2 and 0.2 g',
    7: 'Data from only one plate'
  };

  function observationAvailability(site) {
    const kinds = ['cau', 'ctd', 'water'];
    if (site == null) return { cau: false, ctd: false, water: false };
    if (kinds.some(kind => !Array.isArray(site[kind]))) {
      throw new Error('Invalid site observation records');
    }
    return Object.fromEntries(kinds.map(kind => [kind, site[kind].length > 0]));
  }

  function depthCategory(value) {
    if (value === null || value === undefined || String(value).trim() === '') return 'unknown';
    const meters = Number(value);
    if (!Number.isFinite(meters) || meters < 0) return 'unknown';
    if (meters < 6.096) return 'shallow';
    if (meters <= 18.288) return 'middle';
    return 'deep';
  }

  function summarizeCau(records, allowedFlags) {
    const groups = new Map();
    records.forEach(record => {
      const key = `${record.start}|${record.end}`;
      if (!groups.has(key)) {
        groups.set(key, { start: record.start, end: record.end, units: new Map() });
      }
      const units = groups.get(key).units;
      if (!units.has(record.unit)) units.set(record.unit, []);
      units.get(record.unit).push(record);
    });

    return [...groups.values()].map(group => {
      const flags = {};
      let includedRecords = 0;
      const units = [...group.units].map(([unit, rows]) => {
        const included = rows.filter(row => allowedFlags.includes(row.flag));
        included.forEach(row => {
          flags[row.flag] = (flags[row.flag] || 0) + 1;
          includedRecords++;
        });
        return {
          unit, rows,
          mean: included.length ? included.reduce((sum, row) => sum + row.rate, 0) / included.length : null
        };
      }).sort((a, b) => a.unit.localeCompare(b.unit));
      const means = units.map(unit => unit.mean).filter(value => value !== null);
      return {
        start: group.start, end: group.end, units, flags, includedRecords,
        unitCount: means.length,
        mean: means.length ? means.reduce((sum, value) => sum + value, 0) / means.length : null
      };
    }).sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  }

  function parseStrCsv(text) {
    if (!text.trim()) throw new Error('The STR CSV is empty.');
    const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
    const headers = lines.shift().split(',').map(value => value.trim());
    const required = ['hour_utc', 'temp_mean_c', 'temp_min_c', 'temp_max_c', 'n_obs'];
    const columns = Object.fromEntries(required.map(name => [name, headers.indexOf(name)]));
    if (required.some(name => columns[name] < 0)) {
      throw new Error(`The CSV must include ${required.join(', ')}.`);
    }
    const times = new Set();
    return lines.filter(line => line.trim()).map((line, index) => {
      const fields = line.split(',');
      if (fields.length !== headers.length) {
        throw new Error(`Unexpected number of columns on CSV line ${index + 2}.`);
      }
      const timestamp = fields[columns.hour_utc].trim();
      const time = /^\d{4}-\d{2}-\d{2}T\d{2}:00:00Z$/.test(timestamp) ? Date.parse(timestamp) : NaN;
      const number = name => {
        const value = fields[columns[name]].trim();
        return value === '' ? null : Number(value);
      };
      const mean = number('temp_mean_c'), min = number('temp_min_c'), max = number('temp_max_c');
      const observations = number('n_obs');
      if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 19) + 'Z' !== timestamp
          || [mean, min, max, observations].some(value => value !== null && !Number.isFinite(value))) {
        throw new Error(`Invalid value on CSV line ${index + 2}.`);
      }
      if (times.has(time)) throw new Error(`Duplicate hour on CSV line ${index + 2}.`);
      times.add(time);
      if (observations !== null && (!Number.isInteger(observations) || observations < 0)) {
        throw new Error(`Invalid observation count on CSV line ${index + 2}.`);
      }
      if (Number.isFinite(min) && Number.isFinite(max) && min > max) {
        throw new Error(`Minimum temperature exceeds maximum on CSV line ${index + 2}.`);
      }
      return { time, mean, min, max, observations };
    }).sort((a, b) => a.time - b.time);
  }

  function summarizeStr(records) {
    const months = new Map();
    records.forEach(row => {
      const month = new Date(row.time).toISOString().slice(0, 7);
      if (!months.has(month)) {
        months.set(month, { month, total: 0, hours: 0, records: 0, min: null, max: null,
          observations: 0, missingCounts: 0 });
      }
      const summary = months.get(month);
      summary.records++;
      if (Number.isFinite(row.mean)) { summary.total += row.mean; summary.hours++; }
      if (Number.isFinite(row.min)) summary.min = summary.min === null ? row.min : Math.min(summary.min, row.min);
      if (Number.isFinite(row.max)) summary.max = summary.max === null ? row.max : Math.max(summary.max, row.max);
      if (row.observations === null) summary.missingCounts++;
      else summary.observations += row.observations;
    });
    return [...months.values()].map(({ total, ...summary }) => ({
      ...summary, mean: summary.hours ? total / summary.hours : null
    })).sort((a, b) => a.month.localeCompare(b.month));
  }

  function strIndexFromManifest(manifest, baseUrl) {
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)
        || typeof baseUrl !== 'string' || !baseUrl.startsWith('https://storage.googleapis.com/')) {
      throw new Error('Invalid STR manifest configuration.');
    }
    const sites = {};
    Object.entries(manifest).forEach(([siteId, years]) => {
      if (!/^OCC-[A-Z0-9-]+$/.test(siteId) || !Array.isArray(years) || !years.length
          || years.some(year => !Number.isInteger(year) || year < 1900 || year > 9998)
          || new Set(years).size !== years.length) {
        throw new Error(`Invalid STR manifest entry: ${siteId}.`);
      }
      sites[siteId] = { base_url: `${baseUrl}/${siteId}`, years: [...years].sort((a, b) => a - b) };
    });
    return { sites };
  }

  let strIndexPromise;
  function storageMediaUrl(publicUrl) {
    const url = new URL(publicUrl);
    const parts = url.pathname.slice(1).split('/');
    const bucket = parts.shift();
    const object = decodeURIComponent(parts.join('/'));
    if (url.protocol !== 'https:' || url.hostname !== 'storage.googleapis.com'
        || !bucket || !object || url.search || url.hash) {
      throw new Error('Invalid public Cloud Storage object URL.');
    }
    return `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(object)}?alt=media`;
  }

  function fetchStrIndex() {
    if (!strIndexPromise) {
      strIndexPromise = (async () => {
        const configResponse = await fetch('data/str_timeseries_index.json');
        if (!configResponse.ok) throw new Error(`Failed to load STR index (${configResponse.status}).`);
        const config = await configResponse.json();
        if (typeof config.manifest_url !== 'string'
            || !config.manifest_url.startsWith('https://storage.googleapis.com/')) {
          throw new Error('Invalid STR manifest URL.');
        }
        const response = await fetch(storageMediaUrl(config.manifest_url), {
          cache: 'no-cache', credentials: 'omit', signal: AbortSignal.timeout(30000)
        });
        if (!response.ok) throw new Error(`Failed to load STR manifest (${response.status}).`);
        return strIndexFromManifest(await response.json(), config.sites_base_url);
      })().catch(error => {
        strIndexPromise = undefined;
        throw error;
      });
    }
    return strIndexPromise;
  }

  window.OccObservations = { summarizeCau, observationAvailability, flagLabels, parseStrCsv,
    summarizeStr, strIndexFromManifest, fetchStrIndex, depthCategory, storageMediaUrl };
})();
