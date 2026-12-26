import { readFile, writeFile, mkdir } from "node:fs/promises";
import { askGroq } from "./groq.js";

const CACHE_FILE = "./data/commentary-bank.json";

const requiredWords = {
  "0": ["dot"],
  "1": ["single"],
  "2": ["two"],
  "3": ["three"],
  "4": ["four"],
  "6": ["six"],
  wicket: ["wicket"],
  wide: ["wide"],
  noball: ["no-ball"]
};

const commonWords = [
  "a", "the", "ball", "runs", "run", "is",
  "added", "recorded", "called", "another",
  "delivery", "for", "batting", "side",
  "to", "score", "scored", "one", "and"
];

let bank = {};

function validateBank(input) {
  const result = {};

  for (const [key, required] of Object.entries(requiredWords)) {
    const phrase = input?.[key];

    if (typeof phrase !== "string" || phrase.length > 90) {
      continue;
    }

    const words = phrase.toLowerCase().match(/[a-z-]+/g) || [];
    const allowed = new Set([...commonWords, ...required]);

    if (
      /^[a-zA-Z .!,-]+$/.test(phrase) &&
      words.every(word => allowed.has(word)) &&
      required.every(word => words.includes(word))
    ) {
      result[key] = phrase;
    }
  }

  return result;
}

export async function warmCommentaryBank() {
  try {
    bank = validateBank(
      JSON.parse(await readFile(CACHE_FILE, "utf8"))
    );

    if (Object.keys(bank).length === 9) {
      console.log("[AI] Commentary cache loaded");
      return;
    }
  } catch {
    // Generate a bank if no usable cache exists.
  }

  if (!process.env.GROQ_API_KEY) return;

  try {
    const prompt = `
      Generate one short factual cricket commentary sentence
      for each of these delivery outcomes.

      Return only a JSON object with these keys:
      "0", "1", "2", "3", "4", "6",
      "wicket", "wide", "noball".

      Required words per outcome:
      ${JSON.stringify(requiredWords)}

      Allowed additional words:
      ${JSON.stringify(commonWords)}

      Use only the required and allowed words.
      Do not invent speeds, locations, player names
      or additional events.
    `;

    const response = await askGroq(prompt);

    const parsed = JSON.parse(
      response.replace(/^```(?:json)?\s*/i, "")
              .replace(/\s*```$/, "")
              .trim()
    );

    bank = {
      ...bank,
      ...validateBank(parsed)
    };

    await mkdir("./data", { recursive: true });

    await writeFile(
      CACHE_FILE,
      JSON.stringify(bank, null, 2)
    );

    console.log(
      "[AI] Cached commentary categories:",
      Object.keys(bank).length
    );
  } catch (error) {
    console.warn("[AI] Using fallback commentary:", error.message);
  }
}

export function cachedCommentary(ball) {
  const key = ball.wicket
    ? "wicket"
    : ball.extraType === "wide"
      ? "wide"
      : ball.extraType === "no-ball"
        ? "noball"
        : String(ball.batRuns);

  const phrase = bank[key];

  if (!phrase) return null;

  const extra = ball.extraType
    ? ` Extras: ${ball.extraRuns}. Batting runs: ${ball.batRuns}.`
    : "";

  return `${ball.batter}: ${phrase}${extra}`;
}