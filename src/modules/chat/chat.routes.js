import { Router } from 'express';
import { env } from '../../config/env.js';
import { HttpError } from '../../middleware/errors.js';
import { classifyQuestion, SYSTEM_PROMPT } from './chat.rules.js';

export const chatRoutes=Router();
let calls=[];
const MAX_PER_MINUTE=12;
let inflight=0;
function configured(){return !!env.geminiKey&&/^gemini-[a-z0-9._-]+$/i.test(env.geminiModel);}
chatRoutes.get('/status',(req,res)=>res.json({configured:configured(),provider:'Google Gemini'}));
chatRoutes.post('/',async(req,res)=>{
  // Browser sends only the user-entered general question, never profile/session/medical data.
  if(req.get('origin')!==env.clientOrigin)throw new HttpError(403,'Request origin not allowed.');
  const result=classifyQuestion(req.body?.question);
  if(result.reply)return res.json({answer:result.reply,source:'local-guidance'});
  if(!configured())throw new HttpError(503,'The educational AI service is not configured yet.');
  const now=Date.now();
  calls=calls.filter(t=>t>now-60000);
  if(calls.length>=MAX_PER_MINUTE||inflight>=2)throw new HttpError(429,'The assistant is busy. Please try again in a minute.');
  calls.push(now);inflight++;
  try{
    const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+env.geminiModel+':generateContent',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(25000),
      headers:{'content-type':'application/json','x-goog-api-key':env.geminiKey},
      body:JSON.stringify({systemInstruction:{parts:[{text:SYSTEM_PROMPT}]},contents:[{role:'user',parts:[{text:result.question}]}],generationConfig:{temperature:0.2,maxOutputTokens:600}}),
    });
    if(response.status===429)throw new HttpError(429,'The AI provider quota is temporarily exhausted. Please try again later.');
    if(!response.ok)throw new HttpError(502,'The AI provider is unavailable. Please try again later.');
    const data=await response.json();
    const answer=data?.candidates?.[0]?.content?.parts?.filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join('').trim();
    if(!answer)throw new HttpError(502,'The assistant could not provide a response. Try rephrasing.');
    res.json({answer:answer.slice(0,3000),source:'gemini'});
  }catch(error){
    if(error instanceof HttpError)throw error;
    throw new HttpError(502,'The AI provider is temporarily unavailable.');
  }finally{inflight--;}
});
