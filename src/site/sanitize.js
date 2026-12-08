/** Mismo filtro que usa la web (public/js/fw-content.js): quita scripts, eventos y enlaces peligrosos. */
const okUrl = (u) => /^(https?:\/\/|\/|#|[\w-]+\.html|mailto:|tel:|m\/|img\/|media\/)/i.test(String(u || '').trim());
const OK_TAGS = new Set("H1 H2 H3 H4 H5 H6 P A IMG VIDEO SOURCE UL OL LI TABLE THEAD TBODY TFOOT TR TH TD CAPTION DIV SPAN B STRONG I EM U S SMALL MARK BR HR FIGURE FIGCAPTION IFRAME SECTION ARTICLE ASIDE HEADER FOOTER BLOCKQUOTE CODE PRE DETAILS SUMMARY SUP SUB DL DT DD CENTER".split(" "));
const DROP_ALL = new Set("SCRIPT STYLE NOSCRIPT TEMPLATE OBJECT EMBED FORM INPUT TEXTAREA SELECT BUTTON LINK META BASE SVG MATH FRAME FRAMESET".split(" "));
const OK_ATTR = new Set("class style href src alt title width height target rel colspan rowspan loading controls autoplay muted loop playsinline poster allow allowfullscreen frameborder id open start type".split(" "));
const IFRAME_HOSTS = /^https:\/\/(www\.)?(youtube\.com|youtube-nocookie\.com|player\.vimeo\.com|google\.com\/maps|maps\.google\.com|docs\.google\.com\/(forms|presentation|document|spreadsheets)|calendar\.google\.com|forms\.gle|open\.spotify\.com|www\.instagram\.com|www\.tiktok\.com|www\.facebook\.com\/plugins|drive\.google\.com\/file)\//i;
const okCss = v => !/(url\s*\(|expression|javascript:|@import|behavior|-moz-binding|position\s*:\s*fixed)/i.test(v);
export function sanitizeHtml(html) {
  const doc = new DOMParser().parseFromString(`<div>${String(html || "")}</div>`, "text/html");
  const root = doc.body.firstChild;
  let removed = 0;
  (function walk(n) {
    for (const c of [...n.childNodes]) {
      if (c.nodeType === 8) { c.remove(); continue; }
      if (c.nodeType !== 1) continue;
      const t = c.tagName;
      if (DROP_ALL.has(t)) { c.remove(); removed++; continue; }
      if (!OK_TAGS.has(t)) { walk(c); c.replaceWith(...c.childNodes); removed++; continue; }
      for (const a of [...c.attributes]) {
        const k = a.name.toLowerCase(), v = a.value;
        let ok = OK_ATTR.has(k) || /^aria-[\w-]+$/.test(k) || /^data-[\w-]+$/.test(k) && !/^data-fw/.test(k);
        if (k === "href" || k === "src" || k === "poster") ok = okUrl(v) && !/^\s*javascript:/i.test(v);
        if (k === "style") ok = okCss(v);
        if (!ok) { c.removeAttribute(a.name); removed++; }
      }
      if (t === "IMG" && !c.getAttribute("src")) { c.remove(); continue; }
      if (t === "IFRAME") {
        if (!IFRAME_HOSTS.test(c.getAttribute("src") || "")) { c.remove(); removed++; continue; }
        c.setAttribute("sandbox", "allow-scripts allow-same-origin allow-popups allow-forms allow-presentation");
        c.setAttribute("loading", "lazy");
        if (!c.getAttribute("style")) c.setAttribute("style", "width:100%;border:0;border-radius:var(--r-card)");
      }
      if (t === "A" && /^https?:/i.test(c.getAttribute("href") || "")) { c.target = "_blank"; c.rel = "noopener"; }
      walk(c);
    }
  })(root);
  return { html: root.innerHTML, removed };
}
