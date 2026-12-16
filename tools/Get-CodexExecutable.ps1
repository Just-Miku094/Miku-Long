function Get-CodexExecutable {
    $live=Get-Process -Name codex -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '*\OpenAI.Codex_*\app\resources\codex.exe' } | Select-Object -First 1
    if($live){return $live.Path}
    if(Get-Command Get-AppxPackage -ErrorAction SilentlyContinue){
        $pkg=Get-AppxPackage -Name OpenAI.Codex -ErrorAction SilentlyContinue | Select-Object -First 1
        if($pkg){
            $path=Join-Path $pkg.InstallLocation 'app\resources\codex.exe'
            if(Test-Path -LiteralPath $path -PathType Leaf){return $path}
        }
    }
    foreach($candidate in @("$env:LOCALAPPDATA\Programs\Codex\app\resources\codex.exe","$env:ProgramFiles\Codex\app\resources\codex.exe")){
        if(Test-Path -LiteralPath $candidate -PathType Leaf){return $candidate}
    }
    $cli=Get-Command codex.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if($cli){return $cli.Source}
    throw '未找到 Codex 桌面端的命令行程序。'
}
