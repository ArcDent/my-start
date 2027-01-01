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
| `design/ui-mockup/` | Carbon猫猫定稿时的手写样式稿，`npm run design` 不会更新它 |
| `art/` | Carbon猫猫用的猫图，来源和许可见 [art/SOURCES.md](../art/SOURCES.md) |
| `docs/adr/` | 定下来的设计决定和原因 |
| `vendor/`、`icons/` | 随项目分发的拼音库和品牌图标，来源见 [icons/SOURCES.md](../icons/SOURCES.md) |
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

1. 在 [CHANGELOG.md](../CHANGELOG.md) 写好这一版，提交。
2. 运行 `npm run test:browser`，确认通过。
3. 运行 `npm version 1.4.0 -m "发布 %s"`，它会改好 `manifest.json`、`package.json` 和 `package-lock.json` 的版本号，提交并打上 `v1.4.0`。
4. 运行 `git push origin main v1.4.0`。
5. GitHub Actions 会检查版本号、跑测试、打包，都通过才发布到 Releases。

本机想看打出来的包，运行 `npm run package`，结果在 `dist/`。
