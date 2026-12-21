/**
 * Minimum animevsub-helper version the app can run with.
 *
 * Keep in sync with the release tag on
 * https://github.com/anime-vsub/extension-animevsub-helper. The gate in
 * MainLayout compares against this value, and the install screen prints it,
 * so a single source avoids the two drifting apart.
 */
export const REQUIRED_EXTENSION_VERSION = "1.2.1"
