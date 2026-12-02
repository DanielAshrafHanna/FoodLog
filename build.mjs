import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { transform } from "esbuild";

const sourceRoot = resolve(import.meta.dirname);
const outputRoot = join(sourceRoot, "dist");
const releaseChannel = String(process.env.RELEASE_CHANNEL ?? "Main").trim() || "Main";

function getBuildId() {
  const supplied = String(process.env.BUILD_ID ?? "").trim();
  if (supplied) return supplied.slice(0, 12);
  try {
    const gitOptions = {
      cwd: sourceRoot,
      encoding: "utf8"
    };
    const sha = execFileSync("git", ["rev-parse", "--short=7", "HEAD"], gitOptions).trim();
    const dirty = execFileSync(
      "git",
      ["status", "--porcelain", "--untracked-files=no"],
      gitOptions
    ).trim();
    return dirty ? `${sha}-dev-${Date.now().toString(36).slice(-5)}` : sha;
  } catch {
    return "local";
  }
}

const buildId = getBuildId();
const builtAt = String(process.env.BUILD_TIMESTAMP ?? new Date().toISOString());

// Discover the eager graph before the browser downloads app.js. All of these
// modules are already required for the first render; lazy imports stay lazy.
const eagerModules = new Set();
async function discoverModules(filename) {
  if (eagerModules.has(filename)) return;
  eagerModules.add(filename);
  const source = await readFile(join(sourceRoot, filename), "utf8");
  for (const match of source.matchAll(/\bimport\s+(?:[^;]*?\s+from\s+)?['"]([^'"]+)['"]/g)) {
    if (!match[1].startsWith(".")) continue;
    const dependency = join(filename.slice(0, filename.lastIndexOf("/") + 1), match[1]);
    await discoverModules(dependency);
  }
}
await discoverModules("app.js");
await discoverModules("lib/service-worker-update.js");
const modulePreloads = [...eagerModules].map(filename =>
  `    <link rel="modulepreload" href="${filename}${filename === "app.js" ? `?v=${buildId}` : ""}" />`
).join("\n");

function stamp(source) {
  return source
    .replaceAll("__BUILD_ID__", buildId)
    .replaceAll("__RELEASE_CHANNEL__", releaseChannel)
    .replaceAll("__BUILT_AT__", builtAt);
}

const MINIFY_TARGETS = ["es2022", "safari16", "chrome107"];

async function writeMinified(sourcePath, outputPath, loader) {
  const source = await readFile(sourcePath, "utf8");
  const { code } = await transform(source, { loader, minify: true, target: MINIFY_TARGETS });
  await writeFile(outputPath, code);
}

await rm(outputRoot, { recursive: true, force: true });
await mkdir(outputRoot, { recursive: true });

for (const directory of ["assets", "icons", "vendor"]) {
  await cp(join(sourceRoot, directory), join(outputRoot, directory), { recursive: true });
}

await mkdir(join(outputRoot, "lib"), { recursive: true });
for (const entry of await readdir(join(sourceRoot, "lib"), { withFileTypes: true })) {
  const srcPath = join(sourceRoot, "lib", entry.name);
  const outPath = join(outputRoot, "lib", entry.name);
  if (entry.isFile() && entry.name.endsWith(".js")) {
    await writeMinified(srcPath, outPath, "js");
  } else {
    await cp(srcPath, outPath, { recursive: true });
  }
}

await writeMinified(join(sourceRoot, "styles.css"), join(outputRoot, "styles.css"), "css");
await writeMinified(join(sourceRoot, "app.js"), join(outputRoot, "app.js"), "js");

for (const filename of ["offline.html", "manifest.json"]) {
  await cp(join(sourceRoot, filename), join(outputRoot, filename));
}

for (const filename of ["index.html", "sw.js"]) {
  const source = await readFile(join(sourceRoot, filename), "utf8");
  const stamped = stamp(source).replace("__MODULE_PRELOADS__", modulePreloads);
  if (stamped.includes("__BUILD_ID__") || stamped.includes("__BUILT_AT__")) {
    throw new Error(`${filename} still contains an unstamped release placeholder.`);
  }
  const output = filename === "sw.js"
    ? (await transform(stamped, { loader: "js", minify: true, target: MINIFY_TARGETS })).code
    : stamped;
  await writeFile(join(outputRoot, filename), output);
}

await writeFile(
  join(outputRoot, "release.json"),
  `${JSON.stringify({ channel: releaseChannel, buildId, builtAt }, null, 2)}\n`
);

console.log(`Built dist/ for ${releaseChannel} · ${buildId} at ${builtAt}.`);
