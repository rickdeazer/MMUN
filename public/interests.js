let container1 = document.getElementById("CONTACTS-BODY2");
let container2 = document.getElementById("CONTACTS-BODY1");
const sentBtn = document.getElementById("sentBtn");
const receivedBtn = document.getElementById("receivedBtn");
const interestsLayout = document.getElementById("interestsLayout");
const detailsBody = document.getElementById("interestDetailsBody");
const closeDetailsMobileBtn = document.getElementById("closeDetailsMobileBtn");
const lightbox = document.getElementById("interestLightbox");
const lightboxImg = document.getElementById("interestLightboxImg");
const lightboxClose = document.getElementById("interestLightboxClose");
const searchInput = document.getElementById("interestsSearchInput");
const searchClearBtn = document.getElementById("interestsSearchClear");

let mainUser = null;
try {
  mainUser = JSON.parse(localStorage.getItem("mainUser"));
} catch (_) {
  mainUser = null;
}
const userName = (
  document.querySelector("#HEADER-USERNAME>h3")?.textContent ||
  document.querySelector("[data-current-user]")?.dataset?.currentUser ||
  ""
).trim();
let page = typeof io === "function" ? io() : null;
if (page) window.__mmunSharedSocket = page;

sentBtn.addEventListener("click", () => {
  container1.classList.remove("HIDE-BODY");
  container2.classList.add("HIDE-BODY");
  sentBtn.classList.add("sentBtnSelected");
  receivedBtn.classList.remove("receivedBtnSelected");
});

receivedBtn.addEventListener("click", () => {
  container1.classList.add("HIDE-BODY");
  container2.classList.remove("HIDE-BODY");
  receivedBtn.classList.add("receivedBtnSelected");
  sentBtn.classList.remove("sentBtnSelected");
});

if (closeDetailsMobileBtn) {
  closeDetailsMobileBtn.addEventListener("click", () => {
    interestsLayout?.classList.remove("mobile-details-open");
  });
}

function closeLightbox() {
  if (!lightbox || !lightboxImg) return;
  lightbox.classList.add("HIDE-BODY");
  lightboxImg.src = "";
}

if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
if (lightbox) {
  lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox) closeLightbox();
  });
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && lightbox && !lightbox.classList.contains("HIDE-BODY")) {
    closeLightbox();
  }
});

let received = [];
let sent = [];
let selectedContact = null; // { direction: 'received' | 'sent', username: string }
let searchQuery = "";

function matchesSearch(item) {
  if (!searchQuery) return true;
  const hay = [
    item?.username,
    item?.course,
    item?.year,
    formatYear(item?.year),
    item?.institution,
    item?.university,
    item?.slogan,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return hay.includes(searchQuery);
}

if (searchInput) {
  searchInput.addEventListener("input", () => {
    searchQuery = String(searchInput.value || "").trim().toLowerCase();
    if (searchClearBtn) {
      searchClearBtn.classList.toggle("HIDE-BODY", !searchQuery);
    }
    renderSent(sent);
    renderReceived(received);
  });
}
if (searchClearBtn) {
  searchClearBtn.addEventListener("click", () => {
    if (searchInput) {
      searchInput.value = "";
      searchInput.focus();
    }
    searchQuery = "";
    searchClearBtn.classList.add("HIDE-BODY");
    renderSent(sent);
    renderReceived(received);
  });
}

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeUrl(raw, fallback) {
  const str = String(raw || "").trim();
  if (!str) return fallback;
  if (str.startsWith("/") && !str.startsWith("//")) return str;
  try {
    const parsed = new URL(str, window.location.origin);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
  } catch (_) {
    // ignore invalid URL
  }
  return fallback;
}

function formatYear(yearRaw) {
  const raw = String(yearRaw || "").trim();
  if (!raw) return "";
  const map = {
    "1": "1st Year",
    "2": "2nd Year",
    "3": "3rd Year",
    "4": "4th Year",
    "5": "5th Year",
    "6": "6th Year"
  };
  return map[raw] || raw;
}

function formatNameAndYear(user) {
  const yr = formatYear(user.year);
  return yr ? `${user.username}, ${yr}` : String(user.username || "");
}

function formatStatusInfo(statusRaw) {
  const key = String(statusRaw || "pending").toLowerCase();
  if (key === "interested") return { label: "Interested", cls: "Interested", key };
  if (key === "declined") return { label: "Declined", cls: "notInterested", key };
  return { label: "Pending", cls: "Pending", key: "pending" };
}

function getUserMediaArray(user) {
  const seen = new Set();
  const media = [];
  const add = (candidate) => {
    const url = safeUrl(candidate, "");
    if (url && !seen.has(url)) {
      seen.add(url);
      media.push(url);
    }
  };
  if (Array.isArray(user.media)) user.media.forEach(add);
  if (Array.isArray(user.photos)) user.photos.forEach(add);
  if (Array.isArray(user.profileImages)) user.profileImages.forEach(add);
  if (typeof user.gallaryLinks === "string" && user.gallaryLinks.trim()) {
    user.gallaryLinks.split(",").forEach(add);
  }
  return media;
}

function openInterestUserProfile(targetUsername) {
  const target = String(targetUsername || "").trim();
  if (!target) return;
  if (typeof window.openMMUNProfile === "function") {
    window.openMMUNProfile(target);
    return;
  }
  const form = document.createElement("form");
  form.method = "POST";
  form.action = "/user";
  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "username";
  input.value = target;
  form.appendChild(input);
  document.body.appendChild(form);
  form.submit();
  document.body.removeChild(form);
}

async function handleAccept(u, btnEl) {
  if (btnEl) btnEl.disabled = true;
  try {
    const res = await fetch("/interests/accept", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from: u.username, to: mainUser })
    });
    const result = await res.json();
    if (result.status) {
      u.status = "interested";
      if (page) {
        page.emit("message", {
          from: mainUser || userName.trim(),
          to: u.username,
          text: `Hey ${u.username} 👋, I'm also interested in you, lets now chat.`
        });
      }
      renderReceived(received);
      renderDetailsPane();
    }
  } catch (err) {
    console.error("Accept failed:", err);
  } finally {
    if (btnEl) btnEl.disabled = false;
  }
}

