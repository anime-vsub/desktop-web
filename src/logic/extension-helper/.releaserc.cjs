/**
 * @type {import('semantic-release').GlobalConfig}
 */
module.exports = {
  branches: ["main"],
  tagFormat: "v${version}",
  plugins: [
    "@semantic-release/commit-analyzer",
    "@semantic-release/release-notes-generator",
    [
      "@semantic-release/changelog",
      {
        changelogFile: "CHANGELOG.md",
      },
    ],
    [
      "@semantic-release/exec",
      {
        prepareCmd:
          "node scripts/bump-version.mjs ${nextRelease.version} && bun install --lockfile-only && bun run pack",
        publishCmd:
          "cd npm && npm publish --provenance --access public || echo \"::warning::npm publish failed, continuing without blocking release\"",
      },
    ],
    [
      "@semantic-release/git",
      {
        assets: [
          "CHANGELOG.md",
          "package.json",
          "bun.lock",
          "manifest-v2/package.json",
          "manifest-v3/package.json",
          "npm/package.json",
        ],
        message:
          "chore(release): ${nextRelease.version} [skip ci]\n\n${nextRelease.notes}",
      },
    ],
    [
      "@semantic-release/github",
      {
        assets: [
          { path: "manifest-v2/mv2-extension.zip", label: "AnimeVsub Helper MV2 (zip)" },
          { path: "manifest-v2/mv2-extension.crx", label: "AnimeVsub Helper MV2 (crx)" },
          { path: "manifest-v2/mv2-extension.xpi", label: "AnimeVsub Helper MV2 (xpi)" },
          { path: "manifest-v3/mv3-extension.zip", label: "AnimeVsub Helper MV3 (zip)" },
          { path: "manifest-v3/mv3-extension.crx", label: "AnimeVsub Helper MV3 (crx)" },
          { path: "manifest-v3/mv3-extension.xpi", label: "AnimeVsub Helper MV3 (xpi)" },
        ],
      },
    ],
  ],
}
