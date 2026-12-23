import { Router } from 'express';
import { ObjectId } from 'mongodb';
import { db } from '../../config/database.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/errors.js';
import { BLOOD_GROUPS, USER_STATUSES } from '../auth/constants.js';
import locations from '../auth/locations.json' with {type:'json'};

const users=db.collection('user');
const adminFields={name:1,email:1,image:1,role:1,status:1,bloodGroup:1,district:1,upazila:1};
const publicFields={name:1,image:1,bloodGroup:1,district:1,upazila:1};
const serialize=({_id,...record})=>({id:String(_id),...record});
export const userRoutes = Router();

userRoutes.get('/me', requireAuth, (req, res) => {
  const { id, name, email, image, role, status, bloodGroup, district, upazila } = req.user;
  res.json({ user: { id, name, email, image, role, status, bloodGroup, district, upazila } });
});
userRoutes.get('/search',async(req,res)=>{
  const {bloodGroup,district,upazila}=req.query;
  if(!BLOOD_GROUPS.includes(bloodGroup)||!Object.hasOwn(locations,district)||!locations[district].includes(upazila))throw new HttpError(400,'Choose a blood group, district and upazila.');
  const rows=await users.find({bloodGroup,district,upazila,status:'active',role:'donor'},{projection:publicFields}).sort({name:1}).limit(100).toArray();
  res.json({items:rows.map(serialize)});
});
userRoutes.get('/admin',requireAuth,requireRole('admin'),async(req,res)=>{
  const page=Number(req.query.page||1),limit=Number(req.query.limit||10),status=req.query.status;
  if(!Number.isSafeInteger(page)||page<1||page>10000||!Number.isInteger(limit)||limit<1||limit>50||status&&!USER_STATUSES.includes(status))throw new HttpError(400,'Invalid user filter.');
  const filter=status?{status}:{};
  const [total,rows]=await Promise.all([users.countDocuments(filter),users.find(filter,{projection:adminFields}).sort({createdAt:-1}).skip((page-1)*limit).limit(limit).toArray()]);
  res.json({items:rows.map(serialize),page,limit,total,pages:Math.max(1,Math.ceil(total/limit))});
});
userRoutes.patch('/admin/:id',requireAuth,requireRole('admin'),async(req,res)=>{
  if(!/^[a-f\d]{24}$/i.test(req.params.id))throw new HttpError(400,'Invalid user ID.');
  if(req.params.id===req.user.id)throw new HttpError(400,'You cannot change your own account permissions.');
  const id=new ObjectId(req.params.id);
  const target=await users.findOne({_id:id},{projection:adminFields});
  if(!target)throw new HttpError(404,'User not found.');
  const update={};
  const {status,role}=req.body||{};
  if(status!==undefined){
    if(!USER_STATUSES.includes(status))throw new HttpError(400,'Invalid account status.');
    update.status=status;
  }
  if(role!==undefined){
    if(!(role==='volunteer'&&target.role==='donor'||role==='admin'&&['donor','volunteer'].includes(target.role)))throw new HttpError(400,'Invalid role change.');
    update.role=role;
  }
  if(Object.keys(update).length===0)throw new HttpError(400,'Choose a permitted change.');
  const updated=await users.findOneAndUpdate({_id:id,role:target.role,status:target.status},{$set:{...update,updatedAt:new Date()}},{returnDocument:'after',projection:adminFields});
  if(!updated)throw new HttpError(409,'User changed. Refresh and retry.');
  res.json({user:serialize(updated)});
});
