import { BLOOD_GROUPS } from '../auth/constants.js';
import locations from '../auth/locations.json' with { type: 'json' };
import { HttpError } from '../../middleware/errors.js';

export const STATUSES = ['pending','inprogress','done','canceled'];
const text=(value,label,max,minimum=1)=>{
  if(typeof value!=='string'||value.trim().length<minimum||value.trim().length>max) throw new HttpError(400,'Enter a valid '+label+'.');
  return value.trim();
};
export function validateDonation(body){
  if(!body || typeof body!=='object' || Array.isArray(body)) throw new HttpError(400,'Invalid request body.');
  const district=text(body.district,'district',80);
  const upazila=text(body.upazila,'upazila',100);
  if(!Object.hasOwn(locations,district)||!locations[district].includes(upazila)) throw new HttpError(400,'Choose a matching district and upazila.');
  if(!BLOOD_GROUPS.includes(body.bloodGroup)) throw new HttpError(400,'Choose a valid blood group.');
  const date=text(body.date,'donation date',10);
  const time=text(body.time,'donation time',5);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date) throw new HttpError(400,'Choose a valid donation date.');
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new HttpError(400,'Choose a valid donation time.');
  return {recipientName:text(body.recipientName,'recipient name',120),district,upazila,bloodGroup:body.bloodGroup,hospital:text(body.hospital,'hospital name',160),address:text(body.address,'full address',350),date,time,message:text(body.message,'request message',2000)};
}
export function pagination(query){
  const page=Number(query.page??1),limit=Number(query.limit??10);
  if(!Number.isSafeInteger(page)||page<1||page>10000||!Number.isInteger(limit)||limit<1||limit>50) throw new HttpError(400,'Invalid pagination.');
  const status=query.status;
  if(status!==undefined&&status!==''&&!STATUSES.includes(status)) throw new HttpError(400,'Invalid request status.');
  return {page,limit,status:status||undefined};
}
export function canManage(user,record){
  return user?.status==='active' && (user.role==='admin'||user.role==='donor'&&record.ownerId===user.id);
}
export function canChangeStatus(user,record){
  return user?.status==='active' && (canManage(user,record)||user.role==='volunteer');
}
export function canView(user,record){
  return record.status==='pending'||user.role==='admin'||user.role==='volunteer'||record.ownerId===user.id||record.donor?.id===user.id;
}
