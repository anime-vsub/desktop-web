import fs from "node:fs"

const version = process.argv[2]

if (!version) {
  console.error("Usage: node scripts/bump-version.mjs <version>")
  process.exit(1)
}

const files = [
  "package.json",
  "manifest-v2/package.json",
  "manifest-v3/package.json",
  "npm/package.json",
]

for (const file of files) {
  const json = JSON.parse(fs.readFileSync(file, "utf8"))
  json.version = version
  fs.writeFileSync(file, JSON.stringify(json, null, 2) + "\n")
  console.log(`bumped ${file} -> ${version}`)
}
