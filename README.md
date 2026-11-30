# Signal / 科技观察

个人科技门户，聚合 GitHub 周趋势、AI 资讯和主要市场指数。支持 AI 摘要和 Docker Compose。

| 目录 | 内容 |
| --- | --- |
| `app/` | HTTP 服务、数据采集和摘要 |
| `public/portal/` | 门户首页 |
| `public/vendor/` | 门户和实验项目可共用的浏览器库 |
| `experiment-scen/` | 网页实验室项目，每个实验独立一目录 |
| `tests/` | 数据和 HTTP 路由测试 |

表白网页源码在 `experiment-scen/confession-web/`，入口为 `/confession/`。极光圣诞树在 `experiment-scen/christmas/`，入口为 `/christmas/`。普通克隆即包含两个实验。新增实验时，将页面和专用资源放入 `experiment-scen/` 下的独立目录，在 HTTP 路由和门户实验室添加入口。

本地使用 Python 3.10 或更高版本，参考 `config.example.json` 准备本地配置后运行 `python app/main.py`。测试命令为 `python -m unittest discover -s tests`。
