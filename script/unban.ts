import { db } from "../server/db";
import { bannedIps } from "../shared/schema";

async function main() {
  console.log("Clearing all banned IPs...");
  await db.delete(bannedIps);
  console.log("Done!");
}

main().catch(console.error);
