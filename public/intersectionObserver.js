let soundEnabled = false;
let activeVideo = null;
let currentlyPlayingVideo = null;
let videoObserver = null;
let activeMedia = [];
let currentIndex = 0;
let activePostMedia = null;

function formatTimelineSeconds(rawSeconds) {
  const sec = Number.isFinite(rawSeconds) && rawSeconds > 0 ? Math.floor(rawSeconds) : 0;
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const secs = sec % 60;
  const secStr = secs < 10 ? `0${secs}` : `${secs}`;
  if (hrs > 0) {
    const minStr = mins < 10 ? `0${mins}` : `${mins}`;
    return `${hrs}:${minStr}:${secStr}`;
  }
  return `${mins}:${secStr}`;
}

function syncAllMuteIcons() {
  const iconName = soundEnabled ? "volume_up" : "volume_off";
  document.querySelectorAll(".feed-video-mute-btn .material-symbols-outlined").forEach((icon) => {
    icon.textContent = iconName;
  });
  const reelsSoundIcon = document.getElementById("reelsSoundIcon");
  if (reelsSoundIcon) {
    reelsSoundIcon.textContent = iconName;
  }
  document.querySelectorAll(".feed-video-stage video, #reelsTrack video").forEach((v) => {
    v.muted = !soundEnabled;
  });
}

window.MMUNVideoSound = {
  get() {
    return soundEnabled;
  },
  set(nextState) {
    soundEnabled = Boolean(nextState);
    syncAllMuteIcons();
    return soundEnabled;
  },
  toggle() {
    soundEnabled = !soundEnabled;
    syncAllMuteIcons();
    return soundEnabled;
  },
  sync() {
    syncAllMuteIcons();
  },
};

