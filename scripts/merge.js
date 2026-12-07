// Merge data/raw/*.json registries into data/registry.json.
// Dedupe by slug (first occurrence wins for name/desc/engine/params;
// all categories an entry appears under are merged into "cross").
// Usage: node scripts/merge.js
const fs = require('fs');
const path = require('path');

const RAW = path.join(__dirname, '..', 'data', 'raw');
const OUT = path.join(__dirname, '..', 'data', 'registry.json');
const REPORT = path.join(__dirname, '..', 'data', 'merge-report.json');

const files = fs.readdirSync(RAW).filter(f => f.endsWith('.json')).sort();
const bySlug = new Map();
const order = [];

for (const f of files) {
  const arr = JSON.parse(fs.readFileSync(path.join(RAW, f), 'utf8'));
  for (const t of arr) {
    if (!t.slug || !t.name || !t.engine) {
      console.error('SKIP (missing fields):', JSON.stringify(t).slice(0, 120));
      continue;
    }
    if (!bySlug.has(t.slug)) {
      const entry = {
        name: t.name,
        slug: t.slug,
        category: t.category,
        desc: t.desc || '',
        engine: t.engine,
        params: t.params || {},
        cross: [],
      };
      bySlug.set(t.slug, entry);
      order.push(entry);
    }
    const entry = bySlug.get(t.slug);
    // Merge categories: every file a slug appears in is a category it belongs to.
    const cats = new Set([entry.category, ...entry.cross]);
    if (t.category && t.category !== entry.category) cats.add(t.category);
    if (Array.isArray(t.cross)) for (const c of t.cross) cats.add(c);
    cats.delete(entry.category);
    entry.cross = [...cats].sort();
    // Prefer a non-pending/custom engine if a duplicate has one.
    if ((entry.engine === 'pending' || entry.engine === 'custom') &&
        t.engine !== 'pending' && t.engine !== 'custom') {
      entry.engine = t.engine;
      entry.params = t.params || {};
    }
    // Prefer a longer description.
    if ((t.desc || '').length > (entry.desc || '').length) entry.desc = t.desc;
  }
}

order.sort((a, b) =>
  a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

const customDir = path.join(__dirname, '..', 'data', 'custom');
const customFiles = fs.existsSync(customDir)
  ? new Set(fs.readdirSync(customDir).filter(f => f.endsWith('.js')).map(f => f.replace(/\.js$/, '')))
  : new Set();

// Auto-promote pending tools that now have a custom implementation.
for (const entry of order) {
  if (entry.engine === 'pending' && customFiles.has(entry.slug)) {
    entry.engine = 'custom';
    entry.params = {};
  }
}

fs.writeFileSync(OUT, JSON.stringify(order, null, 2) + '\n');

const report = {
  total: order.length,
  byCategory: {},
  byEngine: {},
  pending: order.filter(t => t.engine === 'pending').map(t => t.slug),
  customMissingFile: order.filter(t => t.engine === 'custom' && !customFiles.has(t.slug)).map(t => t.slug),
  customWithFile: order.filter(t => t.engine === 'custom' && customFiles.has(t.slug)).map(t => t.slug),
  crossListed: order.filter(t => t.cross.length).length,
};
for (const t of order) {
  report.byCategory[t.category] = (report.byCategory[t.category] || 0) + 1;
  report.byEngine[t.engine] = (report.byEngine[t.engine] || 0) + 1;
}
fs.writeFileSync(REPORT, JSON.stringify(report, null, 2) + '\n');

console.log('total unique tools:', report.total);
console.log('by category:', JSON.stringify(report.byCategory));
console.log('pending:', report.pending.length, report.pending.join(', ') || '(none)');
console.log('custom missing file:', report.customMissingFile.length, report.customMissingFile.join(', ') || '(none)');
console.log('wrote', OUT);
