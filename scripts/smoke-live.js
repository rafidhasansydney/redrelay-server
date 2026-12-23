import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { app } from '../src/app.js';
import { db, mongoClient, connectDatabase } from '../src/config/database.js';
import { env } from '../src/config/env.js';
import locations from '../src/modules/auth/locations.json' with { type: 'json' };

const suffix=randomBytes(8).toString('hex');
const email='redrelay-smoke-'+suffix+'@example.invalid';
const password=randomBytes(24).toString('base64url');
let server;
let step='connect';
let cleanupNeeded=false;
const results=[];
const pass = name => { results.push(name); console.log('PASS '+name); };
function expect(condition,status) {
  if(!condition) throw new Error(typeof status==='number'?'HTTP '+status:'Unexpected result');
}
try {
  await connectDatabase();
  server=await new Promise((resolve,reject)=>{
    const srv=app.listen(0,'127.0.0.1',()=>resolve(srv));
    srv.once('error',reject);
  });
  const target='http://127.0.0.1:'+server.address().port;
  async function request(path,{method='GET',body,cookie,token,rawType}={}) {
    const headers=new Headers({origin:env.clientOrigin,accept:'application/json'});
    if(cookie)headers.set('cookie',cookie);
    if(token)headers.set('authorization','Bearer '+token);
    if(body!==undefined)headers.set('content-type',rawType||'application/json');
    const response=await fetch(target+'/api/'+path,{method,headers,body:body===undefined?undefined:rawType?body:JSON.stringify(body),redirect:'manual',signal:AbortSignal.timeout(25000)});
    const data=await response.json().catch(()=>null);
    return {status:response.status,data,cookie:response.headers.getSetCookie().map(h=>h.split(';')[0]).join('; ')};
  }
  step='database health';
  let result=await request('health');
  expect(result.status===200 && result.data?.database==='connected',result.status);
  pass(step);
  step='ImgBB public test image upload';
  const png=await readFile(new URL('../../client/public/images/brand-mark.png',import.meta.url));
  result=await request('uploads/avatar',{method:'POST',body:png,rawType:'image/png'});
  expect(result.status===201 && result.data?.url?.startsWith('https://i.ibb.co/'),result.status);
  const image=result.data.url;
  pass(step);
  const district=Object.hasOwn(locations,'Sylhet')?'Sylhet':Object.keys(locations)[0];
  const upazila=locations[district][0];
  step='registration with real MongoDB persistence';
  cleanupNeeded=true;
  result=await request('auth/sign-up/email',{method:'POST',body:{name:'RedRelay Automated Smoke Test',email,password,image,bloodGroup:'O+',district,upazila}});
  expect(result.status===200 && result.data?.user?.role==='donor' && result.data?.user?.status==='active',result.status);
  expect(!!await db.collection('user').findOne({email}),result.status);
  pass(step);
  step='login';
  result=await request('auth/sign-in/email',{method:'POST',body:{email,password}});
  expect(result.status===200 && !!result.cookie,result.status);
  const cookie=result.cookie;
  pass(step);
  step='persistent session';
  result=await request('auth/get-session',{cookie});
  expect(result.status===200 && result.data?.user?.email===email,result.status);
  pass(step);
  step='JWT protected profile';
  result=await request('auth/token',{cookie});
  expect(result.status===200 && !!result.data?.token,result.status);
  const token=result.data.token;
  result=await request('users/me',{cookie,token});
  expect(result.status===200 && result.data?.user?.email===email,result.status);
  expect((await request('users/me',{cookie})).status===401);
  expect((await request('users/me',{token})).status===401);
  pass(step);
  step='profile update';
  result=await request('auth/update-user',{method:'POST',cookie,body:{name:'RedRelay Verified Smoke Test',district,upazila,bloodGroup:'O+'}});
  expect(result.status===200,result.status);
  result=await request('users/me',{cookie,token});
  expect(result.status===200 && result.data?.user?.name==='RedRelay Verified Smoke Test',result.status);
  pass(step);
  step='role escalation rejected';
  result=await request('auth/update-user',{method:'POST',cookie,body:{role:'admin'}});
  const current=await request('users/me',{cookie,token});
  expect(current.status===200 && current.data?.user?.role==='donor',current.status);
  pass(step);
  step='logout and revoked session';
  result=await request('auth/sign-out',{method:'POST',cookie});
  expect(result.status===200,result.status);
  result=await request('users/me',{cookie,token});
  expect(result.status===401,result.status);
  pass(step);
  assert.equal(results.length,9);
  console.log('LIVE SMOKE TEST PASSED. No credentials, image URLs or tokens printed.');
} catch(error) {
  console.error('LIVE SMOKE TEST FAILED at '+step+'. '+(error?.message?.match(/^HTTP \d+$/)?.[0] || error?.name || 'Error'));
  process.exitCode=1;
} finally {
  if(cleanupNeeded){
    try {
      // Remove only this script's newly created synthetic test account and related records.
      const user=await db.collection('user').findOne({email});
      if(user && /^redrelay-smoke-[a-f0-9]{16}@example\.invalid$/.test(email)){
        const ids=[user._id,String(user._id)];
        if(user.id)ids.push(user.id);
        await db.collection('session').deleteMany({userId:{$in:ids}});
        await db.collection('account').deleteMany({userId:{$in:ids}});
        await db.collection('user').deleteOne({_id:user._id,email});
        console.log('Synthetic test account removed.');
      }
    }catch{console.error('Synthetic account cleanup failed. No other account was targeted.');process.exitCode=1;}
  }
  if(server)await new Promise(resolve=>server.close(resolve));
  await mongoClient.close().catch(()=>{});
}
