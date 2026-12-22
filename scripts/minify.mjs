// The watch loads its whole bundle into RAM, names included: a local variable
// name costs as much as a property's. Shortening them saves about 9 KB of the
// 121 KB a Pebble Time 2 app gets. The manifest builds from what this writes.
//
// Each module on its own, not one bundle: a module's top-level names sit on the
// engine's small stack while it loads, and all of them at once overflow it.
//
// What a module exports is a name in RAM too, about 20 bytes and its letters.
// So each module exports a, b, c... instead, and all of them share a few. That
// takes `export` in front of one declaration at a time, and imports written
// `import * as x from "y"` or `import { a, b } from "y"`.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { minify } from "terser";

const from = new URL("../src/embeddedjs/", import.meta.url);
const to = new URL("min/", from);

const EXPORT = /^export (async function|function|const|let) (\w+)/gm;
const IMPORT_NAMES = /^import \{([^}]*)\} from "(\w+)"/gm;
const IMPORT_ALL = /^import \* as (\w+) from "(\w+)"/gm;

const files = readdirSync(from).filter((f) => f.endsWith(".js"));
const source = {};
for (const file of files) source[file] = readFileSync(new URL(file, from), "utf8");
const moduleOf = (file) => (file.startsWith("shape-") ? "shape" : file.replace(".js", "")); // two watches, one module

// 0 is a, 25 is z, 26 is aa.
const letters = (n) => (n > 25 ? letters(Math.floor(n / 26) - 1) : "") + String.fromCharCode(97 + (n % 26));

const short = {}; // module: { name: letters }
for (const file of files) {
	short[moduleOf(file)] ??= {};
	const names = short[moduleOf(file)];
	for (const m of source[file].matchAll(EXPORT)) names[m[2]] ??= letters(Object.keys(names).length);
}

function shortOf(mod, name) {
	if (!short[mod][name]) throw new Error(`${mod} doesn't export ${name}`);
	return short[mod][name];
}

function shorten(file) {
	const list = [];
	let js = source[file].replace(EXPORT, (_all, kind, name) => {
		list.push(`${name} as ${shortOf(moduleOf(file), name)}`);
		return `${kind} ${name}`;
	});
	if (/^export /m.test(js)) throw new Error(`${file}: an export this can't shorten`);
	js = js.replace(IMPORT_NAMES, (all, names, mod) => {
		if (!short[mod]) return all;
		const each = names.split(",").map((n) => `${shortOf(mod, n.trim())} as ${n.trim()}`);
		return `import { ${each.join(", ")} } from "${mod}"`;
	});
	for (const [, ns, mod] of source[file].matchAll(IMPORT_ALL)) {
		if (!short[mod]) continue;
		js = js.replace(new RegExp(`(?<![\\w.])${ns}\\.(\\w+)`, "g"), (all, name) => (name === "js" ? all : `${ns}.${shortOf(mod, name)}`)); // "game.js": a comment
	}
	return list.length ? `${js}\nexport { ${list.join(", ")} };\n` : js;
}

mkdirSync(to, { recursive: true });
for (const file of files) {
	const { code } = await minify(shorten(file), {
		module: true,
		ecma: 2020,
		compress: { passes: 3 },
	});
	writeFileSync(new URL(file, to), code);
}
