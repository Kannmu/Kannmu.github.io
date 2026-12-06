# Agent 配置与计算资源

## 子 Agent 配置

子 Agent 使用 `jisuanyun-gpt/gpt-6.2-sol` 模型。思考强度使用 `xhigh`（sol），不用 `max`。

## Niu-Lab 高性能计算服务器

需要高性能计算/仿真计算时使用局域网内的高性能 GPU 服务器 Niu-Lab。SSH 配置如下：

```sshconfig
Host Niu-Lab-Codex
  HostName 192.168.137.2
  User kannmu
  IdentityFile ~/.ssh/id_ed25519
  IdentitiesOnly yes
  UserKnownHostsFile C:/Users/14623/Documents/Codex/ssh/Niu-Lab/known_hosts
  StrictHostKeyChecking yes
  ServerAliveInterval 30
  ServerAliveCountMax 3
  ConnectTimeout 10
```

Niu-Lab 服务器通过 Samba 挂载为当前 Windows 系统的网络驱动器，盘符为 `K:`。
