# 开发与发版

## 开发

需要 Node 22 以上。页面不用打包，也没有运行时依赖，可以在 `chrome://extensions` 直接加载仓库文件夹。

改完页面代码后刷新标签页就生效。改了 `manifest.json`，离开导航页时扩展会自己重新加载，也可以在扩展管理页手动点。

| 目录 | 内容 |
|---|---|
| `index.html`、`styles/` | 页面结构和样式，`styles/` 下有 `poster.css`、`constructivism.css` 和负责风格选择与切换转场的 `picker.css` |
| `src/` | 页面代码，入口是 `src/main.js` |
| `shared/state.js` | 数据定义和校验，扩展和同步服务共用 |
| `server/index.js` | 同步服务，部署方法见 [DEPLOY.md](../DEPLOY.md) |
| `design/` | 样式稿，双击 `design/index.html` 就能看，由命令生成 |
| `design/ui-mockup/` | CARBON猫猫第一次定稿时的手写样式稿，`npm run design` 不会更新它，里面没有后来加的元素牌和猫身后的动画 |
| `art/` | CARBON猫猫用的猫图，来源和许可见 [art/SOURCES.md](../art/SOURCES.md) |
| `docs/adr/` | 定下来的设计决定和原因 |
| `vendor/`、`icons/` | 随项目分发的拼音库和品牌图标，来源见 [icons/SOURCES.md](../icons/SOURCES.md) |
| `scripts/install.sh`、`scripts/install.ps1` | macOS、Linux 和 Windows 的安装与更新脚本 |
| `.github/workflows/release.yml` | 推送 `v` 开头的 tag 后跑测试、打包并发布到 Releases |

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

给 `main` 打一个 `v` 开头的 tag 就行，不用改任何文件：

```sh
gh api repos/ArcDent/my-start/git/refs -f ref=refs/tags/v1.4.0 -f sha="$(gh api repos/ArcDent/my-start/commits/main --jq .sha)"
```

用 `git tag v1.4.0 && git push origin v1.4.0` 也一样。

- 版本号取自 tag，打包时写进安装包。仓库里 `manifest.json` 的 `0.0.1` 只是占位，直接加载仓库文件夹时显示的就是它。
- tag 要写成 `v1.2.3` 这样，只能用数字和点，Chrome 不认 `-beta` 之类的后缀。
- `CHANGELOG.md` 里有这一版就用它当发布说明，没有就由 GitHub 按提交自动生成。
- GitHub Actions 只跑单元测试和真实扩展测试，都通过才发布。发版前最好在本机跑一遍 `npm run test:browser`。
- 不要用 `gh release create`，自动流程自己会建 Release，两边会撞上。

本机想看打出来的包，运行 `npm run package`，结果在 `dist/`。
