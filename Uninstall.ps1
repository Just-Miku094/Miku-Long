[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$root=if($env:CODEX_HOME){$env:CODEX_HOME}else{Join-Path $env:USERPROFILE '.codex'}
$base=[IO.Path]::GetFullPath((Join-Path $root 'plugins\marketplaces\longlong-local'))
$meta=Join-Path $base 'longlong-meter.install.json'
if(!(Test-Path -LiteralPath $meta -PathType Leaf)){Write-Output '没有找到 Miku-Long 安装记录。';return}
$id='longlong-meter@longlong-local'
if((Get-Content -LiteralPath $meta -Raw | ConvertFrom-Json).pluginId -ne $id){throw '安装标识不匹配。'}
. (Join-Path $base 'Get-CodexExecutable.ps1')
$cli=Get-CodexExecutable
$dest=$base
$bundle=Join-Path $dest 'plugins\longlong-meter'
$app=Join-Path $bundle 'LonglongMeter.exe'
$version=(Get-Content -LiteralPath $meta -Raw | ConvertFrom-Json).version
if($version -notmatch '^\d+\.\d+\.\d+$'){throw '无效的插件版本。'}
$installed=Join-Path $root "plugins\cache\longlong-local\longlong-meter\$version\LonglongMeter.exe"
if(Test-Path -LiteralPath "$base\desktop-binding.json" -PathType Leaf){
    . (Join-Path $base 'DesktopShortcut.ps1')
    $null=Restore-MeterDesktopEntry $base $installed
}
if((Test-Path -LiteralPath $installed) -and @(Get-Process -Name LonglongMeter -ErrorAction SilentlyContinue | Where-Object {$_.Path -eq $installed}).Count -gt 0){
    & $installed --exit | Out-Null
    Start-Sleep -Milliseconds 800
}
$plugins=& $cli plugin list --marketplace longlong-local --json | Out-String | ConvertFrom-Json
if($LASTEXITCODE -ne 0){throw '无法读取插件状态。'}
$existing=$plugins.installed | Where-Object {$_.pluginId -eq $id}
if($existing){
    if($existing.source.path -ne $bundle){throw '当前插件来源不同，已停止。'}
    & $cli plugin remove $id --json | Out-Null
    if($LASTEXITCODE -ne 0){throw '请在关闭 Codex 后重试卸载。'}
}
$markets=& $cli plugin marketplace list --json | Out-String | ConvertFrom-Json
if($LASTEXITCODE -ne 0){throw '无法检查插件目录。'}
if($markets.marketplaces | Where-Object {$_.name -eq 'longlong-local' -and $_.root -eq $dest}){
    if((Get-Content -LiteralPath "$dest\.agents\plugins\marketplace.json" -Raw | ConvertFrom-Json).plugins.Count -eq 1){
        & $cli plugin marketplace remove longlong-local --json | Out-Null
        if($LASTEXITCODE -ne 0){throw '无法移除计数器目录。'}
    }
}
$link=Join-Path ([Environment]::GetFolderPath('Programs')) '龙龙 · Token 计数器.lnk'
if(Test-Path -LiteralPath $link) {
    $shell=New-Object -ComObject WScript.Shell
    if($shell.CreateShortcut($link).TargetPath -eq $installed){Remove-Item -LiteralPath $link}
}
$files=@($app,"$app.config","$bundle\.mcp.json","$bundle\.codex-plugin\plugin.json","$bundle\skills\token-meter\SKILL.md","$bundle\assets\meter.svg","$bundle\assets\dragon.png","$dest\.agents\plugins\marketplace.json","$base\preferences.json","$base\exit-session.txt","$base\error.log","$base\Get-CodexExecutable.ps1","$base\Uninstall.ps1",$meta)
$files+=@("$base\meter-appearance.json","$base\meter-appearance.json.new","$bundle\assets\CREDITS.md","$bundle\assets\sources.json")
$files+=@("$base\DesktopShortcut.ps1","$base\Restore-Desktop.ps1","$base\layer-error.log","$base\layer-error.log.new")
foreach($name in 'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.Wpf.dll','WebView2Loader.dll'){$files+=Join-Path $bundle $name}
foreach($name in 'WebView2-LICENSE.txt','WebView2-NOTICE.txt','LICENSE','THIRD_PARTY_NOTICES.md','CC-BY-NC-SA-4.0.txt'){$files+=Join-Path "$bundle\assets" $name}
foreach($file in $files){
    if([IO.Path]::GetFullPath($file).StartsWith($base+'\',[StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $file -PathType Leaf)){
        Remove-Item -LiteralPath $file
    }
}
foreach($dir in @("$bundle\.codex-plugin","$bundle\assets","$bundle\skills\token-meter","$bundle\skills",$bundle,"$dest\plugins","$dest\.agents\plugins","$dest\.agents",$base)){
    if((Test-Path -LiteralPath $dir -PathType Container) -and !(Get-ChildItem -LiteralPath $dir -Force | Select-Object -First 1)){[IO.Directory]::Delete($dir,$false)}
}
Write-Output 'Miku-Long 已卸载。'
