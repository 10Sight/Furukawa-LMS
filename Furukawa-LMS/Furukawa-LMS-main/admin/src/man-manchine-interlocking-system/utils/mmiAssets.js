const assetModules = import.meta.glob('../public/**/*.{png,jpg,jpeg,svg,webp}', {
  eager: true,
  import: 'default',
});

const ASSET_MAP = Object.fromEntries(
  Object.entries(assetModules).map(([key, url]) => [
    key.replace(/^\.\.\/public/, ''),
    url,
  ])
);

export function getMmiAssetUrl(publicPath) {
  return ASSET_MAP[publicPath] || publicPath;
}
