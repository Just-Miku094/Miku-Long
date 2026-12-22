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
$startBound=$entry.GetMethod('StartBound',$flags)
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
# Exercise the actual startup decision with mock OS entry points. No real
# application is activated. The fallback cannot receive any arguments.
$calls=[Collections.Generic.List[string]]::new()
$activate=[Func[string,string,bool]]{ param($id,$options)
    $calls.Add($id)
    $calls.Add($options)
    return $true
}
$ordinary=[Action]{ $calls.Add('ordinary') }
foreach($pair in @(@($false,$false),@($false,$true),@($true,$true))){
    $calls.Clear()
    $ok=$startBound.Invoke($null,@($pair[0],$pair[1],$activate,$ordinary))
    Assert-MeterEntry (!$ok -and $calls.Count -eq 1 -and $calls[0] -ceq 'ordinary') "only default Store activation ($pair)"
}
$calls.Clear()
$ok=$startBound.Invoke($null,@($true,$false,$activate,$ordinary))
Assert-MeterEntry ($ok -and $calls.Count -eq 2 -and $calls[0] -ceq 'OpenAI.Codex_2p2nqsd0c76g0!App') 'activation by registered ChatGPT app ID'
Assert-MeterEntry ($calls[1] -cmatch '^--remote-debugging-address=127\.0\.0\.1 --remote-debugging-port=(\d{4,5})$' -and [int]$Matches[1] -ge 1024 -and [int]$Matches[1] -le 65535) 'activation receives only the existing local flags'
$calls.Clear()
$rejected=[Func[string,string,bool]]{ param($id,$options) $calls.Add('failed'); return $false }
$ok=$startBound.Invoke($null,@($true,$false,$rejected,$ordinary))
Assert-MeterEntry (!$ok -and ($calls -join ',') -ceq 'failed,ordinary') 'failed activation falls back once with no parameters'
Assert-MeterEntry ($isApp.Invoke($null,@('app://-/index.html#/local'))) 'accept Codex app page'
foreach($address in @('app://other/index.html','app://-/index.html.ext','https://example.org/','about:blank')){
    Assert-MeterEntry (!$isApp.Invoke($null,@($address))) 'reject unrelated page'
}
$box=Join-Path $base ('artifacts\desktop-test-'+[guid]::NewGuid().ToString('N'))
$fakeDesktop=Join-Path $box 'Desktop'
$data=Join-Path $box 'plugins\marketplaces\longlong-local'
$launcherDir=Join-Path $data 'plugins\longlong-meter'
$launcher=Join-Path $launcherDir 'LonglongMeter.exe'
$marker=Join-Path $data 'longlong-meter.install.json'
$cache=Join-Path $box 'plugins\cache\longlong-local\longlong-meter'
$oldVersion=Join-Path $cache '2.18.0'
$newVersion=Join-Path $cache '99.0.1'
$oldExe=Join-Path $oldVersion 'LonglongMeter.exe'
$newExe=Join-Path $newVersion 'LonglongMeter.exe'
$null=New-Item -ItemType Directory -Path $fakeDesktop,$launcherDir,$oldVersion,$newVersion -Force
$link=Join-Path $fakeDesktop 'ChatGPT.lnk'
$state=Join-Path $data 'desktop-binding.json'
$backup=Join-Path $data 'original-desktop-link.bin'
$appearance=Join-Path $data 'meter-appearance.json'
$oldHome=$env:CODEX_HOME
$utf8=[Text.UTF8Encoding]::new($false)
try{
    $env:CODEX_HOME=$box
    Copy-Item -LiteralPath $app -Destination $launcher
    Copy-Item -LiteralPath $app -Destination $newExe
    [IO.File]::WriteAllText($marker,'{"pluginId":"longlong-meter@longlong-local","version":"99.0.1"}',$utf8)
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
    $s=$shell.CreateShortcut($link);$s.TargetPath=$oldExe;$s.Arguments='--open-codex';$s.Save()
    Assert-MeterEntry (Test-MeterDesktopTarget $link $newExe $data) 'recognize an expired versioned shortcut from the same cache'
    $null=Set-MeterDesktopEntry $data $newExe $app $fakeDesktop
    Assert-MeterEntry ((Test-MeterDesktopTarget $link $newExe $data) -and $shell.CreateShortcut($link).TargetPath -eq $launcher) 'migrate bound desktop entry to a stable plugin path'
    $entryHash=(Get-FileHash -LiteralPath $link).Hash
    $env:CODEX_HOME=$testHome
    $probe=& $launcher --check-activation | Out-String | ConvertFrom-Json
    Assert-MeterEntry ($probe.installed -and $probe.stableLauncher -and $probe.preferred) 'launcher resolves its own opted-in home instead of inherited environment'
    $probe=& $newExe --check-activation | Out-String | ConvertFrom-Json
    Assert-MeterEntry ($probe.installed -and !$probe.stableLauncher -and $probe.preferred) 'versioned cache uses the same binding'
    [IO.File]::WriteAllText($marker,'{"pluginId":"unrelated"}',$utf8)
    $probe=& $launcher --check-activation | Out-String | ConvertFrom-Json
    Assert-MeterEntry (!$probe.installed -and !$probe.preferred) 'foreign install marker cannot request desktop debugging'
    [IO.File]::WriteAllText($marker,'{"pluginId":"longlong-meter@longlong-local","version":"99.0.2"}',$utf8)
    $env:CODEX_HOME=$box
    [IO.File]::WriteAllText($appearance,'{"mount":"follow","hue":"jade"}',$utf8)
    $null=Set-MeterDesktopEntry $data $newExe $app $fakeDesktop
    Assert-MeterEntry ((Get-FileHash -LiteralPath $link).Hash -eq $entryHash -and !(Get-MeterEntryOptions).preferred) 'update preserves shortcut bytes and explicit follow mode'
    Assert-MeterEntry ((Get-FileHash -LiteralPath $backup).Hash -eq $before) 'update keeps original backup'
    [IO.File]::AppendAllText($newExe,'wrong version')
    $refused=$false
    try{$null=Set-MeterDesktopEntry $data $newExe $app $fakeDesktop}catch{$refused=$true}
    Assert-MeterEntry ($refused -and (Get-FileHash -LiteralPath $link).Hash -eq $entryHash) 'mismatched launcher and cache leave the shortcut untouched'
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
    foreach($file in @($link,$backup,$state,$appearance,$launcher,$marker,$newExe,(Join-Path $data 'codex-desktop.ico'))){
        if(Test-Path -LiteralPath $file -PathType Leaf){Remove-Item -LiteralPath $file}
    }
    foreach($folder in @($fakeDesktop,$oldVersion,$newVersion,$cache,(Split-Path $cache -Parent),(Join-Path $box 'plugins\cache'),$launcherDir,(Split-Path $launcherDir -Parent),$data,(Split-Path $data -Parent),(Join-Path $box 'plugins'),$box)){
        if((Test-Path -LiteralPath $folder -PathType Container) -and !(Get-ChildItem -LiteralPath $folder -Force|Select-Object -First 1)){[IO.Directory]::Delete($folder,$false)}
    }
}
