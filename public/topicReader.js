(function () {
  const root = document.getElementById("topicReaderApp");
  if (!root) return;

  const topicId = root.dataset.topicId || "";
  const topicUrl = root.dataset.topicUrl || window.location.href;
  const topicTitle = root.dataset.topicTitle || "Campus Topic";
  const viewerUsername = (root.dataset.viewer || "").trim();

  const modalBackdrop = document.getElementById("contribModalBackdrop");
  const contribForm = document.getElementById("contribForm");
  const contribLineSelect = document.getElementById("contribLineSelect");
  const contribBodyInput = document.getElementById("contribBodyInput");
  const contribImageInput = document.getElementById("contribImageInput");
  const contribPreview = document.getElementById("contribImagePreview");
  const contribSubmitBtn = document.getElementById("contribSubmitBtn");
  const contribList = document.getElementById("contribList");
  const contribCountEl = document.getElementById("contribCountLabel");
  const toastEl = document.getElementById("trToast");

  function showToast(msg, isError = false) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.toggle("is-error", Boolean(isError));
    toastEl.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => toastEl.classList.add("hidden"), 3000);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function openContribModal(lineNum = "") {
    if (!viewerUsername) {
      showToast("Please log in to add your view to this topic.", true);
      setTimeout(() => {
        window.location.href = "/login";
      }, 900);
      return;
    }
    if (!modalBackdrop) return;
    if (contribLineSelect) {
      contribLineSelect.value = lineNum ? String(lineNum) : "";
    }
    modalBackdrop.classList.remove("hidden");
    setTimeout(() => contribBodyInput?.focus(), 40);
  }

  function closeContribModal() {
    if (!modalBackdrop) return;
    modalBackdrop.classList.add("hidden");
  }

  document.querySelectorAll("[data-open-contrib]").forEach((btn) => {
    btn.addEventListener("click", () => {
      openContribModal(btn.dataset.lineNumber || "");
    });
  });

  document.querySelectorAll("[data-close-contrib]").forEach((btn) => {
    btn.addEventListener("click", closeContribModal);
  });

  modalBackdrop?.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) closeContribModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeContribModal();
  });

  // Jump-to-line highlight
  document.addEventListener("click", (e) => {
    const pill = e.target.closest("[data-jump-line]");
    if (!pill) return;
    const line = pill.dataset.jumpLine;
    const target = document.getElementById(`line-${line}`);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    document.querySelectorAll(".tr-line-row.is-highlighted").forEach((el) => {
      el.classList.remove("is-highlighted");
    });
    target.classList.add("is-highlighted");
    setTimeout(() => target.classList.remove("is-highlighted"), 2600);
  });

  // Preview image attachment
  contribImageInput?.addEventListener("change", () => {
    const file = contribImageInput.files?.[0];
    if (!file) {
      contribPreview?.classList.add("hidden");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (contribPreview) {
        contribPreview.src = String(reader.result || "");
        contribPreview.classList.remove("hidden");
      }
    };
    reader.readAsDataURL(file);
  });

  // Submit contribution
  contribForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = String(contribBodyInput?.value || "").trim();
    if (body.length < 2) {
      showToast("Write your thought or perspective first.", true);
      return;
    }
    const fd = new FormData();
    fd.append("body", body);
    if (contribLineSelect?.value) fd.append("refLineNumber", contribLineSelect.value);
    if (contribImageInput?.files?.[0]) fd.append("image", contribImageInput.files[0]);

    if (contribSubmitBtn) {
      contribSubmitBtn.disabled = true;
      contribSubmitBtn.textContent = "Posting...";
    }
    try {
      const res = await fetch(`/api/topics/${encodeURIComponent(topicId)}/contribute`, {
        method: "POST",
        credentials: "same-origin",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not add your view.");
      }

      const c = data.contribution;
      if (contribCountEl) {
        contribCountEl.textContent = String(data.contributionsCount ?? "");
      }

      const emptyEl = contribList?.querySelector(".tr-empty");
      if (emptyEl) emptyEl.remove();

      const cardHtml = `
        <article class="tr-contrib-card" data-contrib-id="${escapeHtml(c._id)}">
          <div class="tr-contrib-head">
            <div class="tr-contrib-author">
              <img src="${escapeHtml(c.authorAvatar || "/mediafiles/defaultProfile.png")}" alt="${escapeHtml(c.authorUsername)}" />
              <span>@${escapeHtml(c.authorUsername)}</span>
              ${
                c.refLineNumber
                  ? `<button type="button" class="tr-contrib-line-pill" data-jump-line="${escapeHtml(c.refLineNumber)}">Line ${escapeHtml(String(c.refLineNumber).padStart(2, "0"))}</button>`
                  : `<span class="tr-contrib-line-pill">General</span>`
              }
            </div>
            <button type="button" class="tr-contrib-del" data-del-contrib="${escapeHtml(c._id)}">Remove</button>
          </div>
          <p class="tr-contrib-body">${escapeHtml(c.body)}</p>
          ${c.imageUrl ? `<img class="tr-contrib-img" src="${escapeHtml(c.imageUrl)}" alt="Contribution image" loading="lazy" />` : ""}
        </article>
      `;
      contribList?.insertAdjacentHTML("afterbegin", cardHtml);

      if (c.refLineNumber) {
        const lineRow = document.getElementById(`line-${c.refLineNumber}`);
        const contentCol = lineRow?.querySelector(".tr-line-content");
        if (contentCol) {
          let box = contentCol.querySelector(".tr-inline-contribs");
          if (!box) {
            box = document.createElement("div");
            box.className = "tr-inline-contribs";
            box.innerHTML = `<div class="tr-inline-badge"><span class="material-symbols-outlined" style="font-size:14px;">forum</span> Added on line ${escapeHtml(String(c.refLineNumber).padStart(2, "0"))}</div>`;
            contentCol.appendChild(box);
          }
          box.insertAdjacentHTML(
            "beforeend",
            `<div class="tr-contrib-card" data-contrib-id="${escapeHtml(c._id)}">
              <div class="tr-contrib-head">
                <div class="tr-contrib-author">
                  <img src="${escapeHtml(c.authorAvatar || "/mediafiles/defaultProfile.png")}" alt="${escapeHtml(c.authorUsername)}" />
                  <span>@${escapeHtml(c.authorUsername)}</span>
                </div>
              </div>
              <p class="tr-contrib-body">${escapeHtml(c.body)}</p>
              ${c.imageUrl ? `<img class="tr-contrib-img" src="${escapeHtml(c.imageUrl)}" alt="Contribution image" loading="lazy" />` : ""}
            </div>`,
          );
        }
      }

      contribForm.reset();
      contribPreview?.classList.add("hidden");
      closeContribModal();
      showToast("Your view has been added to this topic!");
    } catch (err) {
      showToast(err.message || "Failed to submit.", true);
    } finally {
      if (contribSubmitBtn) {
        contribSubmitBtn.disabled = false;
        contribSubmitBtn.textContent = "Add to Topic";
      }
    }
  });

  // Delete contribution
  document.addEventListener("click", async (e) => {
    const delBtn = e.target.closest("[data-del-contrib]");
    if (!delBtn) return;
    const contribId = delBtn.dataset.delContrib;
    if (!contribId) return;
    if (delBtn.dataset.armed !== "1") {
      delBtn.dataset.armed = "1";
      delBtn.textContent = "Confirm?";
      setTimeout(() => {
        if (delBtn.isConnected) {
          delBtn.dataset.armed = "";
          delBtn.textContent = "Remove";
        }
      }, 3000);
      return;
    }
    try {
      const res = await fetch(
        `/api/topics/${encodeURIComponent(topicId)}/contributions/${encodeURIComponent(contribId)}`,
        { method: "DELETE", credentials: "same-origin" },
      );
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Could not remove.");
      document.querySelectorAll(`[data-contrib-id="${CSS.escape(contribId)}"]`).forEach((el) => {
        el.remove();
      });
      if (contribCountEl) contribCountEl.textContent = String(data.contributionsCount ?? 0);
      showToast("Contribution removed");
    } catch (err) {
      showToast(err.message || "Remove failed", true);
    }
  });

  // Like button
  const likeBtn = document.getElementById("topicLikeBtn");
  likeBtn?.addEventListener("click", async () => {
    if (!viewerUsername) {
      showToast("Log in to appreciate this topic.", true);
      return;
    }
    try {
      const res = await fetch(`/api/topics/${encodeURIComponent(topicId)}/like`, {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed");
      likeBtn.classList.toggle("is-liked", Boolean(data.liked));
      const cnt = likeBtn.querySelector(".tr-like-count");
      if (cnt) cnt.textContent = String(data.likesCount ?? 0);
    } catch (err) {
      showToast(err.message || "Could not update like.", true);
    }
  });

  // Share button
  document.getElementById("topicShareBtn")?.addEventListener("click", async () => {
    if (window.AndroidInterface && typeof window.AndroidInterface.shareContent === "function") {
      try {
        window.AndroidInterface.shareContent(topicTitle, topicUrl);
        return;
      } catch {}
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: topicTitle, text: topicTitle, url: topicUrl });
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(topicUrl);
      showToast("Topic link copied to clipboard");
    } catch {
      showToast(topicUrl);
    }
  });

  // Owner delete topic
  const delTopicBtn = document.getElementById("topicDeleteBtn");
  delTopicBtn?.addEventListener("click", async () => {
    if (delTopicBtn.dataset.armed !== "1") {
      delTopicBtn.dataset.armed = "1";
      delTopicBtn.querySelector("span:last-child").textContent = "Tap again to delete";
      setTimeout(() => {
        if (delTopicBtn.isConnected) {
          delTopicBtn.dataset.armed = "";
          delTopicBtn.querySelector("span:last-child").textContent = "Delete";
        }
      }, 3200);
      return;
    }
    try {
      const res = await fetch(`/api/topics/${encodeURIComponent(topicId)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Delete failed");
      showToast("Topic deleted");
      setTimeout(() => {
        window.location.href = "/userProfile";
      }, 650);
    } catch (err) {
      showToast(err.message || "Could not delete topic", true);
    }
  });
})();
