import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { createAuth } from '../src/modules/auth/create-auth.js';
import { createRequireAuth, requireRole, requireActive } from '../src/middleware/auth-guard.js';

const origin = 'http://localhost:3000';
const memory = { user: [], session: [], account: [], verification: [], jwks: [] };
const auth = createAuth(memoryAdapter(memory), {
  authUrl: origin,
  clientOrigin: origin,
  authSecret: randomBytes(48).toString('base64url'),
});
const guard = createRequireAuth(auth, origin);
const fixture = {
  email: 'donor-test@example.invalid', name: 'Test Donor', password: 'test-password-123',
  district: 'Sylhet', upazila: 'Sylhet Sadar', bloodGroup: 'A+',
  image: 'https://i.ibb.co/example.jpg',
};
async function call(path, {cookie, body, method = body ? 'POST' : 'GET'} = {}) {
  const headers = new Headers({origin});
  if (cookie) headers.set('cookie',cookie);
  if (body) headers.set('content-type','application/json');
  const response = await auth.handler(new Request(origin + '/api/auth/' + path,{method,headers,body:body?JSON.stringify(body):undefined}));
  const data = await response.json();
  const cookies = response.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
  return {status:response.status,data,cookies};
}
async function protectedRequest(cookie, token) {
  const headers = {};
  if (cookie) headers.cookie=cookie;
  if (token) headers.authorization='Bearer '+token;
  const req={headers,get:name=>headers[name.toLowerCase()]};
  const error=await new Promise((resolve,reject)=>guard(req,{},resolve).catch(reject));
  return {error,user:req.user};
}

test('registration, login, session, JWT verification, role checks and logout',async()=>{
  const register=await call('sign-up/email',{body:fixture});
  assert.equal(register.status,200);
  assert.equal(register.data.user.role,'donor');
  assert.equal(register.data.user.status,'active');
  assert.ok(register.cookies);
  const login=await call('sign-in/email',{body:{email:fixture.email,password:fixture.password}});
  assert.equal(login.status,200);
  const cookie=login.cookies;
  const session=await call('get-session',{cookie});
  assert.equal(session.status,200);
  assert.equal(session.data.user.email,fixture.email);
  const {data,status}=await call('token',{cookie});
  assert.equal(status,200);
  assert.ok(data.token);
  const valid=await protectedRequest(cookie,data.token);
  assert.equal(valid.error,undefined);
  assert.equal(valid.user.role,'donor');
  assert.equal((await protectedRequest(undefined,data.token)).error?.status,401);
  assert.equal((await protectedRequest(cookie,'invalid.jwt.token')).error?.status,401);
  assert.equal((await protectedRequest(cookie)).error?.status,401);
  let denial;
  requireRole('admin')({user:valid.user},{},err=>denial=err);
  assert.equal(denial.status,403);
  const update=await call('update-user',{cookie,body:{name:'Updated Donor'}});
  assert.equal(update.status,200);
  assert.equal((await call('get-session',{cookie})).data.user.name,'Updated Donor');
  const escalate=await call('update-user',{cookie,body:{role:'admin',status:'blocked'}});
  assert.ok(escalate.status>=400 || (await call('get-session',{cookie})).data.user.role==='donor');
  memory.user[0].status='blocked';
  const blocked=await protectedRequest(cookie,data.token);
  assert.equal(blocked.user.status,'blocked');
  requireActive({user:blocked.user},{},err=>denial=err);
  assert.equal(denial.status,403);
  const logout=await call('sign-out',{cookie,method:'POST'});
  assert.equal(logout.status,200);
  assert.equal((await protectedRequest(cookie,data.token)).error?.status,401);
});
