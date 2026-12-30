const allowedTags = new Set(["p","br","h1","h2","h3","h4","h5","h6","strong","b","em","i","u","ul","ol","li","blockquote","pre","code","a","hr","img"]);
const allowedSvgTags = new Set(["svg","g","path","rect","circle","ellipse","line","polyline","polygon","text","tspan","title","desc","defs","marker","lineargradient","radialgradient","stop","clippath"]);
const allowedSvgAttrs = new Set(["xmlns","viewbox","width","height","role","aria-label","preserveaspectratio","fill","fill-rule","stroke","stroke-width","stroke-linecap","stroke-linejoin","stroke-dasharray","stroke-dashoffset","opacity","x","y","x1","y1","x2","y2","cx","cy","r","rx","ry","d","points","transform","offset","stop-color","stop-opacity","id","marker-end","marker-start","marker-mid","refx","refy","markerwidth","markerheight","orient","text-anchor","font-size","font-weight","dominant-baseline","letter-spacing"]);
function safeSvgAttribute(name: string, value: string) {
  const attr = name.toLowerCase();
  if (!allowedSvgAttrs.has(attr) || /^on/i.test(attr)) return "";
  const v = value.trim();
  if (!v || /[\u0000-\u001f<>]/.test(v)) return "";
  if (["fill","stroke","stop-color"].includes(attr)) {
    if (!/^(none|currentColor|#[0-9a-f]{3,8}|[a-z]{1,24}|url\(#[a-z][\w:.-]*\))$/i.test(v)) return "";
  } else if (["width","height","stroke-width","opacity","stroke-dashoffset","x","y","x1","y1","x2","y2","cx","cy","r","rx","ry","offset","stop-opacity","refx","refy","markerwidth","markerheight"].includes(attr)) {
    if (!/^-?(?:\d+\.?\d*|\.\d+)(?:%|px)?$/i.test(v)) return "";
  } else if (attr === "d" || attr === "points" || attr === "transform" || attr === "stroke-dasharray") {
    if (!/^[\d\s.,%+\-a-z()]*$/i.test(v)) return "";
  } else if (["font-size","letter-spacing"].includes(attr)) {
    if (!/^-?(?:\d+\.?\d*|\.\d+)(?:px|em|rem|%)?$/i.test(v)) return "";
  } else if (attr === "font-weight") {
    if (!/^(normal|bold|[1-9]00)$/i.test(v)) return "";
  } else if (attr === "text-anchor") {
    if (!/^(start|middle|end)$/i.test(v)) return "";
  } else if (attr === "dominant-baseline") {
    if (!/^(auto|middle|central|hanging|text-before-edge|text-after-edge)$/i.test(v)) return "";
  } else if (attr === "viewbox") {
    if (!/^[\d\s.,+\-]+$/.test(v)) return "";
  } else if (attr === "xmlns" && v !== "http://www.w3.org/2000/svg") return "";
  else if (attr === "id" && !/^[a-z][\w:.-]*$/i.test(v)) return "";
  else if (attr === "orient" && !/^(auto|auto-start-reverse|-?\d+(?:\.\d+)?deg)$/i.test(v)) return "";
  return ` ${attr === "viewbox" ? "viewBox" : name}="${escapeHtml(v)}"`;
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function safeHref(value: string) {
  const href = value.trim();
  return /^(https?:\/\/|mailto:|\/(?!\/)|#)/i.test(href) && !/[\u0000-\u001f\\]/.test(href) ? href : "";
}

function sanitizeHtml(value: string) {
  return value
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\s*(script|style|iframe|object|embed|math)\b[\s\S]*?<\/\s*\1\s*>/gi, "")
    .replace(/<\/?([a-z][a-z0-9]*)([^>]*)>/gi, (match, rawTag: string, attrs: string) => {
      const tag = rawTag.toLowerCase();
      const closing = /^<\s*\//.test(match);
      if (tag === "div") return closing ? "</p>" : "<p>";
      if (tag === "span") return "";
      if (allowedSvgTags.has(tag)) {
        if (closing) return `</${tag}>`;
        const safeAttrs = Array.from(attrs.matchAll(/([a-zA-Z_:][\w:.-]*)\s*=\s*(["'])(.*?)\2/g))
          .map((attribute) => safeSvgAttribute(attribute[1], attribute[3]))
          .filter(Boolean)
          .join("");
        const selfClosing = /\/\s*>$/.test(match);
        return `<${tag}${safeAttrs}${selfClosing ? " />" : ">"}`;
      }
      if (!allowedTags.has(tag)) return "";
      if (closing) return ["br","hr"].includes(tag) ? "" : `</${tag}>`;
      if (tag === "img") {
        const srcMatch = attrs.match(/src\s*=\s*(["'])(.*?)\1/i);
        const altMatch = attrs.match(/alt\s*=\s*(["'])(.*?)\1/i);
        const src = srcMatch?.[2]?.trim() || "";
        const safeSrc = /^(https?:\/\/|\/|\.\.?\/)[^\s"'<>]+$/i.test(src) && !/[\u0000-\u001f\\]/.test(src) ? src : "";
        if (!safeSrc) return "";
        return `<img src="${escapeHtml(safeSrc)}" alt="${escapeHtml(altMatch?.[2] || "")}" loading="lazy" decoding="async" />`;
      }
      if (tag === "a") {
        const hrefMatch = attrs.match(/href\s*=\s*(["'])(.*?)\1/i);
        const href = hrefMatch ? safeHref(hrefMatch[2]) : "";
        return href ? `<a href="${escapeHtml(href)}"${/^https?:\/\//i.test(href) ? ' target="_blank"' : ""} rel="noopener noreferrer">` : "<a>";
      }
      return `<${tag}>`;
    });
}

function inlineMarkdown(value: string) {
  let text = escapeHtml(value);
  const code: string[] = [];
  text = text.replace(/&lt;br\s*\/?&gt;/gi, "%%SAFELINEBREAK%%");
  text = text.replace(/`([^`]+)`/g, (_match, content: string) => {
    const marker = `%%INLINECODE${code.length}%%`;
    code.push(`<code>${content}</code>`);
    return marker;
  });
  text = text.replace(/!\[([^\]]*)\]\(([^\s)]+)\)/g, (_match, alt: string, src: string) => {
    const safe = /^(https?:\/\/|\/|\.\.?\/)[^\s"'<>]+$/i.test(src) && !/[\u0000-\u001f\\]/.test(src) ? src : "";
    return safe ? `<img src="${escapeHtml(safe)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async" />` : alt;
  });
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+|\/[^\s)]*|#[^\s)]*)\)/g, (_match, label: string, href: string) => {
    const safe = safeHref(href);
    return safe ? `<a href="${escapeHtml(safe)}"${/^https?:\/\//i.test(safe) ? ' target="_blank"' : ""} rel="noopener noreferrer">${label}</a>` : label;
  });
  text = text.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/__(.+?)__/g, "<strong>$1</strong>");
  text = text.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>").replace(/(^|[^_])_([^_\n]+)_(?!_)/g, "$1<em>$2</em>");
  return text
    .replace(/%%INLINECODE(\d+)%%/g, (_match, index: string) => code[Number(index)] || "")
    .replace(/%%SAFELINEBREAK%%/g, "<br/>");
}

function markdownToHtml(value: string) {
  const lines = value.replace(/\r\n?/g, "\n").split("\n");
  const output: string[] = [];
  let paragraph: string[] = [];
  let listType = "";
  let listItems: string[] = [];
  let listStart = 1;
  let quote: string[] = [];
  let code: string[] = [];
  let inCode = false;

  const flushParagraph = () => {
    if (paragraph.length) output.push(`<p>${paragraph.map(inlineMarkdown).join("<br/>")}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (listType) output.push(`<${listType}${listType === "ol" && listStart !== 1 ? ` start="${listStart}"` : ""}>${listItems.map(item => `<li>${item.split("\n").map(inlineMarkdown).join("<br/>")}</li>`).join("")}</${listType}>`);
    listType = "";
    listItems = [];
    listStart = 1;
  };
  const flushQuote = () => {
    if (quote.length) output.push(`<blockquote>${quote.map(line => `<p>${inlineMarkdown(line)}</p>`).join("")}</blockquote>`);
    quote = [];
  };
  const flushCode = () => {
    if (inCode) output.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
    code = [];
    inCode = false;
  };

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];
    if (/^\s*\x60{3}/.test(line)) {
      flushParagraph(); flushList(); flushQuote();
      if (inCode) flushCode(); else inCode = true;
      continue;
    }
    if (inCode) { code.push(line); continue; }
    // Markdown also allows code blocks to be indented by four spaces or one tab.
    // Preserve the remaining indentation because Python and other languages use it
    // to define nested blocks.
    if (/^(?: {4}|\t)/.test(line)) {
      flushParagraph(); flushList(); flushQuote();
      const indentedCode: string[] = [];
      while (lineIndex < lines.length) {
        const codeLine = lines[lineIndex];
        if (/^(?: {4}|\t)/.test(codeLine)) {
          indentedCode.push(codeLine.startsWith("\t") ? codeLine.slice(1) : codeLine.slice(4));
          lineIndex++;
          continue;
        }
        if (!codeLine.trim() && lineIndex + 1 < lines.length && (/^(?: {4}|\t)/.test(lines[lineIndex + 1]) || !lines[lineIndex + 1].trim())) {
          indentedCode.push("");
          lineIndex++;
          continue;
        }
        break;
      }
      while (indentedCode.length && !indentedCode[indentedCode.length - 1].trim()) indentedCode.pop();
      output.push(`<pre><code>${escapeHtml(indentedCode.join("\n"))}</code></pre>`);
      lineIndex--;
      continue;
    }
    if (/^\s*<svg\b/i.test(line)) {
      flushParagraph(); flushList(); flushQuote();
      const svgLines = [line];
      while (lineIndex + 1 < lines.length && !/<\/svg\s*>/i.test(svgLines.join("\n"))) {
        lineIndex++;
        svgLines.push(lines[lineIndex]);
      }
      output.push(sanitizeHtml(svgLines.join("\n")));
      continue;
    }
    const nextLine = lines[lineIndex + 1] || "";
    const isTableHeader = /^\s*\|.*\|\s*$/.test(line) && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(nextLine);
    if (isTableHeader) {
      flushParagraph(); flushList(); flushQuote();
      const cells = (row: string) => row.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(cell => cell.trim());
      const headers = cells(line);
      const rows: string[][] = [];
      lineIndex += 2;
      while (lineIndex < lines.length && /^\s*\|.*\|\s*$/.test(lines[lineIndex])) {
        rows.push(cells(lines[lineIndex]));
        lineIndex++;
      }
      lineIndex--;
      const headHtml = headers.map(cell => "<th>" + inlineMarkdown(cell) + "</th>").join("");
      const bodyHtml = rows.map(row => "<tr>" + headers.map((_header, index) => "<td>" + inlineMarkdown(row[index] || "") + "</td>").join("") + "</tr>").join("");
      output.push("<table><thead><tr>" + headHtml + "</tr></thead><tbody>" + bodyHtml + "</tbody></table>");
      continue;
    }
    // Pheonix sometimes formats each quiz question as a numbered Markdown heading.
    // Treat those headings as items in one ordered list so repeated model numbers
    // (for example, "### 1." on every question) cannot restart the displayed sequence.
    const numberedQuestionHeading = line.match(/^\s{0,3}#{1,6}\s+(?:\*\*)?(\d+)[.)](?:\*\*)?\s+(.+)$/);
    if (numberedQuestionHeading) {
      flushParagraph(); flushQuote();
      if (listType && listType !== "ol") flushList();
      if (!listType) {
        listType = "ol";
        listStart = Math.max(1, Number(numberedQuestionHeading[1]) || 1);
      }
      listItems.push(numberedQuestionHeading[2].replace(/\*\*$/,""));
      continue;
    }
    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.+)$/);
    if (heading) {
      flushParagraph(); flushList(); flushQuote();
      const level = heading[1].length;
      output.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`);
      continue;
    }
    if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
      flushParagraph(); flushList(); flushQuote(); output.push("<hr/>"); continue;
    }
    // Lettered answer choices belong to the current numbered quiz item.
    // Keep them inside that <li> so a following question cannot restart at 1.
    const answerOption = line.match(/^\s*(?:[-*+]\s*)?(?:\*\*)?([A-D])[.)](?:\*\*)?\s+(.+)$/i);
    if (answerOption && listType === "ol" && listItems.length) {
      listItems[listItems.length - 1] += "\n" + line.trim();
      continue;
    }
    const bullet = line.match(/^\s*[-*+]\s+(.+)$/);
    const numbered = line.match(/^\s*(?:\*\*)?(\d+)[.)](?:\*\*)?\s+(.+)$/);
    if (bullet || numbered) {
      flushParagraph(); flushQuote();
      const nextType = bullet ? "ul" : "ol";
      if (listType && listType !== nextType) flushList();
      if (!listType && numbered) listStart = Math.max(1, Number(numbered[1]) || 1);
      listType = nextType;
      listItems.push(bullet ? bullet[1] : numbered![2]);
      continue;
    }
    const quoteLine = line.match(/^\s*>\s?(.*)$/);
    if (quoteLine) {
      flushParagraph(); flushList(); quote.push(quoteLine[1]); continue;
    }
    if (!line.trim()) {
      // A blank line is valid between Markdown list items. Keep the current
      // list open so separate `1.` lines still render as one continuous 1..N list.
      flushParagraph(); flushQuote(); continue;
    }
    flushList(); flushQuote(); paragraph.push(line);
  }
  flushParagraph(); flushList(); flushQuote(); flushCode();
  return output.join("");
}

export function lessonContentToHtml(value?: string | null) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^\s*<\s*(p|div|h[1-6]|ul|ol|li|strong|b|em|i|u|blockquote|pre|code|a|br|hr|svg)\b/i.test(raw)) {
    return sanitizeHtml(raw);
  }
  return markdownToHtml(raw);
}
