import { randomBytes } from 'node:crypto';
import { app } from '../src/app.js';
import { db, mongoClient, connectDatabase } from '../src/config/database.js';
import { env } from '../src/config/env.js';
import locations from '../src/modules/auth/locations.json' with {type:'json'};

const suffix=randomBytes(8).toString('hex');
const roles=['owner','responder','volunteer','admin'];
const emails=roles.map(role=>'redrelay-flow-'+suffix+'-'+role+'@example.invalid');
const password=randomBytes(24).toString('base64url');
const district='Sylhet',upazila=locations[district][0];
const fields={recipientName:'SYNTHETIC FLOW TEST '+suffix,district,upazila,bloodGroup:'O+',hospital:'Synthetic test hospital (not real)',address:'Synthetic test address',date:new Date(Date.now()+86400000).toISOString().slice(0,10),time:'10:00',message:'Automated test only. No actual blood donation needed.'};
let server,step='database connection';
function check(condition,status){if(!condition)throw new Error(typeof status==='number'?'HTTP '+status:'Unexpected result');}
const pass=name=>console.log('PASS '+name);
try {
  await connectDatabase();
  server=await new Promise((resolve,reject)=>{const instance=app.listen(0,'127.0.0.1',()=>resolve(instance));instance.once('error',reject);});
  const origin='http://127.0.0.1:'+server.address().port;
  async function request(path,{method='GET',body,session}={}){
    const headers=new Headers({origin:env.clientOrigin,accept:'application/json'});
    if(body!==undefined)headers.set('content-type','application/json');
    if(session?.cookie)headers.set('cookie',session.cookie);
    if(session?.token)headers.set('authorization','Bearer '+session.token);
    const response=await fetch(origin+'/api/'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'manual',signal:AbortSignal.timeout(25000)});
    return {status:response.status,data:await response.json().catch(()=>null),cookie:response.headers.getSetCookie().map(h=>h.split(';')[0]).join('; ')};
  }
  async function login(email){
    const signed=await request('auth/sign-in/email',{method:'POST',body:{email,password}});
    check(signed.status===200&&signed.cookie,signed.status);
    const token=await request('auth/token',{session:{cookie:signed.cookie}});
    check(token.status===200&&token.data?.token,token.status);
    return {cookie:signed.cookie,token:token.data.token,id:signed.data.user.id};
  }
  step='create isolated synthetic accounts';
  for(let i=0;i<roles.length;i++){
    const result=await request('auth/sign-up/email',{method:'POST',body:{name:'Synthetic '+roles[i]+' '+suffix,email:emails[i],password,image:'https://i.ibb.co/example.jpg',bloodGroup:'O+',district,upazila}});
    check(result.status===200&&result.data?.user?.role==='donor',result.status);
  }
  check((await db.collection('user').updateOne({email:emails[3]},{$set:{role:'admin'}})).modifiedCount===1);
  const owner=await login(emails[0]),responder=await login(emails[1]),admin=await login(emails[3]);
  const volunteerId=String((await db.collection('user').findOne({email:emails[2]}))._id);
  pass(step);
  step='admin permissions and volunteer promotion';
  check((await request('users/admin',{session:owner})).status===403);
  check((await request('users/admin',{session:admin})).status===200);
  let result=await request('users/admin/'+volunteerId,{method:'PATCH',session:admin,body:{role:'volunteer'}});
  check(result.status===200&&result.data?.user?.role==='volunteer',result.status);
  const volunteer=await login(emails[2]);
  check((await request('users/admin',{session:volunteer})).status===403);
  pass(step);
  step='public donor search and privacy';
  result=await request('users/search?'+new URLSearchParams({bloodGroup:'O+',district,upazila}));
  check(result.status===200&&result.data?.items?.some(x=>x.id===owner.id&&!Object.hasOwn(x,'email')),result.status);
  pass(step);
  step='create request and public pending list';
  result=await request('requests',{method:'POST',session:owner,body:fields});
  check(result.status===201&&result.data?.request?.status==='pending',result.status);
  const id=result.data.request.id,path='requests/'+id;
  result=await request('requests/public?limit=50');
  check(result.status===200&&result.data?.items?.some(x=>x.id===id&&!Object.hasOwn(x,'requesterEmail')),result.status);
  check((await request(path)).status===401);
  result=await request('requests/mine?status=pending',{session:owner});
  check(result.status===200&&result.data?.items?.some(x=>x.id===id),result.status);
  pass(step);
  step='edit permission and owner edit';
  check((await request(path,{method:'PATCH',session:responder,body:fields})).status===403);
  check((await request(path,{method:'DELETE',session:volunteer})).status===403);
  result=await request(path,{method:'PATCH',session:owner,body:{...fields,message:fields.message+' Edited.'}});
  check(result.status===200&&result.data?.request?.message.endsWith('Edited.'),result.status);
  pass(step);
  step='atomic donation acceptance';
  check((await request(path+'/respond',{method:'POST',session:owner})).status===400);
  result=await request(path+'/respond',{method:'POST',session:responder});
  check(result.status===200&&result.data?.request?.status==='inprogress'&&result.data.request.donor.id===responder.id,result.status);
  check((await request(path+'/respond',{method:'POST',session:admin})).status===409);
  check((await request(path,{method:'PATCH',session:owner,body:fields})).status===409);
  pass(step);
  step='volunteer status-only workflow';
  check((await request(path,{method:'PATCH',session:volunteer,body:fields})).status===403);
  check((await request(path+'/status',{method:'PATCH',session:responder,body:{status:'done'}})).status===403);
  result=await request(path+'/status',{method:'PATCH',session:volunteer,body:{status:'done'}});
  check(result.status===200&&result.data?.request?.status==='done',result.status);
  result=await request('requests/all?status=done',{session:volunteer});
  check(result.status===200&&result.data?.items?.some(x=>x.id===id),result.status);
  result=await request('dashboard/stats',{session:admin});
  check(result.status===200&&result.data?.totalRequests>=1&&result.data?.statusCounts?.done>=1,result.status);
  check((await request('dashboard/stats',{session:volunteer})).status===200);
  pass(step);
  step='blocked donor cannot create requests';
  result=await request('users/admin/'+owner.id,{method:'PATCH',session:admin,body:{status:'blocked'}});
  check(result.status===200&&result.data?.user?.status==='blocked',result.status);
  check((await request('requests',{method:'POST',session:owner,body:fields})).status===403);
  result=await request('users/admin/'+owner.id,{method:'PATCH',session:admin,body:{status:'active'}});
  check(result.status===200&&result.data?.user?.status==='active',result.status);
  pass(step);
  step='administrator deletes test request';
  check((await request(path,{method:'DELETE',session:admin})).status===200);
  check((await request(path,{session:admin})).status===404);
  pass(step);
  console.log('LIVE DONATION WORKFLOW PASSED. No credentials or tokens printed.');
}catch(error){
  console.error('LIVE DONATION WORKFLOW FAILED at '+step+'. '+(error?.message?.match(/^HTTP \d+$/)?.[0]||error?.name||'Error'));
  process.exitCode=1;
}finally{
  try{
    // Exact per-run synthetic emails only; never touch existing user records.
    for(const email of emails){
      const user=await db.collection('user').findOne({email});
      if(!user)continue;
      const ids=[user._id,String(user._id)];
      if(user.id)ids.push(user.id);
      await db.collection('donation_requests').deleteMany({ownerId:{$in:ids},recipientName:fields.recipientName});
      await db.collection('session').deleteMany({userId:{$in:ids}});
      await db.collection('account').deleteMany({userId:{$in:ids}});
      await db.collection('user').deleteOne({_id:user._id,email});
    }
    console.log('Synthetic workflow test records removed.');
  }catch{console.error('Synthetic-only cleanup could not complete.');process.exitCode=1;}
  if(server)await new Promise(resolve=>server.close(resolve));
  await mongoClient.close().catch(()=>{});
}
