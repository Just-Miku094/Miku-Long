[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$homeDir=if($env:CODEX_HOME){$env:CODEX_HOME}else{Join-Path $env:USERPROFILE '.codex'}
$base=Join-Path $homeDir 'plugins\marketplaces\longlong-local'
if(!(Test-Path -LiteralPath "$base\desktop-binding.json" -PathType Leaf)){Write-Output '未绑定桌面图标。';return}
$meta=Get-Content -LiteralPath "$base\longlong-meter.install.json" -Encoding UTF8 -Raw|ConvertFrom-Json
if($meta.pluginId -cne 'longlong-meter@longlong-local' -or $meta.version -notmatch '^\d+\.\d+\.\d+$'){throw '安装目录标识错误。'}
. (Join-Path $base 'DesktopShortcut.ps1')
$app=Join-Path $homeDir "plugins\cache\longlong-local\longlong-meter\$($meta.version)\LonglongMeter.exe"
if(Restore-MeterDesktopEntry $base $app){
    Write-Output '已解除桌面绑定，未关闭客户端。本次调试连接会在完全退出 Codex 时结束，下次打开将用普通显示模式。'
}
