import { HttpError } from '../../middleware/errors.js';

export const SANDBOX_HOST='sandbox.sslcommerz.com';
export function minorAmount(value){
  if(typeof value!=='number'&&typeof value!=='string')return null;
  const match=String(value).match(/^(\d{1,7})(?:\.(\d{1,2}))?$/);
  if(!match)return null;
  const n=Number(match[1])*100+Number((match[2]||'').padEnd(2,'0'));
  return Number.isSafeInteger(n)?n:null;
}
export function donationAmount(value){
  const amount=minorAmount(value);
  if(amount===null||amount<1000||amount>10000000)throw new HttpError(400,'Enter an amount between BDT 10 and 100,000 (up to two decimal places).');
  return amount;
}
export const validId=value=>typeof value==='string'&&/^[a-f0-9]{24}$/.test(value);
export const validValidationId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(value);
export function safeGateway(value){
  try{
    const url=new URL(value);
    return url.protocol==='https:'&&url.hostname===SANDBOX_HOST&&!url.port&&!url.username&&!url.password?url.href:null;
  }catch{return null;}
}
export function verifiedStatus(record,data,valId){
  if(!record||!data||data.APIConnect!=='DONE'||!['VALID','VALIDATED'].includes(data.status)||data.tran_id!==String(record._id)||!validValidationId(valId)||data.val_id!==valId)return null;
  if(minorAmount(data.amount)!==record.amountMinor||record.currency!=='BDT')return null;
  const currencies=[data.currency,data.currency_type].filter(x=>x!==undefined&&x!==null&&x!=='');
  if(!currencies.length||currencies.some(x=>x!=='BDT'))return null;
  if(data.currency_amount!==undefined&&minorAmount(data.currency_amount)!==record.amountMinor)return null;
  if(data.risk_level===0||data.risk_level==='0')return 'paid';
  if(data.risk_level===1||data.risk_level==='1')return 'review';
  return null;
}
