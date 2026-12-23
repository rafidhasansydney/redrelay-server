import 'dotenv/config';
const key=process.env.GEMINI_API_KEY?.trim();
if(!key){console.log('GEMINI_API_KEY is missing.');process.exitCode=1;}
else try{
  const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100',{headers:{'x-goog-api-key':key},signal:AbortSignal.timeout(20000),redirect:'error'});
  if(!response.ok)throw new Error('HTTP '+response.status);
  const json=await response.json();
  const names=(json.models||[]).filter(m=>m.supportedGenerationMethods?.includes('generateContent')&&/^models\/gemini-.*(?:flash|lite)/.test(m.name)).map(m=>m.name.replace(/^models\//,''));
  console.log('Available Flash/Lite model identifiers (listing does not guarantee free quota):');
  for(const name of names)console.log(name);
}catch(error){console.error('Model lookup failed: '+(error.message?.match(/^HTTP \d+$/)?.[0]||error.name));process.exitCode=1;}
