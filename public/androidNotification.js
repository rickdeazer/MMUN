/**
 * Triggers a local Android notification safely (no-op on iOS/Windows/web).
 * @param {string} title - The title of the notification.
 * @param {string} message - The body text of the notification.
 * @param {string} [targetUrl=""] - Optional deep-link URL payload.
 */
function sendAndroidNotification(title, message, targetUrl = "") {
  if (window.MMUNAndroid && typeof window.MMUNAndroid.showLocalNotification === "function") {
    return window.MMUNAndroid.showLocalNotification(title, message, targetUrl);
  }
  if (window.AndroidInterface && typeof window.AndroidInterface.showLocalNotification === "function") {
    try {
      if (targetUrl) {
        window.AndroidInterface.showLocalNotification(String(title || ""), String(message || ""), String(targetUrl));
      } else {
        window.AndroidInterface.showLocalNotification(String(title || ""), String(message || ""));
      }
      return true;
    } catch {
      try {
        window.AndroidInterface.showLocalNotification(String(title || ""), String(message || ""));
        return true;
      } catch {
        return false;
      }
    }
  }
  return false;
}

/**
 * Global reusable notification helper for newly published content on MMUN.
 * @param {string} [itemType="post"] - e.g. "post", "arena", "announcement"
 * @param {Object} [options={}]
 * @param {string} [options.title="Upload Complete!"]
 * @param {string} [options.message] - Optional custom notification body
 * @param {string} [options.targetUrl=""] - Optional deep-link URL
 */
function notifyLiveContent(itemType = "post", options = {}) {
  const normalizedType = String(itemType || "post").trim().toLowerCase() || "post";
  const title = options.title || "Upload Complete!";
  const message = options.message || `Your new ${normalizedType} is now live.`;
  const targetUrl = options.targetUrl || options.url || "";
  sendAndroidNotification(title, message, targetUrl);
  return { title, message, targetUrl };
}

window.sendAndroidNotification = sendAndroidNotification;
window.notifyLiveContent = notifyLiveContent;