window.MMUNAttachVideoTimeline = function attachVideoTimeline(videoEl, rootEl) {
  if (!videoEl) return;
  const scope = rootEl || videoEl.closest(".feed-video-stage, .reel-stage") || videoEl.parentElement;
  if (!scope) return;

  const timelineWrap = scope.querySelector(".mmun-timeline-wrap");
  const timelineEl = scope.querySelector(".mmun-timeline");
  const bufferEl = scope.querySelector(".mmun-timeline-buffer");
  const playedEl = scope.querySelector(".mmun-timeline-played");
  const thumbEl = scope.querySelector(".mmun-timeline-thumb");
  const timeEl = scope.querySelector(".mmun-timeline-time");
  const statEl = scope.querySelector(".mmun-buffer-stat");

  if (!timelineEl || !bufferEl || !playedEl) return;

  // Detach pointer handlers from previous slide's timeline if this <video> node was recycled
  if (typeof videoEl._mmunDetachTimelineUI === "function") {
    videoEl._mmunDetachTimelineUI();
  }

  let isScrubbing = false;

  const state = {
    scope,
    timelineWrap,
    timelineEl,
    bufferEl,
    playedEl,
    thumbEl,
    timeEl,
    statEl,
    get isScrubbing() {
      return isScrubbing;
    },
  };
  videoEl._mmunTimelineState = state;

  const updateBufferedBar = () => {
    const s = videoEl._mmunTimelineState;
    if (!s || !s.bufferEl) return;
    try {
      const duration = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : 0;
      if (!duration || !videoEl.buffered || videoEl.buffered.length === 0) {
        s.bufferEl.style.width = "0%";
        if (s.statEl) s.statEl.textContent = "0% buf";
        return;
      }
      const bufferedEnd = videoEl.buffered.end(videoEl.buffered.length - 1);
      const pct = Math.max(0, Math.min(100, (bufferedEnd / duration) * 100));
      s.bufferEl.style.width = `${pct.toFixed(1)}%`;
      if (s.statEl) s.statEl.textContent = `${Math.round(pct)}% buf`;
    } catch {
      // Ignore transient IndexSizeError before metadata settles
    }
  };

  const renderPosition = (current, duration) => {
    const s = videoEl._mmunTimelineState;
    if (!s || !s.playedEl) return;
    const pct = duration > 0 ? Math.max(0, Math.min(100, (current / duration) * 100)) : 0;
    s.playedEl.style.width = `${pct.toFixed(2)}%`;
    if (s.thumbEl) s.thumbEl.style.left = `${pct.toFixed(2)}%`;
    if (s.timeEl) {
      s.timeEl.textContent = `${formatTimelineSeconds(current)} / ${formatTimelineSeconds(duration)}`;
    }
  };

  const updateProgressBar = () => {
    if (videoEl._mmunTimelineState?.isScrubbing) return;
    const duration = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : 0;
    const current = Math.max(0, Math.min(duration || 0, videoEl.currentTime || 0));
    renderPosition(current, duration);
  };

  if (videoEl.dataset.mmunTimelineBound !== "1") {
    videoEl.dataset.mmunTimelineBound = "1";
    ["progress", "loadedmetadata", "durationchange", "canplay", "canplaythrough", "seeking", "seeked", "emptied"].forEach((evt) => {
      videoEl.addEventListener(evt, updateBufferedBar);
    });
    ["loadedmetadata", "durationchange", "timeupdate", "seeking", "seeked", "ended", "emptied"].forEach((evt) => {
      videoEl.addEventListener(evt, updateProgressBar);
    });
  }

  const seekFromClientX = (clientX, commitSeek) => {
    const rect = timelineEl.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const duration = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : 0;
    const targetTime = duration * ratio;
    renderPosition(targetTime, duration);
    if (commitSeek && duration > 0) {
      try {
        videoEl.currentTime = targetTime;
      } catch {
        // Ignore seek errors while loading
      }
    }
  };

  const onWrapClick = (e) => {
    e.stopPropagation();
  };
  const onPointerDown = (e) => {
    e.stopPropagation();
    e.preventDefault();
    isScrubbing = true;
    timelineEl.classList.add("is-scrubbing");
    if (typeof timelineEl.setPointerCapture === "function") {
      try {
        timelineEl.setPointerCapture(e.pointerId);
      } catch {}
    }
    seekFromClientX(e.clientX, true);
  };
  const onPointerMove = (e) => {
    if (!isScrubbing) return;
    e.stopPropagation();
    seekFromClientX(e.clientX, true);
  };
  const finishScrub = (e) => {
    if (!isScrubbing) return;
    e.stopPropagation();
    seekFromClientX(e.clientX, true);
    isScrubbing = false;
    timelineEl.classList.remove("is-scrubbing");
  };

  if (timelineWrap) timelineWrap.addEventListener("click", onWrapClick);
  timelineEl.addEventListener("pointerdown", onPointerDown);
  timelineEl.addEventListener("pointermove", onPointerMove);
  timelineEl.addEventListener("pointerup", finishScrub);
  timelineEl.addEventListener("pointercancel", finishScrub);

  videoEl._mmunDetachTimelineUI = () => {
    isScrubbing = false;
    timelineEl.classList.remove("is-scrubbing");
    if (timelineWrap) timelineWrap.removeEventListener("click", onWrapClick);
    timelineEl.removeEventListener("pointerdown", onPointerDown);
    timelineEl.removeEventListener("pointermove", onPointerMove);
    timelineEl.removeEventListener("pointerup", finishScrub);
    timelineEl.removeEventListener("pointercancel", finishScrub);
  };

  updateBufferedBar();
  updateProgressBar();
};

function pauserPlayer(video) {
  if (!video) return;
  if (!video.paused) {
    video.pause();
  } else {
    video.play().catch(() => {});
  }
}

window.pauseAllFeedVideos = function pauseAllFeedVideos() {
  document.querySelectorAll(".POST-ITEM video").forEach((v) => {
    try {
      v.pause();
    } catch {}
  });
  currentlyPlayingVideo = null;
};

window.resumeVisibleFeedVideo = function resumeVisibleFeedVideo() {
  if (document.body.dataset.reelsOpen === "1") return;
  const postsSectionEl = document.getElementById("postsSection");
  if (!postsSectionEl || getComputedStyle(postsSectionEl).display === "none") return;

  const videos = document.querySelectorAll(".POST-ITEM video");
  for (const v of videos) {
    const rect = v.getBoundingClientRect();
    const visibleHeight = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
    if (rect.height > 0 && visibleHeight >= rect.height * 0.45) {
      v.muted = !soundEnabled;
      v.play().catch(() => {});
      currentlyPlayingVideo = v;
      break;
    }
  }
};

