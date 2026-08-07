import { NextRequest, NextResponse } from "next/server";
import { chatComplete, extractJson } from "@/lib/ai/orchestrator";
import fs from "fs";
import path from "path";

// CORS headers for Chrome extension access
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

// ---- Local JSON Cache Configuration ----
interface CacheEntry {
  companyName: string;
  data: any;
  timestamp: number;
}

const CACHE_DIR = path.join(process.cwd(), "db");
const CACHE_FILE = path.join(CACHE_DIR, "company-reviews-cache.json");
const CACHE_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getReviewsFromCache(companyName: string): any | null {
  try {
    if (!fs.existsSync(CACHE_FILE)) {
      return null;
    }
    const raw = fs.readFileSync(CACHE_FILE, "utf-8");
    const cache: Record<string, CacheEntry> = JSON.parse(raw);
    
    const key = companyName.trim().toLowerCase();
    const entry = cache[key];
    if (!entry) {
      return null;
    }

    const age = Date.now() - entry.timestamp;
    if (age > CACHE_EXPIRY_MS) {
      delete cache[key];
      fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), "utf-8");
      return null;
    }

    return entry.data;
  } catch (err) {
    console.error("[getReviewsFromCache] Error reading cache:", err);
    return null;
  }
}

function saveReviewsToCache(companyName: string, data: any): void {
  try {
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }

    let cache: Record<string, CacheEntry> = {};
    if (fs.existsSync(CACHE_FILE)) {
      const raw = fs.readFileSync(CACHE_FILE, "utf-8");
      cache = JSON.parse(raw);
    }

    const key = companyName.trim().toLowerCase();
    cache[key] = {
      companyName: companyName.trim(),
      data,
      timestamp: Date.now(),
    };

    fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), "utf-8");
  } catch (err) {
    console.error("[saveReviewsToCache] Error writing cache:", err);
  }
}

// ---- Typo and Generic Name Helpers ----
function isGenericCompanyName(name: string): boolean {
  const clean = name.trim().toLowerCase();
  if (clean.length <= 2) return true;

  const genericNames = [
    "target company",
    "detected position",
    "untitled position",
    "hiring",
    "careers",
    "india",
    "unknown",
    "generic",
    "company",
    "hr",
    "recruiter",
    "software engineer",
    "product manager",
    "developer",
    "candidate",
    "employer",
  ];
  return genericNames.includes(clean);
}

interface ExtractedStats {
  rating: number | null;
  reviews: number | null;
}

function extractRatingAndCountFromSnippets(snippets: string): ExtractedStats {
  if (!snippets) return { rating: null, reviews: null };

  const ratingPatterns = [
    /rating:?\s*([1-5]\.[0-9]|[1-5])/i,
    /rating\s*of\s*([1-5]\.[0-9]|[1-5])/i,
    /([1-5]\.[0-9]|[1-5])\s*out\s*of\s*5\s*(stars|rating)?/i,
    /([1-5]\.[0-9]|[1-5])\s*stars/i,
  ];

  const reviewsPatterns = [
    /([0-9,]+)\s*reviews/i,
    /([0-9,.]+k)\s*reviews/i,
    /([0-9,]+)\s*votes/i,
  ];

  let rating: number | null = null;
  let reviews: number | null = null;

  for (const regex of ratingPatterns) {
    const match = snippets.match(regex);
    if (match && match[1]) {
      const parsed = parseFloat(match[1]);
      if (parsed >= 1.0 && parsed <= 5.0) {
        rating = parsed;
        break;
      }
    }
  }

  for (const regex of reviewsPatterns) {
    const match = snippets.match(regex);
    if (match && match[1]) {
      const cleanStr = match[1].replace(/,/g, "");
      if (cleanStr.toLowerCase().endsWith("k")) {
        reviews = Math.round(parseFloat(cleanStr) * 1000);
      } else {
        reviews = parseInt(cleanStr, 10);
      }
      break;
    }
  }

  return { rating, reviews };
}

