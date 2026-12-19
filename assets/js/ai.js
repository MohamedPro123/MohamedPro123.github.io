/* =========================================
   CONFIG
========================================= */
const WORKER_URL = "https://gemini-chat.mappinggerman04.workers.dev";
const MAX_HISTORY_MESSAGES = 40;

const NOTICE_TEXT =
"· If you got an error about exceeding your current quota, this means that too many students used it and my API limit has been reached. Sorry, there is nothing I can do about this unless I pay money. My limit resets tomorrow.\n" +
"· Gemini can make mistakes. Please, double check your work.\n" +
"· Google can use data you enter for training their models. Avoid entering sensitive information.\n" +
"Coded by Mohamed Abdalrahman, credit to Google for Gemini API."; 

const chatForm = document.getElementById("chat-form");
const chatInput = document.getElementById("chat-input");
const chatMessages = document.getElementById("chat-messages");
const chatSend = document.getElementById("chat-send");
const newChat = document.getElementById("new-chat");
const statusEl = document.getElementById("status");

/* =========================================
   SMALL HELPERS
========================================= */
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function faviconURL(domain) {
    return "https://www.google.com/s2/favicons?domain=" + encodeURIComponent(domain) + "&sz=64";
}

function makeFavicon(domain, className) {
    const img = el("img", className);
    img.alt = "";
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.src = faviconURL(domain);
    img.addEventListener("error", () => { img.style.display = "none"; });
    return img;
}

/* Validate one source from the worker ({title, url}) */
function cleanSource(source) {
    if (!source || typeof source.url !== "string") return null;
    let url;
    try { url = new URL(source.url); } catch { return null; }
    if (url.protocol !== "https:") return null;
    return {
        title: typeof source.title === "string" && source.title.trim() ? source.title.trim() : url.hostname,
        url: url.href,
        domain: url.hostname.replace(/^www\./, "")
    };
}

/* =========================================
   INLINE CITATION BUBBLES
   The worker tells Gemini to write [Source 1], [Source 1, Source 3] ...
   Source N maps to sources[N - 1].
========================================= */
const CITATION_SOURCE = String.raw`\[\s*Sources?\s+(\d+(?:\s*(?:,|and|&)\s*(?:Sources?\s+)?\d+)*)\s*\]`;
const CITATION_TEST = new RegExp(CITATION_SOURCE, "i");

function createCitationBubble(numbers, sources) {

    const matched = [];

    for (const n of numbers) {
        const source = cleanSource(sources[n - 1]);
        if (source && !matched.some(m => m.url === source.url)) matched.push(source);
    }

    if (!matched.length) return null;

    const details = el("details", "source-citation");
    const summary = el("summary");

    summary.append(makeFavicon(matched[0].domain, "citation-favicon"), el("span", "citation-title", matched[0].domain));

    if (matched.length > 1) {
        summary.appendChild(el("span", "citation-more", "+" + (matched.length - 1)));
    }

    const list = el("div", "citation-list");

    for (const source of matched) {
        const link = el("a", "citation-source");
        link.href = source.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";

        const info = el("div", "citation-source-info");
        info.append(el("span", "citation-source-name", source.title), el("span", "citation-source-domain", source.domain));

        link.append(makeFavicon(source.domain), info, el("span", "citation-source-arrow", "↗"));
        list.appendChild(link);
    }

    details.append(summary, list);
    return details;
}

function renderCitations(container, sources) {

    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
            const parent = node.parentElement;
            if (!parent || parent.closest("pre, code, a, script, style, .katex")) return NodeFilter.FILTER_REJECT;
            return CITATION_TEST.test(node.textContent) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        }
    });

    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);

    for (const node of textNodes) {

        const text = node.textContent;
        const fragment = document.createDocumentFragment();
        let lastIndex = 0;

        for (const match of text.matchAll(new RegExp(CITATION_SOURCE, "gi"))) {

            fragment.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));

            const numbers = match[1].match(/\d+/g).map(Number);
            const bubble = sources.length ? createCitationBubble(numbers, sources) : null;

            // No matching source: drop the marker instead of showing "[Source 7]" as raw text
            if (bubble) fragment.appendChild(bubble);

            lastIndex = match.index + match[0].length;
        }

        fragment.appendChild(document.createTextNode(text.slice(lastIndex)));
        node.parentNode.replaceChild(fragment, node);
    }
}

/* Dropdown behaviour: one open at a time, close on outside click, keep inside the chat */
chatMessages.addEventListener("toggle", (event) => {

    const details = event.target;
    if (!details.matches || !details.matches("details.source-citation") || !details.open) return;

    document.querySelectorAll("details.source-citation[open]").forEach(d => { if (d !== details) d.open = false; });

    const list = details.querySelector(".citation-list");
    list.style.left = "0";
    list.style.right = "auto";

    const listBox = list.getBoundingClientRect();
    const boundary = chatMessages.getBoundingClientRect();

    if (listBox.right > boundary.right - 8) {
        list.style.left = "auto";
        list.style.right = "0";
    }
}, true);

document.addEventListener("click", (event) => {
    document.querySelectorAll("details.source-citation[open]").forEach(d => {
        if (!d.contains(event.target)) d.open = false;
    });
});

/* =========================================
   MATHEMATICAL EXPRESSION PROTECTION
========================================= */

// Marked would treat backslashes before punctuation as Markdown escapes, so math is swapped
// for plain-text tokens while Markdown is parsed, then restored before KaTeX runs.
function protectMathForMarkdown(text) {
    const expressions = [];

    const protectedText = text.replace(
        /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\))/g,
        (match) => {
            const token = `MATHPROTECTEDTOKEN${expressions.length}END`;
            expressions.push(match);
            return token;
        }
    );

    return { text: protectedText, expressions };
}

// Restores protected expressions inside the parsed HTML (text nodes only, so no markup is injected).
function restoreMathInHTML(container, expressions) {
    if (!expressions.length) return;

    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const nodes = [];

    while (walker.nextNode()) {
        if (walker.currentNode.textContent.includes("MATHPROTECTEDTOKEN")) nodes.push(walker.currentNode);
    }

    for (const node of nodes) {
        node.textContent = node.textContent.replace(
            /MATHPROTECTEDTOKEN(\d+)END/g,
            (match, index) => expressions[Number(index)] ?? match
        );
    }
}

/* =========================================
   MATH DELIMITER CLEAN-UP
========================================= */

// Does the text between two $ signs look like a formula (and not a price or a sentence)?
function looksLikeMath(content) {
    if (!content || /^\s|\s$/.test(content)) return false;          // "$5 and $10": a space at the edge means currency
    if (/^\d[\d.,]*$/.test(content)) return false;                  // "$5", "$2.7", "$1,000"
    if (/^\d[\d.,]*\s*[A-Za-z]{2,}\b/.test(content)) return false;  // "$5 million", "$20k and"

    const withoutCommands = content.replace(/\\[A-Za-z]+/g, "");
    const proseWords = withoutCommands.match(/[A-Za-z]{4,}/g) || [];
    if (proseWords.length >= 2) return false;                       // sentences are not formulas

    return /[\\^_{}=<>+\-*/|()]/.test(content)                      // has a math symbol
        || /^[A-Za-z]$/.test(content)                               // a single variable: $x$
        || /^\d+[A-Za-z]$/.test(content);                           // $2x$
}

function convertOutsideCode(part) {
    let out = "";
    let i = 0;

    while (i < part.length) {
        const c = part[i];

        if (c === "\\" && part[i + 1] === "$") {                    // an escaped \$ stays a plain dollar sign
            out += "\\$";
            i += 2;
            continue;
        }

        if (c === "$") {
            if (part[i + 1] === "$") {                              // $$ ... $$ display math: copy through untouched
                const end = part.indexOf("$$", i + 2);
                if (end !== -1) {
                    out += part.slice(i, end + 2);
                    i = end + 2;
                    continue;
                }
            } else {
                let j = i + 1;
                while (j < part.length && part[j] !== "$" && part[j] !== "\n") j++;

                if (part[j] === "$" && part[j + 1] !== "$") {
                    const inner = part.slice(i + 1, j);
                    if (looksLikeMath(inner)) {
                        out += "\\(" + inner + "\\)";
                        i = j + 1;
                        continue;
                    }
                }
            }
        }

        out += c;                                                    // not math: keep the character, move on by ONE
        i++;
    }
    return out;
}

