; Extra installer step "Docker Sandboxes": detects sbx and offers to install it via winget.
; Included by electron-builder (build.nsis.include). Per user; no admin rights needed unless
; Docker's own MSI asks for them. Texts follow the installer language ($LANGUAGE):
; German (1031) or English (everything else).

!ifndef BUILD_UNINSTALLER

!include nsDialogs.nsh
!include LogicLib.nsh

!define SBX_DOCS "https://docs.docker.com/ai/sandboxes/"
!define SBX_LICENSE "https://github.com/docker/sbx-releases/blob/HEAD/LICENSE"

Var SbxPath       ; path of an existing sbx.exe, empty if none
Var WingetPath    ; path of winget.exe, empty if none
Var SbxInstall    ; ${BST_CHECKED} when the user wants sbx installed
Var SbxCheckbox
Var TxtHeader
Var TxtSubheader
Var TxtFound
Var TxtFoundNext
Var TxtMissing
Var TxtCheckbox
Var TxtLicenseLink
Var TxtWithout
Var TxtNoWinget
Var TxtDocsLink
Var TxtInstalling
Var TxtInstalled
Var TxtFailed

Function SbxTexts
  ${If} $LANGUAGE == 1031
    StrCpy $TxtHeader "Docker Sandboxes"
    StrCpy $TxtSubheader "Sandbox Manager braucht Docker Sandboxes (sbx), um Sandboxes zu verwalten."
    StrCpy $TxtFound "Docker Sandboxes ist bereits installiert:"
    StrCpy $TxtFoundNext "Hier ist nichts zu tun. Beim ersten Start führt dich ein Assistent durch die Anmeldung bei Docker und zeigt dir die App."
    StrCpy $TxtMissing "Docker Sandboxes wurde auf diesem PC nicht gefunden. Das Setup kann es jetzt über winget installieren; das offizielle Paket (Docker.sbx) wird dabei direkt von Docker heruntergeladen."
    StrCpy $TxtCheckbox "Docker Sandboxes jetzt installieren. Ich akzeptiere die Lizenzbedingungen von Docker, Inc."
    StrCpy $TxtLicenseLink "Lizenzbedingungen von Docker lesen"
    StrCpy $TxtWithout "Ohne Häkchen wird nur Sandbox Manager installiert; Docker Sandboxes kannst du später in der App installieren. Sandbox Manager ist ein unabhängiges Projekt und gehört nicht zu Docker, Inc."
    StrCpy $TxtNoWinget "Docker Sandboxes wurde auf diesem PC nicht gefunden, und winget (der Windows-Paketmanager) ist nicht verfügbar. Bitte installiere Docker Sandboxes nach der Anleitung von Docker. Sandbox Manager wird trotzdem installiert."
    StrCpy $TxtDocsLink "Anleitung öffnen"
    StrCpy $TxtInstalling "Installiere Docker Sandboxes über winget …"
    StrCpy $TxtInstalled "Docker Sandboxes installiert:"
    StrCpy $TxtFailed "Docker Sandboxes konnte nicht installiert werden (winget:"
  ${Else}
    StrCpy $TxtHeader "Docker Sandboxes"
    StrCpy $TxtSubheader "Sandbox Manager needs Docker Sandboxes (sbx) to manage sandboxes."
    StrCpy $TxtFound "Docker Sandboxes is already installed:"
    StrCpy $TxtFoundNext "Nothing to do here. On first start, a guide takes you through signing in to Docker and shows you the app."
    StrCpy $TxtMissing "Docker Sandboxes was not found on this PC. Setup can install it now with winget; the official package (Docker.sbx) is downloaded directly from Docker."
    StrCpy $TxtCheckbox "Install Docker Sandboxes now. I accept the license terms of Docker, Inc."
    StrCpy $TxtLicenseLink "Read Docker's license terms"
    StrCpy $TxtWithout "Without the check mark only Sandbox Manager is installed; you can install Docker Sandboxes later from the app. Sandbox Manager is an independent project and not affiliated with Docker, Inc."
    StrCpy $TxtNoWinget "Docker Sandboxes was not found on this PC, and winget (the Windows package manager) is not available. Please install Docker Sandboxes following Docker's instructions. Sandbox Manager is installed anyway."
    StrCpy $TxtDocsLink "Open instructions"
    StrCpy $TxtInstalling "Installing Docker Sandboxes with winget …"
    StrCpy $TxtInstalled "Docker Sandboxes installed:"
    StrCpy $TxtFailed "Docker Sandboxes could not be installed (winget:"
  ${EndIf}
