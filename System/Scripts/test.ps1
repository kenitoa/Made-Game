[CmdletBinding()]
param([switch]$Audio)

$ErrorActionPreference = 'Stop'
$system = Split-Path -Parent $PSScriptRoot
$framework = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319'
$compiler = Join-Path $framework 'csc.exe'
if (-not (Test-Path -LiteralPath $compiler)) {
    throw 'The Windows x64 .NET Framework 4.8 compiler is required.'
}

function Invoke-NativeCheck([string]$Name, [string]$Component, [string[]]$CheckArgs = @()) {
    $sources = Get-ChildItem -LiteralPath (Join-Path $system $Component) -Filter '*.cs' -File |
        Select-Object -ExpandProperty FullName
    $test = Join-Path $system "Tests/$Name.cs"
    $output = Join-Path ([System.IO.Path]::GetTempPath()) ('MuWorld-' + [guid]::NewGuid() + '.exe')
    try {
        & $compiler /nologo /target:exe /platform:x64 /optimize+ /langversion:5 /codepage:65001 "/out:$output" "/main:MuWorld.Tests.$Name" @sources $test
        if ($LASTEXITCODE -ne 0) { throw "$Name could not be compiled." }
        & $output @CheckArgs
        if ($LASTEXITCODE -ne 0) { throw "$Name failed." }
    } finally {
        if (Test-Path -LiteralPath $output) { Remove-Item -LiteralPath $output }
    }
}

Invoke-NativeCheck 'RhythmTests' 'Rhythm'
Invoke-NativeCheck 'PeerTests' 'Network'
if ($Audio) {
    Invoke-NativeCheck 'AudioTests' 'Audio' @((Join-Path $system 'Assets/prism-break.mp3'))
}
