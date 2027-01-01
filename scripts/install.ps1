# 保留 UTF-8 BOM，否则 Windows PowerShell 5.1 会读错中文。
$ErrorActionPreference = 'Stop'

function Fail($message) {
    [Console]::Error.WriteLine($message)
    exit 1
}

function Read-Manifest($folder) {
    Get-Content -LiteralPath (Join-Path $folder 'manifest.json') -Encoding UTF8 -Raw | ConvertFrom-Json
}

# 进度条会让 Windows PowerShell 5.1 的下载慢很多。
$ProgressPreference = 'SilentlyContinue'
$url = 'https://github.com/ArcDent/my-start/releases/latest/download/my-start.zip'
$target = Join-Path $HOME 'my-start-extension'
$tmp = Join-Path $HOME ('.my-start.' + [guid]::NewGuid())
$zip = Join-Path $tmp 'my-start.zip'
$new = Join-Path $tmp 'new'
$backup = Join-Path $tmp 'old'
$old = $null
$keep = $false
try {
    $failure = '下载失败，原来的版本没有动。'
    [void][IO.Directory]::CreateDirectory($tmp)
    Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing

    $failure = '下载的包不完整，原来的版本没有动。'
    Expand-Archive -LiteralPath $zip -DestinationPath $new
    $version = (Read-Manifest $new).version
    if (-not $version -or -not (Test-Path -LiteralPath "$new/index.html") -or -not (Test-Path -LiteralPath "$new/src/main.js")) { Fail $failure }

    $failure = "$target 里不是导航页插件，没有动它。先把它挪走，再运行一次。"
    $exists = Test-Path -LiteralPath $target
    if ($exists) {
        $item = Get-Item -LiteralPath $target -Force
        if (-not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { Fail $failure }
        if (Get-ChildItem -LiteralPath $target -Force) {
            $manifest = Read-Manifest $target
            if ($manifest.name -cnotlike 'My Start · *') { Fail $failure }
            # 安装包里没有 package.json，有就是克隆或下载的源码，里面可能有没提交的改动。
            if ((Test-Path -LiteralPath "$target/package.json") -or (Test-Path -LiteralPath "$target/.git")) { Fail "$target 里是导航页的源码，没有动它。先把它挪走，再运行一次。" }
            $old = $manifest.version
        }
    }

    $failure = '替换文件失败，原来的版本没有动。'
    if ($exists) { [IO.Directory]::Move($target, $backup) }
    $failure = '替换文件失败。'
    [IO.Directory]::Move($new, $target)
} catch {
    Fail $failure
} finally {
    if ([IO.Directory]::Exists($backup) -and -not [IO.Directory]::Exists($target)) {
        try {
            [IO.Directory]::Move($backup, $target)
            [Console]::Error.WriteLine('已恢复原来的版本。')
        } catch {
            [Console]::Error.WriteLine("原来的版本没能放回去，它在 $backup，改名成 $target 就能恢复。")
            $keep = $true
        }
    }
    if (-not $keep -and [IO.Directory]::Exists($tmp)) { Remove-Item -LiteralPath $tmp -Recurse -Force }
}

if (-not $old) {
    @"
已安装 My Start $version：$target

第一次要在 Chrome 里手动加载：
1. 打开 chrome://extensions，开启右上角的「开发者模式」。
2. 点「加载已解压的扩展程序」，选择上面这个文件夹。
3. 如果以前从别的文件夹加载过导航页，先确认新的这个已经同步好收藏，再移除旧的。

以后运行同一条命令就是更新。不要移动这个文件夹。
"@
} elseif ($old -eq $version) {
    "已经是最新版 $version，文件重新装了一遍。"
} else {
    "已从 $old 更新到 $version。新打开的标签页会自动换成新版。"
}
