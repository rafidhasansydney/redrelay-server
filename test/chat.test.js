import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyQuestion, MEDICAL_REPLY, PRIVACY_REPLY, SCOPE_REPLY } from '../src/modules/chat/chat.rules.js';
test('chat accepts bounded educational questions and rejects sensitive inputs before provider calls',()=>{
  assert.equal(classifyQuestion('How can I prepare for blood donation?').question,'How can I prepare for blood donation?');
  assert.equal(classifyQuestion('রক্ত দানের আগে কী করব?').question,'রক্ত দানের আগে কী করব?');
  assert.equal(classifyQuestion('Blood donor: name@example.com').reply,PRIVACY_REPLY);
  assert.equal(classifyQuestion('Blood donation with phone 01700 123456').reply,PRIVACY_REPLY);
  assert.equal(classifyQuestion('After blood donation I have chest pain').reply,MEDICAL_REPLY);
  assert.equal(classifyQuestion('Write a game').reply,SCOPE_REPLY);
  assert.throws(()=>classifyQuestion(''));
  assert.throws(()=>classifyQuestion('x'.repeat(451)));
});