async function handleDecline(u, btnEl) {
  if (btnEl) btnEl.disabled = true;
  try {
    const res = await fetch("/interests/decline", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from: u.username, to: mainUser })
    });
    const result = await res.json();
    if (result.status) {
      u.status = "declined";
      renderReceived(received);
      renderDetailsPane();
    }
  } catch (err) {
    console.error("Decline failed:", err);
  } finally {
    if (btnEl) btnEl.disabled = false;
  }
}

function findSelectedEntry() {
  if (!selectedContact) return null;
  const list = selectedContact.direction === "sent" ? sent : received;
  const user = Array.isArray(list)
    ? list.find((item) => item.username === selectedContact.username)
    : null;
  return user ? { direction: selectedContact.direction, user } : null;
}

function selectContact(direction, username, openMobile) {
  selectedContact = { direction, username };
  renderSent(sent);
  renderReceived(received);
  renderDetailsPane();
  if (openMobile && window.innerWidth < 900) {
    interestsLayout?.classList.add("mobile-details-open");
  }
}

function renderDetailsPane() {
  if (!detailsBody) return;
  const found = findSelectedEntry();

  if (!found) {
    detailsBody.innerHTML = `
      <div class="details-empty">
        <span class="material-symbols-outlined details-empty-icon mmun-svg-icon" aria-hidden="true" style="--mmun-icon:url(/Assets/navbutton-svgs/search.svg)" data-icon="person_search"></span>
        <h3>Select a contact</h3>
        <p>Click any person in Received or Sent to view their year, course, institution, about me, about you, status, options, and photos.</p>
      </div>
    `;
    return;
  }

  const { direction, user } = found;
  const avatarUrl = safeUrl(user.profileLink, "/Assets/media/africanGirl.jpg");
  const statusInfo = formatStatusInfo(user.status);
  const directionTag = direction === "received" ? "Received Interest" : "Sent Interest";
  const courseText = String(user.course || "").trim() || "Not specified";
  const institutionText = String(user.institution || user.university || user.Institution || "Moi University").trim();
  const aboutMeText = String(user.aboutMe || "").trim();
  const aboutYouText = String(user.aboutYou || "").trim();
  const sloganText = String(user.slogan || "").trim();
  const media = getUserMediaArray(user);

  let optionsHtml = "";
  if (direction === "received" && statusInfo.key === "pending") {
    optionsHtml += `
      <button type="button" class="details-opt-btn details-opt-accept" id="detailAcceptBtn">Interested</button>
      <button type="button" class="details-opt-btn details-opt-decline" id="detailDeclineBtn">Ignore</button>
    `;
  } else if (statusInfo.key === "interested") {
    optionsHtml += `
      <button type="button" class="details-opt-btn details-opt-chat" id="detailChatBtn">Open Chat</button>
    `;
  }
  optionsHtml += `
    <button type="button" class="details-opt-btn details-opt-profile" id="detailProfileBtn">View Profile</button>
  `;

  const mediaHtml = media.length
    ? `<div class="details-gallery" aria-label="User photos gallery">
        ${media
          .map(
            (src, i) => `
              <button type="button" class="details-gallery-item" data-src="${esc(src)}" aria-label="View photo ${i + 1}">
                <img src="${esc(src)}" alt="${esc(user.username)} photo ${i + 1}" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='/Assets/media/defaultProfile.png';" />
              </button>
            `
          )
          .join("")}
      </div>`
    : `<p class="details-media-empty">No profile photos added yet.</p>`;

  detailsBody.innerHTML = `
    <div class="details-hero-card">
      <img
        class="details-avatar"
        src="${esc(avatarUrl)}"
        alt="${esc(user.username)}"
        referrerpolicy="no-referrer"
        onerror="this.onerror=null;this.src='/Assets/media/africanGirl.jpg';"
      />
      <div class="details-hero-info">
        <span class="details-direction-tag">${esc(directionTag)}</span>
        <h2 class="details-name-year">${esc(formatNameAndYear(user))}</h2>
      </div>
    </div>

    <div class="details-feature-block">
      <span class="details-feature-label">Course</span>
      <span class="details-feature-value">${esc(courseText)}</span>
    </div>

    <div class="details-feature-block">
      <span class="details-feature-label">Institution</span>
      <span class="details-feature-value">${esc(institutionText)}</span>
    </div>

    <div class="details-feature-block details-feature-status">
      <span class="details-feature-label">Status</span>
      <span class="details-status-value ${esc(statusInfo.cls)}">
        <span class="details-status-dot" aria-hidden="true"></span>
        <span>${esc(statusInfo.label)}</span>
      </span>
    </div>

    ${sloganText ? `<p class="details-bio-block">${esc(sloganText)}</p>` : ""}

    <div class="details-feature-block">
      <span class="details-feature-label">About Me</span>
      <span class="details-feature-value">${esc(aboutMeText || "Not provided yet.")}</span>
    </div>

    <div class="details-feature-block">
      <span class="details-feature-label">About You</span>
      <span class="details-feature-value">${esc(aboutYouText || "Not provided yet.")}</span>
    </div>

    <div class="details-options-block">
      ${optionsHtml}
    </div>

    <section class="details-media-tray" aria-label="Profile images">
      <div class="details-media-top">
        <h4>Media</h4>
        <span class="details-media-count">${media.length} ${media.length === 1 ? "photo" : "photos"}${media.length > 1 ? " · Swipe" : ""}</span>
      </div>
      ${mediaHtml}
    </section>
  `;

  const acceptBtn = document.getElementById("detailAcceptBtn");
  const declineBtn = document.getElementById("detailDeclineBtn");
  const chatBtn = document.getElementById("detailChatBtn");
  const profileBtn = document.getElementById("detailProfileBtn");

  if (acceptBtn) acceptBtn.addEventListener("click", () => handleAccept(user, acceptBtn));
  if (declineBtn) declineBtn.addEventListener("click", () => handleDecline(user, declineBtn));
  if (chatBtn && statusInfo.key === "interested") {
    chatBtn.addEventListener("click", () => {
      window.location.href = `/chats?user=${encodeURIComponent(user.username)}`;
    });
  }
  if (profileBtn) {
    profileBtn.addEventListener("click", () => openInterestUserProfile(user.username));
  }

  detailsBody.querySelectorAll(".details-gallery-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const src = btn.getAttribute("data-src");
      if (src && lightbox && lightboxImg) {
        lightboxImg.src = src;
        lightbox.classList.remove("HIDE-BODY");
      }
    });
  });
}

