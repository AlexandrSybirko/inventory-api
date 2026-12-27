import { app } from "./app.js";
import { runMigrations } from "./db/index.js";

runMigrations();

const port = Number(process.env.PORT ?? 3000);

app.listen(port, () => {
  console.log(`inventory-api listening on port ${port}`);
});
