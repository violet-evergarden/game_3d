#!/usr/bin/env node
/**
 * Static module dependency analyzer for src/.
 * Usage: node tests/tools/dep-graph.mjs [--json]
 * Reports: module count, edges, circular dependencies (SCCs), fan-in/fan-out,
 * largest files and imports that bypass the graph (external packages).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const srcDir = path.join(root, 'src');
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.js')) files.push(p);
  }
})(srcDir);
const rel = (p) => path.relative(root, p).replace(/\\/g, '/');
const idOf = new Map(files.map((f) => [f, rel(f)]));
const importRe = /(?:^|\n)\s*(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g;
const dynRe = /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;
const resolve = (from, spec) => {
  if (!spec.startsWith('.')) return { external: spec };
  let p = path.resolve(path.dirname(from), spec);
  const cands = [p, p + '.js', path.join(p, 'index.js')];
  const hit = cands.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
  return hit ? { file: hit } : { missing: spec };
};
const nodes = new Map();
const edges = [];
const externals = new Map();
const missing = [];
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8');
  const deps = new Set();
  for (const re of [importRe, dynRe]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      const r = resolve(f, m[1]);
      if (r.file) { deps.add(idOf.get(r.file)); edges.push([idOf.get(f), idOf.get(r.file)]); }
      else if (r.external) externals.set(r.external, (externals.get(r.external) || 0) + 1);
      else missing.push({ from: idOf.get(f), spec: m[1] });
    }
  }
  nodes.set(idOf.get(f), { deps: [...deps], lines: text.split('\n').length });
}
// Tarjan SCC for cycle detection
let idx = 0; const stack = []; const onStack = new Set(); const index = new Map(); const low = new Map(); const sccs = [];
function strong(v) {
  index.set(v, idx); low.set(v, idx); idx++; stack.push(v); onStack.add(v);
  for (const w of nodes.get(v)?.deps || []) {
    if (!index.has(w)) { strong(w); low.set(v, Math.min(low.get(v), low.get(w))); }
    else if (onStack.has(w)) low.set(v, Math.min(low.get(v), index.get(w)));
  }
  if (low.get(v) === index.get(v)) {
    const comp = [];
    let w;
    do { w = stack.pop(); onStack.delete(w); comp.push(w); } while (w !== v);
    if (comp.length > 1 || (nodes.get(v)?.deps || []).includes(v)) sccs.push(comp);
  }
}
for (const v of nodes.keys()) if (!index.has(v)) strong(v);
// self loops
const selfLoops = edges.filter(([a, b]) => a === b);
const fanIn = new Map();
for (const [, b] of edges) fanIn.set(b, (fanIn.get(b) || 0) + 1);
const sizes = [...nodes.entries()].sort((a, b) => b[1].lines - a[1].lines);
const result = {
  modules: nodes.size, edges: edges.length,
  cycles: sccs.map((c) => c.sort()),
  selfLoops: [...new Set(selfLoops.map((e) => e[0]))],
  externals: Object.fromEntries(externals), missing,
  largest: sizes.slice(0, 15).map(([k, v]) => ({ file: k, lines: v.lines })),
  mostImported: [...fanIn.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => ({ file: k, by: v })),
  edgesList: edges,
};
if (process.argv.includes('--json')) { console.log(JSON.stringify(result, null, 1)); process.exit(0); }
console.log(`modules=${result.modules} edges=${result.edges}`);
console.log('cycles:', result.cycles.length ? result.cycles.map((c) => '\n  - ' + c.join(' → ')).join('') : 'none');
console.log('self loops:', result.selfLoops.length ? result.selfLoops : 'none');
console.log('missing imports:', result.missing.length ? result.missing : 'none');
console.log('externals:', JSON.stringify(result.externals));
console.log('largest files:'); for (const s of result.largest) console.log(`  ${String(s.lines).padStart(5)}  ${s.file}`);
console.log('most imported:'); for (const s of result.mostImported) console.log(`  ${String(s.by).padStart(3)}×  ${s.file}`);
