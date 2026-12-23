import express, { Router } from 'express';
import { env } from '../../config/env.js';
import { HttpError } from '../../middleware/errors.js';

const supported = ['image/jpeg','image/png','image/webp'];
const windowMs = 10 * 60 * 1000;
const counters = new Map();
export function matchesImage(buffer, type) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false;
  if (type === 'image/jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (type === 'image/png') return buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (type === 'image/webp') return buffer.toString('ascii',0,4)==='RIFF' && buffer.toString('ascii',8,12)==='WEBP';
  return false;
}
function limitUploads(req,res,next) {
  if (req.get('origin') !== env.clientOrigin) return next(new HttpError(403,'Upload origin is not permitted.'));
  const now=Date.now();
  for (const [key,value] of counters) if (value.until<=now) counters.delete(key);
  const key=req.ip || 'unknown';
  const record=counters.get(key) || {count:0,until:now+windowMs};
  if (record.count>=8 || counters.size>=1024 && !counters.has(key)) {
    return next(new HttpError(429,'Too many upload attempts. Please wait and try again.'));
  }
  record.count++;
  counters.set(key,record);
  next();
}
export const uploadRoutes = Router();
uploadRoutes.post('/avatar',limitUploads,express.raw({type:supported,limit:'3mb'}),async(req,res)=>{
  if (!env.imgbbKey) throw new HttpError(503,'Profile photo upload is unavailable.');
  const type=req.get('content-type')?.split(';')[0].toLowerCase();
  if (!supported.includes(type) || !matchesImage(req.body,type)) throw new HttpError(400,'Choose a JPEG, PNG or WebP image under 3 MB.');
  const form=new FormData();
  form.set('key',env.imgbbKey);
  form.set('image',new Blob([req.body],{type}),'avatar.'+(type==='image/jpeg'?'jpg':type.split('/')[1]));
  let response,data;
  try {
    response=await fetch('https://api.imgbb.com/1/upload',{method:'POST',body:form,signal:AbortSignal.timeout(15000),redirect:'error'});
    data=await response.json();
  } catch {
    throw new HttpError(502,'Image upload service is unavailable. Please retry.');
  }
  if (!response.ok || !data?.success || !data?.data?.url) throw new HttpError(502,'Image upload failed. Please retry.');
  const image = new URL(data.data.url);
  if (image.protocol !== 'https:' || image.hostname !== 'i.ibb.co') throw new HttpError(502,'Invalid response from image upload service.');
  res.set('Cache-Control','no-store').status(201).json({url:image.href});
});
