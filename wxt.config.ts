import { defineConfig } from 'wxt';

export default defineConfig({
  // 使用可见的 dist/，避免 macOS 的 Finder / Chrome 文件夹选择器隐藏 .output/。
  outDir: 'dist',
  webExt: {
    // 默认由 WXT 自动打开 Chrome；设置 WXT_DISABLE_BROWSER=true 可只启动热更新服务，
    // 让已经手动加载 dist/chrome-mv3-dev 的浏览器重新连接（npm run dev:server）。
    disabled: process.env.WXT_DISABLE_BROWSER === 'true',
  },
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: '沉浸式双语翻译',
    short_name: '沉浸式翻译',
    description:
      '个人自用的沉浸式双语翻译插件：Google / Microsoft / DeepSeek 三引擎，网页、PDF、字幕与图片翻译。',
    version: '0.4.0',
    permissions: ['storage', 'activeTab', 'contextMenus', 'offscreen'],
    host_permissions: ['<all_urls>'],
    // PDF.js 在像素级/色彩处理（JPEG2000、JBIG2、QCMS 等）中会编译内置 wasm。
    // MV3 的扩展页默认 CSP 仅允许 script-src 'self'，需要显式放开 wasm-unsafe-eval，
    // 而不是放宽到 unsafe-eval；其余脚本仍仅来自扩展包自身。
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    },
    action: {
      default_title: '沉浸式双语翻译',
    },
    icons: {
      16: 'icon/16.png',
      32: 'icon/32.png',
      48: 'icon/48.png',
      96: 'icon/96.png',
      128: 'icon/128.png',
    },
  },
});
