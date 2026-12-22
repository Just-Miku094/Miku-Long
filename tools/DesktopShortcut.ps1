# Explicit opt-in only. Do not register a Windows logon task, edit a package,
# change a taskbar pin or install any system-wide launcher.
function Set-MeterAutomaticDisplay {
    param([string]$Directory)
    # An explicit request for the composer overrides only the previous
    # independent-view choice. A normal update must preserve that choice.
    $file=Join-Path $Directory 'meter-appearance.json'
    if(!(Test-Path -LiteralPath $file -PathType Leaf)){return}
    $prefs=Get-Content -LiteralPath $file -Raw -Encoding UTF8|ConvertFrom-Json
    if($prefs.mount -ne 'follow'){return}
    $prefs.mount='native'
    $temp=Join-Path $Directory ('meter-auto-'+[guid]::NewGuid().ToString('N')+'.tmp')
    try{
        [IO.File]::WriteAllText($temp,($prefs|ConvertTo-Json -Compress -Depth 12),[Text.UTF8Encoding]::new($false))
        [IO.File]::Replace($temp,$file,[System.Management.Automation.Language.NullString]::Value)
    }finally{if(Test-Path -LiteralPath $temp){Remove-Item -LiteralPath $temp}}
}
function Get-MeterDesktopRecord {
    param([string]$Directory)
    $file=Join-Path $Directory 'desktop-binding.json'
    if(!(Test-Path -LiteralPath $file -PathType Leaf)){return}
    $record=Get-Content -LiteralPath $file -Raw -Encoding UTF8|ConvertFrom-Json
    if($record.pluginId -cne 'longlong-meter@longlong-local' -or $record.mode -cne 'composer' -or
       $record.appId -cne 'OpenAI.Codex_2p2nqsd0c76g0!App' -or $record.name -notin 'ChatGPT.lnk','Codex.lnk' -or
       $record.original -notmatch '^[0-9A-Fa-f]{64}$'){throw '桌面绑定记录无效，已保留现有快捷方式。'}
    $backup=Join-Path $Directory 'original-desktop-link.bin'
    if(!(Test-Path -LiteralPath $backup -PathType Leaf) -or (Get-FileHash -LiteralPath $backup).Hash -ne $record.original){throw '原始快捷方式备份校验失败，已保留现有快捷方式。'}
    return $record
}
function Test-MeterDesktopTarget {
    param([string]$Path,[string]$App,[string]$Directory)
    $shell=New-Object -ComObject WScript.Shell
    $link=$shell.CreateShortcut($Path)
    if($link.Arguments -cne '--open-codex'){return $false}
    if($Directory -and $link.TargetPath -eq (Join-Path $Directory 'plugins\longlong-meter\LonglongMeter.exe')){return $true}
    # Before 2.18.2 the desktop entry targeted a versioned cache. Accept it
    # only from this installation so an ordinary upgrade can migrate it.
    $parent=Split-Path (Split-Path $App -Parent) -Parent
    $pattern='^'+[regex]::Escape($parent)+'\\\d+\.\d+\.\d+\\LonglongMeter\.exe$'
    return $link.TargetPath -match $pattern
}
function Get-MeterOfficialShortcut {
    param([string]$Desktop)
    $shell=New-Object -ComObject Shell.Application
    $folder=$shell.NameSpace($Desktop)
    $wsh=New-Object -ComObject WScript.Shell
    foreach($name in 'ChatGPT.lnk','Codex.lnk'){
        $path=Join-Path $Desktop $name
        if(!(Test-Path -LiteralPath $path -PathType Leaf)){continue}
        $item=$folder.ParseName($name)
        if($item -and $item.ExtendedProperty('System.Link.TargetParsingPath') -ceq 'OpenAI.Codex_2p2nqsd0c76g0!App' -and !$wsh.CreateShortcut($path).Arguments){
            return $name
        }
    }
    throw '桌面上没有指向 Windows 商店版 Codex 的原始 ChatGPT 或 Codex 快捷方式。未改动其他入口。'
}
function Save-MeterDesktopIcon {
    param([string]$Gui,[string]$Directory)
    # Keep the current official icon across Store path changes. Its PNGs stay
    # on this PC and are never included in the plugin or the release archive.
    $assets=Join-Path (Split-Path (Split-Path $Gui -Parent) -Parent) 'assets'
    $parts=@(foreach($size in 16,20,24,32,40,48,64,96,256){
        $source=Join-Path $assets "Square44x44Logo.targetsize-$($size)_altform-unplated.png"
        if(Test-Path -LiteralPath $source -PathType Leaf){
            $bytes=[IO.File]::ReadAllBytes($source)
            if($bytes.Length -gt 24 -and $bytes.Length -lt 1048576 -and [BitConverter]::ToUInt32($bytes,0) -eq 0x474e5089){
                [pscustomobject]@{Size=$size;Data=$bytes}
            }
        }
    })
    if(!$parts.Count){return "$Gui,0"}
    $path=Join-Path $Directory 'codex-desktop.ico'
    $stream=New-Object IO.MemoryStream
    $writer=[IO.BinaryWriter]::new($stream)
    try{
        $writer.Write([uint16]0);$writer.Write([uint16]1);$writer.Write([uint16]$parts.Count)
        $offset=6+16*$parts.Count
        foreach($part in $parts){
            $writer.Write([byte]($part.Size % 256));$writer.Write([byte]($part.Size % 256));$writer.Write([uint16]0)
            $writer.Write([uint16]1);$writer.Write([uint16]32)
            $writer.Write([uint32]$part.Data.Length);$writer.Write([uint32]$offset);$offset+=$part.Data.Length
        }
        foreach($part in $parts){$writer.Write([byte[]]$part.Data)}
        $writer.Flush();[IO.File]::WriteAllBytes($path,$stream.ToArray())
    }finally{$writer.Dispose();$stream.Dispose()}
    return "$path,0"
}
function Set-MeterDesktopEntry {
    param([string]$Directory,[string]$App,[string]$Gui,[string]$Desktop=[Environment]::GetFolderPath('DesktopDirectory'))
    $state=Join-Path $Directory 'desktop-binding.json'
    $backup=Join-Path $Directory 'original-desktop-link.bin'
    $record=Get-MeterDesktopRecord $Directory
    if(!(Test-Path -LiteralPath $App -PathType Leaf) -or !(Test-Path -LiteralPath $Gui -PathType Leaf)){throw '找不到已安装的计数器或 Codex。'}
    $launcher=Join-Path $Directory 'plugins\longlong-meter\LonglongMeter.exe'
    if(!(Test-Path -LiteralPath $launcher -PathType Leaf) -or
       ((Get-Item -LiteralPath $launcher).Attributes -band [IO.FileAttributes]::ReparsePoint) -or
       (Get-FileHash -LiteralPath $launcher).Hash -ne (Get-FileHash -LiteralPath $App).Hash){
        throw '本机插件启动器与已安装版本不一致，已保留原入口。'
    }
    if($record){$name=$record.name}else{$name=Get-MeterOfficialShortcut $Desktop}
    $link=Join-Path $Desktop $name
    if(!(Test-Path -LiteralPath $link -PathType Leaf) -or ((Get-Item -LiteralPath $link).Attributes -band [IO.FileAttributes]::ReparsePoint)){throw '没有可绑定的常规快捷方式。'}
    $before=(Get-FileHash -LiteralPath $link).Hash
    if($record -and $before -ne $record.original -and !(Test-MeterDesktopTarget $link $App $Directory)){throw '快捷方式已由用户修改，已保留。'}
    $temp=Join-Path $Desktop ("Longlong-"+[guid]::NewGuid().ToString('N')+".lnk")
    $created=$false
    try{
        $shell=New-Object -ComObject WScript.Shell
        if($record -and $shell.CreateShortcut($link).TargetPath -eq $launcher -and (Test-MeterDesktopTarget $link $App $Directory)){
            return $name
        }
        $shortcut=$shell.CreateShortcut($temp)
        $shortcut.TargetPath=$launcher
        $shortcut.WorkingDirectory=Split-Path $launcher -Parent
        $shortcut.Arguments='--open-codex'
        $shortcut.Description='打开 ChatGPT 和龙龙内嵌版（本机调试连接）'
        $shortcut.IconLocation=Save-MeterDesktopIcon $Gui $Directory
        $shortcut.Save()
        if(!(Test-MeterDesktopTarget $temp $App $Directory) -or $shell.CreateShortcut($temp).TargetPath -ne $launcher){throw '新快捷方式自检失败。'}
        if(!$record){
            if(Test-Path -LiteralPath $backup){throw '已存在其他原始快捷方式备份，请先检查。'}
            [IO.File]::Copy($link,$backup,$false)
            $created=$true
            if((Get-FileHash -LiteralPath $backup).Hash -ne $before){throw '备份失败。'}
            $record=[ordered]@{pluginId='longlong-meter@longlong-local';mode='composer';appId='OpenAI.Codex_2p2nqsd0c76g0!App';name=$name;original=$before}
            [IO.File]::WriteAllText($state,($record|ConvertTo-Json),[Text.UTF8Encoding]::new($false))
        }
        if((Get-FileHash -LiteralPath $link).Hash -ne $before){throw '原始快捷方式已变化，操作取消。'}
        [IO.File]::Replace($temp,$link,[System.Management.Automation.Language.NullString]::Value)
        $created=$false
    }finally{
        if($created){
            if(Test-Path -LiteralPath $state){Remove-Item -LiteralPath $state}
            if(Test-Path -LiteralPath $backup){Remove-Item -LiteralPath $backup}
        }
        if(Test-Path -LiteralPath $temp){Remove-Item -LiteralPath $temp}
    }
    return $name
}
function Restore-MeterDesktopEntry {
    param([string]$Directory,[string]$App,[string]$Desktop=[Environment]::GetFolderPath('DesktopDirectory'))
    $record=Get-MeterDesktopRecord $Directory
    if(!$record){return $false}
    $link=Join-Path $Desktop $record.name
    $backup=Join-Path $Directory 'original-desktop-link.bin'
    if(Test-Path -LiteralPath $link){
        $before=(Get-FileHash -LiteralPath $link).Hash
        if($before -ne $record.original){
            if(!(Test-MeterDesktopTarget $link $App $Directory)){throw '桌面入口已由用户修改，已保留该入口和原始备份。'}
            $temp=Join-Path $Desktop ("Longlong-"+[guid]::NewGuid().ToString('N')+".lnk")
            try{
                [IO.File]::Copy($backup,$temp,$false)
                if((Get-FileHash -LiteralPath $temp).Hash -ne $record.original -or (Get-FileHash -LiteralPath $link).Hash -ne $before){throw '恢复前校验失败。'}
                [IO.File]::Replace($temp,$link,[System.Management.Automation.Language.NullString]::Value)
            }finally{if(Test-Path -LiteralPath $temp){Remove-Item -LiteralPath $temp}}
        }
        if((Get-FileHash -LiteralPath $link).Hash -ne $record.original){throw '请保留原始快捷方式备份。'}
    }else{
        # Respect a user intentionally removing a desktop shortcut.
        Write-Warning '原快捷方式已移走，未在桌面重新创建。'
    }
    Remove-Item -LiteralPath (Join-Path $Directory 'desktop-binding.json')
    Remove-Item -LiteralPath $backup
    $icon=Join-Path $Directory 'codex-desktop.ico'
    if(Test-Path -LiteralPath $icon){Remove-Item -LiteralPath $icon}
    return $true
}
