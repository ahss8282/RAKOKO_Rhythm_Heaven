# Dot-source from the project root for terminals without Node, npm or Python on PATH.
$runtime = "$env:USERPROFILE\.cache\codex-runtimes\codex-primary-runtime\dependencies"
if (Test-Path "$runtime\node\bin\node.exe") { $env:Path = "$runtime\node\bin;$env:Path" }
if (Test-Path "$runtime\python\python.exe") { $env:Path = "$runtime\python;$env:Path" }
$env:PYTHONUTF8 = "1"
$env:npm_config_cache = "$PWD\.work\npm"
$env:PLAYWRIGHT_BROWSERS_PATH = "$PWD\.work\browsers"
$env:Path = "$PWD\.work\tools;$env:Path"
if (!(Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    New-Item -ItemType Directory -Force .work/tools | Out-Null
    if (!(Test-Path .work/tools/package/bin/npm-cli.js)) {
        Invoke-WebRequest -UseBasicParsing https://registry.npmjs.org/npm/-/npm-11.6.2.tgz -OutFile .work/tools/npm.tgz
        tar.exe -xf .work/tools/npm.tgz -C .work/tools
        if ($LASTEXITCODE) { throw "npm extraction failed" }
    }
    foreach ($app in 'npm','npx') {
        Set-Content ".work/tools/$app.cmd" ('@node "%~dp0package\bin\' + $app + '-cli.js" %*') -Encoding Ascii
    }
}
node -v
npm.cmd -v
