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

  window.OccObservations = { summarizeCau, observationAvailability, flagLabels };
})();
