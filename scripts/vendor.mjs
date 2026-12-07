import {copyFileSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const base = 'node_modules/@google/model-viewer/';
const version = JSON.parse(readFileSync(base + 'package.json')).version;
if (version !== '4.4.0') throw new Error('Unexpected model-viewer version');
mkdirSync('site/assets/vendor', {recursive: true});
copyFileSync(base + 'dist/model-viewer.min.js', 'site/assets/vendor/model-viewer.min.js');
copyFileSync(base + 'LICENSE', 'site/assets/vendor/model-viewer.LICENSE');
writeFileSync('site/assets/vendor/provenance.json', JSON.stringify({
  package: '@google/model-viewer', version,
  source: 'https://registry.npmjs.org/@google/model-viewer/-/model-viewer-4.4.0.tgz',
  sha256: createHash('sha256').update(readFileSync('site/assets/vendor/model-viewer.min.js')).digest('hex'),
  license: 'model-viewer.LICENSE'
}, null, 2) + '\n');
console.log('Vendored model-viewer ' + version);

