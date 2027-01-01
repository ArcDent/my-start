#!/bin/sh
# 脚本通过管道交给 sh，读到最后一行才开始安装，子命令也不能读走脚本。
main() {
    set -eu
    fail() { printf '%s\n' "$1" >&2; exit 1; }

    # manifest.json 是自己写的，格式固定，用不着完整解析。读不到时输出为空。
    field() { sed -n "s/.*\"$2\": *\"\([^\"]*\)\".*/\1/p" "$1/manifest.json" 2>/dev/null || true; }

    command -v curl >/dev/null || fail '没有找到 curl，先安装它，再运行一次。'
    command -v unzip >/dev/null || fail '没有找到 unzip，先安装它，再运行一次。'

    url=https://github.com/ArcDent/my-start/releases/latest/download/my-start.zip
    target=$HOME/my-start-extension
    download='下载失败，原来的版本没有动。'
    incomplete='下载的包不完整，原来的版本没有动。'
    foreign="$target 里不是导航页插件，没有动它。先把它挪走，再运行一次。"
    source="$target 里是导航页的源码，没有动它。先把它挪走，再运行一次。"
    tmp=$(mktemp -d "$HOME/.my-start.XXXXXX") || fail "$download"
    trap '
        if [ -d "$tmp/old" ] && [ ! -e "$target" ]; then
            mv "$tmp/old" "$target" || { echo "原来的版本没能放回去，它在 $tmp/old，改名成 $target 就能恢复。" >&2; exit 1; }
            echo "已恢复原来的版本。" >&2
        fi
        rm -rf "$tmp"
    ' EXIT
    trap 'exit 1' HUP INT TERM

    curl -fsSL "$url" -o "$tmp/my-start.zip" || fail "$download"
    unzip -q "$tmp/my-start.zip" -d "$tmp/new" || fail "$incomplete"
    version=$(field "$tmp/new" version)
    [ -n "$version" ] && [ -f "$tmp/new/index.html" ] && [ -f "$tmp/new/src/main.js" ] || fail "$incomplete"

    old=''
    if [ -e "$target" ] || [ -L "$target" ]; then
        [ -d "$target" ] && [ ! -L "$target" ] || fail "$foreign"
        entries=$(ls -Aq "$target") || fail "$foreign"
        if [ -n "$entries" ]; then
            case "$(field "$target" name)" in 'My Start · '*) ;; *) fail "$foreign" ;; esac
            # 安装包里没有 package.json，有就是克隆或下载的源码，里面可能有没提交的改动。
            [ ! -e "$target/package.json" ] && [ ! -e "$target/.git" ] || fail "$source"
            old=$(field "$target" version)
        fi
        mv "$target" "$tmp/old" || fail '替换文件失败，原来的版本没有动。'
    fi
    mv "$tmp/new" "$target" || fail '替换文件失败。'

    if [ -z "$old" ]; then
        cat <<EOF
已安装 My Start ${version}：${target}

第一次要在 Chrome 里手动加载：
1. 打开 chrome://extensions，开启右上角的「开发者模式」。
2. 点「加载已解压的扩展程序」，选择上面这个文件夹。
3. 如果以前从别的文件夹加载过导航页，先确认新的这个已经同步好收藏，再移除旧的。

以后运行同一条命令就是更新。不要移动这个文件夹。
EOF
    elif [ "$old" = "$version" ]; then
        echo "已经是最新版 ${version}，文件重新装了一遍。"
    else
        echo "已从 $old 更新到 ${version}。新打开的标签页会自动换成新版。"
    fi
}
main </dev/null
