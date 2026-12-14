import { supabase } from "./supabase-client.js";
const $=id=>document.getElementById(id);
let fetching=false;
function message(text){const node=$("groupList");node.replaceChildren();node.className="empty";node.textContent=text}
function entry(group){const node=document.createElement("div");node.className="list-card";const title=document.createElement("strong");title.textContent=group.group_name||"名称未設定";const desc=document.createElement("p");desc.className="meta";desc.textContent="参加予定人数："+(group.desired_size||"-")+"人 / 招待機能は準備中";node.append(title,desc);return node}
async function refreshGroups(){
if(fetching)return;fetching=true;
try{
const {data:{user},error:userError}=await supabase.auth.getUser();
if(userError||!user){message("グループを作成・表示するにはログインが必要です。");return}
const {data,error}=await supabase.from("friend_groups").select("id,group_name,desired_size").eq("representative_user_id",user.id).order("id",{ascending:false});
if(error)throw error;
const list=$("groupList");list.replaceChildren();list.className=data?.length?"":"empty";
if(!data?.length){list.textContent="まだグループはありません";return}
for(const group of data)list.appendChild(entry(group))
}catch(error){message("グループを読み込めませんでした。もう一度お試しください。");console.error("Group fetch failed:",error?.message)}finally{fetching=false}}
$("groupForm").addEventListener("submit",async e=>{
e.preventDefault();
const button=e.submitter||$("groupForm").querySelector('button[type="submit"]');
const name=$("groupName").value.trim(),size=Number($("groupSize").value);
if(name.length<1||name.length>40||![2,3,4].includes(size)){message("グループ名と参加人数を確認してください。");return}
button.disabled=true;try{
const {data:{user},error:authError}=await supabase.auth.getUser();
if(authError||!user){message("先にマイページからログインしてください。");return}
const {error}=await supabase.from("friend_groups").insert({group_name:name,desired_size:size,representative_user_id:user.id});
if(error)throw error;
$("groupForm").reset();await refreshGroups()
}catch(error){message("作成できませんでした。ログイン状態や入力内容を確認してください。");console.error("Group creation failed:",error?.message)}finally{button.disabled=false}
});
window.addEventListener("mingle:groups",refreshGroups);
supabase.auth.onAuthStateChange(()=>setTimeout(refreshGroups,0));
refreshGroups();