let data = async () => {
  try {
    const interestsData = await fetch("/interests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mainUser })
    });

    if (!interestsData.ok) throw new Error("Failed to fetch interests");

    const dataReceived = await interestsData.json();
    received = Array.isArray(dataReceived.received) ? dataReceived.received : [];
    sent = Array.isArray(dataReceived.sent) ? dataReceived.sent : [];

    if (!selectedContact && window.innerWidth >= 900) {
      if (received.length > 0) {
        selectedContact = { direction: "received", username: received[0].username };
      } else if (sent.length > 0) {
        selectedContact = { direction: "sent", username: sent[0].username };
      }
    }

    renderSent(sent);
    renderReceived(received);
    renderDetailsPane();
  } catch (err) {
    console.error("Error loading interests:", err);
    renderSent([]);
    renderReceived([]);
    renderDetailsPane();
  }
};

let renderSent = (sentList) => {
  const container = container1;
  container.innerHTML = "";

  const filtered = (Array.isArray(sentList) ? sentList : []).filter(matchesSearch);
  if (filtered.length === 0) {
    const defaultM = document.createElement("div");
    defaultM.classList.add("CONTACTS", "defaultBlank");
    defaultM.innerHTML = searchQuery
      ? `<p>No matching users in Sent</p>`
      : `<p>Interest you show to others will appear here</p>`;
    container.appendChild(defaultM);
    return;
  }

  filtered.forEach((v) => {
    const contact = document.createElement("div");
    contact.classList.add("CONTACTS");
    if (selectedContact?.direction === "sent" && selectedContact?.username === v.username) {
      contact.classList.add("is-selected");
    }
    contact.addEventListener("click", () => selectContact("sent", v.username, true));

    const contactPic = document.createElement("div");
    contactPic.classList.add("CONTACTS-PROFILEPIC");
    contactPic.style.backgroundImage = `url('${safeUrl(v.profileLink, "/Assets/media/africanGirl.jpg")}')`;
    contactPic.style.cursor = "pointer";
    contactPic.addEventListener("click", (e) => {
      e.stopPropagation();
      selectContact("sent", v.username, true);
    });

    const contactInfo = document.createElement("div");
    contactInfo.classList.add("CONTACTS-INFO");

    const h3 = document.createElement("h3");
    h3.classList.add("CONTACTS-USERNAME");
    h3.textContent = v.username;
    h3.style.cursor = "pointer";
    h3.addEventListener("click", (e) => {
      e.stopPropagation();
      openInterestUserProfile(v.username);
    });

    const interestStatus = document.createElement("div");
    interestStatus.classList.add("INTERESTS-STATUS");

    if (v.status === "pending") interestStatus.classList.add("Pending");
    else if (v.status === "interested") interestStatus.classList.add("Interested");
    else interestStatus.classList.add("notInterested");

    const statusH3 = document.createElement("h3");
    statusH3.textContent = `Status: ${v.status}`;
    interestStatus.appendChild(statusH3);

    contactInfo.appendChild(h3);
    contactInfo.appendChild(interestStatus);
    contact.appendChild(contactPic);
    contact.appendChild(contactInfo);
    container.appendChild(contact);
  });
};

