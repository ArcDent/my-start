# 样式、动效与猫图

## 两套外观

- 默认是海报，另一套是构成主义，界面和 README 里叫「CARBON猫猫」。
- 页面结构和脚本共用，每次只加载正在用的那套样式表。
  - 海报用 `styles/poster.css`。
  - 构成主义用 `styles/constructivism.css`。
  - 设置里的风格选择和整页转场两套都要，放在 `styles/picker.css`。
- 样式按页面区块分段，同一个文件里同一个选择器不重复写，改一套时不要影响另一套。
- 选中的风格只记在本机的 `my-start:style`，不进同步配置，因为线上的旧服务端会拒收它不认识的值，整份配置都会传不上去。
- `src/first-style.js` 在第一帧之前写出样式表，是页面里唯一的普通脚本。换风格的逻辑在 `src/style.js`。

## 动效与脚本分工

CSS 能做的动效写在 CSS 里。需要量位置或由脚本触发的部分按下面分工：

| 负责内容 | 文件 |
|---|---|
| 按风格分派动效 | `src/motion.js` |
| 海报动效 | `src/motion-poster.js` |
| 构成主义动效 | `src/motion-constructivism.js` |
| 边搜边过滤，两套共用逻辑、各自写样式 | `src/motion-filter.js` |
| 红楔和猫的位置 | `src/wedge.js` |
| 碳元素牌的位置 | `styles/constructivism.css` |
| 猫身后的持续图形和点猫闪光 | `src/carbon.js` |

动效约束：

- 单个动效不超过 900 毫秒，构成主义不超过 600 毫秒。
- 只有 `src/carbon.js` 画布上的图形可以一直动，每秒最多画 30 次，页面看不见时要停。
- 系统要求减少动态效果时，全部动效停掉，画布留一张静止的画面。

## 猫图与出处

- 猫图按 CC BY-NC 4.0 使用，不能商用。来源写在 `art/SOURCES.md`，要跟着扩展一起分发。
- 出处要同时写在三处。
  - 主页左栏最后的元素牌，鼠标指到或键盘选中时显示说明，没有猫时不显示。
  - `README.md`
  - `art/SOURCES.md`
