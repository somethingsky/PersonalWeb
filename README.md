# Signal / 科技观察

一个自动更新的个人科技门户，聚合 GitHub AI 项目、AI 资讯和主要市场指数，并通过 AI 生成摘要。支持 Docker Compose 部署。

GitHub 栏目按过去 7 天新建的 AI 相关仓库的累计星标排序，并非官方 Trending 或周增星榜。行情可能延迟或不可用，仅供参考。AI 接口的密钥通过本地配置提供，不应提交到仓库。

本地运行需要 Python 3.10 或更高版本：配置 `config.json`（格式见 `config.example.json`），然后执行 `python app/main.py`，访问 `http://localhost:8080`。测试命令为 `python -m unittest discover -s tests`。

网页实验室通过 Git 子模块引用独立维护的 `confession-web` 项目。克隆时使用 `git clone --recurse-submodules <仓库地址>`；已克隆的仓库运行 `git submodule update --init --recursive`。子模块固定在经过验证的版本；需要更新时，在主仓库运行 `git submodule update --remote demo`，检查更新并提交新的子模块指针，再重新构建镜像。
