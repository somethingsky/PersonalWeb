# Signal / 科技观察

一个自动更新的个人科技门户，聚合 GitHub AI 项目、AI 资讯和主要市场指数，并通过 AI 生成摘要。支持 Docker Compose 部署。

GitHub 栏目按过去 7 天新建的 AI 相关仓库的累计星标排序，并非官方 Trending 或周增星榜。行情可能延迟或不可用，仅供参考。AI 接口的密钥通过本地配置提供，不应提交到仓库。

本地运行需要 Python 3.10 或更高版本：配置 `config.json`（格式见 `config.example.json`），然后执行 `python app/main.py`，访问 `http://localhost:8080`。测试命令为 `python -m unittest discover -s tests`。

网页实验室的演示内容单独维护，不包含在此仓库中。若需在构建的镜像中启用 `/demo/`，请先将演示页的 `index.html` 和 `assets/` 放入 `demo/`，再构建镜像。
