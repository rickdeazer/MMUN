/**
 * Global reusable XHR upload helper with animated progress overlay and optional live notification.
 * Works on any page — reuses #uploadProgressOverlay if present or creates it automatically.
 */
(function () {
  function injectUploadProgressStyles() {
    if (document.getElementById("mmun-upload-progress-styles")) return;
    const style = document.createElement("style");
    style.id = "mmun-upload-progress-styles";
    style.textContent = `
      @keyframes mmunShimmer {
        0% { background-position: 0% 0; }
        100% { background-position: 200% 0; }
      }
      @keyframes mmunPulse {
        0% { box-shadow: 0 0 10px rgba(0, 255, 140, 0.5); }
        100% { box-shadow: 0 0 25px rgba(0, 255, 140, 0.9); }
      }
      #uploadProgressOverlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.85);
        backdrop-filter: blur(6px);
        z-index: 10040;
        display: none;
        align-items: center;
        justify-content: center;
      }
      .upload-progress-content {
        width: 90%;
        max-width: 420px;
        padding: 30px 20px;
        border-radius: 16px;
        background: rgba(30, 30, 40, 0.92);
        box-shadow: 0 10px 40px rgba(0, 0, 0, 0.7);
        text-align: center;
        color: #ffffff;
      }
      .progress-container {
        max-width: 380px;
        margin: 0 auto;
      }
      .progress-bar-bg {
        height: 18px;
        background: #222;
        border-radius: 9px;
        overflow: hidden;
        box-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.6);
      }
      .progress-bar-fill {
        height: 100%;
        width: 0%;
        background: linear-gradient(90deg, #00d4ff, #007bff, #00d4ff);
        background-size: 200% 100%;
        transition: width 0.4s ease;
        animation: mmunShimmer 2.8s linear infinite;
        box-shadow: 0 0 12px rgba(0, 180, 255, 0.6);
      }
      #progress-text, .progress-text {
        margin-top: 14px;
        font-size: 1.05rem;
        font-weight: 500;
        color: #ffffff;
      }
      .progress-bar-complete {
        animation: mmunPulse 1.6s infinite alternate;
      }
    `;
    document.head.appendChild(style);
  }

  function ensureUploadOverlay(label) {
    injectUploadProgressStyles();

    let overlay = document.getElementById("uploadProgressOverlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "uploadProgressOverlay";
      overlay.innerHTML = `
        <div class="upload-progress-content">
          <div class="progress-container">
            <div class="progress-bar-bg">
              <div id="uploadProgressBar" class="progress-bar-fill"></div>
            </div>
            <div id="progress-text">
              <span id="progressStatusLabel">Uploading to MMUN... </span><span id="uploadPercent">0%</span>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);
    }

    const progressBar = document.getElementById("uploadProgressBar");
    const progressText = document.getElementById("progress-text");

    if (progressText) {
      progressText.innerHTML = "";
      const statusSpan = document.createElement("span");
      statusSpan.id = "progressStatusLabel";
      statusSpan.textContent = `${label} `;
      const percentSpan = document.createElement("span");
      percentSpan.id = "uploadPercent";
      percentSpan.textContent = "0%";
      progressText.append(statusSpan, percentSpan);
    }

    const statusLabelEl = document.getElementById("progressStatusLabel");
    const percentText = document.getElementById("uploadPercent");

    if (progressBar) {
      progressBar.classList.remove("progress-bar-complete");
      progressBar.style.width = "0%";
    }
    overlay.style.display = "flex";

    return { overlay, progressBar, statusLabelEl, percentText };
  }

  function parseXhrResponse(xhr) {
    const contentType = xhr.getResponseHeader("content-type") || "";
    const rawText = typeof xhr.responseText === "string" ? xhr.responseText : "";
    let data = null;
    if (contentType.includes("application/json")) {
      try {
        data = JSON.parse(rawText);
      } catch (_) {
        data = null;
      }
    }
    return { contentType, rawText, data };
  }

  /**
   * Uploads FormData/payload via XMLHttpRequest with the global progress overlay.
   *
   * @param {Object} options
   * @param {string} options.url
   * @param {string} [options.method="POST"]
   * @param {FormData|BodyInit} options.body
   * @param {string} [options.label="Uploading to MMUN..."]
   * @param {string} [options.processingLabel="Processing..."]
   * @param {number} [options.timeout=120000]
   * @param {string} [options.liveNoticeType] - e.g. "post" or "arena"
   * @param {string} [options.liveNoticeTitle]
   * @param {string} [options.liveNoticeMessage]
   * @param {(percent: number) => void} [options.onProgress]
   * @returns {Promise<{ status: number, ok: boolean, data: any, rawText: string, contentType: string }>}
   */
  function uploadWithProgress(options) {
    const {
      url,
      method = "POST",
      body,
      headers = null,
      label = "Uploading to MMUN...",
      processingLabel = "Processing...",
      timeout = 120000,
      liveNoticeType = "",
      liveNoticeTitle,
      liveNoticeMessage,
      onProgress,
    } = options || {};

    return new Promise((resolve, reject) => {
      const { overlay, progressBar, statusLabelEl, percentText } = ensureUploadOverlay(label);
      const xhr = new XMLHttpRequest();
      let processingInterval = null;
      let finished = false;

      const cleanup = () => {
        if (finished) return;
        finished = true;
        if (processingInterval) {
          clearInterval(processingInterval);
          processingInterval = null;
        }
        if (overlay) {
          overlay.style.display = "none";
        }
      };

      xhr.open(method, url, true);
      xhr.withCredentials = true;
      xhr.timeout = timeout;
      if (headers && typeof headers === "object") {
        Object.keys(headers).forEach((k) => {
          if (headers[k] !== undefined && headers[k] !== null) {
            xhr.setRequestHeader(k, String(headers[k]));
          }
        });
      }

      xhr.upload.onprogress = (event) => {
        if (!event.lengthComputable) return;
        let percent = Math.round((event.loaded / event.total) * 100);
        if (percent > 95) percent = 95;
        if (progressBar) progressBar.style.width = `${percent}%`;
        if (percentText) percentText.textContent = `${percent}%`;
        if (typeof onProgress === "function") onProgress(percent);
      };

      xhr.upload.onload = () => {
        if (finished || !progressBar || !percentText) return;
        let current = 95;
        processingInterval = setInterval(() => {
          current += 1.2 + Math.random() * 2.5;
          if (current >= 100) {
            current = 100;
            clearInterval(processingInterval);
            processingInterval = null;
            progressBar.classList.add("progress-bar-complete");
            if (statusLabelEl) statusLabelEl.textContent = `${processingLabel} `;
          }
          progressBar.style.width = `${current}%`;
          percentText.textContent = `${Math.floor(current)}%`;
        }, 450);
      };

      xhr.onload = () => {
        cleanup();
        const { contentType, rawText, data } = parseXhrResponse(xhr);
        const isHttpOk = xhr.status >= 200 && xhr.status < 300;
        const isPayloadFailure = data && typeof data === "object" && data.success === false;

        if (isHttpOk && !isPayloadFailure) {
          if ((liveNoticeType || liveNoticeMessage) && typeof window.notifyLiveContent === "function") {
            window.notifyLiveContent(liveNoticeType || "post", {
              title: liveNoticeTitle,
              message: liveNoticeMessage,
            });
          }
          resolve({
            status: xhr.status,
            ok: true,
            data,
            rawText,
            contentType,
          });
          return;
        }

        const serverMessage =
          (data && (data.error || data.message)) ||
          `Upload failed - Server status: ${xhr.status}`;
        const err = new Error(serverMessage);
        err.status = xhr.status;
        err.data = data;
        err.contentType = contentType;
        reject(err);
      };

      xhr.onerror = () => {
        cleanup();
        const err = new Error("Network error.");
        err.status = 0;
        reject(err);
      };

      xhr.ontimeout = () => {
        cleanup();
        const err = new Error("Upload timed out.");
        err.status = 408;
        reject(err);
      };

      xhr.onabort = () => {
        cleanup();
        const err = new Error("Upload aborted.");
        err.status = 0;
        reject(err);
      };

      xhr.send(body);
    });
  }

  window.uploadWithProgress = uploadWithProgress;
})();
