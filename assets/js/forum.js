"use strict";

/* =========================================
   1. SUPABASE CONFIGURATION
========================================= */

const SUPABASE_URL = "https://ezgvqpasqentcyohhdcs.supabase.co";
const SUPABASE_KEY = "sb_publishable_hmbwFdChJYxB7Ra48hmn8g_ga04W7Zx";

if (!window.supabase || !window.supabase.createClient) {
    document.getElementById("status").textContent =
        "Supabase failed to load. Check your internet connection.";
    document.getElementById("status").classList.add("error");
    throw new Error("Supabase library unavailable.");
}

const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

let currentUser = null;
let currentProfile = null;
let profileNames = {};
let allPosts = [];
let allPostVotes = [];
let previousFocus = null;
let popupCanClose = true;


/* =========================================
   2. POPUP SYSTEM
========================================= */

const popup = document.getElementById("notificationPopup");
const popupTitle = document.getElementById("popupTitle");
const popupContent = document.getElementById("popupContent");
const popupFooter = document.getElementById("popupFooter");
const popupClose = document.getElementById("popupClose");

function openPopup(title, heading, message, buttons = [], options = {}) {
    previousFocus = document.activeElement;
    popupCanClose = options.closable !== false;

    popupTitle.textContent = title;

    popupContent.replaceChildren();

    if (heading) {
        const h3 = document.createElement("h3");
        h3.textContent = heading;
        popupContent.appendChild(h3);
    }

    if (message) {
        const p = document.createElement("p");
        p.textContent = message;
        popupContent.appendChild(p);
    }

    popupFooter.replaceChildren();

    for (const buttonInfo of buttons) {
        const button = document.createElement("button");

        button.type = "button";
        button.textContent = buttonInfo.text;
        button.className = buttonInfo.primary
            ? "popup-confirm"
            : "popup-cancel";

        button.addEventListener("click", buttonInfo.action);

        popupFooter.appendChild(button);
    }

    popupClose.hidden = !popupCanClose;

    popup.hidden = false;
    document.body.style.overflow = "hidden";

    requestAnimationFrame(() => {
        popup.classList.add("active");

        const firstButton = popupFooter.querySelector("button");
        if (firstButton) firstButton.focus();
        else popupClose.focus();
    });
}

function closePopup() {
    if (popup.hidden || !popupCanClose) return;

    popup.classList.remove("active");

    setTimeout(() => {
        popup.hidden = true;
        document.body.style.overflow = "";

        if (previousFocus && typeof previousFocus.focus === "function") {
            previousFocus.focus();
        }
    }, 250);
}

function showMessage(title, message) {
    openPopup(
        title,
        title,
        message,
        [{ text: "OK", primary: true, action: closePopup }]
    );
}

function askConfirmation(title, message) {
    return new Promise(resolve => {
        openPopup(
            title,
            title,
            message,
            [
                {
                    text: "Cancel",
                    action: () => {
                        closePopup();
                        resolve(false);
                    }
                },
                {
                    text: "Confirm",
                    primary: true,
                    action: () => {
                        closePopup();
                        resolve(true);
                    }
                }
            ]
        );
    });
}

popupClose.addEventListener("click", closePopup);

popup.addEventListener("click", event => {
    if (event.target === popup) closePopup();
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !popup.hidden) {
        closePopup();
    }

    if (event.key === "Tab" && !popup.hidden) {
        const focusable = [
            ...popup.querySelectorAll(
                'button:not([hidden]), input:not([hidden]), textarea:not([hidden]), select:not([hidden])'
            )
        ].filter(element => !element.disabled);

        if (!focusable.length) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    }
});


/* =========================================
   3. PROFILE / USERNAME SYSTEM
========================================= */

async function loadCurrentProfile() {
    const { data, error } = await db
        .from("profiles")
        .select("user_id, username")
        .eq("user_id", currentUser.id)
        .maybeSingle();

    if (error) throw error;

    if (data) {
        currentProfile = data;
        localStorage.setItem("forumUsername", data.username);
        return;
    }

    const oldUsername = localStorage.getItem("forumUsername");

    if (oldUsername && oldUsername.trim().length >= 3) {
        try {
            await saveUsername(oldUsername.trim());
            return;
        } catch (error) {
            console.warn("Could not migrate old username:", error);
        }
    }

    await promptForUsername();
}

