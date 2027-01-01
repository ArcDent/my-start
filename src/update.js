/* 安装脚本换掉文件夹里的文件以后，新开的标签页用的已经是新代码，不用做什么。
   只有权限、安全策略这类写在 manifest.json 里的改动，要让扩展重新加载才生效。重新加载会把开着的导航页换成 Chrome 自带的新标签页，
   所以等用户离开所有导航页时再做。只差版本号就不重新加载，Chrome 下次启动时自己会更新。 */
const STORAGE_KEY = 'my-start:reloaded-for';

// 写成可以直接比较的文字，不含版本号。Chrome 返回的字段按字母排过序，和文件里的顺序不同，所以都先排一遍。
const sorted = (key, value) => (value?.constructor === Object ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value);
const contents = ({ version, ...rest }) => JSON.stringify(rest, sorted);

export async function reloadWhenNeeded() {
  const runtime = globalThis.chrome?.runtime;
  if (!runtime?.id) return;
  try {
    const response = await fetch('manifest.json', { cache: 'no-store' });
    const wanted = contents(await response.json());
    if (wanted === contents(runtime.getManifest())) { localStorage.removeItem(STORAGE_KEY); return; }
    // 同样的内容只试一次，万一重新加载后还是对不上，也不会反复来。
    if (wanted === localStorage.getItem(STORAGE_KEY)) return;
    document.addEventListener('visibilitychange', () => {
      // 别的窗口里还有看得见的导航页时先不动，等最后一个也离开。
      if (chrome.extension.getViews({ type: 'tab' }).some((view) => !view.document.hidden)) return;
      localStorage.setItem(STORAGE_KEY, wanted);
      runtime.reload();
    });
  } catch { /* 正在换文件时可能读不到，下次打开再看。 */ }
}
