# Git 工作流与发布隔离

## 写入任务

- 每个写入任务先 `git fetch origin`，再基于 `origin/master` 执行 `git worktree add --no-track -b task/<ID> <系统 TEMP 目录> origin/master`，并把 DSH 工作目录切到该任务工作树。
- 主工作树只用于发布；共享文件同一时间只交给一个 Agent 修改。
- 同一任务只用一个分支和 worktree。中断时先提交可恢复的进度并标明未发布，续做用原分支。
- 不 stash 或清理他人的工作树；不要覆盖未提交的用户内容。

## 交付

- 按路径暂存，检查 `git diff --cached --name-status`，测试后提交。
- 就绪即排队，已就绪可合批，不等其他任务。
- 验证通过即合并发布。确认已合入且无未保存文件后删除本任务分支和 worktree。
- Git 以及 GitHub 仓库里只保留网站最终 publish 发布的内容；中间文件、临时文件和源码脚本文件都不上传、不添加到 Git 仓库中，应加入 `.gitignore`。

## 受控发布

只有持有 Windows 互斥锁 `Global\KannmuSite-master-release` 的进程可发布：

1. 持锁 fetch，确认主工作树干净且可快进。
2. 在专用发布工作树基于最新 `origin/master` 合入、测试，并普通 push。
3. push 成功后，在主工作树执行 `git pull --ff-only origin master`。
4. 冲突回任务分支解决；远端抢先则重新 fetch、合入并测试。

不强推，不 stash 或清理他人的工作树。确认任务已合入且无未保存文件后，才删除本任务的分支和 worktree。发布失败或任务中断时，保留可恢复进度并标明未发布。