async function saveUsername(username) {
    username = username.trim();

    if (username.length < 3 || username.length > 20) {
        throw new Error("Username must be between 3 and 20 characters.");
    }

    if (!/^[a-zA-Z0-9_ -]+$/.test(username)) {
        throw new Error(
            "Use only letters, numbers, spaces, hyphens, and underscores."
        );
    }

    const { data, error } = await db
        .from("profiles")
        .upsert({
            user_id: currentUser.id,
            username: username
        }, {
            onConflict: "user_id"
        })
        .select()
        .single();

    if (error) {
        if (error.code === "23505") {
            throw new Error("That username is already taken.");
        }
        throw error;
    }

    currentProfile = data;
    localStorage.setItem("forumUsername", username);
    profileNames[currentUser.id] = username;
}

function promptForUsername() {
    return new Promise(resolve => {
        openPopup(
            "Welcome",
            "Choose your username",
            "Choose the name that other people will see next to your posts and replies.",
            [],
            { closable: false }
        );

        const field = document.createElement("div");
        field.className = "dialog-field";

        const label = document.createElement("label");
        label.textContent = "Username";

        const input = document.createElement("input");
        input.className = "dialog-input";
        input.placeholder = "Choose a username";
        input.maxLength = 20;
        input.autocomplete = "nickname";

        const hint = document.createElement("span");
        hint.className = "field-hint";
        hint.textContent = "3–20 characters. Letters, numbers, spaces, - and _.";

        field.append(label, input, hint);
        popupContent.appendChild(field);

        const button = document.createElement("button");
        button.className = "popup-confirm";
        button.textContent = "Continue";

        popupFooter.appendChild(button);

        button.addEventListener("click", async () => {
            button.disabled = true;

            try {
                await saveUsername(input.value);
                popupCanClose = true;
                closePopup();
                resolve();
            } catch (error) {
                hint.textContent = error.message;
                hint.style.color = "#f87171";
                button.disabled = false;
            }
        });

        input.addEventListener("keydown", event => {
            if (event.key === "Enter") button.click();
        });

        input.focus();
    });
}

async function loadProfileNames() {
    const { data, error } = await db
        .from("profiles")
        .select("user_id, username");

    if (error) throw error;

    profileNames = {};

    for (const profile of data || []) {
        profileNames[profile.user_id] = profile.username;
    }

    if (currentProfile) {
        profileNames[currentUser.id] = currentProfile.username;
    }
}

function displayUsername(userId, fallback) {
    return profileNames[userId] || fallback || "Anonymous";
}


/* =========================================
   4. INITIALIZE
========================================= */

async function initialize() {
    const status = document.getElementById("status");

    try {
        const { data: { session }, error } =
            await db.auth.getSession();

        if (error) throw error;

        if (session) {
            currentUser = session.user;
        } else {
            const { data, error: authError } =
                await db.auth.signInAnonymously();

            if (authError) throw authError;

            currentUser = data.user;
        }

        await loadCurrentProfile();
        await loadProfileNames();

        status.textContent =
            "Connected as " + currentProfile.username;

        await loadPosts();

    } catch (error) {
        console.error("Initialization error:", error);

        status.textContent = "Connection error: " + error.message;
        status.classList.add("error");
    }
}


/* =========================================
   5. POST CREATION POPUP
========================================= */

document.getElementById("createPostButton")
    .addEventListener("click", openPostComposer);

