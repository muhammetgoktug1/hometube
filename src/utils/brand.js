// Whether the top bar links to the project on GitHub: yes, unless the app was built with HOMETUBE_NO_GITHUB=1
// (→ NEXT_PUBLIC_HOMETUBE_NO_GITHUB, read when the app is built), for a home server that shouldn't link out.
export const GITHUB_LINK = process.env.NEXT_PUBLIC_HOMETUBE_NO_GITHUB !== "1";
