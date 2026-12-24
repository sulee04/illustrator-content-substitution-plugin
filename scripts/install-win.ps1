$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
$DistDir = Join-Path $RootDir "dist"
$ExtId = "com.rescene.content-substitution"
$CepExtDir = Join-Path $env:APPDATA "Adobe\CEP\extensions"
$Target = Join-Path $CepExtDir $ExtId

if (-not (Test-Path (Join-Path $DistDir "CSXS"))) {
  Write-Error "dist\ not found. Run 'npm run build' first."
  exit 1
}

Write-Host "Enabling CEP PlayerDebugMode for CSXS 9-12..."
foreach ($ver in 9, 10, 11, 12) {
  $regPath = "HKCU:\Software\Adobe\CSXS.$ver"
  if (-not (Test-Path $regPath)) {
    New-Item -Path $regPath -Force | Out-Null
  }
  Set-ItemProperty -Path $regPath -Name "PlayerDebugMode" -Value "1" -Type String
}

New-Item -ItemType Directory -Path $CepExtDir -Force | Out-Null
if (Test-Path $Target) {
  Remove-Item -Path $Target -Recurse -Force
}
Copy-Item -Path $DistDir -Destination $Target -Recurse -Force

Write-Host "Installed extension to: $Target"
Write-Host "Restart Adobe Illustrator and open: Window -> Extensions (legacy) -> Content Substitution"
