// Optional developer tool. Install sharp for a redraw. PNGs are checked in.
const path = require('node:path');
const fs = require('node:fs');
const sharp = require('sharp');
const dir = path.join(__dirname, '../icons');
fs.mkdirSync(dir, {recursive:true});
for (const size of [16,32,48,128]) {
  const box = size === 128 ? '-6 -6 48 48' : '0 0 36 36';
  const svg = '<svg width="384" height="384" viewBox="'+box+'" xmlns="http://www.w3.org/2000/svg">' +
    '<rect width="36" height="36" rx="9" fill="#0a1220"/>' +
    '<g transform="translate(2 2)"><path d="M3.3 19a13 13 0 1 0 2.8-11.4L4.3 9.5M5.8 3.2 4.3 9.5h6.4" fill="none" stroke="#60f3c9" stroke-width="'+(size===16?3.9:3.3)+'" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path fill="#60f3c9" d="M12.5 11Q12.5 9.1 14.3 10.1L22.5 15Q24.3 16.1 22.5 17.2L14.3 22Q12.5 23 12.5 21Z"/></g></svg>';
  sharp(Buffer.from(svg)).resize(size,size).png().toFile(path.join(dir,size+'.png')).catch(e => { console.error(e); process.exitCode = 1; });
}
