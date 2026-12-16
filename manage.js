import { supabase } from "./supabase-client.js";
const $ = id => document.getElementById(id);
const element = (tag,value) => {const e=document.createElement(tag);e.textContent=String(value??"");return e;};
const busy = (form,on) => {const b=form.querySelector("button");if(b)b.disabled=on;};
const msg = (id,value) => {$(id).textContent=value;};
let venues=[],courses=[];
async function requireStaff(){
 const {data:{user},error}=await supabase.auth.getUser();
 if(error||!user){$("gate").textContent="ログインが必要です。マイページからログインしてください。";return false;}
 const {data,error:roleError}=await supabase.from("staff_users").select("role").eq("user_id",user.id).maybeSingle();
 if(roleError||!data){$("gate").textContent="運営者権限がありません。一般会員は利用できません。";return false;}
 $("gate").classList.add("ops-hidden");$("dashboard").classList.remove("ops-hidden");return true;
}
function optList(select,rows,label){
 select.replaceChildren();select.add(new Option("選択してください",""));
 rows.forEach(row=>select.add(new Option(label(row),row.id)));
}
async function catalogs(){
 const [v,c]=await Promise.all([
  supabase.from("restaurants").select("id,name,address,is_active").order("name"),
  supabase.from("restaurant_courses").select("id,restaurant_id,course_name,price_yen").order("course_name")
 ]);
 if(v.error||c.error)throw v.error||c.error;
 venues=v.data||[];courses=c.data||[];
 optList($("venues"),venues,row=>row.name+" — "+row.address);
 optList($("courses"),courses,row=>row.course_name+"（"+row.price_yen.toLocaleString("ja-JP")+"円）");
}
function formValues(form){return Object.fromEntries(new FormData(form).entries());}
async function submit(formId,table,build,messageId){
 const form=$(formId);const button=form.querySelector("button");
 busy(form,true);msg(messageId,"保存しています…");
 try{
 const values=build(formValues(form));const {error}=await supabase.from(table).insert(values);
 if(error)throw error;
 form.reset();msg(messageId,"保存できました。");await catalogs();await refreshEvents();
 }catch(err){msg(messageId,err?.message||"保存に失敗しました。");}finally{button.disabled=false;}
}
$("venueForm").addEventListener("submit",e=>{e.preventDefault();submit("venueForm","restaurants",v=>({name:v.name.trim(),address:v.address.trim(),is_active:true}),"venueMsg");});
$("courseForm").addEventListener("submit",e=>{e.preventDefault();submit("courseForm","restaurant_courses",v=>({restaurant_id:v.restaurant_id,course_name:v.course_name.trim(),price_yen:Number(v.price_yen)}),"courseMsg");});
$("eventForm").addEventListener("submit",e=>{
 e.preventDefault();
 const v=formValues(e.currentTarget);
 if(new Date(v.recruitment_deadline)>=new Date(v.starts_at)||new Date(v.recruitment_deadline)<=new Date()){
   msg("eventMsg","募集締切は未来かつ開催日時より前に設定してください。");return;
 }
 submit("eventForm","events",d=>({restaurant_course_id:d.restaurant_course_id,starts_at:new Date(d.starts_at).toISOString(),
 recruitment_deadline:new Date(d.recruitment_deadline).toISOString(),male_age_bracket:d.male_age_bracket.trim(),
 female_age_bracket:d.female_age_bracket.trim(),status:"draft"}),"eventMsg");
});
function table(headers,rows){const root=document.createElement("table");root.className="ops-table";
 const thead=document.createElement("thead"),head=document.createElement("tr");
 headers.forEach(h=>head.append(element("th",h)));thead.append(head);root.append(thead);
 const body=document.createElement("tbody");rows.forEach(row=>{const tr=document.createElement("tr");
 row.forEach(cell=>{const td=document.createElement("td");if(typeof cell==="string")td.textContent=cell;else if(cell)td.append(cell);tr.append(td);});body.append(tr);});
 root.append(body);return root;}
