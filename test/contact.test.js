import test from 'node:test';
import assert from 'node:assert/strict';
import { validateContact } from '../src/modules/contact/contact.rules.js';
test('contact forms accept only validated whitelisted fields',()=>{
  assert.deepEqual(validateContact({name:' Demo ',email:'Example@Example.COM',message:' Student project question. ',role:'admin'}),{name:'Demo',email:'example@example.com',message:'Student project question.'});
  for(const fields of [{},{name:'A',email:'test@example.com',message:'Hello there'},{name:'Demo',email:'not-an-email',message:'Hello there'},{name:'Demo',email:'test@example.com',message:'x'.repeat(1201)}])assert.throws(()=>validateContact(fields));
});
