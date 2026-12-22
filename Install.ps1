[CmdletBinding()]
param([switch]$TestInstall,[switch]$Rebuild,[switch]$BindDesktop,[switch]$ConfirmDesktop)
if($TestInstall -and ($BindDesktop -or $ConfirmDesktop)){throw '隔离安装不会修改真实的桌面快捷方式。'}
$ErrorActionPreference='Stop'
if($ConfirmDesktop){
    Write-Host '绑定现有的 Codex 桌面图标，保留原文件备份。不会加入 Windows 登录启动项。'
    Write-Host '用这个图标启动时，计数器会通过本机调试连接嵌入输入框。'
    Write-Warning '同机其他程序可能读取或操作客户端。请只在可信电脑上使用。完全退出客户端才会关闭本次连接。'
    Write-Host '可运行 Restore-Desktop.cmd 恢复原图标。'
    if((Read-Host '是否安装并绑定桌面图标？输入 Y 继续，直接回车取消') -notmatch '^[yY]$'){return}
    $BindDesktop=$true
}
. (Join-Path $PSScriptRoot 'tools\Get-CodexExecutable.ps1')
$cli=Get-CodexExecutable
. (Join-Path $PSScriptRoot 'tools\DesktopShortcut.ps1')
$id='longlong-meter@longlong-local'
$market='longlong-local'
$src=Join-Path $PSScriptRoot 'marketplace'
$bin=Join-Path $PSScriptRoot 'artifacts\bin'
$sdk=Join-Path $PSScriptRoot 'vendor\webview2'
. (Join-Path $PSScriptRoot 'tools\Verify-WebView.ps1')
Test-MeterWebView -Directory $sdk
$programs=@('LonglongMeter.exe','LonglongMeter.exe.config')
$libraries=@('Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.Wpf.dll','WebView2Loader.dll')
$version=(Get-Content -LiteralPath "$src\plugins\longlong-meter\.codex-plugin\plugin.json" -Raw -Encoding utf8 | ConvertFrom-Json).version
if($version -notmatch '^\d+\.\d+\.\d+$'){throw '插件版本无效。'}
if($Rebuild -or !(Test-Path -LiteralPath "$bin\LonglongMeter.exe" -PathType Leaf) -or (Get-Item -LiteralPath "$bin\LonglongMeter.exe").VersionInfo.FileVersion -ne "$version.0"){
    if(!(Test-Path -LiteralPath (Join-Path $PSScriptRoot 'tools\Build.ps1'))){throw '请完整解压对应版本的发布包。重新构建需要下载源代码。'}
    & (Join-Path $PSScriptRoot 'tools\Build.ps1') -Target App
}
$oldHome=$env:CODEX_HOME
$codexRoot=if($oldHome){$oldHome}else{Join-Path $env:USERPROFILE '.codex'}
if($TestInstall){
    $codexRoot=Join-Path $PSScriptRoot 'artifacts\install-test\codex-test-home'
    New-Item -ItemType Directory -Path $codexRoot -Force | Out-Null
}
$env:CODEX_HOME=$codexRoot
function Invoke-MeterPluginCommand {
    param([string[]]$Arguments)
    $result=& $cli @Arguments
    if($LASTEXITCODE -ne 0){throw "Codex 操作失败 ($LASTEXITCODE)"}
    return ($result | Out-String | ConvertFrom-Json)
}
function Remove-MeterOldSource {
    param([string]$OldBase)
    if([IO.Path]::GetFullPath($OldBase) -ne [IO.Path]::GetFullPath((Join-Path $codexRoot 'longlong-meter'))){throw '旧目录校验失败。'}
    $oldInfo=Join-Path $OldBase 'longlong-meter.install.json'
    if(!(Test-Path -LiteralPath $oldInfo) -or (Get-Content -LiteralPath $oldInfo -Raw | ConvertFrom-Json).pluginId -ne $id){return}
    $oldPlugin=Join-Path $OldBase 'marketplace\plugins\longlong-meter'
    $known=@("$oldPlugin\LonglongMeter.exe","$oldPlugin\LonglongMeter.exe.config","$oldPlugin\.mcp.json","$oldPlugin\.codex-plugin\plugin.json","$oldPlugin\skills\token-meter\SKILL.md","$oldPlugin\assets\dragon.png","$OldBase\marketplace\.agents\plugins\marketplace.json","$OldBase\Get-CodexExecutable.ps1","$OldBase\Uninstall.ps1","$OldBase\preferences.json","$OldBase\exit-session.txt")
    foreach($f in $known){
        if([IO.Path]::GetFullPath($f).StartsWith($OldBase+'\',[StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $f -PathType Leaf)){
            Remove-Item -LiteralPath $f -ErrorAction Continue
        }
    }
    if(Test-Path -LiteralPath "$oldPlugin\LonglongMeter.exe"){return}
    Remove-Item -LiteralPath $oldInfo
    foreach($dir in @("$oldPlugin\.codex-plugin","$oldPlugin\assets","$oldPlugin\skills\token-meter","$oldPlugin\skills",$oldPlugin,"$OldBase\marketplace\plugins","$OldBase\marketplace\.agents\plugins","$OldBase\marketplace\.agents","$OldBase\marketplace",$OldBase)){
        if((Test-Path -LiteralPath $dir -PathType Container) -and !(Get-ChildItem -LiteralPath $dir -Force | Select-Object -First 1)){[IO.Directory]::Delete($dir,$false)}
    }
}
try {
    $dest=Join-Path $codexRoot 'plugins\marketplaces\longlong-local'
    $sourcePlugin=Join-Path $dest 'plugins\longlong-meter'
    $marker=Join-Path $dest 'longlong-meter.install.json'
    $binding=$null
    if(!$TestInstall){
        $binding=Get-MeterDesktopRecord $dest
        if($BindDesktop -or $binding){
            $appDirectory=Split-Path (Split-Path $cli -Parent) -Parent
            if($appDirectory -notmatch '\\WindowsApps\\OpenAI\.Codex_[^\\]+__2p2nqsd0c76g0\\app$'){throw '绑定桌面入口需要 Windows 商店版 Codex。'}
            $gui=Join-Path $appDirectory 'ChatGPT.exe'
            if(!(Test-Path -LiteralPath $gui)){$gui=Join-Path $appDirectory 'Codex.exe'}
            if(!(Test-Path -LiteralPath $gui -PathType Leaf)){throw '未找到 Codex 桌面应用。'}
            $desktop=[Environment]::GetFolderPath('DesktopDirectory')
            if(!$binding){$null=Get-MeterOfficialShortcut $desktop}
            else{
                $savedLink=Join-Path $desktop $binding.name
                $cacheExe=Join-Path $codexRoot "plugins\cache\$market\longlong-meter\$version\LonglongMeter.exe"
                if(!(Test-Path -LiteralPath $savedLink -PathType Leaf) -or
                   ((Get-FileHash -LiteralPath $savedLink).Hash -ne $binding.original -and !(Test-MeterDesktopTarget $savedLink $cacheExe $dest))){
                    throw '桌面快捷方式已移走或另有修改，已保留现有文件。请先检查插件的桌面绑定。'
                }
            }
        }
    }
    $prior=Join-Path $codexRoot 'longlong-meter'
    $priorMarker=Join-Path $prior 'longlong-meter.install.json'
    $migrate=(Test-Path -LiteralPath $priorMarker -PathType Leaf) -and (Get-Content -LiteralPath $priorMarker -Raw | ConvertFrom-Json).pluginId -eq $id
    if((Test-Path -LiteralPath $dest) -and !(Test-Path -LiteralPath $marker)){throw '目标文件夹已存在，未覆盖其他文件。'}
    if((Test-Path -LiteralPath $marker) -and (Get-Content -LiteralPath $marker -Raw | ConvertFrom-Json).pluginId -ne $id){throw '安装目录标识不匹配。'}
    $markets=Invoke-MeterPluginCommand @('plugin','marketplace','list','--json')
    $existing=$markets.marketplaces | Where-Object {$_.name -eq $market} | Select-Object -First 1
    if($existing -and $existing.root -ne $dest -and !($migrate -and $existing.root -eq "$prior\marketplace")){throw '存在其他同名插件目录，未修改。'}
    $enc=[Text.UTF8Encoding]::new($false)
    foreach($dir in @($dest,"$dest\.agents\plugins","$sourcePlugin\.codex-plugin","$sourcePlugin\assets","$sourcePlugin\skills\token-meter")){
        New-Item -ItemType Directory -Path $dir -Force | Out-Null
    }
    if((Get-Item -LiteralPath "$bin\LonglongMeter.exe").VersionInfo.FileVersion -ne "$version.0"){throw '程序版本与插件版本不一致。'}
    $defaultCache=Join-Path $codexRoot "plugins\cache\$market\longlong-meter\$version"
    $app=Join-Path $defaultCache 'LonglongMeter.exe'
    [IO.File]::WriteAllText($marker,(@{pluginId=$id;version=$version}|ConvertTo-Json),$enc)
    foreach($rel in @('.agents\plugins\marketplace.json','plugins\longlong-meter\.codex-plugin\plugin.json','plugins\longlong-meter\assets\dragon.png','plugins\longlong-meter\skills\token-meter\SKILL.md')){
        Copy-Item -LiteralPath (Join-Path $src $rel) -Destination (Join-Path $dest $rel) -Force
    }
    # Only retire our previous icon when it matches the original distributed file.
    $legacyIcon=Join-Path $sourcePlugin 'assets\meter.svg'
    if((Test-Path -LiteralPath $legacyIcon) -and (Get-FileHash -LiteralPath $legacyIcon).Hash -eq 'B012BF8015C340B083AAD2FF55AF72FF6A0F47D3BD36C2690B42111354830B60'){Remove-Item -LiteralPath $legacyIcon}
    foreach($f in $libraries){
        Copy-Item -LiteralPath (Join-Path $sdk $f) -Destination (Join-Path $sourcePlugin $f) -Force
    }
    foreach($f in 'LICENSE.txt','NOTICE.txt'){
        Copy-Item -LiteralPath (Join-Path $sdk $f) -Destination "$sourcePlugin\assets\WebView2-$f" -Force
    }
    foreach($f in 'LICENSE','THIRD_PARTY_NOTICES.md','CC-BY-NC-SA-4.0.txt'){
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $f) -Destination "$sourcePlugin\assets\$f" -Force
    }
    foreach($f in $programs){
        Copy-Item -LiteralPath (Join-Path $bin $f) -Destination (Join-Path $sourcePlugin $f) -Force
    }
    foreach($f in 'CREDITS.md','sources.json'){
        Copy-Item -LiteralPath "$PSScriptRoot\assets\gijinka\$f" -Destination "$sourcePlugin\assets\$f" -Force
    }
    $mcp=Get-Content -LiteralPath "$src\plugins\longlong-meter\.mcp.json" -Raw -Encoding utf8 | ConvertFrom-Json
    $mcp.mcpServers.longlong_meter.command=$app
    $runtimeEnv=@{CODEX_HOME=$codexRoot}
    if($TestInstall){$runtimeEnv.LONGLONG_NO_UI='1'}
    $mcp.mcpServers.longlong_meter | Add-Member -NotePropertyName env -NotePropertyValue $runtimeEnv -Force
    [IO.File]::WriteAllText("$sourcePlugin\.mcp.json",($mcp | ConvertTo-Json -Depth 8),$enc)
    Copy-Item -LiteralPath "$PSScriptRoot\tools\Get-CodexExecutable.ps1","$PSScriptRoot\tools\DesktopShortcut.ps1","$PSScriptRoot\Restore-Desktop.ps1","$PSScriptRoot\Uninstall.ps1" -Destination $dest -Force
    if($migrate){
        foreach($name in @('preferences.json','exit-session.txt')){
            if((Test-Path -LiteralPath "$prior\$name" -PathType Leaf) -and !(Test-Path -LiteralPath "$dest\$name")){
                Copy-Item -LiteralPath "$prior\$name" -Destination $dest
            }
        }
    }
    if($existing -and $existing.root -ne $dest){
        $null=Invoke-MeterPluginCommand @('plugin','marketplace','remove',$market,'--json')
    }
    try{
        $marketInfo=Invoke-MeterPluginCommand @('plugin','marketplace','add',$dest,'--json')
        if($marketInfo.marketplaceName -ne $market){throw '本机插件目录未成功注册。'}
        if(!$TestInstall){
            & "$bin\LonglongMeter.exe" --exit | Out-Null
            for($i=0;$i -lt 25;$i++){
                Start-Sleep -Milliseconds 120
                $busy=$false
                try{$mutex=[Threading.Mutex]::OpenExisting('Local\Longlong.CodexMeter.1.Instance');$busy=$true;$mutex.Dispose()}catch [Threading.WaitHandleCannotBeOpenedException]{}
                if(!$busy){break}
            }
            if($busy){throw '计数器正在退出，请稍后重试。'}
        }
        $entry=Invoke-MeterPluginCommand @('plugin','add',$id,'--json')
    }catch{
        if($migrate -and $existing.root -eq "$prior\marketplace"){
            & $cli plugin marketplace remove $market --json | Out-Null
            & $cli plugin marketplace add "$prior\marketplace" --json | Out-Null
            & $cli plugin add $id --json | Out-Null
            if(!$TestInstall){Start-Process -FilePath "$prior\marketplace\plugins\longlong-meter\LonglongMeter.exe" -ArgumentList '--auto' -WindowStyle Hidden}
        }
        throw
    }
    if($entry.pluginId -ne $id -or $entry.installedPath -ne $defaultCache -or !(Test-Path -LiteralPath $app -PathType Leaf)){throw '默认插件缓存校验失败。'}
    foreach($f in ($programs+$libraries)){
        $expected=if($f -in $programs){Join-Path $bin $f}else{Join-Path $sdk $f}
        if((Get-FileHash -LiteralPath (Join-Path $defaultCache $f)).Hash -ne (Get-FileHash -LiteralPath $expected).Hash){throw "缓存文件校验失败 ($f)"}
    }
    $list=Invoke-MeterPluginCommand @('plugin','list','--marketplace',$market,'--json')
    $active=@($list.installed | Where-Object {$_.pluginId -eq $id -and $_.enabled -eq $true})
    if($active.Count -ne 1){throw '插件未启用。'}
    $found=Invoke-MeterPluginCommand @('mcp','list','--json')
    $bridge=$found | Where-Object {$_.name -eq 'longlong_meter' -and $_.enabled -and $_.transport.command -eq $app}
    if(!$bridge){throw 'Codex 未从默认安装目录注册用量工具。'}
    if(!$TestInstall) {
        $linkPath=Join-Path ([Environment]::GetFolderPath('Programs')) '龙龙 · Token 计数器.lnk'
        # Keep an existing recovery shortcut working. A new installation needs no other launcher.
        if(Test-Path -LiteralPath $linkPath -PathType Leaf){
            $shell=New-Object -ComObject WScript.Shell
            $link=$shell.CreateShortcut($linkPath)
            $oldTarget=$link.TargetPath
            $cachePrefix=(Split-Path $defaultCache -Parent)+'\'
            if($oldTarget.StartsWith($cachePrefix,[StringComparison]::OrdinalIgnoreCase) -and (Split-Path $oldTarget -Leaf) -eq 'LonglongMeter.exe'){
                $link.TargetPath=$app
                $link.Arguments='--show'
                $link.WorkingDirectory=$defaultCache
                $link.IconLocation="$app,0"
                $link.Save()
                $linkOk=$shell.CreateShortcut($linkPath).TargetPath -eq $app
            }
        }
        try{
            if($BindDesktop -or $binding){
                $desktopEntry=Set-MeterDesktopEntry $dest $app $gui
                if($BindDesktop){Set-MeterAutomaticDisplay $dest}
            }
        }finally{
            Start-Process -FilePath $app -ArgumentList '--auto' -WorkingDirectory $defaultCache -WindowStyle Hidden | Out-Null
        }
        Start-Sleep -Milliseconds 1800
        for($attempt=0;$attempt -lt 6;$attempt++){
            $diag=& $app --diagnose | Out-String | ConvertFrom-Json
            if(!$diag.foreground -or !$diag.scene -or ($diag.layer.ready -and ($diag.layer.count -gt 0 -or $attempt -ge 2) -and $diag.layer.loaded -eq $diag.layer.count)){break}
            Start-Sleep -Milliseconds 500
        }
        $processOk=@(Get-Process -Name LonglongMeter -ErrorAction SilentlyContinue | Where-Object {$_.Path -eq $app}).Count -gt 0
        if(!$diag.running -or !$processOk){throw '已安装，计数器尚未运行。'}
        if($desktopEntry -and $diag.found -and $diag.layer.mode -ne 'composer'){
            Write-Host '已绑定桌面图标。若本次以普通方式启动，请在任务结束后完全退出 Codex，再从桌面的图标打开。'
        }
        if($migrate){Remove-MeterOldSource $prior}
    }
    $position=if($TestInstall){'test'}elseif($diag.layer.ready){if($diag.layer.inline){'inline'}else{'line/top'}}elseif($diag.actualBar.visible){'basic'}else{'waiting'}
    [PSCustomObject]@{Plugin=$entry.pluginId;Version=$version;Enabled=$true;Bridge=$bridge.name;Cached=$entry.installedPath;Executable=$app;ShortcutTargetsCache=$linkOk;ProcessFromCache=$processOk;Desktop=$diag.found;Running=$diag.running;Foreground=$diag.foreground;Scale=$diag.dpi;LayerReady=$diag.layer.ready;WindowAttached=$diag.layer.attached;DisplayMode=$diag.layer.mode;Fallback=$diag.layer.fallback;DesktopEntry=$desktopEntry;PetsLoaded=$diag.layer.loaded;Position=$position;Visible=($diag.layer.bounds.visible -or $diag.actualBar.visible);PriorSourceRemaining=(Test-Path -LiteralPath $prior)}
} finally {$env:CODEX_HOME=$oldHome}

