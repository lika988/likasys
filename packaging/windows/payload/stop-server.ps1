# LIKAsys - ndal serverin e instaluar (gjen node.exe sakte sipas rruges se instalimit).
param([Parameter(Mandatory = $true)][string]$InstallDir)

$ErrorActionPreference = 'SilentlyContinue'
$prefix = $InstallDir.TrimEnd('\')

Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
  Where-Object { $_.CommandLine -and $_.CommandLine -like "*$prefix*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

exit 0
