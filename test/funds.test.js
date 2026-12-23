import test from 'node:test';
import assert from 'node:assert/strict';
import { donationAmount, safeGateway, verifiedStatus } from '../src/modules/funds/funds.rules.js';

const record={_id:'1234567890abcdef12345678',amountMinor:12550,currency:'BDT'};
const valId='VALIDATE_12345';
const data={APIConnect:'DONE',status:'VALID',tran_id:record._id,val_id:valId,amount:'125.50',currency:'BDT',currency_type:'BDT',currency_amount:'125.50',risk_level:'0'};

test('fund amounts use exact integer minor units and bounded input',()=>{
  assert.equal(donationAmount('125.50'),12550);
  assert.equal(donationAmount(10),1000);
  for(const x of [0,9.99,-10,Infinity,NaN,'1e3','100.001','100001',{},null])assert.throws(()=>donationAmount(x));
});
test('checkout redirect permits only HTTPS on exact sandbox host',()=>{
  assert.ok(safeGateway('https://sandbox.sslcommerz.com/EasyCheckOut/test'));
  for(const x of ['https://securepay.sslcommerz.com','http://sandbox.sslcommerz.com','https://sandbox.sslcommerz.com.evil.test','https://foo@sandbox.sslcommerz.com','https://sandbox.sslcommerz.com:444','javascript:alert(1)'])assert.equal(safeGateway(x),null);
});
test('gateway verification rejects spoofed or mismatched values and holds risky payments',()=>{
  assert.equal(verifiedStatus(record,data,valId),'paid');
  assert.equal(verifiedStatus(record,{...data,status:'VALIDATED'},valId),'paid');
  assert.equal(verifiedStatus(record,{...data,risk_level:1},valId),'review');
  for(const change of [{amount:'125.51'},{currency:'USD'},{currency_type:'USD'},{currency_amount:'1.00'},{tran_id:'wrong'},{val_id:'wrong'},{APIConnect:'FAILED'},{status:'FAILED'},{status:'PENDING'},{risk_level:undefined},{risk_level:2}])assert.equal(verifiedStatus(record,{...data,...change},valId),null);
});
