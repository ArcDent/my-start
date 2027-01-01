/* 弹窗里的一组格子。弹窗开着时别处改了数据：没动过的格子跟着换成新值，用户改过的保留。 */
import { $ } from './dom.js';

const property = (id) => $(id).type === 'checkbox' ? 'checked' : 'value';
const read = (id) => $(id)[property(id)];

export function createFields() {
  let filled = {};
  const write = (id, value) => { $(id)[property(id)] = value; filled[id] = read(id); };
  return {
    // 用户改过这一格没有。
    touched: (id) => read(id) !== filled[id],
    fill(values) { for (const [id, value] of Object.entries(values)) write(id, value); },
    // rebuild 用来重建下拉选项，重建可能改掉选中项，所以先记下哪些格子改过。
    // 改过的格子也要记住别处的新值，下次才分得清是用户改的还是别处改的。
    refresh(values, rebuild) {
      const touched = Object.keys(values).filter(this.touched);
      rebuild?.();
      for (const [id, value] of Object.entries(values)) {
        if (touched.includes(id)) filled[id] = value;
        else write(id, value);
      }
    },
  };
}
