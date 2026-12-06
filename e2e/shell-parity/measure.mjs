/** Browser-side measurement. Must stay free of imports so Playwright can serialize it. */
export function measureShell() {
  const cs = (el) => (el ? getComputedStyle(el) : null);
  const box = (el) => {
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return {
      x: Math.round(b.x * 10) / 10,
      y: Math.round(b.y * 10) / 10,
      w: Math.round(b.width * 10) / 10,
      h: Math.round(b.height * 10) / 10,
      right: Math.round(b.right * 10) / 10,
    };
  };
  const pad = (style) => {
    if (!style) return null;
    const n = (v) => Math.round(parseFloat(v) * 10) / 10;
    return {
      top: n(style.paddingTop),
      right: n(style.paddingRight),
      bottom: n(style.paddingBottom),
      left: n(style.paddingLeft),
    };
  };

  function slotOf(el) {
    const explicit = el.getAttribute("data-era-slot");
    if (explicit) return explicit;
    const text = (el.innerText || "").replace(/\s+/g, " ").trim();
    const compact = text.replace(/\s/g, "");
    const labels = [el.getAttribute("aria-label") || ""];
    el.querySelectorAll("[aria-label]").forEach((node) => {
      labels.push(node.getAttribute("aria-label") || "");
    });
    const aria = labels.join(" ");
    if (/\bAZ\b/.test(text) && /\bRU\b/.test(text) && /\bEN\b/.test(text)) return "language";
    if (/notification|bildiri|уведом|bell/i.test(aria)) return "bell";
    if (/account menu|profile|hesab|аккаунт/i.test(aria)) return "profile";
    if (
      el.querySelector('[role="progressbar"], progress') ||
      /trial|tier|\bplan\b|%/i.test(text)
    ) {
      return "plan";
    }
    if (/\d{1,2}[:.]\d{2}/.test(text)) return "status";
    if (/^[A-ZА-Я]{1,3}$/.test(compact)) return "profile";
    if (text.length > 0 && text.length < 80) return "organization";
    const fallback = (aria || text || el.tagName || "node").replace(/\s+/g, " ").trim().slice(0, 24);
    return `unknown:${fallback}`;
  }

  const header = document.querySelector("header");
  const aside =
    document.querySelector("aside nav")?.closest("aside") || document.querySelector("aside");
  const h1 = document.querySelector("h1");
  const main =
    document.querySelector("main.app-shell-main") ||
    document.querySelector("main");
  const headerBox = box(header);
  const asideBox = box(aside);
  const h1Style = cs(h1);
  const h1Box = box(h1);
  const bodyStyle = cs(document.body);
  const mainStyle = cs(main);
  const doc = document.documentElement;

  const right = header?.querySelector(":scope > div > div:last-child");
  const order = right ? [...right.children].map(slotOf) : [];
  let bellAria = null;
  if (right) {
    const bell = [...right.querySelectorAll("button[aria-label]")].find((btn) =>
      /notification|bildiri|уведом|bell/i.test(btn.getAttribute("aria-label") || ""),
    );
    if (bell) bellAria = bell.getAttribute("aria-label");
    else {
      const any = right.querySelector("button[aria-label]");
      if (any && slotOf(any.parentElement || any) === "bell") {
        bellAria = any.getAttribute("aria-label");
      }
    }
  }

  const links = aside ? [...aside.querySelectorAll("nav a")] : [];
  const active =
    links.find((a) => {
      const c = cs(a);
      return c && c.color === "rgb(41, 128, 185)";
    }) || null;
  const sample = active || links[0] || null;
  const sampleStyle = cs(sample);
  const sampleBox = box(sample);

  const rawDialogs = [...document.querySelectorAll('[role="dialog"]')].filter((el) => {
    if (el.closest("[data-era-modal]")) return false;
    const style = cs(el);
    if (!style || style.position !== "fixed") return false;
    const zero = (v) => v === "0px" || v === "0";
    return zero(style.top) && zero(style.right) && zero(style.bottom) && zero(style.left);
  }).length;

  const keyLike = /^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9_]+)+$/;
  const namespaces = new Set([
    "common",
    "nav",
    "home",
    "meta",
    "header",
    "auth",
    "superAdmin",
    "notifications",
  ]);
  const rawKeys = [];
  const seen = new Set();
  const take = (value) => {
    const t = (value || "").trim();
    if (!keyLike.test(t)) return;
    if (!namespaces.has(t.split(".")[0])) return;
    if (seen.has(t)) return;
    seen.add(t);
    rawKeys.push(t);
  };
  document.body?.querySelectorAll("*").forEach((el) => {
    for (const attr of ["placeholder", "title", "aria-label", "alt"]) take(el.getAttribute(attr));
    el.childNodes.forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) take(node.textContent);
    });
  });

  return {
    url: location.pathname,
    header: headerBox,
    sidebar: asideBox,
    main: mainStyle
      ? { pad: pad(mainStyle), overflowY: mainStyle.overflowY }
      : null,
    h1: h1Style
      ? {
          count: document.querySelectorAll("h1").length,
          top: h1Box ? h1Box.y : null,
          fontSize: h1Style.fontSize,
          fontWeight: h1Style.fontWeight,
          color: h1Style.color,
          lineHeight: h1Style.lineHeight,
        }
      : { count: document.querySelectorAll("h1").length, top: null },
    body: bodyStyle
      ? {
          fontSize: bodyStyle.fontSize,
          fontFamily: bodyStyle.fontFamily,
          background: bodyStyle.backgroundColor,
          color: bodyStyle.color,
        }
      : null,
    documentScrolls: doc.scrollHeight > doc.clientHeight + 1,
    overflowX: doc.scrollWidth > doc.clientWidth + 1,
    headerOrder: order.join(">"),
    bellAria,
    link: sampleStyle
      ? {
          height: sampleBox ? sampleBox.h : null,
          fontSize: sampleStyle.fontSize,
          fontWeight: sampleStyle.fontWeight,
          color: sampleStyle.color,
          active: Boolean(active),
        }
      : null,
    linkCount: links.length,
    rawDialogs,
    rawKeys,
  };
}
