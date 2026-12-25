import { db, mongoClient, connectDatabase } from '../src/config/database.js';

const [email,confirmation]=process.argv.slice(2);
if(email!=='redrelay-admin@example.invalid'||confirmation!=='--confirm-demo-admin'){
  console.error('Register a dedicated account with redrelay-admin@example.invalid first. Run npm run demo:admin -- redrelay-admin@example.invalid --confirm-demo-admin to promote only that account.');
  process.exitCode=1;
}else try{
  await connectDatabase();
  // This script intentionally targets only the designated synthetic examiner account.
  const user=await db.collection('user').findOne({email},{projection:{_id:1,name:1,role:1,status:1}});
  if(!user||user.name!=='RedRelay Demo Admin'||user.status!=='active'){
    throw new Error('The designated active demo account was not found. Register it with the exact demo name and email.');
  }
  if(user.role==='admin'){
    console.log('The designated demo account is already an administrator.');
  }else if(user.role==='donor'){
    const result=await db.collection('user').updateOne({_id:user._id,email,role:'donor',status:'active'},{$set:{role:'admin',updatedAt:new Date()}});
    if(result.modifiedCount!==1)throw new Error('Demo account changed; no promotion completed.');
    console.log('PASS: designated demo account promoted to administrator. No other account changed.');
  }else throw new Error('Unexpected demo account role. No account changed.');
}catch(error){
  console.error('Demo admin setup failed: '+(error.message.startsWith('The designated')||error.message.startsWith('Demo account')||error.message.startsWith('Unexpected demo')?error.message:error.name));
  process.exitCode=1;
}finally{await mongoClient.close().catch(()=>{});}
