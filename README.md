# 期末项目 F29　摄影入门互动微课

**周影桥　｜　数媒2班　｜　2025311087　｜　M 档**

[完整提交包](https://github.com/m-ying47/qisi-f29/releases/download/v1.0/f29-submission.zip)　·　[源码与实验数据](https://github.com/m-ying47/qisi-f29/releases/download/v1.0/f29-data.zip)　·　[报告 PDF](reports/f29.pdf)　·　[Word 报告](https://github.com/m-ying47/qisi-f29/releases/download/v1.0/f29-report.docx)

[下载互动微课](https://github.com/m-ying47/qisi-f29/releases/download/v1.0/courseware_interactive.html)　·　[查看设计与实现](docs/final/F29_设计与实现.md)　·　[实测结果](prototype/backend/final_results/F29/comparison.json)　·　[实验四](https://github.com/m-ying47/qisi-lab4)

下载单文件 HTML 后双击打开。试试从目录直达“曝光补偿”，展开例子、调整滑块、完成一题，再刷新查看记录。

![微课目录、光圈示意与即时测验](prototype/backend/final_results/F29/interaction/start.png)

| 固定任务回放 | 实验四顺序练习 | F29 微课 |
|---|---:|---:|
| 提交指定题目的平均点按 | 4.00 次 | 1.75 次 |
| 刷新后恢复题目与解析 | 0 / 144 | 120 / 144 |
| 判题和解析核对 | 144 / 144 | 144 / 144 |

上述数据来自自动化回放。禁用存储的 24 个测试无法在刷新后续学。详见[消融与原始数据](prototype/backend/final_results/F29/)。

## 版本与下载

- 默认分支为 \`final/2025311087-F29\`。[基线 main](https://github.com/m-ying47/qisi-f29/tree/main) 和 [改动对比](https://github.com/m-ying47/qisi-f29/compare/main...final/2025311087-F29) 可直接查看。
- [完整提交历史](https://github.com/m-ying47/qisi-f29/commits/final/2025311087-F29)　·　[选题卡](docs/final/F29_选题卡.md)　·　[演示提纲](docs/final/F29_现场演示.md)
- [实验四和期末项目合并下载](https://github.com/m-ying47/qisi-lab4/releases/download/v1.0/coursework-all.zip)

报告与压缩包保留首次交付的原始版本，文中关于本地仓库的说明对应当时的状态。本次已上传 GitHub，远程地址以本页为准。

本工程在实验三的本地 PWA 基础上扩展。使用机器为 Windows 11、Edge 159、Python 3.12.14、Node.js 25.8.0、npm 11.11.0。报告中“原版”限于本地可复现版本。课程完整仓库和配套 Markdown 未随指南提供。

## 无需安装即可演示

双击 prototype/backend/courseware_interactive.html。可跳转、展开原文、调节示意图、拖动章节、答题、订正及导出记录。在窄屏用上下箭头移动章节。刷新恢复依赖浏览器允许本地存储。请先解压，避免从压缩包中临时打开导致路径变化。

运行原有应用可在仓库根目录执行下列命令。这里和下文的 python 在 Windows 也可替换成 py -3。后端只用标准库，前端已构建。打开 http://127.0.0.1:8000/app/ ，从页头点“摄影微课”或前往 http://127.0.0.1:8000/lesson/ 。按 Ctrl+C 停止。

    python prototype/backend/main.py --port 8000

## 新课件与新游戏

以下命令都在根目录执行。默认自备课件为 摄影入门.md。只生成 HTML 和数据无需安装第三方依赖，断网也能重建。命令完成后打开指定输出目录。省略 --interactive 时维持原工作流。

    python prototype/backend/courseware.py --build-game --interactive --out recheck/photo
    python prototype/backend/courseware.py "docs/labs/lab4/课件/数据结构_栈与队列.md" --build-game --interactive --out recheck/stack
    python scripts/lab4.py

## F29 固定条件复测

仅自动浏览器和视频重新渲染需另装依赖。先执行 npm ci，使用已安装的 Microsoft Edge。若路径不同，在运行前设置环境变量 BROWSER_PATH 指向浏览器可执行文件。默认路径为 C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe。单独演示文件不需要联网。

    npm ci
    python prototype/backend/final_F29.py

命令会输出四组、每组 144 次的原始 JSON。重跑位置为 recheck/F29，原始数据为 prototype/backend/final_results/F29。用 comparison.json 对比基线、完整方案、关闭跳转、关闭保存。判分一致性检查基于课件答案，不能替代人工判定。启动耗时受机器负载影响，操作量和恢复数应可复现。不要给复测命令加内部归档参数 --record。

下面两行另测真实拖放和原应用回归。第二行自行启动临时服务，需先停掉占用 8000 端口的演示服务。临时数据库会在退出时清理。

    node scripts/interaction.cjs
    python scripts/regression.py

前端二次开发才需运行 npm --prefix prototype/frontend-react ci 和 npm --prefix prototype/frontend-react run build。浏览器回放依赖在根目录按锁文件安装，无须下载单独的 Chromium。

## 实验四复现

运行 python scripts/lab4.py --test 一次生成双课件、五玩法、三种视频风格的时长记录、坏样本与返修历史、缓存结果、模板与导入题面对比。脚本会让浏览器在离线状态下完成答题并导出两份练习记录，通过本地临时接口写入 SQLite，验证一次重复提交后再生成个性化计划。题目与成绩均为软件测试用例。

    python scripts/lab4.py --test
    python prototype/backend/courseware.py --baseline --build-game --out recheck/base
    python prototype/backend/courseware.py --generator llm --llm-file "docs/labs/lab4/情境改写.json" --build-game --out recheck/custom

需要导出视频时安装 video 下的锁定依赖。带声音的导出使用 Windows PowerShell、系统中文语音及微软雅黑字体。没有中文语音时单片命令可加 --silent。视频合成速度与硬件和浏览器并发有关。数学动画依赖 Pillow 和 imageio-ffmpeg。全套导出包含两条 77 秒、两条 26 秒和两条 20 秒作品。26 秒与 20 秒为单节对照，预览允许低于完整课程的关卡数量。不要将预览当成最终题库。

    npm --prefix video ci
    python -m pip install -r video/requirements.txt
    python prototype/backend/courseware.py --render-video --build-game --out recheck/movie
    python scripts/lab4.py --test --video

## 历史与说明

- 文档在 docs/final，含选题卡、设计与实现、演示建议和 PR 文稿。期末 PDF 在 docs/labs/final。
- 数据压缩包中的 qisi.bundle 可以在本地还原提交历史。到包含该文件的目录执行 git clone -b final/2025311087-F29 qisi.bundle qisi-history，再执行 git -C qisi-history log --oneline。main 与标签 lab4-baseline 指向 F29 改造之前的快照。
- 班级项目使用本地适配版，原有 Flutter 与课程全量后端未包含。时间线为真实的同日生成记录，未将自动化记录作为学生亲自完成的跨日工作。PR 文稿保留在文档目录，未发起合并。
- AI 辅助范围包括代码、脚本、自动回放和报告草稿。原题及选项来源于本包内的两份课件。模型改写读入静态题面，无可用文件时走模板。游戏和独立课件答案可查看，仅用于自测。
