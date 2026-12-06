import { SHELL_CONTRACT, headerOrderExpected } from "./contract.mjs";

const POS_TOL = 1;
const LINK_TOL = 0.6;

function near(actual, expected, tol) {
  return typeof actual === "number" && Math.abs(actual - expected) <= tol;
}

function px(value) {
  if (typeof value !== "string") return null;
  const n = parseFloat(value);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : null;
}

function push(rows, assertionId, expected, actual, ok) {
  rows.push({ assertionId, expected, actual, ok });
}

/**
 * @param {object} raw measurement from measureShell
 * @param {{ viewport: number, route: string, locale: string, summaryHome: boolean, mobile?: boolean }} ctx
 */
export function contractRows(raw, ctx) {
  const rows = [];
  const c = SHELL_CONTRACT;
  const mobile = ctx.viewport < 1024;

  push(rows, "route.reached", ctx.route, raw.url, raw.url === ctx.route);

  if (ctx.summaryHome && ctx.route === "/") {
    push(rows, "home.summary", "/", raw.url, raw.url === "/");
  }

  if (mobile) {
    const bottom = raw.main?.pad?.bottom ?? null;
    push(
      rows,
      "main.pad.bottom",
      c.mainPaddingMobileBottomPx,
      bottom,
      near(bottom, c.mainPaddingMobileBottomPx, POS_TOL),
    );
    push(rows, "document.overflowX", false, raw.overflowX, raw.overflowX === false);
    return rows;
  }

  const headerH = raw.header?.h ?? null;
  push(rows, "header.height", c.headerHeightPx, headerH, near(headerH, c.headerHeightPx, POS_TOL));
  const headerX = raw.header?.x ?? null;
  push(
    rows,
    "header.x",
    c.sidebarExpandedPx,
    headerX,
    near(headerX, c.sidebarExpandedPx, POS_TOL),
  );
  const headerRight = raw.header?.right ?? null;
  push(
    rows,
    "header.right",
    ctx.viewport,
    headerRight,
    near(headerRight, ctx.viewport, POS_TOL + 1),
  );

  const sideW = raw.sidebar?.w ?? null;
  push(
    rows,
    "sidebar.width",
    c.sidebarExpandedPx,
    sideW,
    near(sideW, c.sidebarExpandedPx, POS_TOL),
  );

  const pad = raw.main?.pad;
  for (const edge of ["top", "right", "bottom", "left"]) {
    const actual = pad ? pad[edge] : null;
    push(
      rows,
      `main.pad.${edge}`,
      c.mainPaddingDesktop[edge],
      actual,
      near(actual, c.mainPaddingDesktop[edge], POS_TOL),
    );
  }

  const h1Count = raw.h1?.count ?? 0;
  push(rows, "h1.count", 1, h1Count, h1Count === 1);
  const h1Top = raw.h1?.top ?? null;
  push(rows, "h1.top", c.pageTitleTopPx, h1Top, near(h1Top, c.pageTitleTopPx, POS_TOL));
  const h1Size = px(raw.h1?.fontSize);
  push(rows, "h1.fontSize", c.pageTitleFontSizePx, h1Size, near(h1Size, c.pageTitleFontSizePx, 0.1));
  const h1Weight = raw.h1?.fontWeight ?? null;
  push(rows, "h1.fontWeight", c.pageTitleFontWeight, h1Weight, h1Weight === c.pageTitleFontWeight);
  push(
    rows,
    "h1.color",
    c.pageTitleColor,
    raw.h1?.color ?? null,
    raw.h1?.color === c.pageTitleColor,
  );
  const h1Lh = px(raw.h1?.lineHeight);
  push(
    rows,
    "h1.lineHeight",
    c.pageTitleLineHeightPx,
    h1Lh,
    near(h1Lh, c.pageTitleLineHeightPx, 0.1),
  );

  const bodySize = px(raw.body?.fontSize);
  push(rows, "body.fontSize", c.bodyFontSizePx, bodySize, near(bodySize, c.bodyFontSizePx, 0.1));
  const family = raw.body?.fontFamily ?? "";
  push(
    rows,
    "body.fontFamily",
    c.bodyFontFamilyPrefix,
    family,
    family.startsWith(c.bodyFontFamilyPrefix),
  );
  push(
    rows,
    "body.background",
    c.bodyBackground,
    raw.body?.background ?? null,
    raw.body?.background === c.bodyBackground,
  );
  push(
    rows,
    "body.color",
    c.bodyColor,
    raw.body?.color ?? null,
    raw.body?.color === c.bodyColor,
  );

  push(rows, "document.scrolls", false, raw.documentScrolls, raw.documentScrolls === false);
  const scrolls = raw.main ? /auto|scroll|overlay/.test(raw.main.overflowY) : false;
  push(rows, "main.scrolls", true, raw.main?.overflowY ?? null, scrolls);
  push(rows, "document.overflowX", false, raw.overflowX, raw.overflowX === false);

  push(
    rows,
    "header.order",
    headerOrderExpected(),
    raw.headerOrder || "",
    raw.headerOrder === headerOrderExpected(),
  );
  push(
    rows,
    "bell.aria",
    c.bellAriaAz,
    raw.bellAria,
    raw.bellAria === c.bellAriaAz,
  );

  push(rows, "sidebar.link.present", true, raw.linkCount > 0, raw.linkCount > 0);
  if (raw.link) {
    push(
      rows,
      "sidebar.link.height",
      c.sidebarLinkHeightPx,
      raw.link.height,
      near(raw.link.height, c.sidebarLinkHeightPx, LINK_TOL),
    );
    const linkSize = px(raw.link.fontSize);
    push(
      rows,
      "sidebar.link.fontSize",
      c.sidebarLinkFontSizePx,
      linkSize,
      near(linkSize, c.sidebarLinkFontSizePx, 0.1),
    );
    const expectedWeight = raw.link.active
      ? c.sidebarLinkWeightActive
      : c.sidebarLinkWeightInactive;
    push(
      rows,
      "sidebar.link.weight",
      expectedWeight,
      raw.link.fontWeight,
      raw.link.fontWeight === expectedWeight,
    );
    if (raw.link.active) {
      push(
        rows,
        "sidebar.link.activeColor",
        c.accentColor,
        raw.link.color,
        raw.link.color === c.accentColor,
      );
    }
  }

  push(rows, "overlay.rawDialog", 0, raw.rawDialogs, raw.rawDialogs === 0);
  push(rows, "i18n.rawKeys", "", (raw.rawKeys || []).join(","), (raw.rawKeys || []).length === 0);

  if (c.fullscreenKeepsHeader) {
    push(rows, "fullscreen.headerVisible", true, raw.rawDialogs === 0, raw.rawDialogs === 0);
  }

  return rows;
}
