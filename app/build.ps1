# Makes dist/AEC Toolbar <version>.zip: the whole app, ready to unpack and run. It publishes nothing.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$version = (Get-Content "$PSScriptRoot/ui/package.json" -Raw | ConvertFrom-Json).version
$out = "$root/dist/AEC Toolbar"
function Step($run) { & $run; if ($LASTEXITCODE) { throw "Stopped: $run" } }

Push-Location "$PSScriptRoot/ui"
try { Step { npm ci --no-audit --no-fund }; Step { npm run build } } finally { Pop-Location }
if (Test-Path $out) { Remove-Item $out -Recurse }
Step { dotnet build "$PSScriptRoot/updater/Updater.csproj" -c Release --nologo -v q -p:Version=$version }
# Includes .NET, so the PC needs nothing installed first.
Step { dotnet publish "$PSScriptRoot/desktop/Desktop.csproj" -c Release -r win-x64 --self-contained --nologo -v q -p:Version=$version -p:DebugType=none -o $out }
Copy-Item "$root/LICENSE", "$root/CHANGELOG.md" $out
Copy-Item "$root/licences" $out -Recurse
Compress-Archive "$out" "$root/dist/AEC Toolbar $version.zip" -Force
Get-Item "$root/dist/AEC Toolbar $version.zip" | Select-Object Name, @{ n = 'MB'; e = { [math]::Round($_.Length / 1MB) } }
