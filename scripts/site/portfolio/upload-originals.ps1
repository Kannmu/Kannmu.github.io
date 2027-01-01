<#
.SYNOPSIS
    Upload photography originals to a private Cloudflare R2 bucket using the
    authenticated cf CLI. Requires Windows PowerShell 5.1 or later.
.EXAMPLE
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\upload-originals-to-r2.ps1" -Folder "D:\Photo Originals" -DryRun
.EXAMPLE
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\upload-originals-to-r2.ps1" -Folder "D:\Photo Originals" -Prefix "2027"
.NOTES
    Review the folder and bucket with -DryRun first. It does not call cf or
    write state. -Yes skips the confirmation. -Force resends unchanged files.
    -IncludeAllFiles also sends sidecars and other non-image files: review them
    first. If using -Bucket, make sure the selected bucket is private.
    Files over 300 MB are listed and skipped. A real run exits nonzero if
    anything failed or exceeded that limit. No files or objects are deleted.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateNotNullOrEmpty()]
    [string]$Folder,

    [ValidatePattern('^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$')]
    [string]$Bucket = 'kannmu-photos-originals',

    [string]$Prefix = '',
    [switch]$DryRun,
    [switch]$Yes,
    [switch]$Force,
    [switch]$IncludeAllFiles
)

$ErrorActionPreference = 'Stop'
$timer = [System.Diagnostics.Stopwatch]::StartNew()
$limit = 300000000
$utf8 = [System.Text.UTF8Encoding]::new($false)

$cf = Get-Command -Name cf -CommandType Application -ErrorAction SilentlyContinue |
    Select-Object -First 1
if (-not $cf) {
    throw 'The Cloudflare cf CLI was not found on PATH. Install cf and sign in, then try again.'
}
if ($Bucket -eq 'kannmu-photos-public') {
    throw 'Do not upload originals to the public photo bucket. Use a private bucket.'
}
if (-not $env:LOCALAPPDATA) {
    throw 'LOCALAPPDATA is not set; cannot locate the local upload state.'
}

$mimeTypes = @{
    jpg = 'image/jpeg'; jpeg = 'image/jpeg'; png = 'image/png'
    tif = 'image/tiff'; tiff = 'image/tiff'; webp = 'image/webp'
    heic = 'image/heic'; heif = 'image/heif'; avif = 'image/avif'
    dng = 'image/x-adobe-dng'; cr2 = 'image/x-canon-cr2'; cr3 = 'image/x-canon-cr3'
    nef = 'image/x-nikon-nef'; arw = 'image/x-sony-arw'; orf = 'image/x-olympus-orf'
    rw2 = 'image/x-panasonic-rw2'; raf = 'image/x-fujifilm-raf'
    pef = 'image/x-pentax-pef'; srw = 'image/x-samsung-srw'; x3f = 'image/x-sigma-x3f'
    psd = 'image/vnd.adobe.photoshop'
}

