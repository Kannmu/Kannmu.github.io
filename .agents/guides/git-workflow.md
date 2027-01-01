# Git 工作流与发布隔离

## 写入任务

- 每个写入任务先 `git fetch origin`，再基于 `origin/master` 执行 `git worktree add --no-track -b task/<ID> <系统 TEMP 目录> origin/master`，并把 DSH 工作目录切到该任务工作树。
- 主工作树只用于发布；共享文件同一时间只交给一个 Agent 修改。
- 实现任何可能通用或复用的非业务组件、功能、模块、算法或脚本之前，先查[站点复用库](reuse-library.md)和现有源码：有就直接复用或扩展，没有就把通用部分实现、接入、登记到复用库并加验收，不在业务目录重复实现。
- 同一任务只用一个分支和 worktree。中断时先提交可恢复的进度并标明未发布，续做用原分支。
- 不 stash 或清理他人的工作树；不要覆盖未提交的用户内容。

## 交付

- 按路径暂存，检查 `git diff --cached --name-status`，测试后提交。
- 就绪即排队，已就绪可合批，不等其他任务。
- 验证通过即合并发布。确认已合入且无未保存文件后删除本任务分支和 worktree。
- Git 只跟踪发布所需文件，以及可复现发布所需的维护、构建和验收脚本。独立源码、依赖、密钥和中间产物不加入站点仓库。

## 受控发布

### Windows

通过 Windows 路径发布的进程必须持有 Windows 互斥锁 `Global\KannmuSite-master-release`：

1. 持锁 fetch，确认主工作树干净且可快进。
2. 在专用发布工作树基于最新 `origin/master` 合入、测试，并普通 push。
3. push 成功后，在主工作树执行 `git pull --ff-only origin master`。
4. 冲突回任务分支解决；远端抢先则重新 fetch、合入并测试。

### Linux VM

Windows 互斥锁不适用于 Linux VM，不能用它判断有无并行发布。

1. 取得 Kannmu 对本次发布范围的明确批准，并确认 Windows、Linux VM 或其他渠道没有并行发布；无法确认则停止。
2. `git fetch origin`，记录最新 `origin/master` 的提交，从该基线在专用发布工作树中合入。核对发布候选仅含批准的变更，并用 `git merge-base --is-ancestor <基线> <候选>` 验证更新可快进；验证不通过则停止。
3. 在该工作树完成构建、测试和站点发布检查。只在全部通过后发布已验证的候选提交：通过 GitHub API 更新 `refs/heads/master` 时必须显式传 `force: false`。
4. 推送成功后，fetch 核对 `origin/master` 已指向发布提交，再在干净的主工作树执行 `git merge --ff-only origin/master`。
5. 若发布前发现远端基线已变化，或 API 因远端抢先拒绝更新，停止本次更新，不原样重试。重新 fetch，以最新基线重新合入，重新核对发布范围和快进祖先关系、重跑检查，并再次确认无并行发布后，才可尝试更新。

### 共同约束

不强推，不修改、stash 或清理他人工作树。确认任务已合入且无未保存文件后，才删除本任务的分支和 worktree。发布失败或任务中断时，保留可恢复进度并标明未发布。
