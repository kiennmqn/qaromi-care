import {Router} from 'express';
import type {RowDataPacket} from 'mysql2';
import {db} from '../config/database.js';
import {requireAuth} from '../middleware/auth.js';
import {classifyOverdue} from '../domain/ticket-policy.js';
import {assertTicketVisible} from '../repositories/ticket.repository.js';

const router=Router();router.use(requireAuth);
const scope=(req:any)=>({id:req.authUser.id,role:req.authUser.role,departmentId:req.authUser.departmentId,employeeId:req.authUser.employeeId});
const parseJson=(value:unknown)=>{if(value===null||value===undefined||value==='')return null;try{return JSON.parse(String(value))}catch{return value}};
router.get('/tickets/:id/timeline',async(req,res)=>{
  const id=Number(req.params.id);await assertTicketVisible(id,scope(req));
  const [rows]=await db.execute<RowDataPacket[]>(`SELECT id,actor_user_id,actor_name,event_type,old_value,new_value,details,created_at FROM ticket_events WHERE ticket_id=? ORDER BY id DESC`,[id]);
  res.json({success:true,events:rows.map(r=>({id:Number(r.id),actorUserId:r.actor_user_id?Number(r.actor_user_id):null,actorName:r.actor_name,eventType:r.event_type,oldValue:parseJson(r.old_value),newValue:parseJson(r.new_value),details:r.details||'',createdAt:r.created_at}))});
});
router.get('/overdue',async(req,res)=>{
  const user=req.authUser!;const where:string[]=[`t.status NOT IN ('COMPLETED','CANCELLED')`];const params:any[]=[];
  if(user.role===3){where.push('t.executor_dept_id=?');params.push(user.departmentId||0)}else if(user.role===4){where.push('(t.referrer_emp_id=? OR td.deliverer_emp_id=?)');params.push(user.employeeId||0,user.employeeId||0)}
  const [settings]=await db.query<RowDataPacket[]>(`SELECT setting_key,setting_value FROM system_settings WHERE setting_key IN ('ticket_contact_overdue_hours','delivery_overdue_hours','settlement_overdue_hours')`);const limits=Object.fromEntries(settings.map(r=>[String(r.setting_key),Number(r.setting_value)||24]));
  const [rows]=await db.execute<RowDataPacket[]>(`SELECT t.id,t.customer_name,t.status,t.received_date,ex.name executor_name,td.delivery_status,td.handed_over_at,td.delivered_at FROM tickets t LEFT JOIN departments ex ON ex.id=t.executor_dept_id LEFT JOIN ticket_deliveries td ON td.ticket_id=t.id WHERE ${where.join(' AND ')} ORDER BY t.id DESC LIMIT 1000`,params);
  const now=new Date();const alerts=rows.map(r=>{const threshold=r.delivery_status==='HANDED_OVER'?limits.delivery_overdue_hours:r.delivery_status==='DELIVERED'?limits.settlement_overdue_hours:limits.ticket_contact_overdue_hours;const kind=classifyOverdue({ticketStatus:String(r.status),receivedAt:new Date(r.received_date),deliveryStatus:r.delivery_status?String(r.delivery_status):null,handedOverAt:r.handed_over_at?new Date(r.handed_over_at):null,deliveredAt:r.delivered_at?new Date(r.delivered_at):null},now,threshold);return kind?{ticketId:Number(r.id),customerName:r.customer_name,executorName:r.executor_name||'',kind}:null}).filter(Boolean);
  res.json({success:true,total:alerts.length,alerts});
});
export default router;
