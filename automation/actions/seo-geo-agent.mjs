#!/usr/bin/env node
// Active SEO & GEO Monitoring + Auto-Healing Agent for PasswordMonkey.
// Node 22 ESM, zero external dependencies.
//
// Usage:
//   node automation/actions/seo-geo-agent.mjs [--dry-run] [--local-only] [--no-fix]
//                                             [--no-indexnow] [--no-sitemap-submit]
//                                             [--inspect-limit=20] [--window-days=28]
//                                             [--allow-gsc-fallback]

import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash, createSign } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const HOST = "passwordmonkey.org";
const BASE_URL = `https://${HOST}`;
const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

const SITEMAP_INDEX_PATH = path.join(REPO, "sitemap_index.xml");
const SITEMAP_PATH = path.join(REPO, "sitemap.xml");
const NEWS_MANIFEST_PATH = path.join(REPO, "news", "news-manifest.json");
const NEWS_SITEMAP_PATH = path.join(REPO, "news", "sitemap.xml");
const LLMS_PATH = path.join(REPO, "llms.txt");
const SEO_JSON_PATH = path.join(REPO, "seo.json");
const ROBOTS_PATH = path.join(REPO, "robots.txt");
const STATE_PATH = path.join(REPO, "automation", "seo-geo-state.json");
const REPORT_PATH = path.join(REPO, "docs", "SEO_GEO_REPORT.md");

const SITEMAP_URLS = [
  `${BASE_URL}/sitemap_index.xml`,
  `${BASE_URL}/sitemap.xml`,
  `${BASE_URL}/news/sitemap.xml`
];

const CORE_PAGES = [
  { file: "index.html", url: `${BASE_URL}/`, changefreq: "weekly", priority: "1.0" },
  { file: "password-security-guide.html", url: `${BASE_URL}/password-security-guide`, changefreq: "monthly", priority: "0.9" },
  { file: "about.html", url: `${BASE_URL}/about`, changefreq: "monthly", priority: "0.8" },
  { file: "privacy.html", url: `${BASE_URL}/privacy`, changefreq: "monthly", priority: "0.7" },
  { file: "donate.html", url: `${BASE_URL}/donate`, changefreq: "monthly", priority: "0.6" },
  { file: "faq.html", url: `${BASE_URL}/faq`, changefreq: "monthly", priority: "0.8" },
  { file: "news/index.html", url: `${BASE_URL}/news/`, changefreq: "daily", priority: "0.8" }
];

const CORE_MD_FILES = [
  "about.md",
  "donate.md",
  "faq.md",
  "password-security-guide.md",
  "privacy.md",
  "webmcp-tools.md"
];

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const LOCAL_ONLY = args.includes("--local-only");
const AUTO_FIX = !DRY_RUN && !args.includes("--no-fix");
const ENABLE_INDEXNOW = !DRY_RUN && !LOCAL_ONLY && !args.includes("--no-indexnow");
const ENABLE_SITEMAP_SUBMIT = !DRY_RUN && !LOCAL_ONLY && !args.includes("--no-sitemap-submit");
const ALLOW_GSC_FALLBACK =
  args.includes("--allow-gsc-fallback") || process.env.SEO_AGENT_ALLOW_GSC_FALLBACK === "true";

function parseIntFlag(prefix, fallback) {
  const hit = args.find((a) => a.startsWith(prefix));
  if (!hit) return fallback;
  const val = Number(hit.slice(prefix.length));
  return Number.isFinite(val) && val >= 0 ? Math.floor(val) : fallback;
}

const INSPECT_LIMIT = parseIntFlag("--inspect-limit=", 20);
const WINDOW_DAYS = Math.max(7, parseIntFlag("--window-days=", 28));
const INDEXNOW_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const SITEMAP_RESUBMIT_MS = 7 * 24 * 60 * 60 * 1000;

