[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$base=Split-Path $PSScriptRoot -Parent
$version=(Get-Content -LiteralPath "$base\marketplace\plugins\longlong-meter\.codex-plugin\plugin.json" -Raw -Encoding UTF8 | ConvertFrom-Json).version
if($version -notmatch '^\d+\.\d+\.\d+$'){throw 'Invalid version'}
$exe=Get-Item -LiteralPath "$base\artifacts\bin\LonglongMeter.exe"
if($exe.VersionInfo.FileVersion -ne "$version.0"){throw 'Compile the matching version first'}
. (Join-Path $PSScriptRoot 'Verify-WebView.ps1')
Test-MeterWebView -Directory (Join-Path $base 'vendor\webview2')
$files=[Reflection.Assembly]::Load([IO.File]::ReadAllBytes($exe.FullName)).GetManifestResourceNames()
$images=@($files | Where-Object {$_ -like '*.webp'})
if($images.Count -ne 55 -or $images -contains 'gpt-angles.webp' -or $images -contains 'gpt.webp'){
    throw 'Build the public source tree with 26 stickers and 29 action sheets, without private portraits.'
}
$paths=@('Install.cmd','Install.ps1','Uninstall.ps1','Restore-Desktop.ps1','tools\DesktopShortcut.ps1','Bind-Desktop.cmd','Restore-Desktop.cmd','README.md','AGENTS.md','LICENSE','THIRD_PARTY_NOTICES.md','CC-BY-NC-SA-4.0.txt',
    'artifacts\bin\LonglongMeter.exe','artifacts\bin\LonglongMeter.exe.config','tools\Get-CodexExecutable.ps1','tools\Verify-WebView.ps1',
    'marketplace\.agents\plugins\marketplace.json','marketplace\plugins\longlong-meter\.codex-plugin\plugin.json',
    'marketplace\plugins\longlong-meter\.mcp.json','marketplace\plugins\longlong-meter\assets\dragon.png','marketplace\plugins\longlong-meter\skills\token-meter\SKILL.md',
    'vendor\webview2\Microsoft.Web.WebView2.Core.dll','vendor\webview2\Microsoft.Web.WebView2.Wpf.dll','vendor\webview2\WebView2Loader.dll',
    'vendor\webview2\LICENSE.txt','vendor\webview2\NOTICE.txt','assets\gijinka\sources.json','assets\gijinka\CREDITS.md')
foreach($asset in 'Friends.gif','Idle.gif','Claude.gif','Meter.png','Mama.jpg','Miku-Long.png','Download.png','Install.png','Customize.png','Agent-Guide.md','examples\threshold-95.patch'){$paths+="docs\$asset"}
$paths+='docs\Studio.png','docs\DayGallery.png','docs\NightGallery.png','docs\Review.png','docs\Prism-Parity.md','docs\Center.png','docs\PetGuide.png','docs\Overview.png','docs\Vial.gif','docs\Models.png','docs\Diary.png','docs\Writer.png','docs\Postcard.png','docs\GlassLight.png','docs\GlassDark.png','assets\journal\lines.json'
Add-Type -AssemblyName System.IO.Compression,System.IO.Compression.FileSystem
$dir=Join-Path $base 'release'
New-Item -ItemType Directory -Path $dir -Force | Out-Null
$name="Miku-Long-$version"
$zip=Join-Path $dir "$name.zip"
$stream=[IO.File]::Open($zip,[IO.FileMode]::Create)
$archive=[IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create,$false)
try{
    foreach($rel in $paths){
        $file=Join-Path $base $rel
        $target="$name/"+$rel.Replace('\','/')
        $entry=$archive.CreateEntry($target,[IO.Compression.CompressionLevel]::Optimal)
        $entry.LastWriteTime=[DateTimeOffset]::new(2026,12,16,0,0,0,[TimeSpan]::Zero)
        $out=$entry.Open()
        try{
            if($file.EndsWith('.ps1')) {
                $bytes=[Text.Encoding]::UTF8.GetBytes([IO.File]::ReadAllText($file))
                $out.Write([byte[]]@(239,187,191),0,3)
                $out.Write($bytes,0,$bytes.Length)
            }else{
                $bytes=[IO.File]::ReadAllBytes($file)
                $out.Write($bytes,0,$bytes.Length)
            }
        }finally{$out.Dispose()}
    }
}finally{$archive.Dispose();$stream.Dispose()}
$digest=(Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash.ToLowerInvariant()
[IO.File]::WriteAllText("$zip.sha256","$digest  $name.zip"+[Environment]::NewLine,[Text.Encoding]::ASCII)
[pscustomobject]@{Archive=$zip;Count=$paths.Count;Bytes=(Get-Item -LiteralPath $zip).Length;SHA256=$digest}
