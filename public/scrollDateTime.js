/**
 * SmartDateTime — Auto-populates smart defaults for date/time/datetime-local fields
 * and turns them into tactile scroll-to-change drums (wheel, touch-drag, click-step,
 * keyboard, plus optional native calendar/clock picker trigger) across MMUN post forms.
 */
(function () {
  "use strict";

  const STYLE_ID = "mmun-sdt-styles";

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function toLocalDateStr(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function parseLocalDateStr(str) {
    const m = String(str || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function addDays(d, delta) {
    const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
    copy.setDate(copy.getDate() + delta);
    return copy;
  }

  function parseTimeStr(str) {
    const m = String(str || "").match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const hh = Number(m[1]);
    const mm = Number(m[2]);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
    return hh * 60 + mm;
  }

  function wrapMins(mins) {
    return ((mins % 1440) + 1440) % 1440;
  }

  function toTimeStr(mins) {
    const m = wrapMins(mins);
    const hh = Math.floor(m / 60);
    const mm = m % 60;
    return `${pad2(hh)}:${pad2(mm)}`;
  }

  function formatTimeHuman(timeStr) {
    const total = parseTimeStr(timeStr);
    if (total === null) return "--:--";
    const hh24 = Math.floor(total / 60);
    const mm = total % 60;
    const ampm = hh24 >= 12 ? "PM" : "AM";
    const hh12 = hh24 % 12 || 12;
    return `${hh12}:${pad2(mm)} ${ampm}`;
  }

  function formatDateHuman(dateStr) {
    const d = parseLocalDateStr(dateStr);
    if (!d) return "Pick date";
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((d.getTime() - today.getTime()) / 86400000);
    const monDay = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    if (diffDays === 0) return `Today · ${monDay}`;
    if (diffDays === 1) return `Tmrw · ${monDay}`;
    if (diffDays === -1) return `Yest · ${monDay}`;
    const wk = d.toLocaleDateString(undefined, { weekday: "short" });
    return `${wk}, ${monDay}`;
  }

  function roundedNowMinutes(stepMins = 30) {
    const now = new Date();
    const raw = now.getHours() * 60 + now.getMinutes();
    return wrapMins(Math.ceil((raw + 1) / stepMins) * stepMins);
  }

  function computeDefaultValue(input) {
    if (!input) return "";
    const type = (input.type || "").toLowerCase();
    const id = input.id || "";
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    if (type === "date") {
      const explicitOffset = input.dataset.defaultOffsetDays;
      let offset = 0;
      if (explicitOffset !== undefined && explicitOffset !== "") {
        offset = Number(explicitOffset) || 0;
      } else if (/deadline|due|expiry/i.test(id)) {
        offset = 7;
      }
      return toLocalDateStr(addDays(today, offset));
    }

    if (type === "time") {
      const baseMins = roundedNowMinutes(30);
      if (id === "TO" || id === "nounceClassTo" || input.dataset.defaultRole === "end") {
        const partnerId = id === "TO" ? "CSpan" : id === "nounceClassTo" ? "nounceClassFrom" : input.dataset.startInputId;
        const partnerEl = partnerId ? document.getElementById(partnerId) : null;
        const partnerMins = partnerEl ? parseTimeStr(partnerEl.value) : null;
        const startM = partnerMins !== null ? partnerMins : baseMins;
        return toTimeStr(startM + 120);
      }
      return toTimeStr(baseMins);
    }

    if (type === "datetime-local") {
      const targetDate = addDays(today, 1);
      return `${toLocalDateStr(targetDate)}T17:00`;
    }

    return "";
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      :root {
        --sdt-bg: var(--n-input-bg, var(--arena-input-bg, #0f172a));
        --sdt-ink: var(--n-ink, var(--arena-input-text, #f8fafc));
        --sdt-muted: var(--n-muted, var(--arena-form-label, #94a3b8));
        --sdt-scrim: rgba(0, 0, 0, 0.2);
        --sdt-border: rgba(148, 163, 184, 0.22);
        --sdt-active-bg: rgba(16, 185, 129, 0.16);
        --sdt-active-border: rgba(16, 185, 129, 0.34);
        --sdt-accent: #34d399;
        --sdt-picker-bg: rgba(148, 163, 184, 0.12);
      }
      html.light-mode,
      html.colorful-light {
        --sdt-bg: var(--n-input-bg, var(--arena-input-bg, #1e293b));
        --sdt-ink: var(--n-ink, var(--arena-input-text, #ffffff));
        --sdt-muted: var(--n-muted, #94a3b8);
        --sdt-scrim: rgba(15, 23, 42, 0.18);
        --sdt-border: rgba(148, 163, 184, 0.24);
        --sdt-active-bg: rgba(16, 185, 129, 0.16);
        --sdt-active-border: rgba(16, 185, 129, 0.38);
        --sdt-accent: #10b981;
        --sdt-picker-bg: rgba(148, 163, 184, 0.14);
      }
      html.light-mode .nounces-shell,
      html.colorful-light .nounces-shell {
        --sdt-bg: #f4f8f5;
        --sdt-ink: #0f172a;
        --sdt-muted: #475569;
        --sdt-scrim: rgba(15, 23, 42, 0.06);
        --sdt-border: rgba(15, 23, 42, 0.1);
        --sdt-active-bg: rgba(5, 150, 105, 0.12);
        --sdt-active-border: rgba(5, 150, 105, 0.32);
        --sdt-accent: #059669;
        --sdt-picker-bg: rgba(15, 23, 42, 0.06);
      }
      html.simple-dark {
        --sdt-bg: #18181b;
        --sdt-ink: #fafafa;
        --sdt-muted: #a1a1aa;
        --sdt-scrim: rgba(0, 0, 0, 0.28);
        --sdt-border: rgba(255, 255, 255, 0.14);
        --sdt-active-bg: rgba(255, 255, 255, 0.1);
        --sdt-active-border: rgba(255, 255, 255, 0.24);
        --sdt-accent: #fafafa;
        --sdt-picker-bg: rgba(255, 255, 255, 0.07);
      }
      html.simple-light {
        --sdt-bg: #ffffff;
        --sdt-ink: #111827;
        --sdt-muted: #52525b;
        --sdt-scrim: rgba(17, 24, 39, 0.05);
        --sdt-border: rgba(17, 24, 39, 0.12);
        --sdt-active-bg: rgba(17, 24, 39, 0.08);
        --sdt-active-border: rgba(17, 24, 39, 0.24);
        --sdt-accent: #111827;
        --sdt-picker-bg: rgba(17, 24, 39, 0.06);
      }
      .sdt-wrap {
        position: relative;
        display: flex;
        align-items: stretch;
        width: 100%;
        min-width: 0;
      }
      .arenaDataField > .sdt-wrap {
        width: 56%;
        flex: 0 0 56%;
        margin: 2px 0;
      }
      .arenaDataField .smallTime {
        align-items: center;
        gap: 5px;
        flex-wrap: nowrap;
        width: 56%;
        flex: 0 0 56%;
      }
      .arenaDataField .smallTime .sdt-wrap {
        flex: 1 1 0;
        min-width: 74px;
      }
      .sdt-native-input {
        position: absolute !important;
        opacity: 0 !important;
        pointer-events: none !important;
        width: 1px !important;
        height: 1px !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        left: 8px;
        bottom: 4px;
      }
      .sdt-shell {
        display: flex;
        align-items: stretch;
        width: 100%;
        min-width: 0;
        border-radius: 9px 11px 8px 9px;
        border: 1px solid var(--sdt-border);
        background: var(--sdt-bg);
        color: var(--sdt-ink);
        overflow: hidden;
        transition: background-color 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
      }
      .sdt-shell:focus-within,
      .sdt-shell.is-dragging {
        box-shadow: 0 0 0 2px var(--sdt-active-border);
      }
      .sdt-tracks {
        display: flex;
        flex: 1 1 auto;
        min-width: 0;
      }
      .sdt-drum {
        position: relative;
        flex: 1 1 0;
        min-width: 0;
        height: 60px;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
        padding: 2px 6px;
        cursor: ns-resize;
        user-select: none;
        -webkit-user-select: none;
        touch-action: none;
        outline: none;
        background:
          linear-gradient(
            to bottom,
            var(--sdt-scrim) 0%,
            rgba(0, 0, 0, 0) 30%,
            rgba(0, 0, 0, 0) 70%,
            var(--sdt-scrim) 100%
          );
      }
      .sdt-drum + .sdt-drum {
        border-left: 1px solid var(--sdt-border);
      }
      .sdt-drum:hover .sdt-item.is-active {
        color: var(--sdt-accent);
      }
      .sdt-drum-list {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 100%;
        gap: 1px;
        transition: transform 0.08s ease-out;
      }
      .sdt-item {
        width: 100%;
        text-align: center;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        line-height: 1.15;
        cursor: pointer;
      }
      .sdt-item.is-edge {
        font-size: 0.65rem;
        font-weight: 500;
        opacity: 0.56;
        color: var(--sdt-muted);
        padding: 1px 0;
      }
      .sdt-item.is-edge:hover {
        opacity: 0.92;
      }
      .sdt-item.is-active {
        font-size: 0.82rem;
        font-weight: 700;
        letter-spacing: -0.01em;
        padding: 3px 6px;
        border-radius: 6px;
        background: var(--sdt-active-bg);
        border-top: 1px solid var(--sdt-active-border);
        border-bottom: 1px solid var(--sdt-active-border);
        color: var(--sdt-ink);
      }
      .sdt-picker-btn {
        flex: 0 0 30px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 0;
        border-left: 1px solid var(--sdt-border);
        background: var(--sdt-picker-bg);
        color: var(--sdt-muted);
        cursor: pointer;
        padding: 0;
        font-size: 0.95rem;
        transition: background 0.15s ease, color 0.15s ease;
      }
      .sdt-picker-btn:hover {
        background: var(--sdt-active-bg);
        color: var(--sdt-accent);
      }
      .sdt-picker-btn .material-symbols-outlined {
        font-size: 16px;
      }
      .sdt-wrap.is-compact .sdt-drum {
        height: 44px;
        padding: 1px 2px;
      }
      .sdt-wrap.is-compact .sdt-item.is-edge {
        font-size: 0.56rem;
      }
      .sdt-wrap.is-compact .sdt-item.is-active {
        font-size: 0.72rem;
        padding: 2px 3px;
      }
      .sdt-wrap.is-compact .sdt-picker-btn {
        flex: 0 0 22px;
      }
      .sdt-wrap.is-compact .sdt-picker-btn .material-symbols-outlined {
        font-size: 14px;
      }
      .sdt-hint-tag {
        position: absolute;
        right: 36px;
        top: 2px;
        font-size: 0.55rem;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        opacity: 0.48;
        pointer-events: none;
        color: var(--sdt-muted);
      }
      .sdt-wrap.is-compact .sdt-hint-tag {
        display: none;
      }
      @media (max-width: 520px) {
        .arenaDataField:has(.smallTime) {
          flex-direction: column;
          align-items: stretch;
        }
        .arenaDataField .smallTime {
          width: 100%;
          flex: 1 1 auto;
        }
        .sdt-item.is-active {
          font-size: 0.78rem;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function dispatchValueEvents(input) {
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function createDrum(opts) {
    const drum = document.createElement("div");
    drum.className = "sdt-drum";
    drum.tabIndex = 0;
    drum.setAttribute("role", "spinbutton");
    drum.setAttribute("aria-label", opts.ariaLabel || "Scroll to change value");

    const list = document.createElement("div");
    list.className = "sdt-drum-list";

    const prevEl = document.createElement("div");
    prevEl.className = "sdt-item is-edge";
    const currEl = document.createElement("div");
    currEl.className = "sdt-item is-active";
    const nextEl = document.createElement("div");
    nextEl.className = "sdt-item is-edge";

    list.append(prevEl, currEl, nextEl);
    drum.appendChild(list);

    function render() {
      const labels = opts.getLabels();
      prevEl.textContent = labels.prev;
      currEl.textContent = labels.curr;
      nextEl.textContent = labels.next;
      drum.setAttribute("aria-valuetext", labels.curr);
    }

    prevEl.addEventListener("click", (e) => {
      e.stopPropagation();
      opts.step(-1);
    });
    nextEl.addEventListener("click", (e) => {
      e.stopPropagation();
      opts.step(1);
    });

    let wheelAccum = 0;
    drum.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        wheelAccum += e.deltaY;
        const threshold = 24;
        if (Math.abs(wheelAccum) >= threshold) {
          const steps = wheelAccum > 0 ? 1 : -1;
          wheelAccum = 0;
          opts.step(steps);
        }
      },
      { passive: false }
    );

    let dragStartY = 0;
    let dragLastStepY = 0;
    let isDragging = false;

    drum.addEventListener("pointerdown", (e) => {
      if (e.button && e.button !== 0) return;
      isDragging = true;
      dragStartY = e.clientY;
      dragLastStepY = e.clientY;
      try {
        drum.setPointerCapture(e.pointerId);
      } catch (_) {}
      opts.onDragState?.(true);
    });

    drum.addEventListener("pointermove", (e) => {
      if (!isDragging) return;
      const diff = dragLastStepY - e.clientY;
      const stepPx = 15;
      if (Math.abs(diff) >= stepPx) {
        const count = Math.trunc(diff / stepPx);
        dragLastStepY -= count * stepPx;
        opts.step(count);
      }
      const visualOffset = Math.max(-6, Math.min(6, (e.clientY - dragStartY) * 0.16));
      list.style.transform = `translateY(${visualOffset}px)`;
    });

    const endDrag = () => {
      if (!isDragging) return;
      isDragging = false;
      list.style.transform = "";
      opts.onDragState?.(false);
    };

    drum.addEventListener("pointerup", endDrag);
    drum.addEventListener("pointercancel", endDrag);

    drum.addEventListener("keydown", (e) => {
      if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        opts.step(-1);
      } else if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        opts.step(1);
      }
    });

    return { el: drum, render };
  }

  function enhanceInput(input) {
    if (!input || input.dataset.sdtEnhanced === "1" || input.dataset.noSmartDt === "true") {
      return;
    }

    const type = (input.type || "").toLowerCase();
    if (type !== "date" && type !== "time" && type !== "datetime-local") return;

    injectStyles();
    input.dataset.sdtEnhanced = "1";

    if (!input.value) {
      const def = computeDefaultValue(input);
      if (def) input.value = def;
    }

    const wrap = document.createElement("div");
    wrap.className = "sdt-wrap";
    if (
      input.closest(".smallTime") ||
      input.closest(".nounce-dt-row") ||
      input.closest(".nounce-composer-form")
    ) {
      wrap.classList.add("is-compact");
    }

    const parent = input.parentNode;
    parent.insertBefore(wrap, input);
    wrap.appendChild(input);
    input.classList.add("sdt-native-input");

    const shell = document.createElement("div");
    shell.className = "sdt-shell";
    const tracks = document.createElement("div");
    tracks.className = "sdt-tracks";
    shell.appendChild(tracks);

    const hintTag = document.createElement("span");
    hintTag.className = "sdt-hint-tag";
    hintTag.textContent = "Scroll";
    wrap.appendChild(hintTag);

    const onDragState = (active) => {
      shell.classList.toggle("is-dragging", Boolean(active));
    };

    const drums = [];

    if (type === "date") {
      const dateDrum = createDrum({
        ariaLabel: "Scroll to change date",
        onDragState,
        getLabels: () => {
          const cur = parseLocalDateStr(input.value) || parseLocalDateStr(computeDefaultValue(input)) || new Date();
          return {
            prev: formatDateHuman(toLocalDateStr(addDays(cur, -1))),
            curr: formatDateHuman(toLocalDateStr(cur)),
            next: formatDateHuman(toLocalDateStr(addDays(cur, 1))),
          };
        },
        step: (delta) => {
          const cur = parseLocalDateStr(input.value) || parseLocalDateStr(computeDefaultValue(input)) || new Date();
          input.value = toLocalDateStr(addDays(cur, delta));
          dateDrum.render();
          dispatchValueEvents(input);
        },
      });
      tracks.appendChild(dateDrum.el);
      drums.push(dateDrum);
    } else if (type === "time") {
      const stepMins = Number(input.dataset.stepMinutes || 15);
      const timeDrum = createDrum({
        ariaLabel: "Scroll to change time",
        onDragState,
        getLabels: () => {
          const mins = parseTimeStr(input.value) ?? parseTimeStr(computeDefaultValue(input)) ?? roundedNowMinutes(30);
          return {
            prev: formatTimeHuman(toTimeStr(mins - stepMins)),
            curr: formatTimeHuman(toTimeStr(mins)),
            next: formatTimeHuman(toTimeStr(mins + stepMins)),
          };
        },
        step: (delta) => {
          const mins = parseTimeStr(input.value) ?? parseTimeStr(computeDefaultValue(input)) ?? roundedNowMinutes(30);
          input.value = toTimeStr(mins + delta * stepMins);
          timeDrum.render();
          dispatchValueEvents(input);
        },
      });
      tracks.appendChild(timeDrum.el);
      drums.push(timeDrum);
    } else if (type === "datetime-local") {
      const stepMins = Number(input.dataset.stepMinutes || 15);
      const splitVal = () => {
        const raw = input.value || computeDefaultValue(input);
        const [dPart, tPart] = String(raw).split("T");
        return {
          d: parseLocalDateStr(dPart) || addDays(new Date(), 1),
          m: parseTimeStr((tPart || "").slice(0, 5)) ?? 17 * 60,
        };
      };

      const dDrum = createDrum({
        ariaLabel: "Scroll to change deadline date",
        onDragState,
        getLabels: () => {
          const { d } = splitVal();
          return {
            prev: formatDateHuman(toLocalDateStr(addDays(d, -1))),
            curr: formatDateHuman(toLocalDateStr(d)),
            next: formatDateHuman(toLocalDateStr(addDays(d, 1))),
          };
        },
        step: (delta) => {
          const { d, m } = splitVal();
          input.value = `${toLocalDateStr(addDays(d, delta))}T${toTimeStr(m)}`;
          dDrum.render();
          dispatchValueEvents(input);
        },
      });

      const tDrum = createDrum({
        ariaLabel: "Scroll to change deadline time",
        onDragState,
        getLabels: () => {
          const { m } = splitVal();
          return {
            prev: formatTimeHuman(toTimeStr(m - stepMins)),
            curr: formatTimeHuman(toTimeStr(m)),
            next: formatTimeHuman(toTimeStr(m + stepMins)),
          };
        },
        step: (delta) => {
          const { d, m } = splitVal();
          input.value = `${toLocalDateStr(d)}T${toTimeStr(m + delta * stepMins)}`;
          tDrum.render();
          dispatchValueEvents(input);
        },
      });

      tracks.append(dDrum.el, tDrum.el);
      drums.push(dDrum, tDrum);
    }

    const pickerBtn = document.createElement("button");
    pickerBtn.type = "button";
    pickerBtn.className = "sdt-picker-btn";
    pickerBtn.title = type === "time" ? "Open clock picker" : "Open calendar picker";
    pickerBtn.setAttribute("aria-label", pickerBtn.title);
    pickerBtn.innerHTML = `<span class="material-symbols-outlined" aria-hidden="true">${
      type === "time" ? "schedule" : "calendar_month"
    }</span>`;
    pickerBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        if (typeof input.showPicker === "function") {
          input.showPicker();
        } else {
          input.focus();
          input.click();
        }
      } catch (_) {
        input.focus();
      }
    });
    shell.appendChild(pickerBtn);
    wrap.appendChild(shell);

    const syncRender = () => drums.forEach((d) => d.render());
    input._sdtSync = syncRender;
    input.addEventListener("change", syncRender);
    input.addEventListener("input", syncRender);

    const form = input.closest("form");
    if (form && !form.dataset.sdtResetWired) {
      form.dataset.sdtResetWired = "1";
      form.addEventListener("reset", () => {
        setTimeout(() => applyDefaults(form, true), 0);
      });
    }

    syncRender();
  }

  function applyDefaults(root, force = false) {
    const scope = root || document;
    const inputs = scope.querySelectorAll(
      'input[type="date"], input[type="time"], input[type="datetime-local"]'
    );
    inputs.forEach((input) => {
      if (input.dataset.noSmartDt === "true") return;
      if (!input.dataset.sdtEnhanced) {
        enhanceInput(input);
      }
      if (force || !input.value) {
        const def = computeDefaultValue(input);
        if (def) input.value = def;
      }
      if (typeof input._sdtSync === "function") {
        input._sdtSync();
      }
    });
  }

  function syncAll(root) {
    const scope = root || document;
    scope
      .querySelectorAll('input[data-sdt-enhanced="1"]')
      .forEach((input) => input._sdtSync?.());
  }

  function init(root) {
    const scope = root || document;
    const inputs = scope.querySelectorAll(
      'input[type="date"], input[type="time"], input[type="datetime-local"]'
    );
    inputs.forEach(enhanceInput);
  }

  window.SmartDateTime = {
    init,
    applyDefaults,
    syncAll,
    enhanceInput,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => init(document));
  } else {
    init(document);
  }
})();
