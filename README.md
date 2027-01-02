<h1 align="center">My Start · 我的导航页</h1>

<p align="center">
  把 Chrome 的新标签页换成自己的导航页。<br>
  时钟、搜索和收藏都在一页里，旁边还可以站一只猫。
</p>

<p align="center">
  <a href="#安装">安装</a> ·
  <a href="#能做什么">能做什么</a> ·
  <a href="#几台电脑一份收藏">多台同步</a> ·
  <a href="#使用说明">使用说明</a> ·
  <a href="#常见问题">常见问题</a> ·
  <a href="#隐私">隐私</a> ·
  <a href="#致谢与许可">致谢与许可</a>
</p>

<p align="center">
  <img src="docs/images/hero.webp" width="100%" alt="在设置里点一下 CARBON猫猫，蓝色海报被一道红边斜着切开，换成红黑配色和一只猫，再点右上角按钮切到深色，猫也换了一只">
</p>

## 两套风格

- 海报像一张单色印刷品，只用一种油墨，时钟下面的刻度尺每秒走一格。
- CARBON猫猫把红色从搜索框一直铺到猫身后，浅色和深色是两只不同的猫。猫身后有一颗慢慢转的晶体，浅色是 C60，深色是金刚石，点一下猫会闪光。

<table>
  <tr>
    <th width="50%">海报（默认）</th>
    <th width="50%">CARBON猫猫</th>
  </tr>
  <tr>
    <td><img src="docs/images/poster-light.webp" alt="海报风格，浅色：米白纸上印着蓝色的时钟、搜索和收藏"></td>
    <td><img src="docs/images/cat-light.webp" alt="CARBON猫猫风格，浅色：左边是收藏，右边是黑衣的猫"></td>
  </tr>
  <tr>
    <td><img src="docs/images/poster-dark.webp" alt="海报风格，深色：深蓝底配浅蓝字"></td>
    <td><img src="docs/images/cat-dark.webp" alt="CARBON猫猫风格，深色：换成穿白色外套的猫"></td>
  </tr>
</table>

窗口变窄时，猫会自己让位：宽窗口里站在右边，竖着的窗口里挪到页脚，再窄就先走开，把地方留给收藏。

<p align="center">
  <img src="docs/images/sizes.webp" width="100%" alt="三种宽度的窗口：宽窗口里猫在右边，竖窗口里猫在页脚，很窄的窗口里没有猫">
</p>

## 能做什么

<table>
  <tr>
    <td width="50%" valign="top">
      <b>记得一点就能找到</b><br>
      在搜索框里输入名称、网址、全拼或首字母，<code>xhs</code> 就能找到小红书。所有分组一起找。想搜网页，直接回车。<br><br>
      <img src="docs/images/search.webp" alt="依次输入 xhs、zhihu、ai，收藏跟着只剩下匹配的那几个">
    </td>
    <td width="50%" valign="top">
      <b>分组一点就换</b><br>
      开发、学习、娱乐各放各的，名字和数量自己定。平时只露出 10 个，点「展开」看全部。<br><br>
      <img src="docs/images/groups.webp" alt="在开发、AI、娱乐和全部之间切换，再展开全部收藏">
    </td>
  </tr>
  <tr>
    <td valign="top">
      <b>加网站，填两格就行</b><br>
      写上名称和网址，不用打 <code>https://</code>。图标会自己去那个网站找，找不到就显示名称的第一个字。<br><br>
      <img src="docs/images/add.webp" alt="展开收藏，点添加网站，填入家里的 NAS 和 nas.local:5000，保存后出现在列表里">
    </td>
    <td valign="top">
      <b>手滑了能撤销</b><br>
      移除要点两次才算数。真删错了，10 秒内点「撤销」，网站回到原来的位置。<br><br>
      <img src="docs/images/edit.webp" alt="进入编辑，打开知乎，点两次移除，再点撤销恢复">
    </td>
  </tr>
  <tr>
    <td valign="top">
      <b>白天、晚上、专注</b><br>
      右上角切换浅色、深色和自动，自动会跟随系统。旁边的专注按钮会收起「最近」，只留搜索和收藏。<br><br>
      <img src="docs/images/theme.webp" alt="点外观按钮，深色从按钮处扩散开，再点专注按钮，底部的最近打开收起又出现">
    </td>
    <td valign="top">
      <b>刚去过的，就在手边</b><br>
      「最近」列出你最近访问过的 5 个收藏。海报直接写名称，CARBON猫猫只放图标，指到时才显示名称。<br><br>
      <img src="docs/images/recent.webp" alt="鼠标依次指到最近的五个图标，旁边显示网站名称">
    </td>
  </tr>
