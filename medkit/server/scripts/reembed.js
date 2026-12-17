// Rebuilds the search text + embeddings of every stored medicine.
// Run after changing EMBED_PROVIDER or the search-text rules in services/ingest.js.
import { queryByUser, putItem } from "../src/db/repo.js";
import { embed } from "../src/ai/index.js";
import { buildSearchText } from "../src/services/ingest.js";
import { config, table } from "../src/config.js";

const meds = await queryByUser(table("medicines"), config.demoUserId);
for (const m of meds) {
  m.searchText = buildSearchText(m);
  m.embedding = await embed(m.searchText);
  m.embedProvider = config.embedProvider;
  await putItem(table("medicines"), m);
  console.log("✅", m.name, m.strength, `dims=${m.embedding.length}`);
}
console.log(`Done: ${meds.length} medicines re-embedded with ${config.embedProvider}`);
