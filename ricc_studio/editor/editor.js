/* RICC Studio editor - vanilla JS, no build step. */
(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const state = { categories: [], posts: [] };
  let avatars = [];
  let currentId = null;
  let dirty = false;
  let saveTimer = null;
  let previewTimer = null;
  let pickerMode = "author";
  let pickerSelection = new Set();
  let pickerFilter = "";
  let pendingLikeAvatar = "";
let commentAvatar = "";
  let commentImage = "";
let replyTarget = null;
  let batchMode = false;
  const batchSelected = new Set();

  const PROFILE_NAME_KEY = "ricc-profile-name";
  const PROFILE_AVATAR_KEY = "ricc-profile-avatar";
  const DEFAULT_AVATAR = "/ricc/assets/imgs/avatar_default.77c92a.png";
  const STATUS = $("#save-status");

  // ---------------------------------------------------------------- utils
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nextId = () => state.posts.reduce((m, p) => Math.max(m, Number(p.id) || 0), 0) + 1;
  const current = () => state.posts.find((p) => String(p.id) === String(currentId)) || null;

  function toast(msg, ms = 1800) {
    const el = $("#toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.hidden = true; }, ms);
  }

  function setStatus(text, isDirty = false) {
    STATUS.textContent = text;
    STATUS.classList.toggle("dirty", isDirty);
  }

  function markDirty() {
    dirty = true;
    setStatus("编辑中…", true);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 600);
  }

  async function api(path, options) {
    const res = await fetch(path, options);
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    return res.json();
  }

  // ---------------------------------------------------------------- save
  async function save() {
    const payload = { categories: state.categories, posts: state.posts };
    try {
      await api("/studio/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      dirty = false;
      const t = new Date().toLocaleTimeString("zh-CN", { hour12: false });
      setStatus(`已保存 ${t}`);
      schedulePreview();
    } catch (err) {
      setStatus("保存失败", true);
      toast("保存失败：" + err.message, 3000);
    }
  }

  function schedulePreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      const frame = $("#preview");
      frame.src = (window.__RICC_CHANNEL_BASE__ || "/channel") + "?token=studio&t=" + Date.now();
    }, 500);
  }

  // ---------------------------------------------------------------- list
  function renderList() {
    const box = $("#post-list");
    $("#post-count").textContent = String(state.posts.length);
    for (const id of [...batchSelected]) {
      if (!state.posts.some((post) => String(post.id) === id)) batchSelected.delete(id);
    }
    box.classList.toggle("batch-mode", batchMode);
    box.innerHTML = "";
    state.posts.forEach((post, index) => {
      const el = document.createElement("div");
      const selected = batchSelected.has(String(post.id));
      el.className = "post-item"
        + (String(post.id) === String(currentId) && !batchMode ? " active" : "")
        + (batchMode && selected ? " selecting" : "");
      el.dataset.id = post.id;
      el.draggable = !batchMode;
      const title = post.title || post.content || "（空）";
      const check = batchMode
        ? `<input type="checkbox" class="batch-check" ${selected ? "checked" : ""} aria-label="选择这条动态">`
        : `<span class="drag-handle" title="拖动排序">⠿</span>`;
      const move = batchMode ? "" : `
        <span class="move">
          <button type="button" data-dir="-1" title="上移" ${index === 0 ? "disabled" : ""}>↑</button>
          <button type="button" data-dir="1" title="下移" ${index === state.posts.length - 1 ? "disabled" : ""}>↓</button>
        </span>`;
      el.innerHTML = `
        ${check}
        <img src="${esc(post.author?.avatar || DEFAULT_AVATAR)}" alt="" draggable="false">
        <div class="meta">
          <div class="who">${esc(post.author?.name || "未命名")}</div>
          <div class="what">${esc(title).slice(0, 40)}</div>
        </div>
        <span class="badges">
          <span class="badge">${post.type === "pic" ? "PIC" : post.type === "music" ? "MUS" : "TXT"}</span>
          ${(post.comments || []).length ? `<span class="comment-count-badge">💬 ${(post.comments || []).length}</span>` : ""}
        </span>
        ${move}`;
      if (batchMode) {
        el.querySelector(".batch-check").addEventListener("change", () => toggleBatch(post.id));
      }
      el.addEventListener("click", (e) => {
        if (batchMode) {
          if (e.target.closest(".batch-check")) return;
          toggleBatch(post.id);
          return;
        }
        if (e.target.closest(".move") || e.target.closest(".drag-handle")) return;
        selectPost(post.id);
      });
      if (!batchMode) {
        el.querySelectorAll(".move button").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            movePost(post.id, Number(btn.dataset.dir));
          });
        });
      }
      box.appendChild(el);
    });
    if (!state.posts.length) {
      box.innerHTML = '<div class="empty">还没有动态。<br>点右上角「新建」开始。</div>';
    }
    updateBatchBar();
  }

  function updateBatchBar() {
    const bar = $("#batch-bar");
    if (!bar) return;
    bar.hidden = !batchMode;
    $("#btn-batch").hidden = batchMode;
    $("#btn-new").hidden = batchMode;
    const count = batchSelected.size;
    $("#batch-count").textContent = `已选 ${count} 条`;
    const all = $("#batch-all");
    all.checked = state.posts.length > 0 && count === state.posts.length;
    all.indeterminate = count > 0 && count < state.posts.length;
    $("#batch-delete").disabled = count === 0;
  }

  function enterBatch() {
    if (!state.posts.length) {
      toast("没有可删除的动态");
      return;
    }
    batchMode = true;
    batchSelected.clear();
    renderList();
  }

  function exitBatch() {
    batchMode = false;
    batchSelected.clear();
    renderList();
  }

  function toggleBatch(id) {
    const key = String(id);
    if (batchSelected.has(key)) batchSelected.delete(key);
    else batchSelected.add(key);
    renderList();
  }

  function deleteBatch() {
    if (!batchSelected.size) {
      toast("请先选择要删除的动态");
      return;
    }
    const count = batchSelected.size;
    if (!confirm(`删除选中的 ${count} 条动态？\n\n此操作会立即保存，无法撤销。`)) return;
    state.posts = state.posts.filter((post) => !batchSelected.has(String(post.id)));
    currentId = state.posts[0]?.id ?? null;
    batchMode = false;
    batchSelected.clear();
    renderList();
    renderForm();
    markDirty();
    toast(`已删除 ${count} 条动态`);
  }

  function movePost(id, dir) {
    const from = state.posts.findIndex((p) => String(p.id) === String(id));
    const to = from + dir;
    if (from < 0 || to < 0 || to >= state.posts.length) return;
    const [post] = state.posts.splice(from, 1);
    state.posts.splice(to, 0, post);
    renderList();
    markDirty();
  }

  function reorderTo(fromId, toId, after) {
    const from = state.posts.findIndex((p) => String(p.id) === String(fromId));
    if (from < 0) return;
    const [post] = state.posts.splice(from, 1);
    let to = state.posts.findIndex((p) => String(p.id) === String(toId));
    if (to < 0) {
      state.posts.splice(from, 0, post);
      return;
    }
    if (after) to += 1;
    state.posts.splice(to, 0, post);
    renderList();
    markDirty();
  }

  function bindListDrag() {
    const list = $("#post-list");
    let dragId = null;

    function cleanup() {
      dragId = null;
      list.querySelectorAll(".dragging,.drop-before,.drop-after").forEach((x) => {
        x.classList.remove("dragging", "drop-before", "drop-after");
      });
    }

    list.addEventListener("dragstart", (e) => {
      const item = e.target.closest(".post-item");
      if (!item) return;
      dragId = item.dataset.id;
      item.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
      try { e.dataTransfer.setData("text/plain", dragId); } catch (err) { /* ignore */ }
    });

    list.addEventListener("dragover", (e) => {
      if (!dragId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      list.querySelectorAll(".drop-before,.drop-after").forEach((x) => {
        x.classList.remove("drop-before", "drop-after");
      });
      const item = e.target.closest(".post-item");
      if (!item || item.dataset.id === dragId) return;
      const rect = item.getBoundingClientRect();
      item.classList.add(e.clientY > rect.top + rect.height / 2 ? "drop-after" : "drop-before");
    });

    list.addEventListener("drop", (e) => {
      if (!dragId) return;
      e.preventDefault();
      const item = e.target.closest(".post-item");
      if (item && item.dataset.id !== dragId) {
        reorderTo(dragId, item.dataset.id, item.classList.contains("drop-after"));
      }
      cleanup();
    });

    list.addEventListener("dragend", cleanup);
    list.addEventListener("dragleave", (e) => {
      if (!list.contains(e.relatedTarget)) cleanup();
    });
  }

  function selectPost(id) {
    currentId = id;
    renderList();
    renderForm();
    if (window.__riccSetMobileTab) window.__riccSetMobileTab("edit");
  }

  // ---------------------------------------------------------------- form
  function renderForm() {
    const post = current();
    $("#form-empty").hidden = !!post;
    $("#post-form").hidden = !post;
    if (!post) return;

    $("#field-id").textContent = String(post.id);
    $$("#type-switch button").forEach((b) => b.classList.toggle("active", b.dataset.type === post.type));
    $("#author-avatar").src = post.author?.avatar || DEFAULT_AVATAR;
    if (!$("#comment-avatar").src) $("#comment-avatar").src = DEFAULT_AVATAR;
    $("#author-name-input").value = post.author?.name || "";
    renderAuthorColor(post);
    $("#field-title").value = post.title || "";
    $("#field-content").value = post.content || "";

    $("#title-field").hidden = post.type === "pic";
    $("#images-field").hidden = post.type !== "pic";
    $("#music-field").hidden = post.type !== "music";
    $("#text-cover-field").hidden = post.type !== "text";
    $("#custom-like").hidden = true;

    renderThumbs(post);
    renderTextCover(post);
    renderMusic(post);
    renderCategories(post);
    renderLikes(post);
    renderComments(post);
    cancelReply();
    resetCommentImage();
  }

  function renderThumbs(post) {
    const box = $("#image-thumbs");
    box.innerHTML = "";
    (post.assets || []).filter((a) => a.type === "image").forEach((asset, index) => {
      const el = document.createElement("div");
      el.className = "thumb";
      el.innerHTML = `<img src="${esc(asset.url)}" alt=""><button title="移除">×</button>`;
      el.querySelector("button").addEventListener("click", () => {
        post.assets = post.assets.filter((a) => a !== asset);
        renderThumbs(post);
        markDirty();
      });
      box.appendChild(el);
    });
    if (!box.children.length) box.innerHTML = '<span class="muted">还没有图片</span>';
  }

  function setCoverSwatch(color) {
    const target = String(color || "").toLowerCase();
    $$("#cover-swatches .cover-swatch").forEach((button) => {
      button.classList.toggle("on", button.dataset.color.toLowerCase() === target);
    });
  }

  async function applySolidBackground(color) {
    const post = current();
    if (!post || !/^#[0-9a-fA-F]{6}$/.test(color || "")) return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1200;
      canvas.height = 1200;
      const context = canvas.getContext("2d");
      context.fillStyle = color;
      context.fillRect(0, 0, 1200, 1200);
      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((value) => value ? resolve(value) : reject(new Error("背景颜色生成失败")), "image/png");
      });
      const asset = await upload(new File([blob], "solid-cover.png", { type: "image/png" }));
      post.coverUrl = asset.url;
      post.coverAspectRatio = 1;
      post.coverParams = {
        ...(post.coverParams || {}),
        type: "text",
        backgroundUrl: asset.url,
        coordinateText: post.title || "",
        textColor: $("#cover-text-color").value || "#1b1b1b",
        gradientColor: color,
      };
      renderTextCover(post);
      setCoverSwatch(color);
      renderList();
      schedulePreview();
      markDirty();
      toast("已应用背景颜色");
    } catch (err) {
      toast("应用颜色失败：" + err.message, 2500);
    }
  }

  function renderTextCover(post) {
    const box = $("#text-cover-thumb");
    box.innerHTML = "";
    const color = post.coverParams?.textColor;
    if (/^#[0-9a-fA-F]{6}$/.test(color || "")) $("#cover-text-color").value = color;
    const bgColor = post.coverParams?.gradientColor;
    if (/^#[0-9a-fA-F]{6}$/.test(bgColor || "")) $("#cover-bg-color").value = bgColor;
    setCoverSwatch(/^#[0-9a-fA-F]{6}$/.test(bgColor || "") ? bgColor : "");
    const url = post.coverUrl || post.coverParams?.backgroundUrl || "";
    if (!url) {
      box.innerHTML = '<span class="muted">未设置，使用默认封面</span>';
      return;
    }
    const el = document.createElement("div");
    el.className = "thumb";
    el.innerHTML = `<img src="${esc(url)}" alt=""><button title="移除">×</button>`;
    el.querySelector("button").addEventListener("click", () => {
      delete post.coverUrl;
      delete post.coverAspectRatio;
      post.coverParams = { type: "text", textColor: "#1b1b1b", gradientColor: "#d9d9d9" };
      renderTextCover(post);
      markDirty();
    });
    box.appendChild(el);
  }

  function renderAuthorColor(post) {
    const color = (post.displayParams?.authorNameColor || "#1b1b1b").toLowerCase();
    $$("#author-color-chips .chip").forEach((btn) => {
      btn.classList.toggle("on", btn.dataset.color.toLowerCase() === color);
    });
  }

  function renderMusic(post) {
    const music = (post.assets || []).find((a) => a.type === "music");
    $("#music-state").textContent = music?.url ? `已选择：${music.name || music.url.split("/").pop()}` : "未选择音频";
    $("#music-name").value = music?.name || post.title || "";
    $("#music-artist").value = music?.artist || "";
    const cover = $("#music-cover");
    if (cover) {
      cover.innerHTML = music?.coverUrl ? `<img src="${esc(music.coverUrl)}" alt="">` : "<span>无封面</span>";
      cover.classList.toggle("has", !!music?.coverUrl);
    }
    const clear = $("#music-cover-clear");
    if (clear) clear.disabled = !music?.coverUrl;
  }

  function commentId() {
    return "cm_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function commentTime(ts) {
    const d = new Date(ts);
    return isNaN(d.getTime()) ? "" : d.toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  }

  function commentAuthor(comment) {
    return comment?.author?.name || "匿名";
  }

  function commentsHtml(post) {
    const comments = (post.comments || []).slice().sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0));
    const roots = comments.filter((c) => !c.parentId);
    if (!roots.length) return '<div class="muted" style="padding:10px">还没有评论</div>';
    const byId = new Map(comments.map((c) => [c.id, c]));
    const item = (c, isReply) => {
      const parent = c.parentId ? byId.get(c.parentId) : null;
      const replyTo = parent ? `<span class="comment-reply-to">回复 <span class="comment-reply-name">@${esc(commentAuthor(parent))}</span>：</span>` : "";
      const avatar = c.author?.avatar || DEFAULT_AVATAR;
      const image = c.imageUrl ? `<img class="comment-image" src="${esc(c.imageUrl)}" alt="">` : "";
      return `<div class="comment-item${isReply ? " reply" : ""}" data-id="${esc(c.id)}">
        <img class="comment-avatar" src="${esc(avatar)}" alt="">
        <div class="comment-body">
          <div class="comment-meta"><b>${esc(commentAuthor(c))}</b><span>${esc(commentTime(c.createdAt))}</span></div>
          <div class="comment-text">${replyTo}${esc(c.content || "")}</div>
          ${image}
          <div class="comment-actions">
            <button type="button" data-reply>回复</button>
            <button type="button" data-del>删除</button>
          </div>
        </div>
      </div>`;
    };
    return roots.map((root) => {
      const replies = comments.filter((c) => c.rootId === root.id && c.id !== root.id);
      return item(root, false) + replies.map((r) => item(r, true)).join("");
    }).join("");
  }

  function resetCommentImage() {
    commentImage = "";
    const input = $("#comment-image-input");
    if (input) input.value = "";
    const preview = $("#comment-image-preview");
    if (preview) preview.hidden = true;
  }

  function renderComments(post) {
    const list = $("#comment-list");
    if (!list) return;
    list.innerHTML = commentsHtml(post);
    $("#comment-count").textContent = String((post.comments || []).length);
    if (replyTarget && !(post.comments || []).some((c) => c.id === replyTarget.id)) cancelReply();
  }

  function cancelReply() {
    replyTarget = null;
    const hint = $("#comment-reply-hint");
    if (hint) hint.hidden = true;
    const btn = $("#btn-comment-submit");
    if (btn) btn.textContent = "发布";
  }

  function startReply(comment) {
    replyTarget = comment;
    const hint = $("#comment-reply-hint");
    const name = $("#comment-reply-name");
    if (hint) hint.hidden = false;
    if (name) name.textContent = commentAuthor(comment);
    const btn = $("#btn-comment-submit");
    if (btn) btn.textContent = "回复";
    const composer = document.querySelector(".comment-composer");
    if (composer) composer.scrollIntoView({ behavior: "smooth", block: "center" });
    const content = $("#comment-content");
    if (content) content.focus();
  }

  function openCommentPreview() {
    const post = current();
    if (!post) return;
    const body = $("#comment-preview-body");
    const avatar = post.author?.avatar || DEFAULT_AVATAR;
    const label = post.type === "pic" ? "图片" : post.type === "music" ? "音乐" : "文字";
    body.innerHTML = `<div class="cp-post"><img src="${esc(avatar)}" alt=""><div><strong>${esc(post.author?.name || "匿名")}</strong><span>${label} · ${(post.comments || []).length} 条评论</span></div></div><div class="comment-list" style="max-height:none">${commentsHtml(post)}</div>`;
    $("#comment-preview").hidden = false;
  }

  function renderCategories(post) {
    const box = $("#category-chips");
    box.innerHTML = "";
    state.categories.forEach((cat) => {
      const on = (post.categories || []).map(String).includes(String(cat.id));
      const el = document.createElement("button");
      el.type = "button";
      el.className = "chip" + (on ? " on" : "");
      el.textContent = cat.name;
      el.addEventListener("click", () => {
        const ids = new Set((post.categories || []).map(String));
        if (ids.has(String(cat.id))) ids.delete(String(cat.id));
        else ids.add(String(cat.id));
        post.categories = [...ids].map(Number);
        renderCategories(post);
        markDirty();
      });
      box.appendChild(el);
    });
    if (!state.categories.length) box.innerHTML = '<span class="muted">暂无分类</span>';
  }

  function renderLikes(post) {
    const box = $("#like-chips");
    box.innerHTML = "";
    (post.likedBy || []).forEach((who, index) => {
      const el = document.createElement("span");
      el.className = "chip on";
      el.innerHTML = `<img src="${esc(who.avatar || DEFAULT_AVATAR)}" alt="">${esc(who.name)}<button title="移除">×</button>`;
      el.querySelector("button").addEventListener("click", () => {
        post.likedBy.splice(index, 1);
        renderLikes(post);
        markDirty();
      });
      box.appendChild(el);
    });
    if (!box.children.length) box.innerHTML = '<span class="muted">还没有人点赞</span>';
  }

  // ---------------------------------------------------------------- events
  function bindProfile() {
    const name = $("#my-name");
    const avatar = $("#my-avatar");
    const input = $("#my-avatar-input");
    if (!name || !avatar || !input) return;
    name.value = localStorage.getItem(PROFILE_NAME_KEY) || "";
    avatar.src = localStorage.getItem(PROFILE_AVATAR_KEY) || DEFAULT_AVATAR;
    name.addEventListener("input", () => {
      localStorage.setItem(PROFILE_NAME_KEY, name.value);
    });
    input.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const asset = await upload(file);
        localStorage.setItem(PROFILE_AVATAR_KEY, asset.url);
        avatar.src = asset.url;
        toast("我的头像已更新");
      } catch (err) {
        toast("头像上传失败：" + err.message, 2500);
      }
      e.target.value = "";
    });
  }

  function bindExportSettings() {
    const enabled = $("#export-pad-enabled");
    const size = $("#export-pad-size");
    if (!enabled || !size) return;
    enabled.checked = localStorage.getItem("ricc-export-pad") === "1";
    size.value = localStorage.getItem("ricc-export-pad-size") || "96";
    const sync = () => {
      size.disabled = !enabled.checked;
      localStorage.setItem("ricc-export-pad", enabled.checked ? "1" : "0");
      localStorage.setItem("ricc-export-pad-size", size.value);
    };
    enabled.addEventListener("change", sync);
    size.addEventListener("change", sync);
    sync();
  }

  function bindForm() {
    $("#type-switch").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-type]");
      const post = current();
      if (!btn || !post) return;
      post.type = btn.dataset.type;
      if (post.type === "text") post.assets = [];
      if (post.type === "pic") {
        post.assets = (post.assets || []).filter((a) => a.type === "image");
        if (!post.assets.length) post.assets = [];
      }
      if (post.type === "music") {
        post.assets = (post.assets || []).filter((a) => a.type === "music");
        if (!post.assets.length) {
          post.assets.push({ type: "music", url: "", name: post.title || "", artist: "", durationSec: 0, coverUrl: "" });
        }
      }
      renderForm();
      renderList();
      markDirty();
    });

    $("#field-title").addEventListener("input", (e) => {
      const post = current();
      if (!post) return;
      post.title = e.target.value;
      if (post.type === "text" && post.coverParams?.type === "text" && post.coverUrl) {
        post.coverParams.coordinateText = e.target.value;
      }
      if (post.type === "music") {
        const music = (post.assets || []).find((a) => a.type === "music");
        if (music) music.name = e.target.value;
      }
      renderList();
      markDirty();
    });

    $("#field-content").addEventListener("input", (e) => {
      const post = current();
      if (!post) return;
      post.content = e.target.value;
      renderList();
      markDirty();
    });

    $("#music-name").addEventListener("input", (e) => {
      const post = current();
      if (!post) return;
      const music = (post.assets || []).find((a) => a.type === "music");
      if (music) music.name = e.target.value;
      markDirty();
    });
    $("#music-artist").addEventListener("input", (e) => {
      const post = current();
      if (!post) return;
      const music = (post.assets || []).find((a) => a.type === "music");
      if (music) music.artist = e.target.value;
      markDirty();
    });

    $("#image-input").addEventListener("change", async (e) => {
      const post = current();
      if (!post) return;
      for (const file of e.target.files) {
        try {
          toast("上传中…", 900);
          const asset = await upload(file);
          post.assets.push({ type: "image", url: asset.url, width: asset.width || 1, height: asset.height || 1 });
        } catch (err) {
          toast("上传失败：" + err.message, 2500);
        }
      }
      e.target.value = "";
      renderThumbs(post);
      markDirty();
    });

    $("#text-cover-input").addEventListener("change", async (e) => {
      const post = current();
      const file = e.target.files[0];
      if (!post || !file) return;
      try {
        toast("上传封面…", 900);
        const asset = await upload(file);
        post.coverUrl = asset.url;
        post.coverAspectRatio = asset.width && asset.height ? asset.width / asset.height : 1;
        post.coverParams = {
          ...(post.coverParams || {}),
          type: "text",
          backgroundUrl: asset.url,
          coordinateText: post.title || "",
          textColor: $("#cover-text-color").value || "#ffffff",
          gradientColor: "#000000",
        };
        renderTextCover(post);
        renderList();
        markDirty();
      } catch (err) {
        toast("上传失败：" + err.message, 2500);
      }
      e.target.value = "";
    });

    $("#cover-bg-color").addEventListener("input", (e) => {
      const post = current();
      if (!post) return;
      post.coverParams = { ...(post.coverParams || { type: "text" }), type: "text", gradientColor: e.target.value };
      markDirty();
    });

    $("#cover-bg-color").addEventListener("change", (e) => {
      applySolidBackground(e.target.value);
    });

    $("#cover-swatches").addEventListener("click", (event) => {
      const chip = event.target.closest(".cover-swatch");
      if (!chip) return;
      const color = chip.dataset.color;
      $("#cover-bg-color").value = color;
      applySolidBackground(color);
    });

    $("#cover-text-color").addEventListener("input", (e) => {
      const post = current();
      if (!post) return;
      post.coverParams = { ...(post.coverParams || { type: "text" }), type: "text", textColor: e.target.value };
      markDirty();
    });

    $("#music-input").addEventListener("change", async (e) => {
      const post = current();
      if (!post) return;
      const file = e.target.files[0];
      if (!file) return;
      try {
        toast("上传中…", 900);
        const asset = await upload(file);
        const previousMusic = (post.assets || []).find((a) => a.type === "music");
        post.assets = (post.assets || []).filter((a) => a.type !== "music");
        post.assets.push({
          type: "music",
          url: asset.url,
          name: $("#music-name").value || file.name.replace(/\.[^.]+$/, ""),
          artist: $("#music-artist").value || "",
          durationSec: await audioDuration(asset.url),
          coverUrl: previousMusic?.coverUrl || asset.embeddedCoverUrl || "",
        });
        post.title = post.title || $("#music-name").value || file.name.replace(/\.[^.]+$/, "");
        renderForm();
        markDirty();
      } catch (err) {
        toast("上传失败：" + err.message, 2500);
      }
      e.target.value = "";
    });

    $("#music-cover-input").addEventListener("change", async (e) => {
      const post = current();
      const file = e.target.files[0];
      if (!post || !file) return;
      try {
        toast("上传封面中…", 900);
        const asset = await upload(file);
        let music = (post.assets || []).find((a) => a.type === "music");
        if (!music) {
          music = { type: "music", url: "", name: "", artist: "", durationSec: 0, coverUrl: "" };
          post.assets = [...(post.assets || []), music];
        }
        music.coverUrl = asset.url;
        renderMusic(post);
        markDirty();
      } catch (err) {
        toast("封面上传失败：" + err.message, 2500);
      }
      e.target.value = "";
    });

    $("#music-cover-clear").addEventListener("click", () => {
      const post = current();
      if (!post) return;
      const music = (post.assets || []).find((a) => a.type === "music");
      if (!music) return;
      music.coverUrl = "";
      renderMusic(post);
      markDirty();
    });

    $("#author-name-input").addEventListener("input", (e) => {
      const post = current();
      if (!post) return;
      post.author = post.author || {};
      post.author.name = e.target.value;
      renderList();
      markDirty();
    });

    $$("#author-color-chips .chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const post = current();
        if (!post) return;
        const color = btn.dataset.color;
        post.displayParams = { ...(post.displayParams || {}), authorNameColor: color, detailAuthorNameColor: color };
        renderAuthorColor(post);
        renderList();
        markDirty();
      });
    });

    $("#comment-list").addEventListener("click", (e) => {
      const item = e.target.closest(".comment-item");
      if (!item) return;
      const post = current();
      if (!post) return;
      const comment = (post.comments || []).find((c) => String(c.id) === item.dataset.id);
      if (!comment) return;
      if (e.target.closest("[data-reply]")) {
        startReply(comment);
        return;
      }
      if (e.target.closest("[data-del]")) {
        const isRoot = !comment.parentId;
        if (!confirm(isRoot ? "删除这条评论及其所有回复？" : "删除这条回复？")) return;
        post.comments = (post.comments || []).filter((c) => c.id !== comment.id && (!isRoot || c.rootId !== comment.id));
        renderComments(post);
        renderList();
        markDirty();
      }
    });

    $("#btn-comment-submit").addEventListener("click", () => {
      const post = current();
      if (!post) return;
      const contentEl = $("#comment-content");
      const content = contentEl.value.trim();
      const image = commentImage;
      if (!content && !image) {
        toast("评论或图片不能为空");
        return;
      }
      const name = $("#comment-name").value.trim() || "匿名";
      const comment = {
        id: commentId(),
        parentId: replyTarget ? replyTarget.id : null,
        rootId: replyTarget ? (replyTarget.rootId || replyTarget.id) : null,
        author: { name, avatar: commentAvatar || DEFAULT_AVATAR },
        content,
        imageUrl: image,
        createdAt: Date.now(),
      };
      post.comments = [...(post.comments || []), comment];
      contentEl.value = "";
      resetCommentImage();
      cancelReply();
      renderComments(post);
      renderList();
      markDirty();
      toast("已发布评论");
    });

    $("#comment-image-input").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const asset = await upload(file);
        commentImage = asset.url;
        const preview = $("#comment-image-preview");
        preview.querySelector("img").src = asset.url;
        preview.hidden = false;
        toast("评论图片已添加");
      } catch (err) {
        toast("图片上传失败：" + err.message, 2500);
      }
      e.target.value = "";
    });

    $("#comment-image-preview button").addEventListener("click", resetCommentImage);

    $("#comment-avatar-input").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const asset = await upload(file);
        commentAvatar = asset.url;
        $("#comment-avatar").src = asset.url;
        toast("评论头像已更新");
      } catch (err) {
        toast("头像上传失败：" + err.message, 2500);
      }
      e.target.value = "";
    });

    $("#btn-comment-cancel-reply").addEventListener("click", cancelReply);
    $("#btn-comment-preview").addEventListener("click", openCommentPreview);
    $("#comment-preview-close").addEventListener("click", () => { $("#comment-preview").hidden = true; });
    $("#comment-preview").addEventListener("click", (e) => {
      if (e.target.id === "comment-preview") $("#comment-preview").hidden = true;
    });

    $("#author-avatar-input").addEventListener("change", async (e) => {
      const post = current();
      const file = e.target.files[0];
      if (!post || !file) return;
      try {
        toast("上传头像…", 900);
        const asset = await upload(file);
        post.author = post.author || {};
        post.author.avatar = asset.url;
        renderForm();
        renderList();
        markDirty();
      } catch (err) {
        toast("上传失败：" + err.message, 2500);
      }
      e.target.value = "";
    });

    $("#btn-author").addEventListener("click", () => openPicker("author"));
    $("#btn-add-like").addEventListener("click", () => openPicker("likes"));
    $("#btn-comment-avatar")?.addEventListener("click", () => openPicker("comment"));

    $("#btn-custom-like").addEventListener("click", () => {
      const box = $("#custom-like");
      box.hidden = !box.hidden;
      if (!box.hidden) {
        pendingLikeAvatar = "";
        $("#like-name").value = "";
        $("#like-avatar-preview").hidden = true;
        $("#like-name").focus();
      }
    });

    $("#like-avatar-input").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        toast("上传头像…", 900);
        const asset = await upload(file);
        pendingLikeAvatar = asset.url;
        const preview = $("#like-avatar-preview");
        preview.src = asset.url;
        preview.hidden = false;
      } catch (err) {
        toast("上传失败：" + err.message, 2500);
      }
      e.target.value = "";
    });

    $("#like-custom-add").addEventListener("click", addCustomLike);
    $("#like-name").addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); addCustomLike(); }
    });
    $("#btn-delete").addEventListener("click", () => {
      const post = current();
      if (!post) return;
      if (!confirm(`删除「${post.title || post.content || post.id}」？`)) return;
      state.posts = state.posts.filter((p) => p !== post);
      currentId = state.posts[0]?.id ?? null;
      renderList();
      renderForm();
      markDirty();
    });
    $("#btn-export-card").addEventListener("click", exportCard);
    const detailExportBtn = $("#btn-export-detail");
    if (detailExportBtn) detailExportBtn.addEventListener("click", exportDetailFromStudio);
    $("#btn-duplicate").addEventListener("click", () => {
      const post = current();
      if (!post) return;
      const copy = JSON.parse(JSON.stringify(post));
      copy.id = nextId();
      copy.title = (copy.title || "") + "（副本）";
      state.posts.push(copy);
      currentId = copy.id;
      renderList();
      renderForm();
      markDirty();
    });

    $("#btn-add-category").addEventListener("click", () => {
      const input = $("#new-category");
      const name = input.value.trim();
      if (!name) return;
      if (state.categories.some((c) => c.name === name)) {
        toast("分类已存在");
        return;
      }
      state.categories.push({
        id: state.categories.reduce((m, c) => Math.max(m, Number(c.id) || 0), 0) + 1,
        name,
        sortOrder: state.categories.length + 1,
      });
      input.value = "";
      renderCategories(current());
      markDirty();
    });
    $("#btn-new").addEventListener("click", () => createPost());
    $("#btn-batch").addEventListener("click", enterBatch);
    $("#batch-cancel").addEventListener("click", exitBatch);
    $("#batch-delete").addEventListener("click", deleteBatch);
    $("#batch-all").addEventListener("change", (e) => {
      batchSelected.clear();
      if (e.target.checked) state.posts.forEach((post) => batchSelected.add(String(post.id)));
      renderList();
    });
    $("#btn-refresh").addEventListener("click", schedulePreview);
  }

  // ---------------------------------------------------------------- upload
  async function upload(file) {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const res = await api("/studio/api/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename: file.name, data: dataUrl }),
    });
    if (!res.ok) throw new Error(res.error || "upload failed");
    return res;
  }

  function audioDuration(url) {
    return new Promise((resolve) => {
      const audio = new Audio();
      audio.preload = "metadata";
      audio.onloadedmetadata = () => resolve(Math.round(audio.duration) || 0);
      audio.onerror = () => resolve(0);
      audio.src = url;
      setTimeout(() => resolve(0), 3000);
    });
  }

  // ---------------------------------------------------------------- card export
  async function exportCard() {
    const post = current();
    if (!post) return;
    const frame = $("#preview");
    const btns = $$("#btn-export-card");
    btns.forEach((b) => { b.disabled = true; });
    toast("正在生成原卡片…", 4000);
    const prevStyle = frame.getAttribute("style") || "";
    try {
      frame.setAttribute("style", "width:1280px;height:720px;transform:none;top:0;left:0;");
      let ready = false;
      for (let i = 0; i < 60; i += 1) {
        try {
          if (frame.contentWindow && frame.contentWindow.__riccExportCard && frame.contentWindow.document.querySelector(".HNj0nO")) {
            ready = true;
            break;
          }
        } catch (err) { /* iframe not ready */ }
        await new Promise((r) => setTimeout(r, 200));
      }
      if (!ready) throw new Error("预览未就绪");
      await new Promise((r) => setTimeout(r, 1800));
      const padOn = $("#export-pad-enabled")?.checked;
      const options = {
        padding: padOn ? Number($("#export-pad-size")?.value || 96) : 0,
      };
      const dataUrl = await frame.contentWindow.__riccExportCard(post.id, options);
      if (!dataUrl) throw new Error("生成失败");
      const a = document.createElement("a");
      a.download = `RICC_${(post.author?.name || "post").replace(/[\\/:*?"<>|]/g, "_")}_${post.id}.png`;
      a.href = dataUrl;
      a.click();
      toast(options.padding ? "已导出带留白卡片" : "已导出原卡片");
    } catch (err) {
      toast("导出失败：" + err.message, 3500);
    } finally {
      frame.setAttribute("style", prevStyle);
      btns.forEach((b) => { b.disabled = false; });
    }
  }



  async function exportDetailFromStudio() {
    const post = current();
    if (!post) return;
    const frame = $("#preview");
    const btns = $$("#btn-export-detail, #btn-export-card");
    btns.forEach((b) => { b.disabled = true; });
    toast("正在生成详情…", 6000);
    const prevStyle = frame.getAttribute("style") || "";
    try {
      frame.setAttribute("style", "width:1280px;height:720px;transform:none;top:0;left:0;");
      let ready = false;
      for (let i = 0; i < 60; i += 1) {
        try {
          if (frame.contentWindow && frame.contentWindow.__riccExportDetail) {
            ready = true;
            break;
          }
        } catch (err) { /* iframe not ready */ }
        await new Promise((r) => setTimeout(r, 200));
      }
      if (!ready) throw new Error("预览未就绪");
      await new Promise((r) => setTimeout(r, 1200));
      const padOn = $("#export-pad-enabled")?.checked;
      const options = {
        padding: padOn ? Number($("#export-pad-size")?.value || 96) : 0,
      };
      const count = await frame.contentWindow.__riccExportDetail(post.id, options);
      toast(count > 1 ? "已导出详情 " + count + " 张" : "已导出详情");
    } catch (err) {
      toast("导出详情失败：" + err.message, 3500);
    } finally {
      frame.setAttribute("style", prevStyle);
      btns.forEach((b) => { b.disabled = false; });
    }
  }

  // ---------------------------------------------------------------- create
  function createPost(type = "text") {
    if (!["text", "pic", "music"].includes(type)) type = "text";
    const amiya = avatars.find((a) => a.id === "char_002_amiya") || avatars[0];
    const post = {
      id: nextId(),
      type,
      title: "",
      content: "",
      author: {
        name: amiya?.name || "阿米娅",
        avatar: amiya ? `/avatars/${amiya.file}` : DEFAULT_AVATAR,
      },
      categories: state.categories[0] ? [state.categories[0].id] : [],
      likedBy: [],
      comments: [],
      isFavorited: false,
      assets: [],
      coverParams: { type: "text", textColor: "#1b1b1b", gradientColor: "#d9d9d9" },
      displayParams: { authorNameColor: "#1b1b1b", detailAuthorNameColor: "#1b1b1b" },
    };
    state.posts.push(post);
    currentId = post.id;
    renderList();
    renderForm();
    if (window.__riccSetMobileTab) window.__riccSetMobileTab("edit");
    markDirty();
    $("#field-content").focus();
  }

  // ---------------------------------------------------------------- picker
  function openPicker(mode) {
    pickerMode = mode;
    pickerFilter = "";
    pickerSelection = new Set();
    const post = current();
    if (mode === "likes") {
      (post?.likedBy || []).forEach((who) => pickerSelection.add(who.name));
    } else if (mode === "comment") {
      const typed = $("#comment-name")?.value.trim();
      if (typed) pickerSelection.add(typed);
    } else if (post?.author?.name) {
      pickerSelection.add(post.author.name);
    }
    const titles = { author: "选择发布干员", likes: "选择点赞的干员", comment: "选择评论者" };
    $("#picker-title").textContent = titles[mode] || "选择干员";
    $("#picker-confirm").hidden = mode !== "likes";
    $("#picker-hint").textContent = mode === "likes" ? `已选 ${pickerSelection.size} 位` : "点选即可";
    $("#picker-search").value = "";
    $("#picker").hidden = false;
    renderPicker();
    $("#picker-search").focus();
  }

  function closePicker() {
    $("#picker").hidden = true;
  }

  function renderPicker() {
    const grid = $("#avatar-grid");
    const q = pickerFilter.trim().toLowerCase();
    const list = avatars
      .filter((a) => !q || a.name.toLowerCase().includes(q) || a.id.toLowerCase().includes(q))
      .slice(0, 220);
    grid.innerHTML = "";
    const frag = document.createDocumentFragment();
    list.forEach((a) => {
      const cell = document.createElement("div");
      cell.className = "avatar-cell" + (pickerSelection.has(a.name) ? " selected" : "");
      cell.innerHTML = `<img loading="lazy" src="/avatars/${esc(a.file)}" alt=""><span>${esc(a.name)}</span>`;
      cell.addEventListener("click", () => {
        if (pickerMode === "author") {
          const post = current();
          if (!post) return;
          post.author = { name: a.name, avatar: `/avatars/${a.file}` };
          closePicker();
          renderForm();
          renderList();
          markDirty();
        } else if (pickerMode === "comment") {
          commentAvatar = `/avatars/${a.file}`;
          $("#comment-name").value = a.name;
          $("#comment-avatar").src = commentAvatar;
          closePicker();
          toast(`评论者已设为 ${a.name}`);
        } else {
          if (pickerSelection.has(a.name)) pickerSelection.delete(a.name);
          else pickerSelection.add(a.name);
          cell.classList.toggle("selected");
          $("#picker-hint").textContent = `已选 ${pickerSelection.size} 位`;
        }
      });
      frag.appendChild(cell);
    });
    grid.appendChild(frag);
    if (!list.length) grid.innerHTML = '<div class="empty">没有匹配的干员</div>';
  }

  function applyLikes() {
    const post = current();
    if (!post) return;
    post.likedBy = avatars
      .filter((a) => pickerSelection.has(a.name))
      .map((a) => ({ name: a.name, avatar: `/avatars/${a.file}` }));
    closePicker();
    renderLikes(post);
    markDirty();
  }

  function addCustomLike() {
    const post = current();
    if (!post) return;
    const name = $("#like-name").value.trim();
    if (!name) {
      toast("先填一个名字");
      $("#like-name").focus();
      return;
    }
    post.likedBy = post.likedBy || [];
    post.likedBy.push({ name, avatar: pendingLikeAvatar || DEFAULT_AVATAR });
    pendingLikeAvatar = "";
    $("#like-name").value = "";
    $("#like-avatar-preview").hidden = true;
    $("#custom-like").hidden = true;
    renderLikes(post);
    markDirty();
  }

  // ---------------------------------------------------------------- import/export
  function exportJson() {
    const blob = new Blob([JSON.stringify({
      exportedAt: new Date().toISOString(),
      categories: state.categories,
      posts: state.posts,
    }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "ricc-posts.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function importJson(file) {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!Array.isArray(data.posts)) throw new Error("缺少 posts 数组");
    state.posts = data.posts;
    if (Array.isArray(data.categories)) state.categories = data.categories;
    currentId = state.posts[0]?.id ?? null;
    renderList();
    renderForm();
    await save();
    toast("导入成功");
  }

  // ---------------------------------------------------------------- boot
  async function init() {
    try {
      const [data, list] = await Promise.all([
        api("/studio/api/state"),
        api("/studio/api/avatars"),
      ]);
      state.categories = data.categories || [];
      state.posts = data.posts || [];
      avatars = list || [];
    } catch (err) {
      toast("加载失败：" + err.message, 4000);
    }
    bindForm();
    bindListDrag();
    bindProfile();
    bindExportSettings();
    currentId = state.posts[0]?.id ?? null;
    renderList();
    renderForm();
    setStatus("已保存");

    $("#btn-export").addEventListener("click", exportJson);
    $("#import-file").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try { await importJson(file); } catch (err) { toast("导入失败：" + err.message, 3000); }
      e.target.value = "";
    });
    $("#btn-sort").addEventListener("click", () => {
      state.posts.sort((a, b) => Number(a.id) - Number(b.id));
      renderList();
      markDirty();
    });
    $("#picker-close").addEventListener("click", closePicker);
    $("#picker-search").addEventListener("input", (e) => {
      pickerFilter = e.target.value;
      renderPicker();
    });
    $("#picker-confirm").addEventListener("click", applyLikes);
    $("#picker").addEventListener("click", (e) => {
      if (e.target.id === "picker") closePicker();
    });
    window.addEventListener("beforeunload", (e) => {
      if (dirty) { e.preventDefault(); e.returnValue = ""; }
    });
  }

  init();
})();
