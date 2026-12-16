# Local-only tests. No real desktop shortcut is touched, no application
# is launched by a shortcut, and no debugging service is started.
[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$base=Split-Path $PSScriptRoot -Parent
. (Join-Path $base 'tools\DesktopShortcut.ps1')
$version=(Get-Content -LiteralPath "$base\marketplace\plugins\longlong-meter\.codex-plugin\plugin.json" -Encoding UTF8 -Raw|ConvertFrom-Json).version
$testHome=Join-Path $base 'artifacts\install-test\codex-test-home'
$app=Join-Path $testHome "plugins\cache\longlong-local\longlong-meter\$version\LonglongMeter.exe"
if(!(Test-Path -LiteralPath $app -PathType Leaf)){throw 'Run Install.ps1 -TestInstall first.'}
$assembly=[Reflection.Assembly]::Load([IO.File]::ReadAllBytes($app))
$entry=$assembly.GetType('Longlong.DesktopEntry',$true)
$bridge=$assembly.GetType('Longlong.ClientPage',$true)
$flags=[Reflection.BindingFlags]'NonPublic,Static'
$arguments=$entry.GetMethod('Arguments',$flags)
# Execute configuration reads in the real Framework app, including when the
# tests themselves are hosted by PowerShell 7 on modern .NET.
function Get-MeterEntryOptions {
    $value=& $app --check-desktop|Out-String|ConvertFrom-Json
    if($LASTEXITCODE -or $null -eq $value.preferred){throw 'Rebuild and install the current app in the test home.'}
    return $value
}
$isApp=$bridge.GetMethod('IsApp',$flags)
function Assert-MeterEntry {
    param([bool]$Result,[string]$Label)
    if(!$Result){throw $Label}
    Write-Output "PASS $Label"
}
foreach($pair in @(@($false,$false),@($false,$true),@($true,$true))){
    Assert-MeterEntry ($arguments.Invoke($null,$pair) -ceq '') "no debug flags for an ordinary or running app ($pair)"
}
$cold=$arguments.Invoke($null,@($true,$false))
Assert-MeterEntry ($cold -cmatch '^--remote-debugging-address=127\.0\.0\.1 --remote-debugging-port=(\d{4,5})$' -and [int]$Matches[1] -gt 1023 -and [int]$Matches[1] -lt 65536) 'only a local temporary port at cold start'
Assert-MeterEntry ($isApp.Invoke($null,@('app://-/index.html#/local'))) 'accept Codex app page'
foreach($address in @('app://other/index.html','app://-/index.html.ext','https://example.org/','about:blank')){
    Assert-MeterEntry (!$isApp.Invoke($null,@($address))) 'reject unrelated page'
}
$box=Join-Path $base ('artifacts\desktop-test-'+[guid]::NewGuid().ToString('N'))
$fakeDesktop=Join-Path $box 'Desktop'
$data=Join-Path $box 'plugins\marketplaces\longlong-local'
$null=New-Item -ItemType Directory -Path $fakeDesktop,$data
$link=Join-Path $fakeDesktop 'ChatGPT.lnk'
$state=Join-Path $data 'desktop-binding.json'
$backup=Join-Path $data 'original-desktop-link.bin'
$appearance=Join-Path $data 'meter-appearance.json'
$oldHome=$env:CODEX_HOME
$utf8=[Text.UTF8Encoding]::new($false)
try{
    $env:CODEX_HOME=$box
    Assert-MeterEntry (!(Get-MeterEntryOptions).enabled) 'new profile does not opt in'
    $shell=New-Object -ComObject WScript.Shell
    $s=$shell.CreateShortcut($link)
    $s.TargetPath=$app;$s.Arguments='--check-desktop';$s.Save()
    $before=(Get-FileHash -LiteralPath $link).Hash
    $refused=$false
    try{$null=Set-MeterDesktopEntry $data $app $app $fakeDesktop}catch{$refused=$true}
    Assert-MeterEntry ($refused -and (Get-FileHash -LiteralPath $link).Hash -ceq $before -and !(Test-Path -LiteralPath $state)) 'unrelated same-name shortcut is protected'
    # Simulate a verified backup so that binding, updating and restoring use
    # actual Shell link files in the test directory on any Windows PC.
    [IO.File]::Copy($link,$backup)
    $record=@{pluginId='longlong-meter@longlong-local';mode='composer';appId='OpenAI.Codex_2p2nqsd0c76g0!App';name='ChatGPT.lnk';original=$before}
    [IO.File]::WriteAllText($state,($record|ConvertTo-Json),$utf8)
    [IO.File]::WriteAllText($appearance,'{"mount":"follow","hue":"jade","petX":[100,275,630,901]}',$utf8)
    Assert-MeterEntry (!(Get-MeterEntryOptions).preferred) 'explicit independent view suppresses debugging'
    Set-MeterAutomaticDisplay $data
    $after=Get-Content -LiteralPath $appearance -Encoding UTF8 -Raw|ConvertFrom-Json
    Assert-MeterEntry ((Get-MeterEntryOptions).preferred -and $after.hue -eq 'jade' -and ($after.petX -join ',') -eq '100,275,630,901') 'opt-in preserves pet positions and theme'
    $null=Set-MeterDesktopEntry $data $app $app $fakeDesktop
    Assert-MeterEntry ((Test-MeterDesktopTarget $link $app) -and $shell.CreateShortcut($link).TargetPath -eq $app) 'desktop entry opens only the installed wrapper'
    $null=Set-MeterDesktopEntry $data $app $app $fakeDesktop
    Assert-MeterEntry ((Get-FileHash -LiteralPath $backup).Hash -eq $before) 'update keeps original backup'
    $s=$shell.CreateShortcut($link);$s.Arguments='--show';$s.Save()
    $refused=$false
    try{$null=Restore-MeterDesktopEntry $data $app $fakeDesktop}catch{$refused=$true}
    Assert-MeterEntry ($refused -and $shell.CreateShortcut($link).Arguments -eq '--show') 'preserve a user-edited shortcut'
    $s.Arguments='--open-codex';$s.Save()
    $restored=Restore-MeterDesktopEntry $data $app $fakeDesktop
    Assert-MeterEntry ($restored -and (Get-FileHash -LiteralPath $link).Hash -ceq $before -and !(Get-MeterEntryOptions).enabled) 'restore original shortcut byte for byte and revoke binding'
    Assert-MeterEntry (!(Restore-MeterDesktopEntry $data $app $fakeDesktop)) 'a second restore is harmless'
}finally{
    $env:CODEX_HOME=$oldHome
    foreach($file in @($link,$backup,$state,$appearance,(Join-Path $data 'codex-desktop.ico'))){
        if(Test-Path -LiteralPath $file -PathType Leaf){Remove-Item -LiteralPath $file}
    }
    foreach($folder in @($fakeDesktop,$data,(Split-Path $data -Parent),(Join-Path $box 'plugins'),$box)){
        if((Test-Path -LiteralPath $folder -PathType Container) -and !(Get-ChildItem -LiteralPath $folder -Force|Select-Object -First 1)){[IO.Directory]::Delete($folder,$false)}
    }
}
