# Signal / 科技观察

somethingsky 的个人科技门户。阅读 GitHub 周趋势和 AI 简报，对比七个市场指数，也可以到网页实验室体验互动故事与极光圣诞树。

按 `Ctrl / ⌘ + K` 搜索项目、文章和作品。`#archive` 可查历史资讯、开源周榜与周月回顾，`#lab` 收录作品和创作手记。支持深浅主题和添加到主屏幕。离线可看已缓存的门户与近期公开快照，音乐和完整实验需要联网。

| 目录 | 内容 |
| --- | --- |
| `app/` | 只读 HTTP 接口、定时采集、AI 摘要和 SQLite 归档 |
| `public/portal/` | 门户页面、交互图表和离线缓存 |
| `public/vendor/` | 门户和实验项目可共用的浏览器库 |
| `experiment-scen/` | 网页实验室项目，每个实验独立一目录 |
| `tests/` | 数据、HTTP 接口、交互和渲染测试 |

表白网页入口为 `/confession/`，极光圣诞树入口为 `/christmas/`。仓库包含两个实验的源码。表白网页的背景音乐由本地单独提供，详见[配乐说明](experiment-scen/confession-web/README.md#背景音乐)。

新增实验时，将页面和专用资源放入 `experiment-scen/` 下的独立目录，在 HTTP 路由和门户实验室添加入口。

使用 Python 3.10 或更高版本，参考 `config.example.json` 准备本地配置，运行 `python app/main.py` 后访问 [本地首页](http://127.0.0.1:8080/)。设置 `SIGNAL_PREVIEW=1` 可关闭后台采集，仅预览本地数据。

运行 `python -m unittest discover -s tests` 和 `node --test tests/test_*.mjs tests/test_markdown.js` 检查后端与前端。
