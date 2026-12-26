// Vor jedem Veröffentlichen aufrufen: schreibt die Prüfsummen der App-Dateien in sw.js.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url), sum = f => createHash('sha256').update(readFileSync(new URL(f, root))).digest('hex').slice(0, 16);
const files = { './': 'index.html', 'style.css': 'style.css', 'logic.js': 'logic.js', 'data.js': 'data.js', 'koerper.js': 'koerper.js', 'social.js': 'social.js', 'food.js': 'food.js', 'lebensmittel.js': 'lebensmittel.js', 'marken.js': 'marken.js', 'notizen.js': 'notizen.js', 'rueckblick.js': 'rueckblick.js', 'sicherung.js': 'sicherung.js', 'melder.js': 'melder.js', 'dehnbilder.js': 'dehnbilder.js', 'dehnen.js': 'dehnen.js', 'app.js': 'app.js' };
const sw = new URL('sw.js', root), text = readFileSync(sw, 'utf8');
writeFileSync(sw, text.replace(/const HASH = \{.*\};/, 'const HASH = { ' + Object.entries(files).map(([k, f]) => `'${k}': '${sum(f)}'`).join(', ') + ' };'));
