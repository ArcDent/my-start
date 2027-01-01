/* 各项都顶到上限的合法配置，用来检查导出、导入和上传都装得下。 */
import { createDefaultState, MAX_BOOKMARKS } from '../../shared/state.js';

export function largestState() {
  const state = createDefaultState();
  state.categories = Array.from({ length: 20 }, (_, i) => ({ id: String(i).padStart(80, 'c'), name: String(i).padStart(16, '组') }));
  state.bookmarks = Array.from({ length: MAX_BOOKMARKS }, (_, i) => ({
    id: String(i).padStart(80, 'b'), name: String(i).padStart(32, '名'), url: `https://example.com/${i}?q=`.padEnd(2048, '%E9'),
    category: state.categories[i % 20].id, icon: '',
  }));
  // 控制字符写进 JSON 时最占地方，一个字要 6 个字节。
  state.note = '\u0001'.repeat(2000);
  state.preferences.title = '题'.repeat(32);
  return state;
}
