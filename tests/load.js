// Загружает ядро (src/js/10-core.js), темы заметок (12-topics.js) и фразы (src/js/15-phrases.js) в Node для тестов.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', 'js', f), 'utf8');
const ctx = { Intl, Date, JSON, Math, Object, Array, Set, String, Number, isFinite };
module.exports = vm.runInNewContext(read('10-core.js') + '\n' + read('12-topics.js') + '\n' + read('15-phrases.js') + '\n({ Core, Topics, PHRASES, MILE_TEXT });', ctx, { filename: 'core+phrases.js' });
