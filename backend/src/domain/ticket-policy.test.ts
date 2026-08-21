import test from 'node:test';
import assert from 'node:assert/strict';
import {canApproveCancellation,canCompleteWithAttachments,canOperateTicket,canViewTicket,classifyOverdue,validateDeliveryTransition} from './ticket-policy.js';

const ticket={referrer_emp_id:8,executor_dept_id:3,deliverer_emp_id:9};
test('phân quyền xem ticket',()=>{
  assert.equal(canViewTicket({id:1,role:1,departmentId:null,employeeId:null},ticket),true);
  assert.equal(canViewTicket({id:2,role:3,departmentId:3,employeeId:null},ticket),true);
  assert.equal(canViewTicket({id:3,role:3,departmentId:4,employeeId:null},ticket),false);
  assert.equal(canViewTicket({id:4,role:4,departmentId:3,employeeId:8},ticket),true);
  assert.equal(canViewTicket({id:5,role:4,departmentId:4,employeeId:9},ticket),true);
  assert.equal(canViewTicket({id:6,role:4,departmentId:3,employeeId:10},ticket),false);
  assert.equal(canOperateTicket({id:4,role:4,departmentId:3,employeeId:8},ticket),false);
  assert.equal(canOperateTicket({id:2,role:2,departmentId:null,employeeId:null},ticket),true);
  assert.equal(canOperateTicket({id:3,role:3,departmentId:3,employeeId:null},ticket),true);
  assert.equal(canOperateTicket({id:7,role:3,departmentId:4,employeeId:null},ticket),false);
  assert.equal(canApproveCancellation({id:1,role:1,departmentId:null,employeeId:null}),true);
  assert.equal(canApproveCancellation({id:2,role:2,departmentId:null,employeeId:null}),true);
  assert.equal(canApproveCancellation({id:2,role:3,departmentId:3,employeeId:null}),false);
});
test('thứ tự giao vận',()=>{assert.equal(validateDeliveryTransition('PENDING','HANDED_OVER'),true);assert.equal(validateDeliveryTransition('PENDING','DELIVERED'),false);assert.equal(validateDeliveryTransition('HANDED_OVER','DELIVERED'),true);assert.equal(validateDeliveryTransition('DELIVERED','SETTLED'),true);assert.equal(validateDeliveryTransition('SETTLED','DELIVERED'),false);});
test('phát hiện quá hạn',()=>{const now=new Date('2026-08-22T12:00:00Z');assert.equal(classifyOverdue({ticketStatus:'CHUA_LIEN_LAC',receivedAt:new Date('2026-08-20T10:00:00Z')},now,24),'CONTACT_OVERDUE');assert.equal(classifyOverdue({ticketStatus:'CHUA_LIEN_LAC',receivedAt:new Date('2026-08-22T10:00:00Z'),deliveryStatus:'HANDED_OVER',handedOverAt:new Date('2026-08-20T10:00:00Z')},now,24),'DELIVERY_OVERDUE');assert.equal(classifyOverdue({ticketStatus:'CHUA_LIEN_LAC',receivedAt:new Date('2026-08-22T10:00:00Z'),deliveryStatus:'DELIVERED',deliveredAt:new Date('2026-08-20T10:00:00Z')},now,24),'SETTLEMENT_OVERDUE');});
test('cấu hình ảnh hoàn thành',()=>{assert.equal(canCompleteWithAttachments(false,0),true);assert.equal(canCompleteWithAttachments(true,0),false);assert.equal(canCompleteWithAttachments(true,1),true);});
