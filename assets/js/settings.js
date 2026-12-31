/* Central preferences, persistent across pages; remote account actions use the existing forum session. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const ui=window.SiteUI;
  const status=$("settings-status");
  function announce(text,error=false,target=status){target.textContent=text;target.classList.toggle("error",error);}
  const sections=["general","index","ai","forum","games","youtube","tools"];
  let forumProfile=null,forumLoading=false,forumLoaded=false;
  function selectSection(){
    const hash=location.hash.slice(1), section=sections.includes(hash)?hash:"general";
    sections.forEach(id=>{$("section-"+id).hidden=id!==section;});
    document.querySelectorAll(".settings-sidebar [data-section]").forEach(a=>{if(a.dataset.section===section)a.setAttribute("aria-current","true");else a.removeAttribute("aria-current");});
    announce("");
    if(section==="tools")renderToolSettings();
    if(section==="forum"&&!forumLoading&&!forumLoaded)loadForum();
  }
  window.addEventListener("hashchange",selectSection);
  function selectPref(id,key,fallback,allowed){
    const el=$(id),stored=ui.getPreference(key,fallback);
    el.value=allowed.includes(stored)?stored:fallback;
    el.addEventListener("change",()=>{if(allowed.includes(el.value)){ui.setPreference(key,el.value);announce("Preference saved.");}});
  }
  $("setting-effects").value=ui.getEffects();
  $("setting-effects").addEventListener("change",()=>{ui.setEffects($("setting-effects").value);announce("Appearance updated.");});
  $("setting-cursor").checked=ui.getCursor();
  $("setting-cursor").addEventListener("change",()=>{ui.setCursor($("setting-cursor").checked);announce("Cursor preference saved.");});
  $("setting-quotes").checked=ui.getPreference("site-quotes","on")!=="off";
  $("setting-quotes").addEventListener("change",()=>{ui.setPreference("site-quotes",$("setting-quotes").checked?"on":"off");announce("Homepage preference saved.");});
  selectPref("games-layout","site-game-layout","cases",["cases","compact"]);
  selectPref("forum-sort","site-forum-sort","newest",["newest","oldest","top"]);
  selectPref("youtube-order","site-youtube-order","relevance",["relevance","date","viewCount"]);
  selectPref("youtube-comments","site-youtube-comments","relevance",["relevance","time"]);
  // Academic Tools preferences are separate from records, so an open Tools tab
  // cannot overwrite changes made here. Existing values serve as migration defaults.
  const TOOL_KEY="academic-tools-v1", TOOL_PREF_KEY="academic-tools-preferences-v1";
  function readObject(key){try{const value=JSON.parse(localStorage.getItem(key)||"{}");return value&&typeof value==="object"&&!Array.isArray(value)?value:{};}catch{return {};}}
  function toolToday(){const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());const get=type=>parts.find(p=>p.type===type).value;return get("year")+"-"+get("month")+"-"+get("day");}
  const bounded=(v,fallback,min,max,step=1)=>{const n=Number(v);return v!==""&&v!=null&&Number.isFinite(n)?Math.max(min,Math.min(max,Math.round(n/step)*step)):fallback;};
  function getToolPrefs(){
    const old=readObject(TOOL_KEY),p=readObject(TOOL_PREF_KEY),m={...old.focus?.minutes,...p.minutes};
    return {gradeLevel:(p.gradeLevel??old.gradeLevel)==="9"?"9":"upper",dayOff:typeof (p.dayOff??old.dayOff)==="string"?(p.dayOff??old.dayOff):"",sound:p.sound!==false,minutes:{work:bounded(m.work,25,1,180),short:bounded(m.short,5,1,60),long:bounded(m.long,15,1,120)},examGoal:bounded(p.examGoal??old.examGoal,5,1,30),creditGoal:bounded(p.creditGoal??old.creditGoal,44,1,200,.5)};
  }
  function renderToolSettings(){
    const p=getToolPrefs();
    $("tools-grade").value=p.gradeLevel;$("tools-day-off").checked=p.dayOff===toolToday();$("tools-sound").checked=p.sound;
    for(const k of ["work","short","long"])$("tools-"+k).value=p.minutes[k];
    $("tools-exam-goal").value=p.examGoal;$("tools-credit-goal").value=p.creditGoal;
  }
  function changeTools(change){
    const p=getToolPrefs();change(p);
    try{localStorage.setItem(TOOL_PREF_KEY,JSON.stringify(p));announce("Academic Tools preference saved.");}
    catch{announce("Could not save preference.",true);}
    renderToolSettings();
  }
  $("tools-grade").addEventListener("change",()=>changeTools(p=>p.gradeLevel=$("tools-grade").value==="9"?"9":"upper"));
  $("tools-day-off").addEventListener("change",()=>changeTools(p=>p.dayOff=$("tools-day-off").checked?toolToday():""));
  $("tools-sound").addEventListener("change",()=>changeTools(p=>p.sound=$("tools-sound").checked));
  for(const [k,max] of [["work",180],["short",60],["long",120]])$("tools-"+k).addEventListener("change",()=>changeTools(p=>p.minutes[k]=bounded($("tools-"+k).value,p.minutes[k],1,max)));
  $("tools-exam-goal").addEventListener("change",()=>changeTools(p=>p.examGoal=bounded($("tools-exam-goal").value,p.examGoal,1,30)));
  $("tools-credit-goal").addEventListener("change",()=>changeTools(p=>p.creditGoal=bounded($("tools-credit-goal").value,p.creditGoal,1,200,.5)));
  $("tools-export").addEventListener("click",()=>{
    try{
      const payload={...readObject(TOOL_KEY),preferences:getToolPrefs()};
      const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}));
      const a=document.createElement("a");a.href=url;a.download="academic-tools-"+toolToday()+".json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);announce("Academic Tools export prepared.");
    }catch{announce("Could not export data.",true);}
  });
  $("tools-clear").addEventListener("click",()=>{
    if(!confirm("Permanently clear Academic Tools records and timer history on this browser? Your preferences and other website data will be kept."))return;
    try{localStorage.setItem(TOOL_PREF_KEY,JSON.stringify(getToolPrefs()));localStorage.removeItem(TOOL_KEY);renderToolSettings();announce("Academic Tools data cleared.");}
    catch{announce("Could not clear data.",true);}
  });
  window.addEventListener("storage",event=>{if(event.key===TOOL_PREF_KEY||event.key===TOOL_KEY){if(location.hash==="#tools")renderToolSettings();}});
  const aiOptions=[
    ["study","Study mode","Explain things step by step like a tutor."],
    ["thinkingPicker","Thinking level menu","Choose faster answers or deeper reasoning."],
    ["maps","Maps & places","Show real places and directions for relevant searches."],
    ["location","Use my location for near-me questions","Ask for browser permission. Location is used only for relevant place questions."],
    ["followups","Follow-up suggestions","Suggest questions below each answer."],
    ["crossChatMemory","Reference previous chats","Optional: send a few relevant excerpts of your earlier messages to Gemini. Off by default. Stored on this browser; deleting a chat removes it from future retrieval."],
    ["export","Export chats","Show export options for Markdown or PDF."],
    ["voice","Voice input","Use browser speech recognition; audio may be sent to your browser provider."]
  ];
  function readAI(){try{return JSON.parse(localStorage.getItem("ai-settings-v1")||"{}")||{};}catch{return {};}}
  function writeAI(key,value){
    const previous=readAI();previous[key]=value;
    try{localStorage.setItem("ai-settings-v1",JSON.stringify(previous));return true;}catch{return false;}
  }
  const thinking=$("ai-thinking-level"),levels=["auto","fast","balanced","deep","max"];
  thinking.value=levels.includes(readAI().thinking)?readAI().thinking:"auto";
  thinking.addEventListener("change",()=>{if(levels.includes(thinking.value)&&writeAI("thinking",thinking.value))announce("Default thinking level saved.");else announce("Could not save preference.",true);});
  for(const [key,title,description] of aiOptions){
    const label=document.createElement("label");label.className="setting-row";
    const span=document.createElement("span"),strong=document.createElement("strong"),small=document.createElement("small");
    strong.textContent=title;small.textContent=description;span.append(strong,small);
    const input=document.createElement("input");input.type="checkbox";input.className="setting-toggle";input.checked=!!readAI()[key];input.id="ai-pref-"+key;
    if(key==="voice"&&!window.SpeechRecognition&&!window.webkitSpeechRecognition){input.disabled=true;small.textContent+=" Not supported in this browser.";}
    input.addEventListener("change",()=>{
      if(key==="location"&&input.checked){
        if(!navigator.geolocation){input.checked=false;announce("Location is not supported in this browser.",true);return;}
        input.disabled=true;
        navigator.geolocation.getCurrentPosition(()=>{
          input.disabled=false;if(!writeAI(key,true)){input.checked=false;announce("Could not save preference.",true);return;}announce("Location permission granted. Preference saved.");
        },()=>{
          input.disabled=false;input.checked=false;writeAI(key,false);announce("Location permission was not granted.",true);
        },{timeout:10000,maximumAge:60000});
      }else if(writeAI(key,input.checked)){announce("AI preference saved.");}else{input.checked=!input.checked;announce("Could not save preference.",true);}
    });
    label.append(span,input);$("ai-options").append(label);
  }
  async function loadForum(){
    forumLoading=true;
    const target=$("forum-account-status");
    try {
      forumProfile=await window.ForumAccount.profile();forumLoaded=true;
      if(!forumProfile){announce("No forum profile on this device yet. Open the forum and choose a username first.",false,target);return;}
      announce("Connected as "+forumProfile.username,false,target);
      $("forum-name").value=forumProfile.username;$("forum-account-actions").hidden=false;
    } catch(e){announce(e.message+" Reopen this section to retry.",true,target);}
    finally{forumLoading=false;}
  }
  $("forum-name-form").addEventListener("submit",async e=>{
    e.preventDefault();if(!forumProfile)return;const btn=e.currentTarget.querySelector("button");btn.disabled=true;
    try{const data=await window.ForumAccount.saveUsername(forumProfile.id,$("forum-name").value);forumProfile.username=data.username;$("forum-name").value=data.username;announce("Connected as "+data.username,false,$("forum-account-status"));announce("Username saved.",false,$("forum-name-status"));}
    catch(err){announce(err.message,true,$("forum-name-status"));}finally{btn.disabled=false;}
  });
  $("forum-feedback-form").addEventListener("submit",async e=>{
    e.preventDefault();if(!forumProfile)return;const form=e.currentTarget,btn=form.querySelector("button"),message=$("feedback-message").value.trim();
    if(message.length<5){announce("Enter at least five characters.",true,$("forum-feedback-status"));return;}
    btn.disabled=true;
    try{await window.ForumAccount.sendFeedback(forumProfile,$("feedback-category").value,message,$("feedback-email").value.trim());form.reset();announce("Feedback submitted. Thank you!",false,$("forum-feedback-status"));}
    catch(err){announce(err.message,true,$("forum-feedback-status"));}finally{btn.disabled=false;}
  });
  selectSection();
})();