// Converts formula-like $...$ to \(...\) everywhere except inside code.
function convertDollarMath(text) {
    return text
        .split(/(```[\s\S]*?```|`[^`\n]*`)/g)
        .map((part, index) => (index % 2 === 1 ? part : convertOutsideCode(part)))
        .join("");
}

function normalizeMathDelimiters(text) {
    if (typeof text !== "string") return text;

    // 1. Multiline square-bracket math becomes display math.
    text = text.replace(
        /(^|\n)([ \t]*)\[(?!\\)[ \t]*\n([\s\S]*?)\n[ \t]*\]([ \t]*)(?=\n|$)/g,
        (match, newline, leading, math) => `${newline}${leading}\\[\n${math.trim()}\n\\]`
    );

    // 2. Single-line square-bracket math becomes display math (but never a lone "[Source 1]" marker).
    text = text.replace(
        /(^|\n)([ \t]*)\[(?!\\)([^\[\]\n]+)\]([ \t]*)(?=\n|$)/g,
        (match, newline, leading, math) => {
            if (/^\s*Sources?\s+\d/i.test(math)) return match;
            return `${newline}${leading}\\[${math.trim()}\\]`;
        }
    );

    // 3. Formula-like $...$ becomes \(...\); prices stay prices.
    return convertDollarMath(text);
}

/* =========================================
   MARKDOWN RENDERING
========================================= */

function renderMarkdown(text, sources = []) {

    // First, repair math formatting from Gemini.
    text = normalizeMathDelimiters(text);

    // Second, protect math before Markdown parsing.
    const protectedMath = protectMathForMarkdown(text);

    // Third, parse and sanitize Markdown.
    const cleanHTML = DOMPurify.sanitize(marked.parse(protectedMath.text));

    const container = document.createElement("div");
    container.innerHTML = cleanHTML;

    // Fourth, restore the original mathematical delimiters.
    restoreMathInHTML(container, protectedMath.expressions);

    container.querySelectorAll("a[href]").forEach(a => {
        a.target = "_blank";
        a.rel = "noopener noreferrer";
    });

    // Fifth, render math with KaTeX. A single $ is deliberately NOT a delimiter any more.
    if (window.renderMathInElement) {
        renderMathInElement(container, {
            delimiters: [
                { left: "$$", right: "$$", display: true },
                { left: "\\[", right: "\\]", display: true },
                { left: "\\(", right: "\\)", display: false }
            ],
            throwOnError: false,
            strict: "ignore",
            ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code"]
        });
    } else {
        console.error("KaTeX auto-render is not available.");
    }

    // Finally, render source citations.
    renderCitations(container, Array.isArray(sources) ? sources : []);

    return container.innerHTML;
}

/* =========================================
   CODE BLOCKS
========================================= */
function formatCodeBlocks(container) {

    container.querySelectorAll("pre code").forEach(code => {

        if (window.hljs) hljs.highlightElement(code);

        const pre = code.parentElement;
        if (pre.querySelector(".code-copy")) return;

        const button = el("button", "code-copy", "Copy code");
        button.type = "button";

        button.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(code.innerText);
                button.textContent = "Copied!";
            } catch (error) {
                button.textContent = "Copy failed";
                console.error(error);
            }
            setTimeout(() => { button.textContent = "Copy code"; }, 1500);
        });

        pre.appendChild(button);
    });
}

/* =========================================
   "WEB SOURCES" CARD GRID (was defined but never called)
========================================= */
function addSources(container, sources) {

    if (!Array.isArray(sources)) return;

    const valid = [];
    const seen = new Set();

    for (const raw of sources) {
        const source = cleanSource(raw);
        if (source && !seen.has(source.url)) {
            seen.add(source.url);
            valid.push(source);
        }
    }

    if (!valid.length) return;

    const section = el("section", "sources-section");
    const heading = el("div", "sources-heading");

    heading.append(
        el("span", "sources-icon", "⌕"),
        el("span", "", "Web sources"),
        el("span", "sources-count", `${valid.length} ${valid.length === 1 ? "source" : "sources"}`)
    );

    const grid = el("div", "sources-grid");

    for (const source of valid) {

        const link = el("a", "source-card");
        link.href = source.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.title = source.title;

        const faviconBox = el("div", "source-favicon");
        const favicon = makeFavicon(source.domain);
        favicon.addEventListener("error", () => { faviconBox.textContent = "🌐"; });
        faviconBox.appendChild(favicon);

        const info = el("div", "source-info");
        info.append(el("span", "source-title", source.title), el("span", "source-domain", source.domain));

        link.append(faviconBox, info, el("span", "source-external", "↗"));
        grid.appendChild(link);
    }

    section.append(heading, grid);
    container.appendChild(section);
}

  /* =========================================
   IMAGE RESULTS GALLERY
========================================= */

// Validate image data received from the Worker.

function cleanImage(image) {

    if (!image || typeof image !== "object") return null;

    let thumbnailURL;
    let pageURL;

    try {
        thumbnailURL = new URL(image.thumbnailUrl);
        pageURL = new URL(image.pageUrl);
    } catch {
        return null;
    }

    // Allow HTTPS images from Google Images result providers.
    // Do not allow insecure HTTP URLs.
    if (thumbnailURL.protocol !== "https:") {
        return null;
    }

    if (pageURL.protocol !== "https:") {
        return null;
    }

    let licenseURL = null;

    if (typeof image.licenseUrl === "string") {
        try {
            const parsed = new URL(image.licenseUrl);

            if (parsed.protocol === "https:") {
                licenseURL = parsed.href;
            }
        } catch {
            // License link is optional.
        }
    }

    return {
        title: typeof image.title === "string"
            ? image.title.slice(0, 180)
            : "Untitled image",

        thumbnailUrl: thumbnailURL.href,
        pageUrl: pageURL.href,

        license: typeof image.license === "string"
            ? image.license.slice(0, 100)
            : "See source page",

        licenseUrl: licenseURL,

        artist: typeof image.artist === "string"
            ? image.artist.slice(0, 250)
            : "",

      originalUrl: typeof image.originalUrl === "string" && image.originalUrl.startsWith("https://") ? image.originalUrl : "",
    };
}


// Construct the image gallery using DOM methods.
// Text is inserted with textContent rather than innerHTML.

function addImageGallery(container, images) {

    if (!Array.isArray(images)) return;

    const validImages = [];
    const seen = new Set();

    for (const raw of images) {

        const image = cleanImage(raw);

        if (!image || seen.has(image.pageUrl)) continue;

        seen.add(image.pageUrl);
        validImages.push(image);
    }

    if (validImages.length === 0) {
        console.warn("Image search returned no valid images.", images);
        return;
    }

    const section = el("section", "image-gallery-section");

    const heading = el("div", "image-gallery-heading");

    heading.append(
        el("span", "image-gallery-icon", "▧"),
        el("span", "", "Images"),
        el(
            "span",
            "image-gallery-count",
            `${validImages.length} ${validImages.length === 1 ? "image" : "images"}`
        )
    );

    const track = el("div", "image-gallery-track");

    for (const image of validImages) {

        const card = el("article", "image-gallery-card");

        // Clicking an image opens its original Wikimedia Commons page.
        const imageLink = el("a", "image-gallery-image-link");

        imageLink.href = image.pageUrl;
        imageLink.target = "_blank";
        imageLink.rel = "noopener noreferrer";
        imageLink.setAttribute("aria-label", "Open original image");
        if (image.originalUrl) imageLink.dataset.full = image.originalUrl;

        const img = el("img", "image-gallery-image");

        img.src = image.thumbnailUrl;
        img.alt = image.title || "Image search result";
        img.loading = "lazy";
        img.decoding = "async";
        img.referrerPolicy = "no-referrer";

        img.addEventListener("error", () => {
            card.style.display = "none";
        });

        imageLink.appendChild(img);
        card.appendChild(imageLink);
        track.appendChild(card);
    }

    if (!track.children.length) return;

    section.append(heading, track);

    // Display the image gallery before the generated answer.
    container.insertBefore(section, container.firstChild);
}

/* =====================================================================
   WHERE THIS GOES (in your page's <script>):
   - Delete `let chatHistory = [];` near the top.
   - Replace EVERYTHING from the "MESSAGES" comment block (function addMessage...)
     all the way to the end of the script (just before <cript>) with this file.
     That removes your old CUSTOM CURSOR and NOTIFICATION POPUP sections: this file
     contains new versions of both.
   Keep these existing pieces: WORKER_URL, MAX_HISTORY_MESSAGES, el(), renderMarkdown(),
   formatCodeBlocks(), addSources(), addImageGallery() and the chatForm/chatInput/
   chatMessages/chatSend/newChat/statusEl constants. (NOTICE_TEXT is no longer used.)
===================================================================== */

/* =========================================
   CONSTANTS + STATE
========================================= */
const STORE_KEY = "gemini-chats-v2";
const LEGACY_KEY = "gemini-chat-v1";
const TURNSTILE_SITE_KEY = "";        // paste your Cloudflare Turnstile SITE key here (leave "" to turn the check off)
const MAX_CHATS = 15;
const MAX_FILES = 4;                  // images + PDFs per message (the worker enforces the same limit)
const MAX_PDFS = 2;
const MAX_PDF_BYTES = 3.5 * 1024 * 1024;
const MAX_MEDIA_BYTES = 6 * 1024 * 1024;          // one MP3 or MP4 per message (the worker enforces its own limit)
const MAX_TOTAL_ATTACH_CHARS = 15000000;          // all attachments together, as base64 text
const MAPS_EMBED_KEY = "";                        // optional: a Google Maps Embed API key adds a small map preview to place cards
const LOCAL_HINT = /\b(near me|nearby|near here|around here|close to me|closest|nearest|open now|opening hours|directions?|how far|how long (?:to|does it take)|walking distance|driving distance|restaurants?|cafes?|coffee shops?|bars?|pubs?|hotels?|pharmac(?:y|ies)|gas stations?|supermarkets?|grocery|hospitals?|clinics?|urgent care|dentists?|museums?|cinemas?|gyms?|libraries|atm|banks?|bakery|pizza|sushi|where can i (?:find|buy|get|eat))\b/i;
const FADE_MS = 450;                  // must match the .fi animation duration in the CSS

// ---- Typing feel: tweak these ----
const TARGET_LAG_S = 1.4;             // how far behind the network the typing may run (bigger = steadier)
const MIN_SPEED = 36;                 // slowest typing speed, characters per second
const MAX_SPEED = 300;                // fastest while the answer is still arriving
const MAX_SPEED_ENDED = 480;          // fastest once the whole answer has arrived
const SPEED_EASING_S = 0.6;           // how slowly the speed changes (bigger = smoother)
const DEFAULT_FILE_PROMPT = "Please look at the attached file(s) and tell me what they contain.";
const CITATION_STRIP = /\s*\[\s*Sources?\s+\d+(?:\s*(?:,|and|&)\s*(?:Sources?\s+)?\d+)*\s*\]/gi;
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

function fileKind(mime) {
    if (mime === "application/pdf") return "PDF";
    if (mime?.startsWith("audio/")) return "Audio";
    if (mime?.startsWith("video/")) return "Video";
    return "Image";
}

const SVG_ATTRS = 'width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
const ICON_COPY  = `<svg ${SVG_ATTRS}><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>`;
const ICON_CHECK = `<svg ${SVG_ATTRS}><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
const ICON_REGEN = `<svg ${SVG_ATTRS}><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>`;
const ICON_CLIP  = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l9-9a3.7 3.7 0 0 1 5.2 5.2l-9 9a1.8 1.8 0 0 1-2.6-2.6l8.3-8.3"/></svg>`;

let store = { activeId: null, chats: [] };   // saved chats (max 5)
let records = [];                             // messages of the ACTIVE chat
let pendingFiles = [];                       // attached, not yet sent
let busy = false;
let abortController = null;
let genToken = 0;                             // bumps whenever a running generation must be ignored

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2));

/* =========================================
   REQUEST BODY
   Images are sent only for the most recent message that has them (keeps requests small
   and quota use low). Older images are replaced by a short note.
========================================= */
// A reply to a quoted part of an earlier message: the quote is wrapped in tags, the full earlier
// message follows as background (the worker's system prompt explains the tags to the model).
function withReply(text, reply) {
    if (!reply?.quote) return text;
    const clean = (value) => String(value).replace(/<\/?target_quote>/gi, "");

    return `The user is replying specifically to this part of an earlier message:\n<target_quote>${clean(reply.quote)}</target_quote>\n\n` +
        (reply.context ? `The full earlier message, for context only:\n"""\n${clean(reply.context).slice(0, 3000)}\n"""\n\n` : "") +
        `User's message: ${text}`;
}

// Optional, local history retrieval. Use only explicitly written user text,
// never old AI answers or the contents of attachments.
function getCrossChatMemory(query) {
    if (!settings.crossChatMemory || typeof query !== "string") return [];
    const stop = new Set("what when where which how would could should about from this that have with your just please tell more want like help know remember previous chats earlier before there their".split(" "));
    const words = text => new Set((String(text).toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter(w => !stop.has(w)));
    const q = words(query);
    if (!q.size) return [];
    const found = [];
    for (const chat of store.chats) {
        if (chat.id === store.activeId) continue;
        let best = null;
        for (const rec of chat.records || []) {
            if (rec.role !== "user" || rec.attachments?.length || !rec.text) continue;
            const text = String(rec.text).slice(0, 650);
            const match = [...words(text)].filter(w => q.has(w)).length;
            if (match < 2) continue;
            if (!best || match > best.score) best = {score: match, title: String(chat.title).slice(0, 80), text};
        }
        if (best) found.push(best);
    }
    return found.sort((a,b) => b.score-a.score).slice(0, 3).map(({title,text}) => ({title,text}));
}

function toContents() {
    const recent = records.slice(-MAX_HISTORY_MESSAGES);

    // Keep pixels for the newest messages, up to 8 files and ~12M characters in total.
    const keep = new Set();
    let files = 0, chars = 0;
    for (let i = recent.length - 1; i >= 0; i--) {
        const withData = (recent[i].attachments || []).filter(a => a.data);
        if (recent[i].role !== "user" || !withData.length) continue;
        const size = withData.reduce((s, a) => s + a.data.length, 0);
        if (files + withData.length > 8 || chars + size > 12000000) break;
        files += withData.length;
        chars += size;
        keep.add(i);
    }

    return recent.map((r, i) => {
        const parts = [];
        let text = r.text || "";
        const attachments = r.attachments || [];

        if (attachments.length) {
            if (keep.has(i)) {
                attachments.forEach((a, n) => {
                    if (!a.data) return;
                    parts.push({ text: `[Attachment ${n + 1}]` });
                    parts.push({ inlineData: { mimeType: a.mime, data: a.data } });
                });
            } else {
                text += `\n[${attachments.length} file(s) were attached here but are no longer available.]`;
            }
        }

        if (!text.trim()) text = DEFAULT_FILE_PROMPT;
        if (r.role === "user") text = withReply(text, r.reply);
        parts.push({ text });                       // files first, then text
        return { role: r.role, parts };
    });
}

/* =========================================
   SAVED CHATS (up to 5, in localStorage)
========================================= */
function chatTitle(recs) {
    const first = recs.find(r => r.role === "user");
    const text = (first?.text || "").trim() || (first?.attachments?.length ? "Chat with files" : "New chat");
    return text.length > 40 ? text.slice(0, 40) + "…" : text;
}

// Full image data is never stored (too big); only small thumbnails.
function persistable(recs) {
    return recs.slice(-MAX_HISTORY_MESSAGES).map(r => ({
        role: r.role,
        text: r.text,
        sources: r.sources,
        images: r.images,
        reply: r.reply,
        places: r.places,
        placesArea: r.placesArea,
        attachments: (r.attachments || []).map(a => ({ mime: a.mime, thumb: a.thumb, name: a.name }))
    }));
}

function readStore() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
        if (saved && Array.isArray(saved.chats)) {
            return {
                activeId: saved.activeId || null,
                chats: saved.chats.filter(c => c && c.id && Array.isArray(c.records))
            };
        }
        const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || "[]");   // old single-chat format
        if (Array.isArray(legacy) && legacy.length) {
            return { activeId: null, chats: [{ id: newId(), title: chatTitle(legacy), updated: Date.now(), records: legacy }] };
        }
    } catch { /* corrupted: start fresh */ }
    return { activeId: null, chats: [] };
}

