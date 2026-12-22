param([ValidateSet('App','Probe','Tests','Interactions','Composer','Layer','All')][string]$Target='All')
$ErrorActionPreference='Stop'
$base=Split-Path $PSScriptRoot -Parent
$framework=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$csc=Join-Path $framework 'csc.exe'
if(!(Test-Path -LiteralPath $csc)){throw 'Windows .NET Framework 4.8 is required.'}
$dest=Join-Path $base 'artifacts\bin'
New-Item -ItemType Directory -Path $dest -Force | Out-Null
Push-Location $base
try{
    $common=@('/nologo','/optimize+','/platform:x64','/codepage:65001','/warn:4','/r:System.Web.Extensions.dll')
    $ui=@('/r:System.Xaml.dll','/r:System.Drawing.dll','/r:System.Windows.Forms.dll',
          "/r:$framework\WPF\UIAutomationClient.dll","/r:$framework\WPF\UIAutomationTypes.dll","/r:$framework\WPF\WindowsBase.dll","/r:$framework\WPF\PresentationCore.dll","/r:$framework\WPF\PresentationFramework.dll")
    if($Target -in 'All','App','Interactions','Layer'){
        $sdk=Join-Path $base 'vendor\webview2'
        . (Join-Path $PSScriptRoot 'Verify-WebView.ps1')
        Test-MeterWebView -Directory $sdk
        foreach($file in 'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.Wpf.dll','WebView2Loader.dll'){
            Copy-Item -LiteralPath (Join-Path $sdk $file) -Destination $dest -Force
        }
        $ui+="/r:$sdk\Microsoft.Web.WebView2.Core.dll","/r:$sdk\Microsoft.Web.WebView2.Wpf.dll"
    }
    $companionAssets=@('/resource:src\Layer.js,Layer.js','/resource:src\Companions.js,Companions.js','/resource:src\Motion.js,Motion.js','/resource:src\Actions.js,Actions.js','/resource:src\Companions.css,Companions.css','/resource:assets\gijinka\catalog.json,catalog.json','/resource:assets\gijinka\actions\frames.json,frames.json')
    $companionAssets+='/resource:src\Center.js,Center.js','/resource:src\Center.css,Center.css','/resource:src\Overview.js,Overview.js','/resource:src\Overview.css,Overview.css'
    $companionAssets+='/resource:src\Journal.js,Journal.js','/resource:src\JournalWriter.js,JournalWriter.js','/resource:src\Journal.css,Journal.css','/resource:src\Glass.css,Glass.css','/resource:src\ModelPlot.js,ModelPlot.js','/resource:assets\journal\lines.json,lines.json'
    $companionAssets+='/resource:src\Studio.css,Studio.css','/resource:src\Studio.js,Studio.js','/resource:src\StudioSchema.json,StudioSchema.json','/resource:src\StudioLocale.json,StudioLocale.json','/resource:src\StudioSkin.js,StudioSkin.js','/resource:src\StudioWorkspace.js,StudioWorkspace.js','/resource:src\StudioAssist.js,StudioAssist.js','/resource:src\StudioStage.js,StudioStage.js','/resource:src\StudioStorage.js,StudioStorage.js','/resource:src\StudioInsights.js,StudioInsights.js'
    $voices=Get-Content -LiteralPath 'assets\journal\lines.json' -Raw -Encoding UTF8 | ConvertFrom-Json
    if($voices.Count -ne 4){throw 'Expected four companion voices'}
    $sheets=@('lift-sun','lift-moon','home','air-moon','air-sun','land-moon','land-sun','tumble','office-claude')
    foreach($kind in 'walk','recover','social','idle','rest'){
        foreach($who in 'gpt','gemini','claude','deepseek'){$sheets+="$kind-$who"}
    }
    foreach($sheet in $sheets){
        $asset=Get-Item -LiteralPath "assets\gijinka\actions\anim-$sheet.webp"
        if($asset.Length -lt 1 -or $asset.Length -gt 800000){throw "Embedded action sheet exceeds the transport limit $sheet"}
        $companionAssets+="/resource:assets\gijinka\actions\anim-$sheet.webp,anim-$sheet.webp"
    }
    $gallery=Get-Content -LiteralPath 'assets\gijinka\catalog.json' -Raw -Encoding UTF8 | ConvertFrom-Json
    foreach($member in $gallery) {
        $key=$member.key
        if($key -notin 'gpt','gemini','claude','deepseek'){throw 'Invalid character identifier'}
        if(Test-Path -LiteralPath 'assets\gijinka\gpt-angles.webp' -PathType Leaf){
            $companionAssets+="/resource:assets\gijinka\$key.webp,$key.webp","/resource:assets\gijinka\$key-angles.webp,$key-angles.webp"
        }
        foreach($choice in $member.options) {
            $name=$choice[0]
            if($name -notmatch "^$key-[a-z0-9_-]+$"){throw 'Invalid sticker asset'}
            $companionAssets+="/resource:assets\gijinka\stickers\$name.webp,$name.webp"
        }
    }
    if($Target -in 'All','Probe'){
        & $csc @common '/target:exe' "/out:$dest\Probe.exe" 'src\Usage.cs' 'src\Source.cs' 'src\LocalTotals.cs' 'tests\Probe.cs'
        if($LASTEXITCODE){throw 'Probe build failed'}
    }
    if($Target -in 'All','Tests'){
        & $csc @common '/target:exe' "/out:$dest\Tests.exe" 'src\Usage.cs' 'src\Source.cs' 'src\LocalTotals.cs' 'src\Placement.cs' 'src\JournalPort.cs' 'src\StudioPort.cs' 'tests\Tests.cs'
        if($LASTEXITCODE){throw 'Test build failed'}
        & "$dest\Tests.exe"
        if($LASTEXITCODE){throw 'Checks failed'}
    }
    if($Target -in 'All','Interactions'){
        & $csc @common @ui '/target:exe' "/out:$dest\Interactions.exe" '/main:Longlong.Meter' '/win32manifest:src\app.manifest' '/r:System.Management.dll' @companionAssets '/resource:src\Prism.js,Prism.js' '/resource:src\Prism.css,Prism.css' '/resource:src\Instrument.css,Instrument.css' '/resource:src\Panel.xaml,Panel.xaml' '/resource:src\Bar.xaml,Bar.xaml' 'src\Usage.cs' 'src\Source.cs' 'src\LocalTotals.cs' 'src\Placement.cs' 'src\JournalPort.cs' 'src\StudioPort.cs' 'src\Windows.cs' 'src\Composer.cs' 'src\Views.cs' 'src\Meter.cs' 'src\DesktopEntry.cs' 'src\ClientPage.cs' 'src\Layer.cs' 'src\Embed.cs' 'src\Program.cs' 'tests\Interactions.cs'
        if($LASTEXITCODE){throw 'Interaction test build failed'}
        Copy-Item -LiteralPath 'src\App.config' -Destination "$dest\Interactions.exe.config" -Force
        & "$dest\Interactions.exe"
        if($LASTEXITCODE){throw 'Interaction checks failed'}
    }
    if($Target -in 'All','Composer'){
        & $csc @common @ui '/target:exe' "/r:$framework\WPF\UIAutomationProvider.dll" "/out:$dest\ComposerCheck.exe" '/win32manifest:src\app.manifest' 'src\Usage.cs' 'src\Source.cs' 'src\LocalTotals.cs' 'src\Placement.cs' 'src\JournalPort.cs' 'src\StudioPort.cs' 'src\Windows.cs' 'src\Composer.cs' 'tests\ComposerCheck.cs'
        if($LASTEXITCODE){throw 'Composer test build failed'}
        Copy-Item -LiteralPath 'src\App.config' -Destination "$dest\ComposerCheck.exe.config" -Force
        & "$dest\ComposerCheck.exe"
        if($LASTEXITCODE){throw 'Composer tests failed'}
    }
    if($Target -in 'All','Layer'){
        & $csc @common @ui '/target:exe' "/out:$dest\LayerCheck.exe" '/main:Longlong.CompanionLayer' '/win32manifest:src\app.manifest' '/r:System.Management.dll' @companionAssets '/resource:src\Prism.js,Prism.js' '/resource:src\Prism.css,Prism.css' '/resource:src\Instrument.css,Instrument.css' 'src\Usage.cs' 'src\Source.cs' 'src\LocalTotals.cs' 'src\Placement.cs' 'src\JournalPort.cs' 'src\StudioPort.cs' 'src\Windows.cs' 'src\Layer.cs' 'src\Embed.cs' 'tests\LayerCheck.cs'
        if($LASTEXITCODE){throw 'Layer test build failed'}
        Copy-Item -LiteralPath 'src\App.config' -Destination "$dest\LayerCheck.exe.config" -Force
        & "$dest\LayerCheck.exe"
        if($LASTEXITCODE){throw 'Layer checks failed'}
    }
    if($Target -in 'All','App'){
        $outName='LonglongMeter.exe'
        & (Join-Path $PSScriptRoot 'New-Icon.ps1') -Destination "$dest\meter.ico"
        & $csc @common @ui '/target:winexe' "/win32icon:$dest\meter.ico" "/out:$dest\$outName" '/win32manifest:src\app.manifest' '/r:System.Management.dll' @companionAssets '/resource:src\Prism.js,Prism.js' '/resource:src\Prism.css,Prism.css' '/resource:src\Instrument.css,Instrument.css' '/resource:src\Panel.xaml,Panel.xaml' '/resource:src\Bar.xaml,Bar.xaml' 'src\Usage.cs' 'src\Source.cs' 'src\LocalTotals.cs' 'src\Placement.cs' 'src\JournalPort.cs' 'src\StudioPort.cs' 'src\Windows.cs' 'src\Composer.cs' 'src\Views.cs' 'src\Meter.cs' 'src\DesktopEntry.cs' 'src\ClientPage.cs' 'src\Layer.cs' 'src\Embed.cs' 'src\Program.cs'
        if($LASTEXITCODE){throw 'Application build failed'}
        Copy-Item -LiteralPath 'src\App.config' -Destination "$dest\$outName.config" -Force
    }
}finally{Pop-Location}
