import { supabase } from "./supabase-client.js";
const $ = (id) => document.getElementById(id);
const inviteFromUrl = new URLSearchParams(window.location.search).get("invite");
if (inviteFromUrl && inviteFromUrl.length <= 100) {
  $("inviteCode").value = inviteFromUrl;
  document.querySelector('[data-page="groups"]')?.click();
}
let fetching = false;
let pendingRefresh = false;
function message(text) {
  const node = $("groupList");
  node.replaceChildren();
  node.className = "empty";
  node.textContent = text;
}
function setJoinMessage(text) { $("joinMessage").textContent = text; }
function inviteLink(code) {
  const url = new URL("./index.html", window.location.href);
  url.searchParams.set("invite", code);
  return url.href;
}
function entry(group, userId, stats) {
  const node = document.createElement("div");
  node.className = "list-card";
  const title = document.createElement("strong");
  title.textContent = group.group_name || "名称未設定";
  const desc = document.createElement("p");
  desc.className = "meta";
  desc.textContent = "参加予定人数：" + (group.desired_size || "-") + "人 / " +
    (group.representative_user_id === userId ? "あなたが代表者" : "参加メンバー");
  node.append(title, desc);
  if (stats) {
    const n=Math.min(Number(stats.count)||0,Number(group.desired_size)||2);
    const total=Number(group.desired_size)||2;
    const track=document.createElement("div");
    track.className="group-progress";
    track.setAttribute("role","progressbar");
    track.setAttribute("aria-label","参加人数");
    track.setAttribute("aria-valuemin","0");
    track.setAttribute("aria-valuemax",String(total));
    track.setAttribute("aria-valuenow",String(n));
    const fill=document.createElement("span");
    fill.style.width=(n/total*100)+"%";
    track.append(fill);
    node.append(track);
  }
  if (stats) {
    const count = Number(stats.count) || 0;
    const capacity = Number(group.desired_size) || 2;
    const status = document.createElement("p");
    status.className = "meta";
    status.style.fontWeight = "700";
    status.textContent = "現在の参加人数：" + count + " / " + capacity + "人" + (count >= capacity ? " 🎉 満員" : "（あと" + (capacity - count) + "人）");
    const memberTitle = document.createElement("p");
    memberTitle.className = "meta";
    memberTitle.textContent = "参加メンバー";
    memberTitle.style.marginBottom = "4px";
    const members = document.createElement("ul");
    members.className = "group-member-list";
    for (const member of (Array.isArray(stats.members) ? stats.members : [])) {
      const item = document.createElement("li");
      item.textContent = (member.label || "参加メンバー") + (member.is_self ? "（あなた）" : "");
      members.append(item);
    }
    node.append(status, memberTitle, members);
    const privacy=document.createElement("p");
    privacy.className="meta";
    privacy.textContent="メンバーの個人情報・自己紹介は共有されません。";
    node.append(privacy);
  } else {
    const hint = document.createElement("p");
    hint.className = "meta";
    hint.textContent = "参加人数を取得できませんでした。画面を更新してね。";
    node.append(hint);
  }
  if (stats && Number(stats.count)>=Number(group.desired_size)) {
    const note=document.createElement("p");
    note.className="meta";
    note.textContent="メンバーがそろったよ！募集イベントが公開されたら、代表者が参加リクエストを送れます。";
    node.append(note);
  }
  if (group.invite_code) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "small-btn";
    button.textContent = "招待リンクをコピー";
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(inviteLink(group.invite_code));
        setJoinMessage("招待リンクをコピーしたよ！友達に送ってね。");
      } catch {
        setJoinMessage("コピーできませんでした。下の招待コードを友達に共有してください。");
        const code = document.createElement("code");
        code.textContent = group.invite_code;
        node.append(code);
      }
    });
    node.append(button);
  }
  return node;
}
async function refreshGroups() {
  if (fetching) { pendingRefresh = true; return; }
  fetching = true;
  try {
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      message("グループを作成・表示するにはログインが必要です。");
      if (inviteFromUrl) {
        setJoinMessage("招待に参加するにはログインが必要です。ログイン後、ここへ戻れます。");
        $("groupLoginLink").href = "./account.html?invite=" + encodeURIComponent(inviteFromUrl);
      }
      return;
    }
    const { data, error } = await supabase.from("friend_groups")
      .select("id,group_name,desired_size,representative_user_id,invite_code")
      .order("id", { ascending: false });
    if (error) throw error;
    const list = $("groupList");
    list.replaceChildren();
    list.className = data?.length ? "" : "empty";
    if (!data?.length) { list.textContent = "まだグループはありません"; return; }
    const { data: memberStatus, error: memberError } = await supabase.rpc("my_group_members");
    if (memberError) console.error("Group member status failed:", memberError.message);
    const memberByGroup = new Map(
      (Array.isArray(memberStatus) ? memberStatus : []).map(s => [s.group_id, s])
    );
    data.forEach((group) => list.appendChild(entry(group, user.id, memberByGroup.get(group.id))));
  } catch (error) {
    message("グループを読み込めませんでした。もう一度お試しください。");
    console.error("Group fetch failed:", error?.message);
  } finally {
    fetching = false;
    if (pendingRefresh) { pendingRefresh = false; queueMicrotask(refreshGroups); }
  }
}
$("groupForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const button = e.submitter || $("groupForm").querySelector('button[type="submit"]');
  const name = $("groupName").value.trim();
  const size = Number($("groupSize").value);
  if (!name || name.length > 40 || ![2, 3, 4].includes(size)) {
    setJoinMessage("グループ名と参加人数を確認してください。"); return;
  }
  button.disabled = true;
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      setJoinMessage("先にマイページからログインしてください。"); return;
    }
    const { error } = await supabase.from("friend_groups")
      .insert({ group_name: name, desired_size: size, representative_user_id: user.id });
    if (error) throw error;
    $("groupForm").reset();
    setJoinMessage("グループを作成しました！「招待リンクをコピー」で友達を招待できるよ。");
    await refreshGroups();
  } catch (error) {
    setJoinMessage("作成に失敗しました。ログインや入力内容を確認してください。");
    console.error("Group create failed:", error?.message);
  } finally { button.disabled = false; }
});
$("joinForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = $("inviteCode").value.trim();
  if (!code || code.length > 100) { setJoinMessage("招待コードを入力してください。"); return; }
  const button = e.submitter || $("joinForm").querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setJoinMessage("参加するにはログインしてください。");
      $("groupLoginLink").href = "./account.html?invite=" + encodeURIComponent(code);
      return;
    }
    const { error } = await supabase.rpc("join_friend_group", { p_invite_code: code });
    if (error) throw error;
    setJoinMessage("グループに参加できたよ！一覧で確認してね。");
    $("inviteCode").value = "";
    window.history.replaceState({}, "", new URL("./index.html", window.location.href));
    await refreshGroups();
  } catch (error) {
    setJoinMessage(error?.message || "参加できませんでした。コードと定員を確認してください。");
  } finally { button.disabled = false; }
});
$("refreshGroups").addEventListener("click", refreshGroups);
window.addEventListener("mingle:groups", refreshGroups);
supabase.auth.onAuthStateChange(() => setTimeout(refreshGroups, 0));
refreshGroups();
