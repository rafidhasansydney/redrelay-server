import test from 'node:test';
import assert from 'node:assert/strict';
import { recentWeek,dailyCounts } from '../src/modules/dashboard/activity.js';
test('daily dashboard activity follows Bangladesh midnight and fills missing days',()=>{
 const week=recentWeek(Date.parse('2026-12-24T18:01:00Z'));
 assert.equal(week.start.toISOString(),'2026-12-18T18:00:00.000Z');
 assert.equal(week.end.toISOString(),'2026-12-25T18:00:00.000Z');
 assert.equal(week.days.at(-1),'2026-12-25');
 assert.deepEqual(dailyCounts(week.days,[{_id:'2026-12-25',count:3}]).map(x=>x.count),[0,0,0,0,0,0,3]);
});