function sha256(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function isoDate(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

function monthYear(d = new Date()) {
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

function b64url(str) {
  return Buffer.from(str, "utf8").toString("base64url");
}

function findIndexNowKey() {
  for (const name of readdirSync(REPO)) {
    const m = name.match(/^([0-9a-f]{32})\.txt$/i);
    if (!m) continue;
    const content = readFileSync(path.join(REPO, name), "utf8").trim();
    if (content.toLowerCase() === m[1].toLowerCase()) return m[1].toLowerCase();
  }
  return null;
}

function readState() {
  if (!existsSync(STATE_PATH)) {
    return {
      version: 1,
      lastRunAt: null,
      pageHashes: {},
      sitemapHashes: {},
      lastSitemapSubmitAt: {},
      indexNowCooldowns: {}
    };
  }
  try {
    const parsed = JSON.parse(readFileSync(STATE_PATH, "utf8"));
    return {
      version: 1,
      lastRunAt: parsed.lastRunAt || null,
      pageHashes: parsed.pageHashes || {},
      sitemapHashes: parsed.sitemapHashes || {},
      lastSitemapSubmitAt: parsed.lastSitemapSubmitAt || {},
      indexNowCooldowns: parsed.indexNowCooldowns || {}
    };
  } catch {
    return {
      version: 1,
      lastRunAt: null,
      pageHashes: {},
      sitemapHashes: {},
      lastSitemapSubmitAt: {},
      indexNowCooldowns: {}
    };
  }
}

function discoverSubdirPages(baseDirRel, urlPrefix, changefreq, priority) {
  const absDir = path.join(REPO, baseDirRel);
  if (!existsSync(absDir)) return [];
  const results = [];
  const rootIndex = path.join(absDir, "index.html");
  if (existsSync(rootIndex)) {
    results.push({
      file: `${baseDirRel}/index.html`,
      url: `${BASE_URL}/${urlPrefix}/`,
      changefreq,
      priority
    });
  }
  for (const entry of readdirSync(absDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const subIndex = path.join(absDir, entry.name, "index.html");
    if (existsSync(subIndex)) {
      results.push({
        file: `${baseDirRel}/${entry.name}/index.html`,
        url: `${BASE_URL}/${urlPrefix}/${entry.name}/`,
        changefreq,
        priority: baseDirRel === "guides" ? "0.7" : "0.6"
      });
    }
  }
  return results.sort((a, b) => a.url.localeCompare(b.url));
}

function extractTagContent(html, re) {
  const m = html.match(re);
  return m ? m[1].replace(/\s+/g, " ").trim() : "";
}

function extractMeta(html, attrName, attrVal) {
  const re1 = new RegExp(`<meta\\s+[^>]*${attrName}=["']${attrVal}["'][^>]*content=["']([^"']*)["'][^>]*>`, "i");
  const re2 = new RegExp(`<meta\\s+[^>]*content=["']([^"']*)["'][^>]*${attrName}=["']${attrVal}["'][^>]*>`, "i");
  const m = html.match(re1) || html.match(re2);
  return m ? m[1].replace(/\s+/g, " ").trim() : "";
}

function extractCanonical(html) {
  const re1 = /<link\s+[^>]*rel=["']canonical["'][^>]*href=["']([^"']*)["'][^>]*>/i;
  const re2 = /<link\s+[^>]*href=["']([^"']*)["'][^>]*rel=["']canonical["'][^>]*>/i;
  const m = html.match(re1) || html.match(re2);
  return m ? m[1].trim() : "";
}

function validateHtmlPageSeo(page) {
  const abs = path.join(REPO, page.file);
  if (!existsSync(abs)) {
    return { ...page, missingFile: true, issues: ["Source HTML missing on disk"], title: "", jsonLdCount: 0 };
  }
  const html = readFileSync(abs, "utf8");
  const title = extractTagContent(html, /<title>([\s\S]*?)<\/title>/i);
  const description = extractMeta(html, "name", "description");
  const canonical = extractCanonical(html);
  const ogUrl = extractMeta(html, "property", "og:url");
  const twitterCard = extractMeta(html, "name", "twitter:card");

  const issues = [];
  if (!title) issues.push("Missing <title>");
  else if (title.length > 70) issues.push(`<title> is long (${title.length} chars > 70)`);
  if (!description) issues.push("Missing meta description");
  else if (description.length < 50) issues.push(`Meta description is short (${description.length} chars < 50)`);
  else if (description.length > 165) issues.push(`Meta description is long (${description.length} chars > 165)`);
  if (!canonical) issues.push("Missing <link rel=\"canonical\">");
  else if (canonical !== page.url) issues.push(`Canonical mismatch (${canonical} != ${page.url})`);
  if (!ogUrl) issues.push("Missing og:url");
  if (!twitterCard) issues.push("Missing twitter:card");

  const blocks = [...html.matchAll(/<script\s+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  if (blocks.length === 0) {
    issues.push("Missing JSON-LD structured data");
  } else {
    blocks.forEach((b, idx) => {
      try {
        JSON.parse(b[1]);
      } catch (err) {
        issues.push(`Invalid JSON-LD block #${idx + 1}: ${err.message}`);
      }
    });
  }

  return {
    ...page,
    hash: sha256(html),
    title,
    description,
    canonical,
    jsonLdCount: blocks.length,
    issues
  };
}

function auditNewsJsonLd() {
  const newsDir = path.join(REPO, "news");
  if (!existsSync(newsDir)) return { total: 0, broken: [] };
  const files = readdirSync(newsDir).filter((f) => f.endsWith(".html") && f !== "index.html" && f !== "article-template.html");
  const broken = [];
  for (const f of files) {
    const html = readFileSync(path.join(newsDir, f), "utf8");
    const blocks = [...html.matchAll(/<script\s+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
    for (let i = 0; i < blocks.length; i++) {
      try {
        JSON.parse(blocks[i][1]);
      } catch (err) {
        broken.push({ file: `news/${f}`, block: i + 1, error: err.message });
      }
    }
  }
  return { total: files.length, broken };
}

function auditAndSyncSitemap(auditedPages, state) {
  const today = isoDate();
  const changedPages = [];
  const rawXml = existsSync(SITEMAP_PATH) ? readFileSync(SITEMAP_PATH, "utf8") : "";

  const existingLastmod = new Map();
  for (const m of rawXml.matchAll(/<url>[\s\S]*?<loc>([^<]+)<\/loc>[\s\S]*?<lastmod>([^<]+)<\/lastmod>[\s\S]*?<\/url>/gi)) {
    existingLastmod.set(m[1].trim(), m[2].trim());
  }

  const pageEntries = [];
  for (const page of auditedPages) {
    if (page.missingFile) continue;
    const prevHash = state.pageHashes[page.file];
    const hashChanged = prevHash !== page.hash;
    if (hashChanged) changedPages.push(page);
    const lastmod = hashChanged ? today : (existingLastmod.get(page.url) || today);
    pageEntries.push({ ...page, lastmod });
  }

  // Group into clear sections matching existing sitemap.xml structure
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"',
    '        xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9',
    '        http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd">'
  ];
  for (const entry of pageEntries) {
    lines.push(
      "    <url>",
      `        <loc>${entry.url}</loc>`,
      `        <lastmod>${entry.lastmod}</lastmod>`,
      `        <changefreq>${entry.changefreq}</changefreq>`,
      `        <priority>${entry.priority}</priority>`,
      "    </url>"
    );
  }
  lines.push("</urlset>", "");
  const nextXml = lines.join("\n");

  const normalizedPrev = rawXml.replace(/\r\n/g, "\n");
  const sitemapUpdated = normalizedPrev !== nextXml;
  if (sitemapUpdated && AUTO_FIX) {
    writeFileSync(SITEMAP_PATH, nextXml, "utf8");
  }

  return {
    sitemapUpdated,
    sitemapWrote: sitemapUpdated && AUTO_FIX,
    totalUrls: pageEntries.length,
    changedPages
  };
}

function cleanTitleForLlms(rawTitle) {
  return String(rawTitle || "")
    .replace(/\s*[-|]\s*Password\s*Monkey\s*$/i, "")
    .trim();
}

function auditAndSyncLlms(tools, guides) {
  const issues = [];
  if (!existsSync(LLMS_PATH)) {
    return { issues: ["llms.txt missing in repo root"], updated: false, wrote: false };
  }
  const original = readFileSync(LLMS_PATH, "utf8");
  let next = original.replace(/\r\n/g, "\n");

  if (!/WebMCP/i.test(next)) issues.push("llms.txt missing WebMCP documentation");
  if (!existsSync(SEO_JSON_PATH)) issues.push("seo.json missing in repo root");
  else {
    try { JSON.parse(readFileSync(SEO_JSON_PATH, "utf8")); }
    catch (err) { issues.push(`seo.json invalid JSON: ${err.message}`); }
  }
  if (!existsSync(ROBOTS_PATH)) issues.push("robots.txt missing in repo root");
  else {
    const robots = readFileSync(ROBOTS_PATH, "utf8");
    if (!/Sitemap:\s*https:\/\/passwordmonkey\.org\/sitemap_index\.xml/i.test(robots)) {
      issues.push("robots.txt does not reference sitemap_index.xml");
    }
  }
  for (const mdFile of CORE_MD_FILES) {
    if (!existsSync(path.join(REPO, mdFile))) {
      issues.push(`GEO Markdown companion missing: ${mdFile}`);
    }
  }

  // Update managed directory block cleanly
  const startMarker = "<!-- SEO-GEO-AGENT:START -->";
  const endMarker = "<!-- SEO-GEO-AGENT:END -->";
  const toolLines = tools.map((t) => `  - ${cleanTitleForLlms(t.title) || t.url}: ${t.url}`);
  const guideLines = guides
    .filter((g) => g.url !== `${BASE_URL}/guides/`)
    .map((g) => `  - ${cleanTitleForLlms(g.title) || g.url}: ${g.url}`);

  const managedBlock = [
    startMarker,
    "# Live Guides, Tools & Machine-Readable Feeds",
    "- Tools:",
    `  - Password Generator: ${BASE_URL}/`,
    ...toolLines,
    "- Guides:",
    ...guideLines,
    "- Machine-Readable Feeds:",
    `  - Sitemap Index: ${BASE_URL}/sitemap_index.xml`,
    `  - Core Sitemap: ${BASE_URL}/sitemap.xml`,
    `  - News Sitemap: ${BASE_URL}/news/sitemap.xml`,
    `  - News RSS Feed: ${BASE_URL}/news/rss.xml`,
    `  - News JSON Manifest: ${BASE_URL}/news/news-manifest.json`,
    endMarker
  ].join("\n");

  const startIdx = next.indexOf(startMarker);
  const endIdx = next.indexOf(endMarker);
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    next = next.slice(0, startIdx) + managedBlock + next.slice(endIdx + endMarker.length);
  } else {
    next = next.trimEnd() + "\n\n" + managedBlock + "\n";
  }

  // Keep Last Updated aligned when managed content changed or month changed
  next = next.replace(/^Last Updated:\s*.*$/m, `Last Updated: ${monthYear()}`);

  const updated = original.replace(/\r\n/g, "\n") !== next;
  if (updated && AUTO_FIX) {
    writeFileSync(LLMS_PATH, next, "utf8");
  }
  return { issues, updated, wrote: updated && AUTO_FIX };
}

function parseServiceAccount(rawSecret) {
  let sa;
  try {
    sa = JSON.parse(String(rawSecret || "").trim());
  } catch (err) {
    throw new Error("Invalid GSC_SA_JSON secret (not valid JSON: " + err.message + ")");
  }
  if (!sa || typeof sa !== "object" || !sa.client_email || !sa.private_key) {
    throw new Error("Invalid GSC_SA_JSON secret (missing client_email or private_key)");
  }
  return {
    ...sa,
    token_uri: sa.token_uri || "https://oauth2.googleapis.com/token",
    private_key: String(sa.private_key).replace(/\\n/g, "\n")
  };
}

async function gscAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const claims = {
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/webmasters",
    aud: sa.token_uri,
    exp: now + 3600,
    iat: now - 60
  };
  const signingInput = b64url(JSON.stringify(header)) + "." + b64url(JSON.stringify(claims));
  const signer = createSign("RSA-SHA256");
  signer.update(signingInput);
  const signature = signer.sign(sa.private_key).toString("base64url");
  const assertion = signingInput + "." + signature;
  const res = await fetch(sa.token_uri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`GSC token exchange failed HTTP ${res.status}: ${body.slice(0, 300)}`);
  return JSON.parse(body).access_token;
}

async function gscRequest(token, url, init = {}) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers || {})
    }
  });
  const body = await res.text();
  if (!res.ok) {
    const err = new Error(`GSC API HTTP ${res.status} ${url}: ${body.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  return body ? JSON.parse(body) : {};
}

async function resolveSiteUrl(token) {
  const envSite = (process.env.GSC_SITE_URL || "").trim();
  if (envSite) return envSite;
  const sites = await gscRequest(token, "https://searchconsole.googleapis.com/webmasters/v3/sites");
  const matches = (sites.siteEntry || []).filter((s) => (s.siteUrl || "").includes(HOST));
  const preferred = matches.find((s) => s.siteUrl.startsWith("sc-domain:")) || matches[0];
  if (!preferred) {
    throw new Error(`No Search Console property containing ${HOST} is accessible to this service account.`);
  }
  return preferred.siteUrl;
}

async function fetchSearchAnalytics(token, siteUrl) {
  const endCurr = new Date(Date.now() - 2 * 86400000);
  const startCurr = new Date(endCurr.getTime() - (WINDOW_DAYS - 1) * 86400000);
  const endPrev = new Date(startCurr.getTime() - 86400000);
  const startPrev = new Date(endPrev.getTime() - (WINDOW_DAYS - 1) * 86400000);

  const queryApi = (startDate, endDate, dimensions, rowLimit = 1000) =>
    gscRequest(
      token,
      `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
      {
        method: "POST",
        body: JSON.stringify({
          startDate: isoDate(startDate),
          endDate: isoDate(endDate),
          dimensions,
          rowLimit,
          dataState: "final"
        })
      }
    );

  const [currPagesRes, prevPagesRes, currQueryPageRes] = await Promise.all([
    queryApi(startCurr, endCurr, ["page"], 2500),
    queryApi(startPrev, endPrev, ["page"], 2500),
    queryApi(startCurr, endCurr, ["query", "page"], 2500)
  ]);

  const currPages = new Map();
  for (const r of currPagesRes.rows || []) {
    currPages.set(r.keys[0], {
      url: r.keys[0],
      clicks: r.clicks || 0,
      impressions: r.impressions || 0,
      ctr: r.ctr || 0,
      position: r.position || 0
    });
  }

  const prevPages = new Map();
  for (const r of prevPagesRes.rows || []) {
    prevPages.set(r.keys[0], {
      clicks: r.clicks || 0,
      impressions: r.impressions || 0,
      ctr: r.ctr || 0,
      position: r.position || 0
    });
  }

  const pageTopQueries = new Map();
  const queryToPages = new Map();
  const strikingDistance = [];

  for (const r of currQueryPageRes.rows || []) {
    const query = r.keys[0];
    const page = r.keys[1];
    const row = {
      query,
      page,
      clicks: r.clicks || 0,
      impressions: r.impressions || 0,
      ctr: r.ctr || 0,
      position: r.position || 0
    };

    if (!pageTopQueries.has(page)) pageTopQueries.set(page, []);
    pageTopQueries.get(page).push(row);

    if (!queryToPages.has(query)) queryToPages.set(query, []);
    queryToPages.get(query).push(row);

    if (row.position >= 4 && row.position <= 20 && row.impressions >= 20) {
      strikingDistance.push(row);
    }
  }

  for (const list of pageTopQueries.values()) {
    list.sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks);
  }

  const lowCtrPages = [];
  const trafficDrops = [];
  let totalClicks = 0;
  let totalImpressions = 0;
  let prevTotalClicks = 0;
  let prevTotalImpressions = 0;

  for (const p of currPages.values()) {
    totalClicks += p.clicks;
    totalImpressions += p.impressions;
    if (p.impressions >= 30 && p.ctr < 0.03 && p.position <= 20) {
      lowCtrPages.push({
        ...p,
        topQueries: (pageTopQueries.get(p.url) || []).slice(0, 3)
      });
    }
  }

  for (const [url, prev] of prevPages.entries()) {
    prevTotalClicks += prev.clicks;
    prevTotalImpressions += prev.impressions;
    const curr = currPages.get(url) || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
    if (prev.clicks >= 10 && curr.clicks <= prev.clicks * 0.7) {
      trafficDrops.push({
        url,
        prevClicks: prev.clicks,
        currClicks: curr.clicks,
        prevImpressions: prev.impressions,
        currImpressions: curr.impressions
      });
    } else if (prev.impressions >= 100 && curr.impressions <= prev.impressions * 0.65) {
      trafficDrops.push({
        url,
        prevClicks: prev.clicks,
        currClicks: curr.clicks,
        prevImpressions: prev.impressions,
        currImpressions: curr.impressions
      });
    }
  }

  const cannibalization = [];
  for (const [query, entries] of queryToPages.entries()) {
    if (entries.length < 2) continue;
    const totalImp = entries.reduce((sum, e) => sum + e.impressions, 0);
    if (totalImp < 25) continue;
    const sorted = [...entries].sort((a, b) => b.impressions - a.impressions);
    if (sorted[1].impressions >= totalImp * 0.2) {
      cannibalization.push({ query, totalImpressions: totalImp, pages: sorted.slice(0, 3) });
    }
  }

  lowCtrPages.sort((a, b) => b.impressions - a.impressions);
  strikingDistance.sort((a, b) => b.impressions - a.impressions);
  trafficDrops.sort((a, b) => (b.prevClicks - b.currClicks) || (b.prevImpressions - b.currImpressions));
  cannibalization.sort((a, b) => b.totalImpressions - a.totalImpressions);

  return {
    period: {
      current: `${isoDate(startCurr)} .. ${isoDate(endCurr)}`,
      previous: `${isoDate(startPrev)} .. ${isoDate(endPrev)}`
    },
    totals: { totalClicks, totalImpressions, prevTotalClicks, prevTotalImpressions },
    topPages: [...currPages.values()].sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions).slice(0, 15),
    lowCtrPages: lowCtrPages.slice(0, 10),
    strikingDistance: strikingDistance.slice(0, 15),
    trafficDrops: trafficDrops.slice(0, 10),
    cannibalization: cannibalization.slice(0, 10)
  };
}

async function syncSitemapsWithGsc(token, siteUrl, sitemapChanged, state) {
  const listed = await gscRequest(
    token,
    `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/sitemaps`
  );
  const existingMap = new Map((listed.sitemap || []).map((s) => [s.path, s]));
  const now = Date.now();
  const results = [];

  for (const feedUrl of SITEMAP_URLS) {
    const info = existingMap.get(feedUrl);
    const localFile =
      feedUrl.endsWith("/sitemap_index.xml") ? SITEMAP_INDEX_PATH
        : feedUrl.endsWith("/news/sitemap.xml") ? NEWS_SITEMAP_PATH
          : SITEMAP_PATH;
    const currentHash = existsSync(localFile) ? sha256(readFileSync(localFile, "utf8")) : "";
    const hashChanged = currentHash && state.sitemapHashes[feedUrl] !== currentHash;
    const lastSubMs = Math.max(
      info && info.lastSubmitted ? Date.parse(info.lastSubmitted) || 0 : 0,
      state.lastSitemapSubmitAt[feedUrl] ? Date.parse(state.lastSitemapSubmitAt[feedUrl]) || 0 : 0
    );
    const stale = !lastSubMs || now - lastSubMs > SITEMAP_RESUBMIT_MS;
    const hasErrors = info && Number(info.errors || 0) > 0;

    let action = "ok";
    let submitError = null;
    if (ENABLE_SITEMAP_SUBMIT && (!info || sitemapChanged || hashChanged || stale || hasErrors)) {
      try {
        await gscRequest(
          token,
          `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/sitemaps/${encodeURIComponent(feedUrl)}`,
          { method: "PUT" }
        );
        action = "submitted";
        state.lastSitemapSubmitAt[feedUrl] = new Date(now).toISOString();
        if (currentHash) state.sitemapHashes[feedUrl] = currentHash;
      } catch (err) {
        action = err.status === 403 ? "forbidden-needs-full-access" : "submit-failed";
        submitError = err.message;
      }
    } else if (!info) {
      action = "not-submitted";
    }

    results.push({
      path: feedUrl,
      action,
      errors: info ? Number(info.errors || 0) : 0,
      warnings: info ? Number(info.warnings || 0) : 0,
      lastSubmitted: info ? info.lastSubmitted || null : null,
      lastDownloaded: info ? info.lastDownloaded || null : null,
      submitError
    });
  }
  return results;
}

async function inspectPriorityUrls(token, siteUrl, pages, analytics) {
  if (INSPECT_LIMIT === 0) return { inspected: [], permissionWarning: null };

  const queue = [];
  const seenUrls = new Set();
  const addUrl = (u) => {
    if (!u || seenUrls.has(u)) return;
    seenUrls.add(u);
    queue.push(u);
  };

  for (const p of pages) addUrl(p.url);
  if (analytics && analytics.trafficDrops) {
    for (const d of analytics.trafficDrops) addUrl(d.url);
  }
  if (existsSync(NEWS_MANIFEST_PATH)) {
    try {
      const manifest = JSON.parse(readFileSync(NEWS_MANIFEST_PATH, "utf8"));
      const recent = [...(manifest.articles || [])]
        .sort((a, b) => String(b.published || "").localeCompare(String(a.published || "")))
        .slice(0, 5);
      for (const art of recent) {
        if (art.file) addUrl(`${BASE_URL}/news/${art.file.replace(/\.html$/i, "")}`);
      }
    } catch {
      // Ignore manifest parse error here; handled in audit
    }
  }

  const targets = queue.slice(0, INSPECT_LIMIT);
  const inspected = [];
  let permissionWarning = null;

  for (const inspectionUrl of targets) {
    try {
      const res = await gscRequest(
        token,
        "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect",
        {
          method: "POST",
          body: JSON.stringify({ inspectionUrl, siteUrl, languageCode: "en-US" })
        }
      );
      const r = res.inspectionResult || {};
      const idx = r.indexStatusResult || {};
      const rich = r.richResultsResult || {};
      inspected.push({
        url: inspectionUrl,
        verdict: idx.verdict || "UNKNOWN",
        coverageState: idx.coverageState || "UNKNOWN",
        indexingState: idx.indexingState || "UNKNOWN",
        robotsTxtState: idx.robotsTxtState || "UNKNOWN",
        pageFetchState: idx.pageFetchState || "UNKNOWN",
        googleCanonical: idx.googleCanonical || "",
        userCanonical: idx.userCanonical || "",
        lastCrawlTime: idx.lastCrawlTime || null,
        richVerdict: rich.verdict || "NONE"
      });
    } catch (err) {
      if (err.status === 403) {
        permissionWarning =
          "URL Inspection returned HTTP 403 — ensure the GSC Service Account has Full property permission on " + siteUrl;
        break;
      }
      inspected.push({
        url: inspectionUrl,
        verdict: "ERROR",
        coverageState: err.message.slice(0, 120),
        indexingState: "ERROR",
        robotsTxtState: "UNKNOWN",
        pageFetchState: "UNKNOWN",
        googleCanonical: "",
        userCanonical: "",
        lastCrawlTime: null,
        richVerdict: "NONE"
      });
    }
  }
  return { inspected, permissionWarning };
}

async function pingIndexNow(key, urls) {
  if (!key || !urls.length) return { status: 0, submitted: 0, body: "No URLs or IndexNow key" };
  const chunks = [];
  for (let i = 0; i < urls.length; i += 10000) chunks.push(urls.slice(i, i + 10000));
  let lastStatus = 200;
  let lastBody = "";
  for (const urlList of chunks) {
    const res = await fetch(INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: HOST,
        key,
        keyLocation: `${BASE_URL}/${key}.txt`,
        urlList
      })
    });
    lastStatus = res.status;
    lastBody = (await res.text()).slice(0, 200);
    if (res.status !== 200 && res.status !== 202) break;
  }
  return { status: lastStatus, submitted: urls.length, body: lastBody };
}