function openPostComposer() {
    if (!currentUser || !currentProfile) {
        showMessage("Please wait", "Your account is still loading.");
        return;
    }

    openPopup(
        "Create a post",
        "Share something with the community",
        "Write a title, add some text, and optionally attach media.",
        [
            { text: "Cancel", action: closePopup }
        ]
    );

const form = document.createElement("form");
form.id = "postComposerForm";
    
    form.innerHTML = `
        <div class="dialog-field">
            <label for="composerTitle">Title</label>
            <input class="dialog-input" id="composerTitle"
                maxlength="150" required
                placeholder="Give your post a title">
        </div>

        <div class="dialog-field">
            <label for="composerText">Text</label>
            <textarea class="dialog-textarea" id="composerText"
                maxlength="10000"
                placeholder="What would you like to share?"></textarea>
        </div>

        <div class="dialog-field">
            <label for="composerFile">Add media (optional)</label>
            <input class="dialog-input" id="composerFile"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,video/mp4">
            <span class="field-hint">JPG, PNG, WebP, GIF, or MP4. Maximum 50 MB.</span>
            <div class="file-preview" id="composerPreview"></div>
        </div>
    `;

    popupContent.appendChild(form);

    const fileInput = form.querySelector("#composerFile");
    const preview = form.querySelector("#composerPreview");

    let previewUrl = null;

    fileInput.addEventListener("change", () => {
        preview.replaceChildren();

        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = null;

        const file = fileInput.files[0];
        if (!file) return;

        if (file.size > 50 * 1024 * 1024) {
            fileInput.value = "";
            showMessage("File too large", "The maximum upload size is 50 MB.");
            return;
        }

        previewUrl = URL.createObjectURL(file);

        const media = document.createElement(
            file.type === "video/mp4" ? "video" : "img"
        );

        media.src = previewUrl;

        if (media.tagName === "VIDEO") {
            media.controls = true;
        }

        media.className = "post-media";
        preview.appendChild(media);

        const name = document.createElement("div");
        name.className = "file-preview-name";
        name.textContent = file.name;
        preview.appendChild(name);
    });

const publishButton = document.createElement("button");
publishButton.type = "submit";
publishButton.setAttribute("form", "postComposerForm");
publishButton.className = "popup-confirm";
publishButton.textContent = "Publish";

    popupFooter.appendChild(publishButton);

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const title = form.querySelector("#composerTitle").value.trim();
        const content = form.querySelector("#composerText").value.trim();
        const file = fileInput.files[0];

        if (!title) {
            showMessage("Missing title", "Please enter a title.");
            return;
        }

        if (!content && !file) {
            showMessage(
                "Empty post",
                "Please write something or attach a file."
            );
            return;
        }

        if (file && file.size > 50 * 1024 * 1024) {
            showMessage("File too large", "The maximum upload size is 50 MB.");
            return;
        }

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif",
            "video/mp4"
        ];

        if (file && !allowedTypes.includes(file.type)) {
            showMessage("Unsupported file", "Please select an image, GIF, or MP4.");
            return;
        }

        publishButton.disabled = true;
        publishButton.textContent = "Publishing...";

        let uploadedPath = null;

        try {
            let mediaUrl = null;
            let mediaType = null;

            if (file) {
                const extension =
                    file.name.split(".").pop().toLowerCase();

                uploadedPath =
                    currentUser.id + "/" +
                    crypto.randomUUID() + "." + extension;

                const { error: uploadError } = await db.storage
                    .from("forum-media")
                    .upload(uploadedPath, file, {
                        contentType: file.type,
                        upsert: false
                    });

                if (uploadError) throw uploadError;

                const { data } = db.storage
                    .from("forum-media")
                    .getPublicUrl(uploadedPath);

                mediaUrl = data.publicUrl;
                mediaType = file.type === "video/mp4" ? "video" : "image";
            }

            const { error } = await db
                .from("posts")
                .insert({
                    user_id: currentUser.id,
                    username: currentProfile.username,
                    title,
                    content,
                    media_url: mediaUrl,
                    media_type: mediaType
                });

            if (error) throw error;

            closePopup();
            await loadPosts();

            showMessage("Post published", "Your post is now visible in the forum.");

        } catch (error) {
            console.error(error);

            if (uploadedPath) {
                await db.storage
                    .from("forum-media")
                    .remove([uploadedPath]);
            }

            showMessage("Could not publish post", error.message);

            publishButton.disabled = false;
            publishButton.textContent = "Publish";
        } finally {
            if (previewUrl) URL.revokeObjectURL(previewUrl);
        }
    });
}


/* =========================================
   6. LOAD AND DISPLAY POSTS
========================================= */

