#!/usr/bin/env node
/**
 * Lint Cursor rules under .cursor/rules/ (and report legacy nested .mdc during migration).
 *
 * Modes:
 *   default          — full lint (exit 1 on errors)
 *   --globs          — print root-relative vs package-relative match counts for every globs rule
 *   --root <path>    — override repo root (tests)
 *
 * Checks:
 * 1. frontmatter present; exactly one of alwaysApply / globs / description(agent-requested)
 * 2. alwaysApply 00-/01- combined <= 150 lines; every rule <= 120 (allowlist exceptions)
 * 3. each glob matches >=1 file (reports both dialects)
 * 4. relative markdown links resolve; backticked docs/scripts/tools paths exist; npm run scripts exist
 * 5. duplicate titles/descriptions
 * 6. always-on set contains required keywords
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const REQUIRED_ALWAYS_KEYWORDS = [
  "maxWorkers",
  "create-only",
  ".env",
  "raw key",
  "NOT RUN",
  "commit",
];

export function parseArgs(argv = process.argv.slice(2)) {
  const out = { globsOnly: false, root: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--globs") out.globsOnly = true;
    if (argv[i] === "--root" && argv[i + 1]) {
      out.root = path.resolve(argv[++i]);
    }
  }
  return out;
}

export function parseFrontmatter(raw) {
  if (!raw.startsWith("---")) return { ok: false, error: "missing frontmatter" };
  const end = raw.indexOf("\n---", 3);
  if (end === -1) return { ok: false, error: "unclosed frontmatter" };
  const fm = raw.slice(3, end).trim();
  const body = raw.slice(end + 4).replace(/^\r?\n/, "");
  /** @type {Record<string, unknown>} */
  const meta = {};
  let currentKey = null;
  let arrayMode = false;
  for (const line of fm.split(/\r?\n/)) {
    if (arrayMode && /^\s*-\s+/.test(line)) {
      const v = line.replace(/^\s*-\s+/, "").trim().replace(/^["']|["']$/g, "");
      if (!Array.isArray(meta[currentKey])) meta[currentKey] = [];
      meta[currentKey].push(v);
      continue;
    }
    arrayMode = false;
    const m = /^([A-Za-z0-9_]+):\s*(.*)$/.exec(line);
    if (!m) continue;
    currentKey = m[1];
    let val = m[2].trim();
    if (val === "" || val === "|" || val === ">") {
      arrayMode = true;
      meta[currentKey] = [];
      continue;
    }
    if (val.startsWith("[") && val.endsWith("]")) {
      meta[currentKey] = val
        .slice(1, -1)
        .split(",")
        .map((s) => s.trim().replace(/^["']|["']$/g, ""))
        .filter(Boolean);
      continue;
    }
    if (val === "true") meta[currentKey] = true;
    else if (val === "false") meta[currentKey] = false;
    else meta[currentKey] = val.replace(/^["']|["']$/g, "");
  }
  return { ok: true, meta, body, lineCount: raw.replace(/\r\n/g, "\n").split("\n").length };
}

export function ruleMode(meta) {
  const always = meta.alwaysApply === true;
  const hasGlobs =
    (Array.isArray(meta.globs) && meta.globs.length > 0) ||
    (typeof meta.globs === "string" && meta.globs.length > 0);
  const hasDesc = typeof meta.description === "string" && meta.description.trim().length > 0;
  const modes = [];
  if (always) modes.push("alwaysApply");
  if (hasGlobs && !always) modes.push("globs");
  if (!always && !hasGlobs && hasDesc) modes.push("agent-requested");
  return modes;
}

function walkFiles(dir, acc = [], skip = new Set(["node_modules", ".git", "dist", ".next", "build", "docker-data", "graphify-out", "coverage"])) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const e of entries) {
    if (skip.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(p, acc, skip);
    else acc.push(p);
  }
  return acc;
}

function globToRegExp(glob) {
  let g = String(glob).replace(/\\/g, "/");
  let out = "";
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === "*" && g[i + 1] === "*") {
      if (g[i + 2] === "/") {
        out += "(?:.*/)?";
        i += 2;
      } else {
        out += ".*";
        i += 1;
      }
    } else if (c === "*") out += "[^/]*";
    else if (c === "?") out += "[^/]";
    else if (".+^$()[]{}|".includes(c)) out += "\\" + c;
    else out += c;
  }
  return new RegExp("^" + out + "$");
}

export function matchGlobCounts(root, ruleDir, globs, fileIndex) {
  const rootRel = [];
  const pkgRel = [];
  for (const g of globs) {
    const reRoot = globToRegExp(g);
    const rootHits = fileIndex.filter((rel) => reRoot.test(rel)).length;
    rootRel.push({ glob: g, count: rootHits });

    // package-relative: prefix with path from repo root to the package that owns the rule
    // For nested rules: ruleDir is era-clinic/.cursor/rules -> package is era-clinic
    // For root satellites/: ruleDir is .cursor/rules/satellites -> treat as root-relative only
    let pkgPrefix = "";
    const norm = ruleDir.replace(/\\/g, "/");
    const nested = norm.match(/^(era-[^/]+|packages)\//);
    if (nested) {
      pkgPrefix = nested[1] === "packages" ? "packages/" : nested[1] + "/";
    }
    const joined = (pkgPrefix + g).replace(/\/+/g, "/");
    const rePkg = globToRegExp(joined);
    const pkgHits = fileIndex.filter((rel) => rePkg.test(rel)).length;
    pkgRel.push({ glob: g, count: pkgHits, resolved: joined });
  }
  return { rootRel, pkgRel };
}

function loadAllowlist(root) {
  const p = path.join(root, "config", "cursor-rules-allowlist.json");
  if (!fs.existsSync(p)) return { lineLimitExceptions: [] };
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return { lineLimitExceptions: [] };
  }
}

function loadPackageScripts(root) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  return new Set(Object.keys(pkg.scripts || {}));
}

function collectMdcFiles(root) {
  const primary = path.join(root, ".cursor", "rules");
  const files = [];
  if (fs.existsSync(primary)) {
    for (const f of walkFiles(primary)) {
      if (f.endsWith(".mdc")) files.push(f);
    }
  }
  return files;
}

/** Canon docs that must be linked from a glob-scoped "read before edit" rule. */
export function listRequiredCanonDocs(root) {
  const out = ["docs/ECOSYSTEM_LAWS.md", "docs/DOC_UPKEEP_MAP.md"];
  const mapsDir = path.join(root, "docs", "module-maps");
  if (fs.existsSync(mapsDir)) {
    for (const name of fs.readdirSync(mapsDir).sort()) {
      if (name.endsWith(".md")) out.push(`docs/module-maps/${name}`);
    }
  }
  return out.filter((rel) => fs.existsSync(path.join(root, rel)));
}

/**
 * True when a rule body line both mentions `docPath` in backticks and requires
 * reading it before editing (glob-scoped canon coverage).
 */
export function ruleRequiresReadBefore(body, docPath) {
  const tick = "`" + docPath + "`";
  for (const line of String(body).split(/\n/)) {
    if (!line.includes(tick)) continue;
    if (/before\s+edit/i.test(line)) return true;
    if (/^\s*[-*]\s*read\s+`/i.test(line)) return true;
  }
  return false;
}

/**
 * @param {string} root
 * @param {{ globsOnly?: boolean }} opts
 */
export function lintCursorRules(root, opts = {}) {
  const errors = [];
  const warnings = [];
  const allow = loadAllowlist(root);
  const allowLines = new Set(allow.lineLimitExceptions || []);
  const scripts = loadPackageScripts(root);
  const allRepoFiles = walkFiles(root).map((p) => path.relative(root, p).replace(/\\/g, "/"));
  const mdcFiles = collectMdcFiles(root);

  const titles = new Map();
  const descriptions = new Map();
  let alwaysCoreLines = 0;
  let alwaysBody = "";

  const globTable = [];
  /** @type {{ rel: string, body: string, globs: string[] }[]} */
  const globScopedBodies = [];

  for (const abs of mdcFiles) {
    const rel = path.relative(root, abs).replace(/\\/g, "/");
    const raw = fs.readFileSync(abs, "utf8");
    const parsed = parseFrontmatter(raw);
    if (!parsed.ok) {
      errors.push(`${rel}: ${parsed.error}`);
      continue;
    }
    const { meta, body, lineCount } = parsed;
    const modes = ruleMode(meta);
    if (modes.length === 0) {
      errors.push(`${rel}: no mode (need alwaysApply, globs, or description for agent-requested)`);
    } else if (modes.length > 1) {
      // alwaysApply + globs is ok if alwaysApply wins; treat as alwaysApply only
      if (!(modes.includes("alwaysApply") && modes.includes("globs") && modes.length === 2)) {
        errors.push(`${rel}: multiple modes ${modes.join(",")}; use exactly one`);
      }
    }

    const title = (body.match(/^#\s+(.+)$/m) || [])[1] || rel;
    if (titles.has(title)) errors.push(`${rel}: duplicate title "${title}" (also ${titles.get(title)})`);
    else titles.set(title, rel);
    if (typeof meta.description === "string") {
      const d = meta.description.trim();
      if (descriptions.has(d)) {
        errors.push(`${rel}: duplicate description (also ${descriptions.get(d)})`);
      } else descriptions.set(d, rel);
    }

    if (lineCount > 120 && !allowLines.has(rel)) {
      errors.push(`${rel}: ${lineCount} lines exceeds 120 (add to config/cursor-rules-allowlist.json if needed)`);
    }

    const base = path.basename(rel);
    if (meta.alwaysApply === true && /^(00-|01-)/.test(base)) {
      alwaysCoreLines += lineCount;
      alwaysBody += "\n" + body + "\n" + JSON.stringify(meta);
    }

    const globs = Array.isArray(meta.globs)
      ? meta.globs
      : typeof meta.globs === "string"
        ? meta.globs.split(",").map((s) => s.trim()).filter(Boolean)
        : [];

    if (globs.length && meta.alwaysApply !== true) {
      globScopedBodies.push({ rel, body, globs });
      const ruleDir = path.dirname(abs);
      const counts = matchGlobCounts(root, path.relative(root, ruleDir), globs, allRepoFiles);
      for (let i = 0; i < globs.length; i++) {
        const rootC = counts.rootRel[i].count;
        const pkgC = counts.pkgRel[i].count;
        globTable.push({
          file: rel,
          glob: globs[i],
          rootRelative: rootC,
          packageRelative: pkgC,
          packageResolved: counts.pkgRel[i].resolved,
        });
        if (rootC === 0 && pkgC === 0) {
          errors.push(`${rel}: glob "${globs[i]}" matches 0 files (root and package-relative)`);
        }
      }
    }

    // relative markdown links
    const linkRe = /\[([^\]]*)\]\(([^)]+)\)/g;
    let lm;
    while ((lm = linkRe.exec(body))) {
      const href = lm[2].split("#")[0].split("?")[0];
      if (!href || href.startsWith("http") || href.startsWith("mailto:") || href.startsWith("/")) continue;
      if (href.startsWith("#")) continue;
      const target = path.resolve(path.dirname(abs), href);
      if (!fs.existsSync(target)) {
        errors.push(`${rel}: broken link ${href}`);
      }
    }

    // backticked paths (skip placeholders with <...>)
    const tickRe = /`((?:docs|scripts|tools)\/[^`\s]+)`/g;
    let tm;
    while ((tm = tickRe.exec(body + "\n" + JSON.stringify(meta)))) {
      const p = tm[1].replace(/[.,;:)]$/, "");
      if (/[<>*]/.test(p)) continue;
      if (!fs.existsSync(path.join(root, p))) {
        errors.push(`${rel}: missing path ${p}`);
      }
    }

    // npm run mentions
    const npmRe = /npm run ([a-zA-Z0-9:_-]+)/g;
    let nm;
    const scan = body + "\n" + (typeof meta.description === "string" ? meta.description : "");
    while ((nm = npmRe.exec(scan))) {
      if (!scripts.has(nm[1])) {
        errors.push(`${rel}: npm run ${nm[1]} not in root package.json`);
      }
    }
  }

  if (alwaysCoreLines > 150) {
    errors.push(`alwaysApply 00-*/01-* combined ${alwaysCoreLines} lines exceeds 150`);
  }

  const alwaysLower = alwaysBody.toLowerCase();
  for (const kw of REQUIRED_ALWAYS_KEYWORDS) {
    if (!alwaysLower.includes(kw.toLowerCase())) {
      errors.push(`always-on core missing required keyword: ${kw}`);
    }
  }

  // Every canon module-map / laws / upkeep doc must be required by a glob-scoped rule.
  for (const doc of listRequiredCanonDocs(root)) {
    const cover = globScopedBodies.find((r) => ruleRequiresReadBefore(r.body, doc));
    if (!cover) {
      errors.push(
        `canon doc ${doc} has no glob-scoped rule that requires reading it before editing matched paths`
      );
    }
  }

  if (opts.globsOnly) {
    console.log("file\tglob\trootRelative\tpackageRelative\tpackageResolved");
    for (const row of globTable) {
      console.log(
        `${row.file}\t${row.glob}\t${row.rootRelative}\t${row.packageRelative}\t${row.packageResolved}`
      );
    }
    // dialect recommendation
    let rootWins = 0;
    let pkgWins = 0;
    let both = 0;
    let neither = 0;
    for (const row of globTable) {
      if (row.rootRelative > 0 && row.packageRelative > 0) both++;
      else if (row.rootRelative > 0) rootWins++;
      else if (row.packageRelative > 0) pkgWins++;
      else neither++;
    }
    console.error(
      `\n# dialect summary: rootOnly=${rootWins} pkgOnly=${pkgWins} both=${both} neither=${neither}`
    );
    if (rootWins >= pkgWins) {
      console.error("# recommendation: use root-relative globs from .cursor/rules/satellites/*.mdc");
    } else {
      console.error("# recommendation: package-relative globs work better for nested rules");
    }
    return { errors, warnings, globTable, exitCode: 0 };
  }

  for (const e of errors) console.error(e);
  for (const w of warnings) console.warn("WARN:", w);
  if (errors.length === 0) {
    console.log(`PASS lint-cursor-rules (${mdcFiles.length} rules, always-core lines=${alwaysCoreLines})`);
  } else {
    console.error(`FAIL lint-cursor-rules: ${errors.length} error(s)`);
  }
  return { errors, warnings, globTable, alwaysCoreLines, mdcCount: mdcFiles.length, exitCode: errors.length ? 1 : 0 };
}

function main() {
  const args = parseArgs();
  const root = args.root || path.resolve(__dirname, "..");
  const result = lintCursorRules(root, { globsOnly: args.globsOnly });
  process.exit(result.exitCode);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
