import { Router } from 'express';
import { ObjectId } from 'mongodb';
import { db } from '../../config/database.js';
import { env } from '../../config/env.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/errors.js';
import { validateContact } from './contact.rules.js';

const messages=db.collection('contact_messages');
const counters=new Map();
const windowMs=10*60*1000;
export const contactRoutes=Router();
contactRoutes.post('/',async(req,res)=>{
  if(req.get('origin')!==env.clientOrigin)throw new HttpError(403,'Contact origin not allowed.');
  // A hidden honeypot reduces automated form abuse; no unnecessary request metadata stored.
  if(req.body?.website)throw new HttpError(400,'Invalid contact form.');
  const fields=validateContact(req.body);
  const now=Date.now();
  for(const [k,v] of counters)if(v.until<=now)counters.delete(k);
  const key=req.ip||'unknown';
  const limit=counters.get(key)||{count:0,until:now+windowMs};
  if(limit.count>=6||counters.size>=1024&&!counters.has(key))throw new HttpError(429,'Too many messages. Please try again later.');
  limit.count++;counters.set(key,limit);
  await messages.insertOne({...fields,status:'unread',createdAt:new Date()});
  res.status(201).json({success:true});
});
contactRoutes.get('/admin',requireAuth,requireRole('admin'),async(req,res)=>{
  const page=Number(req.query.page||1),limit=10,status=req.query.status;
  if(!Number.isSafeInteger(page)||page<1||page>10000||status&&!['unread','read'].includes(status))throw new HttpError(400,'Invalid inbox filter.');
  const filter=status?{status}:{};
  const [total,rows]=await Promise.all([messages.countDocuments(filter),messages.find(filter).sort({createdAt:-1,_id:-1}).skip((page-1)*limit).limit(limit).toArray()]);
  res.json({items:rows.map(({_id,...fields})=>({id:String(_id),...fields})),page,pages:Math.max(1,Math.ceil(total/limit)),total});
});
contactRoutes.patch('/admin/:id',requireAuth,requireRole('admin'),async(req,res)=>{
  if(!/^[a-f0-9]{24}$/.test(req.params.id))throw new HttpError(400,'Invalid message ID.');
  const result=await messages.updateOne({_id:new ObjectId(req.params.id)},{$set:{status:'read',readAt:new Date()}});
  if(!result.matchedCount)throw new HttpError(404,'Message not found.');
  res.json({success:true});
});
