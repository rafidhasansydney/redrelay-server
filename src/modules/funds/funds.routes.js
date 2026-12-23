import { Router, urlencoded } from 'express';
import { ObjectId } from 'mongodb';
import { db } from '../../config/database.js';
import { env } from '../../config/env.js';
import { HttpError } from '../../middleware/errors.js';
import { requireAuth, requireActive } from '../../middleware/auth.js';
import { donationAmount, validId, validValidationId, verifiedStatus } from './funds.rules.js';
import { configured, createSession, validatePayment, findValidationId } from './sslcommerz.js';

const funds=db.collection('funds');
const parseForm=urlencoded({extended:false,limit:'32kb',parameterLimit:100});
const idOf=id=>{if(!validId(id))throw new HttpError(400,'Invalid transaction ID.');return new ObjectId(id);};
const publicRecord=record=>({id:String(record._id),donorName:record.donorName,amount:record.amount,currency:record.currency,status:record.status,sandbox:true,date:record.paidAt||record.createdAt});
async function getOwn(req){
  const record=await funds.findOne({_id:idOf(req.params.id),userId:req.user.id,sandbox:true});
  if(!record)throw new HttpError(404,'Transaction not found.');
  return record;
}
async function verify(id,valId){
  if(!validId(id)||!validValidationId(valId))return null;
  const record=await funds.findOne({_id:new ObjectId(id),sandbox:true});
  if(!record)return null;
  if(record.status==='paid')return record.validationId===valId?record:null;
  const data=await validatePayment(valId);
  const status=verifiedStatus(record,data,valId);
  if(!status)return null;
  // One atomic write, never overwrite a paid record or duplicate a contribution.
  const updated=await funds.findOneAndUpdate({_id:record._id,status:{$ne:'paid'}},{
    $set:{status,validationId:valId,updatedAt:new Date(),...(status==='paid'?{paidAt:new Date()}:{})},
  },{returnDocument:'after'});
  return updated||await funds.findOne({_id:record._id});
}
function returnToSite(res,id,outcome){
  const target=new URL('/funding',env.clientOrigin);
  if(validId(id))target.searchParams.set('transaction',id);
  target.searchParams.set('payment',outcome);
  return res.redirect(303,target.href);
}
export const fundRoutes=Router();
fundRoutes.get('/',requireAuth,async(req,res)=>{
  const page=Number(req.query.page||1),limit=Number(req.query.limit||10);
  if(!Number.isSafeInteger(page)||page<1||page>10000||!Number.isInteger(limit)||limit<1||limit>50)throw new HttpError(400,'Invalid funding pagination.');
  const filter={status:'paid',currency:'BDT',sandbox:true};
  const [total,rows]=await Promise.all([funds.countDocuments(filter),funds.find(filter).sort({paidAt:-1,_id:-1}).skip((page-1)*limit).limit(limit).toArray()]);
  res.json({items:rows.map(publicRecord),total,page,pages:Math.max(1,Math.ceil(total/limit)),sandbox:true,configured:configured()});
});
fundRoutes.post('/session',requireAuth,requireActive,async(req,res)=>{
  const amountMinor=donationAmount(req.body?.amount);
  if(!configured())throw new HttpError(503,'Sandbox payment is not configured yet.');
  const recent=await funds.countDocuments({userId:req.user.id,createdAt:{$gte:new Date(Date.now()-600000)}});
  if(recent>=5)throw new HttpError(429,'Too many checkout attempts. Wait a few minutes.');
  const record={_id:new ObjectId(),userId:req.user.id,donorName:req.user.name,amount:amountMinor/100,amountMinor,currency:'BDT',status:'pending',sandbox:true,createdAt:new Date()};
  await funds.insertOne(record);
  let gatewayUrl;
  try{gatewayUrl=await createSession(record);}
  catch(error){
    await funds.updateOne({_id:record._id,status:'pending'},{$set:{status:'session_error',updatedAt:new Date()}});
    throw error;
  }
  res.status(201).json({transaction:String(record._id),gatewayUrl,sandbox:true});
});
fundRoutes.get('/status/:id',requireAuth,async(req,res)=>res.json({transaction:publicRecord(await getOwn(req))}));
fundRoutes.post('/status/:id/reconcile',requireAuth,async(req,res)=>{
  let record=await getOwn(req);
  if(record.status!=='paid'&&record.status!=='session_error'){
    const now=new Date();
    const locked=await funds.findOneAndUpdate({_id:record._id,$or:[{lastCheckedAt:{$exists:false}},{lastCheckedAt:{$lte:new Date(now-15000)}}]},{$set:{lastCheckedAt:now}},{returnDocument:'after'});
    if(locked){
      const id=String(record._id),valId=await findValidationId(id);
      if(valId)record=await verify(id,valId)||record;
    }else record=await funds.findOne({_id:record._id});
  }
  res.json({transaction:publicRecord(record)});
});
fundRoutes.post('/callback/:outcome/:id',parseForm,async(req,res)=>{
  const {outcome,id}=req.params;
  if(!validId(id)||!['success','fail','cancel'].includes(outcome))throw new HttpError(400,'Invalid payment callback.');
  if(outcome==='success'&&req.body?.tran_id===id){
    try{const record=await verify(id,req.body?.val_id);if(record)return returnToSite(res,id,'returned');}
    catch{/* The return screen can reconcile directly with the gateway. */}
  }
  // Failed/canceled browser callbacks are only hints, never evidence of payment status.
  return returnToSite(res,id,outcome==='success'?'unverified':outcome);
});
fundRoutes.post('/ipn',parseForm,async(req,res)=>{
  const record=await verify(req.body?.tran_id,req.body?.val_id);
  if(!record)throw new HttpError(400,'Payment notification could not be verified.');
  res.json({received:true});
});

