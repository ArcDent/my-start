# my-start 项目规则

Chrome 新标签页扩展，加一个只做同步、由用户自己部署的服务。使用方法见 [README](README.md)，目录和测试命令见 [docs/development.md](docs/development.md)，部署见 [DEPLOY](DEPLOY.md)。

## 结构

- `manifest.json` 和 `index.html` 必须留在根目录，也不要给 manifest 加 `key`：扩展 ID 由文件夹路径决定，变了用户就读不到本地数据。
- 页面代码是原生 ES module，不打包。不加前端框架，不加运行时依赖。
- `src/store.js` 持有唯一一份配置，改动都走 `save`，其他模块用 `subscribe` 得到通知。当前分组、是否展开、是否在编辑这类只在本页有效的状态放在 `src/bookmarks.js` 的 `view`。
- `shared/state.js` 扩展和服务端共用，不能引用浏览器或 Node 接口。读旧数据时忽略不认识的字段，不要因此报错。
- 浏览历史只能在页面里临时使用，不写入存储、备份或服务器，见 [决策记录](docs/adr/0001-local-browser-history.md)。

## 样式

- 两套外观，默认海报，另一套是构成主义，界面和 README 里叫「CARBON猫猫」。出处写在三处：主页左栏最后的元素牌，指到或键盘选中时显示说明，没有猫时不显示；README；`art/SOURCES.md`。页面结构和脚本共用，每套一个样式文件：`styles/poster.css`、`styles/constructivism.css`，每次只加载正在用的那套。设置里的风格选择和整页转场两套都要，放在 `styles/picker.css`。
- 样式按页面区块分段，同一个文件里同一个选择器不重复写。改一套时不要影响另一套。
- 选中的风格只记在本机的 `my-start:style`，不进配置。线上的旧服务端会拒收它不认识的值，整份配置都传不上去。
- `src/first-style.js` 在第一帧之前写出样式表，是页面里唯一的普通脚本。换风格在 `src/style.js`。
- CSS 能做的动效写在 CSS 里。要量位置或用脚本触发的，海报写在 `src/motion-poster.js`，构成主义写在 `src/motion-constructivism.js`，由 `src/motion.js` 按风格分派；边搜边过滤两套共用 `src/motion-filter.js`，样子写在各自的样式里；红楔和猫的位置在 `src/wedge.js`，元素牌的位置写在 `styles/constructivism.css`，猫身后一直在动的图形和点猫时的闪光在 `src/carbon.js`。
- 单个动效不超过 900 毫秒，构成主义不超过 600 毫秒。只有 `src/carbon.js` 画布上的图形可以一直动，每秒最多画 30 次，看不见时要停。系统要求减少动态效果时全部停掉，画布留一张静止的。
- 猫图按 CC BY-NC 4.0 使用，不能商用。来源写在 `art/SOURCES.md`，要跟着插件一起分发。

## 改完之后

- 改了 `index.html` 或 `src/`：运行 `npm run design` 更新样式稿，不要手改 `design/` 里生成的三个文件。`design/ui-mockup/` 是构成主义定稿时的手写样式稿，样式和猫图直接用正式的。
- 跑 `npm test` 和 `npm run test:browser`。只改服务端时跑 `npm test` 和 `npm run test:extension`。
- 仓库是公开的，不写任何私有内容：真实的内网地址、主机名、本机路径和凭据都不行，示例只用 `tests/unit/private.test.js` 里列的地址。自己的主机名写进 `.local/private-words.txt`，`npm test` 会一起查。
- 同步服务器地址由用户在设置里填，只存本机的 `my-start:sync-server`，默认留空，不要写默认值。
- 版本号只由 tag 决定，打包时写进安装包。仓库里 `manifest.json` 的 `0.0.1` 是占位，不要改，步骤见 [docs/development.md](docs/development.md#发版)。用户能感觉到的变化写进 `CHANGELOG.md`，有对应版本的一节时用作发布说明。
- 扩展要用的新文件放进已有的目录；新增顶层文件或目录时，加进 `scripts/package.js` 的 `FILES`，不然不会打进安装包。
- 测试里加载真扩展时，只连测试自己在本机起的临时服务。
