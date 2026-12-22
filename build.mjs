import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { build as esbuild, transform } from "esbuild";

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

// app.js is bundled with its eager ./lib/*.js graph into dist/app.js so the
// browser fetches 1 release-stamped entry module instead of 25 separate files.
// Only the standalone SW-update helper remains a separate modulepreload.
const modulePreloads = [
  `    <link rel="modulepreload" href="app.js?v=${buildId}" />`,
  `    <link rel="modulepreload" href="lib/service-worker-update.js?v=${buildId}" />`
].join("\n");

// Only copy runtime assets actually referenced by index.html, styles.css,
// manifest.json, sw.js, and server.mjs (excluding multi-MB -source.png masters,
// legacy icons, and unused font families from Cloudflare Static Assets).
const RUNTIME_ASSETS = [
  "assets/fonts/schibsted-grotesk-latin-variable.woff2",
  "assets/fonts/atkinson-hyperlegible-next-latin-variable.woff2",
  "assets/fonts/atkinson-hyperlegible-next-latin-variable-italic.woff2",
  "assets/foodlog-portrait-logo.png",
  "assets/danys-palate-wordmark-light.webp",
  "assets/danys-palate-wordmark-dark-transparent.webp",
  "assets/ceramic-speckle-light.svg",
  "icons/foodlog-portrait-16.png",
  "icons/foodlog-portrait-32.png",
  "icons/foodlog-portrait.ico",
  "icons/foodlog-portrait-apple.png",
  "icons/foodlog-portrait-192.png",
  "icons/foodlog-portrait-512.png",
  "icons/foodlog-portrait-maskable-192.png",
  "icons/foodlog-portrait-maskable-512.png"
];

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

await cp(join(sourceRoot, "vendor"), join(outputRoot, "vendor"), { recursive: true });
for (const assetPath of RUNTIME_ASSETS) {
  const destination = join(outputRoot, assetPath);
  await mkdir(dirname(destination), { recursive: true });
  await cp(join(sourceRoot, assetPath), destination);
}

// Keep individual minified lib/*.js files available in dist/lib/ for tests and
// diagnostics while app.js itself is bundled for zero-waterfall production loads.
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

// styles.css (Design 1-3) ships inside a cascade layer. design4.css stays unlayered,
// so its rules win at any specificity without !important or selector stacking.
const [legacyStyles, currentStyles] = await Promise.all(
  ["styles.css", "design4.css"].map((filename) => readFile(join(sourceRoot, filename), "utf8"))
);
const styles = await transform(`@layer legacy {\n${legacyStyles}\n}\n${currentStyles}`, {
  loader: "css",
  minify: true,
  target: MINIFY_TARGETS
});
await writeFile(join(outputRoot, "styles.css"), styles.code);
await esbuild({
  entryPoints: [join(sourceRoot, "app.js")],
  bundle: true,
  format: "esm",
  minify: true,
  target: MINIFY_TARGETS,
  outfile: join(outputRoot, "app.js")
});

for (const filename of ["offline.html", "privacy.html", "manifest.json"]) {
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
