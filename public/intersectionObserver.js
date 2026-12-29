let soundEnabled = false;
let activeVideo = null;
let currentlyPlayingVideo = null;
let videoObserver = null;
let videoPreloadObserver = null;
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

function applyMuteIconEl(icon, iconName) {
  if (!icon) return;
  if (typeof window.mmunSetIcon === "function") {
    window.mmunSetIcon(icon, iconName);
  } else {
    icon.setAttribute("data-icon", iconName);
    icon.textContent = iconName;
  }
  const btn = icon.closest("button");
  if (btn) {
    btn.setAttribute("aria-pressed", soundEnabled ? "true" : "false");
    btn.setAttribute("title", soundEnabled ? "Mute video" : "Unmute video");
    btn.setAttribute("aria-label", soundEnabled ? "Mute video sound" : "Unmute video sound");
  }
}

function syncAllMuteIcons() {
  const iconName = soundEnabled ? "volume_up" : "volume_off";
  document.querySelectorAll(".feed-video-mute-btn .material-symbols-outlined").forEach((icon) => {
    applyMuteIconEl(icon, iconName);
  });
  const reelsSoundIcon = document.getElementById("reelsSoundIcon");
  if (reelsSoundIcon) {
    applyMuteIconEl(reelsSoundIcon, iconName);
  }
  if (typeof window.MMUNIconEngine?.syncAllMuteButtons === "function") {
    window.MMUNIconEngine.syncAllMuteButtons(!soundEnabled, true);
  }
  document.querySelectorAll(".feed-video-stage video").forEach((v) => {
    v.muted = v === currentlyPlayingVideo ? !soundEnabled : true;
  });
  document.querySelectorAll("#reelsTrack .reel-slide").forEach((slide) => {
    const isActive = slide.dataset.reelActive === "1";
    slide.querySelectorAll("video").forEach((v) => {
      v.muted = isActive ? !soundEnabled : true;
    });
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

  const getContiguousBufferStats = (targetVideo) => {
    try {
      const duration = Number.isFinite(targetVideo?.duration) && targetVideo.duration > 0 ? targetVideo.duration : 0;
      const buffered = targetVideo?.buffered;
      if (!duration || !buffered || buffered.length === 0) {
        return { end: 0, ahead: 0, pct: 0, duration, hasRange: false };
      }
      const cur = Math.max(0, Number(targetVideo.currentTime || 0));
      for (let i = 0; i < buffered.length; i += 1) {
        const start = buffered.start(i);
        const end = buffered.end(i);
        if (cur >= start - 0.25 && cur <= end + 0.05) {
          const ahead = Math.max(0, end - cur);
          const pct = Math.max(0, Math.min(100, (end / duration) * 100));
          return { end, ahead, pct, duration, hasRange: true };
        }
      }
      return { end: 0, ahead: 0, pct: 0, duration, hasRange: false };
    } catch {
      return { end: 0, ahead: 0, pct: 0, duration: 0, hasRange: false };
    }
  };
  window.MMUNGetPlayheadBufferAhead = getContiguousBufferStats;

  let lastBufLabel = "";
  let lastBufWidth = "";
  const updateBufferedBar = () => {
    const s = videoEl._mmunTimelineState;
    if (!s || !s.bufferEl) return;
    const stats = getContiguousBufferStats(videoEl);
    const widthStr = `${stats.pct.toFixed(1)}%`;
    const labelStr = `${Math.round(stats.pct)}% buf`;
    if (widthStr !== lastBufWidth) {
      lastBufWidth = widthStr;
      s.bufferEl.style.width = widthStr;
    }
    if (s.statEl && labelStr !== lastBufLabel) {
      lastBufLabel = labelStr;
      s.statEl.textContent = labelStr;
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
    ["progress", "loadedmetadata", "durationchange", "canplay", "canplaythrough", "seeking", "seeked", "emptied", "timeupdate"].forEach((evt) => {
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

function pauseFeedVideo(video) {
  if (!video) return;
  video._mmunFeedPlayToken = (video._mmunFeedPlayToken || 0) + 1;
  video.muted = true;
  try {
    video.pause();
  } catch {}
  if (currentlyPlayingVideo === video) {
    currentlyPlayingVideo = null;
  }
}

function pauseOtherFeedVideos(exceptVideo) {
  document.querySelectorAll(".POST-ITEM video").forEach((v) => {
    if (v !== exceptVideo) {
      pauseFeedVideo(v);
    }
  });
}

window.pauseAllFeedVideos = function pauseAllFeedVideos() {
  document.querySelectorAll(".POST-ITEM video").forEach((v) => {
    pauseFeedVideo(v);
    if (v._mmunFeedHls) {
      try {
        v._mmunFeedHls.stopLoad();
        v._mmunFeedHlsStopped = true;
      } catch {}
    } else if (!v.ended && v.readyState < 4) {
      try {
        v.preload = "none";
      } catch {}
    }
  });
  currentlyPlayingVideo = null;
};

document.addEventListener("visibilitychange", () => {
  if (document.hidden && typeof window.pauseAllFeedVideos === "function") {
    window.pauseAllFeedVideos();
  }
});

window.resumeVisibleFeedVideo = function resumeVisibleFeedVideo() {
  if (document.body.dataset.reelsOpen === "1") return;
  const postsSectionEl = document.getElementById("postsSection");
  if (!postsSectionEl || getComputedStyle(postsSectionEl).display === "none") return;

  const videos = document.querySelectorAll(".POST-ITEM video");
  for (const v of videos) {
    const rect = v.getBoundingClientRect();
    const visibleHeight = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
    if (rect.height > 0 && visibleHeight >= rect.height * 0.45) {
      ensureFeedVideoHls(v);
      if (v._mmunFeedHls && v._mmunFeedHlsStopped) {
        try {
          v._mmunFeedHls.startLoad();
          v._mmunFeedHlsStopped = false;
        } catch {}
      }
      pauseOtherFeedVideos(v);
      const token = (v._mmunFeedPlayToken = (v._mmunFeedPlayToken || 0) + 1);
      v.muted = !soundEnabled;
      currentlyPlayingVideo = v;
      const playPromise = v.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            if (
              v._mmunFeedPlayToken !== token ||
              currentlyPlayingVideo !== v ||
              document.hidden ||
              document.body.dataset.reelsOpen === "1"
            ) {
              v.muted = true;
              try {
                v.pause();
              } catch {}
            }
          })
          .catch(() => {});
      }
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
  const deferredUrl = String(video.dataset.videoSrc || "").trim();
  const fallbackUrl = String(video.dataset.fallbackSrc || "").trim();
  const targetUrl = hlsUrl || deferredUrl || video.getAttribute("src") || "";
  if (!targetUrl) return;

  if (!/\.m3u8(\?|$)/i.test(targetUrl)) {
    if (video.getAttribute("src") !== targetUrl) {
      video.src = targetUrl;
    }
    if (video.preload === "none") {
      video.preload = "metadata";
    }
    return;
  }

  if (video.dataset.mmunHlsAttached === targetUrl) {
    if (video._mmunFeedHls && video._mmunFeedHlsStopped) {
      try {
        video._mmunFeedHls.startLoad();
        video._mmunFeedHlsStopped = false;
      } catch {}
    }
    return;
  }
  if (video._mmunFeedHls) {
    try {
      video._mmunFeedHls.destroy();
    } catch {}
    video._mmunFeedHls = null;
    video._mmunFeedHlsStopped = false;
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
      startFragPrefetch: true,
      abrEwmaDefaultEstimate: 500000,
      capLevelToPlayerSize: true,
      maxBufferLength: 8,
      maxMaxBufferLength: 16,
      maxBufferSize: 12 * 1000 * 1000,
    });
    let feedNetRetries = 0;
    hls.on(window.Hls.Events.ERROR, (_event, data) => {
      if (!data || !data.fatal) return;
      const httpCode = Number(data?.response?.code || data?.networkDetails?.status || 0);
      const isTerminal =
        data.type === window.Hls.ErrorTypes.NETWORK_ERROR &&
        (httpCode === 403 ||
          httpCode === 404 ||
          httpCode === 429 ||
          (httpCode === 0 && feedNetRetries >= 1) ||
          feedNetRetries >= 2);
      if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR && !isTerminal) {
        feedNetRetries += 1;
        try {
          hls.startLoad();
        } catch {}
        return;
      }
      try {
        hls.destroy();
      } catch {}
      video._mmunFeedHls = null;
      video._mmunFeedHlsStopped = false;
      const stageSpinner = video.closest(".feed-video-stage")?.querySelector(".feed-video-loader");
      if (stageSpinner) stageSpinner.style.display = "none";
      if (fallbackUrl && fallbackUrl !== targetUrl && !/\.m3u8(\?|$)/i.test(fallbackUrl)) {
        video.src = fallbackUrl;
        video.preload = "metadata";
        try {
          video.load();
        } catch {}
      }
    });
    if (video.preload === "none") {
      video.preload = "metadata";
    }
    try {
      hls.loadSource(targetUrl);
      hls.attachMedia(video);
      video._mmunFeedHls = hls;
      video._mmunFeedHlsStopped = false;
      video.dataset.mmunHlsAttached = targetUrl;
    } catch {
      try {
        hls.destroy();
      } catch {}
      if (canPlayNative) {
        video.src = targetUrl;
        video.preload = "metadata";
        video.dataset.mmunHlsAttached = targetUrl;
      } else if (fallbackUrl) {
        video.src = fallbackUrl;
        video.preload = "metadata";
        video.dataset.mmunHlsAttached = fallbackUrl;
      }
    }
  } else if (canPlayNative) {
    video.src = targetUrl;
    video.preload = "metadata";
    video.dataset.mmunHlsAttached = targetUrl;
  } else if (fallbackUrl) {
    video.src = fallbackUrl;
    video.preload = "metadata";
    video.dataset.mmunHlsAttached = fallbackUrl;
  }
}

function observeThis(post) {
  if (!post) return;

  if (!videoPreloadObserver && typeof IntersectionObserver !== "undefined") {
    videoPreloadObserver = new IntersectionObserver(
      (entries) => {
        if (document.body.dataset.reelsOpen === "1") return;
        entries.forEach((entry) => {
          const video = entry.target;
          if (entry.isIntersecting) {
            ensureFeedVideoHls(video);
          } else {
            pauseFeedVideo(video);
            if (video._mmunFeedHls && !video._mmunFeedHlsStopped) {
              try {
                video._mmunFeedHls.stopLoad();
                video._mmunFeedHlsStopped = true;
              } catch {}
            }
          }
        });
      },
      {
        rootMargin: "250px 0px 250px 0px",
        threshold: [0],
      }
    );
  }

  if (!videoObserver && typeof IntersectionObserver !== "undefined") {
    videoObserver = new IntersectionObserver(
      (entries) => {
        if (document.body.dataset.reelsOpen === "1" || document.hidden) return;
        entries.forEach((entry) => {
          const video = entry.target;
          if (entry.isIntersecting && entry.intersectionRatio >= 0.45) {
            ensureFeedVideoHls(video);
            pauseOtherFeedVideos(video);
            const token = (video._mmunFeedPlayToken = (video._mmunFeedPlayToken || 0) + 1);
            video.muted = !soundEnabled;
            currentlyPlayingVideo = video;
            const playPromise = video.play();
            if (playPromise && typeof playPromise.then === "function") {
              playPromise
                .then(() => {
                  if (
                    video._mmunFeedPlayToken !== token ||
                    currentlyPlayingVideo !== video ||
                    document.hidden ||
                    document.body.dataset.reelsOpen === "1"
                  ) {
                    video.muted = true;
                    try {
                      video.pause();
                    } catch {}
                  }
                })
                .catch(() => {});
            }
          } else {
            pauseFeedVideo(video);
          }
        });
      },
      {
        rootMargin: "0px",
        threshold: [0, 0.45],
      }
    );
  }

  const stages = post.querySelectorAll(".feed-video-stage");
  stages.forEach((stage) => {
    const video = stage.querySelector("video");
    if (!video) return;

    // Defer network loading until IntersectionObserver sees this video near the viewport
    video.muted = true;
    window.MMUNAttachVideoTimeline(video, stage);

    const spinner = stage.querySelector(".feed-video-loader");
    if (spinner) {
      video.addEventListener("waiting", () => {
        if (!video.paused) spinner.style.display = "flex";
      });
      ["playing", "canplay", "loadeddata", "pause", "error"].forEach((evt) => {
        video.addEventListener(evt, () => {
          spinner.style.display = "none";
        });
      });
    }

    const muteBtn = stage.querySelector(".feed-video-mute-btn");
    if (muteBtn && muteBtn.dataset.bound !== "1") {
      muteBtn.dataset.bound = "1";
      const muteIcon = muteBtn.querySelector(".material-symbols-outlined");
      if (muteIcon) applyMuteIconEl(muteIcon, soundEnabled ? "volume_up" : "volume_off");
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

    if (videoPreloadObserver) {
      videoPreloadObserver.observe(video);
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
    src: el.currentSrc || el.src || el.dataset.hlsSrc || el.dataset.videoSrc || "",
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

    if (document.body.dataset.reelsOpen !== "1" && !document.hidden) {
      const feedVideos = activePostMedia.querySelectorAll(".fb-media video");
      for (const v of feedVideos) {
        const rect = v.getBoundingClientRect();
        const visibleHeight = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
        if (rect.height > 0 && visibleHeight >= rect.height * 0.45 && !v.classList.contains("notOneMedia")) {
          pauseOtherFeedVideos(v);
          const token = (v._mmunFeedPlayToken = (v._mmunFeedPlayToken || 0) + 1);
          v.muted = !soundEnabled;
          currentlyPlayingVideo = v;
          const playPromise = v.play();
          if (playPromise && typeof playPromise.then === "function") {
            playPromise
              .then(() => {
                if (
                  v._mmunFeedPlayToken !== token ||
                  currentlyPlayingVideo !== v ||
                  document.hidden ||
                  document.body.dataset.reelsOpen === "1"
                ) {
                  v.muted = true;
                  try {
                    v.pause();
                  } catch {}
                }
              })
              .catch(() => {});
          }
          break;
        }
      }
    }

    activePostMedia = null;
  }
}