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
//
// Two more kinds of name cost the same, so they go too: an exported table of
// numbers (`game.PITCH.BALL` becomes 0), and the property names in OWN.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { minify } from "terser";

const from = new URL("../src/embeddedjs/", import.meta.url);
const to = new URL("min/", from);

const EXPORT = /^export (async function|function|const|let) (\w+)/gm;
const IMPORT_NAMES = /^import \{([^}]*)\} from "(\w+)"/gm;
const IMPORT_ALL = /^import \* as (\w+) from "(\w+)"/gm;

// Exported tables of plain numbers: `export const EV = { ASK_OUT: 1 };`
const TABLE = /^export (const (\w+) = (\{(?: \w+: \d+,?)+ \});)/gm;

// Our own property names, each made one letter. Never one that is sent, saved,
// looked up by a string, or known to the engine: those must keep their names.
const OWN = [
	"balls", "strikes", "outs", "inningsPitched", "batterOpen", "pitchedThisInning", "batting", "fieldedYet", "batted",
	"pitch", "days", "items", "drain", "hold", "slide", "sweep", "anim", "idle",
	"paper", "ink", "fill", "warn", "error", "muted", "track",
	"status", "row", "sentence", "sentenceSmall", "letter", "menu", "contentW", "ruleY", "bar", "prompt", "wide",
];

const files = readdirSync(from).filter((f) => f.endsWith(".js"));
const source = {};
for (const file of files) source[file] = readFileSync(new URL(file, from), "utf8");
// `b` in link.js is a message from Dugout Relief: a name in OWN would read as nothing.
const sent = source["link.js"].match(new RegExp(`\\bb\\.(${OWN.join("|")})\\b`));
if (sent) throw new Error(`link.js reads ${sent[0]}, a name in OWN`);
const moduleOf = (file) => (file.startsWith("shape-") ? "shape" : file.replace(".js", "")); // two watches, one module

// 0 is a, 25 is z, 26 is aa.
const letters = (n) => (n > 25 ? letters(Math.floor(n / 26) - 1) : "") + String.fromCharCode(97 + (n % 26));

const tables = {}; // module: { name: its source }
for (const file of files) {
	source[file] = source[file].replace(TABLE, (_all, plain, name, table) => {
		(tables[moduleOf(file)] ??= {})[name] = table;
		return plain; // no longer exported
	});
}

// OWN's letters: all but the properties already one letter long (a box's x, y,
// w and h; a request's and a saved game's fields).
const props = {};
{
	const free = [..."acdefgiklqzABCDEFGHIJKLMNOPQRSTUVWXYZ_$"];
	if (free.length < OWN.length) throw new Error("more names in OWN than free letters");
	OWN.forEach((name, i) => (props[`$${name}`] = free[i]));
	const taken = Object.values(source).join("\n").replace(/\/\/.*/g, "").match(/(?<=\w[.])[acdefgiklqzA-Z_$](?![\w$.])/g)?.filter((l) => l !== "C" && l !== "F");
	if (taken?.length) throw new Error(`a property here is already called ${taken}`);
}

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
		js = js.replace(new RegExp(`(?<![\\w.])${ns}\\.(\\w+)`, "g"), (all, name) => (tables[mod]?.[name] ? `(${tables[mod][name]})` : name === "js" ? all : `${ns}.${shortOf(mod, name)}`)); // "game.js": a comment
	}
	return list.length ? `${js}\nexport { ${list.join(", ")} };\n` : js;
}

mkdirSync(to, { recursive: true });
for (const file of files) {
	const { code } = await minify(shorten(file), {
		module: true,
		ecma: 2020,
		compress: { passes: 3 },
		mangle: { properties: { builtins: true, regex: new RegExp(`^(${OWN.join("|")})$`) } },
		nameCache: { props: { props } },
	});
	writeFileSync(new URL(file, to), code);
}
