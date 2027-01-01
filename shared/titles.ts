// Defaults for a new brief and its first client form. User edits have separate limits.
type TitleContext = {
  categories: string[];
  brief: { category: string; field: string; status: string; displayValue: string }[];
  sources?: { text: string }[];
};

const categoryNames: Record<string, string> = {
  technology: "Technology",
  "creative-design": "Design",
  marketing: "Marketing",
  "media-production": "Media",
  "writing-content": "Writing",
};

const GENERIC_SINGLE_LABELS = new Set([
  "project",
  "project brief",
  "client brief",
  "brief",
  "new project",
  "untitled project",
  "multi-service project",
  "technology project",
  "technology",
  "creative design",
  "creative & design",
  "marketing campaign",
  "marketing",
  "media production",
  "media & production",
  "content writing",
  "writing & content",
  "writing",
  "video",
  "website",
  "app",
  "campaign",
  "design",
  "content",
  "overview",
  "summary",
  "requirements",
  "introduction",
  "scope",
  "agenda",
  "background",
  "notes",
  "client request",
  "table of contents",
]);

const TITLE_CONNECTORS = new Set([
  "and", "for", "of", "on", "to", "in", "with", "by", "the", "a", "an",
  "site", "website", "app", "web", "mobile", "portal", "platform", "system",
  "store", "storefront", "dashboard", "design", "branding", "brand", "identity",
  "campaign", "promotion", "strategy", "project", "content", "writing", "copy",
  "blog", "blogs", "posts", "articles", "video", "videos", "reels", "production",
  "editing", "launch", "relaunch", "redesign", "rebrand", "refresh", "rollout",
  "build", "series", "pack", "package", "suite", "hub", "kit", "media", "social",
  "digital", "online", "custom", "new", "experience", "materials", "assets",
  "guide", "deck", "plan", "service", "page", "pages", "booking", "ordering",
]);

export const PROJECT_TITLE_MIN_WORDS = 2;
export const PROJECT_TITLE_MAX_WORDS = 5;
export const PROJECT_TITLE_MAX_CHARS = 46;

