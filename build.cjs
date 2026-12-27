const fs = require('node:fs');
const path = require('node:path');

const files = {
  CSS: 'styles.css', CORE: 'core.js', I18N: 'strings.js', VIZ: 'viz.js', EXPORT: 'exports.js', APP: 'app.js'
};
const readSource = name => fs.readFileSync(path.join(__dirname, 'src', name), 'utf8');
let page = readSource('page.html');
for (const [key, name] of Object.entries(files)) {
  const marker = '/* BUILD:' + key + ' */';
  if (page.split(marker).length !== 2) throw new Error('Expected exactly one marker for ' + name);
  page = page.replace(marker, () => '\n' + readSource(name).replace(/<\/script/gi, '<\\/script') + '\n');
}
fs.writeFileSync(path.join(__dirname, 'index.html'), page);
console.log('Built standalone index.html (' + Buffer.byteLength(page) + ' bytes).');
