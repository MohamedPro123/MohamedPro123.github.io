/* Central preferences, persistent across pages; remote account actions use the existing forum session. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const ui=window.SiteUI;
  const status=$("settings-status");
  function announce(text,error=false,target=status){target.textContent=text;target.classList.toggle("error",error);}
  const sections=["general","index","ai","forum","games","youtube"];
  let forumProfile=null,forumLoading=false,forumLoaded=false;
  function selectSection(){
    const hash=location.hash.slice(1), section=sections.includes(hash)?hash:"general";
    sections.forEach(id=>{$("section-"+id).hidden=id!==section;});
    document.querySelectorAll(".settings-sidebar [data-section]").forEach(a=>{if(a.dataset.section===section)a.setAttribute("aria-current","true");else a.removeAttribute("aria-current");});
    announce("");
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
