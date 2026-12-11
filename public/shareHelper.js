(function initMMUNShareHelper() {
  if (window.MMUNShare) return;

  function _slugify(val, maxLen) {
    const limit = typeof maxLen === "number" ? maxLen : 48;
    return String(val || "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, limit)
      .replace(/-+$/g, "");
  }

  function _formatArenaDateSlug(dateVal) {
    if (!dateVal) return "upcoming";
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) {
      return _slugify(String(dateVal), 24) || "upcoming";
    }
    const months = [
      "jan", "feb", "mar", "apr", "may", "jun",
      "jul", "aug", "sep", "oct", "nov", "dec",
    ];
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${months[d.getMonth()] || "mon"}-${day}`;
  }

  function _buildLocalFallback({ type, id, title, date, text }) {
    const t = String(type || "").trim().toLowerCase();
    const cleanId = encodeURIComponent(String(id || "").trim());
    const origin = window.location.origin || "";
    let path = "";

    if (t === "user") {
      path = `/modern/${cleanId}`;
    } else if (t === "arena") {
      path = `/modern/arena/${cleanId}/${_formatArenaDateSlug(date)}`;
    } else if (t === "post") {
      const slug = _slugify(title || "campus-post", 42) || "campus-post";
      path = `/modern/post/${cleanId}/${slug}`;
    } else if (t === "job") {
      const slug = _slugify(title || "opportunity", 48) || "opportunity";
      path = `/modern/job/${cleanId}/${slug}`;
    } else if (t === "mabs") {
      const slug = _slugify(title || "listing", 48) || "listing";
      path = `/modern/mabs/${cleanId}/${slug}`;
    } else if (t === "group") {
      const slug = _slugify(title || "group", 48) || "group";
      path = `/modern/group/${cleanId}/${slug}`;
    } else if (t === "tmt") {
      const slug = _slugify(title || "trip", 44) || "trip";
      path = `/modern/tmt/${cleanId}/${slug}`;
    } else if (t === "file") {
      const slug = _slugify(title || "study-notes", 56) || "study-notes";
      path = `/modern/file/${cleanId}/${slug}`;
    } else {
      path = "/home";
    }

    return {
      path,
      url: `${origin}${path}`,
      title: title || "Check this out on MMUN!",
      text: text || "Tap to open on MMUN",
    };
  }

  function _showToast(msg, tone) {
    const existing = document.getElementById("mmun-share-toast");
    if (existing) existing.remove();
    const el = document.createElement("div");
    el.id = "mmun-share-toast";
    el.textContent = msg;
    const bg = tone === "error" ? "#dc2626" : "#059669";
    el.style.cssText =
      "position:fixed;bottom:26px;left:50%;transform:translateX(-50%);z-index:2147483001;" +
      "max-width:90vw;text-align:center;padding:11px 18px;border-radius:12px;color:#fff;" +
      "font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-weight:700;font-size:13px;" +
      `pointer-events:none;background:${bg};box-shadow:0 10px 28px rgba(0,0,0,0.4);`;
    document.body.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, 2800);
  }

  async function _copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fallback below
      }
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:-9999px;opacity:0;";
      document.body.appendChild(ta);
      ta.select();
      const copied = document.execCommand("copy");
      ta.remove();
      return copied;
    } catch {
      return false;
    }
  }

  async function getShareLink(params = {}) {
    const { type, id, title = "", date = "", text = "" } = params;
    const fallback = _buildLocalFallback({ type, id, title, date, text });
    if (!id || !/^[a-fA-F0-9]{24}$/.test(String(id)) && String(type) !== "user") {
      return fallback;
    }
    try {
      const res = await fetch("/share/link", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, id, title, date }),
      });
      if (!res.ok) return fallback;
      const data = await res.json();
      if (data && data.success && data.url) {
        return {
          path: data.path || fallback.path,
          url: data.url,
          title: data.title || fallback.title,
          text: data.text || fallback.text,
        };
      }
      return fallback;
    } catch {
      return fallback;
    }
  }

  async function shareItem(params = {}) {
    const { triggerEl, onDone } = params;
    if (triggerEl) triggerEl.disabled = true;

    try {
      const linkInfo = await getShareLink(params);
      const { url, title, text } = linkInfo;

      if (window.AndroidInterface && typeof window.AndroidInterface.shareContent === "function") {
        window.AndroidInterface.shareContent(title, url);
        if (typeof onDone === "function") onDone(linkInfo, "android");
        return linkInfo;
      }

      if (navigator.share) {
        try {
          await navigator.share({ title, text, url });
          if (typeof onDone === "function") onDone(linkInfo, "webshare");
          return linkInfo;
        } catch (err) {
          if (err && err.name === "AbortError") {
            return linkInfo;
          }
        }
      }

      const copied = await _copyText(url);
      if (copied) {
        _showToast(`Link copied: ${linkInfo.path}`, "success");
      } else {
        _showToast(url, "success");
      }
      if (typeof onDone === "function") onDone(linkInfo, "clipboard");
      return linkInfo;
    } catch {
      _showToast("Could not share link right now.", "error");
      return null;
    } finally {
      if (triggerEl) triggerEl.disabled = false;
    }
  }

  window.MMUNShare = {
    getShareLink,
    shareItem,
    formatArenaDateSlug: _formatArenaDateSlug,
  };
})();
