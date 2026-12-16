function Test-MeterWebView {
    param([Parameter(Mandatory=$true)][string]$Directory)
    # Microsoft.Web.WebView2 1.0.3650.58, net462 + win-x64.
    $checks = [ordered]@{
        'Microsoft.Web.WebView2.Core.dll' = '2B999D1775004E98B32F281F4518F3952DF650970748527EF5B54FA9979D6C9C'
        'Microsoft.Web.WebView2.Wpf.dll'  = '6D329162B460515A849C693518FF626A1A3363E79D549CFD6822E5601F24603E'
        'WebView2Loader.dll'              = '8427B1FC58EC707813E5C0A51EB5D69397BB333250A7B891BE4D3B123F1E0F1C'
        'LICENSE.txt'                     = '0AF8F1B807512AAE39C2AC1AA4D0CAE65CABECB6FD554B8439A5162A0D6ECA55'
        'NOTICE.txt'                      = '106423785C5B7EBA0A8E61D1837F2132E9C828E20AD530F565D981C1DF60DD90'
    }
    foreach($name in $checks.Keys){
        $path=Join-Path $Directory $name
        if(!(Test-Path -LiteralPath $path -PathType Leaf) -or (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $checks[$name]){
            throw "WebView2 component missing or SHA-256 mismatch ($name)"
        }
    }
}
