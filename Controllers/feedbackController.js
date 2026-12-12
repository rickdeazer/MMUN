import sanitize from "sanitize-html";
import { feedback } from "../models/models.js";
import { notifyFeedbackThankYou } from "./noticspagecontroller.js";

function cleanPlainText(value, maxLen = 1000) {
  return sanitize(String(value || ""), {
    allowedTags: [],
    allowedAttributes: {},
  })
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export async function submitHelpSuggestion(req, res) {
  try {
    const username = cleanPlainText(req.user?.username, 80);
    if (!username) {
      return res.status(401).json({
        success: false,
        error: "Please log in to send a suggestion.",
      });
    }

    const rawSuggestion = req.body?.suggestion ?? req.body?.opinion ?? "";
    const cleanSuggestion = cleanPlainText(rawSuggestion, 1000);
    if (cleanSuggestion.length < 2) {
      return res.status(400).json({
        success: false,
        error: "Please write at least 2 characters for your suggestion.",
      });
    }

    const rawPage = req.body?.page || "/help";
    const cleanPage = cleanPlainText(rawPage, 120) || "/help";

    const created = await feedback.create({
      page: cleanPage,
      vote: "improve",
      ownOopinion: cleanSuggestion,
      username,
    });

    const feedbackId = created?._id ? String(created._id) : "";
    setImmediate(() => {
      notifyFeedbackThankYou({
        username,
        page: cleanPage,
        vote: "improve",
        suggestion: cleanSuggestion,
        feedbackId,
      }).catch(() => {});
    });

    return res.status(201).json({
      success: true,
      message: "Suggestion saved. Thank you for helping improve MMUN!",
      id: feedbackId || undefined,
    });
  } catch (err) {
    console.error("[feedback] submitHelpSuggestion error:", err);
    return res.status(500).json({
      success: false,
      error: "Could not save your suggestion right now.",
    });
  }
}
