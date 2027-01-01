# My Start · 我的导航页

Chrome 新标签页扩展，带时钟、搜索、分组收藏和最近打开，提供海报和 Carbon猫猫两套风格。页面不用打包，也没有运行时依赖。另带一个很小的同步服务，可以部署到自己的服务器，让几台设备共用一份收藏和设置。不用它也能正常使用。

> Carbon猫猫的形象来自 [RiceDebuCat](https://github.com/ricedebucat-glitch) 的作品「PROJECT CARBON · C06」，按 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) 使用，不可商用，详见[致谢](#致谢)。

## 安装

macOS 和 Linux：

```sh
curl -fsSL https://github.com/ArcDent/my-start/releases/latest/download/install.sh | sh
```

Windows，在 PowerShell 里运行：

```powershell
iwr https://github.com/ArcDent/my-start/releases/latest/download/install.ps1 -OutFile $env:TEMP\install.ps1 -UseBasicParsing; if ($?) { powershell -ExecutionPolicy Bypass -File $env:TEMP\install.ps1 }
```

扩展会装到用户目录下的 `my-start-extension`。第一次要手动加载：

1. 在 Chrome 打开 `chrome://extensions`，开启「开发者模式」。
2. 点「加载已解压的扩展程序」，选择用户目录下的 `my-start-extension`。Chrome 不允许商店以外的扩展跳过这一步。
3. 确认权限和新标签页变更后，按 `⌘ T`（Windows：`Ctrl T`）打开。

**更新**时运行同一条命令。新打开的标签页就是新版，不用去扩展管理页重新加载，数据保留。开发者模式要一直开着。扩展管理页上的版本号可能晚一点才变，重启 Chrome 就会更新。

**从仓库文件夹换过来**时，Chrome 会把它当成新扩展。先导出备份，在新扩展里导入，页面风格和服务器地址要重新选、重新填，确认没问题后再移除旧的。用了同步服务的，填好服务器地址后收藏和设置会自动取回。改代码的人仍然可以直接加载仓库文件夹。

- **启动页**：在 `chrome://settings/onStartup` 选择「打开新标签页」。选了「继续浏览上次打开的网页」时，Chrome 会优先恢复上次会话。
- **主页按钮**：在 `chrome://settings/appearance` 开启「显示主页按钮」，选择「新标签页」。

**权限**：

- `history`：从浏览历史里找出最近访问过的已收藏网站。Chrome 可能显示“读取和更改浏览记录”，但页面只读取，不修改历史。
- 访问同步服务器：安装时不申请。在设置里填了服务器地址并保存时，Chrome 才会问是否允许访问那一台，换地址或清空后自动收回。

**不要移动扩展文件夹**：Chrome 按文件夹路径给扩展分配 ID，换了位置就读不到原来的本地数据。要搬的话，先导出备份，在新位置加载后再导入。无痕窗口不支持替换新标签页。

## 使用

- **搜索**：左侧可切换 Google、Bing、百度、DuckDuckGo。输入关键词后回车是搜索，输入域名或网址是直接打开。按 `/` 聚焦搜索框，`Esc` 清空。
- **找收藏**：输入时跨全部分组匹配名称、网址、全拼和首字母，比如 `zhihu`、`xhs`。匹配在本机完成。拼音不做多音字判断和拼写纠错。
- **收藏**：平时最多显示 10 个，展开后末尾出现添加入口。点「编辑」后选网站修改；移除要点两次确认，10 秒内可以撤销。最多 200 个。
- **网址**：只接受不带用户名和密码的 http(s) 链接。省略协议时，内网、Tailscale 和 `*.local` 地址补 `http`，其余补 `https`。
- **分组**：点「编辑分组」改名、新增或移除，1 到 20 个。移除分组会把里面的网站转到指定分组，不删除收藏，10 秒内可以撤销。打开页面时先显示「学习」分组，没有它就显示第一个。
- **外观**：右上角按钮在浅色、深色、自动之间切换，自动跟随系统。旁边是专注模式，会收起最近打开。系统开启「减少动态效果」时不播动画。
- **页面风格**：默认是海报，可在设置最上面的「页面风格（仅本机）」换成 Carbon猫猫，猫的形象来自 RiceDebuCat 的作品「PROJECT CARBON · C06」，见[致谢](#致谢)。风格只记在这台电脑的这个浏览器里，不同步，也不进备份。Carbon猫猫是构成主义版式，内容排在左边，右边是一块红色楔形和一只猫，深浅两色各有一只。「最近」和搜索引擎只显示图标，窄窗口里猫会移到页脚或隐藏。每种操作有自己的动效。
- **时钟**：设置里可以改标题、时区，关掉秒数。
- **最近打开**：从最近最多 10000 条历史里找出已收藏的网站，按访问时间列前 5 个，海报显示名称，Carbon猫猫显示图标。同一来源（协议、域名、端口）只列一次。
- **同步**：在设置的「服务器同步」里填自己的服务器地址，比如 `http://192.168.1.1:8768`，留空就不同步。每台设备各填一次，地址只存在本机，不进备份。服务器怎么搭见 [DEPLOY.md](DEPLOY.md)。
- **备份**：设置里可以导出和导入收藏、分组、设置和便签，文件上限 1 MB。导入前要确认；导入后、有别的改动之前可以撤销。

页面不再显示便签。以前写的便签仍会保存、同步，也包含在备份里。

## 数据放在哪

- 收藏和设置存在扩展的 `localStorage`，填了服务器地址才会同步，同步规则见 [DEPLOY.md](DEPLOY.md)。清除站点数据或卸载扩展会丢失本地副本，请定期导出备份。
- 浏览历史只在当前页面里临时筛选，不写进配置、备份或服务器，原因见[决策记录](docs/adr/0001-local-browser-history.md)。
- 自己添加的网站，图标直接向目标站点的根目录请求，不经过第三方，也不带收藏的具体路径。成功的图标地址在本机记 30 天，最多 200 条，不进备份和同步。
- 便签和备份都没有加密，不要存密码、API key 或 token。

## 开发

需要 Node 22 以上。改完页面代码后刷新标签页就生效，改 `manifest.json` 后，离开导航页时扩展会自己重新加载，也可以在扩展管理页手动点。

| 目录 | 内容 |
|---|---|
| `index.html`、`styles/` | 页面结构和样式，`styles/` 下有 `poster.css`、`constructivism.css` 和负责风格选择与切换转场的 `picker.css` |
| `src/` | 页面代码，入口是 `src/main.js` |
| `shared/state.js` | 数据定义和校验，扩展和同步服务共用 |
| `server/index.js` | 同步服务，部署方法见 [DEPLOY.md](DEPLOY.md) |
| `design/` | 样式稿，双击 `design/index.html` 就能看，由命令生成；`design/ui-mockup/` 是 Carbon猫猫定稿时的手写样式稿，`npm run design` 不会更新它 |
| `art/` | Carbon猫猫风格用的猫图，来源和许可见 [art/SOURCES.md](art/SOURCES.md) |
| `vendor/`、`icons/` | 随项目分发的拼音库和品牌图标，来源见 [icons/SOURCES.md](icons/SOURCES.md) |
| `scripts/install.sh`、`scripts/install.ps1` | macOS、Linux 和 Windows 的安装与更新脚本 |
| `.github/workflows/release.yml` | 推送版本标签后检查版本号、跑测试、打包并发布到 Releases |

```sh
npm ci                   # 安装开发依赖
npm test                 # 单元测试，并检查样式稿有没有过期、文件里有没有私有地址
npm run test:browser     # 用隔离的无头 Chrome 测版式、操作、动效、图标和真实扩展
npm run test:extension   # 只测真实扩展和两台设备之间的同步
npm run design           # 改了 index.html 或 src/ 之后，重新生成样式稿
npm run build            # 只在升级拼音库或 esbuild 时需要
```

浏览器测试只连本机临时起的同步服务，不碰你的 Chrome 数据。Chrome 不在默认位置时，用 `CHROME_PATH` 指定。

## 发版

发版前确保工作区是干净的，下面以 `1.4.0` 为例：

1. 在 [CHANGELOG.md](CHANGELOG.md) 写好这一版，提交。
2. 运行 `npm run test:browser`，确认通过。
3. 运行 `npm version 1.4.0 -m "发布 %s"`，它会改好 `manifest.json`、`package.json` 和 `package-lock.json` 的版本号，提交并打上 `v1.4.0`。
4. 运行 `git push origin main v1.4.0`。
5. GitHub Actions 会检查版本号、跑测试、打包，然后发布到 Releases；失败时不会发布。

本机想看打出来的包，运行 `npm run package`，结果在 `dist/`。

## 致谢

感谢 RiceDebuCat 创作并开放分享这两只猫，Carbon猫猫这套风格才真正立得住。

这两张猫图取自 RiceDebuCat 的作品「PROJECT CARBON · C06」。作者的 GitHub 账号是 [`ricedebucat-glitch`](https://github.com/ricedebucat-glitch)，原作品在 [h5-wallpapers](https://github.com/ricedebucat-glitch/h5-wallpapers) 仓库的 `carbon-c06/` 目录。Steam 创意工坊也有发布，名为「[GEMINI 4 // PROJECT CARBON C-06 临界态](https://steamcommunity.com/sharedfiles/filedetails/?id=3851058001)」，本项目用的是创意工坊的版本。作者在仓库里说明，角色是个人设定的虚构形象，和原作版权方无关。

我们从壁纸里取出人物，去掉背景和边缘的紫色，裁切并压成 WebP，分别用于浅色外观的 `art/graphite.webp` 和深色外观的 `art/diamond.webp`。原作和改动后的图片都使用 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) 许可，可以修改和非商业分享，要署名并注明来源，不能商用。带着这两张图的插件包也不能商用，完整说明见 [art/SOURCES.md](art/SOURCES.md)。

品牌图标、界面图标和拼音库的来源分别见 [icons/SOURCES.md](icons/SOURCES.md) 和 `vendor/`。

## 许可

本项目的代码、样式和文档由 ArcDent 编写，和猫图一样按 [CC BY-NC 4.0](LICENSE) 发布：可以使用、修改和非商业分享，要署名并注明来源，不能商用。

下面几样不归本项目授权，各按原来的许可：

- 猫图是 RiceDebuCat 的作品，署名和来源见上面的[致谢](#致谢)。
- 界面图标和搜索引擎图标见 [icons/LICENSES.txt](icons/LICENSES.txt) 和 [icons/SOURCES.md](icons/SOURCES.md)，品牌名称和商标归各自所有者。
- 拼音库 tiny-pinyin 见 `vendor/` 里的许可说明。

更多：[变更日志](CHANGELOG.md)
