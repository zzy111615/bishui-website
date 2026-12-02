@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\vinext\dist\cli.js" (
  echo Dependencies are missing. Run npm ci in this folder first.
  pause
  exit /b 1
)
echo Starting Water Care at http://127.0.0.1:5173/
echo Keep this window open. Press Ctrl+C to stop.
powershell -NoProfile -Command "$ErrorActionPreference='Stop'; $nodeCommand=Get-Command node -ErrorAction SilentlyContinue; if($nodeCommand){$websiteNode=$nodeCommand.Source}else{$runtime=Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' | Sort-Object Version -Descending | Select-Object -First 1; if(-not $runtime){throw 'Install Node.js 22.13+ first.'}; $websiteNode=Join-Path $runtime.InstallLocation 'dependencies\node\bin\node.exe'}; if(-not (Test-Path -LiteralPath $websiteNode)){throw 'Node.js executable not found.'}; $env:PATH=(Split-Path $websiteNode)+';'+$env:PATH; & $websiteNode scripts/run-framework.mjs dev; exit $LASTEXITCODE"
pause
