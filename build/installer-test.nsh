!include "${BUILD_RESOURCES_DIR}\installer-launch.nsh"

!macro customHeader
  !include "installer-powershell-probe.nsh"
!macroend

!macro preInit
  SetRegView 64
  WriteRegExpandStr HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation "C:\POE2LauncherTest"
  WriteRegExpandStr HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation "C:\POE2LauncherTest"
  SetRegView 32
  WriteRegExpandStr HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation "C:\POE2LauncherTest"
  WriteRegExpandStr HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation "C:\POE2LauncherTest"
!macroend
