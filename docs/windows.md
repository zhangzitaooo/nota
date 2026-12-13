# Windows x64 开发预览

macOS 与 Windows 共享阅读器、服务端、文档格式和测试。Windows 安装程序由同一仓库的 [Windows preview](https://github.com/zhangzitaooo/nota/actions/workflows/windows-preview.yml) 工作流在 Windows 上构建。这个阶段只提供 x64 测试版。尚未对 Windows ARM64 或 32 位 Windows 做原生构建。

## 试用

打开对应提交的成功运行记录，在 Artifacts 中下载 Nota-windows-x64，解压后有安装程序和 SHA256SUMS.txt。开发构建没有 Windows 发布者签名，系统可能提示无法确认发布者。请核对仓库、分支和文件摘要，遵循所在机构的软件安装要求。

```powershell
Get-FileHash .\Nota-*-windows-x64.exe -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

运行安装程序后，打开 Nota 即可导入。无需自行安装 Node、Python 或开发工具。Windows 默认数据目录为 %APPDATA%\Nota\v2。卸载保留论文和笔记，重装时会再次使用该目录。两个平台各自保存在本机，没有云端同步。

- 按 Ctrl+O 选 PDF 或粘贴论文链接，支持指定原 PDF 页码，例如 1-3,7。
- 在论文库用 Ctrl+K 搜本地论文。打开论文后用 Ctrl+F 搜文内中英文，Ctrl+G 跳页，Ctrl+J 显示助手。选择一段话后可以用 Ctrl+Shift+M 写批注。
- 导入会将选择的 PDF 页面交给 OXR 解析。联网找论文会将关键词交给 arXiv。翻译与提问会把有关文本交给所选助手处理。请勿上传没有外发许可的文档。
- Codex、Claude Code 需要在本机安装和登录。可通过 CODEX_BIN 或 CLAUDE_BIN 指向相应的原生程序或 JS 入口。WorkBuddy 需要单独安装及设置模型，必要时可设置 WORKBUDDY_BIN 指向其可执行文件。不同版本的外部助手可能有不同安装路径。

## 本地构建

在 Windows x64 上准备 Node 24、npm 和 Python 3.13 x64。以下命令在仓库根目录执行。产物位于 release 目录，工作流不发布 GitHub Release。

```powershell
npm ci
npm run setup:pdf
npm run build:win
```

构建脚本从 Python 官网下载固定版本的 [Windows 嵌入式 Python](https://docs.python.org/3.13/using/windows.html#the-embeddable-package) 并验证 SHA-256。PyMuPDF 版本由 server/requirements.txt 指定。打包时将 Python 放到 resources/python，应用后端和内置助手共用随包分发的 Node。打包产物不包含本地用户配置和论文。

## 测试范围

工作流在 Windows 上运行自动测试、用内置解释器处理测试 PDF、静默安装生成的 EXE，再启动安装后的应用。测试使用中文路径，在本机回环地址模拟 OXR 响应，实际拆分 sample/clip.pdf，检查原文第 1 和第 3 页，关闭重开并执行中文查找。运行记录里的 Windows-checks 包含界面截图。外部 OXR、云端模型、个人助手登录和不同用户机器的信誉提示需要另行验证。
