const DAY=86400000;
const DHAKA=6*60*60*1000;
export function recentWeek(now=Date.now()){
  const today=Math.floor((now+DHAKA)/DAY)*DAY-DHAKA;
  const start=today-6*DAY;
  return {start:new Date(start),end:new Date(today+DAY),days:Array.from({length:7},(_,i)=>new Date(start+i*DAY+DHAKA).toISOString().slice(0,10))};
}
export function dailyCounts(days,records){
  const counts=new Map(records.map(row=>[row._id,row.count]));
  return days.map(day=>({day,count:counts.get(day)||0}));
}
