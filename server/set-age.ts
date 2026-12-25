// Korekta wieku przez administratora: npm run set-age -- adres@email 19
import { adminSetAge, close } from "./db.ts";
import { openDatabase } from "./mongo.ts";

const [email, ageText] = process.argv.slice(2);
const age = Number(ageText);
if (!email || !Number.isInteger(age) || age < 13 || age > 120) {
  console.error("Użycie: npm run set-age -- adres@email 19");
  process.exit(1);
}
await openDatabase();
console.log(await adminSetAge({ email }, age) ? "Zapisano." : "Nie ma takiego konta.");
await close();
process.exit(0);
