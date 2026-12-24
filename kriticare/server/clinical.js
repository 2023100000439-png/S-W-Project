// DEMO clinical rules. A qualified clinician must approve them before real use.
const band = (v, table) => table.find(([max]) => v <= max)[1];
const X = Infinity;

function score(unit, v) {
  const need = ['heart_rate', 'resp_rate', 'temperature', 'spo2'];
  if (unit === 'ICU') need.push('systolic', 'on_oxygen', 'alert_state');
  if (need.some(k => v[k] === undefined || v[k] === '')) return null; // never score missing data

  if (unit === 'NICU') { // NEWS2 is for adults only, so newborns use placeholder ranges
    const ranges = { heart_rate: [100, 180], resp_rate: [30, 60], temperature: [36.5, 37.5], spo2: [90, 95] };
    const n = Object.entries(ranges).filter(([k, [lo, hi]]) => +v[k] < lo || +v[k] > hi).length;
    return { score: n, risk: n >= 2 ? 'High' : n ? 'Medium' : 'Low' };
  }
  // NEWS2 (SpO2 scale 1), adult ICU patients
  const parts = [
    band(+v.resp_rate, [[8, 3], [11, 1], [20, 0], [24, 2], [X, 3]]),
    band(+v.spo2, [[91, 3], [93, 2], [95, 1], [X, 0]]),
    band(+v.systolic, [[90, 3], [100, 2], [110, 1], [219, 0], [X, 3]]),
    band(+v.heart_rate, [[40, 3], [50, 1], [90, 0], [110, 1], [130, 2], [X, 3]]),
    band(+v.temperature, [[35, 3], [36, 1], [38, 0], [39, 1], [X, 2]]),
    v.on_oxygen === 'yes' ? 2 : 0,
    v.alert_state === 'alert' ? 0 : 3
  ];
  const total = parts.reduce((a, b) => a + b, 0);
  return { score: total, risk: total >= 7 ? 'High' : total >= 5 || parts.includes(3) ? 'Medium' : 'Low' };
}
module.exports = { score };
