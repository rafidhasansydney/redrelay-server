import { Router } from 'express';
import { ObjectId } from 'mongodb';
import { db } from '../../config/database.js';
import { requireAuth, requireActive, requireRole } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/errors.js';
import { validateDonation, pagination, canManage, canView, canChangeStatus } from './requests.rules.js';

const collection=db.collection('donation_requests');
const idOf=id=>{
  if(typeof id!=='string'||!/^[a-f\d]{24}$/i.test(id))throw new HttpError(400,'Invalid donation request ID.');
  return new ObjectId(id);
};
const serialize=record=>{
  const {_id,...rest}=record;
  return {id:String(_id),...rest};
};
const publicFields={recipientName:1,district:1,upazila:1,bloodGroup:1,date:1,time:1,status:1,hospital:1};
async function list(req,res,filter,projection){
  const {page,limit,status}=pagination(req.query);
  if(status && !filter.status) filter.status=status;
  const [total,rows]=await Promise.all([collection.countDocuments(filter),collection.find(filter,{projection}).sort({createdAt:-1,_id:-1}).skip((page-1)*limit).limit(limit).toArray()]);
  res.json({items:rows.map(serialize),page,limit,total,pages:Math.max(1,Math.ceil(total/limit))});
}
async function getRecord(id){
  const record=await collection.findOne({_id:idOf(id)});
  if(!record)throw new HttpError(404,'Donation request not found.');
  return record;
}
export const requestRoutes=Router();
requestRoutes.get('/public',(req,res)=>list(req,res,{status:'pending'},publicFields));
requestRoutes.get('/mine',requireAuth,(req,res)=>list(req,res,{ownerId:req.user.id}));
requestRoutes.get('/all',requireAuth,requireRole('admin','volunteer'),(req,res)=>list(req,res,{}));
requestRoutes.post('/',requireAuth,requireRole('donor','admin'),async(req,res)=>{
  const fields=validateDonation(req.body);
  const record={...fields,ownerId:req.user.id,requesterName:req.user.name,requesterEmail:req.user.email,status:'pending',donor:null,createdAt:new Date(),updatedAt:new Date()};
  const result=await collection.insertOne(record);
  res.status(201).json({request:serialize({...record,_id:result.insertedId})});
});
requestRoutes.get('/:id',requireAuth,async(req,res)=>{
  const record=await getRecord(req.params.id);
  if(!canView(req.user,record))throw new HttpError(403,'This request is not available to your account.');
  res.json({request:serialize(record)});
});
requestRoutes.patch('/:id',requireAuth,requireActive,async(req,res)=>{
  const record=await getRecord(req.params.id);
  if(!canManage(req.user,record))throw new HttpError(403,'Only the requester or an administrator can edit this request.');
  if(record.status!=='pending')throw new HttpError(409,'Only pending requests can be edited.');
  const updated=await collection.findOneAndUpdate({_id:record._id,status:'pending'},{$set:{...validateDonation(req.body),updatedAt:new Date()}},{returnDocument:'after'});
  if(!updated)throw new HttpError(409,'The request changed. Please refresh and try again.');
  res.json({request:serialize(updated)});
});
requestRoutes.post('/:id/respond',requireAuth,requireActive,async(req,res)=>{
  const record=await getRecord(req.params.id);
  if(record.ownerId===req.user.id)throw new HttpError(400,'You cannot accept your own request.');
  const donor={id:req.user.id,name:req.user.name,email:req.user.email};
  const updated=await collection.findOneAndUpdate({_id:record._id,status:'pending'},{$set:{status:'inprogress',donor,updatedAt:new Date()}},{returnDocument:'after'});
  if(!updated)throw new HttpError(409,'Someone may have already accepted this request.');
  res.json({request:serialize(updated)});
});
requestRoutes.patch('/:id/status',requireAuth,requireActive,async(req,res)=>{
  const record=await getRecord(req.params.id);
  if(!canChangeStatus(req.user,record))throw new HttpError(403,'You cannot change the status of this request.');
  const status=req.body?.status;
  if(!['done','canceled'].includes(status)||record.status!=='inprogress')throw new HttpError(409,'Only in-progress requests can be completed or canceled.');
  const updated=await collection.findOneAndUpdate({_id:record._id,status:'inprogress'},{$set:{status,updatedAt:new Date()}},{returnDocument:'after'});
  if(!updated)throw new HttpError(409,'The request changed. Please refresh.');
  res.json({request:serialize(updated)});
});
requestRoutes.delete('/:id',requireAuth,requireActive,async(req,res)=>{
  const record=await getRecord(req.params.id);
  if(!canManage(req.user,record))throw new HttpError(403,'Only the requester or an administrator can delete this request.');
  const result=await collection.deleteOne({_id:record._id});
  if(!result.deletedCount)throw new HttpError(404,'Donation request not found.');
  res.json({success:true});
});
