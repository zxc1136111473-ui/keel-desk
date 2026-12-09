# dsh-artex — ARTEX-CC MCP 执行层

把 **ARTEX-CC v0.13.0** 的渗透测试 MCP 工具目录挂进 DeepSeek Harness，工具以
`mcp__artex__*` 暴露（`graph_overview` / `insert_assets` / `report_finding` /
`generate_report` / `traffic_search` ...，标准态 58 个，挂录制代理可满 71 个）。

ARTEX-CC 是 MCP 原生实现，无自带 agent 循环与 LLM 池：宿主模型充当大脑，本插件
只负责把二进制以 stdio MCP 形式挂载，传输/发现/工具注册/重连全部委托官方
`@deepseek-ai/dsh-mcp-client`。

## Runtime layout

| 项 | 值 |
| --- | --- |
| 二进制 | `~/.dsh/artex-cc/bin/artex-cc`（darwin-arm64 预编译，可用 `ARTEX_BIN` 覆盖） |
| 数据目录 | `~/.dsh/artex-cc`（可用 `ARTEX_HOME` 覆盖） |
| 数据库 | PostgreSQL `127.0.0.1:15432`，专用 `artex-cc-pg` 容器，schema v14 |
| 密码 | `~/.dsh/artex-cc/pgpass`（单行 hex），**运行时读取，不写入任何配置** |
| 流量代理 | `127.0.0.1:18789`（可用 `ARTEX_PROXY_ADDR` 覆盖），进程内随 serve 启动 |

连接串经 **环境变量 `ARTEX_PG`** 传给 artex-cc（不是 argv），因此不会出现在
`dump-config` 输出或长驻进程的参数里。

## Install / toggle

- 安装 = 把本目录放进 `harness/plugins/dsh-artex/`，并在 profile 的
  `cordis.patch.yml` 里加 `- id: dsh-artex / name: dsh-artex` Loader 行。
- Settings 面板 → dsh-manager 有独立开关卡，写入
  `~/.dsh/desktop-settings.json` 的 `plugins.dsh-artex.enabled`（默认 true）。
- 改动启用状态或安装后，**需重启后端服务**工具才会注册（与其它插件一致）。

## Verify

```bash
# stdio 握手 + tools/list（应见 serverInfo artex 0.13.0）
PG=$(cat ~/.dsh/artex-cc/pgpass)
ARTEX_PG="postgres://ccartex:$PG@127.0.0.1:15432/ccartex?sslmode=disable" \
  ~/.dsh/artex-cc/bin/artex-cc serve --stdio --pg "$ARTEX_PG" --proxy 127.0.0.1:18789
```

## Rollback

删除 `harness/plugins/dsh-artex/`、移除 profile 的 Loader 行、删掉
`desktop-settings.json` 的 `plugins.dsh-artex` 项，重启即可。改动前的原文件备份在
`~/.dsh/pentagi/sandbox-work/jb/fusion-backup/artex-<时间戳>/`。

## License

ARTEX-CC 上游为 AGPL-3.0。内部自托管使用可行；若把本插件连同上游代码对外分发或
产品化，须履行 AGPL 开源义务。
