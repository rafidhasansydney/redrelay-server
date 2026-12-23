import { ObjectId } from 'mongodb';
import { db, mongoClient, connectDatabase } from '../src/config/database.js';
import { validId, validValidationId, minorAmount } from '../src/modules/funds/funds.rules.js';
const [id,expected]=process.argv.slice(2);
const expectedMinor=minorAmount(expected);
if(!validId(id)||expectedMinor===null||expectedMinor<1000){
  console.error('Usage: npm run verify:payment -- <transaction-id> <expected-BDT-amount>');
  process.exitCode=1;
}else try{
  await connectDatabase();
  const funds=db.collection('funds');
  const payment=await funds.findOne({_id:new ObjectId(id)},{projection:{amount:1,amountMinor:1,currency:1,status:1,sandbox:1,validationId:1,paidAt:1}});
  if(!payment||payment.sandbox!==true||payment.status!=='paid'||payment.currency!=='BDT'||payment.amountMinor!==expectedMinor||minorAmount(payment.amount)!==expectedMinor||!validValidationId(payment.validationId)||!(payment.paidAt instanceof Date))throw new Error('Verified record mismatch');
  console.log('PASS persisted verified sandbox payment: BDT '+payment.amount.toFixed(2));
  const duplicates=await funds.countDocuments({validationId:payment.validationId,sandbox:true});
  if(duplicates!==1)throw new Error('Duplicate validation ID');
  console.log('PASS exactly one record for verified payment');
  const filter={status:'paid',currency:'BDT',sandbox:true};
  const [summary]=await funds.aggregate([{$match:filter},{$group:{_id:null,total:{$sum:'$amount'},count:{$sum:1}}}]).toArray();
  if(!summary||summary.total<payment.amount)throw new Error('Funding total mismatch');
  console.log('PASS verified sandbox funding total: BDT '+summary.total.toFixed(2));
  console.log('Verified sandbox contributions: '+summary.count);
  console.log('PAYMENT DATABASE VERIFICATION PASSED. Read-only; no credentials, validation IDs or donor details printed.');
}catch(error){
  console.error('PAYMENT DATABASE VERIFICATION FAILED. '+(error.message==='Verified record mismatch'||error.message==='Duplicate validation ID'||error.message==='Funding total mismatch'?error.message:error.name));
  process.exitCode=1;
}finally{await mongoClient.close().catch(()=>{});}
