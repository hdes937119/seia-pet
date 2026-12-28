@echo off
rem ===== Create the desktop shortcut for the pet (double-click it to start her) =====
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\make-shortcut.ps1"
if errorlevel 1 (
  echo Failed to create the shortcut.
) else (
  echo Done. Look for the new shortcut on your desktop.
)
timeout /t 5 /nobreak >nul
