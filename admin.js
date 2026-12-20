import { supabase } from "./supabase-client.js";
const status=document.getElementById("adminStatus");
const root=document.getElementById("adminMetrics");
const labels=[
  ["users","登録ユーザー"],["groups","友達グループ"],["events","登録イベント"],
  ["recruiting_events","募集中イベント"],["booking_requests","未処理の参加リクエスト"],["bookings_total","累計申し込み"],
  ["booking_reviewing","審査中の申し込み"],["booking_declined","受付不可"],
  ["cancel_inquiries_open","キャンセル相談（未対応）"],["profiles_with_nickname","ニックネーム登録済み"],["test_bookings","テスト申し込み"]
];
async function loadDashboard(){
  const {data:{user},error:userError}=await supabase.auth.getUser();
  if(userError||!user){
    status.replaceChildren();
    status.append(document.createTextNode("このページにはログインが必要です。 "));
    const a=document.createElement("a");a.href="./account.html";a.textContent="ログインする";
    status.append(a);return;
  }
  const {data,error}=await supabase.rpc("admin_dashboard");
  if(error){
    status.textContent="管理者権限がないか、集計情報を取得できません。一般会員にはデータを表示しません。";
    return;
  }
  root.replaceChildren();
  for(const [key,label] of labels){
    const card=document.createElement("div");card.className="metric";
    const heading=document.createElement("span");heading.textContent=label;
    const number=document.createElement("strong");number.textContent=Number(data?.[key]??0).toLocaleString("ja-JP");
    card.append(heading,number);root.append(card);
  }
  root.classList.remove("hidden");
  document.getElementById("manageLink")?.classList.remove("hidden");
  status.classList.add("hidden");
  await loadReadiness();
}
const readinessSection=document.getElementById("launchReadinessSection");
const readinessList=document.getElementById("readinessList");
const readinessSummary=document.getElementById("readinessSummary");
const readinessLabels={not_started:"未着手",in_progress:"準備中",needs_review:"要確認",completed:"確認完了（運営申告）"};
async function loadReadiness(){
  readinessSection.classList.remove("hidden");
  readinessSummary.textContent="公開準備状況を取得しています…";
  const {data,error}=await supabase.from("launch_readiness")
    .select("key,category,title,description,status,notes,updated_at,position")
    .order("position",{ascending:true});
  if(error){readinessSummary.textContent="項目を読み込めませんでした："+error.message;return;}
  readinessList.replaceChildren();
  const done=(data||[]).filter(item=>item.status==="completed").length;
  readinessSummary.textContent="運営申告の確認完了："+done+" / "+(data||[]).length+" 項目。正式公開を自動許可する機能ではありません。";
  for(const item of (data||[])){
    const row=document.createElement("div");row.className="readiness-row";
    const title=document.createElement("strong");title.textContent=item.title+"　｜　"+item.category;
    const info=document.createElement("p");info.className="meta";info.textContent=item.description;
    const controls=document.createElement("div");controls.className="readiness-controls";
    const select=document.createElement("select");
    for(const [value,label] of Object.entries(readinessLabels))select.add(new Option(label,value));
    select.value=item.status;
    const note=document.createElement("textarea");note.className="readiness-note";note.maxLength=500;
    note.placeholder="確認メモ（個人情報・本人確認書類・カード番号は禁止）";note.value=item.notes||"";
    const button=document.createElement("button");button.type="button";button.className="small-btn";button.textContent="変更を保存";
    const feedback=document.createElement("span");feedback.className="meta";
    button.addEventListener("click",async()=>{
      button.disabled=true;feedback.textContent="保存中…";
      const {data:updated,error:saveError}=await supabase.from("launch_readiness")
        .update({status:select.value,notes:note.value.trim()}).eq("key",item.key)
        .select("key,status,notes").single();
      if(saveError){feedback.textContent="保存失敗："+saveError.message;button.disabled=false;return;}
      feedback.textContent="保存しました";
      button.disabled=false;
      if(updated)await loadReadiness();
    });
    controls.append(select,button,feedback);
    row.append(title,info,controls,note);
    readinessList.append(row);
  }
}
document.getElementById("reloadReadiness").addEventListener("click",loadReadiness);
loadDashboard().catch(()=>{status.textContent="通信エラーが発生しました。ページを再読み込みしてください。"});
