'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {schema, normalize, validPath} = require('../components/lockmate/lockmate.js');
const app = {name:'Example',path:'C:\\Program Files\\Example\\Game.exe'};
test('normalizes/export round trip', () => {
  assert.deepEqual(normalize(JSON.parse(JSON.stringify({schema,apps:[app]}))),[app]);
  assert.deepEqual(normalize({schema,apps:[]}),[]);
});
test('validates absolute exe paths', () => {
  assert(validPath(app.path));
  for (const path of ['foo.exe','C:\\a\\..\\x.exe','C:\\foo\\*.exe','C:\\foo\\bar.dll','C:\\%TEMP%\\a.exe','C:\\foo\\a.exe:other','C:\\foo\\a.exe ']) assert(!validPath(path),path);
});
test('rejects duplicate, schema, bad type and too many entries', () => {
  for (const x of [{schema:'other',apps:[app]}, {schema,apps:[app,app]}, {schema,apps:[{name:'',path:app.path}]}, {schema,apps:[{name:'test',path:0}]}, {schema,apps:Array(31).fill(app)}]) assert.throws(()=>normalize(x));
});
test('does not interpret application names as markup', () => assert.equal(normalize({schema,apps:[{...app,name:'<img src=x>'}]})[0].name,'<img src=x>'));
