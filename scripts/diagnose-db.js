import 'dotenv/config';
import dns from 'node:dns/promises';
import tls from 'node:tls';
import { MongoClient } from 'mongodb';
import { ConnectionString } from 'mongodb-connection-string-url';
const safeError = e => ({ name: e?.name, code: e?.code ?? e?.cause?.code ?? null });
const uri = process.env.MONGODB_URI?.trim();
if (!uri) throw new Error('MONGODB_URI is not configured.');
let parsed;
try { parsed = new ConnectionString(uri); } catch (e) { console.log('URI parse failed:', safeError(e)); process.exit(1); }
const options = new Map([...parsed.searchParams].map(([k,v]) => [k.toLowerCase(), v.toLowerCase()]));
const unsafe = ['tlsinsecure', 'tlsallowinvalidcertificates', 'tlsallowinvalidhostnames'].some(k => options.get(k) === 'true') || ['tls', 'ssl'].some(k => options.get(k) === 'false') || process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0';
console.log(JSON.stringify({ node: process.version, openssl: process.versions.openssl, scheme: parsed.protocol, credentialsPresent: Boolean(parsed.username && parsed.password), placeholderPresent: /<[^>]+>/.test(uri), atlasHost: parsed.hosts.every(host => host.replace(/:\d+$/, '').endsWith('.mongodb.net')), tlsValidationDisabled: unsafe, databaseConfigured: Boolean(process.env.MONGODB_DB), authSecretConfigured: (process.env.BETTER_AUTH_SECRET?.length || 0) >= 32, imgbbConfigured: Boolean(process.env.IMGBB_API_KEY) }));
if (unsafe) { console.log('Stop: insecure TLS configuration detected; no connections attempted.'); process.exit(1); }
let hosts = [];
try {
  if (parsed.isSRV) {
    hosts = (await dns.resolveSrv('_mongodb._tcp.' + parsed.hosts[0])).map(({name,port})=>({name,port}));
    console.log('SRV records:', hosts.length);
  } else {
    hosts = parsed.hosts.map(host=>{const [name,port]=host.split(':'); return {name,port:Number(port || 27017)}});
  }
} catch(e) { console.log('SRV lookup:', safeError(e)); }
function probe({name,port}, label, options = {}) {
  return new Promise(resolve => {
    let settled = false;
    let socket;
    const finish = result => {
      if (settled) return;
      settled = true;
      socket?.destroy();
      resolve({label,...result});
    };
    try {
      socket = tls.connect({host:name,port,servername:name,rejectUnauthorized:true,...options});
      socket.setTimeout(5000);
      socket.once('secureConnect',()=>finish({ok:socket.authorized, protocol:socket.getProtocol()}));
      socket.once('error',e=>finish({ok:false,...safeError(e)}));
      socket.once('timeout',()=>finish({ok:false,code:'TIMEOUT'}));
    } catch(e) { finish({ok:false,...safeError(e)}); }
  });
}
await Promise.all(hosts.map(async (host,i)=>{
  const result = await Promise.allSettled([dns.lookup(host.name,{all:true}),probe(host,'default'),probe(host,'TLS1.2 IPv4',{family:4,minVersion:'TLSv1.2',maxVersion:'TLSv1.2'})]);
  const records = result[0].status === 'fulfilled' ? result[0].value.map(x=>x.family) : [];
  console.log(JSON.stringify({nodeIndex:i+1,dnsAddressFamilies:records,handshakes:result.slice(1).map(x=>x.status==='fulfilled'?x.value:{ok:false,...safeError(x.reason)})}));
}));
let client;
try {
  client = new MongoClient(uri,{tls:true,serverSelectionTimeoutMS:10000});
  await client.connect();
  await client.db(process.env.MONGODB_DB || 'redrelay').command({ping:1});
  console.log('MongoDB ping: OK');
} catch(e) {
  const servers = e?.reason?.servers;
  console.log('MongoDB ping:',JSON.stringify({error:safeError(e),servers:servers?[...servers.values()].map(x=>safeError(x.error)):[]}));
} finally { await client?.close(); }
