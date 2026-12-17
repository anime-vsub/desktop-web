import { C_URL } from "src/constants"

/**
 * Login happens on the real site: the extension's background fetch
 * shares the browser cookie store with it, so a custom login form is
 * pointless. Open the site's own login page in a new tab instead.
 */
export function openLoginTab(): void {
  window.open(`${C_URL}/account/login`, "_blank", "noopener")
}
