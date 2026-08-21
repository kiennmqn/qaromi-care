import {randomUUID} from 'node:crypto';
import {mkdir,unlink} from 'node:fs/promises';
import path from 'node:path';
import {Router} from 'express';
import type {RowDataPacket} from 'mysql2';
import multer from 'multer';
import {db} from '../config/database.js';
import {requireAuth} from '../middleware/auth.js';
import {assertTicketVisible} from '../repositories/ticket.repository.js';
import {recordTicketEvent,notifyTicketStakeholders} from '../services/ticket-activity.service.js';

const router=Router();router.use(requireAuth);
const uploadDir=path.resolve(process.env.UPLOAD_DIR||'storage/ticket-attachments');await mkdir(uploadDir,{recursive:true});
const allowed=new Set(['image/jpeg','image/png','image/webp','application/pdf']);
const upload=multer({storage:multer.diskStorage({destination:uploadDir,filename:(_req,file,cb)=>cb(null,`${randomUUID()}${path.extname(file.originalname).toLowerCase().slice(0,10)}`)}),limits:{fileSize:8*1024*1024},fileFilter:(_req,file,cb)=>cb(null,allowed.has(file.mimetype))});
const userScope=(req:any)=>({id:req.authUser.id,role:req.authUser.role,departmentId:req.authUser.departmentId,employeeId:req.authUser.employeeId});

router.get('/config',async(_req,res)=>{const [rows]=await db.execute<RowDataPacket[]>("SELECT setting_value FROM system_settings WHERE setting_key='ticket_completion_photo_required' LIMIT 1");res.json({success:true,completionPhotoRequired:String(rows[0]?.setting_value||'0')==='1',maxFileSizeMb:8});});

router.get('/ticket/:ticketId',async(req,res)=>{
  const ticketId=Number(req.params.ticketId);await assertTicketVisible(ticketId,userScope(req));
  const [rows]=await db.execute<RowDataPacket[]>(`SELECT a.id,a.ticket_id,a.original_name,a.mime_type,a.file_size,a.caption,a.created_at,u.full_name uploader_name FROM ticket_attachments a LEFT JOIN users u ON u.id=a.uploaded_by_user_id WHERE a.ticket_id=? ORDER BY a.id DESC`,[ticketId]);
  res.json({success:true,attachments:rows.map(r=>({id:Number(r.id),ticketId:Number(r.ticket_id),originalName:r.original_name,mimeType:r.mime_type,fileSize:Number(r.file_size),caption:r.caption||'',createdAt:r.created_at,uploaderName:r.uploader_name||'',url:`/api/ticket-assets/file/${r.id}`}))});
});
router.get('/file/:id',async(req,res)=>{
  const [rows]=await db.execute<RowDataPacket[]>('SELECT * FROM ticket_attachments WHERE id=? LIMIT 1',[Number(req.params.id)]);const row=rows[0];if(!row)return res.sendStatus(404);
  await assertTicketVisible(Number(row.ticket_id),userScope(req));res.type(String(row.mime_type));res.sendFile(path.join(uploadDir,String(row.stored_name)));
});
router.delete('/file/:id',async(req,res)=>{
  try{
    const attachmentId=Number(req.params.id);
    if(!Number.isInteger(attachmentId)||attachmentId<=0)return res.status(400).json({success:false,message:'ID ảnh/chứng từ không hợp lệ'});
    const [rows]=await db.execute<RowDataPacket[]>('SELECT * FROM ticket_attachments WHERE id=? LIMIT 1',[attachmentId]);const row=rows[0];
    if(!row)return res.status(404).json({success:false,message:'Không tìm thấy ảnh hoặc chứng từ'});
    const ticketId=Number(row.ticket_id);await assertTicketVisible(ticketId,userScope(req));
    await db.execute('DELETE FROM ticket_attachments WHERE id=?',[attachmentId]);
    try{await unlink(path.join(uploadDir,path.basename(String(row.stored_name))))}catch(error:any){if(error?.code!=='ENOENT')console.error('Không thể xóa file đính kèm:',error)}
    await recordTicketEvent(ticketId,{id:req.authUser!.id,fullName:req.authUser!.fullName},'ATTACHMENT_DELETED',{attachmentId,name:row.original_name},null,`Đã xóa ảnh/chứng từ ${row.original_name}`);
    await notifyTicketStakeholders(ticketId,req.authUser!.id,'ATTACHMENT_DELETED',`Ticket #${ticketId} đã xóa ảnh/chứng từ`,`${req.authUser!.fullName} đã xóa ${row.original_name}`);
    return res.json({success:true,message:'Đã xóa ảnh/chứng từ'});
  }catch(error){
    if(error instanceof Error&&error.message==='TICKET_FORBIDDEN')return res.status(403).json({success:false,message:'Bạn không có quyền xóa ảnh/chứng từ của Ticket này'});
    if(error instanceof Error&&error.message==='TICKET_NOT_FOUND')return res.status(404).json({success:false,message:'Không tìm thấy Ticket'});
    console.error('Lỗi xóa ảnh/chứng từ:',error);return res.status(500).json({success:false,message:'Không thể xóa ảnh/chứng từ'});
  }
});
router.post('/ticket/:ticketId',upload.single('file'),async(req,res)=>{
  const ticketId=Number(req.params.ticketId);await assertTicketVisible(ticketId,userScope(req));if(!req.file)return res.status(400).json({success:false,message:'Chỉ chấp nhận JPG, PNG, WEBP hoặc PDF tối đa 8 MB'});
  const caption=String(req.body.caption||'').trim().slice(0,500);const [result]:any=await db.execute(`INSERT INTO ticket_attachments(ticket_id,uploaded_by_user_id,original_name,stored_name,mime_type,file_size,caption) VALUES(?,?,?,?,?,?,?)`,[ticketId,req.authUser!.id,req.file.originalname,req.file.filename,req.file.mimetype,req.file.size,caption||null]);
  await recordTicketEvent(ticketId,{id:req.authUser!.id,fullName:req.authUser!.fullName},'ATTACHMENT_ADDED',null,{attachmentId:Number(result.insertId),name:req.file.originalname},caption);
  await notifyTicketStakeholders(ticketId,req.authUser!.id,'ATTACHMENT_ADDED',`Ticket #${ticketId} có ảnh/chứng từ mới`,`${req.authUser!.fullName} vừa tải lên ${req.file.originalname}`);
  res.json({success:true,id:Number(result.insertId),message:'Đã tải tệp lên'});
});

export default router;
