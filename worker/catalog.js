import { idOf, matchAsset } from "./firmware.js";

const headers = {
  "User-Agent": "sticky-web-flasher",
  "Accept": "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28"
};

async function pages(url, fetcher) {
  const results = [];
  for (let page = 1; page <= 100; page++) {
    const response = await fetcher(`${url}${url.includes("?") ? "&" : "?"}per_page=100&page=${page}`, { headers });
    if (!response.ok) throw new Error(`GitHub API: ${response.status}`);
    const entries = await response.json();
    if (!Array.isArray(entries)) throw new Error("Unexpected GitHub API response");
    results.push(...entries);
    if (entries.length < 100) return results;
  }
  throw new Error("GitHub API pagination limit reached");
}

export async function catalog(fetcher = fetch) {
  const repos = await pages("https://api.github.com/users/Knipsknirps/repos?type=owner", fetcher);
  const firmware = [];
  for (const repo of repos) {
    const releases = await pages(`https://api.github.com/repos/Knipsknirps/${encodeURIComponent(repo.name)}/releases`, fetcher);
    for (const release of releases) {
      if (release.draft) continue;
      for (const asset of release.assets || []) {
        if (!asset.name.toLowerCase().endsWith(".bin")) continue;
        const info = matchAsset(repo.name, release.tag_name, asset);
        if (!info) continue;
        firmware.push({
          id: idOf({ repo: repo.name, tag: release.tag_name, name: asset.name }),
          repository: repo.name, release: release.tag_name, name: asset.name,
          prerelease: release.prerelease, size: asset.size, digest: asset.digest,
          releaseUrl: release.html_url, approved: true,
          offset: info.offset
        });
      }
    }
  }
  return firmware;
}
