let head = document.querySelector('.styleSheet');
let body = document.querySelector('.body');
let mainSection = document.getElementById("mainSection");
let searchInput = document.getElementById("HOME-SEARCH");
let searchInputBtn = document.getElementById("searchInputBtn");
let postSwitchBtn = document.getElementById("CHATSH-BTN");
let postSwitchText = document.getElementById("mat2");
let headerAppname = document.getElementById("HEADER-APPNAME");
let commentModal = document.getElementById("COMMENT-MODAL");
let commentBody = document.getElementById("COMMENT-BODY");
let commentInput = document.getElementById("NEW-COMMENT");
let sendComment = document.getElementById("ADD-COMMENT");
let closeComments = document.getElementById("CLOSE-COMMENTS");
let header = document.getElementById("HEADER");
let homeSearch = document.getElementById("HOME-SEARCH");
let commentHeader = document.getElementById("COMMENT-HEADER");
let mainU = document.getElementById('username');
let mainUser = mainU.innerText;
let logo = document.getElementById("HEADER-LOGO");
let currentCommentUser = 'null';
let alertDiv = document.getElementById("alertDiv");
let profilePic = document.getElementById("HEADER-PROFILEPIC")
let rotation = 0;
let comments = [];
let filters = document.querySelector("#filters");
let institutionSelect = document.querySelector("#institutionSelect");
let courseSelect = document.querySelector("#courseSelect");
let yearSelect = document.querySelector("#yearSelect");
let basket = {
  campus: 'All',
  course: 'All',
  year: 'All'
};
  const checkerBg = (selectItemToChange)=>{
    if(selectItemToChange.value == "All"){
      selectItemToChange.style.background = "linear-gradient(rgba(22, 128, 4, 0.426),transparent,transparent)";
      selectItemToChange.style.backgroundColor = "#04203d";
    } else {
      selectItemToChange.style.background = "linear-gradient(rgba(232, 20, 207, 0.69),transparent,transparent)";
      selectItemToChange.style.backgroundColor = "#04203d";
    }
  }
institutionSelect.addEventListener('change',()=>{
  basket.campus = institutionSelect.value;
  checkerBg(institutionSelect);
  fetchHomepage();
});
courseSelect.addEventListener('change',()=>{
  basket.course = courseSelect.value;
  checkerBg(courseSelect);
  fetchHomepage();
});
yearSelect.addEventListener('change',()=>{
  basket.year = yearSelect.value;
  checkerBg(yearSelect);
  fetchHomepage();
})
const tomorrowMidnight = new Date();
tomorrowMidnight.setHours(24,0,0,0);
let scrollValue = 1;
const headerMenu = document.getElementById("HEADER-MENU-ICONS");
const hiderBtn = document.getElementById("btnsHider");
const menuItems = [
  document.getElementById("addBtnCont"),
  document.getElementById("champsBtnCont"),
];
menuItems.forEach((item) => {
  if (!item) return;
  item.style.display = "none";
  item.classList.remove("show");
});
let menuOpen = false;
if (hiderBtn) {
  hiderBtn.addEventListener("click", () => {
    openNav();
  });
}

function closeHeaderMenu() {
  openNav(false);
}

function openNav(forceOpen) {
  menuOpen = typeof forceOpen === "boolean" ? forceOpen : !menuOpen;
  const banner = document.getElementById("postsBanner");

  if (menuOpen) {
    if (banner) banner.style.display = "none";
    headerMenu.style.width = "95%";
    if (postsSection) postsSection.style.paddingTop = "141px";
    filters.style.display = "none";
    headerMenu.style.top = "100px";
  } else {
    headerMenu.style.width = "auto";
    if (postsSection) postsSection.style.paddingTop = "89px";
    if (banner) {
      banner.style.display = "flex";
      banner.style.opacity = 1;
    }
    if (mainSection.style.display === "grid") {
      filters.style.display = "flex";
      if (mainSection.scrollTop < 100) {
        headerMenu.style.top = "180px";
      }
    }
  }

  menuItems.forEach((item) => {
    if (!item) return;
    if (menuOpen) {
      item.style.display = "flex";
      item.classList.add("show");
    } else {
      item.classList.remove("show");
      item.style.display = "none";
    }
  });
}

let fetched = [];
let exit = document.getElementById("exit");
const audioClick = document.getElementById('click');
const audioUnClick = document.getElementById('unClick');
const loaderB = document.getElementById("loaderB");

const reelsNavBtn = document.getElementById("REELSH-BTN");
if (reelsNavBtn) {
  reelsNavBtn.addEventListener("click", () => {
    if (typeof window.openReelsFeed === "function") {
      window.openReelsFeed();
    }
  });
}

postSwitchBtn.addEventListener('click',()=>{
  if (postSwitchText.classList.contains("post")){
    postSwitchBtn.innerHTML = `
              <span class="material-symbols-outlined" id="mat2"><img class="imgSvg" src="/Assets/postsHomePage.svg" alt=""></span>`
    showPeople();
    postSwitchText = document.getElementById("mat2");
  } else {
    postSwitchBtn.innerHTML = `
              <span class="material-symbols-outlined post" id="mat2"><img class="imgSvg" src="/Assets/emoji_people_24dp_75FB4C_FILL0_wght400_GRAD0_opsz24.svg" alt=""></span>`;
    showPosts();
    postSwitchText = document.getElementById("mat2");
  }
})

function dateDefiner (daysAgo, dateValue){if(daysAgo <= 24){
        dateValue = `today: ${dateValue.toLocaleTimeString(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false
})}`
    } else if(daysAgo <= 48) {
      dateValue = "online Yesterday"
    } else if(daysAgo <= 72) {
      dateValue = "Yesterday"
    } else if(daysAgo <= 96){
      dateValue = "none"
    } else if(daysAgo <= 120){
      dateValue = "none"
    } else if(daysAgo <= 144){
      dateValue = "none"
    } else if(daysAgo <= 168){
      dateValue = "none"
    } else if(daysAgo <= 192){
      dateValue = "none"
    } else if(daysAgo <= 216){
      dateValue = "none"
    } else if(daysAgo <= 240){
      dateValue = "none"
    } else {
      dateValue = "none";
    }
    return {daysAgo, lastSeen: dateValue};
}

if (localStorage.getItem("backStyle")) {
  if (
    localStorage.getItem("backStyle") !== "0" &&
    localStorage.getItem("backStyle") !== "1"
  ) {
    localStorage.setItem("backStyle", 0);
  }
} else {
  localStorage.setItem("backStyle", 0);
}
let backStyle = Number(localStorage.getItem("backStyle"));

let foreignOverlayEl = null;
let foreignOverlayOpen = false;

function ensureForeignOverlay() {
  if (foreignOverlayEl) return foreignOverlayEl;
  foreignOverlayEl = document.createElement("div");
  foreignOverlayEl.id = "mmunForeignOverlay";
  foreignOverlayEl.style.cssText =
    "display:none;position:fixed;inset:0;width:100%;height:100dvh;z-index:2147483000;background:transparent;";
  document.body.appendChild(foreignOverlayEl);
  return foreignOverlayEl;
}

function hideForeignUserOverlay() {
  if (!foreignOverlayEl) return;
  foreignOverlayEl.style.display = "none";
  foreignOverlayEl.innerHTML = "";
  foreignOverlayOpen = false;
  if (typeof setAndroidHeaderColor === "function") {
    if (mainSection && mainSection.scrollTop >= 100) {
      setAndroidHeaderColor("#1B5A7B");
    } else {
      setAndroidHeaderColor("#276f35", 0);
    }
  }
}

window.closeForeignUserOverlay = function () {
  if (!foreignOverlayOpen) return;
  hideForeignUserOverlay();
  if (history.state && history.state.mmunForeignOverlay) {
    history.back();
  }
};

window.addEventListener("popstate", () => {
  if (foreignOverlayOpen && !(history.state && history.state.mmunForeignOverlay)) {
    hideForeignUserOverlay();
  }
});

function openForeignUserOverlay(username) {
  const overlay = ensureForeignOverlay();
  overlay.innerHTML =
    '<iframe name="mmunForeignFrame" style="width:100%;height:100%;border:none;display:block;background:transparent;"></iframe>';

  overlay.style.display = "block";
  foreignOverlayOpen = true;

  const form = document.createElement("form");
  form.method = "POST";
  form.action = "/user";
  form.target = "mmunForeignFrame";
  form.style.display = "none";

  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "username";
  input.value = username;
  form.appendChild(input);

  document.body.appendChild(form);
  form.submit();
  form.remove();

  if (!(history.state && history.state.mmunForeignOverlay)) {
    history.pushState({ mmunForeignOverlay: true, username }, "");
  }
}

let mainUsersWindowObserver = null;
let mainUsersCardCounter = 0;
let mainUsersTopReadyCount = 0;
let mainUsersWarmTimer = null;

function activateMainUserPhoto(cardEl) {
  if (!cardEl) return;
  const imgDiv = cardEl.querySelector(".MAIN-USERS-IMG");
  const img = cardEl.querySelector(".main-user-photo");
  if (!imgDiv || !img) return;
  imgDiv.classList.remove("is-window-idle");
  if (!img.getAttribute("src") && img.dataset.src) {
    img.loading = "eager";
    img.src = img.dataset.src;
    if (img.complete && img.naturalWidth > 0) {
      img.classList.add("is-loaded");
    }
  }
}

function deactivateMainUserPhoto(cardEl) {
  if (!cardEl) return;
  const imgDiv = cardEl.querySelector(".MAIN-USERS-IMG");
  if (!imgDiv) return;
  // Only hide offscreen fixed-background layers; local cards keep decoded bitmaps ready
  if (imgDiv.classList.contains("bg-fixed")) {
    imgDiv.classList.add("is-window-idle");
  }
}

function drainMainUserPhotoQueue() {
  mainUsersWarmTimer = null;
  if (!mainSection) return;
  const pending = mainSection.querySelectorAll(".main-user-photo:not([src])");
  if (!pending.length) return;
  const batchSize = 4;
  for (let i = 0; i < batchSize && i < pending.length; i += 1) {
    const img = pending[i];
    if (img.dataset.src) {
      img.loading = "eager";
      img.src = img.dataset.src;
      if (img.complete && img.naturalWidth > 0) {
        img.classList.add("is-loaded");
      }
    }
  }
  if (pending.length > batchSize) {
    mainUsersWarmTimer = setTimeout(drainMainUserPhotoQueue, 70);
  }
}

function warmNextMainUserPhotos() {
  if (mainUsersWarmTimer || !mainSection) return;
  mainUsersWarmTimer = setTimeout(drainMainUserPhotoQueue, 40);
}

function syncVisibleMainUserPhotos() {
  if (!mainSection || mainSection.style.display === "none") return;
  const rootRect = mainSection.getBoundingClientRect();
  const buffer = Math.max(window.innerHeight || 800, rootRect.height || 800) * 3.5;
  mainSection.querySelectorAll(".MAIN-USERS").forEach((card) => {
    const rect = card.getBoundingClientRect();
    if (rect.bottom >= rootRect.top - buffer && rect.top <= rootRect.bottom + buffer) {
      activateMainUserPhoto(card);
    }
  });
  warmNextMainUserPhotos();
}

function ensureMainUsersWindowObserver() {
  if (mainUsersWindowObserver || typeof IntersectionObserver === "undefined" || !mainSection) {
    return mainUsersWindowObserver;
  }
  mainUsersWindowObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          activateMainUserPhoto(entry.target);
        } else {
          deactivateMainUserPhoto(entry.target);
        }
      }
    },
    { root: mainSection, rootMargin: "450% 0px 450% 0px", threshold: 0 },
  );
  return mainUsersWindowObserver;
}

function attachMainUserPhoto(userDiv, imgDiv, profileImg, username, cardIndex, fallbackImg) {
  const img = document.createElement("img");
  img.className = "main-user-photo";
  img.alt = username ? `${username} profile` : "User profile";
  img.decoding = "async";
  img.dataset.src = profileImg;
  img.dataset.fallback = fallbackImg;

  const isTopVisible = cardIndex < 4;
  const isInitialEager = cardIndex < 10;
  img.loading = "eager";
  try {
    img.fetchPriority = isTopVisible ? "high" : isInitialEager ? "auto" : "low";
  } catch {}

  const markLoaded = () => {
    img.classList.add("is-loaded");
    if (isTopVisible) {
      mainUsersTopReadyCount += 1;
      if (mainUsersTopReadyCount >= 2) {
        warmNextMainUserPhotos();
      }
    }
  };

  img.addEventListener("load", markLoaded, { once: true });
  img.addEventListener("error", () => {
    if (img.dataset.fallbackTried !== "1" && fallbackImg) {
      img.dataset.fallbackTried = "1";
      img.src = fallbackImg;
      return;
    }
    markLoaded();
  });

  imgDiv.appendChild(img);

  if (isInitialEager) {
    imgDiv.classList.remove("is-window-idle");
    img.src = profileImg;
    if (img.complete && img.naturalWidth > 0) {
      markLoaded();
    }
  } else if (backStyle == 0) {
    imgDiv.classList.add("is-window-idle");
  }

  warmNextMainUserPhotos();

  const obs = ensureMainUsersWindowObserver();
  if (obs) {
    obs.observe(userDiv);
  } else if (!isInitialEager) {
    activateMainUserPhoto(userDiv);
  }

  imgDiv.classList.toggle("bg-fixed", backStyle == 0);
  imgDiv.classList.toggle("bg-local", backStyle != 0);
}

commentInput.hidden = true;
function renderHomepage(arr) {
  if (Array.isArray(arr) && arr.length) {
    const cache = window._mmunHomeUserCache instanceof Map ? window._mmunHomeUserCache : new Map();
    arr.forEach((u) => {
      if (u && u.username) {
        cache.set(u.username, {
          username: u.username,
          course: u.course || "",
          Institution: u.Institution || "",
        });
      }
    });
    window._mmunHomeUserCache = cache;
  }
  if (mainUsersWindowObserver) {
    mainUsersWindowObserver.disconnect();
  }
  mainUsersCardCounter = 0;
  mainUsersTopReadyCount = 0;
  if (mainUsersWarmTimer) {
    clearTimeout(mainUsersWarmTimer);
    mainUsersWarmTimer = null;
  }

  mainSection.innerHTML = ``;
  mainSection.appendChild(commentModal);
  let isArray = arr?.[0]? true : false;
  if(isArray){
    arr.forEach((u) => {
    let profileImg =
      u.profileLink && u.profileLink !== ""
        ? u.profileLink
        : "/Assets/media/defaultProfile3.png";

    let userDiv = document.createElement("div");
    userDiv.className = "MAIN-USERS";
    userDiv.style.position = "relative";
    
    let imgDiv = document.createElement("div");
    imgDiv.className = "MAIN-USERS-IMG";
    const cardIdx = mainUsersCardCounter++;
    attachMainUserPhoto(userDiv, imgDiv, profileImg, u.username, cardIdx, "/Assets/media/defaultProfile3.png");
    let majorDiv = document.createElement("div");
    majorDiv.className = "slogan_seen"

    const lastSeen = new Date(u.lastSeen);
    
    const daysAgo = ( Math.floor((tomorrowMidnight - lastSeen)/3600000));

    
    const givenDates = dateDefiner(daysAgo, lastSeen);

        if(givenDates.lastSeen != "none"){
    const dateElement = document.createElement("div");
    dateElement.className = "lastSeen";
    dateElement.innerHTML = givenDates.lastSeen;
    dateElement.style.padding = "5px";
    majorDiv.appendChild(dateElement);
    }
    if(u.slogan){
      let userSlogan = document.createElement("div");
    userSlogan.className = "userSlogan";
    userSlogan.innerHTML = `<marquee class="marquee-div" behaviour direction="left" >${u.slogan}</marquee>`;
    majorDiv.appendChild(userSlogan)
    } else {
      majorDiv.style.width = "min-content"
    };
    imgDiv.appendChild(majorDiv);
    const instName = String(u.Institution || "MOI UNIVERSITY").trim() || "MOI UNIVERSITY";
    const instFirstName = instName.split(/\s+/)[0] || instName;
    let institution = document.createElement("button");
    institution.type = "button";
    institution.className = "institution";
    institution.innerText = instName;
    institution.dataset.shortName = instFirstName;
    institution.title = `Explore ${instName} on MMUN`;
    institution.setAttribute("aria-label", `Open ${instName} page`);
    institution.addEventListener("click", (ev) => {
      ev.stopPropagation();
      window.location.href = `/institution?name=${encodeURIComponent(instName)}`;
    });
    majorDiv.appendChild(institution);
    if(u.blogTitle){
      let blogTitle = document.createElement("div");
    blogTitle.className = "blogTitle";
    blogTitle.innerText = `${u.blogTitle}`;
    imgDiv.appendChild(blogTitle)
    };



    let commentBtn = document.createElement("div");
    commentBtn.classList.add("openComment");
    commentBtn.innerHTML = `
    <svg class="neon-arrow" width="28" height="28" viewBox="0 0 24 24" fill="#04ffb8">
      <path d="M5 12L12 5L19 12" stroke="#00ff99" stroke-width="2" stroke-linecap="round"/>
    </svg><span>${u.comments || ""}</span>
    `;
    
    let usernameDiv = document.createElement("div");
    usernameDiv.className = "MAIN-USERS-USERNAME";
    let userLikeHeartBox = createUserLikeHeartBox(u);
    if (!fetched.includes(u.username)) {
      fetched.push(u.username);
    }
    const safeCourse = escapePostHtml(u.course || "Computer Science");
    const safeYear = escapePostHtml(u.year || "First year");
    const safeUser = escapePostHtml(u.username || "");
    const safeInstShort = escapePostHtml(instFirstName);
    usernameDiv.innerHTML = `
      <span class="Username">${safeUser}</span>
      <span class="MAIN-USERS-INST-SHORT">${safeInstShort}</span>
      <div class="mainSet">
        <div class="setOne">
          <span class="MAIN-USERS-COURSE">${safeCourse}</span>
          <span class="MAIN-USERS-YEAR">${safeYear}</span>
        </div>
      </div>
    `;
    userDiv.addEventListener("click", (e) => {
      e.stopPropagation();
      localStorage.setItem("forUsClicked",u.username)
      localStorage.setItem("pointerdown", `${u.username}`);
      userOpener(u.username);
    });

    imgDiv.appendChild(commentBtn);
    userDiv.appendChild(imgDiv);
    imgDiv.appendChild(userLikeHeartBox);
    userDiv.appendChild(usernameDiv);
    mainSection.appendChild(userDiv);
    let heart = document.querySelector(`.Jumper-${u.username}`);
    let displayComments = () => {
      usernameDiv.style.opacity = "0";
      exit.hidden = true;
      commentBtn.style.opacity = "0";
      currentCommentUser = u.username;
      commentModal.style.bottom = "0px";
      fetch("/obtainComments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentCommentUser: currentCommentUser,
        }),
      })
        .then((res) => res.json())
        .then((data) => {
          comments = data.comments || [];
          renderCommentsContacts(currentCommentUser, u.comments);
        })
        .catch((err) => console.error(err));
      closeComments.addEventListener("click", () => {
        closeCommentsClick(usernameDiv);
      });
      commentHeader.addEventListener("click", () => {
        commentHeaderClick(usernameDiv, commentBtn);
      });
    };
    commentBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      commentModal.style.bottom = "0px"; 
      displayComments();
    });
  });
  } else {
    const noUsersDiv = document.createElement("div");
    noUsersDiv.innerHTML = `<h2 style="color:white; width: 75%; display: flex; text-align: center; background: radial-gradient(transparent, rgba(194, 1, 1, 0.77)); border-radius: 10px; justify-self: center; justify-content: center; align-self: center; height: 30px; align-items: center; font-size: 0.75rem; border: solid 1px #022801; color: #ffffffbd; font-family: 'Poppins', sans-serif;">!No users found matching your filters.</h2>`;
    mainSection.appendChild(noUsersDiv);

  }
}
function addHomepage(arr) {
  arr.forEach((u) => {
    if (fetched.includes(u.username)) {
      return;
    } else {
      fetched.push(u.username);
    }

    let profileImg =
      u.profileLink && u.profileLink !== ""
        ? u.profileLink
        : "/Assets/media/defaultProfile2.png";
    let userDiv = document.createElement("div");
    userDiv.className = "MAIN-USERS";
    userDiv.style.position = "relative";

    let imgDiv = document.createElement("div");
    let majorDiv = document.createElement("div");
    majorDiv.className = "slogan_seen"

    const lastSeen = new Date(u.lastSeen).toLocaleDateString();
    const daysAgo = ( Math.floor((new Date() - new Date(u.lastSeen))/3600000));
    
    const givenDates = dateDefiner(daysAgo, new Date(u.lastSeen));
    if(givenDates.lastSeen != "none"){
    const dateElement = document.createElement("div");
    dateElement.className = "lastSeen";
    dateElement.innerHTML = givenDates.lastSeen;
    dateElement.style.padding = "5px";
    majorDiv.appendChild(dateElement);
    }
    if(u.slogan){
      let userSlogan = document.createElement("div");
    userSlogan.className = "userSlogan";
    userSlogan.innerHTML = `<marquee class="marquee-div" behaviour direction="left" >${u.slogan}</marquee>`;
    majorDiv.appendChild(userSlogan)
    } else {
      majorDiv.style.width = "min-content"
    };;
    imgDiv.appendChild(majorDiv);
    const instName = String(u.Institution || "MOI UNIVERSITY").trim() || "MOI UNIVERSITY";
    const instFirstName = instName.split(/\s+/)[0] || instName;
    let institution = document.createElement("button");
    institution.type = "button";
    institution.className = "institution";
    institution.innerText = instName;
    institution.dataset.shortName = instFirstName;
    institution.title = `Explore ${instName} on MMUN`;
    institution.setAttribute("aria-label", `Open ${instName} page`);
    institution.addEventListener("click", (ev) => {
      ev.stopPropagation();
      window.location.href = `/institution?name=${encodeURIComponent(instName)}`;
    });
    majorDiv.appendChild(institution);
    if(u.blogTitle){
      let blogTitle = document.createElement("div");
    blogTitle.className = "blogTitle";
    blogTitle.innerText = `${u.blogTitle}`;
    imgDiv.appendChild(blogTitle)
    };
    imgDiv.className = "MAIN-USERS-IMG";
    const cardIdx = mainUsersCardCounter++;
    attachMainUserPhoto(userDiv, imgDiv, profileImg, u.username, cardIdx, "/Assets/media/defaultProfile2.png");

    let commentBtn = document.createElement("div");
    commentBtn.classList.add("openComment");
    commentBtn.innerHTML = `
<svg class="neon-arrow" width="28" height="28" viewBox="0 0 24 24" fill="#04ffb8">
  <path d="M5 12L12 5L19 12" stroke="#00ff99" stroke-width="2" stroke-linecap="round"/>
</svg><span>${u.comments || ""}</span>
`;

    let usernameDiv = document.createElement("div");
    usernameDiv.className = "MAIN-USERS-USERNAME";
    let userLikeHeartBox = createUserLikeHeartBox(u);
    const safeCourse = escapePostHtml(u.course || "COM");
    const safeYear = escapePostHtml(u.year || "1");
    const safeUser = escapePostHtml(u.username || "");
    const safeInstShort = escapePostHtml(instFirstName);

    usernameDiv.innerHTML = `
      <span class="Username">${safeUser}</span>
      <span class="MAIN-USERS-INST-SHORT">${safeInstShort}</span>
      <div class="mainSet">
        <div class="setOne">
          <span class="MAIN-USERS-COURSE">${safeCourse}</span>
          <span class="MAIN-USERS-YEAR">${safeYear}</span>
        </div>
      </div>
    `;

    userDiv.addEventListener("click", (e) => {
      e.stopPropagation();
      localStorage.setItem("pointerdown", `${u.username}`);
      userOpener(u.username);
    });

    imgDiv.appendChild(commentBtn);
    userDiv.appendChild(imgDiv);
    imgDiv.appendChild(userLikeHeartBox);
    userDiv.appendChild(usernameDiv);
    mainSection.appendChild(userDiv);
    let displayComments = () => {
      usernameDiv.style.opacity = "0";
      exit.hidden = true;
      commentBtn.style.opacity = "0";
      currentCommentUser = u.username;
      commentModal.style.bottom = "0px";
      fetch("/obtainComments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentCommentUser: currentCommentUser,
        }),
      })
        .then((res) => res.json())
        .then((data) => {
          comments = data.comments || [];
          renderCommentsContacts(currentCommentUser, u.comments);
        })
        .catch((err) => console.error(err));
      closeComments.addEventListener("click", () => {
        closeCommentsClick();
      });
      commentHeader.addEventListener("click", () => {
        commentHeaderClick(usernameDiv, commentBtn);
      });
    };
    commentBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      commentModal.style.bottom = "0px";
      displayComments();
    });
  });
}

const feedState = {
  cursor:  null,
  hasMore: true,
  loading: false
};

// ── Replaces your fetchHomepage() — same signature, same behaviour ─────────
function fetchHomepage(call = 'side') {
  const params = new URLSearchParams({
    campus: basket.campus,
    course: basket.course,
    year:   basket.year
  });

  fetch(`/homepage?${params}`, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      cursor:  null,
      seenIds: []
    })
  })
    .then(res => res.json())
    .then(data => {
      // reset feed state on fresh load
      fetched = [];
      feedState.cursor  = data.pagination.nextCursor;
      feedState.hasMore = data.pagination.hasNextPage;
      feedState.loading = false;

      renderHomepage(data?.data);

      // your exact original updates/designer logic — untouched
      const updates = data?.updates?.updates;
      const Role    = data?.updates?.Role || "Student";

      if (call == 'parent') {
        let designer = false;
        updates[3] == '1' ? designer = true : designer = false;
        if (designer == false) {
          checkAndPromptUpdates(designer, Role);
        } else {
          checkAndPromptUpdates(designer, Role);
        }
      }
    })
    .catch(error => {
      console.error("fetchHomepage error:", error);
    });
}

// ── Replaces your fetchOthers() — same signature, same behaviour ───────────
function fetchOthers() {
      
  if (feedState.loading || !feedState.hasMore) return;

  // ✅ lock immediately — synchronous, before any async code
  feedState.loading = true;
  loaderB.style.display = "block";

  const params = new URLSearchParams({
    campus: basket.campus,
    course: basket.course,
    year:   basket.year
  });

  // ✅ snapshot cursor right now before anything changes
  const currentCursor  = feedState.cursor;
  const currentSeenIds = [...fetched];   // snapshot fetched at this moment

  fetch(`/homepage?${params}`, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      cursor:  currentCursor,
      seenIds: currentSeenIds
    })
  })
    .then(res => res.json())
    .then(data => {
      let data2 = Array.from(
        new Map(
          data.data
            .filter(p => !fetched.includes(p.username))
            .map(p => [p.username, p])
        ).values()
      );

      addHomepage(data2);

      // ✅ update cursor immediately in .then, not in .finally
      feedState.cursor  = data.pagination.nextCursor;
      feedState.hasMore = data.pagination.hasNextPage;

      const updates = data?.updates?.updates;
      const Role    = data?.updates?.Role || "Student";

      if (updates && updates !== 'null') {
        let designer = updates[3] === '1';
        checkAndPromptUpdates(designer, Role);
      }
    })
    .catch(err => {
      console.error("Fetch others error:", err);
    })
    .finally(() => {
      setTimeout(() => {
        loaderB.style.display = "none";
        feedState.loading = false;
        if (
          mainSection &&
          mainSection.style.display !== "none" &&
          mainSection.scrollTop >= mainSection.scrollHeight - mainSection.clientHeight - 1400
        ) {
          fetchOthers();
        }
      }, 120);
    });
}

const searchUsers = () => {
  let filter = searchInput.value.toLowerCase().trim();
  if (filter !== "") {
    fetch(`/everyone/${filter}`)
      .then((res) => res.json())
      .then((data) => {
        renderHomepage(
          data.data.filter((u) => u.username.toLowerCase().includes(filter))
        );
      });
    searchInput.value = "";
  } else {
    fetchHomepage();
  }
};

searchInputBtn.addEventListener("click", () => {
  showPeople();
  searchUsers();
});

searchInput.addEventListener("keydown", (event) => {
  if (event.key == "Enter") {
    showPeople();
    searchUsers();
  }
});

if (window.MMUNSearchSuggest && searchInput) {
  window.MMUNSearchSuggest.attach({
    input: searchInput,
    anchor: document.getElementById("bottomSubdiv") || searchInput,
    getSuggestions: async (query) => {
      const q = String(query || "").trim();
      const cache = window._mmunHomeUserCache instanceof Map ? Array.from(window._mmunHomeUserCache.values()) : [];
      let list = cache.map((u) => ({
        label: u.username,
        value: u.username,
        meta: u.course || u.Institution || "Comrade",
        icon: "person",
      }));
      if (q.length >= 2) {
        try {
          const r = await fetch(`/everyone/${encodeURIComponent(q)}`);
          if (r.ok) {
            const payload = await r.json();
            const remote = Array.isArray(payload?.data) ? payload.data : [];
            list = [
              ...remote.map((u) => ({
                label: u.username,
                value: u.username,
                meta: u.course || u.Institution || "Comrade",
                icon: "person",
              })),
              ...list,
            ];
          }
        } catch {}
      }
      return list;
    },
    onSelect: () => {
      showPeople();
      searchUsers();
    },
  });
}

function renderCommentsContacts(user, NOC) {
  if (NOC) {
  } else {
    NOC = "";
  }
  let Iname = "Insight";
  if (NOC == 1) {
    Iname = "Insight";
  } else {
    Iname = "Insights";
  }
  commentBody.innerHTML = "";
  commentHeader.innerHTML = ` <h3>${NOC} ${Iname} on ${user}</h3>
        <button id="CLOSE-COMMENTS"></button>`;
  comments
    .filter((c) => c.to === user)
    .forEach((c) => {
      let liked = c.likedBy?.includes(mainUser);
      let commentItem = document.createElement("div");
      commentItem.className = "COMMENT-ITEM";
      commentItem.innerHTML = `
        <div class="COMMENT-HEADER">
          <span class="COMMENT-USER" onclick="userOpener('${c.from}')">${
        c.from
      }</span>
          <div class="COMMENT-ACTIONS">
            <span class="COMMENT-TIME">${c.time}</span>
            <div class="COMMENT-LIKE" 
                 data-id="${c._id}" 
                 style="cursor:pointer; color:${liked ? "red" : "blue"}">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="${
                liked ? "red" : "blue"
              }">
                <path d="M12 21.35l-1.45-1.32C5 15 2 12 2 8.5 2 6 4 4 6.5 4c1.54 0 3.04.99 3.57 2.36h1.87C14.46 4.99 15.96 4 17.5 4 20 4 22 6 22 8.5c0 3.5-3 6.5-8.55 11.54L12 21.35z"/>
              </svg>
              <span class="LIKE-COUNT">${c.likes || 0}</span>
            </div>
          </div>
        </div>
        <div class="COMMENT-TEXT">${c.comment}</div>
      `;

      commentItem.addEventListener("contextmenu", (e) => {
        e.preventDefault();

        let menu = document.getElementById("commentContextMenu");
        let isOwner = c.from === mainUser;

        menu.style.top = `${e.clientY + 2}px`;
        menu.style.left = `${e.clientX}px`;
        menu.classList.remove("hidden");

        menu.dataset.commentId = c._id;
        menu.dataset.from = c.from;

        menu.querySelector('[data-action="delete"]').style.display = isOwner
          ? "block"
          : "none";

        document.addEventListener("click", () => {
          menu.classList.add("hidden");
        });
      });
      commentBody.appendChild(commentItem);
    });
  commentModal.appendChild(commentBody);
  mainSection.appendChild(commentModal);
  likeComment();
};


