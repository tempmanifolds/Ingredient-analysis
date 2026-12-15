# 护肤品成分研究

原生 HTML、CSS 和 JavaScript 编写的静态成分查询站。支持中文名、INCI、别名、拼音首字母、分类和配方用途搜索。默认不匹配正文，勾选“同时搜索说明文字”可扩大范围。成分详情可用 `#ingredient/whitening-001` 这样的链接直接打开。

## 本地运行

使用 Node.js 22（与 CI 一致）或更高版本，在仓库根目录运行以下命令。

```sh
npm ci
npm run dev
```

浏览器访问 [本地预览](http://127.0.0.1:4173/)。页面通过 HTTP 加载 JSON，直接双击 HTML 文件无法完整预览。

| 命令 | 用途 |
|---|---|
| `npm run generate:pinyin` | 改动名称、别名或成分列表后重新生成 `js/pinyin.js` |
| `npm run validate` | 检查索引、分类、来源、法规时效、说明文字和实际检索行为 |
| `npm run build` | 重建 `dist/` 静态发布目录，目录中已有内容会被替换 |
| `npm run setup:hooks` | 在当前克隆启用仓库的提交前校验钩子 |

## 数据维护

- 在 [成分库](data/ingredients.json) 维护成分与分类。`categoryMetadata` 定义顺序、导航、快捷入口和分类描述。新增条目时同步 `expectedCount`，保留已发布的 ID，主分类 `targetSection` 必须属于 `categories`。未确认的 INCI 填 `null`。
- 在 [来源库](data/sources.json) 维护来源标题、机构、HTTPS 地址、资料类型和核对日期。首页通过 `data-source-ids` 引用，短标题可写在来源的 `shortTitle`。仅用于 `reportSourceMap` 的历史资料不计入页面统计。
- `evidence.scope` 说明评估的是功效、监管、安全或配方用途。`level` 只在对应范围内解释。缺少单项依据时用 `background`、`insufficient` 和空的 `sourceIds`，将通用数据库链接留在首页背景资料中。
- 刺激、致敏、特殊人群分别在 `safetyProfile` 及其同名 `sourceIds` 映射中维护。没有结论的字段留空，不挂引用。法规记录须有法域、适用条件、核对日期和来源。存在未来过渡节点时将下一次复核日期写入 `regulation.reviewOn`，使用正文中的 ISO 日期。
- [展示配置](js/config.js) 定义证据和来源类型标签，[受控词表](scripts/vocabulary.mjs) 定义配方用途和机构名称。[校验脚本](scripts/validate.mjs) 区分阻断错误和需人工核对的提醒，离线校验不检测网址的实时可达性。

修改后运行校验、构建和 `git diff --check`，再检查分类、搜索、详情深链接及浏览器前进后退。[使用说明](about.html) 介绍了资料适用范围。

本站仅供成分学习与信息参考，不构成医疗诊断、治疗建议或个体化护肤指导。法规和产品信息请以官方最新资料及产品实际标签为准。