function writeStore() {
    for (let attempt = 0; attempt <= MAX_CHATS; attempt++) {
        try {
            localStorage.setItem(STORE_KEY, JSON.stringify(store));
            return;
        } catch {
            // storage full: drop thumbnails from the oldest chat that still has some
            const victim = [...store.chats].reverse().find(c => c.records.some(r => r.attachments?.some(a => a.thumb)));
            if (!victim) return;
            for (const r of victim.records) {
                if (r.attachments) r.attachments = r.attachments.map(a => ({ mime: a.mime, name: a.name }));
            }
        }
    }
}

function saveChat() {
    if (records.length) {
        const data = { id: store.activeId, title: chatTitle(records), updated: Date.now(), records: persistable(records) };
        const existing = store.chats.find(c => c.id === store.activeId);

        if (existing) Object.assign(existing, data);
        else store.chats.push(data);

        store.chats.sort((a, b) => b.updated - a.updated);
        // Preserve every saved conversation; new chats are blocked when the limit is reached.
    } else {
        store.chats = store.chats.filter(c => c.id !== store.activeId);   // nothing left to save
    }
    writeStore();
    renderChatPanel();
}

/* ---------- Chats panel ---------- */
const chatsBtn = el("button", "", "Chats");
chatsBtn.id = "chats-btn";
chatsBtn.type = "button";
chatsBtn.setAttribute("aria-haspopup", "true");

const chatsPanel = el("aside", "chats-panel chat-history-sidebar");
chatsPanel.id = "saved-chat-sidebar";
chatsPanel.setAttribute("aria-label", "Saved conversations");
chatsBtn.setAttribute("aria-controls", chatsPanel.id);
const chatShell = document.querySelector(".chat-container");
const historyMedia = window.matchMedia("(min-width: 850px)");
function setHistoryOpen(open) {
    chatsPanel.classList.toggle("show", open);
    chatShell.classList.toggle("history-open", open);
    chatsBtn.setAttribute("aria-expanded", String(open));
}
function closeMobileHistory() {
    if (!historyMedia.matches) setHistoryOpen(false);
}

if (newChat.parentElement.classList.contains("header-actions")) {
    newChat.before(chatsBtn);
} else {
    const wrap = el("div", "header-actions");
    newChat.replaceWith(wrap);
    wrap.append(chatsBtn, newChat);
}
document.querySelector(".chat-container").appendChild(chatsPanel);
setHistoryOpen(historyMedia.matches);
historyMedia.addEventListener("change", e => setHistoryOpen(e.matches));

function timeAgo(t) {
    const m = Math.floor((Date.now() - t) / 60000);
    if (m < 1) return "Just now";
    if (m < 60) return m + " min ago";
    const h = Math.floor(m / 60);
    if (h < 24) return h + " h ago";
    return Math.floor(h / 24) + " d ago";
}

function renderChatPanel() {
    chatsBtn.textContent = `Chats (${store.chats.length}/${MAX_CHATS})`;
    chatsPanel.replaceChildren();
    const heading = el("div", "history-heading");
    heading.append(el("strong", "", "Your chats"));
    const close = el("button", "history-close", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Hide chat history");
    close.addEventListener("click", () => setHistoryOpen(false));
    heading.append(close);
    chatsPanel.append(heading);
    const create = el("button", "history-new", "+ New chat");
    create.type = "button";
    create.addEventListener("click", () => { newChat.click(); closeMobileHistory(); });
    chatsPanel.append(create);
    const list = el("div", "history-list");
    chatsPanel.append(list);

    if (!store.chats.length) list.appendChild(el("div", "chats-empty", "Your chats will appear here."));

    for (const chat of store.chats) {
        const row = el("div", "chat-row" + (chat.id === store.activeId ? " active" : ""));

        const open = el("button", "chat-open");
        open.type = "button";
        if (chat.id === store.activeId) open.setAttribute("aria-current", "true");
        open.append(el("span", "chat-title", chat.title), el("span", "chat-time", timeAgo(chat.updated)));
        open.addEventListener("click", () => switchChat(chat.id));

        const del = el("button", "chat-delete", "×");
        del.type = "button";
        del.title = "Delete chat";
        del.setAttribute("aria-label", "Delete chat");
        del.addEventListener("click", (e) => { e.stopPropagation(); deleteChat(chat.id); });

        row.append(open, del);
        list.appendChild(row);
    }

    if (typeof updateExportVisibility === "function") updateExportVisibility();
    chatsPanel.appendChild(el("div", "chats-hint", `${store.chats.length}/${MAX_CHATS} chats saved on this browser. Delete a chat to make room when full.`));
}

chatsBtn.addEventListener("click", () => setHistoryOpen(!chatsPanel.classList.contains("show")));
document.addEventListener("click", e => {
    if (!historyMedia.matches && !chatsPanel.contains(e.target) && !chatsBtn.contains(e.target))
        setHistoryOpen(false);
});
document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !historyMedia.matches) setHistoryOpen(false);
});

function stopGeneration() {
    genToken++;                       // anything still running from the old chat is ignored
    abortController?.abort();
    setBusy(false);
}

function switchChat(id) {
    closeMobileHistory();
    if (id === store.activeId) return;
    if (busy && !window.confirm("Stop the current response and switch chats?")) return;

    const chat = store.chats.find(c => c.id === id);
    if (!chat) return;

    stopGeneration();
    store.activeId = id;
    records = chat.records.map(r => ({ ...r }));
    pendingFiles = [];
    renderPending();
    writeStore();
    renderConversation();
    renderChatPanel();
}

function deleteChat(id) {
    const target = store.chats.find(c => c.id === id);
    if (!target) return;
    if (!window.confirm('Permanently delete "' + target.title + '"? This cannot be undone.')) return;
    store.chats = store.chats.filter(c => c.id !== id);
    if (id === store.activeId) {
        if (busy) stopGeneration();
        if (store.chats.length) switchChat(store.chats[0].id);
        else startNewChat();
    } else { writeStore(); renderChatPanel(); }
}

function startNewChat() {
    if (store.chats.length >= MAX_CHATS) {
        window.alert("You have 15 saved chats. Delete one before starting another.");
        setHistoryOpen(true);
        return;
    }
    if (busy && !window.confirm("Stop the current response and start a new chat?")) return;
    stopGeneration();
    store.activeId = newId();
    records = [];
    pendingFiles = [];
    renderPending();
    writeStore();
    chatMessages.replaceChildren();
    statusEl.textContent = "● Ready to chat";
    statusEl.className = "status";
    showWelcome();
    renderChatPanel();
    chatInput.focus();
}

/* =========================================
   SCROLLING
   - follows the stream only while you are at the bottom
   - "Latest" pill fades in/out, scrolls smoothly, and can be dismissed with the x
========================================= */
chatMessages.setAttribute("role", "log");
chatMessages.setAttribute("aria-live", "polite");

const jumpPill = el("div", "jump-pill");
const jumpMain = el("button", "jump-main", "↓ Latest");
const jumpClose = el("button", "jump-close", "×");
jumpMain.type = jumpClose.type = "button";
jumpClose.title = "Dismiss";
jumpClose.setAttribute("aria-label", "Dismiss");
jumpPill.append(jumpMain, jumpClose);
document.querySelector(".chat-container").appendChild(jumpPill);

let stickToBottom = true;
let autoScrolling = false;   // a smooth scroll is in flight
let followIntent = true;     // we want to end up at the bottom
let jumpDismissed = false;

function updateJump() {
    const dist = chatMessages.scrollHeight - chatMessages.scrollTop - chatMessages.clientHeight;
    stickToBottom = dist < 80;

    if (stickToBottom) jumpDismissed = false;
    if (autoScrolling && dist < 3) autoScrolling = false;

    jumpPill.style.bottom = (document.querySelector(".chat-footer").offsetHeight + 14) + "px";
    jumpPill.classList.toggle("show", !stickToBottom && !jumpDismissed && !autoScrolling);
}

function scrollToBottom(force = false, smooth = false) {
    if (!force && (!stickToBottom || autoScrolling)) return;

    followIntent = true;

    if (smooth) {
        autoScrolling = true;
        jumpPill.classList.remove("show");
        chatMessages.scrollTo({ top: chatMessages.scrollHeight, behavior: "smooth" });

        setTimeout(() => {
            autoScrolling = false;
            if (followIntent) chatMessages.scrollTop = chatMessages.scrollHeight;   // catch up with streamed text
            updateJump();
        }, 900);
    } else {
        chatMessages.scrollTop = chatMessages.scrollHeight;
        stickToBottom = true;
    }
}

// The user took control: stop auto-following.
const userTookOver = () => { autoScrolling = false; followIntent = false; };
chatMessages.addEventListener("wheel", userTookOver, { passive: true });
chatMessages.addEventListener("touchstart", userTookOver, { passive: true });
chatMessages.addEventListener("scroll", updateJump, { passive: true });
window.addEventListener("resize", updateJump);

jumpMain.addEventListener("click", () => {
    jumpDismissed = false;
    scrollToBottom(true, true);
});

jumpClose.addEventListener("click", () => {
    jumpDismissed = true;
    jumpPill.classList.remove("show");
});

/* =========================================
   INPUT: textarea + image attachments
========================================= */
function autosize() {
    chatInput.style.height = "auto";
    chatInput.style.height = Math.min(chatInput.scrollHeight, 200) + "px";
    updateJump();
}

chatInput.addEventListener("input", autosize);

chatInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        chatForm.requestSubmit();
    }
});

function setBusy(value) {
    busy = value;
    chatMessages.setAttribute("aria-busy", String(value));
    chatSend.textContent = value ? "■ Stop" : "Send ↑";
    chatSend.classList.toggle("stop", value);
    chatSend.disabled = false;
}

function flashStatus(message) {
    statusEl.textContent = "● " + message;
    statusEl.className = "status error-status";
    setTimeout(() => {
        if (!busy) { statusEl.textContent = "● Ready to chat"; statusEl.className = "status"; }
    }, 3500);
}

const fileInput = document.createElement("input");
fileInput.type = "file";
fileInput.accept = "image/*,application/pdf,audio/mpeg,video/mp4,.mp3,.mp4";
fileInput.multiple = true;
fileInput.hidden = true;

const attachBtn = el("button", "attach-btn");
attachBtn.type = "button";
attachBtn.title = "Attach images, a PDF, an MP3 or an MP4";
attachBtn.setAttribute("aria-label", "Attach images, a PDF, an MP3 or an MP4");
attachBtn.innerHTML = ICON_CLIP;

const previewStrip = el("div", "attach-preview");

chatForm.insertBefore(attachBtn, chatInput);
chatForm.appendChild(fileInput);
chatForm.parentElement.insertBefore(previewStrip, chatForm);

attachBtn.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => { addFiles(fileInput.files); fileInput.value = ""; });

chatInput.addEventListener("paste", (e) => {
    const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith("image/"));
    if (files.length) { e.preventDefault(); addFiles(files); }
});

const dropZone = document.querySelector(".chat-container");
dropZone.addEventListener("dragover", (e) => {
    if ([...(e.dataTransfer?.types || [])].includes("Files")) { e.preventDefault(); dropZone.classList.add("dragging"); }
});
dropZone.addEventListener("dragleave", (e) => { if (!dropZone.contains(e.relatedTarget)) dropZone.classList.remove("dragging"); });
dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("dragging");
    addFiles(e.dataTransfer?.files || []);
});