document
  .querySelector('#commentContextMenu [data-action="delete"]')
  .addEventListener("click", async () => {
    const menu = document.getElementById("commentContextMenu");
    const commentId = menu.dataset.commentId;

    if (!commentId) return;

    const res = await fetch("/deleteComment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commentId }),
    });

    const data = await res.json();

    if (data.success) {
      comments = comments.filter((c) => c._id !== commentId);

      renderCommentsContacts(currentCommentUser);

      menu.classList.add("hidden");
    }
  });
function likeComment() {
  document.querySelectorAll(".COMMENT-LIKE").forEach((btn) => {
    btn.addEventListener("click", () => {
      let commentId = btn.dataset.id;
      fetch("/toggleLike", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          commentId: commentId,
          username: mainUser,
        }),
      })
        .then((res) => res.json())
        .then((data) => {
          btn.style.color = data.liked ? "red" : "blue";

          btn
            .querySelector("svg")
            .setAttribute("fill", data.liked ? "red" : "blue");

          btn.querySelector(".LIKE-COUNT").textContent = data.likes;

          const index = comments.findIndex((c) => c._id == commentId);
          if (index !== -1) {
            comments[index].likes = data.likes;
            if (data.liked) {
              comments[index].likedBy.push(mainUser);
            } else {
              comments[index].likedBy = comments[index].likedBy.filter(
                (u) => u !== mainUser
              );
            }
          }
        });
    });
  });
}
sendComment.addEventListener("click", (e) => {
  e.preventDefault();
  commentBody.scrollTo(0, commentBody.scrollHeight);
  commentInput.hidden = false;
  let newComment = commentInput.value.trim();
  if (!newComment || !currentCommentUser) return;
  fetch("/post/comments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      to: currentCommentUser,
      comment: newComment,
    }),
  })
    .then((res) => res.json())
    .then((data) => {
      comments.push(data.comment);

      commentInput.value = "";
      renderCommentsContacts(currentCommentUser);
      commentBody.scrollTop = commentBody.scrollHeight;
    });
});
fetchHomepage('parent');
const userOpener = (user) => { //also equals visitUser
  openForeignUserOverlay(user);
};
let alertHideTimeout = null;
let changeDisplay = (value, style) => {
  localStorage.setItem("backStyle", value);
  backStyle = value;

  const useFixed = value === 0;
  if (mainSection) {
    mainSection.classList.toggle("is-grid-two-col", !useFixed);
  }
  document.querySelectorAll(".MAIN-USERS-IMG").forEach((el) => {
    el.classList.toggle("bg-fixed", useFixed);
    el.classList.toggle("bg-local", !useFixed);
  });

  if (typeof syncVisibleMainUserPhotos === "function") {
    requestAnimationFrame(syncVisibleMainUserPhotos);
  }

  alertDiv.style.display = "flex";
  alertDiv.innerHTML = `<span>Layout: ${useFixed ? "Classic" : "2-Column Grid"}</span>${useFixed ? "Switched back to full-width cards." : "Showing two users per row."} Click the logo again to toggle.`;
  if (alertHideTimeout) clearTimeout(alertHideTimeout);
  alertHideTimeout = setTimeout(() => {
    alertDiv.style.display = "none";
  }, 2500);
};
if (mainSection) {
  mainSection.classList.toggle("is-grid-two-col", backStyle !== 0);
}
logo.addEventListener("click", () => {
  if (backStyle) {
    changeDisplay(0, "Classic");
  } else {
    changeDisplay(1, "Grid");
  }
});
let storedValue = [];
let lastDirection = null;
let budgetStart = 0;
let rotationAtBudgetStart = 0;
let lastScrollTime = 0;

mainSection.addEventListener("scroll", () => {
  const now = Date.now();
  if (now - lastScrollTime < 16) return;
  lastScrollTime = now;

  const direction = mainSection.scrollTop < scrollValue ? "up" : "down";

  if (direction !== lastDirection) {
    budgetStart = mainSection.scrollTop;
    rotationAtBudgetStart = rotation;
    lastDirection = direction;
  }

  const budgetUsed = Math.abs(mainSection.scrollTop - budgetStart);

  if (budgetUsed <= 2000) {
    rotation = direction === "down"
      ? rotationAtBudgetStart + budgetUsed / 10
      : rotationAtBudgetStart - budgetUsed / 10;
    logo.style.transform = `rotateZ(${rotation}deg)`;
  } else {
    storedValue[0] = rotation;
  }

  if(mainSection.scrollTop < scrollValue){
    logo.style.animationName = "opposite";
    logo.style.transform = `rotateZ(${rotation}deg)`;
  }else {
    logo.style.animationName = "rotate";
  }  
  scrollValue = mainSection.scrollTop;
  if (mainSection.scrollTop >= 100) {
    profilePic.style.boxShadow = "0 0 10px black";
    filters.style.display = 'none';
    header.style.background = "rgba(0, 0, 0, 0.03)";
    // 1. Remove border radius completely (0dp) with a 300ms animation
    if (window.AndroidInterface && window.AndroidInterface.updateBorderRadius) {
        window.AndroidInterface.updateBorderRadius(false, 300);
    }

    header.style.animation = "none";
    headerMenu.style.top = "100px";
    homeSearch.style.borderColor = "rgba(2, 235, 234, 0.57)";
    header.style.borderBottom = 'transparent';
    logo.style.borderRadius = '50%';
    headerAppname.style.borderRadius = "20px";
    setAndroidHeaderColor('#1B5A7B');
    if (
      mainSection.scrollTop >=
      mainSection.scrollHeight - mainSection.clientHeight - 1400
    ) {
      fetchOthers();
    }
  } else {
    atTopsets();
  }
  header.style.animation = "header";
});
function atTopsets (){
  profilePic.style.boxShadow = "0 0 5px green";
    headerMenu.style.top = "180px";
    logo.style.animation = "  transition: 2s ease";
    homeSearch.style.border = "groove 2px #078f2288";
    header.style.borderBottom = "groove 2px #285e33";
    homeSearch.style.borderRight = "solid 3px";
    homeSearch.style.borderLeft = "solid 3px";
    homeSearch.style.borderBottom = "solid 2px"
    logo.style.backgroundColor = "";
    logo.style.borderRadius = "35%"
    logo.style.border = "solid 1px rgba(190, 190, 190, 1)";
    header.style.background =
      'url("/Assets/media/signupBackground1.jpg")';
    headerAppname.style.borderRadius = "15px";
    headerAppname.style.borderBottomLeftRadius = "40%";
    headerAppname.style.borderBottomRightRadius = "20%";
    header.style.backgroundSize = "cover";
    filters.style.display = 'flex'
    setAndroidHeaderColor('#276f35',0);
    
    // 2. Restore top border radius (24dp) with a 500ms animation
    if (window.AndroidInterface && window.AndroidInterface.updateBorderRadius) {
        window.AndroidInterface.updateBorderRadius(true, 500);
    }
}

function commentHeaderClick(usernameDiv, commentBtn){
        currentCommentUser = null;
        commentModal.style.bottom = "-500px";
        usernameDiv.style.opacity = "1";
        commentBtn.style.opacity = "1";
        commentInput.hidden = true;
        exit.hidden = false;
};
function closeCommentsClick(usernameDiv, commentBtn){
        currentCommentUser = null;
        usernameDiv.style.opacity = "1";
        commentModal.style.bottom = "-500px";
        commentBtn.hidden = false;
        exit.hidden = false;
};

const postsSection = document.getElementById("postsSection");


// postsSection.addEventListener("scroll", () => {
//   if(postsSection.scrollTop < scrollValue){
//     logo.style.animationName = "opposite";
//   }else {
//     logo.style.animationName = "rotate";
//   }
//   scrollValue = postsSection.scrollTop;
//   if (postsSection.scrollTop >= 100) {
//     profilePic.style.boxShadow = "0 0 10px black";
//     postsSection
//     header.style.animation = "none";
//     logo.style.border = "none";
//     homeSearch.style.borderColor = "rgba(255, 292, 203, 0.57)";
//     if (
//       postsSection.scrollTop >=
//       postsSection.scrollHeight - postsSection.clientHeight - 50
//     ) {
//       setTimeout(() => {
//         fetchOthers();
//       }, 1000);
//     }
//   } else {
//     profilePic.style.boxShadow = "0 0 5px green";
//     logo.style.animation = "  transition: 2s ease";
//     homeSearch.style.border = "solid 1px rgba(243, 181, 181, 1)";
//     logo.style.backgroundColor = "";
//     logo.style.border = "solid 1px rgba(218, 218, 218, 0.67)";
//     header.style.background =
//       'url("/Assets/media/signupBackground1.jpg"';
//     header.style.backgroundSize = "cover";
//   }
//   header.style.animation = "header";
// });

const createPostSection = document.getElementById("createPostSection");
let overlay = document.getElementById("overlay");

const commentDrawerP = document.getElementById("commentDrawerP");
const commentListP = document.getElementById("commentListP");
const closeCommentsP = document.getElementById("closeCommentsP");
const commentHeaderP = document.getElementById("commentHeaderP");
const sendCommentP = document.getElementById("sendCommentP");
const newCommentP = document.getElementById("newCommentP");
let addBtnCont = document.getElementById("addBtnCont");
let selectedFiles = [];


let savedPostsScrollY = 0;
let savedPostsScrollTop = 0;
let savedPeopleScrollTop = 0;

function saveActiveTabScroll() {
  if (mainSection && mainSection.style.display !== "none") {
    savedPeopleScrollTop = mainSection.scrollTop || 0;
  }
  if (postsSection && postsSection.style.display !== "none") {
    savedPostsScrollY = window.scrollY || document.documentElement.scrollTop || 0;
    savedPostsScrollTop = postsSection.scrollTop || 0;
  }
}

function showPosts (){
  saveActiveTabScroll();
  closeHeaderMenu();
  headerMenu.style.display = "flex";
  mainSection.style.display = "none";
  postsSection.style.display = "flex";
  createPostSection.style.display = "none";
  championsSection.style.display = "none";
  atTopsets();
  filters.style.display = 'none';
  headerMenu.style.top = "100px";
  if (typeof window.mmunSaveLastPage === "function") {
    window.mmunSaveLastPage("/home/posts");
  }

  if (
    !postsFeedState.loading &&
    postsContainer.querySelectorAll(".POST-ITEM").length === 0
  ) {
    renderPosts();
  } else {
    const targetY = savedPostsScrollY;
    const targetTop = savedPostsScrollTop;
    window.scrollTo({ top: targetY, behavior: "instant" });
    if (postsSection) postsSection.scrollTop = targetTop;
    requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, behavior: "instant" });
      if (postsSection) postsSection.scrollTop = targetTop;
      refreshPostReadMoreButtons();
      observeVisiblePostsForHistory();
      maybeFetchMorePosts();
    });
  }
}

function showChampions(){
  saveActiveTabScroll();
  closeHeaderMenu();
  headerMenu.style.display = "none";
  mainSection.style.display = "none";
  postsSection.style.display = "none";
  createPostSection.style.display = "none";
  championsSection.style.display = "block";
  filters.style.display = 'none';
  if (typeof window.mmunSaveLastPage === "function") {
    window.mmunSaveLastPage("/home/champions");
  }
}
function showCreatePosts(){
  saveActiveTabScroll();
  closeHeaderMenu();
  headerMenu.style.display = "none";
  createPostSection.style.display = "block";
  mainSection.style.display = "none";
  postsSection.style.display = "none";
  championsSection.style.display = "none";
  filters.style.display = 'none';
}
function showPeople (){
  saveActiveTabScroll();
  closeHeaderMenu();
  headerMenu.style.display = "flex";
  mainSection.style.display = "grid";
  postsSection.style.display = "none";
  createPostSection.style.display = "none";
  championsSection.style.display = "none";
  filters.style.display = 'flex';
  const prevBehavior = mainSection.style.scrollBehavior;
  mainSection.style.scrollBehavior = "auto";
  mainSection.scrollTop = savedPeopleScrollTop;
  mainSection.style.scrollBehavior = prevBehavior;
  headerMenu.style.top = savedPeopleScrollTop >= 100 ? "100px" : "180px";
  syncVisibleMainUserPhotos();
  if (typeof window.mmunSaveLastPage === "function") {
    window.mmunSaveLastPage("/home/people");
  }
}

champsBtn.addEventListener("click", () => {
  showChampions();
});

const postsExamples = [
  {
    fromName: "Amani",
    fromPic: "/Assets/media/autumn-7517221_1920.jpg",
    imageorVid: "/Assets/media/darkgirl.jpg",
    description:
      "Hey everyone! Check out this awesome view I captured during my trip.",
    date: "3d ago",
  },
  {
    fromName: "Sara",
    fromPic: "/Assets/media/autumn-7517221_1920.jpg",
    imageorVid: "/Assets/media/defaultProfile.png",
    description:
      "Just finished reading this amazing book, totally recommend it to everyone!",
    date: "1d ago",
  },
];

function timeAgo(postDate) {
  const now = new Date();
  const past = new Date(postDate);
  const diff = now - past;

  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(days / 30);
  const years = Math.floor(days / 365);

  if (seconds < 60) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  if (weeks < 5) return `${weeks}w ago`;
  if (months < 12) return `${Math.max(1, months)}mo ago`;
  return `${years}y ago`;
}

function playHeartLikeAnim(el, isLiked) {
  if (!el) return;
  el.classList.remove("jumper", "sweeper");
  void el.offsetWidth;
  el.classList.add(isLiked ? "jumper" : "sweeper");
}

function createUserLikeHeartBox(u) {
  const wl = window.MMUNWeightedLike;
  const box = document.createElement("div");
  box.className = "userLikeHeartBox";

  let likeScores = wl ? wl.normalizeScores(u.likeScores, u.likesCount || 0) : [0, Number(u.likesCount || 0) || 0, 0];
  let totalLikes = wl ? wl.getTotalScore(likeScores, 0) : Number(u.likesCount || 0) || 0;
  let liked = Boolean(u.liked || Number(u.userLikeScore || 0) > 0);
  let userLikeScore = Number(u.userLikeScore || (liked ? 1 : 0));
  let dominantScore = Number(u.dominantLikeScore || (wl ? wl.getDominantScore(likeScores, totalLikes) : 1));

  // Pre-render 5 (green, above), normal untouched core heart+count (middle), and 3 (blue, below)
  // Top and bottom stay display:none via CSS until hover/focus/touch-slide — transparent background!
  const topMarkup = wl ? wl.renderOptionMarkup(5, "inline") : "";
  const botMarkup = wl ? wl.renderOptionMarkup(3, "inline") : "";
  box.innerHTML = `${topMarkup}<div class="mmun-wl-user-core" role="button" tabindex="0" aria-label="Like user"><img class="Jumper-${u.username}" src="/Assets/MMUN-white-heart-svg.svg" alt="Like"><span class="mmun-wl-user-count"></span></div>${botMarkup}`;

  const coreEl = box.querySelector(".mmun-wl-user-core");
  const heartImg = coreEl?.querySelector("img");
  const countSpan = coreEl?.querySelector(".mmun-wl-user-count");

  const renderBox = (animate = false) => {
    const displayScore = liked && (userLikeScore === 5 || userLikeScore === 3) ? userLikeScore : dominantScore;
    const heartSrc = wl ? wl.getHeartSrc(displayScore, liked) : liked ? "/Assets/MMUN-red-heart-svg.svg" : "/Assets/MMUN-white-heart-svg.svg";
    if (wl) wl.applyScoreClass(box, liked, displayScore);
    if (heartImg && heartImg.getAttribute("src") !== heartSrc) {
      heartImg.setAttribute("src", heartSrc);
    }
    if (countSpan) countSpan.textContent = totalLikes > 0 ? String(totalLikes) : "";
    if (animate && heartImg) {
      playHeartLikeAnim(heartImg, liked);
    }
  };

  const applyOptimisticBucket = (action, score) => {
    const idxOf = (sc) => (sc === 5 ? 0 : sc === 1 ? 1 : sc === 3 ? 2 : -1);
    const nextScores = [...likeScores];
    if (userLikeScore > 0 && idxOf(userLikeScore) >= 0) {
      nextScores[idxOf(userLikeScore)] = Math.max(0, nextScores[idxOf(userLikeScore)] - userLikeScore);
    }
    const nextUserScore = action === "unlike" ? 0 : score;
    if (nextUserScore > 0 && idxOf(nextUserScore) >= 0) {
      nextScores[idxOf(nextUserScore)] += nextUserScore;
    }
    likeScores = nextScores;
    totalLikes = wl ? wl.getTotalScore(likeScores, 0) : likeScores[0] + likeScores[1] + likeScores[2];
    userLikeScore = nextUserScore;
    liked = nextUserScore > 0;
    dominantScore = wl ? wl.getDominantScore(likeScores, totalLikes) : 1;
  };

  const sendUserLike = async (action, score, animate = true) => {
    const prev = { likeScores: [...likeScores], totalLikes, liked, userLikeScore, dominantScore };
    applyOptimisticBucket(action, score);
    renderBox(animate);
    try {
      const res = await fetch("/likeUserProfile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ viewedUser: u.username, action, score }),
      });
      const data = await res.json();
      if (data && data.status === "success" && typeof data.likesCount === "number") {
        likeScores = wl ? wl.normalizeScores(data.likeScores, data.likesCount) : likeScores;
        totalLikes = data.likesCount;
        liked = Boolean(data.liked);
        userLikeScore = Number(data.userLikeScore || 0);
        dominantScore = Number(data.dominantLikeScore || (wl ? wl.getDominantScore(likeScores, totalLikes) : 1));
        renderBox(false);
      }
    } catch {
      likeScores = prev.likeScores;
      totalLikes = prev.totalLikes;
      liked = prev.liked;
      userLikeScore = prev.userLikeScore;
      dominantScore = prev.dominantScore;
      renderBox(false);
    }
  };

  renderBox(false);

  if (wl && coreEl) {
    wl.bindControl(box, coreEl, {
      getState: () => ({ liked, userLikeScore, likeScores, likesCount: totalLikes, dominantLikeScore: dominantScore }),
      onSetScore: (chosen) => sendUserLike("set", chosen, true),
      onUnlike: () => sendUserLike("unlike", null, true),
    });
  } else if (coreEl) {
    coreEl.addEventListener("click", (event) => {
      event.stopPropagation();
      if (liked) sendUserLike("unlike", null, true);
      else sendUserLike("set", 1, true);
    });
  }

  // Prevent card navigation click when interacting with the heart box itself
  box.addEventListener("click", (event) => event.stopPropagation());

  return box;
}

const postsContainer = document.querySelector(".POSTS-CONTENT");
function getPostLikeSnapshot(postId) {
  const id = String(postId || "");
  const wl = window.MMUNWeightedLike;
  const cached = loadedPostsMap.get(id);
  const domBtn =
    document.querySelector(`.POST-ITEM[data-post-id="${id}"] .like-btn`) ||
    document.querySelector(`.reel-slide[data-post-id="${id}"] .reel-like-btn`);

  const rawScores = cached?.likeScores || (() => {
    try {
      const p = JSON.parse(domBtn?.dataset?.likeScores || "[]");
      return Array.isArray(p) && p.length === 3 ? p : null;
    } catch {
      return null;
    }
  })();

  const fallbackCount =
    cached?.likes ??
    cached?.likesCount ??
    (parseInt(domBtn?.querySelector(".pLikesCount, .reel-like-count")?.textContent || "0", 10) || 0);
  const likeScores = wl ? wl.normalizeScores(rawScores, fallbackCount) : [0, Number(fallbackCount) || 0, 0];
  const likesCount = wl ? wl.getTotalScore(likeScores, 0) : likeScores[0] + likeScores[1] + likeScores[2];
  const liked = cached
    ? Number(cached.userLikeScore || 0) > 0 || (Array.isArray(cached.likedBy) && cached.likedBy.includes(mainUser))
    : Boolean(domBtn?.classList.contains("liked"));
  const userLikeScore = Number(cached?.userLikeScore ?? domBtn?.dataset?.userScore ?? (liked ? 1 : 0));
  const dominantLikeScore = Number(
    cached?.dominantLikeScore ?? domBtn?.dataset?.dominantScore ?? (wl ? wl.getDominantScore(likeScores, likesCount) : 1),
  );
  return { likeScores, likesCount, liked, userLikeScore, dominantLikeScore };
}

function computeOptimisticPostLike(postId, action, score) {
  const wl = window.MMUNWeightedLike;
  const snap = getPostLikeSnapshot(postId);
  const idxOf = (sc) => (sc === 5 ? 0 : sc === 1 ? 1 : sc === 3 ? 2 : -1);
  const nextScores = [...snap.likeScores];
  if (snap.userLikeScore > 0 && idxOf(snap.userLikeScore) >= 0) {
    nextScores[idxOf(snap.userLikeScore)] = Math.max(0, nextScores[idxOf(snap.userLikeScore)] - snap.userLikeScore);
  }
  const nextScore = action === "unlike" ? 0 : score;
  if (nextScore > 0 && idxOf(nextScore) >= 0) {
    nextScores[idxOf(nextScore)] += nextScore;
  }
  const likesCount = wl ? wl.getTotalScore(nextScores, 0) : nextScores[0] + nextScores[1] + nextScores[2];
  const dominantLikeScore = wl ? wl.getDominantScore(nextScores, likesCount) : 1;
  return {
    prev: snap,
    next: {
      liked: nextScore > 0,
      userLikeScore: nextScore,
      likeScores: nextScores,
      likesCount,
      dominantLikeScore,
    },
  };
}

function syncPostLikeUI(postId, liked, likesCount, animate = false, meta = null) {
  const id = String(postId || "");
  if (!id) return;
  const wl = window.MMUNWeightedLike;
  const cached = loadedPostsMap.get(id);
  const likeScores = meta?.likeScores
    ? wl
      ? wl.normalizeScores(meta.likeScores, likesCount)
      : meta.likeScores
    : cached?.likeScores
      ? wl
        ? wl.normalizeScores(cached.likeScores, likesCount)
        : cached.likeScores
      : [0, Math.max(0, Number(likesCount) || 0), 0];
  const totalCount =
    likesCount !== undefined && likesCount !== null
      ? Number(likesCount)
      : wl
        ? wl.getTotalScore(likeScores, 0)
        : likeScores[0] + likeScores[1] + likeScores[2];
  const userLikeScore =
    meta?.userLikeScore !== undefined ? Number(meta.userLikeScore || 0) : liked ? Number(cached?.userLikeScore || 1) : 0;
  const dominantLikeScore =
    meta?.dominantLikeScore !== undefined
      ? Number(meta.dominantLikeScore || 1)
      : wl
        ? wl.getDominantScore(likeScores, totalCount)
        : 1;

  if (cached) {
    cached.likes = totalCount;
    cached.likesCount = totalCount;
    cached.likeScores = likeScores;
    cached.userLikeScore = userLikeScore;
    cached.dominantLikeScore = dominantLikeScore;
    const likedBy = Array.isArray(cached.likedBy) ? [...cached.likedBy] : [];
    if (liked && !likedBy.includes(mainUser)) likedBy.push(mainUser);
    if (!liked) cached.likedBy = likedBy.filter((u) => u !== mainUser);
    else cached.likedBy = likedBy;
  }

  const nextState = {
    liked,
    likesCount: totalCount,
    likeScores,
    userLikeScore,
    dominantLikeScore,
  };

  document
    .querySelectorAll(`.POST-ITEM[data-post-id="${id}"] .like-btn, .reel-slide[data-post-id="${id}"] .reel-like-btn`)
    .forEach((btn) => {
      if (wl && typeof wl.applyButtonState === "function") {
        wl.applyButtonState(btn, nextState, { animate });
      }
    });
}

async function sendWeightedPostLike(postId, action, score, animate = true) {
  const { prev, next } = computeOptimisticPostLike(postId, action, score);
  if (next.liked) audioClick.play?.();
  else audioUnClick.play?.();

  syncPostLikeUI(postId, next.liked, next.likesCount, animate, next);
  const cachedPost = loadedPostsMap.get(String(postId));
  const hasVideo = cachedPost && Array.isArray(cachedPost.mediaLinks) && cachedPost.mediaLinks.some((src, idx) => isPostMediaVideo(cachedPost, src, idx));
  if (hasVideo && typeof window.MMUNSurfaceCache?.recordLike === "function") {
    window.MMUNSurfaceCache.recordLike(postId, next.liked);
  }

  try {
    const response = await fetch(`/posts/${encodeURIComponent(postId)}/like`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: mainUser || null, action, score }),
    });
    const data = await response.json();
    if (data && typeof data.likesCount === "number") {
      syncPostLikeUI(postId, Boolean(data.liked), data.likesCount, false, {
        likeScores: data.likeScores,
        userLikeScore: data.userLikeScore,
        dominantLikeScore: data.dominantLikeScore,
      });
    }
  } catch (err) {
    console.error("Failed to toggle post like:", err);
    syncPostLikeUI(postId, prev.liked, prev.likesCount, false, prev);
  }
}

function bindSharedPostLikeControl(postId, btn) {
  if (!btn) return;
  const wl = window.MMUNWeightedLike;
  const wrap = btn.closest(".mmun-wl-wrap");

  if (wl && wrap && typeof wl.bindPostLike === "function") {
    wl.bindPostLike(wrap, btn, {
      postId,
      getUsername: () => mainUser || null,
      getSnapshot: () => getPostLikeSnapshot(postId),
      onSound: (liked) => {
        if (liked) audioClick.play?.();
        else audioUnClick.play?.();
      },
      applyState: (state, animate) => {
        syncPostLikeUI(postId, Boolean(state.liked), state.likesCount, animate, state);
      },
      onAfterOptimistic: (next) => {
        const cachedPost = loadedPostsMap.get(String(postId));
        const hasVideo =
          cachedPost &&
          Array.isArray(cachedPost.mediaLinks) &&
          cachedPost.mediaLinks.some((src, idx) => isPostMediaVideo(cachedPost, src, idx));
        if (hasVideo && typeof window.MMUNSurfaceCache?.recordLike === "function") {
          window.MMUNSurfaceCache.recordLike(postId, next.liked);
        }
      },
    });
    return;
  }

  btn.addEventListener("click", function (e) {
    e.preventDefault();
    const snap = getPostLikeSnapshot(postId);
    if (snap.liked) sendWeightedPostLike(postId, "unlike", null, true);
    else sendWeightedPostLike(postId, "set", 1, true);
  });
}

function attachLikeListeners(post) {
  const btn = post.querySelector(".like-btn");
  if (!btn) return;
  bindSharedPostLikeControl(btn.dataset.postId, btn);
}


function attachShareListeners(post) {
  const button = post.querySelector(".share-btn");
  if (!button) return;

  button.addEventListener("click", async function (e) {
    e.preventDefault();

    const postId = String(this.dataset.postId || "").trim();
    const postDesc = String(this.dataset.postDesc || "").trim();
    const authorName = String(this.dataset.postAuthor || "").trim();
    const shareTitle = postDesc
      ? postDesc.slice(0, 72)
      : authorName
      ? `${authorName}'s post on MMUN`
      : "Check out this post on MMUN!";
    const shareText = postDesc
      ? `${authorName ? `${authorName}: ` : ""}${postDesc.slice(0, 110)}`
      : "Check out this post on MMUN";
    const postUrl = this.dataset.postUrl || `${window.location.origin}/modern/post/${encodeURIComponent(postId)}`;

    if (window.MMUNShare && postId) {
      await window.MMUNShare.shareItem({
        type: "post",
        id: postId,
        title: shareTitle,
        text: shareText,
        fallbackPath: `/modern/post/${encodeURIComponent(postId)}`,
        triggerEl: this,
      });
      return;
    }

    if (window.AndroidInterface && typeof window.AndroidInterface.shareContent === "function") {
      try {
        window.AndroidInterface.shareContent(shareTitle, postUrl);
        return;
      } catch {}
    }

    if (navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: postUrl,
        });
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
      }
    }

    if (typeof fallbackCopyLink === "function") {
      fallbackCopyLink(postUrl);
    } else if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(postUrl);
    }
  });
}

function attachCommentLikeListeners(btnId) {
  const btnClicked = document.getElementById(`${btnId}`)
  if(!btnClicked){
    return
  }
  btnClicked.addEventListener("click", async function () {
      const commentId = this.dataset.commentId;
      const countEl = this.querySelector(".like-count");
      const svg = this.querySelector("svg");
      const currentUser = JSON.parse(localStorage.getItem("mainUser")) || "";

      const wasLiked = this.classList.contains("liked");
      const nowLiked = !wasLiked;

      this.classList.toggle("liked", nowLiked);
      this.style.color = nowLiked ? "#ef4444" : "#64748b";
      svg.setAttribute("fill", nowLiked ? "currentColor" : "none");

      let newCount = parseInt(countEl.textContent) + (nowLiked ? 1 : -1);
      countEl.textContent = newCount;

      try {
        const res = await fetch(`/comments/${commentId}/like`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: currentUser || null }),
        });

        if (!res.ok) throw new Error("Failed");

        const data = await res.json();

        this.classList.toggle("liked", data.liked);
        this.style.color = data.liked ? "#ef4444" : "#64748b";
        svg.setAttribute("fill", data.liked ? "currentColor" : "none");
        countEl.textContent = data.likesCount;
      } catch (err) {
        console.error(err);
        this.classList.toggle("liked", wasLiked);
        this.style.color = wasLiked ? "#ef4444" : "#64748b";
        svg.setAttribute("fill", wasLiked ? "currentColor" : "none");
        countEl.textContent =
          parseInt(countEl.textContent) + (wasLiked ? 1 : -1);
      }
    });
}

function fallbackCopyLink(url) {
  navigator.clipboard
    .writeText(url)
    .then(() => {
      // Show nice feedback
      const originalText = event.target.innerHTML;
      event.target.innerHTML = "Link Copied! ✓";
      event.target.style.color = "#4CAF50";

      setTimeout(() => {
        event.target.innerHTML = originalText;
        event.target.style.color = "";
      }, 2000);

    })
    .catch((err) => {
      console.error("Failed to copy: ", err);
    });
}

const savedPostIdsSet = new Set();
let savedPostIdsLoaded = false;

function syncSavedPostUI(postId, isSaved) {
  const pid = String(postId || "").trim();
  if (!pid) return;
  document.querySelectorAll(`.more-menu .save-post-btn[data-post-id="${pid}"]`).forEach((btn) => {
    btn.classList.toggle("is-active", isSaved);
    const icon = btn.querySelector(".material-symbols-outlined");
    const label = btn.querySelector(".save-label");
    if (icon) icon.textContent = isSaved ? "bookmark_added" : "bookmark";
    if (label) label.textContent = isSaved ? "Saved" : "Save post";
  });
  document.querySelectorAll(`.reel-slide[data-post-id="${pid}"] .reel-save-btn`).forEach((btn) => {
    btn.classList.toggle("is-saved", isSaved);
    btn.dataset.saved = String(isSaved);
    const icon = btn.querySelector(".material-symbols-outlined");
    const count = btn.querySelector(".reel-save-label");
    if (icon) icon.textContent = isSaved ? "bookmark" : "bookmark_border";
    const savePath = btn.querySelector(".mmun-pad-save-path");
    if (savePath) savePath.setAttribute("fill", isSaved ? "#ffffff" : "none");
    if (count) count.textContent = isSaved ? "Saved" : "Save";
  });
}

async function ensureSavedPostIdsLoaded() {
  if (savedPostIdsLoaded) return;
  savedPostIdsLoaded = true;
  try {
    const res = await fetch("/posts/saved/ids", { credentials: "same-origin" });
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data?.savedIds)) {
      data.savedIds.forEach((id) => savedPostIdsSet.add(String(id)));
      document.querySelectorAll(".more-menu .save-post-btn, .reel-slide .reel-save-btn").forEach((btn) => {
        const pid = String(btn.dataset.postId || "");
        syncSavedPostUI(pid, savedPostIdsSet.has(pid));
      });
    }
  } catch {
    // Non-blocking
  }
}

function escapePostHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function setupPostDescriptionToggle(post) {
  if (!post) return;
  const descEl = post.querySelector(".desc-text");
  const seeMoreBtn = post.querySelector(".see-more");
  if (!descEl || !seeMoreBtn) return;

  const text = (descEl.textContent || "").trim();
  if (!text) {
    descEl.classList.add("hidden");
    seeMoreBtn.classList.add("hidden");
    return;
  }

  descEl.classList.remove("hidden");
  const isExpanded = descEl.classList.contains("is-expanded");
  if (!isExpanded) {
    descEl.classList.add("is-clamped");
  }

  const overflows =
    isExpanded ||
    (descEl.clientHeight > 0 && descEl.scrollHeight > descEl.clientHeight + 4) ||
    text.length > 140 ||
    text.split(/\r?\n/).length > 3;

  seeMoreBtn.classList.toggle("hidden", !overflows);
  seeMoreBtn.textContent = isExpanded ? "Show less" : "Read more";
  seeMoreBtn.setAttribute("aria-expanded", String(isExpanded));

  if (seeMoreBtn.dataset.bound !== "1") {
    seeMoreBtn.dataset.bound = "1";
    seeMoreBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const nextExpanded = !descEl.classList.contains("is-expanded");
      descEl.classList.toggle("is-expanded", nextExpanded);
      descEl.classList.toggle("is-clamped", !nextExpanded);
      seeMoreBtn.textContent = nextExpanded ? "Show less" : "Read more";
      seeMoreBtn.setAttribute("aria-expanded", String(nextExpanded));
    });
  }
}

function refreshPostReadMoreButtons() {
  document.querySelectorAll(".POST-ITEM").forEach((card) => {
    setupPostDescriptionToggle(card);
  });
}

function bindGlobalMoreMenuClose() {
  if (window._mmunMoreMenuOutsideBound) return;
  window._mmunMoreMenuOutsideBound = true;
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".more-wrapper")) {
      document.querySelectorAll(".more-menu").forEach((menu) => {
        menu.style.display = "none";
        const reasonBox = menu.querySelector(".more-menu-report-reasons");
        if (reasonBox) reasonBox.classList.add("hidden");
      });
    }
  });
}

function attachMoreMenuListeners(post) {
  bindGlobalMoreMenuClose();
  setupPostDescriptionToggle(post);

  const btn = post.querySelector(".more-btn");
  const menu = post.querySelector(".more-menu");
  if (!btn || !menu) return;

  const postId = String(menu.dataset.postId || post.dataset.postId || "").trim();
  const cached = loadedPostsMap.get(postId) || {};
  const authorName = String(
    cached.fromName || post.querySelector(".POST-HEADER strong")?.textContent || "",
  ).trim();

  btn.addEventListener("click", function (e) {
    e.stopPropagation();
    const isOpening = menu.style.display !== "block";
    document.querySelectorAll(".more-menu").forEach((m) => {
      m.style.display = "none";
      const rb = m.querySelector(".more-menu-report-reasons");
      if (rb) rb.classList.add("hidden");
    });
    if (isOpening) {
      menu.style.display = "block";
    }
  });

  const saveBtn = menu.querySelector(".save-post-btn");
  if (saveBtn) {
    saveBtn.addEventListener("click", async function (e) {
      e.stopPropagation();
      menu.style.display = "none";
      try {
        const res = await fetch(`/posts/${encodeURIComponent(postId)}/save`, {
          method: "POST",
          credentials: "same-origin",
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || "Could not save post");
        const isSaved = Boolean(data.saved);
        if (isSaved) savedPostIdsSet.add(postId);
        else savedPostIdsSet.delete(postId);

        syncSavedPostUI(postId, isSaved);
        showSaveToast(isSaved ? "Post saved to your collection" : "Removed from saved posts");
      } catch (err) {
        showSaveToast(err.message || "Could not update saved state", true);
      }
    });
  }

  const menuShareBtn = menu.querySelector(".menu-share-btn");
  if (menuShareBtn) {
    menuShareBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      menu.style.display = "none";
      post.querySelector(".share-btn")?.click();
    });
  }

  const copyLinkBtn = menu.querySelector(".copy-link-btn");
  if (copyLinkBtn) {
    copyLinkBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      menu.style.display = "none";
      const desc = String(cached.description || "").trim();
      if (window.MMUNShare?.copyLink) {
        await window.MMUNShare.copyLink({
          type: "post",
          id: postId,
          title: desc ? desc.slice(0, 72) : `${authorName}'s post on MMUN`,
        });
      }
    });
  }

  const viewAuthorBtn = menu.querySelector(".view-author-btn");
  if (viewAuthorBtn) {
    viewAuthorBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      menu.style.display = "none";
      if (authorName) visitUser(authorName, viewAuthorBtn);
    });
  }

  const editBtn = menu.querySelector(".edit-post-btn");
  if (editBtn) {
    editBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      menu.style.display = "none";
      const descWrap = post.querySelector(".POST-DESCRIPTION");
      const descEl = post.querySelector(".desc-text");
      const seeMoreEl = post.querySelector(".see-more");
      if (!descWrap || !descEl || descWrap.querySelector(".post-edit-caption-box")) return;

      const currentDesc = String(cached.description ?? descEl.textContent ?? "").trim();
      descEl.classList.add("hidden");
      if (seeMoreEl) seeMoreEl.classList.add("hidden");

      const editBox = document.createElement("div");
      editBox.className = "post-edit-caption-box";
      editBox.innerHTML = `
        <textarea class="post-edit-caption-input" maxlength="2500" placeholder="Write a caption...">${escapePostHtml(currentDesc)}</textarea>
        <div class="post-edit-caption-actions">
          <button type="button" class="post-edit-btn post-edit-cancel">Cancel</button>
          <button type="button" class="post-edit-btn post-edit-save">Save changes</button>
        </div>
      `;
      descWrap.appendChild(editBox);

      const textarea = editBox.querySelector(".post-edit-caption-input");
      const cancelBtn = editBox.querySelector(".post-edit-cancel");
      const saveEditBtn = editBox.querySelector(".post-edit-save");
      textarea?.focus();

      cancelBtn?.addEventListener("click", () => {
        editBox.remove();
        setupPostDescriptionToggle(post);
      });

      saveEditBtn?.addEventListener("click", async () => {
        const nextVal = String(textarea?.value || "").trim();
        saveEditBtn.disabled = true;
        saveEditBtn.textContent = "Saving...";
        try {
          const res = await fetch(`/posts/${encodeURIComponent(postId)}`, {
            method: "PATCH",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ description: nextVal }),
          });
          const data = await res.json();
          if (!res.ok || !data.success) throw new Error(data.error || "Could not update caption");

          const updatedDesc = String(data.description || "");
          descEl.textContent = updatedDesc;
          if (loadedPostsMap.has(postId)) {
            loadedPostsMap.get(postId).description = updatedDesc;
          }
          document.querySelectorAll(`.reel-slide[data-post-id="${postId}"] .reel-caption`).forEach((cap) => {
            cap.textContent = updatedDesc;
          });
          editBox.remove();
          setupPostDescriptionToggle(post);
          showSaveToast("Post caption updated");
        } catch (err) {
          saveEditBtn.disabled = false;
          saveEditBtn.textContent = "Save changes";
          showSaveToast(err.message || "Update failed", true);
        }
      });
    });
  }

  const deleteBtn = menu.querySelector(".delete-post-btn");
  if (deleteBtn) {
    let armedTimer = null;
    deleteBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (deleteBtn.dataset.armed !== "1") {
        deleteBtn.dataset.armed = "1";
        const label = deleteBtn.querySelector(".delete-label");
        if (label) label.textContent = "Tap again to delete";
        clearTimeout(armedTimer);
        armedTimer = setTimeout(() => {
          deleteBtn.dataset.armed = "";
          if (label) label.textContent = "Delete post";
        }, 3500);
        return;
      }

      clearTimeout(armedTimer);
      deleteBtn.disabled = true;
      try {
        const res = await fetch(`/posts/${encodeURIComponent(postId)}`, {
          method: "DELETE",
          credentials: "same-origin",
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || "Failed to delete post");

        menu.style.display = "none";
        loadedPostsMap.delete(postId);
        document.querySelectorAll(`.reel-slide[data-post-id="${postId}"]`).forEach((s) => s.remove());
        post.style.transition = "opacity 0.2s ease, transform 0.2s ease";
        post.style.opacity = "0";
        post.style.transform = "scale(0.98)";
        setTimeout(() => post.remove(), 200);
        showSaveToast("Post deleted");
      } catch (err) {
        deleteBtn.disabled = false;
        showSaveToast(err.message || "Could not delete post", true);
      }
    });
  }

  const hideBtn = menu.querySelector(".hide-post-btn");
  if (hideBtn) {
    hideBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      menu.style.display = "none";
      if (postId) recordViewedPostIds([postId]);
      post.style.transition = "opacity 0.2s ease, transform 0.2s ease";
      post.style.opacity = "0";
      post.style.transform = "scale(0.98)";
      setTimeout(() => post.remove(), 200);
      showSaveToast("Post hidden from your feed");
    });
  }

  const reportBtn = menu.querySelector(".report-post-btn");
  const reportReasonsBox = menu.querySelector(".more-menu-report-reasons");
  if (reportBtn && reportReasonsBox) {
    reportBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      reportReasonsBox.classList.toggle("hidden");
    });

    reportReasonsBox.querySelectorAll("[data-report-reason]").forEach((reasonBtn) => {
      reasonBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const reason = reasonBtn.dataset.reportReason || "Inappropriate content";
        menu.style.display = "none";
        reportReasonsBox.classList.add("hidden");
        try {
          const res = await fetch(`/posts/${encodeURIComponent(postId)}/report`, {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reason }),
          });
          const data = await res.json();
          if (!res.ok || !data.success) throw new Error(data.error || "Could not send report");
          showSaveToast(data.message || "Report submitted");
        } catch (err) {
          showSaveToast(err.message || "Failed to submit report", true);
        }
      });
    });
  }
}

function openClickedUser(el, username) {
  localStorage.setItem("forUsClicked", username);
  localStorage.setItem("pointerdown", username);
  openForeignUserOverlay(username);
}

