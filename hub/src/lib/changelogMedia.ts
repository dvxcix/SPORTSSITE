export const isChangelogVideo = (url:string) => /\.mp4$/i.test(url.split(/[?#]/,1)[0])

/** Local announcement videos ship a same-name PNG for motion/accessibility
 * and image-only native clients. Existing screenshots keep their exact URL. */
export function changelogStillUrl(url:string) {
 const image=url.replace(/(\/images\/changelog\/sportsbooks-25-20261203)\.(?:webp|gif)(?=[?#]|$)/i,'$1.png')
 return image.replace(/(\/images\/changelog\/[^?#]+)\.mp4(?=[?#]|$)/i,'$1.png')
}