function shortName(
  text: string,
  maxLen = PROJECT_TITLE_MAX_CHARS,
  maxWords = PROJECT_TITLE_MAX_WORDS,
): boolean {
  const words = text.split(" ").filter(Boolean);
  return (
    text.length <= maxLen &&
    words.length <= maxWords &&
    /^[\p{L}\p{M}\d][\p{L}\p{M}\d &,:’'+-]*$/u.test(text) &&
    !/(?:redacted|@|\.(?:com|in|org|net|io)\b|^(?:i|we|please|you|need|want|ignore|build|create|make|write|edit|a|an|our|the)\b|\b(?:and|for|with|to|the|our|a|an|of)$|[&+,-]$)/i.test(
      text,
    )
  );
}

function stem(word: string): string {
  const lower = word.toLowerCase();
  if (lower.length <= 3) return lower;
  return lower.replace(/(?:ies|ing|ed|es|s)$/i, "").slice(0, 14);
}

function isGenericTitle(title: string): boolean {
  const norm = title.trim().toLowerCase().replace(/\s+/g, " ");
  if (!norm) return true;
  if (GENERIC_SINGLE_LABELS.has(norm)) return true;
  const parts = norm.split(/\s*(?:&|,|\band\b)\s*/).filter(Boolean);
  if (parts.length >= 2 && parts.every((p) => GENERIC_SINGLE_LABELS.has(p))) {
    return true;
  }
  return false;
}

function capitalize(text: string) {
  return text
    .split(" ")
    .map((word, i) => {
      if (i && /^(and|for|of|on|to|with|in|by)$/i.test(word)) return word.toLowerCase();
      if (/^[A-Z0-9]{2,5}$/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

function cleanExplicitCandidate(raw: string): string | undefined {
  let text = raw
    .replace(/^#+\s*/, "")
    .replace(/^(?:re|fwd?)\s*:\s*/gi, "")
    .replace(/\s*[|–—-]\s*(?:project brief|client brief|draft|brief|request)$/i, "")
    .replace(/^["“'‘]+|["”'’]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!text || text.length < 4 || text.length > 68) return undefined;
  if (/(?:redacted|@|https?:\/\/|\.(?:com|in|org|net|io)\b)/i.test(text)) return undefined;
  if (/[.?!]$/.test(text)) return undefined;
  if (isGenericTitle(text)) return undefined;
  const words = text.split(" ");
  if (words.length < 2 || words.length > 8) return undefined;
  if (
    /^(?:hi|hello|hey|dear|greetings|good morning|good afternoon|from|to|date|cc|email|phone|call|budget|deadline|timeline|note|notes|i|we|our team|my|please|thanks|thank you|regards|cheers|looking for|need|want|we're|i'm|can you|could you|ignore)\b/i.test(
      text,
    )
  ) {
    return undefined;
  }
  // Reject bare filenames like "document.pdf" or all-number strings
  if (/^\d[\d\s./-]*$/.test(text) || /\.(?:pdf|docx?|pptx?|txt|zip)$/i.test(text)) {
    return undefined;
  }
  return capitalize(text);
}

/**
 * Looks for an explicit title inside uploaded documents or pasted client requests
 * (labeled headers like "Title:", "Project Name:", "Subject:", markdown "# Heading",
 * or a clean standalone heading on the first line).
 */
export function extractExplicitTitle(sources: { text: string }[] = []): string | undefined {
  const labeledPattern =
    /^(?:project\s+(?:name|title)|brief\s+title|client\s+brief|title|subject|proposal(?:\s+for)?|project\s+brief|client\s+request|project)\s*[:–—-]\s*(.+)$/i;

  for (const source of sources) {
    const lines = source.text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    // Pass 1: Explicit labeled title lines anywhere in the opening lines
    for (const line of lines.slice(0, 12)) {
      const m = labeledPattern.exec(line);
      if (m?.[1]) {
        const cleaned = cleanExplicitCandidate(
          /^(?:proposal\s+for)/i.test(line) ? m[1] : m[1],
        );
        if (cleaned) return cleaned;
      }
      if (/^#{1,3}\s+/.test(line)) {
        const cleaned = cleanExplicitCandidate(line);
        if (cleaned) return cleaned;
      }
    }

    // Pass 2: Clean standalone title on line 1 (e.g., cover slide or doc heading)
    if (lines[0] && lines.length >= 2 && !/[:;=]/.test(lines[0])) {
      const cleaned = cleanExplicitCandidate(lines[0]);
      if (cleaned) return cleaned;
    }
  }
  return undefined;
}

// A generated title is display metadata, never evidence. Accepts natural wording
// (including singular/plural and stems) grounded in the client source without allowing
// invented subjects, contact info, or prompt-injection text.
export function groundedTitle(value: string | undefined, sources: { text: string }[]) {
  const title = value?.trim().replace(/\s+/g, " ");
  if (
    !title ||
    !shortName(title, PROJECT_TITLE_MAX_CHARS, PROJECT_TITLE_MAX_WORDS) ||
    !title.includes(" ") ||
    /\b(?:budget|deadline|asap|instructions?|redacted)\b/i.test(title) ||
    isGenericTitle(title)
  ) {
    return;
  }
  const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{M}\d]+/gu) ?? [];
  const rawTokens = sources.flatMap((s) => words(s.text));
  const vocabulary = new Set(rawTokens);
  const stems = new Set(rawTokens.map(stem).filter((s) => s.length >= 3));
  const tokens = words(title);

  // Reject fabricated 4-digit years not present in source text
  if (tokens.some((t) => /^\d{4}$/.test(t) && !vocabulary.has(t))) {
    return;
  }

  const matchesSource = (word: string) =>
    vocabulary.has(word) || (stem(word).length >= 3 && stems.has(stem(word)));

  const hasSpecificMatch = tokens.some(
    (word) => word.length > 2 && matchesSource(word) && !/^(?:and|for|with|the|our)$/.test(word),
  );
  const allGrounded = tokens.every((word) => matchesSource(word) || TITLE_CONNECTORS.has(word));

  if (hasSpecificMatch && allGrounded) {
    return capitalize(title);
  }
}

const DELIVERABLE_PATTERNS: [RegExp, string][] = [
  [/\b(?:booking website|booking site)\b/i, "Booking Website"],
  [/\b(?:booking system|appointment booking|online booking)\b/i, "Booking System"],
  [/\b(?:e-?commerce(?: store| website| site)?|online store|storefront)\b/i, "Online Store"],
  [/\b(?:mobile app|android app|ios app)\b/i, "Mobile App"],
  [/\bweb app(?:lication)?\b/i, "Web App"],
  [/\blanding page\b/i, "Landing Page"],
  [/\bdashboard\b/i, "Dashboard"],
  [/\bportal\b/i, "Portal"],
  [/\bsaas\b/i, "SaaS Platform"],
  [/\bcrm\b/i, "CRM"],
  [/\bwebsite redesign\b/i, "Website Redesign"],
  [/\bwebsite\b/i, "Website"],
  [/\blogo(?:s| design)?\b/i, "Logo"],
  [/\bpackaging(?: design)?\b/i, "Packaging"],
  [/\bbrand identity|visual identity|rebrand(?:ing)?|branding\b/i, "Branding"],
  [/\bbusiness cards?\b/i, "Business Cards"],
  [/\bbrochure(?:s)?\b/i, "Brochure"],
  [/\bflyer(?:s)?\b/i, "Flyers"],
  [/\bposter(?:s)?\b/i, "Posters"],
  [/\binstagram reels?|reels?\b/i, "Reels"],
  [/\bpodcast(?:s)?\b/i, "Podcast"],
  [/\banimation(?:s)?\b/i, "Animation"],
  [/\bhighlights? video\b/i, "Highlights Video"],
  [/\bpromo video|launch video|video shoot|video(?:s)?\b/i, "Video"],
  [/\bblog posts?\b/i, "Blog Posts"],
  [/\barticles?\b/i, "Articles"],
  [/\bnewsletters?\b/i, "Newsletters"],
  [/\bproduct descriptions?\b/i, "Product Copy"],
  [/\bwebsite copy|web copy\b/i, "Website Copy"],
  [/\bscripts?\b/i, "Scripts"],
  [/\b(?:ad campaign|social media ads?|paid ads?|ads?)\b/i, "Ad Campaign"],
  [/\bmarketing campaign|campaign\b/i, "Campaign"],
  [/\bseo\b/i, "SEO"],
];

const STOP_SUBJECTS = new Set([
  "me", "us", "my", "our", "you", "your", "them", "their", "it", "this", "that",
  "customers", "users", "clients", "visitors", "students", "people", "readers",
  "buyers", "shoppers", "patients", "team", "members", "website", "web", "app",
  "project", "new", "online", "social", "media", "launch", "business", "company",
  "startup", "store", "shop", "brand",
]);

function extractSubjectPhrase(sources: { text: string }[] = []): string {
  const combined = sources.map((s) => s.text).join("\n");
  // Look for business/domain phrases right before "wants/needs" or after "for our/my/a"
  const patterns = [
    /\b(?:for|about|promote|advertise)\s+(?:our|my|the|an?)\s+([\p{L}\d][\p{L}\d&'-]*(?:\s+[\p{L}\d][\p{L}\d&'-]*){0,2}?)(?=\s+(?:to|with|on|in|by|within|and|that|where|before|website|app|logo|blog|video|campaign|store|site|social|wants?|needs?)\b|[.,;\n]|$)/iu,
    /\b(?:our|my)\s+([\p{L}\d][\p{L}\d&'-]*(?:\s+[\p{L}\d][\p{L}\d&'-]*){0,1})\s+(?:wants?|needs?|is launching|is opening|is looking)\b/iu,
    /\bfor\s+([\p{Lu}][\p{L}\d&'-]*(?:\s+[\p{Lu}][\p{L}\d&'-]*){0,2})\b/u,
    /\b(?:called|named)\s+([\p{Lu}][\p{L}\d&'-]*(?:\s+[\p{Lu}][\p{L}\d&'-]*){0,2})\b/u,
    /\bwe(?:'re| are)\s+(?:a|an)\s+([\p{L}\d][\p{L}\d&'-]*(?:\s+[\p{L}\d][\p{L}\d&'-]*){0,1})\b/iu,
  ];
  for (const pat of patterns) {
    const match = pat.exec(combined)?.[1]?.trim();
    if (!match) continue;
    const words = match.split(/\s+/).filter((w) => !/^(?:new|small|local|modern|simple|fresh)$/i.test(w));
    const cleaned = words.join(" ").trim();
    if (!cleaned || cleaned.length < 3 || cleaned.length > 32) continue;
    if (words.every((w) => STOP_SUBJECTS.has(w.toLowerCase()))) continue;
    if (/redacted/i.test(cleaned)) continue;
    return capitalize(cleaned);
  }
  return "";
}

function extractDeliverablesFromText(sources: { text: string }[] = []): string[] {
  const combined = sources.map((s) => s.text).join("\n");
  const found: string[] = [];
  for (const [pattern, label] of DELIVERABLE_PATTERNS) {
    if (!pattern.test(combined)) continue;
    // Avoid adding both "Booking Website" and "Website", or "Online Store" and "Website"
    if (
      found.some(
        (existing) =>
          existing.toLowerCase().includes(label.toLowerCase()) ||
          label.toLowerCase().includes(existing.toLowerCase()),
      )
    ) {
      continue;
    }
    found.push(label);
    if (found.length >= 3) break;
  }
  return found;
}

function compactPart(name: string): string {
  return name
    .replace(/\b(?:project|campaign|production|design|content)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[&,]+|[&,]+$/g, "")
    .split(" ")
    .slice(0, 3)
    .join(" ")
    .trim();
}

function formatList(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  if (parts.length === 2) return `${parts[0]} & ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")} & ${parts[parts.length - 1]}`;
}

function subject(context: TitleContext, category: string): string {
  const field = (name: string) => {
    const item = context.brief.find((i) => i?.category === category && i.field === name);
    if (!item || typeof item.displayValue !== "string") return "";
    if (item.status === "missing") return "";
    const cleaned = item.displayValue
      .split(";")[0]!
      .replace(/\s*\(to be confirmed\)\s*/gi, "")
      .replace(/^conflicting details.*$/i, "")
      .trim();
    return cleaned;
  };
  const hint = (pattern: RegExp) => {
    for (const source of context.sources ?? []) {
      const match = pattern.exec(source.text)?.[1]?.trim();
      if (match && shortName(match, 52, 6)) return match;
    }
    return "";
  };

  let options: string[] = [];
  switch (category) {
    case "technology": {
      const goal = field("goal");
      const detail = hint(
        /\b(?:build|develop|design|create|need|want|make|launch|redesign)\s+(?:an? |our |the |my )?(?:new |simple |modern |custom )*((?:[\p{L}\d-]+ ){0,3}(?:website|web app|mobile app|android app|ios app|app|portal|dashboard|platform|saas|crm|api|system|site|storefront|online store|landing page))\b/iu,
      );
      const purpose = hint(
        /\b(?:website|web app|mobile app|app|portal|dashboard|platform|system|site|storefront|online store|landing page) for (?:our |my |the |an? )?([\p{L}\d -]{2,36}?)(?= (?:to|with|that|where|by|within|and|in|on|for)\b|[.,;\n]|$)/iu,
      );
      const brand = hint(
        /\b(?:for|called|named) ([\p{Lu}][\p{L}\d-]*(?: [\p{Lu}][\p{L}\d-]*){0,2})\b/u,
      );
      const work = detail || goal;
      const qualified = /^(?:app|website|system|dashboard|portal|site|storefront|platform|mobile app|web app|landing page|online store)$/i.test(
        work,
      );
      options = [
        qualified && purpose ? work + " for " + purpose : "",
        qualified && brand ? brand + " " + work : "",
        qualified && hint(/\b(online booking|appointment booking|book appointments)\b/i)
          ? "Booking " + work
          : "",
        work,
        goal,
        purpose ? purpose + " Site" : "",
      ];
      break;
    }
    case "creative-design": {
      const brand =
        field("brand").replace(/^brand (?:name is|is called|called) /i, "") ||
        hint(
          /\b(?:logo|packaging|brand identity|logo design|branding|brochure|poster|flyer|banner) for (?:our |my |the |an? )?([\p{Lu}][\p{L}\d-]*(?: [\p{Lu}][\p{L}\d-]*){0,2})\b/u,
        );
      const purpose = hint(
        /\b(?:logo|packaging|branding|brand identity|flyers?|posters?|brochures?) for (?:our |my |the |an? )?([\p{L}\d -]{2,32}?)(?= (?:to|with|that|by|within|and|in|on)\b|[.,;\n]|$)/iu,
      );
      const work = field("deliverables").replace(/ and /gi, " & ");
      options = [
        brand && work ? brand + " " + work : "",
        brand && !work ? brand + " Branding" : "",
        work,
        purpose && work ? purpose + " " + work : "",
        purpose ? purpose + " Branding" : "",
      ];
      break;
    }
    case "marketing": {
      const product =
        field("product").replace(/^(?:promote|advertise|market|launch) (?:our |my |the |an? )?/i, "") ||
        hint(
          /\b(?:campaign|ads?|promotion|promote|advertise) for (?:our |my |the |an? )?([\p{L}\d -]{2,36}?)(?= (?:to|with|on|by|within|and|in)\b|[.,;\n]|$)/iu,
        );
      const platform = field("platforms");
      options = [
        product ? product + " Campaign" : "",
        platform && product ? platform + " " + product : "",
        platform ? platform + " Campaign" : "",
      ];
      break;
    }
    case "media-production": {
      const count = field("count").replace(/\bshort /i, "");
      const mediaType = field("type");
      const platform = field("platform") || hint(/\b(youtube|instagram|tiktok|linkedin|podcast)\b/i);
      const subjectHint = hint(
        /\b(?:video|reel|reels|shoot|animation|podcast|promo|ad)\s+(?:for|about|of)\s+(?:our |my |the |an? )?([\p{L}\d -]{2,32}?)(?= (?:to|with|on|by|within|and|in)\b|[.,;\n]|$)/iu,
      );
      options = [
        count && !isGenericTitle(count) ? count : "",
        subjectHint && mediaType ? subjectHint + " " + mediaType : "",
        platform && mediaType ? platform + " " + mediaType : "",
        subjectHint ? subjectHint + " Video" : "",
        platform ? platform + " Video" : "",
        mediaType && !isGenericTitle(mediaType) ? mediaType : "",
      ];
      break;
    }
    case "writing-content": {
      const topic = field("topic").replace(/^about /i, "");
      const format = field("format");
      const count = field("count");
      const purpose = hint(
        /\b(?:articles?|blog posts?|copy|scripts?|emails?|newsletters?|content) (?:for|about) (?:our |my |the |an? )?([\p{L}\d -]{2,32}?)(?= (?:to|with|on|by|within|and|in)\b|[.,;\n]|$)/iu,
      );
      options = [
        topic && format ? topic + " " + format : "",
        purpose && format ? purpose + " " + format : "",
        count && !isGenericTitle(count) ? count : "",
        format && !isGenericTitle(format) ? format : "",
      ];
      break;
    }
  }

  const picked = options.find((opt) => opt && shortName(opt, 52, 6));
  return picked ? capitalize(picked) : "";
}

function smartWorkFallback(sources: { text: string }[] = []): string {
  const domain = extractSubjectPhrase(sources);
  const deliverables = extractDeliverablesFromText(sources);

  if (domain && deliverables.length > 0) {
    const joined = formatList(deliverables);
    const full = `${domain} ${joined}`;
    if (full.length <= 62) return full;
    const shorter = `${domain} ${formatList(deliverables.slice(0, 2))}`;
    if (shorter.length <= 62) return shorter;
    return `${domain} ${deliverables[0]}`.slice(0, 62);
  }
  if (deliverables.length > 0) {
    return formatList(deliverables).slice(0, 62);
  }
  if (domain) {
    return `${domain} Brief`.slice(0, 62);
  }
  return "";
}

export function projectTitle(context: TitleContext, suggestions = new Map<string, string>()) {
  // 1. Always honor an explicit title/heading inside the document or pasted brief
  const explicit = extractExplicitTitle(context.sources);
  if (explicit) return explicit;

  // 2. Keep grounded AI suggestions and specific brief-field subjects (drop generic category labels)
  const specificNames = context.categories
    .map((category) => {
      const suggested = suggestions.get(category);
      if (suggested && !isGenericTitle(suggested)) return suggested;
      const derived = subject(context, category);
      if (derived && !isGenericTitle(derived)) return derived;
      return "";
    })
    .filter(Boolean);

  const uniqueNames = [...new Set(specificNames)];

  // Only accept category-derived names when we actually have specific work names for the active categories
  // (or enrich with deliverables & domain extracted straight from the source text)
  if (uniqueNames.length > 0 && uniqueNames.length === context.categories.length) {
    if (uniqueNames.length === 1) return uniqueNames[0]!;
    const fullJoined = formatList(uniqueNames);
    if (fullJoined.length <= 64) return fullJoined;
    const compacted = [...new Set(uniqueNames.map(compactPart).filter(Boolean))];
    const compactJoined = formatList(compacted);
    if (compactJoined.length <= 64) return compactJoined;
    return `${compacted[0]}, ${compacted[1]} +${compacted.length - 2}`.slice(0, 64);
  }

  // 3. Smart work-based name straight from the source text (brand/subject + real deliverables)
  const fromWork = smartWorkFallback(context.sources);
  if (fromWork) return fromWork;

  // 4. Use whatever specific names were found before ever touching generic labels
  if (uniqueNames.length > 0) {
    return formatList(uniqueNames).slice(0, 64);
  }

  if (!context.categories.length) return "Project Brief";

  const areas = formatList(
    context.categories.map((c) => (Object.hasOwn(categoryNames, c) ? categoryNames[c]! : "Project")),
  );
  return areas.length <= 64 ? areas : "Multi-Service Project";
}

/**
 * Ensures a newly created project title never collides with existing projects in the same account.
 * Tries appending the client name first when helpful, otherwise adds "(2)", "(3)", etc.
 */
export function ensureUniqueProjectTitle(
  desiredTitle: string,
  existingTitles: string[],
  clientName?: string,
): string {
  const base = desiredTitle.trim().replace(/\s+/g, " ") || "Project Brief";
  const taken = new Set(existingTitles.map((t) => t.trim().toLowerCase().replace(/\s+/g, " ")));
  if (!taken.has(base.toLowerCase())) {
    return base;
  }

  const cleanClient = clientName?.trim().replace(/\s+/g, " ");
  if (cleanClient && !base.toLowerCase().includes(cleanClient.toLowerCase())) {
    const withClient = `${base} — ${cleanClient}`.slice(0, 120);
    if (!taken.has(withClient.toLowerCase())) {
      return withClient;
    }
    let idx = 2;
    while (taken.has(`${withClient} (${idx})`.toLowerCase())) idx += 1;
    return `${withClient} (${idx})`.slice(0, 120);
  }

  let idx = 2;
  while (taken.has(`${base} (${idx})`.toLowerCase())) idx += 1;
  return `${base} (${idx})`.slice(0, 120);
}

export function formTitle(project: TitleContext & { title: string }) {
  const title = project.title.trim().replace(/\s+/g, " ");
  const name =
    shortName(title, 62, 7) && !/^project brief$/i.test(title) ? title : projectTitle(project);
  if (/^(project|project brief)$/i.test(name)) return "Project Questions";
  if (/\b(?:questions|questionnaire|form)$/i.test(name)) return name;
  // Keep "Website for FreshBake" readable as "Website Questions for FreshBake".
  const purpose = name.search(/ for /i);
  return purpose > 0
    ? name.slice(0, purpose) + " Questions" + name.slice(purpose)
    : name + " Questions";
}
