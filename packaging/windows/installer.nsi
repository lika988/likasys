; LIKAsys — instaluesi per Windows (NSIS, per-user, pa admin).
; Instalon ne %LOCALAPPDATA%\LIKAsys: node.exe + server + UI + launcher.

!ifndef VERSION
  !define VERSION "0.0.0"
!endif
!define PUBLISHER "LIKAsys"

Unicode true
Name "LIKAsys ${VERSION}"
OutFile "LIKAsys-${VERSION}-Setup.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\LIKAsys"
InstallDirRegKey HKCU "Software\LIKAsys" "InstallDir"
SetCompressor /SOLID lzma
Icon "likasys.ico"
UninstallIcon "likasys.ico"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "LIKAsys"
VIAddVersionKey "FileDescription" "LIKAsys - instaluesi"
VIAddVersionKey "FileVersion" "${VERSION}.0"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "2026 LIKAsys"
VIAddVersionKey "CompanyName" "${PUBLISHER}"

Page directory
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

; Pas instalimit (edhe ne modalitetin silent /S nga përditësimi në-program)
; Pas instalimit (edhe ne modalitetin silent /S nga përditësimi në-program)
; hap programin e ri automatikisht
Function .onInstSuccess
  IfFileExists "$INSTDIR\LIKAsys.exe" 0 +2
    Exec '"$INSTDIR\LIKAsys.exe"'
FunctionEnd

Section "LIKAsys (programi)"
  ; Ndalo serverin ekzistues perpara update-it (skedaret te bllokuara ndryshe)
  IfFileExists "$INSTDIR\stop-server.ps1" 0 +3
    nsExec::ExecToStack 'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "$INSTDIR\stop-server.ps1" -InstallDir "$INSTDIR"'
    Pop $0
    Pop $0

  SetOutPath $INSTDIR
  File /r "build\payload\*"

  CreateShortCut "$DESKTOP\LIKAsys.lnk" "$INSTDIR\LIKAsys.exe"
  CreateShortCut "$SMPROGRAMS\LIKAsys\LIKAsys.lnk" "$INSTDIR\LIKAsys.exe"
  CreateShortCut "$SMPROGRAMS\LIKAsys\Ndalo LIKAsys.lnk" "powershell.exe" '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "$INSTDIR\stop-server.ps1" -InstallDir "$INSTDIR"'

  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\LIKAsys" "InstallDir" $INSTDIR
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LIKAsys" "DisplayName" "LIKAsys"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LIKAsys" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LIKAsys" "Publisher" "${PUBLISHER}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LIKAsys" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LIKAsys" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LIKAsys" "DisplayIcon" "$INSTDIR\LIKAsys.exe"
SectionEnd

Section "Uninstall"
  IfFileExists "$INSTDIR\stop-server.ps1" 0 +3
    nsExec::ExecToStack 'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "$INSTDIR\stop-server.ps1" -InstallDir "$INSTDIR"'
    Pop $0
    Pop $0

  Delete "$DESKTOP\LIKAsys.lnk"
  RMDir /r "$SMPROGRAMS\LIKAsys"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LIKAsys"
  DeleteRegKey HKCU "Software\LIKAsys"
  RMDir /r "$INSTDIR"
SectionEnd
