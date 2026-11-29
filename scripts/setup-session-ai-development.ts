import { readFile } from "node:fs/promises";
import { assertDatabaseConnection, runtimeMode } from "../server/environment/policy";

// Explicit development-only provisioning. Never imported by the app or a deployment build.
if (runtimeMode()!=="development") throw new Error("A estrutura de áudio só pode ser preparada aqui no banco Development.");
const connection=process.env.DATABASE_URL;
if (!connection) throw new Error("Banco Development não configurado.");
assertDatabaseConnection(connection);
const {neonSql}=await import("../server/db");
const identity=await neonSql("SELECT current_database() AS name");
if (identity[0]?.name!==process.env.DEV_DATABASE_NAME) throw new Error("Destino Development não confirmado.");
const migration=await readFile(new URL("../migrations/0029_session_ai.sql",import.meta.url),"utf8");
const statements=migration.split(";").map(s=>s.trim()).filter(Boolean);
await neonSql.transaction(statements.map(statement=>neonSql(statement)));
console.log("Estrutura auxiliar de áudio e IA preparada no banco Development; nenhum dado oficial foi alterado.");
