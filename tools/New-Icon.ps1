param([Parameter(Mandatory)][string]$Destination,
    [string]$Artwork=(Join-Path (Split-Path $PSScriptRoot -Parent) 'marketplace\plugins\longlong-meter\assets\dragon.png'),
    [string]$PluginPng)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
# Encode the same transparent avatar at native Windows and Codex icon sizes.
function ConvertTo-MeterIconFrame {
    param([Drawing.Image]$InputImage,[int]$Size)
    $bitmap=[Drawing.Bitmap]::new($Size,$Size,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $gfx=[Drawing.Graphics]::FromImage($bitmap)
    $memory=[IO.MemoryStream]::new()
    try{
        $gfx.Clear([Drawing.Color]::Transparent)
        $gfx.CompositingQuality=[Drawing.Drawing2D.CompositingQuality]::HighQuality
        $gfx.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $gfx.PixelOffsetMode=[Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $scale=$Size/[Math]::Max($InputImage.Width,$InputImage.Height)
        $w=[int]($InputImage.Width*$scale)
        $h=[int]($InputImage.Height*$scale)
        $gfx.DrawImage($InputImage,[Drawing.Rectangle]::new([int](($Size-$w)/2),[int](($Size-$h)/2),$w,$h))
        $bitmap.Save($memory,[Drawing.Imaging.ImageFormat]::Png)
        return ,$memory.ToArray()
    }finally{$memory.Dispose();$gfx.Dispose();$bitmap.Dispose()}
}
$source=[Drawing.Image]::FromFile([IO.Path]::GetFullPath($Artwork))
try{
    if($PluginPng){[IO.File]::WriteAllBytes($PluginPng,(ConvertTo-MeterIconFrame $source 384))}
    $sizes=@(16,20,24,32,40,48,64,96,128,256)
    $out=[IO.BinaryWriter]::new([IO.File]::Create($Destination))
    try{
        $out.Write([uint16]0);$out.Write([uint16]1);$out.Write([uint16]$sizes.Count)
        $offset=6+16*$sizes.Count
        $frames=@()
        foreach($size in $sizes){
            [byte[]]$bytes=ConvertTo-MeterIconFrame $source $size
            $frames+=,$bytes
            $dim=[byte]($size%256)
            $out.Write($dim);$out.Write($dim);$out.Write([uint16]0)
            $out.Write([uint16]1);$out.Write([uint16]32)
            $out.Write([uint32]$bytes.Length);$out.Write([uint32]$offset)
            $offset+=$bytes.Length
        }
        foreach($bytes in $frames){$out.Write([byte[]]$bytes)}
    }finally{$out.Dispose()}
}finally{$source.Dispose()}