const dt=iso=>iso?new Intl.DateTimeFormat("ja-JP",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Tokyo"}).format(new Date(iso)):"—";
async function refreshEvents(){
 const root=$("eventList");root.textContent="読み込み中…";
 const {data,error}=await supabase.from("events")
 .select("id,starts_at,recruitment_deadline,status,male_age_bracket,female_age_bracket,restaurant_courses(course_name,restaurants(name))")
 .order("starts_at",{ascending:false}).limit(100);
 if(error){root.textContent="イベント取得に失敗しました: "+error.message;return;}
 if(!data?.length){root.textContent="イベントはまだありません。";return;}
 const rows=data.map(event=>{
 const select=document.createElement("select");
 for(const status of ["draft","recruiting","closed","canceled"])select.add(new Option(({draft:"下書き",recruiting:"募集中",closed:"募集終了",canceled:"中止"})[status],status));
 select.value=event.status||"draft";
 const save=element("button","保存");save.className="small-btn";save.type="button";
 save.addEventListener("click",async()=>{
  save.disabled=true;
  try{
   const {error}=await supabase.from("events").update({status:select.value}).eq("id",event.id);
   if(error)throw error;await refreshEvents();
  }catch(err){alert("変更失敗: "+err.message);save.disabled=false;}
 });
 return [event.restaurant_courses?.restaurants?.name||"会場未設定",event.restaurant_courses?.course_name||"コース未設定",dt(event.starts_at),dt(event.recruitment_deadline),select,save];
 });
 root.replaceChildren(table(["会場","コース","開催","締切","状態","変更"],rows));
}
async function refreshBookings(){
 const root=$("bookingList");root.textContent="読み込み中…";
 const {data,error}=await supabase.from("bookings").select("id,user_id,group_id,event_id,status,applied_at").order("applied_at",{ascending:false}).limit(100);
 if(error){root.textContent="リクエスト取得に失敗しました: "+error.message;return;}
 if(!data?.length){root.textContent="参加リクエストはまだありません。";return;}
 const rows=data.map(booking=>{
 const select=document.createElement("select");
 for(const status of ["requested","reviewing","declined"])select.add(new Option(({requested:"受付済み",reviewing:"確認中",declined:"お断り"})[status],status));
 if(!["requested","reviewing","declined"].includes(booking.status))select.add(new Option("その他: "+booking.status,booking.status));
 select.value=booking.status;
 const btn=element("button","更新");btn.className="small-btn";btn.type="button";
 btn.addEventListener("click",async()=>{
  if(!["requested","reviewing","declined"].includes(select.value))return;
  btn.disabled=true;
  try{const {error}=await supabase.from("bookings").update({status:select.value}).eq("id",booking.id);
   if(error)throw error;await refreshBookings();
  }catch(err){alert("更新できません: "+err.message);btn.disabled=false;}
 });
 return [booking.id.slice(0,8),booking.group_id?.slice(0,8)||"—",dt(booking.applied_at),select,btn];
 });
 root.replaceChildren(table(["申込番号","グループ","申込日時","審査状態","変更"],rows));
}
async function refreshAudit(){
 const root=$("auditList");root.textContent="履歴を取得しています…";
 const {data,error}=await supabase.from("admin_audit_log")
   .select("created_at,action,entity_type,entity_id,details")
   .order("created_at",{ascending:false}).limit(50);
 if(error){root.textContent="履歴の取得に失敗しました。";return;}
 if(!data?.length){root.textContent="運営操作の履歴はまだありません。";return;}
 const rows=data.map(item=>[
  dt(item.created_at),
  item.entity_type==="events"?"イベント":item.entity_type==="bookings"?"申し込み":item.entity_type,
  item.entity_id?.slice(0,8)||"—",
  (item.details?.before??"—")+" → "+(item.details?.after??"—")
 ]);
 root.replaceChildren(table(["日時","対象","識別子","変更内容"],rows));
}
$("reload").addEventListener("click",()=>Promise.all([refreshEvents(),refreshBookings(),refreshAudit()]));
(async()=>{if(!await requireStaff())return;await catalogs();await Promise.all([refreshEvents(),refreshBookings(),refreshAudit()]);})().catch(err=>{$("gate").textContent="読み込みに失敗しました: "+err.message;});