FunctionEnd

; Sets $SbxPath to an installed sbx.exe (default install folder, then PATH).
Function FindSbx
  StrCpy $SbxPath ""
  ${If} ${FileExists} "$LOCALAPPDATA\DockerSandboxes\bin\sbx.exe"
    StrCpy $SbxPath "$LOCALAPPDATA\DockerSandboxes\bin\sbx.exe"
  ${Else}
    SearchPath $0 "sbx.exe"
    StrCpy $SbxPath $0
  ${EndIf}
FunctionEnd

; Sets $WingetPath (App Installer alias, then PATH).
Function FindWinget
  StrCpy $WingetPath ""
  ${If} ${FileExists} "$LOCALAPPDATA\Microsoft\WindowsApps\winget.exe"
    StrCpy $WingetPath "$LOCALAPPDATA\Microsoft\WindowsApps\winget.exe"
  ${Else}
    SearchPath $0 "winget.exe"
    StrCpy $WingetPath $0
  ${EndIf}
FunctionEnd

; Inserted by electron-builder after the directory page, where Modern UI is already loaded.
!macro customPageAfterChangeDir
  Page custom SbxPageCreate SbxPageLeave

Function SbxOpenDocs
  ExecShell "open" "${SBX_DOCS}"
FunctionEnd

Function SbxOpenLicense
  ExecShell "open" "${SBX_LICENSE}"
FunctionEnd

Function SbxPageCreate
  Call SbxTexts
  Call FindSbx
  Call FindWinget
  StrCpy $SbxInstall ${BST_UNCHECKED}

  !insertmacro MUI_HEADER_TEXT "$TxtHeader" "$TxtSubheader"

  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${If} $SbxPath != ""
    ${NSD_CreateLabel} 0 0 100% 12u "$TxtFound"
    Pop $0
    ${NSD_CreateLabel} 0 16u 100% 12u "$SbxPath"
    Pop $0
    ${NSD_CreateLabel} 0 40u 100% 36u "$TxtFoundNext"
    Pop $0
  ${ElseIf} $WingetPath != ""
    ${NSD_CreateLabel} 0 0 100% 30u "$TxtMissing"
    Pop $0
    ${NSD_CreateCheckbox} 0 36u 100% 24u "$TxtCheckbox"
    Pop $SbxCheckbox
    ${NSD_Check} $SbxCheckbox
    ${NSD_CreateLink} 12u 62u 60% 12u "$TxtLicenseLink"
    Pop $0
    ${NSD_OnClick} $0 SbxOpenLicense
    ${NSD_CreateLabel} 0 82u 100% 40u "$TxtWithout"
    Pop $0
  ${Else}
    ${NSD_CreateLabel} 0 0 100% 36u "$TxtNoWinget"
    Pop $0
    ${NSD_CreateLink} 0 42u 100% 12u "$TxtDocsLink: ${SBX_DOCS}"
    Pop $0
    ${NSD_OnClick} $0 SbxOpenDocs
  ${EndIf}

  nsDialogs::Show
FunctionEnd

Function SbxPageLeave
  ${If} $SbxPath == ""
  ${AndIf} $WingetPath != ""
    ${NSD_GetState} $SbxCheckbox $SbxInstall
  ${EndIf}
FunctionEnd
!macroend

; Runs at the end of the install section, after the app files are in place.
!macro customInstall
  ${If} $SbxInstall == ${BST_CHECKED}
    DetailPrint "$TxtInstalling"
    SetDetailsPrint both
    nsExec::ExecToLog '"$WingetPath" install --id Docker.sbx --exact --source winget --silent --accept-package-agreements --accept-source-agreements --disable-interactivity'
    Pop $0
    Call FindSbx
    ${If} $SbxPath != ""
      DetailPrint "$TxtInstalled $SbxPath"
    ${Else}
      DetailPrint "winget: $0"
      MessageBox MB_ICONEXCLAMATION|MB_OK "$TxtFailed $0)." /SD IDOK
    ${EndIf}
  ${EndIf}
!macroend

!endif