function updateViewer() {
  if (!activePostMedia) return;
  const viewer = activePostMedia.querySelector(".media-viewer");
  if (!viewer) return;

  const existingMedia = viewer.querySelector("video, img.viewer-img");
  if (existingMedia) existingMedia.remove();

  if (activeVideo) {
    activeVideo.pause();
    activeVideo = null;
  }

  const data = activeMedia[currentIndex];
  if (!data) return;

  if (data.type === "video") {
    const video = document.createElement("video");
    ensureFeedVideoHls(video, data.src);
    video.preload = "auto";
    video.autoplay = true;
    video.controls = false;
    video.playsInline = true;
    video.muted = !soundEnabled;
    video.style.width = "100%";
    video.style.height = "100%";
    video.style.objectFit = "contain";
    video.style.cursor = "pointer";

    video.addEventListener("click", () => {
      if (typeof window.openReelsFromVideo === "function") {
        window.openReelsFromVideo(video);
      } else {
        pauserPlayer(video);
      }
    });

    viewer.insertBefore(video, viewer.firstChild);
    activeVideo = video;
    video.play().catch(() => {});
  } else {
    const img = document.createElement("img");
    img.src = data.src;
    img.alt = "Full screen media";
    img.className = "viewer-img";
    viewer.insertBefore(img, viewer.firstChild);
  }
}

function ensureFeedVideoHls(video, explicitUrl = "") {
  if (!video) return;
  const hlsUrl = String(explicitUrl || video.dataset.hlsSrc || "").trim();
  const fallbackUrl = String(video.dataset.fallbackSrc || "").trim();
  const targetUrl = hlsUrl || video.getAttribute("src") || "";
  if (!targetUrl) return;

  if (!/\.m3u8(\?|$)/i.test(targetUrl)) {
    if (video.getAttribute("src") !== targetUrl) {
      video.src = targetUrl;
    }
    return;
  }

  if (video.dataset.mmunHlsAttached === targetUrl) return;
  if (video._mmunFeedHls) {
    try {
      video._mmunFeedHls.destroy();
    } catch {}
    video._mmunFeedHls = null;
  }

  const canPlayNative = Boolean(
    video.canPlayType("application/vnd.apple.mpegurl") ||
      video.canPlayType("application/x-mpegURL"),
  );

  if (typeof window.Hls !== "undefined" && window.Hls.isSupported()) {
    const hls = new window.Hls({
      enableWorker: true,
      lowLatencyMode: false,
      startLevel: 0,
      capLevelToPlayerSize: true,
      maxBufferLength: 10,
      maxMaxBufferLength: 20,
    });
    hls.on(window.Hls.Events.ERROR, (_event, data) => {
      if (data && data.fatal) {
        try {
          hls.destroy();
        } catch {}
        video._mmunFeedHls = null;
        if (fallbackUrl) {
          video.src = fallbackUrl;
        }
      }
    });
    hls.loadSource(targetUrl);
    hls.attachMedia(video);
    video._mmunFeedHls = hls;
    video.dataset.mmunHlsAttached = targetUrl;
  } else if (canPlayNative) {
    video.src = targetUrl;
    video.dataset.mmunHlsAttached = targetUrl;
  } else if (fallbackUrl) {
    video.src = fallbackUrl;
    video.dataset.mmunHlsAttached = fallbackUrl;
  }
}

