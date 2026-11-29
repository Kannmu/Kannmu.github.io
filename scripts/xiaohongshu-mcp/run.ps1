param([ValidateSet('Start', 'Login')][string]$Action = 'Start')

$ErrorActionPreference = 'Stop'
if (-not $env:LOCALAPPDATA -or [Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne 'X64') {
    throw 'This launcher requires Windows x64.'
}

$version = 'v2.7.6'
$root = Join-Path $env:LOCALAPPDATA 'xiaohongshu-mcp'
$release = Join-Path $root $version
$address = '127.0.0.1:18060'
$mcpUrl = "http://$address/mcp"

function Get-ReleaseExecutable {
    $name = 'xiaohongshu-mcp-windows-amd64.exe'
    $path = Join-Path $release $name
    $sha256 = 'c42aa6197da5396f8d913d577cdc713cbc05c3d25be97993c1252833632b38ca'
    if ((Test-Path -LiteralPath $path -PathType Leaf) -and (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -eq $sha256) {
        return $path
    }

    New-Item -ItemType Directory -Path $release -Force | Out-Null
    $pending = "$path.download"
    Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/xpzouying/xiaohongshu-mcp/releases/download/$version/$name" -OutFile $pending -TimeoutSec 120
    if ((Get-FileHash -LiteralPath $pending -Algorithm SHA256).Hash -ne $sha256) {
        throw "SHA-256 mismatch: $name"
    }
    if ((Split-Path -Parent ([IO.Path]::GetFullPath($path))) -ne $release) { throw 'Unexpected install path.' }
    Move-Item -LiteralPath $pending -Destination $path -Force
    return $path
}

function Get-LocalToken {
    $path = Join-Path $root 'auth-token'
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
        New-Item -ItemType Directory -Path $root -Force | Out-Null
        $value = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
        New-Item -ItemType File -Path $path -Value $value | Out-Null
    }
    $value = [IO.File]::ReadAllText($path).Trim()
    if ($value -notmatch '^[0-9a-f]{64}$') { throw 'Invalid local MCP token.' }
    return $value
}

if ($Action -eq 'Login') {
    $headers = @{
        Authorization          = 'Bearer ' + (Get-LocalToken)
        Accept                 = 'application/json, text/event-stream'
        'MCP-Protocol-Version' = '2025-06-18'
    }
    $request = '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_login_qrcode","arguments":{}}}'
    $response = Invoke-RestMethod -Uri $mcpUrl -Method Post -Headers $headers -ContentType 'application/json' -Body $request -NoProxy -MaximumRedirection 0 -TimeoutSec 45
    if ($response.error) { throw $response.error.message }
    $content = $response.result.content
    $text = ($content | Where-Object type -eq 'text').text -join "`n"
    if ($response.result.isError) { throw $text }
    $image = $content | Where-Object { $_.type -eq 'image' -and $_.mimeType -eq 'image/png' } | Select-Object -First 1
    if ($image) {
        $file = Join-Path $root 'login.png'
        [IO.File]::WriteAllBytes($file, [Convert]::FromBase64String($image.data))
        Invoke-Item -LiteralPath $file
    }
    Write-Output $text
    return
}

$exe = Get-ReleaseExecutable
$listeners = @(Get-NetTCPConnection -LocalPort 18060 -State Listen -ErrorAction SilentlyContinue)
if ($listeners.Count -gt 0) {
    if ($listeners.Count -eq 1 -and $listeners[0].LocalAddress -eq '127.0.0.1' -and
        (Get-Process -Id $listeners[0].OwningProcess -ErrorAction SilentlyContinue).Path -eq $exe) {
        Write-Output "Xiaohongshu MCP is already running at $mcpUrl"
        return
    }
    throw 'Port 18060 is already in use.'
}

$previousCookiesPath = $env:COOKIES_PATH
$previousAuthToken = $env:AUTH_TOKEN
$env:COOKIES_PATH = Join-Path $root 'cookies.json'
try {
    $env:AUTH_TOKEN = Get-LocalToken
    & $exe -port $address
    exit $LASTEXITCODE
} finally {
    $env:COOKIES_PATH = $previousCookiesPath
    $env:AUTH_TOKEN = $previousAuthToken
}