async function loadPosts() {
    const container = document.getElementById("posts");

    container.innerHTML =
        '<div class="empty-state">Loading discussions...</div>';

    try {
        const { data: posts, error } = await db
            .from("posts")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) throw error;

        allPosts = posts || [];

        if (allPosts.length) {
            const ids = allPosts.map(post => post.id);

            const { data: votes, error: voteError } = await db
                .from("votes")
                .select("post_id, user_id, vote")
                .in("post_id", ids);

            if (voteError) throw voteError;

            allPostVotes = votes || [];
        } else {
            allPostVotes = [];
        }

        renderPosts();

    } catch (error) {
        console.error("Post loading error:", error);

        container.textContent =
            "Error loading posts: " + error.message;
    }
}

function renderPosts() {
    const container = document.getElementById("posts");
    const search = document.getElementById("searchInput")
        .value.trim().toLowerCase();

    const sort = document.getElementById("sortSelect").value;

    let posts = [...allPosts];

    if (search) {
        posts = posts.filter(post =>
            (post.title || "").toLowerCase().includes(search) ||
            (post.content || "").toLowerCase().includes(search) ||
            displayUsername(post.user_id, post.username)
                .toLowerCase().includes(search)
        );
    }

    if (sort === "oldest") {
        posts.sort((a,b) =>
            new Date(a.created_at) - new Date(b.created_at)
        );
    } else if (sort === "top") {
        posts.sort((a,b) =>
            getPostScore(b.id) - getPostScore(a.id)
        );
    } else {
        posts.sort((a,b) =>
            new Date(b.created_at) - new Date(a.created_at)
        );
    }

    container.replaceChildren();

    if (!posts.length) {
        const empty = document.createElement("div");
        empty.className = "empty-state";
        empty.textContent = search
            ? "No discussions match your search."
            : "No posts yet. Be the first to start a discussion!";

        container.appendChild(empty);
        return;
    }

    for (const post of posts) {
        container.appendChild(createPostElement(post));
    }
}

function getPostScore(postId) {
    return allPostVotes
        .filter(item => item.post_id === postId)
        .reduce((total,item) => total + item.vote, 0);
}

function createPostElement(post) {
    const element = document.createElement("article");
    element.className = "post";

    const top = document.createElement("div");
    top.className = "post-topline";

    const author = document.createElement("span");
    author.className = "post-author";
    author.textContent =
        displayUsername(post.user_id, post.username);

    const date = document.createElement("span");
    date.className = "post-date";
    date.textContent = formatDate(post.created_at);

    top.append(author,date);

    const title = document.createElement("h3");
    title.textContent = post.title;

    element.append(top,title);

    if (post.content) {
        const content = document.createElement("p");
        content.className = "post-content";
        content.textContent = post.content;
        element.appendChild(content);
    }

    if (post.media_url) {
        let media;

        if (post.media_type === "video") {
            media = document.createElement("video");
            media.controls = true;
            media.preload = "metadata";
        } else {
            media = document.createElement("img");
            media.alt = "Post attachment";
            media.loading = "lazy";
        }

        media.src = post.media_url;
        media.className = "post-media";
        element.appendChild(media);
    }

    const actions = document.createElement("div");
    actions.className = "post-actions";

    const ownVote = allPostVotes.find(item =>
        item.post_id === post.id &&
        item.user_id === currentUser.id
    );

    const upvote = document.createElement("button");
    upvote.className = "vote-button" +
        (ownVote?.vote === 1 ? " active-up" : "");
    upvote.textContent = "▲";
    upvote.title = "Upvote";
    upvote.setAttribute("aria-label", "Upvote");
    upvote.addEventListener("click", () => toggleVote(post.id, 1));

    const score = document.createElement("span");
    score.className = "post-score";
    score.textContent = getPostScore(post.id);

    const downvote = document.createElement("button");
    downvote.className = "vote-button" +
        (ownVote?.vote === -1 ? " active-down" : "");
    downvote.textContent = "▼";
    downvote.title = "Downvote";
    downvote.setAttribute("aria-label", "Downvote");
    downvote.addEventListener("click", () => toggleVote(post.id, -1));

    const replyButton = document.createElement("button");
    replyButton.className = "action-button";
    replyButton.textContent = "View replies";
    replyButton.addEventListener("click", async () => {
        repliesArea.classList.toggle("open");

        if (repliesArea.classList.contains("open")) {
            await loadReplies(post.id, repliesArea);
            replyButton.textContent = "Hide replies";
        } else {
            replyButton.textContent = "View replies";
        }
    });

    const deleteButton = document.createElement("button");
    deleteButton.className = "action-button post-delete";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => deletePost(post));

    if (post.user_id !== currentUser.id) {
        deleteButton.hidden = true;
    }

    actions.append(upvote,score,downvote,replyButton,deleteButton);

    const repliesArea = document.createElement("div");
    repliesArea.className = "replies-area";

    element.append(actions,repliesArea);

    return element;
}

