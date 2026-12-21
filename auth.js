import { supabase } from "./supabase-client.js";
const $=id=>document.getElementById(id);
const urlInvite=new URLSearchParams(window.location.search).get("invite");
if(urlInvite&&urlInvite.length<=100)sessionStorage.setItem("mingle_pending_invite",urlInvite);
const invite=urlInvite||sessionStorage.getItem("mingle_pending_invite");
function afterInvitationLogin(){if(invite&&invite.length<=100){const next=new URL("./index.html",window.location.href);next.searchParams.set("invite",invite);sessionStorage.removeItem("mingle_pending_invite");window.location.replace(next.href)}}
let mode="login";
let recovering=false;
function showRecovery(){
 recovering=true;
 $("signedOut").classList.add("hidden");
 $("signedIn").classList.add("hidden");
 $("recoveryPanel").classList.remove("hidden");
}
$("forgotPassword").addEventListener("click",async()=>{
 const email=$("email").value.trim();
 if(!email){notice("先にメールアドレスを入力してください。","error");return;}
 const button=$("forgotPassword");button.disabled=true;
 try{
  const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:"https://mingle-group-dating-demo.vercel.app/account.html"});
  if(error)throw error;
  notice("登録されているアカウントの場合、再設定メールが届きます。メール内のリンクを開いてね。","success");
 }catch(err){notice("メールを送信できませんでした："+(err.message||"通信エラー"),"error");}
 finally{button.disabled=false;}
});
$("resetForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const password=$("newPassword").value;
 if(password.length<8){notice("8文字以上のパスワードを入力してね。","error");return;}
 const b=$("resetPasswordSubmit");b.disabled=true;
 try{
   const {error}=await supabase.auth.updateUser({password});
   if(error)throw error;
   const {error:signOutError}=await supabase.auth.signOut();
   if(signOutError)throw signOutError;
   recovering=false;
   $("recoveryPanel").classList.add("hidden");
   $("signedOut").classList.remove("hidden");
   notice("パスワードを変更しました。新しいパスワードでログインしてね。","success");
 }catch(err){notice("変更に失敗しました："+(err.message||"通信エラー"),"error");}
 finally{b.disabled=false;}
});

