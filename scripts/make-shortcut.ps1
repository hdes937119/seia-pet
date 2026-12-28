# 12/28：在桌面建一個「西雅」捷徑（雙擊就啟動桌寵），用西雅的頭像當圖示
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$desktop = [Environment]::GetFolderPath('Desktop')
$lnkPath = Join-Path $desktop '西雅.lnk'
$ws = New-Object -ComObject WScript.Shell
$s = $ws.CreateShortcut($lnkPath)
$s.TargetPath = Join-Path $root 'start-pet.bat'
$s.WorkingDirectory = $root
$s.IconLocation = (Join-Path $root 'assets\seia.ico') + ',0'
$s.WindowStyle = 7
$s.Description = '叫西雅起床（啟動桌寵）'
$s.Save()
Write-Host "OK: $lnkPath"