function showSaveToast(message = "Post saved to your collection", isError = false) {
  const existing = document.querySelector(".save-toast");
  if (existing) existing.remove();

  const toast = document.createElement("div");
  toast.className = "save-toast";
  if (isError) toast.style.background = "#dc2626";
  toast.innerHTML = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>
    </svg>
    <span>${escapePostHtml(message)}</span>
  `;

  document.body.appendChild(toast);
  setTimeout(() => toast.classList.add("show"), 10);
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 350);
  }, 2400);
}

const INITIAL_POST_PAGE_SIZE = 6;
const NEXT_POST_PAGE_SIZE = 8;
const MAX_LOCAL_SEEN_HISTORY = 180;
const SEEN_HISTORY_KEY = `mmun_seen_posts_${String(mainUser || "guest").trim()}`;
let postsBannerInterval = null;
let postsSeenFlushTimer = null;
let pendingSeenToFlush = [];
let postsViewObserver = null;
let renderedPostIndexCounter = 0;
const loadedPostsMap = new Map();
const postsFeedState = {
  seenIds: [],
  seenSet: new Set(),
  hasMore: true,
  loading: false,
};

function isPostMediaVideo(postData, src, index) {
  if (
    postData &&
    Array.isArray(postData.mediaTypes) &&
    String(postData.mediaTypes[index] || "").toLowerCase() === "video"
  ) {
    return true;
  }
  return /\.(mp4|webm|ogg|mov|m4v)(\?.*)?$/i.test(String(src || ""));
}

function getCrossSessionSeenIds() {
  try {
    const raw = localStorage.getItem(SEEN_HISTORY_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.slice(-MAX_LOCAL_SEEN_HISTORY) : [];
  } catch {
    return [];
  }
}

function recordViewedPostIds(ids) {
  if (!Array.isArray(ids) || !ids.length) return;
  const existing = getCrossSessionSeenIds();
  const merged = [...existing];
  const set = new Set(existing);
  let added = false;

  for (const id of ids) {
    const s = String(id || "").trim();
    if (!s || set.has(s)) continue;
    set.add(s);
    merged.push(s);
    pendingSeenToFlush.push(s);
    added = true;
  }

  if (!added) return;
  try {
    localStorage.setItem(
      SEEN_HISTORY_KEY,
      JSON.stringify(merged.slice(-MAX_LOCAL_SEEN_HISTORY))
    );
  } catch {
    // ignore storage quota issues
  }

  clearTimeout(postsSeenFlushTimer);
  postsSeenFlushTimer = setTimeout(() => {
    flushSeenPostsToServer(false);
  }, 1500);
}

function flushSeenPostsToServer(useBeacon = false) {
  if (!pendingSeenToFlush.length) return;
  const batch = [...new Set(pendingSeenToFlush)].slice(0, 40);
  pendingSeenToFlush = pendingSeenToFlush.slice(batch.length);

  if (useBeacon && typeof navigator.sendBeacon === "function") {
    try {
      const blob = new Blob([JSON.stringify({ postIds: batch })], {
        type: "application/json",
      });
      navigator.sendBeacon("/feed/posts/seen", blob);
      return;
    } catch {
      // fallback to fetch below
    }
  }

  fetch("/feed/posts/seen", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ postIds: batch }),
    keepalive: useBeacon,
  }).catch(() => {});
}

function observePostVisibility(postEl) {
  if (!postEl || typeof IntersectionObserver === "undefined") return;
  if (!postsViewObserver) {
    postsViewObserver = new IntersectionObserver(
      (entries) => {
        if (!postsSection || getComputedStyle(postsSection).display === "none") {
          return;
        }
        const newlyViewed = [];
        for (const entry of entries) {
          if (entry.isIntersecting && entry.target?.dataset?.postId) {
            newlyViewed.push(entry.target.dataset.postId);
            postsViewObserver.unobserve(entry.target);
          }
        }
        if (newlyViewed.length) {
          recordViewedPostIds(newlyViewed);
        }
      },
      { root: null, threshold: 0.4 }
    );
  }
  postsViewObserver.observe(postEl);
}

function observeVisiblePostsForHistory() {
  if (!postsSection || getComputedStyle(postsSection).display === "none") return;
  const cards = postsContainer.querySelectorAll(".POST-ITEM[data-post-id]");
  const newlyViewed = [];
  for (const card of cards) {
    const rect = card.getBoundingClientRect();
    if (rect.bottom > 0 && rect.top < window.innerHeight) {
      newlyViewed.push(card.dataset.postId);
    }
  }
  if (newlyViewed.length) recordViewedPostIds(newlyViewed);
}

window.addEventListener("pagehide", () => flushSeenPostsToServer(true));
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    flushSeenPostsToServer(true);
  }
});

function createPostElement(postData, eagerImages = false, postIndex = 99) {
  const isTopVisiblePost = Boolean(eagerImages) && postIndex < 3;
  const post = document.createElement("div");
  post.classList.add("POST-ITEM");
  const postId = postData._id;
  post.dataset.postId = postId;

  const commentCount = Number(
    postData.commentCount ??
      (Array.isArray(postData.comments) ? postData.comments.length : 0)
  );

  let mediaArray = [];
  if (Array.isArray(postData.mediaLinks))
    mediaArray = postData.mediaLinks.filter(Boolean);
  else if (
    typeof postData.mediaLinks === "string" &&
    postData.mediaLinks.trim()
  )
    mediaArray = [postData.mediaLinks.trim()];
  else if (Array.isArray(postData.mediaLink))
    mediaArray = postData.mediaLink.filter(Boolean);
  else if (
    typeof postData.mediaLink === "string" &&
    postData.mediaLink.trim()
  )
    mediaArray = [postData.mediaLink.trim()];

  loadedPostsMap.set(String(postId), {
    ...postData,
    _id: String(postId),
    commentCount,
    mediaLinks: mediaArray,
    mediaTypes: Array.isArray(postData.mediaTypes) ? postData.mediaTypes : [],
    mediaPosters: Array.isArray(postData.mediaPosters) ? postData.mediaPosters : [],
    mediaHlsLinks: Array.isArray(postData.mediaHlsLinks) ? postData.mediaHlsLinks : [],
    mediaVariantStreams: Array.isArray(postData.mediaVariantStreams) ? postData.mediaVariantStreams : [],
    likes: postData.likes ?? postData.likesCount ?? 0,
    likesCount: postData.likesCount ?? postData.likes ?? 0,
    likeScores: Array.isArray(postData.likeScores) ? [...postData.likeScores] : [0, Number(postData.likes ?? postData.likesCount ?? 0) || 0, 0],
    userLikeScore: Number(postData.userLikeScore || 0),
    dominantLikeScore: Number(postData.dominantLikeScore || 1),
    likedBy: Array.isArray(postData.likedBy) ? [...postData.likedBy] : [],
  });

  const soundOn = typeof window.MMUNVideoSound?.get === "function" ? window.MMUNVideoSound.get() : false;

  let mediaHTML = "";
  const mediaCount = mediaArray.length;
  if (mediaCount > 0) {
    const visibleMedia = mediaArray.slice(0, 4);
    const extra = mediaCount - 4;
    const isOneMedia = mediaArray.length === 1;

    const isMultiMedia = mediaCount >= 2;
    let bgMediaUrl = "";
    if (isMultiMedia) {
      for (let i = mediaArray.length - 1; i >= 0; i -= 1) {
        const candidate = mediaArray[i];
        if (!isPostMediaVideo(postData, candidate, i)) {
          bgMediaUrl = String(candidate || "").trim();
          break;
        }
      }
      if (!bgMediaUrl && Array.isArray(postData.mediaPosters)) {
        const posterCandidate = postData.mediaPosters.find(Boolean);
        if (posterCandidate) bgMediaUrl = String(posterCandidate).trim();
      }
    }
    const safeCssBgUrl = bgMediaUrl ? bgMediaUrl.replace(/["'()\\]/g, "\\$&") : "";
    const fbMediaStyle = safeCssBgUrl ? ` style="background-image:url('${escapePostHtml(safeCssBgUrl)}')"` : "";
    const bgImgMarkup = bgMediaUrl
      ? `<img class="fb-media-bg" src="${escapePostHtml(bgMediaUrl)}" alt="" loading="lazy" decoding="async" fetchpriority="low" aria-hidden="true" />`
      : "";

    mediaHTML = `
      <div class="fb-media media-${Math.min(mediaCount, 4)}${isMultiMedia ? " is-multi-media" : ""}"${fbMediaStyle}>
        ${bgImgMarkup}
        ${visibleMedia
          .map((src, index) => {
            const isLast = index === 3 && extra > 0;
            const itemIsVideo = isPostMediaVideo(postData, src, index);
            const isVideoClass = itemIsVideo ? "video-1" : "video-n";
            const posterUrl = itemIsVideo
              ? escapePostHtml(
                  (Array.isArray(postData.mediaPosters) && postData.mediaPosters[index]) ||
                    `/api/reels/poster?postId=${encodeURIComponent(String(postId))}&index=${index}`,
                )
              : "";
            const hlsCandidate =
              itemIsVideo &&
              Array.isArray(postData.mediaHlsLinks) &&
              postData.mediaHlsLinks[index]
                ? String(postData.mediaHlsLinks[index]).trim()
                : "";
            const effectiveVideoSrc = itemIsVideo && hlsCandidate ? hlsCandidate : src;
            const isM3u8Src = itemIsVideo && /\.m3u8(\?|$)/i.test(effectiveVideoSrc);
            const fallbackMp4Src = itemIsVideo && !/\.m3u8(\?|$)/i.test(src) ? src : "";
            return `
              <div class="media-box ${isOneMedia ? `borderNone ${isVideoClass}` : ""} ${isLast ? "dark" : ""}">
                ${
                  itemIsVideo
                    ? `<div class="feed-video-stage">
                        <div class="feed-video-loader loads" style="display:none;">
                          <div class="loadB"></div>
                        </div>
                        <video class="feed-post-video ${isOneMedia ? "oneMedia" : "notOneMedia"}" ${isM3u8Src ? `data-hls-src="${escapePostHtml(effectiveVideoSrc)}"` : `data-video-src="${escapePostHtml(effectiveVideoSrc)}"`} ${fallbackMp4Src ? `data-fallback-src="${escapePostHtml(fallbackMp4Src)}"` : ""} poster="${posterUrl}" playsinline webkit-playsinline x5-playsinline muted preload="none" loop data-index="${index}" data-post-id="${postId}"></video>
                        <div class="feed-video-overlay-actions">
                          <button type="button" class="feed-video-ctrl-btn feed-video-mute-btn" aria-label="Toggle video sound" title="Mute or unmute">
                            <span class="material-symbols-outlined">${soundOn ? "volume_up" : "volume_off"}</span>
                          </button>
                          <button type="button" class="feed-video-ctrl-btn feed-video-open-reels-btn" aria-label="Watch in Reels" title="Watch in Reels">
                            <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/visibility.svg)" data-icon="open_in_full" aria-hidden="true"></span>
                          </button>
                        </div>
                        <div class="mmun-timeline-wrap">
                          <div class="mmun-timeline-row">
                            <div class="mmun-timeline" role="slider" aria-label="Video timeline">
                              <div class="mmun-timeline-track">
                                <div class="mmun-timeline-buffer"></div>
                                <div class="mmun-timeline-played"></div>
                                <div class="mmun-timeline-thumb"></div>
                              </div>
                            </div>
                            <span class="mmun-timeline-time">0:00 / 0:00</span>
                            <span class="mmun-buffer-stat" title="Preloaded buffer">0% buf</span>
                          </div>
                        </div>
                      </div>`
                    : `<img src="${escapePostHtml(src)}" data-index="${index}" data-full="true" alt="Post media ${index + 1}" onclick="openMediaViewer(this)" loading="${isTopVisiblePost ? "eager" : "lazy"}" fetchpriority="${isTopVisiblePost ? "high" : "low"}" decoding="async"/>`
                }
                ${isLast ? `<div class="media-overlay">+${extra}</div>` : ""}
              </div>
            `;
          })
          .join("")}
      </div>
    `;
  }

  const wl = window.MMUNWeightedLike;
  const rawLikes = postData.likes ?? postData.likesCount ?? 0;
  const likeScores = wl ? wl.normalizeScores(postData.likeScores, rawLikes) : [0, Number(rawLikes) || 0, 0];
  const likesCount = wl ? wl.getTotalScore(likeScores, 0) : Number(rawLikes) || 0;
  const likedByList = Array.isArray(postData.likedBy) ? postData.likedBy : [];
  const isLiked = Number(postData.userLikeScore || 0) > 0 || likedByList.includes(mainUser);
  const userLikeScore = Number(postData.userLikeScore || (isLiked ? 1 : 0));
  const dominantLikeScore = Number(postData.dominantLikeScore || (wl ? wl.getDominantScore(likeScores, likesCount) : 1));
  const displayLikeScore = isLiked && (userLikeScore === 5 || userLikeScore === 3) ? userLikeScore : dominantLikeScore;
  const domHeartSrc = wl ? wl.getHeartSrc(displayLikeScore, true) : "/Assets/MMUN-red-heart-svg.svg";
  const domClass = wl
    ? wl.getScoreClass(isLiked, displayLikeScore)
    : isLiked
      ? displayLikeScore === 5
        ? "is-wl-green"
        : displayLikeScore === 3
          ? "is-wl-blue"
          : "is-wl-red"
      : "";
  const wlTopOpt = wl ? wl.renderOptionMarkup(5, "floating") : "";
  const wlBotOpt = wl ? wl.renderOptionMarkup(3, "floating") : "";
  const hypeText = isLiked ? "LIKED" : "LIKE";
  const safeAuthor = String(postData.fromName || "").replace(/'/g, "\\'");
  const authorLabel = escapePostHtml(postData.fromName || "Unknown");
  const rawDescription = String(postData.description || "").trim();
  const isOwner = String(postData.fromName || "").trim().toLowerCase() === String(mainUser || "").trim().toLowerCase();
  const isSaved = savedPostIdsSet.has(String(postId));

  post.innerHTML = `
    <div class="POST-HEADER" onclick="visitUser('${safeAuthor}',this)"
         style="display:flex;align-items:center;padding:10px 15px;">
      <img class="profileImg" src="${postData.fromPic || "/default-avatar.png"}" alt="${authorLabel}" loading="${isTopVisiblePost ? "eager" : "lazy"}" decoding="async" fetchpriority="${isTopVisiblePost ? "high" : "low"}">
      <div>
        <strong>${authorLabel}</strong><br>
        <small style="color:#aaa;">${postData.date || postData.createdAt ? timeAgo(postData.date || postData.createdAt) : "Just now"}</small>
      </div>
    </div>

    <div class="POST-DESCRIPTION">
      <p class="desc-text ${rawDescription ? "is-clamped" : "hidden"}">${escapePostHtml(rawDescription)}</p>
      <button type="button" class="see-more hidden" aria-expanded="false">Read more</button>
    </div>

    <div class="POST-MEDIA" data-post-id="${postId}">
      ${mediaHTML}
      <div class="media-viewer hidden">
        <span class="nav left" onclick="navigateMedia(-1)">❮</span>
        <img class="viewer-img" alt="Full screen media" />
        <span class="nav right" onclick="navigateMedia(1)">❯</span>
        <span class="close-viewer" onclick="closeMediaViewer()">✕</span>
      </div>
    </div>

    <div class="POST-ACTIONS">
      <div class="mmun-wl-wrap">
        ${wlTopOpt}
        <button class="like-btn ${isLiked ? "liked" : ""} ${domClass}"
                data-post-id="${postId}"
                data-liked="${isLiked}"
                data-user-score="${userLikeScore}"
                data-dominant-score="${dominantLikeScore}"
                data-like-scores="${escapePostHtml(JSON.stringify(likeScores))}"
                style="display:flex; align-items:center; gap:5px;">
          ${wl && typeof wl.renderHeartSvg === "function" ? wl.renderHeartSvg() : `<img class="truelikedImg ${isLiked ? "" : "hidden"}" src="${domHeartSrc}" alt="" /><img class="falselikedImg ${isLiked ? "hidden" : ""}" src="/Assets/MMUN-white-heart-svg.svg" alt="" />`}
          <span class="hypeText">${hypeText}</span><span class="pLikesCount" style="padding-right: 3px">${likesCount}</span>
        </button>
        ${wlBotOpt}
      </div>

      <button class="comment-btn" style="display:flex;align-items:center;gap:5px;">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z"></path>
        </svg>
        Insights <span class="comment-count">${commentCount}</span>
      </button>

      <button class="share-btn" data-post-id="${postId}" data-post-author="${String(postData.fromName || "").replace(/"/g, "&quot;")}" data-post-desc="${String(postData.description || "").slice(0, 120).replace(/"/g, "&quot;")}" data-post-url="${window.location.origin}/modern/post/${postId}/${encodeURIComponent(String(postData.description || postData.fromName || "mmun-post").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "mmun-post")}" title="Share this post" style="display:flex;align-items:center;gap:5px;border:none;background:none;cursor:pointer;padding:5px;">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="18" cy="5" r="3"></circle>
          <circle cx="6" cy="12" r="3"></circle>
          <circle cx="18" cy="19" r="3"></circle>
          <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
          <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
        </svg>
        <span>Share</span>
      </button>

      <div class="more-wrapper" style="position: relative;">
        <button type="button" class="more-btn" data-post-id="${postId}" aria-label="Post options" style="font-size:18px;background:none;border:none;color:#aaa;cursor:pointer;padding:6px 10px;">•••</button>
        <div class="more-menu" data-post-id="${postId}">
          <button type="button" class="more-menu-item save-post-btn ${isSaved ? "is-active" : ""}" data-post-id="${postId}">
            <span class="material-symbols-outlined">${isSaved ? "bookmark_added" : "bookmark"}</span>
            <span class="save-label">${isSaved ? "Saved" : "Save post"}</span>
          </button>
          <button type="button" class="more-menu-item menu-share-btn">
            <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/share.svg)" data-icon="share" aria-hidden="true"></span>
            <span>Share post</span>
          </button>
          <button type="button" class="more-menu-item copy-link-btn">
            <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/link.svg)" data-icon="link" aria-hidden="true"></span>
            <span>Copy link</span>
          </button>
          <button type="button" class="more-menu-item view-author-btn">
            <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/person.svg)" data-icon="person" aria-hidden="true"></span>
            <span>View ${authorLabel}</span>
          </button>
          <div class="more-menu-divider"></div>
          ${
            isOwner
              ? `<button type="button" class="more-menu-item edit-post-btn">
                  <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/edit.svg)" data-icon="edit" aria-hidden="true"></span>
                  <span>Edit caption</span>
                </button>
                <button type="button" class="more-menu-item delete-post-btn is-danger">
                  <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/delete.svg)" data-icon="delete" aria-hidden="true"></span>
                  <span class="delete-label">Delete post</span>
                </button>`
              : `<button type="button" class="more-menu-item hide-post-btn">
                  <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/visibility.svg)" data-icon="visibility_off" aria-hidden="true"></span>
                  <span>Hide post</span>
                </button>
                <button type="button" class="more-menu-item report-post-btn is-danger">
                  <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/flag.svg)" data-icon="flag" aria-hidden="true"></span>
                  <span>Report post</span>
                </button>
                <div class="more-menu-report-reasons hidden">
                  <div class="more-menu-report-title">Select reason</div>
                  <button type="button" class="more-menu-item" data-report-reason="Spam or scam">Spam or scam</button>
                  <button type="button" class="more-menu-item" data-report-reason="Harassment or abuse">Harassment or abuse</button>
                  <button type="button" class="more-menu-item" data-report-reason="Misleading information">Misleading info</button>
                  <button type="button" class="more-menu-item" data-report-reason="Inappropriate content">Inappropriate</button>
                </div>`
          }
        </div>
      </div>
    </div>
  `;
  return post;
}

function warmUpcomingPostImages(fromIndex = 3, count = 4) {
  if (!postsContainer) return;
  const cards = postsContainer.querySelectorAll(".POST-ITEM");
  const end = Math.min(cards.length, fromIndex + count);
  for (let i = fromIndex; i < end; i += 1) {
    const firstImg = cards[i]?.querySelector(".media-box img");
    if (firstImg && firstImg.getAttribute("src")) {
      firstImg.loading = "eager";
      try {
        firstImg.fetchPriority = "low";
      } catch {}
    }
  }
}

function clampMediaAspectRatio(w, h, minRatio = 0.5625, maxRatio = 1.778) {
  const nw = Number(w || 0);
  const nh = Number(h || 0);
  if (!nw || !nh || !Number.isFinite(nw / nh)) return null;
  const clamped = Math.max(minRatio, Math.min(maxRatio, nw / nh));
  return `${clamped.toFixed(4)} / 1`;
}

function hydratePostMediaState(postEl) {
  if (!postEl) return;

  // Clean avatar fallback so broken profile pictures never overlap alt text
  postEl.querySelectorAll(".POST-HEADER .profileImg").forEach((avatar) => {
    if (avatar.dataset.mmunAvatarBound === "1") return;
    avatar.dataset.mmunAvatarBound = "1";
    avatar.addEventListener("error", () => {
      if (avatar.dataset.fallbackTried !== "1") {
        avatar.dataset.fallbackTried = "1";
        avatar.src = "/Assets/media/defaultProfile.png";
      }
    });
  });

  // Images: show gray shimmer until loaded, then adapt aspect ratio cleanly (single media only)
  postEl.querySelectorAll(".media-box img:not(.fb-media-bg)").forEach((img) => {
    const box = img.closest(".media-box");
    if (!box || img.dataset.mmunHydrated === "1") return;
    img.dataset.mmunHydrated = "1";
    const isSingle = Boolean(box.closest(".media-1"));

    const markLoaded = () => {
      box.classList.remove("is-media-error");
      box.classList.add("is-media-loaded");
      if (isSingle && img.naturalWidth > 0 && img.naturalHeight > 0) {
        const ar = clampMediaAspectRatio(img.naturalWidth, img.naturalHeight, 0.72, 1.9);
        if (ar) box.style.setProperty("--mmun-media-ar", ar);
      }
    };
    const markError = () => {
      box.classList.remove("is-media-loaded");
      box.classList.add("is-media-error");
    };

    if (img.complete) {
      if (img.naturalWidth > 0) markLoaded();
      else markError();
    } else {
      img.addEventListener("load", markLoaded, { once: true });
      img.addEventListener("error", markError, { once: true });
    }
  });

  // Videos: default safe 16:9 until poster or video metadata reveals true dimensions (16:9 stays 16:9, 9:16 expands smoothly)
  postEl.querySelectorAll(".media-box video").forEach((vid) => {
    const box = vid.closest(".media-box");
    const stage = vid.closest(".feed-video-stage");
    if (!box || vid.dataset.mmunHydrated === "1") return;
    vid.dataset.mmunHydrated = "1";
    const isSingle = Boolean(box.closest(".media-1"));

    const applyRatio = (w, h) => {
      if (!isSingle) return;
      const ar = clampMediaAspectRatio(w, h, 0.5625, 1.778);
      if (ar) {
        box.style.setProperty("--mmun-media-ar", ar);
        if (stage) stage.style.setProperty("--mmun-media-ar", ar);
      }
    };
    const markLoaded = () => {
      box.classList.add("is-media-loaded");
      if (stage) stage.classList.add("is-media-loaded");
    };

    const posterSrc = String(vid.getAttribute("poster") || "").trim();
    if (posterSrc && isSingle) {
      const probe = new Image();
      probe.decoding = "async";
      probe.onload = () => {
        if (probe.naturalWidth > 0 && probe.naturalHeight > 0 && !vid.videoWidth) {
          applyRatio(probe.naturalWidth, probe.naturalHeight);
        }
        markLoaded();
      };
      probe.src = posterSrc;
    }

    const onMeta = () => {
      if (vid.videoWidth > 0 && vid.videoHeight > 0) {
        applyRatio(vid.videoWidth, vid.videoHeight);
      }
      markLoaded();
    };
    if (vid.readyState >= 1) onMeta();
    vid.addEventListener("loadedmetadata", onMeta, { once: true });
    vid.addEventListener("loadeddata", markLoaded, { once: true });
    vid.addEventListener("canplay", markLoaded, { once: true });
    vid.addEventListener("playing", markLoaded, { once: true });
  });
}

function appendPostsBatch(posts, eagerImages = false) {
  const anchor =
    document.getElementById("postsScrollSentinel") ||
    document.getElementById("postsBottomLoader");
  const frag = document.createDocumentFragment();
  const createdEls = [];

  for (const postData of posts) {
    const idStr = String(postData._id || "");
    if (!idStr || postsFeedState.seenSet.has(idStr)) continue;
    postsFeedState.seenSet.add(idStr);
    postsFeedState.seenIds.push(idStr);

    const postIdx = renderedPostIndexCounter++;
    const el = createPostElement(postData, eagerImages, postIdx);
    frag.appendChild(el);
    createdEls.push({ el, postIdx });
  }

  if (anchor && anchor.parentNode === postsContainer) {
    postsContainer.insertBefore(frag, anchor);
  } else {
    postsContainer.appendChild(frag);
  }

  const topVisibleImgs = [];
  for (const { el, postIdx } of createdEls) {
    observeThis(el);
    hydratePostMediaState(el);
    observePostVisibility(el);
    attachLikeListeners(el);
    attachShareListeners(el);
    attachMoreMenuListeners(el);
    if (eagerImages && postIdx < 3) {
      el.querySelectorAll(".media-box img").forEach((img) => {
        if (!img.complete) topVisibleImgs.push(img);
      });
    }
  }

  if (eagerImages && createdEls.length > 0) {
    if (topVisibleImgs.length === 0) {
      warmUpcomingPostImages(3, 4);
    } else {
      let remaining = topVisibleImgs.length;
      let warmed = false;
      const onDone = () => {
        remaining -= 1;
        if (remaining <= 0 && !warmed) {
          warmed = true;
          warmUpcomingPostImages(3, 4);
        }
      };
      topVisibleImgs.forEach((img) => {
        img.addEventListener("load", onDone, { once: true });
        img.addEventListener("error", onDone, { once: true });
      });
      setTimeout(() => {
        if (!warmed) {
          warmed = true;
          warmUpcomingPostImages(3, 4);
        }
      }, 450);
    }
  } else if (!eagerImages && createdEls.length > 0) {
    warmUpcomingPostImages(createdEls[0].postIdx, 3);
  }

  if (typeof window._mmunSyncReelsSlides === "function") {
    window._mmunSyncReelsSlides();
  }
}

async function fetchMorePosts(isInitial = false) {
  ensureSavedPostIdsLoaded();
  if (postsFeedState.loading || !postsFeedState.hasMore) return;
  postsFeedState.loading = true;

  const bottomLoader = document.getElementById("postsBottomLoader");
  if (bottomLoader) bottomLoader.style.display = "flex";

  try {
    const res = await fetch("/feed/posts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        seenIds: postsFeedState.seenIds,
        seenHistory: getCrossSessionSeenIds(),
        limit: isInitial ? INITIAL_POST_PAGE_SIZE : NEXT_POST_PAGE_SIZE,
      }),
    });
    if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);

    const data = await res.json();
    const items = Array.isArray(data.items) ? data.items : [];
    postsFeedState.hasMore = Boolean(data.hasMore);

    if (items.length > 0) {
      appendPostsBatch(items, isInitial);
    } else if (isInitial) {
      const emptyMsg = document.createElement("div");
      emptyMsg.style.cssText = "color:#aaa;padding:24px;text-align:center;";
      emptyMsg.textContent = "No posts yet. Be the first to share!";
      if (bottomLoader && bottomLoader.parentNode === postsContainer) {
        postsContainer.insertBefore(emptyMsg, bottomLoader);
      } else {
        postsContainer.appendChild(emptyMsg);
      }
    }
  } catch (err) {
    console.error("Failed to load posts:", err);
    if (isInitial) {
      const errMsg = document.createElement("div");
      errMsg.className = "posts-load-error";
      errMsg.style.cssText = "color:#ff4444;padding:20px;text-align:center;";
      errMsg.textContent = "Failed to load posts. Please try again later.";
      postsContainer.appendChild(errMsg);
    }
  } finally {
    postsFeedState.loading = false;
    if (bottomLoader) bottomLoader.style.display = "none";
    if (isInitial) {
      setTimeout(() => maybeFetchMorePosts(), 250);
    } else {
      requestAnimationFrame(() => maybeFetchMorePosts());
    }
  }
}

let postsSentinelObserver = null;

function maybeFetchMorePosts() {
  if (!postsSection || getComputedStyle(postsSection).display === "none") return;
  if (postsFeedState.loading || !postsFeedState.hasMore) return;

  const sentinel = document.getElementById("postsScrollSentinel");
  if (sentinel) {
    const rect = sentinel.getBoundingClientRect();
    if (rect.top <= window.innerHeight + 2000) {
      fetchMorePosts(false);
      return;
    }
  }

  if (
    postsSection.scrollHeight > postsSection.clientHeight + 20 &&
    postsSection.scrollTop + postsSection.clientHeight >=
      postsSection.scrollHeight - 2000
  ) {
    fetchMorePosts(false);
  }
}

function observePostsSentinel() {
  const sentinel = document.getElementById("postsScrollSentinel");
  if (!sentinel || typeof IntersectionObserver === "undefined") return;
  if (postsSentinelObserver) postsSentinelObserver.disconnect();
  postsSentinelObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        maybeFetchMorePosts();
      }
    },
    { root: null, rootMargin: "0px 0px 2000px 0px", threshold: 0 }
  );
  postsSentinelObserver.observe(sentinel);
}

async function renderPosts() {
  savedPostsScrollY = 0;
  savedPostsScrollTop = 0;
  renderedPostIndexCounter = 0;
  loadedPostsMap.clear();
  if (typeof window._mmunResetReelsSlides === "function") {
    window._mmunResetReelsSlides();
  }
  postsFeedState.seenIds = [];
  postsFeedState.seenSet.clear();
  postsFeedState.hasMore = true;
  postsFeedState.loading = false;

  if (postsBannerInterval) {
    clearInterval(postsBannerInterval);
    postsBannerInterval = null;
  }

  postsContainer.innerHTML = `<div id="postsBanner" class="nothing">
          <div class="addItem" id="1"><a href="#">
            <img src="/Assets/banners/users.png" alt=""></a>
          </div>
          <div class="addItem" id="2">
           <a href="#"><img src="/Assets/banners/messages.png" alt=""></a>
          </div>
          <div class="addItem" id="3"><a href="#"><Img src="/Assets/banners/interests.png"></Img></a>
          </div>
          <div class="addItem" id="4">
           <a href="#"><img src="/Assets/banners/notics.png" alt=""></a>
          </div>
          <div class="addItem" id="5">
           <a href="#"><img src="/Assets/banners/jobs.png" alt=""></a>
          </div>
        </div>
        <div id="postsScrollSentinel" style="width:100%;height:1px;pointer-events:none;"></div>
        <div id="postsBottomLoader" class="loads" style="display:flex;width:100%;height:56px;justify-content:center;align-items:center;margin:12px 0;">
          <div class="loadB"></div>
        </div>`;

  observePostsSentinel();

  const postsBanner = document.getElementById("postsBanner");
  if (postsBanner) {
    postsBanner.style.display = menuOpen ? "none" : "flex";
    const items = postsBanner.children;
    let itemScrollIndex = 0;
    if (items.length > 0) {
      postsBannerInterval = setInterval(() => {
        if (
          postsSection.style.display === "none" ||
          postsBanner.style.display === "none"
        ) {
          return;
        }
        const scrollX = items[itemScrollIndex].offsetLeft;
        postsBanner.scrollTo({ left: scrollX, behavior: "smooth" });
        itemScrollIndex = (itemScrollIndex + 1) % items.length;
      }, 3000);
    }
  }

  postsSection.scrollTop = 0;
  await fetchMorePosts(true);
}

// Preload initial posts batch in the background right when homepage opens
renderPosts();

if (postsSection) {
  postsSection.addEventListener("scroll", maybeFetchMorePosts, { passive: true });
}
window.addEventListener("scroll", maybeFetchMorePosts, { passive: true });


const commentsDrawerState = {
  activePostId: "",
  sortMode: "top",
  replyParentId: "",
  replyToCommentId: "",
  replyToAuthor: "",
  expandedThreads: new Set(),
  highlightCommentId: "",
  submitting: false,
};

const commentDrawerCountEl = document.getElementById("commentDrawerCount");
const commentReplyBanner = document.getElementById("commentReplyBanner");
const commentReplyTargetLabel = document.getElementById("commentReplyTargetLabel");
const cancelCommentReply = document.getElementById("cancelCommentReply");
const commentQuickEmojis = document.getElementById("commentQuickEmojis");
const cmtDragHandle = document.getElementById("cmtDragHandle");
const reelsSectionEl = document.getElementById("reelsSection");

function syncPostCommentCounts(postId, count) {
  const id = String(postId || "").trim();
  if (!id) return;
  const safeCount = Math.max(0, Number(count) || 0);
  const cached = loadedPostsMap.get(id);
  if (cached) cached.commentCount = safeCount;
  document.querySelectorAll(`.POST-ITEM[data-post-id="${id}"] .comment-count`).forEach((el) => {
    el.textContent = safeCount;
  });
  document.querySelectorAll(`.reel-slide[data-post-id="${id}"] .reel-comment-count`).forEach((el) => {
    el.textContent = safeCount;
  });
  if (commentsDrawerState.activePostId === id && commentDrawerCountEl) {
    commentDrawerCountEl.textContent = String(safeCount);
  }
}

function formatCommentRichText(raw) {
  const escaped = escapePostHtml(raw || "");
  return escaped.replace(/(^|\s)@([A-Za-z0-9_.-]{2,32})/g, '$1<span class="cmt-mention mmun-profile-link" data-profile-user="$2" style="cursor:pointer;">@$2</span>');
}

function clearCommentReplyTarget() {
  commentsDrawerState.replyParentId = "";
  commentsDrawerState.replyToCommentId = "";
  commentsDrawerState.replyToAuthor = "";
  if (commentReplyBanner) commentReplyBanner.classList.add("hidden");
  if (newCommentP) newCommentP.placeholder = "Add a comment...";
}

function setCommentReplyTarget({ parentId, replyToCommentId, replyToAuthor }) {
  commentsDrawerState.replyParentId = String(parentId || replyToCommentId || "");
  commentsDrawerState.replyToCommentId = String(replyToCommentId || parentId || "");
  commentsDrawerState.replyToAuthor = String(replyToAuthor || "").trim();

  if (commentReplyTargetLabel) {
    commentReplyTargetLabel.textContent = `Replying to @${commentsDrawerState.replyToAuthor || "user"}`;
  }
  if (commentReplyBanner) {
    commentReplyBanner.classList.remove("hidden");
  }
  if (newCommentP) {
    newCommentP.placeholder = `Reply to @${commentsDrawerState.replyToAuthor || "user"}...`;
    newCommentP.focus();
  }
}

function syncSendCommentBtnState() {
  if (!sendCommentP || !newCommentP) return;
  const hasText = Boolean(newCommentP.value.trim());
  sendCommentP.disabled = !hasText || commentsDrawerState.submitting;
}

window.openPostCommentsDrawer = function openPostCommentsDrawer(postId) {
  const id = String(postId || "").trim();
  if (!id || !commentDrawerP) return;

  const isSamePost = commentsDrawerState.activePostId === id;
  commentsDrawerState.activePostId = id;
  commentDrawerP.dataset.activePostId = id;
  if (!isSamePost) {
    commentsDrawerState.expandedThreads.clear();
    clearCommentReplyTarget();
  }

  const inReels = document.body.dataset.reelsOpen === "1";
  commentDrawerP.classList.toggle("is-reels-mode", inReels);
  if (reelsSectionEl) {
    reelsSectionEl.classList.toggle("has-comments-open", inReels);
  }
  if (inReels && typeof window._mmunReelsClearWatchClean === "function") {
    window._mmunReelsClearWatchClean();
  }

  renderComments(id);
  commentDrawerP.classList.add("show");

  // On desktop Reels split-view, keep the reel stage interactive beside the docked drawer
  if (inReels && window.innerWidth >= 960) {
    if (overlay) overlay.style.display = "none";
  } else if (overlay) {
    overlay.style.display = "block";
  }
  document.body.style.overflow = "hidden";
  window.MMUNAndroid?.setSwipeRefreshEnabled(false);
};

if (postsContainer) {
  postsContainer.addEventListener("click", (e) => {
    const btn = e.target.closest(".comment-btn");
    if (!btn) return;
    const post = btn.closest(".POST-ITEM");
    if (!post) return;
    window.openPostCommentsDrawer(post.dataset.postId);
  });
}

const closePostComments = () => {
  if (!commentDrawerP) return;
  commentDrawerP.classList.remove("show");
  commentDrawerP.classList.remove("is-reels-mode");
  commentDrawerP.classList.remove("is-compact-comments");
  if (reelsSectionEl) reelsSectionEl.classList.remove("has-comments-open");
  if (overlay) overlay.style.display = "none";
  document.body.style.overflow = document.body.dataset.reelsOpen === "1" ? "hidden" : "auto";
  if (document.body.dataset.reelsOpen !== "1") {
    window.MMUNAndroid?.setSwipeRefreshEnabled(true);
  }
  if (document.body.dataset.reelsOpen === "1" && typeof window._mmunReelsScheduleWatchClean === "function") {
    window._mmunReelsScheduleWatchClean();
  }
};

if (closeCommentsP) {
  closeCommentsP.addEventListener("click", () => closePostComments());
}

if (overlay) {
  ["click", "wheel"].forEach((eventName) => {
    overlay.addEventListener(eventName, () => closePostComments());
  });
}

if (cancelCommentReply) {
  cancelCommentReply.addEventListener("click", () => clearCommentReplyTarget());
}

document.querySelectorAll(".cmt-sort-tab[data-cmt-sort]").forEach((tabBtn) => {
  tabBtn.addEventListener("click", () => {
    const nextSort = tabBtn.dataset.cmtSort === "newest" ? "newest" : "top";
    if (commentsDrawerState.sortMode === nextSort) return;
    commentsDrawerState.sortMode = nextSort;
    document.querySelectorAll(".cmt-sort-tab[data-cmt-sort]").forEach((btn) => {
      btn.classList.toggle("is-active", btn === tabBtn);
    });
    if (commentsDrawerState.activePostId) {
      renderComments(commentsDrawerState.activePostId);
    }
  });
});

if (commentQuickEmojis && newCommentP) {
  commentQuickEmojis.addEventListener("click", (e) => {
    const emojiBtn = e.target.closest(".cmt-emoji-btn");
    if (!emojiBtn) return;
    const emoji = emojiBtn.dataset.emoji || "";
    if (!emoji) return;
    const start = newCommentP.selectionStart ?? newCommentP.value.length;
    const end = newCommentP.selectionEnd ?? newCommentP.value.length;
    const val = newCommentP.value;
    newCommentP.value = `${val.slice(0, start)}${emoji}${val.slice(end)}`;
    const nextPos = start + emoji.length;
    newCommentP.focus();
    try {
      newCommentP.setSelectionRange(nextPos, nextPos);
    } catch {}
    syncSendCommentBtnState();
  });
}

if (newCommentP) {
  newCommentP.addEventListener("input", syncSendCommentBtnState);
  newCommentP.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (sendCommentP && !sendCommentP.disabled) {
        sendCommentP.click();
      }
    } else if (e.key === "Escape" && commentsDrawerState.replyToCommentId) {
      e.stopPropagation();
      clearCommentReplyTarget();
    }
  });
}

if (cmtDragHandle && commentDrawerP) {
  let dragStartY = 0;
  let dragging = false;
  cmtDragHandle.addEventListener("pointerdown", (e) => {
    if (commentDrawerP.classList.contains("is-reels-mode") && window.innerWidth >= 960) return;
    dragging = true;
    dragStartY = e.clientY;
    commentDrawerP.style.transition = "none";
  });
  window.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const delta = Math.max(0, e.clientY - dragStartY);
    commentDrawerP.style.transform = `translateY(${delta}px)`;
  });
  window.addEventListener("pointerup", (e) => {
    if (!dragging) return;
    dragging = false;
    commentDrawerP.style.transition = "";
    const delta = e.clientY - dragStartY;
    commentDrawerP.style.transform = "";
    if (delta > 110) closePostComments();
  });
}

if (!window._mmunCommentMoreCloseBound) {
  window._mmunCommentMoreCloseBound = true;
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".cmt-more-wrap")) {
      document.querySelectorAll(".cmt-actions-popover.open").forEach((pop) => {
        pop.classList.remove("open");
      });
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && commentDrawerP?.classList.contains("show")) {
      e.preventDefault();
      closePostComments();
    }
  });
}

function buildCommentItemNode(c, postId, isReply, threadParentId) {
  const node = document.createElement("div");
  node.className = `cmt-item${isReply ? " is-reply" : ""}${
    commentsDrawerState.highlightCommentId === c._id ? " is-just-added" : ""
  }`;
  node.dataset.commentId = c._id;

  const avatarHtml = c.fromAvatar
    ? `<img class="cmt-avatar" src="${escapePostHtml(c.fromAvatar)}" alt="${escapePostHtml(c.from)}" loading="lazy" />`
    : `<div class="cmt-avatar">${escapePostHtml((c.from || "?")[0].toUpperCase())}</div>`;

  const pinnedHtml =
    !isReply && c.isPinned
      ? `<div class="cmt-pinned-tag"><span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/push_pin.svg)" data-icon="push_pin" aria-hidden="true"></span><span>Pinned by creator</span></div>`
      : "";

  const creatorLabelHtml = c.isCreator
    ? `<span class="cmt-creator-label">· Creator</span>`
    : "";

  const replyTargetHtml =
    isReply && c.replyToAuthor
      ? `<span class="cmt-reply-to-tag mmun-profile-link" data-profile-user="${escapePostHtml(c.replyToAuthor)}" style="cursor:pointer;"><span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/chevron_right.svg)" data-icon="arrow_right" aria-hidden="true"></span>@${escapePostHtml(c.replyToAuthor)}</span>`
      : "";

  const editedHtml = c.isEdited ? `<span class="cmt-time">· Edited</span>` : "";
  const creatorLikedHtml = c.creatorLiked
    ? `<span class="cmt-creator-liked"><img class="mmun-heart-img" src="/Assets/MMUN-red-heart-svg.svg" alt="" style="width:13px;height:13px;object-fit:contain;" /><span>Creator liked</span></span>`
    : "";

  const menuButtons = [
    `<button type="button" class="cmt-pop-btn" data-cmt-action="copy"><span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/content_copy.svg)" data-icon="content_copy" aria-hidden="true"></span><span>Copy comment</span></button>`,
  ];
  if (c.canPin) {
    menuButtons.push(
      `<button type="button" class="cmt-pop-btn" data-cmt-action="pin"><span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/push_pin.svg)" data-icon="push_pin" aria-hidden="true"></span><span>${
        c.isPinned ? "Unpin comment" : "Pin comment"
      }</span></button>`,
    );
  }
  if (c.canEdit) {
    menuButtons.push(
      `<button type="button" class="cmt-pop-btn" data-cmt-action="edit"><span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/edit.svg)" data-icon="edit" aria-hidden="true"></span><span>Edit comment</span></button>`,
    );
  }
  if (c.canDelete) {
    menuButtons.push(
      `<button type="button" class="cmt-pop-btn is-danger" data-cmt-action="delete"><span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/delete.svg)" data-icon="delete" aria-hidden="true"></span><span class="cmt-del-label">Delete</span></button>`,
    );
  }
  if (!c.isMine) {
    menuButtons.push(
      `<button type="button" class="cmt-pop-btn is-danger" data-cmt-action="report"><span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/flag.svg)" data-icon="flag" aria-hidden="true"></span><span>Report</span></button>`,
    );
  }

  node.innerHTML = `
    <button type="button" class="cmt-avatar-btn" aria-label="View ${escapePostHtml(c.from)}">${avatarHtml}</button>
    <div class="cmt-main">
      ${pinnedHtml}
      <div class="cmt-author-line">
        <button type="button" class="cmt-author-btn">${escapePostHtml(c.from || "User")}</button>
        ${creatorLabelHtml}
        ${replyTargetHtml}
      </div>
      <div class="cmt-text">${formatCommentRichText(c.comment)}</div>
      <div class="cmt-meta-row">
        <span class="cmt-time">${escapePostHtml(c.timeAgo || "Just now")}</span>
        ${editedHtml}
        <button type="button" class="cmt-inline-action cmt-reply-trigger">Reply</button>
        ${creatorLikedHtml}
        <div class="cmt-more-wrap">
          <button type="button" class="cmt-more-btn" aria-label="More comment actions">
            <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/more_horiz.svg)" data-icon="more_horiz" aria-hidden="true"></span>
          </button>
          <div class="cmt-actions-popover">${menuButtons.join("")}</div>
        </div>
      </div>
    </div>
    <div class="cmt-like-col">
      <button type="button" class="like-comment-btn ${c.hasLiked ? "liked" : ""}" aria-label="Like comment">
        <span class="mmun-heart-stack mmun-heart-stack--sm" aria-hidden="true">
          <img class="mmun-heart-img mmun-heart-img--unliked${c.hasLiked ? " hidden" : ""}" src="/Assets/MMUN-white-heart-svg.svg" alt="" />
          <img class="mmun-heart-img mmun-heart-img--liked${c.hasLiked ? "" : " hidden"}" src="/Assets/MMUN-red-heart-svg.svg" alt="" />
        </span>
        <span class="like-count">${Number(c.likesCount || 0)}</span>
      </button>
    </div>
  `;

  const openProfile = (el) => {
    if (c.from && typeof visitUser === "function") visitUser(c.from, el);
  };
  node.querySelector(".cmt-avatar-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    openProfile(e.currentTarget);
  });
  node.querySelector(".cmt-author-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    openProfile(e.currentTarget);
  });

  node.querySelector(".cmt-reply-trigger")?.addEventListener("click", (e) => {
    e.stopPropagation();
    setCommentReplyTarget({
      parentId: threadParentId || c._id,
      replyToCommentId: c._id,
      replyToAuthor: c.from,
    });
  });

  const likeBtn = node.querySelector(".like-comment-btn");
  likeBtn?.addEventListener("click", async (e) => {
    e.stopPropagation();
    const countEl = likeBtn.querySelector(".like-count");
    const wasLiked = likeBtn.classList.contains("liked");
    const nextLiked = !wasLiked;
    const prevCount = parseInt(countEl?.textContent || "0", 10) || 0;
    const optimistic = Math.max(0, prevCount + (nextLiked ? 1 : -1));

    likeBtn.classList.toggle("liked", nextLiked);
    if (typeof window.mmunSyncHeart === "function") window.mmunSyncHeart(likeBtn, nextLiked);
    if (countEl) countEl.textContent = String(optimistic);
    if (nextLiked && typeof audioClick !== "undefined") audioClick.play?.();
    else if (!nextLiked && typeof audioUnClick !== "undefined") audioUnClick.play?.();

    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(c._id)}/like`,
        { method: "POST", credentials: "same-origin" },
      );
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Like failed");
      likeBtn.classList.toggle("liked", Boolean(data.liked));
      if (typeof window.mmunSyncHeart === "function") window.mmunSyncHeart(likeBtn, Boolean(data.liked));
      if (countEl) countEl.textContent = String(data.likesCount ?? optimistic);
      const metaRow = node.querySelector(".cmt-meta-row");
      const existingCreatorBadge = metaRow?.querySelector(".cmt-creator-liked");
      if (data.creatorLiked && !existingCreatorBadge && metaRow) {
        const span = document.createElement("span");
        span.className = "cmt-creator-liked";
        span.innerHTML = `<img class="mmun-heart-img" src="/Assets/MMUN-red-heart-svg.svg" alt="" style="width:13px;height:13px;object-fit:contain;" /><span>Creator liked</span>`;
        const moreWrap = metaRow.querySelector(".cmt-more-wrap");
        metaRow.insertBefore(span, moreWrap || null);
      } else if (!data.creatorLiked && existingCreatorBadge) {
        existingCreatorBadge.remove();
      }
    } catch {
      likeBtn.classList.toggle("liked", wasLiked);
      if (typeof window.mmunSyncHeart === "function") window.mmunSyncHeart(likeBtn, wasLiked);
      if (countEl) countEl.textContent = String(prevCount);
    }
  });

  const moreBtn = node.querySelector(".cmt-more-btn");
  const popover = node.querySelector(".cmt-actions-popover");
  moreBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    const wasOpen = popover?.classList.contains("open");
    document.querySelectorAll(".cmt-actions-popover.open").forEach((p) => p.classList.remove("open"));
    if (popover && !wasOpen) popover.classList.add("open");
  });

  popover?.addEventListener("click", async (e) => {
    const actionBtn = e.target.closest("[data-cmt-action]");
    if (!actionBtn) return;
    e.stopPropagation();
    const action = actionBtn.dataset.cmtAction;

    if (action === "copy") {
      popover.classList.remove("open");
      try {
        await navigator.clipboard.writeText(String(c.comment || ""));
        showSaveToast("Comment copied");
      } catch {
        showSaveToast("Could not copy comment", true);
      }
      return;
    }

    if (action === "pin") {
      popover.classList.remove("open");
      try {
        const res = await fetch(
          `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(c._id)}/pin`,
          { method: "POST", credentials: "same-origin" },
        );
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || "Could not pin");
        showSaveToast(data.isPinned ? "Comment pinned to top" : "Comment unpinned");
        renderComments(postId);
      } catch (err) {
        showSaveToast(err.message || "Pin failed", true);
      }
      return;
    }

    if (action === "edit") {
      popover.classList.remove("open");
      const textEl = node.querySelector(".cmt-text");
      const mainCol = node.querySelector(".cmt-main");
      if (!textEl || !mainCol || mainCol.querySelector(".cmt-inline-edit-box")) return;
      textEl.classList.add("hidden");

      const editBox = document.createElement("div");
      editBox.className = "cmt-inline-edit-box";
      editBox.innerHTML = `
        <input type="text" class="cmt-inline-edit-input" maxlength="1000" value="${escapePostHtml(c.comment)}" />
        <div class="cmt-inline-edit-actions">
          <button type="button" class="cmt-inline-edit-btn is-cancel">Cancel</button>
          <button type="button" class="cmt-inline-edit-btn is-save">Save</button>
        </div>
      `;
      mainCol.insertBefore(editBox, node.querySelector(".cmt-meta-row"));
      const inp = editBox.querySelector(".cmt-inline-edit-input");
      inp?.focus();
      editBox.querySelector(".is-cancel")?.addEventListener("click", () => {
        editBox.remove();
        textEl.classList.remove("hidden");
      });
      editBox.querySelector(".is-save")?.addEventListener("click", async () => {
        const nextText = String(inp?.value || "").trim();
        if (!nextText) return;
        try {
          const res = await fetch(
            `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(c._id)}`,
            {
              method: "PATCH",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ comment: nextText }),
            },
          );
          const data = await res.json();
          if (!res.ok || !data.success) throw new Error(data.error || "Update failed");
          c.comment = data.comment;
          showSaveToast("Comment updated");
          renderComments(postId);
        } catch (err) {
          showSaveToast(err.message || "Update failed", true);
        }
      });
      return;
    }

    if (action === "delete") {
      if (actionBtn.dataset.armed !== "1") {
        actionBtn.dataset.armed = "1";
        const lbl = actionBtn.querySelector(".cmt-del-label");
        if (lbl) lbl.textContent = "Tap again to delete";
        setTimeout(() => {
          actionBtn.dataset.armed = "";
          if (lbl) lbl.textContent = "Delete";
        }, 3200);
        return;
      }
      popover.classList.remove("open");
      try {
        const res = await fetch(
          `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(c._id)}`,
          { method: "DELETE", credentials: "same-origin" },
        );
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || "Delete failed");
        if (typeof data.totalCount === "number") syncPostCommentCounts(postId, data.totalCount);
        showSaveToast("Comment deleted");
        renderComments(postId);
      } catch (err) {
        showSaveToast(err.message || "Could not delete comment", true);
      }
      return;
    }

    if (action === "report") {
      popover.classList.remove("open");
      try {
        const res = await fetch(
          `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(c._id)}/report`,
          {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reason: "Reported from comments drawer" }),
          },
        );
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || "Report failed");
        showSaveToast(data.message || "Comment reported");
      } catch (err) {
        showSaveToast(err.message || "Report failed", true);
      }
    }
  });

  return node;
}

async function renderComments(postOrId) {
  const postId =
    typeof postOrId === "string"
      ? postOrId
      : postOrId?.dataset?.postId || commentDrawerP?.dataset?.activePostId;
  if (!postId || !commentListP) return;

  commentListP.innerHTML = `
    <div class="cmt-state-box">
      <div class="loadB"></div>
      <p>Loading discussion...</p>
    </div>
  `;

  try {
    const sort = encodeURIComponent(commentsDrawerState.sortMode || "top");
    const res = await fetch(`/api/posts/${encodeURIComponent(postId)}/comments?sort=${sort}`, {
      credentials: "same-origin",
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || "Failed to load comments");

    if (typeof data.totalCount === "number") {
      syncPostCommentCounts(postId, data.totalCount);
    }

    const threads = Array.isArray(data.threads) ? data.threads : [];
    const totalCount = Number(data.totalCount ?? threads.length);
    const isCompactComments = totalCount <= 4;
    if (commentDrawerP) {
      commentDrawerP.classList.toggle("is-compact-comments", isCompactComments);
    }
    const cmtSortGroupEl = document.querySelector("#commentDrawerP .cmt-sort-group");
    if (cmtSortGroupEl) {
      cmtSortGroupEl.classList.toggle("hidden", isCompactComments);
    }

    commentListP.innerHTML = "";

    if (!threads.length) {
      commentListP.innerHTML = `
        <div class="cmt-state-box">
          <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/forum.svg)" data-icon="forum" aria-hidden="true"></span>
          <strong>No comments yet</strong>
          <p>Start the conversation or react below.</p>
        </div>
      `;
      return;
    }

    const frag = document.createDocumentFragment();
    threads.forEach((thread) => {
      const threadEl = document.createElement("div");
      threadEl.className = "cmt-thread";
      threadEl.dataset.threadId = thread._id;

      threadEl.appendChild(buildCommentItemNode(thread, postId, false, thread._id));

      const replies = Array.isArray(thread.replies) ? thread.replies : [];
      if (replies.length > 0) {
        const repliesWrap = document.createElement("div");
        repliesWrap.className = "cmt-replies-wrap";

        const collapseReplies = replies.length > 2 && totalCount > 5;
        const shouldExpand =
          !collapseReplies || commentsDrawerState.expandedThreads.has(thread._id);

        const repliesList = document.createElement("div");
        repliesList.className = `cmt-replies-list${shouldExpand ? "" : " hidden"}`;
        replies.forEach((reply) => {
          repliesList.appendChild(buildCommentItemNode(reply, postId, true, thread._id));
        });
        repliesWrap.appendChild(repliesList);

        if (collapseReplies) {
          const toggleBtn = document.createElement("button");
          toggleBtn.type = "button";
          toggleBtn.className = "cmt-toggle-replies-btn";
          const syncToggleText = (isOpen) => {
            toggleBtn.innerHTML = isOpen
              ? `<span class="cmt-dash-line"></span><span>Hide replies</span><span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/keyboard_arrow_up.svg)" data-icon="expand_less" aria-hidden="true"></span>`
              : `<span class="cmt-dash-line"></span><span>View ${replies.length} replies</span><span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/keyboard_arrow_down.svg)" data-icon="expand_more" aria-hidden="true"></span>`;
          };
          syncToggleText(shouldExpand);
          toggleBtn.addEventListener("click", () => {
            const nextOpen = repliesList.classList.contains("hidden");
            repliesList.classList.toggle("hidden", !nextOpen);
            if (nextOpen) commentsDrawerState.expandedThreads.add(thread._id);
            else commentsDrawerState.expandedThreads.delete(thread._id);
            syncToggleText(nextOpen);
          });
          repliesWrap.appendChild(toggleBtn);
        }

        threadEl.appendChild(repliesWrap);
      }

      frag.appendChild(threadEl);
    });

    commentListP.appendChild(frag);

    if (commentsDrawerState.highlightCommentId) {
      const targetEl = commentListP.querySelector(
        `[data-comment-id="${commentsDrawerState.highlightCommentId}"]`,
      );
      if (targetEl) {
        requestAnimationFrame(() => {
          targetEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });
      }
      setTimeout(() => {
        commentsDrawerState.highlightCommentId = "";
      }, 1800);
    }
  } catch (err) {
    commentListP.innerHTML = `
      <div class="cmt-state-box">
        <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/error.svg)" data-icon="error_outline" aria-hidden="true"></span>
        <strong>Couldn't load comments</strong>
        <p>${escapePostHtml(err.message || "Please try again.")}</p>
      </div>
    `;
  }
}

