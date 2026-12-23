import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const base='https://raw.githubusercontent.com/nuhil/bangladesh-geocode/master/';
async function download(file){
  const res=await fetch(base+file,{signal:AbortSignal.timeout(30000)});
  if(!res.ok)throw new Error('Unable to download '+file+' (HTTP '+res.status+')');
  return res.text();
}
function rows(text,table){
  const data=JSON.parse(text);
  const values=Array.isArray(data)?data.find(x=>x.type==='table'&&x.name===table)?.data:undefined;
  if(!Array.isArray(values))throw new Error('Unexpected dataset structure for '+table);
  return values;
}
const [districtText,upazilaText,license]=await Promise.all([
  download('districts/districts.json'),download('upazilas/upazilas.json'),download('LICENSE')
]);
const districts=rows(districtText,'districts'),upazilas=rows(upazilaText,'upazilas');
if(districts.length!==64 || upazilas.length<490 || !license.includes('MIT'))throw new Error('Incomplete or unrecognized dataset; no local files changed.');
const data={};
for(const district of districts.sort((a,b)=>a.name.localeCompare(b.name))){
  const names=upazilas.filter(u=>u.district_id===district.id).map(u=>u.name);
  if(!names.length)throw new Error('District has no upazilas: '+district.name);
  data[district.name]=[...new Set(names)].sort((a,b)=>a.localeCompare(b));
}
if(Object.keys(data).length!==64)throw new Error('Duplicate district names found.');
const serialized=JSON.stringify(data,null,2)+'\n';
for(const folder of ['client/lib','server/src/modules/auth']){
  const dest=path.join(root,folder);
  fs.writeFileSync(path.join(dest,'locations.json'),serialized,'utf8');
  fs.writeFileSync(path.join(dest,'LOCATION_DATA_LICENSE.txt'),license,'utf8');
}
console.log('Imported '+districts.length+' districts and '+upazilas.length+' listed upazilas; both frontend and backend data updated.');
