import type { RowDataPacket } from 'mysql2';
import { db } from '../config/database.js';
import { canViewTicket, type AuthScope, type TicketScope } from '../domain/ticket-policy.js';

export async function findTicketScope(id:number){
  const [rows]=await db.execute<RowDataPacket[]>('SELECT t.id,t.referrer_emp_id,t.executor_dept_id,t.status,td.deliverer_emp_id FROM tickets t LEFT JOIN ticket_deliveries td ON td.ticket_id=t.id WHERE t.id=? LIMIT 1',[id]);
  return rows[0]||null;
}

export async function assertTicketVisible(id:number,user:AuthScope){
  const ticket=await findTicketScope(id);
  if(!ticket)throw new Error('TICKET_NOT_FOUND');
  if(!canViewTicket(user,ticket as TicketScope))throw new Error('TICKET_FORBIDDEN');
  return ticket;
}

export async function ticketStakeholderUserIds(ticketId:number){
  const [rows]=await db.execute<RowDataPacket[]>(`
    SELECT DISTINCT u.id FROM users u INNER JOIN tickets t ON t.id=?
    LEFT JOIN ticket_deliveries td ON td.ticket_id=t.id
    WHERE u.status=1 AND (
      u.role IN (1,2) OR
      (u.role=3 AND u.department_id=t.executor_dept_id) OR
      (u.role=4 AND (u.employee_id=t.referrer_emp_id OR u.employee_id=td.deliverer_emp_id))
    )`,[ticketId]);
  return rows.map(r=>Number(r.id));
}
