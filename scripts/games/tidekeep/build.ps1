# Run with PowerShell 7 from the site root. Temporary negatives are kept out of the repo.
param(
    [string]$Blender = 'D:\Software\Blender\blender.exe',
    [string]$Source = 'D:\Data\OneDrive\Projects\white-vault\artifacts\blender_arch'
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$root = if ($env:KANNMU_LOCAL_ROOT) { $env:KANNMU_LOCAL_ROOT } else { Join-Path (Get-Location) 'local' }
$local = Join-Path $root 'games/tidekeep'
$native = Join-Path $local 'Tidekeep.blend'
$work = Join-Path $env:TEMP ('tidekeep-' + [guid]::NewGuid())
$parts = Join-Path $work 'parts'
$frames = Join-Path $work 'frames'
$python = @('--python-exit-code','1','-P')
New-Item -Type Directory -Force -Path $local,$parts,$frames | Out-Null
Write-Output "Render scratch $work"
& $Blender -b --factory-startup @python "$PSScriptRoot/extract.py" -- $Source $parts
& $Blender -b --factory-startup @python "$PSScriptRoot/castle.py" -- $parts $native
& $Blender -b $native @python "$PSScriptRoot/audit.py" -- $parts
& $Blender -b $native @python "$PSScriptRoot/render.py" -- $frames 3072 48 poster
$detail = @('wall','crown','north','sound','moon','lookout','rock','sail','skiff')
$survey = Get-Content -LiteralPath "$frames/survey.json" -Raw | ConvertFrom-Json -AsHashtable
$rest = $survey.Keys | Where-Object { $_ -notin $detail }
& $Blender -b $native @python "$PSScriptRoot/render.py" -- $frames 5120 24 @rest
& $Blender -b $native @python "$PSScriptRoot/render.py" -- $frames 5120 32 @detail
python -B "$PSScriptRoot/pack.py" $frames
python -B scripts/site/catalog/covers.py --out $work tidekeep
Copy-Item -LiteralPath "$work/tidekeep.webp" -Destination src/assets/catalog/tidekeep.webp -Force
python -B scripts/site/release/asset-versions.py --write
node --test "$PSScriptRoot/routes.test.mjs"
$resolved = (Resolve-Path -LiteralPath $work).Path
if ((Split-Path $resolved -Parent) -eq (Resolve-Path -LiteralPath $env:TEMP).Path -and
    (Split-Path $resolved -Leaf) -match '^tidekeep-[a-f0-9-]{36}$') {
    Remove-Item -LiteralPath $resolved -Recurse -Force
}
