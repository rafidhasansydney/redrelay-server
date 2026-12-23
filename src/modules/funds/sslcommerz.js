import { env } from '../../config/env.js';
import { HttpError } from '../../middleware/errors.js';
import { SANDBOX_HOST, safeGateway, validValidationId } from './funds.rules.js';

const BASE='https://'+SANDBOX_HOST;
export const configured=()=>Boolean(env.sslStoreId&&env.sslStorePassword);
function credentials(){
  if(!configured())throw new HttpError(503,'The sandbox payment gateway is not configured yet.');
  return {store_id:env.sslStoreId,store_passwd:env.sslStorePassword};
}
async function jsonFetch(url,options={}){
  try{
    const response=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(20000)});
    if(!response.ok)throw new Error('Gateway HTTP error');
    const json=await response.json();
    if(!json||typeof json!=='object')throw new Error('Unexpected gateway response');
    return json;
  }catch{
    // Do not log the URL or response because they can contain credentials or payment data.
    throw new HttpError(502,'The sandbox payment gateway could not be reached. Please try again.');
  }
}
export async function createSession(record){
  const id=String(record._id);
  const callback=outcome=>env.paymentCallbackOrigin+'/api/funds/callback/'+outcome+'/'+id;
  const fields={
    ...credentials(),total_amount:(record.amountMinor/100).toFixed(2),currency:'BDT',tran_id:id,
    success_url:callback('success'),fail_url:callback('fail'),cancel_url:callback('cancel'),
    ipn_url:env.paymentCallbackOrigin+'/api/funds/ipn',
    shipping_method:'NO',num_of_item:'1',product_name:'RedRelay test contribution',
    product_category:'Charity',product_profile:'non-physical-goods',
    // Synthetic sandbox-only contact fields; do not send donor health/profile data.
    cus_name:'RedRelay Sandbox Donor',cus_email:'sandbox-donor@example.com',
    cus_add1:'Sandbox test address',cus_city:'Dhaka',cus_state:'Dhaka',
    cus_postcode:'1000',cus_country:'Bangladesh',cus_phone:'01700000000',
  };
  const result=await jsonFetch(BASE+'/gwprocess/v4/api.php',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields)});
  const gatewayUrl=safeGateway(result.GatewayPageURL);
  if(result.status!=='SUCCESS'||!gatewayUrl)throw new HttpError(502,'The sandbox gateway did not create a checkout. Please check its setup.');
  return gatewayUrl;
}
async function lookup(path,params){
  const url=new URL(BASE+path);
  url.search=new URLSearchParams({...params,...credentials(),format:'json',v:'1'}).toString();
  return jsonFetch(url);
}
export function validatePayment(valId){
  return lookup('/validator/api/validationserverAPI.php',{val_id:valId});
}
export async function findValidationId(id){
  const data=await lookup('/validator/api/merchantTransIDvalidationAPI.php',{tran_id:id});
  if(data.APIConnect!=='DONE'||!Array.isArray(data.element))return null;
  return data.element.find(x=>x.tran_id===id&&['VALID','VALIDATED'].includes(x.status)&&validValidationId(x.val_id))?.val_id||null;
}
