# First start for a school Windows machine. Install Docker Desktop, then run this script.
$ErrorActionPreference = "Stop"
$RepoUrl = "https://github.com/Timafeo/teatime-teachers.git"
$ZipUrl = "https://github.com/Timafeo/teatime-teachers/archive/refs/heads/main.zip"
$InstallDir = Join-Path $env:LOCALAPPDATA "TeatimeTeachers"

function Write-Step($message) {
  Write-Host $message
}

function Test-RepoRoot($path) {
  return (Test-Path (Join-Path $path "docker-compose.local.yml")) -and (Test-Path (Join-Path $path "deploy"))
}

function Get-RepoRoot {
  if ($PSScriptRoot -and (Test-RepoRoot $PSScriptRoot)) { return $PSScriptRoot }
  $cwd = (Get-Location).Path
  if (Test-RepoRoot $cwd) { return $cwd }
  return $null
}

function Ensure-Docker {
  if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw "Docker Desktop is not installed. Install it, start it, then run this script again."
  }
  docker info 1>$null 2>$null
  if ($LASTEXITCODE -eq 0) { return }
  $desktop = "C:\Program Files\Docker\Docker\Docker Desktop.exe"
  if (Test-Path $desktop) {
    Write-Step "Starting Docker Desktop..."
    Start-Process $desktop | Out-Null
  }
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Seconds 3
    docker info 1>$null 2>$null
    if ($LASTEXITCODE -eq 0) { return }
  }
  throw "Docker Desktop is installed but the engine is not running yet."
}

function Get-LanAddress {
  $route = Get-NetRoute -DestinationPrefix "0.0.0.0/0" -ErrorAction SilentlyContinue |
    Where-Object { $_.NextHop -ne "0.0.0.0" } |
    Sort-Object RouteMetric, InterfaceMetric |
    Select-Object -First 1
  if ($route) {
    $address = Get-NetIPAddress -InterfaceIndex $route.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue |
      Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" } |
      Select-Object -First 1
    if ($address) { return $address.IPAddress }
  }
  $fallback = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object {
      $_.IPAddress -notlike "127.*" -and
      $_.IPAddress -notlike "169.254.*" -and
      $_.InterfaceAlias -notmatch "vEthernet|WSL|Docker|Loopback|Bluetooth"
    } |
    Select-Object -First 1
  if ($fallback) { return $fallback.IPAddress }
  throw "Could not find a LAN IPv4 address on this machine."
}

function Ensure-Repo {
  $root = Get-RepoRoot
  if ($root) { return $root }
  Write-Step "Downloading Teatime Teachers into $InstallDir"
  if (Test-Path $InstallDir) { Remove-Item $InstallDir -Recurse -Force }
  New-Item -ItemType Directory -Path $InstallDir | Out-Null
  if (Get-Command git -ErrorAction SilentlyContinue) {
    git clone --depth 1 $RepoUrl $InstallDir
    if ($LASTEXITCODE -ne 0) { throw "Could not clone the public repository." }
  } else {
    $zip = Join-Path $env:TEMP "teatime-teachers-main.zip"
    Invoke-WebRequest -Uri $ZipUrl -OutFile $zip
    Expand-Archive -Path $zip -DestinationPath $env:TEMP -Force
    $extracted = Join-Path $env:TEMP "teatime-teachers-main"
    Copy-Item -Path (Join-Path $extracted "*") -Destination $InstallDir -Recurse -Force
  }
  if (-not (Test-RepoRoot $InstallDir)) {
    throw "The downloaded files are not a local Teatime install. Publish the local setup files to main first."
  }
  return $InstallDir
}

function Read-EnvFile($path) {
  $values = @{}
  if (-not (Test-Path $path)) { return $values }
  Get-Content $path | ForEach-Object {
    if ($_ -match "^\s*#" -or $_ -notmatch "=") { return }
    $name, $value = $_.Split("=", 2)
    $values[$name.Trim()] = $value
  }
  return $values
}

function Write-LocalEnv($root, $lanAddress) {
  $envPath = Join-Path $root "deploy\local.env"
  $examplePath = Join-Path $root "deploy\local.env.example"
  $existing = Read-EnvFile $envPath
  if ($existing.Count -eq 0 -and (Test-Path $examplePath)) {
    $existing = Read-EnvFile $examplePath
  }
  $port = if ($existing["APP_PORT"]) { $existing["APP_PORT"] } else { "3000" }
  $origin = "http://${lanAddress}:$port"
  $lines = @(
    "DEPLOYMENT_MODE=local"
    "APP_BIND=$lanAddress"
    "APP_PORT=$port"
    "APP_ORIGIN=$origin"
    "INSTALLATION_ID=$($existing['INSTALLATION_ID'])"
    "INSTALLATION_CREDENTIAL=$($existing['INSTALLATION_CREDENTIAL'])"
    "CENTRAL_ORIGIN=$(if ($existing['CENTRAL_ORIGIN']) { $existing['CENTRAL_ORIGIN'] } else { 'https://temp.teatimeteachers.com' })"
    "GHCR_PULL_TOKEN=$($existing['GHCR_PULL_TOKEN'])"
    "UPDATE_INTERVAL_SECONDS=$(if ($existing['UPDATE_INTERVAL_SECONDS']) { $existing['UPDATE_INTERVAL_SECONDS'] } else { '900' })"
    "HEARTBEAT_INTERVAL_SECONDS=$(if ($existing['HEARTBEAT_INTERVAL_SECONDS']) { $existing['HEARTBEAT_INTERVAL_SECONDS'] } else { '60' })"
    "BILLING_ENABLED=false"
    "TEATIME_IMAGE=$(if ($existing['TEATIME_IMAGE']) { $existing['TEATIME_IMAGE'] } else { 'ghcr.io/timafeo/teatime-teachers:main' })"
    "COMPOSE_PROJECT_NAME=teatime-local"
  )
  Set-Content -Path $envPath -Value $lines
  return @{ Path = $envPath; Origin = $origin; Port = $port }
}

function Ensure-Firewall($port) {
  $ruleName = "Teatime Teachers LAN"
  try {
    if (-not (Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue)) {
      New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Protocol TCP -LocalPort $port -RemoteAddress LocalSubnet -Action Allow | Out-Null
    }
  } catch {
    Write-Step "Windows did not allow an automatic firewall rule. Teachers on this machine can still open the app."
  }
}

$repoRoot = Ensure-Repo
Set-Location $repoRoot
Ensure-Docker
$lanAddress = Get-LanAddress
Write-Step "Using LAN address $lanAddress"
$envInfo = Write-LocalEnv $repoRoot $lanAddress
Ensure-Firewall $envInfo.Port
Write-Step "Starting the local app, updater, and Docker proxy..."
docker compose -f docker-compose.local.yml --env-file deploy/local.env up -d --build
if ($LASTEXITCODE -ne 0) { throw "Docker Compose could not start the local stack." }

$healthUrl = "$($envInfo.Origin)/api/health"
for ($i = 0; $i -lt 40; $i++) {
  try {
    $health = Invoke-WebRequest -Uri $healthUrl -UseBasicParsing -TimeoutSec 5
    if ($health.StatusCode -eq 200) {
      Write-Step "Ready on this computer: http://localhost:$($envInfo.Port)"
      Write-Step "Ready on the LAN: $($envInfo.Origin)"
      Write-Step "Save keys at http://localhost:$($envInfo.Port) . Chrome will not lock a key on the LAN HTTP address."
      exit 0
    }
  } catch {
    Start-Sleep -Seconds 3
  }
}
throw "The containers started, but $healthUrl did not become healthy."
