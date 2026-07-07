import "dotenv/config";
import { importInventoryFromFile } from "../src/services/supermarket-inventory.js";
import { disconnectDb } from "../src/db/client.js";

async function main() {
  const count = await importInventoryFromFile();
  console.log(`Imported ${count} supermarket products.`);
  await disconnectDb();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
