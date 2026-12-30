// Each approved asset is pinned to a release and a digest, not a filename pattern.
export const approved = [{
  repo: "crossplay-backgammon",
  tag: "v0.1.0",
  name: "firmware-sticky-full.bin",
  size: 7564576,
  digest: "sha256:02f7e32a2bc349ad906f22caef42dc4f0f0c7c141e1010b02a9dd815f8524dac",
  offset: 0,
  source: "https://github.com/Knipsknirps/crossplay-backgammon/blob/v0.1.0/docs/install.md"
}, {
  repo: "Sticky-Zork",
  tag: "v0.2.0",
  name: "sticky-zork-standalone.bin",
  size: 33554432,
  digest: "sha256:bb4cb6e306cbaf1d475f0b8ebea070544720d6ec69940ab882e89d91ddcca140",
  offset: 0,
  source: "https://github.com/Knipsknirps/Sticky-Zork/releases/tag/v0.2.0"
}, {
  repo: "Sticky-Zork",
  tag: "v0.2.1",
  name: "sticky-zork-standalone.bin",
  size: 33554432,
  digest: "sha256:b70d0284728e98ab7ee56934cecae7e5609e1e5c8fa585b0ccb2ccbea9e30559",
  offset: 0,
  source: "https://github.com/Knipsknirps/Sticky-Zork/releases/tag/v0.2.1"
}, {
  repo: "Sticky-Backgammon",
  tag: "v0.2.0",
  name: "sticky_backgammon.bin",
  size: 473936,
  digest: "sha256:a8723c520111feb7523136aed2ebced3de3c8af81f7f02a03767e3195d208a14",
  offset: 0,
  source: "https://github.com/Knipsknirps/Sticky-Backgammon/releases/tag/v0.2.0"
}];

export function idOf(asset) {
  return `${asset.repo}/${asset.tag}/${asset.name}`;
}

export function approvedAsset(id) {
  return approved.find(asset => idOf(asset) === id);
}

export function matchAsset(repo, tag, asset) {
  const entry = approvedAsset(`${repo}/${tag}/${asset.name}`);
  return entry && entry.size === asset.size && entry.digest === asset.digest ? entry : null;
}
