import "dotenv/config";
import { createApp } from "./app.js";
import { openDatabase } from "./database.js";

const db = openDatabase();
const app = createApp({ db });
const port = Number(process.env.PORT || 3001);
const host = process.env.HOST || "0.0.0.0";

app.listen(port, host, () => {
  console.log(`Sumrea API listening on http://${host}:${port}`);
});
