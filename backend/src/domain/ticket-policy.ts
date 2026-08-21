export type AuthScope = { id:number; role:number; departmentId:number|null; employeeId:number|null };
export type TicketScope = { referrer_emp_id:unknown; executor_dept_id:unknown; deliverer_emp_id?:unknown };

export function canViewTicket(user:AuthScope,ticket:TicketScope){
  if(user.role===1||user.role===2)return true;
  if(user.role===3)return Boolean(user.departmentId)&&Number(ticket.executor_dept_id)===user.departmentId;
  if(user.role===4)return Boolean(user.employeeId)&&(Number(ticket.referrer_emp_id)===user.employeeId||Number(ticket.deliverer_emp_id)===user.employeeId);
  return false;
}

export function canOperateTicket(user:AuthScope,ticket:TicketScope){
  return user.role<=2||(user.role===3&&Boolean(user.departmentId)&&Number(ticket.executor_dept_id)===user.departmentId);
}

export function canApproveCancellation(user:AuthScope){return user.role===1||user.role===2;}
export function canCompleteWithAttachments(required:boolean,attachmentCount:number){return !required||attachmentCount>0;}

export function validateDeliveryTransition(from:string,to:string){
  const allowed:Record<string,string[]>={PENDING:['HANDED_OVER'],HANDED_OVER:['DELIVERED'],DELIVERED:['SETTLED'],SETTLED:[]};
  return Boolean(allowed[from]?.includes(to));
}

export function classifyOverdue(input:{ticketStatus:string;receivedAt:Date;deliveryStatus?:string|null;handedOverAt?:Date|null;deliveredAt?:Date|null},now:Date,thresholdHours=24){
  const age=(date:Date|null|undefined)=>(now.getTime()-date!.getTime())/3600000;
  if(input.deliveryStatus==='HANDED_OVER'&&input.handedOverAt&&age(input.handedOverAt)>=thresholdHours)return 'DELIVERY_OVERDUE';
  if(input.deliveryStatus==='DELIVERED'&&input.deliveredAt&&age(input.deliveredAt)>=thresholdHours)return 'SETTLEMENT_OVERDUE';
  if(input.ticketStatus==='CHUA_LIEN_LAC'&&age(input.receivedAt)>=thresholdHours)return 'CONTACT_OVERDUE';
  return null;
}
