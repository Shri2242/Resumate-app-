/**
 * Decoupled JSON parser utility for parsing AI model responses.
 *
 * Scopes out markdown code blocks/fences and extracts nested JSON arrays
 * or objects from raw text streams.
 */

/**
 * Extract the first JSON object or array from a model response that may contain
 * markdown code fences or conversational prose.
 */
export function extractJson<T = unknown>(text: string): T {
  if (!text) throw new Error("Empty AI response");

  // Strip markdown code fences if present
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;

  // Try direct parse first
  try {
    return JSON.parse(candidate.trim()) as T;
  } catch {
    // Fall through to manual brace balancer
  }

  // Locate the first candidate starting character ({ or [)
  const startObj = candidate.indexOf("{");
  const startArr = candidate.indexOf("[");
  let start = -1;

  if (startObj === -1) start = startArr;
  else if (startArr === -1) start = startObj;
  else start = Math.min(startObj, startArr);

  if (start === -1) throw new Error("No JSON found in AI response");

  const open = candidate[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inStr = false;
  let escape = false;

  // Balancing scanner to extract complete JSON structure
  for (let i = start; i < candidate.length; i++) {
    const c = candidate[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (c === "\\") {
      escape = true;
      continue;
    }
    if (c === '"') {
      inStr = !inStr;
    }
    if (inStr) continue;

    if (c === open) {
      depth++;
    } else if (c === close) {
      depth--;
      if (depth === 0) {
        const slice = candidate.slice(start, i + 1);
        return JSON.parse(slice) as T;
      }
    }
  }

  throw new Error("Incomplete JSON in AI response");
}
