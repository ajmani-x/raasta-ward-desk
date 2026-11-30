import test from 'node:test';
import assert from 'node:assert/strict';
import {advance, fresh, bridgeOf} from '../static/dialog-flow.js';
test('a location correction keeps the original report, ID and observation time',()=>{
 const d=fresh('en'), original=d.id;
 advance(d,'Two bikes crossed. A van turned back ten minutes ago.');
 assert.equal(d.stage,'place');
 advance(d,'By the school.');assert.equal(d.stage,'confirm');
 advance(d,'Actually the market one');assert.equal(d.bridge,'market');
 assert.equal(d.observed,'ten minutes ago');
 assert.equal(d.id,original);
 assert.match(d.observation,/van turned back/);
 assert.ok(advance(d,'Yes, confirm.').save);
});
test('Hindi clarification and Hinglish readback confirmation',()=>{
 const d=fresh('hi');advance(d,'दूध के बूथ के पास पानी है।');
 advance(d,'स्कूल के पास वाला');advance(d,'दस मिनट पहले');
 assert.equal(d.bridge,'school');assert.equal(d.stage,'confirm');
 assert.ok(advance(d,'हाँ').save);
});
test('two unclear landmarks never choose a bridge',()=>{
 const d=fresh('en');advance(d,'The culvert is flooded.');
 advance(d,'Somewhere there');assert.match(advance(d,'the booth').reply,/unresolved/i);
 advance(d,'unresolved');advance(d,'This morning');
 assert.equal(d.bridge,null);assert.equal(d.stage,'confirm');
 assert.equal(bridgeOf('school or market'),null);
});
