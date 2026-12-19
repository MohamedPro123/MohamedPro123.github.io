// redirect .html to cleaner 
  if (location.pathname.endsWith(".html")) {
    const cleanPath = location.pathname.replace(/\/index\.html$/, "/").replace(/\.html$/, "");
    history.replaceState(null, "", cleanPath + location.search + location.hash);
  }


/* Shared navigation, effects preferences and lightweight cursor. */
(() => {
  "use strict";
  const body = document.body;
  const page = body.dataset.page;
  const navItems = [
    ["index","About"],["ai","AI"],["forum","Forums"],["games","Games"],["youtube","YouTube"],["settings","Settings"]
  ];
  const header = document.getElementById("site-header");
  const socials = `<div class="social-icons">
    
    <a href="https://github.com/MohamedPro123" target="_blank" rel="noopener noreferrer" aria-label="GitHub Profile" class="social-icon">
      <svg height="28" width="28" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"></path>
      </svg>
    </a>

    

  </div>`;
  header.innerHTML = `<a class="site-brand" href="/">Mohamed’s Website</a>
    <nav class="site-nav" aria-label="Main navigation">${navItems
      .map(([slug, label]) => {
        const href = slug === "index" ? "/" : `/${slug}`;
        return `<a href="${href}"${slug === page ? ' aria-current="page"' : ""}>${label}</a>`;
      })
      .join("")}<a href="https://www.instagram.com/mohamedhshcs/" target="_blank" rel="noopener noreferrer">Contact</a></nav>
    <div class="site-actions">${socials}</div>
    <div class="site-glow" aria-hidden="true"></div>`;

  function read(key) { try {return localStorage.getItem(key);} catch {return null;} }
  function save(key,value) { try {localStorage.setItem(key,value);} catch {} }
  const fine = matchMedia("(hover:hover) and (pointer:fine)");
  const reduced = matchMedia("(prefers-reduced-motion:reduce)");
  let cursorPref = read("site-cursor");
  if (cursorPref===null) {
    try {const old=JSON.parse(read("ai-settings-v1")||"null"); if(typeof old?.cursor==="boolean")cursorPref=old.cursor?"on":"off";}catch{}
    if(cursorPref===null && read("custom-cursor")==="off")cursorPref="off";
  }
  let cursorOn = cursorPref!=="off";
  let low = read("site-effects")==="low" || (read("site-effects")===null && reduced.matches);
  const dot = document.createElement("div"), ring = document.createElement("div");
  dot.className="site-cursor-dot"; ring.className="site-cursor-ring";
  dot.setAttribute("aria-hidden","true"); ring.setAttribute("aria-hidden","true");
  body.append(dot,ring);
  let x=0,y=0,rx=0,ry=0,frame=0,visible=false,pressed=false,hover=false;
  function enabled(){return cursorOn && !low && fine.matches && !reduced.matches && !document.hidden;}
  function draw(){
    frame=0;
    if(!visible||!enabled())return;
    dot.style.transform=`translate3d(${x}px,${y}px,0)`;
    const dx=x-rx,dy=y-ry;
    if(Math.abs(dx)+Math.abs(dy)<0.5){rx=x;ry=y;}
    else{rx+=dx*.22;ry+=dy*.22;}
    const scale=pressed?.62:hover?.86:1;
    ring.style.transform=`translate3d(${rx}px,${ry}px,0) scale(${scale})`;
    if(rx!==x||ry!==y)frame=requestAnimationFrame(draw);
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(draw);}
  function hide(){
    visible=false;pressed=false;body.classList.remove("site-cursor-active");
    if(frame){cancelAnimationFrame(frame);frame=0;}
  }
  function updateEffects(){
    body.classList.toggle("low-effects",low);
    document.documentElement.classList.toggle("low-effects",low);
    if(!enabled())hide();
  }
  function setCursor(value){
    const next=!!value, changed=next!==cursorOn;
    cursorOn=next;cursorPref=next?"on":"off";save("site-cursor",cursorPref);
    if(!enabled())hide();
    if(changed)window.dispatchEvent(new CustomEvent("site-cursor-change",{detail:next}));
  }
  function setEffects(value) {
    low=value==="low";save("site-effects",low?"low":"full");updateEffects();
  }
  function getPreference(key,fallback) {const value=read(key);return value===null?fallback:value;}
  function setPreference(key,value) {save(key,String(value));}
  window.SiteUI={setCursor,getCursor(fallback=true){return cursorPref===null?fallback:cursorOn;},setEffects,getEffects:()=>low?"low":"full",getPreference,setPreference};
  function updatePageAppearance() {
    if(page==="index")body.classList.toggle("hide-quotes",getPreference("site-quotes","on")==="off");
    if(page==="games")body.classList.toggle("compact-games",getPreference("site-game-layout","cases")==="compact");
  }
  updatePageAppearance();
  function refreshPrefs(){
    const savedEffects=read("site-effects"),savedCursor=read("site-cursor");
    low=savedEffects==="low"||(savedEffects===null&&reduced.matches);
    if(savedCursor!==null){cursorPref=savedCursor;cursorOn=savedCursor!=="off";}
    updateEffects();updatePageAppearance();
  }
  window.addEventListener("pageshow",e=>{if(e.persisted)refreshPrefs();});
  window.addEventListener("storage",e=>{if(["site-effects","site-cursor","site-quotes","site-game-layout"].includes(e.key))refreshPrefs();});
  // Cross-document View Transitions are optional; old browsers use the normal navigation.
  const skipMotion=e=>{if(low||reduced.matches)e.viewTransition?.skipTransition?.();};
  window.addEventListener("pageswap",skipMotion);
  window.addEventListener("pagereveal",skipMotion);
  document.addEventListener("pointermove",e=>{
    if(e.pointerType==="touch"||!enabled()){hide();return;}
    const target=e.target instanceof Element?e.target:null;
    // Native cursor for text selection, inputs, embedded content and browser scrollbar.
    if(!target||target.closest("input,textarea,select,[contenteditable],iframe")||e.clientX>=document.documentElement.clientWidth||e.clientY>=document.documentElement.clientHeight){hide();return;}
    x=e.clientX;y=e.clientY;
    hover=!!target.closest("a,button,summary,[role=button]");
    dot.classList.toggle("is-hover",hover);ring.classList.toggle("is-hover",hover);
    if(!visible){rx=x;ry=y;visible=true;body.classList.add("site-cursor-active");}
    schedule();
  },{passive:true});
  document.addEventListener("pointerdown",()=>{if(visible){pressed=true;schedule();}},{passive:true});
  document.addEventListener("pointerup",()=>{if(visible){pressed=false;schedule();}},{passive:true});
  document.documentElement.addEventListener("pointerleave",hide);
  window.addEventListener("blur",hide);
  document.addEventListener("visibilitychange",()=>{body.classList.toggle("page-hidden",document.hidden);if(document.hidden)hide();});
  fine.addEventListener?.("change",updateEffects);reduced.addEventListener?.("change",updateEffects);
  updateEffects();
})();

// change the icon to google classroom when you click off
document.addEventListener("DOMContentLoaded", () => {
    const originalTitle = document.title;

    // Find existing favicon or create one if missing
    let favicon = document.querySelector("link[rel~='icon']");
    if (!favicon) {
      favicon = document.createElement("link");
      favicon.rel = "icon";
      document.head.appendChild(favicon);
    }

    const originalFavicon = favicon.href || "";
    const awayTitle = "Google Classroom";
    const awayFavicon = "https://imglink.cc/cdn/A1ldO2SbuE.webp";

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        document.title = awayTitle;
        favicon.href = awayFavicon;
      } else {
        document.title = originalTitle;
        favicon.href = originalFavicon;
      }
    });
  });