$root = Get-Item -LiteralPath $Folder -Force
if ($root -isnot [System.IO.DirectoryInfo]) {
    throw 'Folder must be a file-system directory.'
}
$reparsePoint = [System.IO.FileAttributes]::ReparsePoint
if ($root.Attributes -band $reparsePoint) {
    throw 'Folder is a junction or symbolic link. Specify the actual directory.'
}
$rootPrefix = $root.FullName.TrimEnd([char[]]@('\', '/')) + [System.IO.Path]::DirectorySeparatorChar
$normalizedPrefix = ($Prefix -replace '\\', '/' -replace '/+', '/').Trim('/')
if ($normalizedPrefix -match '["\x00-\x1f\x7f]') {
    throw 'Prefix must not contain double quotes or control characters.'
}

$scope = ConvertTo-Json -Compress -InputObject @($rootPrefix, $Bucket, $normalizedPrefix)
$sha256 = [System.Security.Cryptography.SHA256]::Create()
try {
    $scopeId = [System.BitConverter]::ToString($sha256.ComputeHash($utf8.GetBytes($scope))).Replace('-', '')
} finally {
    $sha256.Dispose()
}
$stateDir = Join-Path $env:LOCALAPPDATA 'kannmu-r2-upload'
$statePath = Join-Path $stateDir ($scopeId + '.jsonl')

function Read-UploadState {
    $index = [System.Collections.Generic.Dictionary[string, object]]::new([System.StringComparer]::Ordinal)
    if (Test-Path -LiteralPath $statePath) {
        try {
            foreach ($line in [System.IO.File]::ReadLines($statePath, $utf8)) {
                if ([string]::IsNullOrWhiteSpace($line)) { continue }
                $record = ConvertFrom-Json -InputObject $line
                if ([string]::IsNullOrEmpty($record.Key) -or $record.Uploaded -isnot [bool] -or
                    $null -eq $record.Size -or [string]::IsNullOrEmpty($record.LastWriteUtcTicks)) {
                    throw 'Invalid upload state record.'
                }
                $index[[string]$record.Key] = $record
            }
        } catch {
            throw "Cannot read upload state: $statePath. If it is damaged, move it aside and rerun to rebuild it. $($_.Exception.Message)"
        }
    }
    return ,$index
}

function Add-UploadState($Item, [bool]$Uploaded) {
    $entry = [ordered]@{
        Key = $Item.Key
        Size = $Item.Size
        LastWriteUtcTicks = $Item.LastWriteUtcTicks
        Uploaded = $Uploaded
    }
    $line = ConvertTo-Json -InputObject $entry -Compress
    [System.IO.File]::AppendAllText($statePath, $line + "`n", $utf8)
}

function Test-Unchanged($Item, $Index) {
    return (-not $Force -and $Index.ContainsKey($Item.Key) -and
        $Index[$Item.Key].Uploaded -and $Index[$Item.Key].Size -eq $Item.Size -and
        $Index[$Item.Key].LastWriteUtcTicks -ceq $Item.LastWriteUtcTicks)
}

function Assert-FileUnchanged($Item) {
    $current = Get-Item -LiteralPath $Item.Path -Force
    if ($current -isnot [System.IO.FileInfo] -or ($current.Attributes -band $reparsePoint) -or
        $current.Length -ne $Item.Size -or [string]$current.LastWriteTimeUtc.Ticks -cne $Item.LastWriteUtcTicks) {
        throw 'The local file changed during the run. Rerun to upload its current contents.'
    }
}

function Invoke-CfPut($Item) {
    $flags = @('--bucket-name', $Bucket, '--file', $Item.Path, '--content-type', $Item.Mime)
    $cliArgs = @('r2', 'objects', 'put', $Item.Key) + $flags
    if ($Item.Key.StartsWith('-')) {
        $cliArgs = @('r2', 'objects', 'put') + $flags + @('--', $Item.Key)
    }
    # A native command may write diagnostics to stderr even on success.
    # Use its exit code to decide whether to retry.
    $ErrorActionPreference = 'Continue'
    $previousExitCode = $global:LASTEXITCODE
    try {
        $global:LASTEXITCODE = $null
        & $cf.Source @cliArgs | Out-Host
        if ($null -eq $global:LASTEXITCODE) { return 1 }
        return $global:LASTEXITCODE
    } finally {
        $global:LASTEXITCODE = $previousExitCode
    }
}

$directories = [System.Collections.Generic.Stack[System.IO.DirectoryInfo]]::new()
$directories.Push($root)
$items = @(while ($directories.Count -gt 0) {
    foreach ($file in Get-ChildItem -LiteralPath ($directories.Pop().FullName) -Force) {
        if ($file.Attributes -band $reparsePoint) {
            Write-Warning "Ignoring junction or symbolic link: $($file.FullName)"
            continue
        }
        if ($file.PSIsContainer) {
            $directories.Push($file)
            continue
        }
        $ext = $file.Extension.TrimStart('.').ToLowerInvariant()
        if (-not $IncludeAllFiles -and -not $mimeTypes.ContainsKey($ext)) { continue }

        $key = $file.FullName.Substring($rootPrefix.Length).Replace('\', '/')
        if ($normalizedPrefix) { $key = "$normalizedPrefix/$key" }
        $mime = 'application/octet-stream'
        if ($mimeTypes.ContainsKey($ext)) { $mime = $mimeTypes[$ext] }
        [pscustomobject]@{
            Key = $key
            Path = $file.FullName
            Size = $file.Length
            LastWriteUtcTicks = [string]$file.LastWriteTimeUtc.Ticks
            Extension = $ext
            Mime = $mime
        }
    }
})

$totalBytes = ($items | Measure-Object -Property Size -Sum).Sum
Write-Host "Folder: $rootPrefix"
Write-Host "Bucket: $Bucket"
Write-Host "Prefix: $normalizedPrefix"
Write-Host ('Selected: {0:N0} files, {1:N0} bytes' -f $items.Count, [long]$totalBytes)
foreach ($group in ($items | Group-Object -Property Extension | Sort-Object -Property Name)) {
    $label = $group.Name
    if (-not $label) { $label = '(no extension)' }
    Write-Host ('  {0}: {1:N0} files' -f $label, $group.Count)
}

$index = Read-UploadState
$pending = [System.Collections.Generic.List[object]]::new()
$uploaded = [long]0
$uploadedBytes = [long]0
$skipped = [long]0
$skippedBytes = [long]0
$oversized = [long]0
$wouldUploadBytes = [long]0
$failed = [System.Collections.Generic.List[object]]::new()
$failedBytes = [long]0
foreach ($item in $items) {
    if ($item.Size -gt $limit) {
        Write-Warning ('Over 300 MB; skipped: {0} ({1:N0} bytes)' -f $item.Key, $item.Size)
        $oversized++
        $skipped++
        $skippedBytes += $item.Size
    } elseif (Test-Unchanged $item $index) {
        if ($DryRun) { Write-Host "Unchanged; skip: $($item.Key)" }
        $skipped++
        $skippedBytes += $item.Size
    } else {
        if ($DryRun) { Write-Host ('Would upload: {0} ({1:N0} bytes, {2})' -f $item.Key, $item.Size, $item.Mime) }
        $pending.Add($item)
        $wouldUploadBytes += $item.Size
    }
}
Write-Host ('Pending: {0:N0} files, {1:N0} bytes' -f $pending.Count, $wouldUploadBytes)

if (-not $DryRun -and $pending.Count -gt 0) {
    if (-not $Yes -and (Read-Host 'Upload these originals to the selected bucket? [y/N]') -notin @('y', 'yes')) {
        Write-Host 'Cancelled. Nothing uploaded.'
        exit 0
    }

    [void][System.IO.Directory]::CreateDirectory($stateDir)
    $lockPath = $statePath + '.lock'
    try {
        $lock = [System.IO.File]::Open($lockPath, 'OpenOrCreate', 'ReadWrite', 'None')
    } catch {
        throw "Cannot lock the upload state at $lockPath. Check whether another upload from this folder is running. $($_.Exception.Message)"
    }
    try {
        # Refresh after confirmation in case another run finished while we waited.
        $index = Read-UploadState
        foreach ($item in $pending) {
            if (Test-Unchanged $item $index) {
                $skipped++
                $skippedBytes += $item.Size
                continue
            }
            try {
                Assert-FileUnchanged $item
                if ($index.ContainsKey($item.Key) -and $index[$item.Key].Uploaded) {
                    # Invalidate stale success before replacing an object. If recording
                    # the new success fails, the next run will resend it.
                    Add-UploadState $item $false
                }
                $code = 1
                for ($attempt = 1; $attempt -le 3; $attempt++) {
                    Assert-FileUnchanged $item
                    Write-Host "Uploading ($attempt/3): $($item.Key)"
                    $code = Invoke-CfPut $item
                    if ($code -eq 0) { break }
                    if ($attempt -lt 3) {
                        Write-Warning "cf exited with code $code for $($item.Key); retrying."
                        Start-Sleep -Seconds $attempt
                    }
                }
                if ($code -ne 0) { throw "cf exited with code $code after 3 attempts." }
                Assert-FileUnchanged $item
                Add-UploadState $item $true
                $uploaded++
                $uploadedBytes += $item.Size
            } catch {
                $failed.Add([pscustomobject]@{ Key = $item.Key; Reason = $_.Exception.Message })
                $failedBytes += $item.Size
                Write-Warning "Failed: $($item.Key): $($_.Exception.Message)"
            }
        }
    } finally {
        $lock.Dispose()
    }
}

foreach ($failure in $failed) {
    Write-Host ('  Failed: {0} - {1}' -f $failure.Key, $failure.Reason)
}
Write-Host ('Uploaded: {0:N0} ({1:N0} bytes); skipped: {2:N0} ({3:N0} bytes; {4:N0} oversized); failed: {5:N0} ({6:N0} bytes); elapsed: {7}.' -f
    $uploaded, $uploadedBytes, $skipped, $skippedBytes, $oversized, $failed.Count, $failedBytes, $timer.Elapsed.ToString('c'))
if (-not $DryRun -and ($failed.Count -gt 0 -or $oversized -gt 0)) { exit 1 }
exit 0
