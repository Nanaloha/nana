import { supabase } from "./supabase-client.js";

const $ = (id) => document.getElementById(id);
const fmtDate = (iso) => {
  if (!iso) return "日付未設定";
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo", year: "numeric", month: "long", day: "numeric",
    weekday: "short", hour: "2-digit", minute: "2-digit"
  }).format(new Date(iso));
};
const text = (tag, value, cls = "") => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  el.textContent = value;
  return el;
};
function status(message) {
  const root = $("liveEvents");
  root.replaceChildren();
  root.append(text("div", message, "empty"));
}
function report(message) {
  const root = $("bookingList");
  root.replaceChildren();
  root.append(text("div", message, "empty"));
}
let eventData = [];
let areaFilter = "all";
function eventCard(e) {
  const course = e.restaurant_courses;
  const venue = course?.restaurants;
  const card = text("article", "", "card");
  const cover = text("div", "", "card-img img2");
  cover.append(text("span", "受付リクエスト", "tag"), text("span", "🥂"));
  const body = text("div", "", "card-body");
  body.append(text("h3", venue?.name || "会場調整中"));
  body.append(text("p", "📍 " + (venue?.address || "会場未定"), "meta"));
  body.append(text("p", "🗓️ " + fmtDate(e.starts_at), "meta"));
  body.append(text("p", "参加年齢目安：男性 " + e.male_age_bracket + " / 女性 " + e.female_age_bracket, "meta"));
  body.append(text("p", course?.course_name || "コース情報未定", "meta"));
  const bottom = text("div", "", "card-bottom");
  bottom.append(text("div", typeof course?.price_yen === "number" ? "飲食コース参考価格 ¥" + course.price_yen.toLocaleString("ja-JP") : "価格未定", "price"));
  const btn = text("button", "参加を申し込む", "small-btn");
  btn.type = "button";
  btn.addEventListener("click", () => openRequest(card, e));
  bottom.append(btn);
  body.append(bottom);
  card.append(cover, body);
  return card;
}
async function openRequest(card, event) {
  const previous = card.querySelector(".application");
  if (previous) { previous.remove(); return; }
  const form = document.createElement("form");
  form.className = "application";
  form.style.padding = "20px";
  form.style.borderTop = "1px solid #ece6e1";
  form.append(text("strong", "参加リクエスト（予約未確定）"));
  form.append(text("p", "全員が参加したグループの代表者だけが申し込めます。決済はまだ行われません。", "meta"));
  const select = document.createElement("select");
  select.required = true;
  select.style.width = "100%";
  select.style.padding = "12px";
  select.style.borderRadius = "12px";
  select.style.border = "1px solid #ece6e1";
  select.append(new Option("申し込むグループを選択", ""));
  const detail = text("p", "", "meta");
  const button = text("button", "リクエストを送信", "primary");
  button.type = "submit";
  button.disabled = true;
  form.append(select);
  if (event.allow_alternate_headcount) {
    const flags = [
      ["consent_2v2", "2対2での開催に同意する"],
      ["consent_2v3", "2対3での開催に同意する"],
      ["consent_3v2", "3対2での開催に同意する"]
    ];
    form.append(text("p", "人数変更での開催を許可する場合だけチェックしてください（任意）", "meta"));
    for (const [name, label] of flags) {
      const wrap = document.createElement("label");
      wrap.style.display = "block";
      wrap.style.margin = "9px 0";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.name = name;
      wrap.append(input, document.createTextNode(" " + label));
      form.append(wrap);
    }
  }
  form.append(button, detail);
  card.append(form);
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      detail.append(text("span", "申し込むにはログインが必要です。"));
      const link = document.createElement("a");
      link.href = "./account.html";
      link.textContent = " ログイン・会員登録へ";
      detail.append(link);
      return;
    }
    const { data: groups, error } = await supabase.from("friend_groups")
      .select("id,group_name,desired_size")
      .eq("representative_user_id", user.id);
    if (error) throw error;
    if (!groups?.length) {
      detail.textContent = "グループを作成し、友達が参加してから申し込んでください。";
      return;
    }
    const { data: memberStats, error: statsError } = await supabase.rpc("my_group_members");
    if (statsError) throw statsError;
    const groupCounts = new Map((Array.isArray(memberStats) ? memberStats : []).map(item => [item.group_id, Number(item.count)]));
    const fullGroups = groups.filter(group => groupCounts.get(group.id) === Number(group.desired_size));
    if (!fullGroups.length) {
      detail.textContent = "参加人数がそろったグループがまだありません。友達グループ画面で確認してください。";
      return;
    }
    fullGroups.forEach(group => select.add(new Option(group.group_name + "（" + group.desired_size + " / " + group.desired_size + "人・満員）", group.id)));
    button.disabled = false;
  } catch (err) {
    detail.textContent = "グループを取得できませんでした。";
    console.error("Load booking form failed:", err?.message);
    return;
  }
  form.addEventListener("submit", async (submitEvent) => {
    submitEvent.preventDefault();
    if (!select.value) { detail.textContent = "グループを選択してください。"; return; }
    button.disabled = true;
    try {
      const { error } = await supabase.rpc("request_event_booking", {
        p_event_id: event.id, p_group_id: select.value,
        p_consent_2v2: !!form.elements.namedItem("consent_2v2")?.checked,
        p_consent_2v3: !!form.elements.namedItem("consent_2v3")?.checked,
        p_consent_3v2: !!form.elements.namedItem("consent_3v2")?.checked
      });
      if (error) throw error;
      detail.textContent = "リクエストを受け付けました。まだ予約は確定していません。「予約一覧」で確認できます。";
      button.textContent = "受付済み";
      await refreshBookings();
    } catch (err) {
      detail.textContent = err?.message || "申し込みに失敗しました。";
      button.disabled = false;
    }
  });
}
function renderEvents() {
  const root = $("liveEvents");
  root.replaceChildren();
  const matches = eventData.filter(e => {
    if (areaFilter === "all") return true;
    const venue = e.restaurant_courses?.restaurants;
    return (venue?.address || "").includes(areaFilter);
  });
  if (!matches.length) {
    status(eventData.length ? "選択したエリアには現在募集がありません。" : "現在、募集中のイベントはありません。運営が日程と会場を登録すると、ここに表示されます。");
    return;
  }
  matches.forEach(e => root.append(eventCard(e)));
}
async function refreshEvents() {
  status("募集中のイベントを取得しています...");
  try {
    const { data, error } = await supabase.from("events")
      .select("id,starts_at,recruitment_deadline,male_age_bracket,female_age_bracket,allow_alternate_headcount,restaurant_courses(course_name,price_yen,restaurants(name,address,is_active))")
      .eq("status", "recruiting")
      .gt("starts_at", new Date().toISOString())
      .gt("recruitment_deadline", new Date().toISOString())
      .order("starts_at", { ascending: true })
      .limit(30);
    if (error) throw error;
    eventData = (data || []).filter(e => e.restaurant_courses?.restaurants?.is_active === true);
    renderEvents();
  } catch (err) {
    status("イベントの取得に失敗しました。ページを再読み込みしてください。");
    console.error("Event read failed:", err?.message);
  }
}
async function refreshBookings() {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { report("申し込み履歴を見るにはログインが必要です。"); if($("memberNotices"))$("memberNotices").textContent="ログインするとお知らせを確認できます。"; return; }
    const { data, error } = await supabase.from("bookings")
      .select("id,event_id,group_id,status,applied_at")
      .eq("user_id", user.id)
      .order("applied_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    const bookingIds=(data||[]).map(b=>b.id);
    let inquiryByBooking=new Map();
    if(bookingIds.length){
      const {data:inquiries,error:inquiryError}=await supabase.from("booking_cancellation_inquiries")
        .select("booking_id,status").in("booking_id",bookingIds);
      if(inquiryError) console.warn("Inquiry statuses could not be loaded",inquiryError.message);
      else inquiryByBooking=new Map((inquiries||[]).map(x=>[x.booking_id,x.status]));
    }
    const groupIds = [...new Set((data||[]).map(b=>b.group_id).filter(Boolean))];
    let groupNames = new Map();
    if (groupIds.length) {
      const {data:visibleGroups,error:groupsError}=await supabase.from("friend_groups")
        .select("id,group_name").in("id",groupIds);
      if (groupsError) console.warn("Booking group names not available:",groupsError.message);
      else groupNames=new Map((visibleGroups||[]).map(g=>[g.id,g.group_name]));
    }
    const notices=$("memberNotices");
    if(notices){
      notices.replaceChildren();
      const updates=[];
      for(const item of (data||[])){
        const label={requested:"参加申し込みを受け付けました（未確定）",reviewing:"参加申し込みを運営が確認しています",declined:"参加申し込みは受付不可となりました",canceled:"参加申し込みはキャンセル扱いです"}[item.status];
        if(label)updates.push({when:item.applied_at,detail:label});
        const inquiry=inquiryByBooking.get(item.id);
        if(inquiry)updates.push({when:item.applied_at,detail:"キャンセル相談："+({requested:"受付済み",reviewing:"運営が確認中",resolved:"対応済み"}[inquiry]||"状況確認中")});
      }
      if(!updates.length){notices.textContent="新しいお知らせはありません。";}else{
        for(const x of updates.slice(0,8)){
          const row=text("div", "", "notice-feed-item");
          row.append(text("strong",x.detail),text("small","申込日時："+fmtDate(x.when)));
          notices.append(row);
        }
      }
    }
    const root = $("bookingList");
    root.replaceChildren();
    root.className = data?.length ? "" : "empty";
    if (!data?.length) { root.textContent = "まだ参加申し込みはありません。"; return; }
    for (const item of data) {
      const row = text("article", "", "list-card");
      const statusLabels = {requested:"受付済み",reviewing:"運営が確認中",declined:"受付不可",canceled:"キャンセル"};
      const label = statusLabels[item.status] || "状況確認中";
      row.append(text("strong", "参加リクエスト： " + label));
      if (item.group_id) row.append(text("p", "グループ：" + (groupNames.get(item.group_id) || "参加グループ"), "meta"));
      row.append(text("p", "申込日時：" + fmtDate(item.applied_at), "meta"));
      row.append(text("p", "申込番号：" + item.id, "meta"));
      row.append(text("p", item.status === "declined"
        ? "このリクエストは受付できませんでした。予約・決済は行われていません。"
        : "※ 受付・確認中の状態は予約確定ではありません。決済も行われていません。", "meta"));
      const inquiry=inquiryByBooking.get(item.id);
      if(inquiry){
        const labels={requested:"受付済み",reviewing:"運営が確認中",resolved:"対応済み"};
        row.append(text("p","キャンセル相談："+(labels[inquiry]||"確認中"),"meta"));
      } else if(["requested","reviewing"].includes(item.status)){
        const button=text("button","キャンセルについて相談する","small-btn");
        button.type="button";
        const hint=text("p","※ この操作だけでは申し込みは取り消されず、返金もされません。運営からの案内をお待ちください。","meta");
        button.addEventListener("click",async()=>{
          if(!window.confirm("キャンセル相談を運営に送信します。自動キャンセルや返金は発生しません。送信しますか？"))return;
          button.disabled=true;
          const {error}=await supabase.from("booking_cancellation_inquiries")
            .insert({booking_id:item.id,requester_user_id:user.id,status:"requested"});
          if(error){hint.textContent="相談を送信できませんでした："+error.message;button.disabled=false;return;}
          await refreshBookings();
        });
        row.append(button,hint);
      }
      root.append(row);
    }
  } catch (err) {
    report("申し込み情報を取得できませんでした。"); if($("memberNotices"))$("memberNotices").textContent="お知らせを取得できませんでした。";
    console.error("Booking read failed:", err?.message);
  }
}
async function refreshTestStatus() {
 const root = $("testBookingStatus");
 if (!root) return;
 root.textContent = "テスト申し込みを読み込んでいます…";
 try {
  const {data:{user},error:authError} = await supabase.auth.getUser();
  if (authError || !user) {root.textContent="テスト申し込みを見るにはログインしてください。";return;}
  const {data,error} = await supabase.from("test_booking_requests")
   .select("id,group_id,status,created_at")
   .order("created_at",{ascending:false}).limit(50);
  if (error) throw error;
  root.replaceChildren();
  if (!data?.length) {root.append(text("p","まだテスト申し込みはありません。","meta"));return;}
  const {data:groups, error:groupError} = await supabase.from("friend_groups").select("id,group_name");
  if (groupError) throw groupError;
  const names = new Map((groups||[]).map(g=>[g.id,g.group_name]));
  const labels={requested:"受付済み",reviewing:"運営が確認中",declined:"受付不可"};
  for (const item of data) {
    const row = text("article","","list-card");
    row.append(text("strong","🧪 "+(labels[item.status]||"状況確認中")));
    row.append(text("p","グループ："+(names.get(item.group_id)||"参加グループ"),"meta"));
    row.append(text("p","テスト申込日時："+fmtDate(item.created_at),"meta"));
    row.append(text("p","※ これは動作確認用の記録です。イベントの予約・決済・参加権は発生しません。","meta"));
    root.append(row);
  }
 } catch (err) {
  root.textContent="テスト申し込みを読み込めませんでした。再読み込みしてください。";
  console.error("Test booking status read failed:",err?.message);
 }
}
$("refreshBookings")?.addEventListener("click",refreshBookings);
$("refreshTestStatus")?.addEventListener("click",refreshTestStatus);
window.addEventListener("mingle:bookings",refreshTestStatus);
supabase.auth.onAuthStateChange(()=>setTimeout(refreshTestStatus,0));
refreshTestStatus();
document.querySelectorAll("[data-area]").forEach(button => button.addEventListener("click", () => {
  areaFilter = button.dataset.area;
  renderEvents();
}));
document.getElementById("resetFilters")?.addEventListener("click", () => {
  areaFilter = "all"; renderEvents();
});
window.addEventListener("mingle:bookings", refreshBookings);
supabase.auth.onAuthStateChange(() => setTimeout(refreshBookings, 0));
refreshEvents();
refreshBookings();