</table>

## 几台电脑，一份收藏

左边这台把标题改成「摸鱼指挥部」，切到右边那台，标题已经跟着变了。收藏、分组和设置都会同步，页面风格各用各的。

<p align="center">
  <img src="docs/images/sync.webp" width="100%" alt="左边的海报风格改了页面标题并保存，右边的 CARBON猫猫随后显示同样的标题">
</p>

1. 在自己的服务器上用 Docker 跑起同步服务，步骤见 [DEPLOY.md](DEPLOY.md)。
2. 在每台电脑的「设置 → 服务器同步」里填上它的地址，比如 `http://192.168.1.1:8768`。

两台都改过、对不上的时候，它会停下来问你留哪一份，不会悄悄盖掉。不需要同步就什么都不填，扩展照常用。

## 安装

**1. 下载**

macOS 和 Linux，在终端运行：

```sh
curl -fsSL https://github.com/ArcDent/my-start/releases/latest/download/install.sh | sh
```

Windows，在 PowerShell 里运行：

```powershell
iwr https://github.com/ArcDent/my-start/releases/latest/download/install.ps1 -OutFile $env:TEMP\install.ps1 -UseBasicParsing; if ($?) { powershell -ExecutionPolicy Bypass -File $env:TEMP\install.ps1 }
```

**2. 加载到 Chrome**

Chrome 不允许商店以外的扩展自动加载，所以第一次要手动来：

1. 打开 `chrome://extensions`，开启「开发者模式」，以后也要一直开着。
2. 点「加载已解压的扩展程序」，选择用户目录下的 `my-start-extension`。
3. 确认权限和新标签页变更，macOS 按 <kbd>⌘</kbd> <kbd>T</kbd>，Windows 按 <kbd>Ctrl</kbd> <kbd>T</kbd> 打开。

**3. 以后更新**

再运行一次同样的命令。之后新打开的标签页就是新版，收藏和设置都在。

> [!IMPORTANT]
> 不要移动 `my-start-extension` 文件夹，换了位置就读不到原来的收藏。一定要搬的话，先导出备份，在新位置加载后再导入。

## 使用说明

| 按键 | 作用 |
|---|---|
| <kbd>/</kbd> | 跳到搜索框 |
| <kbd>Enter</kbd> | 搜索输入的内容。输入的是域名或网址时，直接打开 |
| <kbd>Esc</kbd> | 清空搜索框 |

| 功能 | 细节 |
|---|---|
| 搜索引擎 | 在搜索框左侧切换，可选 Google、Bing、百度、DuckDuckGo。 |
| 找收藏 | 匹配在本机完成，输入内容不会发给搜索引擎，按回车才会。 |
| 收藏 | 最多 200 个。展开后在末尾添加，点「编辑」修改或移除。 |
| 网址 | 仅支持不含用户名和密码的 http(s) 链接。省略协议时，内网、Tailscale 和 `*.local` 自动补 `http`，其余补 `https`。 |
| 分组 | 支持 1 到 20 个，点「编辑分组」管理。移除时网站会转到指定分组，10 秒内可撤销。打开页面默认进「学习」，没有则进第一个。 |
| 页面风格 | 在设置顶部切换，只保存在当前浏览器，不同步也不进备份。 |
| 标题和时钟 | 在设置里改标题、改时区，或者关掉秒数。 |
| 备份 | 在设置里导出或导入收藏、分组和设置，上限 1 MB。导入前先确认，后续改动前可撤销。 |
| 动画 | 系统开启「减少动态效果」时全部停播，晶体保持静止。切走标签页后晶体自动暂停，不耗电。 |