function formatDate(dateString) {
    const date = new Date(dateString);
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

    if (seconds < 60) return "Just now";
    if (seconds < 3600) return Math.floor(seconds / 60) + "m ago";
    if (seconds < 86400) return Math.floor(seconds / 3600) + "h ago";
    if (seconds < 604800) return Math.floor(seconds / 86400) + "d ago";

    return date.toLocaleDateString();
}

document.getElementById("searchInput")
    .addEventListener("input", renderPosts);

document.getElementById("sortSelect")
    .addEventListener("change", renderPosts);


/* =========================================
   7. REVERSIBLE VOTING
========================================= */

async function toggleVote(postId, value) {
    try {
        const existing = allPostVotes.find(item =>
            item.post_id === postId &&
            item.user_id === currentUser.id
        );

        if (existing && existing.vote === value) {
            const { error } = await db
                .from("votes")
                .delete()
                .eq("post_id", postId)
                .eq("user_id", currentUser.id);

            if (error) throw error;

        } else {
            const { error } = await db
                .from("votes")
                .upsert({
                    post_id: postId,
                    user_id: currentUser.id,
                    vote: value
                }, {
                    onConflict: "post_id,user_id"
                });

            if (error) throw error;
        }

        await loadPosts();

    } catch (error) {
        console.error(error);
        showMessage("Voting error", error.message);
    }
}


/* =========================================
   8. NESTED REPLIES
========================================= */

async function loadReplies(postId, container) {
    container.innerHTML =
        '<div class="empty-state">Loading replies...</div>';

    try {
        const { data, error } = await db
            .from("replies")
            .select("*")
            .eq("post_id", postId)
            .order("created_at", { ascending: true });

        if (error) throw error;

        const replies = data || [];

        container.replaceChildren();

        const heading = document.createElement("h4");
        heading.className = "replies-heading";
        heading.textContent =
            "Discussion (" + replies.length + " replies)";

        container.appendChild(heading);

        const rootReplies = replies.filter(reply =>
            !reply.parent_reply_id
        );

        const children = {};

        for (const reply of replies) {
            if (reply.parent_reply_id) {
                if (!children[reply.parent_reply_id]) {
                    children[reply.parent_reply_id] = [];
                }

                children[reply.parent_reply_id].push(reply);
            }
        }

        if (!rootReplies.length) {
            const empty = document.createElement("p");
            empty.className = "empty-state";
            empty.textContent = "No replies yet. Start the conversation.";
            container.appendChild(empty);
        }

        for (const reply of rootReplies) {
            container.appendChild(
                createReplyElement(reply, children, postId, 0)
            );
        }

        container.appendChild(
            createReplyForm(postId, null, container)
        );

    } catch (error) {
        console.error(error);
        container.textContent = "Error loading replies: " + error.message;
    }
}

function createReplyElement(reply, children, postId, depth) {
    const element = document.createElement("div");
    element.className = "reply";

    const header = document.createElement("div");
    header.className = "reply-header";

    const author = document.createElement("span");
    author.className = "reply-author";
    author.textContent =
        displayUsername(reply.user_id, reply.username);

    const date = document.createElement("span");
    date.className = "reply-date";
    date.textContent = formatDate(reply.created_at);

    header.append(author,date);

    const content = document.createElement("p");
    content.className = "reply-content";
    content.textContent = reply.content;

    const actions = document.createElement("div");
    actions.className = "reply-actions";

    const replyButton = document.createElement("button");
    replyButton.textContent = "Reply";

    const nestedFormHolder = document.createElement("div");

    replyButton.addEventListener("click", () => {
        if (nestedFormHolder.hasChildNodes()) {
            nestedFormHolder.replaceChildren();
        } else {
            nestedFormHolder.appendChild(
                createReplyForm(postId, reply.id, null)
            );
        }
    });

    actions.appendChild(replyButton);

    if (reply.user_id === currentUser.id) {
        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", () =>
            deleteReply(reply.id, postId)
        );

        actions.appendChild(deleteButton);
    }

    element.append(header,content,actions,nestedFormHolder);

    const childReplies = children[reply.id] || [];

    if (childReplies.length) {
        const nested = document.createElement("div");
        nested.className = "nested-replies";

        for (const child of childReplies) {
            nested.appendChild(
                createReplyElement(child, children, postId, depth + 1)
            );
        }

        element.appendChild(nested);
    }

    return element;
}

