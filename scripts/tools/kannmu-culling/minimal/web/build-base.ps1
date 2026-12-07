param(
  [Parameter(Mandatory)][string]$Repo,
  [Parameter(Mandatory)][string]$Destination
)
$ErrorActionPreference = 'Stop'
$docs = Join-Path (Resolve-Path -LiteralPath $Repo).Path 'docs'
$dest = [IO.Path]::GetFullPath($Destination)
$docsPrefix = $docs.TrimEnd([IO.Path]::DirectorySeparatorChar) + [IO.Path]::DirectorySeparatorChar
if ($dest.Equals($docs, [StringComparison]::OrdinalIgnoreCase) -or $dest.StartsWith($docsPrefix, [StringComparison]::OrdinalIgnoreCase)) {
  throw 'The preview base may not be built into docs.'
}
$workspace = Join-Path ([IO.Path]::GetTempPath()) ('culling-shell-' + [guid]::NewGuid().ToString('N'))
$source = Join-Path $workspace 'source'
$culling = Join-Path $source 'tools/kannmu-culling'
$zh = Join-Path $culling 'zh'
$js = Join-Path $source 'js'
New-Item -ItemType Directory -Path $zh,$js | Out-Null
try {
  $folders = '_includes','_layouts','_data' | ForEach-Object { Join-Path $docs $_ }
  Copy-Item -LiteralPath $folders -Destination $source -Recurse
  Copy-Item -LiteralPath (Join-Path $docs 'tools/kannmu-culling/index.html') -Destination $culling
  Copy-Item -LiteralPath (Join-Path $docs 'tools/kannmu-culling/zh/index.html') -Destination $zh
  Copy-Item -LiteralPath (Join-Path $docs 'js/site-locale.js') -Destination $js
  $override = Join-Path $workspace 'private.yml'
  Set-Content -LiteralPath $override -Encoding utf8 -Value @'
url: 'http://127.0.0.1'
adsense_publisher: ''
adsense_auto_ads: false
plugins: [jekyll-seo-tag]
'@
  $configuration = (Join-Path $docs '_config.yml') + ',' + $override
  jekyll build --source $source --destination $dest --config $configuration
  if ($LASTEXITCODE -ne 0) { throw 'Private shell Jekyll build failed.' }
  Write-Output $dest
} finally {
  $actual = (Resolve-Path -LiteralPath $workspace).Path
  if ($actual -cne $workspace) { throw "Not removing unexpected temporary path: $actual" }
  Remove-Item -LiteralPath $actual -Recurse
}
