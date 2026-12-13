import model from "../data/assistant-intents.json";

// Same binary trigram cosine as services/portfolio_intent.py. Only public
// facts are available locally. Ambiguous questions go to the full index.
const ignored = new Set(model.ignore.split(" "));
function features(text) {
  const grams = new Set();
  for (const word of text.toLowerCase().match(/[a-z0-9]+/g) || []) {
    if (ignored.has(word)) continue;
    const padded = "^" + word + "$";
    for (let i = 0; i < word.length; i++) grams.add(padded.slice(i, i + 3));
  }
  return grams;
}

const examples = Object.entries(model.examples).map(([label, rows]) => [label, rows.map(features)]);
export function classify(text) {
  const query = features(text);
  if (!query.size) return null;
  const scores = examples.map(([label, rows]) => {
    let best = 0;
    for (const row of rows) {
      if (!row.size) continue;
      let common = 0;
      for (const gram of row) if (query.has(gram)) common++;
      best = Math.max(best, common / Math.sqrt(row.size * query.size));
    }
    return { label, best };
  });
  const [first, second] = scores.sort((a, b) => b.best - a.best);
  return first.best >= model.threshold && first.best - second.best >= model.margin ? first.label : null;
}

const sections = {
  "current-role": ["current-role"], location: ["location"], duties: ["duties"],
  education: ["education-1"], introduction: ["profile", "current-role"],
};

export function publicReply(intent) {
  const sources = sections[intent]?.map(key => model.records[key]);
  if (!sources?.every(Boolean)) return null;
  return { answer: sources.map(s => s.text).join("\n\n"), sources };
}