let renderReceived = (receivedList) => {
  const container = container2;
  container.innerHTML = "";

  const filtered = (Array.isArray(receivedList) ? receivedList : []).filter(matchesSearch);
  if (filtered.length === 0) {
    const defaultM = document.createElement("div");
    defaultM.classList.add("CONTACTS", "defaultBlank");
    defaultM.innerHTML = searchQuery
      ? `<p>No matching users in Received</p>`
      : `<p>No one has shown an interest on you yet</p>`;
    container.appendChild(defaultM);
    return;
  }

  filtered.forEach((u) => {
    const contact = document.createElement("div");
    contact.classList.add("CONTACTS");
    if (selectedContact?.direction === "received" && selectedContact?.username === u.username) {
      contact.classList.add("is-selected");
    }
    contact.addEventListener("click", () => selectContact("received", u.username, true));

    const contactPic = document.createElement("div");
    contactPic.classList.add("CONTACTS-PROFILEPIC");
    contactPic.style.backgroundImage = `url('${safeUrl(u.profileLink, "/Assets/media/africanGirl.jpg")}')`;
    contactPic.style.cursor = "pointer";
    contactPic.addEventListener("click", (e) => {
      e.stopPropagation();
      selectContact("received", u.username, true);
    });

    const contactInfo = document.createElement("div");
    contactInfo.classList.add("CONTACTS-INFO");

    const h3 = document.createElement("h3");
    h3.classList.add("CONTACTS-USERNAME");
    h3.textContent = u.username;
    h3.style.cursor = "pointer";
    h3.addEventListener("click", (e) => {
      e.stopPropagation();
      openInterestUserProfile(u.username);
    });

    const btnContainer = document.createElement("div");
    btnContainer.classList.add("INTERESTS-BTN-CONTAINER");

    if (u.status === "interested") {
      btnContainer.textContent = "✅ Interested";
    } else if (u.status === "declined") {
      btnContainer.textContent = "❌ You ignored this contact.";
    } else {
      const interestedBtn = document.createElement("button");
      interestedBtn.className = "InterestedBtn INTERESTS-BTN";
      interestedBtn.textContent = "Interested";

      const declinedBtn = document.createElement("button");
      declinedBtn.className = "Decline INTERESTS-BTN";
      declinedBtn.textContent = "Ignore";

      interestedBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        selectContact("received", u.username, false);
        handleAccept(u, interestedBtn);
      });

      declinedBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        selectContact("received", u.username, false);
        handleDecline(u, declinedBtn);
      });

      btnContainer.appendChild(interestedBtn);
      btnContainer.appendChild(declinedBtn);
    }

    contactInfo.appendChild(h3);
    contactInfo.appendChild(btnContainer);
    contact.appendChild(contactPic);
    contact.appendChild(contactInfo);
    container.appendChild(contact);
  });
};

data();