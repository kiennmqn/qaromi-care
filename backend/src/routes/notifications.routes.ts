import {Router} from 'express';
import type {RowDataPacket} from 'mysql2';
import {db} from '../config/database.js';
import {requireAuth} from '../middleware/auth.js';

const router=Router();
router.use(requireAuth);

router.get('/',async(req,res)=>{
  const page=Math.max(1,Number(req.query.page)||1);const pageSize=Math.min(100,Math.max(10,Number(req.query.pageSize)||30));const offset=(page-1)*pageSize;
  const [count]=await db.execute<RowDataPacket[]>('SELECT COUNT(*) total,SUM(CASE WHEN read_at IS NULL THEN 1 ELSE 0 END) unread FROM notifications WHERE user_id=?',[req.authUser!.id]);
  const [rows]=await db.execute<RowDataPacket[]>(`SELECT id,ticket_id,notification_type,title,body,read_at,created_at FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT ${offset+pageSize}`,[req.authUser!.id]);
  const sliced=rows.slice(offset);
  res.json({success:true,total:Number(count[0]?.total||0),unread:Number(count[0]?.unread||0),page,pageSize,notifications:sliced.map(r=>({id:Number(r.id),ticketId:r.ticket_id?Number(r.ticket_id):null,type:r.notification_type,title:r.title,body:r.body,readAt:r.read_at||null,createdAt:r.created_at}))});
});

router.post('/read-all',async(req,res)=>{await db.execute('UPDATE notifications SET read_at=COALESCE(read_at,NOW()) WHERE user_id=?',[req.authUser!.id]);res.json({success:true});});
router.post('/:id/read',async(req,res)=>{await db.execute('UPDATE notifications SET read_at=COALESCE(read_at,NOW()) WHERE id=? AND user_id=?',[Number(req.params.id),req.authUser!.id]);res.json({success:true});});
router.post('/push-token',async(req,res)=>{
  const token=String(req.body.expoPushToken||'').trim();if(!/^ExponentPushToken\[.+]$|^ExpoPushToken\[.+]$/.test(token))return res.status(400).json({success:false,message:'Expo push token không hợp lệ'});
  const deviceName=String(req.body.deviceName||'').slice(0,150);const platform=String(req.body.platform||'').slice(0,20);
  const [updated]:any=await db.execute('UPDATE mobile_push_tokens SET user_id=?,device_name=?,platform=?,active=1,last_seen_at=NOW() WHERE expo_push_token=?',[req.authUser!.id,deviceName,platform,token]);
  if(!Number(updated.affectedRows||updated.rowsAffected?.[0]||0))await db.execute('INSERT INTO mobile_push_tokens(user_id,expo_push_token,device_name,platform,active,last_seen_at) VALUES(?,?,?,?,1,NOW())',[req.authUser!.id,token,deviceName,platform]);
  res.json({success:true});
});
router.delete('/push-token',async(req,res)=>{await db.execute('UPDATE mobile_push_tokens SET active=0 WHERE expo_push_token=? AND user_id=?',[String(req.body.expoPushToken||''),req.authUser!.id]);res.json({success:true});});

export default router;
