# Signal / 科技观察

一个自动更新的个人科技门户，聚合 GitHub AI 项目、AI 资讯和主要市场指数，并通过 AI 生成摘要。支持 Docker Compose 部署。

GitHub 栏目读取官方 Trending 周榜，优先展示可能与 AI 有关的项目，并标注原榜排名；项目分析基于 README，资讯分析基于可读取的来源正文。每轮限制分析数量，结果逐步生成；来源、配额或模型不可用时显示状态。行情使用日线收盘数据，可能延迟或不可用，仅供参考。AI 接口的密钥通过本地配置提供，不应提交到仓库。

本地运行需要 Python 3.10 或更高版本：配置 `config.json`（格式见 `config.example.json`），然后执行 `python app/main.py`，访问 `http://localhost:8080`。测试命令为 `python -m unittest discover -s tests`。

网页实验室通过 Git 子模块引用独立维护的 `confession-web` 项目。克隆时使用 `git clone --recurse-submodules <仓库地址>`；已克隆的仓库运行 `git submodule update --init --recursive`。子模块固定在经过验证的版本；需要更新时，在主仓库运行 `git submodule update --remote demo`，检查更新并提交新的子模块指针，再重新构建镜像。