function loadViaImg(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Unreadable image")); };
        img.src = url;
    });
}

const loadBitmap = (file) =>
    window.createImageBitmap ? createImageBitmap(file).catch(() => loadViaImg(file)) : loadViaImg(file);

// Resize to max 1280px and re-encode as JPEG so uploads stay small and uniform.
// Resize (up to 2048px, stepping down if the file is too big) and re-encode as JPEG.
async function processImage(file) {
    const bitmap = await loadBitmap(file);
    const bw = bitmap.naturalWidth || bitmap.width;
    const bh = bitmap.naturalHeight || bitmap.height;

    let canvas;
    let data = "";

    for (const side of [2048, 1600, 1280]) {
        const scale = Math.min(1, side / Math.max(bw, bh));

        canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bw * scale));
        canvas.height = Math.max(1, Math.round(bh * scale));

        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff";                              // transparent PNGs become white, not black
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

        for (const quality of [0.85, 0.7, 0.55]) {
            data = canvas.toDataURL("image/jpeg", quality).split(",")[1];
            if (data.length < 1800000) break;                // worker limit is 2,000,000 characters
        }
        if (data.length < 1800000) break;
    }
    bitmap.close?.();

    const ts = Math.min(1, 240 / Math.max(canvas.width, canvas.height));
    const thumb = document.createElement("canvas");
    thumb.width = Math.max(1, Math.round(canvas.width * ts));
    thumb.height = Math.max(1, Math.round(canvas.height * ts));
    thumb.getContext("2d").drawImage(canvas, 0, 0, thumb.width, thumb.height);

    return { mime: "image/jpeg", data, thumb: thumb.toDataURL("image/jpeg", 0.6), name: (file.name || "image").slice(0, 80) };
}

function readAsBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });
}

async function processPdf(file) {
    if (file.size > MAX_PDF_BYTES) throw new Error("pdf-too-large");
    return { mime: "application/pdf", data: await readAsBase64(file), name: (file.name || "document.pdf").slice(0, 80) };
}

function isMediaFile(file) {
    return /^(audio\/(mpeg|mp3)|video\/mp4)$/.test(file.type) || /\.(mp3|mp4)$/i.test(file.name || "");
}

async function processMedia(file) {
    if (file.size > MAX_MEDIA_BYTES) throw new Error("media-too-large");
    const isVideo = file.type === "video/mp4" || /\.mp4$/i.test(file.name || "");
    return { mime: isVideo ? "video/mp4" : "audio/mpeg", data: await readAsBase64(file), name: (file.name || "media").slice(0, 80) };
}

async function addFiles(fileList) {
    const files = [...fileList].filter(f => f.type.startsWith("image/") || f.type === "application/pdf" || isMediaFile(f));
    if (!files.length) {
        if (fileList.length) flashStatus("Only images, PDFs, MP3s and MP4s can be attached.");
        return;
    }

    const room = MAX_FILES - pendingFiles.length;
    if (files.length > room) flashStatus(`You can attach up to ${MAX_FILES} files per message.`);

    for (const file of files.slice(0, Math.max(room, 0))) {
        try {
            let item;

            if (file.type === "application/pdf") {
                if (pendingFiles.filter(f => f.mime === "application/pdf").length >= MAX_PDFS) {
                    flashStatus(`You can attach up to ${MAX_PDFS} PDFs per message.`);
                    continue;
                }
                item = await processPdf(file);
            } else if (isMediaFile(file)) {
                if (pendingFiles.some(f => f.mime.startsWith("audio/") || f.mime.startsWith("video/"))) {
                    flashStatus("You can attach one audio or video file per message.");
                    continue;
                }
                item = await processMedia(file);
            } else {
                item = await processImage(file);
            }

            const total = pendingFiles.reduce((sum, f) => sum + f.data.length, 0) + item.data.length;
            if (total > MAX_TOTAL_ATTACH_CHARS) {
                flashStatus("Those attachments are too large together. Try fewer or smaller files.");
                continue;
            }

            pendingFiles.push(item);
            renderPending();
        } catch (error) {
            flashStatus(
                error.message === "pdf-too-large" ? `That PDF is too large (the limit is ${(MAX_PDF_BYTES / 1048576).toFixed(1)} MB).` :
                error.message === "media-too-large" ? `That audio or video file is too large (the limit is ${Math.round(MAX_MEDIA_BYTES / 1048576)} MB).` :
                "Couldn't read that file. Try a JPG, PNG, WebP, PDF, MP3, or MP4."
            );
        }
    }
}

function renderPending() {
    previewStrip.replaceChildren();
    previewStrip.classList.toggle("has-items", pendingFiles.length > 0);

    pendingFiles.forEach((file, index) => {
        const kind = fileKind(file.mime);
        const box = el("div", "attach-thumb" + (file.thumb ? "" : " attach-doc"));
        box.dataset.kind = kind;

        if (file.thumb) {
            const thumb = el("img");
            thumb.src = file.thumb;
            thumb.alt = "Attached image";
            box.appendChild(thumb);
        } else {
            const badge = kind === "PDF" ? "PDF" : kind === "Audio" ? "MP3" : "MP4";
            box.append(el("span", "attach-doc-icon", badge), el("span", "attach-doc-name", file.name || "file"));
        }

        const remove = el("button", "attach-remove", "×");
        remove.type = "button";
        remove.setAttribute("aria-label", "Remove attachment");
        remove.addEventListener("click", () => { pendingFiles.splice(index, 1); renderPending(); });

        box.appendChild(remove);
        previewStrip.appendChild(box);
    });
    updateJump();
}

/* =========================================
   MESSAGE RENDERING
========================================= */
function createBubble(sender) {
    const bubble = el("div", `msg ${sender}`);
    chatMessages.appendChild(bubble);
    return bubble;
}

function addUserMessage(rec, restored = false) {
    const bubble = createBubble("user");
    bubble.recRef = rec;
    if (restored) bubble.classList.add("restored");

    if (rec.reply?.quote) {
        bubble.appendChild(el("div", "msg-quote", rec.reply.quote.length > 220 ? rec.reply.quote.slice(0, 220) + "…" : rec.reply.quote));
    }

    if (rec.attachments?.length) {
        const row = el("div", "msg-images");
        for (const a of rec.attachments) {
            if (a.thumb) {
                const img = el("img");
                img.src = a.thumb;
                img.alt = "Attached image";
                row.appendChild(img);
            } else {
                row.appendChild(el("span", "msg-file", fileKind(a.mime) + "  " + (a.name || "")));
            }
        }
        bubble.appendChild(row);
    }

    if (rec.text) bubble.appendChild(el("div", "msg-text", rec.text));

    const actions = el("div", "msg-user-actions");
    const edit = el("button", "msg-action");
    edit.type = "button";
    edit.title = "Edit message";
    edit.setAttribute("aria-label", "Edit message");
    edit.innerHTML = ICON_EDIT;
    edit.addEventListener("click", () => startEdit(bubble, rec));
    actions.appendChild(edit);
    bubble.appendChild(actions);

    if (!restored) scrollToBottom(true, true);
    return bubble;
}

function addNotice(text) {
    const bubble = createBubble("bot");
    bubble.innerHTML = renderMarkdown(text);
    return bubble;
}

// Final render of an answer. While streaming (animate = true) the gallery that already
// faded in is KEPT, so it does not flash; sources and action buttons then fade in.
function fillBotBubble(bubble, rec, animate = false) {
    bubble.recRef = rec;
    const gallery = animate ? bubble.querySelector(".image-gallery-section") : null;
    [...bubble.children].forEach(child => { if (child !== gallery) child.remove(); });

    if (!gallery) addImageGallery(bubble, rec.images);

    const answer = el("div", "answer-content");
    answer.innerHTML = renderMarkdown(rec.text, rec.sources || []);
    bubble.appendChild(answer);

    formatCodeBlocks(answer);
    addPlaces(bubble, rec.places, rec.placesArea);
    addSources(bubble, rec.sources);
    addActions(bubble, rec);
}

function addActions(bubble, rec) {
    bubble.querySelector(".msg-actions")?.remove();

    const bar = el("div", "msg-actions");

    const copy = el("button", "msg-action");
    copy.type = "button";
    copy.title = "Copy";
    copy.setAttribute("aria-label", "Copy answer");
    copy.innerHTML = ICON_COPY;
    copy.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(rec.text.replace(CITATION_STRIP, ""));
            copy.innerHTML = ICON_CHECK;
            copy.classList.add("ok");
        } catch {
            copy.title = "Copy failed";
        }
        setTimeout(() => { copy.innerHTML = ICON_COPY; copy.classList.remove("ok"); copy.title = "Copy"; }, 1500);
    });

    const regen = el("button", "msg-action regen");
    regen.type = "button";
    regen.title = "Regenerate";
    regen.setAttribute("aria-label", "Regenerate answer");
    regen.innerHTML = ICON_REGEN;
    regen.addEventListener("click", regenerate);

    bar.append(copy, regen);
    bubble.appendChild(bar);
}

function renderConversation() {
    chatMessages.replaceChildren();

    for (const rec of records) {
        if (rec.role === "user") {
            addUserMessage(rec, true);
        } else {
            const bubble = createBubble("bot");
            bubble.classList.add("restored");          // no fade-in animations for restored chats
            fillBotBubble(bubble, rec);
        }
    }
    followIntent = true;
    chatMessages.scrollTop = chatMessages.scrollHeight;
    stickToBottom = true;
    updateJump();
}

/* =========================================
   LETTER-BY-LETTER FADE
   Every render replaces the answer's HTML, so each recently revealed character is
   wrapped in a <span class="fi"> whose animation-delay is set to minus its age: the fade
   carries on seamlessly across renders instead of restarting.
========================================= */
function createFader() {
    let log = [];          // { from, to, t0, t1 }: characters first rendered between t0 and t1
    let lastTotal = 0;
    let lastTime = 0;

    return function applyFade(root, now) {

        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                const parent = node.parentElement;
                if (!parent || !node.nodeValue || parent.closest("details, .katex, svg, script, style")) {
                    return NodeFilter.FILTER_REJECT;
                }
                return NodeFilter.FILTER_ACCEPT;
            }
        });

        const nodes = [];
        let total = 0;
        while (walker.nextNode()) {
            nodes.push([walker.currentNode, total]);
            total += walker.currentNode.nodeValue.length;
        }

        if (total > lastTotal) {
            log.push({ from: lastTotal, to: total, t0: lastTime || now, t1: now });
        } else if (total < lastTotal) {                      // markdown reflowed: clip the log
            log = log.map(c => ({ ...c, to: Math.min(c.to, total) })).filter(c => c.to > c.from);
        }
        lastTotal = total;
        lastTime = now;
        log = log.filter(c => now - c.t1 < FADE_MS);

        if (!log.length) return;

        // Characters are spread evenly over the time between two renders (true letter by letter).
        const ageOf = (i) => {
            for (const c of log) {
                if (i >= c.from && i < c.to) {
                    const f = (i - c.from + 1) / (c.to - c.from);
                    return now - (c.t0 + f * (c.t1 - c.t0));
                }
            }
            return Infinity;
        };

        const firstFading = log[0].from;

        for (const [node, start] of nodes) {
            const text = node.nodeValue;
            if (start + text.length <= firstFading) continue;

            let k = 0;
            while (k < text.length && !(ageOf(start + k) < FADE_MS)) k++;
            if (k >= text.length) continue;

            const fragment = document.createDocumentFragment();
            if (k > 0) fragment.appendChild(document.createTextNode(text.slice(0, k)));

            for (let j = k; j < text.length; j++) {
                let age = ageOf(start + j);
                if (!isFinite(age)) age = FADE_MS - 1;

                const span = document.createElement("span");
                span.className = "fi";
                span.style.animationDelay = (-Math.max(0, age)) + "ms";
                span.textContent = text[j];
                fragment.appendChild(span);
            }
            node.replaceWith(fragment);
        }
    };
}

