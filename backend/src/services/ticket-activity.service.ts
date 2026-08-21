import type { RowDataPacket } from 'mysql2';
import { db } from '../config/database.js';
import { ticketStakeholderUserIds } from '../repositories/ticket.repository.js';

type Actor={id:number;fullName:string};

export async function recordTicketEvent(ticketId:number,actor:Actor,eventType:string,oldValue:unknown,newValue:unknown,details=''){
  await db.execute(`INSERT INTO ticket_events(ticket_id,actor_user_id,actor_name,event_type,old_value,new_value,details)
                    VALUES(?,?,?,?,?,?,?)`,[ticketId,actor.id,actor.fullName,eventType,oldValue==null?null:JSON.stringify(oldValue),newValue==null?null:JSON.stringify(newValue),details||null]);
}

async function sendExpoPush(userIds:number[],title:string,body:string,ticketId:number|null){
  if(!userIds.length)return;
  const placeholders=userIds.map(()=>'?').join(',');
  const [rows]=await db.execute<RowDataPacket[]>(`SELECT expo_push_token FROM mobile_push_tokens WHERE active=1 AND user_id IN (${placeholders})`,userIds);
  const messages=rows.map(r=>({to:String(r.expo_push_token),sound:'default',title,body,data:{ticketId}}));
  if(!messages.length)return;
  try{
    const headers:Record<string,string>={'Content-Type':'application/json'};
    if(process.env.EXPO_ACCESS_TOKEN)headers.Authorization=`Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
    await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',headers,body:JSON.stringify(messages)});
  }catch(error){console.error('EXPO PUSH ERROR:',error);}
}

export async function notifyUsers(userIds:number[],ticketId:number|null,type:string,title:string,body:string){
  const unique=[...new Set(userIds.filter(Boolean))];
  for(const userId of unique)await db.execute(`INSERT INTO notifications(user_id,ticket_id,notification_type,title,body) VALUES(?,?,?,?,?)`,[userId,ticketId,type,title,body]);
  void sendExpoPush(unique,title,body,ticketId);
}

export async function notifyTicketStakeholders(ticketId:number,excludeUserId:number,type:string,title:string,body:string){
  const ids=(await ticketStakeholderUserIds(ticketId)).filter(id=>id!==excludeUserId);
  await notifyUsers(ids,ticketId,type,title,body);
}
