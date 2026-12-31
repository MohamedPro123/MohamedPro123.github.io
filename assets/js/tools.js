/* Academic Tools — no external API or backend. All data is browser-local. */
(() => {
"use strict";
const $ = id => document.getElementById(id);
const $$ = selector => [...document.querySelectorAll(selector)];
const node = (tag, cls, text) => {const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const id = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+Math.random().toString(36).slice(2);
const KEY="academic-tools-v1";
const emptyState = () => ({gpa:[{id:id(),name:"",grade:"",credits:"1",level:"regular"}], grade:{current:"82",weight:"30",target:"85"}, focus:{mode:"work",minutes:{work:25,short:5,long:15},remaining:1500000,end:null,count:0,finished:false},deckId:null,decks:[],tasks:[],notes:[],noteId:null,exams:[],examGoal:5,earnedCredits:0,creditGoal:44,gradeLevel:"upper",dayOff:""});
let state=emptyState();
try {const raw=JSON.parse(localStorage.getItem(KEY)||"null");if(raw&&typeof raw==="object"){state={...state,...raw};for(const key of ["gpa","decks","tasks","notes","exams"])if(!Array.isArray(state[key]))state[key]=[];state.focus={...emptyState().focus,...raw.focus,minutes:{...emptyState().focus.minutes,...raw.focus?.minutes}};}} catch {}
const PREF_KEY="academic-tools-preferences-v1";
function readToolPreferences(){
  try{const p=JSON.parse(localStorage.getItem(PREF_KEY)||"{}");return p&&typeof p==="object"&&!Array.isArray(p)?p:{};}catch{return {};}
}
let prefs=readToolPreferences();
function applySchedulePreferences(){
  if(prefs.gradeLevel==="9"||prefs.gradeLevel==="upper")state.gradeLevel=prefs.gradeLevel;
  if(typeof prefs.dayOff==="string")state.dayOff=prefs.dayOff;
  if(Number.isFinite(prefs.examGoal))state.examGoal=Math.min(30,Math.max(1,Math.round(prefs.examGoal)));
  if(Number.isFinite(prefs.creditGoal))state.creditGoal=Math.min(200,Math.max(1,Math.round(prefs.creditGoal*2)/2));
}
applySchedulePreferences();
let saveTimer;
function save(){clearTimeout(saveTimer);saveTimer=null;try{localStorage.setItem(KEY,JSON.stringify(state));$("tools-storage-status").textContent="Your entries are saved in this browser, not on a server. On a shared device, avoid entering private information.";if($("note-status").textContent==="Autosaving…")text("note-status","Saved locally");}catch{ $("tools-storage-status").textContent="Storage is unavailable or full. Changes may not survive a reload. Export your data before leaving.";if($("note-status").textContent==="Autosaving…")text("note-status","Not saved — storage unavailable");}}
function scheduleSave(){clearTimeout(saveTimer);saveTimer=setTimeout(save,220);}
window.addEventListener("pagehide",()=>{if(saveTimer)save();});
const text=(key,value)=>{$(key).textContent=value;};
const number=(value)=>value!==""&&value!==null&&value!==undefined&&Number.isFinite(Number(value))?Number(value):NaN;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const makeBtn=(label,fn,kind="")=>{const b=node("button","tool-button "+kind,label);b.type="button";b.addEventListener("click",fn);return b;};
const emptyList=(parent,message)=>parent.append(node("p","tools-empty",message));
function progress(key,value){const p=$(key), v=clamp(Number(value)||0,0,100);p.firstElementChild.style.width=v+"%";p.setAttribute("aria-valuenow",String(Math.round(v)));}
function download(name,value,type="text/plain"){const url=URL.createObjectURL(new Blob([value],{type}));const a=node("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function rowBase(title,detail){const row=node("div","tools-list-row"), desc=node("div","tools-list-copy"), actions=node("div","row-actions");desc.append(node("strong","",title),node("small","",detail));row.append(desc,actions);return {row,actions,desc};}
const localDateFormatter=new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"});
const localTimeFormatter=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23",weekday:"short"});
const parts=(formatter,date)=>Object.fromEntries(formatter.formatToParts(date).map(p=>[p.type,p.value]));
function today(date=new Date()){const p=parts(localDateFormatter,date);return p.year+"-"+p.month+"-"+p.day;}
const formatDate=s=>s?new Date(s+"T12:00:00Z").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"}):"No due date";
const dateIsValid=s=>!s||/^\d{4}-\d{2}-\d{2}$/.test(s);

// Fallback for the original shared main.js until Tools is added to navItems.
const mainNav=document.querySelector("#site-header .site-nav");
if(mainNav&&!mainNav.querySelector('a[href="tools.html"]')){
 const link=node("a","","Tools");link.href="tools.html";link.setAttribute("aria-current","page");
 const settingsLink=mainNav.querySelector('a[href="settings.html"]');
 mainNav.insertBefore(link,settingsLink||null);
}
// Navigation: browser hash links and keyboard-accessible ordinary buttons.
function selectTool(name,writeHash=false){if(!$("tool-"+name))name="gpa";$$(".tool-panel").forEach(e=>e.hidden=e.id!=="tool-"+name);$$("[data-tool]").forEach(b=>{if(b.dataset.tool===name)b.setAttribute("aria-current","true");else b.removeAttribute("aria-current");});if(writeHash)history.replaceState(null,"","#"+name);if(name==="planner")renderPlanner();if(name==="focus")renderFocus();}
$$("[data-tool]").forEach(b=>b.addEventListener("click",()=>selectTool(b.dataset.tool,true)));
window.addEventListener("hashchange",()=>selectTool(location.hash.slice(1)));

// Regular school day, measured in America/New_York regardless of device timezone.
const SCHEDULE=[[1,490,535],[2,538,583],[3,586,631],[4,634,679],[5,682,727],[6,730,774],[7,777,822],[8,825,870],[9,873,918]];
const timeLabel=m=>{const hr=Math.floor(m/60);return (hr%12||12)+":"+String(m%60).padStart(2,"0")+" "+(hr>=12?"PM":"AM");};
const rangeLabel=p=>timeLabel(p[1])+" – "+timeLabel(p[2]);
function clock(ms){const secs=Math.max(0,Math.ceil(ms/1000));return String(Math.floor(secs/60)).padStart(2,"0")+":"+String(secs%60).padStart(2,"0");}
function periodInfo(date,grade,dayOff){
 const p=parts(localTimeFormatter,date), t=Number(p.hour)*60+Number(p.minute)+Number(p.second)/60;
 const schedule=grade==="9"?SCHEDULE:SCHEDULE.slice(0,8);
 const last=schedule.at(-1), first=schedule[0], next=schedule.find(x=>t<x[1]), active=schedule.find(x=>t>=x[1]&&t<x[2]);
 if(["Sat","Sun"].includes(p.weekday)||dayOff===today(date))return {title:"No regular classes",description:["Sat","Sun"].includes(p.weekday)?"It’s the weekend.":"Marked as a no-class day.",clock:"—",caption:"Regular schedule paused",range:"No classes scheduled",next:"Check the official school calendar",percent:0,active:null};
 if(active){const after=schedule.find(x=>x[0]===active[0]+1);return {title:"Period "+active[0],description:active[0]===9?"9th-grade period is in progress.":"Class is in progress.",clock:clock((active[2]-t)*60000),caption:"Remaining in this period",range:rangeLabel(active),next:after?"Next: Period "+after[0]+" at "+timeLabel(after[1]):"Last period of the regular day",percent:(t-active[1])/(active[2]-active[1])*100,active:active[0]};}
 if(t<first[1])return {title:"Before school",description:"The regular school day hasn’t started.",clock:clock((first[1]-t)*60000),caption:"Until first period",range:"Period 1 · "+rangeLabel(first),next:"First bell at "+timeLabel(first[1]),percent:0,active:null};
 if(next)return {title:"Passing period",description:"Between classes",clock:clock((next[1]-t)*60000),caption:"Until next class",range:timeLabel(next[1]-3)+" – "+timeLabel(next[1]),next:"Next: Period "+next[0]+" at "+timeLabel(next[1]),percent:(t-(next[1]-3))/3*100,active:null};
 return {title:t>=920?"School day over":"Dismissal",description:t>=920?"All regular periods have ended.":"Your last regular period has ended.",clock:"00:00",caption:"No class time remaining",range:"Last period ended at "+timeLabel(last[2]),next:"Next regular school day begins at 8:10 AM",percent:100,active:null};
}

function renderSchedule(){const tbody=$("schedule-body");tbody.replaceChildren();for(const p of SCHEDULE){const tr=node("tr");tr.dataset.period=p[0];tr.append(node("td","",p[0]===9?"Period 9 (9th grade only)":"Period "+p[0]),node("td","",rangeLabel(p)),node("td","",p[2]-p[1]+" min"));tbody.append(tr);}}
let lastActive;
function renderPeriod(date=new Date()){const result=periodInfo(date,state.gradeLevel,state.dayOff);text("period-heading",result.title);text("period-description",result.description);text("period-clock",result.clock);text("period-caption",result.caption);text("period-range",result.range);text("period-percent",Math.round(clamp(result.percent,0,100))+"%");text("period-next",result.next);text("period-now",date.toLocaleTimeString("en-US",{timeZone:"America/New_York",hour:"numeric",minute:"2-digit",second:"2-digit"})+" ET");progress("period-progress",result.percent);text("period-grade-label",state.gradeLevel==="9"?"Grade 9":"Grades 10–12");if(lastActive!==result.active){$$("#schedule-body tr").forEach(r=>r.classList.toggle("current-period",Number(r.dataset.period)===result.active));lastActive=result.active;}}
renderSchedule();renderPeriod();

// GPA: transparent, illustrative 4.0 scale, credit-weighted.
const GRADES={"A+":4,A:4,"A-":3.7,"B+":3.3,B:3,"B-":2.7,"C+":2.3,C:2,"C-":1.7,"D+":1.3,D:1,F:0};
function gradePoint(raw){const s=String(raw??"").trim().toUpperCase().replace(/−/g,"-");if(!s)return NaN;if(Object.hasOwn(GRADES,s))return GRADES[s];const n=number(s.replace(/%$/,""));if(!Number.isFinite(n)||n<0||n>100)return NaN;for(const [threshold,value] of [[93,4],[90,3.7],[87,3.3],[83,3],[80,2.7],[77,2.3],[73,2],[70,1.7],[67,1.3],[65,1],[0,0]])if(n>=threshold)return value;return NaN;}
function calculateGpa(courses){let total=0,unweighted=0,weighted=0;for(const c of courses){const pts=gradePoint(c.grade), credits=number(c.credits);if(!Number.isFinite(pts)||!Number.isFinite(credits)||credits<=0||credits>100)continue;const bonus=pts>0?({honors:.5,ap:1}[c.level]||0):0;total+=credits;unweighted+=credits*pts;weighted+=credits*(pts+bonus);}return {total,unweighted:total?unweighted/total:null,weighted:total?weighted/total:null};}
function renderGpaStats(){const r=calculateGpa(state.gpa);text("gpa-unweighted",r.unweighted===null?"—":r.unweighted.toFixed(2));text("gpa-weighted",r.weighted===null?"—":r.weighted.toFixed(2));text("gpa-credits",Number(r.total.toFixed(2)).toString());}
function renderGpa(){const tbody=$("gpa-rows");tbody.replaceChildren();
for(const c of state.gpa){const tr=node("tr");for(const [key,label,type,placeholder] of [["name","Course name","text","Course name"],["grade","Grade","text","A− or 90"],["credits","Credits","number","1"]]){const td=node("td"),input=node("input");input.type=type;input.value=c[key];input.placeholder=placeholder;input.setAttribute("aria-label",label);if(type==="number"){input.min=".01";input.max="100";input.step="any";}else input.maxLength=key==="name"?100:10;input.addEventListener("input",()=>{c[key]=input.value;if(key==="grade")input.setAttribute("aria-invalid",String(!!input.value&&!Number.isFinite(gradePoint(input.value))));scheduleSave();renderGpaStats();});td.append(input);tr.append(td);}
 const td=node("td"),select=node("select");select.setAttribute("aria-label","Course level");for(const [value,label]of [["regular","Regular"],["honors","Honors (+0.5)"],["ap","AP/IB (+1.0)"]]){const opt=node("option","",label);opt.value=value;select.append(opt);}select.value=c.level;select.addEventListener("change",()=>{c.level=select.value;save();renderGpaStats();});td.append(select);tr.append(td);const actions=node("td");actions.append(makeBtn("×",()=>{state.gpa=state.gpa.filter(x=>x.id!==c.id);save();renderGpa();},"danger"));actions.firstElementChild.setAttribute("aria-label","Remove "+(c.name||"course"));tr.append(actions);tbody.append(tr);}
 if(!state.gpa.length){const tr=node("tr"),td=node("td","tools-muted","No courses yet. Add one to calculate your GPA.");td.colSpan=5;tr.append(td);tbody.append(tr);}renderGpaStats();}
$("gpa-add").addEventListener("click",()=>{state.gpa.push({id:id(),name:"",grade:"",credits:"1",level:"regular"});save();renderGpa();$("gpa-rows").lastElementChild.querySelector("input")?.focus();});
$("gpa-clear").addEventListener("click",()=>{if(state.gpa.length&&confirm("Clear all GPA courses?")){state.gpa=[];save();renderGpa();}});
renderGpa();

function requiredGrade(current,weight,target){if(![current,weight,target].every(Number.isFinite)||current<0||current>100||target<0||target>100||weight<=0||weight>100)return null;return (target-current*(1-weight/100))/(weight/100);}
function renderGrade(){const current=number($("grade-current").value),weight=number($("grade-weight").value),target=number($("grade-target").value),r=requiredGrade(current,weight,target),box=$("grade-result").parentElement;box.classList.toggle("impossible",r!==null&&r>100);if(r===null){text("grade-result","—");text("grade-explanation","Enter valid percentages and a remaining weight above zero.");return;}text("grade-result",Math.max(0,r).toFixed(2)+"%");text("grade-explanation",r>100?"Your target is not reachable through this remaining work alone.":r<=0?"Your target is already secured under these assumptions.":`A score of ${r.toFixed(2)}% on the remaining ${weight}% of your course would produce a final grade of ${target}%.`);}
for(const k of ["current","weight","target"]){$("grade-"+k).value=state.grade[k]??"";$("grade-"+k).addEventListener("input",e=>{state.grade[k]=e.target.value;scheduleSave();renderGrade();});}
$("grade-form").addEventListener("submit",e=>{e.preventDefault();renderGrade();});renderGrade();

// Focus timer. Absolute deadline prevents drift in background tabs.
const f=state.focus;
const modeLabels={work:"Focus session",short:"Short break",long:"Long break"};
const maxMinutes={work:180,short:60,long:120};
const originalTitle=document.title;
let audioContext=null;
function prepareAudio(){
  if(readToolPreferences().sound===false)return;
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    if(!audioContext||audioContext.state==="closed")audioContext=new Audio();
    if(audioContext.state!=="running")audioContext.resume().catch(()=>{});
  }catch{}
}
function playFinishSound(){
  if(readToolPreferences().sound===false||!audioContext||audioContext.state!=="running")return;
  try{
    // Short two-tone alert; no audio download or remote API.
    const start=audioContext.currentTime+.04;
    for(const [offset,hz] of [[0,760],[.25,1020],[.62,760],[.87,1020]]){
      const oscillator=audioContext.createOscillator(),gain=audioContext.createGain(),at=start+offset;
      oscillator.type="sine";oscillator.frequency.value=hz;
      gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(.18,at+.025);
      gain.gain.exponentialRampToValueAtTime(.001,at+.22);
      oscillator.connect(gain);gain.connect(audioContext.destination);oscillator.start(at);oscillator.stop(at+.24);
    }
  }catch{}
}
function updateFocusTitle(){const title=f.finished?"timer finished":originalTitle;if(document.title!==title)document.title=title;}
function configuredMinutes(){
  const result={...f.minutes};
  for(const k of Object.keys(maxMinutes)){
    const n=prefs.minutes?.[k];
    if(Number.isFinite(n))result[k]=clamp(Math.round(n),1,maxMinutes[k]);
  }
  return result;
}
function applyFocusPreferences(force=false){
  const idle=f.end===null&&!f.finished&&f.remaining===focusDuration();
  const next=configuredMinutes();
  if(force||idle||f.finished){
    f.minutes=next;
    if(idle||force)f.remaining=focusDuration();
  }
  text("focus-duration-label", "Focus: "+next.work+" min · Short break: "+next.short+" min · Long break: "+next.long+" min");
}
applyFocusPreferences();
function focusDuration(){return f.minutes[f.mode]*60000;}
function finishFocus(now=Date.now()){if(f.end!==null&&now>=f.end){f.remaining=0;f.end=null;f.finished=true;if(f.mode==="work")f.count++;save();updateFocusTitle();playFinishSound();}}
function focusRemaining(now=Date.now()){return f.end===null?f.remaining:Math.max(0,f.end-now);}
function renderFocus(now=Date.now()){finishFocus(now);const remaining=focusRemaining(now);text("focus-mode-label",modeLabels[f.mode]);text("focus-display",clock(remaining));text("focus-count",f.count);text("focus-toggle",f.end!==null?"Pause":f.finished?"Start again":remaining<focusDuration()?"Resume":"Start");text("focus-status",f.finished?(f.mode==="work"?"Session complete. Time for a break!":"Break complete. Ready to focus?"):f.end!==null?"Timer running":remaining<focusDuration()?"Paused":"Ready to start");progress("focus-progress",100*(1-remaining/focusDuration()));$$("[data-focus]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.focus===f.mode)));updateFocusTitle();}
function resetFocus(){f.end=null;f.finished=false;applyFocusPreferences(true);f.remaining=focusDuration();save();renderFocus();}
$$("[data-focus]").forEach(b=>b.addEventListener("click",()=>{if(b.dataset.focus===f.mode)return;if(f.end!==null&&!confirm("Stop the current timer and switch modes?"))return;f.mode=b.dataset.focus;resetFocus();}));
$("focus-toggle").addEventListener("click",()=>{prepareAudio();finishFocus();if(f.end!==null){f.remaining=focusRemaining();f.end=null;}else {applyFocusPreferences();if(f.finished||f.remaining<=0){f.finished=false;applyFocusPreferences(true);}f.end=Date.now()+f.remaining;}save();renderFocus();});
$("focus-reset").addEventListener("click",resetFocus);renderFocus();
document.addEventListener("pointerdown",()=>{if(f.end!==null)prepareAudio();});

// Flashcards
let cardIndex=0,flipped=false,editCard=null;
const getDeck=()=>state.decks.find(d=>d.id===state.deckId);
function resetCardEditor(){editCard=null;$("flash-form").reset();text("flash-save","+ Add card");$("flash-cancel").hidden=true;}
function renderFlashList(deck){const list=$("flash-list");list.replaceChildren();if(!deck.cards.length)emptyList(list,"No cards yet.");for(const c of deck.cards){const {row,actions}=rowBase(c.question,c.answer);actions.append(makeBtn("Edit",()=>{editCard=c.id;$("flash-question").value=c.question;$("flash-answer").value=c.answer;text("flash-save","Save changes");$("flash-cancel").hidden=false;$("flash-question").focus();}),makeBtn("Delete",()=>{if(confirm("Delete this flashcard?")){deck.cards=deck.cards.filter(x=>x.id!==c.id);if(editCard===c.id)resetCardEditor();cardIndex=0;flipped=false;save();renderFlash();}},"danger"));list.append(row);}}
function renderFlash(){const select=$("deck-select");select.replaceChildren();if(!getDeck()&&state.decks.length)state.deckId=state.decks[0].id;for(const d of state.decks){const opt=node("option","",d.name);opt.value=d.id;select.append(opt);}select.value=state.deckId??"";const deck=getDeck();$("deck-controls").hidden=!deck;$("flash-work").hidden=!deck;$("flash-empty").hidden=!!deck;if(!deck)return;
cardIndex=clamp(cardIndex,0,Math.max(0,deck.cards.length-1));const c=deck.cards[cardIndex];text("flash-count",c?`Card ${cardIndex+1} of ${deck.cards.length}`:"0 cards");text("flash-known",deck.cards.filter(x=>x.mastered).length+" mastered");text("flash-side",flipped?"ANSWER":"QUESTION");text("flash-text",c?(flipped?c.answer:c.question):"Add your first card below");text("flash-hint",c?(flipped?"Click to show question":"Click to reveal the answer"):"");$("flash-card").classList.toggle("answer",flipped);for(const k of ["flash-card","flash-master","flash-prev","flash-next","flash-shuffle"])$(k).disabled=!c||(k==="flash-prev"&&cardIndex===0)||(k==="flash-next"&&cardIndex>=deck.cards.length-1)||(k==="flash-shuffle"&&deck.cards.length<2);text("flash-master",c?.mastered?"Mark for review":"Mark mastered");renderFlashList(deck);}
$("deck-form").addEventListener("submit",e=>{e.preventDefault();const name=$("deck-name").value.trim();if(!name)return;const deck={id:id(),name,cards:[]};state.decks.push(deck);state.deckId=deck.id;cardIndex=0;flipped=false;e.target.reset();resetCardEditor();save();renderFlash();});
$("deck-select").addEventListener("change",e=>{state.deckId=e.target.value;cardIndex=0;flipped=false;resetCardEditor();save();renderFlash();});
$("deck-delete").addEventListener("click",()=>{const d=getDeck();if(!d||!confirm('Delete "'+d.name+'" and all its flashcards?'))return;state.decks=state.decks.filter(x=>x.id!==d.id);state.deckId=state.decks[0]?.id??null;cardIndex=0;flipped=false;resetCardEditor();save();renderFlash();});
$("flash-form").addEventListener("submit",e=>{e.preventDefault();const deck=getDeck(),question=$("flash-question").value.trim(),answer=$("flash-answer").value.trim();if(!deck||!question||!answer)return;const card=deck.cards.find(c=>c.id===editCard);if(card){card.question=question;card.answer=answer;card.mastered=false;cardIndex=deck.cards.indexOf(card);}else{deck.cards.push({id:id(),question,answer,mastered:false});cardIndex=deck.cards.length-1;}flipped=false;resetCardEditor();save();renderFlash();});
$("flash-cancel").addEventListener("click",resetCardEditor);
$("flash-card").addEventListener("click",()=>{flipped=!flipped;renderFlash();});
$("flash-prev").addEventListener("click",()=>{cardIndex--;flipped=false;renderFlash();});
$("flash-next").addEventListener("click",()=>{cardIndex++;flipped=false;renderFlash();});
$("flash-master").addEventListener("click",()=>{const c=getDeck()?.cards[cardIndex];if(c){c.mastered=!c.mastered;save();renderFlash();}});
$("flash-shuffle").addEventListener("click",()=>{const deck=getDeck();if(!deck)return;for(let i=deck.cards.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck.cards[i],deck.cards[j]]=[deck.cards[j],deck.cards[i]];}cardIndex=0;flipped=false;save();renderFlash();});
renderFlash();

// Assignments
let editTask=null;
function resetTask(){editTask=null;$("planner-form").reset();text("assignment-save","+ Add assignment");$("assignment-cancel").hidden=true;}
function renderPlanner(){const date=today(),filter=$("planner-filter").value,list=$("planner-list");list.replaceChildren();const overdue=t=>!t.done&&t.date&&t.date<date;text("planner-open",state.tasks.filter(t=>!t.done).length);text("planner-today",state.tasks.filter(t=>!t.done&&t.date===date).length);text("planner-done",state.tasks.filter(t=>t.done).length);const visible=state.tasks.filter(t=>filter==="all"||(filter==="open"&&!t.done)||(filter==="done"&&t.done)||(filter==="overdue"&&overdue(t))).sort((a,b)=>Number(a.done)-Number(b.done)||(a.date||"9999").localeCompare(b.date||"9999")||({high:0,normal:1,low:2}[a.priority]??1)-({high:0,normal:1,low:2}[b.priority]??1));
if(!visible.length)emptyList(list,"No assignments in this view.");
for(const t of visible){const {row,actions,desc}=rowBase(t.title,[t.subject,t.date?(overdue(t)?"Overdue · ":"Due ")+formatDate(t.date):"No due date",t.priority!=="normal"?t.priority+" priority":""].filter(Boolean).join(" · "));row.classList.toggle("done",t.done);row.classList.toggle("overdue",!!overdue(t));row.classList.toggle("high",t.priority==="high");const check=node("input");check.type="checkbox";check.checked=t.done;check.setAttribute("aria-label","Mark "+t.title+" complete");check.addEventListener("change",()=>{t.done=check.checked;save();renderPlanner();});row.insertBefore(check,desc);actions.append(makeBtn("Edit",()=>{editTask=t.id;$("assignment-title").value=t.title;$("assignment-subject").value=t.subject;$("assignment-date").value=t.date;$("assignment-priority").value=t.priority;text("assignment-save","Save changes");$("assignment-cancel").hidden=false;$("assignment-title").focus();}),makeBtn("Delete",()=>{if(confirm("Delete this assignment?")){state.tasks=state.tasks.filter(x=>x.id!==t.id);if(editTask===t.id)resetTask();save();renderPlanner();}},"danger"));list.append(row);}}
$("planner-form").addEventListener("submit",e=>{e.preventDefault();const title=$("assignment-title").value.trim(),date=$("assignment-date").value;if(!title||!dateIsValid(date))return;const data={title,subject:$("assignment-subject").value.trim(),date,priority:$("assignment-priority").value};const old=state.tasks.find(t=>t.id===editTask);if(old)Object.assign(old,data);else state.tasks.push({id:id(),done:false,...data});resetTask();save();renderPlanner();});
$("assignment-cancel").addEventListener("click",resetTask);
$("planner-filter").addEventListener("change",renderPlanner);
$("planner-clear").addEventListener("click",()=>{if(state.tasks.some(t=>t.done)&&confirm("Delete all completed assignments?")){if(state.tasks.some(t=>t.done&&t.id===editTask))resetTask();state.tasks=state.tasks.filter(t=>!t.done);save();renderPlanner();}});
renderPlanner();

// Citations: basic single-author templates, formatted safely as text and italic DOM nodes.
function dateParts(raw){const s=raw.trim();if(/^\d{4}$/.test(s))return {year:s,full:s,mla:s};if(/^\d{4}-\d{2}-\d{2}$/.test(s)){const d=new Date(s+"T12:00:00Z");if(!Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s){const year=s.slice(0,4),month=d.toLocaleString("en-US",{month:"long",timeZone:"UTC"}),day=d.getUTCDate(),abbr=({"January":"Jan.","February":"Feb.","March":"Mar.","April":"Apr.","August":"Aug.","September":"Sept.","October":"Oct.","November":"Nov.","December":"Dec."}[month]||month);return {year,full:year+", "+month+" "+day,mla:day+" "+abbr+" "+year,chicago:month+" "+day+", "+year};}}return null;}
function citeAuthor(raw,style){const s=raw.trim();if(!s)return "";const [last,...rest]=s.split(",");const given=rest.join(",").trim();if(style!=="apa"||!given)return s;return last.trim()+", "+given.split(/[\s-]+/).filter(Boolean).map(x=>x[0].toUpperCase()+".").join(" ");}
function buildCitation(data){
 const {style,type,title,container,volume,issue,pages,url}=data,author=citeAuthor(data.author,style),date=data.date?dateParts(data.date):null;
 const out=[],push=(v,italic=false)=>{if(v)out.push({v,italic});},append=(value,suffix="",italic=false)=>{if(value){push(value,italic);push(suffix);}},period=(value)=>value?/[.!?]$/.test(value)?value+" ":value+". ":"";
 const quotedTitle=()=>'"'+title+(/[.!?]$/.test(title)?"":".")+'" ';
 const tailUrl=()=>{if(url)push(url+(style==="apa"?"":"."));};
 if(style==="mla"){
   if(author)push(period(author));
   if(type==="book"){append(title,". ",true);if(container)push(container+(date?", ":". "));if(date)push(date.year+". ");}
   else{push(quotedTitle());if(container)append(container,(type==="article"&&(volume||issue)||date)?", ":". ",true);if(type==="article"){if(volume)push("vol. "+volume+", ");if(issue)push("no. "+issue+", ");}if(date)push((type==="web"?date.mla:date.year)+(type==="article"&&pages?", ":". "));if(type==="article"&&pages)push("pp. "+pages+". ");}
   tailUrl();
 }else if(style==="apa"){
   if(author)push(period(author));else if(type==="article")push(period(title));else append(title,". ",true);
   push("("+(date?(type==="web"?date.full:date.year):"n.d.")+"). ");
   if(author){if(type==="article")push(period(title));else append(title,". ",true);}
   if(type==="article"){if(container)append(container,"",true);if(volume){if(container)push(", ");append(volume,"",true);}if(issue)push("("+issue+")");if(pages)push(", "+pages);if(container||volume||issue||pages)push(". ");}
   else if(container&&container.toLowerCase()!==author.toLowerCase())push(period(container));
   tailUrl();
 }else{
   if(author)push(period(author));
   if(type==="book"){append(title,". ",true);if(container)push(container+(date?", ":". "));if(date)push(date.year+". ");}
   else{push(quotedTitle());if(container)append(container,type==="article"?" ":". ",true);if(type==="article"){if(volume)push(volume+" ");if(issue)push("no. "+issue+" ");if(date)push("("+date.year+")");if(pages)push(": "+pages);if(container||volume||issue||date||pages)push(". ");}else if(date)push((date.chicago||date.year)+". ");}
   tailUrl();
 }
 return out;
}
function citationType(){const type=$("citation-type").value;$("citation-container-label").querySelector("span").textContent=type==="web"?"Website name":type==="book"?"Publisher":"Journal title";for(const key of ["volume","issue","pages"])$("citation-"+key+"-label").hidden=type!=="article";}
$("citation-type").addEventListener("change",citationType);citationType();
let citationText="";
$("citation-form").addEventListener("input",()=>{$("citation-copy").disabled=true;citationText="";text("citation-result","Generate a new citation with the updated details.");});
$("citation-form").addEventListener("submit",e=>{e.preventDefault();const get=k=>$("citation-"+k).value.trim(),data={style:get("style"),type:get("type"),author:get("author"),date:get("date"),title:get("work-title"),container:get("container"),volume:get("volume"),issue:get("issue"),pages:get("pages"),url:get("url")};if(!data.title)return;if(data.date&&!dateParts(data.date)){text("citation-status","Use a full date in YYYY-MM-DD format or a four-digit year. Leave blank if unknown.");$("citation-copy").disabled=true;return;}const out=buildCitation(data),result=$("citation-result");result.replaceChildren();for(const seg of out)result.append(seg.italic?node("em","",seg.v):document.createTextNode(seg.v));citationText=out.map(x=>x.v).join("").trim();$("citation-copy").disabled=!citationText;text("citation-status",data.author?"Citation generated from your entries. Check title capitalization, italics and punctuation against the required style.":"No author supplied. Confirm the appropriate anonymous/corporate-author convention for your source.");});
$("citation-copy").addEventListener("click",async()=>{if(!citationText)return;try{await navigator.clipboard.writeText(citationText);text("citation-status","Citation copied as plain text. Reapply italics where shown.");}catch{const input=node("textarea");input.value=citationText;document.body.append(input);input.select();try{if(!document.execCommand("copy"))throw Error();text("citation-status","Citation copied as plain text.");}catch{text("citation-status","Copy manually from the generated citation above.");}input.remove();}});

// Notes; debounced persistence, text only and never interpreted as HTML.
function currentNote(){return state.notes.find(n=>n.id===state.noteId);}
function renderNotesList(){const q=$("note-search").value.trim().toLowerCase(),list=$("notes-list");list.replaceChildren();const filtered=state.notes.filter(n=>(n.title+" "+n.subject+" "+n.body).toLowerCase().includes(q)).sort((a,b)=>b.updated-a.updated);if(!filtered.length)emptyList(list,"No notes found.");for(const n of filtered){const b=node("button","note-entry");b.type="button";b.setAttribute("aria-current",String(n.id===state.noteId));b.append(node("strong","",n.title||"Untitled note"),node("small","",n.subject||new Date(n.updated).toLocaleDateString("en-US",{timeZone:"America/New_York"})));b.addEventListener("click",()=>{state.noteId=n.id;save();renderNotes();});list.append(b);}}
function renderNotes(){const n=currentNote();for(const k of ["title","subject","body"]){$("note-"+k).disabled=!n;$("note-"+k).value=n?.[k]??"";}for(const k of ["download","delete"])$("note-"+k).disabled=!n;renderNotesList();text("note-status",n?"Saved locally":"Create a note to begin");}
$("note-new").addEventListener("click",()=>{const n={id:id(),title:"",subject:"",body:"",updated:Date.now()};state.notes.push(n);state.noteId=n.id;$("note-search").value="";save();renderNotes();$("note-title").focus();});
for(const k of ["title","subject","body"]){$("note-"+k).addEventListener("input",e=>{const n=currentNote();if(!n)return;n[k]=e.target.value;n.updated=Date.now();scheduleSave();renderNotesList();text("note-status","Autosaving…");});}
$("note-search").addEventListener("input",renderNotesList);
$("note-delete").addEventListener("click",()=>{const n=currentNote();if(n&&confirm("Delete this note?")){state.notes=state.notes.filter(x=>x.id!==n.id);state.noteId=state.notes[0]?.id??null;save();renderNotes();}});
$("note-download").addEventListener("click",()=>{const n=currentNote();if(n)download((n.title||"note").replace(/[^a-z0-9 _-]/gi,"_").slice(0,80)+".txt",n.title+"\n"+(n.subject?n.subject+"\n":"")+"\n"+n.body);});
renderNotes();

// Regents tracker: manual satisfaction status, not an official diploma evaluation.
let editExam=null;
function resetExam(){editExam=null;$("regents-form").reset();text("exam-save","+ Add exam");$("exam-cancel").hidden=true;}
function renderRegents(){const unique=new Set(state.exams.filter(e=>e.status==="satisfied").map(e=>e.name.trim().toLowerCase())).size;text("regents-count",unique+" / "+state.examGoal);text("credits-count",state.earnedCredits+" / "+state.creditGoal);progress("regents-progress",unique/state.examGoal*100);progress("credits-progress",state.earnedCredits/state.creditGoal*100);const list=$("regents-list");list.replaceChildren();if(!state.exams.length)emptyList(list,"No exams recorded yet.");
for(const e of [...state.exams].sort((a,b)=>(a.date||"9999").localeCompare(b.date||"9999"))){const {row,actions}=rowBase(e.name,[e.score!==""?"Score: "+e.score:"",e.date?formatDate(e.date):"",({planned:"Planned",taken:"Taken / not yet satisfied",satisfied:"Satisfied (school verified)"})[e.status]].filter(Boolean).join(" · "));actions.append(makeBtn("Edit",()=>{editExam=e.id;$("exam-name").value=e.name;$("exam-score").value=e.score;$("exam-date").value=e.date;$("exam-status").value=e.status;text("exam-save","Save changes");$("exam-cancel").hidden=false;$("exam-name").focus();}),makeBtn("Delete",()=>{if(confirm("Delete this exam record?")){state.exams=state.exams.filter(x=>x.id!==e.id);if(editExam===e.id)resetExam();save();renderRegents();}},"danger"));list.append(row);}}
for(const [key,el,min,max]of [["earnedCredits","earned-credits",0,200]]){const input=$(el);input.value=state[key];input.addEventListener("change",()=>{let n=number(input.value);if(!Number.isFinite(n))n=state[key];state[key]=clamp(key==="examGoal"?Math.round(n):Math.round(n*2)/2,min,max);input.value=state[key];save();renderRegents();});}
$("regents-form").addEventListener("submit",e=>{e.preventDefault();const name=$("exam-name").value.trim(),score=$("exam-score").value,date=$("exam-date").value;if(!name||!dateIsValid(date))return;const values={name,score,date,status:$("exam-status").value},old=state.exams.find(e=>e.id===editExam);if(old)Object.assign(old,values);else state.exams.push({id:id(),...values});resetExam();save();renderRegents();});
$("exam-cancel").addEventListener("click",resetExam);
renderRegents();

// Live preference updates from the central settings tab, without replacing records.
window.addEventListener("storage",event=>{
  if(event.key===PREF_KEY){prefs=readToolPreferences();applySchedulePreferences();applyFocusPreferences();renderPeriod();renderFocus();renderRegents();}
  if(event.key===KEY&&event.newValue===null){clearTimeout(saveTimer);saveTimer=null;location.reload();}
});
let lastDay=today();
function tick(){const now=new Date();if(document.hidden){finishFocus(now.getTime());return;}renderPeriod(now);renderFocus(now.getTime());const day=today(now);if(day!==lastDay){lastDay=day;renderPlanner();}}
setInterval(tick,1000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick();});
selectTool(location.hash.slice(1));
})();
