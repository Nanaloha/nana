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
   if(select.value==="recruiting"){
     const ok=window.confirm("このイベントを一般会員に公開します。実在する店舗との開催合意・料金・募集条件・キャンセル規約の確認が必要です。公開しますか？");
     if(!ok){save.disabled=false;return;}
   }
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
async function refreshCancellationInquiries(){
 const root=$("cancellationInquiries");root.textContent="相談を読み込み中…";
 const {data,error}=await supabase.from("booking_cancellation_inquiries")
  .select("id,booking_id,status,created_at").order("created_at",{ascending:false}).limit(100);
 if(error){root.textContent="取得できません："+error.message;return;}
 if(!data?.length){root.textContent="キャンセル相談はまだありません。";return;}
 const rows=data.map(x=>{
  const select=document.createElement("select");
  for(const [value,label] of [["requested","受付済み"],["reviewing","確認中"],["resolved","対応済み"]])
   select.add(new Option(label,value));
  select.value=x.status;
  const button=element("button","更新");button.className="small-btn";button.type="button";
  button.addEventListener("click",async()=>{
   button.disabled=true;
   try{
    const {error:saveError}=await supabase.from("booking_cancellation_inquiries")
      .update({status:select.value}).eq("id",x.id);
    if(saveError)throw saveError;
    await refreshCancellationInquiries();
   }catch(err){window.alert("更新できません："+err.message);button.disabled=false;}
  });
  return [x.booking_id.slice(0,8),dt(x.created_at),select,button];
 });
 root.replaceChildren(table(["申込番号","相談日時","対応状態","操作"],rows));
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

async function refreshTestCatalog(){
 const [eventResult, groupResult, memberResult] = await Promise.all([
  supabase.from("events").select("id,status,starts_at,restaurant_courses(restaurants(name,is_active))").eq("status","draft"),
  supabase.from("friend_groups").select("id,group_name,desired_size,representative_user_id"),
  supabase.rpc("my_group_members")
 ]);
 if(eventResult.error||groupResult.error||memberResult.error)throw eventResult.error||groupResult.error||memberResult.error;
 const {data:{user}}=await supabase.auth.getUser();
 const counts=new Map((Array.isArray(memberResult.data)?memberResult.data:[]).map(s=>[s.group_id,Number(s.count)]));
 const testEvents=(eventResult.data||[]).filter(e=>e.restaurant_courses?.restaurants?.is_active===false&&e.restaurant_courses?.restaurants?.name?.startsWith("[TEST]"));
 const testGroups=(groupResult.data||[]).filter(g=>g.representative_user_id===user?.id&&counts.get(g.id)===Number(g.desired_size));
 optList($("testEvents"),testEvents,e=>e.restaurant_courses.restaurants.name+" / "+dt(e.starts_at));
 optList($("testGroups"),testGroups,g=>g.group_name+"（"+g.desired_size+" / "+g.desired_size+"人）");
 if(!testEvents.length||!testGroups.length)msg("testBookingMsg","テスト用の下書きイベントと満員グループが必要です。");
}
async function refreshTestBookings(){
 const root=$("testBookingList");root.textContent="テスト記録を読み込み中…";
 const {data,error}=await supabase.from("test_booking_requests").select("id,event_id,group_id,status,created_at").order("created_at",{ascending:false}).limit(50);
 if(error){root.textContent="テスト記録取得失敗: "+error.message;return;}
 if(!data?.length){root.textContent="まだテスト申し込みはありません。";return;}
 const rows=data.map(item=>{
  const choice=document.createElement("select");
  for(const [value,label] of [["requested","受付済み"],["reviewing","運営が確認中"],["declined","受付不可"]])choice.add(new Option(label,value));
  choice.value=item.status;
  const save=element("button","状態を更新");save.className="small-btn";save.type="button";
  save.addEventListener("click",async()=>{
    save.disabled=true;
    try{
      const {data:updated,error:saveError}=await supabase.from("test_booking_requests").update({status:choice.value}).eq("id",item.id).select("id");
      if(saveError)throw saveError;
      if(!updated?.length)throw Error("更新権限がありません");
      msg("testBookingMsg","テスト状況を更新しました（実予約には影響しません）。");
      await refreshTestBookings();
    }catch(err){msg("testBookingMsg","テスト状況の更新失敗: "+err.message);save.disabled=false;}
  });
  return [item.id.slice(0,8),dt(item.created_at),choice,save];
 });
 root.replaceChildren(table(["テスト番号","申込日時","審査状態","操作"],rows));
}
$("testBookingForm").addEventListener("submit",async e=>{
 e.preventDefault();const form=e.currentTarget;busy(form,true);msg("testBookingMsg","テスト申し込みを記録中…");
 try{
   const v=formValues(form);
   const {data:{user},error:userError}=await supabase.auth.getUser();if(userError||!user)throw Error("ログインしてください");
   const {error}=await supabase.from("test_booking_requests").insert({event_id:v.event_id,group_id:v.group_id,created_by:user.id,status:"requested"});
   if(error)throw error;
   msg("testBookingMsg","🧪 テスト申し込みを受付済みにしました。下の一覧から審査状態を変えて確認できます。通常の予約には影響しません。");
   await refreshTestBookings();
 }catch(err){msg("testBookingMsg","テスト申し込み失敗: "+(err.message||"不明なエラー"));}
 finally{busy(form,false);}
});

$("reload").addEventListener("click",()=>Promise.all([refreshEvents(),refreshBookings(),refreshAudit(),refreshTestCatalog(),refreshTestBookings(),refreshCancellationInquiries()]));
(async()=>{if(!await requireStaff())return;await catalogs();await Promise.all([refreshEvents(),refreshBookings(),refreshAudit(),refreshTestCatalog(),refreshTestBookings(),refreshCancellationInquiries()]);})().catch(err=>{$("gate").textContent="読み込みに失敗しました: "+err.message;});
