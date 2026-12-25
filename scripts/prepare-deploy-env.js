import { readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'dotenv';
const [frontend,backend]=process.argv.slice(2);
function deploymentOrigin(value,suffix){
  try{
    const url=new URL(value);
    if(url.protocol!=='https:'||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash||!url.hostname.endsWith(suffix))return null;
    return url.origin;
  }catch{return null;}
}
const clientOrigin=deploymentOrigin(frontend,'.vercel.app');
const apiOrigin=deploymentOrigin(backend,'.onrender.com');
if(!clientOrigin||!apiOrigin){
  console.error('Usage: npm run prepare:deploy-env -- <actual-vercel-https-origin> <actual-render-https-origin>');
  process.exitCode=1;
}else try{
  const local=parse(readFileSync(new URL('../.env',import.meta.url)));
  const required=['MONGODB_URI','BETTER_AUTH_SECRET','IMGBB_API_KEY','SSLCOMMERZ_STORE_ID','SSLCOMMERZ_STORE_PASSWORD','GEMINI_API_KEY','GEMINI_MODEL'];
  const missing=required.filter(key=>!local[key]?.trim());
  if(missing.length)throw new Error('Missing settings: '+missing.join(', '));
  const settings={NODE_ENV:'production',MONGODB_URI:local.MONGODB_URI,MONGODB_DB:local.MONGODB_DB||'redrelay',BETTER_AUTH_SECRET:local.BETTER_AUTH_SECRET,BETTER_AUTH_URL:clientOrigin,CLIENT_ORIGIN:clientOrigin,IMGBB_API_KEY:local.IMGBB_API_KEY,SSLCOMMERZ_STORE_ID:local.SSLCOMMERZ_STORE_ID,SSLCOMMERZ_STORE_PASSWORD:local.SSLCOMMERZ_STORE_PASSWORD,PAYMENT_CALLBACK_ORIGIN:apiOrigin,GEMINI_API_KEY:local.GEMINI_API_KEY,GEMINI_MODEL:local.GEMINI_MODEL};
  if(Object.values(settings).some(value=>typeof value!=='string'||/[\r\n]/.test(value)))throw new Error('Unexpected multiline environment value.');
  const output=Object.entries(settings).map(([name,value])=>name+'='+JSON.stringify(value)).join('\n')+'\n';
  writeFileSync(new URL('../.env.render.local',import.meta.url),output,{flag:'wx',mode:0o600});
  console.log('Created ignored .env.render.local for private Render import. No secret values printed. Local .env unchanged.');
}catch(error){
  console.error('Deployment environment preparation failed: '+(error.code==='EEXIST'?'The ignored deployment file already exists. Do not overwrite it without checking the intended origins.':error.message.startsWith('Missing settings:')||error.message==='Unexpected multiline environment value.'?error.message:error.name));
  process.exitCode=1;
}
