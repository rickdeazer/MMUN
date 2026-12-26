/* Runtime helper & fallback converter for local SVGs in /Assets/navbutton-svgs/ */
(function () {
  const BASE = "/Assets/navbutton-svgs";
  const ICON_RE = /^[a-z][a-z0-9_]*$/;
  const RED_HEART = "/Assets/MMUN-red-heart-svg.svg";
  const WHITE_HEART = "/Assets/MMUN-white-heart-svg.svg";

  // Map legacy / dynamic Material Symbol names strictly to the 50 kept SVGs
  const ICON_ALIAS = {
    account_balance: "home",
    add_a_photo: "add_photo_alternate",
    add_box: "add",
    add_circle: "add",
    admin_panel_settings: "check_circle",
    arrow_downward: "keyboard_arrow_down",
    arrow_right: "chevron_right",
    article: "auto_stories",
    assignment: "folder_open",
    autoplay: "play_arrow",
    badge: "person",
    block: "close",
    bookmark_added: "bookmark",
    bookmark_border: "bookmark",
    build: "edit",
    calendar_month: "schedule",
    call_end: "call",
    call_made: "call",
    call_missed: "call",
    call_received: "call",
    campaign: "notifications",
    chat: "chat_bubble",
    check: "check_circle",
    close_fullscreen: "keyboard_arrow_up",
    dashboard: "home",
    delete_forever: "delete",
    description: "folder_open",
    done: "check_circle",
    done_all: "check_circle",
    edit_square: "edit",
    error_outline: "error",
    event_busy: "schedule",
    expand_less: "keyboard_arrow_up",
    expand_more: "keyboard_arrow_down",
    fast_forward: "play_arrow",
    favorite_border: "favorite",
    favorite_fill: "favorite",
    group: "groups",
    group_add: "groups",
    history: "schedule",
    hourglass_top: "schedule",
    info: "error",
    ios_share: "share",
    location_on: "push_pin",
    menu_book: "auto_stories",
    mic_off: "mic",
    mood: "emoji_people",
    more_vert: "more_horiz",
    north_west: "arrow_upward",
    notifications_active: "notifications",
    open_in_full: "keyboard_arrow_down",
    pause: "play_arrow",
    person_add: "person",
    person_remove: "person",
    person_search: "search",
    phone_disabled: "call",
    photo_camera: "add_photo_alternate",
    photo_library: "image",
    publish: "send",
    remove: "close",
    save: "bookmark",
    school: "auto_stories",
    search_check: "search",
    shopping_bag: "business_center",
    storefront: "business_center",
    subdirectory_arrow_right: "reply",
    toc: "folder_open",
    trending_up: "arrow_upward",
    unfold_less: "keyboard_arrow_up",
    unfold_more: "keyboard_arrow_down",
    update: "refresh",
    verified: "check_circle",
    verified_user: "check_circle",
    videocam: "smart_display",
    videocam_off: "smart_display",
    visibility_off: "visibility",
    warning: "error",
    work: "business_center",
    work_outline: "business_center",
  };

  function resolveIconName(name) {
    const clean = String(name || "").trim().toLowerCase();
    if (!ICON_RE.test(clean)) return "";
    return ICON_ALIAS[clean] || clean;
  }

  function iconUrl(name) {
    const resolved = resolveIconName(name);
    if (!resolved) return "";
    return `${BASE}/${resolved}.svg`;
  }

  function applyIcon(el, explicitName) {
    if (!el || el.nodeType !== 1) return false;
    if (el.querySelector("img")) return false;
    const textName = el.textContent ? el.textContent.trim() : "";
    const attrName = String(el.getAttribute("data-icon") || "").trim();
    const raw =
      explicitName !== undefined
        ? String(explicitName).trim()
        : (ICON_RE.test(textName) ? textName : attrName);
    if (!raw || !ICON_RE.test(raw)) return false;

    const url = iconUrl(raw);
    el.classList.add("mmun-svg-icon");
    if (attrName !== raw) {
      el.setAttribute("data-icon", raw);
    }
    el.setAttribute("aria-hidden", "true");
    el.style.setProperty("--mmun-icon", `url("${url}")`);
    if (textName && textName === raw) {
      el.textContent = "";
    }
    return true;
  }

  function heartMarkup(isLiked, sizeClass) {
    const liked = !!isLiked;
    const size = sizeClass ? ` ${sizeClass}` : "";
    return (
      `<span class="mmun-heart-stack${size}" aria-hidden="true">` +
      `<img class="mmun-heart-img mmun-heart-img--unliked${liked ? " hidden" : ""}" src="${WHITE_HEART}" alt="" />` +
      `<img class="mmun-heart-img mmun-heart-img--liked${liked ? "" : " hidden"}" src="${RED_HEART}" alt="" />` +
      `</span>`
    );
  }

  function syncHeartState(container, isLiked) {
    if (!container) return;
    const liked = !!isLiked;
    const unlikedImg = container.querySelector(".mmun-heart-img--unliked");
    const likedImg = container.querySelector(".mmun-heart-img--liked");
    if (unlikedImg) unlikedImg.classList.toggle("hidden", liked);
    if (likedImg) likedImg.classList.toggle("hidden", !liked);
  }

  function scanTree(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.classList && root.classList.contains("material-symbols-outlined")) {
      applyIcon(root);
    }
    if (root.querySelectorAll) {
      const nodes = root.querySelectorAll(".material-symbols-outlined");
      for (let i = 0; i < nodes.length; i++) {
        applyIcon(nodes[i]);
      }
    }
  }

  // Expose public helpers globally for dynamic JS modules
  window.mmunIconUrl = iconUrl;
  window.mmunSetIcon = applyIcon;
  window.mmunHeartMarkup = heartMarkup;
  window.mmunSyncHeart = syncHeartState;

  // Hydrate existing spans immediately and observe dynamically inserted nodes
  function start() {
    scanTree(document.documentElement);
    if (typeof MutationObserver === "function" && document.body) {
      const observer = new MutationObserver((mutations) => {
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (m.type === "childList") {
            const added = m.addedNodes;
            for (let j = 0; j < added.length; j++) {
              const node = added[j];
              if (node.nodeType === 1) {
                scanTree(node);
              } else if (
                node.nodeType === 3 &&
                node.parentElement &&
                node.parentElement.classList.contains("material-symbols-outlined")
              ) {
                applyIcon(node.parentElement);
              }
            }
          } else if (
            m.type === "characterData" &&
            m.target.parentElement &&
            m.target.parentElement.classList.contains("material-symbols-outlined")
          ) {
            applyIcon(m.target.parentElement);
          } else if (
            m.type === "attributes" &&
            m.attributeName === "data-icon" &&
            m.target &&
            m.target.classList &&
            m.target.classList.contains("material-symbols-outlined")
          ) {
            const nextAttr = String(m.target.getAttribute("data-icon") || "").trim();
            if (nextAttr && ICON_RE.test(nextAttr)) {
              const nextUrl = `url("${iconUrl(nextAttr)}")`;
              if (m.target.style.getPropertyValue("--mmun-icon") !== nextUrl) {
                applyIcon(m.target, nextAttr);
              }
            }
          }
        }
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["data-icon"],
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