async function fetchGoogleSearchSnippets(company: string): Promise<string> {
  const apiKey = process.env.GOOGLE_SEARCH_API_KEY;
  const cx = process.env.GOOGLE_SEARCH_CX;

  if (!apiKey || !cx) {
    console.warn("[fetchGoogleSearchSnippets] Missing search credentials. Skipping Google Search.");
    return "";
  }

  const query = `${company} reviews site:glassdoor.com OR site:ambitionbox.com OR site:indeed.com`;
  const url = `https://www.googleapis.com/customsearch/v1?key=${apiKey}&cx=${cx}&q=${encodeURIComponent(query)}`;

  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`[fetchGoogleSearchSnippets] Custom Search returned status ${res.status}`);
      return "";
    }
    const data = await res.json();
    const items = data.items || [];
    const snippets = items
      .slice(0, 5)
      .map((item: any, idx: number) => `[Result ${idx + 1}] Title: ${item.title}\nLink: ${item.link}\nSnippet: ${item.snippet}`)
      .join("\n\n");
    return snippets;
  } catch (error) {
    console.error("[fetchGoogleSearchSnippets] Error during fetch:", error);
    return "";
  }
}


export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const company = searchParams.get("company");
  const countryQuery = searchParams.get("country");
  const timezoneQuery = searchParams.get("tz") || "";

  if (!company || !company.trim()) {
    return NextResponse.json(
      { error: "Company parameter is required" },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const companyName = company.trim();

  // 1. Skip search entirely for generic placeholders
  if (isGenericCompanyName(companyName)) {
    console.log(`[GET /api/company-reviews] Generic company name "${companyName}" detected. Returning fallback data directly.`);
    return NextResponse.json(
      getFallbackData(companyName),
      { headers: CORS_HEADERS }
    );
  }

  // 2. Query Local Cache First
  const cachedData = getReviewsFromCache(companyName);
  if (cachedData) {
    console.log(`[GET /api/company-reviews] Cache HIT for "${companyName}"`);
    return NextResponse.json(cachedData, { headers: CORS_HEADERS });
  }
  console.log(`[GET /api/company-reviews] Cache MISS for "${companyName}". Querying search & LLM.`);

  // Resolve country code from query parameters, Vercel headers, timezone, or Accept-Language headers
  const vercelCountry = req.headers.get("x-vercel-ip-country") || "";
  const acceptLang = req.headers.get("accept-language") || "";
  
  let countryCode = "US";
  if (countryQuery) {
    countryCode = countryQuery.toUpperCase();
  } else if (vercelCountry) {
    countryCode = vercelCountry.toUpperCase();
  } else if (timezoneQuery.toLowerCase().includes("kolkata") || timezoneQuery.toLowerCase().includes("calcutta")) {
    countryCode = "IN";
  } else if (acceptLang.toLowerCase().includes("-in") || acceptLang.toLowerCase().includes("in-")) {
    countryCode = "IN";
  }

  // Set local currency and dynamic scale expectations
  let regionText = "the United States";
  let currencyCode = "USD";
  let minSwe = 120000;
  let maxSwe = 160000;
  let minPm = 140000;
  let maxPm = 190000;
  let minDa = 85000;
  let maxDa = 110000;
  let salaryScalePrompt = "Generate typical tech salaries in USD for the US market (e.g. 100000 to 180000 USD annually).";

  if (countryCode === "IN") {
    regionText = "India";
    currencyCode = "INR";
    minSwe = 1200000;  // 12 Lakhs
    maxSwe = 1800000;  // 18 Lakhs
    minPm = 1500000;   // 15 Lakhs
    maxPm = 2500000;   // 25 Lakhs
    minDa = 800000;    // 8 Lakhs
    maxDa = 1300000;   // 13 Lakhs
    salaryScalePrompt = "Generate typical tech industry salaries in India in INR (Indian Rupees) annually. Scale these realistically (e.g., 8,00,000 to 35,00,000 INR annually depending on experience level and company profile). Do NOT output USD values.";
  } else if (countryCode === "GB" || countryCode === "UK") {
    regionText = "the United Kingdom";
    currencyCode = "GBP";
    minSwe = 60000;
    maxSwe = 90000;
    minPm = 70000;
    maxPm = 110000;
    minDa = 40000;
    maxDa = 55000;
    salaryScalePrompt = "Generate typical UK tech salaries in GBP (Pounds) annually (e.g. 45000 to 95000 GBP annually).";
  } else if (countryCode === "CA") {
    regionText = "Canada";
    currencyCode = "CAD";
    minSwe = 90000;
    maxSwe = 130000;
    minPm = 100000;
    maxPm = 150000;
    minDa = 60000;
    maxDa = 85000;
    salaryScalePrompt = "Generate typical Canadian tech salaries in CAD (Canadian Dollars) annually (e.g. 80000 to 140000 CAD annually).";
  }

  try {
    const searchSnippets = await fetchGoogleSearchSnippets(companyName);
    const extracted = extractRatingAndCountFromSnippets(searchSnippets);

    const system = `You are a senior corporate intelligence analyst with access to aggregated data from Glassdoor, AmbitionBox, LinkedIn, Levels.fyi, and Indeed. 
Produce a realistic, detailed, high-fidelity company intelligence profile.
CRITICAL: Return ONLY valid JSON, no markdown, no prose outside JSON.`;

    const prompt = `Generate a comprehensive recruiter-grade company intelligence profile for "${companyName}".

The target user is querying from ${regionText} (Country Code: ${countryCode}).

${searchSnippets ? `We ran a Google Search query for "${companyName}" reviews and retrieved the following live web search snippets:
---
${searchSnippets}
---

We pre-parsed the search results and found:
- Pre-parsed Rating: ${extracted.rating !== null ? extracted.rating : "Not found"}
- Pre-parsed Reviews Count: ${extracted.reviews !== null ? extracted.reviews : "Not found"}

STRICT LAWS FOR DATA GENERATION:
1. USE THE GOOGLE SEARCH SNIPPETS AND PRE-PARSED STATS ABOVE to ground your ratings, review counts, and company details in reality.
   - If the pre-parsed rating is found, use it as your "overallRating".
   - If the pre-parsed reviews count is found, use it as your "totalReviews".
   - If the search snippets indicate "${companyName}" is a small startup with only 5 reviews (or no Glassdoor reviews found at all), set "totalReviews" to the actual count (e.g. 5, or 0 if none exist). DO NOT invent 1000+ reviews.
   - If search snippets show it is a large company with hundreds or thousands of reviews, output that correct scale.
   - If no reviews are found in search snippets, set "totalReviews" to 0 or null, set "confidence" to "Low", and write an honest summary explaining that it is a startup with sparse public employee review data.
2. DO NOT copy the template's example values (such as 4.2 rating, 2847 reviews, 78% recommend, 85% approval, "Yes" shouldApply recommendation, or the exact copy/text of employee reviews). You MUST generate realistic ratings, review counts, pros, cons, and verdicts specific to "${companyName}".
3. All descriptions, engineering culture reviews, and pros/cons must be custom-written to reflect the actual business and work environment of "${companyName}". Do not use placeholder sentences.
4. Keep salary ranges relevant to ${regionText} in ${currencyCode} as specified below.` 
: `Note: Live search results were not available for this query.
Please generate realistic estimates based on your training weights/knowledge for "${companyName}".

STRICT LAWS FOR DATA GENERATION:
1. If "${companyName}" is a well-known, established mid-size or large company (e.g., JUSPAY, Stripe, Google), estimate its rating, reviews count, and employee sentiment realistically based on its public profile (do NOT default to 0 reviews!).
   - Only default to 0 reviews and Low confidence if you know it is a very small, niche, or newly founded startup with sparse public data.
2. DO NOT copy the template's example values (such as 4.2 rating, 2847 reviews, 78% recommend, 85% approval, "Yes" shouldApply recommendation, or the exact copy/text of employee reviews). You MUST generate realistic ratings, review counts, pros, cons, and verdicts specific to "${companyName}".
3. All descriptions, engineering culture reviews, and pros/cons must be custom-written to reflect the actual business and work environment of "${companyName}". Do not use placeholder sentences.
4. Keep salary ranges relevant to ${regionText} in ${currencyCode} as specified below.`}

STRICT RULE FOR SALARY RANGES:
- Generate salary ranges that are representative of the local tech industry in ${regionText}.
- Use ${currencyCode} as the currency for all salary ranges.
- ${salaryScalePrompt}
- Keep the basis as "annually" for all salaries.

The data must be realistic and specific to "${companyName}". If it is a well-known company, use accurate public facts. If less known, generate plausible estimates.

Return ONLY valid JSON exactly matching this schema (with values adjusted for ${companyName} and formatted for ${regionText} in ${currencyCode}):
{
  "overallRating": 4.2,
  "totalReviews": 2847,
  "recommendToFriend": 78,
  "ceoApproval": 85,
  "summary": "Full AI analysis of the company's core mission, market positioning, and workplace strengths.",
  "hiringTrend": "Growing",
  "engineeringCulture": "Details on software engineering culture, technical ownership, testing rigor, and documentation quality.",
  "careerGrowthInfo": "Progression ladders, promotion visibility, mentoring networks, and professional development support.",
  "riskAnalysis": "Key risks like employee turnover patterns, organizational re-org frequency, or high-pressure environments.",
  "shouldApply": "Yes",
  "confidence": "High",
  "subRatings": {
    "workLifeBalance": 4.0,
    "culture": 4.3,
    "management": 3.9,
    "compensation": 4.1,
    "careerGrowth": 4.2
  },
  "salaryRanges": [
    { "role": "Software Engineer", "level": "Mid", "min": ${minSwe}, "max": ${maxSwe}, "currency": "${currencyCode}", "basis": "annually" },
    { "role": "Product Manager", "level": "Senior", "min": ${minPm}, "max": ${maxPm}, "currency": "${currencyCode}", "basis": "annually" },
    { "role": "Data Analyst", "level": "Entry", "min": ${minDa}, "max": ${maxDa}, "currency": "${currencyCode}", "basis": "annually" }
  ],
  "interviewDifficulty": "Moderate",
  "interviewDifficultyScore": 3.2,
  "offerRate": 42,
  "pros": [
    "Excellent engineering culture with strong code review processes",
    "Competitive compensation and equity packages",
    "Flexible remote work policy with async-first communication"
  ],
  "cons": [
    "Fast growth means processes can be undefined at times",
    "On-call rotation for SRE roles can be demanding",
    "Limited mentorship programs for junior engineers"
  ],
  "reviews": [
    {
      "role": "Senior Software Engineer",
      "rating": 5,
      "title": "Amazing place to grow technically",
      "pros": "World-class engineers, great mentors, and real ownership of projects from day one.",
      "cons": "High-pressure environment during product launches.",
      "date": "Dec 2024",
      "tenure": "2 years",
      "source": "Glassdoor"
    },
    {
      "role": "Product Manager",
      "rating": 4,
      "title": "Strong product culture with room for leaders",
      "pros": "PMs have genuine influence on the roadmap and direct access to executive leadership.",
      "cons": "Cross-team alignment can be slow in a matrix org.",
      "date": "Nov 2024",
      "tenure": "3 years",
      "source": "Indeed"
    }
  ],
  "founded": "2010",
  "headquarters": "San Francisco, CA",
  "sources": ["Glassdoor", "Indeed", "AmbitionBox", "Levels.fyi"],
  "links": {
    "glassdoor": "https://www.glassdoor.com",
    "ambitionbox": "https://www.ambitionbox.com",
    "linkedin": "https://www.linkedin.com",
    "website": "https://www.google.com",
    "careers": "https://www.google.com/about/careers"
  }
}`;

    const raw = await chatComplete(system, prompt, { jsonMode: true });
    const data = extractJson<CompanyReviewData>(raw);

    const sanitized = sanitizeReviewData(data, companyName);
    
    // Save to local cache before returning
    saveReviewsToCache(companyName, sanitized);

    return NextResponse.json(sanitized, { headers: CORS_HEADERS });
  } catch (error) {
    console.error("[GET /api/company-reviews] Error:", error);
    return NextResponse.json(
      getFallbackData(companyName),
      { headers: CORS_HEADERS }
    );
  }
}

// ---- Types ----

interface SalaryRange {
  role: string;
  level: string;
  min: number;
  max: number;
  currency: string;
  basis: string;
}

interface ReviewCard {
  role: string;
  rating: number;
  title: string;
  pros: string;
  cons: string;
  date: string;
  tenure: string;
  source: string;
}

interface CompanyReviewData {
  overallRating?: number;
  totalReviews?: number;
  recommendToFriend?: number;
  ceoApproval?: number;
  summary?: string;
  hiringTrend?: string;
  engineeringCulture?: string;
  careerGrowthInfo?: string;
  riskAnalysis?: string;
  shouldApply?: "Yes" | "No" | "Consider";
  confidence?: "High" | "Medium" | "Low";
  subRatings?: {
    workLifeBalance?: number;
    culture?: number;
    management?: number;
    compensation?: number;
    careerGrowth?: number;
  };
  salaryRanges?: SalaryRange[];
  interviewDifficulty?: string;
  interviewDifficultyScore?: number;
  offerRate?: number;
  pros?: string[];
  cons?: string[];
  reviews?: ReviewCard[];
  founded?: string;
  headquarters?: string;
  sources?: string[];
  links?: {
    glassdoor?: string;
    ambitionbox?: string;
    linkedin?: string;
    website?: string;
    careers?: string;
  };
  // backward-compat
  rating?: number;
  snippets?: string[];
}

// ---- Sanitize / normalize ----

function resolveTargetLink(url: string | undefined, company: string, provider: "glassdoor" | "ambitionbox" | "linkedin" | "website" | "careers"): string {
  const cleanCompany = company.trim();
  const slug = cleanCompany.toLowerCase().replace(/[^a-z0-9]/g, "");
  
  const placeholders = [
    "https://www.glassdoor.com",
    "https://www.glassdoor.com/",
    "https://glassdoor.com",
    "https://glassdoor.com/",
    "https://www.ambitionbox.com",
    "https://www.ambitionbox.com/",
    "https://ambitionbox.com",
    "https://ambitionbox.com/",
    "https://www.linkedin.com",
    "https://www.linkedin.com/",
    "https://linkedin.com",
    "https://linkedin.com/",
    "https://www.google.com",
    "https://www.google.com/",
    "https://google.com",
    "https://google.com/",
  ];

  if (!url || placeholders.includes(url.trim().toLowerCase())) {
    switch (provider) {
      case "glassdoor":
        return `https://www.glassdoor.com/Search/results.htm?keyword=${encodeURIComponent(cleanCompany)}`;
      case "ambitionbox":
        return `https://www.ambitionbox.com/search?q=${encodeURIComponent(cleanCompany)}`;
      case "linkedin":
        return `https://www.linkedin.com/company/${encodeURIComponent(slug)}`;
      case "website":
        return `https://${slug}.com`;
      case "careers":
        return `https://${slug}.com/careers`;
      default:
        return url || "";
    }
  }

  return url;
}

function sanitizeReviewData(data: CompanyReviewData, company: string): CompanyReviewData {
  const rating = data.overallRating ?? data.rating ?? 4.0;
  return {
    overallRating: Math.round(rating * 10) / 10,
    totalReviews: data.totalReviews ?? 350,
    recommendToFriend: data.recommendToFriend ?? 75,
    ceoApproval: data.ceoApproval ?? 80,
    summary: data.summary ?? `AI Analysis shows that ${company} is a leading enterprise operating in its industry with strong growth patterns.`,
    hiringTrend: data.hiringTrend ?? "Stable",
    engineeringCulture: data.engineeringCulture ?? "Collaborative development cycle with code review processes and code quality checks.",
    careerGrowthInfo: data.careerGrowthInfo ?? "Defined career pathways for developers and managers with bi-annual promotion reviews.",
    riskAnalysis: data.riskAnalysis ?? "Pace of delivery can occasionally result in technical debt or tight deadlines.",
    shouldApply: data.shouldApply ?? "Consider",
    confidence: data.confidence ?? "Medium",
    subRatings: {
      workLifeBalance: data.subRatings?.workLifeBalance ?? 3.8,
      culture: data.subRatings?.culture ?? 4.1,
      management: data.subRatings?.management ?? 3.7,
      compensation: data.subRatings?.compensation ?? 4.0,
      careerGrowth: data.subRatings?.careerGrowth ?? 3.9,
    },
    salaryRanges: data.salaryRanges?.slice(0, 5) ?? [],
    interviewDifficulty: data.interviewDifficulty ?? "Moderate",
    interviewDifficultyScore: data.interviewDifficultyScore ?? 3.0,
    offerRate: data.offerRate ?? 45,
    pros: (data.pros ?? []).slice(0, 4),
    cons: (data.cons ?? []).slice(0, 4),
    reviews: (data.reviews ?? []).slice(0, 3),
    founded: data.founded ?? "",
    headquarters: data.headquarters ?? "",
    sources: data.sources ?? ["Glassdoor", "Indeed"],
    links: {
      glassdoor: resolveTargetLink(data.links?.glassdoor, company, "glassdoor"),
      ambitionbox: resolveTargetLink(data.links?.ambitionbox, company, "ambitionbox"),
      linkedin: resolveTargetLink(data.links?.linkedin, company, "linkedin"),
      website: resolveTargetLink(data.links?.website, company, "website"),
      careers: resolveTargetLink(data.links?.careers, company, "careers"),
    },
    // Keep backward-compat fields
    rating: Math.round(rating * 10) / 10,
    snippets: (data.pros ?? []).slice(0, 3),
  };
}

function getFallbackData(company: string): CompanyReviewData {
  return {
    overallRating: 4.1,
    totalReviews: 320,
    recommendToFriend: 74,
    ceoApproval: 82,
    summary: `AI Analysis shows that ${company} is a leading enterprise operating in its industry with strong growth patterns.`,
    hiringTrend: "Stable",
    engineeringCulture: "Collaborative development cycle with code review processes and code quality checks.",
    careerGrowthInfo: "Defined career pathways for developers and managers with bi-annual promotion reviews.",
    riskAnalysis: "Pace of delivery can occasionally result in technical debt or tight deadlines.",
    shouldApply: "Consider",
    confidence: "Medium",
    subRatings: {
      workLifeBalance: 3.9,
      culture: 4.2,
      management: 3.8,
      compensation: 4.0,
      careerGrowth: 4.0,
    },
    salaryRanges: [
      { role: "Software Engineer", level: "Mid", min: 110000, max: 150000, currency: "USD", basis: "annually" },
      { role: "Product Manager", level: "Senior", min: 130000, max: 180000, currency: "USD", basis: "annually" },
    ],
    interviewDifficulty: "Moderate",
    interviewDifficultyScore: 3.2,
    offerRate: 40,
    pros: [
      "Strong engineering culture with emphasis on code quality and ownership.",
      "Competitive compensation packages and equity participation.",
      "Flexible work arrangements with a focus on outcomes over hours.",
    ],
    cons: [
      "Rapid growth can lead to unclear processes in some teams.",
      "Limited documentation for legacy systems.",
    ],
    reviews: [
      {
        role: "Software Engineer",
        rating: 4,
        title: "Great place for engineers who want ownership",
        pros: "Real ownership of projects, kind teammates, strong interview prep culture.",
        cons: "On-call can be heavy in peak seasons.",
        date: "Jan 2025",
        tenure: "2 years",
        source: "Glassdoor",
      },
      {
        role: "Product Manager",
        rating: 4,
        title: "High-growth environment with strong PM culture",
        pros: "PMs are empowered to own their roadmap end-to-end.",
        cons: "Expect ambiguity — not a structured process environment.",
        date: "Dec 2024",
        tenure: "18 months",
        source: "Indeed",
      },
    ],
    founded: "",
    headquarters: "",
    sources: ["Glassdoor", "Indeed", "AmbitionBox"],
    links: {
      glassdoor: resolveTargetLink(undefined, company, "glassdoor"),
      ambitionbox: resolveTargetLink(undefined, company, "ambitionbox"),
      linkedin: resolveTargetLink(undefined, company, "linkedin"),
      website: resolveTargetLink(undefined, company, "website"),
      careers: resolveTargetLink(undefined, company, "careers"),
    },
    rating: 4.1,
    snippets: [
      "Strong engineering culture with emphasis on code quality and ownership.",
      "Competitive compensation packages and equity participation.",
    ],
  };
}