## 常见问题

**能让 Chrome 一启动就打开它吗？**<br>
可以。在 `chrome://settings/onStartup` 选择「打开新标签页」。选「继续浏览上次打开的网页」时，Chrome 会先恢复上次的网页。

**主页按钮也能指向它吗？**<br>
可以。在 `chrome://settings/appearance` 开启「显示主页按钮」，选择「新标签页」。

**更新了，扩展管理页上的版本号怎么没变？**<br>
它可能晚一点才变，重启 Chrome 就会更新。新打开的标签页已经是新版了。

**无痕窗口里怎么没有？**<br>
Chrome 的无痕窗口不支持替换新标签页。

**换电脑怎么把收藏带过去？**<br>
在旧电脑的设置里导出备份，到新电脑导入。用了同步的，填上服务器地址就会自动取回。

## 隐私

| 数据或权限 | 存放在哪 | 说明 |
|---|---|---|
| 收藏和设置 | 本机浏览器，填了服务器地址才同步 | 卸载扩展或清除站点数据会一起删掉，记得定期导出备份。 |
| 浏览记录 | 仅在本机临时读取 | 只用来找出最近访问过的收藏。安装时 Chrome 可能提示「读取和更改浏览记录」，但扩展只读不改，也不写入备份或服务器。 |
| 服务器权限 | 地址只存本机，不进备份 | 安装时不申请，保存服务器地址时 Chrome 才会询问。换地址或清空后自动收回权限。 |
| 网站图标 | 图标地址在本机记 30 天，不进备份和同步 | 直接从对应网站的根目录获取，不经过第三方，也不带你收藏的具体网址。 |
| 导出备份 | 本机文件 | 文件未加密，不要在里面存密码、API key 或 token。 |

## 致谢与许可

CARBON猫猫里的两只猫来自 [RiceDebuCat](https://github.com/ricedebucat-glitch) 的作品「PROJECT CARBON · C06」，谢谢作者公开分享。

- 原作来源：
  - 仓库为 [h5-wallpapers](https://github.com/ricedebucat-glitch/h5-wallpapers) 的 `carbon-c06/` 目录。
  - 本项目使用 Steam 创意工坊版本「[GEMINI 4 // PROJECT CARBON C-06 临界态](https://steamcommunity.com/sharedfiles/filedetails/?id=3851058001)」。
- 二次改动：
  - 取出人物，去掉背景和边缘的紫色，裁切后压成 WebP。浅色用 `art/graphite.webp`，深色用 `art/diamond.webp`，完整出处见 [art/SOURCES.md](art/SOURCES.md)。
  - 猫身后的晶体、飘带和闪光参考原作代码改写。
- 许可协议：
  - 原作和改动后的图片均采用 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)，带着它们的安装包和本页截图都不能商用。

ArcDent 编写的代码、样式和文档同样按 [CC BY-NC 4.0](LICENSE) 发布，可以非商业使用、修改和分享，前提是署名并注明来源。

第三方图标和拼音库 tiny-pinyin 沿用各自原有许可，见 [icons/SOURCES.md](icons/SOURCES.md)、[icons/LICENSES.txt](icons/LICENSES.txt) 和 [vendor/tiny-pinyin.LICENSE](vendor/tiny-pinyin.LICENSE)。品牌名称和商标归各自所有者。

---

<p align="center">
  <a href="CHANGELOG.md">变更日志</a> ·
  <a href="DEPLOY.md">部署同步服务</a> ·
  <a href="docs/development.md">开发与发版</a>
</p>
