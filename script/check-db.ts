import { db } from "../server/db";
import { autoTasks } from "../shared/schema";
import { eq, desc } from "drizzle-orm";

async function main() {
  const tasks = await db.select().from(autoTasks).orderBy(desc(autoTasks.id)).limit(10);
  for (const t of tasks) {
    console.log(`Task ${t.id}: status=${t.status}, error=${t.errorMessage}`);
  }
}

main().catch(console.error);
