/* Comments inside the official detail panel, Xiaohongshu-style layout. */
(function () {
  "use strict";

  var PROFILE_NAME_KEY = "ricc-profile-name";
  var PROFILE_AVATAR_KEY = "ricc-profile-avatar";
  var AVATAR = "/ricc/assets/imgs/avatar_default.77c92a.png";
  var data = null;
  var activeId = null;
  var replyTo = null;
  var replyPop = null;
  var topImage = "";
  var replyImage = "";
  var exportDialog = null;

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function postFor(id) {
    if (!data || !Array.isArray(data.posts)) return null;
    return data.posts.find(function (post) { return String(post.id) === String(id); }) || null;
  }

  function commentsFor(post) {
    return (post && Array.isArray(post.comments) ? post.comments : []).slice().sort(function (a, b) {
      return Number(a.createdAt || 0) - Number(b.createdAt || 0);
    });
  }

  function authorName(comment) {
    return comment && comment.author && comment.author.name ? comment.author.name : "匿名";
  }

  function timeText(ts) {
    var date = new Date(ts);
    if (isNaN(date.getTime())) return "";
    var pad = function (n) { return String(n).padStart(2, "0"); };
    return pad(date.getMonth() + 1) + "-" + pad(date.getDate()) + " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
  }

  function profileName() {
    return (localStorage.getItem(PROFILE_NAME_KEY) || "").trim() || "匿名";
  }

  function profileAvatar() {
    var avatar = localStorage.getItem(PROFILE_AVATAR_KEY) || AVATAR;
    if (avatar.indexOf("/studio/assets/avatar_default") === 0) avatar = AVATAR;
    return avatar;
  }

  function commentIcon() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.5 8.7 8.7 0 0 1-3.9-.9L3 21l1.9-5.4A8.4 8.4 0 1 1 21 11.5Z"/></svg>';
  }

  function imageIcon() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.4"/><path d="m4 17 5-5 4 4 3-3 4 4"/></svg>';
  }

  function fileDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error("图片读取失败")); };
      reader.readAsDataURL(file);
    });
  }

  async function uploadImage(file) {
    var data = await fileDataUrl(file);
    var response = await fetch("/studio/api/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename: file.name, data: data })
    });
    var result = await response.json().catch(function () { return {}; });
    if (!response.ok || !result.url) throw new Error(result.error || "图片上传失败");
    return result.url;
  }

  function bindStudioBack() {
    var button = document.querySelector(".ZoIMzd .ne601M");
    if (!button || button.dataset.riccStudioBack) return;
    button.dataset.riccStudioBack = "1";
    button.title = "返回工坊";
    button.setAttribute("aria-label", "返回工坊");
    button.addEventListener("click", function (event) {
      if (window.top !== window) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      window.location.href = "/studio";
    }, true);
  }



  function syncDetailScrollbar() {
    document.querySelectorAll('.PLmCDL[data-direction="y"]').forEach(function (box) {
      if (box.dataset.riccScrollbarBound) return;
      var scroller = box.querySelector(".jQLmyF");
      if (!scroller) return;
      box.dataset.riccScrollbarBound = "1";
      var update = function () {
        box.classList.toggle("ricc-detail-scrolled", scroller.scrollTop > 1);
      };
      scroller.addEventListener("scroll", update, { passive: true });
      update();
    });
  }



  function decorateFeed() {
    document.querySelectorAll("[data-item-id]").forEach(function (card) {
      var footer = card.querySelector(".YPVRGe");
      if (!footer) return;
      var button = footer.querySelector(":scope > .ricc-comment-btn");
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.className = "ricc-comment-btn";
        button.innerHTML = commentIcon() + '<span class="ricc-comment-count">0</span>';
        footer.appendChild(button);
      }
      var post = postFor(card.getAttribute("data-item-id"));
      var count = String(post ? commentsFor(post).length : 0);
      var countEl = button.querySelector(".ricc-comment-count");
      if (countEl && countEl.textContent !== count) countEl.textContent = count;
      button.title = count === "0" ? "查看评论" : count + " 条评论";
    });
    bindStudioBack();
    syncDetailScrollbar();
  }

  function detailPanel() {
    return document.querySelector(".PV4DGA");
  }

  function detailContent() {
    var panel = detailPanel();
    return panel ? panel.querySelector(".Fo9Ndp") : null;
  }

  function guessActiveId() {
    var panel = detailPanel();
    if (!panel || !data) return null;
    var nameEl = panel.querySelector(".uBnqW1");
    var textEl = panel.querySelector(".GwPnVt");
    var name = nameEl ? nameEl.textContent.trim() : "";
    var text = textEl ? textEl.textContent.replace(/\s+/g, " ").trim() : "";
    if (!text) return null;
    var found = (data.posts || []).find(function (post) {
      if (name && post.author && post.author.name !== name) return false;
      var body = String(post.content || post.title || "").replace(/\s+/g, " ").trim();
      return body && (body.indexOf(text) >= 0 || text.indexOf(body) >= 0);
    });
    return found ? found.id : null;
  }

  function detailMarkup() {
    return [
      '<div class="ricc-detail-head"><strong>评论</strong><span class="ricc-detail-count">0</span></div>',
      '<div class="ricc-detail-top-composer">',
      '  <img class="ricc-detail-me" src="' + esc(profileAvatar()) + '" alt="">',
      '  <input class="ricc-detail-top-input" maxlength="500" placeholder="说点什么…">',
      '  <label class="ricc-detail-attach" title="添加图片">' + imageIcon() + '<input type="file" class="ricc-detail-top-file" accept="image/*" hidden></label>',
      '  <button type="button" class="ricc-detail-top-send">发送</button>',
      '</div>',
      '<div class="ricc-detail-top-preview" hidden><img alt=""><button type="button">×</button></div>',
      '<div class="ricc-detail-top-error" hidden></div>',
      '<div class="ricc-detail-list"></div>'
    ].join("");
  }

  function ensureReplyPop() {
    if (replyPop) return replyPop;
    replyPop = document.createElement("div");
    replyPop.className = "ricc-detail-reply-pop";
    replyPop.hidden = true;
    replyPop.innerHTML = [
      '<div class="ricc-detail-reply-head">回复 <b></b><button type="button" class="ricc-detail-reply-cancel">取消</button></div>',
      '<div class="ricc-detail-reply-row">',
      '  <img class="ricc-detail-me" src="' + esc(profileAvatar()) + '" alt="">',
      '  <input class="ricc-detail-reply-input" maxlength="500" placeholder="回复…">',
      '  <label class="ricc-detail-attach" title="添加图片">' + imageIcon() + '<input type="file" class="ricc-detail-reply-file" accept="image/*" hidden></label>',
      '  <button type="button" class="ricc-detail-reply-send">发送</button>',
      '</div>',
      '<div class="ricc-detail-reply-preview" hidden><img alt=""><button type="button">×</button></div>',
      '<div class="ricc-detail-reply-error" hidden></div>'
    ].join("");
    document.body.appendChild(replyPop);
    replyPop.querySelector(".ricc-detail-reply-cancel").addEventListener("click", hideReply);
    var replyPreview = replyPop.querySelector(".ricc-detail-reply-preview");
    replyPop.querySelector(".ricc-detail-reply-file").addEventListener("change", async function (e) {
      var file = e.target.files[0];
      if (!file) return;
      try {
        replyImage = await uploadImage(file);
        replyPreview.querySelector("img").src = replyImage;
        replyPreview.hidden = false;
      } catch (err) {
        var error = replyPop.querySelector(".ricc-detail-reply-error");
        error.textContent = err.message;
        error.hidden = false;
      }
      e.target.value = "";
    });
    replyPreview.querySelector("button").addEventListener("click", function () {
      replyImage = "";
      replyPreview.hidden = true;
    });
    replyPop.querySelector(".ricc-detail-reply-send").addEventListener("click", function () {
      var input = replyPop.querySelector(".ricc-detail-reply-input");
      var error = replyPop.querySelector(".ricc-detail-reply-error");
      sendComment(replyTo ? replyTo.id : null, input.value.trim(), error, function () {
        input.value = "";
        hideReply();
      }, replyImage);
    });
    replyPop.querySelector(".ricc-detail-reply-input").addEventListener("keydown", function (event) {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        replyPop.querySelector(".ricc-detail-reply-send").click();
      }
    });
    return replyPop;
  }

  function openReply(comment, item) {
    ensureReplyPop();
    replyTo = comment;
    replyPop.classList.add("is-inline");
    var host = item && item.querySelector(".ricc-detail-main");
    if (host) host.appendChild(replyPop);
    else document.body.appendChild(replyPop);
    replyPop.hidden = false;
    replyPop.querySelector(".ricc-detail-reply-head b").textContent = "@" + authorName(comment);
    var input = replyPop.querySelector(".ricc-detail-reply-input");
    input.value = "";
    replyImage = "";
    replyPop.querySelector(".ricc-detail-reply-preview").hidden = true;
    var error = replyPop.querySelector(".ricc-detail-reply-error");
    error.hidden = true;
    input.focus();
  }

  function hideReply() {
    replyTo = null;
    replyImage = "";
    if (replyPop) {
      replyPop.hidden = true;
      replyPop.querySelector(".ricc-detail-reply-preview").hidden = true;
    }
  }

  function setComposerAvatar(block) {
    var avatar = profileAvatar();
    block.querySelectorAll(".ricc-detail-me").forEach(function (img) { img.src = avatar; });
    if (replyPop) replyPop.querySelectorAll(".ricc-detail-me").forEach(function (img) { img.src = avatar; });
  }

  function bindDetail(block) {
    var topPreview = block.querySelector(".ricc-detail-top-preview");
    block.querySelector(".ricc-detail-top-file").addEventListener("change", async function (e) {
      var file = e.target.files[0];
      if (!file) return;
      try {
        topImage = await uploadImage(file);
        topPreview.querySelector("img").src = topImage;
        topPreview.hidden = false;
      } catch (err) {
        var error = block.querySelector(".ricc-detail-top-error");
        error.textContent = err.message;
        error.hidden = false;
      }
      e.target.value = "";
    });
    topPreview.querySelector("button").addEventListener("click", function () {
      topImage = "";
      topPreview.hidden = true;
    });
    block.querySelector(".ricc-detail-top-send").addEventListener("click", function () {
      var input = block.querySelector(".ricc-detail-top-input");
      var error = block.querySelector(".ricc-detail-top-error");
      sendComment(null, input.value.trim(), error, function () {
        input.value = "";
        topImage = "";
        topPreview.hidden = true;
      }, topImage);
    });
    block.querySelector(".ricc-detail-top-input").addEventListener("keydown", function (event) {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        block.querySelector(".ricc-detail-top-send").click();
      }
    });
    block.querySelector(".ricc-detail-list").addEventListener("click", function (event) {
      var button = event.target.closest("[data-reply]");
      if (!button) return;
      var item = button.closest(".ricc-detail-comment");
      var post = postFor(activeId);
      var comment = post && commentsFor(post).find(function (c) { return String(c.id) === item.getAttribute("data-id"); });
      if (comment) openReply(comment, item);
    });
    ensureReplyPop();
    setComposerAvatar(block);
  }

  function commentHtml(comment, byId, isReply) {
    var parent = comment.parentId ? byId[comment.parentId] : null;
    var prefix = parent ? '<span class="ricc-detail-reply-label">回复 </span><span class="ricc-detail-reply-name">@' + esc(authorName(parent)) + '</span><span class="ricc-detail-reply-label">：</span>' : "";
    var avatar = comment.author && comment.author.avatar ? comment.author.avatar : AVATAR;
    if (avatar.indexOf("/studio/assets/avatar_default") === 0) avatar = AVATAR;
    var image = comment.imageUrl ? '<img class="ricc-detail-image" src="' + esc(comment.imageUrl) + '" alt="">' : "";
    return [
      '<div class="ricc-detail-comment' + (isReply ? " is-reply" : "") + '" data-id="' + esc(comment.id) + '">',
      '  <img class="ricc-detail-avatar" src="' + esc(avatar) + '" alt="">',
      '  <div class="ricc-detail-main">',
      '    <div class="ricc-detail-meta"><span class="ricc-detail-name">' + esc(authorName(comment)) + '</span><span class="ricc-detail-time">' + esc(timeText(comment.createdAt)) + '</span></div>',
      '    <div class="ricc-detail-text">' + prefix + esc(comment.content || "") + '</div>',
      image,
      '    <div class="ricc-detail-actions"><button type="button" data-reply>回复</button></div>',
      '  </div>',
      '</div>'
    ].join("");
  }

  function updateDetailList(block, force) {
    var post = postFor(activeId);
    var comments = commentsFor(post);
    var countEl = block.querySelector(".ricc-detail-count");
    var countText = String(comments.length);
    if (countEl && countEl.textContent !== countText) countEl.textContent = countText;
    if (replyTo && !comments.some(function (c) { return c.id === replyTo.id; })) hideReply();
    var signature = comments.map(function (c) {
      return [c.id, c.content, c.imageUrl || "", c.parentId, c.rootId, c.author && c.author.name, c.author && c.author.avatar].join("~");
    }).join("|");
    if (!force && block.dataset.signature === signature) return;
    block.dataset.signature = signature;
    var list = block.querySelector(".ricc-detail-list");
    if (!comments.length) {
      list.innerHTML = '<div class="ricc-detail-empty">还没有评论，来说两句吧。</div>';
      return;
    }
    var byId = {};
    comments.forEach(function (c) { byId[c.id] = c; });
    var roots = comments.filter(function (c) { return !c.parentId; });
    list.innerHTML = roots.map(function (root) {
      var replies = comments.filter(function (c) { return c.rootId === root.id && c.id !== root.id; });
      return commentHtml(root, byId, false) + replies.map(function (reply) {
        return commentHtml(reply, byId, true);
      }).join("");
    }).join("");
  }

  async function loadState() {
    var response = await fetch("/studio/api/state", { cache: "no-store" });
    if (!response.ok) throw new Error("评论加载失败");
    data = await response.json();
  }

  async function sendComment(parentId, content, errorEl, done, imageUrl) {
    if (!activeId) return;
    if (!content && !imageUrl) {
      errorEl.textContent = parentId ? "回复不能为空" : "评论不能为空";
      errorEl.hidden = false;
      return;
    }
    var block = detailContent() && detailContent().querySelector(":scope > .ricc-detail-comments");
    if (!block) return;
    var sendButtons = block.querySelectorAll(".ricc-detail-top-send, .ricc-detail-reply-send");
    sendButtons.forEach(function (button) { button.disabled = true; });
    errorEl.hidden = true;
    try {
      var response = await fetch("/studio/api/comment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postId: activeId,
          parentId: parentId,
          author: { name: profileName(), avatar: profileAvatar() },
          content: content,
          imageUrl: imageUrl || ""
        })
      });
      var result = await response.json().catch(function () { return {}; });
      if (!response.ok) throw new Error(result.error || "发送失败");
      await loadState();
      updateDetailList(block, true);
      decorateFeed();
      done();
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.hidden = false;
    } finally {
      sendButtons.forEach(function (button) { button.disabled = false; });
    }
  }

  function ensureExportDialog() {
    if (exportDialog) return exportDialog;
    exportDialog = document.createElement("div");
    exportDialog.className = "ricc-export-dialog";
    exportDialog.hidden = true;
    exportDialog.innerHTML = [
      '<div class="ricc-export-head"><strong>导出帖子详情</strong><button type="button" class="ricc-export-close">×</button></div>',
      '<label class="ricc-export-check"><input type="checkbox" class="ricc-export-pad"> 背景留白</label>',
      '<div class="ricc-export-row">',
      '  <select class="ricc-export-size"><option value="48">小</option><option value="96">中</option><option value="160">大</option></select>',
      '</div>',
      '<label class="ricc-export-check"><input type="checkbox" class="ricc-export-long"> 长图模式（不自动拆分）</label>',
      '<label class="ricc-export-check"><input type="checkbox" class="ricc-export-controls"> 包含每条评论的「回复」按钮</label>',
      '<p class="ricc-export-hint">长图适合正文或评论较多的帖子；关闭长图后会按评论边界自动分页。回复框始终会导出。</p>',
      '<div class="ricc-export-status"></div>',
      '<div class="ricc-export-actions"><button type="button" class="ricc-export-cancel">取消</button><button type="button" class="ricc-export-do">开始导出</button></div>'
    ].join("");
    document.body.appendChild(exportDialog);
    var pad = exportDialog.querySelector(".ricc-export-pad");
    var size = exportDialog.querySelector(".ricc-export-size");
    var longMode = exportDialog.querySelector(".ricc-export-long");
    var controls = exportDialog.querySelector(".ricc-export-controls");
    var status = exportDialog.querySelector(".ricc-export-status");
    var doBtn = exportDialog.querySelector(".ricc-export-do");
    var sync = function () {
      size.disabled = !pad.checked;
      localStorage.setItem("ricc-export-pad", pad.checked ? "1" : "0");
      localStorage.setItem("ricc-export-pad-size", size.value);
      localStorage.setItem("ricc-export-long", longMode.checked ? "1" : "0");
      localStorage.setItem("ricc-export-controls", controls.checked ? "1" : "0");
    };
    pad.addEventListener("change", sync);
    size.addEventListener("change", sync);
    longMode.addEventListener("change", sync);
    controls.addEventListener("change", sync);
    exportDialog.querySelector(".ricc-export-close").addEventListener("click", closeExportDialog);
    exportDialog.querySelector(".ricc-export-cancel").addEventListener("click", closeExportDialog);
    doBtn.addEventListener("click", function () {
      doBtn.disabled = true;
      var options = {
        padding: pad.checked ? Number(size.value) : 0,
        longImage: longMode.checked,
        includeControls: controls.checked
      };
      exportDetail(options).then(function (count) {
        status.textContent = count > 1 ? "已导出 " + count + " 张" : "已导出 1 张";
        setTimeout(closeExportDialog, 1200);
      }).catch(function (err) {
        status.textContent = err.message || "导出失败";
      }).finally(function () {
        doBtn.disabled = false;
      });
    });
    return exportDialog;
  }

  function openExportDialog() {
    ensureExportDialog();
    hideReply();
    var pad = exportDialog.querySelector(".ricc-export-pad");
    var size = exportDialog.querySelector(".ricc-export-size");
    pad.checked = localStorage.getItem("ricc-export-pad") === "1";
    size.value = localStorage.getItem("ricc-export-pad-size") || "96";
    size.disabled = !pad.checked;
    exportDialog.querySelector(".ricc-export-long").checked = localStorage.getItem("ricc-export-long") !== "0";
    exportDialog.querySelector(".ricc-export-controls").checked = localStorage.getItem("ricc-export-controls") !== "0";
    exportDialog.querySelector(".ricc-export-status").textContent = "";
    exportDialog.hidden = false;
  }

  function closeExportDialog() {
    if (exportDialog) exportDialog.hidden = true;
  }

  function loadDomToImage() {
    if (window.domtoimage) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.src = "/studio/vendor/dom-to-image-more.min.js";
      script.onload = resolve;
      script.onerror = function () { reject(new Error("导出组件加载失败")); };
      document.head.appendChild(script);
    }).then(function () {
      if (!window.domtoimage) throw new Error("导出组件不可用");
    });
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var image = new Image();
      image.onload = function () { resolve(image); };
      image.onerror = function () { reject(new Error("图片生成失败")); };
      image.src = src;
    });
  }

  function downloadImage(dataUrl, filename) {
    var link = document.createElement("a");
    link.download = filename;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async function exportDetail(options) {
    var panel = detailPanel() && detailPanel().querySelector(".upNkSQ");
    if (!panel) throw new Error("找不到详情内容");
    var status = exportDialog && exportDialog.querySelector(".ricc-export-status");
    if (status) status.textContent = "正在生成…";
    await loadDomToImage();
    hideReply();
    var saved = [];
    var hidden = [];
    var exportStyle = null;
    var setStyle = function (el, prop, value) {
      if (!el) return;
      saved.push([el, prop, el.style[prop]]);
      el.style[prop] = value;
    };
    var hide = function (el) {
      hidden.push([el, el.style.display]);
      el.style.display = "none";
    };

    async function inlineSvgImages(root) {
      var nodes = Array.prototype.slice.call(root.querySelectorAll("image"));
      await Promise.all(nodes.map(async function (node) {
        var href = node.getAttribute("href") || node.getAttribute("xlink:href");
        if (!href || href.indexOf("data:") === 0) return;
        try {
          var response = await fetch(href);
          var blob = await response.blob();
          var data = await new Promise(function (resolve, reject) {
            var reader = new FileReader();
            reader.onload = function () { resolve(reader.result); };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          node.setAttribute("href", data);
          node.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", data);
        } catch (error) {}
      }));
    }

    // The dialog's frosted glass is not a CSS blur we can snapshot: the official
    // bundle paints a blurred copy of the page behind the dialog into a
    // <canvas>. Use that bitmap as the panel background so the export keeps the
    // 磨砂 texture instead of a flat average colour.
    function snapshotBackdrop(root) {
      var canvasEl = root.querySelector("canvas");
      if (!canvasEl || !canvasEl.width || !canvasEl.height) return null;
      var result = { url: null, color: null };
      try {
        result.url = canvasEl.toDataURL("image/png");
      } catch (error) {
        result.url = null;
      }
      try {
        var ctx = canvasEl.getContext("2d");
        if (ctx) {
          var cw = canvasEl.width;
          var ch = canvasEl.height;
          var data = ctx.getImageData(0, 0, cw, ch).data;
          var step = Math.max(1, Math.floor(Math.sqrt((cw * ch) / 4000)));
          var r = 0, g = 0, b = 0, n = 0;
          for (var y = 0; y < ch; y += step) {
            for (var x = 0; x < cw; x += step) {
              var i = (y * cw + x) * 4;
              if (data[i + 3] < 200) continue;
              r += data[i]; g += data[i + 1]; b += data[i + 2]; n += 1;
            }
          }
          if (n) result.color = "rgb(" + Math.round(r / n) + ", " + Math.round(g / n) + ", " + Math.round(b / n) + ")";
        }
      } catch (error) {
        result.color = null;
      }
      return result;
    }

    // Music cards scroll their title/description by animating a duplicated copy
    // sideways. A snapshot taken mid-animation bakes that offset in, so the copy
    // lands on top of the clipped original. `!important` is required here: a CSS
    // animation always beats an inline value.
    var frozenStyle = null;
    var frozenNodes = [];
    function freezeMarquee(root) {
      var targets = [];
      Array.prototype.forEach.call(root.querySelectorAll("*"), function (el) {
        var style = getComputedStyle(el);
        if (style.transform === "none") return;
        var clips = style.whiteSpace === "nowrap"
          || (el.parentElement && getComputedStyle(el.parentElement).overflow === "hidden");
        if (!clips) return;
        if (!/^matrix\(1, 0, 0, 1, -?[\d.]+, 0\)$/.test(style.transform)) return;
        targets.push(el);
      });
      if (!targets.length) return;
      frozenStyle = document.createElement("style");
      frozenStyle.textContent = ".ricc-exporting .ricc-export-frozen{transform:none!important}";
      document.head.appendChild(frozenStyle);
      targets.forEach(function (el) {
        el.classList.add("ricc-export-frozen");
        frozenNodes.push(el);
      });
    }
    function unfreezeMarquee() {
      frozenNodes.forEach(function (el) { el.classList.remove("ricc-export-frozen"); });
      frozenNodes = [];
      if (frozenStyle && frozenStyle.parentNode) frozenStyle.parentNode.removeChild(frozenStyle);
      frozenStyle = null;
    }

    try {
      panel.classList.add("ricc-exporting");
      // dom-to-image copies the *used* width of a flex item together with its
      // padding; under border-box the two-character 发送 label lands within a
      // fraction of a pixel of its content box and wraps onto a second line in
      // the clone. Keep button labels on one line while exporting.
      exportStyle = document.createElement("style");
      exportStyle.textContent = ".ricc-exporting .ricc-detail-top-send,"
        + ".ricc-exporting .ricc-detail-reply-send{white-space:nowrap}";
      document.head.appendChild(exportStyle);
      var body = panel.querySelector(".S780Vf");
      var left = panel.querySelector(".ShnXJJ");
      var right = panel.querySelector(".YTzd8Y");
      var scroller = panel.querySelector(".jQLmyF");
      var content = panel.querySelector(".PLmCDL");
      // The media sits in an absolutely positioned frame whose class differs per
      // kind (text cover / photo / music disc); find it by behaviour.
      var leftFrame = null;
      if (left) {
        leftFrame = Array.prototype.filter.call(left.children, function (child) {
          var style = getComputedStyle(child);
          var box = child.getBoundingClientRect();
          return style.position === "absolute" && box.height > 40 && box.width > 40;
        })[0] || null;
      }
      var backdrop = snapshotBackdrop(panel);
      setStyle(panel, "height", "auto");
      setStyle(panel, "maxHeight", "none");
      setStyle(panel, "overflow", "hidden");
      if (backdrop && backdrop.url) {
        // Keep the official blurred backdrop as a texture. The canvas is already
        // the result of the bundle's own Gaussian blur, so reusing it keeps the
        // 磨砂 look; stretch (not cover) so a taller dialog does not crop it.
        setStyle(panel, "backgroundColor", backdrop.color || "#e9e9e5");
        setStyle(panel, "backgroundImage", 'url("' + backdrop.url + '")');
        setStyle(panel, "backgroundSize", "100% 100%");
        setStyle(panel, "backgroundPosition", "center center");
        setStyle(panel, "backgroundRepeat", "no-repeat");
      } else {
        setStyle(panel, "background", (backdrop && backdrop.color) || "#e9e9e5");
      }
      // `.S780Vf` keeps its real translucent white so the two columns keep the
      // same lightness relationship as on screen.
      setStyle(body, "height", "auto");
      setStyle(body, "maxHeight", "none");
      setStyle(body, "overflow", "visible");
      setStyle(right, "height", "auto");
      setStyle(right, "maxHeight", "none");
      setStyle(right, "overflow", "visible");
      setStyle(scroller, "position", "static");
      setStyle(scroller, "height", "auto");
      setStyle(scroller, "maxHeight", "none");
      setStyle(scroller, "overflow", "hidden");
      // The scroller fades its last 10% with a mask; exported content must not.
      setStyle(scroller, "maskImage", "none");
      setStyle(scroller, "webkitMaskImage", "none");
      setStyle(content, "height", "auto");
      setStyle(content, "maxHeight", "none");
      setStyle(content, "overflow", "visible");
      // Let the media column follow the height the comments need. The cover frame
      // is inset-based, so it scales with the column: a tall thread makes the
      // media grow instead of leaving it tiny, a short one keeps it contained.
      if (left) setStyle(left, "alignSelf", "stretch");
      // Cap the media at 80% of the column so a long thread leaves breathing room
      // instead of pushing the cover edge to edge; the frame keeps it centred.
      if (left && leftFrame) {
        var mediaCap = Math.round(left.clientWidth * 0.8);
        Array.prototype.forEach.call(leftFrame.querySelectorAll("img, svg"), function (media) {
          setStyle(media, "maxWidth", mediaCap + "px");
          setStyle(media, "maxHeight", mediaCap + "px");
        });
      }
      // The reply box is part of the captured detail, exactly as it appears in
      // the channel, so only the per-comment controls stay optional.
      var hideSelectors = ".MYv8Sn, .CRW0wN, .FAqjj6, .ricc-detail-export-btn";
      if (options && options.includeControls === false) {
        hideSelectors += ", .ricc-detail-actions, .ricc-detail-top-error, .ricc-detail-top-preview";
      }
      panel.querySelectorAll(hideSelectors).forEach(hide);
      // The frosted canvas only holds a blurred snapshot of the page behind the
      // dialog; its average is already applied as the panel colour above.
      Array.prototype.forEach.call(panel.querySelectorAll("canvas"), hide);
      document.querySelectorAll(".CRW0wN, .FAqjj6").forEach(hide);
      await new Promise(function (resolve) { requestAnimationFrame(function () { requestAnimationFrame(resolve); }); });
      await new Promise(function (resolve) { requestAnimationFrame(resolve); });
      var width = Math.ceil(panel.getBoundingClientRect().width);
      var height = Math.ceil(panel.getBoundingClientRect().height);
      var panelTop = panel.getBoundingClientRect().top;
      var candidates = Array.prototype.map.call(panel.querySelectorAll(".ricc-detail-comment"), function (item) {
        return Math.round(item.getBoundingClientRect().top - panelTop);
      }).filter(function (n) { return n > 240 && n < height - 80; });
      await inlineSvgImages(panel);
      freezeMarquee(panel);
      await new Promise(function (resolve) { requestAnimationFrame(function () { requestAnimationFrame(resolve); }); });
      var png = await window.domtoimage.toPng(panel, {
        width: width * 2,
        height: height * 2,
        style: { transform: "scale(2)", transformOrigin: "top left" },
        // Transparent outside the dialog's own border radius; the panel itself
        // already carries the sampled backdrop colour.
        bgcolor: null
      });
      var image = await loadImage(png);
      var maxPage = options && options.longImage ? Math.max(1600, height) : 1600;
      if (maxPage * 2 > 30000) maxPage = 1600;
      var pageCount = Math.max(1, Math.ceil(height / maxPage));
      var targetHeight = height / pageCount;
      var breaks = [];
      var start = 0;
      for (var pIndex = 1; pIndex < pageCount; pIndex += 1) {
        var target = targetHeight * pIndex;
        var low = start + 240;
        var high = Math.min(start + maxPage, height - 120);
        var best = 0;
        var bestDistance = Infinity;
        candidates.forEach(function (c) {
          if (c < low || c > high) return;
          var distance = Math.abs(c - target);
          if (distance < bestDistance) {
            bestDistance = distance;
            best = c;
          }
        });
        var end = best || Math.min(Math.round(target), high);
        if (end <= start + 200) end = Math.min(start + maxPage, height);
        breaks.push([start, end]);
        start = end;
      }
      if (breaks.length && height - start < 220) {
        start = breaks.pop()[0];
      }
      breaks.push([start, height]);
      var count = breaks.length;
      var background = await new Promise(function (resolve) {
        var bg = new Image();
        bg.onload = function () { resolve(bg); };
        bg.onerror = function () { resolve(null); };
        bg.src = "/studio/channel-bg.png";
      });
      var post = postFor(activeId);
      var radius = parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 24;
      function clipRounded(context, x, y, w, h, r) {
        var rr = Math.max(0, Math.min(r, w / 2, h / 2));
        context.beginPath();
        context.moveTo(x + rr, y);
        context.lineTo(x + w - rr, y);
        context.quadraticCurveTo(x + w, y, x + w, y + rr);
        context.lineTo(x + w, y + h - rr);
        context.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        context.lineTo(x + rr, y + h);
        context.quadraticCurveTo(x, y + h, x, y + h - rr);
        context.lineTo(x, y + rr);
        context.quadraticCurveTo(x, y, x + rr, y);
        context.closePath();
      }
      var baseName = "RICC_detail_" + ((post && post.author && post.author.name) || "post").replace(/[\\/:*?"<>|]/g, "_") + "_" + activeId;
      for (var i = 0; i < breaks.length; i += 1) {
        var from = breaks[i][0];
        var to = breaks[i][1];
        var cropHeight = (to - from) * 2;
        var pad = Math.round(options.padding || 0) * 2;
        var canvas = document.createElement("canvas");
        canvas.width = width * 2 + pad * 2;
        canvas.height = cropHeight + pad * 2;
        var context = canvas.getContext("2d");
        if (pad) {
          if (background) {
            var bgScale = Math.max(canvas.width / background.width, canvas.height / background.height);
            var bgW = background.width * bgScale;
            var bgH = background.height * bgScale;
            context.drawImage(background, (canvas.width - bgW) / 2, (canvas.height - bgH) / 2, bgW, bgH);
          } else {
            context.fillStyle = "#e9e9e5";
            context.fillRect(0, 0, canvas.width, canvas.height);
          }
        }
        context.save();
        clipRounded(context, pad, pad, width * 2, cropHeight, radius * 2);
        context.clip();
        context.drawImage(image, 0, from * 2, width * 2, cropHeight, pad, pad, width * 2, cropHeight);
        context.restore();
        downloadImage(canvas.toDataURL("image/png"), baseName + "_" + (i + 1) + ".png");
        if (status) status.textContent = "正在生成 " + (i + 1) + "/" + count + " 张…";
        await new Promise(function (resolve) { setTimeout(resolve, 300); });
      }
      return count;
    } finally {
      panel.classList.remove("ricc-exporting");
      if (exportStyle && exportStyle.parentNode) exportStyle.parentNode.removeChild(exportStyle);
      unfreezeMarquee();
      hidden.forEach(function (entry) { entry[0].style.display = entry[1]; });
      saved.forEach(function (entry) { entry[0].style[entry[1]] = entry[2]; });
    }
  }

  function decorateMusicCover() {
    var panel = detailPanel();
    var post = postFor(activeId);
    var music = post && post.type === "music" ? (post.assets || []).find(function (a) { return a.type === "music"; }) : null;
    var cover = music && music.coverUrl;
    if (panel) panel.classList.toggle("ricc-detail-has-cover", !!cover);
    var disc = document.querySelector(".MIoHjF");
    if (!disc) return;
    var existing = disc.querySelector(".ricc-detail-cover-overlay");
    if (!cover) {
      if (existing) existing.remove();
      return;
    }
    if (existing && existing.getAttribute("src") === cover) return;
    if (existing) existing.remove();
    var img = document.createElement("img");
    img.className = "ricc-detail-cover-overlay";
    img.src = cover;
    img.alt = "";
    disc.appendChild(img);
  }


  var coverSpinTimer = null;

  function stopCoverSpin() {
    var disc = document.querySelector(".MIoHjF");
    if (disc) disc.classList.remove("ricc-cover-spinning");
    if (coverSpinTimer) {
      clearTimeout(coverSpinTimer);
      coverSpinTimer = null;
    }
  }

  function toggleCoverSpin() {
    var disc = document.querySelector(".MIoHjF");
    if (!disc) return;
    if (disc.classList.contains("ricc-cover-spinning")) {
      stopCoverSpin();
      return;
    }
    disc.classList.add("ricc-cover-spinning");
    var post = postFor(activeId);
    var music = post && (post.assets || []).find(function (asset) { return asset.type === "music"; });
    var duration = music && Number(music.durationSec) ? Number(music.durationSec) : 86;
    coverSpinTimer = setTimeout(stopCoverSpin, duration * 1000);
  }

  function ensureDetail() {
    var content = detailContent();
    if (!content) {
      hideReply();
      stopCoverSpin();
      return;
    }
    if (!activeId) activeId = guessActiveId();
    if (!activeId) return;
    var block = content.querySelector(":scope > .ricc-detail-comments");
    if (!block) {
      block = document.createElement("section");
      block.className = "ricc-detail-comments";
      block.dataset.postId = "";
      content.appendChild(block);
    }
    if (block.dataset.postId !== String(activeId)) {
      stopCoverSpin();
      block.dataset.postId = String(activeId);
      block.innerHTML = detailMarkup();
      bindDetail(block);
      hideReply();
      block.dataset.signature = "";
    }
    updateDetailList(block, false);
    setComposerAvatar(block);
    decorateMusicCover();
  }

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && exportDialog && !exportDialog.hidden) {
      event.preventDefault();
      event.stopPropagation();
      closeExportDialog();
      return;
    }
    if (event.key === "Escape" && replyPop && !replyPop.hidden) {
      event.preventDefault();
      event.stopPropagation();
      hideReply();
    }
  }, true);

  document.addEventListener("click", function (event) {
    if (event.target.closest(".pjETU7") && document.querySelector(".MIoHjF")) {
      toggleCoverSpin();
    }
    var commentButton = event.target.closest(".ricc-comment-btn");
    if (commentButton) {
      event.preventDefault();
      event.stopPropagation();
      var card = commentButton.closest("[data-item-id]");
      if (!card) return;
      activeId = card.getAttribute("data-item-id");
      var trigger = card.querySelector("button.fTW7ae");
      if (trigger) trigger.click();
      setTimeout(ensureDetail, 300);
      setTimeout(ensureDetail, 800);
      return;
    }
    var card = event.target.closest("[data-item-id]");
    if (card) {
      activeId = card.getAttribute("data-item-id");
      setTimeout(ensureDetail, 300);
      setTimeout(ensureDetail, 800);
    }
  }, true);

  function start() {
    loadState().then(function () {
      decorateFeed();
      ensureDetail();
      syncDetailScrollbar();
    }).catch(function () {});
    if (window.MutationObserver) {
      var scheduled = 0;
      new MutationObserver(function () {
        if (scheduled) return;
        scheduled = requestAnimationFrame(function () {
          scheduled = 0;
          if (data) {
            decorateFeed();
            ensureDetail();
          }
        });
      }).observe(document.body, { childList: true, subtree: true });
    }
    window.addEventListener("resize", function () {
      requestAnimationFrame(function () {
        if (data) {
          decorateFeed();
          ensureDetail();
        }
      });
    });
  }


  window.__riccExportDetail = async function (id, options) {
    var card = document.querySelector('[data-item-id="' + id + '"]');
    if (!card) {
      var scroller = document.querySelector(".HNj0nO");
      if (scroller) {
        for (var i = 0; i < 30 && !card; i += 1) {
          scroller.scrollTop += Math.max(280, scroller.clientHeight * 0.7);
          await new Promise(function (resolve) { setTimeout(resolve, 150); });
          card = document.querySelector('[data-item-id="' + id + '"]');
        }
      }
    }
    if (!card) throw new Error("预览里找不到这条动态");
    activeId = String(id);
    var trigger = card.querySelector("button.fTW7ae");
    if (trigger) trigger.click();
    for (var wait = 0; wait < 40; wait += 1) {
      if (document.querySelector(".upNkSQ") && detailContent()) break;
      await new Promise(function (resolve) { setTimeout(resolve, 100); });
    }
    await new Promise(function (resolve) { setTimeout(resolve, 500); });
    var count = await exportDetail(options || {});
    var close = document.querySelector(".PV4DGA .CJRFU8");
    if (close) close.click();
    return count;
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
