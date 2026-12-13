# Nota 在 Mac App Store 之外分发

Apple 公证只涉及 Mac 版本。要把 Mac 客户端提供给其他用户下载，建议先用团队的 Developer ID 签名，再取得 Apple 公证票据。日常开发和本地预览无需提交公证。

## 账号与证书

1. 使用有权限的 [Apple Developer Program](https://developer.apple.com/programs/enroll/) 团队。已有会员可直接使用现有团队。
2. 由有权限的团队成员在 [Apple Developer 证书页面](https://developer.apple.com/help/account/certificates/create-developer-id-certificates) 或 Xcode 中创建 **Developer ID Application** 证书。应用和 DMG 使用这一类证书。若在其他电脑上生成了私钥，需要通过团队认可的安全方式把签名身份导入构建机的钥匙串。
3. 在构建机运行以下命令。第一条应列出可用的 Developer ID Application 身份。最后一条会交互式验证凭据，并将它们存到本机钥匙串。可用 Apple 账号、团队 ID 和 App 专用密码。不要把密码、私钥和证书备份提交到仓库或发在聊天里。

```sh
security find-identity -v -p codesigning
xcrun --find notarytool
xcrun --find stapler
xcrun notarytool store-credentials "nota-notary"
```

## 重新构建和检查签名

用实际发行配置重新构建。确保包含可移植的 PDF 运行环境，不要直接复制依赖开发机绝对路径的 Python 虚拟环境。使用 electron-builder 的 Mac 签名配置，启用 Hardened Runtime 和安全时间戳。按组件从内到外签名，核对 Electron Helper、Python、动态库、原生模块和 Node 的签名与运行权限。不要使用临时签名作为发行签名，不要用一次递归强制签名替代组件级签名。

以下命令假定已得到签名的 Apple 芯片版应用和最终 DMG，按实际构建结果设置路径。签名显示中应看到 Developer ID Application、团队标识、时间戳和适用的 runtime 标志。上传前在干净的 Mac 账户中检查启动、PDF 解析和内置助手。

```sh
APP="release/mac-arm64/Nota.app"
DMG="release/Nota.dmg"
codesign --verify --deep --strict --verbose=2 "$APP"
codesign --display --verbose=4 "$APP"
codesign --verify --verbose=2 "$DMG"
```

## 提交最终 DMG 并附上票据

以下操作会将磁盘映像上传到 Apple。先确认该映像可供外部分发，且不包含用户的私有资料。只在返回 Accepted 后执行后续步骤。

```sh
xcrun notarytool submit "$DMG" --keychain-profile "nota-notary" --wait
```

若未通过，把下面的 SUBMISSION_ID 替换为实际提交编号，查看报告中具体失败的文件。修复签名或打包后重新提交。

```sh
xcrun notarytool log SUBMISSION_ID --keychain-profile "nota-notary"
```

公证通过后给最终 DMG 附上票据，以便离线验证。重新计算包的哈希值。用浏览器重新下载到另一台干净的 Mac，挂载、拖入应用程序目录并运行，确认首次启动体验和 PDF 工作流。保留提交编号和版本对应关系。

```sh
xcrun stapler staple "$DMG"
xcrun stapler validate "$DMG"
spctl --assess --type open --context context:primary-signature -vv "$DMG"
shasum -a 256 "$DMG"
```

详细要求见 Apple 的[公证准备](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution)、[自定义公证流程](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow)和[常见签名错误](https://developer.apple.com/documentation/security/resolving-common-notarization-issues)。