function createReplyForm(postId, parentReplyId, refreshContainer) {
    const form = document.createElement("form");
    form.className = "inline-reply-form";

    const textarea = document.createElement("textarea");
    textarea.placeholder = parentReplyId
        ? "Reply to this comment..."
        : "Write a reply...";
    textarea.maxLength = 2000;
    textarea.required = true;

    const button = document.createElement("button");
    button.className = "secondary-button";
    button.type = "submit";
    button.textContent = "Send";

    form.append(textarea,button);

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const content = textarea.value.trim();
        if (!content) return;

        button.disabled = true;
        button.textContent = "Sending...";

        try {
            const { error } = await db
                .from("replies")
                .insert({
                    post_id: postId,
                    parent_reply_id: parentReplyId,
                    user_id: currentUser.id,
                    username: currentProfile.username,
                    content
                });

            if (error) throw error;

            if (refreshContainer) {
                await loadReplies(postId, refreshContainer);
            } else {
                const repliesArea = form.closest(".replies-area");

                if (repliesArea) {
                    await loadReplies(postId, repliesArea);
                }
            }

        } catch (error) {
            console.error(error);
            showMessage("Reply error", error.message);
            button.disabled = false;
            button.textContent = "Send";
        }
    });

    return form;
}


/* =========================================
   9. DELETE POSTS AND REPLIES
========================================= */

async function deletePost(post) {
    const confirmed = await askConfirmation(
        "Delete post?",
        "This will permanently delete your post and its replies. This cannot be undone."
    );

    if (!confirmed) return;

    try {
        const { error } = await db
            .from("posts")
            .delete()
            .eq("id", post.id)
            .eq("user_id", currentUser.id);

        if (error) throw error;

        await loadPosts();

        showMessage("Post deleted", "Your post has been deleted.");

    } catch (error) {
        showMessage("Delete error", error.message);
    }
}

async function deleteReply(replyId, postId) {
    const confirmed = await askConfirmation(
        "Delete reply?",
        "Are you sure you want to delete this reply? Replies underneath it will also be deleted."
    );

    if (!confirmed) return;

    try {
        const { error } = await db
            .from("replies")
            .delete()
            .eq("id", replyId)
            .eq("user_id", currentUser.id);

        if (error) throw error;

        const areas = document.querySelectorAll(".replies-area.open");

        for (const area of areas) {
            if (area.closest(".post")) {
                const postTitle = area.closest(".post").querySelector("h3");
                const matchingPost = allPosts.find(p =>
                    p.title === postTitle.textContent
                );

                if (matchingPost && matchingPost.id === postId) {
                    await loadReplies(postId, area);
                    break;
                }
            }
        }

    } catch (error) {
        showMessage("Delete error", error.message);
    }
}


/* =========================================
   10. SETTINGS
========================================= */

document.getElementById("settingsButton")
    .addEventListener("click", openSettings);

function openSettings() {
    openPopup(
        "Settings",
        "Forum settings",
        "Manage your profile and send feedback."
    );

    const account = document.createElement("div");
    account.className = "settings-section";

    account.innerHTML = `
        <h4>ACCOUNT</h4>
        <div class="settings-row">
            <span>Current username</span>
            <strong id="settingsUsername"></strong>
        </div>
    `;

    account.querySelector("#settingsUsername").textContent =
        currentProfile.username;

    const changeName = document.createElement("button");
    changeName.className = "secondary-button";
    changeName.textContent = "Change username";
    changeName.addEventListener("click", openUsernameEditor);

    account.appendChild(changeName);

    const community = document.createElement("div");
    community.className = "settings-section";

    const heading = document.createElement("h4");
    heading.textContent = "COMMUNITY";

    const feedbackButton = document.createElement("button");
    feedbackButton.className = "secondary-button";
    feedbackButton.textContent = "Send feedback";
    feedbackButton.addEventListener("click", openFeedbackForm);

    const about = document.createElement("p");
    about.style.marginTop = "12px";
    about.textContent =
        "HSHCS Forum · Share ideas and take part in discussions.";

    community.append(heading,feedbackButton,about);

    popupContent.append(account,community);

    popupFooter.appendChild(
        makePopupButton("Close", closePopup, true)
    );
}