function notice(message,kind=""){const n=$("authMessage");n.textContent=message;n.className="notice "+kind}
function busy(value){$("submitAuth").disabled=value;$("signOut").disabled=value;$("busy").textContent=value?"処理しています...":""}
function setMode(next){mode=next;$("tabLogin").classList.toggle("selected",mode==="login");$("tabSignup").classList.toggle("selected",mode==="signup");$("tabLogin").setAttribute("aria-selected",String(mode==="login"));$("tabSignup").setAttribute("aria-selected",String(mode==="signup"));$("submitAuth").textContent=mode==="login"?"ログイン":"アカウントを作成";$("password").autocomplete=mode==="login"?"current-password":"new-password";$("authMessage").classList.add("hidden")}
$("tabLogin").addEventListener("click",()=>setMode("login"));
$("tabSignup").addEventListener("click",()=>setMode("signup"));
$("authForm").addEventListener("submit",async e=>{e.preventDefault();const email=$("email").value.trim(),password=$("password").value;if(!email||password.length<8){notice("メールアドレスと8文字以上のパスワードを入力してください。","error");return}busy(true);try{if(mode==="signup"){const {data,error}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:"https://mingle-group-dating-demo.vercel.app/account.html"}});if(error)throw error;if(data.session){notice("アカウントを作成し、ログインしました。","success");await refresh();afterInvitationLogin()}else{notice("登録手続きを受け付けました。メールの確認リンクを開いてください。メールが届かない場合は迷惑メールも確認してください。\n※ 確認リンクが正しく戻らない場合、管理者側でSupabaseのRedirect URL設定が必要です。","success")}}else{const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;notice("ログインしました。","success");await refresh();afterInvitationLogin()}}catch(err){notice(err?.message||"エラーが発生しました。","error")}finally{busy(false)}});
function addDatum(root,label,value){const item=document.createElement("div");item.className="datum";const a=document.createElement("span");a.textContent=label;const b=document.createElement("strong");b.textContent=value??"未設定";item.append(a,b);root.append(item)}
async function refresh(){if(recovering)return;const {data:{user},error}=await supabase.auth.getUser();if(error||!user){$("signedOut").classList.remove("hidden");$("signedIn").classList.add("hidden");return}$("signedOut").classList.add("hidden");$("signedIn").classList.remove("hidden");afterInvitationLogin();const root=$("accountData");root.replaceChildren();addDatum(root,"ログインメールアドレス",user.email);addDatum(root,"メール認証",user.email_confirmed_at?"確認済み":"未確認");
const checklist=$("profileChecklist");
if(checklist){
 const count=(await supabase.from("friend_groups").select("id",{count:"exact",head:true})).count||0;
 checklist.replaceChildren();
 for(const line of [
   ["✓ メールアドレス",!!user.email_confirmed_at],
   ["✓ ニックネーム登録",false],
   ["✓ 友達グループ参加",count>0],
   ["— 本人確認（準備中）",false]
 ]){
   const p=document.createElement("p");p.className="meta";p.textContent=(line[1]?"✅ ":"○ ")+line[0];checklist.append(p);
 }
}
const {data:profile,error:profileError}=await supabase.from("profiles").select("nickname,bio,interests,display_age,member_status,verification_status,created_at").eq("user_id",user.id).maybeSingle();
if(profileError){addDatum(root,"プロフィール","取得できませんでした。管理者へお問い合わせください。");return}if(!profile){addDatum(root,"プロフィール","準備中");return}
if(checklist){const items=checklist.querySelectorAll("p");if(items[1])items[1].textContent=(profile.nickname?"✅ ":"○ ")+"✓ ニックネーム登録";}
addDatum(root,"ニックネーム",profile.nickname||"未設定");$("nickname").value=profile.nickname||"";$("interests").value=profile.interests||"";$("bio").value=profile.bio||"";addDatum(root,"表示年齢",profile.display_age!=null?String(profile.display_age)+"歳（確認済みではありません）":null);addDatum(root,"会員ステータス",profile.member_status||"未設定");addDatum(root,"本人確認",profile.verification_status||"未開始")}
$("profileForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const value=$("nickname").value.trim();
 const status=$("profileMessage");
 if(!value||value.length>24){status.textContent="ニックネームは1〜24文字で入力してね。";return;}
 const button=$("saveProfile");
 button.disabled=true;status.textContent="保存しています…";
 try{
   const {data:{user},error:authError}=await supabase.auth.getUser();
   if(authError||!user)throw Error("ログインしてください。");
   const interests=$("interests").value.trim();
   const bio=$("bio").value.trim();
   if(interests.length>100||bio.length>160)throw Error("自己紹介や趣味の文字数を確認してください。");
   const {data,error}=await supabase.from("profiles")
      .update({nickname:value,interests,bio}).eq("user_id",user.id)
      .select("nickname,bio,interests").single();
   if(error)throw error;
   status.textContent="ニックネームを保存したよ！";
   $("nickname").value=data.nickname;
   await refresh();
 }catch(err){status.textContent="保存に失敗しました："+(err.message||"通信エラー");}
 finally{button.disabled=false;}
});
$("signOut").addEventListener("click",async()=>{busy(true);const {error}=await supabase.auth.signOut();busy(false);if(error){notice(error.message,"error");return}notice("ログアウトしました。","success");await refresh()});
supabase.auth.onAuthStateChange((event)=>{
 if(event==="PASSWORD_RECOVERY"){showRecovery();return;}
 setTimeout(()=>{refresh().catch(()=>notice("アカウントの取得に失敗しました。","error"))},0);
});
// パスワード再設定はSupabaseの検証済みPASSWORD_RECOVERYイベントでのみ開始します。
refresh().catch(()=>notice("認証状態の取得に失敗しました。ページを更新してください。","error"));