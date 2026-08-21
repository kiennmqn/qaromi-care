import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { apiFetch } from '../src/api/client';
import SelectModal, { type SelectOption } from '../src/components/SelectModal';
import { formatDate, formatMoney, statusLabel } from '../src/constants/format';
import { colors } from '../src/constants/theme';

type Scope = 'employee' | 'department';
type Status = 'ALL' | 'UNCOMPLETED' | 'COMPLETED' | 'CANCELLED';
type Meta = { employees: Array<{ id:number; fullName:string; departmentName:string }>; departments:Array<{id:number;name:string}> };
type TicketRow = { id:number; ticketType:string; customerName:string; customerPhone:string; productName:string; productUnit:string; serviceName:string; quantity:number; executorDepartmentName:string; status:string; revenue:number; receivedDate:string };
type Result = { stats:{total:{all:number};processing:{all:number};completed:{all:number};revenue:{all:number}}; tickets:TicketRow[] };

const today = new Date();
const initialFrom = `${today.getFullYear()}-01-01`;
const initialTo = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
const validDate = (value:string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

export default function PublicLookupScreen(){
 const [scope,setScope]=useState<Scope>('employee');
 const [status,setStatus]=useState<Status>('ALL');
 const [meta,setMeta]=useState<Meta>({employees:[],departments:[]});
 const [targetId,setTargetId]=useState<number|null>(null);
 const [fromDate,setFromDate]=useState(initialFrom);
 const [toDate,setToDate]=useState(initialTo);
 const [picker,setPicker]=useState(false);
 const [data,setData]=useState<Result|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');

 useEffect(()=>{apiFetch<Meta>('/api/public-lookup/meta').then(r=>setMeta(r)).catch(e=>setError(e.message)).finally(()=>setLoading(false))},[]);
 const options:SelectOption[]=useMemo(()=>scope==='employee'?meta.employees.map(x=>({id:x.id,label:x.fullName,subtitle:x.departmentName})):meta.departments.map(x=>({id:x.id,label:x.name})),[meta,scope]);
 const targetName=options.find(x=>x.id===targetId)?.label||'';

 useEffect(()=>{
   if(!targetId || !validDate(fromDate) || !validDate(toDate) || fromDate>toDate){setData(null);return;}
   const timer=setTimeout(async()=>{
     setLoading(true);setError('');
     try{const q=new URLSearchParams({scope,targetId:String(targetId),fromDate,toDate,status});setData(await apiFetch<Result>(`/api/public-lookup/tickets?${q}`));}
     catch(e){setError(e instanceof Error?e.message:'Không thể tra cứu');}
     finally{setLoading(false);}
   },350);
   return()=>clearTimeout(timer);
 },[scope,targetId,fromDate,toDate,status]);

 const changeScope=(next:Scope)=>{setScope(next);setTargetId(null);setData(null)};
 return <SafeAreaView style={s.safe} edges={['bottom']}>
   <View style={s.head}><Text style={s.title}>Tra cứu chung</Text><Text style={s.sub}>Kết quả tự cập nhật ngay khi thay đổi bộ lọc</Text></View>
   <ModuleTabs active="tickets" />
   <View style={s.panel}>
    <View style={s.switch}><Chip active={scope==='employee'} label="Cá nhân" onPress={()=>changeScope('employee')}/><Chip active={scope==='department'} label="Phòng ban" onPress={()=>changeScope('department')}/></View>
    <Pressable style={s.choice} onPress={()=>setPicker(true)}><Text style={targetName?s.choiceText:s.placeholder}>{targetName||`Chọn ${scope==='employee'?'nhân viên':'phòng ban'}`}</Text><Text>›</Text></Pressable>
    <View style={s.dates}><TextInput style={s.date} value={fromDate} onChangeText={setFromDate} placeholder="YYYY-MM-DD"/><TextInput style={s.date} value={toDate} onChangeText={setToDate} placeholder="YYYY-MM-DD"/></View>
    <View style={s.filters}>{([['ALL','Tất cả'],['UNCOMPLETED','Đang xử lý'],['COMPLETED','Hoàn thành'],['CANCELLED','Đã hủy']] as [Status,string][]).map(([v,l])=><Chip key={v} active={status===v} label={l} onPress={()=>setStatus(v)}/>)}</View>
   </View>
   {!!error&&<Text style={s.error}>{error}</Text>}
   {loading?<ActivityIndicator style={{marginTop:30}} color={colors.primary}/>:<FlatList keyboardShouldPersistTaps="handled" data={data?.tickets||[]} keyExtractor={x=>String(x.id)} contentContainerStyle={s.list} ListHeaderComponent={data?<View style={s.stats}><Stat label="Tổng" value={data.stats.total.all}/><Stat label="Đang xử lý" value={data.stats.processing.all}/><Stat label="Hoàn thành" value={data.stats.completed.all}/><Stat label="Doanh thu" value={formatMoney(data.stats.revenue.all)}/></View>:null} ListEmptyComponent={targetId?<Text style={s.empty}>Không có dữ liệu phù hợp.</Text>:<Text style={s.empty}>Chọn cá nhân hoặc phòng ban để xem dữ liệu.</Text>} renderItem={({item:x})=><Pressable style={s.card} onPress={()=>router.push({pathname:'/lookup-ticket-detail',params:{id:String(x.id)}})}><View style={s.cardTop}><Text style={s.id}>#{x.id} · {x.customerName}</Text><Text style={s.badge}>{statusLabel(x.status)}</Text></View><Text style={s.meta}>{formatDate(x.receivedDate)} · {x.customerPhone||'Không rõ'}</Text><Text style={s.item}>{x.ticketType==='QAROMI'?`${x.productName} · SL ${x.quantity} ${x.productUnit}`:x.serviceName}</Text><Text style={s.meta}>Thực hiện: {x.executorDepartmentName}</Text>{x.status==='COMPLETED'&&<Text style={s.money}>{formatMoney(x.revenue)}</Text>}<Text style={s.detailHint}>Chạm để xem chi tiết ›</Text></Pressable>}/>} 
   {picker&&<SelectModal visible title={scope==='employee'?'Chọn nhân viên':'Chọn phòng ban'} options={options} selectedId={targetId} onSelect={o=>{setTargetId(o.id);setPicker(false)}} onClose={()=>setPicker(false)}/>} 
 </SafeAreaView>;
}

function ModuleTabs({active}:{active:'tickets'|'transport'|'cumulative'}){return <View style={s.modules}><Pressable onPress={()=>router.replace('/public-lookup')} style={[s.module,active==='tickets'&&s.moduleActive]}><Text style={[s.moduleText,active==='tickets'&&s.activeText]}>Đơn hàng</Text></Pressable><Pressable onPress={()=>router.replace('/lookup-transport')} style={[s.module,active==='transport'&&s.moduleActive]}><Text style={[s.moduleText,active==='transport'&&s.activeText]}>Vận chuyển</Text></Pressable><Pressable onPress={()=>router.replace('/lookup-cumulative')} style={[s.module,active==='cumulative'&&s.moduleActive]}><Text style={[s.moduleText,active==='cumulative'&&s.activeText]}>Lũy kế năm</Text></Pressable></View>}
function Chip({active,label,onPress}:{active:boolean;label:string;onPress:()=>void}){return <Pressable style={[s.chip,active&&s.active]} onPress={onPress}><Text style={[s.filterText,active&&s.activeText]}>{label}</Text></Pressable>}
function Stat({label,value}:{label:string;value:string|number}){return <View style={s.stat}><Text style={s.statLabel}>{label}</Text><Text style={s.statValue}>{value}</Text></View>}

const s=StyleSheet.create({safe:{flex:1,backgroundColor:'#f3f7fb'},head:{padding:16,paddingBottom:10},title:{fontSize:27,fontWeight:'900',color:'#17233a'},sub:{color:'#6f7d91',marginTop:3},modules:{flexDirection:'row',marginHorizontal:14,marginBottom:10,backgroundColor:'#fff',borderRadius:12,padding:4},module:{flex:1,paddingVertical:10,alignItems:'center',borderRadius:9},moduleActive:{backgroundColor:colors.primary},moduleText:{fontWeight:'800',fontSize:13,color:'#66758b'},panel:{backgroundColor:'#fff',marginHorizontal:14,borderRadius:16,padding:12},switch:{flexDirection:'row',gap:8},chip:{flexGrow:1,paddingVertical:9,paddingHorizontal:8,borderRadius:10,backgroundColor:'#edf2f7',alignItems:'center'},active:{backgroundColor:colors.primary},activeText:{color:'#fff'},choice:{marginTop:10,borderWidth:1,borderColor:'#d6dee8',borderRadius:11,padding:13,flexDirection:'row',justifyContent:'space-between'},choiceText:{fontWeight:'800',color:'#17233a'},placeholder:{color:'#8995a5'},dates:{flexDirection:'row',gap:8,marginTop:10},date:{flex:1,borderWidth:1,borderColor:'#d6dee8',borderRadius:10,padding:10,color:'#17233a'},filters:{flexDirection:'row',flexWrap:'wrap',gap:7,marginTop:10},filterText:{fontWeight:'800',fontSize:12,color:'#607086'},error:{color:'#c62828',paddingHorizontal:18,paddingTop:9},list:{padding:14,paddingBottom:90},stats:{flexDirection:'row',flexWrap:'wrap',gap:8,marginBottom:10},stat:{width:'48%',backgroundColor:'#fff',borderRadius:12,padding:12},statLabel:{color:'#778499',fontSize:12},statValue:{fontWeight:'900',fontSize:18,color:'#17233a',marginTop:3},card:{backgroundColor:'#fff',borderRadius:14,padding:14,marginBottom:10},cardTop:{flexDirection:'row',justifyContent:'space-between',gap:8},id:{fontWeight:'900',color:'#17233a',flex:1},badge:{fontSize:11,fontWeight:'800',color:'#516173'},meta:{color:'#7a8799',fontSize:12,marginTop:5},item:{fontWeight:'800',color:'#14834b',marginTop:10},money:{fontWeight:'900',color:'#14834b',marginTop:8},detailHint:{color:colors.primary,fontSize:11,fontWeight:'800',marginTop:9,textAlign:'right'},empty:{textAlign:'center',color:'#7d8999',marginTop:30}});
