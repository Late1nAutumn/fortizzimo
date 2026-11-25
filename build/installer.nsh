; Fortizzimo NSIS customizations (included by electron-builder).
; All app data lives in "$INSTDIR\data" (portable layout, FR-80), so the installer must:
;  - install per user into a writable folder (never Program Files),
;  - keep data\ when upgrading, and ask before deleting it on uninstall.

!include nsDialogs.nsh

!define FZ_DATA_DIR "data"
!define FZ_WRITE_PROBE ".fz-write-test"

; Always per-user: skips the "for all users / only for me" page.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

; Shown after the directory page only when the chosen folder is not writable.
!macro customPageAfterChangeDir
  Page custom fzDirCheckShow

  Function fzDirCheckShow
    ${if} ${isUpdated}
      Abort
    ${endif}
    ClearErrors
    CreateDirectory "$INSTDIR"
    FileOpen $0 "$INSTDIR\${FZ_WRITE_PROBE}" w
    ${IfNot} ${Errors}
      FileClose $0
      Delete "$INSTDIR\${FZ_WRITE_PROBE}"
      Abort
    ${EndIf}
    !insertmacro MUI_HEADER_TEXT "Folder is not writable" "Choose another installation folder."
    nsDialogs::Create 1018
    Pop $0
    ${NSD_CreateLabel} 0 0 100% 100% "${PRODUCT_NAME} keeps its library database, playlists and settings next to the program, so it needs a folder you can write to without administrator rights.$\r$\n$\r$\n$INSTDIR$\r$\n$\r$\nThis folder cannot be written. Click Back and choose a different folder (for example D:\Apps\${PRODUCT_NAME})."
    Pop $0
    GetDlgItem $0 $HWNDPARENT 1
    EnableWindow $0 0
    nsDialogs::Show
  FunctionEnd
!macroend

; Finish page: launch option plus an optional desktop shortcut.
!macro customFinishPage
  Function fzStartApp
    ${if} ${isUpdated}
      StrCpy $1 "--updated"
    ${else}
      StrCpy $1 ""
    ${endif}
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
  FunctionEnd

  Function fzCreateDesktopShortcut
    CreateShortCut "$DESKTOP\${SHORTCUT_NAME}.lnk" "$appExe" "" "$appExe" 0
    WinShell::SetLnkAUMI "$DESKTOP\${SHORTCUT_NAME}.lnk" "${APP_ID}"
  FunctionEnd

  !define MUI_FINISHPAGE_RUN
  !define MUI_FINISHPAGE_RUN_FUNCTION "fzStartApp"
  !define MUI_FINISHPAGE_SHOWREADME
  !define MUI_FINISHPAGE_SHOWREADME_TEXT "Create a desktop shortcut"
  !define MUI_FINISHPAGE_SHOWREADME_FUNCTION "fzCreateDesktopShortcut"
  !insertmacro MUI_PAGE_FINISH
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    Delete "$DESKTOP\${SHORTCUT_NAME}.lnk"
  ${endif}
!macroend

; Replaces the default "RMDir /r $INSTDIR": everything except data\ is removed.
; data\ is kept on upgrade; on uninstall the user is asked (default: keep).
!macro customRemoveFiles
  SetOutPath $TEMP
  FindFirst $R0 $R1 "$INSTDIR\*"
  ${DoWhile} $R1 != ""
    ${If} $R1 != "."
    ${AndIf} $R1 != ".."
    ${AndIf} $R1 != "${FZ_DATA_DIR}"
      ${If} ${FileExists} "$INSTDIR\$R1\*.*"
        RMDir /r "$INSTDIR\$R1"
      ${Else}
        Delete "$INSTDIR\$R1"
      ${EndIf}
    ${EndIf}
    FindNext $R0 $R1
  ${Loop}
  FindClose $R0

  ${ifNot} ${isUpdated}
    ${If} ${FileExists} "$INSTDIR\${FZ_DATA_DIR}\*.*"
      MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Also delete your ${PRODUCT_NAME} data (library database, playlists, settings, cover cache, logs)?$\r$\n$\r$\n$INSTDIR\${FZ_DATA_DIR}$\r$\n$\r$\nChoose No to keep it; installing ${PRODUCT_NAME} into the same folder again will reuse it." /SD IDNO IDNO fzKeepData
        RMDir /r "$INSTDIR\${FZ_DATA_DIR}"
      fzKeepData:
    ${EndIf}
  ${endif}
  RMDir "$INSTDIR"
!macroend
