/* Reproducible, dependency-free release. All runtime assets are versioned.
   Store the bytes without recompressing the pre-encoded media or font. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { crc32 } = require('node:zlib');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const names = [
  'manifest.json','worker.js','index.html','styles.css',
  '_locales/en/messages.json','_locales/de/messages.json',
  'src/bridge.js','src/core.js','src/lang.js','src/player.js','src/store.js','src/ui.js',
  'fonts/Lexend.woff2','fonts/OFL.txt','icons/16.png','icons/32.png','icons/48.png','icons/128.png',
  'sample/lesson.webm'
].sort();
const hash = data => createHash('sha256').update(data).digest('hex');
function files(){
  const map = new Map();
  for (const name of names) {
    const file = path.join(root,name);
    assert.ok(fs.lstatSync(file).isFile() && fs.realpathSync(file) === file, 'Regular files only: '+name);
    const content = fs.readFileSync(file);
    assert.ok(content.length > 0 && content.length < 20_000_000);
    if (/\.(js|css|html|json|txt)$/.test(name)) {
      const text = new TextDecoder('utf-8',{fatal:true}).decode(content);
      assert.ok(!text.includes('\r'), 'Use LF line endings in '+name);
      assert.doesNotMatch(text,/[\x00]|[a-z]:[\\/]Users[\\/]|file:\/\/\/|(?:^|\W)localhost\b/i);
    }
    map.set(name,content);
  }
  assert.equal(map.size,names.length);
  const manifest=JSON.parse(map.get('manifest.json'));
  assert.equal(manifest.manifest_version,3);
  assert.match(manifest.version,/^\d+\.\d+\.\d+$/);
  assert.equal(require('../package.json').version,manifest.version);
  assert.deepEqual(manifest.permissions.slice().sort(),['activeTab','scripting','storage']);
  for (const prop of ['host_permissions','optional_permissions','optional_host_permissions','content_scripts',
    'web_accessible_resources','externally_connectable','key','update_url','oauth2','chrome_url_overrides']) {
    assert.ok(!(prop in manifest),'Review access to change '+prop);
  }
  assert.equal(manifest.action.default_popup,'index.html');
  assert.equal(manifest.background.service_worker,'worker.js');
  assert.ok(manifest.short_name.length<=12);
  for(const locale of ['de','en']){
    const lang=JSON.parse(map.get('_locales/'+locale+'/messages.json'));
    for(const id of JSON.stringify(manifest).matchAll(/__MSG_(\w+?)__/g))assert.ok(lang[id[1]]?.message);
    assert.ok(lang.appDescription.message.length<=132 && lang.appName.message.length<=75);
  }
  for(const [size,name] of Object.entries(manifest.icons)){
    const png=map.get(name);
    assert.equal(png.readUInt32BE(16),Number(size));
    assert.equal(png.readUInt32BE(20),Number(size));
  }
  for(const [,name] of map.get('index.html').toString().matchAll(/(?:href|src)="([^"#]+)"/g))assert.ok(map.has(name),name);
  assert.equal(map.get('sample/lesson.webm').readUInt32BE(0),0x1a45dfa3);
  assert.equal(map.get('fonts/Lexend.woff2').subarray(0,4).toString(),'wOF2');
  return map;
}
// Single-volume ZIP32, UTF-8 filenames, fixed DOS date and no metadata.
function zip(map) {
  const local=[], central=[];
  let offset=0;
  const uint16 = n=>{const b=Buffer.alloc(2);b.writeUInt16LE(n);return b;};
  const uint32 = n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;};
  const date = uint16(((2026-1980)<<9)|(12<<5)|28);
  for(const [name,bytes] of map){
    const filename=Buffer.from(name);
    const header=Buffer.concat([uint16(20),uint16(0x800),uint16(0),uint16(0),date,uint32(crc32(bytes)),
      uint32(bytes.length),uint32(bytes.length),uint16(filename.length),uint16(0)]);
    const member=Buffer.concat([uint32(0x04034b50),header,filename,bytes]);
    central.push(Buffer.concat([uint32(0x02014b50),uint16(0x314),header,uint16(0),uint16(0),
      uint16(0),uint32(0o100644*65536),uint32(offset),filename]));
    local.push(member);
    offset+=member.length;
  }
  const directory=Buffer.concat(central);
  return Buffer.concat([...local,directory,uint32(0x06054b50),uint16(0),uint16(0),uint16(map.size),uint16(map.size),
    uint32(directory.length),uint32(offset),uint16(0)]);
}
if(require.main===module){
  const sources=files();
  const version=JSON.parse(sources.get('manifest.json')).version;
  const body=zip(sources);
  assert.deepEqual(body,zip(files()));
  const dist=path.join(root,'dist');
  fs.mkdirSync(dist,{recursive:true});
  assert.equal(fs.realpathSync(dist),dist);
  const filename='second-listen-'+version+'.zip';
  const file=path.join(dist,filename);
  if(!fs.existsSync(file))fs.writeFileSync(file,body,{flag:'wx'});
  assert.ok(fs.lstatSync(file).isFile() && fs.readFileSync(file).equals(body),
    'A different package already exists at this version. Use a clean build directory or bump the release version.');
  console.log(JSON.stringify({version,filename,bytes:body.length,files:sources.size,sha256:hash(body)}));
}
module.exports={hash,names,files,zip};
