import { HttpError } from '../../middleware/errors.js';
export function validateContact(body){
  const clean=(value,min,max,label)=>{
    if(typeof value!=='string'||value.trim().length<min||value.trim().length>max)throw new HttpError(400,'Enter a valid '+label+'.');
    return value.trim();
  };
  const name=clean(body?.name,2,100,'name');
  const email=clean(body?.email,5,254,'email address').toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new HttpError(400,'Enter a valid email address.');
  const message=clean(body?.message,10,1200,'message');
  return {name,email,message};
}
