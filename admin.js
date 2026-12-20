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
}
loadDashboard().catch(()=>{status.textContent="通信エラーが発生しました。ページを再読み込みしてください。"});