function makePopupButton(text, action, primary = false) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = primary ? "popup-confirm" : "popup-cancel";
    button.textContent = text;
    button.addEventListener("click", action);
    return button;
}

function openUsernameEditor() {
    openPopup(
        "Change username",
        "Update your username",
        "Your new username will appear on your posts and replies."
    );

    const field = document.createElement("div");
    field.className = "dialog-field";

    const label = document.createElement("label");
    label.textContent = "New username";

    const input = document.createElement("input");
    input.className = "dialog-input";
    input.maxLength = 20;
    input.value = currentProfile.username;

    const hint = document.createElement("span");
    hint.className = "field-hint";
    hint.textContent = "3–20 characters.";

    field.append(label,input,hint);
    popupContent.appendChild(field);

    popupFooter.appendChild(
        makePopupButton("Cancel", openSettings)
    );

    const save = makePopupButton("Save", async () => {
        save.disabled = true;

        try {
            await saveUsername(input.value);
            await loadProfileNames();

            document.getElementById("status").textContent =
                "Connected as " + currentProfile.username;

            closePopup();
            await loadPosts();

            showMessage("Username updated", "Your new username has been saved.");

        } catch (error) {
            hint.textContent = error.message;
            hint.style.color = "#f87171";
            save.disabled = false;
        }
    }, true);

    popupFooter.appendChild(save);
}


/* =========================================
   11. FEEDBACK
========================================= */

function openFeedbackForm() {
    openPopup(
        "Send feedback",
        "Help improve the forum",
        "Report a problem or suggest an improvement."
    );

    const form = document.createElement("form");

    form.innerHTML = `
        <div class="dialog-field">
            <label for="feedbackCategory">Category</label>
            <select id="feedbackCategory" class="dialog-select">
                <option value="Suggestion">Suggestion</option>
                <option value="Bug report">Bug report</option>
                <option value="Other">Other</option>
            </select>
        </div>

        <div class="dialog-field">
            <label for="feedbackMessage">Message</label>
            <textarea id="feedbackMessage"
                class="dialog-textarea"
                maxlength="3000"
                required
                placeholder="Describe your feedback..."></textarea>
        </div>

        <div class="dialog-field">
            <label for="feedbackEmail">Email (optional)</label>
            <input id="feedbackEmail"
                class="dialog-input"
                type="email"
                maxlength="254"
                placeholder="Your email address">
        </div>
    `;

    popupContent.appendChild(form);

    popupFooter.appendChild(
        makePopupButton("Cancel", openSettings)
    );

    const submit = makePopupButton("Submit feedback", async () => {
        const category = form.querySelector("#feedbackCategory").value;
        const message = form.querySelector("#feedbackMessage").value.trim();
        const email = form.querySelector("#feedbackEmail").value.trim();

        if (message.length < 5) {
            showMessage("More detail needed", "Please enter at least 5 characters.");
            return;
        }

        submit.disabled = true;

        try {
            const { error } = await db
                .from("forum_feedback")
                .insert({
                    user_id: currentUser.id,
                    username: currentProfile.username,
                    category,
                    message,
                    email: email || null
                });

            if (error) throw error;

            closePopup();

            showMessage(
                "Feedback submitted",
                "Thank you. Your feedback has been sent."
            );

        } catch (error) {
            showMessage("Could not submit feedback", error.message);
            submit.disabled = false;
        }
    }, true);

    popupFooter.appendChild(submit);
}


/* =========================================
   12. CUSTOM CURSOR
========================================= */

/* =========================================
   13. START
========================================= */

initialize();
