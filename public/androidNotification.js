/**
 * Triggers a local Android notification.
 * @param {string} title - The title of the notification.
 * @param {string} message - The body text of the notification.
 */
function sendAndroidNotification(title, message) {
  if (window.AndroidInterface && window.AndroidInterface.showLocalNotification) {
    window.AndroidInterface.showLocalNotification(title, message);
  } else {
    console.log("Android App not detected. Notification:", title, "-", message);
  }
}

/**
 * Global reusable notification helper for newly published content on MMUN.
 * @param {string} [itemType="post"] - e.g. "post", "arena", "announcement"
 * @param {Object} [options={}]
 * @param {string} [options.title="Upload Complete!"]
 * @param {string} [options.message] - Optional custom notification body
 */
function notifyLiveContent(itemType = "post", options = {}) {
  const normalizedType = String(itemType || "post").trim().toLowerCase() || "post";
  const title = options.title || "Upload Complete!";
  const message = options.message || `Your new ${normalizedType} is now live.`;
  sendAndroidNotification(title, message);
  return { title, message };
}

window.sendAndroidNotification = sendAndroidNotification;
window.notifyLiveContent = notifyLiveContent;