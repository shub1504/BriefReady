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

function shortName(text: string): boolean {
  return text.length <= 46 && text.split(" ").length <= 5 &&
    /^[\p{L}\p{M}\d][\p{L}\p{M}\d &’'+-]*$/u.test(text) &&
    !/(?:\d{4}|redacted|^(?:i|we|please|you|need|want|ignore|build|create|make|write|edit|a|an|our|the)\b|\b(?:and|for|with|to|the|our|a|an|of)$|[&+-]$)/i.test(text);
}

// A generated title is display metadata, never evidence. Reject unsupported names
// without failing the extraction or retrying an otherwise valid model response.
export function groundedTitle(value: string | undefined, sources: { text: string }[]) {
  const title = value?.trim().replace(/\s+/g, " ");
  if (!title || !shortName(title) || !title.includes(" ") ||
    /\b(?:budget|deadline|asap|instructions?|redacted)\b|^(?:project brief|new project|untitled project)$/i.test(title)) return;
  const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{M}\d]+/gu) ?? [];
  const vocabulary = new Set(sources.flatMap(s => words(s.text)));
  const tokens = words(title);
  if (tokens.some(word => vocabulary.has(word) && word.length > 2) &&
      tokens.every(word => vocabulary.has(word) || /^(and|for|of|design|campaign|project)$/.test(word))) {
    return capitalize(title);
  }
}

function capitalize(text: string) {
  return text.split(" ").map((word, i) => {
    if (i && /^(and|for|of|on|to|with)$/i.test(word)) return word.toLowerCase();
    return word.charAt(0).toUpperCase() + word.slice(1);
  }).join(" ");
}

function subject(context: TitleContext, category: string) {
  const field = (name: string) => {
    const item = context.brief.find(i => i?.category === category && i.field === name && i.status === "confirmed");
    return typeof item?.displayValue === "string" ? item.displayValue.split(";")[0]!.trim() : "";
  };
  const hint = (pattern: RegExp) => {
    for (const source of context.sources ?? []) {
      const match = pattern.exec(source.text)?.[1]?.trim();
      if (match && shortName(match)) return match;
    }
    return "";
  };
  let options: string[] = [];
  switch (category) {
    case "technology": {
      // Sample extraction often returns just "website". Keep a short qualifying
      // phrase from the same request when one is available.
      const goal = field("goal");
      const detail = hint(/\b(?:build|develop|design|create|need|want|make)\s+(?:an? |our |the |my )?(?:new |simple |modern )*((?:[\p{L}\d-]+ ){0,3}(?:website|app|portal|dashboard|system|site|storefront))\b/iu);
      const purpose = hint(/\b(?:website|app|portal|dashboard|system|site|storefront) for (?:our |my |the |an? )?([\p{L}\d -]{2,36}?)(?= (?:to|with|that|where|by|within|and|in|on|for)\b|[.,;\n]|$)/iu);
      const work = detail || goal;
      const qualified = /^(?:app|website|system|dashboard|portal|site|storefront|mobile app|web app)$/i.test(work);
      options = [
        qualified && purpose ? work + " for " + purpose : "",
        qualified && hint(/\b(online booking|appointment booking|book appointments)\b/i) ? "Booking " + work : "",
        work, goal, "Technology Project",
      ];
      break;
    }
    case "creative-design": {
      const brand = field("brand").replace(/^brand (?:name is|is called|called) /i, "") ||
        hint(/\b(?:logo|packaging|brand identity|logo design) for ([\p{Lu}][\p{L}\d-]*(?: [\p{Lu}][\p{L}\d-]*){0,2})\b/u);
      const work = field("deliverables").replace(/ and /gi, " & ");
      options = [brand && work && brand + " " + work, work, "Creative Design"];
      break;
    }
    case "marketing": {
      const product = field("product").replace(/^(?:promote|advertise) (?:our |my |the |an? )?/i, "") ||
        hint(/\bcampaign for (?:our |my |the |an? )?([\p{L}\d -]{2,36}?)(?= (?:to|with|on|by|within|and|in)\b|[.,;\n]|$)/iu);
      options = [product && product + " Campaign", field("platforms") && field("platforms") + " Campaign", "Marketing Campaign"];
      break;
    }
    case "media-production":
      options = [field("count").replace(/\bshort /i, ""), field("type"), "Media Production"];
      break;
    case "writing-content": {
      const topic = field("topic").replace(/^about /i, "");
      const format = field("format");
      options = [topic && format && topic + " " + format, field("count"), format, "Content Writing"];
      break;
    }
  }
  return capitalize(options.find(shortName) || "Project");
}

export function projectTitle(context: TitleContext, suggestions = new Map<string, string>()) {
  const names = context.categories.map(category => suggestions.get(category) || subject(context, category));
  if (!names.length) return "Project Brief";
  if (names.length === 1) return names[0]!;
  const combined = names.join(" & ");
  if (shortName(combined)) return combined;
  const areas = context.categories.map(c => Object.hasOwn(categoryNames, c) ? categoryNames[c] : "Project").join(" & ");
  return shortName(areas) ? areas : "Multi-Service Project";
}

export function formTitle(project: TitleContext & { title: string }) {
  const title = project.title.trim().replace(/\s+/g, " ");
  const name = shortName(title) && !/^project brief$/i.test(title) ? title : projectTitle(project);
  if (/^(project|project brief)$/i.test(name)) return "Project Questions";
  if (/\b(?:questions|questionnaire|form)$/i.test(name)) return name;
  // Keep "Website for FreshBake" readable as "Website Questions for FreshBake".
  const purpose = name.search(/ for /i);
  return purpose > 0 ? name.slice(0, purpose) + " Questions" + name.slice(purpose) : name + " Questions";
}