/* =========================================
   GENERATION (streaming)
========================================= */
async function generate(restore = null) {

    const token = ++genToken;
    const alive = () => token === genToken;

    setBusy(true);
    abortController = new AbortController();

    statusEl.textContent = "● Thinking...";
    statusEl.className = "status thinking";

    const bubble = createBubble("bot");
    const pending = el("div", "pending-text", "Thinking");
    bubble.appendChild(pending);
    scrollToBottom(true, true);

    const rec = { role: "model", text: "", sources: [], images: [] };
    const fader = createFader();

    let received = "";     // everything the server has sent
    let shown = 0;         // how much of it is revealed
    let ended = false;
    let raf = null;
    let lastDraw = 0;
    let lastTime = 0;
    let carry = 0;
    let speed = 0;         // current typing speed (chars/s), eased so it never jumps
    let drawGap = 16;
    let dirty = false;
    let answerEl = null;
    let doneEvent = null;
    let errorMessage = "";
    let aborted = false;

    function draw(now) {
        if (!answerEl) {
            pending.remove();
            answerEl = el("div", "answer-content streaming");
            bubble.appendChild(answerEl);
        }
        // hide a half-typed "[Source 1" marker until its closing bracket arrives
        const visible = received.slice(0, shown).replace(/\s*\[\s*S[^\]\n]*$/i, "");
        answerEl.innerHTML = renderMarkdown(visible, rec.sources);
        fader(answerEl, now);
        scrollToBottom();
    }

    // Time-based reveal: same pace on any screen, speed eased (see the constants at the top).
    // The render throttle adapts to how long a render takes.
    function tick(now) {
        raf = null;
        if (!alive()) return;

        const dt = lastTime ? Math.min(now - lastTime, 100) : 16;
        lastTime = now;

        const backlog = received.length - shown;

        // Aim to stay about TARGET_LAG_S behind the network: that buffer absorbs Gemini's
        // bursty chunks. The speed EASES toward that aim instead of jumping to it.
        const aim = backlog > 0
            ? Math.min(ended ? MAX_SPEED_ENDED : MAX_SPEED, Math.max(MIN_SPEED, backlog / TARGET_LAG_S))
            : MIN_SPEED;
        speed += (aim - speed) * (1 - Math.exp(-dt / 1000 / SPEED_EASING_S));

        if (backlog > 0) {
            carry += speed * dt / 1000;
            const step = Math.floor(carry);
            if (step > 0) {
                carry -= step;
                shown = Math.min(received.length, shown + step);
                dirty = true;
            }
        }

        if (dirty && (now - lastDraw >= drawGap || shown >= received.length)) {
            const t0 = performance.now();
            draw(now);
            drawGap = Math.max(16, (performance.now() - t0) * 2);
            lastDraw = now;
            dirty = false;
        }

        if (shown < received.length || dirty) raf = requestAnimationFrame(tick);
        else lastTime = 0;
    }

    function handleEvent(evt) {
        if (!alive()) return;
        switch (evt.type) {
            case "status":
                if (!answerEl) pending.textContent = evt.text.replace(/…$/, "");
                statusEl.textContent = "● " + evt.text;
                break;
            case "meta":
                rec.sources = Array.isArray(evt.sources) ? evt.sources : [];
                rec.images = Array.isArray(evt.images) ? evt.images : [];
                addImageGallery(bubble, rec.images);        // fades in via CSS
                break;
            case "delta":
                received += evt.text;
                if (!raf) raf = requestAnimationFrame(tick);
                break;
            case "done":
                doneEvent = evt;
                break;
            case "error":
                errorMessage = friendlyError(evt.code, evt.error);
                break;
        }
    }

    function handleRaw(raw) {
        const line = raw.split("\n").filter(l => l.startsWith("data:")).map(l => l.slice(5).trim()).join("");
        if (!line) return;
        try { handleEvent(JSON.parse(line)); } catch { errorMessage = "The response stream contained an invalid event and may be incomplete."; }
    }

    try {
        let response;
        const location = await locationForRequest(records.at(-1)?.text || "");     // only for place-like questions

        for (let attempt = 0; attempt < 2; attempt++) {
            const session = await ensureSession(attempt > 0);

            response = await fetch(WORKER_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    contents: toContents(),
                    chatMemory: getCrossChatMemory(records.at(-1)?.text || ""),
                    mode: settings.study ? "study" : "default",
                    thinking: settings.thinkingPicker ? settings.thinking : "auto",
                    maps: settings.maps,
                    location,
                    nearMe: settings.location && LOCAL_HINT.test(records.at(-1)?.text || ""),
                    session
                }),
                signal: abortController.signal
            });

            if (response.status === 401 && attempt === 0) { clearSession(); continue; }   // session expired: verify again
            break;
        }

        if (!response.ok || !response.body) {
            let message = "";
            try { message = (await response.json()).error || ""; } catch { /* not JSON */ }
            throw new Error(friendlyError(response.status === 429 ? "rate" : response.status === 413 ? "toolarge" : response.status === 401 ? "verify" : "error", message));
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            buffer = buffer.replace(/\r\n/g, "\n");
          
            let index;
            while ((index = buffer.indexOf("\n\n")) !== -1) {
                handleRaw(buffer.slice(0, index));
                buffer = buffer.slice(index + 2);
            }
        }
        buffer += decoder.decode();
        if (buffer.trim()) handleRaw(buffer);

        ended = true;
        if (!raf && shown < received.length) raf = requestAnimationFrame(tick);

        // let the typewriter finish, then let the last letters finish fading
        await new Promise(resolve => {
            const check = () => (!alive() || shown >= received.length || document.hidden) ? resolve() : setTimeout(check, 30);
            check();
        });
        if (alive() && received && !document.hidden) await wait(FADE_MS + 40);

    } catch (error) {
        if (error.name === "AbortError") aborted = true;
        else errorMessage = errorMessage || friendlyError(error instanceof TypeError ? "network" : "error", error.message);
    }

    if (raf) cancelAnimationFrame(raf);
    if (!alive()) { bubble.remove(); return; }       // the chat was switched or reset meanwhile

    // ----- Finish up -----
    const text = aborted ? received.slice(0, shown) : received;

    if (!text.trim()) {
        if (aborted) {
            bubble.remove();
            statusEl.textContent = "● Stopped";
            statusEl.className = "status";
        } else {
            bubble.replaceChildren();
            bubble.textContent = errorMessage || "No response came back. Please try again.";
            bubble.classList.add("error");
            statusEl.textContent = "● Connection error";
            statusEl.className = "status error-status";

            if (restore) {                                   // give the message (and images) back
                records.pop();
                chatInput.value = restore.text;
                pendingFiles = restore.attachments || [];
                replyTo = restore.reply || null;
                renderReplyBar();
                renderPending();
                autosize();
                saveChat();
            }
        }
    } else {
        rec.text = text;
        if (doneEvent?.sources) rec.sources = doneEvent.sources;
        if (doneEvent?.places?.length) { rec.places = doneEvent.places; rec.placesArea = doneEvent.placesArea || ""; }

        fillBotBubble(bubble, rec, true);

        const finish = doneEvent?.finishReason;
        const incomplete = aborted || !!errorMessage || !doneEvent || doneEvent.completed === false || finish !== "STOP";
        const note =
            aborted ? "Stopped." :
            errorMessage ? errorMessage :
            !doneEvent || !finish || finish === "STREAM_INTERRUPTED" ? "The connection ended before Gemini confirmed the answer was complete." :
            finish === "MAX_TOKENS" ? "The response reached its output token limit." :
            finish === "RECITATION" ? "Gemini stopped because the answer was too close to existing published text." :
            finish !== "STOP" ? "The answer was cut short (" + finish + ")." :
            doneEvent.mapsUnavailable ? "Google Maps lookups aren't available right now, so this answer doesn't use them." : "";
        if (note) bubble.insertBefore(el("div", "msg-note", note), bubble.querySelector(".msg-actions"));
        if (incomplete && !aborted && !["SAFETY","RECITATION","PROHIBITED_CONTENT","SPII","BLOCKLIST"].includes(finish)) {
            const action = el("button","code-copy","Continue");
            action.type="button";
            action.style.position="static";
            action.addEventListener("click", () => {
                if (busy || records.at(-1) !== rec) return;
                chatInput.value = "Continue your previous response from where it ended. Do not repeat the part you already wrote.";
                chatForm.requestSubmit();
            });
            bubble.querySelector(".msg-actions")?.append(action);
        }
        records.push(rec);
        saveChat();
        if (settings.followups && !incomplete) loadFollowups(bubble, token);
        statusEl.textContent = incomplete ? "● Answer incomplete" :
            doneEvent?.groundingUsed && doneEvent?.imageSearchSucceeded ? "● Answered using web search and images" :
            doneEvent?.groundingUsed ? "● Answered using web search" :
            doneEvent?.imageSearchSucceeded ? "● Answered with images" : "● Ready to chat";
        statusEl.className = incomplete ? "status error-status" : "status";
    }

    abortController = null;
    setBusy(false);
    chatInput.focus();
    scrollToBottom();
}

function regenerate() {
    if (busy || records.at(-1)?.role !== "model") return;

    records.pop();
    chatMessages.lastElementChild?.remove();
    saveChat();
    generate();
}

/* =========================================
   SEND / STOP / NEW CHAT / RESTORE
========================================= */
chatForm.addEventListener("submit", (event) => {
    event.preventDefault();

    if (busy) {                                  // the send button is the Stop button while generating
        abortController?.abort();
        return;
    }

    const message = chatInput.value.trim();
    if (!message && !pendingFiles.length) return;
    if (!store.chats.some(c => c.id === store.activeId) && store.chats.length >= MAX_CHATS) {
        window.alert("You have 15 saved chats. Delete one before sending a message in a new chat.");
        setHistoryOpen(true);
        return;
    }

    const attachments = pendingFiles;
    pendingFiles = [];
    renderPending();

    chatInput.value = "";
    autosize();

    const reply = replyTo;
    replyTo = null;
    renderReplyBar();

    const rec = { role: "user", text: message };
    if (attachments.length) rec.attachments = attachments;
    if (reply) rec.reply = reply;

    clearFollowups();
    addUserMessage(rec);
    records.push(rec);
    saveChat();

    generate({ text: message, attachments, reply });
});

newChat.addEventListener("click", () => {
    if (!records.length && !busy) { chatInput.focus(); return; }   // already an empty chat
    startNewChat();
});

window.addEventListener("DOMContentLoaded", () => {      // after the deferred marked/DOMPurify scripts
    store = readStore();

    const active = store.chats.find(c => c.id === store.activeId)
        || [...store.chats].sort((a, b) => b.updated - a.updated)[0];

    if (active) {
        store.activeId = active.id;
        records = active.records.map(r => ({ ...r }));
        renderConversation();
    } else {
        store.activeId = newId();
        showWelcome();
    }
    renderChatPanel();
});

/* =========================================
   SETTINGS (every optional feature is OFF by default; only the cursor starts on)
========================================= */
const SETTINGS_KEY = "ai-settings-v1";
const settings = { cursor: true, voice: false, export: false, followups: false, study: false, maps: false, location: false, thinkingPicker: false, thinking: "auto" };

try {
    const saved = localStorage.getItem(SETTINGS_KEY);
    if (saved) Object.assign(settings, JSON.parse(saved));
    else if (localStorage.getItem("custom-cursor") === "off") settings.cursor = false;   // older version's key
} catch { /* ignore */ }

settings.cursor = window.SiteUI.getCursor(settings.cursor);
window.addEventListener("site-cursor-change", event => {
    settings.cursor = event.detail;
    saveSettings();
});

function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* ignore */ }
}

