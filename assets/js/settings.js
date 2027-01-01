/* Central preferences, persistent across pages; remote account actions use the existing forum session. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const ui=window.SiteUI;
  const status=$("settings-status");
  function announce(text,error=false,target=status){target.textContent=text;target.classList.toggle("error",error);}
  const sections=["general","index","ai","forum","games","youtube","tools","backup"];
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
  // Shared RGB notification dialog. Every dismissal settles an outstanding
  // confirmation, including Escape, clicking outside and the close icon.
  const popup=$("notificationPopup"),popupTitle=$("popupTitle"),popupContent=$("popupContent"),
    popupFooter=$("popupFooter"),popupClose=$("popupClose");
  let popupResolve=null,popupReturnFocus=null,popupCloseTimer=null,popupOverflow="",popupGeneration=0;
  function finishPopup(result=false){
    if(popup.hidden||!popupResolve)return;
    const resolve=popupResolve;popupResolve=null;
    ++popupGeneration;
    popup.classList.remove("active");
    clearTimeout(popupCloseTimer);
    popupCloseTimer=setTimeout(()=>{
      popup.hidden=true;document.body.style.overflow=popupOverflow;
      popupCloseTimer=null;
      if(popupReturnFocus?.isConnected)popupReturnFocus.focus();
      popupReturnFocus=null;
    },220);
    resolve(result);
  }
  function openPopup(title,heading,message,{confirmText="OK",cancel=false,danger=false}={}){
    if(popupResolve)finishPopup(false);
    if(popupCloseTimer!==null){clearTimeout(popupCloseTimer);popupCloseTimer=null;}
    if(popup.hidden){popupReturnFocus=document.activeElement;popupOverflow=document.body.style.overflow;}
    popupTitle.textContent=title;popupContent.replaceChildren();popupFooter.replaceChildren();
    if(heading){const h=document.createElement("h3");h.textContent=heading;popupContent.append(h);}
    if(message){const p=document.createElement("p");p.textContent=message;popupContent.append(p);}
    const add=(label,primary,action)=>{const btn=document.createElement("button");btn.type="button";btn.textContent=label;
      btn.className=primary?"popup-confirm"+(danger?" settings-danger":""):"popup-cancel";
      btn.addEventListener("click",action);popupFooter.append(btn);return btn;};
    const cancelButton=cancel?add("Cancel",false,()=>finishPopup(false)):null;
    const confirmButton=add(confirmText,true,()=>finishPopup(true));
    popup.hidden=false;document.body.style.overflow="hidden";
    const generation=++popupGeneration;
    requestAnimationFrame(()=>{if(generation===popupGeneration&&popupResolve){popup.classList.add("active");(cancelButton||confirmButton).focus();}});
    return new Promise(resolve=>{popupResolve=resolve;});
  }
  popupClose.addEventListener("click",()=>finishPopup(false));
  popup.addEventListener("click",event=>{if(event.target===popup)finishPopup(false);});
  document.addEventListener("keydown",event=>{
    if(popup.hidden||!popupResolve)return;
    if(event.key==="Escape"){event.preventDefault();finishPopup(false);}
    if(event.key==="Tab"){
      const targets=[...popup.querySelectorAll("button:not([hidden])")].filter(e=>!e.disabled);
      if(!targets.length)return;
      const first=targets[0],last=targets[targets.length-1];
      if(!popup.contains(document.activeElement)){event.preventDefault();(event.shiftKey?last:first).focus();}
      else if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
  });
  // Only known, non-authentication app storage keys are portable. Never copy
  // all of localStorage: Supabase auth, API/session tokens and third-party data
  // are intentionally excluded.
  const BACKUP_FORMAT="mohamed-website-backup",BACKUP_VERSION=1;
  const stringPreferences={
    "site-effects":["full","low"],"site-cursor":["on","off"],"custom-cursor":["on","off"],
    "site-quotes":["on","off"],"site-game-layout":["cases","compact"],
    "site-forum-sort":["newest","oldest","top"],"site-youtube-order":["relevance","date","viewCount"],
    "site-youtube-comments":["relevance","time"]
  };
  const AI_SETTINGS="ai-settings-v1",CHAT_STORE="gemini-chats-v2",OLD_CHAT="gemini-chat-v1";
  const BACKUP_KEYS=[...Object.keys(stringPreferences),AI_SETTINGS,CHAT_STORE,OLD_CHAT,TOOL_KEY,TOOL_PREF_KEY];
  const RESET_KEYS=[...BACKUP_KEYS,"forumUsername"];
  const MAX_BACKUP_BYTES=24*1024*1024;
  const object=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
  const string=value=>typeof value==="string";
  const finite=value=>typeof value==="number"&&Number.isFinite(value);
  const nullableId=value=>value===null||string(value);
  const validId=value=>string(value)&&value.length>0;
  const arrayOf=(values,test)=>Array.isArray(values)&&values.every(test);
  const allStrings=(value,keys)=>object(value)&&keys.every(k=>string(value[k]));
  const safeTree=(value,depth=0)=>{
    if(depth>32)return false;
    if(value===null||string(value)||typeof value==="boolean"||finite(value))return true;
    if(Array.isArray(value))return value.every(v=>safeTree(v,depth+1));
    return object(value)&&Object.keys(value).every(k=>!["__proto__","prototype","constructor"].includes(k)&&safeTree(value[k],depth+1));
  };
  const inRange=(n,min,max)=>finite(n)&&n>=min&&n<=max;
  const validMinutes=m=>object(m)&&inRange(m.work,1,180)&&inRange(m.short,1,60)&&inRange(m.long,1,120);
  const validRecord=r=>object(r)&&["user","model","assistant"].includes(r.role)&&string(r.text)
    &&["sources","images","places","attachments"].every(k=>r[k]==null||arrayOf(r[k],object))
    &&(r.reply==null||object(r.reply)||string(r.reply));
  function validateValue(key,raw){
    if(!string(raw))return false;
    if(Object.hasOwn(stringPreferences,key))return stringPreferences[key].includes(raw);
    let p;try{p=JSON.parse(raw);}catch{return false;}
    if(!safeTree(p))return false;
    if(key===AI_SETTINGS)return object(p);
    if(key===CHAT_STORE)return object(p)&&nullableId(p.activeId??null)&&arrayOf(p.chats,c=>
      object(c)&&validId(c.id)&&string(c.title)&&finite(c.updated)&&arrayOf(c.records,validRecord));
    if(key===OLD_CHAT)return arrayOf(p,validRecord);
    if(key===TOOL_PREF_KEY)return object(p)&&["9","upper"].includes(p.gradeLevel)&&string(p.dayOff)
      &&typeof p.sound==="boolean"&&validMinutes(p.minutes)&&inRange(p.examGoal,1,30)&&inRange(p.creditGoal,1,200);
    if(key===TOOL_KEY){
      if(!object(p))return false;
      // Validate record structures used by the calculators and editors.
      const tests={
        gpa:c=>allStrings(c,["id","name","grade","credits","level"]),
        decks:d=>allStrings(d,["id","name"])&&arrayOf(d.cards,c=>allStrings(c,["id","question","answer"])&&typeof c.mastered==="boolean"),
        tasks:t=>allStrings(t,["id","title","subject","date","priority"])&&typeof t.done==="boolean",
        notes:n=>allStrings(n,["id","title","subject","body"])&&finite(n.updated),
        exams:e=>allStrings(e,["id","name","score","date","status"])
      };
      if(!Object.entries(tests).every(([k,test])=>p[k]===undefined||arrayOf(p[k],test)))return false;
      if(p.grade!==undefined&&!allStrings(p.grade,["current","weight","target"]))return false;
      if(p.focus!==undefined){const f=p.focus;if(!object(f)||!["work","short","long"].includes(f.mode)||!validMinutes(f.minutes)
        ||!inRange(f.remaining,0,180*60000)||!(f.end===null||finite(f.end))||!inRange(f.count,0,1e9)||typeof f.finished!=="boolean")return false;}
      if(p.examGoal!==undefined&&!inRange(p.examGoal,1,30))return false;
      if(p.creditGoal!==undefined&&!inRange(p.creditGoal,1,200))return false;
      if(p.earnedCredits!==undefined&&!inRange(p.earnedCredits,0,200))return false;
      return true;
    }
    return false;
  }
  function parseBackup(text){
    let backup;
    try{backup=JSON.parse(text);}catch{throw new Error("The selected file is not valid JSON.");}
    if(!object(backup)||backup.format!==BACKUP_FORMAT||backup.version!==BACKUP_VERSION||!object(backup.entries))
      throw new Error("This is not a supported website backup. Choose a JSON file created by Download backup.");
    const entries=backup.entries;
    for(const key of Object.keys(entries)){
      if(!BACKUP_KEYS.includes(key)||!validateValue(key,entries[key]))throw new Error("The backup contains invalid or unsupported data ("+key+"). No data was changed.");
    }
    return entries;
  }
  function snapshot(keys){
    const entries=Object.create(null);
    for(const key of keys){const raw=localStorage.getItem(key);if(raw!==null)entries[key]=raw;}
    return entries;
  }
  // Roll back on quota or storage errors; unrelated keys are never touched.
  function replaceData(keys,entries){
    const original=snapshot(keys);
    try{for(const k of keys)localStorage.removeItem(k);for(const k of keys)if(Object.hasOwn(entries,k))localStorage.setItem(k,entries[k]);}
    catch(error){
      try{for(const k of keys)localStorage.removeItem(k);for(const k of Object.keys(original))localStorage.setItem(k,original[k]);}
      catch{throw new Error("Storage failed and the previous data could not be fully restored. Keep your backup file.");}
      throw new Error("The browser could not save the change. Previous data was restored. Check available browser storage.");
    }
  }
  function downloadBackup(){
    const entries=snapshot(BACKUP_KEYS);
    const backup={format:BACKUP_FORMAT,version:BACKUP_VERSION,createdAt:new Date().toISOString(),entries};
    const url=URL.createObjectURL(new Blob([JSON.stringify(backup,null,2)],{type:"application/json"}));
    const link=document.createElement("a");link.href=url;link.download="mohamed-website-backup-"+toolToday()+".json";
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  function refreshAfterChange(){location.hash="backup";location.reload();}
  const filePicker=$("backup-file");
  let backupBusy=false;
  $("backup-export").addEventListener("click",async()=>{
    if(backupBusy)return;backupBusy=true;
    try{downloadBackup();await openPopup("Backup","Backup created","Your backup download was started. Keep this file private: it may contain AI chats and study notes.");}
    catch(error){await openPopup("Backup","Could not create backup",error.message||"Browser storage is not available.");}
    finally{backupBusy=false;}
  });
  $("backup-import").addEventListener("click",()=>{if(!backupBusy){filePicker.value="";filePicker.click();}});
  filePicker.addEventListener("change",async()=>{
    const file=filePicker.files?.[0];filePicker.value="";if(!file||backupBusy)return;
    backupBusy=true;
    try{
      if(file.size>MAX_BACKUP_BYTES)throw new Error("The backup file is too large.");
      const entries=parseBackup(await file.text());
      const ok=await openPopup("Restore backup","Replace saved website data?",
        "This will replace your current website preferences, AI chats and academic records with the data in the backup. Items missing from the backup will be removed.\n\nClose other tabs of this website first so old pages cannot overwrite the restored data. Remote forum accounts and browser permissions are unaffected.",
        {confirmText:"Restore backup",cancel:true});
      if(!ok)return;
      replaceData(BACKUP_KEYS,entries);
      await openPopup("Backup restored","Restore complete","Your saved data has been restored. Settings will now reload.");
      refreshAfterChange();
    }catch(error){await openPopup("Restore backup","Restore failed",error.message||"Unable to read the backup.");}
    finally{backupBusy=false;}
  });
  $("tools-clear").addEventListener("click",async()=>{
    if(backupBusy)return;backupBusy=true;
    try{
      const ok=await openPopup("Clear website data","Permanently delete all local data?",
        "This deletes saved AI chats, notes, flashcards, assignments, grades, exam records, timer history, and all known website preferences on this browser. The website returns to its defaults.\n\nClose other website tabs first. Download a backup if you want to keep your data. Remote forum posts, accounts and login credentials are not deleted.",
        {confirmText:"Clear everything",cancel:true,danger:true});
      if(!ok)return;
      replaceData(RESET_KEYS,Object.create(null));
      await openPopup("Website data cleared","All local data cleared","Your website preferences and saved data have been cleared. Settings will now reload.");
      refreshAfterChange();
    }catch(error){await openPopup("Clear website data","Could not clear data",error.message||"Browser storage is unavailable.");}
    finally{backupBusy=false;}
  });

  selectSection();
})();
