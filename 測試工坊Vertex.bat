@echo off
cd /d "%~dp0"
if not exist "data\_claude_tmp" mkdir "data\_claude_tmp"
node scripts\vertex\test-workshop-vertex.mjs > "data\_claude_tmp\workshop-vertex-test.txt" 2>&1
type "data\_claude_tmp\workshop-vertex-test.txt"
pause
