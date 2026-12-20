@echo off
rem Double-click to open the CareGrid NAS link. For steps 4 and 5, right-click -> Run as administrator.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0CareGrid-NAS.ps1"
pause
