/* Shared Supabase account service. Uses the forum's existing public project key and session. */
(() => {
  "use strict";
const SUPABASE_URL = "https://ezgvqpasqentcyohhdcs.supabase.co";
const SUPABASE_KEY = "sb_publishable_hmbwFdChJYxB7Ra48hmn8g_ga04W7Zx";
  let db, loading;
  function client() {
    if (!window.supabase?.createClient) throw new Error("Supabase failed to load.");
    return db ||= window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  }
  async function ready() {
    if (window.supabase?.createClient) return client();
    if(!loading) loading = new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      script.onload=()=>{try{resolve(client());}catch(e){reject(e);}};
      script.onerror=()=>{script.remove();reject(new Error("Could not load Supabase. Check your internet connection."));};
      document.head.append(script);
    }).catch(e=>{loading=null;throw e;});
    return loading;
  }
  async function profile() {
    const db=await ready();
    const {data:{session},error}=await db.auth.getSession();
    if(error)throw error;
    if(!session)return null; // no anonymous account is created just by opening settings
    const {data,error:profileError}=await db.from("profiles").select("user_id, username").eq("user_id",session.user.id).maybeSingle();
    if(profileError)throw profileError;
    return data?{id:session.user.id,username:data.username}:null;
  }
  async function saveUsername(id,username) {
    username=username.trim();
    if(username.length<3||username.length>20)throw new Error("Username must be between 3 and 20 characters.");
    if(!/^[a-zA-Z0-9_ -]+$/.test(username))throw new Error("Use only letters, numbers, spaces, hyphens and underscores.");
    const db=await ready();
    const {data,error}=await db.from("profiles").upsert({user_id:id,username},{onConflict:"user_id"}).select().single();
    if(error)throw new Error(error.code==="23505"?"That username is already taken.":error.message);
    try{localStorage.setItem("forumUsername",username);}catch{}
    return data;
  }
  async function sendFeedback(profile,category,message,email) {
    const db=await ready();
    const {error}=await db.from("forum_feedback").insert({user_id:profile.id,username:profile.username,category,message,email:email||null});
    if(error)throw error;
  }
  window.ForumAccount={client,profile,saveUsername,sendFeedback};
})();