/* =========================================
   FRIENDLY ERRORS
========================================= */
function friendlyError(code, message) {
    switch (code) {
        case "quota":    return "The AI has reached its free daily limit and needs a break. It resets every day, so please try again tomorrow.";
        case "rate":     return "You're sending messages a little too fast. Give it a few seconds and try again.";
        case "timeout":  return "That took too long to answer. Please try again, or try a simpler question.";
        case "blocked":  return "Gemini's safety filters blocked that response. Try rephrasing your question.";
        case "limit":    return "The answer hit the length limit. Try asking for something shorter or more specific.";
        case "verify":   return "I couldn't complete the security check. Refresh the page and try again. If it keeps happening, an ad or script blocker may be blocking challenges.cloudflare.com.";
        case "busy":     return message || "The AI is busy right now. Please wait a few seconds and try again.";
        case "network":  return "I can't reach the server right now. Check your internet connection and try again.";
        case "toolarge": return "That message or attachment is too large. Try a smaller file or a shorter message.";
        default:         return message && message.length < 220 ? message : "Something went wrong on my end. Please try again.";
    }
}

/* =========================================
   WELCOME SCREEN + CLICKABLE SUGGESTIONS
========================================= */
// Four are picked at random for every new chat and page load. Add or remove lines freely.
const STARTER_POOL = [
"Explain how vaccines train the immune system",
    "What happened in AI news this week?",
    "Help me outline an essay on climate policy",
    "Quiz me on the French Revolution",
    "Summarize the main causes of World War I",
    "Who is better, Kylian Mbappé or Lamine Yamal?",
    "Write a Python function that reverses a linked list",
    "What are the top technology headlines today?",
    "Help me build a weekly study plan for finals",
    "Explain compound interest with a simple example",
    "How do black holes form?",
    "Give me tips for writing a stronger thesis statement",
    "What's the difference between a virus and a bacterium?",
    "Teach me how neural networks learn",
    "Show me pictures of the Northern Lights and explain how they form",
    "Walk me through the Pythagorean theorem step by step",
    "What's new in space exploration this month?",
    "Compare renewable and fossil fuel energy",
    "Explain how the stock market works",
    "How should I prepare for a job interview?",
   "What period is it at HSHCS right now?",
    "How long until the next period ends?",
    "What AP classes does HSHCS offer?",
    "Who should I contact to change my schedule?",
    "What clubs and sports does our school offer?",
    "Do we have school tomorrow?",
    "What academic programs are available at HSHCS?",
    "How do I contact my guidance counselor?",
    "Tell me about our school's nursing program",
    "What college opportunities are available at HSHCS?",
    "When are the next Regents exams?",
    "Show me the HSHCS bell schedule"
];

function pickStarters(count = 4) {
    const pool = [...STARTER_POOL];
    for (let i = pool.length - 1; i > 0; i--) {              // Fisher-Yates shuffle
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, count);
}

function showWelcome() {
    const template = document.getElementById("welcome-tpl");
    if (!template) return;

    const fragment = template.content.cloneNode(true);
    const box = fragment.querySelector(".starter-chips");

    if (box) {
        box.replaceChildren();
        for (const prompt of pickStarters()) {
            const chip = el("button", "starter", prompt);
            chip.type = "button";
            chip.dataset.prompt = prompt;
            box.appendChild(chip);
        }
    }
    chatMessages.appendChild(fragment);
}

chatMessages.addEventListener("click", (e) => {
    const chip = e.target.closest(".starter, .followup");
    if (!chip || busy) return;

    chatInput.value = chip.dataset.prompt || chip.textContent;
    autosize();
    chatForm.requestSubmit();
});

/* =========================================
   FOLLOW-UP SUGGESTIONS (optional)
========================================= */
function clearFollowups() {
    document.querySelectorAll(".followups").forEach(node => node.remove());
}

async function loadFollowups(bubble, token) {
    try {
        const recent = records.slice(-6).map(r => ({ role: r.role, parts: [{ text: r.text || "(attachment)" }] }));

        const response = await fetch(WORKER_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "followups", contents: recent, session: await ensureSession() }),
            signal: AbortSignal.timeout(15000)
        });
        if (!response.ok) { console.warn("Follow-up suggestions unavailable (HTTP " + response.status + ")."); return; }

        const { suggestions } = await response.json();

        if (token !== genToken || busy || !bubble.isConnected) return;     // the user already moved on
        if (!Array.isArray(suggestions) || !suggestions.length) { console.warn("Follow-up suggestions came back empty."); return; }

        clearFollowups();
        const box = el("div", "followups");
        for (const question of suggestions.slice(0, 3)) {
            const button = el("button", "followup", question);
            button.type = "button";
            box.appendChild(button);
        }
        bubble.appendChild(box);
        scrollToBottom();
    } catch { /* suggestions are optional: fail quietly */ }
}

/* =========================================
   EXPORT (optional): Markdown download or print to PDF
========================================= */
const exportBtn = el("button", "", "Export");
exportBtn.id = "export-btn";
exportBtn.type = "button";
exportBtn.hidden = true;
chatsBtn.after(exportBtn);

const exportMenu = el("div", "export-menu");
const markdownItem = el("button", "export-item", "Download as Markdown");
const pdfItem = el("button", "export-item", "Save as PDF");
markdownItem.type = pdfItem.type = "button";
exportMenu.append(markdownItem, pdfItem);
document.querySelector(".chat-container").appendChild(exportMenu);

function updateExportVisibility() {
    exportBtn.hidden = !(settings.export && records.length > 0);
    if (exportBtn.hidden) exportMenu.classList.remove("show");
}

const escapeHTML = (value) => String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function fileSafeName() {
    return (chatTitle(records).replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 40) || "chat").toLowerCase();
}

function buildMarkdown() {
    const lines = [`# ${chatTitle(records)}`, "", `_Exported ${new Date().toLocaleString()}_`, ""];

    for (const r of records) {
        if (r.role === "user") {
            lines.push("**You**", "");
            for (const a of r.attachments || []) lines.push(`_[${fileKind(a.mime)} attached: ${a.name || "file"}]_`, "");
            if (r.text) lines.push(r.text, "");
        } else {
            lines.push("**Assistant**", "", r.text.replace(CITATION_STRIP, "").trim(), "");
            if (r.sources?.length) {
                lines.push("Sources:", ...r.sources.map(s => `- [${s.title}](${s.url})`), "");
            }
        }
        lines.push("---", "");
    }
    return lines.join("\n");
}

function printChat() {
    const sections = records.map(r => {
        if (r.role === "user") {
            const files = (r.attachments || []).map(a => `<span class="f">${escapeHTML((fileKind(a.mime) + ": ") + (a.name || "file"))}</span>`).join(" ");
            return `<section class="u"><h4>You</h4>${files ? `<p>${files}</p>` : ""}<p>${escapeHTML(r.text || "").replace(/\n/g, "<br>")}</p></section>`;
        }
        const sources = r.sources?.length
            ? `<h5>Sources</h5><ol>${r.sources.map(s => `<li><a href="${escapeHTML(s.url)}">${escapeHTML(s.title)}</a></li>`).join("")}</ol>`
            : "";
        return `<section class="a"><h4>Assistant</h4>${renderMarkdown(r.text.replace(CITATION_STRIP, ""), [])}${sources}</section>`;
    }).join("");

    const doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHTML(chatTitle(records))}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/katex.min.css">
