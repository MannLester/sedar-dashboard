import { test, expect } from '@playwright/test';
import { deliveryComplete, deliveryNeedsBoat, problemValid, readyToReport, nextSignature, signatureComplete, materialRequestStatus, matchesMaterialRequest, type RequestSignature } from '../src/lib/material-request';
test('a blank signature or tap does not enable submission',()=>{
  expect(signatureComplete([])).toBe(false);
  expect(signatureComplete([[[20,20]]])).toBe(false);
  expect(signatureComplete([[[20,20],[21,21]]])).toBe(false);
  expect(signatureComplete([[[20,20],[80,60],[110,30]]])).toBe(true);
});
test('invalid and oversized signature payloads are rejected',()=>{
  for (const value of [null,{},[[[NaN,1],[80,60]]],[[[-1,1],[80,60]]],[[[401,1],[80,60]]],[[[1,141],[80,60]]],[[[1],[80,60]]],Array.from({length:101},()=>[[20,20],[80,60]])]) expect(signatureComplete(value as RequestSignature)).toBe(false);
});

import type { Requisition } from '../src/app/requisition-actions';

const request = {id:7,boat:1,kind:'SR',status:'Pending Approval',requested_by:'sedar1@sedar.com',created_at:'2026-12-15T17:00:00Z',approved_by:null,completed_by:null,approved_at:null,completed_at:null,data:{title:'Filter refill',items:[{sku:'FF5206',name:'Fleet Guard filter',unit:'pcs',quantity:3,current:2,minimum:0}],materialForm:{department:'Engine',addressedTo:'Inventory Manager',purpose:'Service',requestDate:'2026-12-15',requestTime:'23:00',requestedBy:'sedar1@sedar.com',signature:[]}}} as Requisition;
test('both dashboards resolve shared status with completion taking precedence over receipt',()=>{
  expect(materialRequestStatus(request)).toBe('Submitted');
  const received={...request,data:{...request.data,materialReceipt:{actor:'inventory@sedar.com',at:'2026-12-16T01:00:00Z',signature:[]}}};
  expect(materialRequestStatus(received)).toBe('Received');
  expect(materialRequestStatus({...received,status:'Completed'})).toBe('Completed');
  expect(materialRequestStatus({...request,status:'Draft'})).toBe('Draft');
  expect(materialRequestStatus({...received,status:'Approved'})).toBe('Approved');
});
test('material search combines item, actor, vessel, status and Manila submission dates',()=>{
  for(const query of ['ff5206','ENGINE','sedar1@sedar.com','SR-2026-007','SR-7','Sedar 1'])expect(matchesMaterialRequest(request,{query})).toBe(true);
  expect(matchesMaterialRequest(request,{query:'filter',status:'Submitted',vessel:'1',from:'2026-12-16',to:'2026-12-16'})).toBe(true);
  for(const filters of [{status:'Received'},{vessel:'2'},{query:'unlisted'},{to:'2026-12-15'},{from:'2026-12-17'}])expect(matchesMaterialRequest(request,filters)).toBe(false);
});
test('the office signs in order, and only an approved request with every item ticked and photographed can be completed',()=>{
  const signed={actor:'inventory@sedar.com',name:'A',at:'2026-12-16T01:00:00Z',signature:[]};
  const at=(data:object,status='Pending Approval')=>({...request,status,data:{...request.data,...data}}) as Requisition;
  expect(nextSignature(at({},'Draft'))).toBeUndefined();
  expect(nextSignature(at({}))?.label).toBe('Received by');
  expect(nextSignature(at({materialReceipt:signed}))?.label).toBe('Verified by');
  const verified=at({materialReceipt:signed,materialVerification:signed});
  expect([nextSignature(verified)?.label,materialRequestStatus(verified)]).toEqual(['Approved by','Verified']);
  const all={materialReceipt:signed,materialVerification:signed,materialApproval:signed};
  expect(nextSignature(at(all,'Approved'))).toBeUndefined();
  const delivered=(item:object|undefined,status='Approved')=>deliveryComplete(at({...all,...(item?{delivery:{version:1,items:{0:item}}}:{})},status));
  expect([delivered(undefined),delivered({received:true}),delivered({received:false,photo:'x'}),delivered({received:true,photo:'x'},'Pending Approval')]).toEqual([false,false,false,false]);
  expect(delivered({received:true,photo:'x'})).toBe(true);
});
test('a delivery problem goes to the office and back, and a problem is never lost or finished by mistake',()=>{
  const items=[...request.data.items!,{...request.data.items![0],sku:'B',name:'Rags'}];
  const at=(first:object|undefined,second:object|undefined)=>({...request,status:'Approved',data:{...request.data,items,delivery:{version:1,items:{...(first?{0:first}:{}),...(second?{1:second}:{})}}}}) as Requisition;
  const fine={received:true,photo:'x'},missing={received:false,problem:{type:'missing',note:'Not in the box'}},broken={received:false,problem:{type:'broken',note:'Cracked'}};
  const state=(row:Requisition)=>[readyToReport(row),deliveryComplete(row),deliveryNeedsBoat(row),materialRequestStatus(row)];
  expect(state(at(missing,undefined))).toEqual([false,false,true,'Approved']);
  expect(state(at(broken,fine))).toEqual([false,false,true,'Approved']);
  expect(state(at({...broken,photo:'x'},fine))).toEqual([true,false,true,'Approved']);
  const sent={...missing,reportedAt:'2026-12-20T01:00:00Z'};
  expect(state(at(sent,fine))).toEqual([false,false,false,'Problem reported']);
  const reply={action:'close',note:'Out of stock',at:'2026-12-20T02:00:00Z',by:'a'};
  expect(state(at({...sent,reply},fine))).toEqual([false,true,true,'Approved']);
  expect(state(at({received:false,past:[{...sent,reply:{...reply,action:'resend'}}]},fine))).toEqual([false,false,true,'Approved']);
  const valid=(problem:object)=>problemValid(problem as never,5);
  expect([valid({type:'count',count:3,note:'x'}),valid({type:'missing',note:'x'})]).toEqual([true,true]);
  expect([valid({type:'count',count:5,note:'x'}),valid({type:'count',count:0,note:'x'}),valid({type:'count',note:'x'}),valid({type:'broken',note:' '}),valid({type:'other',note:'x'})].some(Boolean)).toBe(false);
});
