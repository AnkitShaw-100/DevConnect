// Seeds corpus content (Milestone 9, dataset Role 1). ADDITIVE and separate
// from the base seed (prisma/seed.mjs), so the base demo data and its exact
// row counts stay intact. Idempotent: ingestCorpus upserts by a stable id.
//
// Run with:
//   npm run db:seed:corpus                 # uses the committed sample
//   CORPUS_FILE=path/to/export.json npm run db:seed:corpus   # your Colab export
//
// Export format (see doc/corpus-import.md): a JSON object with a `records`
// array, each { externalId, subreddit, author, authorName?, title?, content,
// type?, createdAt?, score? }. A bare top-level array also works.
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { prisma } from "../src/lib/db.js";
import { ingestCorpus } from "../src/server/services/corpus.js";

const here = dirname(fileURLToPath(import.meta.url));
const DEFAULT_FILE = resolve(here, "seed-data/corpus-sample.json");

async function main() {
  const file = process.env.CORPUS_FILE ? resolve(process.env.CORPUS_FILE) : DEFAULT_FILE;
  const parsed = JSON.parse(await readFile(file, "utf8"));
  const records = Array.isArray(parsed) ? parsed : parsed.records;

  if (!Array.isArray(records)) {
    throw new Error(`No records found in ${file} (expected an array or { records: [...] }).`);
  }

  const result = await ingestCorpus(records);
  console.log(
    `Corpus ingested from ${file}:\n` +
      `  ${result.ingested}/${result.records} records -> posts, ` +
      `${result.users} authors, ${result.tags} topic tags.`
  );
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
