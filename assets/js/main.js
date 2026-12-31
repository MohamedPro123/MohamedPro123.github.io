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
    ["index","About"],["ai","AI"],["forum","Forums"],["games","Games"],["youtube","YouTube"],["tools","Useful Tools"],["settings","Settings"]
  ];
  const header = document.getElementById("site-header");
  const socials = `<div class="social-icons">
    
    <a href="https://github.com/MohamedPro123" target="_blank" rel="noopener noreferrer" aria-label="GitHub Profile" class="social-icon">
      <svg height="28" width="28" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"></path>
      </svg>
    </a>

    
    <a href="https://www.youtube.com/@mohamedaHSHCS" target="_blank" rel="noopener noreferrer" aria-label="YouTube Channel" class="social-icon">
      <svg height="32" width="32" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"></path>
      </svg>
    </a>

    
    <a href="https://www.instagram.com/mohamedhshcs/" target="_blank" rel="noopener noreferrer" aria-label="Instagram Profile" class="social-icon">
      <svg height="28" width="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"></path>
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
