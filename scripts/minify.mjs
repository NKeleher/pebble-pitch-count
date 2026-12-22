// The watch loads its whole bundle into RAM, names included: a local variable
// name costs as much as a property's. Shortening them saves about 9 KB of the
// 121 KB a Pebble Time 2 app gets. The manifest builds from what this writes.
//
// Each module on its own, not one bundle: a module's top-level names sit on the
// engine's small stack while it loads, and all of them at once overflow it.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { minify } from "terser";

const from = new URL("../src/embeddedjs/", import.meta.url);
const to = new URL("min/", from);

mkdirSync(to, { recursive: true });
for (const file of readdirSync(from).filter((f) => f.endsWith(".js"))) {
	const { code } = await minify(readFileSync(new URL(file, from), "utf8"), {
		module: true,
		ecma: 2020,
		compress: { passes: 3 },
	});
	writeFileSync(new URL(file, to), code);
}