if (sendCommentP) {
  sendCommentP.addEventListener("click", async () => {
    const text = newCommentP?.value?.trim();
    const activePostId = commentsDrawerState.activePostId || commentDrawerP?.dataset?.activePostId;
    if (!text || !activePostId || commentsDrawerState.submitting) return;

    commentsDrawerState.submitting = true;
    syncSendCommentBtnState();

    try {
      const payload = { comment: text };
      if (commentsDrawerState.replyParentId) {
        payload.parentId = commentsDrawerState.replyParentId;
      }
      if (commentsDrawerState.replyToCommentId) {
        payload.replyToCommentId = commentsDrawerState.replyToCommentId;
      }

      const res = await fetch(`/api/posts/${encodeURIComponent(activePostId)}/comments`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to post comment");

      if (data.comment?.parentId) {
        commentsDrawerState.expandedThreads.add(String(data.comment.parentId));
      }
      commentsDrawerState.highlightCommentId = String(data.comment?._id || "");
      newCommentP.value = "";
      clearCommentReplyTarget();
      if (typeof data.totalCount === "number") {
        syncPostCommentCounts(activePostId, data.totalCount);
      }
      await renderComments(activePostId);
    } catch (err) {
      showSaveToast(err.message || "Could not post comment", true);
    } finally {
      commentsDrawerState.submitting = false;
      syncSendCommentBtnState();
    }
  });
}

const postText = document.getElementById("postText");
const postMedia = document.getElementById("postMedia");
const mediaPreview = document.getElementById("mediaPreview");
const mediaWrapper = document.getElementById("mediaWrapper");
const submitPost = document.getElementById("publishPost");

const addPostBtn = document.getElementById("addPostBtn");
const cancelCreatePost = document.getElementById("cancelCreatePost");

addPostBtn.addEventListener("click", () => {
  showCreatePosts();
});

cancelCreatePost.addEventListener("click", () => {
  showPeople();
});

function renderMediaPreview() {
  mediaWrapper.innerHTML = "";
  mediaPreview.classList.remove("hidden");

  const count = selectedFiles.length;

  mediaWrapper.className = "";
  if (count === 1) mediaWrapper.classList.add("one");
  else if (count === 2) mediaWrapper.classList.add("two");
  else if (count === 3) mediaWrapper.classList.add("three");
  else mediaWrapper.classList.add("four");
  if (count > 4) mediaWrapper.classList.add("more");

  selectedFiles.slice(0, 4).forEach((file, index) => {
    const url = URL.createObjectURL(file);
    let media;

    if (file.type.startsWith("video")) {
      media = document.createElement("video");
      media.src = url;
      media.duration = media.duration;
      media.muted = true;
      media.play();
      media.loop = true;
      media.addEventListener("click",()=>{
        media.play();
      })
    } else {
      media = document.createElement("img");
      media.src = url;
    }

    const wrapper = document.createElement("div");
    wrapper.style.position = "relative";
    wrapper.style.height = "150px";

    if (index === 3 && count > 4) {
      const overlay = document.createElement("div");
      overlay.className = "overlay-count";
      overlay.textContent = `+${count - 4}`;
      wrapper.appendChild(overlay);
    }

    wrapper.appendChild(media);
    mediaWrapper.appendChild(wrapper);
  });
}

function checkPostReady() {
  submitPost.disabled = !(
    postText.value.trim() || mediaWrapper.children.length
  );
}

postText.addEventListener("input", checkPostReady);

postMedia.addEventListener("change", () => {
  const files = Array.from(postMedia.files);
  if (!files.length) return;

  files.forEach((file) => {
    if (
      !selectedFiles.some((f) => f.name === file.name && f.size === file.size)
    ) {
      selectedFiles.push(file);
    }
  });

 renderMediaPreview();

  mediaBtn.classList.add("active");
  mediaBtn.innerHTML = "Add More Photos 🧐";
  postMedia.value = "";
  checkPostReady();
});

if (!submitPost) {
  console.error("publishPost button not found - check ID");
} else {
const submitPost = document.getElementById("publishPost");

if (!submitPost) {
  console.error("publishPost button not found!");
} else {
  // Function to attach the click handler (we'll reuse this)
  const attachUploadHandler = () => {
    submitPost.onclick = async function () {
      if (!postText?.value?.trim() && (!selectedFiles || selectedFiles.length === 0)) {
        alert("Add text or media first!");
        return;
      }

      // IMPORTANT: Remove the event listener immediately to prevent double-click
      submitPost.onclick = null;  // ← blocks any further clicks
      submitPost.disabled = true;
      submitPost.textContent = "Uploading....";

      const formData = new FormData();
      formData.append("description", postText.value.trim());
      selectedFiles.forEach(file => formData.append("media[]", file));

      let succeeded = false;
      try {
        await window.uploadWithProgress({
          url: "/posts",
          method: "POST",
          body: formData,
          label: "Uploading to MMUN...",
          liveNoticeType: "post",
        });
        succeeded = true;

        renderPosts();
        postText.value = "";
        selectedFiles = [];
        mediaWrapper.innerHTML = "";
        mediaPreview.classList.add("hidden");
        document.getElementById("mediaBtn")?.classList.remove("active");

        createPostSection.style.display = "none";
        showPosts();
      } catch (err) {
        alert(err.status ? `Post failed - Server status: ${err.status}` : (err.message || "Network error."));
      } finally {
        submitPost.textContent = "Post";
        submitPost.disabled = succeeded;
        attachUploadHandler();
      }
    };
  };

  // Attach the handler initially
  attachUploadHandler();
}
}

const tbody = document.querySelector("#championsTable tbody");
function getBarColor(rating) {
  if (rating > 70) return "green";
  if (rating > 40) return "orange";
  if (rating > 18) return "yellow";
  return "red";
}
async function renderChampions() {
  tbody.innerHTML = "<tr><td colspan='3'>Loading...</td></tr>";

  try {
    const res = await fetch("/champions/data");
    if (!res.ok) throw new Error("Failed to fetch champions data");

    const data = await res.json();
    let champions = data.champions;

    if (!champions || !champions.length) {
      tbody.innerHTML = "<tr><td colspan='3'>No champions available</td></tr>";
      return;
    }

    champions = champions.map((player) => {
      const original = player.rating || player.viewsCount || 0;
      return {
        ...player,
        originalRating: original,
        sortRating: original,
      };
    });

    const groups = {};
    champions.forEach((p) => {
      const key = p.originalRating;
      if (!groups[key]) groups[key] = [];
      groups[key].push(p);
    });

    Object.values(groups).forEach((group) => {
      if (group.length >= 2) {
        group.forEach((player) => {
          const penalty = Math.floor(Math.random() * 4) + 1;
          player.sortRating = Math.max(0, player.originalRating - penalty);
        });
      }
    });

    champions.sort((a, b) => {
      if (b.sortRating !== a.sortRating) {
        return b.sortRating - a.sortRating;
      }
      return a.username.localeCompare(b.username);
    });

    tbody.innerHTML = "";

    champions.forEach((player, index) => {
      const shownRating = player.originalRating;
      const barColor = getBarColor(shownRating);

      const row = document.createElement("tr");
      row.className = "champUser";
      row.addEventListener('click',()=>{
       visitUser(`${player.username || player.name}`,row)
      })
      row.innerHTML = `
        <td style="width: 15%">${index + 1}</td>
        <td>${player.username || player.name}</td>
        <td style="display: flex;flex-direction: column; align-items: end; padding-right: 20px">
          ${shownRating}
          <div class="bar">
            <div class="bar-fill ${barColor}"
                 style="width:${shownRating}%"></div>
          </div>
        </td>
      `;

      if (index === 0) row.classList.add("gold");
      if (index === 1) row.classList.add("silver");
      if (index === 2) row.classList.add("bronze");

      tbody.appendChild(row);
    });
  } catch (err) {
    console.error("Failed to fetch champions:", err);
    tbody.innerHTML = "<tr><td colspan='3'>Failed to load champions</td></tr>";
  }
}


renderChampions();
const countdownEl = document.getElementById("countdown");
const now = new Date();

const year = now.getFullYear();
const month = now.getMonth();

const lastDayOfMonth = new Date(year, month + 1, 0);

lastDayOfMonth.setHours(23, 59, 59, 999);

const endTime = lastDayOfMonth.getTime();


  function visitUser(data,Object){ //also equals openUser
    openForeignUserOverlay(data);
};

window.onFcmTokenReceived = async function(token) {
    try {
        await fetch("/fcmTokenUpdater", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token })
        });
    } catch (error) {
        console.error("Failed to update FCM token:", error);
    }
};

if (!window.__mmunFcmRequested && window.AndroidInterface && typeof window.AndroidInterface.requestFcmToken === "function") {
    try {
        window.__mmunFcmRequested = true;
        window.AndroidInterface.requestFcmToken();
    } catch {}
}