function observeThis(post) {
  if (!post) return;

  if (!videoObserver && typeof IntersectionObserver !== "undefined") {
    videoObserver = new IntersectionObserver(
      (entries) => {
        if (document.body.dataset.reelsOpen === "1") return;
        entries.forEach((entry) => {
          const video = entry.target;
          if (entry.isIntersecting) {
            ensureFeedVideoHls(video);
            if (currentlyPlayingVideo && currentlyPlayingVideo !== video) {
              currentlyPlayingVideo.pause();
            }
            video.muted = !soundEnabled;
            video.play().catch(() => {});
            currentlyPlayingVideo = video;
          } else {
            video.pause();
            if (currentlyPlayingVideo === video) {
              currentlyPlayingVideo = null;
            }
          }
        });
      },
      {
        rootMargin: "0px 0px 180px 0px",
        threshold: 0.45,
      }
    );
  }

  const stages = post.querySelectorAll(".feed-video-stage");
  stages.forEach((stage) => {
    const video = stage.querySelector("video");
    if (!video) return;

    ensureFeedVideoHls(video);
    video.muted = !soundEnabled;
    window.MMUNAttachVideoTimeline(video, stage);

    const spinner = stage.querySelector(".feed-video-loader");
    if (spinner) {
      video.addEventListener("waiting", () => {
        if (!video.paused) spinner.style.display = "flex";
      });
      ["playing", "canplay", "loadeddata", "pause"].forEach((evt) => {
        video.addEventListener(evt, () => {
          spinner.style.display = "none";
        });
      });
    }

    const muteBtn = stage.querySelector(".feed-video-mute-btn");
    if (muteBtn && muteBtn.dataset.bound !== "1") {
      muteBtn.dataset.bound = "1";
      const muteIcon = muteBtn.querySelector(".material-symbols-outlined");
      if (muteIcon) muteIcon.textContent = soundEnabled ? "volume_up" : "volume_off";
      muteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        window.MMUNVideoSound.toggle();
      });
    }

    const openReelsBtn = stage.querySelector(".feed-video-open-reels-btn");
    if (openReelsBtn && openReelsBtn.dataset.bound !== "1") {
      openReelsBtn.dataset.bound = "1";
      openReelsBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof window.openReelsFromVideo === "function") {
          window.openReelsFromVideo(video);
        }
      });
    }

    if (video.dataset.clickBound !== "1") {
      video.dataset.clickBound = "1";
      video.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof window.openReelsFromVideo === "function") {
          window.openReelsFromVideo(video);
        } else {
          pauserPlayer(video);
        }
      });
    }

    if (videoObserver) {
      videoObserver.observe(video);
    }
  });
}

function openMediaViewer(media) {
  if (media && media.tagName && media.tagName.toLowerCase() === "video") {
    if (typeof window.openReelsFromVideo === "function") {
      window.openReelsFromVideo(media);
      return;
    }
  }

  const post = media.closest(".POST-MEDIA");
  if (!post) return;

  activePostMedia = post;

  const mediaElems = post.querySelectorAll(".fb-media img:not(.fb-media-bg), .fb-media video");
  activeMedia = [...mediaElems].map((el) => ({
    src: el.currentSrc || el.src,
    type: el.tagName.toLowerCase(),
  }));

  currentIndex = Number(media.dataset.index) || 0;

  if (currentlyPlayingVideo) {
    currentlyPlayingVideo.pause();
    currentlyPlayingVideo = null;
  }

  post.querySelector(".fb-media").classList.add("hidden");
  post.querySelector(".media-viewer").classList.remove("hidden");

  updateViewer();
}

function navigateMedia(dir) {
  if (!activeMedia.length) return;
  currentIndex += dir;
  if (currentIndex < 0) currentIndex = activeMedia.length - 1;
  if (currentIndex >= activeMedia.length) currentIndex = 0;
  updateViewer();
}

function closeMediaViewer() {
  if (activePostMedia) {
    if (activeVideo) {
      activeVideo.pause();
      activeVideo = null;
    }

    activePostMedia.querySelector(".media-viewer").classList.add("hidden");
    activePostMedia.querySelector(".fb-media").classList.remove("hidden");

    if (document.body.dataset.reelsOpen !== "1") {
      const feedVideos = activePostMedia.querySelectorAll(".fb-media video");
      feedVideos.forEach((v) => {
        const rect = v.getBoundingClientRect();
        const inView = rect.top < window.innerHeight && rect.bottom > 0;
        if (inView && !v.classList.contains("notOneMedia")) {
          v.play().catch(() => {});
          currentlyPlayingVideo = v;
        }
      });
    }

    activePostMedia = null;
  }
}