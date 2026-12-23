/**
 * 将生成的 CSS 中 rem 统一换算为 px（1rem = 16px）。
 * 原因：内容脚本的悬浮球/控制面板挂载在宿主页面的 Shadow DOM 中，rem 仍相对宿主页面的 <html> 字体大小；
 * 一些网站（如 OPPO）把 html font-size 设为 100px，会让按 rem 定义的悬浮球变成 300px。
 * 扩展页面自身根字体默认 16px，因此换算后视觉不变。
 */
const REM_PATTERN = /(-?\d*\.?\d+)rem\b/g;

function toPx(value) {
  return value.replace(REM_PATTERN, (_, raw) => `${Number(raw) * 16}px`);
}

const remToPx = () => ({
  postcssPlugin: 'mit-rem-to-px',
  Declaration(decl) {
    if (decl.value.includes('rem')) decl.value = toPx(decl.value);
  },
  AtRule(atRule) {
    if (atRule.params.includes('rem')) atRule.params = toPx(atRule.params);
  },
});
remToPx.postcss = true;

module.exports = remToPx;
