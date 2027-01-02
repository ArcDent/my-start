# my-start 项目规则

Chrome 新标签页扩展，外加一个只做同步、由用户自行部署的服务。

- 查功能与用户文案读 `README.md`。
- 查目录结构、测试命令或发版流程读 `docs/development.md`。
- 改同步服务或部署说明读 `DEPLOY.md`。
- 改样式、动效或猫图前读 `docs/styles.md`。

## 结构

- `manifest.json` 和 `index.html` 必须留在根目录，不要给 `manifest.json` 加 `key`，因为扩展 ID 由文件夹路径决定，变了用户就读不到本地数据。
- 页面代码使用原生 ES module，不打包，不加前端框架，也不加运行时依赖。
- `src/store.js` 持有唯一一份配置，改动都走 `save`，其他模块用 `subscribe` 接收通知。当前分组、是否展开、是否在编辑这类只在本页有效的状态放在 `src/bookmarks.js` 的 `view`。
- `shared/state.js` 由扩展和服务端共用，不能引用浏览器或 Node 接口。读旧数据时忽略不认识的字段，不要因此报错。
- 浏览历史只能在页面里临时使用，不写入存储、备份或服务器，决策原因读 `docs/adr/0001-local-browser-history.md`。

## 改完之后

- 改了 `index.html` 或 `src/` 后，运行 `npm run design` 更新样式稿，不要手改 `design/` 里生成的三个文件。`design/ui-mockup/` 是构成主义定稿时的手写样式稿，样式和猫图直接用正式文件。
- 改扩展或公共代码后跑 `npm test` 和 `npm run test:browser`。只改服务端时跑 `npm test` 和 `npm run test:extension`。
- 仓库公开，提交内容不能包含真实的内网地址、主机名、本机路径或凭据。
  - 示例地址只用 `tests/unit/private.test.js` 里列出的几个。
  - 自己的主机名写进 `.local/private-words.txt`，`npm test` 会一并检查。
- 同步服务器地址由用户在设置里填写，只存本机的 `my-start:sync-server`，代码里保持默认留空。
- 不要改 `manifest.json` 里的 `0.0.1` 占位版本号，发版流程读 `docs/development.md`。用户能感知到的变化写进 `CHANGELOG.md`。
- 扩展新文件放进已有目录。新增顶层文件或目录时，同步加进 `scripts/package.js` 的 `FILES`，不然不会打进安装包。
- 测试里加载真扩展时，只连测试自己在本机起的临时服务。
