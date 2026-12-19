"use strict";
// Replace this with your deployed Cloudflare Worker URL, without a trailing slash.
const API_BASE = "https://youtube-api.mappinggerman04.workers.dev";
  const $ = id => document.getElementById(id);
const state = { mode: "", query: "", order: "relevance", next: "", video: "", commentNext: "", browseVersion: 0, watchVersion: 0, commentsVersion: 0, busy: false, commentsBusy: false, count: 0 };
const compact = new Intl.NumberFormat("en-US", {notation:"compact", maximumFractionDigits:1});
const format = n => n == null || n === "" ? "" : compact.format(Number(n));
function date(value) { const d = new Date(value); return isNaN(d) ? "" : d.toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"}); }
function duration(value) {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value || "");
  if (!m) return "";
  const [, h, min, s] = m;
  return h ? h + ":" + String(min || 0).padStart(2,"0") + ":" + String(s || 0).padStart(2,"0") : (min || 0) + ":" + String(s || 0).padStart(2,"0");
}
function node(tag, cls, content) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (content != null) el.textContent = content;
  return el;
}
function status(id, message="", error=false) { const el=$(id); el.textContent=message; el.classList.toggle("error",error); }
async function api(path, params={}) {
  if (API_BASE.includes("YOUR-WORKER")) throw new Error("Setup required: deploy the Worker and set API_BASE in this HTML file.");
  const base = API_BASE.trim().replace(/\/+$/, "");
  let url;
  try {
    const parsed = new URL(/^https?:\/\//i.test(base) ? base : "https://" + base);
    if (parsed.protocol !== "https:" || !parsed.hostname) throw new Error();
    url = new URL(path, parsed.href.endsWith("/") ? parsed.href : parsed.href + "/");
  } catch { throw new Error("Invalid Worker endpoint. Check API_BASE in assets/js/youtube.js."); }
  for (const [key,value] of Object.entries(params)) if (value) url.searchParams.set(key,value);
  const response = await fetch(url, {headers:{"Accept":"application/json"}, signal:AbortSignal.timeout(20000)});
  let data; try { data=await response.json(); } catch { throw new Error("The API returned an invalid response."); }
  if (!response.ok) throw new Error(data.error || "Request failed ("+response.status+").");
  return data;
}
function safeImage(url) {
  try { const u = new URL(url); if (u.protocol==="https:" && /(^|\.)(ytimg\.com|googleusercontent\.com|ggpht\.com)$/.test(u.hostname)) return u.href; } catch {}
  return "";
}
function videoId(input) {
  try {
    const u=new URL(input);
    if (!["https:","http:"].includes(u.protocol)) return "";
    let id="";
    if (u.hostname==="youtu.be") id=u.pathname.split("/")[1];
    else if (["youtube.com","www.youtube.com","m.youtube.com"].includes(u.hostname)) {
      id=u.searchParams.get("v") || (/^\/(shorts|live|embed)\//.test(u.pathname) ? u.pathname.split("/")[2] : "");
    }
    return /^[\w-]{11}$/.test(id || "") ? id : "";
  } catch { return ""; }
}
function card(v) {
  const btn=node("button","video-card"); btn.type="button"; btn.setAttribute("aria-label","Watch "+v.title);
  const thumb=node("div","thumb"), image=node("img"); image.alt=""; image.loading="lazy";
  const url=safeImage(v.thumbnail); if(url) image.src=url;
  thumb.append(image);
  const time=duration(v.duration); if(time) thumb.append(node("span","duration",time));
  const info=node("div","video-info");
  info.append(node("span","video-title",v.title),node("span","muted",v.channel),node("span","muted",[v.views != null ? format(v.views)+" views":"",date(v.publishedAt)].filter(Boolean).join(" · ")));
  btn.append(thumb,info); btn.addEventListener("click",()=>openVideo(v.id,v)); return btn;
}
function showBrowse() {
  ++state.watchVersion; ++state.commentsVersion; state.video=""; $("watch").hidden=true; $("browse").hidden=false; $("player").replaceChildren();
}
async function browse(mode, query="", append=false) {
  if (append && (state.busy || !state.next)) return;
  if (!append) {
    ++state.browseVersion; state.mode=mode; state.query=query; state.order=$("order").value; state.next=""; state.count=0;
    showBrowse(); $("results").replaceChildren(); $("resultsCount").textContent="";
    $("resultsTitle").textContent=mode==="popular" ? "Popular videos" : "Results for "+query;
  }
  const version=state.browseVersion;
  state.busy=true; $("empty").hidden=true; $("more").hidden=true; status("resultsStatus","Loading videos…");
  try {
    const data=await api(mode==="popular"?"popular":"search",{q:mode==="search"?query:"",order:state.order,pageToken:append?state.next:""});
    if(version!==state.browseVersion)return;
    data.items.forEach(v=>$("results").append(card(v)));
    state.count+=data.items.length; state.next=data.nextPageToken || "";
    $("resultsCount").textContent=state.count+" loaded";
    status("resultsStatus",state.count?"":"No embeddable videos were found. Try a different search.");
    $("more").hidden=!state.next;
  } catch(e) { if(version===state.browseVersion){status("resultsStatus",e.message,true); $("more").hidden=!state.next;} }
  finally { if(version===state.browseVersion)state.busy=false; }
}
function renderWatch(v) {
  $("watchTitle").textContent=v.title; $("watchChannel").textContent=v.channel;
  $("watchStats").textContent=[v.views!=null?format(v.views)+" views":"",v.likes!=null?format(v.likes)+" likes":"",date(v.publishedAt)].filter(Boolean).join(" · ");
  $("description").textContent=v.description || "No description available.";
}
async function openVideo(id, preview) {
  if (!/^[\w-]{11}$/.test(id)) return;
  const version=++state.watchVersion;
  ++state.commentsVersion; state.video=id; state.commentNext="";
  $("browse").hidden=true; $("watch").hidden=false; $("watchTitle").textContent="Loading video…";
  $("watchChannel").textContent=""; $("watchStats").textContent=""; $("description").textContent="";
  $("external").href="https://www.youtube.com/watch?v="+id;
  $("player").replaceChildren(); $("commentList").replaceChildren(); $("moreComments").hidden=true;
  status("watchStatus",""); status("commentStatus","Loading comments…");
  if(preview) renderWatch(preview);
  try {
    const data=await api("video",{id});
    if(version!==state.watchVersion)return;
    const v=data.items[0]; if(!v)throw new Error("This video is unavailable or does not allow embedding.");
    renderWatch(v);
    const frame=node("iframe"); frame.title="YouTube video player"; frame.src="https://www.youtube.com/embed/"+id;
    frame.allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    frame.allowFullscreen=true; frame.referrerPolicy="strict-origin-when-cross-origin";
    $("player").replaceChildren(frame);
    loadComments(false);
  } catch(e) { if(version===state.watchVersion){status("watchStatus",e.message,true);status("commentStatus","Comments could not be loaded.");} }
  window.scrollTo({top:0,behavior:"smooth"});
}
function comment(c, allowReplies=true) {
  const wrapper=node("div","comment"), img=node("img","avatar"), body=node("div","comment-body");
  const url=safeImage(c.avatar); img.alt=""; img.loading="lazy"; if(url)img.src=url;
  body.append(node("div","comment-name",c.author),node("div","muted",date(c.publishedAt)),node("p","comment-text",c.text),node("div","muted",format(c.likes || 0)+" likes"));
  if(allowReplies && c.replyCount>0) {
    const toggle=node("button","reply-btn","View "+c.replyCount+" replies"), replies=node("div","replies");
    replies.hidden=true; let loaded=false, next="", busy=false;
    async function fetchReplies() {
      if(busy)return;
      busy=true; toggle.disabled=true;
      const oldMore=replies.querySelector("button");
      if(oldMore)oldMore.remove();
      const message=node("div","status","Loading replies…"); replies.append(message);
      try {
        const data=await api("replies",{id:c.id,pageToken:next});
        message.remove(); data.items.forEach(r=>replies.append(comment(r,false)));
        loaded=true; next=data.nextPageToken || "";
        if(next){const more=node("button","reply-btn","More replies");more.onclick=fetchReplies;replies.append(more);}
      } catch(e){message.textContent=e.message; message.classList.add("error"); const retry=node("button","reply-btn","Retry");retry.onclick=()=>{message.remove();fetchReplies();};replies.append(retry);}
      finally {busy=false;toggle.disabled=false;}
    }
    toggle.onclick=()=>{replies.hidden=!replies.hidden;toggle.textContent=replies.hidden?"View "+c.replyCount+" replies":"Hide replies";if(!replies.hidden&&!loaded&&!replies.hasChildNodes())fetchReplies();};
    body.append(toggle,replies);
  }
  wrapper.append(img,body); return wrapper;
}
async function loadComments(append=false) {
  if(!state.video || (append && (state.commentsBusy || !state.commentNext)))return;
  if(!append){++state.commentsVersion;state.commentNext="";$("commentList").replaceChildren();}
  const version=state.commentsVersion, id=state.video;
  state.commentsBusy=true; $("moreComments").hidden=true; status("commentStatus","Loading comments…");
  try {
    const data=await api("comments",{id,order:$("commentOrder").value,pageToken:append?state.commentNext:""});
    if(version!==state.commentsVersion || id!==state.video)return;
    data.items.forEach(c=>$("commentList").append(comment(c)));
    state.commentNext=data.nextPageToken || "";
    status("commentStatus", $("commentList").children.length?"":"No comments available.");
    $("moreComments").hidden=!state.commentNext;
  } catch(e){if(version===state.commentsVersion){status("commentStatus",e.message,true);$("moreComments").hidden=!state.commentNext;}}
  finally {if(version===state.commentsVersion)state.commentsBusy=false;}
}
$("searchForm").addEventListener("submit",e=>{e.preventDefault();const q=$("query").value.trim();if(!q)return;const id=videoId(q);if(id)openVideo(id);else browse("search",q);});
$("popular").onclick=()=>browse("popular");
document.querySelectorAll(".topic").forEach(el=>el.onclick=()=>{$("query").value=el.dataset.query;browse("search",el.dataset.query);});
$("order").onchange=()=>{if(state.mode==="search")browse("search",state.query);};
$("more").onclick=()=>browse(state.mode,state.query,true);
$("back").onclick=showBrowse;
$("commentOrder").onchange=()=>loadComments(false);
$("moreComments").onclick=()=>loadComments(true);
$("copyLink").onclick=async()=>{try{await navigator.clipboard.writeText($("external").href);status("watchStatus","Link copied.");}catch{status("watchStatus","Could not copy automatically. Open the YouTube link above.",true);}};

const preferredSearchOrder=window.SiteUI.getPreference("site-youtube-order","relevance");
const preferredCommentOrder=window.SiteUI.getPreference("site-youtube-comments","relevance");
if(["relevance","date","viewCount"].includes(preferredSearchOrder))$("order").value=preferredSearchOrder;
if(["relevance","time"].includes(preferredCommentOrder))$("commentOrder").value=preferredCommentOrder;
