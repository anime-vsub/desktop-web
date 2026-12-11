import { getHostCurl } from "src/constants"

import { redirectOldDomainCDN } from "./redirectOldDomainCDN"

function hostUrlImageRegex(): RegExp {
  return new RegExp(
    "https?:\\/\\/([^/]+.)?" + getHostCurl() + "(?=(?:\\:\\d+)?\\/)",
    "i"
  )
}

export function removeHostUrlImage(url: string): string {
  return redirectOldDomainCDN(url).replace(hostUrlImageRegex(), "$1$@")
}
export function addHostUrlImage(url: string): string {
  // for old data from database
  return redirectOldDomainCDN(url).replace(
    /^([^/]+.)?\$@(:\d+)?(?=\/)/,
    "https:" + "//$1" + getHostCurl() + "$2"
  )
}
