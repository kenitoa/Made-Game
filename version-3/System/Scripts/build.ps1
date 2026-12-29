[CmdletBinding()]
param([switch]$Run)

$ErrorActionPreference = 'Stop'
$system = Split-Path -Parent $PSScriptRoot
$root = Split-Path -Parent $system
$framework = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319'
$compiler = Join-Path $framework 'csc.exe'
if (-not (Test-Path -LiteralPath $compiler)) {
    throw 'The Windows x64 .NET Framework 4.8 compiler is required.'
}

$executable = Join-Path $root 'MuWorld.exe'
$references = @('WindowsBase.dll', 'PresentationCore.dll', 'PresentationFramework.dll') |
    ForEach-Object { '/reference:' + (Join-Path $framework "WPF/$_") }
$references += '/reference:' + (Join-Path $framework 'System.Xaml.dll')
$interface = Join-Path $root 'interface'
$sourceDirectories = @($interface, (Join-Path $root 'DB'), (Join-Path $system 'Audio'),
    (Join-Path $system 'Network'), (Join-Path $system 'Rhythm'))
$sources = @((Join-Path $system 'Program.cs')) + @(
    Get-ChildItem -LiteralPath $sourceDirectories -Filter '*.cs' -File -Recurse |
        Select-Object -ExpandProperty FullName
)
$song = Join-Path $system 'Assets/prism-break.mp3'
$logo = Join-Path $interface 'Assets/MuWorld.ico'
$cover = Join-Path $interface 'Assets/prism-cover.jpg'
$manifest = Join-Path $system 'app.manifest'

& $compiler /nologo /target:winexe /platform:x64 /optimize+ /langversion:5 /codepage:65001 "/out:$executable" "/win32manifest:$manifest" "/win32icon:$logo" @references "/resource:$song,PrismBreak.mp3" "/resource:$cover,PrismCover.jpg" @sources
if ($LASTEXITCODE -ne 0) { throw 'MuWorld build failed.' }

Write-Output $executable
if ($Run) { Start-Process -FilePath $executable }
