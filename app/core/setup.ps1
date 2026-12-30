<#
  AEC Toolbar: sets up one PC to receive the office toolbar.
  Run as administrator (or with Intune or a Group Policy startup script) to set it up for everyone who uses the PC.
  Run without administrator rights to set it up for the current person only.
  To remove it again: add -Uninstall
#>
param([switch]$Uninstall)
$ErrorActionPreference = 'Stop'
$office = '{{OFFICE}}'
$url = '{{URL}}'
$sha256 = '{{SHA256}}'
$version = '{{VERSION}}'
$name = 'AEC Toolbar updater'

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$folder = if ($admin) { Join-Path $env:ProgramFiles 'AEC Toolbar Updater' } else { Join-Path $env:LOCALAPPDATA 'AEC Toolbar Updater' }
$run = if ($admin) { 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Run' } else { 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' }
$exe = Join-Path $folder 'AecToolbarUpdater.exe'

if ($Uninstall) {
    if (Get-ItemProperty -Path $run -Name $name -ErrorAction SilentlyContinue) { Remove-ItemProperty -Path $run -Name $name }
    if (Test-Path $exe) { Remove-Item $exe }
    Write-Output 'The updater is removed. The toolbar already on this PC stays.'
    exit 0
}

New-Item -ItemType Directory -Force $folder | Out-Null
$updater = @'
{{UPDATER}}
'@
[IO.File]::WriteAllBytes($exe, [Convert]::FromBase64String($updater))
if (-not (Test-Path $run)) { New-Item -Path $run | Out-Null }
Set-ItemProperty -Path $run -Name $name -Value ('"{0}" "{1}"' -f $exe, $office)
Write-Output 'The updater is installed. It runs at each Windows sign-in.'

if ($url) {
    $found = @($env:ProgramData, $env:APPDATA) | ForEach-Object { Get-ChildItem (Join-Path $_ 'Autodesk\Revit\Addins\*\pyRevit.addin') -ErrorAction SilentlyContinue }
    if ($found) { Write-Output 'pyRevit is already installed, so it was left alone.' }
    elseif (-not $admin) { Write-Output 'pyRevit is not installed. Run this script as administrator to install it.' }
    elseif (Get-Process Revit -ErrorAction SilentlyContinue) { Write-Output 'Revit is open, so pyRevit was not installed. Close Revit and run this script again.'; exit 1 }
    else {
        $setup = Join-Path ([IO.Path]::GetTempPath()) ('pyrevit-' + [guid]::NewGuid() + '.exe')
        try {
            [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
            $ProgressPreference = 'SilentlyContinue'
            Invoke-WebRequest -Uri $url -OutFile $setup -UseBasicParsing
            if ((Get-FileHash $setup -Algorithm SHA256).Hash -ne $sha256) { throw 'The pyRevit download is not the expected file, so it was not run.' }
            $p = Start-Process $setup -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART' -Wait -PassThru
            if ($p.ExitCode -ne 0) { throw "pyRevit's installer stopped with code $($p.ExitCode)." }
            Write-Output "pyRevit $version is installed."
        }
        finally { if (Test-Path $setup) { Remove-Item $setup } }
    }
}
exit 0
