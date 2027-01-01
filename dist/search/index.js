// The index contains only the public atlas catalog. Queries never leave the page.
const DIM = 384;
const normalize = s => String(s ?? '').normalize('NFKD').toLowerCase()
  .replace(/[\u0300-\u036f]/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();
const synonyms = [
  ['heart', 'cardiac'], ['skull', 'cranium'], ['clavicle', 'collarbone', 'collar bone'],
  ['scapula', 'shoulder blade'], ['spine', 'vertebral column', 'backbone'],
  ['sternum', 'breastbone'], ['patella', 'kneecap'], ['mandible', 'lower jaw'],
  ['femur', 'thigh bone', 'thighbone'], ['tibia', 'shinbone'], ['humerus', 'upper arm bone'],
  ['lung', 'lungs', 'pulmonary'], ['liver', 'hepatic'], ['kidney', 'kidneys', 'renal'],
  ['esophagus', 'oesophagus'], ['trachea', 'windpipe'], ['brain', 'encephalon'],
  ['ribs', 'rib cage', 'ribcage'], ['pelvis', 'pelvic girdle'], ['aorta', 'aortic']
];
function aliasesFor(name) {
  const phrase = ' ' + name + ' ';
  return synonyms.filter(group => group.some(s => phrase.includes(' ' + s + ' ')))
    .flat().filter(s => !phrase.includes(' ' + s + ' '));
}

// Signed hashing of word boundary bigrams and trigrams. This is a local
// character similarity function, not a model trained on patient records.
function embed(name, system = '', aliases = []) {
  const v = new Float32Array(DIM);
  function add(s, weight) {
    if (!s) return;
    for (const word of s.split(' ')) {
      const padded = '^' + word + '$';
      for (let i = 0; i < padded.length - 1; i++) {
        let h = 2166136261;
        for (let j = i; j < Math.min(padded.length, i + 3); j++) {
          h = Math.imul(h ^ padded.charCodeAt(j), 16777619);
          if (j > i) v[(h >>> 0) % DIM] += h < 0 ? -weight : weight;
        }
      }
    }
  }
  add(name, 1);
  add(system, 0.16);
  for (const alias of aliases) add(alias, 0.24);
  const norm = Math.sqrt(v.reduce((n, a) => n + a * a, 0)) || 1;
  for (let i = 0; i < DIM; i++) v[i] /= norm;
  return v;
}
function lexical(row, query, words) {
  const { name, aliases, system, description } = row;
  if (name === query) return 10;
  if (name.startsWith(query)) return 9;
  if ((' ' + name).includes(' ' + query)) return 8;
  if (aliases.includes(query)) return 7;
  if (name.includes(query)) return 6;
  if (aliases.some(a => a.startsWith(query))) return 5;
  if (words.length > 1 && words.every(w => row.terms.includes(w))) return 4;
  if (system.includes(query)) return 3;
  if (query.length > 2 && description.includes(query)) return 2;
  return 0;
}

// The optional initializer argument accepts WASM bytes for offline tests.
export async function createSearch(items, { wasm } = {}) {
  const rows = items.map((item, id) => {
    const name = normalize(item.name);
    const aliases = aliasesFor(name);
    const system = normalize(item.system);
    const description = normalize(item.description);
    const terms = [name, system, ...aliases].join(' ');
    return { item, id, name, system, aliases, description, terms };
  });
  let db, vectors;
  const encode = r => embed(r.name, r.system, r.aliases);
  const fallback = () => {
    try { db?.free(); } catch { /* a failed instance may already have stopped */ }
    db = null;
    vectors = rows.map(encode);
  };
  try {
    if (wasm === false || typeof WebAssembly === 'undefined') throw new Error('No WASM');
    const { default: init, VectorDB } = await import('./ruvector_wasm.js');
    await init(wasm ? {module_or_path: wasm} : undefined);
    db = new VectorDB(DIM, 'cosine', false);
    for (const r of rows) db.insert(encode(r), String(r.id));
    if (db.len() !== rows.length) throw new Error('Index size mismatch');
  } catch { fallback(); }
  function scores(q, limit) {
    if (db) {
      try {
        const result = db.search(q, Math.min(rows.length, Math.max(limit * 4, 32)));
        const ranked = new Map();
        try {
          // The pinned build returns cosine distance, not similarity.
          for (const hit of result) ranked.set(Number(hit.id), 1 - hit.score);
        } finally { for (const hit of result) hit.free(); }
        return ranked;
      } catch { fallback(); }
    }
    const ranked = new Map();
    for (let i = 0; i < vectors.length; i++) {
      const v = vectors[i];
      let score = 0;
      for (let j = 0; j < DIM; j++) score += v[j] * q[j];
      ranked.set(i, score);
    }
    return ranked;
  }
  return {
    get engine() { return db ? 'RuVector WASM' : 'JavaScript'; },
    search(query, limit = 8) {
      limit = Math.min(rows.length, Math.max(0, Math.floor(limit)));
      if (!limit) return [];
      const text = normalize(query).slice(0, 128);
      if (!text) return items.slice(0, limit);
      const words = text.split(' ');
      const similarities = scores(embed(text), limit);
      const left = words.includes('left'), right = words.includes('right');
      const opposite = left === right ? null : left ? /\bright\b/ : /\bleft\b/;
      const matches = [], fuzzy = [];
      for (const row of rows) {
        if (opposite?.test(row.name)) continue;
        const match = lexical(row, text, words);
        const sim = similarities.get(row.id) || 0;
        if (!match && (text.length < 3 || sim < 0.35)) continue;
        (match ? matches : fuzzy).push({ row, match, sim: Math.round(sim * 1e5) });
      }
      // A positional match alone must not mix unrelated structures into a precise query.
      const results = matches.length ? matches : fuzzy;
      results.sort((a,b) => b.match - a.match || b.sim - a.sim || a.row.id - b.row.id);
      return results.slice(0, limit).map(r => r.row.item);
    },
    dispose() { db?.free(); db = vectors = null; }
  };
}
