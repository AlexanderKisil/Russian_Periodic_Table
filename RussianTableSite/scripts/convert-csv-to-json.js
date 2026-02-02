const fs = require('fs');
const path = require('path');

const csvPath = path.join(__dirname, '../data/russia_region_stat_data.csv');
const outPath = path.join(__dirname, '../js/data.json');

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && c === ',') {
      result.push(current.trim());
      current = '';
      continue;
    }
    current += inQuotes && c === ',' ? '.' : c;
  }
  result.push(current.trim());
  return result;
}

function num(val) {
  if (val === '' || val == null) return null;
  const s = String(val).replace(',', '.').trim();
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}

const csv = fs.readFileSync(csvPath, 'utf8');
const lines = csv.split(/\r?\n/).filter(Boolean);
const header = parseCSVLine(lines[0]);
const rows = lines.slice(1).map((line) => parseCSVLine(line));

const data = rows.map((cells) => {
  const d = cells[0];
  return {
    region_code: num(d) != null ? Number(d) : d,
    region_name: cells[1] || '',
    population: num(cells[2]),
    avg_salary: num(cells[3]),
    unemployment_rate: num(cells[4]),
    urban_share: num(cells[5]),
    density: num(cells[6]),
    investment: num(cells[7]),
    vrp_per_capita: num(cells[8]),
  };
});

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(data, null, 2), 'utf8');
console.log('Written', data.length, 'regions to', outPath);