function buildMarkdownReport(ctx) {
  const lines = [
    "# PasswordMonkey SEO & GEO Agent Report",
    "",
    `- **Generated:** ${ctx.generatedAt}`,
    `- **Mode:** ${ctx.modeLabel}`,
    `- **GSC Status:** ${ctx.gscStatus}`,
    "",
    "## Active Actions Taken",
    `- **Core/Guide/Tool pages audited:** ${ctx.auditedPages.length}`,
    `- **News JSON-LD blocks audited:** ${ctx.newsAudit.total} (${ctx.newsAudit.broken.length} broken)`,
    `- **Content changes detected since last run:** ${ctx.sitemapSync.changedPages.length}`,
    `- **sitemap.xml updated:** ${ctx.sitemapSync.sitemapWrote ? "Yes" : ctx.sitemapSync.sitemapUpdated ? "Pending (--dry-run/--no-fix)" : "Already up to date"}`,
    `- **llms.txt synced:** ${ctx.llmsSync.wrote ? "Yes" : ctx.llmsSync.updated ? "Pending (--dry-run/--no-fix)" : "Already up to date"}`,
    `- **IndexNow live URLs pinged:** ${ctx.indexNowResult ? `${ctx.indexNowResult.submitted} (HTTP ${ctx.indexNowResult.status})` : "0"}`,
    ""
  ];

  if (ctx.sitemaps.length) {
    lines.push("## GSC Sitemap Sync", "", "| Sitemap | Action | Errors | Warnings | Last Submitted |", "|---|---|---|---|---|");
    for (const s of ctx.sitemaps) {
      lines.push(`| ${s.path} | ${s.action} | ${s.errors} | ${s.warnings} | ${s.lastSubmitted || "-"} |`);
    }
    lines.push("");
  }

  if (ctx.analytics) {
    const { period, totals, topPages, lowCtrPages, strikingDistance, trafficDrops, cannibalization } = ctx.analytics;
    lines.push(
      "## GSC Search Performance",
      `- **Current window:** ${period.current} — **${totals.totalClicks} clicks**, **${totals.totalImpressions} impressions**`,
      `- **Previous window:** ${period.previous} — **${totals.prevTotalClicks} clicks**, **${totals.prevTotalImpressions} impressions**`,
      ""
    );

    if (lowCtrPages.length) {
      lines.push("### High-Impression / Low-CTR Title & Meta Rewrite Targets", "");
      for (const p of lowCtrPages) {
        const qList = p.topQueries.map((q) => `\`${q.query}\` (${q.impressions} imp, pos ${q.position.toFixed(1)})`).join(", ");
        lines.push(`- **${p.url}** — ${p.impressions} imp, ${(p.ctr * 100).toFixed(2)}% CTR, avg pos ${p.position.toFixed(1)}${qList ? ` | Top queries: ${qList}` : ""}`);
      }
      lines.push("");
    }

    if (strikingDistance.length) {
      lines.push("### Striking-Distance Queries (Positions 4-20 -> Top-3 / GEO FAQ Targets)", "");
      for (const q of strikingDistance) {
        lines.push(`- \`${q.query}\` -> ${q.page} (pos **${q.position.toFixed(1)}**, ${q.impressions} imp, ${q.clicks} clicks)`);
      }
      lines.push("");
    }

    if (trafficDrops.length) {
      lines.push("### Traffic Regressions (>=30% Drop vs Prior Window)", "");
      for (const d of trafficDrops) {
        lines.push(`- **${d.url}**: clicks ${d.prevClicks} -> ${d.currClicks}, impressions ${d.prevImpressions} -> ${d.currImpressions}`);
      }
      lines.push("");
    }

    if (cannibalization.length) {
      lines.push("### Potential Keyword Cannibalization", "");
      for (const c of cannibalization) {
        const urls = c.pages.map((p) => `${p.page} (${p.impressions} imp)`).join(" vs ");
        lines.push(`- \`${c.query}\` (${c.totalImpressions} imp): ${urls}`);
      }
      lines.push("");
    }

    if (topPages.length) {
      lines.push("### Top Pages (Current Window)", "", "| URL | Clicks | Impressions | CTR | Avg Pos |", "|---|---:|---:|---:|---:|");
      for (const p of topPages) {
        lines.push(`| ${p.url} | ${p.clicks} | ${p.impressions} | ${(p.ctr * 100).toFixed(2)}% | ${p.position.toFixed(1)} |`);
      }
      lines.push("");
    }
  }

  if (ctx.inspection.permissionWarning) {
    lines.push("## GSC URL Inspection", "", `> **Permission note:** ${ctx.inspection.permissionWarning}`, "");
  } else if (ctx.inspection.inspected.length) {
    const flagged = ctx.inspection.inspected.filter(
      (i) => i.verdict !== "PASS" || (i.googleCanonical && i.userCanonical && i.googleCanonical !== i.userCanonical)
    );
    lines.push(
      "## GSC URL Inspection",
      `- Inspected **${ctx.inspection.inspected.length}** priority URLs (${flagged.length} needing attention).`,
      ""
    );
    if (flagged.length) {
      lines.push("| URL | Verdict | Coverage | Google Canonical | User Canonical |", "|---|---|---|---|---|");
      for (const item of flagged) {
        lines.push(`| ${item.url} | ${item.verdict} | ${item.coverageState} | ${item.googleCanonical || "-"} | ${item.userCanonical || "-"} |`);
      }
      lines.push("");
    }
  }

  const pageIssues = ctx.auditedPages.filter((p) => p.issues.length > 0);
  lines.push("## Site-Wide SEO & GEO Audit", "");
  if (!pageIssues.length && !ctx.llmsSync.issues.length && !ctx.newsAudit.broken.length) {
    lines.push("- **All audited core pages, tools, guides, GEO files, and news JSON-LD blocks passed.**", "");
  } else {
    for (const p of pageIssues) {
      lines.push(`- **${p.file}**: ${p.issues.join("; ")}`);
    }
    for (const li of ctx.llmsSync.issues) {
      lines.push(`- **GEO / Config**: ${li}`);
    }
    for (const nb of ctx.newsAudit.broken.slice(0, 15)) {
      lines.push(`- **${nb.file}** (JSON-LD #${nb.block}): ${nb.error}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

function writeGithubOutputs(reportMd, actionableCount) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) {
    try {
      appendFileSync(summaryPath, reportMd + "\n", "utf8");
    } catch {
      // Non-fatal
    }
  }
  const outputPath = process.env.GITHUB_OUTPUT;
  if (outputPath) {
    try {
      appendFileSync(outputPath, `actionable_count=${actionableCount}\n`, "utf8");
    } catch {
      // Non-fatal
    }
  }
}

async function main() {
  const nowISO = new Date().toISOString();
  const state = readState();

  const tools = discoverSubdirPages("tools", "tools", "monthly", "0.6");
  const guides = discoverSubdirPages("guides", "guides", "monthly", "0.7");
  const allPages = [...CORE_PAGES, ...guides, ...tools];

  const auditedPages = allPages.map(validateHtmlPageSeo);
  const newsAudit = auditNewsJsonLd();
  const sitemapSync = auditAndSyncSitemap(auditedPages, state);
  const llmsSync = auditAndSyncLlms(
    auditedPages.filter((p) => p.file.startsWith("tools/")),
    auditedPages.filter((p) => p.file.startsWith("guides/"))
  );

  let gscStatus = LOCAL_ONLY ? "Skipped (--local-only)" : "Skipped (GSC_SA_JSON not set)";
  let gscError = null;
  let analytics = null;
  let sitemaps = [];
  let inspection = { inspected: [], permissionWarning: null };

  if (!LOCAL_ONLY && process.env.GSC_SA_JSON) {
    try {
      const sa = parseServiceAccount(process.env.GSC_SA_JSON);
      const token = await gscAccessToken(sa);
      const siteUrl = await resolveSiteUrl(token);
      analytics = await fetchSearchAnalytics(token, siteUrl);
      sitemaps = await syncSitemapsWithGsc(
        token,
        siteUrl,
        sitemapSync.sitemapWrote || sitemapSync.sitemapUpdated,
        state
      );
      inspection = await inspectPriorityUrls(token, siteUrl, auditedPages, analytics);
      gscStatus = `OK (${siteUrl})`;
    } catch (err) {
      gscError = err && err.message ? err.message : String(err);
      gscStatus = `FAILED: ${gscError}`;
      console.error("::error title=SEO & GEO Agent GSC Detection Failed::" + gscError);
      console.error("GSC error:", gscError);
    }
  }

  // Collect live canonical URLs eligible for IndexNow submission (respecting cooldown)
  const nowMs = Date.now();
  const candidateLiveUrls = new Set();
  for (const p of sitemapSync.changedPages) candidateLiveUrls.add(p.url);
  for (const item of inspection.inspected) {
    if (item.verdict !== "PASS") candidateLiveUrls.add(item.url);
  }
  if (existsSync(NEWS_MANIFEST_PATH)) {
    try {
      const manifest = JSON.parse(readFileSync(NEWS_MANIFEST_PATH, "utf8"));
      const recent = [...(manifest.articles || [])]
        .sort((a, b) => String(b.published || "").localeCompare(String(a.published || "")))
        .slice(0, 5);
      for (const art of recent) {
        if (art.file) candidateLiveUrls.add(`${BASE_URL}/news/${art.file.replace(/\.html$/i, "")}`);
      }
    } catch {
      // Non-fatal
    }
  }

  const indexNowQueue = [...candidateLiveUrls].filter((url) => {
    const prev = state.indexNowCooldowns[url];
    const prevMs = prev ? Date.parse(prev) || 0 : 0;
    return !prevMs || nowMs - prevMs >= INDEXNOW_COOLDOWN_MS;
  });

  let indexNowResult = null;
  const indexNowKey = findIndexNowKey();
  if (ENABLE_INDEXNOW && indexNowQueue.length && indexNowKey) {
    try {
      indexNowResult = await pingIndexNow(indexNowKey, indexNowQueue);
      if (indexNowResult.status === 200 || indexNowResult.status === 202) {
        for (const u of indexNowQueue) state.indexNowCooldowns[u] = nowISO;
      }
    } catch (err) {
      indexNowResult = { status: 0, submitted: 0, body: err.message };
    }
  }

  const modeLabel = [
    DRY_RUN ? "dry-run" : "active",
    LOCAL_ONLY ? "local-only" : "gsc+local",
    AUTO_FIX ? "auto-fix" : "no-fix"
  ].join(", ");

  const reportMd = buildMarkdownReport({
    generatedAt: nowISO,
    modeLabel,
    gscStatus,
    auditedPages,
    newsAudit,
    sitemapSync,
    llmsSync,
    sitemaps,
    analytics,
    inspection,
    indexNowResult
  });

  if (!DRY_RUN) {
    mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
    writeFileSync(REPORT_PATH, reportMd + "\n", "utf8");

    if (AUTO_FIX) {
      for (const p of auditedPages) {
        if (!p.missingFile && p.hash) state.pageHashes[p.file] = p.hash;
      }
    }
    state.lastRunAt = nowISO;
    mkdirSync(path.dirname(STATE_PATH), { recursive: true });
    writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + "\n", "utf8");
  }

  const actionableCount =
    auditedPages.reduce((sum, p) => sum + p.issues.length, 0) +
    llmsSync.issues.length +
    newsAudit.broken.length +
    (analytics ? analytics.lowCtrPages.length + analytics.trafficDrops.length + analytics.cannibalization.length : 0) +
    inspection.inspected.filter((i) => i.verdict !== "PASS").length;

  console.log(reportMd);
  writeGithubOutputs(reportMd, actionableCount);

  if (gscError && !ALLOW_GSC_FALLBACK) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("FATAL:", err && err.stack ? err.stack : err);
  process.exit(1);
});
