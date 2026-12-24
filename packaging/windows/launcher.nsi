; LIKAsys — launcher-i i programit (nise serverin + hap dritaren).
; Ndertohet me makensis nga bundle zyrtar i electron-builder (NSISDIR=windows tree).
; Krejt ASCII pa shenja te veçanta — pa nevoje per BOM.

!ifndef VERSION
  !define VERSION "0.0.0"
!endif
!define URL "http://127.0.0.1:3000"

Unicode true
Name "LIKAsys"
OutFile "LIKAsys.exe"
RequestExecutionLevel user
InstallDir "$EXEDIR"
SilentInstall silent
ShowInstDetails nevershow
Icon "likasys.ico"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "LIKAsys"
VIAddVersionKey "FileDescription" "LIKAsys - nisja e programit"
VIAddVersionKey "FileVersion" "${VERSION}.0"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "2026 LIKAsys"
VIAddVersionKey "CompanyName" "LIKAsys"

Section "Run"
  StrCpy $0 $EXEDIR

  IfFileExists "$0\node.exe" 0 missing
  IfFileExists "$0\server\src\index.js" 0 missing

  ; 1) A eshte serveri tashme ne pune? (nese po, mos e nis serish)
  StrCpy $4 0
  IfFileExists "$WINDIR\System32\curl.exe" 0 nocheck1
    nsExec::ExecToStack 'cmd.exe /C curl -sf -m 2 ${URL}/api/system/health >NUL 2>&1'
    Pop $5
    StrCmp $5 0 openwin
    StrCpy $4 1
    Goto startsrv
  nocheck1:
    StrCpy $4 1
  startsrv:

  ; 2) Nis serverin fshehur (vbs -> shRun me dritare te fshehur)
  IfFileExists "$0\start-server.vbs" 0 nocheck2
    Exec 'wscript.exe "$0\start-server.vbs"'
  nocheck2:

  ; 3) Prit shendetin e serverit
  IfFileExists "$WINDIR\System32\curl.exe" 0 nocurl
    StrCpy $1 0
  waitloop:
    nsExec::ExecToStack 'cmd.exe /C curl -sf -m 2 ${URL}/api/system/health >NUL 2>&1'
    Pop $5
    StrCmp $5 0 openwin
    IntOp $1 $1 + 1
    IntCmp $1 40 tooslow waitloop tooslow
    Sleep 500
    Goto waitloop
  tooslow:
    MessageBox MB_ICONEXCLAMATION|MB_OK "Serveri LIKAsys nuk u pergjigj brenda 20 sekondave.$\r$\nKontrollo a nuk eshte porti 3000 i zene dhe provo perseri."
    Goto openwin
  nocurl:
    Sleep 3000

  openwin:
  ; 4) Hap dritaren (Edge/Chrome/Brave ne modalitetin app; perndryshe shfletuesi)
  StrCpy $3 "$LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe"
  IfFileExists $3 tryapp
  StrCpy $3 "$PROGRAMFILES64\Microsoft\Edge\Application\msedge.exe"
  IfFileExists $3 tryapp
  StrCpy $3 "$PROGRAMFILES\Microsoft\Edge\Application\msedge.exe"
  IfFileExists $3 tryapp
  StrCpy $3 "$LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
  IfFileExists $3 tryapp
  StrCpy $3 "$PROGRAMFILES64\Google\Chrome\Application\chrome.exe"
  IfFileExists $3 tryapp
  StrCpy $3 "$PROGRAMFILES\Google\Chrome\Application\chrome.exe"
  IfFileExists $3 tryapp
  StrCpy $3 "$LOCALAPPDATA\BraveSoftware\Brave-Browser\Application\brave.exe"
  IfFileExists $3 tryapp
  ExecShell "" "${URL}"
  Goto done
  tryapp:
  Exec '"$3" --app=${URL}'
  done:
  Quit
  Goto end

  missing:
  MessageBox MB_ICONSTOP|MB_OK "Dosja e programit eshte e plotesuar. Rinstalo LIKAsys."
  end:
SectionEnd
