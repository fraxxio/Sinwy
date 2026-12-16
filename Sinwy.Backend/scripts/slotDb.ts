import appConfig from "@config";
import { SQL } from "bun";
import { assertSlotDatabase, parseSlot } from "../../scripts/agents/slots";
import { assertLocalDev } from "./assertLocalDev";

assertLocalDev("reset a slot database");

const slot = parseSlot(process.env["SINWY_SLOT"]);
assertSlotDatabase(slot, appConfig.POSTGRES_DB);

// a database can't be dropped while connected to it
const sql = new SQL(appConfig.DB_URL, { database: "postgres" });
const database = `"${appConfig.POSTGRES_DB}"`;

await sql.unsafe(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
await sql.unsafe(`CREATE DATABASE ${database}`);
await sql.close();

console.log(`Slot ${slot} database ${appConfig.POSTGRES_DB} is empty`);
