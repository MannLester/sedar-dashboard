import {test,expect} from '@playwright/test';
import {statusTone} from '../src/lib/status-tone';
test('shared status tones preserve workflow and maritime attention semantics',()=>{
 for(const status of ['Valid','Completed','Onboard','Enough'])expect(statusTone(status)).toBe('success');
 for(const status of ['Received','Approved','Scheduled'])expect(statusTone(status)).toBe('active');
 for(const status of ['Submitted','Expiring soon','Needs review','Out of stock','Low stock'])expect(statusTone(status)).toBe('warning');
 for(const status of ['Expired','Overdue','Out of service'])expect(statusTone(status)).toBe('critical');
 for(const status of ['Draft','Not recorded','No expiry','Unrecognized'])expect(statusTone(status)).toBe('neutral');
 expect(statusTone(' received ')).toBe('active');
});