(function initHeaderScrollTray() {
  const scrollTray =
    document.getElementById("headerBtnsScroll") ||
    document.getElementById("HEADER-BTNS");
  if (!scrollTray) return;
  const syncFade = () => {
    const atEnd =
      scrollTray.scrollWidth <= scrollTray.clientWidth + 2 ||
      scrollTray.scrollLeft + scrollTray.clientWidth >= scrollTray.scrollWidth - 4;
    scrollTray.classList.toggle("at-end", atEnd);
  };
  scrollTray.addEventListener("scroll", syncFade, { passive: true });
  scrollTray.addEventListener(
    "wheel",
    (e) => {
      if (scrollTray.scrollWidth <= scrollTray.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        scrollTray.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    },
    { passive: false },
  );
  window.addEventListener("resize", syncFade, { passive: true });
  syncFade();
})();

(async function handleSharedPostDeepLink() {
  try {
    const cleanPath = String(window.location.pathname || "").toLowerCase().replace(/\/+$/, "");
    const params = new URLSearchParams(window.location.search);
    const reqTab = String(params.get("tab") || "").trim().toLowerCase();
    const sharedPostId = String(params.get("post") || "").trim();
    const validPostId = /^[a-fA-F0-9]{24}$/.test(sharedPostId) ? sharedPostId : "";

    if (cleanPath === "/home/champions" || reqTab === "champions") {
      if (typeof showChampions === "function") showChampions();
      return;
    }
    if (cleanPath === "/home/people") {
      if (typeof showPeople === "function") showPeople();
      return;
    }
    if (cleanPath === "/home/reels" || reqTab === "reels" || params.get("openReels") === "1") {
      if (typeof window.openReelsFeed === "function") {
        window.openReelsFeed();
      }
      return;
    }

    const wantsPosts = cleanPath === "/home/posts" || reqTab === "posts" || Boolean(validPostId);
    if (!wantsPosts) return;

    if (postSwitchBtn) {
      postSwitchBtn.innerHTML = `<span class="material-symbols-outlined post" id="mat2"><img class="imgSvg" src="/Assets/emoji_people_24dp_75FB4C_FILL0_wght400_GRAD0_opsz24.svg" alt=""></span>`;
      postSwitchText = document.getElementById("mat2");
    }
    showPosts();

    if (!validPostId || !postsContainer) return;

    const focusSharedPostEl = (el) => {
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      const prevShadow = el.style.boxShadow;
      const prevTransition = el.style.transition;
      el.style.transition = "box-shadow 0.35s ease";
      el.style.boxShadow = "0 0 0 3px #10b981, 0 18px 38px rgba(16, 185, 129, 0.24)";
      setTimeout(() => {
        el.style.boxShadow = prevShadow;
        el.style.transition = prevTransition;
      }, 3600);
    };

    let existing = postsContainer.querySelector(`.POST-ITEM[data-post-id="${validPostId}"]`);
    if (existing) {
      focusSharedPostEl(existing);
      return;
    }

    const res = await fetch(`/posts/item/${encodeURIComponent(validPostId)}`, {
      credentials: "same-origin",
    });
    if (!res.ok) return;
    const data = await res.json().catch(() => null);
    if (!data?.success || !data.post) return;

    existing = postsContainer.querySelector(`.POST-ITEM[data-post-id="${validPostId}"]`);
    if (existing) {
      focusSharedPostEl(existing);
      return;
    }

    const idStr = String(data.post._id || validPostId);
    postsFeedState.seenSet.add(idStr);
    if (!postsFeedState.seenIds.includes(idStr)) {
      postsFeedState.seenIds.unshift(idStr);
    }

    const el = createPostElement(data.post, true);
    const banner = document.getElementById("postsBanner");
    const sentinel = document.getElementById("postsScrollSentinel");
    if (banner && banner.parentNode === postsContainer) {
      banner.insertAdjacentElement("afterend", el);
    } else if (sentinel && sentinel.parentNode === postsContainer) {
      postsContainer.insertBefore(el, sentinel);
    } else {
      postsContainer.prepend(el);
    }

    observeThis(el);
    observePostVisibility(el);
    attachLikeListeners(el);
    attachShareListeners(el);
    attachMoreMenuListeners(el);
    if (typeof window._mmunSyncReelsSlides === "function") {
      window._mmunSyncReelsSlides();
    }

    requestAnimationFrame(() => focusSharedPostEl(el));
  } catch (err) {
    console.warn("Shared post deep-link skipped:", err);
  }
})();

(function initZeroRefreshReels() {
  const reelsSection = document.getElementById("reelsSection");
  const reelsTrack = document.getElementById("reelsTrack");
  const reelsBackBtn = document.getElementById("reelsBackBtn");
  const reelsSoundBtn = document.getElementById("reelsSoundBtn");
  const reelsPrevBtn = document.getElementById("reelsPrevBtn");
  const reelsNextBtn = document.getElementById("reelsNextBtn");
  const reelsRestoreHudBtn = document.getElementById("reelsRestoreHudBtn");
  const reelsTabButtons = document.querySelectorAll(".reels-feed-tab[data-reels-tab]");

  if (!reelsSection || !reelsTrack) return;

  let reelsOpen = false;
  let activeSlideIndex = 0;
  let activeFeedTab = "explore";
  let autoAdvance = false;
  let cleanHud = false;
  const KEEP_CONTROLS_KEY = "mmun_reels_keep_controls_visible_v1";
  let keepControlsVisible = (() => {
    try {
      return window.localStorage.getItem(KEEP_CONTROLS_KEY) === "1";
    } catch {
      return false;
    }
  })();
  let watchCleanActive = false;
  let watchIdleTimer = null;
  let nextPreloadTimer = null;
  let reelsObserver = null;
  const renderedSlideKeys = new Set();
  const reelsOrderedPostIds = [];
  const reelsFeedStateByTab = {
    explore: { loading: false, hasMore: true, seenIds: [], seenSet: new Set() },
    following: { loading: false, hasMore: true, seenIds: [], seenSet: new Set() },
  };
  const reelWatchTracker = {
    postId: "",
    playingSinceMs: 0,
    accumulatedSec: 0,
    completed: false,
  };

  // Detect browser codec support once for progressive fallback prioritization
  const codecProbeVideo = document.createElement("video");
  const supportsAv1 =
    typeof codecProbeVideo.canPlayType === "function" &&
    codecProbeVideo.canPlayType('video/mp4; codecs="av01.0.04M.08"') !== "";
  const supportsVp9 =
    typeof codecProbeVideo.canPlayType === "function" &&
    codecProbeVideo.canPlayType('video/webm; codecs="vp9,opus"') !== "";
  const supportsNativeHls =
    typeof codecProbeVideo.canPlayType === "function" &&
    codecProbeVideo.canPlayType("application/vnd.apple.mpegurl") !== "";

  function resolveBestReelStream(item) {
    if (!item) return { url: "", isHls: false, mimeType: "" };
    const hlsUrl = String(item.hlsUrl || "").trim();
    const isDirectHls = /\.m3u8(\?.*)?$/i.test(hlsUrl || item.src || "");
    const effectiveHls = hlsUrl || (isDirectHls ? String(item.src || "").trim() : "");

    if (effectiveHls && ((typeof window.Hls === "function" && window.Hls.isSupported()) || supportsNativeHls)) {
      return { url: effectiveHls, isHls: true, mimeType: "application/vnd.apple.mpegurl" };
    }
    if (item.av1Url && supportsAv1) {
      return { url: item.av1Url, isHls: false, mimeType: "video/mp4" };
    }
    if (item.vp9Url && supportsVp9) {
      return { url: item.vp9Url, isHls: false, mimeType: "video/webm" };
    }
    return { url: String(item.src || "").trim(), isHls: false, mimeType: "video/mp4" };
  }

  // Smart adaptive quality & buffer-first preloading governor ("Smart Brain")
  const reelSmartBrain = {
    ewmaMbps: 0,
    lastFragAt: 0,
    lastStallAt: 0,
    stallPenaltyUntil: 0,
    stallCount: 0,

    getNetworkProfile() {
      const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
      return {
        effectiveType: String(conn?.effectiveType || "").toLowerCase(),
        downlink: Number(conn?.downlink || 0),
        saveData: Boolean(conn?.saveData),
      };
    },

    recordFragLoaded(data) {
      try {
        const stats = data?.frag?.stats || data?.stats;
        if (!stats) return;
        const loaded = Number(stats.loaded || stats.total || 0);
        const start = Number(stats.loading?.start ?? stats.trequest ?? 0);
        const end = Number(stats.loading?.end ?? stats.tload ?? 0);
        const elapsedMs = end - start;
        if (loaded < 32768 || !Number.isFinite(elapsedMs) || elapsedMs <= 0) return;
        const effectiveMs = Math.max(elapsedMs, 15);
        const rawMbps = (loaded * 8) / (effectiveMs * 1000);
        const sampleMbps = Math.max(0.05, Math.min(12, rawMbps));
        this.ewmaMbps = this.ewmaMbps > 0 ? this.ewmaMbps * 0.65 + sampleMbps * 0.35 : sampleMbps;
        this.lastFragAt = Date.now();
      } catch {}
    },

    recordStall() {
      const now = Date.now();
      this.stallCount = now - this.lastStallAt < 30000 ? this.stallCount + 1 : 1;
      this.lastStallAt = now;
      this.stallPenaltyUntil = now + (this.stallCount >= 2 ? 35000 : 18000);
    },

    recordSmoothTick() {
      if (this.stallCount > 0 && Date.now() - this.lastStallAt > 20000) {
        this.stallCount = Math.max(0, this.stallCount - 1);
      }
    },

    isPenalized() {
      return Date.now() < this.stallPenaltyUntil;
    },

    resolveMaxLevelForHeight(hls, maxHeight) {
      const levels = Array.isArray(hls?.levels) ? hls.levels : [];
      if (levels.length <= 1) return -1;
      let bestIdx = 0;
      let bestHeight = Number(levels[0]?.height || 0);
      for (let i = 0; i < levels.length; i += 1) {
        const h = Number(levels[i]?.height || 0);
        if (h > 0 && h <= maxHeight && h >= bestHeight) {
          bestHeight = h;
          bestIdx = i;
        }
      }
      return bestIdx;
    },

    computeSmartLevelCap(hls, elapsedSec, aheadSec, isNextMode) {
      if (!hls || !Array.isArray(hls.levels) || hls.levels.length <= 1) return -1;
      if (isNextMode) return 0;
      // Start fast on lowest tier for the first 2.5s of every reel
      if (elapsedSec < 2.5) return 0;
      const net = this.getNetworkProfile();
      if (net.saveData || net.effectiveType === "slow-2g" || net.effectiveType === "2g" || net.effectiveType === "3g") {
        return 0;
      }
      if (this.isPenalized()) return 0;
      if (net.downlink > 0 && net.downlink < 1.2) return 0;
      if (this.ewmaMbps > 0 && this.ewmaMbps < 1.0) return 0;

      // Unlock full ABR (e.g., 720p) only after proving fast throughput & healthy buffer
      if (this.ewmaMbps >= 2.5 && aheadSec >= 6 && !this.isPenalized()) {
        return -1;
      }
      // Mid-tier networks: cap at <= 480p (or 360p while buffer is still thin)
      if (aheadSec < 3.5) return 0;
      return this.resolveMaxLevelForHeight(hls, 480);
    },
  };

  function getPlayheadBufferStats(video) {
    if (typeof window.MMUNGetPlayheadBufferAhead === "function") {
      return window.MMUNGetPlayheadBufferAhead(video);
    }
    try {
      const duration = Number.isFinite(video?.duration) && video.duration > 0 ? video.duration : 0;
      const buffered = video?.buffered;
      if (!duration || !buffered || buffered.length === 0) {
        return { end: 0, ahead: 0, pct: 0, duration, hasRange: false };
      }
      const cur = Math.max(0, Number(video.currentTime || 0));
      for (let i = 0; i < buffered.length; i += 1) {
        const start = buffered.start(i);
        const end = buffered.end(i);
        if (cur >= start - 0.25 && cur <= end + 0.05) {
          return {
            end,
            ahead: Math.max(0, end - cur),
            pct: Math.max(0, Math.min(100, (end / duration) * 100)),
            duration,
            hasRange: true,
          };
        }
      }
    } catch {}
    return { end: 0, ahead: 0, pct: 0, duration: 0, hasRange: false };
  }

  function applySmartQualityCap(slot, forceDrop = false) {
    if (!slot || !slot.hls) return;
    const isNextMode = slot.mode !== "current";
    const elapsedSec = slot.activatedAtMs > 0 ? Math.max(0, (Date.now() - slot.activatedAtMs) / 1000) : 0;
    const bufStats = getPlayheadBufferStats(slot.video);
    const cap = reelSmartBrain.computeSmartLevelCap(slot.hls, elapsedSec, bufStats.ahead, isNextMode);
    try {
      if (slot.hls.autoLevelCapping !== cap) {
        slot.hls.autoLevelCapping = cap;
      }
      if (forceDrop && cap === 0 && (slot.hls.currentLevel > 0 || slot.hls.loadLevel > 0)) {
        slot.hls.nextLevel = 0;
      } else if (cap !== 0 && slot.hls.autoLevelEnabled === false) {
        slot.hls.nextLevel = -1;
      }
    } catch {}
  }

  function clearNextPreloadTimer() {
    if (nextPreloadTimer) {
      clearTimeout(nextPreloadTimer);
      nextPreloadTimer = null;
    }
  }

  const REEL_POOL_SIZE = 4;
  const REEL_PRELOAD_TARGET_SEC = 6;

  function getSlotForSlideIndex(slideIdx) {
    if (slideIdx < 0) return null;
    const slot = reelVideoPool[slideIdx % REEL_POOL_SIZE];
    return slot && slot.slideIndex === slideIdx ? slot : null;
  }

  function isReelPreloadMode(mode) {
    return mode === "warmup" || mode === "next" || mode === "next2";
  }

  function enforcePreloadBufferCap(slot) {
    if (!slot || !slot.hls || !isReelPreloadMode(slot.mode) || slot.pausedForPreloadCap) return;
    const bufStats = getPlayheadBufferStats(slot.video);
    if (bufStats.ahead >= REEL_PRELOAD_TARGET_SEC || slot.eosReached) {
      slot.pausedForPreloadCap = true;
      try {
        slot.hls.stopLoad();
      } catch {}
    }
  }

  function boostNextSlotIfReady(nextSlot) {
    if (!nextSlot || !nextSlot.hls || (nextSlot.mode !== "next" && nextSlot.mode !== "next2") || nextSlot.pausedForRescue) return;
    try {
      nextSlot.hls.config.maxBufferLength = REEL_PRELOAD_TARGET_SEC;
      nextSlot.hls.config.maxMaxBufferLength = REEL_PRELOAD_TARGET_SEC + 2;
      nextSlot.hls.config.maxBufferSize = 8 * 1000 * 1000;
      nextSlot.hls.autoLevelCapping = 0;
      if (!nextSlot.pausedForPreloadCap) {
        nextSlot.hls.startLoad();
      }
    } catch {}
  }

  function pauseNextPreloadForRescue() {
    clearNextPreloadTimer();
    [activeSlideIndex + 1, activeSlideIndex + 2].forEach((idx) => {
      const nextSlot = getSlotForSlideIndex(idx);
      if (!nextSlot || !nextSlot.hls || nextSlot.pausedForRescue) return;
      try {
        nextSlot.hls.stopLoad();
        nextSlot.pausedForRescue = true;
      } catch {}
    });
  }

  function resumeNextPreloadIfRescued(currentSlot) {
    if (!reelsOpen || !currentSlot || currentSlot.slideIndex !== activeSlideIndex) return;
    const bufStats = getPlayheadBufferStats(currentSlot.video);
    if (currentSlot.isStalled || currentSlot.video.paused || bufStats.ahead < 2) return;
    [activeSlideIndex + 1, activeSlideIndex + 2].forEach((idx) => {
      const nextSlot = getSlotForSlideIndex(idx);
      if (nextSlot && nextSlot.hls && nextSlot.pausedForRescue && !nextSlot.pausedForPreloadCap) {
        nextSlot.pausedForRescue = false;
        try {
          nextSlot.hls.autoLevelCapping = 0;
          nextSlot.hls.startLoad();
        } catch {}
      }
    });
  }

  function enforceSingleActiveAudio(activeSlot = null) {
    for (const slot of reelVideoPool) {
      if (slot === activeSlot) continue;
      slot.playToken = (slot.playToken || 0) + 1;
      try {
        slot.video.muted = true;
        if (!slot.video.paused) {
          slot.video.pause();
        }
      } catch {}
    }
  }

  function maybeTriggerNextPreload(currentSlot, currentIdx, options = {}) {
    if (!reelsOpen || currentIdx !== activeSlideIndex || !currentSlot) return;
    if (currentSlot.isStalled) return;
    const slides = reelsTrack.querySelectorAll(".reel-slide");
    const nextIdx = currentIdx + 1;
    const next2Idx = currentIdx + 2;
    if (nextIdx >= slides.length || !slides[nextIdx]) return;

    const bufStats = getPlayheadBufferStats(currentSlot.video);
    const currentFullyBuffered = Boolean(currentSlot.eosReached || bufStats.pct >= 92);
    const currentHealthy = Boolean(
      options.force ||
      currentFullyBuffered ||
      bufStats.ahead >= 2.0 ||
      bufStats.pct >= 35 ||
      currentSlot.video.readyState >= 3
    );

    const existingNext = getSlotForSlideIndex(nextIdx);
    if (currentHealthy) {
      clearNextPreloadTimer();
      const nextSlot = existingNext || attachPooledVideoToSlide(slides[nextIdx], nextIdx, "next");
      if (nextSlot && nextSlot.pausedForRescue && bufStats.ahead >= 1.5) {
        nextSlot.pausedForRescue = false;
        if (!nextSlot.pausedForPreloadCap) {
          try {
            nextSlot.hls?.startLoad();
          } catch {}
        }
      }
      if (currentFullyBuffered || options.boostNext) {
        boostNextSlotIfReady(nextSlot);
      }

      // Warm next+1 (4th slot) with the same 6s preload target once next1 has started buffering
      if (next2Idx < slides.length && slides[next2Idx] && nextSlot) {
        const nextBuf = getPlayheadBufferStats(nextSlot.video);
        const nextReady = Boolean(
          currentFullyBuffered ||
          nextSlot.eosReached ||
          nextBuf.ahead >= 1.5 ||
          nextSlot.video.readyState >= 2
        );
        if (nextReady) {
          const existingNext2 = getSlotForSlideIndex(next2Idx);
          const next2Slot = existingNext2 || attachPooledVideoToSlide(slides[next2Idx], next2Idx, "next2");
          if (next2Slot && next2Slot.pausedForRescue) {
            next2Slot.pausedForRescue = false;
            if (!next2Slot.pausedForPreloadCap) {
              try {
                next2Slot.hls?.startLoad();
              } catch {}
            }
          }
        }
      }
      return;
    }

    // Fast fallback: begin preloading next reel after 600ms so scrolling never meets an empty slot
    if (!existingNext && !nextPreloadTimer) {
      nextPreloadTimer = setTimeout(() => {
        nextPreloadTimer = null;
        if (!reelsOpen || activeSlideIndex !== currentIdx) return;
        const freshCurrent = getSlotForSlideIndex(currentIdx);
        if (!freshCurrent || freshCurrent.isStalled) return;
        const freshSlides = reelsTrack.querySelectorAll(".reel-slide");
        if (freshSlides[nextIdx]) {
          attachPooledVideoToSlide(freshSlides[nextIdx], nextIdx, "next");
        }
      }, 600);
    }
  }

  // Exact 4-slot recycled <video> node pool: [slot0, slot1, slot2, slot3] mapped via (slideIndex % 4)
  function createPooledVideoSlot(poolIndex) {
    const video = document.createElement("video");
    video.className = "reel-video";
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    video.setAttribute("x5-playsinline", "true");
    video.disableRemotePlayback = true;
    video.preload = "auto";
    video.muted = true;

    const slot = {
      poolIndex,
      video,
      hls: null,
      slideIndex: -1,
      sourceKey: "",
      streamUrl: "",
      isHls: false,
      mode: "idle",
      slideRef: null,
      activatedAtMs: 0,
      loaderTimer: null,
      stallTimer: null,
      isStalled: false,
      lastObservedTime: 0,
      lastCapCheckMs: 0,
      pausedForRescue: false,
      pausedForPreloadCap: false,
      eosReached: false,
      failed: false,
      failedInPreload: false,
      lastErrorHttpCode: 0,
      lastErrorType: "",
      playToken: 0,
    };

    const getLoader = () => slot.slideRef?.querySelector(".reel-loader") || null;
    const getStage = () => slot.slideRef?.querySelector(".reel-stage") || null;
    const getSpeedBadge = () => slot.slideRef?.querySelector(".reel-speed-badge") || null;
    const isSlotActive = () =>
      Boolean(slot.slideRef && slot.slideIndex === activeSlideIndex && reelsOpen);

    const clearLoaderTimers = () => {
      if (slot.loaderTimer) {
        clearTimeout(slot.loaderTimer);
        slot.loaderTimer = null;
      }
      if (slot.stallTimer) {
        clearTimeout(slot.stallTimer);
        slot.stallTimer = null;
      }
    };

    const hideLoader = () => {
      clearLoaderTimers();
      getLoader()?.classList.add("hidden");
    };

    video.addEventListener("waiting", () => {
      if (video.paused || !isSlotActive()) return;
      clearLoaderTimers();
      slot.loaderTimer = setTimeout(() => {
        slot.loaderTimer = null;
        if (!isSlotActive() || video.paused) return;
        const loader = getLoader();
        if (loader) loader.classList.remove("hidden");
      }, 220);
      slot.stallTimer = setTimeout(() => {
        slot.stallTimer = null;
        if (!isSlotActive() || video.paused) return;
        slot.isStalled = true;
        reelSmartBrain.recordStall();
        applySmartQualityCap(slot, true);
        pauseNextPreloadForRescue();
      }, 350);
    });
    ["playing", "canplay", "canplaythrough", "loadeddata"].forEach((evt) => {
      video.addEventListener(evt, () => {
        hideLoader();
        if (evt === "playing" || evt === "loadeddata") {
          getStage()?.classList.add("is-video-ready");
        }
        if (evt === "playing" || evt === "canplaythrough") {
          slot.isStalled = false;
        }
        if (isSlotActive()) {
          if (evt === "canplaythrough") {
            maybeTriggerNextPreload(slot, slot.slideIndex, { force: true });
          } else if (evt === "playing") {
            resumeNextPreloadIfRescued(slot);
            maybeTriggerNextPreload(slot, slot.slideIndex);
          }
        }
      });
    });
    video.addEventListener("timeupdate", () => {
      if (!isSlotActive()) return;
      const cur = Number(video.currentTime || 0);
      const advanced = Math.abs(cur - slot.lastObservedTime) > 0.03;
      slot.lastObservedTime = cur;
      if (advanced || video.readyState >= 3) {
        hideLoader();
        slot.isStalled = false;
      }
      const now = Date.now();
      if (now - slot.lastCapCheckMs >= 600) {
        slot.lastCapCheckMs = now;
        reelSmartBrain.recordSmoothTick();
        applySmartQualityCap(slot);
        resumeNextPreloadIfRescued(slot);
        maybeTriggerNextPreload(slot, slot.slideIndex);
      }
    });
    video.addEventListener("error", () => {
      slot.isStalled = false;
      hideLoader();
      if (slot.slideRef && !slot.hls) {
        const curSrc = video.getAttribute("src") || "";
        if (!curSrc && slot.streamUrl) return;
        const nextFallback = getNextReelFallback(slot);
        if (nextFallback) {
          slot.triedUrls.add(nextFallback.key || nextFallback.url);
          slot.streamUrl = nextFallback.url;
          slot.isHls = nextFallback.isHls;
          video.src = nextFallback.url;
          video.preload = slot.mode === "current" || isReelPreloadMode(slot.mode) ? "auto" : "metadata";
          if (slot.mode === "current") video.play().catch(() => {});
          return;
        }
        slot.failed = true;
        slot.failedInPreload = isReelPreloadMode(slot.mode);
        const mediaErrCode = Number(video.error?.code || 0);
        const host = classifyReelHost(curSrc || slot.streamUrl);
        console.warn("[MMUN Reel Debug]", {
          postId: slot.slideRef?.dataset?.postId || "",
          host,
          mediaErrorCode: mediaErrCode,
          url: curSrc || slot.streamUrl || "(empty)",
          diagnosis: explainReelFailure(curSrc || slot.streamUrl, slot.lastErrorHttpCode, `VIDEO_ERROR_${mediaErrCode}`),
        });
      }
    });
    video.addEventListener("pause", () => {
      slot.isStalled = false;
      hideLoader();
      if (isSlotActive() && reelWatchTracker.playingSinceMs > 0) {
        reelWatchTracker.accumulatedSec += Math.max(
          0,
          (Date.now() - reelWatchTracker.playingSinceMs) / 1000,
        );
        reelWatchTracker.playingSinceMs = 0;
      }
    });
    video.addEventListener("play", () => {
      if (isSlotActive()) {
        if (!reelWatchTracker.playingSinceMs) {
          reelWatchTracker.playingSinceMs = Date.now();
        }
        if (!watchCleanActive) {
          scheduleWatchClean();
        }
      }
    });
    video.addEventListener("ended", () => {
      if (isSlotActive()) {
        reelWatchTracker.completed = true;
        flushCurrentReelWatchSample();
      }
      if (autoAdvance && reelsOpen && isSlotActive()) {
        stepReel(1);
      }
    });

    // Stage gestures attached once per recycled <video> node
    let singleTapTimer = null;
    let holdTimer = null;
    let isFastForwarding = false;
    let lastTapTime = 0;
    let tapStartedWatchClean = false;

    video.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      tapStartedWatchClean = reelsSection.classList.contains("is-watch-clean");
      if (tapStartedWatchClean) {
        clearWatchClean();
      }
      clearTimeout(holdTimer);
      isFastForwarding = false;
      holdTimer = setTimeout(() => {
        isFastForwarding = true;
        video.playbackRate = 2;
        getSpeedBadge()?.classList.remove("hidden");
      }, 380);
    });

    const endHold = () => {
      clearTimeout(holdTimer);
      if (isFastForwarding) {
        video.playbackRate = 1;
        getSpeedBadge()?.classList.add("hidden");
        scheduleWatchClean();
      }
    };
    video.addEventListener("pointerup", endHold);
    video.addEventListener("pointercancel", endHold);
    video.addEventListener("pointerleave", endHold);

    video.addEventListener("click", (e) => {
      e.stopPropagation();
      const slide = slot.slideRef;
      const stage = getStage();
      if (!slide || !stage) return;
      if (isFastForwarding) {
        isFastForwarding = false;
        return;
      }
      const now = Date.now();
      if (now - lastTapTime < 260) {
        clearTimeout(singleTapTimer);
        lastTapTime = 0;
        tapStartedWatchClean = false;
        spawnHeartBurst(stage, e.clientX, e.clientY);
        toggleReelLike(slide, true);
        scheduleWatchClean();
        return;
      }
      lastTapTime = now;
      const wokeHud = tapStartedWatchClean;
      tapStartedWatchClean = false;
      clearTimeout(singleTapTimer);
      singleTapTimer = setTimeout(() => {
        if (!reelsOpen || slot.slideIndex !== activeSlideIndex || slot.mode !== "current") {
          return;
        }
        if (wokeHud && !video.paused) {
          scheduleWatchClean();
          return;
        }
        if (video.paused) {
          video.muted = !(typeof window.MMUNVideoSound?.get === "function" ? window.MMUNVideoSound.get() : false);
          video.play().catch(() => {});
          showPlayStateFlash(slide, "play_arrow");
        } else {
          video.pause();
          showPlayStateFlash(slide, "pause");
        }
      }, 230);
    });

    return slot;
  }

  const reelVideoPool = [
    createPooledVideoSlot(0),
    createPooledVideoSlot(1),
    createPooledVideoSlot(2),
    createPooledVideoSlot(3),
  ];

  function abortAndClearSlot(slot) {
    if (!slot) return;
    slot.playToken = (slot.playToken || 0) + 1;
    if (slot.loaderTimer) {
      clearTimeout(slot.loaderTimer);
      slot.loaderTimer = null;
    }
    if (slot.stallTimer) {
      clearTimeout(slot.stallTimer);
      slot.stallTimer = null;
    }
    slot.isStalled = false;
    slot.pausedForRescue = false;
    slot.pausedForPreloadCap = false;
    slot.eosReached = false;
    slot.failed = false;
    slot.failedInPreload = false;
    slot.lastErrorHttpCode = 0;
    slot.lastErrorType = "";
    slot.triedUrls = new Set();
    slot.activatedAtMs = 0;
    slot.lastObservedTime = 0;
    slot.lastCapCheckMs = 0;
    if (slot.hls) {
      try {
        slot.hls.stopLoad();
        slot.hls.destroy();
      } catch {}
      slot.hls = null;
    }
    const v = slot.video;
    try {
      v.muted = true;
      v.pause();
      v.playbackRate = 1;
    } catch {}
    if (typeof v._mmunDetachTimelineUI === "function") {
      v._mmunDetachTimelineUI();
    }
    if (v.getAttribute("src")) {
      v.removeAttribute("src");
      try {
        v.load();
      } catch {}
    }
    v.preload = "none";
    v.removeAttribute("poster");
    if (slot.slideRef) {
      const st = slot.slideRef.querySelector(".reel-stage");
      st?.classList.remove("is-video-ready");
      slot.slideRef.querySelector(".reel-loader")?.classList.add("hidden");
      slot.slideRef.querySelector(".reel-speed-badge")?.classList.add("hidden");
      slot.slideRef.querySelector(".reel-error-retry")?.remove();
    }
    if (v.parentNode) {
      v.parentNode.removeChild(v);
    }
    slot.slideRef = null;
    slot.slideIndex = -1;
    slot.sourceKey = "";
    slot.streamUrl = "";
    slot.isHls = false;
    slot.mode = "idle";
  }

  function parkAllPoolSlots() {
    clearNextPreloadTimer();
    for (const slot of reelVideoPool) {
      abortAndClearSlot(slot);
    }
  }

  function flushCurrentReelWatchSample() {
    if (!reelWatchTracker.postId) return;
    if (reelWatchTracker.playingSinceMs > 0) {
      const elapsedSec = Math.max(0, (Date.now() - reelWatchTracker.playingSinceMs) / 1000);
      reelWatchTracker.accumulatedSec += elapsedSec;
      reelWatchTracker.playingSinceMs = 0;
    }
    const sec = Math.round(reelWatchTracker.accumulatedSec * 10) / 10;
    if ((sec >= 0.4 || reelWatchTracker.completed) && typeof window.MMUNSurfaceCache?.recordWatch === "function") {
      window.MMUNSurfaceCache.recordWatch(
        reelWatchTracker.postId,
        sec,
        reelWatchTracker.completed
      );
    }
    reelWatchTracker.accumulatedSec = 0;
    reelWatchTracker.completed = false;
  }

  function escapeHtmlAttr(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function formatReelCaption(raw) {
    return escapePostHtml(raw || "").replace(
      /(^|\s)(#[A-Za-z0-9_]{2,40})/g,
      '$1<span class="reel-hashtag">$2</span>',
    );
  }

  function clearWatchClean() {
    watchCleanActive = false;
    if (watchIdleTimer) {
      clearTimeout(watchIdleTimer);
      watchIdleTimer = null;
    }
    reelsSection.classList.remove("is-watch-clean");
  }

  function scheduleWatchClean() {
    if (watchIdleTimer) {
      clearTimeout(watchIdleTimer);
      watchIdleTimer = null;
    }
    if (!reelsOpen || cleanHud || keepControlsVisible) return;
    if (commentDrawerP && commentDrawerP.classList.contains("show")) return;
    if (reelsTrack.querySelector(".reel-more-popover.open")) return;

    if (watchCleanActive) {
      reelsSection.classList.add("is-watch-clean");
      return;
    }

    const activeSlide = reelsTrack.querySelectorAll(".reel-slide")[activeSlideIndex];
    const video = activeSlide?.querySelector("video.reel-video");
    if (!video || video.paused || video.ended) return;

    watchIdleTimer = setTimeout(() => {
      watchIdleTimer = null;
      if (!reelsOpen || cleanHud || keepControlsVisible) return;
      if (commentDrawerP && commentDrawerP.classList.contains("show")) return;
      if (reelsTrack.querySelector(".reel-more-popover.open")) return;
      const currentSlide = reelsTrack.querySelectorAll(".reel-slide")[activeSlideIndex];
      const currentVideo = currentSlide?.querySelector("video.reel-video");
      if (currentVideo && !currentVideo.paused && !currentVideo.ended) {
        watchCleanActive = true;
        reelsSection.classList.add("is-watch-clean");
      }
    }, 5000);
  }

  window._mmunReelsClearWatchClean = clearWatchClean;
  window._mmunReelsScheduleWatchClean = scheduleWatchClean;
  window._mmunFlushActiveReelWatch = flushCurrentReelWatchSample;

  function syncKeepControlsUI() {
    reelsTrack.querySelectorAll(".reel-pop-keepcontrols span:last-child").forEach((lbl) => {
      lbl.textContent = keepControlsVisible ? "Auto-hide controls" : "Stop auto-hiding controls";
    });
    if (keepControlsVisible) {
      clearWatchClean();
    } else {
      scheduleWatchClean();
    }
  }

  function syncCleanHudUI() {
    reelsSection.classList.toggle("is-clean-hud", cleanHud);
    if (reelsRestoreHudBtn) reelsRestoreHudBtn.classList.toggle("hidden", !cleanHud);
    if (cleanHud || keepControlsVisible) {
      clearWatchClean();
    } else {
      scheduleWatchClean();
    }
  }

  function syncAutoNextUI() {
    for (const slot of reelVideoPool) {
      slot.video.loop = !autoAdvance;
    }
    reelsTrack.querySelectorAll(".reel-pop-autonext span:last-child").forEach((lbl) => {
      lbl.textContent = autoAdvance ? "Disable auto-scroll" : "Auto-scroll next";
    });
  }

  function syncAuthorFollowUI(authorName, isFollowing) {
    const clean = String(authorName || "").trim();
    if (!clean) return;
    for (const post of loadedPostsMap.values()) {
      if (String(post.fromName || "").trim() === clean) {
        post.isFollowingAuthor = isFollowing;
      }
    }
    reelsTrack.querySelectorAll(".reel-follow-pill").forEach((btn) => {
      if (String(btn.dataset.authorName || "").trim() !== clean) return;
      btn.classList.toggle("is-following", isFollowing);
      btn.classList.toggle("on", isFollowing);
      btn.dataset.following = String(isFollowing);
      const labelEl = btn.querySelector("span");
      if (labelEl) labelEl.textContent = isFollowing ? "Following" : "Follow";
      else btn.textContent = isFollowing ? "Following" : "Follow";
      btn.title = isFollowing ? `Following ${clean}` : `Follow ${clean}`;
    });
  }

  async function fetchMoreReels(tab = activeFeedTab) {
    const cleanTab = tab === "following" ? "following" : "explore";
    const state = reelsFeedStateByTab[cleanTab];
    if (!state || state.loading || !state.hasMore) return [];

    state.loading = true;
    try {
      const res = await fetch("/feed/reels", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tab: cleanTab,
          seenIds: state.seenIds,
          limit: 8,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const items = Array.isArray(data.items) ? data.items : [];
      state.hasMore = Boolean(data.hasMore);

      for (const postData of items) {
        const idStr = String(postData._id || "").trim();
        if (!idStr) continue;
        if (!state.seenSet.has(idStr)) {
          state.seenSet.add(idStr);
          state.seenIds.push(idStr);
        }
        const normalizedMedia = Array.isArray(postData.mediaLinks)
          ? postData.mediaLinks.filter(Boolean)
          : Array.isArray(postData.mediaLink)
            ? postData.mediaLink.filter(Boolean)
            : postData.mediaLink
              ? [postData.mediaLink]
              : [];
        if (!loadedPostsMap.has(idStr)) {
          loadedPostsMap.set(idStr, {
            ...postData,
            _id: idStr,
            commentCount: Number(
              postData.commentCount ??
                (Array.isArray(postData.comments) ? postData.comments.length : 0)
            ),
            mediaLinks: normalizedMedia,
            mediaTypes: Array.isArray(postData.mediaTypes) ? postData.mediaTypes : [],
            mediaPosters: Array.isArray(postData.mediaPosters) ? postData.mediaPosters : [],
            mediaHlsLinks: Array.isArray(postData.mediaHlsLinks) ? postData.mediaHlsLinks : [],
            mediaVariantStreams: Array.isArray(postData.mediaVariantStreams) ? postData.mediaVariantStreams : [],
            likes: postData.likes ?? postData.likesCount ?? 0,
            likesCount: postData.likesCount ?? postData.likes ?? 0,
            likeScores: Array.isArray(postData.likeScores) ? [...postData.likeScores] : [0, Number(postData.likes ?? postData.likesCount ?? 0) || 0, 0],
            userLikeScore: Number(postData.userLikeScore || 0),
            dominantLikeScore: Number(postData.dominantLikeScore || 1),
            likedBy: Array.isArray(postData.likedBy) ? [...postData.likedBy] : [],
          });
        } else {
          const existing = loadedPostsMap.get(idStr);
          if (existing) {
            if (Array.isArray(postData.mediaPosters)) existing.mediaPosters = postData.mediaPosters;
            if (Array.isArray(postData.mediaHlsLinks)) existing.mediaHlsLinks = postData.mediaHlsLinks;
            if (Array.isArray(postData.mediaVariantStreams)) existing.mediaVariantStreams = postData.mediaVariantStreams;
            if (Array.isArray(postData.likeScores)) existing.likeScores = [...postData.likeScores];
            if (postData.userLikeScore !== undefined) existing.userLikeScore = Number(postData.userLikeScore || 0);
            if (postData.dominantLikeScore !== undefined) existing.dominantLikeScore = Number(postData.dominantLikeScore || 1);
          }
        }
        if (!reelsOrderedPostIds.includes(idStr)) {
          reelsOrderedPostIds.push(idStr);
        }
      }
      return items;
    } catch (err) {
      console.warn("Reels FYP fetch fallback to loaded feed:", err);
      state.hasMore = false;
      return [];
    } finally {
      state.loading = false;
    }
  }

  function collectOrderedVideoItems() {
    const items = [];
    const seenPostKeys = new Set();

    const appendPostVideos = (post) => {
      if (!post) return;
      const pid = String(post._id || "");
      if (!pid || seenPostKeys.has(pid)) return;
      const authorName = String(post.fromName || "").trim();
      if (
        activeFeedTab === "following" &&
        !post.isFollowingAuthor &&
        authorName !== String(mainUser || "").trim()
      ) {
        return;
      }
      const links = Array.isArray(post.mediaLinks) ? post.mediaLinks : [];
      const posters = Array.isArray(post.mediaPosters) ? post.mediaPosters : [];
      const hlsLinks = Array.isArray(post.mediaHlsLinks) ? post.mediaHlsLinks : [];
      const variants = Array.isArray(post.mediaVariantStreams) ? post.mediaVariantStreams : [];
      let added = false;
      links.forEach((src, mediaIndex) => {
        if (isPostMediaVideo(post, src, mediaIndex)) {
          const itemKey = `${pid}::${mediaIndex}`;
          added = true;
          const variant = variants[mediaIndex] && typeof variants[mediaIndex] === "object" ? variants[mediaIndex] : {};
          const poster =
            String(posters[mediaIndex] || "").trim() ||
            `/api/reels/poster?postId=${encodeURIComponent(pid)}&index=${mediaIndex}`;
          items.push({
            key: itemKey,
            postId: pid,
            mediaIndex,
            src,
            hlsUrl: String(hlsLinks[mediaIndex] || variant.hlsUrl || "").trim(),
            vp9Url: String(variant.vp9Url || "").trim(),
            av1Url: String(variant.av1Url || "").trim(),
            poster,
            post,
          });
        }
      });
      if (added) seenPostKeys.add(pid);
    };

    for (const pid of reelsOrderedPostIds) {
      appendPostVideos(loadedPostsMap.get(pid));
    }
    for (const post of loadedPostsMap.values()) {
      appendPostVideos(post);
    }
    return items;
  }

  function updateReelsNavState(index) {
    const slides = reelsTrack.querySelectorAll(".reel-slide");
    const total = slides.length;
    const tabState = reelsFeedStateByTab[activeFeedTab];
    const hasMoreAny = Boolean(tabState?.hasMore) || postsFeedState.hasMore;
    if (reelsPrevBtn) reelsPrevBtn.disabled = index <= 0;
    if (reelsNextBtn) reelsNextBtn.disabled = index >= total - 1 && !hasMoreAny;
  }

  function showPlayStateFlash(slide, iconName) {
    const badge = slide?.querySelector(".reel-play-state");
    if (!badge) return;
    const isPlayingNow = iconName === "play_arrow";
    const kineticHost = badge.querySelector(".mmun-k-playpause");
    const kineticApi = kineticHost?._mmunKinetic;
    if (kineticApi && typeof kineticApi.setPlaying === "function") {
      kineticApi.setPlaying(!isPlayingNow, false);
      kineticApi.setPlaying(isPlayingNow, true);
    } else {
      const icon = badge.querySelector(".material-symbols-outlined");
      if (icon) {
        if (typeof window.mmunSetIcon === "function") window.mmunSetIcon(icon, iconName);
        else {
          icon.setAttribute("data-icon", iconName);
          icon.style.setProperty("--mmun-icon", `url(/Assets/navbutton-svgs/${iconName}.svg)`);
        }
      }
    }
    badge.classList.add("is-visible");
    clearTimeout(badge._flashTimer);
    badge._flashTimer = setTimeout(() => {
      badge.classList.remove("is-visible");
    }, 900);
  }

  function spawnHeartBurst(stage, clientX, clientY) {
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const x = typeof clientX === "number" ? clientX - rect.left : rect.width / 2;
    const y = typeof clientY === "number" ? clientY - rect.top : rect.height / 2;
    const burst = document.createElement("div");
    burst.className = "reel-heart-burst";
    burst.style.left = `${x}px`;
    burst.style.top = `${y}px`;
    burst.innerHTML = `<img class="mmun-heart-burst-img" src="/Assets/MMUN-red-heart-svg.svg" alt="" />`;
    stage.appendChild(burst);
    setTimeout(() => burst.remove(), 750);
  }

  function getNextReelFallback(slot, options = {}) {
    const item = slot?.slideRef?._reelItem;
    if (!item) return null;
    const tried = slot.triedUrls instanceof Set ? slot.triedUrls : (slot.triedUrls = new Set());
    const allowNativeSameHls = Boolean(options.allowNativeSameHls);
    const candidates = [];
    if (item.av1Url && supportsAv1) {
      candidates.push({ url: String(item.av1Url).trim(), isHls: false, key: String(item.av1Url).trim() });
    }
    if (item.vp9Url && supportsVp9) {
      candidates.push({ url: String(item.vp9Url).trim(), isHls: false, key: String(item.vp9Url).trim() });
    }
    const rawSrc = String(item.src || "").trim();
    if (rawSrc && !/\.m3u8(\?.*)?$/i.test(rawSrc)) {
      candidates.push({ url: rawSrc, isHls: false, key: rawSrc });
    }
    const hlsCandidate = String(item.hlsUrl || (/\.m3u8(\?.*)?$/i.test(rawSrc) ? rawSrc : "")).trim();
    if (hlsCandidate && supportsNativeHls) {
      candidates.push({
        url: hlsCandidate,
        isHls: true,
        key: allowNativeSameHls ? `native:${hlsCandidate}` : hlsCandidate,
      });
    }
    for (const c of candidates) {
      if (c.url && !tried.has(c.key) && (!allowNativeSameHls ? !tried.has(c.url) : true)) {
        return c;
      }
    }
    return null;
  }

  function classifyReelHost(url) {
    const raw = String(url || "").trim();
    if (!raw) return "missing";
    if (raw.startsWith("blob:")) return "hls-mse-blob";
    try {
      const host = new URL(raw, window.location.origin).hostname.toLowerCase();
      if (host.includes("imagekit.io")) return "ImageKit";
      if (host.includes("r2.dev") || host.includes("r2.cloudflarestorage.com")) return "Cloudflare R2";
      if (host.includes("rickdeazer.com")) return "Cloudflare/CustomDomain";
      return host;
    } catch {
      return "invalid-url";
    }
  }

  function explainReelFailure(url, httpCode, errType) {
    const host = classifyReelHost(url);
    const code = Number(httpCode || 0);
    if (!String(url || "").trim()) {
      return "Missing media URL in post data (mediaLinks/mediaHlsLinks empty).";
    }
    if (code === 429 && host === "ImageKit") {
      return "ImageKit HTTP 429 (Bandwidth Limit Exceeded). Migrate this post's video/HLS/poster to Cloudflare R2.";
    }
    if (code === 429) {
      return `HTTP 429 rate limit on ${host}.`;
    }
    if (code === 403) {
      return `HTTP 403 forbidden on ${host}. Check R2 public access, hotlink rules, or Cloudflare Bot Fight Mode.`;
    }
    if (code === 404) {
      return `HTTP 404 missing file on ${host}. Verify the uploaded master.m3u8/video path.`;
    }
    if (code === 0 && String(errType || "").includes("NETWORK")) {
      return `Network/CORS failure (status 0) on ${host}. Check R2 CORS (Allow Origin + GET/HEAD + Range) or Cloudflare challenge.`;
    }
    if (String(errType || "").includes("MEDIA_ERROR")) {
      return `HLS/MSE media decode error on ${host}. Check segment Content-Type (video/mp2t) or codec compatibility.`;
    }
    return `Playback error (${code || errType || "unknown"}) on ${host}.`;
  }

  function showReelErrorOverlay() {
    // Error overlays intentionally disabled on reels page
  }

  window.MMUNReelDebug = function MMUNReelDebug() {
    const slides = Array.from(reelsTrack.querySelectorAll(".reel-slide"));
    const rows = slides.map((slide, idx) => {
      const item = slide._reelItem || {};
      const slot = getSlotForSlideIndex(idx);
      const video = slide.querySelector("video.reel-video");
      const url = item.hlsUrl || item.src || "";
      const srcAttr = video ? video.getAttribute("src") : null;
      const srcType = !srcAttr ? "none" : srcAttr.startsWith("blob:") ? "blob(hls)" : /\.m3u8/i.test(srcAttr) ? "m3u8" : "direct";
      const code = Number(slot?.lastErrorHttpCode || 0);
      const diagnosis = slot?.failed
        ? explainReelFailure(url, code, slot.lastErrorType || "")
        : video && video.readyState >= 2
          ? "Ready / Playing"
          : !url
            ? "Missing URL in post"
            : slot
              ? `Attached (${slot.mode}, preload=${video?.preload || "?"})`
              : "Outside 4-slot window (lazy)";
      return {
        idx,
        active: slide.dataset.reelActive === "1",
        postId: slide.dataset.postId || "",
        host: classifyReelHost(url),
        mode: slot?.mode || "unmounted",
        preload: video?.preload || "-",
        srcType,
        readyState: video ? video.readyState : -1,
        httpCode: code || "-",
        failed: Boolean(slot?.failed),
        diagnosis,
        url,
      };
    });
    console.info(
      `[MMUN Reel Debug] ${rows.length} slide(s) | Hls.js=${typeof window.Hls === "function" && window.Hls.isSupported()} | nativeHls=${supportsNativeHls}`
    );
    if (typeof console.table === "function") {
      console.table(rows.map(({ url, ...rest }) => rest));
    }
    return rows;
  };

  function attachPooledVideoToSlide(slide, slideIdx, mode, initialSeekSeconds = null, forceReload = false) {
    if (!slide || slideIdx < 0) return null;
    const item = slide._reelItem;
    if (!item) return null;

    const slot = reelVideoPool[slideIdx % REEL_POOL_SIZE];
    const stage = slide.querySelector(".reel-stage");
    if (!slot || !stage) return null;

    const video = slot.video;
    const soundOn = typeof window.MMUNVideoSound?.get === "function" ? window.MMUNVideoSound.get() : true;
    const stream = resolveBestReelStream(item);
    const posterUrl = String(item.poster || slide.dataset.poster || "").trim();
    const hasAttachedMedia = Boolean(slot.hls || video.getAttribute("src") || video.currentSrc);

    const canRetryPreloadFailure =
      mode === "current" && slot.failed && slot.failedInPreload && slot.lastErrorHttpCode !== 404 && slot.lastErrorHttpCode !== 403;

    const needsReload =
      forceReload ||
      slot.slideIndex !== slideIdx ||
      slot.sourceKey !== item.key ||
      slot.slideRef !== slide ||
      slot.streamUrl !== stream.url ||
      (!hasAttachedMedia && (!slot.failed || canRetryPreloadFailure));

    if (needsReload) {
      abortAndClearSlot(slot);
      slot.slideRef = slide;
      slot.slideIndex = slideIdx;
      slot.sourceKey = item.key;
      slot.streamUrl = stream.url;
      slot.isHls = stream.isHls;
      slot.triedUrls = new Set(stream.url ? [stream.url] : []);

      if (posterUrl) video.setAttribute("poster", posterUrl);
      video.preload = mode === "current" || isReelPreloadMode(mode) ? "auto" : "metadata";
      stage.classList.remove("is-video-ready");
      stage.querySelector(".reel-error-retry")?.remove();
      stage.insertBefore(video, stage.firstChild);

      if (typeof window.MMUNAttachVideoTimeline === "function") {
        window.MMUNAttachVideoTimeline(video, stage);
      }

      if (!stream.url) {
        const directFallback = getNextReelFallback(slot);
        if (directFallback) {
          slot.triedUrls.add(directFallback.key || directFallback.url);
          slot.streamUrl = directFallback.url;
          slot.isHls = directFallback.isHls;
          video.src = directFallback.url;
          video.preload = mode === "current" || isReelPreloadMode(mode) ? "auto" : "metadata";
        } else {
          slot.failed = true;
          slot.failedInPreload = isReelPreloadMode(mode);
          slide.querySelector(".reel-loader")?.classList.add("hidden");
        }
      } else if (stream.isHls && typeof window.Hls === "function" && window.Hls.isSupported()) {
        const isPreloadMode = isReelPreloadMode(mode);
        const hls = new window.Hls({
          enableWorker: true,
          lowLatencyMode: false,
          startLevel: 0,
          startFragPrefetch: true,
          abrBandWidthFactor: 0.72,
          abrBandWidthUpFactor: 0.65,
          abrEwmaDefaultEstimate: 500000,
          capLevelToPlayerSize: true,
          capLevelOnFPSDrop: true,
          autoStartLoad: true,
          maxBufferLength: isPreloadMode ? REEL_PRELOAD_TARGET_SEC : 12,
          maxMaxBufferLength: isPreloadMode ? REEL_PRELOAD_TARGET_SEC + 2 : 24,
          maxBufferSize: isPreloadMode ? 8 * 1000 * 1000 : 20 * 1000 * 1000,
          backBufferLength: isPreloadMode ? 4 : 10,
        });
        let netErrorRetries = 0;
        let mediaErrorRetries = 0;
        slot.hls = hls;
        slot.mode = mode;
        slot.pausedForPreloadCap = false;
        slot.activatedAtMs = mode === "current" ? Date.now() : 0;
        hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
          applySmartQualityCap(slot, true);
        });
        hls.on(window.Hls.Events.FRAG_LOADED, (_evt, data) => {
          reelSmartBrain.recordFragLoaded(data);
          if (slot.mode === "current" && slot.slideIndex === activeSlideIndex) {
            applySmartQualityCap(slot);
            maybeTriggerNextPreload(slot, slot.slideIndex);
          } else if (isReelPreloadMode(slot.mode)) {
            enforcePreloadBufferCap(slot);
          }
        });
        hls.on(window.Hls.Events.FRAG_BUFFERED, () => {
          if (isReelPreloadMode(slot.mode)) {
            enforcePreloadBufferCap(slot);
          }
        });
        hls.on(window.Hls.Events.BUFFER_EOS, () => {
          slot.eosReached = true;
          if (slot.mode === "current" && slot.slideIndex === activeSlideIndex) {
            maybeTriggerNextPreload(slot, slot.slideIndex, { force: true, boostNext: true });
          }
        });
        hls.on(window.Hls.Events.ERROR, (_evt, data) => {
          if (!data?.fatal || slot.hls !== hls) return;
          const httpCode = Number(data?.response?.code || data?.networkDetails?.status || 0);
          slot.lastErrorHttpCode = httpCode;
          const isTerminalNetwork =
            data.type === window.Hls.ErrorTypes.NETWORK_ERROR &&
            (httpCode === 403 ||
              httpCode === 404 ||
              httpCode === 429 ||
              (httpCode === 0 && netErrorRetries >= 1) ||
              netErrorRetries >= 2);

          if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR && !isTerminalNetwork) {
            netErrorRetries += 1;
            try {
              hls.startLoad();
            } catch {}
          } else if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR && mediaErrorRetries < 2) {
            mediaErrorRetries += 1;
            try {
              hls.recoverMediaError();
            } catch {}
          } else {
            // Stop retrying on CORS/4xx/429/terminal errors and fall back cleanly
            slot.lastErrorType = String(data.type || "");
            const isBlockedHttp = httpCode === 403 || httpCode === 404 || httpCode === 429;
            console.warn("[MMUN Reel Debug]", {
              postId: item.postId,
              host: classifyReelHost(stream.url),
              httpCode: httpCode || 0,
              errorType: data.type,
              errorDetails: data.details || "",
              url: stream.url,
              diagnosis: explainReelFailure(stream.url, httpCode, data.type),
            });
            try {
              hls.destroy();
            } catch {}
            slot.hls = null;
            slot.isHls = false;
            slide.querySelector(".reel-loader")?.classList.add("hidden");
            const fallback = getNextReelFallback(slot, { allowNativeSameHls: !isBlockedHttp });
            if (fallback) {
              slot.triedUrls.add(fallback.key || fallback.url);
              slot.streamUrl = fallback.url;
              slot.isHls = fallback.isHls;
              video.src = fallback.url;
              video.preload = slot.mode === "current" || isReelPreloadMode(slot.mode) ? "auto" : "metadata";
              try {
                video.load();
              } catch {}
              if (slot.mode === "current") video.play().catch(() => {});
            } else {
              slot.failed = true;
              slot.failedInPreload = isReelPreloadMode(slot.mode);
            }
          }
        });
        let hlsStarted = false;
        try {
          hls.loadSource(stream.url);
          hls.attachMedia(video);
          hlsStarted = true;
        } catch (err) {
          console.warn(`[Reels] HLS init failed for ${item.postId}:`, err);
          try {
            hls.destroy();
          } catch {}
          slot.hls = null;
          slot.isHls = false;
        }
        if (!hlsStarted) {
          const fallback = getNextReelFallback(slot, { allowNativeSameHls: true });
          if (fallback) {
            slot.triedUrls.add(fallback.key || fallback.url);
            slot.streamUrl = fallback.url;
            slot.isHls = fallback.isHls;
            video.src = fallback.url;
            video.preload = mode === "current" || isReelPreloadMode(mode) ? "auto" : "metadata";
            try {
              video.load();
            } catch {}
          } else {
            slot.failed = true;
            slot.failedInPreload = isReelPreloadMode(mode);
          }
        }
      } else {
        video.src = stream.url;
        video.preload = mode === "current" || isReelPreloadMode(mode) ? "auto" : "metadata";
      }
    } else if (slot.hls && mode === "current" && slot.mode !== "current") {
      // Promote preloaded Next / Warmup slot cleanly while keeping Smart Brain quality guardrails active
      slot.mode = mode;
      slot.activatedAtMs = Date.now();
      slot.pausedForRescue = false;
      slot.pausedForPreloadCap = false;
      try {
        slot.hls.config.maxBufferLength = 12;
        slot.hls.config.maxMaxBufferLength = 24;
        slot.hls.config.maxBufferSize = 20 * 1000 * 1000;
        slot.hls.config.backBufferLength = 10;
        applySmartQualityCap(slot, true);
        slot.hls.startLoad();
      } catch {}
    } else if (!slot.hls && !slot.failed) {
      video.preload = mode === "current" || isReelPreloadMode(mode) ? "auto" : "metadata";
    }

    slot.mode = mode;
    if (mode === "current" && !slot.activatedAtMs) {
      slot.activatedAtMs = Date.now();
    }
    video.loop = !autoAdvance;

    if (mode === "current") {
      const myToken = (slot.playToken = (slot.playToken || 0) + 1);
      video.muted = !soundOn;
      if (typeof initialSeekSeconds === "number" && initialSeekSeconds > 0) {
        const applySeek = () => {
          try {
            if (Number.isFinite(video.duration) && video.duration > 0) {
              video.currentTime = Math.min(initialSeekSeconds, Math.max(0, video.duration - 0.1));
            }
          } catch {}
        };
        if (video.readyState >= 1) applySeek();
        else video.addEventListener("loadedmetadata", applySeek, { once: true });
      }
      if (video.readyState >= 2) {
        stage.classList.add("is-video-ready");
      }
      const playPromise = video.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            if (slot.playToken !== myToken || slot.mode !== "current" || slot.slideIndex !== activeSlideIndex || !reelsOpen) {
              try {
                video.muted = true;
                video.pause();
              } catch {}
              return;
            }
            reelWatchTracker.playingSinceMs = Date.now();
            if (!watchCleanActive) {
              scheduleWatchClean();
            }
          })
          .catch((err) => {
            if (slot.playToken !== myToken || slot.mode !== "current" || slot.slideIndex !== activeSlideIndex || !reelsOpen) {
              return;
            }
            if (
              !video.muted &&
              (err?.name === "NotAllowedError" ||
                /notallowed|gesture|interact/i.test(String(err?.message || "")))
            ) {
              video.muted = true;
              if (typeof window.MMUNVideoSound?.set === "function") {
                window.MMUNVideoSound.set(false);
              }
              video
                .play()
                .then(() => {
                  if (slot.playToken !== myToken || slot.mode !== "current" || slot.slideIndex !== activeSlideIndex || !reelsOpen) {
                    try {
                      video.pause();
                    } catch {}
                    return;
                  }
                  reelWatchTracker.playingSinceMs = Date.now();
                  if (!watchCleanActive) scheduleWatchClean();
                })
                .catch(() => {});
            }
          });
      }
    } else {
      slot.playToken = (slot.playToken || 0) + 1;
      try {
        video.muted = true;
        video.pause();
        if (isReelPreloadMode(mode) && video.readyState >= 1 && video.currentTime > 0.1) {
          video.currentTime = 0;
        }
      } catch {}
    }

    return slot;
  }

  function activateSlideAt(index, initialSeekSeconds = null) {
    const slides = Array.from(reelsTrack.querySelectorAll(".reel-slide"));
    if (!slides.length) return;
    const safeIdx = Math.max(0, Math.min(slides.length - 1, index));

    const prevPostId = reelWatchTracker.postId;
    const nextPostId = String(slides[safeIdx]?.dataset?.postId || "").trim();
    if (prevPostId && prevPostId !== nextPostId) {
      flushCurrentReelWatchSample();
    }
    reelWatchTracker.postId = nextPostId;
    reelWatchTracker.playingSinceMs = 0;

    activeSlideIndex = safeIdx;
    updateReelsNavState(safeIdx);
    reelsSection.classList.toggle("is-watch-clean", watchCleanActive && !cleanHud);

    // 4-Slot Window: [safeIdx - 1, safeIdx, safeIdx + 1, safeIdx + 2]
    const prevIdx = safeIdx - 1;
    const nextIdx = safeIdx + 1 < slides.length ? safeIdx + 1 : -1;
    const next2Idx = safeIdx + 2 < slides.length ? safeIdx + 2 : -1;
    const windowIndices = new Set([safeIdx]);
    if (prevIdx >= 0) windowIndices.add(prevIdx);
    if (nextIdx >= 0) windowIndices.add(nextIdx);
    if (next2Idx >= 0) windowIndices.add(next2Idx);

    // Mark active slide exclusively so syncAllMuteIcons never unmutes off-screen reels
    slides.forEach((s, i) => {
      if (i === safeIdx) s.dataset.reelActive = "1";
      else delete s.dataset.reelActive;
    });

    clearNextPreloadTimer();

    // Immediately silence & pause every slot except the incoming active slot (zero ghost audio)
    const incomingActiveSlot = reelVideoPool[safeIdx % REEL_POOL_SIZE];
    enforceSingleActiveAudio(incomingActiveSlot);

    // Cancel pending network requests & destroy HLS on any skipped/out-of-window slot immediately
    for (const slot of reelVideoPool) {
      const targetSlide = slides[slot.slideIndex];
      const expectedKey = targetSlide?._reelItem?.key || "";
      if (!windowIndices.has(slot.slideIndex) || (expectedKey && slot.sourceKey !== expectedKey)) {
        abortAndClearSlot(slot);
      }
    }

    // 1. Play Current immediately
    const currentSlot = attachPooledVideoToSlide(slides[safeIdx], safeIdx, "current", initialSeekSeconds);

    // 2. Keep Previous paused and muted (ready if user swipes back)
    if (prevIdx >= 0 && slides[prevIdx]) {
      attachPooledVideoToSlide(slides[prevIdx], prevIdx, "prev");
    }

    // 3. Proactive Next + Next2 preloading inside the 4-video pool
    if (nextIdx >= 0 && slides[nextIdx] && currentSlot) {
      maybeTriggerNextPreload(currentSlot, safeIdx);
    }

    const tabState = reelsFeedStateByTab[activeFeedTab];
    if (safeIdx >= slides.length - 2 && tabState && tabState.hasMore && !tabState.loading) {
      fetchMoreReels(activeFeedTab).then(() => {
        renderMissingReelSlides();
        updateReelsNavState(activeSlideIndex);
      });
    } else if (safeIdx >= slides.length - 2 && postsFeedState.hasMore && !postsFeedState.loading) {
      fetchMorePosts(false).then(() => {
        renderMissingReelSlides();
        updateReelsNavState(activeSlideIndex);
      });
    }
  }

  function ensureReelsObserver() {
    if (reelsObserver || typeof IntersectionObserver === "undefined") return;
    reelsObserver = new IntersectionObserver(
      (entries) => {
        if (!reelsOpen || Date.now() < reelsProgrammaticJumpUntil) return;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.65) {
            const slides = Array.from(reelsTrack.querySelectorAll(".reel-slide"));
            const idx = slides.indexOf(entry.target);
            if (idx !== -1 && idx !== activeSlideIndex) {
              activateSlideAt(idx);
            }
            break;
          }
        }
      },
      { root: reelsTrack, threshold: [0.65] },
    );
  }

  async function toggleReelLike(slide, forceLikeOnly = false) {
    const likeBtn = slide?.querySelector(".reel-like-btn");
    const postId = String(slide?.dataset?.postId || "");
    if (!likeBtn || !postId) return;

    const wl = window.MMUNWeightedLike;
    const snap = getPostLikeSnapshot(postId);
    const wasLiked = snap.liked;
    if (forceLikeOnly && wasLiked) return;

    if (!wasLiked) {
      if (wl) wl.playScoreBurst(likeBtn, 1);
      sendWeightedPostLike(postId, "set", 1, true);
    } else if (!forceLikeOnly) {
      sendWeightedPostLike(postId, "unlike", null, true);
    }
  }

  function buildReelSlideElement(item, isPriority = false) {
    const post = item.post || {};
    const postId = String(item.postId || post._id || "");
    const wl = window.MMUNWeightedLike;
    const rawLikes = Number(post.likes ?? post.likesCount ?? 0);
    const likeScores = wl ? wl.normalizeScores(post.likeScores, rawLikes) : [0, rawLikes, 0];
    const likesCount = wl ? wl.getTotalScore(likeScores, 0) : rawLikes;
    const likedByList = Array.isArray(post.likedBy) ? post.likedBy : [];
    const isLiked = Number(post.userLikeScore || 0) > 0 || likedByList.includes(mainUser);
    const userLikeScore = Number(post.userLikeScore || (isLiked ? 1 : 0));
    const dominantLikeScore = Number(post.dominantLikeScore || (wl ? wl.getDominantScore(likeScores, likesCount) : 1));
    const displayLikeScore = isLiked && (userLikeScore === 5 || userLikeScore === 3) ? userLikeScore : dominantLikeScore;
    const domHeartSrc = wl ? wl.getHeartSrc(displayLikeScore, true) : "/Assets/MMUN-red-heart-svg.svg";
    const domClass = wl
      ? wl.getScoreClass(isLiked, displayLikeScore)
      : isLiked
        ? displayLikeScore === 5
          ? "is-wl-green"
          : displayLikeScore === 3
            ? "is-wl-blue"
            : "is-wl-red"
        : "";
    const wlTopOpt = wl ? wl.renderOptionMarkup(5, "floating") : "";
    const wlBotOpt = wl ? wl.renderOptionMarkup(3, "floating") : "";
    const isSaved = savedPostIdsSet.has(postId);
    const commentCount = Number(
      post.commentCount ?? (Array.isArray(post.comments) ? post.comments.length : 0),
    );
    const authorName = String(post.fromName || "Campus Creator");
    const isSelf =
      Boolean(mainUser) &&
      authorName.trim().toLowerCase() === String(mainUser || "").trim().toLowerCase();
    const isFollowing = Boolean(post.isFollowingAuthor);
    const authorPic = post.fromPic || "/default-avatar.png";
    const timeLabel = post.date || post.createdAt ? timeAgo(post.date || post.createdAt) : "Just now";
    const desc = String(post.description || "");
    const soundOn = typeof window.MMUNVideoSound?.get === "function" ? window.MMUNVideoSound.get() : false;

    const slide = document.createElement("article");
    slide.className = "reel-slide";
    slide.dataset.reelKey = item.key;
    slide.dataset.postId = postId;
    slide.dataset.mediaIndex = String(item.mediaIndex);
    slide.dataset.rawSrc = String(item.src || "");
    slide.dataset.poster = String(item.poster || "");
    slide._reelItem = item;

    const posterMarkup = item.poster
      ? `<img class="reel-poster-backdrop" src="${escapeHtmlAttr(item.poster)}" alt="" decoding="async" loading="${isPriority ? "eager" : "lazy"}" ${isPriority ? 'fetchpriority="high"' : ""} />`
      : "";

    slide.innerHTML = `
      <div class="reel-stage">
        ${posterMarkup}

        <div class="reel-loader loads hidden">
          <div class="loadB"></div>
        </div>

        <div class="reel-speed-badge hidden" aria-hidden="true">
          <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/play_arrow.svg)" data-icon="fast_forward" aria-hidden="true"></span>
          <span>2x Speed</span>
        </div>

        <div class="reel-play-state" aria-hidden="true">
          <div class="reel-play-state-kinetic"></div>
        </div>

        <div class="reel-scrim"></div>

        <div class="reel-actions">
          <div class="mmun-wl-wrap mmun-wl-wrap--reel">
            ${wlTopOpt}
            <button type="button" class="reel-action-btn reel-like-btn ${isLiked ? "liked" : ""} ${domClass}" data-post-id="${escapeHtmlAttr(postId)}" data-liked="${isLiked}" data-user-score="${userLikeScore}" data-dominant-score="${dominantLikeScore}" data-like-scores="${escapeHtmlAttr(JSON.stringify(likeScores))}" aria-label="Like video">
              <svg class="mmun-pad-heart" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
              </svg>
              <span class="reel-action-count reel-like-count">${likesCount}</span>
            </button>
            ${wlBotOpt}
          </div>

          <button type="button" class="reel-action-btn reel-comment-btn" data-post-id="${escapeHtmlAttr(postId)}" aria-label="Comments">
            <svg class="mmun-pad-svg" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="none" stroke="#ffffff" stroke-width="2" stroke-linejoin="round" d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
            </svg>
            <span class="reel-action-count reel-comment-count">${commentCount}</span>
          </button>

          <button type="button" class="reel-action-btn reel-save-btn ${isSaved ? "is-saved" : ""}" data-post-id="${escapeHtmlAttr(postId)}" data-saved="${isSaved}" aria-label="Save reel">
            <svg class="mmun-pad-svg" viewBox="0 0 24 24" aria-hidden="true">
              <path class="mmun-pad-save-path" fill="${isSaved ? "#ffffff" : "none"}" stroke="#ffffff" stroke-width="2" stroke-linejoin="round" d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2z"/>
            </svg>
            <span class="reel-action-count reel-save-label">${isSaved ? "Saved" : "Save"}</span>
          </button>

          <button type="button" class="reel-action-btn reel-share-btn" data-post-id="${escapeHtmlAttr(postId)}" aria-label="Share video">
            <svg class="mmun-pad-svg" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="none" stroke="#ffffff" stroke-width="2" stroke-linejoin="round" d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/>
            </svg>
            <span class="reel-action-count">Share</span>
          </button>

          <button type="button" class="reel-action-btn reel-more-btn" aria-label="More options">
            <svg class="mmun-pad-svg" viewBox="0 0 24 24" aria-hidden="true">
              <circle class="dot-c d1" cx="6" cy="12" r="2" fill="#ffffff"/>
              <circle class="dot-c d2" cx="12" cy="12" r="2" fill="#ffffff"/>
              <circle class="dot-c d3" cx="18" cy="12" r="2" fill="#ffffff"/>
            </svg>
          </button>

          <div class="reel-more-popover" role="menu">
            <button type="button" class="cmt-pop-btn reel-pop-create">
              <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/add.svg)" data-icon="add_box" aria-hidden="true"></span>
              <span>Post a reel</span>
            </button>
            <button type="button" class="cmt-pop-btn reel-pop-autonext">
              <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/play_arrow.svg)" data-icon="autoplay" aria-hidden="true"></span>
              <span>${autoAdvance ? "Disable auto-scroll" : "Auto-scroll next"}</span>
            </button>
            <button type="button" class="cmt-pop-btn reel-pop-clean">
              <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/visibility.svg)" data-icon="visibility_off" aria-hidden="true"></span>
              <span>Clean view</span>
            </button>
            <button type="button" class="cmt-pop-btn reel-pop-keepcontrols">
              <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/visibility.svg)" data-icon="visibility" aria-hidden="true"></span>
              <span>${keepControlsVisible ? "Auto-hide controls" : "Stop auto-hiding controls"}</span>
            </button>
            <button type="button" class="cmt-pop-btn reel-pop-copy">
              <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/link.svg)" data-icon="link" aria-hidden="true"></span>
              <span>Copy link</span>
            </button>
            ${
              isSelf
                ? `<button type="button" class="cmt-pop-btn reel-pop-edit">
                    <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/edit.svg)" data-icon="edit" aria-hidden="true"></span>
                    <span>Edit description</span>
                  </button>
                  <button type="button" class="cmt-pop-btn is-danger reel-pop-delete">
                    <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/delete.svg)" data-icon="delete" aria-hidden="true"></span>
                    <span>Delete reel</span>
                  </button>`
                : `<button type="button" class="cmt-pop-btn is-danger reel-pop-report">
                    <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/flag.svg)" data-icon="flag" aria-hidden="true"></span>
                    <span>Report reel</span>
                  </button>`
            }
          </div>
        </div>

        <div class="reel-bottom-hud">
          <div class="reel-meta">
            <div class="reel-author-row">
              <img class="reel-author-pic" src="${escapeHtmlAttr(authorPic)}" alt="${escapeHtmlAttr(authorName)}" />
              <div class="reel-author-meta">
                <span>@${escapeHtmlAttr(authorName)}</span>
                <span class="reel-author-time">· ${escapeHtmlAttr(timeLabel)}</span>
              </div>
              ${
                !isSelf
                  ? `<button type="button" class="reel-follow-pill ${isFollowing ? "is-following on" : ""}" data-author-name="${escapeHtmlAttr(authorName)}" data-following="${isFollowing}"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="plus" d="M12 5v14M5 12h14"/><path class="check" d="M5 13l4.5 4.5L19 7"/></svg><span>${isFollowing ? "Following" : "Follow"}</span></button>`
                  : ""
              }
            </div>
            ${desc ? `<p class="reel-caption" title="Tap to expand">${formatReelCaption(desc)}</p>` : ""}
          </div>

          <div class="mmun-timeline-wrap">
            <div class="mmun-timeline-row">
              <div class="mmun-timeline" role="slider" aria-label="Reel video timeline">
                <div class="mmun-timeline-track">
                  <div class="mmun-timeline-buffer"></div>
                  <div class="mmun-timeline-played"></div>
                  <div class="mmun-timeline-thumb"></div>
                </div>
              </div>
              <span class="mmun-timeline-time">0:00 / 0:00</span>
              <span class="mmun-buffer-stat" title="Preloaded buffer">0% buf</span>
            </div>
          </div>
        </div>
      </div>
    `;

    const stage = slide.querySelector(".reel-stage");
    const playStateKinetic = slide.querySelector(".reel-play-state-kinetic");
    if (playStateKinetic && window.MMUNIconEngine) {
      window.MMUNIconEngine.mountPlayPause(playStateKinetic, {
        size: 72,
        playing: true,
        interactive: false,
      });
    }
    // Click on stage background toggles HUD or forwards to play/pause when video isn't mounted yet
    if (stage) {
      stage.addEventListener("click", (e) => {
        if (e.target.closest(".reel-actions, .reel-bottom-hud, .reel-more-popover, .mmun-timeline-wrap, button, a")) {
          return;
        }
        const vid = stage.querySelector("video.reel-video");
        if (vid && e.target !== vid) {
          vid.click();
        }
      });
    }

    const openAuthor = (el) => {
      if (authorName && typeof visitUser === "function") visitUser(authorName, el);
    };
    slide.querySelector(".reel-author-meta")?.addEventListener("click", (e) => {
      e.stopPropagation();
      openAuthor(e.currentTarget);
    });
    slide.querySelector(".reel-author-pic")?.addEventListener("click", (e) => {
      e.stopPropagation();
      openAuthor(e.currentTarget);
    });

    const followBtn = slide.querySelector(".reel-follow-pill");
    if (followBtn) {
      followBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        clearWatchClean();
        scheduleWatchClean();
        if (!authorName) return;
        const wasFollowing = followBtn.classList.contains("is-following");
        const nextFollowing = !wasFollowing;
        syncAuthorFollowUI(authorName, nextFollowing);
        try {
          const res = await fetch("/toggleFollow", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ from: mainUser, to: authorName }),
          });
          if (!res.ok) throw new Error("Follow request failed");
          showSaveToast(nextFollowing ? `Following @${authorName}` : `Unfollowed @${authorName}`);
        } catch {
          syncAuthorFollowUI(authorName, wasFollowing);
          showSaveToast("Could not update follow status", true);
        }
      });
    }

    const caption = slide.querySelector(".reel-caption");
    if (caption) {
      caption.addEventListener("click", (e) => {
        e.stopPropagation();
        caption.classList.toggle("is-expanded");
        clearWatchClean();
        scheduleWatchClean();
      });
    }

    const likeBtn = slide.querySelector(".reel-like-btn");
    if (likeBtn) {
      bindSharedPostLikeControl(postId, likeBtn);
    }

    const commentBtn = slide.querySelector(".reel-comment-btn");
    if (commentBtn) {
      commentBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        commentBtn.classList.remove("ping");
        void commentBtn.offsetWidth;
        commentBtn.classList.add("ping");
        if (postId && typeof window.openPostCommentsDrawer === "function") {
          window.openPostCommentsDrawer(postId);
        }
      });
    }

    const saveBtn = slide.querySelector(".reel-save-btn");
    if (saveBtn) {
      saveBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        clearWatchClean();
        scheduleWatchClean();
        if (!postId) return;
        const wasSaved = saveBtn.classList.contains("is-saved");
        const nextSaved = !wasSaved;
        saveBtn.classList.remove("is-save-anim");
        void saveBtn.offsetWidth;
        saveBtn.classList.add("is-save-anim");
        if (nextSaved) savedPostIdsSet.add(postId);
        else savedPostIdsSet.delete(postId);
        syncSavedPostUI(postId, nextSaved);

        try {
          const res = await fetch(`/posts/${encodeURIComponent(postId)}/save`, {
            method: "POST",
            credentials: "same-origin",
          });
          const data = await res.json();
          if (!res.ok || !data.success) throw new Error(data.error || "Could not save reel");
          const persisted = Boolean(data.saved);
          if (persisted) savedPostIdsSet.add(postId);
          else savedPostIdsSet.delete(postId);
          syncSavedPostUI(postId, persisted);
          showSaveToast(persisted ? "Reel saved to your collection" : "Removed from saved");
        } catch (err) {
          if (wasSaved) savedPostIdsSet.add(postId);
          else savedPostIdsSet.delete(postId);
          syncSavedPostUI(postId, wasSaved);
          showSaveToast(err.message || "Could not save reel", true);
        }
      });
    }

    const shareBtn = slide.querySelector(".reel-share-btn");
    if (shareBtn) {
      shareBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        clearWatchClean();
        shareBtn.classList.remove("fly");
        void shareBtn.offsetWidth;
        shareBtn.classList.add("fly");
        if (!postId) return;
        const shareTitle = desc ? desc.slice(0, 72) : `${authorName}'s reel on MMUN`;
        const shareText = desc ? `${authorName}: ${desc.slice(0, 110)}` : "Watch this reel on MMUN";
        const postUrl = `${window.location.origin}/modern/post/${encodeURIComponent(postId)}`;
        if (window.MMUNShare) {
          await window.MMUNShare.shareItem({
            type: "post",
            id: postId,
            title: shareTitle,
            text: shareText,
            fallbackPath: `/modern/post/${encodeURIComponent(postId)}`,
            triggerEl: shareBtn,
          });
        } else if (navigator.share) {
          try {
            await navigator.share({ title: shareTitle, text: shareText, url: postUrl });
          } catch {}
        }
      });
    }

    const moreBtn = slide.querySelector(".reel-more-btn");
    const morePopover = slide.querySelector(".reel-more-popover");
    if (moreBtn && morePopover) {
      moreBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const wasOpen = morePopover.classList.contains("open");
        reelsTrack.querySelectorAll(".reel-more-popover.open").forEach((p) => p.classList.remove("open"));
        reelsTrack.querySelectorAll(".reel-more-btn.open").forEach((b) => b.classList.remove("open"));
        if (!wasOpen) {
          clearWatchClean();
          const autoLbl = morePopover.querySelector(".reel-pop-autonext span:last-child");
          if (autoLbl) autoLbl.textContent = autoAdvance ? "Disable auto-scroll" : "Auto-scroll next";
          const keepLbl = morePopover.querySelector(".reel-pop-keepcontrols span:last-child");
          if (keepLbl) keepLbl.textContent = keepControlsVisible ? "Auto-hide controls" : "Stop auto-hiding controls";
          morePopover.classList.add("open");
          moreBtn.classList.add("open");
        } else {
          scheduleWatchClean();
        }
      });

      morePopover.querySelector(".reel-pop-create")?.addEventListener("click", (e) => {
        e.stopPropagation();
        morePopover.classList.remove("open");
        closeReelsSection(false);
        setTimeout(() => {
          if (typeof showCreatePosts === "function") showCreatePosts();
        }, 60);
      });

      morePopover.querySelector(".reel-pop-autonext")?.addEventListener("click", (e) => {
        e.stopPropagation();
        morePopover.classList.remove("open");
        autoAdvance = !autoAdvance;
        syncAutoNextUI();
        scheduleWatchClean();
        showSaveToast(autoAdvance ? "Auto-scroll enabled" : "Auto-scroll off");
      });

      morePopover.querySelector(".reel-pop-clean")?.addEventListener("click", (e) => {
        e.stopPropagation();
        morePopover.classList.remove("open");
        cleanHud = !cleanHud;
        syncCleanHudUI();
      });

      morePopover.querySelector(".reel-pop-keepcontrols")?.addEventListener("click", (e) => {
        e.stopPropagation();
        morePopover.classList.remove("open");
        keepControlsVisible = !keepControlsVisible;
        try {
          window.localStorage.setItem(KEEP_CONTROLS_KEY, keepControlsVisible ? "1" : "0");
        } catch {}
        syncKeepControlsUI();
        showSaveToast(keepControlsVisible ? "Controls will stay visible" : "Auto-hide controls on");
      });

      morePopover.querySelector(".reel-pop-copy")?.addEventListener("click", async (e) => {
        e.stopPropagation();
        morePopover.classList.remove("open");
        scheduleWatchClean();
        if (window.MMUNShare?.copyLink && postId) {
          await window.MMUNShare.copyLink({
            type: "post",
            id: postId,
            title: desc ? desc.slice(0, 72) : `${authorName}'s reel on MMUN`,
          });
        }
      });

      morePopover.querySelector(".reel-pop-edit")?.addEventListener("click", (e) => {
        e.stopPropagation();
        morePopover.classList.remove("open");
        clearWatchClean();
        openReelEditModal(postId);
      });

      morePopover.querySelector(".reel-pop-delete")?.addEventListener("click", (e) => {
        e.stopPropagation();
        morePopover.classList.remove("open");
        clearWatchClean();
        openReelDeleteModal(postId);
      });

      morePopover.querySelector(".reel-pop-report")?.addEventListener("click", async (e) => {
        e.stopPropagation();
        morePopover.classList.remove("open");
        scheduleWatchClean();
        if (!postId) return;
        try {
          const res = await fetch(`/posts/${encodeURIComponent(postId)}/report`, {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reason: "Reported from Reels" }),
          });
          const data = await res.json();
          if (!res.ok || !data.success) throw new Error(data.error || "Report failed");
          showSaveToast(data.message || "Reel reported");
        } catch (err) {
          showSaveToast(err.message || "Could not report reel", true);
        }
      });
    }

    return slide;
  }

  function ensureReelModalRoot() {
    let root = document.getElementById("reelOwnerModalRoot");
    if (root) return root;
    root = document.createElement("div");
    root.id = "reelOwnerModalRoot";
    root.className = "reel-owner-modal-backdrop hidden";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.addEventListener("click", (e) => {
      if (e.target === root) closeReelOwnerModal();
    });
    document.body.appendChild(root);
    return root;
  }

  function closeReelOwnerModal() {
    const root = document.getElementById("reelOwnerModalRoot");
    if (!root) return;
    root.classList.add("hidden");
    root.innerHTML = "";
    scheduleWatchClean();
  }

  function openReelEditModal(postId) {
    if (!postId) return;
    const post = loadedPostsMap.get(postId) || {};
    const currentDesc = String(post.description || "");
    const root = ensureReelModalRoot();
    root.innerHTML = `
      <div class="reel-owner-modal" role="document">
        <div class="reel-owner-modal-head">
          <h3>Edit Reel Description</h3>
          <button type="button" class="reel-owner-modal-close" aria-label="Close">
            <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/close.svg)" data-icon="close" aria-hidden="true"></span>
          </button>
        </div>
        <textarea class="reel-owner-modal-textarea" maxlength="2500" rows="5" placeholder="Describe your reel..."></textarea>
        <div class="reel-owner-modal-meta">
          <span class="reel-owner-char-count">${currentDesc.length}/2500</span>
        </div>
        <div class="reel-owner-modal-actions">
          <button type="button" class="reel-owner-btn is-secondary reel-owner-cancel">Cancel</button>
          <button type="button" class="reel-owner-btn is-primary reel-owner-save">Save Changes</button>
        </div>
      </div>
    `;
    const textarea = root.querySelector(".reel-owner-modal-textarea");
    const countEl = root.querySelector(".reel-owner-char-count");
    const saveBtn = root.querySelector(".reel-owner-save");
    textarea.value = currentDesc;
    root.classList.remove("hidden");
    setTimeout(() => textarea.focus(), 40);

    textarea.addEventListener("input", () => {
      if (countEl) countEl.textContent = `${textarea.value.length}/2500`;
    });
    root.querySelector(".reel-owner-modal-close")?.addEventListener("click", closeReelOwnerModal);
    root.querySelector(".reel-owner-cancel")?.addEventListener("click", closeReelOwnerModal);

    saveBtn?.addEventListener("click", async () => {
      const nextDesc = String(textarea.value || "").trim();
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving...";
      try {
        const res = await fetch(`/posts/${encodeURIComponent(postId)}`, {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ description: nextDesc }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || "Could not update reel description");
        const updatedDesc = String(data.description || "");
        if (loadedPostsMap.has(postId)) {
          loadedPostsMap.get(postId).description = updatedDesc;
        }
        reelsTrack.querySelectorAll(`.reel-slide[data-post-id="${CSS.escape(postId)}"]`).forEach((slideEl) => {
          if (slideEl._reelItem?.post) slideEl._reelItem.post.description = updatedDesc;
          const metaEl = slideEl.querySelector(".reel-meta");
          let cap = slideEl.querySelector(".reel-caption");
          if (updatedDesc) {
            if (!cap && metaEl) {
              cap = document.createElement("p");
              cap.className = "reel-caption";
              cap.title = "Tap to expand";
              cap.addEventListener("click", (evt) => {
                evt.stopPropagation();
                cap.classList.toggle("is-expanded");
                clearWatchClean();
                scheduleWatchClean();
              });
              metaEl.appendChild(cap);
            }
            if (cap) cap.innerHTML = formatReelCaption(updatedDesc);
          } else if (cap) {
            cap.remove();
          }
        });
        document.querySelectorAll(`.POST-ITEM[data-post-id="${CSS.escape(postId)}"] .desc-text`).forEach((el) => {
          el.textContent = updatedDesc;
          el.classList.toggle("hidden", !updatedDesc);
        });
        closeReelOwnerModal();
        showSaveToast("Reel description updated");
      } catch (err) {
        saveBtn.disabled = false;
        saveBtn.textContent = "Save Changes";
        showSaveToast(err.message || "Update failed", true);
      }
    });
  }

  function openReelDeleteModal(postId) {
    if (!postId) return;
    const root = ensureReelModalRoot();
    root.innerHTML = `
      <div class="reel-owner-modal" role="document">
        <div class="reel-owner-modal-head">
          <h3>Delete Reel?</h3>
          <button type="button" class="reel-owner-modal-close" aria-label="Close">
            <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/close.svg)" data-icon="close" aria-hidden="true"></span>
          </button>
        </div>
        <p class="reel-owner-modal-text">This will permanently remove your reel and its comments from campus feeds and your profile.</p>
        <div class="reel-owner-modal-actions">
          <button type="button" class="reel-owner-btn is-secondary reel-owner-cancel">Cancel</button>
          <button type="button" class="reel-owner-btn is-danger reel-owner-confirm-del">Delete Forever</button>
        </div>
      </div>
    `;
    root.classList.remove("hidden");
    root.querySelector(".reel-owner-modal-close")?.addEventListener("click", closeReelOwnerModal);
    root.querySelector(".reel-owner-cancel")?.addEventListener("click", closeReelOwnerModal);

    const confirmBtn = root.querySelector(".reel-owner-confirm-del");
    confirmBtn?.addEventListener("click", async () => {
      confirmBtn.disabled = true;
      confirmBtn.textContent = "Deleting...";
      try {
        const res = await fetch(`/posts/${encodeURIComponent(postId)}`, {
          method: "DELETE",
          credentials: "same-origin",
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || "Failed to delete reel");

        parkAllPoolSlots();
        loadedPostsMap.delete(postId);
        const ordIdx = reelsOrderedPostIds.indexOf(postId);
        if (ordIdx !== -1) reelsOrderedPostIds.splice(ordIdx, 1);

        const slidesToRemove = Array.from(
          reelsTrack.querySelectorAll(`.reel-slide[data-post-id="${CSS.escape(postId)}"]`),
        );
        slidesToRemove.forEach((s) => {
          if (s.dataset.reelKey) renderedSlideKeys.delete(s.dataset.reelKey);
          if (reelsObserver) reelsObserver.unobserve(s);
          s.remove();
        });
        document.querySelectorAll(`.POST-ITEM[data-post-id="${CSS.escape(postId)}"]`).forEach((p) => {
          p.remove();
        });

        closeReelOwnerModal();
        showSaveToast("Reel deleted");

        const remaining = Array.from(reelsTrack.querySelectorAll(".reel-slide"));
        if (remaining.length) {
          const nextIdx = Math.min(activeSlideIndex, remaining.length - 1);
          remaining[nextIdx].scrollIntoView({ behavior: "auto", block: "start" });
          activateSlideAt(nextIdx);
        } else {
          renderEmptyReelsMessage();
        }
      } catch (err) {
        confirmBtn.disabled = false;
        confirmBtn.textContent = "Delete Forever";
        showSaveToast(err.message || "Could not delete reel", true);
      }
    });
  }

  function renderMissingReelSlides() {
    ensureReelsObserver();
    const items = collectOrderedVideoItems();
    const oldEmpty = reelsTrack.querySelector(".reels-empty-state");
    if (items.length && oldEmpty) oldEmpty.remove();

    const frag = document.createDocumentFragment();
    let slideCounter = renderedSlideKeys.size;
    for (const item of items) {
      if (renderedSlideKeys.has(item.key)) continue;
      renderedSlideKeys.add(item.key);
      const isPriority = slideCounter === 0 || slideCounter === activeSlideIndex;
      slideCounter += 1;
      const slide = buildReelSlideElement(item, isPriority);
      frag.appendChild(slide);
      if (reelsObserver) reelsObserver.observe(slide);
    }

    if (frag.childNodes.length) {
      reelsTrack.appendChild(frag);
    }
    if (reelsOpen) {
      updateReelsNavState(activeSlideIndex);
    }
  }

  function renderEmptyReelsMessage() {
    clearWatchClean();
    if (activeFeedTab === "following") {
      reelsTrack.innerHTML = `
        <div class="reels-empty-state">
          <span class="material-symbols-outlined mmun-svg-icon" style="font-size:44px;color:#38bdf8;--mmun-icon:url(/Assets/navbutton-svgs/groups.svg)" data-icon="group" aria-hidden="true"></span>
          <h3>No Following Reels yet</h3>
          <p>Tap Follow on any creator in Reels to see their clips here.</p>
          <button type="button" class="reels-empty-back-btn">Switch to Explore</button>
        </div>
      `;
      reelsTrack.querySelector(".reels-empty-back-btn")?.addEventListener("click", () => {
        switchReelsTab("explore");
      });
    } else {
      reelsTrack.innerHTML = `
        <div class="reels-empty-state">
          <span class="material-symbols-outlined mmun-svg-icon" style="font-size:44px;color:#38bdf8;--mmun-icon:url(/Assets/navbutton-svgs/smart_display.svg)" data-icon="smart_display" aria-hidden="true"></span>
          <h3>No Reels yet</h3>
          <p>Video posts shared on the campus feed appear here automatically.</p>
          <button type="button" class="reels-empty-back-btn">Back to Feed</button>
        </div>
      `;
      reelsTrack.querySelector(".reels-empty-back-btn")?.addEventListener("click", () => {
        closeReelsSection(false);
      });
    }
    updateReelsNavState(0);
  }

  function snapReelsTrackTopInstant(restoreStyles = false, prevStyles = null) {
    const styles = prevStyles || {
      scrollBehavior: reelsTrack.style.scrollBehavior,
      scrollSnapType: reelsTrack.style.scrollSnapType,
      overflowAnchor: reelsTrack.style.overflowAnchor,
    };
    reelsTrack.style.scrollBehavior = "auto";
    reelsTrack.style.scrollSnapType = "none";
    reelsTrack.style.overflowAnchor = "none";
    reelsTrack.scrollTop = 0;

    if (restoreStyles) {
      requestAnimationFrame(() => {
        reelsTrack.scrollTop = 0;
        requestAnimationFrame(() => {
          reelsTrack.scrollTop = 0;
          reelsTrack.style.scrollSnapType = styles.scrollSnapType || "";
          reelsTrack.style.scrollBehavior = styles.scrollBehavior || "";
          reelsTrack.style.overflowAnchor = styles.overflowAnchor || "";
        });
      });
    }
    return styles;
  }

  const reelsTabBarEl = document.getElementById("reelsFeedTabs");
  const reelsTabBarApi =
    reelsTabBarEl && window.MMUNIconEngine
      ? window.MMUNIconEngine.mountTabBar(reelsTabBarEl, {
          activeIndex: activeFeedTab === "following" ? 0 : 1,
          onChange: (_idx, btn) => {
            if (btn?.dataset?.reelsTab) switchReelsTab(btn.dataset.reelsTab, true);
          },
        })
      : null;

  async function switchReelsTab(nextTab, fromTabBar = false) {
    const cleanTab = nextTab === "following" ? "following" : "explore";
    if (activeFeedTab === cleanTab) return;
    flushCurrentReelWatchSample();
    activeFeedTab = cleanTab;
    if (reelsTabBarApi) {
      if (!fromTabBar) {
        reelsTabBarApi.setActiveByAttr("data-reels-tab", cleanTab, true);
      }
    } else {
      reelsTabButtons.forEach((btn) => {
        const isSelected = btn.dataset.reelsTab === cleanTab;
        btn.classList.toggle("is-active", isSelected);
        btn.setAttribute("aria-selected", String(isSelected));
      });
    }

    const prevStyles = snapReelsTrackTopInstant(false);
    if (reelsObserver) {
      reelsObserver.disconnect();
    }
    parkAllPoolSlots();

    renderedSlideKeys.clear();
    reelsTrack.innerHTML = "";
    reelsTrack.scrollTop = 0;
    activeSlideIndex = 0;
    renderMissingReelSlides();
    reelsTrack.scrollTop = 0;

    const tabState = reelsFeedStateByTab[cleanTab];
    if (!reelsTrack.querySelector(".reel-slide") && tabState?.hasMore) {
      reelsTrack.innerHTML = `
        <div class="reels-empty-state">
          <div class="loadB"></div>
          <p>Loading ${cleanTab === "following" ? "Following" : "For You"} Reels...</p>
        </div>
      `;
      reelsTrack.scrollTop = 0;
      await fetchMoreReels(cleanTab);
      if (!reelsOpen || activeFeedTab !== cleanTab) {
        snapReelsTrackTopInstant(true, prevStyles);
        return;
      }
      const loadingPlaceholder = reelsTrack.querySelector(".reels-empty-state");
      if (loadingPlaceholder) loadingPlaceholder.remove();
      renderMissingReelSlides();
      reelsTrack.scrollTop = 0;
    }

    const slides = reelsTrack.querySelectorAll(".reel-slide");
    if (!slides.length) {
      renderEmptyReelsMessage();
      snapReelsTrackTopInstant(true, prevStyles);
    } else {
      snapReelsTrackTopInstant(true, prevStyles);
      activateSlideAt(0);
    }
  }

  if (!reelsTabBarApi) {
    reelsTabButtons.forEach((btn) => {
      btn.addEventListener("click", () => switchReelsTab(btn.dataset.reelsTab));
    });
  }

  reelsSection.addEventListener("pointerdown", (e) => {
    if (!reelsOpen) return;
    if (
      e.target.closest(
        ".reel-actions, .reel-action-btn, .reel-bottom-hud, .reels-topbar, .reels-desktop-nav, .reel-more-popover, .mmun-timeline-wrap, .reels-restore-hud-btn, button, a"
      )
    ) {
      return;
    }
    if (reelsSection.classList.contains("is-watch-clean")) {
      clearWatchClean();
      scheduleWatchClean();
    } else {
      scheduleWatchClean();
    }
  }, { passive: true });

  let reelsScrollSettleTimer = null;
  let reelsProgrammaticJumpUntil = 0;
  const syncSettledReelFromScroll = () => {
    if (!reelsOpen || Date.now() < reelsProgrammaticJumpUntil) return;
    const h = reelsTrack.clientHeight || window.innerHeight || 1;
    const settledIdx = Math.round(reelsTrack.scrollTop / h);
    if (Number.isFinite(settledIdx) && settledIdx >= 0 && settledIdx !== activeSlideIndex) {
      activateSlideAt(settledIdx);
    }
  };
  reelsTrack.addEventListener("scroll", () => {
    if (!reelsOpen) return;
    if (!watchCleanActive) {
      scheduleWatchClean();
    }
    if (reelsScrollSettleTimer) clearTimeout(reelsScrollSettleTimer);
    reelsScrollSettleTimer = setTimeout(() => {
      reelsScrollSettleTimer = null;
      syncSettledReelFromScroll();
    }, 110);
  }, { passive: true });
  reelsTrack.addEventListener("scrollend", () => {
    if (reelsScrollSettleTimer) {
      clearTimeout(reelsScrollSettleTimer);
      reelsScrollSettleTimer = null;
    }
    syncSettledReelFromScroll();
  }, { passive: true });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && reelsOpen) {
      enforceSingleActiveAudio(null);
    }
  });

  if (!window._mmunReelPopoverOutsideBound) {
    window._mmunReelPopoverOutsideBound = true;
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".reel-actions")) {
        const hadOpen = Boolean(reelsTrack.querySelector(".reel-more-popover.open"));
        reelsTrack.querySelectorAll(".reel-more-popover.open").forEach((p) => p.classList.remove("open"));
        reelsTrack.querySelectorAll(".reel-more-btn.open").forEach((b) => b.classList.remove("open"));
        if (hadOpen) scheduleWatchClean();
      }
    });
  }

  window._mmunSyncReelsSlides = function () {
    if (reelsOpen || renderedSlideKeys.size > 0) {
      renderMissingReelSlides();
    }
  };

  window._mmunResetReelsSlides = function () {
    parkAllPoolSlots();
    renderedSlideKeys.clear();
    reelsTrack.innerHTML = "";
    activeSlideIndex = 0;
  };

  window.openReelsFromVideo = function openReelsFromVideo(videoEl) {
    if (!videoEl) return;
    if (activeFeedTab !== "explore") {
      activeFeedTab = "explore";
      if (reelsTabBarApi) {
        reelsTabBarApi.setActiveByAttr("data-reels-tab", "explore", false);
      } else {
        reelsTabButtons.forEach((b) => {
          const isSelected = b.dataset.reelsTab === "explore";
          b.classList.toggle("is-active", isSelected);
          b.setAttribute("aria-selected", String(isSelected));
        });
      }
      parkAllPoolSlots();
      renderedSlideKeys.clear();
      reelsTrack.innerHTML = "";
    }

    const postCard = videoEl.closest(".POST-ITEM");
    const postId = String(videoEl.dataset.postId || postCard?.dataset?.postId || "").trim();
    const mediaIndex = Number(videoEl.dataset.index || 0);
    const startTime = Number(videoEl.currentTime || 0);
    const rawAttrSrc = String(videoEl.getAttribute("src") || "").trim();
    const rawCurrentSrc = String(videoEl.currentSrc || "").trim();
    const clickedSrc = String(
      videoEl.dataset.hlsSrc ||
      videoEl.dataset.videoSrc ||
      videoEl.dataset.fallbackSrc ||
      (rawAttrSrc && !rawAttrSrc.startsWith("blob:") ? rawAttrSrc : "") ||
      (rawCurrentSrc && !rawCurrentSrc.startsWith("blob:") ? rawCurrentSrc : "") ||
      ""
    ).trim();

    saveActiveTabScroll();
    reelsOpen = true;
    clearWatchClean();
    document.body.dataset.reelsOpen = "1";
    window.MMUNAndroid?.updateBorderRadius(false, 300);
    window.MMUNAndroid?.setSwipeRefreshEnabled(false);
    if (typeof window.mmunSaveLastPage === "function") {
      window.mmunSaveLastPage("/home/reels");
    }
    if (typeof window.MMUNVideoSound?.set === "function") {
      window.MMUNVideoSound.set(true);
    }
    ensureSavedPostIdsLoaded();
    if (typeof window.pauseAllFeedVideos === "function") {
      window.pauseAllFeedVideos();
    }

    renderMissingReelSlides();

    let slides = Array.from(reelsTrack.querySelectorAll(".reel-slide"));
    let targetIdx = slides.findIndex(
      (s) => s.dataset.postId === postId && Number(s.dataset.mediaIndex) === mediaIndex,
    );
    if (targetIdx === -1 && clickedSrc) {
      targetIdx = slides.findIndex(
        (s) =>
          s.dataset.rawSrc === clickedSrc ||
          s._reelItem?.src === clickedSrc ||
          s._reelItem?.hlsUrl === clickedSrc,
      );
    }

    if (targetIdx === -1 && (postId || clickedSrc)) {
      const existingPost = postId ? loadedPostsMap.get(postId) : null;
      const fallbackKey = `${postId || "clip"}::${mediaIndex}`;
      const existingKeySlide = slides.find((s) => s.dataset.reelKey === fallbackKey);
      if (existingKeySlide) {
        targetIdx = slides.indexOf(existingKeySlide);
      } else {
        renderedSlideKeys.add(fallbackKey);
        const variant =
          existingPost?.mediaVariantStreams?.[mediaIndex] &&
          typeof existingPost.mediaVariantStreams[mediaIndex] === "object"
            ? existingPost.mediaVariantStreams[mediaIndex]
            : {};
        const fallbackSrc = String(
          existingPost?.mediaLinks?.[mediaIndex] ||
          videoEl.dataset.videoSrc ||
          videoEl.dataset.fallbackSrc ||
          clickedSrc ||
          ""
        ).trim();
        const fallbackHls = String(
          existingPost?.mediaHlsLinks?.[mediaIndex] ||
          variant.hlsUrl ||
          videoEl.dataset.hlsSrc ||
          (/\.m3u8(\?|$)/i.test(clickedSrc) ? clickedSrc : "") ||
          ""
        ).trim();
        const slide = buildReelSlideElement(
          {
            key: fallbackKey,
            postId,
            mediaIndex,
            src: fallbackSrc || fallbackHls,
            hlsUrl: fallbackHls,
            vp9Url: String(variant.vp9Url || "").trim(),
            av1Url: String(variant.av1Url || "").trim(),
            poster:
              String(existingPost?.mediaPosters?.[mediaIndex] || videoEl.poster || "").trim() ||
              (postId ? `/api/reels/poster?postId=${encodeURIComponent(postId)}&index=${mediaIndex}` : ""),
            post: existingPost || {
              _id: postId,
              fromName: postCard?.querySelector(".POST-HEADER strong")?.textContent || "Campus Creator",
              fromPic: postCard?.querySelector(".POST-HEADER img.profileImg")?.src || "/default-avatar.png",
              description: postCard?.querySelector(".POST-DESCRIPTION .desc-text")?.textContent || "",
            },
          },
          true,
        );
        reelsTrack.querySelector(".reels-empty-state")?.remove();
        reelsTrack.appendChild(slide);
        if (reelsObserver) reelsObserver.observe(slide);
        slides = Array.from(reelsTrack.querySelectorAll(".reel-slide"));
        targetIdx = slides.indexOf(slide);
      }
    }
    if (targetIdx === -1) targetIdx = 0;

    reelsProgrammaticJumpUntil = Date.now() + 550;
    const prevBehavior = reelsTrack.style.scrollBehavior;
    const prevSnapType = reelsTrack.style.scrollSnapType;
    const prevOverflowAnchor = reelsTrack.style.overflowAnchor;
    reelsTrack.style.scrollBehavior = "auto";
    reelsTrack.style.scrollSnapType = "none";
    reelsTrack.style.overflowAnchor = "none";

    reelsSection.classList.remove("hidden");
    reelsSection.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    if (reelsTabBarApi) requestAnimationFrame(() => reelsTabBarApi.sync());

    if (typeof window.MMUNVideoSound?.sync === "function") {
      window.MMUNVideoSound.sync();
    }

    const targetSlide = slides[targetIdx];
    const computeTargetTop = () => {
      if (!targetSlide) return 0;
      const trackH = reelsTrack.clientHeight || window.innerHeight || 0;
      return targetSlide.offsetTop || targetIdx * trackH;
    };
    reelsTrack.scrollTop = computeTargetTop();
    activateSlideAt(targetIdx, startTime);

    requestAnimationFrame(() => {
      reelsTrack.scrollTop = computeTargetTop();
      requestAnimationFrame(() => {
        reelsTrack.scrollTop = computeTargetTop();
        reelsTrack.style.scrollSnapType = prevSnapType || "";
        reelsTrack.style.scrollBehavior = prevBehavior || "";
        reelsTrack.style.overflowAnchor = prevOverflowAnchor || "";
      });
    });

    if (slides.length - targetIdx <= 3 && reelsFeedStateByTab.explore.hasMore) {
      fetchMoreReels("explore").then(() => {
        if (reelsOpen) renderMissingReelSlides();
      });
    }

    if (!(history.state && history.state.mmunReelsOverlay)) {
      history.pushState({ mmunReelsOverlay: true, postId }, "");
    }
  };

  window.openReelsFeed = async function openReelsFeed() {
    saveActiveTabScroll();
    reelsOpen = true;
    clearWatchClean();
    document.body.dataset.reelsOpen = "1";
    window.MMUNAndroid?.updateBorderRadius(false, 300);
    window.MMUNAndroid?.setSwipeRefreshEnabled(false);
    if (typeof window.mmunSaveLastPage === "function") {
      window.mmunSaveLastPage("/home/reels");
    }
    if (typeof window.MMUNVideoSound?.set === "function") {
      window.MMUNVideoSound.set(true);
    }
    ensureSavedPostIdsLoaded();
    if (typeof window.pauseAllFeedVideos === "function") {
      window.pauseAllFeedVideos();
    }

    const oldEmpty = reelsTrack.querySelector(".reels-empty-state");
    if (oldEmpty) oldEmpty.remove();

    reelsSection.classList.remove("hidden");
    reelsSection.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    if (reelsTabBarApi) requestAnimationFrame(() => reelsTabBarApi.sync());

    if (typeof window.MMUNVideoSound?.sync === "function") {
      window.MMUNVideoSound.sync();
    }

    if (!(history.state && history.state.mmunReelsOverlay)) {
      history.pushState({ mmunReelsOverlay: true }, "");
    }

    renderMissingReelSlides();

    const activeState = reelsFeedStateByTab[activeFeedTab];
    if (!reelsTrack.querySelector(".reel-slide") && activeState?.hasMore) {
      if (!reelsTrack.querySelector(".reels-empty-state")) {
        reelsTrack.innerHTML = `
          <div class="reels-empty-state">
            <div class="loadB"></div>
            <p>Loading Campus Reels...</p>
          </div>
        `;
      }
      if (activeState.loading && initialReelWarmupPromise) {
        await initialReelWarmupPromise;
      } else {
        await fetchMoreReels(activeFeedTab);
      }
      if (!reelsOpen) return;
      const loadingPlaceholder = reelsTrack.querySelector(".reels-empty-state");
      if (loadingPlaceholder) loadingPlaceholder.remove();
      renderMissingReelSlides();
    } else if (activeState?.hasMore && reelsFeedStateByTab[activeFeedTab].seenIds.length === 0) {
      fetchMoreReels(activeFeedTab).then(() => {
        if (reelsOpen) renderMissingReelSlides();
      });
    }

    let attempts = 0;
    while (
      !reelsTrack.querySelector(".reel-slide") &&
      postsFeedState.hasMore &&
      attempts < 3 &&
      reelsOpen
    ) {
      if (!reelsTrack.querySelector(".reels-empty-state")) {
        reelsTrack.innerHTML = `
          <div class="reels-empty-state">
            <div class="loadB"></div>
            <p>Loading Campus Reels...</p>
          </div>
        `;
      }
      attempts += 1;
      await fetchMorePosts(false);
      if (!reelsOpen) return;
      const loadingPlaceholder = reelsTrack.querySelector(".reels-empty-state");
      if (loadingPlaceholder) loadingPlaceholder.remove();
      renderMissingReelSlides();
    }

    const slides = Array.from(reelsTrack.querySelectorAll(".reel-slide"));
    if (!slides.length) {
      renderEmptyReelsMessage();
      return;
    }

    const startIdx = Math.max(0, Math.min(slides.length - 1, activeSlideIndex));
    const targetSlide = slides[startIdx];
    const prevBehavior = reelsTrack.style.scrollBehavior;
    reelsTrack.style.scrollBehavior = "auto";
    if (targetSlide) reelsTrack.scrollTop = targetSlide.offsetTop;
    requestAnimationFrame(() => {
      if (targetSlide) reelsTrack.scrollTop = targetSlide.offsetTop;
      reelsTrack.style.scrollBehavior = prevBehavior || "smooth";
    });
    activateSlideAt(startIdx);
  };

  function closeReelsSection(fromPopstate = false) {
    if (!reelsOpen) return;
    flushCurrentReelWatchSample();
    reelWatchTracker.postId = "";
    if (commentDrawerP && commentDrawerP.classList.contains("show")) {
      closePostComments();
    }

    clearWatchClean();
    cleanHud = false;
    syncCleanHudUI();
    reelsOpen = false;
    delete document.body.dataset.reelsOpen;
    if (typeof window.mmunSaveLastPage === "function") {
      if (postsSection && getComputedStyle(postsSection).display !== "none") {
        window.mmunSaveLastPage("/home/posts");
      } else if (championsSection && getComputedStyle(championsSection).display !== "none") {
        window.mmunSaveLastPage("/home/champions");
      } else {
        window.mmunSaveLastPage("/home/people");
      }
    }

    parkAllPoolSlots();

    if (
      document.activeElement &&
      reelsSection.contains(document.activeElement) &&
      typeof document.activeElement.blur === "function"
    ) {
      document.activeElement.blur();
    }
    reelsSection.classList.add("hidden");
    reelsSection.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    window.MMUNAndroid?.updateBorderRadius(true, 500);
    window.MMUNAndroid?.setSwipeRefreshEnabled(true);

    const targetY = savedPostsScrollY;
    const targetTop = savedPostsScrollTop;
    window.scrollTo({ top: targetY, behavior: "instant" });
    if (postsSection) postsSection.scrollTop = targetTop;
    requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, behavior: "instant" });
      if (postsSection) postsSection.scrollTop = targetTop;
      if (typeof window.resumeVisibleFeedVideo === "function") {
        window.resumeVisibleFeedVideo();
      }
    });

    if (!fromPopstate && history.state && history.state.mmunReelsOverlay) {
      history.back();
    }
  }

  function stepReel(delta) {
    const slides = Array.from(reelsTrack.querySelectorAll(".reel-slide"));
    if (!slides.length) return;
    const nextIdx = Math.max(0, Math.min(slides.length - 1, activeSlideIndex + delta));
    const targetSlide = slides[nextIdx];
    if (targetSlide) {
      reelsTrack.scrollTo({ top: targetSlide.offsetTop, behavior: "smooth" });
      activateSlideAt(nextIdx);
    }
  }

  if (reelsBackBtn) {
    if (window.MMUNIconEngine) {
      window.MMUNIconEngine.mountBack(reelsBackBtn, {
        size: 52,
        label: "Back to posts",
        onClick: () => closeReelsSection(false),
      });
    } else {
      reelsBackBtn.addEventListener("click", () => closeReelsSection(false));
    }
  }

  if (reelsRestoreHudBtn) {
    reelsRestoreHudBtn.addEventListener("click", () => {
      cleanHud = false;
      syncCleanHudUI();
    });
  }

  if (reelsSoundBtn) {
    const initialSoundOn = typeof window.MMUNVideoSound?.get === "function" ? window.MMUNVideoSound.get() : false;
    if (window.MMUNIconEngine) {
      window.MMUNIconEngine.mountMute(reelsSoundBtn, {
        size: 46,
        muted: !initialSoundOn,
        onToggle: () => {
          clearWatchClean();
          scheduleWatchClean();
          if (typeof window.MMUNVideoSound?.toggle === "function") {
            window.MMUNVideoSound.toggle();
          }
        },
      });
    } else {
      reelsSoundBtn.addEventListener("click", () => {
        clearWatchClean();
        scheduleWatchClean();
        if (typeof window.MMUNVideoSound?.toggle === "function") {
          window.MMUNVideoSound.toggle();
        }
      });
    }
  }

  if (reelsPrevBtn) {
    reelsPrevBtn.addEventListener("click", () => stepReel(-1));
  }

  if (reelsNextBtn) {
    reelsNextBtn.addEventListener("click", () => stepReel(1));
  }

  window.addEventListener("popstate", () => {
    if (reelsOpen && !foreignOverlayOpen && !(history.state && history.state.mmunReelsOverlay)) {
      closeReelsSection(true);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (!reelsOpen) return;
    if (foreignOverlayOpen) return;
    if (commentDrawerP && commentDrawerP.classList.contains("show")) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeReelsSection(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      stepReel(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      stepReel(-1);
    } else if (e.key === " " && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
      e.preventDefault();
      const activeSlide = reelsTrack.querySelectorAll(".reel-slide")[activeSlideIndex];
      const vid = activeSlide?.querySelector("video.reel-video");
      if (vid) {
        if (vid.paused) {
          vid.play().catch(() => {});
          showPlayStateFlash(activeSlide, "play_arrow");
        } else {
          vid.pause();
          showPlayStateFlash(activeSlide, "pause");
        }
      }
    }
  });

  // Automatically warm the first reel (6s buffer) in the background after the homepage settles
  let initialReelWarmupStarted = false;
  let initialReelWarmupPromise = null;
  function warmInitialReelInBackground() {
    if (initialReelWarmupStarted || reelsOpen) return initialReelWarmupPromise;
    const net = reelSmartBrain.getNetworkProfile();
    if (net.saveData) return null;
    initialReelWarmupStarted = true;
    initialReelWarmupPromise = (async () => {
      try {
        const state = reelsFeedStateByTab[activeFeedTab];
        if (!reelsTrack.querySelector(".reel-slide") && state?.hasMore && !state.loading) {
          await fetchMoreReels(activeFeedTab);
        }
        if (reelsOpen) return;
        renderMissingReelSlides();
        const firstSlide = reelsTrack.querySelector(".reel-slide");
        if (!firstSlide || reelsOpen) return;
        // Attach slide 0 in muted paused warmup mode (6s HLS/video preload) for instant playback on click
        attachPooledVideoToSlide(firstSlide, 0, "warmup");
      } catch {}
    })().finally(() => {
      initialReelWarmupPromise = null;
    });
    return initialReelWarmupPromise;
  }

  function scheduleInitialReelWarmup() {
    const trigger = () => {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(() => {
          warmInitialReelInBackground();
        }, { timeout: 2000 });
      } else {
        setTimeout(() => {
          warmInitialReelInBackground();
        }, 900);
      }
    };
    if (document.readyState === "complete") {
      setTimeout(trigger, 500);
    } else {
      window.addEventListener("load", () => setTimeout(trigger, 500), { once: true });
    }
  }
  scheduleInitialReelWarmup();
})();