<style>
body{font:14px/1.6 Georgia,'Times New Roman',serif;color:#111;max-width:760px;margin:24px auto;padding:0 16px}
h1{font-size:22px;margin:0 0 4px}.meta{color:#666;margin:0 0 24px;font-size:12px}
section{margin:0 0 18px;padding:0 0 14px;border-bottom:1px solid #ddd;page-break-inside:avoid}
h4{margin:0 0 6px;font:700 11px/1 Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#555}
h5{margin:12px 0 4px;font:700 12px Arial,sans-serif}.u{background:#f4f6fb;padding:10px 12px;border-radius:6px;border:0}
.f{display:inline-block;background:#e4e8f2;border-radius:4px;padding:1px 6px;font:12px Arial,sans-serif;margin-right:4px}
pre{background:#f5f5f5;padding:10px;border-radius:6px;white-space:pre-wrap;word-break:break-word;font-size:12px}
code{font-family:Consolas,monospace}table{border-collapse:collapse}td,th{border:1px solid #bbb;padding:4px 8px}
a{color:#0b57d0;word-break:break-all}img{max-width:100%}
</style></head><body><h1>${escapeHTML(chatTitle(records))}</h1><p class="meta">Exported ${escapeHTML(new Date().toLocaleString())}</p>${sections}</body></html>`;

    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    document.body.appendChild(frame);

    frame.onload = () => setTimeout(() => {
        try { frame.contentWindow.focus(); frame.contentWindow.print(); }
        catch { flashStatus("Couldn't open the print dialog."); }
        setTimeout(() => frame.remove(), 60000);
    }, 500);
    frame.srcdoc = doc;
}

exportBtn.addEventListener("click", () => { closeMobileHistory(); exportMenu.classList.toggle("show"); });
chatsBtn.addEventListener("click", () => exportMenu.classList.remove("show"));
document.addEventListener("click", (e) => {
    if (!exportMenu.contains(e.target) && !exportBtn.contains(e.target)) exportMenu.classList.remove("show");
});

markdownItem.addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([buildMarkdown()], { type: "text/markdown;charset=utf-8" }));
    const link = el("a");
    link.href = url;
    link.download = fileSafeName() + ".md";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    exportMenu.classList.remove("show");
});

pdfItem.addEventListener("click", () => { exportMenu.classList.remove("show"); printChat(); });

/* =========================================
   VOICE INPUT (optional): the browser's built-in speech recognition
========================================= */
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
const ICON_MIC = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>`;

const micBtn = el("button", "mic-btn");
micBtn.type = "button";
micBtn.hidden = true;
micBtn.title = "Voice input";
micBtn.setAttribute("aria-label", "Voice input");
micBtn.innerHTML = ICON_MIC;
chatForm.insertBefore(micBtn, chatSend);

let recognition = null;
let listening = false;

function setListening(value) {
    listening = value;
    micBtn.classList.toggle("listening", value);
    micBtn.setAttribute("aria-pressed", String(value));
}

function stopVoice() {
    try { recognition?.stop(); } catch { /* already stopped */ }
    setListening(false);
}

function startVoice() {
    if (!SpeechRec) return;

    recognition = new SpeechRec();
    recognition.lang = navigator.language || "en-US";
    recognition.interimResults = true;
    recognition.continuous = true;

    const base = chatInput.value ? chatInput.value.trimEnd() + " " : "";

    recognition.onresult = (event) => {
        let transcript = "";
        for (let i = 0; i < event.results.length; i++) transcript += event.results[i][0].transcript;
        chatInput.value = base + transcript;
        autosize();
    };
    recognition.onerror = (event) => {
        flashStatus(event.error === "not-allowed" ? "Microphone access was blocked. Allow it in your browser to use voice input." : "Voice input stopped.");
        stopVoice();
    };
    recognition.onend = () => setListening(false);

    try { recognition.start(); setListening(true); }
    catch { flashStatus("Voice input couldn't start. Please try again."); }
}

micBtn.addEventListener("click", () => (listening ? stopVoice() : startVoice()));

function applyVoice() {
    const on = settings.voice && !!SpeechRec;
    micBtn.hidden = !on;
    if (!on && listening) stopVoice();
}

/* =========================================
   THINKING LEVEL PICKER (optional)
========================================= */
const THINK_LEVELS = [
    ["auto", "Auto", "Picks for each question"],
    ["fast", "Fast", "Quickest answers"],
    ["balanced", "Balanced", "A little reasoning"],
    ["deep", "Deep", "Better at hard problems"],
    ["max", "Max", "Slowest and most careful"]
];

const thinkWrap = el("div", "think-wrap");
thinkWrap.hidden = true;

const thinkBtn = el("button", "think-btn");
thinkBtn.type = "button";
thinkBtn.title = "Thinking level";
thinkBtn.setAttribute("aria-label", "Thinking level");
thinkBtn.setAttribute("aria-haspopup", "listbox");
thinkBtn.setAttribute("aria-expanded", "false");

const thinkLabel = el("span", "think-label");
const thinkChevron = el("span", "think-chevron");
thinkChevron.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>`;
thinkBtn.append(thinkLabel, thinkChevron);

const thinkMenu = el("div", "think-menu");
thinkMenu.setAttribute("role", "listbox");

for (const [value, label, hint] of THINK_LEVELS) {
    const item = el("button", "think-item");
    item.type = "button";
    item.dataset.value = value;
    item.setAttribute("role", "option");

    const text = el("span", "think-item-text");
    text.append(el("span", "think-item-name", label), el("span", "think-item-hint", hint));
    item.append(text, el("span", "think-check", "✓"));

    item.addEventListener("click", () => {
        settings.thinking = value;
        saveSettings();
        renderThink();
        setThinkOpen(false);
    });
    thinkMenu.appendChild(item);
}

function renderThink() {
    const current = THINK_LEVELS.find(level => level[0] === settings.thinking) || THINK_LEVELS[0];
    thinkLabel.textContent = current[1];
    thinkMenu.querySelectorAll(".think-item").forEach(item => item.setAttribute("aria-selected", String(item.dataset.value === current[0])));
}

function setThinkOpen(open) {
    thinkMenu.classList.toggle("show", open);
    thinkBtn.setAttribute("aria-expanded", String(open));
}

thinkBtn.addEventListener("click", () => setThinkOpen(!thinkMenu.classList.contains("show")));
document.addEventListener("click", (e) => { if (!thinkWrap.contains(e.target)) setThinkOpen(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") setThinkOpen(false); });

thinkWrap.append(thinkBtn, thinkMenu);
chatForm.insertBefore(thinkWrap, micBtn);
renderThink();

/* =========================================
   LOCATION + GOOGLE MAPS PLACE CARDS (optional)
   The location is only read, rounded to about 100 m, and sent with place-like questions
   ("near me", restaurants, directions...), and only when both switches are on.
========================================= */
let lastLocation = null;

function readLocation(timeout = 4000) {
    return new Promise((resolve) => {
        if (!navigator.geolocation) return resolve(null);

        navigator.geolocation.getCurrentPosition(
            (position) => {
                lastLocation = { lat: position.coords.latitude, lng: position.coords.longitude, time: Date.now() };
                resolve(lastLocation);
            },
            () => resolve(null),
            { timeout, maximumAge: 600000 }
        );
    });
}

async function locationForRequest(text) {
    if (!settings.location || !LOCAL_HINT.test(text || "")) return null;

    const found = (lastLocation && Date.now() - lastLocation.time < 15 * 60000) ? lastLocation : await readLocation();
    if (!found) return null;

    return { lat: Math.round(found.lat * 1000) / 1000, lng: Math.round(found.lng * 1000) / 1000 };
}

function formatDistance(meters) {
    if (!Number.isFinite(meters)) return "";

    if (/-(US|GB|LR|MM)$/i.test(navigator.language || "")) {                  // miles for the US and UK
        const feet = meters * 3.28084;
        return feet < 500 ? Math.round(feet / 10) * 10 + " ft" : (meters / 1609.344).toFixed(1) + " mi";
    }
    return meters < 1000 ? Math.round(meters / 10) * 10 + " m" : (meters / 1000).toFixed(1) + " km";
}

function externalLink(text, href, className) {
    const link = el("a", className || "", text);
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
}

// Place cards. Real map data from Geoapify (OpenStreetMap), or Google Maps when that tool was used.
function addPlaces(container, places, area = "") {
    if (!Array.isArray(places) || !places.length) return;

    const fromGeoapify = places.some(p => p.source === "geoapify");

    const section = el("section", "places-section");
    const heading = el("div", "places-heading");
    const title = !fromGeoapify ? "Places · Google Maps" : (area && area !== "your location" ? "Places near " + area : "Places nearby");
    heading.append(el("span", "places-icon", "⌖"), el("span", "places-title", title));

    const grid = el("div", "places-grid");

    places.slice(0, 8).forEach((place, index) => {
        let uri;
        try {
            const url = new URL(place.uri);
            if (url.protocol !== "https:") return;
            uri = url.href;
        } catch { return; }

        const name = String(place.title || "Place");
        const card = el("div", "place-card");

        if (!fromGeoapify && index === 0 && MAPS_EMBED_KEY && place.placeId) {      // optional Google map preview
            const frame = document.createElement("iframe");
            frame.className = "place-map";
            frame.loading = "lazy";
            frame.title = "Map preview of " + name;
            frame.referrerPolicy = "no-referrer-when-downgrade";
            frame.src = "https://www.google.com/maps/embed/v1/place?key=" + encodeURIComponent(MAPS_EMBED_KEY) + "&q=place_id:" + encodeURIComponent(place.placeId);
            card.appendChild(frame);
        }

        card.appendChild(externalLink(name, uri, "place-name"));

        const links = el("div", "place-links");

        if (place.source === "geoapify" && Number.isFinite(place.lat) && Number.isFinite(place.lon)) {
            const meta = [formatDistance(place.distance), place.cuisine].filter(Boolean).join(" · ");
            if (meta) card.appendChild(el("div", "place-meta", meta));
            if (place.address) card.appendChild(el("div", "place-address", place.address));
            if (place.hours && place.hours.length <= 60) card.appendChild(el("div", "place-hours", "Hours: " + place.hours));

            links.append(
                externalLink("Directions ↗", "https://www.google.com/maps/dir/?api=1&destination=" + place.lat + "," + place.lon, "place-link"),
                externalLink("Map ↗", uri, "place-link")
            );
        } else {
            links.append(
                externalLink("Open in Maps ↗", uri, "place-link"),
                externalLink("Directions ↗", "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(name) +
                    (place.placeId ? "&destination_place_id=" + encodeURIComponent(place.placeId) : ""), "place-link")
            );
        }

        card.appendChild(links);
        grid.appendChild(card);
    });

    if (!grid.children.length) return;

    const note = el("p", "places-note");
    if (fromGeoapify) {
        note.append("Places by ", externalLink("Geoapify", "https://www.geoapify.com/"), " · © ",
            externalLink("OpenStreetMap", "https://www.openstreetmap.org/copyright"),
            " contributors. Hours and details can be incomplete.");
    } else {
        note.textContent = "Place details come from Google Maps and may differ from real conditions.";
    }

    section.append(heading, grid, note);
    container.appendChild(section);
}

/* =========================================
   REPLY TO A QUOTE: select text in any message, then press Reply
========================================= */
let replyTo = null;                                         // { quote, context }

const replyBar = el("div", "reply-bar");
replyBar.hidden = true;
previewStrip.before(replyBar);

function renderReplyBar() {
    replyBar.replaceChildren();
    replyBar.hidden = !replyTo;
    if (!replyTo) { updateJump(); return; }

    const quote = replyTo.quote.length > 160 ? replyTo.quote.slice(0, 160) + "…" : replyTo.quote;
    const remove = el("button", "reply-remove", "×");
    remove.type = "button";
    remove.setAttribute("aria-label", "Cancel reply");
    remove.addEventListener("click", () => { replyTo = null; renderReplyBar(); });

    replyBar.append(el("span", "reply-label", "Replying to"), el("span", "reply-quote", "“" + quote + "”"), remove);
    updateJump();
}

const replyPop = el("button", "reply-pop", "↩ Reply");
replyPop.type = "button";
replyPop.hidden = true;
document.body.appendChild(replyPop);

let pendingQuote = null;
let selectionTimer = null;

function hideReplyPop() {
    pendingQuote = null;
    replyPop.classList.remove("show");
    setTimeout(() => { if (!pendingQuote) replyPop.hidden = true; }, 160);
}

function elementOf(node) {
    return node?.nodeType === 1 ? node : node?.parentElement;
}

function currentSelection() {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;

    const text = selection.toString().replace(/\s+/g, " ").trim();
    if (text.length < 3 || text.length > 800) return null;

    const range = selection.getRangeAt(0);
    const startMsg = elementOf(range.startContainer)?.closest(".msg");
    const endMsg = elementOf(range.endContainer)?.closest(".msg");
    if (!startMsg || startMsg !== endMsg || !startMsg.recRef) return null;     // one finished message only

    if (!elementOf(range.commonAncestorContainer)?.closest(".answer-content, .msg-text")) return null;

    const rect = range.getBoundingClientRect();
    if (!rect.width && !rect.height) return null;

    return { text, rec: startMsg.recRef, rect };
}

document.addEventListener("selectionchange", () => {
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(() => {
        const info = currentSelection();
        if (!info) { if (!replyPop.hidden) hideReplyPop(); return; }

        pendingQuote = { quote: info.text, context: (info.rec.text || "").replace(CITATION_STRIP, "").trim() };

        replyPop.hidden = false;
        replyPop.style.left = Math.min(Math.max(info.rect.left + info.rect.width / 2, 50), window.innerWidth - 50) + "px";
        replyPop.style.top = Math.max(info.rect.top - 42, 8) + "px";
        requestAnimationFrame(() => replyPop.classList.add("show"));
    }, 220);
});

replyPop.addEventListener("mousedown", (e) => e.preventDefault());      // keep the text selected while clicking
replyPop.addEventListener("click", () => {
    if (!pendingQuote) return;
    replyTo = pendingQuote;
    window.getSelection()?.removeAllRanges();
    hideReplyPop();
    renderReplyBar();
    chatInput.focus();
});
chatMessages.addEventListener("scroll", () => { if (!replyPop.hidden) hideReplyPop(); }, { passive: true });

/* =========================================
   EDIT A MESSAGE: cut the chat back to that point, replace the text, answer again
========================================= */
const ICON_EDIT = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>`;

function startEdit(bubble, rec) {
    if (busy) { flashStatus("Wait for the answer to finish, or press Stop, before editing."); return; }
    if (bubble.classList.contains("editing")) return;

    bubble.classList.add("editing");

    const textEl = bubble.querySelector(".msg-text");
    const actions = bubble.querySelector(".msg-user-actions");
    if (textEl) textEl.hidden = true;
    if (actions) actions.hidden = true;

    const area = el("textarea", "edit-area");
    area.value = rec.text || "";
    area.rows = 1;

    const save = el("button", "edit-save", "Save & resend");
    const cancel = el("button", "edit-cancel", "Cancel");
    save.type = cancel.type = "button";

    const bar = el("div", "edit-bar");
    bar.append(cancel, save);
    bubble.append(area, bar);

    const fit = () => { area.style.height = "auto"; area.style.height = Math.min(area.scrollHeight, 260) + "px"; };
    area.addEventListener("input", fit);
    area.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); save.click(); }
        if (e.key === "Escape") { e.stopPropagation(); cancel.click(); }
    });
    fit();
    area.focus();
    area.setSelectionRange(area.value.length, area.value.length);

    cancel.addEventListener("click", () => {
        area.remove();
        bar.remove();
        if (textEl) textEl.hidden = false;
        if (actions) actions.hidden = false;
        bubble.classList.remove("editing");
    });

    save.addEventListener("click", () => {
        const newText = area.value.trim();
        if (!newText && !rec.attachments?.length) return;

        const index = records.indexOf(rec);
        if (index < 0 || busy) { cancel.click(); return; }

        clearFollowups();
        records.length = index;                             // drop this message and everything after it
        while (bubble.nextSibling) bubble.nextSibling.remove();
        bubble.remove();

        const edited = { ...rec, text: newText };
        addUserMessage(edited);
        records.push(edited);
        saveChat();

        generate({ text: newText, attachments: edited.attachments || [], reply: edited.reply });
    });
}

/* =========================================
   SOURCE BUBBLES CLOSE WITH A QUICK FADE TOO
   (Works alongside the older close listeners in this page: they now fade too, so nothing needs deleting.)
========================================= */
const detailsOpen = typeof HTMLDetailsElement !== "undefined"
    ? Object.getOwnPropertyDescriptor(HTMLDetailsElement.prototype, "open")
    : null;

function citationIsOpen(details) {
    return detailsOpen ? detailsOpen.get.call(details) : details.open;
}

function closeCitation(details) {
    if (!citationIsOpen(details) || details.classList.contains("closing")) return;

    details.classList.add("closing");
    setTimeout(() => {
        if (detailsOpen) detailsOpen.set.call(details, false); else details.open = false;
        details.classList.remove("closing");
    }, 160);
}

// Anything that sets `details.open = false` on a source bubble (including the older instant-close
// listeners in this page) now fades it out instead, so the animation never gets cut short.
if (detailsOpen) {
    Object.defineProperty(HTMLDetailsElement.prototype, "open", {
        configurable: true,
        enumerable: true,
        get() { return detailsOpen.get.call(this); },
        set(value) {
            if (!value && this.classList?.contains("source-citation") && detailsOpen.get.call(this)) { closeCitation(this); return; }
            detailsOpen.set.call(this, value);
        }
    });
}

chatMessages.addEventListener("click", (e) => {
    const summary = e.target.closest(".source-citation > summary");
    if (!summary) return;

    const details = summary.parentElement;
    if (details.classList.contains("closing")) { e.preventDefault(); return; }       // mid-fade: ignore the click
    if (citationIsOpen(details)) { e.preventDefault(); closeCitation(details); }
});

// Opening one bubble fades the others out; clicking anywhere else fades the open one out.
chatMessages.addEventListener("toggle", (e) => {
    const opened = e.target;
    if (!opened.matches?.("details.source-citation") || !citationIsOpen(opened)) return;
    document.querySelectorAll("details.source-citation[open]").forEach(other => { if (other !== opened) closeCitation(other); });
}, true);

document.addEventListener("click", (e) => {
    document.querySelectorAll("details.source-citation[open]").forEach(d => { if (!d.contains(e.target)) closeCitation(d); });
});

/* =========================================
   APPLY SETTINGS + NOTICE POPUP
========================================= */
const modeBadge = el("span", "mode-badge", "Study mode");
modeBadge.hidden = true;
document.querySelector(".header-title h2")?.appendChild(modeBadge);

function applySettings() {
    applyCursor();
    applyVoice();
    updateExportVisibility();
    modeBadge.hidden = !settings.study;
    thinkWrap.hidden = !settings.thinkingPicker;
    if (thinkWrap.hidden) setThinkOpen(false);
    if (!settings.followups) clearFollowups();
}

function applyCursor() {
    window.SiteUI.setCursor(settings.cursor);
}

applySettings();
function refreshAISettings(){
    try {
        const latest=JSON.parse(localStorage.getItem(SETTINGS_KEY)||"{}");
        Object.assign(settings,latest);
        settings.cursor=window.SiteUI.getCursor(settings.cursor);
        renderThink();applySettings();
    } catch {}
}
window.addEventListener("storage",event=>{
    if(event.key===SETTINGS_KEY||event.key==="site-cursor")refreshAISettings();
});
window.addEventListener("pageshow",event=>{if(event.persisted)refreshAISettings();});

/* =========================================
   HUMAN CHECK (Cloudflare Turnstile), optional
   One invisible check per browser every few hours; after that the worker's signed session is
   used, so messages are not slowed down. Does nothing while TURNSTILE_SITE_KEY is "".
========================================= */
let sessionToken = "";
let sessionExpiry = 0;
let turnstileWidget = null;
let challengeResolve = null;
let challengeReject = null;

try {
    const saved = JSON.parse(sessionStorage.getItem("ai-session") || "null");
    if (saved && saved.exp > Date.now()) { sessionToken = saved.token; sessionExpiry = saved.exp; }
} catch { /* ignore */ }

function clearSession() {
    sessionToken = "";
    sessionExpiry = 0;
    try { sessionStorage.removeItem("ai-session"); } catch { /* ignore */ }
}

function loadTurnstile() {
    return new Promise((resolve, reject) => {
        if (window.turnstile) return resolve();
        const script = document.createElement("script");
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error("blocked"));
        document.head.appendChild(script);
    });
}

async function runChallenge() {
    await loadTurnstile();

    return new Promise((resolve, reject) => {
        challengeResolve = resolve;
        challengeReject = reject;

        let box = document.querySelector(".turnstile-box");
        if (!box) {
            box = el("div", "turnstile-box");
            document.body.appendChild(box);
        }

        if (turnstileWidget === null) {
            turnstileWidget = turnstile.render(box, {
                sitekey: TURNSTILE_SITE_KEY,
                execution: "execute",
                appearance: "interaction-only",           // invisible unless Cloudflare needs a click
                callback: (token) => challengeResolve?.(token),
                "error-callback": (code) => { challengeReject?.(new Error("Turnstile error " + code)); return true; },
                "timeout-callback": () => challengeReject?.(new Error("challenge timed out"))
            });
        } else {
            turnstile.reset(turnstileWidget);
        }

        turnstile.execute(turnstileWidget);
        setTimeout(() => reject(new Error("challenge timed out")), 30000);
    });
}

function storeSession(token, seconds, margin = 300) {
    sessionToken = token;
    sessionExpiry = Date.now() + (seconds - margin) * 1000;
    try { sessionStorage.setItem("ai-session", JSON.stringify({ token: sessionToken, exp: sessionExpiry })); } catch { /* ignore */ }
}

async function ensureSession(force = false) {
    if (!TURNSTILE_SITE_KEY) return null;
    if (!force && sessionToken && Date.now() < sessionExpiry) return sessionToken;

    try {
        const token = await runChallenge();

        const response = await fetch(WORKER_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "verify", token })
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok || !data.session) {
            console.warn("Security check rejected by the worker:", response.status, data.error || "");
            throw new Error("verify failed");
        }

        storeSession(data.session, data.expiresInSeconds || 3600);
        return sessionToken;
    } catch (reason) {
        console.warn("Security check failed:", reason?.message || reason);
        throw new Error(friendlyError("verify"));
    }
}

/* =========================================
   IMAGE VIEWER (click a gallery image to enlarge it)
   Shows the small thumbnail instantly, then swaps in the full-size picture if the worker sent one
   and it loads. Arrow keys or the arrows move through the gallery; Esc or a click outside closes.
========================================= */
const lightbox = el("div", "lightbox");
lightbox.hidden = true;
lightbox.setAttribute("role", "dialog");
lightbox.setAttribute("aria-modal", "true");
lightbox.setAttribute("aria-label", "Image viewer");

const lbImage = el("img", "lightbox-img");
const lbTitle = el("div", "lightbox-title");
const lbLink = el("a", "lightbox-link", "Open source page ↗");
lbLink.target = "_blank";
lbLink.rel = "noopener noreferrer";
const lbCount = el("span", "lightbox-count");
const lbClose = el("button", "lightbox-btn lightbox-close", "×");
const lbPrev = el("button", "lightbox-btn lightbox-prev", "‹");
const lbNext = el("button", "lightbox-btn lightbox-next", "›");
lbClose.type = lbPrev.type = lbNext.type = "button";
lbClose.setAttribute("aria-label", "Close");
lbPrev.setAttribute("aria-label", "Previous image");
lbNext.setAttribute("aria-label", "Next image");

const lbBar = el("div", "lightbox-bar");
lbBar.append(lbTitle, el("div", "lightbox-meta"));
lbBar.lastChild.append(lbCount, lbLink);
lightbox.append(lbImage, lbBar, lbClose, lbPrev, lbNext);
document.body.appendChild(lightbox);

let lbItems = [];
let lbIndex = 0;
let lbReturnFocus = null;

function lbRender() {
    const item = lbItems[lbIndex];
    if (!item) return;

    lbImage.classList.remove("sharp");
    lbImage.alt = item.title || "Image";
    lbImage.src = item.thumb;
    lbTitle.textContent = item.title || "";
    lbLink.href = item.page || "#";
    lbLink.hidden = !item.page;
    lbCount.textContent = lbItems.length > 1 ? `${lbIndex + 1} / ${lbItems.length}` : "";
    lbPrev.hidden = lbNext.hidden = lbItems.length < 2;

    if (item.full && item.full !== item.thumb) {            // upgrade to the full-size picture when it loads
        const probe = new Image();
        probe.referrerPolicy = "no-referrer";
        probe.onload = () => { if (lbItems[lbIndex] === item && !lightbox.hidden) { lbImage.src = item.full; lbImage.classList.add("sharp"); } };
        probe.src = item.full;
    }
}

function lbOpen(items, index) {
    lbItems = items;
    lbIndex = index;
    lbReturnFocus = document.activeElement;
    lightbox.hidden = false;
    document.body.style.overflow = "hidden";
    lbRender();
    requestAnimationFrame(() => { lightbox.classList.add("show"); lbClose.focus(); });
}

function lbHide() {
    lightbox.classList.remove("show");
    setTimeout(() => {
        lightbox.hidden = true;
        lbImage.removeAttribute("src");
        document.body.style.overflow = "";
        lbReturnFocus?.focus?.();
    }, 220);
}

function lbStep(direction) {
    if (lbItems.length < 2) return;
    lbIndex = (lbIndex + direction + lbItems.length) % lbItems.length;
    lbRender();
}

chatMessages.addEventListener("click", (e) => {
    const link = e.target.closest(".image-gallery-image-link");
    if (!link || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;   // let "open in new tab" clicks through

    e.preventDefault();

    const cards = [...link.closest(".image-gallery-section").querySelectorAll(".image-gallery-card")]
        .filter(card => card.style.display !== "none");

    const items = cards.map(card => {
        const anchor = card.querySelector("a");
        const img = card.querySelector("img");
        return { thumb: img.currentSrc || img.src, full: anchor.dataset.full || "", title: img.alt, page: anchor.href };
    });

    lbOpen(items, Math.max(0, cards.indexOf(link.closest(".image-gallery-card"))));
});

lightbox.addEventListener("click", (e) => { if (e.target === lightbox) lbHide(); });
lbClose.addEventListener("click", lbHide);
lbPrev.addEventListener("click", () => lbStep(-1));
lbNext.addEventListener("click", () => lbStep(1));

document.addEventListener("keydown", (e) => {
    if (lightbox.hidden) return;
    if (e.key === "Escape") { e.stopImmediatePropagation(); lbHide(); }
    else if (e.key === "ArrowLeft") lbStep(-1);
    else if (e.key === "ArrowRight") lbStep(1);
}, true);


/* =========================================
   FULL SCREEN CHAT
   Expands the chat to fill the window (and asks the browser for real full screen too, where
   that is supported). Esc leaves it. The image viewer still works inside it.
========================================= */
const ICON_EXPAND = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>`;
const ICON_COMPRESS = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h3a2 2 0 0 0 2-2V3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M21 16h-3a2 2 0 0 0-2 2v3"/></svg>`;

const fullscreenBtn = el("button", "");
fullscreenBtn.id = "fullscreen-btn";
fullscreenBtn.type = "button";
newChat.after(fullscreenBtn);

function setChatFullscreen(on) {
    document.body.classList.toggle("chat-fullscreen", on);
    fullscreenBtn.innerHTML = on ? ICON_COMPRESS : ICON_EXPAND;
    fullscreenBtn.title = on ? "Exit full screen" : "Full screen";
    fullscreenBtn.setAttribute("aria-label", fullscreenBtn.title);
    fullscreenBtn.setAttribute("aria-pressed", String(on));
    updateJump();
    if (on) chatMessages.scrollTop = chatMessages.scrollHeight;
}

fullscreenBtn.addEventListener("click", () => {
    const on = !document.body.classList.contains("chat-fullscreen");
    setChatFullscreen(on);

    if (on) document.documentElement.requestFullscreen?.().catch(() => { /* the expanded layout still works */ });
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => { /* ignore */ });
});

// Leaving real full screen with Esc (or the browser's own control) also leaves the expanded layout.
document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && document.body.classList.contains("chat-fullscreen")) setChatFullscreen(false);
});

// When the browser has no real full screen (for example iPhone Safari), Esc still leaves the expanded layout.
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.body.classList.contains("chat-fullscreen") &&
        !document.fullscreenElement && lightbox.hidden) setChatFullscreen(false);
});

setChatFullscreen(false);
