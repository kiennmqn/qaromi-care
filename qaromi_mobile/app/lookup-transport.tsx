import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiFetch } from '../src/api/client';
import SelectModal, { type SelectOption } from '../src/components/SelectModal';
import { formatMoney } from '../src/constants/format';
import { colors } from '../src/constants/theme';

type Meta={departments:Array<{id:number;name:string}>};
type Employee={employeeId:number;fullName:string;departmentName:string;productCount:number;totalFee:number};
type Department={departmentId:number;departmentName:string;employeeCount:number;productCount:number;totalFee:number};
type Result={employees:Employee[];departments:Department[];totals:{employeeCount:number;employeeProductCount:number;employeeTotalFee:number;departmentProductCount:number;departmentTotalFee:number}};
const now=new Date(), y=now.getFullYear(), m=now.getMonth()+1, last=new Date(y,m,0).getDate();
const initialFrom=`${y}-${String(m).padStart(2,'0')}-01`, initialTo=`${y}-${String(m).padStart(2,'0')}-${String(last).padStart(2,'0')}`;
const valid=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v);

export default function LookupTransport(){
 const [meta,setMeta]=useState<Meta>({departments:[]}),[departmentId,setDepartmentId]=useState<number|null>(null),[picker,setPicker]=useState(false);
 const [fromDate,setFromDate]=useState(initialFrom),[toDate,setToDate]=useState(initialTo),[data,setData]=useState<Result|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{apiFetch<Meta>('/api/public-lookup/meta').then(setMeta).catch(e=>setError(e.message))},[]);
 const options:SelectOption[]=useMemo(()=>[{id:0,label:'Tất cả phòng ban'},...meta.departments.map(x=>({id:x.id,label:x.name}))],[meta]);
 const departmentName=options.find(x=>x.id===(departmentId||0))?.label||'Tất cả phòng ban';
 useEffect(()=>{if(!valid(fromDate)||!valid(toDate)||fromDate>toDate)return;const timer=setTimeout(async()=>{setLoading(true);setError('');try{const q=new URLSearchParams({fromDate,toDate});if(departmentId)q.set('departmentId',String(departmentId));setData(await apiFetch<Result>(`/api/public-lookup/transport?${q}`))}catch(e){setError(e instanceof Error?e.message:'Không tải được dữ liệu')}finally{setLoading(false)}},350);return()=>clearTimeout(timer)},[fromDate,toDate,departmentId]);
 return <SafeAreaView style={s.safe} edges={['bottom']}><View style={s.head}><Text style={s.title}>Tra cứu vận chuyển</Text><Text style={s.sub}>Tự cập nhật theo ngày và phòng ban</Text></View><Tabs/>
 <View style={s.panel}><Pressable style={s.choice} onPress={()=>setPicker(true)}><Text style={s.choiceText}>{departmentName}</Text><Text>›</Text></Pressable><View style={s.dates}><TextInput style={s.date} value={fromDate} onChangeText={setFromDate}/><TextInput style={s.date} value={toDate} onChangeText={setToDate}/></View></View>
 {!!error&&<Text style={s.error}>{error}</Text>}{loading?<ActivityIndicator style={{marginTop:30}} color={colors.primary}/>:<FlatList data={data?.employees||[]} keyExtractor={x=>String(x.employeeId)} contentContainerStyle={s.list} ListHeaderComponent={data?<><View style={s.stats}><Stat label="Người giao" value={data.totals.employeeCount}/><Stat label="Sản phẩm" value={data.totals.employeeProductCount}/><Stat label="Tổng cước" value={formatMoney(data.totals.employeeTotalFee)}/><Stat label="Cước phòng ban" value={formatMoney(data.totals.departmentTotalFee)}/></View><Text style={s.section}>Chi tiết người giao</Text></>:null} ListEmptyComponent={<Text style={s.empty}>Không có phát sinh vận chuyển trong kỳ.</Text>} renderItem={({item:x})=><View style={s.card}><View><Text style={s.name}>{x.fullName}</Text><Text style={s.meta}>{x.departmentName} · {x.productCount} sản phẩm</Text></View><Text style={s.money}>{formatMoney(x.totalFee)}</Text></View>}/>} 
 {picker&&<SelectModal visible title="Chọn phòng ban" options={options} selectedId={departmentId||0} onSelect={o=>{setDepartmentId(o.id===0?null:o.id);setPicker(false)}} onClose={()=>setPicker(false)}/>}</SafeAreaView>;
}
function Tabs(){return <View style={s.tabs}><Pressable style={s.tab} onPress={()=>router.replace('/public-lookup')}><Text style={s.tabText}>Đơn hàng</Text></Pressable><View style={[s.tab,s.active]}><Text style={s.activeText}>Vận chuyển</Text></View><Pressable style={s.tab} onPress={()=>router.replace('/lookup-cumulative')}><Text style={s.tabText}>Lũy kế năm</Text></Pressable></View>}
function Stat({label,value}:{label:string;value:string|number}){return <View style={s.stat}><Text style={s.statLabel}>{label}</Text><Text style={s.statValue}>{value}</Text></View>}
const s=StyleSheet.create({safe:{flex:1,backgroundColor:'#f3f7fb'},head:{padding:16,paddingBottom:10},title:{fontSize:27,fontWeight:'900',color:'#17233a'},sub:{color:'#6f7d91',marginTop:3},tabs:{flexDirection:'row',marginHorizontal:14,marginBottom:10,backgroundColor:'#fff',borderRadius:12,padding:4},tab:{flex:1,paddingVertical:10,alignItems:'center',borderRadius:9},active:{backgroundColor:colors.primary},tabText:{fontWeight:'800',fontSize:13,color:'#66758b'},activeText:{fontWeight:'800',fontSize:13,color:'#fff'},panel:{marginHorizontal:14,backgroundColor:'#fff',padding:12,borderRadius:14},choice:{borderWidth:1,borderColor:'#d6dee8',borderRadius:11,padding:13,flexDirection:'row',justifyContent:'space-between'},choiceText:{fontWeight:'800',color:'#17233a'},dates:{flexDirection:'row',gap:8,marginTop:10},date:{flex:1,borderWidth:1,borderColor:'#d6dee8',borderRadius:10,padding:10,color:'#17233a'},error:{color:'#c62828',padding:16},list:{padding:14,paddingBottom:90},stats:{flexDirection:'row',flexWrap:'wrap',gap:8},stat:{width:'48%',backgroundColor:'#fff',borderRadius:12,padding:12},statLabel:{fontSize:12,color:'#778499'},statValue:{fontWeight:'900',fontSize:17,color:'#17233a',marginTop:4},section:{fontWeight:'900',fontSize:18,color:'#17233a',marginVertical:14},card:{backgroundColor:'#fff',borderRadius:13,padding:14,marginBottom:9,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},name:{fontWeight:'900',color:'#17233a'},meta:{color:'#778499',fontSize:12,marginTop:4},money:{fontWeight:'900',color:'#14834b'},empty:{textAlign:'center',color:'#7d8999',marginTop:30}});
