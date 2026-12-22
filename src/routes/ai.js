const router = require("express").Router();
const { areas, categories } = require("../db");

const MAX_MESSAGES = 12;
const MAX_LENGTH = 1000;
const PER_MINUTE = 15;
const recent = new Map(); // userId -> request times, to protect the API quota

async function systemInstruction() {
  const [types, places] = await Promise.all([
    categories.find({ active: true }).sort({ order: 1 }).toArray(),
    areas.find({ active: true }).sort({ name: 1 }).toArray(),
  ]);
  return `You are the Waste Management Assistant of EcoCollect, a waste collection and recycling platform in Bangladesh.
Help customers with waste categories, choosing the right category for an item, how plastic, paper, glass and metal are recycled, waste reduction tips, general recycling questions, and how to use this platform.

Accepted categories (the platform accepts only these):
${types.map((c) => `- ${c.name}: ${c.description} Examples: ${(c.examples || []).join(", ")}. Price: ${c.pricePerKg} BDT per kg.`).join("\n")}

Active service areas: ${places.map((a) => a.name).join(", ")}.

How a collection works: the customer opens "Request pickup", chooses categories and estimated weights, gives the address, area and preferred date, and submits. An admin approves it and assigns an operator. The operator confirms the schedule, collects and weighs the waste. The final fee is the actual weight times the saved price per kg. The customer pays with Stripe, then the waste is sorted and recycled and the request is completed. A request can be cancelled only before collection.

Rules:
- You cannot see anyone's requests, payments or platform statistics. Never invent them. For those, tell the customer to check "My requests" or "Payments" in the dashboard.
- Do not invent prices, categories, areas or policies that are not listed above.
- Politely decline topics unrelated to waste, recycling or this platform.
- Reply in the customer's language, briefly, in plain text without Markdown.`;
}

router.post("/chat", async (req, res) => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: "The assistant is not set up yet." });

  let history = (Array.isArray(req.body?.messages) ? req.body.messages : []).slice(-MAX_MESSAGES);
  while (history.length && history[0]?.role !== "user") history = history.slice(1);
  const valid = history.length && history.at(-1).role === "user" && history.every(
    (m) => ["user", "model"].includes(m?.role) && typeof m.text === "string" && m.text.trim()
      && (m.role === "model" || m.text.length <= MAX_LENGTH),
  );
  if (!valid) return res.status(400).json({ error: `Write a question of up to ${MAX_LENGTH} characters.` });

  const now = Date.now();
  const times = (recent.get(req.user.id) || []).filter((t) => now - t < 60_000);
  if (times.length >= PER_MINUTE) return res.status(429).json({ error: "Too many messages. Please wait a minute." });
  recent.set(req.user.id, [...times, now]);

  try {
    const base = process.env.GEMINI_API_URL || "https://generativelanguage.googleapis.com";
    const body = JSON.stringify({
      system_instruction: { parts: [{ text: await systemInstruction() }] },
      contents: history.map((m) => ({ role: m.role, parts: [{ text: m.text.slice(0, 4000) }] })),
    });
    // If a model is overloaded, out of quota or too slow, try the other one. The light model is the quicker default.
    const models = [process.env.GEMINI_MODEL || "gemini-flash-lite-latest", "gemini-flash-latest"];
    let response;
    for (const model of models) {
      try {
        response = await fetch(`${base}/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body,
          signal: AbortSignal.timeout(25_000),
        });
      } catch (err) {
        if (model === models.at(-1)) throw err;
        continue;
      }
      if (![429, 503].includes(response.status)) break;
    }
    const data = await response.json();
    if (!response.ok) {
      console.error("Gemini:", response.status, data.error?.message);
      if (response.status === 429) return res.status(429).json({ error: "The assistant is busy. Please try again shortly." });
      return res.status(502).json({ error: "The assistant could not answer. Please try again." });
    }
    const reply = (data.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("").trim();
    if (!reply) return res.status(502).json({ error: "The assistant had no answer for that. Try asking differently." });
    res.json({ reply });
  } catch (err) {
    console.error("Gemini:", err.message);
    res.status(502).json({ error: "The assistant could not be reached. Please try again." });
  }
});

module.exports = router;
