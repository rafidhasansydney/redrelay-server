import assert from 'node:assert/strict';
import test from 'node:test';
import locations from '../src/modules/auth/locations.json' with {type:'json'};
import { validateDonation, pagination, canManage, canChangeStatus, canView } from '../src/modules/requests/requests.rules.js';

const district=Object.keys(locations)[0];
const fixture={recipientName:'Test Recipient',district,upazila:locations[district][0],bloodGroup:'O+',hospital:'Test Hospital',address:'Sample address',date:'2027-01-01',time:'09:30',message:'Test request'};
test('validation whitelists fields and rejects invalid dates and locations',()=>{
  assert.deepEqual(validateDonation({...fixture,status:'done',ownerId:'forged',donor:{}}),fixture);
  assert.throws(()=>validateDonation({...fixture,upazila:'unknown'}),{status:400});
  assert.throws(()=>validateDonation({...fixture,date:'2027-02-30'}),{status:400});
  assert.throws(()=>validateDonation({...fixture,time:'25:00'}),{status:400});
  assert.throws(()=>pagination({status:'invalid'}),{status:400});
  assert.deepEqual(pagination({page:'2',limit:'3',status:'pending'}),{page:2,limit:3,status:'pending'});
});
test('request permissions distinguish owner, admin, volunteer, unrelated and blocked users',()=>{
  const record={ownerId:'owner',status:'inprogress',donor:{id:'respondent'}};
  const owner={id:'owner',role:'donor',status:'active'};
  const other={id:'other',role:'donor',status:'active'};
  const volunteer={id:'volunteer',role:'volunteer',status:'active'};
  const admin={id:'admin',role:'admin',status:'active'};
  assert.equal(canManage(owner,record),true);
  assert.equal(canManage(admin,record),true);
  assert.equal(canManage(volunteer,record),false);
  assert.equal(canManage({...volunteer,id:'owner'},record),false);
  assert.equal(canManage(other,record),false);
  assert.equal(canManage({...owner,status:'blocked'},record),false);
  assert.equal(canChangeStatus(volunteer,record),true);
  assert.equal(canChangeStatus(other,record),false);
  assert.equal(canView(other,record),false);
  assert.equal(canView({...other,id:'respondent'},record),true);
  assert.equal(canView(other,{...record,status:'pending'}),true);
});
