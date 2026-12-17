# 护肤品成分研究

原生 HTML、CSS 和 JavaScript 编写的静态成分查询站。支持中文名、INCI、别名、拼音首字母、分类和配方用途搜索。默认不匹配正文，勾选“同时搜索说明文字”可扩大范围。成分详情可用 `#ingredient/whitening-001` 这样的链接直接打开。

同一张卡片可以对照多种成分。例如输入 `SCI` 或 `Sodium Cocoyl Glycinate` 都会找到同一张洗护卡，结果会标出精确匹配的那一行。色号可以带空格或连写。单独输入 `acid`、`sodium` 等常见词时，页面先显示匹配数，可继续输入或展开全部结果。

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
| `npm run validate` | 离线检查拼音索引、JSON Schema、数据关联、法规时效、页面结构，并运行测试 |
| `npm test` | 单独运行 Node.js 内置测试，含搜索、路由、预览服务器及模拟外链响应 |
| `npm run check:links` | 手动联网比对 PubMed 题名，检查其他来源链接。不会写入数据或阻断提交 |
| `npm run build` | 重建 `dist/`，保留目录本身、覆盖同名文件并清理过期产物 |
| `npm run setup:hooks` | 在当前克隆启用仓库的提交前校验钩子 |

构建时仅压缩 `dist/data/` 下的 JSON。数据和样式按各自内容生成版本参数，脚本模块共用一个版本号。首页从预加载链接读取数据地址，确保预加载与实际请求一致。源码保留未加版本号的相对路径，本地预览无需先构建。

## 数据维护

- 在 [成分库](data/ingredients.json) 维护成分与分类。`categoryMetadata` 定义顺序、导航、快捷入口和分类描述。新增条目时同步 `expectedCount`，保留已发布的 ID，主分类 `targetSection` 必须属于 `categories`。未确认的 INCI 填 `null`。
- 合并卡保留原 ID 和主分类，顶层 `inci` 填 `null`。每个 `substances[]` 成员分别维护 `nameZh`、`inci` 和 `aliases[]`。成员名称自动进入搜索和拼音索引，不重复写入整卡别名。成员仅用于名称对照，卡片中的证据与法规应明确适用对象。
- 中英文名称可查[国家药监局 2025 年第 61 号公告附件 1](https://yjj.sh.gov.cn/qtgzwj/20250625/c55b232ca0944a18932b03f5d001ee5e.html)。目录中用斜体标出的英文名称仅作英文名处理。普通英文名、原料大类或提取物中的单个分子均不能直接当作该原料的 INCI。
- 在 [来源库](data/sources.json) 维护来源标题、机构、HTTPS 地址、资料类型和核对日期。首页通过 `data-source-ids` 引用，短标题可写在来源的 `shortTitle`。仅用于 `reportSourceMap` 的历史资料不计入页面统计。
- `evidence.scope` 说明评估的是功效、监管、安全或配方用途。`level` 只在对应范围内解释。缺少单项依据时用 `background`、`insufficient` 和空的 `sourceIds`，将通用数据库链接留在首页背景资料中。
- 刺激、致敏、特殊人群分别在 `safetyProfile` 及其同名 `sourceIds` 映射中维护。没有结论的字段留空，不挂引用。
- [成分库 v3](data/ingredients.schema.json) 的 `regulations[]` 每个法域一条。没有单项记录时填空数组。用 `jurisdiction`、`status`、`summary`、`checkedAt`、`sourceIds` 记录规则，按需补充 `limit`、`conditions`、`effectiveDate` 和 `transitionEnd`。来源必须与法域一致。未来节点按正文中的 ISO 日期填写，`reviewOn` 对应下一个节点。核对之后同步更新日期和表述。
- [来源库 v2](data/sources.schema.json) 定义机构或期刊名称、8 个来源大类 `type` 和对应的细分类型 `subtype`。[展示配置](js/config.js) 维护标签，[受控词表](scripts/vocabulary.mjs) 维护配方用途和背景目录。PubMed 文章以期刊名作为 `publisher`。展示译名或附说明时，另填 `originalTitle` 供题录比对。
- 两个数据文件均声明本地 `$schema`，编辑器可据此提示字段。Ajv 仅用于开发校验。中文条目名统一使用全角括号，INCI 保留原始标点。

外链巡检通过 NCBI ESummary 批量核对 PMID 和原题，其他站点只检查 HTTP 响应和常见验证页。HTTP 404、410 或题名不匹配列为异常，限流、超时、验证页等列为待核实。只有两类问题都没有时巡检才返回成功。链接可访问仍需人工核对正文和适用范围。提交钩子和自动构建均不运行联网巡检。

修改后运行校验、构建和 `git diff --check`，再检查分类、搜索、详情深链接及浏览器前进后退。[使用说明](about.html) 介绍了资料适用范围。

本站仅供成分学习与信息参考，不构成医疗诊断、治疗建议或个体化护肤指导。法规和产品信息请以官方最新资料及产品实际标签为准。
