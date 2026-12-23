import { Router } from 'express';
import { db } from '../../config/database.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
export const dashboardRoutes=Router();
dashboardRoutes.get('/stats',requireAuth,requireRole('admin','volunteer'),async(req,res)=>{
  const requests=db.collection('donation_requests');
  const [donors,totalRequests,byStatus,funds]=await Promise.all([
    db.collection('user').countDocuments({role:'donor'}),
    requests.countDocuments({}),
    requests.aggregate([{$group:{_id:'$status',count:{$sum:1}}}]).toArray(),
    db.collection('funds').aggregate([{$match:{status:'paid',currency:'BDT',sandbox:true}},{$group:{_id:null,total:{$sum:'$amount'}}}]).toArray(),
  ]);
  res.json({donors,totalRequests,totalFunding:funds[0]?.total||0,statusCounts:Object.fromEntries(byStatus.map(x=>[x._id,x.count]))});
});

