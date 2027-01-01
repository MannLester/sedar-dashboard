import { boats } from './boats';
export type ControlledDocument={id:string;title:string;category:string;ownerType:'vessel'|'crew';ownerId:string;ownerName:string;vessel:number|null;expiryKind:'dated'|'none'|'missing';expiryDate:string};
export const controlDay=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Manila'});
export function remainingDays(doc:ControlledDocument,day=controlDay()){return Math.round((Date.parse(doc.expiryDate+'T00:00:00Z')-Date.parse(day+'T00:00:00Z'))/86400000);}
export function controlStatus(doc:ControlledDocument,day=controlDay()){
 if(doc.expiryKind==='none')return 'No expiry';
 if(doc.expiryKind==='missing'||!doc.expiryDate||!Number.isFinite(remainingDays(doc,day)))return 'Not recorded';
 const days=remainingDays(doc,day);return days<0?'Expired':days<=30?'Expiring soon':'Valid';
}
export function documentFixtures():ControlledDocument[]{
 const rows:ControlledDocument[]=[];const start=Date.parse(controlDay()+'T00:00:00Z');
 const make=(vessel:number,ownerType:'crew'|'vessel',ownerId:string,ownerName:string,titles:string[])=>titles.forEach((title,i)=>{
 const offset=[-12,0,15,30,31,180][(vessel+i+rows.length)%6];const n=rows.length;
 const expiryKind=n%19===0?'missing':n%17===0?'none':'dated';
 rows.push({id:`doc-${vessel}-${ownerId}-${i}`,title,category:ownerType==='vessel'?['Statutory','Insurance','Safety','Radio'][i]:['Training','Medical','Identity'][i],ownerType,ownerId,ownerName,vessel,expiryKind,expiryDate:expiryKind==='dated'?new Date(start+offset*86400000).toISOString().slice(0,10):''});});
 for(const boat of boats){make(boat,'vessel',`vessel-${boat}`,`M/TUG Sedar ${boat}`,['Certificate of Registry','Hull Insurance','Safety Certificate','Radio License']);['Miguel Santos','Paolo Reyes','Ana Cruz'].forEach((name,i)=>make(boat,'crew',`crew-${boat}-${i}`,`${name}${boat>1?' - Sedar '+boat:''}`,['STCW Certificate','Medical Certificate','Seafarer Book']));}
 return rows;
}
